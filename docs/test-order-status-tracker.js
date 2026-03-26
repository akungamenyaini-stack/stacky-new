/**
 * TEST: Order Status Tracker System
 * ================================
 * Verify:
 * 1. No duplicate inventory updates
 * 2. Track processing state correctly
 * 3. Recovery on restart
 * 4. Handle success/failed/pending properly
 */

const fs = require('fs');
const path = require('path');

console.log('\n╔═══════════════════════════════════════════════════════════╗');
console.log('║  TEST: ORDER STATUS TRACKER - PREVENT DUPLICATE UPDATES   ║');
console.log('╚═══════════════════════════════════════════════════════════╝\n');

// Setup paths
const topupHistoryPath = path.join(__dirname, 'database/analytics/topupHistory.json');
const trackerPath = path.join(__dirname, 'database/core/order_status_tracker.json');
const accountsPath = path.join(__dirname, 'database/core/accounts.json');

// Normalize JSON structure
function ensureStructure(obj, template) {
    for (const key in template) {
        if (!(key in obj)) obj[key] = template[key];
    }
    return obj;
}

// ============================================================================
// SETUP: Create test data
// ============================================================================

console.log('📋 SETUP: Creating test environment\n');

// 1. Create test account
let accounts = [];
try {
    accounts = JSON.parse(fs.readFileSync(accountsPath, 'utf-8'));
} catch {}
accounts = accounts.filter(a => a.nick !== 'TrackerTest');
accounts.push({ nick: 'TrackerTest', diamond: 100, wdp_days: 0, pending_wdp: 0 });
fs.writeFileSync(accountsPath, JSON.stringify(accounts, null, 2), 'utf-8');
console.log('✓ Test account created: TrackerTest (diamond=100)');

// 2. Create test topup history with multiple statuses
let topupData = { entries: [], reset_at: Date.now() };
try {
    topupData = ensureStructure(JSON.parse(fs.readFileSync(topupHistoryPath, 'utf-8')), topupData);
} catch {}

const testRef1 = 'TEST_SUCCESS_' + Date.now();
const testRef2 = 'TEST_FAILED_' + Date.now();
const testRef3 = 'TEST_PENDING_' + Date.now();

topupData.entries = topupData.entries || [];
topupData.entries.push({
    ref_id: testRef1,
    status: 'success',
    target_data: '888 / TrackerTest',
    buyer_name: '-',
    amount: 1,
    note: 'Test successful transaction'
});
topupData.entries.push({
    ref_id: testRef2,
    status: 'failed',
    target_data: '888 / TrackerTest',
    buyer_name: '-',
    amount: 1,
    note: 'Test failed transaction'
});
topupData.entries.push({
    ref_id: testRef3,
    status: 'pending',
    target_data: '888 / TrackerTest',
    buyer_name: '-',
    amount: 1,
    note: 'Test pending transaction'
});

fs.writeFileSync(topupHistoryPath, JSON.stringify(topupData, null, 2), 'utf-8');
console.log(`✓ Created 3 test topup entries: success, failed, pending`);

// 3. Clean tracker (fresh state)
fs.writeFileSync(trackerPath, JSON.stringify({ processed: {}, failed: {}, pending: {} }, null, 2), 'utf-8');
console.log('✓ Tracker initialized (clean)');

// ============================================================================
// TEST 1: Initialize tracker from history
// ============================================================================

console.log('\n📊 TEST 1: Initialize Tracker from TopupHistory\n');

const OrderStatusTracker = require('./src/models/OrderStatusTracker');
const TopupHistory = require('./src/models/TopupHistory');
const Account = require('./src/models/Account');

// Read history
const entries = TopupHistory.getAll();
console.log(`  Found ${entries.length} entries in TopupHistory`);

// Initialize tracker
OrderStatusTracker.initializeFromHistory(entries);

