#!/usr/bin/env python3
"""Builds the game's sounds into public/audio/.

Fetches CC0 and public-domain recordings (cached in scripts/sounds/.cache, git-ignored), synthesises the pack
sounds, mixes, then normalises each sound by a plain gain measured with ffmpeg's loudnorm (effects -16 LUFS,
ambiences -23 LUFS; the gain stops earlier when the true peak would pass -1.5 dBTP, as for short clicks). The
ambiences are looped with a 500 ms crossfade. Writes the effects sprite (sfx.webm, sfx.mp3, sfx.json), the
ambiences (menu, stadium, tunnel in .webm and .mp3, with their loop in ambiences.json) and credits.json.

Re-runnable: downloads happen once, and the output is the same on every run (fixed random seed, bit-exact
encoders).

    python3 scripts/sounds/build.py [--spectrograms DIR]
"""
from __future__ import annotations

import argparse
import json
import subprocess
import tempfile
import time
import urllib.error
import urllib.request
import zipfile
from dataclasses import dataclass
from fractions import Fraction
from pathlib import Path

import numpy as np
from scipy import ndimage, signal
from scipy.io import wavfile

HERE = Path(__file__).resolve().parent
CACHE = HERE / ".cache"
OUT = HERE.parents[1] / "public" / "audio"
SR = 48000
SFX_LUFS, AMBIENCE_LUFS, CEILING_DBTP = -16.0, -23.0, -1.5
LOOP_XFADE = 0.5  # seconds
# Each ambience file holds its loop between the loop's last second and its first 100 ms, and ambiences.json gives
# the loop points. The encoders, at constant bitrate, then reach the loop's start in the same state twice (after
# the same second of sound), so the audio decoded on both sides of the wrap is identical; and a decoder that
# shifts the audio by a few samples (Chrome trims 24 too many from WebM/Opus) still loops seamlessly.
LOOP_PREROLL, LOOP_POSTROLL = 1.0, 0.1  # seconds
SPRITE_GAP = 0.25  # seconds of silence between sprite sounds, so that codec delays never bleed one into the next
USER_AGENT = "fc-omnisport-sound-build/1.0 (game asset script)"


# --- Sources -----------------------------------------------------------------------------------------------------

@dataclass(frozen=True)
class Source:
    url: str
    title: str
    author: str
    page: str
    licence: str
    member: str = ""  # file inside a zip archive


OGA = "https://opengameart.org/sites/default/files/"
COMMONS = "https://upload.wikimedia.org/wikipedia/commons/"
CC0, PD = "CC0 1.0 (domaine public)", "Domaine public"


def kenney(pack: str, zip_name: str, page: str, member: str) -> Source:
    return Source(OGA + zip_name, pack, "Kenney", "https://opengameart.org/content/" + page, CC0, "Audio/" + member)


def interface(member: str) -> Source:
    return kenney("Interface Sounds", "kenney_interfaceSounds.zip", "interface-sounds", member)


def casino(member: str) -> Source:
    return kenney("Casino Audio", "kenney_casino-audio.zip", "54-casino-sound-effects-cards-dice-chips", member)


def commons(path: str, title: str, author: str, licence: str) -> Source:
    name = path.rsplit("/", 1)[1]
    return Source(COMMONS + path, title, author, "https://commons.wikimedia.org/wiki/File:" + name, licence)


SOURCES = {
    "select_001": interface("select_001.ogg"),
    "select_002": interface("select_002.ogg"),
    "glass_002": interface("glass_002.ogg"),
    "drop_003": interface("drop_003.ogg"),
    "card_slide": casino("card-slide-1.ogg"),
    "card_place": casino("card-place-1.ogg"),
    "pack_open": casino("cards-pack-open-1.ogg"),
    "pack_rustle_1": casino("cards-pack-take-out-1.ogg"),
    "pack_rustle_2": casino("cards-pack-take-out-2.ogg"),
    "coins": Source(OGA + "RPGsounds_Kenney.zip", "RPG Audio", "Kenney",
                    "https://opengameart.org/content/50-rpg-sound-effects", CC0, "OGG/handleCoins.ogg"),
    "whistle": commons("7/7d/218318_splicesound_referee-whistle-blow-gymnasium.wav",
                       "Referee whistle blow (gymnasium)", "SpliceSound", CC0),
    "festival_crowd": commons("1/15/Festival_concert_people_crowd.ogg", "Festival concert people crowd",
                              "stephan (PDSounds)", PD),
    "slow_applause": commons("a/a3/Slow_starting_applause.ogg", "Slow starting applause", "stephan (PDSounds)", PD),
    "concert_applause": commons("3/32/Sound_Effects_-_Applause_after_a_concert.ogg",
                                "Sound Effects - Applause after a concert", "Amada44", CC0),
    "ooh": commons("0/0f/Ohhh_ahhh.ogg", "Ohhh ahhh", "starlite (PDSounds)", PD),
}

SYNTHESISED = "synthétisé pour le jeu"
used: dict[str, set[str]] = {}  # source key -> the game sounds made with it, for the credits
current = ""  # the game sound being made


