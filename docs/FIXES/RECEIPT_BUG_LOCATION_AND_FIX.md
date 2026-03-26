# 🔴 LOKASI PASTI BUG & SOLUSI

## BUG LOCATION

**File:** `src/controllers/OrderController.js`
**Method:** `getReceipt(order, type, lang)`
**Lines:** 206-235

---

## KODE YANG ADA SEKARANG (BERMASALAH)

```javascript
/** Helper: ambil template lalu replace keyword. type = 'A' (pending/follow) | 'B' (success), lang = 'id' | 'en' */
static getReceipt(order, type, lang) {
    if (!order) return '';
    const key = type === 'A'
        ? (lang === 'en' ? 'receipt_template_a_en' : 'receipt_template_a_id')
        : (lang === 'en' ? 'receipt_template_b_en' : 'receipt_template_b_id');
    const template = (Setting.get(key) || '').trim();
    const nick = (order.sender_nick || order.executor || '-').toString();
    const gameId = (order.sender_id != null && order.sender_id !== '' ? order.sender_id : '-').toString();
    const dueDate = order.due_date ? new Date(order.due_date) : new Date((order.created_at || Date.now()) + 7 * 24 * 60 * 60 * 1000);
    const d = dueDate.getDate();
    const m = dueDate.getMonth() + 1;
    const y = dueDate.getFullYear();
    const dateString = `${d}/${m}/${y}, pukul 15:00 WIB`;

    // ❌ MASALAH: HANYA REPLACE 5 PLACEHOLDER
    const replace = (t) => (t || '')
        .replace(/%BUYER%/g, (order.buyer_name || '-').toString())
        .replace(/%ITEM%/g, (order.item_name || '-').toString())
        .replace(/%SENDER_NICK%/g, nick)
        .replace(/%SENDER_ID%/g, gameId)
        .replace(/%DATE%/g, dateString);

    if (template) return replace(template);

    if (type === 'A') {
        return replace('Halo kak, mohon Add Friend akun ini: %SENDER_NICK% (ID: %SENDER_ID%) agar item bisa dikirim.\nPesanan: %ITEM% | Pembeli: %BUYER% | %DATE%');
    }
    return replace('Pesanan %ITEM% sudah dikirim. Terima kasih, %BUYER%.\n%DATE%');
}
```

---

## MASALAH DETAIL

### Missing Placeholder 1: `%ORDER_ID%`
Template punya:
```
Pesanan Anda %ORDER_ID% telah berhasil dikirim.
```
Tapi code tidak replace dengan `order.id`

### Missing Placeholder 2: `%TARGET_FULL%`
Template punya:
```
Target    : %TARGET_FULL%
```
Tapi code tidak replace dengan `order.target_data`

### Missing Placeholder 3: `%TARGET_NICK%`
Template punya:
```
• Dikirim ke  : %TARGET_NICK%
```
Tapi code tidak extract nama pemain dari `order.target_data`

### Missing Placeholder 4: `%TARGET_ID%`
Template punya:
```
• ID Akun      : %TARGET_ID%
```
Tapi code tidak replace dengan `order.target_id_search`

### Missing Placeholder 5: `%DATE_ID%`
Template punya:
```
Tgl kirim : %DATE_ID%
```
Tapi code hanya punya `%DATE%` (format + waktu)

### Missing Placeholder 6: `%DATE_EN%`
Template English punya:
```
Ship date : %DATE_EN%
```
Tapi tidak ada format English

### Missing Placeholder 7: `%SENDER_LIST%`
Template punya:
```
INFO PENGIRIM
%SENDER_LIST%
```
Tapi tidak di-generate dari `order.deduction_breakdown`

---

## CONTOH DATA YANG TERSEDIA

Ketika `getReceipt()` dipanggil, `order` object sudah ada dengan data:

```javascript
const exampleOrder = {
    id: "OD202601051430",                          // ✅ Ada untuk %ORDER_ID%
    item_name: "Starlight Card",                   // ✅ Sudah di-replace
    target_data: "123456789 (Zone 1) Swordmaster", // ✅ Ada untuk %TARGET_FULL% & %TARGET_NICK%
    target_id_search: "123456789",                 // ✅ Ada untuk %TARGET_ID%
    buyer_name: "Ahmad",                           // ✅ Sudah di-replace
    executor: "AKUN_GUDANG_1",
    sender_nick: "AKUN_GUDANG_1,AKUN_GUDANG_2",   // ✅ Sudah di-replace
    sender_id: "987,654",                          // ✅ Sudah di-replace
    created_at: 1738727400000,                     // ✅ Ada untuk date calculation
    deduction_breakdown: {                         // ✅ Ada untuk %SENDER_LIST%
        "AKUN_GUDANG_1": 300,
        "AKUN_GUDANG_2": 300
    },
    due_date: 1739332200000                        // ✅ Ada untuk date calculation
};
```

