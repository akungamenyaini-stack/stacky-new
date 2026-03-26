# 🐧 Linux Setup Guide - Stacky System

**Platform:** Ubuntu 20.04+ / Debian 11+ / Any Linux Distribution  
**Date:** 26 Maret 2026  
**Status:** ✅ READY FOR DEPLOYMENT

---

## QUICK START (5 Minutes)

```bash
# 1. Install system requirements
sudo apt-get update
sudo apt-get install -y nodejs npm python3 python3-pip libnotify-bin

# 2. Navigate to project
cd /path/to/stacky-new

# 3. Install Node dependencies
npm install

# 4. Install Python dependencies
pip3 install -r python/requirements.txt

# 5. Start the system
npm start
```

---

## DETAILED SETUP

### Step 1: System Requirements

#### Option A: Ubuntu/Debian (Recommended)

```bash
# Update package list
sudo apt-get update

# Install Node.js & npm
sudo apt-get install -y nodejs npm

# Install Python
sudo apt-get install -y python3 python3-pip

# Install notification system
sudo apt-get install -y libnotify-bin

# Verify installations
node --version       # Should be >= 14
npm --version        # Should be >= 6
python3 --version    # Should be >= 3.8
notify-send --version  # Should output version
```

#### Option B: Using NodeSource (Newer Node.js)

If you want a newer version of Node.js:

```bash
# Add NodeSource repository
curl -fsSL https://deb.nodesource.com/setup_18.x | sudo -E bash -

# Install from NodeSource
sudo apt-get install -y nodejs

# Verify
node --version  # Should be >= 18
```

#### Option C: Using NVM (Node Version Manager)

For multiple Node versions:

```bash
# Install NVM
curl -o- https://raw.githubusercontent.com/nvm-sh/nvm/v0.39.0/install.sh | bash

# Reload shell
source ~/.bashrc

# Install Node.js
nvm install 18

# Use Node.js
nvm use 18

# Verify
node --version
```

---

### Step 2: Project Setup

#### Clone or Navigate to Project

```bash
# If you haven't cloned yet
git clone <your-repo> stacky-new
cd stacky-new

# Or navigate to existing project
cd /media/rifqireis/New\ Volume/my-project/Tokoku/stacky-new
```

#### Install Node Dependencies

```bash
# Clean install (recommended)
rm -rf node_modules package-lock.json
npm install

# Or quick install
npm install

# Verify
npm list  # Should show all dependencies
```

#### Install Python Dependencies

```bash
# Using pip3
pip3 install -r python/requirements.txt

# Or using venv (recommended for isolation)
python3 -m venv venv
source venv/bin/activate
pip install -r python/requirements.txt
```

---

### Step 3: Verify Installation

```bash
# Check Node.js
node --version
npm --version

# Check Python
python3 --version
pip3 list | grep requests

# Check system notifications
notify-send "Test" "System Ready ✅"

# Should see notification popup (if desktop) or console message
```

---

### Step 4: Configuration

#### config/app.js

No changes needed, already Linux-compatible:

```javascript
module.exports = {
    server: {
        port: 3000,
        env: 'development',
    },
    mockNotifications: false,
    system: {
        timezone: 'Asia/Jakarta',
        currencyLocale: 'id-ID',
    },
    // ...
};
```

#### python/config/settings.py

Already configured for Linux:

```python
API_BASE_URL = os.getenv("API_URL", "http://localhost:3000/api")
BOT_NAME = "Stacky-Python-Unit-01"
```

---

### Step 5: Start the System

```bash
# Start both Node.js server and Python bot
npm start

# You should see:
# ========================================
# 🚀 STACKY SYSTEM (REFACTORED)
# ========================================
# ✅ Server Run: http://localhost:3000
# 📂 Database: Multi-JSON Files
# ⏳ Services: Scheduler & Auto-Notif ON
# ========================================
```

---

## RUNNING SERVICES

### Method 1: npm start (Recommended)

```bash
npm start
```

This runs:
- Node.js server on port 3000
- Python bot in parallel
- Automatic color coding
- Easy stopping (Ctrl+C)

### Method 2: Separate Terminals

#### Terminal 1 - Node.js Server

```bash
npm run server
# Or
node app.js
```

#### Terminal 2 - Python Bot

```bash
npm run bot
# Or
python3 python/main.py
```

### Method 3: Background Services

