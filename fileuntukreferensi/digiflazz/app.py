from flask import Flask, render_template_string, request, redirect, url_for, flash
import requests
import hashlib
import random
import time
import os
import json
from datetime import datetime

# ================= KONFIGURASI AKUN =================
USERNAME = "vejuzaoPEPOD"
API_KEY = "4beef740-1752-58e1-8c6a-e185cacc26bb"

# ================= KONFIGURASI CACHE =================
CACHE_TIMEOUT = 300 
price_cache = {"data": [], "last_update": 0}

app = Flask(__name__)
app.secret_key = 'imam_store_clean_v3'

# ================= TAMPILAN WEBSITE (WHITE + DATABASE) =================
HTML_TEMPLATE = """
<!DOCTYPE html>
<html lang="id">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>Imam Store | Executor Panel</title>
    <style>
        @import url('https://fonts.googleapis.com/css2?family=Inter:wght@400;600;700&display=swap');
        body { background-color: #f4f6f9; color: #333; font-family: 'Inter', sans-serif; margin: 0; padding: 20px; }
        .container { max-width: 500px; margin: 0 auto; }
        .header { text-align: center; margin-bottom: 30px; }
        .header h2 { margin: 0; color: #2c3e50; font-weight: 800; }
        .header small { color: #7f8c8d; font-size: 14px; }
        .card { background: #ffffff; border-radius: 16px; padding: 25px; margin-bottom: 20px; box-shadow: 0 4px 20px rgba(0,0,0,0.05); border: 1px solid #edf2f7; }
        .card h3 { margin-top: 0; font-size: 14px; color: #95a5a6; text-transform: uppercase; letter-spacing: 1px; margin-bottom: 15px; font-weight: 600; }
        
        label { display: block; margin-bottom: 8px; font-weight: 600; color: #34495e; font-size: 13px; }
        input, select { width: 100%; padding: 14px; margin-bottom: 15px; border: 2px solid #eef2f7; border-radius: 10px; background: #fdfdfd; font-size: 15px; color: #2c3e50; box-sizing: border-box; font-family: 'Inter', sans-serif; }
        input:focus, select:focus { border-color: #3498db; outline: none; background: #fff; }
        
        /* Highlight dropdown database */
        #account_select { border-color: #3498db; background-color: #ebf5fb; color: #2980b9; font-weight: 600; }

        button { width: 100%; padding: 16px; background: linear-gradient(135deg, #3498db, #2980b9); color: white; border: none; font-weight: 700; font-size: 16px; border-radius: 10px; cursor: pointer; box-shadow: 0 4px 15px rgba(52, 152, 219, 0.3); }
        button:active { transform: scale(0.98); }
        
        .alert { padding: 15px; border-radius: 10px; margin-bottom: 20px; font-size: 14px; }
        .success { background: #d4edda; color: #155724; border: 1px solid #c3e6cb; }
        .error { background: #f8d7da; color: #721c24; border: 1px solid #f5c6cb; }
        
        .product-item { padding: 10px 0; border-bottom: 1px solid #f0f0f0; display: flex; justify-content: space-between; align-items: center; font-size: 14px; }
        .price-tag { font-weight: 700; color: #27ae60; }
    </style>

    <script>
        // FUNGSI AUTO FILL
        function fillAccount() {
            var select = document.getElementById("account_select");
            var selectedValue = select.value;
            
            // Format ID di database: "123456(7890)"
            // Kita harus pisahkan angka sebelum kurung dan di dalam kurung
            
            if (selectedValue) {
                // Regex untuk ambil angka
                var parts = selectedValue.match(/^(\d+)\((\d+)\)$/);
                
                if (parts) {
                    var userId = parts[1]; // Angka depan
                    var zoneId = parts[2]; // Angka dalam kurung
                    
                    document.getElementById("input_uid").value = userId;
                    document.getElementById("input_zid").value = zoneId;
                }
            }
        }
    </script>
</head>
<body>

<div class="container">
    <div class="header">
        <h2>IMAM STORE</h2>
        <small>System Executor v3.1 (Database Integration)</small>
    </div>

    {% with messages = get_flashed_messages(with_categories=true) %}
        {% if messages %}
            {% for category, message in messages %}
                <div class="alert {{ category }}">
                    {{ message }}
                </div>
            {% endfor %}
        {% endif %}
    {% endwith %}

    <div class="card">
        <h3>🚀 Order Baru</h3>
        <form action="/buy" method="POST">
            
            <label style="color:#2980b9;">📂 PILIH DARI DATABASE (OPSIONAL)</label>
            <select id="account_select" onchange="fillAccount()">
                <option value="">-- Manual Input --</option>
                {% for acc in accounts %}
                    <option value="{{ acc.id }}">
                        {{ acc.nick }} (DM: {{ acc.diamond }})
                    </option>
                {% endfor %}
            </select>

            <hr style="border:0; border-top:1px dashed #ddd; margin: 20px 0;">

            <label>Pilih Produk</label>
            <select name="sku_code">
                {% for item in products %}
                    <option value="{{ item.buyer_sku_code }}">
                        {{ item.product_name }} - Rp {{ "{:,}".format(item.price) }}
                    </option>
                {% endfor %}
            </select>

            <div style="display: flex; gap: 10px;">
                <div style="flex: 2;">
                    <label>User ID</label>
                    <input type="number" id="input_uid" name="user_id" placeholder="12345678" required>
                </div>
                <div style="flex: 1;">
                    <label>Zone ID</label>
                    <input type="number" id="input_zid" name="zone_id" placeholder="2021" required>
                </div>
            </div>

            <button type="submit">Proses Transaksi</button>
        </form>
    </div>

    <div class="card">
        <h3>📊 Harga Modal (Live)</h3>
        {% if products %}
            {% for item in products %}
                <div class="product-item">
                    <div>{{ item.product_name }}</div>
                    <div class="price-tag">Rp {{ "{:,}".format(item.price) }}</div>
                </div>
            {% endfor %}
        {% else %}
            <div style="color:red; text-align:center">Gagal ambil data harga.</div>
        {% endif %}
    </div>
</div>

</body>
</html>
"""

