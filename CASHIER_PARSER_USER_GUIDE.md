# Panduan Menggunakan Fitur Parser Kasir

**Versi**: 1.0  
**Tanggal**: 26 Maret 2026

---

## 🎯 Apa itu Parser Kasir?

Parser Kasir adalah fitur yang memungkinkan Anda **mengambil data dari order yang sudah selesai** dan **otomatis mengisinya ke form kasir**. Ini berguna ketika Anda ingin mengulangi input order yang sama.

**Keuntungan**:
- ✅ Tidak perlu mengetik ulang semua data
- ✅ Mengurangi kesalahan input
- ✅ Data masih dapat diedit sebelum diproses
- ✅ Proses lebih cepat

---

## 📋 Data Apa yang Diparse?

Fitur parser akan **otomatis mengisi** field-field berikut:

| Data | Contoh |
|------|--------|
| **Nomor Pesanan** | OD000000154383657 |
| **Produk** | Starlight Card (7 Hari) |
| **Jumlah** | 1 |
| **Target ID** | 594867331 |
| **Zone ID** | 8380 |
| **Username** | Alletaa. |
| **Pembeli** | RAG CHANNEL |
| **Akun Sumber Stok** | Admin1, Admin2 |
| **Harga Penjualan** | Rp 34.500 (jika ada override) |
| **Alasan Override** | Permintaan customer |

---

## 🚀 Cara Menggunakan (Step-by-Step)

### Step 1️⃣: Buka Halaman Pesanan
1. Buka aplikasi STACKY
2. Klik menu **"Pesanan"** (atau "Status Order")

### Step 2️⃣: Cari Order yang Sudah Selesai
1. Arahkan ke tab **"Riwayat"**
2. Cari order dengan status **"DONE"** (hijau)
3. Klik order yang ingin Anda ulangi

**Contoh**: Order dari "RAG CHANNEL" dengan Starlight Card

### Step 3️⃣: Buka Modal Detail
Modal akan muncul menampilkan:
- Detail pesanan (produk, target, pembeli)
- Struk yang sudah tersimpan
- Tombol aksi

### Step 4️⃣: Klik "Input Ulang di Kasir" ⭐
Anda akan melihat tombol **biru** bertulisan:
```
▶ Input Ulang di Kasir
```

**Klik tombol ini!**

### Step 5️⃣: Tunggu Data Dimuat
Sistem akan:
1. Mengambil data order dari database
2. Mengalihkan Anda ke halaman **Kasir**
3. Otomatis mengisi semua field

Anda akan melihat notifikasi hijau:
```
✅ Data Dimuat!
Order OD000000154383657 sudah diisi ke form. 
Kamu masih bisa mengubah data sebelum process.
```

### Step 6️⃣: Review Data (Opsional)
Setiap field dapat Anda **edit**:
- Ubah produk? ✅ Bisa
- Ubah jumlah? ✅ Bisa
- Ubah target? ✅ Bisa
- Ubah pembeli? ✅ Bisa
- Ubah akun sumber? ✅ Bisa
- Ubah harga? ✅ Bisa

### Step 7️⃣: Proses Order
Setelah semuanya sesuai:
1. Klik tombol **"Proses Order"** (biru di bawah)
2. Sistem akan memproses seperti order normal
3. Selesai! ✅

---

## 🎨 Interface Overview

### Modal Order (Halaman Pesanan)
```
┌─────────────────────────────────────┐
│ Detail Pesanan                      │
│                                     │
│ Starlight Card · 594867331 (8380)   │
│                                     │
│ [...Info Detail...]                 │
│ [...Struk...]                       │
│                                     │
│ [Tombol - Tombol Lain]              │
│                                     │
│ ┌─────────────────────────────────┐ │
│ │ ▶ Input Ulang di Kasir  ⭐NEW   │ │  ← CLICK INI!
│ └─────────────────────────────────┘ │
│                                     │
│ [Tutup]                             │
└─────────────────────────────────────┘
```

