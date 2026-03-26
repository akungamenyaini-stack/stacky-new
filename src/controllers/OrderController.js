const Account = require('../models/Account');
const Order = require('../models/Order');
const Log = require('../models/Log');
const Setting = require('../models/Setting');
const gameConfig = require('../../config/game');
const constants = require('../../config/constants');

const PACK_DM = gameConfig.limits.topup_pack_dm || 80;
const PACK_DAYS = gameConfig.limits.wdp_days_per_pack || 7;

class OrderController {
    // 1. Halaman Kasir (/cashier) — produk dari Pengaturan (DAFTAR PRODUK)
    static cashier(req, res) {
        const accounts = Account.getAll();
        const set = Setting.get();
        const products = Array.isArray(set.products) ? set.products : [];
        const available = []; 
        const forecast = []; 
        const preorder = [];
        const TARGET = gameConfig.limits.target_dm;

        // Logika sortir akun
        accounts.forEach(acc => {
            const pot = Account.calculatePotential(acc);
            if (pot.real >= TARGET) available.push(acc);
            else if (pot.potential_capped >= TARGET) forecast.push(acc);
            else preorder.push(acc);
        });

        // ✓ ISSUE #5 FIX: Pass gameConfig to frontend
        res.render('cashier', { 
            available, forecast, preorder, 
            accounts, products,
            gameConfig: {
                limits: {
                    wdp_daily_reward: gameConfig.limits.wdp_daily_reward || 20,
                    cap_potential: 140,
                    target_dm: 300
                }
            }
        });
    }

    // 2. Halaman Monitor Order (/orders)
    static monitor(req, res) {
        const rawActive = Order.getActive();
        const rawHistory = Order.getHistory();
        const set = Setting.get();
        const accounts = Account.getAll();
        const normal = (o) => ({
            ...o,
            sender_nick: o.sender_nick || o.executor || '-',
            sender_id: (o.sender_id != null && o.sender_id !== '') ? String(o.sender_id) : ((o.executor_id != null && o.executor_id !== '') ? String(o.executor_id) : '-')
        });
        const active = rawActive.map(normal);
        const history = rawHistory.map(normal);
        res.render('orders', {
            active,
            history,
            searchQuery: req.query.q || "",
            accounts,
            receipt_template_a_id: set.receipt_template_a_id != null ? set.receipt_template_a_id : '',
            receipt_template_a_en: set.receipt_template_a_en != null ? set.receipt_template_a_en : '',
            receipt_template_b_id: set.receipt_template_b_id != null ? set.receipt_template_b_id : '',
            receipt_template_b_en: set.receipt_template_b_en != null ? set.receipt_template_b_en : ''
        });
    }

