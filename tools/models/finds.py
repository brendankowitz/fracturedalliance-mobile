"""What scouts bring back: ten small scenes, 640 x 400. The viewer stands at +x and looks down a little; +y is to the right.

The ground is one piece that runs out past the frame. pack.py lays the finished scene over one of the skies.
"""
from maprocks import *
from captains import leaf, cloth
from forge import _hex, _mix, _ramp, _noise, _new, _obj
import ships

def terrain(seed, tints=(), bumps=.1, ridge=.9, far=-6.0, shape=lambda x, y, z: z, pits=(), stones=150, flat=1.6):
    """Ground with hills along the horizon. pits are (x, y, radius, depth). Returns how high it stands anywhere."""
    q = random.Random(seed); o = Vector((seed * 5.1, seed * 2.3, 0)); pits = list(pits) + [(q.uniform(-5, 4), q.uniform(-5.4, 5.4), r, r * .3) for r in [q.choice((.07, .1, .16, .24)) for _ in range(60)]]
    def top(x, y):
        p = Vector((x, y, 0)); calm = min(1, max(.15, (math.hypot(x * .9, y * .7) - flat * .6) / flat)); back = max(0, (-2.6 - x) / 1.6) + max(0, (abs(y) - 3.2) / 2.6) * .7; z = bumps * noise.fractal(p * .8 + o, 1, 2, 7) * (.35 + calm) + ridge * min(1.3, back) * max(0, .55 + .75 * noise.fractal(p * .5 + o, 1, 2, 5))
        for cx, cy, r, d in pits:
            k = math.hypot(x - cx, y - cy) / r
            if k < 2: z += (-d * (1 - (k / .86) ** 2) if k < .86 else 0) + d * .36 * math.exp(-((k - .98) / .22) ** 2)
        return shape(x, y, z)
    bm = bmesh.new(); U, V = 330, 420; x0, x1, y0, y1 = far, 5.0, -6.2, 6.2; g = [[bm.verts.new((x, y, top(x, y))) for y in (y0 + (y1 - y0) * j / V for j in range(V + 1))] for x in (x0 + (x1 - x0) * i / U for i in range(U + 1))]
    skirt = [bm.verts.new((v.co.x - .15, v.co.y, -4)) for v in g[0]]
    for i in range(U):
        for j in range(V): bm.faces.new((g[i][j], g[i + 1][j], g[i + 1][j + 1], g[i][j + 1]))
    for j in range(V): bm.faces.new((g[0][j], g[0][j + 1], skirt[j + 1], skirt[j]))
    m = stone(*tints); _obj(bm, m, bevel=0, sharp=50)
    for _ in range(stones):
        x, y = q.uniform(-4.5, 4.4), q.uniform(-5.5, 5.5); s = .02 + .16 * q.random() ** 5; 
        if math.hypot(x, y) < flat: s = min(s, .035)
        boulder((x, y, top(x, y) + s * .2), s, m, q.random() * 99, 3, .45)
    return top, m
def shot(ox=320, oy=262, px=80, elev=23, sun=3.4, exposure=.35):
    stage(640, 400, ox, oy, elev=math.radians(elev), azim=0, samples=int(os.environ.get('SPP', 140)), scale=float(os.environ.get('SCALE', 1)), ground=False, px=px, sun=sun, exposure=exposure)
def bulb(p, col='#ffb84a', r=.05, e=6, power=5): ball(r, p, lamp(col, power), n=14); glow(p, col, e, .1)
def gems(x, y, top, c, size, n, seed, spread=.3): shards((x, y, top(x, y) - .02), (0, 0, 1), n, size, gem(c, .3), seed, spread); glow((x, y, top(x, y) + size), c, size * 7)
def lampost(x, y, z, lean=(0, 0), lit=True, h=1.5):
    def post(): lathe([(.13, 0), (.13, .08), (.06, .14), (.045, .3), (.035, h)], (0, 0, 0), DARK(), 18, sharp=40); torus(.05, .014, (0, 0, .34), BRONZE()); lathe([(.04, 0), (.1, .04), (.13, .06)], (0, 0, h), DARK(), 6, sharp=20); lathe([(.1, .05), (.125, .25)], (0, 0, h), lamp('#ffc870', 3 if lit else .15), 6, sharp=20); ring(6, .118, lambda x, y, a: tube([(x * .88, y * .88, h + .05), (x * 1.12, y * 1.12, h + .26)], .012, DARK())); lathe([(.18, .25), (.18, .28), (.04, .4), (.03, .44), (0, .47)], (0, 0, h), DARK(), 6, sharp=20)
    group(post, (x, y, z), .3, lean); lit and glow((x + .15, y, z + h + .1), '#ffcf80', 16, .15)

