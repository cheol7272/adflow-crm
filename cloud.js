/* AdFlow Cloud Adapter — Supabase Auth, Postgres DB (RLS), and Private Storage */
(function (global) {
  'use strict';

  const DEFAULT_CONFIG = {
    url: 'https://kwxzyyjelwglpvkompwi.supabase.co',
    publishableKey: 'sb_publishable_S4WkL5TspsJ2wtUsi3oQFA_4BvPWq2t',
    bucket: 'contract-images',
    gdriveFolderId: '1psXVJMUNzMWhmICIT6fmT_SX9SVN58Z5',
    gdriveFolderUrl: 'https://drive.google.com/drive/folders/1psXVJMUNzMWhmICIT6fmT_SX9SVN58Z5'
  };

  let client = null;
  let currentUser = null;

  function initClient() {
    if (client) return client;
    if (!global.supabase || !global.supabase.createClient) return null;
    client = global.supabase.createClient(DEFAULT_CONFIG.url, DEFAULT_CONFIG.publishableKey, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true
      }
    });
    return client;
  }

  function isAvailable() {
    return Boolean(initClient());
  }

  async function getSessionUser() {
    const sb = initClient();
    if (!sb) return null;
    const { data, error } = await sb.auth.getSession();
    if (error || !data?.session) {
      currentUser = null;
      return null;
    }
    currentUser = data.session.user;
    return currentUser;
  }

  async function signUp(email, password, displayName = '') {
    const sb = initClient();
    if (!sb) throw new Error('Supabase SDK를 불러오지 못했습니다. 인터넷 연결을 확인하세요.');
    const redirectTo = (typeof window !== 'undefined' && window.location)
      ? `${window.location.origin}${window.location.pathname}`
      : 'https://cheol7272.github.io/adflow-crm/';
    const opts = { emailRedirectTo: redirectTo };
    if (displayName) opts.data = { display_name: displayName };
    const { data, error } = await sb.auth.signUp({ email, password, options: opts });
    if (error) throw error;
    currentUser = data.session?.user || null;
    return data;
  }

  async function getMyProfile() {
    const sb = initClient();
    const user = currentUser || await getSessionUser();
    if (!sb || !user) return null;
    const { data, error } = await sb
      .from('user_profiles')
      .select('*')
      .eq('user_id', user.id)
      .maybeSingle();
    if (error) throw error;
    return data || null;
  }

  async function listAllProfiles() {
    const sb = initClient();
    const user = currentUser || await getSessionUser();
    if (!sb || !user) throw new Error('로그인이 필요합니다.');
    const { data, error } = await sb
      .from('user_profiles')
      .select('*')
      .order('created_at', { ascending: false });
    if (error) throw error;
    return data || [];
  }

  async function updateUserProfile(targetUserId, patch) {
    const sb = initClient();
    const user = currentUser || await getSessionUser();
    if (!sb || !user) throw new Error('로그인이 필요합니다.');
    const payload = {
      ...patch,
      updated_at: new Date().toISOString()
    };
    if (patch.status === 'approved') {
      payload.approved_by = user.id;
      payload.approved_at = new Date().toISOString();
    }
    const { data, error } = await sb
      .from('user_profiles')
      .update(payload)
      .eq('user_id', targetUserId)
      .select()
      .single();
    if (error) throw error;
    return data;
  }

  async function signIn(email, password) {
    const sb = initClient();
    if (!sb) throw new Error('Supabase SDK를 불러오지 못했습니다. 인터넷 연결을 확인하세요.');
    const { data, error } = await sb.auth.signInWithPassword({ email, password });
    if (error) throw error;
    currentUser = data.user || null;
    return data;
  }

  async function signOut() {
    const sb = initClient();
    if (!sb) return;
    await sb.auth.signOut();
    currentUser = null;
  }

  // ---------- Mappers: app camelCase <-> Postgres snake_case ----------
  const toRow = {
    leads: (x, uid) => ({
      user_id: uid,
      id: x.id,
      company: x.company || '',
      industry: x.industry || '',
      business_number: x.businessNumber || '',
      contact_name: x.contactName || '',
      phone: x.phone || '',
      email: x.email || '',
      stage: x.stage || 'new',
      source: x.source || '',
      expected_budget: Number(x.expectedBudget || 0),
      monthly_budget: Number(x.monthlyBudget || x.expectedBudget || 0),
      total_budget: Number(x.totalBudget || 0),
      ad_start_date: x.adStartDate || '',
      ad_end_date: x.adEndDate || '',
      payment_method: x.paymentMethod || '세금계산서',
      payment_type: x.paymentType || '일시불',
      installment_months: Number(x.installmentMonths || 0),
      installment_day: Number(x.installmentDay || 0),
      payment_period: x.paymentPeriod || '',
      channels: Array.isArray(x.channels) ? x.channels : [],
      owner: x.owner || '',
      next_action_date: x.nextActionDate || '',
      notes: x.notes || '',
      created_at: x.createdAt || new Date().toISOString(),
      updated_at: new Date().toISOString()
    }),
    meetings: (x, uid) => ({
      user_id: uid,
      id: x.id,
      lead_id: x.leadId || '',
      company: x.company || '',
      branch: x.branch || '',
      contact_name: x.contactName || '',
      phone: x.phone || '',
      meeting_date: x.date || '',
      meeting_type: x.type || '',
      attendees: x.attendees || '',
      outcome: x.outcome || '',
      summary: x.summary || '',
      notes: x.notes || '',
      raw_text: x.rawText || '',
      calendar_url: x.calendarUrl || '',
      gcal_event_id: x.gcalEventId || '',
      next_step: x.nextStep || '',
      next_action_date: x.nextActionDate || '',
      updated_at: new Date().toISOString()
    }),
    quotes: (x, uid) => ({
      user_id: uid,
      id: x.id,
      quote_number: x.quoteNumber || '',
      lead_id: x.leadId || '',
      company: x.company || '',
      contact_name: x.contactName || '',
      contact_email: x.contactEmail || '',
      contact_phone: x.contactPhone || '',
      title: x.title || '',
      issue_date: x.issueDate || '',
      valid_until: x.validUntil || '',
      ad_period: x.adPeriod || '',
      payment_terms: x.paymentTerms || '',
      status: x.status || 'draft',
      vat_included: Boolean(x.vatIncluded),
      discount: Number(x.discount || 0),
      items: Array.isArray(x.items) ? x.items : [],
      supply_amount: Number(x.supplyAmount || 0),
      vat_amount: Number(x.vatAmount || 0),
      total_amount: Number(x.totalAmount || 0),
      notes: x.notes || '',
      sent_at: x.sentAt || '',
      updated_at: new Date().toISOString()
    }),
    contracts: (x, uid) => ({
      user_id: uid,
      id: x.id,
      contract_number: x.contractNumber || '',
      lead_id: x.leadId || '',
      quote_id: x.quoteId || '',
      title: x.title || '',
      client_company: x.clientCompany || '',
      business_number: x.businessNumber || '',
      address: x.address || '',
      company_phone: x.companyPhone || '',
      contact_name: x.contactName || '',
      contact_phone: x.contactPhone || '',
      contact_email: x.contactEmail || '',
      media_channels: Array.isArray(x.mediaChannels) ? x.mediaChannels : [],
      signed_date: x.signedDate || '',
      start_date: x.startDate || '',
      end_date: x.endDate || '',
      contract_period: x.contractPeriod || '',
      monthly_amount: Number(x.monthlyAmount || 0),
      production_cost: Number(x.productionCost || 0),
      supply_amount: Number(x.supplyAmount || 0),
      vat_amount: Number(x.vatAmount || 0),
      total_amount: Number(x.totalAmount || 0),
      payment_terms: x.paymentTerms || '',
      payment_method: x.paymentMethod || '세금계산서',
      payment_type: x.paymentType || '일시불',
      installment_months: Number(x.installmentMonths || 0),
      installment_day: Number(x.installmentDay || 0),
      extraction_source: x.extractionSource || '',
      image_path: '',
      image_url: /^data:/i.test(x.imageUrl || '') ? '' : (x.imageUrl || ''),
      media_assets: Array.isArray(x.mediaAssets) ? x.mediaAssets.filter((m) => m && !/^data:/i.test(m.url || '')) : [],
      status: x.status || 'active',
      notes: x.notes || '',
      updated_at: new Date().toISOString()
    }),
    campaigns: (x, uid) => ({
      user_id: uid,
      id: x.id,
      contract_id: x.contractId || '',
      client_company: x.clientCompany || '',
      name: x.name || '',
      channels: Array.isArray(x.channels) ? x.channels : [],
      start_date: x.startDate || '',
      end_date: x.endDate || '',
      budget: Number(x.budget || 0),
      alert_days_before: Number(x.alertDaysBefore || 7),
      owner: x.owner || '',
      status: x.status || 'active',
      notes: x.notes || '',
      updated_at: new Date().toISOString()
    }),
    payments: (x, uid) => ({
      user_id: uid,
      id: x.id,
      contract_id: x.contractId || '',
      client_company: x.clientCompany || '',
      contract_title: x.contractTitle || '',
      label: x.label || '',
      due_date: x.dueDate || '',
      amount: Number(x.amount || 0),
      status: x.status || 'pending',
      paid_date: x.paidDate || '',
      tax_invoice_issued: Boolean(x.taxInvoiceIssued),
      method: x.method || '세금계산서',
      notes: x.notes || '',
      updated_at: new Date().toISOString()
    }),
    business_cards: (x, uid) => ({
      user_id: uid,
      id: x.id,
      company: x.company || '',
      name: x.name || '',
      title: x.title || '',
      mobile: x.mobile || '',
      phone: x.phone || '',
      fax: x.fax || '',
      email: x.email || '',
      address: x.address || '',
      website: x.website || '',
      notes: x.notes || '',
      updated_at: new Date().toISOString()
    }),
    proposals: (x, uid) => ({
      user_id: uid,
      id: x.id,
      title: x.title || '',
      file_name: x.fileName || '',
      mime_type: x.mimeType || '',
      file_size: Number(x.fileSize || 0),
      drive_file_id: x.driveFileId || '',
      drive_url: x.driveUrl || '',
      storage: x.storage || 'gdrive',
      notes: x.notes || '',
      updated_at: new Date().toISOString()
    })
  };

  const fromRow = {
    leads: (r) => ({
      id: r.id, company: r.company, industry: r.industry, businessNumber: r.business_number,
      contactName: r.contact_name, phone: r.phone, email: r.email, stage: r.stage,
      source: r.source, expectedBudget: Number(r.expected_budget || 0),
      monthlyBudget: Number(r.monthly_budget || r.expected_budget || 0),
      totalBudget: Number(r.total_budget || 0),
      adStartDate: r.ad_start_date || '',
      adEndDate: r.ad_end_date || '',
      paymentMethod: r.payment_method || '세금계산서',
      paymentType: r.payment_type || '일시불',
      installmentMonths: Number(r.installment_months || 0),
      installmentDay: Number(r.installment_day || 0),
      paymentPeriod: r.payment_period || '',
      channels: Array.isArray(r.channels) ? r.channels : [], owner: r.owner,
      nextActionDate: r.next_action_date, notes: r.notes, createdAt: r.created_at, updatedAt: r.updated_at
    }),
    meetings: (r) => ({
      id: r.id, leadId: r.lead_id, company: r.company, branch: r.branch || '',
      contactName: r.contact_name || '', phone: r.phone || '', date: r.meeting_date,
      type: r.meeting_type, attendees: r.attendees, outcome: r.outcome,
      summary: r.summary, notes: r.notes || '', rawText: r.raw_text || '',
      calendarUrl: r.calendar_url || '', gcalEventId: r.gcal_event_id || '', nextStep: r.next_step,
      nextActionDate: r.next_action_date, updatedAt: r.updated_at
    }),
    quotes: (r) => ({
      id: r.id, quoteNumber: r.quote_number, leadId: r.lead_id, company: r.company,
      contactName: r.contact_name, contactEmail: r.contact_email, contactPhone: r.contact_phone,
      title: r.title, issueDate: r.issue_date, validUntil: r.valid_until,
      adPeriod: r.ad_period, paymentTerms: r.payment_terms, status: r.status,
      vatIncluded: Boolean(r.vat_included), discount: Number(r.discount || 0),
      items: Array.isArray(r.items) ? r.items : [],
      supplyAmount: Number(r.supply_amount || 0), vatAmount: Number(r.vat_amount || 0),
      totalAmount: Number(r.total_amount || 0), notes: r.notes, sentAt: r.sent_at, updatedAt: r.updated_at
    }),
    contracts: (r) => ({
      id: r.id, contractNumber: r.contract_number, leadId: r.lead_id, quoteId: r.quote_id,
      title: r.title, clientCompany: r.client_company, businessNumber: r.business_number,
      address: r.address || '', companyPhone: r.company_phone || '',
      contactName: r.contact_name, contactPhone: r.contact_phone, contactEmail: r.contact_email,
      mediaChannels: Array.isArray(r.media_channels) ? r.media_channels : [],
      signedDate: r.signed_date, startDate: r.start_date, endDate: r.end_date,
      contractPeriod: r.contract_period || '',
      monthlyAmount: Number(r.monthly_amount || 0),
      productionCost: Number(r.production_cost || 0),
      supplyAmount: Number(r.supply_amount || 0), vatAmount: Number(r.vat_amount || 0),
      totalAmount: Number(r.total_amount || 0), paymentTerms: r.payment_terms,
      paymentMethod: r.payment_method || '세금계산서', paymentType: r.payment_type || '일시불',
      installmentMonths: Number(r.installment_months || 0), installmentDay: Number(r.installment_day || 0),
      extractionSource: r.extraction_source, imagePath: r.image_path || '',
      imageUrl: r.image_url || '',
      mediaAssets: Array.isArray(r.media_assets) ? r.media_assets : [],
      status: r.status, notes: r.notes, updatedAt: r.updated_at
    }),
    campaigns: (r) => ({
      id: r.id, contractId: r.contract_id, clientCompany: r.client_company, name: r.name,
      channels: Array.isArray(r.channels) ? r.channels : [],
      startDate: r.start_date, endDate: r.end_date, budget: Number(r.budget || 0),
      alertDaysBefore: Number(r.alert_days_before || 7), owner: r.owner,
      status: r.status, notes: r.notes, updatedAt: r.updated_at
    }),
    payments: (r) => ({
      id: r.id, contractId: r.contract_id, clientCompany: r.client_company,
      contractTitle: r.contract_title, label: r.label, dueDate: r.due_date,
      amount: Number(r.amount || 0), status: r.status, paidDate: r.paid_date,
      taxInvoiceIssued: Boolean(r.tax_invoice_issued), method: r.method || '세금계산서',
      notes: r.notes, updatedAt: r.updated_at
    }),
    business_cards: (r) => ({
      id: r.id, company: r.company || '', name: r.name || '', title: r.title || '',
      mobile: r.mobile || '', phone: r.phone || '', fax: r.fax || '',
      email: r.email || '', address: r.address || '', website: r.website || '',
      notes: r.notes || '', updatedAt: r.updated_at
    }),
    proposals: (r) => ({
      id: r.id, title: r.title || '', fileName: r.file_name || '',
      mimeType: r.mime_type || '', fileSize: Number(r.file_size || 0),
      driveFileId: r.drive_file_id || '', driveUrl: r.drive_url || '',
      storage: r.storage || 'gdrive', notes: r.notes || '',
      createdAt: r.created_at, updatedAt: r.updated_at
    })
  };

  async function loadAll() {
    const sb = initClient();
    const user = currentUser || await getSessionUser();
    if (!sb || !user) throw new Error('로그인이 필요합니다.');

    const [setRes, leadsRes, mtgsRes, qtRes, ctrRes, cmpRes, payRes, cardRes, propRes] = await Promise.all([
      sb.from('user_settings').select('*').eq('user_id', user.id).maybeSingle(),
      sb.from('leads').select('*').eq('user_id', user.id).order('updated_at', { ascending: false }),
      sb.from('meetings').select('*').eq('user_id', user.id).order('updated_at', { ascending: false }),
      sb.from('quotes').select('*').eq('user_id', user.id).order('updated_at', { ascending: false }),
      sb.from('contracts').select('*').eq('user_id', user.id).order('updated_at', { ascending: false }),
      sb.from('campaigns').select('*').eq('user_id', user.id).order('updated_at', { ascending: false }),
      sb.from('payments').select('*').eq('user_id', user.id).order('due_date', { ascending: true }),
      sb.from('business_cards').select('*').eq('user_id', user.id).order('updated_at', { ascending: false }),
      sb.from('proposals').select('*').eq('user_id', user.id).order('updated_at', { ascending: false })
    ]);

    for (const r of [setRes, leadsRes, mtgsRes, qtRes, ctrRes, cmpRes, payRes, cardRes, propRes]) {
      if (r.error) throw r.error;
    }

    const s = setRes.data;
    const settings = s ? {
      agencyName: s.agency_name,
      ceoName: s.ceo_name,
      businessNumber: s.business_number,
      address: s.address,
      phone: s.phone,
      email: s.email,
      bankAccount: s.bank_account,
      defaultAlertDays: Number(s.default_alert_days ?? 7),
      defaultFeeRate: Number(s.default_fee_rate ?? 0),
      vatIncludedByDefault: Boolean(s.vat_included_by_default),
      quoteTemplate: (s.quote_template && typeof s.quote_template === 'object') ? s.quote_template : {}
    } : {
      agencyName: '루미노미디어', ceoName: '', businessNumber: '', address: '',
      phone: '', email: user.email || '', bankAccount: '', defaultAlertDays: 7,
      defaultFeeRate: 0, vatIncludedByDefault: true, quoteTemplate: {}
    };

    const contracts = (ctrRes.data || []).map(fromRow.contracts);
    // Attach signed URLs for private contract images
    for (const c of contracts) {
      if (c.imagePath) {
        try {
          const signed = await sb.storage.from(DEFAULT_CONFIG.bucket).createSignedUrl(c.imagePath, 3600);
          if (signed.data?.signedUrl) c.imageUrl = signed.data.signedUrl;
        } catch { /* ignore */ }
      }
    }

    return {
      version: Date.now(),
      updatedAt: new Date().toISOString(),
      settings,
      dismissedAlerts: s && Array.isArray(s.dismissed_alerts) ? s.dismissed_alerts : [],
      leads: (leadsRes.data || []).map(fromRow.leads),
      meetings: (mtgsRes.data || []).map(fromRow.meetings),
      quotes: (qtRes.data || []).map(fromRow.quotes),
      contracts,
      campaigns: (cmpRes.data || []).map(fromRow.campaigns),
      payments: (payRes.data || []).map(fromRow.payments),
      business_cards: (cardRes.data || []).map(fromRow.business_cards),
      proposals: (propRes.data || []).map(fromRow.proposals),
      hasGeminiKey: false
    };
  }

  async function upsertEntity(col, item) {
    const sb = initClient();
    const user = currentUser || await getSessionUser();
    if (!sb || !user) throw new Error('로그인이 필요합니다.');
    const row = toRow[col](item, user.id);
    const { error } = await sb.from(col).upsert(row, { onConflict: 'user_id,id' });
    if (error) throw error;
    return { ...item, updatedAt: row.updated_at };
  }

  async function removeEntity(col, id) {
    const sb = initClient();
    const user = currentUser || await getSessionUser();
    if (!sb || !user) throw new Error('로그인이 필요합니다.');
    const { error } = await sb.from(col).delete().eq('user_id', user.id).eq('id', id);
    if (error) throw error;
  }

  async function saveSettings(settings, dismissedAlerts = undefined) {
    const sb = initClient();
    const user = currentUser || await getSessionUser();
    if (!sb || !user) throw new Error('로그인이 필요합니다.');
    const row = {
      user_id: user.id,
      agency_name: settings.agencyName || '루미노미디어',
      ceo_name: settings.ceoName || '',
      business_number: settings.businessNumber || '',
      address: settings.address || '',
      phone: settings.phone || '',
      email: settings.email || '',
      bank_account: settings.bankAccount || '',
      default_alert_days: Number(settings.defaultAlertDays ?? 7),
      default_fee_rate: Number(settings.defaultFeeRate ?? 0),
      vat_included_by_default: Boolean(settings.vatIncludedByDefault),
      quote_template: (settings.quoteTemplate && typeof settings.quoteTemplate === 'object') ? settings.quoteTemplate : {},
      updated_at: new Date().toISOString()
    };
    if (Array.isArray(dismissedAlerts)) row.dismissed_alerts = dismissedAlerts;
    const { error } = await sb.from('user_settings').upsert(row, { onConflict: 'user_id' });
    if (error) throw error;
  }

  async function uploadContractImage(dataUrl, filename) {
    // Media policy: images & videos are stored ONLY in Google Drive (no Supabase Storage usage)
    if (global.LuminosGDrive && global.LuminosGDrive.isConnected()) {
      return global.LuminosGDrive.uploadDataUrl(dataUrl, filename, 'Contracts');
    }
    return {
      ok: true,
      url: '',
      skippedStorage: true,
      storage: 'none',
      filename
    };
  }

  async function migrateFromSnapshot(dbSnapshot) {
    const sb = initClient();
    const user = currentUser || await getSessionUser();
    if (!sb || !user) throw new Error('로그인이 필요합니다.');

    await saveSettings(dbSnapshot.settings || {}, dbSnapshot.dismissedAlerts || []);

    const cols = ['leads', 'meetings', 'quotes', 'contracts', 'campaigns', 'payments', 'business_cards', 'proposals'];
    let totalCount = 0;
    for (const col of cols) {
      const items = Array.isArray(dbSnapshot[col]) ? dbSnapshot[col] : [];
      if (items.length === 0) continue;
      const rows = items.map((x) => toRow[col](x, user.id));
      const { error } = await sb.from(col).upsert(rows, { onConflict: 'user_id,id' });
      if (error) throw error;
      totalCount += rows.length;
    }
    return { ok: true, totalCount };
  }

  async function googleOAuth(body) {
    const sb = initClient();
    const user = currentUser || await getSessionUser();
    if (!sb || !user) return { ok: false, error: 'NOT_SIGNED_IN' };
    const { data, error } = await sb.functions.invoke('google-oauth', { body });
    if (error) {
      let detail = null;
      try {
        if (error.context && typeof error.context.json === 'function') {
          detail = await error.context.json();
        }
      } catch { /* ignore */ }
      if (detail && (detail.error || detail.message)) {
        return { ok: false, error: detail.error || error.message, message: detail.message || '' };
      }
      return { ok: false, error: error.message || 'EDGE_FUNCTION_ERROR' };
    }
    return data || { ok: false };
  }

  global.AdFlowCloud = {
    config: DEFAULT_CONFIG,
    isAvailable,
    getSessionUser,
    getUser: () => currentUser,
    getMyProfile,
    listAllProfiles,
    updateUserProfile,
    signUp,
    signIn,
    signOut,
    loadAll,
    upsertEntity,
    removeEntity,
    saveSettings,
    uploadContractImage,
    migrateFromSnapshot,
    googleOAuth
  };
})(window);