### Form Kasir (Setelah Parse)
```
KASIR
═══════════════════════════════════════

📄 Data Pesanan
├─ Produk: [Starlight Card (7 Hari)] ✅ Terisi
├─ Total Beban: [300] DM
├─ Jumlah: [1]     ┌───┬─┬───┐ ✅ Terisi
│                   │ 1 │-│ + │
│                   └───┴─┴───┘
├─ Harga Jual: Rp 30.000
├─ ID Pesanan: [OD000000154383657]    ✅ Terisi
├─ Target ID: [594867331]              ✅ Terisi
├─ Zone: [8380]                        ✅ Terisi
└─ Nickname: [Alletaa.]                ✅ Terisi

📦 Sumber Stok
└─ [admin_nick1 - Sisa 5000 DM]        ✅ Terisi

👤 Data Pembeli
└─ [RAG CHANNEL]                       ✅ Terisi

[Proses Order] ← Klik untuk submit
```

---

## ⚙️ Detail Form Input

### 1️⃣ Produk/Layanan
- **Type**: Dropdown select
- **Terisi dari**: Nama produk order
- **Bisa diubah**: Ya ✅
- **Action**: Change → otomatis recalculate total beban

### 2️⃣ Jumlah Pesanan
- **Type**: Number input dengan +/- button
- **Terisi dari**: Extract dari format "Nx Product"
- **Bisa diubah**: Ya ✅
- **Action**: Change → otomatis recalculate total beban

### 3️⃣ Total Beban (DM)
- **Type**: Number input (readonly)
- **Rumus**: qty × harga_per_produk
- **Update**: Otomatis saat qty/produk berubah

### 4️⃣ Harga Jual Penjual
- **Type**: Text display
- **Terisi dari**: Harga default produk
- **Opsi Override**: Toggle checkbox "Ubah harga penjualan?"
- **Bisa diubah**: Ya (dengan checkbox) ✅

### 5️⃣ Nomor Pesanan (ID Transaksi)
- **Type**: Text input (required)
- **Terisi dari**: order.id
- **Bisa diubah**: Ya ✅
- **Validasi**: Harus unik (tidak boleh duplikat)

### 6️⃣ Target (ID Game & Zone)
- **ID Game**:
  - Terisi dari: Extract dari target_data
  - Bisa diubah: Ya ✅
  - Required: Ya
  
- **Zone ID**:
  - Terisi dari: Extract dari target_data  
  - Bisa diubah: Ya ✅
  - Required: Ya

- **Nickname**:
  - Terisi dari: Extract dari target_data
  - Bisa diubah: Ya ✅

### 7️⃣ Sumber Stok (Akun Admin)
- **Type**: Dropdown select
- **Terisi dari**: Nama akun yang kirim
- **Filter**: Hanya akun dengan saldo cukup
- **Bisa diubah**: Ya ✅
- **Required**: Ya

### 8️⃣ Nama Pembeli
- **Type**: Text input (required)
- **Terisi dari**: order.buyer_name
- **Bisa diubah**: Ya ✅
- **Hint**: Gunakan nama dari Itemku

---

## 🔄 Skenario Penggunaan

### Skenario 1: Order Sama, Pembeli Beda

**Situasi**: Customer A beli Starlight Card, sekarang Customer B mau beli produk yang sama pada target game dan zone yang sama.

**Langkah**:
1. Klik order dari Customer A → "Input Ulang di Kasir"
2. Form terisi otomatis dengan detail game & zone
3. Ubah field "Nama Pembeli" → Customer B
4. Ubah field "Nomor Pesanan" → Order ID baru
5. Klik "Proses Order" ✅

**Benefit**: Lebih cepat, tidak perlu input target ID & zone lagi!

---

### Skenario 2: Order Sama, Akun Sumber Beda

**Situasi**: Stok Starlight Card habis di akun Admin1, gunakan Admin2.

**Langkah**:
1. Klik order lama → "Input Ulang di Kasir"
2. Form terisi dengan akun Admin1
3. Dropdown "Sumber Stok" → Pilih Admin2
4. Sistem otomatis validate
5. Klik "Proses Order" ✅

**Benefit**: Gaya mudah ganti sumber stok tanpa input ulang!

---

### Skenario 3: Ubah Harga

**Situasi**: Harga jual berubah (ada diskon/promo).

**Langkah**:
1. Klik order → "Input Ulang di Kasir"
2. Form terisi dengan harga lama
3. Centang checkbox "Ubah harga penjualan?"
4. Isi harga baru
5. Isi alasan (opsional)
6. Klik "Proses Order" ✅

**Benefit**: Otomatis track kapan harga berubah!

---

