/* 루미노미디어 CRM/ERP — Advertising Agency Single Page Application */
(function () {
  'use strict';

  const STAGE_MAP = {
    new: { label: '신규 리드', badge: 'badge-sky' },
    meeting: { label: '미팅 진행', badge: 'badge-purple' },
    quoted: { label: '견적 발송', badge: 'badge-amber' },
    review: { label: '계약 검토', badge: 'badge-primary' },
    contracted: { label: '계약 완료', badge: 'badge-emerald' },
    lost: { label: '보류/실주', badge: 'badge-neutral' }
  };

  const QUOTE_STATUS = {
    draft: { label: '작성 중', badge: 'badge-neutral' },
    sent: { label: '발송 완료', badge: 'badge-primary' },
    approved: { label: '승인됨', badge: 'badge-emerald' },
    rejected: { label: '보류/거절', badge: 'badge-rose' }
  };

  const VIEW_META = {
    dashboard: { title: '대시보드', sub: '오늘의 광고 집행·수금·영업 현황' },
    leads: { title: '광고주', sub: '예비 광고주 파이프라인 및 담당 정보' },
    meetings: { title: '미팅 · 캘린더', sub: '텍스트 붙여넣기 자동 등록 및 구글 캘린더 연동' },
    quotes: { title: '견적서', sub: '견적서 작성, 미리보기, PDF 인쇄 및 발송' },
    contracts: { title: '계약서 · OCR', sub: '계약서 이미지 자동 추출 및 원본 보관' },
    campaigns: { title: '광고 집행 · 알림', sub: '진행률 모니터링 및 종료 전 D-N 알림' },
    payments: { title: '수금 스케줄', sub: '회차별 입금 일정, 세금계산서, 연체 관리' },
    admin: { title: '관리자 · 회원 승인', sub: '회원 가입 승인, 역할 부여 및 메뉴별 권한 관리' },
    settings: { title: '설정 · 클라우드', sub: 'Supabase 계정, Google Drive 백업, 공급자 정보' }
  };

  const PERM_ITEMS = [
    ['leads', '광고주'],
    ['meetings', '미팅'],
    ['quotes', '견적서'],
    ['contracts', '계약서'],
    ['campaigns', '캠페인'],
    ['payments', '수금'],
    ['proposals', '제안서']
  ];

  const CHANNELS = ['네이버 검색광고', '네이버 쇼핑검색', '네이버 플레이스', '메타 광고', '인스타그램', '유튜브', '구글 GDN', '당근마켓', '카카오 모먼트', '틱톡'];

  const state = {
    view: 'dashboard',
    search: '',
    tabSearch: { leads: '', meetings: '', quotes: '', contracts: '', payments: '' },
    leadStageFilter: 'all',
    quoteStatusFilter: 'all',
    quoteSubTab: 'quotes',
    cardDraft: null,
    campaignFilter: 'all',
    paymentFilter: 'all',
    paymentMonth: '',
    paymentDate: '',
    paymentViewAll: false,
    showPaymentCalendar: true,
    meetingOutcomeFilter: 'all',
    meetingMonth: '',
    meetingDate: '',
    showMeetingCalendar: true,
    meetingDraft: null,
    meetingMultiDraft: null,
    meetingMultiSyncLead: false,
    meetingSubTab: 'list',
    cloudMode: false,
    cloudUser: null,
    profile: null,
    adminUsers: [],
    adminFilter: 'all',
    serverInfo: null,
    db: null,
    version: 0,
    syncOnline: true,
    // Contract OCR draft workspace
    ocrDraft: null,
    contractMediaDraft: [],
    activeModalClose: null
  };

  // ---------- Utilities ----------
  const esc = (s) => String(s ?? '')
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;').replace(/'/g, '&#39;');

  const renderCallBtn = (num) => {
    const raw = String(num || '').trim();
    const digits = raw.replace(/[^\d+]/g, '');
    if (digits.length < 4) return '';
    return `<a href="tel:${esc(digits)}" class="mini-action-btn mini-call-btn" title="${esc(raw)} 전화 걸기" aria-label="전화 걸기">📞</a>`;
  };

  const renderPhoneHtml = (phoneStr) => {
    const s = String(phoneStr || '').trim();
    if (!s) return '-';
    const parts = s.split(/\s*[\/,]\s*/).filter(Boolean);
    return parts.map((p) => `<span class="inline-contact">${esc(p)}${renderCallBtn(p)}</span>`).join(' / ');
  };

  const renderMailBtn = (emailStr) => {
    const em = String(emailStr || '').trim();
    if (!em || !em.includes('@')) return '';
    return `<a href="mailto:${esc(em)}" class="mini-action-btn mini-mail-btn" title="${esc(em)} 메일 보내기" aria-label="메일 보내기">M</a>`;
  };

  const renderEmailHtml = (emailStr) => {
    const em = String(emailStr || '').trim();
    if (!em) return '-';
    return `<span class="inline-contact">${esc(em)}${renderMailBtn(em)}</span>`;
  };

  const won = (n) => {
    const num = Math.round(Number(n) || 0);
    return num.toLocaleString('ko-KR') + '원';
  };

  const wonShort = (n) => {
    const num = Math.round(Number(n) || 0);
    if (Math.abs(num) >= 100000000) return (num / 100000000).toFixed(1).replace(/\.0$/, '') + '억';
    if (Math.abs(num) >= 10000) return Math.round(num / 10000).toLocaleString('ko-KR') + '만';
    return num.toLocaleString('ko-KR');
  };

  const todayStr = () => {
    const d = new Date();
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
  };

  const addDays = (isoDate, days) => {
    const base = isoDate ? new Date(isoDate + 'T00:00:00') : new Date();
    base.setDate(base.getDate() + Number(days || 0));
    const y = base.getFullYear();
    const m = String(base.getMonth() + 1).padStart(2, '0');
    const day = String(base.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
  };

  const daysUntil = (isoDate) => {
    if (!isoDate) return null;
    const t = new Date(todayStr() + 'T00:00:00').getTime();
    const d = new Date(isoDate + 'T00:00:00').getTime();
    return Math.round((d - t) / 86400000);
  };

  const dDayLabel = (d) => {
    if (d === null || isNaN(d)) return '-';
    if (d === 0) return 'D-Day';
    if (d > 0) return `D-${d}`;
    return `D+${Math.abs(d)}`;
  };

  const uid = (prefix) => `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;

  const toNum = (v) => {
    const n = Number(String(v ?? '').replace(/[^\d.-]/g, ''));
    return isNaN(n) ? 0 : n;
  };

  const toast = (msg, type = 'default') => {
    const el = document.createElement('div');
    el.className = 'toast ' + (type !== 'default' ? type : '');
    el.textContent = msg;
    document.getElementById('toastStack').appendChild(el);
    setTimeout(() => {
      el.style.opacity = '0';
      el.style.transition = 'opacity 0.25s';
      setTimeout(() => el.remove(), 260);
    }, 2800);
  };

  const TAB_SEARCH_META = {
    leads: '광고주 상호명, 담당자, 업종, 계약 매체, 결제방식 검색...',
    meetings: '업체명, 지점명, 담당자, 연락처, 참고사항 검색...',
    quotes: '견적번호, 업체명, 견적명, 담당자 검색...',
    contracts: '계약일자, 광고주, 매체명, 사업자번호, 주소, 대표번호, 담당자 검색...',
    payments: '광고주, 계약명, 회차, 수금방식, 메모 검색...'
  };

  const getActiveSearchQuery = () => {
    const localQ = (state.tabSearch && state.tabSearch[state.view]) || '';
    return (localQ || state.search || '').trim().toLowerCase();
  };

  const matchSearch = (...fields) => {
    const q = getActiveSearchQuery();
    if (!q) return true;
    return fields.some((f) => String(f ?? '').toLowerCase().includes(q));
  };

  function syncTabSearchBar() {
    const wrap = document.getElementById('tabSearchWrap');
    const inp = document.getElementById('tabSearchInput');
    const clr = document.getElementById('tabSearchClear');
    if (!wrap || !inp || !clr) return;
    const ph = state.view === 'quotes' && state.quoteSubTab === 'cards'
      ? '명함 상호명, 성함, 직함, 연락처, 이메일, 주소 검색...'
      : (state.view === 'quotes' && state.quoteSubTab === 'proposals'
          ? '제안서 제목, 파일명, 메모 검색...'
          : TAB_SEARCH_META[state.view]);
    if (!ph) {
      wrap.classList.add('hidden');
      return;
    }
    wrap.classList.remove('hidden');
    inp.placeholder = ph;
    const val = state.tabSearch[state.view] || '';
    if (document.activeElement !== inp && inp.value !== val) {
      inp.value = val;
    }
    clr.classList.toggle('hidden', !val);
  }

  // ---------- API Layer ----------
  async function api(path, options = {}) {
    const res = await fetch(path, {
      headers: { 'Content-Type': 'application/json' },
      ...options
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || `요청 오류 (${res.status})`);
    return data;
  }

  const isLocalOrigin = () => {
    const h = window.location.hostname;
    return h === 'localhost' || h === '127.0.0.1' || /^192\.168\./.test(h) || /^10\./.test(h) || /^172\.(1[6-9]|2\d|3[01])\./.test(h);
  };

  function updateCloudButton() {
    const btn = document.getElementById('btnCloudAuth');
    if (!btn) return;
    if (state.cloudMode && state.cloudUser) {
      btn.textContent = `☁️ ${state.cloudUser.email} (연결됨)`;
      btn.style.borderColor = 'var(--primary)';
      btn.style.color = 'var(--primary)';
      btn.style.background = 'var(--primary-soft)';
    } else {
      btn.textContent = '☁️ 클라우드 로그인';
      btn.style.borderColor = '';
      btn.style.color = '';
      btn.style.background = '';
    }
  }

  async function waitForCloudSdk(timeoutMs = 3500) {
    const start = Date.now();
    while (Date.now() - start < timeoutMs) {
      if (window.AdFlowCloud && window.AdFlowCloud.isAvailable()) return true;
      await new Promise((r) => setTimeout(r, 120));
    }
    return Boolean(window.AdFlowCloud && window.AdFlowCloud.isAvailable());
  }

  function isAdminUser() {
    return Boolean(state.cloudMode && state.profile && state.profile.role === 'admin' && state.profile.status === 'approved');
  }

  function hasPermission(key) {
    if (!state.cloudMode || !state.profile) return true;
    if (state.profile.role === 'admin') return true;
    const perms = state.profile.permissions || {};
    return perms[key] !== false;
  }

  function syncPermissionNav() {
    const adminBtn = document.getElementById('navAdmin');
    if (adminBtn) adminBtn.classList.toggle('hidden', !isAdminUser());
    const pendingBadge = document.getElementById('badgeAdminPending');
    if (pendingBadge) {
      const pendingCnt = (state.adminUsers || []).filter((u) => u.status === 'pending').length;
      pendingBadge.textContent = pendingCnt;
      pendingBadge.classList.toggle('hidden', !isAdminUser() || pendingCnt === 0);
    }
    const permKeys = ['leads', 'meetings', 'quotes', 'contracts', 'campaigns', 'payments'];
    document.querySelectorAll('[data-view]').forEach((btn) => {
      const v = btn.dataset.view;
      if (permKeys.includes(v)) {
        btn.classList.toggle('hidden', !hasPermission(v));
      }
    });
  }

  function renderPendingApprovalScreen(profile) {
    closeModal();
    document.body.classList.add('auth-locked');
    const container = document.getElementById('viewContainer');
    const status = profile?.status || 'pending';
    const isRejected = status === 'rejected';
    const isSuspended = status === 'suspended';
    const title = isRejected ? '가입 승인이 거절되었습니다' : (isSuspended ? '이용이 정지된 계정입니다' : '관리자 승인 대기 중입니다');
    const badgeCls = (isRejected || isSuspended) ? 'badge-rose' : 'badge-amber';
    const badgeTxt = isRejected ? '거절됨' : (isSuspended ? '이용 정지' : '승인 대기');
    container.innerHTML = `
      <div class="login-card" style="text-align:center;">
        <img src="./luminos-logo.png" alt="LUMINOS Media" class="login-logo" />
        <div><span class="badge ${badgeCls}" style="font-size:12.5px;padding:4px 12px;">${badgeTxt}</span></div>
        <h2 style="margin:6px 0 0;font-size:18px;font-weight:800;">${title}</h2>
        <div style="font-size:13px;color:var(--text-secondary);line-height:1.65;">
          계정: <strong>${esc(state.cloudUser?.email || profile?.email || '')}</strong><br/>
          ${isRejected || isSuspended
            ? '자세한 내용은 관리자에게 문의해 주세요.'
            : '신규 회원가입 계정은 <strong>관리자 승인</strong> 완료 후 이용하실 수 있습니다.<br/>승인 후 각 계정별 독립된 DB 공간이 열립니다.'}
        </div>
        <div style="display:flex;flex-direction:column;gap:8px;width:100%;margin-top:6px;">
          <button type="button" class="btn btn-primary btn-block" id="btnRefreshApproval">🔄 승인 상태 다시 확인</button>
          <button type="button" class="btn btn-block" id="btnPendingLogout">로그아웃</button>
        </div>
      </div>
    `;
    const refBtn = container.querySelector('#btnRefreshApproval');
    if (refBtn) refBtn.onclick = () => loadAll(true);
    const outBtn = container.querySelector('#btnPendingLogout');
    if (outBtn) {
      outBtn.onclick = async () => {
        await window.AdFlowCloud.signOut();
        state.cloudMode = false;
        state.cloudUser = null;
        state.profile = null;
        renderLoginScreen();
      };
    }
  }

  function renderLoginScreen(initError = '') {
    closeModal();
    document.body.classList.add('auth-locked');
    const container = document.getElementById('viewContainer');
    let mode = 'login';
    const sdkReady = Boolean(window.AdFlowCloud && window.AdFlowCloud.isAvailable());

    const draw = () => {
      container.innerHTML = `
        <div class="login-card">
          <img src="./luminos-logo.png" alt="LUMINOS Media" class="login-logo" />
          <div class="login-sub">광고대행 CRM · ERP 클라우드 로그인</div>

          <div class="seg-toggle" style="align-self:center;width:100%;display:grid;grid-template-columns:1fr 1fr;">
            <button type="button" class="seg-btn ${mode === 'login' ? 'active' : ''}" data-fs-mode="login">로그인</button>
            <button type="button" class="seg-btn ${mode === 'signup' ? 'active' : ''}" data-fs-mode="signup">회원가입</button>
          </div>

          ${!sdkReady ? `
            <div style="background:var(--amber-soft);border:1px solid #f4d392;border-radius:10px;padding:10px 12px;font-size:12.5px;color:#7a4600;">
              클라우드 연결 모듈을 불러오지 못했습니다. 네트워크 상태를 확인한 뒤 아래 버튼을 눌러 주세요.
            </div>
            <button type="button" class="btn btn-primary btn-block" id="btnRetryCloud">🔄 다시 연결하기</button>
          ` : `
            <form id="fsAuthForm" class="stack" style="gap:12px;">
              ${mode === 'signup' ? `
                <div class="form-group">
                  <label>이름 / 소속</label>
                  <input type="text" class="input" name="displayName" placeholder="예: 홍길동 (영업팀)" />
                </div>
              ` : ''}
              <div class="form-group">
                <label>이메일</label>
                <input type="email" class="input" name="email" autocomplete="email" inputmode="email" required placeholder="name@example.com" />
              </div>
              <div class="form-group">
                <label>비밀번호 (6자 이상)</label>
                <input type="password" class="input" name="password" autocomplete="${mode === 'login' ? 'current-password' : 'new-password'}" required minlength="6" placeholder="••••••••" />
              </div>
              ${mode === 'signup' ? `<div class="help-text" style="text-align:center;">회원가입 후 <strong>관리자 승인</strong>을 받아야 이용할 수 있습니다.</div>` : ''}
              <div id="fsAuthMsg" style="font-size:12.5px;color:var(--rose);min-height:16px;">${esc(initError)}</div>
              <button type="submit" class="btn btn-primary btn-block" style="height:44px;font-size:14.5px;">
                ${mode === 'login' ? '로그인' : '가입 승인 요청'}
              </button>
            </form>
          `}
        </div>
      `;

      container.querySelectorAll('[data-fs-mode]').forEach((b) => {
        b.onclick = () => { mode = b.dataset.fsMode; initError = ''; draw(); };
      });
      const retryBtn = container.querySelector('#btnRetryCloud');
      if (retryBtn) retryBtn.onclick = () => window.location.reload();

      const form = container.querySelector('#fsAuthForm');
      const msg = container.querySelector('#fsAuthMsg');
      if (form) {
        form.onsubmit = async (e) => {
          e.preventDefault();
          const btn = form.querySelector('button[type="submit"]');
          btn.disabled = true;
          msg.style.color = 'var(--text-muted)';
          msg.textContent = mode === 'login' ? '로그인 중…' : '계정 생성 중…';
          const fd = new FormData(form);
          try {
            if (mode === 'login') {
              await window.AdFlowCloud.signIn(fd.get('email').trim(), fd.get('password'));
              document.body.classList.remove('auth-locked');
              toast('로그인 완료!', 'success');
              await loadAll(true);
            } else {
              const res = await window.AdFlowCloud.signUp(fd.get('email').trim(), fd.get('password'), (fd.get('displayName') || '').trim());
              if (res.session) {
                toast('가입 요청 완료! 관리자 승인 후 이용하실 수 있습니다.', 'success');
                await loadAll(true);
              } else {
                msg.style.color = 'var(--emerald)';
                msg.textContent = '가입 요청 접수! 이메일 인증 및 관리자 승인 완료 후 로그인하세요.';
                btn.disabled = false;
              }
            }
          } catch (err) {
            msg.style.color = 'var(--rose)';
            msg.textContent = err.message || '인증 실패';
            btn.disabled = false;
          }
        };
      }
    };
    draw();
  }

  async function loadAll(silent = false) {
    try {
      const sdkOk = await waitForCloudSdk(isLocalOrigin() ? 800 : 3500);

      // Check Supabase session first
      if (sdkOk && window.AdFlowCloud && window.AdFlowCloud.isAvailable()) {
        const user = await window.AdFlowCloud.getSessionUser();
        if (user) {
          state.cloudMode = true;
          state.cloudUser = user;
          let profile = null;
          try {
            profile = await window.AdFlowCloud.getMyProfile();
          } catch { profile = null; }
          state.profile = profile;
          if (!profile || profile.status !== 'approved') {
            setSyncStatus(true);
            updateCloudButton();
            syncPermissionNav();
            renderPendingApprovalScreen(profile);
            return;
          }
          document.body.classList.remove('auth-locked');
          state.db = await window.AdFlowCloud.loadAll();
          state.version = Number(state.db.version || 1);
          if (profile.role === 'admin') {
            try { state.adminUsers = await window.AdFlowCloud.listAllProfiles(); } catch { state.adminUsers = []; }
          } else {
            state.adminUsers = [];
          }
          if (!state.serverInfo && isLocalOrigin()) {
            state.serverInfo = await api('/api/info').catch(() => null);
          }
          setSyncStatus(true);
          updateCloudButton();
          syncPermissionNav();
          syncTabSearchBar();
          updateBadges();
          render();
          syncAndroidMeetingAlarms();
          scheduleBrowserMorningTimer();
          if (!silent) {
            checkAutoBrowserNotification();
            checkMorningMeetingNotification();
          }
          return;
        }
      }

      state.cloudMode = false;
      state.cloudUser = null;
      updateCloudButton();

      if (!isLocalOrigin()) {
        // Deployed online / Android APK: always show full-page non-dismissible login screen
        state.db = { settings: {}, leads: [], meetings: [], quotes: [], contracts: [], campaigns: [], payments: [], dismissedAlerts: [] };
        setSyncStatus(false);
        renderLoginScreen();
        return;
      }

      document.body.classList.remove('auth-locked');
      const [db, info] = await Promise.all([api('/api/state'), api('/api/info')]);
      state.db = db;
      state.version = Number(db.version || 0);
      state.serverInfo = info;
      setSyncStatus(true);
      syncTabSearchBar();
      updateBadges();
      render();
      syncAndroidMeetingAlarms();
      scheduleBrowserMorningTimer();
      if (!silent) {
        checkAutoBrowserNotification();
        checkMorningMeetingNotification();
      }
    } catch (err) {
      setSyncStatus(false);
      if (!isLocalOrigin()) {
        renderLoginScreen('연결 오류: ' + (err.message || '네트워크를 확인해 주세요.'));
      } else if (!silent) {
        toast('연결 실패: ' + err.message, 'error');
      }
    }
  }

  function setSyncStatus(online) {
    state.syncOnline = online;
    const pill = document.getElementById('syncPill');
    const txt = document.getElementById('syncText');
    if (!pill || !txt) return;
    pill.classList.toggle('offline', !online);
    if (state.cloudMode && state.cloudUser) {
      txt.textContent = online ? '☁️ Supabase 동기화 중' : '클라우드 연결 끊김';
    } else {
      txt.textContent = online ? '실시간 동기화 중 (v' + state.version + ')' : '서버 연결 끊김';
    }
  }

  async function saveEntity(col, item) {
    if (state.cloudMode && state.cloudUser && window.AdFlowCloud) {
      const saved = await window.AdFlowCloud.upsertEntity(col, item);
      const list = state.db[col] || [];
      const idx = list.findIndex((x) => x.id === item.id);
      if (idx >= 0) list[idx] = saved;
      else list.unshift(saved);
      state.db[col] = list;
      state.version = Date.now();
      setSyncStatus(true);
      updateBadges();
      render();
      if (col === 'meetings') syncAndroidMeetingAlarms();
      return saved;
    }
    const resp = await api('/api/entity/' + col, {
      method: 'POST',
      body: JSON.stringify(item)
    });
    const list = state.db[col] || [];
    const idx = list.findIndex((x) => x.id === item.id);
    if (idx >= 0) list[idx] = resp.item;
    else list.unshift(resp.item);
    state.db[col] = list;
    state.version = Number(resp.version || state.version + 1);
    setSyncStatus(true);
    updateBadges();
    render();
    if (col === 'meetings') syncAndroidMeetingAlarms();
    return resp.item;
  }

  async function deleteEntity(col, id) {
    if (state.cloudMode && state.cloudUser && window.AdFlowCloud) {
      await window.AdFlowCloud.removeEntity(col, id);
      state.db[col] = (state.db[col] || []).filter((x) => x.id !== id);
      state.version = Date.now();
      setSyncStatus(true);
      updateBadges();
      render();
      if (col === 'meetings') syncAndroidMeetingAlarms();
      return;
    }
    const resp = await api('/api/entity/' + col + '/' + encodeURIComponent(id), {
      method: 'DELETE'
    });
    state.db[col] = (state.db[col] || []).filter((x) => x.id !== id);
    state.version = Number(resp.version || state.version + 1);
    setSyncStatus(true);
    updateBadges();
    render();
    if (col === 'meetings') syncAndroidMeetingAlarms();
  }

  async function uploadImage(dataUrl, filename) {
    // Media policy: images & videos are stored ONLY in Google Drive (never Supabase Storage or local uploads/)
    if (window.LuminosGDrive && window.LuminosGDrive.isConnected()) {
      return window.LuminosGDrive.uploadDataUrl(dataUrl, filename, 'Contracts');
    }
    return {
      ok: true,
      url: '',
      skippedStorage: true,
      storage: 'none',
      filename
    };
  }

  function formatBytesShort(bytes) {
    const n = Number(bytes || 0);
    if (!n) return '';
    if (n >= 1024 * 1024) return (n / (1024 * 1024)).toFixed(1) + 'MB';
    if (n >= 1024) return Math.round(n / 1024) + 'KB';
    return n + 'B';
  }

  function renderMediaAssetsRows(list, removeAttr = 'data-remove-media-idx') {
    const arr = Array.isArray(list) ? list : [];
    if (arr.length === 0) {
      return `<div style="font-size:12px;color:var(--text-muted);padding:6px 2px;">등록된 광고 영상/포스터가 없습니다. 우측 <strong>+</strong> 버튼으로 추가하세요 (구글 드라이브 전용 저장).</div>`;
    }
    return arr.map((m, idx) => {
      const isVideo = m.type === 'video' || String(m.mimeType || '').startsWith('video/');
      const icon = isVideo ? '🎬' : (m.type === 'link' ? '🔗' : '🖼️');
      const sizeTxt = m.size ? ` · ${formatBytesShort(m.size)}` : '';
      return `
        <div style="display:flex;align-items:center;gap:8px;padding:7px 10px;border:1px solid var(--border);border-radius:8px;background:#fff;">
          <span style="font-size:16px;flex-shrink:0;">${icon}</span>
          <div style="min-width:0;flex:1;">
            <div style="font-size:12.5px;font-weight:700;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${esc(m.name || (isVideo ? '광고 영상' : '광고 포스터'))}</div>
            <div style="font-size:11px;color:var(--text-muted);overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">
              ${m.storage === 'gdrive' ? 'Google Drive 저장됨' : '외부 링크'}${sizeTxt}
            </div>
          </div>
          ${m.url ? `<a href="${esc(m.url)}" target="_blank" rel="noopener" class="btn btn-sm btn-soft" style="flex-shrink:0;">보기</a>` : ''}
          <button type="button" class="btn btn-sm btn-danger" ${removeAttr}="${idx}" style="flex-shrink:0;padding:0 9px;">삭제</button>
        </div>
      `;
    }).join('');
  }

  async function uploadMediaFilesToDrive(files, onStatus) {
    const uploaded = [];
    if (!window.LuminosGDrive || !window.LuminosGDrive.isConnected()) {
      toast('Google Drive가 연결되어 있지 않습니다. 설정 탭에서 [구글 캘린더 · 드라이브 연결] 후 업로드하거나 [+ 링크]로 주소를 등록해 주세요.', 'warn');
      return uploaded;
    }
    const fileArr = Array.from(files || []);
    for (let i = 0; i < fileArr.length; i++) {
      const f = fileArr[i];
      if (onStatus) onStatus(`Google Drive 업로드 중… (${i + 1}/${fileArr.length}: ${f.name})`);
      try {
        const res = await window.LuminosGDrive.uploadBlob(f, f.name, 'AdMedia');
        const isVideo = String(f.type || '').startsWith('video/') || /\.(mp4|mov|webm|mkv|avi)$/i.test(f.name || '');
        uploaded.push({
          name: res.name || f.name,
          url: res.url,
          fileId: res.fileId || '',
          mimeType: res.mimeType || f.type || '',
          size: res.size || f.size || 0,
          type: isVideo ? 'video' : 'image',
          storage: 'gdrive',
          uploadedAt: new Date().toISOString()
        });
      } catch (err) {
        toast(`${f.name} 업로드 실패: ${err.message}`, 'error');
      }
    }
    if (onStatus) onStatus(uploaded.length ? `✅ ${uploaded.length}개 파일 Google Drive 저장 완료` : '');
    return uploaded;
  }

  function promptAddMediaLink(targetList, onAdded) {
    const url = prompt('광고 영상 / 포스터 Google Drive 또는 공유 URL을 붙여넣으세요:');
    if (!url || !url.trim()) return;
    const cleanUrl = url.trim();
    const nameInput = prompt('표시할 파일명 (예: 이문아이파크_15초_영상, 봄시즌_포스터)', '');
    const isVideo = /(youtube|youtu\.be|mp4|mov|webm|video)/i.test(cleanUrl + ' ' + (nameInput || ''));
    targetList.push({
      name: (nameInput || '').trim() || (isVideo ? '광고 영상 링크' : '광고 포스터 링크'),
      url: cleanUrl,
      fileId: '',
      mimeType: '',
      size: 0,
      type: isVideo ? 'video' : 'link',
      storage: cleanUrl.includes('drive.google.com') ? 'gdrive' : 'link',
      uploadedAt: new Date().toISOString()
    });
    if (onAdded) onAdded();
    toast('광고 영상/포스터 링크를 추가했습니다.', 'success');
  }

  // Live multi-device sync check (local server mode)
  setInterval(async () => {
    if (document.hidden || !state.db || state.cloudMode || !isLocalOrigin()) return;
    try {
      const v = await api('/api/version');
      setSyncStatus(true);
      if (Number(v.version) !== state.version) {
        const db = await api('/api/state');
        state.db = db;
        state.version = Number(db.version || 0);
        setSyncStatus(true);
        updateBadges();
        if (document.getElementById('modalBackdrop').classList.contains('hidden') && state.view !== 'contracts' && state.view !== 'meetings') {
          render();
        }
      }
    } catch {
      setSyncStatus(false);
    }
  }, 4000);

  // ---------- Computed Alerts ----------
  function computeAlerts() {
    if (!state.db) return [];
    const defaultDays = Number(state.db.settings?.defaultAlertDays ?? 7);
    const dismissed = new Set(state.db.dismissedAlerts || []);
    const alerts = [];

    // Campaign ending soon or ended
    for (const c of state.db.campaigns || []) {
      if (c.status === 'ended' || c.status === 'renewed' || c.status === 'paused') continue;
      const d = daysUntil(c.endDate);
      const thresh = Number(c.alertDaysBefore ?? defaultDays);
      if (d !== null && d <= thresh) {
        const key = `cmp:${c.id}:${c.endDate}`;
        if (dismissed.has(key)) continue;
        alerts.push({
          key,
          type: 'campaign',
          severity: d <= 2 ? 'urgent' : 'warn',
          title: d < 0 ? `[종료 경과] ${c.clientCompany} - ${c.name}` : d === 0 ? `[오늘 종료] ${c.clientCompany} - ${c.name}` : `[종료 ${dDayLabel(d)}] ${c.clientCompany} - ${c.name}`,
          desc: `집행 종료일 ${c.endDate} (알림 기준 D-${thresh}) · 연장 여부 확인 필요`,
          targetView: 'campaigns',
          itemId: c.id
        });
      }
    }

    // Overdue & due-soon payments
    for (const p of state.db.payments || []) {
      if (p.status === 'paid') continue;
      const d = daysUntil(p.dueDate);
      if (d !== null && d < 0) {
        const key = `pay-overdue:${p.id}:${p.dueDate}`;
        if (dismissed.has(key)) continue;
        alerts.push({
          key,
          type: 'payment',
          severity: 'urgent',
          title: `[수금 연체 ${Math.abs(d)}일] ${p.clientCompany} · ${p.label}`,
          desc: `예정일 ${p.dueDate} · 금액 ${won(p.amount)}`,
          targetView: 'payments',
          itemId: p.id
        });
      } else if (d !== null && d <= 3) {
        const key = `pay-soon:${p.id}:${p.dueDate}`;
        if (dismissed.has(key)) continue;
        alerts.push({
          key,
          type: 'payment',
          severity: 'warn',
          title: `[수금 ${dDayLabel(d)}] ${p.clientCompany} · ${p.label}`,
          desc: `예정일 ${p.dueDate} · 금액 ${won(p.amount)}`,
          targetView: 'payments',
          itemId: p.id
        });
      }
    }

    // Today's follow-up meetings
    for (const l of state.db.leads || []) {
      if (l.stage === 'contracted' || l.stage === 'lost') continue;
      const d = daysUntil(l.nextActionDate);
      if (d !== null && d <= 0) {
        const key = `lead:${l.id}:${l.nextActionDate}`;
        if (dismissed.has(key)) continue;
        alerts.push({
          key,
          type: 'lead',
          severity: 'info',
          title: `[미팅/팔로업 ${d === 0 ? '오늘' : dDayLabel(d)}] ${l.company}`,
          desc: `담당: ${l.contactName || '-'} · 단계: ${STAGE_MAP[l.stage]?.label || l.stage}`,
          targetView: 'leads',
          itemId: l.id
        });
      }
    }

    alerts.sort((a, b) => {
      const rank = { urgent: 0, warn: 1, info: 2 };
      return rank[a.severity] - rank[b.severity];
    });
    return alerts;
  }

  function updateBadges() {
    if (!state.db) return;
    const alerts = computeAlerts();
    const cmpCount = alerts.filter((a) => a.type === 'campaign').length;
    const payOverdue = (state.db.payments || []).filter((p) => p.status !== 'paid' && daysUntil(p.dueDate) < 0).length;

    const setBadge = (id, count) => {
      const el = document.getElementById(id);
      if (!el) return;
      el.textContent = count > 99 ? '99+' : String(count);
      el.classList.toggle('hidden', count === 0);
    };

    setBadge('badgeDashboard', alerts.length);
    setBadge('badgeCampaigns', cmpCount);
    setBadge('badgePayments', payOverdue);
    setBadge('bnavBadgeCampaigns', cmpCount);
    setBadge('bnavBadgePayments', payOverdue);
    setBadge('topbarAlertDot', alerts.length);
  }

  function canUseNotifications() {
    return typeof window !== 'undefined' && 'Notification' in window && window.isSecureContext;
  }

  const MORNING_ALARM_KEY = 'luminos_mtg_8am_enabled';
  const MORNING_SENT_KEY = 'luminos_mtg_8am_sent_date';
  let morningAlarmTimer = null;

  function isMorningAlarmEnabled() {
    if (window.LuminoAndroid && typeof window.LuminoAndroid.isMeetingAlarmEnabled === 'function') {
      try { return Boolean(window.LuminoAndroid.isMeetingAlarmEnabled()); } catch { /* ignore */ }
    }
    return localStorage.getItem(MORNING_ALARM_KEY) !== '0';
  }

  function syncAndroidMeetingAlarms() {
    if (!window.LuminoAndroid || typeof window.LuminoAndroid.syncMeetings !== 'function') return;
    try {
      const compact = (state.db?.meetings || []).map((m) => ({
        date: m.date || '',
        company: m.company || '',
        branch: m.branch || ''
      }));
      window.LuminoAndroid.syncMeetings(JSON.stringify(compact));
    } catch { /* ignore */ }
  }

  function getTodayMeetingsSummary() {
    const todayIso = todayStr();
    const items = (state.db?.meetings || [])
      .filter((m) => extractDatePart(m.date) === todayIso)
      .sort((a, b) => extractTimePart(a.date).localeCompare(extractTimePart(b.date)));
    if (items.length === 0) return { count: 0, title: '', body: '' };
    const lines = items.slice(0, 3).map((m) => {
      const t = extractTimePart(m.date) || '';
      return `${t} ${m.company || '광고주'}${m.branch ? ` (${m.branch})` : ''}`.trim();
    });
    if (items.length > 3) lines.push(`외 ${items.length - 3}건`);
    return {
      count: items.length,
      title: `루미노미디어 · 오늘 미팅 ${items.length}건`,
      body: lines.join('\n')
    };
  }

  async function fireAppNotification(title, body) {
    if (window.LuminoAndroid && typeof window.LuminoAndroid.testNotification === 'function') {
      // Native APK handles 8AM automatically via AlarmManager
      return true;
    }
    if (!canUseNotifications() || Notification.permission !== 'granted') return false;
    try {
      const reg = await navigator.serviceWorker?.getRegistration?.();
      if (reg && reg.showNotification) {
        await reg.showNotification(title, {
          body,
          icon: './icon-192.png',
          badge: './luminos-mark.png',
          tag: 'luminos-meeting-8am',
          renotify: true,
          data: { url: './#meetings' }
        });
        return true;
      }
    } catch { /* fallback */ }
    new Notification(title, { body, icon: './icon-192.png' });
    return true;
  }

  async function checkMorningMeetingNotification() {
    if (window.LuminoAndroid) return; // Native AlarmManager handles APK
    if (!isMorningAlarmEnabled()) return;
    if (!canUseNotifications() || Notification.permission !== 'granted') return;
    const now = new Date();
    const todayIso = todayStr();
    if (now.getHours() < 8) return;
    if (localStorage.getItem(MORNING_SENT_KEY) === todayIso) return;
    const summary = getTodayMeetingsSummary();
    if (summary.count === 0) return; // 미팅이 없는 날은 푸시 발송 안 함
    const sent = await fireAppNotification(summary.title, summary.body);
    if (sent) localStorage.setItem(MORNING_SENT_KEY, todayIso);
  }

  function scheduleBrowserMorningTimer() {
    if (morningAlarmTimer) clearTimeout(morningAlarmTimer);
    if (window.LuminoAndroid || !isMorningAlarmEnabled()) return;
    const now = new Date();
    const target = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 8, 0, 5, 0);
    if (target.getTime() <= now.getTime()) {
      target.setDate(target.getDate() + 1);
    }
    const ms = target.getTime() - now.getTime();
    if (ms > 0 && ms < 86400000 * 2) {
      morningAlarmTimer = setTimeout(() => {
        checkMorningMeetingNotification();
        scheduleBrowserMorningTimer();
      }, ms);
    }
  }

  function checkAutoBrowserNotification() {
    if (!canUseNotifications() || Notification.permission !== 'granted') return;
    const notifiedKey = 'adflow_notified_' + todayStr();
    if (sessionStorage.getItem(notifiedKey)) return;
    const urgent = computeAlerts().filter((a) => a.severity === 'urgent' || a.type === 'campaign');
    if (urgent.length > 0) {
      sessionStorage.setItem(notifiedKey, '1');
      new Notification(`루미노미디어 알림 (${urgent.length}건)`, {
        body: urgent[0].title,
        icon: './icon-192.png'
      });
    }
  }

  // ---------- Modal Helpers ----------
  function openModal({ title, bodyHtml, footerHtml = '', size = '', onMount = null }) {
    const backdrop = document.getElementById('modalBackdrop');
    const box = document.getElementById('modalBox');
    box.className = 'modal ' + (size ? 'modal-' + size : '');
    document.getElementById('modalTitle').textContent = title;
    document.getElementById('modalBody').innerHTML = bodyHtml;
    const footer = document.getElementById('modalFooter');
    if (footerHtml) {
      footer.innerHTML = footerHtml;
      footer.classList.remove('hidden');
    } else {
      footer.innerHTML = '';
      footer.classList.add('hidden');
    }
    backdrop.classList.remove('hidden');
    if (onMount) onMount(box);
  }

  function closeModal() {
    document.getElementById('modalBackdrop').classList.add('hidden');
    document.getElementById('modalBody').innerHTML = '';
    document.getElementById('modalFooter').innerHTML = '';
  }

  // ---------- Navigation ----------
  function navigate(view) {
    if (!VIEW_META[view]) view = 'dashboard';
    if (view === 'admin' && !isAdminUser()) view = 'dashboard';
    if (['leads', 'meetings', 'quotes', 'contracts', 'campaigns', 'payments'].includes(view) && !hasPermission(view)) {
      toast('이 메뉴에 대한 접근 권한이 없습니다. 관리자에게 문의하세요.', 'warn');
      view = 'dashboard';
    }
    state.view = view;
    document.querySelectorAll('[data-view]').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.view === view);
    });
    document.getElementById('pageTitle').textContent = VIEW_META[view].title;
    document.getElementById('pageSubtitle').textContent = VIEW_META[view].sub;
    syncTabSearchBar();
    render();
    window.scrollTo({ top: 0, behavior: 'instant' });
  }

  // ---------- Render Router ----------
  function render() {
    if (!state.db) return;
    const container = document.getElementById('viewContainer');
    switch (state.view) {
      case 'dashboard': container.innerHTML = renderDashboard(); break;
      case 'leads': container.innerHTML = renderLeads(); break;
      case 'meetings': container.innerHTML = renderMeetings(); break;
      case 'quotes': container.innerHTML = renderQuotes(); break;
      case 'contracts': container.innerHTML = renderContracts(); break;
      case 'campaigns': container.innerHTML = renderCampaigns(); break;
      case 'payments': container.innerHTML = renderPayments(); break;
      case 'admin': container.innerHTML = renderAdmin(); break;
      case 'settings': container.innerHTML = renderSettings(); break;
    }
    bindViewEvents();
  }

  // ---------- ① Dashboard View ----------
  function renderDashboard() {
    const db = state.db;
    const alerts = computeAlerts();
    const activeCampaigns = (db.campaigns || []).filter((c) => c.status === 'active');
    const activeBudget = activeCampaigns.reduce((s, c) => s + Number(c.budget || 0), 0);
    const defaultAlertDays = Number(db.settings?.defaultAlertDays ?? 7);
    const endingSoon = activeCampaigns.filter((c) => {
      const d = daysUntil(c.endDate);
      return d !== null && d <= Number(c.alertDaysBefore ?? defaultAlertDays);
    });

    const thisMonth = todayStr().slice(0, 7);
    const todayIso = todayStr();
    const tomorrowIso = addDays(todayIso, 1);
    const todayMeetingsCount = (db.meetings || []).filter((m) => extractDatePart(m.date) === todayIso).length;
    const tomorrowMeetingsCount = (db.meetings || []).filter((m) => extractDatePart(m.date) === tomorrowIso).length;
    const thisMonthMeetingsCount = (db.meetings || []).filter((m) => extractDatePart(m.date).startsWith(thisMonth)).length;
    const fmtMd = (iso) => `${Number(iso.slice(5, 7))}/${Number(iso.slice(8, 10))}`;
    const thisMonthShort = `${Number(thisMonth.slice(5, 7))}월`;
    const pendingPayments = (db.payments || []).filter((p) => p.status !== 'paid');
    const thisMonthDue = pendingPayments
      .filter((p) => (p.dueDate || '').startsWith(thisMonth))
      .reduce((s, p) => s + Number(p.amount || 0), 0);
    const overduePayments = pendingPayments.filter((p) => daysUntil(p.dueDate) < 0);
    const overdueTotal = overduePayments.reduce((s, p) => s + Number(p.amount || 0), 0);

    const urgentCount = alerts.filter((a) => a.severity === 'urgent').length;
    const bannerHtml = alerts.length > 0 ? `
      <div class="alert-banner ${urgentCount > 0 ? 'urgent' : ''}">
        <div>
          <div class="alert-banner-title">
            ${urgentCount > 0 ? '🚨' : '⏰'} 확인이 필요한 알림 ${alerts.length}건이 있습니다
          </div>
          <div class="alert-banner-desc">${esc(alerts[0].title)} ${alerts.length > 1 ? `외 ${alerts.length - 1}건` : ''}</div>
        </div>
        <div style="display:flex;gap:8px;">
          <button class="btn btn-sm btn-primary" data-action="open-alerts">알림 확인</button>
          <button class="btn btn-sm" data-goto="${esc(alerts[0].targetView)}">바로가기</button>
        </div>
      </div>
    ` : '';

    const stageCounts = ['new', 'meeting', 'quoted', 'review', 'contracted'].map((st) => ({
      st,
      label: STAGE_MAP[st].label,
      count: (db.leads || []).filter((l) => l.stage === st).length
    }));

    const upcomingPayments = pendingPayments
      .slice()
      .sort((a, b) => (a.dueDate || '').localeCompare(b.dueDate || ''))
      .slice(0, 5);

    const thisMonthContracts = (db.contracts || []).filter((c) =>
      String(c.signedDate || c.startDate || '').startsWith(thisMonth)
    );
    const thisMonthContractCount = thisMonthContracts.length;
    const thisMonthContractTotal = thisMonthContracts.reduce((s, c) => s + Number(c.totalAmount || 0), 0);
    const thisMonthPaidPayments = (db.payments || []).filter((p) =>
      p.status === 'paid' && String(p.paidDate || p.dueDate || '').startsWith(thisMonth)
    );
    const thisMonthPaidTotal = thisMonthPaidPayments.reduce((s, p) => s + Number(p.amount || 0), 0);
    const thisMonthLabel = `${Number(thisMonth.slice(0, 4))}년 ${Number(thisMonth.slice(5, 7))}월`;

    return `
      ${bannerHtml}
      <section class="kpi-grid">
        <div class="kpi-card clickable" data-goto="campaigns">
          <div class="kpi-top">
            <span class="kpi-label">진행 중 광고 집행</span>
            <span class="kpi-icon" style="background:var(--primary-soft);color:var(--primary)">📢</span>
          </div>
          <div class="kpi-value">${activeCampaigns.length}건</div>
          <div class="kpi-foot">총 집행 예산 ${wonShort(activeBudget)}원</div>
        </div>
        <div class="kpi-card clickable" data-goto="campaigns">
          <div class="kpi-top">
            <span class="kpi-label">종료 임박 알림</span>
            <span class="kpi-icon" style="background:var(--amber-soft);color:var(--amber)">⏳</span>
          </div>
          <div class="kpi-value" style="color:${endingSoon.length ? 'var(--amber)' : 'inherit'}">${endingSoon.length}건</div>
          <div class="kpi-foot">기준일 D-${defaultAlertDays} 이내 캠페인</div>
        </div>
        <div class="kpi-card kpi-meeting-split">
          <div class="kpi-top">
            <span class="kpi-label">미팅 일정 (금일 · 내일 · 당월)</span>
            <span class="kpi-icon" style="background:var(--sky-soft);color:var(--sky)">📅</span>
          </div>
          <div class="kpi-split-row kpi-split-3">
            <button type="button" class="kpi-split-btn" data-goto-mtg-date="${esc(todayIso)}">
              <span class="kpi-split-label">금일 (${fmtMd(todayIso)})</span>
              <strong class="kpi-split-val">${todayMeetingsCount}건</strong>
            </button>
            <button type="button" class="kpi-split-btn" data-goto-mtg-date="${esc(tomorrowIso)}">
              <span class="kpi-split-label">내일 (${fmtMd(tomorrowIso)})</span>
              <strong class="kpi-split-val">${tomorrowMeetingsCount}건</strong>
            </button>
            <button type="button" class="kpi-split-btn" data-goto="meetings">
              <span class="kpi-split-label">당월 (${thisMonthShort})</span>
              <strong class="kpi-split-val" style="color:var(--primary);">${thisMonthMeetingsCount}건</strong>
            </button>
          </div>
        </div>
        <div class="kpi-card clickable" data-goto="payments">
          <div class="kpi-top">
            <span class="kpi-label">이번 달 수금 예정</span>
            <span class="kpi-icon" style="background:var(--emerald-soft);color:var(--emerald)">💰</span>
          </div>
          <div class="kpi-value">${wonShort(thisMonthDue)}원</div>
          <div class="kpi-foot">전체 미수금 ${wonShort(pendingPayments.reduce((s, p) => s + Number(p.amount || 0), 0))}원</div>
        </div>
        <div class="kpi-card clickable" data-goto="payments">
          <div class="kpi-top">
            <span class="kpi-label">연체 · 미확인 수금</span>
            <span class="kpi-icon" style="background:var(--rose-soft);color:var(--rose)">⚠️</span>
          </div>
          <div class="kpi-value" style="color:${overduePayments.length ? 'var(--rose)' : 'inherit'}">${overduePayments.length}건</div>
          <div class="kpi-foot">${overdueTotal ? won(overdueTotal) + ' 확인 필요' : '연체 없음'}</div>
        </div>
      </section>

      <div class="grid-split" style="margin-bottom:16px;">
        <div class="card">
          <div class="card-header">
            <div>
              <h3 class="card-title">종료 임박 · 진행 중 캠페인</h3>
              <div class="card-sub">종료일 임박 순으로 정렬됩니다</div>
            </div>
            <button class="btn btn-sm" data-goto="campaigns">전체 보기</button>
          </div>
          ${activeCampaigns.length === 0 ? `<div class="empty-state">진행 중인 캠페인이 없습니다.</div>` :
            activeCampaigns.slice().sort((a, b) => (a.endDate || '').localeCompare(b.endDate || '')).slice(0, 4).map((c) => renderCampaignRowCompact(c)).join('')}
        </div>

        <div class="card">
          <div class="card-header">
            <div>
              <h3 class="card-title">다가오는 수금 일정</h3>
              <div class="card-sub">연체 및 입금 예정 항목</div>
            </div>
            <button class="btn btn-sm" data-goto="payments">수금 관리</button>
          </div>
          ${upcomingPayments.length === 0 ? `<div class="empty-state">예정된 수금 항목이 없습니다.</div>` : upcomingPayments.map((p) => {
            const d = daysUntil(p.dueDate);
            const badge = d < 0 ? `<span class="badge badge-rose">연체 ${Math.abs(d)}일</span>` : d <= 3 ? `<span class="badge badge-amber">${dDayLabel(d)}</span>` : `<span class="badge badge-neutral">${dDayLabel(d)}</span>`;
            return `
              <div class="list-row">
                <div class="list-main">
                  <div class="list-title">${esc(p.clientCompany)} ${badge}</div>
                  <div class="list-meta">${esc(p.label)} · 예정일 ${esc(p.dueDate)}</div>
                </div>
                <div class="list-right">
                  <strong style="font-variant-numeric:tabular-nums">${wonShort(p.amount)}원</strong>
                  <button class="btn btn-sm btn-emerald" data-action="mark-paid" data-id="${esc(p.id)}">입금확인</button>
                </div>
              </div>`;
          }).join('')}
        </div>
      </div>

      <div class="grid-split">
        <div class="card">
          <div class="card-header">
            <div>
              <h3 class="card-title">영업 파이프라인 현황</h3>
              <div class="card-sub">단계를 클릭하면 해당 광고주 목록으로 이동합니다</div>
            </div>
            <button class="btn btn-sm btn-soft" data-action="new-lead">+ 예비광고주</button>
          </div>
          <div class="pipeline-bar">
            ${stageCounts.map((sc) => `
              <div class="pipe-step" data-pipe-stage="${sc.st}">
                <div class="pipe-count">${sc.count}</div>
                <div class="pipe-name">${sc.label}</div>
              </div>
            `).join('')}
          </div>
        </div>

        <div class="card">
          <div class="card-header">
            <div>
              <h3 class="card-title">📊 당월 실적 현황 (${thisMonthLabel})</h3>
              <div class="card-sub">계약·수금 탭 데이터와 실시간 자동 연동됩니다</div>
            </div>
            <button class="btn btn-sm" data-goto="contracts">계약 관리</button>
          </div>
          <div class="kpi-split-row" style="grid-template-columns:repeat(3, minmax(0, 1fr));gap:10px;margin-top:4px;">
            <button type="button" class="kpi-split-btn" data-goto="contracts" style="padding:12px 14px;gap:4px;">
              <span class="kpi-split-label">당월 계약건수</span>
              <strong class="kpi-split-val" style="font-size:20px;color:var(--primary);">${thisMonthContractCount}건</strong>
            </button>
            <button type="button" class="kpi-split-btn" data-goto="contracts" style="padding:12px 14px;gap:4px;">
              <span class="kpi-split-label">당월 계약금액</span>
              <strong class="kpi-split-val" style="font-size:18px;">${wonShort(thisMonthContractTotal)}원</strong>
              <span style="font-size:10.5px;color:var(--text-muted);">${won(thisMonthContractTotal)}</span>
            </button>
            <button type="button" class="kpi-split-btn" data-goto="payments" style="padding:12px 14px;gap:4px;">
              <span class="kpi-split-label">당월 수금금액</span>
              <strong class="kpi-split-val" style="font-size:18px;color:var(--emerald);">${wonShort(thisMonthPaidTotal)}원</strong>
              <span style="font-size:10.5px;color:var(--text-muted);">입금완료 ${thisMonthPaidPayments.length}건 · ${won(thisMonthPaidTotal)}</span>
            </button>
          </div>
        </div>
      </div>
    `;
  }

  function renderCampaignRowCompact(c) {
    const d = daysUntil(c.endDate);
    const thresh = Number(c.alertDaysBefore ?? state.db.settings?.defaultAlertDays ?? 7);
    const totalSpan = Math.max(1, (new Date(c.endDate + 'T00:00:00') - new Date(c.startDate + 'T00:00:00')) / 86400000);
    const elapsed = Math.max(0, (new Date(todayStr() + 'T00:00:00') - new Date(c.startDate + 'T00:00:00')) / 86400000);
    const pct = Math.min(100, Math.max(0, Math.round((elapsed / totalSpan) * 100)));
    const isUrgent = d !== null && d <= 2;
    const isWarn = d !== null && d <= thresh;
    const badge = isUrgent ? `<span class="badge badge-rose">${dDayLabel(d)}</span>` : isWarn ? `<span class="badge badge-amber">${dDayLabel(d)}</span>` : `<span class="badge badge-primary">${dDayLabel(d)}</span>`;

    return `
      <div class="list-row" style="flex-direction:column;align-items:stretch;gap:7px;">
        <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;">
          <div class="list-main">
            <div class="list-title">${esc(c.clientCompany)} · ${esc(c.name)} ${badge}</div>
            <div class="list-meta">${esc(c.startDate)} ~ ${esc(c.endDate)} · ${wonShort(c.budget)}원</div>
          </div>
          <button class="btn btn-sm" data-action="extend-campaign" data-id="${esc(c.id)}">연장</button>
        </div>
        <div class="progress-wrap">
          <div class="progress-track"><div class="progress-fill ${isUrgent ? 'rose' : isWarn ? 'amber' : ''}" style="width:${pct}%"></div></div>
          <div class="progress-meta"><span>진행률 ${pct}%</span><span>알림 기준 D-${thresh}</span></div>
        </div>
      </div>
    `;
  }

  // ---------- ② Leads View (with live Contract/Campaign/Payment link) ----------
  function getLeadLinkedSummary(lead) {
    const db = state.db || {};
    const contracts = (db.contracts || []).filter((c) => (c.leadId && c.leadId === lead.id) || (c.clientCompany && c.clientCompany === lead.company));
    const ctrIds = new Set(contracts.map((c) => c.id));
    const campaigns = (db.campaigns || []).filter((cm) => (cm.contractId && ctrIds.has(cm.contractId)) || (cm.clientCompany && cm.clientCompany === lead.company));
    const payments = (db.payments || []).filter((p) => (p.contractId && ctrIds.has(p.contractId)) || (p.clientCompany && p.clientCompany === lead.company));

    // Contract media channels (merged unique)
    const chSet = new Set(lead.channels || []);
    for (const c of contracts) (c.mediaChannels || []).forEach((ch) => chSet.add(ch));
    for (const cm of campaigns) (cm.channels || []).forEach((ch) => chSet.add(ch));
    const channels = Array.from(chSet);

    // Ad period (earliest start ~ latest end)
    const starts = [lead.adStartDate, ...contracts.map((c) => c.startDate), ...campaigns.map((cm) => cm.startDate)].filter(Boolean).sort();
    const ends = [lead.adEndDate, ...contracts.map((c) => c.endDate), ...campaigns.map((cm) => cm.endDate)].filter(Boolean).sort();
    const startDate = starts[0] || '';
    const endDate = ends[ends.length - 1] || '';

    // Total & monthly ad spend
    const ctrTotal = contracts.reduce((s, c) => s + Number(c.totalAmount || 0), 0);
    const totalBudget = ctrTotal > 0 ? ctrTotal : Number(lead.totalBudget || 0);
    const ctrMonthlySum = contracts.reduce((s, c) => s + Number(c.monthlyAmount || 0), 0);
    let monthlyBudget = ctrMonthlySum > 0 ? ctrMonthlySum : Number(lead.monthlyBudget || lead.expectedBudget || 0);
    if (!monthlyBudget && totalBudget > 0) {
      if (startDate && endDate) {
        const days = Math.max(1, Math.round((new Date(endDate + 'T00:00:00') - new Date(startDate + 'T00:00:00')) / 86400000));
        const months = Math.max(1, Math.round(days / 30));
        monthlyBudget = Math.round(totalBudget / months);
      } else {
        monthlyBudget = totalBudget;
      }
    }

    // Payment method & type (from latest linked contract, fallback to lead)
    const latestCtr = contracts[0];
    const paymentMethod = latestCtr?.paymentMethod || lead.paymentMethod || '';
    const paymentType = latestCtr?.paymentType || lead.paymentType || '';
    const installmentMonths = Number(latestCtr?.installmentMonths || lead.installmentMonths || 0);
    const installmentDay = Number(latestCtr?.installmentDay || lead.installmentDay || 0);

    // Payment schedule period (live from payments tab)
    const dueDates = payments.map((p) => p.dueDate).filter(Boolean).sort();
    const paymentPeriod = dueDates.length > 0
      ? (dueDates[0] === dueDates[dueDates.length - 1] ? dueDates[0] : `${dueDates[0]} ~ ${dueDates[dueDates.length - 1]}`)
      : (lead.paymentPeriod || '');
    const paidCount = payments.filter((p) => p.status === 'paid').length;
    const unpaidTotal = payments.filter((p) => p.status !== 'paid').reduce((s, p) => s + Number(p.amount || 0), 0);

    return {
      isLinked: contracts.length > 0 || campaigns.length > 0 || payments.length > 0,
      channels,
      startDate,
      endDate,
      monthlyBudget,
      totalBudget,
      paymentMethod,
      paymentType,
      installmentMonths,
      installmentDay,
      paymentPeriod,
      paymentsCount: payments.length,
      paidCount,
      unpaidTotal
    };
  }

  function renderLeads() {
    const db = state.db;
    const leads = (db.leads || []).filter((l) => {
      if (state.leadStageFilter !== 'all' && l.stage !== state.leadStageFilter) return false;
      const sum = getLeadLinkedSummary(l);
      return matchSearch(l.company, l.contactName, l.industry, l.notes, sum.channels.join(' '), sum.paymentMethod);
    });

    const filterBtns = [
      ['all', '전체'],
      ...Object.entries(STAGE_MAP).map(([k, v]) => [k, v.label])
    ];

    return `
      <div class="toolbar">
        <div class="chip-group">
          ${filterBtns.map(([k, label]) => `
            <button class="chip ${state.leadStageFilter === k ? 'active' : ''}" data-lead-filter="${k}">${label} (${k === 'all' ? (db.leads || []).length : (db.leads || []).filter((x) => x.stage === k).length})</button>
          `).join('')}
        </div>
        <div class="toolbar-actions">
          <button class="btn" data-action="new-meeting">+ 미팅 기록</button>
          <button class="btn btn-primary" data-action="new-lead">+ 예비 광고주 등록</button>
        </div>
      </div>

      ${leads.length === 0 ? `<div class="card"><div class="empty-state"><strong>등록된 광고주가 없습니다.</strong>상단 버튼으로 새 예비 광고주를 등록해 보세요.</div></div>` : `
        <div class="entity-grid">
          ${leads.map((l) => {
            const st = STAGE_MAP[l.stage] || STAGE_MAP.new;
            const mtgs = (db.meetings || []).filter((m) => m.leadId === l.id).sort((a, b) => (b.date || '').localeCompare(a.date || ''));
            const lastMtg = mtgs[0];
            const info = getLeadLinkedSummary(l);
            const endDDay = info.endDate ? daysUntil(info.endDate) : null;
            const payMethodLabel = info.paymentMethod
              ? `${info.paymentMethod === '카드 결제' ? '💳' : info.paymentMethod === '기타' ? '📝' : '🧾'} ${esc(info.paymentMethod)}${info.paymentType === '할부' ? ` · 할부 ${info.installmentMonths || 0}개월${info.installmentDay ? ` (매월 ${info.installmentDay}일)` : ''}` : (info.paymentType ? ` · ${esc(info.paymentType)}` : '')}`
              : '-';
            return `
              <div class="entity-card">
                <div class="entity-card-top">
                  <div>
                    <h3 class="entity-title">${esc(l.company)}</h3>
                    <div class="entity-sub">${esc(l.industry || '업종 미지정')} · ${esc(l.contactName || '담당자 미지정')}</div>
                  </div>
                  <span class="badge ${st.badge}">${st.label}</span>
                </div>

                <!-- 월광고비 / 총광고비 -->
                <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;">
                  <div style="background:var(--surface-alt);border:1px solid var(--border);border-radius:9px;padding:8px 10px;">
                    <div style="font-size:11px;color:var(--text-muted);font-weight:700;">월광고비</div>
                    <div style="font-size:15px;font-weight:800;font-variant-numeric:tabular-nums;">${won(info.monthlyBudget)}</div>
                  </div>
                  <div style="background:var(--primary-soft);border:1px solid #d7dcfb;border-radius:9px;padding:8px 10px;">
                    <div style="font-size:11px;color:var(--primary);font-weight:700;">총광고비</div>
                    <div style="font-size:15px;font-weight:800;color:var(--primary);font-variant-numeric:tabular-nums;">${info.totalBudget > 0 ? won(info.totalBudget) : '-'}</div>
                  </div>
                </div>

                <!-- 계약 매체 -->
                <div class="tag-row">
                  ${info.channels.length ? info.channels.map((ch) => `<span class="tag">${esc(ch)}</span>`).join('') : '<span class="tag" style="color:var(--text-muted)">매체 미지정</span>'}
                </div>

                <!-- 연동된 광고기간 / 결제방식 / 결제기간 -->
                <div class="entity-meta" style="background:var(--surface-alt);border-radius:9px;padding:9px 10px;gap:4px;">
                  <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;flex-wrap:wrap;">
                    <span>📆 <strong>광고기간:</strong> ${info.startDate || info.endDate ? `${esc(info.startDate || '-')} ~ ${esc(info.endDate || '-')}` : '미설정'}</span>
                    ${endDDay !== null && info.endDate ? `<span class="badge ${endDDay <= 2 ? 'badge-rose' : endDDay <= 7 ? 'badge-amber' : 'badge-neutral'}">${dDayLabel(endDDay)}</span>` : ''}
                  </div>
                  <div><strong>결제방식:</strong> ${payMethodLabel}</div>
                  <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;flex-wrap:wrap;">
                    <span><strong>결제기간:</strong> ${esc(info.paymentPeriod || '미등록')}</span>
                    ${info.paymentsCount > 0 ? `<button type="button" class="badge badge-primary" style="border:0;cursor:pointer;" data-action="go-lead-payments" data-company="${esc(l.company)}">완료 ${info.paidCount}/${info.paymentsCount} · 미수 ${wonShort(info.unpaidTotal)}</button>` : ''}
                  </div>
                </div>

                <div class="entity-meta">
                  <div>${renderPhoneHtml(l.phone)} · ${renderEmailHtml(l.email)}</div>
                  <div>👤 담당: ${esc(l.owner || '-')} · 다음 일정: <strong>${esc(l.nextActionDate || '-')}</strong></div>
                  ${lastMtg ? `<div style="margin-top:4px;padding:7px 9px;background:var(--surface-alt);border-radius:8px;color:var(--text-secondary);">
                    <strong>최근 미팅(${esc(lastMtg.outcome || '완료')})</strong>: ${esc(lastMtg.summary).slice(0, 62)}${(lastMtg.summary || '').length > 62 ? '…' : ''}
                  </div>` : ''}
                </div>
                <div class="entity-actions">
                  <button class="btn btn-sm btn-soft" data-action="view-meetings" data-id="${esc(l.id)}">미팅 (${mtgs.length})</button>
                  <button class="btn btn-sm" data-action="quote-from-lead" data-id="${esc(l.id)}">견적 작성</button>
                  <button class="btn btn-sm" data-action="edit-lead" data-id="${esc(l.id)}">수정</button>
                  <button class="btn btn-sm btn-danger" data-action="delete-lead" data-id="${esc(l.id)}">삭제</button>
                </div>
              </div>
            `;
          }).join('')}
        </div>
      `}
    `;
  }

  // ---------- ②-B Meetings & Google Calendar View ----------
  function parseMeetingText(raw) {
    const text = String(raw || '').replace(/\r/g, '\n');
    const getField = (labels) => {
      for (const lbl of labels) {
        const re = new RegExp(`(?:^|\\n)\\s*${lbl}\\s*[:：]\\s*([^\\n]+)`, 'i');
        const m = text.match(re);
        if (m) return m[1].trim();
      }
      return '';
    };

    const branch = getField(['지점명', '지점', '장소', '위치']);
    const company = getField(['업체명', '상호명', '광고주', '회사명']);
    const contactName = getField(['담당자', '대표자', '이름', '성함']);
    const phone = getField(['연락처', '전화번호', '휴대폰', '번호']);
    const visitRaw = getField(['방문시간', '방문일시', '미팅시간', '미팅일시', '일시', '시간']);
    const notes = getField(['참고사항', '메모', '비고', '특이사항', '내용']);

    // Parse Korean date/time like "12월 29일 화요일 오전 11시" or "12월 29일 오후 2시 30분"
    const now = new Date();
    let dateStr = todayStr();
    let timeStr = '10:00';

    if (visitRaw) {
      const ymd = visitRaw.match(/(\d{4})[.\-/년\s]+(\d{1,2})[.\-/월\s]+(\d{1,2})/);
      const md = visitRaw.match(/(\d{1,2})\s*월\s*(\d{1,2})\s*일?/);
      const mdSlash = visitRaw.match(/(\d{1,2})[./](\d{1,2})/);
      if (ymd) {
        dateStr = `${ymd[1]}-${String(ymd[2]).padStart(2, '0')}-${String(ymd[3]).padStart(2, '0')}`;
      } else if (md || mdSlash) {
        const mm = Number((md || mdSlash)[1]);
        const dd = Number((md || mdSlash)[2]);
        let yy = now.getFullYear();
        // If month is way earlier than current month (e.g., Dec -> Jan), assume next year
        if (now.getMonth() + 1 >= 10 && mm <= 2) yy += 1;
        dateStr = `${yy}-${String(mm).padStart(2, '0')}-${String(dd).padStart(2, '0')}`;
      }

      const koTime = visitRaw.match(/(오전|오후|저녁|밤|새벽|낮|AM|PM)?\s*(\d{1,2})\s*시(?:\s*(\d{1,2})\s*분)?/i);
      const colonTime = visitRaw.match(/(오전|오후|AM|PM)?\s*(\d{1,2})\s*:\s*(\d{2})/i);
      if (koTime) {
        let hh = Number(koTime[2]);
        const mi = Number(koTime[3] || 0);
        const ap = (koTime[1] || '').toUpperCase();
        if ((ap === '오후' || ap === '저녁' || ap === '밤' || ap === 'PM') && hh < 12) hh += 12;
        if ((ap === '오전' || ap === '새벽' || ap === 'AM') && hh === 12) hh = 0;
        timeStr = `${String(hh).padStart(2, '0')}:${String(mi).padStart(2, '0')}`;
      } else if (colonTime) {
        let hh = Number(colonTime[2]);
        const mi = Number(colonTime[3]);
        const ap = (colonTime[1] || '').toUpperCase();
        if ((ap === '오후' || ap === 'PM') && hh < 12) hh += 12;
        if ((ap === '오전' || ap === 'AM') && hh === 12) hh = 0;
        timeStr = `${String(hh).padStart(2, '0')}:${String(mi).padStart(2, '0')}`;
      }
    }

    return {
      branch,
      company,
      contactName,
      phone,
      visitRaw,
      visitDate: dateStr,
      visitTime: timeStr,
      date: `${dateStr} ${timeStr}`,
      summary: notes || (visitRaw ? `방문 예정: ${visitRaw}` : ''),
      notes,
      rawText: raw
    };
  }

  function toGCalTimestamp(dateTimeStr, addMinutes = 0) {
    const m = String(dateTimeStr || '').match(/(\d{4})-(\d{2})-(\d{2})(?:[ T](\d{2}):(\d{2}))?/);
    if (!m) {
      const d = new Date(Date.now() + addMinutes * 60000);
      return `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}T${String(d.getHours()).padStart(2, '0')}${String(d.getMinutes()).padStart(2, '0')}00`;
    }
    const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]), Number(m[4] || 10), Number(m[5] || 0), 0);
    d.setMinutes(d.getMinutes() + addMinutes);
    return `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}T${String(d.getHours()).padStart(2, '0')}${String(d.getMinutes()).padStart(2, '0')}00`;
  }

  function buildGoogleCalendarUrl(mtg) {
    const title = `[미팅] ${mtg.company || '광고주'}${mtg.branch ? ' (' + mtg.branch + ')' : ''}`;
    const start = toGCalTimestamp(mtg.date, 0);
    const end = toGCalTimestamp(mtg.date, 60);
    const details = [
      mtg.branch ? `지점명: ${mtg.branch}` : '',
      mtg.company ? `업체명: ${mtg.company}` : '',
      mtg.contactName ? `담당자: ${mtg.contactName}` : '',
      mtg.phone ? `연락처: ${mtg.phone}` : '',
      mtg.outcome ? `진행결과: ${mtg.outcome}` : '',
      (mtg.notes || mtg.summary) ? `참고사항: ${mtg.notes || mtg.summary}` : '',
      mtg.nextStep ? `다음 액션: ${mtg.nextStep}` : ''
    ].filter(Boolean).join('\n');
    const params = new URLSearchParams({
      action: 'TEMPLATE',
      text: title,
      dates: `${start}/${end}`,
      ctz: 'Asia/Seoul',
      location: mtg.branch || '',
      details
    });
    return `https://calendar.google.com/calendar/render?${params.toString()}`;
  }

  function exportMeetingsIcs(meetingsList, filename = 'adflow_meetings.ics') {
    const escIcs = (s) => String(s || '').replace(/\\/g, '\\\\').replace(/\n/g, '\\n').replace(/,/g, '\\,').replace(/;/g, '\\;');
    const lines = [
      'BEGIN:VCALENDAR',
      'VERSION:2.0',
      'PRODID:-//AdFlow CRM/ERP//Meetings//KO',
      'CALSCALE:GREGORIAN'
    ];
    for (const m of meetingsList) {
      const start = toGCalTimestamp(m.date, 0);
      const end = toGCalTimestamp(m.date, 60);
      const summary = `[미팅] ${m.company || '광고주'}${m.branch ? ' (' + m.branch + ')' : ''}`;
      const desc = [
        m.branch ? `지점명: ${m.branch}` : '',
        m.company ? `업체명: ${m.company}` : '',
        m.contactName ? `담당자: ${m.contactName}` : '',
        m.phone ? `연락처: ${m.phone}` : '',
        m.notes || m.summary ? `참고사항: ${m.notes || m.summary}` : ''
      ].filter(Boolean).join('\n');
      lines.push(
        'BEGIN:VEVENT',
        `UID:${m.id}@adflow.local`,
        `DTSTART;TZID=Asia/Seoul:${start}`,
        `DTEND;TZID=Asia/Seoul:${end}`,
        `SUMMARY:${escIcs(summary)}`,
        `LOCATION:${escIcs(m.branch || '')}`,
        `DESCRIPTION:${escIcs(desc)}`,
        'END:VEVENT'
      );
    }
    lines.push('END:VCALENDAR');
    const blob = new Blob([lines.join('\r\n')], { type: 'text/calendar;charset=utf-8' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = filename;
    a.click();
    toast('캘린더 파일(.ics)을 내려받았습니다. 구글 캘린더에서 가져오기 가능합니다!', 'success');
  }

  function extractDatePart(dt) {
    const m = String(dt || '').match(/(\d{4}-\d{2}-\d{2})/);
    return m ? m[1] : '';
  }

  function extractTimePart(dt) {
    const m = String(dt || '').match(/(\d{2}:\d{2})/);
    return m ? m[1] : '시간미정';
  }

  const MEETING_OUTCOMES = ['예정', '긍정', '견적요청', '추가제안', '거절', '계약'];

  function meetingOutcomeClass(outcome) {
    if (outcome === '계약' || outcome === '긍정') return 'badge-emerald';
    if (outcome === '견적요청') return 'badge-amber';
    if (outcome === '거절' || outcome === '실주') return 'badge-rose';
    if (outcome === '예정') return 'badge-sky';
    return 'badge-purple';
  }

  function renderMeetingOutcomeSelect(m) {
    const cur = m.outcome || '예정';
    const cls = meetingOutcomeClass(cur);
    const opts = MEETING_OUTCOMES.includes(cur) ? MEETING_OUTCOMES : [...MEETING_OUTCOMES, cur];
    return `
      <select class="badge-select ${cls}" data-mtg-status-id="${esc(m.id)}" aria-label="미팅 상태 변경">
        ${opts.map((o) => `<option value="${esc(o)}" ${o === cur ? 'selected' : ''}>${esc(o)}</option>`).join('')}
      </select>
    `;
  }

  function renderMeetingCalendar(ym, monthItems) {
    const [y, m] = ym.split('-').map(Number);
    const firstDow = new Date(y, m - 1, 1).getDay();
    const daysInMonth = new Date(y, m, 0).getDate();
    const today = todayStr();

    const byDate = {};
    for (const mtg of monthItems) {
      const ds = extractDatePart(mtg.date);
      if (!ds) continue;
      if (!byDate[ds]) byDate[ds] = [];
      byDate[ds].push(mtg);
    }

    const cells = [];
    for (let i = 0; i < firstDow; i++) {
      cells.push(`<div class="cal-cell empty"></div>`);
    }
    for (let day = 1; day <= daysInMonth; day++) {
      const iso = `${ym}-${String(day).padStart(2, '0')}`;
      const dow = (firstDow + day - 1) % 7;
      const items = byDate[iso] || [];
      const hasScheduled = items.some((x) => (x.outcome || '예정') === '예정');
      const hasPositive = items.some((x) => x.outcome === '긍정' || x.outcome === '계약');
      const hasQuote = items.some((x) => x.outcome === '견적요청' || x.outcome === '추가제안');
      const hasLost = items.some((x) => x.outcome === '거절' || x.outcome === '실주');
      const activeCalDate = state.meetingDate || today;
      const cls = [
        'cal-cell',
        dow === 0 ? 'sun' : dow === 6 ? 'sat' : '',
        iso === today ? 'today' : '',
        activeCalDate === iso ? 'selected' : ''
      ].filter(Boolean).join(' ');
      cells.push(`
        <button type="button" class="${cls}" data-mtg-cal-date="${iso}" title="${iso}${items.length ? ' · 미팅 ' + items.length + '건' : ''}">
          <span class="cal-day-num">${day}</span>
          ${items.length ? `
            <div class="cal-dots">
              ${hasScheduled ? '<span class="cal-dot sky"></span>' : ''}
              ${hasPositive ? '<span class="cal-dot emerald"></span>' : ''}
              ${hasQuote ? '<span class="cal-dot amber"></span>' : ''}
              ${hasLost ? '<span class="cal-dot rose"></span>' : ''}
              <span class="cal-amt">${items.length}건</span>
            </div>
          ` : ''}
        </button>
      `);
    }

    return `
      <div class="month-nav-bar">
        <div class="month-switcher">
          <button class="btn btn-sm" data-action="mtg-prev-month" title="이전 달">◀</button>
          <input type="month" class="month-label-input" id="mtgMonthInput" value="${esc(ym)}" />
          <button class="btn btn-sm" data-action="mtg-next-month" title="다음 달">▶</button>
          <button class="btn btn-sm" data-action="toggle-mtg-cal">${state.showMeetingCalendar ? '달력 접기' : '달력 펼치기'}</button>
        </div>
        <div style="display:flex;gap:6px;flex-wrap:wrap;">
          ${state.meetingDate && state.meetingDate !== today ? `<button class="btn btn-sm btn-soft" data-action="clear-mtg-date">${esc(state.meetingDate)} → 오늘 보기</button>` : ''}
        </div>
      </div>

      ${state.showMeetingCalendar ? `
        <div class="card cal-card">
          <div class="cal-header">
            <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
              <strong style="font-size:14px;">📅 ${formatYearMonthKo(ym)} 미팅 캘린더</strong>
              <span style="font-size:12px;color:var(--text-muted);">날짜를 클릭하면 시간대별 상세 일정을 볼 수 있습니다</span>
            </div>
            <div class="cal-legend">
              <span><i class="cal-dot sky"></i>예정</span>
              <span><i class="cal-dot emerald"></i>긍정/계약</span>
              <span><i class="cal-dot amber"></i>견적/제안</span>
              <span><i class="cal-dot rose"></i>거절</span>
            </div>
          </div>
          <div class="cal-grid">
            <div class="cal-dow sun">일</div><div class="cal-dow">월</div><div class="cal-dow">화</div>
            <div class="cal-dow">수</div><div class="cal-dow">목</div><div class="cal-dow">금</div><div class="cal-dow sat">토</div>
            ${cells.join('')}
          </div>
        </div>
      ` : ''}
    `;
  }

  function renderMeetingDayTimeline(dateIso, dayItems) {
    const sorted = dayItems.slice().sort((a, b) => extractTimePart(a.date).localeCompare(extractTimePart(b.date)));
    return `
      <div class="card" style="margin-bottom:18px;border-color:#c9d3fc;">
        <div class="card-header">
          <div>
            <h3 class="card-title">🕒 ${esc(dateIso)} 시간대별 미팅 상세 (${sorted.length}건)</h3>
            <div class="card-sub">시간순으로 정렬된 해당 날짜 미팅 내역입니다</div>
          </div>
          <button class="btn btn-sm" data-action="clear-mtg-date">오늘 보기</button>
        </div>
        ${sorted.length === 0 ? `<div class="empty-state"><strong>${esc(dateIso)}에 등록된 미팅이 없습니다.</strong>아래 등록 폼에 미팅 내용을 입력해 추가해 보세요.</div>` : `
          <div class="stack" style="gap:10px;">
            ${sorted.map((m) => {
              const gcalUrl = buildGoogleCalendarUrl(m);
              return `
                <div class="mtg-timeline-row">
                  <div class="mtg-time-pill">${esc(extractTimePart(m.date))}</div>
                  <div class="stack" style="gap:5px;">
                    <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;">
                      <strong style="font-size:14.5px;">${esc(m.company)} ${m.branch ? `<span style="font-weight:600;color:var(--text-secondary);">(${esc(m.branch)})</span>` : ''}</strong>
                      ${renderMeetingOutcomeSelect(m)}
                    </div>
                    <div style="font-size:12.5px;color:var(--text-secondary);">
                      ${m.contactName ? `👤 ${esc(m.contactName)}` : ''}
                      ${m.phone ? ` · ${renderPhoneHtml(m.phone)}` : ''}
                      ${m.type ? ` · ${esc(m.type)}` : ''}
                      ${m.gcalEventId ? ` <span class="badge badge-emerald" style="margin-left:4px;">캘린더 자동연동</span>` : ''}
                    </div>
                    ${(m.notes || m.summary) ? `<div style="font-size:12.5px;background:#fff;border:1px solid var(--border);border-radius:8px;padding:7px 10px;">${esc(m.notes || m.summary)}</div>` : ''}
                    <div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:2px;">
                      <a class="btn btn-sm btn-primary" href="${esc(gcalUrl)}" target="_blank" rel="noopener">📅 구글 캘린더</a>
                      <button class="btn btn-sm" data-action="export-one-ics" data-id="${esc(m.id)}">ICS</button>
                      <button class="btn btn-sm btn-soft" data-action="quote-from-meeting" data-id="${esc(m.id)}">견적 작성</button>
                      <button class="btn btn-sm btn-danger" data-action="delete-meeting" data-id="${esc(m.id)}">삭제</button>
                    </div>
                  </div>
                </div>
              `;
            }).join('')}
          </div>
        `}
      </div>
    `;
  }

  function parseMultipleMeetingTexts(raw) {
    const text = String(raw || '').replace(/\r/g, '\n');
    const lines = text.split('\n');
    const blocks = [];
    let current = [];
    let hasCompany = false;
    let hasBranch = false;

    const flush = () => {
      const joined = current.join('\n').trim();
      if (joined && /지점명|지점|장소|위치|업체명|상호명|광고주|회사명|담당자|연락처|방문시간|방문일시|미팅시간|참고사항/.test(joined)) {
        const parsed = parseMeetingText(joined);
        if (parsed.company || parsed.branch || parsed.phone) {
          parsed.outcome = '예정';
          parsed.selected = true;
          blocks.push(parsed);
        }
      }
      current = [];
      hasCompany = false;
      hasBranch = false;
    };

    for (const rawLine of lines) {
      const trimmed = rawLine.trim();
      // Hard divider line (---, ===, ***, ───, ━━━, ___) or blank line after a block that already has a company
      if (/^[-=*─━_]{3,}$/.test(trimmed)) {
        flush();
        continue;
      }
      if (!trimmed) {
        if (current.length > 0 && (hasCompany || hasBranch)) {
          flush();
        }
        continue;
      }
      // Numbering header like "1.", "2)", "[2]"
      if (/^(?:\[\d+\]|\d+[.)]|[①②③④⑤⑥⑦⑧⑨⑩])\s*$/.test(trimmed)) {
        flush();
        continue;
      }
      const startsNewBranch = /^(?:지점명|지점|장소|위치)\s*[:：]/.test(trimmed);
      const startsNewCompany = /^(?:업체명|상호명|광고주|회사명)\s*[:：]/.test(trimmed);
      if ((startsNewBranch && (hasBranch || hasCompany)) || (startsNewCompany && hasCompany)) {
        flush();
      }
      if (startsNewBranch) hasBranch = true;
      if (startsNewCompany) hasCompany = true;
      // Strip leading list marker like "1. 업체명:" -> "업체명:"
      current.push(rawLine.replace(/^\s*(?:\[\d+\]|\d+[.)]|[①②③④⑤⑥⑦⑧⑨⑩])\s*/, ''));
    }
    flush();
    return blocks;
  }

  function focusMeetingPasteBottom() {
    const ta = document.getElementById('meetingPasteInput');
    if (!ta) return;
    const len = ta.value.length;
    try { ta.focus({ preventScroll: true }); } catch { ta.focus(); }
    try { ta.setSelectionRange(len, len); } catch { /* ignore */ }
    ta.scrollTop = ta.scrollHeight;
  }

  function applyParsedMeetingInput(rawText) {
    const items = parseMultipleMeetingTexts(rawText);
    if (items.length === 0) {
      toast('인식된 미팅 항목이 없습니다. 지점명/업체명/방문시간 형식을 확인해 주세요.', 'warn');
      return false;
    }
    if (items.length === 1) {
      state.meetingMultiDraft = null;
      state.meetingDraft = items[0];
      render();
      focusMeetingPasteBottom();
      toast('1건의 미팅 텍스트를 자동 분석했습니다!', 'success');
      return true;
    }
    state.meetingDraft = { rawText };
    state.meetingMultiDraft = items;
    render();
    focusMeetingPasteBottom();
    toast(`총 ${items.length}건의 미팅을 자동 분류했습니다! 확인 후 일괄 저장하세요.`, 'success');
    return true;
  }

  function renderMeetingMultiPreview() {
    const items = state.meetingMultiDraft;
    if (!Array.isArray(items) || items.length === 0) return '';
    const selectedCount = items.filter((it) => it.selected !== false).length;
    return `
      <div style="margin-top:14px;border:1.5px solid #b9c5fc;background:#f7f9ff;border-radius:12px;padding:14px;">
        <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;margin-bottom:10px;">
          <div>
            <strong style="font-size:14px;color:var(--primary);">✨ 총 ${items.length}건의 미팅이 자동 분류되었습니다 (선택: ${selectedCount}건)</strong>
            <div style="font-size:12px;color:var(--text-secondary);">각 항목을 수정하거나 제외할 수 있으며, 아래 버튼으로 한 번에 저장됩니다.</div>
          </div>
          <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;">
            <label style="display:flex;align-items:center;gap:5px;font-size:12px;font-weight:650;cursor:pointer;">
              <input type="checkbox" id="multiSyncLeadCb" ${state.meetingMultiSyncLead ? 'checked' : ''} /> 예비 광고주 자동 등록
            </label>
            <button type="button" class="btn btn-sm" data-action="clear-meeting-draft">취소</button>
            <button type="button" class="btn btn-sm btn-primary" data-action="save-multi-meetings" ${selectedCount === 0 ? 'disabled' : ''}>💾 선택된 ${selectedCount}건 모두 저장</button>
          </div>
        </div>
        <div class="stack" style="gap:8px;">
          ${items.map((it, idx) => `
            <div data-multi-idx="${idx}" style="background:#fff;border:1px solid var(--border);border-radius:10px;padding:10px 12px;${it.selected === false ? 'opacity:0.55;' : ''}">
              <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:8px;">
                <label style="display:flex;align-items:center;gap:6px;font-weight:800;font-size:13px;cursor:pointer;">
                  <input type="checkbox" data-mf="selected" ${it.selected !== false ? 'checked' : ''} />
                  <span class="badge badge-primary">#${idx + 1}</span>
                  <span>${esc(it.company || it.branch || '미팅 항목')}</span>
                </label>
                <button type="button" class="btn btn-sm btn-danger" data-del-multi="${idx}">제외</button>
              </div>
              <div class="form-grid" style="grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:8px;">
                <div class="form-group">
                  <label>지점명</label>
                  <input class="input" data-mf="branch" value="${esc(it.branch || '')}" style="padding:6px 8px;font-size:12.5px;" />
                </div>
                <div class="form-group">
                  <label>업체명</label>
                  <input class="input" data-mf="company" value="${esc(it.company || '')}" style="padding:6px 8px;font-size:12.5px;" />
                </div>
                <div class="form-group">
                  <label>담당자</label>
                  <input class="input" data-mf="contactName" value="${esc(it.contactName || '')}" style="padding:6px 8px;font-size:12.5px;" />
                </div>
                <div class="form-group">
                  <label>연락처</label>
                  <input class="input" data-mf="phone" value="${esc(it.phone || '')}" style="padding:6px 8px;font-size:12.5px;" />
                </div>
                <div class="form-group">
                  <label>방문 날짜</label>
                  <input type="date" class="input" data-mf="visitDate" value="${esc(it.visitDate || todayStr())}" style="padding:6px 8px;font-size:12.5px;" />
                </div>
                <div class="form-group">
                  <label>방문 시간</label>
                  <input type="time" class="input" data-mf="visitTime" value="${esc(it.visitTime || '11:00')}" style="padding:6px 8px;font-size:12.5px;" />
                </div>
                <div class="form-group">
                  <label>진행 상태</label>
                  <select class="select" data-mf="outcome" style="padding:6px 8px;font-size:12.5px;">
                    ${['예정', '긍정', '견적요청', '추가제안', '거절', '계약'].map((o) => `<option ${(it.outcome || '예정') === o ? 'selected' : ''}>${o}</option>`).join('')}
                  </select>
                </div>
                <div class="form-group">
                  <label>참고사항</label>
                  <input class="input" data-mf="notes" value="${esc(it.notes || '')}" style="padding:6px 8px;font-size:12.5px;" />
                </div>
              </div>
            </div>
          `).join('')}
        </div>
      </div>
    `;
  }

  function renderMeetings() {
    const db = state.db;
    const today = todayStr();
    if (!state.meetingMonth) state.meetingMonth = today.slice(0, 7);
    const allMeetings = db.meetings || [];
    const activeDate = state.meetingDate || today;
    const monthMeetings = allMeetings.filter((m) => extractDatePart(m.date).startsWith(state.meetingMonth));
    const selectedDayMeetings = allMeetings.filter((m) => extractDatePart(m.date) === activeDate);
    const hasSearch = Boolean(getActiveSearchQuery());

    const d = state.meetingDraft || {
      rawText: '',
      branch: '',
      company: '',
      contactName: '',
      phone: '',
      visitDate: activeDate,
      visitTime: '11:00',
      outcome: '예정',
      notes: ''
    };
    const meetings = allMeetings.filter((m) => {
      if (state.meetingOutcomeFilter !== 'all' && (m.outcome || '예정') !== state.meetingOutcomeFilter) return false;
      if (!hasSearch && extractDatePart(m.date) !== activeDate) return false;
      return matchSearch(m.company, m.branch, m.contactName, m.phone, m.summary, m.notes);
    }).sort((a, b) => {
      const da = extractDatePart(a.date), dbPart = extractDatePart(b.date);
      if (da !== dbPart) return da.localeCompare(dbPart);
      return extractTimePart(a.date).localeCompare(extractTimePart(b.date));
    });

    const subTabsHtml = `
      <div class="seg-toggle" style="margin-bottom:14px;">
        <button type="button" class="seg-btn ${state.meetingSubTab !== 'input' ? 'active' : ''}" data-mtg-subtab="list">📅 미팅리스트</button>
        <button type="button" class="seg-btn ${state.meetingSubTab === 'input' ? 'active' : ''}" data-mtg-subtab="input">📝 미팅 등록</button>
      </div>
    `;

    if (state.meetingSubTab === 'input') {
      return `
        ${subTabsHtml}
        <div class="card" style="margin-bottom:18px;">
          <div class="card-header">
            <div>
              <h3 class="card-title">📝 미팅 텍스트 붙여넣기 자동 등록</h3>
              <div class="card-sub">
                ${window.LuminosGCal?.isConnected()
                  ? '✅ <strong>구글 캘린더 자동 연동 중</strong> — 저장 시 자동 등록(알림 꺼짐), 삭제 시 캘린더에서도 자동 삭제됩니다.'
                  : '카톡/문자로 받은 미팅 양식을 붙여넣으면 항목이 자동 분리됩니다. (설정 탭에서 Google OAuth ID 연결 시 자동 등록·삭제 가능)'}
              </div>
            </div>
            <div style="display:flex;gap:8px;flex-wrap:wrap;">
              <button class="btn btn-sm" data-action="open-meeting-list">← 목록·캘린더로</button>
              ${window.LuminosGCal?.isConnected()
                ? `<span class="badge badge-emerald" style="height:31px;">📅 자동연동 ON (알림끔)</span>`
                : `<button class="btn btn-sm btn-soft" data-action="gcal-connect-quick">📅 구글 캘린더 연결</button>`}
              <button class="btn btn-sm btn-soft" data-action="sample-meeting-text">샘플 양식 넣기</button>
            </div>
          </div>

          <div class="ocr-layout">
            <div class="stack" style="gap:10px;">
              <textarea class="textarea" id="meetingPasteInput" style="min-height:175px;font-size:13px;line-height:1.6;" placeholder="지점명 : &#10;업체명 : &#10;담당자 : &#10;연락처 : &#10;방문시간 :&#10;참고사항 :">${esc(d.rawText || '')}</textarea>
              <div style="display:flex;gap:8px;flex-wrap:wrap;">
                <button class="btn btn-primary btn-sm" data-action="parse-meeting-text">✨ 자동 분석 (다중 건 지원)</button>
                <button class="btn btn-sm" data-action="clear-meeting-draft">초기화</button>
              </div>
            </div>

            <form id="meetingQuickForm" class="stack" style="gap:10px;">
              <div class="form-grid">
                <div class="form-group">
                  <label>지점명</label>
                  <input class="input" name="branch" value="${esc(d.branch || '')}" />
                </div>
                <div class="form-group">
                  <label>업체명 *</label>
                  <input class="input" name="company" required value="${esc(d.company || '')}" />
                </div>
                <div class="form-group">
                  <label>담당자</label>
                  <input class="input" name="contactName" value="${esc(d.contactName || '')}" />
                </div>
                <div class="form-group">
                  <label>연락처</label>
                  <input class="input" name="phone" value="${esc(d.phone || '')}" />
                </div>
                <div class="form-group">
                  <label>방문 날짜</label>
                  <input type="date" class="input" name="visitDate" value="${esc(d.visitDate || todayStr())}" />
                </div>
                <div class="form-group">
                  <label>방문 시간</label>
                  <input type="time" class="input" name="visitTime" value="${esc(d.visitTime || '11:00')}" />
                </div>
                <div class="form-group">
                  <label>진행 상태 / 결과</label>
                  <select class="select" name="outcome">
                    ${['예정', '긍정', '견적요청', '추가제안', '거절', '계약'].map((o) => `<option ${(d.outcome || '예정') === o ? 'selected' : ''}>${o}</option>`).join('')}
                  </select>
                </div>
                <div class="form-group">
                  <label>다음 액션 예정일</label>
                  <input type="date" class="input" name="nextActionDate" value="${esc(d.nextActionDate || '')}" />
                </div>
                <div class="form-group full">
                  <label>참고사항 / 미팅 내용</label>
                  <textarea class="textarea" name="notes">${esc(d.notes || '')}</textarea>
                </div>
              </div>
              <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;">
                <label style="display:flex;align-items:center;gap:6px;font-size:12.5px;font-weight:650;cursor:pointer;">
                  <input type="checkbox" name="syncLead" /> 예비 광고주 목록에도 자동 등록/연결
                </label>
                <div style="display:flex;gap:8px;flex-wrap:wrap;">
                  <button type="submit" class="btn btn-primary btn-sm" data-save-mode="save">💾 미팅 저장</button>
                  <button type="submit" class="btn btn-emerald btn-sm" data-save-mode="gcal">📅 저장 후 구글 캘린더 열기</button>
                </div>
              </div>
            </form>
          </div>
          ${renderMeetingMultiPreview()}
        </div>
      `;
    }

    return `
      ${subTabsHtml}
      ${renderMeetingCalendar(state.meetingMonth, monthMeetings)}

      <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;margin-top:14px;margin-bottom:8px;">
        <div style="font-size:14px;font-weight:800;color:var(--text);">
          ${hasSearch
            ? `🔍 검색 결과 (${meetings.length}건 · 날짜·시간순)`
            : `📅 ${esc(activeDate)}${activeDate === today ? ' (오늘)' : ''} 미팅 리스트 (${meetings.length}건 · 시간순)`}
        </div>
        <div style="display:flex;gap:6px;flex-wrap:wrap;">
          ${!hasSearch && activeDate !== today ? `<button class="btn btn-sm" data-action="clear-mtg-date">오늘(${esc(today)}) 미팅 보기</button>` : ''}
          <button class="btn btn-sm" data-action="export-all-ics">📅 전체 ICS 내보내기</button>
        </div>
      </div>

      <div class="toolbar">
        <div class="chip-group">
          ${[['all', '전체'], ['예정', '예정'], ['긍정', '긍정'], ['견적요청', '견적요청'], ['추가제안', '추가제안'], ['거절', '거절'], ['계약', '계약']].map(([k, l]) => `
            <button class="chip ${state.meetingOutcomeFilter === k ? 'active' : ''}" data-mtg-filter="${k}">${l}</button>
          `).join('')}
        </div>
        <div class="toolbar-actions">
          <button class="btn btn-sm" data-action="new-meeting">+ 일반 미팅 등록</button>
        </div>
      </div>

      ${meetings.length === 0 ? `<div class="card"><div class="empty-state">${hasSearch ? '검색어와 일치하는 미팅이 없습니다.' : `<strong>${esc(activeDate)}${activeDate === today ? ' (오늘)' : ''}에 등록된 미팅이 없습니다.</strong><br/>달력에서 다른 날짜를 클릭하면 해당 날짜 미팅을 확인할 수 있습니다.`}</div></div>` : `
        <div class="entity-grid">
          ${meetings.map((m) => {
            const gcalUrl = buildGoogleCalendarUrl(m);
            return `
              <div class="entity-card">
                <div class="entity-card-top">
                  <div>
                    <h3 class="entity-title">${esc(m.company)}</h3>
                    <div class="entity-sub">${m.branch ? `📍 ${esc(m.branch)}` : '지점명 미입력'}</div>
                  </div>
                  ${renderMeetingOutcomeSelect(m)}
                </div>
                <div class="entity-meta">
                  <div>🕒 <strong>${esc(m.date || '-')}</strong> · ${esc(m.type || '방문')} ${m.gcalEventId ? `<span class="badge badge-emerald">캘린더 자동연동</span>` : ''}</div>
                  ${m.contactName ? `<div>👤 담당자: ${esc(m.contactName)}</div>` : ''}
                  ${m.phone ? `<div>연락처: ${renderPhoneHtml(m.phone)}</div>` : ''}
                  ${(m.notes || m.summary) ? `<div style="margin-top:4px;padding:7px 9px;background:var(--surface-alt);border-radius:8px;color:var(--text-secondary);">${esc(m.notes || m.summary)}</div>` : ''}
                </div>
                <div class="entity-actions">
                  <a class="btn btn-sm btn-primary" href="${esc(gcalUrl)}" target="_blank" rel="noopener">📅 구글 캘린더</a>
                  <button class="btn btn-sm" data-action="export-one-ics" data-id="${esc(m.id)}">ICS</button>
                  <button class="btn btn-sm btn-soft" data-action="quote-from-meeting" data-id="${esc(m.id)}">견적 작성</button>
                  <button class="btn btn-sm btn-danger" data-action="delete-meeting" data-id="${esc(m.id)}">삭제</button>
                </div>
              </div>
            `;
          }).join('')}
        </div>
      `}
    `;
  }

  // ---------- ③ Quotes & Business Cards (OCR Text-Only) View ----------
  function renderQuotesSubTabs() {
    const qCnt = (state.db.quotes || []).length;
    const cCnt = (state.db.business_cards || []).length;
    const pCnt = (state.db.proposals || []).length;
    return `
      <div class="seg-toggle" style="margin-bottom:14px;">
        <button type="button" class="seg-btn ${state.quoteSubTab === 'quotes' ? 'active' : ''}" data-quote-subtab="quotes">📄 견적서 목록 (${qCnt})</button>
        <button type="button" class="seg-btn ${state.quoteSubTab === 'cards' ? 'active' : ''}" data-quote-subtab="cards">📇 명함 관리 · OCR (${cCnt})</button>
        ${hasPermission('proposals') ? `<button type="button" class="seg-btn ${state.quoteSubTab === 'proposals' ? 'active' : ''}" data-quote-subtab="proposals">📎 제안서 관리 (${pCnt})</button>` : ''}
      </div>
    `;
  }

  function proposalFileIcon(p) {
    const s = String((p?.fileName || '') + ' ' + (p?.mimeType || '')).toLowerCase();
    if (s.includes('pdf')) return '📕';
    if (s.includes('ppt') || s.includes('presentation')) return '📊';
    if (s.includes('xls') || s.includes('sheet')) return '📗';
    if (s.includes('doc') || s.includes('word')) return '📘';
    if (s.includes('image') || /\.(png|jpe?g|webp)/.test(s)) return '🖼️';
    return '📎';
  }

  function blobToBase64Raw(blob) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => {
        const res = String(reader.result || '');
        const idx = res.indexOf(',');
        resolve(idx >= 0 ? res.slice(idx + 1) : res);
      };
      reader.onerror = () => reject(new Error('파일 변환 실패'));
      reader.readAsDataURL(blob);
    });
  }

  function renderProposalsPanel() {
    const list = (state.db.proposals || []).filter((p) =>
      matchSearch(p.title, p.fileName, p.notes)
    );
    const gdriveOk = Boolean(window.LuminosGDrive?.isConnected());
    return `
      <div class="card" style="margin-bottom:18px;">
        <div class="card-header">
          <div>
            <h3 class="card-title">📎 제안서 파일 관리 (Google Drive 전용 저장)</h3>
            <div class="card-sub">
              ${gdriveOk
                ? '✅ Google Drive 연동됨 — 업로드한 제안서는 구글 드라이브(<code>Proposals</code> 폴더)에만 저장되며, 견적서 발송 시 첨부 여부를 선택할 수 있습니다.'
                : '⚠️ 파일 업로드 전 [설정]에서 Google Drive를 연결해 주세요. 기존 드라이브 공유 링크는 [+ 드라이브 링크 추가]로 바로 등록할 수 있습니다.'}
            </div>
          </div>
        </div>
        <div class="form-grid" style="margin-bottom:12px;">
          <div class="form-group">
            <label>제안서 표시 제목 (선택)</label>
            <input class="input" id="proposalTitleInput" placeholder="예: 2027 엘리베이터 TV 매체소개서" />
          </div>
          <div class="form-group">
            <label>비고 / 설명 (선택)</label>
            <input class="input" id="proposalNotesInput" placeholder="예: 기본 회사소개서 + 단가 안내 포함" />
          </div>
        </div>
        <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;">
          <label class="btn btn-primary btn-sm" style="cursor:pointer;">
            ＋ 제안서 파일 업로드 (Google Drive)
            <input type="file" id="proposalFileInput" accept=".pdf,.ppt,.pptx,.doc,.docx,.xls,.xlsx,.png,.jpg,.jpeg,.webp" style="display:none;" />
          </label>
          <button type="button" class="btn btn-sm" data-action="add-proposal-link">＋ 드라이브 링크 추가</button>
          <span id="proposalUploadMsg" style="font-size:12px;font-weight:600;color:var(--primary);"></span>
        </div>
        <div class="help-text" style="margin-top:8px;">
          ※ Gmail 직접 발송 시 <strong>15MB 이하</strong> 드라이브 파일은 <strong>실제 첨부파일</strong>로 발송되며, 15MB 초과 파일·외부 링크는 메일 본문에 <strong>드라이브 열람/다운로드 링크</strong>로 자동 첨부됩니다.
        </div>
      </div>

      <div class="card">
        <div class="card-header">
          <div>
            <h3 class="card-title">등록된 제안서 목록 (${list.length}건)</h3>
            <div class="card-sub">견적서 미리보기·발송 화면에서 원하는 제안서를 선택해 함께 발송할 수 있습니다</div>
          </div>
        </div>
        ${list.length === 0 ? `<div class="empty-state"><strong>등록된 제안서가 없습니다.</strong>상단에서 PDF·PPT 제안서 파일을 Google Drive에 추가해 보세요.</div>` : `
          <div class="entity-grid">
            ${list.map((p) => `
              <div class="entity-card">
                <div class="entity-card-top">
                  <div style="min-width:0;">
                    <h3 class="entity-title">${proposalFileIcon(p)} ${esc(p.title || p.fileName || '제안서')}</h3>
                    <div class="entity-sub">${esc(p.fileName || '')}${p.fileSize ? ` · ${formatBytesShort(p.fileSize)}` : ''}</div>
                  </div>
                  <span class="badge ${p.storage === 'gdrive' ? 'badge-emerald' : 'badge-neutral'}">${p.storage === 'gdrive' ? 'Google Drive' : '외부 링크'}</span>
                </div>
                ${p.notes ? `<div class="entity-meta"><div>${esc(p.notes)}</div></div>` : ''}
                ${p.fileSize > 15 * 1024 * 1024 ? `<div class="entity-meta"><div style="color:var(--amber);font-size:11.5px;">※ 15MB 초과 — 발송 시 드라이브 링크로 자동 첨부</div></div>` : ''}
                <div class="entity-actions">
                  ${p.driveUrl ? `<a class="btn btn-sm btn-soft" href="${esc(p.driveUrl)}" target="_blank" rel="noopener">드라이브 열기</a>` : ''}
                  <button class="btn btn-sm btn-danger" data-action="delete-proposal" data-id="${esc(p.id)}">삭제</button>
                </div>
              </div>
            `).join('')}
          </div>
        `}
      </div>
    `;
  }

  function renderBusinessCardsPanel() {
    const cards = (state.db.business_cards || []).filter((c) =>
      matchSearch(c.company, c.name, c.title, c.mobile, c.phone, c.fax, c.email, c.address, c.notes)
    );
    const d = state.cardDraft || { fields: {} };
    const f = d.fields || {};

    return `
      <div class="card" style="margin-bottom:18px;">
        <div class="card-header">
          <div>
            <h3 class="card-title">📇 명함 OCR 등록 (텍스트만 저장)</h3>
            <div class="card-sub">명함 이미지는 Google Drive·스토리지·서버에 <strong>저장하지 않으며</strong>, 추출된 텍스트 정보만 저장됩니다.</div>
          </div>
          ${state.cardDraft ? `<button class="btn btn-sm" data-action="clear-card-draft">초기화</button>` : ''}
        </div>

        <div class="ocr-layout">
          <div>
            <div class="dropzone" id="cardDropzone" style="min-height:190px;">
              ${d.previewUrl ? `
                <img src="${esc(d.previewUrl)}" alt="명함 임시 미리보기" class="contract-preview-img" style="max-height:220px;" />
                <div style="font-size:11.5px;color:var(--text-muted);">임시 미리보기 (저장 시 이미지는 즉시 파기됩니다)</div>
              ` : `
                <div style="font-size:34px;">📇</div>
                <div style="font-weight:750;">명함을 촬영하거나 이미지를 올리세요</div>
                <div style="font-size:12px;color:var(--text-muted);">이미지는 저장되지 않고 문자만 자동 인식합니다</div>
              `}
              <div style="display:flex;gap:8px;flex-wrap:wrap;justify-content:center;">
                <label class="btn btn-primary btn-sm" style="cursor:pointer;">
                  📷 명함 촬영 / 선택
                  <input type="file" id="cardCameraInput" accept="image/*" capture="environment" style="display:none;" />
                </label>
                <label class="btn btn-sm" style="cursor:pointer;">
                  📁 파일 선택
                  <input type="file" id="cardFileInput" accept="image/*" style="display:none;" />
                </label>
              </div>
              <div id="cardOcrStatus" style="font-size:12px;font-weight:650;color:var(--primary);"></div>
            </div>
          </div>

          <form id="cardSaveForm" class="stack" style="gap:10px;">
            <div class="form-grid">
              <div class="form-group">
                <label>상호명 / 회사명 *</label>
                <input class="input" name="company" required value="${esc(f.company || '')}" />
              </div>
              <div class="form-group">
                <label>성함 / 담당자명 *</label>
                <input class="input" name="name" required value="${esc(f.name || '')}" />
              </div>
              <div class="form-group">
                <label>부서 / 직함</label>
                <input class="input" name="title" value="${esc(f.title || '')}" />
              </div>
              <div class="form-group">
                <label>휴대폰</label>
                <input class="input" name="mobile" value="${esc(f.mobile || '')}" />
              </div>
              <div class="form-group">
                <label>대표 / 유선전화</label>
                <input class="input" name="phone" value="${esc(f.phone || '')}" />
              </div>
              <div class="form-group">
                <label>팩스번호</label>
                <input class="input" name="fax" value="${esc(f.fax || '')}" />
              </div>
              <div class="form-group">
                <label>이메일</label>
                <input type="email" class="input" name="email" value="${esc(f.email || '')}" />
              </div>
              <div class="form-group">
                <label>홈페이지</label>
                <input class="input" name="website" value="${esc(f.website || '')}" />
              </div>
              <div class="form-group full">
                <label>주소</label>
                <input class="input" name="address" value="${esc(f.address || '')}" />
              </div>
              <div class="form-group full">
                <label>메모</label>
                <input class="input" name="notes" value="${esc(f.notes || '')}" />
              </div>
            </div>
            <div style="display:flex;justify-content:flex-end;gap:8px;flex-wrap:wrap;">
              <button type="submit" class="btn btn-sm btn-soft" data-card-save-mode="quote">💾 저장 후 견적서 작성</button>
              <button type="submit" class="btn btn-sm btn-primary" data-card-save-mode="save">💾 명함 텍스트 저장</button>
            </div>
          </form>
        </div>
      </div>

      <div class="card">
        <div class="card-header">
          <div>
            <h3 class="card-title">저장된 명함 목록 (${cards.length}건)</h3>
            <div class="card-sub">상단 검색창에서 상호명·성함·전화번호·이메일로 바로 검색할 수 있습니다</div>
          </div>
        </div>
        ${cards.length === 0 ? `<div class="empty-state"><strong>저장된 명함이 없습니다.</strong>상단에서 명함을 촬영하거나 직접 입력해 저장해 보세요.</div>` : `
          <div class="entity-grid">
            ${cards.map((c) => `
              <div class="entity-card">
                <div class="entity-card-top">
                  <div>
                    <h3 class="entity-title">${esc(c.name || '-')} ${c.title ? `<span style="font-size:12.5px;font-weight:600;color:var(--text-secondary);">· ${esc(c.title)}</span>` : ''}</h3>
                    <div class="entity-sub"><strong>${esc(c.company || '상호 미입력')}</strong></div>
                  </div>
                  <span class="badge badge-neutral">텍스트</span>
                </div>
                <div class="entity-meta">
                  ${c.mobile ? `<div>📱 ${renderPhoneHtml(c.mobile)}</div>` : ''}
                  ${c.phone ? `<div>☎️ ${renderPhoneHtml(c.phone)}</div>` : ''}
                  ${c.fax ? `<div>📠 ${esc(c.fax)}</div>` : ''}
                  ${c.email ? `<div>${renderEmailHtml(c.email)}</div>` : ''}
                  ${c.address ? `<div>📍 ${esc(c.address)}</div>` : ''}
                  ${c.website ? `<div>🌐 ${esc(c.website)}</div>` : ''}
                  ${c.notes ? `<div style="margin-top:3px;padding:6px 8px;background:var(--surface-alt);border-radius:7px;color:var(--text-secondary);">${esc(c.notes)}</div>` : ''}
                </div>
                <div class="entity-actions">
                  <button class="btn btn-sm btn-primary" data-action="quote-from-card" data-id="${esc(c.id)}">📄 견적서 작성</button>
                  <button class="btn btn-sm" data-action="edit-card" data-id="${esc(c.id)}">수정</button>
                  <button class="btn btn-sm btn-danger" data-action="delete-card" data-id="${esc(c.id)}">삭제</button>
                </div>
              </div>
            `).join('')}
          </div>
        `}
      </div>
    `;
  }

  function openCardEditModal(card) {
    if (!card) return;
    openModal({
      title: `명함 수정 — ${card.company || card.name}`,
      bodyHtml: `
        <form id="cardEditForm" class="form-grid">
          <div class="form-group"><label>상호명 *</label><input class="input" name="company" required value="${esc(card.company || '')}" /></div>
          <div class="form-group"><label>성함 *</label><input class="input" name="name" required value="${esc(card.name || '')}" /></div>
          <div class="form-group"><label>부서/직함</label><input class="input" name="title" value="${esc(card.title || '')}" /></div>
          <div class="form-group"><label>휴대폰</label><input class="input" name="mobile" value="${esc(card.mobile || '')}" /></div>
          <div class="form-group"><label>대표/유선전화</label><input class="input" name="phone" value="${esc(card.phone || '')}" /></div>
          <div class="form-group"><label>팩스</label><input class="input" name="fax" value="${esc(card.fax || '')}" /></div>
          <div class="form-group"><label>이메일</label><input class="input" name="email" value="${esc(card.email || '')}" /></div>
          <div class="form-group"><label>홈페이지</label><input class="input" name="website" value="${esc(card.website || '')}" /></div>
          <div class="form-group full"><label>주소</label><input class="input" name="address" value="${esc(card.address || '')}" /></div>
          <div class="form-group full"><label>메모</label><input class="input" name="notes" value="${esc(card.notes || '')}" /></div>
        </form>
      `,
      footerHtml: `<button class="btn" id="mCancel">취소</button><button class="btn btn-primary" id="mSave">저장</button>`,
      onMount: (box) => {
        box.querySelector('#mCancel').onclick = closeModal;
        box.querySelector('#mSave').onclick = async () => {
          const form = box.querySelector('#cardEditForm');
          if (!form.reportValidity()) return;
          const fd = new FormData(form);
          await saveEntity('business_cards', {
            ...card,
            company: fd.get('company').trim(),
            name: fd.get('name').trim(),
            title: fd.get('title').trim(),
            mobile: fd.get('mobile').trim(),
            phone: fd.get('phone').trim(),
            fax: fd.get('fax').trim(),
            email: fd.get('email').trim(),
            website: fd.get('website').trim(),
            address: fd.get('address').trim(),
            notes: fd.get('notes').trim()
          });
          closeModal();
          toast('명함 정보를 수정했습니다.', 'success');
        };
      }
    });
  }

  async function handleCardImageFile(file) {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = async (ev) => {
      const dataUrl = ev.target.result;
      state.cardDraft = { previewUrl: dataUrl, fields: {} };
      render();
      const statusEl = document.getElementById('cardOcrStatus');
      const setMsg = (m) => { if (statusEl) statusEl.textContent = m; };

      // 1) Try local server Gemini Vision (in-memory only, NO disk save!)
      if (isLocalOrigin() && !state.cloudMode) {
        try {
          setMsg('명함 AI 텍스트 추출 중… (이미지 미저장)');
          const resp = await api('/api/ocr-card', { method: 'POST', body: JSON.stringify({ dataUrl }) });
          if (resp.ok && resp.data) {
            state.cardDraft.fields = resp.data;
            render();
            toast('AI로 명함 텍스트를 추출했습니다! 확인 후 저장하세요.', 'success');
            return;
          }
        } catch { /* fallback to browser OCR */ }
      }

      // 2) Browser Tesseract.js OCR (works on GitHub Pages, Android APK, and PC without API key!)
      try {
        setMsg('브라우저 내 한글 명함 OCR 인식 중… (이미지 미저장)');
        const res = await window.AdFlowOCR.tryBusinessCardOcr(dataUrl, setMsg);
        state.cardDraft.fields = res.parsed || {};
        render();
        toast('명함 텍스트 인식 완료! 오타가 없는지 확인 후 저장하세요.', 'success');
      } catch {
        setMsg('자동 인식에 실패했습니다. 우측 입력란에 직접 입력해 저장해 주세요.');
        toast('OCR 인식 실패 — 수동 입력으로 저장할 수 있습니다.', 'warn');
      }
    };
    reader.readAsDataURL(file);
  }

  function renderQuotes() {
    const db = state.db;
    if (state.quoteSubTab === 'cards') {
      return renderQuotesSubTabs() + renderBusinessCardsPanel();
    }
    if (state.quoteSubTab === 'proposals') {
      return renderQuotesSubTabs() + renderProposalsPanel();
    }
    const quotes = (db.quotes || []).filter((q) => {
      if (state.quoteStatusFilter !== 'all' && q.status !== state.quoteStatusFilter) return false;
      return matchSearch(q.quoteNumber, q.company, q.title, q.contactName);
    });

    return `
      ${renderQuotesSubTabs()}
      <div class="toolbar">
        <div class="chip-group">
          ${[['all', '전체'], ['draft', '작성 중'], ['sent', '발송 완료'], ['approved', '승인됨'], ['rejected', '보류/거절']].map(([k, label]) => `
            <button class="chip ${state.quoteStatusFilter === k ? 'active' : ''}" data-quote-filter="${k}">${label}</button>
          `).join('')}
        </div>
        <div class="toolbar-actions">
          <button class="btn" data-action="open-quote-template">🎨 내 견적서 양식 설정</button>
          <button class="btn btn-primary" data-action="new-quote">+ 새 견적서 작성</button>
        </div>
      </div>

      ${quotes.length === 0 ? `<div class="card"><div class="empty-state"><strong>견적서가 없습니다.</strong>광고주에 발송할 견적서를 작성해 보세요.</div></div>` : `
        <div class="card" style="padding:8px 16px;">
          <div class="table-wrap">
            <table class="data-table">
              <thead>
                <tr>
                  <th>견적번호</th>
                  <th>광고주 / 견적명</th>
                  <th>발행일 · 유효기간</th>
                  <th class="num">합계 금액 (VAT포함)</th>
                  <th>상태</th>
                  <th class="num">작업</th>
                </tr>
              </thead>
              <tbody>
                ${quotes.map((q) => {
                  const st = QUOTE_STATUS[q.status] || QUOTE_STATUS.draft;
                  return `
                    <tr>
                      <td><strong>${esc(q.quoteNumber)}</strong></td>
                      <td>
                        <div style="font-weight:700">${esc(q.company)}</div>
                        <div style="font-size:12px;color:var(--text-muted)">${esc(q.title)}</div>
                      </td>
                      <td>
                        <div>${esc(q.issueDate)}</div>
                        <div style="font-size:11.5px;color:var(--text-muted)">~ ${esc(q.validUntil)}</div>
                      </td>
                      <td class="num"><strong>${won(q.totalAmount)}</strong></td>
                      <td><span class="badge ${st.badge}">${st.label}</span></td>
                      <td class="num">
                        <div style="display:inline-flex;gap:5px;flex-wrap:wrap;justify-content:flex-end;">
                          <button class="btn btn-sm btn-soft" data-action="preview-quote" data-id="${esc(q.id)}">미리보기·발송</button>
                          <button class="btn btn-sm" data-action="convert-quote" data-id="${esc(q.id)}">계약전환</button>
                          <button class="btn btn-sm" data-action="edit-quote" data-id="${esc(q.id)}">수정</button>
                          <button class="btn btn-sm btn-danger" data-action="delete-quote" data-id="${esc(q.id)}">삭제</button>
                        </div>
                      </td>
                    </tr>
                  `;
                }).join('')}
              </tbody>
            </table>
          </div>
        </div>
      `}
    `;
  }

  // ---------- ④ Contracts & OCR View ----------
  function renderContracts() {
    const db = state.db;
    const contracts = (db.contracts || []).filter((c) =>
      matchSearch(c.signedDate, c.contractNumber, c.clientCompany, c.title, c.contactName, c.businessNumber, c.address, c.companyPhone)
    );
    const hasGemini = Boolean(db.hasGeminiKey || state.serverInfo?.hasGeminiKey);
    const gdriveConnected = Boolean(window.LuminosGDrive?.isConnected());

    const draft = state.ocrDraft;
    return `
      <div class="card" style="margin-bottom:18px;">
        <div class="card-header">
          <div>
            <h3 class="card-title">📸 계약서 이미지 자동 추출 등록</h3>
            <div class="card-sub">
              ${gdriveConnected
                ? '✅ Google Drive 연동됨 — 이미지·영상은 구글 드라이브에만 저장되고 웹/DB에는 텍스트·링크만 저장됩니다.'
                : '⚠️ 이미지·영상은 Google Drive에만 저장됩니다. 웹/DB에는 텍스트만 저장되며, [설정]에서 구글 드라이브를 연결하면 파일이 자동 업로드됩니다.'}
            </div>
          </div>
          <div style="display:flex;gap:8px;flex-wrap:wrap;">
            <button class="btn btn-sm btn-soft" data-action="demo-contract">🧪 샘플 계약서로 바로 체험</button>
            ${draft ? `<button class="btn btn-sm" data-action="clear-ocr-draft">초기화</button>` : ''}
          </div>
        </div>

        <div class="ocr-layout">
          <div>
            <div class="dropzone" id="contractDropzone">
              ${draft?.previewUrl ? `
                <img src="${esc(draft.previewUrl)}" alt="계약서 미리보기" class="contract-preview-img" />
                <div style="font-size:12px;color:var(--text-muted);">${esc(draft.filename || '업로드된 계약서')} · ${esc(draft.sourceLabel || '')}</div>
              ` : `
                <div style="font-size:36px;">📄</div>
                <div style="font-weight:750;">계약서 사진을 올리거나 촬영하세요</div>
                <div style="font-size:12.5px;color:var(--text-muted);">PC에서는 드래그 & 드롭, 안드로이드에서는 카메라 촬영 가능</div>
              `}
              <div style="display:flex;gap:8px;flex-wrap:wrap;justify-content:center;margin-top:4px;">
                <label class="btn btn-primary btn-sm" style="cursor:pointer;">
                  📷 사진 촬영 / 선택
                  <input type="file" id="contractFileInput" accept="image/*" capture="environment" style="display:none;" />
                </label>
                <label class="btn btn-sm" style="cursor:pointer;">
                  📁 파일 불러오기
                  <input type="file" id="contractGalleryInput" accept="image/*" style="display:none;" />
                </label>
                ${draft?.dataUrl ? `<button class="btn btn-sm btn-soft" data-action="run-ocr-again">🔍 자동 추출 다시 실행</button>` : ''}
              </div>
              <div id="ocrStatusMsg" style="font-size:12px;font-weight:600;color:var(--primary);"></div>
            </div>
          </div>

          <form id="contractDraftForm" class="stack">
            <div class="form-grid">
              <div class="form-group">
                <label>계약일자</label>
                <input type="date" class="input" name="signedDate" value="${esc(draft?.fields?.signedDate || todayStr())}" />
              </div>
              <div class="form-group">
                <label>광고주 상호명 *</label>
                <input class="input" name="clientCompany" required value="${esc(draft?.fields?.clientCompany || '')}" placeholder="예: 주식회사 블룸라이프" />
              </div>
              <div class="form-group">
                <label>사업자번호</label>
                <input class="input" name="businessNumber" value="${esc(draft?.fields?.businessNumber || '')}" placeholder="000-00-00000" />
              </div>
              <div class="form-group">
                <label>대표번호</label>
                <input class="input" name="companyPhone" value="${esc(draft?.fields?.companyPhone || '')}" placeholder="02-0000-0000 / 1566-0000" />
              </div>
              <div class="form-group full">
                <label>주소</label>
                <input class="input" name="address" value="${esc(draft?.fields?.address || '')}" placeholder="예: 서울시 도봉구 도봉로 152가길 54, 3층" />
              </div>
              <div class="form-group full">
                <label>매체명 *</label>
                <input class="input" name="title" required value="${esc(draft?.fields?.title || '')}" placeholder="예: 엘리베이터 TV 광고, 봄 시즌 통합 퍼포먼스" />
              </div>
              <div class="form-group">
                <label>담당자명</label>
                <input class="input" name="contactName" value="${esc(draft?.fields?.contactName || '')}" placeholder="홍길동 팀장" />
              </div>
              <div class="form-group">
                <label>담당자 연락처</label>
                <input class="input" name="contactPhone" value="${esc(draft?.fields?.contactPhone || '')}" placeholder="010-0000-0000" />
              </div>
              <div class="form-group full">
                <label>이메일</label>
                <input class="input" name="contactEmail" value="${esc(draft?.fields?.contactEmail || '')}" placeholder="contact@company.kr" />
              </div>
              <div class="form-group">
                <label>광고 시작일</label>
                <input type="date" class="input" name="startDate" value="${esc(draft?.fields?.startDate || todayStr())}" />
              </div>
              <div class="form-group">
                <label>광고 종료일 (알림 기준)</label>
                <input type="date" class="input" name="endDate" value="${esc(draft?.fields?.endDate || addDays(todayStr(), 30))}" />
              </div>
              <div class="form-group full">
                <label>계약기간</label>
                <input class="input" name="contractPeriod" id="ctrPeriod" list="ctrPeriodPresets" value="${esc(draft?.fields?.contractPeriod || '1개월')}" placeholder="예: 1개월, 3개월, 6개월, 12개월, 14일" />
                <datalist id="ctrPeriodPresets">
                  <option value="14일"></option>
                  <option value="1개월"></option>
                  <option value="2개월"></option>
                  <option value="3개월"></option>
                  <option value="6개월"></option>
                  <option value="12개월"></option>
                </datalist>
              </div>
              <div class="form-group">
                <label>월광고비 (VAT포함)</label>
                <input type="number" class="input" name="monthlyAmount" id="ctrMonthly" value="${esc(draft?.fields?.monthlyAmount ?? draft?.fields?.totalAmount ?? 0)}" />
              </div>
              <div class="form-group">
                <label>제작비 (VAT포함)</label>
                <input type="number" class="input" name="productionCost" id="ctrProduction" value="${esc(draft?.fields?.productionCost ?? 0)}" placeholder="0" />
              </div>
              <div class="form-group full">
                <label>총 계약금액 (VAT포함) <span style="font-weight:500;color:var(--text-muted);">(월광고비 × 개월수 + 제작비)</span></label>
                <input type="number" class="input" name="totalAmount" id="ctrTotal" value="${esc(draft?.fields?.totalAmount ?? 0)}" />
              </div>
              <div class="form-group full">
                <label>집행 매체 (쉼표로 구분)</label>
                <input class="input" name="mediaChannels" value="${esc((draft?.fields?.mediaChannels || []).join(', '))}" placeholder="메타 광고, 네이버 검색광고, 유튜브" />
              </div>
              <div class="form-group full">
                <label>결제 조건 / 특약 메모</label>
                <input class="input" name="paymentTerms" value="${esc(draft?.fields?.paymentTerms || '선금 50% / 잔금 50%')}" />
              </div>
              <div class="form-group">
                <label>수금 방식 *</label>
                <select class="select" name="paymentMethod" id="ctrPaymentMethod">
                  <option value="세금계산서" ${(draft?.fields?.paymentMethod || '세금계산서') === '세금계산서' ? 'selected' : ''}>세금계산서</option>
                  <option value="카드 결제" ${draft?.fields?.paymentMethod === '카드 결제' ? 'selected' : ''}>카드 결제</option>
                  <option value="기타" ${draft?.fields?.paymentMethod === '기타' ? 'selected' : ''}>기타</option>
                </select>
              </div>
              <div class="form-group">
                <label>결제 형태 *</label>
                <select class="select" name="paymentType" id="ctrPaymentType">
                  <option value="일시불" ${(draft?.fields?.paymentType || '일시불') !== '할부' ? 'selected' : ''}>일시불</option>
                  <option value="할부" ${draft?.fields?.paymentType === '할부' ? 'selected' : ''}>할부</option>
                </select>
              </div>
              <div class="form-group full ${draft?.fields?.paymentType === '할부' ? '' : 'hidden'}" id="ctrInstallmentWrap">
                <div class="pay-opt-box">
                  <div style="font-size:12px;font-weight:750;color:var(--primary);">할부 상세 정보 (수금 스케줄에 월별 자동 반영)</div>
                  <div class="form-grid">
                    <div class="form-group">
                      <label>할부 개월 수 (개월)</label>
                      <input type="number" class="input" name="installmentMonths" id="ctrInstMonths" min="2" max="36" value="${esc(draft?.fields?.installmentMonths || 3)}" placeholder="예: 3" />
                    </div>
                    <div class="form-group">
                      <label>할부 결제일 (매월 D일)</label>
                      <input type="number" class="input" name="installmentDay" id="ctrInstDay" min="1" max="31" value="${esc(draft?.fields?.installmentDay || 15)}" placeholder="예: 15" />
                    </div>
                  </div>
                  <div class="help-text" id="ctrInstPreview"></div>
                </div>
              </div>
              <div class="form-group full">
                <label>기타 사항 (추가 메모 / 특이조건)</label>
                <textarea class="textarea" name="notes" placeholder="수금 관련 특이사항, 담당자 요청사항 등 기타 내용을 입력하세요.">${esc(draft?.fields?.notes || '')}</textarea>
              </div>
              <div class="form-group full">
                <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;margin-bottom:6px;">
                  <label style="margin:0;">광고 영상 / 포스터 <span style="font-weight:500;color:var(--text-muted);">(Google Drive 전용 저장)</span></label>
                  <div style="display:flex;gap:6px;align-items:center;">
                    <label class="btn btn-sm btn-primary" style="cursor:pointer;padding:0 10px;height:30px;" title="영상/포스터 파일 추가 (구글 드라이브 업로드)">
                      ＋ 추가
                      <input type="file" id="ctrMediaFileInput" accept="image/*,video/*" multiple style="display:none;" />
                    </label>
                    <button type="button" class="btn btn-sm" id="ctrMediaLinkBtn" style="height:30px;" title="Google Drive 또는 공유 링크 직접 추가">＋ 링크</button>
                  </div>
                </div>
                <div id="ctrMediaStatusMsg" style="font-size:11.5px;font-weight:600;color:var(--primary);margin-bottom:4px;"></div>
                <div id="ctrMediaDraftList" style="display:flex;flex-direction:column;gap:6px;padding:10px;border:1px dashed var(--border);border-radius:10px;background:var(--surface-alt);">
                  ${renderMediaAssetsRows(state.contractMediaDraft, 'data-remove-media-idx')}
                </div>
              </div>
            </div>

            <div style="background:var(--surface-alt);border:1px solid var(--border);border-radius:10px;padding:12px;">
              <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;flex-wrap:wrap;gap:6px;">
                <label style="display:flex;align-items:center;gap:6px;font-size:12.5px;font-weight:700;cursor:pointer;">
                  <input type="checkbox" name="autoPayments" checked /> 수금 스케줄 자동 생성
                </label>
                <select class="select" name="splitPreset" id="ctrSplitPreset" style="width:auto;height:30px;padding:0 8px;font-size:12px;">
                  <option value="auto" selected>결제 형태 기준 자동 (할부/추출일정)</option>
                  <option value="monthly">월납</option>
                  <option value="10-90">계약금 10% / 잔금 90%</option>
                  <option value="100">일시불 (100%)</option>
                  <option value="50-50">선금 50% / 잔금 50%</option>
                  <option value="40-30-30">계약금 40% / 중도 30% / 잔금 30%</option>
                  <option value="30-40-30">계약금 30% / 중도 40% / 잔금 30%</option>
                </select>
              </div>
              <div style="display:flex;gap:14px;flex-wrap:wrap;align-items:center;">
                <label style="display:flex;align-items:center;gap:6px;font-size:12.5px;font-weight:700;cursor:pointer;">
                  <input type="checkbox" name="autoCampaign" checked /> 광고 집행 캠페인 자동 등록
                </label>
                <div style="display:flex;align-items:center;gap:6px;font-size:12px;">
                  <span>종료 전 알림</span>
                  <input type="number" class="input" name="alertDaysBefore" value="${esc(db.settings?.defaultAlertDays ?? 7)}" style="width:62px;padding:4px 8px;" min="1" max="60" />
                  <span>일 전</span>
                </div>
              </div>
              ${draft?.fields?.paymentSchedule?.length ? `
                <div style="margin-top:8px;font-size:12px;color:var(--text-secondary);">
                  <strong>추출된 수금 스케줄 미리보기:</strong>
                  ${draft.fields.paymentSchedule.map((ps) => `<div>· ${esc(ps.label)}: ${esc(ps.dueDate)} / ${won(ps.amount)}</div>`).join('')}
                </div>
              ` : ''}
            </div>

            <div style="display:flex;justify-content:flex-end;gap:8px;">
              <button type="submit" class="btn btn-primary">💾 계약 저장 (캠페인·수금 연동)</button>
            </div>
          </form>
        </div>
        ${renderMeetingMultiPreview()}
      </div>

      <div class="card">
        <div class="card-header">
          <div>
            <h3 class="card-title">저장된 계약서 목록 (${contracts.length}건)</h3>
            <div class="card-sub">원본 계약서 이미지와 추출 정보를 언제든 열람할 수 있습니다</div>
          </div>
        </div>
        ${contracts.length === 0 ? `<div class="empty-state">저장된 계약서가 없습니다.</div>` : `
          <div class="entity-grid">
            ${contracts.map((c) => {
              const mediaList = Array.isArray(c.mediaAssets) ? c.mediaAssets : [];
              return `
              <div class="entity-card">
                <div class="entity-card-top">
                  <div>
                    <h3 class="entity-title">${esc(c.clientCompany)}</h3>
                    <div class="entity-sub">매체명: ${esc(c.title)}</div>
                  </div>
                  <span class="badge badge-primary">${esc(c.extractionSource || '등록됨')}</span>
                </div>
                <div class="entity-amount">${won(c.totalAmount)}</div>
                <div class="tag-row">
                  <span class="tag">${c.paymentMethod === '카드 결제' ? '💳 카드 결제' : c.paymentMethod === '기타' ? '📝 기타' : '🧾 세금계산서'}</span>
                  <span class="tag">${c.paymentType === '할부' ? `할부 ${c.installmentMonths || 0}개월 (매월 ${c.installmentDay || '-'}일)` : '일시불'}</span>
                </div>
                <div class="entity-meta">
                  <div>계약일자: ${esc(c.signedDate || '-')} · 사업자: ${esc(c.businessNumber || '-')}</div>
                  ${c.companyPhone ? `<div>대표번호: ${renderPhoneHtml(c.companyPhone)}</div>` : ''}
                  ${c.contactPhone ? `<div>담당자 연락처: ${renderPhoneHtml(c.contactPhone)}</div>` : ''}
                  ${c.contactEmail ? `<div>이메일: ${renderEmailHtml(c.contactEmail)}</div>` : ''}
                  ${c.address ? `<div>주소: ${esc(c.address)}</div>` : ''}
                  <div>집행기간: ${esc(c.startDate)} ~ ${esc(c.endDate)}${c.contractPeriod ? ` (${esc(c.contractPeriod)})` : ''}</div>
                  ${c.monthlyAmount ? `<div>월광고비 (VAT포함): <strong>${won(c.monthlyAmount)}</strong></div>` : ''}
                  ${c.productionCost ? `<div>제작비 (VAT포함): <strong>${won(c.productionCost)}</strong></div>` : ''}
                  <div>결제조건: ${esc(c.paymentTerms || '-')}</div>
                  ${c.notes ? `<div>기타: ${esc(c.notes)}</div>` : ''}
                  ${mediaList.length ? `
                    <div style="margin-top:6px;display:flex;flex-wrap:wrap;gap:6px;">
                      ${mediaList.map((m) => `
                        <a href="${esc(m.url || '#')}" target="_blank" rel="noopener" class="tag" style="text-decoration:none;color:var(--primary);border-color:rgba(49,70,232,0.25);background:rgba(49,70,232,0.06);">
                          ${m.type === 'video' ? '🎬' : '🖼️'} ${esc(m.name || '미디어')}
                        </a>
                      `).join('')}
                    </div>
                  ` : ''}
                </div>
                <div class="entity-actions">
                  ${c.imageUrl ? (String(c.imageUrl).includes('drive.google.com')
                    ? `<a class="btn btn-sm btn-soft" href="${esc(c.imageUrl)}" target="_blank" rel="noopener">드라이브 원본</a>`
                    : `<button class="btn btn-sm btn-soft" data-action="view-contract-img" data-url="${esc(c.imageUrl)}" data-title="${esc(c.clientCompany + ' 계약서')}">원본 이미지</button>`) : ''}
                  <button class="btn btn-sm" data-action="edit-contract" data-id="${esc(c.id)}">수정</button>
                  <button class="btn btn-sm" data-action="split-payment-for-contract" data-id="${esc(c.id)}">수금 분할</button>
                  <button class="btn btn-sm btn-danger" data-action="delete-contract" data-id="${esc(c.id)}">삭제</button>
                </div>
              </div>
            `;
            }).join('')}
          </div>
        `}
      </div>
    `;
  }

  // ---------- ⑤ Campaigns & Alerts View ----------
  function renderCampaigns() {
    const db = state.db;
    const defaultDays = Number(db.settings?.defaultAlertDays ?? 7);
    const list = (db.campaigns || []).filter((c) => {
      const d = daysUntil(c.endDate);
      const thresh = Number(c.alertDaysBefore ?? defaultDays);
      if (state.campaignFilter === 'ending' && !(c.status === 'active' && d !== null && d <= thresh)) return false;
      if (state.campaignFilter === 'active' && c.status !== 'active') return false;
      if (state.campaignFilter === 'ended' && c.status !== 'ended' && c.status !== 'renewed') return false;
      return matchSearch(c.clientCompany, c.name, c.owner, (c.channels || []).join(' '));
    }).sort((a, b) => (a.endDate || '').localeCompare(b.endDate || ''));

    return `
      <div class="toolbar">
        <div class="chip-group">
          ${[['all', '전체'], ['ending', '종료 임박'], ['active', '집행 중'], ['ended', '종료/재계약']].map(([k, l]) => `
            <button class="chip ${state.campaignFilter === k ? 'active' : ''}" data-cmp-filter="${k}">${l}</button>
          `).join('')}
        </div>
        <div class="toolbar-actions">
          <button class="btn" data-action="test-browser-alert">🔔 알림 테스트</button>
          <button class="btn btn-primary" data-action="new-campaign">+ 캠페인 등록</button>
        </div>
      </div>

      ${list.length === 0 ? `<div class="card"><div class="empty-state">조건에 해당하는 캠페인이 없습니다.</div></div>` : `
        <div class="entity-grid">
          ${list.map((c) => {
            const d = daysUntil(c.endDate);
            const thresh = Number(c.alertDaysBefore ?? defaultDays);
            const totalSpan = Math.max(1, (new Date(c.endDate + 'T00:00:00') - new Date(c.startDate + 'T00:00:00')) / 86400000);
            const elapsed = Math.max(0, (new Date(todayStr() + 'T00:00:00') - new Date(c.startDate + 'T00:00:00')) / 86400000);
            const pct = Math.min(100, Math.max(0, Math.round((elapsed / totalSpan) * 100)));
            const isAlert = c.status === 'active' && d !== null && d <= thresh;
            const isUrgent = c.status === 'active' && d !== null && d <= 2;

            let badge = `<span class="badge badge-neutral">종료됨</span>`;
            if (c.status === 'active') {
              badge = isUrgent ? `<span class="badge badge-rose">종료 ${dDayLabel(d)}</span>` : isAlert ? `<span class="badge badge-amber">종료 임박 ${dDayLabel(d)}</span>` : `<span class="badge badge-emerald">집행 중 ${dDayLabel(d)}</span>`;
            } else if (c.status === 'renewed') {
              badge = `<span class="badge badge-primary">재계약 완료</span>`;
            } else if (c.status === 'paused') {
              badge = `<span class="badge badge-neutral">일시중지</span>`;
            }

            return `
              <div class="entity-card" style="${isUrgent ? 'border-color:#f2a6b0;' : isAlert ? 'border-color:#f2cf88;' : ''}">
                <div class="entity-card-top">
                  <div>
                    <h3 class="entity-title">${esc(c.clientCompany)}</h3>
                    <div class="entity-sub">${esc(c.name)}</div>
                  </div>
                  ${badge}
                </div>
                <div class="tag-row">
                  ${(c.channels || []).map((ch) => `<span class="tag">${esc(ch)}</span>`).join('')}
                </div>
                <div class="progress-wrap">
                  <div class="progress-track">
                    <div class="progress-fill ${isUrgent ? 'rose' : isAlert ? 'amber' : c.status === 'ended' ? 'emerald' : ''}" style="width:${pct}%"></div>
                  </div>
                  <div class="progress-meta"><span>${esc(c.startDate)} ~ ${esc(c.endDate)}</span><span>${pct}%</span></div>
                </div>
                <div class="entity-meta">
                  <div>예산: <strong>${won(c.budget)}</strong> · 담당: ${esc(c.owner || '-')}</div>
                  <div>종료 알림 설정: 종료 <strong>${thresh}일 전</strong> 알림</div>
                  ${c.notes ? `<div>메모: ${esc(c.notes)}</div>` : ''}
                </div>
                <div class="entity-actions">
                  <button class="btn btn-sm btn-primary" data-action="extend-campaign" data-id="${esc(c.id)}">기간 연장</button>
                  <button class="btn btn-sm" data-action="edit-campaign" data-id="${esc(c.id)}">수정</button>
                  <button class="btn btn-sm btn-danger" data-action="delete-campaign" data-id="${esc(c.id)}">삭제</button>
                </div>
              </div>
            `;
          }).join('')}
        </div>
      `}
    `;
  }

  // ---------- ⑥ Payments View ----------
  function shiftYearMonth(ym, delta) {
    const [y, m] = ym.split('-').map(Number);
    const d = new Date(y, m - 1 + delta, 1);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
  }

  function formatYearMonthKo(ym) {
    const [y, m] = ym.split('-').map(Number);
    return `${y}년 ${m}월`;
  }

  function renderPaymentCalendar(ym, monthItems) {
    const [y, m] = ym.split('-').map(Number);
    const firstDow = new Date(y, m - 1, 1).getDay();
    const daysInMonth = new Date(y, m, 0).getDate();
    const today = todayStr();

    const byDate = {};
    for (const p of monthItems) {
      if (!p.dueDate) continue;
      if (!byDate[p.dueDate]) byDate[p.dueDate] = [];
      byDate[p.dueDate].push(p);
    }

    const cells = [];
    for (let i = 0; i < firstDow; i++) {
      cells.push(`<div class="cal-cell empty"></div>`);
    }
    for (let day = 1; day <= daysInMonth; day++) {
      const iso = `${ym}-${String(day).padStart(2, '0')}`;
      const dow = (firstDow + day - 1) % 7;
      const items = byDate[iso] || [];
      const hasOverdue = items.some((p) => p.status !== 'paid' && daysUntil(p.dueDate) < 0);
      const hasPending = items.some((p) => p.status !== 'paid' && daysUntil(p.dueDate) >= 0);
      const hasPaid = items.some((p) => p.status === 'paid');
      const totalDayAmt = items.reduce((s, p) => s + Number(p.amount || 0), 0);
      const cls = [
        'cal-cell',
        dow === 0 ? 'sun' : dow === 6 ? 'sat' : '',
        iso === today ? 'today' : '',
        state.paymentDate === iso ? 'selected' : ''
      ].filter(Boolean).join(' ');
      cells.push(`
        <button type="button" class="${cls}" data-cal-date="${iso}" title="${iso}${items.length ? ' · ' + items.length + '건 / ' + won(totalDayAmt) : ''}">
          <span class="cal-day-num">${day}</span>
          ${items.length ? `
            <div class="cal-dots">
              ${hasOverdue ? '<span class="cal-dot rose"></span>' : ''}
              ${hasPending ? '<span class="cal-dot amber"></span>' : ''}
              ${hasPaid ? '<span class="cal-dot emerald"></span>' : ''}
              <span class="cal-amt">${wonShort(totalDayAmt)}</span>
            </div>
          ` : ''}
        </button>
      `);
    }

    return `
      <div class="card cal-card">
        <div class="cal-header">
          <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
            <strong style="font-size:14px;">📅 ${formatYearMonthKo(ym)} 수금 달력</strong>
            ${state.paymentDate ? `<span class="badge badge-primary">${esc(state.paymentDate)} 선택됨</span><button class="btn btn-sm" data-action="clear-pay-date">날짜 해제 (월 전체)</button>` : `<span style="font-size:12px;color:var(--text-muted);">날짜를 클릭해 해당 일 예정 내역을 보세요</span>`}
          </div>
          <div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap;">
            <div class="cal-legend">
              <span><i class="cal-dot rose"></i>연체</span>
              <span><i class="cal-dot amber"></i>예정</span>
              <span><i class="cal-dot emerald"></i>완료</span>
            </div>
            <input type="date" class="input" id="payQuickDate" value="${esc(state.paymentDate || '')}" style="width:auto;height:32px;padding:0 8px;font-size:12px;" title="날짜 직접 선택" />
          </div>
        </div>
        <div class="cal-grid">
          <div class="cal-dow sun">일</div><div class="cal-dow">월</div><div class="cal-dow">화</div>
          <div class="cal-dow">수</div><div class="cal-dow">목</div><div class="cal-dow">금</div><div class="cal-dow sat">토</div>
          ${cells.join('')}
        </div>
      </div>
    `;
  }

  function renderPayments() {
    const db = state.db;
    const all = db.payments || [];
    if (!state.paymentMonth) state.paymentMonth = todayStr().slice(0, 7);

    const monthItems = state.paymentViewAll
      ? all
      : all.filter((p) => (p.dueDate || '').startsWith(state.paymentMonth));

    const scopeItems = (!state.paymentViewAll && state.paymentDate)
      ? monthItems.filter((p) => p.dueDate === state.paymentDate)
      : monthItems;

    const totalAmt = scopeItems.reduce((s, p) => s + Number(p.amount || 0), 0);
    const paidAmt = scopeItems.filter((p) => p.status === 'paid').reduce((s, p) => s + Number(p.amount || 0), 0);
    const pendingList = scopeItems.filter((p) => p.status !== 'paid');
    const pendingAmt = pendingList.reduce((s, p) => s + Number(p.amount || 0), 0);
    const overdueList = pendingList.filter((p) => daysUntil(p.dueDate) < 0);
    const overdueAmt = overdueList.reduce((s, p) => s + Number(p.amount || 0), 0);
    const scopeLabel = state.paymentViewAll ? '전체 기간' : (state.paymentDate ? state.paymentDate : formatYearMonthKo(state.paymentMonth));

    const list = scopeItems.filter((p) => {
      const d = daysUntil(p.dueDate);
      if (state.paymentFilter === 'overdue' && !(p.status !== 'paid' && d < 0)) return false;
      if (state.paymentFilter === 'soon' && !(p.status !== 'paid' && d >= 0 && d <= 7)) return false;
      if (state.paymentFilter === 'pending' && p.status === 'paid') return false;
      if (state.paymentFilter === 'paid' && p.status !== 'paid') return false;
      return matchSearch(p.clientCompany, p.contractTitle, p.label, p.method, p.notes);
    }).sort((a, b) => {
      if (a.status !== b.status) return a.status === 'paid' ? 1 : -1;
      return (a.dueDate || '').localeCompare(b.dueDate || '');
    });

    return `
      <div class="month-nav-bar">
        <div class="month-switcher">
          <button class="btn btn-sm" data-action="pay-prev-month" title="이전 달">◀</button>
          <input type="month" class="month-label-input" id="payMonthInput" value="${esc(state.paymentMonth)}" />
          <button class="btn btn-sm" data-action="pay-next-month" title="다음 달">▶</button>
          <button class="btn btn-sm btn-soft" data-action="pay-this-month">이번 달</button>
        </div>
        <div style="display:flex;gap:6px;flex-wrap:wrap;">
          <button class="btn btn-sm ${!state.paymentViewAll ? 'btn-primary' : ''}" data-action="pay-mode-month">월별 보기</button>
          <button class="btn btn-sm ${state.paymentViewAll ? 'btn-primary' : ''}" data-action="pay-mode-all">전체 기간 (${all.length})</button>
          ${!state.paymentViewAll ? `<button class="btn btn-sm" data-action="toggle-pay-cal">${state.showPaymentCalendar ? '달력 접기' : '달력 펼치기'}</button>` : ''}
        </div>
      </div>

      ${(!state.paymentViewAll && state.showPaymentCalendar) ? renderPaymentCalendar(state.paymentMonth, monthItems) : ''}

      <section class="kpi-grid">
        <div class="kpi-card">
          <div class="kpi-label">${esc(scopeLabel)} 수금 합계</div>
          <div class="kpi-value">${wonShort(totalAmt)}원</div>
          <div class="kpi-foot">총 ${scopeItems.length}회차</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-label">수금 완료</div>
          <div class="kpi-value" style="color:var(--emerald)">${wonShort(paidAmt)}원</div>
          <div class="kpi-foot">수금률 ${totalAmt ? Math.round((paidAmt / totalAmt) * 100) : 0}%</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-label">입금 예정 (미수금)</div>
          <div class="kpi-value">${wonShort(pendingAmt)}원</div>
          <div class="kpi-foot">${pendingList.length}회차 대기</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-label">연체 미수금</div>
          <div class="kpi-value" style="color:${overdueAmt ? 'var(--rose)' : 'inherit'}">${wonShort(overdueAmt)}원</div>
          <div class="kpi-foot">${overdueList.length}건 확인 필요</div>
        </div>
      </section>

      <div class="toolbar">
        <div class="chip-group">
          ${[['all', '전체'], ['overdue', '연체'], ['soon', '7일 이내'], ['pending', '미수금 전체'], ['paid', '수금 완료']].map(([k, l]) => `
            <button class="chip ${state.paymentFilter === k ? 'active' : ''}" data-pay-filter="${k}">${l}</button>
          `).join('')}
        </div>
        <div class="toolbar-actions">
          <button class="btn" data-action="export-payments-csv">📥 CSV 내보내기</button>
          <button class="btn btn-primary" data-action="new-payment">+ 수금 일정 등록</button>
        </div>
      </div>

      ${list.length === 0 ? `<div class="card"><div class="empty-state"><strong>${esc(scopeLabel)}에 해당하는 수금 일정이 없습니다.</strong>다른 달/날짜를 선택하거나 우측 상단 버튼으로 등록해 보세요.</div></div>` : `
        <div class="card" style="padding:8px 16px;">
          <div class="table-wrap">
            <table class="data-table">
              <thead>
                <tr>
                  <th>광고주 / 계약</th>
                  <th>회차 · 수금방식</th>
                  <th>결제/예정일</th>
                  <th class="num">금액</th>
                  <th>세금계산서</th>
                  <th>상태</th>
                  <th class="num">처리</th>
                </tr>
              </thead>
              <tbody>
                ${list.map((p) => {
                  const d = daysUntil(p.dueDate);
                  let statusBadge = `<span class="badge badge-emerald">완료 (${esc(p.paidDate || '')})</span>`;
                  if (p.status !== 'paid') {
                    statusBadge = d < 0 ? `<span class="badge badge-rose">연체 ${Math.abs(d)}일</span>` : d <= 3 ? `<span class="badge badge-amber">임박 ${dDayLabel(d)}</span>` : `<span class="badge badge-neutral">예정 ${dDayLabel(d)}</span>`;
                  }
                  const mLabel = p.method || '세금계산서';
                  return `
                    <tr>
                      <td>
                        <div style="font-weight:700">${esc(p.clientCompany)}</div>
                        <div style="font-size:12px;color:var(--text-muted)">${esc(p.contractTitle || '')}</div>
                      </td>
                      <td>
                        <div>${esc(p.label)}</div>
                        <div style="font-size:11.5px;color:var(--text-muted);">${esc(mLabel)}</div>
                      </td>
                      <td>${esc(p.dueDate)}</td>
                      <td class="num"><strong>${won(p.amount)}</strong></td>
                      <td>
                        <button class="btn btn-sm ${p.taxInvoiceIssued ? 'btn-soft' : ''}" data-action="toggle-tax" data-id="${esc(p.id)}">
                          ${p.taxInvoiceIssued ? '발행완료' : '미발행'}
                        </button>
                      </td>
                      <td>${statusBadge}</td>
                      <td class="num">
                        <div style="display:inline-flex;gap:5px;">
                          ${p.status !== 'paid'
                            ? `<button class="btn btn-sm btn-emerald" data-action="mark-paid" data-id="${esc(p.id)}">입금확인</button>`
                            : `<button class="btn btn-sm" data-action="unmark-paid" data-id="${esc(p.id)}">미수전환</button>`}
                          <button class="btn btn-sm" data-action="edit-payment" data-id="${esc(p.id)}">수정</button>
                          <button class="btn btn-sm btn-danger" data-action="delete-payment" data-id="${esc(p.id)}">삭제</button>
                        </div>
                      </td>
                    </tr>
                  `;
                }).join('')}
              </tbody>
            </table>
          </div>
        </div>
      `}
    `;
  }

  // ---------- ⑥-B Admin Member Approval & Permissions View ----------
  function renderAdmin() {
    if (!isAdminUser()) {
      return `<div class="card"><div class="empty-state">관리자 권한이 필요합니다.</div></div>`;
    }
    const all = state.adminUsers || [];
    const pendingCnt = all.filter((u) => u.status === 'pending').length;
    const approvedCnt = all.filter((u) => u.status === 'approved').length;
    const adminCnt = all.filter((u) => u.role === 'admin' && u.status === 'approved').length;
    const blockedCnt = all.filter((u) => u.status === 'rejected' || u.status === 'suspended').length;
    const list = all.filter((u) => {
      if (state.adminFilter === 'pending') return u.status === 'pending';
      if (state.adminFilter === 'approved') return u.status === 'approved';
      if (state.adminFilter === 'admin') return u.role === 'admin' && u.status === 'approved';
      if (state.adminFilter === 'blocked') return u.status === 'rejected' || u.status === 'suspended';
      return true;
    });

    const statusBadge = (st) => {
      if (st === 'approved') return '<span class="badge badge-emerald">승인됨</span>';
      if (st === 'pending') return '<span class="badge badge-amber">승인 대기</span>';
      if (st === 'rejected') return '<span class="badge badge-rose">거절됨</span>';
      if (st === 'suspended') return '<span class="badge badge-rose">정지됨</span>';
      return `<span class="badge badge-neutral">${esc(st)}</span>`;
    };

    return `
      <div class="card" style="margin-bottom:16px;background:var(--primary-soft);border-color:rgba(49,70,232,0.2);">
        <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;">
          <div style="font-size:13px;line-height:1.55;">
            <strong>🔒 계정별 독립 DB 보안 적용됨:</strong> 모든 회원 데이터(광고주·미팅·견적·계약·캠페인·수금·제안서)는 <strong>각 계정 본인만</strong> 열람·수정할 수 있으며, 미승인/정지 계정은 DB 접근이 완전히 차단됩니다.
          </div>
          <button class="btn btn-sm btn-primary" data-action="admin-refresh">🔄 목록 새로고침</button>
        </div>
      </div>

      <section class="kpi-grid" style="grid-template-columns:repeat(4, minmax(0, 1fr));">
        <div class="kpi-card clickable" data-admin-filter="pending">
          <div class="kpi-top"><span class="kpi-label">승인 대기</span><span class="kpi-icon" style="background:var(--amber-soft);color:var(--amber)">⏳</span></div>
          <div class="kpi-value" style="color:${pendingCnt ? 'var(--amber)' : 'inherit'}">${pendingCnt}명</div>
        </div>
        <div class="kpi-card clickable" data-admin-filter="approved">
          <div class="kpi-top"><span class="kpi-label">승인 완료</span><span class="kpi-icon" style="background:var(--emerald-soft);color:var(--emerald)">✅</span></div>
          <div class="kpi-value">${approvedCnt}명</div>
        </div>
        <div class="kpi-card clickable" data-admin-filter="admin">
          <div class="kpi-top"><span class="kpi-label">관리자</span><span class="kpi-icon" style="background:var(--primary-soft);color:var(--primary)">🛡️</span></div>
          <div class="kpi-value">${adminCnt}명</div>
        </div>
        <div class="kpi-card clickable" data-admin-filter="blocked">
          <div class="kpi-top"><span class="kpi-label">거절 / 정지</span><span class="kpi-icon" style="background:var(--rose-soft);color:var(--rose)">🚫</span></div>
          <div class="kpi-value">${blockedCnt}명</div>
        </div>
      </section>

      <div class="toolbar">
        <div class="chip-group">
          ${[['all', `전체 (${all.length})`], ['pending', `승인 대기 (${pendingCnt})`], ['approved', `승인 완료 (${approvedCnt})`], ['admin', `관리자 (${adminCnt})`], ['blocked', `거절/정지 (${blockedCnt})`]].map(([k, l]) => `
            <button class="chip ${state.adminFilter === k ? 'active' : ''}" data-admin-filter="${k}">${l}</button>
          `).join('')}
        </div>
      </div>

      ${list.length === 0 ? `<div class="card"><div class="empty-state">조건에 해당하는 계정이 없습니다.</div></div>` : `
        <div class="stack" style="gap:12px;">
          ${list.map((u) => {
            const isMe = u.user_id === state.cloudUser?.id;
            const perms = u.permissions || {};
            return `
              <div class="card" data-admin-card="${esc(u.user_id)}">
                <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:12px;flex-wrap:wrap;margin-bottom:10px;">
                  <div>
                    <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
                      <strong style="font-size:15px;">${esc(u.display_name || u.email)}</strong>
                      ${isMe ? '<span class="badge badge-primary">내 계정</span>' : ''}
                      ${u.role === 'admin' ? '<span class="badge badge-purple">관리자</span>' : '<span class="badge badge-neutral">일반 사용자</span>'}
                      ${statusBadge(u.status)}
                    </div>
                    <div style="font-size:12.5px;color:var(--text-secondary);margin-top:3px;">
                      ${esc(u.email)} · 가입일 ${esc(String(u.created_at || '').slice(0, 10))}
                      ${u.approved_at ? ` · 승인일 ${esc(String(u.approved_at).slice(0, 10))}` : ''}
                    </div>
                  </div>
                  <div style="display:flex;gap:6px;flex-wrap:wrap;">
                    ${u.status === 'pending' ? `
                      <button class="btn btn-sm btn-emerald" data-action="admin-set-status" data-uid="${esc(u.user_id)}" data-status="approved">✅ 승인</button>
                      <button class="btn btn-sm btn-danger" data-action="admin-set-status" data-uid="${esc(u.user_id)}" data-status="rejected">❌ 거절</button>
                    ` : ''}
                    ${u.status === 'approved' && !isMe ? `
                      <button class="btn btn-sm btn-danger" data-action="admin-set-status" data-uid="${esc(u.user_id)}" data-status="suspended">⏸️ 정지</button>
                    ` : ''}
                    ${(u.status === 'rejected' || u.status === 'suspended') ? `
                      <button class="btn btn-sm btn-emerald" data-action="admin-set-status" data-uid="${esc(u.user_id)}" data-status="approved">🔄 재승인</button>
                    ` : ''}
                  </div>
                </div>

                <div class="form-grid" style="margin-bottom:10px;">
                  <div class="form-group">
                    <label>역할 (Role)</label>
                    <select class="select" data-af="role" ${isMe ? 'disabled' : ''}>
                      <option value="user" ${u.role !== 'admin' ? 'selected' : ''}>일반 사용자 (user)</option>
                      <option value="admin" ${u.role === 'admin' ? 'selected' : ''}>관리자 (admin)</option>
                    </select>
                  </div>
                  <div class="form-group">
                    <label>소속 / 메모</label>
                    <input class="input" data-af="notes" value="${esc(u.notes || '')}" placeholder="예: 영업 1팀, 파트너사" />
                  </div>
                </div>

                <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;padding:10px 12px;background:var(--surface-alt);border-radius:10px;border:1px solid var(--border);">
                  <div style="display:flex;gap:12px;flex-wrap:wrap;align-items:center;font-size:12.5px;">
                    <strong style="color:var(--text-secondary);">허용 메뉴:</strong>
                    ${PERM_ITEMS.map(([k, lbl]) => `
                      <label style="display:inline-flex;align-items:center;gap:5px;cursor:pointer;">
                        <input type="checkbox" data-perm="${k}" ${perms[k] !== false ? 'checked' : ''} ${u.role === 'admin' ? 'disabled' : ''} />
                        <span>${lbl}</span>
                      </label>
                    `).join('')}
                  </div>
                  <button class="btn btn-sm btn-primary" data-action="admin-save-user" data-uid="${esc(u.user_id)}">권한 저장</button>
                </div>
              </div>
            `;
          }).join('')}
        </div>
      `}
    `;
  }

  // ---------- ⑦ Settings & Mobile Connect View ----------
  function getBrowserGeminiKey() {
    return (localStorage.getItem('luminos_gemini_key') || '').trim();
  }

  async function runGeminiContractOcrDirect(dataUrl, apiKey) {
    const m = String(dataUrl || '').match(/^data:([^;]+);base64,(.+)$/);
    if (!m) throw new Error('이미지 형식을 읽지 못했습니다.');
    const mimeType = m[1] || 'image/jpeg';
    const b64 = m[2];
    const prompt = [
      '당신은 한국 광고 대행사의 계약서 정보 추출 전문가입니다.',
      '첨부된 계약서 이미지에서 내용을 정확히 읽어 반드시 순수 JSON 객체만 반환하세요 (코드블록 금지).',
      '없는 정보는 빈 문자열("") 또는 0으로 채우세요. 날짜는 YYYY-MM-DD 형식, 금액은 쉼표 없는 정수(원)로 변환하세요.',
      '{"signedDate":"","clientCompany":"","businessNumber":"","companyPhone":"","address":"","title":"","contactName":"","contactPhone":"","contactEmail":"","mediaChannels":[],"startDate":"","endDate":"","contractPeriod":"","monthlyAmount":0,"productionCost":0,"totalAmount":0,"paymentTerms":"","notes":"","paymentSchedule":[{"label":"","dueDate":"","amount":0}]}'
    ].join('\n');

    const res = await fetch('https://generativelanguage.googleapis.com/v1beta/interactions', {
      method: 'POST',
      headers: {
        'x-goog-api-key': apiKey,
        'Content-Type': 'application/json',
        'Api-Revision': '2026-05-20'
      },
      body: JSON.stringify({
        model: 'gemini-3.5-flash-lite',
        input: [
          { type: 'text', text: prompt },
          { type: 'image', data: b64, mime_type: mimeType }
        ]
      })
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err?.error?.message || `Gemini API 오류 (${res.status})`);
    }
    const json = await res.json();
    const rawText = String(
      json.output_text ||
      (Array.isArray(json.outputs) ? json.outputs.map((o) => o?.text || '').join('') : '') ||
      (json.candidates?.[0]?.content?.parts?.[0]?.text || '')
    ).trim();
    const cleaned = rawText.replace(/^```(?:json)?\s*/i, '').replace(/```\s*$/i, '').trim();
    return JSON.parse(cleaned);
  }

  function renderSettings() {
    const s = state.db.settings || {};
    const info = state.serverInfo || {};
    const mobileUrl = info.mobileUrl || window.location.origin;
    const hasKey = Boolean(getBrowserGeminiKey() || state.db.hasGeminiKey || info.hasGeminiKey);

    return `
      <div class="grid-2">
        <div class="card stack">
          <div>
            <h3 class="card-title">📱 안드로이드 스마트폰 연결</h3>
            <div class="card-sub">PC와 같은 Wi-Fi에 연결된 스마트폰 브라우저에서 아래 주소로 접속하면 실시간으로 같은 데이터를 공유합니다.</div>
          </div>
          <div class="connect-url-box">
            <div>
              <div style="font-size:11.5px;color:var(--text-secondary);font-weight:700;">스마트폰 접속 주소</div>
              <div class="connect-url" id="mobileUrlText">${esc(mobileUrl)}</div>
            </div>
            <button class="btn btn-primary btn-sm" data-action="copy-mobile-url">주소 복사</button>
          </div>
          <div style="font-size:12.5px;color:var(--text-secondary);line-height:1.65;">
            <strong>안드로이드 앱처럼 설치하기 (PWA)</strong><br/>
            1. 크롬(Chrome) 브라우저로 위 주소에 접속<br/>
            2. 우측 상단 <strong>⋮</strong> 메뉴 → <strong>홈 화면에 추가</strong> 또는 <strong>앱 설치</strong><br/>
            3. 접속이 안 되면 PC Windows 방화벽 팝업에서 <strong>개인 네트워크 액세스 허용</strong>을 체크해 주세요.
          </div>
          <div style="display:flex;gap:8px;flex-wrap:wrap;">
            <button class="btn btn-sm" data-action="test-browser-alert">🔔 브라우저 알림 권한/테스트</button>
          </div>
        </div>

        <div class="card stack">
          <div>
            <h3 class="card-title">⏰ 매일 오전 8시 미팅 푸시 알림</h3>
            <div class="card-sub">
              상태: ${isMorningAlarmEnabled()
                ? '<strong style="color:var(--emerald)">켜짐 (방문 있는 날만 08:00 발송)</strong>'
                : '<strong style="color:var(--amber)">꺼짐</strong>'}
              · 오늘 미팅: <strong>${(state.db.meetings || []).filter((m) => extractDatePart(m.date) === todayStr()).length}건</strong>
              ${(state.db.meetings || []).filter((m) => extractDatePart(m.date) === todayStr()).length === 0 ? '(오늘은 푸시 발송 안 함)' : '(08:00 발송 대상)'}
            </div>
          </div>
          <div style="font-size:12.5px;color:var(--text-secondary);line-height:1.6;">
            • 미팅이 있는 날만 <strong>매일 오전 8시(한국시간)</strong>에 일정 요약을 푸시 알림으로 보내드립니다.<br/>
            • 미팅이 없는 날은 알림을 보내지 않습니다.<br/>
            • <strong>안드로이드 APK(v1.0.2)</strong>에서는 앱을 완전히 종료하거나 휴대폰을 재부팅해도 오전 8시에 정각 알림이 울립니다.
          </div>
          <div style="display:flex;gap:8px;flex-wrap:wrap;">
            <button class="btn btn-sm ${isMorningAlarmEnabled() ? 'btn-danger' : 'btn-primary'}" data-action="toggle-morning-alarm">
              ${isMorningAlarmEnabled() ? '오전 8시 알림 끄기' : '오전 8시 알림 켜기'}
            </button>
            <button class="btn btn-sm btn-soft" data-action="test-morning-alarm">🔔 8시 알림 테스트</button>
            <a class="btn btn-sm" href="https://github.com/cheol7272/adflow-crm/releases/download/v1.0.4/LuminoMedia.apk" target="_blank" rel="noopener">📱 APK v1.0.4 받기</a>
          </div>
        </div>

        <form id="settingsForm" class="card stack">
          <div>
            <h3 class="card-title">🏢 대행사(공급자) 정보 및 기본 설정</h3>
            <div class="card-sub">견적서 공급자 칸 및 광고 종료 알림 기본값으로 자동 반영됩니다.</div>
          </div>
          <div class="form-grid">
            <div class="form-group">
              <label>상호명</label>
              <input class="input" name="agencyName" value="${esc(s.agencyName || '')}" />
            </div>
            <div class="form-group">
              <label>사업자등록번호</label>
              <input class="input" name="businessNumber" value="${esc(s.businessNumber || '')}" />
            </div>
            <div class="form-group">
              <label>업태</label>
              <input class="input" name="businessType" value="${esc(s.businessType || '서비스업')}" />
            </div>
            <div class="form-group">
              <label>업종</label>
              <input class="input" name="businessItem" value="${esc(s.businessItem || '광고대행')}" />
            </div>
            <div class="form-group">
              <label>대표자명</label>
              <input class="input" name="ceoName" value="${esc(s.ceoName || '')}" />
            </div>
            <div class="form-group">
              <label>견적 담당자 표기</label>
              <input class="input" name="managerName" value="${esc(s.managerName || '')}" placeholder="예: 강철 부장 (010-3170-0072)" />
            </div>
            <div class="form-group">
              <label>TEL 전화번호</label>
              <input class="input" name="phone" value="${esc(s.phone || '')}" />
            </div>
            <div class="form-group">
              <label>FAX 팩스번호</label>
              <input class="input" name="fax" value="${esc(s.fax || '')}" />
            </div>
            <div class="form-group full">
              <label>본점 소재지 (주소)</label>
              <input class="input" name="address" value="${esc(s.address || '')}" />
            </div>
            <div class="form-group">
              <label>발신 이메일</label>
              <input class="input" name="email" value="${esc(s.email || state.cloudUser?.email || '')}" placeholder="본인 이메일 입력" />
            </div>
            <div class="form-group">
              <label>입금 계좌 안내</label>
              <input class="input" name="bankAccount" value="${esc(s.bankAccount || '')}" />
            </div>
            <div class="form-group">
              <label>기본 광고 종료 알림 (일 전)</label>
              <input type="number" class="input" name="defaultAlertDays" value="${esc(s.defaultAlertDays ?? 7)}" min="1" max="60" />
            </div>
          </div>
          <div style="display:flex;justify-content:space-between;gap:8px;flex-wrap:wrap;">
            <button type="button" class="btn btn-sm btn-soft" data-action="open-quote-template">🎨 내 견적서 양식 설정</button>
            <button type="submit" class="btn btn-primary">설정 저장</button>
          </div>
        </form>

        <div class="card stack">
          <div>
            <h3 class="card-title">🤖 계약서 AI OCR 연동 (Gemini Vision)</h3>
            <div class="card-sub">
              상태: ${hasKey ? '<strong style="color:var(--emerald)">API 키 연결됨 (gemini-3.5-flash-lite)</strong>' : '<strong style="color:var(--amber)">미설정 (브라우저 OCR / 수동 입력 가능)</strong>'}
            </div>
          </div>
          <div class="form-group">
            <label>Gemini API Key ${isLocalOrigin() ? '(로컬 서버 또는 브라우저 저장)' : '(현재 기기 브라우저에 안전 저장)'}</label>
            <input type="password" class="input" id="geminiKeyInput" placeholder="${hasKey ? '•••••••• (새 키 입력 시 덮어씁니다)' : 'AQ. 또는 AIza... 형식의 API 키'}" />
          </div>
          <div style="display:flex;gap:8px;flex-wrap:wrap;">
            <button class="btn btn-primary btn-sm" data-action="save-gemini-key">API 키 저장</button>
            ${hasKey ? `<button class="btn btn-danger btn-sm" data-action="clear-gemini-key">키 삭제</button>` : ''}
            <a class="btn btn-sm" href="https://aistudio.google.com/apikey" target="_blank" rel="noopener">무료 키 발급받기 ↗</a>
          </div>
          <div style="font-size:11.5px;color:var(--text-muted);line-height:1.6;">
            1. <strong>무료 키 발급받기</strong> → Google AI Studio 로그인 → <strong>Create API key</strong><br/>
            2. 복사한 <code>AIza...</code> 키를 위 칸에 붙여넣고 <strong>API 키 저장</strong> 클릭<br/>
            3. 이제 <strong>계약서 · OCR</strong> 탭에서 사진을 올리면 업체명·사업자번호·기간·금액·수금일정을 자동 추출합니다.
          </div>
        </div>

        ${isAdminUser() ? `
        <div class="card stack" style="border-color:rgba(49,70,232,0.3);background:linear-gradient(180deg, rgba(49,70,232,0.04) 0%, #fff 100%);">
          <div>
            <h3 class="card-title">🛡️ 관리자 · 회원 관리</h3>
            <div class="card-sub">
              전체 회원 <strong>${(state.adminUsers || []).length}명</strong> · 승인 대기 <strong style="color:var(--amber)">${(state.adminUsers || []).filter((u) => u.status === 'pending').length}명</strong> · 승인 완료 <strong style="color:var(--emerald)">${(state.adminUsers || []).filter((u) => u.status === 'approved').length}명</strong>
            </div>
          </div>
          <div style="font-size:12.5px;color:var(--text-secondary);line-height:1.6;">
            신규 회원가입 계정의 <strong>승인/거절/정지</strong>, <strong>역할(관리자/일반)</strong>, <strong>메뉴별 접근 권한</strong>을 관리할 수 있습니다. (모든 DB는 계정별로 완전 분리됨)
          </div>
          <div style="display:flex;gap:8px;flex-wrap:wrap;">
            <button class="btn btn-primary btn-sm" data-goto="admin">🛡️ 회원 관리 · 승인 페이지 열기</button>
          </div>
        </div>
        ` : ''}

        <div class="card stack">
          <div>
            <h3 class="card-title">☁️ Supabase 클라우드 · 계정</h3>
            <div class="card-sub">
              프로젝트: <strong>adflow-crm</strong> (서울 리전) · 상태: ${state.cloudMode && state.cloudUser
                ? `<strong style="color:var(--emerald)">로그인됨 (${esc(state.cloudUser.email)})</strong>`
                : `<strong style="color:var(--amber)">로컬 모드 (로그인 시 온라인 동기화)</strong>`}
            </div>
          </div>
          <div style="font-size:12.5px;color:var(--text-secondary);line-height:1.6;">
            이메일로 회원가입/로그인하면 외부 LTE/5G 스마트폰과 PC 어디서나 안전하게 내 데이터와 계약서 원본(비공개 Storage)을 공유할 수 있습니다.
          </div>
          <div style="display:flex;gap:8px;flex-wrap:wrap;">
            ${state.cloudMode && state.cloudUser ? `
              <button class="btn btn-sm btn-soft" data-action="cloud-refresh">🔄 클라우드 새로고침</button>
              <button class="btn btn-sm btn-danger" data-action="cloud-signout">로그아웃</button>
            ` : `
              <button class="btn btn-sm btn-primary" data-action="open-cloud-auth">로그인 / 회원가입</button>
            `}
            ${isLocalOrigin() && state.cloudMode && state.cloudUser ? `
              <button class="btn btn-sm btn-emerald" data-action="migrate-local-to-cloud">⬆️ 로컬 데이터 → Supabase 이관</button>
            ` : ''}
          </div>
        </div>

        <div class="card stack">
          <div>
            <h3 class="card-title">📅 Calendar · 📂 Drive · 📧 Gmail 통합 연동</h3>
            <div class="card-sub">
              캘린더: ${window.LuminosGCal?.isConnected()
                ? '<strong style="color:var(--emerald)">연결됨</strong>'
                : '<strong style="color:var(--amber)">미연결</strong>'}
              · 드라이브: ${window.LuminosGDrive?.isConnected()
                ? '<strong style="color:var(--emerald)">연결됨</strong>'
                : '<strong style="color:var(--amber)">재연결 필요</strong>'}
              · Gmail 발송: ${window.LuminosGmail?.isConnected()
                ? '<strong style="color:var(--emerald)">연결됨</strong>'
                : '<strong style="color:var(--amber)">재연결 필요</strong>'}
            </div>
          </div>
          ${(window.LuminosGCal?.isAndroidWebView?.() && !(window.LuminoAndroid && typeof window.LuminoAndroid.startOAuthInBrowser === 'function')) ? `
            <div style="background:var(--amber-soft);border:1px solid #f4d392;border-radius:10px;padding:10px 12px;font-size:12px;color:#7a4600;line-height:1.55;">
              <strong>⚠️ 안드로이드 구버전 APK 안내:</strong> 앱 안에서 바로 구글 연동을 하려면 <strong>APK v1.0.4</strong>로 업데이트해 주세요! (또는 크롬 브라우저에서 열어 연결 가능)
              <div style="margin-top:8px;display:flex;gap:6px;flex-wrap:wrap;">
                <a class="btn btn-sm btn-primary" href="https://github.com/cheol7272/adflow-crm/releases/download/v1.0.4/LuminoMedia.apk" target="_blank" rel="noopener">📱 APK v1.0.4 받기</a>
                <button type="button" class="btn btn-sm" data-action="copy-app-url">📋 주소 복사</button>
              </div>
            </div>
          ` : ''}
          <div class="form-group">
            <label>Google OAuth 클라이언트 ID (웹 애플리케이션 유형)</label>
            <input class="input" id="gcalClientIdInput" value="${esc(window.LuminosGCal?.getClientId() || '')}" placeholder="1234567890-xxxx.apps.googleusercontent.com" />
          </div>
          <div style="display:flex;gap:8px;flex-wrap:wrap;">
            <button class="btn btn-sm" data-action="save-gcal-client-id">ID 저장</button>
            ${window.LuminosGCal?.isConnected()
              ? `<button class="btn btn-primary btn-sm" data-action="gcal-connect-quick">${(window.LuminosGDrive?.isConnected() && window.LuminosGmail?.isConnected()) ? '다시 연결' : '드라이브·Gmail 권한 추가 연결'}</button>
                 <button class="btn btn-danger btn-sm" data-action="gcal-disconnect">연결 해제</button>`
              : `<button class="btn btn-primary btn-sm" data-action="gcal-connect-quick">구글 캘린더·드라이브·Gmail 연결</button>`}
          </div>
          <div style="font-size:11.5px;color:var(--text-muted);line-height:1.6;">
            <strong>최초 1회 설정 (무료):</strong><br/>
            1. Google Cloud Console → <strong>Google Calendar API</strong>, <a href="https://console.cloud.google.com/apis/library/drive.googleapis.com" target="_blank" rel="noopener"><strong>Google Drive API</strong></a>, <a href="https://console.cloud.google.com/apis/library/gmail.googleapis.com" target="_blank" rel="noopener"><strong>Gmail API</strong></a> 사용 설정<br/>
            2. 위 버튼으로 연결하면 미팅(캘린더)·이미지/영상(드라이브)·견적서 발송(Gmail)이 한 번에 연동됩니다.<br/>
            3. 발신인 주소가 <strong>ktemplar@kakao.com</strong>으로 표시되게 하려면 Gmail <strong>설정 → 계정 및 가져오기 → 다른 주소에서 메일 보내기</strong>에 해당 주소를 1회 추가해 주세요. (회신 주소 Reply-To는 즉시 <strong>ktemplar@kakao.com</strong>으로 자동 적용됩니다.)
          </div>
        </div>

        <div class="card stack">
          <div>
            <h3 class="card-title">📂 Google Drive 백업 & 데이터 관리</h3>
            <div class="card-sub">
              ${state.cloudUser?.email === 'cheol7272@gmail.com'
                ? '내 구글 드라이브 <code>AdFlow_Backups</code> 폴더에 JSON/CSV 및 계약서·제안서 원본을 보관합니다.'
                : '연결한 <strong>본인 Google Drive</strong>에 계약서·영상/포스터·제안서 폴더가 자동 생성되어 저장됩니다.'}
            </div>
          </div>
          <div class="connect-url-box" style="padding:10px 12px;">
            <div style="min-width:0;">
              <div style="font-size:11px;color:var(--text-secondary);font-weight:700;">Google Drive 저장 위치</div>
              <div style="font-size:12.5px;font-weight:700;word-break:break-all;">
                ${state.cloudUser?.email === 'cheol7272@gmail.com' ? 'AdFlow_Backups (연결됨)' : '내 Google Drive (계정별 자동 생성)'}
              </div>
            </div>
            <a class="btn btn-sm btn-primary" href="${esc(state.cloudUser?.email === 'cheol7272@gmail.com' ? (window.AdFlowCloud?.config?.gdriveFolderUrl || 'https://drive.google.com/drive/my-drive') : 'https://drive.google.com/drive/my-drive')}" target="_blank" rel="noopener">
              ${state.cloudUser?.email === 'cheol7272@gmail.com' ? '드라이브 열기' : '내 드라이브 열기'}
            </a>
          </div>
          <div style="display:flex;gap:8px;flex-wrap:wrap;">
            <button class="btn btn-sm" data-action="export-json-backup">JSON 백업 다운로드</button>
            ${!state.cloudMode ? `
              <label class="btn btn-sm" style="cursor:pointer;">
                JSON 백업 복원
                <input type="file" id="importJsonInput" accept="application/json" style="display:none;" />
              </label>
              <button class="btn btn-danger btn-sm" data-action="reset-demo-data">샘플 데이터 초기화</button>
            ` : ''}
          </div>
        </div>

        <div class="card stack" style="grid-column:1 / -1;border-color:rgba(49,70,232,0.22);background:var(--surface-alt);">
          <div style="display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap;">
            <div>
              <h3 class="card-title">📘 초기 세팅 가이드 & 바로가기 링크</h3>
              <div class="card-sub">Google API(캘린더·드라이브·Gmail), AI OCR 키(AQ./AIza...), APK 다운로드 등 모든 세팅 방법과 공식 링크를 한곳에서 보고 따라할 수 있습니다.</div>
            </div>
            <button type="button" class="btn btn-primary" data-action="open-setup-guide">📘 세팅 방법 · 링크 보기</button>
          </div>
        </div>
      </div>
    `;
  }

  function openSetupGuideModal() {
    openModal({
      title: '📘 초기 세팅 가이드 & 바로가기 링크',
      size: 'lg',
      bodyHtml: `
        <div class="stack" style="gap:14px;font-size:13px;line-height:1.65;">
          <div style="padding:12px 14px;border:1px solid var(--border);border-radius:10px;background:var(--surface-alt);">
            <strong>1️⃣ Google API 3종 사용 설정 (무료 · 최초 1회)</strong>
            <div style="color:var(--text-secondary);margin:4px 0 8px;">본인 Google Cloud 프로젝트에서 아래 3개 API를 각각 <strong>[사용]</strong>으로 켜주세요.</div>
            <div style="display:flex;gap:8px;flex-wrap:wrap;">
              <a class="btn btn-sm" href="https://console.cloud.google.com/" target="_blank" rel="noopener">Google Cloud Console ↗</a>
              <a class="btn btn-sm btn-soft" href="https://console.cloud.google.com/apis/library/calendar-json.googleapis.com" target="_blank" rel="noopener">Calendar API ↗</a>
              <a class="btn btn-sm btn-soft" href="https://console.cloud.google.com/apis/library/drive.googleapis.com" target="_blank" rel="noopener">Drive API ↗</a>
              <a class="btn btn-sm btn-soft" href="https://console.cloud.google.com/apis/library/gmail.googleapis.com" target="_blank" rel="noopener">Gmail API ↗</a>
            </div>
          </div>

          <div style="padding:12px 14px;border:1px solid var(--border);border-radius:10px;background:#fff;">
            <strong>2️⃣ OAuth 동의 화면 & 클라이언트 ID 발급</strong>
            <ol style="margin:6px 0 8px;padding-left:18px;color:var(--text-secondary);">
              <li><strong>OAuth 동의 화면</strong>에서 테스트 모드를 사용할 경우 가입자 이메일을 <strong>테스트 사용자</strong>에 추가하거나, 전체 공개 시 <strong>앱 게시(Publish app)</strong> 클릭</li>
              <li><strong>사용자 인증 정보</strong> → <strong>+ 사용자 인증 정보 만들기 → OAuth 클라이언트 ID</strong> → 유형: <strong>웹 애플리케이션</strong></li>
              <li><strong>승인된 JavaScript 원본</strong>에 아래 주소 2개를 추가:
                <div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:6px;align-items:center;">
                  <code>https://cheol7272.github.io</code>
                  <button type="button" class="btn btn-sm" data-copy-text="https://cheol7272.github.io" style="height:24px;padding:0 8px;font-size:11px;">복사</button>
                  <code>http://localhost:8080</code>
                  <button type="button" class="btn btn-sm" data-copy-text="http://localhost:8080" style="height:24px;padding:0 8px;font-size:11px;">복사</button>
                </div>
              </li>
              <li><strong>승인된 리디렉션 URI</strong> (APK v1.0.4 내부 연동용 필수)에 아래 주소를 추가:
                <div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:6px;align-items:center;">
                  <code>https://cheol7272.github.io/adflow-crm/oauth-bridge.html</code>
                  <button type="button" class="btn btn-sm" data-copy-text="https://cheol7272.github.io/adflow-crm/oauth-bridge.html" style="height:24px;padding:0 8px;font-size:11px;">복사</button>
                </div>
              </li>
              <li>발급된 <code>.apps.googleusercontent.com</code> ID를 <strong>설정 → Calendar · Drive · Gmail 통합 연동</strong>에 저장 후 <strong>연결</strong> 클릭</li>
            </ol>
            <div style="display:flex;gap:8px;flex-wrap:wrap;">
              <a class="btn btn-sm btn-soft" href="https://console.cloud.google.com/apis/credentials/consent" target="_blank" rel="noopener">OAuth 동의 화면 ↗</a>
              <a class="btn btn-sm btn-soft" href="https://console.cloud.google.com/apis/credentials" target="_blank" rel="noopener">OAuth 클라이언트 ID 관리 ↗</a>
            </div>
          </div>

          <div style="padding:12px 14px;border:1px solid var(--border);border-radius:10px;background:#fff;">
            <strong>3️⃣ 계약서 AI OCR 연동 (Gemini Vision · 무료 키)</strong>
            <ol style="margin:6px 0 8px;padding-left:18px;color:var(--text-secondary);">
              <li>아래 링크에서 Google AI Studio 로그인 → <strong>Create API key</strong> 클릭</li>
              <li>발급된 키(최신 형식 <code>AQ.</code> 또는 기존 <code>AIza...</code> 모두 지원)를 복사</li>
              <li><strong>설정 → 계약서 AI OCR 연동</strong> 칸에 붙여넣고 <strong>API 키 저장</strong> 클릭 (현재 기기 브라우저에만 안전 저장)</li>
            </ol>
            <a class="btn btn-sm btn-primary" href="https://aistudio.google.com/apikey" target="_blank" rel="noopener">Google AI Studio API 키 발급 ↗</a>
          </div>

          <div style="padding:12px 14px;border:1px solid var(--border);border-radius:10px;background:#fff;">
            <strong>4️⃣ 본인 Google Drive · 발신 이메일 · 견적서 양식</strong>
            <ul style="margin:6px 0 8px;padding-left:18px;color:var(--text-secondary);">
              <li>모든 가입자는 <strong>본인 Google 계정</strong>의 드라이브·캘린더·Gmail을 독립적으로 사용합니다. (다른 사람 데이터/파일과 섞이지 않음)</li>
              <li><strong>설정 → 대행사(공급자) 정보</strong>에서 본인 회사명·연락처·발신 이메일을 저장하세요.</li>
              <li><strong>견적서 → 🎨 내 견적서 양식 설정</strong>에서 제목·색상·컬럼명·기본 비고를 내 계정 전용으로 수정할 수 있습니다.</li>
              <li><strong>견적서 → 📎 제안서 관리</strong>에서 제안서 PDF/PPT를 본인 Google Drive에 추가하면 견적서 발송 시 첨부 선택이 가능합니다.</li>
            </ul>
            <a class="btn btn-sm btn-soft" href="https://drive.google.com/drive/my-drive" target="_blank" rel="noopener">내 Google Drive 열기 ↗</a>
          </div>

          <div style="padding:12px 14px;border:1px solid var(--border);border-radius:10px;background:#fff;">
            <strong>5️⃣ 안드로이드 APK & 매일 오전 8시 미팅 푸시 알림</strong>
            <div style="color:var(--text-secondary);margin:4px 0 8px;">
              앱을 닫아둔 상태에서도 미팅이 있는 날만 오전 8시 정각에 알림을 받으려면 APK v1.0.2를 설치하고 알림 권한을 허용해 주세요.
            </div>
            <div style="display:flex;gap:8px;flex-wrap:wrap;">
              <a class="btn btn-sm btn-emerald" href="https://github.com/cheol7272/adflow-crm/releases/download/v1.0.4/LuminoMedia.apk" target="_blank" rel="noopener">📱 LuminoMedia.apk v1.0.4 다운로드 ↗</a>
              <a class="btn btn-sm" href="https://cheol7272.github.io/adflow-crm/" target="_blank" rel="noopener">🌐 외부 웹 앱 주소 ↗</a>
            </div>
          </div>
        </div>
      `,
      footerHtml: `<button class="btn btn-primary" id="mCloseGuide">확인</button>`,
      onMount: (box) => {
        box.querySelector('#mCloseGuide').onclick = closeModal;
        box.querySelectorAll('[data-copy-text]').forEach((b) => {
          b.onclick = () => copyText(b.dataset.copyText, `복사했습니다: ${b.dataset.copyText}`);
        });
      }
    });
  }

  function openAuthModal() {
    let mode = 'login';
    const renderBody = () => `
      <form id="authForm" class="stack">
        <div class="seg-toggle" style="align-self:flex-start;">
          <button type="button" class="seg-btn ${mode === 'login' ? 'active' : ''}" data-auth-mode="login">로그인</button>
          <button type="button" class="seg-btn ${mode === 'signup' ? 'active' : ''}" data-auth-mode="signup">회원가입</button>
        </div>
        <div class="form-group">
          <label>이메일</label>
          <input type="email" class="input" name="email" required placeholder="name@example.com" />
        </div>
        <div class="form-group">
          <label>비밀번호 (6자 이상)</label>
          <input type="password" class="input" name="password" required minlength="6" placeholder="••••••••" />
        </div>
        <div id="authMsg" style="font-size:12px;color:var(--rose);"></div>
        <button type="submit" class="btn btn-primary btn-block">${mode === 'login' ? '로그인하여 클라우드 동기화' : '새 계정 만들기'}</button>
        ${isLocalOrigin() ? `<div class="help-text" style="text-align:center;">로그인하지 않고도 로컬 모드(PC·같은 Wi-Fi)로 계속 사용할 수 있습니다.</div>` : ''}
      </form>
    `;

    openModal({
      title: '☁️ Supabase 클라우드 계정',
      size: 'sm',
      bodyHtml: renderBody(),
      onMount: (box) => {
        const bind = () => {
          box.querySelectorAll('[data-auth-mode]').forEach((b) => {
            b.onclick = () => {
              mode = b.dataset.authMode;
              box.querySelector('#modalBody').innerHTML = renderBody();
              bind();
            };
          });
          const form = box.querySelector('#authForm');
          const msg = box.querySelector('#authMsg');
          form.onsubmit = async (e) => {
            e.preventDefault();
            msg.style.color = 'var(--text-muted)';
            msg.textContent = mode === 'login' ? '로그인 중…' : '계정 생성 중…';
            const fd = new FormData(form);
            try {
              if (mode === 'login') {
                await window.AdFlowCloud.signIn(fd.get('email').trim(), fd.get('password'));
                closeModal();
                toast('클라우드 로그인 완료!', 'success');
                await loadAll(true);
              } else {
                const res = await window.AdFlowCloud.signUp(fd.get('email').trim(), fd.get('password'));
                if (res.session) {
                  closeModal();
                  toast('회원가입 및 로그인 완료!', 'success');
                  await loadAll(true);
                } else {
                  msg.style.color = 'var(--emerald)';
                  msg.textContent = '인증 메일을 보냈습니다! 이메일의 확인 링크를 누른 뒤 로그인하세요.';
                }
              }
            } catch (err) {
              msg.style.color = 'var(--rose)';
              msg.textContent = err.message || '인증 실패';
            }
          };
        };
        bind();
      }
    });
  }

  // ---------- Modals: Quick Add, Alerts, Mobile Connect ----------
  function openQuickAddModal() {
    openModal({
      title: '새 업무 등록',
      size: 'sm',
      bodyHtml: `
        <div class="quick-grid">
          <button class="quick-tile" data-q="contract">
            <div class="qt-icon">📸</div>
            <div class="qt-title">계약서 OCR 등록</div>
            <div class="qt-desc">이미지 촬영 후 자동 추출</div>
          </button>
          <button class="quick-tile" data-q="meeting">
            <div class="qt-icon">📝</div>
            <div class="qt-title">미팅 등록</div>
            <div class="qt-desc">텍스트 붙여넣기 · 자동 등록</div>
          </button>
          <button class="quick-tile" data-q="quote">
            <div class="qt-icon">📄</div>
            <div class="qt-title">견적서 작성</div>
            <div class="qt-desc">매체비·VAT 자동 계산</div>
          </button>
          <button class="quick-tile" data-q="lead">
            <div class="qt-icon">👤</div>
            <div class="qt-title">예비 광고주 등록</div>
            <div class="qt-desc">신규 영업 리드 추가</div>
          </button>
          <button class="quick-tile" data-q="campaign">
            <div class="qt-icon">📢</div>
            <div class="qt-title">광고 집행 캠페인</div>
            <div class="qt-desc">종료 전 D-N 알림 설정</div>
          </button>
          <button class="quick-tile" data-q="payment">
            <div class="qt-icon">💰</div>
            <div class="qt-title">수금 일정 등록</div>
            <div class="qt-desc">입금 예정일·세금계산서</div>
          </button>
        </div>
      `,
      onMount: (box) => {
        box.querySelectorAll('[data-q]').forEach((btn) => {
          btn.onclick = () => {
            closeModal();
            const q = btn.dataset.q;
            if (q === 'lead') openLeadModal();
            if (q === 'meeting') { state.meetingSubTab = 'input'; navigate('meetings'); }
            if (q === 'quote') openQuoteModal();
            if (q === 'contract') navigate('contracts');
            if (q === 'campaign') openCampaignModal();
            if (q === 'payment') openPaymentModal();
          };
        });
      }
    });
  }

  function openAlertsModal() {
    const alerts = computeAlerts();
    openModal({
      title: `알림 센터 (${alerts.length}건)`,
      bodyHtml: alerts.length === 0
        ? `<div class="empty-state"><strong>모든 알림을 확인했습니다!</strong>종료 임박 캠페인이나 연체 수금이 없습니다.</div>`
        : `<div class="stack">${alerts.map((a) => `
          <div style="border:1px solid ${a.severity === 'urgent' ? '#f3b8c0' : a.severity === 'warn' ? '#f4d392' : 'var(--border)'};background:${a.severity === 'urgent' ? '#fff7f8' : a.severity === 'warn' ? '#fffaf0' : 'var(--surface-alt)'};border-radius:10px;padding:12px 14px;display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;">
            <div style="flex:1;min-width:200px;">
              <div style="font-weight:750;font-size:13.5px;">${esc(a.title)}</div>
              <div style="font-size:12px;color:var(--text-secondary);margin-top:2px;">${esc(a.desc)}</div>
            </div>
            <div style="display:flex;gap:6px;">
              <button class="btn btn-sm btn-primary" data-alert-go="${esc(a.targetView)}">이동</button>
              <button class="btn btn-sm" data-alert-dismiss="${esc(a.key)}">확인</button>
            </div>
          </div>
        `).join('')}</div>`,
      footerHtml: `
        <button class="btn btn-sm" id="btnRestoreAlerts">숨긴 알림 초기화</button>
        <button class="btn btn-sm btn-soft" id="btnEnablePush">브라우저 알림 허용/테스트</button>
        <button class="btn btn-sm" id="btnCloseAlerts">닫기</button>
      `,
      onMount: (box) => {
        box.querySelectorAll('[data-alert-go]').forEach((b) => {
          b.onclick = () => { closeModal(); navigate(b.dataset.alertGo); };
        });
        box.querySelectorAll('[data-alert-dismiss]').forEach((b) => {
          b.onclick = async () => {
            const resp = await api('/api/dismissed-alerts', {
              method: 'POST',
              body: JSON.stringify({ alertKey: b.dataset.alertDismiss })
            });
            state.db.dismissedAlerts = resp.dismissedAlerts;
            updateBadges();
            openAlertsModal();
          };
        });
        box.querySelector('#btnRestoreAlerts').onclick = async () => {
          await api('/api/dismissed-alerts', { method: 'POST', body: JSON.stringify({ clear: true }) });
          state.db.dismissedAlerts = [];
          updateBadges();
          openAlertsModal();
        };
        box.querySelector('#btnEnablePush').onclick = () => triggerBrowserNotificationTest();
        box.querySelector('#btnCloseAlerts').onclick = closeModal;
      }
    });
  }

  function triggerBrowserNotificationTest() {
    if (!canUseNotifications()) {
      toast('현재 환경(모바일 HTTP 등)에서는 브라우저 OS 알림 대신 앱 내 알림 배지·배너가 동작합니다.', 'warn');
      return;
    }
    const fire = () => {
      const cnt = computeAlerts().length;
      new Notification('루미노미디어 알림 테스트', {
        body: cnt > 0 ? `현재 확인이 필요한 알림이 ${cnt}건 있습니다.` : '광고 집행 종료 D-N 알림이 정상 연결되었습니다!',
        icon: './icon-192.png'
      });
      toast('브라우저 알림을 발송했습니다.', 'success');
    };
    if (Notification.permission === 'granted') {
      fire();
    } else {
      Notification.requestPermission().then((perm) => {
        if (perm === 'granted') fire();
        else toast('알림 권한이 거부되었습니다.', 'warn');
      });
    }
  }

  function openMobileConnectModal() {
    const mobileUrl = state.serverInfo?.mobileUrl || window.location.origin;
    openModal({
      title: '스마트폰으로 접속하기',
      size: 'sm',
      bodyHtml: `
        <div class="stack">
          <p style="margin:0;font-size:13px;color:var(--text-secondary);">PC와 <strong>같은 Wi-Fi</strong>에 연결된 안드로이드 스마트폰 브라우저에 아래 주소를 입력해 접속하세요.</p>
          <div class="connect-url-box">
            <div class="connect-url">${esc(mobileUrl)}</div>
            <button class="btn btn-primary btn-sm" id="btnModalCopyUrl">복사</button>
          </div>
          <div style="font-size:12px;color:var(--text-muted);line-height:1.6;">
            · PC와 스마트폰이 동일한 데이터를 실시간 공유합니다.<br/>
            · 크롬 메뉴(⋮) → <strong>홈 화면에 추가</strong>로 앱처럼 실행하세요.<br/>
            · 계약서 사진 촬영 버튼으로 바로 OCR 등록 테스트가 가능합니다.
          </div>
        </div>
      `,
      onMount: (box) => {
        box.querySelector('#btnModalCopyUrl').onclick = () => copyText(mobileUrl, '접속 주소를 복사했습니다.');
      }
    });
  }

  function copyText(text, successMsg = '복사되었습니다.') {
    if (navigator.clipboard && window.isSecureContext) {
      navigator.clipboard.writeText(text).then(() => toast(successMsg, 'success')).catch(() => fallbackCopy(text, successMsg));
    } else {
      fallbackCopy(text, successMsg);
    }
  }

  function fallbackCopy(text, successMsg) {
    const ta = document.createElement('textarea');
    ta.value = text;
    document.body.appendChild(ta);
    ta.select();
    try { document.execCommand('copy'); toast(successMsg, 'success'); }
    catch { toast('복사하지 못했습니다.', 'error'); }
    ta.remove();
  }

  // ---------- Modals: Leads & Meetings ----------
  function openLeadModal(lead = null) {
    const isEdit = Boolean(lead);
    const data = lead || { stage: 'new', channels: [], paymentMethod: '세금계산서', paymentType: '일시불', installmentMonths: 0, installmentDay: 0, nextActionDate: addDays(todayStr(), 2), owner: state.db.settings?.ceoName ? state.db.settings.ceoName + ' AE' : '' };
    const linked = isEdit ? getLeadLinkedSummary(data) : null;
    openModal({
      title: isEdit ? '광고주 정보 수정' : '새 예비 광고주 등록',
      size: 'lg',
      bodyHtml: `
        <form id="leadForm" class="form-grid">
          <div class="form-group">
            <label>상호명 *</label>
            <input class="input" name="company" required value="${esc(data.company || '')}" />
          </div>
          <div class="form-group">
            <label>업종</label>
            <input class="input" name="industry" value="${esc(data.industry || '')}" placeholder="예: 뷰티, F&B, 병의원" />
          </div>
          <div class="form-group">
            <label>담당자 / 직함</label>
            <input class="input" name="contactName" value="${esc(data.contactName || '')}" />
          </div>
          <div class="form-group">
            <label>진행 단계</label>
            <select class="select" name="stage">
              ${Object.entries(STAGE_MAP).map(([k, v]) => `<option value="${k}" ${data.stage === k ? 'selected' : ''}>${v.label}</option>`).join('')}
            </select>
          </div>
          <div class="form-group">
            <label>연락처</label>
            <input class="input" name="phone" value="${esc(data.phone || '')}" />
          </div>
          <div class="form-group">
            <label>이메일</label>
            <input class="input" name="email" value="${esc(data.email || '')}" />
          </div>
          <div class="form-group">
            <label>사업자등록번호</label>
            <input class="input" name="businessNumber" value="${esc(data.businessNumber || '')}" />
          </div>
          <div class="form-group">
            <label>유입 경로</label>
            <input class="input" name="source" value="${esc(data.source || '')}" placeholder="지인 소개, 홈페이지, DM 등" />
          </div>
          <div class="form-group">
            <label>계약 매체 (쉼표 구분)</label>
            <input class="input" name="channels" value="${esc((linked?.channels?.length ? linked.channels : (data.channels || [])).join(', '))}" placeholder="엘리베이터 TV, 메타 광고, 네이버 검색광고" />
          </div>
          <div class="form-group">
            <label>담당 AE</label>
            <input class="input" name="owner" value="${esc(data.owner || '')}" />
          </div>
          <div class="form-group">
            <label>광고 시작일</label>
            <input type="date" class="input" name="adStartDate" value="${esc(data.adStartDate || linked?.startDate || '')}" />
          </div>
          <div class="form-group">
            <label>광고 종료일</label>
            <input type="date" class="input" name="adEndDate" value="${esc(data.adEndDate || linked?.endDate || '')}" />
          </div>
          <div class="form-group">
            <label>월광고비 (원)</label>
            <input type="number" class="input" name="monthlyBudget" value="${esc(data.monthlyBudget || data.expectedBudget || linked?.monthlyBudget || 0)}" />
          </div>
          <div class="form-group">
            <label>총광고비 (원)</label>
            <input type="number" class="input" name="totalBudget" value="${esc(data.totalBudget || linked?.totalBudget || 0)}" />
          </div>
          <div class="form-group">
            <label>결제 방식</label>
            <select class="select" name="paymentMethod">
              <option value="세금계산서" ${(data.paymentMethod || linked?.paymentMethod || '세금계산서') === '세금계산서' ? 'selected' : ''}>세금계산서</option>
              <option value="카드 결제" ${(data.paymentMethod || linked?.paymentMethod) === '카드 결제' ? 'selected' : ''}>카드 결제</option>
              <option value="기타" ${(data.paymentMethod || linked?.paymentMethod) === '기타' ? 'selected' : ''}>기타</option>
            </select>
          </div>
          <div class="form-group">
            <label>결제 형태</label>
            <select class="select" name="paymentType" id="leadPayType">
              <option value="일시불" ${(data.paymentType || linked?.paymentType || '일시불') !== '할부' ? 'selected' : ''}>일시불</option>
              <option value="할부" ${(data.paymentType || linked?.paymentType) === '할부' ? 'selected' : ''}>할부</option>
            </select>
          </div>
          <div class="form-group full ${(data.paymentType || linked?.paymentType) === '할부' ? '' : 'hidden'}" id="leadInstWrap">
            <div class="form-grid">
              <div class="form-group">
                <label>할부 개월 수</label>
                <input type="number" class="input" name="installmentMonths" min="2" max="36" value="${esc(data.installmentMonths || linked?.installmentMonths || 3)}" />
              </div>
              <div class="form-group">
                <label>매월 결제일 (D일)</label>
                <input type="number" class="input" name="installmentDay" min="1" max="31" value="${esc(data.installmentDay || linked?.installmentDay || 15)}" />
              </div>
            </div>
          </div>
          <div class="form-group">
            <label>결제 기간 (수금탭 자동 연동)</label>
            <input class="input" name="paymentPeriod" value="${esc(data.paymentPeriod || linked?.paymentPeriod || '')}" placeholder="예: 2026-12-01 ~ 2027-02-28" />
          </div>
          <div class="form-group">
            <label>다음 액션 예정일</label>
            <input type="date" class="input" name="nextActionDate" value="${esc(data.nextActionDate || '')}" />
          </div>
          <div class="form-group full">
            <label>메모</label>
            <textarea class="textarea" name="notes">${esc(data.notes || '')}</textarea>
          </div>
        </form>
      `,
      footerHtml: `<button class="btn" id="mCancel">취소</button><button class="btn btn-primary" id="mSave">저장</button>`,
      onMount: (box) => {
        const pt = box.querySelector('#leadPayType');
        const iw = box.querySelector('#leadInstWrap');
        pt.onchange = () => iw.classList.toggle('hidden', pt.value !== '할부');
        box.querySelector('#mCancel').onclick = closeModal;
        box.querySelector('#mSave').onclick = async () => {
          const form = box.querySelector('#leadForm');
          if (!form.reportValidity()) return;
          const fd = new FormData(form);
          const monthlyBudget = toNum(fd.get('monthlyBudget'));
          const paymentType = fd.get('paymentType');
          const item = {
            ...data,
            id: data.id || uid('lead'),
            company: fd.get('company').trim(),
            industry: fd.get('industry').trim(),
            contactName: fd.get('contactName').trim(),
            stage: fd.get('stage'),
            phone: fd.get('phone').trim(),
            email: fd.get('email').trim(),
            businessNumber: fd.get('businessNumber').trim(),
            expectedBudget: monthlyBudget,
            monthlyBudget,
            totalBudget: toNum(fd.get('totalBudget')),
            adStartDate: fd.get('adStartDate') || '',
            adEndDate: fd.get('adEndDate') || '',
            paymentMethod: fd.get('paymentMethod') || '세금계산서',
            paymentType,
            installmentMonths: paymentType === '할부' ? Math.max(2, toNum(fd.get('installmentMonths')) || 3) : 0,
            installmentDay: paymentType === '할부' ? Math.max(1, Math.min(31, toNum(fd.get('installmentDay')) || 15)) : 0,
            paymentPeriod: (fd.get('paymentPeriod') || '').trim(),
            source: fd.get('source').trim(),
            owner: fd.get('owner').trim(),
            nextActionDate: fd.get('nextActionDate'),
            channels: fd.get('channels').split(',').map((s) => s.trim()).filter(Boolean),
            notes: fd.get('notes').trim(),
            createdAt: data.createdAt || new Date().toISOString()
          };
          await saveEntity('leads', item);
          closeModal();
          toast(isEdit ? '광고주 정보를 수정했습니다.' : '예비 광고주를 등록했습니다.', 'success');
        };
      }
    });
  }

  function openMeetingModal(preselectedLeadId = '') {
    const leads = state.db.leads || [];
    const nowTime = new Date().toTimeString().slice(0, 5);
    openModal({
      title: '미팅 진행 결과 기록',
      bodyHtml: `
        <form id="mtgForm" class="form-grid">
          <div class="form-group full">
            <label>광고주 선택 *</label>
            <select class="select" name="leadId" required>
              <option value="">-- 광고주를 선택하세요 --</option>
              ${leads.map((l) => `<option value="${esc(l.id)}" ${l.id === preselectedLeadId ? 'selected' : ''}>${esc(l.company)} (${esc(l.contactName || '담당자 미지정')})</option>`).join('')}
            </select>
          </div>
          <div class="form-group">
            <label>미팅 일시</label>
            <input class="input" name="date" value="${todayStr()} ${nowTime}" />
          </div>
          <div class="form-group">
            <label>미팅 유형</label>
            <select class="select" name="type">
              <option>대면</option><option>화상</option><option>전화</option><option>방문</option>
            </select>
          </div>
          <div class="form-group">
            <label>미팅 결과</label>
            <select class="select" name="outcome">
              <option>예정</option><option>긍정</option><option>견적요청</option><option>추가제안</option><option>거절</option><option>계약</option>
            </select>
          </div>
          <div class="form-group">
            <label>다음 액션 예정일</label>
            <input type="date" class="input" name="nextActionDate" value="${addDays(todayStr(), 2)}" />
          </div>
          <div class="form-group full">
            <label>참석자</label>
            <input class="input" name="attendees" placeholder="예: 박지연 팀장, 김민수 AE" />
          </div>
          <div class="form-group full">
            <label>미팅 핵심 내용 및 광고주 피드백 *</label>
            <textarea class="textarea" name="summary" required placeholder="예산 범위, 희망 매체, KPI, 우려 사항 등을 기록하세요."></textarea>
          </div>
          <div class="form-group full">
            <label>다음 액션 (후속 업무)</label>
            <input class="input" name="nextStep" placeholder="예: 매체 믹스 제안서 및 견적서 발송" />
          </div>
          <div class="form-group full">
            <label style="display:flex;align-items:center;gap:6px;cursor:pointer;">
              <input type="checkbox" name="updateLeadStage" checked /> 미팅 결과에 따라 광고주 단계 자동 업데이트
            </label>
          </div>
        </form>
      `,
      footerHtml: `<button class="btn" id="mCancel">취소</button><button class="btn btn-primary" id="mSave">저장</button>`,
      onMount: (box) => {
        box.querySelector('#mCancel').onclick = closeModal;
        box.querySelector('#mSave').onclick = async () => {
          const form = box.querySelector('#mtgForm');
          if (!form.reportValidity()) return;
          const fd = new FormData(form);
          const lead = leads.find((l) => l.id === fd.get('leadId'));
          const outcome = fd.get('outcome');
          const nextActionDate = fd.get('nextActionDate');
          const mtg = {
            id: uid('mtg'),
            leadId: fd.get('leadId'),
            company: lead?.company || '',
            date: fd.get('date'),
            type: fd.get('type'),
            outcome,
            attendees: fd.get('attendees'),
            summary: fd.get('summary').trim(),
            nextStep: fd.get('nextStep').trim(),
            nextActionDate
          };
          await saveEntity('meetings', mtg);
          if (lead && fd.get('updateLeadStage')) {
            let newStage = lead.stage;
            if (lead.stage === 'new') newStage = 'meeting';
            if (outcome === '실주') newStage = 'lost';
            if (outcome === '견적요청' && lead.stage !== 'contracted') newStage = 'meeting';
            await saveEntity('leads', { ...lead, stage: newStage, nextActionDate: nextActionDate || lead.nextActionDate });
          }
          closeModal();
          toast('미팅 결과를 기록했습니다.', 'success');
        };
      }
    });
  }

  function openLeadMeetingsModal(leadId) {
    const lead = (state.db.leads || []).find((l) => l.id === leadId);
    if (!lead) return;
    const mtgs = (state.db.meetings || []).filter((m) => m.leadId === leadId).sort((a, b) => (b.date || '').localeCompare(a.date || ''));
    openModal({
      title: `${lead.company} 미팅 기록 (${mtgs.length}건)`,
      bodyHtml: mtgs.length === 0
        ? `<div class="empty-state">아직 기록된 미팅이 없습니다.</div>`
        : `<div class="timeline">${mtgs.map((m) => `
          <div class="timeline-item">
            <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;">
              <strong>${esc(m.date)} · ${esc(m.type || '미팅')}</strong>
              <span class="badge badge-purple">${esc(m.outcome || '')}</span>
            </div>
            <div style="font-size:13px;margin:6px 0;">${esc(m.summary)}</div>
            <div style="font-size:12px;color:var(--text-muted);">다음 액션: ${esc(m.nextStep || '-')} (${esc(m.nextActionDate || '-')}) · 참석: ${esc(m.attendees || '-')}</div>
          </div>
        `).join('')}</div>`,
      footerHtml: `
        <button class="btn" id="mQuote">견적서 작성</button>
        <button class="btn btn-primary" id="mAddMtg">+ 미팅 기록 추가</button>
      `,
      onMount: (box) => {
        box.querySelector('#mAddMtg').onclick = () => { closeModal(); openMeetingModal(leadId); };
        box.querySelector('#mQuote').onclick = () => { closeModal(); openQuoteModal(null, lead); };
      }
    });
  }

  // ---------- Modals: Quotes (루미노미디어 견적서 / OFFER 양식) ----------
  function nextQuoteNumber() {
    const d = new Date();
    const y = d.getFullYear();
    const mm = String(d.getMonth() + 1).padStart(2, '0');
    const dd = String(d.getDate()).padStart(2, '0');
    const prefix = `${y}-${mm}${dd}`;
    const sameDay = (state.db.quotes || []).filter((q) => String(q.quoteNumber || '').startsWith(prefix)).length;
    return `${prefix}${sameDay + 1}`;
  }

  function formatKoreanDate(isoDate) {
    if (!isoDate) return '';
    const m = String(isoDate).match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (!m) return isoDate;
    return `${m[1]}년 ${Number(m[2])}월 ${Number(m[3])}일`;
  }

  function numberToKoreanWon(num) {
    const n = Math.round(Number(num) || 0);
    if (n === 0) return '영';
    const digits = ['', '일', '이', '삼', '사', '오', '육', '칠', '팔', '구'];
    const small = ['', '십', '백', '천'];
    const big = ['', '만', '억', '조'];
    let out = '';
    let groupIdx = 0;
    let rem = Math.abs(n);
    while (rem > 0) {
      const part = rem % 10000;
      if (part > 0) {
        let pStr = '';
        let p = part;
        for (let i = 0; i < 4 && p > 0; i++) {
          const d = p % 10;
          if (d > 0) {
            // Standard Korean style (일백/일십 omitted cleanly)
            const dg = (d === 1 && i > 0) ? '' : digits[d];
            pStr = dg + small[i] + pStr;
          }
          p = Math.floor(p / 10);
        }
        out = pStr + big[groupIdx] + out;
      }
      rem = Math.floor(rem / 10000);
      groupIdx++;
    }
    return (n < 0 ? '마이너스 ' : '') + out;
  }

  function getMyQuoteTemplate() {
    const saved = (state.db?.settings?.quoteTemplate && typeof state.db.settings.quoteTemplate === 'object')
      ? state.db.settings.quoteTemplate
      : {};
    return {
      docTitle: saved.docTitle || '견 적 서',
      docSubtitle: saved.docSubtitle || 'OFFER',
      defaultSubtitle: saved.defaultSubtitle || '단가 견적',
      sectionTitle: saved.sectionTitle || '홍보비용',
      themeColor: saved.themeColor || '#1d317a',
      defaultPaymentTerms: saved.defaultPaymentTerms || 'VAT 포함',
      defaultValidDays: Number(saved.defaultValidDays || 14),
      defaultNotes: saved.defaultNotes || '',
      footerNote: saved.footerNote || '',
      cols: {
        col1: saved.cols?.col1 || '지점',
        col2: saved.cols?.col2 || '매체명',
        col3: saved.cols?.col3 || '규격',
        col4: saved.cols?.col4 || '기간(월)',
        col5: saved.cols?.col5 || '단가',
        col6: saved.cols?.col6 || '합계',
        col7: saved.cols?.col7 || '비고'
      }
    };
  }

  function openQuoteTemplateModal() {
    const t = getMyQuoteTemplate();
    openModal({
      title: '🎨 내 견적서 양식 설정 (개인별 독립 적용)',
      size: 'lg',
      bodyHtml: `
        <form id="qtTplForm" class="stack">
          <div style="font-size:12.5px;color:var(--text-secondary);">
            여기서 변경한 견적서 양식과 기본 문구는 <strong>내 계정에만</strong> 적용됩니다. 다른 사용자의 견적서 양식에는 영향을 주지 않습니다.
          </div>
          <div class="form-grid">
            <div class="form-group">
              <label>상단 제목</label>
              <input class="input" name="docTitle" value="${esc(t.docTitle)}" placeholder="견 적 서" />
            </div>
            <div class="form-group">
              <label>영문 부제</label>
              <input class="input" name="docSubtitle" value="${esc(t.docSubtitle)}" placeholder="OFFER" />
            </div>
            <div class="form-group">
              <label>기본 구분 문구</label>
              <input class="input" name="defaultSubtitle" value="${esc(t.defaultSubtitle)}" placeholder="단가 견적" />
            </div>
            <div class="form-group">
              <label>항목 섹션 제목</label>
              <input class="input" name="sectionTitle" value="${esc(t.sectionTitle)}" placeholder="홍보비용" />
            </div>
            <div class="form-group">
              <label>강조 테마 색상</label>
              <select class="select" name="themeColor">
                <option value="#1d317a" ${t.themeColor === '#1d317a' ? 'selected' : ''}>네이비 블루 (기본)</option>
                <option value="#3146e8" ${t.themeColor === '#3146e8' ? 'selected' : ''}>로열 블루</option>
                <option value="#0f766e" ${t.themeColor === '#0f766e' ? 'selected' : ''}>에메랄드 틸</option>
                <option value="#334155" ${t.themeColor === '#334155' ? 'selected' : ''}>슬레이트 그레이</option>
                <option value="#111827" ${t.themeColor === '#111827' ? 'selected' : ''}>클래식 블랙</option>
              </select>
            </div>
            <div class="form-group">
              <label>기본 유효기간 (일)</label>
              <input type="number" class="input" name="defaultValidDays" value="${esc(t.defaultValidDays)}" min="1" max="365" />
            </div>
            <div class="form-group full">
              <label>기본 결제/포함 안내</label>
              <input class="input" name="defaultPaymentTerms" value="${esc(t.defaultPaymentTerms)}" placeholder="VAT 포함" />
            </div>
          </div>
          <div style="background:var(--surface-alt);border:1px solid var(--border);border-radius:10px;padding:12px;">
            <div style="font-size:12.5px;font-weight:750;margin-bottom:8px;">항목 표 컬럼명 커스터마이징 (7개 열)</div>
            <div class="form-grid" style="grid-template-columns:repeat(4, minmax(0, 1fr));">
              <div class="form-group"><label>1열</label><input class="input" name="col1" value="${esc(t.cols.col1)}" /></div>
              <div class="form-group"><label>2열</label><input class="input" name="col2" value="${esc(t.cols.col2)}" /></div>
              <div class="form-group"><label>3열</label><input class="input" name="col3" value="${esc(t.cols.col3)}" /></div>
              <div class="form-group"><label>4열</label><input class="input" name="col4" value="${esc(t.cols.col4)}" /></div>
              <div class="form-group"><label>5열</label><input class="input" name="col5" value="${esc(t.cols.col5)}" /></div>
              <div class="form-group"><label>6열 (금액)</label><input class="input" name="col6" value="${esc(t.cols.col6)}" /></div>
              <div class="form-group"><label>7열</label><input class="input" name="col7" value="${esc(t.cols.col7)}" /></div>
            </div>
          </div>
          <div class="form-group">
            <label>기본 비고사항 (새 견적서 작성 시 자동 입력)</label>
            <textarea class="textarea" name="defaultNotes" placeholder="자주 쓰는 안내 문구를 입력해 두세요.">${esc(t.defaultNotes)}</textarea>
          </div>
          <div class="form-group">
            <label>하단 감사/안내 문구 (선택)</label>
            <input class="input" name="footerNote" value="${esc(t.footerNote)}" placeholder="예: 귀사의 무궁한 발전을 기원합니다." />
          </div>
        </form>
      `,
      footerHtml: `<button class="btn" id="mCancel">취소</button><button class="btn btn-primary" id="mSaveTpl">양식 저장</button>`,
      onMount: (box) => {
        box.querySelector('#mCancel').onclick = closeModal;
        box.querySelector('#mSaveTpl').onclick = async () => {
          const fd = new FormData(box.querySelector('#qtTplForm'));
          const tpl = {
            docTitle: (fd.get('docTitle') || '견 적 서').trim(),
            docSubtitle: (fd.get('docSubtitle') || '').trim(),
            defaultSubtitle: (fd.get('defaultSubtitle') || '단가 견적').trim(),
            sectionTitle: (fd.get('sectionTitle') || '홍보비용').trim(),
            themeColor: fd.get('themeColor') || '#1d317a',
            defaultPaymentTerms: (fd.get('defaultPaymentTerms') || 'VAT 포함').trim(),
            defaultValidDays: Math.max(1, toNum(fd.get('defaultValidDays')) || 14),
            defaultNotes: (fd.get('defaultNotes') || '').trim(),
            footerNote: (fd.get('footerNote') || '').trim(),
            cols: {
              col1: (fd.get('col1') || '지점').trim(),
              col2: (fd.get('col2') || '매체명').trim(),
              col3: (fd.get('col3') || '규격').trim(),
              col4: (fd.get('col4') || '기간(월)').trim(),
              col5: (fd.get('col5') || '단가').trim(),
              col6: (fd.get('col6') || '합계').trim(),
              col7: (fd.get('col7') || '비고').trim()
            }
          };
          const nextSettings = { ...(state.db.settings || {}), quoteTemplate: tpl };
          if (state.cloudMode && state.cloudUser && window.AdFlowCloud) {
            await window.AdFlowCloud.saveSettings(nextSettings, state.db.dismissedAlerts || []);
          } else {
            await api('/api/settings', { method: 'PUT', body: JSON.stringify(nextSettings) });
          }
          state.db.settings = nextSettings;
          closeModal();
          toast('내 견적서 양식을 저장했습니다!', 'success');
          render();
        };
      }
    });
  }

  function calcVatBreakdown(totalVatIncluded) {
    const total = Math.round(toNum(totalVatIncluded));
    const supply = Math.round(total / 1.1);
    const vat = total - supply;
    return { supply, vat, total };
  }

  function openQuoteModal(existing = null, fromLead = null) {
    const tpl = getMyQuoteTemplate();
    const normalizeItem = (it) => ({
      branch: it.branch || '',
      name: it.name || '',
      spec: it.spec || '',
      period: it.period || '',
      unitPrice: it.unitPrice ?? '',
      amount: toNum(it.amount !== undefined ? it.amount : (toNum(it.qty || 1) * toNum(it.unitPrice || 0))),
      note: it.note || it.category || ''
    });

    const q = existing ? {
      ...JSON.parse(JSON.stringify(existing)),
      items: (existing.items || []).map(normalizeItem)
    } : {
      id: uid('qt'),
      quoteNumber: nextQuoteNumber(),
      leadId: fromLead?.id || '',
      company: fromLead?.company || '',
      contactName: fromLead?.contactName || '',
      contactEmail: fromLead?.email || '',
      contactPhone: fromLead?.phone || '',
      contactFax: '',
      quoteSubtitle: tpl.defaultSubtitle || '단가 견적',
      title: fromLead ? `${fromLead.company} 광고 견적` : '',
      issueDate: todayStr(),
      validUntil: addDays(todayStr(), tpl.defaultValidDays || 14),
      adPeriod: '',
      paymentTerms: tpl.defaultPaymentTerms || 'VAT 포함',
      status: 'draft',
      vatIncluded: true,
      discount: 0,
      items: [
        { branch: '', name: '', spec: '', period: '', unitPrice: '', amount: 0, note: '' }
      ],
      apartmentListText: '',
      notes: tpl.defaultNotes || ''
    };

    const renderItemsHtml = () => q.items.map((it, idx) => `
      <tr data-row="${idx}">
        <td style="width:90px;"><input class="input" data-f="branch" value="${esc(it.branch || '')}" placeholder="${esc(tpl.cols.col1)}" /></td>
        <td style="width:105px;"><input class="input" data-f="name" value="${esc(it.name || '')}" placeholder="${esc(tpl.cols.col2)}" /></td>
        <td style="width:68px;"><input class="input" data-f="spec" value="${esc(it.spec || '')}" placeholder="${esc(tpl.cols.col3)}" /></td>
        <td style="width:68px;"><input class="input" data-f="period" value="${esc(it.period || '')}" placeholder="${esc(tpl.cols.col4)}" /></td>
        <td style="width:110px;"><input class="input" data-f="unitPrice" value="${esc(it.unitPrice ?? '')}" placeholder="${esc(tpl.cols.col5)}" /></td>
        <td style="width:115px;"><input type="number" class="input num" data-f="amount" value="${esc(toNum(it.amount))}" /></td>
        <td><input class="input" data-f="note" value="${esc(it.note || '')}" placeholder="${esc(tpl.cols.col7)}" /></td>
        <td style="width:34px;text-align:center;"><button type="button" class="btn btn-sm btn-danger" data-del-row="${idx}">✕</button></td>
      </tr>
    `).join('');

    const itemsSubtotal = () => q.items.reduce((sum, it) => sum + toNum(it.amount), 0);
    const initialSub = itemsSubtotal();
    let curDiscountPct = Number(q.discountPercent || 0);
    if (!curDiscountPct && toNum(q.discount) > 0 && initialSub > 0) {
      curDiscountPct = Math.round((toNum(q.discount) / initialSub) * 1000) / 10;
    }
    const calcDiscountAmt = () => Math.round(itemsSubtotal() * (Math.min(100, Math.max(0, Number(curDiscountPct) || 0)) / 100));
    const calcTotal = () => Math.max(0, itemsSubtotal() - calcDiscountAmt());

    openModal({
      title: existing ? `견적서 수정 (${q.quoteNumber})` : '새 견적서 작성 (루미노미디어 OFFER 양식)',
      size: 'lg',
      bodyHtml: `
        <form id="quoteForm" class="stack">
          <div class="form-grid">
            <div class="form-group">
              <label>견적일자 / OFFER DATE</label>
              <input type="date" class="input" name="issueDate" value="${esc(q.issueDate)}" />
            </div>
            <div class="form-group">
              <label>견적발행번호 / OFFER NO.</label>
              <input class="input" name="quoteNumber" value="${esc(q.quoteNumber)}" />
            </div>
            <div class="form-group">
              <label>광고주 불러오기 (선택)</label>
              <select class="select" id="qtLeadSelect">
                <option value="">직접 입력</option>
                ${(state.db.leads || []).map((l) => `<option value="${esc(l.id)}" ${l.id === q.leadId ? 'selected' : ''}>${esc(l.company)}</option>`).join('')}
              </select>
            </div>
            <div class="form-group">
              <label>구분 문구</label>
              <input class="input" name="quoteSubtitle" value="${esc(q.quoteSubtitle || '단가 견적')}" placeholder="단가 견적" />
            </div>
            <div class="form-group">
              <label>수신 업체명 (귀 중) *</label>
              <input class="input" name="company" required value="${esc(q.company)}" placeholder="업체명 입력" />
            </div>
            <div class="form-group">
              <label>담당자</label>
              <input class="input" name="contactName" value="${esc(q.contactName)}" placeholder="담당자명" />
            </div>
            <div class="form-group">
              <label>TEL 전화번호</label>
              <input class="input" name="contactPhone" value="${esc(q.contactPhone)}" />
            </div>
            <div class="form-group">
              <label>FAX 팩스번호</label>
              <input class="input" name="contactFax" value="${esc(q.contactFax || '')}" />
            </div>
            <div class="form-group">
              <label>수신 이메일 (발송용)</label>
              <input type="email" class="input" name="contactEmail" value="${esc(q.contactEmail)}" placeholder="client@company.kr" />
            </div>
            <div class="form-group">
              <label>견적 제목 (내부 관리·메일 제목)</label>
              <input class="input" name="title" required value="${esc(q.title)}" placeholder="예: 엘리베이터 광고 견적" />
            </div>
            <div class="form-group">
              <label>송출 / 집행 기간</label>
              <input class="input" name="adPeriod" value="${esc(q.adPeriod || '')}" placeholder="예: 2027-01-01 ~ 2027-01-31 (1개월)" />
            </div>
            <div class="form-group">
              <label>결제/포함 안내 (우측 하단 표기)</label>
              <input class="input" name="paymentTerms" value="${esc(q.paymentTerms || 'VAT 포함')}" placeholder="VAT 포함" />
            </div>
          </div>

          <!-- 총액 역산 계산기 -->
          <div class="pay-opt-box">
            <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;">
              <strong style="font-size:12.5px;color:var(--primary);">🧮 최종 견적 총액 역산 계산기 (공급가 + 부가세 10%)</strong>
              <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;">
                <input type="number" class="input" id="revTotalInp" value="${esc(calcTotal() || '')}" style="width:140px;padding:5px 8px;" placeholder="최종 총액 (VAT포함)" />
                <span style="font-size:12px;">원</span>
                <button type="button" class="btn btn-sm btn-primary" id="btnRevCalc">역산 적용</button>
              </div>
            </div>
          </div>

          <div>
            <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px;flex-wrap:wrap;gap:6px;">
              <strong style="font-size:13px;">${esc(tpl.sectionTitle)} 항목 (${esc(tpl.cols.col1)} | ${esc(tpl.cols.col2)} | ${esc(tpl.cols.col3)} | ${esc(tpl.cols.col4)} | ${esc(tpl.cols.col5)} | ${esc(tpl.cols.col6)} | ${esc(tpl.cols.col7)})</strong>
              <button type="button" class="btn btn-sm" id="btnAddQtRow">+ 행 추가</button>
            </div>
            <div class="table-wrap">
              <table class="quote-items-table" style="min-width:700px;">
                <thead><tr><th>${esc(tpl.cols.col1)}</th><th>${esc(tpl.cols.col2)}</th><th>${esc(tpl.cols.col3)}</th><th>${esc(tpl.cols.col4)}</th><th>${esc(tpl.cols.col5)}</th><th class="num">${esc(tpl.cols.col6)}</th><th>${esc(tpl.cols.col7)}</th><th></th></tr></thead>
                <tbody id="qtItemsBody">${renderItemsHtml()}</tbody>
              </table>
            </div>
          </div>

          <!-- 집행 기간(개월 수) 선택 -->
          <div class="qt-period-box">
            <div class="qt-subpanel-head">
              <span>📅 집행 기간(개월 수) 선택 (항목 일괄 적용)</span>
              <span style="font-size:11.5px;color:var(--text-muted);" id="qtFormPeriodHint">개월 선택 시 단가×개월 자동 계산</span>
            </div>
            <div class="qt-chip-row" id="qtFormMonthsChips">
              <button type="button" class="qt-chip-btn" data-months="1">1개월</button>
              <button type="button" class="qt-chip-btn" data-months="2">2개월</button>
              <button type="button" class="qt-chip-btn" data-months="3">3개월</button>
              <button type="button" class="qt-chip-btn" data-months="6">6개월</button>
              <button type="button" class="qt-chip-btn" data-months="12">12개월</button>
              <button type="button" class="qt-chip-btn" data-months="custom">기타</button>
            </div>
            <div id="qtFormMonthsCustomWrap" style="display:none;margin-top:8px;padding-top:8px;border-top:1px dashed var(--border);gap:8px;flex-wrap:wrap;align-items:center;">
              <div class="qt-inline-input-wrap" style="margin-left:0;">
                <span style="font-size:12px;color:var(--text-muted);">직접 입력:</span>
                <input type="number" class="input" id="qtFormMonthsCustom" min="0.5" max="60" step="0.5" placeholder="예: 4" style="width:76px;padding:4px 7px;text-align:right;" />
                <span>개월</span>
              </div>
              <input type="text" class="input" id="qtFormPeriodCustomText" style="flex:1;min-width:180px;padding:4px 8px;" placeholder="기간 표기 직접 입력 (선택 · 예: 2주, 45일, 2027.01~04)" />
            </div>
          </div>

          <!-- 기간 선택 하단: 추가 할인 (%) 탭 -->
          <div class="qt-discount-box">
            <div class="qt-subpanel-head">
              <span>💸 추가 할인 (%)</span>
              <span class="qt-discount-badge ${curDiscountPct > 0 ? 'has-discount' : ''}" id="qtFormDiscBadge">${curDiscountPct > 0 ? `${curDiscountPct}% 적용 중` : '할인 미적용 (0%)'}</span>
            </div>
            <div class="qt-chip-row" id="qtFormDiscChips">
              <button type="button" class="qt-chip-btn ${curDiscountPct === 0 ? 'active' : ''}" data-pct="0">0%</button>
              <button type="button" class="qt-chip-btn ${curDiscountPct === 5 ? 'active' : ''}" data-pct="5">5%</button>
              <button type="button" class="qt-chip-btn ${curDiscountPct === 10 ? 'active' : ''}" data-pct="10">10%</button>
              <button type="button" class="qt-chip-btn ${curDiscountPct === 15 ? 'active' : ''}" data-pct="15">15%</button>
              <button type="button" class="qt-chip-btn ${curDiscountPct === 20 ? 'active' : ''}" data-pct="20">20%</button>
              <div class="qt-inline-input-wrap">
                <input type="number" class="input" id="qtFormDiscPct" value="${esc(curDiscountPct)}" min="0" max="100" step="0.5" style="width:74px;padding:4px 7px;text-align:right;" />
                <span>%</span>
              </div>
            </div>
          </div>

          <div class="quote-summary-box" id="qtSumBox"></div>

          <div class="form-group">
            <label>비고사항 (견적서 하단 박스)</label>
            <textarea class="textarea" name="notes" style="min-height:115px;">${esc(q.notes || '')}</textarea>
          </div>

          <div class="form-group">
            <label>별첨 엘리베이터/아파트 리스트 (선택 · 엑셀에서 복사해 붙여넣으면 인쇄 시 2페이지로 자동 첨부)</label>
            <textarea class="textarea" name="apartmentListText" style="min-height:76px;font-family:ui-monospace,monospace;font-size:11.5px;" placeholder="구분&#9;단지수&#9;아파트명&#9;설치대수&#9;세대수&#9;15초 단가&#9;월 광고비">${esc(q.apartmentListText || '')}</textarea>
          </div>
        </form>
      `,
      footerHtml: `<button class="btn" id="mCancel">취소</button><button class="btn btn-soft" id="mSavePreview">저장 후 미리보기·메일발송</button><button class="btn btn-primary" id="mSave">저장</button>`,
      onMount: (box) => {
        const body = box.querySelector('#qtItemsBody');
        const sumBox = box.querySelector('#qtSumBox');

        const refreshSum = () => {
          const sub = itemsSubtotal();
          const discAmt = calcDiscountAmt();
          const total = calcTotal();
          const badge = box.querySelector('#qtFormDiscBadge');
          if (badge) {
            if (curDiscountPct > 0) {
              badge.textContent = `${curDiscountPct}% 할인 (-${discAmt.toLocaleString('ko-KR')}원) → 최종 ${total.toLocaleString('ko-KR')}원`;
              badge.classList.add('has-discount');
            } else {
              badge.textContent = `할인 미적용 (0%) · 최종 ${total.toLocaleString('ko-KR')}원`;
              badge.classList.remove('has-discount');
            }
          }
          sumBox.innerHTML = `
            ${discAmt > 0 ? `
            <div class="sum-row">
              <span>할인 전 소계</span>
              <span>₩${sub.toLocaleString('ko-KR')}</span>
            </div>
            <div class="sum-row" style="color:#b91c1c;font-weight:700;">
              <span>추가 할인 (${curDiscountPct}%)</span>
              <span>-₩${discAmt.toLocaleString('ko-KR')}</span>
            </div>` : ''}
            <div class="sum-row total">
              <span>견적금액 / OFFER PRICE (VAT포함)</span>
              <span style="color:var(--primary)">${numberToKoreanWon(total)} 원 정 (₩${total.toLocaleString('ko-KR')})*</span>
            </div>
          `;
        };

        const applyMonthsToItems = (m, customText = '') => {
          const periodTxt = (customText || '').trim() || (m > 0 ? `${m}개월` : '');
          const form = box.querySelector('#quoteForm');
          if (form && form.adPeriod && periodTxt) {
            form.adPeriod.value = periodTxt;
          }
          q.items.forEach((it) => {
            if (periodTxt) it.period = periodTxt;
            const up = toNum(it.unitPrice);
            if (m > 0 && up > 0) {
              it.amount = Math.round(up * m);
            }
          });
          body.innerHTML = renderItemsHtml();
          bindRows();
          refreshSum();
          const hint = box.querySelector('#qtFormPeriodHint');
          if (hint && periodTxt) hint.textContent = `${periodTxt} 일괄 적용 완료`;
        };

        const mChips = box.querySelectorAll('#qtFormMonthsChips .qt-chip-btn');
        const mCustomWrap = box.querySelector('#qtFormMonthsCustomWrap');
        const mCustom = box.querySelector('#qtFormMonthsCustom');
        const mCustomText = box.querySelector('#qtFormPeriodCustomText');
        mChips.forEach((btn) => {
          btn.onclick = () => {
            const val = btn.dataset.months;
            mChips.forEach((b) => b.classList.toggle('active', b === btn));
            if (val === 'custom') {
              if (mCustomWrap) mCustomWrap.style.display = 'flex';
              const m = Math.max(0, Math.min(60, Number(mCustom?.value) || 0));
              const txt = mCustomText?.value.trim() || '';
              if (m > 0 || txt) applyMonthsToItems(m, txt);
              setTimeout(() => mCustom?.focus(), 30);
            } else {
              if (mCustomWrap) mCustomWrap.style.display = 'none';
              const m = Number(val) || 1;
              applyMonthsToItems(m, '');
            }
          };
        });
        if (mCustom) {
          mCustom.oninput = () => {
            const m = Math.max(0, Math.min(60, Number(mCustom.value) || 0));
            const txt = mCustomText?.value.trim() || '';
            if (m > 0 || txt) applyMonthsToItems(m, txt);
          };
        }
        if (mCustomText) {
          mCustomText.oninput = () => {
            const m = Math.max(0, Math.min(60, Number(mCustom?.value) || 0));
            applyMonthsToItems(m, mCustomText.value);
          };
        }

        const dChips = box.querySelectorAll('#qtFormDiscChips .qt-chip-btn');
        const dInp = box.querySelector('#qtFormDiscPct');
        dChips.forEach((btn) => {
          btn.onclick = () => {
            curDiscountPct = Number(btn.dataset.pct) || 0;
            if (dInp) dInp.value = String(curDiscountPct);
            dChips.forEach((b) => b.classList.toggle('active', b === btn));
            refreshSum();
          };
        });
        if (dInp) {
          dInp.oninput = () => {
            curDiscountPct = Math.min(100, Math.max(0, Number(dInp.value) || 0));
            dChips.forEach((b) => b.classList.toggle('active', Number(b.dataset.pct) === curDiscountPct));
            refreshSum();
          };
        }

        const bindRows = () => {
          body.querySelectorAll('tr').forEach((tr) => {
            const idx = Number(tr.dataset.row);
            tr.querySelectorAll('[data-f]').forEach((inp) => {
              inp.oninput = () => {
                const f = inp.dataset.f;
                q.items[idx][f] = f === 'amount' ? toNum(inp.value) : inp.value;
                refreshSum();
              };
            });
            tr.querySelector('[data-del-row]').onclick = () => {
              q.items.splice(idx, 1);
              body.innerHTML = renderItemsHtml();
              bindRows();
              refreshSum();
            };
          });
        };

        box.querySelector('#qtLeadSelect').onchange = (e) => {
          const lead = (state.db.leads || []).find((l) => l.id === e.target.value);
          if (!lead) return;
          q.leadId = lead.id;
          const form = box.querySelector('#quoteForm');
          form.company.value = lead.company;
          form.contactName.value = lead.contactName || '';
          form.contactEmail.value = lead.email || '';
          form.contactPhone.value = lead.phone || '';
          form.title.value = `${lead.company} 엘리베이터 광고 견적`;
        };

        box.querySelector('#btnAddQtRow').onclick = () => {
          q.items.push({ branch: '', name: '', spec: '', period: '', unitPrice: '', amount: 0, note: '' });
          body.innerHTML = renderItemsHtml();
          bindRows();
          refreshSum();
        };

        box.querySelector('#btnRevCalc').onclick = () => {
          const total = toNum(box.querySelector('#revTotalInp').value);
          if (total <= 0) { toast('총액을 입력해 주세요.', 'warn'); return; }
          const b = calcVatBreakdown(total);
          const first = q.items[0] || { branch: '', name: '', spec: '', period: '', unitPrice: '', note: '' };
          q.items = [
            { ...first, amount: b.supply, note: first.note || '공급가액' },
            { branch: '', name: '', spec: '', period: '', unitPrice: '', amount: b.vat, note: '부가세 10%' }
          ];
          body.innerHTML = renderItemsHtml();
          bindRows();
          refreshSum();
          toast(`총액 ${won(total)} 기준 공급가·부가세(10%) 역산 완료!`, 'success');
        };

        bindRows();
        refreshSum();

        const doSave = async (openPreviewAfter) => {
          const form = box.querySelector('#quoteForm');
          if (!form.reportValidity()) return;
          const fd = new FormData(form);
          const total = calcTotal();
          const discAmt = calcDiscountAmt();
          const supply = Math.round(total / 1.1);
          const vat = total - supply;
          const saved = {
            ...q,
            quoteNumber: fd.get('quoteNumber').trim(),
            quoteSubtitle: fd.get('quoteSubtitle').trim(),
            company: fd.get('company').trim(),
            contactName: fd.get('contactName').trim(),
            contactEmail: fd.get('contactEmail').trim(),
            contactPhone: fd.get('contactPhone').trim(),
            contactFax: fd.get('contactFax').trim(),
            title: fd.get('title').trim(),
            issueDate: fd.get('issueDate'),
            validUntil: addDays(fd.get('issueDate') || todayStr(), 14),
            adPeriod: fd.get('adPeriod').trim(),
            paymentTerms: fd.get('paymentTerms').trim(),
            vatIncluded: true,
            discount: discAmt,
            discountPercent: curDiscountPct,
            notes: fd.get('notes').trim(),
            apartmentListText: (fd.get('apartmentListText') || '').trim(),
            supplyAmount: supply,
            vatAmount: vat,
            totalAmount: total
          };
          await saveEntity('quotes', saved);
          closeModal();
          toast('견적서를 저장했습니다.', 'success');
          if (openPreviewAfter) openQuotePreviewModal(saved.id);
        };

        box.querySelector('#mCancel').onclick = closeModal;
        box.querySelector('#mSave').onclick = () => doSave(false);
        box.querySelector('#mSavePreview').onclick = () => doSave(true);
      }
    });
  }

  function renderApartmentListHtml(text) {
    if (!text || !text.trim()) return '';
    const rows = text.trim().split(/\r?\n/).map((line) => (line.includes('\t') ? line.split('\t') : line.split(',')));
    if (rows.length === 0) return '';
    const header = rows[0];
    const body = rows.slice(1);
    return `
      <div class="offer-page-break">
        <div class="offer-section-bar"><span>[별첨] 엘리베이터 리스트</span><span style="font-size:11px;font-weight:500;">총 ${body.length || rows.length}행</span></div>
        <table class="offer-table" style="font-size:10px;">
          <thead><tr>${header.map((h) => `<th>${esc(h.trim())}</th>`).join('')}</tr></thead>
          <tbody>
            ${body.map((r) => `<tr>${r.map((c) => `<td>${esc(c.trim())}</td>`).join('')}</tr>`).join('')}
          </tbody>
        </table>
      </div>
    `;
  }

  function buildQuoteDocHtml(q) {
    const s = state.db.settings || {};
    const tpl = getMyQuoteTemplate();
    const items = (q.items || []).slice();
    while (items.length < 6) items.push({});
    const total = toNum(q.totalAmount);
    const agencyName = s.agencyName || '루미노미디어';
    const stampLabel = agencyName.slice(0, 4);
    const themeColor = tpl.themeColor || '#1d317a';

    return `
      <div class="quote-doc" style="--qt-theme:${esc(themeColor)};">
        <div class="offer-title-wrap" style="display:flex;align-items:center;justify-content:center;border-bottom-color:${esc(themeColor)};">
          <div class="offer-title" style="color:${esc(themeColor)};">${esc(tpl.docTitle)}${tpl.docSubtitle ? ` / ${esc(tpl.docSubtitle)}` : ''}</div>
          <img src="./luminos-logo.png" alt="LUMINOS Media" style="position:absolute;right:0;top:50%;transform:translateY(-50%);height:34px;object-fit:contain;" />
        </div>

        <div class="offer-grid-top">
          <table class="offer-table">
            <tr>
              <th style="width:42%;">견적일자/OFFER DATE</th>
              <td>${esc(formatKoreanDate(q.issueDate) || q.issueDate)}</td>
            </tr>
            <tr>
              <th>견적발행번호/OFFER NO.</th>
              <td><strong>${esc(q.quoteNumber)}</strong></td>
            </tr>
            <tr>
              <td class="offer-client-big">${esc(q.company)}</td>
              <td style="text-align:center;font-weight:800;font-size:13px;">(귀 중)</td>
            </tr>
            <tr>
              <td colspan="2" style="text-align:center;background:#fafbfe;font-weight:700;padding:6px;">${esc(q.quoteSubtitle || '단가 견적')}</td>
            </tr>
            <tr>
              <th>담당자</th>
              <td>${esc(q.contactName || '-')}</td>
            </tr>
            <tr>
              <th>TEL 전 화 번 호</th>
              <td>${esc(q.contactPhone || '')}</td>
            </tr>
            <tr>
              <th>FAX 팩 스 번 호</th>
              <td>${esc(q.contactFax || '')}</td>
            </tr>
          </table>

          <table class="offer-table">
            <tr>
              <td rowspan="8" class="offer-vert-label">공<br/>급<br/>자</td>
              <th style="width:32%;">상 호</th>
              <td><strong>${esc(agencyName)}</strong><span class="offer-stamp">${esc(stampLabel)}<br/>직인</span></td>
            </tr>
            <tr>
              <th>사업자번호</th>
              <td>${esc(s.businessNumber || '688-25-02102')}</td>
            </tr>
            <tr>
              <th>업 태</th>
              <td>${esc(s.businessType || '서비스업')}</td>
            </tr>
            <tr>
              <th>업 종</th>
              <td>${esc(s.businessItem || '광고대행')}</td>
            </tr>
            <tr>
              <th>본 점 소 재 지</th>
              <td>${esc(s.address || '서울시 도봉구 도봉로 152가길 54, 3층')}</td>
            </tr>
            <tr>
              <th>TEL 전화번호</th>
              <td>${esc(s.phone || '1566-5872 / 010-3170-0072')}</td>
            </tr>
            <tr>
              <th>FAX 팩스번호</th>
              <td>${esc(s.fax || '')}</td>
            </tr>
            <tr>
              <th>견 적 담 당 자</th>
              <td>${esc(s.managerName || '강철 부장 (010-3170-0072)')}</td>
            </tr>
          </table>
        </div>

        <table class="offer-price-bar">
          <tr>
            <th>견적금액 / OFFER PRICE</th>
            <td>${numberToKoreanWon(total)} 원 정 (₩${total.toLocaleString('ko-KR')})*</td>
            <td class="offer-price-vat">VAT포함</td>
          </tr>
        </table>
        <div style="text-align:right;font-size:11px;color:#555;margin:-8px 0 8px;">${esc(q.paymentTerms || 'VAT 포함')}${toNum(q.discount) > 0 ? ` · 추가 할인 ${q.discountPercent ? `${q.discountPercent}% ` : ''}(-₩${toNum(q.discount).toLocaleString('ko-KR')})` : ''}</div>

        <div class="offer-section-bar" style="background:${esc(themeColor)};color:#fff;">
          <span>${esc(tpl.sectionTitle)}</span>
          <span style="font-size:11px;font-weight:700;">(VAT 포함)</span>
        </div>
        <table class="offer-table">
          <thead>
            <tr>
              <th style="width:11%;">${esc(tpl.cols.col1)}</th>
              <th style="width:15%;">${esc(tpl.cols.col2)}</th>
              <th style="width:9%;">${esc(tpl.cols.col3)}</th>
              <th style="width:9%;">${esc(tpl.cols.col4)}</th>
              <th style="width:16%;">${esc(tpl.cols.col5)}</th>
              <th style="width:17%;">${esc(tpl.cols.col6)}</th>
              <th style="width:23%;">${esc(tpl.cols.col7)}</th>
            </tr>
          </thead>
          <tbody>
            ${items.map((it) => {
              const amt = toNum(it.amount !== undefined ? it.amount : (toNum(it.qty || 1) * toNum(it.unitPrice || 0)));
              const up = it.unitPrice !== undefined && it.unitPrice !== '' && !isNaN(Number(it.unitPrice))
                ? Number(it.unitPrice).toLocaleString('ko-KR')
                : esc(it.unitPrice || '');
              return `
                <tr style="height:28px;">
                  <td style="text-align:center;">${esc(it.branch || '')}</td>
                  <td style="text-align:center;">${esc(it.name || '')}</td>
                  <td style="text-align:center;">${esc(it.spec || '')}</td>
                  <td style="text-align:center;">${esc(it.period || '')}</td>
                  <td style="text-align:center;">${up}</td>
                  <td class="num">${amt > 0 ? amt.toLocaleString('ko-KR') + ' *' : ''}</td>
                  <td style="text-align:center;">${esc(it.note || it.category || '')}</td>
                </tr>
              `;
            }).join('')}
            ${toNum(q.discount) > 0 ? `
            <tr style="background:#fff5f5;color:#b91c1c;font-weight:700;">
              <td colspan="5" style="text-align:center;">추가 할인${q.discountPercent ? ` (${q.discountPercent}%)` : ''}</td>
              <td class="num">-${toNum(q.discount).toLocaleString('ko-KR')} *</td>
              <td style="text-align:center;">전체 금액 자동 차감</td>
            </tr>` : ''}
            <tr style="background:#f2f4f8;font-weight:900;">
              <td colspan="5" style="text-align:center;letter-spacing:0.3em;">합 계</td>
              <td class="num">${total.toLocaleString('ko-KR')} *</td>
              <td></td>
            </tr>
          </tbody>
        </table>

        <div class="offer-notes-box">
          <div class="offer-notes-title">비고사항</div>
          <div>${esc(q.notes || '')}</div>
        </div>
        <div style="text-align:right;font-size:10.5px;color:#666;margin-top:8px;">발신: ${esc(agencyName)} ${esc(s.email || state.cloudUser?.email || '')}${tpl.footerNote ? `<div style="margin-top:3px;color:#444;">${esc(tpl.footerNote)}</div>` : ''}</div>
        ${renderApartmentListHtml(q.apartmentListText)}
      </div>
    `;
  }

  function buildQuoteShareText(q, linkProposals = []) {
    const s = state.db.settings || {};
    const agencyName = s.agencyName || '루미노미디어';
    const total = toNum(q.totalAmount);
    const propSection = (Array.isArray(linkProposals) && linkProposals.length > 0)
      ? [
          '',
          '■ 첨부 제안서 링크',
          ...linkProposals.map((p) => `• ${p.title || p.fileName}: ${p.driveUrl || ''}`)
        ]
      : [];
    return [
      `안녕하세요, ${agencyName} ${s.managerName || '강철 부장'}입니다.`,
      `요청하신 견적서를 아래와 같이 송부드립니다.`,
      '',
      `■ 견 적 서 / OFFER (${q.quoteNumber})`,
      `• 수신: ${q.company} ${q.contactName || ''} 귀중`,
      `• 견적일자: ${formatKoreanDate(q.issueDate) || q.issueDate}`,
      `• 견적제목: ${q.title}`,
      toNum(q.discount) > 0 ? `• 추가 할인: ${q.discountPercent ? `${q.discountPercent}% ` : ''}(-₩${toNum(q.discount).toLocaleString('ko-KR')} 자동 차감)` : '',
      `• 견적금액: ${numberToKoreanWon(total)} 원 정 (₩${total.toLocaleString('ko-KR')}) [VAT포함]`,
      q.adPeriod ? `• 송출기간: ${q.adPeriod}` : '',
      '',
      '■ 세부 내역',
      ...(q.items || []).map((it) => {
        const amt = toNum(it.amount !== undefined ? it.amount : (toNum(it.qty || 1) * toNum(it.unitPrice || 0)));
        const head = [it.branch, it.name, it.spec, it.period].filter(Boolean).join(' / ');
        return `· ${head || it.note || '항목'}: ${amt.toLocaleString('ko-KR')}원 ${it.note ? '(' + it.note + ')' : ''}`;
      }),
      '',
      q.notes ? `■ 비고사항\n${q.notes}` : '',
      ...propSection,
      '',
      `${agencyName} | 사업자번호 ${s.businessNumber || '688-25-02102'}`,
      `주소: ${s.address || '서울시 도봉구 도봉로 152가길 54, 3층'}`,
      `연락처: ${s.phone || '1566-5872 / 010-3170-0072'} | 이메일: ${s.email || state.cloudUser?.email || ''}`
    ].filter((v) => v !== undefined && v !== null).join('\n');
  }

  function openQuotePreviewModal(quoteId) {
    const origQ = (state.db.quotes || []).find((x) => x.id === quoteId);
    if (!origQ) return;
    const baseItems = JSON.parse(JSON.stringify(origQ.items || []));
    const baseSub = baseItems.reduce((sum, it) => sum + toNum(it.amount !== undefined ? it.amount : (toNum(it.qty || 1) * toNum(it.unitPrice || 0))), 0);
    let selMonths = 0; // 0 = 기존 견적 유지
    let isCustomPreviewPeriod = false;
    let customPreviewPeriodText = '';
    let discPct = Number(origQ.discountPercent || 0);
    if (!discPct && toNum(origQ.discount) > 0 && baseSub > 0) {
      discPct = Math.round((toNum(origQ.discount) / baseSub) * 1000) / 10;
    }

    const computeActiveQuote = () => {
      const customLbl = isCustomPreviewPeriod ? customPreviewPeriodText.trim() : '';
      const items = baseItems.map((it) => {
        const copy = { ...it };
        if (selMonths > 0) {
          copy.period = customLbl || `${selMonths}개월`;
          const up = toNum(copy.unitPrice);
          const origAmt = toNum(copy.amount);
          const origM = (() => {
            const m = String(it.period || '').match(/(\d+(?:\.\d+)?)/);
            return m ? Math.max(0.5, Number(m[1])) : 1;
          })();
          if (up > 0) {
            copy.amount = Math.round(up * selMonths);
          } else if (origAmt > 0) {
            copy.amount = Math.round((origAmt / origM) * selMonths);
          }
        } else if (customLbl) {
          copy.period = customLbl;
        }
        return copy;
      });
      const sub = items.reduce((sum, it) => sum + toNum(it.amount !== undefined ? it.amount : (toNum(it.qty || 1) * toNum(it.unitPrice || 0))), 0);
      const pct = Math.min(100, Math.max(0, Number(discPct) || 0));
      const discAmt = Math.round(sub * (pct / 100));
      const finalTotal = Math.max(0, sub - discAmt);
      const supply = Math.round(finalTotal / 1.1);
      const vat = finalTotal - supply;
      return {
        ...origQ,
        items,
        adPeriod: customLbl || (selMonths > 0 ? `${selMonths}개월` : (origQ.adPeriod || '')),
        discount: discAmt,
        discountPercent: pct,
        supplyAmount: supply,
        vatAmount: vat,
        totalAmount: finalTotal
      };
    };

    let q = computeActiveQuote();
    const proposals = state.db.proposals || [];
    const adjustBoxHtml = `
      <div style="margin-bottom:12px;">
        <div class="qt-period-box" style="margin-top:0;">
          <div class="qt-subpanel-head">
            <span>📅 발송 전 기간(개월 수) 선택</span>
            <span style="font-size:11.5px;color:var(--text-muted);" id="pvPeriodHint">${selMonths > 0 ? `${selMonths}개월 적용 중` : '기존 견적 기간 유지'}</span>
          </div>
          <div class="qt-chip-row" id="pvMonthsChips">
            <button type="button" class="qt-chip-btn active" data-months="0">기존 유지</button>
            <button type="button" class="qt-chip-btn" data-months="1">1개월</button>
            <button type="button" class="qt-chip-btn" data-months="2">2개월</button>
            <button type="button" class="qt-chip-btn" data-months="3">3개월</button>
            <button type="button" class="qt-chip-btn" data-months="6">6개월</button>
            <button type="button" class="qt-chip-btn" data-months="12">12개월</button>
            <button type="button" class="qt-chip-btn" data-months="custom">기타</button>
          </div>
          <div id="pvMonthsCustomWrap" style="display:none;margin-top:8px;padding-top:8px;border-top:1px dashed var(--border);gap:8px;flex-wrap:wrap;align-items:center;">
            <div class="qt-inline-input-wrap" style="margin-left:0;">
              <span style="font-size:12px;color:var(--text-muted);">직접 입력:</span>
              <input type="number" class="input" id="pvMonthsCustom" min="0.5" max="60" step="0.5" placeholder="예: 4" style="width:76px;padding:4px 7px;text-align:right;" />
              <span>개월</span>
            </div>
            <input type="text" class="input" id="pvPeriodCustomText" style="flex:1;min-width:180px;padding:4px 8px;" placeholder="기간 표기 직접 입력 (선택 · 예: 2주, 45일, 2027.01~04)" />
          </div>
        </div>
        <div class="qt-discount-box">
          <div class="qt-subpanel-head">
            <span>💸 추가 할인 (%)</span>
            <span class="qt-discount-badge ${discPct > 0 ? 'has-discount' : ''}" id="pvDiscBadge"></span>
          </div>
          <div class="qt-chip-row" id="pvDiscChips">
            <button type="button" class="qt-chip-btn ${discPct === 0 ? 'active' : ''}" data-pct="0">0%</button>
            <button type="button" class="qt-chip-btn ${discPct === 5 ? 'active' : ''}" data-pct="5">5%</button>
            <button type="button" class="qt-chip-btn ${discPct === 10 ? 'active' : ''}" data-pct="10">10%</button>
            <button type="button" class="qt-chip-btn ${discPct === 15 ? 'active' : ''}" data-pct="15">15%</button>
            <button type="button" class="qt-chip-btn ${discPct === 20 ? 'active' : ''}" data-pct="20">20%</button>
            <div class="qt-inline-input-wrap">
              <input type="number" class="input" id="pvDiscPct" value="${esc(discPct)}" min="0" max="100" step="0.5" style="width:74px;padding:4px 7px;text-align:right;" />
              <span>%</span>
            </div>
          </div>
        </div>
      </div>
    `;
    const proposalBoxHtml = `
      <div style="margin-top:14px;padding:12px 14px;border:1px solid var(--border);border-radius:10px;background:var(--surface-alt);">
        <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;">
          <label style="display:flex;align-items:center;gap:7px;font-size:13px;font-weight:750;cursor:pointer;margin:0;">
            <input type="checkbox" id="chkAttachProposal" ${proposals.length ? '' : 'disabled'} />
            📎 제안서 첨부해서 발송하기
          </label>
          <button type="button" class="btn btn-sm" id="btnGoProposals">제안서 관리 (${proposals.length})</button>
        </div>
        ${proposals.length === 0 ? `
          <div style="font-size:12px;color:var(--text-muted);margin-top:6px;">
            등록된 제안서가 없습니다. 우측 <strong>[제안서 관리]</strong> 버튼으로 Google Drive에 제안서(PDF/PPT)를 추가하세요.
          </div>
        ` : `
          <div id="proposalSelectList" class="hidden" style="margin-top:10px;display:flex;flex-direction:column;gap:6px;">
            ${proposals.map((p, idx) => {
              const overLimit = p.fileSize > 15 * 1024 * 1024 || !p.driveFileId;
              return `
                <label style="display:flex;align-items:center;gap:8px;padding:7px 10px;border:1px solid var(--border);border-radius:8px;background:#fff;cursor:pointer;font-size:12.5px;">
                  <input type="checkbox" class="qt-prop-chk" value="${esc(p.id)}" ${idx === 0 ? 'checked' : ''} />
                  <span>${proposalFileIcon(p)}</span>
                  <span style="flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;"><strong>${esc(p.title || p.fileName)}</strong>${p.fileSize ? ` <span style="color:var(--text-muted);">(${formatBytesShort(p.fileSize)})</span>` : ''}</span>
                  <span class="badge ${overLimit ? 'badge-amber' : 'badge-emerald'}">${overLimit ? '링크 첨부' : '파일 첨부'}</span>
                </label>
              `;
            }).join('')}
          </div>
        `}
      </div>
    `;
    openModal({
      title: `견적서 미리보기 · 발송 (${q.quoteNumber})`,
      size: 'lg',
      bodyHtml: adjustBoxHtml + `<div id="qtPreviewDocWrap">${buildQuoteDocHtml(q)}</div>` + proposalBoxHtml,
      footerHtml: `
        <button class="btn btn-sm" id="btnQtPrint">🖨️ 인쇄 / PDF 저장</button>
        <button class="btn btn-sm" id="btnQtCopyMail">📋 메일 본문 복사</button>
        <button class="btn btn-sm" id="btnQtShare">📱 카톡·문자 공유</button>
        <button class="btn btn-sm" id="btnQtMail">✉️ 메일 앱 열기</button>
        <button class="btn btn-sm btn-primary" id="btnQtGmail">📨 Gmail 바로 발송</button>
        <button class="btn btn-sm btn-emerald" id="btnQtApprove">계약 전환</button>
      `,
      onMount: (box) => {
        const docWrap = box.querySelector('#qtPreviewDocWrap');
        const pvDiscBadge = box.querySelector('#pvDiscBadge');
        const pvPeriodHint = box.querySelector('#pvPeriodHint');
        const refreshPreviewDoc = () => {
          q = computeActiveQuote();
          if (docWrap) docWrap.innerHTML = buildQuoteDocHtml(q);
          if (pvPeriodHint) {
            if (isCustomPreviewPeriod) {
              const lbl = customPreviewPeriodText.trim() || (selMonths > 0 ? `${selMonths}개월` : '직접 입력');
              pvPeriodHint.textContent = `기타 직접 입력 적용 중 (${lbl})`;
            } else {
              pvPeriodHint.textContent = selMonths > 0 ? `${selMonths}개월 적용 중` : '기존 견적 기간 유지';
            }
          }
          if (pvDiscBadge) {
            if (q.discountPercent > 0) {
              pvDiscBadge.textContent = `${q.discountPercent}% 할인 (-₩${toNum(q.discount).toLocaleString('ko-KR')}) → 최종 ₩${toNum(q.totalAmount).toLocaleString('ko-KR')}`;
              pvDiscBadge.classList.add('has-discount');
            } else {
              pvDiscBadge.textContent = `할인 미적용 (0%) · 최종 ₩${toNum(q.totalAmount).toLocaleString('ko-KR')}`;
              pvDiscBadge.classList.remove('has-discount');
            }
          }
        };
        const persistAdjustedIfChanged = async () => {
          if (selMonths > 0 || customPreviewPeriodText.trim() || discPct !== Number(origQ.discountPercent || 0) || toNum(q.discount) !== toNum(origQ.discount) || toNum(q.totalAmount) !== toNum(origQ.totalAmount)) {
            await saveEntity('quotes', q);
          }
        };

        const pmChips = box.querySelectorAll('#pvMonthsChips .qt-chip-btn');
        const pmCustomWrap = box.querySelector('#pvMonthsCustomWrap');
        const pmCustom = box.querySelector('#pvMonthsCustom');
        const pmCustomText = box.querySelector('#pvPeriodCustomText');
        pmChips.forEach((btn) => {
          btn.onclick = () => {
            const val = btn.dataset.months;
            pmChips.forEach((b) => b.classList.toggle('active', b === btn));
            if (val === 'custom') {
              isCustomPreviewPeriod = true;
              if (pmCustomWrap) pmCustomWrap.style.display = 'flex';
              selMonths = Math.max(0, Math.min(60, Number(pmCustom?.value) || 0));
              setTimeout(() => pmCustom?.focus(), 30);
            } else {
              isCustomPreviewPeriod = false;
              if (pmCustomWrap) pmCustomWrap.style.display = 'none';
              selMonths = Number(val) || 0;
            }
            refreshPreviewDoc();
          };
        });
        if (pmCustom) {
          pmCustom.oninput = () => {
            selMonths = Math.max(0, Math.min(60, Number(pmCustom.value) || 0));
            refreshPreviewDoc();
          };
        }
        if (pmCustomText) {
          pmCustomText.oninput = () => {
            customPreviewPeriodText = pmCustomText.value || '';
            refreshPreviewDoc();
          };
        }

        const pdChips = box.querySelectorAll('#pvDiscChips .qt-chip-btn');
        const pdInp = box.querySelector('#pvDiscPct');
        pdChips.forEach((btn) => {
          btn.onclick = () => {
            discPct = Number(btn.dataset.pct) || 0;
            if (pdInp) pdInp.value = String(discPct);
            pdChips.forEach((b) => b.classList.toggle('active', b === btn));
            refreshPreviewDoc();
          };
        });
        if (pdInp) {
          pdInp.oninput = () => {
            discPct = Math.min(100, Math.max(0, Number(pdInp.value) || 0));
            pdChips.forEach((b) => b.classList.toggle('active', Number(b.dataset.pct) === discPct));
            refreshPreviewDoc();
          };
        }
        refreshPreviewDoc();

        const chkAttach = box.querySelector('#chkAttachProposal');
        const propListEl = box.querySelector('#proposalSelectList');
        if (chkAttach && propListEl) {
          propListEl.style.display = 'none';
          chkAttach.onchange = () => {
            propListEl.classList.toggle('hidden', !chkAttach.checked);
            propListEl.style.display = chkAttach.checked ? 'flex' : 'none';
          };
        }
        const getSelectedProposals = () => {
          if (!chkAttach || !chkAttach.checked) return [];
          const ids = Array.from(box.querySelectorAll('.qt-prop-chk:checked')).map((el) => el.value);
          return proposals.filter((p) => ids.includes(p.id));
        };
        box.querySelector('#btnGoProposals').onclick = () => {
          closeModal();
          state.quoteSubTab = 'proposals';
          navigate('quotes');
        };
        box.querySelector('#btnQtPrint').onclick = async () => {
          await persistAdjustedIfChanged();
          document.getElementById('printRoot').innerHTML = buildQuoteDocHtml(q);
          window.print();
        };
        box.querySelector('#btnQtCopyMail').onclick = async () => {
          await persistAdjustedIfChanged();
          const sel = getSelectedProposals();
          copyText(buildQuoteShareText(q, sel), sel.length ? '제안서 링크가 포함된 메일 본문을 복사했습니다!' : '메일 본문을 복사했습니다!');
        };
        box.querySelector('#btnQtShare').onclick = async () => {
          await persistAdjustedIfChanged();
          const sel = getSelectedProposals();
          const text = buildQuoteShareText(q, sel);
          if (navigator.share) {
            try {
              await navigator.share({ title: `${q.company} 견적서 (${q.quoteNumber})`, text });
              await markQuoteSent(q);
              return;
            } catch { /* user canceled */ }
          }
          copyText(text, '견적서 발송 문구를 복사했습니다. 카톡/문자에 붙여넣으세요!');
        };
        box.querySelector('#btnQtMail').onclick = async () => {
          await persistAdjustedIfChanged();
          const sel = getSelectedProposals();
          const agencyName = state.db.settings?.agencyName || '루미노미디어';
          const subject = encodeURIComponent(`[${agencyName}] ${q.company} ${q.title} 견적서 송부의 건 (${q.quoteNumber})`);
          const body = encodeURIComponent(buildQuoteShareText(q, sel));
          const to = encodeURIComponent(q.contactEmail || '');
          await markQuoteSent(q);
          window.location.href = `mailto:${to}?subject=${subject}&body=${body}`;
        };
        box.querySelector('#btnQtGmail').onclick = async () => {
          await persistAdjustedIfChanged();
          const s = state.db.settings || {};
          const agencyName = s.agencyName || '루미노미디어';
          const senderEmail = (s.email || state.cloudUser?.email || 'ktemplar@kakao.com').trim();
          const selProps = getSelectedProposals();
          let recipient = (q.contactEmail || '').trim();
          if (!recipient) {
            const asked = prompt('수신자 이메일 주소를 입력하세요:', '');
            if (!asked || !asked.trim()) return;
            recipient = asked.trim();
            q.contactEmail = recipient;
            await saveEntity('quotes', { ...q, contactEmail: recipient });
          }
          if (!window.LuminosGmail?.isConnected()) {
            if (!window.LuminosGCal?.getClientId()) {
              toast('설정 탭에서 Google OAuth 클라이언트 ID를 먼저 연결해 주세요.', 'warn');
              return;
            }
            const ok = confirm('Gmail 발송 권한 연결이 필요합니다.\n지금 구글 계정 권한을 연결할까요? (캘린더·드라이브·Gmail 통합)');
            if (!ok) return;
            try {
              await window.LuminosGCal.connect();
            } catch (err) {
              toast('구글 권한 연결 실패: ' + err.message, 'error');
              return;
            }
            if (!window.LuminosGmail?.isConnected()) {
              toast('Gmail 발송 권한이 포함되지 않았습니다. Gmail API 사용 설정 후 다시 연결해 주세요.', 'warn');
              return;
            }
          }
          const btn = box.querySelector('#btnQtGmail');
          const origTxt = btn.textContent;
          btn.disabled = true;
          btn.textContent = selProps.length ? '제안서 준비 중…' : '발송 중…';
          try {
            const attachments = [];
            const linkProposals = [];
            let totalBytes = 0;
            for (const p of selProps) {
              if (p.driveFileId && window.LuminosGDrive?.isConnected() && (totalBytes + Number(p.fileSize || 0) <= 15 * 1024 * 1024)) {
                try {
                  btn.textContent = `첨부 준비 (${p.title || p.fileName})…`;
                  const blob = await window.LuminosGDrive.downloadFileBlob(p.driveFileId);
                  if (totalBytes + blob.size <= 15 * 1024 * 1024) {
                    const base64 = await blobToBase64Raw(blob);
                    attachments.push({
                      filename: p.fileName || (p.title + '.pdf'),
                      mimeType: p.mimeType || blob.type || 'application/octet-stream',
                      base64
                    });
                    totalBytes += blob.size;
                    continue;
                  }
                } catch { /* fallback to Drive link */ }
              }
              if (p.driveUrl) linkProposals.push(p);
            }
            btn.textContent = '발송 중…';
            const subject = `[${agencyName}] ${q.company} ${q.title} 견적서 송부의 건 (${q.quoteNumber})`;
            const bodyText = buildQuoteShareText(q, linkProposals);
            await window.LuminosGmail.sendMail({
              to: recipient,
              subject,
              bodyText,
              fromName: agencyName,
              fromEmail: senderEmail,
              replyTo: senderEmail,
              attachments
            });
            await markQuoteSent(q);
            const propSummary = [];
            if (attachments.length) propSummary.push(`파일 첨부 ${attachments.length}건`);
            if (linkProposals.length) propSummary.push(`링크 첨부 ${linkProposals.length}건`);
            toast(`Gmail 발송 완료! (${recipient}${propSummary.length ? ' · 제안서 ' + propSummary.join(', ') : ''})`, 'success');
          } catch (err) {
            toast('Gmail 발송 실패: ' + err.message, 'error');
          } finally {
            btn.disabled = false;
            btn.textContent = origTxt;
          }
        };
        box.querySelector('#btnQtApprove').onclick = async () => {
          await persistAdjustedIfChanged();
          closeModal();
          await convertQuoteToContractDraft(q);
        };
      }
    });
  }

  async function markQuoteSent(q) {
    if (q.status === 'draft') {
      await saveEntity('quotes', { ...q, status: 'sent', sentAt: new Date().toISOString() });
      const lead = (state.db.leads || []).find((l) => l.id === q.leadId);
      if (lead && (lead.stage === 'new' || lead.stage === 'meeting')) {
        await saveEntity('leads', { ...lead, stage: 'quoted' });
      }
      toast('견적서 상태를 [발송 완료]로 변경했습니다.', 'success');
    }
  }

  async function convertQuoteToContractDraft(q) {
    await saveEntity('quotes', { ...q, status: 'approved' });
    const periodParts = (q.adPeriod || '').split('~').map((s) => s.trim());
    state.ocrDraft = {
      filename: '견적서 전환',
      sourceLabel: `견적서 ${q.quoteNumber}에서 전환됨`,
      fields: {
        contractNumber: `C-${new Date().getFullYear()}-${String((state.db.contracts || []).length + 1).padStart(3, '0')}`,
        title: q.title,
        clientCompany: q.company,
        businessNumber: '',
        contactName: q.contactName,
        contactPhone: q.contactPhone,
        contactEmail: q.contactEmail,
        mediaChannels: ['메타 광고', '네이버 검색광고'],
        signedDate: todayStr(),
        startDate: /^\d{4}-\d{2}-\d{2}$/.test(periodParts[0]) ? periodParts[0] : addDays(todayStr(), 3),
        endDate: /^\d{4}-\d{2}-\d{2}$/.test(periodParts[1]) ? periodParts[1] : addDays(todayStr(), 33),
        supplyAmount: q.supplyAmount,
        vatAmount: q.vatAmount,
        totalAmount: q.totalAmount,
        paymentTerms: q.paymentTerms,
        paymentSchedule: [],
        quoteId: q.id,
        leadId: q.leadId
      }
    };
    navigate('contracts');
    toast('견적서 내용을 계약서 등록 폼으로 불러왔습니다. 계약서 이미지 첨부 후 저장하세요!', 'success');
  }

  // ---------- Contract OCR Workflow ----------
  async function handleContractFile(file) {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = async (ev) => {
      const dataUrl = ev.target.result;
      state.ocrDraft = {
        ...(state.ocrDraft || {}),
        filename: file.name,
        dataUrl,
        previewUrl: dataUrl,
        sourceLabel: '이미지 업로드 중…',
        fields: state.ocrDraft?.fields || {}
      };
      render();
      await runContractUploadAndOcr(dataUrl, file.name);
    };
    reader.readAsDataURL(file);
  }

  async function runContractUploadAndOcr(dataUrl, filename) {
    const statusEl = document.getElementById('ocrStatusMsg');
    const setMsg = (m) => { if (statusEl) statusEl.textContent = m; };

    try {
      let driveUrl = '';
      if (window.LuminosGDrive && window.LuminosGDrive.isConnected()) {
        setMsg('계약서 이미지를 Google Drive에 저장 중…');
        const uploaded = await uploadImage(dataUrl, filename);
        driveUrl = uploaded.url || '';
        state.ocrDraft.uploadedUrl = driveUrl;
        state.ocrDraft.previewUrl = dataUrl;
      } else {
        setMsg('텍스트만 추출 중… (Google Drive 미연결 → 이미지 미저장)');
        state.ocrDraft.uploadedUrl = '';
        state.ocrDraft.previewUrl = dataUrl;
      }

      setMsg('계약서 내용 자동 추출 중…');
      let ocrResp = { ok: false };
      const browserGeminiKey = getBrowserGeminiKey();
      if (browserGeminiKey) {
        try {
          setMsg('Gemini AI가 계약서 내용을 정밀 분석 중…');
          const extracted = await runGeminiContractOcrDirect(dataUrl, browserGeminiKey);
          ocrResp = { ok: true, data: extracted };
        } catch (err) {
          toast('Gemini AI 추출 오류: ' + err.message + ' (브라우저 OCR로 대체 시도)', 'warn');
        }
      } else if (!state.cloudMode && isLocalOrigin()) {
        try {
          ocrResp = await api('/api/ocr', {
            method: 'POST',
            body: JSON.stringify({ dataUrl })
          });
        } catch { ocrResp = { ok: false }; }
      }

      if (ocrResp.ok && ocrResp.data) {
        state.ocrDraft.fields = ocrResp.data;
        state.ocrDraft.sourceLabel = `Gemini AI 추출${driveUrl ? ' · Drive 저장' : ' · 텍스트만'}`;
        toast('AI가 계약서 내용을 자동으로 추출했습니다!' + (driveUrl ? ' (원본은 Google Drive 저장)' : ''), 'success');
        render();
        return;
      }

      // Fallback: Try browser Tesseract.js OCR if available online
      setMsg('브라우저 내 한글 OCR 시도 중…');
      try {
        const res = await window.AdFlowOCR.tryBrowserOcr(dataUrl, setMsg);
        if (res.parsed && (res.parsed.totalAmount > 0 || res.parsed.clientCompany || res.parsed.startDate)) {
          state.ocrDraft.fields = res.parsed;
          state.ocrDraft.sourceLabel = `브라우저 OCR${driveUrl ? ' · Drive 저장' : ' · 텍스트만'}`;
          toast('브라우저 OCR로 계약서 내용을 추출했습니다.' + (driveUrl ? ' (원본은 Google Drive 저장)' : ' (이미지 미저장)'), 'warn');
        } else {
          state.ocrDraft.sourceLabel = driveUrl ? 'Drive 저장 완료 (수동 확인)' : '텍스트 수동 입력 (이미지 미저장)';
          toast(driveUrl ? 'Google Drive 저장 완료! 우측 입력란에서 내용을 확인·보정해 주세요.' : '우측 입력란에 내용을 입력해 주세요. (Google Drive 연결 시 원본 저장 가능)', 'warn');
        }
      } catch {
        state.ocrDraft.sourceLabel = driveUrl ? 'Drive 저장 완료 (수동 입력)' : '수동 입력 모드 (이미지 미저장)';
        toast(driveUrl ? 'Google Drive에 원본이 저장되었습니다.' : 'Google Drive 미연결 상태라 이미지는 저장하지 않았습니다.', 'warn');
      }
      render();
    } catch (err) {
      setMsg('오류: ' + err.message);
      toast('처리 오류: ' + err.message, 'error');
    }
  }

  function buildInstallmentSplits(totalAmount, startDate, months, payDay) {
    totalAmount = toNum(totalAmount);
    months = Math.max(1, Math.min(36, toNum(months) || 1));
    payDay = Math.max(1, Math.min(31, toNum(payDay) || 15));
    if (totalAmount <= 0) return [];

    const base = startDate ? new Date(startDate + 'T00:00:00') : new Date();
    let startYear = base.getFullYear();
    let startMonth = base.getMonth();
    // If start date is already after the billing day in that month, start billing next month
    if (base.getDate() > payDay) {
      startMonth += 1;
    }

    const per = Math.floor(totalAmount / months);
    const remainder = totalAmount - per * months;
    const result = [];
    for (let i = 0; i < months; i++) {
      const target = new Date(startYear, startMonth + i, 1);
      const lastDay = new Date(target.getFullYear(), target.getMonth() + 1, 0).getDate();
      const dd = Math.min(payDay, lastDay);
      const dueDate = `${target.getFullYear()}-${String(target.getMonth() + 1).padStart(2, '0')}-${String(dd).padStart(2, '0')}`;
      result.push({
        label: `${i + 1}회차 (${i + 1}/${months}개월 할부)`,
        dueDate,
        amount: i === 0 ? per + remainder : per
      });
    }
    return result;
  }

  function parsePeriodMonths(contractPeriod, startDate, endDate) {
    const pTxt = String(contractPeriod || '').trim();
    const m = pTxt.match(/(\d+(?:\.\d+)?)\s*개월/);
    if (m) return Math.max(1, Math.round(Number(m[1])));
    if (/^\d+$/.test(pTxt)) return Math.max(1, Number(pTxt));
    if (startDate && endDate) {
      const days = Math.max(1, Math.round((new Date(endDate + 'T00:00:00') - new Date(startDate + 'T00:00:00')) / 86400000));
      return Math.max(1, Math.round(days / 30));
    }
    return 1;
  }

  function buildPaymentSplits(preset, totalAmount, startDate, endDate, extractedSchedule, instOpts = null) {
    totalAmount = toNum(totalAmount);
    if (totalAmount <= 0) return [];
    const s = startDate || todayStr();
    const e = endDate || addDays(s, 30);
    const mid = addDays(s, Math.max(1, Math.round((new Date(e + 'T00:00:00') - new Date(s + 'T00:00:00')) / 86400000 / 2)));

    if ((preset === 'auto' || preset === 'installment') && instOpts && instOpts.paymentType === '할부' && toNum(instOpts.months) >= 2) {
      return buildInstallmentSplits(totalAmount, s, instOpts.months, instOpts.day);
    }
    if (preset === 'monthly') {
      const months = Math.max(1, Math.min(36, toNum(instOpts?.months) || parsePeriodMonths(instOpts?.contractPeriod, s, e)));
      const baseDay = toNum(instOpts?.day) || (s ? Number(s.split('-')[2]) : 15) || 15;
      const base = new Date(s + 'T00:00:00');
      const per = Math.floor(totalAmount / months);
      const remainder = totalAmount - per * months;
      const out = [];
      for (let i = 0; i < months; i++) {
        const target = new Date(base.getFullYear(), base.getMonth() + i, 1);
        const lastDay = new Date(target.getFullYear(), target.getMonth() + 1, 0).getDate();
        const dd = Math.min(baseDay, lastDay);
        const dueDate = `${target.getFullYear()}-${String(target.getMonth() + 1).padStart(2, '0')}-${String(dd).padStart(2, '0')}`;
        out.push({
          label: `${i + 1}회차 월납 (${i + 1}/${months})`,
          dueDate,
          amount: i === 0 ? per + remainder : per
        });
      }
      return out;
    }
    if ((preset === 'auto' || preset === 'extracted') && Array.isArray(extractedSchedule) && extractedSchedule.length > 0) {
      return extractedSchedule;
    }
    if (preset === '100') {
      return [{ label: '일시불 (100%)', dueDate: s, amount: totalAmount }];
    }
    if (preset === '10-90') {
      const a1 = Math.round(totalAmount * 0.1);
      return [
        { label: '1차 계약금 (10%)', dueDate: s, amount: a1 },
        { label: '2차 잔금 (90%)', dueDate: e, amount: totalAmount - a1 }
      ];
    }
    if (preset === '40-30-30') {
      const a1 = Math.round(totalAmount * 0.4), a2 = Math.round(totalAmount * 0.3);
      return [
        { label: '1차 계약금 (40%)', dueDate: s, amount: a1 },
        { label: '2차 중도금 (30%)', dueDate: mid, amount: a2 },
        { label: '3차 잔금 (30%)', dueDate: e, amount: totalAmount - a1 - a2 }
      ];
    }
    if (preset === '30-40-30') {
      const a1 = Math.round(totalAmount * 0.3), a2 = Math.round(totalAmount * 0.4);
      return [
        { label: '1차 계약금 (30%)', dueDate: s, amount: a1 },
        { label: '2차 중도금 (40%)', dueDate: mid, amount: a2 },
        { label: '3차 잔금 (30%)', dueDate: e, amount: totalAmount - a1 - a2 }
      ];
    }
    // default 50-50
    const half = Math.round(totalAmount / 2);
    return [
      { label: '1차 선금 (50%)', dueDate: s, amount: half },
      { label: '2차 잔금 (50%)', dueDate: e, amount: totalAmount - half }
    ];
  }

  function openContractEditModal(c) {
    if (!c) return;
    const editMedia = Array.isArray(c.mediaAssets) ? c.mediaAssets.map((m) => ({ ...m })) : [];
    openModal({
      title: `계약 정보 수정 — ${c.clientCompany}`,
      bodyHtml: `
        <form id="ctrEditForm" class="form-grid">
          <div class="form-group">
            <label>계약일자</label>
            <input type="date" class="input" name="signedDate" value="${esc(c.signedDate || '')}" />
          </div>
          <div class="form-group">
            <label>광고주 상호명 *</label>
            <input class="input" name="clientCompany" required value="${esc(c.clientCompany || '')}" />
          </div>
          <div class="form-group">
            <label>사업자번호</label>
            <input class="input" name="businessNumber" value="${esc(c.businessNumber || '')}" />
          </div>
          <div class="form-group">
            <label>대표번호</label>
            <input class="input" name="companyPhone" value="${esc(c.companyPhone || '')}" />
          </div>
          <div class="form-group full">
            <label>주소</label>
            <input class="input" name="address" value="${esc(c.address || '')}" />
          </div>
          <div class="form-group full">
            <label>매체명 *</label>
            <input class="input" name="title" required value="${esc(c.title || '')}" />
          </div>
          <div class="form-group">
            <label>담당자명</label>
            <input class="input" name="contactName" value="${esc(c.contactName || '')}" />
          </div>
          <div class="form-group">
            <label>광고 시작일</label>
            <input type="date" class="input" name="startDate" value="${esc(c.startDate || '')}" />
          </div>
          <div class="form-group">
            <label>광고 종료일</label>
            <input type="date" class="input" name="endDate" value="${esc(c.endDate || '')}" />
          </div>
          <div class="form-group full">
            <label>계약기간</label>
            <input class="input" name="contractPeriod" list="ctrPeriodPresets" value="${esc(c.contractPeriod || '')}" placeholder="예: 1개월, 3개월, 6개월, 12개월, 14일" />
          </div>
          <div class="form-group">
            <label>월광고비 (VAT포함)</label>
            <input type="number" class="input" name="monthlyAmount" id="editCtrMonthly" value="${esc(c.monthlyAmount || c.totalAmount || 0)}" />
          </div>
          <div class="form-group">
            <label>제작비 (VAT포함)</label>
            <input type="number" class="input" name="productionCost" id="editCtrProduction" value="${esc(c.productionCost || 0)}" />
          </div>
          <div class="form-group full">
            <label>총 계약금액 (VAT포함)</label>
            <input type="number" class="input" name="totalAmount" id="editCtrTotal" value="${esc(c.totalAmount || 0)}" />
          </div>
          <div class="form-group">
            <label>수금 방식</label>
            <select class="select" name="paymentMethod">
              <option value="세금계산서" ${(c.paymentMethod || '세금계산서') === '세금계산서' ? 'selected' : ''}>세금계산서</option>
              <option value="카드 결제" ${c.paymentMethod === '카드 결제' ? 'selected' : ''}>카드 결제</option>
              <option value="기타" ${c.paymentMethod === '기타' ? 'selected' : ''}>기타</option>
            </select>
          </div>
          <div class="form-group">
            <label>결제 형태</label>
            <select class="select" name="paymentType" id="editCtrPayType">
              <option value="일시불" ${(c.paymentType || '일시불') !== '할부' ? 'selected' : ''}>일시불</option>
              <option value="할부" ${c.paymentType === '할부' ? 'selected' : ''}>할부</option>
            </select>
          </div>
          <div class="form-group full ${c.paymentType === '할부' ? '' : 'hidden'}" id="editCtrInstWrap">
            <div class="form-grid">
              <div class="form-group">
                <label>할부 개월 수</label>
                <input type="number" class="input" name="installmentMonths" min="2" max="36" value="${esc(c.installmentMonths || 3)}" />
              </div>
              <div class="form-group">
                <label>매월 결제일 (D일)</label>
                <input type="number" class="input" name="installmentDay" min="1" max="31" value="${esc(c.installmentDay || 15)}" />
              </div>
            </div>
          </div>
          <div class="form-group full">
            <label>결제 조건 메모</label>
            <input class="input" name="paymentTerms" value="${esc(c.paymentTerms || '')}" />
          </div>
          <div class="form-group full">
            <label>기타 사항</label>
            <textarea class="textarea" name="notes">${esc(c.notes || '')}</textarea>
          </div>
          <div class="form-group full">
            <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;margin-bottom:6px;">
              <label style="margin:0;">광고 영상 / 포스터 (Google Drive 전용)</label>
              <div style="display:flex;gap:6px;">
                <label class="btn btn-sm btn-primary" style="cursor:pointer;height:28px;padding:0 10px;">
                  ＋ 추가
                  <input type="file" id="editCtrMediaFile" accept="image/*,video/*" multiple style="display:none;" />
                </label>
                <button type="button" class="btn btn-sm" id="editCtrMediaLink" style="height:28px;">＋ 링크</button>
              </div>
            </div>
            <div id="editCtrMediaStatus" style="font-size:11.5px;font-weight:600;color:var(--primary);margin-bottom:4px;"></div>
            <div id="editCtrMediaList" style="display:flex;flex-direction:column;gap:6px;padding:8px;border:1px dashed var(--border);border-radius:8px;background:var(--surface-alt);">
              ${renderMediaAssetsRows(editMedia, 'data-edit-remove-media')}
            </div>
          </div>
        </form>
      `,
      footerHtml: `<button class="btn" id="mCancel">취소</button><button class="btn btn-primary" id="mSave">저장</button>`,
      onMount: (box) => {
        const pt = box.querySelector('#editCtrPayType');
        const wrap = box.querySelector('#editCtrInstWrap');
        pt.onchange = () => wrap.classList.toggle('hidden', pt.value !== '할부');

        const em = box.querySelector('#editCtrMonthly');
        const ep = box.querySelector('#editCtrProduction');
        const et = box.querySelector('#editCtrTotal');
        const ePer = box.querySelector('[name="contractPeriod"]');
        const syncEditTotal = () => {
          const mAmt = toNum(em?.value);
          const pAmt = toNum(ep?.value);
          if (mAmt <= 0 && pAmt <= 0) return;
          const months = parsePeriodMonths(ePer?.value, box.querySelector('[name="startDate"]')?.value, box.querySelector('[name="endDate"]')?.value);
          if (et) et.value = Math.round(mAmt * months + pAmt);
        };
        if (em) em.oninput = syncEditTotal;
        if (ep) ep.oninput = syncEditTotal;
        if (ePer) ePer.oninput = syncEditTotal;

        const mediaListEl = box.querySelector('#editCtrMediaList');
        const mediaStatusEl = box.querySelector('#editCtrMediaStatus');
        const refreshEditMedia = () => {
          mediaListEl.innerHTML = renderMediaAssetsRows(editMedia, 'data-edit-remove-media');
          mediaListEl.querySelectorAll('[data-edit-remove-media]').forEach((rb) => {
            rb.onclick = () => {
              editMedia.splice(Number(rb.dataset.editRemoveMedia), 1);
              refreshEditMedia();
            };
          });
        };
        refreshEditMedia();
        const mf = box.querySelector('#editCtrMediaFile');
        if (mf) {
          mf.onchange = async (ev) => {
            const added = await uploadMediaFilesToDrive(ev.target.files, (m) => { if (mediaStatusEl) mediaStatusEl.textContent = m; });
            editMedia.push(...added);
            mf.value = '';
            refreshEditMedia();
          };
        }
        const ml = box.querySelector('#editCtrMediaLink');
        if (ml) ml.onclick = () => promptAddMediaLink(editMedia, refreshEditMedia);

        box.querySelector('#mCancel').onclick = closeModal;
        box.querySelector('#mSave').onclick = async () => {
          const form = box.querySelector('#ctrEditForm');
          if (!form.reportValidity()) return;
          const fd = new FormData(form);
          const total = toNum(fd.get('totalAmount'));
          const monthlyAmount = toNum(fd.get('monthlyAmount'));
          const productionCost = toNum(fd.get('productionCost'));
          const supply = Math.round(total / 1.1);
          const paymentType = fd.get('paymentType');
          await saveEntity('contracts', {
            ...c,
            signedDate: fd.get('signedDate') || '',
            clientCompany: fd.get('clientCompany').trim(),
            title: fd.get('title').trim(),
            businessNumber: fd.get('businessNumber').trim(),
            address: (fd.get('address') || '').trim(),
            companyPhone: (fd.get('companyPhone') || '').trim(),
            contactName: fd.get('contactName').trim(),
            startDate: fd.get('startDate'),
            endDate: fd.get('endDate'),
            contractPeriod: (fd.get('contractPeriod') || '').trim(),
            monthlyAmount,
            productionCost,
            supplyAmount: supply,
            vatAmount: total - supply,
            totalAmount: total,
            paymentMethod: fd.get('paymentMethod'),
            paymentType,
            installmentMonths: paymentType === '할부' ? Math.max(2, toNum(fd.get('installmentMonths')) || 3) : 0,
            installmentDay: paymentType === '할부' ? Math.max(1, Math.min(31, toNum(fd.get('installmentDay')) || 15)) : 0,
            paymentTerms: fd.get('paymentTerms').trim(),
            notes: fd.get('notes').trim(),
            mediaAssets: editMedia
          });
          closeModal();
          toast('계약 정보를 수정했습니다.', 'success');
        };
      }
    });
  }

  // ---------- Modals: Campaigns ----------
  function openCampaignModal(existing = null) {
    const c = existing || {
      id: uid('cmp'),
      clientCompany: '',
      name: '',
      channels: ['메타 광고'],
      startDate: todayStr(),
      endDate: addDays(todayStr(), 30),
      budget: 5000000,
      alertDaysBefore: state.db.settings?.defaultAlertDays ?? 7,
      owner: state.db.settings?.ceoName ? state.db.settings.ceoName + ' AE' : '',
      status: 'active',
      notes: ''
    };
    openModal({
      title: existing ? '광고 캠페인 수정' : '새 광고 캠페인 등록',
      bodyHtml: `
        <form id="cmpForm" class="form-grid">
          <div class="form-group">
            <label>광고주 *</label>
            <input class="input" name="clientCompany" required value="${esc(c.clientCompany)}" />
          </div>
          <div class="form-group">
            <label>상태</label>
            <select class="select" name="status">
              <option value="active" ${c.status === 'active' ? 'selected' : ''}>집행 중</option>
              <option value="paused" ${c.status === 'paused' ? 'selected' : ''}>일시중지</option>
              <option value="renewed" ${c.status === 'renewed' ? 'selected' : ''}>재계약 완료</option>
              <option value="ended" ${c.status === 'ended' ? 'selected' : ''}>종료</option>
            </select>
          </div>
          <div class="form-group full">
            <label>캠페인명 *</label>
            <input class="input" name="name" required value="${esc(c.name)}" />
          </div>
          <div class="form-group">
            <label>시작일</label>
            <input type="date" class="input" name="startDate" value="${esc(c.startDate)}" />
          </div>
          <div class="form-group">
            <label>종료일 *</label>
            <input type="date" class="input" name="endDate" required value="${esc(c.endDate)}" />
          </div>
          <div class="form-group">
            <label>예산 (원)</label>
            <input type="number" class="input" name="budget" value="${esc(c.budget)}" />
          </div>
          <div class="form-group">
            <label>종료 전 알림 기준 (일 전)</label>
            <input type="number" class="input" name="alertDaysBefore" value="${esc(c.alertDaysBefore)}" min="1" max="60" />
          </div>
          <div class="form-group">
            <label>집행 매체 (쉼표 구분)</label>
            <input class="input" name="channels" value="${esc((c.channels || []).join(', '))}" />
          </div>
          <div class="form-group">
            <label>담당 AE</label>
            <input class="input" name="owner" value="${esc(c.owner || '')}" />
          </div>
          <div class="form-group full">
            <label>메모</label>
            <textarea class="textarea" name="notes">${esc(c.notes || '')}</textarea>
          </div>
        </form>
      `,
      footerHtml: `<button class="btn" id="mCancel">취소</button><button class="btn btn-primary" id="mSave">저장</button>`,
      onMount: (box) => {
        box.querySelector('#mCancel').onclick = closeModal;
        box.querySelector('#mSave').onclick = async () => {
          const form = box.querySelector('#cmpForm');
          if (!form.reportValidity()) return;
          const fd = new FormData(form);
          await saveEntity('campaigns', {
            ...c,
            clientCompany: fd.get('clientCompany').trim(),
            name: fd.get('name').trim(),
            status: fd.get('status'),
            startDate: fd.get('startDate'),
            endDate: fd.get('endDate'),
            budget: toNum(fd.get('budget')),
            alertDaysBefore: Math.max(1, toNum(fd.get('alertDaysBefore'))),
            channels: fd.get('channels').split(',').map((s) => s.trim()).filter(Boolean),
            owner: fd.get('owner').trim(),
            notes: fd.get('notes').trim()
          });
          closeModal();
          toast('캠페인을 저장했습니다.', 'success');
        };
      }
    });
  }

  function openExtendCampaignModal(cmpId) {
    const c = (state.db.campaigns || []).find((x) => x.id === cmpId);
    if (!c) return;
    openModal({
      title: `광고 집행 기간 연장 — ${c.clientCompany}`,
      size: 'sm',
      bodyHtml: `
        <form id="extForm" class="stack">
          <div style="font-size:13px;color:var(--text-secondary);">현재 종료일: <strong>${esc(c.endDate)}</strong></div>
          <div style="display:flex;gap:6px;">
            <button type="button" class="btn btn-sm btn-soft" data-add="30">+30일</button>
            <button type="button" class="btn btn-sm btn-soft" data-add="60">+60일</button>
            <button type="button" class="btn btn-sm btn-soft" data-add="90">+90일</button>
          </div>
          <div class="form-group">
            <label>새 종료일</label>
            <input type="date" class="input" name="newEndDate" id="newEndDateInput" value="${addDays(c.endDate, 30)}" />
          </div>
          <div class="form-group">
            <label>연장 추가 수금 금액 (원, 0이면 미추가)</label>
            <input type="number" class="input" name="extraAmount" value="0" />
          </div>
        </form>
      `,
      footerHtml: `<button class="btn" id="mCancel">취소</button><button class="btn btn-primary" id="mSave">연장 적용</button>`,
      onMount: (box) => {
        const inp = box.querySelector('#newEndDateInput');
        box.querySelectorAll('[data-add]').forEach((b) => {
          b.onclick = () => { inp.value = addDays(c.endDate, Number(b.dataset.add)); };
        });
        box.querySelector('#mCancel').onclick = closeModal;
        box.querySelector('#mSave').onclick = async () => {
          const newEnd = inp.value;
          const extra = toNum(box.querySelector('[name="extraAmount"]').value);
          await saveEntity('campaigns', { ...c, endDate: newEnd, status: 'active' });
          if (extra > 0) {
            await saveEntity('payments', {
              id: uid('pay'),
              contractId: c.contractId || '',
              clientCompany: c.clientCompany,
              contractTitle: c.name + ' (연장)',
              label: '연장 집행 대금',
              dueDate: todayStr(),
              amount: extra,
              status: 'pending',
              paidDate: '',
              taxInvoiceIssued: false,
              method: '계좌이체',
              notes: `${c.endDate} → ${newEnd} 연장`
            });
          }
          closeModal();
          toast(`집행 종료일이 ${newEnd}로 연장되었습니다.`, 'success');
        };
      }
    });
  }

  // ---------- Modals: Payments ----------
  function openPaymentModal(existing = null) {
    const p = existing || {
      id: uid('pay'),
      contractId: '',
      clientCompany: '',
      contractTitle: '',
      label: '1차 선금',
      dueDate: todayStr(),
      amount: 0,
      status: 'pending',
      paidDate: '',
      taxInvoiceIssued: false,
      method: '계좌이체',
      notes: ''
    };
    openModal({
      title: existing ? '수금 일정 수정' : '새 수금 일정 등록',
      bodyHtml: `
        <form id="payForm" class="form-grid">
          <div class="form-group">
            <label>광고주 *</label>
            <input class="input" name="clientCompany" required value="${esc(p.clientCompany)}" />
          </div>
          <div class="form-group">
            <label>회차명 *</label>
            <input class="input" name="label" required value="${esc(p.label)}" placeholder="예: 1차 선금 (50%)" />
          </div>
          <div class="form-group full">
            <label>계약/캠페인명</label>
            <input class="input" name="contractTitle" value="${esc(p.contractTitle || '')}" />
          </div>
          <div class="form-group">
            <label>입금 예정일 *</label>
            <input type="date" class="input" name="dueDate" required value="${esc(p.dueDate)}" />
          </div>
          <div class="form-group">
            <label>금액 (원, VAT포함) *</label>
            <input type="number" class="input" name="amount" required value="${esc(p.amount)}" />
          </div>
          <div class="form-group">
            <label>결제 수단</label>
            <select class="select" name="method">
              ${['세금계산서', '카드 결제', '계좌이체', '법인카드', '현금영수증', '기타'].map((m) => `<option ${p.method === m ? 'selected' : ''}>${m}</option>`).join('')}
            </select>
          </div>
          <div class="form-group">
            <label>상태</label>
            <select class="select" name="status">
              <option value="pending" ${p.status !== 'paid' ? 'selected' : ''}>미수/예정</option>
              <option value="paid" ${p.status === 'paid' ? 'selected' : ''}>입금 완료</option>
            </select>
          </div>
          <div class="form-group full">
            <label style="display:flex;align-items:center;gap:6px;cursor:pointer;">
              <input type="checkbox" name="taxInvoiceIssued" ${p.taxInvoiceIssued ? 'checked' : ''} /> 세금계산서 발행 완료
            </label>
          </div>
          <div class="form-group full">
            <label>메모</label>
            <textarea class="textarea" name="notes">${esc(p.notes || '')}</textarea>
          </div>
        </form>
      `,
      footerHtml: `<button class="btn" id="mCancel">취소</button><button class="btn btn-primary" id="mSave">저장</button>`,
      onMount: (box) => {
        box.querySelector('#mCancel').onclick = closeModal;
        box.querySelector('#mSave').onclick = async () => {
          const form = box.querySelector('#payForm');
          if (!form.reportValidity()) return;
          const fd = new FormData(form);
          const status = fd.get('status');
          await saveEntity('payments', {
            ...p,
            clientCompany: fd.get('clientCompany').trim(),
            label: fd.get('label').trim(),
            contractTitle: fd.get('contractTitle').trim(),
            dueDate: fd.get('dueDate'),
            amount: toNum(fd.get('amount')),
            method: fd.get('method'),
            status,
            paidDate: status === 'paid' ? (p.paidDate || todayStr()) : '',
            taxInvoiceIssued: Boolean(fd.get('taxInvoiceIssued')),
            notes: fd.get('notes').trim()
          });
          closeModal();
          toast('수금 일정을 저장했습니다.', 'success');
        };
      }
    });
  }

  function openSplitPaymentModal(contractId) {
    const c = (state.db.contracts || []).find((x) => x.id === contractId);
    if (!c) return;
    const isInst = c.paymentType === '할부';
    openModal({
      title: `수금 분할 스케줄 생성 — ${c.clientCompany}`,
      size: 'sm',
      bodyHtml: `
        <div class="stack">
          <div style="font-size:13px;color:var(--text-secondary);">총 계약금액: <strong>${won(c.totalAmount)}</strong><br/>기간: ${esc(c.startDate)} ~ ${esc(c.endDate)}</div>
          <div class="form-group">
            <label>수금 방식</label>
            <select class="select" id="splitPayMethod">
              <option value="세금계산서" ${(c.paymentMethod || '세금계산서') === '세금계산서' ? 'selected' : ''}>세금계산서</option>
              <option value="카드 결제" ${c.paymentMethod === '카드 결제' ? 'selected' : ''}>카드 결제</option>
              <option value="기타" ${c.paymentMethod === '기타' ? 'selected' : ''}>기타</option>
            </select>
          </div>
          <div class="form-group">
            <label>분할 방식</label>
            <select class="select" id="splitMode">
              <option value="monthly" ${!isInst ? 'selected' : ''}>월납</option>
              <option value="10-90">계약금 10% / 잔금 90%</option>
              <option value="100">일시불 (100%)</option>
              <option value="installment" ${isInst ? 'selected' : ''}>월 할부 분할</option>
              <option value="50-50">선금 50% / 잔금 50%</option>
              <option value="40-30-30">계약금 40% / 중도금 30% / 잔금 30%</option>
              <option value="30-40-30">계약금 30% / 중도금 40% / 잔금 30%</option>
            </select>
          </div>
          <div class="form-grid" id="splitInstBox">
            <div class="form-group">
              <label>개월 수 (월납/할부)</label>
              <input type="number" class="input" id="splitInstMonths" min="1" max="36" value="${esc(c.installmentMonths || parsePeriodMonths(c.contractPeriod, c.startDate, c.endDate) || 3)}" />
            </div>
            <div class="form-group">
              <label>매월 결제일 (D일)</label>
              <input type="number" class="input" id="splitInstDay" min="1" max="31" value="${esc(c.installmentDay || (c.startDate ? Number(c.startDate.split('-')[2]) : 15) || 15)}" />
            </div>
          </div>
        </div>
      `,
      footerHtml: `<button class="btn" id="mCancel">취소</button><button class="btn btn-primary" id="mSave">스케줄 추가</button>`,
      onMount: (box) => {
        const modeSel = box.querySelector('#splitMode');
        const instBox = box.querySelector('#splitInstBox');
        const syncBox = () => instBox.classList.toggle('hidden', modeSel.value !== 'installment' && modeSel.value !== 'monthly');
        syncBox();
        modeSel.onchange = syncBox;
        box.querySelector('#mCancel').onclick = closeModal;
        box.querySelector('#mSave').onclick = async () => {
          const mode = modeSel.value;
          const method = box.querySelector('#splitPayMethod').value;
          const instOpts = (mode === 'installment' || mode === 'monthly')
            ? {
                paymentType: mode === 'installment' ? '할부' : '월납',
                months: toNum(box.querySelector('#splitInstMonths').value) || parsePeriodMonths(c.contractPeriod, c.startDate, c.endDate),
                day: toNum(box.querySelector('#splitInstDay').value) || 15,
                contractPeriod: c.contractPeriod
              }
            : null;
          const splits = buildPaymentSplits(mode, c.totalAmount, c.startDate, c.endDate, [], instOpts);
          for (const sp of splits) {
            await saveEntity('payments', {
              id: uid('pay'),
              contractId: c.id,
              clientCompany: c.clientCompany,
              contractTitle: c.title,
              label: sp.label,
              dueDate: sp.dueDate,
              amount: sp.amount,
              status: 'pending',
              paidDate: '',
              taxInvoiceIssued: false,
              method,
              notes: ''
            });
          }
          closeModal();
          if (splits[0]?.dueDate) {
            state.paymentViewAll = false;
            state.paymentMonth = splits[0].dueDate.slice(0, 7);
            state.paymentDate = '';
          }
          toast(`${splits.length}개의 수금 일정이 생성되었습니다.`, 'success');
          navigate('payments');
        };
      }
    });
  }

  function exportPaymentsCsv() {
    const header = ['광고주', '계약명', '회차', '입금예정일', '금액', '상태', '입금일', '세금계산서', '결제수단', '메모'];
    const rows = (state.db.payments || []).map((p) => [
      p.clientCompany, p.contractTitle || '', p.label, p.dueDate, p.amount,
      p.status === 'paid' ? '완료' : (daysUntil(p.dueDate) < 0 ? '연체' : '예정'),
      p.paidDate || '', p.taxInvoiceIssued ? '발행' : '미발행', p.method || '', p.notes || ''
    ].map((v) => `"${String(v ?? '').replace(/"/g, '""')}"`).join(','));
    const csv = '\uFEFF' + [header.join(','), ...rows].join('\r\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `adflow_수금스케줄_${todayStr()}.csv`;
    a.click();
    toast('엑셀 호환 CSV 파일을 내려받았습니다.', 'success');
  }

  // ---------- Event Binding inside View ----------
  function bindViewEvents() {
    const root = document.getElementById('viewContainer');

    root.querySelectorAll('[data-goto-mtg-date]').forEach((el) => {
      el.onclick = () => {
        const dt = el.dataset.gotoMtgDate || todayStr();
        state.meetingSubTab = 'list';
        state.meetingMonth = dt.slice(0, 7);
        state.meetingDate = dt === todayStr() ? '' : dt;
        navigate('meetings');
      };
    });
    root.querySelectorAll('[data-goto]').forEach((el) => {
      el.onclick = () => navigate(el.dataset.goto);
    });
    root.querySelectorAll('[data-pipe-stage]').forEach((el) => {
      el.onclick = () => { state.leadStageFilter = el.dataset.pipeStage; navigate('leads'); };
    });
    root.querySelectorAll('[data-lead-filter]').forEach((el) => {
      el.onclick = () => { state.leadStageFilter = el.dataset.leadFilter; render(); };
    });
    root.querySelectorAll('[data-mtg-subtab]').forEach((el) => {
      el.onclick = () => {
        state.meetingSubTab = el.dataset.mtgSubtab;
        render();
      };
    });
    root.querySelectorAll('[data-admin-filter]').forEach((el) => {
      el.onclick = () => {
        state.adminFilter = el.dataset.adminFilter;
        render();
      };
    });
    root.querySelectorAll('[data-quote-subtab]').forEach((el) => {
      el.onclick = () => {
        state.quoteSubTab = el.dataset.quoteSubtab;
        syncTabSearchBar();
        render();
      };
    });
    root.querySelectorAll('[data-quote-filter]').forEach((el) => {
      el.onclick = () => { state.quoteStatusFilter = el.dataset.quoteFilter; render(); };
    });
    root.querySelectorAll('[data-cmp-filter]').forEach((el) => {
      el.onclick = () => { state.campaignFilter = el.dataset.cmpFilter; render(); };
    });
    root.querySelectorAll('[data-pay-filter]').forEach((el) => {
      el.onclick = () => { state.paymentFilter = el.dataset.payFilter; render(); };
    });

    root.querySelectorAll('[data-action]').forEach((btn) => {
      btn.onclick = async () => {
        const act = btn.dataset.action;
        const id = btn.dataset.id;
        if (act === 'open-alerts') openAlertsModal();
        if (act === 'new-lead') openLeadModal();
        if (act === 'edit-lead') openLeadModal((state.db.leads || []).find((x) => x.id === id));
        if (act === 'delete-lead') {
          if (confirm('이 광고주를 삭제하시겠습니까?')) { await deleteEntity('leads', id); toast('삭제되었습니다.'); }
        }
        if (act === 'go-lead-payments') {
          state.paymentViewAll = true;
          state.paymentDate = '';
          state.tabSearch.payments = btn.dataset.company || '';
          navigate('payments');
        }
        if (act === 'new-meeting') openMeetingModal();
        if (act === 'view-meetings') openLeadMeetingsModal(id);
        if (act === 'quote-from-lead') openQuoteModal(null, (state.db.leads || []).find((x) => x.id === id));
        if (act === 'clear-card-draft') { state.cardDraft = null; render(); }
        if (act === 'edit-card') openCardEditModal((state.db.business_cards || []).find((x) => x.id === id));
        if (act === 'open-setup-guide') openSetupGuideModal();
        if (act === 'open-quote-template') openQuoteTemplateModal();
        if (act === 'admin-refresh') {
          try {
            state.adminUsers = await window.AdFlowCloud.listAllProfiles();
            syncPermissionNav();
            render();
            toast('회원 목록을 새로고침했습니다.', 'success');
          } catch (err) {
            toast('목록 조회 실패: ' + err.message, 'error');
          }
        }
        if (act === 'admin-set-status') {
          const targetUid = btn.dataset.uid;
          const nextStatus = btn.dataset.status;
          try {
            await window.AdFlowCloud.updateUserProfile(targetUid, { status: nextStatus });
            state.adminUsers = await window.AdFlowCloud.listAllProfiles();
            syncPermissionNav();
            render();
            const label = nextStatus === 'approved' ? '승인 완료' : (nextStatus === 'rejected' ? '거절 처리' : '정지 처리');
            toast(`계정을 [${label}]했습니다.`, 'success');
          } catch (err) {
            toast('상태 변경 실패: ' + err.message, 'error');
          }
        }
        if (act === 'admin-save-user') {
          const targetUid = btn.dataset.uid;
          const card = btn.closest('[data-admin-card]');
          if (!card) return;
          const role = card.querySelector('[data-af="role"]')?.value || 'user';
          const notes = (card.querySelector('[data-af="notes"]')?.value || '').trim();
          const permissions = {};
          card.querySelectorAll('[data-perm]').forEach((chk) => {
            permissions[chk.dataset.perm] = chk.checked;
          });
          try {
            await window.AdFlowCloud.updateUserProfile(targetUid, { role, notes, permissions });
            state.adminUsers = await window.AdFlowCloud.listAllProfiles();
            syncPermissionNav();
            render();
            toast('권한 및 역할 설정을 저장했습니다!', 'success');
          } catch (err) {
            toast('권한 저장 실패: ' + err.message, 'error');
          }
        }
        if (act === 'delete-card') {
          if (confirm('이 명함 정보를 삭제하시겠습니까?')) { await deleteEntity('business_cards', id); toast('삭제되었습니다.'); }
        }
        if (act === 'add-proposal-link') {
          const url = prompt('제안서 Google Drive 공유 URL을 붙여넣으세요:');
          if (!url || !url.trim()) return;
          const titleVal = (document.getElementById('proposalTitleInput')?.value || '').trim();
          const notesVal = (document.getElementById('proposalNotesInput')?.value || '').trim();
          const title = titleVal || (prompt('제안서 표시 제목을 입력하세요:', '루미노미디어 제안서') || '').trim() || '루미노미디어 제안서';
          const cleanUrl = url.trim();
          const idMatch = cleanUrl.match(/\/d\/([a-zA-Z0-9_-]{10,})/);
          await saveEntity('proposals', {
            id: uid('prop'),
            title,
            fileName: title,
            mimeType: '',
            fileSize: 0,
            driveFileId: idMatch ? idMatch[1] : '',
            driveUrl: cleanUrl,
            storage: cleanUrl.includes('drive.google.com') ? 'gdrive' : 'link',
            notes: notesVal
          });
          toast('제안서 링크를 등록했습니다!', 'success');
        }
        if (act === 'delete-proposal') {
          if (confirm('이 제안서 항목을 목록에서 삭제하시겠습니까?\n(Google Drive 원본 파일은 유지됩니다.)')) {
            await deleteEntity('proposals', id);
            toast('제안서 항목을 삭제했습니다.');
          }
        }
        if (act === 'quote-from-card') {
          const c = (state.db.business_cards || []).find((x) => x.id === id);
          if (c) openQuoteModal(null, {
            id: '',
            company: c.company || '',
            contactName: [c.name, c.title].filter(Boolean).join(' '),
            phone: c.mobile || c.phone || '',
            email: c.email || ''
          });
        }
        if (act === 'new-quote') openQuoteModal();
        if (act === 'edit-quote') openQuoteModal((state.db.quotes || []).find((x) => x.id === id));
        if (act === 'preview-quote') openQuotePreviewModal(id);
        if (act === 'convert-quote') await convertQuoteToContractDraft((state.db.quotes || []).find((x) => x.id === id));
        if (act === 'delete-quote') {
          if (confirm('이 견적서를 삭제하시겠습니까?')) { await deleteEntity('quotes', id); toast('삭제되었습니다.'); }
        }
        if (act === 'new-campaign') openCampaignModal();
        if (act === 'edit-campaign') openCampaignModal((state.db.campaigns || []).find((x) => x.id === id));
        if (act === 'extend-campaign') openExtendCampaignModal(id);
        if (act === 'delete-campaign') {
          if (confirm('이 캠페인을 삭제하시겠습니까?')) { await deleteEntity('campaigns', id); toast('삭제되었습니다.'); }
        }
        if (act === 'test-browser-alert') triggerBrowserNotificationTest();
        if (act === 'toggle-morning-alarm') {
          const next = !isMorningAlarmEnabled();
          localStorage.setItem(MORNING_ALARM_KEY, next ? '1' : '0');
          if (window.LuminoAndroid && typeof window.LuminoAndroid.setMeetingAlarmEnabled === 'function') {
            window.LuminoAndroid.setMeetingAlarmEnabled(next);
            toast(next ? '안드로이드 오전 8시 미팅 알림을 켰습니다!' : '오전 8시 미팅 알림을 껐습니다.', next ? 'success' : 'default');
            render();
            return;
          }
          if (next && canUseNotifications() && Notification.permission !== 'granted') {
            const perm = await Notification.requestPermission();
            if (perm !== 'granted') {
              toast('브라우저 알림 권한을 허용해야 오전 8시 알림을 받을 수 있습니다.', 'warn');
            }
          }
          scheduleBrowserMorningTimer();
          toast(next ? '오전 8시 미팅 알림을 켰습니다! (방문 없는 날은 미발송)' : '오전 8시 미팅 알림을 껐습니다.', next ? 'success' : 'default');
          render();
        }
        if (act === 'test-morning-alarm') {
          if (window.LuminoAndroid && typeof window.LuminoAndroid.testNotification === 'function') {
            window.LuminoAndroid.testNotification();
            toast('안드로이드 테스트 알림을 발송했습니다.', 'success');
            return;
          }
          if (!canUseNotifications()) {
            toast('이 환경에서는 브라우저 알림을 지원하지 않습니다. APK v1.0.2를 설치해 주세요.', 'warn');
            return;
          }
          if (Notification.permission !== 'granted') {
            const perm = await Notification.requestPermission();
            if (perm !== 'granted') {
              toast('알림 권한이 차단되어 있습니다. 브라우저 설정에서 허용해 주세요.', 'warn');
              return;
            }
          }
          const sum = getTodayMeetingsSummary();
          const title = sum.count > 0 ? sum.title : '루미노미디어 오전 8시 알림 테스트';
          const body = sum.count > 0 ? sum.body : '오늘은 등록된 미팅이 없어 실제로는 푸시가 발송되지 않습니다.';
          await fireAppNotification(title, body);
          toast('테스트 알림을 보냈습니다!', 'success');
        }
        if (act === 'new-payment') openPaymentModal();
        if (act === 'edit-payment') openPaymentModal((state.db.payments || []).find((x) => x.id === id));
        if (act === 'delete-payment') {
          if (confirm('이 수금 일정을 삭제하시겠습니까?')) { await deleteEntity('payments', id); toast('삭제되었습니다.'); }
        }
        if (act === 'mark-paid') {
          const p = (state.db.payments || []).find((x) => x.id === id);
          if (p) { await saveEntity('payments', { ...p, status: 'paid', paidDate: todayStr() }); toast('입금 완료 처리했습니다!', 'success'); }
        }
        if (act === 'unmark-paid') {
          const p = (state.db.payments || []).find((x) => x.id === id);
          if (p) { await saveEntity('payments', { ...p, status: 'pending', paidDate: '' }); toast('미수 상태로 되돌렸습니다.'); }
        }
        if (act === 'toggle-tax') {
          const p = (state.db.payments || []).find((x) => x.id === id);
          if (p) { await saveEntity('payments', { ...p, taxInvoiceIssued: !p.taxInvoiceIssued }); toast(p.taxInvoiceIssued ? '미발행으로 변경' : '세금계산서 발행 완료로 표시', 'success'); }
        }
        if (act === 'export-payments-csv') exportPaymentsCsv();
        if (act === 'pay-prev-month') {
          state.paymentViewAll = false;
          state.paymentMonth = shiftYearMonth(state.paymentMonth || todayStr().slice(0, 7), -1);
          state.paymentDate = '';
          render();
        }
        if (act === 'pay-next-month') {
          state.paymentViewAll = false;
          state.paymentMonth = shiftYearMonth(state.paymentMonth || todayStr().slice(0, 7), 1);
          state.paymentDate = '';
          render();
        }
        if (act === 'pay-this-month') {
          state.paymentViewAll = false;
          state.paymentMonth = todayStr().slice(0, 7);
          state.paymentDate = '';
          render();
        }
        if (act === 'pay-mode-month') { state.paymentViewAll = false; render(); }
        if (act === 'pay-mode-all') { state.paymentViewAll = true; state.paymentDate = ''; render(); }
        if (act === 'toggle-pay-cal') { state.showPaymentCalendar = !state.showPaymentCalendar; render(); }
        if (act === 'clear-pay-date') { state.paymentDate = ''; render(); }
        if (act === 'edit-contract') openContractEditModal((state.db.contracts || []).find((x) => x.id === id));
        if (act === 'split-payment-for-contract') openSplitPaymentModal(id);
        if (act === 'delete-contract') {
          if (confirm('이 계약서를 삭제하시겠습니까?')) { await deleteEntity('contracts', id); toast('삭제되었습니다.'); }
        }
        if (act === 'view-contract-img') {
          openModal({
            title: btn.dataset.title || '계약서 원본',
            size: 'lg',
            bodyHtml: `<div style="text-align:center;"><img src="${esc(btn.dataset.url)}" style="max-width:100%;max-height:74vh;border-radius:8px;border:1px solid var(--border);" /></div>`
          });
        }
        if (act === 'demo-contract') {
          const sample = window.AdFlowOCR.generateSampleContract();
          state.ocrDraft = {
            filename: sample.filename,
            dataUrl: sample.dataUrl,
            previewUrl: sample.dataUrl,
            sourceLabel: '샘플 계약서 자동 추출 체험',
            fields: sample.extracted
          };
          // Upload sample image ONLY if Google Drive is connected (no web/DB blob storage)
          if (window.LuminosGDrive?.isConnected()) {
            try {
              const up = await uploadImage(sample.dataUrl, sample.filename);
              if (up.url) state.ocrDraft.uploadedUrl = up.url;
            } catch { /* ignore */ }
          }
          toast('샘플 계약서 내용 자동 추출 완료! 하단 저장 버튼을 눌러보세요.', 'success');
          render();
        }
        if (act === 'clear-ocr-draft') { state.ocrDraft = null; state.contractMediaDraft = []; render(); }
        if (act === 'run-ocr-again' && state.ocrDraft?.dataUrl) {
          await runContractUploadAndOcr(state.ocrDraft.dataUrl, state.ocrDraft.filename || 'contract.png');
        }
        if (act === 'open-in-chrome') {
          const target = 'https://cheol7272.github.io/adflow-crm/';
          if (window.LuminoAndroid && typeof window.LuminoAndroid.openExternalBrowser === 'function') {
            window.LuminoAndroid.openExternalBrowser(target);
          } else {
            copyText(target, '주소를 복사했습니다! APK v1.0.3 설치 후 바로 열리며, 지금은 크롬 앱 주소창에 붙여넣어 주세요.');
          }
        }
        if (act === 'copy-app-url') {
          copyText('https://cheol7272.github.io/adflow-crm/', '앱 주소를 복사했습니다! 크롬 브라우저에 붙여넣어 열어 주세요.');
        }
        if (act === 'copy-mobile-url') {
          copyText(state.serverInfo?.mobileUrl || window.location.origin, '스마트폰 접속 주소를 복사했습니다.');
        }
        if (act === 'save-gemini-key') {
          const key = (document.getElementById('geminiKeyInput')?.value || '').trim();
          if (!key) { toast('API 키를 입력해 주세요.', 'warn'); return; }
          localStorage.setItem('luminos_gemini_key', key);
          if (!state.cloudMode && isLocalOrigin()) {
            try {
              const resp = await api('/api/settings', { method: 'PUT', body: JSON.stringify({ geminiApiKey: key }) });
              state.db.hasGeminiKey = resp.hasGeminiKey;
              if (state.serverInfo) state.serverInfo.hasGeminiKey = resp.hasGeminiKey;
            } catch { /* browser key still saved */ }
          }
          toast('Gemini API 키가 저장되었습니다! 이제 계약서 AI OCR을 사용할 수 있습니다.', 'success');
          render();
        }
        if (act === 'clear-gemini-key') {
          localStorage.removeItem('luminos_gemini_key');
          if (!state.cloudMode && isLocalOrigin()) {
            try {
              await api('/api/settings', { method: 'PUT', body: JSON.stringify({ clearGeminiApiKey: true }) });
              state.db.hasGeminiKey = false;
              if (state.serverInfo) state.serverInfo.hasGeminiKey = false;
            } catch { /* ignore */ }
          }
          toast('API 키를 삭제했습니다.');
          render();
        }
        if (act === 'export-json-backup') {
          const blob = new Blob([JSON.stringify(state.db, null, 2)], { type: 'application/json' });
          const a = document.createElement('a');
          a.href = URL.createObjectURL(blob);
          a.download = `adflow_backup_${todayStr()}.json`;
          a.click();
          toast('JSON 백업을 내려받았습니다.', 'success');
        }
        if (act === 'reset-demo-data') {
          if (confirm('현재 데이터를 모두 지우고 샘플 데이터로 초기화하시겠습니까?')) {
            await api('/api/reset-demo', { method: 'POST' });
            await loadAll(true);
            toast('샘플 데이터로 초기화했습니다.', 'success');
          }
        }
        if (act === 'open-cloud-auth') openAuthModal();
        if (act === 'cloud-refresh') { await loadAll(true); toast('클라우드 데이터를 새로고침했습니다.', 'success'); }
        if (act === 'cloud-signout') {
          await window.AdFlowCloud.signOut();
          state.cloudMode = false;
          state.cloudUser = null;
          updateCloudButton();
          toast('로그아웃되었습니다.');
          await loadAll(true);
        }
        if (act === 'migrate-local-to-cloud') {
          try {
            const localDb = await api('/api/state');
            const res = await window.AdFlowCloud.migrateFromSnapshot(localDb);
            await loadAll(true);
            toast(`로컬 데이터 ${res.totalCount}건을 Supabase로 이관했습니다!`, 'success');
          } catch (err) {
            toast('이관 실패: ' + err.message, 'error');
          }
        }
        if (act === 'sample-meeting-text') {
          const sample = `지점명 : \n업체명 : \n담당자 : \n연락처 : \n방문시간 :\n참고사항 :`;
          const ta = document.getElementById('meetingPasteInput');
          if (ta) {
            ta.value = ta.value.trim() ? `${ta.value.trimEnd()}\n\n${sample}` : sample;
            focusMeetingPasteBottom();
          }
          toast('빈 미팅 양식을 입력창에 추가했습니다.', 'success');
        }
        if (act === 'parse-meeting-text') {
          const raw = document.getElementById('meetingPasteInput')?.value || '';
          if (!raw.trim()) { toast('분석할 미팅 텍스트를 붙여넣어 주세요.', 'warn'); return; }
          applyParsedMeetingInput(raw);
        }
        if (act === 'clear-meeting-draft') {
          state.meetingDraft = null;
          state.meetingMultiDraft = null;
          render();
        }
        if (act === 'save-multi-meetings') {
          const selected = (state.meetingMultiDraft || []).filter((it) => it.selected !== false);
          if (selected.length === 0) { toast('저장할 미팅을 선택해 주세요.', 'warn'); return; }
          const syncLead = Boolean(state.meetingMultiSyncLead);
          const firstDate = selected[0]?.visitDate || todayStr();

          // Clear draft before saves trigger render()
          state.meetingDraft = null;
          state.meetingMultiDraft = null;
          state.meetingSubTab = 'list';
          state.meetingMonth = firstDate.slice(0, 7);
          state.meetingDate = firstDate;

          let savedCount = 0;
          for (const it of selected) {
            const company = (it.company || it.branch || '미지정 업체').trim();
            const branch = (it.branch || '').trim();
            const contactName = (it.contactName || '').trim();
            const phone = (it.phone || '').trim();
            const visitDate = it.visitDate || todayStr();
            const visitTime = it.visitTime || '11:00';
            const notes = (it.notes || '').trim();
            const outcome = it.outcome || '예정';

            let leadId = '';
            if (syncLead && company) {
              const existing = (state.db.leads || []).find((l) => l.company === company);
              if (existing) {
                leadId = existing.id;
              } else {
                leadId = uid('lead');
                await saveEntity('leads', {
                  id: leadId,
                  company,
                  industry: '',
                  businessNumber: '',
                  contactName,
                  phone,
                  email: '',
                  stage: 'meeting',
                  source: branch ? `지점: ${branch}` : '미팅 일괄등록',
                  expectedBudget: 0,
                  channels: [],
                  owner: state.db.settings?.ceoName ? state.db.settings.ceoName + ' AE' : '',
                  nextActionDate: visitDate,
                  notes: notes ? `[${branch || '미팅'}] ${notes}` : '',
                  createdAt: new Date().toISOString()
                });
              }
            }

            const mtg = {
              id: uid('mtg'),
              leadId,
              company,
              branch,
              contactName,
              phone,
              date: `${visitDate} ${visitTime}`,
              type: '방문',
              attendees: [contactName, state.db.settings?.ceoName ? state.db.settings.ceoName + ' AE' : ''].filter(Boolean).join(', '),
              outcome,
              summary: notes || `방문 미팅 (${branch || company})`,
              notes,
              rawText: it.rawText || '',
              nextStep: outcome === '예정' ? `${branch ? branch + ' ' : ''}${company} 방문 미팅` : '',
              nextActionDate: visitDate
            };
            mtg.calendarUrl = buildGoogleCalendarUrl(mtg);
            await saveEntity('meetings', mtg);
            savedCount++;
          }
          toast(`미팅 ${savedCount}건을 모두 저장하고 입력창을 초기화했습니다!`, 'success');
        }
        if (act === 'mtg-prev-month') {
          state.meetingMonth = shiftYearMonth(state.meetingMonth || todayStr().slice(0, 7), -1);
          state.meetingDate = '';
          render();
        }
        if (act === 'mtg-next-month') {
          state.meetingMonth = shiftYearMonth(state.meetingMonth || todayStr().slice(0, 7), 1);
          state.meetingDate = '';
          render();
        }
        if (act === 'mtg-this-month') {
          state.meetingMonth = todayStr().slice(0, 7);
          state.meetingDate = '';
          render();
        }
        if (act === 'toggle-mtg-cal') { state.showMeetingCalendar = !state.showMeetingCalendar; render(); }
        if (act === 'clear-mtg-date') { state.meetingDate = ''; render(); }
        if (act === 'open-meeting-input') { state.meetingSubTab = 'input'; render(); }
        if (act === 'open-meeting-list') { state.meetingSubTab = 'list'; render(); }
        if (act === 'export-all-ics') exportMeetingsIcs(state.db.meetings || [], `adflow_meetings_${todayStr()}.ics`);
        if (act === 'export-one-ics') {
          const m = (state.db.meetings || []).find((x) => x.id === id);
          if (m) exportMeetingsIcs([m], `meeting_${m.company || 'event'}.ics`);
        }
        if (act === 'save-gcal-client-id') {
          const cid = (document.getElementById('gcalClientIdInput')?.value || '').trim();
          window.LuminosGCal.setClientId(cid);
          toast(cid ? 'Google OAuth 클라이언트 ID를 저장했습니다. 이제 연결 버튼을 누르세요!' : 'ID를 삭제했습니다.', 'success');
          render();
        }
        if (act === 'gcal-connect-quick') {
          if (window.LuminosGCal?.isAndroidWebView?.() && !(window.LuminoAndroid && typeof window.LuminoAndroid.startOAuthInBrowser === 'function')) {
            openModal({
              title: '⚠️ 안드로이드 구버전 APK 안내',
              size: 'sm',
              bodyHtml: `
                <div class="stack" style="font-size:13px;line-height:1.65;">
                  <div>현재 설치된 구버전 APK에서는 Google OAuth 연동이 차단됩니다. <strong>APK v1.0.4</strong>를 설치하시면 앱 안에서 구글 연결 버튼만으로 <strong>크롬 인증 → 앱 자동 복귀</strong>되어 캘린더·드라이브·Gmail이 모두 정상 작동합니다!</div>
                </div>
              `,
              footerHtml: `
                <button class="btn" id="mCloseWv">닫기</button>
                <a class="btn btn-primary" href="https://github.com/cheol7272/adflow-crm/releases/download/v1.0.4/LuminoMedia.apk" target="_blank" rel="noopener">📱 APK v1.0.4 받기</a>
              `,
              onMount: (box) => { box.querySelector('#mCloseWv').onclick = closeModal; }
            });
            return;
          }
          if (!window.LuminosGCal?.getClientId()) {
            toast('설정 탭에서 Google OAuth 클라이언트 ID를 먼저 입력해 주세요.', 'warn');
            navigate('settings');
            return;
          }
          try {
            const res = await window.LuminosGCal.connect();
            if (res === 'OAUTH_REDIRECTED') {
              toast('크롬 브라우저에서 구글 로그인을 완료하면 앱으로 자동 복귀합니다!', 'success');
              return;
            }
            const drvOk = window.LuminosGDrive?.isConnected();
            const gmOk = window.LuminosGmail?.isConnected();
            const parts = ['캘린더'];
            if (drvOk) parts.push('드라이브');
            if (gmOk) parts.push('Gmail');
            toast(`${parts.join(' · ')} 통합 연동 완료!` + ((!drvOk || !gmOk) ? ' (미연결 항목은 Google Cloud에서 API 사용 설정 후 다시 연결해 주세요.)' : ''), (drvOk && gmOk) ? 'success' : 'warn');
            render();
          } catch (err) {
            toast('구글 연결 실패: ' + err.message, 'error');
          }
        }
        if (act === 'gcal-disconnect') {
          window.LuminosGCal.disconnect();
          toast('구글 캘린더 연결을 해제했습니다.');
          render();
        }
        if (act === 'delete-meeting') {
          const m = (state.db.meetings || []).find((x) => x.id === id);
          if (!m) return;
          if (!confirm('이 미팅 기록을 삭제하시겠습니까?' + (m.gcalEventId ? '\n(구글 캘린더에서도 함께 삭제됩니다.)' : ''))) return;
          let gcalDeleted = false;
          if (m.gcalEventId) {
            if (window.LuminosGCal?.isConnected()) {
              try {
                await window.LuminosGCal.deleteMeetingEvent(m.gcalEventId);
                gcalDeleted = true;
              } catch (err) {
                toast('구글 캘린더 삭제 실패: ' + err.message + ' (미팅 기록은 삭제됩니다)', 'warn');
              }
            } else {
              toast('구글 캘린더 재연결이 필요해 캘린더 일정은 직접 삭제해 주세요.', 'warn');
            }
          }
          await deleteEntity('meetings', id);
          toast(gcalDeleted ? '미팅과 구글 캘린더 일정이 모두 삭제되었습니다.' : '삭제되었습니다.', 'success');
        }
        if (act === 'quote-from-meeting') {
          const m = (state.db.meetings || []).find((x) => x.id === id);
          if (m) openQuoteModal(null, { id: m.leadId || '', company: m.company, contactName: m.contactName || '', phone: m.phone || '', email: '' });
        }
      };
    });

    root.querySelectorAll('[data-mtg-status-id]').forEach((sel) => {
      sel.onchange = async () => {
        const id = sel.dataset.mtgStatusId;
        const m = (state.db.meetings || []).find((x) => x.id === id);
        if (!m) return;
        const nextOutcome = sel.value;
        await saveEntity('meetings', { ...m, outcome: nextOutcome });
        if (m.gcalEventId && window.LuminosGCal?.isConnected()) {
          window.LuminosGCal.updateMeetingEvent(m.gcalEventId, { ...m, outcome: nextOutcome }).catch(() => {});
        }
        toast(`${m.company} 상태를 [${nextOutcome}](으)로 변경했습니다.`, 'success');
      };
    });
    root.querySelectorAll('[data-mtg-filter]').forEach((el) => {
      el.onclick = () => { state.meetingOutcomeFilter = el.dataset.mtgFilter; render(); };
    });
    root.querySelectorAll('[data-mtg-cal-date]').forEach((el) => {
      el.onclick = () => {
        const dt = el.dataset.mtgCalDate;
        state.meetingDate = state.meetingDate === dt ? '' : dt;
        render();
      };
    });
    const mtgMonthInp = document.getElementById('mtgMonthInput');
    if (mtgMonthInp) {
      mtgMonthInp.onchange = (e) => {
        if (e.target.value) {
          state.meetingMonth = e.target.value;
          state.meetingDate = '';
          render();
        }
      };
    }

    // Multi-meeting inline preview edit bindings
    const multiSyncCb = document.getElementById('multiSyncLeadCb');
    if (multiSyncCb) {
      multiSyncCb.onchange = (e) => { state.meetingMultiSyncLead = e.target.checked; };
    }
    root.querySelectorAll('[data-multi-idx]').forEach((card) => {
      const idx = Number(card.dataset.multiIdx);
      card.querySelectorAll('[data-mf]').forEach((el) => {
        const key = el.dataset.mf;
        if (el.type === 'checkbox') {
          el.onchange = () => {
            if (state.meetingMultiDraft?.[idx]) {
              state.meetingMultiDraft[idx][key] = el.checked;
              render();
            }
          };
        } else {
          el.oninput = () => {
            if (state.meetingMultiDraft?.[idx]) {
              state.meetingMultiDraft[idx][key] = el.value;
            }
          };
        }
      });
    });
    root.querySelectorAll('[data-del-multi]').forEach((btn) => {
      btn.onclick = () => {
        const idx = Number(btn.dataset.delMulti);
        if (Array.isArray(state.meetingMultiDraft)) {
          state.meetingMultiDraft.splice(idx, 1);
          if (state.meetingMultiDraft.length === 0) state.meetingMultiDraft = null;
          render();
        }
      };
    });

    // Auto-parse when user pastes formatted text directly into meetingPasteInput (single or multiple!)
    const pasteEl = document.getElementById('meetingPasteInput');
    if (pasteEl) {
      pasteEl.addEventListener('paste', () => {
        setTimeout(() => {
          const raw = pasteEl.value;
          if (/지점명|업체명|방문시간|담당자|상호명|연락처/.test(raw)) {
            applyParsedMeetingInput(raw);
          }
        }, 60);
      });
    }

    // Meeting quick save form (+ optional Google Calendar launch)
    const mtgQuickForm = document.getElementById('meetingQuickForm');
    if (mtgQuickForm) {
      let saveMode = 'save';
      mtgQuickForm.querySelectorAll('[data-save-mode]').forEach((b) => {
        b.onclick = () => { saveMode = b.dataset.saveMode; };
      });
      mtgQuickForm.onsubmit = async (e) => {
        e.preventDefault();
        const fd = new FormData(mtgQuickForm);
        const company = fd.get('company').trim();
        const branch = fd.get('branch').trim();
        const contactName = fd.get('contactName').trim();
        const phone = fd.get('phone').trim();
        const visitDate = fd.get('visitDate') || todayStr();
        const visitTime = fd.get('visitTime') || '11:00';
        const notes = fd.get('notes').trim();
        const outcome = fd.get('outcome') || '예정';
        const nextActionDate = fd.get('nextActionDate') || visitDate;
        const rawTextVal = document.getElementById('meetingPasteInput')?.value || '';

        // Clear draft BEFORE any saveEntity() triggers render() so paste box & form always reset cleanly!
        state.meetingDraft = null;
        state.meetingSubTab = 'list';
        state.meetingMonth = visitDate.slice(0, 7);
        state.meetingDate = visitDate;

        let leadId = '';
        if (fd.get('syncLead') && company) {
          const existing = (state.db.leads || []).find((l) => l.company === company);
          if (existing) {
            leadId = existing.id;
          } else {
            leadId = uid('lead');
            await saveEntity('leads', {
              id: leadId,
              company,
              industry: '',
              businessNumber: '',
              contactName,
              phone,
              email: '',
              stage: 'meeting',
              source: branch ? `지점: ${branch}` : '미팅 등록',
              expectedBudget: 0,
              channels: [],
              owner: state.db.settings?.ceoName ? state.db.settings.ceoName + ' AE' : '',
              nextActionDate,
              notes: notes ? `[${branch || '미팅'}] ${notes}` : '',
              createdAt: new Date().toISOString()
            });
          }
        }

        const mtg = {
          id: uid('mtg'),
          leadId,
          company,
          branch,
          contactName,
          phone,
          date: `${visitDate} ${visitTime}`,
          type: '방문',
          attendees: [contactName, state.db.settings?.ceoName ? state.db.settings.ceoName + ' AE' : ''].filter(Boolean).join(', '),
          outcome,
          summary: notes || `방문 미팅 (${branch || company})`,
          notes,
          rawText: rawTextVal,
          nextStep: outcome === '예정' ? `${branch ? branch + ' ' : ''}${company} 방문 미팅` : '',
          nextActionDate
        };
        mtg.calendarUrl = buildGoogleCalendarUrl(mtg);
        if (window.LuminosGCal?.isConnected()) {
          try {
            const ev = await window.LuminosGCal.createMeetingEvent(mtg);
            mtg.gcalEventId = ev.id;
            if (ev.htmlLink) mtg.calendarUrl = ev.htmlLink;
          } catch (err) {
            toast('캘린더 자동 등록 실패: ' + err.message, 'warn');
          }
        }
        await saveEntity('meetings', mtg);
        const rawPaste = document.getElementById('meetingPasteInput');
        if (rawPaste) rawPaste.value = '';
        toast('미팅 일정을 저장하고 입력창을 초기화했습니다!', 'success');
        if (saveMode === 'gcal') {
          window.open(mtg.calendarUrl, '_blank', 'noopener');
        }
      };
    }

    // Proposal file upload -> Google Drive ONLY (Proposals subfolder)
    const propFileInp = document.getElementById('proposalFileInput');
    if (propFileInp) {
      propFileInp.onchange = async (e) => {
        const file = e.target.files?.[0];
        if (!file) return;
        const msgEl = document.getElementById('proposalUploadMsg');
        if (!window.LuminosGDrive || !window.LuminosGDrive.isConnected()) {
          toast('Google Drive가 연결되어 있지 않습니다. [설정]에서 구글 드라이브를 먼저 연결해 주세요.', 'warn');
          propFileInp.value = '';
          return;
        }
        const titleVal = (document.getElementById('proposalTitleInput')?.value || '').trim();
        const notesVal = (document.getElementById('proposalNotesInput')?.value || '').trim();
        try {
          if (msgEl) msgEl.textContent = `Google Drive 업로드 중… (${file.name})`;
          const up = await window.LuminosGDrive.uploadBlob(file, file.name, 'Proposals');
          await saveEntity('proposals', {
            id: uid('prop'),
            title: titleVal || file.name.replace(/\.[^.]+$/, ''),
            fileName: up.name || file.name,
            mimeType: up.mimeType || file.type || '',
            fileSize: up.size || file.size || 0,
            driveFileId: up.fileId || '',
            driveUrl: up.url || '',
            storage: 'gdrive',
            notes: notesVal
          });
          toast('제안서가 Google Drive에 저장되고 목록에 추가되었습니다!', 'success');
        } catch (err) {
          toast('제안서 업로드 실패: ' + err.message, 'error');
          if (msgEl) msgEl.textContent = '';
        } finally {
          propFileInp.value = '';
        }
      };
    }

    // Business card OCR inputs & save form (text-only storage!)
    const cc1 = document.getElementById('cardCameraInput');
    const cc2 = document.getElementById('cardFileInput');
    if (cc1) cc1.onchange = (e) => handleCardImageFile(e.target.files[0]);
    if (cc2) cc2.onchange = (e) => handleCardImageFile(e.target.files[0]);
    const cardDz = document.getElementById('cardDropzone');
    if (cardDz) {
      cardDz.ondragover = (e) => { e.preventDefault(); cardDz.classList.add('dragover'); };
      cardDz.ondragleave = () => cardDz.classList.remove('dragover');
      cardDz.ondrop = (e) => {
        e.preventDefault();
        cardDz.classList.remove('dragover');
        if (e.dataTransfer.files[0]) handleCardImageFile(e.dataTransfer.files[0]);
      };
    }
    const cardForm = document.getElementById('cardSaveForm');
    if (cardForm) {
      let cardSaveMode = 'save';
      cardForm.querySelectorAll('[data-card-save-mode]').forEach((b) => {
        b.onclick = () => { cardSaveMode = b.dataset.cardSaveMode; };
      });
      cardForm.onsubmit = async (e) => {
        e.preventDefault();
        const fd = new FormData(cardForm);
        const card = {
          id: uid('card'),
          company: fd.get('company').trim(),
          name: fd.get('name').trim(),
          title: fd.get('title').trim(),
          mobile: fd.get('mobile').trim(),
          phone: fd.get('phone').trim(),
          fax: fd.get('fax').trim(),
          email: fd.get('email').trim(),
          website: fd.get('website').trim(),
          address: fd.get('address').trim(),
          notes: fd.get('notes').trim()
        };
        // Discard transient image preview completely — text only!
        state.cardDraft = null;
        await saveEntity('business_cards', card);
        toast('명함 텍스트 정보를 저장했습니다! (이미지 미저장)', 'success');
        if (cardSaveMode === 'quote') {
          openQuoteModal(null, {
            id: '',
            company: card.company,
            contactName: [card.name, card.title].filter(Boolean).join(' '),
            phone: card.mobile || card.phone || '',
            email: card.email || ''
          });
        }
      };
    }

    // Contract ad video/poster draft controls (in-place DOM update to preserve typed form fields)
    const ctrMediaListEl = document.getElementById('ctrMediaDraftList');
    const ctrMediaStatusEl = document.getElementById('ctrMediaStatusMsg');
    const bindMediaDraftRemove = () => {
      if (!ctrMediaListEl) return;
      ctrMediaListEl.querySelectorAll('[data-remove-media-idx]').forEach((rb) => {
        rb.onclick = () => {
          state.contractMediaDraft.splice(Number(rb.dataset.removeMediaIdx), 1);
          ctrMediaListEl.innerHTML = renderMediaAssetsRows(state.contractMediaDraft, 'data-remove-media-idx');
          bindMediaDraftRemove();
        };
      });
    };
    const refreshCtrMediaDraft = () => {
      if (!ctrMediaListEl) return;
      ctrMediaListEl.innerHTML = renderMediaAssetsRows(state.contractMediaDraft, 'data-remove-media-idx');
      bindMediaDraftRemove();
    };
    bindMediaDraftRemove();

    const ctrMediaFile = document.getElementById('ctrMediaFileInput');
    if (ctrMediaFile) {
      ctrMediaFile.onchange = async (e) => {
        const added = await uploadMediaFilesToDrive(e.target.files, (m) => { if (ctrMediaStatusEl) ctrMediaStatusEl.textContent = m; });
        state.contractMediaDraft.push(...added);
        ctrMediaFile.value = '';
        refreshCtrMediaDraft();
      };
    }
    const ctrMediaLinkBtn = document.getElementById('ctrMediaLinkBtn');
    if (ctrMediaLinkBtn) {
      ctrMediaLinkBtn.onclick = () => promptAddMediaLink(state.contractMediaDraft, refreshCtrMediaDraft);
    }

    // Contract file inputs & drag-drop
    const f1 = document.getElementById('contractFileInput');
    const f2 = document.getElementById('contractGalleryInput');
    if (f1) f1.onchange = (e) => handleContractFile(e.target.files[0]);
    if (f2) f2.onchange = (e) => handleContractFile(e.target.files[0]);

    const dz = document.getElementById('contractDropzone');
    if (dz) {
      dz.ondragover = (e) => { e.preventDefault(); dz.classList.add('dragover'); };
      dz.ondragleave = () => dz.classList.remove('dragover');
      dz.ondrop = (e) => {
        e.preventDefault();
        dz.classList.remove('dragover');
        const file = e.dataTransfer.files[0];
        if (file) handleContractFile(file);
      };
    }

    // Auto calc total from monthlyAmount (VAT included) × contractPeriod(months) + productionCost (VAT included)
    const monInp = document.getElementById('ctrMonthly');
    const prodInp = document.getElementById('ctrProduction');
    const perInp = document.getElementById('ctrPeriod');
    const totInp = document.getElementById('ctrTotal');
    const syncCtrTotal = () => {
      if (!totInp) return;
      const mAmt = toNum(monInp?.value);
      const pAmt = toNum(prodInp?.value);
      if (mAmt <= 0 && pAmt <= 0) return;
      const pTxt = (perInp?.value || '').trim();
      const monthMatch = pTxt.match(/(\d+(?:\.\d+)?)\s*개월/);
      const mult = monthMatch ? Number(monthMatch[1]) : (/^\d+$/.test(pTxt) ? Number(pTxt) : 1);
      totInp.value = Math.round(mAmt * mult + pAmt);
      if (typeof totInp.dispatchEvent === 'function') totInp.dispatchEvent(new Event('input'));
    };
    if (monInp && totInp) monInp.oninput = syncCtrTotal;
    if (prodInp && totInp) prodInp.oninput = syncCtrTotal;
    if (perInp && totInp) perInp.oninput = syncCtrTotal;

    // Payments month & calendar date selectors
    root.querySelectorAll('[data-cal-date]').forEach((el) => {
      el.onclick = () => {
        const dt = el.dataset.calDate;
        state.paymentDate = state.paymentDate === dt ? '' : dt;
        render();
      };
    });
    const payMonthInp = document.getElementById('payMonthInput');
    if (payMonthInp) {
      payMonthInp.onchange = (e) => {
        if (e.target.value) {
          state.paymentViewAll = false;
          state.paymentMonth = e.target.value;
          state.paymentDate = '';
          render();
        }
      };
    }
    const payQuickDate = document.getElementById('payQuickDate');
    if (payQuickDate) {
      payQuickDate.onchange = (e) => {
        if (e.target.value) {
          state.paymentViewAll = false;
          state.paymentMonth = e.target.value.slice(0, 7);
          state.paymentDate = e.target.value;
        } else {
          state.paymentDate = '';
        }
        render();
      };
    }

    // Installment toggle & live preview in Contract form
    const ctrPayType = document.getElementById('ctrPaymentType');
    const ctrInstWrap = document.getElementById('ctrInstallmentWrap');
    const ctrInstMonths = document.getElementById('ctrInstMonths');
    const ctrInstDay = document.getElementById('ctrInstDay');
    const ctrInstPreview = document.getElementById('ctrInstPreview');
    const refreshInstPreview = () => {
      if (!ctrInstPreview || !ctrPayType) return;
      if (ctrPayType.value !== '할부') { ctrInstPreview.textContent = ''; return; }
      const total = toNum(document.getElementById('ctrTotal')?.value || 0);
      const m = Math.max(2, toNum(ctrInstMonths?.value || 3));
      const d = Math.max(1, Math.min(31, toNum(ctrInstDay?.value || 15)));
      const startDate = document.querySelector('#contractDraftForm [name="startDate"]')?.value || todayStr();
      if (total > 0) {
        const preview = buildInstallmentSplits(total, startDate, m, d);
        ctrInstPreview.textContent = `예상: ${m}개월 · 매월 ${d}일 결제 (첫 회차 ${preview[0]?.dueDate} / ${won(preview[0]?.amount)} ~ 마지막 ${preview[preview.length - 1]?.dueDate})`;
      } else {
        ctrInstPreview.textContent = `${m}개월 · 매월 ${d}일 결제 (총 계약금액 입력 시 월 금액이 자동 계산됩니다)`;
      }
    };
    if (ctrPayType && ctrInstWrap) {
      ctrPayType.onchange = () => {
        ctrInstWrap.classList.toggle('hidden', ctrPayType.value !== '할부');
        refreshInstPreview();
      };
      if (ctrInstMonths) ctrInstMonths.oninput = refreshInstPreview;
      if (ctrInstDay) ctrInstDay.oninput = refreshInstPreview;
      if (document.getElementById('ctrTotal')) {
        document.getElementById('ctrTotal').addEventListener('input', refreshInstPreview);
      }
      refreshInstPreview();
    }

    // Contract save form
    const ctrForm = document.getElementById('contractDraftForm');
    if (ctrForm) {
      ctrForm.onsubmit = async (e) => {
        e.preventDefault();
        const fd = new FormData(ctrForm);
        const total = toNum(fd.get('totalAmount'));
        const monthlyAmount = toNum(fd.get('monthlyAmount'));
        const productionCost = toNum(fd.get('productionCost'));
        const supply = Math.round(total / 1.1);
        const contractPeriod = (fd.get('contractPeriod') || '').trim();
        const startDate = fd.get('startDate') || todayStr();
        const endDate = fd.get('endDate') || addDays(startDate, 30);
        const channels = fd.get('mediaChannels').split(',').map((s) => s.trim()).filter(Boolean);
        const paymentMethod = fd.get('paymentMethod') || '세금계산서';
        const paymentType = fd.get('paymentType') || '일시불';
        const installmentMonths = paymentType === '할부' ? Math.max(2, toNum(fd.get('installmentMonths')) || 3) : 0;
        const installmentDay = paymentType === '할부' ? Math.max(1, Math.min(31, toNum(fd.get('installmentDay')) || 15)) : 0;
        const ctrId = uid('ctr');
        const signedDate = fd.get('signedDate') || todayStr();
        const mediaAssets = (state.contractMediaDraft || []).filter((m) => m && !/^data:/i.test(m.url || ''));
        const contract = {
          id: ctrId,
          contractNumber: state.ocrDraft?.fields?.contractNumber || `C-${new Date().getFullYear()}-${String((state.db.contracts || []).length + 1).padStart(3, '0')}`,
          leadId: state.ocrDraft?.fields?.leadId || '',
          quoteId: state.ocrDraft?.fields?.quoteId || '',
          title: fd.get('title').trim(),
          clientCompany: fd.get('clientCompany').trim(),
          businessNumber: fd.get('businessNumber').trim(),
          address: (fd.get('address') || '').trim(),
          companyPhone: (fd.get('companyPhone') || '').trim(),
          contactName: fd.get('contactName').trim(),
          contactPhone: fd.get('contactPhone').trim(),
          contactEmail: fd.get('contactEmail').trim(),
          mediaChannels: channels,
          signedDate,
          startDate,
          endDate,
          contractPeriod,
          monthlyAmount,
          productionCost,
          supplyAmount: supply,
          vatAmount: total - supply,
          totalAmount: total,
          paymentTerms: fd.get('paymentTerms').trim(),
          paymentMethod,
          paymentType,
          installmentMonths,
          installmentDay,
          extractionSource: state.ocrDraft?.sourceLabel || '수동 등록',
          imageUrl: /^data:/i.test(state.ocrDraft?.uploadedUrl || '') ? '' : (state.ocrDraft?.uploadedUrl || ''),
          mediaAssets,
          status: 'active',
          notes: (fd.get('notes') || '').trim()
        };
        await saveEntity('contracts', contract);

        if (fd.get('autoCampaign')) {
          await saveEntity('campaigns', {
            id: uid('cmp'),
            contractId: ctrId,
            clientCompany: contract.clientCompany,
            name: contract.title,
            channels,
            startDate,
            endDate,
            budget: supply || total,
            alertDaysBefore: Math.max(1, toNum(fd.get('alertDaysBefore')) || 7),
            owner: state.db.settings?.ceoName ? state.db.settings.ceoName + ' AE' : '',
            status: 'active',
            notes: `계약서(${contract.contractNumber})에서 자동 생성됨`
          });
        }

        if (fd.get('autoPayments') && total > 0) {
          const splitPreset = fd.get('splitPreset');
          const instOpts = paymentType === '할부'
            ? { paymentType: '할부', months: installmentMonths, day: installmentDay, contractPeriod }
            : (splitPreset === 'monthly'
                ? { paymentType: '월납', months: parsePeriodMonths(contractPeriod, startDate, endDate), day: Number(startDate.split('-')[2]) || 15, contractPeriod }
                : null);
          const splits = buildPaymentSplits(splitPreset, total, startDate, endDate, state.ocrDraft?.fields?.paymentSchedule, instOpts);
          for (const sp of splits) {
            await saveEntity('payments', {
              id: uid('pay'),
              contractId: ctrId,
              clientCompany: contract.clientCompany,
              contractTitle: contract.title,
              label: sp.label,
              dueDate: sp.dueDate,
              amount: sp.amount,
              status: 'pending',
              paidDate: '',
              taxInvoiceIssued: false,
              method: paymentMethod,
              notes: `계약서(${contract.contractNumber}) 연동 자동 생성`
            });
          }
        }

        // Auto-sync contract & payment info to linked lead (by leadId or matching company)
        const targetLead = (state.db.leads || []).find((l) => (contract.leadId && l.id === contract.leadId) || l.company === contract.clientCompany);
        if (targetLead) {
          const daysSpan = Math.max(1, Math.round((new Date(endDate + 'T00:00:00') - new Date(startDate + 'T00:00:00')) / 86400000));
          const monthsSpan = Math.max(1, Math.round(daysSpan / 30));
          const calcMonthly = monthlyAmount > 0 ? monthlyAmount : Math.round(total / monthsSpan);
          const dueDates = (state.db.payments || []).filter((p) => p.contractId === ctrId || p.clientCompany === contract.clientCompany).map((p) => p.dueDate).filter(Boolean).sort();
          const paymentPeriod = dueDates.length ? `${dueDates[0]} ~ ${dueDates[dueDates.length - 1]}` : `${startDate} ~ ${endDate}`;
          await saveEntity('leads', {
            ...targetLead,
            stage: 'contracted',
            channels: Array.from(new Set([...(targetLead.channels || []), ...channels])),
            adStartDate: startDate,
            adEndDate: endDate,
            monthlyBudget: calcMonthly,
            expectedBudget: calcMonthly,
            totalBudget: total,
            paymentMethod,
            paymentType,
            installmentMonths,
            installmentDay,
            paymentPeriod
          });
        }

        state.ocrDraft = null;
        state.contractMediaDraft = [];
        toast('계약서·캠페인(종료 알림)·수금 스케줄이 한 번에 등록되었습니다!', 'success');
        render();
      };
    }

    // Settings form
    const settingsForm = document.getElementById('settingsForm');
    if (settingsForm) {
      settingsForm.onsubmit = async (e) => {
        e.preventDefault();
        const fd = new FormData(settingsForm);
        const payload = {
          agencyName: fd.get('agencyName').trim(),
          ceoName: fd.get('ceoName').trim(),
          managerName: (fd.get('managerName') || '').trim(),
          businessNumber: fd.get('businessNumber').trim(),
          businessType: (fd.get('businessType') || '서비스업').trim(),
          businessItem: (fd.get('businessItem') || '광고대행').trim(),
          phone: fd.get('phone').trim(),
          fax: (fd.get('fax') || '').trim(),
          address: fd.get('address').trim(),
          email: fd.get('email').trim(),
          bankAccount: fd.get('bankAccount').trim(),
          defaultAlertDays: Math.max(1, toNum(fd.get('defaultAlertDays')) || 7),
          defaultFeeRate: 0,
          quoteTemplate: state.db.settings?.quoteTemplate || {}
        };
        if (state.cloudMode && state.cloudUser && window.AdFlowCloud) {
          await window.AdFlowCloud.saveSettings(payload, state.db.dismissedAlerts || []);
          state.db.settings = { ...state.db.settings, ...payload };
        } else {
          const resp = await api('/api/settings', { method: 'PUT', body: JSON.stringify(payload) });
          state.db.settings = resp.settings;
        }
        updateBadges();
        toast('설정을 저장했습니다.', 'success');
      };
    }

    // JSON Backup import
    const imp = document.getElementById('importJsonInput');
    if (imp) {
      imp.onchange = (e) => {
        const file = e.target.files[0];
        if (!file) return;
        const r = new FileReader();
        r.onload = async (ev) => {
          try {
            const data = JSON.parse(ev.target.result);
            await api('/api/import', { method: 'POST', body: JSON.stringify(data) });
            await loadAll(true);
            toast('백업 데이터를 복원했습니다.', 'success');
          } catch (err) {
            toast('복원 실패: ' + err.message, 'error');
          }
        };
        r.readAsText(file);
      };
    }
  }

  // ---------- Global Wiring ----------
  window.addEventListener('luminos:google-connected', (ev) => {
    const d = ev?.detail || {};
    const parts = ['캘린더'];
    if (d.hasDrive) parts.push('드라이브');
    if (d.hasGmail) parts.push('Gmail');
    toast(`${parts.join(' · ')} 통합 연동 완료!`, 'success');
    render();
  });
  function init() {
    document.querySelectorAll('[data-view]').forEach((btn) => {
      btn.onclick = () => navigate(btn.dataset.view);
    });
    document.getElementById('btnQuickAdd').onclick = openQuickAddModal;
    document.getElementById('btnMobileAdd').onclick = openQuickAddModal;
    const mSet = document.getElementById('btnMobileSettings');
    if (mSet) mSet.onclick = () => navigate('settings');
    document.getElementById('btnAlerts').onclick = openAlertsModal;
    const cloudBtn = document.getElementById('btnCloudAuth');
    if (cloudBtn) cloudBtn.onclick = () => state.cloudMode ? navigate('settings') : openAuthModal();
    document.getElementById('btnShowMobileConnect').onclick = openMobileConnectModal;
    document.getElementById('modalClose').onclick = closeModal;
    document.getElementById('modalBackdrop').onclick = (e) => {
      if (e.target.id === 'modalBackdrop') closeModal();
    };
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && !document.getElementById('modalBackdrop').classList.contains('hidden')) closeModal();
    });

    const searchInput = document.getElementById('globalSearch');
    searchInput.oninput = (e) => {
      state.search = e.target.value;
      render();
    };

    const tabSearchInp = document.getElementById('tabSearchInput');
    const tabSearchClr = document.getElementById('tabSearchClear');
    if (tabSearchInp) {
      let composing = false;
      const applyTabSearch = () => {
        if (TAB_SEARCH_META[state.view]) {
          state.tabSearch[state.view] = tabSearchInp.value;
          if (tabSearchClr) tabSearchClr.classList.toggle('hidden', !tabSearchInp.value);
          render();
        }
      };
      tabSearchInp.addEventListener('compositionstart', () => { composing = true; });
      tabSearchInp.addEventListener('compositionend', () => { composing = false; applyTabSearch(); });
      tabSearchInp.addEventListener('input', () => { if (!composing) applyTabSearch(); });
    }
    if (tabSearchClr && tabSearchInp) {
      tabSearchClr.onclick = () => {
        if (TAB_SEARCH_META[state.view]) {
          state.tabSearch[state.view] = '';
          tabSearchInp.value = '';
          tabSearchClr.classList.add('hidden');
          tabSearchInp.focus();
          render();
        }
      };
    }
    syncTabSearchBar();

    if ('serviceWorker' in navigator && window.isSecureContext) {
      navigator.serviceWorker.register('./sw.js').catch(() => {});
    }

    loadAll();
  }

  init();
})();
