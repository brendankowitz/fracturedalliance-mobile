"""Every sound of the game. The whole belt stands on a tabletop: clay, stone, metal and glass, set down by hand.
Each is a function of a generator and the number of the variant. SOUNDS at the end says how many there are, and how loud.
The names, the notes and the moments at which something happens are those of RECIPES in src/app/audio/synth.ts, which is heard until these have come."""
import numpy as np
from dsp import *

def some(rng, middle, off): return middle * (1 + rng.uniform(-off, off))
def notes_on(seconds, hits, make): return mix(seconds, *[(at, make(note, n), gain) for n, (at, note, gain) in enumerate(hits)])

# Under the thumb

def tap(rng, v):
    """A fingertip on a small wooden key with felt under it."""
    note = (430, 465, 405, 490)[v]
    key = mix(0.12, (0, struck(rng, note, WOOD, 0.12, 0.05, 0.6, 0.0009, 0.03), 1), (0, struck(rng, note * 1.9, WOOD[:3], 0.12, 0.03, 0.6, 0.0009, 0.05), 0.5), (0, contact(rng, 0.03, 2600, 0.02), 1.6))
    return room(rng, mix(0.12, (0, key, 1), (0.026, key, 0.13)), 0.06, 0.15, 2600)

def refuse(rng, v):
    """Two knocks on a pipe that is stopped up."""
    def knock(note, n):
        return drive(plucked(rng, note, 0.16, 0.62, 0.95, 2200) * 4 * decay(0.16, 0.17, 0.001), 1.6) + 0.5 * struck(rng, note * 2, WOOD, 0.16, 0.08, 1, 0.0015)
    return room(rng, notes_on(0.3, ((0, 185, 1), (0.1, 147, 1.1)), knock), 0.12, 0.12, 2500)

def place(rng, v):
    """A slab of metal comes down on rock, gives a little, and two bolts bite."""
    slab, bolts = (196, 214, 182)[v], (0.15, 0.225) if v != 1 else (0.14, 0.23)
    body = mix(0.46, (0, thump(170, 72, 0.2, 0.16, 2.4), 0.8), (0, struck(rng, slab, PLATE, 0.4, 0.26, 0.75, 0.0016, 0.03), 0.55),
               (0.003, struck(rng, 830, STONE, 0.1, 0.05, 0.8, 0.0006, 0.05), 0.4), (0, contact(rng, 0.06, 2600, 0.04), 1.3), (0.02, crumble(rng, 0.2, 7, (1500, 4200), 0.02), 0.25))
    def bolt(note, n):
        teeth = mix(0.06, *[(k * 0.011, struck(rng, note * (1 + k * 0.05), PLATE[:5], 0.045, 0.035, 0.6, 0.0004, 0.02), 1 - k * 0.2) for k in range(3)])
        return teeth
    return room(rng, body + notes_on(0.46, ((bolts[0], 1500, 0.4), (bolts[1], 1720, 0.34)), bolt), 0.2, 0.14, 3500)

def built(rng, v):
    """Two bars of a small iron xylophone, a fifth apart."""
    def bar(note, n): return struck(rng, note, BAR, 0.62, 0.55, 0.9, 0.0009) + 0.35 * tone(note / 2, 0.62) * decay(0.62, 0.2, 0.002) + 0.5 * contact(rng, 0.62, 3000, 0.012)
    return room(rng, notes_on(0.72, ((0, 440, 0.8), (0.085, 660, 1)), bar), 0.35, 0.14, 4000)

def dig(rng, v):
    """The bit takes one bite: a handful of quick teeth on rock, and some dust."""
    teeth, note = (6, 5, 7, 5)[v], (620, 700, 560, 660)[v]
    hits = [(n * some(rng, 0.0135, 0.12), struck(rng, some(rng, note, 0.08), STONE, 0.05, 0.03, 0.6, 0.0009, 0.05), 0.55 + 0.45 * np.sin(np.pi * (n + 1) / (teeth + 1))) for n in range(teeth)]
    return mix(0.15, *hits, (0, air(rng, 0.13, 1500, 800, 1.2) * shape(0.13, (0, 0.3), (0.02, 1), (0.13, 0)), 0.5), (0, tone(glide(0.12, 250, 190)) * decay(0.12, 0.1, 0.004), 0.45), (0.08, crumble(rng, 0.07, 4, (1800, 3600), 0.015), 0.3))

def sell(rng, v):
    """The latch of a crate, and a coin that lands on another."""
    one, other = ((1320, 1980), (1320, 1760), (1175, 1760), (1320, 2093))[v]
    def coin(note, n): return struck(rng, note, (1, 1.006, 2.32, 2.33, 3.9), 0.3, 0.26, 0.9, 0.0004) + 0.25 * contact(rng, 0.3, 5000, 0.006)
    return room(rng, mix(0.38, (0, struck(rng, some(rng, 410, 0.05), WOOD, 0.1, 0.055, 0.8, 0.0012, 0.03), 0.9), (0, contact(rng, 0.03, 2200, 0.015), 0.8))
                + notes_on(0.38, ((0.045, one, 0.34), (0.045 + some(rng, 0.062, 0.1), other, 0.42)), coin), 0.2, 0.1, 5000)

