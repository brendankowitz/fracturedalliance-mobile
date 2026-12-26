"""The larger fleet: our freighter, Odo's hired hull, the Grund's stone ship, Vex's flagship and the company corvette.

Every nose points to -x, as in ships.py, except the Contempt of Court, which is built on the Chelk gunship and points to +x.
Lengths are written forwards: at(1, 0, 0) is one unit ahead of the middle.
"""
from ships import *
from forge import _hex
from rock import boulder, stone

def at(f, y, z): return (-f, y, z)
def along(profile, f, y, z, m, squash=1.0, **k):
    """Spins (radius, distance forwards) pairs round the line of flight. squash flattens the result."""
    o = lathe(profile, at(f, y, z), m, rot=(0, -math.pi / 2, 0), **k); o.scale = (squash, 1, 1); return o
def band(r, t, f, y, z, m, squash=1.0): o = torus(r, t, at(f, y, z), m, (0, math.pi / 2, 0)); o.scale = (squash, 1, 1); return o
def bolts(places, r=.012, m=None):
    for f, y, z in places: ball(r, at(f, y, z), m or STEEL(), n=8)
def crate(f, y, z, size, m):
    a, b, h = size; box((a, b, h), at(f, y, z), m, bevel=.014)
    for k in (-.3, 0, .3): box((a * .1, b * 1.035, h * 1.03), at(f + k * a, y, z), m, bevel=.005)
    for s in (-1, 1): box((a * 1.02, .02, .025), at(f, y + s * b * .36, z + h * 1.01), DARK(), bevel=.004)

def freighter():
    """A long spine with crates slung either side, a tank of water and a tank of air. A working boat, not a warship."""
    box((2.0, .13, .12), at(-.05, 0, .1), STEEL(), bevel=.02)
    both(lambda s: [tube([at(.75, s * .055, z), at(-.95, s * .055, z)], .02, BRONZE()) for z in (.24, .4)])
    for i in range(8): both(lambda s: tube([at(.7 - i * .2, s * .055, .24), at(.6 - i * .2, s * .055, .4), at(.5 - i * .2, s * .055, .24)], .011, STEEL()))
    # The cab: a broad brow, a wrapped windscreen and lamps.
    plate([(1.34, 0), (1.3, .13), (1.12, .27), (.72, .29)], .2, .05, CREAM(), bevel=.035, top=.94); plate([(1.2, 0), (1.14, .13), (1.02, .21), (.74, .22)], .16, .25, CREAM(), bevel=.04, top=.8)
    plate([(1.215, 0), (1.15, .14), (1.03, .222), (.9, .226)], .075, .285, glass('#2f9fd0', .05, .1), bevel=.01, top=.93); plate([(1.05, .04), (1.0, .12), (.8, .13), (.8, .04)], .03, .4, VERD(), bevel=.008)
    both(lambda s: (ball(.03, at(1.27, s * .15, .15), lamp('#fff0c0', 5), n=12), box((.3, .02, .07), at(.88, s * .287, .12), VERD(), bevel=.006), tube([at(.8, s * .17, .4), at(.74, s * .2, .62)], .007, STEEL())))
    cyl(.05, .04, at(.88, 0, .43), STEEL(), n=16); lathe([(.0, 0), (.06, .012), (.1, .045), (.105, .05), (.06, .03), (0, .018)], at(.88, 0, .49), BRONZE(), 24, (0, -.7, 0)); ball(.018, at(.93, 0, .55), lamp('#ff5a3c', 8), n=8)
    for f, a, b in ((.44, COPPER, VERD), (.03, SLATE, BRONZE), (-.38, VERD, COPPER)):
        for s, m in ((-1, a), (1, b)):
            box((.4, .3, .035), at(f, s * .25, .09), DARK(), bevel=.008); crate(f, s * .25, .125, (.36, .32, .29), m()); tube([at(f - .2, s * .06, .42), at(f - .2, s * .42, .36), at(f - .2, s * .43, .1)], .01, DARK())
    wet = paint('#3f8fc4', .3, .3); both(lambda s: (along([(0, -.21), (.12, -.17), (.16, -.08), (.16, .1), (.12, .19), (0, .23)], -.82, s * .22, .27, wet if s > 0 else CREAM(), sharp=70), band(.162, .014, -.75, s * .22, .27, BRONZE()), band(.162, .014, -.89, s * .22, .27, BRONZE()), cyl(.03, .05, at(-.82, s * .22, .42), BRONZE(), n=12)))
    box((.24, .62, .24), at(-1.1, 0, .06), SLATE(), taper=.88, bevel=.03); box((.16, .3, .06), at(-1.08, 0, .3), DARK()); tube([at(-1.06, -.18, .3), at(-.95, -.2, .44), at(-.84, -.2, .44)], .016, COPPER(), True); jets = ((-.18, .15), (.18, .15))
    for y, r in jets: jet(-1.18, y, .18, r)
    # Two engine pods on struts give it a broad stance.
    both(lambda s: (along([(.05, -.36), (.1, -.34), (.125, -.1), (.13, .2), (.115, .33), (.075, .36), (.06, .3), (0, .28)], .05, s * .64, .15, VERD(), sharp=50), band(.125, .018, .36, s * .64, .15, BRONZE()), band(.131, .012, .1, s * .64, .15, CREAM()), jet(-.27, s * .64, .15, .1), prism([(-.12, 0), (.14, 0), (.08, .2), (-.12, .2)], .035, at(.05, s * .43, .1) if s > 0 else at(.05, -.43, .1), STEEL(), (0, 0, 0) if s > 0 else (0, 0, math.pi), bevel=.008), ball(.022, at(.12, s * .775, .16), lamp('#7dffb0' if s > 0 else '#ff5a3c', 6), n=10)))
    greebles(10, (.6, 1.0), (.02, .05), .41, 5, [STEEL(), BRONZE(), DARK()], .03)

