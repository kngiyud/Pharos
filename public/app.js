/* Agen Riset Token — frontend. Nol request eksternal: hanya memanggil /api/* server sendiri. */
'use strict';
const $ = (s, r) => (r || document).querySelector(s);
const view = $('#view');
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const fmtUSD = (n) => n === null || n === undefined ? '—' : '$' + Number(n).toLocaleString('en-US', { maximumFractionDigits: 0 });
const fmtPct = (n) => n === null || n === undefined ? '—' : (n > 0 ? '+' : '') + Number(n).toFixed(1).replace('.', ',') + '%';
// Pangsa statis (bukan perubahan): tanpa tanda '+'.
const fmtShare = (n) => n === null || n === undefined ? '—' : Number(n).toFixed(1).replace('.', ',') + '%';
// Harga per token bisa sangat kecil: tampilkan angka berarti, bukan $0.
const fmtPrice = (n) => {
  if (n === null || n === undefined || !Number.isFinite(Number(n))) return '—';
  const v = Number(n);
  if (v >= 1000) return '$' + v.toLocaleString('en-US', { maximumFractionDigits: 0 });
  if (v >= 1) return '$' + v.toLocaleString('en-US', { maximumFractionDigits: 2 });
  return '$' + v.toPrecision(3);
};
const shortAddr = (a) => a && a.length > 12 ? a.slice(0, 6) + '…' + a.slice(-4) : (a || '');
const BASE58 = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;
const VERDICT_LABEL = { LOW: 'RISIKO RENDAH', WATCH: 'WASPADA', HIGH: 'RISIKO TINGGI', UNKNOWN: 'TAK DIKETAHUI' };
const AUTHORITY_LABEL = { active: 'Masih aktif', revoked: 'Dicabut', unknown: 'Tidak diketahui' };

const state = {
  status: null, currentCheck: null,
  chatLog: [], compare: null, explain: null,
  watch: [], alerts: [], history: [],
};
let chatAbort = null;
let pendingChatCheck = null;

async function api(path, opts) {
  const res = await fetch(path, opts);
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || ('HTTP ' + res.status));
  return data;
}

function toast(msg) {
  const root = $('#toastRoot');
  const el = document.createElement('div');
  el.className = 'toast';
  el.textContent = msg;
  root.appendChild(el);
  setTimeout(() => el.remove(), 3200);
}

function modeTag(recorded) {
  return recorded ? '<span class="tag-recorded">Recorded</span>' : '<span class="tag-live">Live</span>';
}

function verdictBadge(v) {
  return '<span class="badge ' + v + '">' + VERDICT_LABEL[v] + '</span>';
}

/* Wajah Leni (maskot, tanpa mulut semua). Sumber: ~/workspace/longtail/leni-v4c-mint.svg
   (netral), leni-c-senang-nomulut.svg, leni-c-khawatir-lirik.svg, leni-c-serius-tegak.svg.
   Disematkan inline agar animasi mata (CSS) bisa menjangkaunya; nol request tambahan. */
const LENI = {
  base: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 200"><defs><linearGradient id="lgB" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#4ADE80"/><stop offset="1" stop-color="#14B8A6"/></linearGradient><radialGradient id="hlB" cx="0.35" cy="0.28" r="0.6"><stop offset="0" stop-color="#FFFFFF" stop-opacity="0.45"/><stop offset="1" stop-color="#FFFFFF" stop-opacity="0"/></radialGradient></defs><circle cx="100" cy="100" r="76" fill="url(#lgB)"/><circle cx="100" cy="100" r="76" fill="url(#hlB)"/><g class="leni-eyes"><rect x="62" y="76" width="24" height="56" rx="12" fill="#060F0A" transform="rotate(26 74 104)"/><rect x="114" y="76" width="24" height="56" rx="12" fill="#060F0A" transform="rotate(26 126 104)"/></g></svg>',
  senang: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 200"><defs><linearGradient id="lgS" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#4ADE80"/><stop offset="1" stop-color="#14B8A6"/></linearGradient><radialGradient id="hlS" cx="0.35" cy="0.28" r="0.6"><stop offset="0" stop-color="#FFFFFF" stop-opacity="0.45"/><stop offset="1" stop-color="#FFFFFF" stop-opacity="0"/></radialGradient></defs><circle cx="100" cy="100" r="76" fill="url(#lgS)"/><circle cx="100" cy="100" r="76" fill="url(#hlS)"/><g class="leni-eyes"><path d="M58 108 Q74 86 90 108" stroke="#060F0A" stroke-width="8" fill="none" stroke-linecap="round"/><path d="M110 108 Q126 86 142 108" stroke="#060F0A" stroke-width="8" fill="none" stroke-linecap="round"/></g></svg>',
  lirik: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 200"><defs><linearGradient id="lgL" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#4ADE80"/><stop offset="1" stop-color="#14B8A6"/></linearGradient><radialGradient id="hlL" cx="0.35" cy="0.28" r="0.6"><stop offset="0" stop-color="#FFFFFF" stop-opacity="0.45"/><stop offset="1" stop-color="#FFFFFF" stop-opacity="0"/></radialGradient></defs><circle cx="100" cy="100" r="76" fill="url(#lgL)"/><circle cx="100" cy="100" r="76" fill="url(#hlL)"/><g transform="translate(22,2)"><g class="leni-eyes"><rect x="62" y="78" width="22" height="52" rx="11" fill="#060F0A" transform="rotate(18 73 104)"/><rect x="112" y="78" width="22" height="52" rx="11" fill="#060F0A" transform="rotate(18 123 104)"/></g></g></svg>',
  tegak: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 200"><defs><linearGradient id="lgT" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#4ADE80"/><stop offset="1" stop-color="#14B8A6"/></linearGradient><radialGradient id="hlT" cx="0.35" cy="0.28" r="0.6"><stop offset="0" stop-color="#FFFFFF" stop-opacity="0.45"/><stop offset="1" stop-color="#FFFFFF" stop-opacity="0"/></radialGradient></defs><circle cx="100" cy="100" r="76" fill="url(#lgT)"/><circle cx="100" cy="100" r="76" fill="url(#hlT)"/><g class="leni-eyes"><rect x="62" y="76" width="24" height="56" rx="12" fill="#060F0A"/><rect x="114" y="76" width="24" height="56" rx="12" fill="#060F0A"/></g></svg>',
};

function leniFace(v) {
  return { LOW: LENI.senang, WATCH: LENI.lirik, HIGH: LENI.tegak }[v] || LENI.base;
}

function unknownBlock(check) {
  if (!check.unknownLines || !check.unknownLines.length) return '';
  return '<div class="unknown"><b>Yang tidak bisa diperiksa:</b><ul>'
    + check.unknownLines.map((l) => '<li>' + esc(l) + '</li>').join('') + '</ul></div>';
}

function conflictBlock(check) {
  if (!check.conflict) return '';
  const list = Array.isArray(check.conflict) ? check.conflict : [check.conflict];
  return list.map((c) => {
    const field = c.field === 'mintAuthority' ? 'otoritas mint' : 'otoritas freeze';
    return '<div class="conflict"><b>Sumber tidak sepakat soal ' + field + '.</b><br>'
      + 'CoinGecko: ' + esc(c.coingecko) + ' · Solana RPC: ' + esc(c.rpc)
      + '. Agen memakai RPC sebagai otoritas. Periksa ulang sebelum memutuskan.</div>';
  }).join('');
}

// Tautan langsung ke halaman koin ini di platform lain. Bukan data trending
// milik aplikasi — hanya jalan pintas keluar, dibuka di tab baru.
function platformLinksHTML(check) {
  const a = check.token.address;
  return '<div class="card"><h3>Lihat di platform lain</h3>'
    + '<p class="small muted" style="margin-top:4px">Tautan ke halaman koin ini di DexScreener dan Birdeye (bukan data trending aplikasi).</p>'
    + '<div class="grid2" style="margin-top:10px">'
    + '<a class="pill" href="https://dexscreener.com/solana/' + esc(a) + '" target="_blank" rel="noopener">DexScreener ↗</a>'
    + '<a class="pill" href="https://birdeyeterminal.com/solana/token/' + esc(a) + '" target="_blank" rel="noopener">Birdeye ↗</a>'
    + '</div></div>';
}

// Grafik harga gaya laporan: SVG dari OHLCV, chip timeframe, ketuk titik.
let chartTf = 'hour';
let chartSel = -1;
let evOpen = -1;

function chartPoints(check) {
  const c = check.chart;
  if (!c) return [];
  return chartTf === 'day' ? (c.day || []) : (c.hour || []);
}

