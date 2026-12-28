"""Rocks as the scanner sees them, 60 to 90 px across on a phone, so each is known by its outline first and its surface second.

Anvil and Tribunal are the real rocks, engines and courthouse and all, seen from further off. The rest are built here.
"""
from lands import *
from harbour import small
from forge import _hex, _mix, _ramp, _noise, _new, _obj

def skin(blobs, k=9.0):
    """How far the surface is from the middle in a direction, for balls melted together. Each ball is (place, radius)."""
    def far(n):
        s = 0.0
        for c, r in blobs:
            c = Vector(c); b = n.dot(c); q = b * b - c.length_squared + r * r
            if q > 0 and b + math.sqrt(q) > 0: s += math.exp(k * (b + math.sqrt(q)))
        return math.log(s) / k if s > 0 else .15
    return far
def pit(n, craters):
    """Bowls and rims. Each crater is (direction, angular size, depth)."""
    z = 0.0
    for c, w, d in craters:
        q = math.acos(max(-1, min(1, n.dot(c)))) / w
        if q < 2: z += (-d * (1 - (q / .86) ** 2) if q < .86 else 0) + d * .42 * math.exp(-((q - .98) / .2) ** 2)
    return z
def toward(right, up, near=1.0):
    """A direction as it looks in the picture, for putting craters where they can be seen."""
    e = ELEV; f = Vector((1, -1, 0)).normalized(); r = Vector((1, 1, 0)).normalized(); v = f * math.cos(e) + Vector((0, 0, 1)) * math.sin(e); u = Vector((0, 0, 1)) * math.cos(e) - f * math.sin(e); return (r * right + u * up + v * near).normalized()
def lump(blobs, craters, mat, seed, chip=.16, rough=.1, squash=(1, 1, 1), sub=7, k=9.0, flat=0.0):
    far = skin(blobs, k); o = Vector((seed * 3.7, seed * 1.9, seed)); bm = bmesh.new(); bmesh.ops.create_icosphere(bm, subdivisions=sub, radius=1); q = random.Random(seed)
    craters = [(toward(*c[0]), c[1], c[2]) for c in craters] + [(Vector([q.gauss(0, 1) for _ in range(3)]).normalized(), w, w * .3) for w in [q.choice((.05, .07, .1, .14)) for _ in range(46)]]
    for v in bm.verts:
        n = v.co.normalized(); r = far(n); p = n * r + o; near = noise.voronoi(p * 1.7)[0]; fine = noise.voronoi(p * 4.6)[0]
        r += chip * (near[1] - near[0] - .35) + chip * .3 * (fine[1] - fine[0] - .3) + rough * noise.fractal(p * 1.3, 1, 2, 6) + pit(n, craters); p = n * max(.1, r)
        if flat: t = p.z - flat; p.z = flat + t * .25 if t > 0 else p.z
        v.co = Vector((p.x * squash[0], p.y * squash[1], p.z * squash[2]))
    return _obj(bm, mat, bevel=0, sharp=48)
def shards(place, way, n, size, mat, seed, spread=.45):
    q = random.Random(seed); way = Vector(way).normalized()
    for _ in range(n): h = size * q.uniform(.45, 1.2); d = (way + Vector([q.gauss(0, spread) for _ in range(3)])).normalized(); c = Vector(place) + Vector([q.gauss(0, size * .22) for _ in range(3)]); lathe([(h * .15, -h * .3), (h * .18, h * .62), (h * .04, h), (0, h * 1.02)], tuple(c), mat, 6, d.to_track_quat('Z', 'Y').to_euler(), sharp=8, bevel=.005)
def outcrop(ore, place, way, k):
    """An ore growing out of a slope: its foot at place, its top along way."""
    before = set(bpy.data.objects); ore(); bpy.context.view_layer.update(); up = Vector(way).normalized(); near = (toward(0, 0, 1) - up * up.dot(toward(0, 0, 1))).normalized(); side = near.cross(up) * -1
    m = Matrix.Translation(Vector(place)) @ (Matrix((side, near, up)).transposed() @ Matrix((SIDE, NEAR, (0, 0, 1)))).to_4x4() @ Matrix.Scale(k, 4)
    for o in set(bpy.data.objects) - before: o.matrix_world = m @ o.matrix_world
