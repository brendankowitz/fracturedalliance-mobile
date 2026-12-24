"""Palette icons for things that are not built on the board. Same view and light as the buildings."""
from ships import *
from maprocks import boulder, shards, gem, stone, seam
import hulls

def scan():
    """A surveyor's glass held over a rock, with what is inside it showing."""
    boulder((0, 0, .1), .4, stone('#8c8078', '#3a3331', '#bfb2a4', 2.0), 4, 6, .22).scale = (1, 1, .55); shards((.05, 0, .26), (0, 0, 1), 7, .3, gem('#0fae9c', .8), 3, .5)
    face = (0, math.radians(52), -math.pi / 4); c = Vector((.36, -.36, .62)); n = Vector((math.sin(face[1]) * math.cos(face[2]), math.sin(face[1]) * math.sin(face[2]), math.cos(face[1]))); r = Vector((math.sin(math.pi / 4), math.cos(math.pi / 4), 0)); u = n.cross(r) * (1 if n.cross(r).z > 0 else -1); at = lambda a, b, d=0: tuple(c + r * a + u * b + n * d)
    torus(.42, .062, at(0, 0), BRONZE(), face, 72); torus(.36, .022, at(0, 0, .035), DARK(), face, 72)
    pane = plain('#46ffd0', 0, .05, Alpha=.2, Coat_Weight=1.0); lathe([(0, 0), (.37, 0)], at(0, 0), pane, 64, face)
    lit = lamp('#6affd8', 2.6); torus(.13, .009, at(0, 0, .02), lit, face); torus(.25, .009, at(0, 0, .02), lit, face); tube([at(0, 0, .02), at(.24, .26, .02)], .014, lit); ball(.035, at(.12, -.07, .03), lamp('#ffb84a', 5), n=12); ball(.026, at(-.17, .1, .03), lamp('#ffb84a', 5), n=12)
    for k in range(4): a = math.pi / 4 + math.pi / 2 * k; ball(.045, at(.42 * math.cos(a), .42 * math.sin(a), .05), STEEL(), n=12)
    d = lambda s: at(-s * .74, -s * .67); tube([d(.46), d(.6)], .05, BRONZE()); tube([d(.58), d(.98)], .085, COPPER()); [tube([d(s), d(s + .035)], .096, DARK()) for s in (.62, .74, .86)]; ball(.1, d(1.0), BRONZE(), n=20)

def fleet():
    """Three of ours in an arrowhead."""
    for x, y, z in ((-.62, 0, .1), (.3, -.72, 0), (.3, .72, 0)): before = set(bpy.data.objects); fighter(); [setattr(o, 'location', o.location + Vector((x, y, z))) for o in set(bpy.data.objects) - before]

def comms():
    """A ship's telephone: handset, dial, and somebody on the line."""
    w, v, d, g, c = CREAM(), VERD(), DARK(), BRONZE(), COPPER(); box((.74, .92, .12), (0, 0, 0), d, bevel=.03); box((.66, .84, .5), (0, 0, .1), v, bevel=.06, taper=.78); face = (0, math.radians(76), 0)
    cyl(.21, .05, (.29, -.12, .33), g, n=48, rot=face); cyl(.17, .05, (.31, -.12, .33), w, n=48, rot=face); ring(9, .115, lambda x, y, a: ball(.027, (.352 - y * .25, -.12 + x, .345 + y * .97), d, n=10)); ball(.05, (.36, -.12, .345), c, n=16)
    box((.03, .2, .2), (.31, .25, .25), d, (0, -.22, 0), .01); box((.02, .16, .16), (.325, .25, .27), lamp('#7dffb0', 1.5), (0, -.22, 0), .006); [box((.012, .018, h), (.34, .19 + i * .03, .28), d, (0, -.22, 0), .002) for i, h in enumerate((.04, .1, .06, .12, .05))]
    for y in (-.25, .25): box((.24, .07, .15), (0, y, .58), g, bevel=.02)
    tube([(0, -.44, .79), (0, -.25, .85), (0, .25, .85), (0, .44, .79)], .068, c, True)
    for s in (-1, 1): lathe([(.1, .1), (.16, .04), (.17, -.07), (.13, -.09), (0, -.09)], (0, s * .46, .74), c, 32, (s * -.12, 0, 0), sharp=40); torus(.165, .014, (0, s * .465, .7), g, (s * -.12, 0, 0))
    tube([(-.2, .38, .5), (-.2, .38, 1.35)], .022, STEEL(), tip=.6); ball(.06, (-.2, .38, 1.38), lamp('#ff5a3c', 7), n=16)
    tube([(.02 + .035 * math.cos(t * 1.9), -.48 - .06 * math.sin(math.pi * t / 60) * 2 + .035 * math.sin(t * 1.9), .64 - .56 * t / 60) for t in range(61)], .016, d, True)

def freighter(): hulls.freighter()

def plans():
    """A rolled plan standing in a small crate, as the hauler brings it."""
    w, d, paper, inside = CREAM(), DARK(), plain('#2f6fd6', 0, .55), plain('#e9f1ff', 0, .6); wood = paint('#a8743e', 0, .7, .5, '#d9b07c')
    box((.86, .86, .1), (0, 0, 0), wood, bevel=.02); [box((.86, .07, .15), (0, y, .1 + k * .18), wood, bevel=.014) for y in (-.4, .4) for k in range(3)]; [box((.07, .73, .15), (x, 0, .1 + k * .18), wood, bevel=.014) for x in (-.4, .4) for k in range(3)]
    [box((.11, .11, .66), (x, y, 0), d, bevel=.016) for x in (-.42, .42) for y in (-.42, .42)]
    for x, y, tip, h in ((.02, -.1, .2, 1.25), (-.12, .14, -.13, 1.0)):
        lean = (tip, tip * .6, 0); up = Vector((math.sin(lean[1]), -math.sin(lean[0]), 1)).normalized(); at = lambda s: tuple(Vector((x, y, .1)) + up * s)
        tube([at(0), at(h)], .15, paper); tube([at(h - .01), at(h + .012)], .125, inside); tube([at(h), at(h + .02)], .07, d); tube([at(h * .72), at(h * .72 + .07)], .162, lamp('#ffb84a', 1.2))

def setup(name):
    q = int(os.environ.get('SPP', 128)); kind = name.removeprefix('icon-')
    if kind.startswith('seam-'): return seam(kind[5:], 6)  # the sprite is too small to fill a button
    globals()[kind]()
    if kind in ('fleet', 'freighter'): return stage(200, 170, 100, 90, samples=q, ground=False, px=PX * 1.15, azim=62, exposure=.35)
    stage(104, 128, 52, 94, samples=q, ground=False, exposure=.35)  # no shadow: the button would cut it