def fetch(src: Source) -> Path:
    path = CACHE / src.url.rsplit("/", 1)[1]
    if path.exists():
        return path
    CACHE.mkdir(parents=True, exist_ok=True)
    for attempt in range(6):
        try:
            req = urllib.request.Request(src.url, headers={"User-Agent": USER_AGENT})
            with urllib.request.urlopen(req, timeout=60) as r:
                data = r.read()
        except urllib.error.HTTPError as e:
            if e.code != 429 or attempt == 5:
                raise
            time.sleep(60 * (attempt + 1))  # rate limited: wait, then try again
            continue
        path.write_bytes(data)
        return path
    raise RuntimeError(src.url)


def decode(path: Path) -> np.ndarray:
    raw = subprocess.run(["ffmpeg", "-v", "error", "-i", str(path), "-f", "f32le", "-ac", "2", "-ar", str(SR), "-"],
                         capture_output=True, check=True).stdout
    return np.frombuffer(raw, dtype=np.float32).reshape(-1, 2).copy()


def load(key: str) -> np.ndarray:
    """A source as stereo float32 at 48 kHz, without DC offset; notes which game sound uses it."""
    src = SOURCES[key]
    used.setdefault(key, set()).add(current)
    path = fetch(src)
    if src.member:
        with tempfile.TemporaryDirectory() as tmp:
            member = Path(tmp) / "member.ogg"
            member.write_bytes(zipfile.ZipFile(path).read(src.member))
            x = decode(member)
    else:
        x = decode(path)
    return filt(x, "highpass", 25)


# --- Signal helpers ------------------------------------------------------------------------------------------------

SEED = 20261216
rng = np.random.default_rng(SEED)


def begin(name: str) -> None:
    """Starts making a game sound: the sources it loads are credited to it, and it draws from its own random
    stream, so that changing one sound never changes another."""
    global current, rng
    current = name
    rng = np.random.default_rng([SEED, *name.encode()])


def sec(n: float) -> int:
    return int(round(n * SR))


def db(x: float) -> float:
    return 10 ** (x / 20)


def silence(seconds: float) -> np.ndarray:
    return np.zeros((sec(seconds), 2), np.float32)


def stereo(x: np.ndarray) -> np.ndarray:
    return np.repeat(x[:, None], 2, axis=1) if x.ndim == 1 else x


def cut(x: np.ndarray, start: float, end: float | None = None) -> np.ndarray:
    return x[sec(start): None if end is None else sec(end)].copy()


def wrap(x: np.ndarray, start: float, seconds: float) -> np.ndarray:
    """`seconds` of a recording from `start`, going round to its beginning when it ends."""
    return np.take(x, np.arange(sec(start), sec(start) + sec(seconds)), axis=0, mode="wrap")


def fade(x: np.ndarray, fade_in: float = 0.0, fade_out: float = 0.0) -> np.ndarray:
    y = x.astype(np.float32, copy=True)
    for n, rising in ((min(sec(fade_in), len(y)), True), (min(sec(fade_out), len(y)), False)):
        if n <= 0:
            continue
        ramp = (np.sin(np.linspace(0, np.pi / 2, n)) ** 2).reshape(-1, *([1] * (y.ndim - 1)))
        if rising:
            y[:n] *= ramp
        else:
            y[-n:] *= ramp[::-1]
    return y


def trim_silence(x: np.ndarray, threshold_db: float = -50, keep: float = 0.002) -> np.ndarray:
    level = np.abs(x).max(axis=1)
    loud = np.where(level > level.max() * db(threshold_db))[0]
    return x[max(0, loud[0] - sec(keep)): loud[-1] + 1].copy()


def pitch(x: np.ndarray, ratio: float) -> np.ndarray:
    """Transposes by resampling (ratio 2 = an octave up, and half as long), like a tape played faster."""
    f = Fraction(ratio).limit_denominator(400)
    return signal.resample_poly(x, f.denominator, f.numerator, axis=0).astype(np.float32)


def semitones(n: float) -> float:
    return 2 ** (n / 12)


def filt(x: np.ndarray, kind: str, freq, order: int = 2) -> np.ndarray:
    sos = signal.butter(order, freq, btype=kind, fs=SR, output="sos")
    return signal.sosfilt(sos, x, axis=0).astype(np.float32)


def eq(x: np.ndarray, freq: float, gain_db: float, q: float = 0.7) -> np.ndarray:
    """Peaking equaliser (RBJ cookbook)."""
    a = 10 ** (gain_db / 40)
    w = 2 * np.pi * freq / SR
    alpha = np.sin(w) / (2 * q)
    b = [1 + alpha * a, -2 * np.cos(w), 1 - alpha * a]
    den = [1 + alpha / a, -2 * np.cos(w), 1 - alpha / a]
    return signal.lfilter(b, den, x, axis=0).astype(np.float32)


def mix(length: float, *layers: tuple[float, np.ndarray, float]) -> np.ndarray:
    """Places (start seconds, sound, gain dB) layers on a timeline of `length` seconds. Each layer's edges are
    smoothed over a few milliseconds, so that no layer starts or stops with a click."""
    out = silence(length)
    for start, x, gain in layers:
        x = fade(stereo(x), 0.001, min(0.012, len(x) / SR / 4))
        i = sec(start)
        n = min(len(x), len(out) - i)
        out[i:i + n] += x[:n] * db(gain)
    return out


