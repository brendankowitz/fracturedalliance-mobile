"""Whole rocks that belong to somebody. Same picture size and same 6 x 6 ground as the home rock, each with its own character.

Everything is stood on the ground or let into the cliff by measuring the rock first, so nothing floats and nothing is stuck on.
Directions: the viewer is towards -45 degrees, the far hills are at 135. Heights are down from the building ground.
"""
from rock import *
from forge import _hex, _obj
from mathutils import Matrix

FRONT, BACK = -math.pi / 4, 3 * math.pi / 4
out = lambda a: Vector((math.cos(a), math.sin(a), 0))
across = lambda a: Vector((-math.sin(a), math.cos(a), 0))
def swell(a, at, wide): d = (a - at + math.pi) % math.tau - math.pi; return math.exp(-(d / wide) ** 2)
def behind(x, y): return (y - x) / math.sqrt(2)   # how far towards the hills
def outside(x, y): return max(abs(x), abs(y))     # the building ground ends at 3
def blend(x, y, a, b): k = min(1, max(0, (outside(x, y) - 2.97) / .4)); return a + (b - a) * k * k * (3 - 2 * k)

def group(make, place, turn=0.0, lean=(0.0, 0.0), k=1.0):
    """Builds something about the origin, then stands it in its place. lean tips it forwards and sideways."""
    before = set(bpy.data.objects); make(); bpy.context.view_layer.update()
    m = Matrix.Translation(Vector(place)) @ Matrix.Rotation(turn, 4, 'Z') @ Matrix.Rotation(lean[0], 4, 'Y') @ Matrix.Rotation(lean[1], 4, 'X') @ Matrix.Scale(k, 4)
    for o in set(bpy.data.objects) - before: o.matrix_world = m @ o.matrix_world

def rubble(places, mat, r, seed=0, amp=.4):
    q = random.Random(seed)
    for p in places: boulder(p, r * q.uniform(.6, 1.35), mat, q.random() * 99, 3, amp)
def scree(top, edge, x, y, spread, n, r, mat, seed):
    q = random.Random(seed)
    for _ in range(n): u, v = x + q.gauss(0, spread), y + q.gauss(0, spread); outside(u, v) > 3.05 and math.hypot(u, v) < edge(math.atan2(v, u)) - .2 and boulder((u, v, top(u, v) + r * .1), r * q.uniform(.35, 1.2), mat, q.random() * 99, 3, .45)
def lantern(p, col='#ffb84a', r=.05, power=5): ball(r, p, lamp(col, power), n=14); cyl(r * .7, r * .6, (p[0], p[1], p[2] + r * .7), DARK(), n=12)
def glow(p, col, e, r=.2): l = bpy.data.lights.new('g', 'POINT'); l.color = _hex(col)[:3]; l.energy = e; l.shadow_soft_size = r; o = bpy.data.objects.new('g', l); bpy.context.collection.objects.link(o); o.location = p

