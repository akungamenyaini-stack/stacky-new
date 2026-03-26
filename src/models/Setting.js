const JSONDriver = require('./JSONDriver');
const FileLock = require('./FileLock');
const CacheManager = require('./CacheManager');
const Log = require('./Log');
const path = require('path');

const db = new JSONDriver('database/core/settings.json', { 
    logGroupId: "", 
    price_targets: { WDP_TR: "0", WDP_BR: "0" },
    receipt_template_a_id: "",
    receipt_template_a_en: "",
    receipt_template_b_id: "",
    receipt_template_b_en: ""
});

class Setting {
    /** Get full settings object, or single key: get() / get('receipt_template') */
    static get(key) {
        const data = db.read();
        return key !== undefined ? data[key] : data;
    }

    // ✅ MASALAH #4 FIX: Async with FileLock
    static async update(key, value) {
        const lockFilePath = path.join(__dirname, '../database/setting.lock');
        const release = await FileLock.acquire(lockFilePath);
        
        try {
            const data = db.read();
            
            // Validate
            if (!key || typeof value === 'undefined') {
                throw new Error(`Invalid setting: ${key} = ${value}`);
            }
            
            data[key] = value;
            data._updatedAt = new Date().toISOString();
            
            const success = await db.write(data);
            if (!success) {
                throw new Error('Failed to write settings to disk');
            }
            
            // Clear cache since settings changed
            CacheManager.invalidate('settings');
            
            await Log.add({
                type: 'SETTING_UPDATED',
                key: key,
                timestamp: new Date().toISOString()
            });
            
            return data;
        } catch (err) {
            await Log.add({
                type: 'SETTING_UPDATE_ERROR',
                key: key,
                error: err.message,
                timestamp: new Date().toISOString()
            });
            throw err;
        } finally {
            release();
        }
    }

    // ✅ NEW: Atomic batch update for multiple settings
    static async updateBatch(updates) {
        const lockFilePath = path.join(__dirname, '../database/setting.lock');
        const release = await FileLock.acquire(lockFilePath);
        
        try {
            const data = db.read();
            
            // Validate all updates first
            for (const [key, value] of Object.entries(updates)) {
                if (!key || typeof value === 'undefined') {
                    throw new Error(`Invalid setting: ${key} = ${value}`);
                }
            }
            
            // Apply all updates atomically
            Object.assign(data, updates);
            data._updatedAt = new Date().toISOString();
            
            const success = await db.write(data);
            if (!success) {
                throw new Error('Failed to write settings to disk');
            }
            
            // Clear cache
            CacheManager.invalidate('settings');
            
            await Log.add({
                type: 'SETTING_BATCH_UPDATED',
                keys: Object.keys(updates),
                count: Object.keys(updates).length,
                timestamp: new Date().toISOString()
            });
            
            return data;
        } catch (err) {
            await Log.add({
                type: 'SETTING_BATCH_UPDATE_ERROR',
                count: Object.keys(updates).length,
                error: err.message,
                timestamp: new Date().toISOString()
            });
            throw err;
        } finally {
            release();
        }
    }
}

module.exports = Setting;
