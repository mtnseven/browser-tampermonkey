// ==UserScript==
// @name         Mesaj Katla
// @namespace    metin-mesaj-katla
// @version      0.2.0
// @description  claude.ai sohbet mesajlarını (ekli fotoğraf ve araç blokları dahil) açılır-kapanır karta çevirir; ⇊ hepsini aç, ⇈ hepsini kapat, 👁3 son 3 mesaj açık
// @match        https://claude.ai/*
// @run-at       document-idle
// @noframes
// @updateURL    https://raw.githubusercontent.com/mtnseven/browser-tampermonkey/main/mesaj-katla.user.js
// @downloadURL  https://raw.githubusercontent.com/mtnseven/browser-tampermonkey/main/mesaj-katla.user.js
// @grant        none
// ==/UserScript==

(function () {
  'use strict';

  const SURUM = '0.2.0';

  /* ================================================================
     M1 · AYAR
     Mesaj seçicileri claude.ai sayfasından (Site Tema ve Web Ajanı
     kayıtları). Sayfa değişirse yalnız bu blok güncellenir.
     ================================================================ */
  const SECICI = '[data-testid="user-message"], .font-claude-response, [data-testid="assistant-message"]';
  const ACIK_KALAN = 3;                 // K3: son kaç mesaj açık kalır
  const BASLIK_UZUNLUK = 90;            // kart başlığında ilk satırın en çok karakteri
  const AYAR_ANAHTAR = 'mesaj-katla.oto';

  let oto = localStorage.getItem(AYAR_ANAHTAR) !== '0';   // K3 varsayılan açık
  let elle = new WeakMap();             // Metin'in tek tek açtığı/kapattığı mesaj → true/false (açık mı)

  /* ================================================================
     M2 · STİL
     ================================================================ */
  const stil = document.createElement('style');
  stil.textContent = `
    .mk-baslik { display:flex; gap:.5em; align-items:baseline; cursor:pointer; user-select:none;
      font: 12px/1.5 system-ui, sans-serif; opacity:.75; padding:2px 6px; margin:2px 0;
      border-left:3px solid currentColor; border-radius:3px; }
    .mk-baslik:hover { opacity:1; background:rgba(127,127,127,.12); }
    .mk-baslik .mk-ok { width:1em; flex:none; }
    .mk-baslik .mk-no { font-weight:600; flex:none; }
    .mk-baslik .mk-metin { white-space:nowrap; overflow:hidden; text-overflow:ellipsis; }
    .mk-kapali { display:none !important; }
    /* 0.2.0: panel yazma kutusunun alt satırında, model düğmesinin solunda; bulunamazsa üstte ortada */
    #mk-panel { display:inline-flex; gap:2px; align-items:center; margin-right:6px; flex:none; }
    #mk-panel.mk-yuzen { position:fixed; top:6px; left:50%; transform:translateX(-50%); z-index:2147483000;
      background:rgba(30,30,30,.85); border-radius:8px; padding:1px 3px; }
    #mk-panel button { font: 17px/1 system-ui, sans-serif; min-width:28px; height:28px; padding:0 4px; border-radius:6px;
      cursor:pointer; border:0; background:transparent; color:inherit; opacity:.8; }
    #mk-panel button:hover { opacity:1; background:rgba(127,127,127,.18); }
    #mk-panel button[data-is="oto"] { font-size:14px; }
    #mk-panel button[data-is="oto"] b { font-size:12px; font-weight:700; margin-left:1px; }
    #mk-panel button[aria-pressed="false"] { opacity:.35; }
  `;
  document.head.appendChild(stil);

  /* ================================================================
     M3 · TUR (K1)
     0.2.0: kart birimi mesaj gövdesi değil mesaj turudur. Bütün mesajların
     en yakın ortak atası konuşma listesidir; listenin her çocuğu bir tur
     parçasıdır. Sen mesajı yeni tur başlatır; aradaki parçalar (cevap
     parçaları, araç blokları, ekli fotoğraf) önceki tura katılır. Böylece
     ekli fotoğraf da katlanır, bir cevap da tek kart sayılır (0.1.0'da bir
     cevap birkaç parça sayılıyor, Oto 3 yalnız son cevabı açık bırakıyordu).
     İlk mesajdan önceki ve son mesajdan sonraki çocuklara (yazma kutusu)
     dokunulmaz. Gerçek DOM'da doğrulanmadı.
     ================================================================ */
  function mesajlar() {
    const hepsi = Array.from(document.querySelectorAll(SECICI));
    // iç içe eşleşmede (assistant-message içinde font-claude-response) dıştaki kalır
    return hepsi.filter(el => !hepsi.some(d => d !== el && d.contains(el)));
  }
  function ortakAta(m) {
    if (!m.length) return null;
    let a = m[0].parentElement;
    while (a && !m.every(el => a.contains(el))) a = a.parentElement;
    // tek mesajda ortak ata mesajın kendi kabı olur; turu bir üst düzeyde ara
    if (a && m.length === 1) { let k = m[0]; while (k.parentElement && k.parentElement !== document.body && k.parentElement.children.length < 2) k = k.parentElement; a = k.parentElement; }
    return a;
  }
  const senMi = el => !!(el.matches('[data-testid="user-message"]') || el.querySelector('[data-testid="user-message"]'));
  const yazmaKutusu = el => !!el.querySelector('textarea, [contenteditable="true"], input[type="file"]');
  function turlar() {
    const m = mesajlar();
    const liste = ortakAta(m);
    if (!liste) return [];
    const cocuk = Array.from(liste.children).filter(c => !c.classList.contains('mk-baslik') && c.id !== 'mk-panel');
    const mesajli = cocuk.map(c => m.some(el => c === el || c.contains(el)));
    const ilk = mesajli.indexOf(true), sonI = mesajli.lastIndexOf(true);
    if (ilk < 0) return [];
    const t = [];
    for (let i = ilk; i <= sonI; i++) {
      const c = cocuk[i];
      if (yazmaKutusu(c)) continue;
      const sen = mesajli[i] && senMi(c);
      const onceki = t[t.length - 1];
      if (!onceki || sen || (onceki.sen && mesajli[i])) t.push({ sen, parcalar: [c], mesaj: m.find(el => c === el || c.contains(el)) });
      else { onceki.parcalar.push(c); if (!onceki.mesaj) onceki.mesaj = m.find(el => c === el || c.contains(el)); }
    }
    return t;
  }
  function ilkSatir(el) {
    const t = el ? (el.innerText || el.textContent || '').split('\n').map(s => s.trim()).find(s => s) : '';
    if (!t) return '…';
    return t.length > BASLIK_UZUNLUK ? t.slice(0, BASLIK_UZUNLUK - 1) + '…' : t;
  }
  function acikMi(tur) { return !tur.parcalar[0].classList.contains('mk-kapali'); }
  function ayarla(tur, acik) {
    tur.parcalar.forEach(p => p.classList.toggle('mk-kapali', !acik));
    const b = tur.parcalar[0].__mkBaslik;
    if (b) { b.querySelector('.mk-ok').textContent = acik ? '▾' : '▸'; b.setAttribute('aria-expanded', String(acik)); }
  }
  let sonTurlar = [];
  function baslikKur(tur) {
    const el = tur.parcalar[0];
    let b = el.__mkBaslik;
    if (b && b.isConnected && b.nextElementSibling === el) return b;
    b = document.createElement('div');
    b.className = 'mk-baslik';
    b.setAttribute('role', 'button');
    b.innerHTML = '<span class="mk-ok">▾</span><span class="mk-no"></span><span class="mk-metin"></span>';
    b.addEventListener('click', e => {
      e.preventDefault(); e.stopPropagation();
      const t = sonTurlar.find(x => x.parcalar[0] === el); if (!t) return;
      const yeni = !acikMi(t); elle.set(el, yeni); ayarla(t, yeni);
    });
    el.parentNode.insertBefore(b, el);
    el.__mkBaslik = b;
    return b;
  }

  /* ================================================================
     M4 · TARAMA (K1 + K3)
     Sayfa değişince başlıklar yenilenir. K3: yeni tur gelince son
     ACIK_KALAN turdan öncekiler kapanır; Metin'in elle seçtiği tura
     dokunulmaz. Turdan düşen parça (ör. yeniden çizim) açılır.
     ================================================================ */
  let sonSayi = 0;
  function tara() {
    const t = turlar();
    const yeniParca = new Set(t.flatMap(x => x.parcalar));
    sonTurlar.forEach(x => x.parcalar.forEach(p => { if (!yeniParca.has(p)) p.classList.remove('mk-kapali'); }));
    t.forEach((tur, i) => {
      const b = baslikKur(tur);
      b.querySelector('.mk-no').textContent = '#' + (i + 1) + ' · ' + (tur.sen ? 'Sen' : 'Claude');
      b.querySelector('.mk-metin').textContent = ilkSatir(tur.mesaj);
      b.title = 'Mesaj ' + (i + 1) + '/' + t.length + ' · aç/kapat';
    });
    // tura başı olmaktan çıkan parçanın eski başlığı kalkar
    document.querySelectorAll('.mk-baslik').forEach(b => {
      const n = b.nextElementSibling;
      if (!n || n.__mkBaslik !== b || !t.some(x => x.parcalar[0] === n)) b.remove();
    });
    if (oto && t.length !== sonSayi) {
      t.forEach((tur, i) => {
        if (elle.has(tur.parcalar[0])) return;
        ayarla(tur, i >= t.length - ACIK_KALAN);
      });
    }
    // yeni katılan parça turun durumunu alır (turun ilk parçası esastır)
    t.forEach(tur => ayarla(tur, acikMi(tur)));
    sonTurlar = t;
    sonSayi = t.length;
    panelYerlestir();
  }
  let bekleyen = 0;
  function zamanla() { if (!bekleyen) bekleyen = setTimeout(() => { bekleyen = 0; tara(); }, 250); }
  new MutationObserver(kayitlar => {
    // yalnız kendi başlıklarımızdan gelen değişiklik tarama tetiklemez
    if (kayitlar.every(k => k.target.closest && k.target.closest('.mk-baslik, #mk-panel'))) return;
    zamanla();
  }).observe(document.body, { childList: true, subtree: true, characterData: true });

  /* ================================================================
     M5 · PANEL (K2 + K3 düğmesi)
     0.2.0: ⇊ hepsini aç, ⇈ hepsini kapat, 👁3 son 3 mesaj açık (soluk:
     kapalı). Yeri yazma kutusunun alt satırı, model düğmesinin (Opus 5.5
     Yüksek) solu: sayfa kayınca yer değiştirmez, sağ çekmeceye binmez.
     Model düğmesi bulunmazsa üstte ortada küçük şerit.
     ================================================================ */
  // Hepsi düğmesi tek tek seçimleri sıfırlar; sonraki yeni mesajda K3 yine çalışır.
  function tumu(acik) { elle = new WeakMap(); turlar().forEach(t => ayarla(t, acik)); }
  const panel = document.createElement('div');
  panel.id = 'mk-panel';
  panel.innerHTML = '<button data-is="ac" title="Hepsini aç">⇊</button>' +
                    '<button data-is="kapat" title="Hepsini kapat">⇈</button>' +
                    '<button data-is="oto" title="Otomatik: son ' + ACIK_KALAN + ' mesaj açık, öncekiler kapanır (tık: aç / kapat)">👁<b>' + ACIK_KALAN + '</b></button>';
  panel.title = 'Mesaj Katla ' + SURUM;
  panel.addEventListener('click', e => {
    const d = e.target.closest('button'); if (!d) return;
    e.preventDefault(); e.stopPropagation();
    if (d.dataset.is === 'ac') tumu(true);
    if (d.dataset.is === 'kapat') tumu(false);
    if (d.dataset.is === 'oto') {
      oto = !oto; localStorage.setItem(AYAR_ANAHTAR, oto ? '1' : '0');
      d.setAttribute('aria-pressed', String(oto));
      // açılınca hemen uygulanır: elle seçimler sıfırlanır, son 3 açık kalır
      if (oto) { elle = new WeakMap(); sonSayi = -1; tara(); }
    }
  });
  panel.querySelector('[data-is="oto"]').setAttribute('aria-pressed', String(oto));
  const MODEL_METIN = /^(Claude\s+)?(Opus|Sonnet|Haiku|Fable)\b/i;
  function modelDugmesi() {
    return Array.from(document.querySelectorAll('button')).find(b => !panel.contains(b) && b.offsetParent !== null && MODEL_METIN.test((b.textContent || '').trim()));
  }
  function panelYerlestir() {
    const m = modelDugmesi();
    if (m && m.parentNode) {
      if (panel.nextElementSibling !== m) { panel.classList.remove('mk-yuzen'); m.parentNode.insertBefore(panel, m); }
    } else if (!panel.isConnected || !panel.classList.contains('mk-yuzen')) {
      panel.classList.add('mk-yuzen'); document.body.appendChild(panel);
    }
  }

  tara();
})();
