/* Cocugum: ozet, cocuk kartlari, formlar, eski veri duzeni, arama, silme ve geri alma, cihaz yedegi. */
var fs = require("fs");
var path = require("path");
var vm = require("vm");
function fail(ad, d) { console.error("FAIL", ad, d === undefined ? "" : JSON.stringify(d)); process.exitCode = 1; }
function ayni(ad, a, b) { if (JSON.stringify(a) !== JSON.stringify(b)) fail(ad, a); }
function icerir(ad, metin, parca) { if (metin.indexOf(parca) < 0) fail(ad, metin); }

function oge() {
  return { innerHTML: "", value: "", textContent: "", style: {}, dataset: {}, olay: {}, classList: { add: function () {}, remove: function () {}, toggle: function () {} },
    addEventListener: function (t, f) { this.olay[t] = f; }, querySelectorAll: function () { return []; }, focus: function () {} };
}
var ogeler = { "cocugum-container": oge() }, geriAl = null, kim = "u", bozuk = false, fiyat = 6000, yazma = 0, onay = true, depo = {};
var bulut = {
  altin_guncel_fiyat: 5000,
  cocugum_cocuklar: { c1: { id: "c1", ad: "Bir <b>", cinsiyet: "kiz" }, c2: { id: "c2", ad: "İki", cinsiyet: "erkek" } },
  cocugum: {
    k1: { id: "k1", kisi: "Teyze", tarih: "2024-03-12", cins: "altin", tur: "ceyrek", adet: 2, gram: 3.5, cocukId: "c1", eklendi: 1 },
    k2: { id: "k2", kisi: "Dayı", tarih: "2024-03-13", cins: "para", tutar: 5000, cocukId: "c1", eklendi: 2 },
    k3: { id: "k3", kisi: "Teyze", tarih: "2025-01-01", cins: "altin", tur: "bilezik", adet: 1, gram: 9.9, cocukId: "c2", eklendi: 3 },
    /* Cocugu silinmis, tarihi ve turu olmayan eski kayit */
    k4: { id: "k4", kisi: "Komşu", cins: "altin", adet: 1, cocukId: "yok" }
  }
};
var p = {
  console: { log: console.log, error: function () {}, warn: function () {} }, setTimeout: function () {}, _fbDb: {}, confirm: function () { return onay; },
  localStorage: { getItem: function (a) { return depo[a] || null; }, setItem: function (a, v) { depo[a] = v; } },
  document: { getElementById: function (id) {
    if (id === "cg-ara") return null;
    if (id === "cg-ekran" && !ogeler["cocugum-container"].innerHTML) return null;
    if (id === "cg-f-cocuk" && ogeler["cg-modal-ic"].innerHTML.indexOf(id) < 0) return null;
    return ogeler[id] || (ogeler[id] = oge());
  } },
  fetch: async function () { if (!fiyat) throw new Error("ag"); return { ok: true, json: async function () { return { xau: { try: fiyat * 31.1034768 } }; } }; },
  hkYerelUid: function () { return kim; },
  hkYerelAnahtar: function (a) { return a + ":" + kim; },
  hkGeriAlGoster: function (m, f) { geriAl = f; },
  hkGeriAlKapat: function () {},
  hkGeriKoy: function (l, k, s) { l.splice(s < 0 ? l.length : s, 0, k); },
  fbAltinFiyatOku: async function () { return bulut.altin_guncel_fiyat; },
  fbAltinFiyatCacheYaz: function () {},
  fbRtdbOku: async function (y) { return bozuk ? null : JSON.parse(JSON.stringify(bulut[y] || null)); },
  fbRtdbRef: function (y) { return { set: async function (v) { yazma++; bulut[y] = JSON.parse(JSON.stringify(v)); } }; }
};
p.window = p;
vm.createContext(p);
["yukle", "cocugum"].forEach(function (d) {
  vm.runInContext(fs.readFileSync(path.join(__dirname, "../js/modules/" + d + ".js"), "utf8"), p, { filename: d + ".js" });
});
var c = ogeler["cocugum-container"];
function bekle() { return new Promise(function (r) { setImmediate(r); }); }
function tikla(veri) { return c.olay.click({ target: { closest: function () { return { dataset: veri }; } } }); }
function ekran() { return ogeler["cg-ekran"].innerHTML; }
function kart(ad) { return ekran().split('<section class="bk-kutu"><div class="ar-bas">').find(function (x) { return x.indexOf(ad) >= 0 && x.indexOf("al-ozet") < 0; }) || ""; }
async function form(ac, alanlar, sec) {
  ["cocuk", "kisi", "tarih", "tur", "miktar", "tutar", "ad"].forEach(function (k) { ogeler["cg-f-" + k] = oge(); });
  Object.assign(ogeler["cg-f-tur"], { value: "ceyrek" });
  Object.keys(alanlar).forEach(function (a) { ogeler["cg-f-" + a].value = alanlar[a]; });
  tikla(ac);
  if (sec) tikla({ is: "sec", deger: sec });
  ogeler["cg-hata"] = oge();
  await tikla({ is: "kaydet" });
  return ogeler["cg-hata"].textContent;
}
function yeni(kisi) { return Object.values(bulut.cocugum).find(function (x) { return x.kisi === kisi; }); }

