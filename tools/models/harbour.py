"""The harbour: a space dock with a shipyard, bolted on to a piece of the old planet.

Four decks of living modules in terraces on one side; the yard on the other, with a slip, a crane on rails and crates in exact rows; docking arms that reach out
from it; a control tower with the clock. Everything is swept and in line, because of the man who keeps it. One canteen is not.
The gate is on the +x edge, which is where our rock comes to lie. Decks are counted from there: 1 is the lowest.
It is baked once in the dark, and once more for each thing that can be lit, with only that lit. Light adds up, so pack.py keeps the differences.

Names: harbour (dark), harbour-1 to harbour-4 (one deck lit), harbour-doors-1 to -4 (its locks stand open, and the lamps of its arm are on), harbour-kitchen, harbour-gate, harbour-all, harbour-open, and harbour-welcome (the gate stands open, and the chain hangs down).
"""
from lands import *
from hulls import along, at as ahead, band, both
from ships import jet
from forge import _hex, _obj

KITCHEN = 2
FRONT_OF = [2.24, .88, -.48, -1.84]       # where the modules of a deck begin; they reach back to the wall of the next terrace
WIDE, DEEP, RISE = 1.36, .6, .32
SIDE = .12                                # the decks are on this side of it, and the yard is on the other
SPACE, ROUND = .72, .29
lit = set()

def light(what, col='#ffc060', power=2.0): return lamp(col, power) if what in lit else plain('#1b2130', .1, .12, Coat_Weight=1.0)
def shine(what, p, col='#ffb45a', e=1.6, r=.12): what in lit and glow(p, col, e, r)

def wall(): return paint('#ddd2b6', .12, .48, .5, '#f3ead4', .6)
def roof(): return paint('#486490', .3, .4, .6, '#8ba3c9', .6)
def trim(): return paint('#efe8d6', .05, .45, .25, '#ffffff', .35)
def blue(): return paint('#2f4a78', .35, .4, .8)
def plating(): return paint('#66707f', .55, .5, .7, '#a3adbb', .7)
def yellow(): return paint('#d9a334', .3, .45, .8)
def pane(): return plain('#bfe9f2', 0, .05, Alpha=.04, Coat_Weight=1.0)
def glint(): return plain('#ffffff', 0, .3, Alpha=.28, Emission_Color=_hex('#dff6ff'), Emission_Strength=.5)

def unseen(o):
    """Glass that keeps no light off the street."""
    o.visible_shadow = False; return o
def facing(a): return (0, math.pi / 2, a)
def port(what, x, y, z, r, a, col='#ffc060', power=2.4):
    d = out(a); p = Vector((x, y, z)); torus(r, r * .3, tuple(p), BRONZE(), facing(a), 24); lathe([(0, 0), (r, 0)], tuple(p + d * .008), light(what, col, power), 24, facing(a))
def lock(what, x, y, z, r, a, m, power=5):
    """A round door with a wheel on it. Open, it is a disc of light."""
    d = out(a); p = Vector((x, y, z)); lathe([(r * 1.32, -.05), (r * 1.32, .02), (r * 1.2, .05), (r * 1.02, .05), (r * 1.02, -.05)], tuple(p), trim(), 36, facing(a), sharp=40); torus(r * 1.04, r * .1, tuple(p + d * .05), BRONZE(), facing(a), 36)
    if what in lit: lathe([(0, .02), (r, .02)], tuple(p), lamp('#ffcf80', power), 32, facing(a)); glow(tuple(p + d * (.12 + r)), '#ffc26a', 26 * r * r, .1); return
    lathe([(r, 0), (r, .03), (r * .85, .045), (0, .05)], tuple(p), m, 32, facing(a), sharp=40); torus(r * .42, r * .07, tuple(p + d * .075), BRONZE(), facing(a), 20)
    for k in range(3): v = across(a) * math.cos(k * math.pi / 3) + Vector((0, 0, math.sin(k * math.pi / 3))); tube([tuple(p + d * .07 + v * r * .42), tuple(p + d * .07 - v * r * .42)], r * .045, BRONZE())

def house(street, front, y, z, door, tall):
    """A cousin of our habitats: cream drums on brass, with a round door. The one next to it is the same, only the height takes turns."""
    x = front - ROUND; what = str(street); r = ROUND; h = .05
    lathe([(r + .04, 0), (r + .04, .03), (r, .05)], (x, y, z), SLATE(), 40, sharp=40)
    for i in range(2 + tall):
        t = .22 if i == 0 else .13; lathe([(r * .9, 0), (r, .03), (r, t - .035), (r * .9, t)], (x, y, z + h), wall(), 40, sharp=40); torus(r * .93, .022, (x, y, z + h + t), BRONZE()); h += t
    lathe([(r * 1.06, 0), (r * 1.06, .03), (r * .98, .05), (r * .84, .13), (r * .55, .2), (r * .2, .235), (0, .24)], (x, y, z + h), roof(), 40, sharp=50); cyl(.07, .035, (x, y, z + h + .225), BRONZE(), n=20); tube([(x, y, z + h + .25), (x, y, z + h + .38)], .009, STEEL())
    lock(f'doors-{street}', x + r - .01, y, z + .17, .1, 0, door, 7)
    for a in (-1.35, -.72, .72): port(what, x + (r - .004) * math.cos(a), y + (r - .004) * math.sin(a), z + .175, .046, a)
    for a in (-1.25, -.42, .42) if tall else (-1.7, -.85, 0, .85): port(what, x + (r - .006) * math.cos(a), y + (r - .006) * math.sin(a), z + h - .065, .034, a)

