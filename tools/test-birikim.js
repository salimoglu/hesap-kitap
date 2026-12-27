/* Birikim ekrani: islemler, elle kayit ve donusum ayni bakiyede toplanir. */
var fs = require("fs");
var path = require("path");
var vm = require("vm");
function fail(ad, d) { console.error("FAIL", ad, d === undefined ? "" : JSON.stringify(d)); process.exitCode = 1; }

function oge() {
  return { innerHTML: "", value: "", style: {}, dataset: {}, classList: { add: function () {}, remove: function () {}, toggle: function () {}, contains: function () { return true; } },
    addEventListener: function () {}, contains: function () { return false; }, querySelector: function () { return oge(); }, querySelectorAll: function () { return []; } };
}
var kutu = oge(), tikla = null;
kutu.addEventListener = function (ad, is) { if (ad === "click") tikla = is; };
var bulut = {
  birikim_manuel: { "Fon": [{ id: "m1", tarih: "2025-03-01", tutar: 500 }, { id: "m2", tarih: "2025-04-01", tutar: -100 }] },
  birikim_donusum: { d: { id: "d", tarih: "2026-02-01", hedef: "Ev", bozulan: [{ kalem: "FON", tutar: 300, kayitli: 200 }], eklenen: [{ aciklama: "Kredi", tutar: 700 }] } }
};
var ls = {};
var p = {
  console: console, setTimeout: setTimeout,
  localStorage: { getItem: function (k) { return ls[k] || null; }, setItem: function (k, v) { ls[k] = v; } },
  addEventListener: function () {},
  document: { addEventListener: function () {}, getElementById: function (id) { return id === "birikim-container" ? kutu : oge(); }, querySelectorAll: function () { return []; } },
  _fbDb: {},
  fbRtdbOku: async function (y) { return JSON.parse(JSON.stringify(bulut[y] || null)); },
  fbRtdbRef: function (y) { return { set: async function (v) { bulut[y] = JSON.parse(JSON.stringify(v)); } }; }
};
p.window = p;
vm.createContext(p);
["js/db.js", "js/hk-gerial.js", "js/hk-islem-excel.js", "js/modules/tekrar.js", "js/modules/birikim.js"].forEach(function (d) { vm.runInContext(fs.readFileSync(path.join(__dirname, "..", d), "utf8"), p, { filename: d }); });
p.KategorilerDB.getAll = async function () { return [{ id: 1, tip: "gider", grup: "BIRIKIM", ad: "Altın" }, { id: 2, tip: "gider", grup: "BIRIKIM", ad: "Fon" }]; };
p.IslemlerDB.getAll = async function () {
  return [
    { id: 1, tip: "gider", kategori: "BİRİKİM - altın", tutar: 1000, tarih: "2026-01-05" },
    { id: 2, tip: "gelir", kategori: "BIRIKIM - Altın", tutar: 250, tarih: "2026-01-20" },
    { id: 3, tip: "gelir", kategori: "GELIRLER - Maaş", tutar: 5000, tarih: "2026-01-01" },
    { id: 4, tip: "gider", kategori: "EV - Kira", tutar: 900, tarih: "2026-01-02" }
  ];
};
function bakiyeler() {
  var o = {};
  kutu.innerHTML.replace(/data-kalem="([^"]*)"[^>]*><summary>[\s\S]*?bk-kalem-tl[^>]*>([^<]*) TL/g, function (_, ad, tl) { o[ad] = tl; });
  return o;
}
function ayni(ad, a, b) { if (JSON.stringify(a) !== JSON.stringify(b)) fail(ad, a); }

