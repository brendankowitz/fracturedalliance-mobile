"""The asteroid: cratered ground on top, hills along the far rim, a broken keel underneath. Also ore seams and loose rocks."""
import os
from forge import *
from forge import _hex, _mix, _ramp, _noise, _new, _obj
N = 6
CELL = lambda i, j: (i - (N - 1) / 2, (N - 1) / 2 - j)
ROCKS = {'home': (3, [(0, 0), (5, 0), (1, 4)]), 'rival': (12, [(0, 5), (3, 2)])}

def stone(tint='#94887c', dark='#4c433f', lit='#c9bba6', cracks=1.6):
    m, t, b = _new('stone'); L = t.links.new
    # Cracks: the borders between Voronoi cells, bent by noise so they wander.
    co = t.nodes.new('ShaderNodeTexCoord').outputs['Object']; bend = t.nodes.new('ShaderNodeTexNoise'); bend.inputs['Scale'].default_value = 1.7; bend.inputs['Detail'].default_value = 6; L(co, bend.inputs['Vector'])
    add = t.nodes.new('ShaderNodeVectorMath'); add.operation = 'MULTIPLY_ADD'; L(bend.outputs['Color'], add.inputs[0]); add.inputs[1].default_value = (.9, .9, .9); L(co, add.inputs[2])
    vor = t.nodes.new('ShaderNodeTexVoronoi'); vor.feature = 'DISTANCE_TO_EDGE'; vor.inputs['Scale'].default_value = cracks; L(add.outputs[0], vor.inputs['Vector']); split = _ramp(t, vor.outputs['Distance'], 0, .035)
    keep = t.nodes.new('ShaderNodeMath'); keep.operation = 'MAXIMUM'; L(split, keep.inputs[0]); L(_ramp(t, _noise(t, .8, 4), .43, .5), keep.inputs[1]); crack = keep.outputs[0]
    base = _mix(t, _hex(dark), _hex(tint), _ramp(t, _noise(t, 1.3, 10), .36, .6)); base = _mix(t, base, _hex(lit), _ramp(t, _noise(t, 2.6, 10), .5, .74)); base = _mix(t, base, _hex(dark), _ramp(t, _noise(t, 24, 6), .56, .72)); base = _mix(t, _mix(t, base, _hex('#1d1716'), .62), base, crack)
    ao = t.nodes.new('ShaderNodeAmbientOcclusion'); ao.inputs['Distance'].default_value = .35; ao.samples = 6
    L(_mix(t, _hex('#2a211e'), base, _ramp(t, ao.outputs['AO'], .25, .95)), b.inputs['Base Color']); b.inputs['Roughness'].default_value = .93; b.inputs['Specular IOR Level'].default_value = .2
    prev = None
    for s, k, d in ((3.2, .7, .12), (11, .8, .06), (42, .7, .018)):
        n = t.nodes.new('ShaderNodeBump'); n.inputs['Strength'].default_value = k; n.inputs['Distance'].default_value = d; L(_noise(t, s, 8), n.inputs['Height'])
        if prev: L(prev, n.inputs['Normal'])
        prev = n.outputs[0]
    n = t.nodes.new('ShaderNodeBump'); n.inputs['Strength'].default_value = .8; n.inputs['Distance'].default_value = .05; L(crack, n.inputs['Height']); L(prev, n.inputs['Normal'])
    L(n.outputs[0], b.inputs['Normal']); return m

def setup(name):
    if name in ROCKS: return island(name)
    if name.startswith('seam'): return seam(name[5:])
    if name.startswith('pebble'): return pebble(name[7:])

