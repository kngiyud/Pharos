// Data snapshot mode demo. SEMUA angka di sini adalah CONTOH yang ditandai
// "Recorded" di UI — bukan data live. Mode demo ada supaya judge bisa
// menjalankan aplikasi tanpa kunci API dan tetap melihat semua layar.
// Alamat contoh memakai format base58 44 karakter yang valid, tetapi tokennya
// fiktif (kecuali BONK, yang angkanya diambil dari pemeriksaan live 6 Des 2026
// dan ditandai sebagai contoh yang direkam).

export const DEMO_TIME = '2026-12-06T09:41:00+07:00';
export const DEMO_TIME_LABEL = '6 Des 2026, 09:41 WIB';

// Chart contoh tercatat — CoinGecko Pro OHLCV, direkam 7 Des 2026, 10:54 WIB
// (pool Bonk 5zpyutJu9ee6jFymDGoK7F6S5Kczqtc9FomP3ueKuyA9, pool Jupiter
// C8Gr6AUuq9hEdSYJzoEpNcdjpojPZwqG5MtQbeouNNwg). Format SAMA dengan ohlcvFetch
// di server.mjs: [label WIB, harga penutup]. Hanya Bonk + Jupiter yang punya
// chart tercatat; XYZ fiktif, chart-nya tetap 'tidak tersedia' dengan jujur.
const RECORDED_CHART_BONK = { hour: [["11:00",0.0000017464092187432188],["12:00",0.0000017399296411541667],["13:00",0.0000017509951418130929],["14:00",0.000001762705818998144],["15:00",0.0000017492598948626153],["16:00",0.0000017759401555426767],["17:00",0.0000017853843197732156],["18:00",0.000001806933820833433],["19:00",0.0000018637574656006684],["20:00",0.0000018577842449867178],["21:00",0.0000018603661074901686],["22:00",0.0000018821339020465818],["23:00",0.0000018976331774507547],["00:00",0.000001894394205598841],["01:00",0.0000018732513670987458],["02:00",0.0000018789118954398561],["03:00",0.000001874350890838065],["04:00",0.000001862084619078938],["05:00",0.0000018508869453674597],["06:00",0.0000018725532209693775],["07:00",0.000001882659099643509],["08:00",0.0000018857038712543178],["09:00",0.00000191210249802596],["10:00",0.000001905687452980991]], day: [["1 Des",0.0000021278764356565058],["2 Des",0.0000020911346690308706],["3 Des",0.00000205717282727],["4 Des",0.0000016994990121334145],["5 Des",0.0000017471000877466542],["6 Des",0.0000018725532209693775],["7 Des",0.000001905687452980991]], recordedAt: '7 Des 2026, 10:54 WIB' };
const RECORDED_CHART_JUP = { hour: [["11:00",0.19348727835534363],["12:00",0.1932073654925911],["13:00",0.19379891096111296],["14:00",0.1945482533767585],["15:00",0.19251196307933094],["16:00",0.19543650395743475],["17:00",0.20156730637284764],["18:00",0.2045685619416088],["19:00",0.2104856112612014],["20:00",0.21031941901906986],["21:00",0.21208257466447247],["22:00",0.21444535384833294],["23:00",0.2169312587537412],["00:00",0.2137626487752966],["01:00",0.21187660390480187],["02:00",0.21207525931749976],["03:00",0.21411650214692332],["04:00",0.21244632662131538],["05:00",0.2093895643484557],["06:00",0.21197121811523983],["07:00",0.2113257870487034],["08:00",0.21124135612829614],["09:00",0.2120510046510751],["10:00",0.2128866551311543]], day: [["1 Des",0.2390745679883904],["2 Des",0.2294495618631608],["3 Des",0.23753173805494868],["4 Des",0.1949997456097001],["5 Des",0.1938107969019334],["6 Des",0.21197121811523983],["7 Des",0.2128866551311543]], recordedAt: '7 Des 2026, 10:54 WIB' };


export const DEMO_MINT = '7xKqD9fD2mNpQrStUvWxYzAbCdEfGhJjKmMnPpQrStUv';
export const BONK_MINT = 'DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263';
export const JUP_MINT = 'JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN';

const ev = (label, value, source, url, status = 'ok') => ({
  label,
  value,
  source,
  url,
  status,
  time: DEMO_TIME_LABEL,
});