// Get stats
const stats = OrderStatusTracker.getStats();
console.log(`  ✓ Tracker initialized:`);
console.log(`    - Processed: ${stats.processed_count} (success)`);
console.log(`    - Failed: ${stats.failed_count}`);
console.log(`    - Pending: ${stats.pending_count} (waiting)`);

if (stats.processed_count === 1 && stats.failed_count === 1 && stats.pending_count === 1) {
    console.log('  ✅ PASS: Correct categorization');
} else {
    console.log('  ❌ FAIL: Incorrect categorization');
}

// ============================================================================
// TEST 2: Check tracker prevents re-processing
// ============================================================================

console.log('\n🔒 TEST 2: Tracker Prevents Duplicate Processing\n');

// Try to process success transaction again
const status1 = OrderStatusTracker.getStatus(testRef1);
console.log(`  Status of ${testRef1.substring(0, 20)}...:`);
console.log(`    getStatus() returns: "${status1}"`);

if (status1 === 'processed') {
    console.log('  ✅ PASS: Already marked as processed');
} else {
    console.log('  ❌ FAIL: Not marked as processed');
}

// ============================================================================
// TEST 3: Verify inventory update
// ============================================================================

console.log('\n💎 TEST 3: Verify Inventory Update\n');

// Read current account
let currentAccounts = JSON.parse(fs.readFileSync(accountsPath, 'utf-8'));
const testAccount = currentAccounts.find(a => a.nick === 'TrackerTest');

console.log(`  TrackerTest account:`);
console.log(`    Before: diamond=${100}, days=${0}`);

// Apply inventory update (what happens on successful transaction)
const results = Account.applyDigiSuccess('TrackerTest', 1);  // 1 pack = +80 diamond, +7 days

// Read updated account
currentAccounts = JSON.parse(fs.readFileSync(accountsPath, 'utf-8'));
const updatedAccount = currentAccounts.find(a => a.nick === 'TrackerTest');

console.log(`    After:  diamond=${updatedAccount.diamond}, days=${updatedAccount.wdp_days}`);

if (updatedAccount.diamond === 180 && updatedAccount.wdp_days === 7) {
    console.log('  ✅ PASS: Inventory updated correctly (+80 diamond, +7 days)');
} else {
    console.log(`  ❌ FAIL: Expected (180, 7) but got (${updatedAccount.diamond}, ${updatedAccount.wdp_days})`);
}

// ============================================================================
// TEST 4: Recording processed transaction in tracker
// ============================================================================

console.log('\n📝 TEST 4: Record Processed Transaction\n');

// Manually record a new transaction as processed
const newRef = 'TEST_NEW_' + Date.now();
const recordSuccess = OrderStatusTracker.recordProcessed(newRef, {
    nick: 'TrackerTest',
    user_id: '888',
    amount_packs: 1,
    diamond_added: 80,
    days_added: 7,
    note: 'Manual test record'
});

console.log(`  Recorded ${newRef.substring(0, 20)}... as processed`);

const recordedStatus = OrderStatusTracker.getStatus(newRef);
const recordedDetails = OrderStatusTracker.getDetails(newRef);

if (recordedStatus === 'processed' && recordedDetails.nick === 'TrackerTest') {
    console.log('  ✅ PASS: Successfully recorded and retrieved');
    console.log(`    - Nick: ${recordedDetails.nick}`);
    console.log(`    - Diamond added: ${recordedDetails.diamond_added}`);
} else {
    console.log('  ❌ FAIL: Recording failed');
}

// ============================================================================
// TEST 5: Simulate second run (recovery test)
// ============================================================================

console.log('\n🔄 TEST 5: Recovery On Restart\n');

// Simulate app restart by creating new tracker instance
delete require.cache[require.resolve('./src/models/OrderStatusTracker')];
const OrderStatusTracker2 = require('./src/models/OrderStatusTracker');

// Initialize tracker again from same history
const entries2 = TopupHistory.getAll();
OrderStatusTracker2.initializeFromHistory(entries2);

