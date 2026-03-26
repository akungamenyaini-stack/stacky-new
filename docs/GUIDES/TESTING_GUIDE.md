# Cashier & Orders Module - Complete Testing Guide

## Test Environment Setup

### Prerequisites
- [ ] Node.js server running
- [ ] Database files accessible (database/core/accounts.json, database/core/orders.json)
- [ ] All controllers loaded (Account, Order, OrderController, etc.)
- [ ] Logs accessible (database/core/logs.json)

### Test Accounts Setup
Create test accounts in database/core/accounts.json:

```json
{
    "accounts": [
        {
            "id": "acc_test_1",
            "nick": "TEST_ACC_1",
            "game_id": "1000001",
            "zone": "S1",
            "diamond": 400,
            "wdp_days": 10
        },
        {
            "id": "acc_test_2", 
            "nick": "TEST_ACC_2",
            "game_id": "1000002",
            "zone": "S1",
            "diamond": 300,
            "wdp_days": 5
        },
        {
            "id": "acc_test_3",
            "nick": "TEST_ACC_3",
            "game_id": "1000003",
            "zone": "S1",
            "diamond": 150,
            "wdp_days": 0
        }
    ]
}
```

---

## Test Suite 1: Issue #2 - COMBO Deduction Distribution

### Test 1.1: Single Account Order
**Purpose**: Verify baseline - single account gets full deduction

**Steps**:
1. Go to /cashier
2. Create order:
   - Item: "Starlight Card (7 Hari)"
   - Qty: 1
   - Target: "1000001 S1 TestUser"
   - Select Account: "TEST_ACC_1"
   - Price: 300 DM (default)
3. Submit form → /process-order

**Expected Results**:
- [ ] Order created successfully with status "PENDING"
- [ ] TEST_ACC_1 diamond reduced from 400 to 100 (400 - 300)
- [ ] Order JSON shows `deduction_breakdown: { "TEST_ACC_1": 300 }`
- [ ] No error message displayed

**Verification Steps**:
```bash
# Check order in database/core/orders.json
# Should see:
{
    "id": "order_xxxxx",
    "deduction_breakdown": {
        "TEST_ACC_1": 300
    },
    "status": "PENDING"
}

# Check account in database/core/accounts.json
# TEST_ACC_1.diamond should be 100
```

---

### Test 1.2: COMBO Order - Multiple Accounts
**Purpose**: Verify COMBO distribution splits deduction correctly

**Steps**:
1. Go to /cashier
2. Create order:
   - Item: "Starlight Card (7 Hari)"
   - Qty: 2
   - Target: "1000001 S1 TestUser"
   - Select Account: "TEST_ACC_1,TEST_ACC_2" (or use COMBO dropdown)
   - Price: 300 DM (default)
3. Submit form → /process-order

**Expected Results**:
- [ ] Order created with qty=2 and status "PENDING"
- [ ] Deduction distributed:
  - TEST_ACC_1: 300 DM (400 → 100)
  - TEST_ACC_2: 300 DM (300 → 0)
- [ ] Order JSON shows breakdown: `{ "TEST_ACC_1": 300, "TEST_ACC_2": 300 }`
- [ ] Total deduction = 600 DM across 2 accounts

**Verification Steps**:
```bash
# Check order deduction_breakdown
grep -A 5 "deduction_breakdown" database/core/orders.json
# Should show: "TEST_ACC_1": 300, "TEST_ACC_2": 300

# Check both accounts reduced
# TEST_ACC_1.diamond: 100 (was 400)
# TEST_ACC_2.diamond: 0 (was 300)
```

---

### Test 1.3: COMBO Order - Three Accounts Proportional
**Purpose**: Verify equal distribution across 3 accounts

**Prerequisites**:
- Reset TEST_ACC_1 to 400, TEST_ACC_2 to 300, TEST_ACC_3 to 200 DM

**Steps**:
1. Go to /cashier
2. Create order:
   - Item: "Starlight Card (7 Hari)"
   - Qty: 3
   - Target: "1000001 S1 TestUser"
   - Select Account: "TEST_ACC_1,TEST_ACC_2,TEST_ACC_3"
   - Price: 300 DM
3. Submit form → /process-order

**Expected Results**:
- [ ] Order qty=3, status="PENDING"
- [ ] Each account deducted 300 DM:
  - TEST_ACC_1: 400 → 100
  - TEST_ACC_2: 300 → 0
  - TEST_ACC_3: 200 → -100 (should still work, overdrawn OK)
- [ ] Deduction breakdown shows all 3: `{ "TEST_ACC_1": 300, "TEST_ACC_2": 300, "TEST_ACC_3": 300 }`

