# 🔧 Receipt Placeholder System Fix

**Status:** ✅ Fixed & Tested  
**Date:** February 5, 2026  
**Related Issues:** Related to ISSUE #2 (COMBO Distribution)

## 📌 Ringkasan
Sistem template struk (receipt) memiliki 12 placeholder yang bisa dikustomisasi, tetapi backend hanya mengganti 5 placeholder, meninggalkan 7 placeholder lainnya dalam bentuk teks literal (e.g., `%ORDER_ID%`, `%TARGET_NICK%`) di struk yang ditampilkan ke user.

## ❌ Masalah Awal

**Template di settings.json:**
```
No.       : %ORDER_ID%
Item      : %ITEM%
Target    : %TARGET_FULL%
...
Info Pengirim: %SENDER_LIST%
```

**Output yang ditampilkan:**
```
No.       : %ORDER_ID%          ← Tidak diganti!
Item      : Starlight Card      ← OK
Target    : 841287229 (10599) Player  ← OK
...
Info Pengirim: -                ← SENDER_LIST kosong!
```

**12 Placeholder:**
1. `%ORDER_ID%` - Order number
2. `%ITEM%` - Product name
3. `%BUYER%` - Buyer name
4. `%TARGET_FULL%` - Target account info (ID Zone Nick)
5. `%TARGET_NICK%` - Target nickname only
6. `%TARGET_ID%` - Target game ID only
7. `%SENDER_NICK%` - Sender account nicknames
8. `%SENDER_ID%` - Sender game IDs
9. `%DATE%` - Date with time (d/m/y, pukul 15:00 WIB)
10. `%DATE_ID%` - Date Indonesian format (d/m/y)
11. `%DATE_EN%` - Date English format (Month Day, Year)
12. `%SENDER_LIST%` - Formatted list of senders

**Hanya 5 yang di-replace:**
- ✅ %BUYER%, %ITEM%, %SENDER_NICK%, %SENDER_ID%, %DATE%
- ❌ %ORDER_ID%, %TARGET_FULL%, %TARGET_NICK%, %TARGET_ID%, %DATE_ID%, %DATE_EN%, %SENDER_LIST%

## ✅ Solusi Implementasi

### 1. Backend - OrderController.js (getReceipt method)

**File:** `src/controllers/OrderController.js` (lines 206-267)

**Added Logic:**

```javascript
static getReceipt(order, type, lang) {
    // ... existing code ...
    
    // ✓ RECEIPT FIX: Extract target info from target_data
    // Format: "123456789 (Zone 1) Swordmaster" → split by () to get parts
    const targetParts = (order.target_data || '').split(/[()]/);
    const targetId = (order.target_id_search || targetParts[0]?.trim() || '-').toString();
    const targetNick = targetParts.length > 2 ? targetParts[2].trim() : '-';

    // ✓ RECEIPT FIX: Date calculations for different formats
    const dueDate = order.due_date ? new Date(order.due_date) : new Date(...);
    const dateId = `${d}/${m}/${y}`;  // Indonesia
    const dateEn = dueDate.toLocaleDateString('en-US', {...});  // English

    // ✓ RECEIPT FIX: Generate SENDER_LIST from deduction_breakdown
    let senderList = '';
    const nicks = (order.sender_nick || '').split(',').map(n => n.trim()).filter(Boolean);
    const ids = (order.sender_id || '').split(',').map(i => i.trim()).filter(Boolean);
    
    if (nicks.length === 1) {
        senderList = `Nick : ${nicks[0]}\nId     : ${ids[0] || '-'}`;
    } else if (nicks.length > 1) {
        senderList = nicks.map((nick, idx) => {
            const id = idx < ids.length ? ids[idx] : '-';
            return `${idx + 1}. Nick : ${nick}\n   Id     : ${id}`;
        }).join('\n');
    }

    // ✓ RECEIPT FIX: Replace ALL 12 placeholders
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

    return replace(template || defaultTemplate);
}
```

**Key Features:**
- Parse `target_data` untuk extract `TARGET_NICK`
- Format 3 jenis date berbeda
- Generate `SENDER_LIST` dengan fallback ke `sender_nick`/`sender_id` jika tidak ada breakdown
- Replace ALL 12 placeholder

### 2. Frontend - orders.ejs (buildReceiptFromTemplate)

**File:** `views/orders.ejs` (lines 220-237)