function chartSVG(check) {
  const data = chartPoints(check);
  const W = 320, H = 110, P = 8;
  if (data.length < 2) return '';
  const vals = data.map((d) => d[1]);
  let mn = Math.min(...vals), mx = Math.max(...vals);
  if (mn === mx) { mn *= 0.99; mx *= 1.01; }
  const pad = (mx - mn) * 0.15; mn -= pad; mx += pad;
  // Semua titik 0: rentang tetap 0 setelah padding — beri rentang semu agar
  // tidak membagi nol (garis datar di tengah).
  if (mx === mn) { mn -= 1; mx += 1; }
  const X = (i) => P + i * (W - 2 * P) / (data.length - 1);
  const Y = (v) => H - P - (v - mn) / (mx - mn) * (H - 2 * P);
  const line = data.map((d, i) => (i ? 'L' : 'M') + X(i).toFixed(1) + ' ' + Y(d[1]).toFixed(1)).join(' ');
  const area = line + ' L' + X(data.length - 1).toFixed(1) + ' ' + (H - P) + ' L' + X(0).toFixed(1) + ' ' + (H - P) + ' Z';
  const up = data[data.length - 1][1] >= data[0][1];
  const col = up ? '#4ADE80' : '#F87171';
  const dots = data.map((d, i) => {
    const sel = chartSel === i;
    return '<circle cx="' + X(i).toFixed(1) + '" cy="' + Y(d[1]).toFixed(1) + '" r="' + (sel ? 5 : 2.5) + '" fill="' + (sel ? '#fff' : col) + '" stroke="' + col + '" stroke-width="1.5"/>'
      + '<circle data-pt="' + i + '" cx="' + X(i).toFixed(1) + '" cy="' + Y(d[1]).toFixed(1) + '" r="11" fill="transparent" style="cursor:pointer"><title>' + esc(d[0]) + ' · ' + esc(fmtPrice(d[1])) + '</title></circle>';
  }).join('');
  return '<svg viewBox="0 0 ' + W + ' ' + H + '" width="100%" role="img" aria-label="Grafik harga"><defs><linearGradient id="agm" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="' + col + '" stop-opacity="0.35"/><stop offset="1" stop-color="' + col + '" stop-opacity="0"/></linearGradient></defs>'
    + '<path d="' + area + '" fill="url(#agm)"/><path d="' + line + '" fill="none" stroke="' + col + '" stroke-width="2" stroke-linejoin="round"/>' + dots + '</svg>';
}

function chartCap(check) {
  const data = chartPoints(check);
  if (!data.length) return '';
  const i = (chartSel >= 0 && chartSel < data.length) ? chartSel : data.length - 1;
  const first = data[0][1];
  const last = data[data.length - 1][1];
  const per = chartTf === 'hour' ? '24 jam' : '7 hari';
  // Harga pertama 0 / bukan angka: perubahan % tidak terdefinisi — tampilkan
  // sebagai tidak tersedia, bukan Infinity/NaN.
  const chg = (typeof first === 'number' && Number.isFinite(first) && first !== 0 && Number.isFinite(last)) ? (last / first - 1) * 100 : null;
  const chgText = (chg === null || !Number.isFinite(chg)) ? 'perubahan tidak tersedia' : per + ': ' + (chg > 0 ? '+' : '') + chg.toFixed(1).replace('.', ',') + '%';
  return '<b>' + esc(data[i][0]) + ' WIB · ' + esc(fmtPrice(data[i][1])) + '</b> &nbsp;·&nbsp; ' + chgText;
}

function chartHTML(check) {
  const data = chartPoints(check);
  if (!data.length) {
    return '<div class="card"><h3>Grafik harga</h3><p class="small muted" style="margin-top:6px">Chart tidak tersedia ' + (check.recorded ? 'di mode demo.' : '— sumber tidak menjawab saat pemeriksaan ini.') + '</p></div>';
  }
  const poolAddr = check.pool && check.pool.address;
  return '<div class="card"><h3>Grafik harga</h3>'
    + '<div class="tfrow"><button class="tf' + (chartTf === 'hour' ? ' on' : '') + '" data-tf="hour">24 jam</button><button class="tf' + (chartTf === 'day' ? ' on' : '') + '" data-tf="day">7 hari</button></div>'
    + '<div class="chartbox"><div id="chartBox">' + chartSVG(check) + '</div><div class="chartcap" id="chartCap">' + chartCap(check) + '</div></div>'
    + '<div class="chartnote">Diperiksa ' + esc(check.fetchedAtLabel) + (poolAddr ? ' · <a href="https://www.geckoterminal.com/solana/pools/' + esc(poolAddr) + '" target="_blank" rel="noopener">Chart live ↗</a>' : '') + '</div></div>';
}

function renderChart(check) {
  const box = $('#chartBox');
  if (box) box.innerHTML = chartSVG(check);
  const cap = $('#chartCap');
  if (cap) cap.innerHTML = chartCap(check);
  view.querySelectorAll('[data-tf]').forEach((b) => b.classList.toggle('on', b.dataset.tf === chartTf));
  view.querySelectorAll('[data-pt]').forEach((c) => { c.onclick = () => { chartSel = Number(c.dataset.pt); renderChart(check); }; });
}

function evidencePreviewHTML(check) {
  // Pratinjau ringkas: hanya baris inti + baris Honeypot. Baris suplemen
  // dan detail lapis honeypot (fee, riwayat jual, kontrol transfer) hanya
  // tampil di ledger lengkap layar Bukti. Satu tombol Trading saja per layar
  // (di kartu chat / aksi memo) — bukan per baris.
  const PREVIEW_HIDDEN_LABELS = ['Bagian creator', 'GoPlus — suplemen', 'Fee transfer', 'Jual di riwayat pool', 'Kontrol transfer'];
  const rows = (check.evidence || []).filter((e) => !PREVIEW_HIDDEN_LABELS.includes(e.label)).map((e, i) => {
    const det = esc(plainSource(e.source)) + ' · ' + esc(e.time)
      + (e.status === 'failed' ? '<br>Tidak tersedia / gagal — ditulis jujur, bukan karangan.' : '')
      + (e.url ? '<br><a class="src" href="' + esc(e.url) + '" target="_blank" rel="noopener">sumber ↗</a>' : '');
    return '<button class="evx' + (evOpen === i ? ' open' : '') + '" data-ev="' + i + '"><span class="rl"><span><span class="ric">' + rowIcon(e) + '</span> <b>' + esc(plainLabel(e.label)) + ':</b> ' + esc(plainValue(e)) + '</span><span class="bukti-tag">Bukti</span><span class="chev">▾</span></span><span class="det">' + det + '</span></button>';
  }).join('');
  return '<div class="card"><h3>Bukti ringkas</h3><p class="small muted" style="margin-top:4px">Ketuk Bukti untuk sumbernya. Lengkapnya di “Lihat bukti lengkap”.</p>' + rows + '</div>';
}

function memoMeta(check) {
  const s = check.signals || {};
  const parts = [];
  if (typeof s.holderCount === 'number') parts.push(s.holderCount.toLocaleString('id-ID') + ' holder');
  if (typeof s.poolAgeDays === 'number') parts.push('pool ' + s.poolAgeDays + ' hari');
  // LP 0 di fixture demo adalah placeholder, bukan hasil ukur — hanya tampilkan
  // bila terukur positif; LP 0% live tetap tampil di baris bukti RugCheck.
  const lp = check.pool && typeof check.pool.lockedLiquidityPct === 'number' ? check.pool.lockedLiquidityPct : null;
  if (lp !== null && lp > 0) parts.push('LP ' + fmtShare(lp) + ' terkunci');
  if (!parts.length) return '';
  return '<div class="meta">' + esc(parts.join(' · ')) + '</div>';
}

function memoHTML(check) {
  const t = check.token;
  const initial = esc((t.symbol || t.name || '?').slice(0, 1));
  const logo = t.imageUrl
    ? '<span class="memo-logo">' + initial + '<img src="/api/logo?u=' + encodeURIComponent(t.imageUrl) + '" alt="Logo ' + esc(t.name) + '" onerror="this.remove()"></span>'
    : '<span class="memo-logo">' + initial + '</span>';
  const barColor = check.score <= 19 ? 'linear-gradient(90deg,#4ADE80,#14B8A6)' : (check.score <= 54 ? 'linear-gradient(90deg,#FBBF24,#F59E0B)' : '#F87171');
  return '<div class="glass-hero"><div class="glass-hero__refract"></div><div class="glass-hero__tint"></div><div class="glass-hero__specular"></div>'
    + '<div class="glass-hero__content">'
    + '<div class="memo-hero">' + logo
    + '<div><div style="font-weight:800;font-size:17px">' + esc(t.name) + ' <span class="muted">(' + esc(t.symbol) + ')</span></div>'
    + verdictBadge(check.verdict) + ' <span class="muted small">skor ' + check.score + '/100</span> ' + modeTag(check.recorded) + '</div>'
    + '<span class="memo-leni"><span class="mascot" aria-hidden="true">' + leniFace(check.verdict) + '</span></span></div>'
    + '<div class="scorebar"><i style="width:' + Math.max(0, Math.min(100, check.score)) + '%;background:' + barColor + '"></i></div>'
    + '<div class="addr">' + esc(t.address) + '</div>'
    + '<div class="sub2 small">Pool ' + esc(t.dex || 'Solana') + ' · diperiksa ' + esc(check.fetchedAtLabel) + '</div>'
    + chartHTML(check)
    + (check.moneyFraming ? '<p class="money">' + esc(check.moneyFraming) + '</p>' : '')
    + evidencePreviewHTML(check)
    + memoMeta(check)
    + '<div class="why">' + esc(check.conclusion) + '</div>'
    + unknownBlock(check)
    + '</div></div>'
    + conflictBlock(check)
    + platformLinksHTML(check)
    + '<p class="attr">Verdict dihitung agen dari data di atas, bukan dari CoinGecko.<br>Data by CoinGecko API · Skor ' + check.score + ' dari rules yang dipublikasikan di README.</p>';
}

