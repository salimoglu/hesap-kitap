/* hk-kuyruk.js — buluta gidecek yazmalari cihazda saklar.
   Internet yokken girilen kayit, uygulama kapansa da kaybolmaz; sonraki giriste gonderilir.

   Her yol icin tek bekleyen tutulur: { v: yeni deger, b: degisiklikten onceki bulut degeri, n: damga }
   b yoksa bulut hali bilinmiyordur; o zaman yalnizca ekleme/guncelleme yapilir, silme yapilmaz.
   Gonderirken uc yonlu birlestirme yapilir: baska cihazda bu arada eklenen kayitlar korunur. */
var HK_KUYRUK = (function () {
  var ON_EK = "hk-bekleyen|";
  var INTERNET_YOK = "\u0130nternet yok";
  var _taban = {};      /* yol -> son bilinen bulut degeri (null = bos) */
  var _bellek = {};     /* localStorage yazilamazsa yedek */
  var _gonderen = {};   /* anahtar -> suren gonderim */
  var _sayac = 0;

  function kopya(v) { return v === undefined || v === null ? null : JSON.parse(JSON.stringify(v)); }
  function yok(v) { return v === undefined || v === null; }
  function nesneMi(v) { return !!v && typeof v === "object" && !Array.isArray(v); }

  /** RTDB bos nesne/dizi ve null saklamaz; karsilastirma da onlari yok sayar. */
  function sade(v) {
    if (yok(v)) return null;
    if (typeof v !== "object") return v;
    var o = {}, dolu = false;
    Object.keys(v).sort().forEach(function (k) {
      var x = sade(v[k]);
      if (x !== null) { o[k] = x; dolu = true; }
    });
    return dolu ? o : null;
  }
  function esit(a, b) { return JSON.stringify(sade(a)) === JSON.stringify(sade(b)); }

  function ogeId(x) {
    if (typeof x === "string") return "s:" + x;
    return nesneMi(x) && !yok(x.id) && x.id !== "" ? "i:" + x.id : null;
  }
  /** Diziyi id -> oge tablosuna cevirir; id'siz veya tekrarli ogede null. */
  function diziTablo(v) {
    var t = {}, ok = true;
    (yok(v) ? [] : Array.isArray(v) ? v : Object.keys(v).map(function (k) { return v[k]; })).forEach(function (x) {
      if (yok(x)) return;
      var id = ogeId(x);
      if (id === null || Object.prototype.hasOwnProperty.call(t, id)) ok = false;
      else t[id] = x;
    });
    return ok ? t : null;
  }

  /** taban -> yeni degisikligini, buluttaki guncel degere uygular. */
  function birlestir(taban, yeni, bulut) {
    if (esit(taban, yeni)) return yok(bulut) ? null : bulut;
    if (yok(yeni) || yok(bulut) || esit(taban, bulut)) return yok(yeni) ? null : yeni;
    if (typeof yeni !== "object" || typeof bulut !== "object") return yeni;
    if (Array.isArray(yeni)) {
      var t = diziTablo(taban), y = diziTablo(yeni), c = diziTablo(bulut);
      if (!y || !c) return yeni;
      t = t || {};
      var liste = [];
      Object.keys(y).concat(Object.keys(c).filter(function (k) { return !(k in y); })).forEach(function (k) {
        var x = birlestir(t[k], y[k], c[k]);
        if (!yok(x)) liste.push(x);
      });
      return liste;
    }
    var tb = nesneMi(taban) || Array.isArray(taban) ? taban : {};
    var sonuc = {};
    Object.keys(yeni).concat(Object.keys(bulut).filter(function (k) { return !(k in yeni); })).forEach(function (k) {
      var x = birlestir(tb[k], yeni[k], bulut[k]);
      if (!yok(x)) sonuc[k] = x;
    });
    return sonuc;
  }

  function uidAl() {
    var u = fbMevcutKullanici();
    return u && !u.isAnonymous ? u.uid : "";
  }
  function anahtar(uid, yol) { return ON_EK + uid + "|" + yol; }
  function oku(key) {
    try {
      var s = localStorage.getItem(key);
      if (s) return JSON.parse(s);
    } catch (e) {}
    return _bellek[key] || null;
  }
  function yaz(key, kayit) {
    try {
      localStorage.setItem(key, JSON.stringify(kayit));
      delete _bellek[key];
    } catch (e) {
      try { localStorage.removeItem(key); } catch (e2) {}
      _bellek[key] = kayit;
      console.warn("[HK] Bekleyen kayit cihaza yazilamadi:", e);
    }
  }
  function sil(key) {
    try { localStorage.removeItem(key); } catch (e) {}
    delete _bellek[key];
  }
  function yollar(uid) {
    var on = anahtar(uid, ""), l = Object.keys(_bellek);
    try { for (var i = 0; i < localStorage.length; i++) l.push(localStorage.key(i)); } catch (e) {}
    return l.filter(function (k, n) { return k && k.indexOf(on) === 0 && l.indexOf(k) === n; })
      .map(function (k) { return k.slice(on.length); });
  }

  /** Bunlarin cihazda kendi deposu var (db.js). */
  function kopyasiz(yol) { return yol === "islemler" || yol === "kategoriler"; }
  function cevrimdisiMi() { return typeof navigator !== "undefined" && navigator.onLine === false; }

  /** Ust bardaki bulut isaretinin yaninda bekleyen sayisini gosterir. */
  function goster() {
    var el = document.getElementById("sync-durum");
    var uid = uidAl();
    if (!el || !uid) return;
    var n = yollar(uid).length;
    if (n) {
      el.textContent = "\u2191" + n;
      el.title = n + " de\u011fi\u015fiklik cihazda sakl\u0131, internet gelince g\u00f6nderilecek";
    } else if (cevrimdisiMi()) {
      el.textContent = INTERNET_YOK;
      el.title = "Cihazdaki son veriler g\u00f6steriliyor";
    } else if (el.textContent.charAt(0) === "\u2191" || el.textContent === INTERNET_YOK) {
      el.textContent = "\u2713";
      el.title = "Bulut senkron";
    }
  }

  function bekle(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }
  function kaliciHata(e) {
    return !!(e && (e.hkGecersiz || /permission[_ ]denied/i.test(String(e.code || "") + " " + String(e.message || ""))));
  }

  function buluta(uid, yol, kayit) {
    try {
      var ref = window._fbDb.ref("users/" + uid + "/" + yol);
      /* Tek kayit yolu (islemler/123): son yazan gecerli */
      if (yol.indexOf("/") >= 0) return yok(kayit.v) ? ref.remove() : ref.set(kayit.v);
      return ref.transaction(function (bulut) { return birlestir(kayit.b, kayit.v, bulut); }, undefined, false);
    } catch (e) {
      e.hkGecersiz = true;
      return Promise.reject(e);
    }
  }

  async function gonderDongu(uid, yol, key) {
    var deneme = 0;
    for (;;) {
      var k = oku(key), cevap;
      if (!k || uidAl() !== uid) return;
      try {
        cevap = await buluta(uid, yol, k);
      } catch (e) {
        if (kaliciHata(e)) throw e;
        /* Baglanti koptu: kayit cihazda durur, birlestirme tekrar edilebilir */
        await bekle(Math.min(30000, 1000 * Math.pow(2, deneme++)));
        continue;
      }
      deneme = 0;
      var son = oku(key);
      if (yol.indexOf("/") < 0 && !kopyasiz(yol)) {
        hkBulutKopyaYaz(uid, yol, cevap && cevap.snapshot ? cevap.snapshot.val() : k.v);
      }
      if (!son || son.n === k.n) {
        if (yol.indexOf("/") < 0) _taban[yol] = kopya((son || k).v);
        sil(key);
        delete _gonderen[key];
        return;
      }
      /* Gonderim surerken yeni degisiklik geldi */
      son.b = birlestir(k.b, k.v, son.b);
      yaz(key, son);
    }
  }

  function gonder(uid, yol) {
    var key = anahtar(uid, yol);
    if (!_gonderen[key]) {
      var is = gonderDongu(uid, yol, key).finally(function () {
        if (_gonderen[key] === is) delete _gonderen[key];
        goster();
      });
      _gonderen[key] = is;
    }
    return _gonderen[key];
  }

  /**
   * Once cihaza, sonra buluta yazar. Internet yoksa ekran beklemesin:
   * kayit cihazda guvende oldugu icin kisa sure sonra tamam sayilir.
   */
  function kaydet(yol, deger) {
    var uid = uidAl();
    var key = anahtar(uid, yol);
    var eski = oku(key);
    var v = kopya(deger);
    /* Listeyi bosaltmak yalnizca bu cihazin bildigi kayitlari siler */
    if (v === null && yol.indexOf("/") < 0) v = {};
    var kayit = { v: v, n: Date.now() + "_" + (++_sayac) };
    if (eski) { if (eski.b !== undefined) kayit.b = eski.b; }
    else if (_taban[yol] !== undefined) kayit.b = _taban[yol];
    yaz(key, kayit);
    var is = gonder(uid, yol);
    is.catch(function () {});
    return Promise.race([is, bekle(cevrimdisiMi() ? 0 : 2500).then(goster)]);
  }

  /** Buluttan okunan degere bekleyenleri ekler. bulut undefined ise okuma basarisizdir. */
  function okunan(yol, bulut) {
    var key = anahtar(uidAl(), yol);
    var k = oku(key);
    if (bulut === undefined) {
      delete _taban[yol];
      return k ? kopya(k.v) : null;
    }
    _taban[yol] = kopya(bulut);
    if (!k) return bulut;
    k.v = kopya(birlestir(k.b, k.v, bulut));
    k.b = kopya(bulut);
    yaz(key, k);
    return kopya(k.v);
  }

  /** islemler: tek tek bekleyen kayitlari listeye uygular. */
  function altKayitlariUygula(yol, bulut) {
    var uid = uidAl(), o = Object.assign({}, bulut || {});
    yollar(uid).forEach(function (y) {
      if (y.indexOf(yol + "/") !== 0) return;
      var k = oku(anahtar(uid, y)), id = y.slice(yol.length + 1);
      if (!k) return;
      if (yok(k.v)) delete o[id];
      else o[id] = k.v;
    });
    return o;
  }

  function hepsiniGonder() {
    var uid = uidAl();
    if (!uid || !window._fbDb) return;
    yollar(uid).forEach(function (y) {
      gonder(uid, y).catch(function (e) { console.warn("[HK] Gonderilemedi:", y, e && (e.code || e.message)); });
    });
    goster();
  }

  return {
    kaydet: kaydet,
    okunan: okunan,
    okunduMu: function (yol) { return _taban[yol] !== undefined; },
    altKayitlariUygula: altKayitlariUygula,
    hepsiniGonder: hepsiniGonder,
    bekleyen: function () { return yollar(uidAl()).length; },
    /* Cihaza yazilamamis kayit var: sayfa yenilenirse kaybolur */
    yalnizBellekte: function () { return Object.keys(_bellek).length > 0; },
    goster: goster,
    kopyasiz: kopyasiz,
    cevrimdisiMi: cevrimdisiMi,
    birlestir: birlestir
  };
})();
