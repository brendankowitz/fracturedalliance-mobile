"""What is left of a boat, and the wreckage round it, as the camera sees ships. Usage: bake.py <out dir> wrecks:half-boat ...

half-boat lies with its nose to the right of the picture and its hatch towards the bottom. Its window is baked dark: the game lights it.
"""
from hulls import *
from forge import _obj
from mathutils import noise as grain
import turn

def torn(o, along, seed, deep=.2):
    """Tears the open end of a spun hull: whatever lies past `along` is bitten away unevenly."""
    for v in o.data.vertices:
        if v.co.z > along:
            a = math.atan2(v.co.y, v.co.x); v.co.z -= deep * (.5 + .5 * grain.noise(Vector((math.cos(a) * 2.6, math.sin(a) * 2.6, seed)))) + deep * .7 * max(0, grain.noise(Vector((math.cos(a) * 7, math.sin(a) * 7, seed + 4))))
            k = 1 + .1 * grain.noise(Vector((math.cos(a) * 4, math.sin(a) * 4, seed + 9))); v.co.x *= k; v.co.y *= k
    return o
def shell_of(outer, thick, mat):
    """A hull open at its far end, with an inside."""
    inner = [(max(r - thick, .01), z + (thick if i == 0 else 0)) for i, (r, z) in enumerate(outer)][::-1]
    return outer + inner

def half_boat():
    """Patched and tusked like the boat he hires out, but larger. The aft half is gone; the round window is the one that still has air behind it."""
    rust = paint('#a0632f', .5, .45, 1.3); dark = DARK()
    outer = [(0, 0), (.2, .02), (.42, .14), (.56, .36), (.62, .7), (.63, 1.1), (.62, 1.5), (.61, 1.72)]
    # Forwards is -x, and the spun shape grows towards +x, where it is torn.
    hull = lathe(shell_of(outer, .045, rust), at(1.0, 0, .3), rust, 96, (0, math.pi / 2, 0), sharp=50); torn(hull, 1.2, 3.1, .34)
    lathe([(.0, 0), (.585, 0), (.585, .03), (0, .03)], at(-.12, 0, .3), dark, 48, (0, math.pi / 2, 0))  # the bulkhead that held
    torus(.3, .03, at(-.16, 0, .3), BRONZE(), (0, math.pi / 2, 0)); ball(.05, at(-.17, .0, .3), lamp('#ff5a3c', 3), n=12)
    for i, f in enumerate((-.24, -.42)):
        o = torus(.575, .022, at(f, 0, .3), STEEL(), (0, math.pi / 2, 0)); 
    for f, a, w, l, m, tilt in ((.42, 1.0, .34, .36, VERD(), .1), (.05, 1.85, .4, .34, CREAM(), -.1), (.5, 2.45, .24, .24, COPPER(), .16), (-.25, 1.15, .3, .3, SLATE(), .05), (.62, 1.62, .22, .22, STEEL(), -.08), (-.22, 2.75, .28, .3, COPPER(), -.06), (-.3, 2.1, .28, .24, VERD(), .12)):
        r = .625 if f < .4 else .6; y, z = -r * math.cos(a), .3 + r * math.sin(a); c, k = math.cos(math.pi / 2 - a), math.sin(math.pi / 2 - a)
        box((l, w, .035), at(f, y, z - .01), m, (math.pi / 2 - a, 0, tilt), .01)
        for p in (-.42, .42):
            for q in (-.42, .42): ball(.017, at(f + p * l, y + q * w * c - .03 * k, z + q * w * k + .03 * c), STEEL(), n=8)
    for f in (.72, .2): band(.612 if f > .5 else .635, .02, f, 0, .3, dark)
    # The window, on top and a little towards us, with a thick brass rim.
    a = 1.18; y, z = .6 * math.cos(a), .3 + .6 * math.sin(a); tilt = -(math.pi / 2 - a)
    lathe([(.33, 0), (.33, .06), (.29, .085), (.26, .07), (.255, .02), (0, .02)], at(.42, y, z), BRONZE(), 48, (tilt, 0, 0)); cyl(.256, .03, at(.42, y, z), plain('#0a0d14', 0, .2, Coat_Weight=1.0), n=40, rot=(tilt, 0, 0))
    ring(10, .298, lambda x, w, _: ball(.018, at(.42 - x, y + w * math.cos(tilt) - .075 * math.sin(tilt), z + w * math.sin(tilt) + .075 * math.cos(tilt)), STEEL(), n=8))
    # The hatch, low on the side that we come to.
    cyl(.2, .1, at(.0, .55, .3), STEEL(), n=40, rot=(-math.pi / 2, 0, 0)); torus(.2, .028, at(.0, .65, .3), BRONZE(), (math.pi / 2, 0, 0)); cyl(.15, .03, at(.0, .64, .3), VERD(), n=32, rot=(-math.pi / 2, 0, 0))
    ivory = plain('#e8dcc0', 0, .3, Coat_Weight=.5); both(lambda s: (tube([at(.86, s * .26, .2), at(1.1, s * .32, .1), at(1.32, s * .27, .12), at(1.46, s * .18, .2)], .058, ivory, True), band(.08, .022, .98, s * .29, .16, BRONZE())))
    # One wing is still there, and a stump of the other.
    prism([(-.5, -.5), (-.1, -1.08), (.2, -1.1), (.22, -.5)], .07, (0, 0, .24), VERD(), bevel=.014); prism([(-.2, -.62), (.0, -.92), (.12, -.92), (.1, -.62)], .02, (0, 0, .31), CREAM(), bevel=.005)
    # What hung inside, hanging out.
    q = random.Random(4)
    for i in range(9):
        a = q.uniform(0, math.tau); r = q.uniform(.15, .5); y0, z0 = r * math.cos(a), .3 + r * math.sin(a); tube([at(-.2, y0, z0), at(-.55, y0 * 1.1, z0 + q.uniform(-.1, .1)), at(-.8 - q.uniform(0, .3), y0 * q.uniform(.8, 1.7), z0 + q.uniform(-.25, .2))], q.choice((.012, .018, .024)), q.choice((COPPER(), dark, BRONZE(), STEEL())), True, .7)
    for x, y, z, s, m in ((-.98, .42, .4, .13, CREAM()), (-1.12, -.1, .3, .09, COPPER()), (-.9, -.5, .35, .1, rust), (-1.22, .22, .5, .07, VERD())): box((s * 1.5, s, .025), at(x, y, z), m, (q.uniform(-1, 1), q.uniform(-1, 1), q.uniform(0, 3)), .005)
    crate(-.42, .1, .0, (.24, .2, .16), CREAM())

