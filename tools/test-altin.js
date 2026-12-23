/* Altin: ozet, tur ve durum gruplari, form, eski kayit duzeni, arama, silme ve geri alma, fiyat. */
var fs = require("fs");
var path = require("path");
var vm = require("vm");
function fail(ad, d) { console.error("FAIL", ad, d === undefined ? "" : JSON.stringify(d)); process.exitCode = 1; }
function ayni(ad, a, b) { if (JSON.stringify(a) !== JSON.stringify(b)) fail(ad, a); }
function icerir(ad, metin, parca) { if (metin.indexOf(parca) < 0) fail(ad, metin); }

function oge() {
  return { innerHTML: "", value: "", textContent: "", style: {}, dataset: {}, olay: {}, classList: { add: function () {}, remove: function () {}, toggle: function () {} },
    addEventListener: function (t, f) { this.olay[t] = f; }, focus: function () {} };
}
var ogeler = { "altin-container": oge() }, geriAl = null, kim = "u", bozuk = false, fiyat = 6000, yazma = 0;
function kayit(id, tur, adet, gram, tl, tarih, durum, ek) {
  return Object.assign({ id: id, altinTur: tur, adet: adet, gram: gram, tlKarsiligi: tl, tarih: tarih, durum: durum }, ek);
}
var bulut = {
  altin_guncel_fiyat: 5000,
  altin_kayitlar: {
    a1: kayit("a1", "ceyrek", 4, 7, 28000, "2024-03-12", "elimde", { nasilAlindi: "Nakit", nerdeKullanildi: "<i>" }),
    a2: kayit("a2", "tam", 1, 7, 30000, "2025-01-01", undefined, { nasilAlindi: "Kart" }),
    a3: kayit("a3", "yarim", 2, 7, 20000, "2023-01-01", "satildi", { nasilAlindi: "Nakit" }),
    /* Eski kayitlar: adet yok, kusurlu gram, gram adet sanilmis bilezik */
    a4: { id: "a4", gram: 3.5, tlKarsiligi: 1000, tarih: "2020-01-01", durum: "hediye" },
    a5: kayit("a5", "gram", 9.9, 9.9, 1000, "2020-01-02", "hediye"),
    a6: kayit("a6", "bilezik", 12.4, 12.4, 1000, "2020-01-03", "hediye")
  }
};
var p = {
  console: { log: console.log, error: function () {} }, setTimeout: function () {}, _fbDb: {},
  document: { getElementById: function (id) {
    if (id === "at-ara") return null;
    if (id === "at-ekran" && !ogeler["altin-container"].innerHTML) return null;
    return ogeler[id] || (ogeler[id] = oge());
  } },
  fetch: async function () { if (!fiyat) throw new Error("ag"); return { ok: true, json: async function () { return { xau: { try: fiyat * 31.1034768 } }; } }; },
  hkYerelUid: function () { return kim; },
  hkGeriAlGoster: function (m, f) { geriAl = f; },
  hkGeriAlKapat: function () {},
  hkGeriKoy: function (l, k, s) { l.splice(s, 0, k); },
  fbAltinFiyatOku: async function () { return bulut.altin_guncel_fiyat; },
  fbAltinFiyatCacheYaz: function () {},
  fbRtdbOku: async function (y) { if (bozuk) throw new Error("ag"); return JSON.parse(JSON.stringify(bulut[y] || null)); },
  fbRtdbRef: function (y) { return { set: async function (v) { yazma++; bulut[y] = JSON.parse(JSON.stringify(v)); } }; }
};
p.window = p;
vm.createContext(p);
["yukle", "altin"].forEach(function (d) {
  vm.runInContext(fs.readFileSync(path.join(__dirname, "../js/modules/" + d + ".js"), "utf8"), p, { filename: d + ".js" });
});
var c = ogeler["altin-container"];
function bekle() { return new Promise(function (r) { setImmediate(r); }); }
function tikla(veri) { return c.olay.click({ target: { closest: function () { return { dataset: veri }; } } }); }
function ekran() { return ogeler["at-ekran"].innerHTML; }
async function form(id, alanlar) {
  ["tur", "miktar", "tutar", "tarih", "nasil", "nerde", "durum"].forEach(function (k) { ogeler["at-f-" + k] = oge(); });
  var k = bulut.altin_kayitlar[id] || {};
  Object.assign(ogeler["at-f-tur"], { value: k.altinTur || "gram" });
  ogeler["at-f-miktar"].value = String((k.altinTur === "bilezik" ? k.gram : k.adet) || "");
  ogeler["at-f-tutar"].value = String(k.tlKarsiligi || "");
  ogeler["at-f-tarih"].value = k.tarih || "2026-01-01";
  ogeler["at-f-durum"].value = k.durum || "elimde";
  tikla({ is: "kayit", id: id });
  Object.keys(alanlar).forEach(function (a) { ogeler["at-f-" + a].value = alanlar[a]; });
  ogeler["at-hata"] = oge();
  await tikla({ is: "kaydet" });
  return ogeler["at-hata"].textContent;
}
function sonuc(k) { return [k.altinTur, k.adet, k.gram, k.tlKarsiligi, k.durum]; }

