/* حالة الموقع: وضع الصيانة
   عند تفعيله من لوحة المطوّر يظهر للزوار قسم مواقيت الصلاة فقط، وفوقه وتحته رسالة اعتذار.
   ملاحظة صريحة: هذا قفل عرض في الواجهة (لا قفل أمني). أمان العضويات والأكواد يفرضه الخادم دائمًا.
   عند تعذّر الاتصال بالخادم يعمل الموقع طبيعيًا (لا يُحبس أحد في وضع صيانة قديم).
   صفحة #admin تبقى متاحة للمطوّر ليوقف الصيانة. */
(() => {
  'use strict';
  const Z = window.Zikr;
  if (!Z) return;
  const { $ } = Z;
  const KEY = 'zikr:maint';
  const DEFAULT_MSG = 'نعتذر، الموقع تحت الصيانة لغرض التحسين، وستعود بقية الأقسام قريبًا بإذن الله.';
  let on = false, msg = '', lastCheck = 0;

  const root = document.documentElement;
  const store = v => { try { if (v) localStorage.setItem(KEY, JSON.stringify(v)); else localStorage.removeItem(KEY); } catch (e) { /* تجاهل */ } };

  function banner(pos) {
    const d = document.createElement('div');
    d.className = 'maint-banner';
    d.dataset.maint = pos;
    d.setAttribute('role', 'status');
    d.innerHTML = '<svg class="i" viewBox="0 0 24 24" aria-hidden="true"><path d="M14.7 6.3a4 4 0 0 0-5.4 5.4L3 18l3 3 6.3-6.3a4 4 0 0 0 5.4-5.4l-2.6 2.6-2.4-.6-.6-2.4z"/></svg><div><strong>نعتذر، الموقع تحت الصيانة</strong><p></p><small>مواقيت الصلاة متاحة أدناه كالمعتاد.</small></div>';
    $('p', d).textContent = msg || DEFAULT_MSG;       // textContent: لا حقن HTML من رسالة المطوّر
    if (pos === 'bottom') $('small', d).textContent = 'نشكر صبرك، ونعتذر عن أي إزعاج.';
    return d;
  }

  function paint() {
    const v = $('#view-prayer');
    $$all('.maint-banner').forEach(b => b.remove());
    if (on && v) { v.prepend(banner('top')); v.append(banner('bottom')); }
  }
  const $$all = sel => Array.from(document.querySelectorAll(sel));

  // أثناء الصيانة: المسموح فقط المواقيت ولوحة المطوّر
  function lockRoute() {
    if (!on) return;
    const h = location.hash.replace(/^#/, '').split('/')[0];
    if (h && h !== 'prayer' && h !== 'admin') location.replace('#prayer');
  }

  function apply(next, message) {
    on = !!next; msg = (message || '').slice(0, 300);
    if (on) root.setAttribute('data-maint', '1'); else root.removeAttribute('data-maint');
    store(on ? { on: true, msg } : null);
    paint();
    lockRoute();
  }

  async function check(force) {
    const now = Date.now();
    if (!force && now - lastCheck < 30000) return;
    lastCheck = now;
    if (!Z.sb) { apply(false); return; }
    try {
      const { data, error } = await Z.sb.rpc('get_site_status');
      if (error || !data) apply(false); else apply(data.maintenance, data.message);
    } catch (e) { apply(false); }
  }

  // من لوحة المطوّر بعد تغيير الحالة
  Z.setSiteStatus = s => { lastCheck = Date.now(); apply(s && s.maintenance, s && s.message); };

  window.addEventListener('hashchange', lockRoute);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) check(false); });
  setInterval(() => { if (!document.hidden) check(true); }, 300000);

  // رسم فوري من آخر حالة معروفة، ثم تأكيد من الخادم
  try { const c = JSON.parse(localStorage.getItem(KEY) || 'null'); if (c && c.on) { on = true; msg = c.msg || ''; paint(); lockRoute(); } } catch (e) { /* تجاهل */ }
  check(true);
})();
