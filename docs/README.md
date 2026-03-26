# 🚀 Stacky System (Refactored)

Sistem manajemen stok dan otomatisasi pesanan berbasis Node.js dengan arsitektur MVC (Model-View-Controller). Didesain untuk dijalankan di lingkungan Termux (Android) dengan fitur notifikasi native.

## 🌟 Fitur Utama
* **MVC Architecture**: Kode rapi, modular, dan mudah dikembangkan.
* **Smart Scheduler**: Otomatisasi klaim WDP harian & pengecekan order jatuh tempo.
* **Termux Notification**: Integrasi notifikasi langsung ke Status Bar Android.
* **JSON Database Driver**: Penyimpanan data ringan tanpa database SQL yang berat.
* **Price Watcher**: (Coming Soon) Monitoring harga pasar otomatis.

## 📂 Struktur Folder
* `src/models`: Logika manipulasi data (JSON).
* `src/controllers`: Logika bisnis dan penghubung tampilan.
* `src/services`: Service latar belakang (Scheduler, Notifier).
* `config`: Pengaturan sistem dan game.

## 📦 Cara Install (Termux)

1.  Clone repository ini atau copy ke `$HOME`.
2.  Install dependencies:
    ```bash
    npm install
    ```
3.  Jalankan aplikasi:
    ```bash
    node app.js
    ```

## ⚠️ Catatan
Folder `database/` tidak disertakan dalam repository ini demi keamanan data. Sistem akan membuat file database kosong secara otomatis saat pertama kali dijalankan.

## 📚 Dokumentasi Sistem

Dokumentasi lengkap tersedia di folder `docs/`:

### 🔧 [FIXES/](FIXES/) - Bug Fixes & Problem Resolution
Dokumentasi untuk semua masalah yang telah diperbaiki:
- [ISSUE_2_COMBO_DISTRIBUTION.md](FIXES/ISSUE_2_COMBO_DISTRIBUTION.md) - Fix: Diamond distribution di COMBO orders
- [RECEIPT_PLACEHOLDER_FIX.md](FIXES/RECEIPT_PLACEHOLDER_FIX.md) - Fix: Receipt template placeholder replacement (12 placeholder)
- [DEDUCTION_BREAKDOWN_FIX.md](FIXES/DEDUCTION_BREAKDOWN_FIX.md) - Fix: Error handling di deduction breakdown
- [ISSUE_3_ERROR_HANDLING.md](FIXES/ISSUE_3_ERROR_HANDLING.md) - Fix: Account validation
- [ISSUE_5_WDP_CONFIG.md](FIXES/ISSUE_5_WDP_CONFIG.md) - Fix: WDP configuration
- [GAMECONFIG_REFERROR.md](FIXES/GAMECONFIG_REFERROR.md) - Fix: gameConfig ReferenceError di frontend
- 📑 **[Lihat Semua Fixes](FIXES/INDEX.md)**

### ✨ [FEATURES/](FEATURES/) - Fitur & Enhancement
Dokumentasi untuk fitur-fitur baru yang ditambahkan:
- [COMBO_ORDER_SYSTEM.md](FEATURES/COMBO_ORDER_SYSTEM.md) - Sistem order COMBO (multiple accounts) dengan equal distribution
- [RECEIPT_TEMPLATE_SYSTEM.md](FEATURES/RECEIPT_TEMPLATE_SYSTEM.md) - Template struk yang customizable dengan 12 placeholder
- [DEDUCTION_BREAKDOWN_SYSTEM.md](FEATURES/DEDUCTION_BREAKDOWN_SYSTEM.md) - Tracking deduction per account
- 📑 **[Lihat Semua Features](FEATURES/INDEX.md)**

### 🏗️ [ARCHITECTURE/](ARCHITECTURE/) - Dokumentasi Teknis
Dokumentasi arsitektur dan flow sistem:
- [RECEIPT_FLOW.md](ARCHITECTURE/RECEIPT_FLOW.md) - Complete flow receipt generation & display
- [ORDER_PROCESSING_FLOW.md](ARCHITECTURE/ORDER_PROCESSING_FLOW.md) - Flow pemrosesan order dari create hingga finish
- [COMBO_ORDER_ALGORITHM.md](ARCHITECTURE/COMBO_ORDER_ALGORITHM.md) - Algoritma COMBO order matching & distribution

### 📖 [GUIDES/](GUIDES/) - Panduan Penggunaan
Panduan praktis untuk developer, tester, dan user:
- [RECEIPT_TEMPLATE_GUIDE.md](GUIDES/RECEIPT_TEMPLATE_GUIDE.md) - Cara customize receipt template dengan contoh
- [HOW_TO_ADD_FEATURES.md](GUIDES/HOW_TO_ADD_FEATURES.md) - Panduan menambah fitur baru
- [TESTING_GUIDE.md](GUIDES/TESTING_GUIDE.md) - Panduan testing untuk features & fixes

---

## 📊 Documentation Statistics

- **Total Fixes Documented:** 6
- **Total Features Documented:** 3+
- **Architecture Documents:** 3+
- **User Guides:** 3+
- **Total Pages:** 15+

## 🎯 Quick Start by Role

### 👨‍💻 For Developers
1. Start with [ARCHITECTURE/RECEIPT_FLOW.md](ARCHITECTURE/RECEIPT_FLOW.md) untuk understanding
2. Check [FIXES/](FIXES/INDEX.md) untuk reference implementations
3. Review [FEATURES/](FEATURES/INDEX.md) untuk existing features
4. Follow [GUIDES/HOW_TO_ADD_FEATURES.md](GUIDES/HOW_TO_ADD_FEATURES.md) untuk contribute

### 🧪 For QA/Testers
1. Read [GUIDES/TESTING_GUIDE.md](GUIDES/TESTING_GUIDE.md)
2. Check test cases di setiap [FIXES/](FIXES/)
3. Review [FEATURES/](FEATURES/) untuk feature test scenarios

### 👨‍💼 For Project Managers
1. Check [FIXES/INDEX.md](FIXES/INDEX.md) untuk status fixes
2. Check [FEATURES/INDEX.md](FEATURES/INDEX.md) untuk features done
3. Check [📊 Metrics](#documentation-statistics) untuk progress

---
*Developed by Imam - Informatics Student*