# Coming and going

def dock(rng, v):
    """The hauler: a big slow engine under a tin hull, and then its air brakes."""
    long = 1.75
    turn = shape(long, (0, 66), (0.45, 92), (0.8, 98), (1.15, 74), (long, 52)) * wander(rng, long, 9, 0.012)
    strokes = 0.5 + 0.5 * np.sin(TAU * np.cumsum(turn / 4) / RATE) ** 3
    engine = (buzz(turn, 0.88, 40) + 2.2 * low(noise(rng, long), 1500)) * (0.22 + 0.78 * strokes)
    hull = 0.45 * low(engine, 420) + 1.1 * band(engine, 330, 3) + 1.0 * band(engine, 610, 4) + 0.5 * band(engine, 1120, 5)
    rumble = low(noise(rng, long), 260) * wander(rng, long, 24, 0.25) * 1.2
    whole = drive((0.5 * hull + rumble) * shape(long, (0, 0), (0.22, 1), (0.95, 1), (1.3, 0.35), (long, 0)), 1.7)
    def brake(seconds): return high(air(rng, seconds, 5200, 2300, 0.7), 1100) * shape(seconds, (0, 0), (0.012, 1), (0.07, 0.6), (seconds, 0)) ** 1.5
    return room(rng, mix(long, (0, whole, 1), (0.93, brake(0.2), 0.75), (1.17, brake(0.5), 1), (1.16, struck(rng, 520, PLATE, 0.2, 0.1, 0.8, 0.001, 0.03), 0.16)), 0.4, 0.12, 3500)

def whoosh(rng, v):
    """Something large goes by, quite close."""
    long = 0.5
    by = shape(long, (0, 0), (0.13, 1), (0.22, 0.75), (long, 0)) ** 1.6
    return (air(rng, long, 1900, 330, 1.3) + 0.55 * air(rng, long, 700, 170, 1.2) + 0.25 * air(rng, long, 3600, 900, 2)) * by * wander(rng, long, 30, 0.12)

def launch(rng, v):
    """The rock hums, a hatch lets go, and it is away."""
    long = 2.5
    hum = shape(long, (0, 44), (0.6, 60), (1.6, 90), (long, 96))
    rock = drive(buzz(hum, 0.85, 24) * shape(long, (0, 0), (0.35, 0.7), (0.6, 1), (1.7, 0.4), (2.2, 0)), 1.5)
    fire = sweep(noise(rng, long), shape(long, (0, 240), (0.5, 500), (0.75, 2600), (1.4, 3400), (long, 700)), 0.7) * wander(rng, long, 45, 0.3)
    fire *= shape(long, (0, 0), (0.35, 0.22), (0.5, 0.3), (0.6, 1), (1.2, 0.8), (long, 0)) ** 1.3
    hiss = air(rng, long, 900, 4200, 1.6) * shape(long, (0, 0), (0.52, 0), (0.7, 1), (1.6, 0.5), (long, 0)) ** 1.4
    grit = crackle(rng, long, 260 * shape(long, (0, 0), (0.5, 0.1), (0.62, 1), (1.6, 0.4), (long, 0)), 1700) * 0.35
    hatch = struck(rng, 240, PLATE, 0.5, 0.3, 0.8, 0.001, 0.03)
    return room(rng, mix(long, (0, rock, 0.34), (0, drive(fire * 1.5, 1.8), 0.8), (0, hiss, 0.5), (0, grit, 0.5), (0.5, hatch, 0.5), (0.52, thump(130, 48, 0.5, 0.4, 2.6), 0.6)), 0.7, 0.16, 3500)

def racks(rng, v):
    """Four small rockets out of four tin tubes."""
    def rocket(note, n):
        go = air(rng, 0.4, 800, 3300, 1.1, bend=1.6) * shape(0.4, (0, 0), (0.015, 1), (0.12, 0.7), (0.4, 0)) ** 1.5
        return go * wander(rng, 0.4, 60, 0.25) * 1.6 + 0.35 * struck(rng, note, PLATE, 0.4, 0.12, 0.7, 0.0007, 0.02) + 0.7 * mix(0.4, (0, thump(220, 110, 0.1, 0.09, 2), 1))
    return room(rng, notes_on(0.78, ((0, 700, 0.9), (0.09, 760, 1), (0.18, 670, 0.95), (0.27, 820, 1)), rocket), 0.3, 0.13, 4000)

def falling(rng, v):
    """Down, and down, and down. A tin thing with fins that whistle and flutter."""
    long = 2.4
    way = glide(long, 1750, 420, 0.8)
    flutter = 1 + 0.16 * np.sin(TAU * np.cumsum(glide(long, 17, 9)) / RATE)
    near = shape(long, (0, 0), (0.5, 0.45), (1.9, 1), (2.25, 0.8), (long, 0))
    whistle = tone(way * wander(rng, long, 14, 0.004)) + 0.25 * tone(way * 2.01) + 0.1 * tone(way * 3)
    breath = sweep(noise(rng, long), way * 1.01, 9, 'band') * 2.6 + 0.5 * sweep(noise(rng, long), way * 0.5, 1.2, 'band')
    return room(rng, (0.4 * whistle + breath) * near * flutter, 0.5, 0.14, 3500)

