const JSONDriver = require('./JSONDriver');

/**
 * DigiflazzCache - Track last API request timestamp per endpoint.
 * Hanya simpan timestamp terakhir (lama otomatis hilang).
 * Struktur: { last_pricelist: timestamp }
 * Tujuan: Hindari rate limit API Digiflazz sesuai API spec.
 * 
 * Rate Limits (per dokumentasi Digiflazz dan best practice):
 * - pricelist: 5 menit (produk update setiap 5 menit, tidak lebih sering)
 * - balance: 0s (NO LIMIT - unlimited, bisa cek saldo kapan saja)
 * - transaction: 0s (NO LIMIT - unlimited, API handle sendiri rate limiting)
 * - wdp_public: 5 menit (public API, jarang berubah)
 * 
 * CATATAN PENTING:
 * Balance check dan Transaction tidak memiliki rate limit dari Digiflazz.
 * Client-side rate limiting untuk balance/transaction tidak diperlukan.
 * Jika ada banyak request, itu aman - Digiflazz akan menangani.
 */

const db = new JSONDriver('database/core/digiflazz_cache.json', {});

const ENDPOINTS = {
    pricelist: { key: 'last_pricelist', limit_ms: 5 * 60 * 1000 }, // 5 menit - WAJIB (API hanya update setiap 5 menit)
    balance: { key: 'last_balance', limit_ms: 0 }, // UNLIMITED - tidak ada rate limit di API
    transaction: { key: 'last_transaction', limit_ms: 0 }, // UNLIMITED - API handle rate limiting sendiri
    wdp_public: { key: 'last_wdp_public', limit_ms: 5 * 60 * 1000 } // 5 menit - data publik jarang berubah
};

class DigiflazzCache {
    /**
     * Check apakah endpoint sudah boleh dipanggil (>=limit time dari terakhir).
     * @param {string} endpoint - 'pricelist' | 'balance' | 'transaction' | 'wdp_public'
     * @returns {{ allowed: boolean, waitSeconds: number, lastCallTime: number|null }}
     */
    static canCall(endpoint) {
        const cfg = ENDPOINTS[endpoint];
        if (!cfg) return { allowed: true, waitSeconds: 0, lastCallTime: null };
        
        // Jika no rate limit, selalu diizinkan
        if (cfg.limit_ms === 0) {
            return { allowed: true, waitSeconds: 0, lastCallTime: null };
        }

        const data = db.read();
        const lastTime = data[cfg.key] || null;
        const now = Date.now();

        if (!lastTime) {
            // Belum pernah dipanggil
            return { allowed: true, waitSeconds: 0, lastCallTime: null };
        }

        const elapsed = now - lastTime;
        if (elapsed >= cfg.limit_ms) {
            // Sudah cukup lama
            return { allowed: true, waitSeconds: 0, lastCallTime: lastTime };
        }

        // Masih dalam rate limit
        const waitMs = cfg.limit_ms - elapsed;
        const waitSeconds = Math.ceil(waitMs / 1000);
        return { allowed: false, waitSeconds, lastCallTime: lastTime };
    }

    /**
     * Catat bahwa endpoint ini baru saja dipanggil.
     * @param {string} endpoint - 'pricelist' | 'balance' | 'transaction' | 'wdp_public'
     */
    static recordCall(endpoint) {
        const cfg = ENDPOINTS[endpoint];
        if (!cfg || cfg.limit_ms === 0) return; // Skip recording jika no rate limit

        const data = db.read();
        data[cfg.key] = Date.now();
        db.write(data);
    }

    /**
     * Ambil info cache endpoint (untuk debug/admin).
     * @returns {{ pricelist: {lastTime, humanTime, limitMs, canCallNow}, balance: {...}, ... }}
     */
    static getInfo() {
        const data = db.read();
        const result = {};

        for (const [endpoint, cfg] of Object.entries(ENDPOINTS)) {
            const lastTime = data[cfg.key] || null;
            const limitMs = cfg.limit_ms;
            const limitSec = Math.round(limitMs / 1000);
            
            result[endpoint] = {
                lastTime,
                humanTime: lastTime ? new Date(lastTime).toLocaleString('id-ID') : 'Belum pernah',
                limitMs: limitMs,
                limitSecond: limitSec,
                limitLabel: limitMs === 0 ? 'No limit' : `${limitSec}s`,
                canCallNow: !lastTime || (Date.now() - lastTime >= limitMs)
            };
        }

        return result;
    }

    /**
     * Reset semua cache (untuk admin/testing).
     */
    static reset() {
        db.write({});
    }
}

module.exports = DigiflazzCache;
