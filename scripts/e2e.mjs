// Prueba de punta a punta en Linux con Xvfb: abre la app, separa voz, aplica letra, tap, exporta.
import { _electron as electron } from 'playwright-core';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';

const root = path.resolve(import.meta.dirname, '..');
const out = process.env.E2E_OUT || '/tmp/e2e';
const audio = process.env.E2E_AUDIO;
const docs = path.join(process.env.E2E_DOCS || os.homedir(), 'Z Karaoke Studio');
const pdir = path.join(docs, 'Prueba - Cancion de prueba');
fs.rmSync(pdir, { recursive: true, force: true });
fs.mkdirSync(path.join(pdir, 'stems'), { recursive: true });
fs.mkdirSync(path.join(pdir, 'exports'), { recursive: true });
const { defaultStyle } = await import('../src/shared/style.js');
fs.writeFileSync(path.join(pdir, 'proyecto.zkp.json'), JSON.stringify({
  version: 1, title: 'Canción de prueba', artist: 'Prueba', lang: 'es',
  media: { original: audio, instrumental: null, background: null, bgType: 'brand', bgStart: 0 },
  stems: { vocals: null, instrumental: null }, lyricsText: '', lines: [], style: defaultStyle(),
  export: { fmt: '1080h', audio: 'instrumental', quality: 'rapida', encoder: 'x264' },
}));

const app = await electron.launch({
  args: [root, '--no-sandbox'],
  env: { ...process.env, ZK_PYTHON: process.env.ZK_PYTHON || 'python3' },
});
const win = await app.firstWindow();
win.on('console', (m) => console.log('[renderer]', m.type(), m.text()));
win.on('pageerror', (e) => console.log('[pageerror]', e.message));
win.on('dialog', (d) => { console.log('[dialog]', d.message()); d.accept(); });
await win.setViewportSize?.({ width: 1500, height: 920 });
await win.waitForSelector('.home');
await win.screenshot({ path: `${out}/01-home.png` });
await win.click('text=Prueba - Cancion de prueba');
await win.waitForSelector('.editor');
await win.screenshot({ path: `${out}/02-editor.png` });

// separar voz
await win.click('button:has-text("Separar voz")');
await win.waitForSelector('.jobbar', { timeout: 20000 });
await win.screenshot({ path: `${out}/03-separando.png` });
await win.waitForSelector('text=✓ Voz separada', { timeout: 600000 });
console.log('separacion ok');

// letra
await win.click('.tabs button:has-text("Letra")');
await win.fill('textarea', 'Aquí va la letra del tema\nCanta fuerte, esta noche es tuya\nDespierta tus sentidos\nque la noche es tuya mi amor');
await win.click('button:has-text("Aplicar letra")');
await win.screenshot({ path: `${out}/04-letra.png` });

// sincronia por tap a 1x
await win.click('.tabs button:has-text("Sincronía")');
await win.click('button:has-text("Tap desde la línea")');
await win.waitForTimeout(1600);
const nSyl = await win.evaluate(() => document.querySelectorAll('.line .syl').length);
console.log('silabas', nSyl);
for (let i = 0; i < nSyl; i++) {
  await win.keyboard.down('Space');
  await win.waitForTimeout(260);
  await win.keyboard.up('Space');
  await win.waitForTimeout(i % 6 === 5 ? 500 : 90);
}
await win.waitForTimeout(500);
await win.screenshot({ path: `${out}/05-tap.png` });
const synced = await win.locator('.line .status.ok').count();
console.log('lineas sincronizadas', synced);

// vista previa a mitad de la primera linea
await win.click('.line >> nth=1');
await win.waitForTimeout(800);
await win.screenshot({ path: `${out}/06-preview.png` });
await win.click('.fmt-toggle button:has-text("Vertical")');
await win.waitForTimeout(800);
await win.screenshot({ path: `${out}/07-preview-v.png` });

// estilo
await win.click('.tabs button:has-text("Estilo")');
await win.screenshot({ path: `${out}/08-estilo.png` });

// exportar H + V
await win.click('.tabs button:has-text("Exportar")');
await win.locator('label.check', { hasText: '1080p vertical' }).locator('input').check();
await win.screenshot({ path: `${out}/085-export-panel.png` });
await win.click('button:has-text("Exportar 2 videos")');
await win.waitForFunction(() => document.querySelectorAll('.qitem.listo, .qitem.error').length === 2, null, { timeout: 900000 });
await win.screenshot({ path: `${out}/09-export.png` });
const msgs = await win.evaluate(() => [...document.querySelectorAll('.qitem')].map((e) => e.innerText));
console.log(msgs.join('\n---\n'));
const proj = JSON.parse(fs.readFileSync(path.join(pdir, 'proyecto.zkp.json'), 'utf8'));
console.log('exports', fs.readdirSync(path.join(pdir, 'exports')));
fs.writeFileSync(`${out}/proyecto.json`, JSON.stringify(proj, null, 1));
await app.close();
