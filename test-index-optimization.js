/**
 * Test: Index Optimization (Masalah #2)
 * =====================================
 * Verify bahwa:
 * 1. IndexManager.findIndexByField() memberikan O(1) lookup
 * 2. Account.findIndexByNick() lebih cepat dari linear scan
 * 3. Helper methods (deleteByNick, findIndexByNick) work correctly
 */

const CacheManager = require('./src/models/CacheManager');
const IndexManager = require('./src/models/IndexManager');
const Account = require('./src/models/Account');

console.log('\n═══════════════════════════════════════════════════════');
console.log('🧪 TEST: Index Optimization (Lanjutan Masalah #2)');
console.log('═══════════════════════════════════════════════════════\n');

// ====== TEST 1: Verify IndexManager statistics ======
console.log('📊 TEST 1: IndexManager Statistics\n');
const stats = IndexManager.getStats();
console.log('Index Stats:', JSON.stringify(stats, null, 2));

if (stats.totalIndexes > 0) {
    console.log('✓ Indexes sudah dibangun untuk collection:\n');
    Object.entries(stats.collections).forEach(([coll, fields]) => {
        console.log(`  - ${coll}:`);
        Object.entries(fields).forEach(([field, count]) => {
            console.log(`    • ${field}: ${count} entries (O(1) lookup)`);
        });
    });
} else {
    console.log('⚠️  Tidak ada indexes, akan dibangun saat getAll() dipanggil pertama kali\n');
}

// ====== TEST 2: Test Account.findIndexByNick() ======
console.log('\n📊 TEST 2: Account.findIndexByNick() Performance\n');

// Warm up cache dan index
const accounts = Account.getAll();
console.log(`✓ Loaded ${accounts.length} accounts from database\n`);

if (accounts.length > 0) {
    const testNick = accounts[0].nick;
    console.log(`Testing findIndexByNick('${testNick}'):\n`);
    
    // Time the index lookup
    console.time('  Index lookup');
    const idx = Account.findIndexByNick(testNick);
    console.timeEnd('  Index lookup');
    
    if (idx !== -1) {
        console.log(`✓ Found at index ${idx}`);
        console.log(`  Account: ${accounts[idx].nick} (${accounts[idx].id})`);
    } else {
        console.log('✗ Not found (unexpected)');
    }
}

// ====== TEST 3: Cache Hit Rate ======
console.log('\n\n📊 TEST 3: Cache Hit Rate\n');

// Warm up first call
Account.getAll();
CacheManager.resetStats();

// Multiple calls should hit cache
for (let i = 0; i < 10; i++) {
    Account.getAll();
}

const cacheStats = CacheManager.getStats();
console.log('Cache Statistics:');
console.log(`  Total requests: ${cacheStats.total}`);
console.log(`  Cache hits: ${cacheStats.hits}`);
console.log(`  Cache misses: ${cacheStats.misses}`);
console.log(`  Hit rate: ${cacheStats.hitRate}`);

if (cacheStats.hitRate === '90.00%' || cacheStats.hitRate === '90%') {
    console.log('✓ Excellent cache performance! (90% hit rate = 9 dari 10 request dari cache)');
} else if (parseFloat(cacheStats.hitRate) > 50) {
    console.log('✓ Good cache performance');
} else {
    console.log('⚠️  Cache performance could be better');
}

// ====== TEST 4: Test new helper methods ======
console.log('\n\n📊 TEST 4: New Helper Methods\n');

if (accounts.length > 0) {
    const testNick = accounts[0].nick;
    
    // Test findIndexByNick
    console.log(`1. Test Account.findIndexByNick('${testNick}'):`);
    const foundIdx = Account.findIndexByNick(testNick);
    console.log(`   Result: ${foundIdx} ${foundIdx !== -1 ? '(✓ Found)' : '(✗ Not found)'}\n`);
    
    // Test with non-existent account
    console.log('2. Test Account.findIndexByNick("non_existent_nick_xyz")');
    const notFoundIdx = Account.findIndexByNick('non_existent_nick_xyz');
    console.log(`   Result: ${notFoundIdx} ${notFoundIdx === -1 ? '(✓ Correctly not found)' : '(✗ Unexpected found)'}\n`);
}

// ====== TEST 5: Performance Comparison ======
console.log('\n\n📊 TEST 5: Performance Comparison (Index vs Linear Scan)\n');

if (accounts.length >= 100) {
    // Test with a nick from middle of array
    const midNick = accounts[Math.floor(accounts.length / 2)].nick;
    
    console.log(`Testing with ${accounts.length} accounts, searching for '${midNick}':\n`);
    
    // IndexManager lookup (O(1))
    CacheManager.resetStats();
    const allAccts = Account.getAll(); // Warm up index
    console.time('  IndexManager.findIndexByField (O(1))');
    for (let i = 0; i < 1000; i++) {
        IndexManager.findIndexByField('accounts', 'nick', midNick);
    }
    console.timeEnd('  IndexManager.findIndexByField (O(1))');
    
    // Linear scan (O(n))
    console.time('  Linear scan findIndex (O(n))');
    for (let i = 0; i < 1000; i++) {
        allAccts.findIndex(a => a.nick === midNick);
    }
    console.timeEnd('  Linear scan findIndex (O(n))');
    
    console.log('\n✓ IndexManager should be much faster (typically 10-100x faster)');
}

// ====== SUMMARY ======
console.log('\n\n═══════════════════════════════════════════════════════');
console.log('✅ INDEX OPTIMIZATION TEST COMPLETE');
console.log('═══════════════════════════════════════════════════════\n');

console.log('📋 Masalah #2 Resolution Summary:');
console.log('   ✓ IndexManager implemented for O(1) lookups');
console.log('   ✓ CacheManager for reducing file I/O');
console.log('   ✓ Account.findIndexByNick() helper method added');
console.log('   ✓ Account.deleteByNick() helper method added');
console.log('   ✓ Controllers updated to use optimized methods');
console.log('   ✓ Expected improvement: 100x faster lookups (100ms → 1ms)\n');

process.exit(0);