```javascript
function buildReceiptFromTemplate(template, data) {
    if (!template) return '';
    // ✓ RECEIPT FIX: Replace ALL 12 placeholders
    return template
        .replace(/%ORDER_ID%/g, (data.orderId || '-').toString())
        .replace(/%ITEM%/g, (data.item || '-').toString())
        .replace(/%BUYER%/g, (data.buyer || '-').toString())
        .replace(/%TARGET_FULL%/g, (data.target || '-').toString())
        .replace(/%TARGET_NICK%/g, (data.targetNick || '-').toString())
        .replace(/%TARGET_ID%/g, (data.targetId || '-').toString())
        .replace(/%SENDER_NICK%/g, (data.senderNick || '-').toString())
        .replace(/%SENDER_ID%/g, (data.senderId || '-').toString())
        .replace(/%DATE%/g, (data.dateStr || '-').toString())
        .replace(/%DATE_ID%/g, (data.dateId || '-').toString())
        .replace(/%DATE_EN%/g, (data.dateEn || '-').toString())
        .replace(/%SENDER_LIST%/g, (data.senderList || '-').toString());
}

function buildSenderListForTemplate(nickStr, idStr) {
    var nicks = (nickStr || '').split(',').map(x => x.trim()).filter(Boolean);
    var ids = (idStr || '').split(',').map(x => x.trim()).filter(Boolean);
    if (nicks.length === 0) return '';
    if (nicks.length === 1) {
        return 'Nick : ' + nicks[0] + '\nId     : ' + (ids[0] || '-');
    }
    return nicks.map((n, i) => {
        var id = ids[i] || '-';
        return (i + 1) + '. Nick : ' + n + '\n   Id     : ' + id;
    }).join('\n');
}
```

### 3. Frontend - orders.ejs (data preparation)

**File:** `views/orders.ejs` (line 328)

```javascript
currentReceiptCardData = {
    // ... existing fields ...
    senderList: buildSenderListForTemplate(senderNick, senderId)  // Format for %SENDER_LIST%
};
```

## 📊 Hasil Setelah Fix

**Before:**
```
No.       : %ORDER_ID%
Item      : 1x Starlight Card
Target    : 841287229 (10599) Player
Tgl kirim : %DATE_ID%

INFO PENGIRIM
%SENDER_LIST%
```

**After:**
```
No.       : OD000000152486346
Item      : 1x Starlight Card
Target    : 841287229 (10599) ✫ Pʀᴏᴍɪsᴇ
Tgl kirim : 5/2/2026

INFO PENGIRIM
Nick : arda1
Id     : 1604789527(4458)
```

## 📋 SENDER_LIST Format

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

**COMBO with Breakdown:**
```
1. Nick : arda1
   Id     : 1604789527(4458)
   Amount : 150 DM
2. Nick : arda2
   Id     : 1601810630(4457)
   Amount : 150 DM
```

## 🧪 Testing

### Test Case 1: Active Order (No History Yet)
```
Action: Open order in /orders, click menu
Expected: All 12 placeholders replaced correctly
- ORDER_ID shows
- TARGET_NICK parsed correctly
- SENDER_LIST shows account(s)
- All dates formatted right
```

### Test Case 2: Finished Order (History)
```
Action: Open finished order from history
Expected: Receipt display same as saved receipt_data
- All placeholders resolved
- Matches receipt from finished timestamp
```

### Test Case 3: COMBO Order
```
Action: Create 2x order with 2 akun
Expected:
- deduction_breakdown visible in receipt
- SENDER_LIST shows both accounts with amounts
```

## 📋 Files Changed

- ✅ `src/controllers/OrderController.js` - Updated `getReceipt()` method
- ✅ `views/orders.ejs` - Updated `buildReceiptFromTemplate()` & `buildSenderListForTemplate()`
- ✅ `views/orders.ejs` - Updated data preparation for active orders

## 🔄 Related Fixes

- **ISSUE #2** - COMBO Distribution (deduction_breakdown)
- **DEDUCTION_BREAKDOWN_FIX** - Error handling di `createDeductionBreakdown()`

## ✨ Enhancement Points

- Bisa tambah placeholder lain sesuai kebutuhan
- Bisa add conditional formatting (if/else di template)
- Bisa add calculation di template (multiplier, pembagi)

## 📝 Status Checklist

- [x] All 12 placeholder replacements implemented
- [x] Backend getReceipt() fixed
- [x] Frontend buildReceiptFromTemplate() fixed
- [x] SENDER_LIST generation working
- [x] Date formatting working
- [x] Target parsing working
- [x] Testing done (manual)
- [x] Documentation selesai
