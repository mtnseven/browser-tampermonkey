// ==UserScript==
// @name         Makro Menü
// @namespace    local
// @version      9.4
// @description  Yüzen makro menü: ürün listesi ayıklama, alan seçip kopyalama, ana içerik, Markdown/metin dışa aktarma, medya kaynakları
// @match        *://*/*
// @run-at       document-end
// @grant        GM_xmlhttpRequest
// @grant        GM_getValue
// @grant        GM_setValue
// @connect      *
// @require      https://cdn.jsdelivr.net/npm/mux.js@6.3.0/dist/mux-mp4.min.js
// @require      https://cdn.jsdelivr.net/npm/modern-screenshot@4.7.0/dist/index.js
// @updateURL    https://raw.githubusercontent.com/mtnseven/browser-tampermonkey/main/makro-menu.user.js
// @downloadURL  https://raw.githubusercontent.com/mtnseven/browser-tampermonkey/main/makro-menu.user.js
// ==/UserScript==

// ===== AG (her cercevede calisir) =====
// Ana sayfa menuyu cizer. iframe icinde menu cizilmez; yalniz medya
// toplanir ve ana sayfa sorunca iletilir. Mesajlar kuruluma ozel
// gizli anahtarla isaretlenir; sayfa kodu sahte adres sokamaz.
var UST=window.top===window.self;
var TOK=GM_getValue('mm_gizli','');
if(!TOK){TOK=Math.random().toString(36).slice(2)+Date.now().toString(36);GM_setValue('mm_gizli',TOK)}

