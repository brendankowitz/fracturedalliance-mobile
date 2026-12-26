"""The trailer's stop motion: the clay models of clay.py, moved by hand, 12 poses a second, with the film camera moved between poses too.

Usage: puppets.py <media dir> <scene> ... [--at 0,12,24]     Scenes are listed at the end. A pose that is already there is kept.
Writes <media dir>/poses/<scene>/0000.webp and so on, without a sky. SPP is samples and W the width in px.
Mouths follow the recorded voices, the telephone rattles when it is heard to ring, and the gloved fingers drum when they are heard. For that
<media dir>/cut/audio must be there, which cut.mjs makes. Everything else is decided here, and comes out the same every time."""
import os, sys, json, math, random, time, wave
H = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, H)
import numpy as np
from PIL import Image, ImageFilter, ImageEnhance
import clay, cine, bpy, forge, faces, rock, lands, maprocks, finds, ships, hulls, buildings as B
from mathutils import Matrix, Vector
from forge import ball, box, lathe, tube, cyl, lamp, BRONZE, DARK, STEEL, _hex
from cine import cam, night, glow, group
from figures import FIGURES
RATE = 12; ARGS = [a for a in sys.argv[1:] if not a.startswith('--')]; MEDIA = os.path.abspath(ARGS[0]) if ARGS else '.'
SHOTS = [s for s in json.load(open(H + '/shots.json')) if 'n' in s]; MIX = json.load(open(H + '/edit/mix.json'))
STARTS = {s['n']: sum(q['d'] for q in SHOTS[:i]) for i, s in enumerate(SHOTS)}; LONG = {s['n']: s['d'] * RATE for s in SHOTS}

# ---------------------------------------------------------------- the hand
def key(n, *ks):
    """Where something is at pose n, from (pose, place) pairs. It starts and stops gently."""
    if n <= ks[0][0]: return ks[0][1]
    for (a, x), (b, y) in zip(ks, ks[1:]):
        if n <= b: k = (n - a) / (b - a); k = k * k * (3 - 2 * k); return x + (y - x) * k if not isinstance(x, tuple) else tuple(u + (v - u) * k for u, v in zip(x, y))
    return ks[-1][1]
def jog(seed, n, much=1.0): return (random.Random(f'{seed} {n}').random() - .5) * 2 * much   # A hand never puts anything back exactly where it was.
def add(*vs): return tuple(sum(c) for c in zip(*vs))
class Rig:
    """Something that is moved as one, about a point. A rig can hold other rigs."""
    def __init__(self, things, at=(0, 0, 0)):
        bpy.context.view_layer.update(); self.at = Vector(at); self.e = bpy.data.objects.new('rig', None); bpy.context.collection.objects.link(self.e); self.e.location = at; self.things = []
        for o in things:
            o = o.e if isinstance(o, Rig) else o
            if o.parent is None: o.parent = self.e; o.matrix_parent_inverse = Matrix.Translation(-self.at); self.things.append(o)
    def set(self, d=(0, 0, 0), r=(0, 0, 0), s=1): self.e.location = self.at + Vector(d); self.e.rotation_euler = r; self.e.scale = (s, s, s) if isinstance(s, (int, float)) else s
def show(things, yes):
    for o in things: o.hide_render = not yes
def new(f, *a, **k): before = set(bpy.data.objects); f(*a, **k); bpy.context.view_layer.update(); return [o for o in bpy.data.objects if o not in before]
SEEN = {}
def watch(module, name):
    """Remembers what a function builds, so that it can be moved afterwards."""
    f = getattr(module, name)
    def g(*a, **k):
        before = set(bpy.data.objects); out = f(*a, **k); SEEN.setdefault(a[0].__name__ if name == 'group' else name, []).extend(o for o in bpy.data.objects if o not in before); return out
    setattr(module, name, g)
for m, n in ((cine, 'lid'), (cine, 'kettle'), (cine, 'handset'), (cine, 'bulb'), (cine, 'phone'), (cine, 'lever'), (finds, 'group'), (lands, 'courthouse')): watch(m, n)

# ---------------------------------------------------------------- what is heard
def level(path):
    w = wave.open(path); x = np.frombuffer(w.readframes(w.getnframes()), '<i2').astype(float).reshape(-1, w.getnchannels()).mean(1); hop = w.getframerate() // RATE; x = x[:len(x) // hop * hop].reshape(-1, hop); v = np.sqrt((x * x).mean(1)); return v / (np.percentile(v, 95) or 1)
def heard(shot, file=None, who=None, late=0):
    """How loud a sound, or somebody's voice, is at each pose of a shot."""
    out = np.zeros(LONG[shot] + 1)
    cues = [(STARTS[v['shot']] + v['at'], None, 0, v['file']) for v in MIX['voices'] if v['shot'] == shot and v['file'].split('-')[1] == who] if who else [(c['from'], c['to'], c.get('skip', 0), file) for c in MIX['sounds'] if c['file'] == file]
    for a, b, skip, name in cues:
        v = level(f'{MEDIA}/cut/audio/{name}.wav')[round(skip * RATE):]; v = v[:round((b - a) * RATE)] if b else v; at = round((a - STARTS[shot]) * RATE)
        for i, x in enumerate(v):
            if 0 <= at + i < len(out): out[at + i] = max(out[at + i], x)
    return lambda n: float(out[min(len(out) - 1, max(0, n - late))])
def mouth(v): return 0 if v < .12 else .35 if v < .42 else .7 if v < .85 else 1.0     # Four mouths, taken off and put on again.

