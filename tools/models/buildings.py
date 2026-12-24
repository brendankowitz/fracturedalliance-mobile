"""The colony's buildings, each on one cell with its origin at the middle of the ground."""
from forge import *
from forge import _hex
from mathutils import Matrix
from rock import boulder

def pad(mat=None):
    p = .47; k = .10
    prism([(-p + k, -p), (p - k, -p), (p, -p + k), (p, p - k), (p - k, p), (-p + k, p), (-p, p - k), (-p, -p + k)], .05, (0, 0, 0), mat or paint('#6f665b', .35, .6))
    for x in (-1, 1):
        for y in (-1, 1): cyl(.028, .018, (x * .37, y * .37, .05), STEEL(), n=12)

def pipe(a, b, z, r=.022, m=None): tube([(*a, .05), (*a, z), (*b, z), (*b, .05)], r, m or BRONZE())

def command():
    pad(); lathe([(.44, .05), (.45, .11), (.41, .2), (.36, .23), (.0, .23)], (0, 0, 0), CREAM(), sharp=40); torus(.425, .022, (0, 0, .16), VERD()); windows(.446, .09, 20, 0, .045, .03)
    cyl(.29, .13, (0, 0, .23), VERD(), .26); ring(12, .275, lambda x, y, a: box((.04, .022, .12), (x, y, .235), BRONZE(), (0, 0, a), .005)); torus(.255, .02, (0, 0, .37), BRONZE())
    dome(.235, .25, (0, 0, .37), plain('#2f7fae', .2, .06, Coat_Weight=1.0, Emission_Color=(.05, .25, .45, 1), Emission_Strength=.6))
    for k in range(4):
        a = math.tau * k / 8; tube([(.24 * math.cos(q) * math.cos(a), .24 * math.cos(q) * math.sin(a), .37 + .255 * math.sin(q)) for q in (math.pi * i / 16 for i in range(17))], .009, BRONZE())
    cyl(.03, .04, (0, 0, .62), BRONZE(), n=16); tube([(0, 0, .64), (0, 0, .92)], .009, STEEL()); ball(.022, (0, 0, .93), lamp('#ff5a3c', 14)); 
    ring(4, .35, lambda x, y, a: (box((.1, .12, .1), (x, y, .23), STEEL(), (0, 0, a)), box((.05, .07, .05), (x, y, .33), DARK(), (0, 0, a))), math.pi / 4)

def habitat():
    pad()
    def tower(x, y, r, n, cap):
        z = .05
        for i in range(n):
            lathe([(r * .82, 0), (r, .035), (r, .1), (r * .82, .135)], (x, y, z), BRONZE() if i % 2 == 0 else CREAM(), sharp=40); windows(r * .985, z + .05, 9, i * .35, .03, .035); 
            for o in bpy.context.collection.objects[-9:]: o.location.x += x; o.location.y += y
            z += .13
        dome(r * .85, r * .62, (x, y, z), cap); cyl(.03, .05, (x, y, z + r * .6), STEEL(), n=12); tube([(x, y, z + r * .62), (x, y, z + r * .62 + .13)], .007, STEEL())
    tower(-.13, .15, .215, 4, COPPER()); tower(.2, -.14, .165, 3, COPPER()); tower(-.24, -.24, .12, 1, VERD()); tube([(-.05, .0, .3), (.1, -.06, .3)], .045, STEEL())

