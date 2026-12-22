/* hk-butce.js — islemleri butce satirlarina dagitir (ekrandan bagimsiz hesap).
   Her kategori tek satira sayilir: once kullanicinin sectigi satir, yoksa addan tahmin.
   satirlar: [{ id, label, bolum, ozel }] — yalnizca gorunen satirlar. esle: { kategoriId: { id, satir } } */
var HK_BUTCE = (function () {
  "use strict";
  var SAYMA = "-"; /* kullanici "butceye sayma" dedi */

  function tipUygun(satir, tip) { return (satir.bolum === "gelir") === (tip === "gelir"); }

  /** Uygun satirin id'si; hicbiri uymuyorsa "" */
  function tahmin(grup, ad, tip, satirlar) {
    var g = hkFoldTr(grup), a = hkFoldTr(ad);
    var uygun = satirlar.filter(function (s) { return tipUygun(s, tip); });
    function var_(id) { return uygun.some(function (s) { return s.id === id && !s.ozel; }) ? id : ""; }
    function etiketle(ozel) {
      function bul(m) {
        var s = m && uygun.find(function (x) { return !!x.ozel === ozel && hkFoldTr(x.label) === m; });
        return s ? s.id : "";
      }
      return bul(a) || bul(g);
    }
    function ilk(metin, kurallar) {
      for (var i = 0; i < kurallar.length; i++) {
        if (kurallar[i][0].test(metin) && var_(kurallar[i][1])) return kurallar[i][1];
      }
      return "";
    }
    var id = etiketle(true);
    if (id) return id;
    if (tip === "gelir") {
      return ilk(a, [[/maas/, "maas"], [/^ek /, "ek_gelir"]]) || var_("diger_gelir");
    }
    if (hkIsBirikimGrup(grup)) {
      return ilk(a, [[/\bbes\b|emeklilik/, "bes"], [/fon|yatirim|hisse|borsa/, "fon"], [/altin/, "altin"], [/nakit/, "nakit"]]) ||
        var_("diger_birikim") || var_("diger");
    }
    id = etiketle(false);
    if (id) return id;
    if (/^(arac|araba|otomobil|oto)\b/.test(g)) {
      id = ilk(a, [[/yakit|mazot|benzin|motorin|lpg/, "mazot"], [/sigorta|kasko/, "arac_sig"], [/bakim|servis|tamir|lastik/, "arac_bakim"],
        [/muayene/, "arac_muay"], [/mtv|vergi/, "arac_mtv"]]);
      if (id) return id;
    }
    return ilk(g, [[/mutfak|iase|gida|market/, "mutfak"], [/fatura/, "faturalar"], [/abone/, "abonelikler"], [/saglik/, "saglik"],
        [/kredi kart/, "kk_ev"], [/cocuk/, "cocuk"], [/giyim/, "giyim"]]) ||
      ilk(a, [[/\bkira\b/, "kira"], [/fatura/, "faturalar"], [/abonelig|abonelik/, "abonelikler"], [/eglence|yemek/, "eglence"],
        [/cocuk/, "cocuk"], [/giyim/, "giyim"], [/kredi kart/, "kk_ev"]]) ||
      var_("diger");
  }

  function kurus(n) { return Math.round(n * 100) / 100; }

  /**
   * ay: "2026-12". Sonuc:
   *  satir: { satirId: tutar }, gelir/gider: ayin toplami, disi: hicbir satira girmeyen gider,
   *  kategoriler: [{ id (silinmisse null), grup, ad, tip, tutar, satir, oto, otoSatir }]
   */
  function dagit(islemler, kategoriler, esle, satirlar, ay) {
    var liste = [], tablo = {}, metinden = {};
    function koy(id, grup, ad, tip) {
      var oto = tahmin(grup, ad, tip, satirlar);
      var sec = id !== null && esle[id] ? esle[id].satir : "";
      var gecerli = sec === SAYMA || satirlar.some(function (s) { return s.id === sec && tipUygun(s, tip); });
      var k = { id: id, grup: grup, ad: ad, tip: tip, tutar: 0, satir: gecerli ? (sec === SAYMA ? "" : sec) : oto, sec: gecerli ? sec : "", otoSatir: oto };
      liste.push(k);
      return k;
    }
    kategoriler.forEach(function (k) {
      if (!k || k.id == null) return;
      tablo[HKKategori.normKey(k.grup + " - " + k.ad) + "|" + k.tip] = koy(k.id, k.grup, k.ad, k.tip);
    });
    function bul(metin, tip) {
      var on = metin + "|" + tip;
      if (metinden[on]) return metinden[on];
      var tam = HKKategori.resolve(metin, kategoriler), key = HKKategori.normKey(tam) + "|" + tip;
      if (!tablo[key]) {
        /* Silinmis kategorinin eski islemleri */
        var i = tam.indexOf(" - ");
        tablo[key] = koy(null, i < 0 ? "" : tam.slice(0, i), i < 0 ? tam : tam.slice(i + 3), tip);
      }
      return (metinden[on] = tablo[key]);
    }
    var s = { satir: {}, gelir: 0, gider: 0, disi: 0, kategoriler: liste };
    islemler.forEach(function (i) {
      if (!i || !i.tarih || String(i.tarih).slice(0, 7) !== ay) return;
      var t = parseFloat(i.tutar);
      if (!isFinite(t)) return;
      var tip = i.tip === "gelir" ? "gelir" : "gider";
      var k = bul(String(i.kategori || ""), tip);
      k.tutar = kurus(k.tutar + t);
      s[tip] = kurus(s[tip] + t);
      if (k.satir) s.satir[k.satir] = kurus((s.satir[k.satir] || 0) + t);
      else if (tip === "gider") s.disi = kurus(s.disi + t);
    });
    return s;
  }

  return { tahmin: tahmin, dagit: dagit, SAYMA: SAYMA };
})();
