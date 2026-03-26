const fs = require('fs');
const path = require('path');

/**
 * JSONDriver - Pengelola File Database (DENGAN ATOMIC WRITES)
 * ✅ MASALAH #3 FIX: Atomic writes + backup untuk crash protection
 * 
 * Sebelum:
 *   write() → fs.writeFileSync() langsung ke file
 *   Risk: Crash saat write → File corrupted/kosong
 * 
 * Sesudah:
 *   write() → Temp file → Backup original → Atomic rename
 *   Protection: File selalu valid, bisa recovery dari backup
 */
class JSONDriver {
    /**
     * @param {string} filePath - Lokasi file relatif dari root project
     * @param {any} defaultData - Data default jika file kosong
     */
    constructor(filePath, defaultData = []) {
        // Menggunakan process.cwd() agar path selalu benar saat dijalankan dari root
        this.filePath = path.resolve(process.cwd(), filePath);
        this.defaultData = defaultData;
        
        // ✅ MASALAH #3 FIX: Backup paths untuk crash recovery
        this.backupPath = this.filePath + '.backup';
        this.tempPath = this.filePath + '.tmp';
        
        this.ensureFileExists();
        this.recoverFromCrash();  // ✅ Check & recover dari incomplete writes
    }

    // Pastikan file dan foldernya ada, jika tidak, buat baru
    ensureFileExists() {
        if (!fs.existsSync(this.filePath)) {
            const dir = path.dirname(this.filePath);
            if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
            
            this.write(this.defaultData);
            console.log(`[DB] File baru dibuat: ${this.filePath}`);
        }
    }

    /**
     * ✅ MASALAH #3 FIX: Recovery dari incomplete writes
     * Jika temp file ada, berarti crash terjadi saat write
     * Cek backup dan gunakan untuk recovery
     */
    recoverFromCrash() {
        // Jika temp file ada, berarti crash saat write
        if (fs.existsSync(this.tempPath)) {
            console.log(`[DB RECOVERY] Menemukan incomplete write: ${this.tempPath}`);
            
            // Cek apakah backup ada (write berhasil di temp, crash saat rename)
            if (fs.existsSync(this.backupPath)) {
                console.log(`[DB RECOVERY] Menggunakan backup: ${this.backupPath}`);
                // Backup adalah versi last good, gunakan itu
                fs.copyFileSync(this.backupPath, this.filePath);
                console.log(`[DB RECOVERY] ✓ Restored dari backup`);
            }
            
            // Hapus temp file yang incomplete
            try {
                fs.unlinkSync(this.tempPath);
                console.log(`[DB RECOVERY] ✓ Cleaned up temp file`);
            } catch (e) {
                console.error(`[DB RECOVERY] Failed to clean temp file:`, e.message);
            }
        }
    }

    // Baca data (Aman dari error JSON malformed)
    read() {
        try {
            const data = fs.readFileSync(this.filePath, 'utf8');
            if (!data) return this.defaultData;
            return JSON.parse(data);
        } catch (err) {
            console.error(`[DB ERROR] Gagal membaca ${this.filePath}:`, err.message);
            
            // ✅ MASALAH #3 FIX: Fallback ke backup kalau main file corrupted
            if (fs.existsSync(this.backupPath)) {
                console.error(`[DB ERROR] Mencoba backup...`);
                try {
                    const backupData = fs.readFileSync(this.backupPath, 'utf8');
                    if (backupData) {
                        const parsed = JSON.parse(backupData);
                        console.error(`[DB ERROR] ✓ Recovered dari backup`);
                        return parsed;
                    }
                } catch (backupErr) {
                    console.error(`[DB ERROR] Backup juga corrupted:`, backupErr.message);
                }
            }
            
            return this.defaultData;
        }
    }

    /**
     * ✅ MASALAH #3 FIX: Atomic write dengan backup
     * 
     * Steps:
     * 1. Buat backup dari current file (last good version)
     * 2. Write ke temp file dulu
     * 3. Verify temp file valid JSON
     * 4. Atomic rename temp → main (atomic di Linux)
     * 
     * Jika crash terjadi:
     * - Sebelum step 2: Main file aman
     * - Saat step 2: Temp incomplete, bisa discard
     * - Sebelum step 4: Backup ada sebagai recovery point
     * - Saat step 4: Atomic, tidak akan separuh jalan
     */
    write(data) {
        try {
            // Step 1: Backup current file (jika ada data valid)
            if (fs.existsSync(this.filePath)) {
                try {
                    const currentData = fs.readFileSync(this.filePath, 'utf8');
                    // Verify current file is valid JSON
                    JSON.parse(currentData);
                    // Valid, backup it
                    fs.copyFileSync(this.filePath, this.backupPath);
                    console.log(`[DB ATOMIC] ✓ Backup dibuat: ${this.backupPath}`);
                } catch (e) {
                    console.warn(`[DB ATOMIC] Current file corrupted, skip backup`);
                }
            }

            // Step 2: Write ke temp file
            const jsonString = JSON.stringify(data, null, 2);
            fs.writeFileSync(this.tempPath, jsonString, 'utf8');
            console.log(`[DB ATOMIC] ✓ Temp file written: ${this.tempPath}`);

            // Step 3: Verify temp file is valid JSON
            const tempData = fs.readFileSync(this.tempPath, 'utf8');
            JSON.parse(tempData);  // Throws if invalid
            console.log(`[DB ATOMIC] ✓ Temp file verified`);

            // Step 4: Atomic rename (tidak bisa interrupted di Linux)
            fs.renameSync(this.tempPath, this.filePath);
            console.log(`[DB ATOMIC] ✓ Atomic rename completed: ${this.filePath}`);

            return true;
        } catch (err) {
            console.error(`[DB ERROR] Gagal menyimpan ke ${this.filePath}:`, err.message);
            
            // Cleanup temp file jika ada
            if (fs.existsSync(this.tempPath)) {
                try {
                    fs.unlinkSync(this.tempPath);
                } catch (e) {
                    // Ignore
                }
            }
            
            return false;
        }
    }
}

module.exports = JSONDriver;