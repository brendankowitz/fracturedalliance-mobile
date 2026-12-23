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
    if name == 'crater-new': return crater()

def land(seed, holes, tints=(), rim=lambda a: 0, shape=lambda x, y, z: z, litter=230):
    """The rock itself. rim pushes the edge out in a direction, shape bends the height of the ground. Returns what is needed to stand things on it."""
    rnd = random.Random(seed); off = Vector((seed * 7.3, seed * 3.1, 0)); fb = lambda p, o=5: noise.fractal(p + off, 1.0, 2.1, o)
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
        return rim(a) + 3.5 * (u ** 4 + v ** 4) ** (-1 / 4) * (1 + .13 * max(-.25, fb(d * 1.6, 5)) + .16 * (bite[1] - bite[0]))
    def top(x, y):
        inside = max(abs(x), abs(y)); wild = min(1, max(0, (inside - 2.95) / .5)); far = max(0, (y - x) / math.sqrt(2) - 1.9)
        z = .035 * fb(Vector((x, y, 0)), 4) + wild * (.17 * fb(Vector((x * .9, y * .9, 4)), 6)); 
        if inside > 2.95: z += wild * min(1.0, far / 1.5) * (.5 + .8 * max(0, .4 + noise.ridged_multi_fractal(Vector((x * .55, y * .55, seed)), 1, 2, 4, 1, 2) * .33))
        for cx, cy, r, d in craters:
            q = math.hypot(x - cx, y - cy) / r
            if q < 1.9: z += (-d * (1 - (q / .82) ** 2) if q < .82 else 0) + d * .34 * math.exp(-((q - .95) / .24) ** 2)
        return shape(x, y, z)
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
    mat = stone(*tints); shift = off * .9 if tints else Vector()  # so that no two rocks wear the same stains
    bmesh.ops.translate(bm, verts=bm.verts, vec=-shift); _obj(bm, mat, shift, bevel=0, sharp=45)
    for _ in range(litter):
        a = rnd.random() * math.tau; r = edge(a) * math.sqrt(rnd.random()) * .95; x, y = r * math.cos(a), r * math.sin(a); s = .025 + rnd.random() ** 4 * .15
        if max(abs(x), abs(y)) < 3: s = min(s, .035)
        boulder((x, y, top(x, y) + s * .25), s, mat, rnd.random() * 99)
    return top, edge, mat

def daylight(w=480, h=540, ox=240, oy=200, px=PX, scale=2):
    stage(w, h, ox, oy, samples=int(os.environ.get('SPP', 96)), scale=float(os.environ.get('SCALE', scale)), ground=False, sun=4.4, exposure=.3, px=px)
    for frm, col, e in (((3, -9, 1.5), '#ffd9b0', 1.5), ((9, -1, .5), '#86a8ff', .9)):  # low light on the cliffs
        l = bpy.data.lights.new('low', 'SUN'); l.color = _hex(col)[:3]; l.energy = e; l.angle = .3; o = bpy.data.objects.new('low', l); bpy.context.collection.objects.link(o); o.rotation_euler = Vector(frm).to_track_quat('Z', 'Y').to_euler()

def island(name):
    land(*ROCKS[name]); mouths = thrusters() if name == 'home' else []; daylight()
    if mouths:
        from bpy_extras.object_utils import world_to_camera_view as seen
        bpy.context.view_layer.update(); cam = bpy.context.scene.camera
        for p, r in mouths: q = seen(bpy.context.scene, cam, p); print('mouth', round(q.x * 480 - 240, 1), round((1 - q.y) * 540 - 200, 1), 'radius', round(r * PX, 1))

def surveyor():
    """Measures the rock as it stands now: how far out the cliff is, in a direction and at a height."""
    bpy.context.view_layer.update(); deps = bpy.context.evaluated_depsgraph_get(); scene = bpy.context.scene
    def cliff(a, z):
        d = Vector((math.cos(a), math.sin(a), 0)); hit, p, *_ = scene.ray_cast(deps, d * 9 + Vector((0, 0, z)), -d); return (p.x * d.x + p.y * d.y) if hit else 0
    return cliff

