# 🚨 CONTOH HASIL RECEIPT YANG BERMASALAH

## SKENARIO: User membuat order Starlight Card, qty=2 (COMBO 2 akun)

### Order Data:
```javascript
{
    id: "OD202601051430",
    item_name: "Starlight Card",
    target_data: "123456789 (Zone 1) Swordmaster",
    target_id_search: "123456789",
    buyer_name: "Ahmad",
    executor: "AKUN_GUDANG_1,AKUN_GUDANG_2",
    sender_nick: "AKUN_GUDANG_1,AKUN_GUDANG_2",
    sender_id: "987,654",
    nominal: 600,
    qty: 2,
    deduction_breakdown: {
        "AKUN_GUDANG_1": 300,
        "AKUN_GUDANG_2": 300
    }
}
```

---

## HASIL RECEIPT SAAT INI (BERMASALAH) 🔴

### Receipt Template B (Bukti Pengiriman):

**DIHARAPKAN:**
```
Halo,

Pesanan Anda OD202601051430 telah berhasil dikirim.

Detail Pengiriman:
• Nama item  : Starlight Card
• Dikirim ke  : Swordmaster
• ID Akun      : 123456789

Terima kasih telah berbelanja di Imam Store!
Jangan ragu untuk melihat katalog kami untuk produk lain dan promo menarik.

Kami menantikan pesanan Anda berikutnya.
Selamat bermain! 🌟
```

**YANG TERJADI SAAT INI:**
```
Halo,

Pesanan Anda %ORDER_ID% telah berhasil dikirim.          ❌ Tidak di-replace

Detail Pengiriman:
• Nama item  : Starlight Card
• Dikirim ke  : %TARGET_NICK%                            ❌ Tidak di-replace
• ID Akun      : %TARGET_ID%                             ❌ Tidak di-replace

Terima kasih telah berbelanja di Imam Store!
Jangan ragu untuk melihat katalog kami untuk produk lain dan promo menarik.

Kami menantikan pesanan Anda berikutnya.
Selamat bermain! 🌟
```

---

## HASIL RECEIPT TEMPLATE A (ADD FRIEND) 🔴

**DIHARAPKAN (untuk informasi add friend):**
```
==============================
      DETAIL PESANAN
==============================

DATA PESANAN
No.       : OD202601051430
Item      : Starlight Card
Target    : 123456789 (Zone 1) Swordmaster
Tgl kirim : 5/2/2026

INFO PENGIRIM
Akun: AKUN_GUDANG_1 (ID: 987) - 300 DM
Akun: AKUN_GUDANG_2 (ID: 654) - 300 DM
------------------------------
PENTING:
Silakan tambahkan akun diatas sebagai teman (add friend).
==============================
```

**YANG TERJADI SAAT INI:**
```
==============================
      DETAIL PESANAN
==============================

DATA PESANAN
No.       : %ORDER_ID%                               ❌ Tidak di-replace
Item      : Starlight Card
Target    : %TARGET_FULL%                            ❌ Tidak di-replace
Tgl kirim : %DATE_ID%                                ❌ Tidak di-replace

INFO PENGIRIM
%SENDER_LIST%                                        ❌ Tidak di-replace (EMPTY)
------------------------------
PENTING:
Silakan tambahkan akun diatas sebagai teman (add friend).
==============================
```

---

## MASALAH DARI SISI USER 👀

### Ketika membuka /orders page:

**User akan lihat:**
```
Status: DONE ✓

Bukti Pengiriman:
┌─────────────────────────────────────┐
│ Halo,                               │
│                                     │
│ Pesanan Anda %ORDER_ID% telah...   │ ← ANEH! Ada %ORDER_ID%
│                                     │
│ Detail Pengiriman:                 │
│ • Nama item  : Starlight Card      │
│ • Dikirim ke  : %TARGET_NICK%      │ ← ANEH! Ada %TARGET_NICK%
│ • ID Akun      : %TARGET_ID%       │ ← ANEH! Ada %TARGET_ID%
│                                     │
│ Terima kasih telah berbelanja...   │
└─────────────────────────────────────┘
```

**User bingung:** "Kenapa struk nya masih ada placeholder %ORDER_ID% dll? Ini bug ya?"

---

## DIAGRAM ALUR MASALAH

```
ORDER DIBUAT
    ↓
order.id = "OD202601051430"
order.target_data = "123456789 (Zone 1) Swordmaster"
order.sender_nick = "AKUN_GUDANG_1,AKUN_GUDANG_2"
order.deduction_breakdown = {...}
    ↓
ORDER SELESAI → finish() dipanggil
    ↓
generateReceiptText(order)
    ↓
getReceipt(order, 'B', 'id')
    ↓
Template: "Pesanan %ORDER_ID% telah dikirim..."
    ↓
Replace logic di code hanya:
    - %ITEM% → Starlight Card ✅
    - %BUYER% → Ahmad ✅
    - %SENDER_NICK% → AKUN_GUDANG_1,AKUN_GUDANG_2 ✅
    - %SENDER_ID% → 987,654 ✅
    - %DATE% → 5/2/2026 15:00 ✅
    ↓
TAPI TIDAK replace:
    - %ORDER_ID% → TETAP %ORDER_ID% ❌
    - %TARGET_NICK% → TETAP %TARGET_NICK% ❌
    - %TARGET_ID% → TETAP %TARGET_ID% ❌
    - %TARGET_FULL% → TETAP %TARGET_FULL% ❌
    - %DATE_ID% → TETAP %DATE_ID% ❌
    - %DATE_EN% → TETAP %DATE_EN% ❌
    - %SENDER_LIST% → TETAP KOSONG ❌
    ↓
Receipt saved dengan placeholder belum di-replace
    ↓
Ditampilkan di /orders → User lihat aneh
```

---

## PENYEBAB ROOT

**File:** `src/controllers/OrderController.js` (Method getReceipt)

```javascript
// HANYA REPLACE INI:
const replace = (t) => (t || '')
    .replace(/%BUYER%/g, (order.buyer_name || '-').toString())
    .replace(/%ITEM%/g, (order.item_name || '-').toString())
    .replace(/%SENDER_NICK%/g, nick)
    .replace(/%SENDER_ID%/g, gameId)
    .replace(/%DATE%/g, dateString);

// MISSING: 7 placeholder lainnya yang ada di template
```

---

## UNTUK MEMBETULKAN

Perlu tambahkan replace method untuk:
1. `%ORDER_ID%` ← order.id
2. `%TARGET_FULL%` ← order.target_data
3. `%TARGET_NICK%` ← parse dari order.target_data
4. `%TARGET_ID%` ← order.target_id_search
5. `%DATE_ID%` ← format date Indonesia
6. `%DATE_EN%` ← format date English
7. `%SENDER_LIST%` ← generate dari deduction_breakdown

**Priority:** 🔴 HIGH - Receipt tampil dengan placeholder tidak ter-replace