def gem(c, e=.15): return plain(c, .05, .12, Transmission_Weight=.35, IOR=1.5, Coat_Weight=1.0, Emission_Color=_hex(c), Emission_Strength=e)
def crumbs(n, r0, r1, mat, seed, size=.07):
    q = random.Random(seed)
    for _ in range(n): a = q.random() * math.tau; r = q.uniform(r0, r1); u = toward(math.cos(a), math.sin(a), 0); boulder(tuple(u * r), size * q.uniform(.4, 1.3), mat, q.random() * 99, 3, .45)

def rock1():  # a peanut: two rocks that met slowly
    lump([(toward(-.72, .3, 0) * .72, .86), (toward(.75, -.38, 0) * .74, .66), (toward(.1, 0, 0) * .1, .5)], [((-.55, .5, .8), .34, .13), ((.75, -.2, .6), .22, .09)], stone('#a3907a', '#4a3f38', '#d6c4a6', 1.6), 1, k=12)
def rock2():  # a splinter
    m = stone('#8e8a86', '#403c40', '#c9c4ba', 1.7); a = toward(.62, 1, 0)
    lump([(a * t, r) for t, r in ((-1.0, .5), (-.5, .64), (0, .62), (.5, .46), (.95, .3), (1.32, .14))], [((-.3, -.5, .9), .3, .1)], m, 2, chip=.34, rough=.05, k=16); lump([(a * t + toward(1, -.55, .2) * .55, r) for t, r in ((-.95, .3), (-.55, .36), (-.1, .24), (.25, .1))], [], m, 22, chip=.24, rough=.05, k=16, sub=6)
def rock3():  # a ring: something went straight through it
    m = stone('#97826c', '#40352e', '#cdb596', 1.6); bm = bmesh.new(); A, B = 380, 170; n0 = toward(.32, .28, 1); u = n0.cross(Vector((0, 0, 1))).normalized(); w = n0.cross(u); g = []
    for i in range(A):
        a = math.tau * i / A; d = u * math.cos(a) + w * math.sin(a); R = .98 + .06 * math.sin(a * 2 + 1); t = .43 + .13 * math.sin(a + .8) + .05 * math.sin(a * 3); row = []
        for j in range(B):
            b = math.tau * j / B; n = d * math.cos(b) + n0 * math.sin(b); p = d * R + n * t; c = noise.voronoi(p * 1.9 + Vector((9, 2, 1)))[0]; f = noise.voronoi(p * 5)[0]; row.append(bm.verts.new(p + n * (.17 * (c[1] - c[0] - .3) + .05 * (f[1] - f[0]) + .1 * noise.fractal(p * 1.6, 1, 2, 5))))
        g.append(row)
    for i in range(A):
        for j in range(B): bm.faces.new((g[i][j], g[(i + 1) % A][j], g[(i + 1) % A][(j + 1) % B], g[i][(j + 1) % B]))
    _obj(bm, m, bevel=0, sharp=48); crumbs(9, .05, .4, m, 5, .08)
def rock4():  # one enormous bite
    m = stone('#8b7f7d', '#3b3437', '#c4b8ae', 1.8); lump([((0, 0, 0), 1.3)], [((.42, .34, .75), .72, .62), ((-.75, -.3, .7), .26, .1), ((-.45, .75, .5), .16, .07), ((-.1, -.85, .55), .2, .08)], m, 4, chip=.13); p = toward(.4, .33, .75) * .78; shards(tuple(p), toward(.4, .4, 1), 6, .2, stone('#b8aca2', '#6a5f5c', '#ded2c2', 2.2), 3)
