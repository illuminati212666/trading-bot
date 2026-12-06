require('dotenv').config();

module.exports = {
  apiKey: process.env.COINBASE_API_KEY || '',
  apiSecret: process.env.COINBASE_API_SECRET || '',
  paperTrading: process.env.PAPER_TRADING !== 'false',
  symbol: process.env.SYMBOL || 'BTC/USDT',
  initialBalance: parseFloat(process.env.INITIAL_BALANCE || '1000'),
  timeframe: process.env.TIMEFRAME || '1m',
  rsiPeriod: parseInt(process.env.RSI_PERIOD || '14', 10),
  rsiOversold: parseFloat(process.env.RSI_OVERSOLD || '30'),
  rsiOverbought: parseFloat(process.env.RSI_OVERBOUGHT || '70'),
  stopLossPercent: parseFloat(process.env.STOP_LOSS_PERCENT || '0.5'),
  takeProfitPercent: parseFloat(process.env.TAKE_PROFIT_PERCENT || '1.0'),
};
