"""The opening, as the engine desk saw it: the control room, the plan of the great move, and the end of Concord. Stop motion like puppets.py, which this uses.

Usage: opening.py <media dir> <scene> ... [--at 0,12,24]     room, plan, failure, handset, apart, drift, and smile, which is the end. Writes <media dir>/poses/<scene>, as puppets.py does."""
import os, sys, math, random
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import puppets as P
import numpy as np
import bpy, bmesh, clay, cine, forge, maprocks, ships
from mathutils import Matrix, Vector, noise
from forge import ball, box, tube, cyl, lathe, lamp, torus, prism, BRONZE, DARK, STEEL
from cine import cam, night, glow, group
from puppets import Rig, key, jog, new, show, heard
FONT = os.path.join(P.MEDIA, 'poses/title/font.ttf'); WALL = -4.0; RED, AMBER = '#ff2a1a', '#ffb84a'

def words(text, at, size, mat, deep=.006):
    """Letters on a wall that faces +x, about their middle."""
    c = bpy.data.curves.new('words', 'FONT'); c.body = text; c.font = bpy.data.fonts.load(FONT, check_existing=True); c.size = size; c.extrude = deep; c.align_x = 'CENTER'; c.align_y = 'CENTER'; c.materials.append(mat)
    o = bpy.data.objects.new('words', c); bpy.context.collection.objects.link(o); o.location = at; o.rotation_euler = (math.pi / 2, 0, math.pi / 2); return o
def light(o, e):
    """A lamp of its own, that can be turned up and down."""
    m = o.data.materials[0].copy(); o.data.materials[0] = m; return m.node_tree.nodes['Principled BSDF'].inputs['Emission Strength'], e
def lit(c, at, energy, size): return next(o for o in new(glow, at, c, energy, size) if o.type == 'LIGHT'), energy
def flash(n, since=0):
    """A warning lamp goes round once a second."""
    return 0 if n < since else (.7, 1, 1, 1, .8, .45, .2, .1, .08, .08, .15, .4)[(n - since) % 12]
class Flame:
    """A flame as somebody would model it for a plan: one long tongue and two short ones, each in three layers. No two poses are the same."""
    def __init__(self, seed, looks):
        self.seed = seed; self.layers = [(new(tube, [(0, 0, i) for i in range(17)], 1, m)[0], k, j) for k in range(3) for j, m in enumerate(looks)]
    def __call__(self, n, path, wide):
        """path: where the flame is, from 0 at the engine to 1 at its tip."""
        n //= 2
        for o, k, j in self.layers:
            side = (0, 1, -1)[k]; long = (1, .6, .52)[k] * (1 + jog(f'{self.seed}l{k}', n, .14)); lean = jog(f'{self.seed}w{k}', n); thick = wide * (1, .6, .55)[k] * (1, .62, .3)[j]
            for i, p in enumerate(o.data.splines[0].points):
                t = i / 16; u = (.03 * j + t * (1, .68, .4)[j]) * long; at = path(u); on = path(u + .02) - at; on.normalize()      # The layers share one bend, so that they stay inside each other.
                sway = wide * (side * (.35 + 1.5 * u) + 1.5 * u * math.sin(u * 6 + lean * 1.6 + self.seed) + .5 * u * lean)
                p.co = (*(at + Vector((0, -on.z, on.y)) * sway + Vector((.02 + .06 * j - .025 * abs(side), 0, 0))), 1); p.radius = max(.001, thick * (1 - t) ** .85 * (.6 + 2.3 * t))
