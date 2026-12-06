const config = require('./config');

class PaperTrader {
  constructor(initialBalance = config.initialBalance) {
    this.balance = initialBalance; // ex: USDT
    this.cryptoBalance = 0; // ex: BTC
    this.entryPrice = 0;
    this.tradesHistory = [];
  }

  /**
   * Exécute un ordre simulé (Paper Trading)
   * @type { 'BUY' | 'SELL' }
   * @param {number} price 
   */
  executeTrade(action, price) {
    if (action === 'BUY' && this.balance > 10) {
      // Acheter pour la totalité du solde disponible
      const amountToInvest = this.balance * 0.99; // 1% de frais simulés
      this.cryptoBalance = amountToInvest / price;
      this.balance = 0;
      this.entryPrice = price;
      
      const trade = { type: 'BUY', price, amount: this.cryptoBalance, time: new Date() };
      this.tradesHistory.push(trade);
      console.log(`[PAPER TRADING] ACHAT de ${this.cryptoBalance.toFixed(4)} BTC au prix de ${price.toFixed(2)} $`);
      return trade;

    } else if (action === 'SELL' && this.cryptoBalance > 0) {
      // Vendre toute la crypto détenue
      const proceeds = this.cryptoBalance * price * 0.99; // 1% de frais simulés
      const profit = proceeds - (this.cryptoBalance * this.entryPrice);
      
      console.log(`[PAPER TRADING] VENTE de ${this.cryptoBalance.toFixed(4)} BTC au prix de ${price.toFixed(2)} $ | Profit: ${profit >= 0 ? '+' : ''}${profit.toFixed(2)} $`);
      
      this.balance = proceeds;
      this.cryptoBalance = 0;
      
      const trade = { type: 'SELL', price, profit, time: new Date() };
      this.tradesHistory.push(trade);
      this.entryPrice = 0;
      return trade;
    }
    
    return null;
  }

  getStatus(currentPrice) {
    const portfolioValue = this.balance + (this.cryptoBalance * currentPrice);
    return {
      cash: this.balance.toFixed(2),
      crypto: this.cryptoBalance.toFixed(4),
      totalValue: portfolioValue.toFixed(2),
      pnl: (portfolioValue - config.initialBalance).toFixed(2)
    };
  }
}

module.exports = PaperTrader;