def pan(x: np.ndarray, p: float) -> np.ndarray:
    """A sound folded to mono and placed in the stereo field, from -1 (left) to 1 (right), equal power."""
    a = (p + 1) * np.pi / 4
    m = stereo(x).mean(axis=1)
    return (np.stack([m * np.cos(a), m * np.sin(a)], axis=1) * np.sqrt(2)).astype(np.float32)


def balance(x: np.ndarray, p: float) -> np.ndarray:
    """Moves a stereo sound towards one side (-1 left, 1 right) and keeps its width."""
    return (x * np.array([min(1, 1 - p), min(1, 1 + p)], np.float32)).astype(np.float32)


def widen(x: np.ndarray, amount: float) -> np.ndarray:
    mid, side = x.mean(axis=1), (x[:, 0] - x[:, 1]) / 2
    return np.stack([mid + side * amount, mid - side * amount], axis=1).astype(np.float32)


def noise(seconds: float) -> np.ndarray:
    return rng.standard_normal((sec(seconds), 2)).astype(np.float32)


def envelope(seconds: float, attack: float, tau: float) -> np.ndarray:
    """Linear attack, exponential decay (time constant tau), tapered to exactly zero at the end."""
    t = np.arange(sec(seconds)) / SR
    e = np.minimum(1, t / max(attack, 1e-4)) * np.exp(-np.maximum(0, t - attack) / tau)
    return fade(e.astype(np.float32), fade_out=min(0.03, seconds / 5))


def swept_band(x: np.ndarray, f_start: float, f_end: float, q_start: float, q_end: float, block: int = 128) -> np.ndarray:
    """Band-pass whose centre glides exponentially from f_start to f_end (block-wise, filter state carried over)."""
    out = np.empty_like(x)
    zi = np.zeros((1, 2, x.shape[1]))
    for i in range(0, len(x), block):
        k = i / max(1, len(x) - 1)
        b, a = signal.iirpeak(min(f_start * (f_end / f_start) ** k, SR * 0.45), q_start + (q_end - q_start) * k, fs=SR)
        out[i:i + block], zi = signal.sosfilt(signal.tf2sos(b, a), x[i:i + block], axis=0, zi=zi)
    return out


def tone(seconds: float, f0: float, f1: float | None = None, partials=((1, 1.0),), vibrato: float = 0.0) -> np.ndarray:
    """Sum of sine partials whose pitch glides exponentially from f0 to f1."""
    t = np.arange(sec(seconds)) / SR
    f1 = f0 if f1 is None else f1
    freq = f0 * (f1 / f0) ** (t / seconds) * (1 + vibrato * (t / seconds) * np.sin(2 * np.pi * 6 * t))
    phase = 2 * np.pi * np.cumsum(freq) / SR
    return sum(g * np.sin(r * phase) for r, g in partials).astype(np.float32)


def reverb(x: np.ndarray, rt60: float, wet_db: float, damp: float = 5000, predelay: float = 0.02,
           reflections: tuple[float, ...] = ()) -> np.ndarray:
    """Adds a synthetic room: decorrelated decaying noise (one per channel) after a few early reflections. The
    result keeps the input's length; the tail past the end is dropped."""
    n = sec(rt60 * 1.1)
    t = np.arange(n) / SR
    ir = rng.standard_normal((n, 2)) * np.exp(-6.91 * t / rt60)[:, None]
    ir = filt(ir, "lowpass", damp)
    ir[: sec(predelay)] = 0
    for d in reflections:
        ir[sec(d)] += rng.choice([-1, 1], 2) * 0.6 * np.exp(-6.91 * d / rt60) * np.sqrt(n / SR) * 10
    ir /= np.sqrt((ir ** 2).sum(axis=0))
    wet = np.stack([signal.fftconvolve(x[:, c], ir[:, c])[: len(x)] for c in range(2)], axis=1)
    return (x + wet * db(wet_db)).astype(np.float32)


def loudest(x: np.ndarray, seconds: float) -> float:
    """Start (seconds) of the loudest stretch of the given length."""
    e = np.concatenate([[0], np.cumsum((x.astype(np.float64) ** 2).mean(axis=1))])
    n = sec(seconds)
    return int(np.argmax(e[n:] - e[:-n])) / SR


def splice(a: np.ndarray, b: np.ndarray, xfade: float = 0.04) -> np.ndarray:
    """Joins two pieces of a steady sound with a crossfade, starting `b` where its waveform best matches the end of
    `a` (within 10 ms), so that the join neither dips nor flutters."""
    k, search = sec(xfade), sec(0.01)
    tail = a[-k:].mean(axis=1)
    match = [np.dot(tail, b[o:o + k].mean(axis=1)) / (np.linalg.norm(b[o:o + k]) + 1e-9) for o in range(search)]
    o = int(np.argmax(match))
    w = (np.sin(np.linspace(0, np.pi / 2, k)) ** 2)[:, None]
    return np.concatenate([a[:-k], a[-k:] * (1 - w) + b[o:o + k] * w, b[o + k:]])


