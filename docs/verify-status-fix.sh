#!/bin/bash
# Verification script to check all Digiflazz status fixes are in place

echo "=== Digiflazz Status Fix Verification ==="
echo ""
echo "Checking modified files..."
echo ""

# Check 1: DigiflazzService.js has new parsing logic
echo "✓ Checking DigiflazzService.js..."
if grep -q "Unknown status with failure rc" src/services/DigiflazzService.js; then
    echo "  ✅ Status parsing improvements found"
else
    echo "  ❌ Status parsing improvements NOT found"
fi

# Check 2: TopupHistory.js has enhanced normalization
echo "✓ Checking TopupHistory.js..."
if grep -q "normalizeStatus function\|const rawStatus" src/models/TopupHistory.js; then
    echo "  ✅ Normalization improvements found"
else
    echo "  ❌ Normalization improvements NOT found"
fi

# Check 3: DigiflazzController.js has explicit status checking
echo "✓ Checking DigiflazzController.js..."
if grep -q "statusCheck === 'success'" src/controllers/DigiflazzController.js; then
    echo "  ✅ Status checking improvements found"
else
    echo "  ❌ Status checking improvements NOT found"
fi

# Check 4: Account.js has enhanced logging
echo "✓ Checking Account.js..."
if grep -q "ACCOUNT\] ✓ Stock added\|ACCOUNT\] Debt paid" src/models/Account.js; then
    echo "  ✅ Account logging improvements found"
else
    echo "  ❌ Account logging improvements NOT found"
fi

# Check 5: Test file exists
echo "✓ Checking test-status-parsing.js..."
if [ -f "test-status-parsing.js" ]; then
    echo "  ✅ Test file found"
    echo "  Running tests..."
    node test-status-parsing.js > /tmp/test_output.txt 2>&1
    if grep -q "All tests passed" /tmp/test_output.txt; then
        echo "  ✅ All tests passed!"
    else
        echo "  ❌ Some tests failed"
        cat /tmp/test_output.txt
    fi
else
    echo "  ❌ Test file NOT found"
fi

echo ""
echo "=== Documentation Files ==="
if [ -f "DIGIFLAZZ_STATUS_FIX_REPORT.md" ]; then
    echo "  ✅ DIGIFLAZZ_STATUS_FIX_REPORT.md (detailed technical report)"
else
    echo "  ❌ DIGIFLAZZ_STATUS_FIX_REPORT.md NOT found"
fi

if [ -f "DIGIFLAZZ_FIX_QUICK_REFERENCE.md" ]; then
    echo "  ✅ DIGIFLAZZ_FIX_QUICK_REFERENCE.md (quick reference)"
else
    echo "  ❌ DIGIFLAZZ_FIX_QUICK_REFERENCE.md NOT found"
fi

echo ""
echo "=== Summary ==="
echo "All file modifications checked. Status fix is ready for testing!"
echo ""
echo "Next steps:"
echo "1. Restart the application"
echo "2. Test with batch topup on /digiflazz page"
echo "3. Verify riwayat shows correct status (Sukses/Gagal/Pending)"
echo "4. Check console logs for [DIGI TRANSACT], [TOPUP HISTORY], [ACCOUNT] messages"
echo ""
