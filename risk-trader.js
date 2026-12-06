class RiskManagedPaperTrader {
  constructor(initialUsdcCapital = 20, maxRiskPerTrade = 5) {
    this.usdcBalance = initialUsdcCapital; // Capital total en USDC (20 USDC)
    this.maxRiskPerTrade = maxRiskPerTrade; // Risque max par position (5 USDC)
    this.activePositions = {}; // Symbole -> { amount, entryPrice, riskAmount }
    this.tradesHistory = [];
  }

  executeMultiMarketTrade(symbol, action, price, rsi) {
    // Si ordre d'achat et pas déjà positionné sur cet actif
    if (action === 'BUY' && !this.activePositions[symbol] && this.usdcBalance >= 2) {
      // Allocation basée sur le risque max (5 USDC max engagés par trade)
      const allocatedUsdc = Math.min(this.usdcBalance, this.maxRiskPerTrade);
      this.usdcBalance -= allocatedUsdc;
      
      const assetAmount = allocatedUsdc / price;
      this.activePositions[symbol] = {
        amount: assetAmount,
        entryPrice: price,
        investedUsdc: allocatedUsdc
      };

      const trade = { symbol, type: 'BUY', price, amount: assetAmount, investedUsdc: allocatedUsdc, time: new Date() };
      this.tradesHistory.push(trade);
      return trade;
    } 
    // Si ordre de vente et position active -> sécurisation en USDC
    else if (action === 'SELL' && this.activePositions[symbol]) {
      const position = this.activePositions[symbol];
      const proceedsUsdc = position.amount * price;
      const profit = proceedsUsdc - position.investedUsdc;
      
      // Sécurisation complète du capital et des profits en USDC
      this.usdcBalance += proceedsUsdc;
      delete this.activePositions[symbol];

      const trade = { symbol, type: 'SELL', price, profit, securedUsdc: proceedsUsdc, time: new Date() };
      this.tradesHistory.push(trade);
      return trade;
    }

    return null;
  }

  getPortfolioStatus(currentPrices) {
    let lockedUsdc = 0;
    for (const [sym, pos] of Object.entries(this.activePositions)) {
      const currentPrice = currentPrices[sym] || pos.entryPrice;
      lockedUsdc += pos.amount * currentPrice;
    }

    const totalPortfolioValue = this.usdcBalance + lockedUsdc;
    return {
      usdcCash: this.usdcBalance.toFixed(2),
      lockedUsdc: lockedUsdc.toFixed(2),
      totalValue: totalPortfolioValue.toFixed(2),
      pnl: (totalPortfolioValue - 20).toFixed(2),
      positionsCount: Object.keys(this.activePositions).length
    };
  }
}

module.exports = RiskManagedPaperTrader;
