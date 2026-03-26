# 📖 Receipt Template Customization Guide

**Date:** February 5, 2026  
**Level:** Intermediate  
**Time to Read:** 5 minutes

## 🎯 Objective
Panduan lengkap untuk memahami dan mengkustomisasi receipt (struk) template sesuai kebutuhan bisnis.

## 📋 Quick Start

### Step 1: Access Settings Page
1. Login ke dashboard
2. Klik **Settings** di menu utama
3. Scroll ke section **Receipt Templates**

### Step 2: Choose Template to Edit
Ada 4 template yang bisa di-customize:
- **Template A (ID)** - Pesan pending (Bahasa Indonesia)
- **Template B (ID)** - Pesan sukses (Bahasa Indonesia)  
- **Template A (EN)** - Pesan pending (Bahasa Inggris)
- **Template B (EN)** - Pesan sukses (Bahasa Inggris)

### Step 3: Edit Template
1. Click textarea template yang ingin diedit
2. Edit teks sesuai keinginan
3. Gunakan placeholder dari daftar yang tersedia
4. Click **Save Settings**

### Step 4: Preview
1. Buat order baru atau buka order existing
2. Lihat preview receipt di modal /orders
3. Semua placeholder harus ter-replace dengan data real

## 🔤 Placeholder Reference

### Complete Placeholder List

| Placeholder | Value | Example |
|---|---|---|
| `%ORDER_ID%` | Order ID number | OD000000152486346 |
| `%ITEM%` | Product name | Starlight Card |
| `%BUYER%` | Buyer name | Pembeli1 |
| `%TARGET_FULL%` | Full target account info | 123456789 (Zone 1) PlayerName |
| `%TARGET_NICK%` | Target account nickname | PlayerName |
| `%TARGET_ID%` | Target game ID | 123456789 |
| `%SENDER_NICK%` | Sender account nicknames (comma-separated) | arda1,arda2 |
| `%SENDER_ID%` | Sender game IDs (comma-separated) | 1604789527(4458),1601810630(4457) |
| `%DATE%` | Full date with time | 5/2/2026, pukul 15:00 WIB |
| `%DATE_ID%` | Date in ID format | 5/2/2026 |
| `%DATE_EN%` | Date in English format | Feb 5, 2026 |
| `%SENDER_LIST%` | Formatted sender list | Nick : arda1\nId : xxx... |

### Special Placeholder: %SENDER_LIST%

Placeholder ini special karena auto-format:

**Single Account:**
```
Nick : arda1
Id     : 1604789527(4458)
```

**Multiple Accounts:**
```
1. Nick : arda1
   Id     : 1604789527(4458)
2. Nick : arda2
   Id     : 1601810630(4457)
```

## 📝 Template Examples

### Example 1: Professional Receipt

```
════════════════════════════════════
           INVOICE PESANAN
════════════════════════════════════

No. Pesanan    : %ORDER_ID%
Produk         : %ITEM%
Pembeli        : %BUYER%
Target Akun    : %TARGET_NICK% (%TARGET_ID%)
Tanggal Pesan  : %DATE_ID%

Instruksi Pengiriman:
%SENDER_LIST%

════════════════════════════════════
Terima kasih telah berbelanja!
════════════════════════════════════
```

### Example 2: Simple Instructions

```
Halo %BUYER%,

Pesanan %ITEM% Anda untuk %TARGET_NICK% sudah diterima.

Nomor Pesanan : %ORDER_ID%
Tanggal       : %DATE%

Informasi Pengirim:
%SENDER_LIST%

Harap konfirmasi penerimaan item.
Terima kasih!
```

### Example 3: Detailed Format

```
╔════════════════════════════════╗
║  DETAIL TRANSAKSI #%ORDER_ID%     ║
╚════════════════════════════════╝

📦 INFORMASI BARANG
   Produk: %ITEM%
   Untuk: %TARGET_FULL%
   
💰 PEMBELI
   Nama: %BUYER%
   
📤 DATA PENGIRIM
%SENDER_LIST%

📅 WAKTU
   Dipesan: %DATE%
   Tanggal: %DATE_ID%
   
────────────────────────────────
Perhatian: Harap add akun pengirim
sebagai teman untuk mempercepat
pengiriman.
════════════════════════════════
```

### Example 4: Minimal

```
Order: %ORDER_ID%
Item: %ITEM%
To: %TARGET_NICK%
By: %SENDER_NICK%
Date: %DATE_ID%
```

## ✏️ Best Practices

### 1. Use Newlines for Readability
```javascript
// GOOD - Easy to read
Title: %ORDER_ID%
Item: %ITEM%

// LESS GOOD - All in one line
Title: %ORDER_ID% Item: %ITEM%
```

### 2. Fallback to Hyphens
Semua placeholder otomatis fallback ke `-` jika data tidak ada:
```
%SENDER_LIST% → Nick : -
                Id     : -
```

### 3. Use Appropriate Placeholder
```javascript
// GOOD - Use specific placeholder
Target: %TARGET_NICK% (%TARGET_ID%)

// REDUNDANT - Use full data (sudah include nickname & ID)
Target: %TARGET_FULL%
```

### 4. Test with COMBO Orders
Pastikan template work dengan:
- Single account: `%SENDER_NICK%` = "arda1"
- Multiple accounts: `%SENDER_LIST%` = formatted list

### 5. Consider Both Languages
Edit semua 4 template untuk consistency:
- A_ID, B_ID (Indonesia)
- A_EN, B_EN (English)

