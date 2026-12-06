const indicators = require('./indicators');
const config = require('./config');

let lastSignal = 'WAIT';
let signalStrength = 0;
const SIGNAL_CONFIRMATION_BARS = 2;

function evaluateStrategy(candles) {
  const closePrices = candles.map(c => c.close);
  const highPrices = candles.map(c => c.high);
  const lowPrices = candles.map(c => c.low);
  const volumes = candles.map(c => c.volume);

  const currentPrice = closePrices[closePrices.length - 1];

  // 1. RSI (14) - Mean Reversion
  const rsi = indicators.calculateRSI(closePrices, config.rsiPeriod);
  const currentRSI = rsi[rsi.length - 1];
  const prevRSI = rsi[rsi.length - 2];

  // 2. MACD (12,26,9) - Trend & Momentum
  const { macdLine, signalLine, histogram } = indicators.calculateMACD(closePrices);
  const currentMACD = macdLine[macdLine.length - 1];
  const currentSignal = signalLine[signalLine.length - 1];
  const currentHist = histogram[histogram.length - 1];
  const prevHist = histogram[histogram.length - 2];
  const macdBullish = currentMACD > currentSignal;
  const macdCrossUp = macdLine[macdLine.length - 2] <= signalLine[signalLine.length - 2] && currentMACD > currentSignal;
  const macdCrossDown = macdLine[macdLine.length - 2] >= signalLine[signalLine.length - 2] && currentMACD < currentSignal;

  // 3. EMA Trend Filter (50, 200)
  const ema50 = indicators.calculateEMA(closePrices, 50);
  const ema200 = indicators.calculateEMA(closePrices, 200);
  const currentEMA50 = ema50[ema50.length - 1];
  const currentEMA200 = ema200[ema200.length - 1];
  const trendBullish = currentEMA50 > currentEMA200 && currentPrice > currentEMA50;
  const trendBearish = currentEMA50 < currentEMA200 && currentPrice < currentEMA50;

  // 4. Bollinger Bands - Volatility & Breakout
  const { upper, middle, lower } = indicators.calculateBollingerBands(closePrices, 20, 2);
  const bbUpper = upper[upper.length - 1];
  const bbLower = lower[lower.length - 1];
  const bbMiddle = middle[middle.length - 1];
  const bbWidth = (bbUpper - bbLower) / bbMiddle;
  const priceNearLower = currentPrice <= bbLower * 1.005;
  const priceNearUpper = currentPrice >= bbUpper * 0.995;

  // 5. Volume Analysis
  const avgVolume = volumes.slice(-20).reduce((a, b) => a + b, 0) / 20;
  const currentVolume = volumes[volumes.length - 1];
  const volumeSpike = currentVolume > avgVolume * 1.5;

  // 6. Stochastic RSI - Better timing
  const stochRSI = indicators.calculateStochRSI(closePrices, 14);
  const stochK = stochRSI.k[stochRSI.k.length - 1];
  const stochD = stochRSI.d[stochRSI.d.length - 1];
  const stochOversold = stochK < 20 && stochD < 20 && stochK > stochD;
  const stochOverbought = stochK > 80 && stochD > 80 && stochK < stochD;

  // 7. ADX - Trend Strength
  const adx = indicators.calculateADX(highPrices, lowPrices, closePrices, 14);
  const currentADX = adx[adx.length - 1];
  const strongTrend = currentADX > 25;

  // Logging
  console.log(`[STRAT] ${currentPrice.toFixed(2)} | RSI:${currentRSI?.toFixed(1)} | MACD:${currentMACD?.toFixed(1)} | EMA50/200:${trendBullish?'↑':trendBearish?'↓':'→'} | ADX:${currentADX?.toFixed(1)} | Vol:${volumeSpike?'↑':''} | Stoch:${stochK?.toFixed(0)}/${stochD?.toFixed(0)}`);

  if (currentRSI === null || currentMACD === null) return 'WAIT';

  // ===== STRATÉGIE HYBRIDE: TREND FOLLOWING + MEAN REVERSION =====
  
  let buyScore = 0;
  let sellScore = 0;

  // --- BUY CONDITIONS ---
  // Mean Reversion (RSI oversold + BB lower + Stoch oversold)
  if (currentRSI < config.rsiOversold) buyScore += 2;
  if (priceNearLower) buyScore += 1.5;
  if (stochOversold) buyScore += 1.5;
  if (prevRSI && currentRSI > prevRSI) buyScore += 0.5; // RSI turning up

  // Trend Following (MACD cross up + EMA bullish + Volume)
  if (macdCrossUp) buyScore += 2;
  if (macdBullish && currentHist > prevHist) buyScore += 1; // MACD accelerating
  if (trendBullish) buyScore += 1.5;
  if (volumeSpike && macdBullish) buyScore += 1;

  // Strong trend pullback buy
  if (trendBullish && currentRSI < 45 && currentRSI > 30 && macdBullish) buyScore += 1;

  // --- SELL CONDITIONS ---
  // Mean Reversion (RSI overbought + BB upper + Stoch overbought)
  if (currentRSI > config.rsiOverbought) sellScore += 2;
  if (priceNearUpper) sellScore += 1.5;
  if (stochOverbought) sellScore += 1.5;
  if (prevRSI && currentRSI < prevRSI) sellScore += 0.5; // RSI turning down

  // Trend Following (MACD cross down + EMA bearish + Volume)
  if (macdCrossDown) sellScore += 2;
  if (!macdBullish && currentHist < prevHist) sellScore += 1; // MACD decelerating
  if (trendBearish) sellScore += 1.5;
  if (volumeSpike && !macdBullish) sellScore += 1;

  // Strong trend rally sell
  if (trendBearish && currentRSI > 55 && currentRSI < 70 && !macdBullish) sellScore += 1;

  // ADX filter - avoid choppy markets
  if (currentADX < 20) {
    buyScore *= 0.5;
    sellScore *= 0.5;
  }

  // Require minimum score and confirmation
  const MIN_SCORE = 3.5;
  let signal = 'WAIT';

  if (buyScore >= MIN_SCORE && buyScore > sellScore * 1.2) {
    signal = 'BUY';
    signalStrength = buyScore;
  } else if (sellScore >= MIN_SCORE && sellScore > buyScore * 1.2) {
    signal = 'SELL';
    signalStrength = sellScore;
  }

  // Signal confirmation - require same signal for N bars
  if (signal !== 'WAIT') {
    if (signal === lastSignal) {
      signalStrength += 0.5;
    } else {
      signalStrength = Math.max(signalStrength, 1);
    }
    if (signalStrength < SIGNAL_CONFIRMATION_BARS) {
      signal = 'WAIT';
    }
  }

  lastSignal = signal;
  return signal;
}

module.exports = { evaluateStrategy };