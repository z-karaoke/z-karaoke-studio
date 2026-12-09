import React, { useEffect, useState } from 'react';
import { defaultStyle } from '../../shared/style.js';
import { mediaUrl, assetPath } from '../lib.js';

export function newProject(title, artist, lang) {
  return {
    version: 1,
    title,
    artist,
    lang,
    created: new Date().toISOString(),
    media: { original: null, instrumental: null, background: null, bgType: 'brand', bgStart: 0 },
    stems: { vocals: null, instrumental: null },
    lyricsText: '',
    lines: [],
    style: defaultStyle(),
    export: { fmt: '1080h', audio: 'instrumental', quality: 'normal', encoder: 'x264' },
  };
}

export default function Home({ onOpen }) {
  const [title, setTitle] = useState('');
  const [artist, setArtist] = useState('');
  const [lang, setLang] = useState('es');
  const [recent, setRecent] = useState([]);
  const [busy, setBusy] = useState(false);

  useEffect(() => { window.zk.recentProjects().then(setRecent); }, []);

  const create = async (e) => {
    e.preventDefault();
    if (!title.trim()) return;
    setBusy(true);
    const dir = await window.zk.createProject({ title: title.trim(), artist: artist.trim() });
    const data = newProject(title.trim(), artist.trim(), lang);
    await window.zk.saveProject(dir, data);
    onOpen({ dir, data });
  };

  const openOther = async () => {
    const r = await window.zk.openProject();
    if (r) onOpen(r);
  };

  return (
    <div className="home">
      <div className="home-brand">
        <img src={mediaUrl(assetPath('brand', 'logo-vertical.png'))} alt="Z Karaoke" />
        <h1>Studio</h1>
        <p className="slogan">Despierta tus sentidos…!</p>
      </div>
      <div className="home-cards">
        <form className="card" onSubmit={create}>
          <h2>Nuevo karaoke</h2>
          <label>Nombre de la canción
            <input autoFocus value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Ej.: Te amo y más" />
          </label>
          <label>Artista (aparece como “Al estilo de”)
            <input value={artist} onChange={(e) => setArtist(e.target.value)} placeholder="Ej.: Grupo 5" />
          </label>
          <label>Idioma de la letra
            <select value={lang} onChange={(e) => setLang(e.target.value)}>
              <option value="es">Español</option>
              <option value="en">Inglés</option>
            </select>
          </label>
          <button className="primary" disabled={busy || !title.trim()}>Crear proyecto</button>
        </form>
        <div className="card">
          <h2>Proyectos recientes</h2>
          <div className="recent">
            {recent.length === 0 && <p className="muted">Todavía no hay proyectos.</p>}
            {recent.map((r) => (
              <button key={r.dir} className="recent-item" onClick={async () => onOpen(await window.zk.loadProject(r.dir))}>
                <span>{r.name}</span>
                <small>{new Date(r.mtime).toLocaleString('es-PE')}</small>
              </button>
            ))}
          </div>
          <button onClick={openOther}>Abrir otro proyecto…</button>
        </div>
      </div>
    </div>
  );
}