def rock5():  # rubble that keeps itself company
    q = random.Random(8); m = stone('#9b8a72', '#443a31', '#d0bd9b', 2.0); d = stone('#7d7068', '#372f2d', '#b3a596', 2.0)
    for n, (x, y, z, r) in enumerate(((-.55, .15, 0, .7), (.62, .42, -.1, .56), (.35, -.55, .15, .6), (-.6, -.82, .1, .36), (.05, .98, -.2, .36), (1.12, -.28, .1, .28), (-1.22, .55, .2, .22), (-1.15, -.45, .2, .18), (.9, 1.0, 0, .16))): b = boulder(tuple(toward(x, y, 0) * math.hypot(x, y) + toward(0, 0, 1) * z), r, d if n % 3 == 1 else m, n * 4.4 + 2, 6 if r > .3 else 4, .3); b.scale = (q.uniform(.85, 1.15), q.uniform(.85, 1.15), q.uniform(.85, 1.1))
    crumbs(16, .9, 1.42, m, 7, .06)
def rock6():  # a tabletop with three chimneys
    m = stone('#a07f66', '#46332b', '#d3ae8c', 1.5); lump([((0, 0, -.1), 1.0), ((.55, .5, -.05), .72), ((-.6, -.5, -.05), .74), ((0, 0, -.7), .6)], [], m, 6, squash=(1, 1, .82), flat=.42)
    for x, y, h, r, n in ((-.42, .5, 1.25, .34, 1), (.28, .68, .85, .27, 2), (-.72, -.3, .62, .25, 3), (-.12, .72, .5, .22, 4)):  # wind-cut spires, thick at the foot
        bm = bmesh.new(); o = Vector((n * 3.3, n, n * 2)); A, K = 120, 110; rows = []
        for k in range(K + 1):
            t = k / K; c = Vector((x + .1 * math.sin(t * 3 + n) * t, y - .06 * t, .1 + h * t)); w = r * ((1 - t) ** .55 * .62 + .5 * math.exp(-t * 6)) * (1 + .12 * math.sin(t * 17 + n)); row = []
            for i in range(A): d = Vector((math.cos(math.tau * i / A), math.sin(math.tau * i / A), 0)); q = c + d * w; v = noise.voronoi(q * 4 + o)[0]; row.append(bm.verts.new(q + d * (.16 * w / r * (v[1] - v[0] - .2) * r * 2 + .05 * (1 - t) * noise.fractal(q * 4 + o, 1, 2, 4))))
            rows.append(row)
        for u, v in zip(rows, rows[1:]):
            for i in range(A): bm.faces.new((u[i], u[(i + 1) % A], v[(i + 1) % A], v[i]))
        bm.faces.new(rows[-1]); _obj(bm, m, bevel=0, sharp=48); crumbs_ = [(x + 1.15 * r * math.cos(b), y + 1.15 * r * math.sin(b), .32) for b in (3.6, 4.6, 5.6, .4)]; rubble(crumbs_, m, .07, n)
    crumbs(5, 1.2, 1.4, m, 3, .06)

def frost():
    m, t, b = _new('frost'); L = t.links.new; ao = t.nodes.new('ShaderNodeAmbientOcclusion'); ao.inputs['Distance'].default_value = .3; ao.samples = 6; base = _mix(t, _hex('#7cc4e8'), _hex('#eefaff'), _ramp(t, _noise(t, 1.6, 8), .38, .62)); L(_mix(t, _hex('#1f6fa8'), base, _ramp(t, ao.outputs['AO'], .3, .95)), b.inputs['Base Color']); b.inputs['Roughness'].default_value = .16; b.inputs['Coat Weight'].default_value = 1; b.inputs['Subsurface Weight'].default_value = .35; b.inputs['Subsurface Radius'].default_value = (.1, .3, .5); b.inputs['Emission Color'].default_value = _hex('#3fb0ff'); b.inputs['Emission Strength'].default_value = .06
    n = t.nodes.new('ShaderNodeBump'); n.inputs['Strength'].default_value = .5; n.inputs['Distance'].default_value = .05; L(_noise(t, 7, 6), n.inputs['Height']); L(n.outputs[0], b.inputs['Normal']); return m