# ================= LOGIKA BACKEND =================
def load_database():
    """Membaca file database.json"""
    try:
        with open('database.json', 'r') as f:
            return json.load(f)
    except Exception as e:
        print(f"Database error: {e}")
        return []

def get_wdp_price():
    """Cache System 5 Menit"""
    global price_cache
    if price_cache["data"] and (time.time() - price_cache["last_update"] < CACHE_TIMEOUT):
        return price_cache["data"]

    sign = hashlib.md5((USERNAME + API_KEY + "pricelist").encode()).hexdigest()
    try:
        resp = requests.post("https://api.digiflazz.com/v1/price-list", json={
            "cmd": "prepaid", "username": USERNAME, "sign": sign
        }, timeout=10)
        
        data = resp.json().get('data', [])
        # Filter & Sort
        filtered = [x for x in data if 'weekly' in x['product_name'].lower() or 'wdp' in x['buyer_sku_code'].lower()]
        sorted_data = sorted(filtered, key=lambda x: x['price'])
        
        price_cache["data"] = sorted_data
        price_cache["last_update"] = time.time()
        return sorted_data
    except:
        return price_cache["data"]

def execute_transaction(sku, customer_no):
    ref_id = f"WEB-{random.randint(10000,99999)}"
    sign = hashlib.md5((USERNAME + API_KEY + ref_id).encode()).hexdigest()
    try:
        resp = requests.post("https://api.digiflazz.com/v1/transaction", json={
            "username": USERNAME, "buyer_sku_code": sku, "customer_no": customer_no, "ref_id": ref_id, "sign": sign
        }, timeout=10)
        return resp.json()
    except Exception as e:
        return {"data": {"status": "Error", "message": str(e)}}

@app.route('/')
def index():
    products = get_wdp_price()
    accounts = load_database() # Load akun dari JSON
    return render_template_string(HTML_TEMPLATE, products=products, accounts=accounts)

@app.route('/buy', methods=['POST'])
def buy_action():
    sku = request.form['sku_code']
    uid = request.form['user_id']
    zid = request.form['zone_id']
    customer_no = f"{uid}{zid}"
    
    result = execute_transaction(sku, customer_no)
    data = result.get('data', {})
    status = data.get('status', 'Gagal')
    
    if status in ['Sukses', 'Pending']:
        flash(f"✅ ORDER BERHASIL DIKIRIM! SN: {data.get('sn','')}", "success")
    else:
        flash(f"❌ GAGAL: {data.get('message')}", "error")
        
    return redirect(url_for('index'))

if __name__ == '__main__':
    app.run(host='0.0.0.0', port=5000)
