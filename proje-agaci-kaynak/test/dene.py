#!/usr/bin/env python3
# Proje Ağacı sahte sayfa testi (0.4.0): istasyonlu adlar, tarih, görünüm anahtarı, + ve ortam seçici.
# Kullanım: ~/.venv-goruntu/bin/python -I dene.py ../../proje-agaci.user.js /tmp/agac.png
import json, sys, datetime
from playwright.sync_api import sync_playwright
betik = open(sys.argv[1], encoding='utf-8').read()
g = datetime.date.today(); bugun = g.strftime('%y%m%d'); dun = (g - datetime.timedelta(days=1)).strftime('%y%m%d')
adlar = [f'📲 °💠 {bugun} |Başlık', f'🌐️ °🐒 {dun} |Proje_ağacı', f'🌐 °🐒 {bugun} |Oturum_adı', f'💻 °🐧 {bugun} |Yedek:prova', f'🧩 °🚙 {dun} |Araba', 'Proje Ağacı klasörleme ve "+" düğmesi', f'📲 °📦 {bugun} |Kutu']
satirlar = ''.join(f'<div class="hit-row"><a href="/code/session_{i}"><span class="dframe-fade-label">{a}</span></a></div>' for i, a in enumerate(adlar))
HTML = f'''<!doctype html><html><head><meta charset="utf-8"></head><body>
<div data-testid="sidebar"><div class="ust"><span class="etiket"><svg></svg>Code</span><button>💬</button><button>&lt;&gt;</button></div>
<div class="dframe-nav-scroll"><div class="df-session-list"><div class="df-recents-anchor">{satirlar}</div></div></div></div><main>x</main></body></html>'''
HTML = HTML.replace('<main>x</main>', '<main><button id="ortam-d" aria-haspopup="menu">archive-merkez</button><div id="menu"></div></main>' + r'''<script>
const OG = (ad, sec, ek) => `<div role="menuitemradio" aria-checked="${sec}" data-ad="${ad}"><span>${ad}</span><span class="sr">yıldızla</span>${ek||''}</div>`;
document.getElementById('ortam-d').onclick = () => {
  document.getElementById('menu').innerHTML = `<div class="kok"><div class="ara"><input placeholder="Ortamlarda arayın"></div>
  <div class="yerel">Yerel</div><div role="separator"></div>
  <div role="group"><div>Bulut</div>${OG('Otomatik','false')}${OG('Default','false')}</div><div role="separator"></div>
  <div role="group"><div>Remote Control</div>${OG('archive-tampermonkey','true')}${OG('archive-merkez','false')}${OG('archive-araba-alimi','false','<span>çevrimdışı</span>')}${OG('archive-yabanci','false')}</div>
  <div class="yeni">Yeni ortam</div></div>`;
  document.querySelectorAll('[role=menuitemradio]').forEach(o => o.onclick = () => { window.__secilen = o.dataset.ad; document.getElementById('menu').innerHTML = ''; });
};
</script>''')
SHIM = """window.__d = JSON.parse(localStorage.getItem('__d') || '{}');
window.GM_getValue = (k, v) => k in __d ? __d[k] : v; window.GM_setValue = (k, v) => { __d[k] = v; localStorage.setItem('__d', JSON.stringify(__d)); };
window.unsafeWindow = window; window.fetch = () => Promise.reject(new Error('yok'));"""
sonuc = {}
def k(ad, x): sonuc[ad] = bool(x); print(('TAMAM ' if x else 'HATA  ') + ad)
with sync_playwright() as p:
    b = p.chromium.launch(); c = b.new_context()
    c.route('http://ornek.test/**', lambda r: r.fulfill(body=HTML, content_type='text/html; charset=utf-8'))
    c.add_init_script(SHIM)
    s = c.new_page(); s.goto('http://ornek.test/code/session_0'); s.add_script_tag(content=betik); s.wait_for_timeout(400)
    kl = s.evaluate("[...document.querySelectorAll('#pa-liste > .pa-klasor')].map(x => x.querySelector('.pa-klasor-ad').textContent + ' ' + x.querySelector('.pa-sayi').textContent)")
    print('   ', kl)
    k('istasyonlu adlar proje klasorune dustu', '💠 Merkez (1)' in kl and '🐒 Tampermonkey (2)' in kl and '🐧 VPS-Ana-Yönetim (1)' in kl and '🚙 Araba-Alımı (1)' in kl and '📦 Android-Kutu (1)' in kl)
    k('projesiz yalniz emojisiz sohbet', '📂 Projesiz (1)' in kl)
    bg = s.evaluate("[...document.querySelectorAll('.pa-filtre')].map(x => x.textContent)")
    k('bugun filtresi tarihi okudu', any(x.startswith('Bugün') and x.endswith('4') for x in bg))
    s.evaluate("document.querySelectorAll('.pa-klasor-satir')[0].click()")
    on = s.evaluate("[...document.querySelectorAll('.pa-on')].map(x => x.textContent)")
    k('ad on parcasi istasyonla birlikte', any(x.startswith('📲 °💠 ') for x in on))
    k('anahtar Code yazisinin yaninda', s.evaluate("document.querySelector('.etiket').nextElementSibling.id") == 'pa-anahtar')
    s.click('#pa-anahtar [data-kod=orijinal]'); s.wait_for_timeout(200)
    k('orijinal: agac gizli, ozgun liste gorunur', s.evaluate("getComputedStyle(document.getElementById('pa-panel')).display") == 'none' and s.evaluate("document.querySelector('.df-recents-anchor').style.display") == '')
    s.wait_for_timeout(1300)
    k('orijinal konumda yeniden kurma dongusu yok', s.evaluate("getComputedStyle(document.getElementById('pa-panel')).display") == 'none')
    s2 = c.new_page(); s2.goto('http://ornek.test/code/session_0'); s2.add_script_tag(content=betik); s2.wait_for_timeout(400)
    k('konum hatirlandi (yeni sayfa orijinal acildi)', not s2.evaluate("!!document.getElementById('pa-panel')") and s2.evaluate("document.querySelector('#pa-anahtar [data-secili=\"1\"]').dataset.kod") == 'orijinal')
    s2.click('#pa-anahtar [data-kod=agac]'); s2.wait_for_timeout(300)
    k('agac: yenilemesiz geri geldi', s2.evaluate("!!document.getElementById('pa-panel') && getComputedStyle(document.getElementById('pa-panel')).display !== 'none'") and s2.evaluate("document.querySelector('.df-recents-anchor').style.display") == 'none')
    s2.screenshot(path=sys.argv[2])
    # 0.4.0 · + ve ortam seçici
    s3 = c.new_page(); s3.goto('http://ornek.test/code/session_0'); s3.add_script_tag(content=betik); s3.wait_for_timeout(400)
    s3.click('#pa-anahtar [data-kod=agac]'); s3.wait_for_timeout(300)
    artilar = s3.evaluate("[...document.querySelectorAll('#pa-liste > .pa-klasor')].map(x => x.querySelector('.pa-klasor-ad').textContent + ':' + !!x.querySelector(':scope > .pa-klasor-satir > .pa-arti'))")
    k('+ proje klasorunde var, projesizde yok', '🐒 Tampermonkey:true' in artilar and '📂 Projesiz:false' in artilar)
    k('ortam adi turkce harfsiz', 'archive-araba-alimi' in s3.evaluate("[...document.querySelectorAll('.pa-arti')].map(x => x.title).join(' ')"))
    s3.evaluate("[...document.querySelectorAll('.pa-klasor')].find(x => x.querySelector('.pa-klasor-ad').textContent === '💠 Merkez').querySelector('.pa-arti').click()"); s3.wait_for_timeout(2500)
    k('+ menuyu acti ve projenin ortamini secti', s3.evaluate("window.__secilen") == 'archive-merkez' and s3.evaluate("location.pathname") == '/code')
    s3.evaluate("[...document.querySelectorAll('.pa-klasor')].find(x => x.querySelector('.pa-klasor-ad').textContent === '🚙 Araba-Alımı').querySelector('.pa-arti').click()"); s3.wait_for_timeout(2500)
    k('kapali ortamda secim yok, uyari cikti', s3.evaluate("(document.getElementById('pa-bildiri')||{}).textContent") == 'Araba-Alımı sunucuda kapalı. Önce sunucu betiğinden (cihaz) aç.')
    s3.evaluate("document.getElementById('ortam-d').click()"); s3.wait_for_timeout(400)
    gor = lambda sec: s3.evaluate(f"(() => {{ const x = document.querySelector('{sec}'); return !!x && x.offsetParent !== null; }})()")
    k('secici: bilinen ortam emojili', s3.evaluate("document.querySelector('[data-ad=\"archive-merkez\"] .pa-o-on').textContent") == '💠')
    k('secici: bulut, yerel, yabanci gizli', not gor('[data-ad=Default]') and not gor('.yerel') and not gor('[data-ad=archive-yabanci]') and gor('[data-ad=archive-tampermonkey]'))
    k('secici: kapali katta', not gor('[data-ad=archive-araba-alimi]') and '(1)' in s3.evaluate("document.querySelector('.pa-o-kat[data-kat=kapali]').textContent"))
    s3.click('.pa-o-kat[data-kat=bulut]'); s3.wait_for_timeout(200)
    k('secici: bulut kati acilir', gor('[data-ad=Default]') and gor('.yeni'))
    s3.screenshot(path=sys.argv[2])
    b.close()
print('SONUC:', sum(sonuc.values()), '/', len(sonuc))
