package com.luminomedia.adflow;

import android.app.AlarmManager;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.os.Build;
import androidx.core.app.NotificationCompat;
import org.json.JSONArray;
import org.json.JSONObject;
import java.text.SimpleDateFormat;
import java.util.ArrayList;
import java.util.Calendar;
import java.util.Collections;
import java.util.Comparator;
import java.util.Date;
import java.util.List;
import java.util.Locale;
import java.util.TimeZone;

public class MeetingAlarmReceiver extends BroadcastReceiver {
    public static final String PREFS_NAME = "luminomedia_meeting_alerts";
    public static final String KEY_MEETINGS = "meetings_json";
    public static final String KEY_ENABLED = "alarm_enabled";
    public static final String CHANNEL_ID = "luminos_meeting_8am";
    private static final int ALARM_REQ_CODE = 8080;
    private static final int NOTIF_ID = 8001;

    @Override
    public void onReceive(Context context, Intent intent) {
        SharedPreferences prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
        if (prefs.getBoolean(KEY_ENABLED, true)) {
            maybeShowTodayNotification(context, prefs.getString(KEY_MEETINGS, "[]"));
            scheduleNextMorningAlarm(context);
        }
    }

    public static void ensureChannel(Context context) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            NotificationManager nm = (NotificationManager) context.getSystemService(Context.NOTIFICATION_SERVICE);
            if (nm == null) return;
            NotificationChannel ch = new NotificationChannel(
                CHANNEL_ID,
                "오전 8시 미팅 일정 알림",
                NotificationManager.IMPORTANCE_HIGH
            );
            ch.setDescription("방문(미팅) 일정이 있는 날 오전 8시에 알림을 보냅니다.");
            nm.createNotificationChannel(ch);
        }
    }

    public static void scheduleNextMorningAlarm(Context context) {
        SharedPreferences prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
        if (!prefs.getBoolean(KEY_ENABLED, true)) {
            cancelAlarm(context);
            return;
        }
        AlarmManager am = (AlarmManager) context.getSystemService(Context.ALARM_SERVICE);
        if (am == null) return;

        Intent i = new Intent(context, MeetingAlarmReceiver.class);
        PendingIntent pi = PendingIntent.getBroadcast(
            context,
            ALARM_REQ_CODE,
            i,
            PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
        );

        Calendar cal = Calendar.getInstance(TimeZone.getTimeZone("Asia/Seoul"));
        cal.set(Calendar.HOUR_OF_DAY, 8);
        cal.set(Calendar.MINUTE, 0);
        cal.set(Calendar.SECOND, 0);
        cal.set(Calendar.MILLISECOND, 0);
        if (cal.getTimeInMillis() <= System.currentTimeMillis() + 1000L) {
            cal.add(Calendar.DAY_OF_YEAR, 1);
        }

        long triggerAt = cal.getTimeInMillis();
        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S && !am.canScheduleExactAlarms()) {
                am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, triggerAt, pi);
            } else if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
                am.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, triggerAt, pi);
            } else {
                am.set(AlarmManager.RTC_WAKEUP, triggerAt, pi);
            }
        } catch (SecurityException e) {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
                am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, triggerAt, pi);
            } else {
                am.set(AlarmManager.RTC_WAKEUP, triggerAt, pi);
            }
        }
    }

    public static void cancelAlarm(Context context) {
        AlarmManager am = (AlarmManager) context.getSystemService(Context.ALARM_SERVICE);
        if (am == null) return;
        Intent i = new Intent(context, MeetingAlarmReceiver.class);
        PendingIntent pi = PendingIntent.getBroadcast(
            context,
            ALARM_REQ_CODE,
            i,
            PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
        );
        am.cancel(pi);
    }

    private static void maybeShowTodayNotification(Context context, String jsonStr) {
        try {
            SimpleDateFormat sdf = new SimpleDateFormat("yyyy-MM-dd", Locale.US);
            sdf.setTimeZone(TimeZone.getTimeZone("Asia/Seoul"));
            String today = sdf.format(new Date());

            JSONArray arr = new JSONArray(jsonStr != null ? jsonStr : "[]");
            List<JSONObject> todayItems = new ArrayList<>();
            for (int i = 0; i < arr.length(); i++) {
                JSONObject o = arr.optJSONObject(i);
                if (o == null) continue;
                String d = o.optString("date", "");
                if (d.startsWith(today)) {
                    todayItems.add(o);
                }
            }
            if (todayItems.isEmpty()) {
                return; // 방문(미팅)이 없는 날은 푸시 발송 안 함
            }

            Collections.sort(todayItems, Comparator.comparing(o -> extractTime(o.optString("date", ""))));
            StringBuilder sb = new StringBuilder();
            int show = Math.min(3, todayItems.size());
            for (int i = 0; i < show; i++) {
                JSONObject o = todayItems.get(i);
                String t = extractTime(o.optString("date", ""));
                String comp = o.optString("company", "광고주");
                String br = o.optString("branch", "");
                if (i > 0) sb.append("\n");
                sb.append(t).append(" ").append(comp);
                if (!br.isEmpty()) sb.append(" (").append(br).append(")");
            }
            if (todayItems.size() > show) {
                sb.append("\n외 ").append(todayItems.size() - show).append("건");
            }

            showNotification(
                context,
                "루미노미디어 · 오늘 미팅 " + todayItems.size() + "건",
                sb.toString()
            );
        } catch (Exception ignored) {}
    }

    public static void showNotification(Context context, String title, String body) {
        ensureChannel(context);
        Intent openIntent = new Intent(context, MainActivity.class);
        openIntent.setFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        PendingIntent contentPi = PendingIntent.getActivity(
            context,
            0,
            openIntent,
            PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
        );

        NotificationCompat.Builder b = new NotificationCompat.Builder(context, CHANNEL_ID)
            .setSmallIcon(R.mipmap.ic_launcher)
            .setContentTitle(title)
            .setContentText(body.replace("\n", " · "))
            .setStyle(new NotificationCompat.BigTextStyle().bigText(body))
            .setPriority(NotificationCompat.PRIORITY_HIGH)
            .setAutoCancel(true)
            .setContentIntent(contentPi);

        NotificationManager nm = (NotificationManager) context.getSystemService(Context.NOTIFICATION_SERVICE);
        if (nm != null) {
            nm.notify(NOTIF_ID, b.build());
        }
    }

    private static String extractTime(String dateTime) {
        if (dateTime == null) return "";
        int sp = dateTime.indexOf(' ');
        if (sp >= 0 && dateTime.length() >= sp + 6) return dateTime.substring(sp + 1, sp + 6);
        int tp = dateTime.indexOf('T');
        if (tp >= 0 && dateTime.length() >= tp + 6) return dateTime.substring(tp + 1, tp + 6);
        return "";
    }
}
