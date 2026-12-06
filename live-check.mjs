// Parsing respons live CoinGecko + Solana RPC + RugCheck menjadi sinyal verdict.
// Bentuk data di sini TERVERIFIKASI dari respons asli (helper konektor CoinGecko,
// 6 Des 2026, token BONK) — lihat EVAL di README.md.
// Modul ini tidak memanggil jaringan: server.mjs yang mengambil data, modul ini
// yang menafsirkannya, supaya penafsirannya bisa diuji dengan fixture.
import { computeVerdict, buildConclusion, buildMoneyFraming } from './verdict.mjs';

const fmtUSD = (n) => '$' + Number(n).toLocaleString('en-US', { maximumFractionDigits: 0 });
const fmtPct = (n) => (n > 0 ? '+' : '') + Number(n).toFixed(1).replace('.', ',') + '%';
// Pangsa statis (bukan perubahan): tanpa tanda '+'.
const fmtShare = (n) => Number(n).toFixed(1).replace('.', ',') + '%';

export function mapAuthority(v) {
  if (v === null || v === undefined || v === '') return 'unknown';
  if (v === 'no' || v === false) return 'revoked';
  if (typeof v === 'string') return 'active';
  return 'unknown';
}

export function parseLiveCheck(mint, opts = {}, atLabel) {
  const { info, tokenData, topHolders, pool, price, rpc, rug, goplus: goplusData, sellSim, trades, chart } = opts || {};
  const ia = info?.data?.attributes || null;
  const ta = tokenData?.data?.attributes || null;
  const evidence = [];
  const failed = [];
  const at = atLabel || '';

  const ev = (label, value, source, url, status = 'ok') => evidence.push({ label, value, source, url, status, time: at });

  // --- likuiditas + umur pool ---
  let liquidityUsd = null;
  let poolAgeDays = null;
  let poolAddress = null;
  let poolDex = null;
  if (pool && pool.attributes) {
    poolAddress = (pool.id || '').replace(/^solana_/, '');
    poolDex = pool.relationships?.dex?.data?.id || null;
    const reserve = Number(pool.attributes.reserve_in_usd);
    // Reserve $0 yang nyata adalah angka, bukan kegagalan — tampilkan apa adanya.
    if (Number.isFinite(reserve)) liquidityUsd = reserve;
    const created = pool.attributes.pool_created_at;
    const createdMs = created ? new Date(created).getTime() : NaN;
    // Tanggal tidak valid atau masa depan = umur tidak diketahui: tanpa baris
    // umur, tanpa poin pool muda. Jangan pernah menampilkan "NaN hari".
    if (Number.isFinite(createdMs) && createdMs <= Date.now()) {
      poolAgeDays = Math.floor((Date.now() - createdMs) / 86400000);
    }
  }
  let liquidityTokenLevel = false;
  if (liquidityUsd === null && ta && Number.isFinite(Number(ta.total_reserve_in_usd))) {
    liquidityUsd = Number(ta.total_reserve_in_usd);
    liquidityTokenLevel = true;
  }
  if (liquidityUsd !== null) {
    ev('Likuiditas pool', fmtUSD(liquidityUsd), liquidityTokenLevel ? 'CoinGecko — token info (total reserve semua pool)' : 'CoinGecko — pool Solana', poolAddress ? `https://www.geckoterminal.com/solana/pools/${poolAddress}` : 'https://www.coingecko.com/en/coins/' + (ia?.coingecko_coin_id || ''));
  } else {
    failed.push('liquidity');
    ev('Likuiditas pool', 'Gagal diambil', 'CoinGecko — pool Solana', '', 'failed');
  }
  if (poolAgeDays !== null) {
    ev('Umur pool', `${poolAgeDays} hari`, 'CoinGecko — pool Solana', poolAddress ? `https://www.geckoterminal.com/solana/pools/${poolAddress}` : '');
  }

  // --- holder ---
  let top10Pct = null;
  let holderCount = null;
  let creatorPct = null;
  if (ia?.holders?.distribution_percentage?.top_10 !== undefined) {
    top10Pct = Number(ia.holders.distribution_percentage.top_10);
    holderCount = Number(ia.holders.count) || null;
  }
  if (topHolders) {
    const holders = Array.isArray(topHolders) ? topHolders : (topHolders?.attributes?.holders || []);
    if (Array.isArray(holders) && holders.length > 0) {
      const sum = holders.slice(0, 10).reduce((acc, h) => acc + (Number(h.percentage) || 0), 0);
      // Daftar terpotong (<10) tidak boleh menimpa angka top-10 dari info —
      // pakai info bila ada. Daftar parsial hanya dipakai bila info diam.
      if (sum > 0 && (holders.length >= 10 || top10Pct === null)) top10Pct = sum;
    }
  }
  if (ia?.developer_holding_percentage !== undefined && ia.developer_holding_percentage !== null) {
    creatorPct = Number(ia.developer_holding_percentage);
  }
  if (top10Pct !== null) {
    ev('10 holder terbesar', fmtShare(top10Pct), 'CoinGecko — top holders', 'https://www.coingecko.com/en/coins/' + (ia?.coingecko_coin_id || ''));
  } else {
    failed.push('holders');
    ev('10 holder terbesar', 'Gagal diambil', 'CoinGecko — top holders', '', 'failed');
  }
  if (holderCount !== null) ev('Jumlah holder', holderCount.toLocaleString('id-ID'), 'CoinGecko — token info', 'https://www.coingecko.com/en/coins/' + (ia?.coingecko_coin_id || ''));
  if (creatorPct !== null) ev('Bagian creator', fmtShare(creatorPct), 'CoinGecko — token info', 'https://www.coingecko.com/en/coins/' + (ia?.coingecko_coin_id || ''));

  // --- otoritas: RPC otoritatif, CoinGecko pembanding ---
  let mintAuthority = 'unknown';
  let freezeAuthority = 'unknown';
  let rpcAuthority = null;
  if (rpc?.data?.parsed?.info) {
    const inf = rpc.data.parsed.info;
    rpcAuthority = {
      mint: inf.mintAuthority === null || inf.mintAuthority === undefined ? 'revoked' : 'active',
      freeze: inf.freezeAuthority === null || inf.freezeAuthority === undefined ? 'revoked' : 'active',
    };
    mintAuthority = rpcAuthority.mint;
    freezeAuthority = rpcAuthority.freeze;
  }
  const cgMint = mapAuthority(ia?.mint_authority);
  const cgFreeze = mapAuthority(ia?.freeze_authority);
  const conflicts = [];
  if (rpcAuthority) {
    if (cgMint !== 'unknown' && cgMint !== rpcAuthority.mint) {
      conflicts.push({ field: 'mintAuthority', coingecko: cgMint, rpc: rpcAuthority.mint, used: 'rpc' });
    }
    if (cgFreeze !== 'unknown' && cgFreeze !== rpcAuthority.freeze) {
      conflicts.push({ field: 'freezeAuthority', coingecko: cgFreeze, rpc: rpcAuthority.freeze, used: 'rpc' });
    }
  } else {
    if (cgMint !== 'unknown') mintAuthority = cgMint;
    if (cgFreeze !== 'unknown') freezeAuthority = cgFreeze;
  }
  // null bila tidak ada konflik; array bila ada (bisa dua-duanya).
  const conflict = conflicts.length ? conflicts : null;
  if (mintAuthority === 'unknown' && freezeAuthority === 'unknown' && cgMint === 'unknown' && cgFreeze === 'unknown') {
    failed.push('authority');
  }
  ev('Otoritas mint', mintAuthority === 'active' ? 'Masih aktif' : mintAuthority === 'revoked' ? 'Dicabut' : 'Tidak diketahui',
    rpcAuthority ? 'Solana RPC — getAccountInfo' : 'CoinGecko — token info', `https://solscan.io/token/${mint}`,
    mintAuthority === 'unknown' ? 'failed' : 'ok');
  ev('Otoritas freeze', freezeAuthority === 'active' ? 'Masih aktif' : freezeAuthority === 'revoked' ? 'Dicabut' : 'Tidak diketahui',
    rpcAuthority ? 'Solana RPC — getAccountInfo' : 'CoinGecko — token info', `https://solscan.io/token/${mint}`,
    freezeAuthority === 'unknown' ? 'failed' : 'ok');
  const extensions = rpc?.data?.parsed?.info?.extensions;
  if (Array.isArray(extensions) && extensions.length > 0) {
    ev('Ekstensi Token-2022', extensions.map((e) => e.extension).join(', '), 'Solana RPC — getAccountInfo', `https://solscan.io/token/${mint}`);
  }

  // --- harga ---
  let priceChange24h = null;
  let priceUsd = null;
  if (price?.data?.attributes?.h24_price_change_percentage) {
    const v = price.data.attributes.h24_price_change_percentage[mint];
    if (v !== undefined && v !== null) priceChange24h = Number(v);
  }
  if (priceChange24h === null && pool?.attributes?.price_change_percentage?.h24 !== undefined) {
    priceChange24h = Number(pool.attributes.price_change_percentage.h24);
  }
  if (price?.data?.attributes?.token_prices) {
    const v = price.data.attributes.token_prices[mint];
    if (v !== undefined) priceUsd = Number(v);
  }
  if (priceUsd === null && ta?.price_usd) priceUsd = Number(ta.price_usd);
  if (priceChange24h !== null) {
    ev('Harga 24 jam', fmtPct(priceChange24h), 'CoinGecko — simple price', 'https://www.coingecko.com/en/coins/' + (ia?.coingecko_coin_id || ''));
  } else {
    failed.push('price');
    ev('Harga 24 jam', 'Gagal diambil', 'CoinGecko — simple price', '', 'failed');
  }

  // --- honeypot: tidak ada API yang menyediakannya untuk Solana. Bukti
  // langsungnya adalah simulasi jual (best-effort, read-only). Gagal atau
  // tidak dapat dijalankan BUKAN vonis honeypot — tidak pernah diklaim.
  const honeypot = ia?.is_honeypot === 'yes' ? 'yes' : ia?.is_honeypot === 'no' ? 'no' : 'unknown';
  const coinUrl = 'https://www.coingecko.com/en/coins/' + (ia?.coingecko_coin_id || '');
  if (honeypot === 'yes') {
    ev('Honeypot', 'Ya — ditandai CoinGecko', 'CoinGecko — token info', coinUrl, 'failed');
  } else if (sellSim?.status === 'ok') {
    ev('Honeypot', 'Tidak terdeteksi — simulasi jual berhasil', 'Jupiter Ultra + Solana RPC — simulateTransaction (read-only)', `https://solscan.io/token/${mint}`, 'ok');
  } else if (sellSim?.status === 'blocked') {
    ev('Honeypot', 'Simulasi jual gagal — belum tentu honeypot', 'Jupiter Ultra + Solana RPC — simulateTransaction (read-only)', `https://solscan.io/token/${mint}`, 'failed');
  } else if (honeypot === 'no') {
    ev('Honeypot', 'Tidak', 'CoinGecko — token info', coinUrl);
  } else {
    ev('Honeypot', 'Tidak diketahui', 'CoinGecko — token info (is_honeypot: unknown)', coinUrl, 'failed');
  }
  if (rug?.score !== undefined) {
    ev('Skor RugCheck', `${rug.score} (normalisasi ${rug.score_normalised ?? '?'})`, 'RugCheck — suplemen', `https://rugcheck.xyz/tokens/${mint}`);
    const lpPct = rug.markets?.[0]?.lp?.lpLockedPct;
    if (lpPct !== undefined && lpPct !== null) {
      ev('LP terkunci (RugCheck)', fmtShare(Number(lpPct)), 'RugCheck — suplemen', `https://rugcheck.xyz/tokens/${mint}`);
    }
    if (Array.isArray(rug.risks) && rug.risks.length > 0) {
      ev('Risiko RugCheck', rug.risks.map((r) => r.name).join('; '), 'RugCheck — suplemen', `https://rugcheck.xyz/tokens/${mint}`);
    }
  } else {
    ev('Skor RugCheck', '—', 'RugCheck — suplemen (gagal dijangkau)', '', 'failed');
  }

  // --- GoPlus (sumber kedua, suplemen): otoritas + metadata, BUKAN honeypot ---
  // Endpoint Solana GoPlus tidak punya field honeypot; yang diberikannya adalah
  // flag mintable/freezable/metadata-mutable/closable/transfer-hook. RPC tetap
  // otoritatif untuk otoritas; GoPlus hanya pembanding independen. Bila tidak
  // menjawab, statusnya unknown — tidak pernah ditebak.
  const goplusUrl = `https://api.gopluslabs.io/api/v1/solana/token_security?contract_addresses=${mint}`;
  const gpFlag = (o) => (o && o.status === '1' ? 'yes' : o && o.status === '0' ? 'no' : 'unknown');
  let goplus = null;
  if (goplusData && typeof goplusData === 'object') {
    const trusted = goplusData.trusted_token;
    goplus = {
      status: 'ok',
      mintable: gpFlag(goplusData.mintable),
      freezable: gpFlag(goplusData.freezable),
      closable: gpFlag(goplusData.closable),
      metadataMutable: gpFlag(goplusData.metadata_mutable),
      nonTransferable: (() => { const v = goplusData.non_transferable; if (v === null || v === undefined || v === '') return 'unknown'; const n = Number(v); return n === 1 ? 'yes' : n === 0 ? 'no' : 'unknown'; })(),
      transferHook: Array.isArray(goplusData.transfer_hook) && goplusData.transfer_hook.length > 0,
      holderCount: goplusData.holder_count ? Number(goplusData.holder_count) : null,
      trustedToken: trusted === 1 || trusted === '1' || trusted === true ? 'yes' : trusted === 0 || trusted === '0' || trusted === false ? 'no' : 'unknown',
    };
    const flagVal = (v, yesLabel, noLabel) => (v === 'yes' ? yesLabel : v === 'no' ? noLabel : 'Tidak diketahui');
    ev('GoPlus — bisa mint', flagVal(goplus.mintable, 'Masih bisa mint', 'Tidak bisa mint'), 'GoPlus — token security (Solana)', goplusUrl, goplus.mintable === 'unknown' ? 'failed' : 'ok');
    ev('GoPlus — bisa dibekukan', flagVal(goplus.freezable, 'Masih bisa dibekukan', 'Tidak bisa dibekukan'), 'GoPlus — token security (Solana)', goplusUrl, goplus.freezable === 'unknown' ? 'failed' : 'ok');
    ev('GoPlus — metadata bisa diubah', flagVal(goplus.metadataMutable, 'Masih bisa diubah', 'Tidak bisa diubah'), 'GoPlus — token security (Solana)', goplusUrl, goplus.metadataMutable === 'unknown' ? 'failed' : 'ok');
    if (goplus.transferHook) {
      ev('GoPlus — transfer hook', 'Ada', 'GoPlus — token security (Solana)', goplusUrl);
    }
  } else {
    goplus = { status: 'unavailable' };
    ev('GoPlus — suplemen', 'Tidak menjawab', 'GoPlus — token security (Solana, gagal dijangkau)', '', 'failed');
  }

  // --- fee transfer Token-2022: deterministik. RugCheck dulu, lalu ekstensi
  // RPC (ambil fee tertinggi bila ada beberapa konfigurasi). Program SPL Token
  // klasik tidak punya fee transfer — 0% dari konstruksinya.
  let feePct = null;
  let feeSource = null;
  // pct null/undefined/bukan-angka = tidak diketahui, BUKAN 0% (Number(null) = 0).
  const rugFeeRaw = rug?.transferFee?.pct;
  const rugFee = (rugFeeRaw === null || rugFeeRaw === undefined || rugFeeRaw === '') ? null : Number(rugFeeRaw);
  if (Number.isFinite(rugFee)) { feePct = rugFee; feeSource = 'RugCheck — transferFee'; }
  if (feePct === null && Array.isArray(extensions)) {
    const tfc = extensions.find((e) => e.extension === 'transferFeeConfig');
    // Ekstensi jsonParsed bersarang di `.state` (bentuk flat lama tetap didukung).
    // Nama sub-field di dalam state mengikuti layout parsed Solana; belum
    // terverifikasi terhadap mint ber-fee asli (tidak ada di fixture) — bila
    // bentuknya berbeda, hasilnya tetap "Tidak dilaporkan", bukan angka karangan.
    const feeState = tfc?.state ?? tfc;
    const bpsVals = [feeState?.olderTransferFee?.transferFeeBasisPoints, feeState?.newerTransferFee?.transferFeeBasisPoints, feeState?.transferFeeBasisPoints].map(Number).filter((n) => Number.isFinite(n));
    if (bpsVals.length) { feePct = Math.max(...bpsVals) / 100; feeSource = 'Solana RPC — ekstensi Token-2022'; }
  }
  if (feePct === null && rpc?.owner === 'TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA') {
    feePct = 0; feeSource = 'Solana RPC — program SPL Token klasik';
  }
  if (feePct !== null) {
    ev('Fee transfer', feePct === 0 ? '0% — tidak ada fee' : feePct + '% dari setiap transfer', feeSource, `https://solscan.io/token/${mint}`, feePct > 0 ? 'failed' : 'ok');
  } else {
    ev('Fee transfer', 'Tidak dilaporkan', 'RugCheck + Solana RPC', '', 'failed');
  }

  // --- riwayat jual pool: suplemen perilaku. Gagal diambil = tidak ada baris.
  if (trades && Number.isFinite(trades.total)) {
    const ok = trades.sells > 0;
    ev('Jual di riwayat pool', ok ? `${trades.sells} jual dari ${trades.total} trade terakhir` : `0 jual dari ${trades.total} trade terakhir`, 'GeckoTerminal — riwayat trade pool (publik)', poolAddress ? `https://www.geckoterminal.com/solana/pools/${poolAddress}` : '', ok ? 'ok' : 'failed');
  } else if (trades?.failed) {
    ev('Jual di riwayat pool', 'Gagal diambil', 'GeckoTerminal — riwayat trade pool (publik)', '', 'failed');
  }

  // --- kontrol transfer: deterministik dari ekstensi on-chain. RPC adalah
  // sumber otoritatif (ekstensi dibaca langsung dari akun mint); RugCheck
  // token_extensions + GoPlus transfer_hook sebagai silang. Gabungan
  // fail-safe: bila satu sumber pun melaporkan kontrol, kontrol itu
  // dilaporkan. Token SPL klasik tidak punya ekstensi dari konstruksinya —
  // owner SPL klasik saja sudah membuktikan tidak ada kontrol. Bila tidak
  // satu pun sumber menjawab, nyatakan tidak diketahui, jangan diasumsikan
  // aman. defaultAccountState + mintCloseAuthority tidak dibaca: bentuk
  // nilainya belum terverifikasi, dan keduanya bukan pemblokir jual.
  const controls = [];
  let controlsKnown = false;
  const controlsSources = [];
  if (Array.isArray(extensions)) {
    controlsKnown = true; controlsSources.push('Solana RPC — ekstensi Token-2022');
    if (extensions.some((e) => e.extension === 'transferHook') && !controls.includes('transfer hook')) controls.push('transfer hook');
    if (extensions.some((e) => e.extension === 'permanentDelegate') && !controls.includes('delegasi permanen')) controls.push('delegasi permanen');
    if (extensions.some((e) => e.extension === 'pausable') && !controls.includes('bisa dijeda')) controls.push('bisa dijeda');
    if (extensions.some((e) => e.extension === 'nonTransferable') && !controls.includes('tidak bisa ditransfer')) controls.push('tidak bisa ditransfer');
  }
  const rugExt = rug?.token_extensions;
  if (rugExt && typeof rugExt === 'object') {
    controlsKnown = true; if (!controlsSources.includes('RugCheck')) controlsSources.push('RugCheck');
    if (rugExt.transferHook && !controls.includes('transfer hook')) controls.push('transfer hook');
    if (rugExt.permanentDelegate && !controls.includes('delegasi permanen')) controls.push('delegasi permanen');
    if (rugExt.pausableConfig && !controls.includes('bisa dijeda')) controls.push('bisa dijeda');
    if (rugExt.nonTransferable && !controls.includes('tidak bisa ditransfer')) controls.push('tidak bisa ditransfer');
  }
  if (goplusData) {
    controlsKnown = true; if (!controlsSources.includes('GoPlus')) controlsSources.push('GoPlus');
    if (Array.isArray(goplusData.transfer_hook) && goplusData.transfer_hook.length && !controls.includes('transfer hook')) controls.push('transfer hook');
    // GoPlus mengembalikan string '0'/'1' untuk non_transferable — terima keduanya.
    if (Number(goplusData.non_transferable) === 1 && !controls.includes('tidak bisa ditransfer')) controls.push('tidak bisa ditransfer');
  }
  if (!controlsKnown && rpc?.owner === 'TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA') {
    controlsKnown = true; controlsSources.push('Solana RPC — program SPL Token klasik');
  }
  if (controlsKnown) {
    ev('Kontrol transfer', controls.length ? 'Ada: ' + controls.join(', ') : 'Tidak ada — program token tidak bisa memblokir jual', controlsSources.join(' + '), `https://solscan.io/token/${mint}`, controls.length ? 'failed' : 'ok');
  } else {
    ev('Kontrol transfer', 'Tidak bisa dipastikan', 'Solana RPC + RugCheck + GoPlus', '', 'failed');
  }

  // Simulasi jual, fee transfer, riwayat jual, dan kontrol transfer adalah
  // BUKTI, bukan skor: kegagalan sesaat (kuote basi, RPC gangguan) tidak
  // boleh membalik verdict.
  const signals = {
    liquidityUsd, top10Pct, mintAuthority, freezeAuthority,
    priceChange24h, poolAgeDays, holderCount,
    gtVerified: ia?.gt_verified ?? null, honeypot, creatorPct, failed,
  };
  const { verdict, score, breakdown, capped, floored } = computeVerdict(signals);
  const name = ia?.name || 'Token';
  const symbol = ia?.symbol || '';
  const unknownLines = [];
  if (honeypot === 'unknown' && sellSim?.status !== 'ok' && sellSim?.status !== 'blocked') unknownLines.push('Honeypot: tidak bisa dipastikan dari data CoinGecko untuk Solana — simulasi jual tidak tersedia sebagai bukti.');
  if (sellSim?.status === 'ok') unknownLines.push('Simulasi jual hanya membuktikan token bisa dijual saat pemeriksaan ini, untuk jumlah yang diuji — aturan token masih bisa diubah pemilik sesudahnya.');
  if (sellSim?.status === 'blocked') unknownLines.push('Simulasi jual gagal — ini bukan vonis honeypot: kuote bisa basi atau RPC sedang gangguan. Ulangi pemeriksaan sebelum memutuskan.');
  if (feePct !== null && feePct > 0) unknownLines.push(`Fee transfer ${feePct}% memotong hasil setiap transfer/jual — perhitungkan sebelum memutuskan.`);
  if (feePct === null) unknownLines.push('Fee transfer: tidak bisa diperiksa dari sumber yang menjawab saat pemeriksaan ini.');
  if (trades && trades.total > 0 && trades.sells === 0) unknownLines.push('Riwayat pool tidak menunjukkan satu pun penjualan yang berhasil — pola ini pantas dicurigai, tapi bukan bukti honeypot.');
  if (!controlsKnown) unknownLines.push('Kontrol transfer (hook/delegasi/jeda): tidak bisa dipastikan — tidak ada sumber ekstensi yang menjawab.');
  if (controls.length) unknownLines.push(`Kontrol transfer ditemukan (${controls.join(', ')}) — program/otoritas ini bisa memblokir transfer atau jual; baca detailnya sebelum memutuskan.`);
  if (!rug || rug.score === undefined) unknownLines.push('Skor RugCheck: suplemen tidak menjawab saat pemeriksaan ini.');
  if (!goplusData) unknownLines.push('GoPlus (sumber kedua untuk otoritas & metadata): tidak menjawab saat pemeriksaan ini.');
  if (creatorPct === null) unknownLines.push('Riwayat creator: tidak tersedia dari sumber yang dipakai agen.');
  if (failed.length > 0) unknownLines.push(`Cek yang gagal: ${failed.join(', ')} — angka yang hilang tidak dikarang, dan verdict tidak mengada-ada dari data yang tidak ada.`);

  return {
    recorded: false,
    token: {
      address: mint, name, symbol, decimals: ia?.decimals ?? null,
      imageUrl: ia?.image_url || ia?.image?.small || null,
      gtVerified: ia?.gt_verified ?? null, gtScore: ia?.gt_score ?? null,
      poolAddress, dex: poolDex,
    },
    signals, verdict, score, breakdown, capped, floored,
    conclusion: buildConclusion({ name, verdict, score, breakdown, signals }),
    moneyFraming: buildMoneyFraming(priceChange24h),
    unknownLines, conflict, evidence, goplus, sellSim: sellSim ?? null, trades: trades ?? null, chart: chart ?? null, transferControls: controlsKnown ? controls : null,
    pool: { address: poolAddress, dex: poolDex, createdAt: pool?.attributes?.pool_created_at || null, ageDays: poolAgeDays, lockedLiquidityPct: pool?.attributes?.locked_liquidity_percentage ?? null },
    price: { usd: priceUsd, change24h: priceChange24h },
    fetchedAt: new Date().toISOString(),
    fetchedAtLabel: at,
  };
}
