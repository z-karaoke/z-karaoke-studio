// Proceso principal de Electron: ventanas, archivos, motor de IA y render con FFmpeg.
const { app, BrowserWindow, ipcMain, dialog, protocol, shell } = require('electron');
const path = require('node:path');
const fs = require('node:fs');
const fsp = require('node:fs/promises');
const { spawn, execFile } = require('node:child_process');
const { Readable } = require('node:stream');

const isDev = !!process.env.ZK_DEV;
const resources = app.isPackaged ? process.resourcesPath : path.join(__dirname, '..');
const assetsDir = path.join(resources, 'assets');

function ffmpegPath() {
  if (process.env.ZK_FFMPEG) return process.env.ZK_FFMPEG;
  return require('ffmpeg-static').replace('app.asar', 'app.asar.unpacked');
}

function engineCommand() {
  if (app.isPackaged) {
    const exe = path.join(resources, 'engine', process.platform === 'win32' ? 'zk_engine.exe' : 'zk_engine');
    return { cmd: exe, pre: [] };
  }
  const py = process.env.ZK_PYTHON || (process.platform === 'win32' ? 'python' : 'python3');
  return { cmd: py, pre: [path.join(__dirname, '..', 'engine', 'zk_engine.py')] };
}

const modelsDir = () => path.join(app.getPath('userData'), 'models');
const projectsRoot = () => path.join(app.getPath('documents'), 'Z Karaoke Studio');

protocol.registerSchemesAsPrivileged([
  { scheme: 'zkmedia', privileges: { stream: true, supportFetchAPI: true, bypassCSP: true, standard: true, secure: true, corsEnabled: true } },
]);

const MIME = {
  '.mp3': 'audio/mpeg', '.wav': 'audio/wav', '.m4a': 'audio/mp4', '.aac': 'audio/aac', '.flac': 'audio/flac',
  '.ogg': 'audio/ogg', '.mp4': 'video/mp4', '.m4v': 'video/mp4', '.mov': 'video/quicktime', '.webm': 'video/webm',
  '.mkv': 'video/x-matroska', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp',
  '.ttf': 'font/ttf',
};

function registerMediaProtocol() {
  // zkmedia://f/<ruta codificada>  con soporte de Range (necesario para adelantar audio/video)
  protocol.handle('zkmedia', async (req) => {
    const url = new URL(req.url);
    const file = decodeURIComponent(url.pathname.slice(1));
    let stat;
    try { stat = await fsp.stat(file); } catch { return new Response('not found', { status: 404 }); }
    const type = MIME[path.extname(file).toLowerCase()] || 'application/octet-stream';
    const range = req.headers.get('range');
    if (range) {
      const m = /bytes=(\d*)-(\d*)/.exec(range);
      let start = m[1] ? parseInt(m[1], 10) : 0;
      let end = m[2] ? parseInt(m[2], 10) : stat.size - 1;
      if (!m[1] && m[2]) { start = stat.size - parseInt(m[2], 10); end = stat.size - 1; }
      end = Math.min(end, stat.size - 1);
      const stream = fs.createReadStream(file, { start, end });
      return new Response(Readable.toWeb(stream), {
        status: 206,
        headers: {
          'Content-Type': type, 'Accept-Ranges': 'bytes', 'Content-Length': String(end - start + 1), 'Access-Control-Allow-Origin': '*',
          'Content-Range': `bytes ${start}-${end}/${stat.size}`,
        },
      });
    }
    return new Response(Readable.toWeb(fs.createReadStream(file)), {
      headers: { 'Content-Type': type, 'Content-Length': String(stat.size), 'Accept-Ranges': 'bytes', 'Access-Control-Allow-Origin': '*' },
    });
  });
}

let win;
function createWindow() {
  win = new BrowserWindow({
    width: 1500, height: 920, minWidth: 1150, minHeight: 720,
    backgroundColor: '#160A2B', title: 'Z Karaoke Studio',
    icon: path.join(assetsDir, 'brand', 'isotipo.png'),
    autoHideMenuBar: true,
    webPreferences: { preload: path.join(__dirname, 'preload.cjs'), contextIsolation: true, sandbox: false },
  });
  if (isDev) win.loadURL('http://localhost:5173');
  else win.loadFile(path.join(__dirname, '..', 'dist', 'index.html'));
}

