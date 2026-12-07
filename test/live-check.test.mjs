// Baris honeypot "tidak diketahui" hasil parse live harus berstatus
// 'unknown' seperti fixture — bukan 'failed' (D12). 'failed' hanya untuk
// temuan yang benar-benar mengindikasikan masalah (flagged/blocked).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseLiveCheck } from '../live-check.mjs';

const info = { data: { attributes: { name: 'T', symbol: 'T', decimals: 5, coingecko_coin_id: 't' } } };

test('D12: honeypot unknown -> status unknown, bukan failed', () => {
  const out = parseLiveCheck('11111111111111111111111111111111111111111111', { info }, 'label', 'id');
  const row = out.evidence.find((e) => e.label === 'Honeypot');
  assert.ok(row);
  assert.equal(row.value, 'Tidak diketahui');
  assert.equal(row.status, 'unknown');
});

test('honeypot flagged/blocked tetap failed', () => {
  const flagged = parseLiveCheck('11111111111111111111111111111111111111111111', {
    info: { data: { attributes: { name: 'T', symbol: 'T', decimals: 5, coingecko_coin_id: 't', is_honeypot: 'yes' } } },
  }, 'label', 'id');
  assert.equal(flagged.evidence.find((e) => e.label === 'Honeypot').status, 'failed');
  const blocked = parseLiveCheck('11111111111111111111111111111111111111111111', {
    info, sellSim: { status: 'blocked' },
  }, 'label', 'id');
  assert.equal(blocked.evidence.find((e) => e.label === 'Honeypot').status, 'failed');
});
