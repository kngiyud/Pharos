// Mesin verdict deterministik Agen Riset Token.
// Rules + bobot dipublikasikan di README.md (bagian "Aturan verdict").
// Input: sinyal terukur. Output: verdict + skor + rincian + kesimpulan template.
// Tidak ada panggilan LLM, tidak ada tebakan: sinyal yang gagal = baris gagal,
// bukan angka yang dikarang.

export const VERDICT_LABELS = {
  LOW: 'RISIKO RENDAH',
  WATCH: 'WASPADA',
  HIGH: 'RISIKO TINGGI',
  UNKNOWN: 'TAK DIKETAHUI',
};

// Ambang + bobot (dipublikasikan, jangan diubah tanpa mengubah README juga).
export const WEIGHTS = {
  mintAuthorityActive: 40,
  mintAuthorityUnknown: 15,
  freezeAuthorityActive: 15,
  freezeAuthorityUnknown: 5,
  liquidityLt25k: 30,
  liquidityLt100k: 20,
  liquidityLt500k: 10,
  top10Gt50: 30,
  top10Gt35: 20,
  top10Gt25: 10,
  poolAgeLt1d: 10,
  poolAgeLt7d: 5,
  priceDropGt50: 5,
};

export const BANDS = { lowMax: 19, watchMax: 54 }; // 0-19 RENDAH, 20-54 WASPADA, 55+ TINGGI

const fmtUSD = (n) =>
  '$' + Number(n).toLocaleString('en-US', { maximumFractionDigits: 0 });
const fmtPct = (n) => (n > 0 ? '+' : '') + Number(n).toFixed(1).replace('.', ',') + '%';
// Pangsa statis (bukan perubahan): tanpa tanda '+'.
const fmtShare = (n) => Number(n).toFixed(1).replace('.', ',') + '%';
const fmtRp = (n) => 'Rp' + Math.round(n).toLocaleString('id-ID');

/**
 * signals: {
 *   liquidityUsd: number|null, top10Pct: number|null,
 *   mintAuthority: 'active'|'revoked'|'unknown',
 *   freezeAuthority: 'active'|'revoked'|'unknown',
 *   priceChange24h: number|null, poolAgeDays: number|null,
 *   holderCount: number|null, gtVerified: boolean|null,
 *   honeypot: 'yes'|'no'|'unknown',
 *   failed: string[]  // nama cek yang gagal, mis. ['liquidity','holders','authority','price']
 * }
 */
