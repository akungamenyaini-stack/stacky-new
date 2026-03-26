const JSONDriver = require('./JSONDriver');
const FileLock = require('./FileLock');
const Log = require('./Log');
const path = require('path');

const db = new JSONDriver('database/core/order_status_tracker.json', { 
    processed: {},    // keyed by ref_id
    failed: {},       // keyed by ref_id
    pending: {}       // keyed by ref_id (waiting for status change)
});

class OrderStatusTracker {
    /**
     * Record a transaction as processed with account update
     * ✅ MASALAH #6 FIX: Async with FileLock
     * 
     * @param {string} ref_id - Unique transaction ID
     * @param {object} details - { nick, user_id, api_status, diamond_added, days_added, etc }
     */
    static async recordProcessed(ref_id, details) {
        const lockFilePath = path.join(__dirname, '../database/tracker.lock');
        let release = null;

        try {
            if (!ref_id || typeof ref_id !== 'string') {
                throw new Error('Invalid ref_id: must be a non-empty string');
            }

            release = await FileLock.acquire(lockFilePath);

            const data = db.read();
            
            // Record as processed with full details
            data.processed = data.processed || {};
            data.processed[ref_id] = {
                ref_id: ref_id,
                nick: details.nick || details.buyer_name || '-',
                user_id: details.user_id || '-',
                amount_packs: parseInt(details.amount_packs || 1, 10),
                api_status: 'success',
                account_updated: true,
                diamond_added: parseInt(details.diamond_added || 80, 10),
                days_added: parseInt(details.days_added || 7, 10),
                processed_at: Date.now(),
                _recordedAt: new Date().toISOString(),
                processed_by: 'order-status-checker',
                note: details.note || 'Account inventory updated successfully'
            };

            // Remove from pending/failed if exists
            if (data.pending) delete data.pending[ref_id];
            if (data.failed) delete data.failed[ref_id];

            const success = await db.write(data);
            if (!success) {
                throw new Error('Failed to write tracker to disk');
            }

            await Log.add({
                type: 'TRACKER_PROCESSED',
                ref_id: ref_id,
                nick: details.nick || '-',
                timestamp: new Date().toISOString()
            });

            console.log(`[TRACKER] ✓ Recorded processed: ${ref_id} (nick=${details.nick})`);
            return true;

        } catch (error) {
            await Log.add({
                type: 'TRACKER_PROCESSED_ERROR',
                ref_id: ref_id,
                error: error.message,
                timestamp: new Date().toISOString()
            });
            console.error('[TRACKER] Error recording processed:', error.message);
            return false;
        } finally {
            if (release) {
                release();
            }
        }
    }

    /**
     * Record a transaction as failed (no account update)
     * ✅ MASALAH #6 FIX: Async with FileLock
     */
    static async recordFailed(ref_id, details) {
        const lockFilePath = path.join(__dirname, '../database/tracker.lock');
        let release = null;

        try {
            if (!ref_id || typeof ref_id !== 'string') {
                throw new Error('Invalid ref_id: must be a non-empty string');
            }

            release = await FileLock.acquire(lockFilePath);

            const data = db.read();

            data.failed = data.failed || {};
            data.failed[ref_id] = {
                ref_id: ref_id,
                nick: details.nick || details.buyer_name || '-',
                user_id: details.user_id || '-',
                api_status: 'failed',
                account_updated: false,
                failed_at: Date.now(),
                _recordedAt: new Date().toISOString(),
                failure_reason: details.failure_reason || 'Transaction failed',
                note: details.note || 'No account update performed'
            };

            // Remove from pending/processed if exists
            if (data.pending) delete data.pending[ref_id];
            if (data.processed) delete data.processed[ref_id];

            const success = await db.write(data);
            if (!success) {
                throw new Error('Failed to write tracker to disk');
            }

            await Log.add({
                type: 'TRACKER_FAILED',
                ref_id: ref_id,
                nick: details.nick || '-',
                reason: details.failure_reason || '-',
                timestamp: new Date().toISOString()
            });

            console.log(`[TRACKER] ✓ Recorded failed: ${ref_id} - ${details.failure_reason}`);
            return true;

        } catch (error) {
            await Log.add({
                type: 'TRACKER_FAILED_ERROR',
                ref_id: ref_id,
                error: error.message,
                timestamp: new Date().toISOString()
            });
            console.error('[TRACKER] Error recording failed:', error.message);
            return false;
        } finally {
            if (release) {
                release();
            }
        }
    }

