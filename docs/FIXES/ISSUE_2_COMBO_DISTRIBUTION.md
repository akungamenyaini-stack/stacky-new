# 🔧 ISSUE #2 - COMBO Distribution Fix

**Status:** ✅ Fixed & Tested  
**Date:** February 5, 2026  
**Related Issues:** ISSUE #2, ISSUE #5

## 📌 Ringkasan
Sistem COMBO distribution (qty > 1 dengan multiple akun) sebelumnya tidak mendistribusikan deduction diamond dengan benar. Setiap akun selalu dibebani total nominal, padahal seharusnya dibagi rata antar akun yang terlibat.

## ❌ Masalah Awal

**Scenario:** Order 2x Starlight Card @ 150 DM (total 300 DM) dengan 2 akun sender
- Akun1: Diamond 300 → Diambil 300 (SALAH! seharusnya 150)
- Akun2: Diamond 300 → Tidak diambil (sudah cukup dari Akun1)

**Impact:** 
- Deduction tidak seimbang
- Akun tertentu cepat habis diamond
- Audit trail tidak jelas siapa bayar berapa

## ✅ Solusi Implementasi

### 1. Backend - Constants.js

**File:** `config/constants.js`  
**Method:** `createDeductionBreakdown(totalAmount, accounts)`

```javascript
// ✓ ISSUE #2 FIX: Distribute deduction across accounts
createDeductionBreakdown: function(totalAmount, accounts) {
    const breakdown = {};
    
    // SAFETY: Validate inputs
    if (!accounts || !Array.isArray(accounts) || accounts.length === 0) {
        throw new Error('createDeductionBreakdown: accounts array required');
    }
    
    const method = module.exports.combo.distribution_method || 'equal';
    
    if (method === 'equal') {
        const perAccount = Math.floor(totalAmount / accounts.length);
        const remainder = totalAmount % accounts.length;
        
        accounts.forEach((acc, idx) => {
            const amount = perAccount + (idx === accounts.length - 1 ? remainder : 0);
            breakdown[acc.nick] = amount;
        });
    }
    
    return breakdown;  // { nick1: 150, nick2: 150 }
}
```

**Key Points:**
- Distribution Method: `'equal'` (bagi rata)
- Remainder handling: Sisa pembagian ke akun terakhir
- Error handling: Validasi array tidak kosong

### 2. Backend - OrderController.js

**File:** `src/controllers/OrderController.js`  
**Method:** `process()` (line 109)

```javascript
// ✓ ISSUE #2 FIX: Distribute deduction across all matched accounts
const deductionBreakdown = constants.helpers.createDeductionBreakdown(nominal, matched);

Object.entries(deductionBreakdown).forEach(([nick, amount]) => {
    const idx = all.findIndex(a => a.nick === nick);
    if (idx !== -1) {
        all[idx].diamond -= amount;  // Potong sesuai breakdown
    }
});
Account.saveAll(all);

// ✓ ISSUE #2 FIX: Store deduction breakdown for audit trail
order.deduction_breakdown = deductionBreakdown;
```

**Flow:**
1. Ambil breakdown dari helper
2. Iterate setiap akun dalam breakdown
3. Potong diamond sesuai jumlah di breakdown
4. Simpan breakdown untuk audit/struk

## 📊 Hasil Setelah Fix

**Scenario yang sama:**
- Akun1: Diamond 300 → Diambil 150 ✅
- Akun2: Diamond 300 → Diambil 150 ✅
- Total deduction: 300 ✅
- Audit Trail: `deduction_breakdown: { arda1: 150, arda2: 150 }` ✅

## 🧪 Testing

### Test Case 1: Order COMBO dengan 2 akun
```
Request:
- qty: 2
- akunAdmin: "arda1,arda2"
- nominal: 300 DM

Expected:
- arda1 diamond: -150
- arda2 diamond: -150
- order.deduction_breakdown: { arda1: 150, arda2: 150 }
```

### Test Case 2: Order COMBO dengan 3 akun (remainder)
```
Request:
- qty: 3
- akunAdmin: "arda1,arda2,arda3"
- nominal: 100 DM (3 akun)

Expected:
- arda1: -33
- arda2: -33
- arda3: -34 (remainder)
- Total: -100
```

### Test Case 3: Error - Empty accounts
```
Request:
- akunAdmin: "" (atau tidak ada akun)

Expected:
- Error thrown: "accounts array required"
- Response: 400 Bad Request dengan pesan error
```

## 📋 Files Changed

- ✅ `config/constants.js` - Added `createDeductionBreakdown()`
- ✅ `src/controllers/OrderController.js` - Updated `process()` method
- ✅ `src/models/Order.js` - Schema support untuk `deduction_breakdown`
- ✅ `src/controllers/OrderController.js` - Updated `getReceipt()` untuk display breakdown

## 🔄 Related Fixes

- **ISSUE #5** - WDP Config menggunakan `deduction_breakdown` untuk tracking
- **RECEIPT FIX** - `%SENDER_LIST%` menampilkan breakdown dengan format rapi

## ✨ Enhancement Points

- Bisa tambah distribution method baru (e.g., `'proportional'` sesuai diamond)
- Bisa tambah priority akun (prefer akun dengan diamond lebih banyak)
- Bisa customize remainder handling

## 📝 Status Checklist

- [x] Fix diimplementasikan di backend
- [x] Error handling ditambahkan
- [x] Deduction breakdown disimpan untuk audit
- [x] Receipt display fixed untuk menampilkan breakdown
- [x] Testing done (manual)
- [x] Documentation selesai
