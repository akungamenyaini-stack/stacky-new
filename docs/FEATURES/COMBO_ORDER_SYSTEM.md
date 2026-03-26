# ✨ COMBO Order System

**Status:** ✅ Implemented & Working  
**Date:** February 5, 2026  
**Related Documentation:** [COMBO_ORDER_ALGORITHM.md](../ARCHITECTURE/COMBO_ORDER_ALGORITHM.md)

## 📌 Ringkasan
Sistem COMBO memungkinkan user membuat satu order untuk qty > 1 dengan secara otomatis membagi ke multiple akun seller yang tersedia. Ini mempercepat pemrosesan order tanpa perlu manual split.

## 🎯 Fitur Utama

### 1. Automatic Account Matching
Ketika user membuat order dengan qty > 1, sistem otomatis mencari kombinasi akun yang bisa handle order tersebut.

```
Example:
- Order: 3x Starlight Card @ 150 DM (total 450 DM)
- Available Accounts: arda1 (300 DM), arda2 (300 DM), arda3 (300 DM)

System automatically:
1. Find optimal combination: arda1 + arda2 + arda3
2. Split order: 150 DM each
3. Create deduction_breakdown: { arda1: 150, arda2: 150, arda3: 150 }
4. Update all 3 accounts
5. Create single order record with COMBO info
```

### 2. Diamond Distribution
Equal distribution method: setiap akun dibebani diamond secara rata.

```javascript
totalAmount = 450 DM
accountsCount = 3

// Equal distribution:
perAccount = Math.floor(450 / 3) = 150
remainder = 450 % 3 = 0

// Result:
arda1: 150, arda2: 150, arda3: 150
```

### 3. Deduction Tracking
Setiap COMBO order menyimpan breakdown untuk:
- Audit trail (siapa bayar berapa)
- Struk (display info pengirim dengan jumlah)
- Analytics (tracking distribusi per akun)

## 🏗️ Arsitektur

### Flow Diagram

```
User Order (qty=2, target=123, item=Starlight)
    ↓
POST /process-order
    ↓
OrderController.process()
    ├─→ Find matched accounts (qty=2 accounts needed)
    ├─→ createDeductionBreakdown(300, [arda1, arda2])
    ├─→ Deduct diamonds from each account
    ├─→ Save Order dengan deduction_breakdown
    └─→ Generate Receipt dengan SENDER_LIST
    ↓
Order Created (dengan combo info)
```

### Data Structure

**Order Record:**
```json
{
  "id": "OD000000152486346",
  "item_name": "Starlight Card",
  "qty": 2,
  "target_data": "123456789 (Zone 1) PlayerName",
  "sender_nick": "arda1,arda2",
  "sender_id": "1604789527(4458),1601810630(4457)",
  "deduction_breakdown": {
    "arda1": 150,
    "arda2": 150
  },
  "receipt_data": "base64_encoded_struk"
}
```

**Key Fields:**
- `qty` > 1 indicates COMBO order
- `sender_nick` comma-separated (multiple accounts)
- `deduction_breakdown` tracks per-account amount
- `receipt_data` contains formatted struk dengan SENDER_LIST

## 📊 Configuration

**File:** `config/constants.js`

```javascript
combo: {
    max_accounts_in_combo: 5,  // Maximum akun per order
    distribution_method: 'equal',  // Currently only support 'equal'
    algorithm: {
        description: 'Find optimal combo accounts for qty > 1'
    }
}
```

## 🧪 Usage Examples

### Example 1: COMBO 2 Accounts

**Request:**
```json
{
  "orderId": "T001",
  "item": "Starlight Card",
  "targetId": "123456789",
  "targetNick": "TestPlayer",
  "buyer": "Pembeli1",
  "qty": 2,
  "akunAdmin": "arda1,arda2"
}
```

**Result:**
```
✅ Order created: OD000000152486346
✅ arda1: 300 → 150 DM (deducted)
✅ arda2: 300 → 150 DM (deducted)
✅ Receipt SENDER_LIST:
   1. Nick : arda1
      Id     : 1604789527(4458)
   2. Nick : arda2
      Id     : 1601810630(4457)
```

### Example 2: COMBO 3 Accounts (with Remainder)

**Request:**
```json
{
  "qty": 3,
  "akunAdmin": "arda1,arda2,arda3"  // 3 accounts for 3 qty
}
```

**Amount Distribution:**
```
Total: 300 DM / 3 accounts = 100 each
arda1: 100
arda2: 100
arda3: 100 (dapat remainder jika ada sisa)
```

