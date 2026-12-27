/* birikim.js */
var BirikimModule = (function() {
  var $ = function(id){return document.getElementById(id);};
  var _islemler = [];
  var _kategoriler = [];
  var _manuelIslemler = {}; // { kalemAd: [{id,tarih,tutar,aciklama}] }
  var _besKayitlar = []; // [{id, ad, aylik}] — sadece hatırlatma, alttaki birikime karışmaz
  var _donusumler = []; // [{id,tarih,hedef,not,bozulan:[{kalem,tutar}],eklenen:[{aciklama,tutar}]}]
  /* Kullanıcının yazdığı güncel değerler: [{id,kalem,deger,tarih,zaman,bakiye,fark}]
     bakiye ve fark (dönüşümlerde gerçekleşen artış) değerin yazıldığı andaki halidir; sonraki hareketler üstüne eklenir */
  var _degerler = [];
  var _degerKalem = "";
  /* Birikim hedefleri: [{id,kalem,tutar,tarih (boş olabilir),zaman}]. Dönüşümün "hedef"i ile karışmasın diye adı amaç */
  var _amaclar = [];
  var _amacKalem = "";
  var _yazHata = false; /* son bulut yazması reddedildi */
  var _besYuklendi = false;
  var _dnKaydediyor = false;
  var _dnKilitHedef = "";
  var _dnDuzen = ""; /* düzenlenen dönüşümün kimliği */
  var _dnNesil = 0;
  var _yukleNesil = 0;
  var _kalemOn = {}; // islem.kategori metni -> birikim kalemi
  var _yon = "koy", _duzenlenen = null, _kaydediyor = false;
  /* Ekranda açık duranlar; yeniden çizimde korunur */
  var _acik = {}, _tumKayit = {}, _acikDonem = {}, _boslarAcik = false, _odak = null;
  var _donemTur = "ay", _donemTumu = false;
  var _grafikKalem = "", _grafikTumu = false, _grafikTablo = false, _grafik = null; /* çizilen noktalar */
  var _aktifBesId = null;
  var _modalKoruma = 0;

  function para(n){return Number(n||0).toLocaleString("tr-TR",{minimumFractionDigits:2,maximumFractionDigits:2});}
  function kurus(n){
    var x=parseFloat(n);
    if(!isFinite(x)) return 0;
    return Math.round(x*100)/100;
  }
  function tutarMetinOku(v){return hkTutarOku(v);}
  function tutarYaz(n){return String(n).replace(".",",");}
  /** Boş ya da sıfır değil ama tutar olarak okunamıyor */
  function tutarBozuk(v){return !/^[\s0.,]*$/.test(v||"")&&!(tutarMetinOku(v)>0);}
  var TUTAR_ANLASILMADI="Tutar anlaşılmadı. Örnek: 1.500,50";

  /* Bulutta birikim adı anahtardır; anahtarda . # $ / [ ] olamaz. Yalnız bunlar kodlanır, öteki adlar aynen kalır. */
  var ANAHTAR_YASAK=/[.#$\/\[\]]/;
  function anahtarKodla(ad){
    return ad.replace(/%(?=2E|23|24|2F|5B|5D|25)/g,"%25").replace(/[.#$\/\[\]]/g,function(c){return "%"+c.charCodeAt(0).toString(16).toUpperCase();});
  }
  function anahtarCoz(k){return k.replace(/%(2E|23|24|2F|5B|5D|25)/g,function(_,h){return String.fromCharCode(parseInt(h,16));});}
  /** Bulut gerçekten okundu mu (boş gelmesi "silinmiş" demektir), yoksa okuma başarısız mı oldu? */
  function bulutOkundu(yol){return typeof HK_KUYRUK==="undefined"||HK_KUYRUK.okunduMu(yol);}

  function kalemEsit(a,b){
    return String(a||"").trim().toLocaleLowerCase("tr")===String(b||"").trim().toLocaleLowerCase("tr");
  }
  function kalemKanun(ad,adlar){
    var temiz=String(ad||"").trim().replace(/\s+/g," ");
    if(!temiz) return "";
    for(var i=0;i<(adlar||[]).length;i++){
      if(kalemEsit(adlar[i],temiz)) return adlar[i];
    }
    return temiz.slice(0,60);
  }
  function bugun(){var d=new Date();return d.getFullYear()+"-"+String(d.getMonth()+1).padStart(2,"0")+"-"+String(d.getDate()).padStart(2,"0");}
  function buAy(){var d=new Date();return d.getFullYear()+"-"+String(d.getMonth()+1).padStart(2,"0");}
  function tarihFmt(t){
    if(!t)return"";
    var p=String(t).split("-");
    if(p.length>=3&&p[2])return p[2]+"."+p[1]+"."+p[0];
    if(p.length===2&&p[1])return p[1]+"."+p[0];
    return String(t);
  }
  function esc(v){return String(v==null?"":v).replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;").replace(/'/g,"&#39;");}

  function birikimGrupMu(grup) {
    if (typeof HKKategori !== "undefined" && HKKategori.isBirikimGrup) {
      return HKKategori.isBirikimGrup(grup);
    }
    var g = typeof HKKategori !== "undefined" && HKKategori.normGrup
      ? HKKategori.normGrup(grup)
      : String(grup || "").trim().toLocaleUpperCase("tr");
    return g === "BIRIKIM";
  }

  /** Islem hangi birikim kalemine ait — BIRIKIM/BİRİKİM yazim farklarini kategori listesiyle eslestirir. */
  function islemBirikimKalem(islem) {
    var k = String(islem.kategori || "");
    if (!Object.prototype.hasOwnProperty.call(_kalemOn, k)) _kalemOn[k] = birikimKalemCoz(islem);
    return _kalemOn[k];
  }
  function birikimKalemCoz(islem) {
    var katRaw = String(islem.kategori || "").trim();
    if (!katRaw) return null;
    var kat = kategoriEtiket(islem) || katRaw;

    if (typeof HKKategori !== "undefined" && HKKategori.normKey && _kategoriler.length) {
      var arananKey = HKKategori.normKey(kat);
      if (!arananKey && katRaw !== kat) arananKey = HKKategori.normKey(katRaw);
      for (var i = 0; i < _kategoriler.length; i++) {
        var k = _kategoriler[i];
        if (!birikimGrupMu(k.grup)) continue;
        var canon = HKKategori.canonicalEtiket(k.grup, k.ad);
        if (HKKategori.normKey(canon) === arananKey) {
          return { ad: String(k.ad || "").trim(), kategori: canon };
        }
      }
    }

    var parca = kat.split(" - ");
    if (parca.length < 2) return null;
    var grup = parca[0].trim();
    var ad = parca.slice(1).join(" - ").trim();
    if (!birikimGrupMu(grup) || !ad) return null;
    return { ad: ad, kategori: kat };
  }

  function kategoriEtiket(islem) {
    if (typeof HKKategori !== "undefined" && HKKategori.resolve) {
      return HKKategori.resolve(islem.kategori, _kategoriler) || String(islem.kategori || "").trim();
    }
    return String(islem.kategori || "").trim();
  }

  function besNormalize(v){
    var out=[];
    if(!v) return out;
    var arr=Array.isArray(v)?v:Object.values(v);
    arr.forEach(function(x){
      if(!x||typeof x!=="object") return;
      var ad=String(x.ad||x.isim||"").trim();
      if(!ad) return;
      out.push({
        id:x.id||("bes"+Date.now()+"_"+Math.random().toString(36).slice(2,6)),
        ad:ad.slice(0,40),
        aylik:parseFloat(x.aylik!=null?x.aylik:x.tutar)||0
      });
    });
    return out;
  }

  function besYerelOku(){
    try { return besNormalize(JSON.parse(localStorage.getItem(hkYerelAnahtar("hk-birikim-bes")) || "null")); }
    catch (e) { return []; }
  }
  function besYerelYaz(){
    try { localStorage.setItem(hkYerelAnahtar("hk-birikim-bes"), JSON.stringify(_besKayitlar)); } catch (e) {}
  }

  /* Firebase */
  function donusumNormalize(v){
    var out=[];
    if(!v) return out;
    var arr=Array.isArray(v)?v:Object.values(v);
    arr.forEach(function(x){
      if(!x||typeof x!=="object") return;
      var hedef=String(x.hedef||x.ad||"").trim().replace(/\s+/g," ");
      var tarih=String(x.tarih||"").trim();
      if(!hedef||!/^\d{4}-\d{2}-\d{2}/.test(tarih)) return;
      var birlesik={};
      var sira=[];
      (Array.isArray(x.bozulan)?x.bozulan:[]).forEach(function(b){
        if(!b||typeof b!=="object") return;
        var kalem=String(b.kalem||b.ad||"").trim().replace(/\s+/g," ");
        var tutar=kurus(b.tutar);
        if(!kalem||tutar<=0||kalemEsit(kalem,hedef)) return;
        var kayitli=(b.kayitli!=null&&b.kayitli!=="")?kurus(b.kayitli):tutar;
        if(kayitli<0) kayitli=0;
        if(kayitli>tutar) kayitli=tutar;
        var key=kalem.toLocaleLowerCase("tr");
        if(!birlesik[key]){
          birlesik[key]={kalem:kalem.slice(0,60),tutar:0,kayitli:0};
          sira.push(key);
        }
        birlesik[key].tutar=kurus(birlesik[key].tutar+tutar);
        birlesik[key].kayitli=kurus(birlesik[key].kayitli+kayitli);
      });
      var bozulan=sira.map(function(key){return birlesik[key];}).filter(function(b){return b.tutar>0;});
      bozulan.forEach(function(b){ if(b.kayitli>b.tutar) b.kayitli=b.tutar; });
      var eklenen=[];
      (Array.isArray(x.eklenen)?x.eklenen:[]).forEach(function(e){
        if(!e||typeof e!=="object") return;
        var tutar=kurus(e.tutar);
        if(tutar<=0) return;
        var aciklama=String(e.aciklama||e.ad||"").trim().replace(/\s+/g," ");
        if(!aciklama) aciklama="Eklenen";
        eklenen.push({aciklama:aciklama.slice(0,80),tutar:tutar});
      });
      if(!bozulan.length) return;
      out.push({
        id:String(x.id||("dn"+Date.now()+"_"+Math.random().toString(36).slice(2,6))),
        tarih:tarih.substr(0,10),
        hedef:hedef.slice(0,60),
        not:String(x.not||"").trim().slice(0,120),
        bozulan:bozulan,
        eklenen:eklenen
      });
    });
    out.sort(function(a,b){return b.tarih.localeCompare(a.tarih)||String(b.id).localeCompare(String(a.id));});
    return out;
  }
  function donusumYerelOku(){
    try { return donusumNormalize(JSON.parse(localStorage.getItem(hkYerelAnahtar("hk-birikim-donusum")) || "null")); }
    catch (e) { return []; }
  }
  function donusumYerelYaz(){
    try { localStorage.setItem(hkYerelAnahtar("hk-birikim-donusum"), JSON.stringify(_donusumler)); } catch (e) {}
  }
  function donusumBozulanToplam(d){
    var t=0;
    ((d&&d.bozulan)||[]).forEach(function(b){t+=kurus(b.tutar);});
    return kurus(t);
  }
  function donusumEklenenToplam(d){
    var t=0;
    ((d&&d.eklenen)||[]).forEach(function(e){t+=kurus(e.tutar);});
    return kurus(t);
  }
  function donusumToplam(d){
    return kurus(donusumBozulanToplam(d)+donusumEklenenToplam(d));
  }
  function donusumlerHedef(ad){
    return _donusumler.filter(function(d){return kalemEsit(d.hedef,ad);});
  }
  function donusumlerKaynak(ad){
    return _donusumler.filter(function(d){
      return (d.bozulan||[]).some(function(b){return kalemEsit(b.kalem,ad);});
    });
  }
  function donusenTutar(ad){
    var t=0;
    donusumlerKaynak(ad).forEach(function(d){
      (d.bozulan||[]).forEach(function(b){
        if(kalemEsit(b.kalem,ad)) t+=kurus(b.tutar);
      });
    });
    return kurus(t);
  }
  /** Kayıtlarda duran kısım. Eski kayıtlarda alan yoksa tutarın tamamı kayıtlı sayılır. */
  function bozulanKayitli(b){
    var tutar=kurus(b&&b.tutar);
    if(!b||(b.kayitli==null||b.kayitli==="")) return tutar;
    var k=kurus(b.kayitli);
    if(k<0) k=0;
    if(k>tutar) k=tutar;
    return k;
  }
  function bozulanFark(b){
    return kurus(kurus(b&&b.tutar)-bozulanKayitli(b));
  }
  function donusenFark(ad){
    var t=0;
    donusumlerKaynak(ad).forEach(function(d){
      (d.bozulan||[]).forEach(function(b){
        if(kalemEsit(b.kalem,ad)) t+=bozulanFark(b);
      });
    });
    return kurus(t);
  }
  function donusumHedefAdlari(ad){
    var adlar=[];
    donusumlerKaynak(ad).forEach(function(d){
      if(d.hedef && adlar.indexOf(d.hedef)<0) adlar.push(d.hedef);
    });
    return adlar;
  }

  function degerNormalize(v){
    return Object.values(v||{}).filter(function(x){return x&&x.kalem&&isFinite(parseFloat(x.deger));}).map(function(x){
      return {id:String(x.id||"dg"+Date.now()+"_"+Math.random().toString(36).slice(2,6)),kalem:String(x.kalem),deger:Math.max(0,kurus(x.deger)),
        tarih:String(x.tarih||""),zaman:Number(x.zaman)||0,bakiye:kurus(x.bakiye),fark:kurus(x.fark)};
    });
  }
  function amacNormalize(v){
    return Object.values(v||{}).filter(function(x){return x&&x.kalem&&parseFloat(x.tutar)>0;}).map(function(x){
      return {id:String(x.id||"am"+Date.now()+"_"+Math.random().toString(36).slice(2,6)),kalem:String(x.kalem),tutar:kurus(x.tutar),
        tarih:/^\d{4}-\d{2}-\d{2}$/.test(x.tarih||"")?x.tarih:"",zaman:Number(x.zaman)||0};
    });
  }
  function amacBul(ad){return sonYazilan(_amaclar,ad);}
  function amacSil(ad){_amaclar=_amaclar.filter(function(x){return !kalemEsit(x.kalem,ad);});}
  /** Hedefe göre durum. ay: bu aydan sonra hedefe kalan ay (hedef bu aydaysa 1); tarih yoksa 0 */
  function amacDurum(a,guncel){
    var d={kalan:Math.max(0,kurus(a.tutar-guncel)),yuzde:Math.max(0,Math.min(100,Math.floor(guncel/a.tutar*100+1e-9))),ay:0,gecti:false,aylik:0};
    if(d.kalan>0&&a.tarih){
      var b=bugun();
      d.gecti=a.tarih<b;
      if(!d.gecti){
        d.ay=Math.max(1,(a.tarih.slice(0,4)-b.slice(0,4))*12+(a.tarih.slice(5,7)-b.slice(5,7)));
        d.aylik=Math.ceil(kurus(d.kalan*100)/d.ay)/100;
      }
    }
    return d;
  }
  function amacMetni(a,guncel){
    var d=amacDurum(a,guncel);
    if(!d.kalan) return "Hedefe ulaşıldı.";
    return "Kalan <b>"+para(d.kalan)+" TL</b>"+(d.gecti?' · <em class="bk-eksi">Hedef tarihi geçti</em>':d.ay?" · "+(d.ay===1?"bu ay":d.ay+" ay boyunca ayda")+" <b>"+para(d.aylik)+" TL</b> gerekiyor":"");
  }
  /* —— Düzenli birikim: İşlemler'deki "Tekrarlayan" kayıtlarıdır, burada ayrıca saklanmaz —— */
  function tekrarVar(){return typeof TekrarModule!=="undefined"&&TekrarModule.hazirMi();}
  function duzenliler(ad){
    if(!tekrarVar()) return [];
    return TekrarModule.liste().filter(function(t){
      var k=t.tip==="gider"&&islemBirikimKalem(t);
      return k&&kalemEsit(k.ad,ad);
    });
  }
  function duzenliToplam(l){return kurus(l.reduce(function(t,x){return t+x.tutar;},0));}
  /** Kayıt tarihinden sonraki soruların başlayacağı ay. Eski tarihli kayıtta geçmiş aylar sorulmaz. */
  function duzenliBaslangic(tarih,b){
    if(tarih>b) return tarih.slice(0,7);
    var ay=TekrarModule.ayEkle(tarih.slice(0,7),1);
    return ay<b.slice(0,7)?b.slice(0,7):ay;
  }
  function duzenliHtml(l){
    var b=bugun();
    return l.map(function(t){
      var bekleyen=TekrarModule.bekleyenler([t],b)[0];
      return '<p class="bk-deger-not bk-duzenli"><span>Her ayın '+t.gun+'. günü <b>'+para(t.tutar)+' TL</b> · '+
        (bekleyen?'<em class="bk-eksi">'+tarihFmt(bekleyen.tarih)+' ekleme bekliyor</em>':"sıradaki "+tarihFmt(TekrarModule.siradaki(t,b)))+'</span>'+
        (bekleyen?'<button type="button" class="bk-link" data-is="bekleyen">İşlemler’de ekle ›</button>':'<button type="button" class="bk-link" data-is="duzenli" data-id="'+esc(t.id)+'">Düzenle</button>')+'</p>';
    }).join("");
  }
  /** Hedef ile düzenli birikimin karşılaştırması */
  function amacDuzenliHtml(ad,d,l){
    if(!d.kalan||!tekrarVar()) return "";
    var ayda=duzenliToplam(l);
    if(!l.length) return d.aylik?'<button type="button" class="bk-link" data-is="amac-duzenli" data-kalem="'+esc(ad)+'">Her ay '+para(d.aylik)+' TL ayır ›</button>':"";
    if(d.aylik) return '<p class="bk-deger-not">'+(ayda<d.aylik-0.009?'Düzenli birikim hedef için ayda <em class="bk-eksi">'+para(d.aylik-ayda)+' TL</em> eksik.':"Düzenli birikim hedefe yetiyor.")+'</p>';
    var ay=Math.ceil(kurus(d.kalan)/ayda-1e-9);
    return '<p class="bk-deger-not">Ayda '+para(ayda)+' TL ile hedefe yaklaşık '+ay+' ayda ulaşılır.</p>';
  }
  /** İki cihaz aynı anda yazdıysa sonuncusu geçerlidir. */
  function sonYazilan(liste,ad){
    return liste.filter(function(x){return kalemEsit(x.kalem,ad);}).sort(function(a,b){return b.zaman-a.zaman;})[0]||null;
  }
  function degerBul(ad){return sonYazilan(_degerler,ad);}
  function degerSil(ad){_degerler=_degerler.filter(function(x){return !kalemEsit(x.kalem,ad);});}
  /** bakiye: net yatırılan; guncel: yazılan değer + sonraki hareketler (değer yazılmadıysa bakiye) */
  function kalemOzet(ad,liste){
    var o={bakiye:0,yatirilan:0,kazanc:0,deger:degerBul(ad)};
    (liste||[]).forEach(function(i){
      o.bakiye+=i.tutar;
      if(i.tutar>0&&i.yon!=="deger") o.yatirilan+=i.tutar;
    });
    o.bakiye=o.guncel=kurus(o.bakiye);
    if(o.deger){
      o.guncel=Math.max(0,kurus(o.deger.deger+o.bakiye-o.deger.bakiye-donusenFark(ad)+o.deger.fark));
      o.kazanc=kurus(o.guncel-o.bakiye);
    }
    return o;
  }
  function kazancHtml(k,yatirilan){
    if(Math.abs(k)<0.01) return "Kazanç yok";
    var y=yatirilan>0?" (%"+(Math.round(Math.abs(k)/yatirilan*1000)/10).toLocaleString("tr-TR")+")":"";
    return '<em class="'+(k>0?"bk-arti":"bk-eksi")+'">'+(k>0?"Kazanç +":"Zarar ")+para(Math.abs(k))+y+'</em>';
  }

  async function fbYukle(){
    var nesil = _dnNesil;
    var besFbOk = false;
    var dnFbOk = false;
    var gelenDn = [];
    var gelenDeger = null, gelenAmac = null;
    if(typeof window._fbDb!=="undefined"&&window._fbDb){
      try{
        var v=await fbRtdbOku("birikim_manuel")||{},manuel={},bozukAd=false;
        Object.keys(v).forEach(function(k){
          var ad=anahtarCoz(k);
          if(ANAHTAR_YASAK.test(k)) bozukAd=true;
          manuel[ad]=(manuel[ad]||[]).concat(Object.values(v[k]||[]).filter(Boolean)); /* bulut seyrek diziyi nesne döndürebilir */
        });
        _manuelIslemler=manuel;
        /* Eski sürümde böyle bir ad kuyrukta takılı kaldıysa doğru anahtarla yeniden gönderilir */
        if(bozukAd) await fbKaydet();
      }
      catch(e){console.error("[Birikim] yukle",(e&&e.code)||e.message||e);}
      try{var dg=await fbRtdbOku("birikim_deger");if(dg||bulutOkundu("birikim_deger")) gelenDeger=degerNormalize(dg);}
      catch(e){console.error("[Birikim] deger yukle",(e&&e.code)||e.message||e);}
      try{var am=await fbRtdbOku("birikim_hedef");if(am||bulutOkundu("birikim_hedef")) gelenAmac=amacNormalize(am);}
      catch(e){console.error("[Birikim] hedef yukle",(e&&e.code)||e.message||e);}
      try{var b=await fbRtdbOku("birikim_bes");besFbOk=bulutOkundu("birikim_bes");_besKayitlar=besNormalize(b);}
      catch(e){_besKayitlar=[];console.error("[Birikim] bes yukle",(e&&e.code)||e.message||e);}
      try{var dn=await fbRtdbOku("birikim_donusum");gelenDn=donusumNormalize(dn);dnFbOk=bulutOkundu("birikim_donusum");}
      catch(e){gelenDn=[];console.error("[Birikim] donusum yukle",(e&&e.code)||e.message||e);}
    }
    if(nesil!==_dnNesil) return;
    if(gelenDeger) _degerler=gelenDeger;
    if(gelenAmac) _amaclar=gelenAmac;
    /* Cihazdaki kopya yalnız bulut okunamazsa kullanılır; yoksa başka cihazda silinen kayıt geri gelir */
    if(!besFbOk && !_besKayitlar.length){
      var yerel = besYerelOku();
      if(yerel.length) _besKayitlar = yerel;
    }
    besYerelYaz();
    if(dnFbOk){
      _donusumler = gelenDn;
      donusumYerelYaz();
    }else{
      var yerelDn = donusumYerelOku();
      if(yerelDn.length) _donusumler = yerelDn;
    }
    _besYuklendi = true;
  }
  function besRapor(){
    var kayitlar = _besKayitlar.map(function(k){
      return { ad: k.ad, tutar: parseFloat(k.aylik) || 0 };
    });
    var toplam = 0;
    kayitlar.forEach(function(k){ toplam += k.tutar; });
    return { kayitlar: kayitlar, toplam: toplam };
  }
  async function besRaporGetir(){
    if(!_besYuklendi){
      if(typeof window._fbDb !== "undefined" && window._fbDb){
        try { await fbYukle(); } catch (e) {}
      }
      if(!_besKayitlar.length){
        var yerel = besYerelOku();
        if(yerel.length) _besKayitlar = yerel;
      }
    }
    return besRapor();
  }
  async function fbKaydet(){
    if(typeof window._fbDb!=="undefined"&&window._fbDb){
      try{
        var obj={};
        Object.keys(_manuelIslemler).forEach(function(ad){obj[anahtarKodla(ad)]=_manuelIslemler[ad];});
        await fbRtdbRef("birikim_manuel").set(obj);
        _yazHata=false;
      }catch(e){_yazHata=true;console.error("[Birikim] kaydet",e);}
    }
  }
  async function fbBesKaydet(){
    besYerelYaz();
    if(typeof window._fbDb!=="undefined"&&window._fbDb){
      try{
        var obj={};
        _besKayitlar.forEach(function(x){if(x&&x.id)obj[x.id]=x;});
        await fbRtdbRef("birikim_bes").set(obj);
        _yazHata=false;
      }catch(e){_yazHata=true;console.error("[Birikim] bes kaydet",e);}
    }
  }
  async function fbDonusumKaydet(){
    _dnNesil++;
    donusumYerelYaz();
    if(typeof window._fbDb!=="undefined"&&window._fbDb){
      try{
        if(!_donusumler.length){
          await fbRtdbRef("birikim_donusum").set(null);
          _yazHata=false;
          return;
        }
        var obj={};
        _donusumler.forEach(function(x){if(x&&x.id)obj[x.id]=x;});
        await fbRtdbRef("birikim_donusum").set(obj);
        _yazHata=false;
      }catch(e){_yazHata=true;console.error("[Birikim] donusum kaydet",e);}
    }
  }

  function fbDegerKaydet(){return fbListeKaydet("birikim_deger",_degerler);}
  function fbAmacKaydet(){return fbListeKaydet("birikim_hedef",_amaclar);}
  async function fbListeKaydet(yol,liste){
    _dnNesil++;
    if(typeof window._fbDb!=="undefined"&&window._fbDb){
      try{
        var obj={};
        liste.forEach(function(x){obj[x.id]=x;});
        await fbRtdbRef(yol).set(obj);
        _yazHata=false;
      }catch(e){_yazHata=true;console.error("[Birikim] "+yol+" kaydet",e);}
    }
  }

  /* İşlemlerden BİRİKİM grubunu çek */
  function islemKalemleri(){
    var kalemler = {};
    _islemler.forEach(function(i){
      var eslesme = islemBirikimKalem(i);
      if (!eslesme || !eslesme.ad) return;
      var ad = eslesme.ad;
      if(!kalemler[ad]) kalemler[ad] = [];
      kalemler[ad].push({
        id:i.id, tarih:i.tarih,
        /* Gider birikime konan, gelir birikimden çekilen paradır */
        tutar:(parseFloat(i.tutar)||0)*(i.tip==="gelir"?-1:1),
        aciklama:i.aciklama||"",
        kaynak:"islem"
      });
    });
    return kalemler;
  }

  /** Kategori yönetimindeki BIRIKIM grubu kalemleri (işlem olmasa da kart olarak gösterilir). */
  function birikimKategoriAdlari(){
    var adSet = {};
    _kategoriler.forEach(function(k){
      if(!birikimGrupMu(k.grup)) return;
      var ad = String(k.ad || "").trim();
      if(ad) adSet[ad] = true;
    });
    return Object.keys(adSet).sort(function(a,b){ return a.localeCompare(b, "tr"); });
  }

  /* Yıl çıkar — YYYY-MM-DD veya YYYY-MM için ilk 4 hane */
  function tarihtenYil(t){
    if(!t)return null;
    var s=String(t).trim();
    if(s.length < 4) return null;
    var yy=s.substr(0,4);
    if(!/^\d{4}$/.test(yy)) return null;
    var n=parseInt(yy,10);
    if(n < 1900 || n > 2200) return null;
    return yy;
  }

  /* Ay çıkar — YYYY-MM-DD veya YYYY-MM için ilk 7 hane */
  function tarihtenAy(t){
    if(!t)return null;
    var s=String(t).trim();
    if(s.length < 7) return null;
    var ym=s.substr(0,7);
    if(!/^\d{4}-\d{2}$/.test(ym)) return null;
    var mm=parseInt(ym.substr(5,2),10);
    if(mm < 1 || mm > 12) return null;
    return ym;
  }

  var AY_ADLARI=["Ocak","\u015eubat","Mart","Nisan","May\u0131s","Haziran","Temmuz","A\u011fustos","Eyl\u00fcl","Ekim","Kas\u0131m","Aral\u0131k"];
  var KALEM_RENK=["var(--gold)","var(--green)","#60a5fa","#c084fc","#fb923c","#2dd4bf","#f472b6"];

  function ayEtiket(ym){
    var p=String(ym||"").split("-");
    var y=p[0]||"";
    var m=parseInt(p[1],10)||0;
    var ad=(m>=1&&m<=12)?AY_ADLARI[m-1]:(p[1]||"");
    return ad+(y?" "+y:"");
  }

  function tarihGunEtiket(t){
    var s=String(t||"").trim();
    var p=s.split("-");
    var y=p[0]||"";
    var m=parseInt(p[1],10)||0;
    var d=p[2]?parseInt(p[2],10):0;
    var ad=(m>=1&&m<=12)?AY_ADLARI[m-1]:(p[1]||"");
    if(d) return d+" "+ad+" "+y;
    return ad+(y?" "+y:"");
  }

  function tarihKey(t){
    var s=String(t||"").trim();
    if(/^\d{4}-\d{2}-\d{2}/.test(s)) return s.substr(0,10);
    if(/^\d{4}-\d{2}$/.test(s)) return s+"-01";
    return null;
  }

  function ilkBirikimTarihi(kmap){
    var min=null;
    Object.keys(kmap||{}).forEach(function(ad){
      (kmap[ad]||[]).forEach(function(i){
        var k=tarihKey(i&&i.tarih);
        if(!k) return;
        if(!min||k<min) min=k;
      });
    });
    return min;
  }

  /* —— Hesap —— */
  /** Dönemlere (ay veya yıl) göre birikim, gelir ve kalem kırılımı; yeniden eskiye.
      Dönüşümdeki değer artışı ve dışarıdan eklenen para (disi) biriktirilmiş sayılmaz.
      yatan: yalnız İşlemler'den giden para; gelire oran bununla bulunur. */
  function donemler(kmap,kes){
    var m={};
    function al(k){return m[k]||(m[k]={key:k,toplam:0,yatan:0,disi:0,gelir:0,kalemler:{}});}
    Object.keys(kmap).forEach(function(ad){
      kmap[ad].forEach(function(i){
        var k=kes(i.tarih);
        if(!k) return;
        var d=al(k);
        var t=donemTutari(i);
        d.toplam=kurus(d.toplam+t);
        d.disi=kurus(d.disi+(i.disi||0));
        if(i.kaynak==="islem") d.yatan=kurus(d.yatan+t);
        d.kalemler[ad]=kurus((d.kalemler[ad]||0)+t);
      });
    });
    _islemler.forEach(function(i){
      /* Birikimden çekilen para gelir sayılmaz */
      if(i.tip!=="gelir"||islemBirikimKalem(i)) return;
      var k=kes(i.tarih);
      if(k) al(k).gelir+=parseFloat(i.tutar)||0;
    });
    return Object.keys(m).sort().reverse().map(function(k){return m[k];}).filter(function(d){
      return d.disi>0.009||Object.keys(d.kalemler).some(function(ad){return d.kalemler[ad]!==0;});
    });
  }
  function donemTutari(i){return i.tutar-(i.disi||0);}
  function isaretli(n){return (n>0.009?"+":n<-0.009?"−":"")+para(Math.abs(n));}
  function oranYaz(d){return d&&d.gelir>0&&d.yatan>0?"%"+Math.round(d.yatan/d.gelir*100):"";}
  function kalemAnahtar(ad){return String(ad||"").trim().toLocaleLowerCase("tr");}

  /* Manuel + İşlemler + tanımlı BIRIKIM kategorileri + dönüşümler. Büyük/küçük harf farkı ayrı kalem yapmaz. */
  function tumKalemler(){
    var islem=islemKalemleri(),adlar={},sonuc={};
    function kanon(ad){
      var k=kalemAnahtar(ad);
      if(!adlar[k]){adlar[k]=String(ad).trim();sonuc[adlar[k]]=[];}
      return adlar[k];
    }
    birikimKategoriAdlari().forEach(kanon);
    Object.keys(islem).forEach(function(ad){
      var l=sonuc[kanon(ad)];
      islem[ad].forEach(function(i){l.push(i);});
    });
    Object.keys(_manuelIslemler).forEach(function(ad){
      var l=sonuc[kanon(ad)];
      (_manuelIslemler[ad]||[]).forEach(function(m){
        if(m) l.push({id:m.id,tarih:m.tarih,tutar:parseFloat(m.tutar)||0,aciklama:m.aciklama||"",kaynak:"manuel",mkalem:ad});
      });
    });
    donusumleriUygula(sonuc,kanon);
    Object.keys(sonuc).forEach(function(ad){
      sonuc[ad].sort(function(a,b){return String(b.tarih||"").localeCompare(String(a.tarih||""));});
    });
    return sonuc;
  }

  function donusumleriUygula(sonuc,kanon){
    _donusumler.forEach(function(d){
      (d.bozulan||[]).forEach(function(b){
        var liste=sonuc[kanon(b.kalem)];
        var tutar=kurus(b.tutar);
        var fark=bozulanFark(b);
        if(fark>0.009){
          liste.push({
            id:d.id+"_deger_"+b.kalem,
            tarih:d.tarih,
            tutar:fark,
            disi:fark,
            aciklama:"Kayıtlarda yoktu · program öncesi ve değer artışı",
            kaynak:"donusum",
            yon:"deger",
            donusumId:d.id,
            hedef:d.hedef
          });
        }
        liste.push({
          id:d.id+"_boz_"+b.kalem,
          tarih:d.tarih,
          tutar:-tutar,
          aciklama:d.hedef+" için bozuldu",
          kaynak:"donusum",
          yon:"bozulan",
          donusumId:d.id,
          hedef:d.hedef
        });
      });
      var ekNot=d.not?" · "+d.not:"";
      sonuc[kanon(d.hedef)].push({
        id:d.id+"_hedef",
        tarih:d.tarih,
        tutar:donusumToplam(d),
        disi:donusumEklenenToplam(d),
        aciklama:"Dönüşümle oluştu"+ekNot,
        kaynak:"donusum",
        yon:"hedef",
        donusumId:d.id
      });
    });
  }

  function donusumHikayeHtml(ad){
    var gelen=donusumlerHedef(ad);
    if(!gelen.length) return "";
    var h='<div class="bk-hikaye">';
    h+='<div class="bk-hikaye-ust">';
    h+='<div class="bk-hikaye-baslik">Bu birikim nasıl oluştu</div>';
    h+='<button type="button" class="bk-hikaye-ekle" data-hedef="'+esc(ad)+'">Başka birikimden ekle</button>';
    h+='</div>';
    h+='<div class="bk-hikaye-izgara">';
    gelen.forEach(function(d){
      var ekT=donusumEklenenToplam(d);
      var ekVar=d.eklenen.length>0;
      h+='<div class="bk-hikaye-kart">';
      h+='<div class="bk-hikaye-kart-ust">';
      h+='<div class="bk-hikaye-tarih">'+esc(tarihGunEtiket(d.tarih))+'</div>';
      h+='<button type="button" class="bk-hikaye-duzen" data-is="donusum" data-id="'+esc(d.id)+'">Düzenle</button>';
      h+='<button type="button" class="bk-hikaye-geri" data-id="'+esc(d.id)+'" title="Bu dönüşümü geri al">Geri al</button>';
      h+='</div>';
      if(d.not) h+='<div class="bk-hikaye-not">'+esc(d.not)+'</div>';
      h+='<div class="bk-hikaye-kaynaklar">';
      d.bozulan.forEach(function(b){
        var fark=bozulanFark(b);
        h+='<div class="bk-hikaye-kaynak">';
        h+='<div class="bk-hikaye-satir"><span>'+esc(b.kalem)+'</span><span>'+para(b.tutar)+' TL</span></div>';
        if(fark>0.009){
          h+='<div class="bk-hikaye-kirilim"><span>Kayıtta '+para(bozulanKayitli(b))+'</span><span>Öncesi ve artış '+para(fark)+'</span></div>';
        }
        h+='</div>';
      });
      if(ekVar && d.bozulan.length>1){
        h+='<div class="bk-hikaye-satir bk-hikaye-ara"><span>Bozulan</span><span>'+para(donusumBozulanToplam(d))+' TL</span></div>';
      }
      h+='</div>';
      if(ekVar){
        h+='<div class="bk-hikaye-ekler">';
        d.eklenen.forEach(function(e, i){
          h+='<div class="bk-hikaye-satir bk-hikaye-ek"><span>'+(i===0?'<em>Eklenen</em>':'')+esc(e.aciklama)+'</span><span>'+para(e.tutar)+' TL</span></div>';
        });
        if(d.eklenen.length>1){
          h+='<div class="bk-hikaye-satir bk-hikaye-ara"><span>Eklenen</span><span>'+para(ekT)+' TL</span></div>';
        }
        h+='</div>';
      }
      h+='<div class="bk-hikaye-satir bk-hikaye-son"><span>'+esc(d.hedef)+'</span><span>'+para(donusumToplam(d))+' TL</span></div>';
      h+='</div>';
    });
    h+='</div></div>';
    return h;
  }

  function donusumGittiHtml(ad){
    var giden=donusumlerKaynak(ad);
    if(!giden.length) return "";
    var h='<div class="bk-gitti">';
    giden.forEach(function(d){
      var parca=null;
      (d.bozulan||[]).forEach(function(b){ if(kalemEsit(b.kalem,ad)) parca=b; });
      if(!parca) return;
      var fark=bozulanFark(parca);
      h+='<div class="bk-gitti-satir">';
      h+='<span class="bk-gitti-eti">Dönüştü</span>';
      h+='<span class="bk-gitti-metin">'+esc(tarihGunEtiket(d.tarih))+' · '+para(parca.tutar)+' TL → '+esc(d.hedef)+'</span>';
      if(fark>0.009){
        h+='<span class="bk-gitti-alt">Kayıtlarda '+para(bozulanKayitli(parca))+' TL vardı. '+para(fark)+' TL program öncesi yatırım ve değer artışı.</span>';
      }
      h+='</div>';
    });
    h+='</div>';
    return h;
  }

  function donemKutusuHtml(aylar,yillar,renk){
    if(!yillar.length) return "";
    var liste=_donemTur==="yil"?yillar:aylar;
    var enCok=0;
    liste.forEach(function(d){enCok=Math.max(enCok,d.toplam);});
    var gorunen=_donemTumu?liste:liste.slice(0,6);
    var h='<section class="bk-kutu"><div class="bk-kutu-bas"><h3>Dönem özeti</h3><div class="bk-sec" role="group" aria-label="Dönem">';
    [["ay","Aylık"],["yil","Yıllık"]].forEach(function(t){
      h+='<button type="button" data-is="donem" data-tur="'+t[0]+'" aria-pressed="'+(_donemTur===t[0])+'">'+t[1]+'</button>';
    });
    h+='</div></div>';
    gorunen.forEach(function(d){
      var ad=_donemTur==="yil"?d.key:ayEtiket(d.key);
      h+='<details class="bk-donem" data-donem="'+d.key+'"'+(_acikDonem[d.key]?" open":"")+'><summary>';
      h+='<span class="bk-donem-ad">'+esc(ad)+'</span>';
      h+='<span class="bk-donem-cubuk" aria-hidden="true"><i style="width:'+(enCok>0?Math.max(0,Math.round(d.toplam/enCok*100)):0)+'%"></i></span>';
      h+='<span class="bk-donem-tl'+(d.toplam<-0.009?" bk-eksi":"")+'">'+para(d.toplam)+'</span>';
      h+='<span class="bk-donem-oran" title="İşlemler’den birikime giden paranın gelire oranı">'+oranYaz(d)+'</span></summary><div class="bk-donem-ic">';
      Object.keys(d.kalemler).filter(function(k){return d.kalemler[k]!==0;})
        .sort(function(a,b){return d.kalemler[b]-d.kalemler[a];}).forEach(function(k){
          h+='<div class="bk-donem-satir"><i class="bk-nokta" style="background:'+(renk[k]||"var(--border-light)")+'"></i><span>'+esc(k)+'</span><b'+(d.kalemler[k]<0?' class="bk-eksi"':"")+'>'+isaretli(d.kalemler[k])+'</b></div>';
        });
      if(d.disi>0.009) h+='<div class="bk-donem-satir bk-donem-gelir"><span>Dönüşümde değer artışı ve eklenen, toplama katılmaz</span><b>'+para(d.disi)+'</b></div>';
      h+='<div class="bk-donem-satir bk-donem-gelir"><span>'+(d.gelir>0?"Bu dönemin geliri":"Bu dönemde gelir kaydı yok")+'</span>'+(d.gelir>0?"<b>"+para(d.gelir)+"</b>":"")+'</div>';
      h+='</div></details>';
    });
    if(liste.length>gorunen.length) h+='<button type="button" class="bk-daha" data-is="donem-tumu">Tümünü göster ('+liste.length+')</button>';
    return h+'</section>';
  }

  /* —— Büyüme grafiği —— */
  /** Ay sonlarındaki bakiye, eskiden yeniye; ilk kayıttan önceki ay sıfırla başlar. İleri tarihli kayıtlar ayrılır. */
  function buyume(listeler,sonAy){
    var m={},ilk=sonAy,ileri=0,tarihsiz=0;
    listeler.forEach(function(l){l.forEach(function(i){
      var ay=tarihtenAy(i.tarih);
      if(!ay) tarihsiz+=i.tutar;
      else if(ay>sonAy) ileri+=i.tutar;
      else{m[ay]=(m[ay]||0)+i.tutar;if(ay<ilk) ilk=ay;}
    });});
    var y=Number(ilk.slice(0,4)),a=Number(ilk.slice(5))-1,b=kurus(tarihsiz),n=[];
    if(!a){a=12;y--;}
    for(var ay="";ay<sonAy;){
      ay=y+"-"+String(a).padStart(2,"0");
      var f=kurus(m[ay]);
      b=kurus(b+f);
      n.push({ay:ay,bakiye:b,fark:f});
      if(++a>12){a=1;y++;}
    }
    return {noktalar:n,ileri:kurus(ileri)};
  }
  function kisaPara(n){
    var b=Math.abs(n),k=b>=1e6?[1e6," mn"]:b>=1e3?[1e3," bin"]:[1,""];
    return (n/k[0]).toLocaleString("tr-TR",{maximumFractionDigits:2})+k[1];
  }
  /** Sıfırı içeren yuvarlak eksen değerleri */
  function eksen(enAz,enCok){
    var ham=(enCok-enAz)/3||1,us=Math.pow(10,Math.floor(Math.log(ham)/Math.LN10+1e-9));
    var adim=us*[1,2,2.5,5,10].filter(function(k){return us*k>=ham-1e-9;})[0],l=[];
    for(var i=Math.floor(enAz/adim+1e-9);;i++){l.push(i*adim);if(i*adim>=enCok-1e-9) break;}
    return l;
  }
  function ayKisa(ym){return AY_ADLARI[Number(ym.slice(5))-1].slice(0,3)+" "+ym.slice(0,4);}
  function grafikKutusuHtml(kalemler,adlar){
    _grafik=null;
    adlar=adlar.filter(function(ad){return kalemler[ad].length;}).sort(function(a,b){return a.localeCompare(b,"tr");});
    if(!adlar.length) return "";
    if(!adlar.some(function(ad){return kalemAnahtar(ad)===_grafikKalem;})) _grafikKalem="";
    var secili=adlar.filter(function(ad){return kalemAnahtar(ad)===_grafikKalem;});
    var v=buyume((secili.length?secili:adlar).map(function(ad){return kalemler[ad];}),buAy()),hepsi=v.noktalar;
    /* 13 nokta: geçen yılın bu ayından bugüne */
    var uzun=hepsi.length>13,n=uzun&&!_grafikTumu?hepsi.slice(-13):hepsi,ilk=n[0],son=n[n.length-1],degisim=kurus(son.bakiye-ilk.bakiye);
    var enAz=0,enCok=0;
    n.forEach(function(p){enAz=Math.min(enAz,p.bakiye);enCok=Math.max(enCok,p.bakiye);});
    var cizgi=eksen(enAz,enCok),alt=cizgi[0],ust=cizgi[cizgi.length-1];
    function yer(d){return Math.round((ust-d)/(ust-alt)*1e4)/100;}
    _grafik=n.map(function(p,i){return {ay:p.ay,bakiye:p.bakiye,fark:p.fark,x:Math.round(i/(n.length-1)*1e4)/100,y:yer(p.bakiye)};});
    var yol=_grafik.map(function(p){return p.x+","+p.y;}).join(" L"),sonP=_grafik[_grafik.length-1];

    var h='<section class="bk-kutu"><div class="bk-kutu-bas"><h3>Büyüme</h3>';
    if(uzun){
      h+='<div class="bk-sec" role="group" aria-label="Grafik süresi">';
      [["","Son 1 yıl"],["1","Tümü"]].forEach(function(t){
        h+='<button type="button" data-is="grafik-sure" data-tumu="'+t[0]+'" aria-pressed="'+(_grafikTumu===!!t[0])+'">'+t[1]+'</button>';
      });
      h+='</div>';
    }
    h+='</div><div class="bk-graf">';
    if(adlar.length>1){
      h+='<select id="bk-graf-kalem" class="field-select" aria-label="Grafikteki birikim"><option value="">Bütün birikimler</option>';
      adlar.forEach(function(ad){var k=kalemAnahtar(ad);h+='<option value="'+esc(k)+'"'+(k===_grafikKalem?" selected":"")+'>'+esc(ad)+'</option>';});
      h+='</select>';
    }
    h+='<p class="bk-graf-ozet"><b>'+para(son.bakiye)+' TL</b> · '+(uzun&&!_grafikTumu?"son 1 yılda ":"baştan beri ")+(Math.abs(degisim)<0.01?"değişmedi":isaretli(degisim))+'</p>';
    h+='<div class="bk-graf-alan" id="bk-graf-alan" tabindex="0" role="img" aria-label="Aylık bakiye grafiği. '+esc(ayEtiket(ilk.ay))+' '+para(ilk.bakiye)+' TL, '+esc(ayEtiket(son.ay))+' '+para(son.bakiye)+' TL. Ok tuşlarıyla aylar gezilir.">';
    cizgi.forEach(function(d){h+='<i class="bk-graf-cizgi'+(d===0?" sifir":"")+'" style="top:'+yer(d)+'%"><span>'+kisaPara(d)+'</span></i>';});
    h+='<div class="bk-graf-ic"><svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true"><path class="dolgu" d="M0,'+yer(0)+' L'+yol+' L100,'+yer(0)+' Z"/><path class="hat" d="M'+yol+'"/></svg>';
    h+='<i class="bk-graf-dikey hidden" id="bk-graf-dikey"></i><i class="bk-graf-nokta" id="bk-graf-nokta" style="left:'+sonP.x+'%;top:'+sonP.y+'%"></i>';
    h+='<div class="bk-graf-ipucu hidden" id="bk-graf-ipucu" aria-live="polite"></div></div></div>';
    var orta=_grafik[Math.floor((n.length-1)/2)];
    h+='<div class="bk-graf-aylar"><span>'+ayKisa(ilk.ay)+'</span>'+(n.length>4?'<span class="orta" style="left:'+orta.x+'%">'+ayKisa(orta.ay)+'</span>':"")+'<span>'+ayKisa(son.ay)+'</span></div>';
    h+='<p class="bk-not">Kayıtlardaki bakiyedir; yazdığınız güncel değerler katılmaz.'+(Math.abs(v.ileri)>0.009?" İleri tarihli "+isaretli(v.ileri)+" TL de katılmadı.":"")+'</p>';
    h+='<details class="bk-graf-tablo"'+(_grafikTablo?" open":"")+'><summary>Tablo olarak göster</summary><table><thead><tr><th scope="col">Ay</th><th scope="col">Değişim</th><th scope="col">Ay sonu bakiyesi</th></tr></thead><tbody>';
    n.slice().reverse().forEach(function(p){
      h+='<tr><td>'+esc(ayEtiket(p.ay))+'</td><td'+(p.fark<0?' class="bk-eksi"':"")+'>'+(p.fark?isaretli(p.fark):"–")+'</td><td>'+para(p.bakiye)+'</td></tr>';
    });
    return h+'</tbody></table></details></div></section>';
  }
  function grafikGoster(i){
    var p=_grafik&&_grafik[i==null?_grafik.length-1:i],ip=$("bk-graf-ipucu");
    if(!p) return;
    $("bk-graf-nokta").style.left=$("bk-graf-dikey").style.left=p.x+"%";
    $("bk-graf-nokta").style.top=p.y+"%";
    $("bk-graf-dikey").classList.toggle("hidden",i==null);
    ip.classList.toggle("hidden",i==null);
    if(i==null) return;
    ip.innerHTML="<b>"+para(p.bakiye)+" TL</b><span>"+esc(ayEtiket(p.ay))+(p.fark?" · "+isaretli(p.fark):" · hareket yok")+"</span>";
    /* Kutu kenardan taşmasın; nokta yukarıdaysa altına iner */
    ip.style.left=p.x+"%";
    ip.style.transform="translateX(-"+p.x+"%)";
    ip.style.top=p.y<45?"auto":"0";
    ip.style.bottom=p.y<45?"0":"auto";
  }
  function baglaGrafik(){
    var a=$("bk-graf-alan"),s=$("bk-graf-kalem"),sira=null;
    if(s) s.addEventListener("change",function(){_grafikKalem=this.value;render();$("bk-graf-kalem").focus();});
    if(!a||!_grafik) return;
    function goster(i){sira=i;grafikGoster(i);}
    function oku(e){
      var r=a.querySelector(".bk-graf-ic").getBoundingClientRect(),son=_grafik.length-1;
      goster(Math.max(0,Math.min(son,Math.round((e.clientX-r.left)/r.width*son))));
    }
    a.addEventListener("pointermove",oku);
    a.addEventListener("pointerdown",oku);
    /* Dokunmada parmak kalkınca kutu açık kalsın; başka yere dokununca kapanır */
    a.addEventListener("pointerleave",function(e){if(e.pointerType==="mouse") goster(null);});
    a.addEventListener("blur",function(){goster(null);});
    a.addEventListener("keydown",function(e){
      var son=_grafik.length-1,y={ArrowLeft:sira==null?son:Math.max(0,sira-1),ArrowRight:sira==null?son:Math.min(son,sira+1),Home:0,End:son}[e.key];
      if(e.key==="Escape") goster(null);
      if(y==null) return;
      e.preventDefault();
      goster(y);
    });
  }

  /* —— Excel —— */
  function excelVeri(){
    var kalemler=tumKalemler(),ozet=[],kayitlar=[],top={net:0,guncel:0,kazanc:0,herAy:0},sonAy=buAy();
    Object.keys(kalemler).forEach(function(ad){
      var l=kalemler[ad],o=kalemOzet(ad,l),a=amacBul(ad),d=duzenliler(ad),bakiye=0;
      if(!l.length&&!a&&!d.length) return;
      var herAy=duzenliToplam(d);
      ozet.push({ad:ad,net:o.bakiye,guncel:o.guncel,degerTarih:o.deger?o.deger.tarih:null,kazanc:o.deger?o.kazanc:null,oran:o.deger&&o.yatirilan>0?o.kazanc/o.yatirilan:null,
        hedef:a?a.tutar:null,kalan:a?amacDurum(a,o.guncel).kalan:null,hedefTarih:a&&a.tarih||null,herAy:herAy||null,kayit:l.length});
      top.net=kurus(top.net+o.bakiye);top.guncel=kurus(top.guncel+o.guncel);top.kazanc=kurus(top.kazanc+o.kazanc);top.herAy=kurus(top.herAy+herAy);
      /* Eskiden yeniye; aynı günün kayıtları kendi sırasında kalır */
      l.slice().sort(tarihSirasi).forEach(function(i){
        var ay=tarihtenAy(i.tarih);
        if(ay&&ay>sonAy) sonAy=ay;
        bakiye=kurus(bakiye+i.tutar);
        kayitlar.push({tarih:i.tarih||"",ad:ad,aciklama:i.aciklama||(i.tutar<0?"Çekildi":"Yatırıldı"),tutar:kurus(i.tutar),bakiye:bakiye,
          kaynak:i.kaynak==="islem"?"İşlemler":i.kaynak==="manuel"?"Yalnız birikimde":i.yon==="deger"?"Değer artışı":"Dönüşüm"});
      });
    });
    ozet.sort(function(a,b){return b.guncel-a.guncel||a.ad.localeCompare(b.ad,"tr");});
    kayitlar.sort(tarihSirasi);
    var donem={};
    donemler(kalemler,tarihtenAy).forEach(function(d){donem[d.key]=d;});
    return {simdi:new Date(),ozet:ozet,toplam:top,kayitlar:kayitlar,
      aylar:buyume(Object.keys(kalemler).map(function(ad){return kalemler[ad];}),sonAy).noktalar.slice(1).map(function(n){
        var d=donem[n.ay]||{toplam:0,disi:0,gelir:ayGeliri(n.ay),yatan:0};
        return {ay:n.ay,biriken:d.toplam,disi:d.disi||null,gelir:d.gelir||null,oran:d.gelir>0&&d.yatan>0?d.yatan/d.gelir:null,bakiye:n.bakiye};
      })};
  }
  function tarihSirasi(a,b){return String(a.tarih||"").localeCompare(String(b.tarih||""));}
  /** Birikimi olmayan ayın geliri */
  function ayGeliri(ay){
    return kurus(_islemler.reduce(function(t,i){return i.tip==="gelir"&&tarihtenAy(i.tarih)===ay&&!islemBirikimKalem(i)?t+(parseFloat(i.tutar)||0):t;},0));
  }
  async function excelIndir(){
    try{
      HK_XLSX.download(await HK_XLSX.build(HK_ISLEM_EXCEL.birikim(excelVeri())),"HesapKitap_Birikimler_"+bugun()+".xlsx");
    }catch(e){
      console.error("[Birikim] excel",e);
      alert("Excel dosyası hazırlanamadı.");
    }
  }

  /** BES hatırlatması — birikim toplamına eklenmez. */
  function besKutusuHtml(){
    var toplam=0;
    _besKayitlar.forEach(function(k){toplam+=parseFloat(k.aylik)||0;});
    var h='<section class="bk-kutu"><div class="bk-kutu-bas"><h3>BES hatırlatması</h3>';
    h+='<button type="button" class="bk-link" data-is="bes" data-id="">+ Kişi</button></div>';
    _besKayitlar.forEach(function(k){
      h+='<button type="button" class="bk-bes" data-is="bes" data-id="'+esc(k.id)+'" title="Düzenle"><span>'+esc(k.ad)+'</span><b>'+para(k.aylik)+' TL/ay</b></button>';
    });
    if(_besKayitlar.length>1) h+='<div class="bk-bes bk-bes-top"><span>Aylık toplam</span><b>'+para(toplam)+' TL</b></div>';
    h+='<p class="bk-not">'+(_besKayitlar.length?"Birikim toplamına eklenmez.":"Kimin adına ayda ne kadar ödendiğini not edin. Birikim toplamına eklenmez.")+'</p>';
    return h+'</section>';
  }

  function kayitHtml(i){
    var etiket=i.kaynak==="manuel"?"Yalnız birikimde":i.kaynak==="donusum"?(i.yon==="deger"?"Değer artışı":"Dönüşüm"):"";
    var ic='<span class="bk-kayit-tarih">'+tarihFmt(i.tarih)+'</span><span class="bk-kayit-ad">'+esc(i.aciklama||(i.tutar<0?"Çekildi":"Yatırıldı"))+
      (etiket?' <i>'+etiket+'</i>':"")+'</span><b class="'+(i.tutar<-0.009?"bk-eksi":"bk-arti")+'">'+isaretli(i.tutar)+'</b>';
    var veri=i.kaynak==="donusum"?'data-is="donusum"':i.kaynak==="manuel"?'data-is="manuel" data-kalem="'+esc(i.mkalem)+'"':'data-is="islem"';
    return '<button type="button" class="bk-kayit" '+veri+' data-id="'+esc(i.kaynak==="donusum"?i.donusumId:i.id)+'" title="Düzenle">'+ic+'</button>';
  }

  function kalemHtml(ad,liste,o,artiToplam,renk){
    var ay=buAy(),buay=0,islemVar=false,key=kalemAnahtar(ad);
    liste.forEach(function(i){
      if(i.kaynak==="islem") islemVar=true;
      if(i.tarih&&i.tarih.indexOf(ay)===0) buay+=donemTutari(i);
    });
    buay=kurus(buay);
    var donusen=donusenTutar(ad),alt=[],duzenli=duzenliler(ad);
    if(o.guncel>0.009&&artiToplam>0) alt.push("Payı %"+Math.round(o.guncel/artiToplam*100));
    var amac=amacBul(ad),durum=amac&&amacDurum(amac,o.guncel);
    if(amac) alt.push(durum.kalan?"Hedef %"+durum.yuzde:"Hedefe ulaşıldı");
    if(o.deger) alt.push(kazancHtml(o.kazanc,o.yatirilan));
    if(donusen>0.009) alt.push(para(donusen)+" TL → "+esc(donusumHedefAdlari(ad).join(", ")));
    else if(Math.abs(buay)>0.009) alt.push("bu ay "+isaretli(buay));
    if(duzenli.length) alt.push("Her ay "+para(duzenliToplam(duzenli)));
    if(!alt.length) alt.push(liste.length?"Bu ay hareket yok":"Kayıt yok");
    var h='<details class="bk-kalem" data-kalem="'+esc(key)+'"'+(_acik[key]?" open":"")+'><summary>';
    h+='<i class="bk-nokta" style="background:'+(renk||"var(--border-light)")+'"></i>';
    h+='<span class="bk-kalem-ad"><b>'+esc(ad)+'</b><span>'+alt.join(" · ")+'</span>'+(amac?'<i class="bk-amac-cubuk" aria-hidden="true"><i style="width:'+durum.yuzde+'%"></i></i>':"")+'</span>';
    h+='<span class="bk-kalem-tl'+(o.guncel<-0.009?" bk-eksi":"")+'">'+para(o.guncel)+' TL</span></summary>';
    h+='<div class="bk-kalem-ic"><div class="bk-isler">';
    h+='<button type="button" data-is="koy" data-kalem="'+esc(ad)+'">+ Para koy</button>';
    h+='<button type="button" data-is="cek" data-kalem="'+esc(ad)+'">− Para çek</button>';
    h+='<button type="button" data-is="deger" data-kalem="'+esc(ad)+'">Güncel değer</button>';
    h+='<button type="button" data-is="amac" data-kalem="'+esc(ad)+'">Hedef</button>';
    if(islemVar) h+='<button type="button" class="bk-link" data-is="islemlerde" data-kalem="'+esc(ad)+'">İşlemlerde göster ›</button>';
    h+='</div>';
    if(o.deger) h+='<p class="bk-deger-not">Net yatırılan <b>'+para(o.bakiye)+' TL</b> · Değer '+tarihFmt(o.deger.tarih)+' tarihinde yazıldı</p>';
    if(amac) h+='<p class="bk-deger-not">Hedef <b>'+para(amac.tutar)+' TL</b>'+(amac.tarih?" · "+tarihFmt(amac.tarih):"")+"<br>"+amacMetni(amac,o.guncel)+'</p>';
    h+=duzenliHtml(duzenli);
    if(amac) h+=amacDuzenliHtml(ad,durum,duzenli);
    h+=donusumHikayeHtml(ad)+donusumGittiHtml(ad);
    if(liste.length){
      var gorunen=_tumKayit[key]?liste:liste.slice(0,8);
      h+='<div class="bk-kayitlar">'+gorunen.map(kayitHtml).join("")+'</div>';
      if(liste.length>gorunen.length) h+='<button type="button" class="bk-daha" data-is="kayit-tumu" data-kalem="'+esc(key)+'">Tümünü göster ('+liste.length+')</button>';
    }
    return h+'</div></details>';
  }

  function render(){
    var c=$("birikim-container");if(!c)return;
    var kalemler=tumKalemler(),ozetler={},bakiyeler={},toplam=0,net=0,artiToplam=0,degerli=0,kazanc=0,yatirilan=0;
    var adlar=Object.keys(kalemler);
    adlar.forEach(function(ad){
      var o=ozetler[ad]=kalemOzet(ad,kalemler[ad]),b=bakiyeler[ad]=o.guncel;
      toplam=kurus(toplam+b);
      net=kurus(net+o.bakiye);
      if(o.deger){degerli++;kazanc=kurus(kazanc+o.kazanc);yatirilan+=o.yatirilan;}
      if(b>0.009) artiToplam+=b;
    });
    var dolu=adlar.filter(function(ad){return Math.abs(bakiyeler[ad])>0.009||amacBul(ad)||duzenliler(ad).length;})
      .sort(function(a,b){return bakiyeler[b]-bakiyeler[a]||a.localeCompare(b,"tr");});
    var bos=adlar.filter(function(ad){return dolu.indexOf(ad)<0;}).sort(function(a,b){
      return kalemler[b].length-kalemler[a].length||a.localeCompare(b,"tr");
    });
    var renk={};
    dolu.forEach(function(ad,i){if(bakiyeler[ad]>0) renk[ad]=KALEM_RENK[i%KALEM_RENK.length];});
    var aylar=donemler(kalemler,tarihtenAy),yillar=donemler(kalemler,tarihtenYil);
    var buAyV=aylar.filter(function(d){return d.key===buAy();})[0];
    var buYilV=yillar.filter(function(d){return d.key===buAy().slice(0,4);})[0];
    var ilk=ilkBirikimTarihi(kalemler);

    var h='<div class="bk-wrap">'+(_yazHata?'<p class="tk-hata" role="alert">Son değişiklik buluta kaydedilemedi, yalnız bu cihazda duruyor. Öteki cihazlarda görünmez. Sayfayı yenileyip denetleyin.</p>':"")+'<section class="bk-kutu bk-ozet"><div class="bk-ozet-ust"><div>';
    h+='<div class="bk-ozet-l">'+(degerli?"Birikimin güncel değeri":"Toplam birikim")+'</div><div class="bk-ozet-t'+(toplam<-0.009?" bk-eksi":"")+'">'+para(toplam)+' TL</div>';
    if(degerli) h+='<div class="bk-ozet-l bk-ozet-kazanc">Net yatırılan '+para(net)+' TL · '+kazancHtml(kazanc,yatirilan)+'</div>';
    if(ilk) h+='<div class="bk-ozet-l">İlk kayıt '+esc(tarihGunEtiket(ilk))+'</div>';
    h+='</div><div class="bk-ozet-btn"><button type="button" class="btn-primary" data-is="koy" data-kalem="">+ Ekle</button>';
    if(artiToplam>0) h+='<button type="button" class="btn-secondary" id="bk-donustur-ac">Dönüştür</button>';
    if(adlar.some(function(ad){return kalemler[ad].length;})) h+='<button type="button" class="btn-secondary" data-is="excel" title="Birikimleri Excel dosyası olarak indir">↓ Excel</button>';
    h+='</div></div>';
    if(artiToplam>0){
      h+='<div class="bk-dagilim" aria-hidden="true">'+dolu.filter(function(ad){return renk[ad];}).map(function(ad){
        return '<i title="'+esc(ad)+'" style="flex-grow:'+(bakiyeler[ad]/artiToplam*100)+';background:'+renk[ad]+'"></i>';
      }).join("")+'</div>';
    }
    function hucre(l,v,eksi){return '<div><span>'+l+'</span><b'+(eksi?' class="bk-eksi"':"")+'>'+v+'</b></div>';}
    h+='<div class="bk-uclu">'+hucre("Bu ay",isaretli(buAyV?buAyV.toplam:0),buAyV&&buAyV.toplam<0)+
      hucre("Bu yıl",isaretli(buYilV?buYilV.toplam:0),buYilV&&buYilV.toplam<0)+
      hucre("Yıllık gelire oranı",oranYaz(buYilV)||"–")+'</div></section>';

    h+='<div class="bk-govde"><section class="bk-kutu bk-kalemler"><div class="bk-kutu-bas"><h3>Birikimlerim</h3></div>';
    if(!dolu.length) h+='<p class="bk-not">Henüz birikim yok. “+ Ekle” ile başlayın veya İşlemler’de BİRİKİM grubundan bir kategoriyle gider girin; ikisi de burada görünür.</p>';
    dolu.forEach(function(ad){h+=kalemHtml(ad,kalemler[ad],ozetler[ad],artiToplam,renk[ad]);});
    if(bos.length){
      h+='<details class="bk-boslar"'+(_boslarAcik?" open":"")+'><summary>Bakiyesi olmayanlar ('+bos.length+')</summary>';
      bos.forEach(function(ad){h+=kalemHtml(ad,kalemler[ad],ozetler[ad],artiToplam,"");});
      h+='</details>';
    }
    h+='</section><div class="bk-yan">'+grafikKutusuHtml(kalemler,adlar.slice())+donemKutusuHtml(aylar,yillar,renk)+besKutusuHtml()+'</div></div></div>';
    h+=modallarHtml(adlar);

    var eski=c.querySelector(".bk-wrap"),ust=eski?eski.scrollTop:0;
    c.innerHTML=h;
    c.querySelector(".bk-wrap").scrollTop=ust;
    bagla();
    if(_odak){
      var hedef=[].filter.call(c.querySelectorAll(".bk-kalem"),function(d){return d.dataset.kalem===_odak;})[0];
      _odak=null;
      if(hedef){
        var kap=hedef.closest(".bk-boslar");
        if(kap) kap.open=true;
        hedef.scrollIntoView({block:"start"});
      }
    }
  }

  function modallarHtml(adlar){
    /* Para koy / çek */
    var h='<div class="bk-modal-overlay hidden" id="bk-modal"><div class="modal-box modal-sm" role="dialog" aria-labelledby="bk-modal-baslik">';
    h+='<div class="modal-header"><h2 class="modal-title" id="bk-modal-baslik"></h2>';
    h+='<button type="button" class="modal-close" id="bk-modal-kapat" aria-label="Kapat">&#10005;</button></div><div class="modal-body">';
    h+='<div class="tip-toggle"><button type="button" class="tip-btn" data-tip="gelir" id="bk-yon-koy">Para koy</button>';
    h+='<button type="button" class="tip-btn" data-tip="gider" id="bk-yon-cek">Para çek</button></div>';
    h+='<div class="field-group"><label class="field-label" for="bk-inp-kalem">Birikim</label><select id="bk-inp-kalem" class="field-select">';
    adlar.slice().sort(function(a,b){return a.localeCompare(b,"tr");}).forEach(function(ad){h+='<option value="'+esc(ad)+'">'+esc(ad)+'</option>';});
    h+='<option value="__YENI__">+ Yeni birikim…</option></select>';
    h+='<input type="text" id="bk-inp-yeni" class="field-input hidden" placeholder="Birikimin adı, örn: Dolar" aria-label="Yeni birikimin adı" maxlength="50" autocomplete="off"/></div>';
    h+='<div class="tk-cift"><div class="field-group"><label class="field-label" for="bk-inp-tutar">Tutar (TL)</label>';
    h+='<input type="text" id="bk-inp-tutar" class="field-input" placeholder="0,00" inputmode="decimal" autocomplete="off"/></div>';
    h+='<div class="field-group"><label class="field-label" for="bk-inp-tarih">Tarih</label><input type="date" id="bk-inp-tarih" class="field-input"/></div></div>';
    h+='<div class="field-group"><label class="field-label" for="bk-inp-aciklama">Açıklama</label>';
    h+='<input type="text" id="bk-inp-aciklama" class="field-input" placeholder="İsteğe bağlı" maxlength="100" autocomplete="off"/></div>';
    h+='<label class="bk-isle"><input type="checkbox" id="bk-inp-isle"/><span><b>İşlemler’e de yaz</b><i id="bk-isle-not"></i></span></label>';
    h+='<label class="bk-isle" id="bk-tekrar-kutu"><input type="checkbox" id="bk-inp-tekrar"/><span><b>Her ay tekrarla</b><i id="bk-tekrar-not"></i></span></label>';
    h+='<p class="tk-hata" id="bk-hata" role="alert"></p></div><div class="modal-footer">';
    h+='<button type="button" class="btn-danger hidden" id="bk-sil">Sil</button><button type="button" class="btn-secondary" id="bk-iptal">İptal</button>';
    h+='<button type="button" class="btn-primary" id="bk-kaydet">Ekle</button></div></div></div>';

    /* Güncel değer */
    h+='<div class="bk-modal-overlay hidden" id="bk-deger-modal"><div class="modal-box modal-sm" role="dialog" aria-labelledby="bk-deger-baslik">';
    h+='<div class="modal-header"><h2 class="modal-title" id="bk-deger-baslik"></h2>';
    h+='<button type="button" class="modal-close" id="bk-deger-kapat" aria-label="Kapat">&#10005;</button></div><div class="modal-body">';
    h+='<div class="field-group"><label class="field-label" for="bk-deger-inp">Bugünkü değeri (TL)</label>';
    h+='<input type="text" id="bk-deger-inp" class="field-input" placeholder="0,00" inputmode="decimal" autocomplete="off"/></div>';
    h+='<p class="bk-deger-not" id="bk-deger-sonuc" aria-live="polite"></p>';
    h+='<p class="bk-deger-not">Bozdursanız bugün elinize geçecek tutarı yazın. Sonradan koyup çektikleriniz bu değere kendiliğinden eklenir.</p>';
    h+='<p class="tk-hata" id="bk-deger-hata" role="alert"></p></div><div class="modal-footer">';
    h+='<button type="button" class="btn-danger hidden" id="bk-deger-sil">Kaldır</button><button type="button" class="btn-secondary" id="bk-deger-iptal">İptal</button>';
    h+='<button type="button" class="btn-primary" id="bk-deger-kaydet">Kaydet</button></div></div></div>';

    /* Hedef */
    h+='<div class="bk-modal-overlay hidden" id="bk-amac-modal"><div class="modal-box modal-sm" role="dialog" aria-labelledby="bk-amac-baslik">';
    h+='<div class="modal-header"><h2 class="modal-title" id="bk-amac-baslik"></h2>';
    h+='<button type="button" class="modal-close" id="bk-amac-kapat" aria-label="Kapat">&#10005;</button></div><div class="modal-body">';
    h+='<div class="field-group"><label class="field-label" for="bk-amac-tutar">Hedef tutar (TL)</label>';
    h+='<input type="text" id="bk-amac-tutar" class="field-input" placeholder="0,00" inputmode="decimal" autocomplete="off"/></div>';
    h+='<div class="field-group"><label class="field-label" for="bk-amac-tarih">Ne zamana kadar (isteğe bağlı)</label>';
    h+='<input type="date" id="bk-amac-tarih" class="field-input"/></div>';
    h+='<p class="bk-deger-not" id="bk-amac-sonuc" aria-live="polite"></p>';
    h+='<p class="tk-hata" id="bk-amac-hata" role="alert"></p></div><div class="modal-footer">';
    h+='<button type="button" class="btn-danger hidden" id="bk-amac-sil">Kaldır</button><button type="button" class="btn-secondary" id="bk-amac-iptal">İptal</button>';
    h+='<button type="button" class="btn-primary" id="bk-amac-kaydet">Kaydet</button></div></div></div>';

    /* Birikimi başka birikime dönüştürme */
    h+='<div class="bk-modal-overlay hidden" id="bk-donusum-modal">';
    h+='<div class="modal-box bk-donusum-kutu">';
    h+='<div class="modal-header"><h2 class="modal-title" id="bk-dn-baslik">Birikimi d\u00f6n\u00fc\u015ft\u00fcr</h2>';
    h+='<button class="modal-close" id="bk-dn-kapat" type="button">&#10005;</button></div>';
    h+='<div class="modal-body">';
    h+='<p class="bk-dn-giris" id="bk-dn-giris">Birikimleri bozup yeni bir birikime aktar\u0131n.</p>';
    h+='<div class="field-group"><label class="field-label" for="bk-dn-tarih">Tarih</label>';
    h+='<input type="date" id="bk-dn-tarih" class="field-input" value="'+bugun()+'"/></div>';
    h+='<div class="field-group"><label class="field-label" for="bk-dn-hedef">Neye d\u00f6n\u00fc\u015fs\u00fcn</label>';
    h+='<input type="text" id="bk-dn-hedef" class="field-input" placeholder="\u00d6rn. Ev" maxlength="60" autocomplete="off"/></div>';
    h+='<div class="field-group"><label class="field-label" for="bk-dn-not">Not</label>';
    h+='<input type="text" id="bk-dn-not" class="field-input" placeholder="\u0130ste\u011fe ba\u011fl\u0131, \u00f6rn. kad\u0131k\u00f6y daire" maxlength="120"/></div>';
    h+='<div class="bk-dn-blok">';
    h+='<div class="bk-dn-blok-ust">';
    h+='<div class="bk-dn-blok-baslik">Bozulan birikimler</div>';
    h+='<button type="button" class="bk-dn-tumunu" id="bk-dn-tumunu">T\u00fcm birikimi boz</button>';
    h+='</div>';
    h+='<p class="bk-dn-yardim">Gerçekte elinize geçen tutarı yazın. Kayıttaki bakiyeden fazlası değer artışı sayılır.</p>';
    h+='<div id="bk-dn-kaynaklar"></div>';
    h+='</div>';
    h+='<div class="bk-dn-blok">';
    h+='<div class="bk-dn-blok-ust">';
    h+='<div class="bk-dn-blok-baslik">Eklenen</div>';
    h+='<button type="button" class="bk-dn-satir-ekle" id="bk-dn-ekle-satir">+ sat\u0131r</button>';
    h+='</div>';
    h+='<p class="bk-dn-yardim">Birikim d\u0131\u015f\u0131ndan eklenen para. \u00d6rne\u011fin kredi, elden veya maa\u015f.</p>';
    h+='<div id="bk-dn-eklenen"></div>';
    h+='</div>';
    h+='<div class="bk-dn-ozet" id="bk-dn-ozet"></div>';
    h+='<p class="bk-dn-hata hidden" id="bk-dn-hata"></p>';
    h+='</div>';
    h+='<div class="modal-footer">';
    h+='<button class="btn-secondary" id="bk-dn-iptal" type="button">\u0130ptal</button>';
    h+='<button class="btn-primary" id="bk-dn-kaydet" type="button">D\u00f6n\u00fc\u015ft\u00fcr</button>';
    h+='</div></div></div>';

    /* BES hatırlatma modalı */
    h+='<div class="bk-modal-overlay hidden" id="bk-bes-modal">';
    h+='<div class="modal-box modal-sm">';
    h+='<div class="modal-header"><h2 class="modal-title" id="bk-bes-baslik">BES \u00f6demesi</h2>';
    h+='<button class="modal-close" id="bk-bes-kapat">&#10005;</button></div>';
    h+='<div class="modal-body">';
    h+='<div class="field-group"><label class="field-label" for="bk-bes-ad">Kimin ad\u0131na</label>';
    h+='<input type="text" id="bk-bes-ad" class="field-input" placeholder="\u0130sim" maxlength="40" autocomplete="name"/></div>';
    h+='<div class="field-group"><label class="field-label" for="bk-bes-aylik">Ayl\u0131k \u00f6deme (TL)</label>';
    h+='<input type="text" id="bk-bes-aylik" class="field-input" placeholder="0,00" inputmode="decimal" autocomplete="off"/></div>';
    h+='<p class="tk-hata" id="bk-bes-hata" role="alert"></p>';
    h+='<p class="bk-bes-not">Bu kay\u0131t yaln\u0131zca hat\u0131rlatma i\u00e7indir; birikim toplam\u0131na eklenmez.</p>';
    h+='</div>';
    h+='<div class="modal-footer">';
    h+='<button class="btn-danger hidden" id="bk-bes-sil">Sil</button>';
    h+='<button class="btn-secondary" id="bk-bes-iptal">\u0130ptal</button>';
    h+='<button class="btn-primary" id="bk-bes-kaydet">Kaydet</button>';
    h+='</div></div></div>';
    return h;
  }

  function islemlerModulu(){return typeof IslemlerModule!=="undefined"?IslemlerModule:null;}

  /** Birikim adının İşlemler'deki kategorisi; yoksa ve "ekle" verilmişse BİRİKİM grubuna eklenir. */
  async function kategoriAdiGetir(ad,ekle){
    var grup="BIRIKIM";
    for(var i=0;i<_kategoriler.length;i++){
      var k=_kategoriler[i];
      if(!birikimGrupMu(k.grup)) continue;
      if(kalemEsit(k.ad,ad)) return HKKategori.canonicalEtiket(k.grup,k.ad);
      grup=k.grup;
    }
    if(ekle) await KategorilerDB.add({tip:"gider",grup:grup,ad:ad,varsayilan:false});
    return HKKategori.canonicalEtiket(grup,ad);
  }

  function tikla(e){
    var b=e.target.closest("[data-is]");
    if(!b) return;
    var is=b.dataset.is,kalem=b.dataset.kalem;
    if(is==="koy"||is==="cek") kayitModalAc({yon:is,kalem:kalem});
    else if(is==="deger") degerModalAc(kalem);
    else if(is==="amac") amacModalAc(kalem);
    else if(is==="donusum") donusumModalAc("",b.dataset.id);
    else if(is==="duzenli") TekrarModule.duzenle(b.dataset.id);
    else if(is==="bekleyen"){if(islemlerModulu()) IslemlerModule.bekleyenGoster();}
    else if(is==="amac-duzenli"){
      /* Gereken tutar gelecek aydan başlayarak bulunur; hedef bu aydaysa bugün */
      var a=amacBul(kalem),d=amacDurum(a,kalemOzet(kalem,tumKalemler()[kalem]).guncel),bg=bugun();
      kayitModalAc({yon:"koy",kalem:kalem,tekrar:true,tutar:d.aylik,
        tarih:a.tarih.slice(0,7)===bg.slice(0,7)?bg:TekrarModule.gunTarihi(TekrarModule.ayEkle(bg.slice(0,7),1),Math.min(Number(bg.slice(8)),Number(a.tarih.slice(8))))});
    }
    else if(is==="manuel"){
      var m=(_manuelIslemler[kalem]||[]).find(function(x){return String(x.id)===b.dataset.id;});
      if(m) kayitModalAc({yon:m.tutar<0?"cek":"koy",kalem:kalem,kayit:m});
    }
    else if(is==="islem"){if(islemlerModulu()) IslemlerModule.duzenle(Number(b.dataset.id));}
    else if(is==="islemlerde"){
      kategoriAdiGetir(kalem).then(function(kat){if(islemlerModulu()) IslemlerModule.katGoster(kat);});
    }
    else if(is==="bes") besModalAc(_besKayitlar.find(function(k){return k.id===b.dataset.id;})||null);
    else if(is==="donem"){_donemTur=b.dataset.tur;_donemTumu=false;render();}
    else if(is==="excel") excelIndir();
    else if(is==="grafik-sure"){_grafikTumu=!!b.dataset.tumu;render();}
    else if(is==="donem-tumu"){_donemTumu=true;render();}
    else if(is==="kayit-tumu"){_tumKayit[kalem]=true;render();}
  }

  function yonSec(yon){
    _yon=yon;
    $("bk-yon-koy").classList.toggle("active",yon==="koy");
    $("bk-yon-cek").classList.toggle("active",yon==="cek");
    isleNotu();
  }
  function isleNotu(){
    var koy=_yon==="koy";
    $("bk-isle-not").textContent=$("bk-inp-isle").checked
      ?(koy?"Gider olarak eklenir, bakiyenizden düşer.":"Gelir olarak eklenir, bakiyenize döner.")
      :(koy?"Yalnızca birikimde görünür. Eskiden yatırılan para için. Değer artışını “Güncel değer” ile yazın.":"Yalnızca birikimden düşer. Düzeltme için.");
    tekrarNotu();
  }
  /** Düzenli birikim İşlemler'e gider olarak yazılır; çekmede, düzenlemede ve yalnız birikimde duran kayıtta sunulmaz. */
  function tekrarSunulur(){return _yon==="koy"&&!_duzenlenen&&$("bk-inp-isle").checked&&tekrarVar();}
  function tekrarNotu(){
    $("bk-tekrar-kutu").classList.toggle("hidden",!tekrarSunulur());
    var t=$("bk-inp-tarih").value,ad=$("bk-inp-kalem").value;
    if(!$("bk-inp-tekrar").checked||!t||!tekrarVar()){$("bk-tekrar-not").textContent="Günü gelince İşlemler’de sorulur.";return;}
    var gun=Number(t.slice(8)),ilk=TekrarModule.gunTarihi(duzenliBaslangic(t,bugun()),gun),var_=duzenliToplam(duzenliler(ad));
    $("bk-tekrar-not").textContent=(t>bugun()?"Şimdi kayıt eklenmez. ":"Bu kayıt şimdi eklenir. ")+
      tarihFmt(ilk)+" tarihinden başlayarak her ayın "+gun+". günü İşlemler’de sorulur; siz “Ekle” demeden yazılmaz."+
      (var_>0?" Bu birikimde zaten her ay "+para(var_)+" TL var, bu ayrıca eklenir.":"");
  }
  function kalemSecildi(){
    $("bk-inp-yeni").classList.toggle("hidden",$("bk-inp-kalem").value!=="__YENI__");
    tekrarNotu();
  }
  /** kayit verilirse yalnız birikimde duran kayıt düzenlenir. */
  function kayitModalAc(o){
    var k=o.kayit||null,sec=$("bk-inp-kalem");
    _duzenlenen=k?{kalem:o.kalem,id:k.id}:null;
    $("bk-modal-baslik").textContent=k?"Kaydı düzenle":o.kalem||"Birikime ekle";
    $("bk-kaydet").textContent=k?"Kaydet":"Ekle";
    $("bk-sil").classList.toggle("hidden",!k);
    var secili=[].filter.call(sec.options,function(x){return kalemEsit(x.value,o.kalem);})[0];
    sec.value=secili?secili.value:sec.options[0].value;
    kalemSecildi();
    $("bk-inp-yeni").value="";
    $("bk-inp-tutar").value=k?tutarYaz(Math.abs(k.tutar)):o.tutar?tutarYaz(o.tutar):"";
    $("bk-inp-tarih").value=k?k.tarih:o.tarih||bugun();
    $("bk-inp-aciklama").value=k?k.aciklama||"":"";
    $("bk-inp-isle").checked=!k;
    $("bk-inp-tekrar").checked=!!o.tekrar;
    $("bk-hata").textContent="";
    yonSec(o.yon);
    /* Açan dokunuş formun üstüne düşmesin */
    _modalKoruma=Date.now()+450;
    var modal=$("bk-modal");
    modal.classList.remove("hidden");
    modal.style.pointerEvents="none";
    setTimeout(function(){
      modal.style.pointerEvents="";
      if(!modal.classList.contains("hidden")&&!k) $(o.kalem?"bk-inp-tutar":"bk-inp-kalem").focus();
    },350);
  }
  function kayitModalKapat(){
    $("bk-modal").classList.add("hidden");
    _duzenlenen=null;
  }

  function degerOzeti(){return kalemOzet(_degerKalem,tumKalemler()[_degerKalem]);}
  function degerModalAc(ad){
    _degerKalem=ad;
    var o=degerOzeti();
    $("bk-deger-baslik").textContent=ad+" güncel değeri";
    $("bk-deger-inp").value=o.deger?tutarYaz(o.guncel):"";
    $("bk-deger-hata").textContent="";
    $("bk-deger-sil").classList.toggle("hidden",!o.deger);
    degerSonucYaz();
    _modalKoruma=Date.now()+450;
    var modal=$("bk-deger-modal");
    modal.classList.remove("hidden");
    modal.style.pointerEvents="none";
    setTimeout(function(){
      modal.style.pointerEvents="";
      if(!modal.classList.contains("hidden")) $("bk-deger-inp").select();
    },350);
  }
  function degerModalKapat(){$("bk-deger-modal").classList.add("hidden");}
  /** Kutudaki değer; boş ya da anlaşılmazsa null. Sıfır geçerlidir. */
  function degerOku(){
    var v=$("bk-deger-inp").value.trim(),n=tutarMetinOku(v);
    return n>0?n:/^0+([.,]0*)?$/.test(v)?0:null;
  }
  function degerSonucYaz(){
    var o=degerOzeti(),n=degerOku();
    $("bk-deger-sonuc").innerHTML="Net yatırılan <b>"+para(o.bakiye)+" TL</b>"+(n===null?"":" · "+kazancHtml(kurus(n-o.bakiye),o.yatirilan));
  }
  async function degerYaz(yeni){
    var ad=_degerKalem,eski=degerBul(ad);
    degerModalKapat();
    degerSil(ad);
    if(yeni) _degerler.push(yeni);
    _acik[kalemAnahtar(ad)]=true;
    hkGeriAlGoster(yeni?"Güncel değer yazıldı":"Güncel değer kaldırıldı",async function(){
      degerSil(ad);
      if(eski) _degerler.push(eski);
      await fbDegerKaydet();
      render();
    });
    await fbDegerKaydet();
    render();
  }
  function degerKaydet(){
    var n=degerOku();
    if(n===null){
      $("bk-deger-hata").textContent=$("bk-deger-inp").value.trim()?TUTAR_ANLASILMADI:"Değeri yazın.";
      $("bk-deger-inp").focus();
      return;
    }
    var o=degerOzeti();
    return degerYaz({id:"dg"+Date.now()+"_"+Math.random().toString(36).slice(2,6),kalem:_degerKalem,deger:n,tarih:bugun(),zaman:Date.now(),bakiye:o.bakiye,fark:donusenFark(_degerKalem)});
  }

  function amacModalAc(ad){
    _amacKalem=ad;
    var a=amacBul(ad);
    $("bk-amac-baslik").textContent=ad+" hedefi";
    $("bk-amac-tutar").value=a?tutarYaz(a.tutar):"";
    $("bk-amac-tarih").value=a?a.tarih:"";
    $("bk-amac-hata").textContent="";
    $("bk-amac-sil").classList.toggle("hidden",!a);
    amacSonucYaz();
    _modalKoruma=Date.now()+450;
    var modal=$("bk-amac-modal");
    modal.classList.remove("hidden");
    modal.style.pointerEvents="none";
    setTimeout(function(){
      modal.style.pointerEvents="";
      if(!modal.classList.contains("hidden")) $("bk-amac-tutar").select();
    },350);
  }
  function amacModalKapat(){$("bk-amac-modal").classList.add("hidden");}
  function amacSonucYaz(){
    var guncel=kalemOzet(_amacKalem,tumKalemler()[_amacKalem]).guncel,tutar=tutarMetinOku($("bk-amac-tutar").value);
    $("bk-amac-sonuc").innerHTML="Şu an <b>"+para(guncel)+" TL</b>"+(tutar>0?"<br>"+amacMetni({tutar:tutar,tarih:$("bk-amac-tarih").value},guncel):"");
  }
  async function amacYaz(yeni){
    var ad=_amacKalem,eski=amacBul(ad);
    amacModalKapat();
    amacSil(ad);
    if(yeni) _amaclar.push(yeni);
    _acik[kalemAnahtar(ad)]=true;
    hkGeriAlGoster(yeni?"Hedef kaydedildi":"Hedef kaldırıldı",async function(){
      amacSil(ad);
      if(eski) _amaclar.push(eski);
      await fbAmacKaydet();
      render();
    });
    await fbAmacKaydet();
    render();
  }
  function amacKaydet(){
    var v=$("bk-amac-tutar").value,tutar=tutarMetinOku(v),tarih=$("bk-amac-tarih").value,eski=amacBul(_amacKalem);
    function hata(m,id){$("bk-amac-hata").textContent=m;$(id).focus();}
    if(!(tutar>0)) return hata(tutarBozuk(v)?TUTAR_ANLASILMADI:"Hedef tutarı yazın.","bk-amac-tutar");
    if(tarih&&tarih<bugun()&&!(eski&&eski.tarih===tarih)) return hata("Bugünden sonra bir tarih seçin.","bk-amac-tarih");
    return amacYaz({id:"am"+Date.now()+"_"+Math.random().toString(36).slice(2,6),kalem:_amacKalem,tutar:tutar,tarih:tarih,zaman:Date.now()});
  }

  function manuelCikar(kalem,id){
    var l=(_manuelIslemler[kalem]||[]).filter(function(x){return x&&x.id!==id;});
    if(l.length) _manuelIslemler[kalem]=l;
    else delete _manuelIslemler[kalem];
  }
  function manuelKoy(kalem,kayit){
    if(!_manuelIslemler[kalem]) _manuelIslemler[kalem]=[];
    hkGeriKoy(_manuelIslemler[kalem],kayit,-1);
  }

  async function kayitKaydet(){
    if(_kaydediyor) return;
    function hata(m,id){$("bk-hata").textContent=m;$(id).focus();}
    var yeniMi=$("bk-inp-kalem").value==="__YENI__";
    var ad=kalemKanun($(yeniMi?"bk-inp-yeni":"bk-inp-kalem").value,Object.keys(tumKalemler()));
    var tutar=tutarMetinOku($("bk-inp-tutar").value),tarih=$("bk-inp-tarih").value;
    var aciklama=$("bk-inp-aciklama").value.trim(),isle=$("bk-inp-isle").checked,yon=_yon;
    if(!ad) return hata("Birikimin adını yazın.","bk-inp-yeni");
    if(!(tutar>0)) return hata(tutarBozuk($("bk-inp-tutar").value)?TUTAR_ANLASILMADI:"Tutar yazın.","bk-inp-tutar");
    if(!tarih) return hata("Tarih seçin.","bk-inp-tarih");
    var tekrar=tekrarSunulur()&&$("bk-inp-tekrar").checked,ileri=tekrar&&tarih>bugun(),tekrarId=null;
    var eski=_duzenlenen,no=null;
    var eskiKayit=eski&&(_manuelIslemler[eski.kalem]||[]).find(function(x){return x.id===eski.id;});
    var yeni={id:"m"+Date.now()+"_"+Math.random().toString(36).slice(2,6),tarih:tarih,tutar:yon==="cek"?-tutar:tutar,aciklama:aciklama};
    if(yon==="cek"){
      var kalemler=tumKalemler(),mevcut=kalemOzet(ad,kalemler[ad]).guncel;
      if(eskiKayit&&kalemEsit(eski.kalem,ad)) mevcut=kurus(mevcut-eskiKayit.tutar);
      if(tutar>mevcut+0.009&&!confirm("“"+ad+"” birikiminde "+para(mevcut)+" TL var, "+para(tutar)+" TL çekiyorsunuz. Yine de kaydedilsin mi?")) return;
    }
    _kaydediyor=true;
    try{
      if(isle){
        var kat=await kategoriAdiGetir(ad,true);
        if(tekrar){
          tekrarId=await TekrarModule.ekle({kategori:kat,tutar:tutar,aciklama:aciklama,gun:Number(tarih.slice(8)),baslangic:duzenliBaslangic(tarih,bugun())});
          if(!tekrarId) throw new Error("tekrar acilamadi");
        }
        if(!ileri) no=await IslemlerDB.add({tip:yon==="cek"?"gelir":"gider",kategori:kat,tutar:tutar,aciklama:aciklama,tarih:tarih});
      }
      if(eskiKayit) manuelCikar(eski.kalem,eski.id);
      if(!isle) manuelKoy(ad,yeni);
      if(eskiKayit||!isle) await fbKaydet();
    }catch(e){
      console.error("[Birikim] kayit",e);
      if(tekrarId) await TekrarModule.kaldir(tekrarId);
      $("bk-hata").textContent="Kaydedilemedi. Yeniden deneyin.";
      return;
    }finally{_kaydediyor=false;}
    _acik[kalemAnahtar(ad)]=true;
    kayitModalKapat();
    await tazele(isle);
    hkGeriAlGoster(ileri?"Düzenli birikim kuruldu":tekrar?"Birikime eklendi, her ay sorulacak":eskiKayit?"Kayıt değiştirildi":!isle?"Birikime kaydedildi":yon==="cek"?"Birikimden çekildi, İşlemler’e yazıldı":"Birikime ve İşlemler’e eklendi",async function(){
      if(tekrarId) await TekrarModule.kaldir(tekrarId);
      if(no!==null) await IslemlerDB.delete(no);
      else if(!isle) manuelCikar(ad,yeni.id);
      if(eskiKayit) manuelKoy(eski.kalem,eskiKayit);
      if(eskiKayit||!isle) await fbKaydet();
      await tazele(no!==null);
    });
  }
  async function kayitSil(){
    if(!_duzenlenen) return;
    var d=_duzenlenen,k=(_manuelIslemler[d.kalem]||[]).find(function(x){return x.id===d.id;});
    kayitModalKapat();
    if(!k) return;
    manuelCikar(d.kalem,d.id);
    hkGeriAlGoster("Kayıt silindi",async function(){manuelKoy(d.kalem,k);await fbKaydet();render();});
    await fbKaydet();
    render();
  }
  async function tazele(islemDe){
    if(islemDe&&islemlerModulu()) await IslemlerModule.yukle({altaKaydir:true});
    await birikimVeriYenile();
    render();
  }

  function bagla(){
    var c=$("birikim-container");
    if(!c._bkBagli){
      c._bkBagli=true;
      c.addEventListener("click",tikla);
      /* toggle olayı yukarı çıkmaz, yakalama aşamasında dinlenir */
      c.addEventListener("toggle",function(e){
        var d=e.target;
        if(d.dataset.kalem) _acik[d.dataset.kalem]=d.open;
        else if(d.dataset.donem) _acikDonem[d.dataset.donem]=d.open;
        else if(d.classList.contains("bk-graf-tablo")) _grafikTablo=d.open;
        else if(d.classList.contains("bk-boslar")) _boslarAcik=d.open;
      },true);
    }
    $("bk-modal-kapat").addEventListener("click",kayitModalKapat);
    $("bk-iptal").addEventListener("click",kayitModalKapat);
    $("bk-modal").addEventListener("click",function(e){
      if(e.target===$("bk-modal")&&Date.now()>=_modalKoruma) kayitModalKapat();
    });
    $("bk-yon-koy").addEventListener("click",function(){yonSec("koy");});
    $("bk-yon-cek").addEventListener("click",function(){yonSec("cek");});
    $("bk-inp-kalem").addEventListener("change",function(){kalemSecildi();if(this.value==="__YENI__") $("bk-inp-yeni").focus();});
    $("bk-inp-isle").addEventListener("change",isleNotu);
    $("bk-inp-tekrar").addEventListener("change",tekrarNotu);
    $("bk-inp-tarih").addEventListener("input",tekrarNotu);
    $("bk-kaydet").addEventListener("click",kayitKaydet);
    $("bk-sil").addEventListener("click",kayitSil);
    ["bk-inp-tutar","bk-inp-aciklama","bk-inp-yeni"].forEach(function(id){
      $(id).addEventListener("keydown",function(e){if(e.key==="Enter") kayitKaydet();});
    });
    $("bk-deger-kapat").addEventListener("click",degerModalKapat);
    $("bk-deger-iptal").addEventListener("click",degerModalKapat);
    $("bk-deger-modal").addEventListener("click",function(e){
      if(e.target===$("bk-deger-modal")&&Date.now()>=_modalKoruma) degerModalKapat();
    });
    $("bk-deger-inp").addEventListener("input",function(){$("bk-deger-hata").textContent="";degerSonucYaz();});
    $("bk-deger-inp").addEventListener("keydown",function(e){if(e.key==="Enter") degerKaydet();});
    $("bk-deger-kaydet").addEventListener("click",degerKaydet);
    $("bk-deger-sil").addEventListener("click",function(){degerYaz(null);});
    $("bk-amac-kapat").addEventListener("click",amacModalKapat);
    $("bk-amac-iptal").addEventListener("click",amacModalKapat);
    $("bk-amac-modal").addEventListener("click",function(e){
      if(e.target===$("bk-amac-modal")&&Date.now()>=_modalKoruma) amacModalKapat();
    });
    ["bk-amac-tutar","bk-amac-tarih"].forEach(function(id){
      $(id).addEventListener("input",function(){$("bk-amac-hata").textContent="";amacSonucYaz();});
      $(id).addEventListener("keydown",function(e){if(e.key==="Enter") amacKaydet();});
    });
    $("bk-amac-kaydet").addEventListener("click",amacKaydet);
    $("bk-amac-sil").addEventListener("click",function(){amacYaz(null);});
    baglaBes();
    baglaDonusum();
    baglaGrafik();
  }

  function besModalAc(kayit){
    _aktifBesId = kayit && kayit.id ? kayit.id : null;
    var baslik = $("bk-bes-baslik");
    if (baslik) baslik.textContent = _aktifBesId ? "BES d\u00fczenle" : "BES \u00f6demesi";
    var adEl = $("bk-bes-ad");
    var tutEl = $("bk-bes-aylik");
    var silBtn = $("bk-bes-sil");
    if (adEl) adEl.value = kayit ? (kayit.ad || "") : "";
    if (tutEl) tutEl.value = kayit && kayit.aylik ? tutarYaz(kayit.aylik) : "";
    if ($("bk-bes-hata")) $("bk-bes-hata").textContent = "";
    if (silBtn) {
      if (_aktifBesId) silBtn.classList.remove("hidden");
      else silBtn.classList.add("hidden");
    }
    _modalKoruma = Date.now() + 450;
    var modal = $("bk-bes-modal");
    if (modal) {
      modal.classList.remove("hidden");
      modal.style.pointerEvents = "none";
    }
    setTimeout(function(){
      var m = $("bk-bes-modal");
      if (m && !m.classList.contains("hidden")) m.style.pointerEvents = "";
      var t = $("bk-bes-ad"); if (t) t.focus();
    }, 350);
  }

  function besModalKapat(){
    var m = $("bk-bes-modal");
    if (m) { m.classList.add("hidden"); m.style.pointerEvents = ""; }
    _aktifBesId = null;
  }

  function baglaBes(){
    function kapatClick(){ besModalKapat(); }
    var kapat = $("bk-bes-kapat");
    var iptal = $("bk-bes-iptal");
    var overlay = $("bk-bes-modal");
    if (kapat) kapat.addEventListener("click", kapatClick);
    if (iptal) iptal.addEventListener("click", kapatClick);
    if (overlay) {
      overlay.addEventListener("click", function(e){
        if (e.target !== overlay) return;
        if (Date.now() < _modalKoruma) return;
        besModalKapat();
      });
      var box = overlay.querySelector(".modal-box");
      if (box) box.addEventListener("click", function(e){ e.stopPropagation(); });
    }
    var kaydet = $("bk-bes-kaydet");
    var sil = $("bk-bes-sil");
    var adInp = $("bk-bes-ad");
    var tutInp = $("bk-bes-aylik");
    if (kaydet) kaydet.addEventListener("click", besKaydet);
    if (sil) sil.addEventListener("click", besSil);
    if (adInp) adInp.addEventListener("keydown", function(e){ if (e.key === "Enter") besKaydet(); });
    if (tutInp) tutInp.addEventListener("keydown", function(e){ if (e.key === "Enter") besKaydet(); });
  }

  async function besKaydet(){
    var adEl = $("bk-bes-ad");
    var tutEl = $("bk-bes-aylik");
    var ad = adEl ? String(adEl.value || "").trim() : "";
    var aylik = tutEl ? tutarMetinOku(tutEl.value) : 0;
    function hata(m) { var e = $("bk-bes-hata"); if (e) e.textContent = m; }
    if (!ad) { hata("İsim yazın."); if (adEl) adEl.focus(); return; }
    if (!(aylik > 0)) { hata(tutEl && tutarBozuk(tutEl.value) ? TUTAR_ANLASILMADI : "Aylık ödemeyi yazın."); if (tutEl) tutEl.focus(); return; }
    if (_aktifBesId) {
      var mevcut = _besKayitlar.find(function(k){ return k.id === _aktifBesId; });
      if (mevcut) { mevcut.ad = ad.slice(0, 40); mevcut.aylik = aylik; }
    } else {
      _besKayitlar.push({
        id: "bes" + Date.now() + "_" + Math.random().toString(36).slice(2, 6),
        ad: ad.slice(0, 40),
        aylik: aylik
      });
    }
    await fbBesKaydet();
    besModalKapat();
    render();
  }

  async function besSil(){
    if (!_aktifBesId) return;
    if (!confirm("Bu BES kayd\u0131n\u0131 silmek istiyor musunuz?")) return;
    var sira = _besKayitlar.findIndex(function(k){ return k.id === _aktifBesId; });
    var silinen = _besKayitlar[sira];
    _besKayitlar = _besKayitlar.filter(function(k){ return k.id !== _aktifBesId; });
    if (silinen) hkGeriAlGoster("BES kayd\u0131 silindi", async function(){
      hkGeriKoy(_besKayitlar, silinen, sira);
      await fbBesKaydet();
      render();
    });
    await fbBesKaydet();
    besModalKapat();
    render();
  }

  function eklenenSatirHtml(e){
    return '<div class="bk-dn-ek">'+
      '<input type="text" class="field-input bk-dn-ek-ad" placeholder="Kredi, elden, maa\u015f..." maxlength="80" value="'+esc(e?e.aciklama:"")+'"/>'+
      '<input type="text" class="field-input bk-dn-ek-tutar" placeholder="0" inputmode="decimal" autocomplete="off" value="'+(e?tutarYaz(e.tutar):"")+'"/>'+
      '<button type="button" class="bk-dn-ek-sil" title="Sat\u0131r\u0131 sil">&#10005;</button>'+
      '</div>';
  }

  function donusumHata(msg){
    var el=$("bk-dn-hata");
    if(!el){ alert(msg); return; }
    el.textContent=msg;
    el.classList.remove("hidden");
  }

  function donusumFormOku(){
    var hedefHam=$("bk-dn-hedef")?$("bk-dn-hedef").value:"";
    var adlar=Object.keys(tumKalemler());
    var hedef=kalemKanun(hedefHam,adlar);
    var bozulan=[];
    document.querySelectorAll("#bk-donusum-modal .bk-dn-kaynak").forEach(function(row){
      var inp=row.querySelector(".bk-dn-tutar");
      if(!inp||inp.disabled) return;
      var tutar=tutarMetinOku(inp.value);
      if(tutar<=0) return;
      bozulan.push({
        kalem:decodeURIComponent(row.getAttribute("data-kalem")||""),
        tutar:tutar,
        bakiye:kurus(row.getAttribute("data-bakiye"))
      });
    });
    var eklenen=[];
    document.querySelectorAll("#bk-donusum-modal .bk-dn-ek").forEach(function(row){
      var tutEl=row.querySelector(".bk-dn-ek-tutar");
      var adEl=row.querySelector(".bk-dn-ek-ad");
      var tutar=tutarMetinOku(tutEl?tutEl.value:0);
      if(tutar<=0) return;
      eklenen.push({aciklama:String(adEl?adEl.value:"").trim(),tutar:tutar});
    });
    return {
      tarih:$("bk-dn-tarih")?$("bk-dn-tarih").value:"",
      hedef:hedef,
      not:$("bk-dn-not")?String($("bk-dn-not").value||"").trim():"",
      bozulan:bozulan,
      eklenen:eklenen
    };
  }

  function donusumKaynaklariKilitle(){
    var hedef=$("bk-dn-hedef")?String($("bk-dn-hedef").value||"").trim():"";
    document.querySelectorAll("#bk-donusum-modal .bk-dn-kaynak").forEach(function(row){
      var ad=decodeURIComponent(row.getAttribute("data-kalem")||"");
      var ayni=!!hedef&&kalemEsit(ad,hedef);
      row.classList.toggle("bk-dn-kaynak-kapali",ayni);
      var inp=row.querySelector(".bk-dn-tutar");
      var tumu=row.querySelector(".bk-dn-tumu");
      if(!inp) return;
      if(ayni){
        inp.value="";
        inp.disabled=true;
        if(tumu) tumu.disabled=true;
      }else{
        inp.disabled=false;
        if(tumu) tumu.disabled=false;
      }
    });
  }

  function donusumOzetGuncelle(){
    donusumKaynaklariKilitle();
    var o=donusumFormOku();
    var boz=0,ek=0,kayitDisi=0;
    o.bozulan.forEach(function(b){
      boz+=b.tutar;
      var fark=kurus(b.tutar-Math.max(0,b.bakiye));
      if(fark>0.009) kayitDisi+=fark;
    });
    o.eklenen.forEach(function(e){ek+=e.tutar;});
    boz=kurus(boz); ek=kurus(ek); kayitDisi=kurus(kayitDisi);
    document.querySelectorAll("#bk-donusum-modal .bk-dn-kaynak").forEach(function(row){
      var not=row.querySelector(".bk-dn-fazla");
      var inp=row.querySelector(".bk-dn-tutar");
      if(!not) return;
      var tutar=inp&&!inp.disabled?tutarMetinOku(inp.value):0;
      var bakiye=kurus(row.getAttribute("data-bakiye"));
      var fark=kurus(tutar-Math.max(0,bakiye));
      if(fark>0.009){
        not.textContent="Kayıtlarda "+para(bakiye)+" TL var. "+para(fark)+" TL program öncesi yatırım ve değer artışı sayılır.";
        not.classList.remove("hidden");
      }else{
        not.textContent="";
        not.classList.add("hidden");
      }
    });
    var el=$("bk-dn-ozet");
    if(!el) return;
    var ad=o.hedef||"Yeni birikim";
    el.innerHTML=
      '<div class="bk-dn-ozet-satir"><span>Bozulan</span><strong>'+para(boz)+' TL</strong></div>'+
      (kayitDisi>0.009?'<div class="bk-dn-ozet-satir bk-dn-ozet-alt"><span>Kayıtlarda olmayan</span><strong>'+para(kayitDisi)+' TL</strong></div>':'')+
      '<div class="bk-dn-ozet-satir"><span>Eklenen</span><strong>'+para(ek)+' TL</strong></div>'+
      '<div class="bk-dn-ozet-satir bk-dn-ozet-son"><span>'+esc(ad)+'</span><strong>'+para(kurus(boz+ek))+' TL</strong></div>';
  }

  function donusumBul(id){return _donusumler.filter(function(d){return d.id===id;})[0]||null;}
  /** Dönüşüm hiç yapılmamış gibi hesaplar. */
  function donusumsuz(id,is){
    var hepsi=_donusumler;
    _donusumler=hepsi.filter(function(d){return d.id!==id;});
    try{return is();}finally{_donusumler=hepsi;}
  }
  /** Düzenlenen dönüşümde kaynağın, dönüşüm yapıldığı günkü bakiyesi. Sonradan konan para eski dönüşümü değiştirmesin. */
  function donusumEskiBakiye(d,b,liste,bakiye){
    if(bozulanFark(b)>0.009) return bozulanKayitli(b);
    var ogun=0;
    (liste||[]).forEach(function(i){if(String(i.tarih||"")<=d.tarih) ogun+=i.tutar;});
    return kurus(Math.max(b.tutar,Math.min(ogun,bakiye)));
  }
  function donusumModalDoldur(kilitHedef,id){
    var d=id?donusumBul(id):null;
    _dnDuzen=d?d.id:"";
    donusumsuz(_dnDuzen,function(){donusumFormDoldur(kilitHedef,d);});
    donusumOzetGuncelle();
  }
  function donusumFormDoldur(kilitHedef,d){
    _dnKilitHedef=String(kilitHedef||"").trim();
    var kalemler=tumKalemler();
    var adlar=Object.keys(kalemler);
    function parca(ad){return d&&d.bozulan.filter(function(b){return kalemEsit(b.kalem,ad);})[0]||null;}
    if(d) d.bozulan.forEach(function(b){if(!adlar.some(function(ad){return kalemEsit(ad,b.kalem);})) adlar.push(b.kalem);});
    adlar.sort(function(a,b){return a.localeCompare(b,"tr");});
    var kutu=$("bk-dn-kaynaklar");
    var h="";
    var say=0;
    adlar.forEach(function(ad){
      var o=kalemOzet(ad,kalemler[ad]),bakiye=o.bakiye,eski=parca(ad),guncel=o.guncel;
      if(guncel<=0.009&&!eski) return;
      if(eski){
        bakiye=donusumEskiBakiye(d,eski,kalemler[ad],bakiye);
        if(!o.deger) guncel=bakiye;
      }
      if(_dnKilitHedef&&kalemEsit(ad,_dnKilitHedef)) return;
      say++;
      h+='<div class="bk-dn-kaynak" data-kalem="'+encodeURIComponent(ad)+'" data-bakiye="'+bakiye+'" data-guncel="'+guncel+'">';
      h+='<div class="bk-dn-kaynak-ust">';
      h+='<span class="bk-dn-kaynak-ad">'+esc(ad)+'</span>';
      h+='<span class="bk-dn-kaynak-bak">'+(eski?"O gün kayıtlarda ":"Kayıtlarda ")+para(bakiye)+' TL'+(o.deger?' · güncel '+para(o.guncel)+' TL':'')+'</span>';
      h+='</div>';
      h+='<div class="bk-dn-kaynak-alt">';
      h+='<input type="text" class="field-input bk-dn-tutar" inputmode="decimal" placeholder="Gerçek bozulan tutar" aria-label="'+esc(ad)+' bozulacak tutar" autocomplete="off" value="'+(eski?tutarYaz(eski.tutar):"")+'"/>';
      h+='<button type="button" class="bk-dn-tumu">T\u00fcm\u00fc</button>';
      h+='</div>';
      h+='<div class="bk-dn-fazla hidden"></div></div>';
    });
    if(!say){
      h=_dnKilitHedef
        ? '<p class="bk-dn-yok">Eklenecek bakiyesi olan başka birikim yok.</p>'
        : '<p class="bk-dn-yok">Bozulacak bakiyesi olan birikim yok.</p>';
    }
    if(kutu) kutu.innerHTML=h;
    var ek=$("bk-dn-eklenen");
    if(ek) ek.innerHTML=d&&d.eklenen.length?d.eklenen.map(eklenenSatirHtml).join(""):eklenenSatirHtml();
    var hedef=$("bk-dn-hedef");
    var notEl=$("bk-dn-not");
    var tarih=$("bk-dn-tarih");
    var hata=$("bk-dn-hata");
    var baslik=$("bk-dn-baslik");
    var giris=$("bk-dn-giris");
    var kaydetBtn=$("bk-dn-kaydet");
    if(hedef){
      hedef.value=d?d.hedef:_dnKilitHedef||"";
      hedef.readOnly=!!_dnKilitHedef;
      hedef.classList.toggle("bk-dn-kilit",!!_dnKilitHedef);
    }
    if(notEl) notEl.value=d?d.not:"";
    if(tarih) tarih.value=d?d.tarih:bugun();
    if(hata){ hata.textContent=""; hata.classList.add("hidden"); }
    if(baslik) baslik.textContent=d?"Dönüşümü düzenle":_dnKilitHedef?(_dnKilitHedef+" birikimine ekle"):"Birikimi dönüştür";
    if(giris){
      giris.textContent=d?"Yanlış yazılanı düzeltin. Bir birikimi çıkarmak için tutarını silin.":_dnKilitHedef
        ? "Başka bir birikimi bozup buna ekleyin."
        : "Birikimleri bozup yeni bir birikime aktarın.";
    }
    if(kaydetBtn) kaydetBtn.textContent=d?"Kaydet":_dnKilitHedef?"Ekle":"Dönüştür";
  }

  function donusumModalAc(kilitHedef,id){
    donusumModalDoldur(typeof kilitHedef==="string"?kilitHedef:"",id);
    _modalKoruma=Date.now()+450;
    var modal=$("bk-donusum-modal");
    if(modal){
      modal.classList.remove("hidden");
      modal.style.pointerEvents="none";
    }
    setTimeout(function(){
      var m=$("bk-donusum-modal");
      if(m&&!m.classList.contains("hidden")) m.style.pointerEvents="";
      var t=_dnKilitHedef?m&&m.querySelector(".bk-dn-tutar:not([disabled])"):$("bk-dn-hedef");
      if(t&&!_dnDuzen) t.focus();
    },350);
  }

  function donusumModalKapat(){
    var m=$("bk-donusum-modal");
    if(m){ m.classList.add("hidden"); m.style.pointerEvents=""; }
  }

  function donusumTumunuBoz(){
    document.querySelectorAll("#bk-donusum-modal .bk-dn-kaynak").forEach(function(row){
      var inp=row.querySelector(".bk-dn-tutar");
      if(!inp||inp.disabled) return;
      inp.value=tutarYaz(kurus(row.getAttribute("data-guncel")));
    });
    donusumOzetGuncelle();
  }

  async function donusumKaydet(){
    if(_dnKaydediyor) return;
    var o=donusumFormOku();
    var hataEl=$("bk-dn-hata");
    if(hataEl){ hataEl.textContent=""; hataEl.classList.add("hidden"); }
    if(!o.tarih||!/^\d{4}-\d{2}-\d{2}$/.test(o.tarih)){ donusumHata("Tarih girin."); return; }
    if(_dnKilitHedef) o.hedef=_dnKilitHedef;
    if(!o.hedef){
      donusumHata("Neye d\u00f6n\u00fc\u015fece\u011fini yaz\u0131n. \u00d6rne\u011fin Ev.");
      var hedefEl=$("bk-dn-hedef"); if(hedefEl) hedefEl.focus();
      return;
    }
    var bozuk=[].filter.call(document.querySelectorAll("#bk-donusum-modal .bk-dn-tutar, #bk-donusum-modal .bk-dn-ek-tutar"),function(inp){return !inp.disabled&&tutarBozuk(inp.value);})[0];
    if(bozuk){ donusumHata(TUTAR_ANLASILMADI); bozuk.focus(); return; }
    if(!o.bozulan.length){
      donusumHata(_dnKilitHedef
        ? "Eklenecek birikimden tutar yazın."
        : "En az bir birikimden tutar bozun. T\u00fcm\u00fcn\u00fc aktarmak i\u00e7in T\u00fcm birikimi boz d\u00fc\u011fmesini kullan\u0131n.");
      return;
    }
    for(var i=0;i<o.bozulan.length;i++){
      var b=o.bozulan[i];
      if(kalemEsit(b.kalem,o.hedef)){ donusumHata(b.kalem+" kendisine d\u00f6n\u00fc\u015femez."); return; }
    }
    for(var j=0;j<o.eklenen.length;j++){
      if(!o.eklenen[j].aciklama){
        donusumHata("Eklenen her tutar\u0131n ne oldu\u011funu yaz\u0131n. \u00d6rne\u011fin kredi veya elden.");
        return;
      }
    }
    var eski=_dnDuzen?donusumBul(_dnDuzen):null,onceki=_donusumler;
    if(_dnDuzen&&!eski){ donusumHata("Bu dönüşüm başka bir cihazda kaldırılmış."); return; }
    var once=eski?tumKalemler():null,eksi=eski?Object.keys(once).filter(function(ad){return kalemOzet(ad,once[ad]).guncel<-0.009;}):[];
    _donusumler=onceki.filter(function(x){return x!==eski;}).concat({
      id:eski?eski.id:"dn"+Date.now()+"_"+Math.random().toString(36).slice(2,6),
      tarih:o.tarih,
      hedef:o.hedef,
      not:o.not.slice(0,120),
      bozulan:o.bozulan.map(function(b){
        var kayitli=kurus(Math.min(b.tutar, Math.max(0, b.bakiye)));
        return {kalem:b.kalem,tutar:b.tutar,kayitli:kayitli};
      }),
      eklenen:o.eklenen.map(function(e){return {aciklama:e.aciklama.slice(0,80),tutar:e.tutar};})
    });
    _donusumler=donusumNormalize(_donusumler);
    if(eski){
      /* Oluşan birikimden sonradan para çekilmiş ya da başka birikime aktarılmış olabilir */
      var simdi=tumKalemler(),dusen=Object.keys(simdi).filter(function(ad){return kalemOzet(ad,simdi[ad]).guncel<-0.009&&eksi.indexOf(ad)<0;})[0];
      if(dusen&&!confirm("“"+dusen+"” birikiminin bakiyesi "+para(kalemOzet(dusen,simdi[dusen]).guncel)+" TL olacak. Yine de kaydedilsin mi?")){
        _donusumler=onceki;
        return;
      }
    }
    _dnKaydediyor=true;
    try{ await fbDonusumKaydet(); }
    finally{ _dnKaydediyor=false; }
    donusumModalKapat();
    if(eski){
      _acik[kalemAnahtar(o.hedef)]=true;
      hkGeriAlGoster("Dönüşüm değiştirildi",async function(){
        _donusumler=donusumNormalize(_donusumler.filter(function(x){return x.id!==eski.id;}).concat(eski));
        await fbDonusumKaydet();
        render();
      });
    }
    render();
  }

  async function donusumGeriAl(id){
    var d=null;
    for(var i=0;i<_donusumler.length;i++){ if(_donusumler[i].id===id) d=_donusumler[i]; }
    if(!d) return;
    if(!confirm(d.hedef+" d\u00f6n\u00fc\u015f\u00fcm\u00fc geri al\u0131ns\u0131n m\u0131? Bozulan birikimler eski bakiyesine d\u00f6ner, eklenen tutarlar da silinir.")) return;
    _donusumler=_donusumler.filter(function(x){return x.id!==id;});
    hkGeriAlGoster("D\u00f6n\u00fc\u015f\u00fcm kald\u0131r\u0131ld\u0131",async function(){
      hkGeriKoy(_donusumler,d,-1);
      _donusumler=donusumNormalize(_donusumler);
      await fbDonusumKaydet();
      render();
    });
    await fbDonusumKaydet();
    render();
  }

  function baglaDonusum(){
    var ac=$("bk-donustur-ac");
    if(ac) ac.addEventListener("click",function(e){
      e.preventDefault();
      e.stopPropagation();
      donusumModalAc();
    });
    document.querySelectorAll(".bk-hikaye-geri").forEach(function(btn){
      btn.addEventListener("click",function(e){
        e.preventDefault();
        e.stopPropagation();
        donusumGeriAl(btn.getAttribute("data-id"));
      });
    });
    document.querySelectorAll(".bk-hikaye-ekle").forEach(function(btn){
      btn.addEventListener("click",function(e){
        e.preventDefault();
        e.stopPropagation();
        donusumModalAc(btn.getAttribute("data-hedef")||"");
      });
    });
    var modal=$("bk-donusum-modal");
    if(!modal) return;
    function kapat(){ donusumModalKapat(); }
    var kapatBtn=$("bk-dn-kapat");
    var iptal=$("bk-dn-iptal");
    if(kapatBtn) kapatBtn.addEventListener("click",kapat);
    if(iptal) iptal.addEventListener("click",kapat);
    modal.addEventListener("click",function(e){
      if(e.target!==modal) return;
      if(Date.now()<_modalKoruma) return;
      donusumModalKapat();
    });
    modal.addEventListener("click",function(e){
      var tumu=e.target.closest?e.target.closest(".bk-dn-tumu"):null;
      if(tumu&&modal.contains(tumu)){
        e.preventDefault();
        var row=tumu.closest(".bk-dn-kaynak");
        var inp=row&&row.querySelector(".bk-dn-tutar");
        if(inp&&!inp.disabled){
          inp.value=tutarYaz(kurus(row.getAttribute("data-guncel")));
          donusumOzetGuncelle();
        }
        return;
      }
      var sil=e.target.closest?e.target.closest(".bk-dn-ek-sil"):null;
      if(sil&&modal.contains(sil)){
        e.preventDefault();
        var satir=sil.closest(".bk-dn-ek");
        var liste=$("bk-dn-eklenen");
        if(satir&&liste){
          if(liste.querySelectorAll(".bk-dn-ek").length<=1){
            var ad=satir.querySelector(".bk-dn-ek-ad");
            var tut=satir.querySelector(".bk-dn-ek-tutar");
            if(ad) ad.value="";
            if(tut) tut.value="";
          }else satir.remove();
          donusumOzetGuncelle();
        }
      }
    });
    modal.addEventListener("input",function(){ donusumOzetGuncelle(); });
    var tumunu=$("bk-dn-tumunu");
    var satirEkle=$("bk-dn-ekle-satir");
    var kaydet=$("bk-dn-kaydet");
    if(tumunu) tumunu.addEventListener("click",function(e){ e.preventDefault(); donusumTumunuBoz(); });
    if(satirEkle) satirEkle.addEventListener("click",function(e){
      e.preventDefault();
      var liste=$("bk-dn-eklenen");
      if(!liste) return;
      liste.insertAdjacentHTML("beforeend",eklenenSatirHtml());
    });
    if(kaydet) kaydet.addEventListener("click",function(e){ e.preventDefault(); donusumKaydet(); });
    var hedef=$("bk-dn-hedef");
    if(hedef) hedef.addEventListener("keydown",function(e){ if(e.key==="Enter") donusumKaydet(); });
  }

  async function birikimVeriYenile() {
    if (typeof IslemlerDB === "undefined") return;
    var islemler = await IslemlerDB.getAll();
    if (typeof KategorilerDB !== "undefined") _kategoriler = await KategorilerDB.getAll();
    _islemler = islemler;
    _kalemOn = {};
  }

  /** Yalnız birikimde duran kayıtların ve dönüşümlerin sayısı */
  async function kayitSayisi(ad){
    if(!_besYuklendi) await fbYukle();
    var n=donusumlerHedef(ad).length+donusumlerKaynak(ad).length+(degerBul(ad)?1:0)+(amacBul(ad)?1:0);
    Object.keys(_manuelIslemler).forEach(function(k){if(kalemEsit(k,ad)) n+=_manuelIslemler[k].length;});
    return n;
  }

  /** Kategori adı İşlemler'de değişince ya da kategori başka birikime taşınınca yalnız birikimde duran
      kayıtlar ve dönüşümler de yeni ada geçer. Geri alma işlevi döner. */
  async function kalemAdDegisti(eski,yeni){
    if(!_besYuklendi) await fbYukle();
    var tasinan=[],ekler=[],eskiDn=[],kalan=[];
    var dE=degerBul(eski),dY=kalemEsit(eski,yeni)?null:degerBul(yeni),fE=donusenFark(eski),fY=kalemEsit(eski,yeni)?0:donusenFark(yeni),kalkanFark=0;
    var aE=amacBul(eski),aY=kalemEsit(eski,yeni)?null:amacBul(yeni);
    function yeniId(){return "m"+Date.now()+"_"+Math.random().toString(36).slice(2,8);}
    function ekle(tarih,tutar,aciklama){
      if(!(tutar>0.009)) return;
      var x={id:yeniId(),tarih:tarih,tutar:tutar,aciklama:aciklama};
      manuelKoy(yeni,x);
      ekler.push(x.id);
    }
    async function yaz(manuel,dn){
      if(manuel) await fbKaydet();
      if(dn) await fbDonusumKaydet();
      if(dE||dY) await fbDegerKaydet();
      if(aE) await fbAmacKaydet();
      if(manuel||dn||dE||dY||aE) await tazele(false);
    }
    Object.keys(_manuelIslemler).forEach(function(k){
      if(k===yeni||!kalemEsit(k,eski)) return;
      var l=_manuelIslemler[k].filter(Boolean);
      l.forEach(function(x){if(!x.id) x.id=yeniId();tasinan.push({kalem:k,id:x.id});});
      _manuelIslemler[yeni]=(_manuelIslemler[yeni]||[]).concat(l);
      delete _manuelIslemler[k];
    });
    _donusumler.forEach(function(d){
      if(!kalemEsit(d.hedef,eski)&&!d.bozulan.some(function(b){return kalemEsit(b.kalem,eski);})){kalan.push(d);return;}
      eskiDn.push(JSON.parse(JSON.stringify(d)));
      if(kalemEsit(d.hedef,eski)) d.hedef=yeni;
      d.bozulan.forEach(function(b){if(kalemEsit(b.kalem,eski)) b.kalem=yeni;});
      /* Kaynak ile hedef aynı birikim olduysa aralarında dönüşüm kalmaz; bakiyeyi değiştiren kısım kayıt olarak durur */
      d.bozulan=d.bozulan.filter(function(b){
        if(!kalemEsit(b.kalem,d.hedef)) return true;
        kalkanFark+=bozulanFark(b);
        ekle(d.tarih,bozulanFark(b),"Değer artışı");
        return false;
      });
      if(d.bozulan.length) kalan.push(d);
      else d.eklenen.forEach(function(e){ekle(d.tarih,kurus(e.tutar),e.aciklama);});
    });
    if(eskiDn.length) _donusumler=donusumNormalize(kalan);
    if(aE){
      /* Taşınılan birikimin kendi hedefi varsa o kalır */
      amacSil(eski);
      if(!aY) _amaclar.push(Object.assign({},aE,{kalem:yeni}));
    }
    if(dE||dY){
      /* İki birikimin güncel değeri toplanır; değeri yazılmamış olan kendi bakiyesiyle katılır */
      degerSil(eski);
      degerSil(yeni);
      var var_=[dE,dY].filter(Boolean);
      _degerler.push({id:"dg"+Date.now()+"_"+Math.random().toString(36).slice(2,6),kalem:yeni,zaman:Date.now(),
        tarih:var_.map(function(x){return x.tarih;}).sort()[0],
        deger:kurus(var_.reduce(function(t,x){return t+x.deger;},0)),bakiye:kurus(var_.reduce(function(t,x){return t+x.bakiye;},0)),
        fark:kurus((dE?dE.fark:fE)+(dY?dY.fark:fY)-kalkanFark)});
    }
    await yaz(tasinan.length||ekler.length,eskiDn.length);
    return async function(){
      ekler.forEach(function(id){manuelCikar(yeni,id);});
      tasinan.forEach(function(t){
        var x=(_manuelIslemler[yeni]||[]).find(function(m){return m&&m.id===t.id;});
        if(!x) return; /* bu arada silinmiş */
        manuelCikar(yeni,t.id);
        manuelKoy(t.kalem,x);
      });
      eskiDn.forEach(function(d){
        _donusumler=_donusumler.filter(function(x){return x.id!==d.id;}).concat(d);
      });
      if(eskiDn.length) _donusumler=donusumNormalize(_donusumler);
      if(aE){if(!aY) amacSil(yeni);_amaclar.push(aE);}
      if(dE||dY){degerSil(yeni);_degerler=_degerler.concat([dE,dY].filter(Boolean));}
      await yaz(tasinan.length||ekler.length,eskiDn.length);
    };
  }

  /** Başka modülden bir birikimi açar. */
  function ac(ad){
    _odak=kalemAnahtar(ad);
    _acik[_odak]=true;
    window.hkSekmeAc("birikim");
  }

  async function init(){
    var nesil=++_yukleNesil;
    await birikimVeriYenile();
    if(nesil!==_yukleNesil) return;
    await fbYukle();
    if(nesil!==_yukleNesil) return;
    render();
  }

  if (!window._hkBirikimKatEv) {
    window._hkBirikimKatEv = true;
    var birikimCanliYenile = async function() {
      if (typeof KategorilerDB === "undefined" || typeof IslemlerDB === "undefined") return;
      await birikimVeriYenile();
      var panel = document.getElementById("tab-birikim");
      /* Açık form silinmesin */
      if (panel && panel.classList.contains("active") && !panel.querySelector(".bk-modal-overlay:not(.hidden)")) render();
    };
    window.addEventListener("hk-kategoriler-degisti", birikimCanliYenile);
    window.addEventListener("hk-islemler-degisti", birikimCanliYenile);
    window.addEventListener("hk-tekrar-degisti", birikimCanliYenile);
  }

  return{init:init, besRaporGetir:besRaporGetir, ac:ac, kalemAdDegisti:kalemAdDegisti, kayitSayisi:kayitSayisi};
})();
