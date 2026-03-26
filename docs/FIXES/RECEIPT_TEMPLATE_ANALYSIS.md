# 🔍 ANALISA MASALAH RECEIPT/STRUK

## KESIMPULAN: MISMATCH ANTARA TEMPLATE DI SETTINGS DAN REPLACEMENT DI CODE

---

## 1. TEMPLATE DI SETTINGS.JSON

**Template A (receipt_template_a_id)** - untuk instruksi add friend:
```
==============================
      DETAIL PESANAN
==============================

DATA PESANAN
No.       : %ORDER_ID%          ← Placeholder ini
Item      : %ITEM%
Target    : %TARGET_FULL%       ← Placeholder ini
Tgl kirim : %DATE_ID%           ← Placeholder ini

INFO PENGIRIM
%SENDER_LIST%                   ← Placeholder ini
------------------------------
PENTING:
Silakan tambahkan akun diatas sebagai teman (add friend).
==============================
```

**Template B (receipt_template_b_id)** - untuk bukti pengiriman:
```
Halo,

Pesanan Anda %ORDER_ID% telah berhasil dikirim.    ← %ORDER_ID%

Detail Pengiriman:
• Nama item  : %ITEM%
• Dikirim ke  : %TARGET_NICK%                       ← %TARGET_NICK%
• ID Akun      : %TARGET_ID%                        ← %TARGET_ID%

Terima kasih telah berbelanja di Imam Store!
...
```

---

## 2. REPLACEMENT LOGIC DI ORDERCONTROLLER.JS

**File:** `src/controllers/OrderController.js` (Lines 206-235)

```javascript
static getReceipt(order, type, lang) {
    if (!order) return '';
    const key = type === 'A'
        ? (lang === 'en' ? 'receipt_template_a_en' : 'receipt_template_a_id')
        : (lang === 'en' ? 'receipt_template_b_en' : 'receipt_template_b_id');
    const template = (Setting.get(key) || '').trim();
    
    // DATA YANG DIAMBIL
    const nick = (order.sender_nick || order.executor || '-').toString();
    const gameId = (order.sender_id != null && order.sender_id !== '' ? order.sender_id : '-').toString();
    const dueDate = ...
    const dateString = `${d}/${m}/${y}, pukul 15:00 WIB`;

    // REPLACEMENT YANG DILAKUKAN
    const replace = (t) => (t || '')
        .replace(/%BUYER%/g, (order.buyer_name || '-').toString())
        .replace(/%ITEM%/g, (order.item_name || '-').toString())
        .replace(/%SENDER_NICK%/g, nick)
        .replace(/%SENDER_ID%/g, gameId)
        .replace(/%DATE%/g, dateString);

    if (template) return replace(template);
    
    // FALLBACK (jika template kosong)
    if (type === 'A') {
        return replace('Halo kak, mohon Add Friend...');
    }
    return replace('Pesanan %ITEM% sudah dikirim...');
}
```

---

## 3. ANALISA MISMATCH

| Placeholder di Template | Replacement di Code | Status | Masalah |
|--------------------------|---------------------|--------|---------|
| `%ORDER_ID%` | ❌ Tidak ada | ❌ TIDAK DIGANTI | Akan tampil literal `%ORDER_ID%` |
| `%ITEM%` | ✅ Ada | ✅ Bekerja | - |
| `%TARGET_FULL%` | ❌ Tidak ada | ❌ TIDAK DIGANTI | Akan tampil literal `%TARGET_FULL%` |
| `%DATE_ID%` | ❌ Tidak ada | ❌ TIDAK DIGANTI | Akan tampil literal `%DATE_ID%` |
| `%SENDER_LIST%` | ❌ Tidak ada | ❌ TIDAK DIGANTI | Akan tampil literal `%SENDER_LIST%` |
| `%TARGET_NICK%` | ❌ Tidak ada | ❌ TIDAK DIGANTI | Akan tampil literal `%TARGET_NICK%` |
| `%TARGET_ID%` | ❌ Tidak ada | ❌ TIDAK DIGANTI | Akan tampil literal `%TARGET_ID%` |
| `%BUYER%` | ✅ Ada | ✅ Bekerja | - |
| `%SENDER_NICK%` | ✅ Ada | ✅ Bekerja | - |
| `%SENDER_ID%` | ✅ Ada | ✅ Bekerja | - |
| `%DATE%` | ✅ Ada | ✅ Bekerja | - |
| `%DATE_EN%` | ❌ Tidak ada | ❌ TIDAK DIGANTI | Akan tampil literal `%DATE_EN%` |

---

## 4. MASALAH YANG TERJADI

### Problem 1: ORDER_ID tidak di-generate
Template menggunakan `%ORDER_ID%` tapi code tidak menyimpan order ID di mana.

**Cek:** Di mana order ID disimpan?
```javascript
// Saat membuat order di process()
const newOrder = {
    id: orderId,              // ← INI order ID
    item_name: item,
    target_data: ...,
    ...
}
```

Tapi di `getReceipt()` tidak ada code untuk extract `order.id` dan replace `%ORDER_ID%`.

### Problem 2: TARGET_FULL tidak di-generate
Template butuh info "Target lengkap" tapi code hanya punya order.target_data atau order.target_id/nick yang terpisah.