def thrusters():
    """Three engines sunk into the keel. Each hangs where a ray finds the cliff, so the rock really does hold it. Prints where the mouths are."""
    cliff = surveyor(); spots = []
    for turn, z, k in ((0, -3.35, 1.5), (-.82, -2.7, 1.2), (.82, -2.7, 1.2)):
        a = -math.pi / 4 + turn; d = Vector((math.cos(a), math.sin(a), 0)); side = Vector((-d.y, d.x, 0))
        # Far enough in that the housing is half buried, and never so far that the bell is.
        r = max(cliff(a, z + .9 * k) - .1 * k, cliff(a, z + .3 * k) + .12 * k); spots.append((d, side, r, z, k))
    for d, side, r, z, k in spots:
        at = lambda out, across, up: tuple(d * (r + out * k) + side * (across * k) + Vector((0, 0, z + up * k)))
        turned = math.atan2(d.y, d.x)
        lathe([(.17 * k, .66 * k), (.2 * k, .54 * k), (.15 * k, .45 * k), (.21 * k, .32 * k), (.3 * k, .13 * k), (.35 * k, 0), (.31 * k, 0), (.15 * k, .3 * k)], at(0, 0, 0), STEEL(), sharp=40)
        for h, q in ((.06, .335), (.2, .272)): torus(q * k, .016 * k, at(0, 0, h), BRONZE())
        ball(.22 * k, at(0, 0, .03), lamp('#ff7a1a', .5), (1, 1, .3))
        lathe([(.2 * k, 0), (.34 * k, .06 * k), (.36 * k, .16 * k), (.36 * k, .82 * k), (.3 * k, .94 * k), (0, .98 * k)], at(0, 0, .6), COPPER(), 40)  # the housing
        for h in (.74, 1.3): torus(.37 * k, .035 * k, at(0, 0, h), SLATE())
        box((.5 * k, 1.0 * k, .16 * k), at(-.12, 0, 1.02), SLATE(), (0, 0, turned))  # the clamp, bolted back into the rock
        for s in (-1, 1):
            box((.34 * k, .2 * k, .34 * k), at(-.2, s * .5, 1.02), STEEL(), (0, 0, turned)); ball(.05 * k, at(-.0, s * .5, 1.02), BRONZE())
            foot = cliff(math.atan2(*(at(0, s * .62, 0)[i] for i in (1, 0))), z + 1.75 * k)
            q = Vector(at(0, s * .62, 0)); q.z = 0; q = q.normalized() * (foot + .02); up = z + 1.75 * k
            tube([at(.22, s * .26, .8), (q.x, q.y, up)], .045 * k, STEEL()); ball(.1 * k, (q.x, q.y, up), SLATE())  # a brace, up to its own anchor
            tube([at(.3, s * .12, 1.36), at(.36, s * .14, 1.7), (*(d * (cliff(math.atan2(d.y, d.x), z + 2.2 * k) + .05) + side * (s * .14 * k)).to_2d(), z + 2.2 * k)], .04 * k, BRONZE(), True)
        for i in range(9):  # broken rock pushed up round the housing
            b = math.tau * i / 9; m = stone('#5d5149', '#211a18', '#8a7a6a') if i == 0 else m; boulder(at(-.1 + .4 * math.cos(b) - .14, .46 * math.sin(b), 1.36 + .06 * math.sin(i * 5)), .14 * k * (1 + .4 * math.sin(i * 3)), m, i * 7.7 + k)
        l = bpy.data.lights.new('burn', 'POINT'); l.color = _hex('#ff8a3a')[:3]; l.energy = 12 * k; l.shadow_soft_size = .3; o = bpy.data.objects.new('burn', l); bpy.context.collection.objects.link(o); o.location = at(.25, 0, -.4)
    return [(d * r + Vector((0, 0, z)), .35 * k) for d, side, r, z, k in spots]

def boulder(loc, s, mat, seed, sub=3, amp=.5):
    bm = bmesh.new(); bmesh.ops.create_icosphere(bm, subdivisions=sub, radius=s); o = Vector((seed, seed * .7, 0))
    for v in bm.verts: n = v.co.normalized(); v.co *= 1 + amp * noise.fractal(n * 1.2 + o, 1, 2, 3) + (amp * .2 * noise.noise(n * 5 + o))
    return _obj(bm, mat, loc, bevel=0, sharp=50)

ORE = {'selenium': ('#aebfe0', .05), 'asteros': ('#e2520f', .12), 'crystalite': ('#0fae9c', .14), 'quazinc': ('#8a1fc4', .2), 'ice': ('#bfeaff', .1)}
def seam(ore, scale=3):
    col, g = ORE[ore]; rnd = random.Random(ore); mat = plain(col, .05, .12, Transmission_Weight=.35, IOR=1.5, Coat_Weight=1.0, Emission_Color=_hex(col), Emission_Strength=g); st = stone()
    for _ in range(9): a = rnd.random() * math.tau; boulder((.3 * math.cos(a) * rnd.random() ** .3, .3 * math.sin(a) * rnd.random() ** .3, .02), .07 + rnd.random() * .07, st, rnd.random() * 99)
    for k in range(17):
        a = rnd.random() * math.tau; r = .3 * rnd.random(); s = (.055 + rnd.random() * .035) * (1.25 - r * 2); h = (.5 - r) * rnd.uniform(.8, 1.35)
        lathe([(s * .8, -.05), (s, h * .68), (s * .15, h), (0, h * 1.01)], (r * math.cos(a), r * math.sin(a), 0), mat, 6, (-math.sin(a) * r * 1.6, math.cos(a) * r * 1.6, a), sharp=8, bevel=.004)
    stage(80, 80, 40, 52, scale=scale, samples=int(os.environ.get('SPP', 128)), exposure=.35)