    /**
     * Record a transaction as pending (waiting for status change)
     * ✅ MASALAH #6 FIX: Async with FileLock
     */
    static async recordPending(ref_id, details) {
        const lockFilePath = path.join(__dirname, '../database/tracker.lock');
        let release = null;

        try {
            if (!ref_id || typeof ref_id !== 'string') {
                throw new Error('Invalid ref_id: must be a non-empty string');
            }

            release = await FileLock.acquire(lockFilePath);

            const data = db.read();

            data.pending = data.pending || {};
            data.pending[ref_id] = {
                ref_id: ref_id,
                nick: details.nick || details.buyer_name || '-',
                user_id: details.user_id || '-',
                api_status: 'pending',
                account_updated: false,
                first_seen_at: Date.now(),
                last_checked_at: Date.now(),
                _recordedAt: new Date().toISOString(),
                note: details.note || 'Waiting for status change'
            };

            // Remove from processed/failed if exists (status changed!)
            if (data.processed) delete data.processed[ref_id];
            if (data.failed) delete data.failed[ref_id];

            const success = await db.write(data);
            if (!success) {
                throw new Error('Failed to write tracker to disk');
            }

            await Log.add({
                type: 'TRACKER_PENDING',
                ref_id: ref_id,
                nick: details.nick || '-',
                timestamp: new Date().toISOString()
            });

            console.log(`[TRACKER] ✓ Recorded pending: ${ref_id} (waiting for completion)`);
            return true;

        } catch (error) {
            await Log.add({
                type: 'TRACKER_PENDING_ERROR',
                ref_id: ref_id,
                error: error.message,
                timestamp: new Date().toISOString()
            });
            console.error('[TRACKER] Error recording pending:', error.message);
            return false;
        } finally {
            if (release) {
                release();
            }
        }
    }

    /**
     * Cleanup old entries (> 30 days)
     * ✅ NEW: Automatic cleanup for bounded storage
     */
    static async cleanup() {
        const lockFilePath = path.join(__dirname, '../database/tracker.lock');
        let release = null;

        try {
            release = await FileLock.acquire(lockFilePath);

            const thirtyDaysAgo = Date.now() - (30 * 24 * 60 * 60 * 1000);
            const data = db.read();
            
            let removedCount = 0;

            // Cleanup processed entries
            if (data.processed) {
                const processedKeys = Object.keys(data.processed);
                for (const key of processedKeys) {
                    const record = data.processed[key];
                    const timestamp = record.processed_at || record._recordedAt;
                    if (timestamp && timestamp < thirtyDaysAgo) {
                        delete data.processed[key];
                        removedCount++;
                    }
                }
            }

            // Cleanup failed entries
            if (data.failed) {
                const failedKeys = Object.keys(data.failed);
                for (const key of failedKeys) {
                    const record = data.failed[key];
                    const timestamp = record.failed_at || record._recordedAt;
                    if (timestamp && timestamp < thirtyDaysAgo) {
                        delete data.failed[key];
                        removedCount++;
                    }
                }
            }

            // Pending entries: keep longer (60 days) as they might still change
            if (data.pending) {
                const sixtyDaysAgo = Date.now() - (60 * 24 * 60 * 60 * 1000);
                const pendingKeys = Object.keys(data.pending);
                for (const key of pendingKeys) {
                    const record = data.pending[key];
                    const timestamp = record.first_seen_at || record._recordedAt;
                    if (timestamp && timestamp < sixtyDaysAgo) {
                        delete data.pending[key];
                        removedCount++;
                    }
                }
            }

            // Write if anything was removed
            if (removedCount > 0) {
                const success = await db.write(data);
                if (!success) {
                    throw new Error('Failed to write tracker after cleanup');
                }

                await Log.add({
                    type: 'TRACKER_CLEANUP',
                    recordsRemoved: removedCount,
                    timestamp: new Date().toISOString()
                });

                console.log(`[TRACKER] ✓ Cleanup completed: removed ${removedCount} old entries`);
            }

            return removedCount;

        } catch (error) {
            await Log.add({
                type: 'TRACKER_CLEANUP_ERROR',
                error: error.message,
                timestamp: new Date().toISOString()
            });
            console.error('[TRACKER] Error during cleanup:', error.message);
            return 0;
        } finally {
            if (release) {
                release();
            }
        }
    }

    /**
     * Check if transaction is already processed
     * Returns: null (not found) | 'processed' | 'failed' | 'pending'
     */
    static getStatus(ref_id) {
        try {
            if (!ref_id || typeof ref_id !== 'string') return null;

            const data = db.read();

            if (data.processed && data.processed[ref_id]) return 'processed';
            if (data.failed && data.failed[ref_id]) return 'failed';
            if (data.pending && data.pending[ref_id]) return 'pending';
            
            return null;
        } catch (error) {
            console.error('[TRACKER] Error in getStatus:', error.message);
            return null;
        }
    }

