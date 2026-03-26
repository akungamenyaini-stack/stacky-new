# 🚀 SESSION 2 QUICKSTART GUIDE

**Created:** 24 Maret 2026  
**For:** Next Development Session (Setting & Order Protection)  
**Time Available:** 100 minutes  
**Difficulty:** Medium

---

## WHAT WAS COMPLETED IN SESSION 1

✅ **3 Issues Fixed (75 minutes)**

1. **OrderController.process()** - Now async with await + error handling
2. **OrderController.cancel()** - Now async with await for sequential refunds
3. **DashboardController.saveAccount()** - Now async with await
4. **Log.add()** - Complete rewrite: async + FileLock + TTL cleanup

**Files Modified:**
- src/controllers/OrderController.js
- src/controllers/DashboardController.js
- src/models/Log.js

**Documentation Created:**
- COMPREHENSIVE_DATABASE_AUDIT_2026.md
- DATABASE_FIXES_SOLUTIONS_FULL.md
- DATABASE_AUDIT_VISUAL_SUMMARY.txt
- DATABASE_ISSUES_QUICK_REFERENCE.md
- IMPLEMENTATION_SESSION_REPORT_1.md
- IMPLEMENTATION_PROGRESS_TRACKER.md (THIS DOCUMENT)

---

## SESSION 2 MISSION

### FIX #4: Setting.update() Protection [45 min]

**File:** `src/models/Setting.js`

**Problem:**
```javascript
// CURRENT (UNPROTECTED):
Setting.update = function(key, value) {
  const settings = db.read('settings');
  settings[key] = value;
  db.write(settings);  // ❌ No protection!
};

// Called 4x in a row from DashboardController.saveReceiptTemplate():
Setting.update('currency', data.currency);
Setting.update('prefix', data.prefix);
Setting.update('logo', data.logo);
Setting.update('footer', data.footer);
```

**Solution:**
```javascript
// TARGET (PROTECTED):
Setting.update = async function(key, value) {
  const lockFilePath = path.join(__dirname, '../database/setting.lock');
  const release = await FileLock.acquire(lockFilePath);
  
  try {
    const settings = db.read('settings');
    
    // Add validation
    if (!key || typeof value === 'undefined') {
      throw new Error(`Invalid setting: ${key} = ${value}`);
    }
    
    settings[key] = value;
    settings._updatedAt = new Date().toISOString();
    
    await db.write(settings);
    
    // Clear cache since settings changed
    CacheManager.invalidate('settings');
    
    return settings;
  } finally {
    release();
  }
};
```

**Also Create:**
```javascript
// New batch method for atomic updates
Setting.updateBatch = async function(updates) {
  const lockFilePath = path.join(__dirname, '../database/setting.lock');
  const release = await FileLock.acquire(lockFilePath);
  
  try {
    const settings = db.read('settings');
    
    // Validate all updates first
    for (const [key, value] of Object.entries(updates)) {
      if (!key || typeof value === 'undefined') {
        throw new Error(`Invalid setting: ${key} = ${value}`);
      }
    }
    
    // Apply all updates atomically
    Object.assign(settings, updates);
    settings._updatedAt = new Date().toISOString();
    
    await db.write(settings);
    CacheManager.invalidate('settings');
    
    return settings;
  } finally {
    release();
  }
};
```

**Update File:** `src/controllers/DashboardController.js`
```javascript
// OLD (Line ~220):
Setting.update('currency', newReceipt.currency);
Setting.update('prefix', newReceipt.prefix);
Setting.update('logo', newReceipt.logo);
Setting.update('footer', newReceipt.footer);

// NEW:
await Setting.updateBatch({
  'currency': newReceipt.currency,
  'prefix': newReceipt.prefix,
  'logo': newReceipt.logo,
  'footer': newReceipt.footer
});
```