def pebble(k):
    col = {'wild': '#a8957a', 'ally': '#4f9a86', 'kryll': '#b8404f', 'motkaj': '#c77f2e'}[k]; m = stone(col, '#3b302c', col, 2.6); boulder((0, 0, 0), .52, m, len(k) * 3.3, 6, .26); stage(80, 80, 40, 40, samples=int(os.environ.get('SPP', 96)), ground=False, exposure=.4)

def crater():
    """A fresh hole, still hot. Its edge fades out, so it can be laid on any rock's ground."""
    bm = bmesh.new(); A, K = 220, 120; rows = []; o = Vector((3, 8, 1))
    for k in range(1, K + 1):
        row = []
        for i in range(A):
            a = math.tau * i / A; d = Vector((math.cos(a), math.sin(a), 0)); r = .82 * k / K; w = .37 * (1 + .16 * noise.fractal(d * 1.4 + o, 1, 2, 4)); q = r / w; v = noise.voronoi(d * r * 9 + o)[0]
            z = (-.24 * (1 - (q / .9) ** 2) if q < .9 else 0) + .115 * math.exp(-((q - 1.04) / .22) ** 2) + (.05 * noise.fractal(d * r * 5 + o, 1, 2, 5) + .045 * (v[1] - v[0] - .25)) * min(1, q * 1.5) * max(0, 1 - r / .8); row.append(bm.verts.new((r * d.x, r * d.y, z)))
        rows.append(row)
    c = bm.verts.new((0, 0, -.24))
    for i in range(A): bm.faces.new((c, rows[0][i], rows[0][(i + 1) % A]))
    for p, q in zip(rows, rows[1:]):
        for i in range(A): bm.faces.new((p[i], q[i], q[(i + 1) % A], p[(i + 1) % A]))
    m = stone('#6f645c', '#2a2422', '#a39686', 4.0); t = m.node_tree; b = t.nodes['Principled BSDF']; L = t.links.new; co = t.nodes.new('ShaderNodeTexCoord'); flat = t.nodes.new('ShaderNodeVectorMath'); flat.operation = 'MULTIPLY'; flat.inputs[1].default_value = (1, 1, 0); L(co.outputs['Object'], flat.inputs[0]); far = t.nodes.new('ShaderNodeVectorMath'); far.operation = 'LENGTH'; L(flat.outputs[0], far.inputs[0]); R = far.outputs['Value']
    ragged = t.nodes.new('ShaderNodeMath'); ragged.operation = 'MULTIPLY_ADD'; L(_noise(t, 7, 6), ragged.inputs[0]); ragged.inputs[1].default_value = .42; L(R, ragged.inputs[2]); base = b.inputs['Base Color'].links[0].from_socket; L(_mix(t, _hex('#130f0e'), base, _ramp(t, ragged.outputs[0], .34, .72)), b.inputs['Base Color']); L(_ramp(t, ragged.outputs[0], .98, .74), b.inputs['Alpha'])
    v = t.nodes.new('ShaderNodeTexVoronoi'); v.feature = 'DISTANCE_TO_EDGE'; v.inputs['Scale'].default_value = 7; L(co.outputs['Object'], v.inputs['Vector']); k = t.nodes.new('ShaderNodeMath'); k.operation = 'MULTIPLY'; L(_ramp(t, v.outputs['Distance'], .07, .0), k.inputs[0]); L(_ramp(t, ragged.outputs[0], .44, .2), k.inputs[1]); L(_mix(t, (0, 0, 0, 1), _hex('#ff5a14'), k.outputs[0]), b.inputs['Emission Color']); b.inputs['Emission Strength'].default_value = 2.6
    _obj(bm, m, bevel=0, sharp=48); rnd = random.Random(4); s = stone('#6f645c', '#2a2422', '#a39686', 4.0)
    for _ in range(26): a = rnd.random() * math.tau; r = rnd.uniform(.36, .66); boulder((r * math.cos(a), r * math.sin(a), .03), rnd.uniform(.012, .05), s, rnd.random() * 99, 3, .45)
    stage(80, 80, 40, 40, samples=int(os.environ.get('SPP', 96)), ground=False, exposure=.35)
