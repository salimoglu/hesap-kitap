/* Tekrarlayan islemlerin gun hesabi. */
var fs = require("fs");
var path = require("path");
var vm = require("vm");
var p = { console: console, document: { getElementById: function () { return null; } } };
p.window = p;
p.YaklasanModule = { ciz: function () {} };
vm.createContext(p);
vm.runInContext(fs.readFileSync(path.join(__dirname, "../js/modules/tekrar.js"), "utf8"), p);
var T = p.TekrarModule;
function ayni(ad, a, b) {
  if (JSON.stringify(a) === JSON.stringify(b)) return;
  console.error("FAIL", ad, JSON.stringify(a), "beklenen", JSON.stringify(b));
  process.exitCode = 1;
}
function tarihler(t, bugun) { return T.bekleyenler([t], bugun).map(function (x) { return x.tarih; }); }
ayni("gunu gelmeden cikmaz", tarihler({ gun: 15, baslangic: "2026-12" }, "2026-12-14"), []);
ayni("gunu gelince cikar", tarihler({ gun: 15, baslangic: "2026-12" }, "2026-12-15"), ["2026-12-15"]);
ayni("acilmayan aylar birikir, yil doner", tarihler({ gun: 5, baslangic: "2026-11" }, "2027-01-20"), ["2026-11-05", "2026-12-05", "2027-01-05"]);
ayni("islenen ay cikmaz", tarihler({ gun: 5, baslangic: "2026-11", islenen: { "2026-12": true } }, "2027-01-04"), ["2026-11-05"]);
ayni("31 kisa ayda son gun", tarihler({ gun: 31, baslangic: "2027-02" }, "2027-04-30"), ["2027-02-28", "2027-03-31", "2027-04-30"]);
ayni("artik yil", tarihler({ gun: 30, baslangic: "2028-02" }, "2028-02-29"), ["2028-02-29"]);
ayni("siradaki", T.siradaki({ gun: 5, baslangic: "2026-01", islenen: { "2026-12": true } }, "2026-12-22"), "2027-01-05");
ayni("siradaki ileride", T.siradaki({ gun: 5, baslangic: "2027-03" }, "2026-12-22"), "2027-03-05");
var gor = {}, i;
for (i = 0; i < 20000; i++) {
  var n = T.islemNo("tk" + (i % 50), String(i));
  if (!Number.isSafeInteger(n) || n < 1e14 || n >= 1e15 || gor[n]) { ayni("islem no " + i, n, "tekil"); break; }
  gor[n] = 1;
}
ayni("ayni ay ayni numara", T.islemNo("tk1", "2026-12"), T.islemNo("tk1", "2026-12"));
if (!process.exitCode) console.log("tekrarlayan islemler tamam");
