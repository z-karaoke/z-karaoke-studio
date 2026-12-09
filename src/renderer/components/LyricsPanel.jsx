import React, { useState } from 'react';
import { parseLyrics, linesToText } from '../../shared/syllables.js';

/** Conserva los tiempos de las lineas que no cambiaron. */
function mergeTimes(oldLines, newLines) {
  const key = (l) => l.syl.map((s) => s.t + (s.we ? '_' : '')).join('|').toLowerCase();
  const pool = new Map();
  oldLines.forEach((l) => {
    const k = key(l);
    if (!pool.has(k)) pool.set(k, []);
    pool.get(k).push(l);
  });
  return newLines.map((l) => {
    const cands = pool.get(key(l));
    if (cands && cands.length) {
      const old = cands.shift();
      return { ...l, id: old.id, singer: old.singer, syl: l.syl.map((s, i) => ({ ...s, s: old.syl[i].s, e: old.syl[i].e })) };
    }
    return l;
  });
}

export default function LyricsPanel({ project, setProject, startJob, job, setTab }) {
  const [text, setText] = useState(project.lyricsText || linesToText(project.lines, project.lang));
  const dirty = text !== (project.lyricsText || '');

  const apply = () => {
    const parsed = parseLyrics(text, project.lang);
    setProject((p) => ({ ...p, lyricsText: text, lines: mergeTimes(p.lines, parsed) }), { history: true });
  };

  const transcribe = async () => {
    const audio = project.stems.vocals || project.media.original;
    if (!audio) return alert('Primero carga la canción original en "Archivos".');
    const res = await startJob('Transcribir letra', (jobId) => window.zk.runEngine(jobId, 'transcribe', {
      audio, lang: project.lang,
    }));
    if (res) {
      const t = res.lines.join('\n');
      if (!text.trim() || confirm('¿Reemplazar la letra actual por la transcripción?')) setText(t);
      else setText(text + '\n\n' + t);
    }
  };

  return (
    <div className="panel-body lyrics">
      <h3>Letra</h3>
      <div className="row-between">
        <label className="inline">Idioma
          <select value={project.lang} onChange={(e) => setProject((p) => ({ ...p, lang: e.target.value }))}>
            <option value="es">Español</option>
            <option value="en">Inglés</option>
          </select>
        </label>
        <button disabled={!!job} onClick={transcribe}>Transcribir con IA</button>
      </div>
      <textarea value={text} onChange={(e) => setText(e.target.value)} spellCheck={false}
        placeholder={'Pega aquí la letra.\nCada renglón será una línea en pantalla.'} />
      <p className="muted small">
        Cada renglón es una línea en pantalla. El silabeo es automático; para corregirlo escribe la palabra con barras
        (<code>co/ra/zón</code>) o con <code>~</code> delante para no dividirla (<code>~amor</code>). Las líneas que no cambies
        conservan su sincronía.
      </p>
      <div className="row-between">
        <span className="muted small">{project.lines.length} líneas aplicadas</span>
        <button className="primary" onClick={apply} disabled={!text.trim()}>{dirty ? 'Aplicar letra' : 'Volver a aplicar'}</button>
      </div>
      {project.lines.length > 0 && (
        <>
          <h4>Así quedó el silabeo</h4>
          <div className="syl-preview">
            {project.lines.map((l, i) => (
              <div key={l.id}><span className="muted">{i + 1}.</span> {l.syl.map((s, k) => (
                <span key={k} className={`chip ${s.we ? "we" : ""}`}>{s.t}</span>
              ))}</div>
            ))}
          </div>
          <button onClick={() => setTab('sincronia')}>Ir a Sincronía →</button>
        </>
      )}
    </div>
  );
}
