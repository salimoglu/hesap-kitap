/* hk-yedek.js — hesabin butun verisini dosyaya indirir ve dosyadan geri yukler.
   Okuma ve yazma dogrudan bulutla yapilir; bu yuzden internet ister ve once bekleyen kayitlarin gitmesini bekler.
   Geri yuklemeden hemen once eldeki veri cihazda saklanir, "geri al" ile donulur. */
(function (global) {
  "use strict";

  var BICIM = 1;
  var ONCEKI = "geri-yukleme-oncesi"; /* IndexedDB "ayarlar" anahtari */
  var EN_BUYUK = 15 * 1024 * 1024;
  var ADLAR = {
    islemler: "İşlemler", tekrarlar: "Tekrarlayan işlemler", kategoriler: "Kategoriler", arabam: "Arabam", alacaklar: "Alacaklar", borclar: "Borçlar",
    kredi_harcamalar: "Kredi kartı harcamaları", kredi_kartlar: "Kredi kartları", kart_gunleri: "Kart son ödeme günleri", kredi_abonelikler: "Abonelikler",
    urunler: "Ürünler", urun: "Ürünler (eski)", cocugum: "Çocuğum", cocugum_cocuklar: "Çocuklar", altin_kayitlar: "Altın",
    vefa2: "Vefa", vefa: "Vefa (eski)", muhtac: "Muhtaç", verilen_altinlar: "Verilen altınlar",
    birikim_manuel: "Birikim", birikim_bes: "BES", birikim_donusum: "Birikim dönüştürme", birikim_deger: "Birikim güncel değerleri", birikim_hedef: "Birikim hedefleri"
  };

  /* —— Veri islemleri (arayuzden bagimsiz) —— */

  function yok(v) { return v === undefined || v === null; }
  function nesneMi(v) { return !!v && typeof v === "object"; }
  function kopya(v) { return yok(v) ? null : JSON.parse(JSON.stringify(v)); }

  /** Hesaba ait olmayan ayarlar: rol bilgisi ve baskalarina verilen izinler yedege girmez, geri de yuklenmez. */
  function haricMi(k) { return k === "meta" || k === "vefaPaylasim"; }
  function fiyatMi(k) { return k.indexOf("altin_guncel_fiyat") === 0; }

  function ayikla(kok) {
    var o = {};
    Object.keys(kok || {}).forEach(function (k) { if (!haricMi(k) && !yok(kok[k])) o[k] = kok[k]; });
    return o;
  }

  /** Firebase'in kabul etmeyecegi anahtar varsa yukleme yarida kalmasin diye bastan reddedilir. */
  function anahtarlarUygun(v, derinlik) {
    if (!nesneMi(v)) return true;
    if (derinlik > 28) return false;
    return Object.keys(v).every(function (k) {
      return k !== "" && k !== "__proto__" && k.length < 700 && !/[.#$\/\[\]\u0000-\u001f\u007f]/.test(k) &&
        anahtarlarUygun(v[k], derinlik + 1);
    });
  }

  function paketle(kok, uid, surum) {
    return { uygulama: "hesap-kitap", bicim: BICIM, surum: surum || "", tarih: new Date().toISOString(), hesap: uid, veri: ayikla(kok) };
  }

  /** Dosya metnini dogrular; bozuksa kullaniciya gosterilecek mesajla hata verir. */
  function coz(metin) {
    var p;
    try { p = JSON.parse(String(metin).replace(/^\uFEFF/, "")); } catch (e) { p = null; }
    if (!nesneMi(p) || p.uygulama !== "hesap-kitap" || !nesneMi(p.veri) || Array.isArray(p.veri)) {
      throw new Error("Bu dosya bir Hesap Kitap yedeği değil.");
    }
    if (!(p.bicim <= BICIM)) throw new Error("Bu yedek daha yeni bir sürümle alınmış. Önce uygulamayı yenileyin.");
    var uygun = anahtarlarUygun(p.veri, 0) && Object.keys(p.veri).every(function (k) {
      return haricMi(k) || fiyatMi(k) || nesneMi(p.veri[k]);
    });
    if (!uygun) throw new Error("Yedek dosyası bozuk.");
    p.veri = ayikla(p.veri);
    if (!Object.keys(p.veri).length) throw new Error("Yedek dosyası boş.");
    return p;
  }

  function doluSay(v) {
    return nesneMi(v) ? Object.keys(v).filter(function (k) { return !yok(v[k]); }).length : 0;
  }

  /** Listeyi kimlik -> { k: anahtar, v: kayit } tablosuna cevirir; kimliksiz veya tekrarli ogede null. */
  function tablo(v) {
    if (!nesneMi(v)) return null;
    var t = {}, ok = true;
    Object.keys(v).forEach(function (k) {
      var x = v[k];
      if (yok(x)) return;
      var id = typeof x === "string" && Array.isArray(v) ? "s:" + x
        : nesneMi(x) && !Array.isArray(x) && !yok(x.id) && x.id !== "" ? "i:" + x.id : null;
      if (!id || t[id]) { ok = false; return; }
      t[id] = { k: k, v: x };
    });
    return ok ? t : null;
  }

  /**
   * Eldeki kayitlar aynen kalir, yalnizca olmayanlar eklenir.
   * kayitIci: bir kaydin icindeyiz; orada olmayan alan bilerek silinmis olabilir, geri getirilmez.
   */
  function ekle(eldeki, yedek, kayitIci) {
    if (yok(eldeki)) return kopya(yedek);
    if (!nesneMi(eldeki) || !nesneMi(yedek)) return eldeki;
    var e = tablo(eldeki), y = tablo(yedek);
    if (e && y) {
      var dizi = Array.isArray(eldeki) && Array.isArray(yedek);
      var o = dizi ? [] : {};
      Object.keys(e).forEach(function (id) {
        var x = y[id] ? ekle(e[id].v, y[id].v, true) : e[id].v;
        if (dizi) o.push(x); else o[e[id].k] = x;
      });
      Object.keys(y).forEach(function (id) {
        if (e[id]) return;
        if (dizi) { o.push(kopya(y[id].v)); return; }
        var k = y[id].k;
        for (var n = 2; k in o; n++) k = y[id].k + "_" + n;
        o[k] = kopya(y[id].v);
      });
      return o;
    }
    if (Array.isArray(eldeki) || Array.isArray(yedek)) return eldeki;
    var s = Object.assign({}, eldeki);
    Object.keys(yedek).forEach(function (k) {
      if (k in s) s[k] = ekle(s[k], yedek[k], kayitIci);
      else if (!kayitIci) s[k] = kopya(yedek[k]);
    });
    return s;
  }

  /** Anahtari kimlik olan listeler (islemler, kategoriler): kucuk numaralarda Firebase bunlari dizi dondurur. */
  function kimlikli(v) {
    var o = {};
    Object.keys(v || {}).forEach(function (k) { if (nesneMi(v[k])) o[k] = v[k]; });
    return o;
  }

  function bosKimlik(o) {
    var id = Date.now() * 1000 + Math.floor(Math.random() * 1000);
    while (String(id) in o) id++;
    return id;
  }

  function islemIzi(x) {
    return JSON.stringify(Object.keys(x).filter(function (k) { return k !== "id"; }).sort().map(function (k) { return [k, x[k]]; }));
  }

  function islemEkle(eldeki, yedek) {
    var o = kimlikli(eldeki), izler = {};
    Object.keys(o).forEach(function (k) { izler[islemIzi(o[k])] = 1; });
    yedek = kimlikli(yedek);
    Object.keys(yedek).forEach(function (k) {
      var x = yedek[k];
      if (!(k in o)) { o[k] = x; return; }
      /* Ayni numara baska bir kayda verilmisse (baska hesabin yedegi) yeni numarayla eklenir */
      if (String(o[k].olusturma || "") === String(x.olusturma || "") || izler[islemIzi(x)]) return;
      var id = bosKimlik(o);
      o[id] = Object.assign({}, x, { id: id });
    });
    return o;
  }

  function kategoriEkle(eldeki, yedek) {
    var o = kimlikli(eldeki), adlar = {};
    function iz(x) { return hkKatNormKey(x.grup, x.ad); }
    Object.keys(o).forEach(function (k) { adlar[iz(o[k])] = 1; });
    yedek = kimlikli(yedek);
    Object.keys(yedek).forEach(function (k) {
      var x = yedek[k];
      if (adlar[iz(x)]) return;
      adlar[iz(x)] = 1;
      if (!(k in o)) { o[k] = x; return; }
      var id = bosKimlik(o);
      o[id] = Object.assign({}, x, { id: id });
    });
    return o;
  }

  /** Buluta yazilacak degisiklikler: { anahtar: yeni deger | null (sil) }. kip: "ekle" | "dondur" */
  function plan(eldeki, yedek, kip) {
    var d = {};
    eldeki = eldeki || {};
    yedek = ayikla(yedek);
    Object.keys(yedek).forEach(function (k) {
      var e = eldeki[k], y = yedek[k];
      if (yok(e)) { d[k] = kopya(y); return; }
      if (fiyatMi(k)) return; /* eski altin fiyati guncelin yerine gecmesin */
      if (kip === "dondur") { d[k] = kopya(y); return; }
      if (k === "islemler") d[k] = islemEkle(e, y);
      else if (k === "kategoriler") d[k] = kategoriEkle(e, y);
      else if (k === "butce_sablon") d[k] = Object.assign({}, e, { ekstra: ekle(e.ekstra, y.ekstra) });
      else if (/^butce_\d/.test(k)) return; /* aylik toplamlar satirlarla birlikte saklanir; ay bolunmez */
      else d[k] = ekle(e, y);
    });
    if (kip === "dondur") {
      Object.keys(eldeki).forEach(function (k) {
        if (!haricMi(k) && !fiyatMi(k) && !(k in yedek)) d[k] = null;
      });
    }
    return d;
  }

  function ozet(veri) {
    var l = [], ay = 0;
    Object.keys(ADLAR).forEach(function (k) { if (doluSay(veri[k])) l.push({ ad: ADLAR[k], sayi: k === "vefa2" || k === "vefa" ? 0 : doluSay(veri[k]) }); });
    Object.keys(veri).forEach(function (k) { if (/^butce_\d/.test(k)) ay++; });
    if (ay) l.push({ ad: "Bütçe (ay)", sayi: ay });
    return l;
  }

  /* —— Bulut ve cihaz —— */

  function bekle(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }
  function uidAl() {
    var u = fbMevcutKullanici();
    return u && !u.isAnonymous ? u.uid : "";
  }
  var BAGLANTI = "Buluta ulaşılamadı. İnternet bağlantısını kontrol edip tekrar deneyin.";

  async function buluttanAl(uid) {
    if (!uid || !global._fbDb || HK_KUYRUK.cevrimdisiMi()) throw new Error(BAGLANTI);
    HK_KUYRUK.hepsiniGonder();
    for (var i = 0; HK_KUYRUK.bekleyen(); i++) {
      if (i >= 50) throw new Error("Gönderilmeyi bekleyen kayıtlar var. Bağlantı düzelince tekrar deneyin.");
      await bekle(200);
    }
    var s = await Promise.race([
      global._fbDb.ref("users/" + uid).once("value").catch(function () { return null; }),
      bekle(20000).then(function () { return null; })
    ]);
    if (!s) throw new Error(BAGLANTI);
    if (uidAl() !== uid) throw new Error("Hesap değişti.");
    return s.val() || {};
  }

  async function oncekiOku() {
    try {
      await openDB();
      return (await promisify(tx(STORES.AYARLAR, "readonly").get(ONCEKI))) || null;
    } catch (e) { return null; }
  }

  /** Eski veri cihazdan yeniden buluta gonderilmesin. */
  async function cihaziTemizle() {
    await openDB();
    await promisify(tx(STORES.ISLEMLER, "readwrite").clear());
    await promisify(tx(STORES.KATEGORILER, "readwrite").clear());
    var anahtarlar = await promisify(tx(STORES.AYARLAR, "readonly").getAllKeys());
    for (var i = 0; i < anahtarlar.length; i++) {
      if (String(anahtarlar[i]).indexOf("bulut|") === 0) await promisify(tx(STORES.AYARLAR, "readwrite").delete(anahtarlar[i]));
    }
    ["hk-birikim-bes", "hk-birikim-donusum", "hk-cocugum", "hk-verilen-altinlar"].forEach(function (ad) {
      localStorage.removeItem(hkYerelAnahtar(ad));
    });
    var son = hkYerelAnahtar(""); /* "" veya ":uid" */
    Object.keys(localStorage).forEach(function (k) {
      if (/^hk-butce-\d+_\d+(:|$)/.test(k) && k.replace(/^hk-butce-\d+_\d+/, "") === son) localStorage.removeItem(k);
    });
  }

  async function geriYukle(veri, kip, bildir) {
    var uid = uidAl();
    var eldeki = await buluttanAl(uid);
    var d = plan(eldeki, veri, kip);
    if (Object.keys(d).length) {
      try {
        await openDB();
        await promisify(tx(STORES.AYARLAR, "readwrite").put({ key: ONCEKI, tarih: Date.now(), veri: ayikla(eldeki) }));
      } catch (e) { throw new Error("Şimdiki veriler cihaza saklanamadı, bu yüzden hiçbir şey değiştirilmedi."); }
      if (uidAl() !== uid) throw new Error("Hesap değişti.");
      var gec = setTimeout(function () { bildir("Bağlantı yavaş, yükleme sürüyor. Uygulamayı kapatmayın."); }, 15000);
      try { await global._fbDb.ref("users/" + uid).update(d); }
      catch (e2) {
        console.warn("[HK] Geri yukleme:", e2);
        throw new Error("Yedek yüklenemedi, veriler değişmedi.");
      } finally { clearTimeout(gec); }
    }
    if (kip === "dondur") await cihaziTemizle();
  }

  /* —— Ekran —— */

  var _secilen = null, _hazir = null, _mesgul = false;
  function el(id) { return document.getElementById(id); }

  function durum(metin, hata) {
    var d = el("hk-yedek-durum");
    if (!d) return;
    d.textContent = metin || "";
    d.classList.toggle("hata", !!hata);
  }

  function tarihYaz(t) {
    var d = new Date(t);
    return isNaN(d) ? "tarihi bilinmiyor" : d.toLocaleString("tr-TR", { day: "numeric", month: "long", year: "numeric", hour: "2-digit", minute: "2-digit" });
  }

  function secimiBirak() {
    _secilen = null;
    el("hk-yedek-secim").classList.add("hidden");
    el("hk-yedek-dosya").value = "";
  }

  function mesgul(m) {
    _mesgul = m;
    el("hk-yedek-modal").querySelectorAll("button").forEach(function (b) { b.disabled = m; });
  }

  async function calistir(is) {
    if (_mesgul) return;
    mesgul(true);
    try { await is(); } catch (e) {
      durum(e && e.message ? e.message : "İşlem tamamlanamadı.", true);
    }
    mesgul(false);
  }

  function ac() {
    secimiBirak();
    _hazir = null;
    el("hk-yedek-indir").textContent = "Yedeği indir";
    durum("");
    el("hk-yedek-modal").classList.remove("hidden");
    var g = el("hk-yedek-gerial");
    g.classList.add("hidden");
    oncekiOku().then(function (o) {
      if (!o) return;
      g.textContent = "Son geri yüklemeyi geri al (" + tarihYaz(o.tarih) + ")";
      g.classList.remove("hidden");
    });
  }

  function kapat() {
    if (!_mesgul) el("hk-yedek-modal").classList.add("hidden");
  }

  function dosyaIndir(f) {
    var a = document.createElement("a");
    a.href = URL.createObjectURL(f);
    a.download = f.name;
    a.rel = "noopener";
    document.body.appendChild(a);
    a.click();
    setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 20000);
    durum("Yedek indirildi: " + f.name);
  }

  function indirTikla() {
    var dugme = el("hk-yedek-indir");
    if (_hazir) {
      var f = _hazir;
      navigator.share({ files: [f] }).then(function () { durum("Yedek kaydedildi."); }, function (e) {
        if (!e || e.name !== "AbortError") dosyaIndir(f);
      });
      return;
    }
    calistir(async function () {
      durum("Yedek hazırlanıyor…");
      var uid = uidAl();
      var p = paketle(await buluttanAl(uid), uid, global.HK_VERSION_STR);
      if (!Object.keys(p.veri).length) throw new Error("Yedeklenecek kayıt yok.");
      var g = new Date(), iki = function (n) { return String(n).padStart(2, "0"); };
      var ad = "hesap-kitap-yedek-" + g.getFullYear() + "-" + iki(g.getMonth() + 1) + "-" + iki(g.getDate()) + ".json";
      var dosya = new File([JSON.stringify(p)], ad, { type: "application/json" });
      if (fbIosMi() && navigator.canShare && navigator.canShare({ files: [dosya] })) {
        /* iPhone paylasim menusunu yalnizca yeni bir dokunusla acar */
        _hazir = dosya;
        dugme.textContent = "Dosyayı kaydet";
        durum("Yedek hazır. Kaydetmek için düğmeye bir kez daha dokunun.");
        return;
      }
      dosyaIndir(dosya);
    });
  }

  function dosyaSecildi() {
    var f = el("hk-yedek-dosya").files[0];
    if (!f) return;
    calistir(async function () {
      try {
        durum("");
        if (f.size > EN_BUYUK) throw new Error("Dosya çok büyük.");
        var p = coz(await f.text());
        _secilen = p;
        el("hk-yedek-tarih").textContent = "Yedek tarihi: " + tarihYaz(p.tarih);
        el("hk-yedek-ozet").textContent = ozet(p.veri).map(function (x) { return x.ad + (x.sayi ? ": " + x.sayi : ""); }).join(" · ");
        el("hk-yedek-baska").classList.toggle("hidden", !p.hesap || p.hesap === uidAl());
        el("hk-yedek-secim").classList.remove("hidden");
      } catch (e) { secimiBirak(); throw e; }
    });
  }

  function yukle(veri, kip, soru) {
    if (_mesgul || (soru && !global.confirm(soru))) return;
    calistir(async function () {
      durum("Yükleniyor… Uygulamayı kapatmayın.");
      await geriYukle(veri, kip, durum);
      durum("Tamamlandı, sayfa yenileniyor…");
      await bekle(1200);
      location.reload();
      await bekle(10000);
    });
  }

  function bagla() {
    var menu = el("hk-ayar-yedek"), modal = el("hk-yedek-modal");
    if (!menu || !modal) return;
    menu.addEventListener("click", function () { HK_AYARLAR.menuKapat(); ac(); });
    el("hk-yedek-kapat").addEventListener("click", kapat);
    modal.addEventListener("click", function (e) { if (e.target === modal) kapat(); });
    document.addEventListener("keydown", function (e) { if (e.key === "Escape") kapat(); });
    el("hk-yedek-indir").addEventListener("click", indirTikla);
    el("hk-yedek-sec").addEventListener("click", function () { el("hk-yedek-dosya").click(); });
    el("hk-yedek-dosya").addEventListener("change", dosyaSecildi);
    el("hk-yedek-ekle").addEventListener("click", function () { if (_secilen) yukle(_secilen.veri, "ekle"); });
    el("hk-yedek-dondur").addEventListener("click", function () {
      if (_secilen) yukle(_secilen.veri, "dondur", "Şimdiki kayıtlar kaldırılıp yerine yedektekiler konacak. Yedekten sonra girilenler görünmeyecek. Devam edilsin mi?");
    });
    el("hk-yedek-gerial").addEventListener("click", async function () {
      var o = await oncekiOku();
      if (o) yukle(o.veri, "dondur", "Veriler " + tarihYaz(o.tarih) + " tarihindeki haline dönecek. O zamandan sonra girilenler görünmeyecek. Devam edilsin mi?");
    });
  }

  global.HK_YEDEK = { paketle: paketle, coz: coz, plan: plan, ozet: ozet, geriYukle: geriYukle, buluttanAl: buluttanAl, oncekiOku: oncekiOku };
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", bagla);
  else bagla();
})(window);
