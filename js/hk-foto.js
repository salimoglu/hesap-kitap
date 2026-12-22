/* hk-foto.js — HK_XLSX sayfa tanımını (spec) PNG görüntüye çizer.
   Excel ile aynı satır, stil ve birleştirmeleri kullanır; iki çıktı ayrışmaz. */
(function (global) {
  var FONT = 'Calibri, Carlito, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif';
  var KENAR = 36;       /* görüntü kenarı */
  var ARA = 30;         /* sayfalar arası */
  var IC = 24;          /* kart iç boşluğu */
  var HUCRE_X = 9;
  var EN_AZ_ICERIK = 960;
  var ALAN_SINIR = 16000000;  /* iOS tuval alanı sınırı 16,7 MP */
  var BOY_SINIR = 16000;
  var OKUNUR_OLCEK = 1.25;
  var ZEMIN = "#E9E3D5", KART = "#FBF8F2", ALTIN = "#C4A35A", LACIVERT = "#1B365D";

  function renk(argb, yoksa) {
    return argb ? "#" + String(argb).slice(-6) : yoksa;
  }

  function sayiYaz(n, basamak) {
    n = isFinite(n) ? Number(n) : 0;
    var f = Math.pow(10, basamak);
    var v = Math.round(Math.abs(n) * f) / f;
    var s = v.toFixed(basamak).split(".");
    s[0] = s[0].replace(/\B(?=(\d{3})+(?!\d))/g, ".");
    return (n < 0 && v > 0 ? "-" : "") + s.join(",");
  }

  /* Vefa ve bütçe raporlarındaki sayı biçimleri: 3 = #,##0, 164+ = özel kod */
  function bicimle(v, id, numFmts) {
    var kod = id === 3 ? "#,##0" : "";
    (numFmts || []).forEach(function (n) { if (n.id === id) kod = n.code; });
    if (!kod) return String(v);
    var yuzde = kod.indexOf("%") >= 0;
    var ondalik = (kod.match(/\.(0+)/) || ["", ""])[1].length;
    var ek = (kod.match(/"([^"]*)"/) || ["", ""])[1];
    return sayiYaz(yuzde ? v * 100 : v, ondalik) + (yuzde ? "%" : ek);
  }

  function sutunNo(harf) {
    var n = 0, i;
    for (i = 0; i < harf.length; i++) n = n * 26 + harf.charCodeAt(i) - 64;
    return n - 1;
  }

  function birlesikler(sheet) {
    var map = {};
    (sheet.merges || []).forEach(function (m) {
      var x = /^([A-Z]+)(\d+):([A-Z]+)(\d+)$/.exec(m);
      if (x) map[x[2] + ":" + sutunNo(x[1])] = sutunNo(x[3]);
    });
    return map;
  }

  function sutunlar(sheet) {
    var out = [];
    (sheet.cols || []).forEach(function (c) {
      for (var i = c.min; i <= c.max; i++) out[i - 1] = c.width * 7 + 5;
    });
    return out;
  }

  function topla(dizi, a, b) {
    var t = 0;
    for (var i = a; i < b; i++) t += dizi[i] || 0;
    return t;
  }

  function fontYaz(f, px) {
    return (f.italic ? "italic " : "") + (f.bold ? "700 " : "400 ") + px + "px " + FONT;
  }

  /* Uzun metin kırpılmaz, satıra bölünür; sığmayan tek kelime harften bölünür. */
  function satirlaraBol(ctx, metin, en) {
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

  /* Ölçer ve yerleştirir: satır yükseklikleri ile hücre konumları döner. */
  function yerlestir(ctx, sheet, styles, icerik) {
    var ham = sutunlar(sheet);
    var oran = icerik / topla(ham, 0, ham.length);
    var en = ham.map(function (w) { return w * oran; });
    var birlesik = birlesikler(sheet);
    var y = 0, hucreler = [], baslikAlt = 0;
    sheet.rows.forEach(function (row) {
      var boy = Math.round((row.ht || 15) * 4 / 3 * (row.cells.length ? 1.12 : 1.5));
      var satir = row.cells.map(function (c) {
        var xf = styles.xfs[c.s || 0];
        var f = styles.fonts[xf.font || 0];
        var px = Math.round(f.sz * 4 / 3 * 1.06 * 2) / 2;
        var son = birlesik[row.r + ":" + c.c];
        var w = topla(en, c.c, (son == null ? c.c : son) + 1);
        var alan = w - HUCRE_X * 2;
        var metin = c.t === "n" ? bicimle(c.v, xf.numFmt, styles.numFmts) : String(c.v == null ? "" : c.v);
        ctx.font = fontYaz(f, px);
        var parca;
        if (c.t === "n") {
          var olcu = ctx.measureText(metin).width;
          if (olcu > alan) px = px * alan / olcu;
          parca = [metin];
        } else {
          parca = satirlaraBol(ctx, metin, alan);
        }
        var sh = px * 1.3;
        boy = Math.max(boy, Math.ceil(parca.length * sh + 8));
        return { x: topla(en, 0, c.c), w: w, xf: xf, f: f, px: px, sh: sh, parca: parca };
      });
      satir.forEach(function (h) { h.y = y; h.h = boy; hucreler.push(h); });
      y += boy;
      if (row.r === 3) baslikAlt = y;
    });
    return { hucreler: hucreler, boy: y, en: icerik, baslikAlt: baslikAlt };
  }

  function sayfaCiz(ctx, yer, styles, x0, y0) {
    var kartW = yer.en + IC * 2, kartH = yer.boy + IC * 2;
    ctx.save();
    ctx.shadowColor = "rgba(27,54,93,0.20)";
    ctx.shadowBlur = 18;
    ctx.shadowOffsetY = 5;
    ctx.fillStyle = KART;
    ctx.fillRect(x0, y0, kartW, kartH);
    ctx.restore();
    ctx.fillStyle = LACIVERT;
    ctx.fillRect(x0, y0, kartW, 7);
    ctx.fillStyle = ALTIN;
    ctx.fillRect(x0, y0 + 7, kartW, 3);

    var ox = x0 + IC, oy = y0 + IC;
    yer.hucreler.forEach(function (h) {
      var dolgu = renk((styles.fills[h.xf.fill || 0] || {}).fg, null);
      if (dolgu) {
        ctx.fillStyle = dolgu;
        ctx.fillRect(ox + h.x, oy + h.y, h.w, h.h);
      }
    });
    yer.hucreler.forEach(function (h) {
      var b = styles.borders[h.xf.border || 0] || {};
      if (b.style) {
        ctx.strokeStyle = renk(b.color, "#B8C0C8");
        ctx.lineWidth = 1;
        ctx.strokeRect(ox + h.x, oy + h.y, h.w, h.h);
      }
      var al = (h.xf.align && h.xf.align.h) || "left";
      ctx.font = fontYaz(h.f, h.px);
      ctx.fillStyle = renk(h.f.color, "#1F2933");
      ctx.textAlign = al;
      ctx.textBaseline = "middle";
      var tx = ox + h.x + (al === "right" ? h.w - HUCRE_X : (al === "center" ? h.w / 2 : HUCRE_X));
      var ty = oy + h.y + h.h / 2 - (h.parca.length - 1) * h.sh / 2 + 0.5;
      h.parca.forEach(function (m, i) { ctx.fillText(m, tx, ty + i * h.sh); });
    });
    if (yer.baslikAlt) {
      ctx.fillStyle = ALTIN;
      ctx.fillRect(ox, oy + yer.baslikAlt + 3, yer.en, 1.5);
    }
    return kartH;
  }

  function olcekBul(w, h) {
    return Math.min(2, Math.sqrt(ALAN_SINIR / (w * h)), BOY_SINIR / h, BOY_SINIR / w);
  }

  function tuvalYap(yerler, styles, w) {
    var h = KENAR * 2 + ARA * (yerler.length - 1);
    yerler.forEach(function (y) { h += y.boy + IC * 2; });
    var olcek = olcekBul(w, h);
    var tuval = document.createElement("canvas");
    tuval.width = Math.floor(w * olcek);
    tuval.height = Math.floor(h * olcek);
    var ctx = tuval.getContext("2d");
    if (!ctx) throw new Error("Tuval açılamadı");
    ctx.scale(olcek, olcek);
    ctx.fillStyle = ZEMIN;
    ctx.fillRect(0, 0, w + 1, h + 1);
    var y = KENAR;
    yerler.forEach(function (yer) { y += sayfaCiz(ctx, yer, styles, KENAR, y) + ARA; });
    return tuval;
  }

  /* Tüm sayfalar tek görüntü olur; çok uzunsa okunurluk için sayfa başına bir görüntü. */
  function ciz(spec) {
    var olcu = document.createElement("canvas").getContext("2d");
    if (!olcu) throw new Error("Tuval açılamadı");
    var icerik = EN_AZ_ICERIK;
    spec.sheets.forEach(function (s) {
      var c = sutunlar(s);
      icerik = Math.max(icerik, topla(c, 0, c.length));
    });
    var yerler = spec.sheets.map(function (s) { return yerlestir(olcu, s, spec.styles, icerik); });
    var w = Math.ceil(icerik + IC * 2 + KENAR * 2);
    var h = KENAR * 2;
    yerler.forEach(function (y) { h += y.boy + IC * 2 + ARA; });
    if (olcekBul(w, h) >= OKUNUR_OLCEK) return [tuvalYap(yerler, spec.styles, w)];
    return yerler.map(function (y) { return tuvalYap([y], spec.styles, w); });
  }

  function pngYap(tuval) {
    return new Promise(function (ok, hata) {
      tuval.toBlob(function (b) {
        tuval.width = tuval.height = 0;
        if (b) ok(b); else hata(new Error("Görüntü oluşturulamadı"));
      }, "image/png");
    });
  }

  function olustur(spec, ad) {
    var tuvaller;
    try { tuvaller = ciz(spec); } catch (e) { return Promise.reject(e); }
    return Promise.all(tuvaller.map(pngYap)).then(function (bloblar) {
      return bloblar.map(function (b, i) {
        return { blob: b, dosya: ad + (bloblar.length > 1 ? "_" + (i + 1) : "") + ".png" };
      });
    });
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

  global.HK_FOTO = { olustur: olustur, indir: indir, bicimle: bicimle };
})(typeof window !== "undefined" ? window : this);
