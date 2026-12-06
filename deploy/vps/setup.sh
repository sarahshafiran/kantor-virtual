#!/bin/bash
# Kantor Virtual di VPS (Ubuntu 24.04): pasang semuanya sekali jalan. Aman dijalankan ulang.
#   sudo bash deploy/vps/setup.sh
# Panduan lengkap: deploy/vps/PANDUAN.md
#
# Hasilnya:
#   • user "kantor" (bukan root) yang menjalankan semuanya
#   • Multica daemon + Claude Code  → agen bekerja di VPS ini, laptop boleh mati
#   • Kantor Virtual (mode iPad, dengan kunci akses) di port 3456
#   • Tailscale: kantor hanya bisa dibuka dari perangkat Tailscale-mu, tidak terbuka ke internet
#   • firewall (hanya SSH dari internet), update keamanan otomatis, swap 2 GB
#
# Pilihan (variabel lingkungan):
#   BRANCH=main        branch yang dipasang
#   REPO_URL=...       alamat repo (default: repo GitHub Kantor Virtual)
#   WITH_CODEX=1       pasang juga Codex CLI (untuk agen GPT; login-nya lihat PANDUAN.md)
#   MULTICA_API_URL=…  server Multica lain, mis. https://api.multica.playdev.online
#   MULTICA_APP_URL=…  alamat web server itu, mis. https://multica.playdev.online
set -euo pipefail