    // 3. Proses Order Manual (/process-order)
    static async process(req, res) {
        const Validators = require('../utils/validators');
        const { orderId, item, targetId, targetZone, targetNick, buyer, qty, akunAdmin, selling_price, selling_price_override_reason } = req.body;
            
            // ✅ MASALAH #7 FIX: Validate input data
            try {
                Validators.validateOrderId(orderId, Order.getActive());
                Validators.validateBuyerName(buyer);
                Validators.validateItemName(item);
            } catch (validationErr) {
                await Log.add({
                    type: 'ORDER_VALIDATION_ERROR',
                    orderId: orderId,
                    error: validationErr.message,
                    timestamp: new Date().toISOString()
                });
                return res.status(400).render('error', {
                    title: 'Data Order Tidak Valid',
                    message: validationErr.message,
                    backUrl: '/cashier'
                });
            }
            
            const all = Account.getAll();
            const akunList = (akunAdmin || '').split(',').map(s => s.trim()).filter(Boolean);
            
            // ✓ QW-2 OPTIMIZATION: Use Account.findByNick() for O(1) lookups instead of all.find()
            const matched = akunList
                .map(n => {
                    const result = Account.findByNick(n);
                    return result.data;  // Get the account data
                })
                .filter(Boolean);

            // ✓ ISSUE #3 FIX: Explicit validation for account not found
            if (matched.length === 0) {
                await Log.add('ORDER_ERROR_NO_ACCOUNT', {
                    input: akunAdmin,
                    availableAccounts: all.map(a => a.nick).join(', ')
                });
            
            return res.status(400).render('error', {
                title: 'Akun Gudang Tidak Ditemukan',
                message: `Akun gudang "${akunAdmin}" tidak ada dalam sistem.`,
                details: `Akun yang tersedia: ${all.map(a => `${a.nick} (${a.diamond} DM)`).join(', ')}`,
                suggestion: 'Periksa ejaan nama akun dan coba lagi.',
                backUrl: '/cashier'
            });
        }

        try {
            if (matched.length > 0) {
            // === HARGA PENJUALAN LOGIC ===
            // Cari product dari setting untuk ambil default harga
            const set = Setting.get();
            const products = Array.isArray(set.products) ? set.products : [];
            
            // ✓ BUG FIX: Strip "Nx " prefix from item name before searching
            // Frontend sends "2x Starlight Card (7 Hari)" but products.json has "Starlight Card (7 Hari)"
            // So we need to extract the actual product name
            let cleanItemName = item;
            const quantityPrefixMatch = item.match(/^(\d+)x\s+(.+)$/);
            if (quantityPrefixMatch) {
                cleanItemName = quantityPrefixMatch[2]; // Extract name after "Nx "
            }
            
            const productItem = products.find(p => p.name === cleanItemName);
            const selling_price_default = productItem ? (productItem.price || 0) : 0;
            
            // ✓ BUG FIX: nominal should be qty × price_per_item, not just qty!
            // Example: qty=2, price=300 → nominal=600 (not 2!)
            const nominal = (parseInt(qty) || 1) * selling_price_default;
            
            // Debug log untuk memastikan harga tertanggap
            if (!productItem) {
                console.warn(`[ORDER] Product "${cleanItemName}" not found in settings. Available: ${products.map(p => p.name).join(', ')}`);
            }
            
            const selling_price_is_override = selling_price && parseInt(selling_price) !== selling_price_default;
            const final_selling_price = selling_price ? parseInt(selling_price) : selling_price_default;
            // Snapshot akun admin saat transaksi (untuk struk Itemku immutable)
            const sender_nick = matched.map(a => a.nick || '-').join(',');
            const sender_id = matched.map(a => a.id || a.game_id || '-').join(',');

            // ✓ ISSUE #2 FIX: Distribute deduction across all matched accounts
            const deductionBreakdown = constants.helpers.createDeductionBreakdown(nominal, matched);
            
            // ✓ QW-2 OPTIMIZATION: Use Account.findIndexByNick() for O(1) lookups instead of all.findIndex()
            Object.entries(deductionBreakdown).forEach(([nick, amount]) => {
                const idx = Account.findIndexByNick(nick);
                if (idx !== -1) {
                    all[idx].diamond -= amount;
                }
            });
            await Account.saveAll(all);

            // ✓ ISSUE #2 FIX: Store deduction breakdown for audit trail
            // Simpan Order
            const newOrder = {
                id: orderId,
                item_name: item,
                target_data: `${targetId} (${targetZone}) ${targetNick || ''}`.trim(),
                target_id_search: targetId,
                buyer_name: buyer,
                executor: akunAdmin,
                sender_nick,
                sender_id,
                nominal: nominal,
                qty: parseInt(qty) || 1,
                created_at: Date.now(),
                due_date: Date.now() + (7 * 24 * 60 * 60 * 1000),  // ✓ KARTU: Always +7 days preserves original time
                selling_price: final_selling_price,
                selling_price_default: selling_price_default,
                selling_price_is_override: selling_price_is_override,
                selling_price_override_reason: selling_price_override_reason || '',
                status: 'PENDING',
                type: 'MANUAL', // Pembeda dengan Digiflazz
                notified: false,
                deduction_breakdown: deductionBreakdown  // ← NEW: Track who paid what
            };

            await Order.addActive(newOrder);
            
            // === AUDIT LOG: Track jika ada price override ===
            if (selling_price_is_override) {
                const logMsg = `[PRICE-OVERRIDE] Order ${orderId}: Rp ${selling_price_default} → Rp ${final_selling_price} | Reason: ${selling_price_override_reason || 'N/A'}`;
                await Log.add('ORDER_PRICE_OVERRIDE', logMsg);
                console.log(`[ORDER] ${logMsg}`);
            } else {
                await Log.add('NEW_ORDER', `Order Manual ${orderId} dibuat oleh ${akunAdmin} | Harga: Rp ${final_selling_price}`)
            }
            }
        } catch (error) {
            console.error('[PROCESS ERROR]', error.message);
            await Log.add('ORDER_PROCESS_ERROR', error.message).catch(() => {});
            return res.status(500).render('error', {
                title: 'Gagal Membuat Order',
                message: error.message,
                backUrl: '/cashier'
            });
        }
            
        // ✓ ISSUE #2 FIX: Log COMBO order details
        if (matched.length > 1) {
            Log.add('ORDER_COMBO_CREATED', {
                orderId,
                accounts: Object.keys(deductionBreakdown),
                breakdown: deductionBreakdown,
                totalNominal: nominal
            });
        }
        res.redirect('/');
    }

