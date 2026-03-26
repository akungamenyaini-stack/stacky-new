const Account = require('../models/Account');
const Setting = require('../models/Setting');
const Notifier = require('../services/Notifier');
const TopupHistory = require('../models/TopupHistory');
const DigiflazzController = require('./DigiflazzController');

const CACHE_TTL_MS = 10 * 60 * 1000; // 10 menit

/** 
 * ProductController - Non-Digiflazz Product Views
 * 
 * Semua logic Digiflazz (balance checking, cache management, view rendering)
 * sudah dipindahkan ke DigiflazzController untuk separation of concerns yang lebih clean.
 * 
 * ProductController hanya handle product views yang bukan Digiflazz.
 */

class ProductController {
    // Placeholder untuk future non-Digiflazz product views
}

// Refresh otomatis tiap 10 menit agar data Digiflazz selalu updated
setInterval(() => {
    DigiflazzController.refreshCache().catch(() => {});
}, CACHE_TTL_MS);
setTimeout(() => DigiflazzController.refreshCache().catch(() => {}), 8000);

module.exports = ProductController;