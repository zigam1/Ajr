/* ذِكر Plus — الحالة والمزايا (بلا دفع ولا اشتراك داخل الموقع)
   العضوية يمنحها المطوّر من لوحته على بريد Google الموثّق، والخادم (Postgres) هو الذي يفرضها:
   كل دالة plus_* ترفض غير الأعضاء. ما يُطبَّق في المتصفح (الثيمات والخطوط) شكلي فقط.
   المزايا الجاهزة: قوائم أذكار مخصصة، إحصائيات المداومة، ثيمات وخطوط، مزامنة المدينة والمظهر، الشارة. */
(() => {
  'use strict';
  const Z = window.Zikr;
  if (!Z) return;
  const { $, $$, esc, toast } = Z;

  const MAIL = 'Dhikr.web@gmail.com';

  const FREE = [
    'مواقيت الصلاة لمدن المملكة والإشعارات',
    'الأذكار الأربعة مع العدّاد',
    'تحدي ذِكر ولوحة المتصدرين',
    'باب الخير'
  ];
  // [النص, جاهز؟]
  const PLUS = [
    { g: 'الأذكار', i: [['قوائم أذكار مخصصة', 1], ['تخصيص عدد مرات التكرار', 1], ['إحصائيات يومية وأسبوعية للمداومة', 1], ['مؤقت تلقائي للأذكار', 0]] },
    { g: 'الصلاة والعبادات', i: [['تنبيهات مخصصة للصلاة', 0], ['تقويم هجري متقدم', 0], ['متابعة السنن الرواتب', 0], ['تذكير بصيام الاثنين والخميس', 0]] },
    { g: 'الصوتيات', i: [['الاستماع للأذكار بأصوات قرّاء', 0], ['خيارات صوتية للتنبيهات', 0]] },
    { g: 'المسابقات', i: [['تحديات يومية حصرية', 0], ['أسئلة بمستويات متقدمة', 0], ['تحديات بين الأصدقاء', 0]] },
    { g: 'التخصيص والمزامنة', i: [['ثيمات وألوان وخطوط عربية إضافية', 1], ['مزامنة المدينة والمظهر بين الأجهزة', 1], ['شارة Plus الذهبية بجانب حسابك', 1]] }
  ];

  /* ===== التخصيص (يُطبَّق للأعضاء فقط) ===== */
  const SKINS = [['', 'الافتراضي'], ['emerald', 'زمرد'], ['rose', 'عنّابي'], ['sand', 'رمل ذهبي']];
  const UIFONTS = [['', 'IBM Plex Sans Arabic (الافتراضي)'], ['cairo', 'Cairo'], ['tajawal', 'Tajawal']];
  const TEXTFONTS = [['', 'Amiri (الافتراضي)'], ['scheherazade', 'Scheherazade New'], ['naskh', 'Noto Naskh Arabic']];
  const FONT_Q = { cairo: 'Cairo:wght@400;500;600;700', tajawal: 'Tajawal:wght@400;500;700', scheherazade: 'Scheherazade+New:wght@400;700', naskh: 'Noto+Naskh+Arabic:wght@400;700' };
  const allowed = list => list.map(x => x[0]);

  const rd = (k, d) => { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch (e) { return d; } };
  const wr = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* تجاهل */ } };

  function cleanPrefs(p) {
    p = p && typeof p === 'object' ? p : {};
    return {
      skin: allowed(SKINS).includes(p.skin) ? p.skin : '',
      uiFont: allowed(UIFONTS).includes(p.uiFont) ? p.uiFont : '',
      textFont: allowed(TEXTFONTS).includes(p.textFont) ? p.textFont : ''
    };
  }
  let prefs = cleanPrefs(rd('zikr:plusprefs', {}));

  function loadFont(key) {
    if (!key || !FONT_Q[key] || document.getElementById('plf-' + key)) return;
    const l = document.createElement('link');
    l.id = 'plf-' + key; l.rel = 'stylesheet';
    l.href = 'https://fonts.googleapis.com/css2?family=' + FONT_Q[key] + '&display=swap';
    document.head.appendChild(l);
  }
  function applyPrefs(active) {
    const el = document.documentElement;
    const set = (attr, v) => { if (active && v) el.setAttribute(attr, v); else el.removeAttribute(attr); };
    set('data-skin', prefs.skin); set('data-uifont', prefs.uiFont); set('data-textfont', prefs.textFont);
    if (active) { loadFont(prefs.uiFont); loadFont(prefs.textFont); }
  }
  // تطبيق مبكر من آخر حالة معروفة لتقليل الوميض، ثم يصحّحه الخادم
  applyPrefs(localStorage.getItem('zikr:plusactive') === '1');

  /* ===== الحالة ===== */
  let state;                 // undefined: يُحمَّل | null: الخدمة غير مهيأة | {signed_out} | {error} | نتيجة get_my_plus
  let lists = [];
  let stats = null;
  let loading = false, again = false, lastUid;
  const isPlus = () => !!(state && state.is_plus);

  async function rpc(name, args) {
    const { data, error } = await Z.sb.rpc(name, args || {});
    if (error) throw error;
    return data;
  }
  const ERR = {
    PLUS_REQUIRED: 'عضوية Plus غير فعّالة على هذا الحساب.',
    LIST_LIMIT: 'بلغتَ الحد الأقصى: 20 قائمة.',
    BAD_NAME: 'اسم القائمة من 1 إلى 60 حرفًا.',
    BAD_ITEMS: 'تحقق من الأذكار: نص كل ذكر حتى 500 حرف، والتكرار من 1 إلى 1000، وبحد أقصى 50 ذكرًا.',
    NOT_FOUND: 'القائمة غير موجودة.',
    AUTH_REQUIRED: 'سجّل الدخول أولًا.'
  };
  const errMsg = e => { const m = (e && e.message) || ''; for (const k in ERR) if (m.includes(k)) return ERR[k]; return 'تعذّرت العملية. تحقق من الاتصال وحاول مرة أخرى.'; };

  async function loadState() {
    const sb = Z.sb;
    if (!sb) { state = null; paint(); return; }
    if (loading) { again = true; return; }
    loading = true;
    try {
      const { data: ses } = await sb.auth.getSession();
      lastUid = ses.session ? ses.session.user.id : null;
      if (!ses.session) state = { signed_out: true };
      else {
        const { data, error } = await sb.rpc('get_my_plus');
        state = error ? { error: true } : data;
      }
    } catch (e) { state = { error: true }; }
    try { localStorage.setItem('zikr:plusactive', isPlus() ? '1' : '0'); } catch (e) { /* تجاهل */ }
    applyPrefs(isPlus());
    if (isPlus()) { await syncDown(); } else { lists = []; stats = null; }
    loading = false;
    paint();
    if (location.hash.startsWith('#plus') && isPlus()) loadStats();
    if (again) { again = false; loadState(); }
  }

  /* ===== المزامنة ===== */
  let applying = false, pushT;
  const payload = () => ({ prefs: cleanPrefs(prefs), ...Z.syncable() });
  function schedulePush() {
    if (!isPlus()) return;
    clearTimeout(pushT);
    pushT = setTimeout(async () => { try { await rpc('plus_save_settings', { p_data: payload() }); } catch (e) { /* يُعاد مع التغيير التالي */ } }, 1500);
  }
  async function syncDown() {
    try {
      const d = await rpc('plus_get_all');
      lists = d.lists || [];
      const s = d.settings && d.settings.data;
      if (s && typeof s === 'object') {
        applying = true;
        prefs = cleanPrefs(s.prefs); wr('zikr:plusprefs', prefs); applyPrefs(true);
        Z.applySynced({ theme: s.theme, loc: s.loc });
        setTimeout(() => { applying = false; }, 1500);
      } else schedulePush();           // أول مرة: ارفع ما على هذا الجهاز
    } catch (e) { lists = []; }
  }
  window.addEventListener('zikr:settings', () => { if (!applying) schedulePush(); });

  /* ===== المداومة ===== */
  let pending = 0, flushT;
  function reportDone(n) {
    if (!isPlus()) return;
    pending += n || 1;
    clearTimeout(flushT);
    flushT = setTimeout(flush, 2500);
  }
  async function flush() {
    if (!pending || !isPlus()) { pending = 0; return; }
    const n = Math.min(pending, 200); pending -= n;
    try { await rpc('plus_add_progress', { p_items: n }); } catch (e) { /* تُهمَل الدفعة */ }
    if (pending > 0) flushT = setTimeout(flush, 500);
  }
  window.addEventListener('zikr:item-done', () => reportDone(1));
  document.addEventListener('visibilitychange', () => { if (document.hidden) flush(); });

  async function loadStats() {
    if (!isPlus()) return;
    try { stats = await rpc('plus_get_stats'); } catch (e) { stats = null; }
    if (location.hash.startsWith('#plus')) render();
  }

  /* ===== أدوات التنسيق ===== */
  const dFmt = Z.makeFmt('ar-SA-u-ca-gregory-nu-latn', { day: 'numeric', month: 'long', year: 'numeric' });
  const fmtDate = iso => (dFmt && iso) ? dFmt.format(new Date(iso)) : '';
  const riyadhDay = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Riyadh' }).format(new Date());
  const wdFmt = Z.makeFmt('ar-SA-u-ca-gregory-nu-latn', { weekday: 'short' });

  /* ===== صفحة Plus ===== */
  function statusHTML() {
    if (state === undefined) return '<div class="pl-status"><p>جارٍ التحقق من عضويتك…</p></div>';
    if (state === null) return '<div class="pl-status"><p class="muted">تسجيل الدخول غير مهيأ في هذا الموقع بعد.</p></div>';
    if (state.signed_out) {
      return `<div class="pl-status"><p>سجّل الدخول بحساب Google لتظهر حالة عضويتك.</p>
        <button class="btn gold" type="button" data-act="pl-login">تسجيل الدخول باستخدام Google</button></div>`;
    }
    if (state.error) return '<div class="pl-status warn"><p>تعذّر التحقق من العضوية الآن. حدّث الصفحة بعد قليل. بقية الموقع تعمل بشكل طبيعي.</p></div>';
    if (!state.verified) return '<div class="pl-status warn"><p>بريد هذا الحساب غير موثّق من Google، فلا يمكن ربط العضوية به.</p></div>';
    const em = state.email ? `<span class="pl-mail" dir="ltr">${esc(state.email)}</span>` : '';
    const st = state.state;
    if (st === 'lifetime') return `<div class="pl-status on"><b>عضويتك مدى الحياة</b><p>شكرًا لك.</p>${em}</div>`;
    if (st === 'active') return `<div class="pl-status on"><b>عضويتك فعّالة</b><p>تنتهي في ${esc(fmtDate(state.ends_at))} — متبقي ${state.days_left} يومًا.</p>${em}</div>`;
    if (st === 'expiring') return `<div class="pl-status warn"><b>عضويتك على وشك الانتهاء</b><p>تنتهي في ${esc(fmtDate(state.ends_at))} — متبقي ${state.days_left} يومًا.</p>${em}</div>`;
    if (st === 'expired') return `<div class="pl-status"><b>انتهت عضويتك</b><p>انتهت في ${esc(fmtDate(state.ends_at))}. قوائمك وإحصائياتك محفوظة وتعود فور تجديد العضوية.</p>${em}</div>`;
    if (st === 'cancelled') return `<div class="pl-status"><b>أُلغيت عضويتك</b><p>بياناتك محفوظة. للاستفسار راسل ${esc(MAIL)}.</p>${em}</div>`;
    return `<div class="pl-status"><b>لا توجد عضوية فعّالة على هذا الحساب</b>
      <p>تُمنح عضوية Plus من المطوّر لحسابات محددة على بريد Google. للاستفسار راسل <span dir="ltr">${esc(MAIL)}</span> وأرفق بريد حسابك.</p>${em}</div>`;
  }

  const opts = (list, cur) => list.map(([v, t]) => `<option value="${v}"${v === cur ? ' selected' : ''}>${esc(t)}</option>`).join('');

  function memberHTML() {
    const s = stats;
    const max = s && s.days ? Math.max(1, ...s.days.map(d => d.items)) : 1;
    const chart = s && s.days ? `<div class="pl-bars" role="img" aria-label="أذكار آخر 14 يومًا">${s.days.map(d => {
      const dt = new Date(d.day + 'T12:00:00Z');
      const wd = wdFmt ? wdFmt.format(dt) : '';
      return `<div class="pl-bar" title="${esc(d.day)}: ${d.items}"><i style="height:${Math.round(d.items / max * 100)}%"></i><span>${d.day.slice(8)}</span><small>${esc(wd)}</small></div>`;
    }).join('')}</div>` : '';
    return `
      <h2 class="sec-title">إحصائيات المداومة</h2>
      ${s ? `<div class="stats pl-stats">
          <div><b>${s.today}</b><span>أذكار أُتمّت اليوم</span></div>
          <div><b>${s.week}</b><span>هذا الأسبوع</span></div>
          <div><b>${s.streak}</b><span>أيام متتالية</span></div>
          <div><b>${s.best}</b><span>أفضل يوم</span></div></div>${chart}
        <p class="note">يُحتسب الذكر عند إتمام عدّاده (في أي قسم من الأذكار أو قوائمك). اليوم بتوقيت الرياض.</p>` : '<p class="muted">جارٍ تحميل الإحصائيات…</p>'}

      <h2 class="sec-title">قوائمي المخصصة</h2>
      <p class="muted">أنشئ قوائم أذكار بعدد تكرار تختاره. لديك ${lists.length} من 20 قائمة.</p>
      <a class="btn gold" href="#lists">فتح قوائمي</a>

      <h2 class="sec-title">التخصيص</h2>
      <div class="panel pl-prefs">
        <label class="field col"><span>الثيم والألوان</span><select id="plSkin">${opts(SKINS, prefs.skin)}</select></label>
        <label class="field col"><span>خط الواجهة</span><select id="plUiFont">${opts(UIFONTS, prefs.uiFont)}</select></label>
        <label class="field col"><span>خط نصوص الأذكار</span><select id="plTextFont">${opts(TEXTFONTS, prefs.textFont)}</select></label>
        <p class="note">تُحفظ في حسابك وتظهر على أجهزتك الأخرى مع مدينتك ومظهرك (الليلي أو النهاري). عند انتهاء العضوية يعود الشكل الافتراضي وتبقى اختياراتك محفوظة.</p>
      </div>`;
  }

  function featuresHTML() {
    return `<h2 class="sec-title">مجاني للجميع دائمًا</h2>
      <ul class="pl-free">${FREE.map(t => `<li>${esc(t)}</li>`).join('')}</ul>
      <h2 class="sec-title">مزايا Plus</h2>
      <p class="muted">المعلَّمة «قريبًا» قيد التطوير ولم تُفعَّل بعد.</p>
      <div class="pl-feats">${PLUS.map(g => `<section><h3>${esc(g.g)}</h3><ul>${g.i.map(([t, ready]) =>
        `<li>${esc(t)} <span class="pl-st ${ready ? 'ok' : ''}">${ready ? 'متاح' : 'قريبًا'}</span></li>`).join('')}</ul></section>`).join('')}</div>
      <p class="note">عند انتهاء العضوية لا تُحذف أي بيانات لك؛ تتوقف المزايا فقط وتعود عند التجديد.</p>`;
  }

  function render() {
    const host = $('#plusBody');
    if (host) {
      host.innerHTML = `
        <div class="pl-hero">
          <h1 id="plusTitle">ذِكر Plus</h1>
          <p>مزايا إضافية لأعضاء ذِكر. الأذكار ومواقيت الصلاة تبقى مجانية للجميع.</p>
        </div>
        ${statusHTML()}${giftCardHTML()}${isPlus() ? memberHTML() : ''}${featuresHTML()}`;
    }
    renderLists();
    renderGift();
  }


  /* ===== استرداد كود هدية ===== */
  const PLAN = { week: 'أسبوع', '1m': 'شهر', '3m': '3 أشهر', '6m': '6 أشهر', '1y': 'سنة' };
  const GERR = {
    INVALID: 'الكود غير صحيح. تأكد من كتابته وحاول مرة أخرى.',
    USED: 'هذا الكود استُخدم من قبل.',
    EXPIRED: 'انتهت صلاحية هذا الكود.',
    CANCELLED: 'تم إلغاء هذا الكود.',
    ALREADY_LIFETIME: 'عضويتك مدى الحياة أصلًا، ولم يُستهلك الكود. يمكنك إهداؤه لشخص آخر.'
  };
  let giftResult = null;   // {ok, html}

  function giftCardHTML() {
    return `<div class="pl-gift"><div><b>لديك كود هدية؟</b><p>فعّل ذِكر Plus بكود وصلك من شخص أهداك إياه.</p></div>
      <a class="btn gold" href="#gift">استرداد كود هدية</a></div>`;
  }

  function renderGift() {
    const host = $('#giftBody');
    if (!host || location.hash.replace(/^#/, '').split('/')[0] !== 'gift') return;
    const keep = $('#giftCode') ? $('#giftCode').value : '';
    const lock = (msg, extra) => { host.innerHTML = `<div class="ch-card center"><h1 id="giftTitle" class="page-title">استرداد كود هدية</h1><p>${msg}</p>${extra || ''}</div>`; };
    if (state === undefined) return lock('جارٍ التحميل…');
    if (state === null) return lock('الخدمة غير مهيأة.');
    if (state.signed_out) return lock('سجّل الدخول بحساب Google أولًا، ثم أدخل الكود ليُربط الاشتراك بحسابك.', '<button class="btn primary" type="button" data-act="pl-login">تسجيل الدخول باستخدام Google</button>');
    if (state.error) return lock('تعذّر التحقق من حسابك الآن. حدّث الصفحة بعد قليل.');
    if (!state.verified) return lock('بريد هذا الحساب غير موثّق من Google، فلا يمكن ربط الاشتراك به.');
    const cur = isPlus() && !state.lifetime && state.ends_at
      ? `<p class="note">اشتراكك الحالي ينتهي في ${esc(fmtDate(state.ends_at))}. مدة الهدية تُضاف بعد نهايته ولا تضيع.</p>` : '';
    host.innerHTML = `
      <h1 id="giftTitle" class="page-title">استرداد كود هدية</h1>
      <p class="lead">أدخل كود الهدية ليُفعَّل ذِكر Plus على حسابك: <span dir="ltr">${esc(state.email || '')}</span></p>
      <form id="giftForm" class="panel" novalidate>
        <label class="field col"><span>كود الهدية</span>
          <input id="giftCode" class="txt gift-input" dir="ltr" inputmode="text" autocomplete="off" autocapitalize="characters" spellcheck="false" maxlength="19" placeholder="XXXX-XXXX-XXXX-XXXX" value="${esc(keep)}"></label>
        <button class="btn gold big" type="submit" id="giftBtn">تفعيل الهدية</button>
        <div id="giftMsg" class="gift-msg${giftResult ? (giftResult.ok ? ' ok' : ' bad') : ''}" role="status" aria-live="polite">${giftResult ? giftResult.html : ''}</div>
        ${cur}
        <p class="note">كل كود يُستخدم مرة واحدة فقط. بعد عدة محاولات خاطئة متتالية يُقفل الاسترداد دقائق قليلة.</p>
      </form>`;
  }

  document.addEventListener('input', e => {
    if (e.target.id !== 'giftCode') return;
    const raw = e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 16);
    e.target.value = raw.replace(/(.{4})(?=.)/g, '$1-');
  });
  document.addEventListener('submit', async e => {
    if (e.target.id !== 'giftForm') return;
    e.preventDefault();
    const input = $('#giftCode'), btn = $('#giftBtn'), msgEl = $('#giftMsg');
    const show = (ok, html) => { giftResult = { ok, html }; msgEl.className = 'gift-msg ' + (ok ? 'ok' : 'bad'); msgEl.innerHTML = html; };
    if (input.value.replace(/-/g, '').length !== 16) { show(false, esc(GERR.INVALID)); input.focus(); return; }
    btn.disabled = true;
    try {
      const r = await rpc('redeem_gift', { p_code: input.value });
      if (r && r.ok) {
        input.value = '';
        show(true, `<b>تم تفعيل الهدية 🎁</b><br>حصلتَ على ${esc(PLAN[r.plan] || '')} من ذِكر Plus.${r.extended ? ' أُضيفت المدة بعد نهاية اشتراكك الحالي.' : ''}<br>عضويتك تنتهي في ${esc(fmtDate(r.ends_at))}.`);
        toast('تم تفعيل الهدية');
        lastUid = undefined; await loadState();       // يحدّث الشارة والمزايا فورًا
        renderGift();
      } else if (r && r.error === 'TOO_MANY') {
        show(false, esc(`محاولات خاطئة كثيرة. حاول بعد ${r.retry_minutes} دقيقة.`));
      } else {
        show(false, esc((r && GERR[r.error]) || 'تعذّر تفعيل الكود. حاول مرة أخرى.'));
      }
    } catch (err) {
      const m = (err && err.message) || '';
      show(false, esc(/AUTH_REQUIRED/.test(m) ? ERR.AUTH_REQUIRED : /EMAIL_NOT_VERIFIED/.test(m) ? 'بريد حسابك غير موثّق من Google.' : /Could not find|schema cache/.test(m) ? 'ميزة الهدايا غير مفعّلة بعد على الخادم.' : 'تعذّر الاتصال. تحقق من الإنترنت وحاول مرة أخرى.'));
    }
    btn.disabled = false;
  });

  /* ===== قوائمي ===== */
  const lockHTML = (title, msg, extra) => `<div class="ch-card center"><h2 id="listsTitle">${esc(title)}</h2><p>${msg}</p>${extra || ''}</div>`;
  const listId = () => { const p = location.hash.replace(/^#/, '').split('/'); return p[0] === 'lists' ? (p[1] || '') : null; };

  // تقدّم القراءة اليومي لكل جهاز (مثل عدّادات الأذكار الأساسية)
  const lcLoad = () => { const c = rd('zikr:listcounts', null); const d = riyadhDay(); return c && c.date === d && c.c ? c : { date: d, c: {} }; };
  let lc = lcLoad();
  const lcGet = (id, i) => { if (lc.date !== riyadhDay()) lc = lcLoad(); return lc.c[id + ':' + i] || 0; };
  const lcSet = (id, i, v) => { if (lc.date !== riyadhDay()) lc = { date: riyadhDay(), c: {} }; if (v > 0) lc.c[id + ':' + i] = v; else delete lc.c[id + ':' + i]; wr('zikr:listcounts', lc); };

  function renderLists() {
    const host = $('#listsBody');
    const id = listId();
    if (!host || id === null) return;
    if (state === undefined) { host.innerHTML = lockHTML('قوائمي', 'جارٍ التحميل…'); return; }
    if (state === null) { host.innerHTML = lockHTML('قوائمي', 'الخدمة غير مهيأة.'); return; }
    if (state.signed_out) { host.innerHTML = lockHTML('قوائمي', 'سجّل الدخول لتصل إلى قوائمك.', '<button class="btn primary" type="button" data-act="pl-login">تسجيل الدخول باستخدام Google</button>'); return; }
    if (state.error) { host.innerHTML = lockHTML('قوائمي', 'تعذّر التحقق من العضوية. حدّث الصفحة بعد قليل.'); return; }
    if (!isPlus()) { host.innerHTML = lockHTML('قوائمي المخصصة', 'هذه الميزة لأعضاء ذِكر Plus.', '<a class="btn gold" href="#plus">تعرّف على Plus</a>'); return; }
    if (id) return renderReader(host, id);
    host.innerHTML = `
      <h1 id="listsTitle" class="page-title">قوائمي</h1>
      <p class="lead">قوائم أذكار بعدد تكرار تختاره. حتى 20 قائمة، وفي كل قائمة حتى 50 ذكرًا.</p>
      <div class="row"><button class="btn gold" type="button" data-act="pl-new">قائمة جديدة</button><a class="btn" href="#adhkar">العودة إلى الأذكار</a></div>
      <div class="sections pl-lists">${lists.length ? lists.map(l => {
        const total = l.items.reduce((a, x) => a + x.count, 0);
        return `<article class="sec-card pl-list" data-id="${esc(l.id)}">
          <span><h2>${esc(l.name)}</h2><p>${l.items.length} من الأذكار — مجموع التكرار ${total}</p>
            <span class="pl-list-actions"><a class="btn small gold" href="#lists/${esc(l.id)}">ابدأ</a>
              <button class="btn small" type="button" data-act="pl-edit">تعديل</button>
              <button class="btn small danger" type="button" data-act="pl-delete">حذف</button></span></span></article>`;
      }).join('') : '<p class="empty">لا توجد قوائم بعد. اضغط «قائمة جديدة».</p>'}</div>`;
  }

  function renderReader(host, id) {
    const l = lists.find(x => x.id === id);
    if (!l) { host.innerHTML = lockHTML('قوائمي', 'القائمة غير موجودة.', '<a class="btn" href="#lists">العودة</a>'); return; }
    const done = l.items.filter((it, i) => lcGet(id, i) >= it.count).length;
    host.innerHTML = `
      <a class="back" href="#lists"><svg class="i" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h14M12 5l7 7-7 7"/></svg> العودة إلى قوائمي</a>
      <div class="detail-head"><h1 id="listsTitle" class="page-title">${esc(l.name)}</h1>
        <div class="detail-tools"><span class="progress" id="plProgress">أتممتَ ${done} من ${l.items.length}</span>
          <button class="btn small" type="button" data-act="pl-reset-all"><svg class="i" viewBox="0 0 24 24" aria-hidden="true"><path d="M3 12a9 9 0 1 0 3-6.7L3 8M3 3v5h5"/></svg> إعادة ضبط الكل</button></div></div>
      <div class="zikr-list">${l.items.map((it, i) => `
        <article class="zikr" data-i="${i}">
          <div class="zikr-text">${esc(it.text)}</div>
          <div class="zikr-foot"><div class="meta"><span>التكرار: <span class="zikr-count">${it.count} ${it.count === 1 ? 'مرة' : 'مرات'}</span></span></div>
            <div class="counter-wrap"><button class="counter" type="button" data-act="pl-inc" aria-label="عدّ مرة"><span>0</span></button>
              <small>من ${it.count}</small><button class="reset-one" type="button" data-act="pl-reset">إعادة</button></div></div></article>`).join('')}</div>`;
    $$('.zikr', host).forEach(c => paintCounter(c, l));
  }
  function paintCounter(card, l) {
    const i = +card.dataset.i, it = l.items[i], v = lcGet(l.id, i);
    const b = $('.counter', card);
    b.style.setProperty('--p', Math.min(100, v / it.count * 100));
    b.firstElementChild.textContent = v >= it.count ? '✓' : v;
    b.classList.toggle('complete', v >= it.count);
    b.setAttribute('aria-label', `عدّ مرة، العدد ${v} من ${it.count}`);
    card.classList.toggle('done', v >= it.count);
  }
  function paintProgress(l) {
    const done = l.items.filter((it, i) => lcGet(l.id, i) >= it.count).length;
    const el = $('#plProgress'); if (el) el.textContent = `أتممتَ ${done} من ${l.items.length}`;
    return done === l.items.length;
  }

  /* ===== نافذة التحرير ===== */
  function openDialog(html) {
    let d = $('#plDialog');
    if (!d) {
      d = document.createElement('dialog');
      d.id = 'plDialog'; d.setAttribute('aria-label', 'تحرير');
      document.body.appendChild(d);
      d.addEventListener('click', e => { if (e.target === d || e.target.closest('[data-close]')) d.close(); });
    }
    d.innerHTML = html;
    if (d.showModal) d.showModal(); else d.setAttribute('open', '');
    return d;
  }
  const itemRow = (text, count) => `<div class="pl-item">
      <textarea class="txt area" maxlength="500" rows="2" placeholder="نص الذكر" aria-label="نص الذكر">${esc(text || '')}</textarea>
      <label class="pl-count"><span>التكرار</span><input class="txt" type="number" min="1" max="1000" inputmode="numeric" value="${count || 1}" aria-label="عدد التكرار"></label>
      <button class="icon-btn" type="button" data-act="pl-del-item" aria-label="حذف هذا الذكر"><svg class="i" viewBox="0 0 24 24" aria-hidden="true"><path d="M18 6 6 18M6 6l12 12"/></svg></button></div>`;

  function openEditor(l) {
    const d = openDialog(`<div class="dlg-head"><h2>${l ? 'تعديل القائمة' : 'قائمة جديدة'}</h2>
        <button class="icon-btn" type="button" data-close aria-label="إغلاق"><svg class="i" viewBox="0 0 24 24" aria-hidden="true"><path d="M18 6 6 18M6 6l12 12"/></svg></button></div>
      <form class="pl-edit" id="plForm" data-id="${l ? esc(l.id) : ''}">
        <label class="field col"><span>اسم القائمة</span><input id="plName" class="txt" maxlength="60" required value="${l ? esc(l.name) : ''}"></label>
        <div id="plItems">${(l ? l.items : [{ text: '', count: 1 }]).map(it => itemRow(it.text, it.count)).join('')}</div>
        <button class="btn small" type="button" data-act="pl-add-item">+ إضافة ذكر</button>
        <p class="note">حتى 50 ذكرًا، ونص كل ذكر حتى 500 حرف، والتكرار من 1 إلى 1000.</p>
        <div class="row"><button class="btn primary" type="submit" id="plSave">حفظ</button><button class="btn" type="button" data-close>إلغاء</button></div>
      </form>`);
    $('#plName', d).focus();
  }

  async function saveForm(form) {
    const rows = $$('.pl-item', form);
    const items = [];
    for (const r of rows) {
      const text = $('textarea', r).value.trim();
      const count = parseInt($('input', r).value, 10);
      if (!text) { toast('اكتب نص كل ذكر أو احذف الصف الفارغ'); return; }
      if (!(count >= 1 && count <= 1000)) { toast('التكرار من 1 إلى 1000'); return; }
      items.push({ text, count });
    }
    if (!items.length) { toast('أضف ذكرًا واحدًا على الأقل'); return; }
    if (items.length > 50) { toast(ERR.BAD_ITEMS); return; }
    const btn = $('#plSave'); btn.disabled = true;
    try {
      const saved = await rpc('plus_save_list', { p_id: form.dataset.id || null, p_name: $('#plName').value, p_items: items });
      const ix = lists.findIndex(x => x.id === saved.id);
      if (ix >= 0) lists[ix] = saved; else lists.push(saved);
      $('#plDialog').close();
      toast('تم حفظ القائمة');
      render();
    } catch (e) { toast(errMsg(e)); btn.disabled = false; }
  }

  /* ===== الأحداث ===== */
  document.addEventListener('click', async e => {
    const t = e.target.closest('[data-act^="pl-"]');
    if (!t) return;
    const act = t.dataset.act;
    if (act === 'pl-login') { Z.signIn(location.hash.startsWith('#lists') ? '#lists' : location.hash.startsWith('#gift') ? '#gift' : '#plus'); return; }
    if (!isPlus()) return;
    if (act === 'pl-new') { if (lists.length >= 20) { toast(ERR.LIST_LIMIT); return; } openEditor(null); }
    else if (act === 'pl-edit') openEditor(lists.find(x => x.id === t.closest('.pl-list').dataset.id));
    else if (act === 'pl-add-item') {
      const box = $('#plItems');
      if ($$('.pl-item', box).length >= 50) { toast('الحد الأقصى 50 ذكرًا'); return; }
      box.insertAdjacentHTML('beforeend', itemRow('', 1));
      $$('textarea', box).pop().focus();
    } else if (act === 'pl-del-item') { const box = $('#plItems'); if ($$('.pl-item', box).length > 1) t.closest('.pl-item').remove(); else toast('يلزم ذكر واحد على الأقل'); }
    else if (act === 'pl-delete') {
      const l = lists.find(x => x.id === t.closest('.pl-list').dataset.id);
      if (!l || !confirm(`حذف القائمة «${l.name}» نهائيًا؟`)) return;
      try { await rpc('plus_delete_list', { p_id: l.id }); lists = lists.filter(x => x.id !== l.id); toast('تم حذف القائمة'); render(); }
      catch (err) { toast(errMsg(err)); }
    } else if (act === 'pl-inc' || act === 'pl-reset' || act === 'pl-reset-all') {
      const l = lists.find(x => x.id === listId());
      if (!l) return;
      if (act === 'pl-reset-all') { l.items.forEach((_, i) => lcSet(l.id, i, 0)); renderLists(); toast('تمت إعادة ضبط العدّادات'); return; }
      const card = t.closest('.zikr'), i = +card.dataset.i, it = l.items[i], v = lcGet(l.id, i);
      if (act === 'pl-reset') lcSet(l.id, i, 0);
      else {
        if (v >= it.count) return;
        lcSet(l.id, i, v + 1);
        if (v + 1 >= it.count) { reportDone(1); if (navigator.vibrate) navigator.vibrate([20, 40, 20]); }
        else if (navigator.vibrate) navigator.vibrate(10);
      }
      paintCounter(card, l);
      if (paintProgress(l) && act === 'pl-inc') toast('تقبّل الله منك، أتممتَ هذه القائمة');
    }
  });
  document.addEventListener('submit', e => { if (e.target.id === 'plForm') { e.preventDefault(); saveForm(e.target); } });
  document.addEventListener('change', e => {
    const m = { plSkin: 'skin', plUiFont: 'uiFont', plTextFont: 'textFont' }[e.target.id];
    if (!m || !isPlus()) return;
    prefs = cleanPrefs({ ...prefs, [m]: e.target.value });
    wr('zikr:plusprefs', prefs);
    applyPrefs(true);
    schedulePush();
  });
  window.addEventListener('hashchange', () => { render(); if (location.hash.startsWith('#plus') && isPlus()) loadStats(); });

  /* ===== حالة ظاهرة في الواجهة ===== */
  function paint() {
    const plus = isPlus();
    const badge = $('#plusBadge'); if (badge) badge.hidden = !plus;
    const chip = $('#plusLink'); if (chip) chip.hidden = plus;
    const ap = $('#adminPanel'); if (ap) ap.hidden = !(state && state.is_admin);
    Z.plus = state;
    render();
  }

  // بطاقة «قوائمي» داخل قسم الأذكار (تظهر للجميع، وتشرح الميزة لغير الأعضاء)
  (function addAdhkarCard() {
    const host = $('#adhkarCards');
    if (!host || host.querySelector('[href="#lists"]')) return;
    host.insertAdjacentHTML('beforeend', `<a class="sec-card pl-card" href="#lists">
      <span class="sec-icon"><svg class="i" viewBox="0 0 24 24" aria-hidden="true"><path d="m12 3 2.6 5.6 6.1.7-4.5 4.2 1.2 6L12 16.5 6.6 19.5l1.2-6L3.3 9.3l6.1-.7z"/></svg></span>
      <span><h2>قوائمي المخصصة</h2><p>أذكارك بعدد تكرار تختاره — لأعضاء Plus.</p></span></a>`);
  })();

  // يتكرر SIGNED_IN عند عودة التبويب للتركيز؛ نعيد التحميل فقط عند تغيّر المستخدم
  if (Z.sb) {
    Z.sb.auth.onAuthStateChange((ev, ses) => {
      const uid = ses && ses.user ? ses.user.id : null;
      if (uid === lastUid) return;
      setTimeout(loadState, 0);
    });
  }
  render();
  loadState();
})();
