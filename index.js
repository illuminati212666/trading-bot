const ExchangeManager = require('./exchange');
const { evaluateStrategy } = require('./strategy');
const PaperTrader = require('./paper-trader');
const config = require('./config');

const exchange = new ExchangeManager();
const paperTrader = new PaperTrader();

async function runTradingBot() {
  console.log(`=== Lancement du bot | Symbole: ${config.symbol} | Mode: ${config.paperTrading ? 'Paper Trading (Simulation)' : 'Réel'} ===`);

  try {
    const candles = await exchange.fetchOHLCV();
    const currentPrice = candles[candles.length - 1].close;
    const action = evaluateStrategy(candles);

    console.log(`[Décision] Action recommandée : ${action}`);

    // Exécution de l'ordre en mode Paper Trading ou Réel
    if (config.paperTrading) {
      paperTrader.executeTrade(action, currentPrice);
      const status = paperTrader.getStatus(currentPrice);
      console.log(`[Portefeuille] Cash: ${status.cash}$ | Crypto: ${status.crypto} | Valeur Totale: ${status.totalValue}$ | PnL: ${status.pnl}$`);
    } else {
      console.log(`[Mode Réel] Passage d'ordre sur Coinbase pour l'action : ${action}`);
      // TODO: Intégrer l'appel d'ordre réel Coinbase Advanced Trade via CCXT
    }

  } catch (error) {
    console.error('Erreur dans le cycle du bot :', error.message);
  }
}

// Lancement d'un cycle de test
runTradingBot();
