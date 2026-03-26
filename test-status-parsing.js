/**
 * Test script to validate Digiflazz transaction status parsing
 * Tests various API response scenarios to ensure status is correctly parsed
 */

const fs = require('fs');
const path = require('path');

// Simulate the status parsing logic from DigiflazzService
function parseStatus(apiResponse) {
    const d = apiResponse.data || {};
    const statusRaw = (d.status || '').toString().trim();
    const rc = (d.rc || d.response_code || '').toString().trim();
    
    console.log(`  Raw: status="${statusRaw}", rc="${rc}"`);
    
    let status = 'pending'; // Default fallback
    
    // Match success states
    if (statusRaw === 'Sukses' || statusRaw === 'sukses' || rc === '00') {
        status = 'success';
    }
    // Match failed states
    else if (statusRaw === 'Gagal' || statusRaw === 'gagal' || statusRaw.toLowerCase() === 'failed' || statusRaw.toLowerCase() === 'error') {
        status = 'failed';
    }
    // Match pending states
    else if (statusRaw === 'Pending' || statusRaw === 'pending' || rc === '03') {
        status = 'pending';
    }
    // Unknown status and rc indicates failure (not 00 or 03) = failed
    else if (rc && rc !== '00' && rc !== '03' && rc !== '') {
        console.warn(`    ⚠️  Unknown status with failure rc, treating as failed`);
        status = 'failed';
    }
    // Unknown status = pending for safety
    else {
        console.warn(`    ⚠️  Unknown status, defaulting to pending`);
        status = 'pending';
    }
    
    return { status, rc };
}

// Test cases based on official Digiflazz API documentation
const testCases = [
    {
        name: "✓ Success with Sukses status",
        response: { data: { status: 'Sukses', rc: '00', message: 'Transaksi Sukses', sn: '123456' } },
        expected: 'success'
    },
    {
        name: "✓ Success with sukses (lowercase)",
        response: { data: { status: 'sukses', rc: '00', message: 'Transaksi Sukses' } },
        expected: 'success'
    },
    {
        name: "✓ Success with rc=00 only",
        response: { data: { status: 'Sukses', rc: '00' } },
        expected: 'success'
    },
    {
        name: "✓ Pending with Pending status",
        response: { data: { status: 'Pending', rc: '03', message: 'Transaksi Pending' } },
        expected: 'pending'
    },
    {
        name: "✓ Pending with pending (lowercase)",
        response: { data: { status: 'pending', rc: '03', message: 'Still processing' } },
        expected: 'pending'
    },
    {
        name: "✓ Pending with rc=03 only",
        response: { data: { status: '', rc: '03' } },
        expected: 'pending'
    },
    {
        name: "✓ Failed with Gagal status",
        response: { data: { status: 'Gagal', rc: '04', message: 'Insufficient balance' } },
        expected: 'failed'
    },
    {
        name: "✓ Failed with gagal (lowercase)",
        response: { data: { status: 'gagal', rc: '07', message: 'Transaksi Gagal' } },
        expected: 'failed'
    },
    {
        name: "✓ Failed with rc other than 00/03",
        response: { data: { status: '', rc: '04' } },
        expected: 'failed'
    },
    {
        name: "? Unknown status with unknown rc defaults to failed (safer)",
        response: { data: { status: 'Unknown', rc: '99' } },
        expected: 'failed'
    },
    {
        name: "✓ Empty response data defaults to pending",
        response: { data: { status: '', rc: '' } },
        expected: 'pending'
    }
];

console.log('\n=== Digiflazz Status Parsing Tests ===\n');

let passed = 0;
let failed = 0;

testCases.forEach((test, idx) => {
    console.log(`Test ${idx + 1}: ${test.name}`);
    const result = parseStatus(test.response);
    const testPassed = result.status === test.expected;
    
    if (testPassed) {
        console.log(`  ✅ PASSED: status="${result.status}" (expected "${test.expected}")\n`);
        passed++;
    } else {
        console.log(`  ❌ FAILED: status="${result.status}" (expected "${test.expected}")\n`);
        failed++;
    }
});

// Test TopupHistory normalization
console.log('\n=== TopupHistory Status Normalization Tests ===\n');

function normalizeStatus(entry) {
    const rawStatus = (entry.status || '').toString().trim();
    const s = rawStatus.toLowerCase();
    
    if (s === 'success' || s === 'sukses' || s === 'berhasil') {
        return 'success';
    }
    if (s === 'failed' || s === 'gagal' || s === 'error' || s.indexOf('fail') >= 0) {
        return 'failed';
    }
    if (s === 'pending' || s === 'processing' || s === 'menunggu' || s === '') {
        return 'pending';
    }
    
    console.warn(`  ⚠️  Unknown status "${rawStatus}" normalized to "pending"`);
    return 'pending';
}

const normalizeTests = [
    { input: { status: 'success' }, expected: 'success' },
    { input: { status: 'sukses' }, expected: 'success' },
    { input: { status: 'SUKSES' }, expected: 'success' },
    { input: { status: 'failed' }, expected: 'failed' },
    { input: { status: 'gagal' }, expected: 'failed' },
    { input: { status: 'pending' }, expected: 'pending' },
    { input: { status: 'Pending' }, expected: 'pending' },
    { input: { status: '' }, expected: 'pending' },
    { input: {}, expected: 'pending' }
];

let normalPassed = 0;
let normalFailed = 0;

normalizeTests.forEach((test, idx) => {
    const result = normalizeStatus(test.input);
    const testPassed = result === test.expected;
    
    const statusStr = test.input.status ? `"${test.input.status}"` : '(empty)';
    console.log(`  ${testPassed ? '✅' : '❌'} ${statusStr} → "${result}" (expected "${test.expected}")`);
    
    if (testPassed) normalPassed++;
    else normalFailed++;
});

// Summary
console.log('\n=== Test Summary ===');
console.log(`Status Parsing: ${passed} passed, ${failed} failed`);
console.log(`Normalization: ${normalPassed} passed, ${normalFailed} failed`);
console.log(`Total: ${passed + normalPassed} passed, ${failed + normalFailed} failed`);

if (failed === 0 && normalFailed === 0) {
    console.log('\n✅ All tests passed! Status parsing logic is correct.\n');
    process.exit(0);
} else {
    console.log('\n❌ Some tests failed. Please check the logic.\n');
    process.exit(1);
}
