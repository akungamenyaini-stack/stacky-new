const Account = require('../models/Account');
const Order = require('../models/Order');
const Setting = require('../models/Setting');
const TopupHistory = require('../models/TopupHistory');

class ApiController {
    /**
     * UPDATE ORDER STATUS
     * Digunakan untuk update status order dari web
     */
    static updateOrderStatus(req, res) {
        const { orderId, status, note, sn } = req.body;
        
        const activeOrders = Order.getActive()
        
        console.log(`[API] Order ${orderId} updated to ${status}. Note: ${note}`);
        res.json({ status: 'ok' });
    }

    /** Simpan target harga WDP BR & TR untuk notifikasi (Termux) */
    static saveWdpTargets(req, res) {
        const WDP_BR = String(req.body.WDP_BR || '0').trim();
        const WDP_TR = String(req.body.WDP_TR || '0').trim();
        const targets = Setting.get('price_targets') || { WDP_BR: '0', WDP_TR: '0' };
        targets.WDP_BR = WDP_BR || '0';
        targets.WDP_TR = WDP_TR || '0';
        Setting.update('price_targets', targets);
        console.log('[API] WDP targets saved:', targets);
        res.redirect('/real-stock');
    }

    /** Test: tambah satu entri simulasi ke riwayat topup (tanpa saldo/API) untuk verifikasi penyimpanan. */
    static testTopupHistory(req, res) {
        const refId = 'TEST_' + Date.now();
        TopupHistory.add({
            ref_id: refId,
            order_id: refId,
            sku: 'SIMULASI',
            target_data: '0 (0) Test',
            buyer_name: 'Simulasi',
            amount: 0,
            status: 'failed',
            note: 'Simulasi test (tanpa saldo/API)'
        });
        console.log('[API] Test topup history entry added:', refId);
        res.json({ success: true, message: 'Entri simulasi ditambah. Cek tabel Riwayat Topup.' });
    }
}

module.exports = ApiController;