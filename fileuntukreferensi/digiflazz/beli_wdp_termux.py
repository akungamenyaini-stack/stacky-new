import hashlib
import json
import requests
import random
import os
import sys

# ================= KONFIGURASI AKUN (SUDAH DIISI) =================
USERNAME = "vejuzaoPEPOD"
# Saya otomatis tambahkan 'prod-' agar valid
API_KEY = "4beef740-1752-58e1-8c6a-e185cacc26bb" 

# IP Address yang kamu info (Pastikan IP ini sudah di-whitelist di Dashboard Digiflazz)
# IP: 81.28.13.211

# Kode SKU Produk (WDP Brazil/Global/Indo sesuaikan dengan yang termurah di Digiflazz)
# Saran: Cek dulu kode produknya, biasanya 'Weekly_Diamond_Pass' atau 'WDP_BR'
SKU_TARGET = "WDP_BR" 

# ================= WARNA WARNI TERMUX =================
H = "\033[92m" # Hijau
M = "\033[91m" # Merah
K = "\033[93m" # Kuning
P = "\033[0m"  # Putih/Reset

def clear_screen():
    os.system('clear')

def get_price_info(sku_code):
    """Mengambil info harga real-time dari Digiflazz"""
    print(f"{K}🔄 Sedang mengecek harga & stok terbaru...{P}")
    
    # Rumus Sign untuk Cek Harga: md5(username + apikey + "pricelist")
    sign_str = USERNAME + API_KEY + "pricelist"
    sign = hashlib.md5(sign_str.encode('utf-8')).hexdigest()
    
    payload = {
        "cmd": "prepaid",
        "username": USERNAME,
        "sign": sign
    }
    
    try:
        response = requests.post("https://api.digiflazz.com/v1/price-list", json=payload)
        data = response.json()
        
        if 'data' in data:
            for item in data['data']:
                if item['buyer_sku_code'] == sku_code:
                    return item
            return None # SKU tidak ditemukan
        else:
            return None
    except Exception as e:
        print(f"{M}❌ Gagal koneksi ke server harga: {e}{P}")
        return None

def execute_order(customer_no):
    """Melakukan eksekusi pembelian"""
    # Ref ID unik setiap transaksi
    ref_id = f"ORDER-{random.randint(10000,99999)}"
    
    # Rumus Sign Transaksi: md5(username + apikey + ref_id)
    sign_str = USERNAME + API_KEY + ref_id
    sign = hashlib.md5(sign_str.encode('utf-8')).hexdigest()
    
    payload = {
        "username": USERNAME,
        "buyer_sku_code": SKU_TARGET,
        "customer_no": customer_no,
        "ref_id": ref_id,
        "sign": sign
    }
    
    print(f"\n{K}🚀 Mengirim perintah tembak paket...{P}")
    print(f"🆔 Ref ID: {ref_id}")
    
    try:
        response = requests.post("https://api.digiflazz.com/v1/transaction", json=payload)
        result = response.json()
        
        data = result.get('data', {})
        message = data.get('message', 'Tidak ada pesan')
        status = data.get('status', 'Gagal')
        sn = data.get('sn', '')
        price = data.get('price', 0)
        
        print("\n" + "="*30)
        if status == 'Sukses':
            print(f"{H}✅ TRANSAKSI SUKSES!{P}")
            print(f"💰 Terpotong: Rp {price:,}")
            print(f"🔑 SN: {sn}")
        elif status == 'Pending':
            print(f"{K}⏳ TRANSAKSI PENDING (ANTRIAN){P}")
            print("👉 Cek status di riwayat Digiflazz atau Game dalam 1-2 menit.")
            print(f"💬 Pesan: {message}")
        else:
            print(f"{M}❌ TRANSAKSI GAGAL{P}")
            print(f"💬 Penyebab: {message}")
        print("="*30 + "\n")
        
    except Exception as e:
        print(f"{M}❌ Error saat eksekusi: {e}{P}")

# ================= PROGRAM UTAMA =================
if __name__ == "__main__":
    clear_screen()
    print(f"{H}=== WDP AUTO-BUYER (IMAM STORE) ==={P}")
    print(f"User: {USERNAME}")
    print(f"SKU: {SKU_TARGET}")
    print("-" * 30)
    
    # 1. Input ID
    target_id = input(f"{K}Masukkan ID (Gabungan ID+Zone): {P}")
    
    if not target_id:
        print(f"{M}❌ ID tidak boleh kosong!{P}")
        sys.exit()

    # 2. Cek Harga Dulu
    product_info = get_price_info(SKU_TARGET)
    
    if product_info:
        nama_produk = product_info['product_name']
        harga_modal = product_info['price']
        is_gangguan = not product_info['seller_product_status'] # True jika gangguan
        
        print("\n" + "-"*30)
        print(f"📦 Produk: {H}{nama_produk}{P}")
        print(f"🏷️ Harga Modal: {H}Rp {harga_modal:,}{P}")
        
        if is_gangguan:
            print(f"⚠️ Status: {M}SEDANG GANGGUAN!{P}")
            print("Sebaiknya jangan beli sekarang.")
        else:
            print(f"✅ Status: {H}AMAN / NORMAL{P}")
            
        print("-" * 30)
        
        # 3. Konfirmasi
        confirm = input(f"🔥 Yakin mau tembak ke {target_id}? (y/n): ")
        
        if confirm.lower() == 'y':
            execute_order(target_id)
        else:
            print(f"{M}🚫 Dibatalkan.{P}")
            
    else:
        print(f"{M}❌ SKU '{SKU_TARGET}' tidak ditemukan/Salah Kode!{P}")
        print("Cek lagi kode SKU di website Digiflazz.")
