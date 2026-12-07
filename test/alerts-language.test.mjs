// Peringatan tersimpan mengikuti bahasa UI yang aktif: detectAlerts
// mengembalikan deskriptor bernilai mentah, renderAlertText membuat prosa
// saat disajikan. Mengunci perbaikan #1 (peringatan lama tidak ganti bahasa).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { detectAlerts, renderAlertText } from '../verdict.mjs';

const prev = {
  token: { name: 'Token Baru XYZ' },
  signals: { liquidityUsd: 200000, top10Pct: 41, creatorPct: 30, mintAuthority: 'revoked', freezeAuthority: 'revoked' },
  verdict: 'WATCH', score: 30,
};
const next = {
  token: { name: 'Token Baru XYZ' },
  signals: { liquidityUsd: 84000, top10Pct: 20, creatorPct: 4, mintAuthority: 'active', freezeAuthority: 'revoked' },
  verdict: 'HIGH', score: 85,
};

test('detectAlerts mengembalikan deskriptor mentah, tanpa prosa', () => {
  const alerts = detectAlerts(prev, next);
  assert.deepEqual(alerts.map((a) => a.type), ['verdict', 'liquidity', 'holders', 'creator', 'authority']);
  for (const a of alerts) {
    assert.equal(JSON.stringify(a).includes('Likuiditas'), false, a.type);
    assert.equal(JSON.stringify(a).includes('Liquidity'), false, a.type);
  }
  assert.deepEqual(alerts[1].vals, { from: 200000, to: 84000 });
  assert.deepEqual(alerts[4].vals, { pm: 'revoked', nm: 'active', pf: 'revoked', nf: 'revoked' });
  // Tanpa perubahan: tidak ada peringatan.
  assert.deepEqual(detectAlerts(prev, prev), []);
});

test('renderAlertText ID byte-identik dengan prosa lama', () => {
  const t = (type, vals) => renderAlertText(type, vals, 'Token Baru XYZ', 'id');
  assert.deepEqual(t('verdict', { from: 'WATCH', to: 'HIGH' }), {
    title: 'Verdict memburuk',
    detail: 'Verdict Token Baru XYZ berubah dari WASPADA menjadi RISIKO TINGGI.',
    before: 'WASPADA', after: 'RISIKO TINGGI',
  });
  assert.deepEqual(t('liquidity', { from: 200000, to: 84000 }), {
    title: 'Likuiditas turun separuh atau lebih',
    detail: 'Likuiditas Token Baru XYZ menyusut dari $200,000 menjadi $84,000.',
    before: '$200,000', after: '$84,000',
  });
  assert.deepEqual(t('holders', { from: 20, to: 41 }), {
    title: 'Holder besar melepas token',
    detail: 'Kepemilikan 10 holder terbesar turun dari 20,0% menjadi 41,0% — sebagian besar melepas tokennya.',
    before: '20,0%', after: '41,0%',
  });
  assert.deepEqual(t('creator', { from: 30, to: 4 }), {
    title: 'Creator menjual sebagian besar bagiannya',
    detail: 'Bagian creator turun dari 30,0% menjadi 4,0%.',
    before: '30,0%', after: '4,0%',
  });
  assert.deepEqual(t('authority', { pm: 'revoked', nm: 'active', pf: 'revoked', nf: 'revoked' }), {
    title: 'Otoritas berubah',
    detail: 'Otoritas mint/freeze Token Baru XYZ berubah: mint revoked → active, freeze revoked → revoked.',
    before: 'revoked/revoked', after: 'active/revoked',
  });
  assert.deepEqual(t('threshold', { threshold: 100, prevPriceUsd: 90, newPrice: 120 }), {
    title: 'Harga melewati ambang',
    detail: 'Harga Token Baru XYZ naik melewati ambang $100 — dari $90 menjadi $120.',
    before: '$90', after: '$120',
  });
});

test('renderAlertText EN: prosa Inggris + format angka Inggris', () => {
  const t = (type, vals) => renderAlertText(type, vals, 'Token Baru XYZ', 'en');
  assert.deepEqual(t('verdict', { from: 'WATCH', to: 'HIGH' }), {
    title: 'Verdict worsened',
    detail: 'The verdict for Token Baru XYZ changed from CAUTION to HIGH RISK.',
    before: 'CAUTION', after: 'HIGH RISK',
  });
  const holders = t('holders', { from: 20, to: 41 });
  assert.equal(holders.before, '20.0%');
  assert.equal(holders.detail, 'The top 10 holders’ share fell from 20.0% to 41.0% — most of them are selling.');
  // Pemicu likuiditas berbunyi di ambang tepat 50% (<= setengah): judul
  // harus "separuh atau lebih", bukan "lebih dari separuh" (D8).
  assert.equal(t('liquidity', { from: 200000, to: 100000 }).title, 'Liquidity fell by half or more');
  const threshold = t('threshold', { threshold: 100, prevPriceUsd: 120, newPrice: 90 });
  assert.equal(threshold.detail, 'The price of Token Baru XYZ moved down past the threshold $100 — from $120 to $90.');
  // Deskriptor yang sama dirender dua bahasa tanpa menyimpan prosa: itulah
  // yang membuat peringatan tersimpan mengikuti bahasa UI yang aktif.
  const id = renderAlertText('liquidity', { from: 200000, to: 84000 }, 'Token Baru XYZ', 'id');
  const en = renderAlertText('liquidity', { from: 200000, to: 84000 }, 'Token Baru XYZ', 'en');
  assert.notEqual(id.title, en.title);
  assert.equal(id.before, en.before); // fmtUSD gaya en-US di kedua bahasa
});
