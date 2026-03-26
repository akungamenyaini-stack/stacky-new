import sys
import time
import os
from pathlib import Path

# Add python directory to path so imports work when run from root
# This ensures "python python/main.py" from root works correctly
_SCRIPT_DIR = Path(__file__).resolve().parent
sys.path.insert(0, str(_SCRIPT_DIR))

from core.logger import log
from core.api_client import ApiClient
from modules.topup_listener import TopupListener


def main():
    log.info("==========================================")
    log.info("   🚀 STACKY PYTHON EXECUTOR (PRO)       ")
    log.info("==========================================")

    # 1. Siapkan Alat Komunikasi
    client = ApiClient()

    # 2. Siapkan Pekerja (Workers)
    # Kalau nanti ada worker lain (misal PriceChecker), tinggal tambah disini
    workers = [
        TopupListener(client)
    ]

    # 3. Jalankan Semua Pekerja
    try:
        # Untuk saat ini kita jalankan sequential (bergantian) dalam loop
        # Jika butuh parallel (multithreading), bisa di-upgrade nanti
        log.info("🔥 Memulai Loop Pekerja...")
        
        for worker in workers:
            worker.run() # Saat ini TopupListener punya while True sendiri

    except KeyboardInterrupt:
        log.warning("🛑 Bot dimatikan manual (CTRL+C).")
    except Exception as e:
        log.critical(f"💀 Error Fatal di Main: {e}")

if __name__ == "__main__":
    # Delay start biar Node.js siap duluan
    time.sleep(2)
    main()
