"""Z Karaoke Studio - motor de IA local (solo CPU).

Comandos (cada uno imprime lineas JSON en stdout):
  {"type": "progress", "value": 0..1, "msg": "..."}
  {"type": "result", ...}
  {"type": "error", "msg": "..."}

  separate   --input F --outdir D            -> vocals.wav, instrumental.wav
  transcribe --audio F --lang es|en          -> lineas y palabras con tiempos
  align      --audio F --lyrics F.json       -> tiempos por palabra de la letra
  selftest
"""
import argparse
import difflib
import json
import os
import re
import subprocess
import sys
import time
import unicodedata
import urllib.request

import numpy as np

SR = 44100

MDX_MODELS = {
    # name: (url, n_fft, dim_f, dim_t, compensate, primary stem)
    "Kim_Vocal_2": (
        "https://github.com/TRvlvr/model_repo/releases/download/all_public_uvr_models/Kim_Vocal_2.onnx",
        7680, 3072, 256, 1.009, "vocals"),
}


def emit(obj):
    sys.stdout.write(json.dumps(obj, ensure_ascii=False) + "\n")
    sys.stdout.flush()


def progress(value, msg=""):
    emit({"type": "progress", "value": round(float(value), 4), "msg": msg})


def models_dir(args):
    d = args.models_dir or os.path.join(
        os.environ.get("LOCALAPPDATA") or os.path.expanduser("~/.cache"), "ZKaraokeStudio", "models")
    os.makedirs(d, exist_ok=True)
    return d


def download(url, dst, label):
    if os.path.exists(dst) and os.path.getsize(dst) > 0:
        return dst
    tmp = dst + ".part"
    progress(0.0, f"Descargando {label} (solo la primera vez)...")
    with urllib.request.urlopen(url) as r, open(tmp, "wb") as f:
        total = int(r.headers.get("Content-Length") or 0)
        done = 0
        while True:
            chunk = r.read(1 << 20)
            if not chunk:
                break
            f.write(chunk)
            done += len(chunk)
            if total:
                progress(done / total * 0.99, f"Descargando {label}: {done >> 20} / {total >> 20} MB")
    os.replace(tmp, dst)
    return dst


# ---------------------------------------------------------------- audio I/O

def load_audio(ffmpeg, path, sr=SR, channels=2):
    cmd = [ffmpeg, "-v", "error", "-i", path, "-f", "f32le", "-acodec", "pcm_f32le",
           "-ac", str(channels), "-ar", str(sr), "-"]
    out = subprocess.run(cmd, stdout=subprocess.PIPE, stderr=subprocess.PIPE, check=False,
                         creationflags=getattr(subprocess, "CREATE_NO_WINDOW", 0))
    if out.returncode != 0:
        raise RuntimeError("No se pudo leer el audio: " + out.stderr.decode("utf-8", "ignore")[-400:])
    a = np.frombuffer(out.stdout, dtype=np.float32)
    return a.reshape(-1, channels).T.copy()  # (channels, n)


def save_wav(ffmpeg, path, audio, sr=SR):
    audio = np.ascontiguousarray(np.clip(audio, -1, 1).T.astype(np.float32))
    cmd = [ffmpeg, "-v", "error", "-y", "-f", "f32le", "-ar", str(sr), "-ac", str(audio.shape[1]),
           "-i", "-", "-c:a", "pcm_s24le", path]
    p = subprocess.run(cmd, input=audio.tobytes(), stderr=subprocess.PIPE,
                       creationflags=getattr(subprocess, "CREATE_NO_WINDOW", 0))
    if p.returncode != 0:
        raise RuntimeError(p.stderr.decode("utf-8", "ignore")[-400:])


# ---------------------------------------------------------------- MDX-Net separation

