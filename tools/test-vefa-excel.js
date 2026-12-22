/* Vefa yatırım ve birikim Excel raporu. */
var fs = require("fs");
var path = require("path");
var vm = require("vm");
var zlib = require("zlib");

function fail(ad, detay) {
  console.error("FAIL", ad, detay || "");
  process.exitCode = 1;
}

function zipEntries(u8) {
  var buf = Buffer.from(u8);
  var i = 0;
  var out = {};
  while (i + 30 < buf.length) {
    if (buf.readUInt32LE(i) !== 0x04034b50) break;
    var method = buf.readUInt16LE(i + 8);
    var comp = buf.readUInt32LE(i + 18);
    var nameLen = buf.readUInt16LE(i + 26);
    var extra = buf.readUInt16LE(i + 28);
    var name = buf.slice(i + 30, i + 30 + nameLen).toString("utf8");
    var start = i + 30 + nameLen + extra;
    var data = buf.slice(start, start + comp);
    var payload = method === 8 ? zlib.inflateRawSync(data) : data;
    out[name] = payload.toString("utf8");
    i = start + comp;
  }
  return out;
}

function paylasilan(xml) {
  var list = [];
  var re = /<si><t(?: xml:space="preserve")?>([\s\S]*?)<\/t><\/si>/g;
  var m;
  function coz(s) {
    return s.replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"');
  }
  while ((m = re.exec(xml))) list.push(coz(m[1]));
  return list;
}

function satirlar(sheetXml, sst) {
  var rows = [];
  var rowRe = /<row r="(\d+)"[^>]*>([\s\S]*?)<\/row>/g;
  var m;
  while ((m = rowRe.exec(sheetXml))) {
    var cells = [];
    var cRe = /<c r="([A-Z]+)(\d+)"([^>]*)>(?:<v>([\s\S]*?)<\/v>)?<\/c>/g;
    var c;
    while ((c = cRe.exec(m[2]))) {
      var text = c[4];
      if (/t="s"/.test(c[3])) text = sst[parseInt(c[4], 10)];
      cells.push(text);
    }
    rows.push(cells);
  }
  return rows;
}

function sayiVar(rows, n) {
  var s = String(n);
  return rows.some(function (r) { return r.indexOf(s) >= 0; });
}

var context = {
  console: console,
  process: process,
  require: require,
  Buffer: Buffer,
  setTimeout: setTimeout,
  clearTimeout: clearTimeout,
  TextEncoder: TextEncoder,
  Uint8Array: Uint8Array,
  Uint32Array: Uint32Array
};
var vefaEl = { id: "vefa-container", innerHTML: "" };
context.document = {
  getElementById: function (id) { return id === "vefa-container" ? vefaEl : null; },
  querySelectorAll: function () { return []; },
  querySelector: function () { return null; },
  addEventListener: function () {},
  readyState: "complete",
  body: { appendChild: function () {}, removeChild: function () {} }
};
context.window = context;
vm.createContext(context);
vm.runInContext(fs.readFileSync(path.join(__dirname, "../js/hk-xlsx.js"), "utf8"), context);
vm.runInContext(fs.readFileSync(path.join(__dirname, "../js/modules/yukle.js"), "utf8"), context);

