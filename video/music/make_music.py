# -*- coding: utf-8 -*-
"""Synthesises the soundtrack for the DueNote story video (no samples, no third-party audio).

Usage: python music/make_music.py public/bgm.wav

The cue times below match the scene timings in src/timeline.ts.
"""
import sys
import numpy as np
from scipy.signal import butter, sosfilt, fftconvolve
from scipy.io import wavfile

SR = 44100
LENGTH = 45.0
rng = np.random.default_rng(7)
mix = np.zeros((int(SR * LENGTH) + SR, 2))


def midi(n):
    return 440.0 * 2 ** ((n - 69) / 12)


NOTE = {"C": 0, "C#": 1, "Db": 1, "D": 2, "D#": 3, "Eb": 3, "E": 4, "F": 5, "F#": 6, "Gb": 6,
        "G": 7, "G#": 8, "Ab": 8, "A": 9, "A#": 10, "Bb": 10, "B": 11}


def n(name):
    """'C4' -> midi number"""
    pitch, octave = name[:-1], int(name[-1])
    return 12 * (octave + 1) + NOTE[pitch]


def place(sig, t, gain=1.0, pan=0.0):
    i = int(t * SR)
    if i >= len(mix):
        return
    sig = sig[: len(mix) - i]
    l, r = np.cos((pan + 1) * np.pi / 4), np.sin((pan + 1) * np.pi / 4)
    mix[i:i + len(sig), 0] += sig * gain * l * 1.414
    mix[i:i + len(sig), 1] += sig * gain * r * 1.414


def tt(d):
    return np.arange(int(d * SR)) / SR


def lp(x, f, order=2):
    return sosfilt(butter(order, f, "low", fs=SR, output="sos"), x)


def hp(x, f, order=2):
    return sosfilt(butter(order, f, "high", fs=SR, output="sos"), x)


def bp(x, lo, hi, order=2):
    return sosfilt(butter(order, [lo, hi], "band", fs=SR, output="sos"), x)


# ---------- instruments ----------
def piano(m, d=2.5, vel=0.5):
    t = tt(d)
    f = midi(m)
    s = np.zeros_like(t)
    for k, a in enumerate([1, 0.5, 0.28, 0.16, 0.09, 0.05], start=1):
        detune = 1 + 0.0004 * k * k
        s += a * np.sin(2 * np.pi * f * k * detune * t) * np.exp(-t * (1.2 + 0.9 * k))
    att = np.minimum(1, t / 0.004)
    hammer = bp(rng.standard_normal(len(t)), 1500, 5000) * np.exp(-t * 90) * 0.05
    return (s * att + hammer) * vel * 0.35


def pluck(m, d=0.6, vel=0.5, bright=0.5):
    f = midi(m)
    N = int(SR / f)
    buf = rng.uniform(-1, 1, N)
    out = np.zeros(int(d * SR))
    for i in range(len(out)):
        out[i] = buf[i % N]
        buf[i % N] = 0.996 * (bright * buf[i % N] + (1 - bright) * 0.5 * (buf[i % N] + buf[(i + 1) % N]))
    return out * np.exp(-tt(d) * 3) * vel * 0.5


def pad(ms, d, vel=0.25, attack=0.8, release=1.0, cutoff=1800):
    t = tt(d)
    s = np.zeros_like(t)
    for m in ms:
        f = midi(m)
        for det in (-0.12, 0.0, 0.11):
            ph = rng.uniform(0, 1)
            s += 2 * (((f * (1 + det / 100) * t) + ph) % 1) - 1
    s = lp(s / (3 * len(ms)), cutoff)
    env = np.minimum(1, t / attack) * np.minimum(1, (d - t) / release).clip(0)
    return s * env * vel


def bass(m, d=0.4, vel=0.6):
    t = tt(d)
    f = midi(m)
    s = np.sin(2 * np.pi * f * t) + 0.3 * np.sin(4 * np.pi * f * t)
    s = np.tanh(1.6 * s)
    env = np.minimum(1, t / 0.005) * np.exp(-t * 4)
    return s * env * vel * 0.5


