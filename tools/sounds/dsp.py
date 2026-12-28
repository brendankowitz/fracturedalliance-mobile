"""What every sound is built from: noise, filters, things that are struck, plucked or crumble, rooms, and how loud it all is.
Numpy only. A sound is an array at RATE, and nothing here is louder or quieter by chance: whoever wants noise brings the generator."""
import numpy as np

RATE = 44100
TAU = 2 * np.pi

def span(seconds): return int(round(seconds * RATE))
def clock(seconds): return np.arange(span(seconds)) / RATE
def db(x): return 10 ** (x / 20)

def mix(seconds, *layers):
    """Layers are (seconds after the start, sound, gain). What reaches over the end is cut, so leave room for it."""
    out = np.zeros(span(seconds))
    for at, sound, gain in layers:
        start = span(at)
        n = min(len(sound), len(out) - start)
        if n > 0: out[start:start + n] += gain * sound[:n]
    return out

# Shapes over time

def decay(seconds, t60, attack=0.0005):
    """Struck: there almost at once, and 60 dB down after t60."""
    t = clock(seconds)
    return np.minimum(1, t / attack) * 10 ** (-3 * t / t60)

def shape(seconds, *points):
    """Through (seconds, value) points, with soft corners."""
    t = clock(seconds)
    at, to = zip(*points)
    out = np.interp(t, at, to)
    n = max(1, span(0.004))
    kernel = np.hanning(n + 2)[1:-1]
    return np.convolve(np.pad(out, n, mode='edge'), kernel / kernel.sum(), 'same')[n:-n]

def glide(seconds, start, end, bend=1.0):
    """From one pitch to another, by ear. With a bend above 1 most of the way is behind it early."""
    t = np.linspace(0, 1, span(seconds))
    return start * (end / start) ** (1 - (1 - t) ** bend)

def wander(rng, seconds, speed, depth):
    """1, give or take a depth, as slowly as a hand that is not quite steady."""
    n = max(4, int(seconds * speed) + 3)
    knots = rng.standard_normal(n)
    t = np.linspace(0, n - 1.001, span(seconds))
    i, f = t.astype(int), t % 1
    f = f * f * (3 - 2 * f)
    return 1 + depth * (knots[i] * (1 - f) + knots[np.minimum(i + 1, n - 1)] * f)

# Raw sound

def noise(rng, seconds): return rng.standard_normal(span(seconds)) * 0.3

def tone(freq, seconds=None, phase=0.0):
    """A sine. The pitch may be a curve."""
    f = np.full(span(seconds), float(freq)) if np.isscalar(freq) else freq
    return np.sin(phase + TAU * np.cumsum(f) / RATE)

def buzz(freq, bright, most=60):
    """A row of harmonics that falls off gently, and stops before it would fold back. For whatever turns, honks or hums."""
    out = np.zeros(len(freq))
    turn = TAU * np.cumsum(freq) / RATE
    for k in range(1, most + 1):
        room = np.clip((15000 - k * freq) / 2000, 0, 1)
        if room.max() == 0: break
        out += room * np.sin(k * turn + k * k * 0.7) * bright ** (k - 1) / k ** 0.5
    return out

# Filters

