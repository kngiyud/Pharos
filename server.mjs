// Pharos — server proxy + API.
// Node.js modul bawaan SAJA (tanpa npm install).
// Semua panggilan CoinGecko/RPC/RugCheck/Jupiter terjadi di SISI SERVER.
// Kunci CoinGecko dibaca dari env COINGECKO_API_KEY, tidak pernah dikirim ke
// browser, tidak pernah di-log, dan tidak pernah muncul di respons API
// (dijaga oleh sendJson). Tanpa kunci -> mode demo (data contoh, ditandai).
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { execFile } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import {
  computeVerdict, buildSimpleExplanation, diffChecks, detectAlerts, detectThresholdCross, renderAlertText, VERDICT_LABELS,
} from './verdict.mjs';
import {
  langOf, bodyLang, tr, compareFew, fmtPrice, formatDateLabel, formatChartHourLabel, formatChartDayLabel,
  translateDateLabel, translateDemoCheck, translateServedAlert,
} from './server-i18n.mjs';
import { parseLiveCheck, mapAuthority } from './live-check.mjs';
import {
  DEMO_TIME, DEMO_TIME_LABEL, DEMO_CHECKS, DEMO_HISTORY, DEMO_WATCH,
  DEMO_ALERTS, demoCandidates, demoCheckFor, demoCompareFor,
} from './demo-data.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PUBLIC_DIR = path.join(__dirname, 'public');
const DATA_FILE = path.join(__dirname, 'data.json');
// Muat .env (bila ada) ke process.env — tanpa dependensi, sesuai langkah
// mode live di README. Hanya baris KEY=VALUE sederhana; komentar (#) dan
// baris kosong dilewati; nilai boleh dikutip. Environment yang sudah disetel
// tidak ditimpa. File .env ditutupi .gitignore dan tidak pernah dibaca klien.
try {
  const envText = fs.readFileSync(path.join(__dirname, '.env'), 'utf8');
  for (const line of envText.split('\n')) {
    const s = line.trim();
    if (!s || s.startsWith('#')) continue;
    const eq = s.indexOf('=');
    if (eq <= 0) continue;
    const key = s.slice(0, eq).trim();
    if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(key)) continue;
    if (process.env[key] !== undefined && process.env[key] !== '') continue;
    let val = s.slice(eq + 1).trim();
    if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) val = val.slice(1, -1);
    process.env[key] = val;
  }
} catch { /* tidak ada .env: tetap jalan, mode demo bila kunci kosong */ }
const PORT = Number(process.env.PORT || 3000);
const CG_KEY = process.env.COINGECKO_API_KEY || '';
// Jalur DEV-ONLY (default mati, env COINGECKO_VIA_HELPER=1): CoinGecko
// lewat helper konektor terdaftar (custom.coingecko) alih-alih fetch
// langsung. Kunci TIDAK PERNAH transit di proses ini — helper yang
// memegang kredensial lewat koneksi terdaftar dan hanya menjawab GET.
// Dipakai untuk verifikasi live tanpa kunci di env; jalur judge (kunci
// env) tidak berubah. Bila helper tidak ada/gagal, cgGet menjawab gagal
// dengan jujur seperti 401.
const CG_VIA_HELPER = process.env.COINGECKO_VIA_HELPER === '1';
const CG_HELPER = path.join(process.env.HOME || '', 'workspace/custom-connectors/custom.coingecko/bin/coingecko.py');
const CG_HOST = 'https://pro-api.coingecko.com/api/v3';
const RPC_URL = process.env.SOLANA_RPC_URL || 'https://api.mainnet-beta.solana.com';
const MODE = (CG_KEY || CG_VIA_HELPER) ? 'live' : 'demo';
const SOL_MINT = 'So11111111111111111111111111111111111111112';

const BASE58 = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;
const fmtUSD = (n) => '$' + Number(n).toLocaleString('en-US', { maximumFractionDigits: 0 });
const fmtPct = (n) => (n > 0 ? '+' : '') + Number(n).toFixed(1).replace('.', ',') + '%';
// fmtPrice pindah ke server-i18n.mjs (dipakai juga renderAlertText).
const nowLabel = (lang = 'id') => formatDateLabel(new Date(), lang);

// ---------- state ----------
// Pengaturan server: peringatan otomatis + interval pantauan. Default
// alertsEnabled=true, watchIntervalMin=15. Di mode demo in-memory saja
// (saveState() no-op di demo) — konsisten dengan history/watch.
const DEFAULT_SETTINGS = { alertsEnabled: true, watchIntervalMin: 15 };
let state;
if (MODE === 'demo') {
  state = {
    history: structuredClone(DEMO_HISTORY),
    watch: structuredClone(DEMO_WATCH),
    alerts: structuredClone(DEMO_ALERTS),
    alertKeys: new Set(),
    settings: { ...DEFAULT_SETTINGS },
  };
} else {
  state = { history: [], watch: [], alerts: [], alertKeys: new Set(), settings: { ...DEFAULT_SETTINGS } };
  try {
    const saved = JSON.parse(fs.readFileSync(DATA_FILE, 'utf8'));
    state.history = saved.history || [];
    state.watch = saved.watch || [];
    state.alerts = saved.alerts || [];
    state.alertKeys = new Set(saved.alertKeys || []);
    if (saved.settings && typeof saved.settings.alertsEnabled === 'boolean'
      && [5, 15, 30, 60].includes(saved.settings.watchIntervalMin)) {
      state.settings = { ...saved.settings };
    }
  } catch { /* mulai kosong */ }
}
function saveState() {
  if (MODE === 'demo') return;
  try {
    fs.writeFileSync(DATA_FILE, JSON.stringify({
      history: state.history.slice(0, 50),
      watch: state.watch,
      alerts: state.alerts.slice(0, 200),
      alertKeys: [...state.alertKeys].slice(-500),
      settings: state.settings,
    }, null, 2));
  } catch { /* penyimpanan gagal: tetap jalan di memori */ }
}

// ---------- http helpers ----------
async function fetchJson(url, { headers = {}, method = 'GET', body = null, timeoutMs = 8000 } = {}) {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetch(url, { method, headers: { accept: 'application/json', ...headers }, body, signal: ctrl.signal });
    const text = await res.text();
    let json = null;
    try { json = JSON.parse(text); } catch { /* bukan JSON */ }
    return { ok: res.ok, status: res.status, json, text };
  } catch (e) {
    return { ok: false, status: 0, json: null, error: String(e && e.name ? e.name : e) };
  } finally {
    clearTimeout(t);
  }
}

