# 🔍 DETAILED ROOT CAUSE ANALYSIS - 6 CRITICAL ISSUES
# Cashier & Orders Module - Before Fixing

**Purpose**: Jelaskan mendetail setiap issue SEBELUM kita perbaiki  
**Format**: Root Cause → Current Flow → Problem Flow → Proposed Solution  
**Last Updated**: 5 Februari 2026

---

# ISSUE #1: PREMATURE STOCK DEDUCTION

## 🎯 The Problem in One Sentence
Stock diambil saat order DIBUAT (PENDING), tapi seharusnya saat order SELESAI (FINISHED). Jika user cancel atau close browser: Stock hilang.

---

## 📍 ROOT CAUSE ANALYSIS

### Where Is The Problem?
**File**: `src/controllers/OrderController.js`  
**Function**: `process()` (Line 65-70)  
**Current Code**:
```javascript
// Line 65-70 di process():
const firstIndex = all.findIndex(a => a.nick === matched[0].nick);
if (firstIndex !== -1) {
    all[firstIndex].diamond -= nominal;  // ← STOCK DEDUCTED HERE
    Account.saveAll(all);                 // ← SAVED TO DATABASE
}
Order.addActive(newOrder);  // ← Order created AFTER stock gone
```

### Why Is This Wrong?

```
CURRENT FLOW (BROKEN):
┌────────────────────────────────────────────────────┐
│  1. User fills form & submits                       │
│     └─ orderId: OD123                               │
│     └─ qty: 1 (need 1 DM)                           │
│     └─ warehouse: arda21                            │
└────────────────────────────────────────────────────┘
                    ↓
┌────────────────────────────────────────────────────┐
│  2. Backend receives /process-order POST            │
│     └─ Validates form                               │
│     └─ Finds account: arda21                        │
└────────────────────────────────────────────────────┘
                    ↓
┌────────────────────────────────────────────────────┐
│  3. DEDUCT STOCK IMMEDIATELY ❌                     │
│     └─ Before: arda21.diamond = 100                │
│     └─ After:  arda21.diamond = 99                 │
│     └─ ✓ Saved to database                          │
│                                                      │
│  ⚠️ ORDER NOT YET CREATED!                          │
│  ⚠️ NO CONFIRMATION FROM USER!                      │
└────────────────────────────────────────────────────┘
                    ↓
┌────────────────────────────────────────────────────┐
│  4. Create order in active list                     │
│     └─ Order: {                                     │
│        id: OD123,                                   │
│        status: 'PENDING',  ← Still being prepared!  │
│        executor: arda21,                            │
│        nominal: 1                                   │
│     }                                               │
│     └─ ✓ Added to database                          │
└────────────────────────────────────────────────────┘
                    ↓
┌────────────────────────────────────────────────────┐
│  5. Redirect to home                                │
│     └─ Order now visible in /orders                │
│     └─ Status: PENDING                              │
│     └─ Stock: ALREADY DEDUCTED ✗                    │
└────────────────────────────────────────────────────┘
```

### What Happens Next?

**Scenario A: User Finishes Order** ✓ OK
```
User goes to /orders
├─ Sees order OD123
├─ Clicks "Selesaikan Pesanan"
├─ Submits to /finish-order
├─ Order moved to history
├─ Status: DONE
└─ Stock: ALREADY deducted (in step 3)
   ✓ Everything OK, but deduction happened too early
```

**Scenario B: User Cancels Order** ✗ PROBLEM
```
User goes to /orders
├─ Sees order OD123 (PENDING)
├─ Clicks "Batal" (Cancel)
├─ Submits to /cancel-order
├─ Check: order.type !== 'DIGI'? YES
├─ Find account by nick: arda21 ✓ Found
├─ Refund: arda21.diamond += 1  (99 → 100)
├─ Order moved to history
└─ Status: CANCELLED
   ✓ Stock refunded (system recovers)
```

**Scenario C: User Closes Browser** ✗ STOCK LOST
```
User creates order OD123
├─ Stock deducted: arda21 = 99 ✓
├─ Order created: OD123 (PENDING) ✓
├─ Browser still at /cashier
├─ User closes browser WITHOUT clicking finish
│
Order stuck in /orders as PENDING
├─ Only 2 ways to close it:
│  a) Click "Selesaikan" → moves to DONE
│  b) Click "Batal" → refunds stock
├─ If user just ignores it?
│  └─ Order hangs in PENDING
│  └─ Stock NEVER refunded
│  └─ STOCK LOST FOREVER ✗
│
Manual fix needed:
├─ Admin goes to orders
├─ Finds hanging OD123
├─ Manually clicks "Batal"
└─ Only then stock recovered
```

**Scenario D: Account Deleted Before Cancel** ✗ STOCK LOST
```
Order created: OD123 (PENDING)
├─ Stock deducted from arda21 ✓
│
User (or admin) deletes arda21 account
│
User tries to cancel order OD123
├─ Calls cancel() function
├─ Finds order ✓
├─ Gets order.executor = "arda21"
├─ Tries: Account.findByNick("arda21")
├─ Result: index = -1 (account not found)
├─ Check: if (index !== -1) → FALSE
├─ Block: Stock NOT refunded ✗
├─ Order moved to CANCELLED anyway
│
Stock permanently lost:
├─ Account deleted: No way to add back
├─ Order cancelled: No refund happened
├─ Stock: 1 DM vanished
└─ No audit trail showing failure
```

