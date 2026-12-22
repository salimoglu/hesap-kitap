/* hk-gerial.js — silinen kaydi kisa sure geri alma cubugu (butun moduller) */
var hkGeriAlGoster, hkGeriAlKapat;
(function () {
  "use strict";
  var _zaman = null, _cubuk = null;

  hkGeriAlKapat = function () {
    clearTimeout(_zaman);
    if (_cubuk) _cubuk.remove();
    _cubuk = null;
  };

  /** geriKoy: kaydi modulun simdiki listesine koyar, kaydeder ve ekrani yeniler. */
  hkGeriAlGoster = function (metin, geriKoy) {
    hkGeriAlKapat();
    var uid = hkYerelUid();
    var b = document.createElement("div");
    b.id = "hk-gerial";
    b.className = "hk-gerial";
    b.setAttribute("role", "status");
    var m = document.createElement("span");
    m.textContent = metin;
    var d = document.createElement("button");
    d.type = "button";
    d.textContent = "Geri al";
    b.addEventListener("click", function (e) { e.stopPropagation(); });
    d.addEventListener("click", function () {
      hkGeriAlKapat();
      /* Bu arada baska hesaba gecildiyse kayit ona yazilmasin */
      if (hkYerelUid() === uid) geriKoy();
    });
    b.appendChild(m);
    b.appendChild(d);
    document.body.appendChild(b);
    _cubuk = b;
    _zaman = setTimeout(hkGeriAlKapat, 8000);
  };
})();

/** Kaydi eski sirasina koyar; liste bu arada yenilenip kayit geldiyse ikinci kez eklemez. */
function hkGeriKoy(liste, kayit, sira) {
  if (!kayit || liste.some(function (x) { return x && x.id === kayit.id; })) return;
  liste.splice(sira < 0 ? liste.length : Math.min(sira, liste.length), 0, kayit);
}
