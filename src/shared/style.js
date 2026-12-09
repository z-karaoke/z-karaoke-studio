// Paleta y plantilla Z Karaoke (Manual de marca 2026, pags. 15, 16, 36 y 37)

export const BRAND = {
  noche: '#160A2B',
  escenario: '#2A1450',
  rojo: '#D91E26',
  amarillo: '#FFD21F',
  azul: '#1FA9F0',
  crema: '#FFF8EC',
  rosa: '#FF6B9A',
  naranja: '#FF8A1F',
};

// Metricas para convertir tamano ASS <-> pixeles de canvas.
// libass: em_px = tamano_ass * unitsPerEm / (usWinAscent + usWinDescent)
export const FONTS = {
  'Rubik Black': { file: 'Rubik-Black.ttf', upm: 1000, winAsc: 1066, winDesc: 466, ascent: 935, descent: 250 },
  'Rubik Bold': { file: 'Rubik-Bold.ttf', upm: 1000, winAsc: 1066, winDesc: 466, ascent: 935, descent: 250 },
  Rubik: { file: 'Rubik-Regular.ttf', upm: 1000, winAsc: 1066, winDesc: 466, ascent: 935, descent: 250 },
  'Lilita One': { file: 'LilitaOne-Regular.ttf', upm: 1000, winAsc: 923, winDesc: 220, ascent: 923, descent: 220 },
  'Kaushan Script': { file: 'KaushanScript-Regular.ttf', upm: 1000, winAsc: 1084, winDesc: 367, ascent: 1084, descent: 367 },
};

export function emToAss(fontName, emPx) {
  const f = FONTS[fontName];
  if (!f) return emPx * 1.25;
  return (emPx * (f.winAsc + f.winDesc)) / f.upm;
}

export const FORMATS = {
  '1080h': { label: '1080p horizontal (1920x1080) · YouTube', w: 1920, h: 1080 },
  '1080v': { label: '1080p vertical (1080x1920) · TikTok / Reels', w: 1080, h: 1920 },
  '1440h': { label: '2K horizontal (2560x1440)', w: 2560, h: 1440 },
  '2160h': { label: '4K horizontal (3840x2160)', w: 3840, h: 2160 },
  '2160v': { label: '4K vertical (2160x3840)', w: 2160, h: 3840 },
};

export const isVertical = (fmt) => FORMATS[fmt].h > FORMATS[fmt].w;

export function defaultStyle() {
  return {
    preset: 'zkaraoke',
    font: 'Rubik Black',
    uppercase: true,
    // tamano de letra en px (em) para un cuadro cuyo lado corto mide 1080 px
    sizeH: 64,
    sizeV: 68,
    unsung: BRAND.crema,
    sung: BRAND.amarillo,
    outline: BRAND.noche,
    outlineWidth: 7,
    shadow: 0,
    // posicion vertical del centro del bloque de 2 lineas (0..1 de la altura)
    anchorH: 0.74,
    anchorV: 0.62,
    lineSpacing: 1.3,
    lead: 1.8, // segundos que aparece una linea antes de cantarse
    countdown: true,
    countdownGap: 4, // silencio minimo (s) que activa la cuenta regresiva
    fadeMs: 180,
    logo: { enabled: true, variant: 'vertical', size: 0.15, margin: 0.035 },
    cover: { enabled: true, duration: 5 },
    background: { darken: 0.6 },
    singerColors: [BRAND.amarillo, BRAND.rosa, BRAND.azul],
  };
}

/** #RRGGBB -> &HAABBGGRR para ASS (alpha 0 = opaco) */
export function assColor(hex, alpha = 0) {
  const h = hex.replace('#', '');
  const r = h.slice(0, 2);
  const g = h.slice(2, 4);
  const b = h.slice(4, 6);
  const a = Math.round(alpha * 255).toString(16).padStart(2, '0');
  return `&H${a}${b}${g}${r}`.toUpperCase();
}
