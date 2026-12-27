/* tekrar.js — her ay tekrarlanan islemler. Kendiliginden eklenmez: gunu gelince sorulur.
   Kayit: tekrarlar/{id}: { id, tip, katId, kategori, tutar, aciklama, gun, baslangic:"2026-12", islenen:{ "2026-12": true } } */
var TekrarModule = (function () {
  "use strict";
  var $ = function (id) { return document.getElementById(id); };
  var _liste = [], _uid = "", _duzenlenen = null, _tip = "gider", _kat = [], _mesgul = false, _hazir = false;

  /* —— Hesap —— */
  function iki(n) { return String(n).padStart(2, "0"); }
  function ayEkle(ay, n) {
    var p = ay.split("-").map(Number), t = p[0] * 12 + p[1] - 1 + n;
    return Math.floor(t / 12) + "-" + iki(t % 12 + 1);
  }
  /** Ayda o gun yoksa ayin son gunu (31 -> 28 Subat) */
  function gunTarihi(ay, gun) {
    var p = ay.split("-").map(Number);
    return ay + "-" + iki(Math.min(gun, new Date(p[0], p[1], 0).getDate()));
  }
  function islendiMi(t, ay) { return !!(t.islenen && t.islenen[ay]); }

  /** Gunu gelmis, henuz eklenmemis ve atlanmamis aylar; eskiden yeniye */
  function bekleyenler(liste, bugun) {
    var l = [], buAy = bugun.slice(0, 7);
    liste.forEach(function (t) {
      for (var ay = t.baslangic, i = 0; ay <= buAy && i < 1200; ay = ayEkle(ay, 1), i++) {
        var tarih = gunTarihi(ay, t.gun);
        if (tarih <= bugun && !islendiMi(t, ay)) l.push({ t: t, ay: ay, tarih: tarih });
      }
    });
    return l.sort(function (a, b) { return a.tarih < b.tarih ? -1 : a.tarih > b.tarih ? 1 : 0; });
  }
  function siradaki(t, bugun) {
    var ay = t.baslangic > bugun.slice(0, 7) ? t.baslangic : bugun.slice(0, 7);
    while (islendiMi(t, ay)) ay = ayEkle(ay, 1);
    return gunTarihi(ay, t.gun);
  }
  /** Iki cihaz ayni ayi eklerse tek islem olsun diye numara kayit ve aydan uretilir.
      10^15'in altinda kalir; hkYeniId() numaralariyla cakismaz. */
  function islemNo(id, ay) {
    var s = id + "|" + ay, a = 0xdeadbeef, b = 0x41c6ce57;
    for (var i = 0; i < s.length; i++) {
      a = Math.imul(a ^ s.charCodeAt(i), 2654435761);
      b = Math.imul(b ^ s.charCodeAt(i), 1597334677);
    }
    a = Math.imul(a ^ (a >>> 16), 2246822507) ^ (b >>> 13);
    b = Math.imul(b ^ (b >>> 16), 3266489909) ^ (a >>> 13);
    return 1e14 + (4294967296 * (2097151 & b) + (a >>> 0)) % 9e14;
  }
  function normalize(v) {
    return Object.keys(v || {}).map(function (k) { return v[k]; }).filter(function (t) {
      return t && t.id && t.tutar > 0 && t.kategori && t.gun >= 1 && t.gun <= 31 && /^\d{4}-\d{2}$/.test(t.baslangic);
    });
  }

  /* —— Veri —— */
  function para(n) { return Number(n || 0).toLocaleString("tr-TR", { minimumFractionDigits: 2, maximumFractionDigits: 2 }); }
  function tarihYaz(t) { return t.split("-").reverse().join("."); }
  function bul(id) { return _liste.find(function (t) { return t.id === id; }); }

  /** Birikim ekranindaki duzenli birikim satirlari yenilensin */
  function haberVer() { try { window.dispatchEvent(new CustomEvent("hk-tekrar-degisti")); } catch (e) {} }
  async function kaydet() {
    haberVer();
    var o = {};
    _liste.forEach(function (t) { o[t.id] = t; });
    try { await fbRtdbRef("tekrarlar").set(o); } catch (e) { console.error("[Tekrar] kaydet", e); }
  }
  /** Kategori sonradan yeniden adlandirildiysa guncel adi */
  function kategoriAdi(t) {
    var k = _kat.find(function (x) { return x.id === t.katId; });
    return k ? HKKategori.canonicalEtiket(k.grup, k.ad) : t.kategori;
  }

  async function isle(t, ay, tutar) {
    t = bul(t.id);
    if (!t || islendiMi(t, ay)) return null;
    var no = null;
    if (tutar) {
      no = islemNo(t.id, ay);
      await IslemlerDB.geriEkle({
        id: no, tip: t.tip, kategori: kategoriAdi(t), tutar: tutar, aciklama: t.aciklama || "", tarih: gunTarihi(ay, t.gun), olusturma: Date.now()
      });
    }
    if (!t.islenen) t.islenen = {};
    t.islenen[ay] = true;
    return { id: t.id, ay: ay, no: no };
  }

  async function uygula(isler, eklendi) {
    if (_mesgul || !isler.length) return;
    _mesgul = true;
    var yapilan = [];
    try {
      for (var i = 0; i < isler.length; i++) {
        var y = await isle(isler[i].t, isler[i].ay, eklendi ? isler[i].tutar : 0);
        if (y) yapilan.push(y);
      }
    } finally { _mesgul = false; }
    kaydet();
    ciz(true);
    hkGeriAlGoster(!eklendi ? "Bu ay atlandı" : yapilan.length > 1 ? yapilan.length + " işlem eklendi" : "İşlem eklendi", async function () {
      for (var j = 0; j < yapilan.length; j++) {
        if (yapilan[j].no !== null) await IslemlerDB.delete(yapilan[j].no);
        var t = bul(yapilan[j].id);
        if (t && t.islenen) delete t.islenen[yapilan[j].ay];
      }
      kaydet();
      ciz(true);
      if (eklendi) await IslemlerModule.yukle({ altaKaydir: false });
    });
    if (eklendi) await IslemlerModule.yukle({ altaKaydir: true });
  }

  /* —— Bekleyenler karti —— */
  function ciz(zorla) {
    YaklasanModule.ciz();
    var c = $("tekrar-bekleyen");
    if (!c) return;
    /* Tutar yazilirken kutu elden gitmesin */
    if (!zorla && c.contains(document.activeElement) && document.activeElement.tagName === "INPUT") return;
    var l = bekleyenler(_liste, hkBugun());
    c.classList.toggle("hidden", !l.length);
    c.innerHTML = !l.length ? "" : '<div class="tk-bas"><span>Günü gelen işlemler (' + l.length + ")</span>" +
      (l.length > 1 ? '<button type="button" class="tk-hepsi">Hepsini ekle</button>' : "") + "</div>" +
      l.map(function (b) {
        return '<div class="tk-satir" data-id="' + hkEsc(b.t.id) + '" data-ay="' + b.ay + '">' +
          '<div class="tk-bilgi"><b>' + hkEsc(b.t.aciklama || kategoriAdi(b.t)) + "</b><span>" +
          (b.t.aciklama ? hkEsc(kategoriAdi(b.t)) + " · " : "") + tarihYaz(b.tarih) + "</span></div>" +
          '<input type="text" class="tk-tutar ' + (b.t.tip === "gelir" ? "gelir" : "gider") + '" value="' + para(b.t.tutar) + '" inputmode="decimal" autocomplete="off" aria-label="Tutar" />' +
          '<button type="button" class="tk-ekle">Ekle</button><button type="button" class="tk-atla">Atla</button></div>';
      }).join("");
  }
  function satirIsi(s) {
    var inp = s.querySelector(".tk-tutar"), tutar = hkTutarOku(inp.value);
    return { t: bul(s.dataset.id), ay: s.dataset.ay, tutar: tutar, inp: inp };
  }
  function ekleSatirlar(satirlar) {
    var isler = [].map.call(satirlar, satirIsi).filter(function (x) { return x.t; });
    var eksik = isler.find(function (x) { return !(x.tutar > 0); });
    if (eksik) { eksik.inp.focus(); return; }
    uygula(isler, true);
  }

  /* —— Yonetim penceresi —— */
  function modalCiz() {
    var bugun = hkBugun();
    $("tk-liste").innerHTML = !_liste.length ? '<p class="tk-bos">Henüz tekrarlayan işlem yok. Kira, maaş, fatura gibi her ay aynı olanları aşağıdan ekleyin.</p>' :
      _liste.slice().sort(function (a, b) { return a.gun - b.gun; }).map(function (t) {
        return '<div class="tk-kayit" data-id="' + hkEsc(t.id) + '"><div class="tk-bilgi"><b>' + hkEsc(t.aciklama || kategoriAdi(t)) + "</b><span>" +
          "Her ayın " + t.gun + ". günü · sıradaki " + tarihYaz(siradaki(t, bugun)) + "</span></div>" +
          '<span class="tk-tl ' + (t.tip === "gelir" ? "gelir" : "gider") + '">' + (t.tip === "gelir" ? "+" : "-") + para(t.tutar) + "</span>" +
          '<button type="button" class="row-action-btn duzenle" aria-label="Düzenle">&#9998;</button>' +
          '<button type="button" class="row-action-btn sil" aria-label="Sil">&#10005;</button></div>';
      }).join("");
  }
  function katDoldur(secili) {
    var gruplar = {};
    _kat.filter(function (k) { return k.tip === _tip; }).sort(function (a, b) {
      return a.grup.localeCompare(b.grup, "tr") || a.ad.localeCompare(b.ad, "tr");
    }).forEach(function (k) { (gruplar[k.grup] = gruplar[k.grup] || []).push(k); });
    $("tk-kat").innerHTML = '<option value="">Seçin…</option>' + Object.keys(gruplar).map(function (g) {
      return '<optgroup label="' + hkEsc(g) + '">' + gruplar[g].map(function (k) {
        return '<option value="' + hkEsc(k.id) + '"' + (k.id === secili ? " selected" : "") + ">" + hkEsc(k.ad) + "</option>";
      }).join("") + "</optgroup>";
    }).join("");
  }
  function tipSec(tip, katId) {
    _tip = tip;
    $("tk-gider").classList.toggle("active", tip === "gider");
    $("tk-gelir").classList.toggle("active", tip === "gelir");
    katDoldur(katId);
  }
  function form(t) {
    _duzenlenen = t ? t.id : null;
    tipSec(t ? t.tip : "gider", t ? t.katId : null);
    $("tk-tutar").value = t ? para(t.tutar) : "";
    $("tk-aciklama").value = t ? t.aciklama || "" : "";
    $("tk-tarih").value = t ? gunTarihi(t.baslangic, t.gun) : hkBugun();
    $("tk-form-baslik").textContent = t ? "Düzenle" : "Yeni ekle";
    $("tk-kaydet").textContent = t ? "Kaydet" : "Ekle";
    $("tk-vazgec").classList.toggle("hidden", !t);
    $("tk-hata").textContent = "";
  }
  async function modalAc() {
    try { _kat = await KategorilerDB.getAll(); } catch (e) {}
    form(null);
    modalCiz();
    $("modal-tekrar").classList.remove("hidden");
  }
  function modalKapat() { $("modal-tekrar").classList.add("hidden"); }

  function formKaydet() {
    var k = _kat.find(function (x) { return String(x.id) === $("tk-kat").value; });
    var tutar = hkTutarOku($("tk-tutar").value), tarih = $("tk-tarih").value;
    var eski = _duzenlenen ? bul(_duzenlenen) : null;
    function hata(m, id) { $("tk-hata").textContent = m; $(id).focus(); }
    if (!k) return hata("Kategori seçin.", "tk-kat");
    if (!(tutar > 0)) return hata("Tutar yazın.", "tk-tutar");
    if (!tarih) return hata("İlk tarihi seçin.", "tk-tarih");
    var tarihAyni = eski && tarih === gunTarihi(eski.baslangic, eski.gun);
    if (!tarihAyni && tarih.slice(0, 7) < ayEkle(hkBugun().slice(0, 7), -3)) return hata("İlk tarih en fazla üç ay öncesi olabilir.", "tk-tarih");
    var t = eski || { id: "tk" + hkYeniId() };
    t.tip = _tip;
    t.katId = k.id;
    t.kategori = HKKategori.canonicalEtiket(k.grup, k.ad);
    t.tutar = tutar;
    t.aciklama = $("tk-aciklama").value.trim();
    if (!tarihAyni) { t.gun = Number(tarih.slice(8)); t.baslangic = tarih.slice(0, 7); }
    if (!eski) _liste.push(t);
    kaydet();
    form(null);
    modalCiz();
    ciz(true);
  }
  function sil(id) {
    var sira = _liste.findIndex(function (t) { return t.id === id; }), silinen = _liste[sira];
    if (!silinen || !confirm("Bu tekrarlayan işlem kaldırılsın mı?\nDaha önce eklenen işlemler kalır.")) return;
    _liste.splice(sira, 1);
    if (_duzenlenen === id) form(null);
    hkGeriAlGoster("Tekrarlayan işlem kaldırıldı", function () {
      hkGeriKoy(_liste, silinen, sira);
      kaydet(); modalCiz(); ciz(true);
    });
    kaydet(); modalCiz(); ciz(true);
  }

  var _bagli = false;
  function bagla() {
    if (_bagli) return;
    _bagli = true;
    $("tekrar-ac").addEventListener("click", modalAc);
    $("tk-kapat").addEventListener("click", modalKapat);
    $("modal-tekrar").addEventListener("click", function (e) { if (e.target === $("modal-tekrar")) modalKapat(); });
    $("tk-gider").addEventListener("click", function () { tipSec("gider"); });
    $("tk-gelir").addEventListener("click", function () { tipSec("gelir"); });
    $("tk-kaydet").addEventListener("click", formKaydet);
    $("tk-vazgec").addEventListener("click", function () { form(null); });
    $("tk-liste").addEventListener("click", function (e) {
      var b = e.target.closest("button"), s = e.target.closest(".tk-kayit");
      if (!b || !s) return;
      if (b.classList.contains("sil")) sil(s.dataset.id);
      else { form(bul(s.dataset.id)); $("tk-form-baslik").scrollIntoView({ block: "start" }); }
    });
    var c = $("tekrar-bekleyen");
    c.addEventListener("click", function (e) {
      if (e.target.closest(".tk-hepsi")) return ekleSatirlar(c.querySelectorAll(".tk-satir"));
      var s = e.target.closest(".tk-satir");
      if (!s) return;
      if (e.target.closest(".tk-ekle")) ekleSatirlar([s]);
      else if (e.target.closest(".tk-atla")) { var x = satirIsi(s); if (x.t) uygula([x], false); }
    });
    c.addEventListener("keydown", function (e) {
      if (e.key === "Enter" && e.target.classList.contains("tk-tutar")) { e.preventDefault(); ekleSatirlar([e.target.closest(".tk-satir")]); }
    });
    /* Kategori adi degisince satirlar ve eklenecek islem yeni adla ciksin */
    window.addEventListener("hk-kategoriler-degisti", async function () {
      try { _kat = await KategorilerDB.getAll(); } catch (e) { return; }
      ciz();
      haberVer();
    });
    /* Uygulama acik kalip gun degisirse */
    document.addEventListener("visibilitychange", function () { if (!document.hidden && hkYerelUid() === _uid) ciz(); });
  }

  async function init() {
    if (!window._fbDb) return;
    bagla();
    var uid = hkYerelUid();
    if (uid !== _uid) { _liste = []; _uid = uid; _hazir = false; ciz(true); }
    try {
      var p = await Promise.all([fbRtdbOku("tekrarlar"), KategorilerDB.getAll()]);
      if (hkYerelUid() !== uid || _mesgul) return;
      _liste = normalize(p[0]);
      _kat = p[1];
      _hazir = true;
    } catch (e) { console.error("[Tekrar] yukle", e); return; }
    ciz();
    haberVer();
  }

  /** Birikim ekranindan kayit acar: { kategori, tutar, aciklama, gun, baslangic }. Kimligini, acilamazsa null dondurur. */
  async function ekle(y) {
    if (!_hazir) return null;
    _kat = await KategorilerDB.getAll();
    var ayniAd = _kat.filter(function (x) { return HKKategori.canonicalEtiket(x.grup, x.ad) === y.kategori; });
    var k = ayniAd.find(function (x) { return x.tip === "gider"; }) || ayniAd[0];
    if (!k) return null;
    var t = { id: "tk" + hkYeniId(), tip: "gider", katId: k.id, kategori: y.kategori, tutar: y.tutar, aciklama: y.aciklama, gun: y.gun, baslangic: y.baslangic };
    _liste.push(t);
    await kaydet();
    ciz(true);
    return t.id;
  }
  async function kaldir(id) {
    _liste = _liste.filter(function (t) { return t.id !== id; });
    await kaydet();
    ciz(true);
  }
  async function duzenle(id) {
    await modalAc();
    if (!bul(id)) return;
    form(bul(id));
    $("tk-form-baslik").scrollIntoView({ block: "start" });
  }

  /** Silinecek kategoriyi kullanan tekrarlayan kayit sayisi */
  function kategoriSayisi(katId) { return _liste.filter(function (t) { return t.katId === katId; }).length; }
  /** Kayitlari yeni kategoriye gecirir; geri alan islevi dondurur. */
  function kategoriTasi(katId, yeni) {
    var tasinan = _liste.filter(function (t) { return t.katId === katId; }).map(function (t) { return { id: t.id, kategori: t.kategori }; });
    if (!tasinan.length) return function () {};
    function yaz(id, kategori) { tasinan.forEach(function (x) { var t = bul(x.id); if (t) { t.katId = id; t.kategori = kategori || x.kategori; } }); kaydet(); }
    yaz(yeni.id, HKKategori.canonicalEtiket(yeni.grup, yeni.ad));
    ciz(true);
    return function () { yaz(katId, ""); ciz(true); };
  }

  /** Yaklasan odemeler kutusu icin, gorunen adiyla */
  function liste() {
    return _liste.map(function (t) { return Object.assign({}, t, { ad: t.aciklama || kategoriAdi(t), kategori: kategoriAdi(t) }); });
  }

  return { init: init, hazirMi: function () { return _hazir; }, ekle: ekle, kaldir: kaldir, duzenle: duzenle, bekleyenler: bekleyenler, siradaki: siradaki, islemNo: islemNo, liste: liste, kategoriSayisi: kategoriSayisi, kategoriTasi: kategoriTasi, ayEkle: ayEkle, gunTarihi: gunTarihi };
})();
