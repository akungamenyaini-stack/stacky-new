# 🛠️ COMPREHENSIVE SOLUTIONS FOR ALL DATABASE ISSUES
**Date:** 24 Maret 2026  
**Status:** READY TO IMPLEMENT  
**Total Changes:** ~600 lines of code  

---

## SOLUSI MASALAH #1: Missing `await` on Async Calls

### Files Yang Perlu Diubah:
1. OrderController.js (2 methods)
2. DashboardController.js (1 method)
3. InventoryController.js (Already correct - using await)

### Solusi 1a: OrderController.process() Line 143

**BEFORE:**
```javascript
static process(req, res) {
    // ... lots of code ...
    
    Object.entries(deductionBreakdown).forEach(([nick, amount]) => {
        const idx = Account.findIndexByNick(nick);
        if (idx !== -1) {
            all[idx].diamond -= amount;
        }
    });
    Account.saveAll(all);  // ❌ NOT AWAITED
    
    const newOrder = {...};
    Order.addActive(newOrder);  // ❌ NOT AWAITED
    
    Log.add('NEW_ORDER', ...);
    res.redirect('/cashier');  // ← Sent BEFORE async completes!
}
```

**AFTER:**
```javascript
static async process(req, res) {  // ← Add async!
    // ... lots of code ...
    
    try {
        Object.entries(deductionBreakdown).forEach(([nick, amount]) => {
            const idx = Account.findIndexByNick(nick);
            if (idx !== -1) {
                all[idx].diamond -= amount;
            }
        });
        
        await Account.saveAll(all);   // ← ADD AWAIT!
        const newOrder = {...};
        await Order.addActive(newOrder);  // ← ADD AWAIT!
        
        Log.add('NEW_ORDER', ...);
        res.redirect('/cashier');
    } catch (error) {
        console.error('[PROCESS ERROR]', error.message);
        Log.add('ORDER_PROCESS_ERROR', error.message);
        res.status(500).render('error', {
            title: 'Gagal Membuat Order',
            message: error.message
        });
    }
}
```

### Solusi 1b: OrderController.cancel() Line 367

**BEFORE:**
```javascript
static cancel(req, res) {
    const { id } = req.body;
    const order = Order.moveActiveToHistory(id, 'CANCELLED');  // ❌ NOT AWAITED
    
    if (order) {
        if (order.type !== 'DIGI') {
            const breakdown = order.deduction_breakdown || {...};
            Object.entries(breakdown).forEach(([nick, amount]) => {
                const { index, all } = Account.findByNick(nick);
                if (index !== -1) {
                    all[index].diamond += amount;
                    Account.saveAll(all);  // ❌ NOT AWAITED
                    Log.add('ORDER_REFUND_SUCCESS', ...);
                } else {
                    Log.add('ORDER_REFUND_FAILED', {...});
                }
            });
        }
    }
    res.redirect('/orders');
}
```

**AFTER:**
```javascript
static async cancel(req, res) {  // ← Add async!
    try {
        const { id } = req.body;
        const order = await Order.moveActiveToHistory(id, 'CANCELLED');  // ← AWAIT!
        
        if (order) {
            if (order.type !== 'DIGI') {
                const breakdown = order.deduction_breakdown || {...};
                
                // ✓ Better: Process refunds sequentially instead of concurrent loops
                for (const [nick, amount] of Object.entries(breakdown)) {
                    const { index, all } = Account.findByNick(nick);
                    if (index !== -1) {
                        all[index].diamond += amount;
                        await Account.saveAll(all);  // ← AWAIT!
                        Log.add('ORDER_REFUND_SUCCESS', ...);
                    } else {
                        Log.add('ORDER_REFUND_FAILED', {...});
                    }
                }
            }
        }
        
        res.redirect('/orders');
    } catch (error) {
        console.error('[CANCEL ERROR]', error.message);
        Log.add('ORDER_CANCEL_ERROR', error.message);
        res.status(500).send('Gagal membatalkan order');
    }
}
```