    // 4. Selesaikan Order (/finish-order) — generate struk Itemku saat success
    static finish(req, res) {
        const { id } = req.body;
        
        // ✓ QW-2 OPTIMIZATION: Use Order.findById() for O(1) lookup instead of active.find()
        const order = Order.findById(id);
        let extraFields = {};
        if (order) {
            const receiptText = OrderController.generateReceiptText(order);
            if (receiptText) extraFields = { receipt_data: receiptText };

            // === PROFIT TRACKING ===
            // Record profit ketika order selesai
            try {
                // Detect product dan diamonds (default Starlight = 300 DM)
                let productName = order.item_name || 'General Product';
                let diamondsUsed = 300; // Default untuk Starlight Card

                // Bisa di-extend nanti: parse dari order.item_name atau dari database produk
                if (productName.toLowerCase().includes('starlight')) {
                    diamondsUsed = 300;
                } else if (productName.toLowerCase().includes('custom')) {
                    diamondsUsed = order.nominal_dm || 300; // Bisa custom
                }

                // Log transaksi
                if (Log && Log.add) {
                    Log.add('ORDER_COMPLETED', `Order selesai: ${id} | Product: ${productName}`);
                }
            } catch (err) {
                console.error('[PROFIT-ERROR]', err.message);
                if (Log && Log.add) Log.add('PROFIT_ERROR', `Gagal record profit: ${err.message}`);
            }
        }
        Order.moveActiveToHistory(id, 'DONE', extraFields);
        if (Log && Log.add) Log.add('ORDER_DONE', `Order ${id} selesai.`);
        res.redirect('/orders');
    }

