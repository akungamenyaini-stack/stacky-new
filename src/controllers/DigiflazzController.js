const DigiflazzService = require('../services/DigiflazzService');
const DigiflazzCache = require('../models/DigiflazzCache');
const TopupHistory = require('../models/TopupHistory');
const Account = require('../models/Account');
const Order = require('../models/Order');
const Log = require('../models/Log');
const JSONDriver = require('../models/JSONDriver');
const Setting = require('../models/Setting');
const Notifier = require('../services/Notifier');

const TOPUP_DB_PATH = 'database/analytics/topupHistory.json';
const CACHE_TTL_MS = 10 * 60 * 1000; // 10 menit - cache produk
const SALDO_CACHE_TTL_MS = 60 * 1000; // 1 menit - saldo lebih real-time

// === CACHE & STATE MANAGEMENT ===
let realStockCache = { ts: 0, products: [], saldo: 0, saldo_ts: 0, wdp_cheapest: null };
let wdpTargetNotified = { WDP_BR: false, WDP_TR: false };

/** Refresh hanya saldo (API terpisah, lebih real-time) */
async function fetchBalanceOnly() {
    try {
        const result = await DigiflazzService.checkBalance();
        const balance = (result && result.success && result.balance != null) ? result.balance : 0;
        realStockCache.saldo = balance;
        realStockCache.saldo_ts = Date.now();
        return balance;
    } catch (e) {
        console.error('[DIGIFLAZZ] fetchBalanceOnly error:', e.message);
        return realStockCache.saldo;
    }
}

/** Refresh cache produk dari API Digiflazz (10 menit) */
async function fetchAndUpdateCache() {
    const now = Date.now();
    const [productsResult, saldeResult, wdpCheapest] = await Promise.all([
        DigiflazzService.getPriceList(),
        DigiflazzService.checkBalance(),
        DigiflazzService.getWdpCheapestPublic()
    ]);
    
    // Fix #1: Validate data properly - check success flag first
    const products = productsResult && productsResult.success && Array.isArray(productsResult.data) 
                   ? productsResult.data 
                   : (Array.isArray(productsResult) ? productsResult : []);
    const saldo = (saldeResult && saldeResult.success && saldeResult.balance != null) ? saldeResult.balance : 0;
    
    // Fix #5: Validate all results before updating cache
    // Only update if we got meaningful data
    const hasValidData = (products && products.length > 0) || (saldo > 0);
    
    if (hasValidData || !realStockCache.products || realStockCache.products.length === 0) {
        // Safe to update: either we have new data, or cache is empty
        realStockCache = {
            ...realStockCache,
            ts: now,
            saldo_ts: now,
            products: products || realStockCache.products,
            saldo: saldo,
            wdp_cheapest: wdpCheapest && (wdpCheapest.brazil != null || wdpCheapest.turkey != null) ? wdpCheapest : realStockCache.wdp_cheapest
        };
    } else {
        console.warn('[DIGIFLAZZ] Cache refresh failed to get data, keeping existing cache');
        // Still update timestamps for saldo at least
        realStockCache.saldo_ts = now;
        realStockCache.saldo = saldo || realStockCache.saldo;
    }
    
    checkWdpTargetsAndNotify(realStockCache.wdp_cheapest);
    return realStockCache;
}

/** Ambil harga saat ini untuk WDP_BR dan WDP_TR dari pricelist */
function getWdpCurrentPricesBySku(products) {
    if (!Array.isArray(products)) return { WDP_BR: null, WDP_TR: null };
    const getPrice = (p) => (p.price != null ? p.price : p.seller_price);
    const findBySku = (sku) => {
        const found = products.find(p => (p.buyer_sku_code || '').toString() === sku);
        return found && (found.price != null || found.seller_price != null) ? getPrice(found) : null;
    };
    return {
        WDP_BR: findBySku('WDP_BR'),
        WDP_TR: findBySku('WDP_TR')
    };
}

