// Tes pengaman server: input yang dulu mematikan proses (body JSON null,
// path '//') harus dijawab 400 dan server harus tetap hidup.
// Mengunci perbaikan F1 + F2 dari audit 7 Des 2026.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import http from 'node:http';
import { once } from 'node:events';

const PORT = 31000 + Math.floor(Math.random() * 900);
const BASE = `http://127.0.0.1:${PORT}`;

function raw(path, { method = 'GET', body = null } = {}) {
  return new Promise((resolve, reject) => {
    const req = http.request(BASE + path, { method }, (res) => {
      let buf = '';
      res.on('data', (c) => { buf += c; });
      res.on('end', () => resolve({ status: res.statusCode, buf }));
    });
    req.on('error', reject);
    req.setTimeout(5000, () => req.destroy(new Error('timeout')));
    if (body !== null) req.write(body);
    req.end();
  });
}

test('body JSON null dan path // tidak mematikan server', async () => {
  const env = { ...process.env, PORT: String(PORT) };
  delete env.COINGECKO_API_KEY;
  const child = spawn('node', ['server.mjs'], {
    cwd: new URL('..', import.meta.url).pathname,
    env, stdio: 'ignore',
  });
  try {
    // Tunggu server siap.
    let up = false;
    for (let i = 0; i < 40 && !up; i++) {
      try { up = (await raw('/api/status')).status === 200; } catch { /* belum siap */ }
      if (!up) await new Promise((r) => setTimeout(r, 250));
    }
    assert.equal(up, true, 'server tidak naik');

    for (const p of ['/api/settings', '/api/watch', '/api/watch/threshold', '/api/alerts/read']) {
      const r = await raw(p, { method: 'POST', body: 'null' });
      assert.ok(r.status >= 200 && r.status < 500, `${p} menjawab ${r.status}`);
      const alive = await raw('/api/status');
      assert.equal(alive.status, 200, `server mati setelah body null ke ${p}`);
    }

    const slash = await raw('//');
    assert.equal(slash.status, 400, 'GET // harus 400');
    const alive2 = await raw('/api/status');
    assert.equal(alive2.status, 200, 'server mati setelah GET //');
    assert.equal(child.exitCode, null, 'proses server keluar');
  } finally {
    child.kill('SIGTERM');
    await Promise.race([once(child, 'exit'), new Promise((r) => setTimeout(r, 3000))]);
  }
});

test('body >64KB dijawab status HTTP, bukan koneksi putus (R2-B1)', async () => {
  const port = 32000 + Math.floor(Math.random() * 900);
  const base = `http://127.0.0.1:${port}`;
  const call = (p, { method = 'GET', body = null } = {}) => new Promise((resolve, reject) => {
    const req = http.request(base + p, { method }, (res) => {
      let buf = '';
      res.on('data', (c) => { buf += c; });
      res.on('end', () => resolve({ status: res.statusCode, buf }));
    });
    req.on('error', reject);
    req.setTimeout(5000, () => req.destroy(new Error('timeout')));
    if (body !== null) req.write(body);
    req.end();
  });
  const env = { ...process.env, PORT: String(port) };
  delete env.COINGECKO_API_KEY;
  const child = spawn('node', ['server.mjs'], {
    cwd: new URL('..', import.meta.url).pathname,
    env, stdio: 'ignore',
  });
  try {
    let up = false;
    for (let i = 0; i < 40 && !up; i++) {
      try { up = (await call('/api/status')).status === 200; } catch { /* belum siap */ }
      if (!up) await new Promise((r) => setTimeout(r, 250));
    }
    assert.equal(up, true, 'server tidak naik');
    const bigBody = JSON.stringify({ alertsEnabled: true, pad: 'x'.repeat(70000) });
    // Body >64KB ditandai BAD_BODY dan dijawab 400 — yang diregresi di sini
    // adalah koneksi selamat dengan status HTTP utuh (dulu: ECONNRESET
    // tanpa jawaban). Sebelum F6, body besar dinormalkan ke {} dan lolos 200.
    const r = await call('/api/settings', { method: 'POST', body: bigBody });
    assert.ok(r.status >= 200 && r.status < 500, `body besar harus dijawab status HTTP, dapat ${r.status}`);
    const alive = await call('/api/status');
    assert.equal(alive.status, 200, 'server mati setelah body besar');
    assert.equal(child.exitCode, null, 'proses server keluar');
  } finally {
    child.kill('SIGTERM');
    await Promise.race([once(child, 'exit'), new Promise((r) => setTimeout(r, 3000))]);
  }
});

