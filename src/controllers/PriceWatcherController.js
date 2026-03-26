const Analysis = require('../models/Analysis');
const ScraperService = require('../services/ScraperService');

class PriceWatcherController {
    static index(req, res) {
        const scanDates = Analysis.getScanDates();
        const history = Analysis.getHistory();
        res.render('priceWatcher', { history, scanDates });
    }

    /** Daftar tanggal yang punya snapshot (untuk dropdown). */
    static apiScanDates(req, res) {
        const scanDates = Analysis.getScanDates();
        res.json({ success: true, scanDates });
    }

    /** Analisis satu hari (tanggal tertentu). */
    static apiAnalysisByDate(req, res) {
        const date = (req.query.date || '').trim();
        if (!date || !/^\d{4}-\d{2}-\d{2}$/.test(date)) {
            return res.json({ success: false, message: 'Parameter date (YYYY-MM-DD) diperlukan.' });
        }
        const snapshot = Analysis.getSnapshotByDate(date);
        if (!snapshot) {
            return res.json({ success: false, message: 'Tidak ada data untuk tanggal tersebut.' });
        }
        const data = buildViewFromSnapshot(snapshot, null);
        data.mode = 'day';
        data.scan_date = date;
        data.date_label = snapshot.date_label || date;
        res.json({ success: true, data });
    }

    /** Analisis per minggu (selisih terjual antara awal dan akhir minggu). */
    static apiAnalysisByWeek(req, res) {
        const year = parseInt(req.query.year, 10) || new Date().getFullYear();
        const week = parseInt(req.query.week, 10);
        if (!week || week < 1 || week > 53) {
            return res.json({ success: false, message: 'Parameter week (1-53) diperlukan.' });
        }
        const { startDate, endDate } = getWeekRange(year, week);
        const agg = Analysis.getAggregatedForPeriod(startDate, endDate);
        const data = buildViewFromAggregated(agg, 'Minggu ke-' + week + ' ' + year);
        data.mode = 'week';
        data.year = year;
        data.week = week;
        data.startDate = startDate;
        data.endDate = endDate;
        data.totalTerjual = agg.totalTerjual || 0;
        res.json({ success: true, data });
    }

    /** Analisis per bulan (selisih terjual antara awal dan akhir bulan). */
    static apiAnalysisByMonth(req, res) {
        const year = parseInt(req.query.year, 10) || new Date().getFullYear();
        const month = parseInt(req.query.month, 10);
        if (!month || month < 1 || month > 12) {
            return res.json({ success: false, message: 'Parameter month (1-12) diperlukan.' });
        }
        const startDate = `${year}-${String(month).padStart(2, '0')}-01`;
        const lastDay = new Date(year, month, 0).getDate();
        const endDate = `${year}-${String(month).padStart(2, '0')}-${String(lastDay).padStart(2, '0')}`;
        const agg = Analysis.getAggregatedForPeriod(startDate, endDate);
        const monthNames = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];
        const data = buildViewFromAggregated(agg, monthNames[month - 1] + ' ' + year);
        data.mode = 'month';
        data.year = year;
        data.month = month;
        data.startDate = startDate;
        data.endDate = endDate;
        data.totalTerjual = agg.totalTerjual || 0;
        res.json({ success: true, data });
    }

    /** Scan manual: tidak disimpan ke database. Bandingkan dengan analysis (scan otomatis) untuk selisih jual. */
    static async scan(req, res) {
        const rawUrl = req.body?.url;
        const url = typeof rawUrl === 'string' ? rawUrl.trim() : '';

        if (!url) return res.json({ success: false, message: 'URL tidak boleh kosong.' });

        const result = await ScraperService.scanStarlight(url);

        if (result.success) {
            const data = result.data;
            const soldTodayMap = computeSoldTodayMap(data);
            if (Object.keys(soldTodayMap).length) {
                data.soldTodayMap = soldTodayMap;
                if (data.allCompetitors) {
                    data.allCompetitors.forEach((c) => {
                        c.soldToday = soldTodayMap[c.id] != null ? soldTodayMap[c.id] : null;
                    });
                }
            }
            return res.json({ success: true, data });
        }
        return res.json({ success: false, message: result.message || 'Scan gagal.' });
    }
}

