const JSONDriver = require('./JSONDriver');
const FileLock = require('./FileLock');

const db = new JSONDriver('database/core/logs.json', { audit: [] });

class Log {
    static getAll() {
        return db.read().audit || [];
    }

    /**
     * ✅ MASALAH #2 FIX: Log.add() now async with FileLock protection
     * Usage: 
     *   - await Log.add(action, details) in async context
     *   - Log.add(action, details).catch(err => {}) in non-async context
     */
    static async add(action, details) {
        const lockFilePath = 'database/core/logs.json';
        let release = null;

        try {
            // Step 1: Acquire file lock
            release = await FileLock.acquire(lockFilePath);

            // Step 2: Read, modify, write
            const data = db.read();
            if (!data.audit) data.audit = [];

            const newLog = {
                time: new Date().toLocaleString('id-ID'),
                action: action,
                details: details,
                _timestamp: Date.now()  // ← Add timestamp for TTL cleanup
            };

            data.audit.unshift(newLog);
            
            // Enhanced cleanup: Keep entries from last 30 days OR max 200 entries
            const thirtyDaysAgo = Date.now() - (30 * 24 * 60 * 60 * 1000);
            data.audit = data.audit.filter(entry => {
                return entry._timestamp > thirtyDaysAgo && data.audit.indexOf(entry) < 200;
            });

            db.write(data);
            return true;
        } catch (err) {
            console.error('[LOG ERROR]', err.message);
            // Fallback: still log to console
            console.log(`[FALLBACK LOG] ${action}: ${details}`);
            return false;
        } finally {
            // Step 3: Always release lock
            if (release) {
                release();
            }
        }
    }
}

module.exports = Log;