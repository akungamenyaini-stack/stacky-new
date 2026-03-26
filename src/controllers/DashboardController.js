const Account = require('../models/Account');
const Order = require('../models/Order');
const Validators = require('../utils/validators');

class DashboardController {
    static index(req, res) {
        const accounts = Account.getAll();
        const activeOrders = Order.getActive();
        
        let totalAset = 0;
        accounts.forEach(acc => {
            const pot = Account.calculatePotential(acc);
            totalAset += pot.potential_capped;
        });

        res.render('home', { 
            totalAset, 
            activeCount: activeOrders.length 
        });
    }

    static settings(req, res) {
        const accounts = Account.getAll();
        const Setting = require('../models/Setting');
        const set = Setting.get();

        res.render('settings', { 
            accounts: accounts, 
            products: set.products || [], 
            receipt_template_a_id: set.receipt_template_a_id != null ? set.receipt_template_a_id : '',
            receipt_template_a_en: set.receipt_template_a_en != null ? set.receipt_template_a_en : '',
            receipt_template_b_id: set.receipt_template_b_id != null ? set.receipt_template_b_id : '',
            receipt_template_b_en: set.receipt_template_b_en != null ? set.receipt_template_b_en : ''
        });
    }

    static async saveReceiptTemplate(req, res) {
        const Setting = require('../models/Setting');
        try {
            // ✅ MASALAH #7 FIX: Validate setting values
            const updates = {
                'receipt_template_a_id': (req.body.receipt_template_a_id || '').trim(),
                'receipt_template_a_en': (req.body.receipt_template_a_en || '').trim(),
                'receipt_template_b_id': (req.body.receipt_template_b_id || '').trim(),
                'receipt_template_b_en': (req.body.receipt_template_b_en || '').trim()
            };

            // Validate each value
            for (const [key, value] of Object.entries(updates)) {
                try {
                    Validators.validateSettingValue(key, value);
                } catch (validationErr) {
                    return res.status(400).render('error', {
                        title: 'Setting Tidak Valid',
                        message: validationErr.message,
                        backUrl: '/settings'
                    });
                }
            }

            // ✅ Atomic update using batch method
            await Setting.updateBatch(updates);
            res.redirect('/settings');
        } catch (err) {
            console.error('[DASHBOARD] Error saving receipt template:', err.message);
            res.status(500).render('error', { message: 'Failed to save receipt template' });
        }
    }

    static async saveProduct(req, res) {
        const Setting = require('../models/Setting');
        try {
            const set = Setting.get();
            const products = Array.isArray(set.products) ? set.products : [];
            const action = (req.body.action || '').toLowerCase();
            const id = (req.body.id || '').toString();
            const name = (req.body.name || '').toString().trim();
            const price = parseInt(req.body.price, 10) || 0;

            // ✅ MASALAH #7 FIX: Validate product name and price
            if (!name) {
                return res.status(400).render('error', {
                    title: 'Product Tidak Valid',
                    message: 'Nama produk tidak boleh kosong',
                    backUrl: '/settings'
                });
            }

            if (name.length > 200) {
                return res.status(400).render('error', {
                    title: 'Product Tidak Valid',
                    message: 'Nama produk terlalu panjang (max 200 karakter)',
                    backUrl: '/settings'
                });
            }

            if (price < 0) {
                return res.status(400).render('error', {
                    title: 'Product Tidak Valid',
                    message: 'Harga produk tidak boleh negatif',
                    backUrl: '/settings'
                });
            }

            if (action === 'delete' && id) {
                const next = products.filter(p => String(p.id) !== id);
                await Setting.update('products', next);
                return res.redirect('/settings');
            }

            if (action === 'edit' && id) {
                const idx = products.findIndex(p => String(p.id) === id);
                if (idx !== -1) {
                    products[idx].name = name;
                    products[idx].price = price;
                }
                await Setting.update('products', products);
                return res.redirect('/settings');
            }

            if (action === 'add') {
                const newItem = { id: `P${Date.now()}`, name, price };
                products.push(newItem);
                await Setting.update('products', products);
                return res.redirect('/settings');
            }

            return res.redirect('/settings');
        } catch (err) {
            console.error('[DASHBOARD] Error saving product:', err.message);
            res.status(500).render('error', { message: 'Failed to save product' });
        }
    }

    /** Tambah / Edit / Hapus akun (Pengaturan & Inventory) */
    static async saveAccount(req, res) {
        try {
            const action = (req.body.action || '').toLowerCase();
            const nick = (req.body.nick || '').trim();
            const id = (req.body.id || '').trim();
            const oldNick = (req.body.oldNick || '').trim();

            const accounts = Account.getAll();

            // ✓ QW-2 OPTIMIZATION: Use deleteByNick() instead of filter() - O(1) instead of O(n)
            if (action === 'delete' && oldNick) {
                Account.deleteByNick(oldNick);
                return res.redirect(req.body.redirect || '/settings');
            }

            if (!nick) return res.redirect(req.body.redirect || '/settings');

            // ✓ QW-2 OPTIMIZATION: Use findIndexByNick() instead of findIndex() - O(1) instead of O(n)
            if (action === 'edit' && oldNick) {
                const idx = Account.findIndexByNick(oldNick);
                if (idx !== -1) {
                    accounts[idx].nick = nick;
                    accounts[idx].id = id || accounts[idx].id;
                    await Account.saveAll(accounts);
                }
                return res.redirect(req.body.redirect || '/settings');
            }

            // ✓ QW-2 OPTIMIZATION: Use findIndexByNick() instead of some() - O(1) instead of O(n)
            if (action === 'add') {
                const exists = Account.findIndexByNick(nick) !== -1;
                if (exists) {
                    if (req.xhr || req.headers.accept?.includes('application/json')) {
                        return res.status(400).json({ ok: false, message: 'Nick sudah ada.' });
                    }
                    return res.redirect((req.body.redirect || '/inventory') + '?err=duplicate');
                }
                const todayStr = new Date().toISOString().split('T')[0];
                accounts.push({
                    id: id || `${Date.now()}(0)`,
                    nick,
                    diamond: 0,
                    wdp_days: 0,
                    last_wdp_date: todayStr
                });
                await Account.saveAll(accounts);
                if (req.xhr || req.headers.accept?.includes('application/json')) {
                    return res.json({ ok: true, message: 'Akun ditambah.' });
                }
                return res.redirect(req.body.redirect || '/inventory');
            }

            return res.redirect(req.body.redirect || '/settings');
        } catch (error) {
            console.error('[SAVEACCOUNT ERROR]', error.message);
            return res.status(500).render('error', {
                title: 'Gagal Menyimpan Akun',
                message: error.message,
                backUrl: '/inventory'
            });
        }
    }
}

module.exports = DashboardController;