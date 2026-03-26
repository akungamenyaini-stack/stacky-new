const crypto = require('crypto');
const axios = require('axios');
const digiConfig = require('../../config/digiflazz');
const DigiflazzCache = require('../models/DigiflazzCache');

class DigiflazzService {
    static sign(cmd) {
        const raw = digiConfig.user + digiConfig.key + cmd;
        return crypto.createHash('md5').update(raw).digest('hex');
    }

    /**
     * Ambil price list dengan rate limit check (max 1 request per 10 menit).
     * @returns {{ success: boolean, data?: array, rateLimited?: boolean, waitSeconds?: number, message?: string }}
     */
    static async getPriceList() {
        try {
            // Check rate limit
            const check = DigiflazzCache.canCall('pricelist');
            if (!check.allowed) {
                console.log(`[DIGI] Rate limit: price-list dalam ${check.waitSeconds}s`);
                return { 
                    success: false, 
                    data: [],
                    rateLimited: true, 
                    waitSeconds: check.waitSeconds,
                    message: `Rate limit: tunggu ${check.waitSeconds}s lagi` 
                };
            }

            const payload = {
                cmd: "prepaid",
                username: digiConfig.user,
                sign: this.sign("pricelist")
            };
            
            console.log("[DIGI] Mengambil data produk...");
            const response = await axios.post("https://api.digiflazz.com/v1/price-list", payload, { timeout: 30000 });
            
            // --- FIX UTAMA: Validasi Array ---
            const result = response.data.data;
            DigiflazzCache.recordCall('pricelist');
            
            if (Array.isArray(result)) {
                return { success: true, data: result }; 
            } else {
                console.error("[DIGI ERROR] Respon bukan Array:", JSON.stringify(response.data));
                return { success: false, data: [], message: "Respon bukan Array" };
            }

        } catch (error) {
            console.error("[DIGI NETWORK ERROR]", error.message);
            return { success: false, data: [], message: error.message };
        }
    }

    /**
     * Cek saldo - UNLIMITED (tidak ada rate limit dari Digiflazz).
     * Bisa cek saldo kapan saja tanpa batasan.
     * @returns {{ success: boolean, balance?: number, message?: string }}
     */
    static async checkBalance() {
        try {
            const payload = {
                cmd: "deposit",
                username: digiConfig.user,
                sign: this.sign("depo")
            };
            
            console.log("[DIGI] Mengecek saldo Digiflazz...");
            const response = await axios.post("https://api.digiflazz.com/v1/cek-saldo", payload, { timeout: 10000 });
            
            const data = response.data && response.data.data;
            if (!data) {
                console.error("[DIGI BALANCE] Invalid response:", JSON.stringify(response.data));
                return { success: false, message: "Invalid API response format" };
            }
            
            // Fix: Check for null/undefined, not falsy - balance 0 is valid!
            const balance = (data && data.deposit != null) ? data.deposit : 0;
            console.log(`[DIGI] Saldo ditemukan: Rp ${balance}`);
            return { success: true, balance };
        } catch (error) {
            const msg = error.response && error.response.data 
                ? (error.response.data.message || JSON.stringify(error.response.data))
                : error.message;
            console.error("[DIGI BALANCE ERROR]", msg);
            return { success: false, message: msg };
        }
    }

