"""What holds two rocks together: a bridge, the plates and clamps over a seam, the stones that were ground off both, and the cart that crosses.
Usage: joints.py <out dir> [bridge bridge_rail plates clamps rubble cart]   Each is a row of pieces, which src/render/joining/Joint.ts puts in their places."""
import os, sys, tempfile
from PIL import Image
from forge import *
from mathutils import Euler, Matrix
from rock import boulder, stone

SCALE = 2
# How long the ways are, in cells: Joint.ts lays them from one edge to the other.
SPAN, SEAM = 2.75, 1.69
SECTIONS, PLATES = 7, 4
HALF = .38
WOOD = lambda k: paint(('#a9794a', '#96683d', '#b58757')[k % 3], 0, .75, .5, '#d8b98c')

def high(p, hump): return .07 + hump * 4 * p * (1 - p)

def over(p, x, up=0.0): return (x, p * SPAN, high(p, .52) + up)

def post(p, s, tall):
    x, y, z = over(p, s * (HALF + .015)); tube([(x, y, z - .1), (x, y, z + tall)], .026, BRONZE()); cyl(.045, .04, (x, y, z - .03), STEEL(), n=14); ball(.036, (x, y, z + tall + .012), BRONZE(), n=14)

def side(n, s):
    """One rail of a section, with the beam under it."""
    a, b = n / SECTIONS, (n + 1) / SECTIONS; way = [a + (b - a) * k / 6 for k in range(7)]
    tube([over(p, s * (HALF + .015), .3) for p in way], .022, BRONZE()); tube([over(p, s * (HALF + .015), .16) for p in way], .011, STEEL())
    tube([over(p, s * HALF, -.075) for p in way], .052, VERD())
    for p in (a + .25 / SECTIONS, b - .25 / SECTIONS): post(p, s, .3)
    if n in (0, SECTIONS - 1):
        # Each end stands on its own rock, between two lanterns.
        p = 0 if n == 0 else 1; x, y, _ = over(p, s * (HALF + .06)); box((.2, .2, .2), (x, y, -.02), CREAM(), taper=.84, bevel=.02); box((.15, .15, .035), (x, y, .18), COPPER()); tube([(x, y, .2), (x, y, .56)], .032, BRONZE())
        cyl(.062, .025, (x, y, .56), VERD(), n=18); ball(.062, (x, y, .64), lamp('#ffc873', 5), n=18); lathe([(.08, 0), (.045, .05), (0, .075)], (x, y, .69), VERD(), 18)
    elif n == SECTIONS // 2: x, y, z = over(.5, s * (HALF + .06), -.075); cyl(.1, .035, (x, y, z), COPPER(), n=24, rot=(0, math.pi / 2, 0)); ball(.035, (x + .045 * s, y, z), lamp('#ffc873', 4), n=14)

def deck(n):
    a, b = n / SECTIONS, (n + 1) / SECTIONS; rnd = random.Random(n + 3); planks = 4
    for k in range(planks):
        p, q = a + (b - a) * k / planks, a + (b - a) * (k + 1) / planks; y0, z0 = over(p, 0)[1:]; y1, z1 = over(q, 0)[1:]; lean = math.atan2(z1 - z0, y1 - y0)
        box((HALF * 2 + rnd.uniform(-.02, .05), math.hypot(y1 - y0, z1 - z0) * .93, .05), (rnd.uniform(-.012, .012), (y0 + y1) / 2, (z0 + z1) / 2 - .03), WOOD(rnd.randrange(3)), (lean, 0, 0), .01)
        for x in (-.31, .31): ball(.016, (x, (y0 + y1) / 2, (z0 + z1) / 2 + .02), STEEL(), n=8)
    m = (a + b) / 2; tube([over(m, -HALF, -.1), over(m, HALF, -.1)], .035, STEEL())

def bridge(n): deck(n); side(n, -1)
def bridge_rail(n): side(n, 1)

