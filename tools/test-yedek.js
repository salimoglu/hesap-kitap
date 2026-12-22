/* Yedek dosyasi dogrulama ve geri yukleme birlestirmesi. */
var fs = require("fs");
var path = require("path");
var vm = require("vm");

function assert(ad, cond, detay) {
  if (cond) return;
  console.error("FAIL", ad, detay === undefined ? "" : JSON.stringify(detay));
  process.exitCode = 1;
}
function ayni(ad, a, b) { assert(ad, JSON.stringify(a) === JSON.stringify(b), a); }
function hataMi(f) { try { f(); return false; } catch (e) { return true; } }

var p = {
  console: console, setTimeout: setTimeout,
  hkKatNormKey: function (g, a) { return String(g).toLowerCase() + "|" + String(a).toLowerCase(); },
  document: { readyState: "complete", getElementById: function () { return null; }, addEventListener: function () {} }
};
p.window = p;
vm.createContext(p);
vm.runInContext(fs.readFileSync(path.join(__dirname, "../js/hk-yedek.js"), "utf8"), p);
var Y = p.HK_YEDEK;

/* Dosya */
var kok = { islemler: { 5: { id: 5, tutar: 1 } }, meta: { hkRole: "owner" }, vefaPaylasim: { a: 1 } };
var paket = Y.coz(JSON.stringify(Y.paketle(kok, "u", "2.2")));
ayni("yedekte yalnizca veri var", paket.veri, { islemler: kok.islemler });
["", "[]", "{}", '{"uygulama":"hesap-kitap","bicim":9,"veri":{"a":{"b":1}}}', '{"uygulama":"hesap-kitap","bicim":1,"veri":{}}',
  '{"uygulama":"hesap-kitap","bicim":1,"veri":{"a/b":{"c":1}}}', '{"uygulama":"hesap-kitap","bicim":1,"veri":{"a":{"x.y":1}}}',
  '{"uygulama":"hesap-kitap","bicim":1,"veri":{"islemler":"bozuk"}}'
].forEach(function (m) { assert("bozuk dosya reddedilir", hataMi(function () { Y.coz(m); }), m); });

/* Eksikleri ekle */
var d = Y.plan({
  islemler: { 1: { id: 1, tutar: 10, olusturma: 100 }, 2: { id: 2, tutar: 99, olusturma: 200 } },
  kategoriler: [null, { id: 1, grup: "EV", ad: "Kira" }],
  arabam: { a1: { id: "a1", km: 500, bakim: [{ id: "b1", tutar: 5 }] } },
  butce_2026_1: { veri: { x: 1 } }
}, {
  islemler: { 1: { id: 1, tutar: 7, olusturma: 100 }, 2: { id: 2, tutar: 3, olusturma: 999 }, 3: { id: 3, tutar: 4, olusturma: 300 } },
  kategoriler: { 1: { id: 1, grup: "EV", ad: "Esya" }, 4: { id: 4, grup: "ev", ad: "kira" } },
  arabam: { a1: { id: "a1", km: 100, not: "silinmis", bakim: [{ id: "b1", tutar: 1 }, { id: "b2", tutar: 2 }] }, a2: { id: "a2" } },
  butce_2026_1: { veri: { x: 5, y: 6 } }, butce_2026_2: { veri: { z: 1 } },
  meta: { hkRole: "owner" }
}, "ekle");
ayni("eldeki islem kazanir", d.islemler[1].tutar, 10);
ayni("eksik islem gelir", d.islemler[3].tutar, 4);
var isl = Object.keys(d.islemler).map(function (k) { assert("anahtar = id", String(d.islemler[k].id) === k, k); return d.islemler[k].tutar; }).sort();
ayni("numarasi cakisan farkli islem kaybolmaz", isl, [10, 3, 4, 99]);
ayni("kategori adla eslesir", Object.keys(d.kategoriler).map(function (k) { return d.kategoriler[k].ad; }), ["Kira", "Esya"]);
ayni("arac birlesir", d.arabam, { a1: { id: "a1", km: 500, bakim: [{ id: "b1", tutar: 5 }, { id: "b2", tutar: 2 }] }, a2: { id: "a2" } });
assert("var olan butce ayi bolunmez", !("butce_2026_1" in d));
ayni("eksik butce ayi gelir", d.butce_2026_2, { veri: { z: 1 } });
assert("rol yuklenmez", !("meta" in d));
var iki = Y.plan({ islemler: d.islemler }, { islemler: { 2: { id: 2, tutar: 3, olusturma: 999 } } }, "ekle");
ayni("iki kez yuklemek kopya uretmez", Object.keys(iki.islemler).length, 4);

/* Yedekteki hale dondur */
ayni("dondurme", Y.plan(
  { islemler: { 9: { id: 9 } }, muhtac: { m: { id: "m" } }, meta: { r: 1 }, vefaPaylasim: { v: 1 }, altin_guncel_fiyat: 6000 },
  { islemler: { 1: { id: 1 } }, altin_guncel_fiyat: 10 }, "dondur"), { islemler: { 1: { id: 1 } }, muhtac: null });

if (!process.exitCode) console.log("yedek tamam");
