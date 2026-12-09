// Calcula que se muestra en pantalla y cuando: comun a la vista previa (canvas) y al render (ASS).
import { FONTS, FORMATS, isVertical } from './style.js';
import { isLineSynced } from './syllables.js';

/**
 * @param {object} project
 * @param {string} fmt clave de FORMATS
 * @param {(text:string, font:string, emPx:number)=>number} measure ancho en px
 */
export function computeLayout(project, fmt, measure) {
  const { w: W, h: H } = FORMATS[fmt];
  const st = project.style;
  const vertical = isVertical(fmt);
  const scale = Math.min(W, H) / 1080;
  const em = (vertical ? st.sizeV : st.sizeH) * scale;
  const lineH = em * st.lineSpacing;
  const maxW = W * (vertical ? 0.86 : 0.88);
  const font = st.font;
  const fm = FONTS[font] || { ascent: 900, descent: 250, upm: 1000 };
  const baselineShift = ((fm.ascent - Math.abs(fm.descent)) / 2 / fm.upm) * em;
  const anchorY = H * (vertical ? st.anchorV : st.anchorH);
  const coverEnd = st.cover.enabled ? st.cover.duration : 0;

  const lines = project.lines
    .map((l, idx) => ({ l, idx }))
    .filter(({ l }) => l.syl.length && isLineSynced(l));

  // 1) envolver cada linea en filas
  const wrapped = lines.map(({ l, idx }) => {
    const toks = l.syl.map((s, k) => {
      let text = st.uppercase ? s.t.toLocaleUpperCase('es') : s.t;
      const last = k === l.syl.length - 1;
      if (s.we && !last) text += ' ';
      return { text, s: s.s, e: s.e, we: s.we || last, k };
    });
    // agrupa por palabras
    const words = [];
    let cur = [];
    toks.forEach((t) => { cur.push(t); if (t.we) { words.push(cur); cur = []; } });
    if (cur.length) words.push(cur);
    const rows = [];
    let row = [];
    let rowText = '';
    for (const wd of words) {
      const wText = wd.map((t) => t.text).join('');
      const candidate = (rowText + wText).trimEnd();
      if (row.length && measure(candidate, font, em) > maxW) {
        rows.push(row);
        row = [];
        rowText = '';
      }
      row.push(...wd);
      rowText += wText;
    }
    if (row.length) rows.push(row);
    // equilibra 2 filas: elige el corte que deja las filas mas parejas
    if (rows.length === 2) {
      let best = null;
      for (let c = 1; c < words.length; c++) {
        const a = words.slice(0, c).flat();
        const b = words.slice(c).flat();
        const wa = measure(a.map((t) => t.text).join('').trimEnd(), font, em);
        const wb = measure(b.map((t) => t.text).join('').trimEnd(), font, em);
        const m = Math.max(wa, wb);
        if (m <= maxW && (!best || m < best.m)) best = { m, a, b };
      }
      if (best) { rows[0] = best.a; rows[1] = best.b; }
    }
    return { line: l, idx, rows, start: l.syl[0].s, end: l.syl[l.syl.length - 1].e };
  });

  // 2) horario de aparicion: bloques separados por silencios largos, 2 lineas alternadas
  const sched = [];
  let blockStartIdx = 0;
  for (let i = 0; i < wrapped.length; i++) {
    const w = wrapped[i];
    const prev = wrapped[i - 1];
    const newBlock = !prev || w.start - prev.end >= st.countdownGap;
    if (newBlock) blockStartIdx = i;
    const posInBlock = i - blockStartIdx;
    const slot = posInBlock % 2;
    let show;
    let countdown = false;
    if (newBlock) {
      const avail = prev ? w.start - prev.end - 0.3 : w.start;
      const lead = Math.min(st.countdown ? 3.6 : st.lead + 1, Math.max(0.3, avail));
      show = Math.max(coverEnd > 0 && w.start > coverEnd + 1 ? coverEnd : 0, w.start - lead);
      countdown = st.countdown && w.start - show >= 2.2;
    } else if (posInBlock === 1) {
      show = Math.max(sched[i - 1].show, w.start - 8);
    } else {
      const sameSlotPrev = sched[i - 2];
      show = Math.max(w.start - st.lead, sameSlotPrev.hide + 0.04);
    }
    sched.push({ ...w, slot, show, countdown, hide: w.end + 0.45 });
    // ajusta la salida de la linea que ocupa el mismo lugar (i-2) para dejar espacio
    if (!newBlock && posInBlock >= 2) {
      const sp = sched[i - 2];
      const latest = Math.max(sp.end + 0.05, w.start - 0.7);
      if (sp.hide > latest) sp.hide = latest;
      sched[i].show = Math.max(w.start - st.lead, sp.hide + 0.04);
      if (sched[i].show > w.start - 0.2) sched[i].show = Math.max(sp.end + 0.02, w.start - 0.2);
    }
  }
  // la ultima linea del bloque no debe quedarse si empieza el siguiente bloque
  for (let i = 0; i < sched.length; i++) {
    const nxt = sched.find((s, j) => j > i && s.slot === sched[i].slot && s.show > sched[i].show);
    if (nxt && sched[i].hide > nxt.show - 0.04) sched[i].hide = Math.max(sched[i].end + 0.02, nxt.show - 0.04);
  }

  // 3) posiciones de cada fila
  const rows = [];
  const countdowns = [];
  for (const sc of sched) {
    const n = sc.rows.length;
    sc.rows.forEach((r, ri) => {
      let cy;
      if (sc.slot === 0) cy = anchorY - lineH / 2 - (n - 1 - ri) * lineH;
      else cy = anchorY + lineH / 2 + ri * lineH;
      const text = r.map((t) => t.text).join('').trimEnd();
      const width = measure(text, font, em);
      const x0 = W / 2 - width / 2;
      // posiciones de cada silaba (prefijos para respetar el kerning)
      let acc = '';
      const segs = r.map((t, k) => {
        const before = measure(acc, font, em);
        acc += t.text;
        const after = k === r.length - 1 ? width : measure(acc, font, em);
        return { text: t.text, s: t.s, e: t.e, x: x0 + before, w: after - before };
      });
      rows.push({
        lineIdx: sc.idx, singer: sc.line.singer || 0, slot: sc.slot, show: sc.show, hide: sc.hide,
        cx: W / 2, cy, baseline: cy + baselineShift, x0, width, text, segs,
      });
      if (ri === 0 && sc.countdown) {
        countdowns.push({ at: sc.start, show: sc.show, x: x0, y: cy - lineH * 0.62, r: em * 0.13 });
      }
    });
  }
  return { W, H, em, font, rows, countdowns, coverEnd, lineH };
}

/** Estado de fill de una fila en el tiempo t: ancho pintado en px desde x0. */
export function filledWidth(row, t) {
  let w = 0;
  for (const s of row.segs) {
    if (t >= s.e) w = s.x + s.w - row.x0;
    else if (t > s.s) { w = s.x - row.x0 + s.w * ((t - s.s) / Math.max(0.001, s.e - s.s)); break; } else break;
  }
  return w;
}
