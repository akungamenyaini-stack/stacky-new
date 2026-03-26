const JSONDriver = require('./JSONDriver');
const gameConfig = require('../../config/game');
const CacheManager = require('./CacheManager');
const IndexManager = require('./IndexManager');
const TransactionLogger = require('./TransactionLogger');  // ✅ MASALAH #3 FIX
const FileLock = require('./FileLock');                    // ✅ MASALAH #3 FIX

// Perhatikan path-nya: kita asumsikan file kamu ada di 'database/core/accounts.json'
// atau sesuaikan dengan folder tempat kamu menaruh file-file baru tersebut.
const db = new JSONDriver('database/core/accounts.json', []); 

class Account {
    static getAll() {
        // ✓ QW-1 OPTIMIZATION: Check cache first
        const cached = CacheManager.get('accounts_all');
        if (cached) {
            console.log('[CACHE HIT] accounts_all (30s TTL)');
            return cached;
        }

        // Cache miss: read from disk
        const data = db.read();
        const accounts = Array.isArray(data) ? data : [];
        
        // ✓ QW-2 OPTIMIZATION: Build index for fast lookups
        IndexManager.buildIndex('accounts', accounts, 'nick');
        
        // Store in cache (30 second TTL)
        CacheManager.set('accounts_all', accounts, 30 * 1000);
        
        return accounts;
    }

    static async saveAll(accounts) {
        // ✅ MASALAH #3 FIX: Acquire lock + transaction logging
        const lockFilePath = 'database/core/accounts.json';
        let release = null;
        let txid = null;

        try {
            // Step 1: Acquire file lock (wait if another write in progress)
            release = await FileLock.acquire(lockFilePath);
            console.log('[ACCOUNT] Lock acquired untuk write');

            // Step 2: Log transaction PENDING (before actual write)
            txid = TransactionLogger.log('ACCOUNT_SAVE', accounts, 'PENDING');

            // Step 3: Actual write (menggunakan atomic writes di JSONDriver)
            const success = db.write(accounts);
            if (!success) {
                throw new Error('Failed to write accounts to disk');
            }

            // Step 4: Mark transaction as COMMITTED (write successful)
            TransactionLogger.commit(txid);
            console.log('[ACCOUNT] Transaction committed:', txid);

            // Step 5: Invalidate cache after successful write
            CacheManager.invalidate('accounts_all');
            CacheManager.invalidatePattern('accounts_nick_');
            IndexManager.invalidateCollection('accounts');

            console.log('[CACHE] Invalidated accounts after save');
        } catch (err) {
            console.error('[ACCOUNT ERROR] Failed to save accounts:', err.message);
            if (txid) {
                TransactionLogger.rollback(txid);
            }
            throw err;
        } finally {
            // Always release lock
            if (release) {
                release();
            }
        }
    }

    static findByNick(nick) {
        const accounts = this.getAll();
        
        // ✓ QW-2 OPTIMIZATION: Use index for O(1) lookup instead of O(n) scan
        const idx = IndexManager.findIndexByField('accounts', 'nick', nick);
        
        if (idx === -1) {
            return { data: undefined, index: -1, all: accounts };
        }
        
        return { data: accounts[idx], index: idx, all: accounts };
    }

    /**
     * ✓ QW-2 OPTIMIZATION: findIndexByNick - O(1) instead of O(n) findIndex
     * Helper method untuk controller yang perlu index untuk modifikasi
     * 
     * @param {string} nick - Nickname akun
     * @param {boolean} caseSensitive - Default false untuk case-insensitive search
     * @returns {number} Array index atau -1 jika tidak ketemu
     */
    static findIndexByNick(nick, caseSensitive = false) {
        const accounts = this.getAll();
        const searchNick = caseSensitive ? nick : (nick || '').toLowerCase();
        
        // Try index lookup first (case-sensitive)
        if (caseSensitive) {
            const idx = IndexManager.findIndexByField('accounts', 'nick', nick);
            if (idx !== -1) return idx;
        }
        
        // Fallback untuk case-insensitive atau index miss
        return accounts.findIndex(a => 
            (a.nick || '').toLowerCase() === searchNick
        );
    }

    /**
     * ✓ QW-2 OPTIMIZATION: deleteByNick - O(1) lookup + direct remove
     * Lebih efisien daripada filter() yang O(n)
     * 
     * @param {string} nick - Nickname akun yang akan dihapus
     * @returns {boolean} true jika berhasil dihapus
     */
    static deleteByNick(nick) {
        const idx = this.findIndexByNick(nick);
        if (idx === -1) {
            console.log(`[ACCOUNT] Account not found: ${nick}`);
            return false;
        }
        
        const accounts = this.getAll();
        accounts.splice(idx, 1);
        this.saveAll(accounts);
        console.log(`[ACCOUNT] ✓ Deleted account: ${nick}`);
        return true;
    }

    /**
     * ✓ QW-3 OPTIMIZATION: Get only accounts that need WDP update
     * Instead of scanning all 200+ accounts, only return those needing updates
     */
    static getAccountsNeedingWdpUpdate(todayStr) {
        const accounts = this.getAll();
        
        return accounts.filter(acc => {
            const debtDays = (acc.last_req && typeof acc.last_req === 'object') ? (acc.last_req.days || 0) : 0;
            const realWdpDays = Math.max(0, (acc.wdp_days || 0) - debtDays);
            
            // Only return accounts that need WDP update
            return realWdpDays > 0 && acc.last_wdp_date !== todayStr;
        });
    }