---

## 💡 ROOT CAUSE SUMMARY

### Why Deduction Happens Too Early?

**Reason 1: No Two-Step Verification**
- Order creation = 1 action
- Should be: Create → Wait for confirmation → Deduct
- Currently: Deduct → Create (in one action)

**Reason 2: No Rollback Logic**
- If step 4 (Order creation) fails: Stock not rolled back
- No transaction wrapper

**Reason 3: No Hanging Order Cleanup**
- If user closes browser: Order stays PENDING forever
- No auto-refund mechanism
- No timeout to release stock

**Reason 4: No Hold/Reserve System**
- Stock immediately gone from available pool
- Should be: Mark as "reserved/held" first
- Release only when confirmed

---

## 🔧 PROPOSED SOLUTION

### Approach 1: Two-Stage Deduction (RECOMMENDED)

```
CREATE PHASE (What We'll Do):
┌────────────────────────────────────────────┐
│  1. User submits form /process-order       │
│     └─ orderData validated                 │
│                                            │
│  2. Create Order (NO STOCK CHANGE)         │
│     └─ Order.addActive({                   │
│        id: OD123,                          │
│        status: 'PENDING',  ← Waiting       │
│        ...                                 │
│     })                                     │
│     └─ Stock: UNCHANGED ✓                  │
│                                            │
│  3. Redirect to /orders                    │
└────────────────────────────────────────────┘
              ↓
CONFIRMATION PHASE (When Operator Confirms):
┌────────────────────────────────────────────┐
│  4. User sees order in /orders              │
│     └─ Status: PENDING (awaiting delivery) │
│     └─ Stock still in warehouse            │
│                                            │
│  5. User clicks "Selesaikan Pesanan"       │
│     └─ Confirms item sent to buyer         │
│                                            │
│  6. Backend /finish-order:                 │
│     a) Find order in active                │
│     b) NOW DEDUCT STOCK:                   │
│        └─ account.diamond -= nominal       │
│        └─ Account.saveAll(all)             │
│     c) Move order to history               │
│     d) Status: DONE                        │
│     └─ Stock: DEDUCTED ✓ (at confirmation)│
│                                            │
│  7. Redirect back to /orders               │
└────────────────────────────────────────────┘

CANCELLATION PHASE (If Operator Cancels):
┌────────────────────────────────────────────┐
│  8. User clicks "Batal" on PENDING order   │
│                                            │
│  9. Backend /cancel-order:                 │
│     a) Find order in active                │
│     b) Move to history (status: CANCELLED) │
│     c) NO refund needed (never deducted!)  │
│     d) Stock: UNCHANGED ✓                  │
│                                            │
│  10. Order closed, stock untouched         │
└────────────────────────────────────────────┘
```

### Key Changes in Two-Stage

| Phase | Current | Proposed | Benefit |
|-------|---------|----------|---------|
| Create | Stock deducted | Stock unchanged | Reversible |
| Pending | Can cancel & refund | Can cancel (no refund needed) | Simpler |
| Finish | Stock already gone | Stock deducted NOW | Accurate timing |
| Delete Account | Refund might fail | Never matters (stock not taken) | Safer |

### Implementation Approach

**Files to Modify**:
1. `src/controllers/OrderController.js`
   - `process()`: Remove stock deduction
   - `finish()`: Add stock deduction here
   - `cancel()`: Simplify (no refund logic needed)

2. `views/cashier.ejs`
   - No changes to UI (same flow from user perspective)

3. `views/orders.ejs`
   - No changes needed (same UI)

**Code Changes Overview**:

```javascript
// BEFORE: process()
static process(req, res) {
    // ... validation ...
    
    // ❌ THIS GOES AWAY:
    all[firstIndex].diamond -= nominal;
    Account.saveAll(all);
    
    Order.addActive(newOrder);
    res.redirect('/');
}

// AFTER: process()
static process(req, res) {
    // ... validation ...
    
    // ✓ NO stock deduction here
    Order.addActive(newOrder);  // Stock still intact
    
    Log.add('ORDER_CREATED', `Order ${orderId} created`);
    res.redirect('/');
}

// BEFORE: finish()
static finish(req, res) {
    const order = Order.getActive().find(o => o.id === id);
    // ... receipt generation ...
    Order.moveActiveToHistory(id, 'DONE', extraFields);
}

// AFTER: finish()
static finish(req, res) {
    const order = Order.getActive().find(o => o.id === id);
    
    // ✓ NEW: Deduct stock when confirmed
    const { index, all } = Account.findByNick(order.executor);
    if (index !== -1) {
        all[index].diamond -= order.nominal;
        Account.saveAll(all);
        Log.add('ORDER_STOCK_DEDUCTED', `Order ${id}: Deducted ${order.nominal} from ${order.executor}`);
    } else {
        Log.add('ORDER_FINISH_ERROR', `Order ${id}: Warehouse account not found`);
        // Handle error...
    }
    
    // ... receipt generation ...
    Order.moveActiveToHistory(id, 'DONE', extraFields);
}

// BEFORE: cancel()
static cancel(req, res) {
    const order = Order.moveActiveToHistory(id, 'CANCELLED');
    
    if (order && order.type !== 'DIGI') {
        const { index, all } = Account.findByNick(order.executor);
        if (index !== -1) {
            all[index].diamond += order.nominal;  // Refund
            Account.saveAll(all);
        }
    }
    res.redirect('/orders');
}

// AFTER: cancel()
static cancel(req, res) {
    const order = Order.moveActiveToHistory(id, 'CANCELLED');
    
    if (order) {
        Log.add('ORDER_CANCELLED', `Order ${id} cancelled. No refund (stock never deducted)`);
    }
    res.redirect('/orders');
}
```

