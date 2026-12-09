import test from 'node:test';
import assert from 'node:assert/strict';
import { syllabifyWord, parseLyrics, applyWordTimes, lineWords, linesToText } from '../src/shared/syllables.js';
import { defaultStyle, assColor } from '../src/shared/style.js';
import { computeLayout, filledWidth } from '../src/shared/layout.js';
import { buildAss, assTime } from '../src/shared/ass.js';
import { nodeMeasure } from './helpers.js';

test('silabeo en espanol', () => {
  const cases = { corazón: 'co-ra-zón', canción: 'can-ción', instante: 'ins-tan-te', guitarra: 'gui-ta-rra', país: 'pa-ís',
    siempre: 'siem-pre', ahora: 'a-ho-ra', ciudad: 'ciu-dad', construir: 'cons-truir', 'estrella,': 'es-tre-lla,' };
  for (const [w, exp] of Object.entries(cases)) assert.equal(syllabifyWord(w, 'es').join('-'), exp);
});

test('silabeo en ingles', () => {
  const cases = { little: 'lit-tle', table: 'ta-ble', yesterday: 'yes-ter-day', love: 'love', beautiful: 'beau-ti-ful' };
  for (const [w, exp] of Object.entries(cases)) assert.equal(syllabifyWord(w, 'en').join('-'), exp);
});

test('marcas manuales', () => {
  assert.deepEqual(syllabifyWord('co/ra/zon', 'es'), ['co', 'ra', 'zon']);
  assert.deepEqual(syllabifyWord('~amor', 'es'), ['amor']);
  const lines = parseLyrics('mi co/ra/zon ~amor', 'es');
  assert.equal(linesToText(lines, 'es'), 'mi corazon ~amor');
  assert.equal(linesToText(parseLyrics('cora/zon', 'es'), 'es'), 'cora/zon');
});

test('tiempos por palabra a silabas', () => {
  const [l] = parseLyrics('Quiero cantar', 'es');
  assert.deepEqual(lineWords(l), ['Quiero', 'cantar']);
  const t = applyWordTimes(l, [{ s: 1, e: 2 }, { s: 2.5, e: 3 }]);
  assert.equal(t.syl[0].s, 1);
  assert.equal(t.syl[1].e, 2);
  assert.equal(t.syl[3].e, 3);
});

function sample() {
  let lines = parseLyrics('Aquí va la letra del tema\nCanta fuerte, esta noche es tuya\n\nOtra parte', 'es');
  let t = 6;
  lines = lines.map((l, i) => applyWordTimes(l, lineWords(l).map(() => { const s = t; t += 0.5; return { s, e: s + 0.4 }; })));
  // silencio largo antes de la ultima linea
  lines[2] = applyWordTimes(lines[2], [{ s: 30, e: 30.5 }, { s: 30.6, e: 31 }]);
  return { lines, style: defaultStyle() };
}

test('layout: dos lineas, cuenta regresiva y horarios coherentes', () => {
  const lay = computeLayout(sample(), '1080h', nodeMeasure);
  assert.equal(lay.rows.length, 3);
  for (const r of lay.rows) {
    assert.ok(r.show < r.segs[0].s, 'aparece antes de cantarse');
    assert.ok(r.hide > r.segs.at(-1).e, 'desaparece despues');
    assert.ok(r.width < 1920 * 0.9);
  }
  assert.ok(lay.rows[0].cy < lay.rows[1].cy);
  assert.ok(lay.countdowns.some((c) => c.at === 30), 'cuenta regresiva tras silencio');
  const r = lay.rows[0];
  assert.equal(filledWidth(r, 0), 0);
  assert.ok(Math.abs(filledWidth(r, 99) - r.width) < 0.01);
});

test('layout vertical envuelve lineas largas', () => {
  const lay = computeLayout(sample(), '1080v', nodeMeasure);
  assert.ok(lay.rows.length > 3);
  for (const r of lay.rows) assert.ok(r.width <= 1080 * 0.86 + 1);
});

test('ASS con relleno \\kf y colores', () => {
  const p = sample();
  const ass = buildAss(computeLayout(p, '1080h', nodeMeasure), p.style);
  assert.match(ass, /PlayResX: 1920/);
  assert.match(ass, /\\kf\d+/);
  assert.match(ass, /Rubik Black/);
  assert.equal(assColor('#FFD21F'), '&H001FD2FF');
  assert.equal(assTime(61.234), '0:01:01.23');
});
