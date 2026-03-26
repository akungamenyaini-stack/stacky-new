/**
 * PendingTransactionChecker.js
 * ===========================
 * Background service yang secara otomatis check status transaksi pending.
 * 
 * NEW APPROACH:
 * - Scan SEMUA TopupHistory entries, bukan hanya yang status="pending"
 * - Cek OrderStatusTracker untuk tahu apakah sudah diproses
 * - Jika belum: process berdasarkan status saat ini
 * - Record hasil di OrderStatusTracker untuk prevent duplikasi
 * 
 * Keamanan:
 * - No duplicate updates (checked against tracker)
 * - Safe on restart (rebuild state dari TopupHistory)
 * - Audit trail lengkap (all decisions logged)
 */

const DigiflazzService = require('./DigiflazzService');
const TopupHistory = require('../models/TopupHistory');
const Order = require('../models/Order');
const Account = require('../models/Account');
const OrderStatusTracker = require('../models/OrderStatusTracker');
const TransactionAudit = require('../models/TransactionAudit');

class PendingTransactionChecker {
    constructor() {
        this.checkInterval = 60 * 1000; // 1 menit (Digiflazz minimal recommendation)
        this.isRunning = false;
        this.timerId = null;
        this.checkHistory = {}; // track last status for each ref_id
        
        /**
         * REQUIRE_APPROVAL: Set to true if you want manual approval before auto-processing
         * Default: false (process automatically, audit tracks what was done)
         */
        this.REQUIRE_APPROVAL = false;
    }

    /**
     * Mulai background checker
     */
    start() {
        if (this.isRunning) {
            return;
        }

        this.isRunning = true;
        
        // Jalankan sekali immediately, then set interval
        this.checkPendingTransactions();
        this.timerId = setInterval(() => {
            this.checkPendingTransactions();
        }, this.checkInterval);
    }

    /**
     * Hentikan background checker
     */
    stop() {
        if (!this.isRunning) return;
        
        this.isRunning = false;
        if (this.timerId) {
            clearInterval(this.timerId);
            this.timerId = null;
        }
        console.log('[PENDING CHECK] ⏹️  Stopped');
    }

    /**
     * MAIN: Scan semua TopupHistory dan process yang belum ditrack
     * 
     * PENTING: Untuk pending → HARUS call API untuk check status perubahan!
     */
    async checkPendingTransactions() {
        try {
            // Get ALL entries dari TopupHistory
            const allEntries = TopupHistory.getAll() || [];
            
            if (allEntries.length === 0) {
                return;
            }
            
            console.log(`[PENDING CHECKER] Scanning ${allEntries.length} total transaction(s)`);
            
            let processedCount = 0;
            let skippedCount = 0;
            let checkedPendingCount = 0;
            
            for (const entry of allEntries) {
                const ref_id = entry.ref_id;
                if (!ref_id) continue;
                
                const apiStatus = (entry.status || '').toLowerCase().trim();
                
                // ===== CRITICAL: Check if transaction is ALREADY TRACKED in any state =====
                // Skip if we already processed, failed, or are waiting for this ref_id
                const trackerStatus = OrderStatusTracker.getStatus(ref_id);
                if (trackerStatus) {
                    // Already in tracker with status: 'processed' | 'failed' | 'pending'
                    // Don't process again - avoid duplicates!
                    skippedCount++;
                    continue;
                }
                
                // ===== CHECK: Approval/Audit status =====
                // If REQUIRE_APPROVAL = true: only process approved transactions
                if (this.REQUIRE_APPROVAL) {
                    const auditStatus = TransactionAudit.getStatus(ref_id);
                    
                    if (!auditStatus) {
                        // Mark as pending_audit if not yet in audit database
                        TransactionAudit.setPendingAudit(ref_id, 'New transaction awaiting approval');
                        skippedCount++;
                        continue;
                    }
                    
                    if (auditStatus === 'rejected') {
                        // Rejected transactions: skip permanently
                        skippedCount++;
                        continue;
                    }
                    
                    if (auditStatus === 'pending_audit') {
                        // Awaiting approval: skip for now
                        skippedCount++;
                        continue;
                    }
                    
                    // auditStatus === 'approved': proceed with processing
                }
                
                // ============================================
                // CASE 1: Status is PENDING
                // → MUST call API to check current status!
                // ============================================
                if (apiStatus === 'pending') {
                    checkedPendingCount++;
                    
                    // Call API to check if status changed from pending
                    const apiResult = await this.checkAndUpdateStatusFromAPI(entry);
                    if (apiResult) {
                        // Status changed! Now process
                        processedCount++;
                    }
                }
                
                // ============================================
                // CASE 2: Status is SUCCESS
                // → Process directly (no need to check API)
                // ============================================
                else if (apiStatus === 'success') {
                    // NOT in tracker yet, so process for first time
                    const success = await this.processSuccessfulTransaction(entry);
                    if (success) processedCount++;
                }
                
                // ============================================
                // CASE 3: Status is FAILED
                // → Record as failed, no processing
                // ============================================
                else if (apiStatus === 'failed') {
                    // NOT in tracker yet, so record failure
                    this.recordFailedTransaction(entry);
                    processedCount++;
                }
            }
            
            if (processedCount > 0 || checkedPendingCount > 0) {
                console.log(`[PENDING CHECKER] ✓ Processed ${processedCount}, Checked ${checkedPendingCount} pending, Skipped ${skippedCount}`);
            }
            
        } catch (error) {
            console.error('[PENDING CHECK ERROR]', error.message);
        }
    }