function yaklasik(ad, gercek, beklenen) {
  if (typeof gercek !== "number" || Math.abs(gercek - beklenen) > 0.001) fail(ad, gercek);
}
var ortUyeler = [
  { id: "u1", ad: "Ayşe Yılmaz", rol: "Üye" },
  { id: "u2", ad: "Ada İLKİN", rol: "Üye" },
  { id: "u3", ad: "Yeni Üye", rol: "Üye" }
];
var ortAylar = [
  { key: "2026-01", toplamOdeme: 9000, odemeler: { u1: true, u2: true }, yatirimlar: [] },
  { key: "2026-02", toplamOdeme: 3000, odemeler: { u1: true, u2: false, u3: false }, yatirimlar: [] }
];
var ort = context.VefaModule.uyeOrtalamalari(ortUyeler, ortAylar);
/* Ocak 9000 / 2 seçilen = 4500. Şubat 3000 / 1 seçilen = 3000. Ortalama ay sayısına bölünür. */
yaklasik("sürekli ödeyen ortalama", ort[0], 3750);
yaklasik("eksik ay ortalama", ort[1], 2250);
if (ort[2] != null) fail("ödemeyen üye ortalaması", ort[2]);
var ortSonuc = context.VefaModule.uyeOrtalamalari(
  [{ id: "u1" }, { id: "u2" }, { id: "u3" }, { id: "u4" }, { id: "u5" }],
  [{ toplamOdeme: 11540, odemeler: { u1: true, u2: true, u3: true, u4: true } }]
);
yaklasik("secilmeyen yeni uye payi dusurmez", ortSonuc[0], 2885);
yaklasik("secilen esit pay", ortSonuc[3], 2885);
if (ortSonuc[4] != null) fail("secilmeyen uye ortalamasi", ortSonuc[4]);
var tam = context.VefaModule.uyeOrtalamalari(
  [{ id: "a", ad: "A", rol: "Üye" }, { id: "b", ad: "B", rol: "Üye" }],
  [
    { toplamOdeme: 10000, odemeler: { a: true, b: true } },
    { toplamOdeme: 4000, odemeler: { a: true, b: true } }
  ]
);
yaklasik("her ay ödeyen", tam[0], 3500);
yaklasik("her ay ödeyen eşiti", tam[1], 3500);

context.window._hkVefaSahipUid = "sahip";
var ortalamaHtml = context.VefaModule.onizleme({
  uyeler: ortUyeler,
  aylar: ortAylar,
  gramFiyat: 0
});
var ortalamaSatir = (ortalamaHtml.match(/<tr class="vf2-ort-row">([\s\S]*?)<\/tr>/) || [])[1] || "";
var ortalamaHucre = [];
ortalamaSatir.replace(/<td>([\s\S]*?)<\/td>/g, function (_, ic) { ortalamaHucre.push(ic); return _; });
if (ortalamaHucre[0] !== "Ortalama") fail("ortalama satırı yok", ortalamaHucre[0]);
if (ortalamaHucre[1] === "—" || ortalamaHucre[1] === ortalamaHucre[3]) fail("ödeyen ortalama", ortalamaHucre.join("|"));
if (ortalamaHucre[3] !== "—") fail("yeni üye ortalaması tutar göstermemeli", ortalamaHucre.join("|"));
if (ortalamaHucre[2] === ortalamaHucre[1]) fail("eksik ay tam ayla aynı", ortalamaHucre.join("|"));

var payHtml = context.VefaModule.onizleme({
  uyeler: [
    { id: "u1", ad: "Deniz ÖRNEK", rol: "Başkan" },
    { id: "u2", ad: "Ada İLKİN", rol: "Üye" },
    { id: "u3", ad: "Çınar GÜÇLÜ", rol: "Üye" },
    { id: "u4", ad: "Ege ÖRNEK", rol: "Üye" },
    { id: "u5", ad: "Selin BAŞAK", rol: "Üye" }
  ],
  aylar: [
    { key: "2025-08", toplamOdeme: 11540, odemeler: { u1: true, u2: true, u3: true, u4: true }, yatirimlar: [] }
  ],
  gramFiyat: 0
});
var tabloHtml = payHtml.split("vf2-cards")[0] || "";
var payHucre = [];
tabloHtml.replace(/vf2-ode-btn[^>]*>([^<]*)</g, function (_, ic) { payHucre.push(ic); return _; });
if (payHucre.length !== 5) fail("uye hucre sayisi", payHucre.join("|"));
[0, 1, 2, 3].forEach(function (i) {
  if (payHucre[i] !== "2.885,00") fail("secilen dorte bolunmeli", payHucre.join("|"));
});
if (payHucre[4] !== "—") fail("secilmeyen yeni uye pay almamali", payHucre.join("|"));
if (tabloHtml.indexOf("2.308,00") >= 0) fail("tum uye sayisina bolunmus");
if (payHtml.indexOf("vf2-tel-ozet") < 0) fail("telefon ozeti yok");
if (payHtml.indexOf("vf2-masa") < 0) fail("masaustu ozeti yok");
if (payHtml.indexOf("vf2-ay-paylar") < 0) fail("telefon ay listesi yok");
if (payHtml.indexOf('id="vf2-yatirim-btn"') >= 0) fail("salt okurda yatirim butonu");
var saltKart = ((payHtml.split("vf2-cards")[1] || "").split("vf2-durum-panel")[0]);
if (saltKart.indexOf("<button") >= 0) fail("salt okur kartinda buton var");
if (saltKart.indexOf("4/5 kişi") < 0) fail("ay satirinda odeyen sayisi yok");
if (saltKart.indexOf("Deniz") < 0 || saltKart.indexOf("Selin") < 0) fail("telefon adlari yok");

