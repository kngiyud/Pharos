// Tes fungsi murni Agen Riset Token — Node stdlib saja (node:test + node:assert).
// Jalankan: node --test  (atau: npm test)
// Tidak ada dependensi, tidak ada jaringan. Fixture parseLiveCheck sintetis
// (bentuk terverifikasi dari respons asli), bukan data live.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  computeVerdict, buildConclusion, buildMoneyFraming, buildSimpleExplanation,
  diffChecks, detectAlerts, detectThresholdCross,
} from '../verdict.mjs';
import { parseLiveCheck } from '../live-check.mjs';

const clean = (over = {}) => ({
  mintAuthority: 'revoked', freezeAuthority: 'revoked',
  liquidityUsd: 1000000, top10Pct: 10, priceChange24h: 0, poolAgeDays: 100,
  holderCount: 1000, honeypot: 'no', failed: [], ...over,
});

// ---------- computeVerdict: band ----------
test('skor 0 dari data lengkap = LOW', () => {
  const r = computeVerdict(clean());
  assert.equal(r.verdict, 'LOW'); assert.equal(r.score, 0); assert.equal(r.capped, false); assert.equal(r.floored, false);
});

test('skor 15 (mint unknown) = LOW; skor 20 (mint+freeze unknown) = WATCH', () => {
  assert.equal(computeVerdict(clean({ mintAuthority: 'unknown' })).verdict, 'LOW');
  assert.equal(computeVerdict(clean({ mintAuthority: 'unknown', freezeAuthority: 'unknown' })).verdict, 'WATCH');
});

test('skor 55 = HIGH; skor 50 = WATCH', () => {
  const high = computeVerdict(clean({ mintAuthority: 'active', freezeAuthority: 'unknown', poolAgeDays: 0 }));
  assert.equal(high.score, 55); assert.equal(high.verdict, 'HIGH');
  const watch = computeVerdict(clean({ mintAuthority: 'active', freezeAuthority: 'unknown', poolAgeDays: 3 }));
  assert.equal(watch.score, 50); assert.equal(watch.verdict, 'WATCH');
});

test('likuiditas + top10 + umur memakai tier tertinggi saja', () => {
  const r = computeVerdict(clean({ liquidityUsd: 1000, top10Pct: 90, poolAgeDays: 0 }));
  assert.equal(r.score, 30 + 30 + 10);
  assert.equal(r.breakdown.length, 3);
});

test('harga jatuh >50% menambah 5; tepat -50 tidak', () => {
  assert.equal(computeVerdict(clean({ priceChange24h: -60 })).score, 5);
  assert.equal(computeVerdict(clean({ priceChange24h: -50 })).score, 0);
});

// ---------- computeVerdict: cap, lantai, UNKNOWN, honeypot ----------
test('HIGH + cek inti gagal = WATCH (capped), bukan HIGH', () => {
  const r = computeVerdict(clean({ mintAuthority: 'active', freezeAuthority: 'active', failed: ['liquidity'] }));
  assert.equal(r.verdict, 'WATCH'); assert.equal(r.capped, true); assert.equal(r.score, 55);
});

test('LOW + cek inti gagal = WATCH (floored), bukan LOW', () => {
  const r = computeVerdict(clean({ failed: ['liquidity', 'holders', 'price'] }));
  assert.equal(r.verdict, 'WATCH'); assert.equal(r.floored, true); assert.equal(r.score, 0);
});

test('semua cek inti gagal = UNKNOWN skor 0', () => {
  const r = computeVerdict(clean({ failed: ['liquidity', 'holders', 'authority', 'price'] }));
  assert.equal(r.verdict, 'UNKNOWN'); assert.equal(r.score, 0); assert.deepEqual(r.breakdown, []);
});

