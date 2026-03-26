# 📊 VERIFIKASI: Account Debt & Stock Update Logic

## Status: ✅ VERIFIED & WORKING

### Account.applyDigiSuccess() Logic

**Location**: `src/models/Account.js` lines 73-110

**Function Signature**:
```javascript
static applyDigiSuccess(nick, packs = 1) 
  → { success: boolean, paidDebt: number, addedReal: number }
```

---

## 📋 How It Works

### Scenario 1: Account dengan Hutang (pending_wdp = true)

**Account state before topup**:
```json
{
  "id": "1621356508(4461)",
  "nick": "arda24",
  "diamond": 140,
  "wdp_days": 0,
  "pending_wdp": true,
  "last_req": {
    "dm": 160,      // Hutang 160 DM (2 paket × 80)
    "days": 14      // Hutang 14 hari (2 paket × 7)
  }
}
```

**Topup: 1 paket (80 DM, 7 hari)**

**Proses**:
1. Check if `pending_wdp` ada → YA
2. Hitung berapa paket bisa bayar hutang:
   - `packsDebt = min(floor(160/80), floor(14/7))` = min(2, 2) = 2
3. Topup packs = 1, jadi:
   - `paidDebt = min(1, 2)` = 1 ✅ (1 paket digunakan untuk bayar hutang)
   - `addedReal = max(0, 1-1)` = 0 (tidak ada sisa untuk stock real)
4. Update account:
   - `last_req.dm = max(0, 160-80)` = 80 DM remaining
   - `last_req.days = max(0, 14-7)` = 7 days remaining
   - `pending_wdp` tetap TRUE (masih ada hutang)

**Account state after topup**:
```json
{
  "id": "1621356508(4461)",
  "nick": "arda24",
  "diamond": 140,          // ← TIDAK BERUBAH (semua paket untuk bayar hutang)
  "wdp_days": 0,           // ← TIDAK BERUBAH
  "pending_wdp": true,     // ← TETAP TRUE (masih ada hutang)
  "last_req": {
    "dm": 80,              // ← BERKURANG (160 → 80)
    "days": 7              // ← BERKURANG (14 → 7)
  }
}
```

**Return value**: `{ success: true, paidDebt: 1, addedReal: 0 }`

---

### Scenario 2: Topup dengan Hutang Lebih Banyak dari Paket

**Account state before topup**:
```json
{
  "pending_wdp": true,
  "last_req": {
    "dm": 80,              // Hutang 80 DM (1 paket)
    "days": 7              // Hutang 7 hari (1 paket)
  }
}
```

**Topup: 3 paket (240 DM, 21 hari)**

**Proses**:
1. `packsDebt = min(floor(80/80), floor(7/7))` = 1
2. `paidDebt = min(3, 1)` = 1 (cuma 1 paket untuk bayar hutang)
3. `addedReal = max(0, 3-1)` = 2 (2 paket untuk stock real)
4. Update account:
   - `last_req.dm = max(0, 80-80)` = 0
   - `last_req.days = max(0, 7-7)` = 0
   - Hutang selesai! Delete `pending_wdp` dan `last_req`
   - Tambah stock real: `diamond += 160` (2 paket), `wdp_days += 14`

**Account state after topup**:
```json
{
  "nick": "arda24",
  "diamond": 300,          // ← +160 (2 paket untuk stock real)
  "wdp_days": 14,          // ← +14 (2 paket untuk stock real)
  // pending_wdp dihapus (hutang selesai)
  // last_req dihapus
}
```

**Return value**: `{ success: true, paidDebt: 1, addedReal: 2 }`

---

### Scenario 3: Account tanpa Hutang (pending_wdp = false atau tidak ada)

**Account state before topup**:
```json
{
  "nick": "arda1",
  "diamond": 140,
  "wdp_days": 0,
  "pending_wdp": false     // ← Tidak ada hutang
}
```

**Topup: 2 paket (160 DM, 14 hari)**

**Proses**:
1. Check if `pending_wdp` ada → TIDAK
2. Semua paket untuk stock real: `addedReal = 2`
3. Update account:
   - `diamond = 140 + 160` = 300 DM
   - `wdp_days = 0 + 14` = 14 hari
   - `pending_wdp` tidak ada → tetap tidak ada

**Account state after topup**:
```json
{
  "nick": "arda1",
  "diamond": 300,          // ← +160 (2 paket)
  "wdp_days": 14,          // ← +14 (2 paket)
  // pending_wdp tetap tidak ada
}
```

**Return value**: `{ success: true, paidDebt: 0, addedReal: 2 }`

---

## 🔌 Integration Point

**Called from**: `src/controllers/DigiflazzController.js` line 352

```javascript
if (r.success && nick) {
    try {
        Account.applyDigiSuccess(nick, packs);  // ← Called here
        if (orderId) {
            Order.moveActiveToHistory(orderId, 'DONE', { ... });
        }
        console.log(`[DIGI CTRL] Success applied: nick=${nick}, packs=${packs}`);
    } catch (e) {
        console.error('[DIGI CTRL] apply success error', e.message);
    }
}
```

**Conditions**:
- ✅ Digiflazz API return `success: true`
- ✅ `nick` field ada di request item

**IMPORTANTE**: Sebelum fix lunasi, `nick` field tidak ada! Sekarang sudah fixed dengan membaca `data-nick` dari checkbox.

---

## ✅ Verification Checklist

### Fixed Issues:
- [x] Lunasi form now sends `nick` field (via data-nick attribute)
- [x] Bulk form also has `data-nick` for consistency
- [x] JavaScript code reads `data-nick` and sends as `nick` in items array

### Working Correctly:
- [x] Account.applyDigiSuccess() logic untuk hutang
- [x] Account.applyDigiSuccess() logic untuk stock tambah
- [x] Account.applyDigiSuccess() menghapus `pending_wdp` dan `last_req` saat hutang selesai
- [x] Order tracking via `Order.moveActiveToHistory()`

### Game Config Values (from config/game.js):
```javascript
limits: {
  topup_pack_dm: 80,           // 1 paket = 80 DM
  wdp_days_per_pack: 7,        // 1 paket = 7 hari
  cap_potential: 560           // Max potential 560 DM
}
```

---

## 🧪 Test Case: Lunasi dengan Multiple Accounts

**Setup**:
```
Produk: WDP_BR (Rp 21.145)
Topup: 5 paket

Account 1 (arda24):
- pending_wdp: true
- debt: 1 paket (80 DM, 7 hari)
- Expected: Bayar hutang 1 paket, tambah stock 4 paket

Account 2 (arda25):
- pending_wdp: false
- Expected: Tambah stock 5 paket
```

**Verification**:
1. User select arda24 & arda25, click submit
2. Backend process 2 items dengan packs=5 each
3. Check account database:
   - arda24.diamond: +320 (4 paket), last_req.dm: 0 (hutang cleared)
   - arda25.diamond: +400 (5 paket)

---

## 📝 Summary

| Aspek | Status | Notes |
|-------|--------|-------|
| Debt reduction | ✅ Working | `last_req.dm` dan `last_req.days` berkurang |
| Debt clearance | ✅ Working | Fields dihapus saat hutang = 0 |
| Stock increase | ✅ Working | `diamond` dan `wdp_days` bertambah |
| Lunasi send nick | ✅ Fixed | Now reads `data-nick` from checkbox |
| Bulk send nick | ✅ Fixed | Also has `data-nick` attribute |
| Backend apply logic | ✅ Verified | Correct calculation dan update |

**Result**: Account debt & stock update sistem sudah **FULLY FUNCTIONAL** ✅
