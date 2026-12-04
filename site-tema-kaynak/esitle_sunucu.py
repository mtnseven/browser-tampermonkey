#!/usr/bin/env python3
# Site Tema eşitleme kapısı (2.8.0): temaların cihazlar arası tek kaydı.
# Yalnız 127.0.0.1'de dinler. Giriş denetimi önündeki ters vekilin işidir
# (ör. Caddy + forward_auth); bu program kimlik görmez, gizli değer tutmaz.
# Kullanım: esitle_sunucu.py --port 3006 --kok /srv/esitle
#
#   GET  /              kapı sayfası; Site Tema sayfadaki meta etiketinden
#                       kapı adresini öğrenir ve bu cihazda eşitlemeyi açar
#   GET  /v1/<ad>       son kayıt: {"surum", "zaman", "cihaz", "kayitlar"}; boşsa 404 {"surum": 0}
#   PUT  /v1/<ad>       {"taban", "cihaz", "kayitlar"}; taban son sürüm değilse 409 {"surum"}
#                       Her yazım <kok>/<ad>/surum_NNNNNN.json olarak da saklanır (son 500).
#   GET  /v1/<ad>/gecmis    saklanan sürümler, yeniden eskiye: [{"surum", "zaman", "cihaz"}] (2.11.0)
#   GET  /v1/<ad>/<n>       saklanan n. sürümün tamamı (2.11.0)
#   GET  /v1/projeler       Proje Ağacı 0.9.0 için proje listesi, yalnız okunur:
#                       {"zaman", "projeler": [{"emoji", "ad", "klasor", "vps"}]}
#                       Kaynak: --projeler klasöründe CLAUDE.md taşıyan alt klasörler ve
#                       archive-ortak/Harita_projeler.md D tablosu ile F listesi (emoji, ad).
#                       Haritada satırı olmayan yeni klasör emojisiz gelir.
import argparse, html, json, os, re, tempfile, threading, time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

AD = re.compile(r'^/v1/([a-z0-9-]{1,40})$')
AD_EK = re.compile(r'^/v1/([a-z0-9-]{1,40})/(gecmis|[0-9]{1,9})$')
SINIR = 25 * 1024 * 1024
TUT = 500
KILIT = threading.Lock()
KOK = '/srv/esitle'
OZET = {}  # ad -> (surum, zaman, cihaz); büyük dosya her istekte çözülmesin
PROJELER_KOK = '/home/claude/projeler'
HARITA = 'archive-ortak/Harita_projeler.md'
# D tablosu: | Claude.Web | code.X | archive-x | emoji |   F: - <emoji> <Ad> — https://claude.ai/project/...
D_SATIR = re.compile(r'^\|\s*([^|]+?)\s*\|\s*code\.([^|\s]+)\s*\|\s*(archive-[a-z0-9-]+)\s*\|\s*(\S+)\s*\|\s*$')
F_SATIR = re.compile(r'^- (\S+) (\S+) — https://claude\.ai/project/')

SAYFA = """<!doctype html>
<html lang="tr"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="site-tema-esitle" content="/v1/site-tema">
<meta name="proje-agaci-projeler" content="/v1/projeler">
<title>Tema eşitleme</title>
<style>
:root { color-scheme: dark; }
body { margin: 0; background: #0d1117; color: #c9d1d9; font: 17px/1.65 system-ui, sans-serif; }
main { max-width: 34rem; margin: 0 auto; padding: 28px 16px; }
h1 { font-size: 1.3rem; color: #e6edf3; margin: 0 0 18px; }
p { margin: 0 0 14px; }
.kutu { padding: 12px 14px; border: 1px solid #30363d; border-radius: 8px; background: #161b22; }
.soluk { color: #8b949e; font-size: .9rem; }
</style></head>
<body><main>
<h1>Site Tema · eşitleme kapısı</h1>
<p>Bu sayfa her cihazda bir kez açılır. Site Tema sayfayı görünce bu cihazda eşitlemeyi açar.</p>
<p class="kutu" id="site-tema-durum">Site Tema bu sayfayı henüz görmedi. Site Tema kurulu değilse ya da 2.8.0'dan eskiyse bu yazı değişmez.</p>
<p class="kutu" id="proje-agaci-durum">Proje Ağacı bu sayfayı henüz görmedi. Proje Ağacı kurulu değilse ya da 0.9.0'dan eskiyse bu yazı değişmez.</p>
<p class="soluk">Sunucudaki kayıt: {ozet}</p>
</main></body></html>
"""


