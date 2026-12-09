import React, { useEffect, useRef, useState } from 'react';
import { applyWordTimes, lineWords, isLineSynced, lineStart, newId } from '../../shared/syllables.js';
import { fmtTime } from '../lib.js';

const TAP_KEYS = new Set(['Space', 'KeyJ', 'KeyK']);

export default function SyncPanel({ dir, project, setProject, player, selected, setSelected, startJob, job, tap, setTap, setListen }) {
  const [speed, setSpeed] = useState(0.75);
  const [offset, setOffset] = useState(60); // ms que se adelantan los taps (tiempo de reaccion)
  const [lastAlign, setLastAlign] = useState(null);
  const listRef = useRef(null);
  const lines = project.lines;
  const synced = lines.filter(isLineSynced).length;

  // ------------------------------------------------------------ sincronia automatica
  const autoSync = async () => {
    const audio = project.stems.vocals || project.media.original;
    if (!audio) return alert('Carga la canción original (y mejor separa la voz) en "Archivos".');
    if (!lines.length) return alert('Primero aplica la letra en "Letra".');
    if (synced > 0 && !confirm('Esto reemplaza la sincronía de todas las líneas. ¿Continuar?')) return;
    const sep = dir.includes('\\') ? '\\' : '/';
    const lyricsFile = `${dir}${sep}stems${sep}letra-alinear.json`;
    const blob = JSON.stringify({ lines: lines.map(lineWords) });
    const res = await startJob('Sincronizar automáticamente', async (jobId) => {
      await window.zk.writeText(lyricsFile, blob);
      return window.zk.runEngine(jobId, 'align', { audio, lyrics: lyricsFile, lang: project.lang });
    });
    if (!res) return;
    setProject((p) => ({
      ...p,
      lines: p.lines.map((l, i) => (res.lines[i] ? applyWordTimes(l, res.lines[i]) : l)),
    }), { history: true });
    setLastAlign({ matched: res.matched, total: res.total });
  };

  // ------------------------------------------------------------ tap
  const tapState = useRef(null);
  const startTap = (li) => {
    if (!lines.length) return;
    const from = li ?? selected?.li ?? 0;
    const prevEnd = from > 0 ? lines[from - 1].syl.at(-1).e : null;
    const known = lineStart(lines[from]);
    const startAt = Math.max(0, (prevEnd ?? known ?? player.time) - 1.5);
    setProject((p) => ({ ...p }), { history: true }); // punto para deshacer
    tapState.current = { li: from, si: 0, downAt: null };
    setTap({ li: from, si: 0 });
    setSelected({ li: from, si: 0 });
    player.setRate(speed);
    player.seek(startAt);
    player.play();
  };

  const stopTap = () => {
    player.pause();
    player.setRate(1);
    const st = tapState.current;
    tapState.current = null;
    setTap(null);
    if (!st) return;
    // completa finales pendientes
    setProject((p) => ({
      ...p,
      lines: p.lines.map((l) => ({
        ...l,
        syl: l.syl.map((s, i) => {
          if (s.s != null && s.e == null) {
            const n = l.syl[i + 1];
            const lim = n && n.s != null && n.s > s.s ? n.s : s.s + 0.6;
            return { ...s, e: +Math.min(s.s + 0.6, lim).toFixed(3) };
          }
          return s;
        }),
      })),
    }));
  };

  useEffect(() => {
    if (!tap) return undefined;
    const setSyl = (li, si, patch) => setProject((p) => {
      const ls = p.lines.slice();
      const line = { ...ls[li], syl: ls[li].syl.slice() };
      line.syl[si] = { ...line.syl[si], ...patch };
      ls[li] = line;
      return { ...p, lines: ls };
    });
    const onDown = (e) => {
      if (e.code === 'Escape') { e.preventDefault(); stopTap(); return; }
      if (!TAP_KEYS.has(e.code) || e.repeat) return;
      e.preventDefault();
      const st = tapState.current;
      if (!st) return;
      const t = Math.max(0, player.time - offset / 1000);
      // cierra la silaba anterior si quedo abierta
      if (st.open) {
        const { li, si, at } = st.open;
        setSyl(li, si, { e: +Math.max(at + 0.03, t - 0.01).toFixed(3) });
      }
      setSyl(st.li, st.si, { s: +t.toFixed(3), e: null });
      st.downAt = t;
      st.cur = { li: st.li, si: st.si };
    };
    const onUp = (e) => {
      if (!TAP_KEYS.has(e.code)) return;
      e.preventDefault();
      const st = tapState.current;
      if (!st || st.downAt == null) return;
      const t = Math.max(0, player.time - offset / 1000);
      const { li, si } = st.cur;
      if (t - st.downAt >= 0.12) {
        setSyl(li, si, { e: +t.toFixed(3) });
        st.open = null;
      } else {
        st.open = { li, si, at: st.downAt }; // toque corto: el final sera el siguiente toque
      }
      st.downAt = null;
      // avanzar
      let nli = li;
      let nsi = si + 1;
      if (nsi >= project.lines[nli].syl.length) { nli++; nsi = 0; }
      if (nli >= project.lines.length) {
        if (st.open) setSyl(st.open.li, st.open.si, { e: +(st.open.at + 0.5).toFixed(3) });
        stopTap();
        return;
      }
      st.li = nli; st.si = nsi;
      setTap({ li: nli, si: nsi });
      setSelected({ li: nli, si: nsi });
    };
    window.addEventListener('keydown', onDown, true);
    window.addEventListener('keyup', onUp, true);
    return () => {
      window.removeEventListener('keydown', onDown, true);
      window.removeEventListener('keyup', onUp, true);
    };
  }, [tap, offset, project.lines]); // eslint-disable-line

  useEffect(() => {
    const el = listRef.current?.querySelector('.line.current');
    el?.scrollIntoView({ block: 'nearest' });
  }, [tap?.li, selected?.li]);

  // ------------------------------------------------------------ edicion de silaba
  const sel = selected && lines[selected.li] && lines[selected.li].syl[selected.si] ? selected : null;
  const syl = sel ? lines[sel.li].syl[sel.si] : null;

  const editSyl = (patch) => setProject((p) => {
    const ls = p.lines.slice();
    const line = { ...ls[sel.li], syl: ls[sel.li].syl.slice() };
    line.syl[sel.si] = { ...line.syl[sel.si], ...patch };
    ls[sel.li] = line;
    return { ...p, lines: ls };
  }, { history: true });

  const splitSyl = () => {
    const t = syl.t;
    if (t.length < 2) return;
    const cut = Math.ceil(t.length / 2);
    const mid = syl.s != null ? +((syl.s + syl.e) / 2).toFixed(3) : null;
    setProject((p) => {
      const ls = p.lines.slice();
      const line = { ...ls[sel.li], syl: ls[sel.li].syl.slice() };
      line.syl.splice(sel.si, 1,
        { ...syl, t: t.slice(0, cut), e: mid, we: false },
        { ...syl, t: t.slice(cut), s: mid });
      ls[sel.li] = line;
      return { ...p, lines: ls, lyricsText: '' };
    }, { history: true });
  };

  const mergeNext = () => {
    const line = lines[sel.li];
    const next = line.syl[sel.si + 1];
    if (!next) return;
    setProject((p) => {
      const ls = p.lines.slice();
      const l = { ...ls[sel.li], syl: ls[sel.li].syl.slice() };
      l.syl.splice(sel.si, 2, { ...syl, t: syl.t + (syl.we ? ' ' : '') + next.t, e: next.e, we: next.we });
      ls[sel.li] = l;
      return { ...p, lines: ls, lyricsText: '' };
    }, { history: true });
  };

  const setSinger = (li, singer) => setProject((p) => {
    const ls = p.lines.slice();
    ls[li] = { ...ls[li], singer };
    return { ...p, lines: ls };
  }, { history: true });

  const splitLineHere = () => {
    if (!sel || sel.si === 0) return;
    setProject((p) => {
      const ls = p.lines.slice();
      const l = ls[sel.li];
      const a = { ...l, syl: l.syl.slice(0, sel.si) };
      a.syl[a.syl.length - 1] = { ...a.syl[a.syl.length - 1], we: true };
      const b = { ...l, id: newId(), syl: l.syl.slice(sel.si) };
      ls.splice(sel.li, 1, a, b);
      return { ...p, lines: ls, lyricsText: '' };
    }, { history: true });
  };

  return (
    <div className="panel-body sync">
      <h3>Sincronía</h3>
      <div className="box">
        <div className="row-between">
          <strong>1. Automática con IA</strong>
          <span className="muted small">{synced}/{lines.length} líneas</span>
        </div>
        <p className="muted small">Escucha la voz separada y ubica cada palabra de tu letra. Luego revisas y corriges.</p>
        <button className="primary" disabled={!!job || !lines.length} onClick={autoSync}>Sincronizar automáticamente</button>
        {lastAlign && (
          <p className="small">La IA reconoció {lastAlign.matched} de {lastAlign.total} palabras; las demás se estimaron.
            Revisa sobre todo las líneas marcadas con ⚠.</p>
        )}
      </div>

      <div className="box">
        <strong>2. Tap con teclado</strong>
        <p className="muted small">
          Mantén pulsada la <b>barra espaciadora</b> (o J) mientras suena cada sílaba y suéltala al terminar.
          Un toque corto marca solo el inicio. <b>Esc</b> para parar.
        </p>
        <div className="row-between">
          <label className="inline">Velocidad
            <select value={speed} onChange={(e) => setSpeed(parseFloat(e.target.value))}>
              {[0.5, 0.6, 0.75, 1].map((r) => <option key={r} value={r}>{r}x</option>)}
            </select>
          </label>
          <label className="inline" title="Compensa el tiempo de reacción">Adelantar
            <input type="number" style={{ width: 60 }} value={offset} step="10" onChange={(e) => setOffset(parseInt(e.target.value, 10) || 0)} /> ms
          </label>
        </div>
        {tap
          ? <button className="danger" onClick={stopTap}>Parar tap (Esc)</button>
          : <button disabled={!lines.length} onClick={() => { setListen('original'); startTap(); }}>Tap desde la línea {(selected?.li ?? 0) + 1}</button>}
      </div>

      {sel && (
        <div className="box inspector">
          <strong>Sílaba seleccionada: “{syl.t}”</strong>
          <div className="grid2">
            <label>Inicio (s)
              <input type="number" step="0.01" value={syl.s ?? ''} onChange={(e) => editSyl({ s: parseFloat(e.target.value) })} />
            </label>
            <label>Fin (s)
              <input type="number" step="0.01" value={syl.e ?? ''} onChange={(e) => editSyl({ e: parseFloat(e.target.value) })} />
            </label>
          </div>
          <div className="btns">
            <button onClick={splitSyl}>Dividir sílaba</button>
            <button onClick={mergeNext} disabled={sel.si >= lines[sel.li].syl.length - 1}>Unir con la siguiente</button>
            <button onClick={splitLineHere} disabled={sel.si === 0}>Partir línea aquí</button>
          </div>
        </div>
      )}

      <div className="lines" ref={listRef}>
        {lines.map((l, li) => {
          const ok = isLineSynced(l);
          const cur = (tap && tap.li === li) || (!tap && selected?.li === li);
          return (
            <div key={l.id} className={`line ${cur ? 'current' : ''}`}
              onClick={() => { setSelected({ li, si: 0 }); const s = lineStart(l); if (s != null) player.seek(Math.max(0, s - 0.3)); }}>
              <span className={`status ${ok ? 'ok' : 'warn'}`}>{ok ? '✓' : '⚠'}</span>
              <span className="num">{li + 1}</span>
              <span className="words">
                {l.syl.map((s, si) => (
                  <span key={si} className={`syl ${tap && tap.li === li && tap.si === si ? 'next' : ''} ${selected?.li === li && selected?.si === si ? 'sel' : ''} ${s.we ? 'we' : ''}`}
                    onClick={(e) => { e.stopPropagation(); setSelected({ li, si }); if (s.s != null) player.seek(s.s); }}>{s.t}</span>
                ))}
              </span>
              <span className="when">{fmtTime(lineStart(l))}</span>
              <select className="singer" value={l.singer || 0} title="Cantante (dueto)" onClick={(e) => e.stopPropagation()}
                onChange={(e) => setSinger(li, parseInt(e.target.value, 10))}>
                <option value={0}>Voz 1</option>
                <option value={1}>Voz 2</option>
                <option value={2}>Ambos</option>
              </select>
              <button className="ghost tiny" title="Tap solo esta línea" onClick={(e) => { e.stopPropagation(); setListen('original'); startTap(li); }}>Tap</button>
            </div>
          );
        })}
      </div>
    </div>
  );
}
