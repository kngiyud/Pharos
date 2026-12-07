// Tes bilingual server: mode EN tidak boleh menampilkan prosa Indonesia dari
// server; mode ID harus byte-identik dengan fixture/template hari ini.
// Mengunci tugas terjemahan prosa server 7 Des 2026.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { langOf, bodyLang, translateDateLabel } from '../server-i18n.mjs';
import { buildMoneyFraming, buildSimpleExplanation, computeVerdict } from '../verdict.mjs';
import { demoCheckFor, DEMO_CHECKS, BONK_MINT } from '../demo-data.mjs';

const ID_BLOCK = ['WASPADA', 'RISIKO', 'tidak bisa', 'adalah', 'contoh', 'diperiksa', 'Mode demo', 'Paling meyakinkan', 'Des ', 'berisiko', 'Jangan', 'Tetap', 'tidak diketahui', 'Tidak diketahui', 'hari', 'jual', 'harga', 'naik', 'turun', 'tetap, bukan'];
const hasIdProse = (s) => ID_BLOCK.some((w) => String(s).includes(w));

// langOf: default 'id' tanpa header; 'en' bila Accept-Language diawali en.
test('langOf default id, en bila header diawali en', () => {
  assert.equal(langOf({}), 'id');
  assert.equal(langOf({ headers: {} }), 'id');
  assert.equal(langOf({ headers: { 'accept-language': 'en-US,en;q=0.9' } }), 'en');
  assert.equal(langOf({ headers: { 'accept-language': 'en' } }), 'en');
  assert.equal(langOf({ headers: { 'accept-language': 'EN-gb' } }), 'en');
  assert.equal(langOf({ headers: { 'accept-language': 'id-ID,id;q=0.9' } }), 'id');
  assert.equal(langOf({ headers: { 'accept-language': 'fr-FR' } }), 'id');
});

test('bodyLang: lang body menang, lalu header, lalu id', () => {
  assert.equal(bodyLang({ lang: 'en' }, {}), 'en');
  assert.equal(bodyLang({ lang: 'id' }, { headers: { 'accept-language': 'en' } }), 'id');
  assert.equal(bodyLang({ lang: 'xx' }, { headers: { 'accept-language': 'en' } }), 'en');
  assert.equal(bodyLang(null, { headers: { 'accept-language': 'en' } }), 'en');
  assert.equal(bodyLang({}, {}), 'id');
});

// Money framing EN: nilai persis.
test('buildMoneyFraming EN nilai persis', () => {
  assert.equal(buildMoneyFraming(0, 'en'), 'Rp100,000 invested yesterday is now worth about Rp100,000 — unchanged in 24 hours.');
  assert.equal(buildMoneyFraming(-50, 'en'), 'Rp100,000 invested yesterday is now worth about Rp50,000 — down 50.0% in 24 hours.');
  assert.equal(buildMoneyFraming(10.8, 'en'), 'Rp100,000 invested yesterday is now worth about Rp110,800 — up 10.8% in 24 hours.');
  assert.equal(buildMoneyFraming(null, 'en'), null);
  assert.equal(buildMoneyFraming(0), 'Rp100 ribu yang masuk kemarin, nilainya sekarang sekitar Rp100.000 — tidak berubah dalam 24 jam.');
  assert.equal(buildMoneyFraming(-50), 'Rp100 ribu yang masuk kemarin, nilainya sekarang sekitar Rp50.000 — turun 50,0% dalam 24 jam.');
});

// translateDateLabel bolak-balik persis.
test('translateDateLabel ID<->EN bolak-balik', () => {
  assert.equal(translateDateLabel('6 Des 2026, 09:41 WIB', 'en'), 'Dec 6, 2026, 09:41 WIB');
  assert.equal(translateDateLabel('Dec 6, 2026, 09:41 WIB', 'id'), '6 Des 2026, 09:41 WIB');
  assert.equal(translateDateLabel('1 Des', 'en'), 'Dec 1');
  assert.equal(translateDateLabel('Dec 1', 'id'), '1 Des');
  assert.equal(translateDateLabel('09:41 WIB', 'en'), '09:41 WIB');
  assert.equal(translateDateLabel('bukan label', 'en'), 'bukan label');
});