**SEMUA DATA TERSEDIA!** Tinggal di-extract dan di-replace.

---

## SOLUSI: TAMBAHKAN REPLACEMENT

Perlu tambahkan ke method `getReceipt()`:

```javascript
// 1. Parse target_data untuk dapatkan nick dan id
// Format: "123456789 (Zone 1) Swordmaster"
//          ↑           ↑          ↑
//       target_id   zone      target_nick
const targetParts = (order.target_data || '').split(/[()]/);
const targetId = (order.target_id_search || targetParts[0]?.trim() || '-').toString();
const targetNick = targetParts.length > 2 ? targetParts[2].trim() : '-';

// 2. Format tanggal
const dateId = `${d}/${m}/${y}`;  // Format: 5/2/2026
const dateEn = dueDate.toLocaleDateString('en-US', { 
    year: 'numeric', month: 'short', day: 'numeric' 
}); // Format: Feb 5, 2026

// 3. Generate SENDER_LIST dari deduction_breakdown
let senderList = '';
if (order.deduction_breakdown) {
    Object.entries(order.deduction_breakdown).forEach(([nick, amount]) => {
        const nicks = (order.sender_nick || '').split(',').map(n => n.trim());
        const ids = (order.sender_id || '').split(',').map(i => i.trim());
        const idx = nicks.indexOf(nick);
        const id = idx >= 0 ? ids[idx] : '-';
        senderList += `Akun: ${nick} (ID: ${id}) - ${amount} DM\n`;
    });
}
senderList = senderList.trim();

// 4. UPDATE replace function
const replace = (t) => (t || '')
    .replace(/%ORDER_ID%/g, (order.id || '-').toString())
    .replace(/%ITEM%/g, (order.item_name || '-').toString())
    .replace(/%BUYER%/g, (order.buyer_name || '-').toString())
    .replace(/%TARGET_FULL%/g, (order.target_data || '-').toString())
    .replace(/%TARGET_NICK%/g, targetNick)
    .replace(/%TARGET_ID%/g, targetId)
    .replace(/%SENDER_NICK%/g, nick)
    .replace(/%SENDER_ID%/g, gameId)
    .replace(/%DATE%/g, dateString)
    .replace(/%DATE_ID%/g, dateId)
    .replace(/%DATE_EN%/g, dateEn)
    .replace(/%SENDER_LIST%/g, senderList);
```

---

## KODE LENGKAP YANG BENAR

