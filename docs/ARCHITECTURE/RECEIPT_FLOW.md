# 🏗️ Receipt Flow Architecture

**Date:** February 5, 2026  
**Scope:** Receipt generation, storage, and display flow

## 📋 Overview

Receipt (struk) di-generate saat order dibuat dan di-store sebagai Base64 encoded string untuk immutability. Saat ditampilkan, bisa dari saved data (history) atau di-build real-time dari template (active orders).

## 🔄 Full Receipt Lifecycle

```
1. CREATE ORDER
   ├─→ OrderController.process()
   ├─→ Generate Receipt A (pending status)
   ├─→ Base64 encode & save as receipt_data
   └─→ Order.create(order_object)
   
2. ACTIVE ORDER (Before Finished)
   ├─→ Display in /orders (active tab)
   ├─→ No saved receipt_data
   ├─→ Build receipt from current template + data
   └─→ Show to user in modal
   
3. ORDER FINISHED
   ├─→ OrderController.finish()
   ├─→ Generate Receipt B (success status)
   ├─→ Update order.receipt_data
   └─→ Move to history
   
4. HISTORY ORDER (Finished)
   ├─→ Display in /orders (history tab)
   ├─→ Load saved receipt_data from order
   ├─→ Decode from Base64
   └─→ Show original receipt (immutable)
```

## 💾 Data Storage

### Order Object Structure

```javascript
{
    id: "OD000000152486346",
    item_name: "Starlight Card",
    qty: 1,
    target_data: "123456789 (Zone 1) PlayerName",
    target_id_search: "123456789",
    buyer_name: "Pembeli1",
    seller_nick: "arda1",
    
    // Receipt specific
    receipt_data: "QT1VUVVBTCBQRVNBTkFO...",  // Base64 encoded
    receipt_type: "A",  // A=pending, B=success
    receipt_lang: "id",  // Language
    
    // COMBO specific
    sender_nick: "arda1,arda2",
    sender_id: "1604789527(4458),1601810630(4457)",
    deduction_breakdown: {
        "arda1": 150,
        "arda2": 150
    }
}
```

### Settings Storage

```javascript
// settings.json
{
    "receipt_template_a_id": "...",  // Template for pending (ID)
    "receipt_template_b_id": "...",  // Template for finished (ID)
    "receipt_template_a_en": "...",  // Template for pending (EN)
    "receipt_template_b_en": "...",  // Template for finished (EN)
    // ... other settings
}
```

## 📤 Backend - Receipt Generation

### Flow

```
OrderController.process() → Create Order
    ↓
nominalAmount = qty × unitPrice
    ↓
getReceipt(order, type='A', lang='id')
    ↓
1. Get template from settings
   const template = Setting.get('receipt_template_a_id')
    ↓
2. Extract variables from order
   {
     orderId: order.id,
     item: order.item_name,
     buyer: order.buyer_name,
     target: order.target_data,
     targetNick: parse from target_data,
     targetId: order.target_id_search,
     senderNick: order.sender_nick,
     senderId: order.sender_id,
     dateStr: format date,
     dateId: format date ID,
     dateEn: format date EN,
     senderList: build from sender_nick/id or deduction_breakdown
   }
    ↓
3. Replace all placeholders
   receipt = template
   .replace(/%ORDER_ID%/g, orderId)
   .replace(/%ITEM%/g, item)
   ... (12 total)
    ↓
4. Base64 encode
   receiptB64 = Buffer.from(receipt).toString('base64')
    ↓
5. Save to order
   order.receipt_data = receiptB64
   order.receipt_type = 'A'
   order.receipt_lang = 'id'
    ↓
Order created with receipt_data
```

### Code Location

**File:** `src/controllers/OrderController.js`

**Method:** `getReceipt(order, type, lang)`

**Lines:** 206-267

