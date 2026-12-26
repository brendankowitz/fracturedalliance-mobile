"""The opening as the engine desk saw it: the control room, the plan of the great move, and the end of Concord. So far these are stills.

Usage: opening.py <media dir> <still> ...     room, plan, failure, handset, apart. Writes <media dir>/opening/<still>.png."""
import os, sys, math, random
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import puppets as P
import bpy, bmesh, clay, cine, forge, maprocks, ships
from mathutils import Matrix, Vector, noise
from forge import ball, box, tube, cyl, lathe, lamp, torus, BRONZE, DARK, STEEL
from cine import cam, night, glow, group
FONT = os.path.join(P.MEDIA, 'poses/title/font.ttf'); WALL = -4.0; RED, AMBER = '#ff2a1a', '#ffb84a'

def words(text, at, size, mat, deep=.006):
    """Letters on a wall that faces +x, about their middle."""
    c = bpy.data.curves.new('words', 'FONT'); c.body = text; c.font = bpy.data.fonts.load(FONT, check_existing=True); c.size = size; c.extrude = deep; c.align_x = 'CENTER'; c.align_y = 'CENTER'; c.materials.append(mat)
    o = bpy.data.objects.new('words', c); bpy.context.collection.objects.link(o); o.location = at; o.rotation_euler = (math.pi / 2, 0, math.pi / 2); return o
def plan(broken):
    """The plan of the great move. The gold line is what was promised. The red one is engine four, now."""
    x = WALL + .24; blue = clay.clay('#24507c', '#173654'); chalk = lamp('#bcd8ee', .35); gold = lamp('#ffc04a', 2.2); red = lamp(RED, 14)
    box((.12, 6.0, 3.3), (WALL + .16, 0, .1), blue, bevel=.02)
    for y in (-3.05, 3.05): tube([(x, y, .08), (x, y, 3.42)], .05, BRONZE())
    for z in (.08, 3.42): tube([(x, -3.05, z), (x, 3.05, z)], .05, BRONZE())
    for i in range(1, 12): tube([(x - .02, -3 + i * .5, .12), (x - .02, -3 + i * .5, 3.38)], .005, chalk)
    for i in range(1, 7): tube([(x - .02, -3, .1 + i * .47), (x - .02, 3, .1 + i * .47)], .005, chalk)
    c = Vector((x, -1.35, 1.55)); ball(.52, tuple(c), clay.clay('#2f86a8', '#1c5a7c'), (.45, 1, 1), n=48)
    for dy, dz, r in ((-.16, .2, .2), (.2, .02, .17), (-.05, -.24, .14)): ball(r, tuple(c + Vector((.17, dy, dz))), clay.clay('#7d9a58', '#5f7a4a'), (.42, 1.2, .8))
    road = [Vector((x + .06, -.72 + 2.75 * t, 1.78 + 1.05 * math.sin(t * 1.45))) for t in (i / 24 for i in range(25))]
    for a, b in list(zip(road, road[1:]))[::2]: tube([tuple(a), tuple(b)], .022, gold)
    e = road[-1]; [torus(r, .014, (x + .05, e.y + .3, e.z), gold, (0, math.pi / 2, 0)) for r in (.2, .3)]
    for i in range(7):
        a = math.radians(150 + i * 20); d = Vector((0, math.cos(a), math.sin(a))); p = c + d * .6 + Vector((.08, 0, 0)); four = i == 3; q = d.to_track_quat('Z', 'Y').to_euler()
        o = lathe([(.03, 0), (.045, .05), (.085, .17), (.06, .17), (.02, .05)], (0, 0, 0), BRONZE(), 24, sharp=50); o.location = p; o.rotation_euler = q
        tip = p + d * .2
        if not (four and broken): tube([tuple(tip), tuple(tip + d * .36)], .012, gold)
        else:
            tube([tuple(tip + Vector((.03, .55 * t * t * 2.2, -.95 * t + .1 * t * t))) for t in (k / 10 for k in range(11))], .034, red); torus(.17, .016, tuple(p + d * .1 + Vector((.08, 0, 0))), red, (0, math.pi / 2, 0)); glow(tuple(tip + Vector((.45, .2, -.3))), RED, 5, .2)
    if broken:
        q = random.Random(4); y, z = c.y - .12, c.z + .5; line = []
        while z > c.z - .52: line.append((x + .27 - .5 * ((y - c.y) ** 2 + (z - c.z) ** 2), y, z)); z -= .13; y += q.uniform(-.13, .17)
        tube(line, .02, red); tube([line[3], (line[3][0], line[3][1] + .2, line[3][2] + .07), (line[3][0] - .05, line[3][1] + .36, line[3][2] - .02)], .014, red)
    words('CONCORD', (x + .02, -1.35, 2.55), .24, lamp('#e8f2fa', .9)); words('THE GREAT MOVE', (x + .02, 1.45, .92), .2, lamp('#e8f2fa', .7)); words('NEW ORBIT', (x + .02, e.y - .12, e.z + .43 if e.z < 2.6 else e.z - .48), .15, gold)