def beam(p, q, w, m, thin=None, n=3):
    """A lattice of four rails, w thick, from p to q. Level, or upright."""
    p, q = Vector(p), Vector(q); way = (q - p).normalized(); u = Vector((0, 0, 1)) if abs(way.z) < .5 else Vector((1, 0, 0)); v = way.cross(u); r = [(u * a + v * b) * w / 2 for a, b in ((1, 1), (1, -1), (-1, -1), (-1, 1))]
    for e in r: tube([tuple(p + e), tuple(q + e)], w * .17, m)
    for k in range(n):
        a, b = p.lerp(q, k / n), p.lerp(q, (k + 1) / n)
        for e, f in zip(r, r[1:] + r[:1]): tube([tuple(a + (e if k % 2 else f)), tuple(b + (f if k % 2 else e))], w * .1, thin or m)

def kitchen(y, front, z):
    """Wider than its neighbours, a colour of its own, and somebody has put a table out."""
    x = front - .3; m = paint('#cf7447', .15, .45, .8, '#eab08c'); green = paint('#2f8a78', .3, .4, .8, '#7fc0b0'); k = 1.9
    def drum(p, mt): o = lathe(p, (x, y, z), mt, 56, sharp=40); o.scale = (1, k, 1)
    drum([(.36, 0), (.36, .04), (.32, .06)], SLATE()); drum([(.3, .04), (.33, .08), (.33, .36), (.3, .4)], m); o = torus(.315, .022, (x, y, z + .41), BRONZE()); o.scale = (1, k, 1)
    drum([(.36, .41), (.36, .45), (.33, .48), (.27, .58), (.16, .65), (0, .67)], green); cyl(.085, .1, (x - .06, y + .3, z + .57), COPPER(), n=20); torus(.085, .016, (x - .06, y + .3, z + .66), BRONZE()); lathe([(0, 0), (.06, .01), (.1, .04), (.1, .05), (0, .03)], (x - .06, y + .3, z + .7), STEEL(), 20)
    # Round windows with the pans hanging in them, under an awning.
    c = x + .335
    for u in (-.12, .06, .24, .42): f = Vector((x + .33 * math.sqrt(1 - (u / (.33 * k)) ** 2), y + u, z + .245)); port('kitchen', f.x + .004, f.y, f.z, .075, math.atan2(u / k / k, f.x - x), '#ffb648', 4)
    for u, r in ((.06, .03), (.24, .035)): cyl(r, .04, (c + .02, y + u, z + .2), COPPER(), n=14)
    for i in range(7): u = -.2 + i * .1; b = x + .34 * math.sqrt(1 - (u / (.36 * k)) ** 2); box((.2, .098, .016), (b + .07, y + u + .04, z + .36), paint('#c23b2e', .02, .6, 0) if i % 2 else trim(), (0, .45, 0), .003)
    a = -.95; lock('kitchen', x + .335 * math.cos(a), y + .335 * k * math.sin(a) + .01, z + .17, .11, a * .72, green, 3)
    t = (front + .34, y + .28); cyl(.1, .015, (*t, z + .15), trim(), n=20); cyl(.014, .15, (*t, z), DARK(), n=8); lathe([(.0, 0), (.035, .01), (.045, .04), (.038, .04), (.0, .02)], (*t, z + .166), COPPER(), 14)
    for s in (-1, 1): v = (t[0] + .03 * s, t[1] + s * .18); cyl(.05, .1, (*v, z), green, n=16); box((.09, .014, .1), (v[0], v[1] + s * .045, z + .1), green, (0, 0, s * .15), .004)
    shine('kitchen', (front + .28, y + .14, z + .3), '#ffa840', 7); shine('kitchen', (front + .1, y - .4, z + .24), '#ffa840', 2)

def walk(street, front, z, begin):
    """The covered way in front of the doors: clean glass on brass ribs, with a lamp on each, and a lock at the end of it."""
    what = str(street); g = BRONZE(); w, h = .62, .4; on = lambda t, y, up=0.0: (front - .1 + (w + up) * math.cos(t), y, z + (h + up) * math.sin(t)); q = math.pi / 2; end = 2.97
    for y in [begin + .02] + [y for y in (SIDE + .02 + SPACE * k for k in range(1, 4)) if y > begin + .2] + [end]:
        tube([on(q * k / 10, y) for k in range(11)], .024, g)
        for k in (1, 3): ball(.034, on(q * k / 4.4, y, .03), light(what, '#ffd68c', 7), n=12)
    for t, r in ((0, .03), (.55 * q, .012), (q, .026)): tube([on(t, begin), on(t, end)], r, g)
    bm = bmesh.new(); grid = [[bm.verts.new(on(q * k / 14, y)) for k in range(15)] for y in (begin, end)]
    for k in range(14): bm.faces.new((grid[0][k], grid[0][k + 1], grid[1][k + 1], grid[1][k]))
    unseen(_obj(bm, pane(), bevel=0, sharp=80)); mid = front + .2
    box((.6, .1, .44), (mid, begin, z), wall(), bevel=.03); lock(f'doors-{street}', mid, begin - .05, z + .22, .16, -q, blue())
    for y in (.9, 2.3): shine(what, (front + .25, y, z + .3), '#ffc070', 4, .2)

