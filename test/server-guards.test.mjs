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
    // Body dibuang sebagai {}: settings menganggapnya update kosong (no-op)
    // dan menjawab 200 — yang diregresi di sini adalah koneksi selamat
    // dengan status HTTP utuh (dulu: ECONNRESET tanpa jawaban).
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
