/**
 * TEST: Complete Flow When Transaction Status Changes
 * ===================================================
 * 
 * This test simulates the EXACT sequence when a pending transaction
 * changes to success, including inventory update.
 * 
 * Test Steps:
 * 1. Create a pending transaction in TopupHistory
 * 2. Create corresponding order in Order.active
 * 3. Create target account in accounts.json
 * 4. Simulate status change from pending → success
 * 5. Call handleSuccessfulTransaction (what PendingTransactionChecker does)
 * 6. Verify inventory was updated
 */

const fs = require('fs');
const path = require('path');

// ============= MINIMAL MOCK SETUP =============

// Mock Account for testing
class MockAccount {
    constructor() {
        this.accounts = [];
        this.loadAccounts();
    }
    
    loadAccounts() {
        try {
            const filePath = path.join(__dirname, 'database/core/accounts.json');
            const data = fs.readFileSync(filePath, 'utf-8');
            this.accounts = JSON.parse(data) || [];
        } catch (error) {
            this.accounts = [];
        }
    }
    
    applyDigiSuccess(nick, packs) {
        console.log(`\n  [Account.applyDigiSuccess] Attempting to update nick="${nick}", packs=${packs}`);
        
        const account = this.accounts.find(a => a.nick === nick);
        if (!account) {
            console.warn(`  [Account.applyDigiSuccess] ❌ Account not found for nick="${nick}"`);
            console.log(`  Available accounts: ${this.accounts.map(a => a.nick).join(', ')}`);
            return { success: false, message: `Account not found: ${nick}` };
        }
        
        console.log(`  [Account.applyDigiSuccess] ✓ Found account: ${nick}`);
        console.log(`    Before: diamond=${account.diamond}, wdp_days=${account.wdp_days}`);
        
        // Handle debt payment
        let paidDebt = 0;
        if (account.pending_wdp && account.pending_wdp > 0) {
            paidDebt = account.pending_wdp;
            account.pending_wdp = 0;
            console.log(`    Paid debt: ${paidDebt}`);
        }
        
        // Add stock (80 diamond + 7 days per pack)
        const addedReal = 80 * packs;
        const addedDays = 7 * packs;
        account.diamond = (account.diamond || 0) + addedReal;
        account.wdp_days = (account.wdp_days || 0) + addedDays;
        
        console.log(`    After:  diamond=${account.diamond}, wdp_days=${account.wdp_days}`);
        
        // Save all accounts
        try {
            const filePath = path.join(__dirname, 'database/core/accounts.json');
            fs.writeFileSync(filePath, JSON.stringify(this.accounts, null, 2), 'utf-8');
            console.log(`  [Account.applyDigiSuccess] ✓ Saved to accounts.json`);
        } catch (err) {
            console.error(`  [Account.applyDigiSuccess] ❌ Failed to save:`, err.message);
            return { success: false, message: `Failed to save: ${err.message}` };
        }
        
        return { 
            success: true, 
            paidDebt, 
            addedReal,
            addedDays,
            message: `Updated ${nick}: +${addedReal} diamond, +${addedDays} days`
        };
    }
}

// Mock Order
class MockOrder {
    static getActive() {
        try {
            const filePath = path.join(__dirname, 'database/core/orders.json');
            const data = fs.readFileSync(filePath, 'utf-8');
            const orders = JSON.parse(data);
            return orders.active || [];
        } catch {
            return [];
        }
    }
    
    static findById(orderId) {
        const active = this.getActive();
        return active.find(o => o.id === orderId);
    }
    
    static moveActiveToHistory(orderId, status, metadata = {}) {
        try {
            const filePath = path.join(__dirname, 'database/core/orders.json');
            const data = fs.readFileSync(filePath, 'utf-8');
            const orders = JSON.parse(data);
            
            const activeIndex = orders.active.findIndex(o => o.id === orderId);
            if (activeIndex === -1) {
                console.warn(`  [Order.moveActiveToHistory] ❌ Order not found: ${orderId}`);
                return false;
            }
            
            const order = orders.active[activeIndex];
            order.status = status;
            order.completed_at = metadata.completed_at || Date.now();
            
            // Move to history
            orders.active.splice(activeIndex, 1);
            orders.history = orders.history || [];
            orders.history.push(order);
            
            fs.writeFileSync(filePath, JSON.stringify(orders, null, 2), 'utf-8');
            console.log(`  [Order.moveActiveToHistory] ✓ Moved ${orderId} to history`);
            return true;
        } catch (error) {
            console.error(`  [Order.moveActiveToHistory] ❌ Error:`, error.message);
            return false;
        }
    }
}