def ferry():
    """Moored to nothing, every window lit, and a booth still selling tickets."""
    top, m = terrain(3, ('#7c7f8c', '#363845', '#b8bcc8', 1.3), .08, .6, flat=2.4); w, v, c, d, g = CREAM(), VERD(), COPPER(), DARK(), BRONZE(); q = random.Random(5)
    def boat():  # along y, bow to the right
        def deck(h0, h1, w0, w1, y0, y1, mat, bow=.9, top_=1.0): prism([(-w0, y0), (w0, y0), (w1, y1 - bow), (0, y1), (-w1, y1 - bow)], h1 - h0, (0, 0, h0), mat, bevel=.03, top=top_)
        deck(-.05, .5, .62, .66, -2.3, 2.6, v, 1.1); deck(-.36, 0, .42, .46, -2.1, 2.2, c, 1.0); deck(.5, .58, .72, .74, -2.36, 2.7, w, 1.1); deck(.58, 1.02, .56, .56, -2.0, 1.75, w, .4); deck(1.02, 1.08, .66, .66, -2.1, 1.9, g, .4); deck(1.08, 1.46, .46, .46, -1.6, 1.2, w, .3); deck(1.46, 1.52, .55, .55, -1.7, 1.35, g, .3); box((.6, .7, .3), (0, .55, 1.52), w, bevel=.03); box((.64, .76, .04), (0, .55, 1.82), v, bevel=.01)
        warm = lamp('#ffb84a', 2.4)
        for i in range(12): y = -1.8 + i * .29; box((.03, .19, .22), (.56, y, .7), d, bevel=.01); box((.02, .15, .18), (.575, y, .72), warm if i != 7 else d, bevel=.006)
        for i in range(8): y = -1.4 + i * .31; box((.03, .2, .18), (.46, y, 1.18), d, bevel=.01); box((.02, .16, .14), (.475, y, 1.2), warm, bevel=.006)
        box((.02, .56, .16), (.31, .55, 1.6), warm, bevel=.006)
        for i in range(14): y = -2.2 + i * .33; torus(.055, .016, (.655 - max(0, y - 1.5) * .5, y, .28), g, (0, math.pi / 2, 0), 18); ball(.045, (.65 - max(0, y - 1.5) * .5, y, .28), warm, (.4, 1, 1), 12)
        for y in (-.9, -.25): lathe([(.2, 0), (.19, .5), (.22, .52), (.22, .62), (.16, .62), (.16, .5)], (0, y, 1.5), c, 32, (.12, 0, 0), sharp=40); torus(.2, .03, (0, y - .035, 1.78), w, (.12, 0, 0))
        for y0, y1 in ((-2.2, 1.7),):
            for i in range(20): y = y0 + (y1 - y0) * i / 19; tube([(.7, y, .58), (.7, y, .78)], .01, w)
            tube([(.7, y0, .78), (.7, y1, .78)], .014, w); tube([(.7, y0, .69), (.7, y1, .69)], .008, w)
        for y in (-1.7, -.6, .9): torus(.1, .035, (.71, y, .9 - .22), paint('#d8482a', .05, .5, .3), (0, math.pi / 2, 0), 24)
        tube([(0, 1.5, 1.08), (0, 1.5, 2.3)], .025, d); tube([(0, -2.0, 1.08), (0, -2.0, 2.0)], .025, d); line = [(0, 2.62, .62), (0, 1.5, 2.28), (0, .55, 2.05), (0, -.6, 2.3), (0, -2.0, 1.98), (0, -2.3, .6)]
        for a, b in zip(line, line[1:]):
            a, b = Vector(a), Vector(b); pts = [a.lerp(b, k / 8) - Vector((0, 0, .1 * math.sin(math.pi * k / 8))) for k in range(9)]; tube([tuple(p) for p in pts], .007, d); [ball(.03, tuple(p), lamp(('#ffd24a', '#ff8a5a', '#8affc0')[k % 3], 5), n=8) for k, p in enumerate(pts[:-1])]
        for y in (-1.4, .1, 1.3): glow((1.0, y, .55), '#ffb04a', 9, .2)
    group(boat, (-1.25, .2, .52), .06, (0, .035), 1.05)
    for y in (-1.9, 1.7): z = top(-.4, y); lathe([(.09, 0), (.07, .1), (.06, .34), (.1, .36), (.1, .42)], (-.35, y, z - .03), d, 18, sharp=40); tube([(-.35, y, z + .3), (-.45, y, z + .42), (-.62, y * .97, .92)], .02, plain('#cdb27c', 0, .9), True)
    a, b = Vector((-.58, .78, .98)), Vector((.95, .98, top(.95, .98) + .05)); n = 10   # the gangway is down
    for i in range(n): p = a.lerp(b, (i + .5) / n); box((.15, .5, .03), tuple(p), paint('#8a6238', .05, .7), (0, math.atan2(a.z - b.z, b.x - a.x), .12), .006)
    for s in (-.27, .27): tube([tuple(a + Vector((0, s, 0))), tuple(b + Vector((0, s, 0)))], .025, g); tube([tuple(a + Vector((0, s, .32))), tuple(b + Vector((0, s, .32)))], .014, g); [tube([tuple(a.lerp(b, k) + Vector((0, s, 0))), tuple(a.lerp(b, k) + Vector((0, s, .32)))], .011, g) for k in (.05, .35, .65, .95)]
    def booth():
        box((.62, .72, .95), (0, 0, 0), paint('#a8332a', .1, .5), bevel=.02); box((.8, .92, .06), (0, 0, .95), w, bevel=.015); prism([(-.42, -.48), (.42, -.48), (.42, .48), (-.42, .48)], .28, (0, 0, 1.01), v, bevel=.015, top=.25); box((.03, .46, .38), (.31, 0, .46), d, bevel=.01); box((.02, .4, .32), (.325, 0, .49), lamp('#ffc060', 2.2), bevel=.006); [box((.02, .012, .32), (.34, y, .49), g, bevel=.002) for y in (-.12, 0, .12)]; box((.18, .56, .035), (.38, 0, .42), w, bevel=.008)
        for i in range(6): box((.3, .118, .02), (.42, -.295 + i * .118, .86), w if i % 2 else paint('#a8332a', .1, .5), (0, .45, 0), .004)
        ball(.05, (.0, 0, 1.34), g, n=12)
    x, y = 1.25, 2.6; group(booth, (x, y, top(x, y) - .03), -.35); glow((x + .8, y - .25, top(x, y) + .6), '#ffc060', 9, .15); roll = plain('#efe2ba', 0, .7); tube([(x + .45, y - .22, top(x, y) + .45), (x + .6, y - .3, top(x, y) + .2), (x + .75, y - .42, top(x, y) + .03), (x + 1.0, y - .5, top(x, y) + .02)], .022, roll, True)
    posts = [(1.7, 1.55), (1.95, .95), (1.7, .35)]; P = [Vector((u, t, top(u, t))) for u, t in posts]
    for p in P: lathe([(.1, 0), (.09, .03), (.025, .05), (.025, .5), (.05, .53), (0, .57)], tuple(p), g, 18, sharp=40)
    for u, t in zip(P, P[1:]): mid = (u + t) / 2; tube([tuple(u + Vector((0, 0, .5))), (mid.x, mid.y, mid.z + .3), tuple(t + Vector((0, 0, .5)))], .022, paint('#8e1f33', .05, .7), True)
    for x, y, m_ in ((1.5, -1.7, c), (1.75, -2.05, paint('#7a5230', .05, .7))): box((.3, .42, .28), (x, y, top(x, y) - .01), m_, (0, 0, .4 * x), .025); tube([(x, y - .07, top(x, y) + .27), (x, y, top(x, y) + .34), (x, y + .07, top(x, y) + .27)], .014, d, True)
    shot(320, 282, 82, 17, 2.6)

