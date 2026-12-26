const test = require('node:test');
const assert = require('node:assert/strict');
const dotenv = require('dotenv');

const originalDotenvConfig = dotenv.config;
dotenv.config = () => ({});
const CoinbaseLiveTrader = require('../coinbase-live');
dotenv.config = originalDotenvConfig;

test('propagates live balance failures instead of substituting a demo balance', async () => {
  const trader = new CoinbaseLiveTrader();
  trader.paperTrading = false;
  trader.exchange.fetchBalance = async () => {
    throw new Error('Coinbase authentication failed');
  };

  await assert.rejects(trader.fetchBalance(), /Coinbase authentication failed/);
});

test('treats a missing live USDC balance as zero', async () => {
  const trader = new CoinbaseLiveTrader();
  trader.paperTrading = false;
  trader.exchange.fetchBalance = async () => ({ free: { BTC: 0.1 } });

  assert.deepEqual(await trader.fetchBalance(), { BTC: 0.1, USDC: 0 });
});