// Allowlist path CoinGecko — tidak ada path lain yang boleh dipanggil.
const CG_ALLOW = [
  '/onchain/search/pools',
  '/onchain/networks/solana/tokens/',
  '/onchain/networks/solana/pools/',
  '/onchain/simple/networks/solana/token_price/',
  '/onchain/pools/megafilter',
  '/onchain/categories/',
];
async function cgGet(path, params = {}) {
  if (!CG_ALLOW.some((p) => path === p || path.startsWith(p))) {
    return { ok: false, status: 400, json: null, error: 'path tidak diizinkan' };
  }
  if (CG_VIA_HELPER) return cgGetViaHelper(path, params);
  const qs = new URLSearchParams(params).toString();
  const url = CG_HOST + path + (qs ? '?' + qs : '');
  return fetchJson(url, { headers: { 'x-cg-pro-api-key': CG_KEY } });
}

// CoinGecko via helper konektor terdaftar: subprocess `coingecko.py get`,
// stdout JSON. Bentuk hasil sama dengan fetchJson.
function cgGetViaHelper(path, params = {}) {
  return new Promise((resolve) => {
    const args = ['get', path];
    for (const [k, v] of Object.entries(params)) args.push('--param', `${k}=${v}`);
    execFile('python3', [CG_HELPER, ...args], { timeout: 30000, maxBuffer: 1024 * 1024 }, (err, stdout, stderr) => {
      if (err) {
        const m = String(stderr || '').match(/HTTP (\d+)/);
        resolve({ ok: false, status: m ? Number(m[1]) : 0, json: null, error: m ? `HTTP ${m[1]}` : 'helper CoinGecko gagal' });
        return;
      }
      try {
        resolve({ ok: true, status: 200, json: JSON.parse(stdout) });
      } catch {
        resolve({ ok: false, status: 0, json: null, error: 'helper: JSON tidak valid' });
      }
    });
  });
}

async function rpcGetAccountInfo(mint) {
  const r = await fetchJson(RPC_URL, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'getAccountInfo', params: [mint, { encoding: 'jsonParsed' }] }),
    timeoutMs: 8000,
  });
  if (!r.ok || !r.json) return { ok: false, value: null };
  return { ok: true, value: r.json.result ? r.json.result.value : null };
}

async function rugCheck(mint) {
  const r = await fetchJson(`https://api.rugcheck.xyz/v1/tokens/${mint}/report`, { timeoutMs: 6000 });
  if (!r.ok || !r.json) return { ok: false, data: null };
  return { ok: true, data: r.json };
}

async function jupiterQuote(inputMint, amount) {
  // Jupiter Ultra menjawab dari VM ini (terverifikasi 7 Des 2026, tanpa kunci:
  // kuote 1.000 BONK -> outAmount 30.692 lamport, dampak harga 0,003%,
  // 5 panggilan berurutan semua 200). v6 (quote-api.jup.ag) tidak menjawab
  // dari VM ini (curl 000) — dipertahankan sebagai cadangan. Hanya field
  // kuote yang diambil; field `transaction` tidak pernah dibaca/diteruskan
  // — tidak ada jalur eksekusi.
  const pct = (v) => { const n = Number(v); return Number.isFinite(n) ? String(Math.round(n * 10000) / 10000) : '—'; };
  const labelsOf = (plan) => [...new Set((plan || []).map((r) => r?.swapInfo?.label).filter(Boolean))].slice(0, 3);
  const ultraUrl = `https://api.jup.ag/ultra/v1/order?inputMint=${encodeURIComponent(inputMint)}&outputMint=${SOL_MINT}&amount=${encodeURIComponent(amount)}&slippageBps=50`;
  const u = await fetchJson(ultraUrl, { timeoutMs: 8000 });
  if (u.ok && u.json && typeof u.json.outAmount === 'string' && u.json.outAmount !== '0') {
    return { ok: true, source: 'Jupiter Ultra', inAmount: u.json.inAmount, outAmount: u.json.outAmount, priceImpactPct: pct(u.json.priceImpactPct), routePlan: (u.json.routePlan || []).length, routeLabels: labelsOf(u.json.routePlan) };
  }
  const v6Url = `https://quote-api.jup.ag/v6/quote?inputMint=${encodeURIComponent(inputMint)}&outputMint=${SOL_MINT}&amount=${encodeURIComponent(amount)}&slippageBps=50`;
  const r = await fetchJson(v6Url, { timeoutMs: 8000 });
  if (!r.ok || !r.json || !r.json.outAmount) return { ok: false, data: null };
  return { ok: true, source: 'Jupiter v6', inAmount: r.json.inAmount, outAmount: r.json.outAmount, priceImpactPct: pct(r.json.priceImpactPct), routePlan: (r.json.routePlan || []).length, routeLabels: labelsOf(r.json.routePlan) };
}

async function goplusCheck(mint) {
  // GoPlus token security Solana — tanpa kunci, best-effort. Endpoint ini
  // TIDAK punya field honeypot; yang diberikannya adalah flag otoritas +
  // metadata. Gagal menjawab = suplemen tidak tersedia, bukan bukti apa pun.
  const r = await fetchJson(`https://api.gopluslabs.io/api/v1/solana/token_security?contract_addresses=${encodeURIComponent(mint)}`, { timeoutMs: 6000 });
  if (!r.ok || !r.json || r.json.code !== 1 || !r.json.result || !r.json.result[mint]) return { ok: false, data: null };
  return { ok: true, data: r.json.result[mint] };
}

