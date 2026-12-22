/* Islemlerin butce satirlarina dagitilmasi. */
var fs = require("fs");
var path = require("path");
var vm = require("vm");
function ayni(ad, a, b) {
  if (JSON.stringify(a) === JSON.stringify(b)) return;
  console.error("FAIL", ad, JSON.stringify(a), "beklenen", JSON.stringify(b));
  process.exitCode = 1;
}
var p = { console: console, localStorage: { getItem: function () { return "-"; }, setItem: function () {} } };
p.window = p;
vm.createContext(p);
["js/db.js", "js/hk-butce.js"].forEach(function (f) { vm.runInContext(fs.readFileSync(path.join(__dirname, "..", f), "utf8"), p); });
var B = p.HK_BUTCE;

/* Hazir satirlar uygulamadan okunur; id degisirse test de gorsun */
var kaynak = fs.readFileSync(path.join(__dirname, "../js/modules/yukle.js"), "utf8").replace(/\r/g, "");
var yapi = vm.runInNewContext(kaynak.match(/var YAPI=(\[[\s\S]*?\n\]);/)[1], {});
var satirlar = [];
yapi.forEach(function (b) { b.s.forEach(function (s) { if (!s.h) satirlar.push({ id: s.id, label: s.l, bolum: b.b, ozel: false }); }); });

[["MUTFAK", "Market", "mutfak"], ["İAŞE", "Manav", "mutfak"], ["EV", "Kira", "kira"], ["EV", "Temizlik", "diger"], ["FATURALAR", "Su", "faturalar"],
  ["ABONELIKLER", "Netflix", "abonelikler"], ["SAGLIK", "Saglik", "saglik"], ["ARAC", "Yakit", "mazot"], ["ARAC", "Sigorta", "arac_sig"],
  ["ARAC", "Bakim-Muayene", "arac_bakim"], ["ARAÇ", "Muayene", "arac_muay"], ["ARAC", "Vergi-MTV", "arac_mtv"], ["ARAC", "Ceza-Otopark", "diger"],
  ["GENEL GIDERLER", "Disardan Yemek", "eglence"], ["GENEL GIDERLER", "Giyim", "giyim"], ["AILE", "Cocuk", "cocuk"], ["KREDI KARTI", "Kredi Karti", "kk_ev"],
  ["BIRIKIM", "Bes", "bes"], ["BİRİKİM", "Altın", "altin"], ["BIRIKIM", "Fon", "fon"], ["BIRIKIM", "Nakit", "nakit"], ["BIRIKIM", "Diger Birikim", "diger_birikim"],
  ["GEZI", "Konaklama", "diger"]
].forEach(function (x) { ayni(x[0] + " - " + x[1], B.tahmin(x[0], x[1], "gider", satirlar), x[2]); });
[["Maas", "maas"], ["Ek Gelir", "ek_gelir"], ["Satis-Faiz", "diger_gelir"]].forEach(function (x) {
  ayni("gelir " + x[0], B.tahmin("GELIRLER", x[0], "gelir", satirlar), x[1]);
});
ayni("ozel satir once gelir", B.tahmin("EV", "Temizlik", "gider", satirlar.concat({ id: "o1", label: "TEMİZLİK", bolum: "istege", ozel: true })), "o1");
ayni("gizli satir digere duser", B.tahmin("MUTFAK", "Market", "gider", satirlar.filter(function (s) { return s.id !== "mutfak"; })), "diger");
ayni("diger de yoksa disarida", B.tahmin("GEZI", "Gezi", "gider", []), "");

var kat = [{ id: 1, grup: "MUTFAK", ad: "Market", tip: "gider" }, { id: 2, grup: "EV", ad: "Kira", tip: "gider" }, { id: 3, grup: "GELIRLER", ad: "Maas", tip: "gelir" }];
var isl = [
  { tip: "gider", kategori: "MUTFAK - Market", tutar: 0.1, tarih: "2026-12-01" }, { tip: "gider", kategori: "Mutfak -  market", tutar: "0.2", tarih: "2026-12-31" },
  { tip: "gider", kategori: "EV - Kira", tutar: 50, tarih: "2026-12-05" }, { tip: "gider", kategori: "EV - Kira", tutar: 99, tarih: "2026-11-05" },
  { tip: "gelir", kategori: "GELIRLER - Maas", tutar: 100, tarih: "2026-12-01" }, { tip: "gider", kategori: "SILINMIS - Sey", tutar: 7, tarih: "2026-12-01" }
];
var s = B.dagit(isl, kat, {}, satirlar, "2026-12");
ayni("dagilim", s.satir, { mutfak: 0.3, kira: 50, maas: 100, diger: 7 });
ayni("toplam", [s.gelir, s.gider, s.disi], [100, 57.3, 0]);
s = B.dagit(isl, kat, { 1: { id: 1, satir: "eglence" }, 2: { id: 2, satir: "-" }, 3: { id: 3, satir: "kira" } }, satirlar, "2026-12");
ayni("secim gecerli, gider satirina gelir yazilmaz", s.satir, { eglence: 0.3, maas: 100, diger: 7 });
ayni("sayilmayan disarida", s.disi, 50);
s = B.dagit(isl, kat, { 1: { id: 1, satir: "silinmis_satir" } }, satirlar, "2026-12");
ayni("silinen satira secim tahmine doner", s.satir.mutfak, 0.3);

if (!process.exitCode) console.log("butce dagilimi tamam");
