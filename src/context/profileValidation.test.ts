import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  normalizePreferredMarkets,
  TRADABLE_MARKETS,
  validateProfileInput,
} from './profileValidation';

describe('Trader profile validation', () => {
  it('accepts valid full name, mobile number, and individual market selection', () => {
    const err = validateProfileInput({
      fullName: 'Ali Raza',
      mobileNumber: '+92 300 1234567',
      tradeAllMarkets: false,
      preferredMarkets: ['crypto', 'forex'],
    });
    assert.equal(err, null);
  });

  it('rejects short full names', () => {
    const err = validateProfileInput({
      fullName: 'A',
      mobileNumber: '+1 555 234 5678',
      tradeAllMarkets: true,
      preferredMarkets: [],
    });
    assert.ok(err && err.includes('Full name'));
  });

  it('rejects invalid mobile numbers', () => {
    const err = validateProfileInput({
      fullName: 'Sara Khan',
      mobileNumber: 'abc-123',
      tradeAllMarkets: true,
      preferredMarkets: [],
    });
    assert.ok(err && err.includes('mobile number'));
  });

  it('requires at least one market when All Markets is off', () => {
    const err = validateProfileInput({
      fullName: 'Sara Khan',
      mobileNumber: '+44 7700 900077',
      tradeAllMarkets: false,
      preferredMarkets: [],
    });
    assert.ok(err && err.includes('Select at least one trading market'));
  });

  it('expands preferredMarkets to all tradable categories when tradeAllMarkets is true', () => {
    const markets = normalizePreferredMarkets({
      fullName: 'Sara Khan',
      mobileNumber: '+44 7700 900077',
      tradeAllMarkets: true,
      preferredMarkets: ['crypto'],
    });
    assert.deepEqual(markets, TRADABLE_MARKETS);
  });
});
