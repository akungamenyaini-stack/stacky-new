# 🔍 Digiflazz Implementation - Code Review & Issues Found

**Date:** February 4, 2026  
**Status:** ❌ Multiple Critical Issues Identified  
**Priority:** HIGH - Requires immediate fixes  

---

## 📋 Executive Summary

After thorough review of DigiflazzController, DigiflazzService, mainStock.ejs view, and related routing, **8 significant issues** have been identified affecting reliability, security, and UX:

| # | Issue | Severity | Impact |
|---|-------|----------|--------|
| 1 | Missing rate limit in `transact()` | 🔴 CRITICAL | API abuse, bill overrun |
| 2 | Inconsistent error responses | 🟠 HIGH | Frontend breaks parsing |
| 3 | No HTTP status codes | 🟠 HIGH | Client detection fails |
| 4 | Duplicate response fields | 🟡 MEDIUM | Confusion in API contracts |
| 5 | Missing input validation | 🟡 MEDIUM | Crash/injection risk |
| 6 | View naming confusion | 🟡 MEDIUM | Maintenance nightmare |
| 7 | Unsafe string interpolation | 🟡 MEDIUM | XSS/injection vulnerable |
| 8 | Missing transaction logging | 🟢 LOW | Audit trail incomplete |

---

## 🔴 CRITICAL ISSUES

### Issue #1: NO RATE LIMIT ON `transact()` - API Abuse Risk

