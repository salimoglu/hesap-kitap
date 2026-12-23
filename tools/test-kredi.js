/* Kredi karti: ay toplamlari, kalan, form, duzenli odemenin gecmisi, silme ve geri alma, abonelik. */
var fs = require("fs");
var path = require("path");
var vm = require("vm");
function fail(ad, d) { console.error("FAIL", ad, d === undefined ? "" : JSON.stringify(d)); process.exitCode = 1; }
function ayni(ad, a, b) { if (JSON.stringify(a) !== JSON.stringify(b)) fail(ad, a); }
function var_(ad, metin, parca) { if (metin.indexOf(parca) < 0) fail(ad, metin); }

function oge() {
  return { innerHTML: "", value: "", textContent: "", style: {}, dataset: {}, olay: {}, classList: { add: function () {}, remove: function () {}, toggle: function () {} },
    addEventListener: function (t, f) { this.olay[t] = f; }, setAttribute: function () {}, querySelectorAll: function () { return []; }, focus: function () {} };
}
function ay(n) {
  var d = new Date();
  d = new Date(d.getFullYear(), d.getMonth() + n, 1);
  return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0");
}
var ogeler = { "kredi-container": oge() }, geriAl = null, kim = "u", bozuk = false;
var bulut = {
  kredi_kartlar: ["Garanti", "Akbank"],
  kredi_harcamalar: {
    k1_a: { id: "k1_a", tip: "taksit", kart: "Garanti", aciklama: "TV <b>", tutar: 100, taksit: 3, basTarih: ay(-2) },
    k2_a: { id: "k2_a", kart: "garanti", aciklama: "Telefon", tutar: 1200, taksit: 12, basTarih: ay(1) },
    k3_a: { id: "k3_a", tip: "duzenli", kart: "Akbank", aciklama: "Internet", tutar: 500, devam: true, basTarih: ay(-150) },
    k4_a: { id: "k4_a", tip: "duzenli", kart: "Akbank", aciklama: "Spor", tutar: 200, devam: false, taksit: 5, basTarih: ay(-1) },
    k5_a: { id: "k5_a", tip: "taksit", kart: "Akbank", aciklama: "Bitmis", tutar: 900, taksit: 2, basTarih: ay(-6) }
  },
  kredi_abonelikler: { a1: { id: "a1", sirket: "Muzik", tutar: 50, periyot: "aylik" }, a2: { id: "a2", sirket: "Disk", tutar: 1200, periyot: "yillik" } }
};
var p = {
  console: { log: console.log, error: function () {} }, setTimeout: function () {}, _fbDb: {},
  document: { getElementById: function (id) {
    if (id === "kr-ekran" && !ogeler["kredi-container"].innerHTML) return null;
    return ogeler[id] || (ogeler[id] = oge());
  } },
  hkYerelUid: function () { return kim; },
  hkGeriAlGoster: function (m, f) { geriAl = f; },
  hkGeriAlKapat: function () {},
  hkGeriKoy: function (l, k, s) { l.splice(s, 0, k); },
  fbRtdbOku: async function (y) { if (bozuk) throw new Error("ag"); return JSON.parse(JSON.stringify(bulut[y] || null)); },
  fbRtdbRef: function (y) { return { set: async function (v) { bulut[y] = JSON.parse(JSON.stringify(v)); } }; }
};
p.window = p;
vm.createContext(p);
["yukle", "kredi"].forEach(function (d) {
  vm.runInContext(fs.readFileSync(path.join(__dirname, "../js/modules/" + d + ".js"), "utf8"), p, { filename: d + ".js" });
});
var K = p.KrediModule;
function tikla(veri) { return ogeler["kredi-container"].olay.click({ target: { closest: function () { return { dataset: veri }; } } }); }
/** Formu acar; verilmeyen alanlar formdaki degerini korur */
async function form(ac, alanlar, tip) {
  tikla(ac);
  var ic = ogeler["kr-modal-ic"].innerHTML;
  ["kart", "aciklama", "tutar", "taksit", "sure", "ay", "sirket"].forEach(function (k) {
    var m = new RegExp('id="kr-f-' + k + '"[^>]*? value="([^"]*)"').exec(ic);
    ogeler["kr-f-" + k] = oge();
    ogeler["kr-f-" + k].value = m ? m[1] : "";
  });
  Object.keys(alanlar).forEach(function (k) { ogeler["kr-f-" + k].value = alanlar[k]; });
  ogeler["kr-hata"] = oge();
  if (tip) tikla({ is: "sec", deger: tip });
  await tikla({ is: "kaydet" });
  return ogeler["kr-hata"].textContent;
}
function ekran() { return ogeler["kr-ekran"].innerHTML; }
function kayitlar(ad) { return Object.values(bulut.kredi_harcamalar).filter(function (h) { return h.aciklama === ad; }); }

