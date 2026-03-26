# 📋 Transaction Approval System - Configuration Guide

**For**: Manual control over which transactions to process  
**Status**: Ready to enable  
**Complexity**: LOW - Just flip a flag

---

## Quick Start

### Option A: Auto-Process Everything (Current Default)
```javascript
// app.js
const PendingTransactionChecker = require('./src/services/PendingTransactionChecker');
PendingTransactionChecker.REQUIRE_APPROVAL = false;  // Process automatically
PendingTransactionChecker.start();
```

**Result**: 
- All transactions process automatically
- Audit database records what was processed
- No manual intervention needed
- ✅ Fixes the duplicate bug
- ✅ Provides audit trail

---

### Option B: Manual Approval Required (Strict Mode)
```javascript
// app.js
const PendingTransactionChecker = require('./src/services/PendingTransactionChecker');
PendingTransactionChecker.REQUIRE_APPROVAL = true;  // Require manual approval
PendingTransactionChecker.start();
```

**Result**:
- New transactions marked 'pending_audit'
- Skipped until you manually approve
- More control, safer, but requires manual action
- ✅ Prevents processing suspicious transactions

---

## How To Approve/Reject Transactions

### Approve a Transaction
```javascript
const TransactionAudit = require('./src/models/TransactionAudit');

// For example, from a webhook or admin button:
TransactionAudit.approve(
    'REF_LUNASI_1770481721767_hcr6j9bfe',
    'staff@admin.com',
    'Verified - SMS received'
);

// Result: [AUDIT] ✓ Approved: REF_LUNASI_1770481721767_hcr6j9bfe
// Next cycle: Transaction will be processed
```

### Reject a Transaction
```javascript
// If something looks suspicious:
TransactionAudit.reject(
    'REF_LUNASI_1770481721767_hcr6j9bfe',
    'fraud-detector@bot.com',
    'Duplicate topup detected in 5 minutes'
);

// Result: [AUDIT] ✓ Rejected: REF_LUNASI_1770481721767_hcr6j9bfe
// Next cycle: Transaction will be SKIPPED
```

---

## Check Status

```javascript
const TransactionAudit = require('./src/models/TransactionAudit');

// Check single transaction
const status = TransactionAudit.getStatus('REF_123456');
// Returns: 'approved' | 'rejected' | 'pending_audit' | null

if (TransactionAudit.isApproved('REF_123456')) {
    // Safe to process
}

// Get full details including history
const details = TransactionAudit.getDetails('REF_123456');
console.log(details);
// {
//   ref_id: 'REF_123456',
//   audit_status: 'approved',
//   approved_at: 1770481868000,
//   approved_by: 'admin@example.com',
//   approval_reason: 'Verified via support',
//   history: [
//     { action: 'pending_audit', timestamp: ..., ... },
//     { action: 'approved', timestamp: ..., by: 'admin@example.com', ... }
//   ]
// }
```

---

## View Pending Audit List

```javascript
const TransactionAudit = require('./src/models/TransactionAudit');

// Get all pending audit transactions
const pending = TransactionAudit.getByStatus('pending_audit');

for (const trans of pending) {
    console.log(`${trans.ref_id}: Awaiting approval`);
}
```

---

## Example: Simple Approval Endpoint

```javascript
// routes/admin.js
router.post('/api/audit/approve/:ref_id', authenticate, async (req, res) => {
    const { ref_id } = req.params;
    const { reason } = req.body;
    const admin_email = req.user.email;
    
    const TransactionAudit = require('../src/models/TransactionAudit');
    
    const success = TransactionAudit.approve(
        ref_id,
        admin_email,
        reason || 'Manually approved by admin'
    );
    
    if (success) {
        res.json({ status: 'approved', message: 'Transaction approved' });
    } else {
        res.status(400).json({ error: 'Cannot approve (not found?)' });
    }
});

router.post('/api/audit/reject/:ref_id', authenticate, async (req, res) => {
    const { ref_id } = req.params;
    const { reason } = req.body;
    const admin_email = req.user.email;
    
    const TransactionAudit = require('../src/models/TransactionAudit');
    
    const success = TransactionAudit.reject(
        ref_id,
        admin_email,
        reason || 'Manually rejected by admin'
    );
    
    if (success) {
        res.json({ status: 'rejected', message: 'Transaction rejected' });
    } else {
        res.status(400).json({ error: 'Cannot reject (not found?)' });
    }
});
```