def room(text, broken=True, on=1):
    slate = clay.clay('#39424f', '#232a35'); wood = clay.clay('#4a3428', '#2e2018'); shell = clay.clay('#5a6675', '#3a4452')
    box((.3, 18, 9), (WALL - .05, 0, -2.5), slate); box((1.9, 18, .3), (0, 0, -.43), wood); box((3.4, 18, .3), (-2.6, 0, -1.8), slate); plan(broken)
    for y in (-4.55, 4.55):
        box((.5, 2.3, 4.6), (WALL + .3, y, -.6), shell, bevel=.03)
        for i in range(6):
            for j in range(8): k = (i * 7 + j * 5 + int(y)) % 9; ball(.05, (WALL + .57, y - .85 + i * .34, .5 + j * .4), lamp(RED if k % 3 == 0 else AMBER, 6 if k % 4 else .3), n=10)
    glow((-1.7, -.6, 1.9), '#8fb8ff', 34 if broken else 60, .7)
    # The sign above the plan.
    box((.34, 5.0, .82), (WALL + .3, 0, 3.71), DARK(), bevel=.03); words(text, (WALL + .49, 0, 4.12), .46, lamp(RED, 11 * on))
    for y in (-2.85, 2.85): cyl(.15, .1, (WALL + .4, y, 4.05), BRONZE()); ball(.17, (WALL + .4, y, 4.24), lamp(RED, 16 * on)); glow((WALL + 1.1, y, 4.2), RED, 130 * on, .4)
    # The desk: dials, switches, and a telephone.
    for y in (-3.3, -2.1, -.9, .3):
        box((.62, 1.0, .5), (-.55, y, -.13), shell, bevel=.03)
        for i in range(3): torus(.1, .016, (-.23, y - .3 + i * .3, .14), BRONZE(), (0, math.pi / 2, 0)); cyl(.095, .02, (-.24, y - .3 + i * .3, .14), lamp('#ffe2a0', .5), rot=(0, math.pi / 2, 0)); a = .5 + i * .9 + y; tube([(-.21, y - .3 + i * .3, .14), (-.21, y - .3 + i * .3 + .07 * math.cos(a), .14 + .07 * math.sin(a))], .009, lamp(RED, 3))
        for i in range(6): tube([(-.5, y - .4 + i * .16, .35), (-.5 + .04 * (-1) ** (i * 3 // 2), y - .4 + i * .16, .47)], .016, STEEL()); ball(.028, (-.5 + .04 * (-1) ** (i * 3 // 2), y - .4 + i * .16, .48), DARK())
def phone(off=False):
    keep = cine.handset; hs = P.new(keep); cine.handset = lambda: None; cine.phone(); cine.handset = keep
    if off:
        r = P.Rig(hs, (-.12, 1.75, .3)); r.set((.62, -.5, -.36), (0, -1.45, .5)); pts = [Vector((-.1, 2.05, -.06)), Vector((.3, 2.2, -.1)), Vector((.72, 1.75, -.1)), Vector((.55, 1.5, -.06))]; curl = []
        for i in range(150): t = i / 149; a, b, c, d = pts; s = 1 - t; p = a * s ** 3 + b * 3 * s * s * t + c * 3 * s * t * t + d * t ** 3; curl.append(tuple(p + Vector((0, .035 * math.cos(i * .8), .035 + .035 * math.sin(i * .8)))))
        tube(curl, .012, DARK())
def room_s(): room('ENGINE 4: OFF COURSE'); phone(); cam((5.6, 1.5, 1.75), (-3.6, .1, 1.75), 27, .35); night(.08); glow((1.4, 2.5, 2.2), '#ffb070', 30, .5)
def plan_s(): room('ENGINE 4: OFF COURSE', False, .0); cam((1.6, -.7, 1.9), (-3.8, -.1, 1.72), 30, .35); night(.1); glow((-1.4, 0, 3.4), '#ffd8a0', 110, .8)
def failure_s(): room('STABILITY CRITICAL'); cam((2.1, -1.9, 1.35), (-3.8, -.4, 2.45), 27, .3, roll=.06); night(.08); glow((-1.6, .4, 2.4), '#ffd8a0', 28, .6)
def handset_s(): room('STABILITY CRITICAL'); phone(True); cam((2.5, 1.9, .62), (-.3, 1.35, .22), 34, .35, roll=-.05, dof=2.3, f=2.2); night(.08); glow((1.4, .2, 1.5), RED, 26, .3); glow((.8, 2.9, 1.3), '#ffb070', 14, .3)
def apart_s():
    """Concord in three pieces, and what was inside it."""
    maprocks.concord(); o = max((o for o in bpy.data.objects if o.type == 'MESH'), key=lambda o: len(o.data.polygons)); others = [x for x in bpy.data.objects if x.type == 'MESH' and x is not o]; print('parts', len(others), 'faces', len(o.data.polygons))
    def side(p): w = .22 * noise.noise(p * 2.1) + .1 * noise.noise(p * 6); a = p.y + .35 * p.x + w; return 0 if a < -.25 else 1 if p.x * .6 - p.y * .5 + w > -.05 else 2
    moves = (((0, -.62, -.05), (.17, 0, .05)), ((.42, .5, -.1), (-.13, .12, 0)), ((-.3, .72, .16), (-.2, -.1, 0))); rigs = []
    for k in range(3):
        c = o.copy(); c.data = o.data.copy(); bpy.context.collection.objects.link(c); bm = bmesh.new(); bm.from_mesh(c.data); bmesh.ops.delete(bm, geom=[f for f in bm.faces if side(f.calc_center_median()) != k], context='FACES'); bm.to_mesh(c.data); bm.free(); rigs.append([c])
    for x in others: rigs[side(x.matrix_world.translation if x.location.length > .01 else sum((Vector(v) for v in x.bound_box), Vector()) / 8)].append(x)
    bpy.data.objects.remove(o)
    for k, (d, r) in enumerate(moves): P.Rig(rigs[k], (0, 0, -1)).set(d, r)
    group(maprocks.core, (.05, 0, -1.45), 0, k=.56); glow((1.2, -.3, -.4), '#ff8a3a', 160, .5); glow((0, 0, 1.2), '#ff8a3a', 60, .4); q = random.Random(8)
    for i in range(34): a = q.uniform(0, math.tau); r = q.uniform(1.0, 3.4); group(getattr(maprocks, ('rock1', 'rock5', 'rock4')[i % 3]), (r * math.cos(a) * .8, r * math.sin(a), q.uniform(-2.6, 1.3)), i, k=q.uniform(.03, .13)) if i < 14 else P.rock.boulder((r * math.cos(a) * .7, r * math.sin(a), q.uniform(-2.8, 1.5)), q.uniform(.03, .1), clay.clay('#94785e', '#5a4238'), i, 3, .7)
    cam((6.2, -5.4, 2.3), (0, 0, -1.0), 38, .3); night(.55)
if __name__ == '__main__':
    out = P.MEDIA + '/opening'; os.makedirs(out, exist_ok=True)
    for n in P.ARGS[1:]:
        P.SEEN.clear(); clay.SIZE = 1.0 if n == 'apart' else .8; forge.reset(); globals()[n + '_s'](); s = bpy.context.scene; s.render.threads_mode = 'FIXED'; s.render.threads = int(os.environ.get('THREADS', 2)); s.cycles.max_bounces = 3; forge.render(f'{out}/{n}.png'); print(n, 'done', flush=True)
