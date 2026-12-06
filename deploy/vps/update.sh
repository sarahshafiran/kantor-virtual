#!/bin/bash
# Ambil versi terbaru Kantor Virtual dan Claude Code, lalu nyalakan ulang.
#   sudo bash deploy/vps/update.sh
set -euo pipefail
U=kantor
H=/home/$U
APP=$H/kantor-virtual
[ "$(id -u)" = 0 ] || { echo "Jalankan dengan sudo:  sudo bash $0"; exit 1; }
as_kantor() { runuser -u "$U" -- env HOME="$H" PATH="$H/.local/bin:$H/.npm-global/bin:/usr/local/bin:/usr/bin:/bin" bash -c "$1"; }

echo "▶ Kantor Virtual"
as_kantor "cd '$APP' && git pull -q --ff-only && npm ci --no-fund --no-audit --silent && npm run build --silent"
echo "▶ Claude Code"
as_kantor 'npm update -g --no-fund --no-audit @anthropic-ai/claude-code'
as_kantor 'command -v codex >/dev/null && npm update -g --no-fund --no-audit @openai/codex || true'
systemctl restart multica-daemon kantor-virtual
echo "✓ Selesai. (Multica CLI diperbarui dari halaman Runtimes di Multica: tombol Update.)"
