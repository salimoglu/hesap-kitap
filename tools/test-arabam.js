/* Arabam: takip durumu, gider formu, km/bakim iliskisi, silme ve geri alma. */
var fs = require("fs");
var path = require("path");
var vm = require("vm");
function fail(ad, d) { console.error("FAIL", ad, d === undefined ? "" : JSON.stringify(d)); process.exitCode = 1; }
function ayni(ad, a, b) { if (JSON.stringify(a) !== JSON.stringify(b)) fail(ad, a); }

function oge() {
  return { innerHTML: "", value: "", textContent: "", style: {}, dataset: {}, olay: {}, classList: { add: function () {}, remove: function () {}, toggle: function () {} },
    addEventListener: function (t, f) { this.olay[t] = f; }, querySelectorAll: function () { return []; }, focus: function () {} };
}
function gun(n) {
  var d = new Date();
  d.setDate(d.getDate() + n);
  return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
}
var ogeler = { "arabam-container": oge() }, geriAl = null;
var bulut = { arabam: {
  a1: { id: "a1", plaka: "34 <b>A", marka: "Test", bakimPeriyodKm: 10000, bakimPeriyodAy: 12,
    belgeGecmisi: [
      { id: "ar1", tip: "km", km: 50000, tarih: gun(-9), olusturma: gun(-9) },
      { id: "ar2", tip: "bakim", km: 45000, tarih: gun(-100), olusturma: gun(-100) },
      { id: "ar3", tip: "muayene", bitis: gun(12), olusturma: gun(-50) },
      { id: "ar4", tip: "sigorta", bitis: gun(-3), olusturma: gun(-50) }
    ],
    giderler: [{ id: "g1", tarih: gun(0), tutar: 100, kalem: "yakit" }, { id: "g2", tarih: "2020-05-01", tutar: 40, kalem: "mtv" }] }
} };
var p = {
  console: console, setTimeout: function () {}, confirm: function () { return true; }, _fbDb: {},
  document: { getElementById: function (id) {
    if (id === "ar-ekran" && !ogeler["arabam-container"].innerHTML) return null;
    return ogeler[id] || (ogeler[id] = oge());
  } },
  hkYerelUid: function () { return "u"; },
  hkEsc: function (v) { return String(v == null ? "" : v).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/"/g, "&quot;"); },
  hkGeriAlGoster: function (m, f) { geriAl = f; },
  hkGeriKoy: function (l, k, s) { l.splice(s, 0, k); },
  fbRtdbOku: async function (y) { return JSON.parse(JSON.stringify(bulut[y] || null)); },
  fbRtdbRef: function (y) { return { set: async function (v) { bulut[y] = JSON.parse(JSON.stringify(v)); } }; }
};
p.window = p;
vm.createContext(p);
vm.runInContext(fs.readFileSync(path.join(__dirname, "..", "js/modules/arabam.js"), "utf8"), p, { filename: "arabam.js" });

function tikla(veri) {
  var b = { dataset: veri, textContent: veri.metin || "" };
  return ogeler["arabam-container"].olay.click({ target: { closest: function () { return b; } } });
}
async function doldur(ac, alanlar) {
  tikla(ac);
  ["tarih", "km", "tutar", "not", "kalem", "arac"].forEach(function (k) { ogeler["ar-f-" + k] = oge(); });
  Object.keys(alanlar).forEach(function (k) { p.document.getElementById("ar-f-" + k).value = alanlar[k]; });
  await tikla({ is: "kaydet" });
}
function satir(tip) {
  var h = ogeler["ar-ekran"].innerHTML.split('data-tip="' + tip + '"')[1].split("</button>")[0];
  return h.match(/ar-kalan ar-s(-?\d)[^>]*>([^<]*)</).slice(1, 3).join("|");
}
function a1() { return bulut.arabam.a1; }

(async function () {
  await p.ArabamModule.init();
  var ekran = ogeler["ar-ekran"];
  ayni("km", satir("km"), "-1|50.000 km");
  ayni("bakim km ile", satir("bakim"), "0|5.000 km kaldı");
  ayni("muayene yaklasti", satir("muayene"), "1|12 gün kaldı");
  ayni("sigorta gecti", satir("sigorta"), "2|3 gün geçti");
  ayni("kasko bos", satir("kasko"), "-1|+ Gir");
  if (ekran.innerHTML.indexOf("<b>A") >= 0) fail("plaka kacislanmadi");
  if (ekran.innerHTML.indexOf("Toplam 140,00 TL") < 0) fail("toplam");

  /* Bakimda girilen yuksek km guncel km olur ve yeniden acilista da kalir */
  await doldur({ is: "takip", arac: "a1", tip: "bakim" }, { tarih: gun(0), km: "61.000", tutar: "2.500,50" });
  await p.ArabamModule.init();
  ayni("bakim km'yi ilerletir", satir("km"), "-1|61.000 km");
  ayni("bakim sonrasi", satir("bakim"), "0|10.000 km kaldı");
  var son = a1().giderler[2];
  ayni("odeme gidere yazilir", [son.kalem, son.tutar, son.tarih], ["bakim", 2500.5, gun(0)]);

  /* Dusuk km ile duzeltme sonradan girilen km kaydiyla yapilir */
  await doldur({ is: "takip", arac: "a1", tip: "km" }, { km: "62000" });
  ayni("km kaydi", a1().guncelKm, 62000);

  await doldur({ is: "takip", arac: "a1", tip: "sigorta" }, { tarih: gun(365) });
  ayni("sigorta yenilendi", satir("sigorta"), "0|365 gün kaldı");
  ayni("tutarsiz yenileme gider yazmaz", a1().giderler.length, 3);

  /* Gider: eksik form kaydedilmez, duzenleme ayni kaydi degistirir */
  await doldur({ is: "gider" }, { tutar: "", tarih: gun(0), kalem: "yakit" });
  ayni("tutarsiz gider kaydedilmez", a1().giderler.length, 3);
  await doldur({ is: "gider", arac: "a1", id: "g1" }, { tutar: "1.500", tarih: gun(0), kalem: "lastik", not: "kis" });
  var g1 = a1().giderler.filter(function (g) { return g.id === "g1"; });
  ayni("gider duzenlendi", g1, [{ id: "g1", tarih: gun(0), tutar: 1500, kalem: "lastik", aciklama: "kis" }]);

  tikla({ is: "gider", arac: "a1", id: "g1" });
  await tikla({ is: "sil" });
  ayni("gider silindi", a1().giderler.length, 2);
  await geriAl();
  ayni("gider geri geldi", a1().giderler.length, 3);

  /* Takip gecmisinden silinen kayit onceki degere doner */
  var yeni = a1().belgeGecmisi.filter(function (r) { return r.tip === "sigorta" && r.id !== "ar4"; })[0];
  tikla({ is: "takip", arac: "a1", tip: "sigorta" });
  await tikla({ is: "gecmis-sil", id: yeni.id });
  ayni("onceki sigorta", satir("sigorta"), "2|3 gün geçti");
  await geriAl();
  ayni("sigorta geri geldi", satir("sigorta"), "0|365 gün kaldı");

  /* Bulut okunamazsa eldeki kayitlar bosaltilmaz */
  p.fbRtdbOku = async function () { throw new Error("ag"); };
  p.console = { error: function () {} };
  await p.ArabamModule.init();
  ayni("ag hatasinda kayit kalir", satir("km"), "-1|62.000 km");

  tikla({ is: "arac", arac: "a1" });
  await tikla({ is: "sil" });
  ayni("arac silindi", bulut.arabam, {});
  await geriAl();
  ayni("arac geri geldi", Object.keys(bulut.arabam), ["a1"]);
  if (!process.exitCode) console.log("arabam tamam");
})().catch(function (e) { fail("hata", e.stack); });
