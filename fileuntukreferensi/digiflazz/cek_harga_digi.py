import requests
import hashlib
import json
import os
import shutil
from datetime import datetime

# ================= KONFIGURASI =================
# Isi dengan kredensial Digiflazz kamu
USERNAME = "username_digiflazz_kamu" 
API_KEY = "apikey_production_kamu"  # Gunakan key Prod untuk harga real

# Lokasi Penyimpanan
TERMUX_DIR = os.path.expanduser("~/digiflazz")
SDCARD_DIR = "/sdcard/digiflazz"
FILENAME = "pricelist_update.json"

# ================= FUNGSI UTAMA =================
def get_digiflazz_price():
    print("🔄 Menghubungkan ke Digiflazz...")
    
    # 1. Buat Signature (md5(username + apikey + "pricelist"))
    sign_str = USERNAME + API_KEY + "pricelist"
    sign = hashlib.md5(sign_str.encode('utf-8')).hexdigest()

    # 2. Payload Request
    url = "https://api.digiflazz.com/v1/price-list"
    payload = {
        "cmd": "prepaid",  # 'prepaid' untuk Game/Pulsa
        "username": USERNAME,
        "sign": sign
    }

    try:
        # 3. Kirim Request
        response = requests.post(url, json=payload)
        data = response.json()

        # Cek jika ada data
        if 'data' in data:
            process_data(data['data'])
        else:
            print(f"❌ Gagal mengambil data: {data}")

    except Exception as e:
        print(f"❌ Error koneksi: {e}")

def process_data(price_list):
    # Filter khusus WDP (Weekly Diamond Pass) untuk preview
    wdp_list = []
    print("\n🔍 Mencari harga 'Weekly Diamond Pass'...")
    
    for item in price_list:
        name = item['product_name'].lower()
        # Filter berdasarkan kata kunci yang relevan
        if 'weekly' in name or 'diamond pass' in name:
            wdp_list.append(item)
            # Tampilkan preview singkat di layar
            status = "✅" if item['seller_product_status'] else "gangguan"
            print(f"Found: {item['product_name']} | Harga: Rp {item['price']:,} | Stok: {status}")

    # Simpan Full Database ke File JSON
    save_to_files(price_list)

def save_to_files(json_data):
    # Tambahkan timestamp biar tau kapan update terakhir
    final_data = {
        "last_update": datetime.now().strftime("%Y-%m-%d %H:%M:%S"),
        "total_items": len(json_data),
        "data": json_data
    }

    # 1. Simpan di Internal Termux (~/digiflazz)
    termux_path = os.path.join(TERMUX_DIR, FILENAME)
    try:
        with open(termux_path, 'w') as f:
            json.dump(final_data, f, indent=4)
        print(f"\n✅ Data tersimpan di Termux: {termux_path}")
    except Exception as e:
        print(f"❌ Gagal simpan di Termux: {e}")

    # 2. Simpan Backup di SD Card (/sdcard/digiflazz)
    sdcard_path = os.path.join(SDCARD_DIR, FILENAME)
    try:
        # Copy file dari termux ke sdcard (lebih aman daripada write ulang)
        shutil.copy2(termux_path, sdcard_path)
        print(f"✅ Backup tersimpan di SD Card: {sdcard_path}")
    except PermissionError:
        print("❌ Gagal akses SD Card! Pastikan sudah ketik 'termux-setup-storage'")
    except Exception as e:
        print(f"❌ Gagal backup SD Card: {e}")

if __name__ == "__main__":
    get_digiflazz_price()
