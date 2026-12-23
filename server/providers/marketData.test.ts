import assert from 'node:assert/strict';
import test from 'node:test';
import { ASSETS } from '../../src/config/assets';
import { MarketDataService } from './marketDataService';
import { MarketDataProvider, ProviderFetchResult } from './types';

class StubCryptoProvider implements MarketDataProvider {
  readonly id = 'stub-crypto';
  readonly name = 'Stub Crypto Feed';
  readonly requiresApiKey = false;
  readonly envVarName = null;
  calls = 0;

  isConfigured() {
    return true;
  }

  supportsAsset(asset: (typeof ASSETS)[number]) {
    return asset.category === 'crypto';
  }

  async fetchCandles(): Promise<ProviderFetchResult> {
    this.calls += 1;
    const now = Date.now();
    return {
      ok: true,
      providerName: this.name,
      aggregatedFrom: null,
      limitations: [],
      candles: [
        { time: now - 1_800_000, open: 50000, high: 50100, low: 49900, close: 50050, volume: 12 },
        { time: now - 900_000, open: 50050, high: 50200, low: 50000, close: 50150, volume: 18 },
      ],
    };
  }
}

test('MarketDataService returns UNAVAILABLE for OTC assets and unconfigured FX assets', async () => {
  const stub = new StubCryptoProvider();
  const service = new MarketDataService([stub]);

  const otc = ASSETS.find((a) => a.id === 'EUR-USD-OTC')!;
  const otcRes = await service.getMarketData(otc, '15m');
  assert.equal(otcRes.status, 'UNAVAILABLE');
  assert.equal(otcRes.freshness, 'UNAVAILABLE');

  const eurUsd = ASSETS.find((a) => a.id === 'EUR-USD')!;
  const fxRes = await service.getMarketData(eurUsd, '15m');
  assert.equal(fxRes.status, 'UNAVAILABLE');
  assert.equal(fxRes.freshness, 'UNAVAILABLE');
});

test('MarketDataService caches live responses within TTL', async () => {
  const stub = new StubCryptoProvider();
  const service = new MarketDataService([stub]);
  const btc = ASSETS.find((a) => a.id === 'BTC-USD')!;

  const first = await service.getMarketData(btc, '15m');
  assert.equal(first.status, 'OK');
  assert.equal(first.freshness, 'LIVE');

  const second = await service.getMarketData(btc, '15m');
  assert.equal(second.status, 'OK');
  assert.equal(second.freshness, 'CACHED');
  assert.equal(stub.calls, 1);
});
