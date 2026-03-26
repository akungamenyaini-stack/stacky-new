const axios = require('axios');
const cheerio = require('cheerio');

/** URL default untuk scan harian (Itemku search starlight card) */
const DEFAULT_ITEMKU_SEARCH_URL = 'https://api-gateway.itemku.com/v2/product/search?is_include_game=1&is_include_item_type=1&is_include_item_info_group=0&is_include_item_info=1&is_include_order_record=1&is_from_web=1&exclude_sharing_account_eligible=1&use_simple_pagination=1&per_page=60&page=1&sort=cheap&is_default_product_list=0&is_auto_delivery_first=0&is_enough_stock=1&platform_id=2&query=starlight%20card&is_exclusive=false&is_include_instant_delivery=true&country_codes[]=ID';

class ScraperService {
    /**
     * Ambil URL default untuk scan otomatis
     */
    static getDefaultSearchUrl() {
        return DEFAULT_ITEMKU_SEARCH_URL;
    }

    /**
     * Helper: Cari list produk dari JSON itemku (API v2: data.data = array)
     */
    static findProductList(obj) {
        if (!obj || typeof obj !== 'object') return null;
        if (Array.isArray(obj) && obj.length > 0 && (obj[0].price !== undefined || obj[0].seller_price !== undefined)) {
            return obj;
        }
        const keys = ['data', 'items', 'products', 'result', 'feed', 'search_result'];
        for (const key of keys) {
            if (obj[key]) {
                const found = this.findProductList(obj[key]);
                if (found) return found;
            }
        }
        return null;
    }

    /**
     * Logic Inti: Panggil API Itemku (server-side agar tidak CORS), parse data.data
     */
    static async scanStarlight(targetUrl) {
        const url = (targetUrl || DEFAULT_ITEMKU_SEARCH_URL).trim();
        try {
            console.log('🕵️ SCRAPER: Memulai scan Itemku...');

            const { data } = await axios.get(url, {
                headers: {
                    'User-Agent': 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
                    'Accept': 'application/json',
                    'Origin': 'https://itemku.com',
                    'Referer': 'https://itemku.com/'
                },
                timeout: 15000,
                validateStatus: (s) => s === 200
            });

            let jsonRaw = null;
            if (typeof data === 'object') {
                jsonRaw = data;
            } else {
                const $ = cheerio.load(data);
                const nextData = $('script#__NEXT_DATA__').html();
                if (nextData) jsonRaw = JSON.parse(nextData);
            }

            if (!jsonRaw) throw new Error('Gagal membaca respons API Itemku.');

            // API v2: { success, data: { data: [...], total_item, ... } }
            const productList = this.findProductList(jsonRaw);
            if (!productList || productList.length === 0) {
                throw new Error('Data produk kosong atau format berubah.');
            }

            const result = this.buildResult(productList, url);
            return { success: true, data: result };
        } catch (error) {
            const msg = error.response?.data?.message || error.message || 'Koneksi gagal. Periksa jaringan atau URL.';
            console.error('❌ SCRAPER ERROR:', msg);
            return { success: false, message: msg };
        }
    }

    /**
     * Bangun hasil scan: kompetitor dengan price, sales, failed, stock, rank; + snapshot produk untuk "terjual hari ini"
     */
    static buildResult(productList, targetUrl) {
        const myShopName = 'Hai Imam';
        const competitors = [];
        const productsSnapshot = [];

        productList.forEach((item) => {
            const name = (item.name || '').toLowerCase();
            if (!name.includes('starlight') || !name.includes('card')) return;

            const price = parseInt(item.price || item.seller_price || item.display_price || 0, 10);
            const shopName = item.seller?.shop_name || item.shop_name || 'Unknown';
            const sales = parseInt(item.order_record?.successful_order_count ?? 0, 10);
            const failed = parseInt(item.order_record?.failed_order_count ?? 0, 10);
            const stock = parseInt(item.stock ?? 0, 10);

            if (price > 5000 && shopName !== 'Unknown') {
                const isMe = shopName.toLowerCase().trim() === myShopName.toLowerCase().trim();
                competitors.push({
                    id: item.id,
                    name: shopName,
                    price,
                    sales,
                    failed,
                    stock,
                    isMe
                });
                productsSnapshot.push({
                    id: item.id,
                    shop_name: shopName,
                    price,
                    stock,
                    successful_order_count: sales,
                    failed_order_count: failed
                });
            }
        });

        // Urutkan harga termurah dulu (default)
        competitors.sort((a, b) => a.price - b.price);
        competitors.forEach((c, i) => { c.rank = i + 1; });

        const result = {
            date: new Date().toLocaleString('id-ID'),
            name: 'Hasil Scan Starlight Card',
            lowPrice: competitors.length ? competitors[0].price : 0,
            competitors: competitors.length,
            myPrice: 0,
            myRank: '-',
            url: targetUrl,
            allCompetitors: competitors,
            productsSnapshot
        };

        const myRankIdx = competitors.findIndex((c) => c.isMe);
        if (myRankIdx !== -1) {
            result.myRank = `#${myRankIdx + 1}`;
            result.myPrice = competitors[myRankIdx].price;
        }

        return result;
    }
}

module.exports = ScraperService;