test('F5/F6/F7/F9: body salah tipe 400, threshold ketat, logo tolak port, trailing slash', async () => {
  const port = 34000 + Math.floor(Math.random() * 900);
  const base = `http://127.0.0.1:${port}`;
  const call = (p, { method = 'GET', body = null } = {}) => new Promise((resolve, reject) => {
    const req = http.request(base + p, { method }, (res) => {
      let buf = '';
      res.on('data', (c) => { buf += c; });
      res.on('end', () => resolve({ status: res.statusCode, buf }));
    });
    req.on('error', reject);
    req.setTimeout(5000, () => req.destroy(new Error('timeout')));
    if (body !== null) req.write(body);
    req.end();
  });
  const env = { ...process.env, PORT: String(port) };
  delete env.COINGECKO_API_KEY;
  const child = spawn('node', ['server.mjs'], {
    cwd: new URL('..', import.meta.url).pathname,
    env, stdio: 'ignore',
  });
  try {
    let up = false;
    for (let i = 0; i < 40 && !up; i++) {
      try { up = (await call('/api/status')).status === 200; } catch { /* belum siap */ }
      if (!up) await new Promise((r) => setTimeout(r, 250));
    }
    assert.equal(up, true, 'server tidak naik');

    // F6: body JSON salah tipe / rusak -> 400, bukan 200 diam-diam.
    for (const bad of ['null', '[1,2]', '"x"', '42', 'true', '{rusak']) {
      const r = await call('/api/settings', { method: 'POST', body: bad });
      assert.equal(r.status, 400, `settings body ${bad} harus 400, dapat ${r.status}`);
      const r2 = await call('/api/alerts/read', { method: 'POST', body: bad });
      assert.equal(r2.status, 400, `alerts/read body ${bad} harus 400, dapat ${r2.status}`);
    }
    // Body kosong / objek kosong tetap no-op 200 (perilaku lama dipertahankan).
    assert.equal((await call('/api/settings', { method: 'POST', body: '' })).status, 200);
    assert.equal((await call('/api/settings', { method: 'POST', body: '{}' })).status, 200);

    // F5: threshold hanya menerima angka JSON; koersi ditolak.
    const BONK = 'DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263';
    const thr = (v) => call('/api/watch/threshold', { method: 'POST', body: JSON.stringify({ address: BONK, thresholdUsd: v }) });
    for (const bad of [true, [1], '0.001', 0, -5]) {
      const r = await thr(bad);
      assert.equal(r.status, 400, `threshold ${JSON.stringify(bad)} harus 400, dapat ${r.status}`);
    }
    const okNum = await thr(0.001);
    assert.equal(okNum.status, 200, `threshold angka 0.001 harus 200, dapat ${okNum.status}`);
    assert.equal(JSON.parse(okNum.buf).thresholdUsd, 0.001);
    const okNull = await thr(null);
    assert.equal(okNull.status, 200, 'threshold null (hapus) harus 200');
    assert.equal(JSON.parse(okNull.buf).thresholdUsd, null);

    // F7: logo menolak port eksplisit + skema/host di luar allowlist.
    const logo = (u) => call('/api/logo?u=' + encodeURIComponent(u));
    assert.equal((await logo('https://coin-images.coingecko.com:8443/coins/images/28600/large/bonk.jpg')).status, 400);
    assert.equal((await logo('http://coin-images.coingecko.com/coins/images/28600/large/bonk.jpg')).status, 400);
    assert.equal((await logo('https://evil.example.com/x.png')).status, 400);

    // F9: trailing slash dilayani sama seperti tanpa slash.
    const plain = await call('/api/status');
    const slash = await call('/api/status/');
    assert.equal(slash.status, 200, `GET /api/status/ harus 200, dapat ${slash.status}`);
    assert.equal(JSON.parse(slash.buf).mode, JSON.parse(plain.buf).mode);
    assert.equal((await call('/api/history/')).status, 200);
    const alive = await call('/api/status');
    assert.equal(alive.status, 200, 'server mati setelah rangkaian F5/F6/F7/F9');
    assert.equal(child.exitCode, null, 'proses server keluar');
  } finally {
    child.kill('SIGTERM');
    await Promise.race([once(child, 'exit'), new Promise((r) => setTimeout(r, 3000))]);
  }
});