def island(name):
    seed, holes = ROCKS[name]; rnd = random.Random(seed); off = Vector((seed * 7.3, seed * 3.1, 0)); fb = lambda p, o=5: noise.fractal(p + off, 1.0, 2.1, o)
    craters = [(*CELL(i, j), .5, .22) for i, j in holes]; tries = 0
    while len(craters) < 40:  # small shallow ones on the building ground
        x, y, q = rnd.uniform(-3, 3), rnd.uniform(-3, 3), rnd.choice((.05, .07, .1, .15, .2))
        if all(math.hypot(x - c[0], y - c[1]) > (q + c[2]) * .95 for c in craters): craters.append((x, y, q, q * .34))
    while len(craters) < 80 and tries < 900:
        tries += 1; a = rnd.random() * math.tau; r = rnd.uniform(2.9, 4.9); x, y, q = r * math.cos(a) * 1.05, r * math.sin(a) * 1.05, rnd.choice([.1, .14, .2, .3, .46])
        if max(abs(x), abs(y)) < 3 + q or any(math.hypot(x - c[0], y - c[1]) < (q + c[2]) * .9 for c in craters): continue
        craters.append((x, y, q, q * .42))
    def edge(a):  # rim distance: a rounded square, so the grid sits snugly inside it
        u, v = abs(math.cos(a)), abs(math.sin(a)); d = Vector((math.cos(a), math.sin(a), 0)); bite = noise.voronoi(d * 2.3 + off)[0]
        return 3.5 * (u ** 4 + v ** 4) ** (-1 / 4) * (1 + .13 * max(-.25, fb(d * 1.6, 5)) + .16 * (bite[1] - bite[0]))
    def top(x, y):
        inside = max(abs(x), abs(y)); wild = min(1, max(0, (inside - 2.95) / .5)); far = max(0, (y - x) / math.sqrt(2) - 1.9)
        z = .035 * fb(Vector((x, y, 0)), 4) + wild * (.17 * fb(Vector((x * .9, y * .9, 4)), 6)); 
        if inside > 2.95: z += wild * min(1.0, far / 1.5) * (.5 + .8 * max(0, .4 + noise.ridged_multi_fractal(Vector((x * .55, y * .55, seed)), 1, 2, 4, 1, 2) * .33))
        for cx, cy, r, d in craters:
            q = math.hypot(x - cx, y - cy) / r
            if q < 1.9: z += (-d * (1 - (q / .82) ** 2) if q < .82 else 0) + d * .34 * math.exp(-((q - .95) / .24) ** 2)
        return z
    bm = bmesh.new(); A, RT, RB = 520, 230, 170; rows = []
    edges = [edge(math.tau * i / A) for i in range(A)]
    for k in range(1, RT + 1):
        f = (k / RT) ** .82; row = []
        for i in range(A):
            a = math.tau * i / A; r = edges[i] * f; x, y = r * math.cos(a), r * math.sin(a); z = top(x, y)
            if f > .95: z -= ((f - .95) / .05) ** 2 * .1
            row.append(bm.verts.new((x, y, z)))
        rows.append(row)
    for k in range(1, RB + 1):  # the keel: a cliff, then a ragged underside hanging in spurs
        s = k / RB; f = 1 - s; row = []
        for i in range(A):
            a = math.tau * i / A; ca, sa = math.cos(a), math.sin(a); R = edges[i] * max(f, .001) ** .36; x, y = R * ca, R * sa
            spur = noise.ridged_multi_fractal(Vector((x * .42, y * .42, 9)) + off, .9, 2.1, 4, 1, 2) * .4
            z = -6.2 * (1 - f ** 1.7) * (.5 + .5 * spur); p = Vector((x, y, z * .8)); near = noise.voronoi(p * 1.15 + off)[0]; fine = noise.voronoi(p * 3.1 + off)[0]
            chip = min(1, s * 9) * ((near[1] - near[0]) * .42 + (fine[1] - fine[0]) * .14 - .2 + .12 * fb(p * 2.4, 4)); shelf = .1 * math.sin(z * 7 + 3 * fb(p * .5, 3)) * min(1, s * 6)
            R = max(0, R + (chip + shelf) * min(1, f * 4)); row.append(bm.verts.new((R * ca, R * sa, z - chip * .5 + rows[RT - 1][i].co.z * f)))
        rows.append(row)
    c = bm.verts.new((0, 0, top(0, 0)))
    for i in range(A): bm.faces.new((c, rows[0][i], rows[0][(i + 1) % A]))
    for p, q in zip(rows, rows[1:]):
        for i in range(A): bm.faces.new((p[i], q[i], q[(i + 1) % A], p[(i + 1) % A]))
    mat = stone(); _obj(bm, mat, bevel=0, sharp=45)
    for _ in range(230):
        a = rnd.random() * math.tau; r = edge(a) * math.sqrt(rnd.random()) * .95; x, y = r * math.cos(a), r * math.sin(a); s = .025 + rnd.random() ** 4 * .15
        if max(abs(x), abs(y)) < 3: s = min(s, .035)
        boulder((x, y, top(x, y) + s * .25), s, mat, rnd.random() * 99)
    stage(480, 540, 240, 200, samples=int(os.environ.get('SPP', 96)), scale=float(os.environ.get('SCALE', 2)), ground=False, sun=4.4, exposure=.3)
    for frm, col, e in (((3, -9, 1.5), '#ffd9b0', 1.5), ((9, -1, .5), '#86a8ff', .9)):  # low light on the cliffs
        l = bpy.data.lights.new('low', 'SUN'); l.color = _hex(col)[:3]; l.energy = e; l.angle = .3; o = bpy.data.objects.new('low', l); bpy.context.collection.objects.link(o); o.rotation_euler = Vector(frm).to_track_quat('Z', 'Y').to_euler()