function memoActions(check) {
  const a = check.token.address;
  return '<div class="grid2">'
    + '<a class="pill" href="#/jelaskan">Jelaskan sederhana</a>'
    + '<a class="pill" href="#/bukti">Lihat bukti</a>'
    + '<a class="pill" href="#/bandingkan">Bandingkan</a>'
    + '<button class="pill" id="btnWatch">+ Pantau token ini</button>'
    + '</div>'
    + '<button class="grad-btn" id="btnRecheck">Periksa ulang</button>'
    + '<a class="ghost-btn" href="https://dexscreener.com/solana/' + esc(a) + '" target="_blank" rel="noopener">Trading ↗</a>'
    + '<a class="ghost-btn" href="https://solscan.io/token/' + esc(a) + '" target="_blank" rel="noopener">Buka di Solscan ↗</a>';
}

function extractAddress(input) {
  const m = String(input).match(/[1-9A-HJ-NP-Za-km-z]{32,44}/g);
  if (!m) return null;
  // Ambil kandidat terpanjang yang lolos base58 penuh.
  for (const c of m.sort((x, y) => y.length - x.length)) if (BASE58.test(c)) return c;
  return null;
}

// ---------- chat Leni (beranda). Desain lama (home/calon/konfirmasi/bekerja) dihapus. ----------

const STEPS = [
  { label: 'Cari pool & harga', sum: 'Likuiditas, umur pool, dan harga 24 jam dari CoinGecko.' },
  { label: 'Periksa otoritas mint & freeze', sum: 'Solana RPC getAccountInfo — otoritatif untuk otoritas.' },
  { label: 'Hitung holder terbesar', sum: 'Distribusi 10 holder terbesar + jumlah holder.' },
  { label: 'Periksa suplemen', sum: 'RugCheck (best-effort) + status honeypot dari CoinGecko.' },
  { label: 'Hitung verdict', sum: 'Rules deterministik + bobot yang dipublikasikan.' },
];

// Baris evidence per langkah, dicari BERDASARKAN LABEL — urutan evidence
// berubah bila baris opsional ada/tidak, jadi indeks tetap salah. Langkah
// verdict tidak punya baris evidence: ringkasannya disintesis dari verdict.
const STEP_EVIDENCE_LABELS = [
  ['Likuiditas pool', 'Harga 24 jam'],
  ['Otoritas mint', 'Otoritas freeze'],
  ['10 holder terbesar'],
  ['Honeypot', 'Skor RugCheck', 'GoPlus — bisa mint', 'GoPlus — suplemen', 'Fee transfer', 'Kontrol transfer'],
  [],
];

const CHAT_GREETING = 'Halo, Kang. Mau periksa token apa? Tulis namanya, atau tempel alamatnya. Aku yang periksa, Kang tinggal baca kesimpulannya.';

function chatAvatar(face) {
  return '<span class="mini" aria-hidden="true">' + (face || LENI.base) + '</span>';
}

function chatChartHTML(check) {
  const savedTf = chartTf, savedSel = chartSel;
  chartTf = 'hour'; chartSel = -1;
  const data = chartPoints(check);
  if (!data.length) { chartTf = savedTf; chartSel = savedSel; return ''; }
  const html = '<div class="chartbox" style="margin-top:10px">' + chartSVG(check) + '<div class="chartcap">' + chartCap(check) + '</div></div>';
  chartTf = savedTf; chartSel = savedSel;
  return html;
}

function chatCardHTML(check) {
  const t = check.token;
  const initial = esc((t.symbol || t.name || '?').slice(0, 1));
  const logo = t.imageUrl
    ? '<span class="memo-logo">' + initial + '<img src="/api/logo?u=' + encodeURIComponent(t.imageUrl) + '" alt="Logo ' + esc(t.name) + '" onerror="this.remove()"></span>'
    : '<span class="memo-logo">' + initial + '</span>';
  const whyQ = { LOW: 'Kenapa risikonya rendah?', WATCH: 'Kenapa waspada?', HIGH: 'Kenapa risiko tinggi?', UNKNOWN: 'Kenapa tak diketahui?' }[check.verdict] || 'Kenapa verdictnya begini?';
  return '<div class="memo-hero">' + logo
    + '<div><div style="font-weight:800;font-size:17px">' + esc(t.name) + ' <span class="muted">(' + esc(t.symbol) + ')</span></div>'
    + verdictBadge(check.verdict) + ' <span class="muted small">skor ' + check.score + '/100</span> ' + modeTag(check.recorded) + '</div>'
    + '<span class="memo-leni"><span class="mascot" aria-hidden="true">' + leniFace(check.verdict) + '</span></span></div>'
    + '<div class="scorebar"><i style="width:' + Math.max(0, Math.min(100, check.score)) + '%;background:' + scoreBarColor(check.score) + '"></i></div>'
    + '<div class="addr">' + esc(t.address) + '</div>'
    + '<div class="sub2 small">Pool ' + esc(t.dex || 'Solana') + ' · diperiksa ' + esc(check.fetchedAtLabel) + '</div>'
    + chatChartHTML(check)
    + (check.moneyFraming ? '<p class="money">' + esc(check.moneyFraming) + '</p>' : '')
    + evidencePreviewHTML(check)
    + memoMeta(check)
    + '<div class="why">' + esc(check.conclusion) + '</div>'
    + unknownBlock(check)
    + conflictBlock(check)
    + '<div class="chat-actions"><a class="btn primary" href="#/bukti">Lihat bukti lengkap</a><a class="btn ghost" href="https://dexscreener.com/solana/' + esc(t.address) + '" target="_blank" rel="noopener">Trading ↗</a></div>'
    + '<div style="margin-top:10px"><a class="small" href="#/memo">Memo lengkap →</a></div>'
    + '<div class="chat-chips"><button class="chip" data-why="1">' + whyQ + '</button><a class="chip" href="#/jelaskan">Jelaskan lebih sederhana</a></div>';
}

function chatProgressHTML(e) {
  if (e.cancelled) return 'Pemeriksaan dibatalkan.';
  if (e.error) return 'Pemeriksaan gagal: ' + esc(e.error) + '<br>Coba lagi sebentar lagi.<div class="chat-chips"><button class="chip" data-retry="' + esc(e.addr) + '">Coba lagi</button></div>';
  if (e.noResults) return esc(e.message || 'Token tidak ditemukan di indeks CoinGecko.') + '<div class="small muted" style="margin-top:6px">Tempel alamat mint lengkap (32–44 karakter) dari Solscan atau halaman pool.</div>';
  let h = 'Aku periksa ya, Kang…<div style="margin-top:8px">';
  STEPS.forEach((s, i) => {
    const done = !!e.check || i < e.stepIdx;
    const doing = !e.check && i === e.stepIdx;
    const icon = done ? '✓' : doing ? '<span class="spin"></span>' : (i + 1);
    let sum = esc(s.sum);
    if (e.check) {
      const ev = e.check.evidence || [];
      const row = STEP_EVIDENCE_LABELS[i].map((l) => ev.find((x) => x.label === l)).find(Boolean);
      if (row) sum = esc(plainValue(row)) + ' — ' + esc(plainSource(row.source)) + (row.url ? ' · <a href="' + esc(row.url) + '" target="_blank" rel="noopener">sumber ↗</a>' : '');
      else if (i === 4) sum = 'Verdict ' + esc(VERDICT_LABEL[e.check.verdict] || e.check.verdict) + ' · skor ' + e.check.score;
    }
    h += '<div class="step' + (done ? ' done' : doing ? ' doing' : '') + '"><span class="ic">' + icon + '</span><div><b>' + esc(s.label) + '</b><div class="sum">' + sum + '</div></div></div>';
  });
  h += '</div>';
  if (!e.done) h += '<div class="chat-chips"><button class="chip" data-cancel="1">Batalkan</button></div>';
  return h;
}

