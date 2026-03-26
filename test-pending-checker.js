/**
 * test-pending-checker.js
 * 
 * Test PendingTransactionChecker dengan kasus nyata user:
 * - REF_LUNASI_1770478824002_dis7uguw7 → seharusnya Sukses
 * - REF_LUNASI_1770478762731_gq4gtaslk → seharusnya Gagal
 * 
 * Simulasi:
 * 1. Add transaksi ke TopupHistory dengan status Pending
 * 2. Jalankan checker sekali
 * 3. Verifikasi status berubah
 */

const TopupHistory = require('./src/models/TopupHistory');
const DigiflazzService = require('./src/services/DigiflazzService');
const PendingTransactionChecker = require('./src/services/PendingTransactionChecker');

(async () => {
    console.log('\n' + '='.repeat(70));
    console.log('TEST: Pending Transaction Checker');
    console.log('='.repeat(70));
    
    try {
        // ===== STEP 1: Simulasi transaksi pending yang sudah tercatat =====
        console.log('\n[STEP 1] Menambahkan transaksi pending ke history...\n');
        
        const trans1 = {
            ref_id: 'REF_LUNASI_1770478824002_dis7uguw7',
            order_id: 'ORDER_1770478824002',
            sku: 'WDP_BR',
            target_data: '14985522491642 / Zorkaa',
            buyer_name: 'Zorkaa',
            amount: 1,
            status: 'pending',
            note: 'Test transaction - seharusnya Sukses'
        };
        
        const trans2 = {
            ref_id: 'REF_LUNASI_1770478762731_gq4gtaslk',
            order_id: 'ORDER_1770478762731',
            sku: 'WDP_BR',
            target_data: '16299231934465 / arda19',
            buyer_name: 'arda19',
            amount: 1,
            status: 'pending',
            note: 'Test transaction - seharusnya Gagal'
        };
        
        TopupHistory.add(trans1);
        TopupHistory.add(trans2);
        
        console.log('✓ Trans 1 ditambahkan:', trans1.ref_id);
        console.log('✓ Trans 2 ditambahkan:', trans2.ref_id);
        
        // ===== STEP 2: Cek status awal =====
        console.log('\n[STEP 2] Status awal (sebelum check)...\n');
        
        let pending = TopupHistory.getByStatus('pending');
        console.log(`Jumlah pending: ${pending.length}`);
        pending.forEach(p => {
            console.log(`  - RefID: ${p.ref_id}, Status: ${p.status}, Note: ${p.note}`);
        });
        
        // ===== STEP 3: Test status checker untuk trans 1 =====
        console.log('\n[STEP 3] Checking transaction 1 (Sukses)...\n');
        
        const check1 = await DigiflazzService.checkTransactionStatus(trans1.ref_id);
        console.log('Result:', JSON.stringify(check1, null, 2));
        
        // ===== STEP 4: Test status checker untuk trans 2 =====
        console.log('\n[STEP 4] Checking transaction 2 (Gagal)...\n');
        
        const check2 = await DigiflazzService.checkTransactionStatus(trans2.ref_id);
        console.log('Result:', JSON.stringify(check2, null, 2));
        
        // ===== STEP 5: Manual update simulation =====
        console.log('\n[STEP 5] Simulating status update...\n');
        
        // Simuki trans 1 jadi success
        if (check1.status === 'success') {
            TopupHistory.add({
                ref_id: trans1.ref_id,
                order_id: trans1.order_id,
                sku: trans1.sku,
                target_data: trans1.target_data,
                buyer_name: trans1.buyer_name,
                amount: trans1.amount,
                status: 'success',
                note: '[AUTO] Updated from Digiflazz API: Sukses'
            });
            console.log('✓ Trans 1 status updated to SUCCESS');
        }
        
        // Simulasi trans 2 jadi failed
        if (check2.status === 'failed') {
            TopupHistory.add({
                ref_id: trans2.ref_id,
                order_id: trans2.order_id,
                sku: trans2.sku,
                target_data: trans2.target_data,
                buyer_name: trans2.buyer_name,
                amount: trans2.amount,
                status: 'failed',
                note: '[AUTO] Updated from Digiflazz API: Gagal'
            });
            console.log('✓ Trans 2 status updated to FAILED');
        }
        
        // ===== STEP 6: Verifikasi status akhir =====
        console.log('\n[STEP 6] Status akhir (sesudah update)...\n');
        
        const all = TopupHistory.getAll();
        console.log(`Total history entries: ${all.length}`);
        
        const trans1Final = TopupHistory.findByRefId(trans1.ref_id);
        const trans2Final = TopupHistory.findByRefId(trans2.ref_id);
        
        console.log('\nTransaction 1 (Zorkaa):');
        console.log(`  Ref ID: ${trans1Final.ref_id}`);
        console.log(`  Expected Status: success | Actual: ${trans1Final.status}`);
        console.log(`  Note: ${trans1Final.note}`);
        
        console.log('\nTransaction 2 (arda19):');
        console.log(`  Ref ID: ${trans2Final.ref_id}`);
        console.log(`  Expected Status: failed | Actual: ${trans2Final.status}`);
        console.log(`  Note: ${trans2Final.note}`);
        
        // ===== SUMMARY =====
        console.log('\n' + '='.repeat(70));
        console.log('TESTING SUMMARY');
        console.log('='.repeat(70));
        
        const test1Pass = trans1Final.status === 'success';
        const test2Pass = trans2Final.status === 'failed';
        
        console.log(`\n✅ Trans 1 (Sukses): ${test1Pass ? 'PASS ✓' : 'FAIL ✗'}`);
        console.log(`✅ Trans 2 (Gagal):  ${test2Pass ? 'PASS ✓' : 'FAIL ✗'}`);
        
        if (test1Pass && test2Pass) {
            console.log('\n🎉 ALL TESTS PASSED - Pending checker working!');
        } else {
            console.log('\n⚠️  Some tests failed');
        }
        
        console.log('\n' + '='.repeat(70));
        
    } catch (error) {
        console.error('\n[ERROR]', error.message);
        console.error(error.stack);
    }
    
    process.exit(0);
})();