def tower(x, y, z):
    """Where the switchboard is. The clock is right."""
    def drum(r, h, up, m, r2=None): lathe([(r * .94, 0), (r, .035), (r2 or r, h - .035), ((r2 or r) * .94, h)], (x, y, z + up), m, 56, sharp=40)
    lathe([(.56, 0), (.56, .05), (.5, .08)], (x, y, z), SLATE(), 56, sharp=40); drum(.48, .34, .05, wall()); torus(.46, .03, (x, y, z + .4), BRONZE()); drum(.34, .95, .4, wall()); torus(.335, .025, (x, y, z + .78), BRONZE())
    for a in (-1.9, -1.2, -.5, .3): port('4', x + .475 * math.cos(a), y + .475 * math.sin(a), z + .22, .06, a)
    # The cab leans out over the yard, with windows all the way round.
    drum(.36, .16, 1.35, wall(), .56); drum(.56, .07, 1.49, blue()); lathe([(.52, 0), (.6, .22)], (x, y, z + 1.56), light('4', '#ffd890', 1.6) if '4' in lit else glass('#2f9f9a', .06, .15), 56)
    for k in range(16): a = math.tau * k / 16; tube([(x + .525 * math.cos(a), y + .525 * math.sin(a), z + 1.55), (x + .61 * math.cos(a), y + .61 * math.sin(a), z + 1.79)], .015, BRONZE())
    lathe([(.65, 0), (.67, .03), (.64, .07), (.3, .13), (0, .14)], (x, y, z + 1.78), roof(), 56, sharp=40); torus(.655, .02, (x, y, z + 1.81), BRONZE())
    for a in (0, -math.pi / 2):
        d = out(a); s = across(a); p = Vector((x, y, z + 1.09)) + d * .31; lathe([(.22, -.1), (.22, .05), (.19, .06), (0, .06)], tuple(p), lamp('#ffe9b8', 1.5) if '4' in lit else paint('#e9e2cc', 0, .5, 0), 36, facing(a), sharp=40); torus(.215, .028, tuple(p + d * .05), BRONZE(), facing(a), 40)
        for b in range(12): c = math.tau * b / 12; ball(.012, tuple(p + d * .064 + s * .16 * math.cos(c) + Vector((0, 0, .16 * math.sin(c)))), DARK(), n=8)
        for b, l in ((math.pi / 2, .145), (math.pi / 2 + 2.1, .095)): tube([tuple(p + d * .072), tuple(p + d * .072 + s * l * math.cos(b) + Vector((0, 0, l * math.sin(b))))], .014, DARK())
    beam((x - .1, y + .1, z + 1.9), (x - .1, y + .1, z + 2.65), .12, STEEL(), n=3); ball(.05, (x - .1, y + .1, z + 2.7), light('4', '#ff6a4a', 6), n=12)
    for up, l in ((2.25, .2), (2.42, .14)): tube([(x - .1, y + .1 - l, z + up), (x - .1, y + .1 + l, z + up)], .012, STEEL())
    lathe([(0, 0), (.06, .012), (.105, .05), (.11, .055), (.06, .03), (0, .02)], (x + .1, y + .42, z + 1.98), CREAM(), 28, (.7, .5, 0)); tube([(x + .1, y + .42, z + 1.84), (x + .1, y + .42, z + 1.98)], .018, STEEL())

