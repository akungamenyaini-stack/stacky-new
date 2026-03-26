const DigiflazzService = require('./src/services/DigiflazzService');

(async () => {
    try {
        console.log('[TEST] Testing fixed getWdpCheapestPublic()...\n');
        
        const result = await DigiflazzService.getWdpCheapestPublic();
        
        console.log('[RESULT] Brazil price:', result.brazil);
        console.log('[RESULT] Turkey price:', result.turkey);
        console.log('[RESULT] Min (cheapest):', result.min);
        
        console.log('\n[VALIDATION]');
        if (result.brazil === 20795) {
            console.log('✅ Brazil: correct! (20795 - cheapest)');
        } else {
            console.log('❌ Brazil: incorrect! Expected 20795, got', result.brazil);
        }
        
        if (result.turkey === 22480) {
            console.log('✅ Turkey: correct! (22480 - only entry)');
        } else {
            console.log('❌ Turkey: incorrect! Expected 22480, got', result.turkey);
        }
        
        if (result.min === 20795) {
            console.log('✅ Min: correct! (20795 - cheapest overall)');
        } else {
            console.log('❌ Min: incorrect! Expected 20795, got', result.min);
        }
        
    } catch (error) {
        console.error('[ERROR]', error.message);
    }
})();
