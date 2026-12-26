const test = require('node:test');
const assert = require('node:assert/strict');
const { fetchAllMarkets, getMarketHealth } = require('../market-data');

const candles = Array.from({ length: 50 }, (_, index) => [
  index, 100, 101, 99, 100, 10
]);

test('reports unavailable health when every market fetch fails', async () => {
  const loggedErrors = [];
  const exchange = {
    async fetchOHLCV(symbol) {
      throw new Error(`${symbol} unavailable`);
    }
  };
  const result = await fetchAllMarkets(exchange, ['BTC/USDC'], {
    error: (...args) => loggedErrors.push(args)
  });

  assert.deepEqual(result.markets, {});
  assert.deepEqual(result.errors, { 'BTC/USDC': 'BTC/USDC unavailable' });
  assert.deepEqual(getMarketHealth(result.markets, result.errors), {
    status: 'error',
    healthy: false,
    error: 'Aucune donnée de marché disponible (BTC/USDC)'
  });
  assert.equal(loggedErrors.length, 1);
});

test('marks partial market data as degraded and valid complete data as healthy', async () => {
  const exchange = {
    async fetchOHLCV(symbol) {
      if (symbol === 'ADA/USDC') throw new Error('temporarily unavailable');
      return candles;
    }
  };
  const partial = await fetchAllMarkets(exchange, ['BTC/USDC', 'ADA/USDC'], {
    error() {}
  });

  assert.equal(partial.markets['BTC/USDC'].length, 50);
  assert.equal(getMarketHealth(partial.markets, partial.errors).status, 'degraded');
  assert.equal(getMarketHealth(partial.markets, partial.errors).healthy, false);

  const complete = await fetchAllMarkets(
    { async fetchOHLCV() { return candles; } },
    ['BTC/USDC'],
    { error() {} }
  );
  assert.deepEqual(getMarketHealth(complete.markets, complete.errors), {
    status: 'healthy',
    healthy: true,
    error: null
  });
});

test('rejects empty or malformed candle responses as unavailable market data', async () => {
  const exchange = {
    async fetchOHLCV(symbol) {
      return symbol === 'BTC/USDC' ? [] : [...candles.slice(0, 49), [49, 1, 2, 0, NaN, 1]];
    }
  };
  const result = await fetchAllMarkets(exchange, ['BTC/USDC', 'ETH/USDC'], {
    error() {}
  });

  assert.deepEqual(result.markets, {});
  assert.equal(Object.keys(result.errors).length, 2);
  assert.equal(getMarketHealth(result.markets, result.errors).healthy, false);
});