export function computeVerdict(s) {
  if (!s || typeof s !== 'object') s = {};
  const breakdown = [];
  let score = 0;
  const add = (points, reason) => {
    if (points > 0) {
      score += points;
      breakdown.push({ points, reason });
    }
  };

  if (s.mintAuthority === 'active') add(WEIGHTS.mintAuthorityActive, 'Otoritas mint masih aktif — suplai bisa ditambah kapan saja');
  else if (s.mintAuthority === 'unknown') add(WEIGHTS.mintAuthorityUnknown, 'Otoritas mint tidak dapat dipastikan');

  if (s.freezeAuthority === 'active') add(WEIGHTS.freezeAuthorityActive, 'Otoritas freeze masih aktif — transfer bisa dibekukan');
  else if (s.freezeAuthority === 'unknown') add(WEIGHTS.freezeAuthorityUnknown, 'Otoritas freeze tidak dapat dipastikan');

  if (typeof s.liquidityUsd === 'number') {
    if (s.liquidityUsd < 25000) add(WEIGHTS.liquidityLt25k, `Likuiditas sangat kecil (${fmtUSD(s.liquidityUsd)})`);
    else if (s.liquidityUsd < 100000) add(WEIGHTS.liquidityLt100k, `Likuiditas kecil (${fmtUSD(s.liquidityUsd)})`);
    else if (s.liquidityUsd < 500000) add(WEIGHTS.liquidityLt500k, `Likuiditas sedang (${fmtUSD(s.liquidityUsd)})`);
  }
  if (typeof s.top10Pct === 'number') {
    if (s.top10Pct > 50) add(WEIGHTS.top10Gt50, `10 holder terbesar memegang ${fmtShare(s.top10Pct)}`);
    else if (s.top10Pct > 35) add(WEIGHTS.top10Gt35, `10 holder terbesar memegang ${fmtShare(s.top10Pct)}`);
    else if (s.top10Pct > 25) add(WEIGHTS.top10Gt25, `10 holder terbesar memegang ${fmtShare(s.top10Pct)}`);
  }
  if (typeof s.poolAgeDays === 'number') {
    if (s.poolAgeDays < 1) add(WEIGHTS.poolAgeLt1d, 'Pool berumur kurang dari 1 hari');
    else if (s.poolAgeDays < 7) add(WEIGHTS.poolAgeLt7d, `Pool berumur ${s.poolAgeDays} hari`);
  }
  if (typeof s.priceChange24h === 'number' && s.priceChange24h < -50) {
    add(WEIGHTS.priceDropGt50, `Harga jatuh ${fmtPct(s.priceChange24h)} dalam 24 jam`);
  }

  const failed = Array.isArray(s.failed) ? s.failed : [];
  const coreFailed = ['liquidity', 'holders', 'authority', 'price'].filter((k) => failed.includes(k));
  const allCoreFailed = coreFailed.length === 4;

  // Pertahanan: pemanggil tanpa info `failed` dan tanpa satu pun sinyal
  // terukur tidak boleh mendapat LOW bersih palsu — tidak ada yang dinilai.
  const hasAnySignal =
    typeof s.liquidityUsd === 'number' || typeof s.top10Pct === 'number' ||
    typeof s.priceChange24h === 'number' || typeof s.poolAgeDays === 'number' ||
    s.mintAuthority === 'active' || s.mintAuthority === 'revoked' ||
    s.freezeAuthority === 'active' || s.freezeAuthority === 'revoked' ||
    s.honeypot === 'yes' || s.honeypot === 'no';
  if ((!Array.isArray(s.failed) || s.failed.length === 0) && !hasAnySignal) {
    return { verdict: 'UNKNOWN', score: 0, breakdown: [], capped: false, floored: false, coreFailed: [], allCoreFailed: false };
  }

  // Tidak ada sinyal inti sama sekali: tidak ada yang bisa dinilai.
  if (allCoreFailed) {
    return { verdict: 'UNKNOWN', score: 0, breakdown: [], capped: false, floored: false, coreFailed, allCoreFailed };
  }

  let verdict;
  let capped = false;
  let floored = false;
  if (s.honeypot === 'yes') {
    verdict = 'HIGH';
  } else if (score <= BANDS.lowMax) verdict = 'LOW';
  else if (score <= BANDS.watchMax) verdict = 'WATCH';
  else verdict = 'HIGH';

  if (verdict === 'HIGH' && coreFailed.length > 0 && !allCoreFailed) {
    // Ada cek inti yang gagal: jangan menakut-nakuti di atas data yang belum lengkap.
    verdict = 'WATCH';
    capped = true;
  }
  if (verdict === 'LOW' && coreFailed.length > 0 && !allCoreFailed) {
    // Ada cek inti yang gagal: jangan menenangkan di atas data yang belum lengkap.
    // Lantai minimal WASPADA — LOW hanya dari data inti yang lengkap.
    verdict = 'WATCH';
    floored = true;
  }

  return { verdict, score, breakdown, capped, floored, coreFailed, allCoreFailed };
}

