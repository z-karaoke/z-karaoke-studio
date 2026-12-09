import React from 'react';

const AUDIO = [{ name: 'Audio', extensions: ['mp3', 'wav', 'flac', 'm4a', 'aac', 'ogg', 'mp4'] }];
const VIDEO = [{ name: 'Video', extensions: ['mp4', 'mov', 'mkv', 'webm', 'm4v'] }];
const IMAGE = [{ name: 'Imagen', extensions: ['png', 'jpg', 'jpeg', 'webp'] }];

const base = (p) => (p ? p.split(/[\\/]/).pop() : '');

function FileRow({ label, hint, value, onPick, onClear, onDropPath }) {
  return (
    <div className="filerow"
      onDragOver={(e) => e.preventDefault()}
      onDrop={(e) => { e.preventDefault(); const f = e.dataTransfer.files[0]; if (f) onDropPath(window.zk.pathForFile(f)); }}>
      <div className="filerow-head">
        <strong>{label}</strong>
        {hint && <small className="muted">{hint}</small>}
      </div>
      <div className="filerow-body">
        <span className={value ? 'file' : 'muted'}>{value ? base(value) : 'Arrastra un archivo aquí o elige uno'}</span>
        <button onClick={onPick}>Elegir…</button>
        {value && onClear && <button className="ghost" onClick={onClear}>Quitar</button>}
      </div>
    </div>
  );
}

export default function MediaPanel({ dir, project, setProject, startJob, job, setListen }) {
  const m = project.media;
  const setMedia = (patch) => setProject((p) => ({ ...p, media: { ...p.media, ...patch } }));
  const pick = async (filters, title) => window.zk.openFile({ title, filters });

  const separate = async () => {
    const res = await startJob('Separar voz', (jobId) => window.zk.runEngine(jobId, 'separate', {
      input: m.original, outdir: `${dir}${dir.includes('\\') ? '\\' : '/'}stems`,
    }));
    if (res) {
      setProject((p) => ({ ...p, stems: { vocals: res.vocals, instrumental: res.instrumental } }));
      setListen('vocals');
    }
  };

  return (
    <div className="panel-body">
      <h3>Archivos del karaoke</h3>
      <FileRow label="Canción original (con voz)" hint="Se usa para separar la voz y sincronizar"
        value={m.original}
        onPick={async () => { const f = await pick(AUDIO, 'Canción original'); if (f) setMedia({ original: f }); }}
        onDropPath={(f) => setMedia({ original: f })} />
      <FileRow label="Pista instrumental (opcional)" hint="Tu pista. Si no la tienes, se usa la que separa la IA"
        value={m.instrumental}
        onPick={async () => { const f = await pick(AUDIO, 'Pista instrumental'); if (f) setMedia({ instrumental: f }); }}
        onClear={() => setMedia({ instrumental: null })}
        onDropPath={(f) => setMedia({ instrumental: f })} />

      <div className="box">
        <div className="row-between">
          <strong>Separar voz con IA</strong>
          {project.stems.vocals ? <span className="ok">✓ Voz separada</span> : <span className="muted">Pendiente</span>}
        </div>
        <p className="muted small">Saca la voz para guiar la sincronización (y la instrumental, por si no tienes pista).
          Tarda unos minutos en tu PC; puedes seguir trabajando mientras tanto.</p>
        <button className="primary" disabled={!m.original || !!job} onClick={separate}>
          {project.stems.vocals ? 'Volver a separar' : 'Separar voz'}
        </button>
      </div>

      <h3>Fondo del video</h3>
      <div className="seg">
        {[['brand', 'Fondo Z Karaoke'], ['video', 'Video'], ['image', 'Imagen']].map(([k, l]) => (
          <button key={k} className={(m.background ? m.bgType : 'brand') === k ? 'active' : ''}
            onClick={async () => {
              if (k === 'brand') return setMedia({ bgType: 'brand', background: null });
              const f = await pick(k === 'video' ? VIDEO : IMAGE, 'Fondo');
              if (f) setMedia({ bgType: k, background: f });
            }}>{l}</button>
        ))}
      </div>
      {m.background && <p className="file small">{base(m.background)}</p>}
      {m.background && m.bgType === 'video' && (
        <label>Empezar el video en el segundo
          <input type="number" min="0" step="0.5" value={m.bgStart || 0}
            onChange={(e) => setMedia({ bgStart: parseFloat(e.target.value) || 0 })} />
        </label>
      )}
      {m.background && (
        <label>Oscurecer fondo: {Math.round(project.style.background.darken * 100)}%
          <input type="range" min="0" max="0.9" step="0.05" value={project.style.background.darken}
            onChange={(e) => setProject((p) => ({ ...p, style: { ...p.style, background: { darken: parseFloat(e.target.value) } } }))} />
        </label>
      )}
      <p className="muted small">El manual indica oscurecer el video de fondo al 60 % para que la letra se lea bien.</p>
    </div>
  );
}