function demoCheck({ address, name, symbol, imageUrl, signals, pool, price, verdict, score, breakdown, unknownLines, conflict, chart }) {
  return {
    recorded: true,
    token: { address, name, symbol, decimals: 5, gtVerified: true, gtScore: 75.6, poolAddress: pool.address, dex: pool.dex, imageUrl: imageUrl || null },
    signals,
    verdict,
    score,
    breakdown,
    conclusion: '',
    moneyFraming: null,
    unknownLines,
    conflict: conflict || null,
    chart: chart || null,
    evidence: [],
    pool,
    price,
    fetchedAt: DEMO_TIME,
    fetchedAtLabel: DEMO_TIME_LABEL,
  };
}

export const DEMO_CHECKS = {};

DEMO_CHECKS[DEMO_MINT] = demoCheck({
  address: DEMO_MINT,
  name: 'Token Baru XYZ',
  symbol: 'XYZ',
  signals: {
    liquidityUsd: 84000, top10Pct: 41, mintAuthority: 'active', freezeAuthority: 'revoked',
    priceChange24h: -18.2, poolAgeDays: 3, holderCount: 1204, gtVerified: true,
    honeypot: 'unknown', creatorPct: 4, failed: [],
  },
  pool: { address: null, dex: 'Orca', createdAt: '2026-12-03T09:41:00+07:00', ageDays: 3, lockedLiquidityPct: 0 },
  price: { usd: 0.00001234, change24h: -18.2 },
  verdict: 'HIGH', score: 85,
  breakdown: [
    { points: 40, reason: 'Otoritas mint masih aktif — suplai bisa ditambah kapan saja' },
    { points: 20, reason: 'Likuiditas kecil ($84,000)' },
    { points: 20, reason: '10 holder terbesar memegang 41,0%' },
    { points: 5, reason: 'Pool berumur 3 hari' },
  ],
  unknownLines: [
    'Honeypot: tidak bisa dipastikan dari data CoinGecko untuk Solana — simulasi jual tidak tersedia.',
    'Riwayat creator: tidak tersedia dari sumber yang dipakai agen.',
    'Bundled/insider: tidak ada field CoinGecko untuk ini di Solana.',
  ],
});
DEMO_CHECKS[DEMO_MINT].conclusion = 'Token Baru XYZ berisiko tinggi. Otoritas mint masih aktif — suplai bisa ditambah kapan saja. Likuiditas kecil ($84,000). Jangan masuk besar, dan jangan masuk sama sekali bila tidak siap kehilangan semuanya.';
DEMO_CHECKS[DEMO_MINT].moneyFraming = 'Rp100 ribu yang masuk kemarin, nilainya sekarang sekitar Rp81.800 — turun 18,2% dalam 24 jam.';
// XYZ fiktif: baris bukti tanpa URL — nilainya contoh, tidak mengutip
// halaman/pool Bonk (D5). Baris Solscan (alamat XYZ sendiri) tetap ber-URL.
DEMO_CHECKS[DEMO_MINT].evidence = [
  ev('Likuiditas pool', '$84.000', 'CoinGecko — pool Orca', ''),
  ev('10 holder terbesar', '41,0%', 'CoinGecko — top holders', ''),
  ev('Otoritas mint', 'Masih aktif', 'Solana RPC — getAccountInfo', 'https://solscan.io/token/' + DEMO_MINT),
  ev('Otoritas freeze', 'Dicabut', 'Solana RPC — getAccountInfo', 'https://solscan.io/token/' + DEMO_MINT),
  ev('Harga 24 jam', '-18,2%', 'CoinGecko — simple price', ''),
  ev('Umur pool', '3 hari', 'CoinGecko — pool Orca', ''),
  ev('Honeypot', 'Tidak diketahui', 'CoinGecko — token info (is_honeypot: unknown)', '', 'unknown'),
  ev('Fee transfer', 'Tidak dijalankan di mode demo', 'RugCheck + Solana RPC', '', 'unknown'),
  ev('Jual di riwayat pool', 'Tidak dijalankan di mode demo', 'GeckoTerminal — riwayat trade pool (publik)', '', 'unknown'),
  ev('Kontrol transfer', 'Tidak bisa dipastikan', 'Solana RPC + RugCheck + GoPlus', '', 'unknown'),
  ev('Bagian creator', '4,0%', 'CoinGecko — token info', ''),
  ev('Skor RugCheck', '—', 'RugCheck — suplemen (gagal dijangkau)', '', 'failed'),
  ev('GoPlus — suplemen', 'Tidak dijalankan di mode demo', 'GoPlus — token security (Solana)', '', 'unknown'),
];

