#!/usr/bin/env python3
# Gözcü 0.1.0 testi: gerçek esitle_sunucu.py, kapı sayfası, sahte claude.ai sayfası (kod bloğu, üst çubuk, menü).
# Kullanım: ~/.venv-goruntu/bin/python -I dene.py ../../gozcu.user.js
import json, os, subprocess, sys, tempfile, time, urllib.request
from playwright.sync_api import sync_playwright
betik = open(sys.argv[1], encoding='utf-8').read()
PORT = 3919
kok = tempfile.mkdtemp(prefix='gozcu_test_')
sunucu = os.path.join(os.path.dirname(os.path.abspath(sys.argv[1])), 'site-tema-kaynak', 'esitle_sunucu.py')
sur = subprocess.Popen([sys.executable, '-I', sunucu, '--port', str(PORT), '--kok', kok]); time.sleep(0.8)
SAYFA = '''<!doctype html><html><head><meta charset="utf-8"><style id="site-tema-stil">.epitaxy-codeblock [data-cds-part="paint"] { background-color: #1f4f8f !important; }</style></head><body>
<header style="height:50px;display:flex"><button>≡</button><div class="baslik-kap" style="overflow:hidden;white-space:nowrap;text-overflow:ellipsis;max-width:120px"><span class="baslik">📲 °🐒 261204 |Proje_agaci:ortam_secici |Site_tema</span></div></header>
<main style="margin-top:40px"><div class="epitaxy-codeblock" style="background:#222"><button data-cds="Button"><span data-cds-part="paint"></span><svg><path d="M0 0L10 10"/></svg></button><pre class="code-block__code" style="background:#111">echo gizli_olmayan_bir_komut_ama_uzun_bir_satir_ki_kesilsin_mi_gorelim_bakalim_evet</pre></div>
<div class="epitaxy-codeblock" id="kod2"><div class="epitaxy-fence"><diffs-container style="display:block;height:40px;background:#191919"></diffs-container></div><button data-cds="Button" aria-label="Kodu kopyala">⧉</button></div>
<div role="dialog" id="kapali-cekmece" inert style="position:fixed;left:-384px;top:0;width:384px;height:300px">kapalı kenar çubuğu</div>
<div role="menu" style="position:fixed;top:200px;left:20px"><div role="menuitemradio">archive-merkez</div><input value="aranan_metin"></div>
<p id="hedef">Dokunulacak paragraf</p></main></body></html>'''
SHIM = """window.__d = JSON.parse(localStorage.getItem('__d') || '{}');
window.GM_getValue = (k, v) => k in __d ? __d[k] : v; window.GM_setValue = (k, v) => { __d[k] = v; localStorage.setItem('__d', JSON.stringify(__d)); };
window.__pano = null; window.GM_setClipboard = (t) => { window.__pano = t; };
window.GM_xmlhttpRequest = o => __istek(o.method, o.url, o.data || null).then(r => o.onload(r)).catch(() => o.onerror && o.onerror());"""
def istek(yontem, url, govde):
    r = urllib.request.Request(url, method=yontem, data=govde.encode() if govde else None, headers={'Content-Type': 'application/json'} if govde else {})
    try:
        y = urllib.request.urlopen(r); return {'status': y.status, 'responseText': y.read().decode()}
    except urllib.error.HTTPError as e:
        return {'status': e.code, 'responseText': e.read().decode()}
