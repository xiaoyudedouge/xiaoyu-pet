/* 小鱼陪你打游戏 · PWA 离线壳
   策略：安装时预缓存界面外壳（HTML / CSS / JS / 图标 / 立绘）；
   其余请求走「网络优先，失败回缓存」，避免把 DSH / 模型接口的响应缓存住。 */
const CACHE = 'xiaoyu-pwa-v1';
const SHELL = [
  './',
  './index.html',
  './style.css',
  './manifest.webmanifest',
  './assets/icon128.png',
  './assets/icon180.png',
  './assets/icon256.png',
  './assets/icon512.png',
  './assets/dshpet/idle.png',
  './js/config.js',
  './js/bridge.js',
  './js/dragfeel.js',
  './js/pet.js',
  './js/actions.js',
  './js/i18n.js',
  './js/ai.js',
  './js/voice.js',
  './js/live.js',
  './js/app.js'
];

self.addEventListener('install', (e) => {
  e.waitUntil(
    caches.open(CACHE)
      .then((c) => Promise.allSettled(SHELL.map((u) => c.add(u))))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  // 只处理同源静态资源；接口、跨域请求一律放行
  if (url.origin !== location.origin) return;

  e.respondWith(
    fetch(req)
      .then((res) => {
        if (res && res.ok && res.type === 'basic') {
          const copy = res.clone();
          caches.open(CACHE).then((c) => c.put(req, copy)).catch(() => {});
        }
        return res;
      })
      .catch(() => caches.match(req).then((hit) => hit || caches.match('./index.html')))
  );
});
