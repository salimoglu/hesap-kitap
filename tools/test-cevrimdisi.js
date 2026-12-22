/* Internetsiz girilen kayit, uygulama kapansa da kaybolmamali.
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
function kopya(v) { return v === undefined || v === null ? null : JSON.parse(JSON.stringify(v)); }
function bekle(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }

/* Agac yapili bulut; veritabani gibi bos nesneleri saklamaz */
function bulutYap() {
  var kok = {};
  function al(yol) { return yol.split("/").reduce(function (o, k) { return o && typeof o === "object" ? o[k] : undefined; }, kok); }
  function koy(yol, v) {
    var p = yol.split("/"), son = p.pop();
    var o = p.reduce(function (n, k) { return (n[k] = n[k] || {}); }, kok);
    if (v === null || v === undefined || (typeof v === "object" && !Object.keys(v).length)) delete o[son];
    else o[son] = kopya(v);
  }
  return { al: al, koy: koy };
}
function cihazYap(bulut) { return { ls: {}, indexedDB: new idb.IDBFactory(), bulut: bulut, acik: true, uid: "A", okumaHata: false }; }

/* Her cagri yeni acilmis bir sayfadir; onceki sayfanin bellekte bekleyen istekleri olur. */
function sayfaAc(c) {
  if (c.sayfa) c.sayfa.kapali = true;
  var s = (c.sayfa = { kapali: false });
  async function ag() {
    await bekle(1);
    while (!c.acik || s.kapali) { if (s.kapali) return new Promise(function () {}); await bekle(2); }
  }
  function ref(yol) {
    return {
      once: async function () { await ag(); if (c.okumaHata) throw { code: "X" }; var v = kopya(c.bulut.al(yol)); return { val: function () { return v; } }; },
      set: async function (v) { await ag(); c.bulut.koy(yol, v); },
      remove: async function () { await ag(); c.bulut.koy(yol, null); },
      transaction: async function (f) { f(null); await ag(); c.bulut.koy(yol, f(kopya(c.bulut.al(yol)))); }
    };
  }
  var ls = {
    getItem: function (k) { return k in c.ls ? c.ls[k] : null; },
    setItem: function (k, v) { c.ls[k] = String(v); },
    removeItem: function (k) { delete c.ls[k]; },
    key: function (i) { return Object.keys(c.ls)[i]; },
    get length() { return Object.keys(c.ls).length; }
  };
  c.ls["hk-oturum-uid"] = c.uid;
  var p = {
    console: { log: console.log, warn: function () {}, error: console.error, info: function () {} },
    setTimeout: setTimeout, clearTimeout: clearTimeout, indexedDB: c.indexedDB, localStorage: ls,
    navigator: { get onLine() { return c.acik; } },
    CustomEvent: function (t) { this.type = t; }, dispatchEvent: function () {}, addEventListener: function () {},
    document: { getElementById: function () { return null; }, querySelectorAll: function () { return []; }, addEventListener: function () {} },
    firebase: { auth: function () { return { currentUser: { uid: c.uid } }; } }, _ref: ref
  };
  p.window = p;
  vm.createContext(p);
  ["js/hk-kuyruk.js", "js/firebase.js", "js/db.js"].forEach(function (f) {
    if (fs.existsSync(path.join(KOK, f))) vm.runInContext(fs.readFileSync(path.join(KOK, f), "utf8"), p, { filename: f });
  });
  vm.runInContext("_fbDb = window._fbDb = { ref: window._ref };", p);
  return p;
}
async function giris(c) {
  var p = sayfaAc(c);
  await p.initApp();
  if (p.HK_KUYRUK) p.HK_KUYRUK.hepsiniGonder();
  await p.fbVerileriYukle();
  return p;
}
function cevrimdisiKaydet(p, yol, v) { return Promise.race([p.fbRtdbRef(yol).set(v), bekle(50)]); }
function islem(ad) { return { tip: "gider", tutar: 10, tarih: "2026-12-01", kategori: "EV - Kira", aciklama: ad }; }
async function adlar(p) { return (await p.IslemlerDB.getAll()).map(function (x) { return x.aciklama; }).sort().join(); }
function bulutAdlar(b) { return Object.values(b.al("users/A/islemler") || {}).map(function (x) { return x.aciklama; }).sort().join(); }