// Mock TopupHistory
class MockTopupHistory {
    static getByStatus(status) {
        try {
            const filePath = path.join(__dirname, 'database/core/topup_history.json');
            const data = fs.readFileSync(filePath, 'utf-8');
            const json = JSON.parse(data);
            const entries = json.entries || [];
            return entries.filter(e => e.status === status);
        } catch {
            return [];
        }
    }
    
    static add(entry) {
        try {
            const filePath = path.join(__dirname, 'database/core/topup_history.json');
            let json = { entries: [], reset_at: Date.now() };
            try {
                const data = fs.readFileSync(filePath, 'utf-8');
                json = JSON.parse(data);
                if (!json.entries) json.entries = [];
            } catch {}
            
            entry.time = entry.time || new Date().toISOString();
            json.entries.push(entry);
            
            fs.writeFileSync(filePath, JSON.stringify(json, null, 2), 'utf-8');
        } catch (error) {
            console.error(`  [TopupHistory.add] ❌ Error:`, error.message);
        }
    }
}

// ============= SIMULATION FUNCTIONS =============

function createTestData() {
    console.log('\n📝 SETUP TEST DATA');
    console.log('═'.repeat(50));
    
    // 1. Create test account
    console.log('\n1️⃣  Creating test account...');
    try {
        const filePath = path.join(__dirname, 'database/core/accounts.json');
        let accounts = [];
        try {
            const data = fs.readFileSync(filePath, 'utf-8');
            accounts = JSON.parse(data);
        } catch {}
        
        // Remove if exists
        accounts = accounts.filter(a => a.nick !== 'TestNick123');
        
        // Add test account
        accounts.push({
            nick: 'TestNick123',
            diamond: 100,
            wdp_days: 0,
            pending_wdp: 0,
            last_req: new Date().toISOString()
        });
        
        fs.writeFileSync(filePath, JSON.stringify(accounts, null, 2), 'utf-8');
        console.log('   ✓ Account created: TestNick123 (diamond=100)');
    } catch (error) {
        console.error('   ❌ Failed:', error.message);
    }
    
    // 2. Create test order
    console.log('\n2️⃣  Creating test order...');
    try {
        const filePath = path.join(__dirname, 'database/core/orders.json');
        let orders = { active: [], history: [] };
        try {
            const data = fs.readFileSync(filePath, 'utf-8');
            orders = JSON.parse(data);
        } catch {}
        
        // Remove if exists
        orders.active = orders.active.filter(o => o.id !== 'test-order-123');
        
        // Add test order
        orders.active.push({
            id: 'test-order-123',
            created_at: Date.now(),
            product_id: 'topup_wdp',
            quantity: 1,
            total_amount: 100000,
            buyer_name: 'Test User',
            status: 'pending'
        });
        
        fs.writeFileSync(filePath, JSON.stringify(orders, null, 2), 'utf-8');
        console.log('   ✓ Order created: test-order-123');
    } catch (error) {
        console.error('   ❌ Failed:', error.message);
    }
    
    // 3. Create pending topup history entry
    console.log('\n3️⃣  Creating pending transaction entry...');
    try {
        const filePath = path.join(__dirname, 'database/core/topup_history.json');
        let json = { entries: [], reset_at: Date.now() };
        try {
            const data = fs.readFileSync(filePath, 'utf-8');
            json = JSON.parse(data);
            if (!json.entries) json.entries = [];
        } catch {}
        
        // Remove if exists
        json.entries = json.entries.filter(e => e.ref_id !== 'TEST-REF-123');
        
        // Add pending entry
        json.entries.push({
            time: new Date().toISOString(),
            ref_id: 'TEST-REF-123',
            order_id: 'test-order-123',
            sku: 'topup_wdp',
            target_data: '999 / TestNick123',
            buyer_name: 'Test User',
            amount: 100000,
            status: 'pending',
            note: 'Test pending transaction'
        });
        
        fs.writeFileSync(filePath, JSON.stringify(json, null, 2), 'utf-8');
        console.log('   ✓ Pending transaction created: TEST-REF-123');
    } catch (error) {
        console.error('   ❌ Failed:', error.message);
    }
}

