// server-i18n.mjs — SATU tabel prosa server (ID + EN).
// Semua kalimat yang dibuat server (kesimpulan, alasan skor, framing uang,
// penjelasan sederhana, peringatan, alasan kuote, pesan error API) hidup di
// sini, berdampingan ID/EN, supaya tidak bisa drift. Modul ini tidak memanggil
// jaringan dan tidak membaca env: murni template + format.
// Konvensi: fungsi builder menerima `lang` ('id' | 'en', default 'id').
// String ID di bawah disalin VERBATIM dari kode sebelum refactor — output
// mode ID harus byte-identik dengan sebelumnya.

export function langOf(req) {
  const h = String(req?.headers?.['accept-language'] || '').toLowerCase().trim();
  return h.startsWith('en') ? 'en' : 'id';
}

// Bahasa untuk entri pantauan yang dibuat lewat body JSON (klien mengirim
// `lang`). Jatuh kembali ke header, lalu 'id'.
export function bodyLang(body, req) {
  if (body && (body.lang === 'en' || body.lang === 'id')) return body.lang;
  return langOf(req);
}

const en = (lang) => lang === 'en';
const pick = (lang, id, enStr) => (en(lang) ? enStr : id);
const fill = (s, vars) => {
  let out = s;
  if (vars) for (const [k, v] of Object.entries(vars)) out = out.split('{' + k + '}').join(String(v));
  return out;
};

// ---------- format angka/tanggal per bahasa ----------
// Format harga: gaya en-US di kedua bahasa (sama seperti fmtUSD) —
// dipakai prosa peringatan ambang dan alasan kuote. Harga per token bisa
// sangat kecil (mis. $0,0000188): tampilkan angka berarti, bukan $0 hasil
// pembulatan fmtUSD. Dipakai juga renderAlertText di verdict.mjs.
export const fmtPrice = (n) => {
  if (n === null || n === undefined || !Number.isFinite(Number(n))) return '—';
  const v = Number(n);
  if (v >= 1000) return '$' + v.toLocaleString('en-US', { maximumFractionDigits: 0 });
  if (v >= 1) return '$' + v.toLocaleString('en-US', { maximumFractionDigits: 2 });
  return '$' + v.toPrecision(3);
};

export function fmtPctL(n, lang) {
  const s = (n > 0 ? '+' : '') + Number(n).toFixed(1);
  return en(lang) ? s + '%' : s.replace('.', ',') + '%';
}
// Pangsa statis (bukan perubahan): tanpa tanda '+'.
export function fmtShareL(n, lang) {
  const s = Number(n).toFixed(1);
  return en(lang) ? s + '%' : s.replace('.', ',') + '%';
}
export function fmtRpL(n, lang) {
  return 'Rp' + Math.round(n).toLocaleString(en(lang) ? 'en-US' : 'id-ID');
}
export function fmtGroupL(n, lang) {
  return Number(n).toLocaleString(en(lang) ? 'en-US' : 'id-ID');
}

// Label tanggal live ("6 Des 2026, 09:41 WIB" / "Dec 6, 2026, 09:41 WIB").
// Zona WIB dipertahankan — memang zona waktu datanya.
export function formatDateLabel(date, lang) {
  const opts = {
    day: 'numeric', month: 'short', year: 'numeric',
    hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Jakarta',
  };
  if (en(lang)) opts.hourCycle = 'h23';
  const s = date.toLocaleString(en(lang) ? 'en-US' : 'id-ID', opts);
  return s.replace('.', ':') + ' WIB';
}

const MONTHS_ID = { Jan: 0, Feb: 1, Mar: 2, Apr: 3, Mei: 4, Jun: 5, Jul: 6, Agu: 7, Sep: 8, Okt: 9, Nov: 10, Des: 11 };
const MONTHS_EN = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const MONTHS_EN_TO_ID = { Jan: 'Jan', Feb: 'Feb', Mar: 'Mar', Apr: 'Apr', May: 'Mei', Jun: 'Jun', Jul: 'Jul', Aug: 'Agu', Sep: 'Sep', Oct: 'Okt', Nov: 'Nov', Dec: 'Des' };

