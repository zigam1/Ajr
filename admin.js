/* لوحة المطوّر — ذِكر Plus
   الأمان الحقيقي في الخادم: كل دالة admin_* في Postgres تتحقق أن البريد الموثّق من Google
   هو بريد مطوّر مسجّل في جدول admins. هذه الواجهة لا تمنح أي صلاحية بنفسها. */
(() => {
  'use strict';
  const Z = window.Zikr;
  if (!Z) return;
  const { $, $$, esc, toast } = Z;

  const KIND = { '1m': 'شهر', '3m': '3 أشهر', '6m': '6 أشهر', '1y': 'سنة', lifetime: 'مدى الحياة', custom: 'مدة مخصصة بالأيام' };
  const STATE = { active: 'نشطة', expiring: 'قاربت على الانتهاء', expired: 'منتهية', cancelled: 'ملغاة', lifetime: 'مدى الحياة' };
  const ACTION = { grant: 'تفعيل', extend: 'تمديد', cancel: 'إلغاء', reactivate: 'إعادة تفعيل' };
  const PLAN = { week: 'أسبوع', '1m': 'شهر', '3m': '3 أشهر', '6m': '6 أشهر', '1y': 'سنة' };
  const GSTATE = { available: 'متاح', used: 'مستخدم', expired: 'منتهي الصلاحية', cancelled: 'ملغي' };
  const GFILTERS = [['all', 'الكل'], ['available', 'متاح'], ['used', 'مستخدم'], ['expired', 'منتهي الصلاحية'], ['cancelled', 'ملغي']];
  const AUDIT = { gift_create: 'إنشاء أكواد هدايا', gift_redeem: 'استرداد هدية', gift_cancel: 'إلغاء كود هدية', maintenance_on: 'تفعيل وضع الصيانة', maintenance_off: 'إيقاف وضع الصيانة',
    content_create: 'إضافة محتوى', content_update: 'تعديل محتوى', content_delete: 'حذف محتوى', content_on: 'تفعيل محتوى', content_off: 'إيقاف محتوى' };
  const FILTERS = [['all', 'الكل'], ['active', 'نشطة'], ['expiring', 'قاربت على الانتهاء'], ['expired', 'منتهية'], ['cancelled', 'ملغاة'], ['lifetime', 'مدى الحياة']];
  const ERR = {
    AUTH_REQUIRED: 'سجّل الدخول أولًا.',
    FORBIDDEN: 'ليست لديك صلاحية لهذه العملية.',
    BAD_EMAIL: 'البريد الإلكتروني غير صالح.',
    BAD_KIND: 'مدة الاشتراك غير صالحة.',
    BAD_DAYS: 'المدة المخصصة من 1 إلى 3650 يومًا.',
    NOT_FOUND: 'لا توجد عضوية لهذا البريد.',
    ALREADY_CANCELLED: 'هذه العضوية ملغاة أصلًا.',
    NOT_CANCELLED: 'هذه العضوية ليست ملغاة.',
    NOTE_TOO_LONG: 'الملاحظة أطول من 500 حرف.',
    BAD_FILTER: 'فلتر غير معروف.',
    BAD_PLAN: 'مدة الهدية غير صالحة.',
    BAD_COUNT: 'عدد الأكواد من 1 إلى 100.',
    BAD_EXPIRY: 'تاريخ انتهاء الكود يجب أن يكون في المستقبل.',
    GIFT_NOT_CANCELLABLE: 'لا يمكن إلغاء هذا الكود (مستخدم أو ملغى أصلًا).',
    MESSAGE_TOO_LONG: 'رسالة الصيانة أطول من 300 حرف.',
    GENERATION_FAILED: 'تعذّر توليد الأكواد، حاول مرة أخرى.',
    BAD_DATA: 'بيانات غير صالحة.',
    BAD_VALUE: 'قيمة غير صالحة.',
    TITLE_REQUIRED: 'اكتب اسمًا للعنصر.',
    TITLE_TOO_LONG: 'الاسم أطول من 80 حرفًا.',
    BAD_SCOPE: 'مكان العرض غير صالح.',
    BAD_LINK: 'الرابط غير صالح. استخدم رابطًا يبدأ بـ https:// أو مسارًا داخليًا مثل #plus.',
    LINK_TEXT_TOO_LONG: 'نص الرابط أطول من 60 حرفًا.',
    ALT_TOO_LONG: 'الوصف البديل أطول من 120 حرفًا.',
    BAD_COLOR: 'اللون غير صالح.',
    BAD_DATES: 'تاريخ النهاية يجب أن يكون بعد تاريخ البداية.',
    IMAGE_REQUIRED: 'اختر صورة أولًا.',
    IMAGE_TOO_LARGE: 'الصورة كبيرة جدًا بعد المعالجة. جرّب صورة أصغر.',
    BAD_IMAGE: 'صيغة الصورة غير مدعومة. المسموح PNG أو JPG أو WebP.',
    BAD_PLACEMENT: 'مكان الصورة غير صالح.',
    TEXT_REQUIRED: 'اكتب نص الرسالة.',
    TEXT_TOO_LONG: 'نص الرسالة أطول من 300 حرف.',
    TOO_MANY_ITEMS: 'وصلت للحد الأقصى (60 عنصرًا). احذف عناصر قديمة أولًا.',
    IMG_TYPE: 'الملف ليس صورة مدعومة. المسموح PNG أو JPG أو WebP أو GIF.',
    IMG_BIG: 'تعذّر تصغير الصورة للحجم المسموح. جرّب صورة أخرى.',
    IMG_FAIL: 'تعذّر قراءة الصورة. جرّب صورة أخرى.',
    IMG_BUSY: 'انتظر حتى ينتهي تجهيز الصورة ثم احفظ.'
  };
  const errMsg = e => {
    const m = (e && e.message) || '';
    for (const k in ERR) if (m.includes(k)) return ERR[k];
    if (/Could not find the function|schema cache/i.test(m)) return 'الدالة غير موجودة على الخادم. شغّل ملفات schema_plus.sql إلى schema_plus4.sql في Supabase.';
    return 'تعذّرت العملية. تحقق من الاتصال وأن ملفات schema_plus*.sql شُغِّلت في Supabase.';
  };

  const dFmt = Z.makeFmt('ar-SA-u-ca-gregory-nu-latn', { day: 'numeric', month: 'short', year: 'numeric' });
  const tFmt = Z.makeFmt('ar-SA-u-ca-gregory-nu-latn', { day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit' });
  const fd = iso => (dFmt && iso) ? dFmt.format(new Date(iso)) : '—';
  const ft = iso => (tFmt && iso) ? tFmt.format(new Date(iso)) : '—';

  let lastUid;
  let ctx = { ready: false, tab: 'members', filter: 'all', search: '', stats: null, members: [], log: [], admin: null, busy: false,
    site: null, ct: { items: [], filter: 'all', loaded: false, err: null, imgs: {}, draft: null }, gifts: { state: 'all', counts: null, items: [], more: false }, giftNew: null, logKind: 'members', audit: [] };
  const host = () => $('#adminBody');
  const onAdminPage = () => (location.hash.replace(/^#/, '').split('/')[0] === 'admin');

  async function rpc(name, args) {
    const { data, error } = await Z.sb.rpc(name, args || {});
    if (error) throw error;
    return data;
  }

  /* ===== الدخول والتحقق ===== */
  async function init() {
    const h = host();
    if (!h) return;
    ctx.ready = false;
    h.innerHTML = '<div class="ch-card center"><p class="muted">جارٍ التحقق من الصلاحية…</p></div>';
    if (!Z.sb) { h.innerHTML = gate('الخدمة غير مهيأة', 'لم يُربط الموقع بـ Supabase بعد.'); return; }
    const { data: ses } = await Z.sb.auth.getSession();
    lastUid = ses.session ? ses.session.user.id : null;
    if (!ses.session) {
      h.innerHTML = gate('لوحة المطوّر', 'سجّل الدخول بحساب Google الخاص بالمطوّر.', '<button class="btn primary" type="button" data-act="ad-login">تسجيل الدخول باستخدام Google</button>');
      return;
    }
    let me;
    try { me = await rpc('get_my_plus'); }
    catch (e) { h.innerHTML = gate('تعذّر التحقق', errMsg(e)); return; }
    if (!me.is_admin) {
      h.innerHTML = gate('غير مصرّح', `هذا الحساب لا يملك صلاحية المطوّر.${me.email ? ` <span dir="ltr">(${esc(me.email)})</span>` : ''}${me.verified ? '' : ' بريد الحساب غير موثّق من Google.'}`);
      return;
    }
    ctx.admin = me.email;
    ctx.ready = true;
    renderShell();
    await Promise.all([loadStats(), loadMembers(), loadSite()]);
  }

  function gate(title, msg, extra) {
    return `<div class="ch-card center"><h2 id="adminTitle">${esc(title)}</h2><p>${msg}</p>${extra || ''}</div>`;
  }

  /* ===== الهيكل ===== */
  function renderShell() {
    host().innerHTML = `
      <div class="ad-head">
        <h1 id="adminTitle" class="page-title">لوحة المطوّر</h1>
        <p class="muted">مسجّل بصفتك: <span dir="ltr">${esc(ctx.admin)}</span></p>
      </div>
      <div class="ad-site" id="adSite"></div>
      <div class="ad-stats" id="adStats"></div>
      <div class="ad-tabs" role="tablist" aria-label="أقسام اللوحة">
        ${[['members', 'المشتركون'], ['add', 'إضافة عضوية'], ['gifts', 'أكواد الهدايا'], ['content', 'المحتوى والإعلانات'], ['log', 'سجل العمليات']].map(([k, t]) =>
          `<button type="button" role="tab" class="ad-tab${ctx.tab === k ? ' active' : ''}" aria-selected="${ctx.tab === k}" data-tab="${k}">${t}</button>`).join('')}
      </div>
      <div id="adPane"></div>`;
    paintStats();
    paintSite();
    paintPane();
  }

  function paintStats() {
    const el = $('#adStats');
    if (!el) return;
    const s = ctx.stats;
    const items = [['إجمالي المشتركين', 'total'], ['الاشتراكات النشطة', 'active'], ['المنتهية', 'expired'], ['قاربت على الانتهاء (7 أيام)', 'expiring'], ['الملغاة', 'cancelled'], ['مدى الحياة', 'lifetime']];
    el.innerHTML = items.map(([t, k]) => `<div class="ad-stat"><b>${s ? s[k] : '…'}</b><span>${t}</span></div>`).join('');
  }

  function paintPane() {
    const el = $('#adPane');
    if (!el) return;
    if (ctx.tab === 'add') el.innerHTML = addHTML();
    else if (ctx.tab === 'gifts') { el.innerHTML = giftsShell(); paintGiftNew(); paintGiftList(); if (!ctx.gifts.counts) loadGifts(true); }
    else if (ctx.tab === 'content') { el.innerHTML = contentShell(); paintContent(); if (!ctx.ct.loaded) loadContent(); }
    else if (ctx.tab === 'log') { el.innerHTML = '<p class="muted">جارٍ التحميل…</p>'; loadLog(); }
    else { el.innerHTML = membersShell(); paintMembers(); }
  }

  /* ===== البيانات ===== */
  async function loadStats() {
    try { ctx.stats = await rpc('admin_stats'); } catch (e) { toast(errMsg(e)); }
    paintStats();
  }
  async function loadMembers() {
    try { ctx.members = await rpc('admin_list', { p_search: ctx.search, p_filter: ctx.filter }); }
    catch (e) { toast(errMsg(e)); ctx.members = []; }
    if (ctx.tab === 'members') paintMembers();
  }
  async function loadLog() {
    try {
      if (ctx.logKind === 'audit') ctx.audit = await rpc('admin_audit', { p_limit: 100 });
      else ctx.log = await rpc('admin_log', { p_limit: 100, p_email: null });
    } catch (e) { toast(errMsg(e)); ctx.log = []; ctx.audit = []; }
    if (ctx.tab === 'log') { const el = $('#adPane'); if (el) el.innerHTML = logHTML(); }
  }
  const refresh = () => Promise.all([loadStats(), loadMembers()]);

  /* ===== المشتركون ===== */
  function membersShell() {
    return `<div class="ad-tools">
        <label class="search"><svg class="i" viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m21 21-4.3-4.3"/></svg>
          <input id="adSearch" type="search" dir="ltr" placeholder="ابحث بالبريد الإلكتروني" autocomplete="off" value="${esc(ctx.search)}"></label>
        <div class="ad-filters" role="group" aria-label="تصفية الحالة">${FILTERS.map(([k, t]) =>
          `<button type="button" class="ad-chip${ctx.filter === k ? ' active' : ''}" aria-pressed="${ctx.filter === k}" data-filter="${k}">${t}</button>`).join('')}</div>
      </div>
      <div id="adList"></div>`;
  }

  function paintMembers() {
    const el = $('#adList');
    if (!el) return;
    if (!ctx.members.length) { el.innerHTML = '<p class="empty">لا توجد نتائج.</p>'; return; }
    el.innerHTML = `<p class="muted ad-count">${ctx.members.length} نتيجة</p>` + ctx.members.map(m => {
      const left = m.is_lifetime ? '' : (m.days_left != null ? ` — متبقي ${m.days_left} يومًا` : '');
      return `<article class="ad-row" data-email="${esc(m.email)}">
        <div class="ad-main"><b dir="ltr">${esc(m.email)}</b><span class="ad-state s-${esc(m.state)}">${esc(STATE[m.state] || m.state)}</span></div>
        <p class="ad-meta">البداية: ${esc(fd(m.started_at))} — الانتهاء: ${m.is_lifetime ? 'لا ينتهي' : esc(fd(m.ends_at))}${esc(left)}</p>
        ${m.note ? `<p class="ad-note">${esc(m.note)}</p>` : ''}
        <div class="ad-actions">
          <button class="btn small" type="button" data-row="extend">تمديد</button>
          ${m.state === 'cancelled'
            ? '<button class="btn small" type="button" data-row="reactivate">إعادة تفعيل</button>'
            : '<button class="btn small danger" type="button" data-row="cancel">إلغاء العضوية</button>'}
          <button class="btn small" type="button" data-row="history">السجل</button>
        </div>
      </article>`;
    }).join('');
  }

  /* ===== إضافة عضوية ===== */
  function durationFields(prefix) {
    return `<label class="field"><span>مدة الاشتراك</span>
        <select id="${prefix}Kind">${Object.entries(KIND).map(([k, t]) => `<option value="${k}"${k === '1m' ? ' selected' : ''}>${t}</option>`).join('')}</select></label>
      <label class="field" id="${prefix}DaysWrap" hidden><span>عدد الأيام</span>
        <input id="${prefix}Days" class="txt" type="number" min="1" max="3650" inputmode="numeric" value="30"></label>
      <label class="field col"><span>ملاحظة إدارية (اختيارية)</span>
        <textarea id="${prefix}Note" class="txt area" maxlength="500" rows="2" placeholder="مثال: تحويل بنكي رقم ..."></textarea></label>`;
  }

  function addHTML() {
    return `<form id="adAddForm" class="panel" novalidate>
      <h2>إضافة عضوية</h2>
      <label class="field col"><span>البريد الإلكتروني للمستخدم</span>
        <input id="adEmail" class="txt" type="email" dir="ltr" required autocomplete="off" placeholder="name@gmail.com"></label>
      <p class="note">اكتب البريد كما يظهر في حساب Google الذي يسجّل به المستخدم الدخول. العضوية تُربط بهذا البريد حرفيًا.</p>
      ${durationFields('adAdd')}
      <p class="note">إن كانت لديه عضوية فعّالة تُضاف المدة إلى تاريخ انتهائها الحالي، وإلا تبدأ من الآن.</p>
      <button class="btn primary big" type="submit" id="adAddBtn">تفعيل العضوية</button>
    </form>`;
  }

  function readDuration(prefix) {
    const kind = $(`#${prefix}Kind`).value;
    const days = kind === 'custom' ? parseInt($(`#${prefix}Days`).value, 10) : null;
    const note = $(`#${prefix}Note`).value.trim();
    return { kind, days, note };
  }
  const kindLabel = (kind, days) => (kind === 'custom' ? `${days} يومًا` : KIND[kind]);

  /* ===== السجل ===== */
  function logLine(l) {
    const range = (l.action === 'grant' || l.action === 'extend')
      ? `${esc(kindLabel(l.kind, l.days))} — ${l.now_lifetime ? 'مدى الحياة' : `حتى ${esc(fd(l.new_ends_at))}`}`
      : (l.now_lifetime ? 'مدى الحياة' : `الانتهاء ${esc(fd(l.new_ends_at))}`);
    return `<article class="ad-row log">
      <div class="ad-main"><b>${esc(ACTION[l.action] || l.action)}</b><span dir="ltr" class="ad-em">${esc(l.email)}</span></div>
      <p class="ad-meta">${range}</p>
      ${l.note ? `<p class="ad-note">${esc(l.note)}</p>` : ''}
      <p class="ad-meta">${esc(ft(l.created_at))} — ${l.admin_email === 'gift-redeem' ? 'استرداد هدية من المستخدم نفسه' : `بواسطة <span dir="ltr">${esc(l.admin_email)}</span>`}</p>
    </article>`;
  }
  function auditLine(a) {
    const d = a.detail || {};
    let t = '';
    if (a.action === 'gift_create') t = `${d.count} × ${esc(PLAN[d.plan] || d.plan)}${d.expires_at ? ` — صلاحية الأكواد حتى ${esc(fd(d.expires_at))}` : ' — بلا تاريخ انتهاء'}`;
    else if (a.action === 'gift_redeem') t = `${esc(PLAN[d.plan] || d.plan)} — الكود ••••${esc(d.last4 || '')}${d.extended ? ' (أُضيفت بعد اشتراك نشط)' : ''}`;
    else if (a.action === 'gift_cancel') t = `الكود ••••${esc(d.last4 || '')} (${esc(PLAN[d.plan] || d.plan)})`;
    else if (a.action.startsWith('content_')) t = `${d.kind === 'banner' ? 'بنر/صورة' : 'رسالة'}: ${esc(d.title || '')}`;
    else if (d.message) t = esc(d.message);
    return `<article class="ad-row log">
      <div class="ad-main"><b>${esc(AUDIT[a.action] || a.action)}</b><span dir="ltr" class="ad-em">${esc(a.actor_email)}</span></div>
      ${t ? `<p class="ad-meta">${t}</p>` : ''}
      ${d.note ? `<p class="ad-note">${esc(d.note)}</p>` : ''}
      <p class="ad-meta">${esc(ft(a.created_at))}</p></article>`;
  }
  function logSwitch() {
    return `<div class="ad-filters" role="group" aria-label="نوع السجل">${[['members', 'العضويات'], ['audit', 'الهدايا والصيانة والمحتوى']].map(([k, t]) =>
      `<button type="button" class="ad-chip${ctx.logKind === k ? ' active' : ''}" aria-pressed="${ctx.logKind === k}" data-logkind="${k}">${t}</button>`).join('')}</div>`;
  }
  function logHTML() {
    if (ctx.logKind === 'audit') {
      return logSwitch() + (ctx.audit.length ? `<p class="muted ad-count">آخر ${ctx.audit.length} عملية</p>${ctx.audit.map(auditLine).join('')}` : '<p class="empty">لا توجد عمليات بعد.</p>');
    }
    return logSwitch() + logListHTML();
  }
  function logListHTML() {
    return ctx.log.length ? `<p class="muted ad-count">آخر ${ctx.log.length} عملية</p>${ctx.log.map(logLine).join('')}` : '<p class="empty">لا توجد عمليات بعد.</p>';
  }


  /* ===== حالة الموقع (وضع الصيانة) ===== */
  async function loadSite() {
    try { ctx.site = await rpc('get_site_status'); } catch (e) { ctx.site = null; }
    paintSite();
  }
  function paintSite() {
    const el = $('#adSite');
    if (!el) return;
    const s = ctx.site;
    if (!s) { el.innerHTML = '<div class="panel"><h2>حالة الموقع</h2><p class="muted">تعذّر قراءة حالة الموقع. شغّل ملف schema_plus3.sql في Supabase.</p></div>'; return; }
    const keep = $('#adMaintMsg') ? $('#adMaintMsg').value : (s.message || '');
    el.innerHTML = `<div class="panel ad-site-card${s.maintenance ? ' on' : ''}">
      <div class="ad-main"><h2>حالة الموقع</h2>
        <span class="ad-state ${s.maintenance ? 's-expiring' : 's-active'}">${s.maintenance ? 'وضع الصيانة مفعّل' : 'الموقع يعمل بشكل طبيعي'}</span></div>
      <p class="muted">${s.maintenance
        ? 'الزوار يرون قسم مواقيت الصلاة فقط مع رسالة اعتذار فوقه وتحته. لوحة المطوّر تبقى متاحة لك.'
        : 'عند تفعيل الصيانة يرى الزوار قسم مواقيت الصلاة فقط مع رسالة اعتذار فوقه وتحته، وتُخفى بقية الأقسام.'}</p>
      <label class="field col"><span>رسالة الاعتذار (اختيارية)</span>
        <textarea id="adMaintMsg" class="txt area" maxlength="300" rows="2" placeholder="نعتذر، الموقع تحت الصيانة لغرض التحسين، وستعود بقية الأقسام قريبًا بإذن الله.">${esc(keep)}</textarea></label>
      <div class="ad-actions">
        ${s.maintenance
          ? '<button class="btn gold" type="button" data-site="off">إيقاف وضع الصيانة</button><button class="btn" type="button" data-site="save">حفظ الرسالة</button>'
          : '<button class="btn danger" type="button" data-site="on">تفعيل وضع الصيانة</button>'}
      </div></div>`;
  }
  async function setMaintenance(on, skipConfirm) {
    const msg = ($('#adMaintMsg').value || '').trim();
    if (msg.length > 300) { toast(ERR.MESSAGE_TOO_LONG); return; }
    if (on === true && !skipConfirm && !confirm('تفعيل وضع الصيانة؟\n\nسيرى كل الزوار قسم مواقيت الصلاة فقط، وتُخفى الأقسام الأخرى (الأذكار، التحدي، Plus...) حتى توقف الصيانة.')) return;
    try {
      ctx.site = await rpc('admin_set_maintenance', { p_on: on, p_message: msg || null });
      if (Z.setSiteStatus) Z.setSiteStatus(ctx.site);
      toast(on ? 'تم تفعيل وضع الصيانة' : 'عاد الموقع للعمل بشكل طبيعي');
      paintSite();
    } catch (e) { toast(errMsg(e)); }
  }

  /* ===== أكواد الهدايا ===== */
  async function copyText(t) {
    try { await navigator.clipboard.writeText(t); return true; } catch (e) { /* بديل للمتصفحات القديمة */ }
    try {
      const ta = document.createElement('textarea');
      ta.value = t; ta.setAttribute('readonly', ''); ta.style.cssText = 'position:fixed;top:-1000px';
      document.body.appendChild(ta); ta.select();
      const ok = document.execCommand('copy'); ta.remove(); return ok;
    } catch (e) { return false; }
  }
  const todayRy = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Riyadh' }).format(new Date());

  function giftsShell() {
    return `<form id="adGiftForm" class="panel" novalidate>
        <h2>إنشاء أكواد هدايا</h2>
        <label class="field"><span>مدة اشتراك Plus</span>
          <select id="adGiftPlan">${Object.entries(PLAN).map(([k, t]) => `<option value="${k}"${k === '1m' ? ' selected' : ''}>${t}</option>`).join('')}</select></label>
        <label class="field"><span>عدد الأكواد (1 إلى 100)</span>
          <input id="adGiftCount" class="txt" type="number" min="1" max="100" inputmode="numeric" value="1"></label>
        <label class="field"><span>صلاحية الكود حتى (اختياري)</span>
          <input id="adGiftExp" class="txt" type="date" min="${todayRy()}"></label>
        <p class="note">إن تركت التاريخ فارغًا لا ينتهي الكود. ينتهي الكود في آخر ذلك اليوم بتوقيت الرياض. هذا تاريخ انتهاء صلاحية الكود لا مدة الاشتراك.</p>
        <label class="field col"><span>ملاحظة (اختيارية، تظهر لك فقط)</span>
          <input id="adGiftNote" class="txt" maxlength="200" placeholder="مثال: هدايا العيد"></label>
        <button class="btn gold big" type="submit" id="adGiftBtn">إنشاء</button>
      </form>
      <div id="adGiftNew"></div>
      <h2 class="sec-title">الأكواد المنشأة</h2>
      <div class="ad-filters" id="adGiftFilters" role="group" aria-label="حالة الكود"></div>
      <div id="adGiftList"></div>`;
  }

  function paintGiftNew() {
    const el = $('#adGiftNew');
    if (!el) return;
    const g = ctx.giftNew;
    if (!g) { el.innerHTML = ''; return; }
    el.innerHTML = `<div class="panel ad-gift-new" aria-live="polite">
      <h2>تم إنشاء ${g.codes.length} ${g.codes.length === 1 ? 'كود' : 'كودًا'} — ${esc(PLAN[g.plan])}</h2>
      <p class="note warn">انسخ الأكواد الآن. لأسباب أمنية لا تُحفظ الأكواد نصًّا، فلن تظهر كاملة مرة أخرى بعد إغلاق هذه الصفحة.</p>
      <div class="ad-codes">${g.codes.map(c => `<div class="ad-code"><code dir="ltr">${esc(c)}</code><button class="btn small" type="button" data-copy="${esc(c)}">نسخ</button></div>`).join('')}</div>
      <div class="ad-actions"><button class="btn gold" type="button" data-copy-all>نسخ الكل</button><button class="btn" type="button" data-gift-hide>إخفاء</button></div></div>`;
  }

  function paintGiftList() {
    const g = ctx.gifts;
    const f = $('#adGiftFilters');
    if (f) f.innerHTML = GFILTERS.map(([k, t]) =>
      `<button type="button" class="ad-chip${g.state === k ? ' active' : ''}" aria-pressed="${g.state === k}" data-gfilter="${k}">${t}${g.counts ? ` (${g.counts[k]})` : ''}</button>`).join('');
    const el = $('#adGiftList');
    if (!el) return;
    if (!g.counts) { el.innerHTML = '<p class="muted">جارٍ التحميل…</p>'; return; }
    if (!g.items.length) { el.innerHTML = '<p class="empty">لا توجد أكواد في هذه الحالة.</p>'; return; }
    el.innerHTML = g.items.map(x => `<article class="ad-row gift" data-gid="${esc(x.id)}">
        <div class="ad-main"><b dir="ltr" class="gift-code">••••-••••-••••-${esc(x.last4)}</b><span class="ad-state g-${esc(x.state)}">${esc(GSTATE[x.state] || x.state)}</span></div>
        <div class="ad-gmeta">
          <span><i>المدة</i> ${esc(PLAN[x.plan] || x.plan)}</span>
          <span><i>الإنشاء</i> ${esc(fd(x.created_at))}</span>
          <span><i>انتهاء الكود</i> ${x.expires_at ? esc(fd(x.expires_at)) : 'بلا تاريخ'}</span>
          <span><i>الاستخدام</i> ${x.used_at ? `${esc(fd(x.used_at))} — <span dir="ltr">${esc(x.used_email || '')}</span>` : '—'}</span>
        </div>
        ${x.note ? `<p class="ad-note">${esc(x.note)}</p>` : ''}
        ${x.state === 'available' || x.state === 'expired' ? '<div class="ad-actions"><button class="btn small danger" type="button" data-gift-cancel>إلغاء الكود</button></div>' : ''}
      </article>`).join('') + (g.more ? '<button class="btn" type="button" data-gift-more>عرض المزيد</button>' : '');
  }

  async function loadGifts(reset) {
    const g = ctx.gifts;
    try {
      const r = await rpc('admin_gift_list', { p_state: g.state, p_limit: 30, p_offset: reset ? 0 : g.items.length });
      g.counts = r.counts;
      g.items = reset ? r.items : g.items.concat(r.items);
      g.more = r.items.length === 30;
    } catch (e) { toast(errMsg(e)); if (!g.counts) g.counts = { all: 0, available: 0, used: 0, expired: 0, cancelled: 0 }; }
    if (ctx.tab === 'gifts') paintGiftList();
  }

  /* ===== إدارة المحتوى والإعلانات ===== */
  const CT_PLACE = { top: 'أعلى الصفحة', bottom: 'أسفل الصفحة', logo: 'شعار بجوار اسم الموقع' };
  const CT_SCOPE = { home: 'الصفحة الرئيسية فقط', all: 'جميع صفحات الموقع' };
  const CT_MAXB64 = 330000;                 // حد حجم الصورة بعد المعالجة (نص base64)
  const CT_COLOR = /^#[0-9a-fA-F]{6}$/;
  const CT_LINK = /^(https?:\/\/[^\s<>"]+|#[a-z0-9/_-]*)$/;
  const ctFilters = [['all', 'الكل'], ['banner', 'البنرات والصور'], ['message', 'الرسائل الثابتة']];

  const ctState = it => {
    const now = Date.now();
    if (!it.active) return ['متوقف', 's-off'];
    if (it.start_at && new Date(it.start_at).getTime() > now) return ['مجدول', 's-expiring'];
    if (it.end_at && new Date(it.end_at).getTime() <= now) return ['منتهي', 's-expired'];
    return ['مفعّل', 's-active'];
  };
  const ctWhen = it => {
    if (!it.start_at && !it.end_at) return 'بلا تاريخ بداية أو نهاية';
    return `${it.start_at ? `من ${ft(it.start_at)}` : 'من الآن'} ${it.end_at ? `إلى ${ft(it.end_at)}` : 'بلا نهاية'}`;
  };
  // التواريخ تُدخَل وتُعرض بتوقيت الرياض
  const toRy = iso => iso ? new Date(new Date(iso).getTime() + 3 * 3600e3).toISOString().slice(0, 16) : '';
  const fromRy = v => v ? `${v}${v.length === 16 ? ':00' : ''}+03:00` : null;
  const lum = hex => {
    const c = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255).map(v => v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4));
    return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
  };
  const contrast = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };

  async function loadContent() {
    try { ctx.ct.items = await rpc('admin_content_list'); ctx.ct.err = null; }
    catch (e) { ctx.ct.items = []; ctx.ct.err = errMsg(e); }
    ctx.ct.loaded = true;
    if (ctx.tab === 'content') paintContent();
  }

  function contentShell() {
    return `<section class="panel">
        <h2>إدارة المحتوى والإعلانات</h2>
        <p class="muted">أضف بنرات وصورًا ورسائل ثابتة تظهر لزوار الموقع. تظهر التعديلات للجميع تلقائيًا دون تحديث يدوي.</p>
        <div class="ct-add">
          <button class="btn gold" type="button" data-ct="new-banner">+ بنر أو صورة</button>
          <button class="btn" type="button" data-ct="new-message">+ رسالة ثابتة</button>
        </div>
        <p class="note">لا تُعرض أي إعلانات تلقائيًا: كل ما يراه الزوار هو ما تضيفه وتفعّله بنفسك. العنصر الجديد يبدأ «متوقفًا» حتى تفعّله.</p>
      </section>
      <div class="ad-filters" id="ctFilters" role="group" aria-label="نوع العنصر"></div>
      <div id="ctList"></div>`;
  }

  function paintContent() {
    const f = $('#ctFilters'), l = $('#ctList');
    if (!f || !l) return;
    f.innerHTML = ctFilters.map(([k, t]) => `<button type="button" class="ad-chip${ctx.ct.filter === k ? ' active' : ''}" aria-pressed="${ctx.ct.filter === k}" data-ctfilter="${k}">${t}</button>`).join('');
    if (!ctx.ct.loaded) { l.innerHTML = '<p class="muted">جارٍ التحميل…</p>'; return; }
    if (ctx.ct.err) { l.innerHTML = `<p class="empty">${esc(ctx.ct.err)}<br>تأكد من تشغيل ملف schema_plus4.sql في Supabase.</p>`; return; }
    const all = ctx.ct.items;
    const list = all.filter(i => ctx.ct.filter === 'all' || i.kind === ctx.ct.filter);
    if (!list.length) { l.innerHTML = `<p class="empty">${all.length ? 'لا عناصر في هذا القسم.' : 'لم تُضف أي عناصر بعد. استخدم الأزرار أعلاه للبدء.'}</p>`; return; }
    const pos = {};
    ['banner', 'message'].forEach(k => { const a = all.filter(i => i.kind === k); a.forEach((i, n) => { pos[i.id] = { first: n === 0, last: n === a.length - 1 }; }); });
    l.innerHTML = `<p class="muted ad-count">${list.length} ${list.length === 1 ? 'عنصر' : 'عناصر'}</p>` + list.map(it => {
      const [st, cls] = ctState(it);
      const isB = it.kind === 'banner';
      const bg = CT_COLOR.test(it.bg_color || '') ? it.bg_color : '', fg = CT_COLOR.test(it.text_color || '') ? it.text_color : '';
      const thumb = isB ? `<img class="ct-thumb" data-cimg="${esc(it.id)}" alt="" hidden><div class="ct-thumb ph" data-cph="${esc(it.id)}">…</div>`
        : `<div class="ct-thumb ph" style="${bg ? `background:${bg};` : ''}${fg ? `color:${fg};` : ''}">رسالة</div>`;
      const meta = isB
        ? `${CT_PLACE[it.placement] || ''}${it.placement === 'logo' ? '' : ` · ${CT_SCOPE[it.scope] || ''}`}`
        : `${it.pinned ? 'مثبّتة أعلى الموقع' : 'أعلى الصفحة'} · ${CT_SCOPE[it.scope] || ''}`;
      return `<article class="ad-row ct-row" data-cid="${esc(it.id)}">
        ${thumb}
        <div class="ct-body">
          <div class="ad-main"><b>${esc(it.title)}</b><span class="ad-state ${cls}">${st}</span></div>
          <p class="ad-meta">${isB ? 'بنر/صورة' : 'رسالة'} · ${esc(meta)}</p>
          <p class="ad-meta">${esc(ctWhen(it))}</p>
          ${!isB && it.body ? `<p class="ad-note">${esc(it.body)}</p>` : ''}
        </div>
        <div class="ad-actions">
          <button class="btn small" type="button" data-ct="edit">تعديل</button>
          <button class="btn small" type="button" data-ct="toggle">${it.active ? 'إيقاف' : 'تفعيل'}</button>
          <button class="btn small" type="button" data-ct="up" aria-label="تقديم في الترتيب"${pos[it.id].first ? ' disabled' : ''}>▲</button>
          <button class="btn small" type="button" data-ct="down" aria-label="تأخير في الترتيب"${pos[it.id].last ? ' disabled' : ''}>▼</button>
          <button class="btn small danger" type="button" data-ct="delete">حذف</button>
        </div></article>`;
    }).join('');
    hydrateThumbs();
  }

  async function adminImg(it) {
    const k = it.id + ':' + it.v;
    if (ctx.ct.imgs[k]) return ctx.ct.imgs[k];
    try { const d = await rpc('get_content_image', { p_id: it.id }); if (d) ctx.ct.imgs[k] = d; return d || null; } catch (e) { return null; }
  }
  async function hydrateThumbs() {
    for (const img of $$('#ctList [data-cimg]')) {
      if (!img.isConnected) return;
      const it = ctx.ct.items.find(x => x.id === img.dataset.cimg);
      if (!it) continue;
      const src = await adminImg(it);
      if (!img.isConnected) return;
      const ph = $(`[data-cph="${CSS.escape(it.id)}"]`);
      if (src) { img.src = src; img.hidden = false; if (ph) ph.hidden = true; } else if (ph) ph.textContent = 'بلا صورة';
    }
  }

  /* ----- معالجة الصورة: تصغير وضغط في المتصفح قبل الرفع ----- */
  async function decodeImg(file) {
    try { return await createImageBitmap(file); } catch (e) { /* بديل للمتصفحات القديمة */ }
    return await new Promise((res, rej) => {
      const url = URL.createObjectURL(file), im = new Image();
      im.onload = () => { URL.revokeObjectURL(url); res(im); };
      im.onerror = () => { URL.revokeObjectURL(url); rej(new Error('IMG_FAIL')); };
      im.src = url;
    });
  }
  function encodeCanvas(c, logo) {
    for (const q of [0.86, 0.74, 0.62, 0.5]) {
      let url = c.toDataURL('image/webp', q);
      if (!url.startsWith('data:image/webp')) {
        if (logo) { url = c.toDataURL('image/png'); if (url.length <= CT_MAXB64) return url; return null; }   // PNG يحفظ الشفافية
        const w = document.createElement('canvas'); w.width = c.width; w.height = c.height;
        const g = w.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, w.width, w.height); g.drawImage(c, 0, 0);
        url = w.toDataURL('image/jpeg', q);
      }
      if (url.length <= CT_MAXB64) return url;
    }
    return null;
  }
  async function prepImage(file, placement) {
    if (!file || !/^image\/(png|jpeg|webp|gif)$/.test(file.type)) throw new Error('IMG_TYPE');
    if (file.size > 15 * 1024 * 1024) throw new Error('IMG_BIG');
    let bmp;
    try { bmp = await decodeImg(file); } catch (e) { throw new Error('IMG_FAIL'); }
    const w0 = bmp.naturalWidth || bmp.width, h0 = bmp.naturalHeight || bmp.height;
    if (!w0 || !h0) throw new Error('IMG_FAIL');
    const logo = placement === 'logo';
    let scale = Math.min(1, (logo ? 256 : 1400) / Math.max(w0, h0));
    for (let i = 0; i < 6; i++) {
      const c = document.createElement('canvas');
      c.width = Math.max(1, Math.round(w0 * scale)); c.height = Math.max(1, Math.round(h0 * scale));
      c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height);
      const url = encodeCanvas(c, logo);
      if (url) { if (bmp.close) bmp.close(); return { url, w: c.width, h: c.height }; }
      scale *= 0.8;
    }
    throw new Error('IMG_BIG');
  }

  /* ----- محرّر العنصر ----- */
  const optHTML = (map, cur) => Object.entries(map).map(([k, t]) => `<option value="${k}"${k === cur ? ' selected' : ''}>${t}</option>`).join('');

  function formHTML(d) {
    const isB = d.kind === 'banner';
    const defColors = !(d.bg_color || d.text_color);
    const common = `
      <div class="row2">
        <label class="field col"><span>تاريخ ووقت البداية (اختياري، بتوقيت الرياض)</span>
          <input class="txt" type="datetime-local" name="start" value="${esc(toRy(d.start_at))}"></label>
        <label class="field col"><span>تاريخ ووقت النهاية (اختياري)</span>
          <input class="txt" type="datetime-local" name="end" value="${esc(toRy(d.end_at))}"></label>
      </div>
      <label class="chk"><input type="checkbox" name="active"${d.active ? ' checked' : ''}> <span>تفعيل (يظهر للزوار)</span></label>
      <p class="ct-hint">بدون تفعيل يُحفظ العنصر ولا يراه الزوار. إن حددت تاريخًا يظهر ويختفي تلقائيًا في وقته.</p>`;
    if (isB) return `<div class="ct-form" id="ctForm">
      <label class="field col"><span>اسم العنصر (يظهر لك فقط)</span>
        <input class="txt" name="title" maxlength="80" value="${esc(d.title || '')}" placeholder="مثال: بنر رمضان"></label>
      <div class="field col"><span>الصورة من جهازك</span>
        <input class="txt" type="file" id="ctFile" accept="image/png,image/jpeg,image/webp,image/gif">
        <span class="ct-file-name" id="ctFileName">${d.id ? 'الصورة الحالية محفوظة. اختر ملفًا فقط إن أردت استبدالها.' : 'PNG أو JPG أو WebP. تُصغَّر وتُضغط تلقائيًا.'}</span></div>
      <label class="field col"><span>وصف الصورة (لقارئات الشاشة، اختياري)</span>
        <input class="txt" name="alt" maxlength="120" value="${esc(d.alt || '')}"></label>
      <label class="field col"><span>مكان ظهور الصورة</span>
        <select name="placement">${optHTML(CT_PLACE, d.placement || 'top')}</select></label>
      <div id="ctBannerOnly">
        <label class="field col"><span>الرابط عند الضغط على الصورة (اختياري)</span>
          <input class="txt" name="link_url" dir="ltr" maxlength="500" inputmode="url" value="${esc(d.link_url || '')}" placeholder="https://example.com"></label>
        <label class="field col"><span>مكان العرض</span>
          <select name="scope">${optHTML(CT_SCOPE, d.scope || 'all')}</select></label>
      </div>
      ${common}
      <div class="ct-prev" id="ctPrev" aria-live="polite"></div></div>`;
    return `<div class="ct-form" id="ctForm">
      <label class="field col"><span>نص الرسالة <small class="muted" id="ctCount"></small></span>
        <textarea class="txt area" name="body" maxlength="300" rows="3" placeholder="اكتب الرسالة التي تظهر لجميع الزوار">${esc(d.body || '')}</textarea></label>
      <div class="row2">
        <label class="field col"><span>رابط داخل الرسالة (اختياري)</span>
          <input class="txt" name="link_url" dir="ltr" maxlength="500" inputmode="url" value="${esc(d.link_url || '')}" placeholder="https://example.com"></label>
        <label class="field col"><span>نص الرابط</span>
          <input class="txt" name="link_text" maxlength="60" value="${esc(d.link_text || '')}" placeholder="المزيد"></label>
      </div>
      <label class="chk"><input type="checkbox" name="defcolors"${defColors ? ' checked' : ''}> <span>ألوان الموقع الافتراضية</span></label>
      <div class="ct-colors" id="ctColors"${defColors ? ' hidden' : ''}>
        <label><span>لون الخلفية</span><input type="color" name="bg" value="${esc(CT_COLOR.test(d.bg_color || '') ? d.bg_color : '#1b3a73')}"></label>
        <label><span>لون الخط</span><input type="color" name="fg" value="${esc(CT_COLOR.test(d.text_color || '') ? d.text_color : '#ffffff')}"></label>
      </div>
      <label class="chk"><input type="checkbox" name="pinned"${d.pinned ? ' checked' : ''}> <span>تثبيت أعلى الموقع (تبقى ظاهرة عند التمرير)</span></label>
      <label class="field col"><span>مكان العرض</span>
        <select name="scope">${optHTML(CT_SCOPE, d.scope || 'all')}</select></label>
      ${common}
      <div class="ct-prev" id="ctPrev" aria-live="polite"></div></div>`;
  }

  async function openContentEditor(it, kind) {
    const d = it ? { ...it } : { kind, active: false, scope: 'all', placement: 'top', pinned: false };
    ctx.ct.draft = { id: it ? it.id : null, kind: d.kind, newImg: null, existing: null, busy: false };
    if (it && it.kind === 'banner') ctx.ct.draft.existing = await adminImg(it);
    const title = it ? 'تعديل العنصر' : (kind === 'banner' ? 'إضافة بنر أو صورة' : 'إضافة رسالة ثابتة');
    openDialog(title, formHTML(d), it ? 'حفظ التعديلات' : 'حفظ', async () => {
      const dr = ctx.ct.draft;
      if (dr.busy) throw new Error('IMG_BUSY');
      const payload = collectContent(true);
      const r = await rpc('admin_content_save', { p_id: dr.id, p_data: payload });
      toast(dr.id ? 'تم حفظ التعديلات' : 'تمت الإضافة' + (r.active ? ' وهي مفعّلة الآن' : ' (متوقفة حتى تفعّلها)'));
      ctx.ct.draft = null;
      await loadContent();
      if (Z.contentRefresh) Z.contentRefresh();
    });
    const dlg = $('#adDialog'); dlg.classList.add('wide');
    syncFormUI();
    paintPreview();
  }

  // يقرأ الحقول؛ strict=true يتحقق ويرمي رمز الخطأ
  function collectContent(strict) {
    const f = $('#ctForm'), dr = ctx.ct.draft;
    const v = n => { const el = f.elements ? f.elements[n] : $(`[name="${n}"]`, f); return el ? el.value : ''; };
    const q = n => $(`[name="${n}"]`, f);
    const o = { kind: dr.kind };
    o.title = v('title').trim();
    let link = v('link_url').trim();
    if (link && !/^(https?:\/\/|#)/i.test(link) && !/^[a-z][a-z0-9+.-]*:/i.test(link)) link = 'https://' + link;   // أي بروتوكول آخر (javascript: وغيره) يُرفض
    o.link_url = link || null;
    o.start_at = fromRy(v('start')); o.end_at = fromRy(v('end'));
    o.active = q('active').checked;
    o.scope = v('scope') || 'all';
    if (dr.kind === 'banner') {
      o.placement = v('placement'); o.alt = v('alt').trim();
      if (dr.newImg) o.image = dr.newImg;
      if (o.placement === 'logo') { o.link_url = null; o.scope = 'all'; }
    } else {
      o.body = v('body').trim(); o.link_text = v('link_text').trim() || null;
      o.pinned = q('pinned').checked;
      if (q('defcolors').checked) { o.bg_color = null; o.text_color = null; } else { o.bg_color = v('bg'); o.text_color = v('fg'); }
      if (!o.link_url) o.link_text = null;
    }
    if (strict) {
      if (dr.kind === 'banner') {
        if (!o.title) throw new Error('TITLE_REQUIRED');
        if (!dr.newImg && !dr.existing) throw new Error('IMAGE_REQUIRED');
      } else if (!o.body) throw new Error('TEXT_REQUIRED');
      if (o.link_url && !CT_LINK.test(o.link_url)) throw new Error('BAD_LINK');
      if (o.start_at && o.end_at && new Date(o.end_at) <= new Date(o.start_at)) throw new Error('BAD_DATES');
    }
    return o;
  }

  function syncFormUI() {
    const f = $('#ctForm'); if (!f) return;
    const dr = ctx.ct.draft;
    if (dr.kind === 'banner') { const pl = $('[name="placement"]', f).value; const b = $('#ctBannerOnly'); if (b) b.hidden = pl === 'logo'; }
    else {
      const dc = $('[name="defcolors"]', f).checked; $('#ctColors').hidden = dc;
      const c = $('#ctCount'); if (c) c.textContent = `(${$('[name="body"]', f).value.length}/300)`;
    }
  }

  function paintPreview() {
    const box = $('#ctPrev'), dr = ctx.ct.draft;
    if (!box || !dr) return;
    const o = collectContent(false);
    box.textContent = '';
    const h = document.createElement('h3'); h.textContent = 'معاينة قبل النشر'; box.appendChild(h);
    const prev = { ...o, link_url: o.link_url && CT_LINK.test(o.link_url) ? o.link_url : null };
    if (dr.kind === 'message') {
      if (!prev.body) { const p = document.createElement('p'); p.className = 'ct-hint'; p.textContent = 'اكتب النص لتظهر المعاينة.'; box.appendChild(p); }
      else if (Z.contentNode) box.appendChild(Z.contentNode(prev));
      if (!o.bg_color || !o.text_color) { /* ألوان الموقع الافتراضية */ }
      else if (contrast(o.bg_color, o.text_color) < 4.5) {
        const w = document.createElement('p'); w.className = 'ct-hint warn'; w.textContent = 'تنبيه: التباين بين لون الخلفية والخط ضعيف وقد يصعّب القراءة.'; box.appendChild(w);
      }
    } else {
      const src = dr.newImg || dr.existing;
      if (!src) { const p = document.createElement('p'); p.className = 'ct-hint'; p.textContent = 'اختر صورة لتظهر المعاينة.'; box.appendChild(p); }
      else if (o.placement === 'logo') {
        const row = document.createElement('div'); row.className = 'ct-logo-prev';
        const im = document.createElement('img'); im.className = 'ct-logo'; im.src = src; im.alt = '';
        const t = document.createElement('span'); t.textContent = 'ذِكر';
        row.append(im, t); box.appendChild(row);
      } else if (Z.contentNode) { box.appendChild(Z.contentNode(prev, src)); }
    }
    const [st] = ctState({ active: o.active, start_at: o.start_at, end_at: o.end_at });
    const s = document.createElement('p'); s.className = 'ct-hint';
    s.textContent = `الحالة بعد الحفظ: ${st}. مكان العرض: ${dr.kind === 'banner' ? (CT_PLACE[o.placement] || '') : (o.pinned ? 'رسالة مثبّتة أعلى الموقع' : 'أعلى الصفحة')}${o.placement === 'logo' ? '' : ` — ${CT_SCOPE[o.scope] || ''}`}.`;
    box.appendChild(s);
  }

  async function processDraftFile() {
    const dr = ctx.ct.draft; if (!dr || !dr.file) return;
    const label = $('#ctFileName'), input = $('#ctFile');
    const placement = $('[name="placement"]', $('#ctForm')).value;
    const logo = placement === 'logo';
    dr.busy = true; if (label) label.textContent = 'جارٍ تجهيز الصورة…';
    try {
      const r = await prepImage(dr.file, placement);
      if (ctx.ct.draft !== dr) return;
      dr.newImg = r.url; dr.imgLogo = logo;
      if (label) label.textContent = `تم تجهيز الصورة (${r.w}×${r.h}، ${Math.round(r.url.length * 0.75 / 1024)} ك.ب)`;
    } catch (e) {
      dr.newImg = null; dr.file = null; if (input) input.value = '';
      if (label) label.textContent = errMsg(e);
      toast(errMsg(e));
    }
    dr.busy = false;
    paintPreview();
  }

  function contentFormChanged(t) {
    const dr = ctx.ct.draft;
    if (!dr || t.type === 'file') return;
    syncFormUI(); paintPreview();
    // تغيير المكان من/إلى «شعار» يغيّر مقاس المعالجة، فنعيد تجهيز الصورة المختارة
    if (t.name === 'placement' && dr.file && (t.value === 'logo') !== !!dr.imgLogo) processDraftFile();
  }

  async function contentPickFile(input) {
    const dr = ctx.ct.draft; if (!dr) return;
    dr.file = (input.files && input.files[0]) || null;
    if (!dr.file) return;
    await processDraftFile();
  }

  async function contentAction(btn) {
    const act = btn.dataset.ct;
    if (act === 'new-banner') return openContentEditor(null, 'banner');
    if (act === 'new-message') return openContentEditor(null, 'message');
    const row = btn.closest('[data-cid]'); if (!row) return;
    const it = ctx.ct.items.find(x => x.id === row.dataset.cid); if (!it) return;
    try {
      if (act === 'edit') await openContentEditor(it);
      else if (act === 'toggle') {
        await rpc('admin_content_set_active', { p_id: it.id, p_active: !it.active });
        toast(it.active ? 'تم إيقاف العنصر' : 'تم تفعيل العنصر');
        await loadContent(); if (Z.contentRefresh) Z.contentRefresh();
      } else if (act === 'up' || act === 'down') {
        ctx.ct.items = await rpc('admin_content_move', { p_id: it.id, p_dir: act === 'up' ? -1 : 1 });
        paintContent(); if (Z.contentRefresh) Z.contentRefresh();
      } else if (act === 'delete') {
        if (!confirm(`حذف «${it.title}» نهائيًا؟\nسيختفي من الموقع ولا يمكن استرجاعه.`)) return;
        await rpc('admin_content_delete', { p_id: it.id });
        toast('تم الحذف');
        await loadContent(); if (Z.contentRefresh) Z.contentRefresh();
      }
    } catch (e) { toast(errMsg(e)); }
  }

  /* ===== نافذة مشتركة ===== */
  function openDialog(title, bodyHTML, confirmText, onConfirm, danger) {
    let d = $('#adDialog');
    if (d) d.classList.remove('wide');
    if (!d) {
      d = document.createElement('dialog');
      d.id = 'adDialog';
      d.setAttribute('aria-labelledby', 'adDlgTitle');
      document.body.appendChild(d);
      d.addEventListener('click', e => { if (e.target === d || e.target.closest('[data-close]')) d.close(); });
    }
    d.innerHTML = `<div class="dlg-head"><h2 id="adDlgTitle">${esc(title)}</h2>
        <button class="icon-btn" type="button" data-close aria-label="إغلاق"><svg class="i" viewBox="0 0 24 24" aria-hidden="true"><path d="M18 6 6 18M6 6l12 12"/></svg></button></div>
      <form class="ad-dlg" method="dialog">${bodyHTML}
        <div class="row"><button class="btn ${danger ? 'danger' : 'primary'}" type="submit" id="adDlgOk">${esc(confirmText)}</button><button class="btn" type="button" data-close>تراجع</button></div></form>`;
    const k = $('#adDlgKind', d);
    if (k) k.addEventListener('change', () => { $('#adDlgDaysWrap', d).hidden = k.value !== 'custom'; });
    $('form', d).addEventListener('submit', async e => {
      e.preventDefault();
      const ok = $('#adDlgOk', d); ok.disabled = true;
      try { await onConfirm(); d.close(); } catch (err) { toast(errMsg(err)); ok.disabled = false; }
    });
    if (d.showModal) d.showModal(); else d.setAttribute('open', '');
  }

  /* ===== الأحداث ===== */
  let searchTimer;
  document.addEventListener('input', e => {
    if (e.target.closest && e.target.closest('#ctForm')) contentFormChanged(e.target);
    if (e.target.id === 'adSearch') {
      clearTimeout(searchTimer);
      const v = e.target.value;
      searchTimer = setTimeout(() => { ctx.search = v; loadMembers(); }, 300);
    }
  });
  document.addEventListener('change', e => {
    if (e.target.id === 'ctFile') { contentPickFile(e.target); return; }
    if (e.target.closest && e.target.closest('#ctForm')) contentFormChanged(e.target);
    if (e.target.id === 'adAddKind') $('#adAddDaysWrap').hidden = e.target.value !== 'custom';
  });

  document.addEventListener('submit', async e => {
    if (e.target.id !== 'adAddForm') return;
    e.preventDefault();
    const email = $('#adEmail').value.trim();
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) { toast(ERR.BAD_EMAIL); $('#adEmail').focus(); return; }
    const { kind, days, note } = readDuration('adAdd');
    if (kind === 'custom' && !(days >= 1 && days <= 3650)) { toast(ERR.BAD_DAYS); return; }
    if (!confirm(`تفعيل عضوية Plus للبريد:\n${email}\nالمدة: ${kindLabel(kind, days)}\n\nمتابعة؟`)) return;
    const btn = $('#adAddBtn'); btn.disabled = true;
    try {
      const r = await rpc('admin_grant', { p_email: email, p_kind: kind, p_days: days, p_note: note || null });
      toast(`${r.action === 'extend' ? 'تم تمديد' : 'تم تفعيل'} العضوية — ${r.is_lifetime ? 'مدى الحياة' : `حتى ${fd(r.ends_at)}`}`);
      e.target.reset();
      $('#adAddDaysWrap').hidden = true;
      refresh();
    } catch (err) { toast(errMsg(err)); }
    btn.disabled = false;
  });


  document.addEventListener('submit', async e => {
    if (e.target.id !== 'adGiftForm') return;
    e.preventDefault();
    const plan = $('#adGiftPlan').value;
    const count = parseInt($('#adGiftCount').value, 10);
    const day = $('#adGiftExp').value;
    const note = $('#adGiftNote').value.trim();
    if (!(count >= 1 && count <= 100)) { toast(ERR.BAD_COUNT); return; }
    if (day && day < todayRy()) { toast(ERR.BAD_EXPIRY); return; }
    if (count > 10 && !confirm(`إنشاء ${count} كودًا لمدة ${PLAN[plan]}؟`)) return;
    const btn = $('#adGiftBtn'); btn.disabled = true;
    try {
      const r = await rpc('admin_gift_create', { p_plan: plan, p_count: count, p_expires_at: day ? `${day}T23:59:59+03:00` : null, p_note: note || null });
      ctx.giftNew = { plan: r.plan, codes: r.codes };
      paintGiftNew();
      toast(`تم إنشاء ${r.codes.length} ${r.codes.length === 1 ? 'كود' : 'كودًا'}`);
      loadGifts(true);
      const box = $('#adGiftNew'); if (box) box.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    } catch (err) { toast(errMsg(err)); }
    btn.disabled = false;
  });

  document.addEventListener('click', async e => {
    const login = e.target.closest('[data-act="ad-login"]');
    if (login) { Z.signIn('#admin'); return; }
    if (!onAdminPage() || !ctx.ready) return;

    const tab = e.target.closest('[data-tab]');
    if (tab) { ctx.tab = tab.dataset.tab; renderShell(); return; }

    const chip = e.target.closest('[data-filter]');
    if (chip) { ctx.filter = chip.dataset.filter; $$('.ad-chip').forEach(c => { const on = c.dataset.filter === ctx.filter; c.classList.toggle('active', on); c.setAttribute('aria-pressed', on); }); loadMembers(); return; }


    const ctBtn = e.target.closest('[data-ct]');
    if (ctBtn) { contentAction(ctBtn); return; }
    const ctFil = e.target.closest('[data-ctfilter]');
    if (ctFil) { ctx.ct.filter = ctFil.dataset.ctfilter; paintContent(); return; }

    const siteBtn = e.target.closest('[data-site]');
    if (siteBtn) { const a = siteBtn.dataset.site; if (a === 'save') setMaintenance(true, true); else setMaintenance(a === 'on'); return; }

    const lk = e.target.closest('[data-logkind]');
    if (lk) { ctx.logKind = lk.dataset.logkind; paintPane(); return; }

    const gf = e.target.closest('[data-gfilter]');
    if (gf) { ctx.gifts.state = gf.dataset.gfilter; ctx.gifts.items = []; loadGifts(true); paintGiftList(); return; }
    if (e.target.closest('[data-gift-more]')) { loadGifts(false); return; }
    if (e.target.closest('[data-gift-hide]')) { ctx.giftNew = null; paintGiftNew(); return; }
    const cp = e.target.closest('[data-copy]');
    if (cp) { toast((await copyText(cp.dataset.copy)) ? 'تم نسخ الكود' : 'تعذّر النسخ، انسخه يدويًا'); return; }
    if (e.target.closest('[data-copy-all]')) { toast((await copyText(ctx.giftNew.codes.join('\n'))) ? 'تم نسخ كل الأكواد' : 'تعذّر النسخ، انسخها يدويًا'); return; }
    const gc = e.target.closest('[data-gift-cancel]');
    if (gc) {
      const row = gc.closest('.ad-row');
      const last4 = $('.gift-code', row).textContent.slice(-4);
      if (!confirm(`إلغاء الكود المنتهي بـ ${last4}؟\nلن يمكن استخدامه بعد ذلك.`)) return;
      try { await rpc('admin_gift_cancel', { p_id: row.dataset.gid }); toast('تم إلغاء الكود'); loadGifts(true); }
      catch (err) { toast(errMsg(err)); }
      return;
    }

    const btn = e.target.closest('[data-row]');
    if (!btn) return;
    const email = btn.closest('.ad-row').dataset.email;
    const act = btn.dataset.row;

    if (act === 'extend') {
      openDialog('تمديد العضوية', `<p class="muted" dir="ltr">${esc(email)}</p>${durationFields('adDlg')}`, 'تمديد', async () => {
        const { kind, days, note } = readDuration('adDlg');
        if (kind === 'custom' && !(days >= 1 && days <= 3650)) throw new Error('BAD_DAYS');
        const r = await rpc('admin_extend', { p_email: email, p_kind: kind, p_days: days, p_note: note || null });
        toast(`تم التمديد — ${r.is_lifetime ? 'مدى الحياة' : `حتى ${fd(r.ends_at)}`}`);
        refresh();
      });
    } else if (act === 'cancel') {
      openDialog('إلغاء العضوية', `<p>سيفقد <span dir="ltr">${esc(email)}</span> مزايا Plus فورًا، وتبقى بياناته محفوظة.</p>
        <label class="field col"><span>سبب الإلغاء (اختياري)</span><textarea id="adDlgNote" class="txt area" maxlength="500" rows="2"></textarea></label>`, 'تأكيد الإلغاء', async () => {
        await rpc('admin_cancel', { p_email: email, p_note: $('#adDlgNote').value.trim() || null });
        toast('تم إلغاء العضوية'); refresh();
      }, true);
    } else if (act === 'reactivate') {
      openDialog('إعادة تفعيل العضوية', `<p>ستعود العضوية لحالتها السابقة بتاريخ انتهائها الأصلي. إن كانت مدتها انتهت فمدّدها بعد التفعيل.</p>
        <label class="field col"><span>ملاحظة (اختيارية)</span><textarea id="adDlgNote" class="txt area" maxlength="500" rows="2"></textarea></label>`, 'إعادة التفعيل', async () => {
        const r = await rpc('admin_reactivate', { p_email: email, p_note: $('#adDlgNote').value.trim() || null });
        toast(r.state === 'expired' ? 'أُعيد التفعيل لكن المدة منتهية؛ استخدم «تمديد».' : 'تمت إعادة التفعيل');
        refresh();
      });
    } else if (act === 'history') {
      try {
        const rows = await rpc('admin_log', { p_limit: 100, p_email: email });
        openDialog('سجل العضوية', `<p class="muted" dir="ltr">${esc(email)}</p><div class="ad-hist">${rows.length ? rows.map(logLine).join('') : '<p class="empty">لا سجل.</p>'}</div>`, 'إغلاق', async () => {});
      } catch (err) { toast(errMsg(err)); }
    }
  });

  /* ===== التشغيل ===== */
  function maybeInit() { if (onAdminPage()) init(); }
  window.addEventListener('hashchange', maybeInit);
  // يتكرر SIGNED_IN عند عودة التبويب للتركيز؛ لا نعيد بناء اللوحة (فتضيع المدخلات) إلا عند تغيّر المستخدم
  if (Z.sb) Z.sb.auth.onAuthStateChange((ev, ses) => {
    const uid = ses && ses.user ? ses.user.id : null;
    if (uid !== lastUid) setTimeout(maybeInit, 0);
  });
  maybeInit();
})();