    /**
     * Check pending transaction status via API
     * If status changed → update TopupHistory and process
     */
    async checkAndUpdateStatusFromAPI(entry) {
        try {
            const refId = entry.ref_id;
            const oldStatus = entry.status;
            
            // Avoid checking same ref_id terlalu frequent (30 second cooldown)
            const lastCheckTime = this.checkHistory[refId];
            if (lastCheckTime && Date.now() - lastCheckTime < 30 * 1000) {
                return false;  // Skip, too recent
            }
            
            // ===== CRITICAL: Call Digiflazz API =====
            const result = await DigiflazzService.checkTransactionStatus(refId);
            this.checkHistory[refId] = Date.now();
            
            if (!result.success) {
                console.log(`[API CHECK] ${refId}: API call failed - ${result.message}`);
                return false;
            }

            const newStatus = result.status;
            
            // Status tidak berubah
            if (newStatus === oldStatus) {
                return false;  // Nothing changed
            }

            // ===== STATUS BERUBAH! =====
            console.log(`[STATUS CHANGED] ${refId}`);
            console.log(`                 "${oldStatus}" → "${newStatus}"`);
            
            // Update TopupHistory dengan status baru
            this.recordStatusUpdate(entry, newStatus);
            
            // Jika berubah ke success → process inventory update
            if (newStatus === 'success') {
                await this.processSuccessfulTransaction(entry);
                return true;
            }
            
            // Jika berubah ke failed → record failed
            if (newStatus === 'failed') {
                this.recordFailedTransaction(entry);
                return true;
            }
            
            return false;
            
        } catch (error) {
            console.error(`[API CHECK ERROR] ${entry.ref_id}:`, error.message);
            return false;
        }
    }

    /**
     * Record status update di TopupHistory
     * Updates EXISTING entry instead of creating duplicate
     */
    recordStatusUpdate(originalEntry, newStatus) {
        const refId = originalEntry.ref_id;
        const oldStatus = originalEntry.status;
        
        // ===== UPDATE existing entry, don't add duplicate =====
        const updated = TopupHistory.updateStatus(refId, newStatus);
        
        if (updated) {
            console.log(`[STATUS UPDATE] ${refId}: ${oldStatus} → ${newStatus}`);
            return true;
        } else {
            console.warn(`[STATUS UPDATE] WARNING: Could not find entry to update: ${refId}`);
            return false;
        }
    }

    /**
     * Record a failed transaction in tracker
     */
    recordFailedTransaction(entry) {
        try {
            const ref_id = entry.ref_id;
            let userInfo = { user_id: '-', nick: '-' };
            
            // Parse target_data: "userID / nick"
            if (entry.target_data && entry.target_data.includes('/')) {
                const parts = entry.target_data.split('/');
                userInfo.user_id = (parts[0] || '').trim();
                userInfo.nick = (parts[1] || '').trim();
            } else if (entry.buyer_name) {
                userInfo.nick = entry.buyer_name;
            }
            
            const failureReason = entry.note || 'Transaction failed';
            
            OrderStatusTracker.recordFailed(ref_id, {
                nick: userInfo.nick,
                user_id: userInfo.user_id,
                failure_reason: failureReason,
                note: `Recorded as failed: ${failureReason}`
            });
            
            console.log(`[PENDING CHECKER] ✓ Recorded failed: ${ref_id} (nick=${userInfo.nick})`);
            return true;
            
        } catch (error) {
            console.error(`[PENDING CHECKER] Error recording failed ${entry.ref_id}:`, error.message);
            return false;
        }
    }