**Checklist:**
- [ ] Update Setting.update() to async with FileLock
- [ ] Create Setting.updateBatch() for multi-update atomicity
- [ ] Update DashboardController.saveReceiptTemplate() to use batch
- [ ] Add try/catch error handling
- [ ] Test: concurrent setting changes
- [ ] Verify: cache invalidation works

**Estimated Time:** 45 minutes

---

### FIX #5: Order Methods Protection [30 min]

**File:** `src/models/Order.js`

**Problem:**
```javascript
// CURRENT (UNPROTECTED):
Order.markAsNotified = function(orderId) {
  const orders = db.read('orders');
  const order = orders.active.find(o => o.id === orderId);
  if (order) {
    order.notified = true;
    db.write(orders);  // ❌ No protection!
  }
};

Order.updateActive = function(orderId, updates) {
  const orders = db.read('orders');
  const order = orders.active.find(o => o.id === orderId);
  if (order) {
    Object.assign(order, updates);
    db.write(orders);  // ❌ No protection!
  }
};
```

**Solution (for markAsNotified):**
```javascript
Order.markAsNotified = async function(orderId) {
  const lockFilePath = path.join(__dirname, '../database/order.lock');
  const release = await FileLock.acquire(lockFilePath);
  
  try {
    const orders = db.read('orders');
    const order = orders.active.find(o => o.id === orderId);
    
    if (!order) {
      throw new Error(`Order not found: ${orderId}`);
    }
    
    order.notified = true;
    order._notifiedAt = new Date().toISOString();
    
    await db.write(orders);
    
    // Log the change
    await Log.add({
      type: 'ORDER_NOTIFIED',
      orderId: orderId,
      timestamp: new Date().toISOString()
    });
    
    return order;
  } finally {
    release();
  }
};
```

**Solution (for updateActive):**
```javascript
Order.updateActive = async function(orderId, updates) {
  const lockFilePath = path.join(__dirname, '../database/order.lock');
  const release = await FileLock.acquire(lockFilePath);
  
  try {
    const orders = db.read('orders');
    const order = orders.active.find(o => o.id === orderId);
    
    if (!order) {
      throw new Error(`Order not found: ${orderId}`);
    }
    
    // Validate updates
    const validFields = ['status', 'message', 'notified'];
    for (const key of Object.keys(updates)) {
      if (!validFields.includes(key)) {
        throw new Error(`Invalid field: ${key}`);
      }
    }
    
    Object.assign(order, updates);
    order._updatedAt = new Date().toISOString();
    
    await db.write(orders);
    
    // Log significant changes
    if (updates.status) {
      await Log.add({
        type: 'ORDER_STATUS_CHANGED',
        orderId: orderId,
        newStatus: updates.status,
        timestamp: new Date().toISOString()
      });
    }
    
    return order;
  } finally {
    release();
  }
};
```

**Find This Location:**
```bash
grep -n "Order.markAsNotified" src/models/Order.js
grep -n "Order.updateActive" src/models/Order.js
```

**Update Callers:**
- OrderController.delay() - uses markAsNotified
  - Change from: `Order.markAsNotified(orderId)`
  - Change to: `await Order.markAsNotified(orderId)`
- Any other direct calls to updateActive

**Checklist:**
- [ ] Update Order.markAsNotified() to async with FileLock
- [ ] Update Order.updateActive() to async with FileLock
- [ ] Add error handling and logging
- [ ] Update all callers (search for method names)
- [ ] Test: concurrent order updates
- [ ] Verify: status changes are logged

**Estimated Time:** 30 minutes

---

## TESTING PLAN FOR SESSION 2

### Before Fixes:
```bash
# Start fresh (optional)
rm database/orders.json database/settings.json
npm start
```

### Test 1: Setting Atomic Update
```
1. Open Settings page
2. Change all 4 settings at once (currency, prefix, logo, footer)
3. Check: No corruption, all 4 values saved
4. Open DevTools console: `CacheManager.getStats()`
   - Should show cache was invalidated (setget count reset)
```

