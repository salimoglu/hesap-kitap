/* arabam.js — Araç takibi + araç giderleri */
var ArabamModule = (function () {
  var $ = function (id) { return document.getElementById(id); };

  var GIDER_KALEMLER = [
    { key: "yakit", label: "Yakıt" },
    { key: "bakim", label: "Bakım & onarım" },
    { key: "sigorta", label: "Sigorta (Trafik)" },
    { key: "kasko", label: "Kasko" },
    { key: "muayene", label: "Muayene" },
    { key: "mtv", label: "MTV" },
    { key: "lastik", label: "Lastik" },
    { key: "otopark", label: "Otopark / HGS / köprü" },
    { key: "yikama", label: "Yıkama & detay" },
    { key: "diger", label: "Diğer" }
  ];

  var ARAC_TIPLER = [
    { key: "otomobil", label: "Otomobil", emoji: "🚗" },
    { key: "suv", label: "SUV / crossover", emoji: "🚙" },
    { key: "panelvan", label: "Kompakt panelvan (Berlingo, Kangoo, Partner…)", emoji: "🚐" },
    { key: "kamyonet", label: "Kamyonet", emoji: "🚚" },
    { key: "pickup", label: "Pick-up", emoji: "🛻" },
    { key: "kamyon", label: "Çekici / kamyon", emoji: "🚛" },
    { key: "minibus", label: "Minibüs", emoji: "🚐" },
    { key: "otobus", label: "Otobüs", emoji: "🚌" },
    { key: "motosiklet", label: "Motosiklet", emoji: "🏍️" },
    { key: "elektrikli", label: "Elektrikli", emoji: "🔋" },
    { key: "diger", label: "Diğer", emoji: "🚗" }
  ];

  var EMOJI_LIST = (function () {
    var u = [];
    var ek = [
      "🚕", "🚓", "🚔", "🚒", "🚑", "🏎️", "🚎", "🚍", "🚌", "🚙",
      "🚚", "🚛", "🚜", "🛻", "🛺", "🏍️", "🛵", "🛴", "🚲", "⛽",
      "🔋", "⚡", "🅿️", "🛣️", "✨"
    ];
    ARAC_TIPLER.forEach(function (t) {
      if (u.indexOf(t.emoji) < 0) u.push(t.emoji);
    });
    ek.forEach(function (e) {
      if (u.indexOf(e) < 0) u.push(e);
    });
    return u;
  })();

  /* alan: bitiş tarihinin araçtaki yeri; uzat: formdaki kısa yol yılları */
  var TAKIPLER = [
    { tip: "km", ad: "Km" },
    { tip: "bakim", ad: "Bakım" },
    { tip: "muayene", ad: "Muayene", alan: "muayeneTarih", uzat: [1, 2] },
    { tip: "sigorta", ad: "Trafik sigortası", alan: "sigortaTarih", uzat: [1] },
    { tip: "kasko", ad: "Kasko", alan: "kaskoTarih", uzat: [1] }
  ];

  var _araclar = [];
  var _uid = null, _nesil = 0;
  /* Ekranda açık duranlar; yeniden çizimde korunur */
  var _acik = {}, _acikYil = {}, _tumGider = {};
  /* Açık form: {tur: "gider" | "takip" | "arac", aid, id, tip, emoji} */
  var _form = null, _modalKoruma = 0, _arkaBasildi = false;

  function takipBul(tip) { return TAKIPLER.find(function (x) { return x.tip === tip; }); }
  function aracBul(id) { return _araclar.find(function (a) { return a.id === id; }); }
  function aracAdi(a) { return ((a.marka || "") + " " + (a.model || "")).trim() || tipLabel(a.aracTip); }
  function sirali() {
    return _araclar.slice().sort(function (a, b) { return (a.plaka || "").localeCompare(b.plaka || "", "tr"); });
  }
  function bugunStr() { return ymdFromDate(new Date()); }

  function mp(n) {
    return Number(n || 0).toLocaleString("tr-TR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  }

  function muid() {
    return "ar" + Date.now() + "_" + Math.random().toString(36).substr(2, 5);
  }

  function mTarih(t) {
    if (!t) return "—";
    var p = t.split("-");
    return p.length === 3 ? p[2] + "." + p[1] + "." + p[0] : t;
  }

  function kalemLabel(key) {
    var f = GIDER_KALEMLER.find(function (x) { return x.key === key; });
    return f ? f.label : key || "—";
  }

  function tipLabel(key) {
    var f = ARAC_TIPLER.find(function (x) { return x.key === key; });
    return f ? f.label : "Otomobil";
  }

  function tipVarsayilanEmoji(key) {
    var f = ARAC_TIPLER.find(function (x) { return x.key === key; });
    return f ? f.emoji : "🚗";
  }

  function aracEmojiGoster(a) {
    if (!a) return "🚗";
    var e = a.aracEmoji;
    if (e && String(e).trim()) return String(e).trim().slice(0, 12);
    return tipVarsayilanEmoji(a.aracTip || "otomobil");
  }

  function parseYmd(str) {
    if (!str || typeof str !== "string") return null;
    var p = str.split("-");
    if (p.length !== 3) return null;
    var y = parseInt(p[0], 10);
    var m = parseInt(p[1], 10) - 1;
    var d = parseInt(p[2], 10);
    if (isNaN(y) || isNaN(m) || isNaN(d)) return null;
    return new Date(y, m, d);
  }

  function ymdFromDate(d) {
    if (!d || isNaN(d.getTime())) return "";
    return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
  }

  /** Bitiş tarihine kalan gün (negatif = süresi geçmiş). */
  function gunKaldi(tarihStr) {
    var hedef = parseYmd(tarihStr);
    if (!hedef) return null;
    var bugun = new Date();
    bugun.setHours(0, 0, 0, 0);
    hedef.setHours(0, 0, 0, 0);
    return Math.round((hedef - bugun) / 86400000);
  }

  function bakimSonrakiKm(a) {
    if (!a) return null;
    var son = Number(a.bakimSonKm);
    var per = Number(a.bakimPeriyodKm);
    if (isNaN(per) || per <= 0) per = 10000;
    if (isNaN(son) || son < 0) return null;
    return son + per;
  }

  function bakimSonrakiTarih(a) {
    if (!a || !a.bakimSonTarih) return null;
    var d = parseYmd(a.bakimSonTarih);
    if (!d) return null;
    var ay = Number(a.bakimPeriyodAy);
    if (isNaN(ay) || ay <= 0) ay = 12;
    var hedef = new Date(d.getFullYear(), d.getMonth() + ay, d.getDate());
    return ymdFromDate(hedef);
  }

  function kmKaldiBakim(a) {
    var hedef = bakimSonrakiKm(a);
    var guncel = Number(a.guncelKm);
    if (hedef === null || isNaN(guncel) || guncel < 0) return null;
    return Math.round(hedef - guncel);
  }

  function aracNormalize(a) {
    if (!a) return a;
    if (!Array.isArray(a.belgeGecmisi)) a.belgeGecmisi = [];
    if (!Array.isArray(a.giderler)) a.giderler = [];
    if (a.belgeGecmisi.length) {
      belgeAnlikYenile(a);
      return a;
    }
    var now = bugunStr();
    if (a.bakimSonTarih) {
      a.belgeGecmisi.push({
        id: muid(),
        tip: "bakim",
        tarih: a.bakimSonTarih,
        km: a.bakimSonKm || "",
        not: "Mevcut kayıttan aktarıldı",
        olusturma: now
      });
    }
    if (a.muayeneTarih) {
      a.belgeGecmisi.push({ id: muid(), tip: "muayene", bitis: a.muayeneTarih, tarih: a.muayeneTarih, olusturma: now });
    }
    if (a.sigortaTarih) {
      a.belgeGecmisi.push({ id: muid(), tip: "sigorta", bitis: a.sigortaTarih, tarih: a.sigortaTarih, olusturma: now });
    }
    if (a.kaskoTarih) {
      a.belgeGecmisi.push({ id: muid(), tip: "kasko", bitis: a.kaskoTarih, tarih: a.kaskoTarih, olusturma: now });
    }
    if (a.guncelKm !== "" && a.guncelKm != null && !isNaN(Number(a.guncelKm))) {
      a.belgeGecmisi.push({ id: muid(), tip: "km", tarih: now, km: Number(a.guncelKm), olusturma: now });
    }
    belgeAnlikYenile(a);
    return a;
  }

  function belgeGecmisEkle(a, kayit) {
    if (!a) return;
    if (!Array.isArray(a.belgeGecmisi)) a.belgeGecmisi = [];
    a.belgeGecmisi.unshift(Object.assign({ id: muid(), olusturma: bugunStr() }, kayit));
  }

  function belgeKayitUygula(a, tip, tarih, km, not) {
    if (!a || !tip) return;
    var bugun = bugunStr();
    var kayit = { tip: tip, not: not || "" };
    if (tip === "bakim") {
      kayit.tarih = tarih || bugun;
      kayit.km = km !== "" && km != null ? km : "";
      a.bakimSonTarih = kayit.tarih;
      if (kayit.km !== "") a.bakimSonKm = kayit.km;
    } else if (tip === "muayene") {
      kayit.bitis = tarih;
      kayit.tarih = bugun;
      a.muayeneTarih = tarih;
    } else if (tip === "sigorta") {
      kayit.bitis = tarih;
      kayit.tarih = bugun;
      a.sigortaTarih = tarih;
    } else if (tip === "kasko") {
      kayit.bitis = tarih;
      kayit.tarih = bugun;
      a.kaskoTarih = tarih;
    } else if (tip === "km") {
      kayit.tarih = bugun;
      kayit.km = km;
      a.guncelKm = km;
    }
    belgeGecmisEkle(a, kayit);
  }

  function belgeGecmisSatirMetni(r) {
    if (r.tip === "bakim") {
      return mTarih(r.tarih) + (r.km !== "" && r.km != null ? " · " + Number(r.km).toLocaleString("tr-TR") + " km" : "");
    }
    if (r.tip === "km") {
      return Number(r.km).toLocaleString("tr-TR") + " km";
    }
    if (r.bitis) return "Bitiş " + mTarih(r.bitis);
    return mTarih(r.tarih || r.olusturma);
  }

  function belgeAnlikYenile(a) {
    if (!a) return;
    var bakim = tipBelgeGecmisListesi(a, "bakim")[0];
    var muayene = tipBelgeGecmisListesi(a, "muayene")[0];
    var sigorta = tipBelgeGecmisListesi(a, "sigorta")[0];
    var kasko = tipBelgeGecmisListesi(a, "kasko")[0];
    if (bakim) {
      a.bakimSonTarih = bakim.tarih || "";
      a.bakimSonKm = bakim.km !== "" && bakim.km != null ? bakim.km : "";
    } else {
      a.bakimSonTarih = "";
      a.bakimSonKm = "";
    }
    a.muayeneTarih = muayene ? (muayene.bitis || muayene.tarih || "") : "";
    a.sigortaTarih = sigorta ? (sigorta.bitis || sigorta.tarih || "") : "";
    a.kaskoTarih = kasko ? (kasko.bitis || kasko.tarih || "") : "";
    var kmKayit = tipBelgeGecmisListesi(a, "km")[0];
    if (kmKayit && kmKayit.km !== "" && kmKayit.km != null && !isNaN(Number(kmKayit.km))) {
      /* Son km kaydından sonra daha yüksek km ile bakım girildiyse o geçerlidir */
      var sonra = bakim && (bakim.olusturma || "") >= (kmKayit.olusturma || "");
      a.guncelKm = Math.max(Number(kmKayit.km), sonra ? Number(a.bakimSonKm) || 0 : 0);
      return;
    }
    var enYuksek = null;
    (a.belgeGecmisi || []).forEach(function (r) {
      if (r.km === "" || r.km == null || isNaN(Number(r.km))) return;
      var n = Number(r.km);
      if (enYuksek === null || n > enYuksek) enYuksek = n;
    });
    a.guncelKm = enYuksek === null ? "" : enYuksek;
  }

  function tipBelgeGecmisListesi(a, tip) {
    var list = (a.belgeGecmisi || []).filter(function (r) { return r.tip === tip; });
    list.sort(function (x, y) {
      var dx = x.olusturma || x.tarih || x.bitis || "";
      var dy = y.olusturma || y.tarih || y.bitis || "";
      /* Aynı gün girilenlerde numarası büyük olan yenidir */
      return dy.localeCompare(dx) || String(y.id).localeCompare(String(x.id));
    });
    return list;
  }

  /** Gider tarihinden takvim yılı (YYYY-MM-DD); yoksa "_" */
  function giderYilStr(tarih) {
    if (!tarih || typeof tarih !== "string") return "_";
    var m = tarih.match(/^(\d{4})/);
    return m ? m[1] : "_";
  }

  function buguneKadarYilGunSayisi(yilStr) {
    var n = new Date();
    var y = n.getFullYear();
    if (String(yilStr) !== String(y)) return 0;
    var ilk = new Date(y, 0, 1);
    var bugun = new Date(y, n.getMonth(), n.getDate());
    return Math.max(1, Math.round((bugun - ilk) / 86400000) + 1);
  }

  /* —— Hesap —— */
  function kmYaz(n) { return Number(n).toLocaleString("tr-TR") + " km"; }
  function kalanYaz(n, birim) {
    if (n === 0) return birim === "gün" ? "Bugün" : "Doldu";
    return Math.abs(n).toLocaleString("tr-TR") + " " + birim + (n < 0 ? " geçti" : " kaldı");
  }
  /** 2 geçti, 1 yaklaştı, 0 iyi, -1 bilinmiyor */
  function seviye(kalan, esik) {
    if (kalan === null) return -1;
    return kalan < 0 ? 2 : kalan <= esik ? 1 : 0;
  }

  /** Takip satırları: ana (kalan), alt (hedef) ve seviye. */
  function takipDurumlari(a) {
    return TAKIPLER.map(function (t) {
      var s = { tip: t.tip, ad: t.ad, ana: "", alt: "", seviye: -1 };
      if (t.tip === "km") {
        if (Number(a.guncelKm) > 0) s.ana = kmYaz(a.guncelKm);
      } else if (t.tip === "bakim") {
        var tarih = bakimSonrakiTarih(a), gun = gunKaldi(tarih);
        var hedefKm = a.bakimSonKm === "" || a.bakimSonKm == null ? null : bakimSonrakiKm(a);
        var km = hedefKm === null || !(Number(a.guncelKm) > 0) ? null : kmKaldiBakim(a);
        var sg = seviye(gun, 30), sk = seviye(km, 1000);
        s.seviye = Math.max(sg, sk);
        /* Hangisi daha acilse o yazılır */
        if (s.seviye >= 0) s.ana = sk >= sg ? kalanYaz(km, "km") : kalanYaz(gun, "gün");
        s.alt = [hedefKm === null ? "" : kmYaz(hedefKm), tarih ? mTarih(tarih) : ""].filter(Boolean).join(" veya ");
      } else {
        var kalan = gunKaldi(a[t.alan]);
        s.seviye = seviye(kalan, 30);
        if (kalan !== null) { s.ana = kalanYaz(kalan, "gün"); s.alt = mTarih(a[t.alan]); }
      }
      return s;
    });
  }

  function giderOzeti(araclar) {
    var yil = String(new Date().getFullYear()), o = { toplam: 0, buYil: 0, yillar: {} };
    araclar.forEach(function (a) {
      a.giderler.forEach(function (g) {
        var t = Number(g.tutar) || 0, y = giderYilStr(g.tarih);
        var k = o.yillar[y] || (o.yillar[y] = { yil: y, toplam: 0, kalemler: {} });
        o.toplam += t;
        if (y === yil) o.buYil += t;
        k.toplam += t;
        k.kalemler[g.kalem] = (k.kalemler[g.kalem] || 0) + t;
      });
    });
    return o;
  }

  /** 1.500,50 / 1500.5 / 1.500 — Türkçe tutar yazımı. */
  function tutarOku(v) {
    var s = String(v || "").replace(/\s/g, "");
    if (s.lastIndexOf(",") > s.lastIndexOf(".")) s = s.replace(/\./g, "").replace(",", ".");
    else if (s.indexOf(",") >= 0) s = s.replace(/,/g, "");
    else if (/^\d{1,3}(\.\d{3})+$/.test(s)) s = s.replace(/\./g, "");
    var n = Number(s);
    return isFinite(n) ? Math.round(n * 100) / 100 : 0;
  }
  function kmOku(v) {
    var s = String(v || "").replace(/\D/g, "");
    return s ? Number(s) : "";
  }

  /* —— Bulut —— */
  async function fbYukle() {
    if (!window._fbDb) return;
    var uid = hkYerelUid(), nesil = ++_nesil;
    try {
      var v = await fbRtdbOku("arabam");
      /* Beklerken kayıt yapıldıysa eski liste üstüne yazılmaz */
      if (nesil !== _nesil) return;
      _araclar = v ? Object.values(v) : [];
      _araclar.forEach(aracNormalize);
    } catch (e) {
      /* Okunamazsa eldeki kayıtlar kalır; başka hesabınki kalmaz */
      if (nesil === _nesil && uid !== _uid) _araclar = [];
      console.error("[Arabam] yukle", (e && e.code) || e.message || e);
    }
    _uid = uid;
  }

  async function fbKaydet() {
    _nesil++;
    if (!window._fbDb) return;
    try {
      var obj = {};
      _araclar.forEach(function (a) { obj[a.id] = a; });
      await fbRtdbRef("arabam").set(obj);
    } catch (e) {
      console.error("[Arabam] kaydet", e);
    }
  }
  function kaydetVeCiz() {
    render();
    return fbKaydet();
  }

  /* —— Ekran —— */
  function takipHtml(a) {
    return '<div class="ar-takip">' + takipDurumlari(a).map(function (s) {
      return '<button type="button" class="ar-satir" data-is="takip" data-arac="' + hkEsc(a.id) + '" data-tip="' + s.tip + '">' +
        '<i class="bk-nokta ar-s' + s.seviye + '"></i><span class="bk-kalem-ad"><b>' + s.ad + "</b>" + (s.alt ? "<span>" + hkEsc(s.alt) + "</span>" : "") + "</span>" +
        '<span class="ar-kalan ar-s' + s.seviye + (s.ana ? "" : " ar-yok") + '">' + (s.ana || "+ Gir") + "</span></button>";
    }).join("") + "</div>";
  }

  function giderlerHtml(a, cokArac) {
    var id = hkEsc(a.id);
    var h = '<div class="ar-gider"><div class="bk-kutu-bas"><h3>Giderler' +
      (cokArac ? ' <span class="ar-gider-not">bu yıl ' + mp(giderOzeti([a]).buYil) + " TL</span>" : "") + "</h3>";
    if (cokArac) h += '<button type="button" class="bk-link" data-is="gider" data-arac="' + id + '">+ Gider</button>';
    h += "</div>";
    if (!a.giderler.length) return h + '<p class="bk-not">Henüz gider yok.</p></div>';
    var liste = a.giderler.slice().sort(function (x, y) {
      return (y.tarih || "").localeCompare(x.tarih || "") || String(y.id).localeCompare(String(x.id));
    });
    var gorunen = _tumGider[a.id] ? liste : liste.slice(0, 5);
    h += gorunen.map(function (g) {
      return '<button type="button" class="bk-kayit" data-is="gider" data-arac="' + id + '" data-id="' + hkEsc(g.id) + '" title="Düzenle">' +
        '<span class="bk-kayit-tarih">' + hkEsc(mTarih(g.tarih)) + '</span><span class="bk-kayit-ad">' + hkEsc(kalemLabel(g.kalem)) +
        (g.aciklama ? ' <span class="ar-gider-not">' + hkEsc(g.aciklama) + "</span>" : "") + "</span><b>" + mp(g.tutar) + "</b></button>";
    }).join("");
    if (liste.length > gorunen.length) {
      h += '<button type="button" class="bk-daha" data-is="tumu" data-arac="' + id + '">Tümünü göster (' + liste.length + ")</button>";
    }
    return h + yillarHtml(a) + "</div>";
  }

  function yillarHtml(a) {
    var yillar = giderOzeti([a]).yillar;
    var liste = Object.keys(yillar).sort(function (x, y) { return x === "_" ? 1 : y === "_" ? -1 : y.localeCompare(x); })
      .map(function (y) { return yillar[y]; });
    var enCok = Math.max.apply(null, liste.map(function (y) { return y.toplam; }));
    return '<div class="bk-kutu-bas ar-yil-bas"><h3>Yıllara göre</h3></div>' + liste.map(function (y) {
      var key = a.id + "|" + y.yil;
      return '<details class="bk-donem ar-yil" data-yil="' + hkEsc(key) + '"' + (_acikYil[key] ? " open" : "") + "><summary><span>" +
        (y.yil === "_" ? "Tarihsiz" : y.yil) + '</span><span class="bk-donem-cubuk" aria-hidden="true"><i style="width:' +
        (enCok > 0 ? Math.round(y.toplam / enCok * 100) : 0) + '%"></i></span><span>' + mp(y.toplam) + '</span></summary><div class="bk-donem-ic">' +
        Object.keys(y.kalemler).sort(function (p, q) { return y.kalemler[q] - y.kalemler[p]; }).map(function (k) {
          return '<div class="bk-donem-satir"><span>' + hkEsc(kalemLabel(k)) + "</span><b>" + mp(y.kalemler[k]) + "</b></div>";
        }).join("") + "</div></details>";
    }).join("");
  }

  function aracHtml(a, cokArac) {
    var bas = '<span class="ar-emoji" aria-hidden="true">' + hkEsc(aracEmojiGoster(a)) + '</span><span class="bk-kalem-ad"><b>' +
      hkEsc(a.plaka || "—") + "</b><span>" + hkEsc(aracAdi(a)) + "</span></span>";
    var ic = '<div class="ar-ic">' + takipHtml(a) + giderlerHtml(a, cokArac) + "</div>";
    var duzenle = '<button type="button" class="bk-link" data-is="arac" data-arac="' + hkEsc(a.id) + '">Aracı düzenle</button>';
    if (!cokArac) return '<section class="bk-kutu"><div class="ar-bas">' + bas + duzenle + "</div>" + ic + "</section>";
    var acil = takipDurumlari(a).filter(function (s) { return s.seviye > 0; }).sort(function (x, y) { return y.seviye - x.seviye; });
    if (acil.length) {
      bas += '<span class="ar-kalan ar-s' + acil[0].seviye + '"><small>' + acil[0].ad + (acil.length > 1 ? " +" + (acil.length - 1) : "") +
        "</small>" + acil[0].ana + "</span>";
    }
    return '<details class="bk-kutu" data-arac="' + hkEsc(a.id) + '"' + (_acik[a.id] ? " open" : "") + '><summary class="ar-bas">' + bas +
      "</summary>" + ic + '<div class="ar-alt">' + duzenle + "</div></details>";
  }

  function ekranHtml() {
    if (!_araclar.length) {
      return '<section class="bk-kutu ar-bos"><span aria-hidden="true">🚗</span><p>Muayene, sigorta, bakım ve giderleri takip etmek için aracınızı ekleyin.</p>' +
        '<button type="button" class="btn-primary" data-is="arac">+ Araç ekle</button></section>';
    }
    var o = giderOzeti(_araclar), cok = _araclar.length > 1;
    var gun = buguneKadarYilGunSayisi(new Date().getFullYear());
    return '<section class="bk-kutu bk-ozet"><div class="bk-ozet-ust"><div><div class="bk-ozet-l">Bu yılki gider</div><div class="bk-ozet-t">' +
      mp(o.buYil) + ' TL</div><div class="bk-ozet-l">Günde ' + mp(o.buYil / gun) + " TL · Toplam " + mp(o.toplam) + " TL</div></div>" +
      '<div class="bk-ozet-btn"><button type="button" class="btn-primary" data-is="gider">+ Gider</button>' +
      '<button type="button" class="btn-secondary" data-is="arac">+ Araç</button></div></div></section>' +
      sirali().map(function (a) { return aracHtml(a, cok); }).join("");
  }

  function render() {
    var c = $("arabam-container");
    if (!c) return;
    if (!$("ar-ekran")) {
      c.innerHTML = '<div class="bk-wrap" id="ar-ekran"></div>' +
        '<div class="bk-modal-overlay hidden" id="ar-modal"><div class="modal-box modal-sm" role="dialog" aria-labelledby="ar-modal-baslik">' +
        '<div class="modal-header"><h2 class="modal-title" id="ar-modal-baslik"></h2>' +
        '<button type="button" class="modal-close" data-is="kapat" aria-label="Kapat">&#10005;</button></div>' +
        '<div class="modal-body" id="ar-modal-ic"></div><div class="modal-footer">' +
        '<button type="button" class="btn-danger" id="ar-sil" data-is="sil">Sil</button>' +
        '<button type="button" class="btn-secondary" data-is="kapat">İptal</button>' +
        '<button type="button" class="btn-primary" data-is="kaydet">Kaydet</button></div></div></div>';
      bagla(c);
    }
    var e = $("ar-ekran"), ust = e.scrollTop;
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
  function secim(id, liste, secili) {
    return '<select id="' + id + '" class="field-select">' + liste.map(function (x) {
      return '<option value="' + hkEsc(x.key) + '"' + (x.key === secili ? " selected" : "") + ">" + hkEsc(x.label) + "</option>";
    }).join("") + "</select>";
  }
  var TUTAR = 'type="text" inputmode="decimal" placeholder="0,00"', SAYI = 'type="text" inputmode="numeric"';

  function giderFormu(f) {
    var a = aracBul(f.aid), g = f.id && a.giderler.find(function (x) { return x.id === f.id; });
    var h = "";
    if (_araclar.length > 1) {
      h += alan("ar-f-arac", "Araç", secim("ar-f-arac", sirali().map(function (x) { return { key: x.id, label: x.plaka + " · " + aracAdi(x) }; }), f.aid));
    }
    h += '<div class="tk-cift">' + alan("ar-f-tutar", "Tutar (TL)", girdi("ar-f-tutar", g ? String(g.tutar).replace(".", ",") : "", TUTAR)) +
      alan("ar-f-tarih", "Tarih", girdi("ar-f-tarih", g ? g.tarih : bugunStr(), 'type="date"')) + "</div>";
    h += alan("ar-f-kalem", "Tür", secim("ar-f-kalem", GIDER_KALEMLER, g ? g.kalem : "yakit"));
    h += alan("ar-f-not", "Not", girdi("ar-f-not", g ? g.aciklama || "" : "", 'type="text" maxlength="120" placeholder="İsteğe bağlı"'));
    return { baslik: g ? "Gideri düzenle" : "Gider ekle", ic: h, sil: !!g, odak: g ? "" : "ar-f-tutar" };
  }

  /** Süresi dolmamışsa eski bitişten, dolmuşsa bugünden uzatır. */
  function uzatilmis(a, t, yil) {
    var bugun = bugunStr(), d = parseYmd(a[t.alan] > bugun ? a[t.alan] : bugun);
    return ymdFromDate(new Date(d.getFullYear() + yil, d.getMonth(), d.getDate()));
  }

  function takipFormu(f) {
    var a = aracBul(f.aid), t = takipBul(f.tip), h = "";
    if (t.tip === "km") {
      h += alan("ar-f-km", "Güncel km", girdi("ar-f-km", a.guncelKm, SAYI));
    } else if (t.tip === "bakim") {
      h += '<div class="tk-cift">' + alan("ar-f-tarih", "Bakım tarihi", girdi("ar-f-tarih", bugunStr(), 'type="date"')) +
        alan("ar-f-km", "Bakımdaki km", girdi("ar-f-km", a.guncelKm, SAYI)) + "</div>";
    } else {
      h += alan("ar-f-tarih", "Bitiş tarihi", girdi("ar-f-tarih", a[t.alan] || "", 'type="date"'));
      h += '<div class="bk-isler">' + t.uzat.map(function (y) {
        return '<button type="button" data-is="uzat" data-tarih="' + uzatilmis(a, t, y) + '">' + y + " yıl uzat</button>";
      }).join("") + "</div>";
    }
    if (t.tip !== "km") {
      h += alan("ar-f-tutar", "Ödenen tutar (TL)", girdi("ar-f-tutar", "", TUTAR)) + '<p class="ar-yardim">İsteğe bağlı. Yazarsanız giderlere de eklenir.</p>';
    }
    var gecmis = tipBelgeGecmisListesi(a, t.tip);
    if (gecmis.length) {
      h += '<details class="ar-gecmis"' + (f.gecmisAcik ? " open" : "") + "><summary>Geçmiş (" + gecmis.length + ")</summary>" + gecmis.map(function (r) {
        return '<div class="ar-gecmis-satir"><span>' + hkEsc((t.tip === "km" ? mTarih(r.tarih) + " · " : "") + belgeGecmisSatirMetni(r)) +
          '</span><button type="button" class="row-action-btn sil" data-is="gecmis-sil" data-id="' + hkEsc(r.id) + '" aria-label="Sil">&#10005;</button></div>';
      }).join("") + "</details>";
    }
    return { baslik: t.ad, ic: h, sil: false, odak: t.tip === "km" ? "ar-f-km" : "" };
  }

  function aracFormu(f) {
    var a = aracBul(f.aid) || {};
    f.emoji = aracEmojiGoster(a);
    var h = alan("ar-f-plaka", "Plaka", girdi("ar-f-plaka", a.plaka || "", 'type="text" maxlength="20" placeholder="34 ABC 123"'));
    h += '<div class="tk-cift">' + alan("ar-f-marka", "Marka", girdi("ar-f-marka", a.marka || "", 'type="text" maxlength="40" placeholder="Toyota"')) +
      alan("ar-f-model", "Model", girdi("ar-f-model", a.model || "", 'type="text" maxlength="40" placeholder="Corolla"')) + "</div>";
    h += alan("ar-f-tipi", "Araç tipi", secim("ar-f-tipi", ARAC_TIPLER, a.aracTip || "otomobil"));
    h += '<div class="tk-cift">' + alan("ar-f-perkm", "Bakım aralığı (km)", girdi("ar-f-perkm", a.bakimPeriyodKm || 10000, SAYI)) +
      alan("ar-f-peray", "Bakım aralığı (ay)", girdi("ar-f-peray", a.bakimPeriyodAy || 12, SAYI)) + "</div>";
    h += '<details class="ar-gecmis"><summary>Simge seç</summary><div class="ar-simgeler">' + EMOJI_LIST.map(function (e) {
      return '<button type="button" data-is="simge" aria-pressed="' + (e === f.emoji) + '">' + e + "</button>";
    }).join("") + "</div></details>";
    return { baslik: a.id ? "Aracı düzenle" : "Araç ekle", ic: h, sil: !!a.id, odak: a.id ? "" : "ar-f-plaka" };
  }

  function formCiz() {
    var o = { gider: giderFormu, takip: takipFormu, arac: aracFormu }[_form.tur](_form);
    $("ar-modal-baslik").textContent = o.baslik;
    $("ar-modal-ic").innerHTML = o.ic + '<p class="tk-hata" id="ar-hata" role="alert"></p>';
    $("ar-sil").classList.toggle("hidden", !o.sil);
    return o.odak;
  }
  function formAc(f) {
    _form = f;
    var odak = formCiz(), m = $("ar-modal");
    /* Açan dokunuş formun üstüne düşmesin */
    _modalKoruma = Date.now() + 450;
    m.classList.remove("hidden");
    m.style.pointerEvents = "none";
    setTimeout(function () {
      m.style.pointerEvents = "";
      if (_form === f && odak) $(odak).focus();
    }, 350);
  }
  function formKapat() {
    _form = null;
    $("ar-modal").classList.add("hidden");
  }
  function hata(metin, id) {
    $("ar-hata").textContent = metin;
    $(id).focus();
  }
  function deger(id) { return $(id).value.trim(); }

  /* Kaydedenler form eksikse hatayı yazar ve true döndürmez */
  function giderKaydet(f) {
    var eski = aracBul(f.aid), hedef = _araclar.length > 1 && $("ar-f-arac") ? aracBul($("ar-f-arac").value) || eski : eski;
    var tutar = tutarOku(deger("ar-f-tutar")), tarih = deger("ar-f-tarih");
    if (!(tutar > 0)) return hata("Tutar yazın.", "ar-f-tutar");
    if (!tarih) return hata("Tarih seçin.", "ar-f-tarih");
    var g = { id: f.id || muid(), tarih: tarih, tutar: tutar, kalem: $("ar-f-kalem").value, aciklama: deger("ar-f-not") };
    if (f.id) eski.giderler = eski.giderler.filter(function (x) { return x.id !== f.id; });
    hedef.giderler.push(g);
    _acik[hedef.id] = true;
    return true;
  }

  function takipKaydet(f) {
    var a = aracBul(f.aid), kmMi = f.tip === "km";
    var tarih = kmMi ? "" : deger("ar-f-tarih"), km = $("ar-f-km") ? kmOku(deger("ar-f-km")) : "";
    var tutarMetin = kmMi ? "" : deger("ar-f-tutar"), tutar = tutarOku(tutarMetin);
    if (kmMi && km === "") return hata("Km yazın.", "ar-f-km");
    if (!kmMi && !tarih) return hata("Tarih seçin.", "ar-f-tarih");
    if (tutarMetin && !(tutar > 0)) return hata("Tutarı sayı olarak yazın.", "ar-f-tutar");
    belgeKayitUygula(a, f.tip, tarih, km, "");
    belgeAnlikYenile(a);
    if (tutar > 0) a.giderler.push({ id: muid(), tarih: f.tip === "bakim" ? tarih : bugunStr(), tutar: tutar, kalem: f.tip, aciklama: "" });
    return true;
  }

  function aracKaydet(f) {
    var plaka = deger("ar-f-plaka").toLocaleUpperCase("tr");
    if (!plaka) return hata("Plaka yazın.", "ar-f-plaka");
    var a = aracBul(f.aid);
    if (!a) {
      a = {
        id: muid(), sigortaTarih: "", muayeneTarih: "", kaskoTarih: "", guncelKm: "", bakimSonTarih: "", bakimSonKm: "",
        belgeGecmisi: [], giderler: []
      };
      _araclar.push(a);
      _acik[a.id] = true;
    }
    a.plaka = plaka;
    a.marka = deger("ar-f-marka");
    a.model = deger("ar-f-model");
    a.aracTip = $("ar-f-tipi").value;
    a.aracEmoji = f.emoji;
    a.bakimPeriyodKm = kmOku(deger("ar-f-perkm")) || 10000;
    a.bakimPeriyodAy = kmOku(deger("ar-f-peray")) || 12;
    return true;
  }

  function formKaydet() {
    var f = _form;
    /* Form açıkken araç başka cihazdan silinmiş olabilir */
    if (f.aid && !aracBul(f.aid)) return formKapat();
    if ({ gider: giderKaydet, takip: takipKaydet, arac: aracKaydet }[f.tur](f) !== true) return;
    formKapat();
    return kaydetVeCiz();
  }

  /** Kaydı çıkarır ve "Geri al" gösterir. liste(): kaydın o anki listesi; sonra(): çizimden önce çalışır. */
  function sil(liste, id, metin, sonra) {
    var l = liste(), sira = l ? l.findIndex(function (x) { return x.id === id; }) : -1;
    if (sira < 0) return;
    var silinen = l.splice(sira, 1)[0];
    function bitir() {
      if (sonra) sonra();
      return kaydetVeCiz();
    }
    hkGeriAlGoster(metin, function () {
      var g = liste();
      if (!g) return;
      hkGeriKoy(g, silinen, sira);
      return bitir();
    });
    return bitir();
  }
  function formdanSil() {
    var f = _form;
    if (f.tur === "arac") {
      if (!confirm("Bu aracı ve tüm gider kayıtlarını silmek istiyor musunuz?")) return;
      formKapat();
      return sil(function () { return _araclar; }, f.aid, "Araç silindi");
    }
    formKapat();
    return sil(function () { var a = aracBul(f.aid); return a && a.giderler; }, f.id, "Gider silindi");
  }
  function gecmisSil(id) {
    var f = _form;
    f.gecmisAcik = true;
    return sil(function () { var a = aracBul(f.aid); return a && a.belgeGecmisi; }, id, "Kayıt silindi", function () {
      belgeAnlikYenile(aracBul(f.aid));
      if (_form === f) formCiz();
    });
  }

  function simgeSec(emoji) {
    _form.emoji = emoji;
    $("ar-modal-ic").querySelectorAll('[data-is="simge"]').forEach(function (b) {
      b.setAttribute("aria-pressed", String(b.textContent === emoji));
    });
  }

  function tikla(e) {
    var b = e.target.closest("[data-is]");
    if (!b) return;
    var is = b.dataset.is, aid = b.dataset.arac;
    if (is === "gider") {
      var acik = sirali().filter(function (a) { return _acik[a.id]; })[0];
      formAc({ tur: "gider", aid: aid || (acik || sirali()[0]).id, id: b.dataset.id });
    }
    else if (is === "takip") formAc({ tur: "takip", aid: aid, tip: b.dataset.tip });
    else if (is === "arac") formAc({ tur: "arac", aid: aid });
    else if (is === "tumu") { _tumGider[aid] = true; render(); }
    else if (is === "kapat") formKapat();
    else if (!_form) return;
    else if (is === "kaydet") return formKaydet();
    else if (is === "sil") return formdanSil();
    else if (is === "gecmis-sil") return gecmisSil(b.dataset.id);
    else if (is === "uzat") $("ar-f-tarih").value = b.dataset.tarih;
    else if (is === "simge") simgeSec(b.textContent);
  }

  function bagla(c) {
    var m = $("ar-modal");
    c.addEventListener("click", tikla);
    /* toggle olayı yukarı çıkmaz, yakalama aşamasında dinlenir */
    c.addEventListener("toggle", function (e) {
      var d = e.target.dataset;
      if (d.arac) _acik[d.arac] = e.target.open;
      else if (d.yil) _acikYil[d.yil] = e.target.open;
    }, true);
    m.addEventListener("pointerdown", function (e) { _arkaBasildi = e.target === m; });
    m.addEventListener("click", function (e) {
      if (e.target === m && _arkaBasildi && Date.now() >= _modalKoruma) formKapat();
    });
    m.addEventListener("keydown", function (e) {
      if (e.key === "Escape") formKapat();
      else if (e.key === "Enter" && e.target.tagName === "INPUT") { e.preventDefault(); formKaydet(); }
    });
    m.addEventListener("change", function (e) {
      if (e.target.id === "ar-f-tipi") simgeSec(tipVarsayilanEmoji(e.target.value));
    });
  }

  async function init() {
    await fbYukle();
    render();
  }

  return { init: init };
})();