function chatEntryHTML(e) {
  if (e.kind === 'me') return '<div class="msg-row me"><div class="bubble user">' + esc(e.text) + '</div></div>';
  if (e.kind === 'card') {
    return '<div class="msg-row">' + chatAvatar(leniFace(e.check.verdict)) + '<div class="chat-card">' + chatCardHTML(e.check) + '</div></div>';
  }
  if (e.kind === 'options') {
    const scopeQ = /\?|\b(berita|apa|bagaimana|gimana|kenapa|kapan|siapa|apakah|tolong|jelaskan)\b/i.test(e.q);
    const body = e.cands.length
      ? 'Aku menemukan beberapa calon untuk “' + esc(e.q) + '”. Pilih SATU — ketuk untuk melihat alamat lengkapnya dulu.'
        + e.cands.map((c, i) => '<button class="cand" data-opt="' + i + '"><span class="dot">' + esc((c.symbol || '?')[0]) + '</span><span><b>' + esc(c.name) + ' (' + esc(c.symbol) + ')</b>'
          + (c.note ? ' <span class="best">' + esc(c.note) + '</span>' : '')
          + '<span class="meta"><br>' + shortAddr(c.address) + ' · ' + (c.gtVerified ? 'Terverifikasi CoinGecko · ' : '')
          + (c.liquidityUsd !== null && c.liquidityUsd !== undefined ? 'Likuiditas ' + fmtUSD(c.liquidityUsd) + ' · ' : '')
          + (c.holderCount ? c.holderCount.toLocaleString('id-ID') + ' holder' : 'holder tidak diketahui') + '</span></span></button>').join('')
        + '<div class="small muted" style="margin-top:8px">Agen tidak menebak — alamat lengkap dicek dulu sebelum diperiksa.</div>'
      : scopeQ
        ? 'Aku khusus periksa token Solana, jadi aku tidak bisa jawab berita atau pertanyaan umum. Tulis nama token atau tempel alamatnya — aku periksa likuiditas, holder, otoritas, dan honeypot-nya, lalu aku kasih kesimpulannya.<div class="chat-chips"><button class="chip" data-chip-ex="Bonk">Contoh: Bonk</button></div>'
        : 'Untuk “' + esc(e.q) + '”, aku tidak menemukan calon token yang cukup meyakinkan di indeks CoinGecko. Aku tidak menebak — tempel alamat mint lengkapnya ya, Kang.';
    return '<div class="msg-row">' + chatAvatar() + '<div class="bubble agent">' + body + '</div></div>';
  }
  if (e.kind === 'confirm') {
    const c = e.cand;
    const dis = e.answered ? ' disabled' : '';
    return '<div class="msg-row">' + chatAvatar() + '<div class="bubble agent">Periksa alamat LENGKAP ini dulu, Kang.'
      + '<div class="card"><h3>' + esc(c.name) + ' (' + esc(c.symbol) + ')</h3>'
      + '<div class="addr" style="margin-top:8px">' + esc(c.address) + '</div>'
      + '<div style="margin-top:10px"><a class="pill-btn" href="https://solscan.io/token/' + esc(c.address) + '" target="_blank" rel="noopener">Solscan ↗</a>'
      + '<a class="pill-btn" href="https://dexscreener.com/solana/' + esc(c.address) + '" target="_blank" rel="noopener">DexScreener ↗</a>'
      + '<a class="pill-btn" href="https://birdeyeterminal.com/solana/token/' + esc(c.address) + '" target="_blank" rel="noopener">Birdeye ↗</a></div>'
      + '<p class="small muted" style="margin-top:10px">' + (c.gtVerified ? 'Terverifikasi CoinGecko. ' : '')
      + (c.liquidityUsd ? 'Likuiditas ' + fmtUSD(c.liquidityUsd) + '. ' : '')
      + (c.holderCount ? c.holderCount.toLocaleString('id-ID') + ' holder.' : '') + '</p></div>'
      + '<div class="chat-chips"><button class="chip" data-yes="1"' + dis + '>Ya, token ini</button><button class="chip" data-no="1"' + dis + '>Bukan, cari lagi</button></div>'
      + '</div></div>';
  }
  if (e.kind === 'progress') return '<div class="msg-row">' + chatAvatar() + '<div class="bubble agent">' + chatProgressHTML(e) + '</div></div>';
  return '<div class="msg-row">' + chatAvatar() + '<div class="bubble agent">' + e.html + '</div></div>';
}

function renderChatMsgs() {
  const box = $('#chatMsgs');
  if (!box) return;
  box.innerHTML = state.chatLog.map(chatEntryHTML).join('');
}

function chatScroll() {
  requestAnimationFrame(() => window.scrollTo(0, document.body.scrollHeight));
}

function chatPush(e) {
  state.chatLog.push(e);
  renderChatMsgs();
  chatScroll();
}

function openCheckInChat(addr) {
  pendingChatCheck = { address: addr, display: 'Periksa ulang ' + shortAddr(addr) };
  location.hash = '#/';
}

async function chatAsk(q, display) {
  q = (q || '').trim();
  if (!q) return;
  if (chatAbort) { toast('Tunggu pemeriksaan selesai dulu.'); return; }
  chatPush({ kind: 'me', text: display || q });
  const addr = extractAddress(q);
  if (addr) { chatStartCheck(addr); return; }
  const searching = { kind: 'leni', html: '<span class="spin"></span> Mencari calon token untuk “' + esc(q) + '”…' };
  chatPush(searching);
  try {
    const data = await api('/api/candidates?q=' + encodeURIComponent(q));
    const cands = data.candidates || [];
    state.chatLog[state.chatLog.length - 1] = { kind: 'options', q, cands };
    renderChatMsgs(); chatScroll();
  } catch (err) {
    state.chatLog[state.chatLog.length - 1] = { kind: 'leni', html: 'Pencarian gagal: ' + esc(err.message) + '<br>Coba lagi sebentar lagi.' };
    renderChatMsgs(); chatScroll();
  }
}

async function chatStartCheck(addr) {
  if (chatAbort) return;
  const entry = { kind: 'progress', addr, stepIdx: 0, check: null, done: false, cancelled: false, error: null, noResults: false, message: '' };
  chatPush(entry);
  chatAbort = new AbortController();
  const timer = setInterval(() => {
    if (entry.stepIdx < 4) { entry.stepIdx++; renderChatMsgs(); }
  }, 700);
  try {
    const res = await fetch('/api/check?address=' + encodeURIComponent(addr), { signal: chatAbort.signal });
    const check = await res.json().catch(() => ({}));
    clearInterval(timer);
    chatAbort = null;
    if (!res.ok) throw new Error(check.error || ('HTTP ' + res.status));
    if (check.noResults) {
      entry.done = true; entry.noResults = true; entry.message = check.message || '';
      state.currentCheck = null;
      renderChatMsgs(); chatScroll();
      return;
    }
    state.currentCheck = check;
    entry.done = true; entry.check = check;
    renderChatMsgs();
    chatPush({ kind: 'card', check });
  } catch (e) {
    clearInterval(timer);
    chatAbort = null;
    if (e.name === 'AbortError') return;
    entry.done = true; entry.error = e.message;
    renderChatMsgs(); chatScroll();
  }
}

function onChatClick(e) {
  const t = e.target.closest('button, a');
  if (!t) return;
  if (t.dataset.chipEx) { chatAsk(t.dataset.chipEx); return; }
  if (t.dataset.opt !== undefined) {
    const entry = state.chatLog.find((x) => x.kind === 'options');
    const cand = entry && entry.cands[Number(t.dataset.opt)];
    if (!cand) return;
    chatPush({ kind: 'confirm', cand, answered: false });
    return;
  }
  if (t.dataset.yes !== undefined || t.dataset.no !== undefined) {
    const entry = [...state.chatLog].reverse().find((x) => x.kind === 'confirm' && !x.answered);
    if (!entry) return;
    entry.answered = true;
    if (t.dataset.yes !== undefined) {
      chatPush({ kind: 'me', text: 'Ya, token ini' });
      chatStartCheck(entry.cand.address);
    } else {
      renderChatMsgs();
      chatPush({ kind: 'leni', html: 'Oke, tulis nama atau alamat lain ya, Kang.' });
    }
    return;
  }
  if (t.dataset.why !== undefined) {
    const check = state.currentCheck;
    if (!check) return;
    const reasons = (check.breakdown || []).map((b) => '<li>' + esc(b.reason) + ' (+' + b.points + ')</li>').join('');
    const body = reasons
      ? 'Ini alasan verdictnya, Kang:<ul style="margin:6px 0 0 16px;line-height:1.7">' + reasons + '</ul><div class="small muted" style="margin-top:6px">Total skor ' + check.score + '/100.</div>'
      : 'Tidak ada faktor risiko yang terpicu — skor 0. Makanya verdictnya ' + esc(VERDICT_LABEL[check.verdict] || check.verdict) + '.';
    chatPush({ kind: 'leni', html: body });
    return;
  }
  if (t.dataset.retry !== undefined) { chatStartCheck(t.dataset.retry); return; }
  if (t.dataset.cancel !== undefined) {
    const entry = [...state.chatLog].reverse().find((x) => x.kind === 'progress' && !x.done);
    if (entry) { entry.done = true; entry.cancelled = true; }
    if (chatAbort) chatAbort.abort();
    renderChatMsgs();
    return;
  }
  if (t.hasAttribute('data-ev')) {
    const btn = t.closest('.evx');
    if (btn) btn.classList.toggle('open');
    return;
  }
}

function renderChat() {
  evOpen = -1;
  if (!state.chatLog.length) {
    state.chatLog.push({
      kind: 'leni',
      html: esc(CHAT_GREETING)
        + (state.status && state.status.mode === 'demo' ? '<div class="small muted" style="margin-top:8px">Mode demo: data contoh yang ditandai Recorded.</div>' : '')
        + '<div class="chat-chips"><button class="chip" data-chip-ex="Bonk">Contoh: Bonk</button><button class="chip" data-chip-ex="Jupiter">Contoh: Jupiter</button><button class="chip" data-chip-ex="XYZ">Contoh: XYZ</button></div>',
    });
  }
  view.innerHTML = '<div class="chat-wrap"><div id="chatMsgs"></div>'
    + '<form class="chat-composer" id="chatForm"><div class="composer-bar"><input type="text" id="chatInput" placeholder="Tulis nama token atau tempel alamat…" autocomplete="off"><button type="submit" aria-label="Kirim">➤</button></div></form></div>';
  document.body.classList.remove('drawer-open');
  renderChatMsgs();
  $('#chatForm').onsubmit = (ev) => {
    ev.preventDefault();
    const inp = $('#chatInput');
    const q = inp.value;
    inp.value = '';
    inp.focus();
    chatAsk(q);
  };
  $('#chatMsgs').addEventListener('click', onChatClick);
  if (pendingChatCheck) {
    const p = pendingChatCheck;
    pendingChatCheck = null;
    chatAsk(p.address, p.display);
  } else {
    chatScroll();
  }
}