def gate(x):
    """Shut: two great dock doors with a chain across them, and two horns that nobody had ever heard before. The deck on both sides of them is free."""
    g = BRONZE(); d = 1.3; low = -.3; high = 1.3; door = blue()
    # Where our bridge comes down.
    box((1.0, 2.9, .14), (x + .5, 0, low - .04), plating(), bevel=.02); tube([(x + 1.0, -1.42, low + .1), (x + 1.0, 1.42, low + .1)], .035, g)
    for k in range(12): box((.12, .13, .006), (x + .9, (k - 5.5) * .235, low + .1), yellow() if k % 2 else DARK(), bevel=.001)
    for s in (-1, 1):
        tube([(x + .1, s * 1.2, low - .1), (x + .85, s * 1.2, low - .02)], .05, STEEL())
        box((.22, 1.3, .22), (x, s * 2.4, -.08), plating(), bevel=.03); tube([(x, s * 1.8, .2), (x, s * 3.02, .2)], .035, g); [tube([(x, s * (1.85 + k * .38), .1), (x, s * (1.85 + k * .38), .2)], .018, g) for k in range(4)]
        for k in range(3): port('gate', x + .112, s * (1.95 + k * .4), .03, .045, 0)
        box((.5, .44, high - low), (x, s * (d + .2), low), wall(), bevel=.05, taper=.92); box((.58, .52, .12), (x, s * (d + .2), high), door, bevel=.03); box((.58, .52, .14), (x, s * (d + .2), low - .02), SLATE(), bevel=.025)
        for k in range(5): box((.02, .4, .075), (x + .243 - k * .003, s * (d + .2), low + .2 + k * .075), yellow() if k % 2 == 0 else DARK(), bevel=.002)
        cyl(.1, .04, (x, s * (d + .2), high + .11), g, n=20); ball(.085, (x, s * (d + .2), high + .19), light('gate', '#ffd68c', 7), n=16)
        lathe([(.045, 0), (.05, .1), (.075, .2), (.2, .36), (.215, .36), (.08, .19), (0, .1)], (x + .2, s * (d + .2), .98), COPPER(), 32, facing(0), sharp=50)
        if 'welcome' in lit:
            for k in range(7): o = torus(.1, .034, (x + .3, s * (d + .02), low + .98 - k * .135), STEEL(), (0, math.pi / 2, 0) if k % 2 else (math.pi / 2, 0, 0), 20); o.scale = (1.2, 1, 1)
            box((.12, .2, high - low - .2), (x, s * (d - .1), low), door, bevel=.015); continue
        # A leaf of the door: broad ribs, a striped edge where the two meet, and a wheel.
        box((.12, d - .01, high - low - .2), (x, s * d / 2, low), door, bevel=.015)
        for k in range(3): box((.07, d - .16, .1), (x + .07, s * (d / 2 + .05), low + .12 + k * .5), wall(), bevel=.02)
        for k in range(9): box((.02, .09, .152), (x + .066, s * .055, low + .02 + k * .152), yellow() if (k + (s > 0)) % 2 else DARK(), bevel=.001)
        torus(.17, .032, (x + .15, s * .72, .68), g, facing(0), 32); [tube([(x + .15, s * .72 + .17 * math.cos(c), .68 + .17 * math.sin(c)), (x + .15, s * .72 - .17 * math.cos(c), .68 - .17 * math.sin(c))], .016, g) for c in (0, math.pi / 3, math.tau / 3)]
    box((.36, 2 * d + .1, .22), (x, 0, high - .22), wall(), bevel=.04); tube([(x + .18, -d, high - .1), (x + .18, d, high - .1)], .025, g)
    for k in range(5): ball(.055, (x + .19, (k - 2) * .46, high - .1), light('gate', '#ffd68c', 7), n=14)
    if 'welcome' in lit: glow((x - .4, 0, .5), '#ffc26a', 14, .3); glow((x + .8, 0, .5), '#ffc26a', 8, .3)
    else:
        for k in range(13): u = (k - 6) / 6; o = torus(.1, .034, (x + .24, u * 1.2, .12 + .26 * u * u), STEEL(), (0, math.pi / 2, 0) if k % 2 else (0, 0, 0), 20); o.scale = (1, 1.25, 1)
    shine('gate', (x + .8, -1.3, .6), '#ffb45a', 4); shine('gate', (x + .8, 1.3, .6), '#ffb45a', 4)

ARMS = [2.55, 1.02, -.51]                 # an arm for each of the first three decks; the fourth's reaches out at the back
BERTHS = [(1.78, -4.46), (.25, -4.46), (-1.28, -4.46)]
# How thick a ferry is along its length: (forwards, radius). The one on the slip has the same shape, only larger.
SHAPE = [(-.62, .15), (-.55, .215), (-.38, .28), (-.1, .315), (.2, .315), (.4, .27), (.54, .19), (.62, .1), (.645, 0)]
def thick(f):
    for (a, ra), (b, rb) in zip(SHAPE, SHAPE[1:]):
        if f <= b: return ra + (rb - ra) * max(0, f - a) / (b - a)
    return 0
def engine(f, y, z, k=1.0, lit_=True):
    """A bell to push with, open to the back."""
    along([(r * k, d * k) for r, d in ((.06, .02), (.085, -.03), (.1, -.08), (.165, -.24), (.185, -.31), (.165, -.31), (.09, -.1), (0, -.08))], f, y, z, STEEL(), sharp=50); band(.182 * k, .02 * k, f - .3 * k, y, z, COPPER()); band(.1 * k, .02 * k, f - .07 * k, y, z, BRONZE())
    if lit_: ball(.12 * k, ahead(f - .22 * k, y, z), lamp('#ffb04a', 5), n=18)
