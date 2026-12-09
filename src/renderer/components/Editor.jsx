import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Player, computePeaks } from '../player.js';
import { mediaUrl, fmtTime, runJob } from '../lib.js';
import Preview from './Preview.jsx';
import Timeline from './Timeline.jsx';
import MediaPanel from './MediaPanel.jsx';
import LyricsPanel from './LyricsPanel.jsx';
import SyncPanel from './SyncPanel.jsx';
import StylePanel from './StylePanel.jsx';
import ExportPanel from './ExportPanel.jsx';

const TABS = [
  ['archivos', '1 · Archivos'],
  ['letra', '2 · Letra'],
  ['sincronia', '3 · Sincronía'],
  ['estilo', '4 · Estilo'],
  ['exportar', '5 · Exportar'],
];

export default function Editor({ dir, initial, onClose }) {
  const [project, setProjectRaw] = useState(initial);
  const [tab, setTab] = useState(initial.lines.length ? 'sincronia' : 'archivos');
  const [previewFmt, setPreviewFmt] = useState('1080h');
  const [listen, setListen] = useState('original');
  const [selected, setSelected] = useState(null); // {li, si}
  const [job, setJob] = useState(null);
  const [peaks, setPeaks] = useState(null);
  const [saved, setSaved] = useState(true);
  const [tap, setTap] = useState(null); // estado del modo tap
  const [, force] = useState(0);
  const player = useMemo(() => new Player(), []);
  const past = useRef([]);
  const future = useRef([]);
  const projectRef = useRef(project);
  projectRef.current = project;

  // ---------------------------------------------------------- estado + historial
  const setProject = useCallback((fn, { history = false } = {}) => {
    setProjectRaw((p) => {
      const next = typeof fn === 'function' ? fn(p) : fn;
      if (next === p) return p;
      if (history) {
        past.current.push(p.lines);
        if (past.current.length > 200) past.current.shift();
        future.current = [];
      }
      return next;
    });
    setSaved(false);
  }, []);

  const undo = useCallback(() => {
    const prev = past.current.pop();
    if (!prev) return;
    setProjectRaw((p) => { future.current.push(p.lines); return { ...p, lines: prev }; });
    setSaved(false);
  }, []);
  const redo = useCallback(() => {
    const nxt = future.current.pop();
    if (!nxt) return;
    setProjectRaw((p) => { past.current.push(p.lines); return { ...p, lines: nxt }; });
    setSaved(false);
  }, []);

  // autoguardado
  useEffect(() => {
    if (saved) return undefined;
    const t = setTimeout(async () => {
      await window.zk.saveProject(dir, projectRef.current);
      setSaved(true);
    }, 1200);
    return () => clearTimeout(t);
  }, [project, saved, dir]);

  // ---------------------------------------------------------- audio
  const sources = {
    original: project.media.original,
    instrumental: project.media.instrumental || project.stems.instrumental,
    vocals: project.stems.vocals,
  };
  const listenPath = sources[listen] || sources.original || sources.instrumental;
  useEffect(() => { player.setSource(listenPath ? mediaUrl(listenPath) : null); }, [listenPath, player]);
  useEffect(() => player.subscribe(() => force((n) => n + 1)), [player]);

  const wavePath = project.stems.vocals || project.media.original;
  useEffect(() => {
    let alive = true;
    setPeaks(null);
    if (wavePath) computePeaks(mediaUrl(wavePath)).then((p) => alive && setPeaks(p)).catch(() => {});
    return () => { alive = false; };
  }, [wavePath]);

  // ---------------------------------------------------------- trabajos del motor
  const startJob = useCallback(async (label, start) => {
    if (job) return null;
    const { jobId, promise } = runJob(start, (value, msg) => setJob((j) => j && { ...j, value, msg }));
    setJob({ jobId, label, value: 0, msg: 'Iniciando...' });
    try {
      return await promise;
    } catch (e) {
      if (e.message !== 'Cancelado') alert(`${label}: ${e.message}`);
      return null;
    } finally {
      setJob(null);
    }
  }, [job]);

  // ---------------------------------------------------------- atajos de teclado
  useEffect(() => {
    const onKey = (e) => {
      const typing = ['INPUT', 'TEXTAREA', 'SELECT'].includes(e.target.tagName);
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z' && !typing) { e.preventDefault(); if (e.shiftKey) redo(); else undo(); return; }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y' && !typing) { e.preventDefault(); redo(); return; }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
        e.preventDefault();
        window.zk.saveProject(dir, projectRef.current).then(() => setSaved(true));
        return;
      }
      if (tap || typing) return;
      if (e.code === 'Space') { e.preventDefault(); player.toggle(); }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [undo, redo, dir, player, tap]);

  const ctx = {
    dir, project, setProject, player, selected, setSelected, startJob, job, tap, setTap, listen, setListen,
    previewFmt, setPreviewFmt, setTab,
  };

  const t = player.time;
  return (
    <div className="editor">
      <header className="topbar">
        <button className="ghost" onClick={async () => { player.pause(); await window.zk.saveProject(dir, projectRef.current); onClose(); }}>← Proyectos</button>
        <div className="title">
          <strong>{project.title}</strong>
          {project.artist && <span> · Al estilo de {project.artist}</span>}
        </div>
        <nav className="tabs">
          {TABS.map(([k, label]) => (
            <button key={k} className={tab === k ? 'active' : ''} onClick={() => setTab(k)}>{label}</button>
          ))}
        </nav>
        <span className={`save ${saved ? '' : 'dirty'}`}>{saved ? 'Guardado' : 'Guardando...'}</span>
      </header>

      <div className="main">
        <aside className="panel">
          {tab === 'archivos' && <MediaPanel {...ctx} />}
          {tab === 'letra' && <LyricsPanel {...ctx} />}
          {tab === 'sincronia' && <SyncPanel {...ctx} />}
          {tab === 'estilo' && <StylePanel {...ctx} />}
          {tab === 'exportar' && <ExportPanel {...ctx} />}
        </aside>
        <section className="stage">
          <Preview project={project} player={player} fmt={previewFmt} />
          <div className="transport">
            <button className="play" onClick={() => player.toggle()} disabled={!listenPath}>{player.playing ? '❚❚' : '▶'}</button>
            <span className="time">{fmtTime(t, true)} / {fmtTime(player.duration)}</span>
            <label>Escuchar
              <select value={listen} onChange={(e) => setListen(e.target.value)}>
                <option value="original" disabled={!sources.original}>Canción original</option>
                <option value="instrumental" disabled={!sources.instrumental}>Pista instrumental</option>
                <option value="vocals" disabled={!sources.vocals}>Solo voz</option>
              </select>
            </label>
            <label>Velocidad
              <select value={player.rate} onChange={(e) => player.setRate(parseFloat(e.target.value))}>
                {[0.5, 0.6, 0.75, 1].map((r) => <option key={r} value={r}>{r}x</option>)}
              </select>
            </label>
            <div className="fmt-toggle">
              <button className={previewFmt === '1080h' ? 'active' : ''} onClick={() => setPreviewFmt('1080h')}>Horizontal</button>
              <button className={previewFmt === '1080v' ? 'active' : ''} onClick={() => setPreviewFmt('1080v')}>Vertical</button>
            </div>
          </div>
        </section>
      </div>

      <Timeline project={project} setProject={setProject} player={player} peaks={peaks}
        selected={selected} setSelected={setSelected} tap={tap} />

      {job && (
        <div className="jobbar">
          <strong>{job.label}</strong>
          <div className="bar"><div style={{ width: `${Math.round((job.value || 0) * 100)}%` }} /></div>
          <span>{job.msg}</span>
          <button className="ghost" onClick={() => window.zk.cancelJob(job.jobId)}>Cancelar</button>
        </div>
      )}
    </div>
  );
}