---

# ISSUE #2: MULTIPLE ACCOUNTS BROKEN (COMBO ORDERS)

## 🎯 The Problem in One Sentence
Support untuk multiple accounts (comma-separated: "arda21,arda24") tetapi hanya deduct dari akun pertama. COMBO orders jadi inconsistent.

---

## 📍 ROOT CAUSE ANALYSIS

### Where Is The Problem?
**File**: `src/controllers/OrderController.js`  
**Function**: `process()` (Line 61-84)  

### Current Code That's Broken

```javascript
// Line 61-66: Parse multiple accounts
const akunList = (akunAdmin || '').split(',').map(s => s.trim()).filter(Boolean);
const matched = akunList.map(n => all.find(a => a.nick === n)).filter(Boolean);

// Line 65-70: ONLY deduct from first account
const firstIndex = all.findIndex(a => a.nick === matched[0].nick);
if (firstIndex !== -1) {
    all[firstIndex].diamond -= nominal;  // ← ONLY first account!
    Account.saveAll(all);
}

// Line 73-74: But order shows ALL accounts as senders
const sender_nick = matched.map(a => a.nick || '-').join(',');
const sender_id = matched.map(a => a.id || a.game_id || '-').join(',');
```

### Why Is This Wrong?

**Example Scenario: COMBO Order**
```
Form Input:
├─ akunAdmin (dropdown): "arda21,arda24"
├─ qty: 2 (need 2 DM total)
├─ orderId: OD999

Backend Logic (CURRENT):
├─ Step 1: Split accounts
│  └─ akunList = ["arda21", "arda24"]
│  └─ matched = [Account(arda21), Account(arda24)]
│
├─ Step 2: Find first account
│  └─ firstIndex = findIndex(arda21)
│  └─ Result: index = 5 (somewhere in array)
│
├─ Step 3: Deduct from ONLY first
│  └─ all[5].diamond -= 2  ✗ WRONG
│     Before: arda21.diamond = 150 DM
│     After:  arda21.diamond = 148 DM
│  └─ arda24.diamond = 100 DM (UNCHANGED!)  ✗ PROBLEM
│
├─ Step 4: Create order
│  └─ sender_nick = "arda21,arda24"
│  └─ sender_id = "1621356508(4461),1621356509(4462)"
│  └─ nominal = 2
│
└─ Result:
   Order shows: COMBO from 2 accounts
   But stock: Only 1 account paid!
   
   ACCOUNTING BROKEN:
   ├─ Total needed: 2 DM
   ├─ Took from arda21: 2 DM ✓
   ├─ Took from arda24: 0 DM ✗
   ├─ Who actually paid? ambiguous
   └─ Financial discrepancy created
```

### Understanding the Issue

```
WHAT SHOULD HAPPEN (COMBO Order):
┌──────────────────────────────────┐
│ qty = 2, accounts = [arda21, arda24]
│
│ Option A: 1 DM each
│ ├─ arda21: 150 → 149 (pay 1)
│ └─ arda24: 100 → 99  (pay 1)
│
│ Option B: All from first (current broken way)
│ ├─ arda21: 150 → 148 (pay 2)
│ └─ arda24: 100 → 100 (pay 0)  ✗ WEIRD
│
│ Option C: Split by available balance
│ ├─ arda21 has 150: take needed amount
│ └─ arda24 has 100: take remaining
│
│ Current Code Does: Option B ✗
│ Should Do: Option A (fairest) or C (practical)
└──────────────────────────────────┘
```

### Why Frontend Allows COMBO?

**Frontend Logic** (cashier.ejs):
```javascript
// Line 186-202: renderAccountList()

if (qty > 1) {
    // If qty is more than 1, create COMBO option
    const capable = accountsData.filter(acc => {
        const pot = Math.min((acc.wdp_days || 0) * 20, 140);
        return (acc.diamond || 0) + pot >= unitPrice;  // Can afford 1 unit
    }).sort((a, b) => (b.diamond || 0) - (a.diamond || 0));
    
    if (capable.length >= qty) {
        // If we have enough accounts: create COMBO
        const squad = capable.slice(0, qty);
        comboOption = {
            val: squad.map(a => a.nick).join(','),  // ← "arda21,arda24"
            label: 'COMBO: ...'
        };
    }
}
```

**So Frontend Says**: "Hey, we have 2 accounts, each can handle 1 unit, COMBO available!"

**But Backend Does**: "Hmm, I'll just take 2 from the first one. Easy."

---

## 💡 ROOT CAUSE SUMMARY

### Why COMBO Support Incomplete?

**Reason 1: Incomplete Implementation**
- Frontend supports COMBO: Can send "arda21,arda24"
- Backend accepts COMBO: Splits by comma
- But deduction logic: Only handles first account
- Halfway implemented feature