# ---------------------------------------------------------------- the Chelk: a court cut into red rock
def kryll():
    def shape(x, y, z):
        if outside(x, y) < 3.02: return z
        step = .21; q = max(0, z) / step; f = q - math.floor(q); return (math.floor(q) + min(1, max(0, (f - .72) / .28))) * step + min(z, 0) if behind(x, y) > 1.2 else z  # benches, tier over tier
    top, edge, mat = land(21, [], ('#9a5a4e', '#4a2422', '#c98d76', 1.9), lambda a: .55 * swell(a, BACK, .8) + .12 * swell(a, 0, .3) + .12 * swell(a, -math.pi / 2, .3), shape, 170); cliff = surveyor()
    shell = paint('#8e1f33', .35, .3, .5, '#e08a6a'); dark = paint('#4a1024', .4, .34); gold = BRONZE(); deep = stone('#7a3a36', '#34161a', '#a8604f', 2.4); q = random.Random(9)
    # Horns along the rim, tallest at the back like the crest in Vex's portrait. Each grows out of a collar of broken rock.
    for i in range(23):
        a = BACK + (i - 11) * .235; back = swell(a, BACK, 1.0); r = edge(a) - .16 - .12 * (i % 2); p = out(a) * r; d = out(a + q.uniform(-.2, .2)); h = .32 + .46 * back * (1 if i % 2 else .7) + q.random() * .1; z = top(p.x, p.y) - .1
        if abs((a - FRONT + math.pi) % math.tau - math.pi) < .5: continue
        tube([tuple(p + Vector((0, 0, z))), tuple(p + d * h * .3 + Vector((0, 0, z + h * .5))), tuple(p + d * h * .28 + Vector((0, 0, z + h * .85))), tuple(p + d * h * .05 + Vector((0, 0, z + h * 1.2)))], .06 + .1 * h, dark if i % 3 else shell, True, .08)
        rubble([tuple(p + out(b) * .15 + Vector((0, 0, z + .1))) for b in (a, a + 2, a + 4)], deep, .085, i)
    # The bounds of the court: gilded posts with lamps, joined by a chain.
    posts = [Vector((-3.24, y, 0)) for y in (-2.1, -.35, 1.4)] + [Vector((x, 3.24, 0)) for x in (-1.4, .35, 2.1)]
    for p in posts: p.z = top(p.x, p.y) - .04; lathe([(.1, 0), (.1, .07), (.05, .12), (.04, .5), (.07, .54), (.07, .6), (.02, .64)], p, gold, 16, sharp=50); ball(.05, tuple(p + Vector((0, 0, .68))), lamp('#ff7a2a', 5), n=14)
    for u, v in ((0, 1), (1, 2), (3, 4), (4, 5)): m = (posts[u] + posts[v]) / 2; tube([tuple(posts[u] + Vector((0, 0, .55))), (m.x, m.y, m.z + .28), tuple(posts[v] + Vector((0, 0, .55)))], .016, gold, True)
    # Burrows: a crab lives in a hole, however grand it is. Lit from inside, rimmed, with a ledge and a hood.
    for n, (t, z, k) in enumerate(((-1.12, -.95, .85), (-.78, -1.75, 1.15), (-.52, -.85, .75), (.55, -1.05, .9), (.86, -1.95, 1.15), (1.2, -1.1, .8), (-.42, -2.75, .8), (.42, -2.9, .85), (1.12, -2.9, .7))):
        a = FRONT + t; d = out(a); s = across(a); r = max(cliff(a, z + .22 * k), cliff(a + .05 * k, z), cliff(a - .05 * k, z)); p = d * (r - .07) + Vector((0, 0, z)); face = (0, math.pi / 2, a)
        lathe([(.22 * k, -.45), (.24 * k, .1), (.3 * k, .12), (.31 * k, .06), (.31 * k, -.3)], p, deep, 28, face, sharp=50); torus(.25 * k, .035 * k, tuple(p + d * .12), gold, face); lathe([(0, 0), (.215 * k, 0)], tuple(p + d * .02), lamp('#ff8a2a', 1.5), 28, face)
        for b in (-.09, .09): box((.02, .025 * k, .42 * k), tuple(p + d * .05 + s * b * k - Vector((0, 0, .21 * k))), dark, (0, 0, a), .004)
        prism([(-.02, -.36 * k), (.26 * k, -.26 * k), (.34 * k, 0), (.26 * k, .26 * k), (-.02, .36 * k)], .05 * k, tuple(p + d * .02 + Vector((0, 0, .27 * k))), shell, (0, .28, a), .012); prism([(-.12, -.3 * k), (.2 * k, -.27 * k), (.2 * k, .27 * k), (-.12, .3 * k)], .05 * k, tuple(p + d * .05 - Vector((0, 0, .33 * k))), gold, (0, 0, a), .008)
        rubble([tuple(p + s * .36 * k * j + d * .02 + Vector((0, 0, u * k))) for j, u in ((-1, -.2), (1, -.15), (-1, .12), (1, .16))], deep, .11 * k, n); glow(tuple(p + d * .35), '#ff8a3a', 2.2 * k)
    # The banner of the court, hung from the front rim, and its seal.
    a = FRONT; d = out(a); s = across(a); zs = [-.02, -.35, -.8, -1.3, -1.85, -2.35]; rs = [max(cliff(a + w, z) for w in (-.09, 0, .09)) + .06 for z in zs]; rs[0] = max(rs[0], rs[1]); rs = [max(rs[max(0, i - 1):i + 2]) for i in range(len(rs))]
    for half, m, lift in ((.46, gold, 0), (.41, paint('#a01a34', .1, .6, 0), .02)):
        bm = bmesh.new(); rows = [[bm.verts.new(tuple(d * (r + lift + .02 * math.cos(j * 2.2)) + s * (half * j / 4) + Vector((0, 0, z - (0 if n < len(zs) - 1 else (.22 if abs(j) == 0 else .2 - abs(j) * .06)))))) for j in range(-4, 5)] for n, (z, r) in enumerate(zip(zs, rs))]
        for u, v in zip(rows, rows[1:]):
            for j in range(8): bm.faces.new((u[j], u[j + 1], v[j + 1], v[j]))
        o = _obj(bm, m, bevel=0, sharp=70); w = o.modifiers.new('w', 'SOLIDIFY'); w.thickness = .02
    p = d * (rs[2] + .06) + Vector((0, 0, -1.02)); lathe([(0, .05), (.2, .05), (.26, .03), (.28, 0), (0, 0)], tuple(p), gold, 32, (0, math.pi / 2, a), sharp=40); ball(.11, tuple(p + d * .06), plain('#e02040', .1, .08, Coat_Weight=1.0, Emission_Color=_hex('#ff2040'), Emission_Strength=.4), n=20); ring(8, .2, lambda x, y, b: ball(.022, tuple(p + d * .06 + s * x + Vector((0, 0, y))), gold, n=8))
    tube([tuple(d * (rs[0] + .06) + s * w + Vector((0, 0, .03))) for w in (-.58, .58)], .045, gold); [ball(.075, tuple(d * (rs[0] + .06) + s * w + Vector((0, 0, .03))), gold, n=14) for w in (-.6, .6)]
    # The bench itself, on the top tier.
    p = out(BACK) * (edge(BACK) - .62); p.z = top(p.x, p.y) - .05
    def bench():
        box((.6, 1.2, .16), (0, 0, 0), dark, bevel=.03); box((.42, .96, .2), (-.04, 0, .16), shell, bevel=.03); box((.46, 1.0, .03), (-.04, 0, .36), gold, bevel=.008); prism([(-.3, 0), (.3, 0), (.22, .46), (0, .66), (-.22, .46)], .09, (-.22, 0, .36), shell, (math.pi / 2, 0, math.pi / 2), .02); ball(.09, (-.16, 0, .72), lamp('#ff9a2a', 2), n=18); [ball(.05, (-.2, w, .4), gold, n=12) for w in (-.44, .44)]
    group(bench, p, FRONT)

