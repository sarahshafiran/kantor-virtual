# Kantor Virtual di VPS (Biznet Gio)

Dengan panduan ini, Kantor Virtual dan agen-agennya berjalan di sebuah server sewaan (VPS) yang selalu menyala. Laptop boleh mati, dan kantor bisa dibuka dari iPad di mana saja.

```
iPad / laptop ──(Tailscale, terenkripsi)──▶ VPS Biznet Gio
                                            ├─ Kantor Virtual (port 3456, dengan kunci akses)
                                            ├─ Multica daemon + Claude Code  → agen bekerja di sini
                                            └─ (opsional) OneDrive lewat rclone
```

Kantor **tidak terbuka ke internet**. Hanya perangkat yang login ke akun Tailscale-mu yang bisa membukanya, dan setiap perangkat masih harus memasukkan kunci akses sekali.

Waktu yang dibutuhkan: sekitar 45–60 menit untuk pertama kali.

---

## 0. Siapkan dulu (di laptop)

1. **Akun Tailscale** (gratis): daftar di [tailscale.com](https://tailscale.com), lalu pasang aplikasi Tailscale di **Mac** dan **iPad** dan login dengan akun yang sama.
2. **Token Multica:** buka Multica → **Settings → API Token** → buat token baru, misalnya bernama `VPS Kantor`, masa berlaku **1 year**. Salin token-nya (diawali `mul_`) ke catatan sementara. Token ini hanya tampil sekali.
3. **Token Claude:** di Terminal Mac jalankan:
   ```bash
   claude setup-token
   ```
   Login di browser yang terbuka, lalu salin token yang muncul di Terminal.
   Catatan: pastikan memakai langganan Claude di server sesuai ketentuan paket kalian.
4. **Kunci SSH** (untuk masuk ke VPS dengan aman). Di Terminal Mac:
   ```bash
   ls ~/.ssh/id_ed25519.pub || ssh-keygen -t ed25519
   cat ~/.ssh/id_ed25519.pub
   ```
   Salin satu baris yang muncul (diawali `ssh-ed25519`).

> Simpan kedua token seperti password. Jangan ditempel di chat, email, atau issue.

## 1. Sewa VPS di Biznet Gio

Di [biznetgio.com](https://www.biznetgio.com), pilih **NEO Lite** (VPS) dengan:

| Pilihan | Isi |
|---|---|
| Paket | **NEO Lite MS 4.2** (2 vCPU, 4 GB RAM, 60 GB) |
| Sistem operasi | **Ubuntu 24.04 LTS** |
| Lokasi | Jakarta |
| Login | **SSH key**: tempel baris `ssh-ed25519 …` dari langkah 0.4 |

Nama menu di panel Biznet Gio bisa sedikit berbeda; yang penting empat hal di atas. Setelah VPS jadi, catat **alamat IP publik** dan **username** yang ditampilkan Biznet Gio (sering `ubuntu` atau `root`).

## 2. Masuk ke VPS

Di Terminal Mac (ganti `USERNAME` dan `IP`):

```bash
ssh USERNAME@IP
```

Ketik `yes` kalau ditanya soal fingerprint.

## 3. Jalankan skrip setup

Masih di VPS, salin tiga baris ini:

```bash
sudo apt-get update && sudo apt-get install -y git
git clone https://github.com/sarahshafiran/kantor-virtual.git
sudo bash kantor-virtual/deploy/vps/setup.sh
```

- Kalau kalian memakai **server Multica lain** (misalnya playdev), ganti baris terakhir dengan:
  ```bash
  sudo MULTICA_API_URL=https://api.multica.playdev.online MULTICA_APP_URL=https://multica.playdev.online bash kantor-virtual/deploy/vps/setup.sh
  ```
- Kalau ada agen yang memakai **GPT (Codex)**, tambahkan `WITH_CODEX=1` setelah `sudo`.
- Kalau repo-nya **private**, `git clone` akan meminta login GitHub. Pakai token GitHub baca-saja, atau minta bantuan untuk memasang *deploy key*.

Skrip akan berjalan sekitar 10–15 menit dan **berhenti tiga kali untuk bertanya**:

1. **Tailscale:** muncul sebuah link. Buka di laptop, login dengan akun Tailscale yang sama.
2. **Token Multica:** tempel token `mul_…` dari langkah 0.2, lalu Enter. (Tidak tampil di layar, itu normal.)
3. **Token Claude:** tempel token dari langkah 0.3, lalu Enter.

Di akhir, skrip menampilkan **alamat kantor** dan **kunci akses**. Catat keduanya.

Skrip ini aman dijalankan ulang kalau ada langkah yang gagal.

## 4. Buka di iPad

1. Pastikan Tailscale di iPad **menyala**.
2. Di Safari buka alamat dari langkah 3, misalnya `http://kantor.xxxx.ts.net:3456`.
3. Masukkan **kunci akses** (sekali saja).
4. **Share → Add to Home Screen**. Sekarang kantor punya ikon sendiri.

Di laptop pun, buka alamat yang sama (dengan Tailscale menyala).

## 5. Pindahkan agen ke VPS

Di VPS sekarang ada mesin AI baru (Claude, dan Codex kalau dipasang), terlihat di **Team Members**.

1. Buka **Team Members**.
2. Untuk tiap agen, ganti mesin AI-nya ke yang ada di VPS (nama mesinnya `kantor`).
3. Agen yang masih memakai mesin di laptop hanya bekerja saat laptop menyala.

## 6. Pindahkan data dan pengaturan dari laptop

Beberapa hal tersimpan di laptop, bukan di Multica:

- **WhatsApp asisten:** sambungkan ulang dari menu WhatsApp di kantor (scan QR sekali lagi).
- **Kunci Taiga:** tempel lagi di kartu Taiga.
- **Kontak WhatsApp, judul task, folder OneDrive yang di-link:** salin dari Mac. Di Terminal **Mac**, di folder Kantor Virtual (ganti `USERNAME` dan `IP`):
  ```bash
  scp data/contacts.json data/judul.json data/files-sync.json USERNAME@IP:/tmp/
  ```
  Lalu di **VPS**:
  ```bash
  for f in contacts judul files-sync; do [ -f /tmp/$f.json ] && sudo install -o kantor -g kantor -m 600 /tmp/$f.json /home/kantor/kantor-virtual/data/ && rm /tmp/$f.json; done
  sudo systemctl restart kantor-virtual
  ```
  (File yang tidak ada di Mac-mu dilewati saja.)
- **Pengaturan lain** di `.env.local` Mac (Telegram, nama manajer, Taiga, zona waktu): salin barisnya ke VPS:
  ```bash
  sudo -u kantor nano /home/kantor/kantor-virtual/.env.local
  sudo bash /home/kantor/kantor-virtual/deploy/vps/update.sh
  ```
  (Simpan di nano: Ctrl+O, Enter, Ctrl+X.)

**Penting:** setelah pindah, **jangan jalankan "Buka Kantor" di laptop lagi**. Kalau dua kantor menyala bersamaan, pengingat Telegram dan WhatsApp bisa terkirim dua kali.

## 7. (Opsional) OneDrive

Supaya **Knowledge & Files** dan agen bisa membaca folder OneDrive seperti di Mac:

1. Di **Mac**, pasang rclone sekali: `brew install rclone` (atau dari [rclone.org](https://rclone.org/install/)).
2. Di **VPS**:
   ```bash
   sudo bash /home/kantor/kantor-virtual/deploy/vps/onedrive.sh
   ```
   Skrip menjelaskan jawaban tiap pertanyaan. Saat diminta, jalankan `rclone authorize "onedrive"` di Terminal Mac, login, lalu salin token yang muncul ke VPS.

Kalau OneDrive-nya **akun kantor**, admin IT mungkin perlu menyetujui akses rclone dulu.

## Perawatan

| Mau apa | Perintah di VPS |
|---|---|
| Ambil versi terbaru | `sudo bash /home/kantor/kantor-virtual/deploy/vps/update.sh` |
| Lihat log kantor | `journalctl -u kantor-virtual -f` |
| Lihat log agen | `journalctl -u multica-daemon -f` |
| Nyalakan ulang | `sudo systemctl restart kantor-virtual multica-daemon` |
| Lihat kunci akses | `sudo cat /home/kantor/kantor-virtual/data/akses-ipad.txt` |
| Ganti kunci akses | `sudo rm /home/kantor/kantor-virtual/data/akses-ipad.txt && sudo systemctl restart kantor-virtual` |

Yang perlu diingat:

- **Token Multica** berlaku 1 tahun. Sebelum habis, buat token baru lalu jalankan:
  `sudo sed -i '/^MULTICA_TOKEN=/d' /home/kantor/kantor-virtual/.env.local && sudo bash /home/kantor/kantor-virtual/deploy/vps/setup.sh`
- **Token Claude** juga bisa kedaluwarsa. Kalau agen Claude berhenti dengan error login, buat token baru (`claude setup-token` di Mac), lalu:
  `sudo rm /home/kantor/.config/kantor/ai.env && sudo bash /home/kantor/kantor-virtual/deploy/vps/setup.sh`
- **Update keamanan** Ubuntu berjalan otomatis. Sesekali (misalnya sebulan sekali) restart VPS dari panel Biznet Gio atau dengan `sudo reboot`; semua layanan menyala sendiri.
- **Kalau terasa lambat** karena banyak agen bekerja bersamaan, naikkan paket ke 8 GB di panel Biznet Gio.

## Kalau ada masalah

| Kamu lihat | Coba |
|---|---|
| iPad tidak bisa membuka alamatnya | Pastikan Tailscale menyala di iPad dan statusnya *Connected*. Coba alamat IP `100.x.x.x` dari langkah 3. |
| "Not signed in to Multica" | Token Multica salah atau kedaluwarsa. Lihat bagian Perawatan. |
| Mesin AI di VPS tidak muncul di Team Members | `journalctl -u multica-daemon -n 50` lalu cari pesan error-nya. |
| Agen Claude gagal dengan error login | Token Claude kedaluwarsa. Lihat bagian Perawatan. |
| Skrip setup berhenti dengan error | Jalankan ulang `sudo bash kantor-virtual/deploy/vps/setup.sh`; langkah yang sudah beres dilewati. |