def life():
    pad(); lathe([(.43, .05), (.44, .13), (.4, .17), (.35, .17)], (0, 0, 0), VERD(), sharp=40); cyl(.36, .02, (0, 0, .15), plain('#2b1d12', 0, .9)); rnd = random.Random(4)
    for _ in range(34):
        a, r = rnd.random() * math.tau, .28 * math.sqrt(rnd.random()); s = .05 + rnd.random() * .05; ball(s, (r * math.cos(a), r * math.sin(a), .2 + rnd.random() * .09 + (.3 - r) * .28), plain(rnd.choice(['#3f8f2e', '#69b03a', '#2f6f2c', '#8cc24a']), 0, .55, Subsurface_Weight=.3), (1, 1, .8), 14)
    for _ in range(8): a = rnd.random() * math.tau; ball(.02, (.25 * math.cos(a), .25 * math.sin(a), .3), lamp('#ff7a3a', 3), n=10)
    g = dome(.375, .4, (0, 0, .17), glass('#dff7ff')); g.visible_shadow = False
    for k in range(4):
        a = math.tau * k / 8; tube([(.38 * math.cos(q) * math.cos(a), .38 * math.cos(q) * math.sin(a), .17 + .405 * math.sin(q)) for q in (math.pi * i / 20 for i in range(21))], .01, CREAM())
    torus(.31, .009, (0, 0, .4), CREAM()); cyl(.06, .06, (0, 0, .56), BRONZE(), .045, 20); ring(6, .42, lambda x, y, a: box((.06, .08, .12), (x, y, .05), STEEL(), (0, 0, a)), .3)

def water():
    pad(); wet = plain('#3fb4e8', 0, .05, Transmission_Weight=.5, IOR=1.33, Coat_Weight=1.0, Emission_Color=(.05, .4, .75, 1), Emission_Strength=.5); ice = plain('#d6f2ff', 0, .15, Transmission_Weight=.4, IOR=1.3, Coat_Weight=1.0)
    for x, y, r, h in ((-.17, .17, .2, .42), (.22, .2, .13, .3)):
        cyl(r + .025, .06, (x, y, .05), VERD()); cyl(r - .012, h, (x, y, .11), wet, bev=.004); cyl(r + .02, .04, (x, y, .11 + h), CREAM())
        dome(r + .005, r * .5, (x, y, .15 + h), VERD()); torus(r + .004, .013, (x, y, .11 + h * .5), BRONZE()); ring(6, r + .004, lambda a, b, t, x=x, y=y, h=h: box((.014, .014, h), (x + a, y + b, .11), BRONZE(), (0, 0, t), .002))
    box((.34, .26, .16), (-.18, -.24, .13), paint('#2f6f9a', .3, .4)); box((.26, .18, .05), (-.18, -.24, .22), DARK()); rnd = random.Random(7)
    for _ in range(9): box((.08, .07, .07), (-.18 + rnd.uniform(-.1, .1), -.24 + rnd.uniform(-.06, .06), .26 + rnd.random() * .06), ice, tuple(rnd.random() * 3 for _ in range(3)), .008)
    cyl(.045, .3, (.2, -.2, .05), STEEL()); cyl(.07, .05, (.2, -.2, .34), BRONZE()); ball(.028, (.2, -.2, .42), lamp('#5ad0ff', 10))
    pipe((.2, -.2), (.22, .1), .2); pipe((-.05, -.2), (.2, -.2), .12); pipe((-.17, -.1), (-.17, .02), .16)

def solar():
    pad()
    for x, y in ((-.22, 0), (.22, 0)):
        cyl(.05, .16, (x, y, .05), STEEL(), n=20); cyl(.075, .04, (x, y, .05), BRONZE(), n=20); t = (math.radians(-24), 0, 0)
        def on(u, v, s, h, m): 
            z = .25; c, q = math.cos(t[0]), math.sin(t[0]); box((s[0], s[1], h), (x + u, y + v * c, z + v * q + .0), m, t, .005)
        on(0, 0, (.41, .84), .03, CREAM()); 
        for i in range(3):
            for j in range(6): 
                o = box((.112, .118, .036), (0, 0, 0), plain('#0f2f86', .5, .1, Coat_Weight=1.0, Emission_Color=(.01, .05, .3, 1), Emission_Strength=.5), t, .004); v = (j - 2.5) * .131; o.location = (x + (i - 1) * .125, y + v * math.cos(t[0]), .25 + v * math.sin(t[0]))
    box((.14, .12, .1), (0, -.38, .05), STEEL()); ball(.016, (0, -.38, .16), lamp('#7dffb0', 8), n=10)