# ---------------------------------------------------------------- the Hollum: a market that never quite unpacked
def hollum():
    def shape(x, y, z):
        wind = math.sin((x * .8 + y * 1.7) * 5 + 2.2 * noise.noise(Vector((x * .8, y * .8, 3)))); o = min(1, max(0, (outside(x, y) - 2.9) / .4)); return z * (1 - .25 * o) + .012 * wind * (1 + 1.4 * o)
    top, edge, mat = land(34, [], ('#b98f58', '#5e3f26', '#e0c08a', 1.1), lambda a: .4 * swell(a, BACK, .7) + .28 * swell(a, .25, .35) + .18 * swell(a, -1.9, .3), shape, 150); cliff = surveyor(); q = random.Random(4)
    wood = paint('#7a5230', .05, .7, .4, '#c09a6a'); rope = plain('#cdb27c', 0, .9); teal = paint('#1f7f7c', .05, .6, .1); cloth = paint('#d8c79c', .02, .7, 0); rust = paint('#a0532c', .4, .55, 1.2)
    # Somebody's old ship, sunk in the sand to its ribs and lived in ever since.
    def wreck():
        for i in range(8): r = .78 - abs(i - 3) * .06; tube([(i * .3 - 1.1, r * math.cos(t), r * math.sin(t) * .95) for t in (math.pi * j / 14 for j in range(15))], .035, rust if i % 3 else BRONZE())
        for t0, i0, i1, m in ((.12, 0, 4, VERD()), (.62, 0, 3, CREAM()), (1.1, 1, 5, rust), (1.6, 0, 4, VERD()), (2.1, 2, 6, CREAM()), (2.6, 1, 7, SLATE())):
            r = .76; t = t0 + .22; box(((i1 - i0) * .3, .36, .03), ((i0 + i1) * .15 - 1.1, r * math.cos(t), r * math.sin(t) * .95), m, (t - math.pi / 2, 0, 0), .01)
        lathe([(.77, 0), (.8, .05), (.8, .12), (.55, .3), (.2, .4), (0, .42)], (-1.12, 0, 0), CREAM(), 40, (0, -math.pi / 2, 0), sharp=40); torus(.2, .04, (-1.4, .1, .44), BRONZE(), (0, -math.pi / 2 + .5, 0)); ball(.17, (-1.38, .1, .43), lamp('#ffb84a', 1.6), (.5, 1, 1), 20)
        tube([(.1, .2, .6), (.1, .2, 1.05), (.18, .2, 1.18)], .055, DARK()); cyl(.09, .05, (.1, .2, 1.0), BRONZE(), n=18)
    p = Vector((-3.05, 3.5, 0)); p.z = top(p.x, p.y) - .24; group(wreck, p, -math.pi / 4 + math.pi / 2 + .1, (.09, .12), .92); scree(top, edge, p.x + .5, p.y + .2, .5, 20, .16, mat, 3); scree(top, edge, p.x - .4, p.y - .6, .4, 14, .16, mat, 5)
    # Stalls under striped awnings, along both far edges.
    def stall(m, seed):
        w = random.Random(seed)
        for u in (-.36, .36): tube([(-.2, u, 0), (-.2, u, .62)], .018, wood); tube([(.24, u, 0), (.24, u, .46)], .018, wood)
        for i in range(6): box((.56, .135, .02), (.03, (i - 2.5) * .135, .54), m if i % 2 else cloth, (0, .33, 0), .004); prism([(-.06, 0), (.06, 0), (.04, -.09), (-.04, -.09)], .012, (.3, (i - 2.5) * .135, .455), m if i % 2 else cloth, (math.pi / 2, 0, math.pi / 2), .002)
        box((.3, .74, .24), (.06, 0, 0), wood, bevel=.012); [ball(.05, (.06 + w.uniform(-.1, .1), w.uniform(-.3, .3), .26), plain(w.choice(['#e2520f', '#0fae9c', '#aebfe0', '#d8a020']), .1, .3), n=10) for _ in range(9)]
        lantern((.28, -.38, .42), '#ffc45a', .04)
    for x, y, t, m, n in ((-3.36, 1.15, 0, teal, 1), (-3.36, .2, .1, rust, 2), (.0, 3.36, -math.pi / 2, rust, 3), (1.0, 3.36, -math.pi / 2 + .08, teal, 4)): group(lambda: stall(m, n), (x, y, top(x, y) - .03), t)
    # Crates with nothing written on them. Ask Odo.
    for x, y, z, k in ((-3.35, -.65, 0, .34), (-3.4, -1.02, 0, .27), (-3.36, -.7, .34, .24), (1.95, 3.36, 0, .34), (2.3, 3.3, 0, .28), (1.98, 3.36, .34, .22)): c = q.choice([wood, VERD(), COPPER(), CREAM()]); g = top(x, y) + z - .02; w = q.uniform(-.3, .3); box((k, k, k), (x, y, g), c, (0, 0, w), .02); [box((k * 1.04, k * .12, k * 1.02), (x, y, g), DARK(), (0, 0, w + j), .005) for j in (0, math.pi / 2)]
    # Lamps on crooked poles, strung together all round the far rim.
    poles = []
    for i in range(9): a = BACK + (i - 4) * .42; r = edge(a) - .22; p = out(a) * r; p.z = top(p.x, p.y) - .05; h = .95 + .25 * swell(a, BACK, .8); tip = p + Vector((q.uniform(-.05, .05), q.uniform(-.05, .05), h)); tube([tuple(p), tuple(tip)], .026, wood, tip=.7); poles.append(tip)
    for u, v in zip(poles, poles[1:]):
        c = [u.lerp(v, k / 6) - Vector((0, 0, .26 * math.sin(math.pi * k / 6))) for k in range(7)]; tube([tuple(p) for p in c], .009, rope)
        for k, p in enumerate(c[1:-1]): ball(.036, tuple(p - Vector((0, 0, .045))), lamp(('#ffd24a', '#ff7a4a', '#7dffb0')[k % 3], 4), n=10)
    # The landing stage: planks on struts off the right-hand cliff, with a crane and a load in a net.
    a = .12; d = out(a); s = across(a); r = edge(a) - .3; base = -.06; turned = (0, 0, a)
    for i in range(9): box((.13, .86 + .06 * (i % 2), .045), tuple(d * (r + i * .145) + Vector((0, 0, base))), wood if i % 4 else CREAM(), turned, .008)
    for w in (-.32, .32):
        tube([tuple(d * (r - .1) + s * w + Vector((0, 0, base - .03))), tuple(d * (r + 1.24) + s * w + Vector((0, 0, base - .03)))], .035, wood); c = cliff(a + w * .22, -1.15); tube([tuple(d * (r + 1.05) + s * w + Vector((0, 0, base - .05))), tuple(d * (c - .05) + s * w + Vector((0, 0, -1.15)))], .035, wood); ball(.075, tuple(d * c + s * w + Vector((0, 0, -1.15))), STEEL(), n=12)
        tube([tuple(d * (r + 1.2) + s * w * 1.25 + Vector((0, 0, base))), tuple(d * (r + 1.2) + s * w * 1.25 + Vector((0, 0, base + .3)))], .03, wood); lantern(tuple(d * (r + 1.2) + s * w * 1.25 + Vector((0, 0, base + .34))), '#ffc45a', .045)
    m = d * (r + .3) + s * .3; arm = d * (r + 1.45) + s * -.62; tube([(m.x, m.y, base), (m.x, m.y, 1.0)], .045, BRONZE()); tube([(m.x, m.y, .9), (arm.x, arm.y, 1.15)], .035, BRONZE()); tube([(m.x, m.y, .45), tuple((m * .5 + arm * .5)[:2]) + (1.02,)], .022, BRONZE())
    tube([(arm.x, arm.y, 1.15), (arm.x, arm.y, -.35)], .01, rope); box((.3, .3, .26), (arm.x, arm.y, -.72), COPPER(), (0, 0, .5), .015); box((.2, .22, .2), (arm.x + .02, arm.y, -.46), VERD(), (0, 0, .9), .015)
    for b in range(4): c = math.tau * b / 4 + .3; tube([(arm.x, arm.y, -.2), (arm.x + .24 * math.cos(c), arm.y + .24 * math.sin(c), -.5), (arm.x + .2 * math.cos(c), arm.y + .2 * math.sin(c), -.74)], .009, rope, True)
    # Under the market, a town let into the cliff: cabins on props, each made of something else.
    homes = []
    for n, (t, z, w, m, roof) in enumerate(((-.98, -.95, .62, VERD(), rust), (-.55, -1.3, .74, CREAM(), teal), (-.1, -1.05, .66, rust, SLATE()), (.33, -1.45, .74, teal, COPPER()), (.74, -1.2, .6, CREAM(), rust), (-.3, -2.4, .62, SLATE(), VERD()), (.12, -2.55, .56, COPPER(), CREAM()))):
        a = FRONT + t; d, s = out(a), across(a); r = sorted(cliff(a + u, z + v) for u in (-.1, 0, .1) for v in (0, .2, .4))[6]; p = d * (r - .06) + Vector((0, 0, z)); homes.append((p, d, s, w))
        def cabin():
            h = .42; box((.9, w, h), (-.28, 0, 0), m, bevel=.015); [box((.012, .02, h), (.172, (i - 3) * w / 7, 0), DARK(), bevel=.002) for i in range(1, 6)]
            for i in range(5): box((.72, w * 1.16 / 5 * .94, .03), (-.06, (i - 2) * w * 1.16 / 5, h + .05), roof if i != n % 5 else BRONZE(), (0, .26, 0), .006)
            box((.03, .2, .19), (.172, -w * .2, .15), DARK(), bevel=.006); box((.02, .15, .14), (.186, -w * .2, .175), lamp('#ffb84a', 1.7), bevel=.004); box((.012, .02, .14), (.196, -w * .2, .175), DARK(), bevel=.002); box((.03, .15, .31), (.172, w * .22, .0), wood, bevel=.006); ball(.016, (.195, w * .27, .15), BRONZE(), n=8)
            for i in range(3): box((.09, w * 1.12, .03), (.22 + i * .1, 0, -.03), wood, bevel=.005)
            for u in (-.46, .46): tube([(.44, u * w, -.03), (-.02, u * w, -.46)], .026, wood); tube([(.44, u * w, -.03), (.44, u * w, .2)], .016, wood)
            tube([(.44, -.46 * w, .19), (.44, .46 * w, .19)], .012, rope); n % 2 or tube([(-.02, -w * .3, h), (-.02, -w * .3, h + .3), (.05, -w * .3, h + .36)], .035, DARK(), True); lantern((.3, w * .5, .33), '#ffc45a', .035)
        group(cabin, p, a); glow(tuple(p + d * .5 + Vector((0, 0, .2))), '#ffb04a', 1.3); rubble([tuple(p + s * u * w + d * v + Vector((0, 0, h))) for u, v, h in ((-.62, 0, .05), (.62, 0, .1), (-.58, -.04, .36), (.6, -.04, .4), (0, 0, -.42))], mat, .12, n)
    for u, v in ((0, 1), (1, 5), (2, 3), (3, 6), (3, 4)):  # ladders and washing between them
        p, q_ = homes[u][0] + homes[u][1] * .46 + homes[u][2] * homes[u][3] * .4, homes[v][0] + homes[v][1] * .46 - homes[v][2] * homes[v][3] * .4; mid = (p + q_) / 2 - Vector((0, 0, .12)) + homes[u][1] * .12; tube([tuple(p + Vector((0, 0, .2))), tuple(mid + Vector((0, 0, .2))), tuple(q_ + Vector((0, 0, .2)))], .009, rope, True)
        for k in (.3, .5, .7): c = p.lerp(q_, k) + homes[u][1] * .07 + Vector((0, 0, .05)); box((.015, .1, .14), tuple(c), (cloth, teal, rust)[int(k * 10) % 3], (0, 0, FRONT), .003)
    for t, z, l in ((-.75, -.05, 1.15), (.42, -.05, 1.5)):  # goods hung over the edge to keep cool
        a = FRONT + t; r = max(cliff(a, -v * .25) for v in range(0, 8)) + .14; p = out(a) * r; tube([tuple(out(a) * (edge(a) - .3) + Vector((0, 0, .06))), (p.x, p.y, .02), (p.x, p.y, -l)], .012, rope); ball(.17, (p.x, p.y, -l - .16), cloth, (1, 1, 1.2), 18); torus(.1, .02, (p.x, p.y, -l + .02), rope)