# ---------------------------------------------------------------- wool and fire
def wool(at, way, seed, every=3, life=12, size=(.05, .22), drift=.3, tint='#f3efe6'):
    """Smoke is cotton wool. Each tuft is pulled out a little further, and then taken away."""
    q = random.Random(seed); at, way = Vector(at), Vector(way); m = clay.clay(tint, '#cfc9be', wax=.35); tufts = []
    for i in range(-(-life // every)):
        parts = new(lambda: [rock.boulder((q.gauss(0, .5), q.gauss(0, .5), q.gauss(0, .4)), q.uniform(.5, .8), m, q.random() * 99, 3, .7) for _ in range(4)]); tufts.append(Rig(parts))
    def pose(n, on=lambda born: True):
        for i, t in enumerate(tufts):
            age = (n - i * every) % (len(tufts) * every); born = n - age; ok = born >= 0 and age < life and on(born); show(t.things, ok)
            if ok: k = (age + 1) / life; p = at + way * k + Vector([jog(f'{seed}{a}', born, drift * k) for a in 'xyz']); t.set(p, (jog(seed, n), jog(seed, n + 7), born), (size[0] + (size[1] - size[0]) * k) * (1.0 if k < .8 else 1.6 - k * .75))
    pose.rigs = tufts; return pose
def fire(at, way, long, wide, seed=0, light=90):
    """A flame is three clay flames, one after another."""
    at, way = Vector(at), Vector(way).normalized(); turn = Matrix.Translation(at) @ way.to_track_quat('Z', 'Y').to_matrix().to_4x4(); looks = []
    for k in range(3):
        q = random.Random(seed * 9 + k)
        def tongue(c, e, r, l, a=0, out=0):
            bend = [q.uniform(-.22, .22) * r for _ in range(2)]; pts = [(math.cos(a) * out * w + bend[0] * h * h * 2, math.sin(a) * out * w + bend[1] * h * h * 2, l * h) for h, w in ((0, .8), (.2, 1.1), (.45, 1.15), (.7, .9), (1, .55))]
            o = tube(pts, r, lamp(c, e), True)
            for p, w in zip(o.data.splines[0].points, (.8, 1.1, .95, .6, .04)): p.radius = w
        def build():
            tongue('#ffd060', 3.2, wide * .52, long * q.uniform(.9, 1.08))
            for i in range(7): a = math.tau * i / 7 + k; tongue(*(('#ff8a08', 1.5) if i % 2 else ('#ff3a04', 1.25)), wide * .34, long * q.uniform(.42, .74), a, wide * .62)
        o = new(build); [setattr(x, 'matrix_world', turn @ x.matrix_world) for x in o]; looks.append(o)
    l = new(glow, tuple(at + way * long * .3), '#ff8a3a', light, wide); r = Rig([x for o in looks for x in o] + l, at)
    def pose(n, power=1.0):
        for k, o in enumerate(looks): show(o, power > .02 and (n + seed) % 3 == k)
        l[0].data.energy = light * power * (1 + jog(seed, n, .2)); r.set(s=max(.05, power * (1 + jog(f'f{seed}', n, .07))))
    pose.rig = r; return pose

# ---------------------------------------------------------------- the faces
class Face:
    """One of the three ambassadors, on a table: eyes, lids, brows, a jaw, and whatever else of theirs can be moved."""
    def __init__(self, who):
        self.who = who; eyes, brows, jaws, shut, half = [], [], [], [], []; made = (faces.eye, faces.lids, faces.flesh)
        def eye(p, *a, **k): o = new(made[0], p, *a, **k); eyes.append((p, o[1:-1]))
        def lids(p, r, mat, s, *a):
            for keep, much in ((shut, 1), (half, .6)): faces.POSE.update(lid=much); keep.extend(new(made[1], p, r, mat, s, *a))
            faces.POSE.clear()
        def flesh(parts, mat, *a):
            if who == 'motkaj' and parts[-1][1] == (.85, 0, -.66): jaws.extend(new(made[2], [parts[-1], (.2, (.86, .2, -.68), (1, 1, .7)), (.2, (.86, -.2, -.68), (1, 1, .7))], mat, *a)); parts = parts[:-1]; jaws and ball(.3, (.72, 0, -.55), clay.clay('#2a0a0c'), (.9, 1.0, .75))
            o = new(made[2], parts, mat, *a); parts[0][0] in (.17, .18) and brows.extend(o)
        faces.eye, faces.lids, faces.flesh = eye, lids, flesh; faces.setup(who); faces.eye, faces.lids, faces.flesh = made
        things = [o for o in bpy.data.objects if o.type in ('MESH', 'CURVE')]; near = lambda p, r=.02: [o for o in things if (o.location - Vector(p)).length < r]; part = lambda n: [o for o in things if o.get('part') == n]; first = lambda o: Vector(o.data.splines[0].points[0].co[:3]) if o.type == 'CURVE' else Vector((9, 9, 9))
        self.shut, self.half = shut, half; self.eyes = [Rig(o, p) for p, o in eyes]; self.irises = [x for _, o in eyes for x in o]; self.brows = [Rig([o], (.8, 0, .4)) for o in brows]; self.bits = {}; self.mouth = None
        if who == 'kryll':
            [bpy.data.objects.remove(o) for o in near((.92, 0, -.56))]; things = [o for o in bpy.data.objects if o.type in ('MESH', 'CURVE') and o not in shut + half]; self.mouth = Rig(new(lambda: ball(.2, (.86, 0, -.56), clay.clay('#1c0408'), (.8, 1.1, .5))), (.86, 0, -.47)); m = faces.hide('#a81f34', '#2e0710'); self.jaw = Rig(new(lambda: (made[2]([(.24, (.78, 0, -.8), (1, 1.3, .55)), (.17, (.8, .2, -.76), (1, 1, .6)), (.17, (.8, -.2, -.76), (1, 1, .6))], m), [lathe([(.035, 0), (.03, .05), (0, .1)], (.93, y, -.72), clay.clay('#e9dcc2'), 10) for y in (-.16, -.06, .06, .16)])), (.4, 0, -.6))
            for s in (-1, 1): self.bits[f'claw{s}'] = Rig([o for o in things if abs(first(o).z + .36) < .01 and first(o).y * s > 0], (.75, s * .3, -.36)); self.bits[f'feeler{s}'] = Rig(part('feeler1' if s < 0 else 'feeler2'), (.35, s * .45, .8))
        if who == 'motkaj': self.jaw = Rig(jaws, (.45, 0, -.5)); self.bits['hat'] = Rig(part('hat'), (-.1, 0, .85)); self.bits['monocle'] = Rig(part('monocle'), (.9, -.6, .15))
        if who == 'brakkat': [bpy.data.objects.remove(o) for o in near((.98, 0, -.58))]; things = [o for o in bpy.data.objects if o.type in ('MESH', 'CURVE') and o not in shut + half]; self.mouth = Rig(new(lambda: ball(.27, (.93, 0, -.57), clay.clay('#0d0812'), (.55, 1, .16))), (.93, 0, -.57)); self.jaw = Rig(near((.35, 0, -.62)) + [o for s in (-1, 1) for o in near((1.0, s * .2, -.72))], (.1, 0, -.5)); self.lamps = lamp('#ff9a14', 1.8); self.crest = [m for k, m in forge._mats.items() if k[:2] == ('clay', '#0fae9c')]
        free = [o for o in bpy.data.objects if o.parent is None and o.type in ('MESH', 'CURVE', 'EMPTY')]; body = [o for o in free if o.get('part') in ('body', 'collar') or (o.type != 'EMPTY' and 'part' not in o and o not in shut + half and o not in things)]; body += [o for o in free if o.type != 'EMPTY' and 'part' not in o and o in things]
        self.collar = Rig([o for o in body if o.get('part') == 'collar'], (0, 0, -1.36)); self.body = Rig([o for o in body if o.get('part') != 'collar'], (0, 0, -3)); self.head = Rig([o for o in free if o not in body and o.name != 'handle'], (-.1, 0, -1.0)); self.all = Rig([self.collar, self.body, self.head], (0, 0, -3))
    def pose(self, n, talk=0, look=(0, 0), turn=0, nod=0, tilt=0, brow=0, rise=0, lean=0, blinks=(), step=1):
        k = n // step; m = mouth(talk); lid = next((('half', 'shut', 'half')[n - b] for b in blinks if 0 <= n - b < 3), None)
        show(self.shut, lid == 'shut'); show(self.half, lid == 'half'); show(self.irises, lid != 'shut')
        for e in self.eyes: e.set((-.035 if lid else 0, 0, 0), (0, -look[1], look[0]))
        for s, b in zip((-1, 1), self.brows): b.set((0, 0, brow * .1), (s * -brow * .12 + jog(f'b{s}', k, .01), 0, 0))
        breath = .012 * math.sin(n / 6); self.all.set((lean, 0, rise)); self.body.set(s=(1, 1, 1 + breath)); self.collar.set((0, 0, breath * 1.6), (jog('c', k, .012), 0, jog('cz', k, .015)))
        self.head.set((lean * .12, jog('hy', k, .008), breath * 1.8 + m * .012), (tilt + jog('hx', k, .009), nod - m * .035 + jog('hn', k, .008), turn + jog('ht', k, .009)))
        if self.who == 'kryll':
            self.jaw.set((0, 0, -.13 * m), (0, .16 * m, 0)); self.mouth.set(s=(1, 1 + .15 * (m == .35), .3 + 1.5 * m))
            for s in (-1, 1): self.bits[f'claw{s}'].set(r=(s * (.04 + .3 * m + jog(f'cl{s}', k, .05)), -.12 * m, 0)); a = .1 * math.sin(n / 5 + s) + (.22 if (n + 9 * s) % 23 < 2 else 0); self.bits[f'feeler{s}'].set(r=(s * -a, .1 * math.sin(n / 7 + 2 * s), 0))
        elif self.who == 'motkaj': self.jaw.set((0, 0, -.12 * m), (0, .34 * m, 0))
        else: self.jaw.set((0, 0, -.1 * m), (0, .1 * m, 0)); self.mouth.set((0, 0, -.03 * m), s=(1, 1 - .25 * m, 1 + 2.4 * m))

# ---------------------------------------------------------------- the scenes. Each builds a set, and returns what moves it to pose n.
def vex(shot=11):
    f = Face('kryll'); talk = heard(shot, who='vex'); eye, to = Vector((6.4, 1.7, -1.3)), Vector((0, 0, .2)); fwd = (to - eye).normalized(); right = fwd.cross(Vector((0, 0, 1))).normalized(); up = right.cross(fwd)
    # The gavel comes in from the side of the picture, held by nobody. It falls when it is heard to.
    wood = clay.clay('#6a3a20', '#3a1c0e'); g = new(lambda: (cyl(.17, .46, (0, 0, -.23), wood), [forge.torus(.172, .02, (0, 0, z), BRONZE()) for z in (-.13, .13)], tube([(.1, 0, 0), (1.9, 0, .03)], .045, wood))); block = new(lambda: cyl(.3, .1, (0, 0, -.34), wood)); arm = Rig(g, (1.9, 0, 0)); whole = Rig([arm, *block])
    whole.e.matrix_world = Matrix.Translation(eye + fwd * 4.4 + right * 1.12 - up * .5) @ Matrix((right, fwd, up)).transposed().to_4x4()
    hits = [round((c['from'] - STARTS[shot]) * RATE) for c in MIX['sounds'] if c['file'] == 'gavel']
    def pose(n):
        a = max([key(n, (h - 7, .06), (h - 3, .5), (h - 1, .55)) if n < h else (0, .13, .03, .06)[min(3, n - h)] for h in hits if n < h + 6] or [.06], key=lambda v: v) if any(h - 7 <= n < h + 6 for h in hits) else .06
        if n in hits: a = 0
        arm.set(r=(jog('g', n, .01), a, 0)); shock = next((((.10, -.05, .02)[n - h]) for h in hits if 0 <= n - h < 3), 0)
        f.pose(n, talk(n), look=key(n, (0, (0, .3)), (14, (0, .3)), (17, (.18, -.08)), (60, (.18, -.08)), (62, (-.25, 0)), (70, (-.25, 0)), (72, (.2, -.1))), turn=key(n, (0, -.5), (10, .12), (14, .05), (38, .05), (43, .28), (66, .22), (71, -.02), (96, .1)), nod=key(n, (0, -.25), (10, .1), (14, 0), (78, 0), (84, .12), (108, .16)) + shock, tilt=key(n, (40, 0), (45, .1), (66, .08), (71, -.12), (90, -.1), (96, .05)), brow=key(n, (0, 0), (30, 0), (33, 1), (44, .8), (50, -.3), (74, -.3), (78, 1), (108, .6)) , rise=key(n, (0, -2.4), (6, .16), (9, -.05), (11, 0)) + shock * .5, lean=key(n, (60, 0), (100, .7)), blinks=(26, 58, 90))
        cam(tuple(eye.lerp(Vector((5.7, 1.25, -1.15)), key(n, (10, 0.), (108, 1.)))), tuple(to + Vector((0, 0, key(n, (0, 0.), (108, .06))))), 44, .35)
    return pose
def odo(shot=12):
    f = Face('motkaj'); talk = heard(shot, who='odo'); fleet = [Rig(new(group, ships.raider, (-3.6 - i * .7, 0, 1.25 - .55 * i + 1.0 * (i == 1)), math.pi / 2, (0, .2), .95), (-3.6 - i * .7, 0, 1.25 - .55 * i)) for i in range(3)] if shot == 12 else []
    def pose(n):
        for i, r in enumerate(fleet): r.set((0, -6.5 + max(0, n - 14 - i * 6) * .34, .15 * math.sin(n / 3 + i)), (.12 * math.sin(n / 4 + i), 0, 0))
        if shot == 12:
            f.pose(n, talk(n), look=key(n, (0, (0, 0)), (15, (0, 0)), (17, (.45, -.1)), (26, (.45, -.1)), (28, (0, .05)), (44, (0, .05)), (46, (-.5, .25)), (60, (-.5, .25)), (63, (.1, 0))), turn=key(n, (0, 0), (15, .02), (20, .2), (28, 0), (44, 0), (50, -.24), (64, -.18)), nod=key(n, (0, .05), (10, -.02), (30, .05), (44, -.08), (60, .02)), tilt=key(n, (8, 0), (13, .07), (28, -.06), (46, .1), (64, 0)), brow=key(n, (0, 0), (2, 1.4), (14, 1.1), (20, .2), (28, 1.2), (44, 0), (50, 1)), blinks=(12, 31, 57))
            f.bits['hat'].set(r=(key(n, (0, 0), (3, -.06), (5, .1), (24, .08), (27, -.05), (29, 0)), 0, 0)); f.bits['monocle'].set((0, 0, key(n, (20, 0), (22, .02), (24, -.13), (36, -.1), (39, .03), (41, 0))), (key(n, (20, 0), (24, -.2), (26, -.1), (36, -.14), (41, 0)), 0, 0))
            cam((6.4, -2.0 + n * .008, .2), (0, key(n, (0, 0.), (72, .06)), .1), key(n, (0, 42.), (72, 46.)), .25)
        else:
            f.pose(n, talk(n), look=(key(n, (0, .3), (20, .3), (22, -.02)), 0), turn=key(n, (0, .25), (20, .22), (25, -.03)), nod=key(n, (20, .05), (26, -.05), (44, .08)), tilt=key(n, (22, 0), (30, .1)), brow=key(n, (18, 0), (21, 1.3)), blinks=(19, 41)); f.bits['hat'].set(r=(key(n, (20, 0), (23, .08), (26, 0)), 0, 0)); cam((6.0, -.6, .1), (0, 0, .1), 60, .25)
    return pose
def elder(shot=13):
    f = Face('brakkat'); talk = heard(shot, who='elder'); eyes = f.lamps.node_tree.nodes['Principled BSDF'].inputs['Emission Strength']; crest = [m.node_tree.nodes['Principled BSDF'].inputs['Emission Strength'] for m in f.crest]
    def pose(n):
        two = shot == 20; on = 1 if two else key(n, (6, 0.), (8, .5), (9, .1), (11, .1), (14, 1.0)); eyes.default_value = 2.4 * on * (1 + jog('e', n // 2, .08))
        for c in crest: c.default_value = .1 + (.7 * key(n, (0, 0.), (10, 1.), (24, .3), (40, .9)) if not two else .4)
        f.pose(n, talk(n), look=(0, 0), turn=key(n, (0, -.2), (14, 0), (36, 0), (48, .1)) if not two else -.12, nod=key(n, (0, .24), (13, .02), (32, 0), (40, .07), (60, .1)), tilt=key(n, (30, 0), (38, -.05)), brow=0, blinks=(34,) if not two else (30,), step=2)
        cam((6.4, 1.9 - n * .006, -.9), (0, 0, .2), key(n, (0, 44.), (60, 50.)), .2 if not two else .3)
    return pose

def desk():
    """The engine desk, with nothing left on it but the telephone."""
    cine.desk(); keep = SEEN['phone']; [bpy.data.objects.remove(o) for o in SEEN['lever'] + SEEN['kettle'] + [o for o in bpy.data.objects if o.type == 'MESH' and o.location.xy.length < .001 and o.location.z > -.1 and o not in SEEN['kettle'] + keep]]
def cup(at):
    """Coffee, for one."""
    x, y, z = at; m = clay.clay('#e6d8ba', '#bba985')
    def make():
        lathe([(0, .02), (.1, .02), (.13, .05), (.155, .13), (.165, .27), (.15, .27), (.14, .14), (.1, .06), (0, .05)], at, m, 40, sharp=60); cyl(.148, .012, (x, y, z + .225), clay.clay('#2a1208', '#160803', shine=.8)); torus_(.158, .009, (x, y, z + .27), BRONZE())
        tube([(x + .1, y - .1, z + .22), (x + .17, y - .19, z + .21), (x + .17, y - .19, z + .1), (x + .09, y - .09, z + .08)], .022, m, True)
    return new(make)
def torus_(*a): forge.torus(*a)
class Hand:
    """A right hand in a leather glove, and a sleeve. Whose it is, is not to be known. It points to -x, and lies at the wrist."""
    def __init__(self):
        m = clay.clay('#7a4a2c', '#4a2a18', shine=.35); coat = clay.clay('#39465e', '#232c3d'); self.fingers = []
        palm = new(lambda: [ball(.13, (-.13, 0, .0), m, (1.25, 1.05, .5)), ball(.1, (-.02, 0, .0), m, (1.2, 1.0, .62))]); arm = new(lambda: [tube([(0, 0, .0), (.2, 0, .02)], .088, m), tube([(.14, 0, .02), (.6, -.03, .06), (1.9, -.12, .24)], .125, coat), forge.torus(.098, .016, (.12, 0, .01), BRONZE(), (0, math.pi / 2, 0))])
        for i, (y, long) in enumerate(((-.105, .17), (-.037, .21), (.035, .22), (.103, .18))):
            k = (-.235 + .02 * abs(i - 1.5), y, .015); mid = add(k, (-long * .55, 0, .035)); tip = add(k, (-long, 0, -.045)); r = Rig(new(lambda: [tube([k, mid], .038, m), ball(.041, mid, m), tube([mid, tip], .034, m), ball(.036, tip, m), ball(.043, k, m)]), k); self.fingers.append(r)
        t = (-.08, .11, -.005); self.thumb = Rig(new(lambda: [tube([t, add(t, (-.1, .07, .0))], .042, m), ball(.043, add(t, (-.1, .07, 0)), m), tube([add(t, (-.1, .07, 0)), add(t, (-.19, .06, -.02))], .037, m), ball(.038, add(t, (-.19, .06, -.02)), m)]), t); self.rig = Rig(palm + arm + self.fingers + [self.thumb])
    def __call__(self, n, at, turn=0, tilt=0, grip=0, up=(0, 0, 0, 0)):
        self.rig.set(at, (0, tilt, turn + jog('hand', n // 2, .008)))
        for i, f in enumerate(self.fingers): f.set(r=(0, up[i] * .8 - grip * .75, (i - 1.5) * -.05 * (1 - grip)))
        self.thumb.set(r=(0, 0, .25 * grip))
def drums(shot):
    """Which fingers are up. Each roll in the sound is four fingers, the little one first."""
    rolls = [round((c['from'] - STARTS[shot]) * RATE) for c in MIX['sounds'] if c['file'] == 'fingers']
    def up(n):
        for a in rolls:
            if a - 3 <= n < a + 4: return tuple(0 if n >= a + i else min(1, .5 + .25 * (n - a + 3)) for i in range(4))
        return (0, 0, 0, 0)
    return up
def lamps(shot, n, rows=None):
    lit = [lamp('#ffb84a', 5), lamp('#ff4a2a', 5), lamp('#ffe2a0', .25)]
    for i, o in enumerate(rows): o.material_slots[0].material = lit[2 if random.Random(f'{i} {(n + i * 3) // 9}').random() < .34 else 0 if i % 4 else 1]
def telephone(shot):
    """The same desk three times: a cup and a hand that waits, a hand that does not answer, and the cup thirty-one years later."""
    first, last = shot == 1, shot == 29; desk(); hs = Rig(SEEN['handset'], (-.1, 1.75, .2)); base = Rig([o for o in SEEN['phone'] if o not in SEEN['handset'] and o.type != 'LIGHT'], (-.1, 1.75, -.1)); light = next(o for o in SEEN['bulb'] if o.type == 'LIGHT'); bulb = lamp('#ff2a1a', 30).node_tree.nodes['Principled BSDF'].inputs['Emission Strength']; ring = heard(shot, 'phone'); once = []; up = round((146.3 - STARTS[29]) * RATE)
    where = (.1, 1.02, -.1); mug = Rig(cup(where), where); steam = None if last else wool(add(where, (0, 0, .32)), (-.05, -.1, .62), 'c', 3, 12, (.018, .075), .06); hand = None if last else Hand(); drum = drums(shot); rest = (.62, 1.36, -.045)
    rows = [o for o in bpy.data.objects if o.type == 'MESH' and abs(o.location.x + 2.43) < .01]
    for o in rows: o.material_slots[0].link = 'OBJECT'
    def pose(n):
        r = 1 if ring(n) > .3 else 0; gone = last and n >= up; on = 0 if gone else (1 if (n // 4) % 2 == 0 or r else .12); bulb.default_value = 26 * on; light.data.energy = 1.4 * on; rise = key(n, (up - 1, 0.), (up + 3, .12), (up + 14, 1.7)) if last else 0
        hs.set((rise * -.25, jog('hy', n, .012 * r), rise + (r * (.035 if n % 2 else .008))), (jog('hs', n, .09 * r) + rise * .5, 0, jog('hz', n, .06 * r) + rise * .3)); base.set((0, 0, 0), (jog('bx', n, .02 * r), 0, jog('bz', n, .03 * r))); last or lamps(shot, n, rows)
        if first: hand(n, rest, .1, 0, 0, drum(n)); steam(n)
        elif not last:
            # It reaches for the telephone. It thinks about it. It has some coffee.
            grab = (.36, 1.02, .05); away = key(n, (64, (0., 0., 0.)), (69, (.03, 0., .14)), (82, (1.5, -.55, .75)))
            at = key(n, (26, rest), (37, (.3, 1.74, .5)), (50, (.3, 1.74, .5)), (60, grab)); hand(n, add(at, away, (0, 0, jog('w', n, .006) if 37 <= n < 50 else 0)), key(n, (26, .1), (37, -.5), (50, -.5), (60, -.1)), key(n, (26, 0.), (37, .3), (50, .3), (60, .04)), key(n, (26, 0.), (37, .1), (40, .1), (49, .45), (55, .1), (63, .8)), drum(n)); mug.set(away, (0, key(n, (69, 0.), (82, .18)), 0)); steam(n, lambda b: b < 58)
        if first: cam((key(n, (0, 3.1), (60, 2.55)), key(n, (0, 2.5), (60, 2.3)), key(n, (0, .85), (60, .72))), (-.05, 1.35, .13), 46, .35, dof=key(n, (0, 3.2), (60, 2.7)), f=2.4)
        elif last: cam((key(n, (0, 2.1), (72, 2.4)), 2.8, .8), (-.05, 1.5, .1), 45, .8, dof=2.5, f=2.8)
        else: cam((key(n, (0, 2.6), (84, 2.35)), key(n, (0, 3.0), (84, 2.9)), .95), (0, 1.42, .16), 40, .35, dof=2.9, f=2.8)
        if not once: once.append(1); night(.1); glow((1.2, .6, 1.4), '#ffb070', 34, .3); last or (glow((-.9, .5, 1.5), '#8fb4ff', 30, .35), glow((1.9, 2.6, 1.3), '#ffb070', 16, .3))
    return pose

def concord(shot=2):
    maprocks.concord(); world = Rig([o for o in bpy.data.objects if o.type == 'MESH']); boats = [Rig(new(group, ships.scout, (0, 0, 0), 0, k=.3), (0, 0, 0)) for _ in range(3)]
    def pose(n):
        world.set((0, 0, .05 * math.sin(n / 9)), (jog('w', n, .002), 0, -.22 + n * .006))
        for i, b in enumerate(boats): a = -1.9 + i * 1.5 + n * .022 * (1 + .2 * i); b.set((3.1 * math.cos(a), 3.1 * math.sin(a), .55 + .25 * i + .06 * math.sin(n / 4 + i)), (.1, 0, a - math.pi / 2))
        cam((3.9, -8.2, key(n, (0, 4.6), (72, 1.2))), (0, 0, key(n, (0, -.2), (72, -1.1))), key(n, (0, 46.), (72, 40.)), .35)
    return pose
def engines(shot=3):
    maprocks.concord(); bells, fires, smoke = [], [], []; order = [1, 5, 2, 0, 6, 3, 4]
    for i in range(7):
        a = -1.05 + (i - 3) * .42; r = 1.75; p = (r * math.cos(a), r * math.sin(a), -2.3 - .12 * (i % 2)); b = new(group, ships.bell, p, 0, k=1.05); f = fire(p, (0, 0, -1), 2.1 if i != 4 else 3.0, .24 if i != 4 else .33, i, 60); bells.append(Rig(b + [f.rig], add(p, (0, 0, .6)))); fires.append(f)
        if i % 2 == 0: smoke.append((i, wool(add(p, (0, 0, -1.7)), (0, 0, -1.3), f'e{i}', 4, 12, (.12, .4), .5)))
    everything = Rig([o for o in bpy.data.objects if o.parent is None and o.type in ('MESH', 'EMPTY') and o not in [t.e for _, w in smoke for t in w.rigs]]); once = []
    def pose(n):
        lit = {i: 3 + 6 * order.index(i) for i in range(7)}
        for i, f in enumerate(fires): t = lit[i]; f(n, key(n, (t - 1, 0.), (t, .35), (t + 1, 1.25), (t + 3, .95)) * (1 if i != 4 else key(n, (50, 1.), (64, 1.3)))); bells[i].set(r=(jog(f'r{i}', n, .015), jog(f's{i}', n, .015) - (key(n, (52, 0.), (60, .16)) if i == 4 else 0), 0))
        for i, w in smoke: w(n, lambda b, i=i: b > lit[i] + 1)
        go = sum(n > t for t in lit.values()) / 7; everything.set((jog('x', n, .025 * go), 0, jog('z', n, .025 * go) + key(n, (44, 0.), (72, .5))), (jog('t', n, .006 * go), 0, 0))
        cam((4.4, -8.6, -3.4), (0, 0, -2.15), key(n, (0, 36.), (72, 29.)), .3, roll=.05)
        if not once: once.append(1); night(.5)
    return pose
def gone(shot=5):
    maprocks.core(); core = Rig([o for o in bpy.data.objects if o.type == 'MESH']); drift = [Rig(new(group, getattr(maprocks, f'rock{k}'), p, k, k=s), p) for k, p, s in ((1, (2, -3.6, 1.6), .8), (2, (-1, 4.2, 1.9), 1.0), (5, (1.5, 3.6, -2), .9), (4, (2, -4.4, -1.6), .8), (6, (-3, -5, 2.6), .7))]; once = []
    def pose(n):
        k = n // 2; core.set((0, 0, 0), (0, 0, k * .012))
        for i, d in enumerate(drift): a = (1.6, -1, 1.3, -1.5, .8)[i]; d.set((0, k * .025 * (1 if d.at.y > 0 else -1), k * .008 * a), (k * .02 * a, k * .014, k * .018 * a))
        cam((9.6 + n * .01, -1, 1.2), (0, 0, .1), 34, .1)
        if not once: once.append(1); night(.6)
    return pose

def fee(shot=6):
    ship = Rig(new(group, ships.scout, (0, 0, 0))); rocks = [Rig(new(group, getattr(maprocks, m), p, t, k=k), p) for m, p, t, k in (('rock3', (7, 7.2, -.2), 1, 1.6), ('rock1', (6, .2, 1.9), 2, .7), ('rock5', (5, 2.6, -2.2), 2, .8), ('rock4', (9, 3, 3.2), 2, .8), ('rock1', (1.2, -.3, .75), 4, .2))]; smoke = wool((0, 0, 0), (1.3, .25, .08), 'f', 2, 10, (.025, .1), .14); past = {}
    def where(n): return (key(n, (0, 1.9), (18, .5), (34, .2), (48, -1.4)), key(n, (0, 1.3), (18, .25), (48, -.1)), .15 * math.sin(n / 4) + key(n, (14, 0.), (20, -.16), (30, .05)))
    def pose(n):
        ship.set(where(n), (.35 * math.sin(n / 4), .16 * math.cos(n / 4), key(n, (0, .45), (20, .1), (40, -.05)))); x, y, z = where(n); smoke_at = Vector((x + .42, y + .05, z + .15))
        for t in smoke.rigs: t.at = smoke_at * 0
        smoke(n)
        for t in smoke.rigs: past.setdefault(id(t), None)
        for i, t in enumerate(smoke.rigs): age = (n - i * 2) % (len(smoke.rigs) * 2); born = n - age; b = where(max(0, born)); t.e.location = Vector((b[0] + .42 + .05 * age, b[1] + .05 + jog(f'y{i}', born, .02 * age), b[2] + .15 + jog(f'z{i}', born, .012 * age)))
        for i, r in enumerate(rocks): r.set((0, 0, .1 * math.sin(n / 9 + i)) if i < 4 else (n * .03, -n * .006, -.004 * n), (n * .012 * (-1) ** i, n * .01, n * .02))
        cam((-1.9, -1.5, .35), (.7 - n * .012, .7, .1), 31, .45)
    return pose
class Colony:
    """Anvil, and the town on it. Every building stands on its own, and can be nudged."""
    def __init__(self, burn=False):
        self.town, self.guns = [], []; put = cine.put
        def mine(make, i, j, top, k=1):
            x, y = rock.CELL(i, j); pairs = {B.turret: (B.turret_base, B.turret_head), B.popgun: (B.popgun_base, B.popgun_head)}.get(make, (make,)); rigs = [Rig(new(group, m, (x, y, 0), 0, k=k), (x, y, 0)) for m in pairs]; self.town.append(rigs[0]); self.guns.extend(rigs[1:])
        self.top, *_ = rock.land(*rock.ROCKS['home']); self.mouths = rock.thrusters() if burn else []; cine.put = mine; cine.colony(self.top); cine.put = put; self.fires = [fire(p, (0, 0, -1), 3.0, r * .9, i) for i, (p, r) in enumerate(self.mouths)]
        self.all = Rig([o for o in bpy.data.objects if o.parent is None and o.type in ('MESH', 'CURVE', 'EMPTY')] + [o for o in bpy.data.objects if o.type == 'LIGHT' and o.parent is None and o.data.type == 'POINT'])
    def bop(self, n, much=.03):
        for i, r in enumerate(self.town): k = much * (1 if (n // 3 + i) % 2 else -1) * (1 if n % 3 else .4); r.set(s=(1 - k / 2, 1 - k / 2, 1 + k), r=(0, 0, jog(f't{i}', n // 3, .012)))
    def aim(self, f):
        for i, g in enumerate(self.guns): g.set(r=(0, 0, f(i, g.at)))
def anvil(shot=7):
    c = Colony(True); smoke = [wool(add(p, (0, 0, -2.6)), (0, 0, -2.4), f'a{i}', 4, 12, (.2, .7), .8) for i, (p, r) in enumerate(c.mouths)]; off = 36
    def pose(n):
        c.bop(n); c.aim(lambda i, at: -.9 + .8 * math.sin(n / 8 + i * 2)); on = n < off; [f(n, (1 if n < off - 4 else .5 + .5 * (n % 2)) if on else 0) for f in c.fires]; [w(n, lambda b: 1 < b < off + 3) for w in smoke]
        c.all.set((key(n, (0, -3.6), (18, .25), (22, 0.)), 0, key(n, (0, -2.6), (18, .15), (24, 0.), (off, .05), (off + 4, -.35), (off + 7, -.15)) + jog('v', n, .03 * on)), (jog('j', n, .006 * on), key(n, (0, .16), (18, -.03), (24, 0.), (off, 0.), (off + 3, .03), (off + 7, 0.)), key(n, (0, -.7), (24, -.08), (48, 0.)))); cam((10, -13.5, 3.4), (0, .3, -2.0), 36, .3)
    return pose
def surface(shot=9):
    c = Colony(); x, y = rock.CELL(4, 3); steam = wool((x - .2, y + .2, .85), (.1, 0, .75), 's', 4, 16, (.05, .17), .12); ship = Rig(new(group, ships.hauler, (0, 0, 0), 0, k=1.25)); a, b = Vector((-5.4, -.2, 2.3)), Vector((.9, 5.0, 2.1)); turn = math.atan2((b - a).y, (b - a).x) + math.pi
    def pose(n):
        c.bop(n); c.aim(lambda i, at: -.8 + (-1) ** i * key(n % 48, (0, -.5), (8, .35), (18, .35), (24, -.3), (34, -.3), (40, .6), (48, .6))); steam(n); ship.set(a.lerp(b, (n + 1) / 48) + Vector((0, 0, .06 * math.sin(n / 3))), (.05 * math.sin(n / 5), 0, turn)); e = key(n, (0, 0.), (48, 1.)); cam((3.9 - .5 * e, -3.5 - .35 * e, 1.0 - .12 * e), (-.5, .5, .4), 26, .45, dof=4.6, f=2.8)
    return pose
def raider(shot=10):
    c = Colony(); at = (1.3, -1.6, 2.1); r = Rig(new(group, ships.raider, at, 2.3, (.1, .12), 1.5), at); flash = new(glow, (2.2, -2.6, 1.7), '#ffffff', 60, .1)[0]; snap = round((48.3 - STARTS[10]) * RATE)
    def pose(n):
        d = key(n, (0, (-3.4, 2.6, 2.6)), (9, (.12, -.1, -.22)), (12, (0, 0, 0)), (snap - 3, (0, 0, 0)), (snap, (-.1, .1, -.3)), (snap + 4, (-.1, .1, -.25)), (snap + 8, (.1, 0, .12)), (snap + 11, (0, 0, .05)), (37, (0, 0, .05)), (52, (4.5, -.6, 3.6))); r.set(add(d, (0, 0, .05 * math.sin(n / 2))), (.1 * math.sin(n / 3) + key(n, (35, 0.), (43, -.5)), key(n, (snap - 4, 0.), (snap, .28), (snap + 6, .2), (snap + 10, 0.)), key(n, (0, -.4), (10, 0.), (35, 0.), (45, -1.4))))
        flash.data.energy = 900 if snap <= n < snap + 2 else 40; p = Vector(at) + Vector(d); c.bop(n, .03 if n < snap or n > snap + 8 else .07); c.aim(lambda i, g: math.atan2(p.y - g.y, p.x - g.x) + jog(f'g{i}', n, .04) if n > 6 + i * 2 else -.9); cam((5.6, -5.2, .9), (.2, -.2, 1.35), 30, .5)
    return pose

def ferry(shot=14):
    finds.setup('find-ferry'); boat = Rig([o for o in SEEN['boat'] if o.type != 'LIGHT'], (-1.25, .2, .5)); bulbs = [lamp(c, 5).node_tree.nodes['Principled BSDF'].inputs['Emission Strength'] for c in ('#ffd24a', '#ff8a5a', '#8affc0')]; smoke = wool((-1.2, -.6, 2.8), (.1, -.5, .9), 'fe', 3, 12, (.07, .22), .12); once = []
    def pose(n):
        boat.set((0, 0, .03 * math.sin(n / 3)), (.012 * math.sin(n / 4), .035 * math.sin(n / 3), 0)); smoke(n + 12)
        for i, b in enumerate(bulbs): b.default_value = 8 if (n // 3) % 3 == i else 1.2
        cam((7.4, -.9 + n * .02, .55), (0, 0, 1.2), 32 + n * .1, .3)
        if not once: once.append(1); night(.5)
    return pose
def playground(shot=14):
    finds.setup('find-playground'); bpy.context.view_layer.update(); things = [o for o in bpy.data.objects if o.type in ('MESH', 'CURVE')]; tops = [Vector(o.data.splines[0].points[0].co[:3]) for o in things if o.type == 'CURVE' and abs(o.data.bevel_depth - .012) < 1e-4 and abs(o.data.splines[0].points[0].co.x + 1.5) < .01]; o = min(tops, key=lambda p: p.y); y = 2.55 - .45; ropes = [t for t in things if t.type == 'CURVE' and abs(t.data.bevel_depth - .012) < 1e-4 and abs(t.data.splines[0].points[0].co.y - y) < .2 and abs(t.data.splines[0].points[0].co.x + 1.5) < .01]
    seat = [t for t in things if t.type == 'MESH' and abs(t.location.y - y) < .02 and abs(t.location.x - (-1.5 + 1.55 * math.sin(.95))) < .05]; swing = Rig(ropes + seat, (-1.5, y, o.z)); mid = [t for t in things if (t.type == 'MESH' and math.hypot(t.location.x - 1.35, t.location.y - 1.75) < .6) or (t.type == 'CURVE' and math.hypot(t.data.splines[0].points[0].co.x - 1.35, t.data.splines[0].points[0].co.y - 1.75) < .3)]; wheel = Rig(mid, (1.35, 1.75, 0)); once = []
    def pose(n):
        swing.set(r=(0, .95 - .75 * math.cos(n / 3.2), 0)); wheel.set(r=(0, 0, n * .035)); cam((6.6, 1.1 - n * .02, .5), (0, 0, .75), 32 + n * .1, .2)
        if not once: once.append(1); night(.55)
    return pose
def ruin(shot=14):
    finds.setup('find-ruin'); lights = [m.node_tree.nodes['Principled BSDF'].inputs['Emission Strength'] for k, m in forge._mats.items() if k[0] == 'lamp']; was = [l.default_value for l in lights]; hub = lambda o: (o.location if o.type == 'MESH' else Vector(o.data.splines[0].points[0].co[:3])); things = [o for o in bpy.data.objects if o.type in ('MESH', 'CURVE')]; w = [o for o in things if (hub(o).xy - Vector((2.05, -.75))).length < .01]; wheel = Rig(w, hub(w[0])); once = []
    def pose(n):
        for l, v in zip(lights, was): l.default_value = v * (.25 if n in (4, 5, 7, 14) else 1)
        wheel.set(r=(0, 0, .06 * math.sin(n / 2))); cam((6.4, -1.1 + n * .02, .55), (0, 0, .85), 32 + n * .1, .2)
        if not once: once.append(1); night(.5)
    return pose

def contempt(shot=16):
    hulls.contempt(); eyes = [m.node_tree.nodes['Principled BSDF'].inputs['Emission Strength'] for k, m in forge._mats.items() if k[0] == 'lamp']; was = [e.default_value for e in eyes]; ship = Rig([o for o in bpy.data.objects if o.type in ('MESH', 'CURVE')]); red = new(glow, (3.4, .4, -1.6), '#ff5a3a', 90, .5)[0]
    def pose(n):
        x = key(n, (-8, -8.2), (44, -.6), (72, 3.6)); ship.set((x, .1, key(n, (0, .5), (44, .1), (72, .45)) + .03 * math.sin(n / 4)), (.05 * math.sin(n / 9) + jog('s', n, .004), key(n, (0, .1), (50, .02), (72, -.1)), 0)); on = key(n, (4, 0.), (6, 1.), (7, .2), (9, 1.)); [setattr(e, 'default_value', w * on * (1.25 if (n // 4) % 2 else .85)) for e, w in zip(eyes, was)]
        red.data.energy = 90 * key(n, (10, .1), (40, 1.)); cam((4.0, -1.5, -.85), (key(n, (0, -3.), (44, -.6), (72, 1.8)), key(n, (0, 0.), (72, -.1)), key(n, (0, .1), (72, .3))), 30, .8, roll=jog('c', n, .004))
    return pose
def bastion(shot=17):
    big = Rig(new(ships.bastion)); wing = [Rig(new(group, ships.fighter, p), p) for p in ((-.2, 1.9, .5), (-.5, -1.45, -.1))]; shots = [Rig(new(lambda p=p: (ball(.06, p, lamp('#fff0c0', 9)), [lathe([(.045, 0), (.035, .08), (0, .2 + .09 * (i % 2))], p, lamp('#ffc04a' if i % 2 else '#ff6a14', 3), 8, Vector((-.5, math.cos(i * .9), math.sin(i * .9))).to_track_quat('Z', 'Y').to_euler()) for i in range(7)])), p) for p in ((-1.4, .05, .72), (-.78, .05, .72), (-.35, -.64, .5), (.1, -.66, .5))]
    def pose(n):
        big.set((key(n, (0, 1.2), (36, -.1)) + (.05 if n % 9 < 2 and n > 6 else 0), 0, .03 * math.sin(n / 4)), (.03 * math.sin(n / 7), 0, 0))
        for i, w in enumerate(wing): s = (1, -1)[i]; t = max(0, n - 9 - i * 4); w.set((1.0 - n * .02 - .006 * t * t, s * -.0 - .1 * i * t * .1 + (.0 - .055 * t if i == 0 else 0), .05 * math.sin(n / 3 + i) + .004 * t * t * (1 if i == 0 else .5)), (key(n - i * 4, (6, 0.), (10, .3 * s), (18, -1.1 * s)), .05, 0))
        for i, f in enumerate(shots): f.set(add((big.e.location.x, 0, 0)), s=1.0 + jog('m', n, .3)); show(f.things, n > 5 and (n + i * 4) % 9 < 1)
        cam((-3.2, -2.6, .75), (.1, .05, .15), key(n, (0, 26.), (36, 30.)), .45, roll=jog('c', n, .006))
    return pose
def bell(shot=22):
    c = Colony(True); start = (10, 24, 38); order = sorted(range(3), key=lambda i: (i != 1, i)); smoke = [wool(add(p, (0, 0, -.9)), (0, 0, -1.8), f'b{i}', 3, 12, (.15, .5), .8) for i, (p, r) in enumerate(c.mouths)]
    def pose(n):
        for k, i in enumerate(order): t = start[k]; c.fires[i](n, key(n, (t - 4, 0.), (t - 3, .16), (t - 2, .0), (t, .3), (t + 2, 1.25), (t + 4, .95)) if n >= t - 4 else 0); smoke[i](n, lambda b, t=t: t - 4 <= b)
        go = sum(n >= t for t in start) / 3; kick = max([0] + [(.16, .1, .05)[n - t] for t in start if 0 <= n - t < 3]); c.all.set((jog('x', n, .02 * go), 0, jog('z', n, .025 * go) + kick), (jog('r', n, .005 * go), 0, 0)); cam((3.9, -5.4, key(n, (0, -5.6), (84, -6.5))), (1.2, -1.2, -2.5), key(n, (0, 28.), (84, 23.)), .2, roll=jog('c', n, .006 * go))
    return pose
def ram(shot=23):
    lands.tribunal(); court = Rig([o for o in SEEN['courthouse'] if o.type != 'LIGHT'], (-3.3, 3.3, 0)); keep = set(bpy.data.objects); c = Colony.__new__(Colony); c.town, c.guns = [], []; before = set(bpy.data.objects); inner = Rig.__init__; put = cine.put
    top, *_ = rock.land(*rock.ROCKS['home']); mouths = rock.thrusters(); cine.colony(top); fires = [fire(p, (0, 0, -1), 3.4, r * .95, i) for i, (p, r) in enumerate(mouths)]; stone = Rig([o for o in bpy.data.objects if o not in before and o.parent is None and (o.type != 'LIGHT' or o.data.type == 'POINT')]); outer = Rig([stone]); outer.e.matrix_world = Matrix.Translation((9.6, 1.6, 3.0)) @ Matrix.Rotation(-.95, 4, Vector((-.55, .83, 0))) @ Matrix.Scale(.72, 4); way = Vector((-9.6, 0, -2.6)).normalized(); home = Vector((9.6, 1.6, 3.0)); once = []
    def pose(n):
        [f(n, 1.0) for f in fires]; outer.e.location = home + way * key(n, (0, -4.2), (72, 1.1)); stone.set((jog('x', n, .04), 0, jog('z', n, .04)), (jog('a', n, .008), .05 * math.sin(n / 8), n * .002)); court.set((0, 0, 0), (jog('q', n // 2, .004), .012 * math.sin(n / 5), 0)); cam((13 - n * .02, -19, 4.6), (key(n, (0, 5.9), (72, 4.9)), .2, 1.0), key(n, (0, 33.), (72, 38.)), .3, roll=jog('c', n, .003))
        if not once: once.append(1); night(.85)
    return pose
def doors(shot=26):
    build = lands.courthouse; leaf = []
    def with_doors(): build(); leaf.extend(new(lambda: [box((.035, .1, .42), (.09, .2 + s * .05, .34), clay.clay('#5a2a1c', '#32150d'), bevel=.006) for s in (-1, 1)]))
    lands.courthouse = with_doors; lands.tribunal(True); lands.courthouse = build; base = leaf[0].matrix_world.copy(); lamps = [m.node_tree.nodes['Principled BSDF'].inputs['Emission Strength'] for k, m in forge._mats.items() if k[0] == 'lamp']; was = [l.default_value for l in lamps]; rest = [o.matrix_world.copy() for o in leaf]; axis = (base.to_3x3() @ Vector((0, 0, 1))).normalized(); once = []
    def pose(n):
        for s, o, m in zip((-1, 1), leaf, rest):
            hinge = m @ Vector((0, s * .05, 0)); a = s * -key(n, (8, .0), (12, .12), (18, .1), (34, 1.5)) + jog(f'd{s}', n, .01); o.matrix_world = Matrix.Translation(hinge) @ Matrix.Rotation(-a, 4, axis) @ Matrix.Translation(-hinge) @ m
        for l, v in zip(lamps, was): l.default_value = v * (1 + jog('l', n // 2, .12)) * (.55 if n in (21, 22, 25) else 1)
        cam(tuple(Vector((3.2, -3.0, .35)).lerp(Vector((1.7, -1.5, .42)), key(n, (0, 0.), (60, 1.)))), (-2.1, 2.1, key(n, (0, 1.2), (60, 1.1))), 30, .1)
        if not once: once.append(1); night(.6)
    return pose

def title(shot=27):
    """The name, a letter at a time. Each lands too hard, and gets over it."""
    from fontTools.ttLib import TTFont
    ttf = f'{MEDIA}/poses/title/font.ttf'; t = TTFont(H + '/../../node_modules/@fontsource/chakra-petch/files/chakra-petch-latin-700-normal.woff2'); t.flavor = None; t.save(ttf); font = bpy.data.fonts.load(ttf); wide = lambda ch: t['hmtx'][t.getBestCmap()[ord(ch)]][0] / t['head'].unitsPerEm * .82; letters = []
    for row, (word, size) in enumerate(zip(next(s for s in SHOTS if s['n'] == shot)['title'].upper().split(), (2.6, 3.05))):
        color, dark = (('#f0e2c6', '#c8b590'), ('#f2a63a', '#b8601a'))[row]; full = sum(wide(c) * size + .03 for c in word) - .03; x = -full / 2; z = (.3, -2.0)[row]
        for i, ch in enumerate(word):
            c = bpy.data.curves.new('letter', 'FONT'); c.body = ch; c.font = font; c.size = size; c.extrude = .2; c.bevel_depth = .05; c.bevel_resolution = 4; c.materials.append(clay.clay(color, dark)); o = bpy.data.objects.new('letter', c); bpy.context.collection.objects.link(o); o.location = (x, 0, z); o.rotation_euler = (math.pi / 2, 0, 0); w = wide(ch) * size; letters.append((Rig([o], (x + w / 2, 0, z)), len(letters) * 1.6 + 1)); x += w + .03
    ship = Rig(new(group, ships.scout, (0, 0, 0), 0, k=1.5)); smoke = wool((0, 0, 0), (0, 0, 0), 't', 2, 12, (.05, .22), 0)
    def pose(n):
        for i, (l, at) in enumerate(letters): a = n - round(at); show(l.things, a >= 0); q = min(max(a, 0), 5); l.set((0, 0, (2.2, .7, 0, .14, 0, 0)[q]), (0, (.35, .15, 0, -.03, .02, 0)[q] * (-1) ** i + jog(f'l{i}', n // 3, .012), jog(f'm{i}', n // 3, .02)), ((1, 1, 1), (.94, 1, 1.12), (1.14, 1, .72), (.95, 1, 1.1), (1.03, 1, .97), (1, 1, 1))[q])
        fly = lambda k: Vector((7.5 - (k - 24) * .42, -.9, 2.95 + .22 * math.sin(k / 3))); ship.set(fly(n), (.2 * math.sin(n / 3), .1 * math.cos(n / 3), 0)); show(ship.things, n >= 24); smoke(n, lambda b: b >= 24)
        for i, t in enumerate(smoke.rigs): born = n - (n - i * 2) % (len(smoke.rigs) * 2); t.e.location = fly(born) + Vector((.65, 0, .1 + jog(f'z{i}', born, .1)))
        cam((0, key(n, (0, -16.), (60, -14.6)), -.6), (0, 0, .3), 40, .35, sun=3.6)
    return pose

# name: (what builds it, its shot, how many poses if not the whole shot, how big the set is against a thumb)
SCENES = {'cup': (telephone, 1, 0, .6), 'concord': (concord, 2, 0, 1), 'engines': (engines, 3, 0, 1), 'phone': (telephone, 4, 0, .6), 'gone': (gone, 5, 0, .9), 'fee': (fee, 6, 0, .45), 'anvil': (anvil, 7, 0, .9), 'surface': (surface, 9, 0, .4), 'raider': (raider, 10, 0, .5),
          'vex': (vex, 11, 0, 1), 'odo': (odo, 12, 0, 1), 'elder': (elder, 13, 0, 1), 'ferry': (ferry, 14, 20, .7), 'playground': (playground, 14, 20, .7), 'ruin': (ruin, 14, 20, .7), 'contempt': (contempt, 16, 0, .6), 'bastion': (bastion, 17, 0, .5),
          'elder2': (elder, 20, 0, 1), 'odo2': (odo, 20, 0, 1), 'bell': (bell, 22, 0, .7), 'ram': (ram, 23, 0, 1), 'doors': (doors, 26, 0, .6), 'title': (title, 27, 0, .8), 'phone2': (telephone, 29, 0, .6)}
def shoot(name, only=None):
    make, shot, count, size = SCENES[name]; out = f'{MEDIA}/poses/{name}'; os.makedirs(out, exist_ok=True); todo = [n for n in (only or range(count or LONG[shot])) if not os.path.exists(f'{out}/{n:04d}.webp')]
    if not todo: return
    SEEN.clear(); clay.SIZE = size; forge.reset(); t = time.time(); pose = make(shot); s = bpy.context.scene; print(name, 'set up in', round(time.time() - t, 1), flush=True)
    for n in todo:
        t = time.time(); pose(n); clay.touch(n // 3); c = s.cycles; s.render.use_persistent_data = True; c.max_bounces = 3; c.diffuse_bounces = 2; c.adaptive_threshold = .05; c.denoising_quality = 'FAST'; s.render.threads_mode = 'FIXED'; s.render.threads = int(os.environ.get('THREADS', 2)); tmp = f'{out}/.{n:04d}.png'; forge.render(tmp)
        p = Image.open(tmp).convert('RGBA'); g = Image.new('RGB', p.size); g.paste(p, mask=p.getchannel('A')); g = g.resize((320, 180)); g = Image.fromarray(np.clip((np.asarray(g).astype(float) - 158) * 2.0, 0, 255).astype('uint8')).filter(ImageFilter.GaussianBlur(5)); g.save(f'{out}/{n:04d}-glow.jpg', quality=85); p.save(f'{out}/.{n:04d}.webp', quality=92, method=4); os.replace(f'{out}/.{n:04d}.webp', f'{out}/{n:04d}.webp'); os.remove(tmp); print(name, n, round(time.time() - t, 1), flush=True)
if __name__ == '__main__':
    at = next((a[5:] for a in sys.argv if a.startswith('--at=')), None)
    for name in ARGS[1:] or SCENES: shoot(name, [int(v) for v in at.split(',')] if at else None)
