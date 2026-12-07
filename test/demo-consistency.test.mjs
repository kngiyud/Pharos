// Tes konsistensi data demo: angka di kartu calon harus sama dengan angka di
// memo-nya, dan vonis di layar bandingkan harus mengikuti sinyalnya.
// Mengunci perbaikan D1 (Jupiter) dan D2 (WIF) dari audit 7 Des 2026.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DEMO_CHECKS, DEMO_MINT, JUP_MINT, BONK_MINT, DEMO_ALERTS, demoCandidates, demoCompareFor, demoCheckFor } from '../demo-data.mjs';
import { computeVerdict } from '../verdict.mjs';

test('kartu calon Jupiter sama dengan memo Jupiter', () => {
  const [cand] = demoCandidates('jupiter');
  const check = DEMO_CHECKS[JUP_MINT];
  assert.equal(cand.liquidityUsd, check.signals.liquidityUsd);
  assert.equal(cand.holderCount, check.signals.holderCount);
  assert.equal(cand.poolAgeDays, check.signals.poolAgeDays);
});

test('kartu calon Bonk sama dengan memo Bonk', () => {
  const [cand] = demoCandidates('bonk');
  const check = DEMO_CHECKS[BONK_MINT];
  assert.equal(cand.liquidityUsd, check.signals.liquidityUsd);
  assert.equal(cand.holderCount, check.signals.holderCount);
  assert.equal(cand.poolAgeDays, check.signals.poolAgeDays);
});

test('WIF di layar bandingkan: skor dan vonis mengikuti sinyalnya', () => {
  const items = demoCompareFor(BONK_MINT);
  const wif = items.find((x) => x.symbol === 'WIF');
  const v = computeVerdict({
    mintAuthority: wif.mintAuthority, freezeAuthority: 'revoked',
    liquidityUsd: wif.liquidityUsd, top10Pct: wif.top10Pct,
    priceChange24h: wif.priceChange24h, poolAgeDays: 100,
    holderCount: 1000, honeypot: 'no', failed: [],
  });
  // Likuiditas <500k (+10), top10 >50% (+30), harga jatuh >50% (+5) = 45 WATCH.
  assert.equal(v.score, 45);
  assert.equal(v.verdict, 'WATCH');
  assert.equal(wif.score, v.score);
  assert.equal(wif.verdict, v.verdict);
});

test('cek generik (alamat tak dikenal) ditandai dan disclosure-nya di depan', () => {
  const generic = demoCheckFor('11111111111111111111111111111111111111111111');
  assert.equal(generic.generic, true);
  assert.equal(generic.token.name, 'Token Contoh');
  assert.match(generic.unknownLines[0], /contoh tetap, bukan data live/);
  // Fixture asli tidak ditandai generik.
  assert.equal(DEMO_CHECKS[DEMO_MINT].generic, undefined);
});

test('D5: bukti + peringatan XYZ/contoh tidak mengutip halaman/pool Bonk', () => {
  const BONK_POOL = '5zpyutJu9ee6jFymDGoK7F6S5Kczqtc9FomP3ueKuyA9';
  const bad = (u) => String(u || '').includes('bonk') || String(u || '').includes(BONK_POOL);
  const xyz = DEMO_CHECKS[DEMO_MINT];
  assert.equal(xyz.pool.address, null);
  for (const e of xyz.evidence) assert.ok(!bad(e.url), e.label);
  const generic = demoCheckFor('11111111111111111111111111111111111111111111');
  assert.equal(generic.pool.address, null);
  for (const e of generic.evidence) assert.ok(!bad(e.url), e.label);
  for (const a of DEMO_ALERTS) assert.ok(!bad(a.url), a.id);
  // Bonk sendiri tetap mengutip sumber aslinya.
  const bonk = DEMO_CHECKS[BONK_MINT];
  assert.equal(bonk.pool.address, BONK_POOL);
  assert.ok(bonk.evidence.some((e) => String(e.url || '').includes('coingecko.com/en/coins/bonk')));
});