def reactor():
    pad(); lathe([(.43, .05), (.44, .12), (.36, .2), (.24, .22), (.24, .05)], (0, 0, 0), STEEL(), sharp=40); torus(.395, .02, (0, 0, .17), lamp('#a56bff', 5)); cyl(.2, .1, (0, 0, .14), DARK(), .15)
    ball(.17, (0, 0, .47), lamp('#a070ff', 5)); ball(.1, (0, 0, .47), lamp('#ffffff', 10))
    ring(3, .33, lambda x, y, a: (tube([(x, y, .12), (x * 1.12, y * 1.12, .45), (x * .72, y * .72, .72), (x * .25, y * .25, .8)], .042, SLATE(), True), box((.13, .13, .2), (x * 1.05, y * 1.05, .14), BRONZE(), (0, 0, a), taper=.8)), .5)
    cyl(.12, .07, (0, 0, .76), BRONZE(), .08); torus(.24, .014, (0, 0, .47), BRONZE(), (.5, .3, 0)); cyl(.03, .1, (0, 0, .82), STEEL(), n=14)

def mine():
    pad(DARK()); cyl(.3, .06, (0, 0, .05), STEEL()); cyl(.25, .012, (0, 0, .105), plain('#0a0806', 0, 1)); top = (0, 0, .98)
    ring(4, .33, lambda x, y, a: tube([(x, y, .06), (x * .25, y * .25, .9)], .026, BRONZE()), math.pi / 4)
    for z in (.3, .52, .72):
        r = .33 * (1 - .75 * (z - .06) / .84); q = [(r * math.cos(math.pi / 4 + k * math.pi / 2), r * math.sin(math.pi / 4 + k * math.pi / 2)) for k in range(4)]
        for k in range(4): tube([(*q[k], z), (*q[(k + 1) % 4], z)], .014, BRONZE()); tube([(*q[k], z), (q[(k + 1) % 4][0] * .82, q[(k + 1) % 4][1] * .82, z + .19)], .008, STEEL())
    box((.24, .24, .12), (0, 0, .88), COPPER()); cyl(.07, .06, (0, 0, 1.0), STEEL(), n=20); box((.1, .16, .09), (.12, 0, .93), DARK())
    cyl(.035, .5, (0, 0, .38), STEEL(), n=20)
    for i in range(7): lathe([(.1 - i * .011, 0), (.1 - i * .011, .02), (.045, .045)], (0, 0, .38 - i * .045), STEEL(), 24)
    box((.2, .15, .1), (.34, -.34, .05), VERD(), (0, 0, .4), taper=1.2); rnd = random.Random(2)
    for k in range(9): boulder((.34 + rnd.uniform(-.07, .07), -.34 + rnd.uniform(-.05, .05), .165 + .02 * (k > 5)), .042, plain(('#a3978a', '#7d7268')[k % 2], 0, .85), k * 3.7, 2, .5)  # plain rock: the cart must not say which ore this is

def refinery():
    pad(); 
    for x, y, r, h in ((-.2, .15, .19, .42), (-.2, -.24, .14, .3)):
        cyl(r, h, (x, y, .05), VERD()); dome(r * .98, r * .55, (x, y, .05 + h), VERD()); 
        for z in (.14, h * .6, h): torus(r, .012, (x, y, .03 + z), BRONZE())
        cyl(.03, .06, (x, y, .05 + h + r * .5), BRONZE(), n=14)
    lathe([(.13, 0), (.12, .1), (.075, .2), (.06, .75), (.075, .78), (.075, .84), (.05, .84)], (.24, .24, .05), COPPER(), sharp=40); torus(.066, .012, (.24, .24, .55), CREAM()); torus(.063, .012, (.24, .24, .68), CREAM()); cyl(.05, .01, (.24, .24, .885), lamp('#ff8a3a', 9), n=20)
    box((.34, .32, .24), (.2, -.2, .05), CREAM(), taper=.92); box((.2, .02, .12), (.2, -.365, .1), lamp('#ff8020', 7), bevel=.004); box((.02, .18, .12), (.375, -.2, .1), lamp('#ff8020', 7), bevel=.004)
    for i in range(4): box((.02, .03, .14), (.13 + i * .047, -.372, .09), DARK(), bevel=.003); box((.03, .02, .14), (.38, -.265 + i * .044, .09), DARK(), bevel=.003)
    tube([(-.2, .15, .6), (-.05, .2, .66), (.2, -.1, .5), (.2, -.2, .27)], .025, BRONZE(), True); tube([(-.2, -.24, .42), (0, -.24, .4), (.1, -.24, .25)], .02, BRONZE(), True)

