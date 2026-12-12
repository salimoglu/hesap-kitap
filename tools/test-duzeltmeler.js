/* Saf hesap ve kayit birlestirme kontrolleri. */
var fs = require("fs");
var path = require("path");
var vm = require("vm");

function fail(ad, detay) {
  console.error("FAIL", ad, detay || "");
  process.exitCode = 1;
}

function assert(ad, cond, detay) {
  if (!cond) fail(ad, detay);
}

var context = {
  console: console,
  setTimeout: setTimeout,
  clearTimeout: clearTimeout,
  Date: Date,
  Math: Math,
  Number: Number,
  String: String,
  Object: Object,
  Array: Array,
  parseInt: parseInt,
  parseFloat: parseFloat,
  isFinite: isFinite,
  isNaN: isNaN,
  document: {
    getElementById: function () { return null; },
    querySelector: function () { return null; },
    querySelectorAll: function () { return []; },
    addEventListener: function () {},
    createElement: function () { return { style: {}, classList: { add: function () {}, remove: function () {} } }; }
  },
  localStorage: { getItem: function () { return null; }, setItem: function () {}, removeItem: function () {} },
  window: {}
};
context.window = context;
context.global = context;

function yukle(dosya) {
  vm.runInNewContext(fs.readFileSync(path.join(__dirname, "..", dosya), "utf8"), context, { filename: dosya });
}

yukle("js/modules/yukle.js");
yukle("js/modules/alacaklar.js");

var pay = context.hkTaksitPaylari(100, 3);
assert("taksit 100/3", pay.length === 3 && pay[0] === 33.33 && pay[1] === 33.33 && pay[2] === 33.34, JSON.stringify(pay));
var top = Math.round(pay.reduce(function (s, n) { return s + n; }, 0) * 100);
assert("taksit toplam kurus", top === 10000, String(top));
assert("taksit 10/2", context.hkTaksitPaylari(10, 2).join(",") === "5,5");
assert("taksit sifir adet", context.hkTaksitPaylari(20, 0).length === 1);

var aylikAb = context.hkAbonelikDonusum(50, "aylik");
assert("abonelik aylik", aylikAb.aylik === 50 && aylikAb.yillik === 600, JSON.stringify(aylikAb));
var yillikAb = context.hkAbonelikDonusum(1200, "yillik");
assert("abonelik yillik", yillikAb.yillik === 1200 && Math.abs(yillikAb.aylik - 100) < 1e-9, JSON.stringify(yillikAb));
var abTop = context.hkAbonelikToplam([{ tutar: 50, periyot: "aylik" }, { tutar: 1200, periyot: "yillik" }, null]);
assert("abonelik toplam", abTop.aylik === 150 && abTop.yillik === 1800, JSON.stringify(abTop));
assert("abonelik bos", context.hkAbonelikDonusum("x", "ay").aylik === 0);

var abHtmlTest = (function () {
  var dummy = {
    value: "",
    className: "",
    classList: {
      add: function () {},
      remove: function () {},
      toggle: function () {},
      contains: function (c) { return c === "hidden"; }
    },
    style: {},
    dataset: {},
    addEventListener: function () {},
    removeEventListener: function () {},
    querySelector: function () { return null; },
    querySelectorAll: function () { return []; },
    focus: function () {}
  };
  var container = { innerHTML: "" };
  context.document.getElementById = function (id) {
    return id === "kredi-container" ? container : dummy;
  };
  context.document.querySelectorAll = function () { return []; };
  context.document.addEventListener = function () {};
  context.document.removeEventListener = function () {};
  return context.KrediModule.init().then(function () {
    var html = container.innerHTML;
    assert("abonelik karti var", html.indexOf("Abonelikler") >= 0 && html.indexOf("kr-abonelik-ac") >= 0, html.slice(0, 400));
    assert("abonelik paneli kapali baslar", html.indexOf("kr-abonelik-panel") < 0);
    assert("borc sifir kalir", html.indexOf("BU AY ÖDEME") >= 0 && html.indexOf(">0,00 TL<") >= 0);
  });
})();

var kart = context.hkMetinDizisi({ 1: "Yapi", 0: "Garanti" });
assert("kart nesne sirasi", kart.join("|") === "Garanti|Yapi", kart.join("|"));
assert("kart dizi", context.hkMetinDizisi(["A", "", null, "B"]).join("|") === "A|B");
assert("kart metin", context.hkMetinDizisi("Tek")[0] === "Tek");
assert("kart bos", context.hkMetinDizisi(null).length === 0);

assert("konum el", context.vfKonumFiltreId("el") === "elimde");
assert("konum borc", context.vfKonumFiltreId("borc") === "borc");
assert("konum diger", context.vfKonumFiltreId("hepsi") === "hepsi");
assert("kacis", context.hkEsc('a<"&>') === "a&lt;&quot;&amp;&gt;");

var pesin = context.hkAlacakDuzenleBirlestir(
  { id: "a1", tip: "pesin", odendi: true, odemeler: { 0: true } },
  { tip: "pesin", odendi: false, kisi: "Ali" }
);
assert("pesin odendi korunur", pesin.odendi === true && pesin.id === "a1" && pesin.kisi === "Ali");

var taksit = context.hkAlacakDuzenleBirlestir(
  { id: "t1", tip: "taksit", odemeler: { 0: true, 1: true, 2: true, 5: true } },
  { tip: "taksit", taksitSayisi: 3, odemeler: {} }
);
assert("taksit eski anahtar kirpilir", taksit.odemeler[0] && taksit.odemeler[1] && taksit.odemeler[2] && !taksit.odemeler[5], JSON.stringify(taksit.odemeler));

var metinAnahtar = context.hkAlacakDuzenleBirlestir(
  { id: "t2", odemeler: { "0": true } },
  { tip: "taksit", taksitSayisi: 2, odemeler: {} }
);
assert("taksit metin anahtar", metinAnahtar.odemeler[0] === true && !metinAnahtar.odemeler[1]);

var detay = context.hkAlacakDuzenleBirlestir(
  { id: "t3", tip: "taksit", odemeler: { 0: { tarih: "2026-03-02", not: "elden  " }, 1: true } },
  { tip: "taksit", taksitSayisi: 2, odemeler: {} }
);
assert("taksit tarih not korunur", detay.odemeler[0].tarih === "2026-03-02" && detay.odemeler[0].not === "elden" && detay.odemeler[1] === true, JSON.stringify(detay.odemeler));
assert("bos odeme true kalir", context.hkAlacakOdemeSakla({ tarih: "", not: "  " }) === true);

abHtmlTest.then(function () {
  if (!process.exitCode) console.log("duzeltme testleri tamam");
}).catch(function (err) {
  fail("kredi render", err && (err.stack || err.message || String(err)));
});
