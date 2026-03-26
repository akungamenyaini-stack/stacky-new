# ⚡ LINUX SETUP - QUICK REFERENCE

**Copy & Paste Commands Below**

---

## 1️⃣ UPDATE SYSTEM (2-3 minutes)

```bash
sudo apt-get update
```

---

## 2️⃣ INSTALL REQUIREMENTS (2-3 minutes)

```bash
sudo apt-get install -y nodejs npm python3 python3-pip libnotify-bin
```

**For newer Node.js (optional):**
```bash
curl -fsSL https://deb.nodesource.com/setup_18.x | sudo -E bash -
sudo apt-get install -y nodejs
```

---

## 3️⃣ VERIFY INSTALLATIONS

```bash
node --version
npm --version
python3 --version
notify-send --version
```

Should all show version numbers ✅

---

## 4️⃣ NAVIGATE TO PROJECT

```bash
cd /media/rifqireis/New\ Volume/my-project/Tokoku/stacky-new
```

Or if path is shorter in your system:
```bash
cd ~/stacky-new
# or
cd ~/my-project/Tokoku/stacky-new
```

---

## 5️⃣ CLEAN INSTALL NODE MODULES

```bash
rm -rf node_modules package-lock.json
npm install
```

---

## 6️⃣ INSTALL PYTHON DEPENDENCIES

**Option A: Direct install (simple)**
```bash
pip3 install -r python/requirements.txt
```

**Option B: Virtual environment (recommended)**
```bash
python3 -m venv venv
source venv/bin/activate
pip install -r python/requirements.txt
```

---

## 7️⃣ TEST NOTIFICATIONS

```bash
notify-send "Stacky System" "Testing Notification System ✅"
```

You should see a notification popup (if desktop) or console message (if server)

---

## 8️⃣ START THE SYSTEM

```bash
npm start
```

You should see:
```
========================================
   🚀 STACKY SYSTEM (REFACTORED)
========================================
✅ Server Run  : http://localhost:3000
📂 Database    : Multi-JSON Files
⏳ Services    : Scheduler & Auto-Notif ON
========================================
```

---

## 9️⃣ ACCESS WEB INTERFACE

Open browser: **http://localhost:3000**

---

## ⚠️ TROUBLESHOOTING

### Command not found: node
```bash
sudo apt-get install -y nodejs npm
```

### Command not found: python3
```bash
sudo apt-get install -y python3 python3-pip
```

### ModuleNotFoundError
```bash
pip3 install requests
```

### notify-send not found
```bash
sudo apt-get install -y libnotify-bin
```

### Port 3000 already in use
```bash
# Kill existing process
lsof -i :3000
kill -9 <PID>

# Or use different port
export PORT=3001
npm start
```

---

## 🎯 ALL-IN-ONE COMMAND

Copy this entire block to terminal:

```bash
# Update system
sudo apt-get update

# Install all requirements
sudo apt-get install -y nodejs npm python3 python3-pip libnotify-bin

# Navigate to project (adjust path if needed)
cd /media/rifqireis/New\ Volume/my-project/Tokoku/stacky-new

# Install dependencies
npm install
pip3 install -r python/requirements.txt

# Start system
npm start
```

---

## ✅ WHEN COMPLETE

You should see:
- ✅ Server running on http://localhost:3000
- ✅ Python bot connected
- ✅ All services initialized
- ✅ Web interface accessible

---

## 📖 READ THESE AFTER SETUP

1. **LINUX_SETUP_GUIDE.md** - Detailed guide
2. **LINUX_MIGRATION_AUDIT.md** - What was changed
3. **LINUX_MIGRATION_COMPLETE.md** - Complete summary

---

**Status:** ✅ System is Linux-Ready  
**Time to Setup:** ~10 minutes  
**Ready to Deploy:** YES ✅