def ferry():
    """A small spaceship for people, of the family of Odo's and the hauler, but new and of one piece. The nose is at -x, as in ships.py."""
    green = VERD(); cream = paint('#e9dfc4', .1, .45, .6); red = COPPER(); g = BRONZE(); z = .2; flat = .9
    along([(q, f) for f, q in SHAPE], 0, 0, z, cream, flat, sharp=60)
    for a, b, m in ((-.54, -.34, green), (.1, .2, green)): along([(thick(f) + .007, f) for f in (a + (b - a) * k / 6 for k in range(7))], 0, 0, z, m, flat, sharp=60)
    # The ring that the clamps hold.
    band(thick(-.02) + .012, .026, -.02, 0, z, STEEL(), flat)
    # The cockpit is most of the nose.
    ball(.2, ahead(.36, 0, z + .13), glass('#2fb0a4', .05, .1), (1.2, .95, .8), 32); o = torus(.2, .022, ahead(.34, 0, z + .14), g, (0, .32, 0), 40); o.scale = (1.2, .97, 1)
    tube([ahead(.56, 0, z + .17), ahead(.46, 0, z + .265), ahead(.34, 0, z + .3), ahead(.18, 0, z + .28)], .014, g, True); ball(.032, ahead(.64, 0, z - .02), lamp('#fff0c0', 7), n=12)
    # Round windows, for whoever travels.
    tilt = math.radians(32)
    for s in (-1, 1):
        for k in range(4):
            f = .05 - k * .125; q = thick(f) + .008; w = ahead(f, s * q * math.cos(tilt), z + flat * q * math.sin(tilt)); torus(.045, .013, w, g, (-s * (math.pi / 2 - tilt), 0, 0), 24); ball(.04, w, lamp('#ffc060', 2.6), (1, .7, .7), 14)
        # An engine on each side, with a short fin outside it.
        y = s * .33; along([(0, .2), (.07, .18), (.125, .08), (.135, -.18), (.09, -.28)], -.34, y, z - .02, red, sharp=60); band(.137, .014, -.36, y, z - .02, g); engine(-.6, y, z - .02)
        fin = [(0, 0), (.3, 0), (.38, s * .15), (.2, s * .15)]; prism(fin if s > 0 else fin[::-1], .035, ahead(-.24, s * .44, z - .03), green, bevel=.01)
        tube([ahead(.36, s * .19, -.12), ahead(.28, s * .19, -.15), ahead(-.28, s * .19, -.15), ahead(-.36, s * .19, -.12)], .024, DARK(), True); [tube([ahead(f, s * .15, .02), ahead(f, s * .19, -.14)], .02, g) for f in (-.2, .2)]
    prism([(0, 0), (.36, 0), (.46, .27), (.27, .27)], .04, ahead(-.16, .02, z + .2), red, (math.pi / 2, 0, 0), bevel=.012); ball(.024, ahead(-.52, 0, z + .48), lamp('#8ff0c8', 7), n=10)

def arm(street, x, y, a, long):
    """A docking arm: a lattice with a walkway on it, guide lamps in a row, a hose, and a ring at its end."""
    d = out(a); s = across(a); p = Vector((x, y, -.14)); at_ = lambda u, v, w: tuple(p + d * u + s * v + Vector((0, 0, w))); what = f'doors-{street}'; q = turned = (0, 0, a)
    beam(at_(0, 0, -.1), at_(long, 0, -.1), .27, yellow(), STEEL(), 4); box((long, .26, .035), at_(long / 2, 0, .02), plating(), q, .008)
    for v in (-.13, .13):
        for k in range(6): ball(.026, at_(.15 + k * (long - .3) / 5, v, .07), light(what, '#8ff0c8', 7), n=10)
    box((.2, .42, .34), at_(long + .02, 0, -.2), wall(), turned, .03); lathe([(.2, 0), (.2, .08), (.15, .1), (.15, .02), (0, .02)], at_(long + .1, 0, -.02), BRONZE(), 32, facing(a), sharp=40)
    ball(.05, at_(long, 0, .2), light(what, '#8ff0c8', 8), n=12); shine(what, at_(long * .6, 0, .4), '#8ff0c8', 3)