def ribs():
    """A slice of a great hull, with its ribs showing."""
    w, d = paint('#5d6a80', .5, .5), DARK(); outer = [(.92, -.5), (.94, 0), (.92, .5)]
    o = lathe(outer + [(.86, .5), (.88, 0), (.86, -.5)], (0, 0, 0), w, 72, (0, math.pi / 2, 0), sharp=50); torn(o, .3, 8, .3)
    for x in (-.4, -.13, .14, .38): torus(.84, .035, (x, 0, 0), BRONZE() if x == .14 else STEEL(), (0, math.pi / 2, 0))
    box((.95, 1.6, .05), (0, 0, -.1), d, bevel=.01); [box((.9, .05, .1), (0, y, -.08), STEEL(), bevel=.01) for y in (-.55, 0, .55)]
    q = random.Random(9)
    for _ in range(12): x, y = q.uniform(-.4, .4), q.uniform(-.7, .7); s = q.uniform(.08, .22); box((s, s * q.uniform(.6, 1.4), s * .8), (x, y, -.05), q.choice((CREAM(), VERD(), COPPER(), d)), (0, 0, q.uniform(0, 3)), .01)
    for x, a in ((-.2, 1.2), (.2, 1.9), (0, 2.5)): box((.3, .36, .03), (x, .95 * math.cos(a), .95 * math.sin(a)), q.choice((CREAM(), VERD())), (a - math.pi / 2, 0, .1), .008)
def engine():
    """An engine as big as a house, which will not be needed again."""
    d = DARK(); lathe([(.95, 0), (.99, .06), (.86, .5), (.6, .86), (.5, .94), (.44, .9), (.72, .5), (.86, .08)], (0, 0, -.5), STEEL(), 72, (0, .5, 0), sharp=40); [torus(r, .035, (z * .48, 0, -.5 + z * .88), m, (0, .5, 0)) for r, z, m in ((.93, .2, COPPER()), (.74, .68, BRONZE()), (.56, .92, COPPER()))]
    box((.7, .8, .4), (.5, 0, .36), d, (0, .5, 0), .04); [cyl(.13, .5, (.62, y, .34), VERD(), n=24, rot=(0, .5, 0)) for y in (-.26, .0, .26)]
    q = random.Random(2); [tube([(.6, y, .6), (.85, y * 1.6, .9), (1.0, y * 2.3, .7)], .03, q.choice((COPPER(), BRONZE())), True) for y in (-.3, -.1, .15, .33)]
    ring(14, .9, lambda x, y, a: box((.05, .1, .34), (x * .9 - .02, y, -.4 - x * .4), d, (0, .5, a), .008))
def tank():
    """Two tanks in a cradle, one of them burst."""
    c, v, s = CREAM(), VERD(), STEEL()
    o = lathe([(0, -.95), (.3, -.88), (.42, -.7), (.43, .7), (.3, .88), (0, .95)], (0, -.44, 0), c, 56, (0, math.pi / 2, 0), sharp=70); p = lathe(shell_of([(0, -.95), (.3, -.88), (.42, -.7), (.43, .1), (.42, .5)], .04, v), (0, .46, 0), v, 72, (0, math.pi / 2, 0), sharp=50); torn(p, .3, 5, .4)
    for x in (-.55, 0, .5): box((.09, 1.9, .1), (x, 0, -.5), DARK(), bevel=.02); torus(.44, .025, (x, -.44, 0), BRONZE(), (0, math.pi / 2, 0))
    torus(.44, .025, (-.5, .46, 0), COPPER(), (0, math.pi / 2, 0)); [box((1.5, .08, .08), (0, y, -.44), s, bevel=.015) for y in (-.85, 0, .88)]; tube([(-.6, -.44, .44), (-.6, 0, .62), (-.6, .46, .44)], .05, COPPER(), True); cyl(.09, .12, (0, -.44, .4), BRONZE(), n=20)
    q = random.Random(3); [box((q.uniform(.1, .3), q.uniform(.1, .25), .025), (q.uniform(.5, 1), q.uniform(.1, .8), q.uniform(-.2, .3)), v, (q.uniform(-1, 1), q.uniform(-1, 1), 0), .006) for _ in range(6)]

# name: (model, frame, where its middle is in the frame, how it is turned)
WRECKS = {'half-boat': (half_boat, 200, 150, 100, 78, 90), 'wreck-ribs': (ribs, 120, 120, 60, 60, 25), 'wreck-bell': (engine, 120, 120, 60, 60, 0), 'wreck-tank': (tank, 120, 120, 60, 60, 0)}
def setup(name):
    model, w, h, x, y, turned = WRECKS[name]; model(); turn.rig().rotation_euler = (0, 0, -math.radians(turned))
    stage(w, h, x, y, elev=turn.SHIP_ELEV, azim=0, samples=int(os.environ.get('SPP', 96)), ground=False, exposure=.4, scale=4)