test('honeypot=yes memaksa HIGH; + cek gagal tetap di-cap ke WATCH', () => {
  assert.equal(computeVerdict(clean({ honeypot: 'yes' })).verdict, 'HIGH');
  const r = computeVerdict(clean({ honeypot: 'yes', failed: ['price'] }));
  assert.equal(r.verdict, 'WATCH'); assert.equal(r.capped, true);
});

test('sinyal kosong {} = UNKNOWN, bukan LOW bersih palsu', () => {
  const r = computeVerdict({});
  assert.equal(r.verdict, 'UNKNOWN'); assert.equal(r.score, 0);
});

test('computeVerdict(undefined) tidak crash, = UNKNOWN', () => {
  assert.equal(computeVerdict(undefined).verdict, 'UNKNOWN');
});

test('failed: [] tanpa sinyal apa pun = UNKNOWN', () => {
  assert.equal(computeVerdict({ failed: [] }).verdict, 'UNKNOWN');
});

test('failed non-array diperlakukan sebagai tidak ada info', () => {
  const r = computeVerdict({ failed: 'liquidity', liquidityUsd: 1000000, mintAuthority: 'revoked', freezeAuthority: 'revoked', top10Pct: 10, priceChange24h: 0, poolAgeDays: 100 });
  assert.equal(r.verdict, 'LOW');
});

// ---------- buildConclusion ----------
test('kesimpulan HIGH + breakdown kosong tanpa titik ganda', () => {
  const t = buildConclusion({ name: 'X', verdict: 'HIGH', score: 60, breakdown: [], signals: { failed: [] } });
  assert.ok(!t.includes('. .')); assert.ok(t.startsWith('X berisiko tinggi. Jangan'));
});

test('kesimpulan WATCH + breakdown kosong tanpa titik ganda', () => {
  const t = buildConclusion({ name: 'X', verdict: 'WATCH', score: 30, breakdown: [], signals: { failed: [] } });
  assert.ok(!t.includes('. .')); assert.ok(t.startsWith('X perlu diwaspadai. Tetap'));
});

test('kesimpulan HIGH memakai dua alasan pertama saja', () => {
  const bd = [{ points: 40, reason: 'A1' }, { points: 15, reason: 'A2' }, { points: 30, reason: 'A3' }];
  const t = buildConclusion({ name: 'X', verdict: 'HIGH', score: 85, breakdown: bd, signals: { failed: [] } });
  assert.ok(t.includes('A1. A2.')); assert.ok(!t.includes('A3'));
});

test('kesimpulan menyebut cek inti yang gagal bila ada', () => {
  const t = buildConclusion({ name: 'X', verdict: 'WATCH', score: 0, breakdown: [], signals: { failed: ['liquidity', 'price'] } });
  assert.ok(t.includes('liquidity, price'));
});

test('kesimpulan UNKNOWN menyebut tidak diketahui, bukan aman', () => {
  const t = buildConclusion({ name: 'X', verdict: 'UNKNOWN', score: 0, breakdown: [], signals: { failed: ['liquidity', 'holders', 'authority', 'price'] } });
  assert.ok(t.includes('tidak diketahui'));
});

// ---------- buildMoneyFraming ----------
test('money framing 0% = tidak berubah', () => {
  assert.ok(buildMoneyFraming(0).includes('tidak berubah'));
});

test('money framing naik/turun memakai kata yang benar', () => {
  assert.ok(buildMoneyFraming(10).includes('naik 10,0%'));
  assert.ok(buildMoneyFraming(-20).includes('turun 20,0%'));
});

test('money framing non-angka = null', () => {
  assert.equal(buildMoneyFraming(null), null);
  assert.equal(buildMoneyFraming(undefined), null);
});

// ---------- buildSimpleExplanation ----------
test('penjelasan memakai pangsa tanpa tanda +', () => {
  const lines = buildSimpleExplanation({ name: 'X', verdict: 'LOW', signals: clean() });
  const holder = lines.find((l) => l.title === 'Analogi holder');
  assert.ok(holder.body.includes('memegang 10,0%')); assert.ok(!holder.body.includes('+10,0%'));
});

