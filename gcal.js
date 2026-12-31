/* 루미노미디어 Google Calendar Auto-Sync (REST API + Google Identity Services)
 * - Creates events on meeting save with reminders OFF by default:
 *   reminders: { useDefault: false, overrides: [] }
 * - Deletes events automatically when a meeting is deleted
 */
(function (global) {
  'use strict';

  const SCOPE = 'https://www.googleapis.com/auth/calendar.events https://www.googleapis.com/auth/drive.file https://www.googleapis.com/auth/gmail.send';
  const CLIENT_ID_KEY = 'luminos_gcal_client_id';
  const TOKEN_KEY = 'luminos_gcal_token';
  const EXPIRY_KEY = 'luminos_gcal_token_exp';

  let tokenClient = null;
  let gisLoading = null;
  let refreshPromise = null;
  let serverStatus = { configured: false, connected: false, hasDrive: false, hasGmail: false, checked: false, diag: null };

  const BRIDGE_URI = 'https://cheol7272.github.io/adflow-crm/oauth-bridge.html';

  function getClientId() {
    return (localStorage.getItem(CLIENT_ID_KEY) || '').trim();
  }

  function setClientId(id) {
    const val = (id || '').trim();
    if (val) localStorage.setItem(CLIENT_ID_KEY, val);
    else localStorage.removeItem(CLIENT_ID_KEY);
    tokenClient = null;
  }

  function getToken() {
    const tok = localStorage.getItem(TOKEN_KEY) || '';
    const exp = Number(localStorage.getItem(EXPIRY_KEY) || 0);
    if (!tok || Date.now() > exp - 30000) return '';
    return tok;
  }

  function setToken(accessToken, expiresInSec) {
    if (!accessToken) {
      localStorage.removeItem(TOKEN_KEY);
      localStorage.removeItem(EXPIRY_KEY);
      return;
    }
    localStorage.setItem(TOKEN_KEY, accessToken);
    localStorage.setItem(EXPIRY_KEY, String(Date.now() + (Number(expiresInSec || 3500) * 1000)));
  }

  function isConnected() {
    return Boolean((serverStatus.connected && serverStatus.configured) || (getClientId() && getToken()));
  }

  function isAutoRefreshActive() {
    return Boolean(serverStatus.connected && serverStatus.configured);
  }

  function getServerStatus() {
    return { ...serverStatus };
  }

  async function refreshFromServer() {
    if (refreshPromise) return refreshPromise;
    if (!global.AdFlowCloud || !global.AdFlowCloud.googleOAuth || !global.AdFlowCloud.getUser?.()) {
      return '';
    }
    refreshPromise = (async () => {
      try {
        const res = await global.AdFlowCloud.googleOAuth({ action: 'refresh' });
        if (res && res.ok && res.access_token) {
          serverStatus.configured = true;
          serverStatus.connected = true;
          serverStatus.checked = true;
          applyGrantedToken(res.access_token, res.expires_in, res.scope);
          serverStatus.hasDrive = localStorage.getItem('luminos_gcal_has_drive') === '1';
          serverStatus.hasGmail = localStorage.getItem('luminos_gcal_has_gmail') === '1';
          return res.access_token;
        }
        if (res && res.error === 'REFRESH_REVOKED') {
          serverStatus.connected = false;
          setToken('', 0);
        } else if (res && res.error === 'NOT_CONNECTED') {
          serverStatus.connected = false;
        }
        return '';
      } catch {
        return '';
      } finally {
        refreshPromise = null;
      }
    })();
    return refreshPromise;
  }

  async function ensureToken() {
    const existing = getToken();
    if (existing) return existing;
    if (global.AdFlowCloud?.getUser?.() && (serverStatus.connected || !serverStatus.checked)) {
      return refreshFromServer();
    }
    return '';
  }

  async function syncServerStatus() {
    if (!global.AdFlowCloud || !global.AdFlowCloud.googleOAuth || !global.AdFlowCloud.getUser?.()) {
      return serverStatus;
    }
    try {
      const res = await global.AdFlowCloud.googleOAuth({ action: 'status' });
      if (res && res.ok) {
        serverStatus = {
          configured: Boolean(res.configured),
          connected: Boolean(res.connected),
          hasDrive: Boolean(res.hasDrive),
          hasGmail: Boolean(res.hasGmail),
          checked: true,
          diag: res.diag || null
        };
        if (serverStatus.connected && serverStatus.configured && !getToken()) {
          await refreshFromServer();
        }
      }
    } catch { /* ignore */ }
    return serverStatus;
  }

  async function handleOAuthCodeFromUrl() {
    const params = new URLSearchParams(window.location.search || '');
    const code = params.get('google_code');
    if (!code) return null;
    try {
      const cleanUrl = window.location.pathname + (window.location.hash || '');
      history.replaceState(null, '', cleanUrl);
    } catch { /* ignore */ }
    return exchangeCode(code);
  }

  async function exchangeCode(code) {
    if (!code || !global.AdFlowCloud?.googleOAuth) return { ok: false, error: 'NO_CLOUD' };
    const res = await global.AdFlowCloud.googleOAuth({
      action: 'exchange',
      code,
      redirectUri: BRIDGE_URI
    });
    if (res && res.ok && res.access_token) {
      serverStatus = {
        configured: true,
        connected: true,
        hasDrive: String(res.scope || '').includes('drive.file'),
        hasGmail: String(res.scope || '').includes('gmail.send'),
        checked: true
      };
      applyGrantedToken(res.access_token, res.expires_in, res.scope);
      try {
        window.dispatchEvent(new CustomEvent('luminos:google-connected', {
          detail: { hasDrive: serverStatus.hasDrive, hasGmail: serverStatus.hasGmail, autoRefresh: true }
        }));
      } catch { /* ignore */ }
    }
    return res;
  }

  function loadGis() {
    if (global.google && global.google.accounts && global.google.accounts.oauth2) {
      return Promise.resolve();
    }
    if (gisLoading) return gisLoading;
    gisLoading = new Promise((resolve, reject) => {
      const s = document.createElement('script');
      s.src = 'https://accounts.google.com/gsi/client';
      s.async = true;
      s.defer = true;
      s.onload = () => resolve();
      s.onerror = () => reject(new Error('Google 인증 스크립트를 불러오지 못했습니다.'));
      document.head.appendChild(s);
    });
    return gisLoading;
  }

  function isAndroidWebView() {
    if (global.LuminoAndroid) return true;
    const ua = String(navigator.userAgent || '');
    return /; wv\)/i.test(ua) || (/Android/i.test(ua) && /Version\/[\d.]+/i.test(ua) && !/Chrome\/[\d.]+\s+Mobile\s+Safari/i.test(ua));
  }

  function applyGrantedToken(accessToken, expiresIn, grantedScopeStr) {
    setToken(accessToken, expiresIn);
    const grantedScope = String(grantedScopeStr || '');
    const hasDrive = !grantedScope || grantedScope.includes('drive.file');
    if (hasDrive) {
      localStorage.setItem('luminos_gcal_has_drive', '1');
      if (global.LuminosGDrive && global.LuminosGDrive.setToken) {
        global.LuminosGDrive.setToken(accessToken, expiresIn);
      }
    } else {
      localStorage.removeItem('luminos_gcal_has_drive');
    }
    const hasGmail = !grantedScope || grantedScope.includes('gmail.send');
    if (hasGmail) {
      localStorage.setItem('luminos_gcal_has_gmail', '1');
      if (global.LuminosGmail && global.LuminosGmail.setToken) {
        global.LuminosGmail.setToken(accessToken, expiresIn);
      }
    } else {
      localStorage.removeItem('luminos_gcal_has_gmail');
    }
  }

  function receiveNativeToken(accessToken, expiresIn, grantedScope) {
    if (!accessToken) return false;
    applyGrantedToken(accessToken, Number(expiresIn || 3500), grantedScope || '');
    try {
      window.dispatchEvent(new CustomEvent('luminos:google-connected', {
        detail: { hasDrive: localStorage.getItem('luminos_gcal_has_drive') === '1', hasGmail: localStorage.getItem('luminos_gcal_has_gmail') === '1' }
      }));
    } catch { /* ignore */ }
    return true;
  }

  async function connect() {
    const clientId = getClientId();
    if (!clientId) {
      throw new Error('먼저 설정 탭에서 Google OAuth 클라이언트 ID를 입력·저장해 주세요.');
    }
    // Check server status once so we know if permanent refresh_token flow is configured
    if (!serverStatus.checked && global.AdFlowCloud?.getUser?.()) {
      await syncServerStatus();
    }
    if (serverStatus.configured && global.AdFlowCloud?.getUser?.()) {
      if (isAndroidWebView()) {
        if (global.LuminoAndroid && typeof global.LuminoAndroid.startOAuthCodeInBrowser === 'function') {
          global.LuminoAndroid.startOAuthCodeInBrowser(clientId);
          return 'OAUTH_REDIRECTED';
        }
        if (global.LuminoAndroid && typeof global.LuminoAndroid.startOAuthInBrowser === 'function') {
          global.LuminoAndroid.startOAuthInBrowser(clientId);
          return 'OAUTH_REDIRECTED';
        }
        throw new Error('ANDROID_WEBVIEW_BLOCKED');
      }
      const stateVal = 'web_' + Date.now().toString(36);
      window.location.href = `${BRIDGE_URI}?mode=code&client_id=${encodeURIComponent(clientId)}&state=${encodeURIComponent(stateVal)}`;
      return 'OAUTH_REDIRECTED';
    }
    if (isAndroidWebView()) {
      if (global.LuminoAndroid && typeof global.LuminoAndroid.startOAuthInBrowser === 'function') {
        global.LuminoAndroid.startOAuthInBrowser(clientId);
        return 'OAUTH_REDIRECTED';
      }
      throw new Error('ANDROID_WEBVIEW_BLOCKED');
    }
    await loadGis();
    return new Promise((resolve, reject) => {
      tokenClient = global.google.accounts.oauth2.initTokenClient({
        client_id: clientId,
        scope: SCOPE,
        callback: (resp) => {
          if (resp.error) {
            reject(new Error(resp.error_description || resp.error));
            return;
          }
          applyGrantedToken(resp.access_token, resp.expires_in, resp.scope);
          resolve(resp.access_token);
        }
      });
      tokenClient.requestAccessToken({ prompt: getToken() ? '' : '' });
    });
  }

  function disconnect() {
    const tok = localStorage.getItem(TOKEN_KEY);
    if (tok && global.google && global.google.accounts && global.google.accounts.oauth2) {
      try { global.google.accounts.oauth2.revoke(tok, () => {}); } catch { /* ignore */ }
    }
    serverStatus.connected = false;
    if (global.AdFlowCloud?.googleOAuth && global.AdFlowCloud.getUser?.()) {
      global.AdFlowCloud.googleOAuth({ action: 'disconnect' }).catch(() => {});
    }
    setToken('', 0);
    localStorage.removeItem('luminos_gcal_has_drive');
    if (global.LuminosGDrive && global.LuminosGDrive.setToken) {
      global.LuminosGDrive.setToken('', 0);
    }
    localStorage.removeItem('luminos_gcal_has_gmail');
    if (global.LuminosGmail && global.LuminosGmail.setToken) {
      global.LuminosGmail.setToken('', 0);
    }
  }

  function toRfc3339Seoul(dateTimeStr, addMinutes = 0) {
    const m = String(dateTimeStr || '').match(/(\d{4})-(\d{2})-(\d{2})(?:[ T](\d{2}):(\d{2}))?/);
    let d;
    if (m) {
      d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]), Number(m[4] || 11), Number(m[5] || 0), 0);
    } else {
      d = new Date();
    }
    d.setMinutes(d.getMinutes() + addMinutes);
    const pad = (n) => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}:00+09:00`;
  }

  function buildEventPayload(mtg) {
    const summary = `[미팅] ${mtg.company || '광고주'}${mtg.branch ? ' (' + mtg.branch + ')' : ''}`;
    const description = [
      mtg.branch ? `지점명: ${mtg.branch}` : '',
      mtg.company ? `업체명: ${mtg.company}` : '',
      mtg.contactName ? `담당자: ${mtg.contactName}` : '',
      mtg.phone ? `연락처: ${mtg.phone}` : '',
      mtg.outcome ? `진행상태: ${mtg.outcome}` : '',
      (mtg.notes || mtg.summary) ? `참고사항: ${mtg.notes || mtg.summary}` : ''
    ].filter(Boolean).join('\n');

    return {
      summary,
      location: mtg.branch || '',
      description,
      start: {
        dateTime: toRfc3339Seoul(mtg.date, 0),
        timeZone: 'Asia/Seoul'
      },
      end: {
        dateTime: toRfc3339Seoul(mtg.date, 60),
        timeZone: 'Asia/Seoul'
      },
      // Reminders OFF by default as requested
      reminders: {
        useDefault: false,
        overrides: []
      }
    };
  }

  async function createMeetingEvent(mtg) {
    const tok = await ensureToken();
    if (!tok) throw new Error('GCAL_NOT_CONNECTED');
    const res = await fetch('https://www.googleapis.com/calendar/v3/calendars/primary/events', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${tok}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify(buildEventPayload(mtg))
    });
    if (res.status === 401) {
      setToken('', 0);
    localStorage.removeItem('luminos_gcal_has_drive');
    if (global.LuminosGDrive && global.LuminosGDrive.setToken) {
      global.LuminosGDrive.setToken('', 0);
    }
    localStorage.removeItem('luminos_gcal_has_gmail');
    if (global.LuminosGmail && global.LuminosGmail.setToken) {
      global.LuminosGmail.setToken('', 0);
    }
      throw new Error('GCAL_TOKEN_EXPIRED');
    }
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err?.error?.message || `구글 캘린더 등록 오류 (${res.status})`);
    }
    const data = await res.json();
    return { id: data.id || '', htmlLink: data.htmlLink || '' };
  }

  async function updateMeetingEvent(gcalEventId, mtg) {
    const tok = await ensureToken();
    if (!tok || !gcalEventId) return false;
    const res = await fetch(`https://www.googleapis.com/calendar/v3/calendars/primary/events/${encodeURIComponent(gcalEventId)}`, {
      method: 'PATCH',
      headers: {
        Authorization: `Bearer ${tok}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify(buildEventPayload(mtg))
    });
    if (res.status === 401) setToken('', 0);
    return res.ok;
  }

  async function deleteMeetingEvent(gcalEventId) {
    const tok = await ensureToken();
    if (!tok || !gcalEventId) return false;
    const res = await fetch(`https://www.googleapis.com/calendar/v3/calendars/primary/events/${encodeURIComponent(gcalEventId)}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${tok}` }
    });
    if (res.status === 401) {
      setToken('', 0);
    localStorage.removeItem('luminos_gcal_has_drive');
    if (global.LuminosGDrive && global.LuminosGDrive.setToken) {
      global.LuminosGDrive.setToken('', 0);
    }
    localStorage.removeItem('luminos_gcal_has_gmail');
    if (global.LuminosGmail && global.LuminosGmail.setToken) {
      global.LuminosGmail.setToken('', 0);
    }
      throw new Error('GCAL_TOKEN_EXPIRED');
    }
    // 204 deleted, or 404/410 already removed
    return res.ok || res.status === 404 || res.status === 410;
  }

  global.LuminosGCal = {
    getClientId,
    setClientId,
    isConnected,
    isAutoRefreshActive,
    getServerStatus,
    syncServerStatus,
    refreshFromServer,
    ensureToken,
    handleOAuthCodeFromUrl,
    exchangeCode,
    isAndroidWebView,
    receiveNativeToken,
    hasToken: () => Boolean(getToken()),
    connect,
    disconnect,
    createMeetingEvent,
    updateMeetingEvent,
    deleteMeetingEvent
  };
})(window);