### Problem 3: DATE_ID vs DATE_EN format berbeda
- Template template_a_id menggunakan placeholder `%DATE_ID%`
- Template template_b_en menggunakan placeholder `%DATE_EN%`
- Tapi code hanya membuat `%DATE%` dengan format tunggal

### Problem 4: SENDER_LIST tidak di-generate
Untuk COMBO order (multiple accounts), perlu list semua akun pengirim.
Template template_a_id butuh `%SENDER_LIST%` tapi code tidak mem-generate-nya.

Contoh yang diharapkan:
```
INFO PENGIRIM
Akun 1: ACCOUNT_NICK (ID: GAME_ID) - 300 DM
Akun 2: ACCOUNT_NICK2 (ID: GAME_ID2) - 300 DM
```

---

## 5. DATA YANG TERSEDIA DI ORDER OBJECT

Ketika `order` masuk ke `getReceipt()`:

```javascript
{
    id: "OD123456",                    // ← ORDER ID
    item_name: "Starlight Card",
    target_data: "123456789 (Zone 1) PlayerName",  // ← Combined
    target_id_search: "123456789",
    buyer_name: "Ahmad",
    executor: "AKUN_GUDANG_1",
    sender_nick: "AKUN_GUDANG_1,AKUN_GUDANG_2",    // ← For COMBO, comma-separated
    sender_id: "123,456",                           // ← For COMBO, comma-separated
    nominal: 600,                      // ← Total DM to deduct
    qty: 2,
    deduction_breakdown: {             // ← Issue #2 fix
        "AKUN_GUDANG_1": 300,
        "AKUN_GUDANG_2": 300
    },
    ...
}
```

---

## 6. SOLUSI YANG DIPERLUKAN

Perlu update `getReceipt()` method untuk:

1. **Extract dan replace `%ORDER_ID%`**
   ```javascript
   .replace(/%ORDER_ID%/g, (order.id || '-').toString())
   ```

2. **Parse dan replace `%TARGET_FULL%`**
   ```javascript
   .replace(/%TARGET_FULL%/g, (order.target_data || '-').toString())
   ```

3. **Generate `%TARGET_NICK%` dan `%TARGET_ID%` (parse dari target_data)**
   ```javascript
   // Parse dari order.target_data format: "123456789 (Zone 1) PlayerName"
   const targetNick = order.target_data ? order.target_data.split(' ').pop() : '-';
   const targetId = order.target_id_search || '-';
   .replace(/%TARGET_NICK%/g, targetNick)
   .replace(/%TARGET_ID%/g, targetId)
   ```

4. **Generate `%SENDER_LIST%` untuk COMBO orders**
   ```javascript
   // Dari order.deduction_breakdown atau sender_nick/sender_id
   let senderList = '';
   if (order.sender_nick) {
       const nicks = order.sender_nick.split(',').map(s => s.trim());
       const ids = (order.sender_id || '').split(',').map(s => s.trim());
       nicks.forEach((nick, idx) => {
           const id = ids[idx] || '-';
           const amount = order.deduction_breakdown?.[nick] || '-';
           senderList += `Akun: ${nick} (ID: ${id}) - ${amount} DM\n`;
       });
   }
   .replace(/%SENDER_LIST%/g, senderList.trim())
   ```

5. **Generate `%DATE_ID%` dan `%DATE_EN%` dengan format berbeda**
   ```javascript
   // DATE_ID format: "5/2/2026" (Indonesia)
   // DATE_EN format: "Feb 5, 2026" (English)
   const dateId = `${d}/${m}/${y}`;
   const dateEn = dueDate.toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric' });
   .replace(/%DATE_ID%/g, dateId)
   .replace(/%DATE_EN%/g, dateEn)
   ```

---

## 7. ALUR YANG SEHARUSNYA

```
1. Order dibuat:
   OrderController.process() 
   → Order.addActive()
   → receipt_data: undefined (diisi nanti saat finish)

2. Order selesai:
   OrderController.finish()
   → generateReceiptText(order)
   → getReceipt(order, 'B', 'id')
   → Replace SEMUA placeholder:
      %ORDER_ID%, %ITEM%, %TARGET_NICK%, %TARGET_ID%, %BUYER%, 
      %SENDER_NICK%, %SENDER_ID%, %DATE_ID%, %DATE_EN%, %SENDER_LIST%
   → Simpan receipt_data di order history
   → Tampilkan di /orders page
```

---

## 8. RINGKASAN MASALAH

| Masalah | Lokasi | Solusi |
|---------|--------|--------|
| Placeholder tidak di-replace | OrderController.getReceipt() | Tambah `.replace()` untuk semua placeholder |
| TARGET info tersebar | order.target_data, order.target_id_search | Parse dan combine dengan benar |
| COMBO SENDER tidak ditampilkan | deduction_breakdown tidak digunakan | Generate %SENDER_LIST% dari breakdown |
| Format DATE berbeda untuk lang | Hanya 1 format DATE | Generate %DATE_ID% dan %DATE_EN% terpisah |

---

**Kesimpulan:** Ketika receipt ditampilkan, akan ada placeholder yang tidak ter-replace seperti:
- `Pesanan Anda %ORDER_ID% telah berhasil dikirim.` 
- `Dikirim ke  : %TARGET_NICK%`
- Untuk COMBO order: Info pengirim tidak lengkap

