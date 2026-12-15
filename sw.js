/* Daily Planner service worker：快取 app 外殼，離線都開到；貼紙圖片用過就快取。
   所有路徑都係相對路徑，喺 GitHub Pages 子路徑（例如 /2027-planner/）都運作到。 */
const CACHE = "planner-shell-v15";
const STICKER_CACHE = "planner-stickers-v1";
const SHELL = [
  ".",
  "index.html",
  "styles.css",
  "app.js",
  "manifest.webmanifest",
  "icons/icon-192.png",
  "icons/icon-512.png",
  "stickers/manifest.json"
];

self.addEventListener("install", event => {
  event.waitUntil(
    caches.open(CACHE)
      .then(cache => cache.addAll(SHELL))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", event => {
  event.waitUntil(
    caches.keys()
      .then(keys => Promise.all(
        keys.filter(k => k !== CACHE && k !== STICKER_CACHE).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", event => {
  const url = new URL(event.request.url);
  /* 只處理自己網站嘅 GET；Supabase 同其他跨網站請求直接行網絡，唔入快取 */
  if (event.request.method !== "GET" || url.origin !== self.location.origin) return;

  /* 貼紙圖片：cache-first，用過嘅貼紙離線都黐到；唔預先下載全部 1,139 張 */
  if (/\/stickers\/.+\.png$/i.test(url.pathname)) {
    event.respondWith(
      caches.open(STICKER_CACHE).then(cache =>
        cache.match(event.request).then(cached => cached || fetch(event.request).then(res => {
          if (res && res.ok) cache.put(event.request, res.clone());
          return res;
        })))
    );
    return;
  }

  event.respondWith(
    caches.match(event.request, { ignoreSearch: true }).then(cached => {
      const network = fetch(event.request).then(res => {
        if (res && res.ok) {
          const copy = res.clone();
          caches.open(CACHE).then(cache => cache.put(event.request, copy));
        }
        return res;
      }).catch(() => cached);
      /* 有快取就即刻俾快取，同時喺背景更新；冇快取就等網絡 */
      return cached || network;
    })
  );
});
