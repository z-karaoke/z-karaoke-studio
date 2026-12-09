// Dibujo en canvas: fondo de marca, portada (Manual pag. 37), logo, letra y cuenta regresiva.
// Se usa para la vista previa y para generar las imagenes PNG del render.
import { BRAND } from './style.js';
import { filledWidth } from './layout.js';

const font = (px, family) => `${px}px "${family}"`;

function fitText(ctx, text, family, maxPx, maxW) {
  let px = maxPx;
  ctx.font = font(px, family);
  const w = ctx.measureText(text).width;
  if (w > maxW) px = Math.max(10, Math.floor((px * maxW) / w));
  return px;
}

function outlinedText(ctx, text, x, y, px, family, fill, stroke, strokeW) {
  ctx.font = font(px, family);
  ctx.lineJoin = 'round';
  ctx.miterLimit = 2;
  if (strokeW > 0) {
    ctx.strokeStyle = stroke;
    ctx.lineWidth = strokeW * 2;
    ctx.strokeText(text, x, y);
  }
  ctx.fillStyle = fill;
  ctx.fillText(text, x, y);
}

function spaced(text) {
  return text.split('').join(String.fromCharCode(8202));
}

/** Fondo "Escenario" de la pantalla de karaoke (pag. 36): morado con circulos suaves. */
export function drawStageBackground(ctx, W, H) {
  ctx.save();
  ctx.fillStyle = BRAND.escenario;
  ctx.fillRect(0, 0, W, H);
  const g = ctx.createRadialGradient(W / 2, H * 0.55, 0, W / 2, H * 0.55, Math.max(W, H) * 0.75);
  g.addColorStop(0, 'rgba(60,32,110,0.0)');
  g.addColorStop(1, 'rgba(22,10,43,0.55)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = 'rgba(70,40,130,0.45)';
  const s = Math.min(W, H);
  ctx.beginPath();
  ctx.arc(W * 0.42, H * 0.02, s * 0.36, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(W * 0.04, H * 0.84, s * 0.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawRays(ctx, W, H) {
  const cx = W / 2;
  const cy = -H * 0.25;
  const R = Math.hypot(W, H) * 1.4;
  const n = 16;
  ctx.save();
  ctx.fillStyle = 'rgba(80,45,150,0.38)';
  for (let i = 0; i < n; i++) {
    const a0 = (i / n) * Math.PI * 2;
    const a1 = a0 + (Math.PI * 2) / n / 2;
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(cx + Math.cos(a0) * R, cy + Math.sin(a0) * R);
    ctx.lineTo(cx + Math.cos(a1) * R, cy + Math.sin(a1) * R);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
}

/**
 * Portada (pag. 37): logo vertical arriba, cancion en Lilita One amarilla, "Al estilo de" en
 * Kaushan Script, artista en Rubik Black azul, franja noche con onda azul y pie de pagina.
 * bgImage: si se pasa (frame de video), se usa oscurecido al 60 % en lugar de los rayos.
 */
export function drawCover(ctx, W, H, { title, artist, logo, bgImage, darken = 0.6 }) {
  ctx.save();
  const vertical = H > W;
  const s = Math.min(W, H) / 1080;
  if (bgImage) {
    drawCoverImage(ctx, bgImage, W, H);
    ctx.fillStyle = `rgba(0,0,0,${darken})`;
    ctx.fillRect(0, 0, W, H);
  } else {
    ctx.fillStyle = BRAND.escenario;
    ctx.fillRect(0, 0, W, H);
    drawRays(ctx, W, H);
  }
  // franja inferior noche con onda azul
  const bandY = H - (vertical ? 260 : 150) * s;
  ctx.fillStyle = BRAND.noche;
  ctx.beginPath();
  ctx.moveTo(0, bandY);
  for (let x = 0; x <= W; x += 8) ctx.lineTo(x, bandY + Math.sin((x / W) * Math.PI * 2.2) * 10 * s);
  ctx.lineTo(W, H);
  ctx.lineTo(0, H);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = BRAND.azul;
  ctx.lineWidth = 7 * s;
  ctx.lineCap = 'round';
  ctx.beginPath();
  for (let x = 0; x <= W; x += 8) {
    const y = bandY + Math.sin((x / W) * Math.PI * 2.2) * 10 * s;
    if (x === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
  }
  ctx.stroke();

  // puntos decorativos
  const dots = [[0.1, 0.14, BRAND.crema, 7], [0.89, 0.15, BRAND.rosa, 10], [0.12, 0.76, BRAND.amarillo, 10], [0.86, 0.74, BRAND.crema, 7]];
  for (const [x, y, c, r] of dots) {
    ctx.fillStyle = c;
    ctx.beginPath();
    ctx.arc(W * x, H * (vertical ? y * 0.9 + 0.03 : y), r * s, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';
  const maxW = W * 0.88;
  let y;
  if (logo) {
    const lh = (vertical ? 420 : 300) * s;
    const lw = (logo.width / logo.height) * lh;
    const ly = vertical ? H * 0.17 : H * 0.07;
    ctx.drawImage(logo, W / 2 - lw / 2, ly, lw, lh);
    y = ly + lh + (vertical ? 170 : 140) * s;
  } else y = H * 0.4;

  const t = (title || 'Nombre de la canción').toLocaleUpperCase('es');
  const tpx = fitText(ctx, t, 'Lilita One', (vertical ? 108 : 104) * s, maxW);
  outlinedText(ctx, t, W / 2, y, tpx, 'Lilita One', BRAND.amarillo, BRAND.noche, 7 * s);
  y += (vertical ? 120 : 92) * s;
  outlinedText(ctx, 'Al estilo de', W / 2, y, 50 * s, 'Kaushan Script', BRAND.crema, BRAND.noche, 0);
  y += (vertical ? 100 : 78) * s;
  const a = artist || 'Nombre del artista';
  const apx = fitText(ctx, a, 'Rubik Black', 64 * s, maxW);
  outlinedText(ctx, a, W / 2, y, apx, 'Rubik Black', BRAND.azul, BRAND.noche, 6 * s);

  // pie
  const fy = H - (vertical ? 120 : 55) * s;
  ctx.font = font(24 * s, 'Rubik Black');
  ctx.fillStyle = BRAND.crema;
  if (vertical) {
    ctx.textAlign = 'center';
    ctx.fillText(spaced('YOUTUBE @ZKARAOKERioja'), W / 2, fy - 20 * s);
    ctx.fillStyle = BRAND.amarillo;
    ctx.fillText(spaced('PISTA Z · RIOJA'), W / 2, fy + 30 * s);
  } else {
    ctx.textAlign = 'left';
    ctx.fillText(spaced('YOUTUBE @ZKARAOKERioja'), 70 * s, fy);
    ctx.textAlign = 'right';
    ctx.fillStyle = BRAND.amarillo;
    ctx.fillText(spaced('PISTA Z · RIOJA'), W - 70 * s, fy);
  }
  ctx.restore();
}

/** Dibuja una imagen o video cubriendo todo el cuadro (como object-fit: cover). */
export function drawCoverImage(ctx, img, W, H) {
  const iw = img.videoWidth || img.naturalWidth || img.width;
  const ih = img.videoHeight || img.naturalHeight || img.height;
  if (!iw || !ih) return;
  const sc = Math.max(W / iw, H / ih);
  const dw = iw * sc;
  const dh = ih * sc;
  ctx.drawImage(img, (W - dw) / 2, (H - dh) / 2, dw, dh);
}

/** Rectangulo del logo arriba a la derecha. */
export function logoRect(W, H, logo, style) {
  const s = Math.min(W, H);
  const h = s * style.logo.size;
  const w = (logo.width / logo.height) * h;
  const m = s * style.logo.margin;
  return { x: W - w - m, y: m, w, h };
}

/** Letra con relleno progresivo; replica lo que hace libass con \kf. */
export function drawLyrics(ctx, layout, t, style) {
  const { em, font: fam } = layout;
  const scale = Math.min(layout.W, layout.H) / 1080;
  const ol = style.outlineWidth * scale;
  const fade = style.fadeMs / 1000;
  ctx.save();
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  ctx.font = font(em, fam);
  ctx.lineJoin = 'round';
  const colors = [style.sung, ...(style.singerColors || []).slice(1)];
  for (const r of layout.rows) {
    if (t < r.show || t >= r.hide) continue;
    const a = Math.min(1, (t - r.show) / fade, (r.hide - t) / fade);
    ctx.globalAlpha = Math.max(0, a);
    ctx.strokeStyle = style.outline;
    ctx.lineWidth = ol * 2;
    if (ol > 0) ctx.strokeText(r.text, r.x0, r.baseline);
    ctx.fillStyle = style.unsung;
    ctx.fillText(r.text, r.x0, r.baseline);
    const fw = filledWidth(r, t);
    if (fw > 0) {
      ctx.save();
      ctx.beginPath();
      ctx.rect(r.x0 - ol * 2, r.cy - em * 2, fw + ol * 2, em * 4);
      ctx.clip();
      ctx.fillStyle = colors[Math.min(r.singer || 0, colors.length - 1)];
      ctx.fillText(r.text, r.x0, r.baseline);
      ctx.restore();
    }
  }
  ctx.globalAlpha = 1;
  // cuenta regresiva
  for (const c of layout.countdowns) {
    if (t < c.show || t >= c.at) continue;
    const n = Math.min(3, Math.ceil(c.at - t));
    for (let d = 0; d < n; d++) {
      const x = c.x + c.r + d * c.r * 3.2;
      ctx.beginPath();
      ctx.arc(x, c.y, c.r, 0, Math.PI * 2);
      ctx.fillStyle = style.sung;
      ctx.strokeStyle = style.outline;
      ctx.lineWidth = ol;
      ctx.fill();
      ctx.stroke();
    }
  }
  ctx.restore();
}