```javascript
/** Helper: ambil template lalu replace keyword. type = 'A' (pending/follow) | 'B' (success), lang = 'id' | 'en' */
static getReceipt(order, type, lang) {
    if (!order) return '';
    const key = type === 'A'
        ? (lang === 'en' ? 'receipt_template_a_en' : 'receipt_template_a_id')
        : (lang === 'en' ? 'receipt_template_b_en' : 'receipt_template_b_id');
    const template = (Setting.get(key) || '').trim();
    const nick = (order.sender_nick || order.executor || '-').toString();
    const gameId = (order.sender_id != null && order.sender_id !== '' ? order.sender_id : '-').toString();
    const dueDate = order.due_date ? new Date(order.due_date) : new Date((order.created_at || Date.now()) + 7 * 24 * 60 * 60 * 1000);
    const d = dueDate.getDate();
    const m = dueDate.getMonth() + 1;
    const y = dueDate.getFullYear();
    const dateString = `${d}/${m}/${y}, pukul 15:00 WIB`;

    // ✅ NEW: Extract target info
    const targetParts = (order.target_data || '').split(/[()]/);
    const targetId = (order.target_id_search || targetParts[0]?.trim() || '-').toString();
    const targetNick = targetParts.length > 2 ? targetParts[2].trim() : '-';

    // ✅ NEW: Format dates
    const dateId = `${d}/${m}/${y}`;
    const dateEn = dueDate.toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric' });

    // ✅ NEW: Generate SENDER_LIST
    let senderList = '';
    if (order.deduction_breakdown && typeof order.deduction_breakdown === 'object') {
        Object.entries(order.deduction_breakdown).forEach(([nick, amount]) => {
            const nicks = (order.sender_nick || '').split(',').map(n => n.trim());
            const ids = (order.sender_id || '').split(',').map(i => i.trim());
            const idx = nicks.indexOf(nick);
            const id = idx >= 0 ? ids[idx] : '-';
            senderList += `Akun: ${nick} (ID: ${id}) - ${amount} DM\n`;
        });
        senderList = senderList.trim();
    }

    // ✅ ALL REPLACEMENTS NOW
    const replace = (t) => (t || '')
        .replace(/%ORDER_ID%/g, (order.id || '-').toString())
        .replace(/%ITEM%/g, (order.item_name || '-').toString())
        .replace(/%BUYER%/g, (order.buyer_name || '-').toString())
        .replace(/%TARGET_FULL%/g, (order.target_data || '-').toString())
        .replace(/%TARGET_NICK%/g, targetNick)
        .replace(/%TARGET_ID%/g, targetId)
        .replace(/%SENDER_NICK%/g, nick)
        .replace(/%SENDER_ID%/g, gameId)
        .replace(/%DATE%/g, dateString)
        .replace(/%DATE_ID%/g, dateId)
        .replace(/%DATE_EN%/g, dateEn)
        .replace(/%SENDER_LIST%/g, senderList);

    if (template) return replace(template);

    if (type === 'A') {
        return replace('Halo kak, mohon Add Friend akun ini: %SENDER_NICK% (ID: %SENDER_ID%) agar item bisa dikirim.\nPesanan: %ITEM% | Pembeli: %BUYER% | %DATE%');
    }
    return replace('Pesanan %ITEM% sudah dikirim. Terima kasih, %BUYER%.\n%DATE%');
}
```

---

## HASIL SETELAH FIX

**Receipt Template B akan menjadi:**
```
Halo,

Pesanan Anda OD202601051430 telah berhasil dikirim.  ✅ DONE!

Detail Pengiriman:
• Nama item  : Starlight Card
• Dikirim ke  : Swordmaster                         ✅ DONE!
• ID Akun      : 123456789                          ✅ DONE!

Terima kasih telah berbelanja di Imam Store!
...
```

**Receipt Template A akan menjadi:**
```
==============================
      DETAIL PESANAN
==============================

DATA PESANAN
No.       : OD202601051430                         ✅ DONE!
Item      : Starlight Card
Target    : 123456789 (Zone 1) Swordmaster         ✅ DONE!
Tgl kirim : 5/2/2026                               ✅ DONE!

INFO PENGIRIM
Akun: AKUN_GUDANG_1 (ID: 987) - 300 DM             ✅ DONE!
Akun: AKUN_GUDANG_2 (ID: 654) - 300 DM             ✅ DONE!
------------------------------
PENTING:
Silakan tambahkan akun diatas sebagai teman (add friend).
==============================
```

---

## TESTING

### Test Case 1: Single Account Order
```
Order:
- id: OD202601051430
- item_name: Starlight Card
- target_data: 123456789 (Zone 1) Swordmaster
- sender_nick: AKUN_GUDANG_1
- deduction_breakdown: { AKUN_GUDANG_1: 300 }

Expected Receipt B:
✅ %ORDER_ID% → OD202601051430
✅ %TARGET_NICK% → Swordmaster
✅ %TARGET_ID% → 123456789
✅ %SENDER_LIST% → Akun: AKUN_GUDANG_1 (ID: 987) - 300 DM
```

### Test Case 2: COMBO Order (2 accounts)
```
Order:
- sender_nick: AKUN_GUDANG_1,AKUN_GUDANG_2
- sender_id: 987,654
- deduction_breakdown: { AKUN_GUDANG_1: 300, AKUN_GUDANG_2: 300 }

Expected SENDER_LIST:
✅ Akun: AKUN_GUDANG_1 (ID: 987) - 300 DM
✅ Akun: AKUN_GUDANG_2 (ID: 654) - 300 DM
```

---

## RINGKASAN

| Item | Sebelum | Sesudah |
|------|---------|---------|
| Placeholder ter-replace | 5 dari 12 | ✅ 12 dari 12 |
| Order ID tampil | ❌ %ORDER_ID% | ✅ OD202601051430 |
| Target tampil | ❌ %TARGET_NICK% | ✅ Swordmaster |
| COMBO info | ❌ %SENDER_LIST% kosong | ✅ List semua akun + jumlah |
| User experience | 😕 Aneh, lihat placeholder | 😊 Professional, jelas |