def playground():
    top, m = terrain(8, ('#9a8a78', '#453c36', '#cfc0a6', 1.3), .06, .8, flat=2.6, pits=((1.6, -2.9, .55, .16),)); red, yel, tl, d, w, g = paint('#c8402e', .15, .45, 1.6), paint('#e0a42a', .15, .45, 1.6), paint('#2a8f8a', .15, .45, 1.5), DARK(), paint('#8a6238', .05, .7), STEEL(); z = lambda x, y: top(x, y) - .03
    # The slide, and what is under it.
    x, y = -.9, -1.1; h = 1.65; Z = z(x, y)
    for a, b in ((-.28, -.28), (-.28, .28), (.28, -.28), (.28, .28)): tube([(x + a, y + b, Z), (x + a, y + b, Z + h + .5)], .04, tl)
    box((.66, .66, .06), (x, y, Z + h), w, bevel=.01); prism([(-.5, -.5), (.5, -.5), (.5, .5), (-.5, .5)], .42, (x, y, Z + h + .5), red, bevel=.02, top=.08); [tube([(x + a, y - .28, Z + h + k), (x + a, y + .28, Z + h + k)], .018, yel) for a in (-.28,) for k in (.2, .38)]
    for i in range(7): tube([(x - .2, y - .3 - .5 * (1 - i / 7), Z + .08 + i * h / 7), (x + .2, y - .3 - .5 * (1 - i / 7), Z + .08 + i * h / 7)], .02, yel)
    for s in (-.2, .2): tube([(x + s, y - .85, Z), (x + s, y - .3, Z + h), (x + s, y - .3, Z + h + .4)], .026, tl)
    path = [Vector((x, y + .3 + 2.5 * t, Z + h + .02 - (h - .16) * (t ** .9 if t < .82 else .82 ** .9 + (t - .82) * .75) + .06 * math.sin(t * 9))) for t in (i / 30 for i in range(31))]; bm = bmesh.new(); prof = ((-.3, .2), (-.27, .03), (-.12, 0), (.12, 0), (.27, .03), (.3, .2)); G = [[bm.verts.new(p + Vector((a, 0, b))) for a, b in prof] for p in path]
    for u, v in zip(G, G[1:]):
        for j in range(5): bm.faces.new((u[j], u[j + 1], v[j + 1], v[j]))
    k = _obj(bm, paint('#b8c0c8', .8, .25, 1), bevel=0, sharp=60).modifiers.new('s', 'SOLIDIFY'); k.thickness = .03; [tube([tuple(p + Vector((s, 0, .2))) for p in path], .03, red) for s in (-.3, .3)]; [tube([(x + s, y + 1.75, z(x, y + 1.75)), (x + s, y + 1.75, Z + .72)], .03, tl) for s in (-.24, .24)]
    gems(x + .1, y + .85, top, '#8a1fc4', .52, 9, 4); gems(x + .55, y + .35, top, '#8a1fc4', .34, 6, 8); gems(x + .5, y + 1.35, top, '#8a1fc4', .26, 5, 9)
    # Swings. One is still going.
    x, y = -1.5, 2.55; Z = z(x, y); L = 2.1
    for s in (-1, 1): [tube([(x + a, y + s * 1.0, Z - .05), (x, y + s * .92, Z + L)], .042, yel) for a in (-.6, .6)]
    tube([(x, y - 1.0, Z + L), (x, y + 1.0, Z + L)], .045, yel)
    for c, sw in ((-.45, .95), (.42, 0.0)): o = Vector((x, y + c, Z + L)); r = 1.55; e = o + Vector((r * math.sin(sw), 0, -r * math.cos(sw))); [tube([tuple(o + Vector((0, s, 0))), tuple(e + Vector((0, s, 0)))], .012, g) for s in (-.17, .17)]; box((.2, .44, .035), tuple(e), red, (0, -sw, 0), .01)
    # Roundabout, seesaw, a rocking ship on a spring.
    x, y = 1.35, 1.75; Z = z(x, y); cyl(.78, .07, (x, y, Z + .1), tl); cyl(.7, .012, (x, y, Z + .17), w); cyl(.14, .1, (x, y, Z), d); cyl(.05, .62, (x, y, Z + .17), yel); ball(.08, (x, y, Z + .82), red, n=16)
    for i in range(6): a = math.tau * i / 6 + .2; c, s = math.cos(a), math.sin(a); tube([(x + .06 * c, y + .06 * s, Z + .72), (x + .5 * c, y + .5 * s, Z + .72), (x + .68 * c, y + .68 * s, Z + .55), (x + .68 * c, y + .68 * s, Z + .17)], .024, yel if i % 2 else red, True); box((.5, .02, .008), (x + .4 * c, y + .4 * s, Z + .182), (red, yel)[i % 2], (0, 0, a), .002)
    x, y = 1.7, -1.35; Z = z(x, y); prism([(-.2, 0), (.2, 0), (.05, .42), (-.05, .42)], .24, (x + .12, y, Z), tl, (math.pi / 2, 0, 0), .015); box((.17, 2.5, .055), (x, y, Z + .4), red, (.17, 0, 0), .015); [tube([(x - .1, y + s * .98, Z + .44 + s * .17), (x - .1, y + s * .98, Z + .66 + s * .17), (x + .1, y + s * .98, Z + .66 + s * .17), (x + .1, y + s * .98, Z + .44 + s * .17)], .018, yel) for s in (-1, 1)]
    def rocket(): ships.scout()
    x, y = .75, 3.3; Z = z(x, y); [torus(.13, .025, (x, y, Z + .05 + i * .06), g, (.1, 0, 0), 24) for i in range(6)]; group(rocket, (x, y, Z + .42), -math.pi / 2 - .5, (.25, 0), 1.5)
    lampost(-2.35, .85, z(-2.35, .85), (.03, -.05), True, 1.9)
    for i in range(15):  # a low fence, with a gap where the gate was
        y = -4.9 + i * .7
        if 8 <= i <= 9: continue
        x = -2.75 + .1 * math.sin(i); Z = top(x, y) - .06; box((.05, .1, .62), (x, y, Z), w, (.06 * math.sin(i * 3), 0, 0), .01); box((.03, .72, .07), (x + .03, y + .35, Z + .4), w, (.05 * math.sin(i * 2), 0, 0), .008); box((.03, .72, .07), (x + .03, y + .35, Z + .2), w, (.05 * math.cos(i * 2), 0, 0), .008)
    ball(.13, (2.35, .35, top(2.35, .35) + .11), red, n=24); torus(.131, .012, (2.35, .35, top(2.35, .35) + .11), CREAM(), (.5, .4, 0)); shot(320, 250, 78, 24, 3.4)

def hum():
    """The dust has settled into rings, and the small stones have given up on the ground."""
    ripple = lambda x, y, z: z * .8 + .06 * math.sin(9.5 * math.hypot(x, y)) * math.exp(-((math.hypot(x, y) - 2.1) / 1.3) ** 2)
    top, m = terrain(15, ('#7d7488', '#322c3c', '#b4a8c0', 1.2), .06, .85, flat=3.0, shape=ripple, stones=70); d = stone('#6a5a80', '#241c34', '#a08cbc', 1.9); q = random.Random(6)
    bm = bmesh.new(); bmesh.ops.create_icosphere(bm, subdivisions=7, radius=1); o = Vector((4, 7, 2))
    for v in bm.verts: n = v.co.normalized(); c = noise.voronoi(n * 1.7 + o)[0]; f = noise.voronoi(n * 4.5 + o)[0]; gap = c[1] - c[0]; v.co = n * (1 + .1 * noise.fractal(n * 2 + o, 1, 2, 5) + .05 * (f[1] - f[0]) - .24 * max(0, 1 - gap / .09)); v.co.z *= 1.18
    _obj(bm, d, (0, 0, 1.75), bevel=0, sharp=48); ball(.93, (0, 0, 1.75), lamp('#b45aff', 2.6), (1, 1, 1.18), 48); glow((1.6, 0, 1.6), '#a050ff', 60, .7); glow((0, 0, .35), '#b45aff', 60, .5)
    for r, t, k in ((1.62, .022, .1), (2.05, .015, .16), (2.5, .01, .1)): torus(r, t, (0, 0, 1.75), lamp('#c88aff', 2.4), (k, .12 - k, 0), 96)
    for i in range(54): a = q.random() * math.tau; r = q.uniform(1.35, 2.9); s = .03 + .12 * q.random() ** 2.5; boulder((r * math.cos(a), r * math.sin(a), 1.75 + r * (.12 * math.sin(a) + .1 * math.cos(a)) + q.gauss(0, .2)), s, d if i % 2 else m, q.random() * 99, 4, .4)
    for x, y, s, n in ((-1.7, -2.6, .7, 8), (-1.5, 2.8, .8, 9), (1.4, -3.3, .4, 6), (1.7, 3.4, .45, 6)): gems(x, y, top, '#8a1fc4', s, n, int(x * 10 + y), .25)
    x, y = 2.05, -1.35; Z = top(x, y); [tube([(x + .3 * math.cos(a), y + .3 * math.sin(a), Z), (x, y, Z + .75)], .022, STEEL()) for a in (.3, 2.4, 4.5)]; box((.24, .3, .2), (x, y, Z + .72), CREAM(), (0, 0, .5), .025); lathe([(.05, 0), (.17, .16), (.18, .16), (.06, 0)], (x - .1, y + .08, Z + .84), BRONZE(), 24, (0, -.9, -.6), sharp=40); bulb((x + .05, y, Z + .97), '#7dffb0', .028, 1)
    shot(320, 318, 80, 20, 2.7)