export function buildConclusion({ name, verdict, score, breakdown, signals }) {
  const reasons = breakdown.map((b) => b.reason);
  const first = reasons[0] || '';
  const second = reasons[1] || '';
  const reasonText = [first, second].filter(Boolean).join('. ');
  let text;
  if (verdict === 'UNKNOWN') {
    text = `Agen tidak bisa memberi verdict untuk ${name}: semua cek inti gagal dan tidak ada data yang cukup. Jangan anggap ini aman — ini berarti tidak diketahui, bukan berarti bersih.`;
  } else if (verdict === 'HIGH') {
    text = `${name} berisiko tinggi.${reasonText ? ' ' + reasonText + '.' : ''} Jangan masuk besar, dan jangan masuk sama sekali bila tidak siap kehilangan semuanya.`;
  } else if (verdict === 'WATCH') {
    text = `${name} perlu diwaspadai.${reasonText ? ' ' + reasonText + '.' : ''} Tetap hati-hati, periksa lagi sebelum memutuskan.`;
  } else {
    text = `Struktur ${name} tampak sehat dari data yang diperiksa. ${reasonText ? reasonText + '. ' : ''}Tetap pantau perubahannya sebelum memutuskan.`;
  }
  // Kejujuran saat sebagian cek inti gagal: verdict hanya dari data yang
  // berhasil diperiksa. Tanpa kalimat ini, verdict LOW dari data yang
  // sebagian besar hilang akan terbaca sebagai "aman" penuh.
  const failed = (signals && signals.failed) || [];
  const coreFailed = ['liquidity', 'holders', 'authority', 'price'].filter((k) => failed.includes(k));
  if (verdict !== 'UNKNOWN' && coreFailed.length > 0) {
    text += ` Sebagian pemeriksaan gagal (${coreFailed.join(', ')}), jadi verdict ini hanya dari data yang berhasil diperiksa — bukan penilaian penuh.`;
  }
  return text;
}

export function buildMoneyFraming(priceChange24h) {
  if (typeof priceChange24h !== 'number') return null;
  const value = 100000 * (1 + priceChange24h / 100);
  if (priceChange24h === 0) {
    return `Rp100 ribu yang masuk kemarin, nilainya sekarang sekitar ${fmtRp(value)} — tidak berubah dalam 24 jam.`;
  }
  const move = priceChange24h < 0 ? 'turun' : 'naik';
  const pct = Math.abs(priceChange24h).toFixed(1).replace('.', ',') + '%';
  return `Rp100 ribu yang masuk kemarin, nilainya sekarang sekitar ${fmtRp(value)} — ${move} ${pct} dalam 24 jam.`;
}

// Penjelasan sederhana + analogi, dari template berbasis sinyal (bukan LLM).
export function buildSimpleExplanation({ name, verdict, signals }) {
  const lines = [];
  lines.push({
    title: 'Versi sederhana',
    body:
      verdict === 'UNKNOWN'
        ? `Agen tidak menemukan cukup data untuk menilai ${name}. Anggap saja seperti toko yang lampunya mati: kita tidak tahu apa yang ada di dalam, jadi jangan masuk dulu.`
        : `Bayangkan ${name} seperti sebuah toko. Likuiditas itu kas di laci toko — ${typeof signals.liquidityUsd === 'number' ? `di sini kasnya ${fmtUSD(signals.liquidityUsd)}` : 'kasnya tidak bisa dilihat'}. Otoritas mint itu kunci mesin fotokopi uang toko: ${signals.mintAuthority === 'active' ? 'kuncinya masih dipegang pemilik, jadi ia bisa mencetak token baru kapan saja' : signals.mintAuthority === 'revoked' ? 'kuncinya sudah dibuang, jadi suplai tidak bisa ditambah' : 'tidak bisa dipastikan kuncinya di mana'}.`,
  });
  if (typeof signals.top10Pct === 'number') {
    lines.push({
      title: 'Analogi holder',
      body: `10 pembeli terbesar memegang ${fmtShare(signals.top10Pct)} dari semua token. ${signals.top10Pct > 35 ? 'Itu seperti sepuluh orang menguasai hampir separuh isi toko — kalau mereka keluar bersamaan, toko bisa kosong.' : 'Itu masih dalam batas yang wajar untuk token sejenis.'}`,
    });
  }
  if (typeof signals.priceChange24h === 'number') {
    lines.push({
      title: 'Analogi harga',
      body: `Harga ${fmtPct(signals.priceChange24h)} dalam 24 jam. ${signals.priceChange24h < -50 ? 'Itu seperti toko yang mendadak sepi separuhnya dalam sehari — ada sesuatu yang berubah.' : 'Pergerakan sehari itu masih dalam kisaran yang bisa dijelaskan pasar.'}`,
    });
  }
  lines.push({
    title: 'Jadi, apa artinya?',
    body:
      verdict === 'HIGH'
        ? 'Risikonya nyata dan terukur dari data di atas. Bukan berarti pasti rugi, tapi peluang kejutan buruknya besar.'
        : verdict === 'WATCH'
          ? 'Ada hal yang perlu diwaspadai, tapi tidak semua lampu merah menyala. Periksa bukti sebelum memutuskan.'
          : verdict === 'UNKNOWN'
            ? 'Tidak diketahui bukan berarti aman. Tunggu data yang lebih lengkap, atau cari token lain yang datanya jelas.'
            : 'Dari data yang diperiksa, tidak ada lampu merah besar. Tetap pantau, karena data bisa berubah.',
  });
  return lines;
}

