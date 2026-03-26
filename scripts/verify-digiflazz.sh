#!/bin/bash

# DIGIFLAZZ SYSTEM VERIFICATION SCRIPT
# Test rate limit configuration dan API responses

echo "=========================================="
echo "  🚀 DIGIFLAZZ SYSTEM VERIFICATION"
echo "=========================================="
echo ""

BASE_URL="http://localhost:3000/api/digiflazz"

# Color codes
GREEN='\033[0;32m'
RED='\033[0;31m'
YELLOW='\033[1;33m'
NC='\033[0m' # No Color

echo "📋 Checking system endpoints..."
echo ""

# Test 1: Check Balance (UNLIMITED)
echo -e "${YELLOW}[TEST 1] Check Balance - UNLIMITED${NC}"
echo "Testing: GET /check-balance"
echo "Expected: Always 200, can call unlimited times"
echo ""
curl -s -X POST $BASE_URL/check-balance \
  -H "Content-Type: application/json" | jq '.' 2>/dev/null || echo "Endpoint not available yet"
echo ""

# Test 2: Cache Info
echo -e "${YELLOW}[TEST 2] Cache Info - Check Rate Limit Config${NC}"
echo "Testing: GET /cache-info"
echo "Expected: balance=0 (unlimited), transaction=0 (unlimited), pricelist=300000 (5 min)"
echo ""
curl -s -X GET $BASE_URL/cache-info \
  -H "Content-Type: application/json" | jq '.' 2>/dev/null || echo "Endpoint not available yet"
echo ""

# Test 3: Get History
echo -e "${YELLOW}[TEST 3] Get History - Check stored transactions${NC}"
echo "Testing: GET /history"
echo "Expected: Returns all topup history records"
echo ""
curl -s -X GET $BASE_URL/history \
  -H "Content-Type: application/json" | jq '.' 2>/dev/null || echo "No history yet"
echo ""

echo "=========================================="
echo "  ✅ VERIFICATION COMPLETE"
echo "=========================================="
echo ""
echo "📝 Quick Checks:"
echo "  1. balance endpoint = HTTP 200 (no 429 rate limit)"
echo "  2. cache-info shows balance: { limitMs: 0 } (unlimited)"
echo "  3. cache-info shows transaction: { limitMs: 0 } (unlimited)"
echo "  4. cache-info shows pricelist: { limitMs: 300000 } (5 min)"
echo ""
echo "🔗 Test endpoints manually:"
echo "  curl -X POST http://localhost:3000/api/digiflazz/check-balance"
echo "  curl -X GET http://localhost:3000/api/digiflazz/cache-info"
echo ""
