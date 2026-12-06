#!/bin/bash
# Opsional: sambungkan OneDrive ke VPS, supaya "Knowledge & Files" dan agen bisa membaca folder OneDrive
# seperti di Mac. Memakai rclone; OneDrive muncul sebagai folder /home/kantor/OneDrive.
#   sudo bash deploy/vps/onedrive.sh
# Langkah login-nya ada di deploy/vps/PANDUAN.md (bagian OneDrive).
set -euo pipefail
U=kantor
H=/home/$U
APP=$H/kantor-virtual
MNT=$H/OneDrive
REMOTE=onedrive

[ "$(id -u)" = 0 ] || { echo "Jalankan dengan sudo:  sudo bash $0"; exit 1; }
command -v rclone >/dev/null || curl -fsSL https://rclone.org/install.sh | bash
RCLONE=$(command -v rclone)

if ! runuser -u "$U" -- env HOME="$H" "$RCLONE" listremotes | grep -qx "$REMOTE:"; then
  cat <<EOF

Sekarang rclone akan bertanya beberapa hal. Jawab seperti ini:
  • n (New remote)          → nama: $REMOTE
  • Storage                 → pilih "Microsoft OneDrive" (ketik: onedrive)
  • client_id / secret      → kosongkan (Enter)
  • region                  → global (1)
  • Edit advanced config?   → n
  • Use web browser?        → n   (VPS tidak punya browser)
    Lalu di Terminal Mac jalankan:  rclone authorize "onedrive"
    login di browser, salin seluruh teks token yang muncul di Mac, tempel di sini.
  • Pilih OneDrive          → onedrive (Personal atau Business), lalu drive-nya
  • Keep this remote?       → y, lalu q untuk keluar
EOF
  runuser -u "$U" -- env HOME="$H" "$RCLONE" config
fi
runuser -u "$U" -- env HOME="$H" "$RCLONE" lsd "$REMOTE:" >/dev/null || { echo "OneDrive belum bisa dibaca. Jalankan skrip ini lagi."; exit 1; }
install -d -o "$U" -g "$U" "$MNT"

cat > /etc/systemd/system/rclone-onedrive.service <<EOF
[Unit]
Description=OneDrive di $MNT (rclone)
After=network-online.target
Wants=network-online.target
Before=kantor-virtual.service multica-daemon.service

[Service]
Type=notify
User=$U
Environment=HOME=$H
ExecStart=$RCLONE mount $REMOTE: $MNT --vfs-cache-mode full --vfs-cache-max-size 10G --dir-cache-time 1m --poll-interval 1m
ExecStop=/bin/fusermount3 -uz $MNT
Restart=on-failure
RestartSec=10

[Install]
WantedBy=multi-user.target
EOF
systemctl daemon-reload
systemctl enable --now rclone-onedrive
sleep 3
ls "$MNT" >/dev/null && echo "  ✓ OneDrive terbaca di $MNT"

# Kantor Virtual memakai folder ini sebagai OneDrive.
K=KANTOR_ONEDRIVE V="$MNT" F="$APP/.env.local" python3 -c 'import os,re;k,v,p=os.environ["K"],os.environ["V"],os.environ["F"];s=open(p).read();s=re.sub(r"(?m)^#?\s*"+k+r"=.*$",k+"="+v,s,count=1) if re.search(r"(?m)^#?\s*"+k+"=",s) else s.rstrip("\n")+"\n"+k+"="+v+"\n";open(p,"w").write(s)'
systemctl restart kantor-virtual multica-daemon
echo "  ✓ Selesai. Buka Knowledge & Files di kantor untuk menyiapkan folder agen."
