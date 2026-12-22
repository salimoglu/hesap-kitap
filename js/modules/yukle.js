/* yukle.js - ButceModule + KrediModule + Altin + Vefa + Muhtac */
function hkEsc(v){return String(v==null?"":v).replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;").replace(/'/g,"&#39;");}
function hkBugun(){var d=new Date();return d.getFullYear()+"-"+String(d.getMonth()+1).padStart(2,"0")+"-"+String(d.getDate()).padStart(2,"0");}
/** RTDB dizi gibi duran nesneyi metin listesine cevirir. */
function hkMetinDizisi(v){
  var ham;
  if(Array.isArray(v))ham=v;
  else if(typeof v==="string")ham=v?[v]:[];
  else if(v&&typeof v==="object"){
    ham=Object.keys(v).sort(function(a,b){
      var na=Number(a),nb=Number(b);
      if(isFinite(na)&&isFinite(nb))return na-nb;
      return String(a).localeCompare(String(b));
    }).map(function(k){return v[k];});
  }else ham=[];
  var out=[];
  for(var i=0;i<ham.length;i++){
    if(typeof ham[i]==="string"&&ham[i])out.push(ham[i]);
  }
  return out;
}
/** Taksit tutarlarini kurus artigi son taksitte kalacak sekilde boler. */
function hkTaksitPaylari(toplam,adet){
  var n=Math.max(1,parseInt(adet,10)||1);
  var kurus=Math.round((Number(toplam)||0)*100);
  if(!isFinite(kurus))kurus=0;
  var baz=Math.floor(kurus/n);
  var kalan=kurus-baz*n;
  var out=[];
  for(var i=0;i<n;i++)out.push((baz+(i===n-1?kalan:0))/100);
  return out;
}
/** Abonelik tutarını aylık ve yıllık karşılığıyla döndürür. Kart borcuna eklenmez. */
function hkAbonelikDonusum(tutar, periyot){
  var t=Number(tutar);
  if(!isFinite(t)||t<0)t=0;
  var yillik=periyot==="yillik";
  return {periyot:yillik?"yillik":"aylik", girilen:t, aylik:yillik?t/12:t, yillik:yillik?t:t*12};
}
function hkAbonelikToplam(liste){
  var aylik=0,yillik=0,i,d;
  liste=liste||[];
  for(i=0;i<liste.length;i++){
    if(!liste[i])continue;
    d=hkAbonelikDonusum(liste[i].tutar,liste[i].periyot);
    aylik+=d.aylik;
    yillik+=d.yillik;
  }
  return {aylik:aylik,yillik:yillik};
}
function vfKonumFiltreId(filtre){
  if(filtre==="el"||filtre==="elimde")return "elimde";
  if(filtre==="borc")return "borc";
  return "hepsi";
}

/* ===== BUTCE MODULE ===== */
var ButceModule=(function(){
var $=function(id){return document.getElementById(id);};
var AYLAR=["Ocak","Subat","Mart","Nisan","Mayis","Haziran","Temmuz","Agustos","Eylul","Ekim","Kasim","Aralik"];
var _ay=new Date().getMonth(),_yil=new Date().getFullYear(),_veri={};
var _gizli={gelir:[],zorunlu:[],istege:[],yatirim:[]};
var _ekstra={gelir:[],zorunlu:[],istege:[],yatirim:[]};
var _sira={gelir:[],zorunlu:[],istege:[],yatirim:[]};
var _btSatirBolum=null,_btSatirKaydediliyor=false,_butceSablonKirli=false,_btKokBagli=false,_btModalBagli=false;
var _butceVeriKirli=false,_butceYukleSeq=0;
var _esle={},_esleModalSatir=null,_gercek=null,_gkIslem=[],_gkKat=[],_gkUid="",_gkZaman=null;
var YAPI=[
  {b:"gelir",t:"GELİR",s:[
    {id:"maas",l:"MAAŞ"},{id:"ek_gelir",l:"EK GELİR"},{id:"diger_gelir",l:"DİĞER GELİR"},
    {id:"toplam_gelir",l:"TOPLAM GELİR",h:true,bolumToplam:"gelir"},
    {id:"hedef_bir",l:"HEDEF BİRİKİM %40",h:true,fn:function(){return Math.round(gelirTaban()*0.40);}},
    {id:"zekat_tah",l:"ZEKAT TAHMİNİ %2.5",h:true,fn:function(){return Math.round(gelirTaban()*0.025);}},
  ]},
  {b:"zorunlu",t:"ZORUNLU GİDERLER",s:[
    {id:"mutfak",l:"MUTFAK"},{id:"kira",l:"KİRA"},{id:"faturalar",l:"FATURALAR"},
    {id:"abonelikler",l:"ABONELİKLER"},{id:"saglik",l:"SAĞLIK"},
    {id:"arac_bakim",l:"ARAÇ BAKIM"},{id:"arac_sig",l:"ARAÇ SİGORTA"},
    {id:"arac_muay",l:"ARAÇ MUAYENE"},{id:"arac_mtv",l:"ARAÇ MTV"},{id:"mazot",l:"YAKIT"},
    {id:"z_top",l:"TOPLAM",h:true,bolumToplam:"zorunlu"},
  ]},
  {b:"istege",t:"İSTEĞE BAĞLI",s:[
    {id:"eglence",l:"EĞLENCE/YEMEK"},{id:"cocuk",l:"ÇOCUK"},{id:"giyim",l:"GİYİM"},
    {id:"kk_ev",l:"KREDİ KARTİ"},{id:"diger",l:"DİĞER"},
    {id:"i_top",l:"TOPLAM",h:true,bolumToplam:"istege"},
  ]},
  {b:"yatirim",t:"YATIRIM / BİRİKİM",s:[
    {id:"bes",l:"BES"},{id:"fon",l:"FON/YATIRIM"},{id:"altin",l:"ALTIN"},
    {id:"nakit",l:"NAKİT BİRİKİM"},{id:"diger_birikim",l:"DİĞER BİRİKİM"},
    {id:"y_top",l:"TOPLAM",h:true,bolumToplam:"yatirim"},
  ]},
];
function bolumKeys(){return["gelir","zorunlu","istege","yatirim"];}
function sablonInit(){
  bolumKeys().forEach(function(k){
    if(!_gizli[k])_gizli[k]=[];
    if(!_ekstra[k])_ekstra[k]=[];
    if(!_sira[k])_sira[k]=[];
    bolumSiraSenk(k);
  });
}
function bolumYapi(bKey){
  for(var i=0;i<YAPI.length;i++){if(YAPI[i].b===bKey)return YAPI[i];}
  return null;
}
function bolumSablonSatirlari(bKey){
  var bolum=bolumYapi(bKey);
  if(!bolum)return[];
  return bolum.s.filter(function(s){return !s.h&&s.l!=="TOPLAM"&&!satirGizliMi(bKey,s.id);});
}
function bolumVarsayilanSira(bKey){
  var ids=bolumSablonSatirlari(bKey).map(function(s){return s.id;});
  ekstraSirala(bKey);
  (_ekstra[bKey]||[]).forEach(function(x){if(x&&x.id&&ids.indexOf(x.id)<0)ids.push(x.id);});
  return ids;
}
function bolumSiraSenk(bKey){
  if(!_sira[bKey])_sira[bKey]=[];
  var def=bolumVarsayilanSira(bKey);
  var cur=_sira[bKey].filter(function(id){return def.indexOf(id)>=0;});
  def.forEach(function(id){if(cur.indexOf(id)<0)cur.push(id);});
  _sira[bKey]=cur;
}
function bolumSiraList(bKey){
  bolumSiraSenk(bKey);
  return _sira[bKey].slice();
}
function satirMeta(bolum,id){
  var bolumObj=bolumYapi(bolum);
  if(bolumObj){
    for(var j=0;j<bolumObj.s.length;j++){
      var s=bolumObj.s[j];
      if(s.id===id&&!s.h&&s.l!=="TOPLAM")return {id:id,label:s.l,ozel:false};
    }
  }
  var e=(_ekstra[bolum]||[]).find(function(x){return x.id===id;});
  if(e)return {id:e.id,label:e.label,ozel:true};
  return null;
}
function bolumHesapSatirlari(bKey){
  var bolum=bolumYapi(bKey);
  if(!bolum)return[];
  return bolum.s.filter(function(s){return s.h&&s.l!=="TOPLAM";});
}
function bolumTopSatir(bKey){
  var bolum=bolumYapi(bKey);
  if(!bolum)return null;
  for(var j=0;j<bolum.s.length;j++){if(bolum.s[j].l==="TOPLAM")return bolum.s[j];}
  return null;
}
function bolumSiraTasi(bolum,srcId,dstId){
  if(!bolum||!srcId||!dstId||srcId===dstId)return;
  bolumSiraSenk(bolum);
  var list=_sira[bolum];
  var si=list.indexOf(srcId),di=list.indexOf(dstId);
  if(si<0||di<0)return;
  var rem=list.splice(si,1)[0];
  list.splice(di,0,rem);
}
function bolumSatirHtml(bolum,id,g){
  var meta=satirMeta(bolum,id);
  if(!meta)return "";
  var v=_veri[id]||0;
  var h='<tr class="bt-satir bt-satir-tas" data-id="'+id+'" data-bolum="'+bolum+'">';
  h+='<td class="bt-col-sira"><button type="button" class="bt-drag-handle" title="Basılı tutup sürükleyin" aria-label="Satırı taşı">&#8942;</button></td>';
  h+='<td class="bt-col-label">'+hkEsc(meta.label)+'</td>';
  h+='<td class="bt-col-tutar"><input type="number" class="bt-input" data-id="'+id+'" value="'+(v||"")+'" placeholder="0" min="0" step="0.01" inputmode="decimal"/></td>';
  h+='<td class="bt-col-pct" data-pct="'+id+'">'+bpct(v,g)+'</td>';
  h+='<td class="bt-col-aksiyon"><button type="button" class="bt-sil-btn" data-bolum="'+bolum+'" data-id="'+id+'" title="Satırı kaldır">&#10005;</button></td></tr>';
  return h;
}
function bolumBaslik(bKey){
  for(var i=0;i<YAPI.length;i++){if(YAPI[i].b===bKey)return YAPI[i].t;}
  return bKey;
}
function sablonKaydetVeSenk(){
  _butceSablonKirli=true;
  butceCacheYaz();
  return bsablonKaydet().finally(function(){_butceSablonKirli=false;});
}
function satirGizliMi(bolum,id){
  return (_gizli[bolum]||[]).indexOf(id)>=0;
}
function sablonSatirIdMi(bolum,id){
  for(var i=0;i<YAPI.length;i++){
    if(YAPI[i].b!==bolum)continue;
    for(var j=0;j<YAPI[i].s.length;j++){
      var s=YAPI[i].s[j];
      if(s.id===id&&!s.h&&s.l!=="TOPLAM")return true;
    }
  }
  return false;
}
function bolumSatirIds(bKey){
  sablonInit();
  return bolumSiraList(bKey);
}
function bolumToplam(d,bKey){
  return bolumSatirIds(bKey).reduce(function(s,k){return s+(d[k]||0);},0);
}
function bpara(n){return Number(n||0).toLocaleString("tr-TR",{minimumFractionDigits:2,maximumFractionDigits:2});}
function bpct(n,t){if(!t)return"0,00";return((n/t)*100).toLocaleString("tr-TR",{minimumFractionDigits:2,maximumFractionDigits:2});}
function uid(){return "o"+Date.now()+"_"+Math.random().toString(36).substr(2,5);}
function hesapla(){
  YAPI.forEach(function(b){
    b.s.forEach(function(s){
      if(!s.h)return;
      if(s.bolumToplam)_veri[s.id]=bolumToplam(_veri,s.bolumToplam);
      else if(s.fn)_veri[s.id]=s.fn(_veri);
    });
  });
}
function gelirTaban(){return bolumToplam(_veri,"gelir");}
function ekstraSirala(bolum){
  var list=_ekstra[bolum]||[];
  list.forEach(function(s,i){if(s.sira==null)s.sira=i+1;});
  list.sort(function(a,b){return (a.sira||0)-(b.sira||0);});
}
function harcanan(){return(_veri.z_top||0)+(_veri.i_top||0)+(_veri.y_top||0);}
function butceCacheKey(){return hkYerelAnahtar("hk-butce-"+_yil+"_"+(_ay+1));}
function butceYerelden(){
  sablonInit();
  try{
    var raw=localStorage.getItem(butceCacheKey());
    if(!raw)return;
    var c=JSON.parse(raw);
    if(c.veri&&typeof c.veri==="object")_veri=c.veri;
    if(c.gizli)_gizli=c.gizli;
    if(c.ekstra)_ekstra=c.ekstra;
    if(c.sira)_sira=c.sira;
    if(c.esle)_esle=esleListe(c.esle);
    sablonInit();
  }catch(e){}
}
function butceCacheYaz(){
  try{
    localStorage.setItem(butceCacheKey(),JSON.stringify({veri:_veri,gizli:_gizli,ekstra:_ekstra,sira:_sira,esle:_esle}));
  }catch(e){}
}
async function bsablonYukle(){
  sablonInit();
  if(typeof window._fbDb==="undefined"||!window._fbDb)return;
  if(_butceSablonKirli)return;
  try{
    var d=(await fbRtdbOku("butce_sablon"))||{};
    if(_butceSablonKirli)return;
    if(d.gizli)_gizli=d.gizli;
    if(d.ekstra)_ekstra=d.ekstra;
    if(d.sira)_sira=d.sira;
    sablonInit();
    butceCacheYaz();
  }catch(e){}
}
async function bsablonKaydet(){
  if(typeof window._fbDb==="undefined"||!window._fbDb)return;
  try{await fbRtdbRef("butce_sablon").set({gizli:_gizli,ekstra:_ekstra,sira:_sira});butceCacheYaz();}catch(e){}
}
function ozeldenEkstrayaTasi(ozel){
  var migrated=false;
  bolumKeys().forEach(function(k){
    (ozel[k]||[]).forEach(function(row){
      if(!row||!row.id)return;
      var dup=(_ekstra[k]||[]).some(function(x){return x.id===row.id;});
      if(!dup){
        _ekstra[k].push({id:row.id,label:row.label||row.ad||"SATIR",sira:row.sira||(_ekstra[k].length+1)});
        migrated=true;
      }
    });
  });
  return migrated;
}
async function byukle(){
  var seq=++_butceYukleSeq;
  var y=_yil,a=_ay;
  var key="butce_"+y+"_"+(a+1);
  if(typeof window._fbDb==="undefined"||!window._fbDb)return;
  try{
    var d=(await fbRtdbOku(key))||{};
    if(seq!==_butceYukleSeq||y!==_yil||a!==_ay||_butceVeriKirli)return;
    _veri=d.veri||{};
    if(d.ozel&&ozeldenEkstrayaTasi(d.ozel))await bsablonKaydet();
    butceCacheYaz();
  }catch(e){}
}
async function bkaydet(){
  var key="butce_"+_yil+"_"+(_ay+1);
  if(typeof window._fbDb==="undefined"||!window._fbDb)return;
  try{await fbRtdbRef(key).set({veri:_veri});butceCacheYaz();}catch(e){}
}
function btSatirModalAc(bolum){
  _btSatirBolum=bolum;
  btModalBagla();
  var baslik=$("bt-satir-modal-baslik");
  var hint=$("bt-satir-modal-hint");
  if(baslik)baslik.textContent="Yeni Satır Ekle";
  if(hint)hint.textContent=bolumBaslik(bolum)+" bölümüne yeni bir kategori satırı ekleyin.";
  var modal=$("modal-bt-satir");
  var inp=$("bt-satir-ad");
  if(modal)modal.classList.remove("hidden");
  if(inp){inp.value="";setTimeout(function(){inp.focus();},80);}
}
function btSatirModalKapat(){
  _btSatirBolum=null;
  var modal=$("modal-bt-satir");
  if(modal)modal.classList.add("hidden");
}
function satirEkleKaydet(){
  if(!_btSatirBolum||_btSatirKaydediliyor)return;
  var inp=$("bt-satir-ad");
  var label=inp?(inp.value||"").trim():"";
  if(!label){if(inp)inp.focus();return;}
  _btSatirKaydediliyor=true;
  var bolum=_btSatirBolum;
  btSatirModalKapat();
  sablonInit();
  var list=_ekstra[bolum]||[];
  var id=uid();
  list.push({id:id,label:label.toUpperCase()});
  _veri[id]=0;
  bolumSiraSenk(bolum);
  sablonKaydetVeSenk();
  bkaydet();
  brender();
  _btSatirKaydediliyor=false;
}
function satirSil(bolum,id){
  if(!confirm("Bu satırı kaldırmak istiyor musunuz?"))return;
  sablonInit();
  var ekSatir=(_ekstra[bolum]||[]).find(function(s){return s.id===id;}),sira=_sira[bolum].indexOf(id),tutar=_veri[id];
  hkGeriAlGoster("Satır kaldırıldı",function(){
    sablonInit();
    _gizli[bolum]=_gizli[bolum].filter(function(x){return x!==id;});
    if(ekSatir)hkGeriKoy(_ekstra[bolum],ekSatir,-1);
    _sira[bolum]=_sira[bolum].filter(function(x){return x!==id;});
    _sira[bolum].splice(sira<0?_sira[bolum].length:sira,0,id);
    if(tutar!==undefined)_veri[id]=tutar;
    hesapla();
    sablonKaydetVeSenk();bkaydet();brender();
  });
  if(sablonSatirIdMi(bolum,id)){
    if(_gizli[bolum].indexOf(id)<0)_gizli[bolum].push(id);
  }else{
    _ekstra[bolum]=(_ekstra[bolum]||[]).filter(function(s){return s.id!==id;});
  }
  if(_sira[bolum])_sira[bolum]=_sira[bolum].filter(function(rid){return rid!==id;});
  delete _veri[id];
  hesapla();
  sablonKaydetVeSenk();bkaydet();brender();
}
function butceRaporSatirlari(){
  hesapla();
  var g=gelirTaban(),hr=harcanan(),kalan=g-hr;
  var list=[];
  YAPI.forEach(function(bolum){
    list.push({tip:"bolum",bolum:bolum.t,kategori:bolum.t,tutar:null,pay:null});
    bolumSiraList(bolum.b).forEach(function(id){
      var meta=satirMeta(bolum.b,id);
      if(!meta)return;
      var v=_veri[id]||0;
      list.push({tip:"kalem",bolum:bolum.t,kategori:meta.label,tutar:v,pay:g?v/g:0});
    });
    bolumHesapSatirlari(bolum.b).forEach(function(s){
      var v=_veri[s.id]||0;
      list.push({tip:"hesap",bolum:bolum.t,kategori:s.l,tutar:v,pay:g?v/g:0});
    });
    var top=bolumTopSatir(bolum.b);
    if(top){
      var v=_veri[top.id]||0;
      list.push({tip:"toplam",bolum:bolum.t,kategori:top.l,tutar:v,pay:g?v/g:0});
    }
  });
  list.push({tip:"bolum",bolum:"SONUÇ",kategori:"SONUÇ",tutar:null,pay:null});
  list.push({tip:"harcanan",bolum:"SONUÇ",kategori:"PLANLANAN GİDER",tutar:hr,pay:g?hr/g:0});
  list.push({tip:kalan>=0?"kalan":"kalan-neg",bolum:"SONUÇ",kategori:"PLANA GÖRE KALAN",tutar:kalan,pay:g?kalan/g:0});
  return {satirlar:list,gelir:g,harcanan:hr,kalan:kalan};
}
/* —— Gerceklesen: islemlerden hesaplanir, buluta yazilmaz; yalniz kategori eslestirmesi (butce_esle) saklanir —— */
function gkSatirlar(){
  var l=[];
  bolumKeys().forEach(function(b){
    bolumSatirIds(b).forEach(function(id){
      var m=satirMeta(b,id);
      if(m&&!satirGizliMi(b,id))l.push({id:id,label:m.label,bolum:b,ozel:m.ozel});
    });
  });
  return l;
}
function gkHesapla(){
  _gercek=HK_BUTCE.dagit(_gkIslem,_gkKat,_esle,gkSatirlar(),_yil+"-"+String(_ay+1).padStart(2,"0"));
}
async function gkOku(){
  var uid=hkYerelUid();
  try{
    var p=await Promise.all([IslemlerDB.getAll(),KategorilerDB.getAll()]);
    if(hkYerelUid()!==uid)return;
    _gkIslem=p[0];_gkKat=p[1];_gkUid=uid;
  }catch(e){return;}
  gkYenile();
}
/** Yazilmakta olan tutar kutulari bozulmasin diye tablo yeniden cizilmez. */
function gkYenile(){
  gkHesapla();gkCiz();
  if(_esleModalSatir!==null)esleCiz();
}
function gkOkuErtele(){clearTimeout(_gkZaman);_gkZaman=setTimeout(gkOku,150);}
function gkMetin(bolum,plan,ger){
  var gelir=bolum==="gelir",ad=gelir?"Gelen":(bolum==="yatirim"?"Ayrılan":"Harcanan");
  var fark=Math.round((plan-ger)*100)/100,sag="",durum="";
  if(!plan)sag="plan yok";
  else if(fark>0)sag="Kalan "+bpara(fark);
  else if(fark===0)sag="Tamam";
  else{sag=bpara(-fark)+(bolum==="gelir"||bolum==="yatirim"?" fazla":" aşıldı");durum=bolum==="gelir"||bolum==="yatirim"?"":" bt-gk-asim";}
  var oran=plan?Math.min(100,ger/plan*100):0;
  return '<span class="bt-gk-yazi"><span>'+ad+' <b>'+bpara(ger)+'</b></span><span class="bt-gk-sag'+durum+'">'+sag+'</span></span>'+
    (plan?'<span class="bt-gk-cubuk"><span class="'+(durum?"bt-gk-dolu-asim":"bt-gk-dolu")+'" style="width:'+oran.toFixed(1)+'%"></span></span>':'');
}
function gkSatirHtml(bolum,id){
  return '<tr class="bt-gk-row hidden" data-gk="'+hkEsc(id)+'" data-bolum="'+bolum+'"><td colspan="5"><button type="button" class="bt-gk-btn" title="Hangi kategoriler sayıldı?"></button></td></tr>';
}
function gkCiz(){
  if(!_gercek)return;
  document.querySelectorAll("#butce-container .bt-gk-row").forEach(function(tr){
    var id=tr.dataset.gk,b=tr.dataset.bolum,plan=_veri[id]||0,ger=_gercek.satir[id]||0;
    tr.classList.toggle("hidden",!plan&&!ger);
    tr.querySelector("button").innerHTML=gkMetin(b,plan,ger);
  });
  var plan=harcanan(),kalan=Math.round((plan-_gercek.gider)*100)/100;
  function yaz(id,v){var e=$(id);if(e)e.textContent=bpara(v);}
  yaz("bt-gk-gelir",_gercek.gelir);yaz("bt-gk-gider",_gercek.gider);yaz("bt-gk-net",_gercek.gelir-_gercek.gider);
  yaz("bt-head-gercek",_gercek.gider);yaz("bt-head-kalan",kalan);
  var k=$("bt-head-kalan");if(k)k.className="ozet-val "+(kalan>=0?"net":"gider");
  var d=$("bt-gk-disi");if(d){d.classList.toggle("hidden",!_gercek.disi);yaz("bt-gk-disi-tutar",_gercek.disi);}
}
function esleListe(v){
  var o={};
  Object.keys(v||{}).forEach(function(k){var x=v[k];if(x&&x.id!=null&&x.satir)o[x.id]={id:x.id,satir:String(x.satir)};});
  return o;
}
async function esleYukle(){
  if(!window._fbDb)return;
  try{_esle=esleListe(await fbRtdbOku("butce_esle"));butceCacheYaz();}catch(e){}
}
/** satirId "": butun kategoriler */
function esleAc(satirId){
  _esleModalSatir=satirId||"";
  esleCiz();
  $("modal-bt-esle").classList.remove("hidden");
}
function esleKapat(){_esleModalSatir=null;$("modal-bt-esle").classList.add("hidden");}
function esleCiz(){
  if(!_gercek)gkHesapla();
  var satirlar=gkSatirlar(),secili=satirlar.find(function(s){return s.id===_esleModalSatir;});
  if(!secili)_esleModalSatir="";
  $("bt-esle-baslik").textContent=secili?secili.label:"Kategori eşleştirme";
  $("bt-esle-tumu").classList.toggle("hidden",!secili);
  function ad(id){var s=satirlar.find(function(x){return x.id===id;});return s?s.label:"yok";}
  var h="",grup=null;
  _gercek.kategoriler.filter(function(k){
    if(k.id===null&&!k.tutar)return false;
    return !secili||k.satir===secili.id;
  }).sort(function(a,b){
    return (a.tip===b.tip?0:a.tip==="gelir"?1:-1)||a.grup.localeCompare(b.grup,"tr")||a.ad.localeCompare(b.ad,"tr");
  }).forEach(function(k){
    var g=k.tip+k.grup;
    if(g!==grup){h+='<div class="bt-esle-grup">'+hkEsc(k.grup||"DİĞER")+'</div>';grup=g;}
    h+='<div class="bt-esle-satir"><span class="bt-esle-ad">'+hkEsc(k.ad)+(k.tutar?'<b>'+bpara(k.tutar)+'</b>':'')+'</span>';
    if(k.id===null)h+='<span class="bt-esle-sabit">silinmiş kategori</span>';
    else{
      h+='<select class="field-input" data-kat="'+hkEsc(k.id)+'" aria-label="'+hkEsc(k.ad)+' hangi satıra sayılsın">';
      h+='<option value="">Otomatik ('+hkEsc(ad(k.otoSatir))+')</option>';
      bolumKeys().forEach(function(b){
        if((b==="gelir")!==(k.tip==="gelir"))return;
        h+='<optgroup label="'+hkEsc(bolumBaslik(b))+'">';
        satirlar.forEach(function(s){if(s.bolum===b)h+='<option value="'+hkEsc(s.id)+'"'+(k.sec===s.id?" selected":"")+'>'+hkEsc(s.label)+'</option>';});
        h+='</optgroup>';
      });
      h+='<option value="'+HK_BUTCE.SAYMA+'"'+(k.sec===HK_BUTCE.SAYMA?" selected":"")+'>Satırlara sayma</option></select>';
    }
    h+='</div>';
  });
  $("bt-esle-liste").innerHTML=h||'<p class="bt-satir-modal-hint">Bu satıra sayılan kategori yok.</p>';
}
function esleDegisti(sel){
  var id=sel.dataset.kat;
  if(sel.value)_esle[id]={id:id,satir:sel.value};
  else delete _esle[id];
  butceCacheYaz();
  if(window._fbDb)Promise.resolve(fbRtdbRef("butce_esle").set(_esle)).catch(function(){});
  /* Satir penceresinde kategori hemen kaybolmasin: liste yeniden cizilmez */
  gkHesapla();gkCiz();
}
function gkBagla(){
  var m=$("modal-bt-esle");
  $("bt-esle-kapat").addEventListener("click",esleKapat);
  $("bt-esle-tamam").addEventListener("click",esleKapat);
  $("bt-esle-tumu").addEventListener("click",function(){_esleModalSatir="";esleCiz();$("bt-esle-liste").scrollTop=0;});
  m.addEventListener("click",function(e){if(e.target===m)esleKapat();});
  $("bt-esle-liste").addEventListener("change",function(e){if(e.target.dataset.kat)esleDegisti(e.target);});
  window.addEventListener("hk-islemler-degisti",gkOkuErtele);
  window.addEventListener("hk-kategoriler-degisti",gkOkuErtele);
}
function butceExcelStilleri(){
  return {
    numFmts:[
      {id:164,code:'#,##0.00" ₺"'},
      {id:165,code:"0.00%"}
    ],
    fonts:[
      {sz:11,name:"Calibri",color:"FF1F2933"},
      {sz:16,name:"Calibri",color:"FF1B365D",bold:1},
      {sz:12,name:"Calibri",color:"FF6B5420",bold:1},
      {sz:9,name:"Calibri",color:"FF5B6B7A"},
      {sz:10,name:"Calibri",color:"FF0F1923",bold:1},
      {sz:10,name:"Calibri",color:"FF1F2933"},
      {sz:10,name:"Calibri",color:"FF3D4F5F",italic:1},
      {sz:10,name:"Calibri",color:"FFFFFFFF",bold:1},
      {sz:10,name:"Calibri",color:"FFB42318",bold:1},
      {sz:10,name:"Calibri",color:"FF067647",bold:1},
      {sz:11,name:"Calibri",color:"FF0F1923",bold:1},
      {sz:9,name:"Calibri",color:"FFFFFFFF",bold:1},
      {sz:11,name:"Calibri",color:"FF1B365D",bold:1},
      {sz:9,name:"Calibri",color:"FF3D4F5F",bold:1}
    ],
    fills:[
      {none:true},{gray125:true},
      {fg:"FFF7F4EC"},{fg:"FF1B365D"},{fg:"FFC9A227"},
      {fg:"FFF7F5EF"},{fg:"FFEEF3F8"},{fg:"FFE8E0C8"},
      {fg:"FFFDECEC"},{fg:"FFE7F8EF"},{fg:"FFF4ECD8"},
      {fg:"FFF3EFE4"},{fg:"FFFBF9F4"},{fg:"FFF4F0E6"}
    ],
    borders:[
      {},
      {style:"thin",color:"FFD5C7A3"},
      {style:"thin",color:"FF8A7340"}
    ],
    xfs:[
      {font:0,fill:0,border:0},
      {font:1,fill:2,border:0,align:{h:"left",v:"center"}},
      {font:2,fill:2,border:0,align:{h:"left",v:"center"}},
      {font:3,fill:2,border:0,align:{h:"left",v:"center"}},
      {font:4,fill:10,border:1,align:{h:"left",v:"center"}},
      {font:10,fill:10,border:1,numFmt:164,align:{h:"right",v:"center"}},
      {font:9,fill:9,border:1,numFmt:164,align:{h:"right",v:"center"}},
      {font:8,fill:8,border:1,numFmt:164,align:{h:"right",v:"center"}},
      {font:4,fill:10,border:1,numFmt:165,align:{h:"right",v:"center"}},
      {font:11,fill:3,border:2,align:{h:"center",v:"center"}},
      {font:7,fill:4,border:2,align:{h:"left",v:"center"}},
      {font:5,fill:0,border:1,align:{h:"left",v:"center",indent:1}},
      {font:5,fill:0,border:1,numFmt:164,align:{h:"right",v:"center"}},
      {font:5,fill:0,border:1,numFmt:165,align:{h:"right",v:"center"}},
      {font:5,fill:5,border:1,align:{h:"left",v:"center",indent:1}},
      {font:5,fill:5,border:1,numFmt:164,align:{h:"right",v:"center"}},
      {font:5,fill:5,border:1,numFmt:165,align:{h:"right",v:"center"}},
      {font:6,fill:6,border:1,align:{h:"left",v:"center",indent:1}},
      {font:6,fill:6,border:1,numFmt:164,align:{h:"right",v:"center"}},
      {font:6,fill:6,border:1,numFmt:165,align:{h:"right",v:"center"}},
      {font:10,fill:7,border:2,align:{h:"left",v:"center"}},
      {font:10,fill:7,border:2,numFmt:164,align:{h:"right",v:"center"}},
      {font:10,fill:7,border:2,numFmt:165,align:{h:"right",v:"center"}},
      {font:8,fill:8,border:1,align:{h:"left",v:"center"}},
      {font:8,fill:8,border:1,numFmt:164,align:{h:"right",v:"center"}},
      {font:8,fill:8,border:1,numFmt:165,align:{h:"right",v:"center"}},
      {font:9,fill:9,border:1,align:{h:"left",v:"center"}},
      {font:9,fill:9,border:1,numFmt:164,align:{h:"right",v:"center"}},
      {font:9,fill:9,border:1,numFmt:165,align:{h:"right",v:"center"}},
      {font:4,fill:0,border:0,align:{h:"left",v:"center"}},
      {font:7,fill:3,border:1,align:{h:"left",v:"center"}},
      {font:5,fill:0,border:1,align:{h:"left",v:"center"}},
      {font:5,fill:0,border:1,numFmt:164,align:{h:"right",v:"center"}},
      {font:5,fill:0,border:1,numFmt:165,align:{h:"right",v:"center"}},
      {font:12,fill:11,border:1,align:{h:"left",v:"center"}},
      {font:13,fill:13,border:1,align:{h:"left",v:"center"}},
      {font:5,fill:12,border:1,align:{h:"left",v:"center",indent:1}},
      {font:5,fill:12,border:1,numFmt:164,align:{h:"right",v:"center"}},
      {font:5,fill:12,border:1,numFmt:165,align:{h:"right",v:"center"}},
      {font:5,fill:0,border:1,align:{h:"left",v:"center",indent:1}},
      {font:5,fill:0,border:1,numFmt:164,align:{h:"right",v:"center"}},
      {font:5,fill:0,border:1,numFmt:165,align:{h:"right",v:"center"}},
      {font:4,fill:13,border:2,align:{h:"left",v:"center"}},
      {font:10,fill:13,border:2,numFmt:164,align:{h:"right",v:"center"}},
      {font:4,fill:13,border:2,numFmt:165,align:{h:"right",v:"center"}},
      {font:6,fill:12,border:1,align:{h:"left",v:"center",indent:1}}
    ]
  };
}
async function butceEkKartVerisi(){
  var bosBes={kayitlar:[],toplam:0},bosKk={kartlar:[],toplam:0};
  var bes=bosBes,kk=bosKk;
  try{
    if(typeof BirikimModule!=="undefined"&&typeof BirikimModule.besRaporGetir==="function"){
      bes=(await BirikimModule.besRaporGetir())||bosBes;
    }
  }catch(e){bes=bosBes;}
  try{
    if(typeof KrediModule!=="undefined"&&typeof KrediModule.ayBorcRapor==="function"){
      kk=(await KrediModule.ayBorcRapor(_yil,_ay))||bosKk;
    }
  }catch(e2){kk=bosKk;}
  if(!bes.kayitlar)bes.kayitlar=[];
  if(!kk.kartlar)kk.kartlar=[];
  return{bes:bes,kk:kk};
}
function butceExcelDosyasi(ek){
  if(typeof HK_XLSX==="undefined"){return Promise.resolve();}
  ek=ek||{bes:{kayitlar:[],toplam:0},kk:{kartlar:[],toplam:0}};
  var rapor=butceRaporSatirlari();
  var AY_TR=["Ocak","Şubat","Mart","Nisan","Mayıs","Haziran","Temmuz","Ağustos","Eylül","Ekim","Kasım","Aralık"];
  var donem=AY_TR[_ay]+" "+_yil;
  var simdi=new Date();
  var tarih=simdi.toLocaleString("tr-TR",{day:"2-digit",month:"2-digit",year:"numeric",hour:"2-digit",minute:"2-digit"});
  var S={
    title:1,sub:2,meta:3,
    ozetL:4,ozetN:5,ozetPos:6,ozetNeg:7,ozetP:8,
    head:9,sec:10,
    kalem:11,kalemN:12,kalemP:13,
    alt:14,altN:15,altP:16,
    hesap:17,hesapN:18,hesapP:19,
    top:20,topN:21,topP:22,
    harc:23,harcN:24,harcP:25,
    kal:26,kalN:27,kalP:28,
    ozetBas:29,
    veriHead:30,veriT:31,veriN:32,veriP:33,
    kartBas:34,kartGrup:35,
    kartKalem:36,kartN:37,kartP:38,
    kartAlt:39,kartAltN:40,kartAltP:41,
    kartTop:42,kartTopN:43,kartTopP:44,
    kartBos:45
  };
  var raporRows=[],merges=[],r=1,alt=false;
  function addRow(ht,cells){raporRows.push({r:r,ht:ht,cells:cells});r+=1;return r-1;}
  function merge(a,b){merges.push(a+":"+b);}

  addRow(20,[{c:0,t:"s",s:S.title,v:"HESAP KİTAP  —  AYLIK BÜTÇE RAPORU"}]); merge("A1","C1");
  addRow(16,[{c:0,t:"s",s:S.sub,v:donem}]); merge("A2","C2");
  addRow(14,[{c:0,t:"s",s:S.meta,v:"Oluşturma: "+tarih+"    •    Tutarlar Türk Lirası    •    Pay, toplam gelire göredir"}]); merge("A3","C3");
  addRow(6,[]);

  addRow(16,[
    {c:0,t:"s",s:S.ozetL,v:"GELİR"},
    {c:1,t:"n",s:S.ozetN,v:rapor.gelir,digits:2},
    {c:2,t:"n",s:S.ozetP,v:rapor.gelir?1:0}
  ]);
  addRow(16,[
    {c:0,t:"s",s:S.ozetL,v:"PLANLANAN GİDER"},
    {c:1,t:"n",s:S.ozetN,v:rapor.harcanan,digits:2},
    {c:2,t:"n",s:S.ozetP,v:rapor.gelir?rapor.harcanan/rapor.gelir:0}
  ]);
  addRow(16,[
    {c:0,t:"s",s:S.ozetL,v:"PLANA GÖRE KALAN"},
    {c:1,t:"n",s:rapor.kalan>=0?S.ozetPos:S.ozetNeg,v:rapor.kalan,digits:2},
    {c:2,t:"n",s:S.ozetP,v:rapor.gelir?rapor.kalan/rapor.gelir:0}
  ]);
  addRow(6,[]);

  var headRow=addRow(18,[
    {c:0,t:"s",s:S.head,v:"KATEGORİ"},
    {c:1,t:"s",s:S.head,v:"PLAN"},
    {c:2,t:"s",s:S.head,v:"PAY"}
  ]);

  rapor.satirlar.forEach(function(sat){
    if(sat.tip==="bolum"){
      addRow(17,[{c:0,t:"s",s:S.sec,v:sat.kategori}]);
      merge("A"+ (r-1),"C"+(r-1));
      alt=false;
      return;
    }
    var st=S.kalem,sn=S.kalemN,sp=S.kalemP;
    if(sat.tip==="kalem"){
      if(alt){st=S.alt;sn=S.altN;sp=S.altP;}
      alt=!alt;
    }else if(sat.tip==="hesap"){st=S.hesap;sn=S.hesapN;sp=S.hesapP;}
    else if(sat.tip==="toplam"){st=S.top;sn=S.topN;sp=S.topP;}
    else if(sat.tip==="harcanan"){st=S.harc;sn=S.harcN;sp=S.harcP;}
    else if(sat.tip==="kalan"){st=S.kal;sn=S.kalN;sp=S.kalP;}
    else if(sat.tip==="kalan-neg"){st=S.harc;sn=S.harcN;sp=S.harcP;}
    addRow(16,[
      {c:0,t:"s",s:st,v:sat.kategori},
      {c:1,t:"n",s:sn,v:sat.tutar||0,digits:2},
      {c:2,t:"n",s:sp,v:sat.pay||0}
    ]);
  });

  function yazEkGrup(baslik,satirlar,toplamAd,toplam,bosYazi){
    var gr=addRow(14,[{c:0,t:"s",s:S.kartGrup,v:baslik}]);
    merge("A"+gr,"C"+gr);
    if(!satirlar.length){
      addRow(14,[
        {c:0,t:"s",s:S.kartBos,v:bosYazi},
        {c:1,t:"n",s:S.kartN,v:0,digits:2},
        {c:2,t:"n",s:S.kartP,v:0}
      ]);
    }else{
      satirlar.forEach(function(s,i){
        var a=i%2===1;
        var tut=s.tutar||0;
        addRow(14,[
          {c:0,t:"s",s:a?S.kartAlt:S.kartKalem,v:s.ad},
          {c:1,t:"n",s:a?S.kartAltN:S.kartN,v:tut,digits:2},
          {c:2,t:"n",s:a?S.kartAltP:S.kartP,v:rapor.gelir?tut/rapor.gelir:0}
        ]);
      });
    }
    var top=toplam||0;
    addRow(15,[
      {c:0,t:"s",s:S.kartTop,v:toplamAd},
      {c:1,t:"n",s:S.kartTopN,v:top,digits:2},
      {c:2,t:"n",s:S.kartTopP,v:rapor.gelir?top/rapor.gelir:0}
    ]);
  }
  addRow(5,[]);
  var kartBas=addRow(16,[{c:0,t:"s",s:S.kartBas,v:"BES VE KREDİ KARTI"}]);
  merge("A"+kartBas,"C"+kartBas);
  yazEkGrup("BES",(ek.bes&&ek.bes.kayitlar)||[],"TOPLAM BES",ek.bes?ek.bes.toplam:0,"Kayıt yok");
  yazEkGrup("KREDİ KARTI — "+donem,(ek.kk&&ek.kk.kartlar)||[],"TOPLAM KREDİ KARTI",ek.kk?ek.kk.toplam:0,"Bu ay borç yok");

  var veriSatir=rapor.satirlar.filter(function(s){return s.tip!=="bolum";});
  var veriRows=[{r:1,ht:20,cells:[
    {c:0,t:"s",s:S.veriHead,v:"Bölüm"},
    {c:1,t:"s",s:S.veriHead,v:"Kategori"},
    {c:2,t:"s",s:S.veriHead,v:"Tutar"},
    {c:3,t:"s",s:S.veriHead,v:"Pay"},
    {c:4,t:"s",s:S.veriHead,v:"Tür"}
  ]}];
  var turAd={kalem:"Kalem",hesap:"Hesaplanan",toplam:"Toplam",harcanan:"Sonuç",kalan:"Sonuç","kalan-neg":"Sonuç"};
  veriSatir.forEach(function(sat,i){
    veriRows.push({r:i+2,ht:18,cells:[
      {c:0,t:"s",s:S.veriT,v:sat.bolum},
      {c:1,t:"s",s:S.veriT,v:sat.kategori},
      {c:2,t:"n",s:S.veriN,v:sat.tutar||0,digits:2},
      {c:3,t:"n",s:S.veriP,v:sat.pay||0},
      {c:4,t:"s",s:S.veriT,v:turAd[sat.tip]||sat.tip}
    ]});
  });
  var veriRef="A1:E"+(veriSatir.length+1);

  var ayNo=String(_ay+1).padStart(2,"0");
  var dosya="HesapKitap_Butce_"+_yil+"-"+ayNo+".xlsx";
  return Promise.resolve(HK_XLSX.build({
    title:"Aylık Bütçe Raporu — "+donem,
    creator:"Hesap Kitap",
    now:simdi,
    styles:butceExcelStilleri(),
    sheets:[
      {
        name:"Rapor",
        tabSelected:true,
        hideGrid:true,
        freezeRow:headRow,
        footer:"&LHesap Kitap&CAylik Butce / "+donem+"&RSayfa &P / &N",
        margins:{left:0.4,right:0.4,top:0.38,bottom:0.36,header:0.18,footer:0.2},
        cols:[{min:1,max:1,width:36},{min:2,max:2,width:16},{min:3,max:3,width:11}],
        rows:raporRows,
        merges:merges
      },
      {
        name:"Veri",
        hideGrid:false,
        freezeRow:1,
        footer:"&LHesap Kitap&CButce verisi&RSayfa &P / &N",
        cols:[{min:1,max:1,width:22},{min:2,max:2,width:32},{min:3,max:3,width:16},{min:4,max:4,width:12},{min:5,max:5,width:14}],
        rows:veriRows,
        table:{name:"ButceVeri",ref:veriRef,columns:["Bölüm","Kategori","Tutar","Pay","Tür"],style:"TableStyleMedium2"}
      }
    ]
  })).then(function(bytes){
    HK_XLSX.download(bytes,dosya);
    return bytes;
  });
}
function butceExcelIndir(){
  if(typeof HK_XLSX==="undefined"){return Promise.resolve();}
  return butceEkKartVerisi().then(function(ek){
    return butceExcelDosyasi(ek);
  }).catch(function(e){
    if(typeof console!=="undefined"&&console.error)console.error("[Butce] excel",e);
  });
}
function brender(){
  hesapla();var c=$("butce-container");if(!c)return;
  var g=gelirTaban(),hr=harcanan(),kalan=g-hr;
  var hHead='<div class="islemler-kol-baslik">'+
    '<span class="islemler-kol-ad">B&#252;t&#231;e</span>'+
    '<div class="islemler-kol-nav">'+
    '<button type="button" class="butce-ay-btn" id="b-geri">&#8249;</button>'+
    '<span class="islemler-kol-ay butce-kol-ay">'+AYLAR[_ay]+" "+_yil+'</span>'+
    '<button type="button" class="butce-ay-btn" id="b-ileri">&#8250;</button>'+
    '<button type="button" class="butce-rapor-btn" id="b-excel" title="Profesyonel Excel tablosu indir">&#8595; Excel</button>'+
    '</div></div>'+
    '<div class="ozet-bar butce-ust-ozet">'+
    '<div class="ozet-item"><span class="ozet-label">Planlanan</span><span class="ozet-val" id="bt-head-plan">'+bpara(hr)+'</span></div>'+
    '<div class="ozet-sep"></div>'+
    '<div class="ozet-item"><span class="ozet-label">Harcanan</span><span class="ozet-val gider" id="bt-head-gercek">'+bpara(0)+'</span></div>'+
    '<div class="ozet-sep"></div>'+
    '<div class="ozet-item"><span class="ozet-label">Kalan</span><span class="ozet-val net" id="bt-head-kalan">'+bpara(hr)+'</span></div>'+
    '</div>';
  var h='<div class="butce-tablo-wrap"><table class="butce-tablo"><thead><tr><th></th><th class="bt-col-label">KATEGORİ</th><th class="bt-col-tutar">PLAN</th><th class="bt-col-pct">%</th><th></th></tr></thead><tbody>';
  YAPI.forEach(function(bolum){
    var bKey=bolum.b;
    h+='<tr class="bt-bolum-baslik"><td colspan="5">'+bolum.t+'</td></tr>';
    var siraList=bolumSiraList(bKey);
    siraList.forEach(function(id){
      h+=bolumSatirHtml(bKey,id,g)+gkSatirHtml(bKey,id);
    });
    bolumHesapSatirlari(bKey).forEach(function(s){
      var hv=_veri[s.id]||0;
      h+='<tr class="bt-hesap-row"><td></td><td class="bt-col-label">'+s.l+'</td><td class="bt-col-tutar" data-hesap="'+s.id+'">'+bpara(hv)+'</td><td class="bt-col-pct" data-pct="'+s.id+'">'+bpct(hv,g)+'</td><td></td></tr>';
    });
    h+='<tr class="bt-ekle-row"><td colspan="5"><button type="button" class="bt-ekle-btn" data-bolum="'+bKey+'">+ Satır Ekle</button></td></tr>';
    var top=bolumTopSatir(bKey);
    if(top){var tv=_veri[top.id]||0;h+='<tr class="bt-toplam-row"><td></td><td class="bt-col-label">'+top.l+'</td><td class="bt-col-tutar" data-hesap="'+top.id+'">'+bpara(tv)+'</td><td class="bt-col-pct" data-pct="'+top.id+'">'+bpct(tv,g)+'</td><td></td></tr>';}
  });
  h+='<tr class="bt-bolum-baslik"><td colspan="5">SONUÇ</td></tr>';
  h+='<tr class="bt-hesap-row"><td></td><td class="bt-col-label">PLANLANAN GİDER</td><td class="bt-col-tutar" id="bt-harcanan">'+bpara(hr)+'</td><td class="bt-col-pct" id="bt-harcanan-pct">'+bpct(hr,g)+'</td><td></td></tr>';
  h+='<tr class="'+(kalan>=0?"bt-kalan-row":"bt-kalan-negatif-row")+'"><td></td><td class="bt-col-label">PLANA GÖRE KALAN</td><td class="bt-col-tutar" id="bt-kalan">'+bpara(kalan)+'</td><td class="bt-col-pct" id="bt-kalan-pct">'+bpct(kalan,g)+'</td><td></td></tr>';
  h+='<tr class="bt-bolum-baslik"><td colspan="5">GERÇEKLEŞEN</td></tr>';
  [["GELEN","bt-gk-gelir"],["HARCANAN","bt-gk-gider"],["GERÇEK KALAN","bt-gk-net"]].forEach(function(x){
    h+='<tr class="bt-hesap-row"><td></td><td class="bt-col-label">'+x[0]+'</td><td class="bt-col-tutar" id="'+x[1]+'"></td><td></td><td></td></tr>';
  });
  h+='<tr class="bt-hesap-row hidden" id="bt-gk-disi"><td></td><td class="bt-col-label">SATIRLARA SAYILMAYAN</td><td class="bt-col-tutar" id="bt-gk-disi-tutar"></td><td></td><td></td></tr>';
  h+='<tr class="bt-ekle-row"><td colspan="5"><button type="button" class="bt-ekle-btn bt-esle-ac">Kategori eşleştirme</button></td></tr>';
  h+='</tbody></table></div>';
  var headEl=$("butce-panel-head");
  if(headEl){headEl.innerHTML=hHead;c.innerHTML=h;}
  else{c.innerHTML=hHead+h;}
  gkHesapla();gkCiz();
  bbagla();
}
function bguncelle(){hesapla();var g=gelirTaban(),hr=harcanan(),kalan=g-hr;document.querySelectorAll("[data-hesap]").forEach(function(el){el.textContent=bpara(_veri[el.dataset.hesap]||0);});document.querySelectorAll("[data-pct]").forEach(function(el){el.textContent=bpct(_veri[el.dataset.pct]||0,g);});var hEl=$("bt-harcanan");if(hEl)hEl.textContent=bpara(hr);var hPct=$("bt-harcanan-pct");if(hPct)hPct.textContent=bpct(hr,g);var kEl=$("bt-kalan");if(kEl)kEl.textContent=bpara(kalan);var kPct=$("bt-kalan-pct");if(kPct)kPct.textContent=bpct(kalan,g);var hp=$("bt-head-plan");if(hp)hp.textContent=bpara(hr);gkCiz();}
function bayDegistir(dir){
  hkGeriAlKapat(); /* silinen satirin tutari o aya aitti */
  if(dir<0){_ay--;if(_ay<0){_ay=11;_yil--;}}
  else{_ay++;if(_ay>11){_ay=0;_yil++;}}
  butceYerelden();brender();
  byukle().then(function(){brender();}).catch(function(){});
}
var _btPointerDrag=null;
function btTasimaHedefBul(x,y,bolum){
  var el=document.elementFromPoint(x,y);
  if(!el)return null;
  return el.closest(".bt-satir-tas[data-bolum='"+bolum+"']");
}
function btTasimaTemizle(){
  document.querySelectorAll(".bt-drag-over,.bt-drag-active").forEach(function(el){
    el.classList.remove("bt-drag-over","bt-drag-active");
  });
  _btPointerDrag=null;
}
function btTasimaBitir(e,handle){
  if(!_btPointerDrag||_btPointerDrag.pointerId!==e.pointerId)return;
  var src=_btPointerDrag;
  var hedef=btTasimaHedefBul(e.clientX,e.clientY,src.bolum);
  btTasimaTemizle();
  try{handle.releasePointerCapture(e.pointerId);}catch(err){}
  if(hedef&&hedef!==src.row){
    bolumSiraTasi(src.bolum,src.id,hedef.dataset.id);
    sablonKaydetVeSenk();
    brender();
  }
}
function btTasimaHandleBagla(handle){
  if(handle._btTasBagli)return;
  handle._btTasBagli=true;
  handle.addEventListener("pointerdown",function(e){
    if(e.pointerType==="mouse"&&e.button!==0)return;
    var row=handle.closest(".bt-satir-tas");
    if(!row)return;
    e.preventDefault();
    _btPointerDrag={row:row,bolum:row.dataset.bolum,id:row.dataset.id,pointerId:e.pointerId};
    row.classList.add("bt-drag-active");
    try{handle.setPointerCapture(e.pointerId);}catch(err){}
  });
  handle.addEventListener("pointermove",function(e){
    if(!_btPointerDrag||_btPointerDrag.pointerId!==e.pointerId)return;
    e.preventDefault();
    document.querySelectorAll(".bt-satir-tas.bt-drag-over").forEach(function(el){el.classList.remove("bt-drag-over");});
    var hedef=btTasimaHedefBul(e.clientX,e.clientY,_btPointerDrag.bolum);
    if(hedef&&hedef!==_btPointerDrag.row)hedef.classList.add("bt-drag-over");
  });
  handle.addEventListener("pointerup",function(e){btTasimaBitir(e,handle);});
  handle.addEventListener("pointercancel",function(e){btTasimaBitir(e,handle);});
}
function btModalBagla(){
  if(_btModalBagli)return;
  _btModalBagli=true;
  var modal=$("modal-bt-satir");
  if(!modal)return;
  var kapat=$("bt-satir-modal-kapat");
  var iptal=$("bt-satir-iptal");
  var kaydet=$("bt-satir-kaydet");
  var inp=$("bt-satir-ad");
  var box=modal.querySelector(".modal-box");
  if(kapat)kapat.addEventListener("click",btSatirModalKapat);
  if(iptal)iptal.addEventListener("click",btSatirModalKapat);
  if(kaydet)kaydet.addEventListener("click",satirEkleKaydet);
  if(inp)inp.addEventListener("keydown",function(e){if(e.key==="Enter"){e.preventDefault();satirEkleKaydet();}});
  modal.addEventListener("click",function(e){if(e.target===modal)btSatirModalKapat();});
  if(box)box.addEventListener("click",function(e){e.stopPropagation();});
}
function butceAlanUygula(inp,kaydet){
  if(!inp||!inp.dataset||!inp.dataset.id)return;
  _butceVeriKirli=true;
  _veri[inp.dataset.id]=parseFloat(inp.value)||0;
  bguncelle();
  if(!kaydet)return;
  Promise.resolve(bkaydet()).finally(function(){_butceVeriKirli=false;});
}
function bbaglaKok(){
  if(_btKokBagli)return;
  _btKokBagli=true;
  btModalBagla();
  gkBagla();
  var root=$("butce-container");
  if(root){
    root.addEventListener("click",function(e){
      var gk=e.target.closest(".bt-gk-btn");
      if(gk){e.preventDefault();esleAc(gk.closest("tr").dataset.gk);return;}
      if(e.target.closest(".bt-esle-ac")){e.preventDefault();esleAc("");return;}
      var ekle=e.target.closest(".bt-ekle-btn");
      if(ekle&&root.contains(ekle)){e.preventDefault();btSatirModalAc(ekle.dataset.bolum);return;}
      var sil=e.target.closest(".bt-sil-btn");
      if(sil&&root.contains(sil)){e.preventDefault();satirSil(sil.dataset.bolum,sil.dataset.id);return;}
    });
    root.addEventListener("input",function(e){
      var inp=e.target.closest(".bt-input");
      if(!inp||!root.contains(inp))return;
      butceAlanUygula(inp,false);
    });
    root.addEventListener("change",function(e){
      var inp=e.target.closest(".bt-input");
      if(!inp||!root.contains(inp))return;
      butceAlanUygula(inp,true);
    });
    root.addEventListener("keydown",function(e){
      var inp=e.target.closest(".bt-input");
      if(!inp||!root.contains(inp)||e.key!=="Enter")return;
      var all=[...root.querySelectorAll(".bt-input")];
      var i=all.indexOf(inp);
      if(all[i+1])all[i+1].focus();
    });
  }
  function butceNavTikla(e){
    if(e.target.closest("#b-geri")){e.preventDefault();bayDegistir(-1);return;}
    if(e.target.closest("#b-ileri")){e.preventDefault();bayDegistir(1);return;}
    if(e.target.closest("#b-excel")||e.target.closest("#b-csv")){e.preventDefault();butceExcelIndir();}
  }
  var headRoot=$("butce-panel-head");
  if(headRoot)headRoot.addEventListener("click",butceNavTikla);
  else if(root)root.addEventListener("click",butceNavTikla);
}
function bbaglaSatirTasima(bolum){
  document.querySelectorAll(".bt-satir-tas[data-bolum='"+bolum+"'] .bt-drag-handle").forEach(btTasimaHandleBagla);
}
function bbagla(){
  bbaglaKok();
  bolumKeys().forEach(bbaglaSatirTasima);
}
function bgoster(){
  bbaglaKok();
  if(_gkUid!==hkYerelUid()){_gkIslem=[];_gkKat=[];_esle={};}
  butceYerelden();brender();gkOku();
}
async function byukleVeCiz(){
  if(typeof window._fbDb!=="undefined"&&window._fbDb){
    try{await Promise.all([bsablonYukle(),byukle(),esleYukle()]);}catch(e){}
  }
  brender();
  gkOku();
}
async function binit(){bgoster();await byukleVeCiz();}
return{init:binit,goster:bgoster,yukle:byukleVeCiz,excelIndir:butceExcelIndir};
})();

/* ===== KREDİ MODULE ===== */
var KrediModule=(function(){
var $=function(id){return document.getElementById(id);};
var _h=[],_k=[],_aktif=null,_aktifTip="taksit",_duzenliSure="devam",_formTaslak=null,_ay=new Date().getMonth(),_yil=new Date().getFullYear(),_krModalKoruma=0,_krGhostTimer=0,_krListeEski=false,_krYuklendi=false;
var _ab=[],_abAcik=false,_abAktif=null,_abHata="",_abDokunuldu=false,_abForm={sirket:"",tutar:"",periyot:"aylik"};
var AYLAR=["Ocak","Subat","Mart","Nisan","Mayis","Haziran","Temmuz","Agustos","Eylul","Ekim","Kasim","Aralik"];
function kpara(n){return Number(n||0).toLocaleString("tr-TR",{minimumFractionDigits:2,maximumFractionDigits:2});}
function uid(){return "k"+Date.now()+"_"+Math.random().toString(36).substr(2,5);}
function buAy(){return _yil+"-"+String(_ay+1).padStart(2,"0");}
function ayEkle(bas,n){var d=new Date(bas+"-01");d.setMonth(d.getMonth()+n);return d.getFullYear()+"-"+String(d.getMonth()+1).padStart(2,"0");}
function ayInput(){return _yil+"-"+String(_ay+1).padStart(2,"0");}
function ayOnceki(ay){return ayEkle(ay,-1);}
function ayAdet(bas,bit){
  if(!bas||!bit||bit<bas)return 0;
  var a=bas.split("-").map(Number),b=bit.split("-").map(Number);
  return (b[0]-a[0])*12+(b[1]-a[1])+1;
}
/** Duzenli kaydi bitis ayina kadar sureli hale getir (gecmis aylari koru). */
function duzenliGecmisiKoruyarakBitir(eski,bitisAy){
  if(!eski||!eski.basTarih||!bitisAy)return false;
  var adet=ayAdet(eski.basTarih,bitisAy);
  if(adet<1)return false;
  eski.tip="duzenli";
  eski.devam=false;
  eski.taksit=adet;
  return true;
}
function harTip(h){return h&&h.tip==="duzenli"?"duzenli":"taksit";}
function duzenliBitisAy(h){
  if(h.devam)return ayEkle(buAy(),36);
  var n=Math.max(1,parseInt(h.taksit,10)||1);
  return ayEkle(h.basTarih,n-1);
}
async function kfbYukle(){
  if(typeof window._fbDb==="undefined"||!window._fbDb)return false;
  try{
    var pk=await Promise.all([fbRtdbOku("kredi_harcamalar"),fbRtdbOku("kredi_kartlar"),fbRtdbOku("kredi_abonelikler")]);
    _h=pk[0]?Object.values(pk[0]).filter(function(h){return h&&typeof h==="object";}):[];
    _k=hkMetinDizisi(pk[1]);
    _ab=pk[2]?Object.values(pk[2]).map(abNorm).filter(Boolean):[];
    abSirala();
    _krYuklendi=true;
    return true;
  }catch(e){_h=[];_k=[];_ab=[];return false;}
}
async function kfbKaydet(){
  if(typeof window._fbDb==="undefined"||!window._fbDb)return;
  try{
    var obj={};
    _h.forEach(function(x){obj[x.id]=x;});
    var jobs=[fbRtdbRef("kredi_harcamalar").set(obj),fbRtdbRef("kredi_kartlar").set(_k)];
    /* Okuma basarisizsa bos listeyle uzak abonelik kaydini silme. */
    if(_krYuklendi||_abDokunuldu){
      var abObj={};
      _ab.forEach(function(x){abObj[x.id]=x;});
      jobs.push(fbRtdbRef("kredi_abonelikler").set(abObj));
    }
    await Promise.all(jobs);
  }catch(e){}
}
function taksitler(h){
  if(harTip(h)==="duzenli"){
    var aylik=parseFloat(h.tutar)||0,bas=h.basTarih,bit=duzenliBitisAy(h),r=[],i=0,ay=bas,no=1;
    while(ay<=bit&&i<120){r.push({ay:ay,tutar:aylik,no:no,toplamTaksit:h.devam?0:(parseInt(h.taksit,10)||1),duzenli:true});i++;no++;ay=ayEkle(bas,i);}
    return r;
  }
  var r2=[],ts=Math.max(1,parseInt(h.taksit,10)||1),top=parseFloat(h.tutar)||0,paylar=hkTaksitPaylari(top,ts);
  for(var j=0;j<ts;j++){r2.push({ay:ayEkle(h.basTarih,j),tutar:paylar[j],no:j+1,toplamTaksit:ts,duzenli:false});}
  return r2;
}
function taksitEtiket(r,h){
  if(r.duzenli||harTip(h)==="duzenli")return h.devam?"Duzenli":"Duzenli · "+r.no+"/"+r.toplamTaksit;
  return r.no+"/"+r.toplamTaksit;
}
function kartlar(){var s={};_h.forEach(function(h){s[h.kart]=1;});_k.forEach(function(k){s[k]=1;});return Object.keys(s).sort();}
/** Ekranda 0,00 görünen tutar özet kartına yazılmasın. */
function krTutarVar(n){return Math.abs(Math.round((Number(n)||0)*100))>0;}
function kartSirasi(k){return String(k||"").trim().toLocaleLowerCase("tr-TR");}
/** Ekleme anı: kayıtlı zaman, yoksa id içindeki zaman damgası, o da yoksa başlangıç ayı. */
function harcamaZamani(h){
  if(!h)return 0;
  var o=Number(h.olusturma);
  if(o)return o;
  var m=String(h.id||"").match(/^k(\d+)/);
  if(m)return parseInt(m[1],10)||0;
  if(h.basTarih){
    var p=String(h.basTarih).split("-");
    if(p.length>=2){
      var y=parseInt(p[0],10)||0,ay=parseInt(p[1],10)||1;
      return Date.UTC(y,ay-1,1);
    }
  }
  return 0;
}
/** Tek geciste bu ay / kalan borc ozeti — kart sayisi kadar tekrar taksit uretimini onler */
function krediOzetHesapla(aktifAy){
  var byKart={},topAy=0,topKalan=0,bugun=buAy();
  _h.forEach(function(h){
    var slot=byKart[h.kart];
    if(!slot){slot=byKart[h.kart]={ay:0,kalan:0};}
    taksitler(h).forEach(function(x){
      if(x.ay===aktifAy){topAy+=x.tutar;slot.ay+=x.tutar;}
      if(x.ay>=bugun){topKalan+=x.tutar;slot.kalan+=x.tutar;}
    });
  });
  return{topAy:topAy,topKalan:topKalan,byKart:byKart};
}
/** Bütçe raporundaki ay için kart bazında borç. Devam eden düzenli ödeme başlangıçtan itibaren her aya yazılır. */
function harcamaAyTutari(h,hedef){
  if(!h||!hedef||!h.basTarih||hedef<h.basTarih)return 0;
  if(harTip(h)==="duzenli"){
    var aylik=parseFloat(h.tutar)||0;
    if(h.devam)return aylik;
    var n=Math.max(1,parseInt(h.taksit,10)||1);
    if(hedef>ayEkle(h.basTarih,n-1))return 0;
    return aylik;
  }
  var ts=Math.max(1,parseInt(h.taksit,10)||1);
  if(hedef>ayEkle(h.basTarih,ts-1))return 0;
  return (parseFloat(h.tutar)||0)/ts;
}
async function ayBorcRapor(yil,ayIdx){
  if(!_krYuklendi){try{await kfbYukle();}catch(e){}}
  var hedef=yil+"-"+String((ayIdx|0)+1).padStart(2,"0");
  var byKart={},toplam=0;
  _h.forEach(function(h){
    var t=harcamaAyTutari(h,hedef);
    if(!t)return;
    var ad=String(h.kart||"").trim()||"Kart";
    byKart[ad]=(byKart[ad]||0)+t;
    toplam+=t;
  });
  var kartlar=Object.keys(byKart).sort(function(a,b){
    return kartSirasi(a).localeCompare(kartSirasi(b),"tr");
  }).map(function(ad){return{ad:ad,tutar:byKart[ad]};});
  return{ay:hedef,toplam:toplam,kartlar:kartlar};
}
function ayDetay(ay){
  var liste=[];
  _h.forEach(function(h,idx){
    taksitler(h).forEach(function(x){
      if(x.ay===ay)liste.push({id:h.id,kart:h.kart,aciklama:h.aciklama,taksitTutar:x.tutar,no:x.no,toplamTaksit:x.toplamTaksit,duzenli:!!x.duzenli,devam:!!h.devam,har:h,sira:idx});
    });
  });
  /* Her banka kendi bloğunda; blok içinde ekleme sırası eskiden yeniye (yeni altta). */
  return liste.sort(function(a,b){
    var ka=kartSirasi(a.kart).localeCompare(kartSirasi(b.kart),"tr");
    if(ka)return ka;
    var za=harcamaZamani(a.har),zb=harcamaZamani(b.har);
    if(za!==zb)return za-zb;
    var ia=String(a.id||"").localeCompare(String(b.id||""));
    if(ia)return ia;
    return a.sira-b.sira;
  });
}
function kTipGoster(tip){
  _aktifTip=tip;
  document.querySelectorAll(".kr-tip-btn[data-tip]").forEach(function(b){b.classList.toggle("active",b.dataset.tip===tip);});
  var tw=$("kr-taksit-wrap"),dw=$("kr-duzenli-wrap"),tl=$("kr-tutar-label"),hint=$("kr-duzenli-hint");
  /* display:contents → tutar|taksit|ay tek satır grid çocukları olur */
  if(tw)tw.style.display=tip==="taksit"?"contents":"none";
  if(dw)dw.style.display=tip==="duzenli"?"":"none";
  if(hint)hint.style.display=tip==="duzenli"?"":"none";
  if(tl)tl.textContent=tip==="duzenli"?"Aylık tutar":"Toplam tutar";
  kDuzenliSureGoster(_duzenliSure);
}
function kDuzenliSureGoster(sure){
  _duzenliSure=sure;
  document.querySelectorAll(".kr-sure-btn[data-sure]").forEach(function(b){b.classList.toggle("active",b.dataset.sure===sure);});
  var sw=$("kr-sure-wrap");if(sw)sw.style.display=sure==="sureli"?"":"none";
}
function kFormTaslakOku(){
  var m=$("kr-modal");
  if(!m||m.classList.contains("hidden"))return _formTaslak;
  return{
    acik:true,aktif:_aktif,tip:_aktifTip,sure:_duzenliSure,
    kart:($("kr-kart")||{}).value||"",aciklama:($("kr-aciklama")||{}).value||"",
    tutar:($("kr-tutar")||{}).value||"",taksit:($("kr-taksit")||{}).value||"1",
    bastarihi:($("kr-bastarihi")||{}).value||"",duzenliBas:($("kr-duzenli-bas")||{}).value||"",
    duzenliAy:($("kr-duzenli-ay")||{}).value||"12"
  };
}
function kFormTaslakKaydet(){var t=kFormTaslakOku();if(t&&t.acik)_formTaslak=t;}
function kFormTaslakGeriYukle(t){
  if(!t||!t.acik)return;
  _aktif=t.aktif;_aktifTip=t.tip||"taksit";_duzenliSure=t.sure||"devam";
  $("kr-modal-baslik").textContent=t.aktif?"Harcama duzenle":"Harcama ekle";
  kTipGoster(_aktifTip);
  $("kr-kart").value=t.kart||"";
  $("kr-aciklama").value=t.aciklama||"";
  $("kr-tutar").value=t.tutar||"";
  $("kr-taksit").value=t.taksit||"1";
  $("kr-bastarihi").value=t.bastarihi||ayInput();
  $("kr-duzenli-bas").value=t.duzenliBas||ayInput();
  $("kr-duzenli-ay").value=t.duzenliAy||"12";
  kDuzenliSureGoster(_duzenliSure);
  $("kr-modal").classList.remove("hidden");
  var f=$("kr-kart");if(f)setTimeout(function(){f.focus();},50);
}
function kModalAcikMi(){
  var m=$("kr-modal");
  return !!(m&&!m.classList.contains("hidden"));
}
/** Açılış dokunuşunun ikinci tıklaması formu kapatmasın, silme veya ay değiştirmesin. */
function kGhostYut(e){
  if(Date.now()>=_krModalKoruma){kGhostBirak();return;}
  e.preventDefault();
  e.stopPropagation();
}
function kGhostBirak(){
  document.removeEventListener("click",kGhostYut,true);
  if(_krGhostTimer){clearTimeout(_krGhostTimer);_krGhostTimer=0;}
}
function abUid(){return "ab"+Date.now()+"_"+Math.random().toString(36).substr(2,5);}
function abTutarOku(v){
  var s=String(v==null?"":v).trim().replace(/\s/g,"");
  if(!s)return NaN;
  if(s.indexOf(",")>=0)s=s.replace(/\./g,"").replace(",",".");
  var n=parseFloat(s);
  return isFinite(n)?n:NaN;
}
function abNorm(x){
  if(!x||typeof x!=="object")return null;
  var sirket=String(x.sirket||x.ad||"").trim();
  var tutar=Number(x.tutar);
  if(!sirket||!(tutar>0)||!isFinite(tutar))return null;
  return {id:String(x.id||abUid()),sirket:sirket,tutar:Math.round(tutar*100)/100,periyot:x.periyot==="yillik"?"yillik":"aylik",olusturma:Number(x.olusturma)||0};
}
function abSirala(){
  _ab.sort(function(a,b){
    if(a.olusturma!==b.olusturma)return a.olusturma-b.olusturma;
    return String(a.id).localeCompare(String(b.id));
  });
}
function abFormDomdan(){
  var s=$("kr-ab-sirket"),t=$("kr-ab-tutar");
  if(!s&&!t)return;
  if(s)_abForm.sirket=s.value;
  if(t)_abForm.tutar=t.value;
}
function abFormSifirla(){
  _abAktif=null;_abHata="";
  _abForm={sirket:"",tutar:"",periyot:"aylik"};
}
function abOnizlemeMetin(){
  var tutar=abTutarOku(_abForm.tutar);
  if(!(tutar>0))return "Tutar yazınca aylık ve yıllık karşılığı burada görünür.";
  var d=hkAbonelikDonusum(tutar,_abForm.periyot);
  if(d.periyot==="yillik")return "Yıllık "+kpara(d.yillik)+" TL  ·  aylık karşılığı "+kpara(d.aylik)+" TL";
  return "Aylık "+kpara(d.aylik)+" TL  ·  yıllık karşılığı "+kpara(d.yillik)+" TL";
}
function abOdak(el){
  if(!el)return;
  try{el.focus({preventScroll:true});}catch(err){try{el.focus();}catch(e2){}}
}
function abListeHizala(){
  var liste=$("kr-ab-liste");
  if(!liste)return;
  var row=liste.querySelector(".kr-ab-satir--sec");
  if(!row){liste.scrollTop=liste.scrollHeight;return;}
  var ust=row.offsetTop,alt=ust+row.offsetHeight;
  if(ust<liste.scrollTop)liste.scrollTop=ust;
  else if(alt>liste.scrollTop+liste.clientHeight)liste.scrollTop=alt-liste.clientHeight;
}
function abOnizlemeCanli(){
  abFormDomdan();
  var el=$("kr-ab-onizleme");
  if(el)el.textContent=abOnizlemeMetin();
  if(_abHata){_abHata="";var h=$("kr-ab-hata");if(h)h.remove();}
}
function abPanelHtml(top){
  var per=_abForm.periyot==="yillik"?"yillik":"aylik";
  var h='<div class="kr-abonelik-panel" id="kr-abonelik-panel">';
  h+='<div class="kr-ab-baslik"><span class="kr-ab-baslik-ad">Abonelikler</span>';
  h+='<span class="kr-ab-baslik-top"><span>Aylık <b>'+kpara(top.aylik)+' TL</b></span><span>Yıllık <b>'+kpara(top.yillik)+' TL</b></span></span></div>';
  if(!_ab.length)h+='<div class="kr-ab-bos">Henüz abonelik yok. Şirketi ve tutarı yazıp kaydedin.</div>';
  else{
    h+='<div class="kr-ab-liste" id="kr-ab-liste">';
    _ab.forEach(function(k){
      var d=hkAbonelikDonusum(k.tutar,k.periyot);
      var yazilan=kpara(d.girilen)+" TL · "+(d.periyot==="yillik"?"yıllık":"aylık");
      h+='<div class="kr-ab-satir'+(_abAktif===k.id?" kr-ab-satir--sec":"")+'">';
      h+='<div class="kr-ab-ad">'+hkEsc(k.sirket)+'</div>';
      h+='<div class="kr-ab-yazilan">'+hkEsc(yazilan)+'</div>';
      h+='<div class="kr-ab-hucre"><span>Aylık</span><b>'+kpara(d.aylik)+'</b></div>';
      h+='<div class="kr-ab-hucre kr-ab-hucre--yil"><span>Yıllık</span><b>'+kpara(d.yillik)+'</b></div>';
      h+='<div class="kr-ab-aksiyon"><button type="button" class="row-action-btn duzenle kr-ab-duz" data-id="'+hkEsc(k.id)+'" aria-label="Düzenle">&#9998;</button><button type="button" class="row-action-btn sil kr-ab-sil" data-id="'+hkEsc(k.id)+'" aria-label="Sil">&#10005;</button></div>';
      h+='</div>';
    });
    h+='</div>';
  }
  h+='<div class="kr-ab-form">';
  h+='<input type="text" id="kr-ab-sirket" class="field-input" placeholder="Şirket" maxlength="80" value="'+hkEsc(_abForm.sirket||"")+'" autocomplete="off"/>';
  h+='<input type="text" id="kr-ab-tutar" class="field-input" placeholder="Tutar" inputmode="decimal" value="'+hkEsc(_abForm.tutar||"")+'" autocomplete="off"/>';
  h+='<div class="kr-ab-periyot" role="group" aria-label="Dönem">';
  h+='<button type="button" class="kr-ab-periyot-btn'+(per==="aylik"?" active":"")+'" data-periyot="aylik">Aylık</button>';
  h+='<button type="button" class="kr-ab-periyot-btn'+(per==="yillik"?" active":"")+'" data-periyot="yillik">Yıllık</button>';
  h+='</div>';
  h+='<button type="button" class="kr-ab-kaydet" id="kr-ab-kaydet">'+(_abAktif?"Güncelle":"Kaydet")+'</button>';
  h+='</div>';
  h+='<p class="kr-ab-onizleme" id="kr-ab-onizleme">'+hkEsc(abOnizlemeMetin())+'</p>';
  if(_abHata)h+='<p class="kr-ab-hata" id="kr-ab-hata">'+hkEsc(_abHata)+'</p>';
  if(_abAktif)h+='<button type="button" class="kr-ab-vazgec" id="kr-ab-vazgec">Vazgeç</button>';
  h+='<p class="kr-ab-not">Kart borcuna ve bu ay ödemesine eklenmez. Yıllık tutar 12’ye bölünür, aylık tutar 12 ile çarpılır.</p>';
  h+='</div>';
  return h;
}
async function abKaydet(){
  abFormDomdan();
  var sirket=String(_abForm.sirket||"").trim();
  var tutar=abTutarOku(_abForm.tutar);
  if(!sirket){_abHata="Şirket adını yazın.";krender();abOdak($("kr-ab-sirket"));return;}
  if(!(tutar>0)){_abHata="Tutarı yazın.";krender();abOdak($("kr-ab-tutar"));return;}
  tutar=Math.round(tutar*100)/100;
  var periyot=_abForm.periyot==="yillik"?"yillik":"aylik";
  _abDokunuldu=true;
  if(_abAktif){
    var i=_ab.findIndex(function(x){return x.id===_abAktif;});
    if(i>=0){_ab[i].sirket=sirket;_ab[i].tutar=tutar;_ab[i].periyot=periyot;}
  }else{
    _ab.push({id:abUid(),sirket:sirket,tutar:tutar,periyot:periyot,olusturma:Date.now()});
  }
  abFormSifirla();
  _abAcik=true;
  await kfbKaydet();
  krender();
  abListeHizala();
  abOdak($("kr-ab-sirket"));
}
function krender(){
  /* Form açıkken listeyi baştan çizmek düzenleme ekranını kapatıyor. */
  if(kModalAcikMi()){
    _krListeEski=true;
    kFormTaslakKaydet();
    return;
  }
  var taslak=kFormTaslakOku()||_formTaslak;
  var c=$("kredi-container");if(!c)return;
  var aktifAy=buAy(),ayItems=ayDetay(aktifAy),ks=kartlar(),oz=krediOzetHesapla(aktifAy);
  var h='<div class="kr-wrap"><div class="kr-header"><div class="kr-ozet">';
  h+='<div class="kr-ozet-item"><span class="kr-oz-label">BU AY ÖDEME</span><span class="kr-oz-val" style="color:var(--red)">'+kpara(oz.topAy)+' TL</span></div>';
  h+='<div class="kr-ozet-item"><span class="kr-oz-label">KALAN TOPLAM</span><span class="kr-oz-val" style="color:var(--gold)">'+kpara(oz.topKalan)+' TL</span></div>';
  h+='</div><button type="button" class="kr-yeni-btn" id="kr-yeni-btn">+ Harcama Ekle</button></div>';
  var ozetKart=[];
  ks.forEach(function(kart){
    var ko=oz.byKart[kart]||{ay:0,kalan:0};
    if(krTutarVar(ko.ay)||krTutarVar(ko.kalan))ozetKart.push({kart:kart,ko:ko});
  });
  var abTop=hkAbonelikToplam(_ab);
  h+='<div class="kr-kart-ozet">';
  ozetKart.forEach(function(g){h+='<div class="kr-kart-chip"><div class="kr-chip-adi">'+hkEsc(g.kart)+'</div><div class="kr-chip-buay">Bu ay: <b>'+kpara(g.ko.ay)+' TL</b></div><div class="kr-chip-kalan">Kalan: '+kpara(g.ko.kalan)+' TL</div></div>';});
  h+='<button type="button" class="kr-kart-chip kr-abonelik-chip'+(_abAcik?" kr-abonelik-chip--acik":"")+'" id="kr-abonelik-ac" aria-expanded="'+(_abAcik?"true":"false")+'">';
  h+='<div class="kr-chip-adi">Abonelikler</div>';
  h+='<div class="kr-chip-buay">Aylık: <b>'+kpara(abTop.aylik)+' TL</b></div>';
  h+='<div class="kr-chip-kalan">Yıllık: '+kpara(abTop.yillik)+' TL</div>';
  h+='<div class="kr-chip-tikla">'+(_abAcik?"Kapat":"Şirket ve tutar ekle")+'</div></button></div>';
  if(_abAcik)h+=abPanelHtml(abTop);
  h+='<div class="kr-ay-bar"><button type="button" class="kr-ay-btn" id="kr-geri">&#8249;</button><span class="kr-ay-label">'+AYLAR[_ay]+" "+_yil+'</span><button type="button" class="kr-ay-btn" id="kr-ileri">&#8250;</button></div>';
  h+='<div class="kr-tablo-wrap">';
  if(!ayItems.length){h+='<div class="kr-bos">'+AYLAR[_ay]+' '+_yil+' için ödeme yok</div>';}
  else{h+='<table class="kr-tablo"><thead><tr><th>KART</th><th>AÇIKLAMA</th><th>TİP</th><th>TUTAR</th><th></th></tr></thead><tbody>';ayItems.forEach(function(r){h+='<tr><td class="kr-td-kart">'+hkEsc(r.kart)+'</td><td class="kr-td-aciklama">'+hkEsc(r.aciklama)+'</td><td class="kr-td-no'+(r.duzenli?" kr-td-duzenli":"")+'" style="text-align:center">'+taksitEtiket(r,r.har)+'</td><td class="kr-td-tutar">'+kpara(r.taksitTutar)+' TL</td><td><button type="button" class="kr-duz-btn row-action-btn duzenle" data-id="'+hkEsc(r.id)+'">&#9998;</button> <button type="button" class="kr-sil-btn row-action-btn sil" data-id="'+hkEsc(r.id)+'">&#10005;</button></td></tr>';});h+='</tbody></table>';}
  h+='</div></div>';
  h+='<div class="bk-modal-overlay hidden" id="kr-modal"><div class="modal-box kr-modal-box"><div class="modal-header"><h2 class="modal-title" id="kr-modal-baslik">Harcama Ekle</h2><button type="button" class="modal-close" id="kr-modal-kapat">&#10005;</button></div><div class="modal-body kr-modal-body">';
  h+='<div class="field-group kr-field-tip"><label class="field-label">Ödeme türü</label><div class="kr-tip-sec"><button type="button" class="kr-tip-btn active" data-tip="taksit">Taksitli</button><button type="button" class="kr-tip-btn" data-tip="duzenli">Düzenli</button></div></div>';
  h+='<div class="kr-form-cift">';
  h+='<div class="field-group"><label class="field-label">Kart</label><input type="text" id="kr-kart" class="field-input" placeholder="Garanti..." list="kr-dl" autocomplete="off"/><datalist id="kr-dl">'+ks.map(function(k){return'<option value="'+hkEsc(k)+'"/>';}).join('')+'</datalist></div>';
  h+='<div class="field-group"><label class="field-label">Açıklama</label><input type="text" id="kr-aciklama" class="field-input" placeholder="Market, Netflix..." maxlength="100"/></div>';
  h+='</div>';
  /* Taksitli: tutar | taksit | ay — tek satır (taksit-wrap display:contents) */
  h+='<div class="kr-form-uc" id="kr-miktar-satir">';
  h+='<div class="field-group"><label class="field-label" id="kr-tutar-label">Toplam tutar</label><input type="number" id="kr-tutar" class="field-input" placeholder="0" min="0" step="0.01" inputmode="decimal"/></div>';
  h+='<div id="kr-taksit-wrap" class="kr-taksit-alanlari" style="display:contents">';
  h+='<div class="field-group"><label class="field-label">Taksit</label><input type="number" id="kr-taksit" class="field-input" value="1" min="1" max="60" inputmode="numeric"/></div>';
  h+='<div class="field-group"><label class="field-label">Taksit ayı</label><input type="month" id="kr-bastarihi" class="field-input" value="'+ayInput()+'"/></div>';
  h+='</div></div>';
  h+='<div id="kr-duzenli-wrap" class="kr-alt-alan" style="display:none">';
  h+='<div class="kr-form-cift">';
  h+='<div class="field-group"><label class="field-label">Başlangıç ayı</label><input type="month" id="kr-duzenli-bas" class="field-input" value="'+ayInput()+'"/></div>';
  h+='<div class="field-group"><label class="field-label">Süre</label><div class="kr-sure-sec"><button type="button" class="kr-sure-btn active" data-sure="devam">Devam</button><button type="button" class="kr-sure-btn" data-sure="sureli">Süreli</button></div></div>';
  h+='</div>';
  h+='<div id="kr-sure-wrap" style="display:none"><div class="field-group"><label class="field-label">Kaç ay?</label><input type="number" id="kr-duzenli-ay" class="field-input" value="12" min="1" max="120"/></div></div>';
  h+='<p class="kr-duzenli-hint" id="kr-duzenli-hint" style="display:none">Abonelik ve aylık sabit ödemeler: tutar aylık olarak yansır. Düzenlemede geçmiş aylar değişmez; yeni tutar başlangıç ayından itibaren geçerli olur.</p></div>';
  h+='</div><div class="modal-footer kr-modal-footer"><button type="button" class="btn-secondary" id="kr-iptal">İptal</button><button type="button" class="btn-primary" id="kr-kaydet">Kaydet</button></div></div></div>';
  c.innerHTML=h;kbagla();
  if(taslak&&taslak.acik)kFormTaslakGeriYukle(taslak);
}
function kbagla(){
  $("kr-yeni-btn").addEventListener("click",function(e){
    e.preventDefault();e.stopPropagation();
    kmodalAc(null,"taksit");
  });
  var krModal=$("kr-modal"),krBox=krModal?krModal.querySelector(".kr-modal-box"):null;
  if(krBox)krBox.addEventListener("click",function(e){e.stopPropagation();});
  $("kr-modal-kapat").addEventListener("click",kmodalKapat);$("kr-iptal").addEventListener("click",kmodalKapat);
  /* Karartılmış alana basmak düzenlemeyi kapatmasın; çıkış yalnız İptal ve çarpı. */
  $("kr-kaydet").addEventListener("click",kkaydet);
  $("kr-geri").addEventListener("click",function(){if(kModalAcikMi())return;abFormDomdan();_ay--;if(_ay<0){_ay=11;_yil--;}krender();});
  $("kr-ileri").addEventListener("click",function(){if(kModalAcikMi())return;abFormDomdan();_ay++;if(_ay>11){_ay=0;_yil++;}krender();});
  document.querySelectorAll(".kr-tip-btn[data-tip]").forEach(function(btn){btn.addEventListener("click",function(){kTipGoster(btn.dataset.tip);kFormTaslakKaydet();});});
  document.querySelectorAll(".kr-sure-btn[data-sure]").forEach(function(btn){btn.addEventListener("click",function(){kDuzenliSureGoster(btn.dataset.sure);kFormTaslakKaydet();});});
  ["kr-kart","kr-aciklama","kr-tutar","kr-taksit","kr-bastarihi","kr-duzenli-bas","kr-duzenli-ay"].forEach(function(id){
    var el=$(id);if(el)el.addEventListener("input",kFormTaslakKaydet);
  });
  document.querySelectorAll(".kr-duz-btn").forEach(function(btn){btn.addEventListener("click",function(e){e.preventDefault();e.stopPropagation();kmodalAc(btn.dataset.id);});});
  document.querySelectorAll(".kr-sil-btn").forEach(function(btn){btn.addEventListener("click",function(){
    var eski=_h.find(function(x){return x.id===btn.dataset.id;});
    if(!eski)return;
    var sira=_h.indexOf(eski),onceki=Object.assign({},eski);
    function geriAlinabilir(){
      hkGeriAlGoster("Kayıt silindi",function(){
        _h=_h.filter(function(x){return x.id!==onceki.id;});
        hkGeriKoy(_h,onceki,sira);
        kfbKaydet();krender();
      });
    }
    /* Duzenli: gorunen aydan itibaren bitir, gecmis aylar kalsin */
    if(harTip(eski)==="duzenli"&&eski.basTarih&&eski.basTarih<buAy()){
      if(!confirm("Bu aydan itibaren silinsin mi?\nGeçmiş aylardaki kayıtlar kalır."))return;
      if(duzenliGecmisiKoruyarakBitir(eski,ayOnceki(buAy()))){
        geriAlinabilir();
        kfbKaydet();krender();
        return;
      }
    }
    if(!confirm("Silmek?"))return;
    _h=_h.filter(function(x){return x.id!==btn.dataset.id;});
    geriAlinabilir();
    kfbKaydet();krender();
  });});
  var abAc=$("kr-abonelik-ac");
  if(abAc)abAc.addEventListener("click",function(e){
    e.preventDefault();
    abFormDomdan();
    _abAcik=!_abAcik;
    krender();
    if(_abAcik)abOdak($("kr-ab-sirket"));
  });
  var abKaydetBtn=$("kr-ab-kaydet");
  if(abKaydetBtn)abKaydetBtn.addEventListener("click",function(e){e.preventDefault();abKaydet();});
  var abVaz=$("kr-ab-vazgec");
  if(abVaz)abVaz.addEventListener("click",function(e){e.preventDefault();abFormSifirla();krender();abOdak($("kr-ab-sirket"));});
  ["kr-ab-sirket","kr-ab-tutar"].forEach(function(id){
    var el=$(id);if(!el)return;
    el.addEventListener("input",abOnizlemeCanli);
    el.addEventListener("keydown",function(e){if(e.key==="Enter"){e.preventDefault();abKaydet();}});
  });
  document.querySelectorAll(".kr-ab-periyot-btn").forEach(function(btn){
    btn.addEventListener("click",function(){
      abFormDomdan();
      _abForm.periyot=btn.dataset.periyot==="yillik"?"yillik":"aylik";
      _abHata="";
      krender();
      abOdak($("kr-ab-tutar"));
    });
  });
  document.querySelectorAll(".kr-ab-duz").forEach(function(btn){
    btn.addEventListener("click",function(e){
      e.preventDefault();
      var x=_ab.find(function(k){return k.id===btn.dataset.id;});
      if(!x)return;
      _abAktif=x.id;_abHata="";_abAcik=true;
      _abForm={sirket:x.sirket,tutar:String(x.tutar).replace(".",","),periyot:x.periyot};
      krender();
      abListeHizala();
      abOdak($("kr-ab-sirket"));
    });
  });
  document.querySelectorAll(".kr-ab-sil").forEach(function(btn){
    btn.addEventListener("click",function(e){
      e.preventDefault();
      var x=_ab.find(function(k){return k.id===btn.dataset.id;});
      if(!x)return;
      if(!confirm(x.sirket+" silinsin mi?"))return;
      _abDokunuldu=true;
      _ab=_ab.filter(function(k){return k.id!==x.id;});
      hkGeriAlGoster("Abonelik silindi",function(){
        _abDokunuldu=true;
        hkGeriKoy(_ab,x,-1);abSirala();
        abFormDomdan();kfbKaydet();krender();
      });
      if(_abAktif===x.id)abFormSifirla();
      kfbKaydet();krender();
    });
  });
}
function kmodalAc(id,tipOpt){
  _aktif=id;
  var tip=tipOpt||"taksit",x;
  if(id){x=_h.find(function(h){return h.id===id;});if(x)tip=harTip(x);}
  _aktifTip=tip;
  _duzenliSure="devam";
  $("kr-modal-baslik").textContent=id?"Harcama duzenle":"Harcama ekle";
  $("kr-kart").value="";$("kr-aciklama").value="";$("kr-tutar").value="";$("kr-taksit").value="1";
  $("kr-bastarihi").value=ayInput();$("kr-duzenli-bas").value=ayInput();$("kr-duzenli-ay").value="12";
  if(id&&x){
    $("kr-kart").value=x.kart;$("kr-aciklama").value=x.aciklama;$("kr-tutar").value=x.tutar;
    if(harTip(x)==="duzenli"){
      _duzenliSure=x.devam?"devam":"sureli";
      /* Degisiklik gorunen aydan itibaren; gecmis aylar eski tutarda kalir */
      var gAy=buAy();
      $("kr-duzenli-bas").value=(x.basTarih&&x.basTarih>gAy)?x.basTarih:gAy;
      if(!x.devam){
        var eskiBitis=ayEkle(x.basTarih,(Math.max(1,parseInt(x.taksit,10)||1))-1);
        var kalan=ayAdet($("kr-duzenli-bas").value,eskiBitis);
        $("kr-duzenli-ay").value=kalan>0?String(kalan):String(x.taksit||12);
      }
    }else{
      $("kr-taksit").value=x.taksit;$("kr-bastarihi").value=x.basTarih;
    }
  }
  kTipGoster(tip);
  _krModalKoruma=Date.now()+650;
  var modal=$("kr-modal");
  if(modal){
    modal.classList.remove("hidden");
    modal.style.pointerEvents="";
  }
  kFormTaslakKaydet();
  kGhostBirak();
  document.addEventListener("click",kGhostYut,true);
  var duzenleme=!!id;
  _krGhostTimer=setTimeout(function(){
    _krGhostTimer=0;
    document.removeEventListener("click",kGhostYut,true);
    if(duzenleme)return;
    var m=$("kr-modal");
    if(!m||m.classList.contains("hidden"))return;
    var f=$("kr-kart");
    if(!f)return;
    try{f.focus({preventScroll:true});}catch(err){try{f.focus();}catch(e2){}}
  },650);
}
function kmodalKapat(){
  var m=$("kr-modal");
  if(m){m.classList.add("hidden");m.style.pointerEvents="";}
  _aktif=null;_formTaslak=null;_krModalKoruma=0;
  kGhostBirak();
  if(_krListeEski){_krListeEski=false;krender();}
}
async function kkaydet(){
  var kart=($("kr-kart").value||"").trim(),aciklama=($("kr-aciklama").value||"").trim(),tutar=parseFloat($("kr-tutar").value)||0;
  if(!kart||!aciklama||!tutar)return;
  if(_k.indexOf(kart)<0)_k.push(kart);
  var kayit,bas="";
  if(_aktifTip==="duzenli"){
    bas=$("kr-duzenli-bas").value;
    if(!bas){alert("Baslangic ayi secin.");return;}
    kayit={tip:"duzenli",kart:kart,aciklama:aciklama,tutar:tutar,basTarih:bas,devam:_duzenliSure==="devam"};
    if(_duzenliSure==="sureli"){
      var aySay=parseInt($("kr-duzenli-ay").value,10)||0;
      if(aySay<1){alert("Ay sayisi girin.");return;}
      kayit.taksit=aySay;
    }
  }else{
    var taksit=parseInt($("kr-taksit").value,10)||1,basTarih=$("kr-bastarihi").value;
    if(!basTarih)return;
    kayit={tip:"taksit",kart:kart,aciklama:aciklama,tutar:tutar,taksit:taksit,basTarih:basTarih};
  }
  if(_aktif){
    var i=_h.findIndex(function(x){return x.id===_aktif;});
    var eski=i>=0?_h[i]:null;
    /* Duzenli duzenleme: baslangic ileri alindiysa gecmis aylari eski kayitta koru */
    if(eski&&harTip(eski)==="duzenli"&&_aktifTip==="duzenli"&&eski.basTarih&&bas&&eski.basTarih<bas){
      if(duzenliGecmisiKoruyarakBitir(eski,ayOnceki(bas))){
        kayit.id=uid();
        kayit.olusturma=Date.now();
        _h.push(kayit);
      }else{
        kayit.id=_aktif;
        if(eski.olusturma)kayit.olusturma=eski.olusturma;
        _h[i]=kayit;
      }
    }else{
      kayit.id=_aktif;
      if(eski&&eski.olusturma)kayit.olusturma=eski.olusturma;
      if(i>=0)_h[i]=kayit;
      else _h.push(kayit);
    }
  }else{
    kayit.id=uid();
    kayit.olusturma=Date.now();
    _h.push(kayit);
  }
  await kfbKaydet();kmodalKapat();krender();
}
async function kinit(){await kfbYukle();krender();}
/** Ayin kart bazinda odemesi; kuruslar Kredi K. sekmesiyle ayni */
function ayKartlar(ay){
  var m={};
  _h.forEach(function(h){
    var t=0;
    if(harTip(h)==="duzenli")t=harcamaAyTutari(h,ay);
    else taksitler(h).forEach(function(x){if(x.ay===ay)t+=x.tutar;});
    var ad=String(h.kart||"").trim()||"Kart";
    if(t)m[ad]=(m[ad]||0)+t;
  });
  return Object.keys(m).map(function(ad){return{ad:ad,tutar:m[ad]};});
}
return{init:kinit,ayBorcRapor:ayBorcRapor,ayKartlar:ayKartlar};
})();


/* ===== ALTIN MODULE ===== */
var AltinModule=(function(){
var $=function(id){return document.getElementById(id);};
var _kayitlar=[],_aktif=null,_filtreAdet=null,_filtreNerde=null,_filtreDurum=null,_xlKolon=null,_xlTaslak=null,_xlAra="",_xlDisBagli=false,_guncelGramFiyat=0;
var ALTIN_GRAM={gram:1,ceyrek:1.75,yarim:3.5,tam:7,ata:7.2,bilezik:1};
var ALTIN_LABEL={gram:"Gram",ceyrek:"Çeyrek",yarim:"Yarım",tam:"Tam",ata:"Ata",bilezik:"Bilezik"};
var ALTIN_SIRASI=["gram","ceyrek","yarim","tam","ata","bilezik"];
var _altModalKoruma=0;

function apara(n){return Number(n||0).toLocaleString("tr-TR",{minimumFractionDigits:2,maximumFractionDigits:2});}
function agr(n){return Number(n||0).toLocaleString("tr-TR",{minimumFractionDigits:2,maximumFractionDigits:2});}
function auid(){return "alt"+Date.now()+"_"+Math.random().toString(36).substr(2,5);}
function atarihFmt(t){if(!t)return"";var p=t.split("-");return p[2]+"."+p[1]+"."+p[0];}
function asayiOku(v){
  if(v==null||v==="")return NaN;
  return parseFloat(String(v).trim().replace(/\s/g,"").replace(",","."));
}
function altTurAl(){
  var hid=$("alt-tur");
  var tur=hid?(hid.value||"gram"):"gram";
  return ALTIN_LABEL[tur]?tur:"gram";
}
function altTurTahmin(adet,gram){
  adet=parseFloat(adet)||0;gram=parseFloat(gram)||0;
  if(adet<=0||gram<=0)return "gram";
  var birim=gram/adet,best="gram",bestDiff=Infinity,i,t,d;
  for(i=0;i<ALTIN_SIRASI.length;i++){
    t=ALTIN_SIRASI[i];d=Math.abs((ALTIN_GRAM[t]||1)-birim);
    if(d<bestDiff){bestDiff=d;best=t;}
  }
  return bestDiff<=0.2?best:"gram";
}
function altKusurluMu(n){
  n=Number(n)||0;
  return Math.abs(n-Math.round(n))>0.001;
}
function altTamSikkeKatiMi(gram){
  var sikke=["ceyrek","yarim","tam","ata"],i,t,birim,a;
  gram=parseFloat(gram)||0;
  if(gram<=0)return false;
  for(i=0;i<sikke.length;i++){
    t=sikke[i];birim=ALTIN_GRAM[t]||1;
    a=Math.round(gram/birim);
    if(a>=1&&Math.abs(a*birim-gram)<=0.06)return true;
  }
  return false;
}
/* Eski kayit: adet 0 / yok → gramdan tur + adet cikar (adet asla 0 kalmaz) */
function altAdetTurBul(gram){
  gram=parseFloat(gram)||0;
  if(gram<=0)return {tur:"gram",adet:1};
  var best=null,i,t,birim,raw,adetInt,diff;
  var sikke=["ceyrek","yarim","tam","ata","gram"];
  for(i=0;i<sikke.length;i++){
    t=sikke[i];birim=ALTIN_GRAM[t]||1;
    raw=gram/birim;adetInt=Math.round(raw);
    if(adetInt<1)continue;
    diff=Math.abs(adetInt*birim-gram);
    if(diff<=0.06||diff/gram<=0.02){
      if(!best||diff<best.diff||(Math.abs(diff-best.diff)<0.001&&birim>best.birim)){
        best={tur:t,adet:adetInt,diff:diff,birim:birim};
      }
    }
  }
  if(best)return {tur:best.tur,adet:best.adet};
  var a=Math.round(gram*100)/100;
  if(a<0.01)a=1;
  /* Tam sayı değilse (küsur gram) → bilezik, adet her zaman 1 */
  if(altKusurluMu(a))return {tur:"bilezik",adet:1};
  return {tur:"gram",adet:a};
}
function altKayitNormalize(k){
  if(!k)return false;
  var degisti=false;
  var gram=parseFloat(k.gram)||0;
  var adet=parseFloat(k.adet);
  if(!isFinite(adet)||adet<=0){
    var bul=altAdetTurBul(gram);
    k.adet=bul.adet;
    if(!k.altinTur||!ALTIN_LABEL[k.altinTur])k.altinTur=bul.tur;
    degisti=true;
  }
  if(!k.altinTur||!ALTIN_LABEL[k.altinTur]){
    k.altinTur=altTurTahmin(k.adet,gram>0?gram:(ALTIN_GRAM.gram*(parseFloat(k.adet)||1)));
    degisti=true;
  }
  adet=parseFloat(k.adet)||0;
  if(adet<=0){k.adet=1;degisti=true;adet=1;}

  /* Küsur gram → Bilezik; adet=1, gram=girilen miktar */
  var tur=k.altinTur;
  if(gram>0&&altKusurluMu(gram)&&!altTamSikkeKatiMi(gram)&&(tur==="gram"||tur==="bilezik"||!ALTIN_LABEL[tur])){
    if(k.altinTur!=="bilezik"||parseFloat(k.adet)!==1){
      k.altinTur="bilezik";
      k.adet=1;
      degisti=true;
    }
  } else if(tur==="gram"&&adet>0&&altKusurluMu(adet)&&gram>0&&Math.abs(adet-gram)<=0.06&&!altTamSikkeKatiMi(gram)){
    k.altinTur="bilezik";
    k.adet=1;
    degisti=true;
  }
  /* Mevcut bileziklerde adet=gram yazılmışsa düzelt: adet=1 */
  if(k.altinTur==="bilezik"&&gram>0){
    if(parseFloat(k.adet)!==1){
      k.adet=1;
      degisti=true;
    }
  }
  return degisti;
}
function altKayitlariNormalize(){
  var degisti=false,i;
  for(i=0;i<_kayitlar.length;i++){
    if(altKayitNormalize(_kayitlar[i]))degisti=true;
  }
  return degisti;
}
function altGramHesapla(){
  var tur=altTurAl(),v=asayiOku(($("alt-adet")||{}).value);
  if(!v||v<=0)return 0;
  /* Bilezik: alandaki değer doğrudan gram; adet kayıtta 1 olur */
  if(tur==="bilezik")return v;
  return (ALTIN_GRAM[tur]||1)*v;
}
function altAdetAlanGuncelle(){
  var tur=altTurAl(),lbl=$("alt-adet-label"),inp=$("alt-adet");
  if(lbl)lbl.textContent=tur==="bilezik"?"Gram":"Adet";
  if(inp)inp.placeholder=tur==="bilezik"?"9.90":"1";
}
function altTurBtnGuncelle(){
  var tur=altTurAl(),hid=$("alt-tur"),btn=$("alt-tur-btn");
  if(hid)hid.value=tur;
  if(btn){
    btn.textContent=ALTIN_LABEL[tur];
    if(tur==="bilezik")btn.title="Bilezik — 1 adet, girilen miktar gramdır; tıkla, tür değiştir";
    else btn.title=ALTIN_LABEL[tur]+" ("+(ALTIN_GRAM[tur]||1)+" gr) — tıkla, tür değiştir";
  }
  altAdetAlanGuncelle();
  altGramGoster();
}
function altTurDegistir(){
  var cur=altTurAl(),idx=ALTIN_SIRASI.indexOf(cur);
  if(idx<0)idx=0;
  var hid=$("alt-tur");
  if(hid)hid.value=ALTIN_SIRASI[(idx+1)%ALTIN_SIRASI.length];
  altTurBtnGuncelle();
}
function altGramGoster(){
  var info=$("alt-gram-info"),hid=$("alt-gram");
  var tur=altTurAl(),birim=ALTIN_GRAM[tur]||1;
  var v=asayiOku(($("alt-adet")||{}).value);
  var gr=altGramHesapla();
  if(hid)hid.value=gr>0?String(Math.round(gr*100)/100):"";
  if(!info)return;
  if(!v||v<=0){
    if(tur==="bilezik")info.textContent="Bilezik: 1 adet · buraya gram miktarını girin";
    else info.textContent=ALTIN_LABEL[tur]+" = "+birim+" gr / adet  ·  Adet girin";
    return;
  }
  var metin;
  if(tur==="bilezik")metin="1 × Bilezik = "+agr(gr)+" gr";
  else metin=v+" × "+birim+" gr = "+agr(gr)+" gr";
  if(_guncelGramFiyat>0)metin+="  ·  ≈ "+apara(gr*_guncelGramFiyat)+" TL";
  info.textContent=metin;
}
function altModalAcikMi(){
  var m=$("alt-modal");
  return !!(m&&!m.classList.contains("hidden"));
}
var ALTIN_DURUM_SIRA=["elimde","satildi","gunde","hediye","elden"];
var ALTIN_DURUM_KISA={elimde:"ELİMDE",satildi:"SATILDI",gunde:"GÜNDE",hediye:"HEDİYE",elden:"ELDEN ÇIKARILDI"};
var ALTIN_DURUM_FORM={elimde:"Elimde",satildi:"Satıldı",gunde:"Günde",hediye:"Hediye",elden:"Elden çıkarıldı"};
var ALTIN_DURUM_IPUCU={elimde:"Elimde",satildi:"Satıldı",gunde:"Gün grubunda",hediye:"Hediye",elden:"Elden çıkarıldı"};
var ALTIN_DURUM_SINIF={elimde:"alt-elimde-btn",satildi:"alt-satildi-btn",gunde:"alt-gunde-btn",hediye:"alt-hediye-btn",elden:"alt-elden-btn"};
function altDurumNorm(d){
  if(ALTIN_DURUM_KISA[d])return d;
  return "elimde";
}
function altDurumSonraki(d){
  var i=ALTIN_DURUM_SIRA.indexOf(altDurumNorm(d));
  if(i<0)i=0;
  return ALTIN_DURUM_SIRA[(i+1)%ALTIN_DURUM_SIRA.length];
}
function altElimdeMi(k){return altDurumNorm(k&&k.durum)==="elimde";}
function altDurumAl(){
  var hid=$("alt-durum-val");
  return altDurumNorm(hid?(hid.value||"elimde"):"elimde");
}
function altDurumBtnGuncelle(){
  var d=altDurumAl(),hid=$("alt-durum-val"),btn=$("alt-durum-btn");
  if(hid)hid.value=d;
  if(!btn)return;
  btn.textContent=ALTIN_DURUM_FORM[d];
  ALTIN_DURUM_SIRA.forEach(function(k){btn.classList.toggle("alt-durum-btn--"+k,d===k);});
  btn.title=ALTIN_DURUM_IPUCU[d]+" — tıkla: "+ALTIN_DURUM_IPUCU[altDurumSonraki(d)];
}
function altDurumDegistir(){
  var hid=$("alt-durum-val");
  if(!hid)return;
  hid.value=altDurumSonraki(altDurumAl());
  altDurumBtnGuncelle();
}

/* 1 ons (troy) altin = 31,1034768 g; API: 1 XAU = fiyat, TRY karsiligi d.xau.try */
var TROY_ONS_GRAM = 31.1034768;
var ALTIN_FIYAT_URLS = [
  "https://cdn.jsdelivr.net/npm/@fawazahmed0/currency-api@latest/v1/currencies/xau.json",
  "https://latest.currency-api.pages.dev/v1/currencies/xau.json"
];

async function guncelAltinCek(){
  var i, r, d, x, tryPerOz, gram;
  for (i = 0; i < ALTIN_FIYAT_URLS.length; i++) {
    try {
      r = await fetch(ALTIN_FIYAT_URLS[i], { cache: "no-store" });
      if (!r.ok) continue;
      d = await r.json();
      x = d && d.xau;
      if (!x || typeof x !== "object") continue;
      tryPerOz = parseFloat(x.try);
      if (isFinite(tryPerOz) && tryPerOz > 100) {
        gram = tryPerOz / TROY_ONS_GRAM;
        _guncelGramFiyat = gram;
        if(typeof fbAltinFiyatCacheYaz==="function")fbAltinFiyatCacheYaz(gram);
        return gram;
      }
    } catch (e) {}
  }
  return _guncelGramFiyat || 0;
}

async function afbYukle(){
  if(typeof window._fbDb==="undefined"||!window._fbDb)return;
  try{
    var v=await fbRtdbOku("altin_kayitlar");
    _kayitlar=v?Object.values(v):[];
    _kayitlar.sort(function(a,b){return (b.tarih||"").localeCompare(a.tarih||"");});
    /* Kayıtlı güncel fiyat */
    if(typeof fbAltinFiyatOku==="function")_guncelGramFiyat=await fbAltinFiyatOku()||0;
    else _guncelGramFiyat=parseFloat(await fbRtdbOku("altin_guncel_fiyat"))||0;
    /* Eski adet=0 kayitlarini yeni duzene cevir ve kaydet */
    if(altKayitlariNormalize())await afbKaydet();
  }catch(e){_kayitlar=[];}
}
async function afbKaydet(){
  if(typeof window._fbDb==="undefined"||!window._fbDb)return;
  try{
    var obj={};_kayitlar.forEach(function(x){obj[x.id]=x;});
    await fbRtdbRef("altin_kayitlar").set(obj);
  }catch(e){}
}
async function afbFiyatKaydet(f){
  if(typeof window._fbDb==="undefined"||!window._fbDb)return;
  try{
    await fbRtdbRef("altin_guncel_fiyat").set(f);
    if(typeof fbAltinFiyatCacheYaz==="function")fbAltinFiyatCacheYaz(f);
  }catch(e){}
}

function altAdetMetin(k){
  var sayi=k.altinTur==="bilezik"?1:(k.adet||0);
  if(k.altinTur&&ALTIN_LABEL[k.altinTur])return sayi+" × "+ALTIN_LABEL[k.altinTur];
  return String(sayi);
}
function altNerdeMetin(k){
  var s=(k.nerdeKullanildi||"").trim();
  return s||"—";
}
function altDurumMetin(k){return ALTIN_DURUM_KISA[altDurumNorm(k&&k.durum)];}
function altFiltreUygun(k,haric){
  if(haric!=="adet"&&_filtreAdet&&!_filtreAdet[altAdetMetin(k)])return false;
  if(haric!=="nerde"&&_filtreNerde&&!_filtreNerde[altNerdeMetin(k)])return false;
  if(haric!=="durum"&&_filtreDurum&&!_filtreDurum[altDurumMetin(k)])return false;
  return true;
}
function filtreliListe(){
  return _kayitlar.filter(function(k){return altFiltreUygun(k);});
}
function kullanımSecenekleri(){
  var set={};
  _kayitlar.forEach(function(k){if(k.nerdeKullanildi)set[k.nerdeKullanildi]=1;});
  return Object.keys(set).sort(function(a,b){return a.localeCompare(b,"tr");});
}
function xlFiltreAl(kolon){
  if(kolon==="adet")return _filtreAdet;
  if(kolon==="durum")return _filtreDurum;
  return _filtreNerde;
}
function xlAktifMi(kolon){return !!xlFiltreAl(kolon);}
function xlKolonDeger(k,kolon){
  if(kolon==="adet")return altAdetMetin(k);
  if(kolon==="durum")return altDurumMetin(k);
  return altNerdeMetin(k);
}
function xlSecenekler(kolon){
  var harita={},liste=[];
  _kayitlar.forEach(function(k){
    if(!altFiltreUygun(k,kolon))return;
    var deger=xlKolonDeger(k,kolon);
    if(!harita[deger]){harita[deger]={deger:deger,sayi:0};liste.push(harita[deger]);}
    harita[deger].sayi++;
  });
  liste.sort(function(a,b){
    if(kolon==="adet"){
      var as=altAdetSira(a.deger),bs=altAdetSira(b.deger);
      if(as!==bs)return as-bs;
    } else if(kolon==="durum"){
      var ds=altDurumSira(a.deger)-altDurumSira(b.deger);
      if(ds)return ds;
    }
    return a.deger.localeCompare(b.deger,"tr");
  });
  return liste;
}
function altDurumSira(metin){
  var i;
  for(i=0;i<ALTIN_DURUM_SIRA.length;i++){if(ALTIN_DURUM_KISA[ALTIN_DURUM_SIRA[i]]===metin)return i;}
  return 99;
}
function altAdetSira(metin){
  var p=String(metin).split(" × ");
  var adet=parseFloat(p[0])||0;
  var ti=99,i;
  for(i=0;i<ALTIN_SIRASI.length;i++){if(ALTIN_LABEL[ALTIN_SIRASI[i]]===p[1]){ti=i;break;}}
  return ti*10000+adet;
}
function xlFiltreYaz(kolon,filtre){
  if(kolon==="adet")_filtreAdet=filtre;
  else if(kolon==="durum")_filtreDurum=filtre;
  else _filtreNerde=filtre;
}
function xlTaslakFiltre(){
  var tum=xlSecenekler(_xlKolon),secilen=[],i;
  for(i=0;i<tum.length;i++){if(_xlTaslak&&_xlTaslak[tum[i].deger])secilen.push(tum[i].deger);}
  if(!tum.length||secilen.length===tum.length)return null;
  var filtre={};
  secilen.forEach(function(d){filtre[d]=true;});
  return filtre;
}
function xlIkon(){
  return '<svg class="alt-xl-ikon" viewBox="0 0 16 16" width="13" height="13" aria-hidden="true"><path fill="currentColor" d="M1.5 2.2h13l-5 6.1v4.4l-3 1.4V8.3z"/></svg>';
}
function xlTh(etiket,kolon){
  var aktif=xlAktifMi(kolon);
  return '<th><span class="alt-th-ic">'+etiket+'<button type="button" class="alt-xl-btn'+(aktif?" alt-xl-btn--aktif":"")+'" data-xl="'+kolon+'" title="'+etiket+' filtresi" aria-label="'+etiket+' filtresi" aria-expanded="'+(_xlKolon===kolon?"true":"false")+'">'+xlIkon()+'</button></span></th>';
}
function xlAcButon(kolon,etiket){
  var aktif=xlAktifMi(kolon);
  return '<button type="button" class="alt-xl-ac'+(aktif?" alt-xl-btn--aktif":"")+'" data-xl="'+kolon+'">'+xlIkon()+'<span>'+etiket+'</span></button>';
}
function xlPanelHtml(){
  if(!_xlKolon||!_xlTaslak)return "";
  var tum=xlSecenekler(_xlKolon);
  var baslik=_xlKolon==="adet"?"Adet":_xlKolon==="durum"?"Durum":"Nerede kullanıldı";
  var h='<div class="alt-xl-panel" id="alt-xl-panel" role="dialog" aria-label="'+baslik+' filtresi">';
  h+='<div class="alt-xl-bas">'+baslik+'</div>';
  h+='<input type="search" class="alt-xl-ara" id="alt-xl-ara" placeholder="Ara..." value="'+hkEsc(_xlAra)+'" autocomplete="off"/>';
  h+='<label class="alt-xl-tum"><input type="checkbox" id="alt-xl-tum"/> <span>Tümünü seç</span></label>';
  h+='<div class="alt-xl-liste" id="alt-xl-liste">';
  if(!tum.length)h+='<div class="alt-xl-bos">Seçenek yok</div>';
  tum.forEach(function(s){
    var sec=!!_xlTaslak[s.deger];
    h+='<label class="alt-xl-item" data-deger="'+hkEsc(s.deger)+'"><input type="checkbox" class="alt-xl-cb"'+(sec?" checked":"")+'> <span class="alt-xl-ad">'+hkEsc(s.deger)+'</span><span class="alt-xl-sayi">'+s.sayi+'</span></label>';
  });
  h+='</div>';
  h+='<div class="alt-xl-alt"><button type="button" class="alt-xl-temiz" id="alt-xl-temiz">Temizle</button><span class="alt-xl-alt-sag"><button type="button" class="alt-xl-iptal" id="alt-xl-iptal">İptal</button><button type="button" class="alt-xl-tamam" id="alt-xl-tamam">Tamam</button></span></div>';
  h+='</div>';
  return h;
}
function xlButonBul(kolon){
  var list=document.querySelectorAll('[data-xl="'+kolon+'"]'),i,r,el;
  for(i=0;i<list.length;i++){
    el=list[i];
    if(el.offsetParent===null)continue;
    r=el.getBoundingClientRect();
    if(r.width>0&&r.height>0)return el;
  }
  return null;
}
function xlYerlestir(){
  var panel=$("alt-xl-panel"),btn=_xlKolon?xlButonBul(_xlKolon):null;
  if(!panel||!btn)return;
  var r=btn.getBoundingClientRect();
  var w=panel.offsetWidth||300;
  var h=panel.offsetHeight||320;
  var left=Math.max(8,Math.min(r.left,window.innerWidth-w-8));
  var top=r.bottom+6;
  if(top+h>window.innerHeight-8)top=Math.max(8,r.top-h-6);
  panel.style.left=left+"px";
  panel.style.top=top+"px";
}
function xlAraUygula(){
  var q=(_xlAra||"").toLocaleLowerCase("tr-TR");
  document.querySelectorAll(".alt-xl-item").forEach(function(el){
    var t=(el.dataset.deger||"").toLocaleLowerCase("tr-TR");
    el.hidden=!!(q&&t.indexOf(q)<0);
  });
  xlTumGuncelle();
}
function xlGorunenler(){
  var list=[],nodes=document.querySelectorAll(".alt-xl-item"),i;
  for(i=0;i<nodes.length;i++){if(!nodes[i].hidden)list.push(nodes[i]);}
  return list;
}
function xlTumGuncelle(){
  var tum=$("alt-xl-tum");if(!tum)return;
  var gor=xlGorunenler(),sec=0,i,cb;
  for(i=0;i<gor.length;i++){
    cb=gor[i].querySelector(".alt-xl-cb");
    if(cb&&cb.checked)sec++;
  }
  tum.checked=gor.length>0&&sec===gor.length;
  tum.indeterminate=sec>0&&sec<gor.length;
}
function xlAc(kolon){
  if(_xlKolon===kolon){xlKapat();return;}
  _xlKolon=kolon;
  _xlAra="";
  _xlTaslak={};
  xlSecenekler(kolon).forEach(function(s){
    var filtre=xlFiltreAl(kolon);
    _xlTaslak[s.deger]=!filtre||!!filtre[s.deger];
  });
  arender();
  setTimeout(function(){var i=$("alt-xl-ara");if(i)i.focus();},30);
}
function xlKapat(){
  _xlKolon=null;_xlTaslak=null;_xlAra="";
  arender();
}
function xlTamam(){
  if(!_xlKolon)return;
  xlFiltreYaz(_xlKolon,xlTaslakFiltre());
  _xlKolon=null;_xlTaslak=null;_xlAra="";
  arender();
}
function xlTemizleKolon(){
  if(!_xlKolon)return;
  xlFiltreYaz(_xlKolon,null);
  _xlKolon=null;_xlTaslak=null;_xlAra="";
  arender();
}
function xlFiltreleriTemizle(){
  _filtreAdet=null;_filtreNerde=null;_filtreDurum=null;
  _xlKolon=null;_xlTaslak=null;_xlAra="";
  arender();
}

async function durumToggle(id){
  var k=_kayitlar.find(function(x){return x.id===id;});
  if(!k)return;
  k.durum=altDurumSonraki(k.durum);
  await afbKaydet();arender();
}

function arender(){
  var eskiPanel=document.getElementById("alt-xl-panel");
  if(eskiPanel&&eskiPanel.parentNode===document.body)eskiPanel.remove();
  var c=$("altin-container");if(!c)return;
  var eskiDis=c.querySelector(".alt-tablo-dis");
  var eskiTop=eskiDis?eskiDis.scrollTop:0;
  var eskiLeft=eskiDis?eskiDis.scrollLeft:0;
  var eskiListe=c.querySelector(".alt-xl-liste");
  var eskiListeTop=eskiListe?eskiListe.scrollTop:0;
  var liste=filtreliListe();

  /* Tüm kayıtlar özeti */
  var genelAdet=_kayitlar.reduce(function(s,k){return s+(parseFloat(k.adet)||0);},0);
  var genelGram=_kayitlar.reduce(function(s,k){return s+(parseFloat(k.gram)||0);},0);
  var genelTL=_kayitlar.reduce(function(s,k){return s+(parseFloat(k.tlKarsiligi)||0);},0);
  var genelOrt=genelGram>0?(genelTL/genelGram):0;

  /* Elimdeki özeti — yalnızca durum=elimde; gün, satıldı, hediye ve elden çıkarıldı dahil değil */
  var elimde=_kayitlar.filter(altElimdeMi);
  var elimdeAdet=elimde.reduce(function(s,k){return s+(parseFloat(k.adet)||0);},0);
  var elimdeGram=elimde.reduce(function(s,k){return s+(parseFloat(k.gram)||0);},0);
  var elimdeMaliyet=elimde.reduce(function(s,k){return s+(parseFloat(k.tlKarsiligi)||0);},0);
  var elimdeOrt=elimdeGram>0?(elimdeMaliyet/elimdeGram):0;
  var elimdeGuncelDeger=_guncelGramFiyat>0?(elimdeGram*_guncelGramFiyat):0;
  var elimdeKarZarar=elimdeGuncelDeger-elimdeMaliyet;
  var elimdeKarPct=elimdeMaliyet>0?((elimdeKarZarar/elimdeMaliyet)*100):0;
  var karRenk=elimdeKarZarar>=0?"var(--green)":"var(--red)";
  var karIsaret=elimdeKarZarar>=0?"+":"";

  var h='<div class="alt-wrap">';

  /* Header — özet kartlar */
  h+='<div class="alt-header">';
  /* Bölüm 1: Tüm altın */
  h+='<div class="alt-ozet-bolum alt-ozet-bolum--tum">';
  h+='<div class="alt-ozet-baslik">TÜM ALTINIM</div>';
  h+='<div class="alt-ozet alt-ozet--tum">';
  h+='<div class="alt-oz-item"><span class="alt-oz-label">ADET</span><span class="alt-oz-val">'+genelAdet+'</span></div>';
  h+='<div class="alt-oz-item"><span class="alt-oz-label">GRAM</span><span class="alt-oz-val alt-oz-gold">'+agr(genelGram)+'</span></div>';
  h+='<div class="alt-oz-item"><span class="alt-oz-label">ÖDENEN</span><span class="alt-oz-val">'+apara(genelTL)+'</span></div>';
  h+='<div class="alt-oz-item"><span class="alt-oz-label">ORT. GR</span><span class="alt-oz-val">'+apara(genelOrt)+'</span></div>';
  h+='</div></div>';

  h+='<div class="alt-ozet-ayrac"></div>';

  /* Bölüm 2: Elimdeki — 6 metrik */
  h+='<div class="alt-ozet-bolum alt-ozet-bolum--elimde">';
  h+='<div class="alt-ozet-baslik alt-elimde-baslik" title="Gün grubu, satılan, hediye ve elden çıkarılan altın bu hesaba girmez">ELİMDEKİ ALTIN</div>';
  h+='<div class="alt-ozet alt-ozet--elimde">';
  h+='<div class="alt-oz-item"><span class="alt-oz-label">ADET</span><span class="alt-oz-val">'+elimdeAdet+'</span></div>';
  h+='<div class="alt-oz-item"><span class="alt-oz-label">GRAM</span><span class="alt-oz-val alt-oz-gold">'+agr(elimdeGram)+'</span></div>';
  h+='<div class="alt-oz-item"><span class="alt-oz-label">MALİYET</span><span class="alt-oz-val">'+apara(elimdeMaliyet)+'</span></div>';
  h+='<div class="alt-oz-item"><span class="alt-oz-label">GÜNCEL</span><span class="alt-oz-val alt-oz-gold">'+(_guncelGramFiyat>0?apara(elimdeGuncelDeger):'—')+'</span></div>';
  h+='<div class="alt-oz-item"><span class="alt-oz-label">ORT. GR</span><span class="alt-oz-val">'+apara(elimdeOrt)+'</span></div>';
  h+='<div class="alt-oz-item"><span class="alt-oz-label">KAR/ZARAR</span>';
  if(_guncelGramFiyat>0){
    h+='<span class="alt-oz-val" style="color:'+karRenk+'">'+karIsaret+apara(elimdeKarZarar)+'<small>'+karIsaret+elimdeKarPct.toFixed(0)+'%</small></span>';
  } else {
    h+='<span class="alt-oz-val">—</span>';
  }
  h+='</div>';
  h+='</div></div>';

  /* Güncel fiyat + ekle */
  h+='<div class="alt-header-aksiyon">';
  h+='<div class="alt-fiyat-kutu">';
  h+='<span class="alt-fiyat-label">GR FİYAT</span>';
  h+='<span class="alt-fiyat-val" id="alt-fiyat-val">'+(_guncelGramFiyat>0?apara(_guncelGramFiyat):'…')+'</span>';
  h+='<button class="alt-fiyat-guncelle" id="alt-fiyat-guncelle" title="Fiyatı güncelle">&#8635;</button>';
  h+='</div>';
  h+='<button class="alt-yeni-btn" id="alt-yeni-btn">+ Ekle</button>';
  h+='</div>';
  h+='</div>';

  /* Filtre — masaüstünde sütun başlığı, telefonda bu çubuk */
  var secenekler=kullanımSecenekleri();
  var filtreVar=_filtreAdet||_filtreNerde||_filtreDurum;
  h+='<div class="alt-filtre-satir'+(filtreVar?"":" alt-filtre-satir--bos")+'">';
  h+='<div class="alt-xl-mobil">'+xlAcButon("durum","Durum")+xlAcButon("adet","Adet")+xlAcButon("nerde","Nerede kullanıldı")+'</div>';
  if(filtreVar){
    var fGram=liste.reduce(function(s,k){return s+(parseFloat(k.gram)||0);},0);
    var fTL=liste.reduce(function(s,k){return s+(parseFloat(k.tlKarsiligi)||0);},0);
    var fGuncel=_guncelGramFiyat>0?fGram*_guncelGramFiyat:0;
    var parca=[];
    if(_filtreDurum)parca.push("Durum: "+Object.keys(_filtreDurum).map(hkEsc).join(", "));
    if(_filtreAdet)parca.push("Adet: "+Object.keys(_filtreAdet).length);
    if(_filtreNerde){
      var nerdeSec=Object.keys(_filtreNerde);
      parca.push("Nerede: "+(nerdeSec.length<=2?nerdeSec.map(hkEsc).join(", "):nerdeSec.length+" seçim"));
    }
    h+='<div class="alt-filtre-ozet-inline">'+parca.join(" · ")+' &nbsp;·&nbsp; '+liste.length+' kayıt &nbsp;·&nbsp; <b>'+agr(fGram)+' gr</b> &nbsp;·&nbsp; <b>'+apara(fTL)+' TL</b> &nbsp;·&nbsp; <b class="alt-filtre-guncel">güncel '+(_guncelGramFiyat>0?apara(fGuncel):"—")+'</b></div>';
    h+='<button type="button" class="alt-filtre-temiz" id="alt-filtre-temizle">Temizle</button>';
  }
  h+='</div>';

  /* Tablo */
  h+='<div class="alt-tablo-dis"><table class="alt-tablo"><thead><tr>';
  h+=xlTh("DURUM","durum")+'<th>TARİH</th>'+xlTh("ADET","adet")+'<th>GRAM</th><th>TL KARŞILIĞI</th><th>GRAM FİYATI</th><th>NASIL ALINDI</th>'+xlTh("NEREDE KULLANILDI","nerde")+'<th></th>';
  h+='</tr></thead><tbody>';
  if(!liste.length){
    h+='<tr><td colspan="9" class="alt-bos">Kayıt bulunamadı</td></tr>';
  } else {
    liste.forEach(function(k){
      var gF=k.gram>0?(k.tlKarsiligi/k.gram):0;
      var durum=altDurumNorm(k.durum);
      var durumSinif=ALTIN_DURUM_SINIF[durum]||"alt-elimde-btn";
      var satirSinif=durum==="elimde"?"":" alt-satir-"+durum;
      h+='<tr class="alt-satir'+satirSinif+'">';
      h+='<td class="alt-td-durum"><button type="button" class="alt-durum-btn '+durumSinif+'" data-id="'+k.id+'" title="'+ALTIN_DURUM_IPUCU[durum]+' — tıkla: '+ALTIN_DURUM_IPUCU[altDurumSonraki(durum)]+'">'+ALTIN_DURUM_KISA[durum]+'</button></td>';
      h+='<td class="alt-td-tarih" data-l="Tarih">'+atarihFmt(k.tarih)+'</td>';
      h+='<td class="alt-td-adet" data-l="Adet">'+hkEsc(altAdetMetin(k))+'</td>';
      h+='<td class="alt-td-gram" data-l="Gram">'+agr(k.gram)+' gr</td>';
      h+='<td class="alt-td-tl" data-l="TL">'+apara(k.tlKarsiligi)+' TL</td>';
      h+='<td class="alt-td-gf" data-l="Gr. fiyat">'+apara(gF)+' TL</td>';
      h+='<td class="alt-td-nasil" data-l="Nasıl">'+hkEsc(k.nasilAlindi||'—')+'</td>';
      h+='<td class="alt-td-nerde" data-l="Nerede"><span class="alt-tag">'+hkEsc(k.nerdeKullanildi||'—')+'</span></td>';
      h+='<td class="alt-td-aks"><button class="alt-duz-btn row-action-btn duzenle" data-id="'+k.id+'">&#9998;</button> <button class="alt-sil-btn row-action-btn sil" data-id="'+k.id+'">&#10005;</button></td>';
      h+='</tr>';
    });
  }
  h+='</tbody></table></div>';
  h+=xlPanelHtml();
  h+='</div>';

  /* Modal — tek satir: tarih|adet|tur , TL|durum(tikla) , nasil|nerede */
  var bugun=hkBugun();
  h+='<div class="bk-modal-overlay hidden" id="alt-modal"><div class="modal-box alt-form-modal">';
  h+='<div class="modal-header"><h2 class="modal-title" id="alt-modal-baslik">Altın Ekle</h2><button class="modal-close" id="alt-modal-kapat">&#10005;</button></div>';
  h+='<div class="modal-body alt-form-body">';
  h+='<div class="alt-form-uc">';
  h+='<div class="field-group alt-fg-tarih"><label class="field-label">Tarih</label><input type="date" id="alt-tarih" class="field-input" value="'+bugun+'"/></div>';
  h+='<div class="field-group alt-fg-adet"><label class="field-label" id="alt-adet-label">Adet</label>';
  h+='<input type="number" id="alt-adet" class="field-input" placeholder="1" min="0.01" step="0.01" inputmode="decimal"/></div>';
  h+='<div class="field-group alt-fg-tur"><label class="field-label">Tür</label>';
  h+='<input type="hidden" id="alt-tur" value="gram"/>';
  h+='<button type="button" class="alt-tur-btn" id="alt-tur-btn" title="Tıkla, tür değiştir">Gram</button></div>';
  h+='</div>';
  h+='<div class="alt-gram-info" id="alt-gram-info">Gram = 1 gr / adet  ·  Adet girin</div>';
  h+='<input type="hidden" id="alt-gram" value=""/>';
  h+='<div class="alt-form-cift">';
  h+='<div class="field-group"><label class="field-label">TL karşılığı</label><input type="number" id="alt-tl" class="field-input" placeholder="0" min="0" step="0.01" inputmode="decimal"/></div>';
  h+='<div class="field-group"><label class="field-label">Durum</label>';
  h+='<input type="hidden" id="alt-durum-val" value="elimde"/>';
  h+='<button type="button" class="alt-durum-cycle alt-durum-btn--elimde" id="alt-durum-btn" title="Tıkla, durum değiştir">Elimde</button></div>';
  h+='</div>';
  h+='<div class="alt-form-cift">';
  h+='<div class="field-group"><label class="field-label">Nasıl alındı</label><input type="text" id="alt-nasil" class="field-input" placeholder="Nakit, KK..." maxlength="100"/></div>';
  h+='<div class="field-group"><label class="field-label">Nerede kullanıldı</label><input type="text" id="alt-nerde" class="field-input" placeholder="Seç veya yaz..." list="alt-nerde-dl" autocomplete="off"/><datalist id="alt-nerde-dl">';
  secenekler.forEach(function(s){h+='<option value="'+hkEsc(s)+'"/>';});
  h+='</datalist></div>';
  h+='</div>';
  h+='</div>';
  h+='<div class="modal-footer"><button class="btn-secondary" id="alt-iptal">İptal</button><button class="btn-primary" id="alt-kaydet">Kaydet</button></div>';
  h+='</div></div>';

  c.innerHTML=h;
  abagla();
  var yeniDis=c.querySelector(".alt-tablo-dis");
  if(yeniDis){yeniDis.scrollTop=eskiTop;yeniDis.scrollLeft=eskiLeft;}
  var yeniListe=c.querySelector(".alt-xl-liste");
  if(yeniListe)yeniListe.scrollTop=eskiListeTop;
  var panel=$("alt-xl-panel");
  if(panel)document.body.appendChild(panel);
  xlAraUygula();
  xlYerlestir();
}

function abagla(){
  $("alt-yeni-btn").addEventListener("click",function(e){
    e.preventDefault();
    e.stopPropagation();
    amodalAc(null);
  });
  $("alt-modal-kapat").addEventListener("click",amodalKapat);
  $("alt-iptal").addEventListener("click",amodalKapat);
  $("alt-modal").addEventListener("click",function(e){
    if(e.target!==$("alt-modal"))return;
    if(Date.now()<_altModalKoruma)return;
    amodalKapat();
  });
  $("alt-kaydet").addEventListener("click",akaydet);
  var turBtn=$("alt-tur-btn"),adetEl=$("alt-adet"),durumBtn=$("alt-durum-btn");
  if(turBtn)turBtn.addEventListener("click",altTurDegistir);
  if(durumBtn)durumBtn.addEventListener("click",altDurumDegistir);
  if(adetEl){
    adetEl.addEventListener("input",altGramGoster);
    adetEl.addEventListener("change",altGramGoster);
  }
  /* Fiyat güncelle */
  $("alt-fiyat-guncelle").addEventListener("click",async function(){
    var btn=$("alt-fiyat-guncelle");
    btn.style.animation="spin 1s linear infinite";btn.disabled=true;
    var f=await guncelAltinCek();
    btn.style.animation="";btn.disabled=false;
    if(f>0){
      _guncelGramFiyat=f;
      await afbFiyatKaydet(f);
      arender();
    } else alert("Fiyat alınamadı, lütfen tekrar deneyin.");
  });
  /* Sütun filtreleri */
  var kok=$("altin-container");
  if(kok){
    kok.querySelectorAll("[data-xl]").forEach(function(btn){
      btn.addEventListener("click",function(e){
        e.preventDefault();
        e.stopPropagation();
        xlAc(btn.getAttribute("data-xl"));
      });
    });
  }
  var filtreTemiz=$("alt-filtre-temizle");
  if(filtreTemiz)filtreTemiz.addEventListener("click",function(e){e.preventDefault();e.stopPropagation();xlFiltreleriTemizle();});
  var panel=$("alt-xl-panel");
  if(panel){
    panel.addEventListener("mousedown",function(e){e.stopPropagation();});
    panel.addEventListener("click",function(e){e.stopPropagation();});
    var ara=$("alt-xl-ara");
    if(ara)ara.addEventListener("input",function(){_xlAra=ara.value;xlAraUygula();});
    var tum=$("alt-xl-tum");
    if(tum)tum.addEventListener("change",function(){
      var istenen=tum.checked;
      xlGorunenler().forEach(function(el){
        var cb=el.querySelector(".alt-xl-cb");
        if(cb)cb.checked=istenen;
        if(!_xlTaslak)return;
        if(istenen)_xlTaslak[el.dataset.deger]=true;
        else delete _xlTaslak[el.dataset.deger];
      });
      xlTumGuncelle();
    });
    panel.querySelectorAll(".alt-xl-cb").forEach(function(cb){
      cb.addEventListener("change",function(){
        var item=cb.closest(".alt-xl-item");
        if(!_xlTaslak||!item)return;
        if(cb.checked)_xlTaslak[item.dataset.deger]=true;
        else delete _xlTaslak[item.dataset.deger];
        xlTumGuncelle();
      });
    });
    var temiz=$("alt-xl-temiz");if(temiz)temiz.addEventListener("click",function(e){e.preventDefault();xlTemizleKolon();});
    var iptal=$("alt-xl-iptal");if(iptal)iptal.addEventListener("click",function(e){e.preventDefault();xlKapat();});
    var tamam=$("alt-xl-tamam");if(tamam)tamam.addEventListener("click",function(e){e.preventDefault();xlTamam();});
  }
  if(!_xlDisBagli){
    _xlDisBagli=true;
    document.addEventListener("mousedown",function(e){
      if(!_xlKolon)return;
      if(e.target.closest&&(e.target.closest("#alt-xl-panel")||e.target.closest("[data-xl]")))return;
      xlKapat();
    });
    document.addEventListener("keydown",function(e){
      if(e.key==="Escape"&&_xlKolon){e.preventDefault();xlKapat();}
    });
    window.addEventListener("resize",xlYerlestir);
  }
  var dis=document.querySelector("#altin-container .alt-tablo-dis");
  if(dis)dis.addEventListener("scroll",xlYerlestir,{passive:true});
  /* Durum toggle */
  document.querySelectorAll(".alt-durum-btn").forEach(function(btn){
    btn.addEventListener("click",function(){durumToggle(btn.dataset.id);});
  });
  document.querySelectorAll(".alt-duz-btn").forEach(function(btn){btn.addEventListener("click",function(){amodalAc(btn.dataset.id);});});
  document.querySelectorAll(".alt-sil-btn").forEach(function(btn){
    btn.addEventListener("click",function(){
      if(!confirm("Bu kaydı silmek istiyor musunuz?"))return;
      var sira=_kayitlar.findIndex(function(x){return x.id===btn.dataset.id;}),silinen=_kayitlar[sira];
      _kayitlar=_kayitlar.filter(function(x){return x.id!==btn.dataset.id;});
      if(silinen)hkGeriAlGoster("Kayıt silindi",function(){
        hkGeriKoy(_kayitlar,silinen,sira);
        afbKaydet();arender();
      });
      afbKaydet();arender();
    });
  });
}

function amodalAc(id){
  _aktif=id;
  var bugun=hkBugun();
  $("alt-modal-baslik").textContent=id?"Kaydı Düzenle":"Altın Ekle";
  $("alt-tarih").value=bugun;$("alt-adet").value="";
  $("alt-tur").value="gram";$("alt-gram").value="";
  $("alt-tl").value="";$("alt-nasil").value="";$("alt-nerde").value="";
  $("alt-durum-val").value="elimde";
  if(id){
    var k=_kayitlar.find(function(x){return x.id===id;});
    if(k){
      $("alt-tarih").value=k.tarih||bugun;
      var tur=k.altinTur&&ALTIN_LABEL[k.altinTur]?k.altinTur:altTurTahmin(k.adet,k.gram);
      $("alt-tur").value=tur;
      /* Bilezikte alanda gram gösterilir; diğerlerinde adet */
      if(tur==="bilezik")$("alt-adet").value=k.gram!=null&&k.gram!==""?k.gram:"";
      else $("alt-adet").value=k.adet!=null&&k.adet!==""?k.adet:"";
      $("alt-tl").value=k.tlKarsiligi;$("alt-nasil").value=k.nasilAlindi||"";$("alt-nerde").value=k.nerdeKullanildi||"";
      $("alt-durum-val").value=altDurumNorm(k.durum);
    }
  }
  altTurBtnGuncelle();
  altDurumBtnGuncelle();
  _altModalKoruma=Date.now()+400;
  var modal=$("alt-modal");
  if(modal){
    modal.classList.remove("hidden");
    modal.style.pointerEvents="none";
  }
  setTimeout(function(){
    var m=$("alt-modal");
    if(m&&!m.classList.contains("hidden"))m.style.pointerEvents="";
    var a=$("alt-adet");if(a)a.focus();
  },350);
}
function amodalKapat(){
  var m=$("alt-modal");
  if(m){m.classList.add("hidden");m.style.pointerEvents="";}
  _aktif=null;_altModalKoruma=0;
}

async function akaydet(){
  var tarih=$("alt-tarih").value;
  var girilen=asayiOku(($("alt-adet")||{}).value);
  var tur=altTurAl();
  var gram=altGramHesapla();
  var adet=tur==="bilezik"?1:girilen;
  var tl=asayiOku(($("alt-tl")||{}).value)||0;
  var nasil=($("alt-nasil").value||"").trim(),nerde=($("alt-nerde").value||"").trim();
  var durum=altDurumNorm(($("alt-durum-val")||{}).value);
  if(!tarih){alert("Tarih giriniz.");return;}
  if(!girilen||girilen<=0){$("alt-adet").focus();return;}
  if(!gram||gram<=0){$("alt-adet").focus();return;}
  if(!tl||tl<=0){$("alt-tl").focus();return;}
  gram=Math.round(gram*100)/100;
  var kayit={tarih:tarih,adet:adet,altinTur:tur,gram:gram,tlKarsiligi:tl,nasilAlindi:nasil,nerdeKullanildi:nerde,durum:durum};
  if(_aktif){
    var idx=_kayitlar.findIndex(function(x){return x.id===_aktif;});
    if(idx>=0){kayit.id=_aktif;_kayitlar[idx]=kayit;}
  } else {
    kayit.id=auid();_kayitlar.push(kayit);
    _kayitlar.sort(function(a,b){return (b.tarih||"").localeCompare(a.tarih||"");});
  }
  await afbKaydet();amodalKapat();arender();
}

async function ainit(){
  await afbYukle();
  arender();
  guncelAltinCek().then(function (f) {
    if (!(f > 0)) return;
    var onceki = _guncelGramFiyat || 0;
    _guncelGramFiyat = f;
    var el = $("alt-fiyat-val");
    if (el) el.textContent = apara(f) + " TL";
    /* Modal acikken tam yenileme formu kapatmasin */
    if(!altModalAcikMi())arender();
    else altGramGoster();
    if (!onceki || Math.abs(f - onceki) > 50) {
      afbFiyatKaydet(f);
    }
  });
}
return{init:ainit};
})();


/* ===== VEFA MODULE ===== */
var VefaModule=(function(){
var $=function(id){return document.getElementById(id);};
var _uyeler=[],_aylar=[],_borclar=[],_altinDurum={},_gramFiyat=0,_vfModalKoruma=0,_disOdak="";
var _gorunum="odeme";
var _parcaFiltre="hepsi";
var AY_TR=["Ocak","Şubat","Mart","Nisan","Mayıs","Haziran","Temmuz","Ağustos","Eylül","Ekim","Kasım","Aralık"];
var TIP_GR={gram:1.00,ceyrek:1.75,yarim:3.50,tam:7.00};
var TIP_AD={gram:"1 GRAM",ceyrek:"1 ÇEYREK",yarim:"1 YARIM",tam:"1 TAM",nakit:"NAKİT"};
var TIP_KISA={gram:"GRAM",ceyrek:"ÇEYREK",yarim:"YARIM",tam:"TAM",nakit:"NAKİT"};
var ALTIN_TIPLER=["gram","ceyrek","yarim","tam"];
var TUM_TIPLER=["gram","ceyrek","yarim","tam","nakit"];

function p(n){return Number(n||0).toLocaleString("tr-TR",{minimumFractionDigits:2,maximumFractionDigits:2});}
function pKisa(n){
  var x=Number(n||0);
  if(!isFinite(x))x=0;
  if(Math.abs(x-Math.round(x))<0.005)return Math.round(x).toLocaleString("tr-TR");
  return p(x);
}
function uid(){return "vf"+Date.now()+"_"+Math.random().toString(36).substr(2,5);}
function ayLbl(k){var s=k.split("-");return AY_TR[parseInt(s[1])-1]+" "+s[0];}
/* Ekranda en son ödeme üstte, ilk ödeme altta. Aynı ayda son eklenen üstte. */
function ayEkranSirasi(liste){
  return (liste||[]).map(function(a,i){return {a:a,i:i};}).sort(function(x,y){
    var k=String(y.a&&y.a.key||"").localeCompare(String(x.a&&x.a.key||""));
    if(k)return k;
    return y.i-x.i;
  }).map(function(x){return x.a;});
}
function kisaAdMap(uyeler){
  var liste=uyeler||[];
  var ilk=liste.map(function(u){
    var parca=String(u&&u.ad||"").trim().split(/\s+/);
    return parca[0]||"";
  });
  var say={};
  ilk.forEach(function(a){say[a]=(say[a]||0)+1;});
  var out={};
  liste.forEach(function(u,i){
    if(!u)return;
    var parca=String(u.ad||"").trim().split(/\s+/);
    var ad=ilk[i]||u.ad||"";
    if(say[ilk[i]]>1&&parca.length>1)ad=ilk[i]+" "+parca[parca.length-1].charAt(0)+".";
    out[u.id]=ad;
  });
  return out;
}
/* Aynı ayda birden fazla kayıt olabilir. Ay anahtarı kimlik değildir. */
function ayListe(v){
  var ham;
  if(Array.isArray(v))ham=v;
  else if(v&&typeof v==="object"){
    ham=Object.keys(v).sort(function(a,b){
      var na=parseInt(a,10),nb=parseInt(b,10);
      if(String(na)===a&&String(nb)===b)return na-nb;
      return String(a).localeCompare(String(b));
    }).map(function(k){return v[k];});
  }else ham=[];
  var kullanilan={};
  var liste=[];
  ham.forEach(function(a,i){
    if(!a||typeof a!=="object")return;
    var id=a.id?String(a.id):"";
    if(!id||kullanilan[id]){
      var temel="ay_"+(a.key||String(i));
      id=temel;
      var n=2;
      while(kullanilan[id]){id=temel+"_"+n;n++;}
    }
    kullanilan[id]=1;
    a.id=id;
    liste.push(a);
  });
  return liste;
}
function ayniAySayisi(key, haricId){
  var n=0;
  _aylar.forEach(function(a){
    if(a&&a.key===key&&a.id!==haricId)n++;
  });
  return n;
}
function ayBul(id){
  if(!id)return null;
  for(var i=0;i<_aylar.length;i++){
    if(_aylar[i]&&_aylar[i].id===id)return _aylar[i];
  }
  return null;
}
function ayKaydet(liste, kayit){
  var id=kayit&&kayit.id?String(kayit.id):"";
  var obj={
    id:id||uid(),
    key:kayit.key,
    toplamOdeme:Number(kayit.toplamOdeme)||0,
    odemeler:kayit.odemeler||{},
    yatirimlar:kayit.yatirimlar||[]
  };
  var idx=id?liste.findIndex(function(a){return a&&a.id===id;}):-1;
  if(idx>=0)liste[idx]=obj;
  else liste.push(obj);
  return obj;
}
/* Kişi başı: o ayki toplam, ödemesi seçilen üye sayısına bölünür. Sonradan eklenen ve seçilmeyen üye payı düşürmez. */
function odeyenSayisi(ay, uyeler){
  var kisiler=uyeler||[];
  if(!ay||!ay.odemeler) return 0;
  var n=0;
  kisiler.forEach(function(u){
    if(u&&ay.odemeler[u.id]) n++;
  });
  return n;
}
function kisiBasiTutar(ay, uyeler){
  var n=odeyenSayisi(ay, uyeler);
  if(n<=0) return 0;
  return (Number(ay.toplamOdeme)||0)/n;
}
function kisiBasiOdeme(ay){return kisiBasiTutar(ay, _uyeler);}
/* Üyenin aylık ortalaması: ödediği tutarların ay sayısına bölümü. Hiç ödemediyse tutar yok. */
function vefaUyeOrtalamalari(uyeler, aylar){
  var liste=aylar||[];
  var kisiler=uyeler||[];
  var n=liste.length;
  return kisiler.map(function(u){
    if(!n||!u) return null;
    var top=0;
    liste.forEach(function(ay){
      if(ay&&ay.odemeler&&ay.odemeler[u.id]) top+=kisiBasiTutar(ay, kisiler);
    });
    if(!(top>0)) return null;
    return top/n;
  });
}

/* Gram hesapla — sadece altın tipleri için */
function yGram(y){
  if(y.tip==="nakit") return 0;
  return (y.adet||0)*(TIP_GR[y.tip]||0);
}
/* Güncel değer:
   Altın → adet × tip_gram × gram_fiyat
   Nakit → nakitTL (nominal, değişmez) */
function yDeger(y){
  if(y.tip==="nakit") return y.nakitTL||0;
  return _gramFiyat>0 ? ((y.adet||0)*(TIP_GR[y.tip]||0)*_gramFiyat) : 0;
}

function tumY(){
  var r=[];
  _aylar.forEach(function(a){(a.yatirimlar||[]).forEach(function(y){r.push(y);});});
  return r;
}

/* Altın özeti — sadece altın tipleri */
function altinOzet(){
  var o={toplam_adet:0,toplam_gram:0,maliyet:0,guncel_deger:0};
  var tipDetay={};
  ALTIN_TIPLER.forEach(function(t){tipDetay[t]={adet:0,gram:0,deger:0};});
  tumY().filter(function(y){return y.tip!=="nakit";}).forEach(function(y){
    o.toplam_adet+=(y.adet||0);
    o.toplam_gram+=yGram(y);
    o.guncel_deger+=yDeger(y);
    if(tipDetay[y.tip]){
      tipDetay[y.tip].adet+=(y.adet||0);
      tipDetay[y.tip].gram+=yGram(y);
      tipDetay[y.tip].deger+=yDeger(y);
    }
  });
  /* Maliyet = toplam ödeme - nakit */
  var nakitToplam=tumY().filter(function(y){return y.tip==="nakit";}).reduce(function(s,y){return s+(y.nakitTL||0);},0);
  o.maliyet=tTahsilat()-nakitToplam;
  o.tipDetay=tipDetay;
  return o;
}

/* Nakit özeti */
function nakitOzet(){
  var liste=tumY().filter(function(y){return y.tip==="nakit";});
  return {
    toplam: liste.reduce(function(s,y){return s+(y.nakitTL||0);},0),
    adet: liste.length,
    liste: liste
  };
}

/* Altın parçaları — gruptan alınan her adet, küçükten büyüğe */
function borcDizi(v){
  if(!v)return [];
  if(Array.isArray(v))return v;
  if(typeof v==="object"){
    return Object.keys(v).sort(function(a,b){
      var na=parseInt(a,10),nb=parseInt(b,10);
      if(isNaN(na)||isNaN(nb))return String(a).localeCompare(String(b));
      return na-nb;
    }).map(function(k){return v[k];});
  }
  return [];
}
function borcNorm(b){
  if(!b||typeof b!=="object")return null;
  var tip=ALTIN_TIPLER.indexOf(b.tip)>=0?b.tip:"ceyrek";
  var kapsam=b.kapsam==="grup"?"grup":"dis";
  var durum=b.durum==="iade"?"iade":"disarida";
  var adet=parseInt(b.adet,10);
  if(!adet||adet<1)adet=1;
  return {
    id:b.id||uid(),
    kisi:String(b.kisi||"").trim(),
    uyeId:b.uyeId||"",
    kapsam:kapsam,
    tip:tip,
    adet:adet,
    tarih:b.tarih||"",
    durum:durum,
    iadeTarih:durum==="iade"?(b.iadeTarih||""):"",
    not:String(b.not||"").trim()
  };
}
function durumKayitNorm(v){
  if(!v||typeof v!=="object")return null;
  if(v.durum!=="borc")return null;
  if(v.dis===true||v.uyeId==="__dis")return {durum:"borc",uyeId:"",dis:true,disAd:String(v.disAd||"").trim()};
  return {durum:"borc",uyeId:v.uyeId||""};
}
function bosTip(){
  var t={};ALTIN_TIPLER.forEach(function(k){t[k]=0;});
  return t;
}
function parcaDurum(id){
  var s=_altinDurum[id];
  if(!s||s.durum!=="borc")return {durum:"elimde",uyeId:"",dis:false,disAd:""};
  if(s.dis)return {durum:"borc",uyeId:"",dis:true,disAd:String(s.disAd||"")};
  return {durum:"borc",uyeId:s.uyeId||"",dis:false,disAd:""};
}
function uyeAd(id){
  var u=_uyeler.find(function(x){return x.id===id;});
  return u?u.ad:(id?"Eski üye":"");
}
function uyeBul(ad){
  var n=(ad||"").trim().toLocaleLowerCase("tr-TR");
  if(!n)return null;
  return _uyeler.find(function(u){return (u.ad||"").trim().toLocaleLowerCase("tr-TR")===n;})||null;
}
function altinParcalari(){
  var liste=[];
  var aylar=_aylar.slice().sort(function(a,b){return String(a.key||"").localeCompare(String(b.key||""));});
  aylar.forEach(function(ay){
    (ay.yatirimlar||[]).forEach(function(y,yi){
      if(!y||y.tip==="nakit"||!TIP_GR[y.tip])return;
      var adet=parseInt(y.adet,10)||0;
      if(adet<1)return;
      if(!y.id)y.id=String(ay.key||"ay")+"_"+yi+"_"+y.tip;
      var n=1;
      for(;n<=adet;n++){
        liste.push({id:y.id+"~"+n,tip:y.tip,gram:TIP_GR[y.tip],ay:ay.key||""});
      }
    });
  });
  liste.sort(function(a,b){
    if(a.gram!==b.gram)return a.gram-b.gram;
    if(a.ay!==b.ay)return String(a.ay).localeCompare(String(b.ay));
    return String(a.id).localeCompare(String(b.id));
  });
  return liste;
}
function borclariParcalaraYedir(){
  if(Object.keys(_altinDurum).length)return;
  var acik=_borclar.filter(function(b){return b.durum!=="iade";});
  if(!acik.length)return;
  var parcalar=altinParcalari();
  var dolu={};
  acik.forEach(function(b){
    var kalan=b.adet||0;
    var uye=b.uyeId||((uyeBul(b.kisi)||{}).id)||"";
    parcalar.forEach(function(pc){
      if(kalan<=0||pc.tip!==b.tip||dolu[pc.id])return;
      _altinDurum[pc.id]={durum:"borc",uyeId:uye};
      dolu[pc.id]=1;
      kalan--;
    });
  });
}
function tipChipHtml(adetMap){
  var parts=[];
  ALTIN_TIPLER.forEach(function(t){
    var n=adetMap[t]||0;
    if(n>0)parts.push('<span class="vf2-tip-tag vf2-tip-'+t+'"><b class="vf2-adet-n">'+n+'</b> × '+TIP_KISA[t]+'</span>');
  });
  return parts.join('<span class="vf2-tip-ayrac"> / </span>');
}
function parcaOzet(){
  var parcalar=altinParcalari();
  var elimde={adet:0,gram:0,deger:0,tip:bosTip()};
  var borc={adet:0,gram:0,deger:0,tip:bosTip()};
  var kimde={};
  var secilmedi={adet:0,gram:0,deger:0,tip:bosTip()};
  var disIsimsiz={adet:0,gram:0,deger:0,tip:bosTip()};
  parcalar.forEach(function(pc){
    var st=parcaDurum(pc.id);
    var deger=_gramFiyat>0?pc.gram*_gramFiyat:0;
    var hedef=st.durum==="borc"?borc:elimde;
    hedef.adet++;
    hedef.gram+=pc.gram;
    hedef.deger+=deger;
    hedef.tip[pc.tip]++;
    if(st.durum!=="borc")return;
    var ad="",anahtar="";
    if(st.dis){
      ad=String(st.disAd||"").trim();
      if(!ad){
        disIsimsiz.adet++;disIsimsiz.gram+=pc.gram;disIsimsiz.deger+=deger;disIsimsiz.tip[pc.tip]++;
        return;
      }
      anahtar="dis:"+ad.toLocaleLowerCase("tr-TR");
    } else if(!st.uyeId){
      secilmedi.adet++;secilmedi.gram+=pc.gram;secilmedi.deger+=deger;secilmedi.tip[pc.tip]++;
      return;
    } else {
      ad=uyeAd(st.uyeId);
      anahtar="uye:"+st.uyeId;
    }
    if(!kimde[anahtar])kimde[anahtar]={ad:ad,adet:0,gram:0,deger:0,tip:bosTip()};
    var k=kimde[anahtar];
    k.adet++;k.gram+=pc.gram;k.deger+=deger;k.tip[pc.tip]++;
  });
  var kisiler=Object.keys(kimde).map(function(id){return kimde[id];});
  kisiler.sort(function(a,b){return b.gram-a.gram||String(a.ad).localeCompare(String(b.ad),"tr");});
  return {parcalar:parcalar,elimde:elimde,borc:borc,kisiler:kisiler,secilmedi:secilmedi,disIsimsiz:disIsimsiz,acikKayit:borc.adet};
}
function borcDurumOzet(){return parcaOzet();}
function konumBtn(filtre, etiket, gram, ekstra){
  var id=vfKonumFiltreId(filtre);
  var uyari=gram<-0.001?" vf2-konum-uyari":"";
  var aktif=_parcaFiltre===id?" vf2-filtre-aktif":"";
  return '<button type="button" class="vf2-konum-btn'+uyari+aktif+'" data-gor="durum" data-pfiltre="'+id+'"><span class="vf2-konum-l">'+hkEsc(etiket)+'</span><span class="vf2-konum-v">'+p(gram)+' gr</span>'+(ekstra||"")+'</button>';
}
function parcaYanOzet(oz){
  var h='<aside class="vf2-parca-ozet">';
  h+='<div class="vf2-yan-kart"><div class="vf2-yan-bas">Elimizde</div>';
  h+='<div class="vf2-yan-gram">'+p(oz.elimde.gram)+' gr</div>';
  h+='<div class="vf2-yan-chips">'+(tipChipHtml(oz.elimde.tip)||'<span class="vf2-td-bos">—</span>')+'</div>';
  if(_gramFiyat>0)h+='<div class="vf2-yan-tl">'+pKisa(oz.elimde.deger)+' TL</div>';
  h+='</div>';
  h+='<div class="vf2-yan-kart vf2-yan-kart-borc"><div class="vf2-yan-bas">Borç</div>';
  h+='<div class="vf2-yan-gram">'+p(oz.borc.gram)+' gr</div>';
  h+='<div class="vf2-yan-chips">'+(tipChipHtml(oz.borc.tip)||'<span class="vf2-td-bos">—</span>')+'</div>';
  if(_gramFiyat>0)h+='<div class="vf2-yan-tl">'+pKisa(oz.borc.deger)+' TL</div>';
  h+='</div>';
  h+='<div class="vf2-yan-kart"><div class="vf2-yan-bas">Kimde</div>';
  if(!oz.kisiler.length&&!oz.secilmedi.adet&&!(oz.disIsimsiz&&oz.disIsimsiz.adet)){
    h+='<div class="vf2-yan-bos">Borç verilen altın yok. Hepsi elimizde.</div>';
  } else {
    oz.kisiler.forEach(function(k){
      h+='<div class="vf2-yan-kisi"><div class="vf2-yan-kisi-ad">'+hkEsc(k.ad)+'</div>';
      h+='<div class="vf2-yan-chips">'+(tipChipHtml(k.tip)||"")+'</div>';
      h+='<div class="vf2-yan-kisi-gr">'+p(k.gram)+' gr'+(_gramFiyat>0?" · "+pKisa(k.deger)+" TL":"")+'</div></div>';
    });
    if(oz.secilmedi.adet){
      h+='<div class="vf2-yan-kisi"><div class="vf2-yan-kisi-ad">Kişi seçilmedi</div>';
      h+='<div class="vf2-yan-chips">'+(tipChipHtml(oz.secilmedi.tip)||"")+'</div>';
      h+='<div class="vf2-yan-kisi-gr">'+p(oz.secilmedi.gram)+' gr</div></div>';
    }
    if(oz.disIsimsiz&&oz.disIsimsiz.adet){
      h+='<div class="vf2-yan-kisi"><div class="vf2-yan-kisi-ad">Grup dışı (isim yok)</div>';
      h+='<div class="vf2-yan-chips">'+(tipChipHtml(oz.disIsimsiz.tip)||"")+'</div>';
      h+='<div class="vf2-yan-kisi-gr">'+p(oz.disIsimsiz.gram)+' gr</div></div>';
    }
  }
  h+='</div></aside>';
  return h;
}
function parcaFiltreHtml(oz){
  var elimde=Math.max(0,(oz.parcalar||[]).length-(oz.borc.adet||0));
  function chip(id, ad, n){
    return '<button type="button" class="vf2-filtre-btn'+(_parcaFiltre===id?" vf2-filtre-aktif":"")+'" data-pfiltre="'+id+'">'+ad+' <span>'+n+'</span></button>';
  }
  return '<div class="vf2-filtre">'+chip("hepsi","Tümü",oz.parcalar.length)+chip("elimde","Elimde",elimde)+chip("borc","Borç",oz.borc.adet||0)+'</div>';
}
function borcPanelHtml(oz){
  var salt=vefaSalt();
  var h='<div class="vf2-durum-panel'+(_gorunum==="durum"?"":" vf2-gizli")+'">';
  h+='<div class="vf2-durum-baslik"><span class="vf2-kolon-baslik">ALTINLAR</span>';
  if(salt){
    h+='<span class="vf2-durum-acik">Salt okunur. Kimde olduğunu buradan görürsünüz.</span>';
  } else {
    h+='<span class="vf2-durum-acik vf2-durum-uzun">Gruptan alınan altınlar küçükten büyüğe dizilir. Hepsi elimde başlar. Tıklayınca borç olur; sağından kime verildiği seçilir. Listenin sonunda Grup dışı vardır, seçince isim elle yazılır.</span>';
    h+='<span class="vf2-durum-acik vf2-durum-kisa">Duruma dokunun. Borç olunca kime verildiğini seçin.</span>';
  }
  h+='</div>';
  if(oz.parcalar.length)h+=parcaFiltreHtml(oz);
  h+='<div class="vf2-parca-yerlesim">';
  h+='<div class="vf2-parca-liste-wrap">';
  var gorunen=oz.parcalar.filter(function(pc){
    var borc=parcaDurum(pc.id).durum==="borc";
    if(_parcaFiltre==="borc")return borc;
    if(_parcaFiltre==="elimde")return !borc;
    return true;
  });
  if(!oz.parcalar.length){
    h+='<div class="vf2-bos">Henüz vefa altını yok. Aylık ödemelerden yatırım ekleyin.</div>';
  } else if(!gorunen.length){
    h+='<div class="vf2-bos vf2-bos-kisa">Bu süzgeçte altın yok.</div>';
  } else {
    h+='<div class="vf2-parca-baslik"><span>ALTIN</span><span>DURUM</span><span>KİME</span></div>';
    h+='<div class="vf2-parca-liste">';
    gorunen.forEach(function(pc){
      var st=parcaDurum(pc.id);
      var borc=st.durum==="borc";
      h+='<div class="vf2-parca-satir'+(borc?" vf2-parca-satir-borc":"")+'">';
      h+='<div class="vf2-parca-altin"><b>'+TIP_AD[pc.tip]+'</b><span>'+p(pc.gram)+' gr'+(pc.ay&&String(pc.ay).indexOf("-")>0?" · "+ayLbl(pc.ay):"")+'</span></div>';
      if(vefaSalt()) h+='<span class="alt-durum-btn '+(borc?"vf2-parca-borc":"alt-elimde-btn")+'">'+(borc?"BORÇ":"ELİMDE")+'</span>';
      else h+='<button type="button" class="alt-durum-btn '+(borc?"vf2-parca-borc":"alt-elimde-btn")+'" data-parca="'+hkEsc(pc.id)+'" title="'+(borc?"Tıkla, elime al":"Tıkla, borç yap")+'">'+(borc?"BORÇ":"ELİMDE")+'</button>';
      h+='<div class="vf2-kime">';
      h+='<select class="vf2-kisi-sec" data-parca="'+hkEsc(pc.id)+'"'+(vefaSalt()||!borc?" disabled":"")+' aria-label="Kime verildi">';
      h+='<option value="">'+(borc?"Seçin":"—")+'</option>';
      _uyeler.forEach(function(u){
        h+='<option value="'+hkEsc(u.id)+'"'+(!st.dis&&st.uyeId===u.id?" selected":"")+'>'+hkEsc(u.ad)+'</option>';
      });
      if(borc&&!st.dis&&st.uyeId&&!_uyeler.some(function(u){return u.id===st.uyeId;})){
        h+='<option value="'+hkEsc(st.uyeId)+'" selected>Eski üye</option>';
      }
      h+='<option value="__dis"'+(st.dis?" selected":"")+'>Grup dışı</option>';
      h+='</select>';
      if(borc&&st.dis){
        h+='<input class="vf2-dis-ad" data-parca="'+hkEsc(pc.id)+'" type="text" maxlength="80" autocomplete="off" placeholder="İsim yazın" value="'+hkEsc(st.disAd)+'" aria-label="Grup dışı isim"'+(vefaSalt()?" readonly":"")+'>';
      }
      h+='</div></div>';
    });
    h+='</div>';
  }
  h+='</div>';
  h+=parcaYanOzet(oz);
  h+='</div></div>';
  return h;
}

function tTahsilat(){
  return _aylar.reduce(function(s,ay){
    return s+_uyeler.reduce(function(s2,u){
      return s2+((ay.odemeler&&ay.odemeler[u.id])?kisiBasiOdeme(ay):0);
    },0);
  },0);
}
function tDeger(){return tumY().reduce(function(s,y){return s+yDeger(y);},0);}

function vefaSalt(){return !!(window._hkVefaSahipUid);}
async function vefaOku(path){
  if(vefaSalt()&&typeof fbVefaPaylasilanOku==="function") return fbVefaPaylasilanOku(path);
  return fbRtdbOku(path);
}
async function fbYukle(){
  if(!window._fbDb)return;
  var salt=vefaSalt();
  try{
    var d={};
    var v=await vefaOku("vefa2");
    if(v!=null&&typeof v==="object"&&Object.keys(v).length>0){d=v;}
    if(Object.keys(d).length===0){
      try{
        var v2=await vefaOku("vefa");
        if(v2!=null&&typeof v2==="object"){d=v2;}
      }catch(e2){}
    }
    /* Uye listesi yok ama odeme varsa kimlikler (u1..u4) sahipsiz kalmasin */
    var varsayilan=d.aylar?["u1","u2","u3","u4"].map(function(id,i){return {id:id,ad:"Üye "+(i+1),rol:"Üye"};}):[];
    /* Bulut hali bilinmiyorsa varsayilan uyeler gercek uyelerin yerine gecmesin */
    _uyeler=d.uyeler||(salt||!HK_KUYRUK.okunduMu("vefa2")?[]:varsayilan);
    _aylar=ayListe(d.aylar);
    _borclar=borcDizi(d.borclar).map(borcNorm).filter(Boolean);
    _altinDurum={};
    if(d.altinDurum&&typeof d.altinDurum==="object"){
      Object.keys(d.altinDurum).forEach(function(k){
        var n=durumKayitNorm(d.altinDurum[k]);
        if(n)_altinDurum[k]=n;
      });
    }
    borclariParcalaraYedir();
    if(salt) _gramFiyat=parseFloat(await vefaOku("altin_guncel_fiyat"))||0;
    else if(typeof fbAltinFiyatOku==="function")_gramFiyat=await fbAltinFiyatOku()||0;
    else _gramFiyat=(await fbRtdbOku("altin_guncel_fiyat"))||0;
  }catch(e){}
}
async function fbKaydet(){
  if(vefaSalt())return;
  if(!window._fbDb)return;
  try{await fbRtdbRef("vefa2").set({uyeler:_uyeler,aylar:_aylar,borclar:_borclar,altinDurum:_altinDurum});}catch(e){}
}

/* ── VEFA EXCEL ── */
var _vfExcelBusy=false;
function tipYazi(tip){
  var parts=[];
  ALTIN_TIPLER.forEach(function(t){
    var n=tip&&tip[t]||0;
    if(n>0)parts.push(n+" × "+TIP_KISA[t]);
  });
  return parts.length?parts.join(" / "):"—";
}
function vefaExcelModel(){
  var sirali=_aylar.slice().sort(function(a,b){return String(a.key||"").localeCompare(String(b.key||""));});
  var tah=tTahsilat();
  var deg=tDeger();
  var altin=altinOzet();
  var nakit=nakitOzet();
  var oz=parcaOzet();
  var degerBilinmiyor=_gramFiyat<=0&&altin.toplam_adet>0;
  var uyeler=_uyeler.map(function(u){
    var odenen=0, aySay=0;
    sirali.forEach(function(ay){
      if(ay.odemeler&&ay.odemeler[u.id]){
        odenen+=kisiBasiOdeme(ay);
        aySay+=1;
      }
    });
    return {ad:u.ad||"Üye", rol:u.rol||"Üye", odenen:odenen, ay:aySay, pay:tah>0?odenen/tah:0};
  });
  var aySatir=sirali.map(function(ay){
    var kp=kisiBasiOdeme(ay);
    var tahsil=0;
    var uyeTutar=_uyeler.map(function(u){
      var od=!!(ay.odemeler&&ay.odemeler[u.id]);
      if(od)tahsil+=kp;
      return od?kp:0;
    });
    return {ay:ayLbl(ay.key), ayTutari:ay.toplamOdeme||0, kisiBasi:kp, tahsil:tahsil, uyeTutar:uyeTutar,
      odedi:_uyeler.map(function(u){return !!(ay.odemeler&&ay.odemeler[u.id]);})};
  });
  var yatirimlar=[];
  var nakitKalem=[];
  sirali.forEach(function(ay){
    (ay.yatirimlar||[]).forEach(function(y){
      if(!y)return;
      if(y.tip==="nakit"){
        var tutar=y.nakitTL||0;
        nakitKalem.push({ay:ayLbl(ay.key), tutar:tutar, aciklama:y.aciklama||""});
        yatirimlar.push({ay:ayLbl(ay.key), ad:"Nakit", adet:0, gram:0, deger:tutar, aciklama:y.aciklama||"", nakit:true});
      } else if(TIP_GR[y.tip]){
        yatirimlar.push({ay:ayLbl(ay.key), ad:TIP_AD[y.tip]||y.tip, adet:y.adet||0, gram:yGram(y), deger:yDeger(y), aciklama:"", nakit:false, tip:y.tip});
      }
    });
  });
  var parcalar=oz.parcalar.map(function(pc,i){
    var st=parcaDurum(pc.id);
    var durum="Elimde", kim="—";
    if(st.durum==="borc"){
      durum="Borç";
      if(st.dis){
        var ad=String(st.disAd||"").trim();
        kim=ad?(ad+" (grup dışı)"):"Grup dışı (isim yok)";
      } else if(st.uyeId) kim=uyeAd(st.uyeId)||"Eski üye";
      else kim="Kişi seçilmedi";
    }
    return {
      sira:i+1, cins:TIP_AD[pc.tip]||pc.tip, gram:pc.gram,
      ay:pc.ay&&String(pc.ay).indexOf("-")>0?ayLbl(pc.ay):"—",
      durum:durum, kim:kim, deger:_gramFiyat>0?pc.gram*_gramFiyat:0
    };
  });
  return {
    gramFiyat:_gramFiyat, degerBilinmiyor:degerBilinmiyor,
    tahsilat:tah, maliyet:altin.maliyet, nakitToplam:nakit.toplam,
    altinDeger:altin.guncel_deger, deger:deg, kz:deg-tah,
    altin:altin, nakitKalem:nakitKalem, uyeler:uyeler, uyeAdlari:_uyeler.map(function(u){return u.ad||"Üye";}),
    uyeKisa:(function(){var m=kisaAdMap(_uyeler);return _uyeler.map(function(u){return m[u.id]||u.ad||"Üye";});})(),
    aylar:aySatir, yatirimlar:yatirimlar, konum:oz, parcalar:parcalar
  };
}
/* Altını elinde tutanlar; kişisi ya da adı girilmeyenler de listede kalır. */
function vefaBorcKisileri(konum){
  var kimler=(konum.kisiler||[]).slice();
  if(konum.secilmedi&&konum.secilmedi.adet) kimler.push(Object.assign({},konum.secilmedi,{ad:"Kişi seçilmedi"}));
  if(konum.disIsimsiz&&konum.disIsimsiz.adet) kimler.push(Object.assign({},konum.disIsimsiz,{ad:"Grup dışı (isim yok)"}));
  return kimler;
}
function vefaExcelStilleri(){
  return {
    numFmts:[
      {id:164,code:'#,##0.00" ₺"'},
      {id:165,code:"0.0%"},
      {id:166,code:'#,##0.00" gr"'}
    ],
    fonts:[
      {sz:11,name:"Calibri",color:"FF1F2933"},
      {sz:18,name:"Calibri",color:"FF1B365D",bold:1},
      {sz:12,name:"Calibri",color:"FF6B5420",bold:1},
      {sz:9,name:"Calibri",color:"FF5B6B7A"},
      {sz:10,name:"Calibri",color:"FFFFFFFF",bold:1},
      {sz:9,name:"Calibri",color:"FF1B365D",bold:1},
      {sz:10,name:"Calibri",color:"FF1F2933"},
      {sz:10,name:"Calibri",color:"FF1F2933",bold:1},
      {sz:9,name:"Calibri",color:"FF5B6B7A",italic:1},
      {sz:10,name:"Calibri",color:"FF067647",bold:1},
      {sz:10,name:"Calibri",color:"FFB42318",bold:1},
      {sz:10,name:"Calibri",color:"FF1B365D",bold:1},
      {sz:10,name:"Calibri",color:"FF6B5420",bold:1}
    ],
    fills:[
      {none:true},{gray125:true},
      {fg:"FFFBF8F2"},{fg:"FF1B365D"},{fg:"FFF3E6C4"},
      {fg:"FFFFFFFF"},{fg:"FFF7F4EC"},{fg:"FFE7F6EE"},
      {fg:"FFFDECEC"},{fg:"FFE8E0C8"}
    ],
    borders:[
      {},
      {style:"thin",color:"FFE4D7B8"},
      {style:"thin",color:"FFC4A35A"}
    ],
    xfs:[
      {font:0,fill:0,border:0},
      {font:1,fill:2,border:0,align:{h:"left",v:"center"}},
      {font:2,fill:2,border:0,align:{h:"left",v:"center"}},
      {font:3,fill:2,border:0,align:{h:"left",v:"center"}},
      {font:4,fill:3,border:0,align:{h:"left",v:"center"}},
      {font:5,fill:4,border:2,align:{h:"center",v:"center",wrap:1}},
      {font:5,fill:4,border:2,align:{h:"left",v:"center",wrap:1}},
      {font:7,fill:5,border:1,align:{h:"left",v:"center"}},
      {font:7,fill:6,border:1,align:{h:"left",v:"center"}},
      {font:6,fill:5,border:1,align:{h:"left",v:"center"}},
      {font:6,fill:6,border:1,align:{h:"left",v:"center"}},
      {font:6,fill:5,border:1,numFmt:164,align:{h:"right",v:"center"}},
      {font:6,fill:6,border:1,numFmt:164,align:{h:"right",v:"center"}},
      {font:6,fill:5,border:1,numFmt:166,align:{h:"right",v:"center"}},
      {font:6,fill:6,border:1,numFmt:166,align:{h:"right",v:"center"}},
      {font:6,fill:5,border:1,numFmt:3,align:{h:"right",v:"center"}},
      {font:6,fill:6,border:1,numFmt:3,align:{h:"right",v:"center"}},
      {font:6,fill:5,border:1,numFmt:165,align:{h:"right",v:"center"}},
      {font:6,fill:6,border:1,numFmt:165,align:{h:"right",v:"center"}},
      {font:9,fill:7,border:1,numFmt:164,align:{h:"right",v:"center"}},
      {font:10,fill:8,border:1,numFmt:164,align:{h:"right",v:"center"}},
      {font:9,fill:7,border:1,numFmt:165,align:{h:"right",v:"center"}},
      {font:10,fill:8,border:1,numFmt:165,align:{h:"right",v:"center"}},
      {font:11,fill:9,border:2,align:{h:"left",v:"center"}},
      {font:11,fill:9,border:2,numFmt:164,align:{h:"right",v:"center"}},
      {font:11,fill:9,border:2,numFmt:166,align:{h:"right",v:"center"}},
      {font:11,fill:9,border:2,numFmt:3,align:{h:"right",v:"center"}},
      {font:11,fill:9,border:2,numFmt:165,align:{h:"right",v:"center"}},
      {font:8,fill:2,border:0,align:{h:"left",v:"center",wrap:1}},
      {font:8,fill:5,border:1,align:{h:"center",v:"center"}},
      {font:8,fill:6,border:1,align:{h:"center",v:"center"}},
      {font:9,fill:7,border:1,align:{h:"center",v:"center"}},
      {font:12,fill:4,border:1,align:{h:"center",v:"center"}}
    ]
  };
}
function vefaDosyaAd(d){
  return "HesapKitap_Vefa_"+d.getFullYear()+"-"+String(d.getMonth()+1).padStart(2,"0")+"-"+String(d.getDate()).padStart(2,"0");
}
function vefaRaporSpec(model, simdi){
  var S={
    title:1, sub:2, meta:3, bolum:4, head:5, headL:6,
    lbl:7, lblA:8, txt:9, txtA:10, num:11, numA:12, gr:13, grA:14, ad:15, adA:16, pct:17, pctA:18,
    pos:19, neg:20, posP:21, negP:22,
    topL:23, topN:24, topG:25, topA:26, topP:27,
    note:28, bos:29, bosA:30, el:31, borc:32
  };
  function metaYazi(){
    var fiyat=model.gramFiyat>0?("Gram fiyatı "+p(model.gramFiyat)+" TL"):"Gram fiyatı girilmedi";
    var tarih=simdi.toLocaleString("tr-TR",{day:"2-digit",month:"2-digit",year:"numeric",hour:"2-digit",minute:"2-digit"});
    return tarih+"   ·   "+fiyat+"   ·   Tutarlar Türk Lirası";
  }
  function sayfaKur(){
    var rows=[], merges=[], r=1;
    function satir(ht, cells){ rows.push({r:r, ht:ht, cells:cells||[]}); r+=1; return r-1; }
    function birlestir(row, c1, c2){ if(c2>c1) merges.push(HK_XLSX.cellRef(c1,row)+":"+HK_XLSX.cellRef(c2,row)); }
    function hucre(c, t, s, v, d){
      var cell={c:c, t:t, s:s, v:v};
      if(t==="n") cell.digits=d==null?2:d;
      return cell;
    }
    return {rows:rows, merges:merges, satir:satir, birlestir:birlestir, hucre:hucre};
  }
  function baslikBlogu(k, baslik, alt, son){
    var n=k.satir(28,[k.hucre(0,"s",S.title,baslik)]);
    k.birlestir(n,0,son);
    n=k.satir(18,[k.hucre(0,"s",S.sub,alt)]);
    k.birlestir(n,0,son);
    n=k.satir(16,[k.hucre(0,"s",S.meta,metaYazi())]);
    k.birlestir(n,0,son);
  }
  function bolum(k, ad, son){
    var n=k.satir(20,[k.hucre(0,"s",S.bolum,ad)]);
    k.birlestir(n,0,son);
    return n;
  }
  function notSatiri(k, yazi, son, ht){
    var n=k.satir(ht||18,[k.hucre(0,"s",S.note,yazi)]);
    k.birlestir(n,0,son);
    return n;
  }
  function ara(k){ k.satir(8,[]); }
  function kafalar(k, liste, ht){
    return k.satir(ht||18, liste.map(function(v,i){ return k.hucre(i,"s",i===0?S.headL:S.head,v); }));
  }
  function paraH(k, c, v, alt, yok, toplam){
    if(yok) return k.hucre(c,"s",toplam?S.topL:(alt?S.bosA:S.bos),"—");
    if(toplam) return k.hucre(c,"n",S.topN,v||0,2);
    return k.hucre(c,"n",alt?S.numA:S.num,v||0,2);
  }
  function sayfa(ad, k, opt){
    opt=opt||{};
    return {
      name:ad, tabSelected:!!opt.secili, hideGrid:true, freezeRow:opt.freeze||0,
      orientation:opt.yon||"portrait", fitToWidth:1, fitToHeight:0,
      footer:opt.footer, margins:{left:0.45,right:0.45,top:0.42,bottom:0.4,header:0.18,footer:0.2},
      cols:opt.cols, rows:k.rows, merges:k.merges
    };
  }

  var ozet=sayfaKur();
  baslikBlogu(ozet,"HESAP KİTAP  —  VEFA YATIRIM VE BİRİKİM","Grubun birikimi, altına ve nakde nasıl dağıldığı",4);
  notSatiri(ozet,"Bu sayfa sonucu gösterir. Ay ay döküm Aylar sayfasında, her bir altın Altınlar sayfasındadır.",4,20);
  ara(ozet);
  bolum(ozet,"GENEL DURUM",4);
  var gh=kafalar(ozet,["KALEM","TUTAR","AÇIKLAMA"]);
  ozet.birlestir(gh,2,4);
  var gi=0;
  function genel(ad, tutar, aciklama, tur){
    var alt=gi%2===1; gi+=1;
    var tutarH;
    if(tur==="yok") tutarH=ozet.hucre(1,"s",alt?S.bosA:S.bos,"—");
    else if(tur==="pos") tutarH=ozet.hucre(1,"n",S.pos,tutar,2);
    else if(tur==="neg") tutarH=ozet.hucre(1,"n",S.neg,tutar,2);
    else if(tur==="pct") tutarH=ozet.hucre(1,"n",tutar>0?S.posP:(tutar<0?S.negP:S.pct),tutar,6);
    else tutarH=ozet.hucre(1,"n",alt?S.numA:S.num,tutar,2);
    var n=ozet.satir(18,[ozet.hucre(0,"s",alt?S.lblA:S.lbl,ad),tutarH,ozet.hucre(2,"s",alt?S.txtA:S.txt,aciklama)]);
    ozet.birlestir(n,2,4);
  }
  var kzTur=model.degerBilinmiyor?"yok":(model.kz>0?"pos":(model.kz<0?"neg":"tl"));
  var getiriTur=(model.degerBilinmiyor||model.tahsilat<=0)?"yok":"pct";
  genel("Toplam birikim",model.tahsilat,"Üyelerin işaretlenen ödemeleri","tl");
  genel("Altının maliyeti",model.maliyet,model.maliyet<0?"Nakit, tahsil edilenden fazla":"Tahsilattan nakit ayrıldıktan sonra kalan","tl");
  genel("Nakit birikim",model.nakitToplam,"Nakitte duran tutar, değeri değişmez","tl");
  genel("Altının bugünkü değeri",model.degerBilinmiyor?0:model.altinDeger,model.degerBilinmiyor?"Gram fiyatı girilmedi":"Toplam gram × gram fiyatı",model.degerBilinmiyor?"yok":"tl");
  genel("Bugünkü toplam değer",model.degerBilinmiyor?0:model.deger,model.degerBilinmiyor?"Altın değeri bilinmeden toplam çıkmaz":"Altın + nakit",model.degerBilinmiyor?"yok":"tl");
  genel("Kar / zarar",model.degerBilinmiyor?0:model.kz,model.degerBilinmiyor?"Gram fiyatı girilince hesaplanır":"Bugünkü değer − birikim",kzTur);
  genel("Getiri",model.tahsilat>0?model.kz/model.tahsilat:0,model.degerBilinmiyor?"Gram fiyatı girilince hesaplanır":(model.tahsilat>0?"Karın birikime oranı":"Birikim olmadığı için oran yok"),getiriTur);

  ara(ozet);
  bolum(ozet,"ÜYE BİRİKİMLERİ",4);
  if(!model.uyeler.length){
    notSatiri(ozet,"Üye yok.",4);
  } else {
    kafalar(ozet,["ÜYE","ROL","ÖDEDİĞİ","PAY","ÖDEDİĞİ AY"]);
    var topOde=0, topAy=0;
    model.uyeler.forEach(function(u,idx){
      var alt=idx%2===1;
      topOde+=u.odenen; topAy+=u.ay;
      ozet.satir(18,[
        ozet.hucre(0,"s",alt?S.lblA:S.lbl,u.ad),
        ozet.hucre(1,"s",alt?S.txtA:S.txt,u.rol),
        ozet.hucre(2,"n",alt?S.numA:S.num,u.odenen,2),
        ozet.hucre(3,"n",alt?S.pctA:S.pct,u.pay,6),
        ozet.hucre(4,"n",alt?S.adA:S.ad,u.ay,0)
      ]);
    });
    ozet.satir(18,[
      ozet.hucre(0,"s",S.topL,"Toplam"),
      ozet.hucre(1,"s",S.topL,model.uyeler.length+" üye"),
      ozet.hucre(2,"n",S.topN,topOde,2),
      ozet.hucre(3,"n",S.topP,model.tahsilat>0?1:0,6),
      ozet.hucre(4,"n",S.topA,topAy,0)
    ]);
  }

  ara(ozet);
  bolum(ozet,"ALTIN YATIRIMI",4);
  var gorunenTip=ALTIN_TIPLER.filter(function(t){return ((model.altin.tipDetay[t]||{}).adet||0)>0;});
  if(!gorunenTip.length){
    notSatiri(ozet,"Henüz altın yok.",4);
  } else {
    kafalar(ozet,["CİNS","ADET","GRAM","GÜNCEL DEĞER","BİR ADET"]);
    gorunenTip.forEach(function(t,idx){
      var o=model.altin.tipDetay[t];
      var alt=idx%2===1;
      ozet.satir(18,[
        ozet.hucre(0,"s",alt?S.lblA:S.lbl,TIP_AD[t]),
        ozet.hucre(1,"n",alt?S.adA:S.ad,o.adet,0),
        ozet.hucre(2,"n",alt?S.grA:S.gr,o.gram,2),
        paraH(ozet,3,o.deger,alt,model.degerBilinmiyor,false),
        ozet.hucre(4,"s",alt?S.txtA:S.txt,p(TIP_GR[t])+" gr")
      ]);
    });
    ozet.satir(18,[
      ozet.hucre(0,"s",S.topL,"Toplam"),
      ozet.hucre(1,"n",S.topA,model.altin.toplam_adet,0),
      ozet.hucre(2,"n",S.topG,model.altin.toplam_gram,2),
      paraH(ozet,3,model.altin.guncel_deger,false,model.degerBilinmiyor,true),
      ozet.hucre(4,"s",S.topL,"")
    ]);
  }

  ara(ozet);
  bolum(ozet,"ALTIN NEREDE",4);
  kafalar(ozet,["DURUM","ADET","GRAM","GÜNCEL DEĞER","DAĞILIM"]);
  function konumSatir(ad, o, stil){
    ozet.satir(18,[
      ozet.hucre(0,"s",stil,ad),
      ozet.hucre(1,"n",S.ad,o.adet||0,0),
      ozet.hucre(2,"n",S.gr,o.gram||0,2),
      paraH(ozet,3,o.deger,false,model.degerBilinmiyor,false),
      ozet.hucre(4,"s",S.txt,tipYazi(o.tip))
    ]);
  }
  konumSatir("Elimizde",model.konum.elimde,S.el);
  konumSatir("Borçta",model.konum.borc,S.borc);
  ozet.satir(18,[
    ozet.hucre(0,"s",S.topL,"Toplam"),
    ozet.hucre(1,"n",S.topA,(model.konum.elimde.adet||0)+(model.konum.borc.adet||0),0),
    ozet.hucre(2,"n",S.topG,(model.konum.elimde.gram||0)+(model.konum.borc.gram||0),2),
    paraH(ozet,3,(model.konum.elimde.deger||0)+(model.konum.borc.deger||0),false,model.degerBilinmiyor,true),
    ozet.hucre(4,"s",S.topL,"")
  ]);

  ara(ozet);
  bolum(ozet,"BORÇTAKİ ALTIN",4);
  var kimler=vefaBorcKisileri(model.konum);
  if(!model.konum.borc.adet){
    notSatiri(ozet,"Borç verilen altın yok. Tamamı elimizde.",4);
  } else {
    kafalar(ozet,["KİŞİ","ADET","GRAM","GÜNCEL DEĞER","NE VAR"]);
    kimler.forEach(function(kisi,idx){
      var alt=idx%2===1;
      ozet.satir(18,[
        ozet.hucre(0,"s",alt?S.lblA:S.lbl,kisi.ad),
        ozet.hucre(1,"n",alt?S.adA:S.ad,kisi.adet,0),
        ozet.hucre(2,"n",alt?S.grA:S.gr,kisi.gram,2),
        paraH(ozet,3,kisi.deger,alt,model.degerBilinmiyor,false),
        ozet.hucre(4,"s",alt?S.txtA:S.txt,tipYazi(kisi.tip))
      ]);
    });
  }

  ara(ozet);
  bolum(ozet,"NAKİT",4);
  if(!model.nakitKalem.length){
    notSatiri(ozet,"Nakit birikim yok.",4);
  } else {
    var nh=kafalar(ozet,["AY","TUTAR","AÇIKLAMA"]);
    ozet.birlestir(nh,2,4);
    var nakitTop=0;
    model.nakitKalem.forEach(function(n,idx){
      var alt=idx%2===1;
      nakitTop+=n.tutar;
      var row=ozet.satir(18,[
        ozet.hucre(0,"s",alt?S.txtA:S.txt,n.ay),
        ozet.hucre(1,"n",alt?S.numA:S.num,n.tutar,2),
        ozet.hucre(2,"s",alt?S.txtA:S.txt,n.aciklama||"—")
      ]);
      ozet.birlestir(row,2,4);
    });
    var nt=ozet.satir(18,[
      ozet.hucre(0,"s",S.topL,"Toplam"),
      ozet.hucre(1,"n",S.topN,nakitTop,2),
      ozet.hucre(2,"s",S.topL,model.nakitKalem.length+" kayıt")
    ]);
    ozet.birlestir(nt,2,4);
  }

  var aylar=sayfaKur();
  var uyeN=model.uyeAdlari.length;
  var aySon=Math.max(5,3+uyeN);
  baslikBlogu(aylar,"AYLIK BİRİKİM VE YATIRIM","Hangi ay ne toplandı, ne alındı",aySon);
  ara(aylar);
  if(!model.aylar.length){
    bolum(aylar,"AYLIK BİRİKİM",aySon);
    notSatiri(aylar,"Henüz aylık kayıt yok.",aySon);
  } else {
    bolum(aylar,"AYLIK BİRİKİM",aySon);
    notSatiri(aylar,"Ay tutarı o ay girilen toplamdır. Kişi başı, bu tutarın o ay ödemesi seçilen kişi sayısına bölümüdür. Tahsil edilen, seçilen kişilerin paylarının toplamıdır.",aySon,32);
    var birikBas=["AY","AY TUTARI","KİŞİ BAŞI","TAHSİL EDİLEN"].concat(model.uyeAdlari);
    var birikHead=kafalar(aylar,birikBas,32);
    var sumAy=0, sumTah=0, sumUye=model.uyeAdlari.map(function(){return 0;});
    model.aylar.forEach(function(ay,idx){
      var alt=idx%2===1;
      sumAy+=ay.ayTutari; sumTah+=ay.tahsil;
      var cells=[
        aylar.hucre(0,"s",alt?S.txtA:S.txt,ay.ay),
        aylar.hucre(1,"n",alt?S.numA:S.num,ay.ayTutari,2),
        aylar.hucre(2,"n",alt?S.numA:S.num,ay.kisiBasi,2),
        aylar.hucre(3,"n",alt?S.numA:S.num,ay.tahsil,2)
      ];
      ay.uyeTutar.forEach(function(t,ui){
        sumUye[ui]+=t;
        cells.push(aylar.hucre(4+ui,"n",alt?S.numA:S.num,t,2));
      });
      aylar.satir(18,cells);
    });
    var topCells=[
      aylar.hucre(0,"s",S.topL,"Toplam"),
      aylar.hucre(1,"n",S.topN,sumAy,2),
      aylar.hucre(2,"s",S.topL,"—"),
      aylar.hucre(3,"n",S.topN,sumTah,2)
    ];
    sumUye.forEach(function(t,ui){ topCells.push(aylar.hucre(4+ui,"n",S.topN,t,2)); });
    aylar.satir(18,topCells);
    ara(aylar);
    bolum(aylar,"AYLIK YATIRIMLAR",aySon);
    notSatiri(aylar,"Altının alış tutarı ayrı yazılmaz. Güncel değer bugünkü gram fiyatına göredir. Nakit kendi tutarıdır.",aySon,30);
    if(!model.yatirimlar.length){
      notSatiri(aylar,"Bu aylarda yatırım kalemi yok.",aySon);
    } else {
      kafalar(aylar,["AY","YATIRIM","ADET","GRAM","GÜNCEL DEĞER","AÇIKLAMA"]);
      var yAdet=0, yGramT=0, yDeger=0, yAltin=false;
      model.yatirimlar.forEach(function(y,idx){
        var alt=idx%2===1;
        if(!y.nakit){ yAdet+=y.adet; yGramT+=y.gram; yAltin=true; }
        yDeger+=y.deger;
        var degerYok=!y.nakit&&model.degerBilinmiyor;
        aylar.satir(18,[
          aylar.hucre(0,"s",alt?S.txtA:S.txt,y.ay),
          aylar.hucre(1,"s",alt?S.lblA:S.lbl,y.ad),
          y.nakit?aylar.hucre(2,"s",alt?S.bosA:S.bos,"—"):aylar.hucre(2,"n",alt?S.adA:S.ad,y.adet,0),
          y.nakit?aylar.hucre(3,"s",alt?S.bosA:S.bos,"—"):aylar.hucre(3,"n",alt?S.grA:S.gr,y.gram,2),
          paraH(aylar,4,y.deger,alt,degerYok,false),
          aylar.hucre(5,"s",alt?S.txtA:S.txt,y.aciklama||"—")
        ]);
      });
      aylar.satir(18,[
        aylar.hucre(0,"s",S.topL,"Toplam"),
        aylar.hucre(1,"s",S.topL,""),
        aylar.hucre(2,"n",S.topA,yAdet,0),
        aylar.hucre(3,"n",S.topG,yGramT,2),
        paraH(aylar,4,yDeger,false,model.degerBilinmiyor&&yAltin,true),
        aylar.hucre(5,"s",S.topL,"")
      ]);
    }
  }
  var ayCols=[{min:1,max:1,width:20},{min:2,max:2,width:18},{min:3,max:3,width:14},{min:4,max:4,width:18},{min:5,max:5,width:20}];
  var ayMax=Math.max(6,4+uyeN);
  var ayi;
  for(ayi=6;ayi<=ayMax;ayi++) ayCols.push({min:ayi,max:ayi,width:ayi===6?32:18});

  var altinSayfa=sayfaKur();
  baslikBlogu(altinSayfa,"ALTINLARIN DURUMU","Her satır gruptan alınan bir altındır. Sıra küçük gramdan büyüğe gider.",6);
  ara(altinSayfa);
  if(!model.parcalar.length){
    bolum(altinSayfa,"ALTINLAR",6);
    notSatiri(altinSayfa,"Henüz vefa altını yok.",6);
  } else {
    bolum(altinSayfa,"KISA ÖZET",6);
    kafalar(altinSayfa,["DURUM","ADET","GRAM","GÜNCEL DEĞER"]);
    function kisa(ad,o,stil){
      altinSayfa.satir(18,[
        altinSayfa.hucre(0,"s",stil,ad),
        altinSayfa.hucre(1,"n",S.ad,o.adet||0,0),
        altinSayfa.hucre(2,"n",S.gr,o.gram||0,2),
        paraH(altinSayfa,3,o.deger,false,model.degerBilinmiyor,false)
      ]);
    }
    kisa("Elimizde",model.konum.elimde,S.el);
    kisa("Borçta",model.konum.borc,S.borc);
    ara(altinSayfa);
    bolum(altinSayfa,"LİSTE",6);
    var listeHead=kafalar(altinSayfa,["SIRA","CİNS","GRAM","AY","DURUM","KİMDE","GÜNCEL DEĞER"]);
    model.parcalar.forEach(function(pc,idx){
      var alt=idx%2===1;
      altinSayfa.satir(18,[
        altinSayfa.hucre(0,"n",alt?S.adA:S.ad,pc.sira,0),
        altinSayfa.hucre(1,"s",alt?S.lblA:S.lbl,pc.cins),
        altinSayfa.hucre(2,"n",alt?S.grA:S.gr,pc.gram,2),
        altinSayfa.hucre(3,"s",alt?S.txtA:S.txt,pc.ay),
        altinSayfa.hucre(4,"s",pc.durum==="Borç"?S.borc:S.el,pc.durum),
        altinSayfa.hucre(5,"s",alt?S.txtA:S.txt,pc.kim),
        paraH(altinSayfa,6,pc.deger,alt,model.degerBilinmiyor,false)
      ]);
    });
    var pAdet=model.parcalar.length, pGram=0, pDeg=0;
    model.parcalar.forEach(function(pc){ pGram+=pc.gram; pDeg+=pc.deger; });
    altinSayfa.satir(18,[
      altinSayfa.hucre(0,"s",S.topL,"Toplam"),
      altinSayfa.hucre(1,"n",S.topA,pAdet,0),
      altinSayfa.hucre(2,"n",S.topG,pGram,2),
      altinSayfa.hucre(3,"s",S.topL,""),
      altinSayfa.hucre(4,"s",S.topL,""),
      altinSayfa.hucre(5,"s",S.topL,""),
      paraH(altinSayfa,6,pDeg,false,model.degerBilinmiyor,true)
    ]);
  }

  var sheets=[
    sayfa("Özet",ozet,{secili:true,footer:"&LHesap Kitap&CVefa ozet&RSayfa &P / &N",cols:[
      {min:1,max:1,width:34},{min:2,max:2,width:22},{min:3,max:3,width:16},{min:4,max:4,width:22},{min:5,max:5,width:36}
    ]}),
    sayfa("Aylar",aylar,{yon:"landscape",freeze:birikHead||0,footer:"&LHesap Kitap&CVefa aylar&RSayfa &P / &N",cols:ayCols}),
    sayfa("Altınlar",altinSayfa,{freeze:listeHead||0,footer:"&LHesap Kitap&CVefa altinlar&RSayfa &P / &N",cols:[
      {min:1,max:1,width:16},{min:2,max:2,width:16},{min:3,max:3,width:14},{min:4,max:4,width:18},{min:5,max:5,width:14},{min:6,max:6,width:28},{min:7,max:7,width:20}
    ]})
  ];
  return {
    title:"Vefa yatırım ve birikim",
    creator:"Hesap Kitap",
    now:simdi,
    styles:vefaExcelStilleri(),
    sheets:sheets
  };
}
function vefaRaporModel(veri){
  var geri=null;
  if(veri){
    geri={uyeler:_uyeler,aylar:_aylar,borclar:_borclar,altinDurum:_altinDurum,gram:_gramFiyat};
    _uyeler=veri.uyeler||[];
    _aylar=ayListe(veri.aylar);
    _borclar=[];
    _altinDurum=veri.altinDurum||{};
    _gramFiyat=parseFloat(veri.gramFiyat)||0;
  }
  try{ return vefaExcelModel(); }
  finally{
    if(geri){
      _uyeler=geri.uyeler; _aylar=geri.aylar; _borclar=geri.borclar; _altinDurum=geri.altinDurum; _gramFiyat=geri.gram;
    }
  }
}
/* Foto raporu: Excel'in kopyası değil, konu başına bir görüntü. Tek tek altın dökümü Excel'dedir. */
function vefaFotoRapor(model, simdi){
  var AD={gram:"Gram altın",ceyrek:"Çeyrek altın",yarim:"Yarım altın",tam:"Tam altın"};
  var KISA={gram:"gram",ceyrek:"çeyrek",yarim:"yarım",tam:"tam"};
  var fiyatVar=!model.degerBilinmiyor;
  function tl(n){ return (Math.abs(n||0)<0.005?p(0):p(n))+" ₺"; }
  function gr(n){ return p(n)+" gr"; }
  function yuzde(n){ return "%"+Math.abs(n*100).toLocaleString("tr-TR",{minimumFractionDigits:1,maximumFractionDigits:1}); }
  function kalin(m,alt,renk){ return {m:m,alt:alt||"",kalin:true,renk:renk}; }
  function tipler(tip){
    return ALTIN_TIPLER.filter(function(t){return (tip&&tip[t]||0)>0;}).map(function(t){return tip[t]+" "+KISA[t];}).join(", ")||"—";
  }
  /* Gram fiyatı yoksa değer sütunu hiç çizilmez. */
  function degerli(dizi, h){ return fiyatVar?dizi.concat([h]):dizi; }
  var DEGER={ad:"GÜNCEL DEĞER",sag:true};
  function cinsTablo(ad, satirlar, toplam){
    return {tur:"tablo",ad:ad,
      sutunlar:degerli([{ad:"CİNS",esnek:true},{ad:"ADET",sag:true},{ad:"GRAM",sag:true}],DEGER),
      satirlar:satirlar.map(function(o){ return degerli([kalin(o.ad),String(o.adet),gr(o.gram)],tl(o.deger)); }),
      toplam:degerli(["Toplam",String(toplam.adet),gr(toplam.gram)],tl(toplam.deger))};
  }
  var konular=[], altin=model.altin, konum=model.konum;

  var ozet=[];
  if(fiyatVar){
    var fark=Math.abs(model.kz)<0.005?0:model.kz;
    ozet.push({tur:"vurgu",ad:"BUGÜNKÜ TOPLAM DEĞER",deger:tl(model.deger),yon:fark,
      alt:fark===0?"Kâr veya zarar yok":(tl(Math.abs(fark))+(fark>0?" kâr":" zarar")+(model.tahsilat>0?"  ·  "+yuzde(fark/model.tahsilat):""))});
  } else {
    ozet.push({tur:"vurgu",ad:"TOPLAM BİRİKİM",deger:tl(model.tahsilat),yon:0});
    ozet.push({tur:"not",yazi:"Gram fiyatı girilmedi. Altının bugünkü değeri ve kâr / zarar bu yüzden gösterilmiyor."});
  }
  var kartlar=[];
  if(fiyatVar) kartlar.push({ad:"TOPLAM BİRİKİM",deger:tl(model.tahsilat),alt:model.uyeler.length+" üye, "+model.aylar.length+" ödeme kaydı"});
  kartlar.push({ad:"ALTINA YATIRILAN",deger:tl(model.maliyet),alt:model.maliyet<0?"Nakit, toplanan paradan fazla":"Birikimden nakit ayrıldıktan sonra"});
  if(fiyatVar) kartlar.push({ad:"ALTININ BUGÜNKÜ DEĞERİ",deger:tl(model.altinDeger),alt:model.gramFiyat>0?"Gram fiyatı "+tl(model.gramFiyat):""});
  kartlar.push({ad:"NAKİT BİRİKİM",deger:tl(model.nakitToplam),alt:model.nakitKalem.length?model.nakitKalem.length+" kayıt":"Nakit birikim yok"});
  kartlar.push({ad:"TOPLAM ALTIN",deger:gr(altin.toplam_gram),alt:altin.toplam_adet+" adet"});
  kartlar.push({ad:"BORÇTAKİ ALTIN",deger:gr(konum.borc.gram),alt:konum.borc.adet?konum.borc.adet+" adet":"Altının tamamı elimizde",borc:konum.borc.adet>0});
  ozet.push({tur:"kartlar",kartlar:kartlar});
  if(fiyatVar&&model.altinDeger>0&&model.nakitToplam>0){
    ozet.push({tur:"dagilim",ad:"BİRİKİM NEREDE DURUYOR",dilimler:[
      {deger:model.altinDeger,etiket:"Altın "+yuzde(model.altinDeger/model.deger)},
      {deger:model.nakitToplam,etiket:"Nakit "+yuzde(model.nakitToplam/model.deger)}
    ]});
  }
  konular.push({dosya:"Ozet",baslik:"Genel durum",aciklama:"Ne birikti, bugün ne ediyor",bloklar:ozet});

  if(model.uyeler.length){
    konular.push({dosya:"Uyeler",baslik:"Üye birikimleri",aciklama:"Kim ne kadar ödedi",bloklar:[{
      tur:"tablo",ad:"ÜYELER",
      sutunlar:[{ad:"ÜYE",esnek:true},{ad:"ÖDEDİĞİ AY",sag:true},{ad:"PAYI",sag:true},{ad:"ÖDEDİĞİ TUTAR",sag:true}],
      satirlar:model.uyeler.map(function(u){ return [kalin(u.ad,u.rol),String(u.ay),{m:yuzde(u.pay),oran:u.pay},kalin(tl(u.odenen))]; }),
      toplam:["Toplam ("+model.uyeler.length+" üye)","",model.tahsilat>0?yuzde(1):"—",tl(model.tahsilat)]
    }]});
  }

  if(model.aylar.length){
    var ayToplam=0;
    var aySatir=model.aylar.slice().reverse().map(function(ay){
      ayToplam+=ay.ayTutari;
      var odeyen=model.uyeKisa.filter(function(_,i){return ay.odedi[i];});
      var eksik=model.uyeKisa.filter(function(_,i){return !ay.odedi[i];});
      var kim=!odeyen.length?"Ödeme seçilmedi":(!eksik.length?"Herkes ödedi":
        (odeyen.length>4&&eksik.length<odeyen.length?eksik.join(", ")+" dışında herkes":odeyen.join(", ")));
      return [kalin(ay.ay),kim,tl(ay.kisiBasi),kalin(tl(ay.ayTutari))];
    });
    var ayBlok=[{tur:"tablo",ad:"AY AY BİRİKİM",
      sutunlar:[{ad:"AY"},{ad:"ÖDEYENLER",esnek:true},{ad:"KİŞİ BAŞI",sag:true},{ad:"AY TOPLAMI",sag:true}],
      satirlar:aySatir, toplam:["Toplam",model.aylar.length+" kayıt","",tl(ayToplam)]}];
    if(Math.abs(ayToplam-model.tahsilat)>0.01) ayBlok.push({tur:"not",yazi:"Ödeyeni seçilmeyen kayıtlar toplam birikime girmez. Üyelere işlenen tutar: "+tl(model.tahsilat)+"."});
    konular.push({dosya:"Aylar",baslik:"Aylık birikim",aciklama:"Hangi ay ne toplandı, kimler ödedi. En yeni ay üstte.",bloklar:ayBlok});
  }

  if(model.yatirimlar.length){
    var yBlok=[];
    var cinsler=ALTIN_TIPLER.filter(function(t){return ((altin.tipDetay[t]||{}).adet||0)>0;}).map(function(t){
      var o=altin.tipDetay[t]; return {ad:AD[t],adet:o.adet,gram:o.gram,deger:o.deger};
    });
    if(cinsler.length) yBlok.push(cinsTablo("CİNSİNE GÖRE ALTIN",cinsler,{adet:altin.toplam_adet,gram:altin.toplam_gram,deger:altin.guncel_deger}));
    yBlok.push({tur:"tablo",ad:"AY AY YATIRIM",
      sutunlar:[{ad:"AY"},{ad:"NE ALINDI",esnek:true},{ad:"GRAM",sag:true},{ad:fiyatVar?"GÜNCEL DEĞER":"TUTAR",sag:true}],
      satirlar:model.yatirimlar.slice().reverse().map(function(y){
        if(y.nakit) return [y.ay,kalin("Nakit",y.aciklama),"—",tl(y.deger)];
        return [y.ay,kalin(y.adet+" "+KISA[y.tip]),gr(y.gram),fiyatVar?tl(y.deger):"—"];
      }),
      toplam:["Toplam","",gr(altin.toplam_gram),fiyatVar?tl(model.deger):"—"]});
    konular.push({dosya:"Yatirimlar",baslik:"Yatırımlar",aciklama:"Birikimle ne alındı."+(fiyatVar?" Değerler bugünkü gram fiyatıyla.":""),bloklar:yBlok});
  }

  if(model.parcalar.length){
    function yerKart(ad,o,borc){ return {ad:ad,deger:gr(o.gram),alt:o.adet+" adet"+(fiyatVar?"  ·  "+tl(o.deger):""),borc:borc}; }
    var nBlok=[{tur:"kartlar",kartlar:[yerKart("ELİMİZDE",konum.elimde),yerKart("BORÇTA",konum.borc,konum.borc.adet>0)]}];
    if(konum.borc.adet){
      nBlok.push({tur:"tablo",ad:"BORÇTAKİ ALTIN KİMDE",
        sutunlar:degerli([{ad:"KİŞİ",esnek:true},{ad:"ADET",sag:true},{ad:"GRAM",sag:true}],DEGER),
        satirlar:vefaBorcKisileri(konum).map(function(k){ return degerli([kalin(k.ad,tipler(k.tip),"borc"),String(k.adet),gr(k.gram)],tl(k.deger)); }),
        toplam:degerli(["Toplam",String(konum.borc.adet),gr(konum.borc.gram)],tl(konum.borc.deger))});
    } else nBlok.push({tur:"not",yazi:"Borç verilen altın yok. Tamamı elimizde."});
    if(konum.elimde.adet){
      nBlok.push(cinsTablo("ELİMİZDEKİ ALTIN",ALTIN_TIPLER.filter(function(t){return konum.elimde.tip[t]>0;}).map(function(t){
        var g=konum.elimde.tip[t]*TIP_GR[t];
        return {ad:AD[t],adet:konum.elimde.tip[t],gram:g,deger:g*model.gramFiyat};
      }),konum.elimde));
    }
    konular.push({dosya:"Altin-Nerede",baslik:"Altın nerede",aciklama:"Ne kadarı elimizde, ne kadarı kimde",bloklar:nBlok});
  }

  return {
    ust:"HESAP KİTAP  ·  VEFA",
    tarih:simdi.toLocaleString("tr-TR",{day:"2-digit",month:"2-digit",year:"numeric",hour:"2-digit",minute:"2-digit"}),
    alt:(model.gramFiyat>0?"Gram fiyatı "+tl(model.gramFiyat):"Gram fiyatı girilmedi")+"   ·   Tutarlar Türk Lirası",
    konular:konular
  };
}
function vefaExcelOlustur(veri, simdi){
  if(typeof HK_XLSX==="undefined")return Promise.resolve(null);
  simdi=simdi||new Date();
  return HK_XLSX.build(vefaRaporSpec(vefaRaporModel(veri),simdi)).then(function(bytes){ return {bytes:bytes, dosya:vefaDosyaAd(simdi)+".xlsx"}; });
}
function vefaFotoOlustur(veri, simdi){
  if(typeof HK_FOTO==="undefined")return Promise.reject(new Error("Foto modülü yüklenmedi"));
  simdi=simdi||new Date();
  return HK_FOTO.olustur(vefaFotoRapor(vefaRaporModel(veri),simdi),vefaDosyaAd(simdi));
}
var _vfFotoBusy=false;
function vefaFotoIndir(){
  if(_vfFotoBusy)return Promise.resolve();
  _vfFotoBusy=true;
  return vefaFotoOlustur(null,new Date()).then(function(fotolar){
    return HK_FOTO.indir(fotolar);
  }).catch(function(e){
    if(typeof console!=="undefined"&&console.error)console.error("[Vefa] foto",e);
    alert("Foto oluşturulamadı. Sayfayı yenileyip tekrar deneyin.");
  }).then(function(){ _vfFotoBusy=false; });
}
function vefaExcelIndir(){
  if(typeof HK_XLSX==="undefined"||_vfExcelBusy)return Promise.resolve();
  _vfExcelBusy=true;
  return vefaExcelOlustur(null,new Date()).then(function(pack){
    if(pack&&pack.bytes)HK_XLSX.download(pack.bytes,pack.dosya);
  }).catch(function(e){
    if(typeof console!=="undefined"&&console.error)console.error("[Vefa] excel",e);
  }).then(function(){ _vfExcelBusy=false; });
}

function kaydirmaOku(el){
  return el&&typeof el.scrollTop==="number"?el.scrollTop:0;
}
function kaydirmaSakla(){
  var c=$("vefa-container");
  if(!c||typeof c.querySelector!=="function")return null;
  var content=document.querySelector?document.querySelector(".content"):null;
  return {
    win:window.scrollY||(document.documentElement&&document.documentElement.scrollTop)||0,
    host:kaydirmaOku(c),
    content:kaydirmaOku(content),
    cards:kaydirmaOku(c.querySelector(".vf2-cards")),
    panel:kaydirmaOku(c.querySelector(".vf2-durum-panel"))
  };
}
function kaydirmaGeri(k){
  if(!k)return;
  var c=$("vefa-container");
  if(c&&typeof c.querySelector==="function"){
    if(typeof c.scrollTop==="number")c.scrollTop=k.host;
    var content=document.querySelector?document.querySelector(".content"):null;
    if(content)content.scrollTop=k.content;
    var cards=c.querySelector(".vf2-cards");
    var panel=c.querySelector(".vf2-durum-panel");
    if(cards)cards.scrollTop=k.cards;
    if(panel)panel.scrollTop=k.panel;
  }
  if(k.win&&typeof window.scrollTo==="function")window.scrollTo(0,k.win);
}
function render(){
  var c=$("vefa-container");if(!c)return;
  var kay=kaydirmaSakla();
  _aylar=ayListe(_aylar);
  var sirali=ayEkranSirasi(_aylar);
  var tah=tTahsilat();
  var deg=tDeger();
  var altin=altinOzet();
  var nakit=nakitOzet();
  var bo=borcDurumOzet();
  var durumGor=_gorunum==="durum";
  var kz=deg-tah;
  var kzp=tah>0?((kz/tah)*100):0;
  var kr=kz>=0?"var(--green)":"var(--red)";
  var buAy=new Date().getFullYear()+"-"+String(new Date().getMonth()+1).padStart(2,"0");

  var salt=vefaSalt();
  var h='<div class="vf2-wrap'+(salt?" vf2-salt-ekran":"")+'">';

  /* ── ÖZET BAR ── */
  h+='<div class="vf2-ozet-bar">';

  /* Genel özet */
  h+='<div class="vf2-hero">';
  h+='<div class="vf2-oz"><span class="vf2-oz-l">Tahsilat</span><span class="vf2-oz-v" style="color:var(--text-primary)">'+pKisa(tah)+' TL</span></div>';
  h+='<div class="vf2-oz"><span class="vf2-oz-l">Değer</span><span class="vf2-oz-v" style="color:var(--gold)">'+(_gramFiyat>0||nakit.toplam>0?pKisa(deg)+' TL':'—')+'</span></div>';
  h+='<div class="vf2-oz"><span class="vf2-oz-l">Kâr / zarar</span><span class="vf2-oz-v" style="color:'+kr+'">'+(kz>=0?"+":"")+pKisa(kz)+' TL <small>'+(kzp>=0?"+":"")+kzp.toFixed(1).replace(".",",")+'%</small></span></div>';
  h+='</div>';

  h+='<div class="vf2-oz-sep"></div>';

  /* Altın özeti */
  h+='<div class="vf2-ozet-grup">';
  h+='<div class="vf2-ozet-grup-baslik">🥇 ALTIN</div>';
  h+='<div class="vf2-ozet-grup-ic">';
  h+='<div class="vf2-oz"><span class="vf2-oz-l">TOPLAM GRAM</span><span class="vf2-oz-v" style="color:var(--gold)">'+p(altin.toplam_gram)+' gr</span></div>';
  if(_gramFiyat>0){
    h+='<div class="vf2-oz"><span class="vf2-oz-l">GÜNCEL DEĞER</span><span class="vf2-oz-v" style="color:var(--gold)">'+p(altin.guncel_deger)+' TL</span></div>';
  }
  h+='</div>';
  /* Tip bazlı altın detayı — önce adet, cinsler arası / */
  h+='<div class="vf2-altin-tipler">';
  var tipParcalar=[];
  ALTIN_TIPLER.forEach(function(t){
    var o=altin.tipDetay[t];
    if(!o||o.adet===0)return;
    tipParcalar.push('<span class="vf2-tip-tag vf2-tip-'+t+'"><b class="vf2-adet-n">'+o.adet+'</b> × '+TIP_KISA[t]+'</span>');
  });
  h+=tipParcalar.join('<span class="vf2-tip-ayrac"> / </span>');
  h+='</div>';
  h+='<div class="vf2-konum">';
  h+=konumBtn("el","Elimizde",bo.elimde.gram,"");
  h+=konumBtn("borc","Borçta",bo.borc.gram,"");
  h+='</div>';
  h+='</div>';

  h+='<div class="vf2-oz-sep"></div>';

  /* Nakit özeti */
  h+='<div class="vf2-ozet-grup">';
  h+='<div class="vf2-ozet-grup-baslik">💵 NAKİT</div>';
  h+='<div class="vf2-ozet-grup-ic">';
  h+='<div class="vf2-oz"><span class="vf2-oz-l">TOPLAM</span><span class="vf2-oz-v" style="color:var(--green)">'+pKisa(nakit.toplam)+' TL</span></div>';
  h+='<div class="vf2-oz"><span class="vf2-oz-l">KAYIT</span><span class="vf2-oz-v">'+nakit.adet+' adet</span></div>';
  h+='</div></div>';

  h+='<div class="vf2-masa">';
  h+='<span class="vf2-masa-cift"><b>'+pKisa(tah)+' TL</b><i>Tahsilat</i></span>';
  h+='<span class="vf2-masa-cift"><b style="color:var(--gold)">'+(_gramFiyat>0||nakit.toplam>0?pKisa(deg)+' TL':'—')+'</b><i>Değer</i></span>';
  h+='<span class="vf2-masa-cift"><b style="color:'+kr+'">'+(kz>=0?"+":"")+pKisa(kz)+' TL</b><i>'+(kzp>=0?"+":"")+kzp.toFixed(1).replace(".",",")+'%</i></span>';
  h+='<span class="vf2-masa-cift vf2-masa-altin"><b style="color:var(--gold)">'+p(altin.toplam_gram)+' gr</b><i>'+(tipParcalar.length?tipParcalar.join('<span class="vf2-tip-ayrac"> · </span>'):'Altın yok')+'</i></span>';
  h+=konumBtn("el","Elimde",bo.elimde.gram,"");
  h+=konumBtn("borc","Borç",bo.borc.gram,"");
  h+='<span class="vf2-masa-cift"><b style="color:var(--green)">'+pKisa(nakit.toplam)+' TL</b><i>Nakit</i></span>';
  if(_gramFiyat>0)h+='<span class="vf2-masa-cift"><b>'+pKisa(_gramFiyat)+'</b><i>TL/gr</i></span>';
  h+='</div>';

  h+='<div class="vf2-tel-ozet">';
  h+='<div class="vf2-tel-ikili">';
  h+='<div class="vf2-tel-kutu vf2-tel-kutu-altin"><span>Altın</span><b>'+p(altin.toplam_gram)+' gr</b>';
  if(_gramFiyat>0)h+='<em>'+pKisa(_gramFiyat)+' TL/gr</em>';
  h+='</div>';
  h+='<div class="vf2-tel-kutu vf2-tel-kutu-nakit"><span>Nakit</span><b>'+pKisa(nakit.toplam)+' TL</b><em>'+nakit.adet+' kayıt</em></div>';
  h+='</div>';
  if(tipParcalar.length)h+='<div class="vf2-tel-tipler">'+tipParcalar.join('<span class="vf2-tip-ayrac"> / </span>')+'</div>';
  h+='<div class="vf2-konum">';
  h+=konumBtn("el","Elimizde",bo.elimde.gram,"");
  h+=konumBtn("borc","Borçta",bo.borc.gram,"");
  h+='</div></div>';

  if(_gramFiyat>0)h+='<span class="vf2-fiyat-badge">🥇 '+pKisa(_gramFiyat)+' TL/gr</span>';
  if(salt){
    h+='<div class="vf2-salt">Salt okunur</div>';
  }
  h+='<div class="vf2-oz-btns">';
  if(!salt){
    h+='<button type="button" class="vf2-btn-sec" id="vf2-uye-btn">+ Üye</button>';
    h+='<button type="button" class="vf2-btn-gold" id="vf2-yatirim-btn">+ Yatırım</button>';
  }
  h+='<button type="button" class="vf2-btn-excel" id="vf2-excel" title="Yatırım ve birikim özetini Excel olarak indir">&#8595; Excel</button>';
  h+='<button type="button" class="vf2-btn-excel vf2-btn-foto" id="vf2-foto" title="Raporu konu konu ayrı fotolar (PNG) olarak indir">&#8595; Foto</button>';
  h+='</div>';
  h+='</div>';

  h+='<div class="vf2-sekme">';
  h+='<button type="button" class="vf2-sekme-btn'+(!durumGor?" vf2-sekme-aktif":"")+'" data-gor="odeme">Ödemeler</button>';
  h+='<button type="button" class="vf2-sekme-btn'+(durumGor?" vf2-sekme-aktif":"")+'" data-gor="durum">Altınlar'+(bo.acikKayit?'<span class="vf2-sekme-rozet">'+bo.acikKayit+'</span>':"")+'</button>';
  h+='</div>';

  /* ── ANA TABLO ── */
  h+='<div class="vf2-tablo-dis'+(durumGor?" vf2-gizli":"")+'"><table class="vf2-tablo"><thead><tr>';
  h+='<th class="vf2-th-ay">AY</th>';
  _uyeler.forEach(function(u){
    var k=(u.ad||"").split(" ");
    var ad=hkEsc(k[0]||u.ad||"");
    var soy=k[1]?('<br><span class="vf2-th-soyad">'+hkEsc(k.slice(1).join(" "))+'</span>'):"";
    h+='<th>'+ad+soy+'</th>';
  });
  h+='<th>KİŞİ BAŞI</th>';
  h+='<th class="vf2-th-sep"></th>';
  ALTIN_TIPLER.forEach(function(t){h+='<th>'+TIP_AD[t]+'</th>';});
  h+='<th>NAKİT</th>';
  h+='<th>GÜNCEL</th><th></th>';
  h+='</tr></thead><tbody>';

  var cAdet={};ALTIN_TIPLER.forEach(function(t){cAdet[t]=0;});
  var cGram={};ALTIN_TIPLER.forEach(function(t){cGram[t]=0;});
  var cNakit=0,cDeger=0,cOdeme=0;
  var uyeToplam={};_uyeler.forEach(function(u){uyeToplam[u.id]=0;});

  if(!sirali.length){
    var cc=2+_uyeler.length+ALTIN_TIPLER.length+3;
    h+='<tr><td colspan="'+cc+'" class="vf2-bos">'+(salt?"Henüz kayıt yok.":'Henüz kayıt yok. "+ Yatırım Ekle" butonuna tıklayın.')+'</td></tr>';
  } else {
    sirali.forEach(function(ay){
      var tg={};TUM_TIPLER.forEach(function(t){tg[t]=[];});
      (ay.yatirimlar||[]).forEach(function(y){if(tg[y.tip])tg[y.tip].push(y);});
      /* Satır sayısı sadece altın tiplerinden belirle */
      var maxR=Math.max(1,Math.max.apply(null,ALTIN_TIPLER.map(function(t){return tg[t].length;})));
      var ayOdeme=ay.toplamOdeme||0;
      var ayDeger=(ay.yatirimlar||[]).reduce(function(s,y){return s+yDeger(y);},0);
      var ayNakit=(tg.nakit||[]).reduce(function(s,y){return s+(y.nakitTL||0);},0);
      var kp=kisiBasiOdeme(ay);
      cOdeme+=ayOdeme;cDeger+=ayDeger;cNakit+=ayNakit;
      _uyeler.forEach(function(u){if(ay.odemeler&&ay.odemeler[u.id])uyeToplam[u.id]+=kp;});
      ALTIN_TIPLER.forEach(function(t){
        (tg[t]||[]).forEach(function(y){
          cAdet[t]+=(y.adet||0);
          cGram[t]+=yGram(y);
        });
      });

      for(var ri=0;ri<maxR;ri++){
        h+='<tr class="vf2-satir">';
        if(ri===0){
          h+='<td class="vf2-td-ay" rowspan="'+maxR+'">'+ayLbl(ay.key)+'</td>';
          _uyeler.forEach(function(u){
            var odedi=(ay.odemeler&&ay.odemeler[u.id])||false;
            if(salt) h+='<td rowspan="'+maxR+'"><span class="vf2-ode-btn '+(odedi?"vf2-odedi":"vf2-bek")+'">'+(odedi?p(kp):'—')+'</span></td>';
            else h+='<td rowspan="'+maxR+'"><button class="vf2-ode-btn '+(odedi?"vf2-odedi":"vf2-bek")+'" data-id="'+hkEsc(ay.id)+'" data-uid="'+u.id+'">'+(odedi?p(kp):'—')+'</button></td>';
          });
          h+='<td rowspan="'+maxR+'" class="vf2-td-top">'+p(ayOdeme)+'</td>';
          h+='<td rowspan="'+maxR+'" class="vf2-th-sep"></td>';
        }
        /* Altın sütunları */
        ALTIN_TIPLER.forEach(function(t){
          var y=tg[t][ri];
          if(y)h+='<td class="vf2-td-adet"><span class="vf2-adet-n">'+y.adet+'</span><span class="vf2-adet-l">adet</span></td>';
          else h+='<td class="vf2-td-bos">—</td>';
        });
        /* Nakit sütunu — sadece ilk satırda göster */
        if(ri===0){
          h+='<td rowspan="'+maxR+'" class="vf2-td-yat '+(ayNakit>0?"vf2-td-nakit":"vf2-td-bos")+'">'+(ayNakit>0?p(ayNakit)+' TL':'—')+'</td>';
          h+='<td rowspan="'+maxR+'" class="vf2-td-gun">'+(_gramFiyat>0||ayNakit>0?p(ayDeger):' — ')+'</td>';
          h+='<td rowspan="'+maxR+'" class="vf2-td-aks">'+(salt?"":'<button class="vf2-duz-btn row-action-btn duzenle" data-id="'+hkEsc(ay.id)+'">&#9998;</button> <button class="vf2-sil-btn row-action-btn sil" data-id="'+hkEsc(ay.id)+'">&#10005;</button>')+'</td>';
        }
        h+='</tr>';
      }
    });

    /* Ortalama: her üye yalnız kendi ödemesinden. Hiç ödemeyen üyenin hücresi boş. */
    var n=sirali.length;
    var ortOdeme=sirali.reduce(function(s,a){return s+(a.toplamOdeme||0);},0)/n;
    var uyeOrt=vefaUyeOrtalamalari(_uyeler, sirali);
    h+='<tr class="vf2-ort-row"><td>Ortalama</td>';
    uyeOrt.forEach(function(ort){h+='<td>'+(ort==null?"—":p(ort))+'</td>';});
    h+='<td>'+p(ortOdeme)+'</td><td class="vf2-th-sep"></td>';
    ALTIN_TIPLER.forEach(function(){h+='<td>—</td>';});
    h+='<td>—</td><td></td><td></td></tr>';
    /* Toplam */
    h+='<tr class="vf2-tot-row"><td>Toplam</td>';
    _uyeler.forEach(function(u){h+='<td>'+p(uyeToplam[u.id])+'</td>';});
    h+='<td>'+p(cOdeme)+'</td><td class="vf2-th-sep"></td>';
    ALTIN_TIPLER.forEach(function(t){
      h+='<td class="vf2-td-adet">'+(cAdet[t]>0?'<span class="vf2-adet-n">'+cAdet[t]+'</span><span class="vf2-adet-l">adet</span>':'—')+'</td>';
    });
    h+='<td>'+(cNakit>0?p(cNakit)+' TL':'—')+'</td>';
    h+='<td class="vf2-td-gun">'+(_gramFiyat>0||cNakit>0?p(cDeger):'—')+'</td><td></td></tr>';
    /* Gram */
    h+='<tr class="vf2-gr-row"><td>Gram</td>';
    _uyeler.forEach(function(){h+='<td>—</td>';});
    h+='<td>—</td><td class="vf2-th-sep"></td>';
    ALTIN_TIPLER.forEach(function(t){h+='<td>'+(cGram[t]>0?p(cGram[t])+' gr':'—')+'</td>';});
    h+='<td>—</td><td></td><td></td></tr>';
  }
  h+='</tbody></table></div>';

  /* Mobil: tablo gizli; ay listesi (vf2-cards) */
  var adlar=kisaAdMap(_uyeler);
  h+='<div class="vf2-cards'+(durumGor?" vf2-gizli":"")+'">';
  if(!sirali.length){
    h+='<div class="vf2-ay vf2-ay-bos">'+(salt?"Henüz kayıt yok.":"Henüz kayıt yok. + Yatırım ile ekleyin.")+'</div>';
  } else {
    sirali.forEach(function(ay){
      var tgM={};TUM_TIPLER.forEach(function(t){tgM[t]=[];});
      (ay.yatirimlar||[]).forEach(function(y){if(tgM[y.tip])tgM[y.tip].push(y);});
      var ayOdemeM=ay.toplamOdeme||0;
      var kpM=kisiBasiOdeme(ay);
      var ayDegerM=(ay.yatirimlar||[]).reduce(function(s,y){return s+yDeger(y);},0);
      var ayNakitM=(tgM.nakit||[]).reduce(function(s,y){return s+(y.nakitTL||0);},0);
      h+='<article class="vf2-ay">';
      h+='<header class="vf2-ay-ust">';
      h+='<span class="vf2-ay-ad">'+ayLbl(ay.key)+'</span>';
      h+='<b class="vf2-ay-tutar">'+pKisa(ayOdemeM)+' TL</b>';
      if(!salt){
        h+='<span class="vf2-card-aks">';
        h+='<button type="button" class="vf2-duz-btn row-action-btn duzenle" data-id="'+hkEsc(ay.id)+'" aria-label="Düzenle">&#9998;</button>';
        h+='<button type="button" class="vf2-sil-btn row-action-btn sil" data-id="'+hkEsc(ay.id)+'" aria-label="Sil">&#10005;</button>';
        h+='</span>';
      }
      h+='</header><div class="vf2-ay-paylar">';
      _uyeler.forEach(function(u){
        var odedi=(ay.odemeler&&ay.odemeler[u.id])||false;
        var ic='<span class="vf2-pay-ad">'+hkEsc(adlar[u.id]||u.ad||"")+'</span><span class="vf2-pay-tutar">'+(odedi?pKisa(kpM):"—")+'</span>';
        var cls="vf2-pay vf2-ode-btn "+(odedi?"vf2-odedi":"vf2-bek");
        if(salt) h+='<span class="'+cls+'">'+ic+'</span>';
        else h+='<button type="button" class="'+cls+'" data-id="'+hkEsc(ay.id)+'" data-uid="'+hkEsc(u.id)+'">'+ic+'</button>';
      });
      h+='</div><footer class="vf2-ay-alt">';
      var chipParts=[];
      ALTIN_TIPLER.forEach(function(t){
        (tgM[t]||[]).forEach(function(y){
          chipParts.push('<span class="vf2-tip-tag vf2-tip-'+t+'"><b class="vf2-adet-n">'+y.adet+'</b> × '+TIP_KISA[t]+'</span>');
        });
      });
      if(ayNakitM>0) chipParts.push('<span class="vf2-tip-tag vf2-tip-nakit">NAKİT '+pKisa(ayNakitM)+'</span>');
      h+='<span class="vf2-ay-yat">'+(chipParts.length?chipParts.join('<span class="vf2-tip-ayrac"> · </span>'):'<span class="vf2-ay-yok">Yatırım yok</span>')+'</span>';
      h+='<span class="vf2-ay-deger">'+(_gramFiyat>0||ayNakitM>0?pKisa(ayDegerM)+' TL':'—')+'</span>';
      h+='</footer></article>';
    });
    h+='<article class="vf2-ay vf2-ay-toplam">';
    h+='<header class="vf2-ay-ust"><span class="vf2-ay-ad">Toplam</span><b class="vf2-ay-tutar">'+pKisa(cOdeme)+' TL</b></header>';
    h+='<div class="vf2-ay-paylar">';
    _uyeler.forEach(function(u){
      h+='<div class="vf2-pay vf2-pay-sabit"><span class="vf2-pay-ad">'+hkEsc(adlar[u.id]||u.ad||"")+'</span><span class="vf2-pay-tutar">'+pKisa(uyeToplam[u.id])+'</span></div>';
    });
    h+='</div><footer class="vf2-ay-alt">';
    var totParts=[];
    ALTIN_TIPLER.forEach(function(t){
      if(cAdet[t]>0) totParts.push('<span class="vf2-tip-tag vf2-tip-'+t+'"><b class="vf2-adet-n">'+cAdet[t]+'</b> × '+TIP_KISA[t]+'</span>');
    });
    if(cNakit>0) totParts.push('<span class="vf2-tip-tag vf2-tip-nakit">NAKİT '+pKisa(cNakit)+'</span>');
    h+='<span class="vf2-ay-yat">'+(totParts.length?totParts.join('<span class="vf2-tip-ayrac"> · </span>'):'<span class="vf2-ay-yok">Yatırım yok</span>')+'</span>';
    h+='<span class="vf2-ay-deger">'+(_gramFiyat>0||cNakit>0?pKisa(cDeger)+' TL':'—')+'</span>';
    h+='</footer>';
    if(sirali.length)h+='<div class="vf2-ay-ort">Aylık ortalama '+pKisa(ortOdeme)+' TL</div>';
    h+='</article>';
  }
  h+='</div>';

  h+=borcPanelHtml(bo);

  /* MODALLER */
  h+='<div class="bk-modal-overlay hidden" id="vf2-modal"><div class="modal-box" style="max-width:540px">';
  h+='<div class="modal-header"><h2 class="modal-title" id="vf2-modal-baslik">Yatırım Ekle</h2><button class="modal-close" id="vf2-modal-kapat">&#10005;</button></div>';
  h+='<div class="modal-body">';
  h+='<div style="display:flex;gap:12px;flex-wrap:wrap">';
  h+='<div class="field-group" style="flex:1"><label class="field-label">Ay</label><input type="month" id="vf2-ay-key" class="field-input" value="'+buAy+'"/><p id="vf2-ay-not" style="display:none;margin-top:6px;font-size:11px;line-height:1.35;color:var(--gold);font-weight:700"></p></div>';
  h+='<div class="field-group" style="flex:1.2"><label class="field-label">Toplam Ödeme (TL) <span id="vf2-pay-not" style="color:var(--text-muted);font-weight:400;font-size:10px;text-transform:none;letter-spacing:0"></span></label>';
  h+='<input type="number" id="vf2-ay-top" class="field-input" placeholder="0" min="0" step="0.01" inputmode="decimal"/></div></div>';
  h+='<div class="field-group"><label class="field-label">Kim Ödedi?</label><div class="vf2-ode-checks">';
  _uyeler.forEach(function(u){h+='<label class="vf2-ck-lbl"><input type="checkbox" class="vf2-ode-cb" value="'+hkEsc(u.id)+'" checked>'+hkEsc(u.ad)+'</label>';});
  h+='</div></div>';
  h+='<div class="field-group">';
  h+='<div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:8px">';
  h+='<label class="field-label" style="margin:0">Yatırım Kalemleri</label>';
  h+='<button class="vf2-btn-sec" id="vf2-kalem-btn" style="padding:4px 10px;font-size:11px">+ Kalem Ekle</button></div>';
  /* Kalem başlıkları — dinamik, nakit için farklı */
  h+='<div id="vf2-kalemler"></div></div>';
  h+='</div>';
  h+='<div class="modal-footer"><button class="btn-secondary" id="vf2-iptal">İptal</button><button class="btn-primary" id="vf2-kaydet">Kaydet</button></div>';
  h+='</div></div>';
  h+='<div class="bk-modal-overlay hidden" id="vf2-uye-modal"><div class="modal-box modal-sm">';
  h+='<div class="modal-header"><h2 class="modal-title">Üye Ekle</h2><button class="modal-close" id="vf2-uye-kapat">&#10005;</button></div>';
  h+='<div class="modal-body"><div class="field-group"><label class="field-label">Ad Soyad</label><input type="text" id="vf2-uye-ad" class="field-input" placeholder="Ad Soyad..." maxlength="60"/></div>';
  h+='<div class="field-group"><label class="field-label">Rol</label><input type="text" id="vf2-uye-rol" class="field-input" value="Üye" maxlength="30"/></div></div>';
  h+='<div class="modal-footer"><button class="btn-secondary" id="vf2-uye-iptal">İptal</button><button class="btn-primary" id="vf2-uye-kaydet">Kaydet</button></div>';
  h+='</div></div>';
  h+='</div>';
  c.innerHTML=h;
  bagla();
  kaydirmaGeri(kay);
  if(kay&&typeof requestAnimationFrame==="function")requestAnimationFrame(function(){kaydirmaGeri(kay);});
  if(kay&&typeof setTimeout==="function")setTimeout(function(){kaydirmaGeri(kay);},0);
}

var _kc=0;
function yeniKalem(y){
  var i=_kc++;
  var tip=y?y.tip:"gram";
  var nakit=tip==="nakit";
  var gramVal=y&&!nakit?((y.adet||1)*(TIP_GR[tip]||0)):0;
  var div=document.createElement("div");
  div.className="vf2-kalem-satir";div.id="vf2-k-"+i;
  if(y&&y.id)div.setAttribute("data-yid",y.id);

  if(nakit){
    /* NAKİT: TL tutarı + açıklama */
    div.innerHTML=
      '<select class="field-input vf2-k-tip" id="vf2-k-tip-'+i+'" style="flex:1.2">'+
      TUM_TIPLER.map(function(t){return'<option value="'+t+'"'+(tip===t?" selected":"")+'>'+TIP_AD[t]+'</option>';}).join('')+
      '</select>'+
      '<input type="number" class="field-input vf2-k-nakit" id="vf2-k-nakit-'+i+'" value="'+hkEsc(y&&y.nakitTL?y.nakitTL:"")+'" min="0" step="0.01" inputmode="decimal" style="flex:1" placeholder="TL Tutarı"/>'+
      '<input type="text" class="field-input vf2-k-ac" id="vf2-k-ac-'+i+'" value="'+hkEsc(y&&y.aciklama?y.aciklama:"")+'" style="flex:1.5" maxlength="80" placeholder="Açıklama (isteğe bağlı)"/>'+
      '<button class="vf2-k-sil" style="flex-shrink:0">&#10005;</button>';
  } else {
    /* ALTIN: adet + gram göstergesi */
    div.innerHTML=
      '<select class="field-input vf2-k-tip" id="vf2-k-tip-'+i+'" style="flex:1.2">'+
      TUM_TIPLER.map(function(t){return'<option value="'+t+'"'+(tip===t?" selected":"")+'>'+TIP_AD[t]+'</option>';}).join('')+
      '</select>'+
      '<input type="number" class="field-input vf2-k-adet" id="vf2-k-adet-'+i+'" value="'+(y&&y.adet?y.adet:1)+'" min="1" step="1" style="flex:0.7" placeholder="Adet"/>'+
      '<div class="vf2-gram-goster" id="vf2-k-gg-'+i+'" style="flex:0.9">'+p(gramVal)+' gr</div>'+
      '<button class="vf2-k-sil" style="flex-shrink:0">&#10005;</button>';
  }

  $("vf2-kalemler").appendChild(div);
  var tipSel=div.querySelector(".vf2-k-tip");

  tipSel.addEventListener("change",function(){
    /* Tipi değişince satırı yeniden oluştur */
    var yeniY={tip:tipSel.value,adet:1};
    var yeniDiv=document.createElement("div");yeniDiv.id=div.id;
    div.parentNode.replaceChild(yeniDiv,div);
    div=yeniDiv;
    /* Yeniden render */
    var tmp=_kc;_kc=parseInt(i);
    yeniKalem(yeniY);_kc=tmp;
    yeniDiv.parentNode.replaceChild($("vf2-k-"+i),yeniDiv);
  });

  var adetInp=div.querySelector(".vf2-k-adet");
  var gramGos=div.querySelector(".vf2-gram-goster");
  if(adetInp&&gramGos){
    adetInp.addEventListener("input",function(){
      gramGos.textContent=p((TIP_GR[tipSel.value]||0)*(parseInt(adetInp.value)||1))+" gr";
    });
  }
  div.querySelector(".vf2-k-sil").addEventListener("click",function(){div.remove();});
}

function payBolumGuncelle(){
  var el=$("vf2-pay-not");
  if(!el) return;
  var n=0;
  document.querySelectorAll(".vf2-ode-cb").forEach(function(cb){ if(cb.checked) n++; });
  var topEl=$("vf2-ay-top");
  var top=topEl?parseFloat(topEl.value):0;
  if(!(top>0)) top=0;
  if(n<=0){
    el.textContent="· kişi seçilmedi";
    return;
  }
  el.textContent="· ÷ "+n+" kişi"+(top>0?" · kişi başı "+p(top/n)+" TL":"");
}
function ayNotGuncelle(){
  var el=$("vf2-ay-not");
  if(!el)return;
  var keyEl=$("vf2-ay-key");
  var key=keyEl?keyEl.value:"";
  var modal=$("vf2-modal");
  var kayitId=modal?(modal.getAttribute("data-id")||""):"";
  var n=ayniAySayisi(key, kayitId);
  if(!key||n<=0){
    el.textContent="";
    el.style.display="none";
    return;
  }
  el.style.display="";
  el.textContent=kayitId
    ?("Bu ayda "+n+" kayıt daha var. Yalnızca bu kayıt güncellenir.")
    :("Bu ayda zaten "+n+" kayıt var. Yenisi onların yanına eklenir.");
}
function modalAc(opts){
  opts=opts||{};
  var mevcut=opts.id?ayBul(opts.id):null;
  var ayKey=mevcut?(mevcut.key||""):(opts.ayKey||"");
  var modal=$("vf2-modal");
  if(modal)modal.setAttribute("data-id", mevcut?mevcut.id:"");
  $("vf2-modal-baslik").textContent=mevcut?"Yatırımı Düzenle":"Yatırım Ekle";
  $("vf2-ay-key").value=ayKey;
  $("vf2-ay-top").value=mevcut?(mevcut.toplamOdeme||""):"";
  $("vf2-kalemler").innerHTML="";_kc=0;
  document.querySelectorAll(".vf2-ode-cb").forEach(function(cb){
    cb.checked=mevcut?!!(mevcut.odemeler&&mevcut.odemeler[cb.value]):true;
  });
  payBolumGuncelle();
  ayNotGuncelle();
  if(mevcut&&mevcut.yatirimlar&&mevcut.yatirimlar.length){
    mevcut.yatirimlar.forEach(function(y){yeniKalem(y);});
  }
  _vfModalKoruma=Date.now()+450;
  if(modal){
    modal.classList.remove("hidden");
    modal.style.pointerEvents="none";
  }
  setTimeout(function(){
    var m=$("vf2-modal");
    if(m&&!m.classList.contains("hidden"))m.style.pointerEvents="";
    var t=$("vf2-ay-top");if(t)t.focus();
  },350);
}

function vfModalKapat(id){
  var m=$(id||"vf2-modal");
  if(m){m.classList.add("hidden");m.style.pointerEvents="";}
  _vfModalKoruma=0;
}

function gorunumAc(gor){
  _gorunum=gor==="durum"?"durum":"odeme";
  render();
}
function ozetYenile(){
  var eski=document.querySelector(".vf2-parca-ozet");
  if(!eski||!eski.parentNode)return;
  var wrap=document.createElement("div");
  wrap.innerHTML=parcaYanOzet(parcaOzet());
  if(wrap.firstChild)eski.parentNode.replaceChild(wrap.firstChild,eski);
}

function bagla(){
  var excelBtn=$("vf2-excel");
  if(excelBtn)excelBtn.addEventListener("click",function(e){e.preventDefault();vefaExcelIndir();});
  var fotoBtn=$("vf2-foto");
  if(fotoBtn)fotoBtn.addEventListener("click",function(e){e.preventDefault();vefaFotoIndir();});
  document.querySelectorAll("[data-pfiltre]").forEach(function(btn){
    btn.addEventListener("click",function(e){
      e.preventDefault();
      var f=btn.getAttribute("data-pfiltre")||"hepsi";
      _parcaFiltre=f==="borc"||f==="elimde"?f:"hepsi";
      _gorunum="durum";
      render();
    });
  });
  if(vefaSalt()){
    document.querySelectorAll("[data-gor]").forEach(function(btn){
      btn.addEventListener("click",function(e){
        e.preventDefault();
        gorunumAc(btn.dataset.gor);
      });
    });
    return;
  }
  document.querySelectorAll(".vf2-ode-btn").forEach(function(btn){
    btn.addEventListener("click",async function(){
      var ay=ayBul(btn.dataset.id);
      if(!ay)return;if(!ay.odemeler)ay.odemeler={};
      ay.odemeler[btn.dataset.uid]=!ay.odemeler[btn.dataset.uid];
      await fbKaydet();render();
    });
  });
  document.querySelectorAll(".vf2-duz-btn").forEach(function(btn){btn.addEventListener("click",function(e){e.preventDefault();e.stopPropagation();modalAc({id:btn.dataset.id});});});
  document.querySelectorAll(".vf2-sil-btn").forEach(function(btn){
    btn.addEventListener("click",async function(){
      if(!confirm("Bu yatırımı silmek istiyor musunuz?"))return;
      var sira=_aylar.findIndex(function(a){return a.id===btn.dataset.id;}),silinen=_aylar[sira];
      _aylar=_aylar.filter(function(a){return a.id!==btn.dataset.id;});
      if(silinen)hkGeriAlGoster("Yatırım silindi",async function(){
        hkGeriKoy(_aylar,silinen,sira);
        await fbKaydet();render();
      });
      await fbKaydet();render();
    });
  });
  $("vf2-yatirim-btn").addEventListener("click",function(e){
    e.preventDefault();e.stopPropagation();
    var buAy=new Date().getFullYear()+"-"+String(new Date().getMonth()+1).padStart(2,"0");
    modalAc({ayKey:buAy});
  });
  var ayInp=$("vf2-ay-key");
  if(ayInp)ayInp.addEventListener("change", ayNotGuncelle);
  $("vf2-modal-kapat").addEventListener("click",function(){vfModalKapat("vf2-modal");});
  $("vf2-iptal").addEventListener("click",function(){vfModalKapat("vf2-modal");});
  $("vf2-modal").addEventListener("click",function(e){
    if(e.target!==$("vf2-modal"))return;
    if(Date.now()<_vfModalKoruma)return;
    vfModalKapat("vf2-modal");
  });
  var vfBox=$("vf2-modal")&&$("vf2-modal").querySelector(".modal-box");
  if(vfBox)vfBox.addEventListener("click",function(e){e.stopPropagation();});
  $("vf2-kalem-btn").addEventListener("click",function(){yeniKalem(null);});
  document.querySelectorAll(".vf2-ode-cb").forEach(function(cb){
    cb.addEventListener("change", payBolumGuncelle);
  });
  var vfTop=$("vf2-ay-top");
  if(vfTop) vfTop.addEventListener("input", payBolumGuncelle);
  $("vf2-kaydet").addEventListener("click",async function(){
    var key=$("vf2-ay-key").value,top=parseFloat($("vf2-ay-top").value)||0;
    if(!key){alert("Ay seçiniz.");return;}
    if(!top||top<=0){$("vf2-ay-top").focus();return;}
    var odemeler={};document.querySelectorAll(".vf2-ode-cb").forEach(function(cb){odemeler[cb.value]=cb.checked;});
    var secili=0;
    Object.keys(odemeler).forEach(function(id){ if(odemeler[id]) secili++; });
    if(secili<1){alert("Tutarı bölmek için en az bir kişi seçin.");return;}
    var yatirimlar=[];
    document.querySelectorAll(".vf2-kalem-satir").forEach(function(satir){
      var i=satir.id.replace("vf2-k-","");
      var tip=$("vf2-k-tip-"+i)?.value||"gram";
      var eski=satir.getAttribute("data-yid")||"";
      if(tip==="nakit"){
        var ntl=parseFloat($("vf2-k-nakit-"+i)?.value)||0;
        var ac=($("vf2-k-ac-"+i)?.value||"").trim();
        if(ntl>0)yatirimlar.push({id:eski||uid(),tip:"nakit",nakitTL:ntl,aciklama:ac});
      } else {
        var adet=parseInt($("vf2-k-adet-"+i)?.value)||1;
        if(adet>0)yatirimlar.push({id:eski||uid(),tip:tip,adet:adet});
      }
    });
    var kayitId=$("vf2-modal").getAttribute("data-id")||"";
    ayKaydet(_aylar,{id:kayitId,key:key,toplamOdeme:top,odemeler:odemeler,yatirimlar:yatirimlar});
    await fbKaydet();vfModalKapat("vf2-modal");render();
  });
  $("vf2-uye-btn").addEventListener("click",function(e){
    e.preventDefault();e.stopPropagation();
    $("vf2-uye-ad").value="";$("vf2-uye-rol").value="Üye";
    _vfModalKoruma=Date.now()+450;
    var um=$("vf2-uye-modal");
    if(um){
      um.classList.remove("hidden");
      um.style.pointerEvents="none";
    }
    setTimeout(function(){
      var m=$("vf2-uye-modal");
      if(m&&!m.classList.contains("hidden"))m.style.pointerEvents="";
      var a=$("vf2-uye-ad");if(a)a.focus();
    },350);
  });
  $("vf2-uye-kapat").addEventListener("click",function(){vfModalKapat("vf2-uye-modal");});
  $("vf2-uye-iptal").addEventListener("click",function(){vfModalKapat("vf2-uye-modal");});
  $("vf2-uye-modal").addEventListener("click",function(e){
    if(e.target!==$("vf2-uye-modal"))return;
    if(Date.now()<_vfModalKoruma)return;
    vfModalKapat("vf2-uye-modal");
  });
  var uyeBox=$("vf2-uye-modal")&&$("vf2-uye-modal").querySelector(".modal-box");
  if(uyeBox)uyeBox.addEventListener("click",function(e){e.stopPropagation();});
  $("vf2-uye-kaydet").addEventListener("click",async function(){
    var ad=($("vf2-uye-ad").value||"").trim(),rol=($("vf2-uye-rol").value||"Üye").trim();
    if(!ad){$("vf2-uye-ad").focus();return;}
    _uyeler.push({id:uid(),ad:ad,rol:rol});
    await fbKaydet();vfModalKapat("vf2-uye-modal");render();
  });

  document.querySelectorAll("[data-gor]").forEach(function(btn){
    btn.addEventListener("click",function(e){
      e.preventDefault();
      gorunumAc(btn.dataset.gor);
    });
  });
  document.querySelectorAll(".alt-durum-btn[data-parca]").forEach(function(btn){
    btn.addEventListener("click",async function(e){
      e.preventDefault();
      var id=btn.getAttribute("data-parca");
      if(!id)return;
      var st=parcaDurum(id);
      if(st.durum==="borc")delete _altinDurum[id];
      else _altinDurum[id]={durum:"borc",uyeId:""};
      await fbKaydet();
      render();
    });
  });
  document.querySelectorAll(".vf2-kisi-sec").forEach(function(sel){
    sel.addEventListener("change",async function(){
      var id=sel.getAttribute("data-parca");
      if(!id||parcaDurum(id).durum!=="borc")return;
      var v=sel.value||"";
      if(v==="__dis"){
        var eski=parcaDurum(id);
        _altinDurum[id]={durum:"borc",uyeId:"",dis:true,disAd:eski.disAd||""};
        _disOdak=id;
      } else if(v){
        _altinDurum[id]={durum:"borc",uyeId:v};
      } else {
        _altinDurum[id]={durum:"borc",uyeId:""};
      }
      await fbKaydet();
      render();
    });
  });
  document.querySelectorAll(".vf2-dis-ad").forEach(function(inp){
    inp.addEventListener("input",function(){
      var id=inp.getAttribute("data-parca");
      if(!id)return;
      var st=parcaDurum(id);
      if(st.durum!=="borc"||!st.dis)return;
      _altinDurum[id]={durum:"borc",uyeId:"",dis:true,disAd:inp.value};
      ozetYenile();
    });
    inp.addEventListener("blur",async function(){
      var id=inp.getAttribute("data-parca");
      if(!id)return;
      var st=parcaDurum(id);
      if(st.durum!=="borc"||!st.dis)return;
      var ad=String(inp.value||"").trim();
      inp.value=ad;
      _altinDurum[id]={durum:"borc",uyeId:"",dis:true,disAd:ad};
      ozetYenile();
      await fbKaydet();
    });
  });
  if(_disOdak){
    var hedef=_disOdak;
    _disOdak="";
    document.querySelectorAll(".vf2-dis-ad").forEach(function(el){
      if(el.getAttribute("data-parca")===hedef)el.focus();
    });
  }
}

function vefaOnizleme(veri){
  var geri={uyeler:_uyeler,aylar:_aylar,borclar:_borclar,altinDurum:_altinDurum,gram:_gramFiyat,gor:_gorunum,filtre:_parcaFiltre};
  _uyeler=(veri&&veri.uyeler)||[];
  _aylar=ayListe(veri&&veri.aylar);
  _borclar=[];
  _altinDurum=(veri&&veri.altinDurum)||{};
  _gramFiyat=parseFloat(veri&&veri.gramFiyat)||0;
  _gorunum=veri&&veri.gorunum==="durum"?"durum":"odeme";
  _parcaFiltre=veri&&(veri.filtre==="borc"||veri.filtre==="elimde")?veri.filtre:"hepsi";
  var html="";
  try{ render(); html=($("vefa-container")||{}).innerHTML||""; }
  finally{
    /* yerel: ekran örneği durumu geri almaz */
    if(!(veri&&veri.yerel)){
      _uyeler=geri.uyeler; _aylar=geri.aylar; _borclar=geri.borclar;
      _altinDurum=geri.altinDurum; _gramFiyat=geri.gram; _gorunum=geri.gor; _parcaFiltre=geri.filtre;
    }
  }
  return html;
}
async function vinit(){await fbYukle();render();}
return{init:vinit,excelIndir:vefaExcelIndir,excelOlustur:vefaExcelOlustur,fotoIndir:vefaFotoIndir,fotoOlustur:vefaFotoOlustur,fotoRapor:function(veri,simdi){return vefaFotoRapor(vefaRaporModel(veri),simdi);},uyeOrtalamalari:vefaUyeOrtalamalari,onizleme:vefaOnizleme,ayKaydet:ayKaydet};
})();


/* ===== MUHTAC MODULE ===== */
var MuhtacModule=(function(){
var $=function(id){return document.getElementById(id);};
var _kisiler=[];
var _mhModalKoruma=0;
var _aktifKisi=null;
var _islemler=[];

function mp(n){return Number(n||0).toLocaleString("tr-TR",{minimumFractionDigits:2,maximumFractionDigits:2});}
function mhKurus(n){return Math.round((parseFloat(n)||0)*100);}
function mhKalan(gerekli,verilen){return Math.max(0,mhKurus(gerekli)-mhKurus(verilen))/100;}
function muid(){return "mh"+Date.now()+"_"+Math.random().toString(36).substr(2,5);}
function mTarih(t){if(!t)return"";var p=t.split("-");return p[2]+"."+p[1]+"."+p[0];}
function kisiToplam(k){return (k.zekatlar||[]).reduce(function(s,z){return s+(parseFloat(z.miktar)||0);},0);}

function mhTarihtenYil(t){
  if(!t)return null;
  var s=String(t).trim();
  if(s.length<4)return null;
  var yy=s.substr(0,4);
  if(!/^\d{4}$/.test(yy))return null;
  var n=parseInt(yy,10);
  if(n<1900||n>2200)return null;
  return yy;
}
function mhYillaraGoreGelir(){
  var yGelir={};
  _islemler.forEach(function(i){
    if(i.tip!=="gelir")return;
    var y=mhTarihtenYil(i.tarih);
    if(!y)return;
    yGelir[y]=(yGelir[y]||0)+(parseFloat(i.tutar)||0);
  });
  return yGelir;
}
function mhYillaraGoreZekatVerilen(){
  var yZekat={};
  _kisiler.forEach(function(k){
    (k.zekatlar||[]).forEach(function(z){
      var y=mhTarihtenYil(z.tarih);
      if(!y)return;
      yZekat[y]=(yZekat[y]||0)+(parseFloat(z.miktar)||0);
    });
  });
  return yZekat;
}
function mhZekatGerekli(gelir){return (parseFloat(gelir)||0)/40;}
function mhToplamGelir(yGel){
  return Object.keys(yGel).reduce(function(s,y){return s+(yGel[y]||0);},0);
}
function mhYilListesi(yGel,yZekat){
  var set={};
  Object.keys(yGel).forEach(function(yy){set[yy]=1;});
  Object.keys(yZekat).forEach(function(yy){set[yy]=1;});
  return {yillar:Object.keys(set).sort(function(a,b){return b.localeCompare(a);})};
}

async function fbYukle(){
  if(!window._fbDb)return;
  try{var v=await fbRtdbOku("muhtac");_kisiler=(Array.isArray(v)?v:Object.values(v||{})).filter(function(k){return k&&typeof k==="object";});}catch(e){}
}
async function fbKaydet(){
  if(!window._fbDb)return;
  try{var obj={};_kisiler.forEach(function(k){obj[k.id]=k;});await fbRtdbRef("muhtac").set(obj);}catch(e){}
}

function render(){
  var c=$("muhtac-container");if(!c)return;
  var genelToplam=_kisiler.reduce(function(s,k){return s+kisiToplam(k);},0);
  var bugun=hkBugun();
  var yGel=mhYillaraGoreGelir();
  var yZekat=mhYillaraGoreZekatVerilen();
  var topGelir=mhToplamGelir(yGel);
  var topGerekli=mhZekatGerekli(topGelir);
  var topKalan=mhKalan(topGerekli,genelToplam);
  var yOz=mhYilListesi(yGel,yZekat);
  var buYil=String(new Date().getFullYear());

  var h='<div class="mh-wrap">';

  /* Özet — toplam + yıllık kartlar */
  h+='<div class="mh-header">';
  h+='<div class="mh-h-icerik">';
  h+='<div class="mh-h-total">';
  h+='<div class="mh-h-total-title">Toplam özet</div>';
  h+='<div class="mh-h-total-satir"><span class="mh-h-total-lbl">Gelir</span> '+mp(topGelir)+' TL</div>';
  h+='<div class="mh-h-total-satir mh-h-gerekli"><span class="mh-h-total-lbl">Gerekli (1/40)</span> '+mp(topGerekli)+' TL</div>';
  h+='<div class="mh-h-total-satir mh-h-verilen"><span class="mh-h-total-lbl">Verilen</span> '+mp(genelToplam)+' TL</div>';
  h+='<div class="mh-h-total-satir mh-h-kalan'+(topKalan>0.005?"":" mh-h-kalan-ok")+'"><span class="mh-h-total-lbl">Kalan</span> '+mp(topKalan)+' TL</div>';
  h+='<div class="mh-h-total-meta">'+_kisiler.length+' kişi</div>';
  h+='</div>';
  if(yOz.yillar.length>0){
    h+='<aside class="mh-h-yil" aria-label="Yıllık zekat özeti">';
    h+='<div class="mh-h-yil-title">Yıllık özet</div>';
    h+='<div class="mh-yil-list">';
    yOz.yillar.forEach(function(yy){
      var gel=yGel[yy]||0;
      var gerekli=mhZekatGerekli(gel);
      var verilen=yZekat[yy]||0;
      var kalan=mhKalan(gerekli,verilen);
      var barPct=gerekli>0?Math.min(100,Math.round((verilen/gerekli)*100)):0;
      var eksik=gerekli>0&&verilen<gerekli-0.005;
      h+='<div class="mh-yil-kart'+(yy===buYil?" mh-yil-bu-yil":"")+(eksik?" mh-yil-eksik":"")+'" style="--mh-yil-bar:'+barPct+'%" title="Verilen / gerekli zekat">';
      h+='<span class="mh-yil-eti">'+yy+'</span>';
      h+='<span class="mh-yil-satir"><span class="mh-yil-satir-lbl">Gelir</span> '+mp(gel)+' TL</span>';
      h+='<span class="mh-yil-satir mh-yil-gerekli"><span class="mh-yil-satir-lbl">Gerekli</span> '+mp(gerekli)+' TL</span>';
      h+='<span class="mh-yil-satir mh-yil-verilen"><span class="mh-yil-satir-lbl">Verilen</span> '+mp(verilen)+' TL</span>';
      h+='<span class="mh-yil-satir mh-yil-kalan'+(eksik?"":" mh-yil-kalan-ok")+'"><span class="mh-yil-satir-lbl">Kalan</span> '+mp(kalan)+' TL</span>';
      if(gerekli>0){
        h+='<span class="mh-yil-oran">%'+barPct+' karşılandı</span>';
      }
      h+='<span class="mh-yil-bar-track" aria-hidden="true"><span class="mh-yil-bar-fill"></span></span>';
      h+='</div>';
    });
    h+='</div></aside>';
  }
  h+='</div>';
  h+='<button class="mh-ekle-btn" id="mh-kisi-ekle-btn">+ Kişi Ekle</button>';
  h+='</div>';

  /* Kişi listesi */
  if(!_kisiler.length){
    h+='<div class="mh-bos">🤲<br><br>Henüz kişi eklenmemiş</div>';
  } else {
    h+='<div class="mh-liste">';
    _kisiler.forEach(function(k){
      var top=kisiToplam(k);
      var sonZ=(k.zekatlar&&k.zekatlar.length)?k.zekatlar[k.zekatlar.length-1]:null;
      h+='<div class="mh-kisi-kart" data-id="'+hkEsc(k.id)+'">';
      h+='<div class="mh-kisi-avatar">'+hkEsc((k.ad||"?").charAt(0).toUpperCase())+'</div>';
      h+='<div class="mh-kisi-bilgi">';
      h+='<div class="mh-kisi-ad">'+hkEsc(k.ad)+'</div>';
      if(k.not)h+='<div class="mh-kisi-not">'+hkEsc(k.not)+'</div>';
      h+='<div class="mh-kisi-meta">';
      h+='<span class="mh-meta-item">'+(k.zekatlar?k.zekatlar.length:0)+' kayıt</span>';
      if(sonZ)h+='<span class="mh-meta-item">Son: '+mTarih(sonZ.tarih)+'</span>';
      h+='</div></div>';
      h+='<div class="mh-kisi-sag">';
      h+='<div class="mh-kisi-toplam">'+mp(top)+' TL</div>';
      h+='<div class="mh-kisi-toplam-label">toplam zekat</div>';
      h+='</div>';
      h+='<button class="mh-sil-kisi-btn row-action-btn sil" data-id="'+k.id+'">&#10005;</button>';
      h+='</div>';
    });
    h+='</div>';
  }

  /* Kişi Ekle Modal */
  h+='<div class="bk-modal-overlay hidden" id="mh-modal"><div class="modal-box modal-sm">';
  h+='<div class="modal-header"><h2 class="modal-title">Kişi Ekle</h2><button class="modal-close" id="mh-modal-kapat">&#10005;</button></div>';
  h+='<div class="modal-body">';
  h+='<div class="field-group"><label class="field-label">Ad Soyad</label><input type="text" id="mh-kisi-ad" class="field-input" placeholder="Ad Soyad..." maxlength="60"/></div>';
  h+='<div class="field-group"><label class="field-label">Not (mahalle, açıklama...)</label><input type="text" id="mh-kisi-not" class="field-input" placeholder="isteğe bağlı" maxlength="100"/></div>';
  h+='</div>';
  h+='<div class="modal-footer"><button class="btn-secondary" id="mh-modal-iptal">İptal</button><button class="btn-primary" id="mh-modal-kaydet">Kaydet</button></div>';
  h+='</div></div>';

  /* Kişi Detay Modal — popup */
  h+='<div class="bk-modal-overlay hidden" id="mh-detay-modal"><div class="modal-box" style="max-width:520px;max-height:80vh;display:flex;flex-direction:column">';
  h+='<div class="modal-header" style="flex-shrink:0">';
  h+='<div style="display:flex;align-items:center;gap:12px;flex:1">';
  h+='<div class="mh-detay-avatar" id="mh-d-avatar"></div>';
  h+='<div><div class="mh-detay-ad" id="mh-d-ad"></div><div class="mh-detay-not" id="mh-d-not"></div></div>';
  h+='<div style="margin-left:auto;text-align:right"><div class="mh-detay-toplam-rakam" id="mh-d-toplam"></div><div class="mh-detay-toplam-label">toplam zekat</div></div>';
  h+='</div>';
  h+='<button class="modal-close" id="mh-detay-kapat">&#10005;</button>';
  h+='</div>';
  /* Zekat ekle formu */
  h+='<div class="mh-zekat-form" style="flex-shrink:0">';
  h+='<div class="mh-form-baslik">+ Zekat Ekle</div>';
  h+='<div class="mh-form-row">';
  h+='<div class="field-group"><label class="field-label">Tarih</label><input type="date" id="mh-z-tarih" class="field-input" value="'+bugun+'"/></div>';
  h+='<div class="field-group" style="flex:1.2"><label class="field-label">Miktar (TL)</label><input type="number" id="mh-z-miktar" class="field-input" placeholder="0" min="0" step="0.01" inputmode="decimal"/></div>';
  h+='<div class="field-group" style="flex:2"><label class="field-label">Açıklama</label><input type="text" id="mh-z-aciklama" class="field-input" placeholder="Ramazan zekatı..." maxlength="100"/></div>';
  h+='<button class="mh-zekat-ekle-btn" id="mh-zekat-kaydet-btn">Ekle</button>';
  h+='</div></div>';
  /* Zekat geçmişi */
  h+='<div class="mh-zekat-liste" id="mh-d-liste" style="overflow-y:auto;flex:1"></div>';
  h+='</div></div>';

  h+='</div>';
  c.innerHTML=h;
  bagla();
  if(_aktifKisi&&_kisiler.some(function(k){return k.id===_aktifKisi;})){
    kisiDetayGuncelle(_aktifKisi);
    var dm=$("mh-detay-modal");
    if(dm)dm.classList.remove("hidden");
  }
}

function kisiDetayGuncelle(kid){
  var k=_kisiler.find(function(x){return x.id===kid;});
  if(!k)return;
  var zList=k.zekatlar||[];
  var zTop=kisiToplam(k);
  var av=$("mh-d-avatar");if(av)av.textContent=k.ad.charAt(0).toUpperCase();
  var ad=$("mh-d-ad");if(ad)ad.textContent=k.ad;
  var not=$("mh-d-not");if(not)not.textContent=k.not||"";
  var top=$("mh-d-toplam");if(top)top.textContent=mp(zTop)+" TL";
  var liste=$("mh-d-liste");if(!liste)return;
  if(!zList.length){
    liste.innerHTML='<div class="mh-bos" style="padding:20px;font-size:13px">Henüz zekat kaydı yok</div>';
    return;
  }
  var h='<table class="mh-tablo"><thead><tr><th>TARİH</th><th>MİKTAR</th><th>AÇIKLAMA</th><th></th></tr></thead><tbody>';
  zList.slice().reverse().forEach(function(z){
    h+='<tr class="mh-satir">';
    h+='<td class="mh-td-tarih">'+mTarih(z.tarih)+'</td>';
    h+='<td class="mh-td-miktar">'+mp(z.miktar)+' TL</td>';
    h+='<td class="mh-td-aciklama">'+hkEsc(z.aciklama||'—')+'</td>';
    h+='<td><button class="mh-sil-zekat-btn row-action-btn sil" data-zid="'+hkEsc(z.id)+'" data-kid="'+hkEsc(kid)+'">&#10005;</button></td>';
    h+='</tr>';
  });
  h+='<tr class="mh-toplam-row"><td>Toplam</td><td>'+mp(zTop)+' TL</td><td></td><td></td></tr>';
  h+='</tbody></table>';
  liste.innerHTML=h;
  /* Zekat sil event */
  liste.querySelectorAll(".mh-sil-zekat-btn").forEach(function(btn){
    btn.addEventListener("click",async function(){
      if(!confirm("Bu zekat kaydını silmek istiyor musunuz?"))return;
      var kk=_kisiler.find(function(x){return x.id===btn.dataset.kid;});
      if(kk&&kk.zekatlar){
        var sira=kk.zekatlar.findIndex(function(z){return z.id===btn.dataset.zid;}),silinen=kk.zekatlar[sira];
        kk.zekatlar=kk.zekatlar.filter(function(z){return z.id!==btn.dataset.zid;});
        if(silinen)hkGeriAlGoster("Zekat kaydı silindi",async function(){
          var k2=_kisiler.find(function(x){return x.id===btn.dataset.kid;});
          if(!k2)return;
          if(!k2.zekatlar)k2.zekatlar=[];
          hkGeriKoy(k2.zekatlar,silinen,sira);
          await fbKaydet();render();
        });
      }
      await fbKaydet();
      kisiDetayGuncelle(btn.dataset.kid);
      render();
    });
  });
}

function bagla(){
  /* Kişi kartına tıkla — popup aç */
  document.querySelectorAll(".mh-kisi-kart").forEach(function(el){
    el.addEventListener("click",function(e){
      if(e.target.closest(".mh-sil-kisi-btn"))return;
      e.preventDefault();e.stopPropagation();
      _aktifKisi=el.dataset.id;
      kisiDetayGuncelle(_aktifKisi);
      _mhModalKoruma=Date.now()+450;
      var dm=$("mh-detay-modal");
      if(dm){
        dm.classList.remove("hidden");
        dm.style.pointerEvents="none";
      }
      setTimeout(function(){
        var m=$("mh-detay-modal");
        if(m&&!m.classList.contains("hidden"))m.style.pointerEvents="";
      },350);
    });
  });
  function mhKapat(id){
    var m=$(id);
    if(m){m.classList.add("hidden");m.style.pointerEvents="";}
    if(id==="mh-detay-modal")_aktifKisi=null;
    _mhModalKoruma=0;
  }
  /* Detay kapat */
  $("mh-detay-kapat").addEventListener("click",function(){mhKapat("mh-detay-modal");});
  $("mh-detay-modal").addEventListener("click",function(e){
    if(e.target!==$("mh-detay-modal"))return;
    if(Date.now()<_mhModalKoruma)return;
    mhKapat("mh-detay-modal");
  });
  var detayBox=$("mh-detay-modal")&&$("mh-detay-modal").querySelector(".modal-box");
  if(detayBox)detayBox.addEventListener("click",function(e){e.stopPropagation();});
  /* Zekat ekle */
  $("mh-zekat-kaydet-btn").addEventListener("click",async function(){
    if(!_aktifKisi)return;
    var tarih=$("mh-z-tarih").value;
    var miktar=parseFloat($("mh-z-miktar").value)||0;
    var aciklama=($("mh-z-aciklama").value||"").trim();
    if(!tarih||miktar<=0){$("mh-z-miktar").focus();return;}
    var k=_kisiler.find(function(x){return x.id===_aktifKisi;});
    if(!k)return;
    if(!k.zekatlar)k.zekatlar=[];
    k.zekatlar.push({id:muid(),tarih:tarih,miktar:miktar,aciklama:aciklama});
    await fbKaydet();
    $("mh-z-miktar").value="";$("mh-z-aciklama").value="";
    kisiDetayGuncelle(_aktifKisi);
    render();
  });
  /* Kişi sil */
  document.querySelectorAll(".mh-sil-kisi-btn").forEach(function(btn){
    btn.addEventListener("click",async function(e){
      e.stopPropagation();
      if(!confirm("Bu kişiyi ve tüm zekat kayıtlarını silmek istiyor musunuz?"))return;
      var sira=_kisiler.findIndex(function(k){return k.id===btn.dataset.id;}),silinen=_kisiler[sira];
      _kisiler=_kisiler.filter(function(k){return k.id!==btn.dataset.id;});
      if(silinen)hkGeriAlGoster("Kişi silindi",async function(){
        hkGeriKoy(_kisiler,silinen,sira);
        await fbKaydet();render();
      });
      if(_aktifKisi===btn.dataset.id){mhKapat("mh-detay-modal");}
      await fbKaydet();render();
    });
  });
  /* Kişi Ekle modal */
  $("mh-kisi-ekle-btn").addEventListener("click",function(e){
    e.preventDefault();e.stopPropagation();
    $("mh-kisi-ad").value="";$("mh-kisi-not").value="";
    _mhModalKoruma=Date.now()+450;
    var modal=$("mh-modal");
    if(modal){
      modal.classList.remove("hidden");
      modal.style.pointerEvents="none";
    }
    setTimeout(function(){
      var m=$("mh-modal");
      if(m&&!m.classList.contains("hidden"))m.style.pointerEvents="";
      var a=$("mh-kisi-ad");if(a)a.focus();
    },350);
  });
  $("mh-modal-kapat").addEventListener("click",function(){mhKapat("mh-modal");});
  $("mh-modal-iptal").addEventListener("click",function(){mhKapat("mh-modal");});
  $("mh-modal").addEventListener("click",function(e){
    if(e.target!==$("mh-modal"))return;
    if(Date.now()<_mhModalKoruma)return;
    mhKapat("mh-modal");
  });
  var mhBox=$("mh-modal")&&$("mh-modal").querySelector(".modal-box");
  if(mhBox)mhBox.addEventListener("click",function(e){e.stopPropagation();});
  $("mh-modal-kaydet").addEventListener("click",async function(){
    var ad=($("mh-kisi-ad").value||"").trim();
    var not=($("mh-kisi-not").value||"").trim();
    if(!ad){$("mh-kisi-ad").focus();return;}
    _kisiler.push({id:muid(),ad:ad,not:not,zekatlar:[]});
    await fbKaydet();mhKapat("mh-modal");render();
  });
}

async function minit(){
  if(typeof IslemlerDB!=="undefined")_islemler=await IslemlerDB.getAll();
  else _islemler=[];
  await fbYukle();
  render();
}
return{init:minit};
})();
