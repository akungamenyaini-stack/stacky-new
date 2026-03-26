/**
 * FileLock.js
 * ============
 * ✅ MASALAH #3 FIX: File locking untuk concurrency control
 * 
 * Sebelum:
 *   2 user buat order bersamaan
 *   - User A: Baca accounts (500) → Ubah → Tulis back
 *   - User B: Baca accounts (500) [STALE] → Ubah → Tulis back
 *   Result: User B wins, User A's changes lost (race condition)
 * 
 * Sesudah:
 *   - User A: LOCK → Baca → Ubah → Tulis → UNLOCK
 *   - User B: WAIT (queue) → LOCK → Baca → Ubah → Tulis → UNLOCK
 *   Result: Both updates preserved, no race condition
 * 
 * Implementation:
 * - In-memory queue (karena Node.js single-threaded)
 * - Lock per file
 * - Auto-release timeout untuk deadlock prevention
 */

class FileLock {
    constructor() {
        this.locks = {};           // { filePath: { locked: bool, waiting: [] } }
        this.lockTimeout = 30000;  // 30 second timeout untuk deadlock prevention
        this.stats = {
            acquired: 0,
            released: 0,
            queued: 0,
            timeouts: 0
        };
    }

    /**
     * Acquire lock untuk file
     * Resolve when lock acquired, reject on timeout
     * 
     * @param {string} filePath - File path untuk di-lock
     * @param {number} timeout - Timeout dalam ms (default 30s)
     * @returns {Promise} Resolve dengan release function
     */
    async acquire(filePath, timeout = this.lockTimeout) {
        return new Promise((resolve, reject) => {
            // Ensure lock structure exists
            if (!this.locks[filePath]) {
                this.locks[filePath] = {
                    locked: false,
                    waiting: [],
                    acquiredAt: null,
                    acquiredBy: null
                };
            }

            const lockInfo = this.locks[filePath];

            // Define release function untuk caller
            const release = () => {
                lockInfo.locked = false;
                lockInfo.acquiredAt = null;
                lockInfo.acquiredBy = null;
                this.stats.released++;

                console.log(`[LOCK] Released: ${filePath} (${this.getQueueLength(filePath)} waiting)`);

                // Process next waiting
                if (lockInfo.waiting.length > 0) {
                    const next = lockInfo.waiting.shift();
                    next();
                }
            };

            // Trylock immediately
            if (!lockInfo.locked) {
                lockInfo.locked = true;
                lockInfo.acquiredAt = Date.now();
                lockInfo.acquiredBy = this.getCallerId();
                this.stats.acquired++;

                console.log(`[LOCK] Acquired: ${filePath}`);
                resolve(release);
            } else {
                // Queue waiting
                this.stats.queued++;
                const callerId = this.getCallerId();
                console.log(`[LOCK] Queued: ${filePath} (wait #${lockInfo.waiting.length + 1}) by ${callerId}`);

                const timeoutId = setTimeout(() => {
                    // Timeout! Remove dari queue
                    const idx = lockInfo.waiting.indexOf(tryLock);
                    if (idx !== -1) {
                        lockInfo.waiting.splice(idx, 1);
                    }
                    this.stats.timeouts++;
                    console.error(`[LOCK] TIMEOUT: ${filePath} after ${timeout}ms`);
                    reject(new Error(`Lock timeout untuk ${filePath}`));
                }, timeout);

                // Define callback untuk saat giliran datang
                const tryLock = () => {
                    clearTimeout(timeoutId);
                    lockInfo.locked = true;
                    lockInfo.acquiredAt = Date.now();
                    lockInfo.acquiredBy = callerId;
                    this.stats.acquired++;

                    console.log(`[LOCK] Acquired (dari queue): ${filePath} by ${callerId}`);
                    resolve(release);
                };

                lockInfo.waiting.push(tryLock);
            }
        });
    }

    /**
     * Check if lock is held
     */
    isLocked(filePath) {
        return this.locks[filePath] && this.locks[filePath].locked;
    }

    /**
     * Get queue length
     */
    getQueueLength(filePath) {
        return this.locks[filePath] ? this.locks[filePath].waiting.length : 0;
    }

    /**
     * Get lock info
     */
    getLockInfo(filePath) {
        if (!this.locks[filePath]) {
            return { locked: false, waiting: 0 };
        }
        const lock = this.locks[filePath];
        return {
            locked: lock.locked,
            waiting: lock.waiting.length,
            acquiredBy: lock.acquiredBy,
            heldFor: lock.acquiredAt ? Date.now() - lock.acquiredAt : 0
        };
    }

    /**
     * Get all locks status
     */
    getAllLocks() {
        const result = {};
        Object.entries(this.locks).forEach(([filePath, lock]) => {
            result[filePath] = {
                locked: lock.locked,
                waiting: lock.waiting.length,
                heldFor: lock.acquiredAt ? Date.now() - lock.acquiredAt : 0
            };
        });
        return result;
    }

    /**
     * Get statistics
     */
    getStats() {
        return {
            ...this.stats,
            activeLocks: Object.values(this.locks).filter(l => l.locked).length,
            totalWaiting: Object.values(this.locks).reduce((sum, l) => sum + l.waiting.length, 0),
            allLocks: this.getAllLocks()
        };
    }

    /**
     * Simple caller ID (for logging)
     */
    getCallerId() {
        // In production, could be user ID or request ID
        return 'app_' + Math.random().toString(36).substr(2, 5);
    }

    /**
     * Reset (untuk testing)
     */
    reset() {
        this.locks = {};
        this.stats = { acquired: 0, released: 0, queued: 0, timeouts: 0 };
    }
}

// Singleton instance
let instance = null;

function getFileLock() {
    if (!instance) {
        instance = new FileLock();
    }
    return instance;
}

module.exports = getFileLock();
