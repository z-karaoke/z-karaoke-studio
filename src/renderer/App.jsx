import React, { useEffect, useState } from 'react';
import { loadFonts, appInfo } from './lib.js';
import Home from './components/Home.jsx';
import Editor from './components/Editor.jsx';

export default function App() {
  const [ready, setReady] = useState(false);
  const [error, setError] = useState(null);
  const [open, setOpen] = useState(null); // { dir, data }

  useEffect(() => {
    appInfo().then(loadFonts).then(() => setReady(true)).catch((e) => setError(String(e)));
  }, []);

  if (error) return <div className="splash">No se pudieron cargar las fuentes: {error}</div>;
  if (!ready) return <div className="splash">Cargando Z Karaoke Studio...</div>;
  if (!open) return <Home onOpen={setOpen} />;
  return <Editor key={open.dir} dir={open.dir} initial={open.data} onClose={() => setOpen(null)} />;
}