# ---------------------------------------------------------------- the Grund: a burial ground, and somebody awake in it
def grund():
    top, edge, mat = land(46, [], ('#7d6c97', '#35294c', '#a897c2', 1.3), lambda a: .5 * swell(a, BACK, .8), lambda x, y, z: blend(x, y, z, z * .55), 150); cliff = surveyor(); q = random.Random(12)
    basalt = stone('#5f5078', '#241b36', '#8a78a8', 3.2); pale = stone('#9484b4', '#463a62', '#c0b2d8', 3.0); teal = plain('#0fae9c', .05, .1, Transmission_Weight=.4, Coat_Weight=1.0, Emission_Color=_hex('#0fae9c'), Emission_Strength=.22)
    def pillar(p, r, h, m, lean=0.0, way=0.0): lathe([(r, -.3), (r, h - .03), (r * .86, h)], p, m, 6, (lean * math.sin(way), lean * math.cos(way), q.random()), sharp=20, bevel=.014)
    # The far hills are basalt: a stand of six-sided columns, stepping up like an organ.
    for i in range(-13, 14):
        for j in range(4):
            a = BACK + i * .076 + (j % 2) * .038; r = edge(a) - .16 - j * .235; p = out(a) * r
            if outside(p.x, p.y) < 3.17: continue
            tall = swell(i * .076, 0, .62); h = (.3 + .72 * tall) * (1 - j * .2) * q.uniform(.72, 1.1) + (.25 if i in (-6, 5) else 0); pillar((p.x, p.y, top(p.x, p.y)), .135, h, basalt if (i + j) % 3 else mat, .06, a)
    # And down the cliffs, in bunches that break off at different lengths.
    for t in (-1.42, -1.26, -1.1, -.94, -.8, .8, .94, 1.1, 1.26, 1.42):
        for j in range(3): a = FRONT + t + (j - 1) * .055; h = q.uniform(.6, 1.5) * (1.2 if j == 1 else .8); r = min(edge(a) - .02, max(cliff(a, -h * w) for w in (.5, .8, 1.05)) - .02); p = out(a) * r; lathe([(.02, 0), (.13, .12), (.135, h), (.11, h + .03)], (p.x, p.y, min(top(p.x, p.y), top(*(out(a) * (edge(a) - .1)).xy)) - h + .01), basalt if j % 2 else mat, 6, (0, 0, q.random()), sharp=20, bevel=.014)
    # Standing stones for Concord's dead. Each leans its own way, and each carries a splinter of light.
    for n, (x, y, h) in enumerate(((-3.3, -2.3, .62), (-3.34, -1.3, .8), (-3.3, -.35, .66), (-3.34, .6, .95), (-.6, 3.34, .95), (.35, 3.3, .68), (1.3, 3.34, .84), (2.25, 3.3, .6))):
        z = top(x, y); w = .19; t = 0 if x < -3 else -math.pi / 2
        def menhir():
            o = box((.2, .34, h), (0, 0, -.12), pale, bevel=.05, taper=.72); s = o.modifiers.new('s', 'SUBSURF'); s.subdivision_type = 'SIMPLE'; s.levels = s.render_levels = 5; g = bpy.data.textures.new('t', 'CLOUDS'); g.noise_scale = .22; k = o.modifiers.new('d', 'DISPLACE'); k.texture = g; k.strength = .09; k.texture_coords = 'GLOBAL'
            lathe([(.035, -.05), (.04, .07), (.0, .13)], (.09, 0, h * .55), teal, 6, (0, 1.2, 0), sharp=8, bevel=.003); torus(.085, .012, (.1, 0, h * .55), BRONZE(), (0, math.pi / 2 - .1, 0), 24)
        group(menhir, (x, y, z), t, (q.uniform(-.1, .1), q.uniform(-.14, .14))); rubble([(x + .2 * math.cos(b), y + .2 * math.sin(b), z) for b in (1, 2.6, 4.1, 5.4)], mat, .07, n)
    def crystals(p, d, n, size, seed):
        w = random.Random(seed)
        for _ in range(n): h = size * w.uniform(.5, 1.25); v = (d + Vector((w.uniform(-.5, .5), w.uniform(-.5, .5), w.uniform(-.3, .5)))).normalized(); c = Vector(p) + Vector([w.uniform(-.14, .14) * size * 2 for _ in range(3)]); lathe([(h * .16, -.12), (h * .18, h * .62), (h * .03, h), (0, h * 1.01)], tuple(c), teal, 6, v.to_track_quat('Z', 'Y').to_euler(), sharp=8, bevel=.004)
    for a, s, n in ((BACK - .5, .5, 7), (BACK + .56, .56, 7), (.35, .36, 6), (-1.95, .36, 6)): p = out(a) * (edge(a) - .22); crystals((p.x, p.y, top(p.x, p.y)), Vector((0, 0, 1)) + out(a) * .3, n, s, int(a * 10)); glow((p.x, p.y, top(p.x, p.y) + .5), '#20e0c8', 2.5)
    # The face in the front cliff. It is the size of a street, and asleep.
    a = FRONT; d, s = out(a), across(a); r0 = max(cliff(a + t, z) for t in (-.12, 0, .12) for z in (-1.2, -1.7, -2.2)); face = stone('#8a78a6', '#3a2d54', '#b3a3cc', 1.7)
    def lump(u, v, f, r, sc, seed, m=face, amp=.15, tilt=0.0): o = boulder(tuple(d * (r0 + f) + s * u + Vector((0, 0, v))), r, m, seed, 5, amp); o.scale = sc; o.rotation_euler = (tilt, 0, a)
    lump(0, -1.75, -.42, .98, (.62, 1.0, 1.22), 5.2, amp=.1)
    for w in (-1, 1):
        lump(w * .4, -1.2, .1, .36, (.7, 1.25, .5), 2 + w, amp=.18, tilt=w * -.16); lump(w * .5, -1.93, .0, .33, (.7, .95, .95), 6 + w); lump(w * .37, -1.51, .06, .19, (.7, 1.35, .62), 12 + w, amp=.06); lump(w * .92, -1.7, -.32, .24, (.7, .8, 1.5), 9 + w)
        o = lathe([(.17, -.012), (.17, .012)], tuple(d * (r0 + .165) + s * w * .37 + Vector((0, 0, -1.57))), lamp('#ff9a14', 1.1), 24, (0, .12, a)); o.scale = (.42, 1.15, 1)   # the eye, open by a finger
    lump(0, -1.72, .27, .17, (1.0, .95, 2.1), 7.7, amp=.12); lump(0, -2.27, .12, .25, (.8, 1.75, .42), 3.1, amp=.12); lump(0, -2.5, .1, .25, (.8, 1.5, .45), 4.4, amp=.12); lump(0, -2.86, .0, .36, (.8, 1.25, .7), 8.8)
    for i in range(9): u = (i - 4) * .2; crystals(tuple(d * (r0 - .12 - abs(u) * .15) + s * u + Vector((0, 0, -.86 - abs(u) * .28))), d * .6 + Vector((0, 0, 1)) + s * u * .7, 2, .36, 50 + i)