## 🔍 Troubleshooting

### Problem: Placeholder not replaced (shows %ORDER_ID%)

**Cause:** Typo atau placeholder tidak supported

**Solution:**
1. Check daftar placeholder yang tersedia
2. Pastikan spelling benar (case-sensitive: %ORDER_ID% bukan %order_id%)
3. Reload page & test lagi

### Problem: SENDER_LIST shows "-"

**Cause:** Tidak ada data sender atau format salah

**Solution:**
1. Buat order dengan akunAdmin yang valid
2. Check order di database, pastikan sender_nick ada
3. Gunakan `%SENDER_NICK%` langsung sebagai fallback

### Problem: Dates show "-"

**Cause:** Date formatting error atau missing order.created_at

**Solution:**
1. Gunakan `%DATE%` (yang sudah include time)
2. Atau gunakan `%DATE_ID%` untuk format Indonesia

### Problem: Receipt tidak ter-update

**Cause:** Browser cache atau settings belum tersimpan

**Solution:**
1. Clear browser cache (Ctrl+Shift+Delete)
2. Reload page /orders
3. Cek di browser console untuk errors
4. Check database apakah settings sudah update

## 🧪 Testing Template

### Manual Testing

```
1. Edit Template A (ID):
   "Test Order: %ORDER_ID%\nItem: %ITEM%\nTarget: %TARGET_NICK%"

2. Buat order baru

3. Open /orders, lihat active order

4. Expected:
   "Test Order: OD000000152486346
    Item: Starlight Card
    Target: PlayerName"

5. Jika semua benar → Template OK
```

### Edge Cases to Test

```javascript
// Test 1: COMBO Order
- qty: 2
- akunAdmin: "arda1,arda2"
- Expected: SENDER_LIST show both accounts

// Test 2: Special Characters
- buyer: "Budi & Tini"
- item: "Starlight™ Card"
- Expected: Characters preserved

// Test 3: Long Target Nickname
- target: "123456 (Zone 99) VeryLongPlayerNickname"
- Expected: Full nickname displayed

// Test 4: Missing Data
- No sender_id
- Expected: SENDER_LIST show "-"
```

## 🎨 Formatting Tips

### Use Emojis for Visual Appeal
```
📦 Item: %ITEM%
👤 Target: %TARGET_NICK%
📝 No: %ORDER_ID%
📅 Date: %DATE_ID%
```

### Use ASCII Art for Headers
```
╔════════════════════════╗
║   RECEIPT PESANAN      ║
╚════════════════════════╝
```

### Use Spacing for Readability
```
// GOOD - with spacing
No. Pesanan : %ORDER_ID%
Item        : %ITEM%
Target      : %TARGET_NICK%

// LESS GOOD - cramped
No.:%ORDER_ID%
Item:%ITEM%
Target:%TARGET_NICK%
```

## 📊 Real-World Examples

### E-Commerce Store Template

```
═══════════════════════════════
    TOKO ONLINE - INVOICE
═══════════════════════════════

Invoice #%ORDER_ID%
Tanggal: %DATE_ID%

─────────────────────────────
BARANG YANG DIPESAN:
%ITEM%

TUJUAN PENGIRIMAN:
%TARGET_NICK% (%TARGET_ID%)
Account Zone: %TARGET_FULL%

─────────────────────────────
PENGIRIM:
%SENDER_LIST%

─────────────────────────────
PEMBELI: %BUYER%

CATATAN PENTING:
Harap tambahkan akun pengirim
sebagai friend untuk mempercepat
proses pengiriman item.

═════════════════════════════
Terima kasih! 🙏
═════════════════════════════
```

### Minimalist Game Delivery

```
DELIVERY NOTICE
Order: %ORDER_ID%
Item: %ITEM%
To: %TARGET_NICK%
Sender: %SENDER_NICK%
Date: %DATE%
```

### Corporate Format

```
TRANSACTION RECEIPT
━━━━━━━━━━━━━━━━━━━━━━━━━━

Transaction ID : %ORDER_ID%
Purchaser      : %BUYER%
Product        : %ITEM%
Recipient      : %TARGET_FULL%
Date           : %DATE%

DELIVERY AGENT
%SENDER_LIST%

REMARKS
Add the above account(s) as friend
for faster delivery confirmation.

Status: PENDING
━━━━━━━━━━━━━━━━━━━━━━━━━━
```

## 🔗 Related Documentation

- [RECEIPT_TEMPLATE_SYSTEM.md](../FEATURES/RECEIPT_TEMPLATE_SYSTEM.md) - Technical reference
- [RECEIPT_PLACEHOLDER_FIX.md](../FIXES/RECEIPT_PLACEHOLDER_FIX.md) - Implementation details
- [RECEIPT_FLOW.md](../ARCHITECTURE/RECEIPT_FLOW.md) - How it works behind scenes

## 💡 Quick Tips

- ✅ Always test template with real order
- ✅ Use `%SENDER_LIST%` untuk multiple accounts
- ✅ Check semua 4 template untuk consistency
- ✅ Use emoji untuk visual appeal
- ✅ Test edge cases (long names, special chars)
- ❌ Don't hardcode account names (use placeholders)
- ❌ Don't forget newlines untuk readability
- ❌ Don't mix placeholder formats

## 📞 Support

Jika ada pertanyaan atau issue dengan template:
1. Check Troubleshooting section
2. Review existing templates
3. Test dengan manual order
4. Check browser console untuk errors