// ---------- diffChecks / detectAlerts ----------
const checkLike = (signals, extra = {}) => ({ token: { name: 'X' }, verdict: 'LOW', score: 0, signals, ...extra });

test('diffChecks: pencabutan otoritas = baik, bukan buruk', () => {
  const prev = checkLike({ ...clean(), mintAuthority: 'active' });
  const next = checkLike({ ...clean(), mintAuthority: 'revoked' });
  const ch = diffChecks(prev, next).find((c) => c.label === 'Otoritas mint');
  assert.equal(ch.direction, 'baik');
});

test('diffChecks: otoritas diaktifkan kembali = buruk', () => {
  const prev = checkLike({ ...clean(), mintAuthority: 'revoked' });
  const next = checkLike({ ...clean(), mintAuthority: 'active' });
  const ch = diffChecks(prev, next).find((c) => c.label === 'Otoritas mint');
  assert.equal(ch.direction, 'buruk');
});

test('diffChecks: likuiditas turun = buruk; top10 naik = buruk', () => {
  const prev = checkLike({ ...clean(), liquidityUsd: 1000000, top10Pct: 10 });
  const next = checkLike({ ...clean(), liquidityUsd: 100, top10Pct: 60 });
  const byLabel = Object.fromEntries(diffChecks(prev, next).map((c) => [c.label, c.direction]));
  assert.equal(byLabel.Likuiditas, 'buruk'); assert.equal(byLabel['10 holder terbesar'], 'buruk');
});

test('detectAlerts: pencabutan otoritas TIDAK memicu peringatan otoritas', () => {
  const prev = checkLike({ ...clean(), mintAuthority: 'active' });
  const next = checkLike({ ...clean(), mintAuthority: 'revoked' });
  assert.ok(!detectAlerts(prev, next).some((a) => a.type === 'authority'));
});

test('detectAlerts: otoritas diaktifkan memicu peringatan otoritas', () => {
  const prev = checkLike({ ...clean(), mintAuthority: 'revoked' });
  const next = checkLike({ ...clean(), mintAuthority: 'active' });
  assert.ok(detectAlerts(prev, next).some((a) => a.type === 'authority'));
});

test('detectAlerts: likuiditas menyusut >separuh memicu peringatan', () => {
  const prev = checkLike({ ...clean(), liquidityUsd: 1000000 });
  const next = checkLike({ ...clean(), liquidityUsd: 100 });
  assert.ok(detectAlerts(prev, next).some((a) => a.type === 'liquidity'));
});

// ---------- detectThresholdCross ----------
test('threshold: tidak menyeberang = null; menyeberang = arah benar', () => {
  assert.equal(detectThresholdCross(90, 95, 100), null);
  assert.deepEqual(detectThresholdCross(90, 110, 100), { crossed: true, direction: 'naik' });
  assert.deepEqual(detectThresholdCross(110, 90, 100), { crossed: true, direction: 'turun' });
});

test('threshold: input bukan angka / ambang <= 0 = null', () => {
  assert.equal(detectThresholdCross(null, 110, 100), null);
  assert.equal(detectThresholdCross(90, 110, 0), null);
});