(async function () {
  await p.CocugumModule.init();
  await bekle();
  /* 3,5 + 9,9 + 1,75 = 15,15 gr; 6000 TL'den 90.900 + 5.000 */
  icerir("gram", ekran(), "15,15 gr");
  icerir("altin degeri", ekran(), "bugün 90.900 TL");
  icerir("toplam", ekran(), "95.900 TL");
  icerir("kacis", ekran(), "Bir &lt;b&gt;");
  icerir("cocuk ozeti", kart("Bir"), "3,50 gr altın · 5.000 TL para");
  icerir("cocuk toplami", kart("Bir"), "26.000 TL");
  if (kart("Bir").indexOf("Dayı") > kart("Bir").indexOf("Teyze")) fail("yeni tarih ustte degil");
  icerir("ceyrek satiri", kart("Bir"), "2 × Çeyrek</span><span class=\"at-gr\">bugün 21.000 TL");
  icerir("bilezik satiri", kart("İki"), "Bilezik 9,9 gr");
  icerir("sahipsiz", kart("Çocuğu seçilmemiş"), "Komşu");
  ayni("acilista kayit yazilmaz", yazma, 1);

  ayni("kisi gerekli", await form({ is: "hediye", cid: "c2" }, { cocuk: "c2", tarih: "2026-01-01", miktar: "1" }), "Kimden geldiğini yazın.");
  ayni("miktar gerekli", await form({ is: "hediye", cid: "c2" }, { cocuk: "c2", kisi: "Hala", tarih: "2026-01-01" }), "Adet yazın.");
  ayni("tutar gerekli", await form({ is: "hediye", cid: "c2" }, { cocuk: "c2", kisi: "Hala", tarih: "2026-01-01" }, "para"), "Tutarı yazın.");
  await form({ is: "hediye", cid: "c2" }, { cocuk: "c2", kisi: "Hala", tarih: "2026-01-01", tutar: "1.500,50" }, "para");
  var h = yeni("Hala");
  ayni("para eklenir", [h.cins, h.tutar, h.cocukId, h.tur], ["para", 1500.5, "c2", undefined]);
  await form({ is: "hediye", cid: "c2" }, { cocuk: "c2", kisi: "Amca", tarih: "2026-01-01", tur: "bilezik", miktar: "9,90" });
  h = yeni("Amca");
  ayni("bilezik eklenir", [h.cins, h.tur, h.adet, h.gram, h.tutar], ["altin", "bilezik", 1, 9.9, undefined]);
  await form({ is: "hediye", id: "k1" }, { cocuk: "c2", kisi: "Teyze", tarih: "2024-03-12", tur: "ata", miktar: "3" });
  h = bulut.cocugum.k1;
  ayni("duzenlenir", [h.cocukId, h.tur, h.adet, h.gram, h.eklendi], ["c2", "ata", 3, 21.6, 1]);

  c.olay.input({ target: { id: "cg-ara", value: "teyze bilezik" } });
  icerir("arama", ogeler["cg-liste"].innerHTML, "<b>1 hediye</b> · 9,90 gr altın");
  c.olay.input({ target: { id: "cg-ara", value: "" } });

  tikla({ is: "hediye", id: "k3" });
  await tikla({ is: "sil" });
  ayni("hediye silinir", !!bulut.cocugum.k3, false);
  await geriAl();
  ayni("hediye geri gelir", !!bulut.cocugum.k3, true);

  tikla({ is: "cocuk", id: "c1" });
  onay = false;
  await tikla({ is: "sil" });
  ayni("onaysiz silinmez", !!bulut.cocugum_cocuklar.c1, true);
  onay = true;
  await tikla({ is: "sil" });
  ayni("cocuk hediyesiyle silinir", [!!bulut.cocugum_cocuklar.c1, !!bulut.cocugum.k2, !!bulut.cocugum.k3], [false, false, true]);
  await geriAl();
  ayni("cocuk hediyesiyle gelir", [!!bulut.cocugum_cocuklar.c1, !!bulut.cocugum.k2], [true, true]);

  /* Okunamayan bulutta cihazdaki yedek gorunur, bulut ezilmez */
  bozuk = true;
  fiyat = 0;
  yazma = 0;
  await p.CocugumModule.init();
  await bekle();
  icerir("yedekten", ekran(), "Amca");
  icerir("yenilenemedi", ekran(), "Yenilenemedi");
  ayni("bozukken yazilmaz", yazma, 0);
  kim = "baska";
  await p.CocugumModule.init();
  icerir("baska hesap bos", ekran(), "+ Çocuk ekle");
  if (ekran().indexOf("Amca") >= 0) fail("baska hesabin kaydi gorundu");

  /* En eski duzen: tek nesne; cocuksuz kayitlari ilk cocuk alir */
  bozuk = false;
  kim = "eski";
  bulut.cocugum = { kayitlar: [{ kisi: "Nene", tarih: "2020-01-01", tur: "tam", adet: 1 }], cocuklar: {} };
  bulut.cocugum_cocuklar = null;
  await p.CocugumModule.init();
  icerir("eski duzen", ekran(), "1 × Tam");
  await form({ is: "cocuk" }, { ad: "Üç" }, "kiz");
  var c3 = Object.values(bulut.cocugum_cocuklar)[0];
  ayni("cocuk eklenir", [c3.ad, c3.cinsiyet, yeni("Nene").cocukId === c3.id], ["Üç", "kiz", true]);
  if (!process.exitCode) console.log("cocugum testleri tamam");
})().catch(function (e) { fail(String(e && e.stack)); });