def odo():
    """Hired, tusked and patched. No two panels came from the same ship, and the two wings certainly did not."""
    rust = paint('#a0632f', .5, .45, 1.3); hull = along([(.12, -.56), (.24, -.52), (.29, -.3), (.31, .02), (.285, .28), (.2, .46), (.09, .55), (0, .57)], 0, 0, .2, rust, .82, sharp=60)
    for f, a, w, l, m, tilt in ((.1, 1.1, .2, .26, VERD(), .1), (-.22, 2.0, .24, .2, CREAM(), -.12), (.16, 2.15, .16, .17, COPPER(), .2), (-.3, 1.0, .18, .24, SLATE(), .05), (-.05, 1.62, .13, .2, STEEL(), -.08), (-.42, 1.55, .17, .13, VERD(), .1)):
        r = .288 if f > -.35 else .262; y, z = r * math.cos(a), .2 + .82 * r * math.sin(a); o = box((l, w, .04), at(f, y, z), m, (a - math.pi / 2, 0, tilt), .008)
        for p in (-.4, .4):
            for q in (-.4, .4): c, k = math.cos(a - math.pi / 2), math.sin(a - math.pi / 2); ball(.012, at(f + p * l, y + q * w * c - .042 * k, z + q * w * k + .042 * c), STEEL(), n=8)
    for f, r in ((.3, .282), (-.12, .313)): band(r, .014, f, 0, .2, DARK(), .82)
    # The monocle: one round window, rimmed in brass, looking ahead.
    lathe([(.13, 0), (.13, .05), (.105, .06), (.1, .03), (0, .03)], at(.33, .0, .36), BRONZE(), 32, (0, -.55, 0)); ball(.1, at(.355, 0, .4), glass('#3fc0a8', .05, .1), (1, 1, .55), rot=(0, -.55, 0)); tube([at(.27, -.12, .4), at(.1, -.2, .42), at(-.05, -.16, .47)], .009, BRONZE(), True)
    ivory = plain('#e8dcc0', 0, .3, Coat_Weight=.5); both(lambda s: (tube([at(.42, s * .13, .13), at(.62, s * .16, .06), at(.76, s * .13, .08), at(.84, s * .09, .13)], .032, ivory, True), band(.045, .014, .5, s * .145, .1, BRONZE())))
    # A wing off one of our fighters, and one cut from a boiler.
    prism([(-.3, .2), (.02, .72), (.24, .72), (.28, .2)], .045, (0, 0, .15), VERD(), bevel=.01); prism([(-.1, .3), (.04, .56), (.14, .56), (.1, .3)], .015, (0, 0, .195), CREAM(), bevel=.004); box((.3, .05, .06), at(-.12, .73, .14), COPPER()); gun(.05, .52, .2, .3, .02)
    prism([(-.28, -.2), (-.2, -.52), (.0, -.7), (.26, -.66), (.3, -.2)], .06, (0, 0, .14), COPPER(), bevel=.014); box((.2, .22, .03), at(-.1, -.46, .2), paint('#c9b98e', .2, .5), (0, 0, .25), .006); bolts([(-.18, -.54, .235), (-.02, -.54, .235), (-.18, -.38, .235), (-.02, -.38, .235)]); tube([at(.02, -.6, .22), at(.44, -.6, .22)], .034, STEEL()); tube([at(.36, -.6, .22), at(.47, -.6, .22)], .046, DARK())
    for f in (.05, .2): band(.05, .012, f, -.6, .22, BRONZE())
    # Engines: a big one, a little one, and a stovepipe.
    along([(.1, -.3), (.15, -.26), (.16, 0), (.12, .1), (.05, .14)], -.42, .13, .2, STEEL(), sharp=50); jet(-.62, .13, .2, .13, '#ffb04a'); along([(.07, -.22), (.1, -.2), (.1, 0), (.05, .06)], -.46, -.16, .2, BRONZE(), sharp=50); jet(-.6, -.16, .2, .085, '#ffb04a'); tube([at(-.36, -.02, .4), at(-.42, -.02, .56), at(-.58, -.02, .6)], .035, DARK(), True)
    # Somebody else's luggage, under a net.
    crate(-.13, .03, .44, (.18, .15, .11), CREAM()); box((.11, .1, .09), at(-.29, .06, .43), COPPER(), (0, 0, .4)); tube([at(-.02, .13, .44), at(-.13, .0, .58), at(-.28, -.08, .43)], .008, plain('#d8c08a', 0, .9)); tube([at(-.02, -.08, .44), at(-.13, .06, .58), at(-.3, .14, .43)], .008, plain('#d8c08a', 0, .9))
    for f, y, z, c in ((.18, .29, .3, '#ffd24a'), (-.0, .33, .27, '#ff7a4a'), (-.18, .33, .27, '#7dffb0')): ball(.02, at(f, y, z), lamp(c, 4), n=10)

