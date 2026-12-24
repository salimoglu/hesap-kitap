/* hk-surum.js — yeni surum kendiliginden gelir.
   Yeni surum sw.js uzerinden aranir (birkac KB). Inince kullanici bostaysa sayfa yenilenir;
   yarim is varsa altta "Guncelle" cubugu bekler. */
var HK_SURUM = (function () {
  "use strict";
  var ARALIK_MS = 5 * 60 * 1000;
  var BOSTA_MS = 2 * 60 * 1000;     /* kullanirken: bu kadar dokunulmazsa bosta sayilir */
  var ACILIS_MS = 3000;             /* yeni acilan ya da uzun aradan donulen ekranda */
  var UZUN_ARA_MS = 5 * 60 * 1000;
  var KATMANLAR = ".modal-overlay:not(.hidden), .bk-modal-overlay:not(.hidden), .hk-tanitim-overlay:not(.hidden), .hk-gerial";
  /* Bu kutular yazilinca kendiliginden kaydolur; yalniz icinde yazilirken beklenir */
  var KENDI_KAYDEDEN = ".bt-input, .vf2-dis-ad";

  var _yeni = "", _zaman = null, _cubuk = null;
  var _sonKontrol = 0, _sonDokunus = 0, _acilis = Date.now(), _gizlenme = 0;
  var _yazilanlar = new Set();

  function sayi(s) {
    var m = /^(\d+)\.(\d+)$/.exec(String(s || ""));
    return m ? m[1] * 100 + Number(m[2]) : 0;
  }

  /** Yazilip kaydedilmemis alan. Arama kutulari ve tek basina tarih is sayilmaz. */
  function yarimYaziVarMi() {
    var sonuc = false;
    _yazilanlar.forEach(function (el) {
      if (!el.isConnected || !String(el.value || "").trim() || el.value === el.defaultValue ||
          (el.matches(KENDI_KAYDEDEN) && el !== document.activeElement)) {
        _yazilanlar.delete(el);
        return;
      }
      if (el.getClientRects().length) { sonuc = true; return; }
      /* Kapanmis pencerede kalan yazi onemsiz; baska sekmede bekleyen form onemli */
      var sekme = el.closest(".tab-panel");
      if (sekme && !sekme.classList.contains("active") && !el.closest(".modal-overlay, .bk-modal-overlay")) sonuc = true;
    });
    return sonuc;
  }
  function acikIsVarMi() {
    return HK_KUYRUK.yalnizBellekte() || !!document.querySelector(KATMANLAR) || yarimYaziVarMi();
  }
  function bostaMi() {
    var simdi = Date.now();
    /* Kisa sureli gizlenme dosya secimi ya da baska uygulamaya bakip donme olabilir */
    if (document.hidden) return !!_gizlenme && simdi - _gizlenme >= UZUN_ARA_MS;
    if (!_sonDokunus) return simdi - _acilis >= ACILIS_MS;
    return simdi - _sonDokunus >= BOSTA_MS;
  }

  function denemeSayisi() {
    var d = JSON.parse(sessionStorage.getItem("hk-surum-deneme") || "null");
    return d && d.v === _yeni ? d.n : 0;
  }
  /** Yenileme eski surumu getirirse sonsuz dongu olmasin: surum basina en cok iki deneme. */
  function otomatikHakVarMi() {
    try { return denemeSayisi() < 2; } catch (e) { return false; }
  }
  function yenile(otomatik) {
    try {
      sessionStorage.setItem("hk-surum-deneme", JSON.stringify({ v: _yeni, n: denemeSayisi() + (otomatik ? 1 : 0) }));
      sessionStorage.setItem("hk-surum-onceki", HK_VERSION_STR);
      var sekme = document.querySelector(".tab-btn.active");
      if (sekme) sessionStorage.setItem("hk-surum-sekme", sekme.dataset.tab);
    } catch (e) {
      /* Deneme sayilamiyorsa kendiliginden yenileme de yapilmaz */
      if (otomatik) return;
    }
    location.reload();
  }

  function cubukKapat() {
    if (_cubuk) _cubuk.remove();
    _cubuk = null;
  }
  function cubukGoster(metin, dugmeli) {
    cubukKapat();
    var b = document.createElement("div"), m = document.createElement("span");
    b.className = "hk-surum-serit";
    b.setAttribute("role", "status");
    m.textContent = metin;
    b.appendChild(m);
    if (dugmeli) {
      var d = document.createElement("button");
      d.type = "button";
      d.textContent = "G\u00fcncelle";
      d.addEventListener("click", function () {
        if (acikIsVarMi() && !confirm("Yar\u0131m kalan bir i\u015flem var. Kaydedilmeyenler kaybolur. Yine de g\u00fcncellensin mi?")) return;
        yenile(false);
      });
      b.appendChild(d);
    }
    document.body.appendChild(b);
    _cubuk = b;
  }

  function dene() {
    /* Giris ekraninda (Google girisi surerken) sayfa yenilenmez */
    if (!_yeni || document.getElementById("app").classList.contains("hidden")) return;
    if (navigator.onLine !== false && !acikIsVarMi() && otomatikHakVarMi()) {
      if (bostaMi()) { yenile(true); return; }
      if (!_sonDokunus) return; /* birazdan kendiliginden yenilenecek, cubuk yanip sonmesin */
    }
    if (!_cubuk) cubukGoster("Yeni s\u00fcr\u00fcm haz\u0131r", true);
  }

  /** Indirilmis surum hangisi? Cevabi sayfayi sunan service worker bilir. */
  function sor() {
    return new Promise(function (coz) {
      var sw = navigator.serviceWorker.controller;
      if (!sw) { coz(""); return; }
      var zaman = setTimeout(function () { coz(""); }, 5000);
      var kanal = new MessageChannel();
      kanal.port1.onmessage = function (e) {
        clearTimeout(zaman);
        coz(String(e.data || ""));
      };
      sw.postMessage({ type: "HK_SURUM_SOR" }, [kanal.port2]);
    });
  }
  async function bak() {
    var v = await sor();
    /* Sayfa agdan geldiginde service worker'dan yeni olabilir; o zaman yapacak is yok */
    if (sayi(v) <= sayi(HK_VERSION_STR)) return;
    _yeni = v;
    if (!_zaman) _zaman = setInterval(dene, 2000);
    dene();
  }
  async function kontrol() {
    if (navigator.onLine === false || Date.now() - _sonKontrol < 30000) return;
    _sonKontrol = Date.now();
    try {
      var reg = await navigator.serviceWorker.getRegistration();
      if (reg) await reg.update();
    } catch (e) {}
    bak();
  }

  /** Guncelleme yenilemesinden once acik olan sekme; bir kez okunur. */
  function oncekiSekme() {
    try {
      var s = sessionStorage.getItem("hk-surum-sekme") || "";
      sessionStorage.removeItem("hk-surum-sekme");
      return s;
    } catch (e) { return ""; }
  }

  function kur() {
    ["pointerdown", "keydown", "wheel", "touchmove", "input"].forEach(function (t) {
      document.addEventListener(t, function () { _sonDokunus = Date.now(); }, { capture: true, passive: true });
    });
    document.addEventListener("input", function (e) {
      var el = e.target;
      if (!el || !/^(INPUT|TEXTAREA)$/.test(el.tagName || "")) return;
      if (/^(checkbox|radio|range|search|file|date|month)$/.test(el.type) || /(^|-)(ara|search)(-|$)/.test(el.id)) return;
      _yazilanlar.add(el);
    }, true);
    document.addEventListener("visibilitychange", function () {
      var simdi = Date.now();
      if (document.hidden) { _gizlenme = simdi; return; }
      if (_gizlenme && simdi - _gizlenme >= UZUN_ARA_MS) { _sonDokunus = 0; _acilis = simdi; }
      else _sonDokunus = simdi;
      _gizlenme = 0;
      kontrol();
    });
    window.addEventListener("online", kontrol);
    navigator.serviceWorker.addEventListener("controllerchange", bak);
    setInterval(kontrol, ARALIK_MS);
    kontrol();
    try {
      var onceki = sessionStorage.getItem("hk-surum-onceki");
      sessionStorage.removeItem("hk-surum-onceki");
      if (onceki && onceki !== HK_VERSION_STR) {
        setTimeout(function () {
          if (_cubuk) return;
          cubukGoster("Uygulama g\u00fcncellendi: v" + HK_VERSION_STR, false);
          var c = _cubuk;
          setTimeout(function () { if (_cubuk === c) cubukKapat(); }, 4000);
        }, 1500);
      }
    } catch (e) {}
  }
  if ("serviceWorker" in navigator) kur();

  return { oncekiSekme: oncekiSekme };
})();