app.whenReady().then(() => {
  registerMediaProtocol();
  createWindow();
});
app.on('window-all-closed', () => app.quit());

// ------------------------------------------------------------------ utilidades

const send = (ch, data) => { if (win && !win.isDestroyed()) win.webContents.send(ch, data); };
const safeName = (s) => (s || 'Sin titulo').replace(/[<>:"/\\|?*\x00-\x1f]/g, '').trim().slice(0, 80) || 'Sin titulo';

ipcMain.handle('app:info', () => ({
  assetsDir, projectsRoot: projectsRoot(), modelsDir: modelsDir(), version: app.getVersion(), platform: process.platform,
}));

ipcMain.handle('dialog:openFile', async (_e, { title, filters }) => {
  const r = await dialog.showOpenDialog(win, { title, properties: ['openFile'], filters });
  return r.canceled ? null : r.filePaths[0];
});

ipcMain.handle('shell:show', (_e, p) => shell.showItemInFolder(p));
ipcMain.handle('file:writeText', async (_e, { file, text }) => {
  await fsp.mkdir(path.dirname(file), { recursive: true });
  await fsp.writeFile(file, text, 'utf8');
  return true;
});
ipcMain.handle('file:exists', (_e, p) => !!p && fs.existsSync(p));

// ------------------------------------------------------------------ proyectos

ipcMain.handle('project:create', async (_e, { title, artist }) => {
  const base = path.join(projectsRoot(), safeName(`${artist ? artist + ' - ' : ''}${title}`));
  let dir = base;
  for (let i = 2; fs.existsSync(dir); i++) dir = `${base} (${i})`;
  await fsp.mkdir(path.join(dir, 'stems'), { recursive: true });
  await fsp.mkdir(path.join(dir, 'exports'), { recursive: true });
  return dir;
});

ipcMain.handle('project:save', async (_e, { dir, data }) => {
  const file = path.join(dir, 'proyecto.zkp.json');
  const tmp = file + '.tmp';
  await fsp.writeFile(tmp, JSON.stringify(data, null, 1), 'utf8');
  await fsp.rename(tmp, file);
  return file;
});

ipcMain.handle('project:open', async () => {
  const r = await dialog.showOpenDialog(win, {
    title: 'Abrir proyecto', defaultPath: projectsRoot(), properties: ['openFile'],
    filters: [{ name: 'Proyecto Z Karaoke', extensions: ['json'] }],
  });
  if (r.canceled) return null;
  const file = r.filePaths[0];
  return { dir: path.dirname(file), data: JSON.parse(await fsp.readFile(file, 'utf8')) };
});

ipcMain.handle('project:recent', async () => {
  try {
    const root = projectsRoot();
    const names = await fsp.readdir(root);
    const out = [];
    for (const n of names) {
      const f = path.join(root, n, 'proyecto.zkp.json');
      try {
        const st = await fsp.stat(f);
        out.push({ dir: path.join(root, n), name: n, mtime: st.mtimeMs });
      } catch { /* no es proyecto */ }
    }
    return out.sort((a, b) => b.mtime - a.mtime).slice(0, 30);
  } catch { return []; }
});

ipcMain.handle('project:load', async (_e, dir) => {
  const data = JSON.parse(await fsp.readFile(path.join(dir, 'proyecto.zkp.json'), 'utf8'));
  return { dir, data };
});

// ------------------------------------------------------------------ motor de IA

const jobs = new Map();

ipcMain.handle('engine:run', (_e, { jobId, command, args }) => {
  const { cmd, pre } = engineCommand();
  const argv = [...pre, command, '--ffmpeg', ffmpegPath(), '--models-dir', modelsDir()];
  for (const [k, v] of Object.entries(args || {})) {
    if (v === true) argv.push(`--${k}`);
    else if (v !== false && v != null) argv.push(`--${k}`, String(v));
  }
  const child = spawn(cmd, argv, { windowsHide: true, env: { ...process.env, PYTHONIOENCODING: 'utf-8', PYTHONUTF8: '1' } });
  jobs.set(jobId, child);
  let buf = '';
  let errTail = '';
  let gotResult = false;
  child.stdout.on('data', (d) => {
    buf += d.toString('utf8');
    let i;
    while ((i = buf.indexOf('\n')) >= 0) {
      const line = buf.slice(0, i).trim();
      buf = buf.slice(i + 1);
      if (!line) continue;
      try {
        const ev = JSON.parse(line);
        if (ev.type === 'result' || ev.type === 'error') gotResult = true;
        send('job:event', { jobId, ...ev });
      } catch { /* linea no JSON */ }
    }
  });
  child.stderr.on('data', (d) => { errTail = (errTail + d.toString('utf8')).slice(-3000); });
  child.on('error', (err) => {
    gotResult = true;
    send('job:event', { jobId, type: 'error', msg: `No se pudo iniciar el motor de IA: ${err.message}` });
  });
  child.on('close', (code) => {
    jobs.delete(jobId);
    if (!gotResult) {
      send('job:event', { jobId, type: 'error', msg: code === null ? 'Cancelado' : `El motor termino con error (${code}). ${errTail.slice(-600)}` });
    }
    send('job:event', { jobId, type: 'done' });
  });
  return true;
});

ipcMain.handle('job:cancel', (_e, jobId) => {
  const c = jobs.get(jobId);
  if (c) c.kill();
  return !!c;
});

// ------------------------------------------------------------------ render

function dataUrlToFile(dataUrl, file) {
  const b64 = dataUrl.split(',')[1];
  return fsp.writeFile(file, Buffer.from(b64, 'base64'));
}

function run(cmd, args, opts = {}) {
  return new Promise((resolve) => {
    execFile(cmd, args, { windowsHide: true, maxBuffer: 1 << 24, ...opts }, (err, stdout, stderr) => resolve({ err, stdout, stderr }));
  });
}

let qsvCache = null;
ipcMain.handle('render:detectQsv', async () => {
  if (qsvCache !== null) return qsvCache;
  const r = await run(ffmpegPath(), ['-hide_banner', '-v', 'error', '-f', 'lavfi', '-i', 'color=c=black:s=640x360:d=0.2',
    '-c:v', 'h264_qsv', '-f', 'null', '-']);
  qsvCache = !r.err;
  return qsvCache;
});

ipcMain.handle('render:start', async (_e, spec) => {
  const { jobId, dir, fmt, W, H, ass, coverPng, coverDuration, bgPng, logoPng, logoRect, bg, audioPath, duration,
    encoder, quality, outName } = spec;
  const work = path.join(dir, 'exports', `.render-${Date.now()}`);
  await fsp.mkdir(path.join(work, 'fonts'), { recursive: true });
  for (const f of await fsp.readdir(path.join(assetsDir, 'fonts'))) {
    if (f.endsWith('.ttf') || f.endsWith('.otf')) await fsp.copyFile(path.join(assetsDir, 'fonts', f), path.join(work, 'fonts', f));
  }
  await fsp.writeFile(path.join(work, 'lyrics.ass'), ass, 'utf8');
  if (coverPng) await dataUrlToFile(coverPng, path.join(work, 'cover.png'));
  if (logoPng) await dataUrlToFile(logoPng, path.join(work, 'logo.png'));
  if (bgPng) await dataUrlToFile(bgPng, path.join(work, 'bg.png'));

  const fps = 30;
  const args = ['-hide_banner', '-y', '-nostats', '-progress', 'pipe:1'];
  const inputs = [];
  // 0: fondo
  if (bg && bg.type === 'video') {
    args.push('-stream_loop', '-1', '-ss', String(bg.start || 0), '-i', bg.path);
  } else if (bg && bg.type === 'image') {
    args.push('-loop', '1', '-framerate', String(fps), '-i', bg.path);
  } else {
    args.push('-loop', '1', '-framerate', String(fps), '-i', 'bg.png');
  }
  inputs.push('bg');
  // 1: audio
  args.push('-i', audioPath);
  let idx = 2;
  let logoIdx = -1;
  let coverIdx = -1;
  if (logoPng) { args.push('-loop', '1', '-framerate', String(fps), '-i', 'logo.png'); logoIdx = idx++; }
  if (coverPng) { args.push('-loop', '1', '-framerate', String(fps), '-t', String(coverDuration), '-i', 'cover.png'); coverIdx = idx++; }

  const dark = bg && bg.type !== 'brand' ? Math.max(0, Math.min(1, 1 - (bg.darken ?? 0.6))) : 1;
  let fc = `[0:v]scale=${W}:${H}:force_original_aspect_ratio=increase,crop=${W}:${H},setsar=1,fps=${fps}`;
  if (dark < 1) fc += `,colorchannelmixer=rr=${dark.toFixed(3)}:gg=${dark.toFixed(3)}:bb=${dark.toFixed(3)}`;
  fc += ',format=yuv420p[b0];';
  let cur = 'b0';
  if (logoIdx >= 0) {
    fc += `[${logoIdx}:v]format=rgba[lg];[${cur}][lg]overlay=${Math.round(logoRect.x)}:${Math.round(logoRect.y)}:shortest=0:eof_action=repeat[b1];`;
    cur = 'b1';
  }
  fc += `[${cur}]subtitles=lyrics.ass:fontsdir=fonts[b2];`;
  cur = 'b2';
  if (coverIdx >= 0) {
    const fo = Math.max(0, coverDuration - 0.5);
    fc += `[${coverIdx}:v]format=rgba,fade=t=out:st=${fo}:d=0.5:alpha=1[cv];[${cur}][cv]overlay=0:0:eof_action=pass[b3];`;
    cur = 'b3';
  }
  fc += `[${cur}]format=yuv420p[vout]`;
  args.push('-filter_complex', fc, '-map', '[vout]', '-map', '1:a', '-t', String(duration));
  if (encoder === 'qsv') {
    args.push('-c:v', 'h264_qsv', '-preset', 'medium', '-global_quality', quality === 'alta' ? '18' : '22', '-look_ahead', '0');
  } else {
    args.push('-c:v', 'libx264', '-preset', quality === 'rapida' ? 'veryfast' : 'medium', '-crf', quality === 'alta' ? '17' : '19',
      '-profile:v', 'high', '-pix_fmt', 'yuv420p');
  }
  args.push('-r', String(fps), '-c:a', 'aac', '-b:a', '320k', '-ar', '48000', '-movflags', '+faststart');
  const out = path.join(dir, 'exports', `${safeName(outName)}.mp4`);
  args.push(out);

  const child = spawn(ffmpegPath(), args, { cwd: work, windowsHide: true });
  jobs.set(jobId, child);
  const t0 = Date.now();
  let errTail = '';
  child.stdout.on('data', (d) => {
    const m = /out_time_us=(\d+)/g;
    let last;
    let r;
    while ((r = m.exec(d.toString()))) last = r[1];
    if (last) {
      const done = parseInt(last, 10) / 1e6;
      const v = Math.min(0.999, done / duration);
      const el = (Date.now() - t0) / 1000;
      const eta = v > 0.01 ? (el / v) * (1 - v) : 0;
      send('job:event', { jobId, type: 'progress', value: v, msg: `Exportando... ${Math.round(v * 100)}%` + (eta ? ` (quedan ~${Math.floor(eta / 60)}:${String(Math.floor(eta % 60)).padStart(2, '0')})` : '') });
    }
  });
  child.stderr.on('data', (d) => { errTail = (errTail + d.toString()).slice(-4000); });
  child.on('error', (err) => send('job:event', { jobId, type: 'error', msg: err.message }));
  child.on('close', async (code) => {
    jobs.delete(jobId);
    if (code === 0) {
      send('job:event', { jobId, type: 'result', file: out, seconds: Math.round((Date.now() - t0) / 1000) });
      await fsp.rm(work, { recursive: true, force: true }).catch(() => {});
    } else {
      send('job:event', { jobId, type: 'error', msg: code === null ? 'Cancelado' : `FFmpeg fallo (${code}): ${errTail.slice(-800)}` });
    }
    send('job:event', { jobId, type: 'done' });
  });
  return { out };
});

module.exports = { ffmpegPath };
