const ExchangeManager = require('./exchange');
const { evaluateStrategy } = require('./strategy');
const PaperTrader = require('./paper-trader');
const config = require('./config');
const { emitData } = require('./server');
const indicators = require('./indicators');

const exchange = new ExchangeManager();
const paperTrader = new PaperTrader();

async function runTradingBotLoop() {
  console.log(`=== Bot de Trading Démarré | Interface sur http://localhost:3000 ===\n`);

  setInterval(async () => {
    try {
      const candles = await exchange.fetchOHLCV();
      const currentPrice = candles[candles.length - 1].close;
      const action = evaluateStrategy(candles);
      
      const rsi = indicators.calculateRSI(candles.map(c => c.close), config.rsiPeriod);
      const currentRSI = rsi[rsi.length - 1];

      if (config.paperTrading) {
        const executedTrade = paperTrader.executeTrade(action, currentPrice);
        const status = paperTrader.getStatus(currentPrice);
        
        emitData({
            price: currentPrice,
            rsi: currentRSI ? currentRSI.toFixed(2) : 'N/A',
            pnl: status.pnl,
            action: action,
            trade: executedTrade
        });

        console.log(`[Statut] Prix: ${currentPrice.toFixed(2)} | Action: ${action} | PnL: ${status.pnl}$`);
      }
    } catch (error) {
      console.error('Erreur boucle trading:', error.message);
    }
  }, 5000); 
}

runTradingBotLoop();