function thresholdCardHTML(check) {
  const price = check.price && typeof check.price.usd === 'number' ? fmtPrice(check.price.usd) : '—';
  return '<div class="card" id="thresholdCard"><h3>Ambang harga</h3>'
    + '<p class="small muted" style="margin-top:4px">Bila harga melewati ambang saat pantauan diperiksa, peringatan masuk ke log. Harga saat ini: <b>' + price + '</b> per token.</p>'
    + '<form id="thresholdForm" class="threshold-row"><input type="number" id="thresholdInput" step="any" min="0" inputmode="decimal" placeholder="Ambang USD, mis. 0.00002"><button class="pill-btn" type="submit">Simpan ambang</button><button class="pill-btn" type="button" id="thresholdDelete" style="display:none">Hapus ambang</button></form>'
    + '<p class="small" id="thresholdStatus" style="margin-top:8px"></p></div>';
}

async function loadThresholdCard(check) {
  const statusEl = $('#thresholdStatus');
  const input = $('#thresholdInput');
  const form = $('#thresholdForm');
  const delBtn = $('#thresholdDelete');
  if (!form || !input) return;
  let entry = null;
  try {
    const data = await api('/api/watch');
    entry = (data.watch || []).find((w) => w.address === check.token.address) || null;
  } catch { /* anggap belum dipantau */ }
  const price = check.price && typeof check.price.usd === 'number' ? check.price.usd : null;
  const render = () => {
    const has = !!(entry && typeof entry.thresholdUsd === 'number');
    if (delBtn) delBtn.style.display = has ? '' : 'none';
    if (has) {
      input.value = entry.thresholdUsd;
      let side = '';
      if (price !== null) {
        side = price < entry.thresholdUsd ? ' Harga saat ini di bawah ambang.'
          : price > entry.thresholdUsd ? ' Harga saat ini di atas ambang.'
          : ' Harga saat ini tepat di ambang.';
      }
      statusEl.textContent = 'Ambang aktif: ' + fmtPrice(entry.thresholdUsd) + '.' + side + ' Token ini sudah dipantau.';
    } else {
      statusEl.textContent = entry ? 'Belum ada ambang. Token ini sudah dipantau.' : 'Menyimpan ambang juga menambahkan token ini ke pantauan.';
    }
  };
  render();
  if (delBtn) delBtn.onclick = async () => {
    try {
      const r = await api('/api/watch/threshold', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ address: check.token.address, thresholdUsd: null }) });
      if (!r.ok) { toast(r.error || 'Gagal menghapus ambang.'); return; }
      entry = { thresholdUsd: null, lastPriceUsd: r.lastPriceUsd };
      input.value = '';
      toast('Ambang dihapus.');
      render();
    } catch (err) { toast('Gagal: ' + err.message); }
  };
  form.onsubmit = async (e) => {
    e.preventDefault();
    const raw = input.value.trim();
    if (!raw) { toast('Isi dulu ambang harganya.'); return; }
    try {
      const r = await api('/api/watch/threshold', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ address: check.token.address, thresholdUsd: Number(raw) }) });
      if (!r.ok) { toast(r.error || 'Gagal menyimpan ambang.'); return; }
      entry = { thresholdUsd: r.thresholdUsd, lastPriceUsd: r.lastPriceUsd };
      toast('Ambang disimpan.');
      render();
    } catch (err) { toast('Gagal: ' + err.message); }
  };
}

function memoFootHTML() {
  return '<div class="card" id="memoFoot"><h3>Riwayat & pengingat</h3><p class="small muted" style="margin-top:4px"><span class="spin"></span> Memuat…</p></div>';
}

async function loadMemoFoot(check) {
  const el = $('#memoFoot');
  if (!el) return;
  const addr = check.token.address;
  let hist = null, watch = null, mine = null;
  try {
    const [h, w] = await Promise.all([api('/api/history'), api('/api/watch')]);
    hist = (h.history || []).find((x) => x.address === addr) || null;
    watch = (w.watch || []).find((x) => x.address === addr) || null;
    mine = (w.alerts || []).filter((a) => a.address === addr);
    state.alerts = w.alerts || state.alerts; updateAlertBadge();
  } catch {
    el.innerHTML = '<h3>Riwayat & pengingat</h3><p class="small muted" style="margin-top:4px">Tidak bisa dimuat saat ini.</p>';
    return;
  }
  const unread = (mine || []).filter((a) => !a.read).length;
  const histVal = hist
    ? 'Terakhir ' + hist.checkedAtLabel + ' · skor ' + hist.score + (hist.changes && hist.changes.length ? ' · ' + hist.changes.length + ' perubahan' : '')
    : 'Pemeriksaan ini yang pertama';
  const watchVal = watch
    ? 'Dipantau tiap 15 menit' + (typeof watch.thresholdUsd === 'number' ? ' · ambang ' + fmtPrice(watch.thresholdUsd) : ' · tanpa ambang')
    : 'Belum dipantau';
  const alertVal = unread > 0 ? unread + ' belum dibaca' : 'Tidak ada yang belum dibaca';
  el.innerHTML = '<h3>Riwayat & pengingat</h3>'
    + '<a class="footrow" href="#/riwayat"><span class="fl">Riwayat</span><span class="fv">' + esc(histVal) + ' ›</span></a>'
    + '<a class="footrow" href="#/pantau"><span class="fl">Pengingat</span><span class="fv">' + esc(watchVal) + ' ›</span></a>'
    + '<a class="footrow" href="#/peringatan"><span class="fl">Peringatan</span><span class="fv">' + esc(alertVal) + ' ›</span></a>';
}

function renderMemo() {
  const check = state.currentCheck;
  if (!check) { location.hash = '#/'; return; }
  chartTf = 'hour'; chartSel = -1; evOpen = -1;
  view.innerHTML = '<h1>Memo riset</h1>' + memoHTML(check) + memoActions(check) + thresholdCardHTML(check) + memoFootHTML();
  view.querySelectorAll('[data-tf]').forEach((b) => { b.onclick = () => { chartTf = b.dataset.tf; chartSel = -1; renderChart(check); }; });
  renderChart(check);
  view.querySelectorAll('[data-ev]').forEach((b) => { b.onclick = () => { const i = Number(b.dataset.ev); evOpen = evOpen === i ? -1 : i; view.querySelectorAll('[data-ev]').forEach((x) => x.classList.toggle('open', Number(x.dataset.ev) === evOpen)); }; });
  $('#btnWatch').onclick = async () => {
    try {
      const r = await api('/api/watch', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ address: check.token.address }) });
      toast(r.already ? 'Token ini sudah ada di pantauan.' : 'Ditambahkan ke pantauan.');
      location.hash = '#/pantau';
    } catch (e) { toast('Gagal: ' + e.message); }
  };
  $('#btnRecheck').onclick = () => { pendingChatCheck = { address: check.token.address, display: 'Periksa ulang ' + check.token.name }; location.hash = '#/'; };
  loadThresholdCard(check);
  loadMemoFoot(check);
}