/** Cek target WDP dan kirim notifikasi jika tercapai */
function checkWdpTargetsAndNotify(wdpCheapest) {
    const targets = Setting.get('price_targets') || { WDP_BR: '0', WDP_TR: '0' };
    const targetBr = parseInt(targets.WDP_BR, 10) || 0;
    const targetTr = parseInt(targets.WDP_TR, 10) || 0;
    const cheapestBr = wdpCheapest && wdpCheapest.brazil != null ? wdpCheapest.brazil : null;
    const cheapestTr = wdpCheapest && wdpCheapest.turkey != null ? wdpCheapest.turkey : null;

    if (cheapestBr != null && targetBr > 0) {
        if (cheapestBr <= targetBr) {
            if (!wdpTargetNotified.WDP_BR) {
                Notifier.send(
                    'WDP BR Target Reached',
                    `Harga termurah Brazil Rp ${Number(cheapestBr).toLocaleString('id-ID')} ≤ target Rp ${targetBr.toLocaleString('id-ID')}. Siap beli!`,
                    'wdp_target_br'
                );
                wdpTargetNotified.WDP_BR = true;
            }
        } else {
            wdpTargetNotified.WDP_BR = false;
        }
    }
    if (cheapestTr != null && targetTr > 0) {
        if (cheapestTr <= targetTr) {
            if (!wdpTargetNotified.WDP_TR) {
                Notifier.send(
                    'WDP TR Target Reached',
                    `Harga termurah Turkey Rp ${Number(cheapestTr).toLocaleString('id-ID')} ≤ target Rp ${targetTr.toLocaleString('id-ID')}. Siap beli!`,
                    'wdp_target_tr'
                );
                wdpTargetNotified.WDP_TR = true;
            }
        } else {
            wdpTargetNotified.WDP_TR = false;
        }
    }
}

class DigiflazzController {
    /** Refresh cache dari API; dipanggil otomatis tiap 10 menit */
    static async refreshCache() {
        try {
            console.log('[DIGIFLAZZ] Auto-refresh: mengambil data dari API...');
            await fetchAndUpdateCache();
            console.log('[DIGIFLAZZ] Auto-refresh selesai.');
        } catch (e) {
            console.error('[DIGIFLAZZ] Auto-refresh error:', e.message);
        }
    }

    /** Render halaman web Digiflazz topup dengan cache management */
    static async viewDashboard(req, res) {
        try {
            const accounts = Account.getAll();
            const now = Date.now();
            const useProductsCache = realStockCache.ts > 0 && (now - realStockCache.ts < CACHE_TTL_MS);
            const useSaldoCache = realStockCache.saldo_ts > 0 && (now - realStockCache.saldo_ts < SALDO_CACHE_TTL_MS);
            const forceRefreshSaldo = req.query.success === '1' || req.query.sent;
            let products = realStockCache.products;
            let saldo = realStockCache.saldo;

            if (!useProductsCache) {
                console.log('[DIGIFLAZZ] Cache produk kedaluwarsa — refresh dari API');
                await fetchAndUpdateCache();
                products = realStockCache.products;
                saldo = realStockCache.saldo;
            } else {
                if (!useSaldoCache || forceRefreshSaldo) {
                    saldo = await fetchBalanceOnly();
                    if (forceRefreshSaldo) console.log('[DIGIFLAZZ] Refresh saldo setelah topup');
                } else {
                    saldo = realStockCache.saldo;
                }
                console.log('[DIGIFLAZZ] Menggunakan cache produk; saldo', (useSaldoCache && !forceRefreshSaldo) ? 'dari cache' : 'baru');
            }

            // Filter aman (Pastikan products adalah array)
            const safeProducts = Array.isArray(products) ? products : [];

            // Filter hanya Mobile Legends
            const filtered = safeProducts.filter(p => {
                const brand = (p.brand || '').toString();
                const name = (p.product_name || '').toString().toLowerCase();
                return (
                    p.buyer_product_status === true &&
                    p.category === "Games" &&
                    (brand.includes("MOBILE LEGENDS") || name.includes("mobile legends"))
                );
            });

            // Urutkan harga termurah
            filtered.forEach(p => {
                if (p.price == null || typeof p.price !== 'number') p.price = 0;
            });
            filtered.sort((a, b) => (a.price || 0) - (b.price || 0));

            const wdp_cheapest = realStockCache.wdp_cheapest || { brazil: null, turkey: null, min: null };
            const wdp_current_prices = getWdpCurrentPricesBySku(realStockCache.products);
            const price_targets = Setting.get('price_targets') || { WDP_BR: '0', WDP_TR: '0' };

            const nextRefreshAt = realStockCache.ts + CACHE_TTL_MS;
            const topupHistory = TopupHistory.getAll();
            res.render('digiflazz', { 
                products: filtered, 
                saldo: saldo || 0,
                accounts: accounts || [],
                wdp_cheapest: wdp_cheapest,
                wdp_current_prices: wdp_current_prices,
                price_targets: price_targets,
                topup_history: topupHistory,
                success: req.query.success === '1',
                sent: req.query.sent || null,
                err: req.query.err || null,
                cache_info: {
                    cached_at: realStockCache.ts,
                    next_refresh_at: nextRefreshAt,
                    wait_ms: Math.max(0, nextRefreshAt - now)
                }
            });

        } catch (e) {
            console.error("[DIGIFLAZZ VIEW ERROR]", e);
            const def = { WDP_BR: null, WDP_TR: null };
            res.render('digiflazz', { 
                products: [], 
                saldo: 0, 
                accounts: [], 
                wdp_cheapest: { brazil: null, turkey: null, min: null }, 
                wdp_current_prices: def, 
                price_targets: { WDP_BR: '0', WDP_TR: '0' }, 
                topup_history: [], 
                success: false, 
                sent: null, 
                err: null, 
                cache_info: { cached_at: 0, next_refresh_at: 0, wait_ms: 0 } 
            });
        }
    }

