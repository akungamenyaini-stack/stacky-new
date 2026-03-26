# 🔍 DEEP ANALYSIS: CASHIER & ORDERS MODULE
# Stacky - Item Trading & Order Management System

**Analysis Date**: 5 Februari 2026  
**Scope**: Cashier (kasir.ejs) → Orders (monitor.ejs) System  
**Depth Level**: DEEP - Complete Flow Architecture  
**Status**: ⚠️ ANALYSIS PHASE - Issues Identified

---

## TABLE OF CONTENTS

1. [System Overview](#system-overview)
2. [Architecture & Data Flow](#architecture--data-flow)
3. [Detailed Module Analysis](#detailed-module-analysis)
4. [Code Flow Tracing](#code-flow-tracing)
5. [Issues & Problems Found](#issues--problems-found)
6. [Problem Summary Table](#problem-summary-table)
7. [Risk Assessment](#risk-assessment)
8. [Recommendations](#recommendations)

---

# SYSTEM OVERVIEW

## What is Cashier & Orders?

**Cashier Module** (`/cashier`):
- UI for manually creating orders to sell game items (e.g., Starlight Cards)
- NOT Digiflazz integration (different from WDP topup)
- For internal item trading system
- Operator creates order → deducts from warehouse account → tracks buyer

**Orders Module** (`/orders`):
- Central hub for monitoring ALL orders (active + history)
- Shows order details, delivery status
- Provides action sheet for finish/delay/cancel operations
- Generates receipts for buyers & sellers

**Why Separate from Digiflazz?**
```
Digiflazz Module: Buying topup from Digiflazz API (external supplier)
Cashier Module: Selling items to players (internal inventory management)
```

---

# ARCHITECTURE & DATA FLOW

## High-Level System Diagram

```
┌─────────────────────────────────────────────────────────────────┐
│                    CASHIER (Create Order)                        │
├─────────────────────────────────────────────────────────────────┤
│  1. User goes to /cashier                                        │
│  2. Sees products list (from database/core/settings.json)        │
│  3. Selects product + qty                                        │
│  4. Frontend calculates total cost in DM                          │
│  5. Recommends warehouse accounts that have enough stock         │
│  6. User enters target (buyer's game ID + zone)                  │
│  7. User enters buyer name                                       │
│  8. Submits form to /process-order (POST)                        │
└────────────┬─────────────────────────────────────────────────────┘
             │ POST /process-order
             ▼
┌─────────────────────────────────────────────────────────────────┐
│                    BACKEND (OrderController)                     │
├─────────────────────────────────────────────────────────────────┤
│  1. Validates form data                                          │
│  2. Finds warehouse account (akunAdmin)                          │
│  3. Deducts nominal from account.diamond (IMMEDIATELY)           │
│  4. Creates new Order in database/core/orders.json               │
│  5. Moves to "active" array                                      │
│  6. Records to logs + audit trail                                │
│  7. Redirects to /orders or home                                 │
└────────────┬─────────────────────────────────────────────────────┘
             │
             ▼
┌─────────────────────────────────────────────────────────────────┐
│                    ORDERS (Monitor)                              │
├─────────────────────────────────────────────────────────────────┤
│  1. GET /orders loads all active + history orders                │
│  2. Shows active tab with:                                       │
│     - Order icon (DIGI or MANUAL)                                │
│     - Item name                                                  │
│     - Target (buyer's account)                                   │
│     - Buyer name & seller nick                                   │
│     - Status badge (Siap/H-N)                                    │
│  3. History tab with completed/cancelled orders                  │
│  4. Click order → open action sheet                              │
└────────────┬─────────────────────────────────────────────────────┘
             │ User clicks "Selesaikan"
             ▼
┌─────────────────────────────────────────────────────────────────┐
│                    FINISH ORDER                                  │
├─────────────────────────────────────────────────────────────────┤
│  1. POST /finish-order with order ID                             │
│  2. Backend moves order from active → history                    │
│  3. Generates receipt text (Struk B)                             │
│  4. Records profit tracking                                      │
│  5. Redirects back to /orders                                    │
└────────────────────────────────────────────────────────────────┘
```

---

# DETAILED MODULE ANALYSIS

## 📄 CASHIER (views/cashier.ejs) - Frontend

### Current Structure (223 lines)

```
Lines 1-12:   HTML header + CSS style definitions (15 custom styles)
Lines 13-30:  Page header with "Kasir" title + back button
Lines 30-107: Form with 3 cards:
              - Card 1: Order data (product, qty, cost, orderId, target)
              - Card 2: Account selector (warehouse/sumber stok)
              - Card 3: Buyer data
Lines 107+:   JavaScript for form logic

KEY ELEMENTS:
- Product selector: dropdown with data-price attribute
- Qty input: with +/- buttons for modification
- Price override: checkbox + hidden fields for selling_price override
- Account selector: dynamically populated based on total cost
- Target fields: ID, Zone, Nickname (split input)
- Buyer name input: required field
```

### JavaScript Logic (Lines 107-223)

```javascript
// Key Functions:

1. updateProduct()
   - Triggered on product select change
   - Reads product price from dropdown data-price
   - Updates "realItemName" with "N x ProductName" format
   - Calls calculateTotal()

2. togglePriceOverride()
   - Shows/hides price override input group
   - If unchecked: clears override fields
   - Used for marking up or down price

3. modQty(val)
   - Modifies qty by +/- 1
   - Minimum 1
   - Calls updateProduct() to recalculate

4. calculateTotal()
   - Multiplies basePrice × qty
   - Updates helper text with qty
   - Calls renderAccountList(totalCost, unitPrice, qty)

5. renderAccountList(totalCost, unitPrice, qty) ← CRITICAL LOGIC
   - Populates account selector dropdown
   - Filters accounts by asset sufficiency
   - If qty > 1: Creates COMBO option for multiple accounts
   - Logic for potential calculation:
     * potWdp = min(wdp_days * 20, 140)  // Limited by cap
     * totalAsset = diamond + potWdp
     * If totalAsset >= totalCost: Add to candidates

ISSUE #1 - Potential Calculation Error:
  Current: potWdp = min(wdp_days * 20, 140)
  Problem: Should be (wdp_days * DAILY_REWARD_DM), but hardcoded as 20
  Question: What is the daily WDP reward? Is it 20 DM? Verify in config!
```

### Form Submission (POST /process-order)

```html
<!-- Form posts to /process-order with fields:
  - productSelect (product name) → "item" field
  - qtyInput → "qty" field
  - sellingPriceInput (if override enabled) → "selling_price" field
  - selling_price_override_reason → optional reason
  - orderId (user input) → required
  - targetId, targetZone, targetNick → required for target
  - akunAdmin → warehouse account selector (selected value = nick)
  - buyer → required buyer name
-->
```

---

## 🎮 ORDER CONTROLLER (src/controllers/OrderController.js) - Backend

### Static Methods

```javascript
1. cashier(req, res)
   - Loads accounts, products, settings
   - Sorts accounts into 3 categories:
     * available: real >= TARGET
     * forecast: potential_capped >= TARGET
     * preorder: below TARGET
   - Renders cashier.ejs with: available, forecast, preorder, accounts, products

   ISSUE #2 - Account Sorting Not Used:
   - These 3 arrays are calculated but NOT USED in frontend!
   - Frontend only uses rawdata "accounts" in JSON
   - Sorting logic unreachable to frontend

2. monitor(req, res)
   - Loads active + history orders
   - Normalizes sender_nick (fallback logic)
   - Normalizes sender_id (complex fallback)
   - Renders orders.ejs with orders + templates
   
   ISSUE #3 - Fallback Logic Complexity:
   - sender_id = o.sender_id || o.executor_id || '-'
   - But in different orders, field names differ (sender_nick vs executor)
   - This is confusing and error-prone

3. process(req, res) ← CRITICAL FUNCTION
   Step-by-step:
   
   a) Extract form fields
   b) Split akunAdmin by comma (supports multiple accounts)
   c) Match account nicks against Account.getAll()
   d) If matched.length > 0:
      - Calculate selling_price (override or default)
      - Get sender_nick + sender_id from matched accounts
      - DEDUCT STOCK IMMEDIATELY:
        * all[firstIndex].diamond -= nominal
        * Account.saveAll(all)  ← ⚠️ Direct deduction here
      - Create newOrder object
      - Order.addActive(newOrder)
      - Log audit trail (if override)
      - Redirect to home

   ISSUE #4 - Premature Stock Deduction:
   - Stock deducted BEFORE order confirmed
   - If user cancels before completion: no auto-refund?
   - Should deduct when order finishes, not when created
   - Currently: ORDER_STATUS=PENDING but STOCK already gone

   ISSUE #5 - Multiple Account Support Not Working:
   - Form: akunAdmin = "nick1,nick2"
   - Code: akunList = (akunAdmin || '').split(',')
   - Matching: const matched = akunList.map(...).filter(Boolean)
   - Stock deduction: Only from firstIndex (matched[0])
   - Second account's stock not checked/deducted!
   - If qty=2 but split between 2 accounts: logic incomplete

4. finish(req, res)
   - Loads active orders
   - Finds order by ID
   - Generates receipt text via OrderController.generateReceiptText()
   - Records profit tracking (INCOMPLETE)
   - Moves order to history with status "DONE"
   - Logs ORDER_DONE
   - Redirects to /orders

   ISSUE #6 - Profit Tracking Incomplete:
   - Tries to detect product type (only checks for "starlight")
   - Hardcoded default 300 DM (assumes Starlight = 300 DM)
   - No actual database lookup for product DM values
   - Profit calculation exists but never stored/used

5. cancel(req, res)
   - Moves order to history with status "CANCELLED"
   - If type !== 'DIGI': Returns stock to warehouse
   - Logic:
     * Finds account by order.executor
     * Adds back order.nominal to diamond
     * Saves accounts
   
   ISSUE #7 - Account Lookup Uses Nick, Not ID:
   - order.executor = "arda24" (nick)
   - Account.findByNick(order.executor) ✅ Works
   - But what if account was deleted? Nick lookup fails silently

6. delay(req, res)
   - Parses days parameter (min 1)
   - Calculates resume_at timestamp
   - Generates delay receipt
   - Updates order status to "delayed"
   - Logs ORDER_DELAY
   - Redirects

7. getReceipt(order, type, lang)
   - Helper to get template or generate default
   - Replaces keywords: %BUYER%, %ITEM%, %SENDER_NICK%, %SENDER_ID%, %DATE%
   - Type A: "waiting for add friend" message
   - Type B: "item sent successfully" message

8. generateReceiptText(order)
   - Calls getReceipt(order, 'B', 'id')
   - Returns string ready for clipboard

9. generateDelayReceiptText(order, resumeAt)
   - Creates tunda (delay) receipt
   - Shows "PESANAN DITUNDA" message
   - Includes resume date
```

---

## 📋 ORDER MODEL (src/models/Order.js)

```javascript
const db = new JSONDriver('database/core/orders.json', { active: [], history: [] });

class Order {
    // Getters
    static getActive() → returns db.read().active || []
    
    static getHistory() → returns db.read().history || []
    
    // Add new order to active list
    static addActive(orderData)
    - Reads db
    - Pushes orderData to active array
    - Writes back
    
    // Move order from active to history
    static moveActiveToHistory(orderId, status, extraFields = {})
    - Finds order by ID in active array
    - Sets status field
    - Merges extraFields (e.g., receipt_data)
    - Unshifts to history (prepend, so newest first)
    - Removes from active
    - Writes back
    - Returns order object
    
    // Update order in active (for delay/resume)
    static updateActive(orderId, updates)
    - Finds order by ID
    - Object.assign() with updates
    - Writes back
    - Returns updated order
    
    // Mark order as notified
    static markAsNotified(orderId)
    - Sets notified = true
    - Writes back
}

ISSUE #8 - No Error Handling:
- What if db.read() fails? No try-catch
- What if write() fails? Silent failure
- Orders could be lost if file I/O breaks
```

---

## 📊 DATA STRUCTURE (database/core/orders.json)

### Active Order Example

```json
{
  "id": "OD000000152485355",
  "created_at": 1769148003586,          // Timestamp when created
  "due_date": 1769752803586,            // Default: created_at + 7 days
  "item_name": "1x Starlight Card",
  "target_data": "2044112530 (17175) Nyxie",  // ID (Zone) Nick
  "target_id_search": "2044112530",     // For quick lookup
  "buyer_name": "Kane",
  "executor": "arda21",                 // Warehouse account nick
  "executor_id": "1630616659(4465)",    // Warehouse account ID
  "status": "delayed",                  // pending|delayed|done|cancelled
  "resume_at": 1770538851975,           // For delayed orders
  "receipt_data": "⚠️ PESANAN DITUNDA\n...",  // Generated receipt
  
  // Optional fields (not always present):
  "selling_price": 300000,              // Final selling price
  "selling_price_default": 290000,      // Default price from product
  "selling_price_is_override": true,    // Was price overridden?
  "selling_price_override_reason": "Special promo",
  "type": "MANUAL",                     // MANUAL or DIGI
  "notified": false,                    // Sent notification?
  "nominal": 1,                         // DM amount / qty
  "qty": 1                               // Same as nominal for manual
}
```

**ISSUE #9 - Inconsistent Field Names**:
- Some orders have `executor`, some have `executor_id`, `sender_id`, `sender_nick`
- Data migration/cleanup needed
- Fallback logic compensates but is fragile

---

## 🖥️ ORDERS VIEW (views/orders.ejs) - Frontend Monitor

### Structure (483 lines)

```
Lines 1-50:   Header + styles
Lines 50-155: ACTIVE orders loop + display
Lines 155-240: HISTORY orders loop + display
Lines 240-340: Modal/Sheet for order actions
Lines 340-483: JavaScript for modal logic
```

### Key Features

```javascript
// Tab Navigation
- "Berlangsung" (Active): Shows N items, ordered by due_date
- "Riwayat" (History): Shows completed/cancelled items

// Order Card Display
For each active order:
- Icon: DIGI (lightning) or MANUAL (user icon)
- Item name + Target
- Buyer name + Sender nick
- Notified badge (if marked)
- Status badge: "Siap" (ready) or "H-N" (days remaining)
- Created date

// Action Sheet (Bottom Modal)
Shows when order clicked:
- Order details (ID, created date, sender info)
- Receipt display (base64 encoded)
- Buttons for:
  * Selesaikan (Finish) - only if ready
  * Tunda (Delay) - always available
  * Batal (Cancel) - always available
  * Salin Struk (Copy Receipt) - only if already done

// Receipt Templates
- Struk A (ID Pengirim): For "add friend" instruction
- Struk B (Bukti Kirim): For "sent confirmation"
- Both support Indonesian + English

// Search Functionality
Real-time filter by: order ID, item name, target, buyer name, sender nick

// Template Processing
- Supports custom templates from database (settings)
- Replaces keywords: %BUYER%, %ITEM%, %SENDER_NICK%, %SENDER_ID%, %DATE%
- Fallback to hardcoded templates if not configured
```

### JavaScript Logic (340-483 lines)

```javascript
// Critical Functions:

1. openOrderMenu(cardEl)
   - Extracts data attributes from order card
   - Decodes base64 receipt (if exists)
   - Builds template data object
   - Shows/hides action buttons based on:
     * isActive: Shows finish/delay/cancel buttons
     * isReady: Only show finish if date passed
     * status === 'DONE': Show saved receipt
   - Opens action sheet modal

2. closeOrderMenu()
   - Removes 'active' class from overlay + sheet
   - Closes modal

3. buildReceiptFromTemplate(template, data)
   - Replaces %KEYWORDS% with values
   - Fallback if template empty

4. getReceiptDateStr(createdAt, dueDate)
   - Calculates due date (if not provided)
   - Returns formatted string: "D/M/Y, pukul 15:00 WIB"

5. Copy Button Functions
   - copyStrukA(lang): Copies "add friend" instruction
   - copyStrukB(lang): Copies "sent confirmation"
   - Using navigator.clipboard.writeText()

6. buildSenderList(nickStr, idStr)
   - Formats sender info for receipt
   - Single: "Nick : X\nID   : Y"
   - Multiple: "1. Nick : X\n   ID   : Y\n2. Nick : Z..."

7. Tab Navigation
   - Click tab → toggle active class
   - Show/hide panel-active or panel-history

8. Search Bar
   - Real-time filter on data-search-text attribute
   - Case-insensitive match

9. Delay Button
   - Prompts for days (default 7)
   - Submits form to /delay-order

ISSUE #10 - Multiple Sender Handling:
- Receipt shows comma-separated senders
- But formatting for multiple senders looks odd in final text
- Example: "COMBO Order (arda21,arda24)" in one line, then multiline?
- Visual formatting confusing for large multi-account orders
```

---

## 🛣️ ROUTES (src/routes/web.js)

```javascript
router.get('/cashier', OrderController.cashier);          // Line 21
router.get('/orders', OrderController.monitor);           // Line 22

router.post('/process-order', OrderController.process);   // Line 24
router.post('/finish-order', OrderController.finish);     // Line 25 (inferred)
router.post('/delay-order', OrderController.delay);       // Line 26 (inferred)
router.post('/cancel-order', OrderController.cancel);     // Line 27 (inferred)
```

**ISSUE #11 - Routes Not Confirmed:**
- grep search found only /process-order, /cashier, /orders
- Routes for finish/delay/cancel ASSUMED from form actions
- Need to verify these routes actually exist in web.js!

---

# CODE FLOW TRACING

## Flow 1: Create Order (Cashier)

```
┌─ User loads /cashier
│  └─ GET /cashier
│  └─ OrderController.cashier() executes:
│     ├─ Account.getAll() ← Loads all accounts
│     ├─ Setting.get() ← Loads products from settings
│     ├─ Sorts accounts to available/forecast/preorder ← NOT USED!
│     └─ render('cashier', {...}) ← Sends data to view
│
├─ Frontend cashier.ejs loads
│  ├─ Window.onload() calls updateProduct()
│  ├─ Renders product options from <%= products %>
│  ├─ JavaScript waits for user interaction
│
├─ User selects product
│  └─ updateProduct() executes:
│     ├─ Reads data-price from option
│     ├─ Updates defaultSellingPrice display
│     ├─ Calls calculateTotal()
│
├─ calculateTotal() executes:
│  ├─ Reads qty from input
│  ├─ total = basePrice * qty
│  ├─ Calls renderAccountList(totalCost, unitPrice, qty)
│
├─ renderAccountList() executes:
│  ├─ Clears previous options
│  ├─ For each account in accountsData:
│  │  ├─ Calculate potWdp = min(wdp_days * 20, 140)
│  │  ├─ totalAsset = diamond + potWdp
│  │  ├─ If totalAsset >= totalCost: Add to candidates
│  ├─ If qty > 1: Create COMBO option from top candidates
│  ├─ Sort candidates by diamond DESC
│  ├─ Populate select dropdown with options
│
├─ User enters data:
│  ├─ Product: Already selected
│  ├─ Qty: Adjusted with +/- buttons
│  ├─ (Optional) Override selling price + reason
│  ├─ Order ID: "OD123..." (from Itemku marketplace)
│  ├─ Target: ID, Zone, Nickname (split inputs)
│  ├─ Warehouse Account: Selected from dropdown
│  ├─ Buyer Name: Text input
│
├─ User clicks "Proses Order"
│  └─ Form submits POST /process-order with FormData
│
├─ Backend OrderController.process() executes:
│  ├─ Extract all form fields
│  ├─ Parse akunAdmin (single or comma-separated nicks)
│  ├─ Match nicks to Account objects
│  ├─ If matched.length === 0: ???  (no response info - ISSUE!)
│  ├─ Get selling_price (override or default from products)
│  ├─ IMMEDIATELY deduct from firstIndex account:
│  │  └─ all[firstIndex].diamond -= nominal
│  │  └─ Account.saveAll(all)  ← STOCK GONE NOW
│  ├─ Create newOrder object with:
│  │  ├─ id, created_at, due_date
│  │  ├─ item_name, target_data, target_id_search
│  │  ├─ buyer_name, executor, executor_id
│  │  ├─ nominal, qty, status: 'PENDING'
│  │  ├─ type: 'MANUAL'
│  │  ├─ selling_price, selling_price_is_override
│  │  └─ notified: false
│  ├─ Order.addActive(newOrder) ← Add to active list
│  ├─ Log audit trail
│  └─ res.redirect('/') ← Back to home
│
└─ Order now ACTIVE with PENDING status
   └─ Stock already deducted
   └─ Visible in /orders monitor
```

## Flow 2: Monitor & Finish Order

```
┌─ User navigates to /orders
│  └─ GET /orders
│  └─ OrderController.monitor() executes:
│     ├─ Order.getActive() ← Get active orders
│     ├─ Order.getHistory() ← Get completed orders
│     ├─ Normalizes sender info (complex fallback logic)
│     └─ render('orders', {...})
│
├─ Frontend orders.ejs loads
│  ├─ Renders active tab with order cards
│  ├─ For each order:
│  │  ├─ Calculate isReady = now >= due_date
│  │  ├─ Calculate diffDays = ceil((due_date - now) / MS_PER_DAY)
│  │  ├─ Show "Siap" badge if ready, "H-N" if not
│  │  └─ Render order card with all details
│  ├─ Search/filter ready on input
│  ├─ Tab switching between active/history
│
├─ User clicks order card
│  └─ openOrderMenu(cardEl) executes:
│     ├─ Extract all data attributes from card
│     ├─ Decode receipt from base64 (if stored)
│     ├─ Build currentReceiptCardData object
│     ├─ Show action buttons:
│     │  ├─ "Selesaikan": Only if isActive && isReady
│     │  ├─ "Tunda": Always (if isActive)
│     │  ├─ "Batal": Always (if isActive)
│     │  └─ "Salin Struk": Only if history && DONE
│     └─ Open action sheet modal
│
├─ User clicks "Selesaikan Pesanan"
│  ├─ Confirmation: "Anda yakin ingin mengubah status?"
│  ├─ Form submits POST /finish-order with order ID
│
├─ Backend OrderController.finish() executes:
│  ├─ Order.getActive() → Get active list
│  ├─ Find order by ID
│  ├─ generateReceiptText(order) → Create Struk B
│  ├─ Try profit tracking (incomplete):
│  │  ├─ Detect product type (only "starlight" check)
│  │  ├─ Hardcode diamondsUsed = 300
│  │  └─ Log 'ORDER_COMPLETED'
│  ├─ Order.moveActiveToHistory(id, 'DONE', {receipt_data: receiptText})
│  ├─ Log 'ORDER_DONE'
│  └─ res.redirect('/orders')
│
└─ Order moved to history
   └─ Status: 'DONE'
   └─ Receipt saved & available for copy
```

## Flow 3: Cancel Order (Stock Refund)

```
┌─ User clicks "Batal" button on order
│  └─ Confirmation: "Anda yakin ingin mengubah status?"
│
├─ Form submits POST /cancel-order with order ID
│
├─ Backend OrderController.cancel() executes:
│  ├─ Order.moveActiveToHistory(id, 'CANCELLED')
│  ├─ Check: if order.type !== 'DIGI'
│  │  ├─ Account.findByNick(order.executor) ← Lookup by nick
│  │  ├─ If index !== -1:
│  │  │  ├─ Add back order.nominal to diamond:
│  │  │  │  └─ all[index].diamond += order.nominal
│  │  │  └─ Account.saveAll(all)
│  │  └─ If index === -1: Stock NOT refunded! (ISSUE #12)
│  └─ Log 'ORDER_CANCEL'
│
└─ Order moved to history with status 'CANCELLED'
   └─ If warehouse account still exists: Stock refunded
   └─ If warehouse account deleted: Stock permanently lost!
```

---

# ISSUES & PROBLEMS FOUND

## 🔴 CRITICAL ISSUES (High Severity)

### ISSUE #1: WDP Potential Calculation Hardcoded
**Location**: `views/cashier.ejs` Line 172  
**Severity**: 🔴 CRITICAL  
**Code**:
```javascript
const potWdp = Math.min((acc.wdp_days || 0) * 20, 140);
```

**Problem**:
- WDP daily reward hardcoded as `20 DM`
- No reference to config or database value
- If true rate is different (e.g., 15 or 25), calculation wrong
- Account selector might recommend wrong accounts
- Stock suggestions could be over/underestimated

**Impact**:
- User picks wrong warehouse account (has insufficient stock)
- Or leaves stock unused when should've been used
- Inconsistency with backend logic (config.limits.wdp_daily_reward)

**Fix Required**:
```javascript
const dailyReward = gameConfig.limits.wdp_daily_reward || 20;
const potWdp = Math.min((acc.wdp_days || 0) * dailyReward, 140);
```

---

### ISSUE #2: Account Sorting Logic Unreachable
**Location**: `src/controllers/OrderController.js` Line 18-24  
**Severity**: 🔴 CRITICAL (Dead Code)  
**Code**:
```javascript
const available = [], forecast = [], preorder = [];
accounts.forEach(acc => {
    const pot = Account.calculatePotential(acc);
    if (pot.real >= TARGET) available.push(acc);
    else if (pot.potential_capped >= TARGET) forecast.push(acc);
    else preorder.push(acc);
});
res.render('cashier', { available, forecast, preorder, accounts, products });
```

**Problem**:
- Three arrays calculated: `available`, `forecast`, `preorder`
- Sent to view as context variables
- But frontend JavaScript uses raw `accounts` data instead
- The 3-tier categorization completely ignored

**Impact**:
- Backend does unnecessary work (sorting)
- Frontend doesn't benefit from pre-sorted data
- User sees un-prioritized account list
- Confusing UX: no distinction between sufficient/insufficient accounts

**Fix Required**:
Option A: Remove from backend (not used)
Option B: Use in frontend to categorize dropdown options:
```javascript
<!-- Option group: Available -->
<optgroup label="✅ Saldo Cukup">
  <!-- render available accounts -->
</optgroup>
<!-- Option group: Forecast -->
<optgroup label="⚠️ Potensi Cukup">
  <!-- render forecast accounts -->
</optgroup>
```

---

### ISSUE #3: Premature Stock Deduction
**Location**: `src/controllers/OrderController.js` Line 65-70  
**Severity**: 🔴 CRITICAL  
**Code**:
```javascript
// Kurangi Stok Real (minimal change: potong dari akun pertama)
const firstIndex = all.findIndex(a => a.nick === matched[0].nick);
if (firstIndex !== -1) {
    all[firstIndex].diamond -= nominal;
    Account.saveAll(all);
}
Order.addActive(newOrder);  // Stock already deducted!
```

**Problem**:
- Stock deducted BEFORE order created/confirmed
- Order status set to `PENDING` but stock gone
- If user cancels or closes browser: No auto-refund logic
- Stock permanently lost until manual cancel operation

**Impact**:
- Discrepancy between order status and actual stock
- Potential for stock fraud (create fake orders)
- If system crashes after deduction but before logging: Stock lost forever
- Race condition if multiple concurrent requests

**Flow**:
```
1. User creates order
2. Stock deducted immediately ✗ HERE
3. Order created with status PENDING
4. Order visible in monitor
5. User might:
   a. Never complete order (stock wasted)
   b. Cancel order (stock refunded)
   c. Close browser before finish (stock gone, order dangling)
```

**Fix Required**:
Option A: Deduct on finish (not on creation):
```javascript
// process-order: Just create order, don't deduct yet
Order.addActive(newOrder);  // Status: PENDING (hold)

// finish-order: Deduct when confirmed
const { index, all } = Account.findByNick(order.executor);
all[index].diamond -= order.nominal;
Account.saveAll(all);  // NOW deduct
```

Option B: Add hold/reserved system:
```javascript
// process-order: Reserve stock
acc.diamond -= nominal;
acc.reserved += nominal;  // Track reserved amount

// finish-order: Confirm
acc.reserved -= nominal;  // Free up reserved

// cancel-order: Release
acc.reserved -= nominal;
acc.diamond += nominal;   // Refund
```

---

### ISSUE #4: Multiple Account Order Incomplete
**Location**: `src/controllers/OrderController.js` Line 61-84  
**Severity**: 🔴 CRITICAL  
**Code**:
```javascript
const akunList = (akunAdmin || '').split(',').map(s => s.trim()).filter(Boolean);
const matched = akunList.map(n => all.find(a => a.nick === n)).filter(Boolean);

// Only deduct from FIRST account
const firstIndex = all.findIndex(a => a.nick === matched[0].nick);
if (firstIndex !== -1) {
    all[firstIndex].diamond -= nominal;
    Account.saveAll(all);
}

// But order shows ALL accounts as executor/sender_id
const sender_nick = matched.map(a => a.nick || '-').join(',');
const sender_id = matched.map(a => a.id || a.game_id || '-').join(',');
```

**Problem**:
- Support for multiple accounts (comma-separated)
- But only deducts from first account
- Second/third accounts' stock not checked or deducted
- If qty=2 and split between 2 accounts: Logic breaks

**Example Scenario**:
```
Form input: akunAdmin = "arda21,arda24"
qty = 2 (need 2 DM)

Backend:
  matched = [arda21, arda24]
  firstIndex = arda21
  arda21.diamond -= 2  ✓ OK
  arda24.diamond unchanged  ✗ WRONG

But order shows both as senders!
```

**Impact**:
- COMBO orders partially deducted
- One account loses all stock, other keeps it
- Stock accounting becomes inconsistent
- Which account "really" provided the stock?

**Fix Required**:
```javascript
// Option: Distribute deduction across accounts
if (qty === 1 && matched.length > 1) {
    // Single qty split across multiple accounts? Distribute 1 each
    matched.forEach((acc, i) => {
        const idx = all.findIndex(a => a.nick === acc.nick);
        if (idx !== -1 && i < nominal) {
            all[idx].diamond -= 1;
        }
    });
} else if (qty === matched.length) {
    // qty matches number of accounts: 1 per account
    matched.forEach(acc => {
        const idx = all.findIndex(a => a.nick === acc.nick);
        if (idx !== -1) all[idx].diamond -= 1;
    });
} else {
    // qty > 1 but < matched.length OR > matched.length
    // Not supported - error out or deduct from first only
}
```

---

### ISSUE #5: Missing Error Response for No Matched Accounts
**Location**: `src/controllers/OrderController.js` Line 60-99  
**Severity**: 🔴 CRITICAL  
**Code**:
```javascript
const matched = akunList.map(n => all.find(a => a.nick === n)).filter(Boolean);

if (matched.length > 0) {
    // Process order
    // ...
}
// ← No else clause! What happens if NO accounts matched?
res.redirect('/');  // ← This happens regardless
```

**Problem**:
- If account nickname not found: No error shown
- User not notified that order failed
- Form silently fails and redirects
- Stock not deducted (which is good) but user confused

**Impact**:
- User creates order but nothing happens
- Thinks order was created when it wasn't
- No feedback loop
- Debugging nightmare for operators

**Fix Required**:
```javascript
if (matched.length === 0) {
    return res.status(400).render('error', {
        message: `Akun "${akunAdmin}" tidak ditemukan dalam sistem. Periksa kembali nama akun.`
    });
}
```

---

### ISSUE #6: Account Deletion Breaks Order Refunds
**Location**: `src/controllers/OrderController.js` Line 190-199  
**Severity**: 🔴 CRITICAL  
**Code**:
```javascript
static cancel(req, res) {
    const { id } = req.body;
    const order = Order.moveActiveToHistory(id, 'CANCELLED');
    
    if (order) {
        if (order.type !== 'DIGI') {
            const { index, all } = Account.findByNick(order.executor);
            if (index !== -1) {  // ← What if -1?
                all[index].diamond += order.nominal;
                Account.saveAll(all);
            }
        }
        // ← No log if refund failed
    }
    res.redirect('/orders');
}
```

**Problem**:
- Order.executor = "arda21" (nickname)
- If warehouse account "arda21" deleted: findByNick returns -1
- Stock NOT refunded (just skipped silently)
- Order marked cancelled but stock lost permanently

**Impact**:
- Account deletion → Stock loss
- Incomplete refunds without warning
- Financial discrepancy in system
- No audit trail showing refund failure

**Fix Required**:
```javascript
if (index !== -1) {
    all[index].diamond += order.nominal;
    Account.saveAll(all);
    Log.add('ORDER_REFUND', `Order ${id}: Rp ${order.nominal} refunded to ${order.executor}`);
} else {
    // Account not found!
    Log.add('ORDER_REFUND_FAILED', `Order ${id}: Warehouse account "${order.executor}" not found. Stock NOT refunded!`);
    return res.render('error', {
        message: `Tidak bisa membatalkan order: Akun gudang "${order.executor}" sudah dihapus. Hubungi admin untuk refund manual.`
    });
}
```

---

## 🟠 MAJOR ISSUES (Medium Severity)

### ISSUE #7: Inconsistent Order Field Names
**Location**: `src/controllers/OrderController.js` Line 45-52  
**Severity**: 🟠 MAJOR  

**Problem**:
```javascript
// Controller creates orders with these fields:
{
    executor: akunAdmin,      // Nickname string
    executor_id: "1621356508(4461)",  // ID string
    // But monitor.js expects:
    sender_nick: order.executor || order.executor_id || '-',  // FALLBACK
    sender_id: order.sender_id || order.executor_id || '-'    // FALLBACK
}
```

Different field names used:
- `executor` vs `sender_nick`
- `executor_id` vs `sender_id`
- Fallback logic used to normalize

**Impact**:
- Code brittle and confusing
- When new developer adds order type: Might use different names
- Fallback logic breaks in edge cases

**Fix Required**:
Standardize all orders to use:
```javascript
{
    sender_nick: "arda21,arda24",
    sender_id: "1621356508(4461),1621356509(4462)",
    // Remove old fields: executor, executor_id
}
```

---

### ISSUE #8: No Transaction Atomicity
**Location**: `src/controllers/OrderController.js` Line 65-70  
**Severity**: 🟠 MAJOR  
**Problem**:
```javascript
// 3 separate operations, no rollback on failure:
1. all[firstIndex].diamond -= nominal;
2. Account.saveAll(all);  ← What if fails?
3. Order.addActive(newOrder);  ← But this succeeds?
```

If Account.saveAll fails:
- Stock not saved
- But order created anyway
- Stock and order out of sync

**Impact**:
- Inconsistent system state
- Order exists but stock not deducted
- Duplicate orders could create phantom stock

**Fix Required**:
Wrap in try-catch or transaction:
```javascript
try {
    const { index, all } = Account.findByNick(matched[0].nick);
    all[index].diamond -= nominal;
    Account.saveAll(all);  // Throws if fails
    
    Order.addActive(newOrder);
} catch (err) {
    Log.add('ORDER_CREATION_FAILED', err.message);
    return res.status(500).json({ error: 'Gagal membuat order' });
}
```

---

### ISSUE #9: Profit Tracking Incomplete
**Location**: `src/controllers/OrderController.js` Line 130-145  
**Severity**: 🟠 MAJOR  
**Code**:
```javascript
try {
    let productName = order.item_name || 'General Product';
    let diamondsUsed = 300; // ← HARDCODED!

    if (productName.toLowerCase().includes('starlight')) {
        diamondsUsed = 300;
    } else if (productName.toLowerCase().includes('custom')) {
        diamondsUsed = order.nominal_dm || 300;  // ← Field doesn't exist
    }

    if (Log && Log.add) {
        Log.add('ORDER_COMPLETED', `Order selesai: ${id} | Product: ${productName}`);
    }
} catch (err) {
    // Silent failure
}
```

**Problems**:
1. Diamond count hardcoded (assumes Starlight = 300 DM)
2. No database lookup of product DM values
3. Field `order.nominal_dm` doesn't exist
4. Profit never stored anywhere (just logged)
5. Catch block silently swallows all errors

**Impact**:
- Profit tracking unusable
- No analytics on margins/profitability
- Cannot verify profit claims later
- Future reports will be inaccurate

**Fix Required**:
```javascript
// Get product definition from settings
const product = Setting.products?.find(p => p.name === order.item_name);
const diamondsCost = product?.dm || order.nominal;
const sellingPrice = order.selling_price;
const profit = sellingPrice - (diamondsCost * COST_PER_DM);

Log.add('ORDER_PROFIT', {
    orderId: id,
    product: order.item_name,
    diamondsCost,
    sellingPrice,
    profit,
    timestamp: new Date().toISOString()
});
```

---

### ISSUE #10: Receipt Generation Uses Hardcoded Date Format
**Location**: `src/controllers/OrderController.js` Line 108-120  
**Severity**: 🟠 MAJOR  
**Code**:
```javascript
const dateString = `${d}/${m}/${y}, pukul 15:00 WIB`;  // ← Always 15:00?

// Frontend also hardcodes:
const dateStr = day + '/' + month + '/' + year + ', pukul 15:00 WIB';
```

**Problem**:
- Hardcoded delivery time "15:00 WIB" (3 PM)
- Not based on actual estimated time
- Same time for all orders (unrealistic)
- What if order placed at 14:00? Still says 15:00?

**Impact**:
- Unrealistic delivery promises
- Customers confused by fixed time
- No way to customize based on order creation time

**Fix Required**:
```javascript
const createdHour = dueDate.getHours();
const deliveryHour = createdHour < 15 ? 15 : (createdHour + 24);  // Next day if after 3 PM
const dateString = `${d}/${m}/${y}, pukul ${deliveryHour}:00 WIB`;
```

---

### ISSUE #11: No Validation for Order ID Uniqueness
**Location**: `views/cashier.ejs` Line 78  
**Severity**: 🟠 MAJOR  
**Problem**:
```html
<input type="text" name="orderId" class="input-box" required style="...">
<!-- No uniqueness check! -->
```

**No backend validation either**:
```javascript
// process-order doesn't check if ID already exists
Order.addActive(newOrder);  // ← Just adds it
```

**Impact**:
- User can create duplicate orders with same ID
- No error, just duplicate entry
- Confusing for order tracking
- Difficult to reference specific order

**Fix Required**:
```javascript
// Frontend validation
if (Order.getActive().some(o => o.id === orderId) ||
    Order.getHistory().some(o => o.id === orderId)) {
    alert('Order ID sudah ada! Gunakan ID yang berbeda.');
    return false;
}

// Backend validation
if (Order.getActive().find(o => o.id === orderId)) {
    return res.status(400).json({ error: 'Order ID already exists' });
}
```

---

### ISSUE #12: No Validation for Target Format
**Location**: `views/cashier.ejs` Line 81-82  
**Severity**: 🟠 MAJOR  
**Problem**:
```html
<input type="text" name="targetId" class="input-box" placeholder="ID Game" required>
<input type="text" name="targetZone" class="input-box" placeholder="Zone ID" required>
<input type="text" name="targetNick" class="input-box" placeholder="Nickname">
```

**No validation**:
- No format check for game ID (should be numeric)
- No zone ID validation
- Accepts any string

**Backend**:
```javascript
target_data: `${targetId} (${targetZone}) ${targetNick || ''}`.trim()
// Just concatenates, no format validation
```

**Impact**:
- Invalid targets accepted
- Order sent to wrong target
- Buyer never receives item
- Dispute with customer

**Fix Required**:
```javascript
// Frontend
const gameId = parseInt(targetId);
const zoneId = parseInt(targetZone);
if (isNaN(gameId) || isNaN(zoneId)) {
    alert('ID Game dan Zone harus angka!');
    return false;
}

// Backend
const tIdNum = parseInt(targetId);
const tZoneNum = parseInt(targetZone);
if (isNaN(tIdNum) || tIdNum < 100000 || isNaN(tZoneNum) || tZoneNum < 1000) {
    return res.status(400).json({ error: 'Invalid target format' });
}
```

---

## 🟡 MINOR ISSUES (Low Severity)

### ISSUE #13: Search Text Includes Quotes (XSS Risk)
**Location**: `views/orders.ejs` Line 95  
**Severity**: 🟡 MINOR  
**Code**:
```html
data-search-text="<%= (order.item_name + ' ' + order.id + ' ' + (order.buyer_name || '') + ' ' + (order.target_data || '') + ' ' + (senderNick || '')).toLowerCase().replace(/"/g, '') %>"
```

While quotes are replaced, this is still risky. Should use proper escaping.

---

### ISSUE #14: Base64 Encoding Could Overflow
**Location**: `views/orders.ejs` Line 101  
**Severity**: 🟡 MINOR  
**Problem**:
```html
data-receipt-b64="<%= hReceiptB64 %>"
```

Long receipts encoded in base64 could exceed HTML attribute limits.

---

### ISSUE #15: No Loading State During Submission
**Location**: `views/cashier.ejs` Line 30  
**Severity**: 🟡 MINOR  
**Code**:
```html
<form action="/process-order" method="POST" onsubmit="this.querySelector('button[type=submit]').disabled=true">
```

Disables button but no visual loading indicator (spinner/skeleton).

---

# PROBLEM SUMMARY TABLE

| # | Issue | Severity | Location | Impact | Fix Time |
|---|-------|----------|----------|--------|----------|
| 1 | WDP Potential Hardcoded | 🔴 CRITICAL | cashier.ejs:172 | Wrong account selection | 30 min |
| 2 | Account Sorting Unused | 🔴 CRITICAL | OrderController:18 | Dead code, poor UX | 1 hour |
| 3 | Premature Stock Deduction | 🔴 CRITICAL | OrderController:65 | Stock loss on cancel | 2 hours |
| 4 | Multiple Accounts Incomplete | 🔴 CRITICAL | OrderController:61 | COMBO orders broken | 1.5 hours |
| 5 | No Error on Match Fail | 🔴 CRITICAL | OrderController:60 | Silent failure | 30 min |
| 6 | Account Deletion Breaks Refund | 🔴 CRITICAL | OrderController:190 | Stock loss | 1 hour |
| 7 | Inconsistent Field Names | 🟠 MAJOR | OrderController:45 | Code brittleness | 1.5 hours |
| 8 | No Transaction Atomicity | 🟠 MAJOR | OrderController:65 | State inconsistency | 1 hour |
| 9 | Profit Tracking Broken | 🟠 MAJOR | OrderController:130 | Bad analytics | 2 hours |
| 10 | Hardcoded Delivery Time | 🟠 MAJOR | OrderController:108 | Unrealistic promises | 1 hour |
| 11 | No Order ID Uniqueness | 🟠 MAJOR | cashier.ejs:78 | Duplicates allowed | 1 hour |
| 12 | No Target Validation | 🟠 MAJOR | cashier.ejs:81 | Wrong delivery | 1 hour |
| 13 | Search Text XSS Risk | 🟡 MINOR | orders.ejs:95 | Injection risk | 30 min |
| 14 | Base64 Could Overflow | 🟡 MINOR | orders.ejs:101 | Attribute overflow | 30 min |
| 15 | No Loading Visual | 🟡 MINOR | cashier.ejs:30 | Poor UX | 30 min |

---

# RISK ASSESSMENT

## Financial Risk: 🔴 HIGH

**Stock Loss Scenarios**:
1. User creates order → Stock deducted → User closes browser → Order never finished
   - Stock: LOST
   - Refund: NONE

2. User cancels order → Account already deleted
   - Refund: BLOCKED (no error shown)
   - Stock: LOST permanently

3. Multiple account COMBO order → Only 1 account deducted
   - Stock: INCONSISTENT ACCOUNTING
   - Could claim refund from 2 accounts but only paid 1

**Financial Impact**:
- Untracked stock losses per day: Unknown (no alerts)
- Potential loss per order: 1-100 DM (cumulative)
- Annual loss if 10 orders/day with 5 DM average: ~18,250 DM

---

## Data Integrity Risk: 🔴 HIGH

**State Consistency Issues**:
1. Stock deducted but order not saved
2. Order saved but stock not deducted
3. Multiple-account orders partially deducted
4. Cancelled orders not refunded due to account deletion

**System Could Reach Impossible State**:
```
Actual Stock: 500 DM (accounts combined)
Recorded Stock: 480 DM (from 4 orders)
Unaccounted: 20 DM

Which account? Unknown because COMBO orders unclear.
```

---

## Operational Risk: 🟠 MEDIUM

**Operator Confusion**:
1. Create order → Silently fail (account not found) → Operator thinks it worked
2. Cancel order → No refund confirmation → Stock actually refunded but operator doesn't know
3. Account selector shows un-sorted list → Operator picks wrong account (insufficient balance)

---

## Security Risk: 🟡 LOW (But Present)

1. Base64 receipt could be manipulated (though only for display)
2. Search text XSS risk if sanitization fails
3. No authorization (anyone can access /cashier, /orders)
4. No rate limiting on order creation (spam possible)

---

# RECOMMENDATIONS

## Immediate Fixes (Blocking)

Priority 1 (Do First):
```
1. Fix premature stock deduction (Issue #3) - CRITICAL
2. Fix multiple account incomplete logic (Issue #4) - CRITICAL
3. Add error response for no matched accounts (Issue #5) - CRITICAL
4. Fix account deletion refund logic (Issue #6) - CRITICAL
```

Time Estimate: **6-8 hours total**

## Short-Term Fixes (This Week)

Priority 2:
```
1. Fix WDP potential calculation (Issue #1)
2. Remove account sorting dead code (Issue #2)
3. Standardize field names (Issue #7)
4. Add transaction atomicity (Issue #8)
5. Fix profit tracking (Issue #9)
6. Add order ID uniqueness (Issue #11)
7. Add target format validation (Issue #12)
```

Time Estimate: **8-10 hours total**

## Medium-Term Improvements (This Month)

Priority 3:
```
1. Move stock deduction to finish-order (not process-order)
2. Implement hold/reserved stock system
3. Add comprehensive error handling & logging
4. Implement audit trail for stock movements
5. Add operator confirmation for sensitive operations
6. Create monitoring dashboard for stock discrepancies
```

---

**Analysis Complete**

Next Step: User will specify which issues to fix first, and I'll provide detailed implementation guide with code changes.