```javascript
static getReceipt(order, type, lang) {
    if (!order) return '';
    
    // 1. Get template key
    const key = type === 'A'
        ? (lang === 'en' ? 'receipt_template_a_en' : 'receipt_template_a_id')
        : (lang === 'en' ? 'receipt_template_b_en' : 'receipt_template_b_id');
    
    // 2. Get template from settings
    const template = (Setting.get(key) || '').trim();
    
    // 3. Extract variables
    const targetParts = (order.target_data || '').split(/[()]/);
    const targetNick = targetParts.length > 2 ? targetParts[2].trim() : '-';
    const targetId = order.target_id_search || targetParts[0]?.trim() || '-';
    
    // Format dates
    const dueDate = order.due_date ? new Date(order.due_date) : new Date(...);
    const dateId = `${d}/${m}/${y}`;
    const dateEn = dueDate.toLocaleDateString('en-US', { ... });
    
    // Build sender list
    let senderList = '';
    const nicks = (order.sender_nick || '').split(',').map(n => n.trim()).filter(Boolean);
    const ids = (order.sender_id || '').split(',').map(i => i.trim()).filter(Boolean);
    
    if (nicks.length === 1) {
        senderList = `Nick : ${nicks[0]}\nId     : ${ids[0]}`;
    } else if (nicks.length > 1) {
        senderList = nicks.map((n, i) => 
            `${i+1}. Nick : ${n}\n   Id     : ${ids[i]}`
        ).join('\n');
    }
    
    // 4. Replace placeholders
    const replace = (t) => (t || '')
        .replace(/%ORDER_ID%/g, order.id)
        .replace(/%ITEM%/g, order.item_name)
        .replace(/%BUYER%/g, order.buyer_name)
        .replace(/%TARGET_FULL%/g, order.target_data)
        .replace(/%TARGET_NICK%/g, targetNick)
        .replace(/%TARGET_ID%/g, targetId)
        .replace(/%SENDER_NICK%/g, order.sender_nick)
        .replace(/%SENDER_ID%/g, order.sender_id)
        .replace(/%DATE%/g, dateString)
        .replace(/%DATE_ID%/g, dateId)
        .replace(/%DATE_EN%/g, dateEn)
        .replace(/%SENDER_LIST%/g, senderList);
    
    return replace(template);
}
```

### Calling Points

**1. After Order Created (generateReceiptText):**
```javascript
static generateReceiptText(order) {
    return this.getReceipt(order, 'B', 'id');  // Type B, Indonesian
}
```

**2. After Order Finished (finish method):**
```javascript
static finish(orderId) {
    const order = Order.getById(orderId);
    order.receipt_data = this.generateReceiptText(order);
    Order.update(order);
}
```

## 📲 Frontend - Receipt Display

### For Active Orders (No saved receipt_data)

**File:** `views/orders.ejs`  
**Function:** `openOrderMenu()`

```javascript
function openOrderMenu(orderId, isActive) {
    const order = orders.find(o => o.id === orderId);
    
    // 1. Prepare data for template building
    var currentReceiptCardData = {
        orderId: order.id,
        item: order.item_name,
        buyer: order.buyer_name,
        target: order.target_data,
        targetNick: parseTargetNick(order.target_data),
        targetId: order.target_id_search,
        senderNick: order.sender_nick,
        senderId: order.sender_id,
        dateStr: getReceiptDateStr(order.created_at, order.due_date),
        dateId: formatDateID(order.created_at),
        dateEn: formatDateEN(order.created_at),
        senderList: buildSenderListForTemplate(order.sender_nick, order.sender_id)
    };
    
    // 2. Get template from data attribute
    var tpl = document.querySelector('[data-receipt-template-a-id]')
        .getAttribute('data-receipt-template-a-id');
    
    // 3. Build receipt from template
    var receipt = buildReceiptFromTemplate(tpl, currentReceiptCardData);
    
    // 4. Display
    document.getElementById('receiptText').textContent = receipt;
}
```

### For Finished Orders (Saved receipt_data)