// Terjemahan label tanggal yang sudah jadi string — untuk label fixture dan
// label tersimpan (riwayat/pantauan/peringatan). Parser KETAT: hanya dua
// format yang dikenal yang diterjemahkan; sisanya dikembalikan apa adanya.
export function translateDateLabel(str, lang) {
  if (typeof str !== 'string') return str;
  if (en(lang)) {
    let m = str.match(/^(\d{1,2}) (Jan|Feb|Mar|Apr|Mei|Jun|Jul|Agu|Sep|Okt|Nov|Des) (\d{4}), (\d{2}):(\d{2}) WIB$/);
    if (m) return `${MONTHS_EN[MONTHS_ID[m[2]]]} ${m[1]}, ${m[3]}, ${m[4]}:${m[5]} WIB`;
    m = str.match(/^(\d{1,2}) (Jan|Feb|Mar|Apr|Mei|Jun|Jul|Agu|Sep|Okt|Nov|Des)$/);
    if (m) return `${MONTHS_EN[MONTHS_ID[m[2]]]} ${m[1]}`;
    return str;
  }
  let m = str.match(/^([A-Z][a-z]{2}) (\d{1,2}), (\d{4}), (\d{2}):(\d{2}) WIB$/);
  if (m && MONTHS_EN_TO_ID[m[1]]) return `${m[2]} ${MONTHS_EN_TO_ID[m[1]]} ${m[3]}, ${m[4]}:${m[5]} WIB`;
  m = str.match(/^([A-Z][a-z]{2}) (\d{1,2})$/);
  if (m && MONTHS_EN_TO_ID[m[1]]) return `${m[2]} ${MONTHS_EN_TO_ID[m[1]]}`;
  return str;
}