var ciftAylar = [
  { id: "k1", key: "2026-11", toplamOdeme: 8000, odemeler: { u1: true, u2: false }, yatirimlar: [{ id: "a", tip: "ceyrek", adet: 1 }] },
  { id: "k2", key: "2026-11", toplamOdeme: 3000, odemeler: { u1: false, u2: true }, yatirimlar: [{ id: "b", tip: "gram", adet: 2 }] }
];
var ciftHtml = context.VefaModule.onizleme({
  uyeler: [
    { id: "u1", ad: "Deniz ÖRNEK", rol: "Başkan" },
    { id: "u2", ad: "Ada İLKİN", rol: "Üye" }
  ],
  aylar: ciftAylar,
  gramFiyat: 0
});
if (ciftHtml.indexOf('data-pfiltre="borc"') < 0) fail("altin suzgeci yok");
if (ciftHtml.indexOf('<button type="button" class="alt-durum-btn') >= 0) fail("salt okurda durum butonu");
var ciftTablo = ciftHtml.split("vf2-cards")[0] || "";
var siraHtml = context.VefaModule.onizleme({
  uyeler: [{ id: "u1", ad: "Deniz ÖRNEK", rol: "Başkan" }],
  aylar: [
    { id: "eski", key: "2025-06", toplamOdeme: 1000, odemeler: { u1: true }, yatirimlar: [] },
    { id: "yeni", key: "2025-07", toplamOdeme: 2000, odemeler: { u1: true }, yatirimlar: [] }
  ],
  gramFiyat: 0
});
var siraTablo = siraHtml.split("vf2-cards")[0] || "";
var siraAylar = [];
siraTablo.replace(/vf2-td-ay[^>]*>([^<]+)/g, function (_, ic) { siraAylar.push(ic); return _; });
if (siraAylar[0] !== "Temmuz 2025") fail("yeni odeme ustte", siraAylar.join("|"));
if (siraAylar[siraAylar.length - 1] !== "Haziran 2025") fail("ilk odeme altta", siraAylar.join("|"));
var ayniAyHtml = context.VefaModule.onizleme({
  uyeler: [{ id: "u1", ad: "Deniz ÖRNEK", rol: "Başkan" }],
  aylar: [
    { id: "ilk", key: "2026-11", toplamOdeme: 1000, odemeler: { u1: true }, yatirimlar: [] },
    { id: "son", key: "2026-11", toplamOdeme: 3000, odemeler: { u1: true }, yatirimlar: [] }
  ],
  gramFiyat: 0
});
var ayniUst = ((ayniAyHtml.split("vf2-cards")[0] || "").match(/vf2-td-top[^>]*>([^<]+)/) || [])[1];
if (ayniUst !== "3.000,00") fail("ayni ayda son eklenen ustte", ayniUst);
var kasimSay = (ciftTablo.match(/Kasım 2026/g) || []).length;
if (kasimSay !== 2) fail("ayni ay iki satir", kasimSay);
if (ciftTablo.indexOf("8.000,00") < 0 || ciftTablo.indexOf("3.000,00") < 0) fail("iki tutar yok");
var totSatir = (ciftTablo.match(/<tr class="vf2-tot-row">([\s\S]*?)<\/tr>/) || [])[1] || "";
if (totSatir.indexOf("8.000,00") < 0 || totSatir.indexOf("3.000,00") < 0) fail("uye toplamlari", totSatir);
var eskiAylar = [
  { key: "2026-11", toplamOdeme: 1000, odemeler: { u1: true }, yatirimlar: [] },
  { key: "2026-11", toplamOdeme: 500, odemeler: { u1: true }, yatirimlar: [] }
];
context.VefaModule.onizleme({
  uyeler: [{ id: "u1", ad: "Deniz ÖRNEK", rol: "Başkan" }],
  aylar: eskiAylar,
  gramFiyat: 0
});
if (eskiAylar[0].id !== "ay_2026-11") fail("eski kayit kimligi", eskiAylar[0].id);
if (eskiAylar[1].id !== "ay_2026-11_2") fail("ikinci eski kayit kimligi", eskiAylar[1].id);
var liste = [
  { id: "k1", key: "2026-11", toplamOdeme: 8000, odemeler: { u1: true }, yatirimlar: [{ id: "a", tip: "ceyrek", adet: 1 }] }
];
var yeniKayit = context.VefaModule.ayKaydet(liste, {
  key: "2026-11",
  toplamOdeme: 3000,
  odemeler: { u2: true },
  yatirimlar: [{ id: "b", tip: "gram", adet: 2 }]
});
if (liste.length !== 2) fail("ikinci kayit eklenmedi", liste.length);
if (liste[0].toplamOdeme !== 8000 || liste[0].yatirimlar[0].id !== "a") fail("eski kasim degisti");
if (!yeniKayit.id || yeniKayit.id === "k1") fail("yeni kimlik yok", yeniKayit && yeniKayit.id);
if (liste[1].key !== "2026-11" || liste[1].toplamOdeme !== 3000) fail("yeni kasim yok");
context.VefaModule.ayKaydet(liste, {
  id: liste[1].id,
  key: "2026-12",
  toplamOdeme: 3500,
  odemeler: { u2: true },
  yatirimlar: liste[1].yatirimlar
});
if (liste.length !== 2) fail("duzenleme yeni kayit acti", liste.length);
if (liste[0].key !== "2026-11" || liste[0].toplamOdeme !== 8000) fail("duzenleme diger kaydi bozdu");
if (liste[1].key !== "2026-12" || liste[1].toplamOdeme !== 3500) fail("duzenlenen kayit guncellenmedi");