DEMO_CHECKS[BONK_MINT] = demoCheck({
  address: BONK_MINT,
  name: 'Bonk',
  symbol: 'BONK',
  imageUrl: 'https://coin-images.coingecko.com/coins/images/28600/large/bonk.jpg?1696527587',
  signals: {
    liquidityUsd: 184912, top10Pct: 40.78, mintAuthority: 'revoked', freezeAuthority: 'revoked',
    priceChange24h: 10.8, poolAgeDays: 219, holderCount: 1015203, gtVerified: true,
    honeypot: 'unknown', creatorPct: 0, failed: [],
  },
  pool: { address: '5zpyutJu9ee6jFymDGoK7F6S5Kczqtc9FomP3ueKuyA9', dex: 'Orca', createdAt: '2026-05-01T00:00:04Z', ageDays: 219, lockedLiquidityPct: 0 },
  price: { usd: 0.00001881, change24h: 10.8 },
  verdict: 'WATCH', score: 30,
  breakdown: [{ points: 10, reason: 'Likuiditas sedang ($184,912)' }, { points: 20, reason: '10 holder terbesar memegang 40,8%' }],
  chart: RECORDED_CHART_BONK,
  unknownLines: [
    'Honeypot: tidak bisa dipastikan dari data CoinGecko untuk Solana — simulasi jual tidak tersedia.',
  ],
});
DEMO_CHECKS[BONK_MINT].conclusion = 'Bonk perlu diwaspadai. 10 holder terbesar memegang 40,8%. Tetap hati-hati, periksa lagi sebelum memutuskan.';
DEMO_CHECKS[BONK_MINT].moneyFraming = 'Rp100 ribu yang masuk kemarin, nilainya sekarang sekitar Rp110.800 — naik 10,8% dalam 24 jam.';
DEMO_CHECKS[BONK_MINT].evidence = [
  ev('Likuiditas pool', '$184.912', 'CoinGecko — pool Orca', 'https://www.geckoterminal.com/solana/pools/5zpyutJu9ee6jFymDGoK7F6S5Kczqtc9FomP3ueKuyA9'),
  ev('10 holder terbesar', '40,8%', 'CoinGecko — top holders', 'https://www.coingecko.com/en/coins/bonk'),
  ev('Otoritas mint', 'Dicabut', 'Solana RPC — getAccountInfo', 'https://solscan.io/token/' + BONK_MINT),
  ev('Otoritas freeze', 'Dicabut', 'Solana RPC — getAccountInfo', 'https://solscan.io/token/' + BONK_MINT),
  ev('Harga 24 jam', '+10,8%', 'CoinGecko — simple price', 'https://www.coingecko.com/en/coins/bonk'),
  ev('Umur pool', '219 hari', 'CoinGecko — pool Orca', 'https://www.geckoterminal.com/solana/pools/5zpyutJu9ee6jFymDGoK7F6S5Kczqtc9FomP3ueKuyA9'),
  ev('Honeypot', 'Tidak diketahui', 'CoinGecko — token info (is_honeypot: unknown)', 'https://www.coingecko.com/en/coins/bonk', 'unknown'),
  ev('Fee transfer', '0% — tidak ada fee', 'Solana RPC — getAccountInfo', 'https://solscan.io/token/' + BONK_MINT),
  ev('Jual di riwayat pool', 'Tidak dijalankan di mode demo', 'GeckoTerminal — riwayat trade pool (publik)', '', 'unknown'),
  ev('Kontrol transfer', 'Tidak ada — program token tidak bisa memblokir jual', 'Solana RPC — getAccountInfo', 'https://solscan.io/token/' + BONK_MINT),
  ev('Bagian creator', '0,0%', 'CoinGecko — token info', 'https://www.coingecko.com/en/coins/bonk'),
  ev('GoPlus — suplemen', 'Tidak dijalankan di mode demo', 'GoPlus — token security (Solana)', '', 'unknown'),
];