async function simulateSell(mint, holders, decimals) {
  // Bukti langsung "bisa dijual": transaksi jual dari Jupiter Ultra atas nama
  // holder asli, dieksekusi SIMULASI di RPC (sigVerify false — tanpa tanda
  // tangan, tanpa broadcast, tanpa kunci). Transaksi hanya dibaca untuk
  // simulasi, tidak pernah ditandatangani. Total gagal = unavailable, dan
  // itu BUKAN vonis honeypot. Tidak pernah melempar: kegagalan apa pun
  // menjadi unavailable supaya satu suplemen tidak menggagalkan pemeriksaan.
  try {
    if (!Array.isArray(holders) || holders.length === 0 || !Number.isFinite(decimals)) return { status: 'unavailable', reason: 'no-holder-data' };
    const rpcPost = (body) => fetchJson(RPC_URL, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body), timeoutMs: 8000 });
    let attempts = 0;
    for (const h of holders.filter((x) => x?.label !== 'LP').slice(0, 6)) {
      const bal = Number(h?.amount);
      if (!Number.isFinite(bal) || bal <= 0) continue;
      const amount = String(Math.floor(Math.min(1000, bal * 0.01) * 10 ** decimals));
      if (amount === '0') continue;
      attempts++;
      const u = `https://api.jup.ag/ultra/v1/order?inputMint=${encodeURIComponent(mint)}&outputMint=${SOL_MINT}&amount=${amount}&taker=${encodeURIComponent(h.address)}&slippageBps=50`;
      const o = await fetchJson(u, { timeoutMs: 8000 });
      if (!o.ok || !o.json?.transaction) continue; // holder miskin SOL / kuote gagal: coba holder berikutnya
      const pre = await rpcPost({ jsonrpc: '2.0', id: 1, method: 'getBalance', params: [h.address] });
      const preLamports = pre.ok ? pre.json?.result?.value ?? null : null;
      const sim = await rpcPost({ jsonrpc: '2.0', id: 2, method: 'simulateTransaction', params: [o.json.transaction, { encoding: 'base64', sigVerify: false, commitment: 'processed', replaceRecentBlockhash: true, accounts: { encoding: 'base64', addresses: [h.address] } }] });
      if (!sim.ok || !sim.json?.result?.value) return { status: 'unavailable', reason: 'rpc-no-answer', attempts };
      const v = sim.json.result.value;
      if (v.err !== null && v.err !== undefined) return { status: 'blocked', error: JSON.stringify(v.err), taker: h.address, attempts };
      const post = v.accounts?.[0]?.lamports ?? null;
      return { status: 'ok', taker: h.address, outAmount: o.json.outAmount, deltaLamports: (preLamports !== null && post !== null) ? post - preLamports : null, attempts };
    }
    return { status: 'unavailable', reason: 'no-order', attempts };
  } catch {
    return { status: 'unavailable', reason: 'error' };
  }
}

async function ohlcvFetch(poolAddress, lang = 'id') {
  // Chart harga dari CoinGecko Pro (OHLCV pool, kunci Analyst yang sama,
  // server-side). Best-effort: gagal = null, memo menulis "tidak tersedia"
  // dengan jujur. Daftar API datang terbaru-dulu — diurutkan menaik.
  // Tidak pernah melempar.
  if (!poolAddress) return null;
  try {
    const [h, d] = await Promise.all([
      cgGet(`/onchain/networks/solana/pools/${poolAddress}/ohlcv/hour`, { aggregate: 1, limit: 24, currency: 'usd', token: 'base' }),
      cgGet(`/onchain/networks/solana/pools/${poolAddress}/ohlcv/day`, { aggregate: 1, limit: 7, currency: 'usd', token: 'base' }),
    ]);
    const pick = (r, fmt) => {
      const list = r?.ok ? r.json?.data?.attributes?.ohlcv_list : null;
      if (!Array.isArray(list) || !list.length) return null;
      const pts = list
        .map(([ts, , , , close]) => [ts, fmt(ts), close])
        .filter((p) => Number.isFinite(p[0]) && Number.isFinite(p[2]));
      pts.sort((a, b) => a[0] - b[0]);
      return pts.map(([, label, close]) => [label, close]);
    };
    const hour = pick(h, (ts) => formatChartHourLabel(ts, lang));
    const day = pick(d, (ts) => formatChartDayLabel(ts, lang));
    if (!hour?.length && !day?.length) return null;
    return { hour: hour || [], day: day || [] };
  } catch {
    return null;
  }
}

async function poolTrades(poolAddress) {  // Riwayat jual pool dari endpoint publik GeckoTerminal (tanpa kunci).
  // null = tidak ada pool; {failed:true} = endpoint tidak menjawab.
  if (!poolAddress) return null;
  try {
    const r = await fetchJson(`https://api.geckoterminal.com/api/v2/networks/solana/pools/${poolAddress}/trades`, { timeoutMs: 8000 });
    if (!r.ok || !Array.isArray(r.json?.data)) return { failed: true };
    let buys = 0, sells = 0;
    for (const t of r.json.data) {
      if (t?.attributes?.kind === 'buy') buys++;
      else if (t?.attributes?.kind === 'sell') sells++;
    }
    return { buys, sells, total: buys + sells };
  } catch {
    return { failed: true };
  }
}

async function liveCheck(mint, opts = {}) {
  const lang = opts.lang || 'id';
  // Langkah 1: info dulu — simbolnya dipakai untuk mencari pool, karena
  // pencarian pool memakai NAMA/SIMBOL, bukan alamat mint (terverifikasi:
  // query=alamat mengembalikan 0 pool; query=simbol + filter base_token cocok).
  const infoR = await cgGet(`/onchain/networks/solana/tokens/${mint}/info`);
  const info = infoR.ok ? infoR.json : null;
  const symbol = info?.data?.attributes?.symbol || info?.data?.attributes?.name || mint;
  const [tokenR, holdersR, searchR, priceR, rpcR, rugR, goplusR] = await Promise.all([
    cgGet(`/onchain/networks/solana/tokens/${mint}`),
    cgGet(`/onchain/networks/solana/tokens/${mint}/top_holders`),
    cgGet('/onchain/search/pools', { query: symbol, network: 'solana' }),
    cgGet(`/onchain/simple/networks/solana/token_price/${mint}`, { include_24hr_price_change: 'true', include_total_reserve_in_usd: 'true' }),
    rpcGetAccountInfo(mint),
    rugCheck(mint),
    goplusCheck(mint),
  ]);
  const tokenData = tokenR.ok ? tokenR.json : null;
  const topHolders = holdersR.ok ? holdersR.json?.data ?? null : null;

  // Pilih pool dengan reserve terbesar yang base token-nya cocok dengan mint.
  let pool = null;
  if (searchR.ok && Array.isArray(searchR.json?.data)) {
    const pools = searchR.json.data.filter((p) => p?.relationships?.base_token?.data?.id === `solana_${mint}`);
    pools.sort((a, b) => Number(b.attributes?.reserve_in_usd || 0) - Number(a.attributes?.reserve_in_usd || 0));
    const best = pools[0];
    if (best) {
      const poolId = (best.id || '').replace(/^solana_/, '');
      const detail = await cgGet(`/onchain/networks/solana/pools/${poolId}`);
      pool = detail.ok && detail.json?.data ? detail.json.data : best;
    }
  }
  const price = priceR.ok ? priceR.json : null;
  const rpc = rpcR.ok ? rpcR.value : null;
  const rug = rugR.ok ? rugR.data : null;
  const goplus = goplusR.ok ? goplusR.data : null;

  // Lapis honeypot: simulasi jual hanya untuk pemeriksaan atas permintaan
  // pengguna; pantauan berkala 15 menit cukup memakai sinyal harga/verdict.
  const holders = topHolders?.attributes?.holders ?? null;
  const decimals = info?.data?.attributes?.decimals ?? null;
  const poolAddress = pool ? (pool.id || '').replace(/^solana_/, '') : null;
  const [sellSim, trades, chart] = await Promise.all([
    opts.withSimulation === false ? null : simulateSell(mint, holders, decimals),
    poolTrades(poolAddress),
    ohlcvFetch(poolAddress, lang),
  ]);

  // Token tidak terindeks sama sekali -> tidak ada hasil. Tapi bila RPC
  // menemukan akun mint-nya (atau RugCheck/GoPlus menjawab), tokennya ADA —
  // kembalikan pemeriksaan sebagian, bukan "tidak ada hasil".
  const nothingFound = !info && !tokenData && !pool && !price && !rpc && !rug && !goplus;
  if (nothingFound) return null;

  return parseLiveCheck(mint, { info, tokenData, topHolders, pool, price, rpc, rug, goplus, sellSim, trades, chart }, nowLabel(lang), lang);
}

