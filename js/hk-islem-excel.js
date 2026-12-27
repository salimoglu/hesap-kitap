/* hk-islem-excel.js — islem listesinin ve birikimlerin Excel tanimi (ekrandan bagimsiz).
   v: { baslik, simdi, devir (yoksa null), devirOnce ("Önceki aydan"), satirlar: [{ tarih, tur, grup, ad, aciklama, gelir, gider, bakiye }],
        toplam: { gelir, gider, net }, birikim (yoksa null), harcama } */
var HK_ISLEM_EXCEL = (function () {
  "use strict";
  var KOLON = ["Tarih", "Tür", "Grup", "Kategori", "Açıklama", "Gelir", "Gider", "Bakiye"];
  var S = { duz: 0, baslik: 1, not: 2, kolon: 3, tarih: 4, para: 5, topAd: 6, topPara: 7, yuzde: 8, ay: 9 };
  var STIL = {
    numFmts: [{ id: 164, code: "#,##0.00" }, { id: 165, code: "dd.mm.yyyy" }, { id: 166, code: "0.0%" }, { id: 167, code: "mm.yyyy" }],
    fonts: [
      { sz: 11, name: "Calibri", color: "FF1F2933" }, { sz: 16, name: "Calibri", color: "FF1B365D", bold: 1 },
      { sz: 10, name: "Calibri", color: "FF5B6B7A" }, { sz: 11, name: "Calibri", color: "FFFFFFFF", bold: 1 },
      { sz: 11, name: "Calibri", color: "FF1F2933", bold: 1 }
    ],
    fills: [{ none: true }, { gray125: true }, { fg: "FF1B365D" }, { fg: "FFE8E0C8" }],
    borders: [{}],
    xfs: [
      { font: 0 }, { font: 1 }, { font: 2 }, { font: 3, fill: 2 },
      { font: 0, numFmt: 165, align: { h: "left" } }, { font: 0, numFmt: 164 },
      { font: 4, fill: 3 }, { font: 4, fill: 3, numFmt: 164 },
      { font: 0, numFmt: 166 }, { font: 0, numFmt: 167, align: { h: "left" } }
    ]
  };

  /** Excel gun numarasi; tarih bozuksa null */
  function gunNo(t) {
    var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(t || "");
    return m ? Math.round(Date.UTC(+m[1], m[2] - 1, +m[3]) / 864e5) + 25569 : null;
  }

  function metin(c, m, s) { return { c: c, t: "s", s: s || S.duz, v: m || "" }; }
  function sayi(c, n, s) { return { c: c, t: "n", s: s || S.para, v: n, digits: 2 }; }
  function tarih(c, t, s) {
    var g = gunNo(t);
    return g === null ? metin(c, t) : { c: c, t: "n", s: s || S.tarih, v: g, digits: 0 };
  }
  function zaman(d) { return d.toLocaleString("tr-TR", { day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" }); }

  /** Birikim dosyasinin bir sayfasi. satirlar ve toplam: sutun turune gore yazilacak degerler; bos olan (null) atlanir. */
  function sayfa(o) {
    var tur = {
      metin: metin, para: sayi, tarih: tarih, ay: function (c, t) { return tarih(c, t + "-01", S.ay); },
      yuzde: function (c, n) { return { c: c, t: "n", s: S.yuzde, v: n, digits: 4 }; }, adet: function (c, n) { return { c: c, t: "n", s: S.duz, v: n, digits: 0 }; }
    };
    var rows = [[metin(0, o.baslik, S.baslik)], [metin(0, o.not, S.not)], [], o.kolon.map(function (k, i) { return metin(i, k[0], S.kolon); })];
    o.satirlar.forEach(function (x) {
      rows.push(x.map(function (d, i) { return d === null || d === "" ? null : tur[o.kolon[i][1]](i, d); }).filter(Boolean));
    });
    var son = rows.length;
    if (o.toplam) rows.push([], o.toplam.map(function (d, i) { return typeof d === "number" ? sayi(i, d, S.topPara) : metin(i, d, S.topAd); }));
    return {
      name: o.ad, tabSelected: o.ilk, freezeRow: 4, orientation: "landscape", fitToHeight: 0, footer: "&LHesap Kitap&RSayfa &P / &N",
      rows: rows.map(function (h, i) { return { r: i + 1, cells: h }; }),
      cols: o.kolon.map(function (k, i) { return { min: i + 1, max: i + 1, width: k[2] }; }),
      table: { name: o.tablo, ref: "A4:" + String.fromCharCode(64 + o.kolon.length) + son, columns: o.kolon.map(function (k) { return k[0]; }), style: "TableStyleLight1" }
    };
  }
  /** v: { simdi, ozet: [{ ad, net, guncel, degerTarih, kazanc, oran, hedef, kalan, hedefTarih, herAy, kayit }], toplam: { net, guncel, kazanc, herAy },
          kayitlar: [{ tarih, ad, aciklama, kaynak, tutar, bakiye }], aylar: [{ ay, biriken, disi, gelir, oran, bakiye }] } */
  function birikim(v) {
    var not = "Oluşturma: " + zaman(v.simdi) + " · Tutarlar Türk Lirası";
    return {
      title: "Birikimler", creator: "Hesap Kitap", now: v.simdi, styles: STIL,
      sheets: [
        sayfa({
          ad: "Özet", ilk: true, tablo: "BirikimOzeti", baslik: "Birikimler", not: v.ozet.length + " birikim · " + not + " · Güncel değer yazılmadıysa net yatırılan alınır",
          kolon: [["Birikim", "metin", 26], ["Net yatırılan", "para", 16], ["Güncel değer", "para", 16], ["Değer tarihi", "tarih", 13], ["Kazanç", "para", 15], ["Kazanç %", "yuzde", 11],
            ["Hedef", "para", 16], ["Hedefe kalan", "para", 16], ["Hedef tarihi", "tarih", 13], ["Her ay ayrılan", "para", 15], ["Kayıt sayısı", "adet", 13]],
          satirlar: v.ozet.map(function (x) { return [x.ad, x.net, x.guncel, x.degerTarih, x.kazanc, x.oran, x.hedef, x.kalan, x.hedefTarih, x.herAy, x.kayit]; }),
          toplam: ["Toplam", v.toplam.net, v.toplam.guncel, "", v.toplam.kazanc, "", "", "", "", v.toplam.herAy, ""]
        }),
        sayfa({
          ad: "Kayıtlar", tablo: "BirikimKayitlari", baslik: "Birikim kayıtları", not: v.kayitlar.length + " kayıt · " + not + " · Bakiye, satırdaki birikimin o kayıttan sonraki bakiyesidir",
          kolon: [["Tarih", "tarih", 12], ["Birikim", "metin", 26], ["Açıklama", "metin", 46], ["Kaynak", "metin", 18], ["Giren", "para", 15], ["Çıkan", "para", 15], ["Bakiye", "para", 16]],
          satirlar: v.kayitlar.map(function (x) { return [x.tarih, x.ad, x.aciklama, x.kaynak, x.tutar < 0 ? null : x.tutar, x.tutar < 0 ? -x.tutar : null, x.bakiye]; })
        }),
        sayfa({
          ad: "Aylar", tablo: "BirikimAylari", baslik: "Ay ay birikim", not: not + " · Bakiye kayıtlardaki bakiyedir, güncel değerler katılmaz",
          kolon: [["Ay", "ay", 11], ["Biriken", "para", 16], ["Değer artışı ve eklenen", "para", 25], ["Gelir", "para", 16], ["Gelire oranı", "yuzde", 14], ["Ay sonu bakiyesi", "para", 18]],
          satirlar: v.aylar.map(function (x) { return [x.ay, x.biriken, x.disi, x.gelir, x.oran, x.bakiye]; })
        })
      ]
    };
  }

  function tanim(v) {
    v = Object.assign({ devirOnce: "Önceki aydan" }, v);
    var rows = [], r = 1;
    function ekle(cells) { rows.push({ r: r, cells: cells }); return r++; }
    function toplamSatiri(ad, gelir, gider, bakiye) {
      var h = [];
      for (var i = 0; i < 4; i++) h.push(metin(i, "", S.topAd));
      h.push(metin(4, ad, S.topAd));
      [gelir, gider, bakiye].forEach(function (n, j) { h.push(n === null ? metin(5 + j, "", S.topAd) : sayi(5 + j, n, S.topPara)); });
      ekle(h);
    }
    ekle([metin(0, "İşlemler — " + v.baslik, S.baslik)]);
    ekle([metin(0, v.satirlar.length + " işlem · Oluşturma: " + zaman(v.simdi) +
      " · Tutarlar Türk Lirası" + (v.devir === null ? "" : " · Bakiye " + v.devirOnce.toLocaleLowerCase("tr") + " devirle başlar: " + v.devir.toLocaleString("tr-TR", { minimumFractionDigits: 2 })), S.not)]);
    ekle([]);
    var bas = ekle(KOLON.map(function (k, i) { return metin(i, k, S.kolon); }));
    v.satirlar.forEach(function (x) {
      ekle([
        tarih(0, x.tarih), metin(1, x.tur), metin(2, x.grup), metin(3, x.ad), metin(4, x.aciklama)
      ].concat(x.gelir === null ? [] : [sayi(5, x.gelir)], x.gider === null ? [] : [sayi(6, x.gider)], [sayi(7, x.bakiye)]));
    });
    var son = r - 1;
    ekle([]); /* tablo ile toplam arasi bos: siralarken toplam karismasin */
    if (v.devir !== null) toplamSatiri(v.devirOnce + " devir", null, null, v.devir);
    toplamSatiri("Toplam", v.toplam.gelir, v.toplam.gider, (v.devir || 0) + v.toplam.net);
    if (v.birikim !== null) {
      toplamSatiri("Harcama (birikim hariç)", null, v.harcama, null);
      toplamSatiri("Birikime giden (çekilen düşülmüş)", null, v.birikim, null);
    }
    return {
      title: "İşlemler — " + v.baslik, creator: "Hesap Kitap", now: v.simdi, styles: STIL,
      sheets: [{
        name: "İşlemler", tabSelected: true, freezeRow: bas, orientation: "landscape", fitToHeight: 0,
        footer: "&LHesap Kitap&RSayfa &P / &N", rows: rows,
        cols: [12, 10, 20, 26, 36, 15, 15, 16].map(function (w, i) { return { min: i + 1, max: i + 1, width: w }; }),
        table: { name: "Islemler", ref: "A" + bas + ":H" + son, columns: KOLON, style: "TableStyleLight1" }
      }]
    };
  }
  return { tanim: tanim, birikim: birikim, gunNo: gunNo };
})();
