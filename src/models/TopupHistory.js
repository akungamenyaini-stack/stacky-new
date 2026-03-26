const JSONDriver = require('./JSONDriver');

const DB_PATH = 'database/analytics/topupHistory.json';
const RESET_DAYS = 7;
const DEFAULT = { entries: [], reset_at: Date.now() };

const db = new JSONDriver(DB_PATH, DEFAULT);

function shouldReset(data) {
    if (!data.reset_at) return true;
    const age = Date.now() - data.reset_at;
    return age >= RESET_DAYS * 24 * 60 * 60 * 1000;
}

function ensureFresh(data) {
    if (shouldReset(data)) {
        data.entries = [];
        data.reset_at = Date.now();
        db.write(data);
    }
    return data;
}

/** Status dari Digiflazz: success | failed | pending */
function normalizeStatus(entry) {
    const rawStatus = (entry.status || '').toString().trim();
    const s = rawStatus.toLowerCase();
    
    // Match success states
    if (s === 'success' || s === 'sukses' || s === 'berhasil') {
        return 'success';
    }
    // Match failed states
    if (s === 'failed' || s === 'gagal' || s === 'error' || s.indexOf('fail') >= 0) {
        return 'failed';
    }
    // Match pending states (including empty/unknown → default to pending for reconciliation)
    if (s === 'pending' || s === 'processing' || s === 'menunggu' || s === '') {
        return 'pending';
    }
    
    // Unknown status → pending (safer default, allows later reconciliation)
    return 'pending';
}

class TopupHistory {
    static getAll() {
        const data = db.read();
        const fresh = ensureFresh(data);
        return (fresh.entries || []).slice().reverse();
    }

    /**
     * Get semua transaksi dengan status tertentu
     */
    static getByStatus(status) {
        const data = db.read();
        ensureFresh(data);
        return (data.entries || []).filter(entry => entry.status === status);
    }

    /**
     * Find transaksi by ref_id (Digiflazz reference ID)
     * Returns LATEST entry (most recent) for that ref_id
     */
    static findByRefId(refId) {
        const data = db.read();
        ensureFresh(data);
        const all = (data.entries || []).filter(entry => entry.ref_id === refId);
        // Return yang terakhir (paling baru) jika ada multiple entries
        return all.length > 0 ? all[all.length - 1] : null;
    }

    static add(entry) {
        const data = db.read();
        ensureFresh(data);
        if (!data.entries) data.entries = [];
        
        const refId = entry.ref_id || entry.order_id || '-';
        const normalizedStatus = normalizeStatus(entry);
        
        const record = {
            time: new Date().toLocaleString('id-ID'),
            ref_id: refId,
            order_id: entry.order_id || refId,
            sku: entry.sku || '-',
            target_data: entry.target_data || '-',
            buyer_name: entry.buyer_name || '-',
            amount: entry.amount != null ? entry.amount : 0,
            status: normalizedStatus,
            note: entry.note || ''
        };
        
        data.entries.push(record);
        if (data.entries.length > 500) data.entries = data.entries.slice(-500);
        db.write(data);
        
        return record;
    }

    /**
     * Update status of existing transaction by ref_id
     * Finds FIRST entry with ref_id and updates its status
     * (for recording API status changes without creating duplicates)
     */
    static updateStatus(refId, newStatus) {
        const data = db.read();
        ensureFresh(data);
        
        if (!data.entries) return null;
        
        const normalizedStatus = normalizeStatus({ status: newStatus });
        
        // Find FIRST entry with this ref_id
        const entry = data.entries.find(e => e.ref_id === refId);
        if (!entry) return null;
        
        const oldStatus = entry.status;
        entry.status = normalizedStatus;
        if (entry.note) {
            entry.note += ` [UPDATED: ${oldStatus} → ${normalizedStatus}]`;
        } else {
            entry.note = `Status updated: ${oldStatus} → ${normalizedStatus}`;
        }
        entry.updated_at = new Date().toLocaleString('id-ID');
        
        db.write(data);
        return entry;
    }
}

module.exports = TopupHistory;
