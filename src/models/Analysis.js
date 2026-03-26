const JSONDriver = require('./JSONDriver');

const DB_PATH = 'database/analytics/analysis.json';
const DEFAULT = { dailyScans: [], last_daily_scan_date: null };

const db = new JSONDriver(DB_PATH, DEFAULT);

const MONTH_NAMES = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];

function getCurrentYear() {
    return new Date().getFullYear();
}

/** Reset: hanya simpan data tahun berjalan. Setiap tahun baru, data tahun lalu dibuang. */
function ensureYearlyReset(data) {
    if (!data.dailyScans || !Array.isArray(data.dailyScans)) {
        data.dailyScans = [];
        data.last_daily_scan_date = null;
        db.write(data);
        return data;
    }
    const currentYear = getCurrentYear();
    const kept = data.dailyScans.filter((s) => {
        const y = s.scan_date ? parseInt(s.scan_date.substring(0, 4), 10) : (s.scan_at ? new Date(s.scan_at).getFullYear() : 0);
        return y === currentYear;
    });
    if (kept.length !== data.dailyScans.length) {
        data.dailyScans = kept;
        db.write(data);
    }
    return data;
}

/** Format scan_date -> label "31 Januari 2026" */
function toDateLabel(scanDate) {
    if (!scanDate || scanDate.length < 10) return scanDate || '-';
    const [y, m, d] = scanDate.split('-').map(Number);
    const monthName = MONTH_NAMES[m - 1] || m;
    return `${d} ${monthName} ${y}`;
}

class Analysis {
    /** Daftar tanggal yang punya snapshot (untuk dropdown). Format { scan_date, date_label }. */
    static getScanDates() {
        const data = db.read();
        ensureYearlyReset(data);
        const list = (data.dailyScans || [])
            .filter((s) => s.scan_date)
            .map((s) => ({ scan_date: s.scan_date, date_label: s.date_label || toDateLabel(s.scan_date) }));
        const seen = new Set();
        return list.filter((s) => {
            if (seen.has(s.scan_date)) return false;
            seen.add(s.scan_date);
            return true;
        }).reverse();
    }

    /** Riwayat scan otomatis (tahun berjalan). */
    static getHistory() {
        const data = db.read();
        ensureYearlyReset(data);
        return (data.dailyScans || []).slice().reverse();
    }

    /** Snapshot untuk satu tanggal (YYYY-MM-DD). Mengembalikan scan terakhir pada tanggal itu. */
    static getSnapshotByDate(scanDate) {
        const data = db.read();
        ensureYearlyReset(data);
        const list = data.dailyScans || [];
        const matches = list.filter((s) => s.scan_date === scanDate);
        return matches.length ? matches[matches.length - 1] : null;
    }

    /** Snapshot terbaru (untuk banding "terjual hari ini" pada scan manual). */
    static getLatestSnapshot() {
        const data = db.read();
        ensureYearlyReset(data);
        const list = data.dailyScans || [];
        return list.length ? list[list.length - 1] : null;
    }

    /** Snapshot untuk periode (tanggal awal dan akhir inklusif). Return array terurut dari awal ke akhir. */
    static getSnapshotsInRange(startDate, endDate) {
        const data = db.read();
        ensureYearlyReset(data);
        const list = (data.dailyScans || []).filter((s) => s.scan_date && s.scan_date >= startDate && s.scan_date <= endDate);
        list.sort((a, b) => (a.scan_date || '').localeCompare(b.scan_date || ''));
        return list;
    }

    /**
     * Agregasi periode: hitung total terjual (selisih successful_order_count antara akhir dan awal periode) per product_id.
     * Return { totalTerjualPerProduct: { productId: delta }, firstSnapshot, lastSnapshot, startDate, endDate }
     */
    static getAggregatedForPeriod(startDate, endDate) {
        const snapshots = this.getSnapshotsInRange(startDate, endDate);
        if (snapshots.length < 2) {
            const single = snapshots[0];
            return {
                totalTerjualPerProduct: {},
                firstSnapshot: single || null,
                lastSnapshot: single || null,
                startDate,
                endDate,
                totalTerjual: 0
            };
        }
        const first = snapshots[0].productsSnapshot || [];
        const last = snapshots[snapshots.length - 1].productsSnapshot || [];
        const lastById = {};
        last.forEach((p) => { lastById[p.id] = p.successful_order_count ?? 0; });
        const totalTerjualPerProduct = {};
        let totalTerjual = 0;
        first.forEach((p) => {
            const nowCount = lastById[p.id];
            const oldCount = p.successful_order_count ?? 0;
            if (nowCount != null && nowCount >= oldCount) {
                const delta = nowCount - oldCount;
                totalTerjualPerProduct[p.id] = delta;
                totalTerjual += delta;
            }
        });
        return {
            totalTerjualPerProduct,
            totalTerjual,
            firstSnapshot: snapshots[0],
            lastSnapshot: snapshots[snapshots.length - 1],
            startDate,
            endDate,
            daysCount: snapshots.length
        };
    }

    static getLastDailyScanDate() {
        return db.read().last_daily_scan_date || null;
    }

    static setLastDailyScanDate(dateStr) {
        const data = db.read();
        data.last_daily_scan_date = dateStr;
        db.write(data);
    }

    /** Hanya untuk scan otomatis (Scheduler). Simpan dengan scan_date & date_label. Reset setiap tahun baru. */
    static addDailyScan(scanResult) {
        const data = db.read();
        ensureYearlyReset(data);
        const now = new Date();
        const scan_date = now.toISOString().split('T')[0];
        const date_label = `${now.getDate()} ${MONTH_NAMES[now.getMonth()]} ${now.getFullYear()}`;
        if (!data.dailyScans) data.dailyScans = [];
        data.dailyScans.push({
            scan_at: Date.now(),
            scan_date,
            date_label,
            date: scanResult.date,
            name: scanResult.name,
            url: scanResult.url,
            productsSnapshot: scanResult.productsSnapshot || [],
            lowPrice: scanResult.lowPrice,
            competitors: scanResult.competitors
        });
        db.write(data);
    }
}

module.exports = Analysis;
