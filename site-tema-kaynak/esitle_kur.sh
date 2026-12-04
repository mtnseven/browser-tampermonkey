#!/bin/bash
# esitle_kur.sh — Site Tema eşitleme kapısını kurar:
#   <alan> → Caddy → forward_auth (tinyauth) → 127.0.0.1:<port> esitle_sunucu.py → /srv/esitle
# Çalıştırma (root):  bash esitle_kur.sh <alan>            kurar
#                     bash esitle_kur.sh <alan> --kontrol  yalnız durum
#                     bash esitle_kur.sh <alan> --geri     Caddyfile'ı yedeğe döndürür, servisi kapatır
# Değiştirdiği yerler: /srv/esitle (sahibi claude), /usr/local/lib/site-tema-esitle/,
#   /etc/systemd/system/site-tema-esitle.service, Caddyfile sonuna tek blok (önce yedek).
#   Servis ev dizininden yalnız $PROJ'u salt okunur görür (Proje Ağacı listesi, /v1/projeler).
#   Öteki sitelere ve container'lara dokunmaz; caddy yeniden kurulmaz, yalnız reload.
# Ortam ile değişir: PROJ (/home/claude/projeler), PORT (3006), CF (/root/caddy/Caddyfile), AUTH (127.0.0.1:3001), CADDY (caddy container adı)
set -euo pipefail
ALAN=${1:?kullanım: bash esitle_kur.sh <alan> [--kontrol|--geri]}
PORT=${PORT:-3006}
CF=${CF:-/root/caddy/Caddyfile}
AUTH=${AUTH:-127.0.0.1:3001}
CADDY=${CADDY:-caddy}
KOK=/srv/esitle
PROJ=${PROJ:-/home/claude/projeler}
LIB=/usr/local/lib/site-tema-esitle
BIRIM=/etc/systemd/system/site-tema-esitle.service
YEDEK_IZ=$(dirname "$CF")/.esitle_yedek_yolu
KAYNAK=$(cd "$(dirname "$0")" && pwd)/esitle_sunucu.py

[ "$(id -u)" = 0 ] || { echo "HATA: root ile çalışır"; exit 1; }

kontrol() {
  printf '  Servis     : %s\n' "$(systemctl is-active site-tema-esitle.service 2>/dev/null || true)"
  printf '  Yerel port : %s  (200 beklenir)\n' "$(curl -s -o /dev/null -w '%{http_code}' "http://127.0.0.1:$PORT/" || echo yok)"
  printf '  Dış adres  : %s  (401 veya 302/307 beklenir: giriş kapısı)\n' "$(curl -s -o /dev/null -w '%{http_code}' "https://$ALAN/" || echo yok)"
  printf '  Projeler   : %s  (proje sayısı; 0 ise servis klasörü göremiyor)\n' "$(curl -s "http://127.0.0.1:$PORT/v1/projeler" | python3 -c 'import json,sys; print(len(json.load(sys.stdin)["projeler"]))' 2>/dev/null || echo yok)"
  printf '  Caddy blok : %s\n' "$(grep -c "^$ALAN {" "$CF" || true)"
}

caddy_reload() {
  docker exec "$CADDY" caddy validate --config /etc/caddy/Caddyfile >/dev/null 2>&1 || return 1
  docker exec "$CADDY" caddy reload --config /etc/caddy/Caddyfile
}

case "${2:-}" in
  --kontrol) kontrol; exit 0 ;;
  --geri)
    if [ -f "$YEDEK_IZ" ] && [ -f "$(cat "$YEDEK_IZ")" ]; then
      cp "$(cat "$YEDEK_IZ")" "$CF"
      caddy_reload && echo "  Caddyfile yedeğe döndü, caddy reload TAMAM"
    else
      echo "  Yedek izi yok; Caddyfile'a dokunulmadı"
    fi
    systemctl disable --now site-tema-esitle.service 2>/dev/null || true
    echo "  site-tema-esitle.service kapandı. $KOK yerinde kaldı (temaların kaydı)"
    exit 0 ;;
esac

[ -f "$KAYNAK" ] || { echo "HATA: $KAYNAK yok"; exit 1; }

echo "  1/4 Klasör ve program: $KOK, $LIB"
install -d -o claude -g claude -m 700 "$KOK"
install -d -m 755 "$LIB"
install -m 644 "$KAYNAK" "$LIB/esitle_sunucu.py"

echo "  2/4 Servis: site-tema-esitle.service (claude, yalnız 127.0.0.1:$PORT)"
cat > "$BIRIM" <<EOF
[Unit]
Description=Site Tema esitleme kapisi (browser-tampermonkey site-tema-kaynak/esitle_sunucu.py)
After=network.target

[Service]
User=claude
Group=claude
Environment=TZ=Europe/Istanbul
ExecStart=/usr/bin/python3 -I $LIB/esitle_sunucu.py --port $PORT --kok $KOK --projeler $PROJ
Restart=on-failure
NoNewPrivileges=yes
ProtectSystem=strict
ProtectHome=tmpfs
BindReadOnlyPaths=-$PROJ
PrivateTmp=yes
ReadWritePaths=$KOK

[Install]
WantedBy=multi-user.target
EOF
systemctl daemon-reload
systemctl enable --now site-tema-esitle.service
systemctl restart site-tema-esitle.service

echo "  3/4 Caddy: $ALAN bloğu"
if grep -q "^$ALAN {" "$CF"; then
  echo "      blok zaten var, dokunulmadı"
else
  Y=$(dirname "$CF")/Caddyfile.yedek_esitle_$(date +%Y%m%d_%H%M)
  cp -a "$CF" "$Y"; echo "$Y" > "$YEDEK_IZ"
  cat >> "$CF" <<EOF

$ALAN {
    forward_auth $AUTH {
        uri /api/auth/caddy
        copy_headers Remote-User Remote-Name Remote-Email Remote-Groups
    }
    header Cache-Control "private, no-store"
    request_body {
        max_size 25MB
    }
    reverse_proxy 127.0.0.1:$PORT
}
EOF
  if caddy_reload; then echo "      validate ve reload TAMAM (yedek $Y)"
  else cp "$Y" "$CF"; caddy_reload || true; echo "HATA: Caddyfile doğrulanmadı, yedeğe dönüldü"; exit 1
  fi
fi

echo "  4/4 Kontrol"
sleep 1; kontrol