// ---------- parseLiveCheck (fixture sintetis) ----------
const MINT = '11111111111111111111111111111111111111111111';
const baseArgs = () => ({
  info: { data: { attributes: {
    name: 'Token Contoh', symbol: 'TST', decimals: 6, coingecko_coin_id: 'test',
    mint_authority: 'no', freeze_authority: 'no', is_honeypot: 'unknown',
    image_url: null, gt_verified: true, gt_score: 90,
    holders: { distribution_percentage: { top_10: 20 }, count: 100 },
    developer_holding_percentage: 1,
  } } },
  tokenData: { data: { attributes: { total_reserve_in_usd: '500000', price_usd: '0.001' } } },
  topHolders: { data: { attributes: { holders: Array.from({ length: 10 }, (_, i) => ({ address: `H${i}`, percentage: 2, amount: '1000' })) } } },
  pool: { id: 'solana_POOLADDR', attributes: { reserve_in_usd: '500000', pool_created_at: '2025-01-01T00:00:00Z', price_change_percentage: { h24: 5 } }, relationships: { dex: { data: { id: 'orca' } } } },
  price: { data: { attributes: { h24_price_change_percentage: { [MINT]: 5 }, token_prices: { [MINT]: 0.001 } } } },
  rpc: { data: { parsed: { info: { mintAuthority: null, freezeAuthority: null, decimals: 6, extensions: [] } } }, owner: 'TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb' },
  rug: { score: 1, score_normalised: 1, transferFee: { pct: 0 }, markets: [{ lp: { lpLockedPct: 100 } }], risks: [], token_extensions: null },
  goplus: { mintable: { status: '0' }, freezable: { status: '0' }, metadata_mutable: { status: '0' }, non_transferable: '0', transfer_hook: [], holder_count: '100', trusted_token: 1 },
  sellSim: { status: 'ok' }, trades: { buys: 10, sells: 5, total: 15 }, chart: null,
});
const row = (r, label) => r.evidence.find((e) => e.label === label);

test('parseLiveCheck: fixture lengkap bersih = LOW skor 0, tidak floored', () => {
  const r = parseLiveCheck(MINT, baseArgs(), 'tes');
  assert.equal(r.verdict, 'LOW'); assert.equal(r.score, 0); assert.equal(r.floored, false); assert.equal(r.capped, false);
  assert.deepEqual(r.signals.failed, []);
});

test('parseLiveCheck: 3 cek inti gagal = WATCH floored, skor tetap 0', () => {
  const a = baseArgs();
  a.pool = null; a.price = null; a.topHolders = null; a.tokenData = null;
  delete a.info.data.attributes.holders;
  const r = parseLiveCheck(MINT, a, 'tes');
  assert.equal(r.verdict, 'WATCH'); assert.equal(r.floored, true); assert.equal(r.score, 0);
  assert.ok(r.unknownLines.some((l) => l.includes('Cek yang gagal')));
});

test('parseLiveCheck: fee pct null = tidak dilaporkan, bukan 0%', () => {
  const a = baseArgs(); a.rug.transferFee.pct = null;
  const r = parseLiveCheck(MINT, a, 'tes');
  assert.equal(row(r, 'Fee transfer').value, 'Tidak dilaporkan');
  assert.ok(r.unknownLines.some((l) => l.startsWith('Fee transfer: tidak bisa diperiksa')));
});

test('parseLiveCheck: fee pct 5 dari RugCheck tampil 5%', () => {
  const a = baseArgs(); a.rug.transferFee.pct = 5;
  const r = parseLiveCheck(MINT, a, 'tes');
  assert.ok(row(r, 'Fee transfer').value.startsWith('5%'));
});

test('parseLiveCheck: fee dari ekstensi RPC bersarang .state terdeteksi', () => {
  const a = baseArgs(); a.rug = null;
  a.rpc.data.parsed.info.extensions = [{ extension: 'transferFeeConfig', state: { olderTransferFee: { transferFeeBasisPoints: 500 }, newerTransferFee: { transferFeeBasisPoints: 500 } } }];
  const r = parseLiveCheck(MINT, a, 'tes');
  assert.ok(row(r, 'Fee transfer').value.startsWith('5%'));
  assert.ok(row(r, 'Fee transfer').source.includes('Solana RPC'));
});

test('parseLiveCheck: fee bentuk flat lama tetap dibaca', () => {
  const a = baseArgs(); a.rug = null;
  a.rpc.data.parsed.info.extensions = [{ extension: 'transferFeeConfig', olderTransferFee: { transferFeeBasisPoints: 250 } }];
  const r = parseLiveCheck(MINT, a, 'tes');
  assert.ok(row(r, 'Fee transfer').value.startsWith('2.5%'));
});