# Weapons, and what they do

def gun(rng, v):
    """A small breech slams, a round of clay leaves, and the spring takes it back."""
    note = (205, 188, 222, 197)[v]
    shot = mix(0.24, (0, thump(note, 92, 0.15, 0.13, 2.6, 0.0012), 0.6), (0, air(rng, 0.16, 2300, 500, 0.8, bend=2) * decay(0.16, 0.13, 0.0008), 2.8),
               (0, struck(rng, some(rng, 640, 0.05), PLATE[:7], 0.14, 0.11, 0.6, 0.0009, 0.03), 0.4), (some(rng, 0.075, 0.08), struck(rng, some(rng, 980, 0.05), PLATE[:5], 0.12, 0.09, 0.6, 0.0008, 0.03), 0.2), (0.075, contact(rng, 0.03, 3000, 0.015), 0.35))
    return room(rng, shot, 0.18, 0.2, 2400)

def zap(rng, v):
    """Theirs: somebody flicks a long steel spring. Its high notes run ahead of the low ones."""
    top, long = (3400, 2900, 3800, 3100)[v], 0.26
    t = clock(long)
    f = 330 + (top - 330) * np.exp(-t / (0.022 + 0.003 * v))
    wire = tone(f) + 0.45 * tone(f * 1.51) * decay(long, 0.1) + 0.2 * tone(f * 0.5) * decay(long, 0.2, 0.004)
    wire = wire * decay(long, 0.2, 0.0012) * (1 + 0.35 * tone(some(rng, 95, 0.1), long))
    return room(rng, mix(long, (0, drive(wire, 1.5), 0.6), (0, contact(rng, 0.05, 4200, 0.015), 0.9), (0, thump(300, 150, 0.1, 0.07, 2), 0.35)), 0.16, 0.16, 3800)

def bang(rng, long, deep=1.0, grit=1.0, bits=16):
    """What all that blows up has in common: the crack, the body, the fire, and what comes down."""
    body = thump(150 * deep, 44 * deep, long, 0.62 * long, 3.2, 0.0015)
    growl = drive(low(noise(rng, long), 210 * deep) * 4 * decay(long, 0.7 * long, 0.004), 2.4)
    fire = sweep(noise(rng, long), glide(long, 5200, 170, 2.6), 0.75) * decay(long, 0.75 * long, 0.001) * wander(rng, long, 55, 0.3)
    sparks = crackle(rng, long, 420 * shape(long, (0, 1), (0.12 * long, 0.8), (0.6 * long, 0.12), (long, 0)), 2300) * shape(long, (0, 1), (0.5 * long, 0.5), (long, 0))
    return mix(long, (0, contact(rng, 0.03, 7000, 0.02), 1.5), (0, body, 0.75), (0, growl, 0.5), (0, drive(fire * 2.2, 1.6), 0.85), (0, sparks, 0.3 * grit),
               (0.14 * long, crumble(rng, 0.85 * long, bits, (480, 2900), 0.06), 0.42 * grit))

def boom(rng, v):
    long = 1.15
    x = room(rng, bang(rng, long, (1, 0.9, 1.12, 0.96)[v], (1, 1.2, 0.85, 1.1)[v], (15, 20, 12, 17)[v]), 0.6, 0.2, 3200)
    return x * shape(len(x) / RATE, (0, 1), (0.8, 1), (long, 0))[:len(x)]

def broadside(rng, v):
    """Four heavy guns, one after another, each kicking back on its rails."""
    long = 1.35
    def heavy(deep, n):
        return bang(rng, 0.7, deep, 0.35, 5) + 0.3 * mix(0.7, (0.03, struck(rng, 300 * deep, PLATE, 0.4, 0.28, 0.8, 0.0012, 0.03), 1), (0.09, struck(rng, 520, PLATE, 0.2, 0.1, 0.8, 0.001, 0.03), 0.5))
    return room(rng, notes_on(long, ((0, 0.9, 1), (0.133, 0.82, 0.95), (0.266, 0.94, 1), (0.4, 0.78, 1.1)), heavy), 0.7, 0.2, 3000)

def tearing(rng, seconds, start, end, plates=(310, 520, 870, 1430)):
    """Sheet metal gives way: it sticks, slips, sticks, slips, never twice alike, and the whole hull sings of it."""
    slips, pull = np.zeros(span(seconds)), glide(seconds, start, end) * wander(rng, seconds, 22, 0.25).clip(0.4)
    at = 0.0
    while at < len(slips):
        slips[int(at)] = rng.uniform(0.3, 1) * rng.choice((1, 1, 1, -1))
        at += RATE / pull[int(at)] * rng.uniform(0.6, 1.4)
    return sum(band(slips, f * some(rng, 1, 0.06), q) * q for f, q in zip(plates, (14, 18, 20, 16))) * (0.55 + 0.45 * np.abs(wander(rng, seconds, 15, 1) - 1)).clip(0, 1.5) * 1.3