def grund():
    """Living rock, dressed in iron. The prow is a wall."""
    m = stone('#77629c', '#2c2044', '#a08cc4', 2.4); d = stone('#54456f', '#1f1730', '#7d6aa0', 2.4); iron = SLATE(); c = plain('#0fae9c', .05, .1, Transmission_Weight=.4, Coat_Weight=1.0, Emission_Color=_hex('#0fae9c'), Emission_Strength=.2)
    def B(f, y, z, r, seed, sc, mat=m, amp=.16): boulder(at(f, y, z), r, mat, seed, 5, amp).scale = sc
    plate([(1.05, .0), (1.02, .34), (.5, .5), (-.9, .46), (-1.15, .3)], .2, -.02, iron, bevel=.03)
    B(.62, 0, .24, .5, 5.2, (1.0, .98, .56)); B(.0, 0, .3, .52, 9.1, (1.05, 1.02, .62)); B(-.66, 0, .25, .46, 2.3, (1.05, .98, .55))
    for s in (-1, 1):
        B(.34, s * .56, .14, .36, 3 + s, (1.3, .8, .55), d); B(-.42, s * .58, .13, .34, 7 + s, (1.4, .8, .55), d); B(.94, s * .3, .14, .25, 11 + s, (.8, 1.05, .8), d)
        box((.9, .1, .12), at(-.06, s * .8, .06), iron, bevel=.02); bolts([(-.42 + i * .18, s * .8, .19) for i in range(5)], .022, BRONZE()); tower(.02, s * .68, .28, 1.15)
        # Eyes sunk under a heavy iron brow, so that the front is a face even from above.
        box((.2, .3, .1), at(1.08, s * .23, .3), DARK(), (0, .5, s * .12), .02); ball(.075, at(1.13, s * .23, .36), lamp('#ff9a14', 2.4), (.8, 1.5, .7), 16); box((.2, .4, .09), at(.93, s * .23, .43), iron, (0, .3, s * .2), .025); box((.52, .1, .2), at(.98, s * .5, .1), iron, (0, 0, s * .22), .03)
        jet(-.98, s * .24, .2, .16, '#4ff0d0')
    plate([(1.44, 0), (1.36, .2), (1.18, .52), (1.02, .54)], .24, .0, iron, bevel=.04, top=.93); plate([(1.47, 0), (1.385, .21), (1.2, .55), (1.12, .55), (1.3, .19), (1.36, 0)], .07, .08, BRONZE(), bevel=.012); bolts([(1.3, 0, .24), (1.2, .18, .24), (1.2, -.18, .24), (1.12, .4, .24), (1.12, -.4, .24)], .026, BRONZE())
    for f, r in ((.31, .56), (-.33, .55)):  # iron bands holding the slabs together
        o = torus(r, .035, at(f, 0, .2), iron, (0, math.pi / 2, 0)); o.scale = (.72, 1.02, 1.6); bolts([(f, r * 1.02 * math.cos(a), .2 + r * .74 * math.sin(a)) for a in (.75, 1.25, 1.89, 2.39)], .026, BRONZE())
    box((.5, .5, .24), at(-1.02, 0, .04), DARK(), taper=.85, bevel=.03); r = random.Random(3)
    for k in range(15):  # the crest: tall over the brow, falling away aft, like the Elder's own
        f = .74 - k * .1; h = .4 - k * .017 + r.random() * .08; w = .085 - k * .002; lathe([(w * .9, -.15), (w, h * .6), (w * .2, h), (0, h * 1.01)], at(f, (-1) ** k * (.03 + .045 * r.random()), .5 + .05 * math.sin((f + .6) * 2.2)), c, 6, ((-1) ** k * r.uniform(-.3, -.05), .5, r.random()), sharp=8, bevel=.004)
    for f, y, z in ((.42, .4, .3), (-.5, .42, .28), (-.62, -.4, .28), (.36, -.42, .3)):
        for k in range(4): lathe([(.03, -.06), (.034, .1), (.006, .17), (0, .172)], at(f + r.uniform(-.06, .06), y + r.uniform(-.05, .05), z), c, 6, (r.uniform(-.5, .5), r.uniform(-.5, .5), 0), sharp=8, bevel=.003)

