/**
 * Input Validation Utility Layer
 * 
 * Comprehensive validation functions for all critical data operations
 * Prevents invalid data from corrupting the database
 */

class Validators {
    /**
     * Validate Order ID (uniqueness + format)
     * @param {string} orderId - The order ID to validate
     * @param {array} existingOrders - List of existing orders to check duplicates
     * @throws {Error} if invalid
     */
    static validateOrderId(orderId, existingOrders = []) {
        if (!orderId || typeof orderId !== 'string') {
            throw new Error('Order ID must be a non-empty string');
        }
        
        if (orderId.trim().length === 0) {
            throw new Error('Order ID cannot be empty');
        }
        
        if (orderId.length > 50) {
            throw new Error('Order ID too long (max 50 characters)');
        }
        
        // Check for duplicates
        if (existingOrders && Array.isArray(existingOrders)) {
            if (existingOrders.find(o => o && o.id === orderId)) {
                throw new Error(`Duplicate order ID: ${orderId}`);
            }
        }
        
        return true;
    }

    /**
     * Validate amount (positive, reasonable range)
     * @param {number|string} amount - Amount to validate
     * @throws {Error} if invalid
     * @returns {number} parsed amount
     */
    static validateAmount(amount) {
        const num = Number(amount);
        
        if (isNaN(num)) {
            throw new Error('Amount must be a valid number');
        }
        
        if (num <= 0) {
            throw new Error('Amount must be greater than 0');
        }
        
        if (num > 999999) {
            throw new Error('Amount exceeds maximum (999,999)');
        }
        
        return num;
    }

    /**
     * Validate account balance (sufficient funds)
     * @param {object} account - Account object with diamonds property
     * @param {number} requiredAmount - Amount to spend
     * @throws {Error} if insufficient balance
     */
    static validateAccountBalance(account, requiredAmount) {
        if (!account) {
            throw new Error('Account not found');
        }
        
        const current = Number(account.diamonds || 0);
        const required = Number(requiredAmount);
        
        if (isNaN(current)) {
            throw new Error('Account has invalid diamond balance');
        }
        
        if (isNaN(required)) {
            throw new Error('Required amount is not a valid number');
        }
        
        if (current < required) {
            throw new Error(`Insufficient balance: ${current} diamonds available, ${required} required`);
        }
        
        return true;
    }

    /**
     * Validate setting value (type checking + constraints)
     * @param {string} key - Setting key
     * @param {any} value - Setting value to validate
     * @throws {Error} if invalid
     */
    static validateSettingValue(key, value) {
        const validSettings = {
            'currency': { type: 'string', maxLength: 10 },
            'prefix': { type: 'string', maxLength: 50 },
            'logo': { type: 'string', maxLength: 500 },
            'footer': { type: 'string', maxLength: 500 },
            'receipt_template_a_id': { type: 'string', maxLength: 1000 },
            'receipt_template_a_en': { type: 'string', maxLength: 1000 },
            'receipt_template_b_id': { type: 'string', maxLength: 1000 },
            'receipt_template_b_en': { type: 'string', maxLength: 1000 },
            'products': { type: 'array' },
            'logGroupId': { type: 'string', maxLength: 100 },
            'price_targets': { type: 'object' }
        };
        
        const rules = validSettings[key];
        if (!rules) {
            throw new Error(`Unknown setting: ${key}`);
        }
        
        if (typeof value !== rules.type) {
            throw new Error(`Setting "${key}" must be ${rules.type}, got ${typeof value}`);
        }
        
        if (rules.maxLength && typeof value === 'string' && value.length > rules.maxLength) {
            throw new Error(`Setting "${key}" exceeds maximum length (${rules.maxLength} chars)`);
        }
        
        return true;
    }

    /**
     * Validate order status (enum check)
     * @param {string} status - Status value
     * @throws {Error} if invalid
     */
    static validateOrderStatus(status) {
        const validStatuses = ['PENDING', 'COMPLETED', 'FAILED', 'PROCESSING', 'DELAYED', 'CANCELLED'];
        
        if (!status || typeof status !== 'string') {
            throw new Error('Status must be a non-empty string');
        }
        
        const upperStatus = status.toUpperCase();
        if (!validStatuses.includes(upperStatus)) {
            throw new Error(`Invalid status: ${status}. Must be one of: ${validStatuses.join(', ')}`);
        }
        
        return true;
    }

    /**
     * Validate diamonds amount (whole number, non-negative)
     * @param {number|string} amount - Diamonds amount
     * @throws {Error} if invalid
     * @returns {number} parsed diamonds
     */
    static validateDiamonds(amount) {
        const num = Number(amount);
        
        if (!Number.isInteger(num)) {
            throw new Error('Diamonds must be a whole number');
        }
        
        if (num < 0) {
            throw new Error('Diamonds cannot be negative');
        }
        
        if (num > 999999999) {
            throw new Error('Diamonds amount too large (max 999,999,999)');
        }
        
        return num;
    }

    /**
     * Validate buyer name
     * @param {string} name - Buyer name
     * @throws {Error} if invalid
     */
    static validateBuyerName(name) {
        if (!name || typeof name !== 'string') {
            throw new Error('Buyer name is required');
        }
        
        if (name.trim().length === 0) {
            throw new Error('Buyer name cannot be empty');
        }
        
        if (name.length > 100) {
            throw new Error('Buyer name too long (max 100 characters)');
        }
        
        return true;
    }

    /**
     * Validate item name
     * @param {string} name - Item name
     * @throws {Error} if invalid
     */
    static validateItemName(name) {
        if (!name || typeof name !== 'string') {
            throw new Error('Item name is required');
        }
        
        if (name.trim().length === 0) {
            throw new Error('Item name cannot be empty');
        }
        
        if (name.length > 200) {
            throw new Error('Item name too long (max 200 characters)');
        }
        
        return true;
    }

    /**
     * Validate complete order data
     * @param {object} orderData - Full order object to validate
     * @param {array} existingOrders - Existing orders for duplicate check
     * @throws {Error} if any field invalid
     */
    static validateOrderData(orderData, existingOrders = []) {
        if (!orderData || typeof orderData !== 'object') {
            throw new Error('Order data must be an object');
        }

        // Validate each required field
        this.validateOrderId(orderData.id, existingOrders);
        this.validateAmount(orderData.amount);
        this.validateDiamonds(orderData.diamonds);
        this.validateBuyerName(orderData.buyerName || orderData.buyer_name);
        this.validateItemName(orderData.itemName || orderData.item_name);
        
        if (orderData.status) {
            this.validateOrderStatus(orderData.status);
        }
        
        return true;
    }

    /**
     * Validate account data
     * @param {object} account - Account object
     * @throws {Error} if invalid
     */
    static validateAccount(account) {
        if (!account || typeof account !== 'object') {
            throw new Error('Account must be an object');
        }

        if (!account.id || typeof account.id !== 'string') {
            throw new Error('Account ID is required and must be a string');
        }

        return true;
    }
}

module.exports = Validators;