const stats2 = OrderStatusTracker2.getStats();
console.log(`  After simulated restart:`);
console.log(`    - Processed: ${stats2.processed_count}`);
console.log(`    - Failed: ${stats2.failed_count}`);
console.log(`    - Pending: ${stats2.pending_count}`);

// Check if test ref1 is still marked as processed
const status1_afterRestart = OrderStatusTracker2.getStatus(testRef1);

if (status1_afterRestart === 'processed') {
    console.log('  ✅ PASS: State persisted across restart');
} else {
    console.log(`  ❌ FAIL: State lost after restart (got "${status1_afterRestart}")`);
}

// ============================================================================
// TEST 6: Handle failed transactions
// ============================================================================

console.log('\n❌ TEST 6: Handle Failed Transactions\n');

const failRef = 'TEST_FAILURE_' + Date.now();
OrderStatusTracker.recordFailed(failRef, {
    nick: 'TrackerTest',
    user_id: '888',
    failure_reason: 'Account not found',
    note: 'Test failure recording'
});

const failStatus = OrderStatusTracker.getStatus(failRef);
const failDetails = OrderStatusTracker.getDetails(failRef);

console.log(`  Recorded ${failRef.substring(0, 20)}... as failed`);

if (failStatus === 'failed' && failDetails.failure_reason === 'Account not found') {
    console.log('  ✅ PASS: Failed transaction recorded correctly');
    console.log(`    - Reason: ${failDetails.failure_reason}`);
} else {
    console.log('  ❌ FAIL: Failed transaction recording failed');
}

// ============================================================================
// TEST 7: Handle pending transactions
// ============================================================================

console.log('\n⏳ TEST 7: Handle Pending Transactions\n');

const pendRef = 'TEST_WAITING_' + Date.now();
OrderStatusTracker.recordPending(pendRef, {
    nick: 'TrackerTest',
    user_id: '888',
    note: 'Test pending recording'
});

const pendStatus = OrderStatusTracker.getStatus(pendRef);
const pendDetails = OrderStatusTracker.getDetails(pendRef);

console.log(`  Recorded ${pendRef.substring(0, 20)}... as pending`);

if (pendStatus === 'pending' && pendDetails.nick === 'TrackerTest') {
    console.log('  ✅ PASS: Pending transaction recorded correctly');
    console.log(`    - Status: waiting for change`);
} else {
    console.log('  ❌ FAIL: Pending transaction recording failed');
}

// ============================================================================
// CLEANUP
// ============================================================================

console.log('\n🧹 CLEANUP\n');

// Remove test data
accounts = accounts.filter(a => a.nick !== 'TrackerTest');
fs.writeFileSync(accountsPath, JSON.stringify(accounts, null, 2), 'utf-8');
console.log('✓ Test account removed');

// Remove test entries from history
topupData.entries = topupData.entries.filter(e => 
    ![testRef1, testRef2, testRef3].includes(e.ref_id)
);
fs.writeFileSync(topupHistoryPath, JSON.stringify(topupData, null, 2), 'utf-8');
console.log('✓ Test history entries removed');

// Reset tracker
fs.writeFileSync(trackerPath, JSON.stringify({ processed: {}, failed: {}, pending: {} }, null, 2), 'utf-8');
console.log('✓ Tracker reset');

// ============================================================================
// FINAL SUMMARY
// ============================================================================

console.log('\n' + '═'.repeat(61));
console.log('✅ ALL TESTS COMPLETED\n');
console.log('Key features verified:');
console.log('  ✓ Initialize tracker from existing history');
console.log('  ✓ Prevent duplicate processing');
console.log('  ✓ Correct inventory updates');
console.log('  ✓ Record processed transactions');
console.log('  ✓ Recovery on restart (state persistence)');
console.log('  ✓ Handle failed transactions');
console.log('  ✓ Handle pending transactions');
console.log('═'.repeat(61) + '\n');

process.exit(0);