### Solusi 1c: DashboardController.saveAccount() Lines 105 & 127

**BEFORE:**
```javascript
static saveAccount(req, res) {
    const action = (req.body.action || '').toLowerCase();
    // ...
    
    if (action === 'edit' && oldNick) {
        const idx = Account.findIndexByNick(oldNick);
        if (idx !== -1) {
            accounts[idx].nick = nick;
            accounts[idx].id = id || accounts[idx].id;
            Account.saveAll(accounts);  // ❌ Line 105, NOT AWAITED
        }
        return res.redirect(req.body.redirect || '/settings');
    }
    
    if (action === 'add') {
        // ...
        accounts.push({...});
        Account.saveAll(accounts);  // ❌ Line 127, NOT AWAITED
        if (req.xhr || req.headers.accept?.includes('application/json')) {
            return res.json({ ok: true, message: 'Akun ditambah.' });
        }
        return res.redirect(req.body.redirect || '/inventory');
    }
}
```

**AFTER:**
```javascript
static async saveAccount(req, res) {  // ← Add async!
    try {
        const action = (req.body.action || '').toLowerCase();
        const nick = (req.body.nick || '').trim();
        const id = (req.body.id || '').trim();
        const oldNick = (req.body.oldNick || '').trim();
        const accounts = Account.getAll();
        
        if (action === 'delete' && oldNick) {
            Account.deleteByNick(oldNick);
            return res.redirect(req.body.redirect || '/settings');
        }
        
        if (!nick) return res.redirect(req.body.redirect || '/settings');
        
        if (action === 'edit' && oldNick) {
            const idx = Account.findIndexByNick(oldNick);
            if (idx !== -1) {
                accounts[idx].nick = nick;
                accounts[idx].id = id || accounts[idx].id;
                await Account.saveAll(accounts);  // ← ADD AWAIT!
            }
            return res.redirect(req.body.redirect || '/settings');
        }
        
        if (action === 'add') {
            const exists = Account.findIndexByNick(nick) !== -1;
            if (exists) {
                if (req.xhr || req.headers.accept?.includes('application/json')) {
                    return res.status(400).json({ ok: false, message: 'Nick sudah ada.' });
                }
                return res.redirect((req.body.redirect || '/inventory') + '?err=duplicate');
            }
            const todayStr = new Date().toISOString().split('T')[0];
            accounts.push({
                id: id || `${Date.now()}(0)`,
                nick,
                diamond: 0,
                wdp_days: 0,
                last_wdp_date: todayStr
            });
            await Account.saveAll(accounts);  // ← ADD AWAIT!
            if (req.xhr || req.headers.accept?.includes('application/json')) {
                return res.json({ ok: true, message: 'Akun ditambah.' });
            }
            return res.redirect(req.body.redirect || '/inventory');
        }
        
        return res.redirect(req.body.redirect || '/settings');
    } catch (error) {
        console.error('[SAVEACCOUNT ERROR]', error.message);
        return res.status(500).render('error', {
            title: 'Gagal Menyimpan Akun',
            message: error.message
        });
    }
}
```

---

## SOLUSI MASALAH #2: Unprotected Write Operations

### Solusi 2a: Protect Log.add()

**Current Status:** Log.js uses direct db.write() without protection

**Approach:** Make Log async-friendly (similar to Account.saveAll())

**BEFORE:**
```javascript
const JSONDriver = require('./JSONDriver');

const db = new JSONDriver('database/core/logs.json', { audit: [] });

class Log {
    static getAll() {
        return db.read().audit || [];
    }

    static add(action, details) {
        const data = db.read();
        if (!data.audit) data.audit = [];
        
        const newLog = {
            time: new Date().toLocaleString('id-ID'),
            action: action,
            details: details
        };
        
        data.audit.unshift(newLog);
        if (data.audit.length > 100) data.audit.pop();
        
        db.write(data);  // ❌ NOT PROTECTED
    }
}

module.exports = Log;
```

