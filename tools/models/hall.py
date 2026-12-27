"""Inside the courthouse: the hall upstairs, the archive downstairs, and Odo, who goes through both. Usage: bake.py <out dir> hall:hall-up ...

Two walls and a floor, cut open towards us like a doll's house. The viewer is towards (1, -1). Nobody is in, and everything is in order.
"""
import os
from forge import *
from forge import _hex, _obj
from rock import stone
import faces

EDGE = 3.4                       # half of the floor
WIDE, HIGH, PX_ = 440, 470, 42   # a picture in px, and how many of them one unit is
MIDDLE = (220, 292)              # where the middle of the floor is in it
TO_US = -math.pi / 4

def light(p, col, e, r=.12):
    l = bpy.data.lights.new('g', 'POINT'); l.color = _hex(col)[:3]; l.energy = e; l.shadow_soft_size = r; o = bpy.data.objects.new('g', l); bpy.context.collection.objects.link(o); o.location = p
def shine(p, towards, col, e, size):
    l = bpy.data.lights.new('a', 'AREA'); l.color = _hex(col)[:3]; l.energy = e; l.size = size; o = bpy.data.objects.new('a', l); bpy.context.collection.objects.link(o); o.location = p; o.rotation_euler = (Vector(towards) - Vector(p)).to_track_quat('-Z', 'Y').to_euler()
def night(sky, sun, ground=False, w=WIDE, h=HIGH, at=MIDDLE, fine=2, exposure=.35):
    """The camera of the board, and next to no light but what the room has by itself."""
    stage(w, h, *at, samples=int(os.environ.get('SPP', 96)), scale=fine, ground=ground, px=PX_, sun=sun, exposure=exposure)
    bpy.context.scene.world.node_tree.nodes['Background'].inputs[1].default_value = sky
def turned(at, turn, make):
    """Builds something about the origin that looks along x, and stands it in its place."""
    from mathutils import Matrix
    before = set(bpy.data.objects); make(); bpy.context.view_layer.update(); m = Matrix.Translation(Vector(at)) @ Matrix.Rotation(turn, 4, 'Z')
    for o in set(bpy.data.objects) - before: o.matrix_world = m @ o.matrix_world
def arch(w, h, n=12): return [(-w / 2, 0), (w / 2, 0), *((w / 2 * math.cos(a), h - w / 2 + w / 2 * math.sin(a)) for a in (math.pi * i / n for i in range(n + 1)))]
def on_left(y, z): return (-EDGE, y, z), (math.pi / 2, 0, math.pi / 2)     # flat outlines stand up against the walls
def on_right(x, z): return (x, EDGE, z), (math.pi / 2, 0, 0)

def chair(wood, seat, tall=1.05):
    for x in (-.24, .24):
        for y in (-.24, .24): cyl(.035, .5, (x, y, 0), wood, n=12)
    box((.6, .6, .08), (0, 0, .48), wood); box((.5, .5, .06), (.02, 0, .55), seat, bevel=.03)
    for y in (-.24, .24): cyl(.035, tall - .5, (-.26, y, .5), wood, n=12); ball(.05, (-.26, y, tall + .02), BRONZE(), n=12)
    box((.05, .46, .34), (-.26, 0, tall - .42), seat, bevel=.02)

