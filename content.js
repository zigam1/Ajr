/* المحتوى والإعلانات: بنرات وصور + رسائل ثابتة يديرها المطوّر من لوحة الإدارة.
   - يقرأ الزائر ما هو «مفعّل وحان وقته» فقط من الخادم (get_public_content)، ولا يعرض الخادم غير ذلك.
   - تظهر التعديلات للجميع دون تحديث يدوي: فحص عند الفتح وعند العودة للتبويب وكل 90 ثانية.
   - كل النصوص تُدرج عبر textContent، والروابط http/https أو مسار داخلي # فقط، والألوان #RRGGBB فقط.
   - عند فشل الاتصال يبقى ما كان معروضًا (من آخر نسخة محفوظة)، ولا يتأثر أي جزء آخر من الموقع. */
(() => {
  'use strict';
  const Z = window.Zikr;
  if (!Z) return;
  const KEY = 'zikr:content', IMG = 'zikr:ctimg:';
  const COLOR = /^#[0-9a-fA-F]{6}$/;
  const LINK = /^(https?:\/\/[^\s<>"]+|#[a-z0-9/_-]*)$/;
  const IMGSRC = /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/]+=*$/;

  let items = [], lastCheck = 0, sig = '';
  const mem = new Map();           // id:v -> data URL
  const pending = new Map();       // id:v -> Promise

  /* ===== بناء العناصر (يُستخدم أيضًا في معاينة لوحة الإدارة) ===== */
  function anchor(href, cls) {
    const a = document.createElement('a');
    a.className = cls;
    if (href.startsWith('#')) a.href = href;
    else { a.href = href; a.target = '_blank'; a.rel = 'noopener noreferrer'; }
    return a;
  }

  function messageNode(it) {
    const el = document.createElement('div');
    el.className = 'ct-item ct-msg';
    el.dataset.scope = it.scope || 'all';
    el.setAttribute('role', 'status');
    const bg = COLOR.test(it.bg_color || '') ? it.bg_color : '', fg = COLOR.test(it.text_color || '') ? it.text_color : '';
    if (bg || fg) {
      el.classList.add('custom');
      if (bg) el.style.setProperty('--ct-bg', bg);
      if (fg) el.style.setProperty('--ct-fg', fg);
    }
    const p = document.createElement('span');
    p.className = 'ct-msg-text';
    p.textContent = it.body || '';
    el.appendChild(p);
    if (it.link_url && LINK.test(it.link_url)) {
      const a = anchor(it.link_url, 'ct-msg-link');
      a.textContent = it.link_text || 'المزيد';
      el.appendChild(a);
    }
    return el;
  }

  function bannerNode(it, src) {
    const wrap = document.createElement('div');
    wrap.className = 'ct-item ct-banner';
    wrap.dataset.scope = it.scope || 'all';
    const hasLink = it.link_url && LINK.test(it.link_url) && it.placement !== 'logo';
    const host = hasLink ? anchor(it.link_url, 'ct-banner-in') : document.createElement('div');
    if (!hasLink) host.className = 'ct-banner-in';
    const img = document.createElement('img');
    img.alt = it.alt || '';
    img.decoding = 'async';
    img.addEventListener('error', () => { wrap.hidden = true; });
    if (src && IMGSRC.test(src)) img.src = src; else wrap.hidden = true;
    host.appendChild(img);
    wrap.appendChild(host);
    wrap._img = img;
    return wrap;
  }

  // للمعاينة والعرض: يعيد العنصر الجاهز (للبنر يلزم تمرير مصدر الصورة)
  Z.contentNode = (it, src) => it.kind === 'message' ? messageNode(it) : bannerNode(it, src);

  /* ===== الصور: تُجلب مرة وتُحفظ بحسب الإصدار ===== */
  const ikey = it => it.id + ':' + it.v;
  function cachedImg(it) {
    const k = ikey(it);
    if (mem.has(k)) return mem.get(k);
    try {
      const c = JSON.parse(localStorage.getItem(IMG + it.id) || 'null');
      if (c && c.v === it.v && IMGSRC.test(c.src || '')) { mem.set(k, c.src); return c.src; }
    } catch (e) { /* تجاهل */ }
    return null;
  }
  function fetchImg(it) {
    const k = ikey(it);
    if (pending.has(k)) return pending.get(k);
    const pr = (async () => {
      try {
        const { data, error } = await Z.sb.rpc('get_content_image', { p_id: it.id });
        if (error || !data || !IMGSRC.test(data)) return null;
        mem.set(k, data);
        try { localStorage.setItem(IMG + it.id, JSON.stringify({ v: it.v, src: data })); } catch (e) { /* الحصة ممتلئة: نكتفي بالذاكرة */ }
        return data;
      } catch (e) { return null; } finally { pending.delete(k); }
    })();
    pending.set(k, pr);
    return pr;
  }

  /* ===== الحاويات ===== */
  let boxes = null;
  function ensureBoxes() {
    if (boxes) return boxes;
    const header = document.querySelector('.topbar'), main = document.getElementById('main');
    if (!header || !main) return null;
    const pinned = document.createElement('div'); pinned.id = 'ctPinned'; pinned.className = 'ct-zone ct-pinned';
    const flow = document.createElement('div'); flow.id = 'ctMsgs'; flow.className = 'ct-zone';
    const top = document.createElement('div'); top.id = 'ctTop'; top.className = 'ct-zone ct-banners';
    const bottom = document.createElement('div'); bottom.id = 'ctBottom'; bottom.className = 'ct-zone ct-banners';
    header.before(pinned, flow);
    main.prepend(top);
    main.append(bottom);
    if (window.ResizeObserver) new ResizeObserver(syncPin).observe(pinned);
    boxes = { pinned, flow, top, bottom };
    return boxes;
  }
  // الشريط العلوي لاصق (sticky) أيضًا، فنُزيحه بمقدار ارتفاع الرسائل المثبّتة كي لا يتداخلا
  function syncPin() {
    const b = boxes; if (!b) return;
    document.documentElement.style.setProperty('--ct-pin', b.pinned.offsetHeight + 'px');
  }

  const homeNow = () => { const h = location.hash.replace(/^#/, '').split('/')[0]; return h === '' || h === 'prayer'; };
  function setHome() { document.documentElement.setAttribute('data-ct-home', homeNow() ? '1' : '0'); }

  const live = (it, now) =>
    (!it.start_at || new Date(it.start_at).getTime() <= now) && (!it.end_at || new Date(it.end_at).getTime() > now);
  const order = (a, b) => (a.sort_order - b.sort_order) || 0;

  function render() {
    const now = Date.now();
    const list = items.filter(it => live(it, now));
    const s = list.map(it => it.id + it.v).join('|');
    if (s === sig && boxes) return;
    sig = s;
    const b = ensureBoxes();
    if (!b) return;
    b.pinned.textContent = ''; b.flow.textContent = ''; b.top.textContent = ''; b.bottom.textContent = '';
    const msgs = list.filter(i => i.kind === 'message').sort(order);
    msgs.forEach(it => (it.pinned ? b.pinned : b.flow).appendChild(messageNode(it)));
    const banners = list.filter(i => i.kind === 'banner').sort(order);
    let logoDone = false;
    banners.forEach(it => {
      if (it.placement === 'logo') { if (!logoDone) { logoDone = true; paintLogo(it); } return; }
      const node = bannerNode(it, cachedImg(it));
      (it.placement === 'bottom' ? b.bottom : b.top).appendChild(node);
      if (node.hidden || !node._img.src) fetchImg(it).then(src => { if (src && node.isConnected) { node._img.src = src; node.hidden = false; } });
    });
    if (!logoDone) removeLogo();
    syncPin();
  }

  /* الشعار: صورة صغيرة بجوار كلمة «ذِكر» في الشريط العلوي، دون إزالة الاسم أو تغيير التصميم */
  function removeLogo() { const o = document.querySelector('.logo .ct-logo'); if (o) o.remove(); }
  function paintLogo(it) {
    const a = document.querySelector('.topbar .logo');
    if (!a) return;
    const cur = a.querySelector('.ct-logo');
    if (cur && cur.dataset.k === ikey(it)) return;
    removeLogo();
    const set = src => {
      if (!src || !IMGSRC.test(src)) return;
      removeLogo();
      const img = document.createElement('img');
      img.className = 'ct-logo'; img.dataset.k = ikey(it); img.alt = it.alt || ''; img.decoding = 'async';
      img.addEventListener('error', () => img.remove());
      img.src = src;
      a.prepend(img);
    };
    const c = cachedImg(it);
    if (c) set(c); else fetchImg(it).then(set);
  }

  /* ===== التحميل والمزامنة ===== */
  const sane = d => Array.isArray(d) ? d.filter(x => x && typeof x.id === 'string' && (x.kind === 'banner' || x.kind === 'message')) : null;

  function store(list) {
    try { localStorage.setItem(KEY, JSON.stringify(list)); } catch (e) { /* تجاهل */ }
    // نظّف صور العناصر المحذوفة
    try {
      const keep = new Set(list.map(i => IMG + i.id));
      for (let i = localStorage.length - 1; i >= 0; i--) {
        const k = localStorage.key(i);
        if (k && k.startsWith(IMG) && !keep.has(k)) localStorage.removeItem(k);
      }
    } catch (e) { /* تجاهل */ }
  }

  async function check(force) {
    const now = Date.now();
    if (!force && now - lastCheck < 30000) return;
    lastCheck = now;
    if (!Z.sb) return;
    try {
      const { data, error } = await Z.sb.rpc('get_public_content');
      const list = sane(data);
      if (error || !list) return;             // فشل مؤقت: يبقى المعروض كما هو
      if (JSON.stringify(list) !== JSON.stringify(items)) { items = list; store(list); }
      render();
    } catch (e) { /* يبقى المعروض كما هو */ }
  }

  // من لوحة الإدارة بعد الحفظ: تحديث فوري على جهاز المطوّر
  Z.contentRefresh = () => check(true);

  window.addEventListener('hashchange', setHome);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) check(false); });
  setInterval(() => { if (!document.hidden) { render(); check(true); } }, 90000);

  setHome();
  try { const c = sane(JSON.parse(localStorage.getItem(KEY) || 'null')); if (c) { items = c; render(); } } catch (e) { /* تجاهل */ }
  check(true);
})();
