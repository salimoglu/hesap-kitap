/* Internetsiz acilis: index.html'in her dosyasi sw.js listesinde ayni surumle olmali.
   Listedeki tek bir eksik dosya onbellek kurulumunu durdurur. */
var fs = require("fs");
var path = require("path");
var kok = path.join(__dirname, "..");
var html = fs.readFileSync(path.join(kok, "index.html"), "utf8");
var sw = fs.readFileSync(path.join(kok, "sw.js"), "utf8");
function fail(ad, d) { console.error("FAIL", ad, d || ""); process.exitCode = 1; }

var liste = Array.from(sw.matchAll(/BASE \+ "\/([^"]*)"[,\n\r]/g)).map(function (m) { return m[1]; });
liste.forEach(function (a, i) {
  if (a && !fs.existsSync(path.join(kok, a.split("?")[0]))) fail("dosya yok", a);
  if (liste.indexOf(a) !== i) fail("listede iki kez", a);
});
Array.from(html.matchAll(/(?:src|href)="((?:js|css|icons|manifest)[^"]*)"/g)).forEach(function (m) {
  if (liste.indexOf(m[1]) < 0) fail("sw.js listesinde yok", m[1]);
});
if (/<script[^>]+src="https?:/.test(html)) fail("dis adresten script internetsiz acilmaz");
var hv = /major: (\d+), minor: (\d+)/.exec(fs.readFileSync(path.join(kok, "js/hk-version.js"), "utf8"));
var sv = /const SURUM = "([^"]*)"/.exec(sw);
if (!hv || !sv || sv[1] !== hv[1] + "." + hv[2]) fail("sw.js SURUM, hk-version.js ile ayni degil", sv && sv[1]);
if (!process.exitCode) console.log("onbellek listesi tamam (" + liste.length + " dosya)");