**Verification Steps**:
```bash
# Check all three accounts in deduction_breakdown
jq '.active[0].deduction_breakdown' database/core/orders.json
# Should show exactly 3 entries

# Verify totals match
# Sum of all deductions should equal qty * 300
```

---

### Test 1.4: Cancel Order - Verify Refund Distribution
**Purpose**: Verify refunds go back to correct accounts from deduction breakdown

**Steps**:
1. Create a COMBO order (Test 1.2)
   - Initial state: TEST_ACC_1=100, TEST_ACC_2=0
2. Go to /orders → find the order
3. Click "Batalkan" (Cancel)
4. Submit cancel form

**Expected Results**:
- [ ] Order moved to history with status "CANCELLED"
- [ ] Refunds distributed correctly using breakdown:
  - TEST_ACC_1: 100 + 300 = 400 (restored)
  - TEST_ACC_2: 0 + 300 = 300 (restored)
- [ ] Both accounts back to original values

**Verification Steps**:
```bash
# Check order in history
jq '.history[] | select(.id=="<orderId>")' database/core/orders.json
# Should show status: "CANCELLED"

# Verify accounts refunded
# TEST_ACC_1.diamond: 400
# TEST_ACC_2.diamond: 300
```

---

### Test 1.5: Finish Order - Verify Deduction Stays
**Purpose**: Verify deduction persists after order finalization

**Steps**:
1. Create order with COMBO (Test 1.2)
   - State after order: TEST_ACC_1=100, TEST_ACC_2=0
2. Go to /orders → find order
3. Click "Selesaikan" (Finish)
4. Submit finish form

**Expected Results**:
- [ ] Order moved to history with status "DONE"
- [ ] Account diamond values unchanged:
  - TEST_ACC_1: 100 (deduction stays)
  - TEST_ACC_2: 0 (deduction stays)
- [ ] Deduction breakdown preserved in history
- [ ] Receipt generated

**Verification Steps**:
```bash
# Check order in history
jq '.history[] | select(.status=="DONE")' database/core/orders.json
# Should show deduction_breakdown and DONE status

# Verify accounts unchanged
# TEST_ACC_1.diamond: 100
# TEST_ACC_2.diamond: 0
```

---

## Test Suite 2: Issue #3 - Error Handling

### Test 2.1: Invalid Account Name
**Purpose**: Verify error when non-existent account selected

**Steps**:
1. Go to /cashier
2. Create order:
   - Item: "Starlight Card (7 Hari)"
   - Qty: 1
   - Target: "1000001 S1 TestUser"
   - Select Account: "NONEXISTENT_ACC"
   - Price: 300 DM
3. Submit form → /process-order

**Expected Results**:
- [ ] **NOT** silent redirect
- [ ] Error page shown with clear message:
  - Title: "Akun Gudang Tidak Ditemukan"
  - Message: "Akun gudang \"NONEXISTENT_ACC\" tidak ada dalam sistem."
  - Suggestion: "Periksa ejaan nama akun dan coba lagi."
  - Available accounts listed
- [ ] Back button to /cashier available
- [ ] No order created
- [ ] No account deducted

**Verification Steps**:
```bash
# Check logs for error
grep "ORDER_ERROR_NO_ACCOUNT" database/core/logs.json

# Verify no order created
wc -l database/core/orders.json
# Should have same count as before

# Verify accounts unchanged
jq '.[] | .diamond' database/core/accounts.json
# All should have original values
```

---

### Test 2.2: Empty Account Field
**Purpose**: Verify error handling for empty input

**Steps**:
1. Go to /cashier
2. Create order:
   - Item: "Starlight Card (7 Hari)"
   - Qty: 1
   - Target: "1000001 S1 TestUser"
   - Select Account: "" (empty)
   - Price: 300 DM
3. Submit form → /process-order

**Expected Results**:
- [ ] Error shown (either validation error or "Account not found")
- [ ] User guided to select valid account
- [ ] No order created

---

### Test 2.3: Order.js Error Handling - Simulated DB Failure
**Purpose**: Verify Order.js gracefully handles I/O errors

**Steps**:
1. Make database/core/orders.json read-only
2. Create order:
   - Item: "Starlight Card (7 Hari)"
   - Qty: 1
   - Target: "1000001 S1 TestUser"
   - Select Account: "TEST_ACC_1"
3. Submit form

**Expected Results**:
- [ ] Error logged: "ORDER_WRITE_ERROR" in logs
- [ ] User sees error message (not crash)
- [ ] Server continues running

**Cleanup**:
```bash
# Restore write permissions
chmod 644 database/core/orders.json
```

---

### Test 2.4: Server Restart - Data Integrity
**Purpose**: Verify data integrity after error handling

**Steps**:
1. Create successful order (Test 1.1)
2. Verify order and account state correct
3. Restart Node.js server
4. Go to /orders and verify order still there
5. Go to /dashboard and verify account state preserved