# ---------------------------------------------------------------- Tribunal: the largest piece of Concord, and its courthouse
def stoneware(): return paint('#cfc3aa', .04, .62, .35, '#efe6d2', .7)
def column(x, y, z, h, m, broken=False):
    box((.2, .2, .05), (x, y, z), m, bevel=.01); prof = [(.085, .05), (.07, .09), (.066, h * .5), (.058, h - .09), (.08, h - .05)]; o = lathe(prof if not broken else prof[:3] + [(.062, h - .02), (.03, h + .03)], (x, y, z), m, 20, sharp=40)
    for i in range(10): t = math.tau * i / 10; box((.012, .022, h - .2), (x + .066 * math.cos(t), y + .066 * math.sin(t), z + .1), paint('#a89c84', .04, .7), (0, 0, t), .003)
    if not broken: box((.19, .19, .05), (x, y, z + h - .05), m, bevel=.01)

def courthouse():
    """The middle of it: steps, eight columns, a pediment with the scales, and a dome that has lost a third of itself. Faces +x."""
    m = stoneware(); g = BRONZE(); v = VERD(); warm = lamp('#ffb04a', 2.2)
    for i in range(4): box((1.5 - i * .12, 2.3 - i * .1, .07), (-.04 - i * .02, 0, i * .07), m, bevel=.01)
    z = .28; box((.8, 1.8, .72), (-.36, 0, z), m, bevel=.02)
    for y in (-.62, -.2, .2, .62): box((.03, .2, .42), (.05, y, z + .06), DARK(), bevel=.01); box((.02, .13, .34), (.063, y, z + .09), warm, bevel=.006)
    for i in range(8): column(.42, (i - 3.5) * .265, z, .68, m)
    for y in (-.93, .93): column(.17, y, z, .68, m)
    box((.98, 2.1, .1), (.06, 0, z + .68), m, bevel=.012); box((1.02, 2.14, .035), (.06, 0, z + .78), g, bevel=.006)
    prism([(-1.08, 0), (1.08, 0), (0, .5)], .8, (-.26, 0, z + .81), m, (math.pi / 2, 0, math.pi / 2), .014); prism([(-.84, 0), (.84, 0), (0, .39)], .02, (.545, 0, z + .845), paint('#8f8470', .04, .7), (math.pi / 2, 0, math.pi / 2), .004)
    rise = math.atan2(.5, 1.08); span = math.hypot(.5, 1.08); tile = paint('#4f8f80', .35, .5)
    for s in (-1, 1):  # copper roofing, laid in strips, with a few gone
        for i in range(7): (s, i) in ((1, 4), (-1, 1)) or box((.7, span / 7 * .96, .03), (.12, s * 1.08 * (1 - (i + .5) / 7), z + .815 + .5 * (i + .5) / 7), tile, (-s * rise, 0, 0), .006)
    tube([(-.24, 0, z + 1.33), (.5, 0, z + 1.33)], .025, g)
    # The scales: one pan hangs lower than the other.
    f = .58; tube([(f, 0, z + .86), (f, 0, z + 1.17)], .018, g); tube([(f, -.27, z + 1.13), (f, .27, z + 1.07)], .016, g); ball(.032, (f, 0, z + 1.17), g, n=10)
    for y, h in ((-.27, 1.13), (.27, 1.07)): [tube([(f, y, z + h), (f, y + u, z + h - .1)], .006, g) for u in (-.05, .05)]; ball(.075, (f, y, z + h - .12), g, (.6, 1, .4), 12)
    # The drum and dome. Panels are missing, and the ribs show through.
    lathe([(.52, 0), (.52, .05), (.45, .07), (.45, .26), (.5, .28), (.5, .33)], (-.5, 0, z + .8), m, 40, sharp=40); ring(12, .455, lambda x, y, a: box((.03, .07, .13), (x - .5, y, z + .9), warm if int(a * 2) % 3 else DARK(), (0, 0, a), .004)); R = .46; base = z + 1.12
    for k in range(12):
        a = math.tau * k / 12; tube([(-.5 + R * math.cos(t) * math.cos(a), R * math.cos(t) * math.sin(a), base + R * .92 * math.sin(t)) for t in (math.pi / 2 * i / 12 for i in range(13))], .012, g)
        for j in range(4):
            if (k in (10, 11, 0) and j > 0) or (k in (1, 9) and j > 1) or (k == 5 and j == 2): continue
            t0, t1 = math.pi / 2 * j / 4, math.pi / 2 * (j + 1) / 4; bm = bmesh.new(); n = 6; grid = [[bm.verts.new((-.5 + R * .99 * math.cos(t) * math.cos(b), R * .99 * math.cos(t) * math.sin(b), base + R * .91 * math.sin(t))) for b in (a + math.tau / 12 * u / n for u in range(n + 1))] for t in (t0 + (t1 - t0) * w / n for w in range(n + 1))]
            for u in range(n):
                for w in range(n): bm.faces.new((grid[u][w], grid[u][w + 1], grid[u + 1][w + 1], grid[u + 1][w]))
            bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-4); o = _obj(bm, v if (k + j) % 5 else paint('#6fae98', .3, .5), bevel=0, sharp=70); s = o.modifiers.new('s', 'SOLIDIFY'); s.thickness = .02
    for u in (.12, .3): torus(R * math.cos(math.asin(u * 2.4 if u < .4 else .9)), .012, (-.5, 0, base + R * .92 * u * 2.4), g)
    cyl(.07, .05, (-.5, 0, base + .4), g, n=16); tube([(-.5, 0, base + .44), (-.5, 0, base + .66)], .014, g); glow((-.5, 0, base + .12), '#ffb04a', 5, .1)
    for y in (-.8, .8): prism([(-.13, 0), (.13, 0), (.13, -.5), (0, -.6), (-.13, -.5)], .02, (.53, y, z + .7), paint('#a01a34', .1, .6, 0), (math.pi / 2, 0, math.pi / 2), .004)   # Vex's banners