def garden():
    top, m = terrain(22, ('#a08c74', '#4a3c30', '#d4c2a0', 1.3), .07, .8, flat=2.4); q = random.Random(7); g, w = VERD(), CREAM(); greens = [plain(c, 0, .5, Subsurface_Weight=.25) for c in ('#4f9a34', '#7fbf46', '#2f7a34', '#a4cc52')]; bark = stone('#6a4a32', '#2c1c12', '#94704e', 5)
    lathe([(2.35, 0), (2.35, .22), (2.22, .26), (2.1, .26), (2.1, .05), (0, .05)], (-.4, 0, -.06), stoneware(), 72, sharp=40); cyl(2.09, .08, (-.4, 0, .05), plain('#6a4628', 0, .95), n=60); R = 2.22
    pane = plain('#d4f4ee', 0, .04, Alpha=.16, Coat_Weight=1.0)
    for k in range(14):  # the glasshouse, broken open towards us
        a = math.tau * k / 14; front = math.cos(a); reach = 1.0 if front < .2 else .42 + .14 * (k % 3); tube([(-.4 + R * math.cos(t) * math.cos(a), R * math.cos(t) * math.sin(a), .18 + 2.15 * math.sin(t)) for t in (math.pi / 2 * reach * i / 16 for i in range(17))], .032, w)
        for j in range(5):
            if front > .1 and j > (0 if k % 3 else 1) or q.random() < .14: continue
            t0, t1 = math.pi / 2 * j / 5 + .02, math.pi / 2 * (j + 1) / 5 - .02; bm = bmesh.new(); G = [[bm.verts.new((-.4 + R * math.cos(t) * math.cos(b), R * math.cos(t) * math.sin(b), .18 + 2.15 * math.sin(t))) for b in (a + .02 + (math.tau / 14 - .04) * u / 4 for u in range(5))] for t in (t0 + (t1 - t0) * v / 4 for v in range(5))]
            for u in range(4):
                for v in range(4): bm.faces.new((G[u][v], G[u][v + 1], G[u + 1][v + 1], G[u + 1][v]))
            p = _obj(bm, pane, bevel=0, sharp=80); p.visible_shadow = False
    for t in (.31, .63, .95): r = R * math.cos(t); tube([(-.4 + r * math.cos(a), r * math.sin(a), .18 + 2.15 * math.sin(t)) for a in ((1.35 + (math.tau - 2.7) * i / 60) for i in range(61))], .024, w)
    cyl(.16, .1, (-.4, 0, 2.3), g, .1, 20); 
    trunk = [(-.7, .3, .1), (-.72, .24, .6), (-.62, .32, 1.0), (-.7, .2, 1.4)]; tube(trunk, .13, bark, True, .5); [tube([(-.66, .28, z), (-.6 + dx, .28 + dy, z + .4)], .055, bark, tip=.4) for z, dx, dy in ((.85, .3, .5), (1.0, .1, -.55), (1.15, -.3, .3))]
    for i in range(230):
        a, b = q.random() * math.tau, math.acos(q.uniform(-.5, 1)); d = Vector((math.sin(b) * math.cos(a) * .95, math.sin(b) * math.sin(a) * 1.05, math.cos(b) * .62)); p = Vector((-.62, .2, 1.45)) + d * q.uniform(.55, .95); leaf(tuple(p), (d + Vector((.3, q.uniform(-.5, .5), .1))).normalized(), q.uniform(.17, .3), greens[i % 4], q.uniform(-1, 1))
    for i in range(16): a, b = q.random() * math.tau, q.uniform(.5, 1.7); ball(.065, tuple(Vector((-.62, .2, 1.42)) + Vector((math.sin(b) * math.cos(a) * .85, math.sin(b) * math.sin(a) * .95, math.cos(b) * .5))), plain('#e8602a', 0, .3, Coat_Weight=.6), n=12)
    for i in range(150):  # beds, spilling over the wall and out across the dead ground
        a = q.uniform(-2.6, 2.6); r = q.uniform(.6, 2.0) if i < 110 else q.uniform(2.2, 2.75); a = a if i < 110 else q.uniform(-.9, .9); x, y = -.4 + r * math.cos(a), r * math.sin(a); z = .12 if r < 2.1 else top(x, y); n = q.choice((3, 4, 5)); h = q.uniform(.16, .4) * (1 if r < 2.1 else .7); G = greens[q.randrange(4)]
        for j in range(n): b = math.tau * j / n + q.random(); leaf((x, y, z), Vector((math.cos(b) * .55, math.sin(b) * .55, .8)).normalized(), h, G, b)
        if i % 3 == 0:
            c = plain(q.choice(('#ff7a5a', '#ffd24a', '#f4efe2', '#c86ae0', '#ff9ab0')), 0, .5, Subsurface_Weight=.3); tube([(x, y, z), (x + .03, y, z + h + .08)], .009, greens[2]); [ball(.045, (x + .03 + .045 * math.cos(t), y + .045 * math.sin(t), z + h + .1), c, (1, 1, .55), 10) for t in (math.tau * u / 5 for u in range(5))]; ball(.03, (x + .03, y, z + h + .115), plain('#e0a020', 0, .6), n=8)
    for x, y in ((1.35, -.55), (1.35, .45)): box((.4, .1, .32), (x, y, top(x, y) - .02), stoneware(), bevel=.015)   # a bench somebody sat on
    box((.42, 1.3, .06), (1.35, -.05, top(1.35, 0) + .29), paint('#8a6238', .05, .7), bevel=.012); x, y = 1.95, .95; Z = top(x, y); cyl(.15, .28, (x, y, Z - .01), COPPER(), .13, 24); tube([(x, y + .12, Z + .08), (x, y + .3, Z + .22), (x, y + .42, Z + .36)], .026, COPPER(), True); lathe([(.03, 0), (.07, .06)], (x, y + .42, Z + .34), COPPER(), 16, (-.7, 0, 0)); tube([(x, y - .13, Z + .06), (x, y - .3, Z + .2), (x, y - .12, Z + .34), (x, y + .04, Z + .3)], .018, BRONZE(), True)
    for y in (-1.3, 1.2): tube([(-.4, y, .12), (-.4, y, .8)], .02, w); bulb((-.4, y, .86), '#ffe0a0', .07, 9)
    glow((-.2, 0, 1.7), '#fff0c8', 45, .6); shot(320, 285, 84, 22, 3.4)