    /**
     * Get details of a recorded transaction
     */
    static getDetails(ref_id) {
        try {
            if (!ref_id || typeof ref_id !== 'string') return null;

            const data = db.read();

            if (data.processed && data.processed[ref_id]) {
                return { ...data.processed[ref_id], status: 'processed' };
            }
            if (data.failed && data.failed[ref_id]) {
                return { ...data.failed[ref_id], status: 'failed' };
            }
            if (data.pending && data.pending[ref_id]) {
                return { ...data.pending[ref_id], status: 'pending' };
            }

            return null;
        } catch (error) {
            console.error('[TRACKER] Error in getDetails:', error.message);
            return null;
        }
    }

    /**
     * Get all processed transactions
     */
    static getProcessed() {
        try {
            const data = db.read();
            return data.processed || {};
        } catch (error) {
            console.error('[TRACKER] Error in getProcessed:', error.message);
            return {};
        }
    }

    /**
     * Get all failed transactions
     */
    static getFailed() {
        try {
            const data = db.read();
            return data.failed || {};
        } catch (error) {
            console.error('[TRACKER] Error in getFailed:', error.message);
            return {};
        }
    }

    /**
     * Get all pending transactions
     */
    static getPending() {
        try {
            const data = db.read();
            return data.pending || {};
        } catch (error) {
            console.error('[TRACKER] Error in getPending:', error.message);
            return {};
        }
    }

    /**
     * Initialize from TopupHistory (on app startup)
     * Scan existing topup history and build tracker state
     */
    static initializeFromHistory(topupHistoryEntries) {
        try {
            if (!Array.isArray(topupHistoryEntries)) {
                console.warn('[TRACKER] initializeFromHistory: entries is not an array');
                return false;
            }

            const data = db.read();
            const processed = data.processed || {};
            const failed = data.failed || {};
            const pending = data.pending || {};

            let initializedCount = 0;

            for (const entry of topupHistoryEntries) {
                const ref_id = entry.ref_id;
                
                // Skip if already tracked
                if (processed[ref_id] || failed[ref_id] || pending[ref_id]) {
                    continue;
                }

                // Skip if no ref_id
                if (!ref_id) continue;

                // Extract nick and user_id from target_data
                let nick = entry.buyer_name || '-';
                let user_id = '-';
                
                if (entry.target_data && entry.target_data.includes('/')) {
                    const parts = entry.target_data.split('/');
                    user_id = (parts[0] || '').trim();
                    nick = (parts[1] || nick).trim();
                }

                // Categorize based on status
                const status = (entry.status || '').toLowerCase().trim();

                if (status === 'success') {
                    processed[ref_id] = {
                        ref_id: ref_id,
                        nick: nick,
                        user_id: user_id,
                        amount_packs: parseInt(entry.amount || 1, 10),
                        api_status: 'success',
                        account_updated: true,
                        diamond_added: 80,
                        days_added: 7,
                        processed_at: Date.now(),
                        processed_by: 'initialization',
                        note: 'Initialized from existing history'
                    };
                    initializedCount++;
                } else if (status === 'failed') {
                    failed[ref_id] = {
                        ref_id: ref_id,
                        nick: nick,
                        user_id: user_id,
                        api_status: 'failed',
                        account_updated: false,
                        failed_at: Date.now(),
                        failure_reason: entry.note || 'Transaction failed',
                        note: 'Initialized from existing history'
                    };
                    initializedCount++;
                } else if (status === 'pending') {
                    pending[ref_id] = {
                        ref_id: ref_id,
                        nick: nick,
                        user_id: user_id,
                        api_status: 'pending',
                        account_updated: false,
                        first_seen_at: Date.now(),
                        last_checked_at: Date.now(),
                        note: 'Initialized from existing history'
                    };
                    initializedCount++;
                }
            }

            // Write back if any updates
            if (initializedCount > 0) {
                data.processed = processed;
                data.failed = failed;
                data.pending = pending;
                db.write(data);
                console.log(`[TRACKER] ✓ Initialized with ${initializedCount} entries from TopupHistory`);
            } else {
                console.log('[TRACKER] ℹ No new entries to initialize');
            }

            return true;

        } catch (error) {
            console.error('[TRACKER] Error in initializeFromHistory:', error.message);
            return false;
        }
    }

    /**
     * Get statistics
     */
    static getStats() {
        try {
            const data = db.read();
            return {
                processed_count: Object.keys(data.processed || {}).length,
                failed_count: Object.keys(data.failed || {}).length,
                pending_count: Object.keys(data.pending || {}).length,
                total: (Object.keys(data.processed || {}).length + 
                        Object.keys(data.failed || {}).length + 
                        Object.keys(data.pending || {}).length)
            };
        } catch (error) {
            console.error('[TRACKER] Error in getStats:', error.message);
            return { processed_count: 0, failed_count: 0, pending_count: 0, total: 0 };
        }
    }
}

module.exports = OrderStatusTracker;