    /**
     * Eksekusi transaksi beli (topup) ke Digiflazz.
     * UNLIMITED - tidak ada rate limit. API Digiflazz handle sendiri jika ada abuse.
     * @param {string} sku - buyer_sku_code (misal WDP_BR, WDP_TR, WEEKLY_DIAMOND_PASS)
     * @param {string} customerNo - nomor tujuan (User ID + Zone, digit saja)
     * @param {string} refId - referensi unik (biasanya order ID) - HARUS UNIK!
     * @returns {{ success: boolean, data?: object, status?: string, message?: string }}
     */
    static async transact(sku, customerNo, refId) {
        try {
            // Validasi input
            if (!sku || !sku.toString().trim()) {
                return { success: false, status: 'failed', message: 'SKU is required' };
            }
            if (!customerNo) {
                return { success: false, status: 'failed', message: 'Customer number is required' };
            }
            if (!refId || !refId.toString().trim()) {
                return { success: false, status: 'failed', message: 'Reference ID is required' };
            }

            const signRef = refId.toString().trim();
            const customerNoStr = String(customerNo).replace(/\D/g, '') || customerNo;
            
            const sign = crypto.createHash('md5').update(digiConfig.user + digiConfig.key + signRef).digest('hex');
            
            const payload = {
                username: digiConfig.user,
                buyer_sku_code: sku.toString().trim(),
                customer_no: customerNoStr,
                ref_id: signRef,
                sign
            };

            console.log(`[DIGI] Processing transaction: SKU=${sku}, CustomerNo=${customerNoStr}, RefID=${signRef}`);
            const response = await axios.post("https://api.digiflazz.com/v1/transaction", payload, { timeout: 20000 });
            
            const data = response.data;
            if (data && data.data) {
                const d = data.data;
                // API format: { status: "Sukses"|"Pending"|"Gagal", rc: "00"|"03"|other, ... }
                const statusRaw = (d.status || '').toString().trim();
                const rc = (d.rc || d.response_code || '').toString().trim();
                
                console.log(`[DIGI TRANSACT RAW] Status: "${statusRaw}", RC: "${rc}", SN: "${d.sn || ''}", Ref: "${d.ref_id || ''}"`);
                
                // === CRITICAL: Status parsing from official Digiflazz API ===
                // API RETURNS (case-sensitive, Indonesian):
                // - "Sukses" (success) + rc "00" = Transaction successful
                // - "Pending" (processing) + rc "03" = Transaction being processed
                // - "Gagal" (failed) = Transaction failed
                let status = 'pending'; // Default fallback
                
                // Match success states
                if (statusRaw === 'Sukses' || statusRaw === 'sukses' || rc === '00') {
                    status = 'success';
                }
                // Match failed states
                else if (statusRaw === 'Gagal' || statusRaw === 'gagal' || statusRaw.toLowerCase() === 'failed' || statusRaw.toLowerCase() === 'error') {
                    status = 'failed';
                }
                // Match pending states
                else if (statusRaw === 'Pending' || statusRaw === 'pending' || rc === '03') {
                    status = 'pending';
                }
                // Unknown status and rc indicates failure (not 00 or 03) = failed
                else if (rc && rc !== '00' && rc !== '03' && rc !== '') {
                    console.warn(`[DIGI TRANSACT] Unknown status with failure rc: "${statusRaw}" (rc="${rc}"), treating as failed`);
                    status = 'failed';
                }
                // Unknown status = pending for safety (can be reconciled later)
                else {
                    console.warn(`[DIGI TRANSACT] Unknown status: "${statusRaw}" (rc="${rc}"), treating as pending`);
                    status = 'pending';
                }
                
                const success = (status === 'success');
                
                console.log(`[DIGI TRANSACT] ✓ Parsed - Status: "${status}", Success: ${success}, Message: "${d.message || ''}"`);
                
                return { 
                    success, 
                    status, 
                    data: d, 
                    message: d.message || d.Message || statusRaw || 'Transaction processed'
                };
            }

            console.log('[DIGI TRANSACT] Raw response:', JSON.stringify(data));
            return { 
                success: false, 
                status: 'failed', 
                message: (data && (data.message || data.Message)) || 'Invalid API response format' 
            };
        } catch (error) {
            const msg = error.response && error.response.data 
                ? (error.response.data.message || error.response.data.Message || JSON.stringify(error.response.data))
                : error.message;
            console.error("[DIGI TRANSACT ERROR]", msg);
            return { 
                success: false, 
                status: 'failed', 
                message: msg 
            };
        }
    }

