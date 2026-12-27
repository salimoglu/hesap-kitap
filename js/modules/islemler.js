const IslemlerModule = (() => {
  let _islemler=[], _kategoriler=[], _duzenleId=null, _silId=null;
  let _aktifTip="gider", _katTip="gider";
  let _seciliKat={value:"",label:"",tip:""};
  let _katDuzId=null, _katSilId=null;
  let _baglandi=false;
  let _iozAy=new Date().getMonth(), _iozYil=new Date().getFullYear();
  let _iozSeciliGrup={gider:null,gelir:null};
  let _iozSeciliKatIslem={tip:null,kat:null};
  let _listeKatFiltre=null; /* {tip,kat} — ozetten veya Birikim'den secilen kategori, sol listeyi daraltir; tip null ise ikisi de */
  let _iozGunSeciliGrup={gider:null,gelir:null};
  let _iozGunSeciliKatIslem={tip:null,kat:null};
  let _iozYilSeciliGrup={gider:null,gelir:null};
  let _iozYilSeciliKatIslem={tip:null,kat:null};
  let _iozGunlukTarih=null;
  let _iozYillikYil=null;
  let _iozYilSeciliAy=0; /* yillik grafikte ayrintisi gorunen ay, 1-12; 0: kendisi secer */
  let _arama=[],_aramaZaman=null;
  let _hgMesgul=false;
  let _hgGun=""; /* hizli giris tarihinin en son bugune cekildigi gun */
  let _ozetCache=null,_gorunumKatCache={},_birikimAdCache={},_listRenderToken=0;
  /* Uzun listede once son aylar cizilir, eskiler yukari kaydirdikca eklenir */
  const LISTE_PARCA=300;
  let _listeImza=null,_listeBasAy="",_listeEskiEkle=null;
  const $=id=>document.getElementById(id);

  function normKatStr(s){return String(s||"").replace(/\s+/g," ").trim();}

  /** Tek canonical etiket (yazim / Turkce karakter / grup alias farklarini birlestirir). */
  function gorunumKategori(catStr){
    var k=String(catStr||"");
    if(Object.prototype.hasOwnProperty.call(_gorunumKatCache,k))return _gorunumKatCache[k];
    var out;
    if (typeof HKKategori !== "undefined" && HKKategori.resolve) {
      out = HKKategori.resolve(catStr, _kategoriler) || normKatStr(catStr);
    } else {
      out = normKatStr(catStr);
    }
    _gorunumKatCache[k]=out;
    return out;
  }

  /** Kategori BİRİKİM grubundaysa birikimin adı, değilse "" */
  function birikimAdi(katTam){
    if(Object.prototype.hasOwnProperty.call(_birikimAdCache,katTam))return _birikimAdCache[katTam];
    var d=katTam.indexOf(" - ");
    return _birikimAdCache[katTam]=d>0&&HKKategori.isBirikimGrup(katTam.slice(0,d))?katTam.slice(d+3):"";
  }

  /* —— Toplamlar: birikime konan para harcama, birikimden cekilen para gelir sayilmaz; ayri gosterilir.
     gelir - gider - birikim = kalan —— */
  function toplamBos(){return {gelir:0,gider:0,koy:0,cek:0,birikim:0,kalan:0,bk:false};}
  function toplamaEkle(t,katTam,tip,tut){
    if(!birikimAdi(katTam))t[tip==="gelir"?"gelir":"gider"]+=tut;
    else{t.bk=true;t[tip==="gelir"?"cek":"koy"]+=tut;}
    t.birikim=t.koy-t.cek;
    t.kalan=t.gelir-t.gider-t.birikim;
  }
  function islemToplam(liste){
    var t=toplamBos();
    liste.forEach(function(i){toplamaEkle(t,gorunumKategori(i.kategori),i.tip,tutarSayi(i.tutar));});
    /* Yalniz birikim suzulmusse ayiracak bir sey yok: konan ve cekilen dogrudan gorunsun */
    if(t.bk&&!t.gelir&&!t.gider)return {gelir:t.cek,gider:t.koy,koy:t.koy,cek:t.cek,birikim:0,kalan:t.kalan,bk:false};
    return t;
  }
  function katToplam(katListe){
    var t=toplamBos();
    katListe.forEach(function(k){
      if(k.gelir)toplamaEkle(t,k.ad,"gelir",k.gelir);
      if(k.gider)toplamaEkle(t,k.ad,"gider",k.gider);
    });
    return t;
  }
  function katMapListe(kat){
    return Object.entries(kat).map(function(e){
      var k=e[1];
      return {ad:e[0],grup:k.grup||kategoriGrupAdi(e[0]),gelir:k.gelir,gider:k.gider,adet:k.adet};
    });
  }
  function eksili(n){return (n<0?"-":"")+para(Math.abs(n));}

  function ozetBarHtml(t){
    function hucre(ad,sinif,deger){
      return '<div class="ioz-ozet-hucre"><span class="ioz-ozet-lbl">'+ad+'</span><span class="ioz-ozet-val '+sinif+'">'+deger+'</span></div>';
    }
    return '<div class="ozet-bar ioz-ust-ozet-yatay'+(t.bk?" ioz-dort":"")+'">'+hucre("Gelir","gelir",para(t.gelir))+
      hucre(t.bk?"Harcama":"Gider","gider",para(t.gider))+(t.bk?hucre("Birikim","birikim",eksili(t.birikim)):"")+
      hucre(t.bk?"Kalan":"Net","net",eksili(t.kalan))+'</div>';
  }

  /** Ay, gun ve yil ozetinin ortak govdesi; ara: oran kartindan sonra gelen bolum */
  function ozetGovdeHtml(katListe,seciliGrup,ctx,seciliKat,ara){
    var t=katToplam(katListe),ver={gelir:t.gelir,gider:t.gider};
    ctx.giderAd=t.bk?"Harcama":"Gider";
    var h=iozOranCubukHtml(ver,t.bk)+(ara||"");
    var diger=katListe.filter(function(k){return !birikimAdi(k.ad);});
    if(diger.length)h+=iozGrafikBlokRender(diger,ver,seciliGrup,ctx,seciliKat);
    if(!t.bk)return h;
    var bk=katListe.filter(function(k){return birikimAdi(k.ad);});
    h+='<div class="ioz-grafik-blok">';
    if(t.koy>0)h+=iozGrupDetayPanelHtml("🏦 Birikime konan",bk.filter(function(k){return k.gider>0;}),"gider",t.koy,ctx,seciliKat,true);
    if(t.cek>0)h+=iozGrupDetayPanelHtml("🏦 Birikimden çekilen",bk.filter(function(k){return k.gelir>0;}),"gelir",t.cek,ctx,seciliKat,true);
    return h+'</div>';
  }

  function katNormKey(grup, ad) {
    var tam = katTamEtiket(grup, ad);
    if (typeof HKKategori !== "undefined" && HKKategori.normKey) {
      return HKKategori.normKey(tam);
    }
    return normKatStr(grup).toUpperCase() + "\0" + normKatStr(ad).toLocaleLowerCase("tr");
  }

  function katTamEtiket(grup, ad) {
    if (typeof HKKategori !== "undefined" && HKKategori.canonicalEtiket) {
      return HKKategori.canonicalEtiket(grup, ad);
    }
    return normKatStr(grup).toUpperCase() + " - " + normKatStr(ad);
  }

  /** İşlem kaydı bu kategori (eski grup/ad) ile mi eşleşiyor — yazım farklarını da kapsar. */
  function islemKategoriEslesir(islem, eskiGrup, eskiAd) {
    if (!islem) return false;
    var mevcut = String(islem.kategori || "");
    if (!mevcut) return false;
    var hedefKey = katNormKey(eskiGrup, eskiAd);
    if (typeof HKKategori !== "undefined" && HKKategori.normKey) {
      if (HKKategori.normKey(mevcut) === hedefKey) return true;
      if (HKKategori.normKey(gorunumKategori(mevcut)) === hedefKey) return true;
    }
    var eskiTam = katTamEtiket(eskiGrup, eskiAd);
    if (normKatStr(gorunumKategori(mevcut)) === normKatStr(eskiTam)) return true;
    if (normKatStr(mevcut) === normKatStr(eskiTam)) return true;
    if (normKatStr(mevcut) === normKatStr(eskiGrup + " - " + eskiAd)) return true;
    return false;
  }

  async function islemleriKategoriYenidenEtiketle(eskiGrup, eskiAd, yeniGrup, yeniAd) {
    var yeniTam = katTamEtiket(yeniGrup, yeniAd);
    for (var i = 0; i < _islemler.length; i++) {
      var islem = _islemler[i];
      if (!islemKategoriEslesir(islem, eskiGrup, eskiAd)) continue;
      await IslemlerDB.update(Object.assign({}, islem, { kategori: yeniTam }));
    }
  }

  function katAltModalAcikMi() {
    var duz = $("modal-kat-duzenle");
    var sil = $("modal-kat-sil");
    return (duz && !duz.classList.contains("hidden")) || (sil && !sil.classList.contains("hidden"));
  }

  function katAltModalDurumGuncelle() {
    document.body.classList.toggle("hk-kat-alt-modal-acik", katAltModalAcikMi());
  }

  function ayniGrupMu(a, b) {
    if (typeof HKKategori !== "undefined" && HKKategori.normGrupEslestir) {
      return HKKategori.normGrupEslestir(a) === HKKategori.normGrupEslestir(b);
    }
    if (typeof HKKategori !== "undefined" && HKKategori.normGrup) {
      return HKKategori.normGrup(a) === HKKategori.normGrup(b);
    }
    return normKatStr(a).toLocaleUpperCase("tr") === normKatStr(b).toLocaleUpperCase("tr");
  }

  /* Tek bicimlendirici: toLocaleString her cagride yenisini kurar, uzun listede saniyeler surer */
  const PARA_BICIM=new Intl.NumberFormat("tr-TR",{minimumFractionDigits:2,maximumFractionDigits:2});
  function para(s){var n=Number(s);if(!isFinite(n))n=0;return PARA_BICIM.format(n);}
  function tutarSayi(v){var n=parseFloat(v);return isFinite(n)?n:0;}
  function tarihSaat(t){if(!t)return"";const[y,m,d]=t.split("-");return d+"."+m+"."+y;}
  function bugun(){const d=new Date();return d.getFullYear()+"-"+String(d.getMonth()+1).padStart(2,"0")+"-"+String(d.getDate()).padStart(2,"0");}
  const ESC={"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"};
  function esc(s){return String(s||"").replace(/[&<>"']/g,function(c){return ESC[c];});}

  const AYLAR_TR=["Ocak","Şubat","Mart","Nisan","Mayıs","Haziran","Temmuz","Ağustos","Eylül","Ekim","Kasım","Aralık"];

  function ayEtiket(ayKey){
    if(!ayKey||ayKey==="hepsi")return"";
    const p=ayKey.split("-");
    if(p.length<2)return ayKey;
    return AYLAR_TR[parseInt(p[1],10)-1]+" "+p[0];
  }

  /** Ay filtresinde tek bir ay secili mi ("hepsi" ya da "aralik" degil) */
  function tekAyMi(v){return /^\d{4}-\d{2}$/.test(v);}

  /** Secili tarih araligi {bas,bit}; bos uc sinirsizdir. Aralik secili degilse null. Ters yazilan uclar yer degistirir. */
  function tarihAraligi(){
    if($("filter-ay").value!=="aralik")return null;
    var bas=$("aralik-bas").value||"",bit=$("aralik-bit").value||"";
    return bas&&bit&&bas>bit?{bas:bit,bit:bas}:{bas:bas,bit:bit};
  }
  function aralikEtiket(a){
    if(a.bas&&a.bit)return a.bas===a.bit?tarihSaat(a.bas):tarihSaat(a.bas)+" – "+tarihSaat(a.bit);
    return a.bas?tarihSaat(a.bas)+" ve sonrası":a.bit?tarihSaat(a.bit)+" ve öncesi":"Tüm tarihler";
  }
  /** Ilk acilista ozetteki ayin basi ve sonu gelir; sonra son yazilan aralik kalir. */
  function aralikVarsayilan(){
    if($("aralik-bas").value||$("aralik-bit").value)return;
    $("aralik-bas").value=iozAyKey()+"-01";
    $("aralik-bit").value=iozAyKey()+"-"+String(new Date(_iozYil,_iozAy+1,0).getDate()).padStart(2,"0");
  }

  function iozAyKey(){
    return _iozYil+"-"+String(_iozAy+1).padStart(2,"0");
  }

  function iozBuAyKey(){
    const d=new Date();
    return d.getFullYear()+"-"+String(d.getMonth()+1).padStart(2,"0");
  }

  function ozetAySecimi(){
    return iozAyKey();
  }

  /** Ileri tarihli islem varsa onun ayina kadar gidilir. */
  function iozAyIleriKapali(){
    var son=_islemler.length?String(_islemler[_islemler.length-1].tarih||"").slice(0,7):"",bu=iozBuAyKey();
    return iozAyKey()>=(son>bu?son:bu);
  }

  function iozAyGeri(){
    _iozAy--;
    if(_iozAy<0){_iozAy=11;_iozYil--;}
    iozAyDegisti();
  }

  /** Ozetten secilen kategori eski aya aittir: secim kalkinca sol liste de yenilenmeli. */
  function iozAyDegisti(){
    /* Liste tek ayi gosteriyorsa ozetle birlikte gider; "Tum Aylar" ve tarih araligi bozulmaz */
    var tekAy=tekAyMi($("filter-ay").value),listeDegisir=tekAy||!!_listeKatFiltre;
    _iozSeciliGrup={gider:null,gelir:null};
    listeKatFiltreTemizle(false);
    if(tekAy)filterAySenkron(iozAyKey());
    renderKategoriOzeti();
    if(listeDegisir)renderList();
  }

  /** Listede ay secilince ozet de o aya gecer. */
  function ozetAyEsle(){
    var ay=$("filter-ay").value;
    if(!tekAyMi(ay)||ay===iozAyKey())return;
    _iozYil=Number(ay.slice(0,4));
    _iozAy=Number(ay.slice(5,7))-1;
    _iozSeciliGrup={gider:null,gelir:null};
  }

  /** Yillik grafikten: liste ve ozet o aya gider. */
  function ayaGit(ay){
    aramaKapat();
    $("filter-type").value=$("filter-grup").value="hepsi";
    listeKatFiltreTemizle(false);
    filterAySenkron(ay);
    ozetAyEsle();
    yillikOzetModalKapat();
    listeVeOzetGuncelle();
  }

  /** Gelir ve giderin onceki aya farki. Ay bitmediyse iki ayin ayni gunleri karsilastirilir. Onceki ay bossa null. */
  function ayKiyas(ay){
    var bu=bugun(),buAy=bu.slice(0,7);
    if(ay>buAy)return null;
    var y=Number(ay.slice(0,4)),m=Number(ay.slice(5,7));
    var once=m===1?(y-1)+"-12":y+"-"+String(m-1).padStart(2,"0");
    var gun=Number(bu.slice(8)),yarim=ay===buAy&&gun<new Date(y,m,0).getDate();
    var s={gun:yarim?gun:0,simdi:toplamBos(),once:toplamBos()},var_=false;
    _islemler.forEach(function(i){
      var a=String(i.tarih||"").slice(0,7);
      if(a!==ay&&a!==once)return;
      if(yarim&&Number(i.tarih.slice(8,10))>gun)return;
      if(a===once)var_=true;
      toplamaEkle(s[a===ay?"simdi":"once"],gorunumKategori(i.kategori),i.tip,tutarSayi(i.tutar));
    });
    return var_?s:null;
  }

  function ayKiyasHtml(ay){
    var k=ayKiyas(ay);
    if(!k)return "";
    var bk=k.simdi.bk||k.once.bk;
    function satir(ad,tip){
      var fark=Math.round((k.simdi[tip]-k.once[tip])*100)/100,iyi=tip==="gider"?fark<0:fark>0;
      var metin=!fark?"Aynı":(fark>0?"▲ +":"▼ -")+para(Math.abs(fark))+(k.once[tip]>0?" (%"+Math.round(Math.abs(fark)/k.once[tip]*100)+")":"");
      return '<div class="ioz-kiyas-satir"><span>'+ad+'</span><span class="ioz-kiyas-once">'+eksili(k.once[tip])+' → '+eksili(k.simdi[tip])+'</span>'+
        '<b class="'+(!fark?"":iyi?"gelir":"gider")+'">'+metin+'</b></div>';
    }
    return '<div class="ioz-oran-kart ioz-kiyas"><div class="ioz-oran-baslik"><span>Geçen aya göre'+(k.gun?" · ilk "+k.gun+" gün":"")+'</span></div>'+
      satir("Gelir","gelir")+satir(bk?"Harcama":"Gider","gider")+(bk?satir("Birikim","birikim"):"")+'</div>';
  }

  function iozAyIleri(){
    if(iozAyIleriKapali())return;
    _iozAy++;
    if(_iozAy>11){_iozAy=0;_iozYil++;}
    iozAyDegisti();
  }

  function iozAyBagla(){
    const g=$("ioz-geri"), i=$("ioz-ileri");
    if(g)g.onclick=iozAyGeri;
    if(i)i.onclick=iozAyIleri;
    const gunBtn=$("ioz-gun-ozet-btn");
    if(gunBtn)gunBtn.onclick=gunlukOzetModalAc;
    const yilBtn=$("ioz-yil-ozet-btn");
    if(yilBtn)yilBtn.onclick=yillikOzetModalAc;
  }

  function gunEtiket(gunKey){
    if(!gunKey)return"";
    const p=gunKey.split("-");
    if(p.length<3)return tarihSaat(gunKey);
    const d=new Date(parseInt(p[0],10),parseInt(p[1],10)-1,parseInt(p[2],10));
    const gunler=["Pazar","Pazartesi","Salı","Çarşamba","Perşembe","Cuma","Cumartesi"];
    return tarihSaat(gunKey)+" · "+gunler[d.getDay()];
  }

  function gunlukOzetVeri(gunKey){
    const kat={};
    let gelir=0,gider=0;
    for(const i of _islemler){
      if(!i.tarih||i.tarih!==gunKey)continue;
      const katAd=gorunumKategori(i.kategori);
      const tut=parseFloat(i.tutar)||0;
      if(!kat[katAd])kat[katAd]={gelir:0,gider:0,adet:0,grup:kategoriGrupAdi(katAd)};
      kat[katAd].adet++;
      if(i.tip==="gelir"){
        gelir+=tut;kat[katAd].gelir+=tut;
      }else{
        gider+=tut;kat[katAd].gider+=tut;
      }
    }
    return {gelir,gider,katListe:katMapListe(kat)};
  }

  function gunlukOzetHtml(gunKey){
    const v=gunlukOzetVeri(gunKey);
    if(!v.katListe.some(function(k){return k.gelir>0||k.gider>0;})){
      return '<div class="ioz-bos">'+esc(gunEtiket(gunKey))+'<br>Bu g&#252;nde i&#351;lem yok.</div>';
    }
    let h='<div class="ioz-gun-etiket">'+esc(gunEtiket(gunKey))+'</div>';
    h+='<div class="ioz-panel-head ioz-gun-mini-head">';
    h+=ozetBarHtml(katToplam(v.katListe))+'</div>';
    h+=ozetGovdeHtml(v.katListe, _iozGunSeciliGrup, {tur:"gun",key:gunKey}, _iozGunSeciliKatIslem);
    return h;
  }

  function iozKatIslemToggle(st, tip, kat){
    if(!st||!tip||!kat)return;
    if(st.tip===tip&&st.kat===kat){st.tip=null;st.kat=null;}
    else{st.tip=tip;st.kat=kat;}
  }

  function iozKatIslemleriBul(katAd, tip, ozetCtx){
    if(!ozetCtx||!ozetCtx.key)return [];
    return _islemler.filter(function(i){
      if(gorunumKategori(i.kategori)!==katAd)return false;
      if(i.tip!==tip)return false;
      if(ozetCtx.tur==="gun")return i.tarih===ozetCtx.key;
      if(ozetCtx.tur==="ay")return i.tarih.startsWith(ozetCtx.key);
      if(ozetCtx.tur==="yil")return i.tarih.startsWith(ozetCtx.key);
      return true;
    }).sort(function(a,b){
      return a.tarih.localeCompare(b.tarih)||(a.olusturma||0)-(b.olusturma||0)||((a.id||0)-(b.id||0));
    });
  }

  function iozIslemZamanEtiket(islem, ozetCtx){
    if(ozetCtx.tur==="gun"&&islem.olusturma){
      try{
        return new Date(islem.olusturma).toLocaleTimeString("tr-TR",{hour:"2-digit",minute:"2-digit"});
      }catch(e){}
    }
    if(ozetCtx.tur==="ay"){
      const p=islem.tarih.split("-");
      if(p.length>=3)return p[2]+"."+p[1];
    }
    return tarihSaat(islem.tarih);
  }

  function iozKatIslemListeHtml(katAd, tip, ozetCtx){
    const liste=iozKatIslemleriBul(katAd, tip, ozetCtx);
    if(!liste.length)return "";
    let h='<div class="ioz-kat-islem-liste">';
    liste.forEach(function(i){
      const bilgi=i.aciklama?esc(i.aciklama):esc(iozKatAdKisa(katAd));
      h+='<button type="button" class="ioz-kat-islem-satir" data-id="'+i.id+'" title="D&#252;zenle">';
      h+='<span class="ioz-kat-islem-zaman">'+esc(iozIslemZamanEtiket(i, ozetCtx))+'</span>';
      h+='<span class="ioz-kat-islem-bilgi">'+bilgi+'</span>';
      h+='<span class="ioz-kat-islem-tutar '+(tip==="gelir"?"gelir":"gider")+'">'+(tip==="gelir"?"+":"-")+para(i.tutar)+'</span>';
      h+='</button>';
    });
    h+='</div>';
    return h;
  }

  function iozGunKatIslemSec(tip, kat){
    iozKatIslemToggle(_iozGunSeciliKatIslem, tip, kat);
    gunlukOzetIcerikGuncelle(false);
  }

  function iozYilKatIslemSec(tip, kat){
    iozKatIslemToggle(_iozYilSeciliKatIslem, tip, kat);
    yillikOzetIcerikGuncelle(false);
  }

  function listeKatFiltreTemizle(rerender){
    _listeKatFiltre=null;
    _iozSeciliKatIslem={tip:null,kat:null};
    guncelleKatFiltreChip();
    if(rerender){
      renderKategoriOzeti();
      renderList();
    }
  }

  function filterAySenkron(ayKey){
    var aySel=$("filter-ay");
    if(!aySel||!ayKey||ayKey==="hepsi")return;
    if(![].some.call(aySel.options,function(o){return o.value===ayKey;})){
      var p=ayKey.split("-");
      var o=document.createElement("option");
      o.value=ayKey;
      o.textContent=AYLAR_TR[parseInt(p[1],10)-1]+" "+p[0];
      aySel.appendChild(o);
    }
    aySel.value=ayKey;
  }

  function guncelleKatFiltreChip(){
    var chip=$("filtre-kat-chip");
    if(!chip)return;
    if(!_listeKatFiltre||!_listeKatFiltre.kat){
      chip.classList.add("hidden");
      chip.innerHTML="";
      return;
    }
    var ad=iozKatAdKisa(_listeKatFiltre.kat);
    var bk=birikimAdi(_listeKatFiltre.kat);
    var tipLbl=!_listeKatFiltre.tip?"Birikim":_listeKatFiltre.tip==="gelir"?"Gelir":"Gider";
    chip.classList.remove("hidden");
    chip.innerHTML='<span class="filtre-kat-chip-txt">'+esc(tipLbl)+': '+esc(ad)+'</span>'+
      (bk?'<button type="button" class="filtre-kat-chip-git" id="filtre-kat-chip-git">Birikimi aç &#8250;</button>':'')+
      '<button type="button" class="filtre-kat-chip-kapat" id="filtre-kat-chip-kapat" title="Filtreyi kaldır" aria-label="Filtreyi kaldır">&#10005;</button>';
    var btn=$("filtre-kat-chip-kapat");
    if(btn)btn.onclick=function(){listeKatFiltreTemizle(true);};
    var git=$("filtre-kat-chip-git");
    if(git)git.onclick=function(){BirikimModule.ac(bk);};
  }

  /** Birikim'den: o kategorinin butun aylardaki islemlerini gosterir. */
  function katGoster(kat){
    aramaKapat();
    $("filter-type").value=$("filter-ay").value=$("filter-grup").value="hepsi";
    listeKatFiltreTemizle(false);
    _listeKatFiltre={tip:null,kat:gorunumKategori(kat)};
    guncelleKatFiltreChip();
    renderKategoriOzeti();
    renderList();
    if(mobilPanelAktifMi())mobilPanelSec("liste");
    window.hkSekmeAc("islemler");
    var l=$("islem-list");if(l)l.scrollTop=l.scrollHeight;
  }

  /** Günü gelen tekrarlayan kayıtları gösterir. */
  function bekleyenGoster(){
    if(mobilPanelAktifMi())mobilPanelSec("liste");
    window.hkSekmeAc("islemler");
    $("tekrar-bekleyen").scrollIntoView({block:"center"});
  }

  function iozAyKatIslemSec(tip, kat){
    iozKatIslemToggle(_iozSeciliKatIslem, tip, kat);
    if(_iozSeciliKatIslem.tip&&_iozSeciliKatIslem.kat){
      _listeKatFiltre={tip:_iozSeciliKatIslem.tip,kat:_iozSeciliKatIslem.kat};
      filterAySenkron(ozetAySecimi());
      aramaKapat();
    }else{
      _listeKatFiltre=null;
    }
    renderKategoriOzeti();
    renderList();
    guncelleKatFiltreChip();
    var liste=$("islem-list");
    if(liste)liste.scrollTop=0;
    if(_listeKatFiltre&&mobilPanelAktifMi())mobilPanelSec("liste");
  }

  function iozGunGrupSec(tip, grup){
    if(!tip||!grup)return;
    var diger=tip==="gelir"?"gider":"gelir";
    if(_iozGunSeciliGrup[tip]===grup){
      _iozGunSeciliGrup[tip]=null;
    }else{
      _iozGunSeciliGrup[tip]=grup;
      _iozGunSeciliGrup[diger]=null;
    }
    _iozGunSeciliKatIslem={tip:null,kat:null};
    gunlukOzetIcerikGuncelle(false);
  }

  function gunlukOzetIcerikGuncelle(resetSecim){
    if(resetSecim!==false){
      _iozGunSeciliGrup={gider:null,gelir:null};
      _iozGunSeciliKatIslem={tip:null,kat:null};
    }
    const inp=$("ioz-gun-tarih");
    const gunKey=(inp&&inp.value)||bugun();
    _iozGunlukTarih=gunKey;
    const el=$("ioz-gun-ozet-icerik");
    if(!el)return;
    el.innerHTML=gunlukOzetHtml(gunKey);
    iozGrafikEtkilesimBagla(el, iozGunGrupSec, iozGunKatIslemSec);
  }

  function gunlukOzetModalAc(){
    const modal=$("modal-gunluk-ozet");
    if(!modal)return;
    const inp=$("ioz-gun-tarih");
    if(inp)inp.value=_iozGunlukTarih||bugun();
    gunlukOzetIcerikGuncelle();
    modal.classList.remove("hidden");
  }

  function gunlukOzetModalKapat(){
    const modal=$("modal-gunluk-ozet");
    if(modal)modal.classList.add("hidden");
  }

  function yillikOzetVeri(yilKey){
    const yil=String(yilKey||"");
    const kat={};
    let gelir=0,gider=0;
    for(const i of _islemler){
      if(!i.tarih||!i.tarih.startsWith(yil))continue;
      const katAd=gorunumKategori(i.kategori);
      const tut=parseFloat(i.tutar)||0;
      if(!kat[katAd])kat[katAd]={gelir:0,gider:0,adet:0,grup:kategoriGrupAdi(katAd)};
      kat[katAd].adet++;
      if(i.tip==="gelir"){
        gelir+=tut;kat[katAd].gelir+=tut;
      }else{
        gider+=tut;kat[katAd].gider+=tut;
      }
    }
    return {gelir,gider,katListe:katMapListe(kat)};
  }

  function yillikOzetYilDoldur(){
    const sel=$("ioz-yil-sec");
    if(!sel)return;
    const ySet={};
    for(const i of _islemler){
      if(i.tarih&&i.tarih.length>=4)ySet[i.tarih.substring(0,4)]=true;
    }
    const yillar=Object.keys(ySet).sort(function(a,b){return b.localeCompare(a);});
    const buYil=String(new Date().getFullYear());
    if(!yillar.length)yillar.push(buYil);
    sel.innerHTML=yillar.map(function(y){return '<option value="'+esc(y)+'">'+esc(y)+'</option>';}).join("");
    const sec=yillar.indexOf(_iozYillikYil)>=0?_iozYillikYil:(yillar.indexOf(buYil)>=0?buYil:yillar[0]);
    sel.value=sec;
    _iozYillikYil=sec;
  }

  /* —— Yillik ozet: 12 ay. Gelir cizginin ustunde, gider altinda: renk ayirt edemeyen de okur. —— */
  function yilAylari(yilKey){
    var l=[],byAy=kategoriOzetiVeri().byAy;
    for(var m=1;m<=12;m++){
      var key=yilKey+"-"+String(m).padStart(2,"0"),t=katToplam(byAy[key]?katMapListe(byAy[key].kat):[]);
      l.push(Object.assign(t,{key:key,ad:AYLAR_TR[m-1]}));
    }
    return l;
  }
  /** Eksenin ust degeri: en buyuk tutarin hemen ustundeki yuvarlak sayi */
  function eksenUst(n){
    var b=Math.pow(10,Math.floor(Math.log10(n))),k=n/b;
    return [1,1.5,2,3,4,5,6,8,10].find(function(x){return k<=x+1e-9;})*b;
  }
  function yilAySecili(aylar){
    if(_iozYilSeciliAy)return _iozYilSeciliAy;
    var dolu=aylar.filter(function(a){return (a.gelir||a.gider||a.bk)&&a.key<=iozBuAyKey();});
    if(!dolu.length)dolu=aylar.filter(function(a){return a.gelir||a.gider||a.bk;});
    return dolu.length?Number(dolu[dolu.length-1].key.slice(5)):1;
  }
  function yilAyDetayHtml(a){
    return '<b>'+a.ad+'</b><span>Gelir '+para(a.gelir)+'</span><span>'+(a.bk?"Harcama ":"Gider ")+para(a.gider)+'</span>'+
      (a.bk?'<span>Birikim '+eksili(a.birikim)+'</span>':'')+'<span>'+(a.bk?"Kalan ":"Net ")+eksili(a.kalan)+'</span>'+
      '<button type="button" class="ioz-yil-git" data-ay="'+a.key+'">Bu aya git ›</button>';
  }
  function yilGrafikHtml(yilKey){
    var aylar=yilAylari(yilKey),enCok=Math.max.apply(null,aylar.map(function(a){return Math.max(a.gelir,a.gider);}));
    if(!(enCok>0))return "";
    var ust=eksenUst(enCok),sec=yilAySecili(aylar),bk=aylar.some(function(a){return a.bk;}),giderAd=bk?"Harcama":"Gider",ek=ust.toLocaleString("tr-TR",{maximumFractionDigits:2});
    function boy(n){return n>0?"max(2px,"+(n/ust*100).toFixed(2)+"%)":"0";}
    return '<div class="ioz-oran-kart ioz-yil-grafik"><div class="ioz-oran-baslik"><span>Aylara göre</span>'+
      '<span class="ioz-yil-lejant"><i class="gelir"></i>Gelir (üstte) <i class="gider"></i>'+giderAd+' (altta)</span></div>'+
      '<div class="ioz-yil-alan"><span class="ioz-yil-eksen">'+ek+'</span><div class="ioz-yil-sutunlar">'+aylar.map(function(a,i){
        return '<button type="button" class="ioz-yil-ay'+(i+1===sec?" active":"")+'" data-ay="'+(i+1)+'" aria-pressed="'+(i+1===sec)+'" aria-label="'+a.ad+": gelir "+para(a.gelir)+", "+giderAd.toLocaleLowerCase("tr")+" "+para(a.gider)+'">'+
          '<span class="ioz-yil-ust"><i class="gelir" style="height:'+boy(a.gelir)+'"></i></span><span class="ioz-yil-alt"><i class="gider" style="height:'+boy(a.gider)+'"></i></span>'+
          '<span class="ioz-yil-ad">'+a.ad.slice(0,3)+'</span></button>';
      }).join("")+'</div><span class="ioz-yil-eksen ioz-yil-eksen-alt">'+ek+'</span></div>'+
      '<div class="ioz-yil-detay" id="ioz-yil-detay" aria-live="polite">'+yilAyDetayHtml(aylar[sec-1])+'</div>'+
      '<details class="ioz-yil-tablo"><summary>Tablo</summary><table><thead><tr><th>Ay</th><th>Gelir</th><th>'+giderAd+'</th>'+(bk?'<th>Birikim</th><th>Kalan</th>':'<th>Net</th>')+'</tr></thead><tbody>'+
      aylar.map(function(a){return '<tr><td>'+a.ad+'</td><td>'+para(a.gelir)+'</td><td>'+para(a.gider)+'</td>'+(bk?'<td>'+eksili(a.birikim)+'</td>':'')+'<td>'+eksili(a.kalan)+'</td></tr>';}).join("")+
      '</tbody></table></details></div>';
  }
  function yilAySec(ay){
    _iozYilSeciliAy=ay;
    document.querySelectorAll(".ioz-yil-ay").forEach(function(b){
      var bu=Number(b.dataset.ay)===ay;
      b.classList.toggle("active",bu);
      b.setAttribute("aria-pressed",bu);
    });
    $("ioz-yil-detay").innerHTML=yilAyDetayHtml(yilAylari(_iozYillikYil)[ay-1]);
  }

  function yillikOzetHtml(yilKey){
    const v=yillikOzetVeri(yilKey);
    if(!v.katListe.some(function(k){return k.gelir>0||k.gider>0;})){
      return '<div class="ioz-bos">'+esc(yilKey)+'<br>Bu y&#305;lda i&#351;lem yok.</div>';
    }
    let h='<div class="ioz-gun-etiket">'+esc(yilKey)+' y&#305;l&#305;</div>';
    h+='<div class="ioz-panel-head ioz-gun-mini-head">';
    h+=ozetBarHtml(katToplam(v.katListe))+'</div>';
    h+=ozetGovdeHtml(v.katListe, _iozYilSeciliGrup, {tur:"yil",key:yilKey}, _iozYilSeciliKatIslem, yilGrafikHtml(yilKey));
    return h;
  }

  function iozYilGrupSec(tip, grup){
    if(!tip||!grup)return;
    var diger=tip==="gelir"?"gider":"gelir";
    if(_iozYilSeciliGrup[tip]===grup){
      _iozYilSeciliGrup[tip]=null;
    }else{
      _iozYilSeciliGrup[tip]=grup;
      _iozYilSeciliGrup[diger]=null;
    }
    _iozYilSeciliKatIslem={tip:null,kat:null};
    yillikOzetIcerikGuncelle(false);
  }

  function yillikOzetIcerikGuncelle(resetSecim){
    if(resetSecim!==false){
      _iozYilSeciliGrup={gider:null,gelir:null};
      _iozYilSeciliKatIslem={tip:null,kat:null};
      _iozYilSeciliAy=0;
    }
    const sel=$("ioz-yil-sec");
    const yilKey=(sel&&sel.value)||String(new Date().getFullYear());
    _iozYillikYil=yilKey;
    const el=$("ioz-yil-ozet-icerik");
    if(!el)return;
    el.innerHTML=yillikOzetHtml(yilKey);
    iozGrafikEtkilesimBagla(el, iozYilGrupSec, iozYilKatIslemSec);
  }

  function yillikOzetModalAc(){
    const modal=$("modal-yillik-ozet");
    if(!modal)return;
    yillikOzetYilDoldur();
    yillikOzetIcerikGuncelle();
    modal.classList.remove("hidden");
  }

  function yillikOzetModalKapat(){
    const modal=$("modal-yillik-ozet");
    if(modal)modal.classList.add("hidden");
  }

  /** Ozet penceresinden acilan islem degisince arkadaki ozet eski kalmasin. */
  function acikOzetleriYenile(){
    if(!$("modal-gunluk-ozet").classList.contains("hidden"))gunlukOzetIcerikGuncelle(false);
    if(!$("modal-yillik-ozet").classList.contains("hidden")){
      yillikOzetYilDoldur();
      yillikOzetIcerikGuncelle(false);
    }
  }

  function iozHeadRender(head, toplam, ayKey){
    if(!head)return;
    const ayLbl=ayEtiket(ayKey);
    head.innerHTML=
      '<div class="islemler-kol-baslik">'+
      '<span class="islemler-kol-ad">Ayl&#305;k &#214;zet</span>'+
      '<div class="islemler-kol-nav">'+
      '<button type="button" class="butce-rapor-btn ioz-ozet-nav-btn" id="ioz-yil-ozet-btn" title="Y&#305;ll&#305;k &#246;zet">Y&#305;ll&#305;k</button>'+
      '<button type="button" class="butce-rapor-btn ioz-ozet-nav-btn" id="ioz-gun-ozet-btn" title="G&#252;nl&#252;k &#246;zet">G&#252;nl&#252;k</button>'+
      '<button type="button" class="butce-ay-btn" id="ioz-geri">&#8249;</button>'+
      '<span class="islemler-kol-ay butce-kol-ay">'+esc(ayLbl)+'</span>'+
      '<button type="button" class="butce-ay-btn" id="ioz-ileri"'+(iozAyIleriKapali()?' disabled':'')+'>&#8250;</button>'+
      '</div></div>'+
      ozetBarHtml(toplam);
    iozAyBagla();
  }

  function kategoriGrupAdi(katTam){
    const d=katTam.indexOf(" - ");
    return d>=0?katTam.slice(0,d).trim():katTam;
  }

  function kategoriOzetiVeri(){
    if(_ozetCache)return _ozetCache;
    const byAy={};
    const byYil={};
    for(const i of _islemler){
      if(!i.tarih||i.tarih.length<7)continue;
      const ay=i.tarih.substring(0,7);
      const yil=i.tarih.substring(0,4);
      const kat=gorunumKategori(i.kategori);
      const tut=parseFloat(i.tutar)||0;
      if(!byAy[ay])byAy[ay]={gelir:0,gider:0,kat:{}};
      if(!byYil[yil])byYil[yil]={gelir:0,gider:0,kat:{}};
      const ayK=byAy[ay].kat;
      const yK=byYil[yil].kat;
      if(!ayK[kat])ayK[kat]={gelir:0,gider:0,adet:0,grup:kategoriGrupAdi(kat)};
      if(!yK[kat])yK[kat]={gelir:0,gider:0,adet:0};
      ayK[kat].adet++;
      yK[kat].adet++;
      if(i.tip==="gelir"){
        byAy[ay].gelir+=tut;byYil[yil].gelir+=tut;
        ayK[kat].gelir+=tut;yK[kat].gelir+=tut;
      }else{
        byAy[ay].gider+=tut;byYil[yil].gider+=tut;
        ayK[kat].gider+=tut;yK[kat].gider+=tut;
      }
    }
    _ozetCache={byAy,byYil};
    return _ozetCache;
  }

  function veriHazirla(){
    _islemler.sort(function(a,b){
      var ta=a&&a.tarih?a.tarih:"";
      var tb=b&&b.tarih?b.tarih:"";
      return ta.localeCompare(tb)||(a.olusturma||0)-(b.olusturma||0)||((a.id||0)-(b.id||0));
    });
    _ozetCache=null;
    _gorunumKatCache={};
  }

  function kolBaslikAyMetni(){
    const filtreAy=$("filter-ay");
    if(tarihAraligi())return "Tarih aralığı";
    if(filtreAy&&filtreAy.value&&filtreAy.value!=="hepsi")return ayEtiket(filtreAy.value);
    return "Tüm aylar";
  }

  function guncelleKolBaslikAy(){
    const txt=kolBaslikAyMetni();
    const sol=$("islem-sol-ay");
    if(sol)sol.textContent=txt;
  }

  function iozKatAdKisa(ad){
    return ad.indexOf(" - ")>=0?ad.slice(ad.indexOf(" - ")+3):ad;
  }

  var IOZ_GIDER_RENK=["#f05454","#e8884a","#f0b840","#c8952a","#8aadcc","#64748b","#a855f7","#94a3b8"];
  var IOZ_GELIR_RENK=["#34c97a","#2dd4bf","#4ade80","#22c55e","#86efac","#64748b","#10b981","#94a3b8"];

  function iozDonutPolar(cx,cy,r,deg){
    var rad=deg*Math.PI/180;
    return {x:cx+r*Math.cos(rad),y:cy+r*Math.sin(rad)};
  }

  function iozDonutSegPath(cx,cy,R,Ri,startDeg,endDeg){
    if(endDeg-startDeg>=359.99){
      return "M "+(cx-R)+" "+cy+" A "+R+" "+R+" 0 1 1 "+(cx+R)+" "+cy+
        " A "+R+" "+R+" 0 1 1 "+(cx-R)+" "+cy+
        " M "+(cx-Ri)+" "+cy+" A "+Ri+" "+Ri+" 0 1 0 "+(cx+Ri)+" "+cy+
        " A "+Ri+" "+Ri+" 0 1 0 "+(cx-Ri)+" "+cy+" Z";
    }
    var large=(endDeg-startDeg)>180?1:0;
    var o1=iozDonutPolar(cx,cy,R,startDeg);
    var o2=iozDonutPolar(cx,cy,R,endDeg);
    var i2=iozDonutPolar(cx,cy,Ri,endDeg);
    var i1=iozDonutPolar(cx,cy,Ri,startDeg);
    return "M "+o1.x+" "+o1.y+
      " A "+R+" "+R+" 0 "+large+" 1 "+o2.x+" "+o2.y+
      " L "+i2.x+" "+i2.y+
      " A "+Ri+" "+Ri+" 0 "+large+" 0 "+i1.x+" "+i1.y+" Z";
  }

  function iozDonutSvgHtml(parcaList, baslik, chartTip){
    var size=132,cx=size/2,cy=size/2,R=size/2-2,Ri=42,acc=0,segs="";
    parcaList.forEach(function(p){
      if(p.pct<=0)return;
      var bas=acc;
      acc+=p.pct;
      var start=bas*3.6-90;
      var end=acc*3.6-90;
      segs+='<path class="ioz-donut-seg" d="'+iozDonutSegPath(cx,cy,R,Ri,start,end)+'" fill="'+p.renk+'" data-ioz-chart-tip="'+(chartTip||"")+'" data-ioz-grup="'+esc(p.ad)+'">';
      segs+='</path>';
    });
    return '<svg class="ioz-donut-svg" viewBox="0 0 '+size+' '+size+'" role="img" aria-label="'+esc(baslik)+' dağılım grafiği">'+segs+'</svg>';
  }

  function iozGrupDagilim(katListe, tip, ayVer, maxParca){
    maxParca=maxParca||6;
    var topRef=tip==="gelir"?(ayVer.gelir||0):(ayVer.gider||0);
    if(topRef<=0)return{toplam:0,parca:[]};
    var renkler=tip==="gelir"?IOZ_GELIR_RENK:IOZ_GIDER_RENK;
    var gruplar={};
    katListe.forEach(function(k){
      var val=tip==="gelir"?k.gelir:k.gider;
      if(val<=0)return;
      var g=k.grup||"Diğer";
      gruplar[g]=(gruplar[g]||0)+val;
    });
    var sirali=Object.keys(gruplar).map(function(g){
      return {ad:g,val:gruplar[g]};
    }).sort(function(a,b){return b.val-a.val;});
    var parca=[],diger=0;
    sirali.forEach(function(row,i){
      if(i<maxParca)parca.push(row);
      else diger+=row.val;
    });
    if(diger>0)parca.push({ad:"Diğer",val:diger});
    parca=parca.map(function(row,i){
      return {
        ad:row.ad,
        val:row.val,
        pct:Math.round((row.val/topRef)*1000)/10,
        renk:renkler[i%renkler.length]
      };
    });
    var topGrupAdlari=parca.filter(function(p){return p.ad!=="Diğer";}).map(function(p){return p.ad;});
    return {toplam:topRef,parca:parca,topGrupAdlari:topGrupAdlari};
  }

  function iozGruplarMapForLegend(filtered, tip, topGrupAdlari){
    var map={};
    filtered.forEach(function(k){
      var val=tip==="gelir"?k.gelir:k.gider;
      if(val<=0)return;
      var g=k.grup||"Diğer";
      if(topGrupAdlari.indexOf(g)<0)g="Diğer";
      if(!map[g])map[g]=[];
      map[g].push(k);
    });
    return map;
  }

  function iozDonutOnlyHtml(tip, dagilim, baslik){
    if(!dagilim.parca.length)return "";
    var h='<div class="ioz-donut-col ioz-donut-'+tip+'">';
    h+='<div class="ioz-donut-wrap" data-ioz-chart-tip="'+tip+'">';
    h+=iozDonutSvgHtml(dagilim.parca, baslik, tip);
    h+='<div class="ioz-donut-ic">';
    h+='<span class="ioz-donut-ic-lbl">'+baslik+'</span>';
    h+='<span class="ioz-donut-ic-val '+(tip==="gelir"?"gelir":"gider")+'">'+(tip==="gelir"?"+":"-")+para(dagilim.toplam)+'</span>';
    h+='</div></div></div>';
    return h;
  }

  function iozGiderOzetLegendHtml(dagilim, seciliGrup, giderAd){
    if(!dagilim.parca.length)return "";
    var h='<ul class="ioz-donut-legend ioz-gider-ozet">';
    h+='<li class="ioz-legend-toplam">';
    h+='<span class="ioz-legend-toplam-lbl">Toplam '+giderAd+'</span>';
    h+='<span class="ioz-legend-toplam-val gider">-'+para(dagilim.toplam)+'</span>';
    h+='</li>';
    dagilim.parca.forEach(function(p){
      var aktif=seciliGrup===p.ad;
      h+='<li><button type="button" class="ioz-legend-btn'+(aktif?" active":"")+'" data-ioz-tip="gider" data-ioz-grup="'+esc(p.ad)+'" aria-pressed="'+(aktif?"true":"false")+'" aria-expanded="'+(aktif?"true":"false")+'">';
      h+='<span class="ioz-legend-satir">';
      h+='<span class="ioz-legend-renk" style="background:'+p.renk+'"></span>';
      h+='<span class="ioz-legend-ad">'+esc(p.ad)+'</span>';
      h+='<span class="ioz-legend-rakam gider">-'+para(p.val)+'</span>';
      h+='<span class="ioz-legend-pct">%'+p.pct.toLocaleString("tr-TR",{minimumFractionDigits:0,maximumFractionDigits:1})+'</span>';
      h+='</span></button></li>';
    });
    h+='</ul>';
    return h;
  }

  function iozGrafikBlokRender(katListe, ayVer, seciliGrup, ozetCtx, seciliKatIslem){
    var gelirListe=katListe.filter(function(k){return k.gelir>0;});
    var giderListe=katListe.filter(function(k){return k.gider>0;});
    gelirListe.sort(function(a,b){return b.gelir-a.gelir;});
    giderListe.sort(function(a,b){return b.gider-a.gider;});
    var gelirDag=gelirListe.length?iozGrupDagilim(gelirListe,"gelir",ayVer,6):{toplam:0,parca:[],topGrupAdlari:[]};
    var giderDag=giderListe.length?iozGrupDagilim(giderListe,"gider",ayVer,6):{toplam:0,parca:[],topGrupAdlari:[]};
    seciliGrup=seciliGrup||_iozSeciliGrup;
    seciliKatIslem=seciliKatIslem||{tip:null,kat:null};
    ozetCtx=ozetCtx||{tur:"ay",key:ozetAySecimi()};
    var seciliGider=seciliGrup.gider;
    var seciliGelir=seciliGrup.gelir;
    var giderAd=ozetCtx.giderAd||"Gider";
    var donem=ozetCtx.tur==="gun"?"Bu günde":ozetCtx.tur==="yil"?"Bu yılda":"Bu ayda";
    var h='<div class="ioz-grafik-blok">';
    h+='<div class="ioz-donut-cift">';
    if(gelirDag.parca.length)h+=iozDonutOnlyHtml("gelir",gelirDag,"Gelir");
    else h+='<div class="ioz-donut-col ioz-donut-bos"><span class="ioz-donut-bos-lbl">Gelir</span><span class="ioz-bos ioz-tip-bos">'+donem+' gelir yok.</span></div>';
    if(giderDag.parca.length)h+=iozDonutOnlyHtml("gider",giderDag,giderAd);
    else h+='<div class="ioz-donut-col ioz-donut-bos"><span class="ioz-donut-bos-lbl">'+giderAd+'</span><span class="ioz-bos ioz-tip-bos">'+donem+' '+giderAd.toLocaleLowerCase("tr")+' yok.</span></div>';
    h+='</div>';
    if(seciliGelir&&gelirDag.parca.length){
      var grupMapG=iozGruplarMapForLegend(gelirListe,"gelir",gelirDag.topGrupAdlari);
      var gListeG=grupMapG[seciliGelir];
      if(gListeG&&gListeG.length){
        h+=iozGrupDetayPanelHtml(seciliGelir,gListeG,"gelir",ayVer.gelir||1, ozetCtx, seciliKatIslem);
      }
    }
    if(giderDag.parca.length){
      h+=iozGiderOzetLegendHtml(giderDag, seciliGider, giderAd);
      if(seciliGider){
        var grupMap=iozGruplarMapForLegend(giderListe,"gider",giderDag.topGrupAdlari);
        var gListe=grupMap[seciliGider];
        if(gListe&&gListe.length){
          h+=iozGrupDetayPanelHtml(seciliGider,gListe,"gider",ayVer.gider||1, ozetCtx, seciliKatIslem);
        }
      }
    }
    h+='</div>';
    return h;
  }

  function iozGrupDetayPanelHtml(grup, gListe, tip, topRef, ozetCtx, seciliKatIslem, birikimMi){
    seciliKatIslem=seciliKatIslem||{tip:null,kat:null};
    var sorted=gListe.slice().sort(function(a,b){
      return tip==="gelir"?b.gelir-a.gelir:b.gider-a.gider;
    });
    var h='<div class="ioz-grup-detay-panel">';
    h+='<div class="ioz-grup-detay-baslik">';
    h+='<span class="ioz-grup-detay-ad">'+esc(grup)+'</span>';
    h+='<span class="ioz-grup-detay-ipucu">'+(birikimMi?para(topRef):'Kapatmak i\u00e7in gruba tekrar dokunun')+'</span>';
    h+='</div>';
    sorted.forEach(function(k){
      var tutVal=tip==="gelir"?k.gelir:k.gider;
      var pct=Math.round((tutVal/topRef)*100);
      var acik=seciliKatIslem.tip===tip&&seciliKatIslem.kat===k.ad;
      h+='<div class="ioz-kat-satir'+(acik?" ioz-kat-satir-acik":"")+'">';
      h+='<div class="ioz-kat-ust">';
      h+='<span class="ioz-kat-ad">'+esc(iozKatAdKisa(k.ad))+'</span>';
      h+='<span class="ioz-kat-ust-sag">';
      h+='<span class="ioz-kat-tutar '+(birikimMi?"birikim":tip==="gelir"?"gelir":"gider")+'">'+(birikimMi?"":tip==="gelir"?"+":"-")+para(tutVal)+'</span>';
      h+='<span class="ioz-kat-pct">%'+pct+'</span>';
      h+='<button type="button" class="ioz-kat-adet-btn'+(acik?" active":"")+'" data-ioz-tip="'+tip+'" data-ioz-kat="'+esc(k.ad)+'">'+iozKatIslemleriBul(k.ad,tip,ozetCtx).length+' i\u015flem</button>';
      h+='</span></div>';
      if(acik)h+=iozKatIslemListeHtml(k.ad, tip, ozetCtx);
      h+='</div>';
    });
    h+='</div>';
    return h;
  }

  function iozGrupSec(tip, grup){
    if(!tip||!grup)return;
    var diger=tip==="gelir"?"gider":"gelir";
    if(_iozSeciliGrup[tip]===grup){
      _iozSeciliGrup[tip]=null;
    }else{
      _iozSeciliGrup[tip]=grup;
      _iozSeciliGrup[diger]=null;
    }
    listeKatFiltreTemizle(false);
    renderKategoriOzeti();
    renderList();
  }

  function iozDonutSegBul(node, root){
    while(node&&node!==root){
      if(node.nodeType===1&&node.classList&&node.classList.contains("ioz-donut-seg"))return node;
      node=node.parentNode;
    }
    return null;
  }

  function iozGrafikEtkilesimBagla(wrap, onGrupSec, onKatIslem){
    if(!wrap)return;
    wrap._iozOnGrupSec=onGrupSec||function(tip,grup){iozGrupSec(tip,grup);};
    wrap._iozOnKatIslem=onKatIslem||function(tip,kat){iozAyKatIslemSec(tip,kat);};
    if(!wrap._iozGrafikClickBound){
      wrap._iozGrafikClickBound=true;
      wrap.addEventListener("click",function(e){
        var islemSatir=e.target.closest(".ioz-kat-islem-satir");
        if(islemSatir){
          e.preventDefault();
          var islemId=parseInt(islemSatir.getAttribute("data-id"),10);
          if(!isNaN(islemId))modalAc(islemId);
          return;
        }
        var adetBtn=e.target.closest(".ioz-kat-adet-btn");
        if(!adetBtn){
          var ust=e.target.closest(".ioz-kat-ust");
          if(ust)adetBtn=ust.querySelector(".ioz-kat-adet-btn");
        }
        if(adetBtn){
          e.preventDefault();
          var kt=adetBtn.getAttribute("data-ioz-tip");
          var ka=adetBtn.getAttribute("data-ioz-kat");
          if(kt&&ka)wrap._iozOnKatIslem(kt,ka);
          return;
        }
        var btn=e.target.closest(".ioz-legend-btn");
        if(btn){
          var tip=btn.getAttribute("data-ioz-tip");
          var grup=btn.getAttribute("data-ioz-grup");
          if(tip&&grup)wrap._iozOnGrupSec(tip,grup);
          return;
        }
        var seg=iozDonutSegBul(e.target,wrap)||(e.target.closest?e.target.closest(".ioz-donut-seg"):null);
        if(seg){
          var st=seg.getAttribute("data-ioz-chart-tip");
          var sg=seg.getAttribute("data-ioz-grup");
          if((st==="gelir"||st==="gider")&&sg)wrap._iozOnGrupSec(st,sg);
        }
      });
    }
    var tipEl=document.getElementById("ioz-cursor-tip");
    if(!tipEl){
      tipEl=document.createElement("div");
      tipEl.id="ioz-cursor-tip";
      tipEl.className="ioz-donut-hover-tip ioz-cursor-tip";
      tipEl.setAttribute("aria-hidden","true");
      document.body.appendChild(tipEl);
    }
    if(wrap._iozGrafikTipBound)return;
    wrap._iozGrafikTipBound=true;
    var activeSeg=null;
    function konumla(e){
      if(!e)return;
      var pad=10;
      tipEl.style.left=(e.clientX+pad)+"px";
      tipEl.style.top=(e.clientY+pad)+"px";
    }
    function segAt(e){
      var hit=document.elementFromPoint(e.clientX,e.clientY);
      if(!hit)return null;
      var seg=iozDonutSegBul(hit,wrap);
      if(seg)return seg;
      if(hit.closest)return hit.closest(".ioz-donut-seg");
      return null;
    }
    function goster(seg,e){
      if(!seg)return;
      var grupAd=seg.getAttribute("data-ioz-grup")||"";
      tipEl.textContent=grupAd;
      tipEl.classList.add("visible");
      konumla(e);
      if(activeSeg!==seg){
        if(activeSeg)activeSeg.classList.remove("ioz-donut-seg-hover");
        activeSeg=seg;
        seg.classList.add("ioz-donut-seg-hover");
      }
    }
    function gizle(){
      tipEl.classList.remove("visible");
      tipEl.textContent="";
      tipEl.style.left="";
      tipEl.style.top="";
      if(activeSeg){activeSeg.classList.remove("ioz-donut-seg-hover");activeSeg=null;}
    }
    wrap.addEventListener("mousemove",function(e){
      var seg=segAt(e);
      if(seg&&wrap.contains(seg)){goster(seg,e);return;}
      if(!e.target.closest||!e.target.closest(".ioz-donut-wrap"))gizle();
    });
    wrap.addEventListener("mouseleave",function(e){
      if(!wrap.contains(e.relatedTarget))gizle();
    });
  }

  function iozOranCubukHtml(ayVer,birikimVar){
    var gelir=ayVer.gelir||0,gider=ayVer.gider||0,top=gelir+gider,ad=birikimVar?"Harcama":"Gider";
    if(top<=0)return "";
    var gPct=Math.round((gelir/top)*1000)/10;
    var dPct=Math.round((gider/top)*1000)/10;
    if(gPct+dPct>100)dPct=Math.max(0,100-gPct);
    var h='<div class="ioz-oran-kart ioz-oran-sade">';
    h+='<div class="ioz-oran-baslik"><span>Gelir / '+ad+' oranı</span><span class="ioz-oran-net '+(gelir>=gider?"gelir":"gider")+'">'+(birikimVar?"Fark ":"Net ")+(gelir>=gider?"+":"-")+para(Math.abs(gelir-gider))+'</span></div>';
    h+='<div class="ioz-oran-etiket"><span class="gelir">Gelir %'+gPct.toLocaleString("tr-TR",{maximumFractionDigits:1})+'</span><span class="gider">'+ad+' %'+dPct.toLocaleString("tr-TR",{maximumFractionDigits:1})+'</span></div>';
    h+='</div>';
    return h;
  }

  function renderKategoriOzeti(){
    const head=$("ioz-panel-head");
    const wrap=$("islem-kat-ozet-scroll");
    if(!wrap)return;
    guncelleKolBaslikAy();
    const {byAy}=_islemler.length?kategoriOzetiVeri():{byAy:{}};
    const ayKey=ozetAySecimi();
    const ayVer=byAy[ayKey]||{gelir:0,gider:0,kat:{}};
    const katListe=katMapListe(ayVer.kat);
    iozHeadRender(head, katToplam(katListe), ayKey);

    if(!_islemler.length){
      wrap.innerHTML='<div class="ioz-bos">Henüz işlem yok.<br>Kategori özetleri burada görünecek.</div>';
      return;
    }

    let h='';

    /* —— Aylik detay: gelir + gider grafikleri tek blok —— */
    if(!katListe.some(function(k){return k.gelir>0||k.gider>0;})){
      h+='<div class="ioz-bos">Bu ayda kategorili i\u015flem yok.</div>';
    }else{
      h+=ozetGovdeHtml(katListe, _iozSeciliGrup, {tur:"ay",key:ayKey}, _iozSeciliKatIslem, ayKiyasHtml(ayKey));
    }

    wrap.innerHTML=h;
    iozGrafikEtkilesimBagla(wrap, null, iozAyKatIslemSec);
  }

  function listeVeOzetGuncelle(){
    var l=$("islem-list");
    var top=l?l.scrollTop:0,imza=_listeImza;
    renderList();
    renderKategoriOzeti();
    l=$("islem-list");
    /* Yalniz son aylar cizildiyse renderList en alta indi */
    if(l&&!(_listeEskiEkle&&imza!==_listeImza))l.scrollTop=Math.min(top,Math.max(0,l.scrollHeight-l.clientHeight));
  }

  async function yukle(opt){
    opt=opt||{};
    if(typeof window._hkIslemlerOnbellekPromise!=="undefined"&&window._hkIslemlerOnbellekPromise){
      try{await window._hkIslemlerOnbellekPromise;}catch(e){}
    }
    if(!opt.zorla&&window._hkIslemlerOnbellek){
      _islemler=window._hkIslemlerOnbellek;
      _kategoriler=window._hkKategorilerOnbellek||[];
    }else{
      var p=await Promise.all([IslemlerDB.getAll(),KategorilerDB.getAll()]);
      _islemler=p[0];
      _kategoriler=p[1];
      window._hkIslemlerOnbellek=_islemler;
      window._hkKategorilerOnbellek=_kategoriler;
    }
    veriHazirla();
    doldurAyFilter();
    doldurGrupFilter();
    renderSummary();
    renderKategoriOzeti();
    acikOzetleriYenile();
    renderHgList("");
    hgTarihTazele();
    var listeOnce=$("islem-list");
    var onceTop=listeOnce?listeOnce.scrollTop:0;
    var onceH=listeOnce?listeOnce.scrollHeight:0;
    var onceCh=listeOnce?listeOnce.clientHeight:0;
    var altaYakin=onceH>0&&(onceH-onceTop-onceCh<56);
    var altaKaydir=!!opt.altaKaydir||!!opt.ilk||altaYakin||onceH===0;
    var token=++_listRenderToken;
    requestAnimationFrame(function(){
      if(token!==_listRenderToken)return;
      if(altaKaydir)_listeImza=null;
      renderList();
      requestAnimationFrame(function(){
        var l=$("islem-list");
        if(!l)return;
        /* Bulut yenilemesi / arka plan yukle: kullanici eski kayitlara bakarken alta ziplatma */
        if(altaKaydir)l.scrollTop=l.scrollHeight;
        else l.scrollTop=Math.min(onceTop,Math.max(0,l.scrollHeight-l.clientHeight));
      });
    });
  }

  function renderSummary(items){
    const t=islemToplam(items||filtreliIslemler()),tumu=$("filter-ay").value==="hepsi";
    /* Tek ayda bu yalniz o ayin farkidir; bakiye devirle birlikte listenin altinda */
    $("total-net-ad").textContent=tumu?"Net Bakiye":t.bk?"Kalan":"Net";
    $("total-gider-ad").textContent=t.bk?"Harcama":"Gider";
    $("total-gelir").textContent=para(t.gelir);
    $("total-gider").textContent=para(t.gider);
    const el=$("total-net");el.textContent=para(t.kalan);
    el.style.color=t.kalan>=0?"var(--green)":"var(--red)";
    const parca=[];
    if(t.koy>0)parca.push("Birikime konan "+para(t.koy)+" TL");
    if(t.cek>0)parca.push("Birikimden çekilen "+para(t.cek)+" TL");
    $("ozet-bk").textContent="🏦 "+parca.join(" · ")+" ›";
    $("ozet-bk").classList.toggle("hidden",!parca.length);
  }

  function islemGrupAdi(islem){
    var katFull = gorunumKategori((islem && islem.kategori) || "");
    if(!katFull)return"";
    const d=katFull.indexOf(" - ");
    if(d>=0)return katFull.slice(0,d).trim();
    var sadeAd=_kategoriler.find(function(k){ return normKatStr(k.ad)===normKatStr(katFull); });
    return sadeAd?sadeAd.grup:"";
  }

  /** Aranan sozcukler: Turkce harf ve buyuk/kucuk farki yok sayilir. */
  function aramaSozcukleri(metin){return hkFoldTr(metin).split(" ").filter(Boolean);}

  /** Her sozcuk kategori/aciklamada gecmeli ya da tutarin/tarihin basiyla eslesmeli. */
  function aramaUyar(islem,sozcukler){
    if(!sozcukler.length)return true;
    var metin=hkFoldTr(gorunumKategori(islem.kategori)+" "+(islem.aciklama||""));
    return sozcukler.every(function(s){
      if(metin.indexOf(s)>=0)return true;
      if(!/^\d[\d.,]*$/.test(s))return false;
      var tutar=para(islem.tutar),tarih=tarihSaat(islem.tarih);
      return tutar.indexOf(s)===0||tutar.replace(/\./g,"").indexOf(s)===0||
        (s.indexOf(".")>0&&(tarih.indexOf(s)===0||tarih.slice(3).indexOf(s)===0));
    });
  }

  function aramaUygula(){
    clearTimeout(_aramaZaman);
    _arama=aramaSozcukleri($("islem-ara").value);
    renderList();
    /* En yeni kayit listenin altinda */
    var l=$("islem-list");if(l)l.scrollTop=l.scrollHeight;
  }

  function aramaKapat(){
    var kutu=$("islem-ara-kutu");
    if(!kutu||kutu.classList.contains("hidden"))return;
    kutu.classList.add("hidden");
    $("islem-ara-ac").setAttribute("aria-expanded","false");
    $("islem-ara").value="";
    aramaUygula();
  }

  function aramaBagla(){
    var ac=$("islem-ara-ac"),inp=$("islem-ara");
    if(!ac||ac._bound)return;
    ac._bound=true;
    ac.addEventListener("click",function(){
      if(!$("islem-ara-kutu").classList.contains("hidden")){aramaKapat();return;}
      $("islem-ara-kutu").classList.remove("hidden");
      ac.setAttribute("aria-expanded","true");
      inp.focus();
    });
    $("islem-ara-kapat").addEventListener("click",aramaKapat);
    inp.addEventListener("input",function(){clearTimeout(_aramaZaman);_aramaZaman=setTimeout(aramaUygula,150);});
    inp.addEventListener("keydown",function(e){
      if(e.key==="Escape")aramaKapat();
      else if(e.key==="Enter"){aramaUygula();inp.blur();}
    });
    $("islem-list").addEventListener("click",function(e){
      if(!e.target.closest("#islem-ara-tumu"))return;
      $("filter-type").value=$("filter-ay").value=$("filter-grup").value="hepsi";
      listeKatFiltreTemizle(false);
      renderKategoriOzeti();
      aramaUygula();
    });
  }

  function filtreAcikMi(){
    return !!_listeKatFiltre||["filter-type","filter-ay","filter-grup"].some(function(id){return $(id).value!=="hepsi";});
  }

  function filtreliIslemler(){
    const tip=$("filter-type").value,ay=$("filter-ay").value,grup=$("filter-grup").value,aralik=tarihAraligi();
    return _islemler.filter(i=>{
      if(tip!=="hepsi"&&i.tip!==tip)return false;
      if(aralik){
        if((aralik.bas||aralik.bit)&&!i.tarih)return false;
        if(aralik.bas&&i.tarih<aralik.bas||aralik.bit&&i.tarih>aralik.bit)return false;
      }else if(ay!=="hepsi"){
        if(!i.tarih||!i.tarih.startsWith(ay))return false;
      }
      if(grup!=="hepsi"){
        const g=islemGrupAdi(i);
        if(g!==grup)return false;
      }
      if(_listeKatFiltre){
        if(_listeKatFiltre.tip&&i.tip!==_listeKatFiltre.tip)return false;
        if(gorunumKategori(i.kategori)!==_listeKatFiltre.kat)return false;
      }
      return aramaUyar(i,_arama);
    });
  }

  function rowHtml(islem,bakiye){
    var katTam=gorunumKategori(islem.kategori);
    var bk=birikimAdi(katTam);
    var katAdi=(bk?"<span class='islem-bk-ikon' title='Birikim'>&#127974;</span>":"")+esc(katTam)+(islem.aciklama?" <span class='islem-aciklama-inline'>* "+esc(islem.aciklama)+"</span>":"");
    return "<div class=\"islem-row "+islem.tip+(bk?" birikim":"")+"\" data-id=\""+islem.id+"\">"+
      "<div class=\"sol-bar\"></div><div class=\"islem-row-left\"><div class=\"islem-kat-adi\">"+katAdi+"</div></div>"+
      "<div class=\"islem-row-right\"><span class=\"islem-tarih-col\">"+tarihSaat(islem.tarih)+"</span>"+
      "<span class=\"islem-tutar-col\">"+(islem.tip==="gider"?"-":"+")+para(islem.tutar)+"</span>"+
      "<span class=\"islem-bakiye-col\">"+para(bakiye||0)+"</span>"+
      "<div class=\"islem-row-actions\"><button type=\"button\" class=\"row-action-btn duzenle\" aria-label=\"Düzenle\">&#9998;</button>"+
      "<button type=\"button\" class=\"row-action-btn sil\" aria-label=\"Sil\">&#10005;</button></div></div></div>";
  }

  function bosListeHtml(){
    if(_arama.length)return '<div class="empty-state"><span class="empty-icon">&#128269;</span><p>Sonuç bulunamadı</p>'+
      (filtreAcikMi()?'<button type="button" class="btn-secondary" id="islem-ara-tumu">Bütün işlemlerde ara</button>':'<span>Başka bir sözcük deneyin</span>')+'</div>';
    if(_islemler.length&&filtreAcikMi())return '<div class="empty-state"><span class="empty-icon">&#128269;</span><p>Bu filtrede işlem yok</p>'+
      '<button type="button" class="btn-secondary" id="islem-ara-tumu">Filtreleri kaldır</button></div>';
    return '<div class="empty-state" id="empty-state"><span class="empty-icon">&#128221;</span><p>Henüz işlem yok</p><span>Aşağıdan hızlı giriş yapın</span></div>';
  }

  /** Yalniz ay ya da tarih araligi secilmisken, ondan onceki butun islemlerin bakiyesi. Oncesi yoksa ya da baska filtre varsa null. */
  function ayDevri(){
    var aralik=tarihAraligi(),bas=aralik?aralik.bas:$("filter-ay").value;
    if(!bas||bas==="hepsi"||_listeKatFiltre||_arama.length||$("filter-type").value!=="hepsi"||$("filter-grup").value!=="hepsi")return null;
    var onceki=_islemler.filter(function(i){return String(i.tarih||"")<bas;});
    return onceki.length?Math.round(onceki.reduce(function(s,i){return s+(i.tip==="gelir"?1:-1)*tutarSayi(i.tutar);},0)*100)/100:null;
  }

  function devirOnce(){return tarihAraligi()?"Önceki günlerden":"Önceki aydan";}

  /** "gelir − harcama − 🏦birikim = kalan" */
  function toplamSatirHtml(t,on){
    function sep(x){return "<span class='"+on+"-sep'>"+x+"</span>";}
    return "<span class='"+on+"-gelir'>"+para(t.gelir)+"</span>"+sep("&#8722;")+"<span class='"+on+"-gider'>"+para(t.gider)+"</span>"+
      (t.bk?sep(t.birikim<0?"+":"&#8722;")+"<span class='islem-top-bk' title='Birikim'>🏦 "+para(Math.abs(t.birikim))+"</span>":"")+
      sep("=")+"<span class='"+(on==="gt"?"gt-val":"ao-net")+"'>"+eksili(t.kalan)+"</span>";
  }

  function renderList(){
    const liste=$("islem-list");
    if(!liste)return;
    const items=filtreliIslemler();
    $("aralik-kutu").classList.toggle("hidden",!tarihAraligi());
    guncelleKolBaslikAy();
    renderSummary(items);
    var sayi=$("islem-ara-sayi");if(sayi)sayi.textContent=_arama.length?items.length+" sonuç":"";
    _listeEskiEkle=null;
    if(!items.length){
      _listeImza=null;
      liste.innerHTML=bosListeHtml();
      return;
    }
    const gruplar={};
    var devir=ayDevri(), gorBak={}, bakiye=devir||0;
    for(var bi=0;bi<items.length;bi++){
      var br=items[bi];
      var tv=tutarSayi(br.tutar);
      bakiye+=br.tip==="gelir"?tv:-tv;
      gorBak[br.id]=bakiye;
    }
    for(var i=0;i<items.length;i++){
      var it=items[i];
      var k=it.tarih&&it.tarih.length>=7?it.tarih.substring(0,7):"0000-00";
      if(!gruplar[k])gruplar[k]=[];
      gruplar[k].push(it);
    }
    var aylar=Object.keys(gruplar);
    function ayHtml(sira){
      const key=aylar[sira],grup=gruplar[key],parts=[];
      const[y,m]=key.split("-");
      var ayBaslik=key==="0000-00"?"Tarihsiz":((AYLAR_TR[parseInt(m,10)-1]||"")+" "+y);
      parts.push("<div class=\"islem-grup-baslik\">"+ayBaslik+"</div>");
      /* aralik birden cok aya yayilabilir: devir yalniz basta */
      if(devir!==null&&sira===0){
        parts.push("<div class=\"islem-devir\"><span>"+devirOnce()+" devir</span><b>"+para(devir)+"</b></div>");
      }
      for(var j=0;j<grup.length;j++){
        var row=grup[j];
        parts.push(rowHtml(row,gorBak[row.id]));
      }
      parts.push("<div class=\"islem-ay-ozet\"><span>"+ayBaslik+":</span>"+toplamSatirHtml(islemToplam(grup),"ao")+"</div>");
      return parts.join("");
    }
    /** son'dan geriye, en az LISTE_PARCA satir tutan ilk ay */
    function geriSay(son){
      for(var n=0;son>0&&n<LISTE_PARCA;)n+=gruplar[aylar[--son]].length;
      return son;
    }
    function eskiDugme(ilk){
      for(var n=0,i=0;i<ilk;i++)n+=gruplar[aylar[i]].length;
      return n?'<button type="button" class="islem-daha" id="islem-daha">Daha eski '+n.toLocaleString("tr-TR")+' işlem</button>':"";
    }
    function aylarHtml(bas,son){
      for(var h=eskiDugme(bas),i=bas;i<son;i++)h+=ayHtml(i);
      return h;
    }
    /* Ayni filtrede yenilenince acilmis aylar acik kalir; filtre degisince sondan baslar */
    var imza=JSON.stringify([$("filter-type").value,$("filter-ay").value,$("filter-grup").value,tarihAraligi(),_listeKatFiltre,_arama]);
    var yeniFiltre=imza!==_listeImza,ilk=yeniFiltre?geriSay(aylar.length):aylar.findIndex(function(k){return k>=_listeBasAy;});
    if(ilk<0)ilk=geriSay(aylar.length);
    _listeImza=imza;
    _listeBasAy=ilk?aylar[ilk]:"";
    var parts=[aylarHtml(ilk,aylar.length)];
    if(aylar.length){
      var genel=islemToplam(items),gNet=genel.kalan;
      if(devir!==null)parts.push("<div class=\"islem-genel-toplam\"><span class=\"gt-lbl\">BAKİYE:</span><span class=\"gt-lbl\">Devir "+para(devir)+"</span><span class=\"gt-sep\">"+(gNet<0?"&#8722;":"+")+"</span><span class=\"gt-lbl\">"+para(Math.abs(gNet))+"</span><span class=\"gt-sep\">=</span><span class=\"gt-val\">"+para(devir+gNet)+"</span></div>");
      else parts.push("<div class=\"islem-genel-toplam\"><span class=\"gt-lbl\">TOPLAM:</span>"+toplamSatirHtml(genel,"gt")+"</div>");
    }
    liste.innerHTML=parts.join("");
    if(!ilk)return;
    if(yeniFiltre)liste.scrollTop=liste.scrollHeight;
    _listeEskiEkle=function(){
      var son=ilk,alttan=liste.scrollHeight-liste.scrollTop,d=$("islem-daha");
      ilk=geriSay(son);
      _listeBasAy=ilk?aylar[ilk]:"";
      if(!ilk)_listeEskiEkle=null;
      if(d)d.remove();
      liste.insertAdjacentHTML("afterbegin",aylarHtml(ilk,son));
      liste.scrollTop=liste.scrollHeight-alttan; /* bakilan satir yerinde kalsin */
    };
  }

  /** Ekrandaki liste, ayni filtreyle */
  async function excelIndir(){
    var items=filtreliIslemler();
    if(!items.length){alert("Listede işlem yok.");return;}
    var ay=$("filter-ay").value,tip=$("filter-type").value,grup=$("filter-grup").value,aralik=tarihAraligi(),devir=ayDevri(),bakiye=devir||0;
    var baslik=[aralik?aralikEtiket(aralik):ay==="hepsi"?"Tüm aylar":ayEtiket(ay)];
    if(tip!=="hepsi")baslik.push(tip==="gelir"?"Gelir":"Gider");
    if(grup!=="hepsi")baslik.push(grup);
    if(_listeKatFiltre)baslik.push(_listeKatFiltre.kat);
    if(_arama.length)baslik.push("Arama: "+$("islem-ara").value.trim());
    var gelir=0,gider=0;
    var satirlar=items.map(function(i){
      var kat=gorunumKategori(i.kategori),t=tutarSayi(i.tutar),g=i.tip==="gelir";
      bakiye+=g?t:-t;
      if(g)gelir+=t;else gider+=t;
      return {tarih:i.tarih,tur:birikimAdi(kat)?"Birikim":g?"Gelir":"Gider",grup:kat.indexOf(" - ")>0?kategoriGrupAdi(kat):"",ad:iozKatAdKisa(kat),
        aciklama:i.aciklama||"",gelir:g?t:null,gider:g?null:t,bakiye:bakiye};
    });
    var top=islemToplam(items);
    try{
      var bytes=await HK_XLSX.build(HK_ISLEM_EXCEL.tanim({
        baslik:baslik.join(" · "),simdi:new Date(),devir:devir,devirOnce:devirOnce(),satirlar:satirlar,
        toplam:{gelir:gelir,gider:gider,net:gelir-gider},birikim:top.bk?top.birikim:null,harcama:top.gider
      }));
      HK_XLSX.download(bytes,"HesapKitap_Islemler_"+(aralik?[aralik.bas,aralik.bit].filter(Boolean).join("_")||"Tum-tarihler":ay==="hepsi"?"Tum-aylar":ay)+".xlsx");
    }catch(e){
      console.error("[Islemler] excel",e);
      alert("Excel dosyası hazırlanamadı.");
    }
  }

  function doldurAyFilter(){
    const sel=$("filter-ay"),prev=sel.value;
    while(sel.options.length>2)sel.remove(2); /* ilk ikisi: Tum Aylar, Tarih araligi */
    const aySet=new Set(_islemler.map(i=>i.tarih&&i.tarih.length>=7?i.tarih.substring(0,7):null).filter(Boolean));
    [...aySet].sort((a,b)=>b.localeCompare(a)).forEach(key=>{
      const[y,m]=key.split("-");
      const o=document.createElement("option");
      o.value=key;o.textContent=AYLAR_TR[parseInt(m)-1]+" "+y;sel.appendChild(o);
    });
    if([...sel.options].some(o=>o.value===prev))sel.value=prev;
    else if(/^\d{4}-\d{2}$/.test(prev))filterAySenkron(prev); /* islemi olmayan ay secili kalabilir */
    else sel.value="hepsi";
  }

  function doldurGrupFilter(){
    const sel=$("filter-grup");if(!sel)return;
    const prev=sel.value;
    sel.innerHTML="";
    const o0=document.createElement("option");o0.value="hepsi";o0.textContent="Tüm Gruplar";sel.appendChild(o0);
    const grups=[...new Set(_kategoriler.map(k=>k.grup).filter(Boolean))].sort((a,b)=>a.localeCompare(b,"tr"));
    grups.forEach(g=>{const o=document.createElement("option");o.value=g;o.textContent=g;sel.appendChild(o);});
    if([...sel.options].some(x=>x.value===prev))sel.value=prev;
    else sel.value="hepsi";
  }

  function klavyeKapat(){
    const ae=document.activeElement;
    if(ae&&typeof ae.blur==="function")ae.blur();
  }

  /** Birikim kategorisi seciliyken dugmeler ne yapacagini soyler. */
  function hgDugmeYaz(){
    var bk=!!birikimAdi(_seciliKat.value);
    $("hg-btn-gelir").textContent=bk?"− Çek":"+ Gelir";
    $("hg-btn-gider").textContent=bk?"+ Koy":"− Gider";
    $("hg-btn-gelir").title=bk?"Birikimden para çek":"";
    $("hg-btn-gider").title=bk?"Birikime para koy":"";
  }

  function hgKatUygula(grup,kat){
    _seciliKat={value:grup+" - "+kat.ad,label:kat.ad,tip:kat.tip};
    const tr=$("hg-kat-trigger");
    if(tr){tr.textContent=kat.ad;tr.classList.add("selected");}
    hgDugmeYaz();
    closeHgDropdown();
    closeHgKatSecModal();
  }

  function renderHgList(arama,listId){
    const liste=$(listId||"hg-kat-list");if(!liste)return;
    liste.innerHTML="";
    const sozcukler=aramaSozcukleri(arama);
    const kats=[..._kategoriler].sort((a,b)=>a.grup.localeCompare(b.grup,"tr")||a.ad.localeCompare(b.ad,"tr"));
    const filtered=kats.filter(function(k){var m=hkFoldTr(k.grup+" "+k.ad);return sozcukler.every(s=>m.includes(s));});
    const secSinif=listId==="hg-kat-sec-list"?"hg-kat-sec-option":"hg-kat-option";
    const grpSinif=listId==="hg-kat-sec-list"?"hg-kat-sec-group-label":"hg-kat-group-label";
    if(!filtered.length){
      const e2=document.createElement("div");e2.className="hg-kat-empty";
      e2.textContent="Sonuç bulunamadı";liste.appendChild(e2);return;
    }
    const mobilSec=listId==="hg-kat-sec-list";
    function bolumEkle(baslik,ks,sonMu){
      const lbl=document.createElement("div");lbl.className=grpSinif;lbl.textContent=baslik;liste.appendChild(lbl);
      for(const k of ks){
        const item=document.createElement(mobilSec?"button":"div");
        if(mobilSec)item.type="button";
        item.className=secSinif+(_seciliKat.value===k.grup+" - "+k.ad?" selected":"");
        /* Son kullanilanlar grubunun disinda durur: ayni adlilar grubuyla ayirt edilir */
        const ad=esc(k.ad)+(sonMu?' <small class="hg-kat-son-grup">'+esc(k.grup)+'</small>':'');
        item.innerHTML=mobilSec?'<span class="hg-kat-sec-ad">'+ad+'</span><span class="hg-kat-sec-tip '+k.tip+'">'+(k.tip==="gelir"?"Gelir":"Gider")+'</span>':'<span>'+ad+'</span>';
        item.addEventListener("click",function(e){e.stopPropagation();hgKatUygula(k.grup,k);});
        liste.appendChild(item);
      }
    }
    const son=sozcukler.length?[]:sonKategoriler();
    if(son.length)bolumEkle("Son kullanılanlar",son,true);
    const gruplar={};
    for(const k of filtered){if(!gruplar[k.grup])gruplar[k.grup]=[];gruplar[k.grup].push(k);}
    for(const[g,ks]of Object.entries(gruplar))bolumEkle(g,ks);
  }

  /** En son girilen islemlerin kategorileri, yeniden eskiye en cok 5. */
  function sonKategoriler(){
    const tablo={},son=[];
    for(const k of _kategoriler)tablo[katTamEtiket(k.grup,k.ad)]=k;
    for(const i of [..._islemler].sort((a,b)=>(b.olusturma||0)-(a.olusturma||0))){
      const k=tablo[gorunumKategori(i.kategori)];
      if(k&&!son.includes(k)&&son.push(k)===5)break;
    }
    return son;
  }

  function renderHgKatSecList(){
    renderHgList($("hg-kat-sec-ara").value,"hg-kat-sec-list");
    $("hg-kat-sec-list").scrollTop=0;
  }

  function openHgKatSecModal(){
    klavyeKapat();
    $("hg-kat-sec-ara").value="";
    const m=$("modal-hg-kat-sec");
    if(m)m.classList.remove("hidden");
    renderHgKatSecList();
  }

  function closeHgKatSecModal(){
    const m=$("modal-hg-kat-sec");
    if(m)m.classList.add("hidden");
  }

  function openHgKatSec(){
    if(mobilPanelAktifMi())openHgKatSecModal();
    else openHgDropdown();
  }

  function toggleHgKatSec(){
    if(mobilPanelAktifMi()){
      const m=$("modal-hg-kat-sec");
      if(m&&!m.classList.contains("hidden"))closeHgKatSecModal();
      else openHgKatSecModal();
    }else toggleHgDropdown();
  }

  function openHgDropdown(){
    $("hg-kat-dropdown").classList.add("open");
    const inp=$("hg-kat-search-inp");
    inp.value="";
    $("hg-kat-search-clear").classList.remove("visible");
    renderHgList("");
    setTimeout(()=>inp.focus(),80);
    // Dışarı tıklayınca kapat — bir kerelik listener
    setTimeout(function(){
      function _kapat(e){
        const w=document.getElementById("hg-kat-wrap");
        if(w && !w.contains(e.target)){
          closeHgDropdown();
          document.removeEventListener("click",_kapat,true);
        }
      }
      document.addEventListener("click",_kapat,true);
    },200);
  }
  function closeHgDropdown(){$("hg-kat-dropdown").classList.remove("open");}
  function toggleHgDropdown(){
    if($("hg-kat-dropdown").classList.contains("open"))closeHgDropdown();
    else openHgDropdown();
  }

  function katYonetimAc(){katTipSec(_katTip);$("modal-kategori").classList.remove("hidden");}
  function katYonetimKapat(){$("modal-kategori").classList.add("hidden");}
  function katTipSec(tip){
    _katTip=tip;
    $("kat-tab-gider").classList.toggle("active",tip==="gider");
    $("kat-tab-gelir").classList.toggle("active",tip==="gelir");
    renderKatListe();doldurGrupSelect(tip);
  }

  function renderKatListe(){
    const wrap=$("kat-liste-wrap");if(!wrap)return;wrap.innerHTML="";
    const kats=_kategoriler.filter(k=>k.tip===_katTip).sort((a,b)=>a.grup.localeCompare(b.grup,"tr")||a.ad.localeCompare(b.ad,"tr"));
    if(!kats.length){
      const bo=document.createElement("div");
      bo.style.cssText="padding:24px;text-align:center;color:var(--text-muted);font-size:13px";
      bo.textContent="Henüz kategori yok";wrap.appendChild(bo);return;
    }
    const gruplar={};
    for(const k of kats){if(!gruplar[k.grup])gruplar[k.grup]=[];gruplar[k.grup].push(k);}
    for(const[g,ks]of Object.entries(gruplar)){
      const baslik=document.createElement("div");baslik.className="kat-grup-baslik";
      baslik.innerHTML=esc(g)+'<button class="kat-grup-duzenle-btn">&#9998;</button>';
      baslik.querySelector(".kat-grup-duzenle-btn").addEventListener("click",()=>grupDuzenleAc(g));
      wrap.appendChild(baslik);
      for(const k of ks){
        const satir=document.createElement("div");satir.className="kat-satir";
        satir.innerHTML='<span class="kat-satir-ad">'+esc(k.ad)+'</span><div class="kat-satir-actions"><button class="kat-satir-btn duzenle">&#9998;</button><button class="kat-satir-btn sil">&#10005;</button></div>';
        satir.querySelector(".duzenle").addEventListener("click",()=>katDuzenleAc(k));
        satir.querySelector(".sil").addEventListener("click",()=>katSilAc(k));
        wrap.appendChild(satir);
      }
    }
  }

  function katDuzenleAc(k){
    _katDuzId=k.id;
    $("inp-duz-grup").value=k.grup;
    $("inp-duz-ad").value=k.ad;
    const aw=$("duz-ad-wrap");if(aw)aw.style.display="";
    const ai=$("inp-duz-ad");if(ai){ai.style.display="";ai.disabled=false;}
    $("modal-kat-duzenle").querySelector(".modal-title").textContent="Kategoriyi Düzenle";
    $("modal-kat-duzenle").classList.remove("hidden");
    katAltModalDurumGuncelle();
    setTimeout(()=>$("inp-duz-ad").focus(),200);
  }
  function grupDuzenleAc(eskiGrup){
    _katDuzId="__GRUP__:"+eskiGrup;
    $("inp-duz-grup").value=eskiGrup;
    const aw=$("duz-ad-wrap");if(aw)aw.style.display="none";
    const ai=$("inp-duz-ad");if(ai)ai.style.display="none";
    $("modal-kat-duzenle").querySelector(".modal-title").textContent="Grup Adını Düzenle";
    $("modal-kat-duzenle").classList.remove("hidden");
    katAltModalDurumGuncelle();
    setTimeout(()=>$("inp-duz-grup").focus(),200);
  }
  function katDuzenleKapatGenel(){
    $("modal-kat-duzenle").classList.add("hidden");_katDuzId=null;
    const aw=$("duz-ad-wrap");if(aw)aw.style.display="";
    const ai=$("inp-duz-ad");if(ai){ai.style.display="";ai.disabled=false;}
    $("modal-kat-duzenle").querySelector(".modal-title").textContent="Kategoriyi Düzenle";
    katAltModalDurumGuncelle();
  }
  /** Yeni ad baska bir kategorinin adiysa onu dondurur: kaydedilirse islemler karisir, geri ayrilamaz. */
  function katCakisan(degisenler,grup,ad){
    for(const k of degisenler){
      const key=katNormKey(grup,ad||k.ad);
      if(katNormKey(k.grup,k.ad)===key)continue; /* yalniz yazim duzeltmesi */
      const c=_kategoriler.find(x=>!degisenler.includes(x)&&katNormKey(x.grup,x.ad)===key);
      if(c)return c;
    }
    return null;
  }
  function katCakismaVar(c){
    if(c)alert("“"+katTamEtiket(c.grup,c.ad)+"” kategorisi zaten var. İşlemler birbirine karışmasın diye değişiklik yapılmadı. Başka bir ad yazın.");
    return !!c;
  }

  async function katDuzenleKaydetGenel(){
    const str=String(_katDuzId||"");
    if(str.startsWith("__GRUP__:")){
      const eg=str.replace("__GRUP__:","");
      const yg=($("inp-duz-grup").value||"").trim().toLocaleUpperCase("tr");
      if(!yg){alert("Grup adı boş olamaz.");return;}
      const gks=_kategoriler.filter(k=>ayniGrupMu(k.grup, eg));
      if(katCakismaVar(katCakisan(gks,yg)))return;
      for(const gk of gks){
        await KategorilerDB.update(Object.assign({},gk,{grup:yg}));
        await islemleriKategoriYenidenEtiketle(gk.grup, gk.ad, yg, gk.ad);
        const ed=katTamEtiket(eg, gk.ad), yd=katTamEtiket(yg, gk.ad);
        if(normKatStr(_seciliKat.value)===normKatStr(ed)||normKatStr(_seciliKat.value)===normKatStr(gorunumKategori(ed))){
          _seciliKat={value:yd,label:gk.ad,tip:gk.tip};
          $("hg-kat-trigger").textContent=gk.ad;
        }
      }
    } else {
      const yg=($("inp-duz-grup").value||"").trim().toLocaleUpperCase("tr");
      const ya=($("inp-duz-ad").value||"").trim();
      if(!yg||!ya){alert("Grup ve kategori adı boş bırakılamaz.");return;}
      const k=_kategoriler.find(x=>x.id===_katDuzId);
      if(!k){alert("Kategori bulunamadı.");return;}
      if(katCakismaVar(katCakisan([k],yg,ya)))return;
      const eskiGrup=k.grup, eskiAd=k.ad;
      await KategorilerDB.update(Object.assign({},k,{grup:yg,ad:ya}));
      await islemleriKategoriYenidenEtiketle(eskiGrup, eskiAd, yg, ya);
      if(eskiAd!==ya&&HKKategori.isBirikimGrup(eskiGrup)&&HKKategori.isBirikimGrup(yg))await BirikimModule.kalemAdDegisti(eskiAd, ya);
      const ed=katTamEtiket(eskiGrup, eskiAd), yd=katTamEtiket(yg, ya);
      if(normKatStr(_seciliKat.value)===normKatStr(ed)||normKatStr(_seciliKat.value)===normKatStr(gorunumKategori(ed))){
        _seciliKat={value:yd,label:ya,tip:k.tip};
        $("hg-kat-trigger").textContent=ya;
      }
    }
    _kategoriler=await KategorilerDB.getAll();
    _islemler=await IslemlerDB.getAll();
    veriHazirla();
    hgDugmeYaz();
    katDuzenleKapatGenel();
    renderKatListe();
    doldurGrupSelect(_katTip);
    doldurGrupFilter();
    renderHgList("");
    renderList();
    renderSummary();
    renderKategoriOzeti();
  }

  function katIslemleri(k){return _islemler.filter(i=>islemKategoriEslesir(i,k.grup,k.ad));}
  function katTekrarSayisi(k){return typeof TekrarModule!=="undefined"?TekrarModule.kategoriSayisi(k.id):0;}

  async function katSilAc(k){
    /* Birikim kategorisinin islemlerde gorunmeyen kayitlari da olabilir */
    const birikimKayit=HKKategori.isBirikimGrup(k.grup)&&typeof BirikimModule!=="undefined"?await BirikimModule.kayitSayisi(k.ad):0;
    _katSilId=k.id;
    const islemler=katIslemleri(k),tekrar=katTekrarSayisi(k);
    const parca=[];
    if(islemler.length)parca.push(islemler.length+" işlem");
    if(tekrar)parca.push(tekrar+" tekrarlayan kayıt");
    if(birikimKayit)parca.push(birikimKayit+" yalnız birikimde duran kayıt");
    $("kat-sil-text").textContent="“"+k.grup+" - "+k.ad+"” silinsin mi?"+(parca.length?" Bu kategoride "+(parca.length>2?parca[0]+", "+parca.slice(1).join(" ve "):parca.join(" ve "))+" var.":"");
    $("kat-sil-tasi").classList.toggle("hidden",!parca.length);
    /* Hem konan hem cekilen varsa birikim disina tasinamaz: cekilen para gider kategorisinde gelir gorunurdu.
       Yalniz birikimde duran kayitlar da baska gruba gecemez. */
    const ikiYon=HKKategori.isBirikimGrup(k.grup)&&(birikimKayit>0||islemler.some(i=>i.tip!==k.tip));
    const gruplar={};
    _kategoriler.filter(x=>x.id!==k.id&&katNormKey(x.grup,x.ad)!==katNormKey(k.grup,k.ad)&&(ikiYon?HKKategori.isBirikimGrup(x.grup):x.tip===k.tip))
      .sort((a,b)=>a.grup.localeCompare(b.grup,"tr")||a.ad.localeCompare(b.ad,"tr")).forEach(x=>(gruplar[x.grup]=gruplar[x.grup]||[]).push(x));
    $("kat-sil-hedef").innerHTML='<option value="">Taşıma, eski adıyla kalsın</option>'+Object.entries(gruplar).map(([ad,l])=>
      '<optgroup label="'+hkEsc(ad)+'">'+l.map(x=>'<option value="'+x.id+'">'+hkEsc(x.ad)+'</option>').join("")+'</optgroup>').join("");
    $("kat-sil-hedef").value="";
    $("modal-kat-sil").classList.remove("hidden");
    katAltModalDurumGuncelle();
  }
  function katSilKapat(){$("modal-kat-sil").classList.add("hidden");_katSilId=null;katAltModalDurumGuncelle();}

  let _katSilMesgul=false;
  async function katSilOnayla(){
    if(!_katSilId||_katSilMesgul)return;
    const silinen=_kategoriler.find(k=>k.id===_katSilId);
    if(!silinen){katSilKapat();return;}
    const hedef=_kategoriler.find(k=>String(k.id)===$("kat-sil-hedef").value);
    const yenile=async()=>{
      _kategoriler=await KategorilerDB.getAll();
      _islemler=await IslemlerDB.getAll();
      veriHazirla();
      renderKatListe();doldurGrupSelect(_katTip);doldurGrupFilter();renderHgList("");renderList();renderKategoriOzeti();
    };
    const yeniTam=hedef?katTamEtiket(hedef.grup,hedef.ad):"",tasinan=[];
    let tekrarGeri=()=>{},birikimGeri=async()=>{};
    const geriAl=async()=>{
      await KategorilerDB.geriEkle(silinen);
      for(const x of tasinan){
        /* Bu arada silinen ya da baska kategoriye alinan isleme dokunulmaz */
        const simdi=await IslemlerDB.getById(x.id);
        if(simdi&&simdi.kategori===yeniTam)await IslemlerDB.update(Object.assign({},simdi,{kategori:x.kategori}));
      }
      tekrarGeri();
      await birikimGeri();
      await yenile();
    };
    _katSilMesgul=true;
    $("kat-sil-onayla").disabled=true;
    try{
      if(hedef){
        for(const i of katIslemleri(silinen)){
          await IslemlerDB.update(Object.assign({},i,{kategori:yeniTam}));
          tasinan.push({id:i.id,kategori:i.kategori});
        }
        if(typeof TekrarModule!=="undefined")tekrarGeri=TekrarModule.kategoriTasi(silinen.id,hedef);
        if(HKKategori.isBirikimGrup(silinen.grup)&&HKKategori.isBirikimGrup(hedef.grup)&&typeof BirikimModule!=="undefined")birikimGeri=await BirikimModule.kalemAdDegisti(silinen.ad,hedef.ad);
      }
      await KategorilerDB.delete(silinen.id);
      hkGeriAlGoster("Kategori silindi"+(tasinan.length?", "+tasinan.length+" işlem taşındı":""),geriAl);
    }catch(e){
      console.error("[Islemler] kategori sil",e);
      alert("Kategori silinemedi. Yeniden deneyin.");
    }finally{_katSilMesgul=false;$("kat-sil-onayla").disabled=false;}
    /* Hizli giriste silinen kategori secili kalmasin */
    if(_seciliKat.value&&HKKategori.normKey(_seciliKat.value)===katNormKey(silinen.grup,silinen.ad)){
      _seciliKat={value:"",label:"",tip:""};
      $("hg-kat-trigger").textContent="Kategori...";
      $("hg-kat-trigger").classList.remove("selected");
      hgDugmeYaz();
    }
    katSilKapat();
    await yenile();
  }

  function doldurGrupSelect(tip){
    const sel=$("sel-kat-grup");if(!sel)return;sel.innerHTML="";
    const gruplar=[...new Set(_kategoriler.filter(k=>k.tip===tip).map(k=>k.grup))].sort((a,b)=>a.localeCompare(b,"tr"));
    gruplar.forEach(g=>{const o=document.createElement("option");o.value=g;o.textContent=g;sel.appendChild(o);});
    const yn=document.createElement("option");yn.value="__YENI__";yn.textContent="+ Yeni grup...";sel.appendChild(yn);
    const yw=$("yeni-grup-wrap");if(yw)yw.style.display="none";
  }
  async function yeniKatKaydet(){
    const sel=$("sel-kat-grup");let grup=sel.value;
    if(grup==="__YENI__"){const yg=($("inp-kat-grup-yeni").value||"").trim().toLocaleUpperCase("tr");if(!yg){alert("Grup adı girin.");return;}grup=yg;}
    const ad=($("inp-kat-ad").value||"").trim();if(!ad){alert("Kategori adı girin.");return;}
    await KategorilerDB.add({tip:_katTip,grup,ad,varsayilan:false});
    $("inp-kat-ad").value="";
    _kategoriler=await KategorilerDB.getAll();
    renderKatListe();doldurGrupSelect(_katTip);renderHgList($("hg-kat-search-inp").value||"");
  }

  function doldurKategoriSelect(tip){
    /* Birikim iki yonlu: gider koyar, gelir ceker */
    const sel=$("sel-kategori"),onceki=sel.value;sel.innerHTML="";
    const kats=_kategoriler.filter(k=>k.tip===tip||HKKategori.isBirikimGrup(k.grup)).sort((a,b)=>a.grup.localeCompare(b.grup,"tr")||a.ad.localeCompare(b.ad,"tr"));
    const gruplar={};
    for(const k of kats){if(!gruplar[k.grup])gruplar[k.grup]=[];gruplar[k.grup].push(k);}
    for(const[g,ks]of Object.entries(gruplar)){
      const og=document.createElement("optgroup");og.label=g;
      for(const k of ks){const o=document.createElement("option");o.value=g+" - "+k.ad;o.textContent=k.ad;og.appendChild(o);}
      sel.appendChild(og);
    }
    if([...sel.options].some(o=>o.value===onceki))sel.value=onceki;
    birikimLinkYaz();
  }

  function birikimLinkYaz(){
    const ad=birikimAdi($("sel-kategori").value),b=$("islem-birikim-ac");
    b.classList.toggle("hidden",!ad);
    b.textContent=(_aktifTip==="gelir"?"Birikimden çekilen para":"Birikime konan para")+" · "+ad+" birikimini aç ›";
  }

  /** Uygulama gece acik kalirsa hizli giris dunun tarihiyle kaydetmesin. Elle secilen baska tarih kalir. */
  function hgTarihTazele(){
    var el=$("hg-tarih");
    if(!el)return;
    var b=bugun();
    if(!el.value||(el.value===_hgGun&&b!==_hgGun))el.value=b;
    _hgGun=b;
  }

  function hgOdakTutar(){
    var el=$("hg-tutar");
    if(!el)return;
    setTimeout(function(){
      try{ el.focus({ preventScroll: true }); }catch(e){ el.focus(); }
      if(typeof el.select==="function")el.select();
    }, 60);
  }

  function hgHata(metin){
    var el=$("hg-hata");
    el.textContent=metin;
    el.classList.toggle("hidden",!metin);
  }

  async function hgKaydet(tip){
    if(_hgMesgul)return;
    const aciklama=$("hg-aciklama").value.trim();
    const tutar=hkTutarOku($("hg-tutar").value);
    if(!(tutar>0)){
      hgHata($("hg-tutar").value.trim()?"Tutar anlaşılmadı. Örnek: 1.500,50":"Tutar yazın.");
      $("hg-tutar").focus();
      return;
    }
    hgHata("");
    if(!_seciliKat.value){openHgKatSec();return;}
    /* Birikim iki yonlu; iade gibi durumlar icin digerleri de sorularak kaydedilebilir */
    if(_seciliKat.tip!==tip&&!birikimAdi(_seciliKat.value)&&
      !confirm("“"+_seciliKat.label+"” bir "+(_seciliKat.tip==="gelir"?"gelir":"gider")+" kategorisi. Yine de "+(tip==="gelir"?"GELİR":"GİDER")+" olarak eklensin mi?"))return;
    _hgMesgul=true;
    try{await hgEkle(tip,aciklama,tutar);}
    catch(e){console.error("[Islemler] hizli giris",e);hgHata("Kaydedilemedi. Yeniden deneyin.");}
    finally{_hgMesgul=false;}
  }

  /** Yeni kayit: ekler, listeyi yeniler, geri alma cubugunu gosterir. */
  async function ekleVeBildir(yeni,katAd,eklendi){
    const no=await IslemlerDB.add(yeni);
    aramaKapat(); /* yeni kayit aramanin disinda kalip gorunmez olmasin */
    if(eklendi)eklendi();
    hkGeriAlGoster("Eklendi: "+(yeni.tip==="gelir"?"+":"-")+para(yeni.tutar)+" "+katAd,async function(){
      await IslemlerDB.delete(no);
      await yukle({altaKaydir:false});
    });
    await yukle({altaKaydir:true});
    if(!filtreliIslemler().some(i=>i.id===no))hgHata("Kayıt eklendi ama açık filtre yüzünden listede görünmüyor.");
  }

  async function hgEkle(tip,aciklama,tutar){
    const katAd=_seciliKat.label;
    hgTarihTazele();
    const _yi={tip,kategori:gorunumKategori(_seciliKat.value),tutar,aciklama,tarih:$("hg-tarih").value};
    await ekleVeBildir(_yi,katAd,function(){$("hg-aciklama").value="";$("hg-tutar").value="";});
    hgOdakTutar();
  }

  async function modalAc(id){
    const islem=_islemler.find(x=>x.id===id);if(!islem)return;
    _duzenleId=id;
    tipSec(islem.tip);
    const sel=$("sel-kategori"),kat=gorunumKategori(islem.kategori);
    sel.value=kat;
    /* Silinmis veya turu degismis kategori kaydederken kaybolmasin */
    if(sel.value!==kat){sel.add(new Option(kat,kat));sel.value=kat;}
    birikimLinkYaz();
    $("inp-tutar").value=para(islem.tutar);$("inp-aciklama").value=islem.aciklama||"";$("inp-tarih").value=islem.tarih;
    $("modal-islem").classList.remove("hidden");
  }
  function modalKapat(){$("modal-islem").classList.add("hidden");_duzenleId=null;}
  function tipSec(tip){_aktifTip=tip;$("btn-gider").classList.toggle("active",tip==="gider");$("btn-gelir").classList.toggle("active",tip==="gelir");doldurKategoriSelect(tip);}
  /** Duzenleme penceresindeki degerler; eksikse uyarir ve null doner. */
  function formOku(){
    const tutar=hkTutarOku($("inp-tutar").value);
    const kategori=gorunumKategori($("sel-kategori").value);
    if(!tutar||tutar<=0){alert("Geçerli tutar girin. Örnek: 1.500,50");return null;}
    if(!kategori){alert("Kategori seçin.");return null;}
    return {tip:_aktifTip,kategori,tutar,aciklama:$("inp-aciklama").value.trim(),tarih:$("inp-tarih").value};
  }
  /** Penceredeki bilgilerle bugune yeni kayit; acik olan islem degismez. */
  async function bugunKopyala(){
    if(_hgMesgul)return;
    const yeni=formOku();
    if(!yeni)return;
    yeni.tarih=bugun();
    _hgMesgul=true;
    try{
      modalKapat();
      await ekleVeBildir(yeni,iozKatAdKisa(yeni.kategori));
    }catch(e){console.error("[Islemler] kopyala",e);alert("Kopyalanamadı. Yeniden deneyin.");}
    finally{_hgMesgul=false;}
  }
  async function kaydet(){
    const islem=formOku();
    if(!islem)return;
    if(!islem.tarih){alert("Tarih seçin.");return;}
    var yeniKayit=!_duzenleId;
    if(_duzenleId){
      islem.id=_duzenleId;
      /* Duzeltmede liste sirasi degismesin: olusturma zaman damgasini koru */
      var eski=_islemler.find(function(x){return x.id===_duzenleId;});
      if(eski&&eski.olusturma!=null)islem.olusturma=eski.olusturma;
      await IslemlerDB.update(islem);
    }
    else await IslemlerDB.add(islem);
    modalKapat();await yukle({altaKaydir:yeniKayit});
  }
  function silModalAc(id){_silId=id;$("modal-sil").classList.remove("hidden");}
  function silModalKapat(){$("modal-sil").classList.add("hidden");_silId=null;}
  async function silOnayla(){
    if(!_silId)return;
    var id=_silId;
    silModalKapat();
    var silinen=await IslemlerDB.getById(id);
    await IslemlerDB.delete(id);
    if(silinen)hkGeriAlGoster("\u0130\u015flem silindi",async function(){
      await IslemlerDB.geriEkle(silinen);
      await yukle({altaKaydir:false});
    });
    await yukle({altaKaydir:false});
  }

  function mobilPanelAktifMi(){
    try{return window.matchMedia("(max-width: 900px)").matches;}catch(e){return false;}
  }

  function mobilPanelSec(panel){
    const split=$("islemler-split");
    const nav=$("islemler-mobil-nav");
    if(!split||!nav)return;
    const p=["liste","ozet","butce"].includes(panel)?panel:"liste";
    split.setAttribute("data-mobil-panel",p);
    nav.querySelectorAll(".islemler-mnav-btn").forEach(function(btn){
      btn.classList.toggle("active",btn.dataset.islemPanel===p);
    });
    if(p==="butce"&&typeof ButceModule!=="undefined")ButceModule.init();
    try{localStorage.setItem("hk-islem-mobil-panel",p);}catch(e){}
  }

  function baglaMobilNav(){
    const nav=$("islemler-mobil-nav");
    if(!nav||nav._bound)return;
    nav._bound=true;
    nav.querySelectorAll(".islemler-mnav-btn").forEach(function(btn){
      btn.addEventListener("click",function(){
        mobilPanelSec(btn.dataset.islemPanel||"liste");
      });
    });
    let saved="liste";
    try{saved=localStorage.getItem("hk-islem-mobil-panel")||"liste";}catch(e){}
    if(!["liste","ozet","butce"].includes(saved))saved="liste";
    mobilPanelSec(mobilPanelAktifMi()?saved:"liste");
    let mq;
    try{mq=window.matchMedia("(max-width: 900px)");}catch(e){return;}
    const onMq=function(){
      if(mq.matches){
        let s="liste";
        try{s=localStorage.getItem("hk-islem-mobil-panel")||"liste";}catch(e){}
        mobilPanelSec(s);
      }else if($("islemler-split"))$("islemler-split").setAttribute("data-mobil-panel","liste");
    };
    if(mq.addEventListener)mq.addEventListener("change",onMq);
    else if(mq.addListener)mq.addListener(onMq);
  }

  function baglaEventler(){
    if(_baglandi)return;
    _baglandi=true;
    baglaMobilNav();
    $("hg-btn-gelir").addEventListener("click",()=>hgKaydet("gelir"));
    $("hg-btn-gider").addEventListener("click",()=>hgKaydet("gider"));
    $("hg-tutar").addEventListener("keydown",e=>{
      if(e.key!=="Enter")return;
      e.preventDefault();
      hgKaydet(_seciliKat.tip==="gelir"?"gelir":"gider");
    });
    document.addEventListener("visibilitychange",function(){if(!document.hidden)hgTarihTazele();});
    document.querySelector(".hizli-giris").addEventListener("focusin",hgTarihTazele);
    document.querySelector(".hizli-giris").addEventListener("input",()=>hgHata(""));
    $("hg-kat-sec-ara").addEventListener("input",renderHgKatSecList);
    $("hg-kat-trigger").addEventListener("click",e=>{e.stopPropagation();toggleHgKatSec();});
    const hgKatSecClose=$("hg-kat-sec-close");
    if(hgKatSecClose)hgKatSecClose.addEventListener("click",closeHgKatSecModal);
    const hgKatSecModal=$("modal-hg-kat-sec");
    if(hgKatSecModal)hgKatSecModal.addEventListener("click",e=>{if(e.target===hgKatSecModal)closeHgKatSecModal();});
    $("hg-kat-search-inp").addEventListener("input",function(){
      const q=this.value;
      $("hg-kat-search-clear").classList.toggle("visible",q.length>0);
      renderHgList(q);
    });
    $("hg-kat-search-inp").addEventListener("keydown",e=>{if(e.key==="Escape")closeHgDropdown();e.stopPropagation();});
    $("hg-kat-search-clear").addEventListener("click",e=>{
      e.stopPropagation();
      $("hg-kat-search-inp").value="";
      $("hg-kat-search-clear").classList.remove("visible");
      renderHgList("");$("hg-kat-search-inp").focus();
    });
    $("hg-kat-dropdown").addEventListener("click",e=>e.stopPropagation());
    document.addEventListener("click",function(e){
      if(mobilPanelAktifMi())return;
      const dd=$("hg-kat-dropdown");
      const wrap=$("hg-kat-wrap");
      if(!dd||!dd.classList.contains("open"))return;
      if(wrap&&wrap.contains(e.target))return;
      closeHgDropdown();
    });
    function manuelFiltreDegisti(){
      listeKatFiltreTemizle(false);
      ozetAyEsle();
      listeVeOzetGuncelle();
      guncelleKatFiltreChip();
    }
    $("filter-type").addEventListener("change",manuelFiltreDegisti);
    $("filter-ay").addEventListener("change",function(){
      if($("filter-ay").value==="aralik")aralikVarsayilan();
      manuelFiltreDegisti();
    });
    $("aralik-bas").addEventListener("change",manuelFiltreDegisti);
    $("aralik-bit").addEventListener("change",manuelFiltreDegisti);
    $("aralik-kapat").addEventListener("click",function(){$("filter-ay").value="hepsi";manuelFiltreDegisti();});
    $("filter-grup").addEventListener("change",manuelFiltreDegisti);
    function ayNavGit(yon){
      var sel=$("filter-ay");
      if(!sel)return;
      var aylar=[];
      for(var i=0;i<sel.options.length;i++){
        var v=sel.options[i].value;
        if(tekAyMi(v))aylar.push(v);
      }
      aylar.sort();
      if(!aylar.length)return;
      var cur=sel.value, idx=aylar.indexOf(cur), hedef;
      if(cur==="hepsi"||idx<0){
        if(yon<0)hedef=aylar[aylar.length-1];
        else return;
      }else{
        var n=idx+yon;
        if(n>=aylar.length)hedef="hepsi";
        else if(n<0)return;
        else hedef=aylar[n];
      }
      if(!hedef||hedef===cur)return;
      sel.value=hedef;
      manuelFiltreDegisti();
    }
    var ayOnce=$("ay-nav-prev"), aySonra=$("ay-nav-next");
    if(ayOnce)ayOnce.addEventListener("click",function(){ayNavGit(-1);});
    if(aySonra)aySonra.addEventListener("click",function(){ayNavGit(1);});
    var islemListe=$("islem-list");
    if(islemListe&&!islemListe._hkDelegasyon){
      islemListe._hkDelegasyon=true;
      islemListe.addEventListener("scroll",function(){if(_listeEskiEkle&&islemListe.scrollTop<400)_listeEskiEkle();},{passive:true});
      islemListe.addEventListener("click",function(e){
        if(e.target.closest("#islem-daha")){if(_listeEskiEkle)_listeEskiEkle();return;}
        /* Satirin kendisi de duzenlemeyi acar: telefonda satir dugmeleri yok */
        var btn=e.target.closest(".row-action-btn"),row=e.target.closest(".islem-row");
        if(!row)return;
        var id=parseInt(row.getAttribute("data-id"),10);
        if(isNaN(id))return;
        if(btn&&btn.classList.contains("sil"))silModalAc(id);
        else modalAc(id);
      });
    }
    aramaBagla();
    $("islem-excel").addEventListener("click",excelIndir);
    $("btn-yeni-kat-bar").addEventListener("click",katYonetimAc);
    $("kat-close").addEventListener("click",katYonetimKapat);
    $("modal-kategori").addEventListener("click",e=>{
      if(katAltModalAcikMi())return;
      if(e.target===$("modal-kategori"))katYonetimKapat();
    });
    $("kat-tab-gider").addEventListener("click",()=>katTipSec("gider"));
    $("kat-tab-gelir").addEventListener("click",()=>katTipSec("gelir"));
    $("kat-kaydet").addEventListener("click",yeniKatKaydet);
    $("inp-kat-ad").addEventListener("keydown",e=>{if(e.key==="Enter")yeniKatKaydet();});
    $("sel-kat-grup").addEventListener("change",function(){
      const w=$("yeni-grup-wrap");
      if(this.value==="__YENI__"){w.style.display="flex";setTimeout(()=>$("inp-kat-grup-yeni").focus(),100);}
      else w.style.display="none";
    });
    $("kat-duz-close").addEventListener("click",katDuzenleKapatGenel);
    $("kat-duz-iptal").addEventListener("click",katDuzenleKapatGenel);
    $("kat-duz-kaydet").addEventListener("click",katDuzenleKaydetGenel);
    var duzModal=$("modal-kat-duzenle");
    if(duzModal){
      var duzBox=duzModal.querySelector(".modal-box");
      if(duzBox){
        duzBox.addEventListener("click",e=>e.stopPropagation());
        duzBox.addEventListener("touchstart",e=>e.stopPropagation(),{passive:true});
      }
    }
    [$("inp-duz-grup"),$("inp-duz-ad")].forEach(el=>{
      if(!el)return;
      el.addEventListener("keydown",e=>{
        if(e.key==="Enter"){e.preventDefault();katDuzenleKaydetGenel();}
        e.stopPropagation();
      });
    });
    $("kat-sil-close").addEventListener("click",katSilKapat);
    $("kat-sil-iptal").addEventListener("click",katSilKapat);
    $("kat-sil-onayla").addEventListener("click",katSilOnayla);
    $("modal-kat-sil").addEventListener("click",e=>{if(e.target===$("modal-kat-sil"))katSilKapat();});
    $("modal-close").addEventListener("click",modalKapat);
    $("btn-iptal").addEventListener("click",modalKapat);
    $("btn-kaydet").addEventListener("click",kaydet);
    $("btn-islem-kopyala").addEventListener("click",bugunKopyala);
    $("btn-islem-sil").addEventListener("click",()=>{const id=_duzenleId;modalKapat();silModalAc(id);});
    $("sel-kategori").addEventListener("change",birikimLinkYaz);
    $("islem-birikim-ac").addEventListener("click",()=>{const ad=birikimAdi($("sel-kategori").value);modalKapat();gunlukOzetModalKapat();yillikOzetModalKapat();BirikimModule.ac(ad);});
    $("ozet-bk").addEventListener("click",()=>window.hkSekmeAc("birikim"));
    $("btn-gider").addEventListener("click",()=>tipSec("gider"));
    $("btn-gelir").addEventListener("click",()=>tipSec("gelir"));
    $("modal-islem").addEventListener("click",e=>{if(e.target===$("modal-islem"))modalKapat();});
    [$("inp-tutar"),$("inp-aciklama"),$("inp-tarih")].forEach(el=>el&&el.addEventListener("keydown",e=>{if(e.key==="Enter")kaydet();}));
    $("sil-close").addEventListener("click",silModalKapat);
    $("sil-iptal").addEventListener("click",silModalKapat);
    $("sil-onayla").addEventListener("click",silOnayla);
    $("modal-sil").addEventListener("click",e=>{if(e.target===$("modal-sil"))silModalKapat();});
    const gunModal=$("modal-gunluk-ozet");
    if(gunModal){
      $("ioz-gun-ozet-kapat")&&$("ioz-gun-ozet-kapat").addEventListener("click",gunlukOzetModalKapat);
      $("ioz-gun-bugun")&&$("ioz-gun-bugun").addEventListener("click",function(){
        const inp=$("ioz-gun-tarih");
        if(inp)inp.value=bugun();
        gunlukOzetIcerikGuncelle();
      });
      $("ioz-gun-tarih")&&$("ioz-gun-tarih").addEventListener("change",gunlukOzetIcerikGuncelle);
      gunModal.addEventListener("click",e=>{if(e.target===gunModal)gunlukOzetModalKapat();});
      const gunBox=gunModal.querySelector(".modal-box");
      if(gunBox)gunBox.addEventListener("click",e=>e.stopPropagation());
    }
    const yilModal=$("modal-yillik-ozet");
    if(yilModal){
      $("ioz-yil-ozet-kapat")&&$("ioz-yil-ozet-kapat").addEventListener("click",yillikOzetModalKapat);
      $("ioz-yil-bu")&&$("ioz-yil-bu").addEventListener("click",function(){
        const sel=$("ioz-yil-sec");
        if(sel)sel.value=String(new Date().getFullYear());
        yillikOzetIcerikGuncelle();
      });
      $("ioz-yil-sec")&&$("ioz-yil-sec").addEventListener("change",yillikOzetIcerikGuncelle);
      const yilIc=$("ioz-yil-ozet-icerik");
      yilIc.addEventListener("click",e=>{
        const git=e.target.closest(".ioz-yil-git"),ay=e.target.closest(".ioz-yil-ay");
        if(git)ayaGit(git.dataset.ay);
        else if(ay)yilAySec(Number(ay.dataset.ay));
      });
      yilIc.addEventListener("mouseover",e=>{
        const ay=e.target.closest(".ioz-yil-ay");
        if(ay&&!ay.classList.contains("active"))yilAySec(Number(ay.dataset.ay));
      });
      yilModal.addEventListener("click",e=>{if(e.target===yilModal)yillikOzetModalKapat();});
      const yilBox=yilModal.querySelector(".modal-box");
      if(yilBox)yilBox.addEventListener("click",e=>e.stopPropagation());
    }
  }

  var _initPromise=null;
  async function init(){
    if(_initPromise)return _initPromise;
    _initPromise=(async function(){
      baglaEventler();
      await yukle({ilk:true});
    })().catch(function(e){
      _initPromise=null;
      throw e;
    });
    return _initPromise;
  }
  return{init,yukle,duzenle:modalAc,katGoster,bekleyenGoster};
})();