def vault():
    """Four locks, four peoples. None of them has been opened since."""
    cliff_ = lambda x, y, z: z + 3.4 * min(1, max(0, (-1.05 - x + .5 * max(0, abs(y) - 1.9) * 1.1 + .25 * noise.noise(Vector((y * 1.3, 2, 1)))) / .55)) ** 1.5 * (.75 + .25 * math.cos(y * .5) + .2 * noise.fractal(Vector((x, y, 3)), 1, 2, 5))
    top, m = terrain(27, ('#7f7a78', '#363236', '#b8b0a8', 1.3), .05, .2, flat=2.6, shape=cliff_, stones=110); sl, g, st, d, p = SLATE(), BRONZE(), STEEL(), DARK(), stoneware(); q = random.Random(4); X = -.86; C = 1.62; turned = (0, math.pi / 2, 0)
    box((.7, 4.6, 3.5), (X - .5, 0, -.1), p, bevel=.06); [box((.9, .5, 3.7), (X - .42, s * 2.12, -.1), p, bevel=.05) for s in (-1, 1)]; box((1.0, 5.2, .32), (X - .42, 0, 3.4), p, bevel=.05); [box((1.0, .62, .2), (X - .36, s * 2.12, z), g, bevel=.03) for s in (-1, 1) for z in (.1, 3.2)]
    lathe([(1.62, -.3), (1.62, .12), (1.55, .2), (1.38, .2), (1.34, .1), (1.34, -.3)], (X, 0, C), sl, 96, turned, sharp=30); ring(24, 1.47, lambda y, z, a: ball(.05, (X + .2, y, C + z), g, (.6, 1, 1), 14)); lathe([(1.33, 0), (1.33, .14), (1.25, .2), (1.02, .2), (.98, .14), (.3, .14), (0, .14)], (X, 0, C), st, 96, turned, sharp=30); torus(1.13, .03, (X + .2, 0, C), g, turned, 96)
    for i in range(12): a = math.tau * i / 12 + .13; box((.1, .34, .13), (X + .16, 1.0 * 1.16 * math.cos(a), C + 1.16 * math.sin(a) - .06), d, (a, 0, 0), .015)
    lathe([(.36, 0), (.36, .12), (.3, .18), (.12, .2), (0, .2)], (X + .14, 0, C), g, 48, turned, sharp=30); [tube([(X + .28, .12 * math.cos(a), C + .12 * math.sin(a)), (X + .32, .5 * math.cos(a), C + .5 * math.sin(a))], .04, st) for a in (math.tau * i / 5 + .3 for i in range(5))]; torus(.5, .045, (X + .32, 0, C), g, turned, 64)
    # The locks, each in its owner's manner.
    for i, (a, c) in enumerate(((2.36, '#ff4a3a'), (.79, '#ffb84a'), (-.79, '#4ff0d0'), (-2.36, '#8affb0'))):
        y, z = .76 * math.cos(a), C + .76 * math.sin(a); mat = (shell_red(), paint('#1f7f7c', .3, .4), stone('#77629c', '#2c2044', '#a08cc4', 4), CREAM())[i]
        if i == 0: lathe([(.24, 0), (.24, .06), (.16, .14), (0, .15)], (X + .13, y, z), mat, 32, turned, sharp=40); [lathe([(.05, 0), (.03, .1), (0, .17)], (X + .18, y + .24 * math.cos(b), z + .24 * math.sin(b)), mat, 12, (b - math.pi / 2, 0, 0), sharp=80) for b in (math.tau * k / 6 for k in range(6))]
        elif i == 1: lathe([(.25, 0), (.25, .08), (.2, .12), (0, .12)], (X + .13, y, z), mat, 40, turned, sharp=40); torus(.2, .035, (X + .25, y, z), g, turned)
        elif i == 2: o = boulder((X + .14, y, z), .25, mat, 3, 5, .2); o.scale = (.6, 1, 1); [lathe([(.03, 0), (.035, .12), (0, .2)], (X + .2, y + .2 * math.cos(b), z + .2 * math.sin(b)), gem('#0fae9c', .3), 6, (b - math.pi / 2, .3, 0), sharp=8) for b in (.4, 1.2, 2.0, 2.8)]
        else: box((.14, .42, .42), (X + .18, y, z - .21), mat, bevel=.04); torus(.13, .02, (X + .26, y, z), VERD(), turned)
        lathe([(.075, 0), (.075, .02), (0, .02)], (X + (.28, .26, .28, .26)[i], y, z + .02), d, 24, turned); box((.02, .035, .12), (X + (.29, .27, .29, .27)[i], y, z - .1), d, bevel=.004); y2 = y * 2.42; box((.12, .22, .22), (X - .1, math.copysign(1.93, y), C + (.75 if z > C else -.75)), d, bevel=.02); ball(.07, (X + .0, math.copysign(1.93, y), C + (.86 if z > C else -.64)), lamp(c, 4), n=16); glow((X + .4, math.copysign(1.93, y), C + (.86 if z > C else -.64)), c, 5, .1)
    for i in range(3): box((.5, 3.6 - i * .4, .11), (X + 1.0 - i * .3, 0, -.02 + i * .1), p, bevel=.02)
    for s in (-1, 1): rubble([(-.35 + q.uniform(-.4, .5), s * q.uniform(2.3, 3.3), q.uniform(-.02, .25)) for _ in range(12)], m, .2, 7 + s)
    x, y = 1.5, 1.7; lampost(x, y, top(x, y) - .03, (0, .12), True, 1.05); x, y = 1.55, -1.75; Z = top(x, y); tube([(x, y, Z + .03), (x + .1, y + .75, Z + .05)], .035, paint('#d8782a', .1, .5)); tube([(x - .15, y + .02, Z + .1), (x + .02, y + .02, Z + .02), (x + .18, y - .06, Z + .06)], .03, st)  # a crowbar and a pick, both bent
    glow((1.2, 0, 2.2), '#ffd8a0', 22, .5); shot(320, 330, 84, 15, 3.0)
def shell_red(): return paint('#8e1f33', .35, .28, .5, '#e08a6a')

def signal():
    """An old scout, your make and your colours, and a beacon that has not stopped for thirty-one years."""
    top, m = terrain(33, ('#6f7a88', '#2c323e', '#aab6c4', 1.3), .08, .8, flat=2.2, pits=((-.3, .8, 1.35, .42),), shape=lambda x, y, z: z - .22 * math.exp(-((x + .3 + (y - .8) * .1) / .42) ** 2) * min(1, max(0, (y - 1.4) / .6)) * min(1, max(0, (5 - y) / 2))); d, g = DARK(), BRONZE(); q = random.Random(9)
    def cold():  # the engine has been out for a long time
        ships.scout()
        for o in list(bpy.data.objects):
            if o.type == 'MESH' and o.data.materials and o.data.materials[0].name.startswith('lamp'): bpy.data.objects.remove(o)
        lathe([(0, 0), (.075, 0)], (.5, 0, .15), plain('#0a0a0e', 0, 1), 24, (0, math.pi / 2, 0)); torus(.075, .012, (.55, 0, .15), STEEL(), (0, math.pi / 2, 0), 24)
    group(cold, (-.2, .55, .28), math.pi / 2 + .1, (-.36, .5), 3.7); rubble([(.25 + .5 * math.cos(a), .3 + .95 * math.sin(a), top(.25 + .5 * math.cos(a), .3 + .95 * math.sin(a))) for a in (-2.2, -1.7, -1.2, -.6, 0, .6, 1.2, 1.7)], m, .16, 4)
    for x, y, r, s in ((1.2, 1.7, .3, .36), (.9, 2.8, 1.4, .3), (1.8, 1.1, 2.2, .22), (-1.2, 2.5, .7, .3), (1.6, -.6, .9, .2)): prism([(-s, -s * .6), (s * .8, -s * .7), (s, s * .3), (-s * .3, s * .8)], .03, (x, y, top(x, y) + .03), q.choice((CREAM(), VERD(), COPPER())), (q.uniform(-.4, .4), q.uniform(-.4, .4), r), .008)
    x, y = .5, -1.95; Z = top(x, y); [tube([(x + .42 * math.cos(a), y + .42 * math.sin(a), Z - .04), (x, y, Z + .62)], .032, STEEL()) for a in (.2, 2.3, 4.4)]; box((.34, .4, .36), (x, y, Z + .3), CREAM(), (0, 0, .3), .03); box((.02, .22, .14), (x + .17, y + .05, Z + .42), lamp('#7dffb0', 1.6), (0, 0, .3), .006); tube([(x, y, Z + .6), (x, y, Z + 1.95)], .03, STEEL(), tip=.5); [torus(.12 - i * .025, .012, (x, y, Z + 1.2 + i * .2), g) for i in range(3)]; tip = Vector((x, y, Z + 2.0)); ball(.085, tuple(tip), lamp('#ff4a3a', 7), n=20); glow(tuple(tip + Vector((.2, 0, 0))), '#ff4a3a', 26, .15)
    for i, r in enumerate((.42, .78, 1.18, 1.62)):  # the call itself, going out
        for s in (0, math.pi): tube([(tip.x, tip.y + r * math.cos(s + t), tip.z + r * math.sin(t) * (1 if s == 0 else 1)) for t in (-.62 + 1.24 * k / 20 for k in range(21))] if s == 0 else [(tip.x, tip.y - r * math.cos(t), tip.z + r * math.sin(t)) for t in (-.62 + 1.24 * k / 20 for k in range(21))], .022 - .003 * i, lamp('#ff6a5a', 2.6 - .5 * i))
    tube([(x + .1, y + .1, Z + .32), (x + .45, y + .6, top(x + .45, y + .6) + .03), (.6, -.7, top(.6, -.7) + .03), (.25, -.2, .3)], .024, d, True)
    x, y = 1.75, 2.9; Z = top(x, y); torus(.13, .07, (x, y, Z + .09), COPPER(), (.3, .5, 0), 24)
    shot(320, 296, 84, 21, 2.7)

