package com.luminomedia.adflow;

import android.Manifest;
import android.annotation.SuppressLint;
import android.app.Activity;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.provider.MediaStore;
import android.webkit.CookieManager;
import android.webkit.JavascriptInterface;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import androidx.activity.OnBackPressedCallback;
import androidx.activity.result.ActivityResultLauncher;
import androidx.activity.result.contract.ActivityResultContracts;
import androidx.appcompat.app.AppCompatActivity;
import androidx.core.content.ContextCompat;
import androidx.core.content.FileProvider;
import androidx.swiperefreshlayout.widget.SwipeRefreshLayout;
import java.io.File;
import java.io.IOException;
import java.text.SimpleDateFormat;
import java.util.Date;
import java.util.Locale;

public class MainActivity extends AppCompatActivity {
    private static final String APP_URL = "https://cheol7272.github.io/adflow-crm/";
    private WebView webView;
    private SwipeRefreshLayout swipe;
    private ValueCallback<Uri[]> filePathCallback;
    private Uri cameraImageUri;
    private String pendingOAuthState = null;
    private String pendingTokenJs = null;
    private boolean pageLoaded = false;
    private long lastBackPressAt = 0L;
    private android.widget.Toast exitToast = null;

    private final ActivityResultLauncher<Intent> fileChooserLauncher =
        registerForActivityResult(new ActivityResultContracts.StartActivityForResult(), result -> {
            if (filePathCallback == null) return;
            Uri[] results = null;
            if (result.getResultCode() == Activity.RESULT_OK) {
                Intent data = result.getData();
                if (data == null || (data.getData() == null && data.getClipData() == null)) {
                    if (cameraImageUri != null) {
                        results = new Uri[]{cameraImageUri};
                    }
                } else if (data.getData() != null) {
                    results = new Uri[]{data.getData()};
                } else if (data.getClipData() != null) {
                    int count = data.getClipData().getItemCount();
                    results = new Uri[count];
                    for (int i = 0; i < count; i++) {
                        results[i] = data.getClipData().getItemAt(i).getUri();
                    }
                }
            }
            filePathCallback.onReceiveValue(results);
            filePathCallback = null;
        });

    private final ActivityResultLauncher<String> cameraPermLauncher =
        registerForActivityResult(new ActivityResultContracts.RequestPermission(), granted -> {
            openChooser(granted);
        });

    private final ActivityResultLauncher<String> notifPermLauncher =
        registerForActivityResult(new ActivityResultContracts.RequestPermission(), granted -> {
            if (granted) {
                MeetingAlarmReceiver.scheduleNextMorningAlarm(MainActivity.this);
            }
        });

    public class LuminoBridge {
        @JavascriptInterface
        public void syncMeetings(String json) {
            SharedPreferences prefs = getSharedPreferences(MeetingAlarmReceiver.PREFS_NAME, MODE_PRIVATE);
            prefs.edit().putString(MeetingAlarmReceiver.KEY_MEETINGS, json != null ? json : "[]").apply();
            MeetingAlarmReceiver.scheduleNextMorningAlarm(MainActivity.this);
        }

        @JavascriptInterface
        public void setMeetingAlarmEnabled(boolean enabled) {
            SharedPreferences prefs = getSharedPreferences(MeetingAlarmReceiver.PREFS_NAME, MODE_PRIVATE);
            prefs.edit().putBoolean(MeetingAlarmReceiver.KEY_ENABLED, enabled).apply();
            if (enabled) {
                MeetingAlarmReceiver.scheduleNextMorningAlarm(MainActivity.this);
            } else {
                MeetingAlarmReceiver.cancelAlarm(MainActivity.this);
            }
        }

        @JavascriptInterface
        public boolean isMeetingAlarmEnabled() {
            SharedPreferences prefs = getSharedPreferences(MeetingAlarmReceiver.PREFS_NAME, MODE_PRIVATE);
            return prefs.getBoolean(MeetingAlarmReceiver.KEY_ENABLED, true);
        }

        @JavascriptInterface
        public void testNotification() {
            MeetingAlarmReceiver.showNotification(
                MainActivity.this,
                "루미노미디어 오전 8시 알림 테스트",
                "방문(미팅) 일정이 있는 날 오전 8시에 이처럼 알림이 울립니다."
            );
        }

