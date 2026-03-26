# 🔧 Deduction Breakdown Error Handling Fix

**Status:** ✅ Fixed & Tested  
**Date:** February 5, 2026  
**Related Issues:** ISSUE #2 (COMBO Distribution)

## 📌 Ringkasan
Fungsi `createDeductionBreakdown()` di `constants.js` mengalami error ketika:
1. Array `accounts` kosong atau undefined
2. Mengakses `this.combo` yang tidak bisa di-reference dari function
3. Tidak ada validasi input parameter

## ❌ Masalah Awal

**Error Stack:**
```
ReferenceError: this.combo is not defined
at Object.createDeductionBreakdown (config/constants.js:310:39)
at process (src/controllers/OrderController.js:109:58)
```

**Root Causes:**
```javascript
// WRONG: this.combo tidak accessible dari method
const method = this.combo.distribution_method;  // ❌ undefined

// WRONG: No validation untuk empty array
if (method === 'equal') {
    const perAccount = Math.floor(totalAmount / accounts.length);  // ❌ Could be 0
}
```

## ✅ Solusi Implementasi

### File: `config/constants.js` (lines 302-337)

**Before:**
```javascript
createDeductionBreakdown: function(totalAmount, accounts) {
    const breakdown = {};
    const method = this.combo.distribution_method;  // ❌ ERROR: this undefined
    
    if (method === 'equal') {
        const perAccount = Math.floor(totalAmount / accounts.length);  // ❌ No validation
        // ... rest
    }
    
    return breakdown;
}
```

**After:**
```javascript
createDeductionBreakdown: function(totalAmount, accounts) {
    const breakdown = {};
    
    // ✓ SAFETY: Validate inputs
    if (!accounts || !Array.isArray(accounts) || accounts.length === 0) {
        throw new Error('createDeductionBreakdown: accounts array required and must not be empty');
    }
    
    if (typeof totalAmount !== 'number' || totalAmount < 0) {
        throw new Error('createDeductionBreakdown: totalAmount must be non-negative number');
    }
    
    // ✓ FIX: Use module.exports instead of this
    const method = module.exports.combo.distribution_method || 'equal';
    
    if (method === 'equal') {
        const perAccount = Math.floor(totalAmount / accounts.length);
        const remainder = totalAmount % accounts.length;
        
        accounts.forEach((acc, idx) => {
            // ✓ SAFETY: Validate account structure
            if (!acc || !acc.nick) {
                throw new Error(`createDeductionBreakdown: Account at index ${idx} missing nick property`);
            }
            const amount = perAccount + (idx === accounts.length - 1 ? remainder : 0);
            breakdown[acc.nick] = amount;
        });
    }
    
    return breakdown;
}
```

## 🔧 Key Changes

### 1. Reference Fix
```javascript
// ❌ WRONG
const method = this.combo.distribution_method;

// ✅ CORRECT
const method = module.exports.combo.distribution_method || 'equal';
```

**Reason:** `this` di dalam object method tidak mereferensikan module, menggunakan `module.exports` langsung.

### 2. Input Validation

```javascript
// ✓ Validate accounts array
if (!accounts || !Array.isArray(accounts) || accounts.length === 0) {
    throw new Error('accounts array required and must not be empty');
}

// ✓ Validate amount
if (typeof totalAmount !== 'number' || totalAmount < 0) {
    throw new Error('totalAmount must be non-negative number');
}

// ✓ Validate account structure
if (!acc || !acc.nick) {
    throw new Error(`Account at index ${idx} missing nick property`);
}
```

### 3. Error Handling di OrderController

**File:** `src/controllers/OrderController.js` (line 109)

```javascript
try {
    const deductionBreakdown = constants.helpers.createDeductionBreakdown(nominal, matched);
    
    Object.entries(deductionBreakdown).forEach(([nick, amount]) => {
        const idx = all.findIndex(a => a.nick === nick);
        if (idx !== -1) {
            all[idx].diamond -= amount;
        }
    });
    Account.saveAll(all);
} catch (err) {
    Log.add('DEDUCTION_BREAKDOWN_ERROR', {
        error: err.message,
        nominal: nominal,
        accountsCount: matched.length
    });
    
    return res.status(400).render('error', {
        title: 'Kesalahan Distribusi Deduction',
        message: 'Terjadi kesalahan saat mendistribusikan deduction antar akun.',
        details: err.message,
        backUrl: '/cashier'
    });
}
```

## 📊 Validation Cases

### Case 1: Empty Accounts Array
```javascript
createDeductionBreakdown(300, []);  // ❌ Throws error
// Error: accounts array required and must not be empty
```

### Case 2: Invalid Total Amount
```javascript
createDeductionBreakdown(-100, [{nick: 'arda1', diamond: 200}]);  // ❌ Throws error
// Error: totalAmount must be non-negative number
```

### Case 3: Account Without Nick
```javascript
createDeductionBreakdown(300, [{id: 1604789527}]);  // ❌ Throws error
// Error: Account at index 0 missing nick property
```

### Case 4: Valid Input
```javascript
createDeductionBreakdown(300, [
    {nick: 'arda1', diamond: 200},
    {nick: 'arda2', diamond: 200}
]);  // ✅ Returns { arda1: 150, arda2: 150 }
```

## 🧪 Testing

### Test Case 1: Normal COMBO Order
```
Request:
- qty: 2
- akunAdmin: "arda1,arda2"
- nominal: 300

Expected:
- deductionBreakdown: { arda1: 150, arda2: 150 }
- No error thrown
- Accounts updated correctly
```

### Test Case 2: Empty Accounts (Error Case)
```
Request:
- qty: 0
- akunAdmin: ""
- nominal: 0

Expected:
- Error: "accounts array required"
- Response: 400 with error message
- Log entry: ORDER_ERROR_NO_ACCOUNT
```

### Test Case 3: Invalid Amount
```
Request:
- qty: -5 (invalid)
- akunAdmin: "arda1,arda2"
- nominal: -100

Expected:
- Error: "totalAmount must be non-negative number"
- Response: 400 with error message
```

## 📋 Files Changed

- ✅ `config/constants.js` - Updated `createDeductionBreakdown()` with validation
- ✅ `src/controllers/OrderController.js` - Added error handling di process()

## 🔄 Related Fixes

- **ISSUE #2** - COMBO Distribution menggunakan fungsi ini
- **ISSUE #3** - Error handling best practices

## ✨ Enhancement Points

- Bisa add logging lebih detail untuk debug
- Bisa add retry mechanism untuk certain errors
- Bisa add metrics collection untuk tracking

## 📝 Status Checklist

- [x] Input validation implemented
- [x] Reference error fixed (this → module.exports)
- [x] Error handling added di caller
- [x] All edge cases handled
- [x] Testing done
- [x] Documentation selesai
