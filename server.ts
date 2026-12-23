import dotenv from 'dotenv';
import express from 'express';
import path from 'path';
import { createServer as createViteServer } from 'vite';
import { ASSETS } from './src/config/assets';
import { runWalkForwardBacktest } from './src/engine/backtest';
import { computeAllIndicators } from './src/engine/indicators';
import { evaluateStrategy } from './src/engine/strategy';
import { createRateLimiter } from './server/middleware/rateLimit';
import {
  sanitizeStrategyConfig,
  validateAssetId,
  validateTimeframe,
} from './server/middleware/validation';
import { marketDataService } from './server/providers/marketDataService';
import {
  isGeminiConfigured,
  summarizeSignalDecision,
} from './server/services/aiSignalSummarizer';
import {
  appendPaperSignal,
  evaluateElapsedPaperSignals,
  loadPaperSignals,
} from './server/services/paperSignalStore';

dotenv.config();

async function startServer() {
  const app = express();
  const PORT = Number(process.env.PORT || 3000);

  app.set('trust proxy', 1);
  app.use(express.json({ limit: '100kb' }));

  const apiLimiter = createRateLimiter({ windowMs: 60_000, maxRequests: 120 });
  app.use('/api', apiLimiter);

  app.get('/api/health', (_req, res) => {
    res.json({ status: 'ok', timestamp: Date.now() });
  });

  app.get('/api/providers', (_req, res) => {
    res.json({
      providers: marketDataService.getProviderStatuses(),
      aiCommentaryConfigured: isGeminiConfigured(),
    });
  });

  app.get('/api/assets', async (_req, res) => {
    // Return catalog; optionally include quick cached snapshots without hammering upstream APIs
    res.json({ assets: ASSETS });
  });

  app.get('/api/market-data', async (req, res) => {
    const asset = validateAssetId(req.query.assetId);
    if (!asset) {
      res.status(400).json({ error: 'INVALID_ASSET', message: 'Unknown or missing assetId.' });
      return;
    }

    const timeframe = validateTimeframe(req.query.timeframe);
    if (!timeframe) {
      res.status(400).json({ error: 'INVALID_TIMEFRAME', message: 'Unsupported timeframe.' });
      return;
    }

    const maxStalenessRaw = Number(req.query.maxStalenessSeconds);
    const maxStalenessSeconds =
      Number.isFinite(maxStalenessRaw) && maxStalenessRaw >= 30 && maxStalenessRaw <= 86400
        ? Math.round(maxStalenessRaw)
        : 300;
    const forceRefresh = req.query.refresh === '1';

    const marketData = await marketDataService.getMarketData(
      asset,
      timeframe,
      maxStalenessSeconds,
      forceRefresh
    );

    if (marketData.status !== 'OK') {
      res.json({
        marketData,
        indicators: null,
      });
      return;
    }

    const indicators = computeAllIndicators(marketData.candles);
    res.json({
      marketData,
      indicators,
    });
  });

  app.get('/api/market-data/stream', async (req, res) => {
    const asset = validateAssetId(req.query.assetId);
    if (!asset) {
      res.status(400).json({ error: 'INVALID_ASSET', message: 'Unknown or missing assetId.' });
      return;
    }

    const timeframe = validateTimeframe(req.query.timeframe);
    if (!timeframe) {
      res.status(400).json({ error: 'INVALID_TIMEFRAME', message: 'Unsupported timeframe.' });
      return;
    }

    const maxStalenessRaw = Number(req.query.maxStalenessSeconds);
    const maxStalenessSeconds =
      Number.isFinite(maxStalenessRaw) && maxStalenessRaw >= 30 && maxStalenessRaw <= 86400
        ? Math.round(maxStalenessRaw)
        : 300;

    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('X-Accel-Buffering', 'no');
    res.flushHeaders?.();

    let closed = false;
    let inFlight = false;

    const pushSnapshot = async () => {
      if (closed || inFlight) return;
      inFlight = true;
      try {
        const marketData = await marketDataService.getLiveMarketSnapshot(
          asset,
          timeframe,
          maxStalenessSeconds
        );
        if (closed) return;
        const indicators =
          marketData.status === 'OK' ? computeAllIndicators(marketData.candles) : null;
        res.write(`event: market\ndata: ${JSON.stringify({ marketData, indicators })}\n\n`);
      } catch {
        // Keep stream alive; next tick retries cleanly
      } finally {
        inFlight = false;
      }
    };

    await pushSnapshot();

    const intervalMs = asset.category === 'crypto' ? 2000 : 10000;
    const tickTimer = setInterval(() => {
      void pushSnapshot();
    }, intervalMs);

    const heartbeatTimer = setInterval(() => {
      if (!closed) {
        res.write(': keepalive\n\n');
      }
    }, 15000);

    req.on('close', () => {
      closed = true;
      clearInterval(tickTimer);
      clearInterval(heartbeatTimer);
    });
  });

  app.post('/api/signals/generate', async (req, res) => {
    const asset = validateAssetId(req.body?.assetId);
    if (!asset) {
      res.status(400).json({ error: 'INVALID_ASSET', message: 'Unknown or missing assetId.' });
      return;
    }

    const timeframe = validateTimeframe(req.body?.timeframe);
    if (!timeframe) {
      res.status(400).json({ error: 'INVALID_TIMEFRAME', message: 'Unsupported timeframe.' });
      return;
    }

    const config = sanitizeStrategyConfig(req.body?.config);
    const marketData = await marketDataService.getMarketData(
      asset,
      timeframe,
      config.maxStalenessSeconds,
      true
    );

    if (marketData.status !== 'OK') {
      res.status(422).json({
        error: 'DATA_UNAVAILABLE',
        message: marketData.unavailableReason || `DATA UNAVAILABLE for ${asset.symbol}.`,
        marketData,
      });
      return;
    }

    const evalResult = evaluateStrategy({
      candles: marketData.candles,
      asset,
      timeframe,
      config,
      freshness: marketData.freshness,
      providerName: marketData.providerName,
    });

    if (!evalResult.ok) {
      res.status(422).json({
        error: evalResult.code,
        message: evalResult.message,
        marketData,
      });
      return;
    }

    const indicators = computeAllIndicators(marketData.candles);
    const { summary, commentaryText, commentarySource } = await summarizeSignalDecision(
      evalResult.signal,
      indicators.summary
    );

    const enrichedSignal = {
      ...evalResult.signal,
      aiCommentary: commentaryText,
      aiCommentarySource: commentarySource,
      aiSummary: summary,
    };

    const recorded = appendPaperSignal(enrichedSignal);

    res.json({
      signal: recorded,
      marketData,
      indicators,
    });
  });

  app.get('/api/signals/history', async (_req, res) => {
    const records = loadPaperSignals();
    res.json({ records });
  });

  app.post('/api/signals/evaluate', async (_req, res) => {
    const result = await evaluateElapsedPaperSignals(marketDataService);
    res.json(result);
  });

  app.post('/api/backtest', async (req, res) => {
    const asset = validateAssetId(req.body?.assetId);
    if (!asset) {
      res.status(400).json({ error: 'INVALID_ASSET', message: 'Unknown or missing assetId.' });
      return;
    }

    const timeframe = validateTimeframe(req.body?.timeframe);
    if (!timeframe) {
      res.status(400).json({ error: 'INVALID_TIMEFRAME', message: 'Unsupported timeframe.' });
      return;
    }

    const config = sanitizeStrategyConfig(req.body?.config);
    const marketData = await marketDataService.getMarketData(
      asset,
      timeframe,
      86400, // Historical bars remain valid for walk-forward backtest analysis
      false
    );

    if (marketData.status !== 'OK' || marketData.candles.length === 0) {
      res.status(422).json({
        error: 'DATA_UNAVAILABLE',
        message:
          marketData.unavailableReason ||
          `Historical candles unavailable for ${asset.symbol} on ${timeframe}.`,
      });
      return;
    }

    const backtest = runWalkForwardBacktest({
      candles: marketData.candles,
      asset,
      timeframe,
      config,
      providerName: marketData.providerName,
    });

    res.json({ backtest });
  });

  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('/{*splat}', (_req, res) => {
      res.sendFile(path.resolve(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`TradeVision AI server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start TradeVision AI server:', err);
  process.exit(1);
});