def boulder(loc, s, mat, seed, sub=3, amp=.5):
    bm = bmesh.new(); bmesh.ops.create_icosphere(bm, subdivisions=sub, radius=s); o = Vector((seed, seed * .7, 0))
    for v in bm.verts: n = v.co.normalized(); v.co *= 1 + amp * noise.fractal(n * 1.2 + o, 1, 2, 3) + (amp * .2 * noise.noise(n * 5 + o))
    return _obj(bm, mat, loc, bevel=0, sharp=50)

ORE = {'selenium': ('#aebfe0', .05), 'asteros': ('#e2520f', .12), 'crystalite': ('#0fae9c', .14), 'quazinc': ('#8a1fc4', .2), 'ice': ('#bfeaff', .1)}
def seam(ore):
    col, g = ORE[ore]; rnd = random.Random(ore); mat = plain(col, .05, .12, Transmission_Weight=.35, IOR=1.5, Coat_Weight=1.0, Emission_Color=_hex(col), Emission_Strength=g); st = stone()
    for _ in range(9): a = rnd.random() * math.tau; boulder((.3 * math.cos(a) * rnd.random() ** .3, .3 * math.sin(a) * rnd.random() ** .3, .02), .07 + rnd.random() * .07, st, rnd.random() * 99)
    for k in range(17):
        a = rnd.random() * math.tau; r = .3 * rnd.random(); s = (.055 + rnd.random() * .035) * (1.25 - r * 2); h = (.5 - r) * rnd.uniform(.8, 1.35)
        lathe([(s * .8, -.05), (s, h * .68), (s * .15, h), (0, h * 1.01)], (r * math.cos(a), r * math.sin(a), 0), mat, 6, (-math.sin(a) * r * 1.6, math.cos(a) * r * 1.6, a), sharp=8, bevel=.004)
    stage(80, 80, 40, 52, samples=128, exposure=.35)

def pebble(k):
    col = {'wild': '#a8957a', 'ally': '#4f9a86', 'kryll': '#b8404f', 'motkaj': '#c77f2e'}[k]; m = stone(col, '#3b302c', col, 2.6); boulder((0, 0, 0), .52, m, len(k) * 3.3, 6, .26); stage(80, 80, 40, 40, samples=96, ground=False, exposure=.4)
