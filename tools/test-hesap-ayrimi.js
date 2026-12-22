/* Ayni cihazda iki hesap: birinin yerel verisi digerine gecmemeli.
   Once bir kez: cd tools && npm install */
var fs = require("fs");
var path = require("path");
var vm = require("vm");
var idb = require("fake-indexeddb");

/* Eski surumle karsilastirmak icin: HK_KOK=<klasor> */
var KOK = process.env.HK_KOK || path.join(__dirname, "..");

function assert(ad, cond, detay) {
  if (cond) return;
  console.error("FAIL", ad, detay === undefined ? "" : JSON.stringify(detay));
  process.exitCode = 1;
}

/* Sayfa yenilemelerinde kalan cihaz ve bulut durumu */
function cihazYap() {
  return { ls: {}, indexedDB: new idb.IDBFactory(), bulut: {}, uid: null };
}

function sayfaAc(c) {
  function ref(yol) {
    return {
      once: async function () { var v = c.bulut[yol]; return { val: function () { return v === undefined ? null : JSON.parse(JSON.stringify(v)); } }; },
      set: async function (v) {
        c.bulut[yol] = JSON.parse(JSON.stringify(v));
        var m = yol.match(/^(.*\/islemler)\/(\w+)$/);
        if (m) { c.bulut[m[1]] = c.bulut[m[1]] || {}; c.bulut[m[1]][m[2]] = c.bulut[yol]; }
      },
      remove: async function () { delete c.bulut[yol]; },
      transaction: async function (f) { c.bulut[yol] = f(c.bulut[yol] === undefined ? null : c.bulut[yol]); }
    };
  }
  var auth = { get currentUser() { return c.uid ? { uid: c.uid, email: c.uid + "@ornek.test" } : null; }, signOut: async function () { c.uid = null; } };
  var p = {
    console: { log: console.log, warn: function () {}, error: console.error, info: function () {} },
    setTimeout: setTimeout, clearTimeout: clearTimeout,
    indexedDB: c.indexedDB,
    localStorage: {
      getItem: function (k) { return k in c.ls ? c.ls[k] : null; },
      setItem: function (k, v) { c.ls[k] = String(v); },
      removeItem: function (k) { delete c.ls[k]; }
    },
    CustomEvent: function (t) { this.type = t; },
    dispatchEvent: function () {}, addEventListener: function () {},
    document: { getElementById: function () { return null; }, querySelectorAll: function () { return []; }, addEventListener: function () {} },
    firebase: { auth: function () { return auth; } }
  };
  p.window = p;
  vm.createContext(p);
  ["js/hk-kuyruk.js", "js/firebase.js", "js/db.js"].forEach(function (f) {
    if (!fs.existsSync(path.join(KOK, f))) return;
    vm.runInContext(fs.readFileSync(path.join(KOK, f), "utf8"), p, { filename: f });
  });
  vm.runInContext("_fbDb = window._fbDb = { ref: window._ref };", Object.assign(p, { _ref: ref }));
  return p;
}

async function girisYap(c, uid) {
  var p = sayfaAc(c);
  await p.initApp().catch(function () {});
  c.uid = uid;
  c.ls["hk-oturum-uid"] = uid;
  await p.initApp();
  await p.fbVerileriYukle();
  return p;
}

async function cikisYap(p) { await p.fbCikisBulut(); }

function eskiDepoyaYaz(c, kayit) {
  return new Promise(function (tamam, hata) {
    var r = c.indexedDB.open("hesap-kitap-db", 2);
    r.onupgradeneeded = function () {
      r.result.createObjectStore("islemler", { keyPath: "id", autoIncrement: true });
      r.result.createObjectStore("kategoriler", { keyPath: "id", autoIncrement: true });
      r.result.createObjectStore("ayarlar", { keyPath: "key" });
    };
    r.onerror = function () { hata(r.error); };
    r.onsuccess = function () {
      var t = r.result.transaction("islemler", "readwrite");
      t.objectStore("islemler").add(kayit);
      t.oncomplete = function () { r.result.close(); tamam(); };
    };
  });
}

(async function () {
  var ISLEM = { tip: "gider", tutar: 100, tarih: "2026-12-01", kategori: "EV - Kira", aciklama: "A" };

  /* 1) A kayit girer, cikar; ayni cihazda B yeni hesapla girer */
  var c = cihazYap();
  var p = await girisYap(c, "A");
  await p.IslemlerDB.add(ISLEM);
  await cikisYap(p);
  p = await girisYap(c, "B");
  assert("B, A'nin islemini gormez", (await p.IslemlerDB.getAll()).length === 0, await p.IslemlerDB.getAll());
  assert("B'nin bulutuna islem yazilmaz", !c.bulut["users/B/islemler"], c.bulut["users/B/islemler"]);
  assert("B varsayilan kategorileri alir", (await p.KategorilerDB.getAll()).length > 0);
  await cikisYap(p);
  p = await girisYap(c, "A");
  assert("A kendi islemini bulur", (await p.IslemlerDB.getAll()).length === 1);
  await cikisYap(p);

  /* 2) Guncelleme aninda A'nin oturumu acik: ortak depo A'ya kalir */
  c = cihazYap();
  c.ls["hk-oturum-uid"] = "A";
  await eskiDepoyaYaz(c, ISLEM);
  p = await girisYap(c, "A");
  assert("eski depo A'da kalir", (await p.IslemlerDB.getAll()).length === 1);
  await cikisYap(p);
  p = await girisYap(c, "B");
  assert("eski depo B'ye gecmez", (await p.IslemlerDB.getAll()).length === 0 && !c.bulut["users/B/islemler"]);
  await cikisYap(p);

  /* 3) Guncelleme aninda oturum kapali: ortak depoyu kimse devralmaz */
  c = cihazYap();
  await eskiDepoyaYaz(c, ISLEM);
  p = await girisYap(c, "B");
  assert("sahipsiz depo B'ye gecmez", (await p.IslemlerDB.getAll()).length === 0 && !c.bulut["users/B/islemler"]);

  /* 4) Sayfa yenilenmeden hesap degisirse de depo degisir */
  await p.IslemlerDB.add(ISLEM);
  c.uid = "D";
  assert("acik sayfada depo degisir", (await p.IslemlerDB.getAll()).length === 0);

  /* 5) localStorage yedekleri hesap basina ayri */
  if (typeof p.hkYerelAnahtar === "function") {
    var d = p.hkYerelAnahtar("hk-cocugum");
    c.uid = "B";
    assert("yedek anahtari ayri", d !== p.hkYerelAnahtar("hk-cocugum"));
  }
  ["birikim", "cocugum", "verilen-altinlar", "yukle"].forEach(function (m) {
    var s = fs.readFileSync(path.join(KOK, "js/modules/" + m + ".js"), "utf8");
    assert(m + ": hesaba bagli olmayan yedek", !/localStorage\.[gs]etItem\((LS_KEY|VA_LS_KEY|"hk-birikim)/.test(s) && !/return "hk-butce-"/.test(s));
  });

  if (!process.exitCode) console.log("hesap ayrimi tamam");
})().catch(function (e) { console.error("FAIL", e); process.exitCode = 1; });