# ---------------------------------------------------------------- upstairs
def hall():
    cream, dado, gold, verd, dark = paint('#cdbf9d', .05, .55, .3), paint('#6a1626', .1, .5, .4), BRONZE(), VERD(), paint('#3a2320', .1, .45, .6)
    wood = paint('#6b4028', .05, .42, .4, '#b98a5a'); q = random.Random(4); paper = plain('#efe4c6', 0, .7); red = plain('#b01a30', .1, .4)
    down = lambda x, y: x > 1 and y < -2
    for i in range(7):
        for j in range(7):
            x, y = (i - 3) * .97, (j - 3) * .97
            if not down(x, y): box((.95, .95, .16), (x, y, -.16), paint('#b9ab8c' if (i + j) % 2 else '#5a3038', .02, .3, .2), bevel=.012)
    box((6.9, 5.0, .3), (0, .95, -.48), dark); box((3.9, 1.94, .3), (-1.49, -2.4, -.48), dark)
    for turn, side in ((0, 1), (math.pi / 2, -1)):
        def wall():
            box((.3, 7.1, 3.9), (-EDGE - .17, 0, -.3), cream); [(box((.08, b - a, .85), (-EDGE + .02, (a + b) / 2, 0), dado), box((.12, b - a, .07), (-EDGE + .03, (a + b) / 2, .85), gold)) for a, b in ([(-3.4, 3.4)] if side > 0 else [(-3.4, 1.42), (2.7, 3.4)])]; box((.42, 7.2, .2), (-EDGE - .13, 0, 3.5), verd); box((.3, 7.1, .08), (-EDGE - .08, 0, 3.42), gold)
            for y in (-3.05, -1.02, 1.02, 3.05): cyl(.17, 3.2, (-EDGE + .1, y, .12), cream, .14, 24); box((.44, .44, .14), (-EDGE + .1, y, 0), cream); box((.42, .42, .12), (-EDGE + .1, y, 3.3), gold)
        turned((0, 0, 0), 0 if turn == 0 else -math.pi / 2, wall)
    box((.42, .42, 4.1), (-EDGE - .2, EDGE + .2, -.3), cream); box((.6, .6, .24), (-EDGE - .15, EDGE + .15, 3.5), verd)
    # Tall windows, with the night in them.
    for y in (-2.03, 0, 2.03):
        p, r = on_left(y, 1.05); prism(arch(1.0, 2.1), .05, (p[0] - .02, p[1], p[2]), gold, r); prism(arch(.86, 1.95), .06, (p[0], p[1], p[2] + .06), lamp('#5f86d8', 1.1), r)
        box((.05, .04, 1.9), (p[0] + .06, y, p[2] + .06), gold); [box((.05, .84, .03), (p[0] + .06, y, p[2] + z), gold) for z in (.6, 1.15)]
    # Over the bench: the scales of the court.
    turned((-2.35, 2.35, 0), TO_US, lambda: bench(dark, wood, gold, red, paper))
    # The side entrance has been left open.
    p, r = on_right(2.06, 0); prism(arch(1.25, 2.35), .05, (p[0], p[1] - .0, 0), gold, r); prism(arch(1.08, 2.24), .08, (p[0], p[1], 0), lamp('#ffb86a', .9), r)
    turned((2.62, EDGE - .06, 0), 1.95, lambda: (box((.98, .07, 2.02), (-.49, 0, .02), wood, bevel=.02), ball(.05, (-.88, -.07, 1.05), gold, n=14)))
    # The letters that were never sent on, one for every new year.
    turned((-.1, EDGE - .2, 0), -math.pi / 2, lambda: letters(wood, paper, red, q))
    # The copies, in such good order.
    for k, y in enumerate((-2.55, -1.75, -.95)): turned((-EDGE + .42, y, 0), 0, lambda k=k: cabinet(k, gold, paper))
    # The chair for the captain, with a label on it.
    turned((.35, -.15, 0), 3 * math.pi / 4, lambda: (chair(wood, red), tube([(-.29, 0, .98), (-.31, .02, .8)], .008, gold), box((.012, .3, .2), (-.31, 0, .6), paper, (0, .08, .1), .003)))
    # Benches for the public, and a cup of tea that somebody was in the middle of.
    for x in (-1.9, -.6): turned((x, -2.6, 0), math.pi / 2, lambda: (box((.36, 1.05, .07), (0, 0, .4), wood), box((.06, 1.05, .34), (-.18, 0, .48), wood), [box((.3, .07, .4), (0, y, 0), dark) for y in (-.42, .42)]))
    cyl(.075, .1, (-.45, -2.55, .47), plain('#e9e2d2', 0, .3, Coat_Weight=1.0), .09, 20); cyl(.07, .004, (-.45, -2.55, .562), plain('#6b3413', 0, .2), n=20)
    # The way down. A light is on there.
    for n in range(9): box((.34, 1.5, .5), (3.05 - n * .34, -2.62, -.74 - n * .28), cream)
    box((1.5, .1, 1.1), (1.75, -1.78, -1.5), dark)
    [cyl(.03, .75, (x, -1.82, 0), gold, n=12) for x in (1.1, 1.75, 2.4)]; tube([(1.1, -1.82, .76), (2.4, -1.82, .76)], .035, gold); [ball(.07, (x, -1.82, .84), gold, n=16) for x in (1.1, 2.4)]
    light((1.6, -2.7, -1.1), '#ffa040', 46, .2); light((2.1, 2.7, 1.5), '#ffb060', 20, .3)
    shine((-3.0, -1.4, 3.0), (1.2, -.8, 0), '#7f9fff', 150, 1.4); shine((-3.0, 1.2, 3.0), (1.2, .4, 0), '#7f9fff', 90, 1.2); shine((4.5, -4.5, 6), (0, 0, 0), '#93a6e6', 170, 4)
    night(.16, .25)