```bash
# Start server in background
nohup npm run server > server.log 2>&1 &

# Start bot in background
nohup npm run bot > bot.log 2>&1 &

# Check running processes
ps aux | grep node
ps aux | grep python

# Stop with
pkill -f "node app.js"
pkill -f "python3 python/main.py"
```

---

## NOTIFICATIONS CONFIGURATION

### Desktop (Ubuntu with GNOME/KDE)

Notifications work automatically:

```bash
notify-send "Title" "Message"
# Popup appears in top-right

# Test with system
npm start
# You'll see notifications as alerts happen
```

### Server/Headless (No GUI)

Notifications fall back to console logging:

```
📢 [NOTIFICATION - Linux Server] Order Updated: Order #123 processed
```

### Termux (Android)

Notifications work with:

```bash
termux-notification --title "Title" --content "Message"
```

---

## TROUBLESHOOTING

### Issue: Command not found: node

**Solution:**
```bash
# Install Node.js
sudo apt-get install -y nodejs npm

# Or use nvm
curl -o- https://raw.githubusercontent.com/nvm-sh/nvm/v0.39.0/install.sh | bash
nvm install 18
```

### Issue: ModuleNotFoundError: No module named 'requests'

**Solution:**
```bash
# Install Python packages
pip3 install -r python/requirements.txt

# Or use venv
python3 -m venv venv
source venv/bin/activate
pip install -r python/requirements.txt
```

### Issue: notify-send: command not found

**Solution:**
```bash
# Install notification system
sudo apt-get install -y libnotify-bin

# Test
notify-send "Test" "Message"
```

### Issue: Address already in use (port 3000)

**Solution:**
```bash
# Find process using port 3000
lsof -i :3000
# Or
netstat -tulpn | grep :3000

# Kill the process
kill -9 <PID>

# Or use different port
export PORT=3001
npm run server
```

### Issue: Connection refused to localhost:3000

**Check if server is running:**
```bash
# Terminal 1
npm start

# Terminal 2
curl http://localhost:3000
# Should get HTML response
```

### Issue: Python bot not connecting

**Check Node.js is running first:**
```bash
# Make sure npm start shows both servers
npm start

# Check API is responding
curl http://localhost:3000/api/status
```

---

## PERFORMANCE TUNING

### Increase File Descriptors (For High Load)

```bash
# Check current limit
ulimit -n

# Increase temporarily
ulimit -n 65535

# Permanent change - edit /etc/security/limits.conf
sudo nano /etc/security/limits.conf

# Add:
* soft nofile 65535
* hard nofile 65535

# Reboot
sudo reboot
```

### Use Production Mode

```bash
# Set environment variable
export NODE_ENV=production
export DEBUG=false

npm start
```

### Process Manager (PM2)

```bash
# Install PM2
npm install -g pm2

# Start with PM2
pm2 start app.js --name "stacky-server"
pm2 start python/main.py --name "stacky-bot" --interpreter python3

# Monitor
pm2 monit

# Auto-restart on reboot
pm2 startup
pm2 save
```

---

## UNINSTALL/CLEANUP

```bash
# Stop services
npm stop
pkill -f "node app.js"
pkill -f "python3"

# Remove Node modules
rm -rf node_modules
rm package-lock.json

# Remove Python venv (if used)
rm -rf venv

# Uninstall global packages
npm uninstall -g concurrently
```

---

## MIGRATION CHECKLIST

✅ System requirements installed  
✅ Node.js dependencies installed  
✅ Python dependencies installed  
✅ Notification system installed  
✅ Configuration verified  
✅ Services started successfully  
✅ Web interface accessible at http://localhost:3000  
✅ Python bot connected  
✅ Notifications working  

---

## NEXT STEPS

1. Access web interface: http://localhost:3000
2. Test order processing
3. Check logs for any errors
4. Deploy to production if needed

---

## SYSTEM REQUIREMENTS

| Component | Minimum | Recommended |
|-----------|---------|-------------|
| OS | Linux (any) | Ubuntu 20.04+ |
| RAM | 512 MB | 2 GB |
| Disk | 100 MB | 500 MB |
| CPU | 1 core | 2+ cores |
| Node.js | 14.x | 18.x+ |
| Python | 3.7 | 3.10+ |

---

## SUPPORT

For issues:

1. Check logs in project folder
2. Review error messages in console
3. Check troubleshooting section above
4. Verify all packages are installed

---

**Setup Date:** 26 Maret 2026  
**Status:** ✅ READY FOR LINUX DEPLOYMENT