def arcade(bays, standing, seed):
    """A wing: a wall with lit windows behind a row of columns. Past `standing` bays the roof is gone and the columns are stumps. Runs along +y, faces +x."""
    q = random.Random(seed); m = stoneware(); w = .3
    for i in range(3): box((.86 - i * .1, bays * w + .1 - i * .06, .06), (0, bays * w / 2, i * .06), m, bevel=.01)
    for i in range(bays):
        y = (i + .5) * w; h = .66 if i < standing else max(.12, .66 - (i - standing + 1) * .15 + q.uniform(-.08, .08)); box((.12, w * 1.01, h), (-.2, y, .18), m, bevel=.012)
        if h > .4: box((.03, .14, .26), (-.14, y, .28), DARK(), bevel=.006); (i % 3 != 1) and box((.02, .1, .2), (-.127, y, .31), lamp('#ffb04a', 1.8), bevel=.004)
        column(.2, y, .18, .62 if i < standing else max(.16, h * .85 + q.uniform(-.06, .1)), m, i >= standing)
    L = standing * w; box((.66, L + .04, .09), (0, L / 2, .8), m, bevel=.012); box((.7, L + .06, .03), (0, L / 2, .89), BRONZE(), bevel=.005); prism([(-.36, 0), (.36, 0), (0, .16)], L, (0, L, .92), paint('#5f8f84', .3, .5), (math.pi / 2, 0, 0), .01)

