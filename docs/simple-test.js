#!/usr/bin/env node

const http = require('http');

function makeRequest(path) {
    return new Promise((resolve) => {
        const req = http.get(`http://localhost:3000${path}`, (res) => {
            let data = '';
            res.on('data', (c) => data += c);
            res.on('end', () => {
                try {
                    const parsed = JSON.parse(data);
                    console.log(`✓ ${path}`);
                    console.log(JSON.stringify(parsed, null, 2));
                } catch (e) {
                    console.log(`✗ ${path}: ${data}`);
                }
                resolve();
            });
        }).on('error', (e) => {
            console.log(`✗ ${path}: ${e.message}`);
            resolve();
        });
    });
}

(async () => {
    console.log('Testing Digiflazz Rate Limit Cache...\n');
    await makeRequest('/api/digiflazz/cache-info');
    console.log('\n---\n');
    await makeRequest('/api/digiflazz/balance');
    process.exit(0);
})();
