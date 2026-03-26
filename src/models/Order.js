const JSONDriver = require('./JSONDriver');
const Log = require('./Log');
const CacheManager = require('./CacheManager');
const IndexManager = require('./IndexManager');
const TransactionLogger = require('./TransactionLogger');  // ✅ MASALAH #3 FIX
const FileLock = require('./FileLock');                    // ✅ MASALAH #3 FIX

const db = new JSONDriver('database/core/orders.json', { active: [], history: [] });

class Order {
    static getActive() {
        try {
            // ✓ QW-1 OPTIMIZATION: Check cache first
            const cached = CacheManager.get('orders_active');
            if (cached) {
                console.log('[CACHE HIT] orders_active (60s TTL)');
                return cached;
            }

            // Cache miss: read from disk
            const data = db.read();
            const active = data.active || [];
            
            // ✓ QW-2 OPTIMIZATION: Build index for fast lookups
            IndexManager.buildIndex('orders_active', active, 'id');
            
            // Store in cache (60 second TTL)
            CacheManager.set('orders_active', active, 60 * 1000);
            
            return active;
        } catch (err) {
            Log.add('ORDER_READ_ERROR', `Failed to read active orders: ${err.message}`);
            return [];
        }
    }

    static getHistory(limit = 50) {
        try {
            // ✓ QW-1 OPTIMIZATION: Check cache first
            const cached = CacheManager.get('orders_history');
            if (cached) {
                console.log('[CACHE HIT] orders_history (60s TTL)');
                return cached.slice(0, limit);  // Apply limit from cache
            }

            // Cache miss: read from disk
            const data = db.read();
            const history = (data.history || []).slice(0, limit);
            
            // ✓ QW-2 OPTIMIZATION: Build index for fast lookups
            IndexManager.buildIndex('orders_history', history, 'id');
            
            // Store all history in cache (60 second TTL)
            CacheManager.set('orders_history', data.history || [], 60 * 1000);
            
            return history;
        } catch (err) {
            Log.add('ORDER_READ_ERROR', `Failed to read order history: ${err.message}`);
            return [];
        }
    }

    static async addActive(orderData) {
        // ✅ MASALAH #3 FIX: Acquire lock + transaction logging
        const lockFilePath = 'database/core/orders.json';
        let release = null;
        let txid = null;

        try {
            // Step 1: Acquire file lock
            release = await FileLock.acquire(lockFilePath);

            // Step 2: Read current data
            const data = db.read();
            if (!data.active) data.active = [];

            // Step 3: Log transaction PENDING (before actual write)
            data.active.push(orderData);
            txid = TransactionLogger.log('ORDER_ADD_ACTIVE', data.active, 'PENDING');

            // Step 4: Actual write (dengan atomic writes di JSONDriver)
            const success = db.write(data);
            if (!success) {
                throw new Error('Failed to write orders to disk');
            }

            // Step 5: Mark transaction as COMMITTED
            TransactionLogger.commit(txid);

            // Step 6: Invalidate cache
            CacheManager.invalidate('orders_active');
            IndexManager.invalidateIndex('orders_active', 'id');
            console.log('[ORDER] Order added & committed:', orderData.id);

            return true;
        } catch (err) {
            Log.add('ORDER_WRITE_ERROR', `Failed to add active order: ${err.message}`);
            if (txid) {
                TransactionLogger.rollback(txid);
            }
            return false;
        } finally {
            if (release) {
                release();
            }
        }
    }

    static async moveActiveToHistory(orderId, status, extraFields = {}) {
        // ✅ MASALAH #3 FIX: Acquire lock + transaction logging
        const lockFilePath = 'database/core/orders.json';
        let release = null;
        let txid = null;

        try {
            // Step 1: Acquire file lock
            release = await FileLock.acquire(lockFilePath);

            // Step 2: Read & modify data
            const data = db.read();
            if (!data.active) return null;

            // ✓ QW-2 OPTIMIZATION: Use index for O(1) lookup instead of O(n) findIndex
            const idx = IndexManager.findIndexByField('orders_active', 'id', orderId);
            if (idx !== -1) {
                const order = data.active[idx];
                order.status = status;
                Object.assign(order, extraFields);

                if (!data.history) data.history = [];
                data.history.unshift(order);
                data.active.splice(idx, 1);

                // Step 3: Log transaction PENDING (before actual write)
                txid = TransactionLogger.log('ORDER_MOVE_TO_HISTORY', { orderId, status }, 'PENDING');

                // Step 4: Actual write
                const success = db.write(data);
                if (!success) {
                    throw new Error('Failed to write orders to disk');
                }

                // Step 5: Mark transaction as COMMITTED
                TransactionLogger.commit(txid);

                // Step 6: Invalidate cache
                CacheManager.invalidate('orders_active');
                CacheManager.invalidate('orders_history');
                IndexManager.invalidateIndex('orders_active', 'id');
                IndexManager.invalidateIndex('orders_history', 'id');
                console.log('[ORDER] Order moved to history & committed:', orderId);

                return order;
            }
            return null;
        } catch (err) {
            Log.add('ORDER_MOVE_ERROR', `Failed to move order ${orderId} to history: ${err.message}`);
            if (txid) {
                TransactionLogger.rollback(txid);
            }
            return null;
        } finally {
            if (release) {
                release();
            }
        }
    }