def wreckage():
    top, m = terrain(41, ('#8c7a68', '#3c322c', '#c4ae90', 1.3), .09, .9, flat=2.2, pits=((-.8, -.6, 1.7, .3),)); q = random.Random(12); d, g, w, v, c = DARK(), BRONZE(), CREAM(), VERD(), COPPER()
    group(liner, (-1.0, .15, .72), math.pi / 2 - .12, (.1, .55), 1.95); rubble([(-.1 + q.uniform(-.25, .5), q.uniform(-2.4, 2.4), .02) for _ in range(30)], m, .17, 3)
    for i in range(18): x, y = q.uniform(.4, 2.6), q.uniform(-3.4, 3.2); s = q.uniform(.12, .34); prism([(-s, -s * .5), (s * .8, -s * .7), (s, s * .3), (-s * .3, s * .7)], .03, (x, y, top(x, y) + .02), q.choice((w, v, c, d)), (q.uniform(-.5, .5), q.uniform(-.5, .5), q.random() * 6), .008)
    for x, y, k, col in ((1.35, -1.5, .34, c), (1.7, -1.1, .26, v), (1.45, 2.3, .3, g)): box((k, k, k), (x, y, top(x, y) - .04), col, (.1, .12, x * 3), .02); [box((k * 1.04, k * .12, k * 1.02), (x, y, top(x, y) - .04), d, (.1, .12, x * 3 + j), .004) for j in (0, 1.57)]
    x, y = 1.05, 1.2; Z = top(x, y); gems(x, y, top, '#e2520f', .3, 6, 3)
    def bell(): lathe([(.4, 0), (.44, .05), (.36, .3), (.24, .6), (.26, .68), (.2, .8), (.12, .8), (.15, .55), (.3, .1)], (0, 0, 0), STEEL(), 48, sharp=40); torus(.4, .03, (0, 0, .08), g); torus(.25, .03, (0, 0, .64), c)
    x, y = 1.2, -2.8; group(bell, (x, y, top(x, y) + .2), .6, (1.35, .2), 1.15)
    for i in range(3): tube([(.0, -2.0 + i * .5, .5), (.5, -2.1 + i * .5, .16), (.9 + i * .2, -1.9 + i * .3, top(.9, -2) + .03)], .022, (d, c, g)[i], True)
    glow((-.7, -1.2, .8), '#ffb04a', 14, .2); glow((-.4, .9, 1.3), '#ffb04a', 6, .2); x, y = 2.1, .4; Z = top(x, y); cyl(.09, .13, (x, y, Z), d, n=16); bulb((x, y, Z + .19), '#ffd890', .06, 7); shot(320, 292, 84, 21, 3.3)

def cache():
    """Under an old tarpaulin, under an overhang, where nobody was meant to look."""
    lip = lambda x, y, z: z + 2.9 * min(1, max(0, (-1.5 - x + .45 * abs(y) ** 1.3 * .5) / .6)) ** 1.4 * (.8 + .25 * noise.fractal(Vector((x, y, 6)), 1, 2, 5))
    top, m = terrain(52, ('#93806a', '#3e342c', '#c8b292', 1.3), .06, .3, flat=2.3, shape=lip); q = random.Random(3); wood, d, g = paint('#7a5230', .05, .7, .6, '#c09a6a'), DARK(), BRONZE()
    for x, y, r, s, k in ((-1.7, -1.1, .9, (1.0, 1.5, .55), 2), (-1.75, .3, .95, (1.0, 1.6, .5), 5), (-1.6, 1.6, .8, (1.1, 1.4, .6), 8), (-1.3, -2.5, .7, (1, 1.1, 1.4), 11), (-1.2, 2.75, .75, (1, 1, 1.3), 14)): o = boulder((x, y, 2.35 if k < 10 else .6), r, m, k * 3.1, 6, .3); o.scale = s
    def crate_(x, y, z, k, col, a=0.0, h=1.0):
        o = (0, 0, a); box((k, k * 1.2, k * h), (x, y, z), col, o, .02); c, s = math.cos(a), math.sin(a)
        for u in (-1, 1):
            for w in (-1, 1): box((k * .12, k * .12, k * h * 1.03), (x + c * u * k * .47 - s * w * k * .57, y + s * u * k * .47 + c * w * k * .57, z), d, o, .008)
        box((k * 1.03, k * 1.22, k * .08), (x, y, z + k * h * .45), d, o, .006)
    Z = lambda x, y: top(x, y) - .03
    crate_(-.75, -.95, Z(-.75, -.95), .62, wood, .1); crate_(-.85, -.1, Z(-.85, -.1), .66, VERD(), -.05); crate_(-.8, -.6, Z(-.8, -.6) + .64, .54, COPPER(), .3); crate_(-.8, .78, Z(-.8, .78), .6, wood, .15); crate_(-.9, .2, Z(-.9, .2) + .66, .5, CREAM(), -.2); crate_(-.75, 1.62, Z(-.75, 1.62), .5, SLATE(), .1); 
    for x, y, col in ((-.35, 2.25, COPPER()), (.05, 2.6, VERD()), (-.55, 2.75, COPPER())): z = Z(x, y); lathe([(.2, 0), (.22, .03), (.22, .56), (.2, .6), (.17, .57), (0, .57)], (x, y, z), col, 32, sharp=40); [torus(.222, .014, (x, y, z + h), d) for h in (.2, .4)]
    # The sheet has slipped, which is how it was found.
    bm = bmesh.new(); G = []; A, B = 60, 70
    for i in range(A + 1):
        row = []
        for j in range(B + 1):
            u, v = i / A, j / B; y = -1.75 + 2.35 * v; x = -1.35 + 1.75 * u * (1 - .5 * max(0, (v - .55) / .45) ** 2); peak = 1.5 - .42 * abs(y + .55) ** 1.7; z = peak * (1 - max(0, (u - .36) / .64) ** 1.5) if u < .98 else 0; z *= min(1, v / .16) ** .6; z = max(z * (1 - .1 * math.sin(v * 15) * u) + .035 * math.sin(v * 23 + u * 4) * (.3 + u), top(x, y) + .02); row.append(bm.verts.new((x + .06 * math.sin(v * 17) * u, y, z)))
        G.append(row)
    for u, v in zip(G, G[1:]):
        for j in range(B): bm.faces.new((u[j], u[j + 1], v[j + 1], v[j]))
    tarp = _obj(bm, plain('#5f6d4a', 0, .62, Sheen_Weight=.35), bevel=0, sharp=80); k = tarp.modifiers.new('s', 'SOLIDIFY'); k.thickness = .02
    seam = plain('#48543a', 0, .75)
    G = [[v.co.copy() for v in tarp.data.vertices[i * (B + 1):(i + 1) * (B + 1)]] for i in range(A + 1)]; lift = Vector((.014, 0, .014))
    for j in (24, 47): tube([tuple(row[j] + lift) for row in G], .011, seam, True)   # three widths sewn together
    tube([tuple(p + lift) for p in G[A - 5]], .011, seam, True); [torus(.03, .009, tuple(G[A - 3][j] + lift), g, (0, 1.2, 0), 20) for j in range(5, B - 3, 10)]
    for v in (.05, .3, .55): x, y = .4, -1.75 + 2.35 * v; tube([(x, y, top(x, y) + .04), (x + .3, y + .02, top(x + .3, y) + .0)], .014, plain('#d8c08a', 0, .9)); tube([(x + .3, y, top(x + .3, y) - .05), (x + .36, y, top(x + .3, y) + .14)], .022, STEEL())
    # One box is open.
    x, y = .75, 1.15; z = Z(x, y); a = -.25; [box(s, (x + dx, y + dy, z), wood, bevel=.012) for s, dx, dy in (((.62, .06, .42), 0, -.42), ((.62, .06, .42), 0, .42), ((.06, .9, .42), -.29, 0), ((.06, .9, .42), .29, 0))]; box((.62, .9, .05), (x - .55, y + .1, z + .28), wood, (0, -.9, 0), .012); shards((x, y, z + .3), (0, 0, 1), 16, .3, gem('#e2520f', .5), 5, .7); shards((x, y + .15, z + .3), (0, .3, 1), 7, .24, gem('#0fae9c', .4), 7, .7); glow((x, y, z + .75), '#ff8a3a', 12, .2); [ball(.05, (x + .55 + q.uniform(-.1, .2), y + q.uniform(-.5, .4), top(x + .55, y) + .04), plain('#c0662c', .2, .4), n=8) for _ in range(5)]
    x, y = .95, -.25; z = Z(x, y); lathe([(.12, 0), (.12, .05), (.08, .07), (.08, .1)], (x, y, z), d, 20); lathe([(.075, 0), (.09, .1), (.075, .22)], (x, y, z + .1), glass('#ffe8c0', .02, .9), 20); ball(.05, (x, y, z + .2), lamp('#ffc05a', 9), n=14); lathe([(.09, 0), (.1, .03), (.03, .1), (0, .1)], (x, y, z + .32), d, 20); torus(.1, .01, (x, y, z + .46), g, (math.pi / 2, 0, .3)); glow((x + .1, y, z + .25), '#ffc05a', 20, .08)
    for i in range(8): x, y = 1.3 + i * .32, -.7 + .12 * (-1) ** i - i * .16; o = ball(.11, (x, y, top(x, y) + .0), plain('#3a3028', 0, 1), (1.25, .62, .12), 14)   # footprints, leaving
    shot(320, 290, 88, 21, 2.6)

