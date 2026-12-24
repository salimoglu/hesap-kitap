/* cocugum.js — Çocuğum: çocuk çocuk takılan altınlar ve verilen paralar */
var CocugumModule = (function () {
  "use strict";
  var $ = function (id) { return document.getElementById(id); };
  /* Bilezik tartıyla yazılır: 1 adet, miktar gramdır */
  var TURLER = [
    { key: "gram", label: "Gram", gram: 1 },
    { key: "ceyrek", label: "Çeyrek", gram: 1.75 },
    { key: "yarim", label: "Yarım", gram: 3.5 },
    { key: "tam", label: "Tam", gram: 7 },
    { key: "ata", label: "Ata", gram: 7.2 },
    { key: "bilezik", label: "Bilezik", gram: 1 }
  ];
  var CINSLER = [{ key: "altin", label: "Altın" }, { key: "para", label: "Para" }];
  var CINSIYETLER = [{ key: "erkek", label: "👦 Erkek", simge: "👦" }, { key: "kiz", label: "👧 Kız", simge: "👧" }];
  var FIYAT_ADRESLERI = ["https://cdn.jsdelivr.net/npm/@fawazahmed0/currency-api@latest/v1/currencies/xau.json", "https://latest.currency-api.pages.dev/v1/currencies/xau.json"];
  var ONS_GRAM = 31.1034768, ARA_ESIK = 8, ILK_SATIR = 8, LS_KEY = "hk-cocugum";

  /* Kayıt: {id, kisi, tarih, cins: "altin" | "para", cocukId, eklendi} + altında {tur, adet, gram}, parada {tutar} */
  var _kayitlar = [], _cocuklar = [], _uid = null, _nesil = 0, _ara = "";
  /* _fiyatDurum: "" | "bekle" | "hata" */
  var _gramTL = 0, _fiyatDurum = "";
  /* Bütün satırları açılan çocuklar */
  var _tumu = {};
  /* Açık form: {tur: "hediye" | "cocuk", id, cid, secim} */
  var _form = null, _modalKoruma = 0, _arkaBasildi = false;

  /* —— Yazım —— */
  function ondalik(n) { return Number(n || 0).toLocaleString("tr-TR", { minimumFractionDigits: 2, maximumFractionDigits: 2 }); }
  /** Toplamlarda kuruş yazılmaz */
  function lira(n) { return Math.round(n || 0).toLocaleString("tr-TR") + " TL"; }
  /** Verilen para: kuruş varsa yazılır */
  function para(n) { return (n % 1 ? ondalik(n) : Number(n).toLocaleString("tr-TR")) + " TL"; }
  function sayi(n) { return Number(n || 0).toLocaleString("tr-TR", { maximumFractionDigits: 2 }); }
  function kucuk(s) { return String(s || "").trim().toLocaleLowerCase("tr-TR"); }
  function tarihYaz(t) { return t ? t.split("-").reverse().join(".") : ""; }
  function yuvarla(n) { return Math.round(n * 100) / 100; }
  function no(v) { return parseFloat(v) || 0; }
  function kimlik(on) { return on + Date.now() + "_" + Math.random().toString(36).substr(2, 5); }
  /** 1.500,50 / 1500.5 / 1.500 — Türkçe tutar yazımı. */
  function tutarOku(v) {
    var s = String(v || "").replace(/\s/g, "");
    if (s.lastIndexOf(",") > s.lastIndexOf(".")) s = s.replace(/\./g, "").replace(",", ".");
    else if (s.indexOf(",") >= 0) s = s.replace(/,/g, "");
    else if (/^\d{1,3}(\.\d{3})+$/.test(s)) s = s.replace(/\./g, "");
    var n = Number(s);
    return isFinite(n) ? yuvarla(n) : 0;
  }
  /** Miktarda nokta da virgül de ondalıktır: 9.90 = 9,90 */
  function miktarOku(v) {
    var n = Number(String(v || "").replace(/\s/g, "").replace(",", "."));
    return isFinite(n) ? n : 0;
  }

  /* —— Kayıt düzeni —— */
  function turBul(key) { return TURLER.find(function (x) { return x.key === key; }); }
  /** 3 × 7,2 = 21,6; kayan nokta artığı kalmaz */
  function gramYap(tur, miktar) { return Math.round(turBul(tur).gram * miktar * 1e4) / 1e4; }
  function bul(id) { return _kayitlar.find(function (x) { return x.id === id; }); }
  function cocukBul(id) { return _cocuklar.find(function (x) { return x.id === id; }); }
  function paraMi(k) { return k.cins === "para"; }
  function simge(c) { return CINSIYETLER[c.cinsiyet === "kiz" ? 1 : 0].simge; }
  /** Çocuğun hediyeleri; "" çocuğu belli olmayanlardır */
  function hediyeler(cid, liste) {
    return liste.filter(function (k) { return cid ? k.cocukId === cid : !cocukBul(k.cocukId); });
  }
  function ekSira(k) {
    var m = String(k.id || "").match(/^cg(\d+)/);
    return no(k.eklendi) || (m ? Number(m[1]) : 0);
  }
  function sirala() {
    /* Yeni tarih üstte, tarihsizler sonda */
    _kayitlar.sort(function (a, b) { return b.tarih.localeCompare(a.tarih) || ekSira(b) - ekSira(a); });
    _cocuklar.sort(function (a, b) { return a.ad.localeCompare(b.ad, "tr"); });
  }
  function kayitDuzelt(r, key) {
    if (!r || typeof r !== "object") return null;
    /* Eski düzende çocuklar da bu listedeydi */
    if ((r.ad || r.cinsiyet) && !r.kisi && !r.tarih && r.tutar == null && !r.tur && !r.cins) return null;
    var k = { id: r.id || key, kisi: String(r.kisi || ""), tarih: String(r.tarih || ""), cins: r.cins === "para" ? "para" : "altin", cocukId: r.cocukId || r.cocuk || "" };
    k.eklendi = ekSira({ id: k.id, eklendi: r.eklendi });
    if (paraMi(k)) k.tutar = no(r.tutar);
    else {
      k.tur = turBul(r.tur) ? r.tur : "ceyrek";
      k.adet = k.tur === "bilezik" ? 1 : no(r.adet) || 1;
      k.gram = k.tur === "bilezik" ? no(r.gram != null ? r.gram : r.adet) : gramYap(k.tur, k.adet);
    }
    return k;
  }
  function cocukDuzelt(r, key) {
    var ad = r && typeof r === "object" ? String(r.ad || r.isim || r.adSoyad || r.kisi || "").trim() : "";
    return ad ? { id: r.id || key, ad: ad.slice(0, 40), cinsiyet: (r.cinsiyet || r.gender) === "kiz" ? "kiz" : "erkek" } : null;
  }
  /** Buluttaki ya da cihazdaki liste veya nesne → düzgün kayıtlar */
  function listele(v, duzelt, on) {
    if (!v || typeof v !== "object") return [];
    return Object.keys(v).filter(function (key) { return ["cocuklar", "kayitlar", "v", "aktifCocukId"].indexOf(key) < 0; })
      .map(function (key) { return duzelt(v[key], Array.isArray(v) ? on + "-arr-" + key : key); }).filter(Boolean);
  }
  /** En eski düzende kayıtlar ve çocuklar tek nesnedeydi */
  function kayitListesi(v) { return listele(v && !Array.isArray(v) && (v.kayitlar || v.cocuklar) ? v.kayitlar : v, kayitDuzelt, "cg"); }
  function cocukListesi(v) { return listele(v, cocukDuzelt, "cc"); }

  function neYaz(k) {
    if (paraMi(k)) return para(k.tutar);
    if (k.tur === "bilezik") return "Bilezik " + sayi(k.gram) + " gr";
    return k.tur === "gram" ? sayi(k.gram) + " gr altın" : sayi(k.adet) + " × " + turBul(k.tur).label;
  }
  function topla(liste) {
    var t = { gram: 0, para: 0 };
    liste.forEach(function (k) { if (paraMi(k)) t.para += k.tutar; else t.gram += k.gram; });
    t.deger = t.gram * _gramTL + t.para;
    /* Altının fiyatı bilinmeden toplam yazılmaz */
    t.toplam = t.gram > 0 && !_gramTL ? "—" : lira(t.deger);
    t.ozet = [t.gram > 0 ? ondalik(t.gram) + " gr altın" : "", t.para > 0 ? lira(t.para) + " para" : ""].filter(Boolean).join(" · ");
    return t;
  }

  /* —— Bulut ve cihazdaki yedek —— */
  function yerelOku() {
    try { return JSON.parse(localStorage.getItem(hkYerelAnahtar(LS_KEY))) || {}; } catch (e) { return {}; }
  }
  function yerelYaz() {
    try { localStorage.setItem(hkYerelAnahtar(LS_KEY), JSON.stringify({ v: 2, kayitlar: _kayitlar, cocuklar: _cocuklar })); } catch (e) { console.warn("[Cocugum] yerel", e); }
  }
  async function yukle() {
    var kim = hkYerelUid(), nesil = ++_nesil, yerel = yerelOku(), v = null, c = null;
    if (kim !== _uid) {
      /* Başka hesabın kayıtları kalmaz */
      _uid = kim;
      _kayitlar = [];
      _cocuklar = [];
      _ara = "";
      _tumu = {};
      _gramTL = 0;
    }
    try {
      if (window._fbDb) {
        v = await fbRtdbOku("cocugum");
        c = await fbRtdbOku("cocugum_cocuklar");
      }
    } catch (e) {
      console.error("[Cocugum] yukle", e);
    }
    /* Beklerken kayıt yapıldıysa ya da hesap değiştiyse eski liste üstüne yazılmaz */
    if (nesil !== _nesil || hkYerelUid() !== kim) return;
    var kayitlar = kayitListesi(v), cocuklar = cocukListesi(c);
    if (!cocuklar.length && v) cocuklar = cocukListesi(v.cocuklar);
    /* Okunamayan bulut da boş görünür; cihazdaki yedek kullanılır */
    _kayitlar = kayitlar.length ? kayitlar : kayitListesi(yerel);
    _cocuklar = cocuklar.length ? cocuklar : cocukListesi(yerel.cocuklar);
    sirala();
    if (_kayitlar.length || _cocuklar.length) yerelYaz();
    try { _gramTL = (await fbAltinFiyatOku()) || _gramTL; } catch (e2) {}
  }
  function nesne(liste) {
    var o = {};
    liste.forEach(function (x) { o[x.id] = x; });
    return o;
  }
  async function kaydet() {
    _nesil++;
    yerelYaz();
    if (!window._fbDb) return;
    var kayitlar = nesne(_kayitlar), cocuklar = nesne(_cocuklar);
    try {
      await Promise.all([fbRtdbRef("cocugum").set(kayitlar), fbRtdbRef("cocugum_cocuklar").set(cocuklar)]);
    } catch (e) {
      console.error("[Cocugum] kaydet", e);
    }
  }
  function kaydetVeCiz() {
    sirala();
    render();
    return kaydet();
  }
  async function fiyatCek() {
    if (_fiyatDurum === "bekle") return;
    var kim = hkYerelUid(), yeni = 0, onceki = _gramTL;
    _fiyatDurum = "bekle";
    render();
    for (var i = 0; i < FIYAT_ADRESLERI.length && !yeni; i++) {
      try {
        var r = await fetch(FIYAT_ADRESLERI[i], { cache: "no-store" });
        var ons = r.ok ? parseFloat((await r.json()).xau.try) : 0;
        if (ons > 100) yeni = ons / ONS_GRAM;
      } catch (e) {}
    }
    _fiyatDurum = yeni ? "" : "hata";
    if (yeni) {
      _gramTL = yeni;
      fbAltinFiyatCacheYaz(yeni);
      /* Küçük oynamalar buluta yazılmaz */
      if (window._fbDb && hkYerelUid() === kim && (!onceki || Math.abs(yeni - onceki) > 50)) {
        fbRtdbRef("altin_guncel_fiyat").set(yeni).catch(function (e) { console.error("[Cocugum] fiyat", e); });
      }
    }
    render();
    formYenile();
  }

  /* —— Ekran —— */
  function satirHtml(k) {
    return '<button type="button" class="al-taksit" data-is="hediye" data-id="' + hkEsc(k.id) + '" title="Düzenle"><span class="bk-kalem-ad"><b>' + hkEsc(k.kisi || "—") + "</b><span>" + hkEsc(tarihYaz(k.tarih)) +
      '</span></span><span class="al-tutar"><span class="' + (paraMi(k) ? "cg-para" : "cg-altin") + '">' + neYaz(k) + "</span>" + (!paraMi(k) && _gramTL > 0 ? '<span class="at-gr">bugün ' + lira(k.gram * _gramTL) + "</span>" : "") + "</span></button>";
  }
  /** c yoksa çocuğu belli olmayan hediyeler */
  function cocukHtml(c, liste, tek) {
    var cid = c ? c.id : "", hepsi = _ara || _tumu[cid] || liste.length <= ILK_SATIR + 1, t = topla(liste);
    var alt = !liste.length ? "Henüz hediye yok" : tek ? liste.length + " hediye" : t.ozet;
    var ad = '<span class="ar-emoji" aria-hidden="true">' + (c ? simge(c) : "🎁") + '</span><span class="bk-kalem-ad"><b>' + (c ? hkEsc(c.ad) + ' <i aria-hidden="true">✎</i>' : "Çocuğu seçilmemiş") + "</b><span>" + alt + "</span></span>";
    var h = '<section class="bk-kutu"><div class="ar-bas">' + (c ? '<button type="button" class="cg-ad" data-is="cocuk" data-id="' + hkEsc(cid) + '" title="Çocuğu düzenle">' + ad + "</button>" : ad) +
      (tek || !liste.length ? "" : '<span class="al-tutar">' + t.toplam + "</span>") +
      (c ? '<button type="button" class="al-ekle" data-is="hediye" data-cid="' + hkEsc(cid) + '" title="Hediye ekle" aria-label="' + hkEsc(c.ad) + ': hediye ekle">+</button>' : "") + "</div>";
    if (liste.length) h += '<div class="kr-ic">' + (hepsi ? liste : liste.slice(0, ILK_SATIR)).map(satirHtml).join("") + "</div>";
    if (!hepsi) h += '<button type="button" class="bk-daha" data-is="tumu" data-cid="' + hkEsc(cid) + '">Tümünü göster (' + liste.length + ")</button>";
    return h + "</section>";
  }
  /** Aramadaki her kelime kaydın bir yerinde geçmelidir: "teyze çeyrek" */
  function aranan(k) {
    var c = cocukBul(k.cocukId), metin = kucuk([k.kisi, tarihYaz(k.tarih), neYaz(k), paraMi(k) ? "para" : "altın", c ? c.ad : ""].join(" "));
    return kucuk(_ara).split(/\s+/).every(function (s) { return metin.indexOf(s) >= 0; });
  }
  function listeHtml() {
    var liste = _ara ? _kayitlar.filter(aranan) : _kayitlar, h = "", sahipsiz = hediyeler("", liste);
    if (_ara) {
      var t = topla(liste);
      h += '<p class="bk-not at-bulunan">' + (liste.length ? "<b>" + liste.length + " hediye</b> · " + t.ozet + (t.gram > 0 && _gramTL > 0 ? " · toplam " + t.toplam : "") : "Aramaya uyan hediye yok.") + "</p>";
    }
    var tek = _cocuklar.length + (hediyeler("", _kayitlar).length ? 1 : 0) === 1;
    _cocuklar.forEach(function (c) {
      var l = hediyeler(c.id, liste);
      if (l.length || !_ara) h += cocukHtml(c, l, tek);
    });
    return h + (sahipsiz.length ? cocukHtml(null, sahipsiz, tek) : "");
  }
  function fiyatHtml() {
    var metin = _fiyatDurum === "bekle" && !_gramTL ? "…" : _gramTL > 0 ? ondalik(_gramTL) + " TL" : "Alınamadı";
    return '<button type="button" class="at-fiyat" data-is="fiyat" title="Fiyatı yenile"' + (_fiyatDurum === "bekle" ? " disabled" : "") + "><span>" + (_fiyatDurum === "hata" && _gramTL > 0 ? "Yenilenemedi" : "Gram fiyatı") +
      ' <i aria-hidden="true">↻</i></span><b>' + metin + "</b></button>";
  }
  function ekranHtml() {
    if (!_kayitlar.length && !_cocuklar.length) {
      return '<section class="bk-kutu ar-bos"><span aria-hidden="true">👶</span><p>Çocuğunuza takılan altınları ve verilen paraları kim, ne zaman, ne verdi diye yazın.</p><button type="button" class="btn-primary" data-is="cocuk">+ Çocuk ekle</button></section>';
    }
    var t = topla(_kayitlar), h = "";
    if (_kayitlar.length) {
      h += '<section class="bk-kutu"><div class="al-ozet"><div><div class="bk-ozet-l">Takılan altın</div><div class="al-ozet-t cg-altin"><span>' + ondalik(t.gram) + " gr</span></div>" +
        (_gramTL > 0 ? '<div class="bk-ozet-l">bugün ' + lira(t.gram * _gramTL) + "</div>" : "") + "</div>" +
        '<div><div class="bk-ozet-l">Verilen para</div><div class="al-ozet-t cg-para"><span>' + lira(t.para) + "</span></div></div></div>" +
        '<div class="bk-uclu at-uclu"><div><span>Toplam değeri</span><b>' + t.toplam + "</b></div><div><span>Hediye</span><b>" + _kayitlar.length + "</b></div>" + fiyatHtml() + "</div></section>";
    }
    if (_ara || _kayitlar.length > ARA_ESIK) {
      h += '<input type="search" id="cg-ara" class="field-input al-ara" placeholder="Ara: kişi, çeyrek, para, 2025" aria-label="Hediyelerde ara" autocomplete="off" value="' + hkEsc(_ara) + '"/>';
    }
    return h + '<div class="al-govde" id="cg-liste">' + listeHtml() + '</div><div class="cg-dip"><button type="button" class="bk-link" data-is="cocuk">+ Çocuk ekle</button></div>';
  }
  function render() {
    var c = $("cocugum-container");
    if (!c) return;
    if (!$("cg-ekran")) {
      c.innerHTML = '<div class="bk-wrap" id="cg-ekran"></div>' +
        '<div class="bk-modal-overlay hidden" id="cg-modal"><div class="modal-box" role="dialog" aria-labelledby="cg-modal-baslik">' +
        '<div class="modal-header"><h2 class="modal-title" id="cg-modal-baslik"></h2>' +
        '<button type="button" class="modal-close" data-is="kapat" aria-label="Kapat">&#10005;</button></div>' +
        '<div class="modal-body" id="cg-modal-ic"></div><div class="modal-footer">' +
        '<button type="button" class="btn-danger" id="cg-sil" data-is="sil">Sil</button>' +
        '<button type="button" class="btn-secondary" data-is="kapat">İptal</button>' +
        '<button type="button" class="btn-primary" data-is="kaydet">Kaydet</button></div></div></div>';
      bagla(c);
    }
    var e = $("cg-ekran"), ust = e.scrollTop, eski = $("cg-ara"), odak = eski && document.activeElement === eski, yer = odak ? eski.selectionStart : 0;
    e.innerHTML = ekranHtml();
    e.scrollTop = ust;
    /* Fiyat gelince aramada yazan kesilmesin */
    if (odak && $("cg-ara")) {
      $("cg-ara").focus({ preventScroll: true });
      $("cg-ara").setSelectionRange(yer, yer);
    }
  }

  /* —— Formlar —— */
  function alan(id, etiket, ic) { return '<div class="field-group"><label class="field-label" for="' + id + '">' + etiket + "</label>" + ic + "</div>"; }
  function girdi(id, deger, ek) { return '<input id="' + id + '" class="field-input" value="' + hkEsc(deger) + '" autocomplete="off" ' + ek + "/>"; }
  function secim(id, liste, secili) {
    return '<select id="' + id + '" class="field-select">' + liste.map(function (x) {
      return '<option value="' + hkEsc(x.key) + '"' + (x.key === secili ? " selected" : "") + ">" + hkEsc(x.label) + "</option>";
    }).join("") + "</select>";
  }
  function secenek(liste) {
    return '<div class="bk-sec al-sec">' + liste.map(function (x) { return '<button type="button" data-is="sec" data-deger="' + x.key + '">' + x.label + "</button>"; }).join("") + "</div>";
  }
  function virgullu(n) { return n ? String(n).replace(".", ",") : ""; }
  function hediyeFormu(f) {
    var k = bul(f.id) || { cocukId: f.cid, tur: "ceyrek", adet: 1, tarih: hkBugun() }, m = {}, h = "", cocuklar = _cocuklar.map(function (c) { return { key: c.id, label: simge(c) + " " + c.ad }; });
    f.secim = k.cins || "altin";
    _kayitlar.forEach(function (x) { if (x.kisi && !m[kucuk(x.kisi)]) m[kucuk(x.kisi)] = x.kisi; });
    /* Çocuğu belli olmayan kayıt kendiliğinden birine yazılmaz */
    if (!cocukBul(k.cocukId)) cocuklar.unshift({ key: "", label: "Seçilmedi" });
    if (cocuklar.length > 1) h += alan("cg-f-cocuk", "Çocuk", secim("cg-f-cocuk", cocuklar, k.cocukId));
    h += '<div class="tk-cift">' + alan("cg-f-kisi", "Kimden", girdi("cg-f-kisi", k.kisi || "", 'type="text" maxlength="80" list="cg-f-kisiler"')) +
      alan("cg-f-tarih", "Tarih", girdi("cg-f-tarih", k.tarih, 'type="date"')) + "</div>" + secenek(CINSLER) +
      '<div id="cg-f-altin"><div class="tk-cift">' + alan("cg-f-tur", "Tür", secim("cg-f-tur", TURLER, k.tur || "ceyrek")) +
      alan("cg-f-miktar", '<span id="cg-f-miktar-ad">Adet</span>', girdi("cg-f-miktar", virgullu(k.tur === "bilezik" ? k.gram : k.adet || 1), 'type="text" inputmode="decimal" placeholder="0"')) + "</div></div>" +
      '<div id="cg-f-para">' + alan("cg-f-tutar", "Tutar (TL)", girdi("cg-f-tutar", virgullu(k.tutar), 'type="text" inputmode="decimal" placeholder="0,00"')) + "</div>" +
      '<p class="ar-yardim" id="cg-f-bilgi"></p><datalist id="cg-f-kisiler">' + Object.keys(m).sort().map(function (x) { return '<option value="' + hkEsc(m[x]) + '"></option>'; }).join("") + "</datalist>";
    return { baslik: f.id ? "Hediyeyi düzenle" : "Hediye ekle", ic: h, odak: "cg-f-kisi" };
  }
  function cocukFormu(f) {
    var c = cocukBul(f.id) || {};
    f.secim = c.cinsiyet || "erkek";
    return { baslik: f.id ? "Çocuğu düzenle" : "Çocuk ekle", ic: alan("cg-f-ad", "Adı", girdi("cg-f-ad", c.ad || "", 'type="text" maxlength="40"')) + secenek(CINSIYETLER), odak: "cg-f-ad" };
  }
  function formAc(f) {
    if (f.id && !(f.tur === "cocuk" ? cocukBul(f.id) : bul(f.id))) return;
    _form = f;
    /* Geri al çubuğu Kaydet düğmesini örtmesin */
    hkGeriAlKapat();
    var o = f.tur === "cocuk" ? cocukFormu(f) : hediyeFormu(f), m = $("cg-modal");
    $("cg-modal-baslik").textContent = o.baslik;
    $("cg-modal-ic").innerHTML = o.ic + '<p class="tk-hata" id="cg-hata" role="alert"></p>';
    $("cg-sil").classList.toggle("hidden", !f.id);
    formYenile();
    /* Açan dokunuş formun üstüne düşmesin */
    _modalKoruma = Date.now() + 450;
    m.classList.remove("hidden");
    m.style.pointerEvents = "none";
    setTimeout(function () {
      m.style.pointerEvents = "";
      if (_form === f && !f.id) $(o.odak).focus();
    }, 350);
  }
  function formKapat() {
    _form = null;
    $("cg-modal").classList.add("hidden");
  }
  function deger(id) { return $(id).value.trim(); }
  /** Formdaki tür, adet ve gram */
  function formAltin() {
    var tur = turBul(deger("cg-f-tur")), m = miktarOku(deger("cg-f-miktar"));
    return { tur: tur.key, adet: tur.key === "bilezik" ? 1 : m, gram: gramYap(tur.key, m) };
  }
  /** Seçili düğmeyi, görünen alanları ve altın bilgisini yeniler */
  function formYenile() {
    if (!_form) return;
    $("cg-modal-ic").querySelectorAll('[data-is="sec"]').forEach(function (b) { b.setAttribute("aria-pressed", String(b.dataset.deger === _form.secim)); });
    if (_form.tur === "cocuk") return;
    var altin = _form.secim === "altin", o = formAltin();
    $("cg-f-altin").classList.toggle("hidden", !altin);
    $("cg-f-para").classList.toggle("hidden", altin);
    $("cg-f-miktar-ad").textContent = o.tur === "bilezik" ? "Gram" : "Adet";
    $("cg-f-bilgi").textContent = altin && o.gram > 0 ? ondalik(o.gram) + " gr" + (_gramTL > 0 ? " · bugün " + lira(o.gram * _gramTL) : "") : "";
  }
  function hata(metin, id) {
    $("cg-hata").textContent = metin;
    $(id).focus();
  }

  /* Kaydedenler form eksikse hatayı yazar ve true döndürmez */
  function hediyeKaydet(f) {
    var eski = bul(f.id), cid = $("cg-f-cocuk") ? deger("cg-f-cocuk") : eski ? eski.cocukId : f.cid;
    var k = { id: f.id || kimlik("cg"), kisi: deger("cg-f-kisi"), tarih: deger("cg-f-tarih"), cins: f.secim, cocukId: cid || "", eklendi: eski ? eski.eklendi : Date.now() };
    if (!k.kisi) return hata("Kimden geldiğini yazın.", "cg-f-kisi");
    if (!k.tarih) return hata("Tarih seçin.", "cg-f-tarih");
    if (paraMi(k)) {
      k.tutar = tutarOku(deger("cg-f-tutar"));
      if (!(k.tutar > 0)) return hata("Tutarı yazın.", "cg-f-tutar");
    } else {
      Object.assign(k, formAltin());
      if (!(k.gram > 0)) return hata(k.tur === "bilezik" ? "Gramı yazın." : "Adet yazın.", "cg-f-miktar");
    }
    if (eski) _kayitlar[_kayitlar.indexOf(eski)] = k;
    else _kayitlar.push(k);
    return true;
  }
  function cocukKaydet(f) {
    var ad = deger("cg-f-ad"), c = cocukBul(f.id);
    if (!ad) return hata("Adını yazın.", "cg-f-ad");
    if (!c) {
      c = { id: kimlik("cc") };
      /* İlk çocuk, çocuğu belli olmayan hediyeleri üstüne alır */
      if (!_cocuklar.length) _kayitlar.forEach(function (k) { k.cocukId = c.id; });
      _cocuklar.push(c);
    }
    c.ad = ad.slice(0, 40);
    c.cinsiyet = f.secim;
    return true;
  }
  function formKaydet() {
    var f = _form;
    /* Form açıkken kayıt başka cihazdan silinmiş olabilir */
    if (f.id && !(f.tur === "cocuk" ? cocukBul(f.id) : bul(f.id))) return formKapat();
    if ((f.tur === "cocuk" ? cocukKaydet : hediyeKaydet)(f) !== true) return;
    formKapat();
    return kaydetVeCiz();
  }
  function formdanSil() {
    var f = _form, c = f.tur === "cocuk" ? cocukBul(f.id) : null, giden = c ? hediyeler(c.id, _kayitlar) : [bul(f.id)].filter(Boolean);
    if (c && giden.length && !confirm(c.ad + " ve " + giden.length + " hediye kaydı silinsin mi?")) return;
    formKapat();
    if (!c && !giden.length) return;
    _kayitlar = _kayitlar.filter(function (k) { return giden.indexOf(k) < 0; });
    if (c) _cocuklar = _cocuklar.filter(function (x) { return x !== c; });
    hkGeriAlGoster(c ? "Çocuk silindi" : "Hediye silindi", function () {
      if (c) hkGeriKoy(_cocuklar, c, -1);
      giden.forEach(function (k) { hkGeriKoy(_kayitlar, k, -1); });
      return kaydetVeCiz();
    });
    return kaydetVeCiz();
  }

  function tikla(e) {
    var b = e.target.closest("[data-is]");
    if (!b) return;
    var is = b.dataset.is;
    if (is === "hediye" || is === "cocuk") formAc({ tur: is, id: b.dataset.id, cid: b.dataset.cid });
    else if (is === "tumu") { _tumu[b.dataset.cid] = true; render(); }
    else if (is === "fiyat") return fiyatCek();
    else if (is === "kapat") formKapat();
    else if (!_form) return;
    else if (is === "sec") { _form.secim = b.dataset.deger; formYenile(); }
    else if (is === "kaydet") return formKaydet();
    else if (is === "sil") return formdanSil();
  }
  function bagla(c) {
    var m = $("cg-modal");
    c.addEventListener("click", tikla);
    c.addEventListener("input", function (e) {
      if (e.target.id !== "cg-ara") return formYenile();
      _ara = e.target.value.trim() ? e.target.value : "";
      $("cg-liste").innerHTML = listeHtml();
    });
    m.addEventListener("pointerdown", function (e) { _arkaBasildi = e.target === m; });
    m.addEventListener("click", function (e) {
      if (e.target === m && _arkaBasildi && Date.now() >= _modalKoruma) formKapat();
    });
    m.addEventListener("keydown", function (e) {
      if (e.key === "Escape") formKapat();
      /* Önerisi olan alanda Enter, öneriyi seçer */
      else if (e.key === "Enter" && e.target.tagName === "INPUT" && !e.target.getAttribute("list")) { e.preventDefault(); formKaydet(); }
    });
  }

  async function init() {
    await yukle();
    render();
    /* Liste fiyatı beklemez */
    fiyatCek();
  }

  return { init: init };
})();
