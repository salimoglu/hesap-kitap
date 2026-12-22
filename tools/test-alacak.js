/* Alacak / Borc: toplamlar, odeme isareti, taksit, form, tasima, silme ve geri alma. */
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
function ay(n) {
  var d = new Date();
  d = new Date(d.getFullYear(), d.getMonth() + n, 1);
  return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0");
}
var ESKI = "a" + (Date.now() - 40 * 864e5) + "_";
var ogeler = { "alacaklar-container": oge() }, geriAl = null;
var bulut = {
  alacaklar: {
    p1: { id: ESKI + "1", tip: "peşin", kisi: "Ali <b>", tutar: 1000, tarih: gun(-60) },
    p2: { id: ESKI + "2", tip: "pesin", kisi: "ali <b>", tutar: 50, doviz: "USD", tarih: gun(3) },
    p3: { id: ESKI + "3", tip: "altin", kisi: "Veli", altinTur: "ceyrek", altinAdet: 2, tarih: gun(-60) }
  },
  /* Bulut 0,1 diye giden odemeleri dizi dondurur */
  borclar: { t1: { id: ESKI + "4", tip: "taksit", kisi: "Mobilya", tutar: 1000, taksitSayisi: 3, basTarih: ay(-2), odemeler: [true] } }
};
var p = {
  console: console, setTimeout: function () {}, _fbDb: {},
  document: { getElementById: function (id) {
    if (id === "al-ekran" && !ogeler["alacaklar-container"].innerHTML) return null;
    return ogeler[id] || (ogeler[id] = oge());
  } },
  hkYerelUid: function () { return "u"; },
  hkGeriAlGoster: function (m, f) { geriAl = f; },
  hkGeriAlKapat: function () {},
  hkGeriKoy: function (l, k, s) { l.splice(s, 0, k); },
  fbAltinFiyatOku: async function () { return 5000; },
  fbRtdbOku: async function (y) { return JSON.parse(JSON.stringify(bulut[y] || null)); },
  fbRtdbRef: function (y) { return { set: async function (v) { bulut[y] = JSON.parse(JSON.stringify(v)); } }; }
};
p.window = p;
vm.createContext(p);
["yukle", "yaklasan", "alacaklar"].forEach(function (d) {
  vm.runInContext(fs.readFileSync(path.join(__dirname, "../js/modules/" + d + ".js"), "utf8"), p, { filename: d + ".js" });
});

function tikla(veri) {
  return ogeler["alacaklar-container"].olay.click({ target: { closest: function () { return { dataset: veri }; } } });
}
async function doldur(ac, alanlar, tip, yan) {
  tikla(ac);
  ["kisi", "not", "tutar", "doviz", "adet", "altin", "tarih", "sayi", "ay"].forEach(function (k) { ogeler["al-f-" + k] = oge(); });
  Object.keys(alanlar).forEach(function (k) { ogeler["al-f-" + k].value = alanlar[k]; });
  if (tip) tikla({ is: "tip", deger: tip });
  if (yan) tikla({ is: "yan", deger: yan });
  await tikla({ is: "kaydet" });
}
function html() { return ogeler["al-ekran"].innerHTML; }
function var_(ad, metin) { if (html().indexOf(metin) < 0) fail(ad, metin); }
function liste(y) { return Object.values(bulut[y]); }
function toplam() { return html().split("</section>")[0].match(/<span>[^<]*/g).map(function (x) { return x.slice(6); }); }

