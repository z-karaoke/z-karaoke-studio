import React, { useEffect, useState } from 'react';
import { FORMATS } from '../../shared/style.js';
import { computeLayout } from '../../shared/layout.js';
import { buildAss } from '../../shared/ass.js';
import { drawCover, drawStageBackground, logoRect } from '../../shared/draw.js';
import { isLineSynced } from '../../shared/syllables.js';
import { measure, mediaUrl, assetPath, loadImage, runJob } from '../lib.js';

const SUFFIX = { '1080h': '1080p', '1080v': 'Vertical 1080p', '1440h': '2K', '2160h': '4K', '2160v': 'Vertical 4K' };

function audioDuration(path) {
  return new Promise((resolve, reject) => {
    const a = new Audio();
    a.preload = 'metadata';
    a.onloadedmetadata = () => resolve(a.duration);
    a.onerror = () => reject(new Error('No se pudo leer el audio'));
    a.src = mediaUrl(path);
  });
}

function canvasPng(W, H, fn) {
  const c = document.createElement('canvas');
  c.width = W; c.height = H;
  fn(c.getContext('2d'));
  return c.toDataURL('image/png');
}

export default function ExportPanel({ dir, project, setProject, job }) {
  const ex = project.export;
  const [formats, setFormats] = useState(new Set([ex.fmt || '1080h']));
  const [qsv, setQsv] = useState(null);
  const [queue, setQueue] = useState([]); // {fmt, status, value, msg, file}
  const [running, setRunning] = useState(false);
  const setEx = (patch) => setProject((p) => ({ ...p, export: { ...p.export, ...patch } }));

  useEffect(() => { window.zk.detectQsv().then(setQsv); }, []);

  const audioOptions = [
    ['instrumental', 'Mi pista instrumental', project.media.instrumental],
    ['separada', 'Instrumental separada por la IA', project.stems.instrumental],
    ['original', 'Canción original (con voz)', project.media.original],
  ];
  const audioPath = (audioOptions.find(([k]) => k === ex.audio) || [])[2]
    || project.media.instrumental || project.stems.instrumental;

  const unsynced = project.lines.map((l, i) => (isLineSynced(l) ? null : i + 1)).filter(Boolean);

  const exportAll = async () => {
    if (!audioPath) return alert('Falta el audio para el video. Carga tu pista o separa la voz en "Archivos".');
    if (!project.lines.length) return alert('No hay letra sincronizada.');
    if (unsynced.length && !confirm(`Hay ${unsynced.length} línea(s) sin sincronizar (${unsynced.slice(0, 10).join(', ')}). No aparecerán en el video. ¿Exportar igual?`)) return;
    const list = [...formats];
    setQueue(list.map((fmt) => ({ fmt, status: 'pendiente', value: 0, msg: '' })));
    setRunning(true);
    const duration = await audioDuration(audioPath);
    const st = project.style;
    const logo = st.logo.enabled ? await loadImage(mediaUrl(assetPath('brand', st.logo.variant === 'isotipo' ? 'isotipo.png' : 'logo-vertical.png'))) : null;
    const coverLogo = await loadImage(mediaUrl(assetPath('brand', 'logo-vertical.png')));
    for (let i = 0; i < list.length; i++) {
      const fmt = list[i];
      const { w: W, h: H } = FORMATS[fmt];
      const upd = (patch) => setQueue((q) => q.map((x, k) => (k === i ? { ...x, ...patch } : x)));
      upd({ status: 'preparando' });
      const layout = computeLayout(project, fmt, measure);
      const ass = buildAss(layout, st, project.title);
      const coverPng = st.cover.enabled
        ? canvasPng(W, H, (ctx) => drawCover(ctx, W, H, { title: project.title, artist: project.artist, logo: coverLogo }))
        : null;
      let logoPng = null;
      let lr = null;
      if (logo) {
        lr = logoRect(W, H, logo, st);
        const w = Math.round(lr.w);
        const h = Math.round(lr.h);
        logoPng = canvasPng(w, h, (ctx) => ctx.drawImage(logo, 0, 0, w, h));
      }
      const bgType = project.media.background ? project.media.bgType : 'brand';
      const bgPng = bgType === 'brand' ? canvasPng(W, H, (ctx) => drawStageBackground(ctx, W, H)) : null;
      const outName = `${project.artist ? project.artist + ' - ' : ''}${project.title} (Karaoke ${SUFFIX[fmt]})`;
      const { promise } = runJob((jobId) => window.zk.render({
        jobId, dir, fmt, W, H, ass, coverPng, coverDuration: st.cover.duration, bgPng, logoPng, logoRect: lr,
        bg: { type: bgType, path: project.media.background, start: project.media.bgStart || 0, darken: st.background.darken },
        audioPath, duration, encoder: ex.encoder === 'qsv' && qsv ? 'qsv' : 'x264', quality: ex.quality, outName,
      }), (value, msg) => upd({ status: 'exportando', value, msg }));
      try {
        const res = await promise;
        upd({ status: 'listo', value: 1, msg: `Listo en ${Math.floor(res.seconds / 60)} min ${res.seconds % 60} s`, file: res.file });
      } catch (e) {
        upd({ status: 'error', msg: e.message });
      }
    }
    setRunning(false);
  };

  return (
    <div className="panel-body export">
      <h3>Exportar video MP4</h3>
      <h4>Formatos</h4>
      {Object.entries(FORMATS).map(([k, f]) => (
        <label key={k} className="check">
          <input type="checkbox" checked={formats.has(k)} onChange={(e) => {
            const n = new Set(formats);
            if (e.target.checked) n.add(k); else n.delete(k);
            setFormats(n);
          }} /> {f.label}
        </label>
      ))}
      <h4>Audio del video</h4>
      {audioOptions.map(([k, label, p]) => (
        <label key={k} className="check">
          <input type="radio" name="audio" checked={ex.audio === k} disabled={!p} onChange={() => setEx({ audio: k })} /> {label}
          {!p && <small className="muted"> (no disponible)</small>}
        </label>
      ))}
      <h4>Calidad</h4>
      <div className="seg">
        {[['rapida', 'Rápida'], ['normal', 'Normal'], ['alta', 'Alta']].map(([k, l]) => (
          <button key={k} className={ex.quality === k ? 'active' : ''} onClick={() => setEx({ quality: k })}>{l}</button>
        ))}
      </div>
      <label className="check">
        <input type="checkbox" disabled={!qsv} checked={ex.encoder === 'qsv' && !!qsv} onChange={(e) => setEx({ encoder: e.target.checked ? 'qsv' : 'x264' })} />
        Usar Intel Quick Sync (más rápido)
        <small className="muted"> {qsv === null ? '(comprobando...)' : qsv ? '(disponible)' : '(no disponible: activa los gráficos Intel en la BIOS)'}</small>
      </label>
      {unsynced.length > 0 && <p className="warn small">⚠ {unsynced.length} línea(s) sin sincronizar: {unsynced.slice(0, 12).join(', ')}</p>}
      <button className="primary big" disabled={running || !!job || formats.size === 0} onClick={exportAll}>
        {running ? 'Exportando...' : `Exportar ${formats.size} video${formats.size === 1 ? '' : 's'}`}
      </button>
      <p className="muted small">Los videos se guardan en la carpeta “exports” del proyecto.</p>
      <div className="queue">
        {queue.map((q) => (
          <div key={q.fmt} className={`qitem ${q.status}`}>
            <div className="row-between"><strong>{FORMATS[q.fmt].label}</strong><span>{q.status}</span></div>
            <div className="bar"><div style={{ width: `${Math.round(q.value * 100)}%` }} /></div>
            <small>{q.msg}</small>
            {q.file && <button className="ghost" onClick={() => window.zk.showInFolder(q.file)}>Mostrar en la carpeta</button>}
          </div>
        ))}
      </div>
    </div>
  );
}
