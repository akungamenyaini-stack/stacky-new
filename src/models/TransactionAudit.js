const JSONDriver = require('./JSONDriver');

/**
 * TransactionAudit.js
 * ===================
 * Sistem audit untuk kontrol manual proses transaction.
 * 
 * Sebelum auto-process, sistem cek database ini:
 * - approved: Siap diproses
 * - rejected: Jangan diproses
 * - pending_audit: Menunggu review manual
 * 
 * Fitur:
 * - Manual approval sebelum account update
 * - Prevent auto-process tanpa approval
 * - Audit trail lengkap siapa dan kapan approve/reject
 */

const db = new JSONDriver('database/core/transaction_audit.json', {
    entries: [],  // Array of { ref_id, status: approved|rejected|pending_audit, ... }
    last_updated: Date.now()
});

class TransactionAudit {
    /**
     * Get audit status untuk transaction
     * Returns: 'approved' | 'rejected' | 'pending_audit' | null (not found)
     */
    static getStatus(ref_id) {
        try {
            if (!ref_id) return null;
            const data = db.read();
            const entry = (data.entries || []).find(e => e.ref_id === ref_id);
            return entry ? entry.audit_status : null;
        } catch (error) {
            console.error('[AUDIT] Error in getStatus:', error.message);
            return null;
        }
    }

    /**
     * Check if transaction APPROVED for processing
     */
    static isApproved(ref_id) {
        return this.getStatus(ref_id) === 'approved';
    }

    /**
     * Check if transaction REJECTED
     */
    static isRejected(ref_id) {
        return this.getStatus(ref_id) === 'rejected';
    }

    /**
     * Approve transaction for auto-processing
     */
    static approve(ref_id, approvedBy = 'system', reason = '') {
        try {
            if (!ref_id) {
                console.error('[AUDIT] Cannot approve: ref_id required');
                return false;
            }

            const data = db.read();
            if (!data.entries) data.entries = [];

            // Find or create entry
            let entry = data.entries.find(e => e.ref_id === ref_id);
            
            if (!entry) {
                entry = {
                    ref_id,
                    audit_status: 'approved',
                    approved_at: Date.now(),
                    approved_by: approvedBy,
                    approval_reason: reason,
                    history: []
                };
                data.entries.push(entry);
            } else {
                entry.history = entry.history || [];
                entry.history.push({
                    action: 'approved',
                    previous_status: entry.audit_status,
                    timestamp: Date.now(),
                    by: approvedBy,
                    reason
                });
                entry.audit_status = 'approved';
                entry.approved_at = Date.now();
                entry.approved_by = approvedBy;
                entry.approval_reason = reason;
            }

            data.last_updated = Date.now();
            db.write(data);

            console.log(`[AUDIT] ✓ Approved: ${ref_id} (by: ${approvedBy})`);
            return true;

        } catch (error) {
            console.error('[AUDIT] Error approving:', error.message);
            return false;
        }
    }

    /**
     * Reject transaction - don't process
     */
    static reject(ref_id, rejectedBy = 'system', reason = '') {
        try {
            if (!ref_id) {
                console.error('[AUDIT] Cannot reject: ref_id required');
                return false;
            }

            const data = db.read();
            if (!data.entries) data.entries = [];

            let entry = data.entries.find(e => e.ref_id === ref_id);
            
            if (!entry) {
                entry = {
                    ref_id,
                    audit_status: 'rejected',
                    rejected_at: Date.now(),
                    rejected_by: rejectedBy,
                    rejection_reason: reason,
                    history: []
                };
                data.entries.push(entry);
            } else {
                entry.history = entry.history || [];
                entry.history.push({
                    action: 'rejected',
                    previous_status: entry.audit_status,
                    timestamp: Date.now(),
                    by: rejectedBy,
                    reason
                });
                entry.audit_status = 'rejected';
                entry.rejected_at = Date.now();
                entry.rejected_by = rejectedBy;
                entry.rejection_reason = reason;
            }

            data.last_updated = Date.now();
            db.write(data);

            console.log(`[AUDIT] ✓ Rejected: ${ref_id} (by: ${rejectedBy})`);
            return true;

        } catch (error) {
            console.error('[AUDIT] Error rejecting:', error.message);
            return false;
        }
    }