**Expected Results**:
- [ ] Order still in database after restart
- [ ] Account diamond value preserved
- [ ] No data corruption

---

## Test Suite 3: Issue #5 - WDP Config

### Test 3.1: Verify gameConfig Passed to Frontend
**Purpose**: Verify backend sends gameConfig to view

**Steps**:
1. Go to /cashier
2. Right-click → Inspect → Console
3. Type: `console.log(gameConfig)`
4. Should see config object

**Expected Results**:
- [ ] gameConfig object visible in console
- [ ] Contains: `gameConfig.limits.wdp_daily_reward = 20`
- [ ] Contains: `gameConfig.limits.cap_potential = 140`
- [ ] Contains: `gameConfig.limits.target_dm = 300`

**Console Check**:
```javascript
// In browser console at /cashier:
gameConfig
// Should show:
{
    limits: {
        wdp_daily_reward: 20,
        cap_potential: 140,
        target_dm: 300
    }
}
```

---

### Test 3.2: WDP Potential Calculation - Frontend
**Purpose**: Verify frontend uses config WDP value

**Steps**:
1. Go to /cashier
2. Account shown:
   - "TEST_ACC_1 (wdp_days: 10)"
   - Should show: "Potential: 200 DM" (10 * 20)

**Expected Results**:
- [ ] Potential calculated as: `wdp_days * gameConfig.limits.wdp_daily_reward`
- [ ] For TEST_ACC_1 (10 days): Shows 200 DM potential
- [ ] For TEST_ACC_2 (5 days): Shows 100 DM potential
- [ ] For TEST_ACC_3 (0 days): Shows 0 DM potential

---

### Test 3.3: COMBO Account Filtering - Uses Config Value
**Purpose**: Verify COMBO filtering uses gameConfig WDP value

**Steps**:
1. Go to /cashier
2. Set Qty: 2
3. Click COMBO dropdown (if available)
4. Should show accounts with potential ≥ 300 DM

**Expected Results**:
- [ ] Filtering uses `gameConfig.limits.wdp_daily_reward` (20)
- [ ] Only TEST_ACC_1 shown (10 * 20 = 200 DM potential, total = 600 ≥ 300 ✓)
- [ ] TEST_ACC_2 shown (5 * 20 = 100 DM potential, total = 400 ≥ 300 ✓)
- [ ] TEST_ACC_3 not shown (0 * 20 = 0 DM potential, total = 150 < 300 ✗)

---

### Test 3.4: Change Config Value
**Purpose**: Verify changing config updates frontend

**Steps**:
1. Edit config/game.js:
   - Change: `wdpDailyReward: 20` → `wdpDailyReward: 25`
2. Restart Node.js server
3. Go to /cashier
4. Check account potential values

**Expected Results**:
- [ ] Frontend now uses 25 instead of 20
- [ ] TEST_ACC_1 potential: 250 DM (10 * 25)
- [ ] TEST_ACC_2 potential: 125 DM (5 * 25)
- [ ] COMBO filtering updated with new value
- [ ] Account.js backend also uses 25 (verify in Account model)

**Verification**:
```bash
# Check that Account.js uses updated value
node -e "const acc = require('./src/models/Account'); console.log(acc.calculatePotential({wdp_days: 10}))"
# Should show: {real: X, potential: 250, potential_capped: 140}
```

---

### Test 3.5: Fallback to Default Value
**Purpose**: Verify fallback if config not passed

**Steps**:
1. Modify OrderController cashier() to NOT pass gameConfig
2. Go to /cashier
3. Check account potential in browser

**Expected Results**:
- [ ] Still works (fallback to 20)
- [ ] Account potential: 200 DM for 10-day account
- [ ] No console errors
- [ ] Frontend shows safe default value

---

## Test Suite 4: Integration Tests

### Test 4.1: Full Order Lifecycle - Single Account
**Purpose**: Verify complete flow for single account

**Steps**:
1. Reset TEST_ACC_1 to 400 DM
2. Go to /cashier
3. Create order (qty=1, TEST_ACC_1)
4. Verify deduction: 400 → 100
5. Go to /orders
6. Click "Selesaikan" (Finish)
7. Verify in history with DONE status
8. Verify TEST_ACC_1 still has 100 DM

**Expected Results**:
- [ ] All steps succeed
- [ ] Deduction preserved
- [ ] No errors
- [ ] Account state consistent

---

### Test 4.2: Full Order Lifecycle - COMBO with Refund
**Purpose**: Verify complete flow with COMBO and refund

**Steps**:
1. Reset: TEST_ACC_1=400, TEST_ACC_2=300
2. Go to /cashier
3. Create COMBO order (qty=2)
   - Deduction: ACC_1=100, ACC_2=0
