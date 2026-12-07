// Mesin verdict deterministik Pharos.
// Rules + bobot dipublikasikan di README.md (bagian "Aturan verdict").
// Input: sinyal terukur. Output: verdict + skor + rincian + kesimpulan template.
// Tidak ada panggilan LLM, tidak ada tebakan: sinyal yang gagal = baris gagal,
// bukan angka yang dikarang.
// Prosa (alasan, kesimpulan, framing, penjelasan, peringatan) lewat tabel
// server-i18n.mjs; semua builder menerima `lang` ('id' default — output ID
// byte-identik dengan sebelum refactor).
import { tr, fmtPctL, fmtShareL, fmtRpL, fmtPrice, verdictLabelL } from './server-i18n.mjs';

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
const fmtPct = (n, lang = 'id') => fmtPctL(n, lang);
// Pangsa statis (bukan perubahan): tanpa tanda '+'.
const fmtShare = (n, lang = 'id') => fmtShareL(n, lang);
const fmtRp = (n, lang = 'id') => fmtRpL(n, lang);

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
export function computeVerdict(s, lang = 'id') {
  if (!s || typeof s !== 'object') s = {};
  const breakdown = [];
  let score = 0;
  const add = (points, reason) => {
    if (points > 0) {
      score += points;
      breakdown.push({ points, reason });
    }
  };

  if (s.mintAuthority === 'active') add(WEIGHTS.mintAuthorityActive, tr('reasonMintActive', lang));
  else if (s.mintAuthority === 'unknown') add(WEIGHTS.mintAuthorityUnknown, tr('reasonMintUnknown', lang));

  if (s.freezeAuthority === 'active') add(WEIGHTS.freezeAuthorityActive, tr('reasonFreezeActive', lang));
  else if (s.freezeAuthority === 'unknown') add(WEIGHTS.freezeAuthorityUnknown, tr('reasonFreezeUnknown', lang));

  if (typeof s.liquidityUsd === 'number') {
    if (s.liquidityUsd < 25000) add(WEIGHTS.liquidityLt25k, tr('reasonLiqTiny', lang, { usd: fmtUSD(s.liquidityUsd) }));
    else if (s.liquidityUsd < 100000) add(WEIGHTS.liquidityLt100k, tr('reasonLiqSmall', lang, { usd: fmtUSD(s.liquidityUsd) }));
    else if (s.liquidityUsd < 500000) add(WEIGHTS.liquidityLt500k, tr('reasonLiqMid', lang, { usd: fmtUSD(s.liquidityUsd) }));
  }
  if (typeof s.top10Pct === 'number') {
    if (s.top10Pct > 50) add(WEIGHTS.top10Gt50, tr('reasonTop10', lang, { share: fmtShare(s.top10Pct, lang) }));
    else if (s.top10Pct > 35) add(WEIGHTS.top10Gt35, tr('reasonTop10', lang, { share: fmtShare(s.top10Pct, lang) }));
    else if (s.top10Pct > 25) add(WEIGHTS.top10Gt25, tr('reasonTop10', lang, { share: fmtShare(s.top10Pct, lang) }));
  }
  if (typeof s.poolAgeDays === 'number') {
    if (s.poolAgeDays < 1) add(WEIGHTS.poolAgeLt1d, tr('reasonAgeLt1', lang));
    else if (s.poolAgeDays < 7) add(WEIGHTS.poolAgeLt7d, tr('reasonAge', lang, { days: s.poolAgeDays }));
  }
  if (typeof s.priceChange24h === 'number' && s.priceChange24h < -50) {
    add(WEIGHTS.priceDropGt50, tr('reasonPriceDrop', lang, { pct: fmtPct(s.priceChange24h, lang) }));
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

export function buildConclusion({ name, verdict, score, breakdown, signals }, lang = 'id') {
  const reasons = breakdown.map((b) => b.reason);
  const first = reasons[0] || '';
  const second = reasons[1] || '';
  const reasonText = [first, second].filter(Boolean).join('. ');
  let text;
  if (verdict === 'UNKNOWN') {
    text = tr('conclUnknown', lang, { name });
  } else if (verdict === 'HIGH') {
    text = tr('conclHighPrefix', lang, { name }) + (reasonText ? ' ' + reasonText + '.' : '') + ' ' + tr('conclHighSuffix', lang);
  } else if (verdict === 'WATCH') {
    text = tr('conclWatchPrefix', lang, { name }) + (reasonText ? ' ' + reasonText + '.' : '') + ' ' + tr('conclWatchSuffix', lang);
  } else {
    text = tr('conclLowPrefix', lang, { name }) + (reasonText ? reasonText + '. ' : '') + tr('conclLowSuffix', lang);
  }
  // Kejujuran saat sebagian cek inti gagal: verdict hanya dari data yang
  // berhasil diperiksa. Tanpa kalimat ini, verdict LOW dari data yang
  // sebagian besar hilang akan terbaca sebagai "aman" penuh.
  const failed = (signals && signals.failed) || [];
  const coreFailed = ['liquidity', 'holders', 'authority', 'price'].filter((k) => failed.includes(k));
  if (verdict !== 'UNKNOWN' && coreFailed.length > 0) {
    text += tr('conclFailedSuffix', lang, { failed: coreFailed.join(', ') });
  }
  return text;
}

export function buildMoneyFraming(priceChange24h, lang = 'id') {
  if (typeof priceChange24h !== 'number') return null;
  const value = 100000 * (1 + priceChange24h / 100);
  if (priceChange24h === 0) {
    return tr('moneyZero', lang, { value: fmtRp(value, lang) });
  }
  const move = priceChange24h < 0 ? tr('moveDown', lang) : tr('moveUp', lang);
  const pct = Math.abs(priceChange24h).toFixed(1);
  return tr('moneyMove', lang, { value: fmtRp(value, lang), move, pct: lang === 'en' ? pct + '%' : pct.replace('.', ',') + '%' });
}

// Penjelasan sederhana + analogi, dari template berbasis sinyal (bukan LLM).
export function buildSimpleExplanation({ name, verdict, signals }, lang = 'id') {
  const lines = [];
  lines.push({
    title: tr('exSimpleTitle', lang),
    body:
      verdict === 'UNKNOWN'
        ? tr('exSimpleUnknown', lang, { name })
        : tr('exSimpleBody', lang, {
          name,
          cash: typeof signals.liquidityUsd === 'number' ? tr('exCash', lang, { usd: fmtUSD(signals.liquidityUsd) }) : tr('exCashUnknown', lang),
          mint: signals.mintAuthority === 'active' ? tr('exMintActive', lang) : signals.mintAuthority === 'revoked' ? tr('exMintRevoked', lang) : tr('exMintUnknown', lang),
        }),
  });
  if (typeof signals.top10Pct === 'number') {
    lines.push({
      title: tr('exHolderTitle', lang),
      body: tr('exHolderBody', lang, {
        share: fmtShare(signals.top10Pct, lang),
        tail: signals.top10Pct > 35 ? tr('exHolderHigh', lang) : tr('exHolderOk', lang),
      }),
    });
  }
  if (typeof signals.priceChange24h === 'number') {
    lines.push({
      title: tr('exPriceTitle', lang),
      body: tr('exPriceBody', lang, {
        pct: fmtPct(signals.priceChange24h, lang),
        tail: signals.priceChange24h < -50 ? tr('exPriceCrash', lang) : tr('exPriceOk', lang),
      }),
    });
  }
  lines.push({
    title: tr('exMeaningTitle', lang),
    body:
      verdict === 'HIGH'
        ? tr('exMeaningHigh', lang)
        : verdict === 'WATCH'
          ? tr('exMeaningWatch', lang)
          : verdict === 'UNKNOWN'
            ? tr('exMeaningUnknown', lang)
            : tr('exMeaningLow', lang),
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
// Mengembalikan daftar DESKRIPTOR {type, vals} bernilai mentah
// (angka/kode), tanpa prosa — prosa dibuat saat disajikan (renderAlertText)
// agar peringatan tersimpan mengikuti bahasa UI yang aktif, bukan bahasa
// saat ia dibuat. Tanpa duplikat (pemanggil menyimpan kunci alert yang
// sudah dikirim).
export function detectAlerts(prev, next) {
  const alerts = [];
  const p = prev.signals;
  const n = next.signals;
  if (next.score > prev.score && next.verdict !== prev.verdict) {
    alerts.push({ type: 'verdict', vals: { from: prev.verdict, to: next.verdict } });
  }
  if (typeof p.liquidityUsd === 'number' && typeof n.liquidityUsd === 'number' && n.liquidityUsd <= p.liquidityUsd * 0.5) {
    alerts.push({ type: 'liquidity', vals: { from: p.liquidityUsd, to: n.liquidityUsd } });
  }
  if (typeof p.top10Pct === 'number' && typeof n.top10Pct === 'number' && p.top10Pct - n.top10Pct >= 10) {
    alerts.push({ type: 'holders', vals: { from: p.top10Pct, to: n.top10Pct } });
  }
  if (typeof p.creatorPct === 'number' && typeof n.creatorPct === 'number' && p.creatorPct - n.creatorPct >= 10) {
    alerts.push({ type: 'creator', vals: { from: p.creatorPct, to: n.creatorPct } });
  }
  // Otoritas berubah hanya memperingatkan bila arahnya memburuk; pencabutan
  // otoritas (aktif→dicabut) adalah perbaikan, bukan peringatan.
  const mintWorse = p.mintAuthority !== n.mintAuthority && authorityDirection(p.mintAuthority, n.mintAuthority) === 'buruk';
  const freezeWorse = p.freezeAuthority !== n.freezeAuthority && authorityDirection(p.freezeAuthority, n.freezeAuthority) === 'buruk';
  if (mintWorse || freezeWorse) {
    alerts.push({ type: 'authority', vals: { pm: p.mintAuthority, nm: n.mintAuthority, pf: p.freezeAuthority, nf: n.freezeAuthority } });
  }
  return alerts;
}

// Prosa peringatan dari deskriptor, dalam bahasa yang diminta. Nilai mentah
// diformat di sini (fmtUSD selalu gaya en-US seperti sebelumnya; pangsa
// mengikuti bahasa). Dipakai saat penyajian — peringatan tersimpan tidak
// membawa prosa, jadi ganti bahasa UI mengubah tampilannya.
export function renderAlertText(type, vals, tokenName, lang = 'id') {
  switch (type) {
    case 'verdict': {
      const from = verdictLabelL(vals.from, lang);
      const to = verdictLabelL(vals.to, lang);
      return { title: tr('alertVerdictTitle', lang), detail: tr('alertVerdictDetail', lang, { name: tokenName, from, to }), before: from, after: to };
    }
    case 'liquidity': {
      const from = fmtUSD(vals.from);
      const to = fmtUSD(vals.to);
      return { title: tr('alertLiqTitle', lang), detail: tr('alertLiqDetail', lang, { name: tokenName, from, to }), before: from, after: to };
    }
    case 'holders': {
      const from = fmtShare(vals.from, lang);
      const to = fmtShare(vals.to, lang);
      return { title: tr('alertHoldersTitle', lang), detail: tr('alertHoldersDetail', lang, { name: tokenName, from, to }), before: from, after: to };
    }
    case 'creator': {
      const from = fmtShare(vals.from, lang);
      const to = fmtShare(vals.to, lang);
      return { title: tr('alertCreatorTitle', lang), detail: tr('alertCreatorDetail', lang, { from, to }), before: from, after: to };
    }
    case 'authority':
      return { title: tr('alertAuthorityTitle', lang), detail: tr('alertAuthorityDetail', lang, { name: tokenName, pm: vals.pm, nm: vals.nm, pf: vals.pf, nf: vals.nf }), before: `${vals.pm}/${vals.pf}`, after: `${vals.nm}/${vals.nf}` };
    case 'threshold': {
      const from = fmtPrice(vals.prevPriceUsd);
      const to = fmtPrice(vals.newPrice);
      return { title: tr('alertThresholdTitle', lang), detail: tr('alertThresholdDetail', lang, { name: tokenName, dir: vals.newPrice > vals.prevPriceUsd ? tr('thresholdDirUp', lang) : tr('thresholdDirDown', lang), thr: fmtPrice(vals.threshold), from, to }), before: from, after: to };
    }
    default:
      return { title: '', detail: '', before: '', after: '' };
  }
}
