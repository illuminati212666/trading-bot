const ccxt = require('ccxt');
const config = require('./config');

class ExchangeManager {
  constructor() {
    this.exchange = new ccxt.coinbase({
      apiKey: config.apiKey,
      secret: config.apiSecret,
      enableRateLimit: true,
    });
    this.paperTrading = config.paperTrading;
  }

  /**
   * Récupère les données de bougies (OHLCV) pour un symbole et une unité de temps
   * @param {string} symbol Ex: 'BTC/USDT'
   * @param {string} timeframe Ex: '1m', '5m'
   * @param {number} limit Nombre de bougies à récupérer
   */
  async fetchOHLCV(symbol = config.symbol, timeframe = config.timeframe, limit = 100) {
    try {
      // Coinbase supporte les paires comme BTC/USD, BTC/USDT, etc.
      const ohlcv = await this.exchange.fetchOHLCV(symbol, timeframe, undefined, limit);
      return ohlcv.map(candle => ({
        timestamp: candle[0],
        open: candle[1],
        high: candle[2],
        low: candle[3],
        close: candle[4],
        volume: candle[5],
      }));
    } catch (error) {
      console.warn(`[Exchange Warning] Échec de la récupération des données directes (${error.message}). Mode repli actif.`);
      return this.generateMockOHLCV(limit);
    }
  }

  /**
   * Récupère le prix actuel du marché
   * @param {string} symbol 
   */
  async fetchTicker(symbol = config.symbol) {
    try {
      const ticker = await this.exchange.fetchTicker(symbol);
      return ticker.last;
    } catch (error) {
      // Si la connexion API échoue ou est hors ligne, simulation d'un prix fictif
      const mockPrices = await this.fetchOHLCV(symbol, config.timeframe, 1);
      return mockPrices[mockPrices.length - 1].close;
    }
  }

  /**
   * Génère des données de bougies simulées (Mock) au besoin pour tests hors-ligne
   */
  generateMockOHLCV(limit = 100) {
    const candles = [];
    let basePrice = 95000 + Math.random() * 500;
    const now = Date.now();

    for (let i = limit - 1; i >= 0; i--) {
      const timestamp = now - i * 60000;
      const change = (Math.random() - 0.49) * 200;
      const close = Math.max(1000, basePrice + change);
      const high = Math.max(basePrice, close) + Math.random() * 50;
      const low = Math.min(basePrice, close) - Math.random() * 50;
      const open = basePrice;
      const volume = Math.random() * 5 + 0.1;

      candles.push({ timestamp, open, high, low, close, volume });
      basePrice = close;
    }
    return candles;
  }
}

module.exports = ExchangeManager;
