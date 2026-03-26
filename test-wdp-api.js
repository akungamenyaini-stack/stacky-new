const axios = require('axios');

(async () => {
    try {
        console.log('[TEST] Fetching Digiflazz WDP API...');
        const response = await axios.get(
            'https://digiflazz.com/api/v1/product?search=weekly%20diamond%20pass',
            { timeout: 10000 }
        );
        
        const data = response.data && response.data.data;
        console.log('\n[RESPONSE] Status:', response.status);
        console.log('[RESPONSE] Data length:', Array.isArray(data) ? data.length : 'not array');
        
        if (Array.isArray(data)) {
            console.log('\n[ITEMS] Full response:');
            data.forEach((item, idx) => {
                console.log(`\n  [${idx}] Type field value:`, JSON.stringify(item.type));
                console.log(`      Category:`, item.category);
                console.log(`      Brand:`, item.brand);
                console.log(`      Lowest price:`, item.lowest_price);
                console.log(`      All keys:`, Object.keys(item).join(', '));
            });
            
            console.log('\n[ANALYSIS] Looking for type === "Brazil":');
            data.forEach((item, idx) => {
                if (item.type === 'Brazil') {
                    console.log(`  Found at index ${idx}: price=${item.lowest_price}`);
                }
            });
            
            console.log('\n[ANALYSIS] Looking for type === "Turkey":');
            data.forEach((item, idx) => {
                if (item.type === 'Turkey') {
                    console.log(`  Found at index ${idx}: price=${item.lowest_price}`);
                }
            });
            
            console.log('\n[ANALYSIS] All unique type values:');
            const types = [...new Set(data.map(item => item.type))];
            types.forEach(t => {
                const entries = data.filter(item => item.type === t);
                console.log(`  "${t}": ${entries.length} entries`);
                entries.forEach((e, i) => {
                    console.log(`    [${i}] price=${e.lowest_price}`);
                });
            });
        } else {
            console.log('[ERROR] Response data is not an array:', data);
        }
    } catch (error) {
        console.error('[ERROR]', error.message);
    }
})();