def biquad(x, kind, freq, q=0.707):
    """One pole pair that stays where it is, worked out over the whole sound at once."""
    w, n = TAU * freq / RATE, 2 ** int(np.ceil(np.log2(len(x) + RATE // 2)))
    alpha, c = np.sin(w) / (2 * q), np.cos(w)
    b = {'low': ((1 - c) / 2, 1 - c, (1 - c) / 2), 'high': ((1 + c) / 2, -1 - c, (1 + c) / 2), 'band': (alpha, 0, -alpha)}[kind]
    z = np.exp(-1j * TAU * np.arange(n // 2 + 1) / n)
    h = (b[0] + b[1] * z + b[2] * z * z) / (1 + alpha - 2 * c * z + (1 - alpha) * z * z)
    return np.fft.irfft(np.fft.rfft(x, n) * h, n)[:len(x)]

def low(x, freq, q=0.707): return biquad(x, 'low', freq, q)
def high(x, freq, q=0.707): return biquad(x, 'high', freq, q)
def band(x, freq, q=1.0): return biquad(x, 'band', freq, q)

def sweep(x, freq, q=0.8, kind='low'):
    """A filter that moves, one sample after another."""
    g = np.tan(np.pi * np.clip(freq, 20, 18000) / RATE)
    if np.isscalar(g): g = np.full(len(x), g)
    k, out = 1 / q, np.empty(len(x))
    s1 = s2 = 0.0
    a = 1 / (1 + g * (g + k))
    for i, (v, gi, ai) in enumerate(zip(x.tolist(), g.tolist(), a.tolist())):
        bp = ai * (s1 + gi * (v - s2))
        lp = s2 + gi * bp
        s1, s2 = 2 * bp - s1, 2 * lp - s2
        out[i] = lp if kind == 'low' else k * bp if kind == 'band' else v - k * bp - lp
    return out

def drive(x, much):
    """Pushed until it bends. This is what lets a phone that has no bass tell of a low note, by its overtones."""
    return np.tanh(x * much) / np.tanh(much)

def convolve(x, y):
    n = len(x) + len(y) - 1
    m = 2 ** int(np.ceil(np.log2(n)))
    return np.fft.irfft(np.fft.rfft(x, m) * np.fft.rfft(y, m), m)[:n]

# Things

# Where the overtones of a thing lie above its lowest note.
BAR = (1, 2.756, 5.404, 8.933)
GLASS = (1, 2.32, 4.25, 6.63, 9.38)
WOOD = (1, 2.57, 4.95, 7.1)
BELL = (0.5, 1, 1.19, 1.5, 2, 2.51, 3.01, 4.1)
PLATE = (1, 1.47, 2.09, 2.56, 3.21, 3.87, 4.66, 5.93, 7.18, 8.4)
STONE = (1, 1.38, 1.92, 2.71, 3.4, 4.63, 6.1)

def struck(rng, note, ratios, seconds, t60, dull=1.0, soft=0.0008, uneven=0.0, bend=None):
    """A thing that rings when it is hit. The higher an overtone, the sooner it is gone (`dull`), and the softer the hammer, the
    fewer of them there are (`soft`, seconds of contact). `uneven` puts each a little off, as no two stones are the same."""
    t = clock(seconds)
    turn = t if bend is None else np.cumsum(bend) / RATE
    out = np.zeros(len(t))
    for n, ratio in enumerate(ratios):
        r = ratio * (1 + uneven * rng.standard_normal())
        f = note * r
        if f > 16000: continue
        strength = (1 + uneven * 2 * rng.standard_normal()) / (1 + n * 0.45) / (1 + (f * soft * 2.2) ** 2)
        out += strength * np.sin(TAU * f * turn) * 10 ** (-3 * t / (t60 * r ** -dull if r > 1 else t60))
    return out * np.minimum(1, t / max(soft, 0.0003))

def contact(rng, seconds, freq, t60):
    """The touch itself, before anything rings."""
    return low(noise(rng, seconds), freq) * decay(seconds, t60, 0.0003)

def thump(start, end, seconds, t60, much=2.0, attack=0.002):
    """Weight. It falls quickly to its lowest. A phone cannot say that, so it is driven to one side, which gives it every overtone, and what only a large speaker has is held back."""
    x = tone(glide(seconds, start, end, 2.5)) * decay(seconds, t60, attack)
    x = np.tanh(x * much + 0.5) - np.tanh(0.5)
    return 0.4 * x + 1.5 * high(x, 230)

def plucked(rng, note, seconds, damp=0.5, ring=0.996, soft=3000):
    """Karplus and Strong's string: a burst that goes round and round and loses its edge."""
    period = RATE / note - damp
    n = int(period)
    part = period - n
    line = low(rng.uniform(-1, 1, max(n, 8) * 4), soft)[-n - 1:]
    out = np.zeros(span(seconds))
    line = list(line - line.mean())
    size, at, last, before = len(line), 0, 0.0, 0.0
    for i in range(len(out)):
        here = line[at]
        # First the part of a sample that is over, then the loss.
        fine = here * (1 - part) + before * part
        before = here
        fresh = ring * ((1 - damp) * fine + damp * last)
        last = fine
        line[at] = fresh
        at = (at + 1) % size
        out[i] = here
    return out

def crumble(rng, seconds, count, notes, t60=0.03, when=1.6, ratios=STONE, hard=0.0004):
    """Bits that come down: many at first, then fewer, and the small ones fly furthest."""
    out = np.zeros(span(seconds))
    for _ in range(count):
        far = rng.random() ** when
        note = np.exp(rng.uniform(np.log(notes[0]), np.log(notes[1])))
        t = t60 * rng.uniform(0.6, 1.5)
        bit = struck(rng, note, ratios[:4], min(t * 1.2, seconds), t, 0.7, hard, 0.06)
        start = int(far * (len(out) - len(bit)))
        if start < 0: continue
        out[start:start + len(bit)] += bit * rng.uniform(0.35, 1) * (1 - 0.7 * far)
    return out

def crackle(rng, seconds, often, freq=3000, q=0.7):
    """Single sparks, `often` a second. It may be a curve."""
    often = np.full(span(seconds), float(often)) if np.isscalar(often) else often
    hits = (rng.random(len(often)) < often / RATE) * rng.uniform(-1, 1, len(often))
    return band(hits, freq, q) * 6

def air(rng, seconds, start, end, q=1.0, kind='band', bend=1.0):
    return sweep(noise(rng, seconds), glide(seconds, start, end, bend), q, kind)

# Rooms

def room(rng, x, t60=0.35, wet=0.15, bright=4500, size=0.011, tail=None):
    """The tabletop world is small. A few walls answer first, then all of them at once, and the high notes die sooner."""
    seconds = t60 if tail is None else tail
    t = clock(seconds)
    ir = np.zeros(len(t))
    for share, f in ((1, bright), (0.8, bright / 3)):
        ir += share * low(rng.standard_normal(len(t)), f) * 10 ** (-3 * t / (t60 * (0.6 if f == bright else 1)))
    ir *= np.minimum(1, t / size)
    for n in range(5):
        at = span(size * (0.6 + n * 0.55 + rng.uniform(0, 0.3)))
        if at < len(ir): ir[at] += 6 * 0.7 ** n * rng.choice((-1, 1))
    ir = high(ir, 180)
    ir /= np.sqrt(np.sum(ir ** 2))
    out = wet * convolve(x, ir)
    out[:len(x)] += x
    return out

# How loud it is

def heard(x):
    """What is left of it on the speaker of a phone."""
    return high(high(x, 280), 280)
def loudness(x, window=0.1):
    """dB of its loudest tenth of a second on a phone, a little more for the pitches that the ear is keen on."""
    y = heard(x)
    y = y + 0.6 * high(y, 1800)
    n = span(window)
    y = np.pad(y, n)
    total = np.cumsum(y * y)
    return 10 * np.log10(max(1e-12, (total[n:] - total[:-n]).max() / n))