(async function () {
  await p.AltinModule.init();
  await bekle();
  var k = bulut.altin_kayitlar;
  ayni("eski kayit duzeni", [k.a4, k.a5, k.a6].map(function (x) { return [x.altinTur, x.adet, x.gram]; }), [["yarim", 1, 3.5], ["bilezik", 1, 9.9], ["bilezik", 1, 12.4]]);
  /* Elimde 14 gr, 58.000 odendi; 6000 TL'den 84.000 */
  icerir("elimdeki gram", ekran(), "14,00 gr");
  icerir("bugunku deger", ekran(), "84.000 TL");
  icerir("kar", ekran(), "+26.000 TL (%45 kâr)");
  icerir("gram maliyeti", ekran(), "4.142,86 TL");
  icerir("ceyrek grubu", ekran(), "4 adet · 7,00 gr · bugün 42.000 TL");
  icerir("satildi ayri", ekran(), "1 kayıt · 7,00 gr");
  icerir("kacis", ekran(), "&lt;i&gt;");
  ayni("fiyat buluta", bulut.altin_guncel_fiyat, 6000);

  ayni("miktar gerekli", await form(undefined, { tutar: "10" }), "Adet yazın.");
  ayni("tutar gerekli", await form(undefined, { miktar: "2" }), "Ödenen tutarı yazın.");
  ayni("eklenir", await form(undefined, { tur: "ata", miktar: "2", tutar: "95.000" }), "");
  ayni("ata", sonuc(Object.values(bulut.altin_kayitlar).find(function (x) { return x.altinTur === "ata"; })), ["ata", 2, 14.4, 95000, "elimde"]);
  await form(undefined, { tur: "gram", miktar: "2,3", tutar: "1.500,50" });
  ayni("kusurlu gram bilezik", sonuc(Object.values(bulut.altin_kayitlar).find(function (x) { return x.gram === 2.3; })), ["bilezik", 1, 2.3, 1500.5, "elimde"]);
  await form("a2", { durum: "satildi" });
  ayni("durum formdan", sonuc(bulut.altin_kayitlar.a2), ["tam", 1, 7, 30000, "satildi"]);

  c.olay.input({ target: { id: "at-ara", value: "Nakit yarım" } });
  icerir("arama iki kelime", ogeler["at-liste"].innerHTML, "<b>1 kayıt</b> · 7,00 gr · ödenen 20.000 TL");
  c.olay.input({ target: { id: "at-ara", value: "" } });

  tikla({ is: "kayit", id: "a1" });
  await tikla({ is: "sil" });
  ayni("silinir", !!bulut.altin_kayitlar.a1, false);
  await geriAl();
  ayni("geri alinir", !!bulut.altin_kayitlar.a1, true);

  /* Fiyat alinamazsa eldeki fiyat, okunamazsa eldeki liste kalir */
  fiyat = 0;
  bozuk = true;
  yazma = 0;
  await p.AltinModule.init();
  await bekle();
  icerir("eski fiyat kalir", ekran(), "6.000,00 TL");
  icerir("yenilenemedi", ekran(), "Yenilenemedi");
  icerir("liste kalir", ekran(), "4 × Çeyrek");
  ayni("bozukken yazilmaz", yazma, 0);
  kim = "baska";
  await p.AltinModule.init();
  icerir("baska hesap bos", ekran(), "Altınlarınızı yazın");
  if (!process.exitCode) console.log("altin testleri tamam");
})().catch(function (e) { fail(String(e && e.stack)); });