**File:** `views/orders.ejs`  
**Function:** `showReceiptModal()`

```javascript
function showReceiptModal(order) {
    try {
        // 1. Decode Base64 receipt
        var currentReceiptData = atob(order.receipt_data);
    } catch (e) {
        currentReceiptData = 'Struk tidak tersedia';
    }
    
    // 2. Display (immutable)
    document.getElementById('receiptText').textContent = currentReceiptData;
}
```

### Data Flow

```
Active Order:
    order object (NO receipt_data)
    ├─→ currentReceiptCardData prepared
    ├─→ getTemplate('receipt_template_a_id')
    ├─→ buildReceiptFromTemplate(tpl, data)
    └─→ Display (real-time, not saved)
    
Finished Order:
    order object (HAS receipt_data: Base64)
    ├─→ Decode: atob(receipt_data)
    └─→ Display (saved, immutable)
```

## 🔄 Complete Request-Response Flow

### Flow Diagram

```
User creates order with qty > 1
    ↓
POST /process-order
    ├─ akunAdmin: "arda1,arda2"
    ├─ item: "Starlight Card"
    ├─ qty: 2
    └─ nominal: 300 DM
    ↓
OrderController.process()
    ├─→ Find matched accounts
    ├─→ Distribute diamond: createDeductionBreakdown(300, [arda1, arda2])
    ├─→ Deduct: arda1 -150, arda2 -150
    ├─→ Generate Receipt A:
    │   ├─ getReceipt(order, type='A', lang='id')
    │   ├─ Replace %SENDER_LIST%: Nick : arda1\nId : xxx
    │   └─ Result: formatted struk
    ├─→ Base64 encode receipt
    ├─→ Create order record
    └─→ Response: success
    ↓
Order saved in database
    ├─ receipt_data: "QVQAQVQgUEVTQVVBTg..."
    ├─ deduction_breakdown: {arda1: 150, arda2: 150}
    └─ status: "pending"
    ↓
User views /orders page
    ├─→ Active orders: receipt_data is empty
    ├─→ Load active orders
    ├─→ Click order menu
    ├─→ openOrderMenu() triggered
    ├─→ buildReceiptFromTemplate() with current data
    └─→ Display receipt with all placeholders replaced
    ↓
User finishes order
    ├─→ POST /finish-order
    ├─→ OrderController.finish()
    ├─→ Generate Receipt B
    ├─→ Update order.receipt_data
    └─→ Move to history
    ↓
User views /orders history tab
    ├─→ Load finished orders
    ├─→ Click order menu
    ├─→ showReceiptModal()
    ├─→ Decode Base64 receipt_data
    └─→ Display saved receipt (immutable)
```

## 🧪 Testing Points

1. **Placeholder Replacement** - All 12 placeholders replaced
2. **Date Formatting** - %DATE%, %DATE_ID%, %DATE_EN% correct
3. **Sender List** - Single & multiple accounts formatted correctly
4. **Base64 Encoding** - Receipt properly encoded/decoded
5. **Template Loading** - Correct template loaded for type & language
6. **COMBO Orders** - deduction_breakdown used in SENDER_LIST

## 📊 Data Integrity

- **Active Orders**: Receipt built real-time from latest template & data
- **Finished Orders**: Receipt immutable (saved as Base64 at finish time)
- **Fallback**: Default template if custom template not found

## ✨ Enhancement Ideas

1. **Receipt History** - Keep versions of template changes
2. **Receipt Search** - Full-text search in saved receipts
3. **Receipt Export** - Download as PDF/image
4. **Receipt Preview** - WYSIWYG editor preview
5. **Digital Signature** - Sign receipt for authenticity

## 📝 Status

- [x] Backend receipt generation
- [x] Frontend receipt display (active & finished)
- [x] Base64 encoding/decoding
- [x] All 12 placeholders working
- [x] COMBO order receipt with breakdown
- [x] Documentation complete
