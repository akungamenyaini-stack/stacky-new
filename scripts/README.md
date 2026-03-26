# 📱 Termux Deployment Scripts

Folder ini berisi shortcut command dan script untuk deployment di Termux (Android terminal emulator). Script-script ini dirancang untuk memudahkan proses setup dan migrasi Stacky System di perangkat Android.

## Scripts Available

### 1. **deploy.sh** - Deployment Utama
Script untuk deploy Stacky System dari storage Android ke Termux environment.

**Fungsi:**
- Mengecek dan meminta izin akses storage
- Menyalin project dari `/sdcard/stacky-new` ke `$HOME/stacky-new`
- Menghapus versi lama jika ada
- Menginstall dependencies (`npm install --production`)
- Setup environment otomatis

**Cara Pakai:**
```bash
bash deploy.sh
```

**Output yang diharapkan:**
```
========================================
   🚀 STACKY SYSTEM DEPLOYER
========================================
[1/5] 📂 Meminta izin akses storage...
[2/5] 🔍 Mengecek folder sumber...
[3/5] 📦 Menyalin file ke Termux...
[4/5] ⏳ Menginstall modul Node.js...
[5/5] ✅ Selesai!
```

---

### 2. **backup.sh** - Backup Database & Files
Script untuk backup data dari Termux ke storage Android (SD Card).

**Fungsi:**
- Membuat folder backup di SD Card
- Backup database JSON
- Backup konfigurasi penting
- Exclude node_modules untuk menghemat ruang

**Cara Pakai:**
```bash
bash backup.sh
```

**Output yang diharapkan:**
```
==========================================
   🚀 STACKY BACKUP ASSISTANT
==========================================
📂 Menyiapkan folder backup...
📦 Memindahkan file...
✅ Backup Selesai!
```

---

### 3. **migrate.sh** - Migrasi Project
Script untuk migrasi project dengan smart exclusion (tidak membawa node_modules, database, .git).

**Fungsi:**
- Menggunakan `rsync` untuk transfer cepat
- Auto-install rsync jika belum ada
- Exclude folder besar (node_modules, database)
- Preserve permission dan metadata file

**Cara Pakai:**
```bash
bash migrate.sh
```

**Output yang diharapkan:**
```
==========================================
   🚀 STACKY MIGRATION ASSISTANT
==========================================
📂 Menyiapkan folder tujuan...
⚙️  Menginstall rsync...
📦 Memindahkan file...
✅ Migrasi Selesai!
```

---

## 📋 Konfigurasi Paths

Sebelum menjalankan script, pastikan path sudah sesuai dengan setup Anda:

| Script | Variable | Default Value | Keterangan |
|--------|----------|---------------|-----------|
| `deploy.sh` | `SOURCE_PATH` | `/sdcard/stacky-new` | Lokasi project di Storage |
| `deploy.sh` | `DEST_PATH` | `$HOME/stacky-new` | Lokasi di Termux |
| `backup.sh` | `SOURCE_DIR` | `$HOME/stacky-new` | Folder yang di-backup |
| `backup.sh` | `DEST_DIR` | `/sdcard/stacky-backup` | Folder backup tujuan |
| `migrate.sh` | `SOURCE_DIR` | `/sdcard/stacky-new` | Source migration |
| `migrate.sh` | `DEST_DIR` | `$HOME/stacky-system` | Destination migration |

**Cara mengubah path:**
Edit file `.sh` dengan text editor, cari variable yang ingin diubah, dan sesuaikan dengan path Anda.

---

## 🚀 Quick Start untuk Termux

1. **Copy project ke storage Android:**
   - Download project dari GitHub atau komputer
   - Letakkan di `/sdcard/stacky-new` atau sesuai `SOURCE_PATH`

2. **Buka Termux dan jalankan deploy:**
   ```bash
   cd ~
   bash deploy.sh
   ```

3. **Tunggu sampai selesai** (bisa 5-10 menit tergantung koneksi)

4. **Jalankan aplikasi:**
   ```bash
   cd ~/stacky-new
   npm start
   ```

---

## ⚠️ Troubleshooting

### ❌ "Permission denied"
```bash
chmod +x deploy.sh backup.sh migrate.sh
```

### ❌ "rsync: command not found"
Jalankan di Termux:
```bash
pkg install rsync
```

### ❌ "npm: command not found"
Jalankan di Termux:
```bash
pkg install nodejs
```

### ❌ Disk penuh
Hapus cache dan backup lama:
```bash
rm -rf ~/node_modules
rm -rf /sdcard/stacky-backup/*
```

---

## 📝 Notes

- Script ini dibuat khusus untuk Termux (Android)
- Pastikan storage Android sudah ter-mount dengan benar
- Jalankan `termux-setup-storage` jika belum pernah
- Gunakan `bash scriptname.sh` bukan `sh scriptname.sh` untuk compatibility

---

**Last Updated:** February 2026
**For Project:** Stacky System - Node.js + Express + JSON Database
