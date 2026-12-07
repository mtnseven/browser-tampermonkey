#!/usr/bin/env python3
# Proje Ağacı sahte sayfa testi (0.4.0; 0.9.0 kapıdan liste): istasyonlu adlar, tarih, görünüm anahtarı, + ve ortam seçici.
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
const OG = (ad, sec, ek) => `<div role="menuitemradio" aria-checked="${sec}" data-ad="${ad}"><div><span>${ad}</span><span class="sr">yıldızla</span>${ek||''}</div><div class="alt">${ad==='archive-merkez'?'LAPTOP-X':'v2202505270000000000'} · Claude Code 2.1.336</div></div>`;
document.getElementById('ortam-d').onclick = () => {
  document.getElementById('menu').innerHTML = `<div class="dis" style="display:flex;flex-direction:column"><div class="ara"><input placeholder="Ortamlarda arayın"></div><div class="kok" style="display:flex;flex-direction:column;overflow:hidden;height:220px">
  <div class="yerel">Yerel</div><div role="separator"></div>
  <div role="group"><div>Bulut</div>${OG('Otomatik','false')}${OG('Default','false')}</div><div role="separator"></div>
  <div role="group"><div>Remote Control</div>${OG('archive-tampermonkey','true')}${OG('archive-merkez','false')}${OG('archive-araba-alimi','false','<span>çevrimdışı</span>')}${OG('archive-yabanci','false')}<div role="menuitem" aria-haspopup="menu" aria-expanded="false" id="diger"><span>Diğer</span><span>2</span></div></div>
  <div class="yeni">Yeni ortam</div></div></div>`;
  document.querySelectorAll('[role=menuitemradio]').forEach(o => o.onclick = () => { window.__secilen = o.dataset.ad; document.getElementById('menu').innerHTML = ''; });
};
document.addEventListener('click', e => {
  if (!e.target.closest || !e.target.closest('#diger') || document.getElementById('alt')) return;
  const alt = document.createElement('div'); alt.id = 'alt'; alt.setAttribute('role', 'menu');
  alt.innerHTML = '<div>projeler</div>' + OG('archive-spor-saglik','false','<span>çevrimdışı</span>') + OG('archive-vps-ana-yonetim','false','<span>0 çalışıyor</span>');
  alt.querySelectorAll('[role=menuitemradio]').forEach(o => o.onclick = () => { window.__secilen = o.dataset.ad; alt.remove(); document.getElementById('menu').innerHTML = ''; });
  alt.addEventListener('keydown', e => { if (e.key === 'ArrowLeft') alt.remove(); });
  document.body.appendChild(alt);
}, true);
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
    k('secici: istasyon ve proje emojisi', s3.evaluate("document.querySelector('[data-ad=\"archive-merkez\"] .pa-o-on').textContent") == '💻 °💠' and s3.evaluate("document.querySelector('[data-ad=\"archive-tampermonkey\"] .pa-o-on').textContent") == '📲 °🐒')
    k('secici: makine satiri gizli, tek satir', not gor('[data-ad=archive-tampermonkey] .alt'))
    k('secici: bulut, yerel, yabanci gizli', not gor('[data-ad=Default]') and not gor('.yerel') and not gor('[data-ad=archive-yabanci]') and gor('[data-ad=archive-tampermonkey]'))
    k('secici: kapali katta', not gor('[data-ad=archive-araba-alimi]') and '(' in s3.evaluate("document.querySelector('.pa-o-kat[data-kat=kapali]').textContent"))
    s3.wait_for_timeout(1200)
    k('diger: tetikleyici gizli, alt menu kapandi', not gor('#diger') and not s3.evaluate("!!document.getElementById('alt')"))
    k('diger: ici ana listede', gor('.pa-o-sanal[data-pa-ad=archive-vps-ana-yonetim]') and '0 çalışıyor' in s3.evaluate("document.querySelector('.pa-o-sanal[data-pa-ad=archive-vps-ana-yonetim]').textContent"))
    k('diger: cevrimdisi kapali katta', not gor('.pa-o-sanal[data-pa-ad=archive-spor-saglik]'))
    k('vps klasorleri: menude olmayanlar kapali katta', s3.evaluate("!!document.querySelector('.pa-o-sanal[data-pa-ad=archive-fabrika]')") and not gor('.pa-o-sanal[data-pa-ad=archive-fabrika]'))
    s3.click('.pa-o-kat[data-kat=kapali]'); s3.wait_for_timeout(200)
    k('kapali kati acilinca hepsi gorunur', gor('.pa-o-sanal[data-pa-ad=archive-fabrika]') and gor('.pa-o-sanal[data-pa-ad=archive-spor-saglik]') and gor('[data-ad=archive-araba-alimi]'))
    s3.screenshot(path=sys.argv[2].replace('.png', '_kapali.png'))
    s3.click('.pa-o-sanal[data-pa-ad=archive-vps-ana-yonetim]'); s3.wait_for_timeout(1500)
    k('diger icindeki ortam secildi', s3.evaluate("window.__secilen") == 'archive-vps-ana-yonetim')
    s3.evaluate("document.getElementById('ortam-d').click()"); s3.wait_for_timeout(1200)
    s3.click('.pa-o-sanal[data-pa-ad=archive-fabrika]'); s3.wait_for_timeout(300)
    k('menude olmayan proje: kapali uyarisi', 'Fabrika sunucuda kapalı' in s3.evaluate("(document.getElementById('pa-bildiri')||{}).textContent"))
    s3.click('.pa-o-kat[data-kat=bulut]'); s3.wait_for_timeout(200)
    k('secici: bulut kati acilir', gor('[data-ad=Default]') and gor('.yeni'))
    ust = lambda sec: s3.evaluate(f"document.querySelector('{sec}').getBoundingClientRect().top")
    k('bulut ve yerel en altta', ust('[data-ad=Default]') > ust('[data-ad=archive-tampermonkey]') and ust('.yerel') > ust('[data-ad=archive-tampermonkey]'))
    k('bulut ogeleri kucuk', s3.evaluate("getComputedStyle(document.querySelector('[data-ad=Default]')).fontSize") == '13px')
    k('arama kutusu en altta', ust('input[placeholder="Ortamlarda arayın"]') >= s3.evaluate("document.querySelector('.kok').getBoundingClientRect().bottom") - 1)
    k('ayraclar gizli', not gor('[role=separator]'))
    k('ogeler ust uste binmiyor', s3.evaluate("(() => { const r = [...document.querySelectorAll('[role=menuitemradio], .pa-o-sanal, .pa-o-kat')].filter(x => x.offsetParent).map(x => x.getBoundingClientRect()).sort((a, b) => a.top - b.top); return r.every((x, i) => !i || x.top >= r[i-1].bottom - 1); })()"))
    s3.screenshot(path=sys.argv[2])
    # 0.9.0 · liste kapıdan: gerçek esitle_sunucu.py, sahte ~/projeler
    import os, subprocess, tempfile, time, urllib.request, urllib.error
    kok = tempfile.mkdtemp(prefix='pa_projeler_')
    for d in ['archive-ortak', 'archive-fabrika', 'archive-kitap', 'archive-roman', 'archive-tampon', 'archive-tampermonkey']: os.makedirs(os.path.join(kok, d))
    for d in ['archive-fabrika', 'archive-kitap', 'archive-roman', 'archive-tampermonkey']: open(os.path.join(kok, d, 'CLAUDE.md'), 'w').close()
    open(os.path.join(kok, 'archive-ortak', 'Harita_projeler.md'), 'w', encoding='utf-8').write(
        '## D · PROJELER (repolu)\n\n| Claude.Web | Claude.Code.Vps | Ana repo | Emoji |\n|---|---|---|---|\n'
        '| Fabrika | code.Fabrika | archive-fabrika | 🏭 |\n| Tampermonkey | code.Tampermonkey | archive-tampermonkey | 🐒 |\n| Kitap | code.Kitap | archive-kitap | 📖 |\n\n'
        '## F · PROJELER (yalnız Claude.Web)\n\n- 📚 Claude-Arşiv — https://claude.ai/project/x\n\n## G · NEREDE\n')
    PORT = 3917
    sunucu = os.path.join(os.path.dirname(os.path.abspath(sys.argv[1])), 'site-tema-kaynak', 'esitle_sunucu.py')
    sur = subprocess.Popen([sys.executable, '-I', sunucu, '--port', str(PORT), '--kok', tempfile.mkdtemp(), '--projeler', kok]); time.sleep(0.8)
    try:
        j = json.loads(urllib.request.urlopen(f'http://127.0.0.1:{PORT}/v1/projeler').read())
        ad = {x['ad']: x for x in j['projeler']}
        k('sunucu: harita + klasor birlesti', ad.get('Kitap', {}).get('emoji') == '📖' and ad.get('Roman', {}).get('vps') is True and ad.get('Roman', {}).get('emoji') == '' and ad.get('Claude-Arşiv', {}).get('vps') is False and 'Tampon' not in ad and 'Ortak' not in ad)
        try:
            urllib.request.urlopen(urllib.request.Request(f'http://127.0.0.1:{PORT}/v1/projeler', data=b'{"taban":0,"kayitlar":{}}', method='PUT')); kod = 200
        except urllib.error.HTTPError as e: kod = e.code
        k('sunucu: projeler yalniz okunur', kod == 405)
        c4 = b.new_context(); c4.add_init_script(SHIM.replace("window.fetch = () => Promise.reject(new Error('yok'));", ''))
        kapi = c4.new_page(); kapi.goto(f'http://127.0.0.1:{PORT}/'); kapi.add_script_tag(content=betik); kapi.wait_for_timeout(600)
        k('kapi: baglandi, sayi yazildi', 'bağlandı: 5 proje' in kapi.evaluate("document.getElementById('proje-agaci-durum').textContent"))
        depo = kapi.evaluate("__d")
        k('kapi: adres saklandi', depo.get('projeler:adres') == f'http://127.0.0.1:{PORT}/v1/projeler')
        depo.pop('projeler:liste', None)  # claude.ai tarafı listeyi kendisi çeksin
        c5 = b.new_context()
        c5.expose_function('__gmxhr', lambda url: (lambda r: {'status': 200, 'responseText': r})(urllib.request.urlopen(url).read().decode('utf-8')))
        c5.add_init_script("if (!localStorage.getItem('__d')) localStorage.setItem('__d', " + json.dumps(json.dumps(depo)) + ");")
        c5.add_init_script(SHIM + "\nwindow.GM_xmlhttpRequest = o => __gmxhr(o.url).then(r => o.onload(r)).catch(() => o.onerror && o.onerror());")
        HTML2 = HTML.replace('</div></div></div></div><main>', f'<div class="hit-row"><a href="/code/session_k"><span class="dframe-fade-label">📲 °📖 {bugun} |Bolum_1</span></a></div></div></div></div></div><main>', 1)
        c5.route('http://ornek.test/**', lambda r: r.fulfill(body=HTML2, content_type='text/html; charset=utf-8'))
        s5 = c5.new_page(); s5.goto('http://ornek.test/code/session_0'); s5.add_script_tag(content=betik); s5.wait_for_timeout(900)
        s5.evaluate("document.querySelector('#pa-anahtar [data-kod=agac]') && document.querySelector('#pa-anahtar [data-kod=agac]').click()"); s5.wait_for_timeout(300)
        kl5 = s5.evaluate("[...document.querySelectorAll('#pa-liste > .pa-klasor')].map(x => x.querySelector('.pa-klasor-ad').textContent)")
        print('   ', kl5)
        k('yeni proje betik guncellenmeden klasor oldu', '📖 Kitap' in kl5)
        k('liste cihazda saklandi', s5.evaluate("!!(__d['projeler:liste'] && __d['projeler:liste'].projeler.length === 5)"))
        s5.evaluate("document.getElementById('ortam-d').click()"); s5.wait_for_timeout(500)
        k('secici: yeni klasorler sunucuda kapali satiri', s5.evaluate("!!document.querySelector('.pa-o-sanal[data-pa-ad=archive-kitap]')") and s5.evaluate("document.querySelector('.pa-o-sanal[data-pa-ad=archive-roman] .pa-o-on').textContent") == '📲 °❔')
        k('secici: listede olmayan eski klasor yok', not s5.evaluate("!!document.querySelector('.pa-o-sanal[data-pa-ad=archive-iptv]')"))
    finally:
        sur.terminate()
    s6 = c5.new_page(); s6.goto('http://ornek.test/code/session_0'); s6.add_script_tag(content=betik); s6.wait_for_timeout(900)
    k('sunucu kapaliyken saklanan liste gecerli', '📖 Kitap' in s6.evaluate("[...document.querySelectorAll('#pa-liste > .pa-klasor')].map(x => x.querySelector('.pa-klasor-ad').textContent)"))
    b.close()
print('SONUC:', sum(sonuc.values()), '/', len(sonuc))