        @JavascriptInterface
        public void openExternalBrowser(String url) {
            runOnUiThread(() -> {
                String target = (url != null && !url.isEmpty()) ? url : APP_URL;
                openInChromeOrBrowser(Uri.parse(target));
            });
        }

        @JavascriptInterface
        public void startOAuthInBrowser(String clientId) {
            runOnUiThread(() -> {
                if (clientId == null || clientId.trim().isEmpty()) return;
                String state = Long.toHexString(System.currentTimeMillis()) + Integer.toHexString(new java.security.SecureRandom().nextInt());
                pendingOAuthState = state;
                getSharedPreferences(MeetingAlarmReceiver.PREFS_NAME, MODE_PRIVATE)
                    .edit().putString("oauth_state", state).apply();
                String bridgeUrl = "https://cheol7272.github.io/adflow-crm/oauth-bridge.html?start=1&client_id="
                    + Uri.encode(clientId.trim()) + "&state=" + Uri.encode(state);
                openInChromeOrBrowser(Uri.parse(bridgeUrl));
            });
        }

        @JavascriptInterface
        public void startOAuthCodeInBrowser(String clientId) {
            runOnUiThread(() -> {
                if (clientId == null || clientId.trim().isEmpty()) return;
                String state = "apk_" + Long.toHexString(System.currentTimeMillis()) + Integer.toHexString(new java.security.SecureRandom().nextInt());
                pendingOAuthState = state;
                getSharedPreferences(MeetingAlarmReceiver.PREFS_NAME, MODE_PRIVATE)
                    .edit().putString("oauth_state", state).apply();
                String bridgeUrl = "https://cheol7272.github.io/adflow-crm/oauth-bridge.html?mode=code&client_id="
                    + Uri.encode(clientId.trim()) + "&state=" + Uri.encode(state);
                openInChromeOrBrowser(Uri.parse(bridgeUrl));
            });
        }