def vault():
    pad(); box((.72, .72, .36), (0, 0, .05), SLATE(), taper=.92, bevel=.03); box((.6, .6, .07), (0, 0, .41), BRONZE(), taper=.9); box((.44, .44, .02), (0, 0, .48), DARK()); rnd = random.Random(5)
    for _ in range(26): 
        c = rnd.choice(['#d8732c', '#2fc4b0', '#c9d2e2']); s = .05 + rnd.random() * .05; m = plain(c, .1, .15, Emission_Color=_hex(c), Emission_Strength=.4); x, y = rnd.uniform(-.17, .17), rnd.uniform(-.17, .17); lean = (rnd.uniform(-.7, .7), rnd.uniform(-.7, .7), rnd.random() * 3); z = .5 + .1 * (1 - max(abs(x), abs(y)) / .17)
        # each in the shape its seam has
        if c == '#d8732c': ball(s * .95, (x, y, z + s * .4), m, n=18)
        elif c == '#2fc4b0': box((s * 1.1, s * .35, s * 2.1), (x, y, z - .02), m, tuple(v * .6 for v in lean), .005)
        else: box((s * 1.9, s * 1.6, s * .8), (x, y, z), m, tuple(v * .5 for v in lean), .006)
    for x in (-1, 1):
        for y in (-1, 1): cyl(.05, .42, (x * .34, y * .34, .05), BRONZE(), n=20)
    cyl(.14, .05, (.06, -.345, .22), STEEL(), rot=(math.pi / 2, 0, 0)); torus(.095, .014, (.06, -.41, .22), BRONZE(), (math.pi / 2, 0, 0)); box((.17, .012, .016), (.06, -.412, .212), BRONZE(), bevel=.003); box((.016, .012, .17), (.06, -.412, .135), BRONZE(), bevel=.003)

def canteen():
    """A kitchen in an old ore wagon, with its side cut open and the stew on the roof. The steam in src/render/canteen.ts must match the pot here."""
    pad(paint('#7a6a58', .3, .65)); wall = VERD(); warm = lamp('#ffa62c', 1.9); top = .56
    # The wagon: walls round a lit room. The side that is cut open looks at the stools.
    box((.78, .03, top - .08), (0, .4, .08), wall); box((.03, .42, top - .08), (-.375, .2, .08), wall); box((.03, .42, top - .08), (.375, .2, .08), wall)
    box((.78, .03, .13), (0, .0, .08), wall); box((.78, .03, .05), (0, .0, top - .05), wall)
    for x in (-.35, .35): box((.08, .03, top - .08), (x, .0, .08), wall)
    box((.7, .01, .4), (0, .13, .1), warm, bevel=0); box((.72, .38, .02), (0, .2, .08), DARK())
    for x, y in ((-.28, .02), (.28, .02), (.36, .3)): cyl(.05, .03, (x, y, .05), DARK(), n=20)
    box((.84, .5, .04), (0, .2, top), CREAM(), bevel=.018)
    for x, h, c in ((-.24, .1, '#2fc4b0'), (-.17, .14, '#b4543a'), (.1, .1, '#d8cba9'), (.2, .13, '#4a5a78')): cyl(.026, h, (x, .1, .2), plain(c, .1, .3), n=16)
    # Somebody small is behind the counter, or at least a hat is.
    lathe([(.045, 0), (.05, .05), (.07, .08), (.065, .115), (0, .125)], (-.02, .05, .23), plain('#efe3c4', 0, .8), sharp=60)
    box((.84, .15, .028), (0, -.055, .19), BRONZE(), bevel=.01)
    for x in (-.26, .0, .24): cyl(.03, .02, (x, -.085, .218), CREAM(), .046, 20)
    # A lit porthole in the end wall.
    face = (0, math.pi / 2, 0); cyl(.095, .012, (.385, .2, .34), warm, n=28, rot=face, bev=.001); torus(.1, .016, (.392, .2, .34), BRONZE(), face)
    # The awning is what tells it from afar.
    n = 8; cloth = paint('#e6d8b4', 0, .7, .3)
    for i in range(n): box((.84 / n, .16, .014), (-.42 + .84 / n * (i + .5), -.1, top + .004), COPPER() if i % 2 == 0 else cloth, (.2, 0, 0), .004)
    for x in (-.405, .405): tube([(x, -.17, top - .01), (x, -.01, .36)], .008, STEEL())
    for x, y, c in ((-.31, -.33, '#b4543a'), (-.06, -.35, '#c08a35'), (.19, -.33, '#b4543a')): cyl(.05, .012, (x, y, .05), DARK(), n=20); cyl(.014, .1, (x, y, .05), STEEL(), n=10); cyl(.056, .035, (x, y, .145), paint(c, 0, .6), n=24)
    # The stew.
    z = top + .04; cyl(.12, .03, (-.2, .2, z), DARK()); lathe([(.12, 0), (.15, .04), (.155, .15), (.165, .16), (.165, .18), (.14, .18), (.135, .13), (0, .13)], (-.2, .2, z + .03), COPPER(), sharp=40)
    cyl(.134, .012, (-.2, .2, z + .165), plain('#c8742c', 0, .35, Emission_Color=_hex('#ff8a30'), Emission_Strength=.35), bev=.002); tube([(-.2, .2, z + .17), (-.1, .13, z + .33)], .012, STEEL())
    for a in (.8, .8 + math.pi): torus(.035, .01, (-.2 + .175 * math.cos(a), .2 + .175 * math.sin(a), z + .125), BRONZE(), (math.pi / 2, 0, a), 20)
    canteen_sign()
