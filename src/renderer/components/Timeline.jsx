import React, { useEffect, useRef, useState } from 'react';
import { BRAND } from '../../shared/style.js';
import { fmtTime } from '../lib.js';

const RULER = 22;
const WAVE = 84;
const LABELS = 20;
const SYL = 44;
const HEIGHT = RULER + WAVE + LABELS + SYL + 8;
const EDGE = 6;

/** Linea de tiempo: forma de onda de la voz + bloques de silabas editables. */
export default function Timeline({ project, setProject, player, peaks, selected, setSelected, tap }) {
  const canvasRef = useRef(null);
  const wrapRef = useRef(null);
  const [view, setView] = useState({ start: 0, pps: 120 }); // pps = pixeles por segundo
  const viewRef = useRef(view);
  viewRef.current = view;
  const drag = useRef(null);
  const linesRef = useRef(project.lines);
  linesRef.current = project.lines;
  const selRef = useRef(selected);
  selRef.current = selected;
  const tapRef = useRef(tap);
  tapRef.current = tap;
  const hoverRef = useRef(null);

  const xOf = (t) => (t - viewRef.current.start) * viewRef.current.pps;
  const tOf = (x) => viewRef.current.start + x / viewRef.current.pps;

  // ---------------------------------------------------------------- dibujo
  useEffect(() => {
    let raf;
    const canvas = canvasRef.current;
    const ctx = canvas.getContext('2d');
    const draw = () => {
      raf = requestAnimationFrame(draw);
      const wrap = wrapRef.current;
      const dpr = window.devicePixelRatio || 1;
      const Wc = wrap.clientWidth;
      if (canvas.width !== Math.floor(Wc * dpr) || canvas.height !== HEIGHT * dpr) {
        canvas.width = Math.floor(Wc * dpr);
        canvas.height = HEIGHT * dpr;
        canvas.style.width = `${Wc}px`;
        canvas.style.height = `${HEIGHT}px`;
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      const v = viewRef.current;
      const t = player.time;
      // seguir el cabezal al reproducir
      if (player.playing && !drag.current) {
        const x = (t - v.start) * v.pps;
        if (x > Wc * 0.85 || x < 0) setView((o) => ({ ...o, start: Math.max(0, t - (Wc * 0.15) / o.pps) }));
      }
      ctx.fillStyle = '#120822';
      ctx.fillRect(0, 0, Wc, HEIGHT);
      // regla
      ctx.fillStyle = '#1d0f38';
      ctx.fillRect(0, 0, Wc, RULER);
      const step = v.pps > 200 ? 0.5 : v.pps > 60 ? 1 : v.pps > 20 ? 5 : 15;
      const t0 = Math.floor(v.start / step) * step;
      ctx.font = '11px Rubik';
      ctx.textBaseline = 'middle';
      for (let s = t0; s < v.start + Wc / v.pps; s += step) {
        const x = (s - v.start) * v.pps;
        const major = Math.abs(s / (step * (step < 1 ? 2 : 5)) - Math.round(s / (step * (step < 1 ? 2 : 5)))) < 1e-6;
        ctx.fillStyle = major ? '#8a7bb0' : '#4a3a70';
        ctx.fillRect(x, major ? 8 : 14, 1, major ? 14 : 8);
        if (major || step >= 5) { ctx.fillStyle = '#b9add6'; ctx.fillText(fmtTime(s), x + 3, 9); }
      }
      // onda
      const wy = RULER;
      ctx.fillStyle = '#1a0e33';
      ctx.fillRect(0, wy, Wc, WAVE);
      if (peaks) {
        ctx.fillStyle = '#5d4a9a';
        const mid = wy + WAVE / 2;
        for (let x = 0; x < Wc; x++) {
          const a = Math.floor(tOf(x) * peaks.perSecond);
          const b = Math.max(a + 1, Math.floor(tOf(x + 1) * peaks.perSecond));
          let m = 0;
          for (let i = a; i < b && i < peaks.peaks.length; i++) if (i >= 0 && peaks.peaks[i] > m) m = peaks.peaks[i];
          const h = Math.max(1, m * (WAVE / 2 - 4));
          ctx.fillRect(x, mid - h, 1, h * 2);
        }
      } else {
        ctx.fillStyle = '#5d4a9a';
        ctx.fillText('La forma de onda aparece al cargar la canción (mejor con la voz separada)', 12, wy + WAVE / 2);
      }
      // lineas y silabas
      const ly = RULER + WAVE;
      const sy = ly + LABELS;
      ctx.fillStyle = '#160a2b';
      ctx.fillRect(0, ly, Wc, LABELS + SYL + 8);
      const lines = linesRef.current;
      const sel = selRef.current;
      const tp = tapRef.current;
      lines.forEach((line, li) => {
        const synced = line.syl.filter((s) => s.s != null && s.e != null);
        if (!synced.length) return;
        const ls = synced[0].s;
        const le = synced[synced.length - 1].e;
        const x0 = xOf(ls);
        const x1 = xOf(le);
        if (x1 < -50 || x0 > Wc + 50) return;
        ctx.fillStyle = li % 2 ? '#2a1450' : '#33195f';
        ctx.fillRect(x0, ly + 2, Math.max(2, x1 - x0), LABELS - 4);
        ctx.fillStyle = '#d6cdf0';
        ctx.font = '600 11px Rubik';
        ctx.save();
        ctx.beginPath(); ctx.rect(x0, ly, Math.max(0, x1 - x0), LABELS); ctx.clip();
        const preview = line.syl.map((s) => s.t + (s.we ? ' ' : '')).join('');
        ctx.fillText(`${li + 1}. ${preview}`, x0 + 4, ly + LABELS / 2);
        ctx.restore();
        line.syl.forEach((s, si) => {
          if (s.s == null || s.e == null) return;
          const a = xOf(s.s);
          const b = xOf(s.e);
          if (b < 0 || a > Wc) return;
          const isSel = sel && sel.li === li && sel.si === si;
          const isNext = tp && tp.li === li && tp.si === si;
          const past = t >= s.e;
          ctx.fillStyle = isSel ? BRAND.amarillo : isNext ? BRAND.rosa : past ? '#c9a514' : (li % 2 ? '#1FA9F0' : '#178fcc');
          ctx.globalAlpha = isSel || isNext ? 1 : 0.85;
          ctx.fillRect(a + 0.5, sy, Math.max(1, b - a - 1), SYL);
          ctx.globalAlpha = 1;
          ctx.fillStyle = 'rgba(0,0,0,0.25)';
          ctx.fillRect(a + 0.5, sy, 2, SYL);
          if (b - a > 10) {
            ctx.save();
            ctx.beginPath(); ctx.rect(a, sy, b - a, SYL); ctx.clip();
            ctx.fillStyle = isSel || past ? BRAND.noche : '#fff';
            ctx.font = '700 13px Rubik';
            ctx.fillText(s.t, a + 4, sy + SYL / 2);
            ctx.restore();
          }
        });
      });
      // cabezal
      const px = xOf(t);
      ctx.fillStyle = BRAND.rosa;
      ctx.fillRect(px - 1, 0, 2, HEIGHT);
      ctx.beginPath(); ctx.moveTo(px - 6, 0); ctx.lineTo(px + 6, 0); ctx.lineTo(px, 8); ctx.fill();
      // cursor
      const hv = hoverRef.current;
      if (hv) {
        ctx.fillStyle = 'rgba(255,255,255,0.25)';
        ctx.fillRect(hv, RULER, 1, HEIGHT - RULER);
      }
    };
    draw();
    return () => cancelAnimationFrame(raf);
  }, [peaks, player]); // eslint-disable-line

  // ---------------------------------------------------------------- interaccion
  const hit = (x, y) => {
    const ly = RULER + WAVE;
    const sy = ly + LABELS;
    const lines = linesRef.current;
    if (y >= sy && y <= sy + SYL) {
      for (let li = 0; li < lines.length; li++) {
        const syl = lines[li].syl;
        for (let si = 0; si < syl.length; si++) {
          const s = syl[si];
          if (s.s == null) continue;
          const a = xOf(s.s);
          const b = xOf(s.e);
          if (x >= a - 2 && x <= b + 2) {
            let mode = 'move';
            if (x - a <= EDGE) mode = 'left';
            else if (b - x <= EDGE) mode = 'right';
            return { kind: 'syl', li, si, mode };
          }
        }
      }
    }
    if (y >= ly && y < sy) {
      for (let li = 0; li < lines.length; li++) {
        const syl = lines[li].syl.filter((s) => s.s != null);
        if (!syl.length) continue;
        if (x >= xOf(syl[0].s) && x <= xOf(syl[syl.length - 1].e)) return { kind: 'line', li };
      }
    }
    return { kind: 'empty' };
  };

  const onMouseDown = (e) => {
    const r = canvasRef.current.getBoundingClientRect();
    const x = e.clientX - r.left;
    const y = e.clientY - r.top;
    const h = hit(x, y);
    if (h.kind === 'syl') {
      setSelected({ li: h.li, si: h.si });
      const s = linesRef.current[h.li].syl[h.si];
      drag.current = { ...h, x0: x, orig: { s: s.s, e: s.e }, moved: false, shift: e.shiftKey };
    } else if (h.kind === 'line') {
      const syl = linesRef.current[h.li].syl.map((s) => ({ s: s.s, e: s.e }));
      drag.current = { kind: 'line', li: h.li, x0: x, orig: syl, moved: false };
      setSelected({ li: h.li, si: 0 });
    } else {
      player.seek(Math.max(0, tOf(x)));
      drag.current = { kind: 'seek' };
    }
  };

  useEffect(() => {
    const onMove = (e) => {
      const canvas = canvasRef.current;
      const r = canvas.getBoundingClientRect();
      const x = e.clientX - r.left;
      const y = e.clientY - r.top;
      const d = drag.current;
      if (!d) {
        if (x >= 0 && x <= r.width && y >= 0 && y <= r.height) {
          hoverRef.current = x;
          const h = hit(x, y);
          canvas.style.cursor = h.kind === 'syl' ? (h.mode === 'move' ? 'grab' : 'ew-resize') : h.kind === 'line' ? 'grab' : 'text';
        } else hoverRef.current = null;
        return;
      }
      if (d.kind === 'seek') { player.seek(Math.max(0, tOf(x))); return; }
      const dt = (x - d.x0) / viewRef.current.pps;
      if (!d.moved && Math.abs(x - d.x0) < 3) return;
      const first = !d.moved;
      d.moved = true;
      setProject((p) => {
        const lines = p.lines.slice();
        if (d.kind === 'line') {
          const line = { ...lines[d.li] };
          line.syl = line.syl.map((s, i) => (d.orig[i].s == null ? s : { ...s, s: +(d.orig[i].s + dt).toFixed(3), e: +(d.orig[i].e + dt).toFixed(3) }));
          lines[d.li] = line;
          return { ...p, lines };
        }
        const line = { ...lines[d.li], syl: lines[d.li].syl.slice() };
        const syl = line.syl;
        const s = { ...syl[d.si] };
        const prev = d.si > 0 ? syl[d.si - 1] : null;
        const next = d.si < syl.length - 1 ? syl[d.si + 1] : null;
        const minS = prev && prev.e != null && !d.shift ? prev.e : prev && prev.s != null ? prev.s + 0.03 : 0;
        const maxE = next && next.s != null && !d.shift ? next.s : next && next.e != null ? next.e - 0.03 : Infinity;
        if (d.mode === 'move') {
          const len = d.orig.e - d.orig.s;
          let ns = d.orig.s + dt;
          ns = Math.max(minS, Math.min(ns, maxE - len));
          s.s = +ns.toFixed(3); s.e = +(ns + len).toFixed(3);
        } else if (d.mode === 'left') {
          s.s = +Math.max(minS, Math.min(d.orig.s + dt, s.e - 0.03)).toFixed(3);
          if (d.shift && prev && prev.e != null) syl[d.si - 1] = { ...prev, e: s.s };
        } else {
          s.e = +Math.min(maxE, Math.max(d.orig.e + dt, s.s + 0.03)).toFixed(3);
          if (d.shift && next && next.s != null) syl[d.si + 1] = { ...next, s: s.e };
        }
        syl[d.si] = s;
        lines[d.li] = line;
        return { ...p, lines };
      }, { history: first });
    };
    const onUp = () => { drag.current = null; };
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
    return () => { window.removeEventListener('mousemove', onMove); window.removeEventListener('mouseup', onUp); };
  }, [setProject, player]); // eslint-disable-line

  const onWheel = (e) => {
    const r = canvasRef.current.getBoundingClientRect();
    const x = e.clientX - r.left;
    if (e.ctrlKey || e.altKey) {
      const tAt = tOf(x);
      const pps = Math.max(8, Math.min(800, view.pps * (e.deltaY < 0 ? 1.2 : 1 / 1.2)));
      setView({ pps, start: Math.max(0, tAt - x / pps) });
    } else {
      const d = (e.deltaX || e.deltaY) / view.pps;
      setView((v) => ({ ...v, start: Math.max(0, v.start + d) }));
    }
  };

  const onDouble = (e) => {
    const r = canvasRef.current.getBoundingClientRect();
    const h = hit(e.clientX - r.left, e.clientY - r.top);
    if (h.kind === 'syl') {
      const s = linesRef.current[h.li].syl[h.si];
      player.seek(Math.max(0, s.s - 0.5));
      player.play();
    }
  };

  // teclado: flechas para moverse/ajustar la silaba seleccionada
  useEffect(() => {
    const onKey = (e) => {
      if (['INPUT', 'TEXTAREA', 'SELECT'].includes(e.target.tagName) || tapRef.current) return;
      const sel = selRef.current;
      if (!sel) return;
      if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
      e.preventDefault();
      const dir = e.key === 'ArrowLeft' ? -1 : 1;
      if (!e.altKey) {
        // seleccionar silaba anterior / siguiente
        const lines = linesRef.current;
        let { li, si } = sel;
        si += dir;
        if (si < 0) { li--; if (li < 0) return; si = lines[li].syl.length - 1; }
        if (si >= lines[li].syl.length) { li++; if (li >= lines.length) return; si = 0; }
        setSelected({ li, si });
        const s = lines[li].syl[si];
        if (s.s != null) player.seek(s.s);
        return;
      }
      const delta = dir * (e.shiftKey ? 0.1 : 0.02);
      setProject((p) => {
        const lines = p.lines.slice();
        const line = { ...lines[sel.li], syl: lines[sel.li].syl.slice() };
        const s = line.syl[sel.si];
        if (s.s == null) return p;
        line.syl[sel.si] = { ...s, s: +(s.s + delta).toFixed(3), e: +(s.e + delta).toFixed(3) };
        lines[sel.li] = line;
        return { ...p, lines };
      }, { history: true });
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [setProject, setSelected, player]);

  return (
    <div className="timeline" ref={wrapRef}>
      <canvas ref={canvasRef} onMouseDown={onMouseDown} onWheel={onWheel} onDoubleClick={onDouble}
        onMouseLeave={() => { hoverRef.current = null; }} />
      <div className="timeline-help">
        Clic: ir a ese momento · Arrastrar sílaba: mover · Bordes: alargar/acortar (Shift: arrastra también la vecina) ·
        Arrastrar barra de línea: mover toda la línea · Doble clic: escuchar · Ctrl+rueda: zoom · ←/→: sílaba anterior/siguiente ·
        Alt+←/→: correr sílaba 20 ms · Ctrl+Z: deshacer
      </div>
    </div>
  );
}
