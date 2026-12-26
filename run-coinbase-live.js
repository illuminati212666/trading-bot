const CoinbaseLiveTrader = require('./coinbase-live');
const { evaluateStrategy } = require('./strategy');
const { emitData } = require('./server');
const { fetchAllMarkets, getMarketHealth } = require('./market-data');
const indicators = require('./indicators');
require('dotenv').config();

const trader = new CoinbaseLiveTrader();
const SYMBOLS = (process.env.SYMBOLS || 'BTC/USDC,ADA/USDC,ALGO/USDC').split(',').map(s => s.trim());
const BUDGET_USDC = parseFloat(process.env.INITIAL_BALANCE) || 10;
const RESERVE_USDC = parseFloat(process.env.RESERVE_USDC) || 0;
const RISK_PER_TRADE = parseFloat(process.env.RISK_PER_TRADE) || 3;
const MAX_POSITIONS = parseInt(process.env.MAX_POSITIONS) || 3;
const RSI_OVERSOLD = parseFloat(process.env.RSI_OVERSOLD) || 20;
const RSI_OVERBOUGHT = parseFloat(process.env.RSI_OVERBOUGHT) || 80;
const TRAILING_STOP_PCT = (parseFloat(process.env.TRAILING_STOP_PCT) || 1.5) / 100;
const TAKE_PROFIT_PCT = (parseFloat(process.env.TAKE_PROFIT_PERCENT) || 3.0) / 100;
const STOP_LOSS_PCT = (parseFloat(process.env.STOP_LOSS_PERCENT) || 1.5) / 100;
const QUANTUM_BOOST = parseFloat(process.env.QUANTUM_BOOST) || 1.2;

// Quantum-resistant cryptos (post-quantum cryptography focus)
const QUANTUM_CRYPTOS = new Set(['ADA', 'ALGO', 'ATOM', 'DOT', 'HBAR', 'NEAR', 'SOL', 'AVAX', 'MATIC', 'QANX', 'IOTA', 'XLM', 'XRP']);
const PRIORITY_WATCH = new Set(['BTC', 'ETH']); // Surveillance prioritaire

let portfolio = { USDC: BUDGET_USDC };
let positions = {}; // { symbol: { entryPrice, highestPrice, trailingStop, amount, side } }
let symbolData = {}; // Cache OHLCV per symbol

// Reconstruct positions from actual Coinbase balances
function syncPositionsFromBalance(balance) {
  const syncedPositions = {};
  for (const [asset, amount] of Object.entries(balance)) {
    if (asset === 'USDC' || asset === 'EUR') continue;
    const qty = parseFloat(amount) || 0;
    if (qty > 0) {
      const symbol = `${asset}/USDC`;
      syncedPositions[symbol] = {
        entryPrice: 0, // will be set on first analysis
        highestPrice: 0,
        trailingStop: 0,
        amount: qty,
        side: 'long',
        synced: true // flag to indicate this was synced from exchange
      };
    }
  }
  return syncedPositions;
}

function isQuantum(symbol) {
  const base = symbol.split('/')[0];
  return QUANTUM_CRYPTOS.has(base) || PRIORITY_WATCH.has(base);
}

function getQuantumMultiplier(symbol) {
  const base = symbol.split('/')[0];
  if (PRIORITY_WATCH.has(base)) return 1.0; // BTC/ETH standard
  if (QUANTUM_CRYPTOS.has(base)) return QUANTUM_BOOST; // Boost quantum
  return 0.8; // Autres
}