def wreck(rng, v):
    """The bang, the hull that tears, and what is left of it coming down."""
    long, lands = 1.9, (1.1, 1.04, 1.15)[v]
    fall = mix(0.8, (0, thump(125, 46, 0.5, 0.4, 2.6), 0.9), (0, struck(rng, (170, 190, 155)[v], PLATE, 0.8, 0.6, 0.7, 0.0014, 0.05), 0.6), (0, contact(rng, 0.1, 2400, 0.06), 1.4),
               (0.05, crumble(rng, 0.7, 9, (420, 2400), 0.12, 1.3, PLATE), 0.35))
    x = mix(long, (0, bang(rng, 0.9, 1.05, 0.9, 8), 0.95), (0.1, tearing(rng, 1.05, (430, 380, 470)[v], 70) * shape(1.05, (0, 0), (0.08, 1), (0.7, 0.6), (1.05, 0)), 0.55), (lands, fall, 0.7))
    return room(rng, x, 0.5, 0.17, 3300)

def cough(rng, v):
    """An engine chokes twice, and bursts."""
    def choke(deep, n): return mix(0.16, (0, thump(170 * deep, 80, 0.15, 0.12, 2.6), 0.9), (0, air(rng, 0.15, 1500, 260, 0.8, 'low', 2) * decay(0.15, 0.13, 0.003), 2.6), (0.01, struck(rng, 330 * deep, PLATE, 0.12, 0.08, 0.8, 0.0012, 0.04), 0.4))
    whine = tearing(rng, 1.0, 240, 40, (260, 410, 700)) * shape(1.0, (0, 0), (0.1, 1), (1.0, 0))
    return room(rng, mix(1.9, (0, choke(1, 0), 0.75), (0.17, choke(0.88, 1), 0.85), (0.36, bang(rng, 1.3, 0.92, 1.2, 14), 1), (0.45, whine, 0.4)), 0.6, 0.18, 3000)

def impact(rng, v):
    """Two rocks: a knock that is felt, a second of grinding, and then it all gives way."""
    long, gives = 5.4, 1.05
    knock = mix(1.3, (0, thump(120, 40, 1.2, 0.8, 3.2, 0.003), 1), (0, struck(rng, 210, STONE, 0.6, 0.3, 0.6, 0.002, 0.05), 0.6), (0, contact(rng, 0.2, 1500, 0.12), 2), (0.05, crumble(rng, 0.9, 12, (500, 2200), 0.05, 1.2), 0.3))
    grinding = stones(rng, 1.15) * shape(1.15, (0, 0), (0.15, 0.2), (0.95, 1), (1.05, 1), (1.15, 0))
    whole = bang(rng, 3.2, 0.8, 0.8, 34)
    slide = sweep(noise(rng, 4.2), glide(4.2, 900, 130), 0.7) * shape(4.2, (0, 0), (0.7, 1), (1.6, 0.6), (4.2, 0)) ** 1.4 * wander(rng, 4.2, 16, 0.35)
    rubble = crumble(rng, 3.6, 70, (260, 2300), 0.08, 1.25)
    x = mix(long, (0, knock, 0.6), (0, grinding, 0.5), (gives, whole, 1), (gives + 0.25, drive(slide * 2.2, 1.5), 0.55), (gives + 0.35, rubble, 0.4), (gives + (0.9, 1.15, 0.75)[v], thump(85, 38, 0.9, 0.7, 3), 0.4))
    return room(rng, x, 1.2, 0.22, 2600, 0.02)[:span(long)] * shape(long, (0, 1), (3.6, 1), (long, 0))

def thud(rng, v):
    """Something very heavy is set down, and settles."""
    x = mix(1.6, (0, thump(112, 42, 1.0, 0.75, 3.4, 0.004), 1), (0, struck(rng, 165, STONE, 0.6, 0.35, 0.7, 0.0025, 0.05), 0.7), (0, contact(rng, 0.2, 1300, 0.12), 2.2),
            (0, air(rng, 1.3, 1100, 130, 0.7, 'low', 2) * decay(1.3, 1.1, 0.01), 1.3), (0.1, crumble(rng, 1.0, 12, (420, 1900), 0.05, 1.1), 0.3),
            (0.34, stones(rng, 0.7) * shape(0.7, (0, 0), (0.1, 1), (0.7, 0)), 0.2))
    return room(rng, x, 0.6, 0.18, 2400)

def shield(rng, v):
    """A glass dome takes the blow, and hums it away."""
    long = 0.75
    bowl = struck(rng, 523, GLASS, long, 0.7, 0.8, 0.001) + 0.8 * struck(rng, 526.5, GLASS, long, 0.6, 0.8, 0.001)
    rise = tone(glide(0.3, 330, 1050, 1.4)) * shape(0.3, (0, 0), (0.05, 1), (0.3, 0))
    return room(rng, mix(long, (0, bowl, 0.5), (0, rise, 0.2), (0, thump(240, 130, 0.15, 0.12, 2), 0.5), (0, tone(glide(long, 262, 247)) * decay(long, 0.5, 0.02), 0.4), (0, contact(rng, 0.04, 4000, 0.02), 0.6)), 0.4, 0.18, 4200)