def canteen_sign(lit=True):
    """A bowl, and what rises from it, so that nobody has to read. By itself and dark it is laid over the building when the lamp fails."""
    at = lambda u, z: (.22 + u * .7071, .22 + u * .7071, z); turn = math.pi / 4; z = .6; glow = lambda c, power, dark: lamp(c, power) if lit else plain(dark, .1, .35)
    bowl = glow('#ff5a08', 1.3, '#6a3524'); rim = glow('#ff9a28', 1.4, '#7d5a3c'); curl = glow('#1fd0b4', 1.6, '#3a5f5c')
    tube([at(0, z), at(0, z + .1)], .016, STEEL()); box((.11, .04, .02), at(0, z + .09), bowl, (0, 0, turn), .004)
    prism([(math.cos(a) * .135, math.sin(a) * .135) for a in (math.pi * 1.02 + math.pi * .96 * i / 16 for i in range(17))], .035, at(0, z + .235), bowl, (math.pi / 2, 0, turn), .006); box((.31, .045, .02), at(0, z + .225), rim, (0, 0, turn), .004)
    for u in (-.07, .04): tube([at(u + d, z + .265 + h) for d, h in ((0, 0), (.03, .035), (-.01, .075), (.02, .12))], .013, curl, True)
def canteen_dark(): canteen_sign(False)

def turret_base():
    pad(); lathe([(.36, .05), (.37, .1), (.27, .2), (.22, .21)], (0, 0, 0), BRONZE(), sharp=40); ring(8, .33, lambda x, y, a: box((.06, .05, .1), (x, y, .06), STEEL(), (0, 0, a))); cyl(.2, .08, (0, 0, .2), DARK())