// Arah perubahan otoritas: dicabut = perbaikan ("baik"), menjadi aktif =
// risiko naik ("buruk"), kehilangan kepastian = "buruk".
function authorityDirection(from, to) {
  if (to === 'revoked') return 'baik';
  if (to === 'active') return 'buruk';
  return 'buruk';
}

// Diff "apa yang berubah" antara dua pemeriksaan token yang sama.
export function diffChecks(prev, next) {
  const changes = [];
  const cmp = (label, a, b, fmt, invert = false) => {
    if (typeof a !== 'number' || typeof b !== 'number') return;
    if (a === b) return;
    const delta = b - a;
    const bad = invert ? delta > 0 : delta < 0;
    changes.push({ label, before: fmt(a), after: fmt(b), delta: fmt(delta), direction: bad ? 'buruk' : 'baik' });
  };
  cmp('Likuiditas', prev.signals.liquidityUsd, next.signals.liquidityUsd, fmtUSD);
  cmp('10 holder terbesar', prev.signals.top10Pct, next.signals.top10Pct, fmtPct, true);
  cmp('Harga 24 jam', prev.signals.priceChange24h, next.signals.priceChange24h, fmtPct);
  if (prev.verdict !== next.verdict) {
    changes.push({
      label: 'Verdict',
      before: VERDICT_LABELS[prev.verdict],
      after: VERDICT_LABELS[next.verdict],
      delta: '',
      direction: next.score > prev.score ? 'buruk' : 'baik',
    });
  }
  if (prev.signals.mintAuthority !== next.signals.mintAuthority) {
    changes.push({
      label: 'Otoritas mint',
      before: prev.signals.mintAuthority,
      after: next.signals.mintAuthority,
      delta: '',
      direction: authorityDirection(prev.signals.mintAuthority, next.signals.mintAuthority),
    });
  }
  if (prev.signals.freezeAuthority !== next.signals.freezeAuthority) {
    changes.push({
      label: 'Otoritas freeze',
      before: prev.signals.freezeAuthority,
      after: next.signals.freezeAuthority,
      delta: '',
      direction: authorityDirection(prev.signals.freezeAuthority, next.signals.freezeAuthority),
    });
  }
  return changes;
}

