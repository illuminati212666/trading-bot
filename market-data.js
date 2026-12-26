async function fetchAllMarkets(exchange, symbols, logger = console) {
  const markets = {};
  const errors = {};

  for (const symbol of symbols) {
    try {
      const ohlcv = await exchange.fetchOHLCV(symbol, '1m', undefined, 100);
      if (!Array.isArray(ohlcv) || ohlcv.length < 50) {
        throw new Error('Exchange returned fewer than 50 candles');
      }
      if (ohlcv.some(candle => !Array.isArray(candle) || candle.length < 6 ||
          candle.slice(0, 6).some(value => !Number.isFinite(Number(value))))) {
        throw new Error('Exchange returned invalid candle data');
      }
      markets[symbol] = ohlcv.map(c => ({
        timestamp: c[0],
        open: c[1],
        high: c[2],
        low: c[3],
        close: c[4],
        volume: c[5]
      }));
    } catch (error) {
      errors[symbol] = error && error.message ? error.message : String(error);
      logger.error(`Erreur fetch ${symbol}:`, errors[symbol]);
    }
  }

  return { markets, errors };
}

function getMarketHealth(markets, errors) {
  const marketCount = Object.keys(markets).length;
  const errorSymbols = Object.keys(errors);

  if (marketCount === 0) {
    return {
      status: 'error',
      healthy: false,
      error: errorSymbols.length
        ? `Aucune donnée de marché disponible (${errorSymbols.join(', ')})`
        : 'Aucune donnée de marché disponible'
    };
  }

  if (errorSymbols.length > 0) {
    return {
      status: 'degraded',
      healthy: false,
      error: `Données indisponibles pour : ${errorSymbols.join(', ')}`
    };
  }

  return { status: 'healthy', healthy: true, error: null };
}

module.exports = { fetchAllMarkets, getMarketHealth };
