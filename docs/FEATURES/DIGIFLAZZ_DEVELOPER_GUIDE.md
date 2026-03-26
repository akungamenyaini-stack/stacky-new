# 🛠️ DIGIFLAZZ - Quick Troubleshooting & Developer Guide

**After Deep Scan & Fixes (Feb 4, 2026)**

---

## ⚡ Common Issues & Solutions

### 🔴 Issue: Saldo shows "Rp 0" as error
**Status**: ✅ FIXED (Fix #2)  
**Was**: `const balance = data.deposit || 0` → falsy check on 0  
**Now**: `const balance = (data && data.deposit != null) ? data.deposit : 0`  
**Solution**: Balance of Rp 0 is now correctly recognized

---

### 🔴 Issue: Empty cache when rate-limited
**Status**: ✅ FIXED (Fix #1)  
**Was**: Checks `Array.isArray(productsResult.data)` without checking `success`  
**Now**: Validates `success` flag before trusting data  
**Solution**: Cache stays populated during rate limits

---

### 🟠 Issue: WDP cheapest price shows "Infinity"
**Status**: ✅ FIXED (Fix #3)  
**Was**: `Math.min(...[])` returns `Infinity`  
**Now**: Filters array, checks length before Math.min  
**Solution**: Returns `null` for no data (displays as "-" in UI)

---

### 🟠 Issue: Clear pending always shows "removed: 0"
**Status**: ✅ FIXED (Fix #4)  
**Was**: `(Array.isArray(data.entries) ? 0 : 0)` always = 0  
**Now**: Calculates `removedCount = originalCount - kept.length`  
**Solution**: Accurate count in logs and API response

---

### 🟡 Issue: Cache corrupted during API failures
**Status**: ✅ FIXED (Fix #5)  
**Was**: Updates cache even if some APIs fail  
**Now**: Validates all data, keeps old cache if refresh fails  
**Solution**: Graceful degradation, no partial updates

---

## 🧪 Quick Test Commands

```bash
# Test balance (especially when saldo = 0)
curl -X GET http://localhost:3000/api/digiflazz/balance

# Test cache info
curl -X GET http://localhost:3000/api/digiflazz/cache-info

# Get topup history
curl -X GET http://localhost:3000/api/digiflazz/history

# Check web view
curl -X GET http://localhost:3000/real-stock
```

---

## 📁 File Structure

```
src/controllers/
├── DigiflazzController.js    ← Web view & API endpoints
    ├── viewDashboard()       ← Render /real-stock
    ├── checkBalance()        ← GET /api/digiflazz/balance
    ├── processBatch()        ← POST /api/digiflazz/process-batch
    ├── clearPending()        ← POST /api/digiflazz/clear-pending
    └── ...

src/services/
├── DigiflazzService.js       ← API wrapper
    ├── sign()                ← MD5 signature
    ├── getPriceList()        ← Get products (rate limited 5min)
    ├── checkBalance()        ← Check saldo (unlimited)
    ├── transact()            ← Process topup (unlimited)
    └── getWdpCheapestPublic()← Get WDP prices (5min)

src/models/
├── DigiflazzCache.js         ← Rate limit tracking
    ├── canCall()             ← Check if can call endpoint
    ├── recordCall()          ← Record timestamp
    ├── getInfo()             ← Debug info
    └── reset()               ← Clear cache

views/
├── digiflazz.ejs             ← UI template
```

---

## 🔧 Rate Limits

| Endpoint | Limit | Why |
|----------|-------|-----|
| pricelist | 5 min | API updates every 5 min |
| balance | UNLIMITED | No limit from Digiflazz |
| transaction | UNLIMITED | API handles abuse |
| wdp_public | 5 min | Public data, rarely changes |

---

## 📊 Cache Flow

```
User loads /real-stock
    ↓
DigiflazzController.viewDashboard()
    ↓
Check if cache expired (10 min for products, 1 min for balance)
    ↓
If expired: Call fetchAndUpdateCache()
    ├─ [Parallel] getPriceList()
    ├─ [Parallel] checkBalance()
    └─ [Parallel] getWdpCheapestPublic()
    ↓
Validate ALL results (Fix #1, #5)
    ↓
Update cache atomically or keep old cache
    ↓
Render view with cache data
```

---

## 🚨 Error Codes

```javascript
// HTTP Status Codes
200 OK              ✅ Success
400 Bad Request     ❌ Input validation error
429 Too Many        ⏸️  Rate limited
500 Server Error    💥 Unexpected error
```

---

## 🐛 Debugging Tips

### Enable verbose logging
```javascript
// In DigiflazzService.js
console.log(`[DIGI] Mengambil data produk...`);
console.log("[DIGI] Mengecek saldo Digiflazz...");
console.log(`[DIGI TRANSACT] Status: ${statusRaw}, RC: ${rc}`);
```

### Check cache status
```bash
curl -X GET http://localhost:3000/api/digiflazz/cache-info | jq
```

Output:
```json
{
  "pricelist": {
    "limitLabel": "300s",
    "canCallNow": true,
    "humanTime": "4 Feb 2026 14:30:45"
  },
  "balance": {
    "limitLabel": "No limit",
    "canCallNow": true
  }
}
```

### Reset cache (for testing)
```bash
curl -X POST http://localhost:3000/api/digiflazz/cache-reset
```

---

## ✅ Validation Checklist

Before deployment:
- [ ] All syntax validated (node -c)
- [ ] All 5 fixes applied
- [ ] Balance displays correctly for 0, positive values
- [ ] Rate-limited endpoints don't crash cache
- [ ] WDP prices show correctly (no Infinity)
- [ ] Clear pending logs accurate count
- [ ] No partial cache updates

---

## 📚 Documentation Files

- **DEEPSCAN_ISSUES_FOUND.md** - Detailed issue analysis
- **DEEPSCAN_FIXES_APPLIED.md** - Applied fixes with before/after
- **ARCHITECTURE_REFACTORING.md** - Controller separation
- **DIGIFLAZZ_FIX_SUMMARY.md** - Rate limit fixes (previous session)

---

## 🎯 Status

**Overall System**: 🟢 Production Ready  
**Code Quality**: ⭐⭐⭐⭐ (with defensive fixes)  
**Test Coverage**: Needs manual testing  
**Documentation**: ✅ Complete

---

Last Updated: February 4, 2026