def tribunal(grand=False):
    """grand swells the courthouse and drops its wings, so that it can still be read at the size of a stamp."""
    def shape(x, y, z):
        o = outside(x, y)
        if o < 3.02: return z
        drift = .42 * min(1, (o - 3.02) / .5) * (.5 + .5 * swell(math.atan2(y, x), BACK, 1.0)) * (.4 + .9 * noise.fractal(Vector((x * .9, y * .9, 7)), 1, 2, 2)); return blend(x, y, z, z * .22 + max(-.05, drift))
    top, edge, mat = land(58, [], ('#8d8790', '#3c3a46', '#c3bdc0', 1.25), lambda a: 1.4 * swell(a, BACK, .62) + .5 * swell(a, BACK - .8, .3) + .5 * swell(a, BACK + .8, .3) + .1, shape, 170); cliff = surveyor(); q = random.Random(2); m = stoneware()
    group(courthouse, (-2.1, 2.1, -.3) if grand else (-3.32, 3.32, -.24), FRONT, (.03, -.09 if grand else -.045), 1.75 if grand else .8)
    # The wings follow the two far edges of the ground and founder as they go.
    def wing(seed, standing, place):
        before = set(bpy.data.objects); arcade(8, standing, seed); bpy.context.view_layer.update()
        for o in set(bpy.data.objects) - before: o.matrix_world = Matrix.Translation(Vector(place[0])) @ place[1] @ o.matrix_world
    grand or wing(3, 5, ((-3.55, 2.5, -.05), Matrix.Rotation(.055, 4, 'X') @ Matrix.Scale(-1, 4, (0, 1, 0)))); grand or wing(8, 4, ((-2.5, 3.55, -.05), Matrix.Rotation(.07, 4, 'Y') @ Matrix.Rotation(-math.pi / 2, 4, 'Z')))
    # Earth heaped against it, thickest at the ends, and pieces of it lying about.
    for x, y, n, r in ((-3.5, .3, 10, .13), (-3.5, -.4, 9, .1), (-.3, 3.5, 10, .13), (.5, 3.5, 9, .1), (-4.2, 2.5, 9, .2), (-2.5, 4.2, 9, .2), (-4.1, 3.9, 6, .2), (-3.9, 4.1, 6, .2), (-2.35, 3.25, 8, .12), (-3.25, 2.35, 8, .12)): scree(top, edge, x, y, .28, n, r, mat, int(x * 10 + y))
    for x, y, t, l in ((-3.3, -1.25, .5, .5), (1.35, 3.3, 2.2, .45), (-3.45, -1.9, 2.6, .3), (2.2, 3.4, .4, .32)): z = top(x, y) + .05; c, k = math.cos(t), math.sin(t); tube([(x, y, z), (x + c * l, y + k * l, z + .02)], .068, m); box((.2, .2, .06), (x - c * .06, y - k * .06, z - .08), m, (0, .3, t), .01)
    for x, y, lean in ((-3.28, -2.45, .16), (2.75, 3.28, -.1), (3.3, -1.6, .08)):  # street lamps, two of them still lit
        z = top(x, y) - .06
        def post(): lathe([(.07, 0), (.07, .05), (.03, .1), (.024, .72)], (0, 0, 0), DARK(), 14, sharp=40); tube([(0, 0, .7), (0, 0, .82), (.1, 0, .86), (.17, 0, .8)], .018, DARK(), True); ball(.055, (.17, 0, .75), lamp('#ffd890', 5 if lean != .16 else .3), n=14)
        group(post, (x, y, z), FRONT, (lean, lean)); lean != .16 and glow((x, y, z + .7), '#ffd090', 3)
    # The city underneath: floors, arches and a broken main, cut through when the world came apart.
    brick = paint('#a08a78', .03, .8, .2, '#d8c8b0', .6)
    for n, (t, z, k) in enumerate(((-.96, -1.0, .95), (-.62, -1.12, 1.15), (-.22, -1.2, 1.25), (.2, -1.2, 1.25), (.6, -1.12, 1.15), (.95, -1.0, .95), (.02, -2.4, 1.0))):
        a = FRONT + t; d, s = out(a), across(a); r = sorted(cliff(a + u, z + v) for u in (-.1, 0, .1) for v in (-.35, 0, .3))[7]; p = d * (r - .06) + Vector((0, 0, z))
        def arch():
            box((.8, .9, .1), (-.27, 0, -.42), brick, bevel=.015); [box((.72, .15, .42), (-.25, u, -.32), brick, bevel=.015) for u in (-.33, .33)]
            for i in range(9): b = math.pi * i / 8; box((.72, .125, .15), (-.25, .32 * math.cos(b), .08 + .32 * math.sin(b)), m if i == 4 else brick, (b - math.pi / 2, 0, 0), .012)
            box((.02, .56, .72), (-.2, 0, -.34), plain('#0c0a10', 0, 1)); box((.7, .98, .2), (-.32, 0, .38), brick, bevel=.03); box((.8, 1.02, .05), (-.3, 0, .57), m, bevel=.01)
            if n in (1, 4, 6): lathe([(.0, 0), (.12, 0)], (-.16, 0, -.04), lamp('#ffb04a', 1.6), 20, (0, math.pi / 2, 0)); glow((.2, 0, 0), '#ffb04a', 1.6)
        group(arch, p, a, (q.uniform(-.06, .06), q.uniform(-.08, .08)), k); rubble([tuple(p + s * u * k + Vector((0, 0, v * k)) + d * w) for u, v, w in ((-.46, -.3, .05), (.46, -.25, .05), (-.4, .32, .02), (.42, .3, .02), (0, -.5, .14))], mat, .13 * k, n)
    a = FRONT - .22; d, s = out(a), across(a); r = cliff(a, -1.7); ice = plain('#bfeaff', 0, .12, Transmission_Weight=.35, IOR=1.3, Coat_Weight=1.0, Emission_Color=_hex('#9fd8ff'), Emission_Strength=.12)
    for i in range(15): u = (i - 7) * .036; z0 = -1.62; h = .5 + .9 * math.exp(-(u / .13) ** 2) * q.uniform(.7, 1.1); c = max(cliff(a + u / r, z0 - w) for w in (0, .3, .6)); tube([tuple(d * (c - .02 + .0) + s * u + Vector((0, 0, z0))), tuple(d * (c + .1) + s * u + Vector((0, 0, z0 - h * .3))), tuple(d * (c + .08) + s * u + Vector((0, 0, z0 - h)))], .05, ice, True, .1)   # the frozen sea still drips out of the drains
    for t, z in ((-.78, -1.75), (.78, -1.7), (.2, -2.95)): a = FRONT + t; d = out(a); r = cliff(a, z); lathe([(.12, -.4), (.12, .22), (.15, .23), (.15, .3), (.1, .3), (.1, 0), (0, 0)], tuple(d * (r - .08) + Vector((0, 0, z))), paint('#6f7f86', .5, .5, 1.3), 24, (0, math.pi / 2, a), sharp=40)

LANDS = {'rival-kryll': kryll, 'rival-hollum': hollum, 'rival-grund': grund, 'tribunal': tribunal}
def setup(name): LANDS[name](); daylight()
