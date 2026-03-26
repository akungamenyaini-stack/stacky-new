#!/bin/bash

# 🐧 STACKY SYSTEM - LINUX MIGRATION VERIFICATION SCRIPT
# This script verifies the Linux migration was successful

echo "=========================================="
echo "  🐧 STACKY SYSTEM - LINUX AUDIT"
echo "=========================================="
echo ""

# Color codes
GREEN='\033[0;32m'
RED='\033[0;31m'
YELLOW='\033[1;33m'
NC='\033[0m' # No Color

passed=0
failed=0

# Function to check command availability
check_command() {
    local name=$1
    local command=$2
    
    if eval "$command" > /dev/null 2>&1; then
        echo -e "${GREEN}✅${NC} $name"
        ((passed++))
    else
        echo -e "${RED}❌${NC} $name"
        ((failed++))
    fi
}

# Function to check file content
check_file() {
    local name=$1
    local file=$2
    local search=$3
    
    if grep -q "$search" "$file" 2> /dev/null; then
        echo -e "${GREEN}✅${NC} $name"
        ((passed++))
    else
        echo -e "${RED}❌${NC} $name (expected: $search)"
        ((failed++))
    fi
}

# Function to check file does NOT contain text
check_no_windows() {
    local name=$1
    local file=$2
    local search=$3
    
    if ! grep -q "$search" "$file" 2> /dev/null; then
        echo -e "${GREEN}✅${NC} $name (Windows code removed)"
        ((passed++))
    else
        echo -e "${RED}❌${NC} $name (still has Windows code)"
        ((failed++))
    fi
}

echo "SYSTEM REQUIREMENTS"
check_command "Node.js installed" "command -v node"
check_command "npm installed" "command -v npm"
check_command "Python3 installed" "command -v python3"
check_command "pip3 installed" "command -v pip3"
check_command "notify-send installed" "command -v notify-send"

echo ""
echo "PROJECT DEPENDENCIES"
check_file "Express in package.json" "package.json" '"express"'
check_file "Axios in package.json" "package.json" '"axios"'
check_file "Concurrently in package.json" "package.json" '"concurrently"'
check_file "Requests in requirements.txt" "python/requirements.txt" "requests"

echo ""
echo "LINUX MIGRATION VERIFICATION"
check_no_windows "Windows UTF-8 handler removed" "python/main.py" "sys.platform == 'win32'"
check_file "Linux notifications supported" "src/services/Notifier.js" "isLinuxDesktop"
check_file "notify-send integrated" "src/services/Notifier.js" "notify-send"
check_file "Linux User-Agent updated" "src/services/ScraperService.js" "X11; Linux"
check_file "Comment updated for Linux" "config/app.js" "Server/Dev"

echo ""
echo "DOCUMENTATION FILES CREATED"
check_file "LINUX_SETUP_GUIDE.md created" "LINUX_SETUP_GUIDE.md" "Linux Setup"
check_file "LINUX_MIGRATION_AUDIT.md created" "LINUX_MIGRATION_AUDIT.md" "AUDIT"
check_file "QUICK_START_LINUX.md created" "QUICK_START_LINUX.md" "QUICK START"
check_file "LINUX_MIGRATION_COMPLETE.md created" "LINUX_MIGRATION_COMPLETE.md" "COMPLETE"
check_file "LINUX_FINAL_REPORT.md created" "LINUX_FINAL_REPORT.md" "FINAL"

echo ""
echo "=========================================="
echo "  AUDIT RESULTS: $passed ✅ passed"
if [ $failed -gt 0 ]; then
    echo "                 $failed ❌ failed"
fi
echo "=========================================="

echo ""

if [ $failed -eq 0 ]; then
    echo -e "${GREEN}✅ LINUX MIGRATION SUCCESSFUL${NC}"
    echo ""
    echo "System is ready for Linux deployment!"
    echo ""
    echo "Next steps:"
    echo "  1. npm install"
    echo "  2. pip3 install -r python/requirements.txt"
    echo "  3. npm start"
    echo ""
    echo "Access at: http://localhost:3000"
    exit 0
else
    echo -e "${RED}⚠️  SOME CHECKS FAILED${NC}"
    echo ""
    echo "Please verify the system and try again."
    exit 1
fi