class STFT:
    """Equivalente a torch.stft/istft(center=True, ventana Hann periodica)."""

    def __init__(self, n_fft, hop):
        self.n_fft, self.hop = n_fft, hop
        self.window = (0.5 - 0.5 * np.cos(2 * np.pi * np.arange(n_fft) / n_fft)).astype(np.float32)

    def forward(self, x):  # x: (rows, n) -> (rows, bins, frames) complex
        pad = self.n_fft // 2
        x = np.pad(x, ((0, 0), (pad, pad)), mode="reflect")
        frames = 1 + (x.shape[1] - self.n_fft) // self.hop
        idx = np.arange(self.n_fft)[None, :] + self.hop * np.arange(frames)[:, None]
        seg = x[:, idx] * self.window  # rows, frames, n_fft
        return np.fft.rfft(seg, axis=-1).transpose(0, 2, 1)

    def inverse(self, spec, length):  # spec: rows, bins, frames
        frames = spec.shape[2]
        seg = np.fft.irfft(spec.transpose(0, 2, 1), n=self.n_fft, axis=-1) * self.window
        total = self.n_fft + self.hop * (frames - 1)
        out = np.zeros((spec.shape[0], total), np.float32)
        norm = np.zeros(total, np.float32)
        w2 = self.window ** 2
        for i in range(frames):
            s = i * self.hop
            out[:, s:s + self.n_fft] += seg[:, i]
            norm[s:s + self.n_fft] += w2
        norm[norm < 1e-8] = 1.0
        out /= norm
        pad = self.n_fft // 2
        return out[:, pad:pad + length]


def mdx_separate(model_path, mix, n_fft, dim_f, dim_t, compensate, on_progress, denoise=False):
    import onnxruntime as ort
    so = ort.SessionOptions()
    so.intra_op_num_threads = max(1, os.cpu_count() or 4)
    sess = ort.InferenceSession(model_path, so, providers=["CPUExecutionProvider"])
    in_name = sess.get_inputs()[0].name
    hop = 1024
    st = STFT(n_fft, hop)
    bins = n_fft // 2 + 1
    chunk = hop * (dim_t - 1)
    trim = n_fft // 2
    gen = chunk - 2 * trim
    n = mix.shape[1]
    pad = gen - n % gen
    mix_p = np.concatenate([np.zeros((2, trim), np.float32), mix,
                            np.zeros((2, pad), np.float32), np.zeros((2, trim), np.float32)], axis=1)
    outs = []
    starts = list(range(0, n + pad, gen))
    for k, i in enumerate(starts):
        waves = mix_p[:, i:i + chunk]
        spec = st.forward(waves)  # 2, bins, dim_t
        spec = spec[:, :dim_f]
        x = np.stack([spec.real, spec.imag], axis=1).reshape(1, 4, dim_f, dim_t).astype(np.float32)
        if denoise:
            y = -sess.run(None, {in_name: -x})[0] * 0.5 + sess.run(None, {in_name: x})[0] * 0.5
        else:
            y = sess.run(None, {in_name: x})[0]
        y = y.reshape(2, 2, dim_f, dim_t)
        full = np.zeros((2, bins, dim_t), np.complex64)
        full[:, :dim_f] = y[:, 0] + 1j * y[:, 1]
        wave = st.inverse(full, chunk)
        outs.append(wave[:, trim:chunk - trim])
        on_progress((k + 1) / len(starts))
    out = np.concatenate(outs, axis=1)[:, :n]
    return out * compensate


