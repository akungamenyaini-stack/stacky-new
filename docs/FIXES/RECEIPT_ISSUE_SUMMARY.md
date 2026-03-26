# 📋 RINGKASAN ANALISA RECEIPT TEMPLATE

## 🎯 KESIMPULAN SINGKAT

Ada **MISMATCH** antara template yang disimpan di `settings.json` dengan logic replacement di `OrderController.getReceipt()`.

### Template menggunakan placeholder:
```
%ORDER_ID%, %ITEM%, %TARGET_FULL%, %TARGET_NICK%, %TARGET_ID%, 
%DATE_ID%, %DATE_EN%, %SENDER_LIST%, %BUYER%, %SENDER_NICK%, %SENDER_ID%, %DATE%
```

### Code hanya replace:
```
%BUYER%, %ITEM%, %SENDER_NICK%, %SENDER_ID%, %DATE%
```

### **7 placeholder tidak ter-replace!**

---

## 🔍 DETAIL MASALAH

### **File yang Bermasalah:**
- `src/controllers/OrderController.js` → Method `getReceipt()` (Lines 206-235)

### **Placeholder yang Tidak Ter-replace:**

| No | Placeholder | Dipakai di | Seharusnya Isi | Status |
|:--:|-------------|-----------|----------------|--------|
| 1 | `%ORDER_ID%` | Template A & B | OD202601051430 | ❌ MISSING |
| 2 | `%TARGET_FULL%` | Template A | 123456789 (Zone 1) Swordmaster | ❌ MISSING |
| 3 | `%TARGET_NICK%` | Template B | Swordmaster | ❌ MISSING |
| 4 | `%TARGET_ID%` | Template B | 123456789 | ❌ MISSING |
| 5 | `%DATE_ID%` | Template A | 5/2/2026 | ❌ MISSING |
| 6 | `%DATE_EN%` | Template A (EN) | Feb 5, 2026 | ❌ MISSING |
| 7 | `%SENDER_LIST%` | Template A (multi-sender) | Akun1 (ID: 987) - 300 DM \n Akun2 (ID: 654) - 300 DM | ❌ MISSING |

---

## 📍 LOKASI MASALAH

### Settings di Database:
**File:** `database/core/settings.json`
- receipt_template_a_id (4 baris)
- receipt_template_b_id (6 baris)
- receipt_template_a_en
- receipt_template_b_en

Semua menggunakan placeholder lengkap yang expect semua 12 variabel di-replace.

### Code Logic:
**File:** `src/controllers/OrderController.js` Lines 206-235
```javascript
static getReceipt(order, type, lang) {
    // ... extracting data ...
    const replace = (t) => (t || '')
        .replace(/%BUYER%/g, ...)
        .replace(/%ITEM%/g, ...)
        .replace(/%SENDER_NICK%/g, ...)
        .replace(/%SENDER_ID%/g, ...)
        .replace(/%DATE%/g, ...);    // ← Hanya 5 replacement
    
    // Seharusnya ada 7 lagi!
}
```

---

## 💥 HASIL YANG TERLIHAT USER

### Skenario: Order selesai, user buka /orders page

**Struk Receipt mereka akan tampil:**
```
Halo,

Pesanan Anda %ORDER_ID% telah berhasil dikirim.       ← Placeholder tidak ter-replace!

Detail Pengiriman:
• Nama item  : Starlight Card
• Dikirim ke  : %TARGET_NICK%                         ← Placeholder tidak ter-replace!
• ID Akun      : %TARGET_ID%                          ← Placeholder tidak ter-replace!

Terima kasih telah berbelanja...
```

**User:** "Kenapa receipt ada `%ORDER_ID%` dll? Bug ya?" 😕

---

## 🔧 YANG PERLU DIPERBAIKI

### Data yang ada di order object:
```javascript
{
    id: "OD202601051430",                          // ← Ada
    target_data: "123456789 (Zone 1) Swordmaster", // ← Ada
    target_id_search: "123456789",                 // ← Ada
    sender_nick: "AKUN1,AKUN2",                    // ← Ada
    sender_id: "987,654",                          // ← Ada
    deduction_breakdown: {                         // ← Ada (dari Issue #2 fix)
        "AKUN1": 300,
        "AKUN2": 300
    }
}
```

**Semua data tersedia!** Tinggal di-replace di `getReceipt()`.

### Apa yang perlu ditambahkan ke getReceipt():

1. **Replace `%ORDER_ID%`** dengan `order.id`
2. **Replace `%TARGET_FULL%`** dengan `order.target_data`
3. **Replace `%TARGET_NICK%`** dengan parsing dari `order.target_data` (ambil nama pemain)
4. **Replace `%TARGET_ID%`** dengan `order.target_id_search`
5. **Replace `%DATE_ID%`** dengan format tanggal Indonesia (5/2/2026)
6. **Replace `%DATE_EN%`** dengan format tanggal English (Feb 5, 2026)
7. **Replace `%SENDER_LIST%`** dengan generate dari `deduction_breakdown` (untuk COMBO orders)

---

## 📊 DAMPAK BISNIS

### Untuk Single Account Order (qty=1):
- Placeholder `%ORDER_ID%`, `%TARGET_NICK%`, `%TARGET_ID%` tidak ter-replace
- **Impact:** Receipt tidak profesional, user bingung

### Untuk COMBO Order (qty>1):
- Plus `%SENDER_LIST%` tidak ter-generate (totally empty atau tetap placeholder)
- **Impact:** User tidak tahu akun mana aja yang dipakai untuk pengiriman

---

## ✅ CHECKLIST UNTUK FIX

### Backend (OrderController.getReceipt):
- [ ] Extract `order.id` dan tambahkan replace untuk `%ORDER_ID%`
- [ ] Extract `order.target_data` dan tambahkan replace untuk `%TARGET_FULL%`
- [ ] Parse `order.target_data` untuk dapatkan target_nick (nama pemain)
- [ ] Extract `order.target_id_search` dan replace `%TARGET_ID%`
- [ ] Generate `%TARGET_NICK%` dari parsing target_data
- [ ] Buat `%DATE_ID%` format (d/m/y) dan `%DATE_EN%` format (Month Day, Year)
- [ ] Generate `%SENDER_LIST%` dari `order.deduction_breakdown` atau `sender_nick/sender_id`
- [ ] Test untuk single account order
- [ ] Test untuk COMBO order (multiple accounts)

### Frontend (orders.ejs):
- [ ] Tampilkan receipt dengan benar (biasanya sudah base64 encoded)
- [ ] Test rendering struk

---

## 📁 FILES TERKAIT

| File | Role | Issue |
|------|------|-------|
| `src/controllers/OrderController.js` | Main logic | Missing 7 placeholder replacements |
| `database/core/settings.json` | Templates | Sudah benar, ada semua placeholder |
| `views/settings.ejs` | UI untuk edit template | Sudah benar |
| `views/orders.ejs` | Display receipt | Likely OK, terserah apakah receipt di-generate benar |
| `src/models/Setting.js` | Read settings | Sudah benar |
| `src/models/Order.js` | Store receipt_data | Sudah benar |

---

## 🎯 PRIORITY

🔴 **HIGH** - Receipt template tidak berfungsi dengan baik
- User akan lihat placeholder text yang tidak ter-replace
- Terlihat unprofessional
- User bingung dengan informasi order mereka

---

**KESIMPULAN:** Masalahnya jelas dan sederhana:
- Template sudah bagus dan lengkap di settings.json
- Code replacement logic kurang lengkap di OrderController.getReceipt()
- Perlu tambah 7 line `.replace()` untuk handle semua placeholder

