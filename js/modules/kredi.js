/* kredi.js — Kredi kartları: ay ay ödemeler, taksitler, düzenli ödemeler ve abonelik listesi */
var KrediModule = (function () {
  "use strict";
  var $ = function (id) { return document.getElementById(id); };
  var AYLAR = ["Ocak", "Şubat", "Mart", "Nisan", "Mayıs", "Haziran", "Temmuz", "Ağustos", "Eylül", "Ekim", "Kasım", "Aralık"];
  var TIPLER = [{ key: "taksit", label: "Alışveriş" }, { key: "duzenli", label: "Her ay ödenen" }];
  var PERIYOTLAR = [{ key: "aylik", label: "Aylık" }, { key: "yillik", label: "Yıllık" }];

  /* Harcama: {id, tip, kart, aciklama, tutar, basTarih: "2026-12", taksit, devam, olusturma}
     taksit: tutar toplamdır. duzenli: tutar aylıktır; devam ise bitişi yoktur, değilse taksit ay sayısıdır. */
  var _harcamalar = [], _kartlar = [], _abonelikler = [];
  var _uid = null, _nesil = 0, _yuklendi = false;
  /* Ekrandaki ay; boşsa içinde bulunulan ay */
  var _ay = "";
  /* Ekranda açık duranlar; yeniden çizimde korunur */
  var _acik = {};
  /* Açık form: {tur: "harcama" | "abonelik", id, secili} */
  var _form = null, _modalKoruma = 0, _arkaBasildi = false;

  /* —— Yazım —— */
  function para(n) { return Number(n || 0).toLocaleString("tr-TR", { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + " TL"; }
  function kucuk(s) { return String(s || "").trim().toLocaleLowerCase("tr-TR"); }
  function uid(on) { return on + Date.now() + "_" + Math.random().toString(36).substr(2, 5); }
  function yuvarla(n) { return Math.round(n * 100) / 100; }
  function ayNo(ay) { var p = String(ay || "").split("-"); return Number(p[0]) * 12 + Number(p[1]) - 1; }
  function ayEkle(ay, n) {
    var t = ayNo(ay) + n;
    return Math.floor(t / 12) + "-" + String(t % 12 + 1).padStart(2, "0");
  }
  function ayYaz(ay) { var t = ayNo(ay); return AYLAR[t % 12] + " " + Math.floor(t / 12); }
  function gorunenAy() { return _ay || hkBugun().slice(0, 7); }
  /** 1.500,50 / 1500.5 / 1.500 — Türkçe tutar yazımı. */
  function tutarOku(v) {
    var s = String(v || "").replace(/\s/g, "");
    if (s.lastIndexOf(",") > s.lastIndexOf(".")) s = s.replace(/\./g, "").replace(",", ".");
    else if (s.indexOf(",") >= 0) s = s.replace(/,/g, "");
    else if (/^\d{1,3}(\.\d{3})+$/.test(s)) s = s.replace(/\./g, "");
    var n = Number(s);
    return isFinite(n) ? yuvarla(n) : 0;
  }

  /* —— Hesap —— */
  function duzenliMi(h) { return h.tip === "duzenli"; }
  function adet(h) { return duzenliMi(h) && h.devam ? Infinity : Math.max(1, parseInt(h.taksit, 10) || 1); }
  function sonAy(h) { return ayEkle(h.basTarih, adet(h) - 1); }
  function tutari(h) { return parseFloat(h.tutar) || 0; }
  /** Harcamanın o aydaki ödemesi: {tutar, no}; ödeme yoksa null */
  function ayPayi(h, ay) {
    var i = ayNo(ay) - ayNo(h.basTarih);
    if (!(i >= 0 && i < adet(h))) return null;
    return { tutar: duzenliMi(h) ? tutari(h) : hkTaksitPaylari(h.tutar, adet(h))[i], no: i + 1 };
  }
  /** O ay ve sonrasında ödenecek tutar. Bitişi olmayan ödemenin yalnız o ayı sayılır. */
  function kalan(h, ay) {
    var i = Math.max(0, ayNo(ay) - ayNo(h.basTarih)), pay = ayPayi(h, ay);
    if (adet(h) === Infinity) return pay ? pay.tutar : 0;
    if (duzenliMi(h)) return tutari(h) * Math.max(0, adet(h) - i);
    return hkTaksitPaylari(h.tutar, adet(h)).slice(i).reduce(function (s, x) { return s + x; }, 0);
  }
  /** Ekleme anı: kayıtlı zaman, yoksa id içindeki zaman damgası */
  function zaman(h) {
    var m = /^k(\d+)/.exec(h.id || "");
    return Number(h.olusturma) || (m ? Number(m[1]) : 0);
  }
  /** Ay ve sonrasında ödemesi olan kartlar, ada göre; büyük/küçük harf farkı aynı karttır */
  function kartGruplari(ay) {
    var m = {};
    _harcamalar.forEach(function (h) {
      var pay = ayPayi(h, ay), sonra = ayNo(h.basTarih) > ayNo(ay);
      if (!pay && !sonra) return;
      var ad = String(h.kart || "").trim() || "Kart", key = kucuk(ad);
      var g = m[key] || (m[key] = { key: key, ad: ad, ay: 0, kalan: 0, satirlar: [] });
      g.ay = yuvarla(g.ay + (pay ? pay.tutar : 0));
      g.kalan = yuvarla(g.kalan + kalan(h, ay));
      g.satirlar.push({ h: h, pay: pay });
    });
    return Object.keys(m).map(function (key) {
      /* Bu ay ödenenler önce; içlerinde ekleme sırası */
      m[key].satirlar.sort(function (a, b) { return !a.pay - !b.pay || zaman(a.h) - zaman(b.h); });
      return m[key];
    }).sort(function (a, b) { return a.ad.localeCompare(b.ad, "tr"); });
  }
  function bul(liste, id) { return liste.find(function (x) { return x.id === id; }); }

  /* —— Bulut —— */
  function abonelikNorm(x) {
    var sirket = String((x && (x.sirket || x.ad)) || "").trim(), tutar = Number(x && x.tutar);
    if (!sirket || !(tutar > 0) || !isFinite(tutar)) return null;
    return { id: String(x.id || uid("ab")), sirket: sirket, tutar: yuvarla(tutar), periyot: x.periyot === "yillik" ? "yillik" : "aylik", olusturma: Number(x.olusturma) || 0 };
  }
  async function yukle() {
    if (!window._fbDb) return;
    var kim = hkYerelUid(), nesil = ++_nesil;
    if (kim !== _uid) {
      /* Başka hesabın kayıtları kalmaz */
      _uid = kim;
      _harcamalar = [];
      _kartlar = [];
      _abonelikler = [];
      _ay = "";
      _yuklendi = false;
    }
    try {
      var v = await Promise.all([fbRtdbOku("kredi_harcamalar"), fbRtdbOku("kredi_kartlar"), fbRtdbOku("kredi_abonelikler")]);
      /* Beklerken kayıt yapıldıysa eski liste üstüne yazılmaz */
      if (nesil !== _nesil) return;
      _harcamalar = Object.values(v[0] || {}).filter(function (h) { return h && typeof h === "object"; });
      _kartlar = hkMetinDizisi(v[1]);
      _abonelikler = Object.values(v[2] || {}).map(abonelikNorm).filter(Boolean).sort(function (a, b) { return a.olusturma - b.olusturma; });
      _yuklendi = true;
    } catch (e) {
      /* Okunamazsa eldeki kayıtlar kalır */
      console.error("[Kredi] yukle", e);
    }
  }
  async function yaz(yol, deger) {
    _nesil++;
    if (!window._fbDb) return;
    try { await fbRtdbRef(yol).set(deger); } catch (e) { console.error("[Kredi] kaydet", yol, e); }
  }
  function nesne(liste) {
    var o = {};
    liste.forEach(function (x) { o[x.id] = x; });
    return o;
  }
  function harcamalariKaydet() {
    render();
    return yaz("kredi_harcamalar", nesne(_harcamalar));
  }
  function abonelikleriKaydet() {
    render();
    return yaz("kredi_abonelikler", nesne(_abonelikler));
  }

  /* —— Ekran —— */
  function dugme(is, metin, sinif) { return '<button type="button" class="' + sinif + '" data-is="' + is + '">' + metin + "</button>"; }
  function satir(is, id, ad, alt, tutar, sinif) {
    return '<button type="button" class="al-taksit' + (sinif || "") + '" data-is="' + is + '" data-id="' + hkEsc(id) + '" title="Düzenle"><span class="bk-kalem-ad"><b>' + hkEsc(ad) +
      "</b><span>" + alt + '</span></span><span class="al-tutar">' + tutar + "</span></button>";
  }
  function acilir(key, acik, ad, alt, tutar, ic) {
    return '<details class="bk-kalem" data-ac="' + hkEsc(key) + '"' + (acik ? " open" : "") + '><summary><span class="bk-kalem-ad"><b>' + hkEsc(ad) + "</b><span>" + alt +
      '</span></span><span class="al-tutar">' + tutar + '</span></summary><div class="kr-ic">' + ic + "</div></details>";
  }

  function harcamaHtml(x) {
    var h = x.h, n = adet(h), alt;
    if (!x.pay) alt = ayYaz(h.basTarih) + " ayında başlar" + (n > 1 && n < Infinity ? " · " + n + (duzenliMi(h) ? " ay" : " taksit") : "");
    else if (n === Infinity) alt = "Her ay";
    else if (n === 1) alt = duzenliMi(h) ? "Bir ay" : "Tek çekim";
    else alt = x.pay.no + "/" + n + (duzenliMi(h) ? " ay" : " taksit") + (x.pay.no === n ? " · son" : " · son " + ayYaz(sonAy(h)));
    return satir("harcama", h.id, h.aciklama || "Harcama", alt, para(x.pay ? x.pay.tutar : ayPayi(h, h.basTarih).tutar), x.pay ? "" : " al-bitti");
  }
  function kartHtml(g, tek) {
    var n = g.satirlar.filter(function (x) { return x.pay; }).length;
    var alt = (n ? n + " ödeme" : "Ödeme yok") + (g.kalan > g.ay ? " · kalan " + para(g.kalan) : "");
    return acilir(g.key, _acik[g.key] === undefined ? tek : _acik[g.key], g.ad, alt, para(g.ay), g.satirlar.map(harcamaHtml).join(""));
  }
  function abonelikHtml() {
    var top = hkAbonelikToplam(_abonelikler), key = "|abonelik";
    var h = '<section class="bk-kutu"><div class="bk-kutu-bas"><h3>Abonelikler</h3>' + dugme("abonelik", "+ Abonelik", "bk-link") + "</div>";
    if (!_abonelikler.length) return h + '<p class="bk-not">Aboneliklerinizi yazın, aylık ve yıllık toplamını görün. Kart borcuna eklenmez.</p></section>';
    return h + acilir(key, _acik[key], _abonelikler.length + " abonelik", "Aylık toplam · yılda " + para(top.yillik), para(top.aylik), _abonelikler.map(function (k) {
      var d = hkAbonelikDonusum(k.tutar, k.periyot);
      return satir("abonelik", k.id, k.sirket, k.periyot === "yillik" ? "Yılda bir " + para(k.tutar) : "Yılda " + para(d.yillik), para(d.aylik));
    }).join("") + '<p class="kr-not">Tutarlar aylıktır. Kart borcuna eklenmez.</p>') + "</section>";
  }

  function ekranHtml() {
    if (!_harcamalar.length && !_abonelikler.length) {
      return '<section class="bk-kutu ar-bos"><span aria-hidden="true">💳</span><p>Kart harcamalarınızı yazın, hangi ay ne kadar ödeyeceğinizi görün.</p><div class="al-bos-btn">' +
        dugme("harcama", "+ Harcama", "btn-primary") + dugme("abonelik", "+ Abonelik", "btn-primary") + "</div></section>";
    }
    var ay = gorunenAy(), buAy = ay === hkBugun().slice(0, 7), l = kartGruplari(ay);
    function topla(alan) { return para(l.reduce(function (s, g) { return s + g[alan]; }, 0)); }
    return '<section class="bk-kutu"><div class="kr-ay"><button type="button" data-is="ay" data-n="-1" aria-label="Önceki ay">‹</button><div><b>' + ayYaz(ay) + "</b>" +
      (buAy ? "" : dugme("bugun", "Bu aya dön", "bk-link")) + '</div><button type="button" data-is="ay" data-n="1" aria-label="Sonraki ay">›</button></div>' +
      '<div class="al-ozet"><div class="al-borc"><div class="bk-ozet-l">' + (buAy ? "Bu ay ödenecek" : "O ay ödenecek") + '</div><div class="al-ozet-t"><span>' + topla("ay") + "</span></div></div>" +
      '<div><div class="bk-ozet-l">Kalan borç</div><div class="al-ozet-t"><span>' + topla("kalan") + "</span></div></div></div></section>" +
      '<div class="al-govde"><section class="bk-kutu"><div class="bk-kutu-bas"><h3>Kartlar</h3>' + dugme("harcama", "+ Harcama", "bk-link") + "</div>" +
      (l.map(function (g) { return kartHtml(g, l.length === 1); }).join("") || '<p class="bk-not">' + ayYaz(ay) + " için ödeme yok.</p>") + "</section>" + abonelikHtml() + "</div>";
  }

  function render() {
    var c = $("kredi-container");
    if (!c) return;
    if (!$("kr-ekran")) {
      c.innerHTML = '<div class="bk-wrap" id="kr-ekran"></div>' +
        '<div class="bk-modal-overlay hidden" id="kr-modal"><div class="modal-box" role="dialog" aria-labelledby="kr-modal-baslik">' +
        '<div class="modal-header"><h2 class="modal-title" id="kr-modal-baslik"></h2>' +
        '<button type="button" class="modal-close" data-is="kapat" aria-label="Kapat">&#10005;</button></div>' +
        '<div class="modal-body" id="kr-modal-ic"></div><div class="modal-footer">' +
        '<button type="button" class="btn-danger" id="kr-sil" data-is="sil">Sil</button>' +
        '<button type="button" class="btn-secondary" data-is="kapat">İptal</button>' +
        '<button type="button" class="btn-primary" data-is="kaydet">Kaydet</button></div></div></div>';
      bagla(c);
    }
    var e = $("kr-ekran"), ust = e.scrollTop;
    e.innerHTML = ekranHtml();
    e.scrollTop = ust;
  }

  /* —— Formlar —— */
  function alan(id, etiket, deger, ek) {
    return '<div class="field-group"><label class="field-label" for="' + id + '">' + etiket + '</label><input id="' + id + '" class="field-input" value="' + hkEsc(deger) + '" autocomplete="off" ' + ek + "/></div>";
  }
  function secenek(liste) {
    return '<div class="bk-sec al-sec">' + liste.map(function (x) {
      return '<button type="button" data-is="sec" data-deger="' + x.key + '">' + x.label + "</button>";
    }).join("") + "</div>";
  }
  function virgullu(n) { return n ? String(n).replace(".", ",") : ""; }
  /** Görünen aydan önce başlamış düzenli ödeme: değişiklik ve silme geçmiş aylara dokunmaz */
  function gecmisiVar(h) { return duzenliMi(h) && ayNo(h.basTarih) < ayNo(gorunenAy()); }

  function harcamaFormu(f) {
    var h = bul(_harcamalar, f.id), ay = gorunenAy(), adlar = {};
    _harcamalar.map(function (x) { return x.kart; }).concat(_kartlar).forEach(function (k) { if (k && !adlar[kucuk(k)]) adlar[kucuk(k)] = String(k).trim(); });
    var liste = Object.keys(adlar).map(function (k) { return adlar[k]; });
    f.secili = h && duzenliMi(h) ? "duzenli" : "taksit";
    var bas = h ? (gecmisiVar(h) ? ay : h.basTarih) : ay;
    var sayi = !h ? 1 : adet(h) === Infinity ? "" : adet(h) - (ayNo(bas) - ayNo(h.basTarih));
    var ic = secenek(TIPLER) +
      '<div class="tk-cift">' + alan("kr-f-kart", "Kart", h ? h.kart : liste.length === 1 ? liste[0] : "", 'type="text" maxlength="40" list="kr-f-kartlar" placeholder="Garanti"') +
      alan("kr-f-aciklama", "Açıklama", h ? h.aciklama : "", 'type="text" maxlength="100" placeholder="Market"') + "</div>" +
      '<datalist id="kr-f-kartlar">' + liste.map(function (k) { return '<option value="' + hkEsc(k) + '"></option>'; }).join("") + "</datalist>" +
      alan("kr-f-tutar", '<span data-tip="taksit">Toplam tutar (TL)</span><span data-tip="duzenli">Aylık tutar (TL)</span>', virgullu(h && h.tutar), 'type="text" inputmode="decimal" placeholder="0,00"') +
      '<div class="tk-cift"><div data-tip="taksit">' + alan("kr-f-taksit", "Taksit sayısı", f.secili === "taksit" ? sayi : 1, 'type="text" inputmode="numeric" maxlength="3"') + "</div>" +
      '<div data-tip="duzenli">' + alan("kr-f-sure", "Kaç ay", f.secili === "duzenli" ? sayi : "", 'type="text" inputmode="numeric" maxlength="3" placeholder="Süresiz"') + "</div>" +
      alan("kr-f-ay", "İlk ödeme ayı", bas, 'type="month"') + "</div>";
    return { baslik: h ? "Harcamayı düzenle" : "Yeni harcama", ic: ic, sil: !h ? "" : gecmisiVar(h) ? "Bitir" : "Sil", odak: h ? "" : liste.length === 1 ? "kr-f-aciklama" : "kr-f-kart" };
  }
  function abonelikFormu(f) {
    var k = bul(_abonelikler, f.id);
    f.secili = k ? k.periyot : "aylik";
    return {
      baslik: k ? "Aboneliği düzenle" : "Yeni abonelik",
      ic: secenek(PERIYOTLAR) + '<div class="tk-cift">' + alan("kr-f-sirket", "Şirket", k ? k.sirket : "", 'type="text" maxlength="80" placeholder="Netflix"') +
        alan("kr-f-tutar", '<span data-tip="aylik">Aylık tutar (TL)</span><span data-tip="yillik">Yıllık tutar (TL)</span>', virgullu(k && k.tutar), 'type="text" inputmode="decimal" placeholder="0,00"') + "</div>",
      sil: k ? "Sil" : "", odak: k ? "" : "kr-f-sirket"
    };
  }

  function deger(id) { return $(id).value.trim(); }
  /** 1–360 arası tam sayı; değilse 0 */
  function sayiOku(id) {
    var n = Number(deger(id));
    return n % 1 === 0 && n >= 1 && n <= 360 ? n : 0;
  }
  function bilgiMetni(f) {
    var tutar = tutarOku(deger("kr-f-tutar"));
    if (f.tur === "abonelik") {
      if (!(tutar > 0)) return "Yalnız kayıttır, kart borcuna eklenmez.";
      var d = hkAbonelikDonusum(tutar, f.secili);
      return f.secili === "yillik" ? "Ayda " + para(d.aylik) : "Yılda " + para(d.yillik);
    }
    var ay = deger("kr-f-ay") || gorunenAy(), n, h = bul(_harcamalar, f.id), metin;
    if (f.secili === "taksit") {
      n = sayiOku("kr-f-taksit");
      if (!(tutar > 0) || !n) return "Tek çekim için taksit sayısını 1 bırakın.";
      return n === 1 ? "Tek çekim · " + ayYaz(ay) : n + " × " + para(hkTaksitPaylari(tutar, n)[0]) + " · son taksit " + ayYaz(ayEkle(ay, n - 1));
    }
    n = sayiOku("kr-f-sure");
    metin = n ? "Son ödeme " + ayYaz(ayEkle(ay, n - 1)) + "." : "Kaç ay boş kalırsa siz bitirene kadar her ay yazılır.";
    if (h && gecmisiVar(h)) metin += " Önceki aylar değişmez. Bitir derseniz " + ayYaz(gorunenAy()) + " ve sonrası silinir.";
    return metin;
  }
  /** Seçili türün alanlarını gösterir, altına hesabı yazar. */
  function formYenile() {
    var f = _form;
    if (!f) return;
    $("kr-modal-ic").querySelectorAll("[data-tip]").forEach(function (e) { e.classList.toggle("hidden", e.dataset.tip !== f.secili); });
    $("kr-modal-ic").querySelectorAll(".al-sec button").forEach(function (b) { b.setAttribute("aria-pressed", String(b.dataset.deger === f.secili)); });
    $("kr-f-bilgi").textContent = bilgiMetni(f);
  }

  function formAc(f) {
    if (f.id && !bul(f.tur === "harcama" ? _harcamalar : _abonelikler, f.id)) return;
    _form = f;
    /* Geri al çubuğu Kaydet düğmesini örtmesin */
    hkGeriAlKapat();
    var o = (f.tur === "harcama" ? harcamaFormu : abonelikFormu)(f), m = $("kr-modal");
    $("kr-modal-baslik").textContent = o.baslik;
    $("kr-modal-ic").innerHTML = o.ic + '<p class="ar-yardim" id="kr-f-bilgi"></p><p class="tk-hata" id="kr-hata" role="alert"></p>';
    $("kr-sil").textContent = o.sil;
    $("kr-sil").classList.toggle("hidden", !o.sil);
    formYenile();
    /* Açan dokunuş formun üstüne düşmesin */
    _modalKoruma = Date.now() + 450;
    m.classList.remove("hidden");
    m.style.pointerEvents = "none";
    setTimeout(function () {
      m.style.pointerEvents = "";
      if (_form === f && o.odak) $(o.odak).focus();
    }, 350);
  }
  function formKapat() {
    _form = null;
    $("kr-modal").classList.add("hidden");
  }
  function hata(metin, id) {
    $("kr-hata").textContent = metin;
    $(id).focus();
  }

  /** Düzenli ödemeyi verilen aydan önce bitirir */
  function oncesindeBitir(h, ay) {
    h.taksit = Math.min(adet(h), ayNo(ay) - ayNo(h.basTarih));
    h.devam = false;
  }
  function harcamaKaydet(f) {
    var k = { id: uid("k"), tip: f.secili, kart: deger("kr-f-kart"), aciklama: deger("kr-f-aciklama"), tutar: tutarOku(deger("kr-f-tutar")), basTarih: deger("kr-f-ay"), olusturma: Date.now() };
    if (!k.kart) return hata("Kart yazın.", "kr-f-kart");
    if (!k.aciklama) return hata("Açıklama yazın.", "kr-f-aciklama");
    if (!(k.tutar > 0)) return hata("Tutar yazın.", "kr-f-tutar");
    if (f.secili === "taksit") {
      k.taksit = sayiOku("kr-f-taksit");
      if (!k.taksit) return hata("Taksit sayısını yazın.", "kr-f-taksit");
    } else {
      k.devam = !deger("kr-f-sure");
      if (!k.devam) k.taksit = sayiOku("kr-f-sure");
      if (!k.devam && !k.taksit) return hata("Ay sayısını yazın ya da boş bırakın.", "kr-f-sure");
    }
    if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(k.basTarih)) return hata("Ayı yıl-ay olarak yazın (2027-01).", "kr-f-ay");

    var sira = _harcamalar.findIndex(function (x) { return x.id === f.id; }), eski = _harcamalar[sira];
    if (eski && duzenliMi(eski) && ayNo(eski.basTarih) < ayNo(k.basTarih)) {
      var ayniSon = adet(eski) === Infinity ? k.devam : !k.devam && sonAy(eski) === sonAy(k);
      if (duzenliMi(k) && kucuk(k.kart) === kucuk(eski.kart) && k.tutar === tutari(eski) && ayniSon) {
        /* Yalnız açıklama değişti; ikinci kayda gerek yok */
        eski.aciklama = k.aciklama;
      } else {
        /* Geçmiş aylar eski kayıtta kalır */
        oncesindeBitir(eski, k.basTarih);
        _harcamalar.push(k);
      }
    } else if (eski) {
      k.id = eski.id;
      if (eski.olusturma) k.olusturma = eski.olusturma;
      else delete k.olusturma;
      _harcamalar[sira] = k;
    } else _harcamalar.push(k);

    /* Ödemeleri görünen aydan önce bitmişse kaydın ayına gidilir */
    if (adet(k) !== Infinity && ayNo(sonAy(k)) < ayNo(gorunenAy())) _ay = k.basTarih;
    _acik[kucuk(k.kart)] = true;
    if (!_kartlar.some(function (x) { return kucuk(x) === kucuk(k.kart); })) {
      _kartlar.push(k.kart);
      yaz("kredi_kartlar", _kartlar);
    }
    return harcamalariKaydet();
  }
  function abonelikKaydet(f) {
    var sirket = deger("kr-f-sirket"), tutar = tutarOku(deger("kr-f-tutar")), eski = bul(_abonelikler, f.id);
    if (!sirket) return hata("Şirket yazın.", "kr-f-sirket");
    if (!(tutar > 0)) return hata("Tutar yazın.", "kr-f-tutar");
    if (eski) Object.assign(eski, { sirket: sirket, tutar: tutar, periyot: f.secili });
    else _abonelikler.push({ id: uid("ab"), sirket: sirket, tutar: tutar, periyot: f.secili, olusturma: Date.now() });
    _acik["|abonelik"] = true;
    return abonelikleriKaydet();
  }
  function formKaydet() {
    var f = _form, harcama = f.tur === "harcama";
    /* Form açıkken kayıt başka cihazdan silinmiş olabilir */
    if (f.id && !bul(harcama ? _harcamalar : _abonelikler, f.id)) return formKapat();
    /* Kaydedenler form eksikse hatayı yazar ve bir şey döndürmez */
    var is = (harcama ? harcamaKaydet : abonelikKaydet)(f);
    if (is) formKapat();
    return is;
  }

  function formdanSil() {
    var f = _form, harcama = f.tur === "harcama", kaydet = harcama ? harcamalariKaydet : abonelikleriKaydet;
    var liste = harcama ? _harcamalar : _abonelikler, k = bul(liste, f.id), sira = liste.indexOf(k);
    formKapat();
    if (!k) return;
    var onceki = Object.assign({}, k), bitir = harcama && gecmisiVar(k);
    if (bitir) oncesindeBitir(k, gorunenAy());
    else liste.splice(sira, 1);
    hkGeriAlGoster(bitir ? "Ödeme bitirildi" : harcama ? "Harcama silindi" : "Abonelik silindi", function () {
      /* Liste bu arada yenilenmiş olabilir */
      var l = harcama ? _harcamalar : _abonelikler, i = l.findIndex(function (x) { return x.id === onceki.id; });
      if (i >= 0) l[i] = onceki;
      else hkGeriKoy(l, onceki, sira);
      return kaydet();
    });
    return kaydet();
  }

  function tikla(e) {
    var b = e.target.closest("[data-is]");
    if (!b) return;
    var is = b.dataset.is;
    if (is === "harcama" || is === "abonelik") formAc({ tur: is, id: b.dataset.id });
    else if (is === "ay" || is === "bugun") {
      var ay = is === "ay" ? ayEkle(gorunenAy(), Number(b.dataset.n)) : "";
      _ay = ay === hkBugun().slice(0, 7) ? "" : ay;
      render();
    }
    else if (is === "kapat") formKapat();
    else if (!_form) return;
    else if (is === "kaydet") return formKaydet();
    else if (is === "sil") return formdanSil();
    else if (is === "sec") {
      _form.secili = b.dataset.deger;
      formYenile();
    }
  }

  function bagla(c) {
    var m = $("kr-modal");
    c.addEventListener("click", tikla);
    /* toggle olayı yukarı çıkmaz, yakalama aşamasında dinlenir */
    c.addEventListener("toggle", function (e) {
      if (e.target.dataset.ac) _acik[e.target.dataset.ac] = e.target.open;
    }, true);
    c.addEventListener("input", formYenile);
    m.addEventListener("pointerdown", function (e) { _arkaBasildi = e.target === m; });
    m.addEventListener("click", function (e) {
      if (e.target === m && _arkaBasildi && Date.now() >= _modalKoruma) formKapat();
    });
    m.addEventListener("keydown", function (e) {
      if (e.key === "Escape") formKapat();
      /* Kart alanında Enter, önerilen adı seçer */
      else if (e.key === "Enter" && e.target.tagName === "INPUT" && e.target.id !== "kr-f-kart") { e.preventDefault(); formKaydet(); }
    });
  }

  async function init() {
    await yukle();
    render();
  }

  /** Ayın kart bazında ödemesi (Yaklaşan ödemeler) */
  function ayKartlar(ay) {
    return kartGruplari(ay).filter(function (g) { return g.ay; }).map(function (g) { return { ad: g.ad, tutar: g.ay }; });
  }
  /** Bütçe raporundaki ayın kart borcu; ayIdx 0'dan başlar */
  async function ayBorcRapor(yil, ayIdx) {
    if (!_yuklendi) await yukle();
    var ay = yil + "-" + String((ayIdx | 0) + 1).padStart(2, "0"), l = ayKartlar(ay);
    return { ay: ay, toplam: yuvarla(l.reduce(function (s, x) { return s + x.tutar; }, 0)), kartlar: l };
  }

  return { init: init, ayBorcRapor: ayBorcRapor, ayKartlar: ayKartlar };
})();
