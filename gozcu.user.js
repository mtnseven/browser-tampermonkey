// ==UserScript==
// @name         Gözcü
// @namespace    metin-gozcu
// @version      0.1.1
// @description  claude.ai sayfasından Claude'un ihtiyaç duyduğu yapı bilgisini (öğe, üst zincir, hesaplanmış stil, öğeye değen tema kuralları) toplar ve VPS'teki eşitleme kapısına gönderir. Üç düğme: Topla (kod blokları, üst çubuk başlığı, açık menüler), Dokun (sonraki dokunulan öğe), 5 sn (kapanan menüler için). Gizli değer, form girdisi ve mesaj metninin tamamı gönderilmez.
// @match        https://claude.ai/*
// @include      https://esitle.*/*
// @run-at       document-idle
// @noframes
// @updateURL    https://raw.githubusercontent.com/mtnseven/browser-tampermonkey/main/gozcu.user.js
// @downloadURL  https://raw.githubusercontent.com/mtnseven/browser-tampermonkey/main/gozcu.user.js
// @grant        GM_getValue
// @grant        GM_setValue
// @grant        GM_xmlhttpRequest
// @grant        GM_setClipboard
// @connect      *
// ==/UserScript==

(function () {
  'use strict';
  const SURUM = '0.1.1';
  const ADRES = 'gozcu:adres';

  /* ----------------------------------------------------------------
     KAPI SAYFASI · eşitleme kapısının sayfası (https://esitle.<alan>/)
     bir kez açılınca gönderim adresi saklanır: <köken>/v1/gozcu.
     Kapı programı adı bilinmeyen kaydı da saklar (PUT /v1/<ad>);
     sunucu güncellemesi gerekmez. Kayıtlar /srv/esitle/gozcu/.
     ---------------------------------------------------------------- */
  if (location.hostname !== 'claude.ai') {
    if (!/^https:$/.test(location.protocol) && location.hostname !== '127.0.0.1') return;
    const adres = location.origin + '/v1/gozcu';
    GM_setValue(ADRES, adres);
    const p = document.createElement('p');
    p.id = 'gozcu-durum';
    p.className = 'kutu';
    p.textContent = 'Gözcü bağlandı. claude.ai\'de 👁 düğmesiyle toplanan bilgi buraya gelir.';
    (document.querySelector('main') || document.body).append(p);
    return;
  }

  /* ----------------------------------------------------------------
     TOPLAMA
     ---------------------------------------------------------------- */
  const STIL = ['display', 'position', 'z-index', 'background-color', 'background-image', 'color', 'opacity',
    'white-space', 'overflow', 'overflow-x', 'text-overflow', 'width', 'max-width', 'min-width', 'height',
    'flex', 'flex-shrink', 'flex-direction', 'font-size', 'line-height', '-webkit-line-clamp', 'border-color', 'padding'];
  const OZNITELIK = /^(id|class|role|title|href|data-[\w-]+|aria-[\w-]+|type|placeholder)$/;
  const kisa = (t, n) => (t || '').replace(/\s+/g, ' ').trim().slice(0, n);

  function kart(el) {
    const cs = getComputedStyle(el);
    const r = el.getBoundingClientRect();
    const oz = {};
    for (const a of el.attributes) if (OZNITELIK.test(a.name)) oz[a.name] = kisa(a.value, 200);
    const stil = {};
    for (const s of STIL) {
      const v = cs.getPropertyValue(s);
      if (v && v !== 'none' && v !== 'normal' && v !== 'auto' && v !== 'rgba(0, 0, 0, 0)') stil[s] = kisa(v, 160);
    }
    return {
      etiket: el.tagName.toLowerCase(), oz, stil,
      kutu: [Math.round(r.left), Math.round(r.top), Math.round(r.width), Math.round(r.height)],
      metin: kisa(el.childElementCount ? '' : el.textContent, 80),
      kurallar: temaKurallari(el)
    };
  }

  // Öğeye değen, sayfaya betiklerin eklediği <style> kuralları (Site Tema vb.); sitenin kendi
  // dosya kuralları sayılmaz (çok büyük). Seçici ve ilk 300 karakter.
  let betikStilleri = null;
  function stilleriTopla() {
    betikStilleri = [];
    for (const ss of document.styleSheets) {
      const sahip = ss.ownerNode;
      if (!sahip || sahip.tagName !== 'STYLE' || ss.href) continue;
      const ad = sahip.id || sahip.className || '';
      if (!ad || /^(_|css-|sc-)/.test(ad)) continue;
      let kurallar;
      try { kurallar = ss.cssRules; } catch (e) { continue; }
      for (const k of kurallar) if (k.selectorText) betikStilleri.push({ kaynak: String(ad).slice(0, 40), secici: k.selectorText, govde: k.style.cssText });
    }
  }
  function temaKurallari(el) {
    if (!betikStilleri) stilleriTopla();
    const c = [];
    for (const k of betikStilleri) {
      let tut = false;
      try { tut = el.matches(k.secici); } catch (e) { tut = false; }
      if (tut) c.push(k.kaynak + ' | ' + kisa(k.secici, 200) + ' { ' + kisa(k.govde, 300) + ' }');
      if (c.length >= 12) break;
    }
    return c;
  }

  function zincir(el, n) {
    const z = [];
    for (let e = el.parentElement; e && e !== document.documentElement && z.length < n; e = e.parentElement) z.push(kart(e));
    return z;
  }
  function altlar(el, n) {
    return [...el.querySelectorAll('*')].filter((x) => !(x.closest('svg') && x.tagName.toLowerCase() !== 'svg')).slice(0, n).map(kart);
  }
  // outerHTML: svg çizimleri, uzun metin ve form değerleri ayıklanır
  function html(el, sinir) {
    const k = el.cloneNode(true);
    for (const s of k.querySelectorAll('svg')) s.innerHTML = '';
    for (const i of k.querySelectorAll('input, textarea')) { i.removeAttribute('value'); i.textContent = ''; }
    const yuru = (d) => {
      for (const c of [...d.childNodes]) {
        if (c.nodeType === 3) { if (c.textContent.length > 60) c.textContent = c.textContent.slice(0, 60) + '…'; } else if (c.nodeType === 1) yuru(c);
      }
    };
    yuru(k);
    const t = k.outerHTML;
    return t.length > sinir ? t.slice(0, sinir) + '<!-- kesildi -->' : t;
  }
  function hedef(ad, el, yukari = 4, altKok = el) {
    let kap = el;
    for (let i = 0; i < yukari && kap.parentElement && kap.parentElement !== document.body; i++) kap = kap.parentElement;
    return { ad, oge: kart(el), zincir: zincir(el, 12), altlar: altlar(altKok, 60), html: html(kap, 40000) };
  }

  // Kod blokları: ilk üç <pre>; alt öğeler kopyalama düğmesini de taşıyan en yakın kaptan
  // (düğme <pre>'nin içinde değil, kardeşi olabilir; en çok 4 basamak yukarı)
  function kodBloklari() {
    // /code'da kod bloğu pre değil .epitaxy-codeblock içinde diffs-container (0.1.1)
    return [...document.querySelectorAll('.epitaxy-codeblock, pre:not(.epitaxy-codeblock pre)')].slice(0, 3).map((p, i) => {
      let kap = p;
      for (let n = 0; n < 4 && kap.parentElement && kap.parentElement !== document.body; n++) {
        kap = kap.parentElement;
        if (kap.querySelector('button')) break;
      }
      return hedef('kod_blogu_' + (i + 1), p, 4, kap);
    });
  }
  // Üst çubuk başlığı: ekranın üst 90 px'inde, metni sohbet adı biçiminde (°) ya da en uzun metinli öğe
  function ustCubuk() {
    const aday = [...document.querySelectorAll('body *')].filter((e) => {
      if (e.closest('#gozcu')) return false;
      const r = e.getBoundingClientRect();
      return r.top >= 0 && r.top < 90 && r.height > 0 && r.height < 80 && !e.childElementCount && e.textContent.trim().length > 3;
    });
    const sec = aday.find((e) => /°/.test(e.textContent)) || aday.sort((a, b) => b.textContent.length - a.textContent.length)[0];
    const sonuc = [];
    if (sec) sonuc.push(hedef('ust_cubuk_basligi', sec, 5));
    const y = Math.min(30, innerHeight / 2);
    for (const x of [0.3, 0.5]) {
      const e = document.elementFromPoint(innerWidth * x, y);
      if (e && !e.closest('#gozcu')) sonuc.push({ ad: 'ust_cubuk_nokta_' + x, oge: kart(e), zincir: zincir(e, 10) });
    }
    return sonuc;
  }
  // Açık menü ve pencereler (ortam seçici, Diğer alt menüsü, izin kutusu)
  function acikMenuler() {
    return [...document.querySelectorAll('[role="menu"], [role="listbox"], [role="dialog"], [role="alertdialog"], [data-radix-popper-content-wrapper]')]
      // Kapalı kenar çekmecesi de role=dialog taşır: inert ya da ekran dışındakiler alınmaz (0.1.1)
      .filter((e) => {
        if (e.closest('#gozcu') || e.closest('[inert]')) return false;
        const k = e.getBoundingClientRect();
        return k.height > 0 && k.right > 0 && k.left < innerWidth;
      })
      .slice(0, 6).map((e, i) => hedef('acik_' + (e.getAttribute('role') || 'popper') + '_' + (i + 1), e, 1));
  }

  function ortam() {
    return {
      surum: SURUM, adres: location.pathname, zaman: new Date().toISOString(),
      ekran: [innerWidth, innerHeight, devicePixelRatio], ua: navigator.userAgent.slice(0, 160)
    };
  }

  /* ----------------------------------------------------------------
     GÖNDERİM · kapı adresi yoksa panoya kopyalanır
     ---------------------------------------------------------------- */
  function istek(yontem, url, govde) {
    return new Promise((coz, red) => GM_xmlhttpRequest({
      method: yontem, url, data: govde, timeout: 15000,
      headers: govde ? { 'Content-Type': 'application/json' } : {},
      onload: (r) => coz(r), onerror: () => red(new Error('ağ')), ontimeout: () => red(new Error('zaman aşımı'))
    }));
  }
  async function gonder(tur, hedefler) {
    betikStilleri = null;
    const kayit = { tur, ortam: ortam(), hedefler };
    const metin = JSON.stringify(kayit);
    const kb = Math.round(metin.length / 1024);
    const adres = GM_getValue(ADRES, '');
    if (!adres) {
      GM_setClipboard(metin);
      return durum('Kapı adresi yok: panoya kopyalandı (' + kb + ' KB). Kapı sayfasını bir kez açarsan doğrudan gider.', true);
    }
    durum('Gönderiliyor… ' + kb + ' KB');
    try {
      for (let deneme = 0; deneme < 3; deneme++) {
        const g = await istek('GET', adres);
        let taban = 0;
        try { taban = JSON.parse(g.responseText).surum || 0; } catch (e) {
          if (g.status !== 404) throw new Error('giriş gerekiyor (kapı sayfasını aç)');
        }
        const p = await istek('PUT', adres, JSON.stringify({ taban, cihaz: cihazAdi(), kayitlar: { son: kayit } }));
        if (p.status === 200) return durum('Gönderildi ✓ ' + kb + ' KB · ' + tur + ' · ' + new Date().toLocaleTimeString('tr-TR').slice(0, 5));
        if (p.status !== 409) throw new Error('sunucu ' + p.status);
      }
      throw new Error('çakışma');
    } catch (e) {
      GM_setClipboard(metin);
      durum('Gönderilemedi (' + e.message + '); panoya kopyalandı.', true);
    }
  }
  function cihazAdi() {
    return (/Android|iPhone/i.test(navigator.userAgent) ? 'Telefon' : 'Bilgisayar') + ' · ' + innerWidth + 'px';
  }

  /* ----------------------------------------------------------------
     ARAYÜZ · sol altta 👁; açılınca üç düğme ve durum satırı
     ---------------------------------------------------------------- */
  const kok = document.createElement('div');
  kok.id = 'gozcu';
  kok.innerHTML = `<style>
#gozcu { position: fixed; left: 8px; bottom: 76px; z-index: 2147483646; font: 14px/1.4 system-ui, sans-serif; color: #e6edf3; }
#gozcu .g-ac { width: 38px; height: 38px; border-radius: 50%; border: 1px solid #30363d; background: #161b22; font-size: 18px; cursor: pointer; }
#gozcu .g-panel { display: none; position: absolute; left: 0; bottom: 46px; width: min(300px, 86vw); padding: 10px; border: 1px solid #30363d; border-radius: 10px; background: #0d1117; box-shadow: 0 6px 24px #000a; }
#gozcu.acik .g-panel { display: block; }
#gozcu .g-dugmeler { display: flex; gap: 6px; }
#gozcu .g-dugmeler button { flex: 1; padding: 9px 4px; border: 1px solid #30363d; border-radius: 8px; background: #21262d; color: #e6edf3; font: inherit; cursor: pointer; }
#gozcu .g-durum { margin-top: 8px; font-size: 13px; color: #8b949e; word-break: break-word; }
#gozcu .g-durum.hata { color: #f0883e; }
.gozcu-hedef { outline: 2px dashed #f0883e !important; outline-offset: 2px; }
</style>
<button class="g-ac" title="Gözcü ${SURUM}">👁</button>
<div class="g-panel">
  <div class="g-dugmeler"><button data-is="topla">Topla</button><button data-is="dokun">Dokun</button><button data-is="bekle">5 sn</button></div>
  <div class="g-durum">Topla: kod blokları, üst çubuk, açık menüler. Dokun: sonra dokunduğun öğe. 5 sn: menüyü açman için süre.</div>
</div>`;
  document.body.append(kok);
  const durumEl = kok.querySelector('.g-durum');
  function durum(t, hata) { durumEl.textContent = t; durumEl.classList.toggle('hata', !!hata); }
  kok.querySelector('.g-ac').addEventListener('click', () => kok.classList.toggle('acik'));

  function topla() {
    gonder('topla', [...kodBloklari(), ...ustCubuk(), ...acikMenuler()]);
  }
  function dokun() {
    durum('Şimdi incelenecek öğeye dokun (bu dokunuş sayfada iş yapmaz).');
    kok.classList.remove('acik');
    const yakala = (e) => {
      if (e.target.closest && e.target.closest('#gozcu')) return;
      e.preventDefault(); e.stopPropagation(); e.stopImmediatePropagation();
      document.removeEventListener('click', yakala, true);
      document.removeEventListener('pointerdown', dur, true);
      const el = e.target;
      el.classList.add('gozcu-hedef');
      setTimeout(() => el.classList.remove('gozcu-hedef'), 1500);
      kok.classList.add('acik');
      gonder('dokun', [hedef('dokunulan', el, 3), ...acikMenuler()]);
    };
    const dur = (e) => { if (!(e.target.closest && e.target.closest('#gozcu'))) e.stopPropagation(); };
    document.addEventListener('pointerdown', dur, true);
    document.addEventListener('click', yakala, true);
  }
  function bekle() {
    let n = 5;
    kok.classList.remove('acik');
    const t = setInterval(() => {
      n--;
      durum('Menüyü aç: ' + n + ' sn');
      if (n > 0) return;
      clearInterval(t);
      kok.classList.add('acik');
      gonder('5sn', [...acikMenuler(), ...ustCubuk()]);
    }, 1000);
    durum('Menüyü aç: 5 sn');
  }
  kok.querySelector('.g-dugmeler').addEventListener('click', (e) => {
    const is = e.target.dataset && e.target.dataset.is;
    if (is === 'topla') topla(); else if (is === 'dokun') dokun(); else if (is === 'bekle') bekle();
  });
  console.log('[Gözcü] ' + SURUM + ' yüklendi');
})();
