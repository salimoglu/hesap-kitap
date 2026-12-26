/* hk-islem-excel.js — ekrandaki islem listesinin Excel tanimi (ekrandan bagimsiz).
   v: { baslik, simdi, devir (yoksa null), devirOnce ("Önceki aydan"), satirlar: [{ tarih, tur, grup, ad, aciklama, gelir, gider, bakiye }],
        toplam: { gelir, gider, net }, birikim (yoksa null), harcama } */
var HK_ISLEM_EXCEL = (function () {
  "use strict";
  var KOLON = ["Tarih", "Tür", "Grup", "Kategori", "Açıklama", "Gelir", "Gider", "Bakiye"];
  var S = { duz: 0, baslik: 1, not: 2, kolon: 3, tarih: 4, para: 5, topAd: 6, topPara: 7 };
  var STIL = {
    numFmts: [{ id: 164, code: "#,##0.00" }, { id: 165, code: "dd.mm.yyyy" }],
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
      { font: 4, fill: 3 }, { font: 4, fill: 3, numFmt: 164 }
    ]
  };

  /** Excel gun numarasi; tarih bozuksa null */
  function gunNo(t) {
    var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(t || "");
    return m ? Math.round(Date.UTC(+m[1], m[2] - 1, +m[3]) / 864e5) + 25569 : null;
  }

  function tanim(v) {
    v = Object.assign({ devirOnce: "Önceki aydan" }, v);
    var rows = [], r = 1;
    function ekle(cells) { rows.push({ r: r, cells: cells }); return r++; }
    function metin(c, m, s) { return { c: c, t: "s", s: s || S.duz, v: m || "" }; }
    function sayi(c, n, s) { return { c: c, t: "n", s: s || S.para, v: n, digits: 2 }; }
    function toplamSatiri(ad, gelir, gider, bakiye) {
      var h = [];
      for (var i = 0; i < 4; i++) h.push(metin(i, "", S.topAd));
      h.push(metin(4, ad, S.topAd));
      [gelir, gider, bakiye].forEach(function (n, j) { h.push(n === null ? metin(5 + j, "", S.topAd) : sayi(5 + j, n, S.topPara)); });
      ekle(h);
    }
    ekle([metin(0, "İşlemler — " + v.baslik, S.baslik)]);
    ekle([metin(0, v.satirlar.length + " işlem · Oluşturma: " + v.simdi.toLocaleString("tr-TR", { day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" }) +
      " · Tutarlar Türk Lirası" + (v.devir === null ? "" : " · Bakiye " + v.devirOnce.toLocaleLowerCase("tr") + " devirle başlar: " + v.devir.toLocaleString("tr-TR", { minimumFractionDigits: 2 })), S.not)]);
    ekle([]);
    var bas = ekle(KOLON.map(function (k, i) { return metin(i, k, S.kolon); }));
    v.satirlar.forEach(function (x) {
      var g = gunNo(x.tarih);
      ekle([
        g === null ? metin(0, x.tarih) : { c: 0, t: "n", s: S.tarih, v: g, digits: 0 }, metin(1, x.tur), metin(2, x.grup), metin(3, x.ad), metin(4, x.aciklama)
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
  return { tanim: tanim, gunNo: gunNo };
})();
