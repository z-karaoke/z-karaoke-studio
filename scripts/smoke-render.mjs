// Renderiza 8 s con subtitulos ASS y fuentes de marca, y verifica que la letra amarilla aparezca.
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import ffmpeg from 'ffmpeg-static';
import { parseLyrics, applyWordTimes, lineWords } from '../src/shared/syllables.js';
import { defaultStyle } from '../src/shared/style.js';
import { computeLayout } from '../src/shared/layout.js';
import { buildAss } from '../src/shared/ass.js';
import { nodeMeasure } from '../tests/helpers.js';

const root = path.resolve(import.meta.dirname, '..');
const work = fs.mkdtempSync(path.join(os.tmpdir(), 'zk-smoke-'));
fs.mkdirSync(path.join(work, 'fonts'));
for (const f of fs.readdirSync(path.join(root, 'assets', 'fonts'))) {
  if (f.endsWith('.ttf')) fs.copyFileSync(path.join(root, 'assets', 'fonts', f), path.join(work, 'fonts', f));
}
let lines = parseLyrics('Aquí va la letra del tema\nCanta fuerte, esta noche es tuya', 'es');
let t = 1;
lines = lines.map((l) => applyWordTimes(l, lineWords(l).map(() => { const s = t; t += 0.5; return { s, e: s + 0.45 }; })));
const style = { ...defaultStyle(), cover: { enabled: false, duration: 5 } };
for (const fmt of ['1080h', '1080v']) {
  const lay = computeLayout({ lines, style }, fmt, nodeMeasure);
  fs.writeFileSync(path.join(work, 'lyrics.ass'), buildAss(lay, style));
  const out = path.join(work, `out_${fmt}.mp4`);
  execFileSync(ffmpeg, ['-v', 'error', '-y', '-f', 'lavfi', '-i', `color=c=0x2A1450:s=${lay.W}x${lay.H}:d=8:r=30`,
    '-f', 'lavfi', '-i', 'sine=f=440:d=8', '-filter_complex', '[0:v]subtitles=lyrics.ass:fontsdir=fonts[v]',
    '-map', '[v]', '-map', '1:a', '-c:v', 'libx264', '-preset', 'veryfast', '-c:a', 'aac', '-t', '8', out], { cwd: work });
  const raw = execFileSync(ffmpeg, ['-v', 'error', '-ss', '4.6', '-i', out, '-frames:v', '1', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-'],
    { maxBuffer: 1 << 26 });
  let yellow = 0;
  let cream = 0;
  for (let i = 0; i < raw.length; i += 3) {
    const [r, g, b] = [raw[i], raw[i + 1], raw[i + 2]];
    if (r > 230 && g > 180 && b < 90) yellow++;
    if (r > 235 && g > 230 && b > 210) cream++;
  }
  console.log(fmt, 'pixeles amarillos', yellow, 'crema', cream);
  if (yellow < 2000 || cream < 2000) throw new Error(`La letra no se dibujo bien en ${fmt}`);
}
console.log('OK render', work);