    /**
     * Mark as pending_audit (awaiting manual review)
     */
    static setPendingAudit(ref_id, reason = 'Menunggu review') {
        try {
            if (!ref_id) return false;

            const data = db.read();
            if (!data.entries) data.entries = [];

            let entry = data.entries.find(e => e.ref_id === ref_id);
            
            if (!entry) {
                entry = {
                    ref_id,
                    audit_status: 'pending_audit',
                    pending_audit_at: Date.now(),
                    pending_reason: reason,
                    history: []
                };
                data.entries.push(entry);
            } else {
                entry.history = entry.history || [];
                entry.history.push({
                    action: 'pending_audit',
                    previous_status: entry.audit_status,
                    timestamp: Date.now(),
                    reason
                });
                entry.audit_status = 'pending_audit';
                entry.pending_audit_at = Date.now();
                entry.pending_reason = reason;
            }

            data.last_updated = Date.now();
            db.write(data);

            console.log(`[AUDIT] ⏳ Marked pending_audit: ${ref_id}`);
            return true;

        } catch (error) {
            console.error('[AUDIT] Error setting pending_audit:', error.message);
            return false;
        }
    }

    /**
     * Get audit entry with full history
     */
    static getDetails(ref_id) {
        try {
            if (!ref_id) return null;
            const data = db.read();
            return (data.entries || []).find(e => e.ref_id === ref_id) || null;
        } catch (error) {
            console.error('[AUDIT] Error in getDetails:', error.message);
            return null;
        }
    }

    /**
     * Get ALL audit entries (for dashboard)
     */
    static getAll() {
        try {
            const data = db.read();
            return data.entries || [];
        } catch (error) {
            console.error('[AUDIT] Error in getAll:', error.message);
            return [];
        }
    }

    /**
     * Get entries by audit status
     */
    static getByStatus(status) {
        try {
            const data = db.read();
            return (data.entries || []).filter(e => e.audit_status === status);
        } catch (error) {
            console.error('[AUDIT] Error in getByStatus:', error.message);
            return [];
        }
    }

    /**
     * Initialize audit entries from TopupHistory
     * Automatic: all new transactions marked as pending_audit by default
     * (requires manual approval before auto-process)
     */
    static initializeFromTopupHistory() {
        try {
            const TopupHistory = require('./TopupHistory');
            const allTransactions = TopupHistory.getAll();
            const data = db.read();
            if (!data.entries) data.entries = [];

            let addedCount = 0;
            for (const trans of allTransactions) {
                const ref_id = trans.ref_id;
                if (!ref_id) continue;

                // Check if already in audit
                const exists = data.entries.some(e => e.ref_id === ref_id);
                if (exists) continue;

                // Add as pending_audit by default
                data.entries.push({
                    ref_id,
                    audit_status: 'pending_audit',
                    pending_audit_at: Date.now(),
                    pending_reason: 'Auto-added from TopupHistory',
                    history: []
                });
                addedCount++;
            }

            if (addedCount > 0) {
                data.last_updated = Date.now();
                db.write(data);
                console.log(`[AUDIT] ℹ Initialized ${addedCount} new entries from TopupHistory`);
            }

            return addedCount;

        } catch (error) {
            console.error('[AUDIT] Error in initializeFromTopupHistory:', error.message);
            return 0;
        }
    }

    /**
     * Clear/reset audit database
     * @param {boolean} confirmed - Must pass true to prevent accidental reset
     */
    static reset(confirmed = false) {
        if (!confirmed) {
            console.warn('[AUDIT] Reset requires confirmed=true');
            return false;
        }
        try {
            db.write({ entries: [], last_updated: Date.now() });
            console.log('[AUDIT] ✓ Database reset');
            return true;
        } catch (error) {
            console.error('[AUDIT] Error resetting:', error.message);
            return false;
        }
    }
}

module.exports = TransactionAudit;