4. Go to /orders
5. Click "Batalkan" (Cancel)
6. Verify refund:
   - ACC_1: 100 + 300 = 400 ✓
   - ACC_2: 0 + 300 = 300 ✓
7. Verify order in history with CANCELLED status

**Expected Results**:
- [ ] All steps succeed
- [ ] Deduction distributed correctly
- [ ] Refund reversed correctly using breakdown
- [ ] Order history accurate

---

### Test 4.3: Error Recovery
**Purpose**: Verify system recovers from errors

**Steps**:
1. Try order with invalid account (error)
2. Verify error page shows
3. Click back button
4. Create valid order
5. Verify valid order succeeds

**Expected Results**:
- [ ] Error doesn't break system
- [ ] Can recover and proceed normally
- [ ] No leftover data from failed attempt

---

## Test Suite 5: Edge Cases

### Test 5.1: Account Going Negative
**Purpose**: Verify system allows negative diamond (overdrawn account)

**Steps**:
1. Set TEST_ACC_3 to 150 DM
2. Create order deducting 300 DM from TEST_ACC_3
3. Verify diamond = -150

**Expected Results**:
- [ ] Order succeeds
- [ ] Diamond goes to -150
- [ ] No validation error

---

### Test 5.2: Zero WDP Days
**Purpose**: Verify accounts with 0 WDP days handled correctly

**Steps**:
1. Use TEST_ACC_3 (wdp_days: 0)
2. Check potential: 0 * 20 = 0
3. Total asset: 150 + 0 = 150 DM
4. Try order for 300 DM

**Expected Results**:
- [ ] Account doesn't qualify for single order
- [ ] But qualifies if in COMBO with other accounts
- [ ] Filtering works correctly

---

### Test 5.3: Large Qty Order
**Purpose**: Verify large quantity orders work

**Steps**:
1. Create order with qty=10
2. Needs 10 * 300 = 3000 DM total
3. System finds 10 qualifying accounts
4. Distributes 300 DM each

**Expected Results**:
- [ ] All 10 accounts deducted 300 DM each
- [ ] Breakdown shows all 10
- [ ] Total deduction = 3000 DM

---

### Test 5.4: Duplicate Account in Selection
**Purpose**: Verify duplicate accounts handled

**Steps**:
1. Try to select "TEST_ACC_1,TEST_ACC_1" (same account twice)
2. System should treat as single account

**Expected Results**:
- [ ] Either rejected or deduplicated
- [ ] No double-deduction

---

## Test Suite 6: Regression Tests

### Test 6.1: Existing Orders Still Load
**Purpose**: Verify old orders (without deduction_breakdown) still work

**Steps**:
1. Add old order format (no deduction_breakdown field) to database
2. Go to /orders
3. Try to cancel order

**Expected Results**:
- [ ] Order loads without error
- [ ] Cancel uses fallback: `{ [executor]: nominal }`
- [ ] Refunds work correctly

---

### Test 6.2: Account.js Still Uses Config
**Purpose**: Verify Account.calculatePotential still works

**Steps**:
1. Call Account.calculatePotential(accountWithWdpDays)
2. Should use gameConfig.limits.wdp_daily_reward

**Expected Results**:
- [ ] Returns: `{ real: diamond, potential: diamond + (wdp_days * 20), potential_capped: Math.min(..., 140) }`

---

## Automated Test Script

Save as `test-all-fixes.sh`:

```bash
#!/bin/bash

echo "🧪 Testing Issue #2 - COMBO Distribution"
npm test -- --grep "Issue.2"

echo "🧪 Testing Issue #3 - Error Handling"
npm test -- --grep "Issue.3"

echo "🧪 Testing Issue #5 - WDP Config"
npm test -- --grep "Issue.5"

echo "🧪 Integration Tests"
npm test -- --grep "integration"

echo "✅ All tests completed!"
```

---

## Debugging Checklist

If tests fail, check:

- [ ] Database files exist and readable
- [ ] Account model returns correct data
- [ ] gameConfig has correct values
- [ ] Order model has error handling
- [ ] Frontend receives gameConfig in view
- [ ] No console errors in browser
- [ ] Logs showing errors (if expected)
- [ ] File permissions correct (orders.json writable)

---

## Success Criteria

✅ All tests pass when:
- Single account orders deduct from 1 account
- COMBO orders distribute across multiple accounts
- Refunds use deduction breakdown to restore correctly
- Invalid accounts show error (not silent redirect)
- Frontend uses gameConfig for WDP calculation
- Changing config updates behavior immediately
- Error handling prevents crashes and data corruption
- Old orders still work (backward compatibility)

---

**Status**: Ready for testing
**Estimated Time**: 2-3 hours
**Test Environment**: Development/Staging
