# TradeVision AI

Multi-asset trading signal analysis terminal built with React, TypeScript, Tailwind CSS, and an Express market-data & strategy backend.

## Capabilities

- **Market Selection**: Searchable watchlist spanning Cryptocurrency (`BTC/USD`, `ETH/USD`, `SOL/USD`, `XRP/USD`), Forex (`EUR/USD`, `GBP/USD`, `USD/JPY`, `AUD/USD`), Gold & Commodities (`XAU/USD`, `XAG/USD`, `WTI/USD`), Stocks (`AAPL`, `NVDA`, `MSFT`), Market Indices (`SPX`, `NDX`), and explicit `UNAVAILABLE` labeling for proprietary OTC markets.
- **Timeframes**: `1m`, `5m`, `10m` (deterministically aggregated from `5m` bars with explicit notice), `15m`, `30m`, `1h`, and `4h`.
- **Interactive Technical Chart**: Candlestick + Volume histogram, toggleable EMA 9 / EMA 21 / EMA 50, Support & Resistance levels, Signal invalidation reference, synchronized RSI (14) and MACD (12, 26, 9) sub-panes, and crosshair OHLCV inspection.
- **Transparent Signal Engine**: Evaluates trend structure, RSI momentum, MACD histogram, and ATR/S&R clearance to issue `UP / BUY`, `DOWN / SELL`, or `WAIT / NO TRADE` with entry reference, invalidation level, model alignment score, risk warning, and strict `STALE` / `UNAVAILABLE` data gating.
- **Paper-Trading & Walk-Forward Backtesting**: Separates live paper-trading records (evaluated only after the selected horizon elapses) from zero-look-ahead historical walk-forward backtests including fees and slippage.

## Setup & Environment Variables

1. Install dependencies:
   ```bash
   npm install
   ```

2. Configure server-side environment variables in `.env` (see `.env.example`):
   - **Cryptocurrency feeds** (`BTC/USD`, `ETH/USD`, `SOL/USD`, `XRP/USD`) run out of the box via Kraken Public OHLC and Coinbase Exchange Public API without API keys.
   - **Forex, Gold/Commodities, Stocks, Indices**: set one or more licensed server-side keys:
     - `TWELVEDATA_API_KEY`
     - `ALPHAVANTAGE_API_KEY`
     - `FINNHUB_API_KEY`
   - **Optional AI Technical Commentary**: set `GEMINI_API_KEY` to enable grounded narrative synthesis of computed indicators (automatically falls back to deterministic explanations when unset).

3. Run in development (port 3000):
   ```bash
   npm run dev
   ```

4. Build and run production bundle:
   ```bash
   npm run build
   npm start
   ```

## Testing

Run unit tests for indicators, strategy evaluation, stale-data gating, backtesting, and market-data caching:

```bash
npm test
```
