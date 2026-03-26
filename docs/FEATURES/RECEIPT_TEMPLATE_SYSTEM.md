# ✨ Receipt Template System

**Status:** ✅ Implemented & Working  
**Date:** February 5, 2026  
**Related:** [RECEIPT_PLACEHOLDER_FIX.md](../FIXES/RECEIPT_PLACEHOLDER_FIX.md)

## 📌 Ringkasan
Sistem template struk yang memungkinkan user mengkustomisasi format receipt dengan 12 placeholder yang bisa di-customize. User bisa edit template langsung dari Settings page tanpa perlu hardcode.

## 🎯 Fitur Utama

### 1. Customizable Receipt Template
4 template (2 bahasa × 2 type):
- **Template A (Pending)** - Instruksi sebelum barang dikirim
- **Template B (Success)** - Konfirmasi setelah dikirim
- **ID Version** - Bahasa Indonesia
- **EN Version** - Bahasa English

### 2. 12 Placeholder Variables

| # | Placeholder | Description | Example |
|---|---|---|---|
| 1 | `%ORDER_ID%` | Order number | OD000000152486346 |
| 2 | `%ITEM%` | Product name | Starlight Card |
| 3 | `%BUYER%` | Buyer name | Pembeli1 |
| 4 | `%TARGET_FULL%` | Target account full | 123456789 (Zone 1) Player |
| 5 | `%TARGET_NICK%` | Target nickname | Player |
| 6 | `%TARGET_ID%` | Target game ID | 123456789 |
| 7 | `%SENDER_NICK%` | Sender account nick | arda1,arda2 |
| 8 | `%SENDER_ID%` | Sender game ID | 1604789527(4458),... |
| 9 | `%DATE%` | Date with time | 5/2/2026, pukul 15:00 WIB |
| 10 | `%DATE_ID%` | Date (ID format) | 5/2/2026 |
| 11 | `%DATE_EN%` | Date (EN format) | Feb 5, 2026 |
| 12 | `%SENDER_LIST%` | Formatted sender list | Nick : arda1\nId : 1604789... |

### 3. UI Editor
Halaman Settings menyediakan textarea untuk edit setiap template.

## 📂 Data Storage

**File:** `database/core/settings.json`

```json
{
  "receipt_template_a_id": "==============================\n      DETAIL PESANAN\n==============================\n\nDATA PESANAN\nNo.       : %ORDER_ID%\nItem      : %ITEM%\nTarget    : %TARGET_FULL%\nTgl kirim : %DATE_ID%\n\nINFO PENGIRIM\n%SENDER_LIST%\n------------------------------\nPENTING:\nSilakan tambahkan akun diatas sebagai teman.\n==============================",
  
  "receipt_template_b_id": "==============================\n      PESANAN SELESAI\n==============================\n\nPesanan Anda untuk %TARGET_NICK% sudah berhasil kami proses!\n\nNo. Pesanan : %ORDER_ID%\nItem : %ITEM%\nDikirim : %DATE%\n\nTerima kasih!\n==============================",
  
  "receipt_template_a_en": "...",
  "receipt_template_b_en": "..."
}
```

## 🏗️ Implementation

### 1. Backend - Template Retrieval

**File:** `src/models/Setting.js`

```javascript
static get(key) {
    const all = this.getAll();
    return key ? all[key] : all;
}
```

### 2. Backend - Receipt Generation

**File:** `src/controllers/OrderController.js` - `getReceipt()` method

```javascript
static getReceipt(order, type, lang) {
    // Determine template key
    const key = type === 'A'
        ? (lang === 'en' ? 'receipt_template_a_en' : 'receipt_template_a_id')
        : (lang === 'en' ? 'receipt_template_b_en' : 'receipt_template_b_id');
    
    // Get template from settings
    const template = (Setting.get(key) || '').trim();
    
    // Extract all variables from order
    const variables = {
        orderId: order.id,
        item: order.item_name,
        buyer: order.buyer_name,
        target: order.target_data,
        targetNick: parseTargetNick(order.target_data),
        targetId: order.target_id_search,
        senderNick: order.sender_nick,
        senderId: order.sender_id,
        dateStr: formatDate(order.due_date),
        dateId: formatDateID(order.due_date),
        dateEn: formatDateEN(order.due_date),
        senderList: buildSenderList(order.sender_nick, order.sender_id, order.deduction_breakdown)
    };
    
    // Replace all placeholders
    let receipt = template;
    for (const [key, value] of Object.entries(variables)) {
        receipt = receipt.replace(new RegExp(`%${key.toUpperCase()}%`, 'g'), value || '-');
    }
    
    return receipt;
}
```

### 3. Frontend - Template Editor

**File:** `views/settings.ejs`

```html
<div class="form-group">
    <label>Template A (Pending) - Indonesia</label>
    <textarea name="receipt_template_a_id" rows="8">
        <% if (set.receipt_template_a_id) { %>
            <%= set.receipt_template_a_id %>
        <% } %>
    </textarea>
    <small>Placeholder: %ORDER_ID%, %ITEM%, %BUYER%, %TARGET_FULL%, %TARGET_NICK%, %TARGET_ID%, %SENDER_NICK%, %SENDER_ID%, %DATE%, %DATE_ID%, %DATE_EN%, %SENDER_LIST%</small>
</div>
```

### 4. Frontend - Receipt Display

**File:** `views/orders.ejs` - `buildReceiptFromTemplate()` function

