"""Hulls, warheads and the engine bell. Ours fly up the screen, theirs come down it."""
from forge import *
from forge import _hex
import os

def plate(pts, h, z, m, **k):
    """Outline in (forward, side), mirrored."""
    q = pts + [(x, -y) for x, y in reversed(pts) if abs(y) > 1e-6]; return prism([(-x, y) for x, y in q], h, (0, 0, z), m, **k)
def both(f):
    for s in (-1, 1): f(s)
def greebles(n, xs, ys, z, seed, mats, s=.05):
    r = random.Random(seed)
    for _ in range(n):
        x, y = r.uniform(*xs), r.uniform(*ys); a, b, h = r.uniform(.4, 1.7) * s, r.uniform(.4, 1.7) * s, r.uniform(.3, 1) * s; m = r.choice(mats)
        for q in (-1, 1): box((a, b, h), (-x, y * q, z), m, bevel=.005)
def jet(x, y, z, r, col='#59d8ff'):
    lathe([(r * .75, 0), (r, .06), (r * .95, .2), (r * .7, .24)], (-x, y, z), DARK(), 28, (0, -math.pi / 2, 0) if False else (0, math.pi / 2, 0)); ball(r * .72, (-x + .235, y, z), lamp(col, 4), n=16)
def gun(x, y, z, L=.3, r=.02, d=-1): tube([(-x, y, z), (-x + d * L, y, z)], r, STEEL()); tube([(-x + d * L * .75, y, z), (-x + d * L * 1.05, y, z)], r * 1.5, DARK())
def tower(x, y, z, k=1, d=-1): cyl(.1 * k, .05 * k, (-x, y, z), STEEL(), n=24); dome(.085 * k, .08 * k, (-x, y, z + .05 * k), COPPER(), 24); [gun(x + .05 * k, y + s * .03 * k, z + .085 * k, .22 * k, .014 * k, d) for s in (-1, 1)]

def scout():
    lathe([(0, -.42), (.07, -.38), (.13, -.15), (.15, .15), (.1, .34), (.07, .36)], (0, 0, .15), CREAM(), 36, (0, math.pi / 2, 0)); ball(.08, (-.2, 0, .24), glass('#2f9fd0', .05, .2), (1.6, .8, .7)); torus(.21, .014, (-.36, 0, .15), BRONZE(), (0, math.pi / 2, 0)); ring(3, .2, lambda x, y, a: tube([(-.36, x, .15 + y), (-.22, x * .5, .15 + y * .5)], .009, BRONZE()))
    both(lambda s: prism([(.1, s * .1), (.42, s * .36), (.46, s * .34), (.34, s * .08)], .03, (0, 0, .13), VERD())); jet(-.32, 0, .15, .085); torus(.151, .012, (.1, 0, .15), COPPER(), (0, math.pi / 2, 0))
def fighter():
    plate([(.78, 0), (.5, .1), (.1, .14), (-.42, .14)], .15, .1, CREAM(), top=.8, bevel=.03); plate([(.3, .1), (-.24, .74), (-.42, .74), (-.36, .1)], .045, .13, VERD()); plate([(.18, .12), (-.22, .52), (-.27, .5), (.05, .12)], .02, .17, CREAM()); both(lambda s: (box((.24, .05, .05), (.3, s * .74, .115), COPPER()), gun(-.2, s * .46, .11, .34), gun(-.28, s * .58, .11, .3), prism([(-.16, 0), (.14, 0), (.16, .22), (.06, .22)], .03, (.3, s * .2, .2), COPPER(), (math.pi / 2, 0, 0)), jet(-.38, s * .15, .17, .085), box((.24, .1, .08), (.22, s * .15, .2), STEEL())))
    ball(.1, (-.2, 0, .24), glass('#2f9fd0', .05, .2), (2.0, .75, .75)); greebles(6, (-.32, 0), (.02, .1), .24, 3, [STEEL(), BRONZE(), DARK()], .035); box((.05, .24, .012), (.05, 0, .245), COPPER())
