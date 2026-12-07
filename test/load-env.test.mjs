// Tes pemuat .env: langkah mode live di README (salin .env.example -> .env,
// isi kunci, node server.mjs) harus benar-benar mengaktifkan mode live.
// Mengunci perbaikan 7 Des 2026: server sebelumnya tidak pernah membaca .env,
// jadi judge yang mengikuti README akan diam-diam dapat mode demo.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { once } from 'node:events';

const APP_DIR = new URL('..', import.meta.url).pathname;

function stage(withEnv) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pharos-env-'));
  for (const f of ['server.mjs', 'verdict.mjs', 'live-check.mjs', 'server-i18n.mjs', 'demo-data.mjs']) {
    fs.copyFileSync(path.join(APP_DIR, f), path.join(dir, f));
  }
  fs.cpSync(path.join(APP_DIR, 'public'), path.join(dir, 'public'), { recursive: true });
  if (withEnv) {
    fs.writeFileSync(path.join(dir, '.env'), '# komentar\n\nCOINGECKO_API_KEY="dummy-key-untuk-tes"\nPORT=3000\n');
  }
  return dir;
}

async function boot(dir, port) {
  const env = { ...process.env, PORT: String(port) };
  delete env.COINGECKO_API_KEY;
  delete env.SOLANA_RPC_URL;
  const child = spawn('node', ['server.mjs'], { cwd: dir, env, stdio: 'ignore' });
  const base = `http://127.0.0.1:${port}`;
  let up = false;
  for (let i = 0; i < 40 && !up; i++) {
    try {
      up = await new Promise((resolve) => {
        const req = http.get(base + '/api/status', (res) => { res.resume(); resolve(res.statusCode === 200); });
        req.on('error', () => resolve(false));
        req.setTimeout(2000, () => req.destroy());
      });
    } catch { /* belum siap */ }
    if (!up) await new Promise((r) => setTimeout(r, 250));
  }
  assert.equal(up, true, 'server tidak naik');
  const mode = await new Promise((resolve, reject) => {
    http.get(base + '/api/status', (res) => {
      let buf = '';
      res.on('data', (c) => { buf += c; });
      res.on('end', () => resolve(JSON.parse(buf).mode));
    }).on('error', reject);
  });
  return { child, mode };
}

test('.env berisi kunci -> mode live; tanpa .env -> mode demo', async () => {
  const portA = 32000 + Math.floor(Math.random() * 400);
  const portB = 32500 + Math.floor(Math.random() * 400);
  const dirA = stage(true);
  const dirB = stage(false);
  let runA; let runB;
  try {
    runA = await boot(dirA, portA);
    assert.equal(runA.mode, 'live', '.env tidak memuat kunci (mode harus live)');
    runB = await boot(dirB, portB);
    assert.equal(runB.mode, 'demo', 'tanpa .env mode harus demo');
  } finally {
    for (const run of [runA, runB]) {
      if (run) { run.child.kill('SIGTERM'); await Promise.race([once(run.child, 'exit'), new Promise((r) => setTimeout(r, 3000))]); }
    }
    fs.rmSync(dirA, { recursive: true, force: true });
    fs.rmSync(dirB, { recursive: true, force: true });
  }
});