## ⚠️ Apa yang TIDAK Diubah saat Parse

Data berikut **TIDAK diisi** oleh parser (untuk keamanan):

- ❌ **Status order** (tetap PENDING/DONE sesuai kondisi)
- ❌ **Tanggal order** (tetap dengan tanggal original)
- ❌ **Data pembeli lama** (bisa diubah manual)
- ❌ **Timestamp** (diciptakan baru saat process)

---

## 🚨 Error Handling

### Error: "Order tidak ditemukan"
**Penyebab**: Order yang diklik tidak ada di database

**Solusi**:
- Refresh halaman pesanan
- Cek apakah order masih dalam riwayat
- Hubungi admin jika masalah berlanjut

### Error: "Data tidak lengkap"
**Penyebab**: Beberapa field order kosong/invalid

**Solusi**:
- Kosongkan field yang tidak valid
- Isi manual field yang kosong
- Proceed dengan data yang ada

### Error: "Akun tidak ditemukan"
**Penyebab**: Akun sumber stok dihapus/tidak aktif

**Solusi**:
- Pilih akun lain dari dropdown
- Atau hubungi admin untuk cek akun

---

## 💡 Tips & Tricks

### ✨ Tip 1: Bulk Input Cepat
Jika ada banyak order sama dari pembeli berbeda:
1. Parse order pertama → ubah pembeli & ID transaksi → process
2. Ulangi untuk pembeli berikutnya (lebih cepat!)

### ✨ Tip 2: History Audit
Data parsing tersimpan di "Pesanan" → mudah lihat riwayat

### ✨ Tip 3: Mobile-Friendly
Parser bekerja di mobile! Cocok untuk on-the-go input

### ✨ Tip 4: Keyboard Shortcuts
- Tab key buat navigate antar field
- Enter di field nomor pesanan buat next field
- Shift+Tab buat balik ke field sebelumnya

---

## ❓ FAQ

### Q: Apakah parser membuat order baru atau edit order lama?
**A**: Parser membuat order **baru**. Order lama tetap di riwayat.

### Q: Bisakah membatalkan saat data sudah terisi?
**A**: Bisa! Refresh halaman atau klik "Kembali". Data hilang, tidak ada perubahan database.

### Q: Apakah parse bisa dilakukan berkali-kali pada order yang sama?
**A**: Bisa! Setiap kali parse mengambil fresh data dari database.

### Q: Bagaimana jika ada field yang tidak muncul?
**A**: Kemungkinan field itu kosong di order lama. Isi manual saat di form kasir.

### Q: Apakah parser mengubah order lama?
**A**: **Tidak**. Parser hanya baca data, tidak mengubah order lama. Order lama tetap "DONE".

### Q: Bisa parse dari order yang masih aktif (belum selesai)?
**A**: **Tidak**. Parser hanya bekerja pada order yang sudah "DONE" (selesai).

### Q: Apakah data yang diparse terenkripsi?
**A**: Data tersimpan di localStorage browser. Refresh browser = hilang. Tidak tersimpan di server.

---

## 🔒 Keamanan

### Data Privacy
- Parser data disimpan di **localStorage browser** (temporary)
- Hilang saat Anda refresh atau tutup tab
- **TIDAK** tersimpan di server database
- Setiap user hanya lihat data mereka sendiri

### Validasi
- Parser hanya bisa untuk order yang sudah DONE
- Order ID divalidasi sebelum parse
- Invalid data tidak bisa diprocess

---

## 📞 Support

### Sesuatu error?
1. **Check lokasi**: Apakah order ada di tab "Riwayat"?
2. **Check status**: Apakah status order "DONE" (hijau)?
3. **Refresh**: Coba refresh halaman pesanan
4. **Console**: Buka DevTools (F12) lihat console errors

### Lapor issue:
- Tulis detail error di admin panel feedback
- Atau hubungi developer

---

## 📝 Changelog

### Version 1.0 (26 Maret 2026)
- ✅ Fitur parser dasar untuk completed orders
- ✅ Auto-populate form cashier
- ✅ Smart parsing untuk quantity & target
- ✅ Price override detection
- ✅ Toast notification
- ✅ Full edit capability

---

**Happy Parsing! 🎉**

Fitur ini dirancang untuk mempercepat inputan data tanpa mengorbankan akurasi.  
Gunakan dengan bijak!