def kick(vel=0.8):
    t = tt(0.45)
    f = 45 + 90 * np.exp(-t * 30)
    ph = 2 * np.pi * np.cumsum(f) / SR
    return np.sin(ph) * np.exp(-t * 9) * vel


def hat(vel=0.2, d=0.05):
    t = tt(d)
    return hp(rng.standard_normal(len(t)), 7000) * np.exp(-t * 80) * vel


def clap(vel=0.35):
    t = tt(0.25)
    x = bp(rng.standard_normal(len(t)), 900, 3500)
    env = np.exp(-t * 25) + 0.6 * np.exp(-((t - 0.012) % 0.011) * 400) * (t < 0.035)
    return x * env * vel


def tick(vel=0.35, high=True):
    t = tt(0.06)
    x = bp(rng.standard_normal(len(t)), 2500 if high else 1200, 6000 if high else 2600, 4)
    body = np.sin(2 * np.pi * (2100 if high else 1300) * t) * 0.4
    return (x + body) * np.exp(-t * 160) * vel


def whoosh(d=0.6, vel=0.4, up=True):
    t = tt(d)
    x = rng.standard_normal(len(t))
    out = np.zeros_like(x)
    steps = 24
    seglen = len(x) // steps
    for i in range(steps):
        frac = i / steps if up else 1 - i / steps
        c = 400 + 5000 * frac
        sl = slice(i * seglen, (i + 1) * seglen + 200)
        out[sl] += bp(x[sl], c * 0.6, c * 1.4)[: len(out[sl])]
    env = np.sin(np.pi * t / d) ** 2
    return out * env * vel


def bell(m, d=3.0, vel=0.3):
    t = tt(d)
    f = midi(m)
    s = np.zeros_like(t)
    for ratio, a, dec in [(1, 1, 1.2), (2.76, 0.45, 2.5), (5.4, 0.25, 4), (8.93, 0.12, 6)]:
        s += a * np.sin(2 * np.pi * f * ratio * t) * np.exp(-t * dec)
    return s * np.minimum(1, t / 0.002) * vel * 0.35


def boom(vel=0.9):
    t = tt(2.5)
    f = 30 + 60 * np.exp(-t * 6)
    ph = 2 * np.pi * np.cumsum(f) / SR
    return np.sin(ph) * np.exp(-t * 1.6) * vel


def reverse_cymbal(d=2.0, vel=0.35):
    t = tt(d)
    x = hp(rng.standard_normal(len(t)), 3000)
    return x * (t / d) ** 3 * vel


def riser(d=2.0, vel=0.2, f0=200, f1=1200):
    t = tt(d)
    f = f0 * (f1 / f0) ** (t / d)
    ph = 2 * np.pi * np.cumsum(f) / SR
    s = (2 * ((ph / (2 * np.pi)) % 1) - 1)
    return lp(s, 3000) * (t / d) ** 2 * vel


def scratch(vel=0.5):
    t = tt(0.35)
    x = rng.standard_normal(len(t))
    wob = np.sin(2 * np.pi * 9 * t)
    out = np.zeros_like(x)
    seg = 400
    for i in range(0, len(x), seg):
        c = 1200 + 900 * wob[i]
        out[i:i + seg] = bp(x[i:i + seg], c * 0.7, c * 1.3)[: len(out[i:i + seg])]
    return out * np.exp(-t * 6) * vel


def trombone(m, d, vel=0.3, wobble=False, glide=0.0):
    t = tt(d)
    f = midi(m) * (1 + glide * t / d)
    if wobble:
        f = f * (1 + 0.025 * np.sin(2 * np.pi * 6 * t))
    ph = 2 * np.pi * np.cumsum(f) / SR
    s = sum(np.sin(k * ph) / k ** 1.2 for k in range(1, 9))
    s = lp(s, 1400)
    env = np.minimum(1, t / 0.04) * np.minimum(1, (d - t) / 0.08).clip(0)
    return s * env * vel