def stranger():
    """One tent, one stove, two chairs."""
    top, m = terrain(63, ('#6a7482', '#2a2f3a', '#a4b0be', 1.3), .08, 1.0, flat=2.2); w, d, g, c = CREAM(), DARK(), BRONZE(), COPPER(); z = lambda x, y: top(x, y) - .02; canvas = cloth('#c8803a', .4); suit = paint('#d8cba9', .02, .7, .2); q = random.Random(2)
    x, y = -1.15, -1.45; Z = z(x, y)
    def tent():
        for s in (-1, 1):
            bm = bmesh.new(); G = [[bm.verts.new((-.95 + 1.9 * i / 20, s * 1.0 * t + s * .06 * math.sin(math.pi * t) * -1, 1.35 * (1 - t) - .1 * math.sin(math.pi * i / 20) * (1 - t) + .015 * math.sin(i * 1.7 + t * 6))) for t in (k / 12 for k in range(13))] for i in range(21)]
            for u, v in zip(G, G[1:]):
                for j in range(12): bm.faces.new((u[j], u[j + 1], v[j + 1], v[j]))
            k = _obj(bm, canvas, bevel=0, sharp=80).modifiers.new('s', 'SOLIDIFY'); k.thickness = .025
        for f in (-.97, .97): tube([(f, -.12, 1.47), (f, 1.02, 0)], .026, g); tube([(f, .12, 1.47), (f, -1.02, 0)], .026, g)
        prism([(-.92, 0), (-.2, 0), (0, 1.25)], .02, (.9, 0, 0), canvas, (math.pi / 2, 0, math.pi / 2), .004); prism([(.6, 0), (.92, 0), (0.02, 1.25)], .02, (.9, 0, 0), canvas, (math.pi / 2, 0, math.pi / 2), .004); box((.7, .6, .1), (.1, .1, 0), plain('#2f6f7a', 0, .8), bevel=.04); box((.2, .5, .14), (-.3, .1, .08), w, bevel=.06); box((.03, .3, .3), (-.8, 0, .8), paint('#2f7f78', .1, .5), bevel=.01)
    group(tent, (x, y, Z + .09), .28); glow((x + .1, y + .1, Z + .6), '#ffb04a', 18, .2)
    x, y = .95, .35; Z = z(x, y); cyl(.24, .2, (x, y, Z), d, .2, 28); [box((.03, .05, .1), (x + .235 * math.cos(a), y + .235 * math.sin(a), Z + .05), lamp('#ff7a1a', 5), (0, 0, a), .004) for a in (math.tau * i / 9 for i in range(9))]; torus(.19, .02, (x, y, Z + .21), lamp('#ff8a2a', 4)); lathe([(.12, 0), (.17, .06), (.15, .2), (.07, .27), (0, .28)], (x, y, Z + .23), c, 28, sharp=50); tube([(x, y + .14, Z + .33), (x, y + .24, Z + .4), (x, y + .27, Z + .5)], .022, c, True); tube([(x, y - .13, Z + .44), (x, y - .06, Z + .64), (x, y + .08, Z + .6)], .014, d, True); ball(.025, (x, y, Z + .53), g, n=10); glow((x + .1, y, Z + .35), '#ff8a3a', 34, .15)
    for i in range(7): ball(.05 + .02 * i, (x - .05 * i, y + .28 + .05 * math.sin(i * 1.3), Z + .62 + i * .13), plain('#cfd6de', 0, 1, Alpha=.16 - .018 * i), n=14)
    def chair():
        for s in (-.2, .2): tube([(-.2, s, 0), (.2, s, .42)], .02, g); tube([(.2, s, 0), (-.24, s, .92)], .02, g)
        box((.42, .4, .03), (0, 0, .36), paint('#2f7f78', .02, .8, .1), (0, .08, 0), .01); box((.03, .42, .34), (-.2, 0, .55), paint('#2f7f78', .02, .8, .1), (0, -.3, 0), .01)
    def sitter():  # a round helmet, a patched suit and a mug held in both hands
        chair(); ball(.24, (.0, 0, .62), suit, (.85, 1, 1.15), 28); box((.2, .36, .42), (-.22, 0, .52), w, (0, -.12, 0), .04); [tube([(-.36, s, .5), (-.36, s, .95)], .05, c) for s in (-.1, .1)]
        for s in (-1, 1): tube([(.02, s * .12, .42), (.32, s * .15, .5), (.42, s * .16, .3), (.42, s * .16, .06)], .085, suit, True); box((.24, .13, .1), (.47, s * .16, 0), d, bevel=.03); torus(.088, .014, (.42, s * .16, .2), g); tube([(.02, s * .22, .76), (.14, s * .3, .56), (.3, s * .1, .62)], .062, suit, True); ball(.06, (.31, s * .08, .63), d, n=14); torus(.066, .012, (.24, s * .17, .6), g, (0, 1.2, s * -.8))
        torus(.15, .035, (.01, 0, .87), g); ball(.215, (.03, 0, 1.06), w, n=36); ball(.18, (.09, 0, 1.065), glass('#ffb060', .02, .05), (.95, 1, .82), 32); torus(.165, .022, (.105, 0, 1.065), g, (0, math.pi / 2 - .1, 0), 36); cyl(.055, .1, (.38, 0, .6), c, n=18); tube([(-.1, .16, 1.2), (-.12, .17, 1.45)], .01, STEEL()); ball(.022, (-.12, .17, 1.46), lamp('#ff5a3c', 7), n=8); box((.02, .11, .09), (.19, -.1, .72), paint('#a8332a', .1, .5), (0, -.2, 0), .008); box((.02, .1, .07), (.2, .08, .7), lamp('#7dffb0', 1.5), (0, -.2, 0), .005)
    group(sitter, (.35, 1.55, z(.35, 1.55)), -.75, k=1.18); group(chair, (1.75, -.75, z(1.75, -.75)), 2.35, k=1.15); x, y = 1.35, -1.25; cyl(.06, .11, (x, y, z(x, y)), c, n=18)   # the second chair is for you
    x, y = -1.4, 2.75; Z = z(x, y); box((.7, .95, .55), (x, y, Z), paint('#a8332a', .2, .5, 1.3), (0, 0, -.3), .06); [torus(.2, .07, (x + dx, y + dy, Z + .13), d, (math.pi / 2, 0, -.3), 28) for dx, dy in ((.42, .32), (.24, -.42))]; tube([(x, y + .3, Z + .5), (x, y + .3, Z + 1.5)], .02, STEEL()); prism([(0, 0), (.5, -.12), (0, -.28)], .012, (x, y + .3, Z + 1.48), canvas, (math.pi / 2, 0, math.pi / 2), .003); box((.4, .5, .22), (x - .05, y, Z + .55), w, (0, 0, -.2), .03)
    shot(320, 278, 88, 21, 2.0)

