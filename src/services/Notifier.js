const { exec } = require('child_process');

class Notifier {
    /**
     * Kirim notifikasi sistem
     * @param {string} title - Judul Notifikasi
     * @param {string} message - Isi Pesan
     * @param {string} id - ID unik untuk notifikasi (opsional)
     */
    static send(title, message, id = 'stacky_alert') {
        // Escape tanda petik agar command tidak error
        const safeTitle = title.replace(/"/g, '\\"');
        const safeMsg = message.replace(/"/g, '\\"');

        // Detect execution environment
        const isTermux = process.env.PREFIX && process.env.PREFIX.includes('com.termux');
        const isLinuxDesktop = process.platform === 'linux' && process.env.DISPLAY;
        const isLinux = process.platform === 'linux';

        // On Termux (Android terminal emulator)
        if (isTermux) {
            const cmd = `termux-notification --title "${safeTitle}" --content "${safeMsg}" --priority high --id "${id}"`;
            exec(cmd, (error) => {
                if (error) {
                    console.error(`[NOTIF FAIL] Gagal kirim ke Termux API: ${error.message}`);
                }
            });
        }
        // On Linux Desktop (Ubuntu, Debian, etc. dengan GUI)
        else if (isLinuxDesktop) {
            const cmd = `notify-send "${safeTitle}" "${safeMsg}" -u normal`;
            exec(cmd, (error) => {
                if (error) {
                    console.error(`[NOTIF WARN] notify-send tidak tersedia: ${error.message}`);
                    console.log(`📢 [NOTIFICATION] ${title}: ${message}`);
                }
            });
        }
        // On Linux Server (headless)
        else if (isLinux) {
            console.log(`📢 [NOTIFICATION - Linux Server] ${title}: ${message}`);
        }
        // Fallback untuk OS lain
        else {
            console.log(`📢 [NOTIFICATION] ${title}: ${message}`);
        }
    }
}

module.exports = Notifier;