def ripple(rng, v):
    """The dome is brushed: glass, wet, bending down."""
    long = 0.42
    down = glide(long, 1250, 830, 1.5)
    bowl = struck(rng, 1, (1, 1.5, 2.32), long, 0.36, 0.5, 0, bend=down)
    return room(rng, mix(long, (0, bowl * (1 + 0.3 * tone(21, long)), 1), (0, tone(down * 0.5) * decay(long, 0.25, 0.006), 0.4), (0, air(rng, 0.2, 3000, 1200, 2) * decay(0.2, 0.12, 0.004), 0.5)), 0.3, 0.18, 4500)

# The rock, and its engines

def steady(x, seconds):
    """Goes round without a seam: its end is laid over its beginning. A tenth of a second more at both ends is for the encoder, and for whoever cuts it."""
    n, over = span(seconds), len(x) - span(seconds)
    t = np.linspace(0, np.pi / 2, over)
    x = np.concatenate((x[:over] * np.sin(t) + x[n:] * np.cos(t), x[over:n]))
    return np.concatenate((x[-span(0.1):], x, x[:span(0.1)]))

def roar(rng, v):
    """Rock engines, for as long as they burn. The game fades each breath in and out."""
    long = 2.9
    deep = low(noise(rng, long), 190, 0.8) * 4
    throat = band(noise(rng, long), 330, 1.1) * 1.3 + band(noise(rng, long), 620, 1.2) * 0.7 + low(noise(rng, long), 1700) * 0.22
    flutter = wander(rng, long, 28, 0.3) * wander(rng, long, 6, 0.1)
    return steady(drive((deep + throat) * flutter, 1.5) + 0.22 * crackle(rng, long, 60, 900), 2.4)

def stones(rng, seconds):
    """Stone against stone: it sticks and slips, low in the body and high at the edge."""
    x = noise(rng, seconds)
    jerks = 0.35 + 0.8 * np.abs(wander(rng, seconds, 34, 0.8) - 0.6) * wander(rng, seconds, 7, 0.2)
    grains = crackle(rng, seconds, 330, 760, 2.5) * 1.4 + crackle(rng, seconds, 160, 1500, 2) * 0.7
    return drive((low(x, 230) * 3 + band(x, 410, 2.2) * 2 + band(x, 700, 5) * 1.5 + band(x, 1250, 4) * 0.5) * jerks + grains * 0.5 * (0.5 + 0.5 * jerks), 1.4)

def grind(rng, v): return steady(stones(rng, 3.4), 2.8)

def vents(rng, v):
    """A valve is thrown open, and a long, hot breath goes out."""
    long = 1.5
    out = shape(long, (0, 0), (0.03, 1), (0.25, 0.75), (long, 0)) ** 1.5
    steam = high(sweep(noise(rng, long), glide(long, 6500, 1900), 0.7), 500) * out * wander(rng, long, 40, 0.16)
    pipe = band(noise(rng, long), 640, 6) * out * 1.6 + tone(glide(long, 330, 190)) * out * 0.05
    return room(rng, mix(long, (0, steam, 0.8), (0, pipe, 0.8), (0, struck(rng, 430, PLATE, 0.3, 0.15, 0.8, 0.001, 0.03), 0.4)), 0.4, 0.12, 4000)

def powerCut(rng, v):
    """The breaker falls, and the dynamo runs down."""
    long = 1.15
    turn = glide(long, 270, 38, 1.3) * wander(rng, long, 10, 0.01)
    dynamo = buzz(turn, 0.86, 40) * (1 + 0.25 * tone(turn / 9)) + 0.25 * tone(turn * 6)
    dynamo = (dynamo * 0.4 + band(dynamo, 420, 3)) * shape(long, (0, 0.8), (0.1, 1), (0.6, 0.6), (long, 0))
    return room(rng, mix(long, (0, drive(dynamo, 1.2), 0.45), (0, struck(rng, 390, PLATE, 0.3, 0.14, 0.8, 0.001, 0.03), 0.6), (0, thump(190, 90, 0.15, 0.12, 2.2), 0.6), (0, contact(rng, 0.03, 3500, 0.015), 0.9)), 0.35, 0.13, 3200)

def glare(rng, v):
    """The light falls on us: a big switch, an arc that catches, and the hum of the lamp."""
    long = 1.2
    out = shape(long, (0, 0), (0.05, 0.6), (0.14, 1), (0.6, 0.7), (long, 0))
    hum = buzz(glide(long, 98, 102), 0.9, 40)
    lamp = band(hum, 420, 1) * 0.7 + band(hum, 1240, 7) * 0.5
    arc = crackle(rng, long, 500 * shape(long, (0, 1), (0.2, 0.6), (0.5, 0.1), (long, 0)), 3000) * 0.4 + 0.1 * tone(glide(long, 1240, 1310)) * (1 + 0.4 * tone(100, long))
    return room(rng, mix(long, (0, (lamp + arc) * out, 0.6), (0, struck(rng, 260, PLATE, 0.5, 0.3, 0.8, 0.0012, 0.03), 0.6), (0, thump(180, 80, 0.2, 0.16, 2.4), 0.7), (0, contact(rng, 0.04, 3500, 0.02), 1)), 0.7, 0.18, 3500)

# Alarms

def throat(x, formants): return sum(g * band(x, f, q) for f, q, g in formants)