def ice():  # a snowball with splinters standing out of it, and dirt in the creases
    f = frost(); lump([((0, 0, 0), .98), (toward(.6, .1, 0) * .4, .7)], [((-.35, .3, .8), .3, .1)], f, 14, chip=.3, rough=.05); g = plain('#c4ecff', 0, .06, Transmission_Weight=.45, IOR=1.31, Coat_Weight=1.0, Emission_Color=_hex('#7fd0ff'), Emission_Strength=.16)
    for x, y, z, n, s in ((-.75, .75, .2, 8, .78), (.95, .5, .2, 7, .62), (.55, -.72, .5, 6, .5), (-.85, -.45, .4, 6, .52), (.1, .25, 1, 4, .3)): v = toward(x, y, z); shards(tuple(v * .82), v, n, s, g, int(x * 100), .3)
    d = stone('#6a625e', '#2c292b', '#9a928a', 2.5)
    for x, y, z in ((-.42, -.3, .9), (.42, .12, .9), (.1, -.95, .6)): o = boulder(tuple(toward(x, y, z) * .82), .3, d, x * 9 + y, 5, .55); o.scale = (1.2, .8, .7)  # what it picked up on the way
def core():  # the iron heart of a world, layered like an onion and not yet cold
    iron = stone('#5c5358', '#1f1a20', '#9a8a86', 1.3); rust = stone('#8c4a30', '#3a1a14', '#c4774a', 1.5); crust = stone('#9a8a78', '#41372f', '#cbb79a', 1.6); hot = lamp('#ff6a1c', 1.9); warm = lamp('#ffb24a', 2.6)
    ball(1.18, (0, 0, 0), hot, n=64); q = random.Random(5); cut = toward(.55, .42, .7)
    def shell(r0, r1, mat, open_, seed, cells):
        """One layer: plates with glowing gaps between them, missing where the core lies open."""
        pts = [Vector([random.Random(seed * 100 + i * 3 + j).gauss(0, 1) for j in range(3)]).normalized() for i in range(cells)]; bm = bmesh.new(); bmesh.ops.create_icosphere(bm, subdivisions=7, radius=1)
        for v in bm.verts:
            n = v.co.normalized(); w = n + .09 * Vector((noise.fractal(n * 3, 1, 2, 4), noise.fractal(n * 3 + Vector((7, 0, 0)), 1, 2, 4), noise.fractal(n * 3 + Vector((0, 7, 0)), 1, 2, 4))); d = sorted((w - p).length for p in pts); gap = d[1] - d[0]; k = min(1, max(0, (gap - .02) / .05)); a = math.acos(max(-1, min(1, n.dot(cut)))) + .14 * noise.fractal(n * 2.6 + Vector((seed, 0, 0)), 1, 2, 4); k *= min(1, max(0, (a - open_) / .05)); c = noise.voronoi(n * 5 + Vector((seed, 0, 0)))[0]; rr = r1 + .09 * (c[1] - c[0] - .3) + .07 * noise.fractal(n * 3.1, 1, 2, 5); v.co = n * (r0 + (rr - r0) * k)
        _obj(bm, mat, bevel=0, sharp=40)
    shell(1.0, 1.3, iron, .3, 3, 26); shell(1.0, 1.47, rust, .62, 4, 22); shell(1.0, 1.66, crust, .9, 5, 20); ball(.46, tuple(cut * .92), warm, n=40); glow(tuple(cut * 1.9), '#ff8a3a', 26, .5)
    for a, ore, k in ((2.4, greyline, .6), (3.6, ember, .62), (5.2, verdite, .6), (1.45, nightglass, .55)): v = toward(math.cos(a), math.sin(a), .5); outcrop(ore, v * 1.58, v, k)
    crumbs(26, 1.75, 2.0, crust, 9, .06)
