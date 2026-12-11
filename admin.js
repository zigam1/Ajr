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
  const AUDIT = { gift_create: 'إنشاء أكواد هدايا', gift_redeem: 'استرداد هدية', gift_cancel: 'إلغاء كود هدية', maintenance_on: 'تفعيل وضع الصيانة', maintenance_off: 'إيقاف وضع الصيانة' };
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
    GENERATION_FAILED: 'تعذّر توليد الأكواد، حاول مرة أخرى.'
  };
  const errMsg = e => {
    const m = (e && e.message) || '';
    for (const k in ERR) if (m.includes(k)) return ERR[k];
    if (/Could not find the function|schema cache/i.test(m)) return 'الدالة غير موجودة على الخادم. شغّل ملفات schema_plus.sql و schema_plus2.sql و schema_plus3.sql في Supabase.';
    return 'تعذّرت العملية. تحقق من الاتصال وأن ملفات schema_plus*.sql شُغِّلت في Supabase.';
  };

  const dFmt = Z.makeFmt('ar-SA-u-ca-gregory-nu-latn', { day: 'numeric', month: 'short', year: 'numeric' });
  const tFmt = Z.makeFmt('ar-SA-u-ca-gregory-nu-latn', { day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit' });
  const fd = iso => (dFmt && iso) ? dFmt.format(new Date(iso)) : '—';
  const ft = iso => (tFmt && iso) ? tFmt.format(new Date(iso)) : '—';

  let lastUid;
  let ctx = { ready: false, tab: 'members', filter: 'all', search: '', stats: null, members: [], log: [], admin: null, busy: false,
    site: null, gifts: { state: 'all', counts: null, items: [], more: false }, giftNew: null, logKind: 'members', audit: [] };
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
        ${[['members', 'المشتركون'], ['add', 'إضافة عضوية'], ['gifts', 'أكواد الهدايا'], ['log', 'سجل العمليات']].map(([k, t]) =>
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
    else if (d.message) t = esc(d.message);
    return `<article class="ad-row log">
      <div class="ad-main"><b>${esc(AUDIT[a.action] || a.action)}</b><span dir="ltr" class="ad-em">${esc(a.actor_email)}</span></div>
      ${t ? `<p class="ad-meta">${t}</p>` : ''}
      ${d.note ? `<p class="ad-note">${esc(d.note)}</p>` : ''}
      <p class="ad-meta">${esc(ft(a.created_at))}</p></article>`;
  }
  function logSwitch() {
    return `<div class="ad-filters" role="group" aria-label="نوع السجل">${[['members', 'العضويات'], ['audit', 'الهدايا والصيانة']].map(([k, t]) =>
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

  /* ===== نافذة مشتركة ===== */
  function openDialog(title, bodyHTML, confirmText, onConfirm, danger) {
    let d = $('#adDialog');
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
    if (e.target.id === 'adSearch') {
      clearTimeout(searchTimer);
      const v = e.target.value;
      searchTimer = setTimeout(() => { ctx.search = v; loadMembers(); }, 300);
    }
  });
  document.addEventListener('change', e => {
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
