// Tes chart contoh tercatat: format sama dengan ohlcvFetch live ([label WIB,
// harga penutup]), hanya Bonk + Jupiter yang punya; XYZ fiktif tetap null.
// Jalankan: node --test (atau: npm test). Tanpa jaringan.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DEMO_CHECKS, demoCheckFor, BONK_MINT, JUP_MINT, DEMO_MINT } from '../demo-data.mjs';

const checkShape = (chart, label) => {
  assert.ok(chart, label + ': chart ada');
  assert.equal(chart.hour.length, 24, label + ': 24 titik per jam');
  assert.equal(chart.day.length, 7, label + ': 7 titik per hari');
  assert.ok(typeof chart.recordedAt === 'string' && chart.recordedAt.length > 0, label + ': recordedAt ada');
  for (const [lab, close] of [...chart.hour, ...chart.day]) {
    assert.equal(typeof lab, 'string');
    assert.ok(lab.length > 0);
    assert.ok(Number.isFinite(close) && close > 0, label + ': harga penutup positif');
  }
  for (const [lab] of chart.hour) assert.match(lab, /^\d{2}:\d{2}$/, label + ': label jam HH:MM');
  assert.equal(chart.hour.at(-1)[1], chart.day.at(-1)[1], label + ': penutup terakhir sama di kedua seri');
};

test('chart tercatat Bonk bentuknya sama dengan chart live', () => {
  checkShape(DEMO_CHECKS[BONK_MINT].chart, 'Bonk');
});

test('chart tercatat Jupiter bentuknya sama dengan chart live', () => {
  checkShape(DEMO_CHECKS[JUP_MINT].chart, 'Jupiter');
});

test('XYZ fiktif dan alamat generik tetap tanpa chart', () => {
  assert.equal(DEMO_CHECKS[DEMO_MINT].chart, null);
  assert.equal(demoCheckFor('11111111111111111111111111111111').chart, null);
});