**Reason 2: Ambiguous Requirements**
- What does "qty=2, accounts=2" mean?
- 1 DM each? 2 DM first then rest? Proportional?
- Code doesn't specify, so defaults to "all from first"

**Reason 3: No Validation**
- Backend doesn't validate: "Can each account afford their share?"
- Backend doesn't check: "Is qty divisible by matched.length?"
- Just blindly deducts from first

**Reason 4: No Audit Trail**
- Order shows both accounts
- But stock only from one
- No field tracking "who paid how much"
- Impossible to audit later

---

## 🔧 PROPOSED SOLUTION

### Approach: Distribute Deduction Across Matched Accounts

```
FLOW FOR COMBO ORDERS:

Input: qty=2, akunAdmin="arda21,arda24"

┌─────────────────────────────────────────┐
│  Step 1: Validate Distribution           │
│                                          │
│  qty = 2                                │
│  matched = [arda21, arda24]             │
│  matched.length = 2                     │
│                                          │
│  Strategy:                               │
│  ├─ If qty == matched.length:           │
│  │  └─ Each account pays 1              │
│  ├─ Else if qty < matched.length:       │
│  │  └─ First qty accounts pay 1 each    │
│  ├─ Else (qty > matched.length):        │
│  │  └─ Error: "Not enough accounts"     │
│     (OR distribute unevenly)             │
└─────────────────────────────────────────┘
                  ↓
┌─────────────────────────────────────────┐
│  Step 2: Deduct from Each Matched        │
│                                          │
│  For i = 0 to min(qty, matched.length):  │
│  ├─ acc = matched[i]                    │
│  ├─ idx = findIndex(acc.nick)           │
│  ├─ all[idx].diamond -= 1               │
│  │                                      │
│  Example:                                │
│  ├─ i=0: arda21.diamond = 150 → 149    │
│  └─ i=1: arda24.diamond = 100 → 99     │
│                                          │
│  Result: Deducted 2 total (1 each) ✓    │
└─────────────────────────────────────────┘
                  ↓
┌─────────────────────────────────────────┐
│  Step 3: Store Deduction Info in Order  │
│                                          │
│  order = {                               │
│     id: OD999,                           │
│     executor: "arda21,arda24",           │
│     executor_id: "...,..."               │
│     nominal: 2,                          │
│     deduction_breakdown: {  ← NEW        │
│         "arda21": 1,                     │
│         "arda24": 1                      │
│     },                                   │
│  }                                       │
│                                          │
│  Purpose: Audit trail for refunds       │
└─────────────────────────────────────────┘
                  ↓
┌─────────────────────────────────────────┐
│  Step 4: Finish Order                    │
│                                          │
│  When /finish-order called:             │
│  ├─ For each entry in deduction_breakdown:
│  │  ├─ Find account                      │
│  │  ├─ account.diamond -= amount        │
│  │  └─ Save                              │
│  │                                       │
│  └─ Move to history                     │
└─────────────────────────────────────────┘
                  ↓
┌─────────────────────────────────────────┐
│  Step 5: Cancel Order (if needed)        │
│                                          │
│  When /cancel-order called:             │
│  ├─ If order.type !== 'DIGI':           │
│  │  ├─ For each in deduction_breakdown: │
│  │  │  ├─ Refund proportionally        │
│  │  │  ├─ arda21 += 1                  │
│  │  │  └─ arda24 += 1                  │
│  │  └─ All refunded fairly ✓           │
│  │                                       │
│  └─ Move to history (CANCELLED)         │
└─────────────────────────────────────────┘
```

### Code Pseudocode (Not Real Code)

```javascript
// In process():
function distributeDeduction(qty, matched) {
    const breakdown = {};  // Track who pays what
    
    // Validate qty against matched.length
    if (qty > matched.length) {
        throw new Error(`qty (${qty}) exceeds accounts (${matched.length})`);
    }
    
    // Distribute: 1 per account up to qty
    for (let i = 0; i < qty && i < matched.length; i++) {
        breakdown[matched[i].nick] = 1;
    }
    
    return breakdown;
}

// During process():
const breakdown = distributeDeduction(nominal, matched);
newOrder.deduction_breakdown = breakdown;

// Store in database what each account pays
```

---

# ISSUE #3: NO ERROR RESPONSE (Silent Fail)

## 🎯 The Problem in One Sentence
Jika warehouse account tidak ketemu: Order creation silently fails, user tidak tahu.

---

## 📍 ROOT CAUSE ANALYSIS

### Where Is The Problem?
**File**: `src/controllers/OrderController.js`  
**Function**: `process()` (Line 60-99)

### Current Code

```javascript
static process(req, res) {
    const { orderId, item, targetId, targetZone, targetNick, buyer, qty, akunAdmin, ... } = req.body;
    
    // Line 62-63: Parse and match accounts
    const akunList = (akunAdmin || '').split(',').map(s => s.trim()).filter(Boolean);
    const matched = akunList.map(n => all.find(a => a.nick === n)).filter(Boolean);

    // Line 65-99: BIG IF BLOCK
    if (matched.length > 0) {
        // Process order, deduct stock, etc.
        // ... lots of code ...
        Order.addActive(newOrder);
    }
    
    // ← NO ELSE CLAUSE!
    // ← ALWAYS redirect regardless!
    res.redirect('/');  // Line 99 (or wherever)
}
```