    /** Helper: ambil template lalu replace keyword. type = 'A' (pending/follow) | 'B' (success), lang = 'id' | 'en' */
    static getReceipt(order, type, lang) {
        if (!order) return '';
        const key = type === 'A'
            ? (lang === 'en' ? 'receipt_template_a_en' : 'receipt_template_a_id')
            : (lang === 'en' ? 'receipt_template_b_en' : 'receipt_template_b_id');
        const template = (Setting.get(key) || '').trim();
        
        // ✓ RECEIPT FIX: Extract basic sender info
        const nick = (order.sender_nick || order.executor || '-').toString();
        const gameId = (order.sender_id != null && order.sender_id !== '' ? order.sender_id : '-').toString();
        
        // ✓ RECEIPT FIX: Date calculations with smart delivery scheduling
        // ✓ RECEIPT FIX: Date calculations with smart delivery scheduling
        // Always recalculate based on created_at and UTC cutoff, ignore pre-calculated due_date
        const createdAtUTC = new Date(order.created_at || Date.now());
        const hourInUTC = createdAtUTC.getHours();
        
        // Logic: 08:00 UTC = 15:00 WIB (cutoff time)
        //        If order created before 08:00 UTC → deliver +7 days at 08:00 UTC (15:00 WIB)
        //        If order created at/after 08:00 UTC → deliver +8 days at 08:00 UTC (15:00 WIB)
        const daysToAdd = hourInUTC < 8 ? 7 : 8;
        
        // Calculate delivery date
        let dueDate = new Date(createdAtUTC);
        dueDate.setDate(dueDate.getDate() + daysToAdd);
        dueDate.setHours(8, 0, 0, 0); // Set time to 08:00 UTC = 15:00 WIB
        
        const d = dueDate.getDate();
        const m = dueDate.getMonth() + 1;
        const y = dueDate.getFullYear();
        const dateString = `${d}/${m}/${y}, 15.00 WIB`;
        const dateId = `${d}/${m}/${y}`;
        const dateEn = dueDate.toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric' });

        // ✓ RECEIPT FIX: Extract target info from target_data
        // Format: "123456789 (Zone 1) Swordmaster" → split by () to get parts
        const targetParts = (order.target_data || '').split(/[()]/);
        const targetId = (order.target_id_search || targetParts[0]?.trim() || '-').toString();
        const targetNick = targetParts.length > 2 ? targetParts[2].trim() : '-';

        // ✓ RECEIPT FIX: Generate SENDER_LIST from deduction_breakdown (for COMBO orders) or fallback to sender_nick/id
        let senderList = '';
        const nicks = (order.sender_nick || '').split(',').map(n => n.trim()).filter(Boolean);
        const ids = (order.sender_id || '').split(',').map(i => i.trim()).filter(Boolean);
        
        if (order.deduction_breakdown && typeof order.deduction_breakdown === 'object' && Object.keys(order.deduction_breakdown).length > 0) {
            // COMBO order: use breakdown data with formatted list
            if (nicks.length === 1) {
                senderList = `Nick : ${nicks[0]}\nId     : ${ids[0] || '-'}`;
            } else {
                senderList = nicks.map((nick, idx) => {
                    const id = idx < ids.length ? ids[idx] : '-';
                    return `${idx + 1}. Nick : ${nick}\n   Id     : ${id}`;
                }).join('\n');
            }
        } else if (nicks.length > 0) {
            // Single or simple order: use sender_nick/sender_id with formatted list
            if (nicks.length === 1) {
                senderList = `Nick : ${nicks[0]}\nId     : ${ids[0] || '-'}`;
            } else {
                senderList = nicks.map((nick, idx) => {
                    const id = idx < ids.length ? ids[idx] : '-';
                    return `${idx + 1}. Nick : ${nick}\n   Id     : ${id}`;
                }).join('\n');
            }
        }

        // ✓ RECEIPT FIX: Replace ALL 12 placeholders
        const replace = (t) => (t || '')
            .replace(/%ORDER_ID%/g, (order.id || '-').toString())
            .replace(/%ITEM%/g, (order.item_name || '-').toString())
            .replace(/%BUYER%/g, (order.buyer_name || '-').toString())
            .replace(/%TARGET_FULL%/g, (order.target_data || '-').toString())
            .replace(/%TARGET_NICK%/g, targetNick)
            .replace(/%TARGET_ID%/g, targetId)
            .replace(/%SENDER_NICK%/g, nick)
            .replace(/%SENDER_ID%/g, gameId)
            .replace(/%DATE%/g, dateString)
            .replace(/%DATE_ID%/g, dateId)
            .replace(/%DATE_EN%/g, dateEn)
            .replace(/%SENDER_LIST%/g, senderList);

        if (template) return replace(template);

        if (type === 'A') {
            return replace('Halo kak, mohon Add Friend akun ini: %SENDER_NICK% (ID: %SENDER_ID%) agar item bisa dikirim.\nPesanan: %ITEM% | Pembeli: %BUYER% | %DATE%');
        }
        return replace('Pesanan %ITEM% sudah dikirim. Terima kasih, %BUYER%.\n%DATE%');
    }

    /** Generate teks struk B (Success) untuk disimpan saat finish */
    static generateReceiptText(order) {
        return OrderController.getReceipt(order, 'B', 'id');
    }

    /** Generate struk tunda (untuk delay order) */
    static generateDelayReceiptText(order, resumeAt) {
        if (!order) return '';
        const d = new Date(resumeAt);
        const dateStr = `${d.getDate()}/${d.getMonth() + 1}/${d.getFullYear()}, 15.00 WIB`;
        return `⚠️ PESANAN DITUNDA\nAlasan: Menunggu Add Friend\nEstimasi Kirim: ${dateStr}`;
    }

    // 7. Tunda Order (/delay-order)
    static async delay(req, res) {
        try {
            const { id, days } = req.body;
            const daysNum = Math.max(1, parseInt(days, 10) || 1);
            const resumeAt = Date.now() + daysNum * 24 * 60 * 60 * 1000;
            const order = Order.getActive().find(o => o.id === id);
            if (!order) {
                return res.redirect('/orders');
            }
            const receiptTunda = OrderController.generateDelayReceiptText(order, resumeAt);
            
            // ✅ MASALAH #5 FIX: Await async method
            await Order.updateActive(id, { status: 'delayed', resume_at: resumeAt, receipt_data: receiptTunda });
            
            if (Log && Log.add) await Log.add({
                type: 'ORDER_DELAYED',
                orderId: id,
                days: daysNum,
                resumeAt: resumeAt,
                timestamp: new Date().toISOString()
            });
            
            res.redirect('/orders');
        } catch (err) {
            console.error('[ORDER] Error delaying order:', err.message);
            res.status(500).render('error', { message: 'Failed to delay order' });
        }
    }

