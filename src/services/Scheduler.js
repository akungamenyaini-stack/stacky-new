const Account = require('../models/Account');
const Order = require('../models/Order');
const Analysis = require('../models/Analysis');
const Notifier = require('./Notifier');
const ScraperService = require('./ScraperService');
const gameConfig = require('../../config/game');

class Scheduler {
    constructor() {
        this.interval = null;
    }

    start() {
        console.log('⏳ SCHEDULER: Service dimulai...');
        
        // Cek saat boot
        this.runDailyTasks();
        this.checkDueOrders();

        // Loop setiap menit (sesuai config)
        this.interval = setInterval(() => {
            this.runDailyTasks();
            this.checkDueOrders();
        }, gameConfig.scheduler.notification_check_interval);
    }

    // TUGAS 1: Auto WDP (Panen Harian)
    runDailyTasks() {
        const now = new Date();
        // Trik konversi ke WIB tanpa library moment.js
        const utc = now.getTime() + (now.getTimezoneOffset() * 60000);
        const wibTime = new Date(utc + (3600000 * 7));

        const hour = wibTime.getHours();
        const todayStr = wibTime.toISOString().split('T')[0];

        // Hanya jalan jika jam >= jam reset (15:00 WIB)
        if (hour >= gameConfig.scheduler.wdp_reset_hour) {
            // ✓ QW-3 OPTIMIZATION: Get only accounts needing update
            // Instead of scanning all 200, get only 2-5 that need WDP
            const needsUpdate = Account.getAccountsNeedingWdpUpdate(todayStr);
            
            if (needsUpdate.length === 0) {
                return;  // No accounts need update today
            }

            let totalIncome = 0;
            const updates = {};

            needsUpdate.forEach(acc => {
                // Hari WDP hutang (last_req.days) dibeku
                const debtDays = (acc.last_req && typeof acc.last_req === 'object') ? (acc.last_req.days || 0) : 0;
                const realWdpDays = Math.max(0, (acc.wdp_days || 0) - debtDays);

                if (realWdpDays > 0 && acc.last_wdp_date !== todayStr) {
                    totalIncome += gameConfig.limits.wdp_daily_reward;
                    
                    // Store update for this account
                    updates[acc.nick] = {
                        diamond: acc.diamond + gameConfig.limits.wdp_daily_reward,
                        wdp_days: acc.wdp_days - 1,
                        last_wdp_date: todayStr
                    };
                    
                    console.log(`[AUTO-WDP] ✅ Panen ${acc.nick} (+${gameConfig.limits.wdp_daily_reward} DM)`);
                }
            });

            // ✓ QW-3 OPTIMIZATION: Update only accounts that changed
            // Instead of writing all 200 accounts, write only 2-5
            if (Object.keys(updates).length > 0) {
                const changed = Account.updateAccountsSelective(updates);
                if (changed && totalIncome > 0) {
                    Notifier.send('💰 PANEN WDP SELESAI', `Total Income hari ini: +${totalIncome} DM`);
                }
            }
        }
        
        // Scan pasar Itemku sekali per hari pukul 00:00 WIB — simpan ke analysis.json (1 tahun)
        if (hour === 0) {
            const lastScan = Analysis.getLastDailyScanDate();
            if (lastScan !== todayStr) {
                const url = ScraperService.getDefaultSearchUrl();
                ScraperService.scanStarlight(url).then((result) => {
                    if (result.success && result.data) {
                        Analysis.addDailyScan(result.data);
                        Analysis.setLastDailyScanDate(todayStr);
                        console.log('[PRICE-WATCHER] Scan harian 00:00 WIB selesai (analysis.json).');
                    }
                }).catch((err) => {
                    console.error('[PRICE-WATCHER] Scan harian gagal:', err.message);
                });
            }
        }
    }

    // TUGAS 2: Cek Order Jatuh Tempo (Pengganti Monitor WebHandler)
    async checkDueOrders() {
        const orders = Order.getActive();
        const now = Date.now();
        let changed = false;

        // ✅ MASALAH #5 FIX: Use for...of for proper async/await
        for (const order of orders) {
            // Jika status PENDING, Waktu Habis, dan Belum Dinotifikasi
            if (order.status === 'PENDING' && now >= order.due_date && !order.notified) {
                
                Notifier.send(
                    '📦 ORDER SIAP KIRIM!', 
                    `${order.item_name} (${order.buyer_name}) sudah jatuh tempo!`, 
                    `order_${order.id}`
                );

                // Tandai sudah notif di database agar tidak spam
                try {
                    await Order.markAsNotified(order.id);
                } catch (err) {
                    console.error('[SCHEDULER] Error marking order as notified:', err.message);
                }
            }
        }
    }
}

module.exports = new Scheduler(); // Export instance langsung biar tinggal pakai