def sustain(x: np.ndarray, seconds: float) -> np.ndarray:
    """Holds a steady sound longer by splicing copies of it end to end."""
    out = x.copy()
    while len(out) < sec(seconds):
        out = splice(out, x)
    return out[: sec(seconds)]


def thicken(x: np.ndarray, voices: int, spread: float, delay: float, centre: float = 1.0) -> np.ndarray:
    """Turns a few voices into a crowd: copies of the recording, each detuned, delayed and placed differently."""
    length = len(x) / SR / (centre * (1 - 3 * spread)) + delay
    out = silence(length)
    for _ in range(voices):
        v = pitch(x, float(np.clip(rng.normal(centre, spread), centre * (1 - 3 * spread), 2)))
        out += mix(length, (rng.uniform(0, delay), pan(v, rng.uniform(-0.9, 0.9)), rng.uniform(-6, 0)))
    return out / np.sqrt(voices)


def loop(x: np.ndarray, seconds: float) -> np.ndarray:
    """A seamless loop of `seconds`: its first 500 ms crossfade (equal power) with what follows its end."""
    n, k = sec(seconds), sec(LOOP_XFADE)
    a = np.sin(np.linspace(0, np.pi / 2, k))[:, None]
    out = x[:n].copy()
    out[:k] = x[:k] * a + x[n:n + k] * a[::-1]
    return out


# --- Loudness ------------------------------------------------------------------------------------------------------

def write_wav(path: Path, x: np.ndarray) -> None:
    wavfile.write(path, SR, x.astype(np.float32))


def measure(x: np.ndarray) -> tuple[float, float]:
    """Integrated loudness (LUFS) and true peak (dBTP) as ffmpeg's loudnorm measures them. Sounds shorter than
    loudnorm's 400 ms block are padded with silence (their loudness is then the block's)."""
    y = np.concatenate([x, silence(max(0.0, 0.5 - len(x) / SR))])
    with tempfile.TemporaryDirectory() as tmp:
        p = Path(tmp) / "m.wav"
        write_wav(p, y)
        err = subprocess.run(["ffmpeg", "-hide_banner", "-nostats", "-i", str(p), "-af", "loudnorm=print_format=json",
                              "-f", "null", "-"], capture_output=True, text=True, check=True).stderr
    j = json.loads(err[err.rindex("{"): err.rindex("}") + 1])
    return float(j["input_i"]), float(j["input_tp"])


def normalise(x: np.ndarray, lufs: float) -> np.ndarray:
    """Plain gain to the loudness target, held back if the true peak would pass the ceiling (short clicks)."""
    i, tp = measure(x)
    return (x * db(min(lufs - i, CEILING_DBTP - tp))).astype(np.float32)


def tame(x: np.ndarray, amount_db: float, release: float = 0.05, lookahead: float = 0.0015) -> np.ndarray:
    """Look-ahead peak limiter: brings the sharpest transients down by `amount_db` with a smooth gain (never
    clipping), so that the sound can be normalised louder."""
    level = np.abs(x).max(axis=1)
    need = np.minimum(1, level.max() * db(-amount_db) / np.maximum(level, 1e-9))
    k = sec(lookahead)
    held = ndimage.minimum_filter1d(need, 2 * k + 1)
    a = np.exp(-1 / (release * SR))
    gain = np.empty_like(held)
    g = 1.0
    for i, h in enumerate(held):  # falls at once, recovers over `release`
        g = h if h < g else a * g + (1 - a) * h
        gain[i] = g
    gain = ndimage.uniform_filter1d(gain, k + 1)  # the fall itself spread over the look-ahead
    return (x * gain[:, None]).astype(np.float32)


# --- Interface (Kenney, CC0) --------------------------------------------------------------------------------------

def ui(x: np.ndarray) -> np.ndarray:
    """Interface sounds keep no rumble under 120 Hz: phones cannot play it, and it eats the headroom."""
    return filt(x, "highpass", 120)


def sfx_tap():
    return ui(trim_silence(load("select_002")))


def sfx_back():
    # The sibling wooden tap a fourth lower: going back sounds like going forward, settled.
    return ui(pitch(trim_silence(load("select_001")), semitones(-5)))


def sfx_confirm():
    # Two glass taps a fifth apart, rising: a short, bright "yes".
    glass = trim_silence(load("glass_002"))
    return ui(mix(0.3, (0, glass, 0), (0.06, pitch(glass, 1.5), -2)))


def sfx_error():
    # Two soft drops falling a major third: "uh-oh", a no that does not scold.
    drop = trim_silence(load("drop_003"))
    return ui(mix(0.36, (0, drop, 0), (0.12, pitch(drop, semitones(-4)), 0)))


def sfx_coin():
    coins = load("coins")
    start = loudest(coins, 0.05) - 0.02
    return tame(ui(fade(cut(coins, start, start + 0.5), fade_out=0.25)), 6)


def sfx_swap():
    slide = load("card_slide")
    start = loudest(slide, 0.03) - 0.08
    return ui(fade(cut(slide, start, start + 0.4), fade_in=0.02, fade_out=0.2))


def whoosh(seconds: float, f_start: float, f_end: float, attack: float, tau: float) -> np.ndarray:
    return swept_band(noise(seconds), f_start, f_end, 1.2, 2.5) * envelope(seconds, attack, tau)[:, None]


