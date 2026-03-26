const express = require('express');
const router = express.Router();

const InventoryController = require('../controllers/InventoryController');
const ApiController = require('../controllers/ApiController');
const PriceWatcherController = require('../controllers/PriceWatcherController');
const DashboardController = require('../controllers/DashboardController');
const DigiflazzController = require('../controllers/DigiflazzController');

// ========== INVENTORY & DASHBOARD ==========
router.post('/update-stok', InventoryController.updateStock);
router.post('/scan-price', PriceWatcherController.scan);
router.get('/analysis-dates', PriceWatcherController.apiScanDates);
router.get('/analysis-by-date', PriceWatcherController.apiAnalysisByDate);
router.get('/analysis-by-week', PriceWatcherController.apiAnalysisByWeek);
router.get('/analysis-by-month', PriceWatcherController.apiAnalysisByMonth);
router.post('/update-order-status', ApiController.updateOrderStatus);
router.post('/save-receipt-template', DashboardController.saveReceiptTemplate);
router.post('/save-product', DashboardController.saveProduct);
router.post('/save-account', DashboardController.saveAccount);
router.post('/save-wdp-targets', ApiController.saveWdpTargets);
router.post('/test-topup-history', ApiController.testTopupHistory);

// ========== DIGIFLAZZ API (Separated) ==========
router.get('/digiflazz/balance', (req, res) => DigiflazzController.checkBalance(req, res));
router.post('/digiflazz/process-batch', (req, res) => DigiflazzController.processBatch(req, res));
router.post('/digiflazz/callback', (req, res) => DigiflazzController.callbackTopupSuccess(req, res));
router.post('/digiflazz/clear-pending', (req, res) => DigiflazzController.clearPending(req, res));
router.get('/digiflazz/history', (req, res) => DigiflazzController.getHistory(req, res));
router.post('/digiflazz/poll-pending', (req, res) => DigiflazzController.pollPendingStatus(req, res));
router.get('/digiflazz/cache-info', (req, res) => DigiflazzController.getCacheInfo(req, res));
router.post('/digiflazz/cache-reset', (req, res) => DigiflazzController.resetCache(req, res));

// ========== BACKWARD COMPATIBILITY ==========
// Alias lama ke controller baru (untuk jangan break existing code)
router.post('/clear-pending', (req, res) => DigiflazzController.clearPending(req, res));
router.post('/callback-topup', (req, res) => DigiflazzController.callbackTopupSuccess(req, res));

module.exports = router;
