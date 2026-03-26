# 🎯 QUICK SUMMARY: RECEIPT TEMPLATE BUG

## MASALAH (1 baris)
❌ Receipt template tidak berfungsi - 7 dari 12 placeholder tidak di-replace oleh code

---

## LOKASI BUG
```
File: src/controllers/OrderController.js
Method: getReceipt(order, type, lang)
Lines: 206-235
```

---

## PENYEBAB
Template di `settings.json` menggunakan 12 placeholder:
```
%ORDER_ID%, %ITEM%, %BUYER%, %TARGET_FULL%, %TARGET_NICK%, %TARGET_ID%,
%SENDER_NICK%, %SENDER_ID%, %DATE%, %DATE_ID%, %DATE_EN%, %SENDER_LIST%
```

Tapi code hanya replace 5:
```
%BUYER%, %ITEM%, %SENDER_NICK%, %SENDER_ID%, %DATE%
```

**Missing 7:** `%ORDER_ID%`, `%TARGET_FULL%`, `%TARGET_NICK%`, `%TARGET_ID%`, `%DATE_ID%`, `%DATE_EN%`, `%SENDER_LIST%`

---

## HASIL YANG USER LIHAT
```
Pesanan Anda %ORDER_ID% telah berhasil dikirim.     ← ANEH! Ada placeholder
Dikirim ke  : %TARGET_NICK%                         ← ANEH! Ada placeholder
ID Akun      : %TARGET_ID%                          ← ANEH! Ada placeholder
```

---

## SOLUSI (short version)

Di method `getReceipt()`, tambahkan:

```javascript
// 1. Extract target info
const targetParts = (order.target_data || '').split(/[()]/);
const targetNick = targetParts.length > 2 ? targetParts[2].trim() : '-';

// 2. Generate sender list (untuk COMBO)
let senderList = '';
if (order.deduction_breakdown) {
    Object.entries(order.deduction_breakdown).forEach(([nick, amount]) => {
        senderList += `Akun: ${nick} (ID: ...) - ${amount} DM\n`;
    });
}

// 3. Replace semua placeholder
const replace = (t) => (t || '')
    .replace(/%ORDER_ID%/g, order.id || '-')
    .replace(/%TARGET_FULL%/g, order.target_data || '-')
    .replace(/%TARGET_NICK%/g, targetNick)
    .replace(/%TARGET_ID%/g, order.target_id_search || '-')
    .replace(/%DATE_ID%/g, `${d}/${m}/${y}`)
    .replace(/%DATE_EN%/g, dueDate.toLocaleDateString('en-US', {...}))
    .replace(/%SENDER_LIST%/g, senderList)
    .replace(/%BUYER%/g, order.buyer_name || '-')
    .replace(/%ITEM%/g, order.item_name || '-')
    .replace(/%SENDER_NICK%/g, nick)
    .replace(/%SENDER_ID%/g, gameId)
    .replace(/%DATE%/g, dateString);
```

---

## IMPACT
- 🔴 HIGH: Receipt tampil tidak profesional, user bingung
- COMBO order: Info pengirim (SENDER_LIST) kosong

---

## DATA TERSEDIA?
✅ Semua data sudah ada di `order` object:
- order.id → untuk %ORDER_ID%
- order.target_data → untuk %TARGET_FULL%, %TARGET_NICK%
- order.target_id_search → untuk %TARGET_ID%
- order.deduction_breakdown → untuk %SENDER_LIST%

Tinggal di-replace saja!

---

## LIHAT JUGA
- RECEIPT_TEMPLATE_ANALYSIS.md - Analisa mendalam
- RECEIPT_PROBLEM_EXAMPLE.md - Contoh konkret hasil error
- RECEIPT_BUG_LOCATION_AND_FIX.md - Kode lengkap untuk fix