def sfx_card_flip():
    # The air of a card turning over, then its snap on the table.
    place = load("card_place")
    snap_at = loudest(place, 0.02) - 0.03
    snap = fade(cut(place, snap_at, snap_at + 0.3), fade_out=0.15)
    return tame(ui(mix(0.45, (0, whoosh(0.17, 900, 4500, 0.1, 0.05), -10), (0.12, snap, 0))), 5)


# --- Pack opening (synthesised, with Kenney's pack recordings) ----------------------------------------------------

def sfx_pack_shake():
    # Foil and cards rattling at 14 Hz over a low rumble: the pack trembles in the hand.
    rustle = np.concatenate([trim_silence(load("pack_rustle_1")), trim_silence(load("pack_rustle_2"))])[: sec(1.2)]
    d = len(rustle) / SR
    t = np.arange(len(rustle)) / SR
    tremor = (0.35 + 0.65 * np.abs(np.sin(np.pi * 14 * t)) ** 1.5)[:, None]
    rumble = filt(noise(d), "bandpass", (40, 160)) * (0.6 + 0.4 * np.sin(2 * np.pi * 14 * t))[:, None]
    return tame(fade(mix(d, (0, rustle * tremor, 0), (0, rumble, -10)), fade_in=0.06, fade_out=0.25), 3)


def sfx_riser():
    # Filtered noise sweeping up nearly five octaves and a gliding chord (root, fifth, octave), gathering speed.
    d = 2.4
    t = np.arange(sec(d)) / SR
    grow = ((t / d) ** 2.2)[:, None]
    air = swept_band(filt(noise(d), "highpass", 120), 250, 7000, 1.5, 4.5) * grow
    chord = sum(g * stereo(tone(d, 98 * r * (1 + det), 784 * r * (1 + det), ((1, 1), (2, 0.25)), vibrato=0.006))
                for r, g in ((1, 1.0), (1.5, 0.45), (2, 0.35)) for det in (-0.002, 0.002))
    chord = np.stack([chord[:, 0], np.roll(chord[:, 1], sec(0.004))], axis=1) * grow
    return fade(mix(d, (0, air, -4), (0, chord, -12)), fade_in=0.2, fade_out=0.03)


def boom(seconds: float, f0: float, f1: float, tau: float) -> np.ndarray:
    """A low hit: a falling sine with saturation harmonics, so that phone speakers still suggest it."""
    return stereo(np.tanh(2.5 * tone(seconds, f0, f1, ((1, 1), (2, 0.3), (3, 0.12)))) * envelope(seconds, 0.003, tau))


def thud(seconds: float, lo: float, hi: float, tau: float) -> np.ndarray:
    return filt(noise(seconds), "bandpass", (lo, hi)) * envelope(seconds, 0.001, tau)[:, None]


def crack(seconds: float = 0.04, cutoff: float = 2500) -> np.ndarray:
    return filt(noise(seconds), "highpass", cutoff) * envelope(seconds, 0.0005, 0.006)[:, None]


def sfx_foil_cut():
    # One bite of the blades in the foil. The game plays them one after the other as the cut goes, higher and higher:
    # a dense crackle, the sheet ringing thinly, and the shear of the recorded pack under them.
    d = 0.24
    t = np.arange(sec(d)) / SR
    grains = np.zeros(len(t))
    at = np.sort(rng.uniform(0, 0.17, 95))
    for start in at:
        i, n = sec(start), sec(rng.uniform(0.0006, 0.0024))
        burst = rng.standard_normal(n) * np.exp(-np.arange(n) / (n * 0.35))
        grains[i : i + n] += burst[: len(grains) - i] * rng.uniform(0.25, 1.0) ** 1.6
    bite = (1 - np.exp(-t / 0.004)) * np.exp(-((t / 0.12) ** 2.4))
    crackle = filt(widen(stereo(grains * bite), 1.2), "bandpass", (1900, 11000))
    ring = tone(d, 3150, 3420, partials=((1, 1.0), (1.47, 0.6), (2.09, 0.35))) * envelope(d, 0.002, 0.035)
    src = load("pack_open")
    peak = loudest(src, 0.05)
    shear = pitch(fade(cut(src, peak - 0.03, peak + 0.2), fade_out=0.08), semitones(5))
    return tame(ui(fade(mix(d, (0, crackle, 0), (0, ring, -24), (0, shear, -3)), fade_out=0.07)), 6)


def sfx_pack_burst():
    # The foil tears, the air rushes out, a low hit lands; a short hall tail binds the three.
    d = 1.9
    tear_src = load("pack_open")
    at = loudest(tear_src, 0.05) - 0.03
    tear = fade(cut(tear_src, at, at + 0.4), fade_out=0.15)
    dry = mix(d, (0, crack(), -8), (0, whoosh(0.9, 6000, 500, 0.004, 0.2), -3), (0, boom(1.2, 62, 36, 0.3), -13),
              (0, boom(0.35, 160, 90, 0.08), -6), (0, thud(0.3, 200, 1500, 0.05), 0), (0, tear, 4))
    return tame(fade(reverb(dry, 1.6, -13, damp=3500, reflections=(0.023, 0.037)), fade_out=0.3), 4)


