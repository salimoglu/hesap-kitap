/* Yaklasan odemeler kutusunun hesabi. */
var fs = require("fs");
var path = require("path");
var vm = require("vm");
var p = { console: console, document: { getElementById: function () { return null; } } };
p.window = p;
vm.createContext(p);
["tekrar", "yaklasan"].forEach(function (d) { vm.runInContext(fs.readFileSync(path.join(__dirname, "../js/modules/" + d + ".js"), "utf8"), p); });
var Y = p.YaklasanModule;
function ayni(ad, a, b) {
  if (JSON.stringify(a) === JSON.stringify(b)) return;
  console.error("FAIL", ad, JSON.stringify(a), "beklenen", JSON.stringify(b));
  process.exitCode = 1;
}
function hes(bugun, v) {
  return Y.hesapla({ bugun: bugun, tekrarlar: v.t || [], kartlar: v.k || {}, gunler: v.g || {}, borclar: v.b || [] })
    .map(function (x) { return [x.ad, x.tarih || x.ay, x.tutar, Y.neZaman(x, bugun)]; });
}
function tek(gun, ek) { return Object.assign({ tip: "gider", ad: "Kira", tutar: 10, gun: gun, baslangic: "2026-01" }, ek); }
ayni("tekrar sonraki ay", hes("2026-12-22", { t: [tek(1)] }), [["Kira", "2027-01-01", 10, "10 gün sonra"]]);
ayni("tekrar bugun: diger kutuda", hes("2026-12-22", { t: [tek(22)] }), []);
ayni("tekrar islenmis, gelir, baslamamis", hes("2026-12-22", { t: [tek(25, { islenen: { "2026-12": true } }), tek(25, { tip: "gelir" }), tek(25, { baslangic: "2027-03" })] }), []);
ayni("31 ocak -> 1 mart", hes("2027-01-31", { t: [tek(1)] }), [["Kira", "2027-02-01", 10, "Yarın"], ["Kira", "2027-03-01", 10, "29 gün sonra"]]);

var k = { "2026-12": [{ ad: "Banka", tutar: 100.1 }, { ad: "BANKA ", tutar: 50.2 }], "2027-01": [{ ad: "Banka", tutar: 70 }] };
function g(n) { var o = {}; o[Y.kartNo("banka")] = { gun: n }; return o; }
ayni("kart gunu yok", hes("2026-12-22", { k: k }), [["Banka", "2026-12", 150.3, "Bu ay"]]);
ayni("kart gunu yok, ay bitiyor", hes("2026-12-26", { k: k }), [["Banka", "2026-12", 150.3, "Bu ay"], ["Banka", "2027-01", 70, "Gelecek ay"]]);
ayni("kart gunu bugun", hes("2026-12-22", { k: k, g: g(22) }), [["Banka", "2026-12-22", 150.3, "Bugün"]]);
ayni("kart gunu gecti", hes("2026-12-22", { k: k, g: g(5) }), [["Banka", "2027-01-05", 70, "14 gün sonra"]]);
ayni("kart iadesi", hes("2026-12-22", { k: { "2026-12": [{ ad: "X", tutar: -5 }] } }), []);
ayni("kart anahtari", /[.#$\/\[\]]/.test(Y.kartNo("A.B/C#$[x]")), false);

var zaman = "a" + new Date(2026, 10, 10, 12).getTime() + "_x";
function borc(tarih, id) { return { id: id || zaman, tip: "pesin", kisi: "Kasap", aciklama: "", tarih: tarih, tutar: 5, sembol: "TL", plan: [] }; }
ayni("borcun alindigi gun odeme gunu degil", hes("2026-12-22", { b: [borc("2026-11-10"), borc("2026-10-01")] }), []);
ayni("vadeli borc", hes("2026-12-22", { b: [borc("2026-12-25"), borc("2026-12-20"), borc("2027-03-01")] }), [["Kasap", "2026-12-20", 5, "2 gün geçti"], ["Kasap", "2026-12-25", 5, "3 gün sonra"]]);
ayni("eski kimlikli borc", hes("2026-12-22", { b: [borc("2026-12-25", "eski"), borc("2026-12-20", "eski")] }), [["Kasap", "2026-12-25", 5, "3 gün sonra"]]);
var tk = { id: zaman, tip: "taksit", kisi: "Mobilya", aciklama: "", sembol: "TL", plan: [["2026-09", 1], ["2026-10"], ["2026-11"], ["2026-12"], ["2027-01"]].map(function (x) { return { ay: x[0], tutar: 3, odendi: !!x[1] }; }) };
ayni("taksit", hes("2026-12-22", { b: [tk] }), [["Mobilya", "2026-10", 6, "2 taksit gecikti"], ["Mobilya", "2026-12", 3, "Bu ay"]]);
ayni("toplam", Y.toplam([{ tutar: 1, sembol: "$" }, { tutar: 2.5, sembol: "TL" }, { tutar: 0, sembol: "TL", altin: "2 Tam" }, { tutar: 3, sembol: "TL" }]), "5,50 TL · 1,00 $");
if (!process.exitCode) console.log("yaklasan odemeler tamam");