class Plan:
    """The plan of the great move. The gold line is what was promised. The red flame is engine four, now."""
    def __init__(self):
        x = WALL + .24; blue = clay.clay('#24507c', '#173654'); chalk = lamp('#bcd8ee', .35); gold = lamp('#ffc04a', 2.2); red = lamp(RED, 14)
        box((.12, 6.0, 3.3), (WALL + .16, 0, .1), blue, bevel=.02)
        for y in (-3.05, 3.05): tube([(x, y, .08), (x, y, 3.42)], .05, BRONZE())
        for z in (.08, 3.42): tube([(x, -3.05, z), (x, 3.05, z)], .05, BRONZE())
        for i in range(1, 12): tube([(x - .02, -3 + i * .5, .12), (x - .02, -3 + i * .5, 3.38)], .005, chalk)
        for i in range(1, 7): tube([(x - .02, -3, .1 + i * .47), (x - .02, 3, .1 + i * .47)], .005, chalk)
        c = Vector((x, -1.35, 1.55)); ball(.52, tuple(c), clay.clay('#2f86a8', '#1c5a7c'), (.45, 1, 1), n=48)
        for dy, dz, r in ((-.16, .2, .2), (.2, .02, .17), (-.05, -.24, .14)): ball(r, tuple(c + Vector((.17, dy, dz))), clay.clay('#7d9a58', '#5f7a4a'), (.42, 1.2, .8))
        road = [Vector((x + .06, -.72 + 2.75 * t, 1.78 + 1.05 * math.sin(t * 1.45))) for t in (i / 24 for i in range(25))]; self.road = [ball(.05, tuple(road[0]), lamp('#fff1c8', 12), n=14)]; self.way = road
        for a, b in list(zip(road, road[1:]))[::2]: tube([tuple(a), tuple(b)], .022, gold)
        e = road[-1]; [torus(r, .014, (x + .05, e.y + .3, e.z), gold, (0, math.pi / 2, 0)) for r in (.2, .3)]
        fire = [lamp('#ff5200', .75), lamp('#ff9a08', 1.0), lamp('#ffdc70', 1.5)]; hot = [lamp('#ff0a00', .95), lamp('#ff4a00', 1.0), lamp('#ffb020', 1.5)]; self.fires = []; self.n = 0
        for i in range(7):
            a = math.radians(150 + i * 20); d = Vector((0, math.cos(a), math.sin(a))); p = c + d * .6 + Vector((.08, 0, 0)); q = d.to_track_quat('Z', 'Y').to_euler()
            o = lathe([(.03, 0), (.045, .05), (.085, .17), (.06, .17), (.02, .05)], (0, 0, 0), BRONZE(), 24, sharp=50); o.location = p; o.rotation_euler = q; tip = p + d * .2
            self.fires.append((Flame(i, hot if i == 3 else fire), tip, d))
            if i != 3: continue
            self.ring = new(torus, .17, .016, tuple(p + d * .1 + Vector((.08, 0, 0))), red, (0, math.pi / 2, 0)); self.hot = lit(RED, tuple(tip + Vector((.45, .2, -.3))), 5, .2)
        q = random.Random(4); y, z = c.y - .12, c.z + .5; line = []; self.cracks = []
        while z > c.z - .52: line.append((x + .27 - .5 * ((y - c.y) ** 2 + (z - c.z) ** 2), y, z)); z -= .13; y += q.uniform(-.13, .17)
        line = line[::-1]      # It starts at the engine, and goes up.
        for k in range(2, len(line) + 1): self.cracks.append(new(tube, line[:k], .02, red))
        self.cracks[-1] += new(tube, [line[3], (line[3][0], line[3][1] + .2, line[3][2] + .07), (line[3][0] - .05, line[3][1] + .36, line[3][2] - .02)], .014, red)
        words('CONCORD', (x + .02, -1.35, 2.55), .24, lamp('#e8f2fa', .9)); words('THE GREAT MOVE', (x + .02, 1.45, .92), .2, lamp('#e8f2fa', .7)); words('NEW ORBIT', (x + .02, e.y - .12, e.z - .48), .15, gold)
    def __call__(self, bend=None, crack=0, on=1, along=0):
        """bend: how far engine four has gone, from 0 to 1, or None while nobody has noticed. crack: how much of the world has gone."""
        show(self.ring, bend is not None and on > .3); self.hot[0].data.energy = 0 if bend is None else self.hot[1] * bend
        for i, (f, tip, d) in enumerate(self.fires):
            b = (bend or 0) if i == 3 else 0
            f(self.n, lambda t: tip + (d * .42 * t).lerp(Vector((.05, 1.15 * t * t, -.95 * t + .12 * t * t)), b), .062 + .05 * b)
        for k, b in enumerate(self.cracks): show(b, k + 1 == round(crack * len(self.cracks)))
        self.road[0].location = self.way[min(24, int(along * 24))]