// Ambang harga kustom: true bila harga terakhir yang teramati dan harga baru
// berada di sisi berlawanan dari ambang (atau salah satunya tepat di ambang).
// Fungsi murni — tidak mengubah rules verdict di atas.
export function detectThresholdCross(prevPriceUsd, priceUsd, thresholdUsd) {
  if (typeof prevPriceUsd !== 'number' || typeof priceUsd !== 'number' || typeof thresholdUsd !== 'number') return null;
  if (!Number.isFinite(prevPriceUsd) || !Number.isFinite(priceUsd) || !Number.isFinite(thresholdUsd) || thresholdUsd <= 0) return null;
  const wasBelow = prevPriceUsd < thresholdUsd;
  const isBelow = priceUsd < thresholdUsd;
  if (wasBelow === isBelow && priceUsd !== thresholdUsd && prevPriceUsd !== thresholdUsd) return null;
  if (prevPriceUsd === priceUsd) return null;
  return { crossed: true, direction: priceUsd > prevPriceUsd ? 'naik' : 'turun' };
}
// Pemicu peringatan pantauan: bandingkan pemeriksaan lama vs baru.
// Mengembalikan daftar alert {type, title, detail, before, after} — tanpa duplikat
// (pemanggil menyimpan kunci alert yang sudah dikirim).
export function detectAlerts(prev, next) {
  const alerts = [];
  const p = prev.signals;
  const n = next.signals;
  const push = (type, title, detail, before, after) =>
    alerts.push({ type, title, detail, before, after });
  if (next.score > prev.score && next.verdict !== prev.verdict) {
    push('verdict', 'Verdict memburuk', `Verdict ${prev.token.name} berubah dari ${VERDICT_LABELS[prev.verdict]} menjadi ${VERDICT_LABELS[next.verdict]}.`, VERDICT_LABELS[prev.verdict], VERDICT_LABELS[next.verdict]);
  }
  if (typeof p.liquidityUsd === 'number' && typeof n.liquidityUsd === 'number' && n.liquidityUsd <= p.liquidityUsd * 0.5) {
    push('liquidity', 'Likuiditas turun lebih dari separuh', `Likuiditas ${next.token.name} menyusut dari ${fmtUSD(p.liquidityUsd)} menjadi ${fmtUSD(n.liquidityUsd)}.`, fmtUSD(p.liquidityUsd), fmtUSD(n.liquidityUsd));
  }
  if (typeof p.top10Pct === 'number' && typeof n.top10Pct === 'number' && p.top10Pct - n.top10Pct >= 10) {
    push('holders', 'Holder besar melepas token', `Kepemilikan 10 holder terbesar turun dari ${fmtShare(p.top10Pct)} menjadi ${fmtShare(n.top10Pct)} — sebagian besar melepas tokennya.`, fmtShare(p.top10Pct), fmtShare(n.top10Pct));
  }
  if (typeof p.creatorPct === 'number' && typeof n.creatorPct === 'number' && p.creatorPct - n.creatorPct >= 10) {
    push('creator', 'Creator menjual sebagian besar bagiannya', `Bagian creator turun dari ${fmtShare(p.creatorPct)} menjadi ${fmtShare(n.creatorPct)}.`, fmtShare(p.creatorPct), fmtShare(n.creatorPct));
  }
  // Otoritas berubah hanya memperingatkan bila arahnya memburuk; pencabutan
  // otoritas (aktif→dicabut) adalah perbaikan, bukan peringatan.
  const mintWorse = p.mintAuthority !== n.mintAuthority && authorityDirection(p.mintAuthority, n.mintAuthority) === 'buruk';
  const freezeWorse = p.freezeAuthority !== n.freezeAuthority && authorityDirection(p.freezeAuthority, n.freezeAuthority) === 'buruk';
  if (mintWorse || freezeWorse) {
    push('authority', 'Otoritas berubah', `Otoritas mint/freeze ${next.token.name} berubah: mint ${p.mintAuthority} → ${n.mintAuthority}, freeze ${p.freezeAuthority} → ${n.freezeAuthority}.`, `${p.mintAuthority}/${p.freezeAuthority}`, `${n.mintAuthority}/${n.freezeAuthority}`);
  }
  return alerts;
}