def _grow(k):
    for o in list(bpy.data.objects):
        o.location *= k; o.scale *= k

def contempt():
    """The Contempt of Court. A Chelk gunship promoted far beyond its needs: a judge's ruff, a bench, and gilding."""
    gunship(); _grow(1.2); m = shell(); d = paint('#54132a', .4, .3); g = BRONZE(); ruff = plain('#e6dcc4', 0, .6, Subsurface_Weight=.2); robe = paint('#2a1338', .2, .5)
    rim = [(-.84, .42), (-.62, 1.27), (.12, 1.52), (1.15, 1.22), (1.45, .88)]; both(lambda s: tube([(x, s * y, .27) for x, y in rim], .03, g))
    # Aft wings, swept back, each tipped with a finial.
    both(lambda s: (prism([(-.7, s * .3), (-.95, s * .85), (-1.5, s * 1.18), (-1.36, s * .8), (-1.2, s * .26)], .1, (0, 0, .22), d, bevel=.03), tube([(-.72, s * .36, .32), (-.96, s * .86, .32), (-1.5, s * 1.18, .29)], .024, g), lathe([(.05, 0), (.065, .05), (.03, .1), (.045, .14), (0, .24)], (-1.46, s * 1.16, .27), g, 16, (0, -math.pi / 2, s * -.45), sharp=60)))
    # The ruff: pleats round the neck, standing like the collar in Vex's portrait.
    for i in range(23):
        a = -2.0 + 4.0 * i / 22; x, y = .6 + .42 * math.cos(a), .56 * math.sin(a); z = .36 + .2 * max(0, 1 - abs(y) / .6); box((.17, .045, .15), (x, y, z), ruff, (0, .35 if i % 2 else .1, math.atan2(y * .75, x - .6)), .016)
    # The bench: three steps, a canopy, and the seal in the middle of it.
    box((.8, .6, .1), (-.42, 0, .52), robe, bevel=.02); box((.62, .44, .1), (-.44, 0, .62), d, bevel=.02); box((.8, .62, .025), (-.42, 0, .6), g, bevel=.006); box((.62, .46, .025), (-.44, 0, .715), g, bevel=.006); box((.4, .28, .16), (-.48, 0, .735), robe, bevel=.02); box((.44, .32, .03), (-.48, 0, .89), g, bevel=.008); box((.02, .2, .06), (-.275, 0, .8), lamp('#ffb04a', 3), bevel=.004)
    cyl(.11, .035, (-.48, 0, .92), g, n=8); ball(.075, (-.48, 0, .965), plain('#c01838', .1, .08, Coat_Weight=1.0), (1, 1, .6))
    for i in range(5): y = (i - 2) * .16; lathe([(.055, 0), (.045, .14), (.018, .3), (0, .37)], (-.86, y, .6 - abs(y) * .3), d, 14, (-y * 1.6, -.7, 0), sharp=80)
    both(lambda s: (tower(.28, s * 1.12, .42, 1.35, 1), ball(.13, (-1.02, s * .5, .28), lamp('#ff7a2a', 4), n=18), lathe([(.13, 0), (.165, .08), (.17, .24), (.13, .3)], (-.78, s * .5, .28), DARK(), 24, (0, -math.pi / 2, 0)), torus(.166, .018, (-.9, s * .5, .28), g, (0, math.pi / 2, 0)), [ball(.028, (-.5 + i * .25, s * (1.2 + .05 * i if i < 3 else 1.42 - i * .04), .36), g, n=10) for i in range(6)]))
    # Prow guns, thicker than the sister ship's and banded in brass.
    both(lambda s: (tube([(.95, s * .13, .2), (1.75, s * .13, .2)], .055, STEEL()), tube([(1.6, s * .13, .2), (1.8, s * .13, .2)], .075, DARK()), torus(.066, .018, (1.3, s * .13, .2), g, (0, math.pi / 2, 0)), torus(.066, .018, (1.48, s * .13, .2), g, (0, math.pi / 2, 0))))

