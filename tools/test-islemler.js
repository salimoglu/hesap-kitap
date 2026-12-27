/* Islemler ekrani: ay degisince liste, tarih tazeleme, kategori adi cakismasi, bos liste mesajlari. */
var fs = require("fs");
var path = require("path");
var vm = require("vm");
/* Eski surumle karsilastirmak icin: HK_KOK=<klasor> */
var KOK = process.env.HK_KOK || path.join(__dirname, "..");

function assert(ad, cond, detay) {
  if (cond) return;
  console.error("FAIL", ad, detay === undefined ? "" : detay);
  process.exitCode = 1;
}

/* —— Ekranin yerini tutan basit ogeler —— */
function oge(id) {
  var sinif = {}, olay = {}, ic = "";
  var o = {
    id: id, value: "", style: {}, options: [], dataset: {}, scrollTop: 0, scrollHeight: 0, clientHeight: 0,
    classList: {
      add: function (s) { sinif[s] = 1; }, remove: function (s) { delete sinif[s]; }, contains: function (s) { return !!sinif[s]; },
      toggle: function (s, v) { if (v === undefined ? !sinif[s] : v) sinif[s] = 1; else delete sinif[s]; }
    },
    addEventListener: function (ad, f) { (olay[ad] = olay[ad] || []).push(f); },
    tetikle: function (ad, e) { return Promise.all((olay[ad] || []).map(function (f) { return f(e || {}); })); },
    setAttribute: function () {}, getAttribute: function () { return null; }, focus: function () {}, blur: function () {}, select: function () {},
    appendChild: function (c) { if (c.value !== undefined) o.options.push(c); }, remove: function (i) { o.options.splice(i, 1); }, add: function (c) { o.options.push(c); },
    querySelector: function () { return oge(""); }, querySelectorAll: function () { return []; }, closest: function () { return null; }, contains: function () { return false; },
    insertAdjacentHTML: function (yer, h) { ic = h + ic; }
  };
  Object.defineProperty(o, "innerHTML", { get: function () { return ic; }, set: function (v) { ic = v; o.options = []; } });
  Object.defineProperty(o, "textContent", {
    get: function () { return ic; },
    set: function (v) { ic = String(v).replace(/&/g, "&amp;").replace(/</g, "&lt;"); }
  });
  return o;
}

var ogeler = {}, belge = oge("document"), uyarilar = [], sorular = [], onay = false, geriAl = null, simdi = new Date(2026, 11, 26, 23, 50).getTime();
function $(id) { return ogeler[id] || (ogeler[id] = oge(id)); }
belge.getElementById = $;
belge.createElement = function () { return oge(""); };
belge.querySelector = function (s) { return $(s); };
belge.body = oge("body");
belge.hidden = false;
["filter-type", "filter-ay", "filter-grup"].forEach(function (id) { $(id).value = "hepsi"; $(id).options.push({ value: "hepsi" }); });
$("filter-ay").options.push({ value: "aralik" });
["modal-gunluk-ozet", "modal-yillik-ozet", "islem-ara-kutu", "modal-islem"].forEach(function (id) { $(id).classList.add("hidden"); });