def ruin():
    """Half a stairway, a street lamp in a crater, a front door with nothing behind it."""
    top, m = terrain(71, ('#8a8590', '#3a3844', '#bfbac0', 1.3), .07, .8, flat=2.2, pits=((1.35, 1.95, .85, .3),)); p, d, g, brick = stoneware(), DARK(), BRONZE(), paint('#9a5f4a', .02, .8, .3, '#d8a890'); z = lambda x, y: top(x, y) - .05; q = random.Random(9)
    for i in range(9): h = .2 * (i + 1); y = -2.9 + i * .3; box((1.05, .34, h if i < 6 else .24), (-.5, y, z(-.5, y) - .06 + (0 if i < 6 else h - .24)), p, (0, .0, .02 * math.sin(i * 4)), .02); box((1.12, .36, .04), (-.5, y + .01, z(-.5, y) - .06 + h), p, bevel=.01)
    for i in range(0, 9, 2): y = -2.9 + i * .3; Z = z(-.5, y) + .2 * (i + 1) - .06; [lathe([(.05, 0), (.03, .06), (.055, .2), (.03, .36), (.05, .42)], (-.5 + s * .48, y, Z + .03), p, 14, sharp=50) for s in ((-1, 1) if i != 4 else (-1,))]
    tube([(-.98, -2.95, z(-.5, -2.9) + .66), (-.98, -.45, z(-.5, -.5) + 2.26)], .045, p); tube([(-.02, -2.95, z(-.5, -2.9) + .66), (-.02, -2.1, z(-.5, -2.1) + 1.18)], .045, p)
    x = -1.35   # the front of a house, and nothing else of it
    def course(y0, y1, h0, h1, jag=0):
        n = int((h1 - h0) / .13)
        for i in range(n):
            for j in range(int((y1 - y0) / .3) + 1):
                y = y0 + j * .3 + (i % 2) * .15
                if y > y1 - .05 or jag and h0 + i * .13 > h1 - jag * q.random() * 1.1: continue
                box((.24, .285, .118), (x, y, h0 + i * .13), brick if q.random() < .9 else p, (0, 0, q.uniform(-.02, .02)), .01)
    Z = z(x, 1); course(.55, 1.15, Z, Z + 2.1, .5); course(2.0, 2.6, Z, Z + 2.5); course(3.4, 3.85, Z, Z + 2.2, .9); course(1.15, 2.0, Z + 1.75, Z + 2.4, .3); course(2.6, 3.4, Z, Z + .8); course(2.6, 3.4, Z + 1.75, Z + 2.5, .6)
    box((.34, 1.1, .16), (x, 1.57, Z + 1.68), p, bevel=.02); [box((.3, .14, 1.7), (x + .02, y, Z), p, bevel=.02) for y in (1.1, 2.04)]; [box((.5 - i * .1, 1.2 - i * .1, .1), (x + .3, 1.57, Z - .05 + i * .09), p, bevel=.015) for i in range(2)]; box((.07, .8, 1.6), (x + .3, 1.32, Z + .1), paint('#2a6f6a', .1, .45, 1.2), (0, 0, .85), .015); [box((.03, .24, .44), (x + .3 + .07 + dx, 1.32 + dy, Z + h), paint('#1f5a56', .1, .5), (0, 0, .85), .008) for dx, dy in ((-.02, .12),) for h in (.28, .92)]; ball(.045, (x + .56, 1.58, Z + .88), g, n=14)
    box((.32, .96, .12), (x, 3.0, Z + .72), p, bevel=.02); box((.3, .96, .14), (x, 3.0, Z + 1.7), p, bevel=.02); box((.04, .72, .86), (x - .04, 3.0, Z + .84), lamp('#ffb84a', 1.6), bevel=.01); [box((.05, .04, .86), (x, 3.0 + s, Z + .84), p, bevel=.006) for s in (-.36, 0, .36)]; box((.05, .72, .04), (x, 3.0, Z + 1.26), p, bevel=.006); glow((x + .7, 3.0, Z + 1.2), '#ffb84a', 14, .2); cyl(.09, .12, (x + .08, 2.82, Z + .84), COPPER(), n=16); [leaf((x + .08, 2.82, Z + .95), Vector((.3 * math.cos(a), .5 * math.sin(a), .8)).normalized(), .24, plain('#4f9a34', 0, .5), a) for a in (0, 1.3, 2.6, 3.9, 5.2)]
    lampost(1.4, 1.95, top(1.35, 1.95) - .06, (-.1, .16), True, 1.55)
    for i in range(46):  # what is left of the street
        x, y = .15 + (i % 5) * .3 + q.uniform(-.03, .03), -2.0 + (i // 5) * .33 + .16 * (i % 2); 
        if math.hypot(x - 1.35, y - 1.95) > .95 and q.random() > .16: box((.27, .3, .07), (x, y, top(x, y) - .035), p, (q.uniform(-.08, .08), q.uniform(-.08, .08), q.uniform(-.06, .06)), .018)
    rubble([(q.uniform(-1.3, .1), q.uniform(-.1, .8), .05) for _ in range(12)], p, .13, 3); [box((.26, .13, .12), (x, y, top(x, y) - .01), brick, (q.uniform(-.4, .4), q.uniform(-.4, .4), q.random() * 3), .01) for x, y in ((q.uniform(-1.0, .6), q.uniform(.3, 4.2)) for _ in range(22))]
    x, y = 2.05, -.75; Z = top(x, y); torus(.2, .025, (x, y, Z + .2), DARK(), (math.pi / 2 - .5, .2, .8), 30); [tube([(x, y, Z + .2), (x + .2 * math.cos(a) * .7, y + .2 * math.cos(a) * .7, Z + .2 + .2 * math.sin(a))], .007, STEEL()) for a in (math.tau * i / 8 for i in range(8))]
    shot(320, 288, 84, 22, 3.0)

FINDS = {'find-ferry': ferry, 'find-playground': playground, 'find-hum': hum, 'find-garden': garden, 'find-vault': vault, 'find-signal': signal, 'find-wreck': wreckage, 'find-cache': cache, 'find-stranger': stranger, 'find-ruin': ruin}
def setup(name): FINDS[name]()