def plates(n):
    """No two of them are from the same ship."""
    p = (n + .5) / PLATES; rnd = random.Random(n * 5 + 1); long = SEAM / PLATES * 1.34; z = high(p, .1) + (.045 if n % 2 else 0); slope = math.atan2(high(p + .1, .1) - high(p - .1, .1), .2 * SEAM); turn = (slope + rnd.uniform(-.02, .02), rnd.uniform(-.03, .03), rnd.uniform(-.07, .07)); wide = .92 + rnd.uniform(-.06, .1)
    body = (paint('#6d7887', .7, .42, 1.5), paint('#5b4a43', .5, .55, 1.8), paint('#7f8b9c', .75, .36, 1.4), paint('#3d6f66', .45, .5, 1.8))[n]; at = Matrix.Translation((0, p * SEAM, z)) @ Euler(turn).to_matrix().to_4x4(); before = set(bpy.data.objects)
    box((wide, long, .09), (0, 0, -.02), body, bevel=.018)
    for x in (-1, 1): box((.045, long * .96, .05), (x * (wide / 2 - .06), 0, .065), DARK(), bevel=.01)
    # Bars across it, so that a cart does not slip.
    for k in range(3): box((wide * .62, .03, .022), (0, (k - 1) * long * .27, .068), STEEL(), bevel=.006)
    for x in (-1, 1):
        for y in (-1, 1): cyl(.036, .03, (x * (wide / 2 - .15), y * (long / 2 - .06), .068), BRONZE(), n=6)
    if n == 1: box((.3, .2, .02), (.12, .02, .072), COPPER(), (0, 0, .3), .006)
    if n in (0, PLATES - 1):
        # The two that a cart meets first are striped.
        y = (-1 if n == 0 else 1) * (long / 2 - .035)
        for k in range(9): box((wide / 9 * .98, .07, .014), ((k - 4) * wide / 9, y, .07), paint('#d9a334', .2, .5) if k % 2 == 0 else DARK(), bevel=.003)
        for x in (-1, 1): cyl(.05, .1, (x * (wide / 2 - .06), y * .9, .1), DARK(), n=16); ball(.045, (x * (wide / 2 - .06), y * .9, .22), lamp('#ff9a3a', 4), n=14)
    for o in set(bpy.data.objects) - before: o.matrix_basis = at @ o.matrix_basis

def clamps(n):
    """A great staple: one foot in our rock, and one in theirs."""
    long = (1.15, .95)[n]; m = (STEEL(), paint('#8a5a3c', .6, .45, 1.5))[n]
    tube([(0, -long / 2, .0), (0, -long / 2, .16), (0, -long / 2 + .1, .25), (0, long / 2 - .1, .25), (0, long / 2, .16), (0, long / 2, .0)], .062, m)
    for s in (-1, 1): box((.26, .24, .09), (0, s * long / 2, -.02), SLATE(), (0, 0, .1 * s), .016, .86); cyl(.095, .05, (0, s * long / 2, .07), BRONZE(), n=6); torus(.075, .018, (0, s * (long / 2 - .2), .25), COPPER(), (math.pi / 2, 0, 0), 20)
    torus(.082, .02, (0, 0, .25), BRONZE(), (math.pi / 2, 0, 0), 24)