def bench(dark, wood, gold, red, paper):
    box((1.5, 3.1, .22), (.1, 0, 0), dark, bevel=.03); box((1.1, 2.6, .22), (-.05, 0, .22), dark, bevel=.03)
    box((.62, 2.1, 1.05), (.15, 0, .44), wood, bevel=.03); box((.82, 2.3, .1), (.15, 0, 1.49), dark, bevel=.03); box((.04, 1.7, .62), (.475, 0, .64), dark, bevel=.02)
    cyl(.27, .05, (.49, 0, .95), gold, n=40, rot=(0, math.pi / 2, 0)); tube([(.56, -.2, 1.02), (.56, .2, 1.02)], .018, dark); tube([(.56, 0, .78), (.56, 0, 1.1)], .018, dark); [ball(.06, (.56, y, .93), dark, (.4, 1, .6), 14) for y in (-.19, .19)]
    box((.12, .95, 1.5), (-.62, 0, .95), red, bevel=.05); [cyl(.05, 1.85, (-.62, y, .7), gold, n=16) for y in (-.52, .52)]; [ball(.09, (-.62, y, 2.6), gold, n=18) for y in (-.52, .52)]; prism([(-.52, 0), (.52, 0), (.3, .22), (0, .34), (-.3, .22)], .1, (-.67, 0, 2.42), gold, (math.pi / 2, 0, math.pi / 2))
    # Papers squared up, a lamp that is out, a stamp, and a ring in the dust where the plant stood.
    for k in range(3): box((.26, .34, .05 + .02 * k), (.12, .78 - k * .36, 1.59), paper, bevel=.004)
    cyl(.1, .04, (.2, -.45, 1.59), gold, n=24); tube([(.2, -.45, 1.62), (.12, -.45, 1.9), (.24, -.45, 2.0)], .02, gold, True); lathe([(.05, .1), (.17, 0)], (.26, -.45, 1.92), VERD(), 28); torus(.12, .012, (.1, -.85, 1.6), plain('#cbb796', 0, .9))
def letters(wood, paper, red, q):
    for z in (1.15, 1.72, 2.29): box((.3, 1.72, .06), (0, 0, z), wood)
    for y in (-.88, .88): box((.3, .06, 1.55), (0, y, .98), wood)
    n = 0
    for z in (1.21, 1.78):
        for k in range(16):
            n += 1
            if n > 31: break
            turn = q.uniform(-.05, .05); box((.2, .03, .3 + q.uniform(-.02, .02)), (.03, -.78 + k * .098, z), paper, (turn, 0, 0), .003); ball(.022, (.14, -.78 + k * .098, z + .16), red, (.5, 1, 1), 10)
    box((.03, .5, .16), (.15, 0, 2.06), BRONZE(), bevel=.005)
