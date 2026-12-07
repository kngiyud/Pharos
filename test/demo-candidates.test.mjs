// Tes calon demo: URL logo harus host yang diizinkan /api/logo, supaya logo
// koin benar-benar ke-render (bukan huruf saja) dan tidak lolos typo URL.
// Jalankan: node --test (atau: npm test). Tanpa jaringan.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { demoCandidates } from '../demo-data.mjs';

const ALLOWED = new Set(['coin-images.coingecko.com', 'assets.geckoterminal.com']);

test('calon Bonk membawa imageUrl di host yang diizinkan', () => {
  const [c] = demoCandidates('Bonk');
  assert.equal(c.symbol, 'BONK');
  const u = new URL(c.imageUrl);
  assert.equal(u.protocol, 'https:');
  assert.ok(ALLOWED.has(u.hostname), u.hostname);
});

test('calon Jupiter membawa imageUrl di host yang diizinkan', () => {
  const [c] = demoCandidates('jup');
  assert.equal(c.symbol, 'JUP');
  const u = new URL(c.imageUrl);
  assert.equal(u.protocol, 'https:');
  assert.ok(ALLOWED.has(u.hostname), u.hostname);
});

test('calon XYZ tanpa logo tetap huruf saja (imageUrl kosong)', () => {
  const cands = demoCandidates('xyz');
  assert.equal(cands.length, 3);
  for (const c of cands) assert.ok(!c.imageUrl, c.name);
});