def bastion():
    plate([(1.6, 0), (1.5, .16), (.9, .34), (-1.15, .4), (-1.3, .28)], .24, .1, CREAM(), bevel=.03); plate([(1.2, 0), (1.0, .14), (.5, .24), (-1.0, .28)], .14, .34, SLATE(), bevel=.02); plate([(.7, .3), (.4, .74), (-.7, .82), (-1.0, .7), (-1.0, .3)], .2, .06, VERD(), bevel=.03); plate([(.35, .5), (.25, .68), (-.55, .74), (-.62, .5)], .05, .26, CREAM())
    box((.5, .34, .16), (.45, 0, .48), STEEL()); box((.3, .24, .14), (.5, 0, .64), CREAM()); box((.02, .2, .05), (.345, 0, .69), lamp('#8fe6ff', 6), bevel=.004); tube([(.55, .06, .78), (.55, .06, 1.02)], .01, STEEL()); torus(.07, .012, (.6, -.04, .84), BRONZE(), (0, .6, 0)); both(lambda s: [box((.03, .02, .04), (-.5 + i * .16, s * .356 , .2), WINDOW(), bevel=.003) for i in range(9)])
    tower(.95, 0, .48, 1.35); tower(.35, 0, .48, 1.35); both(lambda s: (tower(.05, s * .6, .31, 1.1), tower(-.42, s * .62, .31, 1.1), jet(-1.16, s * .19, .26, .15), jet(-.98, s * .56, .18, .11), box((.7, .07, .07), (-.1, s * .84, .1), BRONZE()))); greebles(26, (-1.0, .8), (.05, .26), .48, 6, [STEEL(), BRONZE(), DARK(), COPPER()], .06); greebles(14, (-.9, .3), (.4, .7), .27, 8, [STEEL(), DARK(), BRONZE()], .05)
    for x in (-1.1, .15, .85): box((.05, .7 if x > -1 else .5, .015), (x, 0, .345), COPPER(), bevel=.003)
def shell(): return paint('#8e1f33', .35, .28, .5, '#e08a6a')
def raider():
    m = shell(); ball(.3, (0, 0, .16), m, (1.35, .85, .5)); [torus(.25 - abs(i) * .03, .022, (-.04 - i * .11, 0, .15), paint('#54132a', .4, .3), (0, math.pi / 2, 0)) for i in (0, 1, 2)]; ball(.09, (.27, 0, .22), lamp('#ff9a1a', 1.6), (1.2, 1, .7))
    both(lambda s: (prism([(-.3, s * .16), (-.12, s * .62), (.3, s * .7), (.62, s * .5), (.3, s * .5), (.1, s * .2)], .08, (0, 0, .1), m, bevel=.025), tube([(.1, s * .5, .1), (.62, s * .5, .1)], .026, STEEL()), tube([(.5, s * .5, .1), (.64, s * .5, .1)], .036, DARK()), prism([(-.05, 0), (.2, 0), (-.18, .2)], .02, (-.05, s * .42, .16), paint('#54132a'), (math.pi / 2, 0, 0)), ball(.06, (-.4, s * .12, .16), lamp('#ff7a2a', 4), n=14), tube([(.3, s * .1, .14), (.5, s * .16, .1), (.54, s * .05, .08)], .025, BRONZE(), True)))
def gunship():
    m = shell(); d = paint('#54132a', .4, .3); ball(.62, (0, 0, .25), m, (1.65, .8, .48)); [torus(.5 - abs(i - .5) * .09, .035, (-.1 + i * .27 - .3, 0, .22), d, (0, math.pi / 2, 0)) for i in range(4)]
    both(lambda s: (prism([(-.7, s * .3), (-.5, s * 1.05), (.1, s * 1.25), (.95, s * 1.0), (1.2, s * .72), (.7, s * .82), (.35, s * .7), (.1, s * .35)], .16, (0, 0, .14), m, bevel=.045), prism([(-.4, s * .7), (-.05, s * 1.0), (.6, s * .92), (.3, s * .78)], .06, (0, 0, .3), d), tower(-.1, s * .85, .33, 1.4, 1), [prism([(-.09, 0), (.12, 0), (-.14, .28)], .035, (-.25 + i * .3, s * (.98 - i * .05), .28), d, (math.pi / 2, 0, 0)) for i in range(3)], tube([(.7, s * .3, .2), (1.1, s * .42, .16), (1.25, s * .2, .12)], .06, BRONZE(), True), ball(.12, (-.98, s * .22, .24), lamp('#ff7a2a', 4), n=18), ball(.05, (.86, s * .16, .38), lamp('#ffd24a', 8), n=12), gun(-.9, s * .1, .2, .4, .035, 1)))
    dome(.17, .16, (.35, 0, .5), lamp('#ff8a10', 1.3)); greebles(10, (-.2, .6), (.05, .25), .52, 5, [d, BRONZE(), DARK()], .06)