// --- Uji HTTP end-to-end terhadap server demo ---
const PORT = 31100 + Math.floor(Math.random() * 800);
const BASE = `http://127.0.0.1:${PORT}`;
async function get(path, lang) {
  const r = await fetch(BASE + path, { headers: lang ? { 'Accept-Language': lang } : {} });
  return { status: r.status, json: await r.json() };
}
async function withServer(fn) {
  const env = { ...process.env, PORT: String(PORT) };
  delete env.COINGECKO_API_KEY;
  const child = spawn('node', ['server.mjs'], {
    cwd: new URL('..', import.meta.url).pathname,
    env, stdio: 'ignore',
  });
  try {
    let up = false;
    for (let i = 0; i < 40 && !up; i++) {
      try { up = (await get('/api/status')).status === 200; } catch { /* belum siap */ }
      if (!up) await new Promise((r) => setTimeout(r, 250));
    }
    assert.equal(up, true, 'server tidak naik');
    await fn();
  } finally {
    child.kill('SIGTERM');
    await Promise.race([once(child, 'exit'), new Promise((r) => setTimeout(r, 3000))]);
  }
}

test('EN serve demo check Bonk: tanpa prosa Indonesia; ID: identik fixture', async () => {
  await withServer(async () => {
    const fixture = DEMO_CHECKS[BONK_MINT];
    const id = await get(`/api/check?address=${BONK_MINT}`, 'id');
    assert.equal(id.status, 200);
    // ID byte-identik dengan fixture hari ini.
    assert.equal(id.json.conclusion, fixture.conclusion);
    assert.equal(id.json.moneyFraming, fixture.moneyFraming);
    assert.deepEqual(id.json.unknownLines, fixture.unknownLines);
    assert.deepEqual(id.json.breakdown, fixture.breakdown);
    assert.equal(id.json.fetchedAtLabel, fixture.fetchedAtLabel);

    const en = await get(`/api/check?address=${BONK_MINT}`, 'en');
    assert.equal(en.status, 200);
    assert.equal(en.json.score, fixture.score);
    assert.equal(en.json.verdict, fixture.verdict);
    const prose = [en.json.conclusion, en.json.moneyFraming, ...en.json.unknownLines,
      ...en.json.breakdown.map((b) => b.reason)].join(' | ');
    assert.equal(hasIdProse(prose), false, 'prosa ID lolos di EN: ' + prose);
    assert.match(en.json.fetchedAtLabel, /Dec 6, 2026/);
    assert.match(en.json.conclusion, /Bonk/);
    assert.match(en.json.moneyFraming, /Rp111,000/);
    // Breakdown dibangun ulang dari sinyal yang sama: poin + urutan sama.
    assert.deepEqual(en.json.breakdown.map((b) => b.points), fixture.breakdown.map((b) => b.points));
    assert.deepEqual(en.json.breakdown, computeVerdict(fixture.signals, 'en').breakdown);
  });
});

test('EN serve demo check generik: kesimpulan ikut terjemah (nama contoh)', async () => {
  await withServer(async () => {
    const genericAddr = '11111111111111111111111111111111';
    const fixture = demoCheckFor(genericAddr);
    assert.equal(fixture.generic, true);
    const en = await get(`/api/check?address=${genericAddr}`, 'en');
    assert.equal(en.status, 200);
    const prose = [en.json.conclusion, en.json.moneyFraming, ...en.json.unknownLines].join(' | ');
    assert.equal(hasIdProse(prose), false, 'prosa ID lolos di EN generik: ' + prose);
    assert.match(en.json.conclusion, /Token Contoh is high risk/);
    assert.match(en.json.unknownLines[0], /fixed examples, not live data/);
    const id = await get(`/api/check?address=${genericAddr}`, 'id');
    assert.equal(id.json.conclusion, fixture.conclusion);
    assert.deepEqual(id.json.unknownLines, fixture.unknownLines);
  });
});

test('explain EN tanpa kalimat Indonesia; ID identik template', async () => {
  await withServer(async () => {
    await get(`/api/check?address=${BONK_MINT}`, 'id');
    const en = await get(`/api/explain?address=${BONK_MINT}`, 'en');
    assert.equal(en.status, 200);
    const all = en.json.lines.map((l) => l.title + ' ' + l.body).join(' | ');
    assert.equal(hasIdProse(all), false, 'prosa ID lolos di explain EN: ' + all);
    const entry = DEMO_CHECKS[BONK_MINT];
    const id = await get(`/api/explain?address=${BONK_MINT}`, 'id');
    assert.deepEqual(id.json.lines, buildSimpleExplanation(
      { name: entry.token.name, verdict: entry.verdict, signals: entry.signals }, 'id'));
  });
});

test('quote reason EN; tanpa header default ID', async () => {
  await withServer(async () => {
    const en = await get(`/api/quote?inputMint=${BONK_MINT}&amount=100000000`, 'en');
    assert.equal(en.json.available, false);
    assert.match(en.json.reason, /demo mode/i);
    assert.equal(hasIdProse(en.json.reason), false);
    const id = await get(`/api/quote?inputMint=${BONK_MINT}&amount=100000000`);
    assert.match(id.json.reason, /Mode demo/);
  });
});