// Bahasa awam untuk layar Bukti + pratinjau memo: label/nilai/sumber teknis
// dari engine diterjemahkan di tampilan saja. Kontrak data (label teknis)
// tidak berubah — filter pratinjau, langkah working, dan tes tetap memakainya.
const PLAIN_LABELS = {
  'Likuiditas pool': 'Uang yang bisa langsung ditukar',
  '10 holder terbesar': '10 orang terbesar pegang',
  'Jumlah holder': 'Jumlah pemegang',
  'Otoritas mint': 'Pembuat bisa cetak koin baru?',
  'Otoritas freeze': 'Pembuat bisa membekukan koin?',
  'Ekstensi Token-2022': 'Fitur tambahan token',
  'Harga 24 jam': 'Harga 24 jam',
  'Umur pool': 'Sudah berapa lama diperdagangkan',
  'Honeypot': 'Bisa dijual atau tidak? (honeypot)',
  'Skor RugCheck': 'Nilai pemeriksa luar (RugCheck)',
  'LP terkunci (RugCheck)': 'Uang pool yang terkunci',
  'Risiko RugCheck': 'Risiko menurut RugCheck',
  'GoPlus — bisa mint': 'GoPlus: pembuat bisa cetak koin?',
  'GoPlus — bisa dibekukan': 'GoPlus: pembuat bisa membekukan?',
  'GoPlus — metadata bisa diubah': 'GoPlus: info token bisa diubah?',
  'GoPlus — transfer hook': 'GoPlus: ada kait transfer?',
  'GoPlus — suplemen': 'Pemeriksa luar (GoPlus)',
  'Fee transfer': 'Potongan saat pindah tangan',
  'Jual di riwayat pool': 'Sudah ada yang berhasil jual?',
  'Kontrol transfer': 'Pembuat bisa memblokir jualan?',
  'Bagian creator': 'Bagian pembuat',
};
const EXT_NAMES = {
  transferFeeConfig: 'fee transfer', metadataPointer: 'penunjuk metadata', tokenMetadata: 'info token',
  transferHook: 'kait transfer', permanentDelegate: 'delegasi permanen', pausable: 'bisa dijeda',
  nonTransferable: 'tak bisa dipindah', defaultAccountState: 'status akun bawaan',
  mintCloseAuthority: 'otoritas tutup mint', interestBearingConfig: 'bunga',
  confidentialTransferMint: 'transfer rahasia', confidentialTransferFeeConfig: 'fee transfer rahasia',
  scaledUiAmountConfig: 'skala jumlah', groupPointer: 'penunjuk grup',
  groupMemberPointer: 'penunjuk anggota grup', tokenGroup: 'grup token', tokenGroupMember: 'anggota grup',
};
function plainLabel(l) { return PLAIN_LABELS[l] || l; }
function plainExtList(v) { return String(v).split(',').map((s) => EXT_NAMES[s.trim()] || s.trim()).join(', '); }
function plainValue(e) {
  const v = e.value;
  if (e.label === 'Otoritas mint' || e.label === 'Otoritas freeze') {
    if (v === 'Dicabut') return 'Tidak bisa';
    if (v === 'Masih aktif') return 'Masih bisa';
    return v;
  }
  if (e.label === 'Honeypot') {
    if (v === 'Tidak terdeteksi — simulasi jual berhasil') return 'Bisa dijual — simulasi berhasil';
    if (v === 'Simulasi jual gagal — belum tentu honeypot') return 'Belum pasti — simulasi gagal, bukan berarti honeypot';
    if (v === 'Ya — ditandai CoinGecko') return 'Ya — ditandai CoinGecko';
    if (v === 'Tidak') return 'Tidak';
    return v;
  }
  if (e.label === 'Fee transfer') {
    if (v === '0% — tidak ada fee') return 'Tidak ada potongan';
    if (v === 'Tidak dilaporkan') return 'Tidak ada datanya';
    const m = String(v).match(/^([\d.,]+)% dari setiap transfer$/);
    if (m) return m[1] + '% dari setiap pindahan';
    return v;
  }
  if (e.label === 'Jual di riwayat pool') {
    const m = String(v).match(/^(\d+) jual dari (\d+) trade terakhir$/);
    if (m) return Number(m[1]) === 0 ? 'Belum ada yang berhasil jual dari ' + m[2] + ' jualan terakhir' : m[1] + ' dari ' + m[2] + ' jualan terakhir berhasil';
    if (v === 'Gagal diambil') return 'Tidak bisa diambil';
    return v;
  }
  if (e.label === 'Kontrol transfer') {
    if (v === 'Tidak ada — program token tidak bisa memblokir jual') return 'Tidak bisa memblokir jualan';
    const m = String(v).match(/^Ada: (.+)$/);
    if (m) return 'Ada: ' + plainExtList(m[1]);
    return v;
  }
  if (e.label === 'Ekstensi Token-2022') return plainExtList(v);
  if (e.label === 'GoPlus — bisa mint') {
    if (v === 'Masih bisa mint') return 'Masih bisa cetak koin baru';
    if (v === 'Tidak bisa mint') return 'Tidak bisa cetak koin baru';
    return v;
  }
  return v;
}
function plainSource(s) {
  const base = String(s || '').split(' — ')[0];
  return base.replace('Jupiter Ultra', 'Jupiter');
}

// Simbol per baris bukti — kunci = label teknis dari engine.
const ROW_ICONS = {
  'Likuiditas pool': '💧',
  '10 holder terbesar': '👥',
  'Jumlah holder': '🧍',
  'Otoritas mint': '🖨️',
  'Otoritas freeze': '❄️',
  'Ekstensi Token-2022': '🧩',
  'Umur pool': '📅',
  'Honeypot': '🪤',
  'Skor RugCheck': '⭐',
  'LP terkunci (RugCheck)': '🔒',
  'Risiko RugCheck': '⚠️',
  'GoPlus — bisa mint': '🖨️',
  'GoPlus — bisa dibekukan': '❄️',
  'GoPlus — metadata bisa diubah': '✏️',
  'GoPlus — transfer hook': '🔗',
  'GoPlus — suplemen': '🔎',
  'Fee transfer': '✂️',
  'Jual di riwayat pool': '💸',
  'Kontrol transfer': '🚫',
  'Bagian creator': '👤',
};
function rowIcon(e) {
  if (e.label === 'Harga 24 jam') {
    const v = String(e.value || '').trim();
    if (v.startsWith('-')) return '📉';
    if (v.startsWith('+')) return '📈';
    return '📊';
  }
  return ROW_ICONS[e.label] || '🔍';
}
function scoreBarColor(score) {
  return score <= 19 ? 'linear-gradient(90deg,#4ADE80,#14B8A6)' : (score <= 54 ? 'linear-gradient(90deg,#FBBF24,#F59E0B)' : '#F87171');
}

function renderEvidence() {
  const check = state.currentCheck;
  if (!check) { location.hash = '#/'; return; }
  const rows = (check.evidence || []).map((e) => '<div class="ev-row"><span><span class="ric">' + rowIcon(e) + '</span> <b>' + esc(plainLabel(e.label)) + '</b><br><span class="muted small">' + esc(plainSource(e.source)) + ' · ' + esc(e.time) + '</span></span><span class="rv">' + esc(plainValue(e))
    + (e.url ? '<a class="src" href="' + esc(e.url) + '" target="_blank" rel="noopener">sumber ↗</a>' : '')
    + (e.status === 'failed' ? '<span class="st-failed"><br>Tidak tersedia / gagal</span>' : '') + '</span></div>').join('');
  const breakdown = (check.breakdown || []).map((b) => '<div class="kv"><span>' + esc(b.reason) + '</span><b>+' + b.points + '</b></div>').join('');
  view.innerHTML = '<h1>Bukti</h1><p class="lead">Di bawah ini semua pemeriksaan yang Mus lakukan, ditulis dengan bahasa sederhana. Yang gagal ditulis jujur. ' + esc(check.token.name) + ' ' + verdictBadge(check.verdict) + modeTag(check.recorded) + '</p>'
    + '<div class="scorebar" style="margin-top:2px"><i style="width:' + Math.max(0, Math.min(100, check.score)) + '%;background:' + scoreBarColor(check.score) + '"></i></div><p class="small muted">Skor ' + check.score + '/100</p>'
    + conflictBlock(check)
    + '<div class="card"><h3>Semua pemeriksaan</h3>' + rows + '</div>'
    + '<div class="card"><h3>Kenapa verdictnya begini</h3><div style="margin-top:6px">' + (breakdown || '<p class="small muted">Tidak ada faktor risiko yang terpicu — skor 0.</p>') + '</div>'
    + '<div class="kv"><span><b>Total skor</b></span><b>' + check.score + '</b></div>'
    + '<p class="small muted" style="margin-top:8px">Skor 0–19 = risiko rendah, 20–54 = waspada, 55 ke atas = risiko tinggi. Kalau ada pemeriksaan inti yang gagal, verdict tidak pernah jadi risiko rendah.' + (check.capped ? ' Verdict pemeriksaan ini dibatasi di WASPADA karena ada cek yang gagal.' : '') + (check.floored ? ' Verdict pemeriksaan ini dinaikkan ke WASPADA karena ada cek yang gagal.' : '') + '</p></div>'
    + '<div class="card" id="quoteCard"><h3>Tes bisa dijual atau tidak</h3><p class="small muted">Meminta kuote Jupiter (hanya kuote, tanpa eksekusi)…</p></div>'
    + '<a class="ghost-btn" href="#/memo">Kembali ke memo</a>';
  // Kuote Jupiter: best-effort, kegagalan dinyatakan jujur.
  api('/api/quote?inputMint=' + encodeURIComponent(check.token.address) + '&amount=100000000')
    .then((q) => {
      const el = $('#quoteCard');
      if (!el) return;
      if (q.available) {
        const labels = (q.routeLabels || []).join(', ');
        const dec = check.token && typeof check.token.decimals === 'number' ? check.token.decimals : null;
        const amt = dec !== null ? (100000000 / Math.pow(10, dec)).toLocaleString('id-ID') + ' ' + esc(check.token.symbol || 'token') : '100.000.000 unit dasar';
        const solNum = Number(q.outAmount) / 1e9;
        const out = Number.isFinite(solNum) ? solNum.toLocaleString('id-ID', { maximumFractionDigits: 6 }) + ' SOL' : esc(q.outAmount) + ' lamport';
        el.innerHTML = '<h3>Tes bisa dijual atau tidak</h3><p class="small" style="margin-top:6px">Tes jual (hanya perkiraan kuote, bukan jual sungguhan): menjual ' + amt + ' diperkirakan menerima <b>' + out + '</b> (dampak harga ' + esc(q.priceImpactPct) + '%' + (labels ? ', lewat ' + esc(labels) : '') + ').</p>';
      } else {
        let extra = '';
        // Perkiraan aritmetika dari harga CoinGecko — BUKAN kuote Jupiter.
        // Hanya di mode live; di mode demo harga adalah contoh yang direkam.
        const priceUsd = check.price && typeof check.price.usd === 'number' ? check.price.usd : null;
        const decimals = check.token && typeof check.token.decimals === 'number' ? check.token.decimals : null;
        if (!check.recorded && priceUsd !== null && decimals !== null) {
          const amount = 100000000 / Math.pow(10, decimals);
          const value = amount * priceUsd;
          extra = '<p class="small" style="margin-top:6px">Perkiraan dari harga CoinGecko saat ini (' + fmtPrice(priceUsd) + ' per token): ' + amount.toLocaleString('id-ID') + ' ' + esc(check.token.symbol || 'token') + ' ≈ <b>' + fmtPrice(value) + '</b>. Ini hitungan aritmetika dari harga — bukan kuote Jupiter, dan tidak membuktikan token bisa dijual.</p>';
        }
        el.innerHTML = '<h3>Tes bisa dijual atau tidak</h3><p class="small muted" style="margin-top:6px">' + esc(q.reason || 'Tidak tersedia.') + '</p>' + extra;
      }
    })
    .catch(() => {
      const el = $('#quoteCard');
      if (el) el.innerHTML = '<h3>Tes bisa dijual atau tidak</h3><p class="small muted" style="margin-top:6px">Tidak tersedia saat ini.</p>';
    });
}

