#!/usr/bin/env python3
# Site Tema 2.8.0 eşitleme testi: gerçek esitle_sunucu.py + iki tarayıcı bağlamı (iki cihaz).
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

try:
    with sync_playwright() as p:
        b = p.chromium.launch()
        # 1 · PC: kendi teması var, kapıyı açar; sunucu boş → PC'nin temaları gider
        pc = cihaz(b, tohum={'paletSecili': 'Göz', 'claude.ai:kullanici': {'temalar': {'Göz': {'nesneler': {'dugmeler': {'zemin': '#102030'}}}}}})
        k1 = ac(pc, 'kapi', 1500)
        s1 = sunucu_oku()
        kontrol('ilk cihaz katildi, temalari sunucuya gitti', s1.get('surum') == 1 and 'claude.ai:kullanici' in s1.get('kayitlar', {}))
        kontrol('kapi sayfasinda durum yazildi', 'eşitleme açık' in k1.inner_text('#site-tema-durum'))
        kontrol('kapi adresi meta etiketinden ogrenildi', depo(k1).get('esitle:adres') == KOK + 'v1/site-tema')
        kontrol('betikte kapi adresi yok', 'esitle:adres' in betik and '//esitle.' not in betik)
        # 2 · Telefon: boş cihaz, kapıyı açar → sorusuz sunucudakini alır
        tel = cihaz(b)
        ac(tel, 'kapi', 1500)
        kontrol('ikinci cihaz sunucudaki temayi aldi', (depo(tel.pages[0]).get('claude.ai:kullanici') or {}).get('temalar', {}).get('Göz', {}).get('nesneler', {}).get('dugmeler', {}).get('zemin') == '#102030')
        t2 = ac(tel, 'yeni_dom.html', 800)
        kontrol('ikinci cihazda sayfa gelen temayla boyandi', css(t2, '#izin-boya', 'backgroundColor') == 'rgb(16, 32, 48)')
        # 3 · Telefonda tema değişir → birkaç saniye sonra sunucuya gider
        t2.evaluate("__menu['Tema: Kağıt (açık)']()"); t2.wait_for_timeout(5200)
        s3 = sunucu_oku()
        kontrol('degisiklik kendiliginden sunucuya gitti', s3.get('surum') == 2 and s3['kayitlar'].get('paletSecili') == 'Kağıt (açık)' and s3.get('cihaz', '').startswith('Bilgisayar'))
        # 4 · PC'de sayfa açılınca telefonun değişikliği gelir, yenilemeden boyanır
        p4 = ac(pc, 'yeni_dom.html', 2600)
        kontrol('ilk cihaz yeni surumu aldi', depo(p4).get('paletSecili') == 'Kağıt (açık)' and depo(p4).get('esitle:surum') == 2)
        kontrol('ilk cihazda sayfa yenilemeden yeni temayla boyandi', css(p4, 'main', 'backgroundColor') == 'rgb(241, 236, 225)')
        kontrol('uzerine yazilan hal geri alinabilir', (depo(p4).get('esitle:onceki') or {}).get('kayitlar', {}).get('paletSecili') == 'Göz')
        # 5 · Çakışma: PC değişirken telefon da yazmış → PC'nin son değişikliği kazanır, sunucu eskisini saklar
        t2.evaluate("__menu['Tema: Göz']()"); t2.wait_for_timeout(5000)
        p4.evaluate("__menu['Tema: Orijinal']()"); p4.wait_for_timeout(5200)
        s5 = sunucu_oku()
        kontrol('cakismada son degisiklik kazandi', s5.get('surum') == 4 and s5['kayitlar'].get('paletSecili') == 'Orijinal')
        kontrol('sunucu eski surumleri sakladi', sorted(os.listdir(os.path.join(veri, 'site-tema')))[-1] == 'surum_000004.json')
        # 6 · Girişsiz cihaz: veri gitmez, durum "giriş gerekiyor"
        gs = cihaz(b, girisli=False)
        k6 = ac(gs, 'kapi', 1500)
        kontrol('girissiz cihazda giris gerekiyor yazdi', 'giriş' in k6.inner_text('#site-tema-durum') and sunucu_oku().get('surum') == 4)
        # 7 · Eşitlemesiz cihaz hiç istek atmaz
        bos = cihaz(b)
        s7 = ac(bos, 'yeni_dom.html', 2000)
        kontrol('esitleme kapaliyken istek yok', 'esitle:surum' not in depo(s7) and sunucu_oku().get('surum') == 4)
        b.close()
finally:
    surec.terminate()

print('SONUC:', sum(sonuc.values()), '/', len(sonuc))
