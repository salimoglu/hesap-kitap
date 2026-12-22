/* yaklasan.js — onumuzdeki 30 gunun odemeleri: tekrarlayan giderler, kredi kartlari, borclar.
   Kart kayitlarinda yalnizca ay var; son odeme gunu burada secilir.
   Kayit: kart_gunleri/{id}: { id, kart, gun } */
var YaklasanModule = (function () {
  "use strict";
  var GUN = 30, _gunler = {}, _uid = "", _bagli = false;
  var $ = function (id) { return document.getElementById(id); };

  /* —— Hesap —— */
  function gunNo(t) { var p = t.split("-").map(Number); return Math.round(Date.UTC(p[0], p[1] - 1, p[2]) / 864e5); }
  /** Ayni kartin farkli yazimlari tek kart sayilir; Firebase anahtarinda nokta olamaz */
  function kartNo(ad) { return encodeURIComponent(String(ad || "").trim().toLocaleLowerCase("tr-TR")).replace(/\./g, "%2E"); }
  /** Borcun tarihi, kaydedildigi gunden sonraysa odeme gunudur; degilse borcun alindigi gundur */
  function vadeMi(b, bugun) {
    if (!b.tarih) return false;
    var m = /^a(\d{12,14})_/.exec(b.id || "");
    if (!m) return b.tarih >= bugun;
    var d = new Date(Number(m[1]));
    return b.tarih > d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
  }

  /** v: { bugun, tekrarlar, kartlar: {ay: [{ad, tutar}]}, gunler, borclar } */
  function hesapla(v) {
    var T = TekrarModule, l = [], bugun = v.bugun, b0 = gunNo(bugun), buAy = bugun.slice(0, 7);
    var aylar = [buAy, T.ayEkle(buAy, 1), T.ayEkle(buAy, 2)];
    function kalan(t) { return gunNo(t) - b0; }
    /* Gunu belli olmayanlar: bu ay, ay bitmek uzereyse sonraki ay da */
    function aySirasi(ay) { return ay <= buAy || kalan(ay + "-01") <= 7; }

    v.tekrarlar.forEach(function (t) {
      if (t.tip === "gelir") return;
      aylar.forEach(function (ay) {
        var tarih = T.gunTarihi(ay, t.gun), k = kalan(tarih);
        /* Gunu gelenler "Gunu gelen islemler" kutusunda */
        if (ay >= t.baslangic && k > 0 && k <= GUN && !(t.islenen && t.islenen[ay])) l.push({ tur: "tekrar", ad: t.ad, tarih: tarih, tutar: t.tutar, sembol: "TL" });
      });
    });

    aylar.forEach(function (ay) {
      var top = {};
      (v.kartlar[ay] || []).forEach(function (k) {
        var no = kartNo(k.ad);
        if (!top[no]) top[no] = { ad: k.ad, tutar: 0 };
        top[no].tutar += k.tutar;
      });
      Object.keys(top).forEach(function (no) {
        var tutar = Math.round(top[no].tutar * 100) / 100, gun = v.gunler[no] ? v.gunler[no].gun : 0;
        var tarih = gun ? T.gunTarihi(ay, gun) : "", k = gun ? kalan(tarih) : 0;
        if (tutar > 0 && (gun ? k >= 0 && k <= GUN : aySirasi(ay))) l.push({ tur: "kart", ad: top[no].ad, tarih: tarih, ay: ay, gun: gun, tutar: tutar, sembol: "TL" });
      });
    });

    v.borclar.forEach(function (b) {
      var ad = b.kisi + (b.aciklama ? " · " + b.aciklama : "");
      if (b.tip !== "taksit") {
        if (vadeMi(b, bugun) && kalan(b.tarih) <= GUN) l.push({ tur: "borc", ad: ad, tarih: b.tarih, tutar: b.tutar, sembol: b.sembol, altin: b.altin });
        return;
      }
      /* Odenmemis eski taksitler tek satirda toplanir */
      var eski = b.plan.filter(function (t) { return !t.odendi && t.ay < buAy; });
      if (eski.length) l.push({
        tur: "borc", ad: ad, tarih: "", ay: eski[0].ay, gecikti: true, adet: eski.length, sembol: b.sembol,
        tutar: Math.round(eski.reduce(function (s, t) { return s + t.tutar; }, 0) * 100) / 100
      });
      b.plan.forEach(function (t) {
        if (!t.odendi && t.ay >= buAy && aySirasi(t.ay)) l.push({ tur: "borc", ad: ad, tarih: "", ay: t.ay, tutar: t.tutar, sembol: b.sembol });
      });
    });

    l.forEach(function (x) {
      x.kalan = x.tarih ? kalan(x.tarih) : null;
      if (x.kalan !== null && x.kalan < 0) x.gecikti = true;
      x.sira = x.tarih || T.gunTarihi(x.ay, 31);
    });
    return l.sort(function (a, b) { return (b.gecikti ? 1 : 0) - (a.gecikti ? 1 : 0) || (a.sira < b.sira ? -1 : a.sira > b.sira ? 1 : 0); });
  }

  /** "18.400,00 TL · 100,00 $" */
  function toplam(l) {
    var m = {};
    l.forEach(function (x) { if (!x.altin) m[x.sembol] = (m[x.sembol] || 0) + x.tutar; });
    return Object.keys(m).sort(function (a, b) { return (b === "TL") - (a === "TL"); }).map(function (s) { return para(m[s]) + " " + s; }).join(" · ");
  }
  function neZaman(x, bugun) {
    if (x.kalan === null) return x.gecikti ? (x.adet > 1 ? x.adet + " taksit gecikti" : "Taksit gecikti") : x.ay === bugun.slice(0, 7) ? "Bu ay" : "Gelecek ay";
    if (x.kalan < 0) return -x.kalan + " gün geçti";
    return x.kalan === 0 ? "Bugün" : x.kalan === 1 ? "Yarın" : x.kalan + " gün sonra";
  }

  /* —— Ekran —— */
  function para(n) { return Number(n || 0).toLocaleString("tr-TR", { minimumFractionDigits: 2, maximumFractionDigits: 2 }); }
  function acikMi() { try { return localStorage.getItem(hkYerelAnahtar("hk-yaklasan-acik")) === "1"; } catch (e) { return false; } }

  function gunSecHtml(x) {
    var h = '<select class="yk-gun" data-kart="' + hkEsc(x.ad) + '" aria-label="' + hkEsc(x.ad) + ' son ödeme günü"><option value="">Gün seç</option>';
    for (var i = 1; i <= 31; i++) h += '<option value="' + i + '"' + (i === x.gun ? " selected" : "") + ">Ayın " + i + "'" + ek(i) + "</option>";
    return h + "</select>";
  }
  function ek(n) {
    if (n === 10 || n === 30) return "u";
    if (n === 20) return "si";
    return ["", "i", "si", "ü", "ü", "i", "sı", "si", "i", "u"][n % 10];
  }

  function ciz(zorla) {
    var c = $("yaklasan-odemeler");
    if (!c || !_uid || _uid !== hkYerelUid()) return;
    /* Gun secilirken liste elden gitmesin */
    if (zorla !== true && document.activeElement && document.activeElement.classList.contains("yk-gun")) return;
    var bugun = hkBugun(), kartlar = {}, l;
    try {
      for (var i = 0; i < 3; i++) { var ay = TekrarModule.ayEkle(bugun.slice(0, 7), i); kartlar[ay] = KrediModule.ayKartlar(ay); }
      l = hesapla({ bugun: bugun, tekrarlar: TekrarModule.liste(), kartlar: kartlar, gunler: _gunler, borclar: AlacaklarModule.acikBorclar() });
    } catch (e) { console.error("[Yaklasan]", e); l = []; }
    c.classList.toggle("hidden", !l.length);
    if (!l.length) { c.innerHTML = ""; return; }
    var acik = acikMi(), eski = c.querySelector(".yk-liste"), kaydirma = eski ? eski.scrollTop : 0;
    c.innerHTML = '<button type="button" class="yk-bas" aria-expanded="' + acik + '"><span class="yk-ok" aria-hidden="true">' + (acik ? "▾" : "▸") + "</span>" +
      '<span class="yk-bilgi"><b>Yaklaşan ödemeler (' + l.length + ")</b><span" + (!acik && l[0].gecikti ? ' class="yk-gecikti"' : "") + ">" +
      (acik ? "Önümüzdeki " + GUN + " gün" : hkEsc(neZaman(l[0], bugun) + ": " + l[0].ad)) + "</span></span>" +
      '<span class="yk-toplam">' + toplam(l) + "</span></button>" +
      (!acik ? "" : '<div class="yk-liste">' + l.map(function (x) {
        return '<div class="yk-satir"><button type="button" class="yk-git" data-tur="' + x.tur + '"><span class="yk-bilgi"><b>' + hkEsc(x.ad) + "</b><span" +
          (x.gecikti ? ' class="yk-gecikti"' : "") + ">" + neZaman(x, bugun) + (x.tarih ? " · " + x.tarih.split("-").reverse().join(".") : "") + "</span></span></button>" +
          (x.tur === "kart" ? gunSecHtml(x) : "") +
          '<span class="yk-tutar">' + (x.altin ? hkEsc(x.altin) : para(x.tutar) + " " + x.sembol) + "</span></div>";
      }).join("") + "</div>");
    if (acik) c.querySelector(".yk-liste").scrollTop = kaydirma;
  }

  async function gunKaydet(kart, gun) {
    var no = kartNo(kart);
    if (gun) _gunler[no] = { id: no, kart: kart, gun: gun };
    else delete _gunler[no];
    ciz(true);
    try { await fbRtdbRef("kart_gunleri").set(_gunler); } catch (e) { console.error("[Yaklasan] kaydet", e); }
  }

  function bagla() {
    var c = $("yaklasan-odemeler");
    if (_bagli || !c) return;
    _bagli = true;
    c.addEventListener("click", function (e) {
      if (e.target.closest(".yk-bas")) {
        try { localStorage.setItem(hkYerelAnahtar("hk-yaklasan-acik"), acikMi() ? "0" : "1"); } catch (er) {}
        ciz(true);
        c.querySelector(".yk-bas").focus({ preventScroll: true });
        return;
      }
      var g = e.target.closest(".yk-git");
      if (!g) return;
      if (g.dataset.tur === "tekrar") $("tekrar-ac").click();
      else window.hkSekmeAc(g.dataset.tur === "kart" ? "kredi" : "alacaklar");
    });
    c.addEventListener("change", function (e) {
      if (e.target.classList.contains("yk-gun")) gunKaydet(e.target.dataset.kart, Number(e.target.value));
    });
  }

  /** Diger moduller verisini yukledikten sonra cagrilir */
  async function init() {
    if (!window._fbDb) return;
    bagla();
    var uid = hkYerelUid();
    try {
      var v = await fbRtdbOku("kart_gunleri"), o = {};
      if (hkYerelUid() !== uid) return;
      Object.keys(v || {}).forEach(function (k) { if (v[k] && v[k].gun >= 1 && v[k].gun <= 31) o[k] = v[k]; });
      _gunler = o;
    } catch (e) { console.error("[Yaklasan] yukle", e); }
    _uid = uid;
    ciz();
  }

  return { init: init, ciz: ciz, hesapla: hesapla, kartNo: kartNo, vadeMi: vadeMi, neZaman: neZaman, toplam: toplam };
})();