// Sayfa acildigi andan itibaren medya ag kayitlari (tampon dolsa da kacmaz)
var MZ=[],MZG={};
function medyaAd(n,t){return /\.(mp4|webm|m4a|m4v|mp3|ogg|oga|wav|flac|mov|m3u8|mpd|ts|m4s)(\?|#|$)/i.test(n)||t=='video'||t=='audio'}
try{if(performance.setResourceTimingBufferSize)performance.setResourceTimingBufferSize(3000)}catch(e){}
try{
  new PerformanceObserver(function(L){
    var E=L.getEntries();
    for(var i=0;i<E.length;i++)if(medyaAd(E[i].name,E[i].initiatorType)&&!MZG[E[i].name]){
      MZG[E[i].name]=1;MZ.push(E[i].name);
      if(MZ.length>2000)delete MZG[MZ.shift()];
    }
  }).observe({type:'resource',buffered:true});
}catch(e){}

// DQ: secici ile belge + acik Shadow DOM'lar icinde derin arama
function DQ(sel,kok,l){
  kok=kok||document;l=l||[];
  var E=kok.querySelectorAll(sel),i;
  for(i=0;i<E.length;i++)l.push(E[i]);
  var A=kok.querySelectorAll('*');
  for(i=0;i<A.length;i++)if(A[i].shadowRoot&&A[i].id!='__ls')DQ(sel,A[i].shadowRoot,l);
  return l;
}

// iframe tarafi: ana sayfa 'sor' deyince video/ses ogeleri ve ag kayitlari gider
if(!UST)window.addEventListener('message',function(ev){
  var d=ev.data;
  if(!d||d.mm!==TOK||d.is!=='sor'||ev.source!==window.top)return;
  var l=[],V=DQ('video,audio'),i,j;
  for(i=0;i<V.length;i++){
    var t=V[i].tagName=='AUDIO'?'audio':'video',u=V[i].currentSrc||V[i].src;
    if(u)l.push([u,t]);
    var so=V[i].querySelectorAll('source');
    for(j=0;j<so.length;j++)if(so[j].src)l.push([so[j].src,t]);
  }
  for(i=0;i<MZ.length;i++)l.push([MZ[i],'tara']);
  if(l.length)window.top.postMessage({mm:TOK,is:'medya',l:l},'*');
});

// ===== AYARLAR =====
var AYAR={
  simge:'\u2699',      // yuzen dugmenin ikonu
  sag:10,              // sagdan uzaklik (px)
  alt:100,             // alttan uzaklik (px)
  boy:28,              // dugme boyu (px); 8.3: zeminsiz cark, 44'ten kuculdu
  zemin:'#222',
  yazi:'#fff',
  vurgu:'#0f0'
};

// ===== KATEGORI =====
// Kategori: [ikon, ad, [maddeler]]. Madde: [ikon, ad, is anahtari].
// Ana menude dogrudan madde de durabilir (ucuncu oge is anahtari).
// Sira satir yeriyle degisir. Ad bir fonksiyonsa menu her acilista
// yeniden hesaplanir (sayac, ayar durumu).
var KATEGORI=[
  ['\u{1F3AF}','Alan seç (kopyala, indir, PDF, PNG)','alanSec'],
  ['\u{1F6D2}','Alışveriş',[
    ['\u{1F6D2}',function(){return 'Ürün listesini ayıkla ('+UL().length+')'},'urunAyikla'],
    ['\u{1F4CB}','Toplanan listeyi kopyala (bağlantılı)','urunKopya'],
    ['\u{1F4C4}','Toplanan listeyi kopyala (bağlantısız)','urunKopyaB'],
    ['\u{1F5D1}','Listeyi temizle','urunSil']
  ]],
  ['\u{1F4F0}','Ana içerik',[
    ['\u{1F4DD}','Markdown kopyala','anaMd'],
    ['\u{1F4C4}','Metin kopyala','anaTxt']
  ]],
  ['\u{1F4E4}','Tüm sayfa',[
    ['\u{1F4CB}','Markdown kopyala','mdKopya'],
    ['\u{1F4C4}','Metin kopyala','txtKopya'],
    ['\u{1F4BE}','Markdown indir','mdIndir'],
    ['\u{1F4BE}','Metin indir','txtIndir'],
    ['\u{1F310}','HTML indir','htmlIndir'],
    ['\u{1F5A8}','PDF (yazdır)','pdfTum'],
    ['\u{1F5BC}','PNG (tam sayfa)','pngTum']
  ]],
  ['✂️','Seçili yazıyı kopyala','secimKopya'],
  ['\u{1F517}',function(){return 'Bağlantılar: '+(BAG()?'temiz':'yok')},'bagDegis'],
  ['\u{1F50E}','Kaynakları listele','kaynakListe']
];

// ===== ISLER =====
var ISLER={
  urunAyikla:function(){URUN()},
  urunKopya:function(){var l=UL();if(!l.length)return N('Liste boş');K(UMET(l),'Ürün listesi ('+l.length+')')},
  urunKopyaB:function(){var l=UL();if(!l.length)return N('Liste boş');K(UMET(l,1),'Ürün listesi, bağlantısız ('+l.length+')')},
  urunSil:function(){var n=UL().length;GM_setValue('mm_urun',[]);N('Liste silindi ('+n+' ürün)')},
  alanSec:function(){SEC()},
  pdfTum:function(){PDF()},
  pngTum:function(){PNG(null,'Tüm sayfa')},
  anaMd:function(){K(MD(ANA(),1),'Ana içerik (MD)')},
  anaTxt:function(){K(TX(ANA()),'Ana içerik (metin)')},
  mdKopya:function(){K(MD(document.body),'Markdown')},
  txtKopya:function(){K(document.body.innerText,'Metin')},
  mdIndir:function(){IN(MD(document.body),'.md','text/markdown')},
  txtIndir:function(){IN(document.body.innerText,'.txt','text/plain')},
  htmlIndir:function(){IN(document.documentElement.outerHTML,'.html','text/html')},
  secimKopya:function(){
    var s=getSelection();
    if(!s||s.isCollapsed||!s.rangeCount)return N('Önce sayfada yazı seç');
    var d=document.createElement('div');
    for(var i=0;i<s.rangeCount;i++)d.appendChild(s.getRangeAt(i).cloneContents());
    K(MD(d,1),'Seçili yazı');
  },
  bagDegis:function(){GM_setValue('mm_bag',!BAG());N('Bağlantılar: '+(BAG()?'temiz (izleme parametresiz)':'yok'))},
  kaynakListe:function(){LS()}
};

// ===== YARDIMCILAR =====
// N: alt ortada bildirim; s saniye (varsayilan 3)
function N(m,s){
  var n=document.createElement('div');
  n.textContent=m;
  n.style.cssText='position:fixed;left:50%;transform:translateX(-50%);bottom:'+(AYAR.alt+70)+'px;max-width:90vw;background:#000;color:'+AYAR.vurgu+';padding:.6em 1em;border-radius:6px;font:'+Math.round(14*F())+'px/1.4 sans-serif;white-space:pre-line;text-align:center;z-index:2147483647;box-shadow:0 2px 8px #000';
  document.body.appendChild(n);
  setTimeout(function(){if(n.parentNode)n.parentNode.removeChild(n)},(s||3)*1000);
}

// BOY: kopyalanan metnin buyuklugu (karakter, KB, yaklasik token)
function BOY(t){
  var kb=new Blob([t]).size/1024, tk=Math.round(t.length/3.5);
  return t.length.toLocaleString('tr-TR')+' karakter · '+(kb<10?kb.toFixed(1).replace('.',','):Math.round(kb))+' KB · ≈'+(tk<1000?tk:(tk/1000).toFixed(1).replace('.',',')+' bin')+' token';
}

function K(t,ad){
  if(navigator.clipboard&&navigator.clipboard.writeText){
    navigator.clipboard.writeText(t).then(function(){N('✅ '+ad+' kopyalandı\n'+BOY(t),4)},function(){KE(t,ad)});
  }else KE(t,ad);
}

function KE(t,ad){
  var a=document.createElement('textarea');
  a.value=t;
  a.style.cssText='position:fixed;left:-9999px;top:0';
  document.body.appendChild(a);
  a.focus();a.select();
  var ok=false;
  try{ok=document.execCommand('copy')}catch(e){}
  a.parentNode.removeChild(a);
  N(ok?('✅ '+ad+' kopyalandı\n'+BOY(t)):('❌ '+ad+' KOPYALANAMADI'),4);
}

function IN(t,uzanti,tip){
  var u=URL.createObjectURL(new Blob([t],{type:tip}));
  var a=document.createElement('a');
  a.href=u;
  a.download=(document.title||'sayfa').replace(/[^\wÀ-ɏ -]/g,'').substr(0,50)+uzanti;
  document.body.appendChild(a);
  a.click();
  a.parentNode.removeChild(a);
  setTimeout(function(){URL.revokeObjectURL(u)},4000);
  N('⬇ indiriliyor\n'+BOY(t));
}

// BAG: Markdown'da baglanti yazilsin mi (true: temiz adres, false: yok)
function BAG(){return GM_getValue('mm_bag',true)}

// TEMIZ: izleme parametrelerini atar, bilinen magazalarda kisa adres verir
var IZP=/^(utm_.*|fbclid|gclid|gbraid|wbraid|msclkid|yclid|igshid|mc_[ce]id|ref|ref_|_encoding|pd_rd_.*|pf_rd_.*|qid|sr|keywords|crid|sprefix|dib|dib_tag|content-id|sp_csd|psc|th|tag|linkcode|boutiqueid|merchantid|sav|adjust_.*|_gl|spm|scm|trk|tracking.*|source|campaign.*|sk|s|rd)$/i;
function TEMIZ(h){
  var u;
  try{u=new URL(h,location.href)}catch(e){return h}
  if(!/^https?:$/.test(u.protocol))return '';
  if(/\/sspa\/click|\/gp\/slredirect/.test(u.pathname)&&u.searchParams.get('url')){
    try{u=new URL(decodeURIComponent(u.searchParams.get('url')),u.origin)}catch(e){}
  }
  var host=u.hostname.replace(/^www\./,'');
  var m=u.pathname.match(/\/(?:dp|gp\/product|gp\/aw\/d)\/([A-Z0-9]{10})/);
  if(/amazon\./.test(host)&&m)return 'https://'+host+'/dp/'+m[1];
  var q=[];
  u.searchParams.forEach(function(v,k){if(!IZP.test(k))q.push(k+'='+v)});
  if(/hepsiburada|trendyol|n11\.com|ciceksepeti|teknosa|mediamarkt|vatanbilgisayar|itopya|incehesap/.test(host))q=[];
  return 'https://'+host+u.pathname.replace(/\/$/,'')+(q.length?'?'+q.join('&'):'');
}

// COP: klonda gorunmeyen ve gereksiz ogeleri atar
var COPSEL='script,style,noscript,svg,iframe,template,link,meta,canvas,video,audio,[hidden],[aria-hidden="true"]';
var REKSEL='nav,header,footer,aside,form,button,select,dialog,[role=navigation],[role=banner],[role=contentinfo],[role=complementary],[role=dialog],[role=search],[class*="cookie" i],[id*="cookie" i],[class*="advert" i],[id*="advert" i],[class*="sponsor" i],[class*="banner" i],[class*="popup" i],[class*="newsletter" i],[class*="share" i],[class*="social" i],[class*="breadcrumb" i],[class*="related" i],[class*="recommend" i],[id*="ad-" i],[class*="ad-slot" i],[class*="ads-" i],ins.adsbygoogle';
function SIL(c,sel){var s=c.querySelectorAll(sel);for(var i=0;i<s.length;i++)if(s[i].parentNode)s[i].parentNode.removeChild(s[i])}

// ANA: sayfanin ana icerigi (menu, reklam, alt bilgi disinda)
function ANA(){
  var adaylar=document.querySelectorAll('main,article,[role=main],#content,#main,.content,.post,.entry-content');
  var en=null,el=0;
  for(var i=0;i<adaylar.length;i++){var u=(adaylar[i].innerText||'').length;if(u>el){el=u;en=adaylar[i]}}
  var kok=en&&el>(document.body.innerText.length*.25)?en:document.body;
  var c=kok.cloneNode(true);
  SIL(c,COPSEL);SIL(c,REKSEL);
  return c;
}

// TX: dugumun gorunen metni (bos satirlar sikistirilir)
function TX(d){return GOR(d,function(c){return c.innerText}).replace(/\n{3,}/g,'\n\n').trim()}

// GOR: klonu ekran disinda belgeye koyup f ile metin okur (innerText yerlesim ister)
function GOR(d,f){
  var c=d.isConnected?d.cloneNode(true):d;
  if(d.isConnected)SIL(c,COPSEL);
  var k=document.createElement('div');
  k.style.cssText='position:fixed;left:-9999px;top:0;width:800px';
  k.appendChild(c);
  document.body.appendChild(k);
  var r=f(c);
  k.parentNode.removeChild(k);
  return r;
}

// MD: dugumu Markdown'a cevirir. bas: baslik ve adres satiri eklenmesin
function MD(d,bas){
  var r=GOR(d,function(c){
    SIL(c,COPSEL);
    var bag=BAG(),i,e;
    var L=c.querySelectorAll('a');
    for(i=0;i<L.length;i++){
      e=L[i];
      var y=e.textContent.replace(/\s+/g,' ').trim(),h=bag?TEMIZ(e.getAttribute('href')||''):'';
      if(!y){e.parentNode.removeChild(e);continue}
      e.textContent=h&&y.length>1?' ['+y+']('+h+') ':' '+y+' ';
    }
    var H=c.querySelectorAll('h1,h2,h3,h4');
    for(i=0;i<H.length;i++)H[i].insertBefore(document.createTextNode('#'.repeat(+H[i].tagName[1])+' '),H[i].firstChild);
    var Li=c.querySelectorAll('li');
    for(i=0;i<Li.length;i++)Li[i].insertBefore(document.createTextNode('- '),Li[i].firstChild);
    var B=c.querySelectorAll('b,strong');
    for(i=0;i<B.length;i++)if(B[i].textContent.trim()&&!B[i].querySelector('a,h1,h2,h3,h4,li')){B[i].insertBefore(document.createTextNode('**'),B[i].firstChild);B[i].appendChild(document.createTextNode('**'))}
    return c.innerText;
  }).replace(/[ \t]+\n/g,'\n').replace(/\n{3,}/g,'\n\n').trim();
  return bas?r:'# '+document.title+'\n'+TEMIZ(location.href)+'\n\n'+r;
}

// ===== URUN LISTESI =====
// Kart: sayfada tekrar eden, icinde fiyat ve baglanti olan kutu.
// Fiyat oneginden yukari cikilir; ebeveyni en az 3 fiyatli kardes
// tasiyan ilk ata karttir. En buyuk kart grubunun yarisindan kucuk
// gruplar (oneri seritleri) ve menu, reklam ici gruplar atilir.
var FYT=/(?:₺|TL|TRY|\$|€|USD|EUR) ?\d[\d.,]*\d|(?<![\d.,])(?:\d{1,3}(?:\.\d{3})+|\d+)(?:,\d{1,2})?\s*(?:₺|TL|TRY)(?![A-Za-z])|(?<![\d.,])\d[\d,]*\.\d{2}\s*(?:\$|€)/;
var SPN=/\b(sponsorlu|sponsored|reklam|advertisement|öne çıkan reklam)\b/i;
var DISGRUP='nav,header,footer,aside,[role=navigation],[role=banner],[role=complementary],[class*="carousel" i],[class*="slider" i],[class*="swiper" i],[class*="recommend" i],[class*="related" i],[class*="sponsor" i]';
function UL(){return GM_getValue('mm_urun',[]).map(function(x){return x.replace(/ \| (?!https?:\/\/)([^|]+)$/,' | https://$1')})}

var FMEM=new WeakMap();
function AH(e){return e.matches('a[href]')||!!e.querySelector('a[href]')}
function FIYATLI(e){if(!FMEM.has(e))FMEM.set(e,FYT.test((e.textContent||'').replace(/\s+/g,' ')));return FMEM.get(e)}

function KARTLAR(){
  var yap=document.createTreeWalker(document.body,NodeFilter.SHOW_TEXT,null),t,ust=[],gor=new Set();
  while((t=yap.nextNode())){
    var s=t.nodeValue;
    if(s.length<60&&/\d/.test(s)&&/(₺|TL|TRY|\$|€|\d)/.test(s)){
      var p=t.parentElement;
      for(var j=0;j<3&&p&&!FIYATLI(p);j++)p=p.parentElement;
      if(p&&!gor.has(p)){gor.add(p);ust.push(p)}
    }
  }
  var kart=new Map();
  ust.forEach(function(p){
    for(var a=p;a&&a.parentElement&&a!==document.body;a=a.parentElement){
      var kar=a.parentElement.children,n=0;
      if(kar.length<3)continue;
      for(var k=0;k<kar.length&&n<3;k++)if(kar[k]!==a&&AH(kar[k])&&FIYATLI(kar[k]))n++;
      if(n>=2&&AH(a)){kart.set(a,a.parentElement);break}
    }
  });
  var grup=new Map();
  kart.forEach(function(ebe,a){if(!grup.has(ebe))grup.set(ebe,[]);grup.get(ebe).push(a)});
  var son0=[],iyi=[],en=0,son=[];kart.forEach(function(e,a){son0.push(a)});
  grup.forEach(function(l,ebe){
    if(l.length<3)return;
    // kart icindeki alt grup (satici satirlari) ayri urun degildir
    if(son0.some(function(c){return c!==ebe&&c.contains(ebe)&&grup.get(kart.get(c)).length>=l.length}))return;
    // grubun en az %30'unda gorsel olmali (filtre listesi urun sayilmaz; gec yuklenen gorsel kart atilmaz)
    if(l.filter(function(c){return c.querySelector('img,picture')}).length<l.length*.3)return;
    if(ebe.closest(DISGRUP))return;
    iyi.push(l);if(l.length>en)en=l.length;
  });
  // ana listeden cok kucuk gruplar (yan seritler) atilir
  iyi.forEach(function(l){if(l.length>=en*.4)son=son.concat(l)});
  son.sort(function(x,y){return x.compareDocumentPosition(y)&Node.DOCUMENT_POSITION_FOLLOWING?-1:1});
  return son;
}

function TEMIZY(s){return (s||'').replace(/\s+/g,' ').replace(/\|/g,'/').trim()}

function BASLIK(c){
  var l=[],i,s;
  var H=c.querySelectorAll('h2,h3,h4,[class*="title" i],[class*="name" i],[class*="desc" i]');
  for(i=0;i<H.length;i++){
    s=TEMIZY(H[i].getAttribute('aria-label')||H[i].getAttribute('title')||H[i].textContent);
    if(s.length>3&&!FYT.test(s)&&!SPN.test(s))l.push(s);
  }
  var A=c.querySelectorAll('a[title],a[aria-label],img[alt]');
  for(i=0;i<A.length;i++){s=TEMIZY(A[i].getAttribute('title')||A[i].getAttribute('aria-label')||A[i].getAttribute('alt'));if(s.length>10)l.push(s)}
  if(!l.length){var L=c.querySelectorAll('a[href]');for(i=0;i<L.length;i++){s=TEMIZY(L[i].textContent);if(s.length>10&&!FYT.test(s))l.push(s)}}
  // en uzunu al; marka gibi kisa ayri parca uzun baslikta yoksa basa ekle
  l.sort(function(a,b){return b.length-a.length});
  var b=l[0]||'';
  for(i=1;i<l.length;i++)if(l[i].length<30&&b.toLowerCase().indexOf(l[i].toLowerCase())<0&&/^[\wÀ-ɏ.\- ]+$/.test(l[i])&&H.length&&[].some.call(H,function(h){return TEMIZY(h.textContent)==l[i]})){b=l[i]+' '+b;break}
  return b.replace(/\s*\d+\s*y\u0131ld\u0131z \u00fczerinden.*$|\s*\d[\d.,]*\s*out of 5 stars.*$/i,'').slice(0,250);
}

function FIYAT(c){
  var E=c.querySelectorAll('[class*="price" i],[class*="fiyat" i],[data-test-id*="price" i],[data-testid*="price" i]'),i;
  for(i=0;i<E.length;i++){
    var e=E[i];
    if(/old|prev|strike|original|list|eski|indirimsiz/i.test((e.className&&e.className.baseVal!=null?'':e.className)+' '+(e.getAttribute('data-test-id')||'')+' '+(e.getAttribute('data-testid')||''))||e.querySelector('del,s,strike'))continue;
    if(e.closest('del,s,strike,[data-a-strike],[class*="old" i],[class*="strike" i],[class*="original" i],[class*="list-price" i],[class*="basket" i],[class*="installment" i],[class*="taksit" i]'))continue;
    var off=e.querySelector('.a-offscreen'),t=TEMIZY(off?off.textContent:e.textContent),m=t.match(FYT);
    if(m)return m[0].replace(/\s+/g,' ');
  }
  var m2=TEMIZY(c.innerText).match(FYT)||TEMIZY(c.textContent).match(FYT);
  return m2?m2[0]:'';
}

function TAKSIT(c){
  var S=(c.innerText||'').split('\n');
  for(var i=0;i<S.length;i++){
    var s=TEMIZY(S[i]);
    if(/taksit|\d+\s*[x×]\s*[\d.,]+|\d+\s*ay\b|peşin fiyat/i.test(s))return s.slice(0,60);
  }
  return '';
}

function LINK(c,bas){
  var L=[].slice.call(c.querySelectorAll('a[href]')),en=null,el=-1,b20=(bas||'').slice(0,20).toLowerCase();
  if(c.matches('a[href]'))L.unshift(c);
  for(var i=0;i<L.length;i++){
    var h=L[i].getAttribute('href')||'';
    if(!h||h[0]=='#'||/^javascript:/i.test(h))continue;
    var p=(/\/dp\/|\/gp\/product|-p-|\/urun|\/product|\/p\//i.test(h)?1000:0)+L[i].textContent.length+(L[i].querySelector('img,h2,h3')?50:0)+(b20&&((L[i].getAttribute('title')||'')+L[i].textContent).toLowerCase().indexOf(b20)>=0?2000:0);
    if(p>el){el=p;en=L[i]}
  }
  var asin=c.getAttribute('data-asin')||(c.querySelector('[data-asin]')||{getAttribute:function(){return ''}}).getAttribute('data-asin');
  if(/amazon\./.test(location.hostname)&&asin&&/^[A-Z0-9]{10}$/.test(asin))return 'https://'+location.hostname.replace(/^www\./,'')+'/dp/'+asin;
  return en?TEMIZ(en.getAttribute('href')):'';
}

function URUN(){
  var K0=KARTLAR(),l=UL(),var_=new Set(l.map(function(x){return x.split(' | ').pop()})),yeni=0,spn=0,bos=0;
  K0.forEach(function(c){
    var mt=(c.innerText||'').slice(0,400);
    if(SPN.test(mt)||c.matches('[data-component-type*="sponsored"],.AdHolder,[class*="sponsor" i],[class*="advert" i]')){spn++;return}
    var b=BASLIK(c),f=FIYAT(c),u=LINK(c,b);
    if(!b||!f||!u){bos++;return}
    if(var_.has(u))return;
    var_.add(u);
    l.push([b,f,TAKSIT(c)||'-',u].join(' | '));
    yeni++;
  });
  GM_setValue('mm_urun',l);
  if(!l.length)return N('Ürün kartı bulunamadı ('+K0.length+' aday)',4);
  K(UMET(l),'Bu sayfa +'+yeni+' (sponsorlu '+spn+', eksik '+bos+') · toplam '+l.length);
}

function UMET(l,yb){return '# Ürün listesi · '+l.length+' ürün\n# başlık | fiyat | taksit'+(yb?'':' | bağlantı')+'\n'+(yb?l.map(function(x){return x.replace(/ \| [^|]*$/,'')}):l).join('\n')}

// ===== OLCEK =====
// F: telefonda masaustu gorunumu acikken arayuz ekranda kucuk kalir;
// dokunmatik cihazda gorunur alan olcegi 1'in altindaysa arayuz o
// oranda buyutulur (dugme, menu, cubuk, bildirim).
function F(){
  try{if(matchMedia('(pointer:coarse)').matches&&window.visualViewport&&visualViewport.scale<.9)return Math.min(3,1/visualViewport.scale)}catch(e){}
  return 1;
}
function BY(){return Math.round(AYAR.boy*F())}

// ===== GORUNTU: PNG ve PDF =====
// PNG: modern-screenshot (@require) ogeyi tuvale cizer; capraz alan
// gorselleri GM_xmlhttpRequest ile cekilir (tuval kirlenmez).
// Tum sayfada once sayfa adim adim kaydirilir, gec yuklenen gorseller
// gelir, sonra basa donulur.
function GMVERI(u){
  return new Promise(function(ok){
    try{GM_xmlhttpRequest({method:'GET',url:u,responseType:'blob',timeout:15000,
      onload:function(r){if(r.status>=400||!r.response)return ok(false);var f=new FileReader();f.onload=function(){ok(f.result)};f.onerror=function(){ok(false)};f.readAsDataURL(r.response)},
      onerror:function(){ok(false)},ontimeout:function(){ok(false)}})}catch(e){ok(false)}
  });
}
function BEKLE(ms){return new Promise(function(r){setTimeout(r,ms)})}
function KAYDIR(){
  var y0=scrollY,i=0;
  function adim(){
    if(i++>80||innerHeight+scrollY>=document.documentElement.scrollHeight-2){scrollTo(0,y0);return BEKLE(400)}
    scrollBy(0,innerHeight*.9);return BEKLE(250).then(adim);
  }
  return adim();
}
function ARAYUZ(g){[B,M,document.getElementById('__mmsec')].forEach(function(e){if(e)e.style.visibility=g?'':'hidden'})}
function PNG(els,ad){
  var MS=typeof modernScreenshot!='undefined'?modernScreenshot:window.modernScreenshot;
  if(!MS)return N('PNG kütüphanesi yüklenmedi');
  var tum=!els||!els.length;
  if(tum)els=[document.documentElement];
  N('\u{1F5BC} PNG hazırlanıyor…',6);
  var bg=getComputedStyle(document.body).backgroundColor;
  if(!bg||bg=='rgba(0, 0, 0, 0)')bg=getComputedStyle(document.documentElement).backgroundColor;
  if(!bg||bg=='rgba(0, 0, 0, 0)')bg='#fff';
  var on=tum?KAYDIR():Promise.resolve();
  ARAYUZ(false);
  on.then(function(){
    return Promise.all(els.map(function(e){
      var h=tum?document.documentElement.scrollHeight:e.getBoundingClientRect().height;
      var s=Math.min(window.devicePixelRatio||1,2,15000/Math.max(1,h));
      return MS.domToCanvas(e,{scale:s,backgroundColor:bg,fetchFn:GMVERI,timeout:20000,
        width:tum?document.documentElement.scrollWidth:undefined,height:tum?h:undefined,
        filter:function(n){return n!==B&&n!==M&&n.id!=='__mmsec'}});
    }));
  }).then(function(T){
    ARAYUZ(true);
    var c=T[0];
    if(T.length>1){
      var w=0,h=0;T.forEach(function(t){w=Math.max(w,t.width);h+=t.height+10});
      c=document.createElement('canvas');c.width=w;c.height=h;
      var x=c.getContext('2d'),y=0;x.fillStyle=bg;x.fillRect(0,0,w,h);
      T.forEach(function(t){x.drawImage(t,0,y);y+=t.height+10});
    }
    c.toBlob(function(b){INB(b,'.png');N('⬇ '+ad+' PNG\n'+c.width+'×'+c.height+' px · '+Math.round(b.size/1024)+' KB',4)},'image/png');
  }).catch(function(x){ARAYUZ(true);N('PNG hatası: '+(x&&x.message||x),5)});
}
// PDF: tarayicinin yazdirma penceresi (Hedef: PDF olarak kaydet).
// Secim varsa yalniz secilen ogelerin kopyasi basilir.
function PDF(els){
  var st=document.createElement('style'),k=null;
  if(els&&els.length){
    k=document.createElement('div');k.id='__mmbaski';
    els.forEach(function(e){var c=e.cloneNode(true);c.style.outline='';c.style.width=e.getBoundingClientRect().width+'px';k.appendChild(c)});
    document.body.appendChild(k);
    st.textContent='#__mmbaski{display:none}@media print{body>*:not(#__mmbaski){display:none!important}#__mmbaski{display:block!important}#__mmbaski>*{margin-bottom:10px;break-inside:avoid}}';
  }else st.textContent='@media print{#__mmsec{display:none!important}}';
  document.head.appendChild(st);
  ARAYUZ(false);
  function son(){ARAYUZ(true);if(st.parentNode)st.parentNode.removeChild(st);if(k&&k.parentNode)k.parentNode.removeChild(k);removeEventListener('afterprint',son)}
  addEventListener('afterprint',son);
  setTimeout(function(){print();setTimeout(son,1500)},50);
}
// INB: blob indirir
function INB(b,uzanti){
  var u=URL.createObjectURL(b),a=document.createElement('a');
  a.href=u;a.download=(document.title||'sayfa').replace(/[^\wÀ-ɏ -]/g,'').substr(0,50)+uzanti;
  document.body.appendChild(a);a.click();a.parentNode.removeChild(a);
  setTimeout(function(){URL.revokeObjectURL(u)},8000);
}

// ===== ALAN SEC =====
// Dokun: yeni oge secilir (coklu). Secili alanin icine yeniden dokunmak
// o secimi bir ust kutuya buyutur (yazi -> kart -> izgara).
// Cubuk (tek satir, yana kayar):
//  ⬆ Üst / ⬇ Alt  son secimi bir ust kutuya buyutur / geri daraltir
//  ↶ Geri         son islemi geri alir (secimi birakmak da budur)
//  ⧉ Benzerleri   son secime benzeyen butun ogeleri secer (ayni etiket ve
//                 sinif zinciri; ornek: bir urun basligi -> butun basliklar)
//  Kopyala / Indir (MD, Metin), PDF, PNG
// Cubuk secilen alanin ustune binerse kendiliginden obur kenara gecer;
// bilgi satirina dokununca elle de gecer.
function SEC(){
  if(document.getElementById('__mmsec'))return;
  var sec=[],uz=null,f=Math.min(F(),2),altta=false,gecmis=[],alt=new WeakMap();
  var C=document.createElement('div');C.id='__mmsec';
  function yer(){C.style.top=altta?'':'0';C.style.bottom=altta?'0':''}
  C.style.cssText='position:fixed;left:0;right:0;z-index:2147483647;background:rgba(17,17,17,.94);color:#fff;font:'+Math.round(12*f)+'px sans-serif;padding:.25em .3em;box-shadow:0 0 6px #000';
  yer();
  var bilgi=document.createElement('div');bilgi.style.cssText='cursor:pointer;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;padding:0 .2em .2em';
  bilgi.onclick=function(e){e.stopPropagation();altta=!altta;yer()};
  var S=document.createElement('div');S.style.cssText='display:flex;gap:.3em;overflow-x:auto;flex-wrap:nowrap;-webkit-overflow-scrolling:touch;scrollbar-width:none';
  C.appendChild(bilgi);C.appendChild(S);
  function dg(y,fn,ip){var b=document.createElement('button');b.textContent=y;b.title=ip||'';b.style.cssText='flex:0 0 auto;background:#333;color:#fff;border:1px solid #555;border-radius:6px;padding:.35em .55em;font:inherit;white-space:nowrap';b.onclick=function(e){e.stopPropagation();e.preventDefault();fn()};S.appendChild(b)}
  function sira(l){return l.slice().sort(function(x,y){return x.compareDocumentPosition(y)&Node.DOCUMENT_POSITION_FOLLOWING?-1:1})}
  function ad(e){if(!e)return '';var r=e.getBoundingClientRect(),t=(e.innerText||'').replace(/\s+/g,' ').trim().slice(0,30);return e.tagName.toLowerCase()+' '+Math.round(r.width)+'×'+Math.round(r.height)+(t?' «'+t+'»':'')}
  function yaz(){bilgi.textContent=sec.length?'✔ '+sec.length+' alan · '+BOY(TX(BIR())).split(' · ')[0]+' · son: '+ad(sec[sec.length-1])+'  ⇅':'Alana dokun · yeniden dokun = bir üst kutu  ⇅'}
  function isa(e,v){e.style.outline=v?'3px solid #0f0':'';e.style.outlineOffset=v?'-3px':''}
  function BIR(){var d=document.createElement('div');sira(sec).forEach(function(e){var c=e.cloneNode(true);c.style.outline='';d.appendChild(c)});return d}
  function ekle(t){sec=sec.filter(function(x){if(t.contains(x)||x.contains(t)){isa(x,0);return false}return true});sec.push(t);isa(t,1)}
  function kayit(){gecmis.push(sec.slice());if(gecmis.length>50)gecmis.shift()}
  // yerles: cubuk son secimin ustune biniyorsa daha az ortusen kenara gecer
  function yerles(){
    var s=sec[sec.length-1];if(!s)return;
    var r=s.getBoundingClientRect(),h=C.offsetHeight,H=innerHeight;
    var ust_=Math.max(0,Math.min(r.bottom,h)-Math.max(r.top,0)),alt_=Math.max(0,Math.min(r.bottom,H)-Math.max(r.top,H-h));
    if(altta?alt_>ust_:ust_>alt_){altta=!altta;yer()}
  }
  function guncel(){yaz();yerles()}
  function yukari(s){
    // gorunusu ayni olan sarmal kutular atlanir (h2 > a > div ayni boyutta)
    var r=s.getBoundingClientRect(),p=s.parentElement;
    while(p&&p.parentElement&&p.parentElement!==document.body){var q=p.getBoundingClientRect();if(Math.abs(q.width-r.width)>4||Math.abs(q.height-r.height)>4)break;p=p.parentElement}
    if(!p||p===document.body||p===document.documentElement){N('En üst kutu');return}
    kayit();alt.set(p,s);isa(s,0);sec.splice(sec.indexOf(s),1);ekle(p);guncel();
  }
  function imza(e){return e.tagName+'.'+[].slice.call(e.classList).filter(function(c){return !/\d{3,}/.test(c)}).sort().join('.')}
  function zincir(e){var s=[];for(var i=0;i<3&&e&&e!==document.body;i++,e=e.parentElement)s.push(imza(e));return s.join('<')}
  function yok(){if(!sec.length){N('Önce bir alana dokun');return true}}
  dg('⬆ Üst',function(){if(yok())return;yukari(sec[sec.length-1])},'Son seçimi bir üst kutuya büyüt');
  dg('⬇ Alt',function(){
    if(yok())return;var s=sec[sec.length-1],c=alt.get(s);
    if(!c||!s.contains(c))return N('Daha alt adım yok');
    kayit();isa(s,0);sec.pop();ekle(c);guncel();
  },'Son büyütmeyi geri daralt');
  dg('↶ Geri',function(){
    if(!gecmis.length)return N('Geri alınacak işlem yok');
    sec.forEach(function(e){isa(e,0)});sec=gecmis.pop();sec.forEach(function(e){isa(e,1)});guncel();
  },'Son işlemi geri al');
  dg('⧉ Benzerleri',function(){
    if(yok())return;kayit();var s=sec[sec.length-1],z=zincir(s),L=document.getElementsByTagName(s.tagName),n=0;
    for(var i=0;i<L.length&&n<1000;i++)if(L[i]!==s&&!C.contains(L[i])&&zincir(L[i])==z&&!sec.some(function(x){return x.contains(L[i])||L[i].contains(x)})){sec.push(L[i]);isa(L[i],1);n++}
    sec.splice(sec.indexOf(s),1);sec.push(s);
    yaz();N('+'+n+' benzer öğe');
  },'Son seçime benzeyen bütün öğeler');
  dg('\u{1F4CB} MD',function(){if(yok())return;var t=MD(BIR(),1);bitir();K(t,'Seçili alan (MD)')});
  dg('\u{1F4CB} Metin',function(){if(yok())return;var t=TX(BIR());bitir();K(t,'Seçili alan (metin)')});
  dg('⬇ MD',function(){if(yok())return;var t=MD(BIR());bitir();IN(t,'.md','text/markdown')});
  dg('⬇ Metin',function(){if(yok())return;var t=TX(BIR());bitir();IN(t,'.txt','text/plain')});
  dg('\u{1F5A8} PDF',function(){if(yok())return;var l=sira(sec);bitir();PDF(l)});
  dg('\u{1F5BC} PNG',function(){if(yok())return;var l=sira(sec);bitir();PNG(l,'Seçili alan')});
  dg('✖',function(){bitir()});
  function ic(e){return C.contains(e.target)||(typeof B!='undefined'&&B&&B.contains(e.target))}
  function ust(e){if(ic(e))return;if(uz&&sec.indexOf(uz)<0)uz.style.outline='';uz=e.target;if(sec.indexOf(uz)<0){uz.style.outline='2px dashed #ffd60a';uz.style.outlineOffset='-2px'}}
  function tik(e){
    if(ic(e))return;
    e.preventDefault();e.stopPropagation();
    var t=e.target,s=null;
    for(var i=sec.length-1;i>=0;i--)if(sec[i]===t||sec[i].contains(t)){s=sec[i];break}
    if(s)return yukari(s);
    kayit();ekle(t);guncel();
  }
  function dur(e){if(!ic(e)){e.preventDefault();e.stopPropagation()}}
  function bitir(){
    document.removeEventListener('click',tik,true);
    document.removeEventListener('mouseover',ust,true);
    ['mousedown','mouseup'].forEach(function(o){document.removeEventListener(o,dur,true)});
    sec.forEach(function(e){isa(e,0)});if(uz)uz.style.outline='';
    if(C.parentNode)C.parentNode.removeChild(C);
  }
  document.addEventListener('click',tik,true);
  document.addEventListener('mouseover',ust,true);
  ['mousedown','mouseup'].forEach(function(o){document.addEventListener(o,dur,true)});
  document.body.appendChild(C);
  yaz();
}

// ID: adresteki dosyayi indirir. Baska alandaysa GM_xmlhttpRequest ile
// blob cekilir (tarayici capraz alanda download'u yok sayar).
function ID(u){
  var ad=(u.split(/[?#]/)[0].split('/').pop()||'dosya');
  try{ad=decodeURIComponent(ad)}catch(e){}
  ad=ad.replace(/[\\\/:*?"<>|]/g,'_').substr(0,80)||'dosya';
  function ver(h,a){
    var x=document.createElement('a');
    x.href=h;x.download=a;
    document.body.appendChild(x);x.click();x.parentNode.removeChild(x);
  }
  if(/^(blob|data):/.test(u)){ver(u,ad.indexOf('.')<0?ad+'.bin':ad);N('indiriliyor');return}
  if(typeof GM_xmlhttpRequest!='function'){window.open(u,'_blank');return}
  N('indiriliyor\u2026');
  GM_xmlhttpRequest({method:'GET',url:u,responseType:'blob',anonymous:true,
    onload:function(r){
      if(r.status<200||r.status>=300||!r.response){N('indirilemedi ('+r.status+'), a\u00e7\u0131l\u0131yor');window.open(u,'_blank');return}
      var b=r.response;
      if(ad.indexOf('.')<0&&b.type)ad+='.'+b.type.split('/')[1].split(/[;+]/)[0];
      var h=URL.createObjectURL(b);
      ver(h,ad);
      setTimeout(function(){URL.revokeObjectURL(h)},60000);
      N('indirildi: '+Math.round(b.size/1024)+' KB');
    },
    onerror:function(){N('indirilemedi, a\u00e7\u0131l\u0131yor');window.open(u,'_blank')}
  });
}

// HLS: m3u8 akisini tek dosya olarak indirir; MPEG-TS ise mp4'e paketler. Ana listede en yuksek bant
// genisligi secilir; parcalar 4'erli cekilip sirayla birlestirilir.
// Sifre: yalniz AES-128 (WebCrypto). BYTERANGE: tek dosyaysa butun cekilir,
// degilse aralik istegi. DRM ve canli yayin: hayir.
function GX(u,tip,br,pr){
  var hd={Referer:location.href};if(br)hd.Range='bytes='+br[0]+'-'+br[1];
  return new Promise(function(ok,no){
    GM_xmlhttpRequest({method:'GET',url:u,responseType:tip||'text',anonymous:true,headers:hd,
      onprogress:pr?function(e){pr(e.loaded,e.total)}:null,
      onload:function(r){if(r.status>=200&&r.status<300)ok(tip?r.response:r.responseText);else no(new Error('HTTP '+r.status))},
      onerror:function(){no(new Error('a\u011f hatas\u0131'))},
      ontimeout:function(){no(new Error('zaman a\u015f\u0131m\u0131'))}
    });
  });
}

// NB: kalici ilerleme kutusu, iptal dugmeli
function NB(t){
  var d=document.createElement('div'),y=document.createElement('span'),x=document.createElement('span');
  d.style.cssText='position:fixed;left:50%;transform:translateX(-50%);bottom:'+(AYAR.alt+110)+'px;background:#000;color:'+AYAR.vurgu+';padding:8px 12px;border-radius:6px;font:13px sans-serif;z-index:2147483647;display:flex;gap:12px;align-items:center';
  x.textContent='\u2715';x.style.cssText='cursor:pointer;color:#fff;padding:0 4px';
  d.appendChild(y);d.appendChild(x);document.body.appendChild(d);
  var o={iptal:false,y:function(s){y.textContent=s},
    bit:function(s,sn){y.textContent=s;x.style.display='none';setTimeout(function(){if(d.parentNode)d.parentNode.removeChild(d)},(sn||4)*1000)}};
  x.onclick=function(e){e.stopPropagation();o.iptal=true;o.bit('HLS iptal edildi',2)};
  o.y(t);return o;
}

function tsMp4(P){
  return new Promise(function(ok,no){
    try{
      var t=new muxjs.Transmuxer(),O=[];
      t.on('data',function(s){if(!O.length)O.push(s.initSegment);O.push(s.data)});
      t.on('done',function(){if(O.length)ok(O);else no(new Error('bo\u015f'))});
      for(var i=0;i<P.length;i++)t.push(new Uint8Array(P[i]));
      t.flush();
    }catch(e){no(e)}
  });
}

function HLS(u){
  if(HLS.on){N('bir HLS indirmesi s\u00fcr\u00fcyor');return}
  if(typeof GM_xmlhttpRequest!='function'){N('GM_xmlhttpRequest yok');return}
  HLS.on=true;
  var o=NB('HLS: liste okunuyor\u2026'),uyari='';
  function tam(x,b){return new URL(x,b).href}
  function sat(t){return t.split(/\r?\n/).map(function(s){return s.trim()}).filter(Boolean)}
  function oz(s,a){var m=s.match(new RegExp(a+'=("([^"]*)"|[^,]*)'));return m?(m[2]!=null?m[2]:m[1]):''}

  function medya(t,b){
    if(t.indexOf('#EXT-X-ENDLIST')<0)throw new Error('canl\u0131 yay\u0131n, indirilemez');
    var L=sat(t),P=[],k=null,map=null,mbr=null,br=null,son={},sq=+(t.match(/#EXT-X-MEDIA-SEQUENCE:(\d+)/)||[0,0])[1];
    function ar(v,uu){var q=v.split('@'),n=+q[0],o=q[1]!=null?+q[1]:(son[uu]||0);son[uu]=o+n;return [o,o+n-1]}
    for(var i=0;i<L.length;i++){
      var s=L[i];
      if(s.indexOf('#EXT-X-KEY')==0){
        var me=oz(s,'METHOD');
        if(me=='NONE')k=null;
        else if(me=='AES-128')k={u:tam(oz(s,'URI'),b),iv:oz(s,'IV')};
        else throw new Error('korumal\u0131 ak\u0131\u015f ('+me+')');
      }else if(s.indexOf('#EXT-X-MAP')==0){map=tam(oz(s,'URI'),b);var mb=oz(s,'BYTERANGE');mbr=mb?ar(mb,map):null}
      else if(s.indexOf('#EXT-X-BYTERANGE:')==0)br=s.substr(17);
      else if(s[0]!='#'){var su=tam(s,b);P.push({u:su,k:k,sq:sq+P.length,br:br?ar(br,su):null});br=null}
    }
    if(!P.length)throw new Error('par\u00e7a yok');
    return {P:P,map:map,mbr:mbr};
  }

  var AN={};
  function anahtar(k){
    if(!AN[k.u])AN[k.u]=GX(k.u,'arraybuffer').then(function(b){return crypto.subtle.importKey('raw',b,'AES-CBC',false,['decrypt'])});
    return AN[k.u];
  }
  function iv(p){
    var a=new Uint8Array(16),j;
    if(p.k.iv){var h=p.k.iv.replace(/^0x/i,'');while(h.length<32)h='0'+h;for(j=0;j<16;j++)a[j]=parseInt(h.substr(j*2,2),16)}
    else{var s=p.sq;for(j=15;j>=12;j--){a[j]=s%256;s=Math.floor(s/256)}}
    return a;
  }
  function bir(p,den){
    return GX(p.u,'arraybuffer',p.br).then(function(b){
      if(!p.k)return b;
      return anahtar(p.k).then(function(k){return crypto.subtle.decrypt({name:'AES-CBC',iv:iv(p)},k,b)});
    }).catch(function(e){if(den||o.iptal)throw e;return bir(p,1)});
  }
  function parcalar(P){
    var out=new Array(P.length),i=0,bitti=0,boy=0,cal=0,dur=false;
    return new Promise(function(ok,no){
      function sonraki(){
        if(dur)return;
        if(o.iptal){dur=true;no(new Error('iptal'));return}
        if(bitti==P.length){ok(out);return}
        while(cal<4&&i<P.length)(function(n){
          cal++;i++;
          bir(P[n]).then(function(b){
            out[n]=b;boy+=b.byteLength;bitti++;cal--;
            o.y('HLS: '+bitti+'/'+P.length+' par\u00e7a \u00b7 '+(boy/1048576).toFixed(1)+' MB');
            sonraki();
          },function(e){dur=true;no(e)});
        })(i);
      }
      sonraki();
    });
  }

  GX(u).then(function(t){
    if(t.indexOf('#EXTM3U')<0)throw new Error('m3u8 de\u011fil');
    if(t.indexOf('#EXT-X-STREAM-INF')<0)return [t,u];
    var L=sat(t),en=null,eb=-1,ag='';
    for(var i=0;i<L.length;i++)if(L[i].indexOf('#EXT-X-STREAM-INF')==0){
      var bw=+oz(L[i],'BANDWIDTH')||0,j=i+1;
      while(j<L.length&&L[j][0]=='#')j++;
      if(L[j]&&bw>eb){eb=bw;en=L[j];ag=oz(L[i],'AUDIO')}
    }
    if(!en)throw new Error('varyant yok');
    if(ag)for(i=0;i<L.length;i++)if(L[i].indexOf('#EXT-X-MEDIA')==0&&oz(L[i],'TYPE')=='AUDIO'&&oz(L[i],'GROUP-ID')==ag&&oz(L[i],'URI')){uyari=' \u00b7 ses ayr\u0131 ak\u0131\u015fta, inmedi';break}
    var v=tam(en,u);
    return GX(v).then(function(x){return [x,v]});
  }).then(function(a){
    var m=medya(a[0],a[1]);
    // Tum parcalar ayni dosyanin araliklariysa dosya tek istekte cekilir
    var tek=m.P.every(function(p){return p.u==m.P[0].u&&!p.k&&p.br});
    if(tek){
      var bas=m.map&&m.map!=m.P[0].u?GX(m.map,'arraybuffer',m.mbr):Promise.resolve(null);
      return bas.then(function(ib){
        return GX(m.P[0].u,'arraybuffer',null,function(l,t){if(!o.iptal)o.y('HLS: '+(l/1048576).toFixed(1)+(t?' / '+(t/1048576).toFixed(1):'')+' MB')}).then(function(b){
          if(o.iptal)throw new Error('iptal');return [ib?[ib,b]:[b],!!m.map]});
      });
    }
    return (m.map?GX(m.map,'arraybuffer',m.mbr):Promise.resolve(null)).then(function(ib){
      return parcalar(m.P).then(function(out){if(ib)out.unshift(ib);return [out,!!m.map]});
    });
  }).then(function(r){
    // MPEG-TS parcalari yeniden kodlamadan mp4'e paketlenir (mux.js, Apache-2.0)
    if(r[1]||typeof muxjs=='undefined')return r;
    o.y('HLS: mp4 olarak paketleniyor\u2026');
    return tsMp4(r[0]).then(function(O){return [O,true]},function(){uyari+=' \u00b7 mp4 yap\u0131lamad\u0131, .ts kaydedildi';return r});
  }).then(function(r){
    var b=new Blob(r[0],{type:r[1]?'video/mp4':'video/mp2t'}),h=URL.createObjectURL(b),x=document.createElement('a');
    x.href=h;x.download=(document.title||'video').replace(/[\\\/:*?"<>|]/g,'_').substr(0,60)+(r[1]?'.mp4':'.ts');
    document.body.appendChild(x);x.click();x.parentNode.removeChild(x);
    setTimeout(function(){URL.revokeObjectURL(h)},60000);
    o.bit('HLS indirildi: '+(b.size/1048576).toFixed(1)+' MB'+uyari,6);
  }).catch(function(e){if(!o.iptal)o.bit('HLS: '+e.message,6)}).then(function(){HLS.on=false});
}

// LS: sayfadaki medya kaynaklarini listeler (acik ise kapatir)
// Mobil (dokunmatik veya dar ekran): panel alttan acilir, tutamacla
// kucuk / %40 / tam ekran; onizleme ustte yuzen pencerede.
// Mantik: gyng/list-sources, MIT, Copyright (c) 2017 Ng Guoyou
// Arayuz Shadow DOM icinde: sayfanin CSS'i listeye karismaz.
function LS(){
  var H=document.getElementById('__ls');
  if(H){if(!(H.__ac&&H.__ac())){if(H.__kapat)H.__kapat();else H.parentNode.removeChild(H)}return}
  H=document.createElement('div');H.id='__ls';
  H.style.cssText='position:fixed;top:0;left:0;width:0;height:0;z-index:2147483647';
  var D=H.attachShadow?H.attachShadow({mode:'open'}):H;
  var st=document.createElement('style');
  st.textContent='*{box-sizing:border-box;margin:0;font-family:system-ui,-apple-system,"Segoe UI",Roboto,sans-serif}'+
    '.p{position:fixed;top:0;right:0;width:100%;max-width:460px;height:100%;display:flex;flex-direction:column;background:#16181d;color:#e6e6e6;font-size:13px;box-shadow:-4px 0 24px rgba(0,0,0,.5);border-left:1px solid #2a2d35}'+
    '.bs{flex:none;padding:12px 14px 10px;background:#1c1f26;border-bottom:1px solid #2a2d35}'+
    '.ust{display:flex;align-items:center;justify-content:space-between;gap:10px}'+
    '.bl{font-size:16px;font-weight:600}.bl small{font-size:12px;font-weight:400;color:#9aa0aa;margin-left:6px}'+
    '.kp{flex:none;width:36px;height:36px;border-radius:50%;border:0;background:#2a2d35;color:#fff;font-size:16px;cursor:pointer}.kp:hover{background:#e5484d}'+
    '.sek{display:flex;gap:6px;margin-top:10px;overflow-x:auto}'+
    '.sk{flex:none;padding:5px 11px;border-radius:14px;background:#2a2d35;color:#bbb;font-size:12px;cursor:pointer;border:0}.sk.a{background:#3b82f6;color:#fff}'+
    '.on{flex:none;display:none;position:relative;background:#000;border-bottom:1px solid #2a2d35}'+
    '.on video,.on img,.on audio{display:block;max-width:100%;max-height:38vh;margin:0 auto}'+
    '.on .uy{padding:14px;color:#f99}'+
    '.onk{position:absolute;top:6px;right:6px;z-index:1;width:30px;height:30px;border-radius:50%;border:0;background:rgba(0,0,0,.7);color:#fff;cursor:pointer}'+
    '.gv{flex:1;overflow-y:auto;position:relative;padding:4px 10px 24px}'+
    '.bb{margin:14px 2px 6px;font-size:11px;font-weight:600;color:#9aa0aa;text-transform:uppercase;letter-spacing:.6px}'+
    '.kart{display:flex;gap:10px;padding:8px;margin:6px 0;background:#1f222a;border-radius:10px;border-left:3px solid #555}'+
    '.kart.yeni{animation:y 2.5s}@keyframes y{from{background:#34405a}to{background:#1f222a}}'+
    '.kc{width:56px;height:56px;flex:none;border-radius:6px;background:#000;object-fit:contain}'+
    '.ki{min-width:0;flex:1}'+
    '.ka{display:block;color:#8ab4ff;text-decoration:none;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}'+
    '.kb{color:#888;font-size:11px;margin-top:3px}'+
    '.dg{display:flex;gap:6px;margin-top:7px;flex-wrap:wrap}'+
    '.d{padding:5px 9px;border-radius:6px;background:#2a2d35;color:#ddd;font-size:12px;cursor:pointer;border:0}.d:hover{background:#3b82f6;color:#fff}'+
    '.bos{padding:16px;color:#888}'+
    '.tt,.ad{display:none}'+
    '.cs{position:fixed;display:none;pointer-events:none;border:4px solid #ff0039;border-radius:8px;box-shadow:0 0 0 2px rgba(255,255,255,.85),0 0 18px 4px rgba(255,0,57,.6);transition:opacity .4s;animation:cs 1s ease-in-out 3}'+
    '@keyframes cs{50%{border-color:#ffd60a}}'+
    '.p.m{top:auto;left:0;right:0;max-width:none;height:40%;border-left:0;border-top:1px solid #2a2d35;border-radius:14px 14px 0 0;box-shadow:0 -4px 24px rgba(0,0,0,.5);font-size:14px}'+
    '.p.m.an{transition:height .2s,top .2s}'+
    '.p.m .bs{padding:12px 14px 8px}'+
    '.p.m .tt{display:block;margin:-12px -14px 0;padding:8px 0 6px;touch-action:none}'+
    '.p.m .tt i{display:block;width:44px;height:5px;margin:0 auto;border-radius:3px;background:#555}'+
    '.p.m .ust{touch-action:none}'+
    '.p.m .kp{width:40px;height:40px}'+
    '.p.m .sk{padding:7px 12px;font-size:13px}'+
    '.p.m .gv{padding:2px 8px 24px}'+
    '.p.m .kart{padding:6px;margin:4px 0;gap:8px}'+
    '.p.m .kart.ac{background:#262a33}'+
    '.p.m .kc{width:48px;height:48px}'+
    '.p.m .ka{display:none}.p.m .ad{display:block;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;color:#cfd6e4}'+
    '.p.m .dg{display:none}.p.m .kart.ac .dg{display:flex}'+
    '.p.m .d{padding:9px 12px;font-size:13px}'+
    '.on.f{position:fixed;left:8px;right:8px;border:1px solid #2a2d35;border-radius:12px;overflow:hidden;box-shadow:0 4px 24px rgba(0,0,0,.6)}'+
    '.on.f video,.on.f img{max-height:var(--mh)}'+
    '.on.f audio{width:calc(100% - 64px);margin:8px}'+
    '.on.f .onk{width:44px;height:44px;font-size:18px;top:6px;right:6px}';
  D.appendChild(st);
  function el(t,c,y){var e=document.createElement(t);if(c)e.className=c;if(y)e.textContent=y;return e}

  var gor={},say=0,filtre='',renk={video:'#ff4d6d',audio:'#30e60b',tara:'#22d3ee',img:'#60a5fa'};
  var ADI={video:'Video',audio:'Ses',tara:'Taranan',img:'Resim'},SIRA=['video','audio','tara','img'];
  var P=el('div','p'),BS=el('div','bs'),UST=el('div','ust'),BL=el('div','bl','Kaynaklar'),SAY=el('small');
  BL.appendChild(SAY);
  var KP=el('button','kp','\u2715');KP.title='Kapat';
  // PC: panel kenar cubugu gibi sayfayi sola darlatir (html margin-right)
  var IT=null;
  function it(ac){
    if(ac){
      if(!IT){IT=document.createElement('style');IT.id='__ls_it';document.documentElement.appendChild(IT)}
      IT.textContent='html{margin-right:'+P.offsetWidth+'px!important}';
    }else if(IT){if(IT.parentNode)IT.parentNode.removeChild(IT);IT=null}
  }
  function kapat(){it(false);if(H.parentNode)H.parentNode.removeChild(H)}
  H.__kapat=kapat;
  KP.onclick=kapat;
  var TT=el('div','tt');TT.appendChild(el('i'));BS.appendChild(TT);
  UST.appendChild(BL);UST.appendChild(KP);BS.appendChild(UST);
  var SEK=el('div','sek');BS.appendChild(SEK);
  var ON=el('div','on'),G=el('div','gv'),Y=el('div','bos','Medya bulunamad\u0131 (liste a\u00e7\u0131kken taramaya devam ediyor)');
  P.appendChild(BS);P.appendChild(ON);P.appendChild(G);
  D.appendChild(P);

  // Mobil duzen: dokunmatik (masaustu sitesi modu dahil) veya dar ekran
  var mq1=matchMedia('(pointer:coarse)'),mq2=matchMedia('(max-width:600px)'),MOB=null,dur='y',acik=null;
  function vh(){return window.visualViewport?visualViewport.height:innerHeight}
  function yuk(d){d=d||dur;return d=='t'?vh():(d=='k'?BS.offsetHeight:Math.round(vh()*.4))}
  function konum(h){
    if(!MOB){P.style.height='';P.style.top='';ON.style.top='';return}
    var ot=window.visualViewport?visualViewport.offsetTop:0;
    if(h==null)h=yuk();
    P.style.height=h+'px';P.style.top=(ot+vh()-h)+'px';
    ON.style.top=(ot+8)+'px';ON.style.setProperty('--mh',Math.max(vh()-h-24,120)+'px');
  }
  function durum(d){dur=d;P.classList.add('an');konum();setTimeout(function(){P.classList.remove('an')},250)}
  function uygula(){
    var m=mq1.matches||mq2.matches;
    if(m===MOB)return;
    MOB=m;
    if(m){P.classList.add('m');ON.classList.add('f');D.appendChild(ON)}
    else{P.classList.remove('m');ON.classList.remove('f');P.insertBefore(ON,G);if(acik){acik.classList.remove('ac');acik=null}}
    konum();
    it(!m);
  }
  // Tutamac: surukleme en yakin duraga oturur; dokunma k>y>t>y dongusu
  var cy=0,ch=0,cb=false,cs=false;
  function bas(x){if(!MOB||x.target===KP)return;cb=true;cs=false;cy=x.clientY;ch=P.offsetHeight;try{x.currentTarget.setPointerCapture(x.pointerId)}catch(e){}}
  function cek(x){
    if(!cb)return;var dy=cy-x.clientY;
    if(Math.abs(dy)>6)cs=true;
    if(cs)konum(Math.max(yuk('k'),Math.min(yuk('t'),ch+dy)));
  }
  function birak(){
    if(!cb)return;cb=false;
    if(!cs){durum(dur=='k'?'y':(dur=='y'?'t':'y'));return}
    var h=P.offsetHeight,en='y',fm=1e9;
    ['k','y','t'].forEach(function(d){var f=Math.abs(yuk(d)-h);if(f<fm){fm=f;en=d}});
    durum(en);
  }
  [TT,UST].forEach(function(z){
    z.addEventListener('pointerdown',bas);z.addEventListener('pointermove',cek);
    z.addEventListener('pointerup',birak);z.addEventListener('pointercancel',birak);
  });
  function kz(){if(!cb)konum()}
  function mqd(q,f){if(q.addEventListener)q[f?'addEventListener':'removeEventListener']('change',uygula);else q[f?'addListener':'removeListener'](uygula)}
  // Menuden tekrar cagrilinca: kucultulmusse kapatmak yerine acar
  H.__ac=function(){if(MOB&&dur=='k'){durum('y');return true}return false};

  var sec={},skD={};
  function sekme(k,ad){
    var b=el('button','sk',ad);b.onclick=function(){filtre=k;cizF()};
    SEK.appendChild(b);skD[k]=b;
  }
  function cizF(){
    for(var k in skD)skD[k].className='sk'+(k==filtre?' a':'');
    for(var i=0;i<SIRA.length;i++){var s=sec[SIRA[i]];var g=s.n&&(!filtre||filtre==SIRA[i]);s.h.style.display=g?'block':'none';s.b.style.display=g?'block':'none'}
    G.scrollTop=0;
  }
  function sayac(){
    SAY.textContent=say+' \u00f6\u011fe';skD[''].textContent='T\u00fcm\u00fc '+say;
    for(var i=0;i<SIRA.length;i++){var s=sec[SIRA[i]];skD[SIRA[i]].textContent=ADI[SIRA[i]]+' '+s.n;skD[SIRA[i]].style.display=s.n?'':'none'}
  }

  var onU='';
  function izle(u,tip){
    ON.textContent='';
    if(onU==u){ON.style.display='none';onU='';return}
    onU=u;ON.style.display='block';
    if(MOB&&dur=='t')durum('y');
    var k=el('button','onk','\u2715');k.onclick=function(){ON.textContent='';ON.style.display='none';onU=''};
    ON.appendChild(k);
    if(/^(blob|mediastream):/.test(u)||/\.(m3u8|mpd)(\?|#|$)/i.test(u)){ON.appendChild(el('div','uy','Ak\u0131\u015f kayna\u011f\u0131, burada oynat\u0131lamaz'));return}
    var v=el(tip=='img'?'img':(tip=='audio'?'audio':'video'));
    v.onerror=function(){ON.appendChild(el('div','uy','Oynat\u0131lamad\u0131 (kaynak reddetti veya bi\u00e7im desteklenmiyor)'))};
    if(tip!='img'){v.controls=true;v.setAttribute('playsinline','')}
    v.src=u;ON.appendChild(v);
    if(tip!='img'&&v.play){var pr=v.play();if(pr&&pr.catch)pr.catch(function(){})}
  }
  // Cerceve: ogenin kendi stiline dokunmaz; ust ogenin overflow kirpmasi
  // ve sitenin CSS'i etkilemez. 4 sn ogeyi izler, sonra soner.
  var CS=el('div','cs'),csZ=0,csO=null;D.insertBefore(CS,P);
  function cerceve(e){
    csO=e;csZ=Date.now()+4000;CS.style.opacity='1';
    (function iz(){
      if(csO!==e)return;
      var r=e.getBoundingClientRect();
      CS.style.top=(r.top-6)+'px';CS.style.left=(r.left-6)+'px';CS.style.width=(r.width+12)+'px';CS.style.height=(r.height+12)+'px';
      CS.style.display='block';
      if(Date.now()<csZ)requestAnimationFrame(iz);
      else{CS.style.opacity='0';setTimeout(function(){if(csO===e){CS.style.display='none';csO=null}},400)}
    })();
  }

  // Panel kapanmaz. Mobil: oge panelin ustundeki alanin ortasina gelir.
  // PC: sayfa panelin solunda kaldigi icin ek islem gerekmez.
  function goster(e){
    if(MOB){if(dur=='t')durum('y');ON.textContent='';ON.style.display='none';onU=''}
    e.scrollIntoView({block:'center'});
    var r=e.getBoundingClientRect(),alan=MOB?vh()-yuk():vh();
    window.scrollBy(0,Math.round(r.top+r.height/2-alan/2));
    cerceve(e);
  }

  // Akis turleri: liste (m3u8/mpd), parca dosyasi (ts/m4s/aac), sanal (blob)
  function lisMi(u){return /\.(m3u8|mpd)(\?|#|$)/i.test(u)}
  function parMi(u){return /\.(ts|m4s|aac)(\?|#|$)/i.test(u)}
  function akisMi(u){return lisMi(u)||parMi(u)||/^(blob|mediastream):/.test(u)}
  function etiket(u,tip){
    if(/\.m3u8(\?|#|$)/i.test(u))return 'Ak\u0131\u015f listesi (HLS)';
    if(/\.mpd(\?|#|$)/i.test(u))return 'Ak\u0131\u015f listesi (DASH)';
    if(parMi(u))return 'Ak\u0131\u015f dosyas\u0131';
    if(/^(blob|mediastream):/.test(u))return ADI[tip]+' \u00b7 sanal ak\u0131\u015f (blob)';
    return ADI[tip];
  }
  // Blob video: listedeki en iyi m3u8 (once ana liste, sonra en yuksek NNNp)
  function enIyi(){
    var en=null,ep=-1;
    for(var x in gor){
      if(!/\.m3u8(\?|#|$)/i.test(x))continue;
      var m=x.split(/[?#]/)[0].match(/(\d{3,4})p[-_.]/),v=m?+m[1]:1e9;
      if(v>ep){ep=v;en=x}
    }
    return en;
  }
  function blobIndir(){
    var m=enIyi();
    if(!m){N('ak\u0131\u015f listesi bulunamad\u0131; videoyu oynat\u0131p tekrar dene');return}
    HLS(m);
  }

  // Ayni adres once Taranan'da cikip sonra video ogesinde bulunursa Video'ya tasinir
  function satir(u,tip,e){
    if(!u)return null;
    var g=gor[u];
    if(g){
      if(!(g.t=='tara'&&(tip=='video'||tip=='audio')))return null;
      if(g.r.parentNode)g.r.parentNode.removeChild(g.r);
      sec.tara.n--;say--;sec.tara.h.textContent=ADI.tara+' ('+sec.tara.n+')';cizF2('tara');
    }
    say++;
    var r=el('div','kart');r.style.borderLeftColor=renk[tip];
    var t=null;
    if(say<150&&!akisMi(u)){
      t=el(tip=='img'?'img':(tip=='audio'?'audio':'video'),'kc');
      t.setAttribute('preload','metadata');t.muted=true;t.src=u;
      r.appendChild(t);
    }
    var ki=el('div','ki'),a=el('a','ka',u.indexOf('data:')==0?u.substr(0,60)+'\u2026':u);
    a.href=u;a.target='_blank';a.title=u;
    var dn=u.indexOf('data:')==0?'data: '+ADI[tip]:(u.split(/[?#]/)[0].split('/').pop()||u);
    try{dn=decodeURIComponent(dn)}catch(x){}
    var ad=el('div','ad',dn);
    var kb=el('div','kb',etiket(u,tip)),dg=el('div','dg'),pg={n:1};
    function d(y,f,ip){var b=el('button','d',y);b.title=ip;b.onclick=function(x){x.stopPropagation();f()};dg.appendChild(b)}
    if(!akisMi(u))d('\u25B6 \u0130zle',function(){izle(u,tip)},'Listenin \u00fcst\u00fcnde \u00f6nizle');
    d('\u2B07 \u0130ndir',function(){
      if(/\.m3u8(\?|#|$)/i.test(u))HLS(u);
      else if(/\.mpd(\?|#|$)/i.test(u))N('DASH ak\u0131\u015f\u0131 desteklenmiyor');
      else if(/^(blob|mediastream):/.test(u))blobIndir();
      else if(parMi(u)&&pg.n>1)N('Bu tek par\u00e7a; ak\u0131\u015f listesi sat\u0131r\u0131ndan indir');
      else ID(u);
    },'Dosyay\u0131 indir');
    if(e&&e!==document.body)d('\u{1F441} G\u00f6ster',function(){goster(e)},'Sayfada nerede oldu\u011funu g\u00f6ster');
    d('\u{1F4CB} Kopyala',function(){K(u,'Adres')},'Adresi kopyala');
    if(t){
      if(tip=='img')t.onload=function(){kb.textContent=ADI[tip]+' \u00b7 '+t.naturalWidth+'\u00d7'+t.naturalHeight};
      else t.onloadedmetadata=function(){
        var x=ADI[tip];
        if(t.duration&&isFinite(t.duration))x+=' \u00b7 '+Math.round(t.duration)+' sn';
        if(t.videoHeight)x+=' \u00b7 '+t.videoWidth+'\u00d7'+t.videoHeight;
        kb.textContent=x;
      };
    }
    ki.appendChild(a);ki.appendChild(ad);ki.appendChild(kb);ki.appendChild(dg);r.appendChild(ki);
    r.onclick=function(){
      if(!MOB)return;
      if(acik&&acik!==r)acik.classList.remove('ac');
      r.classList.toggle('ac');acik=r.classList.contains('ac')?r:null;
    };
    gor[u]={t:tip,r:r,kb:kb,pg:pg};
    return r;
  }

  // yeni: tarama sirasinda bulunan video/taranan ogesi; en uste konur, liste oraya kayar
  function ekle(u,tip,e,yeni){
    var s=sec[tip],r=satir(u,tip,e);
    if(!r)return;
    if(yeni&&(tip=='video'||tip=='tara')){
      s.b.insertBefore(r,s.b.firstChild);r.className+=' yeni';
    }else s.b.appendChild(r);
    s.n++;s.h.textContent=ADI[tip]+' ('+s.n+')';
    if(Y.parentNode)Y.parentNode.removeChild(Y);
    sayac();cizF2(tip);
    if(yeni&&(tip=='video'||tip=='tara')&&(!filtre||filtre==tip))G.scrollTop=Math.max(0,s.h.offsetTop-6);
  }
  // Taranan girisi: resim ise Resim'e; ayni klasordeki akis parcalari tek satir
  var PK={};
  function taraEkle(u,yeni){
    if(/\.(jpe?g|png|gif|webp|avif|svg)(\?|#|$)/i.test(u)){ekle(u,'img',null);return}
    if(parMi(u)){
      var k=u.split(/[?#]/)[0].replace(/[^\/]*$/,''),g=PK[k];
      if(g){
        if(!g.s[u]){g.s[u]=1;g.o.pg.n++;g.o.kb.textContent='Ak\u0131\u015f par\u00e7as\u0131 \u00b7 klas\u00f6rde '+g.o.pg.n}
        return;
      }
      ekle(u,'tara',null,yeni);
      if(gor[u])PK[k]={s:{},o:gor[u]},PK[k].s[u]=1;
      return;
    }
    ekle(u,'tara',null,yeni);
  }
  function cizF2(tip){var s=sec[tip],g=s.n&&(!filtre||filtre==tip);s.h.style.display=g?'block':'none';s.b.style.display=g?'block':'none'}

  sekme('','T\u00fcm\u00fc');
  for(var q=0;q<SIRA.length;q++){
    var h=el('div','bb'),b=el('div');h.style.display='none';
    G.appendChild(h);G.appendChild(b);
    sec[SIRA[q]]={h:h,b:b,n:0};
    sekme(SIRA[q],ADI[SIRA[q]]);
  }

  function medyaMi(e){return /\.(mp4|webm|m4a|m4v|mp3|ogg|oga|wav|flac|mov|m3u8|mpd|ts|m4s)(\?|#|$)/i.test(e.name)||e.initiatorType=='video'||e.initiatorType=='audio'}
  function medya(sc){
    var l=[],E=DQ(sc);
    for(var i=0;i<E.length;i++){
      var e=E[i],u=e.currentSrc||e.src;
      if(u)l.push([u,e]);
      var s=e.querySelectorAll('source');
      for(var j=0;j<s.length;j++)if(s[j].src)l.push([s[j].src,e]);
    }
    return l;
  }
  // Tembel resim: gercek adres data-* ozniteliginde bekler, src yer tutucudur
  function rAd(i){
    var u=i.currentSrc||i.src||'',ss=i.getAttribute('data-srcset'),m=0,t;
    if(ss)ss.split(',').forEach(function(p){
      var q=p.trim().split(/\s+/),w=parseFloat(q[1])||1;
      if(q[0]&&w>m){m=w;t=q[0]}
    });
    t=t||i.getAttribute('data-src')||i.getAttribute('data-lazy-src')||i.getAttribute('data-original')||i.getAttribute('data-lazy');
    if(t&&!/^data:/.test(t)){try{t=new URL(t,location.href).href}catch(x){t=''}if(t&&t!=u)return t}
    return u;
  }
  function yukle(l,tip){for(var i=0;i<l.length;i++)ekle(l[i][0],tip,l[i][1])}

  var res=[],T=DQ('*');
  for(var i=0;i<T.length;i++){
    var e=T[i];
    if(e.tagName=='IMG'){var ru=rAd(e);if(ru)res.push([ru,e])}
    var bg=getComputedStyle(e).backgroundImage;
    if(bg&&bg!='none'){
      var m,rx=/url\(["']?(.*?)["']?\)/g;
      while((m=rx.exec(bg)))res.push([m[1],e]);
    }
  }
  var tar=[],R=performance.getEntriesByType?performance.getEntriesByType('resource'):[];
  for(var k=0;k<R.length;k++)if(medyaMi(R[k]))tar.push([R[k].name,null]);
  for(k=0;k<MZ.length;k++)tar.push([MZ[k],null]);

  yukle(medya('video'),'video');
  yukle(medya('audio'),'audio');
  for(var z=0;z<tar.length;z++)taraEkle(tar[z][0]);
  yukle(res,'img');
  if(!say)G.appendChild(Y);
  sayac();cizF();
  document.body.appendChild(H);
  uygula();
  mqd(mq1,1);mqd(mq2,1);
  if(window.visualViewport){visualViewport.addEventListener('resize',kz);visualViewport.addEventListener('scroll',kz)}
  addEventListener('resize',kz);

  // Liste acikken surekli tarama: oynatilan video, yeni yuklenen dosya, yeni resim
  function tekrar(){
    var l=medya('video');for(var i=0;i<l.length;i++)ekle(l[i][0],'video',l[i][1],1);
    l=medya('audio');for(i=0;i<l.length;i++)ekle(l[i][0],'audio',l[i][1]);
    var I=DQ('img');
    for(i=0;i<I.length;i++)ekle(rAd(I[i]),'img',I[i]);
    cerSor(window);
  }
  // Cerceveler: tum ic ice iframe'lere sor; gelen medya iframe ogesine baglanir
  function cerSor(w){
    for(var i=0;i<w.frames.length;i++){
      try{w.frames[i].postMessage({mm:TOK,is:'sor'},'*')}catch(x){}
      try{cerSor(w.frames[i])}catch(x){}
    }
  }
  function cerOge(src){
    var F=DQ('iframe');
    for(var i=0;i<F.length;i++)if(F[i].contentWindow===src)return F[i];
    return null;
  }
  function mesaj(ev){
    var d=ev.data;
    if(!d||d.mm!==TOK||d.is!=='medya'||!d.l)return;
    var f=cerOge(ev.source);
    for(var i=0;i<d.l.length&&i<3000;i++){
      var u=d.l[i][0],t=d.l[i][1];
      if(typeof u!='string')continue;
      if(t=='tara')taraEkle(u,1);
      else if(t=='video'||t=='audio')ekle(u,t,f,1);
    }
  }
  window.addEventListener('message',mesaj);
  cerSor(window);
  function olay(e){var t=e.target;if(t&&(t.tagName=='VIDEO'||t.tagName=='AUDIO'))setTimeout(tekrar,300)}
  var gz=null;
  try{if(performance.setResourceTimingBufferSize)performance.setResourceTimingBufferSize(3000)}catch(e){}
  try{
    gz=new PerformanceObserver(function(L){
      var E=L.getEntries();
      for(var i=0;i<E.length;i++)if(medyaMi(E[i]))taraEkle(E[i].name,1);
    });
    gz.observe({entryTypes:['resource']});
  }catch(e){gz=null}
  document.addEventListener('loadstart',olay,true);
  document.addEventListener('play',olay,true);
  var zm=setInterval(function(){
    if(!document.getElementById('__ls')){
      clearInterval(zm);
      if(gz)gz.disconnect();
      document.removeEventListener('loadstart',olay,true);
      document.removeEventListener('play',olay,true);
      it(false);mqd(mq1,0);mqd(mq2,0);
      window.removeEventListener('message',mesaj);
      if(window.visualViewport){visualViewport.removeEventListener('resize',kz);visualViewport.removeEventListener('scroll',kz)}
      removeEventListener('resize',kz);
      return;
    }
    tekrar();
  },1500);
}

// ===== ARAYUZ =====
// iframe icinde menu cizilmez (eski @noframes'in isi)
if(UST){
var B=document.createElement('div');
B.textContent=AYAR.simge;
B.style.cssText='position:fixed;text-align:center;background:transparent;color:'+AYAR.yazi+';font-family:sans-serif;text-shadow:0 0 2px #000,0 0 4px #000;z-index:2147483647;opacity:.6;cursor:grab;touch-action:none;user-select:none;-webkit-user-select:none';

var M=document.createElement('div');
M.style.cssText='position:fixed;background:'+AYAR.zemin+';color:'+AYAR.yazi+';font-family:sans-serif;z-index:2147483647;border-radius:8px;display:none;min-width:13em;overflow-y:auto';
function BOYA(){var b=BY();B.style.width=B.style.height=B.style.lineHeight=b+'px';B.style.fontSize=Math.round(b*.8)+'px';M.style.fontSize=Math.round(14*F())+'px'}
BOYA();

document.body.appendChild(B);
document.body.appendChild(M);

// Dugme konumu: kenar (sag, sol, ust, alt) + kenar boyunca oran (0-1).
// Surukle birak; birakinca en yakin kenara yapisir. Konum butun sitelerde
// ortaktir (GM deposu), yeniden acilista ayni yerde baslar.
var KONUM=GM_getValue('mm_konum',null);
function KON(){
  BOYA();
  var W=innerWidth-BY(), H=innerHeight-BY(), m=AYAR.sag, x, y;
  var k=KONUM||{k:'sag',o:(H-AYAR.alt)/H};
  var o=Math.min(1,Math.max(0,k.o));
  if(k.k=='sag'||k.k=='sol'){x=k.k=='sag'?W-m:m;y=o*H}
  else{y=k.k=='alt'?H-m:m;x=o*W}
  B.style.left=Math.min(W-m,Math.max(m,x))+'px';
  B.style.top=Math.min(H-m,Math.max(m,y))+'px';
}
// Menu dugmenin bulundugu yarim ekrana gore yana ve uste/alta acilir
function YER(){
  var r=B.getBoundingClientRect(), W=innerWidth, H=innerHeight;
  M.style.left=M.style.right=M.style.top=M.style.bottom='';
  if(r.left+r.width/2>W/2)M.style.right=Math.max(4,W-r.right)+'px';else M.style.left=Math.max(4,r.left)+'px';
  if(r.top+r.height/2>H/2){M.style.bottom=(H-r.top+6)+'px';M.style.maxHeight=(r.top-12)+'px'}
  else{M.style.top=(r.bottom+6)+'px';M.style.maxHeight=(H-r.bottom-12)+'px'}
}
KON();
addEventListener('resize',function(){KON();if(M.style.display=='block')YER()});
if(window.visualViewport)visualViewport.addEventListener('resize',function(){KON()});

var SB=null, SURUKLENDI=false;
B.addEventListener('pointerdown',function(e){
  if(e.button)return;
  var r=B.getBoundingClientRect();
  SB={x:e.clientX,y:e.clientY,dx:e.clientX-r.left,dy:e.clientY-r.top,c:false};
  try{B.setPointerCapture(e.pointerId)}catch(x){}
});
B.addEventListener('pointermove',function(e){
  if(!SB)return;
  if(!SB.c&&Math.abs(e.clientX-SB.x)+Math.abs(e.clientY-SB.y)<8)return;
  SB.c=true;
  M.style.display='none';
  B.style.cursor='grabbing';
  B.style.left=Math.min(innerWidth-BY(),Math.max(0,e.clientX-SB.dx))+'px';
  B.style.top=Math.min(innerHeight-BY(),Math.max(0,e.clientY-SB.dy))+'px';
});
function BIRAK(){
  if(!SB)return;
  var c=SB.c; SB=null; B.style.cursor='grab';
  if(!c)return;
  SURUKLENDI=true;
  var x=parseFloat(B.style.left), y=parseFloat(B.style.top), W=innerWidth-BY(), H=innerHeight-BY();
  var u={sol:x,sag:W-x,ust:y,alt:H-y}, k='sag';
  for(var a in u)if(u[a]<u[k])k=a;
  KONUM={k:k,o:(k=='sag'||k=='sol')?y/Math.max(1,H):x/Math.max(1,W)};
  GM_setValue('mm_konum',KONUM);
  KON();
}
B.addEventListener('pointerup',BIRAK);
B.addEventListener('pointercancel',BIRAK);

// Tek satir: yazi ve tiklaninca ne olacagi
function S(y,f,ek){
  var d=document.createElement('div');
  d.textContent=y;
  d.style.cssText='padding:.8em 1em;border-bottom:1px solid #3a3a3a;'+(ek||'');
  d.onclick=function(e){e.stopPropagation();f()};
  M.appendChild(d);
}

// Maddeyi calistirir
function CAL(t){
  M.style.display='none';
  try{ISLER[t[2]]()}catch(x){N('hata: '+x.message)}
}

// k yoksa ana liste (kategoriler + dogrudan maddeler), varsa o kategorinin maddeleri
function CIZ(k){
  M.textContent='';
  if(!k){
    for(var i=0;i<KATEGORI.length;i++)(function(c){
      var ad=typeof c[1]=='function'?c[1]():c[1];
      if(typeof c[2]=='string')S(c[0]+'  '+ad,function(){CAL(c)});
      else S(c[0]+'  '+ad+'  \u203A',function(){CIZ(c)});
    })(KATEGORI[i]);
    return;
  }
  S('\u2039  '+k[1],function(){CIZ()},'color:'+AYAR.vurgu);
  for(var j=0;j<k[2].length;j++)(function(t){
    S(t[0]+'  '+(typeof t[1]=='function'?t[1]():t[1]),function(){CAL(t)});
  })(k[2][j]);
}

B.onclick=function(e){
  e.stopPropagation();
  if(SURUKLENDI){SURUKLENDI=false;return}
  if(M.style.display=='block'){M.style.display='none';return}
  CIZ();
  M.style.display='block';
  YER();
};
document.onclick=function(){M.style.display='none'};
}