**AFTER:**
```javascript
const JSONDriver = require('./JSONDriver');
const FileLock = require('./FileLock');

const db = new JSONDriver('database/core/logs.json', { audit: [] });

class Log {
    static getAll() {
        return db.read().audit || [];
    }

    /**
     * ✓ Now async with FileLock protection
     * Usage: await Log.add(...) or Log.add(...).catch(err => ...)
     */
    static async add(action, details) {
        const lockFilePath = 'database/core/logs.json';
        let release = null;

        try {
            // Acquire lock
            release = await FileLock.acquire(lockFilePath);

            // Read, modify, write
            const data = db.read();
            if (!data.audit) data.audit = [];

            const newLog = {
                time: new Date().toLocaleString('id-ID'),
                action: action,
                details: details,
                _timestamp: Date.now()  // ← Add for TTL cleanup later
            };

            data.audit.unshift(newLog);
            
            // Enhanced cleanup: Keep last 100 entries OR entries from last 30 days
            const thirtyDaysAgo = Date.now() - (30 * 24 * 60 * 60 * 1000);
            data.audit = data.audit.filter(entry => {
                return entry._timestamp > thirtyDaysAgo && data.audit.indexOf(entry) < 100;
            });

            db.write(data);
            return true;
        } catch (err) {
            console.error('[LOG ERROR]', err.message);
            // Still log to console as fallback
            console.log(`[FALLBACK LOG] ${action}: ${details}`);
            return false;
        } finally {
            if (release) release();
        }
    }
}

module.exports = Log;
```

**Update all callers:**
```javascript
// Old: Log.add(action, details);
// New: await Log.add(action, details);
// Or: Log.add(action, details).catch(err => console.error(err));

// In async context:
await Log.add('ORDER_CREATED', {orderId: '123'});

// In non-async context:
Log.add('ORDER_CREATED', {orderId: '123'}).catch(err => {
    console.error('Failed to log:', err);
});
```

### Solusi 2b: Protect Setting.update()

**BEFORE:**
```javascript
class Setting {
    static update(key, value) {
        const data = db.read();
        data[key] = value;
        db.write(data);  // ❌ NOT PROTECTED
        return data;
    }
}
```

**AFTER:**
```javascript
const FileLock = require('./FileLock');

class Setting {
    /**
     * Update single setting key with FileLock protection
     */
    static async update(key, value) {
        const lockFilePath = 'database/core/settings.json';
        let release = null;

        try {
            release = await FileLock.acquire(lockFilePath);
            const data = db.read();
            data[key] = value;
            db.write(data);
            return data;
        } catch (err) {
            console.error('[SETTING ERROR] Failed to update', key, ':', err.message);
            throw err;
        } finally {
            if (release) release();
        }
    }

    /**
     * Update multiple settings atomically (better than 4 separate updates)
     * Usage: await Setting.updateBatch({key1: val1, key2: val2, ...})
     */
    static async updateBatch(updates) {
        const lockFilePath = 'database/core/settings.json';
        let release = null;

        try {
            release = await FileLock.acquire(lockFilePath);
            const data = db.read();
            
            for (const [key, value] of Object.entries(updates)) {
                data[key] = value;
            }
            
            db.write(data);
            return data;
        } catch (err) {
            console.error('[SETTING ERROR] Failed batch update:', err.message);
            throw err;
        } finally {
            if (release) release();
        }
    }
}
```

**Update DashboardController to use batch update:**
```javascript
// OLD (4 separate writes):
static saveReceiptTemplate(req, res) {
    Setting.update('receipt_template_a_id', ...);   // Write 1
    Setting.update('receipt_template_a_en', ...);   // Write 2
    Setting.update('receipt_template_b_id', ...);   // Write 3
    Setting.update('receipt_template_b_en', ...);   // Write 4
    res.redirect('/settings');
}

// NEW (1 atomic write):
static async saveReceiptTemplate(req, res) {
    try {
        await Setting.updateBatch({
            receipt_template_a_id: (req.body.receipt_template_a_id || '').trim(),
            receipt_template_a_en: (req.body.receipt_template_a_en || '').trim(),
            receipt_template_b_id: (req.body.receipt_template_b_id || '').trim(),
            receipt_template_b_en: (req.body.receipt_template_b_en || '').trim()
        });
        res.redirect('/settings');
    } catch (error) {
        res.status(500).send('Gagal menyimpan template');
    }
}
```