async function runCheck(mint, opts = {}) {
  const lang = opts.lang || 'id';
  if (MODE === 'demo') return translateDemoCheck(demoCheckFor(mint), lang, computeVerdict);
  const result = await liveCheck(mint, opts);
  return result; // null = tidak ada hasil
}

function recordHistory(check) {
  const prev = state.history.find((h) => h.address === check.token.address);
  const entry = {
    address: check.token.address,
    name: check.token.name,
    symbol: check.token.symbol,
    verdict: check.verdict,
    score: check.score,
    checkedAt: check.fetchedAt,
    checkedAtLabel: check.fetchedAtLabel,
    recorded: !!check.recorded,
    signals: check.signals,
    changes: prev ? diffChecks(prev, check) : [],
  };
  state.history = [entry, ...state.history.filter((h) => h.address !== check.token.address)].slice(0, 50);
  return entry;
}

function applyAlertsFor(check, prevSignals, prevPriceUsd) {
  if (!prevSignals) return [];
  const prev = { token: { name: check.token.name }, signals: prevSignals, verdict: null, score: null };
  // Verdict sebelumnya diambil dari entri watch sebelum diperbarui.
  const watched = state.watch.find((w) => w.address === check.token.address);
  prev.verdict = watched?.prevVerdict ?? null;
  prev.score = watched?.prevScore ?? 0;
  if (prev.verdict === null) return [];
  const alerts = detectAlerts(prev, check);
  // Ambang harga kustom: harga terakhir yang teramati vs harga baru berada di
  // sisi berlawanan dari ambang. Harga terakhir disimpan di entri watch
  // (lastPriceUsd) dan diperbarui tiap pemeriksaan.
  const threshold = watched?.thresholdUsd;
  const newPrice = check.price?.usd;
  if (typeof threshold === 'number' && detectThresholdCross(prevPriceUsd, newPrice, threshold)) {
    alerts.push({
      type: 'threshold', vals: { threshold, prevPriceUsd, newPrice },
      sourceKey: 'threshold', url: '',
    });
  }
  const fresh = [];
  for (const a of alerts) {
    // Kunci dedupe dari nilai MENTAH (bukan prosa) agar tidak bergantung bahasa.
    const key = `${check.token.address}|${a.type}|${JSON.stringify(a.vals)}`;
    if (state.alertKeys.has(key)) continue;
    state.alertKeys.add(key);
    // Disimpan sebagai deskriptor (vals) — prosa dibuat saat disajikan
    // (serveAlert) agar mengikuti bahasa UI yang aktif.
    const alert = {
      id: `alert-${Date.now()}-${Math.floor(Math.random() * 1e6)}`,
      address: check.token.address, name: check.token.name, type: a.type,
      vals: a.vals,
      at: check.fetchedAt, read: false,
      recorded: !!check.recorded,
      sourceKey: a.sourceKey || 'agent',
      url: a.url !== undefined ? a.url : `https://solscan.io/token/${check.token.address}`,
    };
    state.alerts.unshift(alert);
    fresh.push(alert);
  }
  return fresh;
}

// Peringatan tersimpan disajikan dalam bahasa yang diminta: deskriptor
// (vals) dirender di sini; peringatan lama tanpa vals (dan contoh demo)
// lewat jalur terjemahan fixture seperti sebelumnya.
function serveAlert(a, lang) {
  if (!a || !a.vals) return translateServedAlert(a, lang);
  const text = renderAlertText(a.type, a.vals, a.name, lang);
  const d = a.at ? new Date(a.at) : null;
  return {
    ...a,
    ...text,
    atLabel: d && !Number.isNaN(d.getTime()) ? formatDateLabel(d, lang) : translateDateLabel(a.atLabel, lang),
    source: tr(a.sourceKey === 'threshold' ? 'alertSourceThreshold' : 'alertSourceAgent', lang),
  };
}

async function recheckWatchlist() {
  const results = [];
  for (const w of state.watch) {
    try {
      const prevSignals = w.signals;
      const prevVerdict = w.verdict;
      const prevScore = w.score;
      const prevPriceUsd = typeof w.lastPriceUsd === 'number' ? w.lastPriceUsd : null;
      // Bahasa peringatan baru mengikuti bahasa saat pantauan dibuat
      // (w.lang); tanpa itu, default 'id'. Peringatan yang sudah tersimpan
      // mempertahankan bahasanya.
      const lang = w.lang || 'id';
      const check = await runCheck(w.address, { withSimulation: false, lang });
      if (!check) { results.push({ address: w.address, ok: false }); continue; }
      const watched = state.watch.find((x) => x.address === w.address);
      if (watched) {
        watched.prevVerdict = prevVerdict;
        watched.prevScore = prevScore;
      }
      // Gate peringatan: bila alertsEnabled nonaktif, pantauan otomatis
      // tidak membuat peringatan BARU — harga/pantauan/riwayat tetap
      // diperbarui di bawah. Periksa manual tidak lewat jalur ini.
      const fresh = state.settings.alertsEnabled ? applyAlertsFor(check, prevSignals, prevPriceUsd) : [];
      if (watched) {
        watched.verdict = check.verdict;
        watched.score = check.score;
        watched.signals = check.signals;
        if (check.token.imageUrl) watched.imageUrl = check.token.imageUrl;
        watched.lastPriceUsd = typeof check.price?.usd === 'number' ? check.price.usd : watched.lastPriceUsd ?? null;
        watched.lastCheckedAt = check.fetchedAt;
        watched.lastCheckedAtLabel = check.fetchedAtLabel;
        delete watched.prevVerdict;
        delete watched.prevScore;
      }
      recordHistory(check);
      results.push({ address: w.address, ok: true, newAlerts: fresh.length });
    } catch {
      results.push({ address: w.address, ok: false });
    }
  }
  saveState();
  return results;
}