var ornek = {
  gramFiyat: 3000,
  uyeler: [
    { id: "u1", ad: "Deniz ÖRNEK", rol: "Başkan" },
    { id: "u2", ad: "Ada İLKİN", rol: "Üye" }
  ],
  aylar: [
    {
      key: "2026-01",
      toplamOdeme: 10000,
      odemeler: { u1: true, u2: true },
      yatirimlar: [
        { id: "y1", tip: "ceyrek", adet: 2 },
        { id: "y2", tip: "tam", adet: 1 },
        { id: "y3", tip: "nakit", nakitTL: 1500, aciklama: "Acil" }
      ]
    },
    {
      key: "2026-02",
      toplamOdeme: 4000,
      odemeler: { u1: true, u2: false },
      yatirimlar: [{ id: "y4", tip: "gram", adet: 1 }]
    }
  ],
  altinDurum: {
    "y1~1": { durum: "borc", uyeId: "u2" },
    "y2~1": { durum: "borc", dis: true, disAd: "Ali Veli" }
  }
};
var simdi = new Date(2026, 9, 20, 16, 49, 0);

function paket(pack) {
  if (!pack || !pack.bytes) {
    fail("paket bos");
    return null;
  }
  return zipEntries(pack.bytes);
}

/* Foto: her konu ayrı görüntü, uzun tablo başlığını yineleyerek bölünür, satır kaybolmaz. */
function fotoTesti() {
  var olcu = { font: "", measureText: function (s) { return { width: s.length * parseFloat(/([\d.]+)px/.exec(this.font)[1]) * 0.55 }; } };
  function plan(veri) { return context.HK_FOTO.planla(context.VefaModule.fotoRapor(veri, simdi), olcu); }
  function adlar(p) { return p.map(function (s) { return s.dosya; }).join(","); }
  var kisa = adlar(plan(ornek));
  if (kisa !== "1-Ozet,2-Uyeler,3-Aylar,4-Yatirimlar,5-Altin-Nerede") fail("foto konulari", kisa);
  var metin = JSON.stringify(context.VefaModule.fotoRapor(ornek, simdi));
  ["36.000,00 ₺", "22.000,00 ₺ kâr", "%157,1", "Ali Veli", "Ada İLKİN", "Acil", "8,75 gr"].forEach(function (s) {
    if (metin.indexOf(s) < 0) fail("foto metni yok", s);
  });
  if (adlar(plan({ uyeler: [], aylar: [] })) !== "1-Ozet") fail("bos foto");
  var fiyatsiz = JSON.stringify(context.VefaModule.fotoRapor(Object.assign({}, ornek, { gramFiyat: 0 }), simdi));
  if (fiyatsiz.indexOf("GÜNCEL DEĞER") >= 0 || fiyatsiz.indexOf(" zarar\"") >= 0) fail("fiyatsiz fotoda deger var");
  var uzun = { uyeler: ornek.uyeler, altinDurum: {}, gramFiyat: 3000, aylar: [] };
  for (var i = 0; i < 60; i++) {
    uzun.aylar.push({ id: "k" + i, key: (2020 + Math.floor(i / 12)) + "-" + String(i % 12 + 1).padStart(2, "0"), toplamOdeme: 1000, odemeler: { u1: true }, yatirimlar: [] });
  }
  var aylar = plan(uzun).filter(function (s) { return s.konu.dosya === "Aylar"; });
  var satir = 0;
  aylar.forEach(function (s, i) {
    var n = s.ogeler.filter(function (o) { return o.p.tabloSatiri; }).length;
    satir += n;
    if (s.boy > 1800) fail("foto cok uzun", s.boy);
    if (n < 5) fail("foto dengesiz", n);
    if (s.ogeler[0].p.tabloSatiri || s.ogeler[0].devam !== i > 0) fail("bolunen tablo basligi", i);
  });
  if (aylar.length < 2 || satir !== 61) fail("foto satir sayisi", aylar.length + "/" + satir);
}

