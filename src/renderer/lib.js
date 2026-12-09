// Utilidades del renderer: rutas de medios, fuentes, medicion de texto, imagenes.
import { FONTS } from '../shared/style.js';

export const mediaUrl = (p) => (p ? 'zkmedia://f/' + encodeURIComponent(p) : '');

let info = null;
export async function appInfo() {
  if (!info) info = await window.zk.info();
  return info;
}

const sep = () => (info?.platform === 'win32' ? '\\' : '/');
export const assetPath = (...parts) => [info.assetsDir, ...parts].join(sep());

export async function loadFonts() {
  await appInfo();
  const loads = Object.entries(FONTS).map(async ([family, f]) => {
    const face = new FontFace(family, `url("${mediaUrl(assetPath('fonts', f.file))}")`);
    await face.load();
    document.fonts.add(face);
  });
  await Promise.all(loads);
}

const mctx = document.createElement('canvas').getContext('2d');
const mcache = new Map();
export function measure(text, family, em) {
  const key = family + '|' + text;
  let w1 = mcache.get(key);
  if (w1 === undefined) {
    mctx.font = `100px "${family}"`;
    w1 = mctx.measureText(text).width / 100;
    if (mcache.size > 20000) mcache.clear();
    mcache.set(key, w1);
  }
  return w1 * em;
}

export function loadImage(src) {
  return new Promise((resolve, reject) => {
    const im = new Image();
    im.crossOrigin = 'anonymous';
    im.onload = () => resolve(im);
    im.onerror = reject;
    im.src = src;
  });
}

export const fmtTime = (t, ms = false) => {
  if (t == null || isNaN(t)) return '--:--';
  const m = Math.floor(t / 60);
  const s = t - m * 60;
  return ms ? `${m}:${s.toFixed(2).padStart(5, '0')}` : `${m}:${String(Math.floor(s)).padStart(2, '0')}`;
};

let jobN = 0;
/** Ejecuta un trabajo (motor o render) y devuelve una promesa con el resultado. */
export function runJob(start, onProgress) {
  const jobId = `job${Date.now()}_${jobN++}`;
  return {
    jobId,
    promise: new Promise((resolve, reject) => {
      let result = null;
      let error = null;
      const off = window.zk.onJob((ev) => {
        if (ev.jobId !== jobId) return;
        if (ev.type === 'progress') onProgress?.(ev.value, ev.msg);
        else if (ev.type === 'result') result = ev;
        else if (ev.type === 'error') error = ev;
        else if (ev.type === 'done') {
          off();
          if (result) resolve(result); else reject(new Error(error?.msg || 'Error desconocido'));
        }
      });
      Promise.resolve(start(jobId)).catch((e) => { off(); reject(e); });
    }),
  };
}