### Test 2: Order Protected Update
```
1. Create an order
2. Open order in console: `db.read('orders').active[0]`
3. Create 5 orders concurrently (in 5 different browser tabs)
4. Check: All orders created, no corruption
5. Cancel one order
6. Check: Refund applied, log shows the cancellation
```

### Test 3: Concurrent Writes
```
1. Open DevTools in 3 browser tabs
2. In tab 1: Create account
3. In tab 2: Edit setting
4. In tab 3: Create order
5. Close tabs while operations in progress
6. Reopen app: Check for data corruption
   - orders.json should be valid JSON
   - settings.json should be valid JSON
   - accounts.json should be valid JSON
```

### Test 4: Error Handling
```
// In console:
await Setting.update('invalid_key_with/slash', 'bad');
// Should reject with clear error

// Try to update non-existent order:
await Order.updateActive('FAKE_ID_999', {status: 'completed'});
// Should reject with clear error
```

---

## FILES TO MODIFY

| File | Change Type | Method(s) | Lines |
|------|------------|-----------|-------|
| Setting.js | Rewrite + Add | update(), updateBatch() | 30 + 35 |
| Order.js | Rewrite x2 | markAsNotified(), updateActive() | 35 + 35 |
| DashboardController.js | Update | saveReceiptTemplate() | 15 |
| OrderController.js | Update calls | delay() method | 5 |

**Total Lines:** ~150 lines
**Total Time:** 100 minutes (45 + 30 + 15 buffer + 10 testing)

---

## COMMANDS FOR SESSION 2

```bash
# Check current state
cd /media/rifqireis/New Volume/my-project/Tokoku/stacky-new

# Start npm server for testing
npm start

# In another terminal, run tests:
node test-status-change-flow.js

# Quick validation
node -e "
const db = require('./src/core/Database');
const orders = db.read('orders');
console.log('Active orders:', orders.active.length);
console.log('Valid JSON:', JSON.stringify(orders) ? 'YES' : 'NO');
"
```

---

## SUCCESS CRITERIA FOR SESSION 2

- [ ] Setting.update() is async with FileLock
- [ ] Setting.updateBatch() created and working
- [ ] Order.markAsNotified() is async with FileLock
- [ ] Order.updateActive() is async with FileLock
- [ ] All callers updated with await
- [ ] Error handling in place
- [ ] Test 1: Settings update works without corruption
- [ ] Test 2: Concurrent order updates safe
- [ ] Test 3: Crash during write doesn't corrupt files
- [ ] Test 4: Errors properly rejected with messages
- [ ] Documentation updated with Session 2 findings

---

## IF SOMETHING GOES WRONG

### Syntax Error:
```bash
# Check for issues:
node -c src/models/Setting.js
node -c src/models/Order.js
```

### Can't Find Method:
```bash
# Search for exact location:
grep -n "markAsNotified\|updateActive" src/models/Order.js
```

### Changes Didn't Apply:
```bash
# Check if file was actually modified:
git diff src/models/Order.js
```

### Need to Rollback:
```bash
# Either revert last change or restore from backup:
git checkout src/models/Order.js
```

---

## QUICK REFERENCE: Async Pattern Used

```javascript
// Pattern for all Session 2 fixes:
MethodName = async function(param) {
  const lockFile = path.join(__dirname, '../database/lock.file');
  const release = await FileLock.acquire(lockFile);
  
  try {
    // 1. Read
    const data = db.read('file');
    
    // 2. Validate
    if (!valid) throw new Error('reason');
    
    // 3. Update
    data.field = newValue;
    data._updatedAt = new Date().toISOString();
    
    // 4. Write (async)
    await db.write(data);
    
    // 5. Log
    await Log.add({ type: 'ACTION', details: newValue });
    
    // 6. Return
    return data;
  } finally {
    release();  // Always release lock
  }
};
```

---

**Estimated Total Time for Session 2:** 100 minutes  
**Expected Result:** All Phase 2 issues fixed, system harder to break  
**Next Step After Session 2:** Phase 3 (cleanup + validation) in Session 3

Good luck! 🎯