def liner():
    """Half a liner, opened along one side. Lies along x with her nose at +x."""
    w, v, d, g = CREAM(), VERD(), DARK(), BRONZE(); q = random.Random(3); steel = STEEL()
    R = lambda x: .62 * (1 - max(0, (x - .35) / 1.15) ** 2.2) if x > .35 else .62
    for i in range(15):
        x = -1.35 + i * .17; r = R(x); n = 24; torn = 1.0 if x > .1 else .55 + .3 * q.random()
        tube([(x, r * math.cos(t), r * math.sin(t)) for t in (-1.15 + (2.45 + math.pi * torn - .4) * k / n for k in range(n + 1))], .032, steel if i % 4 else g)
    P = lambda x, t, out=.02: ((x, (R(x) + out) * math.cos(t), (R(x) + out) * math.sin(t)))
    for i in range(15):
        x = -1.2 + i * .17
        for j in range(12):
            t = -1.15 + j * .4; ragged = 1.25 + (x + 1.2) * 1.15 + .35 * math.sin(i * 2.4)
            if (t > ragged and x < .55) or (i < 2 and q.random() < .45) or q.random() < .035: continue
            bm = bmesh.new(); bend = .09 * q.random() if t + .5 > ragged and x < .55 else 0; g_ = [[bm.verts.new(P(x + .166 * u / 3, t + .392 * e / 4, .02 + bend * e / 4)) for e in range(5)] for u in range(4)]
            for u in range(3):
                for e in range(4): bm.faces.new((g_[u][e], g_[u][e + 1], g_[u + 1][e + 1], g_[u + 1][e]))
            o = _obj(bm, v if j in (4, 5) else COPPER() if j == 6 else w if (i * 5 + j) % 13 else d, bevel=0, sharp=70); k_ = o.modifiers.new('s', 'SOLIDIFY'); k_.thickness = .025
            if j in (3, 7) and .9 > x > -1: c = P(x + .083, t + .2, .035); box((.085, .1, .02), c, lamp('#ffb84a', 2.6) if q.random() < .45 else d, (t + .2 - math.pi / 2, 0, 0), .006)
    for z in (-.3, 0, .28): box((1.5, .95 * math.cos(z * 1.5), .03), (-.45, 0, z), steel, bevel=.005)   # her decks, open to the dark
    for _ in range(16): box((.09, .07, .1), (q.uniform(-1.1, -.1), q.uniform(-.35, .35), q.choice((-.28, .02, .3))), q.choice((COPPER(), g, v, w)), (0, 0, q.random()), .008)
    box((.42, .1, .34), (.45, 0, .55), w, (0, -.1, 0), .02, .8); box((.3, .3, .16), (.62, 0, .52), w, (0, .16, 0), .03, .85); box((.02, .24, .06), (.775, 0, .6), glass('#2f9fd0', .05, .1), (0, .16, 0), .004); tube([(.5, 0, .7), (.42, .1, 1.12)], .016, steel)
    for y in (-.26, .26): torus(.2, .02, (-1.42, y, -.05), g, (0, math.pi / 2, .15 * y * 9), 24); lathe([(.1, .3), (.17, .2), (.2, 0), (.24, -.16), (.2, -.16), (.13, 0)], (-1.4, y, -.05), d, 28, (0, math.pi / 2, .15 * y * 9), sharp=40)
    for i in range(7): t = q.random() * 6.28; tube([(-1.3 + q.random() * .3, .5 * math.cos(t), .5 * math.sin(t)), (-1.65, .62 * math.cos(t + .2), .62 * math.sin(t)), (-1.85, .55 * math.cos(t + .5), .55 * math.sin(t + .4))], .014, g, True)
def wreck():  # her, and what fell off
    q = random.Random(3); group(liner, (0, 0, 0), .32, (-.42, -.5), .98); m = stone('#8c8078', '#3a3331', '#bfb2a4', 2.0)
    for x, y, r in ((-1.2, .75, .17), (-1.4, -.1, .12), (-1.0, -.85, .15), (.5, -1.0, .13), (-.45, 1.05, .1)): boulder(tuple(toward(x, y, 0) * math.hypot(x, y)), r, m, x * 7 + y, 4, .45)
    for x, y, t in ((-1.45, .45, .4), (-.75, 1.05, 1.2), (-1.3, -.5, 2.2), (-.1, -1.08, .3)): box((.26, .2, .02), tuple(toward(x, y, .2) * math.hypot(x, y)), q.choice((CREAM(), VERD())), (t, t * .7, t), .008)