    /**
     * Cek saldo - UNLIMITED, bisa dipanggil kapan saja.
     * Informative response dengan format jelas.
     */
    static async checkBalance(req, res) {
        try {
            console.log('[DIGI CTRL] checkBalance - checking current balance...');
            const result = await DigiflazzService.checkBalance();

            if (!result.success) {
                console.warn('[DIGI CTRL] checkBalance failed:', result.message);
                return res.status(400).json({
                    success: false,
                    message: result.message || 'Failed to check balance',
                    info: 'Pastikan akun Digiflazz valid dan koneksi internet stabil'
                });
            }

            const balance = result.balance || 0;
            console.log(`[DIGI CTRL] checkBalance success: Rp ${balance}`);
            return res.status(200).json({ 
                success: true, 
                balance,
                formatted: `Rp ${balance.toLocaleString('id-ID')}`,
                timestamp: new Date().toISOString()
            });
        } catch (err) {
            console.error('[DIGI CTRL] checkBalance error', err.message);
            return res.status(500).json({ 
                success: false, 
                message: 'Internal server error',
                error: err.message 
            });
        }
    }

    /**
     * Proses batch topup dari frontend atau worker.
     * Body accepts either: { items: [...] } atau single item object.
     * Item: { sku, customer_no, ref_id, nick, order_id, packs }
     * 
     * SECURITY:
     * - Validasi SKU tidak boleh kosong
     * - Validasi customer_no minimal 8 digit (standard ID game)
     * - ref_id harus UNIK (jangan double charging)
     * - Sanitasi semua input string
     */
    static async processBatch(req, res) {
        try {
            const raw = req.body;
            if (!raw) {
                return res.status(400).json({ 
                    success: false, 
                    message: 'Empty request body',
                    info: 'Kirim request dengan format { items: [...] } atau single item' 
                });
            }

            const items = Array.isArray(raw) ? raw : (Array.isArray(raw.items) ? raw.items : [raw]);
            
            if (!Array.isArray(items) || items.length === 0) {
                return res.status(400).json({ 
                    success: false, 
                    message: 'No items to process',
                    info: 'Array items kosong atau tidak valid' 
                });
            }

            console.log(`[DIGI CTRL] processBatch - processing ${items.length} items`);
            const results = [];

            for (const it of items) {
                // Validate SKU - REQUIRED
                const sku = (it.sku || it.buyer_sku_code || '').toString().trim();
                if (!sku) {
                    results.push({ 
                        ref: it.ref_id || 'unknown', 
                        success: false, 
                        status: 'failed',
                        message: 'SKU is required',
                        info: 'Gunakan buyer_sku_code atau sku field' 
                    });
                    continue;
                }

                // Validate customer number - REQUIRED (min 8 digits)
                const customer_no_raw = (it.customer_no || it.target || it.customer || '').toString().trim();
                const customer_no_digits = customer_no_raw.replace(/\D/g, '');
                
                if (!customer_no_raw || customer_no_digits.length < 8) {
                    results.push({ 
                        ref: it.ref_id || 'unknown', 
                        success: false, 
                        status: 'failed',
                        message: 'Invalid customer number format (minimum 8 digits)',
                        received: customer_no_raw,
                        info: 'Format: User ID + Zone (contoh: 123456789(123) = 123456789123)' 
                    });
                    continue;
                }

                const customer_no = customer_no_digits;
                const ref = (it.ref_id || it.ref || it.order_id || `REF_${Date.now()}`).toString().trim();
                const nick = it.nick ? it.nick.toString().trim() : null;
                const orderId = it.order_id ? it.order_id.toString().trim() : null;
                const packs = Math.max(1, parseInt(it.packs, 10) || 1);

                console.log(`[DIGI CTRL] Processing item: ref=${ref}, sku=${sku}, customer=${customer_no}, packs=${packs}`);

                try {
                    const r = await DigiflazzService.transact(sku, customer_no, ref);

                    // Extract price/nominal from Digiflazz API response
                    // API returns price in r.data.price (e.g., 25000 for Rp 25.000)
                    const apiPrice = r.data && r.data.price ? parseInt(r.data.price, 10) : 0;
                    const displayPrice = apiPrice > 0 ? apiPrice : null;  // null if price not returned

                    // Simpan ke riwayat topup dengan status dari API
                    TopupHistory.add({
                        ref_id: ref,
                        order_id: orderId || ref,
                        sku: sku || '-',
                        target_data: customer_no || '-',
                        buyer_name: nick || '-',
                        amount: packs,
                        nominal: displayPrice,  // ← Actual price dari API (e.g., Rp 25.000)
                        saldo: r.data && r.data.buyer_last_saldo ? r.data.buyer_last_saldo : null,  // Remaining balance after transaction
                        status: r.status || 'failed', // Use actual status from Digiflazz API
                        note: r.message || (r.data ? JSON.stringify(r.data) : '')
                    });

                    // IMPORTANT: Only apply to account if status is DEFINITIVELY 'success'
                    // NOT just if r.success=true. Pending transactions should NOT add to account yet.
                    const statusCheck = (r.status || '').toLowerCase().trim();
                    
                    if (statusCheck === 'success' && nick) {
                        try {
                            Account.applyDigiSuccess(nick, packs);
                            if (orderId) {
                                Order.moveActiveToHistory(orderId, 'DONE', { receipt_data: JSON.stringify(r.data || r.message) });
                            }
                            console.log(`[DIGI CTRL] ✓ SUCCESS: Account updated - nick=${nick}, packs=${packs}, nominal=Rp ${displayPrice || '?'}, status=${r.status}`);
                        } catch (e) {
                            console.error('[DIGI CTRL] apply success error', e.message);
                        }
                    } else if (statusCheck === 'pending' && nick) {
                        console.log(`[DIGI CTRL] ⏳ PENDING: Will need reconciliation - nick=${nick}, ref=${ref}, packs=${packs}, nominal=Rp ${displayPrice || '?'}`);
                    } else if (statusCheck === 'failed' && nick) {
                        console.log(`[DIGI CTRL] ❌ FAILED: Account unchanged - nick=${nick}, ref=${ref}, nominal=Rp ${displayPrice || '?'}, error=${r.message}`);
                    }

                    results.push({
                        ref, 
                        success: (statusCheck === 'success'),
                        status: r.status,
                        message: r.message,
                        data: r.data || null,
                        timestamp: new Date().toISOString()
                    });

                } catch (err) {
                    console.error('[DIGI CTRL] processBatch item error', err.message);
                    TopupHistory.add({ 
                        ref_id: ref, 
                        order_id: orderId || ref, 
                        sku, 
                        target_data: customer_no, 
                        buyer_name: nick || '-', 
                        amount: packs, 
                        status: 'failed', 
                        note: err.message 
                    });
                    results.push({ 
                        ref, 
                        success: false, 
                        status: 'failed', 
                        message: err.message,
                        timestamp: new Date().toISOString()
                    });
                }
            }

            console.log(`[DIGI CTRL] processBatch complete: ${results.length} items processed`);
            return res.status(200).json({ 
                success: true, 
                processed: results.length,
                results,
                timestamp: new Date().toISOString()
            });
        } catch (err) {
            console.error('[DIGI CTRL] processBatch error', err.message);
            return res.status(500).json({ 
                success: false, 
                message: 'Internal server error',
                error: err.message 
            });
        }
    }