    /**
     * Process a successful transaction (update inventory)
     */
    async processSuccessfulTransaction(entry) {
        try {
            const ref_id = entry.ref_id;
            
            console.log(`\n[INVENTORY UPDATE] Processing success for ref_id=${ref_id}`);
            
            // Extract buyer nick dan user_id dari target_data
            let buyerNick = '-';
            let userID = '-';
            
            if (entry.target_data && entry.target_data.includes('/')) {
                const parts = entry.target_data.split('/');
                userID = (parts[0] || '').trim();
                buyerNick = (parts[1] || '').trim();
            }
            
            // Fallback ke buyer_name jika nick tidak terextract
            if (!buyerNick || buyerNick === '-') {
                buyerNick = (entry.buyer_name || '').trim();
            }
            
            if (!buyerNick || buyerNick === '-') {
                console.warn(`[INVENTORY UPDATE] ⚠️  Cannot extract nick from target_data="${entry.target_data}"`);
                
                // Catat sebagai failed (tidak bisa update tanpa nick)
                OrderStatusTracker.recordFailed(ref_id, {
                    nick: '-',
                    user_id: userID,
                    failure_reason: 'Cannot extract character nick',
                    note: 'Missing target data'
                });
                
                // Also record failure in audit
                TransactionAudit.reject(ref_id, 'auto-processor', 'Cannot extract character nick from target_data');
                
                return false;
            }
            
            console.log(`[INVENTORY UPDATE] Nick: "${buyerNick}", UserID: "${userID}"`);

            // Update inventory
            const packs = parseInt(entry.amount || 1, 10);
            console.log(`[INVENTORY UPDATE] Calling Account.applyDigiSuccess("${buyerNick}", ${packs})...`);
            const updateResult = Account.applyDigiSuccess(buyerNick, packs);
            
            if (!updateResult.success) {
                console.warn(`[INVENTORY UPDATE] ❌ Account update failed: ${updateResult.message}`);
                
                // Catat sebagai failed (account tidak ditemukan atau gagal)
                OrderStatusTracker.recordFailed(ref_id, {
                    nick: buyerNick,
                    user_id: userID,
                    failure_reason: updateResult.message || 'Account not found',
                    note: 'Inventory update failed'
                });
                
                // Reject in audit system
                TransactionAudit.reject(ref_id, 'auto-processor', updateResult.message || 'Account not found');
                
                return false;
            }
            
            console.log(`[INVENTORY UPDATE] ✓ Success: +${updateResult.addedReal} diamond, +${updateResult.addedReal / 80 * 7 | 0} days`);
            
            // Try move order to history (optional)
            let orderMoved = false;
            if (entry.order_id && entry.order_id !== '-') {
                const order = Order.findById(entry.order_id);
                if (order) {
                    Order.moveActiveToHistory(order.id, 'completed', {
                        completed_at: Date.now(),
                        digiflazz_ref_id: ref_id,
                        buyer_nick: buyerNick,
                        final_status: 'success'
                    });
                    console.log(`[INVENTORY UPDATE] ✓ Order moved: ${order.id}`);
                    orderMoved = true;
                }
            }
            
            // Try by ref_id if order_id not found
            if (!orderMoved && entry.ref_id) {
                const order = Order.findByRefId(entry.ref_id);
                if (order) {
                    Order.moveActiveToHistory(order.id, 'completed', {
                        completed_at: Date.now(),
                        digiflazz_ref_id: ref_id,
                        buyer_nick: buyerNick,
                        final_status: 'success'
                    });
                    console.log(`[INVENTORY UPDATE] ✓ Order moved by ref_id: ${order.id}`);
                    orderMoved = true;
                }
            }
            
            if (!orderMoved) {
                console.log(`[INVENTORY UPDATE] ℹ Order not found (ok for lunasi topups)`);
            }
            
            // CRITICAL: Record as processed ONLY after successful account update
            OrderStatusTracker.recordProcessed(ref_id, {
                nick: buyerNick,
                user_id: userID,
                amount_packs: packs,
                diamond_added: updateResult.addedReal,
                days_added: updateResult.addedReal / 80 * 7 | 0,
                note: `Account updated successfully. Paid debt: Rp ${updateResult.paidDebt}`
            });
            
            // Also record in audit system (for tracking all processed transactions)
            TransactionAudit.approve(ref_id, 'auto-processor', `Auto-processed: ${packs} pack(s) → nick="${buyerNick}"`);
            
            console.log(`[INVENTORY UPDATE] ✓ Recorded as processed in tracker\n`);
            return true;
            
        } catch (error) {
            console.error(`[INVENTORY UPDATE ERROR] ${entry.ref_id}:`, error.message);
            return false;
        }
    }
}

// Export singleton
module.exports = new PendingTransactionChecker();