def concord():
    """A slab of the old world with its skin still on: sea, coast and lights on top, strata below, the last of its heat at the broken root."""
    q = random.Random(6); bm = bmesh.new(); A, RT, RB = 420, 150, 150; o = Vector((4.2, 1.7, 0))
    def rim(a): d = Vector((math.cos(a), math.sin(a), 0)); c = noise.voronoi(d * 1.7 + o)[0]; f = noise.voronoi(d * 5 + o)[0]; return (1.75 + .5 * abs(math.cos(a - .5)) + .5 * (c[1] - c[0] - .3) + .13 * (f[1] - f[0])) * (1 + .07 * noise.fractal(d * 3, 1, 2, 4))
    height = lambda x, y: noise.fractal(Vector((x * .75, y * .75, 2)) + o, 1, 2, 7) - .06 + .1 * x; curve = lambda x, y: -.1 * (x * x + y * y); rows = []; es = [rim(math.tau * i / A) for i in range(A)]
    for k in range(1, RT + 1):
        row = []
        for i in range(A): a = math.tau * i / A; r = es[i] * (k / RT) ** .85; x, y = r * math.cos(a), r * math.sin(a); h = height(x, y); row.append(bm.verts.new((x, y, curve(x, y) + max(0, h) * .32)))
        rows.append(row)
    for k in range(1, RB + 1):
        s = k / RB; row = []
        for i in range(A):
            a = math.tau * i / A; R = es[i] * (1 - s) ** .4; x, y = R * math.cos(a), R * math.sin(a); z = curve(es[i] * math.cos(a), es[i] * math.sin(a)) * (1 - s) - 3.4 * s * (.72 + .4 * noise.noise(Vector((x * 1.3, y * 1.3, 5)))); p = Vector((x, y, z)); c = noise.voronoi(p * 1.8 + o)[0]; f = noise.voronoi(p * 5 + o)[0]; lay = math.floor(z * 5 + .3 * noise.noise(p)) % 2; R = max(0, R + ((c[1] - c[0]) * .3 + (f[1] - f[0]) * .1 - .12 + .07 * lay) * min(1, s * 12) * min(1, (1 - s) * 5)); row.append(bm.verts.new((R * math.cos(a), R * math.sin(a), z)))
        rows.append(row)
    c = bm.verts.new((0, 0, max(0, height(0, 0)) * .32))
    for i in range(A): bm.faces.new((c, rows[0][i], rows[0][(i + 1) % A]))
    for p, r in zip(rows, rows[1:]):
        for i in range(A): bm.faces.new((p[i], r[i], r[(i + 1) % A], p[(i + 1) % A]))
    m, t, b = _new('concord'); L = t.links.new; land_, under = _noise(t, 2.4, 9), None; geo = t.nodes.new('ShaderNodeSeparateXYZ'); co = t.nodes.new('ShaderNodeTexCoord'); L(co.outputs['Object'], geo.inputs[0])
    at = t.nodes.new('ShaderNodeAttribute'); at.attribute_name = 'kind'; ch = t.nodes.new('ShaderNodeSeparateColor'); L(at.outputs['Color'], ch.inputs[0]); wet, inside = ch.outputs[0], ch.outputs[1]
    green = _mix(t, _hex('#5f7a4a'), _hex('#b09a6a'), _ramp(t, land_, .42, .6)); green = _mix(t, green, _hex('#e8e4da'), _ramp(t, _noise(t, 5, 8), .6, .72)); sea = _mix(t, _hex('#123f66'), _hex('#2f86a8'), _ramp(t, _noise(t, 3, 6), .4, .65)); sea = _mix(t, sea, _hex('#dff2fa'), _ramp(t, _noise(t, 1.3, 10), .59, .66)); skin_ = _mix(t, green, sea, wet)
    wave = t.nodes.new('ShaderNodeTexWave'); wave.bands_direction = 'Z'; wave.inputs['Scale'].default_value = 1.9; wave.inputs['Distortion'].default_value = 2.2; wave.inputs['Detail'].default_value = 4; L(co.outputs['Object'], wave.inputs['Vector']); strata = _mix(t, _hex('#6a4a3e'), _hex('#b08a6a'), wave.outputs[1]); strata = _mix(t, strata, _hex('#4a3a3c'), _ramp(t, _noise(t, 9, 6), .5, .7)); ao = t.nodes.new('ShaderNodeAmbientOcclusion'); ao.inputs['Distance'].default_value = .3; strata = _mix(t, _hex('#1c1214'), strata, _ramp(t, ao.outputs['AO'], .3, .95))
    L(_mix(t, skin_, strata, inside), b.inputs['Base Color']); L(_mix(t, (.8, .8, .8, 1), (.16, .16, .16, 1), wet), b.inputs['Roughness']); vor = t.nodes.new('ShaderNodeTexVoronoi'); vor.feature = 'DISTANCE_TO_EDGE'; vor.inputs['Scale'].default_value = 2.6; L(co.outputs['Object'], vor.inputs['Vector']); crack = _ramp(t, vor.outputs['Distance'], .06, 0); deep = _ramp(t, geo.outputs[2], -.7, -2.2); mul = t.nodes.new('ShaderNodeMath'); mul.operation = 'MULTIPLY'; L(crack, mul.inputs[0]); L(deep, mul.inputs[1]); L(_mix(t, (0, 0, 0, 1), _hex('#ff6a1c'), mul.outputs[0]), b.inputs['Emission Color']); b.inputs['Emission Strength'].default_value = 3.2
    bp = t.nodes.new('ShaderNodeBump'); bp.inputs['Strength'].default_value = .5; bp.inputs['Distance'].default_value = .04; L(_noise(t, 12, 8), bp.inputs['Height']); L(bp.outputs[0], b.inputs['Normal'])
    kinds = [None] * len(bm.verts); bm.verts.index_update(); kinds[c.index] = (0, 0)
    for k, row in enumerate(rows):
        for v in row: kinds[v.index] = (float(height(v.co.x, v.co.y) <= .005), 0.0) if k < RT - 1 else (0.0, 1.0)
    ob = _obj(bm, m, bevel=0, sharp=45); at_ = ob.data.color_attributes.new('kind', 'FLOAT_COLOR', 'POINT')
    for i, (u, w) in enumerate(kinds): at_.data[i].color = (u, w, 0, 1)
    # Lights of a city that nobody switched off, a road of them running to the edge and stopping.
    for _ in range(210):
        x, y = q.gauss(.6, .5), q.gauss(-.55, .42); h = height(x, y); a = math.atan2(y, x)
        if h > .01 and math.hypot(x, y) < rim(a) - .12: z = curve(x, y) + h * .32; box((.03, .03, q.uniform(.03, .13)), (x, y, z), CREAM(), bevel=.003); q.random() < .4 and ball(.011, (x, y, z + .13), lamp('#ffb04a', 6), n=6)
    r = stone('#8a6a5a', '#33231f', '#b8957a', 2.0)
    for _ in range(46): a = q.random() * math.tau; s = q.random(); d = Vector((math.cos(a), math.sin(a), 0)) * q.uniform(.2, 2.3) * (1 - .5 * s); boulder((d.x, d.y, -2.6 - 1.2 * s), .04 + .1 * q.random() ** 3, r, q.random() * 99, 3, .45)