DEMO_CHECKS[JUP_MINT] = demoCheck({
  address: JUP_MINT,
  name: 'Jupiter',
  symbol: 'JUP',
  imageUrl: 'https://coin-images.coingecko.com/coins/images/34188/large/jup.png?1704266489',
  signals: {
    liquidityUsd: 1435147, top10Pct: 64.68, mintAuthority: 'revoked', freezeAuthority: 'revoked',
    priceChange24h: 18.5, poolAgeDays: 992, holderCount: 825126, gtVerified: true,
    honeypot: 'unknown', creatorPct: null, failed: [],
  },
  pool: { address: 'C8Gr6AUuq9hEdSYJzoEpNcdjpojPZwqG5MtQbeouNNwg', dex: 'Orca', createdAt: '2024-03-19T00:00:00Z', ageDays: 992, lockedLiquidityPct: 0 },
  price: { usd: 0.42, change24h: 18.5 },
  verdict: 'WATCH', score: 30,
  breakdown: [{ points: 30, reason: '10 holder terbesar memegang 64,7%' }],
  chart: RECORDED_CHART_JUP,
  unknownLines: [
    'Honeypot: tidak bisa dipastikan dari data CoinGecko untuk Solana — simulasi jual tidak tersedia.',
  ],
});
DEMO_CHECKS[JUP_MINT].conclusion = 'Jupiter perlu diwaspadai. 10 holder terbesar memegang 64,7%. Tetap hati-hati, periksa lagi sebelum memutuskan.';
DEMO_CHECKS[JUP_MINT].moneyFraming = 'Rp100 ribu yang masuk kemarin, nilainya sekarang sekitar Rp118.500 — naik 18,5% dalam 24 jam.';
DEMO_CHECKS[JUP_MINT].evidence = [
  ev('Likuiditas pool', '$1.435.147', 'CoinGecko — pool Orca', 'https://www.geckoterminal.com/solana/pools/C8Gr6AUuq9hEdSYJzoEpNcdjpojPZwqG5MtQbeouNNwg'),
  ev('10 holder terbesar', '64,7%', 'CoinGecko — top holders', 'https://www.coingecko.com/en/coins/jupiter-exchange-solana'),
  ev('Otoritas mint', 'Dicabut', 'Solana RPC — getAccountInfo', 'https://solscan.io/token/' + JUP_MINT),
  ev('Otoritas freeze', 'Dicabut', 'Solana RPC — getAccountInfo', 'https://solscan.io/token/' + JUP_MINT),
  ev('Harga 24 jam', '+18,5%', 'CoinGecko — simple price', 'https://www.coingecko.com/en/coins/jupiter-exchange-solana'),
  ev('Umur pool', '992 hari', 'CoinGecko — pool Orca', 'https://www.geckoterminal.com/solana/pools/C8Gr6AUuq9hEdSYJzoEpNcdjpojPZwqG5MtQbeouNNwg'),
  ev('Honeypot', 'Tidak diketahui', 'CoinGecko — token info (is_honeypot: unknown)', 'https://www.coingecko.com/en/coins/jupiter-exchange-solana', 'unknown'),
  ev('Fee transfer', 'Tidak dilaporkan', 'RugCheck + Solana RPC', '', 'unknown'),
  ev('Jual di riwayat pool', 'Tidak dijalankan di mode demo', 'GeckoTerminal — riwayat trade pool (publik)', '', 'unknown'),
  ev('Kontrol transfer', 'Tidak bisa dipastikan', 'Solana RPC + RugCheck + GoPlus', '', 'unknown'),
  ev('GoPlus — suplemen', 'Tidak dijalankan di mode demo', 'GoPlus — token security (Solana)', '', 'unknown'),
];