context.VefaModule.excelOlustur(ornek, simdi).then(function (pack) {
  var dosyalar = paket(pack);
  if (!dosyalar) return;
  if (pack.dosya !== "HesapKitap_Vefa_2026-10-20.xlsx") fail("dosya adi", pack.dosya);
  var wb = dosyalar["xl/workbook.xml"];
  ["Özet", "Aylar", "Altınlar"].forEach(function (ad) {
    if (wb.indexOf('name="' + ad + '"') < 0) fail("sayfa yok", ad);
  });
  var sst = paylasilan(dosyalar["xl/sharedStrings.xml"]);
  function icerir(metin) {
    if (sst.indexOf(metin) < 0) fail("metin yok", metin);
  }
  icerir("HESAP KİTAP  —  VEFA YATIRIM VE BİRİKİM");
  icerir("Deniz ÖRNEK");
  icerir("Ada İLKİN");
  icerir("Ali Veli (grup dışı)");
  icerir("Acil");
  icerir("GENEL DURUM");
  icerir("ÜYE BİRİKİMLERİ");
  icerir("ALTIN YATIRIMI");
  icerir("ALTIN NEREDE");
  icerir("BORÇTAKİ ALTIN");
  icerir("AYLIK BİRİKİM");
  icerir("AYLIK YATIRIMLAR");
  if (sst.indexOf("Borç verilen altın yok. Tamamı elimizde.") >= 0) fail("borc bos gorunmemeli");

  var ozet = satirlar(dosyalar["xl/worksheets/sheet1.xml"], sst);
  var aylar = satirlar(dosyalar["xl/worksheets/sheet2.xml"], sst);
  var altin = satirlar(dosyalar["xl/worksheets/sheet3.xml"], sst);
  [14000, 12500, 10500, 34500, 36000, 22000, 9000, 5000, 4000, 1500, 11.5, 8.75, 2.75, 8250, 26250].forEach(function (n) {
    var varMi = sayiVar(ozet, n) || sayiVar(aylar, n) || sayiVar(altin, n);
    if (!varMi) fail("sayi yok", n);
  });

  var durumlar = [];
  altin.forEach(function (r) {
    r.forEach(function (h) {
      if (h === "Elimde" || h === "Borç") durumlar.push(h);
    });
  });
  if (durumlar.join(",") !== "Elimde,Borç,Elimde,Borç") fail("altin sirasi", durumlar.join(","));

  var ayXml = dosyalar["xl/worksheets/sheet2.xml"];
  if (ayXml.indexOf('orientation="landscape"') < 0) fail("aylar yatay degil");
  if (ayXml.indexOf('fitToHeight="0"') < 0) fail("aylar sayfaya sigdirilmis");
  var ozXml = dosyalar["xl/worksheets/sheet1.xml"];
  if (ozXml.indexOf('orientation="portrait"') < 0) fail("ozet dikey degil");
  if (ozXml.indexOf("A1:E1") < 0) fail("baslik birlesmemis");
  if (dosyalar["xl/styles.xml"].indexOf('cellXfs count="33"') < 0) fail("stil sayisi");

  return context.HK_XLSX.build({
    sheets: [{ name: "S", rows: [{ r: 1, cells: [{ c: 0, t: "s", v: "a" }] }] }]
  }).then(function (bytes) {
    var eski = zipEntries(bytes)["xl/worksheets/sheet1.xml"];
    if (eski.indexOf('orientation="portrait"') < 0 || eski.indexOf('fitToHeight="1"') < 0) {
      fail("eski sayfa ayari bozuldu", eski);
    }
  }).then(function () {
    return context.VefaModule.excelOlustur(null, simdi);
  }).then(function (bosPaket) {
    var bos = paket(bosPaket);
    if (!bos) return;
    var metin = paylasilan(bos["xl/sharedStrings.xml"]);
    if (metin.indexOf("Ali Veli") >= 0) fail("canli veri ornege kirdi");
    ["Üye yok.", "Henüz aylık kayıt yok.", "Henüz vefa altını yok.", "Nakit birikim yok.", "Borç verilen altın yok. Tamamı elimizde."].forEach(function (s) {
      if (metin.indexOf(s) < 0) fail("bos metin yok", s);
    });
    return context.VefaModule.excelOlustur({
      uyeler: [{ id: "u", ad: "Kayip", rol: "Üye" }],
      aylar: [{ key: "2026-03", toplamOdeme: 10000, odemeler: { u: true }, yatirimlar: [{ id: "g", tip: "gram", adet: 1 }] }],
      altinDurum: {},
      gramFiyat: 1000
    }, simdi);
  }).then(function (zarar) {
    var z = paket(zarar);
    if (!z) return;
    var rows = satirlar(z["xl/worksheets/sheet1.xml"], paylasilan(z["xl/sharedStrings.xml"]));
    if (!sayiVar(rows, -9000)) fail("zarar eksi degil");
    return context.VefaModule.excelOlustur({
      uyeler: [{ id: "u", ad: "Fiyatsiz", rol: "Üye" }],
      aylar: [{ key: "2026-04", toplamOdeme: 4321, odemeler: { u: true }, yatirimlar: [{ id: "g2", tip: "gram", adet: 1 }] }],
      altinDurum: {},
      gramFiyat: 0
    }, simdi);
  }).then(function (fiyatsiz) {
    var f = paket(fiyatsiz);
    if (!f) return;
    var xml = f["xl/worksheets/sheet1.xml"];
    if (xml.indexOf(">-4321<") >= 0 || xml.indexOf(">-4321.0") >= 0) fail("fiyatsiz zarar yazildi");
    var metin = paylasilan(f["xl/sharedStrings.xml"]);
    if (metin.indexOf("Gram fiyatı girilmedi") < 0) fail("fiyat notu yok");
    context.window._hkVefaSahipUid = "sahip";
    return context.VefaModule.init();
  }).then(function () {
    if (vefaEl.innerHTML.indexOf('id="vf2-excel"') < 0) fail("excel butonu yok");
    if (vefaEl.innerHTML.indexOf("vf2-btn-excel") < 0) fail("excel sinifi yok");
    if (vefaEl.innerHTML.indexOf('id="vf2-foto"') < 0) fail("foto butonu yok");
    vm.runInContext(fs.readFileSync(path.join(__dirname, "../js/hk-foto.js"), "utf8"), context);
    fotoTesti();
    if (!process.exitCode) console.log("vefa excel raporu tamam");
  });
}).catch(function (e) {
  console.error(e);
  process.exitCode = 1;
});