def cabinet(k, gold, paper):
    m = paint('#46604f', .3, .4, .5); box((.7, .74, 1.6), (0, 0, 0), m)
    for d in range(4):
        out = .3 if (k, d) == (1, 2) else 0
        box((.7 if out else .06, .64, .33), (.33 + out / 2, 0, .1 + d * .37), paint('#577560', .3, .4, .6), bevel=.01); tube([(.38 + out * 1.6, -.1, .28 + d * .37), (.42 + out * 1.6, 0, .28 + d * .37), (.38 + out * 1.6, .1, .28 + d * .37)], .016, gold, True)
        if out: [box((.02, .54, .3), (.36 + n * .045, 0, .2 + d * .37), paper, bevel=.002) for n in range(8)]

# ---------------------------------------------------------------- downstairs
def archive():
    brick, flag = stone('#8a5f49', '#3d2620', '#b98a6c', 2.2), stone('#6f625a', '#352d2b', '#94867a', 1.8); wood, gold, dark = paint('#5a3622', .05, .5, .4, '#9b7048'), BRONZE(), paint('#2b1d1a', .1, .5, .5); q = random.Random(11); paper = plain('#efe0ba', 0, .7)
    for i in range(6):
        for j in range(6): box((1.13, 1.13, .18 + q.uniform(0, .025)), ((i - 2.5) * 1.15, (j - 2.5) * 1.15, -.19), flag, (0, 0, q.uniform(-.01, .01)), .03)
    for k, turn in enumerate((0, -math.pi / 2)):
        def wall():
            box((.3, 7.1, 4.1), (-EDGE - .2, 0, -.2), brick)
            for z in range(11):
                for n in range(12): box((.1, .56, .3), (-EDGE - .04 + q.uniform(-.02, .02), -3.3 + n * .6 + (z % 2) * .3 - .15, z * .345), brick, (q.uniform(-.02, .02), 0, 0), .03)
        turned((0, 0, 0), turn, wall)
    # Shelves up to the ceiling, and folders on them. Everything that was ever written down.
    shades = [plain(c, 0, .75) for c in ('#8c2f33', '#a5764a', '#3f6257', '#c9b386', '#5c4a63', '#b08d4a', '#7d3b2c', '#d6c6a0')]
    def shelves(wide, gap=None):
        for y in (-wide / 2, wide / 2): box((.5, .07, 3.4), (0, y, 0), wood)
        for s in range(6):
            z = .08 + s * .62; box((.5, wide, .06), (0, 0, z), wood)
            if s == 5: break
            y = -wide / 2 + .06
            while y < wide / 2 - .14:
                w = q.uniform(.05, .13); h = q.uniform(.4, .52)
                if not (gap is not None and s == gap[1] and abs(y - gap[0]) < .17): box((q.uniform(.32, .4), w, h), (.03, y + w / 2, z + .06), shades[q.randrange(8)], (q.uniform(-.03, .03), 0, 0), .006); q.random() < .35 and box((.01, w * .6, .09), (.235, y + w / 2, z + .26), paper, bevel=.001)
                y += w + .012
    for y in (.1, 2.15): turned((-EDGE + .32, y, 0), 0, lambda y=y: shelves(1.95))
    for x, gap in ((-2.0, None), (.05, (.2, 2)), (2.1, None)): turned((x, EDGE - .32, 0), -math.pi / 2, lambda gap=gap: shelves(1.95, gap))
    [tube([(1.55 + d, 2.75, 0), (1.55 + d, 3.0, 3.1)], .035, gold) for d in (0, .5)]; [tube([(1.55, 2.76 + z * .08, .3 + z * .36), (2.05, 2.76 + z * .08, .3 + z * .36)], .025, gold) for z in range(8)]
    # The stairs we came down by.
    for n in range(8): box((1.15, .33, .29 * (8 - n)), (-2.8, -3.2 + n * .33, 0), flag, bevel=.02)
    tube([(-2.2, -3.2, 2.32 + .75), (-2.2, -.9, .29 + .75)], .035, gold); [cyl(.03, .75, (-2.2, -3.2 + n * .33, .29 * (8 - n)), gold, n=12) for n in (0, 3, 6)]
    # The table, the lamp that is always on, and the record of that night.
    box((1.05, 1.75, .09), (.55, .35, .8), wood, bevel=.03); [box((.1, .1, .8), (.55 + x, .35 + y, 0), wood) for x in (-.42, .42) for y in (-.76, .76)]
    cyl(.13, .05, (.3, .92, .89), gold, n=28); cyl(.03, .34, (.3, .92, .94), gold, n=14); ball(.1, (.3, .92, 1.36), lamp('#ffd28a', 14), n=20); lathe([(.07, .2), (.24, 0)], (.3, .92, 1.4), glass('#3fae86', .1, .5), 36)
    for s in (-1, 1): box((.62, .42, .05), (.62, .1 + s * .215, .9), paper, (s * .07, 0, 0), .01); [box((.36 - n % 3 * .07, .008, .002), (.62, .1 + s * (.1 + n * .045), .952 + .003 * n), plain('#4a3a33', 0, .8), (s * .07, 0, 0), 0) for n in range(6)]
    box((.68, .92, .035), (.62, .1, .885), shades[0], bevel=.01)
    # A machine that turns a spool, with a horn, for what was said that night.
    box((.3, .34, .16), (.35, .5, .89), dark, bevel=.02); torus(.1, .035, (.35, .5, 1.07), gold)
    turned((1.55, -.35, 0), 2.55, lambda: chair(wood, shades[0], 1.1))
    for p, k, t in (((-1.0, 2.35, 0), .55, .2), ((-.95, 2.3, .55), .42, .5), ((2.75, .9, 0), .6, .1), ((2.7, 1.55, 0), .45, .4)): box((k, k, k), p, wood, (0, 0, t), .02); box((k * 1.02, .06, k * 1.01), p, gold, (0, 0, t), .005)
    light((.3, .92, 1.2), '#ffb45a', 170, .07); light((.3, .92, 1.75), '#ffa648', 40, .12); shine((-2.4, -2.6, 4.2), (-1.4, 0, 0), '#7f9fff', 40, .8); shine((4.5, -4.5, 6), (0, 0, 0), '#7f8fd0', 110, 4)
    night(.13, .16, fine=3, exposure=.95)

# ---------------------------------------------------------------- Odo, in his blanket
def odo(turn, sits=False):
    from mathutils import Matrix
    before = set(bpy.data.objects); faces.odo_blanket(); boot = plain('#2a1a14', 0, .5)
    for s in (-1, 1): ball(.42, (1.7 if sits else .55, s * .5, -3.5 if sits else -3.25), boot, (1.3, .8, .55))
    bpy.context.view_layer.update(); k = .3
    m = Matrix.Translation((0, 0, 3.4 * k)) @ Matrix.Rotation(turn, 4, 'Z') @ Matrix.Scale(k, 4)
    for o in set(bpy.data.objects) - before: o.matrix_world = m @ o.matrix_world
    night(.5, 1.6, w=110, h=110, at=(55, 88), fine=4)

SCENES = {'hall-up': hall, 'hall-down': archive, 'hall-odo-away': lambda: odo(3 * math.pi / 4 - .7), 'hall-odo-here': lambda: odo(TO_US + .7), 'hall-odo-sits': lambda: odo(TO_US + .5, True)}
setup = lambda name: SCENES[name]()