### What Happens When Account Not Found?

**User Scenario**:
```
User goes to /cashier
├─ Fills form:
│  ├─ Product: "1x Starlight Card"
│  ├─ Qty: 1
│  ├─ Warehouse: "typo_arda21"  ← Typo in account name
│  ├─ Target: "123456789 (4461) PlayerName"
│  └─ Buyer: "John"
│
├─ Clicks "Proses Order"
│  └─ Form submits to /process-order
│
Backend Logic:
├─ Parse akunAdmin = "typo_arda21"
├─ Try to find: all.find(a => a.nick === "typo_arda21")
├─ Result: undefined (not found)
├─ matched = [undefined].filter(Boolean)
├─ matched = [] (empty array!)
│
│ ⚠️ PROBLEM: matched.length = 0
│ └─ Check: if (matched.length > 0) → FALSE
│ └─ Block: Entire order processing SKIPPED
│
├─ Code falls through to res.redirect('/')
├─ User redirected back to home page
│
└─ USER SEES:
   └─ Redirected back to home
   └─ NO error message
   └─ NO success message
   └─ CONFUSED: "Did it work? Did it fail?"
   └─ Checks /orders → Order NOT there
   └─ "What happened???"
```

### The Information Loss

```
CURRENT FLOW:
┌─────────────────────────┐
│  User fills form        │
│  akunAdmin = "typo"     │
└────────────┬────────────┘
             │
             ▼
┌─────────────────────────┐
│  POST /process-order    │
└────────────┬────────────┘
             │
             ▼
┌─────────────────────────┐
│  Find account: fail     │
│  matched = []           │
│  matched.length = 0     │
│  if block: SKIP         │
└────────────┬────────────┘
             │
             ▼
┌─────────────────────────┐
│  res.redirect('/')      │
│  ← No error info!       │
│  ← No success info!     │
│  ← SILENT!              │
└────────────┬────────────┘
             │
             ▼
┌─────────────────────────┐
│  User at home page      │
│  Confused               │
│  Order created? No      │
│  Stock deducted? No     │
│  Problem here? Maybe?   │
└─────────────────────────┘
```

---

## 💡 ROOT CAUSE SUMMARY

### Why No Error Response?

**Reason 1: Missing Validation**
- No check if `matched.length === 0`
- No explicit error handling

**Reason 2: Fallback to Redirect**
- If block not entered: Code just falls through
- Default behavior: redirect('/')
- No error context passed

**Reason 3: Silent Failure Pattern**
- User has no feedback loop
- Browser shows no error
- Server logs nothing visible to user
- Operator has to guess

---

## 🔧 PROPOSED SOLUTION

### Add Explicit Error Handling

```
IMPROVED FLOW:

┌─────────────────────────┐
│  User fills form        │
│  akunAdmin = "typo"     │
└────────────┬────────────┘
             │
             ▼
┌─────────────────────────┐
│  POST /process-order    │
└────────────┬────────────┘
             │
             ▼
┌─────────────────────────────────────────┐
│  Parse and match accounts               │
│  matched = all.find(...)                │
│                                         │
│  ✓ NEW: Explicit validation             │
│  if (matched.length === 0) {            │
│    ├─ Log error                         │
│    ├─ Render error page:                │
│    │  "Akun gudang 'typo' tidak ada"   │
│    ├─ Suggest: "Cek ejaan nama akun"   │
│    └─ Return (don't redirect)           │
│  }                                      │
└────────────┬────────────────────────────┘
             │
             ▼
┌─────────────────────────┐
│  Process order (if OK)  │
│  Or show error (if fail)│
└────────────┬────────────┘
             │
             ├──────────────────────┐
             │                      │
          SUCCESS                ERROR
             │                      │
             ▼                      ▼
        ┌─────────────┐      ┌──────────────┐
        │ Redirect    │      │ Show error   │
        │ to /        │      │ message      │
        │ (Success!)  │      │ (Failed!)    │
        └─────────────┘      └──────────────┘
```

### Code Approach

```javascript
// Add after line 63:
if (matched.length === 0) {
    return res.status(400).render('error', {
        message: `Akun gudang "${akunAdmin}" tidak ditemukan dalam sistem. 
                  Pilihan yang tersedia: ${
                    accounts.map(a => a.nick).join(', ')
                  }`,
        suggestion: 'Periksa ejaan nama akun dan coba lagi.',
        backUrl: '/cashier'
    });
}

// Then continue with normal processing
// if (matched.length > 0) { ... }
```

---

# ISSUE #4: ACCOUNT DELETION BREAKS REFUND

## 🎯 The Problem in One Sentence
Jika warehouse account dihapus sebelum order dicancel: Stock tidak bisa direfund, hilang selamanya.

---

## 📍 ROOT CAUSE ANALYSIS

### Where Is The Problem?
**File**: `src/controllers/OrderController.js`  
**Function**: `cancel()` (Line 190-199)

### Current Code

```javascript
static cancel(req, res) {
    const { id } = req.body;
    const order = Order.moveActiveToHistory(id, 'CANCELLED');
    
    if (order) {
        // Line 194-199: Try to refund if MANUAL type
        if (order.type !== 'DIGI') {
            const { index, all } = Account.findByNick(order.executor);
            if (index !== -1) {  // ← Only refunds if account found
                all[index].diamond += order.nominal;
                Account.saveAll(all);
            }
            // ← But NO ELSE clause!
            // ← If account deleted: refund silently fails
        }
    }
    res.redirect('/orders');  // Always redirect
}
```