function analyzeSymbol(symbol, candles) {
  if (!candles || candles.length < 50) return { action: 'WAIT', score: 0, rsi: null };

  const closePrices = candles.map(c => c.close);
  const highPrices = candles.map(c => c.high);
  const lowPrices = candles.map(c => c.low);
  const volumes = candles.map(c => c.volume);
  const currentPrice = closePrices[closePrices.length - 1];

  const rsi = indicators.calculateRSI(closePrices, 14);
  const currentRSI = rsi[rsi.length - 1];
  const prevRSI = rsi[rsi.length - 2];

  const { macdLine, signalLine, histogram } = indicators.calculateMACD(closePrices);
  const currentMACD = macdLine[macdLine.length - 1];
  const currentSignal = signalLine[signalLine.length - 1];
  const currentHist = histogram[histogram.length - 1];
  const prevHist = histogram[histogram.length - 2];
  const macdBullish = currentMACD > currentSignal;
  const macdCrossUp = macdLine[macdLine.length - 2] <= signalLine[signalLine.length - 2] && currentMACD > currentSignal;

  const ema50 = indicators.calculateEMA(closePrices, 50);
  const ema200 = indicators.calculateEMA(closePrices, 200);
  const trendBullish = ema50[ema50.length - 1] > ema200[ema200.length - 1] && currentPrice > ema50[ema50.length - 1];

  const { upper, lower } = indicators.calculateBollingerBands(closePrices, 20, 2);
  const bbUpper = upper[upper.length - 1];
  const bbLower = lower[lower.length - 1];
  const priceNearLower = currentPrice <= bbLower * 1.005;

  const avgVolume = volumes.slice(-20).reduce((a, b) => a + b, 0) / 20;
  const volumeSpike = volumes[volumes.length - 1] > avgVolume * 1.5;

  const stochRSI = indicators.calculateStochRSI(closePrices, 14);
  const stochK = stochRSI.k[stochRSI.k.length - 1];
  const stochD = stochRSI.d[stochRSI.d.length - 1];
  const stochOversold = stochK < 20 && stochD < 20 && stochK > stochD;

  const quantumMult = getQuantumMultiplier(symbol);
  const isBTC = symbol.startsWith('BTC');

  let buyScore = 0, sellScore = 0;

  // Base strategy
  if (currentRSI < RSI_OVERSOLD) buyScore += 2 * quantumMult;
  if (priceNearLower) buyScore += 1.5 * quantumMult;
  if (stochOversold) buyScore += 1.5 * quantumMult;
  if (prevRSI && currentRSI > prevRSI) buyScore += 0.5;

  if (macdCrossUp) buyScore += 2 * quantumMult;
  if (macdBullish && currentHist > prevHist) buyScore += 1;
  if (trendBullish) buyScore += 1.5 * quantumMult;
  if (volumeSpike && macdBullish) buyScore += 1;

  // BTC special: trend following priority
  if (isBTC && trendBullish && currentRSI < 60 && macdBullish) buyScore += 2;

  // Quantum cryptos: momentum boost
  if (!isBTC && QUANTUM_CRYPTOS.has(symbol.split('/')[0]) && trendBullish && macdBullish) buyScore += 1;

  // SELL conditions
  if (currentRSI > RSI_OVERBOUGHT) sellScore += 2;
  if (currentPrice >= bbUpper * 0.995) sellScore += 1.5;
  if (stochK > 80 && stochD > 80 && stochK < stochD) sellScore += 1.5;
  if (!macdBullish && currentHist < prevHist) sellScore += 1;
  if (!trendBullish) sellScore += 1.5;

  const MIN_SCORE = 3.0;
  let action = 'WAIT';
  if (buyScore >= MIN_SCORE && buyScore > sellScore * 1.1) action = 'BUY';
  else if (sellScore >= MIN_SCORE && sellScore > buyScore * 1.1) action = 'SELL';

  return { action, score: Math.max(buyScore, sellScore), rsi: currentRSI, price: currentPrice, trendBullish, macdBullish, volumeSpike };
}

