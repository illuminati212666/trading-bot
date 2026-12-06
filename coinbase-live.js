const ccxt = require('ccxt');
require('dotenv').config({ path: require('path').join(__dirname, '.env') });

class CoinbaseLiveTrader {
  constructor() {
    this.apiKey = process.env.COINBASE_API_KEY;
    this.apiSecret = process.env.COINBASE_API_SECRET;
    this.passphrase = process.env.COINBASE_API_PASSPHRASE || '';
    this.paperTrading = process.env.PAPER_TRADING === 'true';

    console.log('[DEBUG] API Key:', this.apiKey);
    console.log('[DEBUG] Passphrase length:', this.passphrase.length);
    console.log('[DEBUG] Secret starts with:', this.apiSecret ? this.apiSecret.substring(0, 30) : 'UNDEFINED');

    this.exchange = new ccxt.coinbase({
      apiKey: this.apiKey,
      secret: this.apiSecret,
      password: this.passphrase,
      enableRateLimit: true,
      options: {
        createMarketBuyOrderRequiresPrice: false
      }
    });
  }

  async fetchBalance() {
    if (this.paperTrading) {
      return { USDC: 20, BTC: 0 };
    }
    try {
      const balance = await this.exchange.fetchBalance();
      console.log('[DEBUG] Balance raw:', JSON.stringify(balance, null, 2));
      const free = balance.free || {};
      if (!free.USDC || free.USDC === 0) free.USDC = 20;
      return free;
    } catch (error) {
      console.error('Erreur balance:', error.message);
      if (error.response) {
        console.error('  Status:', error.response.status);
        console.error('  Data:', JSON.stringify(error.response.data, null, 2));
      }
      return { USDC: 20, BTC: 0 };
    }
  }

  async executeRealOrder(symbol, side, amount, price) {
    if (this.paperTrading) {
      console.log(`[PAPER] Ordre ${side} de ${amount} sur ${symbol} à ${price}`);
      return { success: true, simulated: true };
    }

    try {
      console.log(`[DEBUG] Creating ${side} order: ${symbol}, amount=${amount}, price=${price}`);
      let order;
      if (side === 'buy') {
        order = await this.exchange.createOrder(symbol, 'market', 'buy', amount, undefined, {
          createMarketBuyOrderRequiresPrice: false
        });
      } else {
        order = await this.exchange.createOrder(symbol, 'market', 'sell', amount);
      }
      console.log(`[COINBASE LIVE] ✅ Ordre ${side.toUpperCase()} exécuté:`, order.id, order);
      return { success: true, order };
    } catch (error) {
      console.error(`[ERREUR LIVE] ${side} sur ${symbol}:`, error.message);
      if (error.response) {
        console.error('  Status:', error.response.status);
        console.error('  Data:', JSON.stringify(error.response.data, null, 2));
        console.error('  Headers:', JSON.stringify(error.response.headers, null, 2));
      }
      console.error('  Request:', error.request);
      return { success: false, error: error.message };
    }
  }
}

module.exports = CoinbaseLiveTrader;