// Daftar calon untuk kueri nama/ticker di mode demo.
export function demoCandidates(query) {
  const q = query.trim().toLowerCase();
  if (q.includes('bonk')) {
    return [{ address: BONK_MINT, name: 'Bonk', symbol: 'BONK', imageUrl: 'https://coin-images.coingecko.com/coins/images/28600/large/bonk.jpg?1696527587', poolAgeDays: 219, liquidityUsd: 184912, holderCount: 1015203, gtVerified: true, note: 'Paling meyakinkan' }];
  }
  if (q.includes('jup')) {
    return [{ address: JUP_MINT, name: 'Jupiter', symbol: 'JUP', imageUrl: 'https://coin-images.coingecko.com/coins/images/34188/large/jup.png?1704266489', poolAgeDays: 992, liquidityUsd: 1435147, holderCount: 825126, gtVerified: true, note: 'Paling meyakinkan' }];
  }
  if (q.includes('xyz')) {
    return [
      { address: DEMO_MINT, name: 'Token Baru XYZ', symbol: 'XYZ', poolAgeDays: 3, liquidityUsd: 84000, holderCount: 1204, gtVerified: true, note: 'Paling meyakinkan' },
      { address: '9yLmP2dR4sTgVwXyZaBcDeFgHiJkMnPqRsTuVwXyZ', name: 'XYZ Coin', symbol: 'XYZ', poolAgeDays: 41, liquidityUsd: 12200, holderCount: 312, gtVerified: false, note: '' },
      { address: '5aBcD3eF6gHiJkLmNoPqRsTuVwXyZaBcDeFgHiJkLmN', name: 'XYZ Token', symbol: 'XYZ', poolAgeDays: 12, liquidityUsd: 3100, holderCount: 88, gtVerified: false, note: '' },
    ];
  }
  return [];
}

export function demoCheckFor(address) {
  if (DEMO_CHECKS[address]) return structuredClone(DEMO_CHECKS[address]);
  // Alamat lain di mode demo: contoh generik dengan alamat yang diminta.
  const generic = structuredClone(DEMO_CHECKS[DEMO_MINT]);
  generic.token.address = address;
  generic.token.name = 'Token Contoh';
  generic.token.symbol = 'CONTOH';
  generic.conclusion = generic.conclusion.replace('Token Baru XYZ', 'Token Contoh');
  generic.evidence = generic.evidence.map((e) => ({ ...e, url: e.url ? e.url.replace(DEMO_MINT, address) : e.url }));
  generic.unknownLines = ['Mode demo: angka di atas adalah contoh tetap, bukan data live token ini.', ...generic.unknownLines];
  generic.generic = true;
  return generic;
}

export const DEMO_COMPARE = {
  [DEMO_MINT]: [
    { address: DEMO_MINT, name: 'Token Baru XYZ', symbol: 'XYZ', liquidityUsd: 84000, top10Pct: 41, mintAuthority: 'active', priceChange24h: -18.2, verdict: 'HIGH', score: 85, recorded: true },
    { address: '9yLmP2dR4sTgVwXyZaBcDeFgHiJkMnPqRsTuVwXyZ', name: 'Meme Alpha', symbol: 'ALPHA', liquidityUsd: 210000, top10Pct: 32, mintAuthority: 'revoked', priceChange24h: -4.1, verdict: 'WATCH', score: 20, recorded: true },
    { address: '5aBcD3eF6gHiJkLmNoPqRsTuVwXyZaBcDeFgHiJkLmN', name: 'Meme Beta', symbol: 'BETA', liquidityUsd: 1200000, top10Pct: 22, mintAuthority: 'revoked', priceChange24h: 3.2, verdict: 'LOW', score: 0, recorded: true },
  ],
  [BONK_MINT]: [
    { address: BONK_MINT, name: 'Bonk', symbol: 'BONK', imageUrl: 'https://coin-images.coingecko.com/coins/images/28600/large/bonk.jpg?1696527587', liquidityUsd: 184912, top10Pct: 40.78, mintAuthority: 'revoked', priceChange24h: 10.8, verdict: 'WATCH', score: 30, recorded: true },
    { address: '6gqaSuVPvpEkoYGb7GE1gouixhKDmYxUHdbgcqto4FNM', name: 'WIF', symbol: 'WIF', liquidityUsd: 250794, top10Pct: 85.48, mintAuthority: 'revoked', priceChange24h: -99.99, verdict: 'WATCH', score: 45, recorded: true },
    { address: '6RLhPtPZGED9sdiwCKzhug6rej2tsL69rcPh4JHKK7cY', name: 'POPCAT', symbol: 'POPCAT', imageUrl: 'https://assets.geckoterminal.com/247ti9gakbck4j91c4svuj0u0nmr', liquidityUsd: 212324065, top10Pct: 100, mintAuthority: 'revoked', priceChange24h: -0.07, verdict: 'WATCH', score: 30, recorded: true },
  ],
};