def bell(seconds: float, f: float, tau: float) -> np.ndarray:
    """FM bell: a modulator at 3.5 times the pitch whose depth fades faster than the note (bright strike, round
    decay)."""
    t = np.arange(sec(seconds)) / SR
    index = 2.2 * np.exp(-t / (tau * 0.35))
    x = np.sin(2 * np.pi * f * t + index * np.sin(2 * np.pi * 3.5 * f * t))
    return (x * envelope(seconds, 0.003, tau)).astype(np.float32)


def sfx_reveal_impact():
    # A cinematic hit that phones can play too: the sub drop, a body thump above it, a slam and a crack, and an E
    # chord ringing in the hall.
    d = 2.2
    # The ringing layers last the whole sound and die out in its final fade instead of being cut short.
    ring = sum(stereo(bell(d - 0.005, f, 0.6)) for f in (164.8, 246.9, 329.6, 493.9)) / 4
    dry = mix(d, (0, boom(d, 78, 41, 0.5), -10), (0, boom(0.6, 180, 95, 0.12), -4), (0, thud(0.5, 150, 1200, 0.07), 3),
              (0, thud(0.12, 600, 3500, 0.025), 0), (0, crack(0.05, 3000), -6), (0.005, ring, -5))
    return tame(fade(reverb(dry, 2.0, -11, damp=2500, reflections=(0.031, 0.047, 0.061)), fade_out=0.4), 6)


def pings(seconds: float, count: int, notes: list[float], spread: float) -> np.ndarray:
    """Small glass bells (a partial at 2.76 times, like struck glass) scattered in time and across the stereo
    field."""
    layers = []
    for s in np.sort(rng.exponential(spread, count)):
        ring = rng.uniform(0.08, 0.25)
        length = min(0.003 + 5 * ring, seconds - s)
        if length < 0.1:
            continue
        p = tone(length, rng.choice(notes), partials=((1, 1.0), (2.76, 0.18))) * envelope(length, 0.002, ring)
        layers.append((s, pan(p, rng.uniform(-0.8, 0.8)), rng.uniform(-9, 0)))
    return mix(seconds, *layers)


E_MAJOR_HIGH = [1318.5, 1661.2, 1975.5, 2217.5, 2637.0, 2960.0, 3951.1]


def sfx_sparkle():
    d = 1.8
    air = filt(noise(d), "highpass", 7000) * envelope(d, 0.05, 0.5)[:, None]
    dry = mix(d, (0, pings(d, 26, E_MAJOR_HIGH, 0.35), 0), (0, air, -30))
    return fade(reverb(dry, 1.2, -14, damp=7000), fade_out=0.3)


def sfx_levelup():
    # A rising E major arpeggio of bells landing on a chord, sparkles over it and a soft low swell under it.
    d = 2.4
    notes = [659.3, 830.6, 987.8, 1318.5]
    arpeggio = [(0.09 * i, pan(bell(1.0, f, 0.35), (-0.3, -0.1, 0.1, 0.3)[i]), -3) for i, f in enumerate(notes)]
    chord = sum(stereo(bell(1.9, f, 0.7)) for f in (659.3, 987.8, 1318.5)) / 3
    swell = stereo(tone(2.0, 82.4, 82.4, ((1, 1), (2, 0.3))) * envelope(2.0, 0.08, 0.35))
    dry = mix(d, *arpeggio, (0.36, chord, -1), (0.33, pings(1.8, 14, E_MAJOR_HIGH, 0.4), -8), (0.3, swell, -10))
    return fade(reverb(dry, 1.6, -12, damp=6000), fade_out=0.4)


# --- Match (real recordings) ---------------------------------------------------------------------------------------

def whistle_blow() -> tuple[np.ndarray, float]:
    """The recorded blow and its length, without the gymnasium's long echo: outdoors a whistle stops dry."""
    x = load("whistle")
    level = np.abs(x).max(axis=1)
    on = np.where(level > level.max() * db(-20))[0]
    start, end = on[0] / SR - 0.005, on[-1] / SR
    return cut(x, start, end + 0.25), end - start


def sfx_whistle():
    blow, _ = whistle_blow()
    return fade(blow, fade_out=0.24)


def sfx_whistle_end():
    # Full time: two short blasts then a long one, blown a little harder (higher).
    blow, length = whistle_blow()
    short = fade(cut(blow, 0, 0.19), fade_out=0.04)
    steady = cut(blow, 0.1, length - 0.12)  # before the pitch falls as the breath stops
    long_blow = splice(splice(cut(blow, 0, 0.14), sustain(steady, 0.9)), cut(blow, length - 0.16))
    long_blow = fade(pitch(long_blow, 1.015), fade_out=0.2)
    return mix(2.1, (0, short, 0), (0.36, short, 0), (0.72, long_blow, 1))


def crowd(seconds: float, start: float) -> np.ndarray:
    """A big crowd made from the festival recording: three distant stretches of it, slightly detuned and spread
    left, centre and right, without the rumble under the voices, a little less boomy and a little brighter."""
    src = eq(eq(filt(load("festival_crowd"), "highpass", 200, order=4), 220, -3, 1.0), 2000, 4, 0.8)
    span = len(src) / SR
    layers = []
    for i, (ratio, side, gain) in enumerate(((1.0, 0, 0), (0.955, -0.6, -1.5), (1.045, 0.6, -1.5))):
        seg = pitch(wrap(src, (start + i * span / 3) % span, seconds * ratio + 0.05), ratio)
        layers.append((0, balance(seg, side), gain))
    return mix(seconds, *layers)