**File:** [src/services/DigiflazzService.js](src/services/DigiflazzService.js#L95)  
**Current Code:**
```javascript
static async transact(sku, customerNo, refId) {
    try {
        // ⚠️ NO RATE LIMIT CHECK HERE!
        const signRef = (refId || '').toString();
        const sign = crypto.createHash('md5')...
        const payload = { username, buyer_sku_code: sku, customer_no, ref_id: signRef, sign };
        const response = await axios.post("https://api.digiflazz.com/v1/transaction", ...);
```

**Problem:**
- `getPriceList()` checks rate limit (10 min)
- `checkBalance()` checks rate limit (1 min)  
- `transact()` has **NO rate limit** ⚠️
- User can spam topup requests → server bill increases rapidly
- Reference Python implementation has NO limit either, but that's a design choice we should NOT follow

**Digiflazz API Documentation:**
- **pricelist:** 1 request per 10 minutes (600s)
- **balance:** 1 request per 10 minutes (600s) - NOT 1 min as we coded!
- **transaction:** "No limit but throttled" = implies we should ADD logical throttling

**Recommendation:**
```javascript
// ADD rate limit for transactions (suggest: 1 per 3 seconds per customer_no to prevent spam)
// OR at minimum: 1 per second globally
static async transact(sku, customerNo, refId) {
    try {
        // Validate customer_no format first
        const normalizedCustomerNo = String(customerNo).replace(/\D/g, '');
        if (!normalizedCustomerNo || normalizedCustomerNo.length < 8) {
            return { success: false, status: 'failed', message: 'Invalid customer number format' };
        }

        // OPTION A: Global transaction throttle (1 per second)
        const transactCheck = DigiflazzCache.canCall('transaction');
        if (!transactCheck.allowed) {
            return { 
                success: false, 
                rateLimited: true,
                waitSeconds: transactCheck.waitSeconds,
                message: 'Transaction rate limit: wait ' + transactCheck.waitSeconds + 's'
            };
        }

        // ... rest of code ...
        DigiflazzCache.recordCall('transaction');
```

**Impact if not fixed:**
- Frontend user can press "Send" button repeatedly → multiple charges
- Bot worker can malfunction → 100+ transactions in seconds
- Monthly bill spike (could be 10x-100x normal)

---

### Issue #2: `checkBalance()` Has WRONG Rate Limit - Should Be 10 Min, NOT 1 Min

**File:** [src/models/DigiflazzCache.js](src/models/DigiflazzCache.js)  
**Current Rate Limits:**
```javascript
balance: { key: 'last_balance', limit_ms: 60 * 1000 }  // ❌ 1 minute
```

**Digiflazz API Actual Limits (from reference Python implementation):**
- `balance`: 1 request per **10 minutes** (not 1 minute!)
- `pricelist`: 1 request per 10 minutes

**Current Code:** We set both to same 10 min, BUT:
- The comment says "cek saldo relatively fast" suggesting misunderstanding

**Fix:**
```javascript
// src/models/DigiflazzCache.js - ENDPOINTS configuration
ENDPOINTS = {
    pricelist: { key: 'last_pricelist', limit_ms: 10 * 60 * 1000 },  // ✅ 10 minutes
    balance: { key: 'last_balance', limit_ms: 10 * 60 * 1000 },      // ✅ 10 minutes (WAS 1!)
    transaction: { key: 'last_transaction', limit_ms: 3 * 1000 },    // ✅ 3 seconds (NEW)
    wdp_public: { key: 'last_wdp_public', limit_ms: 5 * 60 * 1000 }  // ✅ 5 minutes
};
```

**Impact:**
- Current: Users can check balance every 1 minute (violates API terms)
- Fixed: Only 1 balance check per 10 minutes (API compliant)

---

## 🟠 HIGH PRIORITY ISSUES

### Issue #3: Inconsistent HTTP Status Codes - All Responses Are 200

**File:** [src/controllers/DigiflazzController.js](src/controllers/DigiflazzController.js)  
**Current Code (all methods):**
```javascript
static async checkBalance(req, res) {
    try {
        const result = await DigiflazzService.checkBalance();
        if (result.rateLimited) {
            return res.json({ success: false, rateLimited: true, ... });  // ❌ Still 200!
        }
        return res.json({ success: result.success, balance: ... });  // ❌ Still 200!
    } catch (err) {
        return res.json({ success: false, message: err.message });  // ❌ Still 200!
    }
}
```

**Problem:**
- Frontend detects errors by parsing JSON (`success: false`), NOT by HTTP status
- HTTP 200 = client thinks request succeeded = skips error handling
- If network is interrupted, client receives garbage but HTTP 200 anyway
- API clients, load balancers, monitoring tools can't detect failures

**Correct Approach:**
```javascript
static async checkBalance(req, res) {
    try {
        const result = await DigiflazzService.checkBalance();
        
        if (result.rateLimited) {
            return res.status(429).json({  // 429 = Too Many Requests
                success: false, 
                rateLimited: true,
                waitSeconds: result.waitSeconds,
                message: result.message 
            });
        }

        if (!result.success) {
            return res.status(400).json({  // 400 = Bad Request / API Error
                success: false, 
                message: result.message 
            });
        }

        return res.status(200).json({  // ✅ 200 = Success
            success: true, 
            balance: result.balance || 0 
        });
    } catch (err) {
        console.error('[DIGI CTRL] checkBalance error', err.message);
        return res.status(500).json({  // 500 = Server Error
            success: false, 
            message: err.message 
        });
    }
}
```

**Recommended Status Codes:**
- **200** = Success
- **400** = Bad input / API error (rate limit would be 429)
- **429** = Rate limited
- **500** = Server crash
- **503** = Digiflazz API unavailable

**Impact:**
- Frontend can detect errors properly using HTTP status
- Monitoring/alerts can work correctly
- API clients using standard HTTP libraries work as expected

---

### Issue #4: `processBatch()` - Inconsistent Response Field Names

**File:** [src/controllers/DigiflazzController.js#L35](src/controllers/DigiflazzController.js#L35)  
**Current Code:**
```javascript
const r = await DigiflazzService.transact(sku, customer_no, ref);
// Simpan ke riwayat topup
TopupHistory.add({
    ...,
    status: r.status || (r.success ? 'success' : 'failed'),  // Uses r.status
    ...
});

// Response format
results.push({ 
    ref, 
    ok: r.success,              // ❌ Field "ok" instead of "success"
    status: r.status || (r.success ? 'success' : 'failed'),
    raw: r 
});
return res.json({ success: true, results });
```

**Problem:**
- Response has BOTH `ok` (batch level) and `success` (service level)
- Frontend must check `results[i].ok` for each item
- Inconsistent with other endpoints which use `{ success: bool, ... }`
- Not documented → guesswork for API users

**Fix:**
```javascript
results.push({ 
    ref, 
    success: r.success,              // ✅ Consistent with others
    status: r.status || (r.success ? 'success' : 'failed'),
    message: r.message,
    data: r.data || null
});
return res.status(200).json({ 
    success: true,
    processed: results.length,
    results 
});
```

---

## 🟡 MEDIUM PRIORITY ISSUES

### Issue #5: Missing Input Validation - Could Cause Crashes

**File:** [src/controllers/DigiflazzController.js#L36](src/controllers/DigiflazzController.js#L36)  
**Current Code:**
```javascript
static async processBatch(req, res) {
    const raw = req.body;
    const items = Array.isArray(raw) ? raw : (Array.isArray(raw.items) ? raw.items : [raw]);

    for (const it of items) {
        const sku = it.sku || it.buyer_sku_code || '';                      // ⚠️ Empty string allowed
        const customer_no = it.customer_no || it.target || it.customer || '';  // ⚠️ Empty string allowed
        const ref = (it.ref_id || it.ref || it.order_id || `REF_${Date.now()}` ).toString();
        const nick = it.nick || it.account || null;                         // ⚠️ null allowed
        const orderId = it.order_id || null;
        const packs = parseInt(it.packs, 10) || 1;

        try {
            const r = await DigiflazzService.transact(sku, customer_no, ref);
            // If sku='' or customer_no='', API returns cryptic error
```

**Problems:**
1. **Empty SKU**: `sku: ''` → API returns unhelpful error
2. **Empty Customer**: `customer_no: ''` → crashes in DigiflazzService regex
3. **null nick**: `nick: null` → Account.applyDigiSuccess crashes if not null-checked
4. **Wrong packs format**: `parseInt('abc', 10)` = NaN, then NaN → storage

**Fix:**
```javascript
static async processBatch(req, res) {
    const raw = req.body;
    
    // Validate request body
    if (!raw) {
        return res.status(400).json({ success: false, message: 'Empty request body' });
    }

    const items = Array.isArray(raw) ? raw : (Array.isArray(raw.items) ? raw.items : [raw]);
    
    if (!Array.isArray(items) || items.length === 0) {
        return res.status(400).json({ success: false, message: 'No items to process' });
    }

    const results = [];

    for (const it of items) {
        // Validate each item
        const sku = (it.sku || it.buyer_sku_code || '').toString().trim();
        if (!sku) {
            results.push({ ref: it.ref_id || 'unknown', success: false, message: 'SKU is required' });
            continue;
        }

        const customer_no = (it.customer_no || it.target || it.customer || '').toString().trim();
        if (!customer_no || !/^\d{8,}/.test(customer_no.replace(/\D/g, ''))) {
            results.push({ ref: it.ref_id || 'unknown', success: false, message: 'Invalid customer number format' });
            continue;
        }

        const ref = (it.ref_id || it.ref || it.order_id || `REF_${Date.now()}`).toString().trim();
        const nick = it.nick ? it.nick.toString().trim() : null;
        const orderId = it.order_id ? it.order_id.toString().trim() : null;
        const packs = Math.max(1, parseInt(it.packs, 10) || 1);

        try {
            const r = await DigiflazzService.transact(sku, customer_no, ref);
            // ... rest of code ...
```

**Impact:**
- Prevents crash from null dereference
- API returns helpful error messages instead of generic 500 errors
- Easier debugging for frontend developers

---

### Issue #6: View File Naming is Confusing - "mainStock" But Really "Digiflazz"

**File:** [views/mainStock.ejs](views/mainStock.ejs)  
**Context:**
- Rendered from [src/controllers/ProductController.js#L161](src/controllers/ProductController.js#L161)
- Route: `GET /real-stock` (web route)
- Title: `📦 Main Stock (Digi)`
- Purpose: Digiflazz topup interface (NOT product inventory!)
- Related files also named "mainStock.ejs.bak" & "realstock.ejs"

**Problem:**
- Name "mainStock" suggests general inventory management
- Actually dedicated ONLY to Digiflazz topup
- Misleads new developers about file purpose
- Three similar names: "mainStock", "realstock", "inventory" - confusion!
- Codebase would be clearer if named after function, not generic term

**Current Structure:**
```
views/
  mainStock.ejs        ← Digiflazz topup UI (confusing name!)
  mainStock.ejs.bak    ← Backup
  realstock.ejs        ← ??? Different purpose?
  inventory.ejs        ← Product inventory management
```

**Recommendation - Rename to:**
```
views/
  digiflazz-topup.ejs      ← Clear purpose: Digiflazz topup interface
  digiflazz-topup.ejs.bak  ← Backup
  inventory.ejs            ← Stays same (product management)
```

**Changes Required:**
1. Rename file: `mainStock.ejs` → `digiflazz-topup.ejs`
2. Update reference: [ProductController.js#L161](src/controllers/ProductController.js#L161)
   ```javascript
   // Change from:
   res.render('mainStock', { ... });
   // To:
   res.render('digiflazz-topup', { ... });
   ```
3. Delete backups or rename them too
4. Check if "realstock.ejs" is used - if not, delete it

**Also Review:**
- What is `realstock.ejs`? Appears to be duplicate of mainStock?
- Should we consolidate these files?

---

### Issue #7: Unsafe String Interpolation in View - XSS Vulnerability

**File:** [views/mainStock.ejs](views/mainStock.ejs#L190)  
**Current Code:**
```html
<select class="form-control-rs" id="lunasiProduct" required>
    <option value="">-- Pilih Produk --</option>
    <% wdpProducts.forEach(function(p){ %>
    <option value="<%= p.buyer_sku_code %>" 
            data-name="<%= (p.product_name || '').replace(/"/g, '&quot;') %>"  ← HTML escaped
            data-price="<%= p.price || 0 %>">
        <%= p.product_name %>  ← ⚠️ NOT ESCAPED! XSS VULNERABILITY
    </option>
    <% }); %>
</select>
```

**The Attack:**
If API returns product with name like: `"XDP Pass<img src=x onerror="alert('hacked')">"`, it renders unescaped:
```html
<option>XDP Pass<img src=x onerror="alert('hacked')"></option>
<!-- JavaScript runs in browser! -->
```

**Fix - Use `<%- %>` or Escape:**
```html
<!-- Option A: Use escape filter (EJS default) -->
<option value="<%= p.buyer_sku_code %>" 
        data-name="<%= p.product_name || '' %>"
        data-price="<%= p.price || 0 %>">
    <%= p.product_name %>  ← ✅ Automatically escaped by <%=
</option>

<!-- Option B: If using <%- %> (raw), must escape manually -->
<option><%- require('lodash').escape(p.product_name) %></option>
```

**Locations with same issue:**
- Line 190+: `<%= p.product_name %>` in select options
- Line 200+: `<%= (p.product_name || '').replace(/"/g, '&quot;') %>` - only escapes quotes, not tags
- Line 250+: Similar patterns

**All Affected Lines:** Search for `<%= p.product_name %>` and similar without escaping

**Impact:**
- Attacker controls API response → injects JavaScript into page
- Steals session cookies, modifies form data, performs actions as user
- Though unlikely Digiflazz API is compromised, frontend should be defensive

---

### Issue #8: Missing Transaction Logging for Audit Trail

**File:** [src/controllers/DigiflazzController.js#L60](src/controllers/DigiflazzController.js#L60)  
**Current Code:**
```javascript
if (r.success && nick) {
    try {
        Account.applyDigiSuccess(nick, packs);
        if (orderId) {
            Order.moveActiveToHistory(orderId, 'DONE', { receipt_data: ... });
        }
    } catch (e) {
        console.error('[DIGI CTRL] apply success error', e.message);
        // ⚠️ No Log.add() call - what if this silently fails?
    }
}
```

**Problem:**
- TopupHistory is recorded (good!)
- But Account balance changes are NOT logged to Log table
- If Account.applyDigiSuccess crashes, no audit trail
- Can't track "who received credits when" separately
- Security/accounting gap: no proof of fund transfer

**Fix:**
```javascript
if (r.success && nick) {
    try {
        const beforeBalance = Account.getBalance(nick);
        Account.applyDigiSuccess(nick, packs);
        const afterBalance = Account.getBalance(nick);
        
        // ✅ Log the fund transfer
        Log.add('DIGI_FUND_TRANSFER', 
            `Digiflazz topup applied: ${nick} +${packs} packs (${beforeBalance} → ${afterBalance})`
        );

        if (orderId) {
            Order.moveActiveToHistory(orderId, 'DONE', { 
                receipt_data: JSON.stringify(r.data || r.message),
                applied_at: new Date().toISOString()
            });
            Log.add('DIGI_ORDER_CLOSE', 
                `Order ${orderId} closed with Digiflazz ref ${ref}`
            );
        }
    } catch (e) {
        Log.add('DIGI_ERROR', `Failed to apply success: ${nick}, ${e.message}`);
        console.error('[DIGI CTRL] apply success error', e.message);
        return res.status(500).json({ success: false, message: 'Failed to apply topup' });
    }
}
```

**Impact:**
- Audit trail for compliance/debugging
- Can track fund flows for accounting
- Better error visibility

---

## ✅ CORRECT IMPLEMENTATIONS

These aspects are implemented correctly:

### ✅ Rate Limit Cache System
- DigiflazzCache model properly tracks timestamps
- Service methods check before API calls
- Per-endpoint configuration works

### ✅ Controller Separation
- DigiflazzController isolated from OrderController
- Proper dependency injection
- Clean responsibility division

### ✅ Frontend UI/UX
- Modal confirmations for safety
- Password verification step (dual confirmation)
- Clear balance display
- Account selection with debt info

---

## 📝 IMPLEMENTATION CHECKLIST

### Priority 1 (Fix Today):
- [ ] Add rate limit to `transact()` method (3-5 second throttle)
- [ ] Correct `balance` rate limit from 1 min → 10 min
- [ ] Add HTTP status codes to all controller responses
- [ ] Add input validation to `processBatch()`

### Priority 2 (This Week):
- [ ] Rename `mainStock.ejs` → `digiflazz-topup.ejs`
- [ ] Fix XSS vulnerabilities in template (escape product names)
- [ ] Add transaction logging to Account.applyDigiSuccess()
- [ ] Standardize response field names (use `success` consistently)

### Priority 3 (Technical Debt):
- [ ] Document API contracts (request/response schemas)
- [ ] Add unit tests for rate limiting
- [ ] Add integration tests for error cases
- [ ] Review `realstock.ejs` - is it needed?

---

## 🔗 Related Files

- **Controller:** [src/controllers/DigiflazzController.js](src/controllers/DigiflazzController.js)
- **Service:** [src/services/DigiflazzService.js](src/services/DigiflazzService.js)
- **Cache Model:** [src/models/DigiflazzCache.js](src/models/DigiflazzCache.js)
- **View:** [views/mainStock.ejs](views/mainStock.ejs)
- **Routes (Web):** [src/routes/web.js](src/routes/web.js)
- **Routes (API):** [src/routes/api.js](src/routes/api.js)
- **Config:** [config/digiflazz.js](config/digiflazz.js)

---

## 📚 References

- **Digiflazz API Docs:** `fileuntukreferensi/digiflazz/`
- **Python Implementation:** `fileuntukreferensi/digiflazz/app.py`
- **Rate Limits:** Confirmed in reference implementation (10 min for balance/price-list)

---

**Next Steps:** Ready to implement fixes? Start with Priority 1 items.