test('parseLiveCheck: GoPlus non_transferable string 1 = kontrol terdeteksi', () => {
  const a = baseArgs(); a.rpc = null; a.rug = null; a.goplus.non_transferable = '1';
  const r = parseLiveCheck(MINT, a, 'tes');
  assert.deepEqual(r.transferControls, ['tidak bisa ditransfer']);
  assert.ok(row(r, 'Kontrol transfer').value.includes('tidak bisa ditransfer'));
});

test('parseLiveCheck: pool_created_at tidak valid = tanpa baris umur, tanpa NaN', () => {
  const a = baseArgs(); a.pool.attributes.pool_created_at = 'bukan-tanggal';
  const r = parseLiveCheck(MINT, a, 'tes');
  assert.equal(r.pool.ageDays, null);
  assert.ok(!r.evidence.some((e) => e.value.includes('NaN')));
  assert.equal(r.signals.poolAgeDays, null);
});

test('parseLiveCheck: pool_created_at masa depan = umur tidak diketahui', () => {
  const a = baseArgs(); a.pool.attributes.pool_created_at = new Date(Date.now() + 86400000).toISOString();
  const r = parseLiveCheck(MINT, a, 'tes');
  assert.equal(r.pool.ageDays, null); assert.equal(r.score, 0);
});

test('parseLiveCheck: reserve pool 0 tampil $0, bukan gagal', () => {
  const a = baseArgs(); a.pool.attributes.reserve_in_usd = '0';
  const r = parseLiveCheck(MINT, a, 'tes');
  assert.equal(row(r, 'Likuiditas pool').value, '$0');
  assert.ok(!r.signals.failed.includes('liquidity'));
});

test('parseLiveCheck: reserve pool 0 + token reserve positif = tetap $0 pool', () => {
  const a = baseArgs(); a.pool.attributes.reserve_in_usd = '0'; a.tokenData.data.attributes.total_reserve_in_usd = '5000';
  const r = parseLiveCheck(MINT, a, 'tes');
  assert.equal(row(r, 'Likuiditas pool').value, '$0');
});

test('parseLiveCheck: konflik mint DAN freeze keduanya dilaporkan', () => {
  const a = baseArgs();
  a.info.data.attributes.mint_authority = 'yes'; a.info.data.attributes.freeze_authority = 'yes';
  const r = parseLiveCheck(MINT, a, 'tes');
  assert.ok(Array.isArray(r.conflict)); assert.equal(r.conflict.length, 2);
  assert.deepEqual(r.conflict.map((c) => c.field), ['mintAuthority', 'freezeAuthority']);
});

test('parseLiveCheck: topHolders parsial tidak menimpa angka info', () => {
  const a = baseArgs();
  a.topHolders.data.attributes.holders = [{ address: 'H0', percentage: 4.4, amount: '100' }];
  const r = parseLiveCheck(MINT, a, 'tes');
  assert.equal(r.signals.top10Pct, 20);
  assert.ok(row(r, '10 holder terbesar').value.includes('20,0%'));
});

test('parseLiveCheck: argumen undefined/null tidak crash', () => {
  assert.doesNotThrow(() => parseLiveCheck(MINT, undefined, 'tes'));
  assert.doesNotThrow(() => parseLiveCheck(MINT, null, 'tes'));
  const r = parseLiveCheck(MINT, undefined, 'tes');
  assert.equal(r.verdict, 'UNKNOWN');
});

test('parseLiveCheck: pangsa tampil tanpa tanda +', () => {
  const r = parseLiveCheck(MINT, baseArgs(), 'tes');
  assert.ok(row(r, '10 holder terbesar').value.startsWith('20,0%'));
  assert.ok(row(r, 'LP terkunci (RugCheck)').value.startsWith('100,0%'));
  assert.ok(row(r, 'Harga 24 jam').value.startsWith('+5,0%'));
});
