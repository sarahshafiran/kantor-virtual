#!/bin/bash
# Klik dua kali untuk membuka Kantor Virtual (Mac) supaya bisa dibuka juga dari iPad.
# 1) ambil versi terbaru dari GitHub  2) siapkan app  3) buka browser
cd "$(dirname "$0")" || exit 1
PORT=3456
URL="http://127.0.0.1:$PORT"

echo "🏢 Kantor Virtual · mode iPad"
echo

if ! command -v node >/dev/null 2>&1; then
  echo "❌ Node.js belum terpasang. Pasang dari https://nodejs.org (pilih LTS), lalu klik ikon ini lagi."
  read -r -p "Tekan Enter untuk menutup."
  exit 1
fi

if curl -s -o /dev/null "$URL"; then
  # Sudah berjalan: dalam mode iPad cukup dibuka; dalam mode biasa, tawarkan untuk mematikannya dulu.
  node scripts/ipad.mjs --cek; rc=$?
  [ "$rc" = 10 ] && exit 0
  [ "$rc" = 0 ] || { read -r -p "Tekan Enter untuk menutup."; exit 1; }
  echo
fi

if git remote get-url origin >/dev/null 2>&1; then
  echo "Mengecek versi terbaru…"
  git pull --ff-only --quiet || echo "  (tidak bisa update sekarang, lanjut dengan versi yang ada)"
fi


HEAD=$(git rev-parse --verify -q HEAD 2>/dev/null || echo none)
STAMP=".next/.kantor-build"
if [ ! -d node_modules ] || [ package-lock.json -nt node_modules ]; then
  echo "Memasang komponen (sekali saja, 1–2 menit)…"
  npm install --no-audit --no-fund --silent || { read -r -p "Gagal memasang. Tekan Enter untuk menutup."; exit 1; }
  touch node_modules
fi
if [ ! -f "$STAMP" ] || [ "$(cat "$STAMP")" != "$HEAD" ] || [ -n "$(git status --porcelain -- app lib data 2>/dev/null)" ]; then
  echo "Menyiapkan versi terbaru (sekitar 1 menit)…"
  npm run build --silent || { read -r -p "Gagal menyiapkan app. Tekan Enter untuk menutup."; exit 1; }
  echo "$HEAD" > "$STAMP"
fi

# Mac tidak tidur sendiri selama kantor dipakai dari iPad (layar boleh mati).
exec caffeinate -i node scripts/ipad.mjs