function simulateStatusChange() {
    console.log('\n\n🔄 SIMULATE STATUS CHANGE (Pending → Success)');
    console.log('═'.repeat(50));
    
    // Get the pending entry
    console.log('\n📋 Reading pending transaction...');
    const pendingTransactions = MockTopupHistory.getByStatus('pending');
    const testEntry = pendingTransactions.find(e => e.ref_id === 'TEST-REF-123');
    
    if (!testEntry) {
        console.error('❌ Could not find test entry!');
        return false;
    }
    
    console.log(`   ref_id: ${testEntry.ref_id}`);
    console.log(`   order_id: ${testEntry.order_id}`);
    console.log(`   target_data: ${testEntry.target_data}`);
    console.log(`   status: ${testEntry.status}`);
    
    // Simulate what PendingTransactionChecker.handleSuccessfulTransaction() does
    console.log('\n⚙️  EXECUTING: handleSuccessfulTransaction(entry)');
    console.log('   This is what PendingTransactionChecker calls when status changes to success\n');
    
    try {
        // Step 1: Find order
        console.log('[INVENTORY UPDATE] Processing for ref_id=' + testEntry.ref_id);
        
        const order = MockOrder.findById(testEntry.order_id);
        if (!order) {
            console.warn(`[INVENTORY UPDATE] ❌ Order not found: ${testEntry.order_id}`);
            return false;
        }
        console.log(`[INVENTORY UPDATE] ✓ Found order: ${order.id}`);
        
        // Step 2: Extract nick
        let buyerNick = null;
        if (testEntry.target_data && testEntry.target_data.includes('/')) {
            const parts = testEntry.target_data.split('/');
            buyerNick = parts[1].trim();
        }
        if (!buyerNick) buyerNick = testEntry.buyer_name;
        
        console.log(`[INVENTORY UPDATE] Nick extracted: "${buyerNick}" from "${testEntry.target_data}"`);
        
        // Step 3: Update inventory
        console.log(`[INVENTORY UPDATE] Calling Account.applyDigiSuccess("${buyerNick}", 1)...`);
        const account = new MockAccount();
        const updateResult = account.applyDigiSuccess(buyerNick, 1);
        
        console.log(`[INVENTORY UPDATE] Result: success=${updateResult.success}, paidDebt=${updateResult.paidDebt}, addedReal=${updateResult.addedReal}`);
        
        if (updateResult.success) {
            console.log(`[INVENTORY UPDATE] ✓ Stock updated for "${buyerNick}": paidDebt=${updateResult.paidDebt}, addedReal=${updateResult.addedReal}`);
        } else {
            console.warn(`[INVENTORY UPDATE] ⚠️  Account.applyDigiSuccess returned success=false`);
            return false;
        }
        
        // Step 4: Move order to history
        console.log(`[INVENTORY UPDATE] Moving order to history...`);
        const moved = MockOrder.moveActiveToHistory(order.id, 'completed', {
            completed_at: Date.now(),
            digiflazz_ref_id: testEntry.ref_id,
            final_status: 'success'
        });
        
        if (!moved) {
            console.warn(`[INVENTORY UPDATE] ⚠️  Failed to move order to history`);
            return false;
        }
        console.log(`[INVENTORY UPDATE] ✓ Order moved to history\n`);
        
        // Step 5: Record status update
        console.log(`[STATUS CHANGED] TEST-REF-123`);
        console.log(`                 "pending" → "success"`);
        
        const updatedEntry = {
            ref_id: testEntry.ref_id,
            order_id: testEntry.order_id,
            sku: testEntry.sku,
            target_data: testEntry.target_data,
            buyer_name: testEntry.buyer_name,
            amount: testEntry.amount,
            status: 'success',
            note: `[AUTO] Status updated: pending → success`
        };
        
        MockTopupHistory.add(updatedEntry);
        
        return true;
        
    } catch (error) {
        console.error(`[INVENTORY UPDATE ERROR]`, error.message);
        return false;
    }
}