### Solusi 2c: Protect Order inline writes

**Convert markAsNotified() and updateActive() to async:**

**BEFORE:**
```javascript
// Order.js
static markAsNotified(orderId) {
    const data = db.read();
    const idx = IndexManager.findIndexByField('orders_active', 'id', orderId);
    if (idx !== -1) {
        data.active[idx].notified = true;
        db.write(data);  // ❌ NOT PROTECTED
    }
}

static updateActive(orderId, updates) {
    const data = db.read();
    const idx = IndexManager.findIndexByField('orders_active', 'id', orderId);
    if (idx !== -1) {
        Object.assign(data.active[idx], updates);
        db.write(data);  // ❌ NOT PROTECTED
    }
}
```

**AFTER:**
```javascript
static async markAsNotified(orderId) {
    const lockFilePath = 'database/core/orders.json';
    let release = null;
    let txid = null;

    try {
        release = await FileLock.acquire(lockFilePath);
        const data = db.read();
        const idx = IndexManager.findIndexByField('orders_active', 'id', orderId);
        
        if (idx !== -1) {
            txid = TransactionLogger.log('ORDER_MARK_NOTIFIED', {orderId}, 'PENDING');
            data.active[idx].notified = true;
            
            const success = db.write(data);
            if (!success) throw new Error('Failed to write');
            
            TransactionLogger.commit(txid);
            CacheManager.invalidate('orders_active');
            IndexManager.invalidateIndex('orders_active', 'id');
            return true;
        }
        return false;
    } catch (err) {
        if (txid) TransactionLogger.rollback(txid);
        console.error('[ORDER] markAsNotified error:', err.message);
        throw err;
    } finally {
        if (release) release();
    }
}

static async updateActive(orderId, updates) {
    const lockFilePath = 'database/core/orders.json';
    let release = null;
    let txid = null;

    try {
        release = await FileLock.acquire(lockFilePath);
        const data = db.read();
        const idx = IndexManager.findIndexByField('orders_active', 'id', orderId);
        
        if (idx !== -1) {
            txid = TransactionLogger.log('ORDER_UPDATE_ACTIVE', {orderId, updates}, 'PENDING');
            Object.assign(data.active[idx], updates);
            
            const success = db.write(data);
            if (!success) throw new Error('Failed to write');
            
            TransactionLogger.commit(txid);
            CacheManager.invalidate('orders_active');
            IndexManager.invalidateIndex('orders_active', 'id');
            return true;
        }
        return false;
    } catch (err) {
        if (txid) TransactionLogger.rollback(txid);
        console.error('[ORDER] updateActive error:', err.message);
        throw err;
    } finally {
        if (release) release();
    }
}
```

**Update callers in OrderController:**
```javascript
// OLD:
Order.updateActive(id, { status: 'delayed', resume_at, receipt_data });

// NEW:
await Order.updateActive(id, { status: 'delayed', resume_at, receipt_data });
```

### Solusi 2d: Protect OrderStatusTracker

**BEFORE:**
```javascript
static recordProcessed(ref_id, details) {
    const data = db.read();
    data.processed = data.processed || {};
    data.processed[ref_id] = {...};
    db.write(data);  // ❌ NOT PROTECTED
}
```