    // ✅ MASALAH #5 FIX: Async with FileLock
    static async markAsNotified(orderId) {
        const lockFilePath = 'database/core/orders.json';
        let release = null;

        try {
            // Acquire lock
            release = await FileLock.acquire(lockFilePath);

            const data = db.read();
            
            // ✓ QW-2 OPTIMIZATION: Use index for O(1) lookup
            const idx = IndexManager.findIndexByField('orders_active', 'id', orderId);
            if (idx === -1) {
                throw new Error(`Order not found: ${orderId}`);
            }
            
            data.active[idx].notified = true;
            data.active[idx]._notifiedAt = new Date().toISOString();
            
            const success = await db.write(data);
            if (!success) {
                throw new Error('Failed to write orders to disk');
            }
            
            // ✓ Invalidate cache after write
            CacheManager.invalidate('orders_active');
            IndexManager.invalidateIndex('orders_active', 'id');
            
            await Log.add({
                type: 'ORDER_MARKED_NOTIFIED',
                orderId: orderId,
                timestamp: new Date().toISOString()
            });
            
            console.log('[ORDER] Order marked as notified:', orderId);
            return data.active[idx];
        } catch (err) {
            await Log.add({
                type: 'ORDER_NOTIFY_ERROR',
                orderId: orderId,
                error: err.message,
                timestamp: new Date().toISOString()
            });
            throw err;
        } finally {
            if (release) {
                release();
            }
        }
    }

    /** Update order di active (untuk delay: status, resume_at, receipt_data) */
    // ✅ MASALAH #5 FIX: Async with FileLock
    static async updateActive(orderId, updates) {
        const lockFilePath = 'database/core/orders.json';
        let release = null;

        try {
            // Acquire lock
            release = await FileLock.acquire(lockFilePath);

            const data = db.read();
            if (!data.active) {
                throw new Error('No active orders found');
            }
            
            // ✓ QW-2 OPTIMIZATION: Use index for O(1) lookup
            const idx = IndexManager.findIndexByField('orders_active', 'id', orderId);
            if (idx === -1) {
                throw new Error(`Order not found: ${orderId}`);
            }
            
            // Validate update fields
            const validFields = ['status', 'message', 'notified', 'resume_at', 'receipt_data', 'notes'];
            for (const key of Object.keys(updates)) {
                if (!validFields.includes(key)) {
                    throw new Error(`Invalid field: ${key}`);
                }
            }
            
            Object.assign(data.active[idx], updates);
            data.active[idx]._updatedAt = new Date().toISOString();
            
            const success = await db.write(data);
            if (!success) {
                throw new Error('Failed to write orders to disk');
            }
            
            // ✓ Invalidate cache after write
            CacheManager.invalidate('orders_active');
            IndexManager.invalidateIndex('orders_active', 'id');
            
            await Log.add({
                type: 'ORDER_UPDATED',
                orderId: orderId,
                updates: Object.keys(updates),
                timestamp: new Date().toISOString()
            });
            
            console.log('[ORDER] Order updated:', orderId, updates);
            return data.active[idx];
        } catch (err) {
            await Log.add({
                type: 'ORDER_UPDATE_ERROR',
                orderId: orderId,
                error: err.message,
                timestamp: new Date().toISOString()
            });
            throw err;
        } finally {
            if (release) {
                release();
            }
        }
    }

    /** Find order by ID (cek di active atau history) */
    static findById(orderId) {
        const data = db.read();
        
        // ✓ QW-2 OPTIMIZATION: Try index first (O(1))
        let idx = IndexManager.findIndexByField('orders_active', 'id', orderId);
        if (idx !== -1) {
            return data.active ? data.active[idx] : null;
        }
        
        // Fallback: linear search if index not available
        let order = data.active ? data.active.find(o => o.id === orderId) : null;
        if (order) return order;
        
        // Check history with index
        idx = IndexManager.findIndexByField('orders_history', 'id', orderId);
        if (idx !== -1) {
            return data.history ? data.history[idx] : null;
        }
        
        // Fallback: linear search in history
        order = data.history ? data.history.find(o => o.id === orderId) : null;
        return order || null;
    }

    /** Find order by Digiflazz ref_id */
    static findByRefId(refId) {
        const data = db.read();
        
        // Cek di active dulu
        let order = data.active ? data.active.find(o => o.digiflazz_ref_id === refId) : null;
        if (order) return order;
        
        // Cek di history
        order = data.history ? data.history.find(o => o.digiflazz_ref_id === refId) : null;
        return order || null;
    }
}

module.exports = Order;