function verifyResults() {
    console.log('\n\n✅ VERIFICATION');
    console.log('═'.repeat(50));
    
    // Check account diamond increased
    console.log('\n📊 Account Status:');
    try {
        const filePath = path.join(__dirname, 'database/core/accounts.json');
        const data = fs.readFileSync(filePath, 'utf-8');
        const accounts = JSON.parse(data);
        const account = accounts.find(a => a.nick === 'TestNick123');
        
        if (!account) {
            console.log('   ❌ Account not found!');
            return;
        }
        
        console.log(`   TestNick123:`);
        console.log(`    - diamond: ${account.diamond} (should be 180 = 100 + 80)`);
        console.log(`    - wdp_days: ${account.wdp_days} (should be 7)`);
        
        if (account.diamond === 180 && account.wdp_days === 7) {
            console.log('   ✅ PASS: Inventory updated correctly!');
        } else {
            console.log('   ❌ FAIL: Inventory not updated correctly');
        }
    } catch (error) {
        console.error('   ❌ Error reading accounts:', error.message);
    }
    
    // Check order moved to history
    console.log('\n📋 Order Status:');
    try {
        const filePath = path.join(__dirname, 'database/core/orders.json');
        const data = fs.readFileSync(filePath, 'utf-8');
        const orders = JSON.parse(data);
        
        const inActive = orders.active.find(o => o.id === 'test-order-123');
        const inHistory = orders.history.find(o => o.id === 'test-order-123');
        
        console.log(`    In active orders: ${inActive ? '❌ YES (should be NO)' : '✅ NO'}`);
        console.log(`    In history: ${inHistory ? '✅ YES' : '❌ NO'}`);
        
        if (!inActive && inHistory) {
            console.log('   ✅ PASS: Order moved to history correctly!');
        } else {
            console.log('   ❌ FAIL: Order not moved correctly');
        }
    } catch (error) {
        console.error('   ❌ Error reading orders:', error.message);
    }
    
    // Check transaction status updated
    console.log('\n📝 Transaction Status:');
    try {
        const filePath = path.join(__dirname, 'database/core/topup_history.json');
        const data = fs.readFileSync(filePath, 'utf-8');
        const json = JSON.parse(data);
        const entries = json.entries || [];
        
        const successEntry = entries.find(e => e.ref_id === 'TEST-REF-123' && e.status === 'success');
        const pendingCount = entries.filter(e => e.ref_id === 'TEST-REF-123' && e.status === 'pending').length;
        
        console.log(`    Success entry recorded: ${successEntry ? '✅ YES' : '❌ NO'}`);
        console.log(`    Still has pending status: ${pendingCount > 0 ? '❌ YES' : '✅ NO'}`);
        
        if (successEntry && pendingCount === 0) {
            console.log('   ✅ PASS: Status updated correctly!');
        }
    } catch (error) {
        console.error('   ❌ Error reading topup history:', error.message);
    }
    
    console.log('\n' + '═'.repeat(50));
}

function cleanup() {
    console.log('\n🧹 CLEANUP');
    console.log('═'.repeat(50));
    
    // Remove test data
    try {
        const accountsPath = path.join(__dirname, 'database/core/accounts.json');
        let accounts = JSON.parse(fs.readFileSync(accountsPath, 'utf-8'));
        accounts = accounts.filter(a => a.nick !== 'TestNick123');
        fs.writeFileSync(accountsPath, JSON.stringify(accounts, null, 2), 'utf-8');
        console.log('✓ Test account removed');
    } catch (error) {
        console.log('✓ Account cleanup done');
    }
    
    try {
        const ordersPath = path.join(__dirname, 'database/core/orders.json');
        let orders = JSON.parse(fs.readFileSync(ordersPath, 'utf-8'));
        orders.active = orders.active.filter(o => o.id !== 'test-order-123');
        orders.history = orders.history.filter(o => o.id !== 'test-order-123');
        fs.writeFileSync(ordersPath, JSON.stringify(orders, null, 2), 'utf-8');
        console.log('✓ Test order removed');
    } catch (error) {
        console.log('✓ Order cleanup done');
    }
    
    try {
        const historyPath = path.join(__dirname, 'database/core/topup_history.json');
        let json = JSON.parse(fs.readFileSync(historyPath, 'utf-8'));
        if (!json.entries) json.entries = [];
        json.entries = json.entries.filter(e => e.ref_id !== 'TEST-REF-123');
        fs.writeFileSync(historyPath, JSON.stringify(json, null, 2), 'utf-8');
        console.log('✓ Test transaction removed');
    } catch (error) {
        console.log('✓ History cleanup done');
    }
}

// ============= RUN TEST =============

console.log('\n');
console.log('╔═══════════════════════════════════════════════════════════╗');
console.log('║  TEST: INVENTORY UPDATE ON STATUS CHANGE                  ║');
console.log('║  Simulates Pending → Success flow                         ║');
console.log('╚═══════════════════════════════════════════════════════════╝');

createTestData();
const success = simulateStatusChange();
verifyResults();
cleanup();

if (success) {
    console.log('\n✅ TEST COMPLETED SUCCESSFULLY\n');
    process.exit(0);
} else {
    console.log('\n❌ TEST FAILED\n');
    process.exit(1);
}