(async function () {
  await p.AlacaklarModule.init();
  await new Promise(setImmediate);
  ayni("toplam", toplam(), ["1.000,00 TL", "50,00 $", "3,5 gr altın", "666,67 TL"]);
  var_("altin karsiligi", "≈ 17.500,00 TL");
  if (html().indexOf("<b>Ali <b>") >= 0) fail("ad kacislanmadi");
  var_("ayni kisi birlesir", '2 kayıt · <em class="al-s1">3 gün kaldı');
  var_("gecikme", '<em class="al-s2">1 taksit gecikti');
  var_("dizi odeme okunur", "1/3 taksit ödendi");
  ayni("yaklasan icin", p.AlacaklarModule.acikBorclar().map(function (b) { return [b.kisi, b.plan.map(function (t) { return [t.ay, t.tutar, t.odendi]; })]; }),
    [["Mobilya", [[ay(-2), 333.33, true], [ay(-1), 333.33, false], [ay(0), 333.34, false]]]]);

  /* Tek dokunusla odendi ve geri alma */
  await tikla({ is: "tik", yan: "alacak", id: ESKI + "1" });
  ayni("odendi", toplam()[0], "50,00 $");
  await geriAl();
  ayni("geri alindi", toplam()[0], "1.000,00 TL");

  /* Taksit: isaretle, tarih ve not yaz, geri ac */
  await tikla({ is: "taksit", yan: "borc", id: ESKI + "4", no: "1" });
  ayni("taksit odendi", liste("borclar")[0].odemeler, { 0: true, 1: true });
  await doldur({ is: "taksit", yan: "borc", id: ESKI + "4", no: "1" }, { tarih: gun(0), not: "elden" });
  ayni("taksit notu", liste("borclar")[0].odemeler[1], { tarih: gun(0), not: "elden" });
  tikla({ is: "taksit", yan: "borc", id: ESKI + "4", no: "1" });
  await tikla({ is: "sil" });
  ayni("taksit yeniden acik", liste("borclar")[0].odemeler, { 0: true });
  await geriAl();
  ayni("not geri geldi", liste("borclar")[0].odemeler[1].not, "elden");

  /* Taksitli kayit duzenlenince odemeler korunur */
  await doldur({ is: "kayit", yan: "borc", id: ESKI + "4" }, { kisi: "Mobilya", tutar: "1.200,50", doviz: "TRY", sayi: "4", ay: ay(-2) });
  var t = liste("borclar")[0];
  ayni("taksit duzenlendi", [t.id, t.tutar, t.taksitSayisi, Object.keys(t.odemeler)], [ESKI + "4", 1200.5, 4, ["0", "1"]]);

  /* Yeni kayit: eksikse kaydedilmez; alacaktan borca cevrilebilir */
  await doldur({ is: "kayit", yan: "alacak" }, { kisi: "Can", tutar: "", doviz: "TRY", tarih: gun(0) });
  await doldur({ is: "kayit", yan: "alacak" }, { kisi: "Can", tutar: "100", doviz: "TRY", sayi: "0", ay: ay(0) }, "taksit");
  ayni("eksik form kaydedilmez", liste("alacaklar").length, 3);
  await doldur({ is: "kayit", yan: "alacak" }, { kisi: "Can", adet: "1.75", altin: "gram", tarih: gun(0) }, "altin", "borc");
  ayni("yeni kayit borca", [liste("alacaklar").length, liste("borclar")[1].altinAdet], [3, 1.75]);
  await doldur({ is: "kayit", yan: "alacak", id: ESKI + "1" }, { kisi: "Ali", tutar: "1.000", doviz: "TRY", tarih: gun(0) }, "", "borc");
  ayni("kayit borca tasindi", [liste("alacaklar").length, liste("borclar")[2].id, liste("borclar")[2].tutar], [2, ESKI + "1", 1000]);

  tikla({ is: "kayit", yan: "alacak", id: ESKI + "3" });
  await tikla({ is: "sil" });
  ayni("silindi", liste("alacaklar").length, 1);
  await geriAl();
  ayni("silinen geri geldi", liste("alacaklar").length, 2);

  /* Kismi odeme: kalan duser, fazlasi yazilamaz, tamamlaninca kapanir, geri acilir */
  bulut = { alacaklar: { k1: { id: "k1", tip: "pesin", kisi: "Can", tutar: 1000, tarih: gun(0) }, k2: { id: "k2", tip: "altin", kisi: "Can", altinTur: "ceyrek", altinAdet: 2, tarih: gun(0) } },
    borclar: { k3: { id: "k3", tip: "taksit", kisi: "Banka", tutar: 300, taksitSayisi: 3, basTarih: ay(0) } } };
  await p.AlacaklarModule.init();
  function kay(y, id) { return bulut[y][id]; }
  function k1Ac(ek) { return Object.assign({ is: "kismi", yan: "alacak", id: "k1" }, ek); }
  await doldur(k1Ac(), { tutar: "300,50", tarih: gun(0) });
  ayni("kismi duser", [toplam()[0], kay("alacaklar", "k1").kismi.length], ["699,50 TL", 1]);
  await doldur(k1Ac(), { tutar: "700", tarih: gun(0) });
  ayni("kalandan fazlasi olmaz", kay("alacaklar", "k1").kismi.length, 1);
  await doldur({ is: "kayit", yan: "alacak", id: "k1" }, { kisi: "Can", tutar: "200", doviz: "TRY", tarih: gun(0) });
  ayni("tutar odenenden az olmaz", kay("alacaklar", "k1").tutar, 1000);
  await doldur({ is: "kayit", yan: "alacak", id: "k1" }, { kisi: "Can", tutar: "900", doviz: "TRY", tarih: gun(0) });
  ayni("duzenleyince kismi kalir", [kay("alacaklar", "k1").tutar, toplam()[0]], [900, "599,50 TL"]);
  await doldur(k1Ac({ oid: kay("alacaklar", "k1").kismi[0].id }), { tutar: "400", tarih: gun(-1) });
  ayni("kismi duzenlenir", toplam()[0], "500,00 TL");
  await doldur(k1Ac(), { tutar: "500", tarih: gun(0) });
  ayni("tamamlaninca kapanir", toplam()[0], "3,5 gr altın");
  await p.AlacaklarModule.init();
  await tikla({ is: "tik", yan: "alacak", id: "k1" });
  ayni("geri acilir", toplam()[0], "500,00 TL");
  await geriAl();
  ayni("geri acma geri alinir", toplam()[0], "3,5 gr altın");
  await doldur({ is: "kismi", yan: "alacak", id: "k2" }, { tutar: "1", tarih: gun(0) });
  ayni("altin adetle duser", toplam()[0], "1,75 gr altın");

  await doldur({ is: "kismi", yan: "borc", id: "k3" }, { tutar: "150", tarih: gun(0) });
  function plan() { return p.AlacaklarModule.acikBorclar()[0].plan.map(function (t) { return [t.tutar, t.odendi]; }); }
  ayni("fazlasi sonraki taksite", plan(), [[100, true], [50, false], [100, false]]);
  await geriAl();
  ayni("ikisi birden geri alinir", plan(), [[100, false], [100, false], [100, false]]);
  await doldur({ is: "kismi", yan: "borc", id: "k3" }, { tutar: "40", tarih: gun(0) });
  await doldur({ is: "kayit", yan: "borc", id: "k3" }, { kisi: "Banka", tutar: "300", doviz: "TRY", sayi: "10", ay: ay(0) });
  ayni("taksit sayisi artinca odeme kaybolmaz", plan().slice(0, 3), [[30, true], [20, false], [30, false]]);
  await doldur({ is: "kayit", yan: "borc", id: "k3" }, { kisi: "Banka", tutar: "300", doviz: "TRY", sayi: "3", ay: ay(0) });
  ayni("taksit sayisi azalinca odeme kaybolmaz", plan(), [[60, false], [100, false], [100, false]]);
  await tikla({ is: "taksit", yan: "borc", id: "k3", no: "0" });
  ayni("kalani odendi", toplam().pop(), "200,00 TL");
  bulut.alacaklar.v = { id: "v", tip: "pesin", kisi: "Veli", tutar: 5, tarih: gun(0) };
  bulut.borclar.m = { id: "m", tip: "pesin", kisi: "Mobilya", tutar: 5, tarih: gun(0) };
  await p.AlacaklarModule.init();

  /* Arama yalniz listeyi yeniler */
  ogeler["alacaklar-container"].olay.input({ target: { id: "al-ara", value: "VELİ" } });
  var l = ogeler["al-liste"].innerHTML;
  if (l.indexOf("Veli") < 0 || l.indexOf("Mobilya") >= 0) fail("arama");
  ogeler["alacaklar-container"].olay.input({ target: { id: "al-ara", value: "" } });

  /* Bulut okunamazsa eldeki kayitlar bosaltilmaz */
  p.fbRtdbOku = async function () { throw new Error("ag"); };
  p.console = { error: function () {} };
  await p.AlacaklarModule.init();
  var_("ag hatasinda kayit kalir", "Mobilya");
  if (!process.exitCode) console.log("alacak borc tamam");
})().catch(function (e) { fail("hata", e.stack); });
