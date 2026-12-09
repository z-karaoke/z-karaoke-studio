import opentype from 'opentype.js';
import fs from 'node:fs';
import path from 'node:path';
import { FONTS } from '../src/shared/style.js';

const cache = {};
export function nodeMeasure(text, font, em) {
  const f = FONTS[font];
  if (!cache[font]) {
    const buf = fs.readFileSync(path.join(import.meta.dirname, '..', 'assets', 'fonts', f.file));
    cache[font] = opentype.parse(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength));
  }
  const ft = cache[font];
  let w = 0;
  let prev = null;
  for (const ch of text) {
    const g = ft.charToGlyph(ch);
    if (prev) w += ft.getKerningValue(prev, g);
    w += g.advanceWidth;
    prev = g;
  }
  return (w * em) / ft.unitsPerEm;
}
