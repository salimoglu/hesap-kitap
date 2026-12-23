/* alacaklar.js — Alacaklarım ve borçlarım: tek ekran, kişi kişi */
function hkAlacakOdemeSakla(v){
  if(!v)return null;
  if(v===true)return true;
  if(typeof v==="object"){
    var tarih=v.tarih?String(v.tarih).slice(0,10):"";
    var not=v.not?String(v.not).replace(/\s+/g," ").trim().slice(0,160):"";
    if(!tarih&&!not)return true;
    var o={};
    if(tarih)o.tarih=tarih;
    if(not)o.not=not;
    return o;
  }
  return true;
}
function hkAlacakDuzenleBirlestir(eski, kayit){
  if(!eski||!kayit)return kayit;
  kayit.id=eski.id;
  if(kayit.tip==="pesin"||kayit.tip==="altin"){
    kayit.odendi=!!eski.odendi;
  }else if(kayit.tip==="taksit"){
    var o={}, n=Math.max(1,parseInt(kayit.taksitSayisi,10)||1), eskiO=eski.odemeler||{}, i, sak;
    for(i=0;i<n;i++){
      sak=hkAlacakOdemeSakla(eskiO[i]!=null?eskiO[i]:eskiO[String(i)]);
      if(sak)o[i]=sak;
    }
    kayit.odemeler=o;
  }
  if(eski.kismi)kayit.kismi=eski.kismi;
  return kayit;
}
var AlacaklarModule = (function () {
  "use strict";
  var $ = function (id) { return document.getElementById(id); };
  var AYLAR = ["Ocak", "Şubat", "Mart", "Nisan", "Mayıs", "Haziran", "Temmuz", "Ağustos", "Eylül", "Ekim", "Kasım", "Aralık"];
  var ALTINLAR = [
    { key: "gram", label: "Gram", gram: 1 },
    { key: "ceyrek", label: "Çeyrek", gram: 1.75 },
    { key: "yarim", label: "Yarım", gram: 3.5 },
    { key: "tam", label: "Tam", gram: 7 },
    { key: "ata", label: "Ata", gram: 7.2 }
  ];
  var DOVIZLER = [
    { key: "TRY", label: "TL" },
    { key: "USD", label: "$" },
    { key: "EUR", label: "€" },
    { key: "GBP", label: "£" }
  ];
  var TIPLER = [{ key: "pesin", label: "Tek ödeme" }, { key: "taksit", label: "Taksitli" }, { key: "altin", label: "Altın" }];
  /* yol: buluttaki yeri; bitti: kapanan kayda yazılan */
  var YANLAR = {
    alacak: { key: "alacak", yol: "alacaklar", baslik: "Alacaklarım", ad: "Alacak", bitti: "Alındı", kayitlar: [], nesil: 0 },
    borc: { key: "borc", yol: "borclar", baslik: "Borçlarım", ad: "Borç", bitti: "Ödendi", kayitlar: [], nesil: 0 }
  };
  var ARA_ESIK = 6;

  var _gramTL = 0, _uid = null, _ara = "";
  /* Ekranda açık duranlar; yeniden çizimde korunur */
  var _acik = {};
  /* Açık form: {tur: "kayit" | "taksit" | "kismi", yan, id, kisi, no, oid, tip, yeniYan} */
  var _form = null, _modalKoruma = 0, _arkaBasildi = false;

  /* —— Yazım —— */
  function para(n) { return Number(n || 0).toLocaleString("tr-TR", { minimumFractionDigits: 2, maximumFractionDigits: 2 }); }
  function sayi(n) { return Number(n || 0).toLocaleString("tr-TR", { maximumFractionDigits: 2 }); }
  function kucuk(s) { return String(s || "").trim().toLocaleLowerCase("tr-TR"); }
  function uid() { return "a" + Date.now() + "_" + Math.random().toString(36).substr(2, 5); }
  function tarihYaz(t) { return t ? t.split("-").reverse().join(".") : ""; }
  function ayYaz(t) { var p = String(t || "").split("-"); return p.length > 1 ? AYLAR[Number(p[1]) - 1] + " " + p[0] : ""; }
  function ayEkle(ay, n) {
    var p = String(ay).split("-"), t = Number(p[0]) * 12 + Number(p[1]) - 1 + n;
    return Math.floor(t / 12) + "-" + String(t % 12 + 1).padStart(2, "0");
  }
  function gunFarki(tarih, bugun) {
    function no(t) { var p = t.split("-").map(Number); return Date.UTC(p[0], p[1] - 1, p[2]) / 864e5; }
    return Math.round(no(tarih) - no(bugun));
  }
  function altinBul(key) { return ALTINLAR.find(function (x) { return x.key === key; }) || ALTINLAR[0]; }
  function dovizNorm(d) {
    var x = String(d || "").trim().toUpperCase();
    return DOVIZLER.some(function (y) { return y.key === x; }) ? x : "TRY";
  }
  function sembol(d) { d = dovizNorm(d); return DOVIZLER.find(function (x) { return x.key === d; }).label; }
  function tutarYaz(n, d) { return para(n) + " " + sembol(d); }

  /** 1.500,50 / 1500.5 / 1.500 — Türkçe tutar yazımı. */
  function tutarOku(v) {
    var s = String(v || "").replace(/\s/g, "");
    if (s.lastIndexOf(",") > s.lastIndexOf(".")) s = s.replace(/\./g, "").replace(",", ".");
    else if (s.indexOf(",") >= 0) s = s.replace(/,/g, "");
    else if (/^\d{1,3}(\.\d{3})+$/.test(s)) s = s.replace(/\./g, "");
    var n = Number(s);
    return isFinite(n) ? Math.round(n * 100) / 100 : 0;
  }
  /** Altın adedinde nokta da virgül de ondalıktır: 1.75 = 1,75 */
  function adetOku(v) {
    var n = Number(String(v || "").replace(/\s/g, "").replace(",", "."));
    return isFinite(n) ? n : 0;
  }

  /* —— Hesap —— */
  function tipNorm(tip) {
    var t = kucuk(tip);
    return t === "altin" ? "altin" : t === "taksit" || t === "taksitli" ? "taksit" : "pesin";
  }
  function normalizeKayit(k) {
    var kk = Object.assign({}, k, { tip: tipNorm(k.tip) });
    if (kk.tip !== "altin") {
      kk.doviz = dovizNorm(kk.doviz);
      kk.tutar = parseFloat(kk.tutar) || 0;
    }
    if (kk.tip === "taksit") {
      /* Bulut 0,1,2 diye giden ödemeleri dizi olarak döndürebilir */
      var o = {};
      Object.keys(kk.odemeler && typeof kk.odemeler === "object" ? kk.odemeler : {}).forEach(function (i) {
        var s = hkAlacakOdemeSakla(kk.odemeler[i]);
        if (s) o[i] = s;
      });
      kk.odemeler = o;
      kk.taksitSayisi = Math.max(1, parseInt(kk.taksitSayisi, 10) || Object.keys(o).length);
      if (!kk.basTarih) kk.basTarih = String(kk.tarih || hkBugun()).slice(0, 7);
    } else if (!kk.tarih) kk.tarih = hkBugun();
    /* Kısmi ödemeler: {id, tarih, tutar, no}; altında tutar gramdır, no yalnız taksitte vardır */
    kk.kismi = Object.values(kk.kismi || {}).filter(function (x) { return x && x.tutar > 0; });
    if (kk.tip === "altin") {
      kk.altinTur = altinBul(kk.altinTur).key;
      kk.altinAdet = parseFloat(kk.altinAdet) || 1;
    }
    return kk;
  }
  function altinGram(k) { return altinBul(k.altinTur).gram * k.altinAdet; }
  function yuvarla(n) { return Math.round(n * 1e4) / 1e4; }
  /** Kısmi ödemelerin toplamı; no verilirse yalnız o taksitinki */
  function alinan(k, no) {
    return yuvarla(k.kismi.reduce(function (s, x) { return s + (no === undefined || x.no === no ? x.tutar : 0); }, 0));
  }
  /** Kaydın birimiyle yazım: TL, döviz veya gram */
  function miktarYaz(k, n) { return k.tip === "altin" ? sayi(n) + " gr" : tutarYaz(n, k.doviz); }
  function asil(k) { return k.tip === "altin" ? altinGram(k) : k.tutar; }
  function taksitPlan(k) {
    return hkTaksitPaylari(k.tutar, k.taksitSayisi).map(function (tutar, i) {
      var o = k.odemeler[i], kal = o ? 0 : Math.max(0, yuvarla(tutar - alinan(k, i)));
      return { ay: ayEkle(k.basTarih, i), tutar: tutar, kalan: kal, no: i + 1, odendi: kal <= 0, tarih: (o && o.tarih) || "", not: (o && o.not) || "" };
    });
  }
  /** Ödenmemiş tutar; altında gram */
  function kalan(k) {
    if (k.tip !== "taksit") return k.odendi ? 0 : Math.max(0, yuvarla(asil(k) - alinan(k)));
    return yuvarla(taksitPlan(k).reduce(function (s, t) { return s + t.kalan; }, 0));
  }
  function acikMi(k) { return kalan(k) > 0; }

  /** Kalanların para birimine göre toplamı: ["12.500,00 TL", "100,00 $", "3,5 gr altın"] */
  function toplamlar(liste) {
    var m = {}, gram = 0;
    liste.forEach(function (k) {
      if (k.tip === "altin") gram += kalan(k);
      else m[k.doviz] = (m[k.doviz] || 0) + kalan(k);
    });
    var l = DOVIZLER.filter(function (d) { return m[d.key] > 0; }).map(function (d) { return tutarYaz(m[d.key], d.key); });
    if (gram > 0) l.push(sayi(gram) + " gr altın");
    return l;
  }

  /** Kaydın zamanı. seviye: 2 gecikti, 1 yaklaştı, 0 normal. Günü olmayan kayıtta metin boştur. */
  function durum(k) {
    var bugun = hkBugun(), buAy = bugun.slice(0, 7);
    if (!acikMi(k)) return { seviye: 0, metin: "" };
    if (k.tip === "taksit") {
      var plan = taksitPlan(k).filter(function (t) { return !t.odendi; });
      var eski = plan.filter(function (t) { return t.ay < buAy; }).length;
      if (eski) return { seviye: 2, metin: eski + " taksit gecikti" };
      return plan[0].ay === buAy ? { seviye: 1, metin: "Taksit bu ay" } : { seviye: 0, metin: "Sıradaki " + ayYaz(plan[0].ay) };
    }
    if (!YaklasanModule.vadeMi(k, bugun)) return { seviye: 0, metin: "" };
    var g = gunFarki(k.tarih, bugun);
    return { seviye: g < 0 ? 2 : g <= 7 ? 1 : 0, metin: g < 0 ? -g + " gün geçti" : g === 0 ? "Bugün" : g + " gün kaldı" };
  }

  function kayitAdi(k) {
    if (k.tip === "altin") return sayi(k.altinAdet) + " " + altinBul(k.altinTur).label.toLocaleLowerCase("tr-TR") + " altın" + (k.aciklama ? " · " + k.aciklama : "");
    return k.aciklama || (k.tip === "taksit" ? "Taksitli" : "Tek ödeme");
  }

  /** Kişiler ada göre; büyük/küçük harf farkı aynı kişidir */
  function kisiler(yan) {
    var m = {};
    yan.kayitlar.forEach(function (k) {
      var ad = String(k.kisi || "?").trim() || "?", key = kucuk(ad);
      (m[key] || (m[key] = { key: key, ad: ad, kayitlar: [] })).kayitlar.push(k);
    });
    return Object.keys(m).map(function (x) { return m[x]; }).sort(function (a, b) { return a.ad.localeCompare(b.ad, "tr"); });
  }
  function kayitBul(yan, id) { return yan.kayitlar.find(function (x) { return x.id === id; }); }

  /* —— Bulut —— */
  async function fbYukle(yan) {
    var nesil = ++yan.nesil;
    try {
      var v = await fbRtdbOku(yan.yol);
      /* Beklerken kayıt yapıldıysa eski liste üstüne yazılmaz */
      if (nesil === yan.nesil) yan.kayitlar = Object.values(v || {}).filter(Boolean).map(normalizeKayit);
    } catch (e) {
      /* Okunamazsa eldeki kayıtlar kalır */
      console.error("[Alacak/Borc] yukle", yan.yol, e);
    }
  }
  async function fbKaydet(yan) {
    yan.nesil++;
    if (!window._fbDb) return;
    try {
      var obj = {};
      yan.kayitlar.forEach(function (x) { obj[x.id] = x; });
      await fbRtdbRef(yan.yol).set(obj);
    } catch (e) {
      console.error("[Alacak/Borc] kaydet", yan.yol, e);
    }
  }
  function kaydetVeCiz(yan) {
    render();
    return fbKaydet(yan);
  }
  async function altinFiyatYukle() {
    _gramTL = (await fbAltinFiyatOku()) || 0;
    if (_gramTL > 0) return;
    var adresler = ["https://cdn.jsdelivr.net/npm/@fawazahmed0/currency-api@latest/v1/currencies/xau.json", "https://latest.currency-api.pages.dev/v1/currencies/xau.json"];
    for (var i = 0; i < adresler.length && !_gramTL; i++) {
      try {
        var r = await fetch(adresler[i], { cache: "no-store" });
        var ons = r.ok ? parseFloat((await r.json()).xau.try) : 0;
        if (ons > 100) _gramTL = ons / 31.1034768;
      } catch (e) {}
    }
    if (_gramTL > 0) fbAltinFiyatCacheYaz(_gramTL);
  }

  /* —— Ekran —— */
  var TIK = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M19 7L10 16.5 5.5 12"/></svg>';
  function veri(is, yan, id) { return ' data-is="' + is + '" data-yan="' + yan.key + '"' + (id ? ' data-id="' + hkEsc(id) + '"' : ""); }
  function satirlar(l, bos) {
    return (l.length ? l : [bos]).map(function (x) { return "<span>" + x + "</span>"; }).join("");
  }

  /** Kısmi ödeme satırları; no verilirse yalnız o taksitinki */
  function kismiHtml(yan, k, no) {
    return k.kismi.filter(function (x) { return no === undefined || x.no === no; }).map(function (x) {
      return '<button type="button" class="al-taksit al-kismi' + (no === undefined ? "" : " al-kismi-ic") + '"' + veri("kismi", yan, k.id) + ' data-oid="' + hkEsc(x.id) + '" title="Düzenle"><span class="bk-kalem-ad"><span>' + tarihYaz(x.tarih) +
        ' <i aria-hidden="true">✎</i></span></span><span class="al-tutar">' + miktarYaz(k, x.tutar) + "</span></button>";
    }).join("");
  }
  function taksitHtml(yan, k, t) {
    var gec = !t.odendi && t.ay < hkBugun().slice(0, 7);
    var alt = t.odendi ? [tarihYaz(t.tarih), t.not].filter(Boolean).join(" · ") : [gec ? "Gecikti" : "", t.kalan < t.tutar ? "Kalan " + tutarYaz(t.kalan, k.doviz) : ""].filter(Boolean).join(" · ");
    return '<button type="button" class="al-taksit"' + veri("taksit", yan, k.id) + ' data-no="' + (t.no - 1) + '" title="' +
      (t.odendi ? "Tarih, not veya geri alma" : yan.bitti + " işaretle") + '"><i class="al-tik' + (t.odendi ? " al-tikli" : "") + '">' + TIK + '</i><span class="bk-kalem-ad"><b>' +
      ayYaz(t.ay) + " <small>" + t.no + "/" + k.taksitSayisi + "</small></b>" + (alt ? '<span class="' + (gec ? "al-s2" : "") + '">' + hkEsc(alt) + "</span>" : "") +
      '</span><span class="al-tutar">' + tutarYaz(t.tutar, k.doviz) + "</span></button>" + kismiHtml(yan, k, t.no - 1);
  }
  function cubukHtml(key, oran, metin, ic) {
    return '<details class="al-plan" data-ac="' + hkEsc(key) + '"' + (_acik[key] ? " open" : "") + '><summary><span class="bk-donem-cubuk" aria-hidden="true"><i style="width:' + Math.round(oran * 100) +
      '%"></i></span><span>' + metin + "</span></summary>" + ic + "</details>";
  }

  /** Her kayıt aynı biçimde ince bir satır: üstte adı ve kalanı, altta yapılacak iş ve düğmesi */
  function kayitHtml(yan, k) {
    var bitti = !acikMi(k), taksit = k.tip === "taksit", d = durum(k), is = bitti ? "Geri aç" : yan.bitti, plan = "", bilgi, no = "", key = "k|" + k.id, bittiMetni = yan.bitti.toLocaleLowerCase("tr-TR");
    var em = d.seviye || (d.metin && !taksit) ? ' · <em class="al-s' + d.seviye + '">' + d.metin + "</em>" : "";
    if (taksit) {
      var l = taksitPlan(k), siradaki = l.find(function (t) { return !t.odendi; });
      var odenen = l.filter(function (t) { return t.odendi; }).length;
      if (siradaki) {
        bilgi = "<b>" + ayYaz(siradaki.ay) + " taksiti</b><span>" + (siradaki.kalan < siradaki.tutar ? "Kalan " : "") + tutarYaz(siradaki.kalan, k.doviz) + em + "</span>";
        no = ' data-no="' + (siradaki.no - 1) + '"';
      }
      plan = cubukHtml(key, odenen / l.length, odenen + "/" + l.length + " taksit " + bittiMetni, l.map(function (t) { return taksitHtml(yan, k, t); }).join(""));
    } else {
      bilgi = "<span>" + tarihYaz(k.tarih) + em + "</span>";
      if (k.kismi.length) plan = cubukHtml(key, Math.min(1, alinan(k) / asil(k)), miktarYaz(k, alinan(k)) + " " + bittiMetni, kismiHtml(yan, k));
    }
    if (!bitti) bilgi += '<button type="button" class="al-kismi-btn"' + veri("kismi", yan, k.id) + ">Kısmi ödeme</button>";
    /* Kapanan kayıtta kalan yerine asıl tutar yazılır */
    var tutar = miktarYaz(k, bitti ? asil(k) : kalan(k));
    return '<div class="al-kayit' + (bitti ? " al-bitti" : "") + '"><button type="button" class="al-git"' + veri("kayit", yan, k.id) + ' title="Düzenle"><b>' + hkEsc(kayitAdi(k)) +
      ' <i aria-hidden="true">✎</i></b><span class="al-tutar">' + tutar + "</span></button>" +
      (bilgi ? '<div class="al-is"><span class="bk-kalem-ad">' + bilgi + '</span><button type="button" class="al-is-btn"' + veri(taksit ? "taksit" : "tik", yan, k.id) + no +
        ' aria-label="' + hkEsc(kayitAdi(k)) + ": " + is + '">' + is + "</button></div>" : "") + plan + "</div>";
  }

  function kisiHtml(yan, g) {
    var acik = g.kayitlar.filter(acikMi), biten = g.kayitlar.filter(function (k) { return !acikMi(k); });
    var key = yan.key + "|" + g.key, bkey = "b|" + key;
    var d = acik.map(durum).filter(function (x) { return x.metin; }).sort(function (a, b) { return b.seviye - a.seviye; })[0];
    var n = acik.length || biten.length, yeni = yan.ad.toLocaleLowerCase("tr-TR");
    var alt = (n > 1 ? n + " kayıt" : hkEsc(kayitAdi(acik[0] || biten[0]))) + (d ? ' · <em class="al-s' + d.seviye + '">' + d.metin + "</em>" : "");
    /* Tek ödemeler önce, taksitliler sonra */
    acik.sort(function (a, b) { return (a.tip === "taksit") - (b.tip === "taksit"); });
    var bitenler = biten.map(function (k) { return kayitHtml(yan, k); }).join("");
    /* Açık kaydı da varsa kapananlar katlanır */
    if (acik.length && biten.length) {
      bitenler = '<details class="al-biten" data-ac="' + hkEsc(bkey) + '"' + (_acik[bkey] ? " open" : "") + "><summary>" + yan.bitti + " (" + biten.length + ")</summary>" + bitenler + "</details>";
    }
    return '<details class="bk-kalem' + (g.kayitlar.length === 1 ? " al-tek" : "") + '" data-ac="' + hkEsc(key) + '"' + (_acik[key] ? " open" : "") + '><summary><span class="bk-kalem-ad"><b>' + hkEsc(g.ad) + "</b><span>" + alt +
      '</span></span><button type="button" class="al-ekle"' + veri("kayit", yan) + ' data-kisi="' + hkEsc(g.ad) + '" title="Yeni ' + yeni + '" aria-label="' + hkEsc(g.ad) + ": yeni " + yeni + '">+</button><span class="al-tutar">' + satirlar(toplamlar(acik), yan.bitti) + '</span></summary><div class="al-ic">' +
      acik.map(function (k) { return kayitHtml(yan, k); }).join("") + bitenler + "</div></details>";
  }

  function yanHtml(yan) {
    var ara = kucuk(_ara), acikKisi = [], bitenKisi = [];
    kisiler(yan).forEach(function (g) {
      if (ara && g.key.indexOf(ara) < 0 && !g.kayitlar.some(function (k) { return kucuk(kayitAdi(k)).indexOf(ara) >= 0; })) return;
      (g.kayitlar.some(acikMi) ? acikKisi : bitenKisi).push(g);
    });
    function ciz(l) { return l.map(function (g) { return kisiHtml(yan, g); }).join(""); }
    var h = '<section class="bk-kutu al-' + yan.key + '"><div class="bk-kutu-bas"><h3>' + yan.baslik + '</h3><button type="button" class="bk-link"' + veri("kayit", yan) + ">+ " + yan.ad + "</button></div>";
    h += ciz(acikKisi) || '<p class="bk-not">' + (ara ? "Aramaya uyan açık kayıt yok." : "Açık " + yan.ad.toLocaleLowerCase("tr-TR") + " yok.") + "</p>";
    if (bitenKisi.length) {
      h += '<details class="bk-boslar" data-ac="kapanan|' + yan.key + '"' + (ara || _acik["kapanan|" + yan.key] ? " open" : "") + "><summary>Kapananlar (" + bitenKisi.length + ")</summary>" +
        ciz(bitenKisi) + "</details>";
    }
    return h + "</section>";
  }
  function listeHtml() { return yanHtml(YANLAR.alacak) + yanHtml(YANLAR.borc); }

  function ekranHtml() {
    var a = YANLAR.alacak, b = YANLAR.borc;
    if (!a.kayitlar.length && !b.kayitlar.length) {
      return '<section class="bk-kutu ar-bos"><span aria-hidden="true">🤝</span><p>Size borcu olanları ve sizin borçlarınızı buradan takip edin.</p><div class="al-bos-btn">' +
        '<button type="button" class="btn-primary"' + veri("kayit", a) + '>+ Alacak</button><button type="button" class="btn-primary"' + veri("kayit", b) + ">+ Borç</button></div></section>";
    }
    var h = '<section class="bk-kutu al-ozet">' + [a, b].map(function (yan) {
      var gram = yan.kayitlar.reduce(function (s, k) { return s + (k.tip === "altin" ? kalan(k) : 0); }, 0);
      return '<div class="al-' + yan.key + '"><div class="bk-ozet-l">' + (yan === a ? "Alacağım" : "Borcum") + '</div><div class="al-ozet-t">' + satirlar(toplamlar(yan.kayitlar), "0,00 TL") + "</div>" +
        (gram > 0 && _gramTL > 0 ? '<div class="bk-ozet-l">≈ ' + para(gram * _gramTL) + " TL</div>" : "") + "</div>";
    }).join("") + "</section>";
    if (_ara || kisiler(a).length + kisiler(b).length > ARA_ESIK) {
      h += '<input type="search" id="al-ara" class="field-input al-ara" placeholder="Kişi veya açıklama ara" aria-label="Kişi veya açıklama ara" autocomplete="off" value="' + hkEsc(_ara) + '"/>';
    }
    return h + '<div class="al-govde" id="al-liste">' + listeHtml() + "</div>";
  }

  function render() {
    var c = $("alacaklar-container");
    if (!c) return;
    if (!$("al-ekran")) {
      c.innerHTML = '<div class="bk-wrap" id="al-ekran"></div>' +
        '<div class="bk-modal-overlay hidden" id="al-modal"><div class="modal-box" role="dialog" aria-labelledby="al-modal-baslik">' +
        '<div class="modal-header"><h2 class="modal-title" id="al-modal-baslik"></h2>' +
        '<button type="button" class="modal-close" data-is="kapat" aria-label="Kapat">&#10005;</button></div>' +
        '<div class="modal-body" id="al-modal-ic"></div><div class="modal-footer">' +
        '<button type="button" class="btn-danger" id="al-sil" data-is="sil">Sil</button>' +
        '<button type="button" class="btn-secondary" data-is="kapat">İptal</button>' +
        '<button type="button" class="btn-primary" data-is="kaydet">Kaydet</button></div></div></div>';
      bagla(c);
    }
    var e = $("al-ekran"), ust = e.scrollTop;
    e.innerHTML = ekranHtml();
    e.scrollTop = ust;
  }

  /* —— Formlar —— */
  function alan(id, etiket, ic) {
    return '<div class="field-group"><label class="field-label" for="' + id + '">' + etiket + "</label>" + ic + "</div>";
  }
  function girdi(id, deger, ek) {
    return '<input id="' + id + '" class="field-input" value="' + hkEsc(deger) + '" autocomplete="off" ' + ek + "/>";
  }
  function secim(id, liste, secili, etiket) {
    return '<select id="' + id + '" class="field-select" aria-label="' + etiket + '">' + liste.map(function (x) {
      return '<option value="' + x.key + '"' + (x.key === secili ? " selected" : "") + ">" + x.label + "</option>";
    }).join("") + "</select>";
  }
  function secenek(is, liste) {
    return '<div class="bk-sec al-sec">' + liste.map(function (x) {
      return '<button type="button" data-is="' + is + '" data-deger="' + x.key + '">' + x.label + "</button>";
    }).join("") + "</div>";
  }
  function virgullu(n) { return n ? String(n).replace(".", ",") : ""; }

  function kayitFormu(f) {
    var k = (f.id && kayitBul(YANLAR[f.yan], f.id)) || {}, bugun = hkBugun(), adlar = {};
    f.tip = k.tip || "pesin";
    f.yeniYan = f.yan;
    [YANLAR.alacak, YANLAR.borc].forEach(function (y) { kisiler(y).forEach(function (g) { adlar[g.key] = g.ad; }); });
    var h = secenek("yan", [YANLAR.alacak, YANLAR.borc].map(function (y) { return { key: y.key, label: y.ad }; }));
    h += '<div class="tk-cift">' + alan("al-f-kisi", "Kişi", girdi("al-f-kisi", k.kisi || f.kisi || "", 'type="text" maxlength="60" list="al-f-kisiler"')) +
      alan("al-f-not", "Açıklama", girdi("al-f-not", k.aciklama || "", 'type="text" maxlength="100" placeholder="İsteğe bağlı"')) + "</div>";
    h += '<datalist id="al-f-kisiler">' + Object.keys(adlar).map(function (x) { return '<option value="' + hkEsc(adlar[x]) + '"></option>'; }).join("") + "</datalist>";
    h += secenek("tip", TIPLER);
    h += '<div data-tipler="pesin taksit">' + alan("al-f-tutar", '<span data-tipler="pesin">Tutar</span><span data-tipler="taksit">Toplam tutar</span>', '<div class="al-tutar-alan">' +
      girdi("al-f-tutar", virgullu(k.tutar), 'type="text" inputmode="decimal" placeholder="0,00"') + secim("al-f-doviz", DOVIZLER, k.doviz || "TRY", "Para birimi") + "</div>") + "</div>";
    h += '<div data-tipler="altin">' + alan("al-f-adet", "Altın", '<div class="al-tutar-alan">' +
      girdi("al-f-adet", virgullu(k.altinAdet), 'type="text" inputmode="decimal" placeholder="Adet"') + secim("al-f-altin", ALTINLAR, k.altinTur || "gram", "Altın türü") + "</div>") + "</div>";
    h += '<div data-tipler="pesin altin">' + alan("al-f-tarih", "Tarih", girdi("al-f-tarih", k.tarih || bugun, 'type="date"')) + "</div>";
    h += '<div class="tk-cift" data-tipler="taksit">' + alan("al-f-sayi", "Taksit sayısı", girdi("al-f-sayi", k.taksitSayisi || "", 'type="text" inputmode="numeric" maxlength="3"')) +
      alan("al-f-ay", "İlk taksit ayı", girdi("al-f-ay", k.basTarih || bugun.slice(0, 7), 'type="month"')) + "</div>";
    h += '<p class="ar-yardim" id="al-f-bilgi"></p>';
    return { baslik: k.id ? "Kaydı düzenle" : "Yeni kayıt", ic: h, sil: k.id ? "Sil" : "", odak: k.id ? "" : f.kisi ? "al-f-tutar" : "al-f-kisi" };
  }

  function taksitFormu(f) {
    var yan = YANLAR[f.yan], t = taksitPlan(kayitBul(yan, f.id))[f.no];
    return {
      baslik: ayYaz(t.ay) + " taksiti",
      ic: alan("al-f-tarih", yan === YANLAR.alacak ? "Alındığı gün" : "Ödendiği gün", girdi("al-f-tarih", t.tarih, 'type="date"')) +
        alan("al-f-not", "Not", girdi("al-f-not", t.not, 'type="text" maxlength="160" placeholder="İsteğe bağlı"')),
      sil: "Geri al", odak: ""
    };
  }

  /** Kısmi ödemeye yazılabilecek en çok tutar; düzenlenirken kendi tutarı da sayılır */
  function kismiSinir(k, o) {
    if (!o) return kalan(k);
    var pay = k.tip === "taksit" ? taksitPlan(k)[o.no].tutar : asil(k);
    return yuvarla(Math.max(o.tutar, pay - alinan(k, o.no) + o.tutar));
  }
  function kismiFormu(f) {
    var k = kayitBul(YANLAR[f.yan], f.id), o = k.kismi.find(function (x) { return x.id === f.oid; }), altin = k.tip === "altin";
    /* Altın, kaydın kendi türünden adetle yazılır */
    f.birim = altin ? altinBul(k.altinTur).gram : 1;
    return {
      baslik: "Kısmi ödeme",
      ic: '<div class="tk-cift">' + alan("al-f-tutar", altin ? "Adet (" + altinBul(k.altinTur).label.toLocaleLowerCase("tr-TR") + ")" : "Tutar (" + sembol(k.doviz) + ")",
        girdi("al-f-tutar", o ? virgullu(yuvarla(o.tutar / f.birim)) : "", 'type="text" inputmode="decimal" placeholder="0"')) +
        alan("al-f-tarih", "Tarih", girdi("al-f-tarih", o ? o.tarih : hkBugun(), 'type="date"')) + "</div>" +
        '<p class="ar-yardim">' + (o ? "En çok " : "Kalan ") + miktarYaz(k, kismiSinir(k, o)) + (!o && k.tip === "taksit" ? ". Sıradaki taksitten düşer, fazlası sonrakilere geçer." : "") + "</p>",
      sil: o ? "Sil" : "", odak: o ? "" : "al-f-tutar"
    };
  }

  /** Seçili türün alanlarını gösterir, altına hesabı yazar. */
  function formYenile() {
    var f = _form;
    if (!f || f.tur !== "kayit") return;
    $("al-modal-ic").querySelectorAll("[data-tipler]").forEach(function (e) {
      e.classList.toggle("hidden", e.dataset.tipler.split(" ").indexOf(f.tip) < 0);
    });
    $("al-modal-ic").querySelectorAll(".al-sec button").forEach(function (b) {
      b.setAttribute("aria-pressed", String(b.dataset.deger === (b.dataset.is === "tip" ? f.tip : f.yeniYan)));
    });
    var bilgi = "İleri bir tarih yazarsanız ödeme günü sayılır.";
    if (f.tip === "taksit") {
      var tutar = tutarOku(deger("al-f-tutar")), n = taksitSayisiOku();
      bilgi = tutar > 0 && n ? n + " × " + tutarYaz(hkTaksitPaylari(tutar, n)[0], $("al-f-doviz").value) + " · son taksit " + ayYaz(ayEkle(deger("al-f-ay") || hkBugun(), n - 1)) : "Toplam tutar taksit sayısına bölünür.";
    } else if (f.tip === "altin") {
      var gram = adetOku(deger("al-f-adet")) * altinBul($("al-f-altin").value).gram;
      if (gram > 0) bilgi = sayi(gram) + " gr" + (_gramTL > 0 ? " ≈ " + para(gram * _gramTL) + " TL" : "") + ". " + bilgi;
    }
    $("al-f-bilgi").textContent = bilgi;
  }

  function formAc(f) {
    if (f.id && !kayitBul(YANLAR[f.yan], f.id)) return;
    _form = f;
    /* Geri al çubuğu Kaydet düğmesini örtmesin */
    hkGeriAlKapat();
    var o = { kayit: kayitFormu, taksit: taksitFormu, kismi: kismiFormu }[f.tur](f), m = $("al-modal");
    $("al-modal-baslik").textContent = o.baslik;
    $("al-modal-ic").innerHTML = o.ic + '<p class="tk-hata" id="al-hata" role="alert"></p>';
    $("al-sil").textContent = o.sil;
    $("al-sil").classList.toggle("hidden", !o.sil);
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
    $("al-modal").classList.add("hidden");
  }
  function hata(metin, id) {
    $("al-hata").textContent = metin;
    $(id).focus();
  }
  function deger(id) { return $(id).value.trim(); }
  function taksitSayisiOku() {
    var n = Number(deger("al-f-sayi"));
    return n % 1 === 0 && n >= 1 && n <= 360 ? n : 0;
  }

  /* Kaydedenler form eksikse hatayı yazar ve true döndürmez */
  function kayitKaydet(f) {
    var yan = YANLAR[f.yan], hedef = YANLAR[f.yeniYan], kisi = deger("al-f-kisi");
    if (!kisi) return hata("Kişi yazın.", "al-f-kisi");
    var k = { id: uid(), tip: f.tip, kisi: kisi, aciklama: deger("al-f-not"), kismi: [] };
    if (f.tip === "altin") {
      k.altinTur = $("al-f-altin").value;
      k.altinAdet = adetOku(deger("al-f-adet"));
      if (!(k.altinAdet > 0)) return hata("Adet yazın.", "al-f-adet");
    } else {
      k.tutar = tutarOku(deger("al-f-tutar"));
      k.doviz = $("al-f-doviz").value;
      if (!(k.tutar > 0)) return hata("Tutar yazın.", "al-f-tutar");
    }
    if (f.tip === "taksit") {
      k.taksitSayisi = taksitSayisiOku();
      k.basTarih = deger("al-f-ay");
      k.odemeler = {};
      if (!k.taksitSayisi) return hata("Taksit sayısını yazın.", "al-f-sayi");
      if (!/^\d{4}-\d{2}$/.test(k.basTarih)) return hata("İlk taksit ayını yıl-ay olarak yazın (2027-01).", "al-f-ay");
    } else {
      k.tarih = deger("al-f-tarih");
      k.odendi = false;
      if (!k.tarih) return hata("Tarih seçin.", "al-f-tarih");
    }
    var sira = yan.kayitlar.findIndex(function (x) { return x.id === f.id; });
    var eski = yan.kayitlar[sira];
    if (eski && eski.kismi.length) {
      if (eski.tip !== k.tip) return hata("Kısmi ödemesi olan kaydın türü değişmez. Önce kısmi ödemeleri silin.", "al-f-kisi");
      if (asil(k) < alinan(eski)) return hata("Kısmi ödemelerin toplamından (" + miktarYaz(k, alinan(eski)) + ") az olamaz.", f.tip === "altin" ? "al-f-adet" : "al-f-tutar");
    }
    if (sira >= 0) hkAlacakDuzenleBirlestir(eski, k);
    /* Taksitlerin tutarı değiştiyse kısmi ödemeler yeni taksitlere yeniden bölünür */
    if (eski && k.tip === "taksit" && (k.tutar !== eski.tutar || k.taksitSayisi !== eski.taksitSayisi)) {
      k.kismi = eski.kismi.filter(function (x) { return k.odemeler[x.no]; });
      eski.kismi.forEach(function (x) { if (!eski.odemeler[x.no]) k.kismi = k.kismi.concat(taksitlereBol(k, x.tutar, x.tarih)); });
    }
    if (sira >= 0 && hedef === yan) yan.kayitlar[sira] = k;
    else {
      if (sira >= 0) yan.kayitlar.splice(sira, 1);
      hedef.kayitlar.push(k);
    }
    _acik[hedef.key + "|" + kucuk(kisi)] = true;
    return true;
  }
  function taksitKaydet(f) {
    kayitBul(YANLAR[f.yan], f.id).odemeler[f.no] = hkAlacakOdemeSakla({ tarih: deger("al-f-tarih"), not: deger("al-f-not") });
    return true;
  }
  /** Ödemeyi sıradaki taksitlere böler */
  function taksitlereBol(k, tutar, tarih) {
    var l = [];
    taksitPlan(k).forEach(function (t) {
      var pay = Math.min(tutar, t.kalan);
      if (pay > 0) l.push({ id: uid(), tarih: tarih, tutar: pay, no: t.no - 1 });
      tutar = yuvarla(tutar - pay);
    });
    return l;
  }
  function kismiKaydet(f) {
    var yan = YANLAR[f.yan], k = kayitBul(yan, f.id), o = k.kismi.find(function (x) { return x.id === f.oid; });
    var tutar = yuvarla((k.tip === "altin" ? adetOku : tutarOku)(deger("al-f-tutar")) * f.birim), tarih = deger("al-f-tarih"), sinir = kismiSinir(k, o);
    if (!(tutar > 0)) return hata(k.tip === "altin" ? "Adet yazın." : "Tutar yazın.", "al-f-tutar");
    if (tutar > sinir) return hata("En çok " + miktarYaz(k, sinir) + " yazabilirsiniz.", "al-f-tutar");
    if (!tarih) return hata("Tarih seçin.", "al-f-tarih");
    if (o) {
      o.tutar = tutar;
      o.tarih = tarih;
      return true;
    }
    var yeni = k.tip === "taksit" ? taksitlereBol(k, tutar, tarih) : [{ id: uid(), tarih: tarih, tutar: tutar }];
    k.kismi = k.kismi.concat(yeni);
    hkGeriAlGoster(miktarYaz(k, tutar) + " " + yan.bitti.toLocaleLowerCase("tr-TR"), function () {
      var g = kayitBul(yan, f.id);
      if (!g) return;
      g.kismi = g.kismi.filter(function (x) { return !yeni.some(function (y) { return y.id === x.id; }); });
      return kaydetVeCiz(yan);
    });
    return true;
  }
  function kismiSil(yan, id, oid) {
    var k = kayitBul(yan, id), sira = k ? k.kismi.findIndex(function (x) { return x.id === oid; }) : -1;
    if (sira < 0) return;
    var silinen = k.kismi.splice(sira, 1)[0];
    hkGeriAlGoster("Kısmi ödeme silindi", function () {
      var g = kayitBul(yan, id);
      if (!g) return;
      hkGeriKoy(g.kismi, silinen, sira);
      return kaydetVeCiz(yan);
    });
    return kaydetVeCiz(yan);
  }
  async function formKaydet() {
    var f = _form, yan = YANLAR[f.yan];
    /* Form açıkken kayıt başka cihazdan silinmiş olabilir */
    var k = f.id && kayitBul(yan, f.id);
    if (f.id && (!k || (f.oid && !k.kismi.some(function (x) { return x.id === f.oid; })))) return formKapat();
    if ({ kayit: kayitKaydet, taksit: taksitKaydet, kismi: kismiKaydet }[f.tur](f) !== true) return;
    formKapat();
    /* Alacak ile borç arasında taşınan kayıt önce yeni yerine yazılır */
    if (f.yeniYan && f.yeniYan !== f.yan) {
      await kaydetVeCiz(YANLAR[f.yeniYan]);
      if (!f.id) return;
    }
    return kaydetVeCiz(yan);
  }

  function formdanSil() {
    var f = _form, yan = YANLAR[f.yan];
    formKapat();
    if (f.tur === "kismi") return kismiSil(yan, f.id, f.oid);
    if (f.tur === "taksit") return taksitYaz(yan, f.id, f.no, null, "Taksit yeniden açıldı");
    var sira = yan.kayitlar.findIndex(function (x) { return x.id === f.id; });
    if (sira < 0) return;
    var silinen = yan.kayitlar.splice(sira, 1)[0];
    hkGeriAlGoster("Kayıt silindi", function () {
      hkGeriKoy(yan.kayitlar, silinen, sira);
      return kaydetVeCiz(yan);
    });
    return kaydetVeCiz(yan);
  }

  /** Taksitin ödemesini yazar (null: ödenmedi) ve "Geri al" gösterir. */
  function taksitYaz(yan, id, no, odeme, metin) {
    function yaz(o) {
      var k = kayitBul(yan, id);
      if (!k || k.tip !== "taksit") return;
      if (o) k.odemeler[no] = o;
      else delete k.odemeler[no];
      return kaydetVeCiz(yan);
    }
    var k = kayitBul(yan, id);
    if (!k) return;
    var eski = k.odemeler[no];
    hkGeriAlGoster(metin, function () { return yaz(eski); });
    return yaz(odeme);
  }
  function tikle(yan, id) {
    function yaz(v) {
      var k = kayitBul(yan, id);
      if (!k) return;
      k.odendi = v;
      return kaydetVeCiz(yan);
    }
    var k = kayitBul(yan, id);
    if (!k) return;
    /* Kısmi ödemelerle kapandıysa son ödeme silinerek açılır */
    if (!k.odendi && !acikMi(k)) return k.kismi.length ? kismiSil(yan, id, k.kismi[k.kismi.length - 1].id) : undefined;
    var yeni = !k.odendi;
    hkGeriAlGoster(k.kisi + ": " + (yeni ? yan.bitti.toLocaleLowerCase("tr-TR") : "yeniden açıldı"), function () { return yaz(!yeni); });
    return yaz(yeni);
  }

  function tikla(e) {
    var b = e.target.closest("[data-is]");
    if (!b) return;
    var is = b.dataset.is, yan = YANLAR[b.dataset.yan], id = b.dataset.id;
    if (is === "kayit") formAc({ tur: "kayit", yan: yan.key, id: id, kisi: b.dataset.kisi });
    else if (is === "kismi") formAc({ tur: "kismi", yan: yan.key, id: id, oid: b.dataset.oid });
    else if (is === "tik") return tikle(yan, id);
    else if (is === "taksit") {
      var no = Number(b.dataset.no), k = kayitBul(yan, id);
      if (!k) return;
      var son = k.kismi.filter(function (x) { return x.no === no; }).pop();
      if (k.odemeler[no]) formAc({ tur: "taksit", yan: yan.key, id: id, no: no });
      else if (taksitPlan(k)[no].odendi) { if (son) formAc({ tur: "kismi", yan: yan.key, id: id, oid: son.id }); }
      else return taksitYaz(yan, id, no, true, ayYaz(ayEkle(k.basTarih, no)) + " taksiti " + yan.bitti.toLocaleLowerCase("tr-TR"));
    }
    else if (is === "kapat") formKapat();
    else if (!_form) return;
    else if (is === "kaydet") return formKaydet();
    else if (is === "sil") return formdanSil();
    else if (is === "tip" || is === "yan") {
      _form[is === "tip" ? "tip" : "yeniYan"] = b.dataset.deger;
      formYenile();
    }
  }

  function bagla(c) {
    var m = $("al-modal");
    c.addEventListener("click", tikla);
    /* toggle olayı yukarı çıkmaz, yakalama aşamasında dinlenir */
    c.addEventListener("toggle", function (e) {
      var key = e.target.dataset.ac;
      /* Arama kapananları kendisi açar; o hatırlanmaz */
      if (!key || (_ara && key.indexOf("kapanan|") === 0) || !!_acik[key] === e.target.open) return;
      _acik[key] = e.target.open;
    }, true);
    c.addEventListener("input", function (e) {
      if (e.target.id !== "al-ara") return formYenile();
      _ara = e.target.value;
      $("al-liste").innerHTML = listeHtml();
    });
    m.addEventListener("pointerdown", function (e) { _arkaBasildi = e.target === m; });
    m.addEventListener("click", function (e) {
      if (e.target === m && _arkaBasildi && Date.now() >= _modalKoruma) formKapat();
    });
    m.addEventListener("keydown", function (e) {
      if (e.key === "Escape") formKapat();
      /* Kişi alanında Enter, önerilen adı seçer */
      else if (e.key === "Enter" && e.target.tagName === "INPUT" && e.target.id !== "al-f-kisi") { e.preventDefault(); formKaydet(); }
    });
  }

  async function init() {
    if (window._fbDb) {
      var kim = hkYerelUid();
      if (kim !== _uid) {
        /* Başka hesabın kayıtları kalmaz */
        _uid = kim;
        _ara = "";
        YANLAR.alacak.kayitlar = [];
        YANLAR.borc.kayitlar = [];
      }
      await Promise.all([fbYukle(YANLAR.alacak), fbYukle(YANLAR.borc)]);
    }
    render();
    /* Altın fiyatı yalnız TL karşılığı içindir; liste onu beklemez */
    if (!_gramTL) altinFiyatYukle().then(function () { if (_gramTL > 0) render(); });
  }

  /** Yaklaşan ödemeler kutusu için kapanmamış borçlar */
  function acikBorclar() {
    return YANLAR.borc.kayitlar.filter(acikMi).map(function (k) {
      return {
        id: k.id, tip: k.tip, kisi: String(k.kisi || "?").trim(), aciklama: k.aciklama || "", tarih: k.tarih || "", tutar: k.tip === "altin" ? 0 : kalan(k), sembol: sembol(k.doviz),
        altin: k.tip === "altin" ? sayi(kalan(k) / altinBul(k.altinTur).gram) + " " + altinBul(k.altinTur).label.toLocaleLowerCase("tr-TR") : "", plan: k.tip === "taksit" ? taksitPlan(k).map(function (t) { return Object.assign(t, { tutar: t.odendi ? t.tutar : t.kalan }); }) : []
      };
    });
  }

  return { init: init, acikBorclar: acikBorclar };
})();