U=kantor
H=/home/$U
APP=$H/kantor-virtual
PORT=3456
REPO_URL=${REPO_URL:-https://github.com/sarahshafiran/kantor-virtual.git}
BRANCH=${BRANCH:-main}
CHROME_BIN=/usr/bin/google-chrome
AI_ENV=$H/.config/kantor/ai.env
MULTICA_API_URL=${MULTICA_API_URL:-https://api.multica.ai}
MULTICA_APP_URL=${MULTICA_APP_URL:-https://multica.ai}
export DEBIAN_FRONTEND=noninteractive

say() { printf '\n\033[1;35m▶ %s\033[0m\n' "$*"; }
ok() { printf '  \033[32m✓\033[0m %s\n' "$*"; }
as_kantor() { runuser -u "$U" -- env HOME="$H" MULTICA_SERVER_URL="$MULTICA_API_URL" PATH="$H/.local/bin:$H/.npm-global/bin:/usr/local/bin:/usr/bin:/bin" bash -c "$1"; }

[ "$(id -u)" = 0 ] || { echo "Jalankan dengan sudo:  sudo bash $0"; exit 1; }
[ "$(uname -m)" = x86_64 ] || { echo "Skrip ini untuk VPS x86_64 (amd64)."; exit 1; }
# shellcheck disable=SC1091
. /etc/os-release
[ "${ID:-}" = ubuntu ] || echo "Peringatan: skrip ini diuji untuk Ubuntu 24.04; lanjut dengan risiko sendiri."

say "1/9 Update sistem dan paket dasar"
apt-get update -q
apt-get upgrade -y -q
apt-get install -y -q git curl ca-certificates gnupg ufw fail2ban unattended-upgrades fuse3 jq \
  fonts-noto-color-emoji fonts-noto-core
ok "sistem terbaru; update keamanan berjalan otomatis (unattended-upgrades)"
# Nama mesin "kantor": begitu juga namanya di Team Members (mesin AI) dan di Tailscale.
[ "$(hostname)" = kantor ] || { hostnamectl set-hostname kantor && (grep -q '\bkantor\b' /etc/hosts || echo "127.0.1.1 kantor" >> /etc/hosts); }

say "2/9 Swap 2 GB (supaya build tidak kehabisan memori)"
if ! swapon --show | grep -q .; then
  fallocate -l 2G /swapfile && chmod 600 /swapfile && mkswap /swapfile >/dev/null && swapon /swapfile
  grep -q '^/swapfile' /etc/fstab || echo '/swapfile none swap sw 0 0' >> /etc/fstab
  ok "swap dibuat"
else ok "swap sudah ada"; fi

say "3/9 Node.js 22 dan Google Chrome (untuk WhatsApp dan screenshot)"
if ! node -v 2>/dev/null | grep -Eq '^v(2[2-9]|[3-9][0-9])\.'; then
  curl -fsSL https://deb.nodesource.com/setup_22.x | bash -
  apt-get install -y -q nodejs
fi
ok "Node.js $(node -v)"
if [ ! -x "$CHROME_BIN" ]; then
  curl -fsSL -o /tmp/chrome.deb https://dl.google.com/linux/direct/google-chrome-stable_current_amd64.deb
  apt-get install -y -q /tmp/chrome.deb && rm -f /tmp/chrome.deb
fi
ok "$("$CHROME_BIN" --version)"

say "4/9 Tailscale (jaringan pribadi antara VPS, iPad dan laptop)"
command -v tailscale >/dev/null || curl -fsSL https://tailscale.com/install.sh | sh
if ! tailscale status >/dev/null 2>&1; then
  echo "  Buka link yang muncul di bawah ini, lalu login dengan akun Tailscale yang sama dengan iPad-mu."
  tailscale up --hostname=kantor
fi
TS_IP=$(tailscale ip -4 | head -1)
TS_NAME=$(tailscale status --json | jq -r '.Self.DNSName' | sed 's/\.$//')
ok "Tailscale aktif: $TS_IP ($TS_NAME)"

say "5/9 Firewall: dari internet hanya SSH; kantor hanya lewat Tailscale"
ufw default deny incoming >/dev/null
ufw default allow outgoing >/dev/null
ufw allow OpenSSH >/dev/null
ufw allow in on tailscale0 >/dev/null
ufw --force enable >/dev/null
systemctl enable --now fail2ban >/dev/null 2>&1 || true
ok "firewall aktif"

say "6/9 User '$U', Claude Code dan Multica CLI"
id "$U" >/dev/null 2>&1 || adduser --disabled-password --gecos "" "$U" >/dev/null
as_kantor 'mkdir -p ~/.npm-global ~/.local/bin ~/.config/kantor && npm config set prefix ~/.npm-global'
as_kantor 'command -v claude >/dev/null || npm install -g --no-fund --no-audit @anthropic-ai/claude-code'
ok "Claude Code $(as_kantor 'claude --version' 2>/dev/null | head -1)"
if [ "${WITH_CODEX:-0}" = 1 ]; then
  as_kantor 'command -v codex >/dev/null || npm install -g --no-fund --no-audit @openai/codex'
  ok "Codex $(as_kantor 'codex --version' 2>/dev/null | head -1)"
fi
if ! as_kantor 'command -v multica >/dev/null'; then
  # Dipasang untuk user kantor; kalau installer-nya minta akses root, pasang untuk seluruh sistem.
  as_kantor 'curl -fsSL https://raw.githubusercontent.com/multica-ai/multica/main/scripts/install.sh | bash' \
    || curl -fsSL https://raw.githubusercontent.com/multica-ai/multica/main/scripts/install.sh | bash
fi
MULTICA_BIN=$(as_kantor 'command -v multica') || { echo "Multica CLI tidak ditemukan setelah dipasang."; exit 1; }
ok "Multica CLI $(as_kantor 'multica version' 2>/dev/null | head -1)"

say "7/9 Kantor Virtual"
if [ -d "$APP/.git" ]; then
  as_kantor "cd '$APP' && git fetch -q origin '$BRANCH' && git checkout -q '$BRANCH' && git pull -q --ff-only origin '$BRANCH'"
else
  as_kantor "git clone -q --branch '$BRANCH' '$REPO_URL' '$APP'"
fi
[ -f "$APP/scripts/ipad.mjs" ] || { echo "Branch '$BRANCH' belum punya mode iPad (scripts/ipad.mjs). Pakai branch yang sudah berisi fitur itu: BRANCH=... sudo -E bash $0"; exit 1; }
as_kantor "cd '$APP' && npm ci --no-fund --no-audit --silent && npm run build --silent"
[ -f "$APP/.env.local" ] || as_kantor "cp '$APP/.env.example' '$APP/.env.local' && chmod 600 '$APP/.env.local'"
# Server Multica yang sama untuk Kantor Virtual dan daemon.
setenv() { K="$1" V="$2" F="$APP/.env.local" python3 -c 'import os,re;k,v,p=os.environ["K"],os.environ["V"],os.environ["F"];s=open(p).read();s=re.sub(r"(?m)^#?\s*"+k+r"=.*$",k+"="+v,s,count=1) if re.search(r"(?m)^#?\s*"+k+"=",s) else s.rstrip("\n")+"\n"+k+"="+v+"\n";open(p,"w").write(s)'; }
setenv MULTICA_API_URL "$MULTICA_API_URL"
setenv MULTICA_APP_URL "$MULTICA_APP_URL"
ok "terpasang di $APP (branch $BRANCH)"

say "8/9 Login: Multica dan Claude"
# Satu personal access token Multica untuk dua hal: daemon (agen) dan Kantor Virtual.
if ! grep -q '^MULTICA_TOKEN=mul_' "$APP/.env.local"; then
  echo "  Tempel personal access token Multica (mulai dengan mul_; Multica → Settings → API Token)."
  echo "  Tidak akan tampil di layar saat ditempel. Tekan Enter sesudahnya."
  read -r -s -p "  Token Multica: " MT; echo
  case "$MT" in mul_*) ;; *) echo "  Token harus diawali mul_. Jalankan skrip ini lagi."; exit 1;; esac
  setenv MULTICA_TOKEN "$MT"
  printf '%s\n' "$MT" | as_kantor 'multica login --token' >/dev/null
  unset MT
fi
ok "Multica: $(as_kantor 'multica auth status' 2>&1 | head -1)"
if ! grep -q '^CLAUDE_CODE_OAUTH_TOKEN=.' "$AI_ENV" 2>/dev/null; then
  echo "  Tempel token Claude dari laptop (di Terminal Mac: claude setup-token). Tidak akan tampil di layar."
  read -r -s -p "  Token Claude: " CT; echo
  [ -n "$CT" ] || { echo "  Token kosong. Jalankan skrip ini lagi."; exit 1; }
  install -d -o "$U" -g "$U" -m 700 "$(dirname "$AI_ENV")"
  (umask 077 && printf 'CLAUDE_CODE_OAUTH_TOKEN=%s\n' "$CT" > "$AI_ENV")
  chown "$U:$U" "$AI_ENV"
  unset CT
fi
ok "token Claude tersimpan di $AI_ENV (hanya bisa dibaca user $U)"
[ "${WITH_CODEX:-0}" = 1 ] && echo "  Codex: login sekali dengan  sudo -iu $U codex login  (lihat PANDUAN.md), lalu  sudo systemctl restart multica-daemon"

say "9/9 Layanan yang menyala sendiri (juga setelah VPS restart)"
cat > /etc/systemd/system/multica-daemon.service <<EOF
[Unit]
Description=Multica daemon (agen AI)
After=network-online.target
Wants=network-online.target

[Service]
User=$U
WorkingDirectory=$H
EnvironmentFile=-$AI_ENV
Environment=PATH=$H/.local/bin:$H/.npm-global/bin:/usr/local/bin:/usr/bin:/bin
Environment=KANTOR_CHROME=$CHROME_BIN
Environment=MULTICA_SERVER_URL=$MULTICA_API_URL
ExecStart=$MULTICA_BIN daemon start --foreground
Restart=always
RestartSec=10

[Install]
WantedBy=multi-user.target
EOF
cat > /etc/systemd/system/kantor-virtual.service <<EOF
[Unit]
Description=Kantor Virtual (mode iPad)
After=network-online.target multica-daemon.service
Wants=network-online.target

[Service]
User=$U
WorkingDirectory=$APP
Environment=PATH=$H/.local/bin:$H/.npm-global/bin:/usr/local/bin:/usr/bin:/bin
Environment=KANTOR_CHROME=$CHROME_BIN
Environment=NODE_ENV=production
ExecStart=/usr/bin/node scripts/ipad.mjs
Restart=always
RestartSec=10

[Install]
WantedBy=multi-user.target
EOF
systemctl daemon-reload
systemctl enable multica-daemon kantor-virtual >/dev/null 2>&1
systemctl restart multica-daemon kantor-virtual
for _ in $(seq 1 60); do
  code=$(curl -s -o /dev/null -w '%{http_code}' "http://127.0.0.1:$PORT/api/ipad" || true)
  [ "$code" = 401 ] && break; sleep 2
done
[ "$code" = 401 ] && ok "Kantor Virtual berjalan" || echo "  ⚠ Kantor Virtual belum menjawab. Cek: journalctl -u kantor-virtual -n 50"
sleep 3
systemctl is-active --quiet multica-daemon && ok "Multica daemon berjalan" || echo "  ⚠ Multica daemon belum jalan. Cek: journalctl -u multica-daemon -n 50"

KEY=$(tr -d '[:space:]' < "$APP/data/akses-ipad.txt" 2>/dev/null || echo "(lihat $APP/data/akses-ipad.txt)")
cat <<EOF

────────────────────────────────────────────────────────
 🏢 Selesai. Kantor Virtual sekarang berjalan di VPS ini.

 Di iPad atau laptop (dengan Tailscale menyala), buka:
     http://$TS_NAME:$PORT
     atau http://$TS_IP:$PORT
 Kunci akses:  $KEY

 Langkah berikutnya (lihat deploy/vps/PANDUAN.md):
   • Team Members → pindahkan agen ke mesin AI di VPS ini
   • Sambungkan ulang WhatsApp asisten dan tempel kunci Taiga
   • (opsional) OneDrive:  sudo bash $APP/deploy/vps/onedrive.sh
────────────────────────────────────────────────────────
EOF