sonuc = {}
def k(ad, x): sonuc[ad] = bool(x); print(('TAMAM ' if x else 'HATA  ') + ad)
try:
    with sync_playwright() as p:
        b = p.chromium.launch(); c = b.new_context(viewport={'width': 400, 'height': 800})
        c.expose_function('__istek', istek); c.add_init_script(SHIM)
        c.route('https://claude.ai/**', lambda r: r.fulfill(body=SAYFA, content_type='text/html; charset=utf-8'))
        # adres yokken: panoya
        s0 = c.new_page(); s0.goto('https://claude.ai/code/x'); s0.add_script_tag(content=betik); s0.wait_for_timeout(300)
        s0.click('#gozcu .g-ac'); s0.click('[data-is=topla]'); s0.wait_for_timeout(500)
        k('adres yokken panoya kopyalandi', 'panoya' in s0.inner_text('.g-durum') and s0.evaluate('!!window.__pano'))
        # kapı sayfası (localStorage köken başına: depo elle taşınır)
        g = c.new_page(); g.goto(f'http://127.0.0.1:{PORT}/'); g.add_script_tag(content=betik); g.wait_for_timeout(300)
        k('kapi: baglandi yazisi', 'Gözcü bağlandı' in g.inner_text('#gozcu-durum'))
        adres = g.evaluate("__d['gozcu:adres']"); k('kapi: adres', adres == f'http://127.0.0.1:{PORT}/v1/gozcu')
        c2 = b.new_context(viewport={'width': 400, 'height': 800}); c2.expose_function('__istek', istek)
        c2.add_init_script("localStorage.setItem('__d', " + json.dumps(json.dumps({'gozcu:adres': adres})) + ");"); c2.add_init_script(SHIM)
        c2.route('https://claude.ai/**', lambda r: r.fulfill(body=SAYFA, content_type='text/html; charset=utf-8'))
        s = c2.new_page(); s.goto('https://claude.ai/code/x'); s.add_script_tag(content=betik); s.wait_for_timeout(300)
        s.click('#gozcu .g-ac'); s.click('[data-is=topla]'); s.wait_for_timeout(1200)
        k('topla: gonderildi', 'Gönderildi' in s.inner_text('.g-durum'))
        j = json.load(open(os.path.join(kok, 'gozcu.json'), encoding='utf-8'))['kayitlar']['son']
        ad = {h['ad']: h for h in j['hedefler']}
        k('kod blogu: kopyalama dugmesi alt ogelerde', any(a['oz'].get('data-cds') == 'Button' for a in ad['kod_blogu_1']['altlar']))
        k('kod blogu: tema kurali paint katmaninda goruldu', any('site-tema-stil' in r for a in ad['kod_blogu_1']['altlar'] for r in a['kurallar']))
        k('kod blogu: hedef epitaxy-codeblock', 'epitaxy-codeblock' in ad['kod_blogu_1']['oge']['oz'].get('class', ''))
        k('kod blogu: pre olmayan /code blogu da toplandi', ad.get('kod_blogu_2', {}).get('oge', {}).get('oz', {}).get('id') == 'kod2')
        k('menu: inert ve ekran disi cekmece alinmadi', not any(h['oge']['oz'].get('id') == 'kapali-cekmece' for h in j['hedefler']))
        k('kod blogu: html svg cizimi ve uzun metin ayiklandi', 'M0 0' not in ad['kod_blogu_1']['html'] and '…' in ad['kod_blogu_1']['html'])
        k('ust cubuk: baslik ve tasma stili', ad['ust_cubuk_basligi']['oge']['metin'].startswith('📲 °🐒') and any(z['stil'].get('text-overflow') == 'ellipsis' for z in ad['ust_cubuk_basligi']['zincir']))
        k('menu: acik menu toplandi, girdi degeri yok', 'acik_menu_1' in ad and 'aranan_metin' not in ad['acik_menu_1']['html'])
        # dokun
        s.click('[data-is=dokun]'); s.click('#hedef'); s.wait_for_timeout(1200)
        j2 = json.load(open(os.path.join(kok, 'gozcu.json'), encoding='utf-8'))
        k('dokun: ikinci surum, dokunulan oge', j2['surum'] == 2 and j2['kayitlar']['son']['hedefler'][0]['oge']['oz'].get('id') == 'hedef')
        k('gecmis: iki surum saklandi', len(os.listdir(os.path.join(kok, 'gozcu'))) == 2)
        s.screenshot(path='/tmp/gozcu_test.png')
        b.close()
finally:
    sur.terminate()
print('SONUC:', sum(sonuc.values()), '/', len(sonuc))
