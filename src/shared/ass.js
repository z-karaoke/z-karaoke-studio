// Genera subtitulos ASS con relleno progresivo (\kf) a partir del layout.
import { assColor, emToAss } from './style.js';

const pad = (n, l = 2) => String(n).padStart(l, '0');
export function assTime(t) {
  const cs = Math.max(0, Math.round(t * 100));
  const h = Math.floor(cs / 360000);
  const m = Math.floor((cs % 360000) / 6000);
  const s = Math.floor((cs % 6000) / 100);
  return `${h}:${pad(m)}:${pad(s)}.${pad(cs % 100)}`;
}

const esc = (t) => t.replace(/\\/g, '\\\\').replace(/\{/g, '(').replace(/\}/g, ')');

function circle(r) {
  // circulo en dibujo vectorial ASS (curvas bezier)
  const k = r * 0.5523;
  const f = (n) => Math.round(n + r);
  return `m ${f(r)} 0 b ${f(r)} ${f(k)} ${f(k)} ${f(r)} 0 ${f(r)} b ${f(-k)} ${f(r)} ${f(-r)} ${f(k)} ${f(-r)} 0 ` +
    `b ${f(-r)} ${f(-k)} ${f(-k)} ${f(-r)} 0 ${f(-r)} b ${f(k)} ${f(-r)} ${f(r)} ${f(-k)} ${f(r)} 0`;
}

export function buildAss(layout, style, title = 'Z Karaoke') {
  const { W, H, em, font } = layout;
  const scale = Math.min(W, H) / 1080;
  const size = emToAss(font, em).toFixed(2);
  const ol = (style.outlineWidth * scale).toFixed(2);
  const sh = (style.shadow * scale).toFixed(2);
  const styles = [];
  const colors = [style.sung, ...(style.singerColors || []).slice(1)];
  colors.forEach((sung, i) => {
    styles.push(`Style: Lyric${i},${font},${size},${assColor(sung)},${assColor(style.unsung)},${assColor(style.outline)},` +
      `${assColor(style.outline, 0.4)},0,0,0,0,100,100,0,0,1,${ol},${sh},5,0,0,0,1`);
  });
  styles.push(`Style: Dot,${font},${size},${assColor(style.sung)},${assColor(style.sung)},${assColor(style.outline)},` +
    `${assColor(style.outline, 0.4)},0,0,0,0,100,100,0,0,1,${ol},0,7,0,0,0,1`);

  const ev = [];
  const fad = style.fadeMs;
  for (const r of layout.rows) {
    const sIdx = Math.min(r.singer || 0, colors.length - 1);
    let tags = '';
    // tiempo acumulado en centesimas, redondeado de forma acumulativa para no desfasar
    let cursor = Math.round(r.show * 100);
    const k = (target) => {
      const tc = Math.round(target * 100);
      const d = Math.max(0, tc - cursor);
      cursor += d;
      return d;
    };
    for (const sg of r.segs) {
      const gap = k(sg.s);
      if (gap > 0) tags += `{\\k${gap}}`;
      const dur = k(sg.e);
      tags += `{\\kf${dur}}${esc(sg.text)}`;
    }
    tags = tags.replace(/\s+$/, '');
    ev.push(`Dialogue: 1,${assTime(r.show)},${assTime(r.hide)},Lyric${sIdx},,0,0,0,,` +
      `{\\an5\\pos(${r.cx.toFixed(1)},${r.cy.toFixed(1)})\\fad(${fad},${fad})}${tags}`);
  }
  // cuenta regresiva: 3 puntos que se van apagando, uno por segundo
  for (const c of layout.countdowns) {
    const gapX = c.r * 3.2;
    for (let n = 3; n >= 1; n--) {
      const from = Math.max(c.show, c.at - n);
      const to = c.at - (n - 1);
      if (to <= from) continue;
      let draw = '';
      for (let d = 0; d < n; d++) {
        const x = c.x + c.r + d * gapX;
        draw += `{\\an7\\pos(${(x - c.r).toFixed(1)},${(c.y - c.r).toFixed(1)})\\bord${(style.outlineWidth * scale * 0.5).toFixed(1)}\\p1}${circle(c.r)}{\\p0}`;
        ev.push(`Dialogue: 2,${assTime(from)},${assTime(to)},Dot,,0,0,0,,${draw}`);
        draw = '';
      }
    }
  }

  return `[Script Info]
; Generado por Z Karaoke Studio
Title: ${esc(title)}
ScriptType: v4.00+
PlayResX: ${W}
PlayResY: ${H}
WrapStyle: 2
ScaledBorderAndShadow: yes
YCbCr Matrix: TV.709

[V4+ Styles]
Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding
${styles.join('\n')}

[Events]
Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text
${ev.join('\n')}
`;
}