def stadium_hall(x: np.ndarray, wet_db: float = -10) -> np.ndarray:
    """The bowl: stands that send the sound back after 40 to 90 ms, and a long open tail."""
    return reverb(x, 1.8, wet_db, damp=4000, predelay=0.03, reflections=(0.043, 0.067, 0.089))


def sfx_goal_roar():
    # The stand explodes: many "aaah"s swell in a quarter of a second over a crowd that rises with them, then the
    # applause takes over and everything settles in five seconds.
    d = 6.0
    t = np.arange(sec(d)) / SR
    ahh = trim_silence(cut(load("ooh"), 2.8, 4.4), threshold_db=-35)
    roar = mix(d, (0, thicken(ahh, 28, 0.05, 0.3, 1.12), 0), (0.7, thicken(ahh, 20, 0.05, 0.8, 1.08), -3),
               (1.6, thicken(ahh, 14, 0.05, 0.8, 1.04), -7))
    rise = (np.minimum(1, t / 0.25) * np.exp(-np.maximum(0, t - 0.6) / 2.6))[:, None]
    applause_src = filt(load("slow_applause"), "highpass", 150)
    at = loudest(applause_src, 4)
    applause = mix(d, (0.3, fade(cut(applause_src, at, at + d), 0.4, 2), -2),
                   (0.6, fade(cut(load("concert_applause"), 20, 20 + d), 0.8, 2), -8))
    dry = mix(d, (0, roar, 0), (0, crowd(d, 12) * rise, -2), (0, applause, -4))
    return fade(widen(stadium_hall(dry, -8), 1.2), fade_in=0.01, fade_out=1.5)


def sfx_chance_ooh():
    # "Ooooh": the few voices of the recording multiplied into a stand, rising then falling with the near miss.
    d = 2.8
    t = np.arange(sec(d)) / SR
    ooh = trim_silence(cut(load("ooh"), 0, 2.4), threshold_db=-35)
    arc = (np.minimum(1, t / 0.35) * np.exp(-np.maximum(0, t - 0.9) / 0.8))[:, None]
    dry = mix(d, (0, thicken(ooh, 22, 0.035, 0.2), 0), (0, crowd(d, 33) * arc, -9))
    return fade(widen(stadium_hall(dry, -8), 1.2), fade_in=0.05, fade_out=0.6)


# --- Ambiences ----------------------------------------------------------------------------------------------------

def amb_stadium():
    # The crowd breathing slowly and two waves of applause, in the bowl's echo, wide.
    n = 40.0
    d = n + LOOP_XFADE
    t = np.arange(sec(d)) / SR
    breathe = (1 + 0.1 * np.sin(2 * np.pi * t / (n / 3)) + 0.05 * np.sin(2 * np.pi * t / (n / 5) + 1))[:, None]
    applause = filt(load("concert_applause"), "bandpass", (250, 6000))
    dry = mix(d, (0, crowd(d, 3) * breathe, 0), (8, fade(cut(applause, 10, 17), 2.5, 3.5), -15),
              (26, fade(cut(applause, 31, 37), 2, 3), -17))
    return loop(widen(stadium_hall(dry), 1.25), n)


def amb_menu():
    # The same crowd heard from inside the club house: the walls take the highs, the room adds its own echo.
    n = 32.0
    d = n + LOOP_XFADE
    muffled = filt(filt(crowd(d, 26), "lowpass", 1000, order=4), "highpass", 90)
    return loop(reverb(muffled, 1.2, -6, damp=1800, predelay=0.015), n)


def amb_tunnel():
    # Under the stand before kick-off: the crowd through the concrete above, voices down the corridor, a rumble.
    n = 24.0
    d = n + LOOP_XFADE
    above = filt(crowd(d, 40), "lowpass", 400, order=4)
    corridor = filt(wrap(load("festival_crowd"), 48, d), "bandpass", (250, 3000))
    rumble = filt(noise(d), "bandpass", (35, 90)) * 0.25
    dry = mix(d, (0, above, 0), (0, corridor, -14), (0, rumble, -8))
    return loop(reverb(dry, 0.9, -5, damp=2200, predelay=0.008, reflections=(0.009, 0.014, 0.021)), n)


# --- Output --------------------------------------------------------------------------------------------------------

SFX = {
    "tap": sfx_tap, "confirm": sfx_confirm, "back": sfx_back, "error": sfx_error, "coin": sfx_coin,
    "swap": sfx_swap, "card_flip": sfx_card_flip, "pack_shake": sfx_pack_shake, "pack_burst": sfx_pack_burst,
    "riser": sfx_riser, "reveal_impact": sfx_reveal_impact, "sparkle": sfx_sparkle, "whistle": sfx_whistle,
    "whistle_end": sfx_whistle_end, "goal_roar": sfx_goal_roar, "chance_ooh": sfx_chance_ooh, "levelup": sfx_levelup,
    "foil_cut": sfx_foil_cut,
}
AMBIENCES = {"menu": amb_menu, "stadium": amb_stadium, "tunnel": amb_tunnel}
ALL_SYNTH = ["riser", "reveal_impact", "sparkle", "levelup"]  # made without any recording
SYNTH_LAYERS = ["card_flip", "pack_shake", "pack_burst", "foil_cut"]  # recordings with synthesised layers