---

## Scenarios

### Scenario 1: Customer Says "I Didn't Get Diamonds"
1. Check if transaction is in audit: `TransactionAudit.getDetails(ref_id)`
2. Check tracker: Did it process? `OrderStatusTracker.getDetails(ref_id)`
3. If status = 'failed': Tell customer the diamond top-up failed
4. If status = 'pending_audit': Approve it manually
5. Inventory will update next cycle (60 seconds)

### Scenario 2: Fraud Detection (Many topups from 1 account in 1 min)
1. Detect pattern in TopupHistory
2. Reject suspicious transactions: `TransactionAudit.reject(ref_id, 'fraud@bot', 'Rate limit - 10 topups/min')`
3. They'll be skipped
4. Alert admin to investigate

### Scenario 3: API Errors from Digiflazz
1. If checkTransactionStatus() fails: Status stays "pending"
2. Marked as pending_audit (needs manual intervention)
3. Admin gets notified, checks manually, approves/rejects

---

## Database Location

### Auto-tracking (always enabled)
- **File**: `database/core/transaction_audit.json`
- **What**: Records of what was approved/rejected/pending
- **Auto-populated**: As transactions process

### Order tracking (for duplicates)
- **File**: `database/core/order_status_tracker.json`
- **What**: Which transactions already processed
- **Prevents**: Duplicate inventory updates

### History (original data)
- **File**: `database/analytics/topupHistory.json`
- **What**: Raw transaction records
- **Status tracking**: pendingchanges are recorded here

---

## Backup & Disaster Recovery

```javascript
// Backup audit data
const fs = require('fs');
const auditData = require('./database/core/transaction_audit.json');
fs.writeFileSync(
    `./database/backups/audit_${Date.now()}.json`,
    JSON.stringify(auditData, null, 2)
);

// Reset if needed
const TransactionAudit = require('./src/models/TransactionAudit');
TransactionAudit.reset(true);  // ⚠️ DANGEROUS - deletes all audit data
```

---

## Monitoring

```javascript
// Check health
const TransactionAudit = require('./src/models/TransactionAudit');
const allAudits = TransactionAudit.getAll();

console.log(`Total audited: ${allAudits.length}`);
console.log(`Approved: ${allAudits.filter(a => a.audit_status === 'approved').length}`);
console.log(`Rejected: ${allAudits.filter(a => a.audit_status === 'rejected').length}`);
console.log(`Pending: ${allAudits.filter(a => a.audit_status === 'pending_audit').length}`);
```

---

## Summary

| Need | Solution | Command |
|------|----------|---------|
| Approve transaction | `TransactionAudit.approve()` | Enable next-cycle processing |
| Reject transaction | `TransactionAudit.reject()` | Skip permanently |
| Check status | `TransactionAudit.getStatus()` | 'approved'\|'rejected'\|'pending_audit' |
| View pending | `TransactionAudit.getByStatus('pending_audit')` | List awaiting approval |
| Full history | `TransactionAudit.getDetails()` | Timeline of changes |

**Default**: Auto-process, but track everything  
**Optional**: Require manual approval with `REQUIRE_APPROVAL = true`  
**Safety**: All decisions recorded in `transaction_audit.json`

---

**Status**: ✅ Ready to use  
**Tested**: YES (test-duplicate-fix.js)  
**Backward Compatible**: YES (default auto-processes like before but with audit trail)