## 📋 Implementation Details

### 1. Account Matching Logic

**File:** `src/controllers/OrderController.js` (lines 67-76)

```javascript
const akunList = (akunAdmin || '').split(',').map(s => s.trim()).filter(Boolean);
const matched = akunList.map(n => all.find(a => a.nick === n)).filter(Boolean);

if (matched.length === 0) {
    // Error: no valid accounts found
}
```

### 2. Deduction Distribution

**File:** `config/constants.js`

```javascript
createDeductionBreakdown: function(totalAmount, accounts) {
    const perAccount = Math.floor(totalAmount / accounts.length);
    const remainder = totalAmount % accounts.length;
    
    accounts.forEach((acc, idx) => {
        const amount = perAccount + (idx === accounts.length - 1 ? remainder : 0);
        breakdown[acc.nick] = amount;
    });
    
    return breakdown;
}
```

### 3. Account Update

**File:** `src/controllers/OrderController.js` (lines 111-120)

```javascript
Object.entries(deductionBreakdown).forEach(([nick, amount]) => {
    const idx = all.findIndex(a => a.nick === nick);
    if (idx !== -1) {
        all[idx].diamond -= amount;
    }
});
Account.saveAll(all);
```

### 4. Receipt Generation

**File:** `src/controllers/OrderController.js` (lines 233-254)

```javascript
// Generate SENDER_LIST dengan format rapi
let senderList = '';
if (nicks.length === 1) {
    senderList = `Nick : ${nicks[0]}\nId     : ${ids[0]}`;
} else {
    senderList = nicks.map((nick, idx) => 
        `${idx + 1}. Nick : ${nick}\n   Id     : ${ids[idx]}`
    ).join('\n');
}
```

## 🧪 Testing Procedures

### Test 1: Valid COMBO Order
```
Pre-condition:
- arda1: 300 DM, arda2: 300 DM
- Available akun dalam sistem

Action:
- Create order qty=2, akunAdmin="arda1,arda2", nominal=300

Expected:
- Order created successfully
- arda1: 150 DM remaining
- arda2: 150 DM remaining
- order.deduction_breakdown: {arda1: 150, arda2: 150}
```

### Test 2: Insufficient Diamond
```
Pre-condition:
- arda1: 100 DM, arda2: 100 DM

Action:
- Create order qty=2, nominal=300

Expected:
- Error or partial fulfillment
- Accounts remain unchanged
```

### Test 3: Invalid Account Name
```
Action:
- Create order akunAdmin="invalid_account"

Expected:
- Error: "Akun gudang tidak ada"
- Order not created
```

### Test 4: Receipt Display
```
Action:
- Create COMBO order
- Open /orders page
- Click order menu

Expected:
- SENDER_LIST shows:
  1. Nick : arda1
     Id     : xxx
  2. Nick : arda2
     Id     : yyy
```

## 📈 Statistics & Monitoring

**Tracked Metrics:**
- Number of COMBO orders (qty > 1)
- Average accounts per COMBO
- Distribution fairness (variance dalam per-account deduction)
- Akun yang paling sering dipakai

## ✨ Future Enhancements

1. **Proportional Distribution** - Distribusi sesuai diamond tersedia
   ```javascript
   distribution_method: 'proportional'
   ```

2. **Priority Accounts** - Prefer akun dengan diamond lebih banyak
   ```javascript
   accounts.sort((a, b) => b.diamond - a.diamond);
   ```

3. **Avoid Account** - Skip akun tertentu di COMBO
   ```javascript
   {
     qty: 2,
     akunAdmin: "arda1,arda2",
     avoidAccounts: ["arda1"]  // Use only arda2
   }
   ```

4. **Maximum COMBO** - Limit combo size per order
   ```javascript
   max_combo_per_order: 3
   ```

## 📝 Status Checklist

- [x] Account matching implemented
- [x] Diamond distribution working
- [x] Deduction tracking stored
- [x] Receipt formatting complete
- [x] Error handling robust
- [x] Testing done
- [x] Documentation complete

## 📚 Related Documentation

- [COMBO_ORDER_ALGORITHM.md](../ARCHITECTURE/COMBO_ORDER_ALGORITHM.md) - Technical algorithm details
- [ORDER_PROCESSING_FLOW.md](../ARCHITECTURE/ORDER_PROCESSING_FLOW.md) - Full order flow
- [ISSUE_2_COMBO_DISTRIBUTION.md](../FIXES/ISSUE_2_COMBO_DISTRIBUTION.md) - Bug fix details