def siren(rng, v):
    """Red alert. A motor drives a steel membrane in a horn, up and down once, and the walls give it back."""
    long = 1.0
    turn = shape(long, (0, 300), (0.12, 390), (0.42, 560), (0.52, 560), (0.86, 350), (long, 290))
    membrane = drive(buzz(turn, 0.93, 40) * 0.8, 1.6) * (1 + 0.12 * tone(turn / 8))
    horn = throat(membrane, ((720, 2.2, 1), (1350, 3, 0.7), (2350, 3.5, 0.3))) + 0.3 * low(membrane, 900)
    return room(rng, mix(1.15, (0, horn * shape(long, (0, 0), (0.04, 0.9), (0.45, 1), (0.84, 0.8), (long, 0)), 1)), 0.6, 0.22, 2600)

def horn(rng, v):
    """The harbour horn: two long brass throats, a fifth apart, blown with more air than they need."""
    long = 1.35
    def pipe(note, off):
        f = note * shape(long, (0, 0.93), (0.09, 1), (1.05, 1), (long, 0.95)) * wander(rng, long, 6, 0.0025)
        x = drive(buzz(f, 0.9, 40), 1.3)
        return throat(x, ((note * 2, 1.2, 0.9), (note * 4.1, 2, 0.8), (1150, 3, 0.35))) + 0.35 * low(x, 500) + off * band(noise(rng, long), note * 4, 2)
    blown = shape(long, (0, 0), (0.07, 0.85), (0.3, 1), (1.05, 0.95), (long, 0))
    return room(rng, mix(1.55, (0, pipe(146.8, 0.3) * blown, 0.6), (0, pipe(220, 0.3) * blown, 0.5)), 1.0, 0.28, 2200, 0.025)[:span(1.6)]

# Somebody calls

def bell(rng, note, long, t60):
    """A small brass bell, struck with a light hammer. Its hum an octave below is only a breath."""
    ring = struck(rng, note, (1, 1.004, 2.0, 2.76, 4.07, 5.43), long, t60, 0.8, 0.0006)
    return ring + 0.12 * tone(note / 2, long) * decay(long, t60, 0.004) + 0.3 * contact(rng, long, 6000, 0.006)
def pane(rng, note, long, t60=1.0):
    """The pane of glass, touched with a soft hammer."""
    ring = struck(rng, note, (1, 1.0025, 2.76, 2.77, 5.2), long, t60, 0.75, 0.0011)
    return ring * np.minimum(1, clock(long) / 0.004) + 0.12 * contact(rng, long, 4000, 0.008)

def call(rng, v): return room(rng, notes_on(0.75, ((0, 880, 0.9), (0.12, 1175, 1), (0.24, 880, 0.9)), lambda note, n: bell(rng, note, 0.5, 0.42 if n == 2 else 0.26)), 0.4, 0.13, 4500)
def ring(rng, v): return room(rng, notes_on(2.15, ((0, 659, 1), (0.17, 831, 1), (0.34, 988, 1), (0.8, 831, 0.9), (0.97, 988, 1)), lambda note, n: pane(rng, note, 1.15)), 0.8, 0.16, 4500)
def chime(rng, v): return room(rng, notes_on(0.85, ((0, 831, 1), (0.13, 1109, 1)), lambda note, n: pane(rng, note, 0.7, 0.7)), 0.6, 0.16, 4500)
def gate(rng, v):
    """A brass bell, twice, a fifth apart: something is open."""
    return room(rng, notes_on(0.75, ((0, 660, 0.85), (0.09, 990, 1)), lambda note, n: bell(rng, note, 0.62, 0.5)), 0.4, 0.14, 4500)

def sos(rng, v):
    """Three short, three long, three short, on an old set, through a bad line."""
    long, keys = 1.95, ((0, 0.07), (0.14, 0.07), (0.28, 0.07), (0.5, 0.2), (0.78, 0.2), (1.06, 0.2), (1.38, 0.07), (1.52, 0.07), (1.66, 0.07))
    gate = np.zeros(span(long))
    for at, held in keys: gate[span(at):span(at + held + 0.035)] = 1
    gate = np.convolve(gate, np.hanning(span(0.009)) / np.hanning(span(0.009)).sum())[:len(gate)]
    far = 1 + 0.25 * (wander(rng, long, 9, 0.6) - 1).clip(-1, 1)
    key = drive(tone(740 * wander(rng, long, 5, 0.003)) + 0.3 * tone(1480 * np.ones(span(long))), 1.8) * gate * far
    clicks = mix(long, *[(at, contact(rng, 0.02, 3500, 0.008), 0.4) for at, _ in keys])
    line = band(noise(rng, long), 1900, 0.8) * 0.16 * shape(long, (0, 0.6), (0.1, 1), (1.7, 1), (long, 0)) * wander(rng, long, 12, 0.35) + crackle(rng, long, 14, 2300) * 0.22
    return high(low(key * 0.6 + clicks + line, 3300), 420)