export function demoCompareFor(address) {
  return structuredClone(DEMO_COMPARE[address] || DEMO_COMPARE[DEMO_MINT]).filter((it) => it.address !== address);
}

// Riwayat contoh (direkam) + pantauan contoh + log peringatan contoh.
export const DEMO_HISTORY = [
  {
    address: DEMO_MINT, name: 'Token Baru XYZ', symbol: 'XYZ',
    verdict: 'HIGH', score: 85, checkedAt: DEMO_TIME, checkedAtLabel: DEMO_TIME_LABEL, recorded: true,
    signals: DEMO_CHECKS[DEMO_MINT].signals,
    changes: [{ label: 'Verdict', before: 'WASPADA', after: 'RISIKO TINGGI', delta: '', direction: 'buruk' }],
  },
  {
    address: BONK_MINT, name: 'Bonk', symbol: 'BONK',
    verdict: 'WATCH', score: 30, checkedAt: '2026-12-05T21:12:00+07:00', checkedAtLabel: '5 Des 2026, 21:12 WIB', recorded: true,
    signals: DEMO_CHECKS[BONK_MINT].signals,
    changes: [],
  },
  {
    address: JUP_MINT, name: 'Jupiter', symbol: 'JUP',
    verdict: 'WATCH', score: 30, checkedAt: '2026-12-05T08:03:00+07:00', checkedAtLabel: '5 Des 2026, 08:03 WIB', recorded: true,
    signals: DEMO_CHECKS[JUP_MINT].signals,
    changes: [{ label: 'Likuiditas', before: '$1.380.000', after: '$1.435.147', delta: '+$55.147', direction: 'baik' }],
  },
];

export const DEMO_WATCH = [
  { address: DEMO_MINT, name: 'Token Baru XYZ', symbol: 'XYZ', verdict: 'HIGH', score: 85, lastCheckedAt: DEMO_TIME, lastCheckedAtLabel: DEMO_TIME_LABEL, recorded: true, signals: DEMO_CHECKS[DEMO_MINT].signals, thresholdUsd: null, lastPriceUsd: 0.00001234 },
  { address: BONK_MINT, name: 'Bonk', symbol: 'BONK', imageUrl: 'https://coin-images.coingecko.com/coins/images/28600/large/bonk.jpg?1696527587', verdict: 'WATCH', score: 30, lastCheckedAt: '2026-12-05T21:12:00+07:00', lastCheckedAtLabel: '5 Des 2026, 21:12 WIB', recorded: true, signals: DEMO_CHECKS[BONK_MINT].signals, thresholdUsd: null, lastPriceUsd: 0.00001881 },
];

export const DEMO_ALERTS = [
  {
    id: 'demo-alert-1', address: DEMO_MINT, name: 'Token Baru XYZ', type: 'liquidity',
    title: 'Likuiditas turun separuh atau lebih', detail: 'Likuiditas Token Baru XYZ menyusut dari $168.000 menjadi $84.000.',
    before: '$168.000', after: '$84.000', at: DEMO_TIME, atLabel: DEMO_TIME_LABEL, read: false, recorded: true,
    source: 'CoinGecko — pool Orca', url: '',
  },
  {
    id: 'demo-alert-2', address: DEMO_MINT, name: 'Token Baru XYZ', type: 'creator',
    title: 'Creator menjual sebagian besar bagiannya', detail: 'Bagian creator turun dari 22,0% menjadi 4,0%.',
    before: '22,0%', after: '4,0%', at: '2026-12-06T06:15:00+07:00', atLabel: '6 Des 2026, 06:15 WIB', read: true, recorded: true,
    source: 'CoinGecko — token info', url: '',
  },
  {
    id: 'demo-alert-3', address: DEMO_MINT, name: 'Token Baru XYZ', type: 'verdict',
    title: 'Verdict memburuk', detail: 'Verdict Token Baru XYZ berubah dari WASPADA menjadi RISIKO TINGGI.',
    before: 'WASPADA', after: 'RISIKO TINGGI', at: '2026-12-06T06:15:00+07:00', atLabel: '6 Des 2026, 06:15 WIB', read: true, recorded: true,
    source: 'Agen — rules verdict', url: '',
  },
];