def hauler():
    box((2.0, .62, .2), (0, 0, .1), CREAM(), bevel=.03); box((1.9, .5, .06), (0, 0, .3), DARK()); cols = (VERD(), BRONZE(), COPPER(), SLATE())
    for i in range(4):
        box((.36, .56, .32), (-.42 + i * .4, 0, .34), cols[i], bevel=.018); [box((.02, .58, .34), (-.53 + i * .4 + k * .11, 0, .335), cols[i], bevel=.006) for k in range(3)]
    box((.4, .5, .42), (-.86, 0, .24), CREAM(), taper=.85, bevel=.04); box((.03, .36, .12), (-1.06, 0, .46), glass('#2f9fd0', .05, .1), (0, -.15, 0)); box((.24, .3, .08), (-.82, 0, .66), STEEL()); torus(.09, .014, (-.75, 0, .84), BRONZE(), (0, .7, 0)); 
    both(lambda s: [(cyl(.17, .3, (x, s * .52, .02), STEEL(), n=32), torus(.172, .02, (x, s * .52, .22), BRONZE()), ball(.12, (x, s * .52, .0), lamp('#39b8ff', 4), n=20), box((.2, .2, .08), (x, s * .38, .14), DARK())) for x in (-.62, .72)]); greebles(9, (-.95, .8), (.26, .3), .3, 4, [STEEL(), BRONZE(), DARK()], .06)

def fins(m, z=.0, r=.12, n=4): ring(n, r, lambda x, y, a: prism([(0, 0), (.16, -.06), (.16, .1), (0, .3)], .02, (x, y, z), m, (math.pi / 2, 0, a)), .4)
def body(r, h, m): lathe([(r * .8, 0), (r, .04), (r, h)], (0, 0, 0), m); [torus(r, .012, (0, 0, z * h), DARK()) for z in (.2, .55)]; cyl(r * .7, .05, (0, 0, -.05), DARK(), n=24)
def blast(): body(.13, .62, COPPER()); lathe([(.13, .62), (.11, .76), (.05, .9), (0, .93)], (0, 0, 0), CREAM(), sharp=60); torus(.13, .02, (0, 0, .62), CREAM()); fins(COPPER())
def scatter(fin=STEEL): body(.17, .5, BRONZE()); ring(6, .1, lambda x, y, a: lathe([(.05, .5), (.05, .66), (0, .76)], (x, y, 0), COPPER(), 16, sharp=60)); lathe([(.05, .5), (.05, .74), (0, .84)], (0, 0, 0), COPPER(), 16, sharp=60); torus(.17, .02, (0, 0, .5), CREAM()); fins(fin(), r=.16)
def burner(): ring(3, .1, lambda x, y, a: (lathe([(.085, 0), (.09, .5), (.05, .64), (0, .68)], (x, y, 0), BRONZE(), 24, sharp=60), torus(.09, .012, (x, y, .4), COPPER()))); torus(.18, .022, (0, 0, .2), STEEL()); torus(.18, .022, (0, 0, .44), STEEL()); ball(.05, (0, 0, .72), lamp('#ff7a2a', 8)); fins(COPPER(), r=.16)
def breaker(fin=STEEL): body(.14, .42, SLATE()); [lathe([(.17 - i * .028, 0), (.17 - i * .028, .03), (.1 - i * .02, .075)], (0, 0, .42 + i * .075), BRONZE(), 24) for i in range(6)]; fins(fin(), r=.13)
def decoy(): body(.11, .4, VERD()); ball(.19, (0, 0, .56), plain('#3fa0c0', .3, .06, Coat_Weight=1.0)); torus(.25, .014, (0, 0, .56), BRONZE(), (.4, .2, 0)); torus(.25, .014, (0, 0, .56), BRONZE(), (-.6, .5, 0)); fins(VERD(), r=.1)
def bell(): lathe([(.17, .62), (.2, .5), (.15, .42), (.2, .3), (.29, .12), (.33, 0), (.29, 0), (.15, .3)], (0, 0, 0), STEEL(), sharp=40); torus(.2, .025, (0, 0, .46), COPPER()); ring(10, .23, lambda x, y, a: tube([(x * .85, y * .85, .4), (x * 1.4, y * 1.4, .02)], .012, BRONZE())); ball(.2, (0, 0, .05), lamp('#ff7a1a', 3), (1, 1, .3)); box((.5, .5, .18), (0, 0, .56), DARK())
SHIPS = {'scout': (scout, 70, 70), 'fighter': (fighter, 90, 100), 'bastion': (bastion, 110, 170), 'raider': (raider, 90, 90), 'gunship': (gunship, 150, 160), 'hauler': (hauler, 0, 0)}
def setup(name):
    q = int(os.environ.get('SPP', 128))
    if name == 'hauler': hauler(); return stage(170, 140, 85, 82, samples=q, ground=False, px=PX * 1.3, azim=62, exposure=.35)
    if name in SHIPS: f, w, h = SHIPS[name]; f(); return stage(w, h, w / 2, h / 2 + 6, elev=math.radians(56), azim=0, samples=q, ground=False, exposure=.4, scale=4)
    globals()[name](); stage(60, 72, 30, 58, elev=math.radians(8), azim=30, samples=q, ground=False, px=56, exposure=.4, scale=4)