def turret_head(aim=0):
    """The part that turns. turn.py renders it at every heading, and the muzzles in src/render/guns.ts must match the barrel tips here."""
    lathe([(.24, .27), (.27, .33), (.27, .43), (.2, .55), (.1, .6), (0, .61)], (0, 0, 0), COPPER(), sharp=50); torus(.272, .015, (0, 0, .38), CREAM()); ca, sa = math.cos(aim), math.sin(aim)
    for s in (-1, 1):
        ox, oy = -sa * .11 * s, ca * .11 * s; f = lambda d, z: (ox + ca * d, oy + sa * d, .44 + z)
        tube([f(.12, 0), f(.62, .26)], .036, STEEL()); tube([f(.12, 0), f(.34, .115)], .055, DARK()); tube([f(.58, .24), f(.68, .29)], .05, DARK()); tube([f(.679, .2895), f(.683, .2915)], .026, lamp('#ff9a4a', 10))
    ball(.075, (ca * .2, sa * .2, .44), lamp('#69f0d8', 4)); cyl(.05, .09, (-ca * .1, -sa * .1, .57), STEEL(), n=16); box((.16, .2, .15), (-ca * .24, -sa * .24, .32), SLATE(), (0, 0, aim))
def turret(aim=-2.0): turret_base(); turret_head(aim)

def aimed(build, aim):
    """Builds something that points along x, and turns all of it about the middle."""
    before = set(bpy.data.objects); build()
    for o in set(bpy.data.objects) - before: o.matrix_basis = Matrix.Rotation(aim, 4, 'Z') @ o.matrix_basis

def popgun_base():
    """An old drum on the pad, held down with whatever was heavy."""
    pad(paint('#5c5148', .3, .7)); drum = paint('#5b7f96', .35, .5, 1.6); cyl(.2, .2, (0, 0, .05), drum)
    for z in (.09, .19): torus(.201, .012, (0, 0, z), drum)
    ring(3, .3, lambda x, y, a: tube([(x * .6, y * .6, .2), (x * 1.18, y * 1.18, .06)], .02, BRONZE()), .35)
    sack = plain('#a08a62', 0, .95)
    for x, y, z, a in ((-.31, .2, .05, 1.4), (-.33, -.03, .05, 1.7), (-.32, .09, .125, 1.5), (.1, -.35, .05, .2), (.29, -.27, .05, .9)): box((.21, .12, .085), (x, y, z), sack, (0, 0, a), .036, .86)
def popgun_head(aim=0):
    """One pipe on a boiler. The muzzles in src/render/guns.ts must match its mouth."""
    tilt = -math.atan(.46); on = lambda d, side=0, up=0: (d * .908 - up * .418, side, .42 + d * .418 + up * .908); along = (0, math.pi / 2 + tilt, 0)
    def build():
        cyl(.13, .07, (0, 0, .25), DARK(), .09)
        for s in (-1, 1): box((.09, .022, .2), (0, .125 * s, .28), BRONZE(), bevel=.006); cyl(.028, .02, (0, .135 * s, .42), STEEL(), n=12, rot=(-s * math.pi / 2, 0, 0))
        lathe([(0, -.19), (.07, -.18), (.112, -.13), (.115, .13), (.09, .17), (.05, .18)], on(0), paint('#6f9a72', .35, .5, 1.7), rot=along, sharp=40)
        for d in (-.1, .1): torus(.117, .011, on(d), BRONZE(), along)
        box((.12, .1, .016), on(.0, .02, .108), paint('#b4543a', .4, .5, 1.6), (.25, tilt, .2), .004)                      # a patch
        tube([on(.14), on(.5)], .036, STEEL()); [torus(.05, .009, on(d), DARK(), along, 24) for d in (.2, .225, .25, .275, .3)]    # the pipe, and a spring from something else
        torus(.044, .014, on(.4), COPPER(), along, 24); lathe([(.036, 0), (.045, .05), (.066, .095), (.094, .125), (.084, .125), (.056, .095), (.03, .05)], on(.47), BRONZE(), rot=along, sharp=60)
        cyl(.03, .008, on(.53), lamp('#ff9a4a', 5), n=20, rot=along, bev=.001)
        cyl(.05, .11, on(-.02, -.045, .1), CREAM(), .072, 24, (.1, -.12, 0)); cyl(.058, .004, on(-.055, -.055, .214), DARK(), n=20, rot=(.1, -.12, 0), bev=.001)   # a bucket of rounds
        tube([on(-.18), on(-.3)], .018, STEEL()); boulder(on(-.31, 0, -.04), .078, plain('#8d8378', 0, .9), 3.1, 2, .4); torus(.078, .009, on(-.3, 0, -.03), plain('#caa86a', 0, .9), along, 24)
    aimed(build, aim)
