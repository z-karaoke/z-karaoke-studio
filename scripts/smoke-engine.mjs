// Prueba el motor empaquetado: separacion (descarga el modelo) y transcripcion (descarga Whisper base).
import { execFileSync, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import ffmpeg from 'ffmpeg-static';

const root = path.resolve(import.meta.dirname, '..');
const exe = process.platform === 'win32'
  ? path.join(root, 'engine', 'dist', 'zk_engine', 'zk_engine.exe')
  : (process.env.ZK_ENGINE || 'python3');
const pre = process.platform === 'win32' ? [] : [path.join(root, 'engine', 'zk_engine.py')];
const work = fs.mkdtempSync(path.join(os.tmpdir(), 'zk-eng-'));
const wav = path.join(work, 'mix.wav');
execFileSync(ffmpeg, ['-v', 'error', '-y', '-f', 'lavfi', '-i', 'sine=f=220:d=12', '-f', 'lavfi', '-i', 'sine=f=330:d=12',
  '-filter_complex', 'amix=inputs=2,aformat=channel_layouts=stereo', wav]);
const run = (args) => {
  const r = spawnSync(exe, [...pre, ...args, '--ffmpeg', ffmpeg, '--models-dir', path.join(work, 'models')], { encoding: 'utf8' });
  const lines = r.stdout.trim().split('\n').filter(Boolean).map((l) => JSON.parse(l));
  const last = lines.at(-1);
  console.log(args[0], JSON.stringify(last).slice(0, 300));
  if (!last || last.type !== 'result') throw new Error(`${args[0]} fallo: ${r.stderr.slice(-1500)}`);
  return last;
};
const sep = run(['separate', '--input', wav, '--outdir', path.join(work, 'stems')]);
if (!fs.existsSync(sep.vocals) || !fs.existsSync(sep.instrumental)) throw new Error('faltan stems');
run(['transcribe', '--audio', sep.vocals, '--lang', 'es', '--model', 'base']);
console.log('OK motor');
