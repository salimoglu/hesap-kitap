/* hk-foto.js — Konu konu PNG rapor çizer. Excel'den bağımsızdır: telefonda okunacak
   genişlikte, her konu ayrı görüntü, uzun konu parçalara bölünür.
   rapor = {ust, tarih, alt, konular:[{dosya, baslik, aciklama, bloklar:[...]}]}
   blok  = {tur:"vurgu"|"kartlar"|"dagilim"|"tablo"|"not"} */
(function (global) {
  var FONT = '"Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif';
  var EN = 1080, KENAR = 44, IC_EN = EN - KENAR * 2;
  var EN_UZUN = 1800;   /* bir görüntünün en fazla boyu */
  var OLCEK = 1.5;
  var UST_BOY = 176, ALT_BOY = 74, ARA = 30, HUCRE = 18;
  var R = {
    zemin: "#F4F1EA", kart: "#FFFFFF", cizgi: "#E3DCCB", serit: "#FAF8F3",
    lacivert: "#1B365D", altin: "#C4A35A", krem: "#F3E6C4", yazi: "#1F2933", soluk: "#5B6B7A",
    arti: "#067647", eksi: "#B42318", borc: "#8A5A00", artiZemin: "#E7F6EE", eksiZemin: "#FDECEC"
  };

  function yaziTipi(px, kalin) { return (kalin ? "700 " : "400 ") + px + "px " + FONT; }

  function olc(ctx, metin, px, kalin) {
    ctx.font = yaziTipi(px, kalin);
    return ctx.measureText(String(metin)).width;
  }

  /* Uzun metin kırpılmaz, satıra bölünür; sığmayan tek kelime harften bölünür. */
  function satirlaraBol(ctx, metin, en, px, kalin) {
    ctx.font = yaziTipi(px, kalin);
    var out = [], satir = "";
    String(metin).split(/\s+/).forEach(function (kelime) {
      var dene = satir ? satir + " " + kelime : kelime;
      if (ctx.measureText(dene).width <= en) { satir = dene; return; }
      if (satir) out.push(satir);
      satir = "";
      Array.from(kelime).forEach(function (harf) {
        if (satir && ctx.measureText(satir + harf).width > en) { out.push(satir); satir = ""; }
        satir += harf;
      });
    });
    out.push(satir);
    return out;
  }

  /* Tek satırlık metin (tutar gibi) sığmazsa bölünmez, küçülür. */
  function sigdir(ctx, metin, en, px, kalin) {
    var w = olc(ctx, metin, px, kalin);
    return w > en ? px * en / w : px;
  }

  function yaz(ctx, metin, x, y, px, renk, kalin, hiza) {
    ctx.font = yaziTipi(px, kalin);
    ctx.fillStyle = renk;
    ctx.textAlign = hiza || "left";
    ctx.textBaseline = "middle";
    ctx.fillText(metin, x, y);
  }

  function kutu(ctx, x, y, w, h, r, dolgu, cizgi) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
    if (dolgu) { ctx.fillStyle = dolgu; ctx.fill(); }
    if (cizgi) { ctx.strokeStyle = cizgi; ctx.lineWidth = 1.5; ctx.stroke(); }
  }

  /* ── Bloklar: her biri {h, ciz(ctx,x,y)} parçalarına ayrılır ── */
  function vurguParca(ctx, b) {
    var renk = b.yon > 0 ? R.arti : (b.yon < 0 ? R.eksi : R.soluk);
    var zemin = b.yon > 0 ? R.artiZemin : (b.yon < 0 ? R.eksiZemin : R.serit);
    var px = sigdir(ctx, b.deger, IC_EN - 72, 68, true);
    var altPx = b.alt ? sigdir(ctx, b.alt, IC_EN - 120, 28, true) : 0;
    var altEn = b.alt ? olc(ctx, b.alt, altPx, true) + 48 : 0;
    return { h: b.alt ? 236 : 166, ciz: function (c, x, y) {
      kutu(c, x, y, IC_EN, this.h, 18, R.kart, R.altin);
      yaz(c, b.ad, x + 36, y + 44, 26, R.soluk, true);
      yaz(c, b.deger, x + 36, y + 106, px, R.lacivert, true);
      if (b.alt) {
        kutu(c, x + 36, y + 160, altEn, 50, 25, zemin);
        yaz(c, b.alt, x + 60, y + 186, altPx, renk, true);
      }
    } };
  }

  function kartParcalari(ctx, b) {
    var bosluk = 20, w = (IC_EN - bosluk) / 2, out = [];
    for (var i = 0; i < b.kartlar.length; i += 2) out.push(kartSatiri(b.kartlar.slice(i, i + 2)));
    function kartSatiri(ikili) {
      var hazir = ikili.map(function (k) {
        return {
          k: k, px: sigdir(ctx, k.deger, w - 56, 38, true),
          alt: k.alt ? satirlaraBol(ctx, k.alt, w - 56, 22, false) : []
        };
      });
      var n = Math.max.apply(null, hazir.map(function (k) { return k.alt.length; }));
      return { h: 118 + n * 29 + (n ? 6 : 0), ara: bosluk, ciz: function (c, x, y) {
        var h = this.h;
        hazir.forEach(function (o, i) {
          var x0 = x + i * (w + bosluk);
          kutu(c, x0, y, w, h, 14, R.kart, R.cizgi);
          yaz(c, o.k.ad, x0 + 28, y + 36, 23, o.k.borc ? R.borc : R.soluk, true);
          yaz(c, o.k.deger, x0 + 28, y + 82, o.px, R.yazi, true);
          o.alt.forEach(function (s, j) { yaz(c, s, x0 + 28, y + 122 + j * 29, 22, R.soluk); });
        });
      } };
    }
    return out;
  }

  function dagilimParca(ctx, b) {
    var renkler = [R.altin, R.lacivert];
    var top = b.dilimler.reduce(function (t, d) { return t + d.deger; }, 0);
    return { h: 142, ciz: function (c, x, y) {
      kutu(c, x, y, IC_EN, this.h, 14, R.kart, R.cizgi);
      yaz(c, b.ad, x + 28, y + 34, 23, R.soluk, true);
      var w = IC_EN - 56 - 4 * (b.dilimler.length - 1), x0 = x + 28;
      b.dilimler.forEach(function (d, i) {
        var en = w * d.deger / top;
        c.fillStyle = renkler[i];
        c.fillRect(x0, y + 58, en, 20);
        x0 += en + 4;
        var sol = i === 0, ex = sol ? x + 28 : x + IC_EN - 28;
        var etW = olc(c, d.etiket, 24, true);
        c.fillStyle = renkler[i];
        c.fillRect(sol ? ex : ex - etW - 28, y + 101, 18, 18);
        yaz(c, d.etiket, sol ? ex + 28 : ex, y + 111, 24, R.yazi, true, sol ? "left" : "right");
      });
    } };
  }

  function notParca(ctx, b) {
    var s = satirlaraBol(ctx, b.yazi, IC_EN - 8, 23, false);
    return { h: s.length * 32, ciz: function (c, x, y) {
      s.forEach(function (m, i) { yaz(c, m, x + 4, y + 16 + i * 32, 23, R.soluk); });
    } };
  }

  function hucreAc(v) { return v && typeof v === "object" ? v : { m: v == null ? "" : String(v) }; }

  /* Sütun genişliği içerikten çıkar: tutar sütunları tam sığar, "esnek" sütun kalan yeri
     alır ve uzun metni satıra böler. Başlık, değerleriyle aynı hizadadır. */
  function sutunEnleri(ctx, b, satirlar) {
    var en = b.sutunlar.map(function (s, i) {
      var w = olc(ctx, s.ad, 20, true);
      satirlar.forEach(function (r) {
        var h = hucreAc(r[i]);
        w = Math.max(w, olc(ctx, h.m, 26, true), h.alt ? olc(ctx, h.alt, 21, false) : 0);
      });
      return w + HUCRE * 2;
    });
    var esnek = b.sutunlar.findIndex(function (s) { return s.esnek; });
    var sabit = en.reduce(function (t, w, i) { return t + (i === esnek ? 0 : w); }, 0);
    var enAz = Math.min(en[esnek], 280);
    var oran = Math.min(1, (IC_EN - enAz) / sabit);
    en = en.map(function (w, i) { return i === esnek ? 0 : w * oran; });
    var kalan = IC_EN - sabit * oran;
    /* Artan boşluk sütunlara dağılır; esnek sütun ihtiyacının çok üstünde açılmaz. */
    var dogal = 0;
    [satirlar, [b.sutunlar.map(function (s) { return s.ad; })]].forEach(function (l) {
      l.forEach(function (r) {
        var h = hucreAc(r[esnek]);
        dogal = Math.max(dogal, olc(ctx, h.m, 26, true), h.alt ? olc(ctx, h.alt, 21, false) : 0);
      });
    });
    dogal += HUCRE * 2;
    var fazla = Math.max(0, kalan - dogal) / en.length;
    return en.map(function (w, i) { return i === esnek ? kalan - fazla * (en.length - 1) : w + fazla; });
  }

  function tabloParcalari(ctx, b) {
    var tum = b.satirlar.concat(b.toplam ? [b.toplam] : []);
    var en = sutunEnleri(ctx, b, tum);
    var xler = [], t = 0;
    en.forEach(function (w) { xler.push(t); t += w; });

    function yer(i, x) {
      var sag = b.sutunlar[i].sag;
      return { x: x + xler[i] + (sag ? en[i] - HUCRE : HUCRE), hiza: sag ? "right" : "left" };
    }
    function kafaCiz(c, x, y) {
      c.fillStyle = R.krem;
      c.fillRect(x, y, IC_EN, 46);
      b.sutunlar.forEach(function (s, i) {
        var k = yer(i, x);
        yaz(c, s.ad, k.x, y + 24, sigdir(c, s.ad, en[i] - HUCRE * 2, 20, true), R.lacivert, true, k.hiza);
      });
    }
    function adCiz(c, x, y, devam) {
      c.fillStyle = R.lacivert;
      c.fillRect(x, y, IC_EN, 54);
      c.fillStyle = R.altin;
      c.fillRect(x, y, 8, 54);
      yaz(c, b.ad, x + 26, y + 28, 25, "#FFFFFF", true);
      if (devam) yaz(c, "devamı", x + IC_EN - 20, y + 28, 21, R.krem, false, "right");
    }
    var bas = { h: 100, ciz: function (c, x, y, devam) { adCiz(c, x, y, devam); kafaCiz(c, x, y + 54); } };

    function satirYap(r, idx, toplam) {
      var h = 56;
      var hazir = r.map(function (v, i) {
        var o = hucreAc(v), alan = en[i] - HUCRE * 2;
        var kalin = toplam || o.kalin;
        var esnek = b.sutunlar[i].esnek;
        var ana = esnek ? satirlaraBol(ctx, o.m, alan, 26, kalin) : [o.m];
        var px = esnek ? 26 : sigdir(ctx, o.m, alan, 26, kalin);
        var alt = o.alt ? (esnek ? satirlaraBol(ctx, o.alt, alan, 21, false) : [o.alt]) : [];
        var ic = ana.length * 33 + alt.length * 27 + (o.oran != null ? 14 : 0);
        h = Math.max(h, ic + 24);
        return { o: o, ana: ana, alt: alt, px: px, ic: ic, kalin: kalin };
      });
      return { h: h, tabloSatiri: true, ciz: function (c, x, y) {
        c.fillStyle = toplam ? R.krem : (idx % 2 ? R.serit : R.kart);
        c.fillRect(x, y, IC_EN, h);
        c.fillStyle = toplam ? R.altin : R.cizgi;
        c.fillRect(x, toplam ? y : y + h - 1.5, IC_EN, toplam ? 2.5 : 1.5);
        hazir.forEach(function (z, i) {
          var k = yer(i, x), y0 = y + (h - z.ic) / 2 + 17;
          var renk = toplam ? R.lacivert : (R[z.o.renk] || R.yazi);
          z.ana.forEach(function (m) { yaz(c, m, k.x, y0, z.px, renk, z.kalin, k.hiza); y0 += 33; });
          z.alt.forEach(function (m) {
            yaz(c, m, k.x, y0 - 3, sigdir(c, m, en[i] - HUCRE * 2, 21, false), R.soluk, false, k.hiza);
            y0 += 27;
          });
          if (z.o.oran != null) {
            var bw = en[i] - HUCRE * 2, bx = x + xler[i] + HUCRE;
            c.fillStyle = R.cizgi;
            c.fillRect(bx, y0 - 10, bw, 8);
            c.fillStyle = R.altin;
            c.fillRect(bx, y0 - 10, bw * Math.max(0, Math.min(1, z.o.oran)), 8);
          }
        });
      } };
    }
    var out = b.satirlar.map(function (r, i) { return satirYap(r, i, false); });
    if (b.toplam) {
      var top = satirYap(b.toplam, 0, true);
      top.yapisik = true;   /* toplam, son satırdan ayrılıp tek başına kalmaz */
      out.push(top);
    }
    out.forEach(function (p) { p.bas = bas; });
    return out;
  }

  function parcala(ctx, bloklar) {
    var out = [];
    bloklar.forEach(function (b) {
      var p = b.tur === "vurgu" ? [vurguParca(ctx, b)]
        : b.tur === "kartlar" ? kartParcalari(ctx, b)
        : b.tur === "dagilim" ? [dagilimParca(ctx, b)]
        : b.tur === "tablo" ? tabloParcalari(ctx, b)
        : [notParca(ctx, b)];
      p.forEach(function (x, i) { x.ilk = i === 0; out.push(x); });
    });
    return out;
  }

  /* Parçaları verilen boya göre sayfalara koyar. Bölünen tablo, başlığını yeni sayfada yineler. */
  function sayfala(parcalar, sinir) {
    var sayfalar = [], s = null;
    function ac() { s = { h: 0, ogeler: [] }; sayfalar.push(s); }
    function koy(p, i) {
      var yeniTablo = p.bas && (p.ilk || !s.ogeler.length);
      var bosluk = !s.ogeler.length ? 0 : (p.ilk ? ARA : (p.ara || 0));
      var gerek = bosluk + (yeniTablo ? p.bas.h : 0) + p.h;
      var sonraki = parcalar[i + 1];
      var birlikte = gerek + (sonraki && sonraki.yapisik ? sonraki.h : 0);
      if (s.ogeler.length && !p.yapisik && s.h + birlikte > sinir) { ac(); koy(p, i); return; }
      s.h += bosluk;
      if (yeniTablo) { s.ogeler.push({ p: p.bas, y: s.h, devam: !p.ilk }); s.h += p.bas.h; }
      s.ogeler.push({ p: p, y: s.h });
      s.h += p.h;
    }
    ac();
    parcalar.forEach(koy);
    return sayfalar;
  }

  /* Sayfa sayısını artırmadan boyları eşitler; son görüntüde tek satır kalmaz. */
  function dengele(parcalar) {
    var sinir = EN_UZUN - UST_BOY - ALT_BOY - ARA * 2;
    var en = sayfala(parcalar, sinir);
    var alt = 0, ust = sinir;
    while (en.length > 1 && ust - alt > 8) {
      var orta = (alt + ust) / 2, dene = sayfala(parcalar, orta);
      if (dene.length > en.length) alt = orta;
      else { ust = orta; en = dene; }
    }
    return en;
  }

  function planla(rapor, ctx) {
    var out = [];
    rapor.konular.forEach(function (k, ki) {
      var sayfalar = dengele(parcala(ctx, k.bloklar));
      sayfalar.forEach(function (s, i) {
        out.push({
          konu: k, no: i + 1, adet: sayfalar.length, ogeler: s.ogeler,
          boy: Math.ceil(UST_BOY + ARA + s.h + ARA + ALT_BOY),
          dosya: (ki + 1) + "-" + k.dosya + (sayfalar.length > 1 ? "_" + (i + 1) : "")
        });
      });
    });
    return out;
  }

  function sayfaCiz(rapor, s) {
    var tuval = document.createElement("canvas");
    tuval.width = EN * OLCEK;
    tuval.height = Math.floor(s.boy * OLCEK);
    var c = tuval.getContext("2d");
    if (!c) throw new Error("Tuval açılamadı");
    c.scale(OLCEK, OLCEK);
    c.fillStyle = R.zemin;
    c.fillRect(0, 0, EN, s.boy + 1);
    c.fillStyle = R.lacivert;
    c.fillRect(0, 0, EN, UST_BOY - 6);
    c.fillStyle = R.altin;
    c.fillRect(0, UST_BOY - 6, EN, 6);
    yaz(c, rapor.ust, KENAR, 40, 22, R.altin, true);
    yaz(c, rapor.tarih, EN - KENAR, 40, 22, "#D5DCE6", false, "right");
    yaz(c, s.konu.baslik, KENAR, 88, 44, "#FFFFFF", true);
    if (s.adet > 1) yaz(c, s.no + " / " + s.adet, EN - KENAR, 88, 30, R.krem, true, "right");
    yaz(c, s.konu.aciklama, KENAR, 134, sigdir(c, s.konu.aciklama, IC_EN, 24, false), "#D5DCE6");
    s.ogeler.forEach(function (o) { o.p.ciz(c, KENAR, UST_BOY + ARA + o.y, o.devam); });
    c.fillStyle = R.cizgi;
    c.fillRect(KENAR, s.boy - ALT_BOY, IC_EN, 1.5);
    yaz(c, rapor.alt, KENAR, s.boy - ALT_BOY / 2, sigdir(c, rapor.alt, IC_EN, 21, false), R.soluk);
    return tuval;
  }

  function pngYap(tuval) {
    return new Promise(function (ok, hata) {
      tuval.toBlob(function (b) {
        tuval.width = tuval.height = 0;
        if (b) ok(b); else hata(new Error("Görüntü oluşturulamadı"));
      }, "image/png");
    });
  }

  function olustur(rapor, ad) {
    var olcu = document.createElement("canvas").getContext("2d");
    if (!olcu) return Promise.reject(new Error("Tuval açılamadı"));
    var out = [];
    /* Sırayla çizilir: telefonda aynı anda tek tuval bellekte kalır. */
    return planla(rapor, olcu).reduce(function (once, s) {
      return once.then(function () { return pngYap(sayfaCiz(rapor, s)); })
        .then(function (b) { out.push({ blob: b, dosya: ad + "_" + s.dosya + ".png" }); });
    }, Promise.resolve()).then(function () { return out; });
  }

  function indirTek(f) {
    var a = document.createElement("a");
    a.href = URL.createObjectURL(f.blob);
    a.download = f.dosya;
    a.rel = "noopener";
    document.body.appendChild(a);
    a.click();
    setTimeout(function () { URL.revokeObjectURL(a.href); if (a.parentNode) a.parentNode.removeChild(a); }, 20000);
  }

  function indirHepsi(fotolar) {
    fotolar.forEach(function (f, i) { setTimeout(function () { indirTek(f); }, i * 400); });
  }

  /* iPhone/iPad: Fotoğraflar'a kaydetmenin yolu paylaşım menüsü. Diğerlerinde doğrudan iner. */
  function indir(fotolar) {
    var nav = global.navigator || {};
    var ios = /iPhone|iPad|iPod/.test(nav.userAgent || "") || (nav.platform === "MacIntel" && nav.maxTouchPoints > 1);
    if (ios && typeof File === "function" && nav.canShare) {
      var dosyalar = fotolar.map(function (f) { return new File([f.blob], f.dosya, { type: "image/png" }); });
      if (nav.canShare({ files: dosyalar })) {
        return nav.share({ files: dosyalar }).catch(function (e) {
          if (!e || e.name !== "AbortError") indirHepsi(fotolar);
        });
      }
    }
    indirHepsi(fotolar);
    return Promise.resolve();
  }

  global.HK_FOTO = { olustur: olustur, indir: indir, planla: planla };
})(typeof window !== "undefined" ? window : this);