def rubble(n):
    """Theirs is basalt that broke along its columns, and ours is just rock."""
    ours = stone('#94887c', '#4c433f', '#c9bba6', 2.6); theirs = stone('#7a689c', '#332848', '#a392c4', 2.8); rnd = random.Random(n + 11)
    def column(at, long, r, lie, turn): lathe([(r * .9, 0), (r, .03), (r * .97, long - .04), (r * .8, long)], at, theirs, 6, (lie, 0, turn), sharp=20, bevel=.014)
    def slab(m, size, lean, turn, seed): o = boulder((0, 0, 0), .5, m, seed, 5, .34); o.scale = size; o.rotation_euler = (*lean, turn); o.location = (0, 0, size[2] * .4)
    if n == 0: slab(ours, (1.1, .72, .42), (.16, -.12), .5, 4.1)
    elif n == 1: column((-.3, -.12, .14), .82, .2, -math.pi / 2 + .16, -.9); column((.2, .28, .1), .4, .15, -math.pi / 2, .5)
    elif n == 2: boulder((0, 0, .3), .44, ours, 7.7, 6, .42)
    elif n == 3: column((-.14, .1, -.1), .72, .2, .16, .2); column((.18, -.02, -.1), .46, .19, -.1, .5); column((-.02, -.26, -.1), .28, .19, .05, .9)
    elif n == 4: slab(theirs, (.8, 1.05, .5), (-.2, .3), .9, 9.4)
    elif n == 5: slab(ours, (.62, .56, 1.0), (.3, .22), 1.8, 2.6); boulder((.32, -.24, .06), .15, ours, 3.9, 4, .4)
    else:
        for k in range(7 if n == 6 else 9): a = rnd.random() * math.tau; r = .42 * math.sqrt(rnd.random()); boulder((r * math.cos(a), r * math.sin(a), .07), rnd.uniform(.07, .19), ours if (k + n) % 2 else theirs, rnd.random() * 99, 4, .45)

def cart(_):
    """Rolls down to us, so its lamp looks along -y. The crate is laid on it by the game."""
    for y in (-.17, .17):
        for x in (-.17, .17): cyl(.075, .04, (x + (.02 if x > 0 else -.06), y, .075), DARK(), n=20, rot=(0, math.pi / 2, 0)); cyl(.03, .05, (x + (.02 if x > 0 else -.06), y, .075), BRONZE(), n=12, rot=(0, math.pi / 2, 0))
    box((.3, .54, .06), (0, 0, .08), STEEL()); box((.34, .5, .17), (0, 0, .13), COPPER(), taper=1.14, bevel=.02); box((.31, .47, .02), (0, 0, .29), DARK(), bevel=.004)
    for s in (-1, 1): box((.035, .6, .035), (s * .19, 0, .285), BRONZE(), bevel=.01); box((.42, .035, .035), (0, s * .285, .285), BRONZE(), bevel=.01)
    cyl(.05, .05, (0, -.27, .2), BRONZE(), n=18, rot=(math.pi / 2, 0, 0)); cyl(.038, .02, (0, -.315, .2), lamp('#ffd890', 6), n=18, rot=(math.pi / 2, 0, 0), bev=.002)

# Each: how it is built, how many there are, and the frame: its size and where the origin lies in it, in px of the board.
ROWS = {'bridge': (bridge, SECTIONS, (150, 150, 30, 114)), 'bridge_rail': (bridge_rail, SECTIONS, (150, 150, 30, 114)), 'plates': (plates, PLATES, (110, 90, 28, 62)), 'clamps': (clamps, 2, (80, 70, 40, 42)), 'rubble': (rubble, 8, (80, 80, 40, 48)), 'cart': (cart, 1, (60, 50, 30, 32))}

def main():
    out, names = sys.argv[1], sys.argv[2:] or list(ROWS); os.makedirs(out, exist_ok=True)
    for name in names:
        build, count, (w, h, ox, oy) = ROWS[name]; row = Image.new('RGBA', (w * SCALE * count, h * SCALE))
        with tempfile.TemporaryDirectory() as made:
            for n in range(count):
                reset(); build(n); stage(w, h, ox, oy, samples=int(os.environ.get('SPP', 96)), scale=SCALE, ground=False, exposure=.35); render(f'{made}/{n}.png')
                row.paste(Image.open(f'{made}/{n}.png'), (n * w * SCALE, 0))
        row.save(os.path.join(out, name + '.png')); print('baked', name, flush=True)
main()
