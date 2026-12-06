const MultiMarketExchangeManager = require('./multi-market-exchange');
const { evaluateStrategy } = require('./strategy');
const RiskManagedPaperTrader = require('./risk-trader');
const { emitData } = require('./server');
const indicators = require('./indicators');

const exchange = new MultiMarketExchangeManager();
const trader = new RiskManagedPaperTrader(20, 5); // 20 USDC au total, 5 USDC max par trade

async function startMultiMarketLoop() {
  console.log(`=== Bot Multi-Marchés Lancé | Capital: 20 USDC | Risque max: 5 USDC/trade ===\n`);

  setInterval(async () => {
    const marketAnalysis = {};
    const currentPrices = {};

    for (const symbol of exchange.symbols) {
      try {
        const candles = await exchange.fetchOHLCVForSymbol(symbol);
        const lastCandle = candles[candles.length - 1];
        currentPrices[symbol] = lastCandle.close;

        const action = evaluateStrategy(candles);
        const rsi = indicators.calculateRSI(candles.map(c => c.close));
        const currentRSI = rsi[rsi.length - 1];

        // Exécution avec gestion des risques et sécurisation USDC
        const trade = trader.executeMultiMarketTrade(symbol, action, lastCandle.close, currentRSI);

        marketAnalysis[symbol] = {
          price: lastCandle.close.toFixed(symbol.includes('EUR') ? 4 : 2),
          rsi: currentRSI ? currentRSI.toFixed(1) : 'N/A',
          action: action,
          hasPosition: !!trader.activePositions[symbol]
        };

        if (trade) {
          console.log(`[TRADE] ${trade.type} sur ${symbol} au prix de ${trade.price} USDC | Montant: ${trade.investedUsdc || trade.securedUsdc} USDC`);
        }
      } catch (err) {
        console.error(`Erreur analyse ${symbol}:`, err.message);
      }
    }

    const portfolio = trader.getPortfolioStatus(currentPrices);

    // Émission complète des données vers le Dashboard Pro
    emitData({
      portfolio,
      marketAnalysis,
      activePositions: trader.activePositions,
      trades: trader.tradesHistory.slice(-10) // 10 derniers trades
    });

  }, 4000); // Analyse toutes les 4 secondes
}

startMultiMarketLoop();