def dosya(ad):
    return os.path.join(KOK, ad + '.json')


def ozet(ad):
    if ad in OZET:
        return OZET[ad]
    try:
        with open(dosya(ad), encoding='utf-8') as f:
            j = json.load(f)
        OZET[ad] = (int(j.get('surum', 0)), str(j.get('zaman', '')), str(j.get('cihaz', '')))
    except (OSError, ValueError):
        OZET[ad] = (0, '', '')
    return OZET[ad]


def projeler():
    """Proje listesi her istekte yeniden okunur: yeni klasör ve harita satırı hemen görünür."""
    tablo, sira = {}, []
    try:
        with open(os.path.join(PROJELER_KOK, HARITA), encoding='utf-8') as f:
            bolum = ''
            for satir in f:
                if satir.startswith('## '):
                    bolum = satir[3:4]
                    continue
                m = D_SATIR.match(satir) if bolum == 'D' else None
                if m and m.group(3) not in tablo:
                    web, kod, klasor, emoji = m.groups()
                    tablo[klasor] = {'emoji': emoji, 'ad': web if web != '-' else kod, 'klasor': klasor}
                    sira.append(klasor)
                f_ = F_SATIR.match(satir) if bolum == 'F' else None
                if f_:
                    sira.append(f_.group(2))
                    tablo[f_.group(2)] = {'emoji': f_.group(1), 'ad': f_.group(2), 'klasor': ''}
    except OSError:
        pass
    try:
        klasorler = sorted(x for x in os.listdir(PROJELER_KOK)
                           if os.path.isfile(os.path.join(PROJELER_KOK, x, 'CLAUDE.md')))
    except OSError:
        klasorler = []
    liste = [dict(tablo[k], vps=k in klasorler) for k in sira]
    for k in klasorler:
        if k not in tablo:
            ad = '-'.join(p.capitalize() for p in k.split('-')[1:] or [k])
            liste.append({'emoji': '', 'ad': ad, 'klasor': k, 'vps': True})
    return {'zaman': time.strftime('%Y-%m-%d %H:%M:%S'), 'projeler': liste}


def atomik_yaz(yol, veri):
    os.makedirs(os.path.dirname(yol), exist_ok=True)
    fd, gecici = tempfile.mkstemp(dir=os.path.dirname(yol), prefix='.yaz_')
    with os.fdopen(fd, 'wb') as f:
        f.write(veri)
    os.replace(gecici, yol)