### Disaster Scenario

```
Timeline:

T=0: User creates order OD100
├─ executor: arda21
├─ nominal: 50 DM
├─ Stock deducted: arda21.diamond = 100 → 50 ✓

T=1: Order in /orders (status: PENDING)
├─ visible to operator
└─ can be cancelled later

T=2: Admin cleans up, deletes arda21 account
├─ Reason: Old account, no longer used
├─ Account deleted from database
├─ ALL stock in that account: LOST

T=3: Operator notices stuck order OD100
├─ Sees: "Pending" status
├─ Decides: "Cancel this order"
├─ Clicks: "Batal" button

T=4: Backend /cancel-order executes
├─ order.executor = "arda21"
├─ Calls: Account.findByNick("arda21")
├─ Result: { data: undefined, index: -1, all: [...] }
│
│ ⚠️ index = -1 (account not found)
│
├─ Check: if (index !== -1) → FALSE
├─ Block: Refund code skipped
├─ all[index].diamond += 50 ← NEVER EXECUTES
├─ Account.saveAll(all) ← NEVER EXECUTES
│
├─ Order moved to history anyway
├─ Status: CANCELLED (but no refund)
│
└─ res.redirect('/orders')

T=5: Result
├─ Order: CANCELLED ✓
├─ Stock refunded: NO ✗
├─ Stock lost: 50 DM ✗
├─ Audit trail: No error logged
├─ Operator: Thinks refund happened
└─ Financial discrepancy: 50 DM unaccounted
```

---

## 💡 ROOT CAUSE SUMMARY

### Why Refund Fails on Account Deletion?

**Reason 1: Dependent Lookup**
- Refund requires finding account by nick
- If account deleted: Lookup returns null
- No alternative way to return stock

**Reason 2: No Error Path**
- `if (index !== -1)` only handles success
- No `else` clause for failure
- Failure is silent

**Reason 3: No Audit Trail**
- Refund failure not logged
- Operator doesn't know
- Stock loss untracked

**Reason 4: Inconsistent State**
- Order marked CANCELLED ✓
- Stock not returned ✗
- System in impossible state

---

## 🔧 PROPOSED SOLUTION

### Approach: Add Error Handling & Audit Trail

```
IMPROVED FLOW:

When /cancel-order called:

┌────────────────────────────────────────┐
│  1. Find order in active               │
│     └─ order = getActive().find(...)   │
└────────────┬───────────────────────────┘
             │
             ▼
┌────────────────────────────────────────┐
│  2. Is type MANUAL (not DIGI)?          │
│     └─ if (order.type !== 'DIGI')      │
└────────────┬───────────────────────────┘
             │
             ▼
┌────────────────────────────────────────┐
│  3. Try to find warehouse account      │
│     executor = order.executor          │
│     { index, all } = findByNick(...)   │
└────────────┬───────────────────────────┘
             │
             ▼
      ┌──────┴──────┐
      │             │
   FOUND         NOT FOUND
      │             │
      ▼             ▼
┌──────────┐   ┌─────────────────┐
│ Refund ✓ │   │ ERROR HANDLING! │
│          │   │                 │
│ diamond  │   │ - Log error     │
│ += amt   │   │ - Show message  │
│ Save     │   │ - Suggest fix   │
└────┬─────┘   └────┬────────────┘
     │              │
     └──────┬───────┘
            │
            ▼
    ┌────────────────┐
    │ Move to history│
    │ Status: CANCEL │
    └────────┬───────┘
             │
             ▼
    ┌────────────────┐
    │ Redirect/OK    │
    └────────────────┘
```

### Code Approach

```javascript
static cancel(req, res) {
    const { id } = req.body;
    const order = Order.moveActiveToHistory(id, 'CANCELLED');
    
    if (order && order.type !== 'DIGI') {
        const { index, all } = Account.findByNick(order.executor);
        
        if (index !== -1) {
            // ✓ Account found: Refund
            all[index].diamond += order.nominal;
            Account.saveAll(all);
            Log.add('ORDER_REFUND_SUCCESS', `Order ${id}: Refunded ${order.nominal} to ${order.executor}`);
        } else {
            // ✗ NEW: Account not found: Error path
            Log.add('ORDER_REFUND_FAILED', {
                orderId: id,
                executor: order.executor,
                amount: order.nominal,
                reason: 'Warehouse account not found (possibly deleted)',
                timestamp: new Date().toISOString()
            });
            
            // Notify user/admin
            return res.status(500).render('error', {
                title: 'Pembatalan Pesanan - GAGAL REFUND',
                message: `Pesanan ${id} dibatalkan, TAPI refund stok GAGAL!
                         
                         Akun gudang "${order.executor}" sudah dihapus dari sistem.
                         Stok ${order.nominal} DM TIDAK BISA dikembalikan secara otomatis.`,
                action: 'Hubungi admin untuk refund manual',
                details: `
                    Order ID: ${id}
                    Executor: ${order.executor}
                    Amount: ${order.nominal} DM
                    Status: CANCELLED (but NOT refunded)
                `,
                backUrl: '/orders'
            });
        }
    }
    
    res.redirect('/orders');
}
```