BITEXACT = ["-fflags", "+bitexact", "-flags:a", "+bitexact", "-map_metadata", "-1"]


def encode(wav: Path, stem: Path, opus: list[str], mp3: list[str]) -> None:
    subprocess.run(["ffmpeg", "-y", "-v", "error", "-i", str(wav), *BITEXACT, "-c:a", "libopus", *opus,
                    "-compression_level", "10", "-application", "audio", f"{stem}.webm"], check=True)
    subprocess.run(["ffmpeg", "-y", "-v", "error", "-i", str(wav), *BITEXACT, "-c:a", "libmp3lame", *mp3, f"{stem}.mp3"],
                   check=True)


def spectrogram(path: Path, png: Path) -> None:
    subprocess.run(["ffmpeg", "-y", "-v", "error", "-i", str(path), "-lavfi",
                    "showspectrumpic=s=800x300:legend=1:fscale=log:scale=log:color=intensity", str(png)], check=True)


def credits() -> list[dict]:
    """One entry per work used, with the game sounds made from it; synthesis is credited to the game."""
    works: dict[str, dict] = {}
    for key, sounds in used.items():
        s = SOURCES[key]
        w = works.setdefault(s.page, {"title": s.title, "author": s.author, "link": s.page, "licence": s.licence,
                                      "sounds": set()})
        w["sounds"] |= sounds
    out = sorted(({**w, "sounds": sorted(w["sounds"])} for w in works.values()), key=lambda w: (w["author"], w["title"]))
    out.append({"title": "Montée, impact, scintillement, passage de niveau", "author": "FC Omnisport", "link": None,
                "licence": SYNTHESISED, "sounds": ALL_SYNTH})
    out.append({"title": "Souffles, grondements, foules multipliées et échos de stade", "author": "FC Omnisport",
                "link": None, "licence": SYNTHESISED,
                "sounds": sorted(SYNTH_LAYERS + ["goal_roar", "chance_ooh", *AMBIENCES])})
    return out


def main() -> None:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--spectrograms", type=Path, help="write a spectrogram of every sound into this folder")
    args = ap.parse_args()
    OUT.mkdir(parents=True, exist_ok=True)
    report = []

    with tempfile.TemporaryDirectory() as tmp:
        tmp = Path(tmp)
        parts, sprite, at = [silence(SPRITE_GAP)], {}, SPRITE_GAP
        for name, make in SFX.items():
            begin(name)
            x = normalise(fade(make(), 0.0005, 0.008), SFX_LUFS)  # no sound starts or ends on a click
            sprite[name] = [round(at * 1000), round(len(x) / SR * 1000)]
            parts += [x, silence(SPRITE_GAP)]
            at += len(x) / SR + SPRITE_GAP
            report.append((name, *measure(x), len(x) / SR))
            write_wav(tmp / f"{name}.wav", x)
        write_wav(tmp / "sfx.wav", np.concatenate(parts))
        encode(tmp / "sfx.wav", OUT / "sfx", ["-b:a", "96k", "-vbr", "on"], ["-q:a", "4"])
        (OUT / "sfx.json").write_text(json.dumps(sprite, separators=(", ", ": ")) + "\n")

        loops = {}
        for name, make in AMBIENCES.items():
            begin(name)
            x = normalise(make(), AMBIENCE_LUFS)
            write_wav(tmp / f"{name}.wav", x)
            write_wav(tmp / f"{name}-file.wav", np.concatenate([x[-sec(LOOP_PREROLL):], x, x[:sec(LOOP_POSTROLL)]]))
            encode(tmp / f"{name}-file.wav", OUT / name, ["-b:a", "80k", "-vbr", "off"], ["-b:a", "128k"])
            loops[name] = [round(LOOP_PREROLL * 1000), round(len(x) / SR * 1000)]
            report.append((name, *measure(x), len(x) / SR))
        (OUT / "ambiences.json").write_text(json.dumps(loops, separators=(", ", ": ")) + "\n")

        if args.spectrograms:
            args.spectrograms.mkdir(parents=True, exist_ok=True)
            for name in [*SFX, *AMBIENCES]:
                spectrogram(tmp / f"{name}.wav", args.spectrograms / f"{name}.png")

    (OUT / "credits.json").write_text(json.dumps(credits(), ensure_ascii=False, indent=2) + "\n")

    print(f"{'son':15s} {'LUFS':>7s} {'dBTP':>6s} {'durée':>7s}")
    for name, lufs, tp, d in report:
        print(f"{name:15s} {lufs:7.1f} {tp:6.1f} {d:6.2f}s")
    for f in sorted(OUT.iterdir()):
        print(f"{f.name:15s} {f.stat().st_size / 1e6:6.3f} Mo")


if __name__ == "__main__":
    main()