function Tarih(a, b, c) { return arguments.length === 0 ? new Date(simdi) : arguments.length === 1 ? new Date(a) : new Date(a, b, c); }
Tarih.now = function () { return simdi; };
Tarih.UTC = Date.UTC;
var islemler = [
  { id: 1, tip: "gider", kategori: "MUTFAK - Manav", tutar: 100, tarih: "2026-11-05", aciklama: "" },
  { id: 2, tip: "gider", kategori: "MUTFAK - Market", tutar: 200, tarih: "2026-12-05", aciklama: "" },
  { id: 3, tip: "gider", kategori: "MUTFAK - Manav", tutar: 300, tarih: "2026-12-06", aciklama: "" }
];
var kategoriler = [
  { id: 11, tip: "gider", grup: "MUTFAK", ad: "Manav" }, { id: 12, tip: "gider", grup: "MUTFAK", ad: "Market" },
  { id: 13, tip: "gider", grup: "EV", ad: "Market" }
];
/* Gercek depo gibi: yazinca onbellegi bosaltir */
function depo(l) {
  return {
    getAll: async function () { return l.map(function (x) { return Object.assign({}, x); }); },
    add: async function (x) { p.hkIslemlerOnbellekTemizle(); var id = 100 + l.length; l.push(Object.assign({}, x, { id: id, olusturma: simdi })); return id; },
    delete: async function (id) { p.hkIslemlerOnbellekTemizle(); l.splice(l.findIndex(function (y) { return y.id === id; }), 1); },
    getById: async function (id) { var x = l.find(function (y) { return y.id === id; }); return x && Object.assign({}, x); },
    geriEkle: async function (x) { p.hkIslemlerOnbellekTemizle(); l.push(Object.assign({}, x)); },
    update: async function (x) { p.hkIslemlerOnbellekTemizle(); var i = l.findIndex(function (y) { return y.id === x.id; }); l[i] = Object.assign({}, l[i], x); }
  };
}
var p = {
  console: console, setTimeout: function (f) { f(); }, clearTimeout: function () {}, requestAnimationFrame: function (f) { f(); },
  document: belge, localStorage: { getItem: function () { return null; }, setItem: function () {} },
  alert: function (m) { uyarilar.push(m); }, confirm: function (m) { sorular.push(m); return onay; }, hkGeriAlGoster: function (m, f) { geriAl = { metin: m, f: f }; }, Option: function (t, v) { this.value = v; }, Date: Tarih
};
p.window = p;
var tekrarTasindi = 0;
p.TekrarModule = { kategoriSayisi: function (id) { return id === 11 ? 1 : 0; }, kategoriTasi: function () { tekrarTasindi++; return function () { tekrarTasindi--; }; } };
p.hkEsc = function (s) { return String(s); };
vm.createContext(p);
vm.runInContext(fs.readFileSync(path.join(KOK, "js/db.js"), "utf8"), p);
vm.runInContext(fs.readFileSync(path.join(KOK, "js/hk-islem-excel.js"), "utf8"), p);
var excel = null;
p.HK_XLSX = { build: async function (s) { return s; }, download: function (s, ad) { excel = { s: s, ad: ad }; } };
p.IslemlerDB = depo(islemler);
p.KategorilerDB = depo(kategoriler);
vm.runInContext(fs.readFileSync(path.join(KOK, "js/modules/islemler.js"), "utf8") + "\nthis.M = IslemlerModule;", p);