def popgun(aim=-2.0): popgun_base(); popgun_head(aim)

def catcher_base():
    pad(); lathe([(.4, .05), (.4, .1), (.3, .15), (.24, .22), (.2, .22)], (0, 0, 0), SLATE(), 6, (0, 0, .52), .012); torus(.235, .014, (0, 0, .215), BRONZE())
    ring(6, .355, lambda x, y, a: box((.03, .09, .02), (x, y, .115), lamp('#ff8a3a', 3), (0, 0, a), .003), .52)
def catcher_head(aim=0):
    """A dish that listens, and a rack of darts at each side of it. The muzzles in src/render/guns.ts must match the racks."""
    lean = math.radians(52); axis = Vector((math.sin(lean), 0, math.cos(lean))); up = Vector((-math.cos(lean), 0, math.sin(lean))); c = Vector((-.05, 0, .6)); tilt = -math.atan(.46)
    on = lambda d, a=0, r=0: tuple(c + axis * d + Vector((0, 1, 0)) * r * math.sin(a) + up * r * math.cos(a))
    def build():
        cyl(.21, .07, (0, 0, .22), DARK(), .18); cyl(.1, .14, (-.03, 0, .28), SLATE(), .07)
        deep = lambda r: .95 * r * r
        rs = [.36 * i / 12 for i in range(13)]; lathe([(r, deep(r)) for r in rs] + [(r, deep(r) - .028) for r in rs[::-1]], tuple(c), CREAM(), 56, (0, lean, 0), sharp=60)
        torus(.362, .02, on(deep(.36) - .012), COPPER(), (0, lean, 0), 56); torus(.2, .008, on(deep(.2) + .004), COPPER(), (0, lean, 0)); cyl(.07, .02, on(.0), BRONZE(), rot=(0, lean, 0))
        for k in range(8): a = math.tau * k / 8; tube([on(deep(r) - .038, a, r) for r in (.04, .14, .24, .34)], .014, BRONZE())
        for k in range(3): a = math.tau * k / 3 + math.pi; tube([on(deep(.33), a, .33), on(.27, a, .03)], .01, STEEL())
        cyl(.03, .06, on(.23), DARK(), .045, 20, (0, lean, 0)); ball(.052, on(.305), lamp('#ff7a3a', 7), n=20)
        box((.16, .2, .12), (-.2, 0, .27), STEEL())
        for s in (-1, 1):
            tube([(-.02, .1 * s, .3), (-.02, .33 * s, .3), (0, .37 * s, .36)], .03, BRONZE()); at = lambda d, y=0, z=0: (d * .908 - z * .418, .385 * s + y, .42 + d * .418 + z * .908)
            box((.15, .16, .28), at(-.14), VERD(), (0, math.pi / 2 + tilt, 0), .012); box((.158, .168, .03), at(-.07), CREAM(), (0, math.pi / 2 + tilt, 0), .004)
            for y in (-.038, .038):
                for z in (-.036, .036): cyl(.03, .012, at(.135, y, z), DARK(), n=16, rot=(0, math.pi / 2 + tilt, 0), bev=.002); lathe([(.021, 0), (.021, .025), (.012, .05), (0, .062)], at(.14, y, z), lamp('#ff5a34', 1.2), 14, (0, math.pi / 2 + tilt, 0), sharp=60)
    aimed(build, aim)
def catcher(aim=-2.0): catcher_base(); catcher_head(aim)

def shield():
    pad(); lathe([(.4, .05), (.41, .1), (.33, .17), (.2, .19)], (0, 0, 0), SLATE(), sharp=40); ring(6, .36, lambda x, y, a: box((.02, .07, .03), (x, y, .125), lamp('#3df0dc', 6), (0, 0, a), .003)); lathe([(.16, .18), (.1, .28), (.08, .4), (.12, .43)], (0, 0, 0), BRONZE())
    ring(3, .3, lambda x, y, a: tube([(x, y, .14), (x * 1.2, y * 1.2, .4), (x * .95, y * .95, .7), (x * .55, y * .55, .84)], .034, CREAM(), True), .5); ball(.13, (0, 0, .6), lamp('#36e6d6', 4)); ball(.07, (0, 0, .6), lamp('#fff', 9)); torus(.2, .013, (0, 0, .6), BRONZE(), (.4, .25, 0)); torus(.24, .009, (0, 0, .6), BRONZE(), (-.5, .5, 0))