        @JavascriptInterface
        public boolean supportsBackHandler() {
            return true;
        }
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);
        handleOAuthIntent(intent);
    }

    private void handleOAuthIntent(Intent intent) {
        if (intent == null || intent.getData() == null) return;
        Uri data = intent.getData();
        if (!"luminomedia".equals(data.getScheme()) || !"oauth".equals(data.getHost())) return;
        String code = data.getQueryParameter("code");
        if (code != null && !code.isEmpty()) {
            String receivedStateC = data.getQueryParameter("state");
            String expectedStateC = pendingOAuthState != null
                ? pendingOAuthState
                : getSharedPreferences(MeetingAlarmReceiver.PREFS_NAME, MODE_PRIVATE).getString("oauth_state", null);
            if (expectedStateC != null && !expectedStateC.isEmpty() && !expectedStateC.equals(receivedStateC)) {
                return;
            }
            pendingOAuthState = null;
            getSharedPreferences(MeetingAlarmReceiver.PREFS_NAME, MODE_PRIVATE).edit().remove("oauth_state").apply();
            String safeCode = org.json.JSONObject.quote(code);
            String jsCode = "if (window.LuminosGCal && window.LuminosGCal.exchangeCode) { window.LuminosGCal.exchangeCode(" + safeCode + "); }";
            if (pageLoaded && webView != null) {
                webView.postDelayed(() -> webView.evaluateJavascript(jsCode, null), 250);
            } else {
                pendingTokenJs = jsCode;
            }
            return;
        }

        String token = data.getQueryParameter("access_token");
        if (token == null || token.isEmpty()) return;

        String receivedState = data.getQueryParameter("state");
        String expectedState = pendingOAuthState != null
            ? pendingOAuthState
            : getSharedPreferences(MeetingAlarmReceiver.PREFS_NAME, MODE_PRIVATE).getString("oauth_state", null);
        if (expectedState != null && !expectedState.isEmpty() && !expectedState.equals(receivedState)) {
            return; // Ignore unmatched deep-link state
        }
        pendingOAuthState = null;
        getSharedPreferences(MeetingAlarmReceiver.PREFS_NAME, MODE_PRIVATE).edit().remove("oauth_state").apply();

        String expiresIn = data.getQueryParameter("expires_in");
        if (expiresIn == null || expiresIn.isEmpty()) expiresIn = "3500";
        String scope = data.getQueryParameter("scope");
        if (scope == null) scope = "";

        String safeTok = org.json.JSONObject.quote(token);
        String safeExp = org.json.JSONObject.quote(expiresIn);
        String safeScope = org.json.JSONObject.quote(scope);
        String js = "if (window.LuminosGCal && window.LuminosGCal.receiveNativeToken) { window.LuminosGCal.receiveNativeToken(" + safeTok + ", " + safeExp + ", " + safeScope + "); }";

        if (pageLoaded && webView != null) {
            webView.postDelayed(() -> webView.evaluateJavascript(js, null), 250);
        } else {
            pendingTokenJs = js;
        }
    }

    private void handleHomeOrFallbackBack() {
        long now = System.currentTimeMillis();
        if (now - lastBackPressAt < 2000L) {
            if (exitToast != null) exitToast.cancel();
            finish();
        } else {
            lastBackPressAt = now;
            if (exitToast != null) exitToast.cancel();
            exitToast = android.widget.Toast.makeText(
                MainActivity.this,
                "'뒤로' 버튼을 한 번 더 누르면 앱이 종료됩니다.",
                android.widget.Toast.LENGTH_SHORT
            );
            exitToast.show();
        }
    }

    private void openInChromeOrBrowser(Uri uri) {
        try {
            Intent chrome = new Intent(Intent.ACTION_VIEW, uri);
            chrome.setPackage("com.android.chrome");
            chrome.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            startActivity(chrome);
        } catch (Exception e) {
            try {
                Intent fallback = new Intent(Intent.ACTION_VIEW, uri);
                fallback.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                startActivity(fallback);
            } catch (Exception ignored) {}
        }
    }

    @SuppressLint("SetJavaScriptEnabled")
    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);

        swipe = new SwipeRefreshLayout(this);
        swipe.setColorSchemeColors(0xFF3146E8);

        webView = new WebView(this);
        webView.setFocusable(true);
        webView.setFocusableInTouchMode(true);
        webView.clearCache(true);

        CookieManager cm = CookieManager.getInstance();
        cm.setAcceptCookie(true);
        cm.setAcceptThirdPartyCookies(webView, true);

        WebSettings ws = webView.getSettings();
        ws.setJavaScriptEnabled(true);
        ws.setJavaScriptCanOpenWindowsAutomatically(true);
        ws.setDomStorageEnabled(true);
        ws.setDatabaseEnabled(true);
        ws.setAllowFileAccess(true);
        ws.setLoadWithOverviewMode(true);
        ws.setUseWideViewPort(true);
        ws.setCacheMode(WebSettings.LOAD_NO_CACHE);
        ws.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);

        webView.setWebViewClient(new WebViewClient() {
            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                Uri uri = request.getUrl();
                String scheme = uri.getScheme() != null ? uri.getScheme() : "";
                String host = uri.getHost() != null ? uri.getHost() : "";
                if (scheme.equals("intent")) {
                    try {
                        Intent intent = Intent.parseUri(uri.toString(), Intent.URI_INTENT_SCHEME);
                        startActivity(intent);
                    } catch (Exception ignored) {
                        try {
                            String fallback = "https://cheol7272.github.io/adflow-crm/";
                            startActivity(new Intent(Intent.ACTION_VIEW, Uri.parse(fallback)));
                        } catch (Exception ignored2) {}
                    }
                    return true;
                }
                if (scheme.equals("mailto") || scheme.equals("tel") || scheme.equals("sms")
                    || host.contains("calendar.google.com") || host.contains("drive.google.com")) {
                    try {
                        startActivity(new Intent(Intent.ACTION_VIEW, uri));
                    } catch (Exception ignored) {}
                    return true;
                }
                if ((scheme.equals("https") || scheme.equals("http"))
                    && host.endsWith("cheol7272.github.io")
                    && uri.getQueryParameter("external") == null) {
                    return false;
                }
                try {
                    Uri openUri = uri;
                    if (uri.getQueryParameter("external") != null) {
                        openUri = Uri.parse(uri.toString().replaceAll("([?&])external=[^&]*&?", "$1").replaceAll("[?&]$", ""));
                    }
                    openInChromeOrBrowser(openUri);
                } catch (Exception ignored) {}
                return true;
            }

            @Override
            public void onPageFinished(WebView view, String url) {
                swipe.setRefreshing(false);
                pageLoaded = true;
                if (pendingTokenJs != null) {
                    String js = pendingTokenJs;
                    pendingTokenJs = null;
                    webView.postDelayed(() -> webView.evaluateJavascript(js, null), 600);
                }
            }

            @Override
            public void onReceivedError(WebView view, WebResourceRequest request, WebResourceError error) {
                if (request.isForMainFrame()) {
                    swipe.setRefreshing(false);
                    String errHtml = "<html><body style='font-family:sans-serif;text-align:center;padding:60px 24px;'>"
                        + "<h2 style='color:#15192c;'>연결할 수 없습니다</h2>"
                        + "<p style='color:#586079;'>인터넷 연결을 확인한 뒤 다시 시도해 주세요.</p>"
                        + "<button onclick=\"location.href='" + APP_URL + "'\" style='background:#3146e8;color:#fff;border:0;border-radius:10px;padding:12px 24px;font-size:15px;font-weight:bold;'>다시 연결</button>"
                        + "</body></html>";
                    view.loadDataWithBaseURL(null, errHtml, "text/html", "UTF-8", null);
                }
            }
        });

        webView.setWebChromeClient(new WebChromeClient() {
            @Override
            public boolean onShowFileChooser(WebView wv, ValueCallback<Uri[]> cb, FileChooserParams params) {
                if (filePathCallback != null) {
                    filePathCallback.onReceiveValue(null);
                }
                filePathCallback = cb;
                if (ContextCompat.checkSelfPermission(MainActivity.this, Manifest.permission.CAMERA)
                    == PackageManager.PERMISSION_GRANTED) {
                    openChooser(true);
                } else {
                    cameraPermLauncher.launch(Manifest.permission.CAMERA);
                }
                return true;
            }
        });

        swipe.addView(webView);
        swipe.setOnRefreshListener(() -> webView.loadUrl(APP_URL));
        setContentView(swipe);

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
            getWindow().setStatusBarColor(0xFFFFFFFF);
            getWindow().getDecorView().setSystemUiVisibility(android.view.View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR);
        }

        getOnBackPressedDispatcher().addCallback(this, new OnBackPressedCallback(true) {
            @Override
            public void handleOnBackPressed() {
                if (webView == null) {
                    handleHomeOrFallbackBack();
                    return;
                }
                webView.evaluateJavascript(
                    "(function(){try{return window.LuminosBack?window.LuminosBack.handle():'fallback';}catch(e){return 'fallback';}})()",
                    value -> {
                        if ("\"handled\"".equals(value)) {
                            return;
                        }
                        if ("\"home_exit\"".equals(value)) {
                            handleHomeOrFallbackBack();
                            return;
                        }
                        if (webView.canGoBack()) {
                            webView.goBack();
                        } else {
                            handleHomeOrFallbackBack();
                        }
                    }
                );
            }
        });

        webView.addJavascriptInterface(new LuminoBridge(), "LuminoAndroid");
        MeetingAlarmReceiver.ensureChannel(this);
        MeetingAlarmReceiver.scheduleNextMorningAlarm(this);
        if (Build.VERSION.SDK_INT >= 33 && ContextCompat.checkSelfPermission(this, Manifest.permission.POST_NOTIFICATIONS)
            != PackageManager.PERMISSION_GRANTED) {
            notifPermLauncher.launch(Manifest.permission.POST_NOTIFICATIONS);
        }

        webView.loadUrl(APP_URL);
        webView.requestFocus();
        handleOAuthIntent(getIntent());
    }

    private void openChooser(boolean allowCamera) {
        Intent contentIntent = new Intent(Intent.ACTION_GET_CONTENT);
        contentIntent.addCategory(Intent.CATEGORY_OPENABLE);
        contentIntent.setType("image/*");

        Intent chooser = Intent.createChooser(contentIntent, "계약서 이미지 선택 또는 촬영");
        if (allowCamera) {
            try {
                File photoFile = File.createTempFile(
                    "contract_" + new SimpleDateFormat("yyyyMMdd_HHmmss", Locale.US).format(new Date()),
                    ".jpg",
                    getCacheDir()
                );
                cameraImageUri = FileProvider.getUriForFile(
                    this,
                    getPackageName() + ".fileprovider",
                    photoFile
                );
                Intent cameraIntent = new Intent(MediaStore.ACTION_IMAGE_CAPTURE);
                cameraIntent.putExtra(MediaStore.EXTRA_OUTPUT, cameraImageUri);
                chooser.putExtra(Intent.EXTRA_INITIAL_INTENTS, new Intent[]{cameraIntent});
            } catch (IOException ignored) {
                cameraImageUri = null;
            }
        }
        fileChooserLauncher.launch(chooser);
    }
}