    /** Callback dari bot/worker (Python) atau pihak lain untuk konfirmasi topup */
    static callbackTopupSuccess(req, res) {
        try {
            if (!req.body) {
                return res.status(400).json({ success: false, message: 'Empty request body' });
            }

            const nick = req.body.nick;
            const status = (req.body.status || 'pending').toString();
            const action = req.body.action || '';
            const qty = parseInt(req.body.qty, 10) || 1;

            TopupHistory.add({
                ref_id: req.body.ref_id || (`CB_${Date.now()}`),
                order_id: req.body.order_id || req.body.ref_id || ('CB_' + Date.now()),
                sku: req.body.sku || '-',
                target_data: req.body.target || nick || '-',
                buyer_name: nick || '-',
                amount: qty,
                status: status,
                note: `callback action=${action}`
            });

            if (status === 'success') {
                // Jika action = force_add -> langsung tambahkan stok (legacy)
                if (action === 'force_add') {
                    Account.addStock(nick, qty);
                } else {
                    Account.applyDigiSuccess(nick, qty);
                }
            }

            Log.add('DIGI_CALLBACK', `Callback for ${nick} status=${status} action=${action}`);
            return res.status(200).json({ success: true });
        } catch (err) {
            console.error('[DIGI CTRL] callbackTopupSuccess error', err.message);
            return res.status(500).json({ success: false, message: err.message });
        }
    }