def cmd_separate(args):
    name = args.model
    url, n_fft, dim_f, dim_t, comp, primary = MDX_MODELS[name]
    path = download(url, os.path.join(models_dir(args), name + ".onnx"), "modelo de separacion")
    progress(0.0, "Leyendo audio...")
    mix = load_audio(args.ffmpeg, args.input)
    t0 = time.time()

    def onp(v):
        el = time.time() - t0
        eta = el / max(v, 1e-3) * (1 - v)
        progress(v * 0.95, f"Separando voz... {int(v * 100)}% (quedan ~{int(eta // 60)}:{int(eta % 60):02d})")

    prim = mdx_separate(path, mix, n_fft, dim_f, dim_t, comp, onp, denoise=args.denoise)
    if primary == "vocals":
        vocals, inst = prim, mix - prim
    else:
        inst, vocals = prim, mix - prim
    os.makedirs(args.outdir, exist_ok=True)
    progress(0.96, "Guardando pistas...")
    vp = os.path.join(args.outdir, "vocals.wav")
    ip = os.path.join(args.outdir, "instrumental.wav")
    save_wav(args.ffmpeg, vp, vocals)
    save_wav(args.ffmpeg, ip, inst)
    emit({"type": "result", "vocals": vp, "instrumental": ip, "seconds": round(time.time() - t0, 1)})


# ---------------------------------------------------------------- Whisper

WHISPER_REPOS = {
    "base": "Systran/faster-whisper-base",
    "small": "Systran/faster-whisper-small",
    "medium": "Systran/faster-whisper-medium",
    "large-v3-turbo": "mobiuslabsgmbh/faster-whisper-large-v3-turbo",
}


def load_whisper(args):
    from faster_whisper import WhisperModel
    from huggingface_hub import snapshot_download
    repo = WHISPER_REPOS.get(args.model, args.model)
    local = os.path.join(models_dir(args), "whisper-" + args.model)
    if not os.path.exists(os.path.join(local, "model.bin")):
        progress(0.0, f"Descargando modelo de transcripcion '{args.model}' (solo la primera vez)...")
        snapshot_download(repo, local_dir=local,
                          allow_patterns=["config.json", "model.bin", "tokenizer.json", "vocabulary.*",
                                          "preprocessor_config.json"])
    progress(0.02, "Cargando modelo de transcripcion...")
    return WhisperModel(local, device="cpu", compute_type="int8", cpu_threads=os.cpu_count() or 4)


def run_whisper(args, prompt=None):
    model = load_whisper(args)
    audio = load_audio(args.ffmpeg, args.audio, sr=16000, channels=1)[0]
    duration = len(audio) / 16000
    segments, info = model.transcribe(
        audio, language=args.lang, word_timestamps=True, vad_filter=True,
        vad_parameters={"min_silence_duration_ms": 700},
        condition_on_previous_text=False, beam_size=5, initial_prompt=prompt)
    out = []
    for seg in segments:
        words = [{"w": w.word.strip(), "s": round(w.start, 3), "e": round(w.end, 3), "p": round(w.probability, 3)}
                 for w in (seg.words or []) if w.word.strip()]
        out.append({"text": seg.text.strip(), "s": round(seg.start, 3), "e": round(seg.end, 3), "words": words})
        progress(0.05 + 0.9 * min(1.0, seg.end / max(duration, 1)),
                 f"Escuchando la voz... {int(seg.end // 60)}:{int(seg.end % 60):02d} de "
                 f"{int(duration // 60)}:{int(duration % 60):02d}")
    return out, duration


def cmd_transcribe(args):
    segs, duration = run_whisper(args)
    lines = [s["text"] for s in segs if s["text"]]
    emit({"type": "result", "lines": lines, "segments": segs, "duration": duration})


def norm_word(w):
    w = unicodedata.normalize("NFD", w.lower())
    w = "".join(c for c in w if unicodedata.category(c) != "Mn")
    return re.sub(r"[^a-z0-9ñ']", "", w)


