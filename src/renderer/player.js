// Reproductor: un <audio> como reloj maestro. Vista previa y timeline leen player.time en cada frame.
export class Player {
  constructor() {
    this.audio = new Audio();
    this.audio.preload = 'auto';
    this.audio.preservesPitch = true;
    this.listeners = new Set();
    this.source = null;
    this.duration = 0;
    this.audio.addEventListener('loadedmetadata', () => { this.duration = this.audio.duration || 0; this.emit(); });
    this.audio.addEventListener('play', () => this.emit());
    this.audio.addEventListener('pause', () => this.emit());
    this.audio.addEventListener('ended', () => this.emit());
    this.audio.addEventListener('ratechange', () => this.emit());
  }

  get time() { return this.audio.currentTime || 0; }
  get playing() { return !this.audio.paused; }
  get rate() { return this.audio.playbackRate; }

  setSource(url) {
    if (url === this.source) return;
    const t = this.time;
    const wasPlaying = this.playing;
    this.source = url;
    this.audio.src = url || '';
    if (!url) return;
    const restore = () => {
      this.audio.removeEventListener('loadedmetadata', restore);
      this.audio.currentTime = Math.min(t, this.audio.duration || t);
      if (wasPlaying) this.audio.play();
    };
    this.audio.addEventListener('loadedmetadata', restore);
  }

  play() { if (this.source) return this.audio.play().catch(() => {}); }
  pause() { this.audio.pause(); }
  toggle() { if (this.playing) this.pause(); else this.play(); }
  seek(t) { this.audio.currentTime = Math.max(0, Math.min(t, this.duration || t)); this.emit(); }
  setRate(r) { this.audio.playbackRate = r; }

  subscribe(fn) { this.listeners.add(fn); return () => this.listeners.delete(fn); }
  emit() { for (const fn of this.listeners) fn(); }
}

/** Calcula picos (min/max) de un archivo de audio para dibujar la forma de onda. */
export async function computePeaks(url, perSecond = 100) {
  const buf = await (await fetch(url)).arrayBuffer();
  const ctx = new OfflineAudioContext(1, 1, 44100);
  const audio = await ctx.decodeAudioData(buf);
  const ch0 = audio.getChannelData(0);
  const ch1 = audio.numberOfChannels > 1 ? audio.getChannelData(1) : ch0;
  const step = Math.floor(audio.sampleRate / perSecond);
  const n = Math.floor(ch0.length / step);
  const peaks = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    let m = 0;
    const s = i * step;
    for (let j = 0; j < step; j += 4) {
      const v = Math.abs(ch0[s + j] + ch1[s + j]) * 0.5;
      if (v > m) m = v;
    }
    peaks[i] = m;
  }
  let max = 0;
  for (const p of peaks) if (p > max) max = p;
  if (max > 0) for (let i = 0; i < n; i++) peaks[i] /= max;
  return { peaks, perSecond, duration: audio.duration };
}