**AFTER:**
```javascript
const FileLock = require('./FileLock');

static async recordProcessed(ref_id, details) {
    const lockFilePath = 'database/core/order_status_tracker.json';
    let release = null;

    try {
        release = await FileLock.acquire(lockFilePath);
        const data = db.read();
        
        if (!data.processed) data.processed = {};
        data.processed[ref_id] = {
            ref_id, nick: details.nick || '-',
            user_id: details.user_id || '-',
            amount_packs: parseInt(details.amount_packs || 1, 10),
            api_status: 'success',
            account_updated: true,
            diamond_added: parseInt(details.diamond_added || 80, 10),
            days_added: parseInt(details.days_added || 7, 10),
            processed_at: Date.now(),
            processed_by: 'order-status-checker',
            note: details.note || 'Account inventory updated successfully'
        };

        if (data.pending) delete data.pending[ref_id];
        if (data.failed) delete data.failed[ref_id];

        db.write(data);
        return true;
    } catch (error) {
        console.error('[TRACKER] Error recording processed:', error.message);
        return false;
    } finally {
        if (release) release();
    }
}

// Similar for recordFailed() and recordPending()...
```

---

## SOLUSI MASALAH #3 & #4: File Cleanup + Error Handling

### Solusi 3a: Automatic Log Cleanup

Enhance Log.add():
```javascript
static async add(action, details) {
    // ... existing code ...
    
    // Enhanced cleanup with TTL
    const thirtyDaysAgo = Date.now() - (30 * 24 * 60 * 60 * 1000);
    data.audit = data.audit
        .filter(entry => entry._timestamp > thirtyDaysAgo)
        .slice(0, 200);  // Keep max 200 recent entries
}
```

### Solusi 3b: OrderStatusTracker Cleanup

Add method to OrderStatusTracker:
```javascript
/**
 * Clean up old processed/failed transactions (> 30 days old)
 * Call this periodically (e.g., nightly)
 */
static async cleanup() {
    const lockFilePath = 'database/core/order_status_tracker.json';
    let release = null;

    try {
        release = await FileLock.acquire(lockFilePath);
        const data = db.read();
        const thirtyDaysAgo = Date.now() - (30 * 24 * 60 * 60 * 1000);

        // Clean processed
        for (const [refId, entry] of Object.entries(data.processed || {})) {
            if (entry.processed_at && entry.processed_at < thirtyDaysAgo) {
                delete data.processed[refId];
            }
        }

        // Clean failed
        for (const [refId, entry] of Object.entries(data.failed || {})) {
            if (entry.failed_at && entry.failed_at < thirtyDaysAgo) {
                delete data.failed[refId];
            }
        }

        db.write(data);
        console.log('[TRACKER] Cleanup completed');
    } catch (error) {
        console.error('[TRACKER] Cleanup error:', error.message);
    } finally {
        if (release) release();
    }
}
```

Call this in app startup:
```javascript
// In app.js or server startup:
setInterval(async () => {
    const OrderStatusTracker = require('./src/models/OrderStatusTracker');
    await OrderStatusTracker.cleanup();
}, 24 * 60 * 60 * 1000);  // Once per day
```

---

## SOLUSI MASALAH #5 & #6: Atomic Transactions & Better Locking

### Solusi 5a: Atomic Refund Operation

Create a new TransactionManager for multi-file operations:

```javascript
// src/models/TransactionManager.js
const FileLock = require('./FileLock');
const Account = require('./Account');
const Order = require('./Order');

class TransactionManager {
    /**
     * Atomic refund operation:
     * 1. Locks BOTH orders.json and accounts.json
     * 2. Moves order to history (atomic)
     * 3. Refunds diamonds to all accounts (atomic)
     * 4. Commits all changes or rolls back entirely
     */
    static async atomicRefund(orderId) {
        const order = Order.getActive().find(o => o.id === orderId);
        if (!order) throw new Error('Order not found');

        // Lock both files together
        const orderRelease = await FileLock.acquire('database/core/orders.json');
        const accountRelease = await FileLock.acquire('database/core/accounts.json');
        let txid = null;

        try {
            // Step 1: Move order to history
            txid = TransactionLogger.log('ATOMIC_REFUND_START', {orderId}, 'PENDING');
            
            const movedOrder = await Order.moveActiveToHistory(orderId, 'CANCELLED');
            if (!movedOrder) throw new Error('Failed to move order to history');

            // Step 2: Refund diamonds
            if (movedOrder.type !== 'DIGI') {
                const breakdown = movedOrder.deduction_breakdown || {};
                const allAccounts = Account.getAll();

                for (const [nick, amount] of Object.entries(breakdown)) {
                    const idx = Account.findIndexByNick(nick);
                    if (idx !== -1) {
                        allAccounts[idx].diamond += amount;
                    }
                }

                const success = await Account.saveAll(allAccounts);
                if (!success) throw new Error('Failed to save refunded accounts');
            }

            // Step 3: Commit transaction
            TransactionLogger.commit(txid);
            console.log('[TRANSACTION] ✓ Atomic refund completed for order', orderId);
            return movedOrder;

        } catch (error) {
            if (txid) TransactionLogger.rollback(txid);
            console.error('[TRANSACTION] ❌ Atomic refund failed:', error.message);
            throw error;
        } finally {
            // Release locks in reverse order
            if (accountRelease) accountRelease();
            if (orderRelease) orderRelease();
        }
    }
}

module.exports = TransactionManager;
```

**Use in OrderController:**
```javascript
static async cancel(req, res) {
    try {
        const { id } = req.body;
        const TransactionManager = require('../models/TransactionManager');
        
        const order = await TransactionManager.atomicRefund(id);
        Log.add('ORDER_CANCELLED', `Order ${id} dibatalkan dan refunded`);
        
        res.redirect('/orders');
    } catch (error) {
        console.error('[CANCEL ERROR]', error.message);
        await Log.add('ORDER_CANCEL_ERROR', error.message);
        res.status(500).send('Gagal membatalkan order: ' + error.message);
    }
}
```

---

## SOLUSI MASALAH #7: Data Validation

### Solusi 7a: Input Validators

Create new file: `src/utils/validators.js`

```javascript
class Validators {
    /**
     * Validate order ID: must be unique, non-empty
     */
    static validateOrderId(orderId) {
        if (!orderId || typeof orderId !== 'string') {
            throw new Error('Order ID must be non-empty string');
        }
        
        const Order = require('../models/Order');
        const allOrders = [...Order.getActive(), ...Order.getHistory()];
        
        if (allOrders.find(o => o.id === orderId)) {
            throw new Error(`Order ID ${orderId} already exists`);
        }
        
        return true;
    }

    /**
     * Validate amount: must be positive, reasonable
     */
    static validateAmount(amount, fieldName = 'amount') {
        const num = parseInt(amount);
        if (isNaN(num) || num <= 0) {
            throw new Error(`${fieldName} must be positive`);
        }
        if (num > 1000000) {  // Max 1 million
            throw new Error(`${fieldName} is unrealistically high`);
        }
        return num;
    }

    /**
     * Validate account exists and has sufficient balance
     */
    static validateAccountBalance(nick, requiredAmount) {
        const Account = require('../models/Account');
        const { data, index } = Account.findByNick(nick);
        
        if (!data) {
            throw new Error(`Account ${nick} not found`);
        }
        
        if (data.diamond < requiredAmount) {
            throw new Error(`Account ${nick} has insufficient balance: ${data.diamond} < ${requiredAmount}`);
        }
        
        return data;
    }

    /**
     * Validate setting updates
     */
    static validateSettingUpdate(key, value) {
        const settingSchema = {
            price_targets: v => typeof v === 'object' && v.WDP_TR && v.WDP_BR,
            receipt_template_a_id: v => typeof v === 'string',
            receipt_template_a_en: v => typeof v === 'string',
            logGroupId: v => typeof v === 'string'
        };

        const validator = settingSchema[key];
        if (!validator) return true;  // Unknown setting, allow
        
        if (!validator(value)) {
            throw new Error(`Invalid value for setting ${key}`);
        }
        
        return true;
    }
}

module.exports = Validators;
```

### Solusi 7b: Update OrderController with validation