    /**
     * CEK STATUS TRANSAKSI YANG PENDING.
     * Digiflazz merekomendasikan: Check status dengan interval minimal 1 menit.
     * Endpoint: https://api.digiflazz.com/v1/transaction (POST request)
     * 
     * @param {string} refId - Reference ID dari transaksi awal (order ID)
     * @returns {{ success: boolean, status?: string, data?: object, message?: string }}
     */
    static async checkTransactionStatus(refId) {
        try {
            if (!refId || !refId.toString().trim()) {
                return { success: false, status: 'failed', message: 'RefID is required' };
            }

            const signRef = refId.toString().trim();
            const sign = crypto.createHash('md5').update(digiConfig.user + digiConfig.key + signRef).digest('hex');
            
            // POST request dengan body
            const payload = {
                username: digiConfig.user,
                ref_id: signRef,
                sign
            };

            const response = await axios.post("https://api.digiflazz.com/v1/transaction", payload, { 
                timeout: 10000 
            });
            
            const data = response.data;
            if (data && data.data) {
                const d = data.data;
                const statusRaw = (d.status || '').toString().trim();
                const rc = (d.rc || d.response_code || '').toString().trim();
                
                // === STATUS PARSING (same as transact method) ===
                let status = 'pending';
                
                if (statusRaw === 'Sukses' || statusRaw === 'sukses' || rc === '00') {
                    status = 'success';
                }
                else if (statusRaw === 'Gagal' || statusRaw === 'gagal' || statusRaw.toLowerCase() === 'failed' || statusRaw.toLowerCase() === 'error') {
                    status = 'failed';
                }
                else if (statusRaw === 'Pending' || statusRaw === 'pending' || rc === '03') {
                    status = 'pending';
                }
                else if (rc && rc !== '00' && rc !== '03' && rc !== '') {
                    console.warn(`[DIGI CHECK] Unknown status with rc: "${statusRaw}" (rc="${rc}"), treating as failed`);
                    status = 'failed';
                }
                else {
                    console.warn(`[DIGI CHECK] Unknown status: "${statusRaw}", treating as pending`);
                    status = 'pending';
                }
                
                const success = (status === 'success');
                
                return { 
                    success, 
                    status, 
                    data: d, 
                    message: d.message || 'Transaction status checked'
                };
            }

            return { 
                success: false, 
                status: 'failed', 
                message: (data && data.message) || 'Invalid API response format' 
            };
        } catch (error) {
            const msg = error.response && error.response.data 
                ? (error.response.data.message || JSON.stringify(error.response.data))
                : error.message;
            console.error("[DIGI CHECK ERROR]", msg);
            return { 
                success: false, 
                status: 'failed', 
                message: msg 
            };
        }
    }

    /**
     * API publik Digiflazz: daftar harga WDP termurah (tanpa auth).
     * Sumber: https://digiflazz.com/api/v1/product?search=weekly%20diamond%20pass
     * Mengembalikan { brazil, turkey, min } untuk Indonesia & Turkey saja.
     * Dengan rate limit check (max 1 request per 10 menit).
     */
    static async getWdpCheapestPublic() {
        try {
            // Check rate limit
            const check = DigiflazzCache.canCall('wdp_public');
            if (!check.allowed) {
                console.log(`[DIGI] Rate limit: wdp_public dalam ${check.waitSeconds}s`);
                return { 
                    brazil: null, 
                    turkey: null, 
                    min: null,
                    rateLimited: true,
                    waitSeconds: check.waitSeconds,
                    message: `Rate limit: tunggu ${check.waitSeconds}s lagi`
                };
            }

            const response = await axios.get(
                'https://digiflazz.com/api/v1/product?search=weekly%20diamond%20pass',
                { timeout: 10000 }
            );
            const data = response.data && response.data.data;
            DigiflazzCache.recordCall('wdp_public');

            if (!Array.isArray(data)) return { brazil: null, turkey: null, min: null };

            // Collect all prices per country (multiple entries possible)
            let brazilPrices = [], turkeyPrices = [];
            data.forEach(item => {
                const type = (item.type || '').toString();
                const price = item.lowest_price != null ? parseInt(item.lowest_price, 10) : null;
                if (type === 'Brazil' && price != null) brazilPrices.push(price);
                if (type === 'Turkey' && price != null) turkeyPrices.push(price);
            });
            
            // Take minimum (cheapest) for each country
            const brazil = brazilPrices.length > 0 ? Math.min(...brazilPrices) : null;
            const turkey = turkeyPrices.length > 0 ? Math.min(...turkeyPrices) : null;
            
            // Fix #3: Avoid Math.min(...[]) returning Infinity
            const filtered = [brazil, turkey].filter(v => v != null);
            const min = filtered.length > 0 ? Math.min(...filtered) : null;
            return { brazil, turkey, min };
        } catch (error) {
            console.error("[DIGI WDP PUBLIC]", error.message);
            return { brazil: null, turkey: null, min: null, message: error.message };
        }
    }
}

module.exports = DigiflazzService;