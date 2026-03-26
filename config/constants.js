/**
 * 🎮 CONSTANTS & FORMULAS - Central Config Module
 * 
 * Seperti Module Script di Roblox Studio
 * Tempat semua rumus penting, setting penting, dan value penting
 * 
 * 🚀 Ubah di sini untuk mengubah behavior sistem!
 */

module.exports = {
    // ═══════════════════════════════════════════════════════════════
    // 💎 PRODUK & HARGA
    // ═══════════════════════════════════════════════════════════════
    products: {
        STARLIGHT_CARD: {
            name: 'Starlight Card (7 Hari)',
            price_dm: 300,        // ← Harga utama: 300 DM per unit
            max_quantity: 99,     // Max qty per order
            duration_days: 7,
            type: 'GIFT_ITEM'
        },
        // Bisa tambah produk lain di sini
    },

    // ═══════════════════════════════════════════════════════════════
    // 💰 SISTEM WAREHOUSE & STOCK
    // ═══════════════════════════════════════════════════════════════
    warehouse: {
        // Ketika order dibuat, berapa DM minimum yang harus ada?
        // (Ini untuk "available" vs "forecast" classification)
        min_stock_dm: 300,        // Minimum stok untuk disebut "available"
        
        // Perlu ditunjukkan kepada operator bahwa stok ini sudah di-reserve
        // untuk order PENDING di-finish
        show_reserved_as_unavailable: true,
    },

    // ═══════════════════════════════════════════════════════════════
    // 📊 SISTEM WDP (WEEKLY DIAMOND PASS)
    // ═══════════════════════════════════════════════════════════════
    wdp: {
        // Berapa DM yang didapat per hari dari WDP?
        daily_reward: 20,         // ← PENTING: 20 DM/hari WDP
        
        // Kapan reset WDP? (jam berapa dalam WIB)
        reset_hour: 15,           // Jam 15:00 WIB (waktu reset server MLBB)
        
        // Berapa hari dalam 1 "pack"?
        days_per_pack: 7,         // 1 pack = 7 hari WDP
        
        // Berapa DM dalam 1 pack?
        dm_per_pack: 80,          // 1 pack = 80 DM (= 7 hari × 20 DM)
        
        // Kapan maksimal potential WDP yang bisa dihitung?
        // (dibatasi agar tidak terlalu besar)
        max_potential_cap: 140,   // Max potensi WDP yg dihitung: 140 DM
        
        // Formula: 
        // potentialWDP = min(wdp_days × daily_reward, max_potential_cap)
        // totalAsset = diamond + potentialWDP
        formula: {
            description: 'Hitung asset total dari akun untuk recommendation',
            pseudocode: `
                dailyReward = config.wdp.daily_reward
                potentialWDP = min(account.wdp_days × dailyReward, config.wdp.max_potential_cap)
                totalAsset = account.diamond + potentialWDP
                return totalAsset
            `
        }
    },

    // ═══════════════════════════════════════════════════════════════
    // 🎯 ACCOUNT CLASSIFICATION
    // ═══════════════════════════════════════════════════════════════
    account_classification: {
        // Ketika mencari akun untuk order, kita klasifikasi jadi 3 kategori:
        
        // Kategori 1: AVAILABLE
        // - Diamond saat ini >= target_dm
        // - Bisa handle order tanpa perlu WDP
        available: {
            label: '✅ Saldo Cukup',
            condition: 'account.diamond >= target_dm',
            priority: 1  // Recommended first
        },
        
        // Kategori 2: FORECAST
        // - Diamond saat ini < target_dm
        // - Tapi total_asset (diamond + WDP potential) >= target_dm
        // - Bisa handle order dengan bantuan WDP
        forecast: {
            label: '⚠️ Potensi Cukup',
            condition: 'account.diamond < target_dm AND totalAsset >= target_dm',
            priority: 2  // Recommended second
        },
        
        // Kategori 3: PREORDER
        // - Total asset masih < target_dm
        // - Tidak bisa handle order saat ini
        preorder: {
            label: '❌ Stok Terbatas',
            condition: 'totalAsset < target_dm',
            priority: 3  // Not recommended
        },
        
        // Target DM untuk setiap order (referensi)
        target_dm: 300,  // Harus ada 300 DM untuk handle 1x Starlight Card
    },

    // ═══════════════════════════════════════════════════════════════
    // 📦 COMBO SYSTEM
    // ═══════════════════════════════════════════════════════════════
    combo: {
        // Ketika qty > 1, kita cari kombinasi akun yang bisa handle
        
        // Maksimal berapa akun yang bisa di-combo?
        max_accounts_in_combo: 5,
        
        // Bagaimana cara distribute deduction?
        // OPTION: "equal" = bagi rata, "proportional" = sesuai diamond
        distribution_method: 'equal',  // Sekarang pakai equal split
        
        // Contoh:
        // qty = 2, total_needed = 600 DM
        // accounts = [arda17, arda41]
        // 
        // Dengan "equal" distribution:
        // - arda17: bayar 300 DM
        // - arda41: bayar 300 DM
        
        algorithm: {
            description: 'Find optimal combo accounts for qty > 1',
            pseudocode: `
                for numAccounts = 1 to max_accounts_in_combo:
                    capable = filter accounts where totalAsset >= unitPrice
                    if capable.length >= qty:
                        return capable[0:qty]  // Take first qty accounts
                
                if no combination found:
                    return null  // No valid combo
                
                // Distribute deduction
                amountPerAccount = floor(totalNeeded / numAccounts)
                remainder = totalNeeded % numAccounts
                breakdown = {}
                for each account in combo:
                    if isLastAccount:
                        breakdown[account] = amountPerAccount + remainder
                    else:
                        breakdown[account] = amountPerAccount
            `
        }
    },

    // ═══════════════════════════════════════════════════════════════
    // 📋 ORDER SYSTEM
    // ═══════════════════════════════════════════════════════════════
    order: {
        // Statuses yang mungkin
        statuses: ['PENDING', 'DONE', 'CANCELLED', 'DELAYED'],
        
        // Default status saat order dibuat
        default_status: 'PENDING',
        
        // Order types
        types: ['MANUAL', 'DIGI'],  // MANUAL = gift item, DIGI = topup
        
        // Berapa lama sebelum order PENDING di-auto-cancel? (dalam jam)
        // null = tidak ada auto-cancel
        pending_timeout_hours: null,  // Uncomment jika ingin auto-cancel
        
        // Receipt generation
        receipt: {
            enable_receipts: true,
            format: 'structured_text'  // Bisa 'base64', 'structured_text', dll
        }
    },

    // ═══════════════════════════════════════════════════════════════
    // 🔔 NOTIFIKASI & LOG
    // ═══════════════════════════════════════════════════════════════
    notifications: {
        // Seberapa sering check notifikasi? (milliseconds)
        check_interval: 60000,  // 60 detik
        
        // Log setiap action?
        enable_action_logging: true,
        
        // Action mana yang harus di-log?
        log_actions: [
            'ORDER_CREATED',
            'ORDER_FINISHED',
            'ORDER_CANCELLED',
            'ORDER_DELAYED',
            'COMBO_ORDER',
            'STOCK_DEDUCTION',
            'STOCK_REFUND',
            'ERROR_ACCOUNT_NOT_FOUND',
            'ERROR_REFUND_FAILED'
        ]
    },

    // ═══════════════════════════════════════════════════════════════
    // 🛡️ VALIDATION & CONSTRAINTS
    // ═══════════════════════════════════════════════════════════════
    validation: {
        // Minimum DM untuk order?
        min_order_value: 100,
        
        // Maximum DM untuk order?
        max_order_value: 10000,
        
        // Order ID pattern (regex)
        order_id_pattern: /^OD\d{6,}$/,
        
        // Account nickname pattern
        account_nick_pattern: /^[a-zA-Z0-9]{3,20}$/,
        
        // Game ID / Target ID pattern
        target_id_pattern: /^\d{6,9}$/,
    },

    // ═══════════════════════════════════════════════════════════════
    // 🚨 ERROR MESSAGES
    // ═══════════════════════════════════════════════════════════════
    errors: {
        ACCOUNT_NOT_FOUND: {
            title: 'Akun Gudang Tidak Ditemukan',
            message: 'Akun gudang "{account}" tidak ada dalam sistem',
            suggestion: 'Periksa ejaan nama akun dan coba lagi'
        },
        INSUFFICIENT_STOCK: {
            title: 'Stok Tidak Cukup',
            message: 'Tidak ada akun dengan stok cukup untuk order ini',
            suggestion: 'Coba order dengan qty lebih kecil atau tunggu WDP reset'
        },
        ORDER_CREATION_FAILED: {
            title: 'Pembuatan Pesanan Gagal',
            message: 'Ada error saat membuat pesanan',
            suggestion: 'Hubungi admin jika terus terjadi'
        },
        REFUND_FAILED: {
            title: 'Pembatalan Pesanan - GAGAL REFUND',
            message: 'Pesanan dibatalkan tapi refund stok GAGAL',
            suggestion: 'Hubungi admin untuk refund manual'
        }
    },

    // ═══════════════════════════════════════════════════════════════
    // 📈 ANALYTICS & REPORTING
    // ═══════════════════════════════════════════════════════════════
    analytics: {
        // Track order metrics?
        enable_metrics: true,
        
        // Metrics untuk track
        tracked_metrics: [
            'total_orders',
            'total_revenue',
            'average_order_value',
            'stock_deducted_total',
            'refund_total'
        ]
    },

    // ═══════════════════════════════════════════════════════════════
    // 🔧 HELPER FUNCTIONS
    // ═══════════════════════════════════════════════════════════════
    helpers: {
        /**
         * Calculate total asset for account
         * @param {Object} account - Account object
         * @returns {number} Total asset (diamond + WDP potential)
         */
        calculateTotalAsset: function(account) {
            const dailyReward = this.wdp.daily_reward;
            const potentialWDP = Math.min(
                (account.wdp_days || 0) * dailyReward,
                this.wdp.max_potential_cap
            );
            return (account.diamond || 0) + potentialWDP;
        },

        /**
         * Get account classification (available / forecast / preorder)
         * @param {Object} account - Account object
         * @returns {string} Classification
         */
        classifyAccount: function(account) {
            const targetDm = this.account_classification.target_dm;
            const totalAsset = this.helpers.calculateTotalAsset(account);
            
            if (account.diamond >= targetDm) {
                return 'available';
            } else if (totalAsset >= targetDm) {
                return 'forecast';
            } else {
                return 'preorder';
            }
        },

        /**
         * Distribute deduction across accounts
         * @param {number} totalAmount - Total to deduce
         * @param {Array} accounts - List of accounts to deduce from
         * @returns {Object} breakdown - {accountNick: deductAmount, ...}
         */
        createDeductionBreakdown: function(totalAmount, accounts) {
            const breakdown = {};
            
            // ✓ SAFETY: Validate inputs
            if (!accounts || !Array.isArray(accounts) || accounts.length === 0) {
                throw new Error('createDeductionBreakdown: accounts array required and must not be empty');
            }
            
            if (typeof totalAmount !== 'number' || totalAmount < 0) {
                throw new Error('createDeductionBreakdown: totalAmount must be non-negative number');
            }
            
            // Get distribution method from combo config
            const method = module.exports.combo.distribution_method || 'equal';
            
            if (method === 'equal') {
                const perAccount = Math.floor(totalAmount / accounts.length);
                const remainder = totalAmount % accounts.length;
                
                accounts.forEach((acc, idx) => {
                    if (!acc || !acc.nick) {
                        throw new Error(`createDeductionBreakdown: Account at index ${idx} missing nick property`);
                    }
                    const amount = perAccount + (idx === accounts.length - 1 ? remainder : 0);
                    breakdown[acc.nick] = amount;
                });
            }
            
            return breakdown;
        },

        /**
         * Validate account nickname
         * @param {string} nick - Account nickname
         * @returns {boolean} Is valid
         */
        isValidNick: function(nick) {
            return this.validation.account_nick_pattern.test(nick);
        },

        /**
         * Validate order value
         * @param {number} value - Order value in DM
         * @returns {boolean} Is within valid range
         */
        isValidOrderValue: function(value) {
            return value >= this.validation.min_order_value && 
                   value <= this.validation.max_order_value;
        }
    },

    // ═══════════════════════════════════════════════════════════════
    // 📝 DOCUMENTATION
    // ═══════════════════════════════════════════════════════════════
    _docs: {
        description: `
            Central configuration module untuk sistem Cashier & Orders.
            
            Seperti "Module Script" di Roblox Studio - tempat mengontrol
            semua value penting tanpa harus edit kode di berbagai tempat.
            
            PENTING UNTUK DI-UBAH:
            - products[].price_dm: Harga produk
            - wdp.daily_reward: Berapa DM per hari WDP
            - wdp.max_potential_cap: Cap potensi WDP
            - account_classification.target_dm: Target minimum stok
            - combo.distribution_method: Cara pembagi deduction
            
            Contoh penggunaan:
            ────────────────────────────────────────
            const config = require('./config/constants');
            
            // Get starlight card price
            const price = config.products.STARLIGHT_CARD.price_dm;  // 300
            
            // Calculate account asset
            const totalAsset = config.helpers.calculateTotalAsset(account);
            
            // Classify account
            const category = config.helpers.classifyAccount(account);
            // Result: 'available', 'forecast', or 'preorder'
            
            // Create deduction breakdown for COMBO
            const breakdown = config.helpers.createDeductionBreakdown(600, [acc1, acc2]);
            // Result: {arda17: 300, arda41: 300}
            ────────────────────────────────────────
        `
    }
};