def shaker(vel=0.12):
    t = tt(0.08)
    return bp(rng.standard_normal(len(t)), 5000, 11000) * np.sin(np.pi * t / 0.08) * vel


# ---------- score ----------
# Act 1 (0 - 9.5s): a clock ticks; a soft question on piano.
for s in range(0, 10):
    place(tick(1.0, high=s % 2 == 0), s + 0.0, pan=0.3)
chords1 = [(2.0, ["A3", "C4", "E4", "G4", "B4"]), (4.0, ["F3", "A3", "C4", "E4", "G4"]),
           (6.0, ["G3", "B3", "D4", "E4", "A4"]), (8.0, ["E3", "G#3", "B3", "D4", "E4"])]
for t0, ch in chords1:
    place(pad([n(x) - 12 for x in ch[:3]], 2.3, vel=0.13, attack=0.6, release=0.8), t0)
    for i, x in enumerate(ch):
        place(piano(n(x), 2.6, vel=0.32), t0 + i * 0.16, pan=-0.3 + i * 0.15)
place(piano(n("E5"), 2.0, vel=0.3), 5.2)   # the teacher's "question" motif
place(piano(n("D5"), 2.0, vel=0.28), 5.6)
place(piano(n("G5"), 2.4, vel=0.32), 6.0)
place(riser(1.5, 0.12, 300, 900), 8.0)

# Act 2 (9.5 - 20s): the frantic search montage, 150 bpm.
B = 0.4
start = 9.5
prog = [("A2", ["A3", "C4", "E4"]), ("F2", ["F3", "A3", "C4"]), ("C3", ["C4", "E4", "G4"]), ("G2", ["G3", "B3", "D4"])]
beat = 0
t = start
while t < 19.6:
    bar = int((t - start) / (B * 4))
    root, tri = prog[bar % 4]
    place(kick(0.75), t)
    if beat % 2 == 1:
        place(clap(0.28), t, pan=0.1)
    for e in range(2):
        place(bass(n(root) + (12 if e else 0), 0.19, 0.55), t + e * B / 2)
        place(hat(0.12 + 0.06 * e), t + e * B / 2, pan=0.4)
    for s16 in range(4):
        note = n(tri[(beat * 4 + s16) % 3]) + 12 * (s16 % 2)
        place(pluck(note, 0.35, 0.35, bright=0.6), t + s16 * B / 4, pan=-0.4 + 0.25 * s16)
    beat += 1
    t = start + beat * B
# ticking that gets faster and faster
k = 0.0
iv = 0.4
while k < 10.0:
    place(tick(0.18, high=int(k / iv) % 2 == 0), start + k, pan=0.5)
    iv = max(0.08, iv * 0.94)
    k += iv
# whooshes where the timezone tags slam in (see TAG_TIMES in timeline.ts)
for i, th in enumerate([10.3, 11.1, 11.9, 12.7, 13.5, 14.3, 15.1, 15.9, 16.7]):
    place(whoosh(0.45, 0.32, up=True), th - 0.3, pan=(-1) ** i * 0.5)
place(riser(2.0, 0.25, 220, 1800), 17.6)
place(reverse_cymbal(1.2, 0.2), 18.4)

# Act 3 (20 - 27s): run back, "I found it ages ago", record scratch, sad trombone.
for i, x in enumerate(["C4", "E4", "G4", "C5", "E5", "G5"]):
    place(pluck(n(x), 0.3, 0.4, bright=0.7), 19.7 + i * 0.12)
place(kick(0.6), 19.7)
place(scratch(1.6), 22.15)
for s in range(23, 27):
    place(tick(0.6, high=s % 2 == 0), s + 0.0, pan=0.3)
# wah wah wah waaah
place(trombone(n("D4"), 0.45, 0.12), 24.0)
place(trombone(n("C#4"), 0.45, 0.12), 24.5)
place(trombone(n("C4"), 0.45, 0.12), 25.0)
place(trombone(n("B3"), 1.3, 0.13, wobble=True), 25.5)

