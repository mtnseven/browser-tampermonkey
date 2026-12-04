#!/usr/bin/env python3
# Site Tema 2.11.0 eşitleme testi (elle çek / yükle): gerçek esitle_sunucu.py + iki tarayıcı bağlamı (iki cihaz).
# Kullanım (test klasöründe sayfa sunucusu açıkken):
#   python3 -m http.server 8766 --bind 127.0.0.1 &
#   ~/.venv-goruntu/bin/python -I esitle_dene.py ../../site-tema.user.js http://127.0.0.1:8766/
import json, os, subprocess, sys, tempfile, time, urllib.request, urllib.error
from playwright.sync_api import sync_playwright

BETIK, KOK = sys.argv[1], sys.argv[2].rstrip('/') + '/'
betik = open(BETIK, encoding='utf-8').read()
SUNUCU_PORT = 3916
SUNUCU = f'http://127.0.0.1:{SUNUCU_PORT}'
veri = tempfile.mkdtemp(prefix='esitle_test_')
surec = subprocess.Popen([sys.executable, '-I', os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'esitle_sunucu.py'),
                          '--port', str(SUNUCU_PORT), '--kok', veri])
time.sleep(0.8)

# Cihazın GM deposu bağlamın localStorage'ında durur (iki bağlam = iki cihaz)
SHIM = """
window.__ST_SITE = 'claude.ai';
window.__depo = JSON.parse(localStorage.getItem('__depo') || '{"paletSecili":"G\\u00f6z"}');
window.GM_getValue = (k, v) => k in __depo ? JSON.parse(JSON.stringify(__depo[k])) : v;
window.GM_setValue = (k, v) => { __depo[k] = JSON.parse(JSON.stringify(v)); localStorage.setItem('__depo', JSON.stringify(__depo)); };
window.__menu = {}; window.GM_registerMenuCommand = (ad, f) => { __menu[ad] = f; };
window.GM_listValues = () => Object.keys(__depo);
window.GM_addValueChangeListener = () => {};
window.GM_setClipboard = () => {};
window.GM_xmlhttpRequest = o => { __gmxhr(o.method || 'GET', o.url, o.data || null)
  .then(r => r.hata ? o.onerror && o.onerror() : o.onload && o.onload(r)).catch(() => o.onerror && o.onerror()); };
"""
sonuc = {}
def kontrol(ad, kosul):
    sonuc[ad] = bool(kosul)
    print(('TAMAM ' if kosul else 'HATA  ') + ad)

def sunucu_oku():
    try:
        return json.loads(urllib.request.urlopen(SUNUCU + '/v1/site-tema').read())
    except urllib.error.HTTPError:
        return {'surum': 0}

def gmxhr_yap(girisli):
    def gmxhr(yontem, url, govde):
        if not url.startswith(KOK + 'v1/'):
            return {'hata': 'dis'}
        if not girisli:  # tinyauth giriş sayfasına yönlenmiş gibi
            return {'status': 200, 'responseText': '<html>giris</html>', 'finalUrl': 'https://auth.example/login'}
        istek = urllib.request.Request(SUNUCU + '/' + url[len(KOK):], method=yontem,
                                       data=govde.encode('utf-8') if govde else None,
                                       headers={'Content-Type': 'application/json'} if govde else {})
        try:
            r = urllib.request.urlopen(istek); kod, metin = r.status, r.read().decode('utf-8')
        except urllib.error.HTTPError as h:
            kod, metin = h.code, h.read().decode('utf-8')
        return {'status': kod, 'responseText': metin, 'finalUrl': url}
    return gmxhr

def kapi(route):
    route.fulfill(body=urllib.request.urlopen(SUNUCU + '/').read(), content_type='text/html; charset=utf-8')

def cihaz(b, girisli=True, tohum=None):
    c = b.new_context(viewport={'width': 1200, 'height': 700})
    c.expose_function('__gmxhr', gmxhr_yap(girisli))
    c.add_init_script((f"if (!localStorage.getItem('__depo')) localStorage.setItem('__depo', {json.dumps(json.dumps(tohum))});" if tohum else '') + SHIM + betik)
    c.route('**/kapi', kapi)
    return c

def ac(c, yol, bekle=600):
    s = c.new_page(); s.on('dialog', lambda d: d.accept()); s.goto(KOK + yol); s.wait_for_timeout(bekle)
    return s

def depo(s):
    return s.evaluate('JSON.parse(localStorage.getItem("__depo"))')

def css(s, sec, oz):
    return s.evaluate(f"getComputedStyle(document.querySelector({json.dumps(sec)}))[{json.dumps(oz)}]")

K = "document.querySelector('st-kok').shadowRoot"
def esitleme_ac(s):
    if not s.evaluate("document.documentElement.classList.contains('st-acik')"):
        s.keyboard.press('Control+Shift+Y'); s.wait_for_timeout(150)
    if not s.evaluate(f"!!{K}.querySelector('.acilir.acik .menu-sekme')"):
        s.evaluate(f"[...{K}.querySelectorAll('.cubuk button')].find(b=>b.textContent==='☰').click()"); s.wait_for_timeout(100)
    s.evaluate(f"[...{K}.querySelectorAll('.menu-sekme button')].find(b=>b.dataset.sekme==='esitleme').click()"); s.wait_for_timeout(700)

def kart_dugme(s, tema, metin, bekle=900):
    s.evaluate(f"""[...{K}.querySelectorAll('.es-kart')].find(k=>k.querySelector('.es-ad').textContent==={json.dumps(tema)})
      .querySelectorAll('button').forEach(b=>{{ if (b.textContent.includes({json.dumps(metin)})) b.click(); }})"""); s.wait_for_timeout(bekle)

