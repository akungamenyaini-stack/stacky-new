const express = require('express');
const bodyParser = require('body-parser');
const path = require('path');
const http = require('http');

// Polyfill: Add File to global scope for undici/axios compatibility
if (typeof global.File === 'undefined') {
  const { Blob } = require('buffer');
  global.File = class File extends Blob {
    constructor(bits, filename, options = {}) {
      super(bits, options);
      this.name = filename;
      this.lastModified = options.lastModified || Date.now();
    }
  };
}

// Load Config & Services
const appConfig = require('./config/app');
const Scheduler = require('./src/services/Scheduler');
const PendingTransactionChecker = require('./src/services/PendingTransactionChecker');
const OrderStatusTracker = require('./src/models/OrderStatusTracker');
const TopupHistory = require('./src/models/TopupHistory');

// Load Routes
const webRoutes = require('./src/routes/web');
const apiRoutes = require('./src/routes/api');

const app = express();
const server = http.createServer(app);

// --- 1. MIDDLEWARE ---
app.use(bodyParser.json());
app.use(bodyParser.urlencoded({ extended: true }));
// Folder Public untuk CSS/JS/Gambar
app.use(express.static(path.join(__dirname, 'public')));

// --- 2. VIEW ENGINE ---
app.set('view engine', 'ejs');
app.set('views', path.join(__dirname, 'views'));

// --- 3. ROUTING --- (API dulu agar /api/* tidak tertangkap 404 oleh web)
app.use('/api', apiRoutes);   // Semua API (save-product, save-receipt-template, dll)
app.use('/', webRoutes);      // Semua halaman HTML

// --- 4. START SERVICES ---
// Initialize OrderStatusTracker from existing TopupHistory
// This ensures on restart we don't re-process transactions
const allTopupEntries = TopupHistory.getAll() || [];
OrderStatusTracker.initializeFromHistory(allTopupEntries);

// Menjalankan scheduler di background (Auto-WDP & Notif)
Scheduler.start(); 

// Menjalankan pending transaction checker (Cek status Digiflazz real-time)
PendingTransactionChecker.start(); 

// --- 5. START SERVER ---
const PORT = appConfig.server.port || 3000;
server.listen(PORT, () => {
    console.clear(); 
    console.log("========================================");
    console.log(`   🚀 STACKY SYSTEM (REFACTORED)       `);
    console.log("========================================");
    console.log(`✅ Server Run  : http://localhost:${PORT}`);
    console.log(`📂 Database    : Multi-JSON Files`);
    console.log(`⏳ Services    : Scheduler & Auto-Notif ON`);
    console.log("========================================");
});