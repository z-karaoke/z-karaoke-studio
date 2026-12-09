// Silabeo automatico para espanol e ingles.
// Marcas manuales en la letra:  co/ra/zón  -> divide donde pongas "/"
//                               ~amor      -> no dividir esta palabra

const ES_VOWELS = 'aeiouáéíóúüAEIOUÁÉÍÓÚÜ';
const ES_STRONG = 'aeoáéíóúAEOÁÉÍÓÚ';
const ES_CLUSTERS = new Set(['pr', 'br', 'tr', 'dr', 'cr', 'gr', 'fr', 'kr', 'pl', 'bl', 'cl', 'gl', 'fl', 'kl', 'tl', 'ch', 'll', 'rr']);

const isLetter = (c) => /\p{L}/u.test(c);

function esUnits(word) {
  // Convierte la palabra en unidades: {s: texto, v: es vocal}
  const lower = word.toLowerCase();
  const units = [];
  let i = 0;
  while (i < word.length) {
    const c = lower[i];
    const two = lower.slice(i, i + 2);
    if (!isLetter(c)) { // signos: se pegan a la unidad anterior
      if (units.length) units[units.length - 1].s += word[i];
      else units.push({ s: word[i], v: false, punct: true });
      i++; continue;
    }
    if ((two === 'qu' || two === 'gu') && 'eiéí'.includes(lower[i + 2] || '')) {
      units.push({ s: word.slice(i, i + 2), v: false }); i += 2; continue;
    }
    if (two === 'ch' || two === 'll' || two === 'rr') {
      units.push({ s: word.slice(i, i + 2), v: false }); i += 2; continue;
    }
    if (c === 'y') {
      const next = lower[i + 1];
      const isV = !next || !ES_VOWELS.includes(next);
      const prevIsV = units.length && units[units.length - 1].v;
      units.push({ s: word[i], v: isV && (prevIsV || !next) });
      i++; continue;
    }
    units.push({ s: word[i], v: ES_VOWELS.includes(c) });
    i++;
  }
  return units;
}

function esSyllabify(word) {
  const u = esUnits(word);
  // nucleos: grupos de vocales, cortando hiatos
  const syl = [];
  let cur = '';
  let i = 0;
  const flush = () => { if (cur) { syl.push(cur); cur = ''; } };
  // posiciones de vocal
  const isV = (k) => u[k] && u[k].v;
  const strong = (k) => ES_STRONG.includes(u[k].s[0]);
  const groups = []; // [{start, end}] indices de nucleo
  while (i < u.length) {
    if (isV(i)) {
      let j = i;
      while (isV(j + 1) && !(strong(j) && strong(j + 1)) &&
        !(/[íú]/i.test(u[j + 1].s[0])) && !(/[íú]/i.test(u[j].s[0]))) j++;
      groups.push([i, j]);
      i = j + 1;
    } else i++;
  }
  if (groups.length <= 1) return [word];
  const cuts = []; // indice de unidad donde empieza cada silaba (excepto la primera)
  for (let g = 0; g < groups.length - 1; g++) {
    const a = groups[g][1] + 1;
    const b = groups[g + 1][0];
    const cons = u.slice(a, b).filter((x) => !x.punct);
    const n = b - a;
    let cut;
    if (n === 0) cut = b;
    else if (n === 1) cut = a;
    else if (n === 2) {
      const pair = (cons[0].s + cons[1].s).toLowerCase();
      cut = ES_CLUSTERS.has(pair) ? a : a + 1;
    } else if (n === 3) {
      const pair = (u[a + 1].s + u[a + 2].s).toLowerCase();
      cut = ES_CLUSTERS.has(pair) ? a + 1 : a + 2;
    } else cut = a + 2;
    cuts.push(cut);
  }
  let start = 0;
  for (const c of cuts) {
    syl.push(u.slice(start, c).map((x) => x.s).join(''));
    start = c;
  }
  syl.push(u.slice(start).map((x) => x.s).join(''));
  flush();
  return syl.filter(Boolean);
}

const EN_VOWELS = 'aeiouy';
const EN_KEEP = new Set(['th', 'ch', 'sh', 'ph', 'wh', 'ck', 'ng', 'gh', 'qu', 'wr', 'kn',
  'bl', 'br', 'cl', 'cr', 'dr', 'fl', 'fr', 'gl', 'gr', 'pl', 'pr', 'tr', 'tw']);