class Room:
    def __init__(self, text):
        slate = clay.clay('#39424f', '#232a35'); wood = clay.clay('#4a3428', '#2e2018'); shell = clay.clay('#5a6675', '#3a4452'); self.lamps = []; self.needles = []; self.lights = []
        box((.3, 18, 9), (WALL - .05, 0, -2.5), slate); box((1.9, 18, .3), (0, 0, -.43), wood); box((3.4, 18, .3), (-2.6, 0, -1.8), slate); self.plan = Plan(); self.looks = [lamp(AMBER, 6), lamp(RED, 6), lamp('#ffe2a0', .25)]
        for y in (-4.55, 4.55):
            box((.5, 2.3, 4.6), (WALL + .3, y, -.6), shell, bevel=.03)
            for i in range(6):
                for j in range(8): o = ball(.05, (WALL + .57, y - .85 + i * .34, .5 + j * .4), self.looks[0], n=10); o.material_slots[0].link = 'OBJECT'; self.lamps.append(o)
        # The sign above the plan.
        box((.34, 5.0, .82), (WALL + .3, 0, 3.71), DARK(), bevel=.03); self.lights.append(light(words(text, (WALL + .49, 0, 4.12), .46, lamp(RED, 11)), 11)); self.beams = []
        for y in (-2.85, 2.85): cyl(.15, .1, (WALL + .4, y, 4.05), BRONZE()); self.lights.append(light(ball(.17, (WALL + .4, y, 4.24), lamp(RED, 16)), 16)); self.beams.append(lit(RED, (WALL + 1.1, y, 4.2), 130, .4))
        self.fill = lit('#8fb8ff', (-1.7, -.6, 1.9), 60, .7)
        # The desk: dials, switches, and a telephone.
        for y in (-3.3, -2.1, -.9, .3):
            box((.62, 1.0, .5), (-.55, y, -.13), shell, bevel=.03)
            for i in range(3):
                at = (-.21, y - .3 + i * .3, .14); torus(.1, .016, (-.23, at[1], .14), BRONZE(), (0, math.pi / 2, 0)); cyl(.095, .02, (-.24, at[1], .14), lamp('#ffe2a0', .5), rot=(0, math.pi / 2, 0)); self.needles.append(Rig(new(tube, [at, (at[0], at[1], at[2] + .075)], .009, lamp(RED, 3)), at))
            for i in range(6): s = .04 * (-1) ** (i * 3 // 2); tube([(-.5, y - .4 + i * .16, .35), (-.5 + s, y - .4 + i * .16, .47)], .016, STEEL()); ball(.028, (-.5 + s, y - .4 + i * .16, .48), DARK())
    def __call__(self, n, on, worry):
        """on: how bright the warning is. worry: how bad things are, from 0 to 1."""
        self.plan.n = n
        for i, (e, full) in enumerate(self.lights): e.default_value = full * (.04 + .96 * on) if on else full * .004
        for o, e in self.beams: o.data.energy = e * on
        self.fill[0].data.energy = self.fill[1] * (1 - .45 * worry)
        for i, o in enumerate(self.lamps): v = random.Random(f'{i} {(n + i * 3) // 9}').random(); o.material_slots[0].material = self.looks[2 if v < .3 else 1 if v < .36 + .5 * worry else 0]
        for i, r in enumerate(self.needles): r.set(r=(-.9 + 1.9 * worry + .25 * math.sin(i * 2.1) + jog(f'd{i}', n // (1 if worry > .5 else 2), .05 + .3 * worry), 0, 0))
class Falling:
    """What the ceiling loses while the room shakes."""
    def __init__(self, count, middle, wide, high, size=(.012, .04)):
        q = random.Random(7); m = clay.clay('#8a7a68', '#4c433f'); self.bits = [(Rig(new(P.rock.boulder, (0, 0, 0), q.uniform(*size), m, i, 3, .7)), Vector(middle) + Vector((q.uniform(-1, 1) * wide[0], q.uniform(-1, 1) * wide[1], 0)), q.randrange(16), q.uniform(-3, 3)) for i in range(count)]; self.high = high
    def __call__(self, n, since=0):
        for r, at, late, spin in self.bits: a = (n - since - late) % 18; t = a / 12; ok = n - since >= late and .5 * 5.5 * t * t < self.high; show(r.things, ok); r.set(at + Vector((0, 0, self.high - .5 * 5.5 * t * t)), (spin * t, spin * t * .7, 0))
def phone(off=False):
    keep = cine.handset; hs = new(keep); cine.handset = lambda: None; cine.phone(); cine.handset = keep; bulb = lamp(RED, 30).node_tree.nodes['Principled BSDF'].inputs['Emission Strength']; r = Rig(hs, (-.12, 1.75, .3))
    if off:
        pts = [Vector((-.1, 2.05, -.06)), Vector((.3, 2.2, -.1)), Vector((.72, 1.75, -.1)), Vector((.55, 1.5, -.06))]; curl = []
        for i in range(150): t = i / 149; a, b, c, d = pts; s = 1 - t; p = a * s ** 3 + b * 3 * s * s * t + c * 3 * s * t * t + d * t ** 3; curl.append(tuple(p + Vector((0, .035 * math.cos(i * .8), .035 + .035 * math.sin(i * .8)))))
        tube(curl, .012, DARK())
    return r, bulb

def room(shot=1):
    """All is well. Then the sign comes on."""
    it = Room('ENGINE 4: OFF COURSE'); _, bulb = phone(); once = []; since = 8
    def pose(n):
        on = flash(n, since); it(n, on, key(n, (since, .0), (since + 10, .35), (130, .55))); it.plan(None if n < 40 else 0, 0, on, key(n, (0, 0.), (130, .2))); bulb.default_value = 30 if (n // 5) % 2 and n > since else 2
        cam((key(n, (0, 5.7), (131, 3.5)), key(n, (0, 1.6), (131, .5)), key(n, (0, 1.75), (131, 1.85))), (-3.6, key(n, (0, .1), (131, -.05)), key(n, (0, 1.75), (131, 1.95))), 27, .35)
        if not once: once.append(1); night(.08); glow((1.4, 2.5, 2.2), '#ffb070', 30, .5)
    return pose
def plan(shot=2):
    """Along the promised road, the wrong way: from the orbit nobody reached, back to the world, and to engine four."""
    it = Room('ENGINE 4: OFF COURSE'); once = []
    def pose(n):
        on = flash(n + 4) * .3; it(n, on, .5); it.plan(key(n, (36, 0.), (52, .22), (71, .55)), 0, 1, .2 + n * .0012); y = key(n, (0, 1.75), (50, -1.35), (71, -1.45)); z = key(n, (0, 2.5), (50, 1.6), (71, 1.35))
        cam((key(n, (0, -.6), (50, -.75), (71, -1.15)), y * .72, z + .1), (-3.8, y, z), 30, .35)
        if not once: once.append(1); night(.1); glow((-1.2, 0, 3.2), '#ffd8a0', 70, .8)
    return pose
def failure(shot=3):
    it = Room('STABILITY CRITICAL'); dust = Falling(16, (-1.2, -.6, .4), (1.6, 2.6), 4.2, (.02, .055)); once = []
    def pose(n):
        on = flash(n + 1); it(n, on, .8); it.plan(key(n, (0, .55), (20, 1.)), key(n, (4, 0.), (40, 1.)), 1, .26); dust(n, 6); k = .035
        cam((key(n, (0, 2.3), (47, 1.8)) + jog('a', n, k), -1.9 + jog('b', n, k), 1.35 + jog('c', n, k)), (-3.8, -.4 + jog('d', n, k), 2.45 + jog('e', n, k)), 27, .32, roll=.06 + jog('r', n, .008))
        if not once: once.append(1); night(.08); glow((-1.6, .4, 2.4), '#ffd8a0', 28, .6)
    return pose
def handset(shot=4):
    it = Room('STABILITY CRITICAL'); hs, bulb = phone(True); dust = Falling(26, (.1, 1.4, -.1), (.9, 1.3), 1.9); red = lit(RED, (1.4, .2, 1.5), 26, .3); once = []
    def pose(n):
        w = key(n, (0, .5), (60, 1.), (71, 1.7)); on = flash(n + 5); it(n, on, 1); it.plan(1, 1); bulb.default_value = 30 if (n // 3) % 2 else 3; red[0].data.energy = 26 * (.25 + .75 * on); dust(n)
        hs.set((.62 + jog('x', n, .012 * w), -.5 + jog('y', n, .014 * w), -.36 + abs(jog('z', n, .02 * w))), (jog('q', n, .05 * w), -1.45 + jog('p', n, .04 * w), .5 + jog('s', n, .035 * w))); k = .016 * w
        cam((key(n, (0, 2.7), (71, 2.2)) + jog('a', n, k), 1.9 + jog('b', n, k), .64 + jog('c', n, k)), (-.3, 1.35 + jog('d', n, k), .22 + jog('e', n, k)), 34, .4, roll=-.05 + jog('r', n, .01 * w), dof=2.3, f=2.2)
        if not once: once.append(1); night(.08); glow((.8, 2.9, 1.3), '#ffb070', 14, .3)
    return pose
def apart(shot=5):
    """Concord, whole for a moment, and then in three pieces, with what was inside it."""
    maprocks.concord(); o = max((o for o in bpy.data.objects if o.type == 'MESH'), key=lambda o: len(o.data.polygons)); others = [x for x in bpy.data.objects if x.type == 'MESH' and x is not o]
    def side(p): w = .22 * noise.noise(p * 2.1) + .1 * noise.noise(p * 6); a = p.y + .35 * p.x + w; return 0 if a < -.25 else 1 if p.x * .6 - p.y * .5 + w > -.05 else 2
    moves = (((0, -.62, -.05), (.17, 0, .05)), ((.42, .5, -.1), (-.13, .12, 0)), ((-.3, .72, .16), (-.2, -.1, 0))); parts = []
    for k in range(3):
        c = o.copy(); c.data = o.data.copy(); bpy.context.collection.objects.link(c); bm = bmesh.new(); bm.from_mesh(c.data); bmesh.ops.delete(bm, geom=[f for f in bm.faces if side(f.calc_center_median()) != k], context='FACES'); bm.to_mesh(c.data); bm.free(); parts.append([c])
    for x in others: parts[side(x.matrix_world.translation if x.location.length > .01 else sum((Vector(v) for v in x.bound_box), Vector()) / 8)].append(x)
    bpy.data.objects.remove(o); rigs = [Rig(p, (0, 0, -1)) for p in parts]; heart = new(group, maprocks.core, (.05, 0, -1.45), 0, k=.56); fire = [(x, x.data.energy) for x in heart if x.type == 'LIGHT'] + [lit('#ff8a3a', (1.2, -.3, -.4), 160, .5), lit('#ff8a3a', (0, 0, 1.2), 60, .4)]; q = random.Random(8); bits = []
    for i in range(40):
        a = q.uniform(0, math.tau); r = q.uniform(1.0, 3.4); at = Vector((r * math.cos(a) * .75, r * math.sin(a), q.uniform(-2.7, 1.4))); things = new(group, getattr(maprocks, ('rock1', 'rock5', 'rock4')[i % 3]), (0, 0, 0), i, k=q.uniform(.03, .13)) if i < 14 else new(P.rock.boulder, (0, 0, 0), q.uniform(.03, .1), clay.clay('#94785e', '#5a4238'), i, 3, .7); bits.append((Rig(things), at, q.uniform(-2, 2)))
    once = []; start = 2
    def pose(n):
        e = 0 if n < start else key(n, (start, .1), (start + 3, .55), (start + 12, .85), (47, 1.12)); shake = .02 if start <= n < start + 8 else 0
        for i, (r, (d, turn)) in enumerate(zip(rigs, moves)): r.set(Vector(d) * e + Vector((0, jog(f's{i}', n, shake), jog(f't{i}', n, shake))), tuple(v * e for v in turn))
        show([x for x in heart if x.type == 'MESH'], e > 0)
        for x, full in fire: x.data.energy = full * min(1, e * 1.2) * (1 + jog('fire', n, .08) + (1.2 if start <= n < start + 2 else 0))
        for r, at, spin in bits: show(r.things, e > 0); r.set(Vector((0, 0, -1)).lerp(at, .35 + .65 * e), (spin * e, spin * e * 1.4, 0))
        cam((key(n, (0, 5.7), (47, 6.4)), key(n, (0, -5.0), (47, -5.6)), 2.3), (0, 0, -1.0), 38, .3)
        if not once: once.append(1); night(.55)
    return pose
def drift(shot=30):
    """What was left of it, for thirty-one years. The pieces go their own ways, with a few windows lit, until only one is left. Then somebody takes the wheel."""
    c = P.Colony(True); q = random.Random(31); warm = lamp('#ffd48a', 7); rocks = []; start = 75
    for i, (name, at, k) in enumerate((('rock1', (30, -5.2, 1.6), 1.5), ('rock5', (24, 5.6, -1.6), 1.7), ('rock2', (17, -7.0, -2.8), 1.6), ('rock4', (12, 7.4, 3.6), 1.9), ('rock6', (38, 3.0, 2.6), 1.0), ('rock3', (40, -2.6, -2.2), .9), ('rock1', (2, -11, 5.2), 2.2), ('rock5', (-8, 14, -3), 2.6))):
        things = new(group, getattr(maprocks, name), at, i, k=k); bpy.context.view_layer.update(); spots = []
        for o in things:
            if o.type == 'MESH' and len(o.data.vertices) > 400: spots += [(o.matrix_world @ v.co, (o.matrix_world.to_3x3() @ v.normal).normalized()) for v in list(o.data.vertices)[::7]]
        spots = [(p, d) for p, d in spots if d.x > .35 and abs(d.z) < .75]; home = q.choice(spots)[0]; near = sorted(spots, key=lambda s: (s[0] - home).length)[:max(12, len(spots) // 6)]
        for p, d in q.sample(near, min(9, len(near))): things += new(box, (.05 * k, .075 * k, .1 * k), tuple(p + d * .01), warm)
        rocks.append((Rig(things, at), Vector((q.uniform(-.2, .5), (1 if at[1] > 0 else -1) * q.uniform(1.6, 2.6) * (3 if at[0] < 5 else 1), (1 if at[2] > 0 else -1) * q.uniform(.5, 1.1))), [q.uniform(-.5, .5) for _ in range(3)]))
    once = []
    def pose(n):
        t = n / 72
        for rig, way, turn in rocks: rig.set(way * t * 1.5, tuple(v * t for v in turn))
        power = key(n, (start, 0.), (start + 2, .5), (start + 3, .25), (start + 6, 1.), (96, 1.)); [f(n, power) for f in c.fires]; c.bop(n, .012)
        c.all.set((0, key(n, (0, 0.), (start + 3, 0.), (95, 1.6)), key(n, (0, 0.), (start + 3, 0.), (95, 1.3))), (key(n, (0, .1), (start, -.1), (start + 5, -.08), (95, -.3)), key(n, (0, .06), (start, -.06), (95, .04)), key(n, (0, -.9), (start, -.35), (start + 4, -.35), (95, .35))))
        e = key(n, (0, 0.), (70, 1.), (95, 1.12)); cam((52 - 26 * e, -1.5 - 2 * e, 2.6 + .3 * e), (0, .3 * e, -.6), 38, .3)
        if not once: once.append(1); night(.5)
    return pose
class Mouth:
    """The lower half of a human face, in one piece of clay, that can smile with one corner and say a word."""
    UP = 380; ACROSS = 300
    def __init__(self, skin, lip, dark):
        self.z = np.concatenate([np.linspace(.95, -.98, self.UP - 16), np.linspace(-.99, -1.16, 16)]); self.t = np.radians(np.linspace(-115, 115, self.ACROSS)); n, m = self.UP, self.ACROSS
        me = bpy.data.meshes.new('mouth'); me.from_pydata([(0, 0, 0)] * (n * m), [], [(r * m + c, (r + 1) * m + c, (r + 1) * m + c + 1, r * m + c + 1) for r in range(n - 1) for c in range(m - 1)]); [me.materials.append(x) for x in (skin, lip, dark)]; me.polygons.foreach_set('use_smooth', [True] * len(me.polygons)); self.o = bpy.data.objects.new('mouth', me); bpy.context.collection.objects.link(self.o); self(0, 0)
    def __call__(self, smirk, open_):
        z = self.z[:, None]; t = self.t[None, :]; at = lambda *ks: np.interp(z, *zip(*sorted(ks)))
        w = at((.95, .74), (.3, .77), (0, .755), (-.42, .69), (-.7, .6), (-.86, .5), (-.98, .38), (-1.08, .27), (-1.16, .2)); d = at((.95, .74), (.3, .76), (-.12, .77), (-.42, .8), (-.64, .755), (-.84, .80), (-.94, .77), (-.99, .68), (-1.08, .42), (-1.16, .1))
        soft = np.ones(9) / 9; w, d = (np.convolve(np.pad(v[:, 0], 4, 'edge'), soft, 'valid')[:, None] for v in (w, d))
        y = w * np.sin(t); x = d * np.sign(np.cos(t)) * np.abs(np.cos(t)) ** .8; front = np.clip(np.cos(t) * 1.6, 0, 1); z = z + 0 * t
        bump = lambda cy, cz, sy, sz, much: much * np.exp(-((y - cy) / sy) ** 2 - ((z - cz) / sz) ** 2)
        out = at((.95, .1), (.6, .14), (.22, .26), (.08, .3), (.01, .285), (-.04, .22), (-.085, .11), (-.13, 0)); thick = at((.95, .1), (.45, .105), (.2, .12), (.05, .125), (-.05, .11), (-.13, .09)); soften = lambda v: np.apply_along_axis(lambda c: np.convolve(np.pad(c, 5, 'edge'), np.ones(11) / 11, 'valid'), 0, v)
        x = x + soften(out) * np.exp(-(np.abs(y) / soften(thick)) ** 2.3) + sum(bump(q * .135, -.02, .055, .06, .13) + bump(q * .072, -.095, .034, .014, -.03) + bump(q * .215, -.02, .025, .06, -.012) for q in (-1, 1))      # The nose: a ridge, a tip, two wings, and nostrils underneath, where they belong.
        x = x + bump(0, -.86, .2, .12, .05) + bump(0, -.22, .03, .06, -.012) + bump(.45, -.02, .2, .2, .05 + .05 * smirk) + bump(-.45, -.02, .2, .2, .05)      # Chin, the groove under the nose, and cheeks.
        wide = .27 + .04 * smirk; mid = .022 * smirk; u = (y - mid) / wide; inside = np.clip(1 - u * u, 0, 1); line = -.38 + smirk * (.115 * np.clip(u, 0, 1.25) ** 1.7 + .012 * u) - .012 * (1 - smirk) * u * u; gap = open_ * .055 * inside ** .8
        top = (.062 - .012 * np.exp(-(u / .13) ** 2) + .010 * np.exp(-((np.abs(u) - .28) / .16) ** 2)) * inside ** .6; low = .085 * inside ** .65; v = z - line; lips = inside > 0
        x = x + np.where(lips, .052 * inside ** .5 * np.exp(-((v - gap - top * .5) / (top * .62 + .006)) ** 2) + .068 * inside ** .5 * np.exp(-((v + gap + low * .5) / (low * .62 + .006)) ** 2), 0) - .05 * np.exp(-(v / (.011 + gap)) ** 2) * np.clip(1.12 - u * u, 0, 1) ** .4 - bump(0, -.6, .2, .05, .022)
        cy = mid + wide; cz = -.38 + smirk * .127; x = x - np.exp(-((y - cy - .012) / .024) ** 2 - ((z - cz) / .035) ** 2) * (.014 + .014 * smirk) - np.exp(-((y - 2 * mid + cy) / .024) ** 2 - ((z + .38) / .035) ** 2) * .02
        for q, much in ((1, .004 + .013 * smirk), (-1, .004)):      # The fold from the nose to the corner of the mouth.
            h = np.clip((.04 - z) / .4, 0, 1); fold = q * (.21 + (.16 + .03 * smirk) * h ** .9); x = x - much * np.exp(-((y - fold) / .034) ** 2) * np.sin(math.pi * np.clip((.06 - z) / .44, 0, 1)) ** .8 + much * .7 * np.exp(-((y - fold - q * .07) / .06) ** 2) * np.sin(math.pi * np.clip((.06 - z) / .44, 0, 1))
        x = np.where(front > 0, x, d * np.cos(t)); me = self.o.data; me.vertices.foreach_set('co', np.stack([x, y, z], -1).astype('f').ravel())
        red = lips & (v < gap + top) & (v > -gap - low); dark = lips & (np.abs(v) < np.maximum(gap, .007)); kind = np.where(dark, 2, np.where(red, 1, 0))[:-1, :-1]; me.polygons.foreach_set('material_index', kind.astype('i').ravel()); me.update()
def smile(shot=32):
    """Whoever picked it up. Only ever this much of them: it is the player, so it could be anybody."""
    skin = clay.clay('#b98468', '#8a5a44'); lip = clay.clay('#a45a50', '#7a3e38'); coat = clay.clay('#26304a', '#121828'); nail = clay.clay('#d8a890', '#b98468'); face = Mouth(skin, lip, clay.clay('#160606', '#080303'))
    cyl(.46, 1.3, (-.2, 0, -2.0), skin, n=48); [ball(.21, (-.02, q * .79, .2), skin, (.75, .32, 1.1), n=32) for q in (-1, 1)]; [tube([(.05, q * .77, .02), (.0, q * .82, .0), (-.06, q * .88, .12), (-.08, q * .91, .28), (-.04, q * .89, .4), (.04, q * .8, .42)], .035, skin, True) for q in (-1, 1)]
    lathe([(.47, .1), (.56, .12), (.62, 0), (.95, -.22), (1.6, -.42), (1.6, -.6), (.6, -.4)], (-.2, 0, -1.36), coat, 64); torus(.565, .022, (-.2, 0, -1.235), BRONZE())
    # The receiver: one end on the ear, the other by the mouth. Then the hand: the palm outside, four fingers across the front with their tips tucked in, the thumb behind, and an arm to hold it all up.
    ear, by = Vector((.06, -.9, .16)), Vector((.98, -.56, -.98)); along = (by - ear).normalized(); inward = Vector((-.3, 1, .1)); inward = (inward - along * inward.dot(along)).normalized(); front = inward.cross(along); front = front if front.x > 0 else -front; big = (by - ear).length / .64; mid = (ear + by) / 2
    turn = Matrix((along.cross(-inward), along, -inward)).transposed().to_euler(); at = mid - inward * .08 * big - Vector((-.12, 1.75, .28)); hs = Rig(new(cine.handset), (-.12, 1.75, .28)); bar = mid - inward * .16 * big
    def grip(l, out, fore): return tuple(bar + along * l - inward * out + front * fore)
    parts = []
    for l, w, reach in ((-.36, .092, 0), (-.13, .098, .02), (.1, .094, .01), (.31, .08, -.03)):
        parts += new(tube, [grip(l + .03, .36, -.06), grip(l + .01, .33, .16), grip(l, .14, .27 + reach), grip(l - .01, -.1, .245 + reach), grip(l - .01, -.22, .1 + reach)], w, skin, True) + new(ball, w * 1.12, grip(l + .015, .335, .13), skin) + new(ball, w, grip(l - .01, -.22, .1 + reach), skin) + new(ball, w * 1.03, grip(l, .13, .272 + reach), skin)
    parts += new(ball, 1, grip(-.02, .3, -.1), skin, (.27, .4, .17), n=40, rot=turn) + new(tube, [grip(.2, .34, -.2), grip(-.1, .2, -.3), grip(-.4, .02, -.28), grip(-.56, -.06, -.24)], .115, skin, True)
    wrist = Vector(grip(.2, .3, -.14)); elbow = Vector((.3, -1.75, -2.6)); down = (elbow - wrist).normalized(); parts += new(tube, [tuple(wrist), tuple(wrist + down * .4), tuple(wrist + down * .8)], .185, skin, True) + new(ball, .19, tuple(wrist), skin)
    cuff = down.to_track_quat('Z', 'Y').to_euler(); parts += new(lathe, [(.24, 0), (.31, .02), (.34, .3), (.42, 1.6)], tuple(wrist + down * .62), coat, 40, cuff) + new(torus, .3, .024, tuple(wrist + down * .63), BRONZE(), cuff); hand = Rig(parts, tuple(bar))
    red = lit('#ff5a3c', (2.0, 2.0, -.1), 95, .5); rim = lit('#ff8a4a', (-.9, 1.9, .5), 40, .3); cool = lit('#7aa4e0', (3.4, -2.6, .6), 24, .9); say = heard(shot, who='you'); once = []
    def pose(n):
        k = key(n, (36, 0.), (54, 1.)); word = min(1, say(n)) if n < 71 else 0; face(k, 0 if word < .15 else .45 if word < .5 else .9)
        away = key(n, (73, 0.), (83, 1.)); go = (.1 * away + jog('x', n // 2, .004), -.55 * away, -2.1 * away); hs.set(tuple(at + Vector(go)), turn, big); hand.set(go)
        glowing = key(n, (0, .1), (34, .16), (56, 1.), (72, 1.), (95, 1.5)) * (1 if (n // 4) % 2 or n > 40 else .6); red[0].data.energy = red[1] * glowing; rim[0].data.energy = rim[1] * key(n, (0, .4), (54, 1.)); cool[0].data.energy = cool[1] * key(n, (0, .5), (54, .8))
        cam((4.7 - n * .006, -.5, -.42), (0, -.32, -.47), 46, .35)
        if not once: once.append(1); night(.03)
    return pose
def boat(shot=33):
    """Odo's boat: as round as he is, and lit like a café. It leaves our dock, and does not get far."""
    green = clay.clay('#2f7a66', '#123a30'); cream = clay.clay('#ecdcb4', '#b89a66'); red = clay.clay('#b5402c', '#6a1c14'); fur = clay.clay('#b8622a', '#7a3c18'); rock = clay.clay('#7d7468', '#3c352e'); wood = clay.clay('#7a5230', '#4a2e18'); warm = lamp('#ffb85a', 5)
    def build():
        ball(1, (0, 0, 0), green, (1.1, 1, .72), n=48); torus(1.02, .06, (0, 0, .02), BRONZE()); cyl(.66, .5, (0, 0, .55), cream, n=48); lathe([(.95, 0), (.9, .06), (.3, .36), (0, .4)], (0, 0, 1.05), red, 48); torus(.94, .03, (0, 0, 1.05), cream)
        for i in range(12): a = i * math.tau / 12; ball(.085, (1.08 * math.cos(a), .98 * math.sin(a), .16), warm, n=14); ball(.045, (.96 * math.cos(a + .2), .96 * math.sin(a + .2), 1.0), lamp(('#ffd24a', '#ff7a5a', '#8affc0')[i % 3], 7), n=12)
        box((.05, .74, .36), (.655, 0, .82), warm, bevel=.03); cyl(.1, .5, (-.35, .3, 1.3), STEEL()); torus(.1, .02, (-.35, .3, 1.78), BRONZE()); [cyl(.16, .3, (-1.15, y, -.1), STEEL(), rot=(0, math.pi / 2, 0)) for y in (-.35, .35)]
        ball(.23, (.74, -.08, .82), fur, (.6, 1, 1)); ball(.11, (.88, -.08, .76), clay.clay('#e0b890', '#b98468'), (.6, 1.3, .8)); ball(.045, (.94, -.08, .81), DARK()); [ball(.032, (.87, -.08 + q * .09, .89), DARK(), n=12) for q in (-1, 1)]; [tube([(.92, -.08 + q * .06, .72), (.94, -.08 + q * .06, .6)], .02, cream) for q in (-1, 1)]; cyl(.13, .15, (.74, -.08, 1.0), green)
    ship = new(build); arm = Rig(new(lambda: (tube([(.76, .16, .74), (.9, .34, .86), (.92, .4, 1.08)], .055, fur, True), ball(.075, (.92, .4, 1.1), fur))), (.8, .16, .76)); inside = lit('#ffb060', (1.5, 0, .9), 22, .4); at = (1.2, .2, 0); whole = Rig(ship + [arm] + [inside[0]], (0, 0, 0))
    ball(1, (4.4, 2.6, -2.35), rock, (3.2, 3.4, 1.35), n=64); [ball(.3 + .1 * i, (3.0 + i * .5, 1.2 + i * .8, -1.15 - .05 * i), rock, (1.2, 1, .6)) for i in range(3)]
    for i in range(6): box((.24, .8, .07), (2.9 - i * .3, 1.5, -.92 + jog('w', i, .012)), wood, (0, 0, jog('v', i, .04)))
    for x in (2.9, 1.4): cyl(.05, 1.2, (x, 1.95, -1.4), wood); tube([(x, 1.95, -.4), (x, 1.95, .2)], .03, BRONZE()); ball(.08, (x, 1.95, .24), warm); lit('#ffb060', (x, 1.8, .2), 12, .2)
    bang = lit('#fff0d0', (-19, -3.4, 2.4), 9000, 1.5); star = Rig(new(lambda: (ball(1, (-19, -3.4, 2.4), lamp('#fff4dc', 30)), [tube([(-19, -3.4, 2.4), (-19, -3.4 + 2.6 * math.cos(a), 2.4 + 2.6 * math.sin(a))], .13, lamp('#ffd890', 14), tip=.05) for a in (.3, 1.2, 2.2, 3.1, 4.3, 5.4)])), (-19, -3.4, 2.4)); bits = [Rig(new(box, (.3, .24, .1), (-19, -3.4, 2.4), (green, cream, red)[i % 3]), (-19, -3.4, 2.4)) for i in range(9)]; once = []
    def pose(n):
        far = key(n, (3, 0.), (36, 1.)) ** 1.5; show([o for o in ship], n < 37); show(arm.things, n < 37); whole.set((-20 * far, -3.6 * far + .04 * math.sin(n / 2), .1 * math.sin(n / 3) + 1.6 * far), (.05 * math.sin(n / 3), .04 * math.sin(n / 4), -.1 + .12 * far)); arm.set(r=(-.5 * (n // 2 % 2), 0, 0)); inside[0].data.energy = 22 * (n < 37)
        b = (0, 1.3, 1.0, .55, .25, .1)[n - 36] if 37 <= n < 42 else 0; show(star.things, b > 0); star.set(s=max(.01, b)); bang[0].data.energy = 9000 * b
        for i, r in enumerate(bits): show(r.things, n >= 38); g = max(0, n - 37) * .16; r.set((jog('bx', i) * g, 1.6 * math.cos(i * .7) * g, 1.6 * math.sin(i * .7) * g), (i + n * .2, i * 2 + n * .15, 0))
        cam((6.2, -1.2, .75), (0, .15, .2), 34, .35)
        if not once: once.append(1); night(.5)
    return pose
def order(shot=34):
    """The paper that is to blame. It faces +x."""
    q = random.Random(4); back = clay.clay('#3c2a22', '#1c120e'); ink = clay.clay('#2a1a14', '#120a08'); wax = clay.clay('#a01c1c', '#5a0c0e'); face = (math.pi / 2, 0, math.pi / 2)
    edge = [(-.95 + i * .19, -.62 + .24 * math.sin(i * .9) + q.uniform(-.09, .09)) for i in range(11)]
    def sheet(grow, x, mat): prism([(a, b - grow) for a, b in edge] + [(.95, 1.25), (-.95, 1.25)], .02, (x, 0, 0), mat, face, .004)
    cyl(9, .3, (-.4, 0, 0), back, rot=(0, math.pi / 2, 0), n=48); sheet(.075, .0, clay.clay('#1a0e08', '#080402')); sheet(.0, .025, clay.clay('#e2cfa0', '#b08c58')); w = .055
    words('BY ORDER OF THE COURT', (w, 0, 1.02), .125, ink); box((.012, 1.5, .012), (w, 0, .9), ink, bevel=.002)
    for i, l in enumerate((1.45, 1.3, 1.5, 1.38, 1.46, .7)): z = .74 - i * .135; [box((.01, u, .03), (w, -.74 + v + u / 2, z), ink, bevel=.004) for v, u in [(k * .19, .15 * q.uniform(.7, 1.1)) for k in range(int(l / .19))]]
    cyl(.235, .06, (.05, .5, -.2), wax, rot=(0, math.pi / 2, 0)); [ball(.075, (.06, .5 + .22 * math.cos(a), -.2 + .22 * math.sin(a)), wax, (.6, 1, 1)) for a in (.4, 1.5, 2.3, 3.6, 4.6, 5.7)]; torus(.165, .016, (.115, .5, -.2), wax, (0, math.pi / 2, 0))
    box((.02, .02, .2), (.12, .5, -.2), wax); box((.02, .22, .018), (.12, .5, -.12), wax); [ball(.036, (.12, .5 + s * .1, -.19), wax, (.5, 1, .5)) for s in (-1, 1)]                                     # The court's scales.
    embers = [light(ball(.02 + .012 * q.random(), (.045, a + q.uniform(-.06, .06), b - .035 + q.uniform(-.03, .03)), lamp('#ff5a1a', 8)), 8) for a, b in edge for _ in range(3)]; under = lit('#ff5a20', (.7, 0, -1.15), 9, .3); once = []
    def pose(n):
        for i, (o, e) in enumerate(embers): o.default_value = e * max(.05, (1 - n / 80) * (.4 + .6 * random.Random(f'{i} {n // 2}').random()))
        under[0].data.energy = 9 * (1 - n / 90) * (1 + jog('u', n, .2)); cam((3.9 - n * .007, -.55 + n * .003, .12), (0, 0, .2), 42, .3, roll=.04)
        if not once: once.append(1); night(.4); glow((2.4, -2.0, 1.9), '#ffd8a8', 170, .5)
    return pose
def call(shot=35):
    """The telephone again, at home, in warm light. This time somebody picks it up."""
    skin = clay.clay('#b98468', '#8a5a44'); coat = clay.clay('#26304a', '#121828'); wood = clay.clay('#8a5a34', '#55341c'); cyl(6, .1, (0, 0, -.2), wood, n=64); hs, bulb = phone(); base = hs.at
    box((.1, 9, 5), (-2.6, 0, 1.5), clay.clay('#6a5240', '#3e2e24'))
    def hand():
        for i, (y, w) in enumerate(((1.6, .036), (1.69, .04), (1.78, .041), (1.87, .037))): tube([(-.24, y, .52), (-.12, y, .5), (-.03, y, .45), (-.025, y, .355), (-.075, y, .3)], w, skin, True); ball(w * 1.12, (-.05, y, .465), skin); ball(w, (-.075, y, .3), skin)
        ball(1, (-.27, 1.735, .5), skin, (.15, .185, .075), n=36, rot=(0, -.25, 0)); tube([(-.3, 1.6, .47), (-.26, 1.53, .4), (-.2, 1.56, .33)], .045, skin, True); ball(.045, (-.2, 1.56, .33), skin)
        tube([(-.34, 1.73, .53), (-.6, 1.68, .72), (-.9, 1.6, .95)], .092, skin, True); d = Vector((-.6, -.16, .46)).normalized(); r = d.to_track_quat('Z', 'Y').to_euler(); lathe([(.12, 0), (.15, .01), (.165, .15), (.21, 1.8)], (-.62, 1.675, .735), coat, 40, r); torus(.148, .014, (-.625, 1.674, .74), BRONZE(), r)
    h = Rig(new(hand), (-.2, 1.735, .5)); ring = heard(shot, 'phone'); up = round((max(c['from'] for c in P.MIX['sounds'] if c['file'] == 'pickup' and c['from'] < P.STARTS[shot] + 9) - P.STARTS[shot]) * P.RATE); once = []
    def pose(n):
        r = 1 if ring(n) > .3 else 0; bulb.default_value = 0 if n >= up else 22 if r or n % 8 < 4 else 2; rise = key(n, (up, 0.), (up + 12, 1.)); come = key(n, (up - 14, 1.), (up - 3, 0.))
        go = (-.55 * rise, -.1 * rise, 1.35 * rise); hs.set(add3(go, (0, jog('hy', n, .01 * r), r * (.03 if n % 2 else .008))), (jog('hs', n, .08 * r) - .3 * rise, 0, .3 * rise)); h.set(add3(go, (-1.5 * come, -.3 * come, 1.0 * come)), (-.3 * rise, 0, .3 * rise)); show(h.things, n > up - 15)
        cam((2.35 - n * .003, 2.75, .8), (-.12, 1.68, .2), 45, .45, dof=2.6, f=3.2)
        if not once: once.append(1); night(.22); glow((1.5, .5, 1.6), '#ffb878', 60, .4); glow((-1.4, 3.2, 1.6), '#ff9a50', 40, .3)
    return pose
add3 = P.add
P.SCENES = {'room': (room, 1, 0, .8), 'plan': (plan, 2, 0, .8), 'failure': (failure, 3, 0, .8), 'handset': (handset, 4, 0, .8), 'apart': (apart, 5, 0, 1), 'drift': (drift, 30, 0, 1), 'smile': (smile, 32, 0, 1), 'boat': (boat, 33, 0, .8), 'order': (order, 34, 0, .8), 'call': (call, 35, 0, .8)}
if __name__ == '__main__':
    at = next((a[5:] for a in sys.argv if a.startswith('--at=')), None)
    for name in P.ARGS[1:] or P.SCENES: P.shoot(name, [int(v) for v in at.split(',')] if at else None)