```javascript
function buildReceiptFromTemplate(template, data) {
    if (!template) return '';
    return template
        .replace(/%ORDER_ID%/g, (data.orderId || '-').toString())
        .replace(/%ITEM%/g, (data.item || '-').toString())
        .replace(/%BUYER%/g, (data.buyer || '-').toString())
        .replace(/%TARGET_FULL%/g, (data.target || '-').toString())
        .replace(/%TARGET_NICK%/g, (data.targetNick || '-').toString())
        .replace(/%TARGET_ID%/g, (data.targetId || '-').toString())
        .replace(/%SENDER_NICK%/g, (data.senderNick || '-').toString())
        .replace(/%SENDER_ID%/g, (data.senderId || '-').toString())
        .replace(/%DATE%/g, (data.dateStr || '-').toString())
        .replace(/%DATE_ID%/g, (data.dateId || '-').toString())
        .replace(/%DATE_EN%/g, (data.dateEn || '-').toString())
        .replace(/%SENDER_LIST%/g, (data.senderList || '-').toString());
}
```

## 📊 Flow Diagram

```
User Order Created
    ↓
OrderController.process()
    ├─→ Extract order data
    ├─→ calculateReceipt A (before send)
    └─→ Store as receipt_data (Base64)
    ↓
Order Finished
    ├─→ calculateReceipt B (after send)
    └─→ Update order.receipt_data
    ↓
User Views Receipt
    ├─→ For active: Build from template + current data
    └─→ For history: Load saved receipt_data
```

## 🧪 Usage Examples

### Example 1: Customize Template A (Indonesia)

**Original:**
```
DETAIL PESANAN
No. : %ORDER_ID%
Item : %ITEM%
Target : %TARGET_FULL%
```

**Customized:**
```
═══ DETAIL PESANAN ═══
📌 No. Pesanan: %ORDER_ID%
🎁 Item: %ITEM%
👤 Target: %TARGET_NICK% (%TARGET_ID%)
📅 Tanggal: %DATE_ID%
```

**Result:**
```
═══ DETAIL PESANAN ═══
📌 No. Pesanan: OD000000152486346
🎁 Item: Starlight Card
👤 Target: PlayerName (123456789)
📅 Tanggal: 5/2/2026
```

### Example 2: Using All 12 Placeholders

```template
╔════════════════════════════╗
║    DETAIL PESANAN #%ORDER_ID%    ║
╚════════════════════════════╝

📦 BARANG
   Item: %ITEM%
   Qty : %ITEM% (implicit from order)

👤 PEMBELI
   Nama: %BUYER%
   Tujuan: %TARGET_FULL%
   
🔗 INFO TAMBAHAN
   Target Nick: %TARGET_NICK%
   Target ID: %TARGET_ID%

📤 PENGIRIM
%SENDER_LIST%

📅 JADWAL
   Dikirim: %DATE%
   Tgl Indo: %DATE_ID%
   Tgl Eng: %DATE_EN%
```

## 📋 Implementation Details

### Default Templates

**Template A (Pending):**
```
Halo kak, mohon Add Friend akun ini: %SENDER_NICK% (ID: %SENDER_ID%) 
agar item bisa dikirim.
Pesanan: %ITEM% | Pembeli: %BUYER% | %DATE%
```

**Template B (Success):**
```
Pesanan %ITEM% sudah dikirim. Terima kasih, %BUYER%.
%DATE%
```

## 🧪 Testing Procedures

### Test 1: Save & Load Template
```
Action:
1. Go to /settings
2. Edit receipt_template_a_id
3. Change to custom template
4. Click Save

Expected:
- Template saved to settings.json
- Alert: "Pengaturan disimpan"
- New orders use new template
```

### Test 2: Display Receipt with Template
```
Pre-condition:
- Custom template saved with 12 placeholders

Action:
1. Create new order
2. Open /orders
3. Click order menu

Expected:
- All placeholders replaced correctly
- No placeholder text visible
- Formatting maintained
```

### Test 3: Multilingual Display
```
Action:
1. Active order → Use Template A
2. Finished order → Use Template B
3. Switch language (if available)

Expected:
- Correct template loaded (A/B, ID/EN)
- All placeholders resolved
```

### Test 4: Special Characters
```
Template with special chars:
"🎁 Item: %ITEM%\n📍 Target: %TARGET_NICK%"

Expected:
- Emoji preserved
- Newlines work
- No encoding issues
```

## 🔄 Workflow

1. **User Customizes Template** → Settings page
2. **Save to DB** → `settings.json`
3. **New Order Created** → Use new template
4. **Receipt Generated** → Replace placeholders
5. **Display to User** → Show formatted receipt

## ✨ Enhancement Points

1. **Template Preview** - WYSIWYG editor with live preview
2. **Validation** - Validate template syntax before save
3. **Template Library** - Preset templates to choose from
4. **Conditional Blocks** - `{if qty > 1}...{endif}`
5. **Custom Functions** - Date calculations, string manipulation

## 📝 Status Checklist

- [x] 12 placeholders implemented
- [x] Backend template retrieval working
- [x] Backend placeholder replacement working
- [x] Frontend template builder working
- [x] Frontend display working
- [x] Settings UI for editing templates
- [x] Multilingual support (ID/EN)
- [x] Error handling (missing placeholders)
- [x] Testing done
- [x] Documentation complete

## 📚 Related Documentation

- [RECEIPT_PLACEHOLDER_FIX.md](../FIXES/RECEIPT_PLACEHOLDER_FIX.md) - Fix details
- [RECEIPT_FLOW.md](../ARCHITECTURE/RECEIPT_FLOW.md) - Technical flow
- [GUIDES/RECEIPT_TEMPLATE_GUIDE.md](../GUIDES/RECEIPT_TEMPLATE_GUIDE.md) - User guide