def oge_tikla(s, metin, bekle=900):
    s.evaluate(f"[...{K}.querySelectorAll('.acilir button')].find(b=>b.textContent.includes({json.dumps(metin)})).click()"); s.wait_for_timeout(bekle)

def zemin(d, tema):
    return (d.get('claude.ai:kullanici') or {}).get('temalar', {}).get(tema, {}).get('nesneler', {}).get('dugmeler', {}).get('zemin')

try:
    with sync_playwright() as p:
        b = p.chromium.launch()
        # 1 · PC bağlanır: hiçbir şey gitmez
        pc = cihaz(b, tohum={'paletSecili': 'Göz', 'esitle:cihaz': 'Ev bilgisayarı', 'claude.ai:kullanici': {'temalar': {'Göz': {'nesneler': {'dugmeler': {'zemin': '#102030'}}}, 'Ev': {'nesneler': {'dugmeler': {'zemin': '#aa0000'}}}}}})
        k1 = ac(pc, 'kapi', 1500)
        kontrol('baglanmak hicbir sey gondermedi', sunucu_oku().get('surum', 0) == 0)
        kontrol('kapi adresi meta etiketinden ogrenildi', depo(k1).get('esitle:adres') == KOK + 'v1/site-tema')
        kontrol('betikte kapi adresi yok', 'esitle:adres' in betik and '//esitle.' not in betik)
        # 2 · PC yalnız Göz'ü yükler
        p2 = ac(pc, 'yeni_dom.html', 800); esitleme_ac(p2)
        kart_dugme(p2, 'Göz', 'Yükle')
        s2 = sunucu_oku()
        kontrol('tek tema yuklendi', s2.get('surum') == 1 and zemin(s2['kayitlar'], 'Göz') == '#102030' and zemin(s2['kayitlar'], 'Ev') is None)
        kontrol('kim yukledi kaydi', s2['kayitlar'].get('_kaynak', {}).get('Göz', {}).get('cihaz') == 'Ev bilgisayarı' and s2.get('cihaz') == 'Ev bilgisayarı')
        # 3 · Tablet: kendi Göz'ü farklı; bağlanır, değişiklik yapar → sunucuya kendiliğinden gitmez
        tab = cihaz(b, tohum={'paletSecili': 'Göz', 'esitle:cihaz': 'Tablet', 'claude.ai:kullanici': {'temalar': {'Göz': {'nesneler': {'dugmeler': {'zemin': '#00ff00'}}}}}})
        ac(tab, 'kapi', 1200)
        t3 = ac(tab, 'yeni_dom.html', 800)
        t3.evaluate("__menu['Tema: Kağıt (açık)']()"); t3.wait_for_timeout(5200)
        kontrol('degisiklik kendiliginden gitmedi', sunucu_oku().get('surum') == 1)
        kontrol('tablet kendiliginden cekmedi', zemin(depo(t3), 'Göz') == '#00ff00')
        # 4 · Tablet kartında fark ve kaynak görünür; Göz'ü çeker
        esitleme_ac(t3)
        metin = t3.evaluate(f"[...{K}.querySelectorAll('.es-kart')].map(k=>k.textContent).join('|')")
        kontrol('kartta fark ve kaynak', 'farklı' in metin and 'Ev bilgisayarı' in metin)
        if os.environ.get('ES_RESIM'): t3.screenshot(path=os.environ['ES_RESIM'])
        kart_dugme(t3, 'Göz', 'Çek')
        kontrol('tema cekildi', zemin(depo(t3), 'Göz') == '#102030')
        kontrol('cekmeden once yedek', zemin((depo(t3).get('esitle:onceki') or {}).get('kayitlar', {}), 'Göz') == '#00ff00')
        # 5 · Geri al yalnız bu cihaz
        esitleme_ac(t3); oge_tikla(t3, 'Geri al')
        kontrol('geri al calisti, sunucuya gitmedi', zemin(depo(t3), 'Göz') == '#00ff00' and sunucu_oku().get('surum') == 1)
        # 6 · Hepsini yükle → sürüm 2; geçmişten 1. sürüm çekilir
        esitleme_ac(t3); oge_tikla(t3, 'Hepsini yükle')
        kontrol('hepsini yukle', sunucu_oku().get('surum') == 2 and sunucu_oku().get('cihaz') == 'Tablet')
        g = json.loads(urllib.request.urlopen(SUNUCU + '/v1/site-tema/gecmis').read())
        kontrol('gecmis listesi', [x['surum'] for x in g] == [2, 1] and g[1]['cihaz'] == 'Ev bilgisayarı')
        esitleme_ac(t3); oge_tikla(t3, '1. sürüm')
        kontrol('gecmisten surum cekildi', zemin(depo(t3), 'Göz') == '#102030')
        # 7 · Girişsiz cihaz: durum "giriş"
        gs = cihaz(b, girisli=False)
        g7 = ac(gs, 'kapi', 1200); g7b = ac(gs, 'yeni_dom.html', 800); esitleme_ac(g7b)
        kontrol('girissiz cihazda giris gerekiyor', 'Giriş gerekiyor' in g7b.evaluate(f"{K}.querySelector('.acilir').textContent"))
        # 8 · Eşitlemesiz cihaz hiç istek atmaz
        bos = cihaz(b)
        s8 = ac(bos, 'yeni_dom.html', 2000)
        kontrol('esitleme kapaliyken istek yok', 'esitle:surum' not in depo(s8) and sunucu_oku().get('surum') == 2)
        b.close()
finally:
    surec.terminate()

print('SONUC:', sum(sonuc.values()), '/', len(sonuc))