def helion():
    """Clean, white and expensive. The sun on its back is the company's."""
    w = paint('#e9e7e1', .12, .3, .35, grime=.45); amber = paint('#f0982a', .25, .34, .5); grey = paint('#59606e', .6, .35, .5); dark = DARK()
    plate([(1.12, 0), (1.02, .07), (.35, .19), (-.55, .24), (-.72, .2)], .2, .08, w, bevel=.035, top=.86); plate([(.62, 0), (.5, .07), (.2, .12), (-.55, .15)], .1, .27, w, bevel=.03, top=.8)
    plate([(1.0, .0), (.96, .035), (.62, .06), (.62, 0)], .02, .275, amber, bevel=.004); both(lambda s: prism([(-.3, s * .165), (.5, s * .225), (.5, s * .19), (-.3, s * .125)], .014, (0, 0, .275), amber, bevel=.003))
    plate([(.57, 0), (.47, .068), (.2, .1), (.12, .1)], .055, .33, glass('#1f3a5a', .04, .1), bevel=.012, top=.75)
    # The company's sun: a disc in a ring, with rays.
    cyl(.17, .03, at(-.28, 0, .36), grey, n=40); cyl(.1, .02, at(-.28, 0, .39), lamp('#ffb84a', 2.2), n=32); torus(.17, .018, at(-.28, 0, .385), amber); ring(12, .135, lambda x, y, a: box((.05, .014, .014), (.28 + x, y, .39), amber, (0, 0, a), .003))
    def side(s):
        prism([(-.12, s * .17), (.12, s * .46), (.4, s * .5), (.46, s * .18)], .07, (0, 0, .13), w, bevel=.018, top=1.0)
        along([(.05, -.46), (.09, -.44), (.105, -.2), (.105, .28), (.07, .5), (.02, .62), (0, .63)], -.06, s * .56, .17, w, sharp=50); band(.107, .016, .16, s * .56, .17, amber); band(.107, .01, -.24, s * .56, .17, grey); jet(-.42, s * .56, .17, .095, '#ffd890'); box((.4, .03, .05), at(-.08, s * .56, .265), grey, bevel=.008)
        # Panels to catch the sun.
        prism([(-.16, s * .64), (-.08, s * .98), (.3, s * .98), (.36, s * .64)], .03, (0, 0, .15), w, bevel=.008)
        for i in range(3):
            for j in range(2): box((.12, .12, .012), (-.02 + i * .135 + j * .015, s * (.74 + j * .14), .18), plain('#12306e', .5, .12, Coat_Weight=1.0, Emission_Color=(.01, .05, .3, 1), Emission_Strength=.4), bevel=.004)
        box((.3, .03, .1), at(-.11, s * .985, .12), amber, bevel=.008); ball(.018, at(.06, s * .985, .2), lamp('#7dffb0' if s > 0 else '#ff5a3c', 6), n=10)
        prism([(0, 0), (.26, 0), (.34, .26), (.2, .26)], .03, (.42, s * .13 + .015, .3), w, (math.pi / 2 - s * .25, 0, 0), bevel=.007); jet(-.6, s * .1, .19, .1, '#ffd890'); gun(.72, s * .2, .15, .3, .02); box((.24, .06, .07), at(.6, s * .2, .115), grey, bevel=.012)
        for i in range(5): box((.035, .012, .022), at(.05 - i * .1, s * (.212 + i * .006), .2), WINDOW(), bevel=.002)
    both(side); greebles(8, (-.62, -.48), (.02, .12), .35, 4, [grey, dark], .035)