def answer(rng, v):
    """The handset comes off its cradle, and there is air on the line."""
    return mix(0.34, (0, struck(rng, 480, WOOD, 0.1, 0.05, 0.8, 0.0009, 0.03), 0.8), (0, contact(rng, 0.03, 3000, 0.012), 0.9), (0.035, struck(rng, 1450, PLATE[:4], 0.08, 0.05, 0.8, 0.0006, 0.02), 0.22),
               (0.03, tone(glide(0.24, 520, 880)) * shape(0.24, (0, 0), (0.06, 1), (0.24, 0)), 0.16), (0.02, air(rng, 0.31, 1200, 2500, 1) * shape(0.31, (0, 0), (0.07, 1), (0.31, 0)), 0.5))

def hail(rng, v):
    """Somebody comes on the old channel: a breath of static, and a click."""
    return mix(0.27, (0, (air(rng, 0.17, 1900, 1300, 1.1) + 0.5 * crackle(rng, 0.17, 220, 2200)) * shape(0.17, (0, 0), (0.025, 1), (0.12, 0.7), (0.17, 0)), 1), (0.13, struck(rng, 610, WOOD, 0.1, 0.06, 0.8, 0.001), 0.45), (0.13, contact(rng, 0.02, 3000, 0.01), 0.5))

def click(rng, v):
    """Somebody a long time ago puts down a switch on a line that is open."""
    open_line = band(noise(rng, 1.5), 850, 0.6) * 0.1 * shape(1.5, (0, 0), (0.3, 1), (0.9, 0.7), (1.5, 0)) + crackle(rng, 1.5, 7, 1700) * 0.05
    return mix(1.62, (0, contact(rng, 0.03, 5000, 0.012), 1.3), (0, struck(rng, 700, PLATE[:5], 0.1, 0.05, 0.8, 0.0006, 0.03), 0.5), (0.013, struck(rng, 330, WOOD, 0.12, 0.08, 0.8, 0.0012), 0.9), (0.013, thump(240, 150, 0.08, 0.07, 2), 0.4), (0.1, open_line, 0.55))

def knock(rng, v):
    """Knuckles on a hull from the inside: twice, and once more."""
    def hit(note, n): return mix(0.5, (0, struck(rng, note, PLATE, 0.5, 0.34, 0.8, 0.002, 0.01), 0.6), (0, thump(230, 125, 0.16, 0.13, 2.4), 0.8), (0, contact(rng, 0.05, 1800, 0.03), 1.3))
    return room(rng, notes_on(1.05, ((0, 318, 0.95), (0.2, 312, 0.9), (0.56, 318, 1.05)), hit), 0.6, 0.2, 2200)

def pip(rng, v):
    """One turn of a small pump that gives somebody air: the piston goes down, and the leather lets it back."""
    long = 0.56
    push = tone(glide(0.36, 392, 370)) + 0.35 * tone(glide(0.36, 784, 740)) + 0.12 * tone(glide(0.36, 1176, 1110))
    return mix(long, (0, push * shape(0.36, (0, 0), (0.05, 1), (0.14, 0.55), (0.36, 0)), 0.4), (0, air(rng, 0.52, 520, 950, 1.4) * shape(0.52, (0, 0), (0.08, 0.8), (0.2, 0.35), (0.32, 1), (0.52, 0)), 1.1), (0, struck(rng, 420, WOOD, 0.1, 0.05, 0.8, 0.0015), 0.25), (0.25, struck(rng, 640, WOOD, 0.08, 0.04, 0.8, 0.0015), 0.18))

# Each of them, when they begin to speak. They come 0.16 seconds after the line has opened, which the game sees to.

def ownMarlow(rng, v):
    """A small desk bell, very politely, and a sigh."""
    sigh = band(air(rng, 0.32, 1100, 480, 1.2), 800, 0.7) * shape(0.32, (0, 0), (0.1, 1), (0.32, 0))
    return mix(0.5, (0, bell(rng, 1568, 0.45, 0.45), 0.5), (0.14, sigh, 0.9))

def ownVex(rng, v):
    """The gavel, twice."""
    def hit(note, n): return struck(rng, note, WOOD, 0.16, 0.09, 0.7, 0.0008, 0.01) + 0.8 * thump(235, 128, 0.16, 0.1, 2.2) + 1.0 * contact(rng, 0.16, 2800, 0.012)
    return room(rng, notes_on(0.4, ((0, 405, 0.9), (0.18, 390, 1)), hit), 0.25, 0.14, 2800)

def ownOdo(rng, v):
    """A wooden spoon on the edge of the pot, and one bubble."""
    pot = struck(rng, 612, (1, 2.7, 4.3), 0.34, 0.3, 0.9, 0.0012) + 0.5 * struck(rng, 470, WOOD, 0.34, 0.05, 0.8, 0.0012)
    bubble = tone(glide(0.11, 230, 590, 0.8)) * shape(0.11, (0, 0), (0.02, 1), (0.11, 0))
    return mix(0.42, (0, pot, 0.7), (0, contact(rng, 0.02, 2500, 0.012), 0.6), (0.22, bubble, 0.7))

def ownElder(rng, v):
    """Stone that hums."""
    out = shape(0.5, (0, 0), (0.15, 1), (0.28, 0.9), (0.5, 0))
    f = glide(0.5, 98, 94)
    hum = 0.5 * tone(f) + 0.7 * tone(f * 2) + 0.9 * tone(f * 3) + 0.7 * tone(f * 4.02) + 0.4 * tone(f * 6.03)
    return (hum * (1 + 0.15 * tone(13, 0.5)) * 0.5 + band(noise(rng, 0.5), 390, 7) * 0.8 + crackle(rng, 0.5, 30, 900) * 0.06) * out