---

# ISSUE #5: WDP REWARD HARDCODED

## 🎯 The Problem in One Sentence
Daily WDP reward hardcoded as `20 DM` di frontend, seharusnya read dari `config.game.wdp_daily_reward`.

---

## 📍 ROOT CAUSE ANALYSIS

### Where Is The Problem?
**File**: `views/cashier.ejs`  
**Function**: `renderAccountList()` (Line 172)

### Current Code

```javascript
function renderAccountList(totalCost, unitPrice, qty) {
    // ...
    accountsData.forEach(acc => {
        const potWdp = Math.min((acc.wdp_days || 0) * 20, 140);  // ← HARDCODED 20
        const totalAsset = (acc.diamond || 0) + potWdp;
        // ...
    });
}
```

### What Does This Do?

```
Account yang punya:
├─ diamond: 50 DM
├─ wdp_days: 10

Calculated potential:
├─ potWdp = min(10 * 20, 140)
├─ potWdp = min(200, 140)
├─ potWdp = 140 DM
├─ totalAsset = 50 + 140 = 190 DM

So when recommending accounts:
└─ "Account dapat handle 190 DM worth orders"
```

### Why Is Hardcoded 20 Bad?

```
SCENARIO: Administrator changes WDP daily reward

T=0: Original setting
├─ config.game.wdp_daily_reward = 20 DM/day
├─ Frontend uses: 20 (matches config ✓)
├─ Calculations: Correct

T=1: Admin updates config
├─ New setting: wdp_daily_reward = 25 DM/day
│  (Changed incentive for WDP)
├─ Config file: UPDATED ✓
└─ But frontend: STILL USES 20 ✗

T=2: Operator uses /cashier
├─ Account has: 100 wdp_days
├─ Frontend calculates: 100 * 20 = 2000 → capped 140 DM
├─ But backend THINKS: 100 * 25 = 2500 → capped 140 DM
│  (Capped same, but principle is wrong)
│
│  What if cap is different?
│  ├─ Frontend: potWdp = min(100 * 20, 150)
│  └─ Backend: potWdp = min(100 * 25, 200)
│
├─ MISMATCH! ✗

Result:
├─ Frontend recommends "Account has enough"
├─ Backend thinks "Account has MORE than enough"
├─ OR Frontend thinks "Account has enough" but backend different
└─ Stock recommendations inconsistent
```

---

## 💡 ROOT CAUSE SUMMARY

### Why Hardcoded Instead of Config?

**Reason 1: Laziness**
- Just hardcoded the value
- Works for now
- No reason to look it up

**Reason 2: Architecture Issue**
- Frontend is EJS (server-side template)
- Could pass config as context variable
- But didn't

**Reason 3: No Sync Mechanism**
- Multiple places use same value
- If one changes: Others not updated
- No single source of truth

---

## 🔧 PROPOSED SOLUTION

### Approach: Pass Config to Frontend

```
SOLUTION:

Server-side (Node.js):
├─ Load config
├─ Pass to view: {
│    gameConfig: {
│        wdp_daily_reward: 20
│    }
│  }

EJS Template (Frontend):
├─ Access: <%= gameConfig.wdp_daily_reward %>
└─ Use in JavaScript

Result:
├─ Single source of truth ✓
├─ Changes auto-sync ✓
├─ Calculation always correct ✓
```

### Code Changes Needed

**1. OrderController.cashier() - Pass Config**

```javascript
static cashier(req, res) {
    const accounts = Account.getAll();
    const set = Setting.get();
    const products = Array.isArray(set.products) ? set.products : [];
    // ... sorting logic ...
    
    res.render('cashier', { 
        available, forecast, preorder, 
        accounts, products,
        gameConfig: gameConfig  // ← ADD THIS
    });
}
```

**2. cashier.ejs - Use Config in JavaScript**

```html
<script>
    const accountsData = <%- JSON.stringify(accounts) %>;
    const gameConfig = <%- JSON.stringify(gameConfig) %>;  // ← Add this
    
    function calculateTotal() {
        // ... existing code ...
        renderAccountList(total, window.currentBasePrice || 0, qty);
    }
    
    function renderAccountList(totalCost, unitPrice, qty) {
        const select = document.getElementById('accountSelector');
        select.innerHTML = '<option value="" disabled selected>-- Pilih Akun Gudang --</option>';
        
        let singleCandidates = [];
        accountsData.forEach(acc => {
            // ✓ USE CONFIG INSTEAD OF HARDCODED 20
            const dailyReward = gameConfig.limits?.wdp_daily_reward || 20;
            const potWdp = Math.min((acc.wdp_days || 0) * dailyReward, 140);
            const totalAsset = (acc.diamond || 0) + potWdp;
            
            if (totalAsset >= totalCost) {
                singleCandidates.push({ ... });
            }
        });
        // ... rest of logic ...
    }
</script>
```

---

# ISSUE #6: ACCOUNT SORTING UNUSED

## 🎯 The Problem in One Sentence
Backend sorts accounts ke 3 kategori (available/forecast/preorder) tapi frontend ignore, pakai raw accounts array.

---

## 📍 ROOT CAUSE ANALYSIS

### Where Is The Problem?
**File**: `src/controllers/OrderController.js`  
**Function**: `cashier()` (Line 18-32)

### Current Code

