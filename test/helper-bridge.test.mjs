// Tes jalur helper CoinGecko (COINGECKO_VIA_HELPER=1): server memanggil
// helper konektor terdaftar lewat subprocess, tanpa kunci di env. Helper
// di sini PALSU (ditulis ke HOME temporer) dan menjawab dengan data kaleng
// berbentuk respons Pro API asli — membuktikan kabelnya (cgGet -> parse ->
// memo + chart), bukan jaringan CoinGecko. RPC/RugCheck/GoPlus tetap asli
// (publik, best-effort) sehingga asersi hanya memakai field dari CoinGecko.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { once } from 'node:events';

const APP_DIR = new URL('..', import.meta.url).pathname;
const MINT = 'DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263';
const POOL = '5zpyutJu9ee6jFymDGoK7F6S5Kczqtc9FomP3ueKuyA9';

const FAKE_HELPER = `#!/usr/bin/env python3
import json, sys, time
MINT = "${MINT}"
POOL = "${POOL}"
NOW = int(time.time())
def ohlcv(n, step):
    base = NOW - n * step
    return {"data": {"attributes": {"ohlcv_list": [[base + i * step, 0.0000018, 0.0000019, 0.0000017, 0.0000019] for i in range(n)]}}}
INFO = {"data": {"attributes": {
    "symbol": "BONK", "name": "Bonk", "decimals": 5,
    "coingecko_coin_id": "bonk",
    "image_url": "https://coin-images.coingecko.com/coins/images/28600/large/bonk.jpg?1696527587",
    "holders": {"count": 1015226, "distribution_percentage": {"top_10": 40.8}},
    "developer_holding_percentage": 0,
}}}
TOKEN = {"data": {"attributes": {"total_reserve_in_usd": 190199, "price_usd": 0.0000019}}}
HOLDERS = {"data": {"attributes": {"holders": [
    {"address": "Holder" + str(i), "percentage": 4.08} for i in range(1, 11)
]}}}
POOL_ATTRS = {"reserve_in_usd": 190199, "pool_created_at": "2026-05-01T00:00:04Z",
              "price_change_percentage": {"h24": 10.7}}
SEARCH = {"data": [{"id": "solana_" + POOL,
                    "relationships": {"base_token": {"data": {"id": "solana_" + MINT}},
                                      "dex": {"data": {"id": "raydium"}}},
                    "attributes": dict(POOL_ATTRS)}]}
POOL_DETAIL = {"data": {"id": "solana_" + POOL,
                        "relationships": {"dex": {"data": {"id": "raydium"}}},
                        "attributes": dict(POOL_ATTRS)}}
PRICE = {"data": {"attributes": {
    "token_prices": {MINT: 0.0000019},
    "h24_price_change_percentage": {MINT: 10.7},
}}}
def main(argv):
    p = argv[2] if len(argv) > 2 else ""
    if "ohlcv/hour" in p: out = ohlcv(24, 3600)
    elif "ohlcv/day" in p: out = ohlcv(7, 86400)
    elif p.endswith("/info"): out = INFO
    elif p.endswith("/top_holders"): out = HOLDERS
    elif "search/pools" in p: out = SEARCH
    elif "token_price/" in p: out = PRICE
    elif "/pools/" in p: out = POOL_DETAIL
    elif "/tokens/" in p: out = TOKEN
    else:
        print("HTTP 404: {}", file=sys.stderr)
        return 1
    print(json.dumps(out))
    return 0
if __name__ == "__main__":
    sys.exit(main(sys.argv))
`;

function getJson(base, path, headers = {}) {
  return new Promise((resolve, reject) => {
    const req = http.get(base + path, { headers }, (res) => {
      let buf = '';
      res.on('data', (c) => { buf += c; });
      res.on('end', () => {
        try { resolve(JSON.parse(buf)); } catch (e) { reject(new Error('bukan JSON: ' + buf.slice(0, 120))); }
      });
    });
    req.on('error', reject);
    req.setTimeout(120000, () => req.destroy(new Error('timeout')));
  });
}

test('jalur helper: cek Bonk live dari data kaleng (recorded=false, chart 24+7)', async () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'pharos-helper-'));
  const home = path.join(tmp, 'home');
  const helperDir = path.join(home, 'workspace/custom-connectors/custom.coingecko/bin');
  fs.mkdirSync(helperDir, { recursive: true });
  fs.writeFileSync(path.join(helperDir, 'coingecko.py'), FAKE_HELPER);
  const appDir = path.join(tmp, 'app');
  fs.mkdirSync(appDir);
  for (const f of ['server.mjs', 'verdict.mjs', 'live-check.mjs', 'server-i18n.mjs', 'demo-data.mjs']) {
    fs.copyFileSync(path.join(APP_DIR, f), path.join(appDir, f));
  }
  fs.cpSync(path.join(APP_DIR, 'public'), path.join(appDir, 'public'), { recursive: true });

  const port = 33000 + Math.floor(Math.random() * 400);
  const base = `http://127.0.0.1:${port}`;
  const env = { ...process.env, HOME: home, PORT: String(port), COINGECKO_VIA_HELPER: '1' };
  delete env.COINGECKO_API_KEY;
  const child = spawn('node', ['server.mjs'], { cwd: appDir, env, stdio: 'ignore' });
  try {
    let up = false;
    for (let i = 0; i < 40 && !up; i++) {
      try { await getJson(base, '/api/status'); up = true; } catch { /* belum siap */ }
      if (!up) await new Promise((r) => setTimeout(r, 250));
    }
    assert.equal(up, true, 'server tidak naik');
    const status = await getJson(base, '/api/status');
    assert.equal(status.mode, 'live', 'jalur helper harus mode live tanpa kunci env');
    const check = await getJson(base, `/api/check?address=${MINT}`, { 'Accept-Language': 'en' });
    assert.equal(check.recorded, false, 'cek helper harus live (recorded=false)');
    assert.equal(check.token.symbol, 'BONK', 'simbol harus dari data kaleng CoinGecko');
    assert.ok(['LOW', 'WATCH', 'HIGH', 'UNKNOWN'].includes(check.verdict), 'verdict harus ada');
    assert.ok(Array.isArray(check.evidence) && check.evidence.length >= 7, 'evidence minimal 7 baris');
    assert.ok(check.moneyFraming, 'moneyFraming harus ada dari harga kaleng');
    assert.equal(check.chart.hour.length, 24, 'chart 24 jam harus 24 titik');
    assert.equal(check.chart.day.length, 7, 'chart 7 hari harus 7 titik');
  } finally {
    child.kill('SIGTERM');
    await Promise.race([once(child, 'exit'), new Promise((r) => setTimeout(r, 3000))]);
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});
