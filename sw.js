// sw.js — once internet; internet yoksa veya 3 sn icinde cevap gelmezse onbellek
const CACHE = "hesap-kitap-v330";
/* js/hk-version.js ile ayni olmali; acik sayfalar yeni surumu buradan anlar */
const SURUM = "2.33";
const BASE = self.location.pathname.replace(/\/?sw\.js$/i, "");
const ASSETS = [
  BASE + "/",
  BASE + "/index.html",
  BASE + "/css/style.css?v=20261227duzenli",
  BASE + "/js/vendor/firebase-app-compat-10.14.1.js",
  BASE + "/js/vendor/firebase-database-compat-10.14.1.js",
  BASE + "/js/vendor/firebase-auth-compat-10.14.1.js",
  BASE + "/js/hk-version.js?v=20261227duzenli",
  BASE + "/js/hk-xlsx.js?v=20261020vefaexcel",
  BASE + "/js/hk-foto.js?v=20261222fotokonu",
  BASE + "/js/hk-erisim.js?v=20261115duzelt",
  BASE + "/js/hk-tanitim.js?v=20261227duzenli",
  BASE + "/js/hk-ayarlar.js?v=20261222yedek",
  BASE + "/js/hk-yedek.js?v=20261227hedef",
  BASE + "/js/hk-surum.js?v=20261224oto",
  BASE + "/js/app.js?v=20261224oto",
  BASE + "/js/hk-kuyruk.js?v=20261224oto",
  BASE + "/js/firebase.js?v=20261222yedek",
  BASE + "/js/db.js?v=20261226hizli",
  BASE + "/js/hk-gerial.js?v=20261222gerial",
  BASE + "/js/hk-islem-excel.js?v=20261226aralik",
  BASE + "/js/hk-butce.js?v=20261222gercek",
  BASE + "/js/modules/islemler.js?v=20261227duzenli",
  BASE + "/js/modules/tekrar.js?v=20261227duzenli",
  BASE + "/js/modules/yaklasan.js?v=20261222alacak",
  BASE + "/js/modules/birikim.js?v=20261227duzenli",
  BASE + "/js/modules/verilen-altinlar.js?v=20261222gerial",
  BASE + "/js/modules/yukle.js?v=20261226duzelt",
  BASE + "/js/modules/altin.js?v=20261223altin",
  BASE + "/js/modules/kredi.js?v=20261223kredi",
  BASE + "/js/modules/alacaklar.js?v=20261223ince",
  BASE + "/js/modules/urun.js?v=20261222gerial",
  BASE + "/js/modules/cocugum.js?v=20261224cocuk",
  BASE + "/js/modules/arabam.js?v=20261222arabam",
  BASE + "/manifest.json?v=20260209desk",
  BASE + "/icons/favicon.ico?v=20260209desk",
  BASE + "/icons/icon-180.png?v=20260209desk",
  BASE + "/icons/icon-192.png?v=20260209desk",
  BASE + "/icons/icon-256.png?v=20260209desk",
  BASE + "/icons/icon-512.png?v=20260209desk",
  BASE + "/icons/pwa-win-180.png?v=20260209desk",
  BASE + "/icons/pwa-win-192.png?v=20260209desk",
  BASE + "/icons/pwa-win-256.png?v=20260209desk",
  BASE + "/icons/pwa-win-512.png?v=20260209desk"
];

const BEKLE_MS = 3000;

self.addEventListener("install", (e) => {
  /* Dosyalardan biri inmezse kurulum iptal olur; eski surum ve onbellegi yerinde kalir. */
  e.waitUntil(
    caches.open(CACHE)
      .then(cache => cache.addAll(ASSETS.map(u => new Request(u, { cache: "reload" }))))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (e) => {
  e.waitUntil(
    caches.keys().then(keys =>
      Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k)))
    ).then(() => self.clients.claim())
  );
});

self.addEventListener("message", (e) => {
  if (e.data && e.data.type === "SKIP_WAITING") self.skipWaiting();
  if (e.data && e.data.type === "HK_SURUM_SOR" && e.ports[0]) e.ports[0].postMessage(SURUM);
});

self.addEventListener("fetch", (e) => {
  if (!e.request.url.startsWith(self.location.origin + BASE + "/")) return;
  if (e.request.method !== "GET") return;
  const isDoc = e.request.mode === "navigate";
  e.respondWith(getir(e, isDoc));
});

/* Sayfa hangi adresle acilirsa acilsin (?hk_r=... gibi) onbellekteki index.html verilir. */
function onbellekten(istek, isDoc) {
  return caches.open(CACHE).then(c => isDoc ? c.match(BASE + "/index.html") : c.match(istek));
}

async function getir(e, isDoc) {
  const ag = fetch(e.request, { cache: "no-store" }).then(yanit => {
    /* index.html yalnizca kurulumda saklanir: dosyalariyla ayni surumde kalsin */
    if (!isDoc && yanit.status === 200) {
      const kopya = yanit.clone();
      e.waitUntil(caches.open(CACHE).then(c => c.put(e.request, kopya)));
    }
    return yanit;
  });
  ag.catch(() => {});
  let ilk = null;
  if (navigator.onLine !== false) {
    ilk = await Promise.race([
      ag.catch(() => null),
      new Promise(r => setTimeout(() => r(null), BEKLE_MS))
    ]);
    if (ilk && ilk.status < 500) return ilk;
  }
  return (await onbellekten(e.request, isDoc)) || ilk || ag;
}
