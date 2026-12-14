/* عامل الخدمة لتطبيق العيادة (PWA)
   - الصفحة: من الشبكة أولًا، وإذا ماكو إنترنت تطلع آخر نسخة محفوظة.
   - الصور والخطوط والأيقونات: من الحفظ، وتتحدث بالخلفية.
   - طلبات Supabase (الحجوزات والإعدادات والدخول) ما تنحفظ أبدًا.
   - الإشعارات: يعرض {title, body} اللي يجي من السيرفر، والضغط يفتح لوحة العيادة. */
const VERSION = 'v3';
const CACHE = 'clinic-' + VERSION;
const EN = /[?&]ed=intl\b/.test(self.location.search);
const CORE = ['./', 'hero.jpg', 'hero.webp', 'logo-mark.webp', 'whitening-after.webp', 'whitening-before.webp', 'map.webp',
  'svc-aligner.webp', 'svc-cleaning.webp', 'svc-filling.webp', 'svc-implant.webp', 'svc-root.webp', 'svc-whitening.webp',
  'team-implant.webp', 'team-kids.webp', 'team-ortho.webp',
  'icon-192.png', 'icon-512.png', 'icon-maskable-512.png', 'apple-touch-icon.png'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE)
    .then(c => Promise.all(CORE.map(u => c.add(new Request(u, {cache: 'reload'})).catch(() => null))))
    .then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(caches.keys()
    .then(keys => Promise.all(keys.filter(k => k.startsWith('clinic-') && k !== CACHE).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});

// قاعدة البيانات وأي API: ما نلمسها
const isBackend = url =>
  /(^|\.)supabase\.(co|in|net)$/.test(url.hostname) ||
  /\/(rest|auth|storage|realtime|functions)\/v1\//.test(url.pathname);

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (isBackend(url)) return;
  if (url.protocol !== 'https:' && url.protocol !== 'http:') return;

  // الصفحة نفسها: الشبكة أولًا
  if (req.mode === 'navigate') {
    e.respondWith(
      fetch(req).then(res => {
        if (res && res.ok) { const copy = res.clone(); caches.open(CACHE).then(c => c.put('./', copy)); }
        return res;
      }).catch(() => caches.match('./').then(r => r || caches.match(req)).then(r => r || Response.error()))
    );
    return;
  }

  // الصور والخطوط والستايل والـmanifest: من الحفظ وتتحدث بالخلفية
  const same = url.origin === self.location.origin;
  const fonts = url.hostname === 'fonts.googleapis.com' || url.hostname === 'fonts.gstatic.com';
  const kind = req.destination;
  if ((same && ['image', 'font', 'style', 'manifest'].includes(kind)) || fonts) {
    e.respondWith(caches.open(CACHE).then(c => c.match(req).then(hit => {
      const net = fetch(req).then(res => {
        if (res && (res.ok || res.type === 'opaque')) c.put(req, res.clone());
        return res;
      }).catch(() => hit);
      return hit || net;
    })));
  }
});

// إشعار حجز جديد: السيرفر يدز JSON بيه title و body
self.addEventListener('push', e => {
  let d = {};
  try { d = e.data ? e.data.json() : {}; } catch (x) { d = {body: e.data ? e.data.text() : ''}; }
  const title = typeof d.title === 'string' && d.title ? d.title : (EN ? 'New booking' : 'حجز جديد');
  const body = typeof d.body === 'string' ? d.body : '';
  e.waitUntil(self.registration.showNotification(title, {
    body,
    icon: 'icon-192.png',
    badge: 'icon-192.png',
    lang: EN ? 'en' : 'ar',
    dir: EN ? 'ltr' : 'rtl',
    tag: 'booking',
    renotify: true,
    data: {url: './?tab=bookings#admin'}
  }));
});

// الضغط على الإشعار يفتح لوحة العيادة
self.addEventListener('notificationclick', e => {
  e.notification.close();
  // يفتح اللوحة على «الحجوزات» مباشرة
  const target = new URL('./?tab=bookings#admin', self.registration.scope).href;
  e.waitUntil(self.clients.matchAll({type: 'window', includeUncontrolled: true}).then(list => {
    for (const w of list) {
      if (w.url.startsWith(self.registration.scope) && 'focus' in w) {
        w.postMessage({type: 'open-admin', tab: 'bookings'});
        return w.focus();
      }
    }
    return self.clients.openWindow ? self.clients.openWindow(target) : null;
  }));
});
