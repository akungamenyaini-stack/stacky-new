const DigiflazzService = require('./src/services/DigiflazzService');

(async () => {
    console.log('[COMPREHENSIVE TEST] WDP Pricing Fix\n');
    console.log('='.repeat(60));
    
    // Test 1: getWdpCheapestPublic directly
    console.log('\n[TEST 1] Direct API call - getWdpCheapestPublic()');
    console.log('-'.repeat(60));
    const prices = await DigiflazzService.getWdpCheapestPublic();
    console.log('Result:', JSON.stringify(prices, null, 2));
    
    console.log('\n[TEST 2] Validations');
    console.log('-'.repeat(60));
    const tests = [
        {
            name: 'Brazil price is minimum (not last)',
            check: prices.brazil === 20795
        },
        {
            name: 'Turkey price is correct',
            check: prices.turkey === 22480
        },
        {
            name: 'Min price is overall cheapest',
            check: prices.min === 20795
        },
        {
            name: 'No stale 104080 value',
            check: prices.brazil !== 104080
        },
        {
            name: 'Old wrong value completely replaced',
            check: prices.brazil < 30000 && prices.turkey < 30000
        }
    ];
    
    let passed = 0;
    tests.forEach(test => {
        const status = test.check ? '✅' : '❌';
        console.log(`${status} ${test.name}`);
        if (test.check) passed++;
    });
    
    console.log(`\n[SUMMARY] ${passed}/${tests.length} tests passed`);
    console.log('='.repeat(60));
    
    if (passed === tests.length) {
        console.log('\n🎉 ALL TESTS PASSED - WDP Pricing Bug FIXED!');
    } else {
        console.log('\n⚠️ Some tests failed');
    }
})();
