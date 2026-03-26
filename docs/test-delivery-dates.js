/**
 * Test script for delivery date calculation logic
 * Tests the smart scheduling: if order created before 08:00 UTC (15:00 WIB) → deliver +7 days
 *                            if order created at/after 08:00 UTC (15:00 WIB) → deliver +8 days
 */

function calculateDeliveryDate(orderCreatedAtTimestamp) {
    // Order creation time - created_at is stored in UTC (milliseconds since epoch)
    const createdAtUTC = new Date(orderCreatedAtTimestamp);
    const hourInUTC = createdAtUTC.getHours();
    
    // 08:00 UTC = 15:00 WIB (cutoff time)
    // Logic: If order created before 08:00 UTC → deliver +7 days at 08:00 UTC (15:00 WIB)
    //        If order created at/after 08:00 UTC → deliver +8 days at 08:00 UTC (15:00 WIB)
    const daysToAdd = hourInUTC < 8 ? 7 : 8;
    
    // Calculate delivery date
    const dueDate = new Date(createdAtUTC);
    dueDate.setDate(dueDate.getDate() + daysToAdd);
    dueDate.setHours(8, 0, 0, 0); // Set time to 08:00 UTC = 15:00 WIB
    
    const d = dueDate.getDate();
    const m = dueDate.getMonth() + 1;
    const y = dueDate.getFullYear();
    const dateString = `${d}/${m}/${y}, 15.00 WIB`;
    
    return {
        createdAtUTC: createdAtUTC.toLocaleString('id-ID'),
        hourInUTC: hourInUTC,
        dueDate: dueDate.toLocaleString('id-ID'),
        daysAdded: daysToAdd,
        dateString
    };
}

// Test cases - dates in UTC (as stored in created_at timestamp)
const testCases = [
    {
        name: "Order created at 08:00 WIB (before 15:00) → Deliver +7 days at 15:00",
        dateUTC: new Date(2026, 0, 7, 1, 0, 0).getTime(), // 7 Jan 2026, 01:00 UTC = 08:00 WIB
        expectedDaysAdded: 7,
        expectedDeliveryDate: "14/1/2026, 15.00 WIB" // 14 Jan 2026, 15:00 WIB
    },
    {
        name: "Order created at 14:59 WIB (before 15:00) → Deliver +7 days at 15:00",
        dateUTC: new Date(2026, 0, 7, 7, 59, 0).getTime(), // 7 Jan 2026, 07:59 UTC = 14:59 WIB
        expectedDaysAdded: 7,
        expectedDeliveryDate: "14/1/2026, 15.00 WIB" // 14 Jan 2026, 15:00 WIB
    },
    {
        name: "Order created at 15:00 WIB (at boundary) → Deliver +8 days at 15:00",
        dateUTC: new Date(2026, 0, 7, 8, 0, 0).getTime(), // 7 Jan 2026, 08:00 UTC = 15:00 WIB
        expectedDaysAdded: 8,
        expectedDeliveryDate: "15/1/2026, 15.00 WIB" // 15 Jan 2026, 15:00 WIB
    },
    {
        name: "Order created at 21:26 WIB (evening) → Deliver +8 days at 15:00",
        dateUTC: new Date(2026, 1, 7, 14, 26, 0).getTime(), // 7 Feb 2026, 14:26 UTC = 21:26 WIB
        expectedDaysAdded: 8,
        expectedDeliveryDate: "15/2/2026, 15.00 WIB" // 15 Feb 2026, 15:00 WIB
    },
    {
        name: "Order created at 1 Jan 08:00 WIB → Deliver 8 Jan (from example in requirements)",
        dateUTC: new Date(2026, 0, 1, 1, 0, 0).getTime(), // 1 Jan 2026, 01:00 UTC = 08:00 WIB
        expectedDaysAdded: 7,
        expectedDeliveryDate: "8/1/2026, 15.00 WIB" // 8 Jan 2026, 15:00 WIB
    },
    {
        name: "Order created at 1 Jan 17:00 WIB → Deliver 9 Jan (from example in requirements)",
        dateUTC: new Date(2026, 0, 1, 10, 0, 0).getTime(), // 1 Jan 2026, 10:00 UTC = 17:00 WIB
        expectedDaysAdded: 8,
        expectedDeliveryDate: "9/1/2026, 15.00 WIB" // 9 Jan 2026, 15:00 WIB
    }
];

console.log('\n=== Delivery Date Calculation Tests ===\n');

let passedTests = 0;
let failedTests = 0;

testCases.forEach((test, idx) => {
    console.log(`Test ${idx + 1}: ${test.name}`);
    
    const result = calculateDeliveryDate(test.dateUTC);
    
    const daysMatch = result.daysAdded === test.expectedDaysAdded;
    const dateMatch = result.dateString === test.expectedDeliveryDate;
    const testPassed = daysMatch && dateMatch;
    
    console.log(`  UTC       : ${result.createdAtUTC} (hour: ${result.hourInUTC})`);
    console.log(`  Expected  : +${test.expectedDaysAdded} days → ${test.expectedDeliveryDate}`);
    console.log(`  Actual    : +${result.daysAdded} days → ${result.dateString}`);
    
    if (testPassed) {
        console.log(`  ✅ PASSED\n`);
        passedTests++;
    } else {
        console.log(`  ❌ FAILED\n`);
        console.log(`    Days match: ${daysMatch}, Date match: ${dateMatch}\n`);
        failedTests++;
    }
});

console.log('=== Test Summary ===');
console.log(`Passed: ${passedTests}/${testCases.length}`);
console.log(`Failed: ${failedTests}/${testCases.length}`);

if (failedTests === 0) {
    console.log('\n✅ All tests passed! Delivery date calculation is correct.\n');
    process.exit(0);
} else {
    console.log('\n❌ Some tests failed. Please check the logic.\n');
    process.exit(1);
}