async function renderExplain() {
  const check = state.currentCheck;
  if (!check) { location.hash = '#/'; return; }
  view.innerHTML = '<h1>Jelaskan sederhana</h1><p class="lead">Versi sederhana dari memo ' + esc(check.token.name) + '.</p><p class="small muted"><span class="spin"></span> Menulis ulang…</p>';
  try {
    const data = await api('/api/explain?address=' + encodeURIComponent(check.token.address));
    view.innerHTML = '<h1>Jelaskan sederhana</h1><p class="lead">Versi sederhana dari memo ' + esc(check.token.name) + ' ' + verdictBadge(check.verdict) + modeTag(data.recorded) + '</p>'
      + data.lines.map((l) => '<div class="card"><h3>' + esc(l.title) + '</h3><p style="margin-top:6px;font-size:14px;line-height:1.65">' + esc(l.body) + '</p></div>').join('')
      + '<a class="grad-btn" href="#/memo">Kembali ke memo lengkap</a>';
  } catch (e) {
    view.innerHTML = '<div class="empty">Gagal memuat penjelasan: ' + esc(e.message) + '</div><a class="ghost-btn" href="#/memo">Kembali ke memo</a>';
  }
}

async function renderCompare() {
  const check = state.currentCheck;
  if (!check) { location.hash = '#/'; return; }
  const addr = check.token.address;
  view.innerHTML = '<h1>Bandingkan sejenis</h1><p class="lead">Empat metrik yang sama, urutan yang sama. ' + esc(check.token.name) + ' dibandingkan dengan token sejenis.</p><p class="small muted" style="margin-top:10px"><span class="spin"></span> Mencari pembanding…</p>';
  try {
    const data = await api('/api/compare?address=' + encodeURIComponent(addr));
    const items = [ { address: addr, name: check.token.name, symbol: check.token.symbol, liquidityUsd: check.signals.liquidityUsd, top10Pct: check.signals.top10Pct, mintAuthority: check.signals.mintAuthority, priceChange24h: check.signals.priceChange24h, verdict: check.verdict, score: check.score, recorded: check.recorded, self: true }, ...(data.items || []) ];
    view.innerHTML = '<h1>Bandingkan sejenis</h1><p class="lead">Empat metrik yang sama, urutan yang sama.' + (data.note ? ' ' + esc(data.note) : '') + '</p>'
      + items.map((it) => '<div class="card" ' + (it.self ? 'style="border-color:rgba(74,222,128,.5)"' : '') + '><h3>' + esc(it.name) + ' (' + esc(it.symbol) + ')' + (it.self ? ' <span class="tag-live">Token ini</span>' : '') + ' ' + verdictBadge(it.verdict) + modeTag(it.recorded) + '</h3>'
        + '<div class="addr">' + esc(it.address) + '</div>'
        + '<div class="rows">'
        + '<div class="row"><span class="rl">Likuiditas USD</span><span class="rv">' + fmtUSD(it.liquidityUsd) + '</span></div>'
        + '<div class="row"><span class="rl">10 holder terbesar</span><span class="rv">' + fmtShare(it.top10Pct) + '</span></div>'
        + '<div class="row"><span class="rl">Otoritas mint</span><span class="rv">' + AUTHORITY_LABEL[it.mintAuthority] + '</span></div>'
        + '<div class="row"><span class="rl">Harga 24 jam</span><span class="rv">' + fmtPct(it.priceChange24h) + '</span></div>'
        + '</div><button class="ghost-btn btn-open" data-addr="' + esc(it.address) + '">Periksa token ini</button></div>').join('')
      + '<a class="ghost-btn" href="#/memo">Kembali ke memo</a>';
    view.querySelectorAll('.btn-open').forEach((b) => { b.onclick = () => openCheckInChat(b.dataset.addr); });
  } catch (e) {
    view.innerHTML = '<div class="empty">Perbandingan gagal: ' + esc(e.message) + '</div><a class="ghost-btn" href="#/memo">Kembali ke memo</a>';
  }
}

async function renderHistory() {
  view.innerHTML = '<h1>Riwayat pemeriksaan</h1><p class="lead">Setiap pemeriksaan dicatat di perangkat ini, beserta apa yang berubah sejak pemeriksaan sebelumnya.</p><p class="small muted" style="margin-top:10px"><span class="spin"></span> Memuat…</p>';
  try {
    const data = await api('/api/history');
    const hist = data.history || [];
    if (!hist.length) {
      view.innerHTML = '<h1>Riwayat pemeriksaan</h1><div class="empty">Belum ada pemeriksaan.<br>Periksa satu token dulu, riwayatnya muncul di sini.</div><a class="grad-btn" href="#/">Periksa token</a>';
      return;
    }
    view.innerHTML = '<h1>Riwayat pemeriksaan</h1><p class="lead">' + hist.length + ' pemeriksaan.</p>'
      + hist.map((h) => '<div class="card"><h3>' + esc(h.name) + ' (' + esc(h.symbol) + ') ' + verdictBadge(h.verdict) + modeTag(h.recorded) + '</h3>'
        + '<div class="addr">' + esc(h.address) + '</div>'
        + '<p class="small muted" style="margin-top:6px">Diperiksa ' + esc(h.checkedAtLabel) + ' · skor ' + h.score + '</p>'
        + (h.changes && h.changes.length ? '<div style="margin-top:8px"><b class="small">Apa yang berubah:</b>' + h.changes.map((c) => '<div class="kv"><span>' + esc(c.label) + '</span><span class="' + (c.direction === 'buruk' ? 'diff-buruk' : 'diff-baik') + '">' + esc(c.before) + ' → ' + esc(c.after) + '</span></div>').join('') + '</div>' : '<p class="small muted" style="margin-top:8px">Tidak ada perubahan sejak pemeriksaan sebelumnya.</p>')
        + '<button class="ghost-btn btn-open" data-addr="' + esc(h.address) + '">Periksa lagi</button></div>').join('');
    view.querySelectorAll('.btn-open').forEach((b) => { b.onclick = () => openCheckInChat(b.dataset.addr); });
  } catch (e) {
    view.innerHTML = '<div class="empty">Gagal memuat riwayat: ' + esc(e.message) + '</div>';
  }
}

async function renderSettings() {
  view.innerHTML = '<h1>Pengaturan</h1><p class="lead">Pengaturan aplikasi ini. Tidak ada dompet, tidak ada kunci — kunci CoinGecko hanya dibaca server dari .env.</p>'
    + '<div class="card"><h3>Mode data</h3><p class="small" id="setMode"><span class="spin"></span> Memuat…</p></div>'
    + '<div class="card"><h3>Riwayat pemeriksaan</h3><p class="small muted">Menghapus semua entri riwayat di perangkat ini. Pantauan tidak ikut terhapus.</p><button class="ghost-btn" id="clearHistoryBtn">Hapus riwayat</button><p class="small" id="clearHistoryStatus" style="margin-top:8px"></p></div>'
    + '<div class="card"><h3>Tentang</h3><p class="small">Agen Riset Token — Long Tail · AI Agents · Solana. Memeriksa likuiditas, holder, otoritas, dan honeypot dari data CoinGecko, Solana RPC, RugCheck, GoPlus, dan Jupiter, lalu memberi kesimpulan berbahasa sederhana.</p><p class="small muted" style="margin-top:8px">Bukan saran finansial. Verdict dihitung agen dari data di atas, bukan dari CoinGecko.</p></div>';
  try {
    const st = state.status || await api('/api/status');
    state.status = st;
    const el = $('#setMode');
    if (el) {
      if (st.mode === 'live') {
        const srcs = Object.entries(st.sources || {}).filter(([, v]) => v).map(([k]) => k).join(', ');
        el.textContent = st.note + (srcs ? ' Sumber aktif: ' + srcs + '.' : '');
      } else {
        el.textContent = st.note;
      }
    }
  } catch {
    const el = $('#setMode');
    if (el) el.textContent = 'Mode tidak bisa dimuat.';
  }
  $('#clearHistoryBtn').onclick = async () => {
    if (!confirm('Hapus semua riwayat pemeriksaan?')) return;
    const statusEl = $('#clearHistoryStatus');
    statusEl.textContent = 'Menghapus…';
    try {
      const r = await api('/api/history', { method: 'DELETE' });
      statusEl.textContent = 'Riwayat dihapus (' + r.cleared + ' entri).';
    } catch (e) {
      statusEl.textContent = 'Gagal menghapus: ' + e.message;
    }
  };
}

