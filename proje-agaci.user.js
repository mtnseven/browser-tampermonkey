// ==UserScript==
// @name         Proje Ağacı
// @namespace    metin-proje-agaci
// @version      0.9.1
// @description  claude.ai/code sohbet listesini proje emojisine göre klasörlere ayırır; arşivli sohbetler, arama, filtreler, açık sohbete yeşil nokta, Orijinal / Ağaç görünüm anahtarı, klasör satırında + (yeni sohbet, ortam kendiliğinden seçilir), derli toplu ortam seçici; proje listesi VPS'teki eşitleme kapısından kendiliğinden gelir
// @match        https://claude.ai/code*
// @include      https://esitle.*/*
// @run-at       document-idle
// @noframes
// @updateURL    https://raw.githubusercontent.com/mtnseven/browser-tampermonkey/main/proje-agaci.user.js
// @downloadURL  https://raw.githubusercontent.com/mtnseven/browser-tampermonkey/main/proje-agaci.user.js
// @grant        GM_getValue
// @grant        GM_setValue
// @grant        unsafeWindow
// @grant        GM_xmlhttpRequest
// @connect      *
// ==/UserScript==

(function () {
  'use strict';

  const SURUM = '0.9.1';

  /* ================================================================
     P1 · EMOJİ TABLOSU
     Kaynak: proje haritasının emoji tablosu (private). 0.9.0'dan
     beri liste VPS'teki eşitleme kapısının /v1/projeler ucundan
     gelir (ls ~/projeler + Harita_projeler.md D ve F) ve cihazda
     saklanır. Aşağıdaki tablo yalnız kapıya hiç ulaşılmamış
     cihazın ilk listesidir; yeni projede güncellenmesi gerekmez.
     ================================================================ */
  let PROJELER = [
    ['🏭', 'Fabrika'],
    ['🐧', 'VPS-Ana-Yönetim'],
    ['🐒', 'Tampermonkey'],
    ['🏃', 'Spor-Sağlık'],
    ['🔌', 'Elektronik'],
    ['🛒', 'Alışveriş'],
    ['🤖', 'Bağımsız-AI-Asistanı'],
    ['🚗', 'Araç-Bakım-Tamir'],
    ['💬', 'WhatsApp'],
    ['🔧', 'Konsol'],
    ['📚', 'Claude-Arşiv'],
    ['🧠', 'Memory-Bank-Tezgâhı'],
    ['📱', 'MacroDroid-Atölyesi'],
    ['🏠', 'Tapu-Resmi-İşler'],
    ['💎', 'Obsidian-Not-Fabrikası'],
    ['📝', 'Resmi-Yazı-İşleri'],
    ['💰', 'İlk-Kazanç'],
    ['💠', 'Merkez'],
    ['🚙', 'Araba-Alımı'],
    ['📺', 'IPTV'],
    ['📦', 'Android-Kutu']
  ];
  // Sohbet adı "<istasyon> °<proje emojisi> YYAAGG |Etiket" (Tercihler_ortak G, 03.12.2026).
  // İstasyon: 📲 VPS, 💻 Laptop, 🌐 Web (FE0F'li ya da FE0F'siz), 🧩 Eklenti.
  const ISTASYONLAR = ['📲', '💻', '🌐', '🧩'];
  const PROJESIZ = '📂 Projesiz';

  /* ----------------------------------------------------------------
     P1b · LİSTE KAPIDAN (0.9.0)
     Metin 05.12.2026: "kitap isminde bir proje açtım diyelim ...
     Her seferinde ben sana mı düzelttireceğim?" Kapı sayfası
     (esitle_sunucu.py "/") cihazda bir kez açılınca adres saklanır;
     claude.ai/code her açılışta listeyi oradan çeker. Kapıya
     ulaşılamazsa son gelen liste, o da yoksa yerleşik tablo geçerli.
     ---------------------------------------------------------------- */
  const LISTE_ANAHTAR = 'projeler:liste';
  const ADRES_ANAHTAR = 'projeler:adres';
  let TUM = null; // [{emoji, ad, klasor, vps}] kapıdan; null ise yerleşik tablo
  function listeGecerli(j) {
    return j && Array.isArray(j.projeler) && j.projeler.length > 0 &&
      j.projeler.every((p) => p && typeof p.ad === 'string' && p.ad && typeof p.emoji === 'string');
  }
  function listeUygula(j) {
    if (!listeGecerli(j)) return false;
    TUM = j.projeler.map((p) => ({ emoji: p.emoji, ad: p.ad, klasor: String(p.klasor || ''), vps: !!p.vps }));
    PROJELER = TUM.filter((p) => p.emoji).map((p) => [p.emoji, p.ad]);
    VPS_KLASORLER = TUM.filter((p) => p.vps).map((p) => p.ad);
    return true;
  }
  function listeCek(sonra) {
    const adres = GM_getValue(ADRES_ANAHTAR, '');
    if (!adres || typeof GM_xmlhttpRequest !== 'function') return;
    GM_xmlhttpRequest({
      method: 'GET', url: adres, timeout: 8000,
      onload: (r) => {
        if (r.status !== 200) return;
        let j = null;
        try { j = JSON.parse(r.responseText); } catch (e) { return; } // giriş sayfası (oturum düşmüş) sessiz geçilir
        if (!listeGecerli(j)) return;
        const eski = JSON.stringify((GM_getValue(LISTE_ANAHTAR, null) || {}).projeler || null);
        GM_setValue(LISTE_ANAHTAR, { zaman: j.zaman || '', projeler: j.projeler });
        if (JSON.stringify(j.projeler) !== eski && listeUygula(j) && sonra) sonra();
      }
    });
  }
  // Kapı sayfası: <meta name="proje-agaci-projeler" content="/v1/projeler">; yalnız https ve aynı köken
  function kapiSayfasi() {
    const m = document.querySelector('meta[name="proje-agaci-projeler"]');
    if (!m || !(location.protocol === 'https:' || location.hostname === '127.0.0.1')) return;
    let adres = '';
    try { adres = new URL(m.content, location.href).href; if (new URL(adres).origin !== location.origin) return; } catch (e) { return; }
    const durum = document.getElementById('proje-agaci-durum');
    GM_setValue(ADRES_ANAHTAR, adres);
    fetch(adres, { credentials: 'same-origin', cache: 'no-store' }).then((r) => r.json()).then((j) => {
      if (!listeGecerli(j)) throw new Error('liste');
      GM_setValue(LISTE_ANAHTAR, { zaman: j.zaman || '', projeler: j.projeler });
      if (durum) durum.textContent = 'Proje Ağacı bağlandı: ' + j.projeler.length + ' proje. claude.ai/code her açılışta listeyi buradan alır.';
    }).catch(() => {
      if (durum) durum.textContent = 'Proje Ağacı adresi kaydetti, liste okunamadı (sunucu güncel değil olabilir: esitle_kur.sh).';
    });
  }
  // claude.ai/code dışındaki tek eşleşme kapı sayfasıdır (@include esitle.*)
  if (!location.pathname.startsWith('/code')) {
    const hazir = () => kapiSayfasi();
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', hazir, { once: true }); else hazir();
    return;
  }

  /* ================================================================
     SAYFA SEÇİCİLERİ
     03.11.2026'da claude.ai/code gerçek sayfasında okundu
     (04_BETIK_proje-agaci.md D).
     ================================================================ */
  const S = {
    kenar: '[data-testid="sidebar"]',
    kaydirma: '.dframe-nav-scroll',
    liste: '.df-session-list',
    cipa: '.df-recents-anchor',
    satir: '.hit-row',
    baglanti: 'a[href*="/code/session"]',
    etiket: '.dframe-fade-label'
  };

  /* ================================================================
     P14 · ARŞİV VERİSİ
     Arşivli sohbetler sol listede yoktur. claude.ai kendi oturum
     listesini aynı kökendeki bu uçtan çeker; betik de kullanıcının
     oturumuyla aynı isteği atar (04.11.2026 gerçek sayfada sınandı).
     Uç anthropic-version başlığı ister; limit en çok 200'dür.
     Oturum kimliği cse_X, sol listedeki yol /code/session_X'tir.
     claude.ai'nın kendi arşiv görünümü: /code/sessions, "Arşivlenmiş"
     sekmesi (okunamazsa bağlantı oraya gider).
     ================================================================ */
  const ARSIV = {
    uc: '/v1/code/sessions?statuses=archived&limit=200',
    surum: '2023-06-01',
    gorunum: '/code/sessions'
  };
  const W = typeof unsafeWindow !== 'undefined' ? unsafeWindow : window;

  /* ----------------------------------------------------------------
     ÇIPAYI BUL
     Sayfada birden çok .df-recents-anchor bulunur: biri
     sidebar-recents içinde boştur, sohbet satırlarını taşıyan olan
     .df-session-list içindedir. Çıpa, içinde sohbet bağlantısı olan
     düğümdür (03.11.2026 denemesi).
     ---------------------------------------------------------------- */
  function cipaBul() {
    const adaylar = [...document.querySelectorAll(S.cipa)];
    return adaylar.find((c) => c.querySelector(S.baglanti)) || null;
  }

  const ACIK_ANAHTAR = 'proje-agaci-acik-klasorler';

  /* ----------------------------------------------------------------
     P5 · AÇIK KLASÖR HAFIZASI
     ---------------------------------------------------------------- */
  function acikOku() {
    try {
      const ham = GM_getValue(ACIK_ANAHTAR, '[]');
      const dizi = JSON.parse(ham);
      return Array.isArray(dizi) ? new Set(dizi) : new Set();
    } catch (e) {
      return new Set();
    }
  }

  function acikYaz(kume) {
    try {
      GM_setValue(ACIK_ANAHTAR, JSON.stringify([...kume]));
    } catch (e) {
      /* kalıcı ayar yazılamadıysa oturum içinde çalışmaya devam eder */
    }
  }

  let acikKlasorler = acikOku();
  let sonYol = '';

  /* ----------------------------------------------------------------
     P12 · FİLTRE HAFIZASI
     tumu: arşivsiz bütün sohbetler · bugun, hafta: başlık tarihine
     göre · arsiv: yalnız arşivliler
     ---------------------------------------------------------------- */
  const FILTRE_ANAHTAR = 'proje-agaci-filtre';
  const FILTRELER = ['tumu', 'bugun', 'hafta', 'arsiv'];
  let filtre = (() => {
    try {
      const f = GM_getValue(FILTRE_ANAHTAR, 'tumu');
      return FILTRELER.includes(f) ? f : 'tumu';
    } catch (e) {
      return 'tumu';
    }
  })();

  function filtreYaz(f) {
    filtre = f;
    try {
      GM_setValue(FILTRE_ANAHTAR, f);
    } catch (e) {
      /* oturum içinde sürer */
    }
  }

  /* ----------------------------------------------------------------
     P16 · GÖRÜNÜM ANAHTARI (0.3.0)
     Kenar çubuğunun üstünde, "Code" yazısının yanında iki konumlu
     anahtar: Orijinal (claude.ai'nin kendi listesi, Proje Ağacı gizli)
     ve Ağaç. Geçiş yenilemesizdir; son konum hatırlanır (Metin
     04.12.2026: "Betiği Tampermonkey'den açıp kapatmama gerek kalmasın").
     ---------------------------------------------------------------- */
  const GORUNUM_ANAHTAR = 'proje-agaci-gorunum';
  let gorunum = (() => {
    try {
      return GM_getValue(GORUNUM_ANAHTAR, 'agac') === 'orijinal' ? 'orijinal' : 'agac';
    } catch (e) {
      return 'agac';
    }
  })();

  let arama = '';
  let odak = -1;
  const arsiv = { durum: 'bekliyor', liste: [] };

  /* ----------------------------------------------------------------
     BAŞLIK OKUMA
     Sohbet adı .dframe-fade-label içindedir; içindeki .sr-only
     düğümleri ekran okuyucu metnidir ve ada girmez.
     ---------------------------------------------------------------- */
  function sohbetAdi(baglanti) {
    const etiket = baglanti.querySelector(S.etiket);
    const kaynak = etiket || baglanti;
    const kopya = kaynak.cloneNode(true);
    kopya.querySelectorAll('.sr-only').forEach((x) => x.remove());
    return kopya.textContent.trim();
  }

  /* ----------------------------------------------------------------
     P1 · EMOJİ AYIKLAMA
     Baştaki istasyon emojisi ve "°" ayracı atlanır; kalan adın ilk
     emojisi tabloda aranır (0.3.0). Dönüş adın sonudur (ad.endsWith).
     ---------------------------------------------------------------- */
  function govde(ad) {
    let s = ad.trimStart();
    for (const e of ISTASYONLAR) {
      if (s.startsWith(e)) { s = s.slice(e.length).replace(/^\uFE0F/, '').trimStart(); break; }
    }
    if (s.startsWith('°')) s = s.slice(1).trimStart();
    return s;
  }

  function projeBul(ad) {
    const g = govde(ad);
    for (const [emoji, proje] of PROJELER) {
      if (g.startsWith(emoji)) return { emoji, proje, klasor: emoji + ' ' + proje };
    }
    return { emoji: '', proje: '', klasor: PROJESIZ };
  }

  /* ----------------------------------------------------------------
     P2 · TARİH OKUMA
     Başlıktaki YYAAGG sayısı sıralama anahtarıdır. Son etkinlik
     sırayı değiştirmez (P2). Tarihsiz sohbet klasörün altında kalır.
     Tarih yalnız başlığın başında (emojiden sonra) aranır ve ay/gün
     sınanır: "Sohbet adı 123456" gibi başlıklardaki sayı tarih
     sayılmaz (04.11.2026 denemesi).
     ---------------------------------------------------------------- */
  function tarihOku(ad) {
    const eslesme = govde(ad).match(/^(?:\S+\s+)?(\d{2})(\d{2})(\d{2})(?=\s|\||$)/);
    if (!eslesme) return '';
    const ay = Number(eslesme[2]);
    const gun = Number(eslesme[3]);
    if (ay < 1 || ay > 12 || gun < 1 || gun > 31) return '';
    return eslesme[1] + eslesme[2] + eslesme[3];
  }

  /* ----------------------------------------------------------------
     P11 · ETİKET OKUMA
     Başlıktaki "|" işaretinden sonraki parçalar etikettir.
     ---------------------------------------------------------------- */
  function etiketOku(ad) {
    return ad.split('|').slice(1).map((x) => x.trim()).filter(Boolean);
  }

  function kucuk(metin) {
    return String(metin || '').toLocaleLowerCase('tr');
  }

  function kayitYap(ad, yol, arsivli) {
    const bilgi = projeBul(ad);
    return {
      ad,
      yol,
      klasor: bilgi.klasor,
      emoji: bilgi.emoji,
      tarih: tarihOku(ad),
      etiketler: etiketOku(ad).map(kucuk),
      aranan: kucuk(ad),
      arsivli
    };
  }

  /* ----------------------------------------------------------------
     SOHBETLERİ TOPLA · sol listedeki açık (arşivsiz) sohbetler
     ---------------------------------------------------------------- */
  function sohbetleriTopla() {
    const cipa = cipaBul();
    if (!cipa) return [];
    const baglantilar = [...cipa.querySelectorAll(S.baglanti)];
    return baglantilar.map((b) => kayitYap(sohbetAdi(b), b.getAttribute('href') || '', false));
  }

  /* ----------------------------------------------------------------
     P9 · AÇIK SOHBET
     Ekranda açık sohbet adres çubuğundaki yoldur. Arşivli sohbet açık
     olduğunda da bulunur (sol listede aria-current olmayabilir).
     ---------------------------------------------------------------- */
  function aktifMi(k) {
    return k.yol === location.pathname;
  }

  /* ----------------------------------------------------------------
     P14 · ARŞİVİ YÜKLE
     ---------------------------------------------------------------- */
  let arsivSozu = null;
  function arsivYukle() {
    if (arsivSozu) return arsivSozu;
    arsiv.durum = 'yukleniyor';
    const cagri = (W.fetch || fetch).call(W, ARSIV.uc, {
      credentials: 'include',
      headers: { 'anthropic-version': ARSIV.surum }
    });
    arsivSozu = cagri
      .then((r) => {
        if (!r.ok) throw new Error('HTTP ' + r.status);
        return r.json();
      })
      .then((j) => {
        const veri = Array.isArray(j && j.data) ? j.data : [];
        arsiv.liste = veri
          .filter((s) => s && typeof s.id === 'string')
          .map((s) => kayitYap(
            String(s.title || '(adsız oturum)'),
            '/code/' + s.id.replace(/^cse_/, 'session_'),
            true
          ));
        arsiv.durum = 'hazir';
      })
      .catch((e) => {
        arsiv.durum = 'hata';
        console.warn('[Proje Ağacı] arşiv okunamadı: ' + e.message);
      })
      .then(() => {
        arsivSozu = null;
        listeCiz();
      });
    return arsivSozu;
  }

  /* ----------------------------------------------------------------
     P12 · TARİH SINIRI · bugünden geri sayılan YYAAGG
     ---------------------------------------------------------------- */
  function gunKodu(geri) {
    const g = new Date();
    g.setDate(g.getDate() - geri);
    const iki = (n) => String(n).padStart(2, '0');
    return iki(g.getFullYear() % 100) + iki(g.getMonth() + 1) + iki(g.getDate());
  }

  /* ----------------------------------------------------------------
     P11 · ARAMA
     Sözcüklerin hepsi eşleşmelidir. "#Etiket" yalnız başlık
     etiketlerinde aranır; öteki sözcükler bütün başlıkta.
     ---------------------------------------------------------------- */
  function aramaEslesir(k, sozcukler) {
    for (const s of sozcukler) {
      if (s.startsWith('#')) {
        const e = s.slice(1);
        if (!e) continue;
        if (!k.etiketler.some((x) => x.includes(e))) return false;
      } else if (!k.aranan.includes(s)) {
        return false;
      }
    }
    return true;
  }

  function sozcukler() {
    return kucuk(arama).split(/\s+/).filter(Boolean);
  }

  /* ----------------------------------------------------------------
     P12 + P13 · GÖRÜNÜR KAYITLAR
     Dönüş: { acik: [...], arsivli: [...] } süzülmüş hâlde.
     ---------------------------------------------------------------- */
  function gorunur(acikKayitlar) {
    const yollar = new Set(acikKayitlar.map((k) => k.yol));
    const arsivliler = arsiv.liste.filter((k) => !yollar.has(k.yol));
    const sz = sozcukler();
    const uyar = (k) => aramaEslesir(k, sz);
    if (filtre === 'arsiv') {
      return { acik: [], arsivli: arsivliler.filter(uyar) };
    }
    if (filtre === 'bugun' || filtre === 'hafta') {
      const sinir = filtre === 'bugun' ? gunKodu(0) : gunKodu(6);
      const bugun = gunKodu(0);
      return { acik: acikKayitlar.filter((k) => k.tarih >= sinir && k.tarih <= bugun && uyar(k)), arsivli: [] };
    }
    return { acik: acikKayitlar.filter(uyar), arsivli: arsivliler.filter(uyar) };
  }

  /* ----------------------------------------------------------------
     P1 + P2 + P3 · KLASÖRLERİ KUR
     Her klasör açık ve arşivli sohbetlerini ayrı taşır.
     ---------------------------------------------------------------- */
  function siraFn(a, b) {
    if (a.tarih && b.tarih) return b.tarih.localeCompare(a.tarih);
    if (a.tarih) return -1;
    if (b.tarih) return 1;
    return 0;
  }

  function klasorleriKur(acikKayitlar, arsivKayitlar) {
    const kutu = new Map();
    const al = (ad) => {
      if (!kutu.has(ad)) kutu.set(ad, { ad, acik: [], arsivli: [] });
      return kutu.get(ad);
    };
    for (const k of acikKayitlar) al(k.klasor).acik.push(k);
    for (const k of arsivKayitlar) al(k.klasor).arsivli.push(k);
    for (const k of kutu.values()) {
      k.acik.sort(siraFn);
      k.arsivli.sort(siraFn);
    }
    const sira = PROJELER
      .map(([emoji, proje]) => emoji + ' ' + proje)
      .filter((ad) => kutu.has(ad));
    if (kutu.has(PROJESIZ)) sira.push(PROJESIZ);
    return sira.map((ad) => kutu.get(ad));
  }

  /* ----------------------------------------------------------------
     BİÇİM
     P9 yeşil nokta: emoji değil, CSS ile çizilmiş 6 px daire ve
     ince yarı saydam halka.
     ---------------------------------------------------------------- */
  const BICIM = `
.pa-panel { margin: 4px 0 8px; font-size: var(--df-row-font, 13px); }
.pa-baslik { display: flex; align-items: center; gap: 2px;
  padding: 4px var(--df-row-px, 10px); font-weight: 600; font-size: 11px;
  letter-spacing: .06em; text-transform: uppercase; }
.pa-baslik-ad { flex: 1; opacity: .62; }
.pa-dugme { all: unset; cursor: pointer; padding: 1px 5px; font-size: 12px;
  border-radius: 5px; line-height: 1.2; opacity: .6; }
.pa-dugme:hover, .pa-dugme:focus-visible { background: var(--df-hover, rgba(127,127,127,.18)); opacity: 1; }
.pa-ara { display: flex; align-items: center; gap: 6px; margin: 2px var(--df-row-px, 10px) 6px;
  padding: 4px 8px; border-radius: 8px; border: 1px solid rgba(127,127,127,.25);
  background: rgba(127,127,127,.06); }
.pa-ara:focus-within { border-color: rgba(127,127,127,.55); }
.pa-ara-simge { opacity: .5; font-size: 11px; }
.pa-ara input { all: unset; flex: 1; min-width: 0; font-size: 12px; color: inherit; }
.pa-ara input::placeholder { color: inherit; opacity: .45; }
.pa-kisayol { font-size: 10px; opacity: .45; border: 1px solid rgba(127,127,127,.35);
  border-radius: 4px; padding: 0 4px; line-height: 14px; }
.pa-filtreler { display: flex; flex-wrap: wrap; gap: 4px; margin: 0 var(--df-row-px, 10px) 6px; }
.pa-filtre { all: unset; cursor: pointer; font-size: 11px; padding: 2px 7px; border-radius: 999px;
  border: 1px solid rgba(127,127,127,.25); opacity: .7; white-space: nowrap; }
.pa-filtre:hover { opacity: 1; }
.pa-filtre[data-secili="1"] { opacity: 1; background: rgba(127,127,127,.2); border-color: rgba(127,127,127,.45); }
.pa-filtre-sayi { opacity: .6; font-variant-numeric: tabular-nums; margin-left: 3px; }
.pa-klasor { margin-bottom: 1px; }
.pa-klasor-satir { display: flex; align-items: center; gap: 6px;
  width: 100%; cursor: pointer; padding: 4px var(--df-row-px, 10px);
  border-radius: var(--df-radius-pill, 8px); box-sizing: border-box; }
.pa-klasor-satir:hover { background: var(--df-hover, rgba(127,127,127,.12)); }
.pa-ok { width: 11px; flex: 0 0 11px; text-align: center; opacity: .6; font-size: 10px; }
.pa-klasor-ad { flex: 0 1 auto; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.pa-bosluk { flex: 1; }
.pa-sayi { opacity: .5; font-variant-numeric: tabular-nums; white-space: nowrap; font-size: 12px; }
.pa-sohbetler { display: none; }
.pa-klasor[data-acik="1"] > .pa-sohbetler { display: block; }
.pa-alt > .pa-klasor-satir { padding-left: calc(var(--df-row-px, 10px) + 18px); opacity: .75; font-size: 12px; }
.pa-sohbet { display: flex; align-items: center; gap: 7px;
  padding: 4px var(--df-row-px, 10px) 4px calc(var(--df-row-px, 10px) + 12px);
  border-radius: var(--df-radius-pill, 8px); text-decoration: none;
  color: inherit; overflow: hidden; outline: none; }
.pa-alt .pa-sohbet { padding-left: calc(var(--df-row-px, 10px) + 30px); }
.pa-sohbet:hover { background: var(--df-hover, rgba(127,127,127,.12)); }
.pa-sohbet[data-arsiv="1"] { opacity: .55; }
.pa-sohbet[data-arsiv="1"]:hover { opacity: .85; }
.pa-sohbet[data-aktif="1"] { background: var(--df-hover, rgba(127,127,127,.18)); font-weight: 600; opacity: 1; }
.pa-sohbet.pa-odak { box-shadow: inset 0 0 0 1px rgba(127,127,127,.6); }
.pa-sohbet-ad { flex: 1; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.pa-sar { all: unset; cursor: pointer; flex: 0 0 auto; font-size: inherit; line-height: 1;
  padding: 1px 5px; border-radius: 5px; opacity: .45; }
.pa-sar:hover, .pa-sar:focus-visible { opacity: 1; background: var(--df-hover, rgba(127,127,127,.18)); }
.pa-klasor[data-sar="1"] > .pa-klasor-satir > .pa-sar { opacity: 1; background: var(--df-hover, rgba(127,127,127,.18)); }
.pa-klasor[data-sar="1"] .pa-sohbet { align-items: flex-start; }
.pa-klasor[data-sar="1"] .pa-sohbet-ad { display: flex; white-space: normal; text-overflow: clip; line-height: 1.35; }
.pa-klasor[data-sar="1"] .pa-on { flex: 0 0 auto; white-space: pre; }
.pa-klasor[data-sar="1"] .pa-geri { flex: 1; min-width: 0; overflow-wrap: anywhere; }
.pa-klasor[data-sar="1"] .pa-yuva { margin-top: .5em; }
.pa-yuva { flex: 0 0 6px; width: 6px; height: 6px; display: inline-flex; }
.pa-nokta { display: inline-block; flex: 0 0 6px; width: 6px; height: 6px; border-radius: 50%;
  background: #22c55e; box-shadow: 0 0 0 2px rgba(34,197,94,.22); }
.pa-not { padding: 4px var(--df-row-px, 10px) 4px calc(var(--df-row-px, 10px) + 18px);
  font-size: 12px; opacity: .55; }
.pa-not a { color: inherit; }
.pa-anahtar { display: inline-flex; flex: 0 0 auto; margin: 0 6px; vertical-align: middle;
  border: 1px solid rgba(127,127,127,.35); border-radius: 999px; overflow: hidden; }
.pa-anahtar.pa-anahtar-blok { display: flex; width: max-content; margin: 4px var(--df-row-px, 10px); }
.pa-anahtar-d { all: unset; cursor: pointer; font-size: 10.5px; line-height: 16px; padding: 0 7px; opacity: .6; }
.pa-anahtar-d:hover, .pa-anahtar-d:focus-visible { opacity: 1; }
.pa-anahtar-d[data-secili="1"] { opacity: 1; background: rgba(127,127,127,.25); }
.pa-arti { opacity: .55; padding: 0 5px; border-radius: 4px; font-size: 14px; line-height: 16px; }
.pa-arti:hover, .pa-arti:focus-visible { opacity: 1; background: var(--df-hover, rgba(127,127,127,.18)); }
#pa-bildiri { position: fixed; left: 50%; bottom: 24px; transform: translateX(-50%); z-index: 2147483647;
  max-width: 90vw; padding: 10px 14px; border-radius: 8px; font: 13px/1.4 system-ui, sans-serif;
  background: #2b2b2b; color: #f2f2f2; box-shadow: 0 4px 16px rgba(0,0,0,.4); }
.pa-o-gizli { display: none !important; }
.pa-o-on { margin-right: 6px; }
.pa-o-kapali { opacity: .5; }
.pa-o-kucuk, .pa-o-kucuk * { font-size: 13px !important; }
.pa-o-kucuk [role="menuitemradio"], [role="menuitemradio"].pa-o-kucuk { padding-top: 4px !important; padding-bottom: 4px !important; min-height: 0 !important; }
.pa-o-ara { padding-top: 4px !important; padding-bottom: 4px !important; border-top: 1px solid rgba(127,127,127,.25); }
.pa-o-ara input { padding-top: 6px !important; padding-bottom: 6px !important; font-size: 14px !important; }
.pa-o-grup-bas { padding-top: 4px !important; padding-bottom: 2px !important; font-size: 12px !important; }
.pa-o-kat { border-top: 1px solid rgba(127,127,127,.2); }
.pa-o-sik { padding-top: 5px !important; padding-bottom: 5px !important; min-height: 0 !important; }
.pa-o-sik > * { margin-top: 0 !important; margin-bottom: 0 !important; }
.pa-o-sanal { display: flex; align-items: center; gap: 2px; padding: 6px 10px; cursor: pointer; border-radius: 6px; font-size: 13px; }
.pa-o-sanal:hover { background: rgba(127,127,127,.15); }
.pa-o-sanal .pa-o-durum { margin-left: auto; padding-left: 12px; font-size: 12px; opacity: .8; }
.pa-o-kat { all: unset; display: block; box-sizing: border-box; width: 100%; cursor: pointer;
  padding: 6px 10px; font-size: 12px; opacity: .7; }
.pa-o-kat:hover, .pa-o-kat:focus-visible { opacity: 1; background: rgba(127,127,127,.15); }
`;

  function bicimKur() {
    if (document.getElementById('pa-bicim')) return;
    const stil = document.createElement('style');
    stil.id = 'pa-bicim';
    stil.textContent = BICIM;
    document.head.appendChild(stil);
  }

  function ogeYap(etiket, sinif, metin) {
    const e = document.createElement(etiket);
    if (sinif) e.className = sinif;
    if (metin !== undefined) e.textContent = metin;
    return e;
  }

  function noktaYap() {
    const n = ogeYap('span', 'pa-nokta');
    n.title = 'Ekranda açık sohbet';
    return n;
  }

  /* ----------------------------------------------------------------
     AÇIK KLASÖR YARDIMCILARI
     Ana klasör anahtarı klasör adıdır; arşivli alt klasörün anahtarı
     "<klasör> 🗄" biçimindedir.
     ---------------------------------------------------------------- */
  const ALT = ' 🗄';

  function acikMi(anahtar) {
    return acikKlasorler.has(anahtar);
  }

  function acikAyarla(anahtar, deger) {
    if (deger) acikKlasorler.add(anahtar);
    else acikKlasorler.delete(anahtar);
    acikYaz(acikKlasorler);
  }

  /* ----------------------------------------------------------------
     SPA GEÇİŞİ
     Sol listede aynı yolu taşıyan özgün bağlantı varsa o tıklanır
     (sayfa yeniden yüklenmez). Arşivli sohbet sol listede yoktur:
     yol geçmişe yazılır ve popstate gönderilir; uygulama yolu
     değiştirmezse tam yüklemeye düşülür.
     ---------------------------------------------------------------- */
  function sohbeteGit(yol) {
    const cipa = cipaBul();
    const ozgun = cipa && [...cipa.querySelectorAll(S.baglanti)].find((b) => b.getAttribute('href') === yol);
    if (ozgun) {
      ozgun.click();
      return;
    }
    try {
      W.history.pushState(W.history.state, '', yol);
      W.dispatchEvent(new W.PopStateEvent('popstate', { state: W.history.state }));
    } catch (e) {
      location.assign(yol);
    }
  }

  /* ----------------------------------------------------------------
     SATIR ÇİZ
     Sohbet adı değiştirilmeden yazılır (P4). Ad değiştirme ve
     arşivleme düğmesi yoktur (P6, P13; Tanimlar.md TEK AD, ARŞİVLE).
     ---------------------------------------------------------------- */
  function satirCiz(k) {
    const a = ogeYap('a', 'pa-sohbet');
    a.href = k.yol;
    a.title = k.ad;
    a.tabIndex = -1;
    a.dataset.aktif = aktifMi(k) ? '1' : '0';
    a.dataset.arsiv = k.arsivli ? '1' : '0';
    const yuva = ogeYap('span', 'pa-yuva');
    if (aktifMi(k)) yuva.appendChild(noktaYap());
    // Ad iki parça yazılır, birleşimi uygulamadaki adın aynısıdır (P4).
    // Sarılıyken alt satırlar emoji ve tarihin değil etiketlerin
    // hizasından başlar (P15, 0.2.2).
    const adKutu = ogeYap('span', 'pa-sohbet-ad');
    const g = govde(k.ad);
    const on = k.tarih ? k.ad.slice(0, k.ad.length - g.length) + (g.match(/^(?:\S+\s+)?\d{6}\s*/) || [''])[0] : '';
    if (on) adKutu.append(ogeYap('span', 'pa-on', on), ogeYap('span', 'pa-geri', k.ad.slice(on.length)));
    else adKutu.appendChild(ogeYap('span', 'pa-geri', k.ad));
    a.append(yuva, adKutu);
    a.addEventListener('click', (e) => {
      if (e.button !== 0 || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return;
      e.preventDefault();
      sohbeteGit(k.yol);
    });
    return a;
  }

  /* ----------------------------------------------------------------
     KLASÖR ÇİZ
     acik: klasör açık mı · dolu: içindeki satır dizisi · sayac: metin
     ---------------------------------------------------------------- */
  function klasorCiz(ad, anahtar, acik, nokta, sayac, satirlar, sinif) {
    const kutu = ogeYap('div', 'pa-klasor' + (sinif ? ' ' + sinif : ''));
    kutu.dataset.acik = acik ? '1' : '0';
    kutu.dataset.anahtar = anahtar;
    const satir = ogeYap('div', 'pa-klasor-satir');
    satir.setAttribute('role', 'button');
    satir.tabIndex = 0;
    const ok = ogeYap('span', 'pa-ok', acik ? '▼' : '▶');
    satir.append(ok, ogeYap('span', 'pa-klasor-ad', ad));
    if (nokta) satir.appendChild(noktaYap());
    satir.append(ogeYap('span', 'pa-bosluk'), ogeYap('span', 'pa-sayi', sayac));
    // P15 · ↵ yalnız bu proje klasörünün sohbet adlarını sarar; arşivli
    // alt klasör ana klasörü izler, kendi düğmesi yoktur (0.2.3)
    if (sinif !== 'pa-alt') {
      kutu.dataset.sar = sarKlasorler.has(anahtar) ? '1' : '0';
      const sarD = ogeYap('span', 'pa-sar', '↵');
      sarD.setAttribute('role', 'button');
      sarD.tabIndex = 0;
      sarD.title = 'Bu klasörde uzun adları alt satıra sar / tek satır';
      const sarCevir = (e) => {
        e.preventDefault();
        e.stopPropagation();
        if (kutu.dataset.sar === '1') {
          sarBirak(kutu, anahtar);
        } else {
          kutu.dataset.sar = '1';
          sarKlasorler.add(anahtar);
          sarYaz();
        }
      };
      sarD.addEventListener('click', sarCevir);
      sarD.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ') sarCevir(e);
      });
      satir.appendChild(sarD);
      const proje = projeAdindan(ad);
      if (proje) {
        const arti = ogeYap('span', 'pa-arti', '+');
        arti.setAttribute('role', 'button');
        arti.tabIndex = 0;
        arti.title = proje.proje + ' için yeni sohbet (' + ortamAdi(proje.proje) + ')';
        const basla = (e) => {
          e.preventDefault();
          e.stopPropagation();
          yeniSohbet(proje);
        };
        arti.addEventListener('click', basla);
        arti.addEventListener('keydown', (e) => {
          if (e.key === 'Enter' || e.key === ' ') basla(e);
        });
        satir.appendChild(arti);
      }
    }
    const liste = ogeYap('div', 'pa-sohbetler');
    for (const s of satirlar) liste.appendChild(s);
    kutu.append(satir, liste);
    const cevir = () => {
      const simdi = kutu.dataset.acik === '1';
      kutu.dataset.acik = simdi ? '0' : '1';
      ok.textContent = simdi ? '▶' : '▼';
      if (!arama) acikAyarla(anahtar, !simdi);
      // Klasör kapanınca sarma da kalkar; yeniden açılınca tek satır (0.2.4)
      if (simdi && kutu.dataset.sar === '1') sarBirak(kutu, anahtar);
    };
    satir.addEventListener('click', cevir);
    satir.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        cevir();
      }
    });
    return kutu;
  }


  /* ================================================================
     P17 · "+" YENİ SOHBET VE ORTAM SEÇİCİ (0.4.0, Takip 360F)
     Ortam seçici DOM'u 04.12.2026 gerçek sayfada okundu
     (04_BETIK_proje-agaci.md L): menüde arama girdisi
     placeholder "Ortamlarda arayın", öğe div[role=menuitemradio],
     ad öğenin ilk yalın span'ı, grup div[role=group].
     Yeni sohbet bağlantısı ve ortam düğmesi okunmadı: ikisi de
     sırayla denenen adaylarla bulunur (doğrulanmadı, Metin dener).
     Ortam adı archive-<proje adı küçük harf, Türkçe harfsiz>.
     ================================================================ */
  const ORTAM = {
    arama: 'input[placeholder="Ortamlarda arayın"], input[placeholder="Search environments"]',
    oge: '[role="menuitemradio"]',
    kapaliMetin: /çevrimdışı|offline|kapalı/i
  };
  const KAT_ANAHTAR = 'proje-agaci-ortam-kat';
  // 0.5.0: VPS'teki proje klasörleri (ls ~/projeler, 05.12.2026). Menüde olmayan
  // her biri "sunucuda kapalı" satırı olarak çizilir (Metin: "kapalılar görünmüyor ...
  // Proje klasörüm var. 12-13 tane"). 0.9.0: liste kapıdan gelir (P1b); bu satır yerleşik ilk liste.
  let VPS_KLASORLER = ['Alışveriş', 'Android-Kutu', 'Araba-Alımı', 'Araç-Bakım-Tamir', 'Bağımsız-AI-Asistanı', 'Elektronik',
    'Fabrika', 'IPTV', 'Konsol', 'Merkez', 'Spor-Sağlık', 'Tampermonkey', 'VPS-Ana-Yönetim', 'WhatsApp'];
  // claude.ai çevrimdışı ortamları "Diğer" alt menüsüne koyar; 0.5.0 bu satırı gizler,
  // içindekileri ana listeye indirir. Alt menü DOM'u gerçek sayfada okunmadı (doğrulanmadı):
  // tetikleyici metni "Diğer"/"Other" olan aria-haspopup öğesi, içerik ayrı role=menu.
  // 0.9.1: gerçek menüde metin "Diğer3" (sayı bitişik); \b sözcük sınırı bulamıyordu, + düğmesi Diğer'deki çalışan projeye "kapalı" diyordu
  const DIGER_METIN = /^\s*(Diğer|Other|More)(?![a-zçğıöşüA-Z])/i;
  // 0.6.0: öğenin ikinci satırı "<makine adı> · Claude Code <sürüm>"; makine adından istasyon
  // okunur (VPS'in adı v + uzun sayı), satır gizlenir, öğe tek satıra iner (Metin 05.12.2026:
  // "sadece 3-4 tane görünüyor ... istasyon emojilerini de bu şeylerin başına ekleyelim").
  const VPS_MAKINE = /^\s*v\d{10,}/;
  function altSatir(o) {
    const ad = [...o.querySelectorAll('span')].find((x) => !x.children.length && !x.classList.contains('pa-o-on') && x.textContent.trim());
    let en = null;
    for (const e of o.querySelectorAll('*')) if (/Claude Code\s*\d/.test(e.textContent) && !(ad && e.contains(ad)) && (!en || e.contains(en))) en = e;
    return en;
  }
  function istasyonEmoji(o) {
    const a = altSatir(o);
    if (!a) return '';
    return VPS_MAKINE.test(a.textContent) ? '📲' : '💻';
  }
  const durumMetni = (o) => ((o.textContent.match(/\d+\s*(çalışıyor|running)|çevrimdışı|offline/i) || [''])[0]);

  function projeAdindan(ad) {
    const p = PROJELER.find(([e, n]) => ad === e + ' ' + n);
    return p ? { emoji: p[0], proje: p[1] } : null;
  }

  function ortamAdi(proje) {
    const t = TUM && TUM.find((p) => p.ad === proje && p.klasor);
    if (t) return t.klasor;
    const harf = { ı: 'i', ğ: 'g', ü: 'u', ş: 's', ö: 'o', ç: 'c', â: 'a', î: 'i', û: 'u' };
    return 'archive-' + proje.toLocaleLowerCase('tr').replace(/[ığüşöçâîû]/g, (h) => harf[h]);
  }

  function bildir(metin) {
    let k = document.getElementById('pa-bildiri');
    if (!k) {
      k = ogeYap('div', '');
      k.id = 'pa-bildiri';
      document.body.appendChild(k);
    }
    k.textContent = metin;
    clearTimeout(bildir.z);
    bildir.z = setTimeout(() => k.remove(), 6000);
  }

  const bekle = (ms) => new Promise((r) => setTimeout(r, ms));
  async function bulana(fn, sure) {
    for (let t = 0; t < sure; t += 100) {
      const x = fn();
      if (x) return x;
      await bekle(100);
    }
    return null;
  }

  function ogeAdi(oge) {
    const s = [...oge.querySelectorAll('span')].find((x) => !x.children.length && !x.classList.contains('pa-o-on') && x.textContent.trim());
    return s ? s.textContent.trim() : '';
  }

  function menuAcikMi() {
    const g = document.querySelector(ORTAM.arama);
    return g && g.offsetParent !== null ? g : null;
  }

  // Yeni sohbet: kenar çubuğundaki /code bağlantısı, yoksa "Yeni ..." metinli
  // öğe, yoksa sayfa içi gezinme (doğrulanmadı).
  function digerTetik(kok) {
    return [...(kok || document).querySelectorAll('[aria-haspopup="menu"], [role="menuitem"][aria-expanded], [data-pa-diger]')]
      .find((x) => DIGER_METIN.test(x.textContent) && !x.contains(document.querySelector(ORTAM.arama)));
  }
  function anaMenu() {
    const g = document.querySelector(ORTAM.arama);
    return g ? g.closest('[role="menu"]') || g.parentElement.parentElement : null;
  }
  // Diğer alt menüsünü açar; içindeki öğeleri döndürür (açık bırakır)
  async function digerAc(kok) {
    const t = digerTetik(kok);
    if (!t) return [];
    const ana = kok || anaMenu();
    const anaRol = (document.querySelector(ORTAM.arama) || t).closest('[role="menu"]');
    const disarda = () => [...document.querySelectorAll(ORTAM.oge)].filter((o) => {
      const m = o.closest('[role="menu"]');
      return (ana && !ana.contains(o)) || (m && anaRol && m !== anaRol);
    });
    t.click();
    t.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }));
    const ogeler = await bulana(() => { const x = disarda(); return x.length ? x : null; }, 900);
    return ogeler || [];
  }
  function digerKapat(ogeler) {
    const o = ogeler && ogeler[0];
    if (o) o.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowLeft', bubbles: true }));
  }

  function yeniSohbetAc() {
    const kenar = document.querySelector(S.kenar) || document;
    const bag = [...kenar.querySelectorAll('a[href]')].find((a) => /^\/code\/?$/.test(a.getAttribute('href')));
    if (bag) return bag.click();
    const dug = [...kenar.querySelectorAll('a, button')].find((x) => /^(yeni (oturum|sohbet)|new (session|chat))$/i.test(x.textContent.trim()));
    if (dug) return dug.click();
    try {
      W.history.pushState(W.history.state, '', '/code');
      W.dispatchEvent(new W.PopStateEvent('popstate', { state: W.history.state }));
    } catch (e) {
      location.assign('/code');
    }
  }

  // Ortam düğmesi adayları: kenar çubuğu dışındaki menü açan düğmeler;
  // metni bir ortam adı gibi olan ya da etiketi "ortam" geçen önce denenir.
  async function ortamMenusuAc() {
    if (menuAcikMi()) return true;
    const kenar = document.querySelector(S.kenar);
    const adaylar = [...document.querySelectorAll('button[aria-haspopup], [role="button"][aria-haspopup]')]
      .filter((b) => !(kenar && kenar.contains(b)) && b.offsetParent !== null);
    const puan = (b) => (/archive-|default|otomatik|ortam|environment/i.test(b.textContent + ' ' + (b.getAttribute('aria-label') || '')) ? 0 : 1);
    adaylar.sort((a, b) => puan(a) - puan(b));
    for (const b of adaylar.slice(0, 6)) {
      b.click();
      if (await bulana(menuAcikMi, 700)) return true;
      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
      await bekle(100);
    }
    return false;
  }

  async function yeniSohbet(p) {
    const hedef = ortamAdi(p.proje);
    const kapali = p.proje + ' sunucuda kapalı. Önce sunucu betiğinden (cihaz) aç.';
    yeniSohbetAc();
    await bekle(600);
    if (!(await bulana(() => document.querySelector('[aria-haspopup]:not([data-testid="sidebar"] *)'), 5000)) || !(await ortamMenusuAc())) {
      bildir('Ortam seçici bulunamadı; ortamı elle seç: ' + hedef);
      return;
    }
    let oge = [...document.querySelectorAll(ORTAM.oge)].find((o) => ogeAdi(o) === hedef);
    if (!oge) oge = (await digerAc()).find((o) => ogeAdi(o) === hedef);
    if (!oge || ORTAM.kapaliMetin.test(oge.textContent) || oge.getAttribute('aria-disabled') === 'true') {
      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
      bildir(kapali);
      return;
    }
    oge.click();
  }

  // Ortam seçici düzeni (taslak 3): bilinen proje ortamları üstte, emoji ve
  // adla; kapalılar "kapalı (N)" katında; tanınmayan her şey "☁ Bulut ve
  // diğer" katında. Gerçek ad değişmez, yalnız gizlenir; seçim aynı öğeye
  // tıklar. Kat açıklığı GM'de hatırlanır.
  function katOku() {
    try {
      return Object.assign({ bulut: false, kapali: false }, GM_getValue(KAT_ANAHTAR, {}));
    } catch (e) {
      return { bulut: false, kapali: false };
    }
  }

  function katDugme(kutu, anahtar, etiket, gizliler) {
    const kat = katOku();
    let d = kutu.querySelector(':scope > .pa-o-kat[data-kat="' + anahtar + '"]');
    if (!d) {
      d = ogeYap('button', 'pa-o-kat');
      d.type = 'button';
      d.dataset.kat = anahtar;
      d.addEventListener('click', (e) => {
        e.preventDefault();
        e.stopPropagation();
        const k = katOku();
        k[anahtar] = !k[anahtar];
        try { GM_setValue(KAT_ANAHTAR, k); } catch (x) { /* yok */ }
        ortamDuzenle(true);
      });
      kutu.appendChild(d);
    }
    d.textContent = etiket + ' (' + gizliler.length + ') ' + (kat[anahtar] ? '▾' : '▸');
    for (const g of gizliler) g.classList.toggle('pa-o-gizli', !kat[anahtar]);
    d.classList.toggle('pa-o-gizli', !gizliler.length);
  }

  function ortamDuzenle(zorla) {
    const girdi = menuAcikMi();
    if (!girdi) return;
    const ogeler = [...document.querySelectorAll(ORTAM.oge)];
    if (!ogeler.length) return;
    const bilinen = new Map(PROJELER.map(([e, n]) => [ortamAdi(n), e + ' ' + n]));
    // 0.9.0: haritada emojisi henüz yazılmamış yeni VPS klasörü de projeli grupta durur (❔)
    for (const n of VPS_KLASORLER) if (!bilinen.has(ortamAdi(n))) bilinen.set(ortamAdi(n), '❔ ' + n);
    const tanidik = [];
    const kapalilar = [];
    for (const o of ogeler) {
      const ad = ogeAdi(o);
      const gorunen = bilinen.get(ad);
      if (!gorunen) continue;
      tanidik.push(o);
      if (!o.querySelector('.pa-o-on')) {
        const ist = istasyonEmoji(o);
        const ilk = [...o.querySelectorAll('span')].find((x) => !x.children.length && x.textContent.trim() === ad);
        if (ilk) ilk.before(ogeYap('span', 'pa-o-on', (ist ? ist + ' °' : '') + gorunen.split(' ')[0]));
        const alt = altSatir(o);
        if (alt) { o.title = ad + ' · ' + alt.textContent.trim(); alt.classList.add('pa-o-gizli'); } else o.title = ad;
        o.classList.add('pa-o-sik');
      }
      const kap = ORTAM.kapaliMetin.test(o.textContent) || o.getAttribute('aria-disabled') === 'true';
      o.classList.toggle('pa-o-kapali', kap);
      if (kap) kapalilar.push(o);
    }
    if (!tanidik.length) return;
    const grup = tanidik[0].closest('[role="group"]') || tanidik[0].parentElement;
    const kok = grup.parentElement;
    if (!kok || (kok.dataset.paDuzen === '1' && !zorla)) return;
    kok.dataset.paDuzen = '1';
    // Bulut ve diğer: projeli grup dışındaki kardeşler ve gruptaki tanınmayan öğeler
    const digerleri = [...kok.children].filter((x) => x !== grup && !x.classList.contains('pa-o-kat') && !x.contains(girdi));
    for (const o of grup.querySelectorAll(ORTAM.oge)) if (!tanidik.includes(o)) digerleri.push(o);
    // 0.5.0: Diğer tetikleyicisi gizlenir, içi okunur; menüde hiç olmayan VPS klasörleri eklenir
    const tetik = digerTetik(kok);
    if (tetik) { tetik.classList.add('pa-o-gizli'); const i = digerleri.indexOf(tetik); if (i >= 0) digerleri.splice(i, 1); }
    const gercekAdlar = new Set(ogeler.map(ogeAdi));
    const sanal = (ad, durum, kaynak) => {
      let d = grup.querySelector(':scope > .pa-o-sanal[data-pa-ad="' + ad + '"]');
      if (!d) {
        d = ogeYap('div', 'pa-o-sanal');
        d.dataset.paAd = ad;
        d.setAttribute('role', 'menuitem');
        d.tabIndex = -1;
        d.append(ogeYap('span', 'pa-o-on', '📲 °' + (bilinen.get(ad) || '❔').split(' ')[0]), ogeYap('span', 'pa-o-ad', ad), ogeYap('span', 'pa-o-durum', durum));
        d.addEventListener('click', async (e) => {
          e.preventDefault(); e.stopPropagation();
          const proje = (bilinen.get(ad) || ad).split(' ').slice(1).join(' ') || ad;
          if (d.dataset.kaynak !== 'diger') { bildir(proje + ' sunucuda kapalı. Önce sunucu betiğinden (cihaz) aç.'); return; }
          const o = (await digerAc(kok)).find((x) => ogeAdi(x) === ad);
          if (!o || ORTAM.kapaliMetin.test(o.textContent)) { digerKapat(o ? [o] : null); bildir(proje + ' sunucuda kapalı. Önce sunucu betiğinden (cihaz) aç.'); return; }
          o.click();
        });
        const kat = grup.querySelector(':scope > .pa-o-kat');
        grup.insertBefore(d, kat || null);
      }
      d.dataset.kaynak = kaynak;
      d.classList.remove('pa-o-gizli');
      d.querySelector('.pa-o-durum').textContent = durum;
      const kap = !/\d+\s*(çalışıyor|running)/i.test(durum);
      d.classList.toggle('pa-o-kapali', kap);
      if (kap) kapalilar.push(d);
      return d;
    };
    for (const d of grup.querySelectorAll(':scope > .pa-o-sanal')) if (gercekAdlar.has(d.dataset.paAd)) d.remove();
    for (const [ad, durum] of Object.entries(JSON.parse(kok.dataset.paDiger || '{}'))) if (!gercekAdlar.has(ad)) sanal(ad, durum || 'çevrimdışı', 'diger');
    const digerAdlar = JSON.parse(kok.dataset.paDiger || '{}');
    for (const n of VPS_KLASORLER) { const ad = ortamAdi(n); if (!gercekAdlar.has(ad) && !(ad in digerAdlar)) sanal(ad, 'sunucuda kapalı', 'yok'); }
    katDugme(grup, 'kapali', 'kapalı', kapalilar);
    katDugme(kok, 'bulut', '☁ Bulut ve diğer', digerleri);
    // 0.7.0: Yerel, Bulut (Otomatik, Default), Yeni ortam en alta ve küçük (Metin 05.12.2026:
    // "onları en alta at gitsin ... Minicik şeylere çevir ... Üstlerde benim istediğim şeyler olsun").
    // Düğümler yerinden taşınmaz (React'in düğümü), yalnız CSS order ile sıralanır.
    if (getComputedStyle(kok).display !== 'flex') { kok.style.display = 'flex'; kok.style.flexDirection = 'column'; }
    // 0.8.0: kısa çekmecede öğeler birbirine binmesin (küçülme yok, kök kendi kayar); ayraçlar
    // gizli; arama kutusu en alta, sık (Metin 05.12.2026: "iç içe geçiyor ... Ortamlara ara
    // kısmını da aşağı atsana ... Neden bu kadar çerçevelerde boşluk var?")
    kok.style.overflowY = 'auto';
    for (const c of kok.children) c.style.flexShrink = '0';
    for (const a of kok.querySelectorAll('[role="separator"]')) a.classList.add('pa-o-gizli');
    // 0.8.1: arama kutusu gerçek sayfada liste kökünün dışında (bir üst kapta) duruyor;
    // ikisini birlikte tutan ilk ata bulunur, aramanın dalı listenin dalından sonraya sıralanır
    let ata = kok;
    while (ata && !ata.contains(girdi)) ata = ata.parentElement;
    if (ata) {
      const araDal = [...ata.children].find((c) => c.contains(girdi));
      const listeDal = ata === kok ? null : [...ata.children].find((c) => c.contains(kok));
      if (getComputedStyle(ata).display !== 'flex') { ata.style.display = 'flex'; ata.style.flexDirection = 'column'; }
      if (araDal) { araDal.style.order = '7'; araDal.classList.add('pa-o-ara'); }
      if (listeDal) { listeDal.style.order = '1'; if (araDal) araDal.style.order = '2'; }
    }
    const grupBas = grup.firstElementChild;
    if (grupBas && !grupBas.matches(ORTAM.oge) && !grupBas.classList.contains('pa-o-kat')) grupBas.classList.add('pa-o-grup-bas');
    const bulutD = kok.querySelector(':scope > .pa-o-kat[data-kat="bulut"]');
    if (bulutD) bulutD.style.order = '5';
    for (const x of digerleri) {
      x.classList.add('pa-o-kucuk');
      const ust = x.parentElement === kok ? x : [...kok.children].find((c) => c.contains(x));
      if (ust && ust !== grup && !ust.contains(girdi)) ust.style.order = '6';
    }
    if (tetik && !kok.dataset.paDiger && !kok.dataset.paDigerOkunuyor) {
      kok.dataset.paDigerOkunuyor = '1';
      digerAc(kok).then((liste) => {
        const k = {};
        for (const o of liste) { const a = ogeAdi(o); if (a) k[a] = durumMetni(o); }
        digerKapat(liste);
        kok.dataset.paDiger = JSON.stringify(k);
        ortamDuzenle(true);
      });
    }
  }

  function ortamIzle() {
    let z = null;
    new MutationObserver(() => {
      if (z) return;
      z = setTimeout(() => {
        z = null;
        ortamDuzenle(false);
      }, 80);
    }).observe(document.body, { childList: true, subtree: true });
  }

  /* ----------------------------------------------------------------
     PANEL KABUĞU · başlık, düğmeler, arama, filtreler, liste kabı
     Kabuk bir kez kurulur; liste her değişiklikte yeniden çizilir,
     böylece arama kutusu odağını kaybetmez.
     ---------------------------------------------------------------- */
  let acikKayitlar = [];

  /* ----------------------------------------------------------------
     P15 · UZUN ADLARI SAR
     Klasör satırının en sağındaki ↵ o klasörde sohbet adını tek
     satıra kesmez, tamamı görünecek kadar alt satıra sarar (Metin
     04.11.2026). Sarılı klasörler hatırlanır. 0.2.1-0.2.2'deki
     başlık düğmesi kaldırıldı: liste kayınca ulaşılmıyordu (0.2.3).
     ---------------------------------------------------------------- */
  const SAR_ANAHTAR = 'proje-agaci-sar';
  const sarKlasorler = (() => {
    try {
      const v = GM_getValue(SAR_ANAHTAR, []);
      return new Set(Array.isArray(v) ? v : []);
    } catch (e) {
      return new Set();
    }
  })();

  function sarYaz() {
    try {
      GM_setValue(SAR_ANAHTAR, [...sarKlasorler]);
    } catch (e) {
      /* oturum içinde sürer */
    }
  }

  function sarBirak(kutu, anahtar) {
    kutu.dataset.sar = '0';
    sarKlasorler.delete(anahtar);
    sarYaz();
  }

  function panelCiz() {
    const panel = ogeYap('div', 'pa-panel');
    panel.id = 'pa-panel';

    const baslik = ogeYap('div', 'pa-baslik');
    baslik.appendChild(ogeYap('span', 'pa-baslik-ad', 'Proje Ağacı'));
    const dugme = (metin, ipucu, is) => {
      const d = ogeYap('button', 'pa-dugme', metin);
      d.type = 'button';
      d.title = ipucu;
      d.addEventListener('click', is);
      baslik.appendChild(d);
      return d;
    };
    dugme('⊞', 'Bütün klasörleri aç', () => tumunuCevir(true));
    dugme('⊟', 'Bütün klasörleri kapat', () => tumunuCevir(false));
    dugme('◎', 'Açık sohbete git', aktifeGit);
    dugme('↻', 'Listeyi ve arşivi yeniden oku', () => {
      arsiv.durum = 'bekliyor';
      kur(true);
      arsivYukle();
    });

    const ara = ogeYap('label', 'pa-ara');
    const girdi = ogeYap('input');
    girdi.type = 'search';
    girdi.id = 'pa-ara-girdi';
    girdi.placeholder = 'Ara: başlık, #etiket, tarih';
    girdi.value = arama;
    girdi.autocomplete = 'off';
    girdi.spellcheck = false;
    ara.append(ogeYap('span', 'pa-ara-simge', '🔍'), girdi, ogeYap('span', 'pa-kisayol', '/'));
    girdi.addEventListener('input', () => {
      arama = girdi.value;
      odak = -1;
      listeCiz();
    });
    girdi.addEventListener('keydown', aramaTusu);

    const filtreler = ogeYap('div', 'pa-filtreler');
    filtreler.id = 'pa-filtreler';
    const liste = ogeYap('div', 'pa-liste');
    liste.id = 'pa-liste';

    panel.append(baslik, ara, filtreler, liste);
    return panel;
  }

  /* ----------------------------------------------------------------
     P12 · FİLTRE DÜĞMELERİ
     Sayılar aramadan bağımsızdır: filtrenin bütün içeriği.
     ---------------------------------------------------------------- */
  function filtreleriCiz() {
    const kap = document.getElementById('pa-filtreler');
    if (!kap) return;
    kap.textContent = '';
    const yollar = new Set(acikKayitlar.map((k) => k.yol));
    const bugun = gunKodu(0);
    const hafta = gunKodu(6);
    let arsivSayi = String(arsiv.liste.filter((k) => !yollar.has(k.yol)).length);
    if (arsiv.durum === 'yukleniyor' || arsiv.durum === 'bekliyor') arsivSayi = '…';
    if (arsiv.durum === 'hata') arsivSayi = '!';
    const ogeler = [
      ['tumu', 'Tümü', acikKayitlar.length],
      ['bugun', 'Bugün', acikKayitlar.filter((k) => k.tarih === bugun).length],
      ['hafta', '7 gün', acikKayitlar.filter((k) => k.tarih >= hafta && k.tarih <= bugun).length],
      ['arsiv', '🗄 Arşiv', arsivSayi]
    ];
    for (const [kod, ad, sayi] of ogeler) {
      const d = ogeYap('button', 'pa-filtre', ad);
      d.type = 'button';
      d.dataset.secili = filtre === kod ? '1' : '0';
      d.appendChild(ogeYap('span', 'pa-filtre-sayi', String(sayi)));
      d.addEventListener('click', () => {
        filtreYaz(kod);
        odak = -1;
        listeCiz();
      });
      kap.appendChild(d);
    }
  }

  /* ----------------------------------------------------------------
     LİSTE ÇİZ
     Arama varken eşleşen klasör ve arşivli alt klasör kendiliğinden
     açılır; bu açılış hafızaya yazılmaz (P11).
     ---------------------------------------------------------------- */
  function listeCiz() {
    const kap = document.getElementById('pa-liste');
    if (!kap) return;
    filtreleriCiz();
    kap.textContent = '';
    const g = gorunur(acikKayitlar);
    const klasorler = klasorleriKur(g.acik, g.arsivli);
    const aramaVar = sozcukler().length > 0;

    for (const k of klasorler) {
      const satirlar = k.acik.map(satirCiz);
      const noktaVar = k.acik.some(aktifMi) || k.arsivli.some(aktifMi);
      let sayac;
      if (filtre === 'arsiv') {
        sayac = '(' + k.arsivli.length + ')';
        satirlar.push(...k.arsivli.map(satirCiz));
      } else {
        sayac = '(' + k.acik.length + (k.arsivli.length ? ' · 🗄 ' + k.arsivli.length : '') + ')';
        if (k.arsivli.length) {
          const altAnahtar = k.ad + ALT;
          const altAcik = aramaVar || acikMi(altAnahtar);
          satirlar.push(klasorCiz(
            '🗄 Arşivli', altAnahtar, altAcik, k.arsivli.some(aktifMi),
            '(' + k.arsivli.length + ')', k.arsivli.map(satirCiz), 'pa-alt'
          ));
        }
      }
      const acik = aramaVar || acikMi(k.ad);
      kap.appendChild(klasorCiz(k.ad, k.ad, acik, noktaVar, sayac, satirlar));
    }

    if (!klasorler.length) {
      kap.appendChild(ogeYap('div', 'pa-not', aramaVar ? 'Eşleşme yok' : 'Bu filtrede sohbet yok'));
    }
    if (filtre !== 'bugun' && filtre !== 'hafta') {
      if (arsiv.durum === 'yukleniyor') kap.appendChild(ogeYap('div', 'pa-not', '🗄 Arşiv okunuyor…'));
      if (arsiv.durum === 'hata') {
        const not = ogeYap('div', 'pa-not', '🗄 Arşiv okunamadı · ');
        const bag = ogeYap('a', '', 'claude.ai arşiv görünümü');
        bag.href = ARSIV.gorunum;
        not.appendChild(bag);
        kap.appendChild(not);
      }
    }
    odakGoster();
  }

  /* ----------------------------------------------------------------
     P10 · DÜĞME İŞLERİ
     ⊞ ana klasörleri açar; ⊟ ana ve arşivli alt klasörlerin hepsini
     kapatır.
     ---------------------------------------------------------------- */
  function tumunuCevir(ac) {
    if (ac) {
      for (const k of klasorleriKur(acikKayitlar, arsiv.liste)) acikKlasorler.add(k.ad);
    } else {
      acikKlasorler = new Set();
      sarKlasorler.clear();
      sarYaz();
    }
    acikYaz(acikKlasorler);
    listeCiz();
  }

  function aktifeGit() {
    const hepsi = acikKayitlar.concat(arsiv.liste);
    const k = hepsi.find(aktifMi);
    if (!k) return;
    arama = '';
    const girdi = document.getElementById('pa-ara-girdi');
    if (girdi) girdi.value = '';
    if (k.arsivli && !acikKayitlar.some(aktifMi)) {
      if (filtre !== 'arsiv') {
        filtreYaz('tumu');
        acikKlasorler.add(k.klasor + ALT);
      }
    } else {
      filtreYaz('tumu');
    }
    acikKlasorler.add(k.klasor);
    acikYaz(acikKlasorler);
    listeCiz();
    const satir = document.querySelector('#pa-liste .pa-sohbet[data-aktif="1"]');
    if (satir) satir.scrollIntoView({ block: 'center', behavior: 'smooth' });
  }

  /* ----------------------------------------------------------------
     P11 · KLAVYE
     "/" arama kutusuna geçer. Kutudayken ↑ ↓ görünür satırlarda
     gezer, Enter sohbeti açar, Esc aramayı siler.
     ---------------------------------------------------------------- */
  function gorunurSatirlar() {
    return [...document.querySelectorAll('#pa-liste .pa-sohbet')].filter((s) => s.offsetParent !== null);
  }

  function odakGoster() {
    const satirlar = gorunurSatirlar();
    satirlar.forEach((s, i) => s.classList.toggle('pa-odak', i === odak));
    if (odak >= 0 && satirlar[odak]) satirlar[odak].scrollIntoView({ block: 'nearest' });
  }

  function aramaTusu(e) {
    const satirlar = gorunurSatirlar();
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      if (!satirlar.length) return;
      const adim = e.key === 'ArrowDown' ? 1 : -1;
      odak = odak < 0 ? (adim > 0 ? 0 : satirlar.length - 1)
        : (odak + adim + satirlar.length) % satirlar.length;
      odakGoster();
    } else if (e.key === 'Enter') {
      e.preventDefault();
      const s = satirlar[odak >= 0 ? odak : 0];
      if (s) sohbeteGit(s.getAttribute('href'));
    } else if (e.key === 'Escape') {
      e.preventDefault();
      if (arama) {
        arama = '';
        e.target.value = '';
        odak = -1;
        listeCiz();
      } else {
        e.target.blur();
      }
    }
  }

  function yaziAlaniMi(el) {
    if (!el) return false;
    const t = el.tagName;
    return t === 'INPUT' || t === 'TEXTAREA' || t === 'SELECT' || el.isContentEditable;
  }

  document.addEventListener('keydown', (e) => {
    if (e.key !== '/' || e.ctrlKey || e.metaKey || e.altKey) return;
    if (yaziAlaniMi(document.activeElement)) return;
    const girdi = document.getElementById('pa-ara-girdi');
    if (!girdi || girdi.offsetParent === null) return;
    e.preventDefault();
    girdi.focus();
    girdi.select();
  }, true);

  /* ----------------------------------------------------------------
     P16 · ANAHTARI KUR VE GÖRÜNÜMÜ UYGULA
     Yer: kenar çubuğunda yalnız "Code" yazan düğüm (Claude / Code
     geçişinin yanı). Bulunamazsa anahtar sohbet listesinin üstüne
     konur. "Code" bir düğmenin ya da bağlantının içindeyse anahtar
     onun içine değil yanına girer.
     ---------------------------------------------------------------- */
  function anahtarYeri() {
    const kenar = document.querySelector(S.kenar);
    if (!kenar) return null;
    const yuru = document.createTreeWalker(kenar, NodeFilter.SHOW_TEXT);
    for (let n = yuru.nextNode(); n; n = yuru.nextNode()) {
      const e = n.parentElement;
      if (n.data.trim() === 'Code' && e && !e.closest('#pa-panel, #pa-anahtar, ' + S.baglanti)) {
        return e.closest('button, a') || e;
      }
    }
    return null;
  }

  function anahtarKur() {
    if (document.getElementById('pa-anahtar')) return;
    const yer = anahtarYeri();
    const cipa = cipaBul();
    if (!yer && !cipa) return;
    bicimKur();
    const k = ogeYap('span', 'pa-anahtar' + (yer ? '' : ' pa-anahtar-blok'));
    k.id = 'pa-anahtar';
    k.setAttribute('role', 'group');
    k.title = 'Sohbet listesi: claude.ai\'nin kendi listesi ya da Proje Ağacı';
    for (const [kod, metin] of [['orijinal', 'Orijinal'], ['agac', 'Ağaç']]) {
      const d = ogeYap('button', 'pa-anahtar-d', metin);
      d.type = 'button';
      d.dataset.kod = kod;
      d.dataset.secili = gorunum === kod ? '1' : '0';
      d.addEventListener('click', (e) => {
        e.preventDefault();
        e.stopPropagation();
        gorunumSec(kod);
      });
      k.appendChild(d);
    }
    if (yer) yer.after(k);
    else cipa.parentElement.insertBefore(k, cipa);
  }

  function gorunumSec(kod) {
    gorunum = kod;
    try {
      GM_setValue(GORUNUM_ANAHTAR, kod);
    } catch (e) {
      /* oturum içinde sürer */
    }
    document.querySelectorAll('#pa-anahtar .pa-anahtar-d').forEach((d) => {
      d.dataset.secili = d.dataset.kod === kod ? '1' : '0';
    });
    if (kod === 'agac') kur(true);
    else orijinalGoster();
  }

  function orijinalGoster() {
    const panel = document.getElementById('pa-panel');
    if (panel) panel.style.display = 'none';
    const cipa = cipaBul();
    if (cipa) cipa.style.display = '';
  }

  /* ----------------------------------------------------------------
     KUR · özgün listeyi gizle, panelin yerine koy
     Sol listeden kaybolan bir sohbet arşivlenmiş olabilir; o zaman
     arşiv yeniden okunur.
     ---------------------------------------------------------------- */
  function kur(zorla) {
    anahtarKur();
    if (gorunum === 'orijinal') {
      orijinalGoster();
      return true;
    }
    const cipa = cipaBul();
    if (!cipa) return false;
    const yeni = sohbetleriTopla();
    if (!yeni.length) return false;

    const eski = document.getElementById('pa-panel');
    if (eski && !zorla) return true;

    const onceki = new Set(acikKayitlar.map((k) => k.yol));
    const simdiki = new Set(yeni.map((k) => k.yol));
    const kaybolan = [...onceki].some((y) => !simdiki.has(y));
    acikKayitlar = yeni;

    const girdiOdakta = document.activeElement && document.activeElement.id === 'pa-ara-girdi';
    if (eski) eski.remove();

    bicimKur();
    const panel = panelCiz();
    cipa.parentElement.insertBefore(panel, cipa);
    cipa.style.display = 'none';
    sonYol = location.pathname;
    listeCiz();
    if (girdiOdakta) {
      const g = document.getElementById('pa-ara-girdi');
      g.focus();
      g.setSelectionRange(g.value.length, g.value.length);
    }
    if (arsiv.durum === 'bekliyor' || (kaybolan && arsiv.durum !== 'yukleniyor')) arsivYukle();
    return true;
  }

  /* ----------------------------------------------------------------
     YENİDEN ÇİZME GEREKİYOR MU
     claude.ai tek sayfa uygulamasıdır: başka sohbete geçilince sol
     menü yeniden kurulur. Panel React'in sildiği düğümle gidebilir,
     gizlenen çıpanın yerine görünür yeni bir çıpa gelebilir, yol
     değişebilir ya da sol listedeki sohbetler değişebilir (yeni,
     silinen, arşivlenen, adı değişen). Hepsi ayrı ayrı sınanır.
     ---------------------------------------------------------------- */
  function listeImzasi(kayitlar) {
    return kayitlar.map((k) => k.yol + '\u0001' + k.ad).join('\u0002');
  }

  function yenidenGerekli() {
    if (!document.getElementById('pa-anahtar') && (anahtarYeri() || cipaBul())) return true;
    if (gorunum === 'orijinal') {
      const c = cipaBul();
      return !!(c && c.style.display === 'none');
    }
    const panel = document.getElementById('pa-panel');
    if (!panel) return true;
    const cipa = cipaBul();
    if (!cipa) return false;
    if (cipa.style.display !== 'none') return true;
    if (location.pathname !== sonYol) return true;
    if (listeImzasi(sohbetleriTopla()) !== listeImzasi(acikKayitlar)) return true;
    return false;
  }

  /* ----------------------------------------------------------------
     SAYFA GEÇ YÜKLENİYOR · kenar çubuğu değişince yeniden kur
     Gözcü belgenin gövdesini izler, çünkü React kenar çubuğunu baştan
     kurarsa eski düğüme bağlı gözcü sağır kalır. Yalnız kenar
     çubuğunun içindeki veya kenar çubuğunu getiren değişiklik sayılır;
     sohbet akışı sayılmaz. Yol değişimi ayrıca saniyede bir sınanır.
     ---------------------------------------------------------------- */
  function kenarDegisti(r) {
    const h = r.target;
    if (h.closest && h.closest('#pa-panel')) return false;
    const kenar = document.querySelector(S.kenar);
    if (kenar && kenar.contains(h)) return true;
    const dugumler = [...r.addedNodes, ...r.removedNodes];
    return dugumler.some((n) => n.nodeType === 1 && (n.matches(S.kenar) || n.querySelector(S.kenar)));
  }

  function izle() {
    let bekleyen = null;
    const sina = () => {
      bekleyen = null;
      if (yenidenGerekli()) kur(true);
    };
    const gozcu = new MutationObserver((kayitlar) => {
      if (bekleyen || !kayitlar.some(kenarDegisti)) return;
      bekleyen = setTimeout(sina, 300);
    });
    gozcu.observe(document.body, { childList: true, subtree: true });
    setInterval(() => {
      if (!bekleyen && location.pathname !== sonYol) sina();
    }, 1000);
  }

  listeUygula(GM_getValue(LISTE_ANAHTAR, null));
  kur(true);
  izle();
  ortamIzle();
  listeCek(() => kur(true));
  console.log('[Proje Ağacı] ' + SURUM + ' yüklendi');
})();