# name: (model, frame in board px, px per unit, how far below the middle of the frame the model's origin lies)
MAP = {'map-anvil': (None, 96, 0, 0), 'map-tribunal': (lambda: tribunal(True), 112, 0, 0), 'map-harbour': (small, 112, 0, 0), 'map-ice': (ice, 96, 27, 0), 'map-core': (core, 144, 33, 0), 'map-wreck': (wreck, 104, 29, 0), 'map-concord': (concord, 180, 32, -34), **{f'map-rock-{i}': (globals()[f'rock{i}'], 96, 28.5, 0) for i in range(1, 7)}}
def setup(name):
    make, size, px, drop = MAP[name]
    if name == 'map-anvil': land(*ROCKS['home']); thrusters(); before = set(bpy.data.objects); import buildings; buildings.command(); bpy.context.view_layer.update(); [setattr(o, 'matrix_world', Matrix.Translation((-.2, .2, .0)) @ Matrix.Scale(2.3, 4) @ o.matrix_world) for o in set(bpy.data.objects) - before]; return daylight(size, size, 48, 42, PX * .212, 3)
    make()
    if name in ('map-tribunal', 'map-harbour'): return daylight(size, size, 56, 52, PX * .208, 3)
    stage(size, size, size / 2, size / 2 + drop, samples=int(os.environ.get('SPP', 96)), scale=float(os.environ.get('SCALE', 3)), ground=False, sun=4.4, exposure=.4, px=px)