function enSyllabify(word) {
  const w = word.toLowerCase();
  const letters = [...w];
  const isV = (k) => EN_VOWELS.includes(letters[k]) && !(letters[k] === 'y' && k === 0);
  const groups = [];
  for (let i = 0; i < letters.length;) {
    if (isV(i) && isLetter(letters[i])) {
      let j = i;
      while (j + 1 < letters.length && isV(j + 1)) j++;
      groups.push([i, j]);
      i = j + 1;
    } else i++;
  }
  // e final muda (love, time), salvo -le (ta-ble) y palabras de una vocal
  const lettersOnly = w.replace(/[^a-z']/g, '');
  if (groups.length > 1) {
    const last = groups[groups.length - 1];
    const tail = w.slice(last[0]);
    const silentE = /^e[sd]?[^a-z]*$/.test(tail) && !/[^aeiou]le[sd]?[^a-z]*$/.test(w) && lettersOnly.length > 3;
    if (silentE && !/(t|d)ed$/.test(lettersOnly)) groups.pop();
  }
  if (groups.length <= 1) return [word];
  const cuts = [];
  for (let g = 0; g < groups.length - 1; g++) {
    const a = groups[g][1] + 1;
    const b = groups[g + 1][0];
    const n = b - a;
    let cut;
    if (n <= 1) cut = a;
    else if (n === 2) cut = EN_KEEP.has(w.slice(a, b)) ? (w.slice(a, b) === 'ck' || w.slice(a, b) === 'ng' ? b : a) : a + 1;
    else cut = EN_KEEP.has(w.slice(b - 2, b)) ? b - 2 : b - 1;
    // -le final: ta-ble, lit-tle
    if (g === groups.length - 2 && /[^aeiou]le[sd]?$/.test(lettersOnly) && n >= 1) cut = b - 2;
    cuts.push(cut);
  }
  const out = [];
  let start = 0;
  for (const c of cuts) { out.push(word.slice(start, c)); start = c; }
  out.push(word.slice(start));
  return out.filter(Boolean);
}

export function syllabifyWord(word, lang = 'es') {
  if (word.startsWith('~')) return [word.slice(1)];
  if (word.includes('/')) return word.split('/').filter(Boolean);
  // separa signos iniciales/finales para no afectar el silabeo
  const m = word.match(/^([^\p{L}\p{N}]*)(.*?)([^\p{L}\p{N}]*)$/u);
  const [, pre, core, post] = m;
  if (!core) return [word];
  const parts = lang === 'en' ? enSyllabify(core) : esSyllabify(core);
  parts[0] = pre + parts[0];
  parts[parts.length - 1] += post;
  return parts;
}

let idCounter = 0;
export const newId = () => `${Date.now().toString(36)}${(idCounter++).toString(36)}`;

/** Texto de letra -> lineas con silabas (sin tiempos). Las lineas vacias se ignoran. */
export function parseLyrics(text, lang = 'es') {
  return text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean).map((line) => {
    const words = line.split(/\s+/).filter(Boolean);
    const syl = [];
    words.forEach((w, wi) => {
      const parts = syllabifyWord(w, lang);
      parts.forEach((p, pi) => syl.push({ t: p, s: null, e: null, we: pi === parts.length - 1, wi }));
    });
    return { id: newId(), singer: 0, syl };
  });
}

/** Palabras de una linea (para enviar al alineador). */
export function lineWords(line) {
  const words = [];
  let cur = '';
  for (const s of line.syl) {
    cur += s.t;
    if (s.we) { words.push(cur); cur = ''; }
  }
  if (cur) words.push(cur);
  return words;
}

/** Aproximacion del peso de cada silaba dentro de su palabra (por letras). */
function sylWeight(t) {
  const letters = t.replace(/[^\p{L}]/gu, '').length;
  return Math.max(1, letters);
}

/** Aplica tiempos por palabra [{s,e}] a las silabas de la linea. */
export function applyWordTimes(line, wordTimes) {
  let wi = 0;
  let group = [];
  const out = line.syl.map((s) => ({ ...s }));
  const flush = () => {
    const wt = wordTimes[wi];
    if (wt && group.length) {
      const total = group.reduce((a, k) => a + sylWeight(out[k].t), 0);
      let t = wt.s;
      group.forEach((k) => {
        const d = (wt.e - wt.s) * sylWeight(out[k].t) / total;
        out[k].s = +t.toFixed(3);
        out[k].e = +(t + d).toFixed(3);
        t += d;
      });
    }
    wi++;
    group = [];
  };
  out.forEach((s, k) => {
    group.push(k);
    if (s.we) flush();
  });
  if (group.length) flush();
  return { ...line, syl: out };
}

export const lineStart = (line) => line.syl.find((s) => s.s != null)?.s ?? null;
export const lineEnd = (line) => {
  for (let i = line.syl.length - 1; i >= 0; i--) if (line.syl[i].e != null) return line.syl[i].e;
  return null;
};
export const isLineSynced = (line) => line.syl.every((s) => s.s != null && s.e != null);

/** Texto editable de las lineas (con "/" donde el silabeo difiere del automatico). */
export function linesToText(lines, lang = 'es') {
  return lines.map((line) => {
    const words = [];
    let parts = [];
    for (const s of line.syl) {
      parts.push(s.t);
      if (s.we) { words.push(parts); parts = []; }
    }
    if (parts.length) words.push(parts);
    return words.map((p) => {
      const joined = p.join('');
      const auto = syllabifyWord(joined, lang);
      if (auto.length === p.length && auto.every((x, i) => x === p[i])) return joined;
      return p.length === 1 ? '~' + joined : p.join('/');
    }).join(' ');
  }).join('\n');
}