async function renderWatch() {
  view.innerHTML = '<h1>Pantauan</h1><p class="lead">Token yang dipantau diperiksa ulang tiap 15 menit selama aplikasi jalan. Peringatan masuk ke log, tanpa duplikat.</p><p class="small muted" style="margin-top:10px"><span class="spin"></span> Memuat…</p>';
  try {
    const data = await api('/api/watch');
    state.watch = data.watch || [];
    state.alerts = data.alerts || [];
    updateAlertBadge();
    if (!state.watch.length) {
      view.innerHTML = '<h1>Pantauan</h1><div class="empty"><b>Belum ada token yang dipantau.</b><br>Periksa satu token, lalu tekan “+ Pantau token ini”.<br><br>Pemantauan berhenti bila aplikasi dimatikan — tidak ada server yang selalu jalan.</div><a class="grad-btn" href="#/">Periksa token</a>';
      return;
    }
    view.innerHTML = '<h1>Pantauan</h1><p class="lead">' + state.watch.length + ' token dipantau.' + (data.recorded ? ' (Recorded)' : '') + '</p>'
      + '<button class="grad-btn" id="btnCheckNow">Periksa semua sekarang</button>'
      + state.watch.map((w) => {
        const t = typeof w.thresholdUsd === 'number' ? w.thresholdUsd : null;
        const lp = typeof w.lastPriceUsd === 'number' ? w.lastPriceUsd : null;
        let tStatus = 'Belum ada ambang harga.';
        if (t !== null && lp !== null) {
          tStatus = 'Ambang ' + fmtPrice(t) + ' · harga terakhir ' + fmtPrice(lp) + (lp < t ? ' (di bawah ambang)' : lp > t ? ' (di atas ambang)' : ' (tepat di ambang)');
        } else if (t !== null) {
          tStatus = 'Ambang ' + fmtPrice(t) + ' · harga terakhir belum diketahui.';
        }
        return '<div class="card"><h3>' + esc(w.name) + ' (' + esc(w.symbol) + ') ' + verdictBadge(w.verdict) + modeTag(w.recorded) + '</h3>'
        + '<div class="addr">' + esc(w.address) + '</div>'
        + '<p class="small muted" style="margin-top:6px">Terakhir diperiksa ' + esc(w.lastCheckedAtLabel) + ' · skor ' + w.score
        + ' · likuiditas ' + fmtUSD(w.signals.liquidityUsd) + ' · 10 holder ' + fmtShare(w.signals.top10Pct) + '</p>'
        + '<p class="small muted">' + tStatus + '</p>'
        + '<form class="threshold-row" data-addr="' + esc(w.address) + '"><input type="number" step="any" min="0" inputmode="decimal" placeholder="Ambang USD, mis. 0.00002" value="' + (t !== null ? esc(String(t)) : '') + '"><button class="pill-btn" type="submit">Simpan ambang</button>' + (t !== null ? '<button class="pill-btn btn-clear" type="button">Hapus</button>' : '') + '</form>'
        + '<div class="grid2"><button class="pill btn-open" data-addr="' + esc(w.address) + '">Periksa</button><button class="pill btn-del" data-addr="' + esc(w.address) + '" style="color:var(--danger)">Berhenti pantau</button></div></div>';
      }).join('')
      + '<a class="ghost-btn" href="#/peringatan">Lihat log peringatan</a>';
    $('#btnCheckNow').onclick = async () => {
      toast('Memeriksa ulang semua pantauan…');
      try {
        const r = await api('/api/check-now', { method: 'POST' });
        const n = (r.results || []).filter((x) => x.ok).length;
        const alerts = (r.results || []).reduce((a, x) => a + (x.newAlerts || 0), 0);
        toast(alerts > 0 ? alerts + ' peringatan baru.' : 'Selesai — ' + n + ' token diperiksa, tidak ada perubahan besar.');
        renderWatch();
      } catch (e) { toast('Gagal: ' + e.message); }
    };
    view.querySelectorAll('.btn-open').forEach((b) => { b.onclick = () => openCheckInChat(b.dataset.addr); });
    view.querySelectorAll('.btn-del').forEach((b) => {
      b.onclick = async () => {
        await api('/api/watch?address=' + encodeURIComponent(b.dataset.addr), { method: 'DELETE' });
        toast('Pantauan dihentikan.');
        renderWatch();
      };
    });
    view.querySelectorAll('form.threshold-row').forEach((f) => {
      const addr = f.dataset.addr;
      const input = f.querySelector('input');
      f.onsubmit = async (e) => {
        e.preventDefault();
        const raw = (input.value || '').trim();
        if (!raw) { toast('Isi dulu ambang harganya.'); return; }
        try {
          const r = await api('/api/watch/threshold', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ address: addr, thresholdUsd: Number(raw) }) });
          if (!r.ok) { toast(r.error || 'Gagal menyimpan ambang.'); return; }
          toast('Ambang disimpan.');
          renderWatch();
        } catch (err) { toast('Gagal: ' + err.message); }
      };
      const clear = f.querySelector('.btn-clear');
      if (clear) {
        clear.onclick = async () => {
          try {
            await api('/api/watch/threshold', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ address: addr, thresholdUsd: null }) });
            toast('Ambang dihapus.');
            renderWatch();
          } catch (err) { toast('Gagal: ' + err.message); }
        };
      }
    });
  } catch (e) {
    view.innerHTML = '<div class="empty">Gagal memuat pantauan: ' + esc(e.message) + '</div>';
  }
}

async function renderAlerts() {
  view.innerHTML = '<h1>Log peringatan</h1><p class="lead">Setiap peringatan membawa apa yang berubah, angka sebelum/sesudah, link sumber, dan waktu.</p><p class="small muted" style="margin-top:10px"><span class="spin"></span> Memuat…</p>';
  try {
    const data = await api('/api/watch');
    state.alerts = data.alerts || [];
    updateAlertBadge();
    if (!state.alerts.length) {
      view.innerHTML = '<h1>Log peringatan</h1><div class="empty"><b>Belum ada peringatan.</b><br>Peringatan muncul bila verdict memburuk, likuiditas turun lebih dari separuh, holder besar/creator menjual, atau otoritas berubah.</div><a class="grad-btn" href="#/pantau">Ke pantauan</a>';
      return;
    }
    view.innerHTML = '<h1>Log peringatan</h1><p class="lead">' + state.alerts.length + ' peringatan.</p>'
      + state.alerts.map((a) => '<button class="alert' + (a.read ? '' : ' unread') + '" data-id="' + esc(a.id) + '"><b>' + esc(a.title) + '</b> — ' + esc(a.name)
        + modeTag(a.recorded) + '<div class="small" style="margin-top:4px">' + esc(a.detail) + '</div>'
        + '<div class="delta">' + esc(a.before) + ' → <b>' + esc(a.after) + '</b></div>'
        + '<div class="when">' + esc(a.atLabel) + ' · ' + esc(a.source) + (a.url ? ' · <a href="' + esc(a.url) + '" target="_blank" rel="noopener" onclick="event.stopPropagation()">sumber ↗</a>' : '') + '</div></button>').join('')
      + '<a class="ghost-btn" href="#/pantau">Ke pantauan</a>';
    view.querySelectorAll('.alert').forEach((b) => {
      b.onclick = async () => {
        await api('/api/alerts/read', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ id: b.dataset.id }) });
        b.classList.remove('unread');
        updateAlertBadge();
      };
    });
  } catch (e) {
    view.innerHTML = '<div class="empty">Gagal memuat peringatan: ' + esc(e.message) + '</div>';
  }
}

function updateAlertBadge() {
  const badge = $('#alertBadge');
  const n = (state.alerts || []).filter((a) => !a.read).length;
  badge.hidden = n === 0;
  badge.textContent = n;
}

function route() {
  const h = location.hash || '#/';
  document.querySelectorAll('[data-nav]').forEach((a) => {
    const key = a.dataset.nav;
    a.classList.toggle('on', (key === 'home' && (h === '#/' || h === '#/memo' || h === '#/bukti' || h === '#/jelaskan' || h === '#/bandingkan'))
      || (key === 'pantau' && h === '#/pantau')
      || (key === 'riwayat' && h === '#/riwayat')
      || (key === 'peringatan' && h === '#/peringatan')
      || (key === 'pengaturan' && h === '#/pengaturan'));
  });
  window.scrollTo(0, 0);
  if (h === '#/') renderChat();
  else if (h === '#/memo') renderMemo();
  else if (h === '#/bukti') renderEvidence();
  else if (h === '#/jelaskan') renderExplain();
  else if (h === '#/bandingkan') renderCompare();
  else if (h === '#/riwayat') renderHistory();
  else if (h === '#/pantau') renderWatch();
  else if (h === '#/peringatan') renderAlerts();
  else if (h === '#/pengaturan') renderSettings();
  else renderChat();
}

function openDrawer() { document.body.classList.add('drawer-open'); }
function closeDrawer() { document.body.classList.remove('drawer-open'); }
$('#btnDrawerTop').onclick = openDrawer;
$('#btnDrawerClose').onclick = closeDrawer;
$('#drawerOverlay').onclick = closeDrawer;
$('#drawer').addEventListener('click', (ev) => { if (ev.target.closest('a')) closeDrawer(); });

async function init() {
  try {
    state.status = await api('/api/status');
    const badge = $('#modeBadge');
    badge.textContent = state.status.mode === 'demo' ? 'Mode demo' : 'Mode live';
    badge.classList.add(state.status.mode);
    $('#drawerCard').innerHTML = state.status.mode === 'live'
      ? '<b>Mode live</b><p>Data langsung dari CoinGecko Pro + Solana RPC + RugCheck.</p>'
      : '<b>Mode demo</b><p>Data contoh yang ditandai Recorded. Mode live memakai kunci CoinGecko dari .env.</p>';
  } catch {
    $('#modeBadge').textContent = 'Offline';
  }
  try {
    const data = await api('/api/watch');
    state.alerts = data.alerts || [];
    updateAlertBadge();
  } catch { /* abaikan */ }
  window.addEventListener('hashchange', route);
  route();
}
init();