// Label tanggal + jam untuk chart live (OHLCV): jam "11:00" netral bahasa,
// label hari mengikuti bahasa.
export function formatChartHourLabel(ts, lang) {
  const opts = { hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Jakarta' };
  if (en(lang)) opts.hourCycle = 'h23';
  return new Date(ts * 1000).toLocaleString(en(lang) ? 'en-US' : 'id-ID', opts).replace('.', ':');
}
export function formatChartDayLabel(ts, lang) {
  return new Date(ts * 1000).toLocaleString(en(lang) ? 'en-US' : 'id-ID', { day: 'numeric', month: 'short', timeZone: 'Asia/Jakarta' });
}

// ---------- label verdict (EN selaras dengan kamus klien verdict.*) ----------
export const VERDICT_LABELS_EN = { LOW: 'LOW RISK', WATCH: 'CAUTION', HIGH: 'HIGH RISK', UNKNOWN: 'UNKNOWN' };
export const VERDICT_LABELS_ID = { LOW: 'RISIKO RENDAH', WATCH: 'WASPADA', HIGH: 'RISIKO TINGGI', UNKNOWN: 'TAK DIKETAHUI' };
export function verdictLabelL(v, lang) {
  const table = en(lang) ? VERDICT_LABELS_EN : VERDICT_LABELS_ID;
  return table[v] || v;
}

// ---------- template prosa ----------
// Setiap entri: [ID, EN]. String ID verbatim dari kode lama.
const T = {
  reasonMintActive: ['Otoritas mint masih aktif — suplai bisa ditambah kapan saja', 'Mint authority is still active — supply can be increased at any time'],
  reasonMintUnknown: ['Otoritas mint tidak dapat dipastikan', 'Mint authority cannot be determined'],
  reasonFreezeActive: ['Otoritas freeze masih aktif — transfer bisa dibekukan', 'Freeze authority is still active — transfers can be frozen'],
  reasonFreezeUnknown: ['Otoritas freeze tidak dapat dipastikan', 'Freeze authority cannot be determined'],
  reasonLiqTiny: ['Likuiditas sangat kecil ({usd})', 'Very small liquidity ({usd})'],
  reasonLiqSmall: ['Likuiditas kecil ({usd})', 'Small liquidity ({usd})'],
  reasonLiqMid: ['Likuiditas sedang ({usd})', 'Medium liquidity ({usd})'],
  reasonTop10: ['10 holder terbesar memegang {share}', 'The top 10 holders hold {share}'],
  reasonAgeLt1: ['Pool berumur kurang dari 1 hari', 'Pool is less than 1 day old'],
  reasonAge: ['Pool berumur {days} hari', 'Pool is {days} days old'],
  reasonPriceDrop: ['Harga jatuh {pct} dalam 24 jam', 'Price fell {pct} in 24 hours'],

  conclUnknown: ['Agen tidak bisa memberi verdict untuk {name}: semua cek inti gagal dan tidak ada data yang cukup. Jangan anggap ini aman — ini berarti tidak diketahui, bukan berarti bersih.', 'The agent cannot give a verdict for {name}: all core checks failed and there is not enough data. Do not take this as safe — it means unknown, not clean.'],
  conclHighPrefix: ['{name} berisiko tinggi.', '{name} is high risk.'],
  conclHighSuffix: ['Jangan masuk besar, dan jangan masuk sama sekali bila tidak siap kehilangan semuanya.', 'Do not go in big, and do not go in at all if you cannot afford to lose everything.'],
  conclWatchPrefix: ['{name} perlu diwaspadai.', '{name} needs caution.'],
  conclWatchSuffix: ['Tetap hati-hati, periksa lagi sebelum memutuskan.', 'Stay careful, and re-check before deciding.'],
  conclLowPrefix: ['Struktur {name} tampak sehat dari data yang diperiksa. ', 'The structure of {name} looks healthy from the data checked. '],
  conclLowSuffix: ['Tetap pantau perubahannya sebelum memutuskan.', 'Keep watching for changes before deciding.'],
  conclFailedSuffix: [' Sebagian pemeriksaan gagal ({failed}), jadi verdict ini hanya dari data yang berhasil diperiksa — bukan penilaian penuh.', ' Some checks failed ({failed}), so this verdict comes only from the data that could be checked — not a full assessment.'],

  moneyZero: ['Rp100 ribu yang masuk kemarin, nilainya sekarang sekitar {value} — tidak berubah dalam 24 jam.', 'Rp100,000 invested yesterday is now worth about {value} — unchanged in 24 hours.'],
  moneyMove: ['Rp100 ribu yang masuk kemarin, nilainya sekarang sekitar {value} — {move} {pct} dalam 24 jam.', 'Rp100,000 invested yesterday is now worth about {value} — {move} {pct} in 24 hours.'],
  moveDown: ['turun', 'down'],
  moveUp: ['naik', 'up'],

  exSimpleTitle: ['Versi sederhana', 'Simple version'],
  exSimpleUnknown: ['Agen tidak menemukan cukup data untuk menilai {name}. Anggap saja seperti toko yang lampunya mati: kita tidak tahu apa yang ada di dalam, jadi jangan masuk dulu.', 'The agent did not find enough data to judge {name}. Think of it like a shop with the lights off: we cannot see what is inside, so do not go in yet.'],
  exSimpleBody: ['Bayangkan {name} seperti sebuah toko. Likuiditas itu kas di laci toko — {cash}. Otoritas mint itu kunci mesin fotokopi uang toko: {mint}.', 'Think of {name} like a shop. Liquidity is the cash in the shop drawer — {cash}. Mint authority is the key to the shop\u2019s money-printing machine: {mint}.'],
  exCash: ['di sini kasnya {usd}', 'here the cash is {usd}'],
  exCashUnknown: ['kasnya tidak bisa dilihat', 'the cash cannot be seen'],
  exMintActive: ['kuncinya masih dipegang pemilik, jadi ia bisa mencetak token baru kapan saja', 'the owner still holds the key, so they can print new tokens at any time'],
  exMintRevoked: ['kuncinya sudah dibuang, jadi suplai tidak bisa ditambah', 'the key has been thrown away, so supply cannot be increased'],
  exMintUnknown: ['tidak bisa dipastikan kuncinya di mana', 'it cannot be determined where the key is'],
  exHolderTitle: ['Analogi holder', 'Holder analogy'],
  exHolderBody: ['10 pembeli terbesar memegang {share} dari semua token. {tail}', 'The 10 largest buyers hold {share} of all tokens. {tail}'],
  exHolderHigh: ['Itu seperti sepuluh orang menguasai hampir separuh isi toko — kalau mereka keluar bersamaan, toko bisa kosong.', 'That is like ten people controlling almost half the shop — if they all leave at once, the shop could empty.'],
  exHolderOk: ['Itu masih dalam batas yang wajar untuk token sejenis.', 'That is still within a normal range for a token like this.'],
  exPriceTitle: ['Analogi harga', 'Price analogy'],
  exPriceBody: ['Harga {pct} dalam 24 jam. {tail}', 'The price moved {pct} in 24 hours. {tail}'],
  exPriceCrash: ['Itu seperti toko yang mendadak sepi separuhnya dalam sehari — ada sesuatu yang berubah.', 'That is like a shop suddenly going half quiet in a day — something changed.'],
  exPriceOk: ['Pergerakan sehari itu masih dalam kisaran yang bisa dijelaskan pasar.', 'A one-day move like that is still within a range the market can explain.'],
  exMeaningTitle: ['Jadi, apa artinya?', 'So, what does it mean?'],
  exMeaningHigh: ['Risikonya nyata dan terukur dari data di atas. Bukan berarti pasti rugi, tapi peluang kejutan buruknya besar.', 'The risk is real and measurable from the data above. It does not mean a loss is certain, but the chance of a nasty surprise is high.'],
  exMeaningWatch: ['Ada hal yang perlu diwaspadai, tapi tidak semua lampu merah menyala. Periksa bukti sebelum memutuskan.', 'There are things to watch, but not every red light is on. Check the evidence before deciding.'],
  exMeaningUnknown: ['Tidak diketahui bukan berarti aman. Tunggu data yang lebih lengkap, atau cari token lain yang datanya jelas.', 'Unknown does not mean safe. Wait for more complete data, or look for another token whose data is clear.'],
  exMeaningLow: ['Dari data yang diperiksa, tidak ada lampu merah besar. Tetap pantau, karena data bisa berubah.', 'From the data checked, there is no major red light. Keep watching, because data can change.'],

  alertVerdictTitle: ['Verdict memburuk', 'Verdict worsened'],
  alertVerdictDetail: ['Verdict {name} berubah dari {from} menjadi {to}.', 'The verdict for {name} changed from {from} to {to}.'],
  alertLiqTitle: ['Likuiditas turun lebih dari separuh', 'Liquidity fell by more than half'],
  alertLiqDetail: ['Likuiditas {name} menyusut dari {from} menjadi {to}.', 'The liquidity of {name} shrank from {from} to {to}.'],
  alertHoldersTitle: ['Holder besar melepas token', 'Large holders are selling'],
  alertHoldersDetail: ['Kepemilikan 10 holder terbesar turun dari {from} menjadi {to} — sebagian besar melepas tokennya.', 'The top 10 holders\u2019 share fell from {from} to {to} — most of them are selling.'],
  alertCreatorTitle: ['Creator menjual sebagian besar bagiannya', 'The creator is selling most of their share'],
  alertCreatorDetail: ['Bagian creator turun dari {from} menjadi {to}.', 'The creator\u2019s share fell from {from} to {to}.'],
  alertAuthorityTitle: ['Otoritas berubah', 'Authority changed'],
  alertAuthorityDetail: ['Otoritas mint/freeze {name} berubah: mint {pm} → {nm}, freeze {pf} → {nf}.', 'The mint/freeze authority of {name} changed: mint {pm} → {nm}, freeze {pf} → {nf}.'],
  alertThresholdTitle: ['Harga melewati ambang', 'Price crossed the threshold'],
  alertSourceAgent: ['Agen — rules verdict', 'Agent — verdict rules'],
  alertSourceThreshold: ['Agen — ambang harga (harga CoinGecko)', 'Agent — price threshold (CoinGecko price)'],
  alertThresholdDetail: ['Harga {name} {dir} melewati ambang {thr} — dari {from} menjadi {to}.', 'The price of {name} moved {dir} past the threshold {thr} — from {from} to {to}.'],
  thresholdDirUp: ['naik', 'up'],
  thresholdDirDown: ['turun', 'down'],

  // Nilai baris bukti (live-check). Label baris TIDAK diterjemahkan di sini —
  // klien memetakan label via kamus PLAIN_LABELS.
  valFailed: ['Gagal diambil', 'Failed to fetch'],
  valAuthorityActive: ['Masih aktif', 'Still active'],
  valAuthorityRevoked: ['Dicabut', 'Revoked'],
  valAuthorityUnknown: ['Tidak diketahui', 'Unknown'],
  valAgeDays: ['{n} hari', '{n} days'],
  valHoneypotFlagged: ['Ya — ditandai CoinGecko', 'Yes — flagged by CoinGecko'],
  valHoneypotSimOk: ['Tidak terdeteksi — simulasi jual berhasil', 'Not detected — sell simulation succeeded'],
  valHoneypotSimBlocked: ['Simulasi jual gagal — belum tentu honeypot', 'Sell simulation failed — not necessarily a honeypot'],
  valHoneypotNo: ['Tidak', 'No'],
  valHoneypotUnknown: ['Tidak diketahui', 'Unknown'],
  valRugScore: ['{score} (normalisasi {norm})', '{score} (normalized {norm})'],
  valGoPlusMintYes: ['Masih bisa mint', 'Can still mint'],
  valGoPlusMintNo: ['Tidak bisa mint', 'Cannot mint'],
  valGoPlusFreezeYes: ['Masih bisa dibekukan', 'Can still be frozen'],
  valGoPlusFreezeNo: ['Tidak bisa dibekukan', 'Cannot be frozen'],
  valGoPlusMetaYes: ['Masih bisa diubah', 'Can still be changed'],
  valGoPlusMetaNo: ['Tidak bisa diubah', 'Cannot be changed'],
  valGoPlusUnknown: ['Tidak diketahui', 'Unknown'],
  valGoPlusHook: ['Ada', 'Yes'],
  valGoPlusNoAnswer: ['Tidak menjawab', 'No answer'],
  valFeeZero: ['0% — tidak ada fee', '0% — no fee'],
  valFeePct: ['{pct}% dari setiap transfer', '{pct}% of every transfer'],
  valFeeUnknown: ['Tidak dilaporkan', 'Not reported'],
  valTradesSome: ['{sells} jual dari {total} trade terakhir', '{sells} sales out of the last {total} trades'],
  valTradesZero: ['0 jual dari {total} trade terakhir', '0 sales out of the last {total} trades'],
  controlTransferHook: ['transfer hook', 'transfer hook'],
  controlDelegate: ['delegasi permanen', 'permanent delegate'],
  controlPausable: ['bisa dijeda', 'pausable'],
  controlNonTransferable: ['tidak bisa ditransfer', 'non-transferable'],
  valControlsNone: ['Tidak ada — program token tidak bisa memblokir jual', 'None — the token program cannot block selling'],
  valControlsUnknown: ['Tidak bisa dipastikan', 'Cannot be determined'],
  valControlsPrefix: ['Ada: ', 'Present: '],

  unkHoneypot: ['Honeypot: tidak bisa dipastikan dari data CoinGecko untuk Solana — simulasi jual tidak tersedia sebagai bukti.', 'Honeypot: cannot be determined from CoinGecko data for Solana — the sell simulation is not available as proof.'],
  unkSimOk: ['Simulasi jual hanya membuktikan token bisa dijual saat pemeriksaan ini, untuk jumlah yang diuji — aturan token masih bisa diubah pemilik sesudahnya.', 'The sell simulation only proves the token could be sold at the time of this check, for the amount tested — the owner can still change the token rules afterwards.'],
  unkSimBlocked: ['Simulasi jual gagal — ini bukan vonis honeypot: kuote bisa basi atau RPC sedang gangguan. Ulangi pemeriksaan sebelum memutuskan.', 'The sell simulation failed — this is not a honeypot verdict: the quote may be stale or the RPC may be having issues. Re-run the check before deciding.'],
  unkFeePct: ['Fee transfer {pct}% memotong hasil setiap transfer/jual — perhitungkan sebelum memutuskan.', 'A {pct}% transfer fee cuts the proceeds of every transfer/sale — factor it in before deciding.'],
  unkFeeUnknown: ['Fee transfer: tidak bisa diperiksa dari sumber yang menjawab saat pemeriksaan ini.', 'Transfer fee: could not be checked from the sources that answered during this check.'],
  unkNoSells: ['Riwayat pool tidak menunjukkan satu pun penjualan yang berhasil — pola ini pantas dicurigai, tapi bukan bukti honeypot.', 'The pool history shows no successful sale at all — a pattern worth suspecting, but not proof of a honeypot.'],
  unkControlsUnknown: ['Kontrol transfer (hook/delegasi/jeda): tidak bisa dipastikan — tidak ada sumber ekstensi yang menjawab.', 'Transfer controls (hook/delegate/pause): cannot be determined — no extension source answered.'],
  unkControlsFound: ['Kontrol transfer ditemukan ({controls}) — program/otoritas ini bisa memblokir transfer atau jual; baca detailnya sebelum memutuskan.', 'Transfer controls found ({controls}) — this program/authority can block transfers or sales; read the details before deciding.'],
  unkRugMissing: ['Skor RugCheck: suplemen tidak menjawab saat pemeriksaan ini.', 'RugCheck score: the supplement did not answer during this check.'],
  unkGoPlusMissing: ['GoPlus (sumber kedua untuk otoritas & metadata): tidak menjawab saat pemeriksaan ini.', 'GoPlus (second source for authority & metadata): did not answer during this check.'],
  unkCreatorMissing: ['Riwayat creator: tidak tersedia dari sumber yang dipakai agen.', 'Creator history: not available from the sources the agent uses.'],
  unkFailedChecks: ['Cek yang gagal: {failed} — angka yang hilang tidak dikarang, dan verdict tidak mengada-ada dari data yang tidak ada.', 'Failed checks: {failed} — missing numbers are not invented, and the verdict does not pretend to come from data that does not exist.'],

  errInvalidAddress: ['Alamat mint tidak valid (harus 32–44 karakter base58).', 'Invalid mint address (must be 32–44 base58 characters).'],
  errInvalidAddressShort: ['Alamat mint tidak valid.', 'Invalid mint address.'],
  errCheckFailed: ['Pemeriksaan gagal — sumber data tidak menjawab. Coba lagi.', 'Check failed — the data source did not answer. Try again.'],
  errNoResults: ['Token tidak ditemukan di indeks CoinGecko. Token bonding-curve yang belum lulus atau token yang belum terindeks tidak bisa diperiksa agen ini.', 'Token not found in the CoinGecko index. Bonding-curve tokens that have not graduated, or tokens that are not indexed yet, cannot be checked by this agent.'],
  errSearchFailed: ['Pencarian gagal — coba lagi.', 'Search failed — try again.'],
  errCompareFailed: ['Perbandingan gagal — sumber data tidak menjawab.', 'Comparison failed — the data source did not answer.'],
  errQuoteParam: ['Parameter kuote tidak valid.', 'Invalid quote parameters.'],
  errNotFoundWatch: ['Token tidak ditemukan — tidak bisa dipantau.', 'Token not found — it cannot be watched.'],
  errWatchAddFailed: ['Gagal menambah pantauan — sumber data tidak menjawab.', 'Failed to add a watch — the data source did not answer.'],
  errThreshold: ['Ambang harus angka lebih dari 0 (USD).', 'The threshold must be a number greater than 0 (USD).'],
  errBadBody: ['Body request tidak valid: harus objek JSON.', 'Invalid request body: must be a JSON object.'],
  errAlertsBool: ['alertsEnabled harus boolean.', 'alertsEnabled must be a boolean.'],
  errInterval: ['watchIntervalMin harus salah satu dari 5, 15, 30, 60.', 'watchIntervalMin must be one of 5, 15, 30, 60.'],
  errNoHistoryExplain: ['Belum ada pemeriksaan untuk token ini.', 'No check has been run for this token yet.'],
  quoteDemo: ['Mode demo: simulasi jual tidak tersedia — jalurnya tidak tervalidasi dari data contoh.', 'Demo mode: sell simulation unavailable — the path is not validated from sample data.'],
  quoteJupiterDown: ['Kuote Jupiter tidak menjawab — simulasi jual tidak bisa divalidasi saat ini. Ini bukan bukti token tidak bisa dijual.', 'Jupiter did not answer — the sell simulation cannot be validated right now. This is not proof the token cannot be sold.'],
};

export function tr(key, lang, vars) {
  const row = T[key];
  if (!row) return key;
  return fill(pick(lang, row[0], row[1]), vars);
}

export function compareFew(n, lang) {
  if (en(lang)) return n === 1 ? 'Only found 1 comparison.' : `Only found ${n} comparisons.`;
  return `Hanya menemukan ${n} pembanding.`;
}

// ---------- prosa fixture mode demo (string TETAP, dipetakan persis) ----------
// demo-data.mjs tetap Bahasa Indonesia saja (sumber kebenaran ID).
// Terjemahan di sini: kunci = string ID persis, nilai = padanan EN.
const FIXTURE_PROSE_EN = new Map([
  ['Token Baru XYZ berisiko tinggi. Otoritas mint masih aktif — suplai bisa ditambah kapan saja. Likuiditas kecil ($84,000). Jangan masuk besar, dan jangan masuk sama sekali bila tidak siap kehilangan semuanya.',
    'Token Baru XYZ is high risk. Mint authority is still active — supply can be increased at any time. Small liquidity ($84,000). Do not go in big, and do not go in at all if you cannot afford to lose everything.'],
  ['Token Contoh berisiko tinggi. Otoritas mint masih aktif — suplai bisa ditambah kapan saja. Likuiditas kecil ($84,000). Jangan masuk besar, dan jangan masuk sama sekali bila tidak siap kehilangan semuanya.',
    'Token Contoh is high risk. Mint authority is still active — supply can be increased at any time. Small liquidity ($84,000). Do not go in big, and do not go in at all if you cannot afford to lose everything.'],
  ['Bonk perlu diwaspadai. 10 holder terbesar memegang 40,8%. Tetap hati-hati, periksa lagi sebelum memutuskan.',
    'Bonk needs caution. The top 10 holders hold 40.8%. Stay careful, and re-check before deciding.'],
  ['Jupiter perlu diwaspadai. 10 holder terbesar memegang 64,7%. Tetap hati-hati, periksa lagi sebelum memutuskan.',
    'Jupiter needs caution. The top 10 holders hold 64.7%. Stay careful, and re-check before deciding.'],
  ['Rp100 ribu yang masuk kemarin, nilainya sekarang sekitar Rp82 ribu — turun 18,2% dalam 24 jam.',
    'Rp100,000 invested yesterday is now worth about Rp82,000 — down 18.2% in 24 hours.'],
  ['Rp100 ribu yang masuk kemarin, nilainya sekarang sekitar Rp111 ribu — naik 10,8% dalam 24 jam.',
    'Rp100,000 invested yesterday is now worth about Rp111,000 — up 10.8% in 24 hours.'],
  ['Rp100 ribu yang masuk kemarin, nilainya sekarang sekitar Rp118 ribu — naik 18,5% dalam 24 jam.',
    'Rp100,000 invested yesterday is now worth about Rp118,000 — up 18.5% in 24 hours.'],
  ['Honeypot: tidak bisa dipastikan dari data CoinGecko untuk Solana — simulasi jual tidak tersedia.',
    'Honeypot: cannot be determined from CoinGecko data for Solana — the sell simulation is not available.'],
  ['Riwayat creator: tidak tersedia dari sumber yang dipakai agen.',
    'Creator history: not available from the sources the agent uses.'],
  ['Bundled/insider: tidak ada field CoinGecko untuk ini di Solana.',
    'Bundled/insider: CoinGecko has no field for this on Solana.'],
  ['Mode demo: angka di atas adalah contoh tetap, bukan data live token ini.',
    'Demo mode: the numbers above are fixed examples, not live data for this token.'],
  ['Likuiditas turun lebih dari separuh', 'Liquidity fell by more than half'],
  ['Likuiditas Token Baru XYZ menyusut dari $168.000 menjadi $84.000.',
    'The liquidity of Token Baru XYZ shrank from $168,000 to $84,000.'],
  ['Creator menjual sebagian besar bagiannya', 'The creator is selling most of their share'],
  ['Bagian creator turun dari 22,0% menjadi 4,0%.', 'The creator\u2019s share fell from 22.0% to 4.0%.'],
  ['Verdict memburuk', 'Verdict worsened'],
  ['Verdict Token Baru XYZ berubah dari WASPADA menjadi RISIKO TINGGI.',
    'The verdict for Token Baru XYZ changed from CAUTION to HIGH RISK.'],
  ['Agen — rules verdict', 'Agent — verdict rules'],
]);

export function translateFixtureProse(str, lang) {
  if (!en(lang) || typeof str !== 'string') return str;
  return FIXTURE_PROSE_EN.get(str) || str;
}

// Terjemahan cek demo saat disajikan: conclusion/moneyFraming/unknownLines
// dipetakan persis; breakdown dibangun ulang dari sinyal (identik dengan
// fixture di ID, terjemahan template di EN); label tanggal + chart
// diterjemahkan; sisanya (angka, label baris, URL) tidak berubah.
// Menerima hasil demoCheckFor (sudah clone) dan mengembalikannya.
export function translateDemoCheck(check, lang, computeVerdictFn) {
  if (!en(lang) || !check || !check.recorded) return check;
  if (typeof check.conclusion === 'string') {
    let enConclusion = translateFixtureProse(check.conclusion, lang);
    // Contoh generik: demoCheckFor sudah menukar nama 'Token Baru XYZ' ->
    // nama contoh di kesimpulan; balikkan penukaran itu untuk lookup, lalu
    // terapkan lagi ke hasil EN. Tanpa ini kesimpulan generik lolos tanpa
    // terjemahan karena tidak cocok dengan kunci peta persis.
    if (enConclusion === check.conclusion && check.generic) {
      const xyzForm = check.conclusion.replace(check.token.name, 'Token Baru XYZ');
      const enXyz = FIXTURE_PROSE_EN.get(xyzForm);
      if (enXyz) enConclusion = enXyz.replace('Token Baru XYZ', check.token.name);
    }
    check.conclusion = enConclusion;
  }
  if (typeof check.moneyFraming === 'string') check.moneyFraming = translateFixtureProse(check.moneyFraming, lang);
  if (Array.isArray(check.unknownLines)) {
    check.unknownLines = check.unknownLines.map((l) => translateFixtureProse(l, lang));
  }
  if (check.signals && typeof computeVerdictFn === 'function') {
    check.breakdown = computeVerdictFn(check.signals, lang).breakdown;
  }
  if (typeof check.fetchedAtLabel === 'string') check.fetchedAtLabel = translateDateLabel(check.fetchedAtLabel, lang);
  if (Array.isArray(check.evidence)) {
    for (const e of check.evidence) {
      if (typeof e.time === 'string') e.time = translateDateLabel(e.time, lang);
    }
  }
  if (check.chart) {
    if (Array.isArray(check.chart.day)) {
      check.chart.day = check.chart.day.map(([lab, close]) => [translateDateLabel(lab, lang), close]);
    }
    if (typeof check.chart.recordedAt === 'string') check.chart.recordedAt = translateDateLabel(check.chart.recordedAt, lang);
  }
  return check;
}

// Peringatan contoh: judul/detail dipetakan persis, label tanggal
// diterjemahkan, before/after dibiarkan (klien sudah memetakannya).
// Mengembalikan objek BARU — state server tidak boleh berubah.
export function translateServedAlert(alert, lang) {
  if (!en(lang) || !alert) return alert;
  const out = { ...alert };
  if (alert.recorded) {
    if (typeof alert.title === 'string') out.title = translateFixtureProse(alert.title, lang);
    if (typeof alert.detail === 'string') out.detail = translateFixtureProse(alert.detail, lang);
  }
  if (typeof alert.atLabel === 'string') out.atLabel = translateDateLabel(alert.atLabel, lang);
  if (typeof alert.source === 'string') out.source = translateFixtureProse(alert.source, lang);
  return out;
}
