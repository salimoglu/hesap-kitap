/* altin.js — Altınlarım: elimdekiler türüne göre, ötekiler durumuna göre; güncel gram fiyatı */
var AltinModule = (function () {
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
  var DURUMLAR = [
    { key: "elimde", label: "Elimde" },
    { key: "satildi", label: "Satıldı" },
    { key: "gunde", label: "Günde" },
    { key: "hediye", label: "Hediye" },
    { key: "elden", label: "Elden çıkarıldı" }
  ];
  var FIYAT_ADRESLERI = ["https://cdn.jsdelivr.net/npm/@fawazahmed0/currency-api@latest/v1/currencies/xau.json", "https://latest.currency-api.pages.dev/v1/currencies/xau.json"];
  var ONS_GRAM = 31.1034768, ARA_ESIK = 6;

  /* Kayıt: {id, tarih, altinTur, adet, gram, tlKarsiligi (ödenen), nasilAlindi, nerdeKullanildi, durum} */
  var _kayitlar = [], _uid = null, _nesil = 0, _ara = "";
  /* _fiyatDurum: "" | "bekle" | "hata" */
  var _gramTL = 0, _fiyatDurum = "";
  /* Ekranda açık duranlar; yeniden çizimde korunur */
  var _acik = {};
  /* Açık form: {id} */
  var _form = null, _modalKoruma = 0, _arkaBasildi = false;

  /* —— Yazım —— */
  function ondalik(n) { return Number(n || 0).toLocaleString("tr-TR", { minimumFractionDigits: 2, maximumFractionDigits: 2 }); }
  function para(n) { return ondalik(n) + " TL"; }
  /** Özet kutusunda kuruş yazılmaz */
  function lira(n) { return Math.round(n || 0).toLocaleString("tr-TR") + " TL"; }
  function sayi(n) { return Number(n || 0).toLocaleString("tr-TR", { maximumFractionDigits: 2 }); }
  function kucuk(s) { return String(s || "").trim().toLocaleLowerCase("tr-TR"); }
  function tarihYaz(t) { return t ? t.split("-").reverse().join(".") : ""; }
  function yuvarla(n) { return Math.round(n * 100) / 100; }
  function no(v) { return parseFloat(v) || 0; }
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
  function durumBul(key) { return DURUMLAR.find(function (x) { return x.key === key; }) || DURUMLAR[0]; }
  function elimdeMi(k) { return durumBul(k.durum).key === "elimde"; }
  function kusurlu(n) { return Math.abs(n - Math.round(n)) > 0.001; }
  function sikkeKati(gram) {
    return ["ceyrek", "yarim", "tam", "ata"].some(function (t) {
      var birim = turBul(t).gram, a = Math.round(gram / birim);
      return a >= 1 && Math.abs(a * birim - gram) <= 0.06;
    });
  }
  /** Adedi yazılmamış eski kayıt: gramdan tür ve adet */
  function gramdanBul(gram) {
    var en = null;
    ["ceyrek", "yarim", "tam", "ata", "gram"].forEach(function (t) {
      var birim = turBul(t).gram, adet = Math.round(gram / birim), fark = Math.abs(adet * birim - gram);
      if (adet < 1 || (fark > 0.06 && fark / gram > 0.02)) return;
      if (!en || fark < en.fark - 0.001 || (Math.abs(fark - en.fark) < 0.001 && birim > en.birim)) en = { tur: t, adet: adet, fark: fark, birim: birim };
    });
    return en || { tur: gram > 0 ? "bilezik" : "gram", adet: 1 };
  }
  function turTahmin(adet, gram) {
    var birim = gram / adet, en = TURLER.slice().sort(function (a, b) { return Math.abs(a.gram - birim) - Math.abs(b.gram - birim); })[0];
    return Math.abs(en.gram - birim) <= 0.2 ? en.key : "gram";
  }
  /** Eksik tür ve adedi tamamlar, küsuratlı gramı bilezik yapar. Değiştiyse true. */
  function duzelt(k) {
    var once = k.altinTur + "|" + k.adet, gram = no(k.gram);
    if (!(no(k.adet) > 0)) {
      var b = gramdanBul(gram);
      k.adet = b.adet;
      if (!turBul(k.altinTur)) k.altinTur = b.tur;
    }
    if (!turBul(k.altinTur)) k.altinTur = turTahmin(no(k.adet), gram || no(k.adet));
    if (k.altinTur === "gram" && gram > 0 && !sikkeKati(gram) && (kusurlu(gram) || (kusurlu(no(k.adet)) && Math.abs(no(k.adet) - gram) <= 0.06))) k.altinTur = "bilezik";
    if (k.altinTur === "bilezik" && gram > 0 && no(k.adet) !== 1) k.adet = 1;
    return once !== k.altinTur + "|" + k.adet;
  }
  function sirala() { _kayitlar.sort(function (a, b) { return String(b.tarih || "").localeCompare(String(a.tarih || "")); }); }
  function bul(id) { return _kayitlar.find(function (x) { return x.id === id; }); }
  function ad(k) { return k.altinTur === "bilezik" ? "Bilezik" : sayi(k.adet) + " × " + turBul(k.altinTur).label; }
  function topla(liste) {
    return liste.reduce(function (t, k) {
      t.adet += no(k.adet);
      t.gram += no(k.gram);
      t.odenen += no(k.tlKarsiligi);
      return t;
    }, { adet: 0, gram: 0, odenen: 0 });
  }

  /* —— Bulut —— */
  async function yukle() {
    if (!window._fbDb) return;
    var kim = hkYerelUid(), nesil = ++_nesil;
    if (kim !== _uid) {
      /* Başka hesabın kayıtları kalmaz */
      _uid = kim;
      _kayitlar = [];
      _ara = "";
      _gramTL = 0;
    }
    try {
      var v = await fbRtdbOku("altin_kayitlar");
      /* Beklerken kayıt yapıldıysa eski liste üstüne yazılmaz */
      if (nesil !== _nesil) return;
      _kayitlar = Object.values(v || {}).filter(function (k) { return k && typeof k === "object"; });
      sirala();
      if (_kayitlar.filter(duzelt).length) kaydet();
    } catch (e) {
      /* Okunamazsa eldeki kayıtlar kalır */
      console.error("[Altin] yukle", e);
    }
    try { _gramTL = (await fbAltinFiyatOku()) || _gramTL; } catch (e2) {}
  }
  async function kaydet() {
    _nesil++;
    if (!window._fbDb) return;
    var o = {};
    _kayitlar.forEach(function (x) { o[x.id] = x; });
    try { await fbRtdbRef("altin_kayitlar").set(o); } catch (e) { console.error("[Altin] kaydet", e); }
  }
  function kaydetVeCiz() {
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
        fbRtdbRef("altin_guncel_fiyat").set(yeni).catch(function (e) { console.error("[Altin] fiyat", e); });
      }
    }
    render();
    formYenile();
  }

  /* —— Ekran —— */
  function satirHtml(k) {
    var alt = [tarihYaz(k.tarih), k.nasilAlindi, k.nerdeKullanildi].filter(Boolean).join(" · ");
    return '<button type="button" class="al-taksit" data-is="kayit" data-id="' + hkEsc(k.id) + '" title="Düzenle"><span class="bk-kalem-ad"><b>' + hkEsc(ad(k)) + " <small>" + ondalik(k.gram) + " gr</small></b><span>" + hkEsc(alt) +
      '</span></span><span class="al-tutar"><span>' + para(k.tlKarsiligi) + '</span><span class="at-gr">' + (no(k.gram) > 0 ? para(no(k.tlKarsiligi) / no(k.gram)) + "/gr" : "") + "</span></span></button>";
  }
  function grupHtml(key, baslik, liste, elimde) {
    var t = topla(liste), acik = _ara || _acik[key];
    var alt = (elimde ? sayi(t.adet) + " adet" : liste.length + " kayıt") + " · " + ondalik(t.gram) + " gr" + (elimde && _gramTL > 0 ? " · bugün " + lira(t.gram * _gramTL) : "");
    return '<details class="bk-kalem" data-ac="' + key + '"' + (acik ? " open" : "") + '><summary><span class="bk-kalem-ad"><b>' + baslik + "</b><span>" + alt + '</span></span><span class="al-tutar">' + lira(t.odenen) +
      '</span></summary><div class="kr-ic">' + liste.map(satirHtml).join("") + "</div></details>";
  }
  /** Aramadaki her kelime kaydın bir yerinde geçmelidir: "çeyrek nakit" */
  function aranan(k) {
    var metin = kucuk([ad(k), durumBul(k.durum).label, tarihYaz(k.tarih), k.nasilAlindi, k.nerdeKullanildi].join(" "));
    return kucuk(_ara).split(/\s+/).every(function (s) { return metin.indexOf(s) >= 0; });
  }
  function listeHtml() {
    var liste = _ara ? _kayitlar.filter(aranan) : _kayitlar, elimde = liste.filter(elimdeMi), h = "";
    if (_ara) {
      var t = topla(liste);
      h += '<p class="bk-not at-bulunan">' + (liste.length ? "<b>" + liste.length + " kayıt</b> · " + ondalik(t.gram) + " gr · ödenen " + lira(t.odenen) + (_gramTL > 0 ? " · bugün " + lira(t.gram * _gramTL) : "") : "Aramaya uyan kayıt yok.") + "</p>";
    }
    h += '<section class="bk-kutu"><div class="bk-kutu-bas"><h3>Elimdekiler</h3><button type="button" class="bk-link" data-is="kayit">+ Altın</button></div>' +
      (TURLER.map(function (x) {
        var l = elimde.filter(function (k) { return k.altinTur === x.key; });
        return l.length ? grupHtml("t|" + x.key, x.label, l, true) : "";
      }).join("") || '<p class="bk-not">' + (_ara ? "Aramaya uyan yok." : "Elinizde altın yok.") + "</p>") + "</section>";
    var diger = DURUMLAR.slice(1).map(function (x) {
      var l = liste.filter(function (k) { return durumBul(k.durum) === x; });
      return l.length ? grupHtml("d|" + x.key, x.label, l) : "";
    }).join("");
    if (diger) h += '<section class="bk-kutu"><div class="bk-kutu-bas"><h3>Elimde olmayanlar</h3></div>' + diger + "</section>";
    return h;
  }
  function fiyatHtml() {
    var metin = _fiyatDurum === "bekle" && !_gramTL ? "…" : _gramTL > 0 ? ondalik(_gramTL) + " TL" : "Alınamadı";
    return '<button type="button" class="at-fiyat" data-is="fiyat" title="Fiyatı yenile"' + (_fiyatDurum === "bekle" ? " disabled" : "") + "><span>" + (_fiyatDurum === "hata" && _gramTL > 0 ? "Yenilenemedi" : "Gram fiyatı") +
      ' <i aria-hidden="true">↻</i></span><b>' + metin + "</b></button>";
  }
  function ekranHtml() {
    if (!_kayitlar.length) {
      return '<section class="bk-kutu ar-bos"><span aria-hidden="true">🥇</span><p>Altınlarınızı yazın, bugünkü değerini ve kârınızı görün.</p><button type="button" class="btn-primary" data-is="kayit">+ Altın</button></section>';
    }
    var t = topla(_kayitlar.filter(elimdeMi)), hepsi = topla(_kayitlar), deger = t.gram * _gramTL, kar = deger - t.odenen, arti = kar >= 0 ? "+" : "−";
    var h = '<section class="bk-kutu"><div class="al-ozet"><div><div class="bk-ozet-l">Elimdeki altın</div><div class="al-ozet-t at-altin"><span>' + ondalik(t.gram) + ' gr</span></div><div class="bk-ozet-l">' + sayi(t.adet) + " adet</div></div>" +
      '<div><div class="bk-ozet-l">Bugünkü değeri</div><div class="al-ozet-t"><span>' + (_gramTL > 0 ? lira(deger) : "—") + "</span></div>" +
      (_gramTL > 0 && t.odenen > 0 ? '<div class="bk-ozet-l ' + (kar >= 0 ? "at-kar" : "at-zarar") + '">' + arti + lira(Math.abs(kar)) + " (%" + Math.round(Math.abs(kar) / t.odenen * 100) + (kar >= 0 ? " kâr)" : " zarar)") + "</div>" : "") + "</div></div>" +
      '<div class="bk-uclu at-uclu"><div><span>Ödenen</span><b>' + lira(t.odenen) + "</b></div><div><span>Gram maliyeti</span><b>" + (t.gram > 0 ? ondalik(t.odenen / t.gram) + " TL" : "—") + "</b></div>" + fiyatHtml() + "</div></section>";
    if (_ara || _kayitlar.length > ARA_ESIK) {
      h += '<input type="search" id="at-ara" class="field-input al-ara" placeholder="Ara: çeyrek, nakit, 2025" aria-label="Altın kayıtlarında ara" autocomplete="off" value="' + hkEsc(_ara) + '"/>';
    }
    return h + '<div class="al-govde" id="at-liste">' + listeHtml() + "</div>" +
      '<p class="bk-not at-dip">Satırlardaki tutarlar ödediğiniz paradır. Bugüne kadar alınan: ' + sayi(hepsi.adet) + " adet · " + ondalik(hepsi.gram) + " gr · " + lira(hepsi.odenen) + (hepsi.gram > 0 ? " · gramı " + para(hepsi.odenen / hepsi.gram) : "") + "</p>";
  }

  function render() {
    var c = $("altin-container");
    if (!c) return;
    if (!$("at-ekran")) {
      c.innerHTML = '<div class="bk-wrap" id="at-ekran"></div>' +
        '<div class="bk-modal-overlay hidden" id="at-modal"><div class="modal-box" role="dialog" aria-labelledby="at-modal-baslik">' +
        '<div class="modal-header"><h2 class="modal-title" id="at-modal-baslik"></h2>' +
        '<button type="button" class="modal-close" data-is="kapat" aria-label="Kapat">&#10005;</button></div>' +
        '<div class="modal-body" id="at-modal-ic"></div><div class="modal-footer">' +
        '<button type="button" class="btn-danger" id="at-sil" data-is="sil">Sil</button>' +
        '<button type="button" class="btn-secondary" data-is="kapat">İptal</button>' +
        '<button type="button" class="btn-primary" data-is="kaydet">Kaydet</button></div></div></div>';
      bagla(c);
    }
    var e = $("at-ekran"), ust = e.scrollTop, eski = $("at-ara"), odak = eski && document.activeElement === eski, yer = odak ? eski.selectionStart : 0;
    e.innerHTML = ekranHtml();
    e.scrollTop = ust;
    /* Fiyat gelince aramada yazan kesilmesin */
    if (odak && $("at-ara")) {
      $("at-ara").focus({ preventScroll: true });
      $("at-ara").setSelectionRange(yer, yer);
    }
  }

  /* —— Form —— */
  function alan(id, etiket, ic) { return '<div class="field-group"><label class="field-label" for="' + id + '">' + etiket + "</label>" + ic + "</div>"; }
  function girdi(id, deger, ek) { return '<input id="' + id + '" class="field-input" value="' + hkEsc(deger) + '" autocomplete="off" ' + ek + "/>"; }
  function secim(id, liste, secili) {
    return '<select id="' + id + '" class="field-select">' + liste.map(function (x) {
      return '<option value="' + x.key + '"' + (x.key === secili ? " selected" : "") + ">" + x.label + "</option>";
    }).join("") + "</select>";
  }
  function virgullu(n) { return n ? String(n).replace(".", ",") : ""; }
  function oneriler(id, ozellik) {
    var m = {};
    _kayitlar.forEach(function (k) { var s = String(k[ozellik] || "").trim(); if (s && !m[kucuk(s)]) m[kucuk(s)] = s; });
    return '<datalist id="' + id + '">' + Object.keys(m).sort().map(function (x) { return '<option value="' + hkEsc(m[x]) + '"></option>'; }).join("") + "</datalist>";
  }
  function formAc(id) {
    var k = bul(id), m = $("at-modal"), f = { id: id };
    if (id && !k) return;
    _form = f;
    /* Geri al çubuğu Kaydet düğmesini örtmesin */
    hkGeriAlKapat();
    $("at-modal-baslik").textContent = k ? "Kaydı düzenle" : "Altın ekle";
    k = k || { altinTur: "gram", tarih: hkBugun(), durum: "elimde" };
    $("at-modal-ic").innerHTML =
      '<div class="tk-cift">' + alan("at-f-tur", "Tür", secim("at-f-tur", TURLER, k.altinTur)) +
      alan("at-f-miktar", '<span id="at-f-miktar-ad">Adet</span>', girdi("at-f-miktar", virgullu(k.altinTur === "bilezik" ? k.gram : k.adet), 'type="text" inputmode="decimal" placeholder="0"')) + "</div>" +
      '<div class="tk-cift">' + alan("at-f-tutar", "Ödenen (TL)", girdi("at-f-tutar", virgullu(k.tlKarsiligi), 'type="text" inputmode="decimal" placeholder="0,00"')) +
      alan("at-f-tarih", "Tarih", girdi("at-f-tarih", k.tarih, 'type="date"')) + "</div>" +
      '<p class="ar-yardim" id="at-f-bilgi"></p>' +
      '<div class="tk-cift">' + alan("at-f-nasil", "Nasıl alındı", girdi("at-f-nasil", k.nasilAlindi || "", 'type="text" maxlength="100" list="at-f-nasillar" placeholder="Nakit, kart"')) +
      alan("at-f-nerde", "Kullanım yeri", girdi("at-f-nerde", k.nerdeKullanildi || "", 'type="text" maxlength="100" list="at-f-nerdeler" placeholder="İsteğe bağlı"')) + "</div>" +
      alan("at-f-durum", "Durum", secim("at-f-durum", DURUMLAR, durumBul(k.durum).key)) +
      oneriler("at-f-nasillar", "nasilAlindi") + oneriler("at-f-nerdeler", "nerdeKullanildi") + '<p class="tk-hata" id="at-hata" role="alert"></p>';
    $("at-sil").classList.toggle("hidden", !id);
    formYenile();
    /* Açan dokunuş formun üstüne düşmesin */
    _modalKoruma = Date.now() + 450;
    m.classList.remove("hidden");
    m.style.pointerEvents = "none";
    setTimeout(function () {
      m.style.pointerEvents = "";
      if (_form === f && !id) $("at-f-miktar").focus();
    }, 350);
  }
  function formKapat() {
    _form = null;
    $("at-modal").classList.add("hidden");
  }
  function deger(id) { return $(id).value.trim(); }
  /** Formdaki tür, adet ve gram */
  function formMiktar() {
    var tur = turBul(deger("at-f-tur")), m = miktarOku(deger("at-f-miktar")), k = bul(_form.id);
    var bilezik = tur.key === "bilezik", o = { altinTur: tur.key, adet: bilezik ? 1 : m, gram: yuvarla(m * tur.gram) };
    /* Tür ve adet değişmediyse tartılmış gram korunur */
    if (k && !bilezik && k.altinTur === o.altinTur && no(k.adet) === m && no(k.gram) > 0) o.gram = no(k.gram);
    if (m > 0) duzelt(o);
    return o;
  }
  /** Miktarın altına gramı ve bugünkü değeri yazar */
  function formYenile() {
    if (!_form) return;
    var secili = turBul(deger("at-f-tur")), o = formMiktar(), odenen = tutarOku(deger("at-f-tutar"));
    $("at-f-miktar-ad").textContent = secili.key === "bilezik" ? "Gram" : "Adet";
    $("at-f-bilgi").textContent = !(o.gram > 0) ? (secili.key === "bilezik" ? "Bileziğin ağırlığını yazın." : secili.key === "gram" ? "Küsuratlı gram, bilezik olarak kaydedilir." : "1 " + kucuk(secili.label) + " = " + sayi(secili.gram) + " gr") :
      ondalik(o.gram) + " gr" + (_gramTL > 0 ? " · bugün " + lira(o.gram * _gramTL) : "") + (odenen > 0 ? " · gramı " + para(odenen / o.gram) : "") +
      (o.altinTur !== secili.key ? " · bilezik olarak kaydedilir" : "");
  }
  function hata(metin, id) {
    $("at-hata").textContent = metin;
    $(id).focus();
  }
  function formKaydet() {
    var id = _form.id;
    /* Form açıkken kayıt başka cihazdan silinmiş olabilir */
    if (id && !bul(id)) return formKapat();
    var k = Object.assign({ id: id || "alt" + Date.now() + "_" + Math.random().toString(36).substr(2, 5) }, formMiktar(), {
      tarih: deger("at-f-tarih"), tlKarsiligi: tutarOku(deger("at-f-tutar")), nasilAlindi: deger("at-f-nasil"), nerdeKullanildi: deger("at-f-nerde"), durum: deger("at-f-durum")
    });
    if (!(k.gram > 0)) return hata(k.altinTur === "bilezik" ? "Gramı yazın." : "Adet yazın.", "at-f-miktar");
    if (!(k.tlKarsiligi > 0)) return hata("Ödenen tutarı yazın.", "at-f-tutar");
    if (!k.tarih) return hata("Tarih seçin.", "at-f-tarih");
    if (id) _kayitlar[_kayitlar.indexOf(bul(id))] = k;
    else _kayitlar.push(k);
    sirala();
    _acik[elimdeMi(k) ? "t|" + k.altinTur : "d|" + k.durum] = true;
    formKapat();
    return kaydetVeCiz();
  }
  function formdanSil() {
    var k = bul(_form.id), sira = _kayitlar.indexOf(k);
    formKapat();
    if (!k) return;
    _kayitlar.splice(sira, 1);
    hkGeriAlGoster("Kayıt silindi", function () {
      hkGeriKoy(_kayitlar, k, sira);
      return kaydetVeCiz();
    });
    return kaydetVeCiz();
  }

  function tikla(e) {
    var b = e.target.closest("[data-is]");
    if (!b) return;
    var is = b.dataset.is;
    if (is === "kayit") formAc(b.dataset.id);
    else if (is === "fiyat") return fiyatCek();
    else if (is === "kapat") formKapat();
    else if (!_form) return;
    else if (is === "kaydet") return formKaydet();
    else if (is === "sil") return formdanSil();
  }
  function bagla(c) {
    var m = $("at-modal");
    c.addEventListener("click", tikla);
    /* toggle olayı yukarı çıkmaz, yakalama aşamasında dinlenir */
    c.addEventListener("toggle", function (e) {
      /* Arama grupları kendisi açar; o hatırlanmaz */
      if (e.target.dataset.ac && !_ara) _acik[e.target.dataset.ac] = e.target.open;
    }, true);
    c.addEventListener("input", function (e) {
      if (e.target.id !== "at-ara") return formYenile();
      _ara = e.target.value.trim() ? e.target.value : "";
      $("at-liste").innerHTML = listeHtml();
    });
    m.addEventListener("pointerdown", function (e) { _arkaBasildi = e.target === m; });
    m.addEventListener("click", function (e) {
      if (e.target === m && _arkaBasildi && Date.now() >= _modalKoruma) formKapat();
    });
    m.addEventListener("keydown", function (e) {
      if (e.key === "Escape") formKapat();
      /* Önerisi olan alanlarda Enter, öneriyi seçer */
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