function liste() { return $("islem-list").innerHTML; }
function satirSayisi() { return (liste().match(/class="islem-row (gelir|gider)/g) || []).length; }
/* Ozette kategoriye dokunma */
function ozetKategori(tip, kat) { $("islem-kat-ozet-scroll")._iozOnKatIslem(tip, kat); }

(async function () {
  await p.M.init();
  assert("butun islemler", satirSayisi() === 3, satirSayisi());
  assert("ay basligi Turkce", liste().indexOf("Aralık 2026") > 0 && liste().indexOf("Kasım 2026") > 0);

  /* Ay degisince kategori secimi listeden de kalkar */
  ozetKategori("gider", "MUTFAK - Manav");
  assert("kategoriye suzuldu", satirSayisi() === 1, satirSayisi());
  $("ioz-geri").onclick();
  assert("filtre etiketi kalkti", $("filtre-kat-chip").classList.contains("hidden"));
  assert("liste yeni aya gecti", satirSayisi() === 1 && liste().indexOf("Kasım 2026") > 0, satirSayisi());

  /* Bos liste sebebini soyler */
  $("filter-ay").value = "hepsi";
  $("filter-type").value = "gelir";
  await $("filter-type").tetikle("change");
  assert("filtre bos", liste().indexOf("Bu filtrede işlem yok") > 0 && liste().indexOf("Henüz işlem yok") < 0, liste());
  $("filter-type").value = "hepsi";
  await $("filter-type").tetikle("change");
  assert("filtre kalkti", satirSayisi() === 3);

  /* Ozet pencereleri kendi donemini soyler ve kayitla birlikte yenilenir */
  $("ioz-gun-ozet-btn").onclick();
  var gun = $("ioz-gun-ozet-icerik");
  /* Acilis tarihi bugundur; 5 Aralik secilir */
  $("ioz-gun-tarih").value = "2026-12-05";
  await $("ioz-gun-tarih").tetikle("change");
  assert("gunluk mesaj", gun.innerHTML.indexOf("Bu günde gelir yok.") > 0 && gun.innerHTML.indexOf("Bu ayda") < 0, gun.innerHTML);
  islemler[1].tutar = 250;
  await p.M.yukle({ zorla: true });
  assert("acik ozet yenilendi", gun.innerHTML.indexOf("250,00") > 0);
  $("modal-gunluk-ozet").classList.add("hidden");
  $("ioz-yil-ozet-btn").onclick();
  assert("yillik mesaj", $("ioz-yil-ozet-icerik").innerHTML.indexOf("Bu yılda gelir yok.") > 0);
  $("modal-yillik-ozet").classList.add("hidden");

  /* Gece yarisindan sonra tarih bugune gelir; elle secilen kalir */
  var t = $("hg-tarih");
  assert("ilk tarih", t.value === "2026-12-26", t.value);
  simdi += 20 * 60000;
  await belge.tetikle("visibilitychange");
  assert("tarih yeni gune gecti", t.value === "2026-12-27", t.value);
  t.value = "2026-12-20";
  simdi += 864e5;
  await belge.tetikle("visibilitychange");
  assert("elle secilen tarih kaldi", t.value === "2026-12-20", t.value);

  /* Tutar yazimi */
  [["1.500,50", 1500.5], ["1500,5", 1500.5], ["1500.5", 1500.5], ["1.500", 1500], ["12.345.678", 12345678], ["1,5", 1.5], ["1.5", 1.5], ["0.500", 0.5],
    ["1,234.50", 1234.5], [" 250 ₺", 250], ["", 0], ["abc", 0], ["-5", 0], ["1,2,3", 0], [".", 0], [75, 75]].forEach(function (c) {
    assert("tutar " + c[0], p.hkTutarOku(c[0]) === c[1], p.hkTutarOku(c[0]));
  });

  /* Kategori secimi: arama Turkce harfe bakmaz, son kullanilanlar ustte */
  function kategoriListesi(arama) {
    var l = [];
    $("hg-kat-sec-list").appendChild = function (o) { l.push(o); };
    $("hg-kat-sec-ara").value = arama;
    return $("hg-kat-sec-ara").tetikle("input").then(function () { return l; });
  }
  kategoriler.push({ id: 14, tip: "gider", grup: "AİLE", ad: "Çocuk" });
  await p.M.yukle({ zorla: true });
  var kl = await kategoriListesi("cocuk");
  assert("cocuk bulundu", kl.length === 2 && kl[1].innerHTML.indexOf("Çocuk") > 0, kl.length);
  kl = await kategoriListesi("");
  assert("son kullanilanlar", kl[0].textContent === "Son kullanılanlar" && kl.slice(1, 3).every(function (o) { return /MUTFAK<\/small>/.test(o.innerHTML); }), kl[0].textContent);

  /* Hizli giris */
  var once = islemler.length;
  $("hg-tutar").value = "abc";
  await $("hg-btn-gider").tetikle("click");
  assert("anlasilmayan tutar", islemler.length === once && $("hg-hata").textContent.indexOf("1.500,50") > 0);
  await (await kategoriListesi("cocuk"))[1].tetikle("click", { stopPropagation: function () {} });
  $("hg-tutar").value = "1.500,50";
  await $("hg-btn-gelir").tetikle("click");
  assert("ters yon soruldu, vazgecildi", sorular.length === 1 && islemler.length === once && $("hg-tutar").value === "1.500,50");
  onay = true;
  await $("hg-btn-gelir").tetikle("click");
  assert("ters yon onaylandi", islemler.length === once + 1 && islemler[once].tip === "gelir" && islemler[once].tutar === 1500.5);
  await geriAl.f();
  assert("geri alindi", islemler.length === once);
  sorular = [];
  $("hg-tutar").value = "20";
  await Promise.all([$("hg-btn-gider").tetikle("click"), $("hg-btn-gider").tetikle("click")]);
  assert("cift dokunma tek kayit", islemler.length === once + 1 && !sorular.length, islemler.length);
  assert("filtre yokken uyari yok", $("hg-hata").textContent === "");
  await geriAl.f();
  $("filter-type").value = "gelir";
  $("hg-tutar").value = "30";
  await $("hg-btn-gider").tetikle("click");
  assert("filtre disinda kaldi", $("hg-hata").textContent.indexOf("listede görünmüyor") > 0, $("hg-hata").textContent);
  await geriAl.f();
  $("filter-type").value = "hepsi";

  /* Ay secimi: liste ve ozet birlikte gider, devir eklenir */
  simdi = new Date(2026, 11, 26, 12, 0).getTime();
  islemler.push({ id: 50, tip: "gelir", kategori: "MUTFAK - Market", tutar: 1000, tarih: "2026-11-20" }, { id: 51, tip: "gider", kategori: "EV - Market", tutar: 40, tarih: "2026-11-30" });
  await p.M.yukle({ zorla: true });
  assert("butun aylarda devir yok", liste().indexOf("devir") < 0 && $("total-net-ad").textContent === "Net Bakiye");
  $("filter-ay").value = "2026-11";
  await $("filter-ay").tetikle("change");
  assert("ozet listeyle gitti", $("ioz-panel-head").innerHTML.indexOf("Kasım 2026") > 0);
  assert("ilk ayda devir yok", liste().indexOf("devir") < 0 && liste().indexOf("TOPLAM:") > 0);
  $("ioz-ileri").onclick();
  assert("liste ozetle gitti", $("filter-ay").value === "2026-12" && satirSayisi() === 2, $("filter-ay").value);
  /* Kasim: 1000 - 100 - 40 = 860; Aralik: -250 - 300 */
  assert("devir", liste().indexOf("Önceki aydan devir</span><b>860,00") > 0 && liste().indexOf('islem-bakiye-col">610,00') > 0 && liste().indexOf('gt-val">310,00') > 0);
  assert("tek ayda net", $("total-net-ad").textContent === "Net" && $("total-net").textContent === "-550,00", $("total-net").textContent);
  /* Kasimin ilk 26 gunu: 30 Kasim sayilmaz */
  var ozet = $("islem-kat-ozet-scroll").innerHTML;
  assert("gecen aya gore", ozet.indexOf("ilk 26 gün") > 0 && ozet.indexOf("▲ +450,00 (%450)") > 0 && ozet.indexOf("▼ -1.000,00 (%100)") > 0, ozet);
  $("filter-type").value = "gider";
  await $("filter-type").tetikle("change");
  assert("baska filtrede devir yok", liste().indexOf("devir") < 0);
  $("filter-type").value = $("filter-ay").value = "hepsi";
  await $("filter-ay").tetikle("change");
  $("ioz-geri").onclick();
  assert("tum aylar bozulmadi", $("filter-ay").value === "hepsi" && satirSayisi() === 5);

  /* Yillik grafik */
  $("ioz-yil-ozet-btn").onclick();
  var yil = $("ioz-yil-ozet-icerik").innerHTML;
  assert("12 ay", (yil.match(/class="ioz-yil-ay/g) || []).length === 12 && yil.indexOf("<b>Aralık</b>") > 0 && yil.indexOf('eksen">1.000<') > 0, yil.slice(0, 900));
  await $("ioz-yil-ozet-icerik").tetikle("click", { target: { closest: function (s) { return s === ".ioz-yil-git" ? { dataset: { ay: "2026-11" } } : null; } } });
  assert("aya gidildi", $("filter-ay").value === "2026-11" && $("modal-yillik-ozet").classList.contains("hidden") && satirSayisi() === 3);
  $("filter-ay").value = "hepsi";
  await $("filter-ay").tetikle("change");

  /* Birikim harcamadan ayri: Aralikta 550 harcama, 200 konan, 50 cekilen */
  islemler.push({ id: 60, tip: "gider", kategori: "BİRİKİM - Altın", tutar: 200, tarih: "2026-12-10", aciklama: "<not> & 1" }, { id: 61, tip: "gelir", kategori: "BİRİKİM - Altın", tutar: 50, tarih: "2026-12-11" });
  await p.M.yukle({ zorla: true });
  $("filter-ay").value = "2026-12";
  await $("filter-ay").tetikle("change");
  assert("harcama birikimsiz", $("total-gider").textContent === "550,00" && $("total-gelir").textContent === "0,00" && $("total-net").textContent === "-700,00" && $("total-gider-ad").textContent === "Harcama", $("total-gider").textContent);
  assert("birikim satiri", $("ozet-bk").textContent.indexOf("konan 200,00") > 0 && $("ozet-bk").textContent.indexOf("çekilen 50,00") > 0);
  assert("ay satirinda birikim", liste().indexOf("🏦 150,00") > 0 && liste().indexOf('gt-val">160,00') > 0);
  var bas = $("ioz-panel-head").innerHTML, govde = $("islem-kat-ozet-scroll").innerHTML;
  assert("ozet basligi", />Harcama<.*550,00.*>Birikim<.*>150,00.*>Kalan<.*-700,00/.test(bas), bas);
  assert("ozet govdesi", govde.indexOf("Toplam Harcama") > 0 && govde.indexOf("Birikime konan") > 0 && govde.indexOf('data-ioz-grup="BİRİKİM"') < 0);
  assert("konan ve cekilen ayri sayilir", (govde.match(/>1 işlem</g) || []).length === 2, govde);
  /* Excel ekrandaki listeyi verir */
  await $("islem-excel").tetikle("click");
  var sy = excel.s.sheets[0], hucre = function (r, c) { var x = sy.rows[r - 1].cells.find(function (h) { return h.c === c; }); return x && x.v; };
  assert("excel adi", excel.ad === "HesapKitap_Islemler_2026-12.xlsx" && sy.table.ref === "A4:H8", excel.ad + sy.table.ref);
  assert("excel satiri", hucre(5, 0) === 46361 && hucre(5, 6) === 250 && hucre(5, 7) === 610 && hucre(7, 1) === "Birikim" && hucre(8, 5) === 50 && hucre(8, 7) === 160, JSON.stringify(sy.rows[4]));
  assert("excel toplami", hucre(10, 7) === 860 && hucre(11, 5) === 50 && hucre(11, 6) === 750 && hucre(11, 7) === 160 && hucre(12, 6) === 550 && hucre(13, 6) === 150);
  $("filter-ay").value = "hepsi";
  await $("filter-ay").tetikle("change");

  /* Kategori adi */
  async function yenidenAdlandir(kat, grup, ad) {
    uyarilar = [];
    $("kat-liste-wrap").appendChild = function () {};
    var satirlar = [], asil = belge.createElement;
    belge.createElement = function () {
      var o = oge(""), dugme = {};
      o.querySelector = function (s) { return dugme[s] || (dugme[s] = oge(s)); };
      satirlar.push(o);
      return o;
    };
    await $("kat-tab-gider").tetikle("click");
    belge.createElement = asil;
    var satir = satirlar.find(function (o) {
      return kat.ad ? o.className === "kat-satir" && o.innerHTML.indexOf(">" + kat.ad + "<") > 0 : o.className === "kat-grup-baslik" && o.innerHTML.indexOf(kat.grup) === 0;
    });
    if (grup === "SIL") { await satir.querySelector(".sil").tetikle("click"); return; }
    await satir.querySelector(kat.ad ? ".duzenle" : ".kat-grup-duzenle-btn").tetikle("click");
    $("inp-duz-grup").value = grup;
    $("inp-duz-ad").value = ad || "";
    await $("kat-duz-kaydet").tetikle("click");
  }
  await yenidenAdlandir({ ad: "Manav" }, "MUTFAK", "market");
  assert("ayni ad engellendi", uyarilar.length === 1 && kategoriler[0].ad === "Manav" && islemler[0].kategori === "MUTFAK - Manav", JSON.stringify(uyarilar));
  await yenidenAdlandir({ grup: "EV" }, "MUTFAK");
  assert("grupta ayni ad engellendi", uyarilar.length === 1 && kategoriler[2].grup === "EV", JSON.stringify(uyarilar));
  await yenidenAdlandir({ ad: "Manav" }, "MUTFAK", "MANAV");
  assert("yazim duzeltmesi serbest", !uyarilar.length && kategoriler[0].ad === "MANAV", JSON.stringify(uyarilar));
  await yenidenAdlandir({ ad: "MANAV" }, "MUTFAK", "Sebze");
  assert("yeni ad islemlere gecti", !uyarilar.length && islemler[0].kategori === "MUTFAK - Sebze" && islemler[2].kategori === "MUTFAK - Sebze", islemler[0].kategori);
  await yenidenAdlandir({ grup: "EV" }, "KONUT");
  assert("grup adi degisti", !uyarilar.length && kategoriler[2].grup === "KONUT");

  /* Kategori silerken islemler tasinir, geri alinca eski yerine doner */
  var sebze = islemler.filter(function (i) { return i.kategori === "MUTFAK - Sebze"; }).length, toplam = islemler.length;
  await yenidenAdlandir({ ad: "Sebze" }, "SIL");
  assert("silmeden once sayi", sebze === 2 && $("kat-sil-text").textContent.indexOf("2 işlem ve 1 tekrarlayan kayıt var") > 0, $("kat-sil-text").textContent);
  assert("hedefler", $("kat-sil-hedef").innerHTML.indexOf('value="12"') > 0 && $("kat-sil-hedef").innerHTML.indexOf('value="11"') < 0);
  $("kat-sil-hedef").value = "14";
  await Promise.all([$("kat-sil-onayla").tetikle("click"), $("kat-sil-onayla").tetikle("click")]);
  function say(k) { return islemler.filter(function (i) { return i.kategori === k; }).length; }
  assert("tasindi", say("AİLE - Çocuk") === 2 && say("MUTFAK - Sebze") === 0 && islemler.length === toplam && !kategoriler.some(function (k) { return k.id === 11; }) && tekrarTasindi === 1, tekrarTasindi);
  islemler.find(function (i) { return i.id === 1; }).kategori = "MUTFAK - Market";
  await geriAl.f();
  assert("geri alindi, sonradan degisene dokunulmadi", say("MUTFAK - Sebze") === 1 && kategoriler.some(function (k) { return k.id === 11; }) && tekrarTasindi === 0);
  await yenidenAdlandir({ ad: "Sebze" }, "SIL");
  await $("kat-sil-onayla").tetikle("click");
  assert("tasimadan silindi", say("MUTFAK - Sebze") === 1 && islemler.length === toplam);

  /* Birikim kategorisi tasininca yalniz birikimde duran kayitlar da tasinir */
  var birikimTasi = [];
  p.BirikimModule = { kayitSayisi: async function () { return 2; }, kalemAdDegisti: async function (a, b) { birikimTasi.push(a + ">" + b); return async function () { birikimTasi.push("geri"); }; } };
  kategoriler.push({ id: 91, tip: "gider", grup: "BIRIKIM", ad: "Dolar" }, { id: 92, tip: "gider", grup: "BIRIKIM", ad: "Fonlar" });
  await p.M.yukle({ zorla: true });
  await yenidenAdlandir({ ad: "Dolar" }, "SIL");
  assert("birikim kaydi yazildi, yalniz birikim hedefleri", $("kat-sil-text").textContent.indexOf("2 yalnız birikimde duran kayıt var") > 0 && $("kat-sil-hedef").innerHTML.indexOf('value="92"') > 0 && $("kat-sil-hedef").innerHTML.indexOf('value="12"') < 0, $("kat-sil-text").textContent);
  $("kat-sil-hedef").value = "92";
  await $("kat-sil-onayla").tetikle("click");
  await geriAl.f();
  assert("birikim kayitlari tasindi ve geri alindi", birikimTasi.join() === "Dolar>Fonlar,geri", birikimTasi.join());

  /* Bugune kopyala */
  await p.M.yukle({ zorla: true });
  await p.M.duzenle(3);
  $("sel-kategori").value = "MUTFAK - Market";
  $("inp-tutar").value = "1.250,75";
  await Promise.all([$("btn-islem-kopyala").tetikle("click"), $("btn-islem-kopyala").tetikle("click")]);
  var kopya = islemler[islemler.length - 1];
  assert("kopya bugune", islemler.length === toplam + 1 && kopya.tarih === "2026-12-26" && kopya.tutar === 1250.75 && kopya.tip === "gider" && islemler.find(function (i) { return i.id === 3; }).tutar === 300, JSON.stringify(kopya));
  await geriAl.f();
  assert("kopya geri alindi", islemler.length === toplam);

  /* Tarih araligi */
  islemler.length = 0;
  [["2026-10-20", "gelir", 1000], ["2026-11-14", "gider", 100], ["2026-11-15", "gider", 10], ["2026-12-14", "gider", 20], ["2026-12-15", "gider", 40]].forEach(function (x, i) {
    islemler.push({ id: i + 1, tip: x[1], kategori: "MUTFAK - Market", tutar: x[2], tarih: x[0], aciklama: "" });
  });
  async function sec(id, v) { $(id).value = v; await $(id).tetikle("change"); }
  await p.M.yukle({ zorla: true });
  await sec("filter-ay", "2026-11");
  assert("aralik kutusu kapali", $("aralik-kutu").classList.contains("hidden"));
  await sec("filter-ay", "aralik");
  assert("aralik secili ayla acilir", $("aralik-bas").value === "2026-11-01" && $("aralik-bit").value === "2026-11-30" && !$("aralik-kutu").classList.contains("hidden") && satirSayisi() === 2, $("aralik-bit").value);
  await sec("aralik-bas", "2026-11-15");
  await sec("aralik-bit", "2026-12-14");
  assert("uclar dahil", satirSayisi() === 2, satirSayisi());
  assert("devir bir kez, araliktan onceki", liste().split("Önceki günlerden devir</span><b>900,00").length === 2 && liste().indexOf('gt-val">870,00') > 0, liste());
  $("ioz-geri").onclick();
  await p.M.yukle({ zorla: true });
  assert("ozet ayi ve yenileme araligi bozmaz", $("filter-ay").value === "aralik" && satirSayisi() === 2);
  await $("islem-excel").tetikle("click");
  assert("excel araligi", excel.ad === "HesapKitap_Islemler_2026-11-15_2026-12-14.xlsx" && excel.s.title.indexOf("15.11.2026 – 14.12.2026") > 0 && JSON.stringify(excel.s).indexOf("Bakiye önceki günlerden devirle") > 0, excel.ad);
  await sec("aralik-bas", "2026-12-20");
  assert("ters aralik duzelir", satirSayisi() === 2 && liste().indexOf("15.12.2026") > 0, satirSayisi());
  await sec("aralik-bit", "");
  await sec("aralik-bas", "2026-12-14");
  assert("bitissiz", satirSayisi() === 2);
  await $("ay-nav-prev").tetikle("click");
  assert("ok ile aya donus", $("filter-ay").value === "2026-12" && $("aralik-kutu").classList.contains("hidden"));
  await sec("filter-ay", "aralik");
  await $("aralik-kapat").tetikle("click");
  assert("aralik kalkti", $("filter-ay").value === "hepsi" && satirSayisi() === 5 && $("aralik-kutu").classList.contains("hidden"));

  /* Uzun liste: once son aylar, eskiler kaydirdikca; toplam ve bakiye hep tam */
  islemler.length = 0;
  for (var n = 0; n < 1000; n++) {
    var ay = Math.floor(n / 100);
    islemler.push({ id: n + 1, tip: "gelir", kategori: "MUTFAK - Market", tutar: 1, tarih: "2026-" + String(ay + 1).padStart(2, "0") + "-05", aciklama: ay === 0 ? "eski" : "" });
  }
  await p.M.yukle({ zorla: true, altaKaydir: true });
  assert("yalniz son aylar", satirSayisi() === 300 && liste().indexOf("Daha eski 700 işlem") > 0 && liste().indexOf("Ağustos 2026") > 0 && liste().indexOf("Temmuz 2026") < 0, satirSayisi());
  assert("toplam tam", $("total-gelir").textContent === "1.000,00" && liste().indexOf("gt-val'>1.000,00") > 0 && liste().indexOf('islem-bakiye-col">701,00') > 0);
  $("islem-list").scrollTop = 500;
  await $("islem-list").tetikle("scroll");
  assert("yukari yaklasmadan eklenmez", satirSayisi() === 300);
  $("islem-list").scrollTop = 0;
  await $("islem-list").tetikle("scroll");
  assert("eskiler eklendi", satirSayisi() === 600 && liste().indexOf("Daha eski 400 işlem") >= 0, satirSayisi());
  $("islem-list").scrollHeight = 5000; $("islem-list").scrollTop = 1000;
  await p.M.yukle({ zorla: true });
  assert("yenilemede acik kaldi", satirSayisi() === 600, satirSayisi());
  $("islem-ara").value = "eski";
  await $("islem-ara").tetikle("keydown", { key: "Enter" });
  assert("arama cizilmeyenleri de bulur", satirSayisi() === 100 && liste().indexOf("Daha eski") < 0, satirSayisi());

  if (!process.exitCode) console.log("islemler ekrani tamam");
})().catch(function (e) { console.error("FAIL", e); process.exitCode = 1; });
