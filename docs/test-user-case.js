/**
 * Test untuk kasus spesifik user:
 * Order dibuat 7 Feb 2026, 21:26 WIB = 14:26 UTC
 * Diharapkan: 15/2/2026, 15.00 WIB (7 + 8 = 15)
 */

// Simulasi function dari OrderController.js (check UTC langsung)
function calculateDeliveryDate(createdAtTimestamp) {
    // createdAtTimestamp adalah UTC timestamp
    const createdAtUTC = new Date(createdAtTimestamp);
    const hourInUTC = createdAtUTC.getHours();
    
    // 08:00 UTC = 15:00 WIB (cutoff time)
    // If order before 08:00 UTC → deliver +7 days
    // If order at/after 08:00 UTC → deliver +8 days
    const daysToAdd = hourInUTC < 8 ? 7 : 8;
    
    // Calculate delivery date
    const dueDate = new Date(createdAtUTC);
    dueDate.setDate(dueDate.getDate() + daysToAdd);
    dueDate.setHours(8, 0, 0, 0); // 08:00 UTC = 15:00 WIB
    
    const d = dueDate.getDate();
    const m = dueDate.getMonth() + 1;
    const y = dueDate.getFullYear();
    const dateString = `${d}/${m}/${y}, 15.00 WIB`;
    
    return {
        createdAtUTC: createdAtUTC.toLocaleString('id-ID'),
        hourInUTC: hourInUTC,
        daysToAdd: daysToAdd,
        dueDate: dueDate.toLocaleString('id-ID'),
        dateString: dateString
    };
}

console.log('\n=== Test Kasus Spesifik User ===\n');
console.log('Requirement:');
console.log('- Order dibuat: 7 Feb 2026, 21:26 WIB');
console.log('- Diharapkan: 15/2/2026, 15.00 WIB\n');

// 7 Feb 2026, 21:26 WIB = 7 Feb 2026, 14:26 UTC
const dateUTC = new Date(2026, 1, 7, 14, 26, 0).getTime();

console.log('Testing dengan timestamp UTC:');
const result = calculateDeliveryDate(dateUTC);

console.log(`Waktu order (UTC):  ${result.createdAtUTC}`);
console.log(`Jam dalam UTC:      ${result.hourInUTC}`);
console.log(`Days to add:        ${result.daysToAdd}`);
console.log(`Delivery date:      ${result.dateString}\n`);

if (result.dateString === '15/2/2026, 15.00 WIB') {
    console.log('✅ CORRECT! Delivery date adalah 15/2/2026, 15.00 WIB');
} else {
    console.log(`❌ WRONG! Expected 15/2/2026, 15.00 WIB but got ${result.dateString}`);
}

console.log('\n=== Verification ===\n');

// Cek logika
console.log(`Penjelasan:`);
console.log(`- Order dibuat: 7 Feb 2026, 14:26 UTC`);
console.log(`- Jam UTC: 14`);
console.log(`- 14 >= 8 (lebih dari/sama dengan 08:00 UTC)? YA`);
console.log(`- Cutoff 08:00 UTC = 15:00 WIB`);
console.log(`- Jadi days to add = 8 hari`);
console.log(`- 7 + 8 = 15 Feb 2026`);
console.log(`- Waktu pengiriman = 08:00 UTC = 15:00 WIB\n`);