(async function () {
  await p.BirikimModule.init();
  ayni("bakiyeler", bakiyeler(), { "ev": "1.000,00", "altın": "750,00", "fon": "200,00" });
  if (kutu.innerHTML.indexOf(">1.950,00 TL<") < 0) fail("toplam");
  var ocak = kutu.innerHTML.split('data-donem="2026-01"')[1].split("</details>")[0];
  if (ocak.indexOf(">%15<") < 0) fail("cekilen para gelir sayilmaz: 750 / 5000", ocak);

  if (kutu.innerHTML.split('data-is="donusum" data-id="d"').length !== 5) fail("donusum hikayeden ve kayitlardan duzenlenir");

  /* Excel: ozet, kayitlar ve aylar ekrandaki bakiyeyle ayni */
  var kitap = null;
  p.HK_XLSX = { build: async function (s) { return s; }, download: function (s, ad) { kitap = { s: s, ad: ad }; } };
  tikla({ target: { closest: function () { return { dataset: { is: "excel" } }; } } });
  await new Promise(function (o) { setTimeout(o, 20); });
  var hucre = kitap.s.sheets.map(function (s) { return s.rows.map(function (r) { return r.cells.map(function (c) { return c.v; }); }); });
  ayni("excel sayfalari", kitap.s.sheets.map(function (s) { return [s.name, s.table.ref]; }), [["Özet", "A4:K7"], ["Kayıtlar", "A4:G11"], ["Aylar", "A4:F" + hucre[2].length]]);
  ayni("excel ozet", hucre[0].slice(4), [["Ev", 1000, 1000, 1], ["Altın", 750, 750, 2], ["Fon", 200, 200, 4], [], ["Toplam", 1950, 1950, "", 0, "", "", "", "", 0, ""]]);
  ayni("excel son kayitlar", hucre[1].slice(-3).map(function (r) { return r.slice(1); }), [["Fon", "Kayıtlarda yoktu · program öncesi ve değer artışı", "Değer artışı", 100, 500], ["Fon", "Ev için bozuldu", "Dönüşüm", 300, 200], ["Ev", "Dönüşümle oluştu", "Dönüşüm", 1000, 1000]]);
  ayni("excel ocak", hucre[2].filter(function (r) { return r[1] === 750; })[0].slice(1), [750, 5000, 0.15, 1150]);

  /* Buyume: ay sonu bakiyeleri; ileri tarihli kayit ayrilir, son nokta toplam bakiyedir */
  function ayli(n) { var d = new Date(); d = new Date(d.getFullYear(), d.getMonth() + n, 1); return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0"); }
  function tablo() { var l = []; kutu.innerHTML.split("bk-graf-tablo")[1].split("</table>")[0].replace(/<tr><td>([^<]*)<\/td><td[^>]*>([^<]*)<\/td><td>([^<]*)</g, function (_, a, f, b) { l.push([f, b]); }); return l; }
  var eskiManuel = bulut.birikim_manuel, eskiDn = bulut.birikim_donusum, eskiIslem = p.IslemlerDB.getAll;
  p.IslemlerDB.getAll = async function () { return []; };
  bulut.birikim_donusum = null;
  bulut.birikim_manuel = { "Fon": [{ id: "a", tarih: ayli(-2) + "-05", tutar: 500 }, { id: "b", tarih: ayli(0) + "-01", tutar: -100 }, { id: "c", tarih: ayli(2) + "-01", tutar: 70 }] };
  await p.BirikimModule.init();
  ayni("buyume", tablo(), [["−100,00", "400,00"], ["–", "500,00"], ["+500,00", "500,00"], ["–", "0,00"]]);
  if (kutu.innerHTML.indexOf("İleri tarihli +70,00 TL") < 0) fail("ileri tarihli");
  bulut.birikim_manuel.Fon[0].tarih = ayli(-30) + "-05";
  await p.BirikimModule.init();
  ayni("son bir yil", [tablo().length, tablo()[12][1]], [13, "500,00"]);
  bulut.birikim_manuel = eskiManuel; bulut.birikim_donusum = eskiDn; p.IslemlerDB.getAll = eskiIslem;
  await p.BirikimModule.init();

  await p.BirikimModule.kalemAdDegisti("Fon", "Yatırım Fonu");
  ayni("elle kayit yeni ada gecer", Object.keys(bulut.birikim_manuel), ["Yatırım Fonu"]);
  ayni("donusum yeni ada gecer", bulut.birikim_donusum.d.bozulan[0].kalem, "Yatırım Fonu");

  /* Ayni birikime tasininca toplam degismez, geri alinca eski haline doner */
  var once = JSON.stringify([bakiyeler(), bulut.birikim_manuel, bulut.birikim_donusum]);
  if (await p.BirikimModule.kayitSayisi("yatırım fonu") !== 3) fail("kayit sayisi");
  var geri = await p.BirikimModule.kalemAdDegisti("Yatırım Fonu", "Ev");
  ayni("kaynak hedefe tasindi", bakiyeler(), { "ev": "1.200,00", "altın": "750,00" , "fon": "0,00" });
  ayni("kendine donusum kalmaz", bulut.birikim_donusum, null);
  await geri();
  ayni("tasima geri alindi", JSON.stringify([bakiyeler(), bulut.birikim_manuel, bulut.birikim_donusum]), once);

  /* Adinda anahtara yazilamayan isaret olan birikim de buluta gider */
  geri = await p.BirikimModule.kalemAdDegisti("Yatırım Fonu", "ABD/Euro %50 A.Ş.");
  ayni("anahtar kodlandi", Object.keys(bulut.birikim_manuel), ["ABD%2FEuro %50 A%2EŞ%2E"]);
  await p.BirikimModule.init();
  ayni("ad cozuldu", bakiyeler()["abd/euro %50 a.ş."], "200,00");
  await geri();

  /* Donusumdeki deger artisi ve eklenen para o ay biriktirilmis sayilmaz */
  bulut.birikim_donusum.d.tarih = "2026-01-25";
  bulut.birikim_manuel["Yatırım Fonu"].push({ id: "m9", tarih: "2026-01-10", tutar: 50 });
  await p.BirikimModule.init();
  ocak = kutu.innerHTML.split('data-donem="2026-01"')[1].split("</details>")[0];
  if (ocak.indexOf('bk-donem-tl">800,00<') < 0 || ocak.indexOf(">%15<") < 0 || ocak.indexOf("<b>800,00</b>") < 0) fail("donem toplami", ocak);
  bulut.birikim_manuel["Yatırım Fonu"].pop();

  /* Guncel deger: sonraki hareketler eklenir, donusumde gerceklesen artis dusulur */
  bulut.birikim_donusum.d.tarih = "2026-02-01";
  function degerYaz(kalem, deger, bakiye, fark) { return { id: "g" + kalem, kalem: kalem, deger: deger, tarih: "2026-12-01", zaman: 1, bakiye: bakiye, fark: fark }; }
  var fon = degerYaz("Yatırım Fonu", 260, 200, 100), altin = degerYaz("altın", 900, 600, 0);
  bulut.birikim_deger = { a: fon, b: altin };
  await p.BirikimModule.init();
  ayni("guncel degerler", bakiyeler(), { "altın": "1.050,00", "ev": "1.000,00", "yatırım fonu": "260,00", "fon": "0,00" });
  function icerir(ad, s) { if (kutu.innerHTML.indexOf(s) < 0) fail(ad, s); }
  icerir("kalem kazanci", "Kazanç +300,00 (%30)");
  icerir("toplam", ">2.310,00 TL<");
  icerir("toplam kazanc", "Net yatırılan 1.950,00 TL");
  bulut.birikim_donusum.e = { id: "e", tarih: "2026-12-10", hedef: "Ev", bozulan: [{ kalem: "Altın", tutar: 1050, kayitli: 750 }] };
  await p.BirikimModule.init();
  ayni("tamami degerinden bozuldu", [bakiyeler()["altın"], bakiyeler().ev], ["0,00", "2.050,00"]);
  delete bulut.birikim_donusum.e;
  await p.BirikimModule.init();
  var once2 = JSON.stringify(bakiyeler());
  geri = await p.BirikimModule.kalemAdDegisti("Yatırım Fonu", "Ev");
  ayni("kaynak hedefe tasininca deger korunur", bakiyeler().ev, "1.260,00");
  await geri();
  ayni("deger geri alindi", JSON.stringify(bakiyeler()), once2);
  geri = await p.BirikimModule.kalemAdDegisti("Ev", "Altın");
  ayni("degersiz birikim degerliye eklendi", bakiyeler()["altın"], "2.050,00");
  await geri();
  bulut.birikim_deger = null;
  await p.BirikimModule.init();
  ayni("deger yoksa bakiye", bakiyeler()["altın"], "750,00");

  /* Hedef: kalan tutar ve ayda gereken; ad degisince tasinir */
  var b = new Date(), sonra = new Date(b.getFullYear(), b.getMonth() + 4, 28), iki = function (n) { return String(n).padStart(2, "0"); };
  bulut.birikim_hedef = { h: { id: "h", kalem: "altın", tutar: 1000, tarih: sonra.getFullYear() + "-" + iki(sonra.getMonth() + 1) + "-28", zaman: 1 }, g: { id: "g", kalem: "Yatırım Fonu", tutar: 150, zaman: 1 } };
  await p.BirikimModule.init();
  icerir("yuzde", "Hedef %75");
  icerir("ayda gereken", "Kalan <b>250,00 TL</b> · 4 ay boyunca ayda <b>62,50 TL</b> gerekiyor");
  icerir("ulasildi", "Hedefe ulaşıldı");
  geri = await p.BirikimModule.kalemAdDegisti("Yatırım Fonu", "Altın");
  ayni("tasinan birikimin hedefi kalir", Object.values(bulut.birikim_hedef).map(function (x) { return x.tutar; }), [1000]);
  await geri();
  ayni("hedef geri alindi", Object.values(bulut.birikim_hedef).map(function (x) { return x.kalem; }).sort(), ["Yatırım Fonu", "altın"]);
  bulut.birikim_hedef.h.tarih = "2020-01-01";
  await p.BirikimModule.init();
  icerir("tarih gecti", "Hedef tarihi geçti");
  bulut.birikim_hedef = null;
  await p.BirikimModule.init();

  /* Duzenli birikim: Tekrarlayan kayitlari birikim kartinda ve hedefte gorunur */
  var T = p.TekrarModule, simdi = new Date(), buAy = simdi.getFullYear() + "-" + iki(simdi.getMonth() + 1), gelecek = T.ayEkle(buAy, 1);
  p.hkEsc = String;
  p.YaklasanModule = { ciz: function () {} };
  p.HKKategori = p.HKKategori || {};
  p.hkBugun = p.hkBugun || function () { return buAy + "-" + iki(simdi.getDate()); };
  await T.init();
  if (!T.hazirMi()) fail("tekrar hazir");
  bulut.birikim_hedef = { h: { id: "h", kalem: "altın", tutar: 1000, tarih: T.ayEkle(buAy, 4) + "-28", zaman: 1 } };
  await p.BirikimModule.init();
  icerir("hedeften kur", "Her ay 62,50 TL ayır");
  var tk = await T.ekle({ kategori: p.HKKategori.canonicalEtiket("BIRIKIM", "Altın"), tutar: 50, aciklama: "", gun: 5, baslangic: gelecek });
  ayni("bulutta duzenli", Object.values(bulut.tekrarlar).map(function (x) { return [x.katId, x.tip, x.gun, x.baslangic]; }), [[1, "gider", 5, gelecek]]);
  await p.BirikimModule.init();
  icerir("duzenli satiri", "Her ayın 5. günü <b>50,00 TL</b> · sıradaki 05." + gelecek.split("-").reverse().join("."));
  icerir("eksik", '<em class="bk-eksi">12,50 TL</em> eksik');
  bulut.birikim_hedef.h.tarih = "";
  await p.BirikimModule.init();
  icerir("sure", "Ayda 50,00 TL ile hedefe yaklaşık 5 ayda ulaşılır");
  await T.kaldir(tk);
  tk = await T.ekle({ kategori: p.HKKategori.canonicalEtiket("BIRIKIM", "Altın"), tutar: 50, aciklama: "", gun: 1, baslangic: buAy });
  await p.BirikimModule.init();
  icerir("bekleyen", "01." + buAy.split("-").reverse().join(".") + " ekleme bekliyor");
  await T.kaldir(tk);
  ayni("kaldirildi", bulut.tekrarlar, {});
  if (await T.ekle({ kategori: "YOK - Yok", tutar: 1, gun: 1, baslangic: buAy }) !== null) fail("kategorisiz duzenli");
  bulut.birikim_hedef = null;
  await p.BirikimModule.init();

  /* Baska cihazda silinen kayit geri gelmez; okuma basarisizsa cihazdaki kopya kalir */
  var okundu = false, silinen = bulut.birikim_donusum;
  p.HK_KUYRUK = { okunduMu: function () { return okundu; } };
  bulut.birikim_donusum = null;
  await p.BirikimModule.init();
  ayni("okunamadiysa donusum kalir", bakiyeler().ev, "1.000,00");
  okundu = true;
  ls["hk-birikim-bes"] = JSON.stringify([{ id: "b", ad: "Silinen", aylik: 5 }]);
  Object.keys(ls).forEach(function (k) { if (k.indexOf("hk-birikim-bes") === 0) ls[k] = ls["hk-birikim-bes"]; });
  await p.BirikimModule.init();
  if (bulut.birikim_donusum !== null || bakiyeler().ev || kutu.innerHTML.indexOf("Silinen") > 0) fail("silinen kayit geri geldi", bakiyeler());
  bulut.birikim_donusum = silinen;
  await p.BirikimModule.init();

  /* Bulut okunamazsa eldeki kayitlar bosaltilmaz */
  p.fbRtdbOku = async function () { throw new Error("ag"); };
  p.console = { error: function () {} };
  await p.BirikimModule.init();
  ayni("ag hatasinda kayit kalir", bakiyeler()["yatırım fonu"], "200,00");
  if (!process.exitCode) console.log("birikim tamam");
})().catch(function (e) { fail("hata", e.stack); });
