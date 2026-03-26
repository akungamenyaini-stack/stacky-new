const http = require('http');

function test(endpoint, method = 'GET', body = null) {
    return new Promise((resolve) => {
        const options = {
            hostname: 'localhost',
            port: 3000,
            path: endpoint,
            method: method,
            headers: {
                'Content-Type': 'application/json'
            }
        };

        const req = http.request(options, (res) => {
            let data = '';
            res.on('data', (chunk) => { data += chunk; });
            res.on('end', () => {
                console.log(`[${method}] ${endpoint}`);
                console.log(`Status: ${res.statusCode}`);
                try {
                    console.log(JSON.stringify(JSON.parse(data), null, 2));
                } catch (e) {
                    console.log(data);
                }
                console.log('---\n');
                resolve();
            });
        });

        req.on('error', (e) => {
            console.error(`Error: ${e.message}`);
            resolve();
        });

        if (body) req.write(JSON.stringify(body));
        req.end();
    });
}

(async () => {
    console.log('🧪 Testing Digiflazz Rate Limit System\n');
    
    // Test 1: Cache info
    await test('/api/digiflazz/cache-info');
    
    // Test 2: Coba balance (akan di-rate-limit)
    await test('/api/digiflazz/balance');
    
    // Test 3: Coba balance lagi (harus rate-limited)
    await test('/api/digiflazz/balance');
    
    // Test 4: Reset cache
    await test('/api/digiflazz/cache-reset', 'POST');
    
    // Test 5: Balance setelah reset (harus allowed)
    await test('/api/digiflazz/balance');
    
    console.log('✅ Test selesai');
    process.exit(0);
})();