def align_words(lyric_words, asr_words, duration):
    """Asigna tiempos a cada palabra de la letra usando las palabras reconocidas."""
    a = [norm_word(w) for w in lyric_words]
    b = [norm_word(w["w"]) for w in asr_words]
    times = [None] * len(a)
    sm = difflib.SequenceMatcher(a=a, b=b, autojunk=False)
    for tag, i1, i2, j1, j2 in sm.get_opcodes():
        if tag == "equal":
            for k in range(i2 - i1):
                w = asr_words[j1 + k]
                times[i1 + k] = [w["s"], w["e"], 1.0]
        elif tag == "replace":
            # reparte el tramo reconocido entre las palabras de la letra, por longitud
            s, e = asr_words[j1]["s"], asr_words[j2 - 1]["e"]
            lens = [max(1, len(x)) for x in a[i1:i2]]
            tot = sum(lens)
            t = s
            for k, L in enumerate(lens):
                d = (e - s) * L / tot
                times[i1 + k] = [t, t + d, 0.5]
                t += d
    # interpola las palabras sin tiempo
    n = len(times)
    i = 0
    while i < n:
        if times[i] is not None:
            i += 1
            continue
        j = i
        while j < n and times[j] is None:
            j += 1
        left = times[i - 1][1] if i > 0 else max(0.0, (times[j][0] if j < n else duration) - 0.4 * (j - i))
        right = times[j][0] if j < n else min(duration, left + 0.4 * (j - i))
        if right <= left:
            right = left + 0.25 * (j - i)
        lens = [max(1, len(a[k])) for k in range(i, j)]
        tot = sum(lens)
        t = left
        for k in range(i, j):
            d = (right - left) * lens[k - i] / tot
            times[k] = [t, t + d, 0.0]
            t += d
        i = j
    # orden y duraciones razonables
    for k in range(n):
        s, e, c = times[k]
        if k > 0 and s < times[k - 1][1]:
            s = times[k - 1][1]
        e = max(e, s + 0.08)
        times[k] = [round(s, 3), round(e, 3), c]
    return times


def cmd_align(args):
    with open(args.lyrics, "r", encoding="utf-8") as f:
        lyr = json.load(f)  # {"lines": [["palabra", ...], ...]}
    flat = [w for line in lyr["lines"] for w in line]
    prompt = " ".join(" ".join(l) for l in lyr["lines"])[:600]
    segs, duration = run_whisper(args, prompt=prompt)
    asr = [w for s in segs for w in s["words"]]
    if not asr:
        raise RuntimeError("No se detecto voz en la pista de voz.")
    times = align_words(flat, asr, duration)
    out, k = [], 0
    for line in lyr["lines"]:
        out.append([{"w": w, "s": times[k + i][0], "e": times[k + i][1], "c": times[k + i][2]}
                    for i, w in enumerate(line)])
        k += len(line)
    matched = sum(1 for t in times if t[2] == 1.0)
    emit({"type": "result", "lines": out, "matched": matched, "total": len(flat), "duration": duration})


def cmd_selftest(args):
    import onnxruntime  # noqa
    import faster_whisper  # noqa
    st = STFT(7680, 1024)
    x = np.random.randn(2, 1024 * 255).astype(np.float32)
    y = st.inverse(st.forward(x), x.shape[1])
    err = float(np.abs(x - y).max())
    emit({"type": "result", "ok": err < 1e-3, "stft_err": err, "numpy": np.__version__})


def main():
    p = argparse.ArgumentParser()
    p.add_argument("command", choices=["separate", "transcribe", "align", "selftest"])
    p.add_argument("--ffmpeg", default="ffmpeg")
    p.add_argument("--models-dir")
    p.add_argument("--input")
    p.add_argument("--outdir")
    p.add_argument("--audio")
    p.add_argument("--lyrics")
    p.add_argument("--lang", default="es")
    p.add_argument("--model", default=None)
    p.add_argument("--denoise", action="store_true")
    args = p.parse_args()
    try:
        if args.command == "separate":
            args.model = args.model or "Kim_Vocal_2"
            cmd_separate(args)
        elif args.command == "transcribe":
            args.model = args.model or "small"
            cmd_transcribe(args)
        elif args.command == "align":
            args.model = args.model or "small"
            cmd_align(args)
        else:
            cmd_selftest(args)
    except Exception as e:  # noqa
        import traceback
        emit({"type": "error", "msg": str(e), "trace": traceback.format_exc()[-2000:]})
        sys.exit(1)


if __name__ == "__main__":
    main()
