// Logo koin di kartu Bandingkan + baris Pantauan: server menyertakan
// imageUrl (fixture demo + entri watch dari hasil cek). Huruf fallback
// tetap untuk token tanpa imageUrl (XYZ, WIF, Meme Alpha/Beta).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import http from 'node:http';
import { once } from 'node:events';
import { demoCompareFor, DEMO_COMPARE, BONK_MINT, DEMO_MINT } from '../demo-data.mjs';

const PORT = 35000 + Math.floor(Math.random() * 900);
const BASE = `http://127.0.0.1:${PORT}`;

function getJson(path) {
  return new Promise((resolve, reject) => {
    const req = http.get(BASE + path, (res) => {
      let buf = '';
      res.on('data', (c) => { buf += c; });
      res.on('end', () => resolve({ status: res.statusCode, json: JSON.parse(buf) }));
    });
    req.on('error', reject);
    req.setTimeout(5000, () => req.destroy(new Error('timeout')));
  });
}

function postJson(path, obj) {
  return new Promise((resolve, reject) => {
    const body = JSON.stringify(obj);
    const req = http.request(BASE + path, { method: 'POST', headers: { 'content-type': 'application/json' } }, (res) => {
      let buf = '';
      res.on('data', (c) => { buf += c; });
      res.on('end', () => resolve({ status: res.statusCode, json: JSON.parse(buf) }));
    });
    req.on('error', reject);
    req.setTimeout(5000, () => req.destroy(new Error('timeout')));
    req.write(body);
    req.end();
  });
}

test('fixture bandingkan: Bonk + POPCAT berlogo, WIF/XYZ huruf', () => {
  // demoCompareFor menyaring alamat yang dibandingkan sendiri; Bonk dibaca
  // dari fixture mentah (di UI, kartu "token ini" datang dari hasil cek).
  const bonk = DEMO_COMPARE[BONK_MINT].find((x) => x.symbol === 'BONK');
  const bonkItems = demoCompareFor(BONK_MINT);
  const popcat = bonkItems.find((x) => x.symbol === 'POPCAT');
  const wif = bonkItems.find((x) => x.symbol === 'WIF');
  assert.match(bonk.imageUrl, /coin-images\.coingecko\.com/);
  assert.match(popcat.imageUrl, /assets\.geckoterminal\.com/);
  assert.equal(wif.imageUrl, undefined);
  const xyzItems = demoCompareFor(DEMO_MINT);
  assert.equal(DEMO_COMPARE[DEMO_MINT].find((x) => x.symbol === 'XYZ').imageUrl, undefined);
  assert.equal(xyzItems.find((x) => x.symbol === 'ALPHA').imageUrl, undefined);
});

test('API bandingkan + pantauan menyertakan imageUrl', async () => {
  const env = { ...process.env, PORT: String(PORT) };
  delete env.COINGECKO_API_KEY;
  const child = spawn('node', ['server.mjs'], {
    cwd: new URL('..', import.meta.url).pathname,
    env, stdio: 'ignore',
  });
  try {
    let up = false;
    for (let i = 0; i < 40 && !up; i++) {
      try { up = (await getJson('/api/status')).status === 200; } catch { /* belum siap */ }
      if (!up) await new Promise((r) => setTimeout(r, 250));
    }
    assert.equal(up, true, 'server tidak naik');
    const cmp = await getJson(`/api/compare?address=${BONK_MINT}`);
    assert.equal(cmp.status, 200);
    const popcat = cmp.json.items.find((x) => x.symbol === 'POPCAT');
    assert.match(popcat.imageUrl, /assets\.geckoterminal\.com/);
    const w = await postJson('/api/watch', { address: BONK_MINT });
    assert.equal(w.status, 200);
    const watch = await getJson('/api/watch');
    const entry = watch.json.watch.find((x) => x.address === BONK_MINT);
    assert.ok(entry, 'entri pantauan Bonk harus ada');
    assert.match(entry.imageUrl, /coin-images\.coingecko\.com/);
  } finally {
    child.kill('SIGTERM');
    await Promise.race([once(child, 'exit'), new Promise((r) => setTimeout(r, 3000))]);
  }
});