    /** Hapus semua entri pending di riwayat topup (helper admin) */
    static clearPending(req, res) {
        try {
            const drv = new JSONDriver(TOPUP_DB_PATH, { entries: [], reset_at: Date.now() });
            const data = drv.read();
            const originalCount = (data.entries || []).length;
            const kept = (data.entries || []).filter(e => (e.status || '').toString().toLowerCase() !== 'pending');
            const removedCount = originalCount - kept.length;
            data.entries = kept;
            drv.write(data);
            // Fix #4: Proper log message with actual counts
            console.log(`[DIGI CTRL] Cleared ${removedCount} pending entries. Kept ${kept.length}.`);
            Log.add('DIGI_CLEAR_PENDING', `Removed ${removedCount} pending entries, kept ${kept.length}`);
            return res.status(200).json({ success: true, kept: kept.length, removed: removedCount });
        } catch (err) {
            console.error('[DIGI CTRL] clearPending error', err.message);
            return res.status(500).json({ success: false, message: err.message });
        }
    }

    static getHistory(req, res) {
        try {
            const all = TopupHistory.getAll();
            return res.status(200).json({ success: true, data: all });
        } catch (err) {
            console.error('[DIGI CTRL] getHistory error', err.message);
            return res.status(500).json({ success: false, message: err.message });
        }
    }

    /**
     * Admin/Debug endpoint: Info cache rate limit status semua endpoint.
     */
    static getCacheInfo(req, res) {
        try {
            const info = DigiflazzCache.getInfo();
            return res.status(200).json({ success: true, cache: info });
        } catch (err) {
            console.error('[DIGI CTRL] getCacheInfo error', err.message);
            return res.status(500).json({ success: false, message: err.message });
        }
    }

    /**
     * Admin endpoint: Reset semua cache (untuk testing).
     */
    static resetCache(req, res) {
        try {
            DigiflazzCache.reset();
            Log.add('DIGI_CACHE_RESET', 'Cache di-reset oleh admin');
            return res.status(200).json({ success: true, message: 'Cache berhasil di-reset' });
        } catch (err) {
            console.error('[DIGI CTRL] resetCache error', err.message);
            return res.status(500).json({ success: false, message: err.message });
        }
    }

    static pollPendingStatus(req, res) {
        try {
            const all = TopupHistory.getAll();
            const pending = all.filter(e => (e.status || '').toString().toLowerCase() === 'pending');
            return res.status(200).json({ success: true, pending });
        } catch (err) {
            console.error('[DIGI CTRL] pollPendingStatus error', err.message);
            return res.status(500).json({ success: false, message: err.message });
        }
    }
}

module.exports = DigiflazzController;