class Kapi(BaseHTTPRequestHandler):
    server_version = 'esitle/1'
    sys_version = ''

    def log_message(self, bicim, *arg):
        pass  # gövde ve adres günlüğe girmez

    def gonder(self, kod, govde, tur='application/json; charset=utf-8'):
        if isinstance(govde, (dict, list)):
            govde = json.dumps(govde, ensure_ascii=False).encode('utf-8')
        elif isinstance(govde, str):
            govde = govde.encode('utf-8')
        self.send_response(kod)
        self.send_header('Content-Type', tur)
        self.send_header('Content-Length', str(len(govde)))
        self.send_header('Cache-Control', 'no-store')
        self.end_headers()
        self.wfile.write(govde)

    def do_GET(self):
        yol = self.path.split('?', 1)[0]
        if yol in ('/', '/index.html'):
            s, z, c = ozet('site-tema')
            metin = f'sürüm {s} · {z} · {c}' if s else 'henüz yok (ilk cihaz gönderecek)'
            return self.gonder(200, SAYFA.replace('{ozet}', html.escape(metin)), 'text/html; charset=utf-8')
        if yol == '/v1/projeler':
            return self.gonder(200, projeler())
        e = AD_EK.match(yol)
        if e:
            gecmis = os.path.join(KOK, e.group(1))
            if e.group(2) == 'gecmis':
                liste = []
                try:
                    adlar = sorted((x for x in os.listdir(gecmis) if x.startswith('surum_')), reverse=True)
                except OSError:
                    adlar = []
                for x in adlar:
                    try:
                        with open(os.path.join(gecmis, x), encoding='utf-8') as f:
                            j = json.load(f)
                        liste.append({'surum': j.get('surum'), 'zaman': j.get('zaman'), 'cihaz': j.get('cihaz')})
                    except (OSError, ValueError):
                        pass
                return self.gonder(200, liste)
            try:
                with open(os.path.join(gecmis, 'surum_%06d.json' % int(e.group(2))), 'rb') as f:
                    return self.gonder(200, f.read())
            except OSError:
                return self.gonder(404, {'hata': 'yok'})
        m = AD.match(yol)
        if not m:
            return self.gonder(404, {'hata': 'yok'})
        try:
            with open(dosya(m.group(1)), 'rb') as f:
                return self.gonder(200, f.read())
        except OSError:
            return self.gonder(404, {'surum': 0})

    def do_PUT(self):
        m = AD.match(self.path.split('?', 1)[0])
        if not m:
            return self.gonder(404, {'hata': 'yok'})
        ad = m.group(1)
        if ad == 'projeler':
            return self.gonder(405, {'hata': 'yalnız okunur'})
        try:
            n = int(self.headers.get('Content-Length', '0'))
        except ValueError:
            n = 0
        if n <= 0 or n > SINIR:
            return self.gonder(413, {'hata': 'boyut'})
        try:
            g = json.loads(self.rfile.read(n))
            taban = int(g['taban'])
            kayitlar = g['kayitlar']
            if not isinstance(kayitlar, dict):
                raise ValueError
        except (ValueError, KeyError, TypeError):
            return self.gonder(400, {'hata': 'gövde'})
        with KILIT:
            simdi = ozet(ad)[0]
            if taban != simdi:
                return self.gonder(409, {'surum': simdi})
            yeni = {'surum': simdi + 1, 'zaman': time.strftime('%Y-%m-%d %H:%M:%S'),
                    'cihaz': str(g.get('cihaz', ''))[:60], 'kayitlar': kayitlar}
            veri = json.dumps(yeni, ensure_ascii=False).encode('utf-8')
            atomik_yaz(dosya(ad), veri)
            gecmis = os.path.join(KOK, ad)
            atomik_yaz(os.path.join(gecmis, 'surum_%06d.json' % yeni['surum']), veri)
            for eski in sorted(x for x in os.listdir(gecmis) if x.startswith('surum_'))[:-TUT]:
                os.remove(os.path.join(gecmis, eski))
            OZET[ad] = (yeni['surum'], yeni['zaman'], yeni['cihaz'])
        return self.gonder(200, {'surum': yeni['surum']})


def main():
    global KOK, PROJELER_KOK
    a = argparse.ArgumentParser()
    a.add_argument('--port', type=int, default=3006)
    a.add_argument('--kok', default=KOK)
    a.add_argument('--projeler', default=PROJELER_KOK)
    o = a.parse_args()
    KOK = o.kok
    PROJELER_KOK = o.projeler
    os.makedirs(KOK, exist_ok=True)
    ThreadingHTTPServer(('127.0.0.1', o.port), Kapi).serve_forever()


if __name__ == '__main__':
    main()