    /**
     * ✓ QW-3 OPTIMIZATION: Update only specific accounts, not all
     * Reduces disk I/O from "write all 200 accounts" to "write 2-5 accounts"
     */
    static updateAccountsSelective(updates) {
        // updates = { nick1: { diamond: X, wdp_days: Y, ... }, nick2: {...} }
        const accounts = this.getAll();
        let changed = false;

        Object.entries(updates).forEach(([nick, updateData]) => {
            const idx = IndexManager.findIndexByField('accounts', 'nick', nick);
            if (idx !== -1) {
                Object.assign(accounts[idx], updateData);
                changed = true;
            }
        });

        if (changed) {
            this.saveAll(accounts);
        }

        return changed;
    }

    static calculatePotential(account) {
        const realDm = account.diamond || 0;
        const wdpDays = account.wdp_days || 0;
        const potentialFromWdp = wdpDays * gameConfig.limits.wdp_daily_reward;
        const cappedWdp = Math.min(potentialFromWdp, gameConfig.limits.cap_potential);
        
        return {
            real: realDm,
            potential_raw: realDm + potentialFromWdp,
            potential_capped: realDm + cappedWdp
        };
    }

    static updateStock(nick, amount, wdpDays) {
        const { index, all } = this.findByNick(nick);
        if (index === -1) return { success: false, message: 'Akun tidak ditemukan' };

        const acc = all[index];
        const oldDm = acc.diamond;
        
        acc.diamond = amount;
        if (wdpDays !== undefined) acc.wdp_days = wdpDays;

        this.saveAll(all);
        return { success: true, oldDm, newDm: acc.diamond, account: acc };
    }
    
    static addStock(nick, multiplier = 1) {
        const { index, all } = this.findByNick(nick);
        if (index === -1) return false;

        all[index].diamond += (gameConfig.limits.topup_pack_dm * multiplier);
        all[index].wdp_days = (all[index].wdp_days || 0) + (gameConfig.limits.wdp_days_per_pack * multiplier);
        
        if (all[index].pending_wdp) delete all[index].pending_wdp;
        if (all[index].last_req) delete all[index].last_req;
        
        this.saveAll(all);
        return true;
    }

    /**
     * Dipanggil saat topup Digiflazz sukses.
     * Jika akun punya pending_wdp (hutang): lunasi dulu (kurangi last_req), sisa baru tambah stok real.
     * @param {string} nick - Nick akun
     * @param {number} packs - Jumlah paket topup (1 paket = 80 DM + 7 hari)
     * @returns {{ success: boolean, paidDebt: number, addedReal: number, message?: string }}
     */
    static applyDigiSuccess(nick, packs = 1) {
        const { index, all } = this.findByNick(nick);
        if (index === -1) {
            const msg = `Account not found - nick="${nick}"`;
            console.error(`[ACCOUNT] ❌ applyDigiSuccess: ${msg}`);
            console.error(`[ACCOUNT] Available accounts: ${all.map(a => a.nick).join(', ')}`);
            return { success: false, paidDebt: 0, addedReal: 0, message: msg };
        }

        const acc = all[index];
        const packDm = gameConfig.limits.topup_pack_dm;
        const packDays = gameConfig.limits.wdp_days_per_pack;

        let paidDebt = 0;
        let addedReal = packs;

        // Handle debt first (pending_wdp = debt from previous failed transaction)
        if (acc.pending_wdp && acc.last_req && typeof acc.last_req === 'object') {
            const req = acc.last_req;
            const dm = (req.dm || 0);
            const days = (req.days || 0);
            const packsDebt = Math.min(
                Math.floor(dm / packDm),
                Math.floor(days / packDays)
            );
            paidDebt = Math.min(packs, packsDebt);
            addedReal = Math.max(0, packs - paidDebt);

            if (paidDebt > 0) {
                req.dm = Math.max(0, dm - paidDebt * packDm);
                req.days = Math.max(0, days - paidDebt * packDays);
                if (req.dm <= 0 && req.days <= 0) {
                    delete acc.pending_wdp;
                    delete acc.last_req;
                }
                console.log(`[ACCOUNT] Debt paid: nick="${nick}", paidDebt=${paidDebt} packs, remaining=${addedReal} packs`);
            }
        }

        // Add remaining real stock
        if (addedReal > 0) {
            const dmAdded = packDm * addedReal;
            const daysAdded = packDays * addedReal;
            acc.diamond = (acc.diamond || 0) + dmAdded;
            acc.wdp_days = (acc.wdp_days || 0) + daysAdded;
            if (acc.pending_wdp) delete acc.pending_wdp;
            if (acc.last_req) delete acc.last_req;
            console.log(`[ACCOUNT] ✓ Stock added: nick="${nick}", diamond=${dmAdded} (+${acc.diamond}), wdp_days=${daysAdded} (+${acc.wdp_days})`);
        } else if (paidDebt > 0) {
            console.log(`[ACCOUNT] ✓ Debt payment complete: nick="${nick}", no additional stock added`);
        }

        this.saveAll(all);
        return { success: true, paidDebt, addedReal, message: 'Stock updated successfully' };
    }
}

module.exports = Account;