(async function () {
  /* 1) Islemler: ekle / duzelt / sil internetsiz, uygulama kapanir, bu arada baska cihaz da ekler */
  var b = bulutYap(), tel = cihazYap(b), pc = cihazYap(b);
  var p = await giris(tel);
  await p.IslemlerDB.add(islem("bir"));
  var silinecek = await p.IslemlerDB.add(islem("iki"));
  await bekle(20);
  tel.acik = false;
  await p.IslemlerDB.add(islem("cevrimdisi"));
  await p.IslemlerDB.delete(silinecek);
  var ilk = (await p.IslemlerDB.getAll()).filter(function (x) { return x.aciklama === "bir"; })[0];
  await p.IslemlerDB.update({ id: ilk.id, aciklama: "bir-duzeltildi" });
  var q = await giris(pc);
  await q.IslemlerDB.add(islem("pc"));
  await bekle(20);
  tel.acik = true;
  p = await giris(tel);
  await bekle(20);
  assert("telefonda hepsi durur", (await adlar(p)) === "bir-duzeltildi,cevrimdisi,pc", await adlar(p));
  assert("bulutta hepsi var", bulutAdlar(b) === "bir-duzeltildi,cevrimdisi,pc", bulutAdlar(b));
  assert("bekleyen kalmadi", !Object.keys(tel.ls).some(function (k) { return k.indexOf("hk-bekleyen") === 0; }));

  /* 2) Diger moduller: liste komple yazilir; iki cihazin degisiklikleri birlesir */
  var yol = "users/A/kredi_harcamalar";
  b.koy(yol, { k1: { id: "k1", t: 1 }, k2: { id: "k2", t: 2 } });
  await p.fbRtdbOku("kredi_harcamalar");
  tel.acik = false;
  var t0 = Date.now();
  if (p.HK_KUYRUK) await p.fbRtdbRef("kredi_harcamalar").set({ k1: { id: "k1", t: 5 }, k3: { id: "k3", t: 3 } });
  else await cevrimdisiKaydet(p, "kredi_harcamalar", { k1: { id: "k1", t: 5 }, k3: { id: "k3", t: 3 } });
  assert("internetsiz kayit ekrani bekletmez", Date.now() - t0 < 1000);
  b.koy(yol + "/k4", { id: "k4", t: 4 });
  tel.acik = true;
  p = await giris(tel);
  var okunan = await p.fbRtdbOku("kredi_harcamalar");
  await bekle(30);
  var beklenen = { k1: { id: "k1", t: 5 }, k3: { id: "k3", t: 3 }, k4: { id: "k4", t: 4 } };
  function ayni(x) { return JSON.stringify(Object.keys(x || {}).sort().map(function (k) { return x[k]; })) === JSON.stringify(Object.values(beklenen)); }
  assert("modul okurken bekleyeni gorur", ayni(okunan), okunan);
  assert("modul bulutta birlesir", ayni(b.al(yol)), b.al(yol));
  /* Silme, birlestirmeden sonra da calisir */
  await p.fbRtdbRef("kredi_harcamalar").set({ k3: { id: "k3", t: 3 } });
  await bekle(20);
  assert("sonraki silme gider", Object.keys(b.al(yol)).join() === "k3", b.al(yol));

  if (p.HK_KUYRUK) {
    /* 3) Ayni baglantida: cevrimdisi ekle + sil, sonra baglanti gelir */
    tel.acik = false;
    await p.fbRtdbRef("kredi_harcamalar").set({ k3: { id: "k3", t: 3 }, k9: { id: "k9" } });
    await p.fbRtdbRef("kredi_harcamalar").set({ k3: { id: "k3", t: 3 } });
    tel.acik = true;
    await bekle(60);
    assert("eklenip silinen geri gelmez", Object.keys(b.al(yol)).join() === "k3", b.al(yol));

    /* 4) Okuma basarisizken kaydetmek bulutu silmez */
    tel.okumaHata = true;
    await p.fbRtdbOku("kredi_harcamalar");
    await p.fbRtdbRef("kredi_harcamalar").set({ k7: { id: "k7" } });
    await bekle(20);
    assert("okuma hatasi listeyi silmez", Object.keys(b.al(yol)).sort().join() === "k3,k7", b.al(yol));
    tel.okumaHata = false;

    /* 5) Baska hesabin bekleyenleri gonderilmez */
    tel.acik = false;
    await p.IslemlerDB.add(islem("A-gizli"));
    tel.uid = "B"; tel.acik = true;
    await giris(tel);
    await bekle(20);
    assert("B'ye gecmez", !b.al("users/B/islemler"), b.al("users/B/islemler"));
    tel.uid = "A";
    p = await giris(tel);
    await bekle(20);
    assert("A donunce gonderilir", bulutAdlar(b).indexOf("A-gizli") >= 0);

    /* 6) Birlestirme kurallari */
    var m = p.HK_KUYRUK.birlestir;
    function es(ad, a, bk) { assert(ad, JSON.stringify(a) === JSON.stringify(bk), a); }
    var v0 = { aylar: [{ id: "1", y: { u1: 1 } }], uyeler: [{ id: "u1" }] };
    es("ic dizi id ile", m(v0,
      { aylar: [{ id: "1", y: { u1: 1, u2: 2 } }, { id: "2" }], uyeler: [{ id: "u1" }] },
      { aylar: [{ id: "1", y: { u1: 9 } }, { id: "3" }], uyeler: [{ id: "u1" }] }),
      { aylar: [{ id: "1", y: { u1: 9, u2: 2 } }, { id: "2" }, { id: "3" }], uyeler: [{ id: "u1" }] });
    es("metin dizisi", m(["A", "B"], ["A", "C"], ["A", "B", "D"]), ["A", "C", "D"]);
    es("degismeyen bulutu bozmaz", m({ a: 1, bos: {} }, { a: 1 }, { a: 7 }), { a: 7 });
    es("hepsini silme", m({ a: 1 }, null, { a: 1, b: 2 }), null);
  }
  if (!process.exitCode) console.log("cevrimdisi kayit tamam");
  process.exit();
})().catch(function (e) { console.error("FAIL", e); process.exit(1); });