/**
 * Bandingkan snapshot scan manual dengan snapshot terakhir dari scan otomatis (analysis.json).
 */
function computeSoldTodayMap(currentScan) {
    const latest = Analysis.getLatestSnapshot();
    const snap = currentScan?.productsSnapshot;
    if (!snap || !snap.length || !latest?.productsSnapshot?.length) return {};

    const prevById = {};
    latest.productsSnapshot.forEach((p) => { prevById[p.id] = p.successful_order_count ?? 0; });

    const out = {};
    snap.forEach((p) => {
        const nowCount = p.successful_order_count ?? 0;
        const oldCount = prevById[p.id];
        if (oldCount != null && nowCount >= oldCount) {
            out[p.id] = nowCount - oldCount;
        }
    });
    return out;
}

function getWeekRange(year, week) {
    const d = new Date(year, 0, 1 + (week - 1) * 7);
    const dow = d.getDay();
    const start = new Date(d);
    if (dow <= 4) start.setDate(d.getDate() - dow + 1);
    else start.setDate(d.getDate() + 8 - dow);
    const end = new Date(start);
    end.setDate(start.getDate() + 6);
    const pad = (n) => String(n).padStart(2, '0');
    return {
        startDate: `${start.getFullYear()}-${pad(start.getMonth() + 1)}-${pad(start.getDate())}`,
        endDate: `${end.getFullYear()}-${pad(end.getMonth() + 1)}-${pad(end.getDate())}`
    };
}

function buildViewFromSnapshot(snapshot, soldMap) {
    const snap = snapshot.productsSnapshot || [];
    const competitors = snap.map((p, i) => ({
        id: p.id,
        name: p.shop_name || '-',
        price: p.price || 0,
        sales: p.successful_order_count ?? 0,
        failed: p.failed_order_count ?? 0,
        stock: p.stock ?? 0,
        rank: i + 1,
        soldToday: soldMap && soldMap[p.id] != null ? soldMap[p.id] : null
    }));
    competitors.sort((a, b) => a.price - b.price);
    competitors.forEach((c, i) => { c.rank = i + 1; });
    const lowPrice = competitors.length ? competitors[0].price : 0;
    return {
        date_label: snapshot.date_label,
        scan_date: snapshot.scan_date,
        lowPrice,
        competitors: competitors.length,
        allCompetitors: competitors,
        myRank: '-',
        productsSnapshot: snap
    };
}

function buildViewFromAggregated(agg, periodLabel) {
    const last = agg.lastSnapshot || agg.firstSnapshot;
    if (!last || !last.productsSnapshot || !last.productsSnapshot.length) {
        return { date_label: periodLabel, lowPrice: 0, competitors: 0, allCompetitors: [], totalTerjual: agg.totalTerjual || 0 };
    }
    const totalPerProduct = agg.totalTerjualPerProduct || {};
    const competitors = last.productsSnapshot.map((p, i) => ({
        id: p.id,
        name: p.shop_name || '-',
        price: p.price || 0,
        sales: p.successful_order_count ?? 0,
        failed: p.failed_order_count ?? 0,
        stock: p.stock ?? 0,
        rank: i + 1,
        soldInPeriod: totalPerProduct[p.id] != null ? totalPerProduct[p.id] : null
    }));
    competitors.sort((a, b) => a.price - b.price);
    competitors.forEach((c, i) => { c.rank = i + 1; });
    const lowPrice = competitors.length ? competitors[0].price : 0;
    return {
        date_label: periodLabel,
        lowPrice,
        competitors: competitors.length,
        allCompetitors: competitors,
        myRank: '-',
        totalTerjual: agg.totalTerjual || 0
    };
}

module.exports = PriceWatcherController;