def yard():
    """The slip with a boat in its ribs, the crane over it, and crates in exact rows."""
    g = BRONZE(); st = STEEL(); y0 = -1.62
    # Rails, and the marks on the ground.
    for y in (-2.78, -.42): box((4.6, .07, .035), (-.35, y, 0), st, bevel=.008); box((4.6, .16, .012), (-.35, y, 0), DARK(), bevel=.002)
    for y in (-2.5, -.7): [box((.2, .035, .008), (1.8 - k * .3, y, .002), yellow(), bevel=.001) for k in range(10)]
    # The slip: blocks, and a ferry with its back half plated and its front half still ribs. No glass yet, only the hoop for it.
    for k in range(5): box((.14, .62, .13), (1.5 - k * .48, y0, 0), DARK(), bevel=.015); [box((.1, .1, .16), (1.5 - k * .48, y0 + s * .3, .1), yellow(), (s * .4, 0, 0), .01) for s in (-1, 1)]
    zc = .56; mid = .45; L = 1.75; W = 1.5; f0 = .02; on = lambda f, t, up=0.0: (mid + f * L, y0 + (thick(f) * W + up) * math.cos(t), zc + .9 * (thick(f) * W + up) * math.sin(t))
    for k in range(7): f = f0 + .02 + k * .094; tube([on(f, math.tau * j / 28) for j in range(29)], .026, g)
    for t in (-math.pi / 2, .2, math.pi - .2, 1.05, math.pi - 1.05, -.6, math.pi + .6): tube([on(f0 + (.63 - f0) * j / 10, t) for j in range(11)], .034 if t < -1 else .018, g if t < -1 else st)
    o = torus(.3, .032, (mid + .35 * L, y0, zc + .22), g, (0, -.32, 0), 40); o.scale = (1.2, .97, 1)
    o = lathe([(0, 0)] + [(thick(f) * W, (f + .62) * L) for f in (-.62 + (f0 + .62) * k / 14 for k in range(15))] + [(thick(f0) * W - .03, (f0 + .62) * L - .02), (.3, .5)], (mid - .62 * L, y0, zc), CREAM(), 48, (0, math.pi / 2, 0), sharp=50); o.scale = (.9, 1, 1)
    o = lathe([(thick(f) * W + .01, (f + .62) * L) for f in (-.2 + .17 * k / 6 for k in range(7))], (mid - .62 * L, y0, zc), paint('#f07a28', .05, .55, .3), 48, (0, math.pi / 2, 0), sharp=50); o.scale = (.9, 1, 1)
    prism([(0, 0), (-.6, 0), (-.76, .42), (-.44, .42)], .06, (mid - .2 * L, y0 + .03, zc + .34), COPPER(), (math.pi / 2, 0, 0), bevel=.015)
    for s in (-1, 1): lathe([(0, 0), (.2, .02), (.2, .5), (.11, .62), (0, .66)], (mid - .6 * L, y0 + s * .5, zc - .04), COPPER(), 32, (0, math.pi / 2, 0), sharp=50)
    # One plate still open on the side that we see, and the bells, which lie ready in front of it.
    box((.3, .3, .03), on(.12, -.55, .02), CREAM(), (math.pi / 2 - .55, 0, 0), .006)
    for x in (1.0, 1.7): group(lambda: engine(0, 0, .32, 1.6, False), (x, -2.12, 0), -.7); box((.36, .36, .1), (x + .17, -2.27, 0), yellow(), (0, 0, -.7), .012)
    # The crane stands over it on four wheels, with the next plate on its hook. It is all box girders with round holes, as in a toy.
    c = .28; top = 1.62; red = paint('#d8492c', .3, .45, .7)
    for y in (-2.78, -.42):
        for s in (-1, 1): prism([(c + s * .42 - .09, .14), (c + s * .42 + .09, .14), (c + s * .2 + .1, top), (c + s * .2 - .1, top)], .2, (0, y + .1, 0), red, (math.pi / 2, 0, 0), bevel=.025)
        box((1.1, .24, .15), (c, y, .05), DARK(), bevel=.03); [cyl(.09, .05, (c + s * .42, y - .12, .09), st, n=24, rot=(math.pi / 2, 0, 0)) for s in (-1, 1)]; box((.62, .26, .1), (c, y, top - .05), wall(), bevel=.02)
    for s in (-1, 1):
        box((.13, 3.1, .3), (c + s * .2, -1.65, top + .04), red, bevel=.025)
        for k in range(5): o = cyl(.085, .15, (c + s * .2 - .075, -2.85 + k * .6, top + .19), DARK(), n=28, rot=(0, math.pi / 2, 0)); torus(.09, .016, (c + s * .2 + .068, -2.85 + k * .6, top + .19), yellow(), (0, math.pi / 2, 0), 28)
    box((.6, .36, .1), (c, y0 + .1, top + .34), st, bevel=.025); box((.3, .3, .3), (c, -.8, top - .27), wall(), bevel=.04); box((.02, .24, .15), (c + .15, -.8, top - .18), glass('#3fc0a8', .05, .1), bevel=.004); [ball(.05, (c + .2, y, top + .37), light('gate', '#ff8a4a', 6), n=12) for y in (-3.12, -.18)]
    for u in (-.05, .05): tube([(c + u, y0 + .1, top + .14), (c + u, y0 + .1, 1.24)], .008, DARK())
    box((.12, .1, .08), (c, y0 + .1, 1.16), yellow(), bevel=.012); [tube([(c, y0 + .1, 1.17), (c + a * .15, y0 + .1 + b * .13, 1.07)], .007, DARK()) for a in (-1, 1) for b in (-1, 1)]; box((.4, .34, .035), (c, y0 + .1, 1.04), CREAM(), bevel=.006)
    # Crates: every row of one colour, all of one height, and not one of them a finger out of line.
    for i, m in enumerate((COPPER(), VERD(), CREAM(), SLATE())):
        x = -1.3 - i * .34
        for j in range(4):
            y = -2.62 + j * .5
            for k in range(2 if i < 2 else 3):
                z = .02 + k * .235; box((.27, .45, .225), (x, y, z), m, bevel=.012); [box((.276, .02, .2), (x, y + (n - 2) * .09, z + .012), m, bevel=.003) for n in range(5)]; box((.01, .1, .07), (x + .14, y - .13, z + .12), trim(), bevel=.002); box((.01, .1, .02), (x + .141, y - .13, z + .08), yellow(), bevel=.001)
    # Tanks for the hoses, along the back.
    for j in range(3): along([(0, -.26), (.13, -.21), (.16, -.12), (.16, .12), (.13, .21), (0, .26)], 2.72, -2.5 + j * .5, .2, (CREAM(), paint('#3f8fc4', .3, .3), CREAM())[j], sharp=70); band(.163, .014, 2.72, -2.5 + j * .5, .2, g)