async function startMultiMarketLiveLoop() {
  emitData({
    status: 'starting',
    healthy: false,
    live: false,
    error: 'En attente de données du bot',
    markets: {},
    positions: {}
  });
  console.log(`=== BOT COINBASE LIVE - QUANTUM FOCUS + BTC WATCH ===`);
  console.log(`Symboles: ${SYMBOLS.join(', ')}`);
  console.log(`Budget: ${BUDGET_USDC} USDC | Risque/trade: ${RISK_PER_TRADE} USDC | Max positions: ${MAX_POSITIONS}`);
  console.log(`Quantum Boost: ${QUANTUM_BOOST}x | RSI(${RSI_OVERSOLD}/${RSI_OVERBOUGHT}) | TS ${TRAILING_STOP_PCT*100}% | TP ${TAKE_PROFIT_PCT*100}% | SL ${STOP_LOSS_PCT*100}%`);
  console.log(`Mode: ${trader.paperTrading ? 'SIMULATION' : 'RÉEL (Live Trading)'}\n`);

  if (!trader.paperTrading) {
    const balance = await trader.fetchBalance();
    portfolio = { ...balance, USDC: Number(balance.USDC) || 0 };
    console.log(`Solde Coinbase:`, portfolio);
    // Sync positions from actual exchange balances
    const syncedPositions = syncPositionsFromBalance(balance);
    Object.assign(positions, syncedPositions);
    console.log(`Positions synchronisées:`, Object.keys(syncedPositions).join(', ') || 'aucune');
  }

  setInterval(async () => {
    try {
      const { markets, errors } = await fetchAllMarkets(trader.exchange, SYMBOLS);
      const marketHealth = getMarketHealth(markets, errors);
      if (Object.keys(markets).length === 0) {
        emitData({
          ...marketHealth,
          live: false,
          markets: {},
          positions: {}
        });
        return;
      }
      const analyses = {};
      let totalValue = portfolio.USDC || 0;
      let activePositions = 0;

      // Analyser chaque symbole
      for (const [symbol, candles] of Object.entries(markets)) {
        const analysis = analyzeSymbol(symbol, candles);
        analyses[symbol] = analysis;
        symbolData[symbol] = candles;

        const currentPrice = analysis.price;
        const pos = positions[symbol];

        // Valorisation position existante
        if (pos && pos.amount > 0) {
          // Set entryPrice for synced positions on first analysis
          if (pos.synced && pos.entryPrice === 0) {
            pos.entryPrice = currentPrice;
            pos.highestPrice = currentPrice;
            pos.trailingStop = currentPrice * (1 - TRAILING_STOP_PCT);
            pos.synced = false; // clear flag after init
            console.log(`[SYNC] ${symbol}: entryPrice set to ${currentPrice}$, amount: ${pos.amount}`);
          }
          totalValue += pos.amount * currentPrice;
          activePositions++;
        }
      }

      // Gérer positions existantes (SELL logic)
      for (const [symbol, pos] of Object.entries(positions)) {
        if (!pos || pos.amount <= 0) continue;

        const analysis = analyses[symbol];
        if (!analysis) continue;

        const currentPrice = analysis.price;
        if (currentPrice > pos.highestPrice) {
          pos.highestPrice = currentPrice;
          pos.trailingStop = pos.highestPrice * (1 - TRAILING_STOP_PCT);
        }

        const tpPrice = pos.entryPrice * (1 + TAKE_PROFIT_PCT);
        const slPrice = pos.entryPrice * (1 - STOP_LOSS_PCT);
        const shouldSellTP = currentPrice >= tpPrice;
        const shouldSellTS = currentPrice <= pos.trailingStop;
        const shouldSellSL = currentPrice <= slPrice;
        const shouldSellRSI = analysis.action === 'SELL' && analysis.rsi > RSI_OVERBOUGHT;

        if (shouldSellTP || shouldSellTS || shouldSellSL || shouldSellRSI) {
          const reason = shouldSellTP ? 'TP' : (shouldSellTS ? 'TS' : (shouldSellSL ? 'SL' : 'RSI'));
          const result = await trader.executeRealOrder(symbol, 'sell', pos.amount, currentPrice);
          if (result.success) {
            const proceeds = pos.amount * currentPrice;
            portfolio.USDC = (portfolio.USDC || 0) + proceeds;
            const pnl = proceeds - (pos.entryPrice * pos.amount);
            console.log(`✅ VENTE ${symbol} (${reason}): ${pos.amount.toFixed(6)} @ ${currentPrice}$ = ${proceeds.toFixed(2)} USDC (PnL: ${pnl >= 0 ? '+' : ''}${pnl.toFixed(2)})`);
            positions[symbol] = { ...pos, amount: 0 };
            activePositions--;
          }
        }
      }

      // Ouvrir nouvelles positions (BUY logic) - Priorité: BTC > Quantum > Autres
      const sortedSymbols = [...SYMBOLS].sort((a, b) => {
        const aQuantum = isQuantum(a), bQuantum = isQuantum(b);
        const aBTC = a.startsWith('BTC'), bBTC = b.startsWith('BTC');
        if (aBTC && !bBTC) return -1;
        if (!aBTC && bBTC) return 1;
        if (aQuantum && !bQuantum) return -1;
        if (!aQuantum && bQuantum) return 1;
        return 0;
      });

      for (const symbol of sortedSymbols) {
        if (activePositions >= MAX_POSITIONS) break;
        if (positions[symbol]?.amount > 0) continue;

        const analysis = analyses[symbol];
        if (!analysis || analysis.action !== 'BUY') continue;

        const currentPrice = analysis.price;
        const availableUSDC = Math.max(0, (portfolio.USDC || 0) - RESERVE_USDC);
        if (availableUSDC < RISK_PER_TRADE) continue;

        const amountUsdc = Math.min(availableUSDC, RISK_PER_TRADE);
        const amountAsset = amountUsdc / currentPrice;

        // Pour Coinbase Advanced: market buy utilise le coût en USDC (quote currency)
        const result = await trader.executeRealOrder(symbol, 'buy', amountUsdc, currentPrice);
        if (result.success) {
          portfolio.USDC -= amountUsdc;
          positions[symbol] = {
            entryPrice: currentPrice,
            highestPrice: currentPrice,
            trailingStop: currentPrice * (1 - TRAILING_STOP_PCT),
            amount: amountAsset,
            side: 'long'
          };
          activePositions++;
          console.log(`✅ ACHAT ${symbol}: ${amountAsset.toFixed(6)} @ ${currentPrice}$ (${amountUsdc} USDC) | TS: ${(currentPrice*(1-TRAILING_STOP_PCT)).toFixed(2)} | TP: ${(currentPrice*(1+TAKE_PROFIT_PCT)).toFixed(2)}`);
        }
      }

      // Portfolio total
      let totalPortfolioValue = portfolio.USDC || 0;
      for (const [symbol, pos] of Object.entries(positions)) {
        if (pos.amount > 0) {
          const analysis = analyses[symbol];
          if (analysis) totalPortfolioValue += pos.amount * analysis.price;
        }
      }
      const pnl = totalPortfolioValue - BUDGET_USDC;
      const pnlPct = ((totalPortfolioValue - BUDGET_USDC) / BUDGET_USDC * 100).toFixed(2);

      // Dashboard data
      const dashboardData = {
        price: analyses['BTC/USDC']?.price?.toFixed(2) || 'N/A',
        rsi: analyses['BTC/USDC']?.rsi?.toFixed(2) || 'N/A',
        action: 'MULTI',
        ...marketHealth,
        portfolio: {
          usdc: (portfolio.USDC || 0).toFixed(2),
          total: totalPortfolioValue.toFixed(2),
          pnl: pnl.toFixed(2),
          pnlPct: pnlPct + '%',
          activePositions,
          maxPositions: MAX_POSITIONS
        },
        positions: {},
        markets: {},
        live: !trader.paperTrading
      };

      for (const symbol of SYMBOLS) {
        const a = analyses[symbol];
        const p = positions[symbol];
        if (a) {
          dashboardData.markets[symbol] = {
            price: a.price.toFixed(2),
            rsi: a.rsi?.toFixed(1) || 'N/A',
            action: a.action,
            score: a.score.toFixed(1),
            trend: a.trendBullish ? '↑' : '↓',
            quantum: isQuantum(symbol) ? '⚛' : '',
            btc: symbol.startsWith('BTC') ? '₿' : ''
          };
        }
        if (p && p.amount > 0) {
          dashboardData.positions[symbol] = {
            entry: p.entryPrice.toFixed(2),
            amount: p.amount.toFixed(6),
            ts: p.trailingStop.toFixed(2),
            tp: (p.entryPrice * (1 + TAKE_PROFIT_PCT)).toFixed(2),
            sl: (p.entryPrice * (1 - STOP_LOSS_PCT)).toFixed(2),
            current: a ? a.price.toFixed(2) : p.entryPrice.toFixed(2),
            unrealized: a ? ((a.price - p.entryPrice) * p.amount).toFixed(2) : '0.00'
          };
        }
      }

      emitData(dashboardData);

      // Log résumé
      const btcAction = analyses['BTC/USDC']?.action || 'WAIT';
      const btcRsi = analyses['BTC/USDC']?.rsi?.toFixed(1) || 'N/A';
      console.log(`[${new Date().toLocaleTimeString()}] ₿ BTC: ${analyses['BTC/USDC']?.price?.toFixed(0) || 'N/A'}$ | RSI: ${btcRsi} | ${btcAction} | Portfolio: ${totalPortfolioValue.toFixed(2)} (${pnlPct}%) | Positions: ${activePositions}/${MAX_POSITIONS}`);

      // Log top opportunities
      const opportunities = Object.entries(analyses)
        .filter(([_, a]) => a.action === 'BUY' && !positions[_]?.amount)
        .sort((a, b) => b[1].score - a[1].score)
        .slice(0, 3);
      if (opportunities.length) {
        console.log(`   🎯 Top: ${opportunities.map(([s, a]) => `${s}(${a.rsi.toFixed(0)}/${a.score.toFixed(1)})${isQuantum(s)?'⚛':''}`).join(' | ')}`);
      }

    } catch (error) {
      const message = error && error.message ? error.message : String(error);
      console.error('Erreur boucle multi:', message);
      emitData({
        status: 'error',
        healthy: false,
        live: false,
        error: message,
        markets: {},
        positions: {}
      });
    }
  }, 10000);
}

startMultiMarketLiveLoop().catch(error => {
  const detail = error && error.message ? error.message : String(error);
  const message = `Démarrage impossible : ${detail}`;
  console.error(message);
  emitData({
    status: 'error',
    healthy: false,
    live: false,
    error: message,
    markets: {},
    positions: {}
  });
});