// ---------- routing ----------
function sendJson(res, status, obj) {
  const body = JSON.stringify(obj);
  // Penjaga: kunci API tidak boleh bocor ke respons apa pun.
  if (CG_KEY && body.includes(CG_KEY)) {
    res.writeHead(500, { 'content-type': 'application/json' });
    res.end(JSON.stringify({ error: 'internal' }));
    return;
  }
  res.writeHead(status, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' });
  res.end(body);
}

function sendFile(res, filePath, type) {
  fs.readFile(filePath, (err, data) => {
    if (err) { res.writeHead(404); res.end('not found'); return; }
    res.writeHead(200, { 'content-type': type, 'cache-control': 'no-store' });
    res.end(data);
  });
}

const MIME = { '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png' };

// Body yang TIDAK VALID (JSON rusak, JSON bukan objek, atau >64KB) ditandai
// BAD_BODY agar handler menjawab 400 — dulu dinormalkan diam-diam ke {}
// sehingga body salah tipe lolos sebagai update kosong 200 (F6). Body
// KOSONG (tidak ada) tetap {} agar POST tanpa body tetap no-op 200.
const BAD_BODY = Object.freeze({ __badBody: true });

function readBody(req) {
  return new Promise((resolve) => {
    let buf = '';
    let tooLarge = false;
    // Body >64KB: buang sisa body tapi JANGAN destroy soket — soket harus
    // tetap hidup agar handler bisa menjawab 4xx (dulu req.destroy():
    // klien menerima koneksi putus tanpa status). R2-B1.
    req.on('data', (c) => {
      if (tooLarge) return;
      buf += c;
      if (buf.length > 65536) { tooLarge = true; buf = ''; }
    });
    req.on('end', () => {
      if (tooLarge) { resolve(BAD_BODY); return; }
      if (!buf) { resolve({}); return; }
      try {
        const v = JSON.parse(buf);
        // Body JSON non-objek (null, array, angka, string, boolean) -> BAD_BODY:
        // handler di bawah mengasumsikan objek dan akan crash bila null (F1),
        // dan normalisasi diam-diam ke {} menyembunyikan body salah tipe (F6).
        resolve(v !== null && typeof v === 'object' && !Array.isArray(v) ? v : BAD_BODY);
      } catch { resolve(BAD_BODY); }
    });
    req.on('error', () => resolve(BAD_BODY));
  });
}

const LOGO_HOSTS = new Set(['coin-images.coingecko.com', 'assets.geckoterminal.com']);
const logoCache = new Map();

function logoUrlOk(u) {
  // Hanya https + host allowlist + TANPA port eksplisit: host allowlist
  // dengan :8443 lolos cek hostname dan fetch-nya menggantung (F7).
  return !!u && u.protocol === 'https:' && u.port === '' && LOGO_HOSTS.has(u.hostname);
}

async function handleRequest(req, res) {
  let url;
  try {
    // '//...' ditolak mentah: new URL('//', base) throw dan mematikan proses,
    // dan '//host' terurai sebagai host lain yang tetap menyajikan index.
    if (typeof req.url !== 'string' || req.url.startsWith('//')) throw new Error('bad url');
    url = new URL(req.url, 'http://localhost');
  } catch {
    res.writeHead(400, { 'content-type': 'application/json' });
    res.end('{"error":"bad url"}');
    return;
  }
  const p = url.pathname.length > 1 ? url.pathname.replace(/\/+$/, '') : url.pathname;

  if (req.method === 'GET' && (p === '/' || p === '/index.html')) {
    return sendFile(res, path.join(PUBLIC_DIR, 'index.html'), MIME['.html']);
  }
  if (req.method === 'GET' && ['/styles.css', '/app.js', '/logo.png'].includes(p)) {
    const file = path.join(PUBLIC_DIR, p.slice(1));
    return sendFile(res, file, MIME[path.extname(file)] || 'application/octet-stream');
  }

  // Logo koin: diambil server (same-origin) supaya gambar selalu terender di
  // browser — hotlink langsung ke CDN tidak tampil di semua webview/headless.
  // Hanya host gambar yang diizinkan; bukan proxy terbuka.
  if (p === '/api/logo' && req.method === 'GET') {
    let u = null;
    try { u = new URL(url.searchParams.get('u') || ''); } catch { u = null; }
    if (!logoUrlOk(u)) {
      res.writeHead(400); res.end('bad logo url'); return;
    }
    const key = u.toString();
    const hit = logoCache.get(key);
    if (hit) {
      res.writeHead(200, { 'content-type': hit.type, 'cache-control': 'public, max-age=86400' });
      res.end(hit.buf); return;
    }
    // Fetch dengan redirect MANUAL: redirect bawaan fetch mengikuti Location
    // tanpa memeriksa host tujuan — CDN yang meng-redirect ke host lain
    // akan menjadikan endpoint ini proxy terbuka. Setiap hop divalidasi
    // ulang ke allowlist (maks 4 upaya). Cap 512KB ditegakkan saat
    // streaming + pra-cek content-length (dulu: sesudah unduh penuh).
    const MAX_LOGO = 524288;
    try {
      const c = new AbortController();
      const t = setTimeout(() => c.abort(), 8000);
      let cur = u;
      let buf = null;
      let type = '';
      try {
        for (let hop = 0; hop < 4; hop++) {
          const r = await fetch(cur.toString(), { signal: c.signal, headers: { accept: 'image/*' }, redirect: 'manual' });
          const st = r.status;
          if (st === 301 || st === 302 || st === 303 || st === 307 || st === 308) {
            const loc = r.headers.get('location');
            let next = null;
            try { next = loc ? new URL(loc, cur) : null; } catch { next = null; }
            if (!logoUrlOk(next)) { res.writeHead(502); res.end('logo unavailable'); return; }
            cur = next;
            continue;
          }
          type = r.headers.get('content-type') || '';
          if (!r.ok || !type.startsWith('image/')) { res.writeHead(502); res.end('logo unavailable'); return; }
          const cl = r.headers.get('content-length');
          if (cl !== null && Number(cl) > MAX_LOGO) { res.writeHead(502); res.end('logo too large'); return; }
          const chunks = [];
          let total = 0;
          if (r.body) {
            const reader = r.body.getReader();
            for (;;) {
              const { done, value } = await reader.read();
              if (done) break;
              total += value.length;
              if (total > MAX_LOGO) {
                try { await reader.cancel(); } catch { /* abaikan */ }
                res.writeHead(502); res.end('logo too large'); return;
              }
              chunks.push(value);
            }
          }
          buf = Buffer.concat(chunks);
          break;
        }
      } finally { clearTimeout(t); }
      if (!buf || !buf.length) { res.writeHead(502); res.end('logo unavailable'); return; }
      if (logoCache.size >= 100) logoCache.delete(logoCache.keys().next().value);
      logoCache.set(key, { buf, type });
      res.writeHead(200, { 'content-type': type, 'cache-control': 'public, max-age=86400' });
      res.end(buf);
    } catch {
      res.writeHead(502); res.end('logo unavailable');
    }
    return;
  }

  if (p === '/api/status' && req.method === 'GET') {
    return sendJson(res, 200, {
      mode: MODE,
      sources: { coingecko: MODE === 'live', rpc: true, rugcheck: true, goplus: MODE === 'live', jupiter: MODE === 'live' },
      note: MODE === 'demo'
        ? 'Mode demo: kunci COINGECKO_API_KEY tidak disetel. Semua data adalah contoh yang ditandai Recorded.'
        : 'Mode live: data diambil dari CoinGecko Pro API + Solana RPC + RugCheck.',
    });
  }

  if (p === '/api/settings' && req.method === 'GET') {
    return sendJson(res, 200, { settings: state.settings, recorded: MODE === 'demo' });
  }

  if (p === '/api/settings' && req.method === 'POST') {
    const lang = langOf(req);
    const body = await readBody(req);
    if (body === BAD_BODY) return sendJson(res, 400, { error: tr('errBadBody', lang) });
    if (body.alertsEnabled !== undefined && typeof body.alertsEnabled !== 'boolean') {
      return sendJson(res, 400, { error: tr('errAlertsBool', lang) });
    }
    if (body.watchIntervalMin !== undefined && ![5, 15, 30, 60].includes(body.watchIntervalMin)) {
      return sendJson(res, 400, { error: tr('errInterval', lang) });
    }
    if (body.alertsEnabled !== undefined) state.settings.alertsEnabled = body.alertsEnabled;
    if (body.watchIntervalMin !== undefined) state.settings.watchIntervalMin = body.watchIntervalMin;
    saveState();
    if (MODE === 'live') startWatchTimer();
    return sendJson(res, 200, { ok: true, settings: state.settings });
  }

  if (p === '/api/candidates' && req.method === 'GET') {
    const q = (url.searchParams.get('q') || '').slice(0, 200).trim();
    if (!q) return sendJson(res, 200, { candidates: [], recorded: MODE === 'demo' });
    if (MODE === 'demo') {
      return sendJson(res, 200, { candidates: demoCandidates(q), recorded: true });
    }
    // Live: cari pool lewat CoinGecko, kumpulkan calon unik per base token.
    const r = await cgGet('/onchain/search/pools', { query: q, network: 'solana' });
    if (!r.ok || !Array.isArray(r.json?.data)) {
      return sendJson(res, 200, { candidates: [], recorded: false, error: tr('errSearchFailed', langOf(req)) });
    }
    const byMint = new Map();
    for (const pool of r.json.data) {
      const base = pool?.relationships?.base_token?.data?.id || '';
      const mint = base.replace(/^solana_/, '');
      if (!BASE58.test(mint) || byMint.has(mint)) continue;
      const attrs = pool.attributes || {};
      const name = (attrs.name || '').split('/')[0].trim();
      byMint.set(mint, {
        address: mint, name: name || '?', symbol: name || '?',
        poolAgeDays: null, liquidityUsd: Number(attrs.reserve_in_usd) || null,
        holderCount: null, gtVerified: null, note: '', imageUrl: null,
      });
      if (byMint.size >= 5) break;
    }
    // Lengkapi verifikasi + holder untuk calon teratas (maks 5, paralel).
    const cands = [...byMint.values()];
    await Promise.all(cands.map(async (c) => {
      const infoR = await cgGet(`/onchain/networks/solana/tokens/${c.address}/info`);
      const ia = infoR.ok ? infoR.json?.data?.attributes : null;
      if (ia) {
        c.name = ia.name || c.name;
        c.symbol = ia.symbol || c.symbol;
        c.gtVerified = ia.gt_verified ?? null;
        c.holderCount = ia.holders?.count ?? null;
        c.imageUrl = ia.image_url || ia.imageUrl || null;
      }
    }));
    // Urut: terverifikasi dulu, lalu likuiditas, lalu holder.
    cands.sort((a, b) => (b.gtVerified === true) - (a.gtVerified === true)
      || (b.liquidityUsd || 0) - (a.liquidityUsd || 0)
      || (b.holderCount || 0) - (a.holderCount || 0));
    if (cands[0]) cands[0].note = 'Paling meyakinkan';
    return sendJson(res, 200, { candidates: cands, recorded: false });
  }

  if (p === '/api/check' && req.method === 'GET') {
    const lang = langOf(req);
    const address = (url.searchParams.get('address') || '').trim();
    if (!BASE58.test(address)) return sendJson(res, 400, { error: tr('errInvalidAddress', lang) });
    try {
      const check = await runCheck(address, { lang });
      if (!check) {
        return sendJson(res, 200, { noResults: true, address, recorded: MODE === 'demo',
          message: tr('errNoResults', lang) });
      }
      // Cek generik (alamat tak dikenal di mode demo) tidak masuk riwayat:
      // kalau tidak, riwayat bersama terisi entri HIGH menakutkan yang tidak
      // pernah diminta pemakai sesi lain.
      if (!check.generic) recordHistory(check);
      saveState();
      return sendJson(res, 200, check);
    } catch (e) {
      return sendJson(res, 502, { error: tr('errCheckFailed', lang) });
    }
  }

  if (p === '/api/compare' && req.method === 'GET') {
    const lang = langOf(req);
    const address = (url.searchParams.get('address') || '').trim();
    if (!BASE58.test(address)) return sendJson(res, 400, { error: tr('errInvalidAddressShort', lang) });
    if (MODE === 'demo') {
      return sendJson(res, 200, { items: demoCompareFor(address), recorded: true });
    }
    try {
      const infoR = await cgGet(`/onchain/networks/solana/tokens/${address}/info`);
      const cats = infoR.ok ? (infoR.json?.data?.attributes?.gt_category_ids || []) : [];
      // Kumpulkan mint pembanding: dari detail pool kategori (base token),
      // dilengkapi dari megafilter (base token langsung dari relationships).
      const found = []; // {mint, h24}
      const seen = new Set([address]);
      const takeMint = (mint, h24) => {
        if (found.length >= 3) return;
        if (!BASE58.test(mint) || seen.has(mint)) return;
        seen.add(mint);
        found.push({ mint, h24: typeof h24 === 'number' ? h24 : null });
      };
      if (cats.length > 0) {
        const catR = await cgGet(`/onchain/categories/${encodeURIComponent(cats[0])}/pools`, { networks: 'solana' });
        const poolIds = catR.ok && Array.isArray(catR.json?.data) ? catR.json.data.map((d) => d.id).slice(0, 6) : [];
        const details = await Promise.all(poolIds.map(async (id) => {
          const poolId = String(id).replace(/^solana_/, '');
          const d = await cgGet(`/onchain/networks/solana/pools/${poolId}`);
          return d.ok ? d.json?.data : null;
        }));
        for (const d of details) {
          const baseId = d?.relationships?.base_token?.data?.id || '';
          takeMint(baseId.replace(/^solana_/, ''), Number(d?.attributes?.price_change_percentage?.h24));
        }
      }
      if (found.length < 3) {
        const mega = await cgGet('/onchain/pools/megafilter', { networks: 'solana', sort: 'reserve_in_usd_desc', page: '1' });
        if (mega.ok && Array.isArray(mega.json?.data)) {
          for (const d of mega.json.data) {
            const baseId = d?.relationships?.base_token?.data?.id || '';
            takeMint(baseId.replace(/^solana_/, ''), Number(d?.attributes?.price_change_percentage?.h24));
            if (found.length >= 3) break;
          }
        }
      }
      const items = [];
      for (const { mint: m, h24 } of found) {
        const [iR, tR, hR] = await Promise.all([
          cgGet(`/onchain/networks/solana/tokens/${m}/info`),
          cgGet(`/onchain/networks/solana/tokens/${m}`),
          cgGet(`/onchain/networks/solana/tokens/${m}/top_holders`),
        ]);
        const ia = iR.ok ? iR.json?.data?.attributes : null;
        const ta = tR.ok ? tR.json?.data?.attributes : null;
        if (!ia && !ta) continue;
        let top10 = null;
        if (ia?.holders?.distribution_percentage?.top_10 !== undefined) top10 = Number(ia.holders.distribution_percentage.top_10);
        const hData = hR.ok ? hR.json?.data : null;
        const holders = Array.isArray(hData) ? hData : (hData?.attributes?.holders || []);
        if (Array.isArray(holders) && holders.length > 0) {
          const sum = holders.slice(0, 10).reduce((a, h) => a + (Number(h.percentage) || 0), 0);
          if (sum > 0) top10 = sum;
        }
        const sig = {
          liquidityUsd: ta?.total_reserve_in_usd ? Number(ta.total_reserve_in_usd) : null,
          top10Pct: top10,
          mintAuthority: mapAuthority(ia?.mint_authority),
          freezeAuthority: mapAuthority(ia?.freeze_authority),
          priceChange24h: h24, poolAgeDays: null, holderCount: ia?.holders?.count ?? null,
          gtVerified: ia?.gt_verified ?? null, honeypot: 'unknown', creatorPct: null, failed: [],
        };
        const v = computeVerdict(sig);
        items.push({
          address: m, name: ia?.name || '?', symbol: ia?.symbol || '?',
          imageUrl: ia?.image_url || null,
          liquidityUsd: sig.liquidityUsd, top10Pct: sig.top10Pct,
          mintAuthority: sig.mintAuthority, priceChange24h: h24,
          verdict: v.verdict, score: v.score, recorded: false,
        });
        if (items.length >= 3) break;
      }
      return sendJson(res, 200, { items, recorded: false, note: items.length < 3 ? compareFew(items.length, lang) : null });
    } catch {
      return sendJson(res, 502, { error: tr('errCompareFailed', lang) });
    }
  }

  if (p === '/api/quote' && req.method === 'GET') {
    const lang = langOf(req);
    const inputMint = (url.searchParams.get('inputMint') || '').trim();
    const amount = (url.searchParams.get('amount') || '').trim();
    if (!BASE58.test(inputMint) || !/^\d+$/.test(amount)) {
      return sendJson(res, 400, { error: tr('errQuoteParam', lang) });
    }
    if (MODE === 'demo') {
      return sendJson(res, 200, { available: false, reason: tr('quoteDemo', lang) });
    }
    const q = await jupiterQuote(inputMint, amount);
    if (!q.ok) {
      return sendJson(res, 200, { available: false, reason: tr('quoteJupiterDown', lang) });
    }
    return sendJson(res, 200, {
      available: true, source: q.source, inAmount: q.inAmount, outAmount: q.outAmount,
      priceImpactPct: q.priceImpactPct, routePlan: q.routePlan, routeLabels: q.routeLabels,
    });
  }

  if (p === '/api/history' && req.method === 'GET') {
    const lang = langOf(req);
    // Label tanggal diterjemahkan saat disajikan (tanpa mengubah state) agar
    // riwayat yang tersimpan dalam satu bahasa tetap tampil benar di bahasa lain.
    const history = state.history.map((h) => ({
      ...h,
      checkedAtLabel: h.checkedAtLabel ? translateDateLabel(h.checkedAtLabel, lang) : h.checkedAtLabel,
    }));
    return sendJson(res, 200, { history, recorded: MODE === 'demo' });
  }

  if (p === '/api/history' && req.method === 'DELETE') {
    const cleared = state.history.length;
    state.history = [];
    saveState();
    return sendJson(res, 200, { ok: true, cleared });
  }

  if (p === '/api/watch' && req.method === 'GET') {
    const lang = langOf(req);
    const watch = state.watch.map((w) => ({
      ...w,
      lastCheckedAtLabel: w.lastCheckedAtLabel ? translateDateLabel(w.lastCheckedAtLabel, lang) : w.lastCheckedAtLabel,
    }));
    const alerts = state.alerts.map((a) => serveAlert(a, lang));
    return sendJson(res, 200, { watch, alerts, recorded: MODE === 'demo' });
  }

  if (p === '/api/watch' && req.method === 'POST') {
    const body = await readBody(req);
    const lang = bodyLang(body, req);
    if (body === BAD_BODY) return sendJson(res, 400, { error: tr('errBadBody', lang) });
    const address = String(body.address || '').trim();
    if (!BASE58.test(address)) return sendJson(res, 400, { error: tr('errInvalidAddressShort', lang) });
    if (state.watch.some((w) => w.address === address)) {
      return sendJson(res, 200, { ok: true, already: true });
    }
    try {
      const check = await runCheck(address, { lang });
      if (!check) return sendJson(res, 200, { ok: false, error: tr('errNotFoundWatch', lang) });
      state.watch.unshift({
        address, name: check.token.name, symbol: check.token.symbol,
        imageUrl: check.token.imageUrl || null,
        verdict: check.verdict, score: check.score, signals: check.signals,
        lastCheckedAt: check.fetchedAt, lastCheckedAtLabel: check.fetchedAtLabel,
        recorded: !!check.recorded,
        thresholdUsd: null,
        lastPriceUsd: typeof check.price?.usd === 'number' ? check.price.usd : null,
        lang,
      });
      recordHistory(check);
      saveState();
      return sendJson(res, 200, { ok: true });
    } catch {
      return sendJson(res, 502, { error: tr('errWatchAddFailed', lang) });
    }
  }

  if (p === '/api/watch/threshold' && req.method === 'POST') {
    const body = await readBody(req);
    const lang = bodyLang(body, req);
    if (body === BAD_BODY) return sendJson(res, 400, { error: tr('errBadBody', lang) });
    const address = String(body.address || '').trim();
    if (!BASE58.test(address)) return sendJson(res, 400, { error: tr('errInvalidAddressShort', lang) });
    let t = body.thresholdUsd;
    if (t === null || t === '' || t === undefined) {
      t = null;
    } else if (typeof t !== 'number' || !Number.isFinite(t) || t <= 0) {
      // Ketat: hanya angka JSON yang diterima. Dulu Number(t) mengoersi
      // true/[1]/"0.001" menjadi ambang yang tersimpan (F5).
      return sendJson(res, 400, { error: tr('errThreshold', lang) });
    }
    let w = state.watch.find((x) => x.address === address);
    if (!w) {
      try {
        const check = await runCheck(address, { lang });
        if (!check) return sendJson(res, 200, { ok: false, error: tr('errNotFoundWatch', lang) });
        w = {
          address, name: check.token.name, symbol: check.token.symbol,
          imageUrl: check.token.imageUrl || null,
          verdict: check.verdict, score: check.score, signals: check.signals,
          lastCheckedAt: check.fetchedAt, lastCheckedAtLabel: check.fetchedAtLabel,
          recorded: !!check.recorded, thresholdUsd: null,
          lastPriceUsd: typeof check.price?.usd === 'number' ? check.price.usd : null,
          lang,
        };
        state.watch.unshift(w);
        recordHistory(check);
      } catch {
        return sendJson(res, 502, { error: tr('errWatchAddFailed', lang) });
      }
    }
    w.thresholdUsd = t;
    w.lang = lang;
    saveState();
    return sendJson(res, 200, { ok: true, thresholdUsd: w.thresholdUsd, lastPriceUsd: w.lastPriceUsd ?? null });
  }

  if (p === '/api/watch' && req.method === 'DELETE') {
    const address = (url.searchParams.get('address') || '').trim();
    // Tanpa parameter address: hapus SEMUA pantauan. Peringatan dan riwayat
    // tidak ikut terhapus. Dengan ?address=...: perilaku lama, hapus satu.
    if (!address) {
      const cleared = state.watch.length;
      state.watch = [];
      saveState();
      return sendJson(res, 200, { ok: true, cleared });
    }
    state.watch = state.watch.filter((w) => w.address !== address);
    saveState();
    return sendJson(res, 200, { ok: true });
  }

  if (p === '/api/check-now' && req.method === 'POST') {
    const results = await recheckWatchlist();
    return sendJson(res, 200, { ok: true, results, checkedAtLabel: nowLabel(langOf(req)), recorded: MODE === 'demo' });
  }

  if (p === '/api/alerts/read' && req.method === 'POST') {
    const body = await readBody(req);
    if (body === BAD_BODY) return sendJson(res, 400, { error: tr('errBadBody', langOf(req)) });
    const alert = state.alerts.find((a) => a.id === body.id);
    if (alert) alert.read = true;
    saveState();
    return sendJson(res, 200, { ok: true });
  }

  if (p === '/api/explain' && req.method === 'GET') {
    const lang = langOf(req);
    const address = (url.searchParams.get('address') || '').trim();
    const entry = state.history.find((h) => h.address === address);
    if (!entry) return sendJson(res, 404, { error: tr('errNoHistoryExplain', lang) });
    const check = MODE === 'demo' ? demoCheckFor(address) : null;
    const signals = check ? check.signals : entry.signals;
    const verdict = check ? check.verdict : entry.verdict;
    const name = entry.name;
    const lines = buildSimpleExplanation({ name, verdict, signals }, lang);
    return sendJson(res, 200, { lines, recorded: MODE === 'demo' });
  }

  res.writeHead(404, { 'content-type': 'application/json' });
  res.end(JSON.stringify({ error: 'not found' }));
}

// Jaring pengaman: throw yang lolos dari handler tidak boleh mematikan proses.
const server = http.createServer((req, res) => {
  handleRequest(req, res).catch((e) => {
    console.error(e);
    try {
      if (!res.headersSent) res.writeHead(500, { 'content-type': 'application/json' });
      res.end('{"error":"internal"}');
    } catch { /* soket sudah mati */ }
  });
});

// Pantauan otomatis — hanya mode live; berhenti bila aplikasi mati.
// Interval diambil dari settings; ganti interval = jadwal ulang.
let watchTimer = null;
function startWatchTimer() {
  if (watchTimer) clearInterval(watchTimer);
  watchTimer = setInterval(() => {
    recheckWatchlist().catch(() => {});
  }, state.settings.watchIntervalMin * 60 * 1000).unref();
}
if (MODE === 'live') startWatchTimer();

server.listen(PORT, () => {
  console.log(`Pharos jalan di http://localhost:${PORT} (mode: ${MODE})`);
});