# Act 4 (27 - 31.5s): DueNote arrives.
place(reverse_cymbal(2.0, 0.4), 27.0)
place(riser(2.0, 0.18, 150, 1500), 27.0)
place(boom(0.9), 29.0)
place(pad([n("C3"), n("G3"), n("C4"), n("E4"), n("G4")], 3.2, vel=0.3, attack=0.05, release=1.6, cutoff=3000), 29.0)
for i, x in enumerate(["C5", "E5", "G5", "C6"]):
    place(bell(n(x), 3.0, 0.32), 29.0 + i * 0.09, pan=-0.3 + 0.2 * i)
place(hat(0.25, 0.3), 29.0)

# Act 5 (31.5 - 39.5s): the next day, an easy groove, 110 bpm.
B2 = 60 / 110
start = 31.6
prog2 = [("C3", ["C4", "E4", "G4", "B4"]), ("G2", ["B3", "D4", "G4", "A4"]), ("A2", ["A3", "C4", "E4", "G4"]), ("F2", ["A3", "C4", "F4", "G4"])]
beat = 0
t = start
while t < 39.4:
    bar = beat // 4
    root, ch = prog2[bar % 4]
    if beat % 4 == 0:
        for i, x in enumerate(ch):
            place(piano(n(x), 2.2, 0.26), t + i * 0.02, pan=-0.2 + 0.13 * i)
    if beat % 2 == 0:
        place(kick(0.5), t)
    else:
        place(clap(0.16), t)
    place(bass(n(root), 0.5, 0.5), t)
    place(shaker(0.1), t + B2 / 2, pan=0.5)
    place(shaker(0.06), t, pan=0.5)
    beat += 1
    t = start + beat * B2
place(bell(n("A5"), 1.6, 0.3), 35.0)   # the instant answer
place(bell(n("E6"), 1.6, 0.25), 35.12)
for i, x in enumerate(["G5", "C6", "E6"]):
    place(bell(n(x), 1.2, 0.18), 37.0 + i * 0.08, pan=0.4)

# Act 6 (39.5 - 45s): end card.
place(pad([n("F3"), n("A3"), n("C4"), n("E4")], 2.4, vel=0.2, attack=0.3, release=1.0), 39.5)
place(pad([n("C3"), n("G3"), n("C4"), n("E4"), n("G4")], 3.6, vel=0.22, attack=0.6, release=2.5), 41.5)
for i, x in enumerate(["F4", "A4", "C5", "E5"]):
    place(piano(n(x), 2.5, 0.28), 39.5 + i * 0.2)
for i, x in enumerate(["C5", "E5", "G5", "C6", "G5"]):
    place(piano(n(x), 3.0, 0.26), 41.5 + i * 0.25)
place(bell(n("C6"), 3.5, 0.2), 42.8)

# ---------- master ----------
ir_t = tt(2.4)
ir = rng.standard_normal((len(ir_t), 2)) * np.exp(-ir_t * 2.6)[:, None]
ir = np.stack([lp(ir[:, 0], 6000), lp(ir[:, 1], 6000)], axis=1)
wet = np.stack([fftconvolve(mix[:, c], ir[:, c])[: len(mix)] for c in range(2)], axis=1)
out = mix + wet * 0.09
out = out[: int(SR * LENGTH)]
fade_in = np.minimum(1, tt(LENGTH) / 0.05)
fade_out = np.clip((LENGTH - tt(LENGTH)) / 2.5, 0, 1)
out *= (fade_in * fade_out)[:, None]
out /= np.percentile(np.abs(out), 99.9) / 0.7   # level by near-peak, not by one stray spike
out = np.tanh(out)                                # soft limiter for the few peaks above that
out /= np.max(np.abs(out)) / 0.89
wavfile.write(sys.argv[1] if len(sys.argv) > 1 else "bgm.wav", SR, (out * 32767).astype(np.int16))
print("wrote", LENGTH, "s")