```javascript
static cashier(req, res) {
    const accounts = Account.getAll();
    const set = Setting.get();
    const products = Array.isArray(set.products) ? set.products : [];
    
    // Lines 18-24: SORTING LOGIC
    const available = [], forecast = [], preorder = [];
    const TARGET = gameConfig.limits.target_dm;

    accounts.forEach(acc => {
        const pot = Account.calculatePotential(acc);
        if (pot.real >= TARGET) available.push(acc);
        else if (pot.potential_capped >= TARGET) forecast.push(acc);
        else preorder.push(acc);
    });

    // Lines 26-29: PASS TO VIEW
    res.render('cashier', { 
        available, forecast, preorder,  // ← Sent to frontend
        accounts, products              // ← Also sent raw accounts
    });
}
```

### Frontend Ignores Sorting

```javascript
// cashier.ejs - Line 114
const accountsData = <%- JSON.stringify(accounts) %>;  // ← Uses raw, unsorted

// NEVER uses available, forecast, preorder arrays
// Line 172: renderAccountList(totalCost, unitPrice, qty)
accountsData.forEach(acc => {
    // Iterates raw, unsorted accounts
    // No prioritization
});
```

### Why Is This Bad?

```
WHAT BACKEND SENT:
├─ available: [arda21, arda24] (can handle any order)
├─ forecast: [arda22]           (can handle some)
├─ preorder: [arda23]           (can't handle much)
├─ accounts: [arda21, arda22, arda23, arda24] (mixed, unsorted)

WHAT FRONTEND DOES:
├─ Ignores: available, forecast, preorder ✗
├─ Uses: accounts (raw) ✓
├─ Iterates: In whatever order they come
├─ Shows: [arda23, arda21, arda22, arda24] (random!)

OPERATOR SEES:
├─ First option: arda23 (preorder, insufficient!) ✗
├─ Second option: arda21 (available, perfect!) ✓
├─ Third option: arda22 (forecast)
└─ Fourth option: arda24 (available, perfect!)

PROBLEM:
├─ Operator might pick arda23 (first option)
├─ But arda23 INSUFFICIENT
├─ Results in ERROR or STOCK MISMATCH
└─ Should've been offered arda21 or arda24 first!
```

---

## 💡 ROOT CAUSE SUMMARY

### Why Sorting Unused?

**Reason 1: Incomplete Implementation**
- Backend implements sorting
- But didn't update frontend to use it
- Left-over code or forgotten feature

**Reason 2: Communication Gap**
- Data sent to frontend, but JavaScript doesn't use it
- No documentation saying "use these arrays"
- Frontend doesn't know it's available

**Reason 3: No Frontend Rendering**
- Frontend only uses raw `accounts` array
- `available/forecast/preorder` just sit in context
- Never rendered as option groups or separate sections

---

## 🔧 PROPOSED SOLUTION

### Option A: Use in Frontend (Better UX)

```html
<!-- Show option groups in dropdown -->
<select id="accountSelector">
    <option value="" disabled selected>-- Pilih Akun Gudang --</option>
    
    <!-- Group 1: Saldo Cukup (Sufficient) -->
    <% if (available && available.length > 0) { %>
        <optgroup label="✅ Saldo Cukup">
            <% available.forEach(acc => { %>
                <option value="<%= acc.nick %>">
                    <%= acc.nick %> - <%= acc.diamond %> DM (Cukup)
                </option>
            <% }) %>
        </optgroup>
    <% } %>
    
    <!-- Group 2: Potensi Cukup (Potential) -->
    <% if (forecast && forecast.length > 0) { %>
        <optgroup label="⚠️ Potensi Cukup">
            <% forecast.forEach(acc => { %>
                <option value="<%= acc.nick %>">
                    <%= acc.nick %> - <%= acc.diamond %> DM (Perlu WDP)
                </option>
            <% }) %>
        </optgroup>
    <% } %>
    
    <!-- Group 3: Stok Tidak Cukup (Insufficient) -->
    <% if (preorder && preorder.length > 0) { %>
        <optgroup label="❌ Stok Terbatas">
            <% preorder.forEach(acc => { %>
                <option value="<%= acc.nick %>">
                    <%= acc.nick %> - <%= acc.diamond %> DM (Preorder)
                </option>
            <% }) %>
        </optgroup>
    <% } %>
</select>
```

### Option B: Remove Unused Code

If frontend will do own sorting:
- Remove sorting from backend
- Backend just sends raw accounts
- Clean up code

### Recommended: Option A

- Better UX: Clear visual prioritization
- Guides operator: "Use these first"
- No duplicate logic
- Respects backend's sorting work

---

## 📊 IMPLEMENTATION SUMMARY

| Issue | Root Cause | Solution Approach |
|-------|-----------|------------------|
| #1 Premature Deduction | Deduct at create, not finish | Move deduction to finish() |
| #2 Multiple Accounts | Only deduct from first | Track breakdown per account |
| #3 No Error Response | Silent fail on no match | Add error page + validation |
| #4 Account Deletion | Lookup fails silently | Add error handling + logging |
| #5 WDP Hardcoded | Hardcoded 20 | Pass config from backend |
| #6 Sorting Unused | Backend sorts, frontend ignores | Use optgroup in dropdown |

---

**Ready to implement?** Let me know when you want me to start making the code changes! 🚀