def ownWren(rng, v):
    """A plug goes in, and the switchboard says so, a little too quickly."""
    return mix(0.4, (0, contact(rng, 0.03, 5000, 0.01), 0.8), (0, struck(rng, 900, PLATE[:5], 0.06, 0.035, 0.7, 0.0006, 0.03), 0.5), *[(0.08 + n * 0.08, bell(rng, 1046, 0.16, 0.13), 0.42) for n in range(3)])

def ownCrew(rng, v):
    """Our own handset: it crackles, and somebody lets go of the button."""
    static = (air(rng, 0.13, 1700, 2300, 1.3) + 0.5 * crackle(rng, 0.13, 260, 2300)) * shape(0.13, (0, 0), (0.008, 1), (0.13, 0.2))
    def note(f, n): return low(drive(tone(f, 0.14) + 0.25 * tone(f * 2, 0.14), 1.4), 2600) * shape(0.14, (0, 0), (0.008, 1), (0.05, 0.7), (0.14, 0))
    return mix(0.4, (0, static, 0.8), (0.1, contact(rng, 0.02, 3000, 0.01), 0.7), (0.13, note(698, 0), 0.35), (0.23, note(932, 1), 0.38))

# How it ends

def won(rng, v):
    """Four steps up on brass bars, and a low one under the last."""
    def bar(note, n): return struck(rng, note, BAR, 1.5, 1.3 if n > 2 else 0.6, 0.8, 0.0009) + 0.3 * struck(rng, note * 1.003, (1, 2), 1.5, 1.1 if n > 2 else 0.5) + 0.25 * contact(rng, 1.5, 3500, 0.01)
    return room(rng, notes_on(1.95, ((0, 392, 0.8), (0.15, 523, 0.85), (0.3, 659, 0.9), (0.48, 784, 1), (0.48, 392, 0.55), (0.48, 196, 0.8), (0.5, 523, 0.4)), bar), 0.9, 0.2, 4000)[:span(2.1)]

def lost(rng, v):
    """The same bars, muffled, and each of them sags."""
    def bar(note, n):
        long = (0.6, 0.6, 1.25)[n]
        f = glide(long, note, note * (0.942, 0.943, 0.6)[n], 0.7)
        return struck(rng, 1, (1, 2, 2.756, 4), long, (0.7, 0.7, 1.5)[n], 0.9, 0, bend=f) + 0.4 * contact(rng, long, 1500, 0.02)
    return room(rng, notes_on(1.9, ((0, 330, 0.9), (0.3, 262, 0.95), (0.6, 196, 1.2)), bar), 0.9, 0.2, 2400)[:span(2.0)]

# Name: how it is made, how many of it there are, dB that a phone gives in its loudest tenth of a second, and kbit/s.
# What is heard all the time is quiet. What must not be missed is some 10 dB above it.
SOUNDS = {
    'tap': (tap, 4, -35, 80), 'refuse': (refuse, 1, -32, 80), 'place': (place, 3, -30, 80), 'built': (built, 1, -28, 80), 'dig': (dig, 4, -39, 80), 'sell': (sell, 4, -32, 80),
    'dock': (dock, 1, -27, 80), 'call': (call, 1, -28, 80), 'ring': (ring, 1, -26, 80), 'chime': (chime, 1, -30, 80), 'sos': (sos, 1, -29, 64), 'answer': (answer, 1, -33, 80),
    'siren': (siren, 1, -24, 80), 'horn': (horn, 1, -24, 80), 'gun': (gun, 4, -31, 80), 'zap': (zap, 4, -32, 80), 'boom': (boom, 4, -21, 80), 'shield': (shield, 1, -27, 80), 'gate': (gate, 1, -28, 80),
    'powerCut': (powerCut, 1, -26, 80), 'racks': (racks, 1, -26, 80), 'launch': (launch, 1, -22, 80), 'falling': (falling, 1, -30, 64), 'broadside': (broadside, 1, -20, 80), 'vents': (vents, 1, -25, 80),
    'ripple': (ripple, 1, -30, 80), 'wreck': (wreck, 3, -21, 80), 'roar': (roar, 1, -29, 64), 'cough': (cough, 1, -20, 80), 'whoosh': (whoosh, 1, -31, 64), 'impact': (impact, 3, -15, 64),
    'thud': (thud, 1, -23, 80), 'grind': (grind, 1, -28, 64), 'hail': (hail, 1, -36, 64), 'pip': (pip, 1, -30, 64), 'knock': (knock, 1, -25, 80), 'glare': (glare, 1, -27, 80), 'click': (click, 1, -28, 80),
    'ownMarlow': (ownMarlow, 1, -33, 80), 'ownVex': (ownVex, 1, -31, 80), 'ownOdo': (ownOdo, 1, -31, 80), 'ownElder': (ownElder, 1, -34, 80), 'ownWren': (ownWren, 1, -34, 80), 'ownCrew': (ownCrew, 1, -34, 80),
    'won': (won, 1, -24, 80), 'lost': (lost, 1, -26, 80),
}
