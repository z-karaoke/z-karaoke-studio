import React from 'react';
import { defaultStyle, FONTS, BRAND } from '../../shared/style.js';

const SWATCHES = Object.entries(BRAND);

function Color({ label, value, onChange }) {
  return (
    <label className="color">
      <span>{label}</span>
      <input type="color" value={value} onChange={(e) => onChange(e.target.value)} />
      <span className="swatches">
        {SWATCHES.map(([k, c]) => (
          <button key={k} title={k} style={{ background: c }} onClick={(e) => { e.preventDefault(); onChange(c); }} />
        ))}
      </span>
    </label>
  );
}

function Range({ label, value, min, max, step, onChange, fmt = (v) => v }) {
  return (
    <label>{label}: <b>{fmt(value)}</b>
      <input type="range" min={min} max={max} step={step} value={value} onChange={(e) => onChange(parseFloat(e.target.value))} />
    </label>
  );
}

export default function StylePanel({ project, setProject }) {
  const st = project.style;
  const set = (patch) => setProject((p) => ({ ...p, style: { ...p.style, ...patch } }));
  const setIn = (k, patch) => setProject((p) => ({ ...p, style: { ...p.style, [k]: { ...p.style[k], ...patch } } }));
  const setSingerColor = (i, c) => {
    const arr = st.singerColors.slice();
    arr[i] = c;
    set(i === 0 ? { singerColors: arr, sung: c } : { singerColors: arr });
  };

  return (
    <div className="panel-body style">
      <div className="row-between">
        <h3>Estilo</h3>
        <button onClick={() => { if (confirm('¿Volver al estilo Z Karaoke del manual?')) set({ ...defaultStyle(), background: st.background }); }}>
          Restaurar estilo Z Karaoke
        </button>
      </div>

      <h4>Letra</h4>
      <label>Tipografía
        <select value={st.font} onChange={(e) => set({ font: e.target.value })}>
          {Object.keys(FONTS).map((f) => <option key={f} value={f} style={{ fontFamily: f }}>{f}</option>)}
        </select>
      </label>
      <label className="check"><input type="checkbox" checked={st.uppercase} onChange={(e) => set({ uppercase: e.target.checked })} /> Todo en MAYÚSCULAS</label>
      <Range label="Tamaño (horizontal)" value={st.sizeH} min={36} max={110} step={1} onChange={(v) => set({ sizeH: v })} />
      <Range label="Tamaño (vertical)" value={st.sizeV} min={36} max={120} step={1} onChange={(v) => set({ sizeV: v })} />
      <Color label="Por cantar" value={st.unsung} onChange={(c) => set({ unsung: c })} />
      <Color label="Cantado (voz 1)" value={st.singerColors[0]} onChange={(c) => setSingerColor(0, c)} />
      <Color label="Cantado (voz 2)" value={st.singerColors[1]} onChange={(c) => setSingerColor(1, c)} />
      <Color label="Cantado (ambos)" value={st.singerColors[2]} onChange={(c) => setSingerColor(2, c)} />
      <Color label="Contorno" value={st.outline} onChange={(c) => set({ outline: c })} />
      <Range label="Grosor del contorno" value={st.outlineWidth} min={0} max={16} step={0.5} onChange={(v) => set({ outlineWidth: v })} />
      <Range label="Altura de la letra (horizontal)" value={st.anchorH} min={0.35} max={0.88} step={0.01} onChange={(v) => set({ anchorH: v })} fmt={(v) => `${Math.round(v * 100)}%`} />
      <Range label="Altura de la letra (vertical)" value={st.anchorV} min={0.3} max={0.85} step={0.01} onChange={(v) => set({ anchorV: v })} fmt={(v) => `${Math.round(v * 100)}%`} />
      <Range label="Separación entre líneas" value={st.lineSpacing} min={1} max={2} step={0.05} onChange={(v) => set({ lineSpacing: v })} />
      <Range label="Aparece antes de cantarse" value={st.lead} min={0.5} max={4} step={0.1} onChange={(v) => set({ lead: v })} fmt={(v) => `${v.toFixed(1)} s`} />
      <label className="check"><input type="checkbox" checked={st.countdown} onChange={(e) => set({ countdown: e.target.checked })} /> Cuenta regresiva (3 puntos) tras silencios largos</label>
      <Range label="Silencio que activa la cuenta" value={st.countdownGap} min={2} max={12} step={0.5} onChange={(v) => set({ countdownGap: v })} fmt={(v) => `${v} s`} />

      <h4>Logo</h4>
      <label className="check"><input type="checkbox" checked={st.logo.enabled} onChange={(e) => setIn('logo', { enabled: e.target.checked })} /> Mostrar logo arriba a la derecha</label>
      <div className="seg">
        <button className={st.logo.variant === 'vertical' ? 'active' : ''} onClick={() => setIn('logo', { variant: 'vertical' })}>Logo completo</button>
        <button className={st.logo.variant === 'isotipo' ? 'active' : ''} onClick={() => setIn('logo', { variant: 'isotipo' })}>Solo isotipo</button>
      </div>
      <Range label="Tamaño del logo" value={st.logo.size} min={0.06} max={0.3} step={0.01} onChange={(v) => setIn('logo', { size: v })} fmt={(v) => `${Math.round(v * 100)}%`} />

      <h4>Portada</h4>
      <label className="check"><input type="checkbox" checked={st.cover.enabled} onChange={(e) => setIn('cover', { enabled: e.target.checked })} /> Portada al inicio (manual pág. 37)</label>
      <Range label="Duración" value={st.cover.duration} min={2} max={10} step={0.5} onChange={(v) => setIn('cover', { duration: v })} fmt={(v) => `${v} s`} />
      <p className="muted small">La portada usa el nombre de la canción y el artista del proyecto.</p>
    </div>
  );
}