def docks():
    """The edge that the arms reach out from, with the hoses to the boats, and the clamps that hold them."""
    box((5.75, .34, .42), (0, -3.18, -.44), wall(), bevel=.03); tube([(-2.85, -3.36, -.02), (2.85, -3.36, -.02)], .035, BRONZE()); [box((.3, .012, .05), (2.6 - k * .52, -3.352, -.3), yellow() if k % 2 else DARK(), bevel=.002) for k in range(11)]
    for n, x in enumerate(ARMS): arm(n + 1, x, -3.3, -math.pi / 2, 1.75)
    arm(4, -3.3, -1.55, math.pi, 1.35)
    for x, y in BERTHS:
        for s in (-1, 1):
            for v in (-.12, .16): tube([(x + s * .62, y + v, -.12), (x + s * .42, y + v, -.16), (x + s * .3, y + v, -.02)], .032, COPPER(), True)
        tube([(x + .66, -3.42, -.08), (x + .5, -3.6, -.34), (x + .28, -3.68, -.2), (x + .16, -3.72, .06)], .03, paint('#b8452f', .1, .6, .3), True); tube([(x + .7, -3.4, -.1), (x + .56, -3.66, -.42), (x + .32, -3.76, -.26), (x + .2, -3.8, .02)], .022, paint('#3f8fc4', .1, .6, .3), True)

def cut_face(cliff, mat):
    """It was a piece of a planet once: layers in the rock, a street that breaks off, and pipes that go nowhere."""
    turns = [FRONT + (k / 130 - .5) * 3.5 for k in range(131)]; q = random.Random(5)
    layers = [(z, h, c, [sorted(cliff(a + u, z + h / 2) for u in (-.05, 0, .05))[1] for a in turns]) for z, h, c in ((-.62, .13, '#b8a88c'), (-1.02, .07, '#8a6f62'), (-1.42, .19, '#9d9282'), (-1.98, .1, '#94705c'), (-2.42, .16, '#b0a288'))]
    a = FRONT - .12; d, s = out(a), across(a); base = d * (max(cliff(a + u, -1.2) for u in (-.15, 0, .15)) - .3) + Vector((0, 0, -1.28)); pipes = [(FRONT + t, z, k, cliff(FRONT + t, z)) for t, z, k in ((.62, -1.72, 1.0), (-.74, -1.75, .8))]
    for z, h, c, rs in layers:
        m = stone(c, '#4b423e', '#d8ccb4', 2.0); k = 0
        while k < 128:
            part = range(k, min(130, k + q.randrange(7, 26)) + 1); k = part[-1] + q.randrange(1, 6)
            if len(part) < 4: continue
            put = [(turns[i], rs[i] + .05 + .07 * q.random()) for i in part]
            prism([(r * math.cos(t), r * math.sin(t)) for t, r in put] + [((r - .5) * math.cos(t), (r - .5) * math.sin(t)) for t, r in reversed(put)], h, (0, 0, z + q.uniform(-.03, .03)), m, bevel=.012)
    # The street: slabs, kerbs, a rib of what stood over it, and a lamp that hangs on.
    def street():
        for k in range(4): box((.27, .78 - .12 * (k == 3), .08), (.14 + k * .28, .05 * (k == 3), -.012 * k * k), paint('#a7a294', .05, .75, .4, '#c4bfb0', .5), (.02 * k, .025 * k, .03 * k), .014)
        for u in (-1, 1): box((.95 - .2 * (u > 0), .1, .15), (.45 - .1 * (u > 0), u * .43, -.03), trim(), (0, .03, 0), .02)
        for x, t in ((.2, 1.0), (.75, .56)): tube([(x, .46 * math.cos(math.pi * t * j / 18), .1 + .56 * math.sin(math.pi * t * j / 18)) for j in range(19)], .032, BRONZE())
        lathe([(.045, 0), (.03, .05), (.02, .34), (.045, .36)], (.98, -.33, .04), DARK(), 14, (.1, .5, 0), sharp=40); ball(.05, (1.17, -.37, .36), light('4', '#ffdca0', 7), n=14)
    group(street, base, a, (.05, .03), 1.05); rubble([tuple(base + d * u + s * v + Vector((0, 0, w))) for u, v, w in ((.35, -.58, .0), (.4, .6, .05), (.3, .55, .35), (.32, -.55, .42), (.5, .2, -.2), (.5, -.25, -.22))], mat, .15, 3)
    for a, z, k, r in pipes:
        d = out(a); lathe([(.13 * k, -.5), (.13 * k, .3), (.18 * k, .31), (.18 * k, .37), (.1 * k, .37), (.1 * k, 0), (0, 0)], tuple(d * (r - .08) + Vector((0, 0, z))), COPPER() if k == 1 else STEEL(), 28, facing(a), sharp=40)
        for b in range(6): c = math.tau * b / 6; ball(.016, tuple(d * (r + .3) + Vector((0, 0, z)) + across(a) * .155 * k * math.cos(c) + Vector((0, 0, .155 * k * math.sin(c)))), BRONZE(), n=8)

def ground(decks=True):
    def shape(x, y, z):
        flat = (RISE * sum(x < f - DEEP for f in FRONT_OF[:-1]) if decks and y > SIDE else 0) - .06
        # Cut away under the docks and before the gate, which would vanish in it.
        if x > 3.0 and abs(y) < 1.9: return min(flat, -.62 + .3 * z)
        return min(flat, -.6 + .3 * z) if y < -2.98 else blend(x, y, flat, z * .5 + flat * .8)
    top, edge, mat = land(71, [], ('#77869a', '#323b4c', '#aebccd', 1.3), lambda a: .3 * swell(a, math.pi, .8) + .2 * swell(a, BACK, .6), shape, 120); decks and cut_face(surveyor(), mat)