def silo():
    pad(); lathe([(.43, .05), (.43, .15), (.38, .2), (.27, .2), (.27, .06)], (0, 0, 0), STEEL(), sharp=40); cyl(.27, .01, (0, 0, .06), plain('#07080a', 0, 1)); ring(16, .405, lambda x, y, a: box((.05, .045, .012), (x, y, .19), BRONZE(), (0, .5, a), .003))
    lathe([(.13, .06), (.13, .62), (.12, .68), (.075, .8), (0, .88)], (0, 0, 0), CREAM(), sharp=50); lathe([(.126, .66), (.08, .79), (0, .885)], (0, 0, .004), COPPER(), sharp=50); torus(.13, .012, (0, 0, .5), COPPER()); torus(.13, .008, (0, 0, .34), DARK())
    ring(4, .13, lambda x, y, a: box((.1, .014, .16), (x * 1.3, y * 1.3, .2), COPPER(), (0, 0, a), .004), .4)
    for s in (0, 2.6): 
        c, q = math.cos(s), math.sin(s); prism([(-.05, -.19), (.13, -.12), (.13, .12), (-.05, .19)], .05, (c * .36, q * .36, .22), VERD(), (0, -1.0, s)); 
    tube([(.33, .28, .05), (.33, .28, .7)], .018, BRONZE()); tube([(.25, .33, .05), (.25, .33, .7)], .018, BRONZE())
    for i in range(6): tube([(.33, .28, .15 + i * .1), (.25, .33, .15 + i * .1)], .01, BRONZE())
    tube([(.29, .305, .62), (.1, .1, .6)], .016, STEEL())

def engine():
    pad(DARK()); lathe([(.4, .05), (.41, .14), (.36, .28), (.3, .3)], (0, 0, 0), STEEL(), sharp=40); ring(10, .385, lambda x, y, a: box((.05, .05, .2), (x, y, .07), BRONZE(), (0, 0, a))); lathe([(.29, .29), (.3, .36), (.2, .47), (.12, .49)], (0, 0, 0), COPPER(), sharp=40); torus(.255, .018, (0, 0, .41), CREAM())
    ball(.12, (0, 0, .5), lamp('#ff8a2a', 6)); ring(4, .3, lambda x, y, a: tube([(x * .5, y * .5, .5), (x, y, .56), (x * 1.3, y * 1.3, .34), (x * 1.3, y * 1.3, .06)], .034, VERD(), True), .3); cyl(.07, .05, (0, 0, .59), DARK(), .05, 20)

def scaffold():
    pad(DARK()); m = BRONZE(); q = [(-.36, -.36), (.36, -.36), (.36, .36), (-.36, .36)]
    for x, y in q: tube([(x, y, .05), (x, y, .78)], .018, m)
    for z in (.28, .52, .76):
        for k in range(4): tube([(*q[k], z), (*q[(k + 1) % 4], z)], .013, m)
    for k in range(4): tube([(*q[k], .06), (*q[(k + 1) % 4], .76)], .008, STEEL())
    box((.74, .3, .02), (0, .2, .28), CREAM()); box((.3, .74, .02), (.2, 0, .52), CREAM()); box((.4, .4, .12), (0, 0, .05), STEEL()); tube([(-.1, -.1, .1), (-.1, -.1, 1.0), (.35, .1, 1.0), (.35, .1, .86)], .016, COPPER()); ball(.02, (-.1, -.1, 1.02), lamp('#ff5a3c', 14), n=10)

ALL = {f.__name__: f for f in (command, habitat, life, water, solar, reactor, mine, refinery, vault, canteen, canteen_dark, turret, turret_base, popgun, popgun_base, catcher, catcher_base, shield, silo, engine, scaffold)}