```javascript
static async process(req, res) {
    try {
        const Validators = require('../../utils/validators');
        const { orderId, item, targetId, targetZone, targetNick, buyer, qty, nominal, akunAdmin } = req.body;

        // Validate inputs
        Validators.validateOrderId(orderId);         // Check uniqueness
        const amount = Validators.validateAmount(nominal, 'nominal') 
        Validators.validateAmount(qty, 'qty');
        
        // Validate all deduction accounts have sufficient balance
        const all = Account.getAll();
        const akunList = (akunAdmin || '').split(',').map(s => s.trim()).filter(Boolean);
        const matched = akunList.map(n => Account.findByNick(n).data).filter(Boolean);
        
        if (matched.length === 0) {
            return res.status(400).send(`Akun gudang "${akunAdmin}" tidak ditemukan`);
        }

        // Validate deduction won't make balance negative
        const deductionBreakdown = constants.helpers.createDeductionBreakdown(nominal, matched);
        for (const [nick, deductAmount] of Object.entries(deductionBreakdown)) {
            Validators.validateAccountBalance(nick, deductAmount);
        }

        // Now safe to proceed
        Object.entries(deductionBreakdown).forEach(([nick, amount]) => {
            const idx = Account.findIndexByNick(nick);
            if (idx !== -1) {
                all[idx].diamond -= amount;
            }
        });

        await Account.saveAll(all);
        
        const newOrder = {...};
        await Order.addActive(newOrder);
        await Log.add('NEW_ORDER', ...);

        res.redirect('/cashier');

    } catch (error) {
        console.error('[PROCESS ERROR]', error.message);
        await Log.add('ORDER_PROCESS_ERROR', error.message);
        res.status(400).render('error', {
            title: 'Gagal Membuat Order',
            message: error.message
        });
    }
}
```

---

## IMPLEMENTATION CHECKLIST

### Priority: CRITICAL (Fix Today)
- [ ] Add `async` to OrderController.process()
- [ ] Add `await` to Account.saveAll() call (Line 143)
- [ ] Add `async` to OrderController.cancel()
- [ ] Add `await` to Order.moveActiveToHistory() call (Line 367)
- [ ] Add `await` to Account.saveAll() call (Line 367)
- [ ] Add `async` to DashboardController.saveAccount()
- [ ] Add `await` to Account.saveAll() calls (Lines 105, 127)
- [ ] Add try/catch error handling where needed

### Priority: HIGH (This Week)
- [ ] Make Log.add() async with FileLock
- [ ] Make Setting.update() async with FileLock
- [ ] Make Setting.updateBatch()
- [ ] Update DashboardController.saveReceiptTemplate() for batch updates
- [ ] Make Order.markAsNotified() async
- [ ] Make Order.updateActive() async
- [ ] Make all OrderStatusTracker methods async
- [ ] Update all callers to await these methods

### Priority: MEDIUM (Next Week)
- [ ] Create TransactionManager for atomic operations
- [ ] Create Validators utilities
- [ ] Update OrderController with validations
- [ ] Add cleanup methods to Log and OrderStatusTracker
- [ ] Setup automatic cleanup schedule

---

## ESTIMATED EFFORT

| Category | Files | Changes | Time |
|----------|-------|---------|------|
| Add async/await | 3 | 10-15 | 30 min |
| Protect writes | 8+ | 50-60 | 2 hours |
| Create new utils | 2 | 150+ | 1.5 hours |
| Error handling | Multiple | 30+ | 45 min |
| Testing | All | - | 1 hour |
| **TOTAL** | | **280+ lines** | **5.5 hours** |

---

## TESTING STRATEGY

1. **Unit Tests:** Each async function with Promise.resolve/reject
2. **Integration Tests:** Multi-file operations
3. **Stress Tests:** Concurrent requests to same files
4. **Crash Simulation:** Kill process during writes, verify recovery

---

Next: See IMPLEMENTATION_CHECKLIST.md for detailed step-by-step fixes
