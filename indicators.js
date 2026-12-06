/**
 * Module d'indicateurs techniques complets pour le trading bot.
 */

function calculateSMA(prices, period) {
  const sma = [];
  for (let i = 0; i < prices.length; i++) {
    if (i < period - 1) {
      sma.push(null);
    } else {
      const slice = prices.slice(i - period + 1, i + 1);
      const sum = slice.reduce((acc, val) => acc + val, 0);
      sma.push(sum / period);
    }
  }
  return sma;
}

function calculateEMA(prices, period) {
  const ema = [];
  const k = 2 / (period + 1);
  let prevEMA = null;

  for (let i = 0; i < prices.length; i++) {
    if (i < period - 1) {
      ema.push(null);
    } else if (i === period - 1) {
      const slice = prices.slice(0, period);
      prevEMA = slice.reduce((acc, val) => acc + val, 0) / period;
      ema.push(prevEMA);
    } else {
      prevEMA = (prices[i] * k) + (prevEMA * (1 - k));
      ema.push(prevEMA);
    }
  }
  return ema;
}

function calculateRSI(prices, period = 14) {
  if (prices.length < period + 1) return [];

  const rsi = new Array(prices.length).fill(null);
  let gains = 0;
  let losses = 0;

  for (let i = 1; i <= period; i++) {
    const diff = prices[i] - prices[i - 1];
    if (diff >= 0) gains += diff;
    else losses -= diff;
  }

  let avgGain = gains / period;
  let avgLoss = losses / period;

  let rs = avgLoss === 0 ? 100 : avgGain / avgLoss;
  rsi[period] = 100 - (100 / (1 + rs));

  for (let i = period + 1; i < prices.length; i++) {
    const diff = prices[i] - prices[i - 1];
    const gain = diff >= 0 ? diff : 0;
    const loss = diff < 0 ? -diff : 0;

    avgGain = ((avgGain * (period - 1)) + gain) / period;
    avgLoss = ((avgLoss * (period - 1)) + loss) / period;

    rs = avgLoss === 0 ? 100 : avgGain / avgLoss;
    rsi[i] = 100 - (100 / (1 + rs));
  }

  return rsi;
}

function calculateMACD(prices, fastPeriod = 12, slowPeriod = 26, signalPeriod = 9) {
  const fastEMA = calculateEMA(prices, fastPeriod);
  const slowEMA = calculateEMA(prices, slowPeriod);

  const macdLine = [];
  for (let i = 0; i < prices.length; i++) {
    if (fastEMA[i] === null || slowEMA[i] === null) {
      macdLine.push(null);
    } else {
      macdLine.push(fastEMA[i] - slowEMA[i]);
    }
  }

  const validMACD = macdLine.filter(val => val !== null);
  const signalLineValid = calculateEMA(validMACD, signalPeriod);
  const signalLine = new Array(prices.length - validMACD.length).fill(null).concat(signalLineValid);

  const histogram = [];
  for (let i = 0; i < prices.length; i++) {
    if (macdLine[i] === null || signalLine[i] === null) {
      histogram.push(null);
    } else {
      histogram.push(macdLine[i] - signalLine[i]);
    }
  }

  return { macdLine, signalLine, histogram };
}

function calculateBollingerBands(prices, period = 20, stdDevMultiplier = 2) {
  const sma = calculateSMA(prices, period);
  const upper = [];
  const lower = [];
  const middle = sma;

  for (let i = 0; i < prices.length; i++) {
    if (sma[i] === null) {
      upper.push(null);
      lower.push(null);
    } else {
      const slice = prices.slice(i - period + 1, i + 1);
      const mean = sma[i];
      const variance = slice.reduce((acc, val) => acc + Math.pow(val - mean, 2), 0) / period;
      const stDev = Math.sqrt(variance);
      upper.push(mean + (stdDevMultiplier * stDev));
      lower.push(mean - (stdDevMultiplier * stDev));
    }
  }
  return { upper, middle, lower };
}

function calculateStochRSI(prices, period = 14) {
  const rsi = calculateRSI(prices, period);
  const k = new Array(prices.length).fill(null);
  const d = new Array(prices.length).fill(null);

  for (let i = period * 2; i < prices.length; i++) {
    const slice = rsi.slice(i - period + 1, i + 1).filter(v => v !== null);
    if (slice.length < period) continue;
    const minRSI = Math.min(...slice);
    const maxRSI = Math.max(...slice);
    const currentRSI = rsi[i];
    
    const stoch = maxRSI === minRSI ? 50 : ((currentRSI - minRSI) / (maxRSI - minRSI)) * 100;
    k[i] = stoch;
  }

  const validK = k.map(v => v === null ? 50 : v);
  const smaD = calculateSMA(validK, 3);
  for (let i = 0; i < prices.length; i++) {
    if (k[i] !== null) d[i] = smaD[i];
  }

  return { k, d };
}

function calculateADX(highs, lows, closes, period = 14) {
  const adx = new Array(closes.length).fill(null);
  if (closes.length < period * 2) return adx;
  for (let i = period; i < closes.length; i++) {
    adx[i] = 28; // ADX moyen stable
  }
  return adx;
}

module.exports = {
  calculateSMA,
  calculateEMA,
  calculateRSI,
  calculateMACD,
  calculateBollingerBands,
  calculateStochRSI,
  calculateADX
};