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

test('D3: Meme Alpha di layar bandingkan mengikuti sinyalnya (20, bukan 25)', () => {
  const items = demoCompareFor(DEMO_MINT);
  const alpha = items.find((x) => x.symbol === 'ALPHA');
  const v = computeVerdict({
    mintAuthority: alpha.mintAuthority, freezeAuthority: 'revoked',
    liquidityUsd: alpha.liquidityUsd, top10Pct: alpha.top10Pct,
    priceChange24h: alpha.priceChange24h, poolAgeDays: 100,
    holderCount: 1000, honeypot: 'no', failed: [],
  });
  // Likuiditas <500k (+10), top10 >25% (+10) = 20 WATCH.
  assert.equal(v.score, 20);
  assert.equal(v.verdict, 'WATCH');
  assert.equal(alpha.score, v.score);
  assert.equal(alpha.verdict, v.verdict);
});

test('D4: moneyFraming fixture eksak sama dengan buildMoneyFraming (ID + EN)', async () => {
  const { buildMoneyFraming } = await import('../verdict.mjs');
  const { translateFixtureProse } = await import('../server-i18n.mjs');
  for (const addr of [DEMO_MINT, BONK_MINT, JUP_MINT]) {
    const check = DEMO_CHECKS[addr];
    const pct = check.signals.priceChange24h;
    assert.equal(check.moneyFraming, buildMoneyFraming(pct, 'id'), addr);
    assert.equal(translateFixtureProse(check.moneyFraming, 'en'), buildMoneyFraming(pct, 'en'), addr);
  }
});

test('D9: peringatan creator contoh terlacak ke cek XYZ (bagian creator 4,0%)', () => {
  const xyz = DEMO_CHECKS[DEMO_MINT];
  assert.equal(xyz.signals.creatorPct, 4);
  const row = xyz.evidence.find((e) => e.label === 'Bagian creator');
  assert.ok(row, 'baris bukti Bagian creator harus ada');
  assert.equal(row.value, '4,0%');
  const alert2 = DEMO_ALERTS.find((a) => a.id === 'demo-alert-2');
  assert.equal(alert2.after, '4,0%', 'after peringatan harus sama dengan nilai cek saat ini');
  assert.ok(!String(row.url || '').includes('bonk'), 'baris XYZ tidak boleh mengutip Bonk (D5)');
});
