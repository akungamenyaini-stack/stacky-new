const JSONDriver = require('./JSONDriver');
const db = new JSONDriver('database/analytics/market.json', { history: [], last_daily_scan_date: null });

class Market {
    static getHistory() {
        return db.read().history || [];
    }

    static addHistory(scanResult) {
        const data = db.read();
        if (!data.history) data.history = [];
        data.history.unshift(scanResult);
        if (data.history.length > 50) data.history.pop();
        db.write(data);
    }

    static getLastDailyScanDate() {
        return db.read().last_daily_scan_date || null;
    }

    static setLastDailyScanDate(dateStr) {
        const data = db.read();
        data.last_daily_scan_date = dateStr;
        db.write(data);
    }
}

module.exports = Market;