def small():
    """For the map, as small as a stamp: only the arms, the crane, the tower, two rows of domes and the gate, all of them too large."""
    ground(False); box((6.2, 6.1, .3), (.02, 0, -.3), plating(), bevel=.02); box((.5, 6.1, .6), (3.0, 0, -.5), wall(), bevel=.06); box((6.2, .5, .6), (0, -3.0, -.5), wall(), bevel=.06)
    group(lambda: tower(0, 0, 0), (-2.1, .1, 0), 0, k=1.75); group(lambda: gate(0), (3.1, 0, .2), 0, k=1.15)
    red = paint('#d8492c', .3, .45, .5)
    for x in (-.35, .75):
        for y in (-2.8, -.4): tube([(x, y, 0), (x * .6 + .08, y, 2.0)], .13, red)
        tube([(x * .6 + .08, -3.5, 2.05), (x * .6 + .08, .1, 2.05)], .13, red)
    box((.9, .8, .4), (.2, -1.6, 1.85), CREAM(), bevel=.06); lathe([(0, -1.0), (.35, -.7), (.5, 0), (.5, .7), (.4, 1.0), (0, 1.0)], (.3, -1.6, .62), VERD(), 32, (0, -math.pi / 2, 0), sharp=50)
    for i, m in enumerate((VERD(), COPPER())): box((.55, 1.9, .75), (-1.55 - i * .65, -1.75, 0), m, bevel=.03)
    for i in range(2):
        for k in range(3): p = (1.35 - i * 1.7, .95 + k * .88, .1 + i * .5); lathe([(.44, -.6), (.44, .4), (.4, .45)], p, wall(), 32, sharp=40); torus(.43, .05, (*p[:2], p[2] + .42), BRONZE()); dome(.46, .4, (*p[:2], p[2] + .44), roof())
    for x in (2.5, .4, -1.7): tube([(x, -3.1, -.25), (x, -5.0, -.25)], .17, yellow()); ball(.24, (x, -5.0, -.2), CREAM(), n=20)
    for x in (1.45, -.65): group(ferry, (x, -4.2, -.3), math.pi / 2, k=1.55)

def harbour(what):
    lit.clear(); every = ('1', '2', '3', '4', 'gate', 'kitchen')
    lit.update(every if what == 'all' else (*every, *(f'doors-{n}' for n in range(1, 5))) if what == 'open' else ('gate', 'welcome') if what == 'welcome' else (what,) if what else ())
    ground()
    # The yard stands on plates, in squares.
    box((6.2, 3.2, .3), (.02, SIDE - 1.6, -.3), plating(), bevel=.012)
    for k in range(1, 8): box((.014, 3.16, .006), (3.1 - k * .775, SIDE - 1.6, -.002), DARK(), bevel=.001)
    for k in range(1, 4): box((6.16, .014, .006), (.02, SIDE - k * .8, -.002), DARK(), bevel=.001)
    doors = [paint(c, .2, .4, .7) for c in ('#b8452f', '#d29a2e', '#2f8a78', '#6a549a')]; right = 3.05; long = right - SIDE
    for n, front in enumerate(FRONT_OF):
        z = RISE * n; street = n + 1; near = front + WIDE - DEEP; far = front - DEEP; mid = (near + far) / 2; begin = SIDE + .02 if street != KITCHEN else 1.3
        box((WIDE, long, .34), (mid, SIDE + long / 2, z - .32), plating(), bevel=.01)
        if n:
            box((WIDE, .07, z + .02), (mid, SIDE - .01, 0), wall(), bevel=.012); box((.06, long, RISE), (near, SIDE + long / 2, z - RISE), wall(), bevel=.012)
            for y in (SIDE, right): tube([(near, y, z + .01), (far, y, z + .01)], .024, BRONZE())
            tube([(near + .01, SIDE, z), (near + .01, right, z)], .024, BRONZE())
            for s in (-.07, .07): tube([(near - .2 + s, SIDE - .07, 0), (near - .2 + s, SIDE - .07, z + .12)], .013, yellow())
            for k in range(int(z / .09)): tube([(near - .27, SIDE - .07, .06 + k * .09), (near - .13, SIDE - .07, .06 + k * .09)], .009, yellow())
        tube([(far + .06, SIDE + .1, z + .52), (far + .06, right - .08, z + .52)], .035, COPPER())
        for k in range(4):
            if street != KITCHEN or k > 1: house(street, front, SIDE + SPACE * (k + .5) + .02, z, doors[n], k % 2)
        walk(street, front, z, begin)
    group(lambda: kitchen(0, 0, 0), (FRONT_OF[KITCHEN - 1] + .14, .52, RISE * (KITCHEN - 1)), -.2)
    tower(-3.02, -.62, 0); gate(3.12); yard(); docks()
    if os.environ.get('FERRIES'): [group(ferry, (x, y, -.12), math.pi / 2, k=.88) for x, y in BERTHS]

def setup(name): harbour(name[8:]); daylight()