    // 6. Batalkan Order (/cancel-order)
    static async cancel(req, res) {
        try {
            const { id } = req.body;
            const order = await Order.moveActiveToHistory(id, 'CANCELLED');
            
            if (order) {
                // Jika Manual, Balikin Stok ke Akun
                if (order.type !== 'DIGI') {
                    // ✓ ISSUE #2 FIX: Use deduction breakdown for refund
                    const breakdown = order.deduction_breakdown || { [order.executor]: order.nominal };
                    
                    // Changed forEach to for...of to properly await async calls
                    for (const [nick, amount] of Object.entries(breakdown)) {
                        const { index, all } = Account.findByNick(nick);
                        if (index !== -1) {
                            all[index].diamond += amount;
                            await Account.saveAll(all);
                            await Log.add('ORDER_REFUND_SUCCESS', `Order ${id}: Refunded ${amount} DM to ${nick}`);
                        } else {
                            // ✓ ISSUE #4 FIX: Log when refund fails
                            await Log.add('ORDER_REFUND_FAILED', {
                                orderId: id,
                                account: nick,
                                amount: amount,
                                reason: 'Account not found (possibly deleted)'
                            });
                        }
                    }
                }
                if (Log && Log.add) await Log.add('ORDER_CANCEL', `Order ${id} dibatalkan.`);
            }
            res.redirect('/orders');
        } catch (error) {
            console.error('[CANCEL ERROR]', error.message);
            await Log.add('ORDER_CANCEL_ERROR', error.message).catch(() => {});
            res.status(500).send('Gagal membatalkan order: ' + error.message);
        }
    }

    // === PARSER: Parse completed order to cashier form ===
    static parseOrder(req, res) {
        try {
            const { orderId } = req.params;
            
            // Cari order dari history (completed orders)
            const history = Order.getHistory(999); // Get all history to find order
            const order = history.find(o => o.id === orderId);
            
            if (!order) {
                return res.status(404).json({ error: 'Order tidak ditemukan' });
            }
            
            // Extract product data
            const itemName = order.item_name || '';
            // Extract quantity dari item_name format: "Nx Product Name"
            let qty = 1;
            const qtyMatch = itemName.match(/^(\d+)x\s+/);
            if (qtyMatch) {
                qty = parseInt(qtyMatch[1]) || 1;
            }
            
            // Extract product name (without quantity prefix)
            let productName = itemName.replace(/^\d+x\s+/, '');
            
            // Extract target info dari target_data
            const targetData = order.target_data || '';
            const targetMatch = targetData.match(/^(\d+)\s+\((\d+)\)\s*(.*)?$/);
            let targetId = '';
            let targetZone = '';
            let targetNick = '';
            if (targetMatch) {
                targetId = targetMatch[1];
                targetZone = targetMatch[2];
                targetNick = targetMatch[3] || '';
            }
            
            // Harga jual
            const sellingPrice = order.selling_price || order.selling_price_default || 0;
            
            // Calculate biaya itemku (5%) dan total pendapatan
            const biayaItemku = Math.round(sellingPrice * 0.05);
            const totalPendapatan = sellingPrice - biayaItemku;
            
            // Parse sender info (bisa multiple accounts)
            const senderNick = order.sender_nick || order.executor || '';
            const senderId = order.sender_id || order.executor_id || '';
            
            // Build parsed data object
            const parsedData = {
                orderId: order.id,
                item: productName,
                qty: qty,
                targetId: targetId,
                targetZone: targetZone,
                targetNick: targetNick,
                buyer: order.buyer_name || '',
                akunAdmin: senderNick,
                senderId: senderId,
                selling_price: sellingPrice,
                selling_price_default: order.selling_price_default || 0,
                selling_price_is_override: order.selling_price_is_override || false,
                selling_price_override_reason: order.selling_price_override_reason || '',
                biayaItemku: biayaItemku,
                totalPendapatan: totalPendapatan,
                nominal: order.nominal || (qty * (order.selling_price_default || 0))
            };
            
            res.json(parsedData);
        } catch (error) {
            console.error('[PARSE ERROR]', error.message);
            res.status(500).json({ error: error.message });
        }
    }
}

module.exports = OrderController;