(async function () {
  await K.init();
  /* Garanti 33,34 (son taksit) · Akbank 500 + 200 */
  ayni("ay kart kart", K.ayKartlar(ay(0)), [{ ad: "Akbank", tutar: 700 }, { ad: "Garanti", tutar: 33.34 }]);
  ayni("sonraki ay", K.ayKartlar(ay(1)), [{ ad: "Akbank", tutar: 700 }, { ad: "garanti", tutar: 100 }]);
  var b = ay(0).split("-"), rapor = await K.ayBorcRapor(Number(b[0]), Number(b[1]) - 1);
  ayni("butce raporu ayni", [rapor.ay, rapor.toplam, rapor.kartlar.length], [ay(0), 733.34, 2]);
  var_("bu ay toplami", ekran(), "733,34 TL");
  /* 33,34 + 1200 + 500 (suresiz: yalniz bu ay) + 200 x 4 */
  var_("kalan borc", ekran(), "2.533,34 TL");
  var_("kacis", ekran(), "TV &lt;b&gt;");
  var_("sonra baslayan gorunur", ekran(), "ayında başlar · 12 taksit");
  if (ekran().indexOf("Bitmis") >= 0) fail("biten gorunmez");
  var_("abonelik ayri", ekran(), "150,00 TL");
  var_("abonelik yillik", ekran(), "1.800,00 TL");

  ayni("bos kart", await form({ is: "harcama" }, {}), "Kart yazın.");
  ayni("hatali taksit", await form({ is: "harcama" }, { kart: "Yapi", aciklama: "x", tutar: "1.500", taksit: "1,5" }), "Taksit sayısını yazın.");
  tikla({ is: "kapat" });
  ayni("eklenir", await form({ is: "harcama" }, { kart: "Yapi", aciklama: "Mont", tutar: "1.500", taksit: "3" }), "");
  var m = kayitlar("Mont")[0];
  ayni("binlik nokta", [m.tutar, m.taksit, m.basTarih, m.tip], [1500, 3, ay(0), "taksit"]);
  ayni("yeni kart listede", bulut.kredi_kartlar, ["Garanti", "Akbank", "Yapi"]);

  /* Yalniz aciklama degisirse duzenli odeme bolunmez */
  await form({ is: "harcama", id: "k3_a" }, { aciklama: "Fiber" });
  ayni("aciklama yerinde", [kayitlar("Fiber").length, kayitlar("Fiber")[0].devam, kayitlar("Fiber")[0].basTarih], [1, true, ay(-150)]);
  await form({ is: "harcama", id: "k4_a" }, {});
  ayni("degismeden kaydet", [kayitlar("Spor").length, kayitlar("Spor")[0].taksit], [1, 5]);
  /* Tutar degisirse gecmis eski tutarda kalir */
  await form({ is: "harcama", id: "k3_a" }, { tutar: "600" });
  ayni("zam ayri kayit", kayitlar("Fiber").map(function (h) { return [h.tutar, h.devam, h.taksit || 0, h.basTarih]; }), [[500, false, 150, ay(-150)], [600, true, 0, ay(0)]]);
  ayni("gecmis ay eski tutar", K.ayKartlar(ay(-1))[0].tutar, 700);
  ayni("bu ay yeni tutar", K.ayKartlar(ay(0))[0].tutar, 800);

  /* Bitir: gecmis kalir, geri alinir */
  tikla({ is: "harcama", id: "k4_a" });
  ayni("dugme adi", ogeler["kr-sil"].textContent, "Bitir");
  await tikla({ is: "sil" });
  ayni("bitirildi", [kayitlar("Spor")[0].taksit, kayitlar("Spor")[0].devam], [1, false]);
  await geriAl();
  ayni("bitirme geri alindi", kayitlar("Spor")[0].taksit, 5);
  tikla({ is: "harcama", id: "k1_a" });
  ayni("alisveris silinir", ogeler["kr-sil"].textContent, "Sil");
  await tikla({ is: "sil" });
  ayni("silindi", !!bulut.kredi_harcamalar.k1_a, false);
  await geriAl();
  ayni("silme geri alindi", !!bulut.kredi_harcamalar.k1_a, true);

  /* Ay gezme: 5 ay once biten taksit o ayda gorunur */
  tikla({ is: "ay", n: "-5" });
  var_("gecmis ay", ekran(), "Bitmis");
  var_("bu aya don", ekran(), "Bu aya dön");
  tikla({ is: "bugun" });
  if (ekran().indexOf("Bitmis") >= 0) fail("bu aya donulur");

  await form({ is: "abonelik" }, { sirket: "Film", tutar: "1.200,60" }, "yillik");
  ayni("abonelik eklenir", Object.values(bulut.kredi_abonelikler).filter(function (x) { return x.sirket === "Film"; }).map(function (x) { return [x.tutar, x.periyot]; }), [[1200.6, "yillik"]]);
  tikla({ is: "abonelik", id: "a1" });
  await tikla({ is: "sil" });
  ayni("abonelik silinir", !!bulut.kredi_abonelikler.a1, false);
  await geriAl();
  ayni("abonelik geri alinir", !!bulut.kredi_abonelikler.a1, true);

  /* Okuma hatasi listeyi bosaltmaz; baska hesabin kaydi gorunmez */
  bozuk = true;
  await K.init();
  ayni("okunamazsa kalir", K.ayKartlar(ay(0)).length, 3);
  kim = "baska";
  await K.init();
  ayni("baska hesap bos", K.ayKartlar(ay(0)), []);
  if (!process.exitCode) console.log("kredi testleri tamam");
})().catch(function (e) { fail(String(e && e.stack)); });
