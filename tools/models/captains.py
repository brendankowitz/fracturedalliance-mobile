"""The six captains you can sign on as. Same studio as the ambassadors in faces.py: the viewer stands at +x, and +y is the viewer's right.

A head is melted together first and then measured, so that lips, brows, straps and stubble lie on the face and not in front of it.
"""
from faces import *
from forge import _hex, _mix, _ramp, _noise, _new, _obj
from mathutils import Quaternion
from mathutils.bvhtree import BVHTree

def skin(color, deep, blush='#c8503c'):
    m, t, b = _new('skin'); L = t.links.new; col = _mix(t, _hex(deep), _hex(color), _ramp(t, _noise(t, 1.9, 5), .22, .52)); ao = t.nodes.new('ShaderNodeAmbientOcclusion'); ao.inputs['Distance'].default_value = .3; ao.samples = 6; col = _mix(t, _hex(deep), col, _ramp(t, ao.outputs['AO'], .15, .8)); col = _mix(t, col, _hex(blush), _ramp(t, _noise(t, 2.3, 3), .56, .95)); L(col, b.inputs['Base Color'])
    b.inputs['Roughness'].default_value = .46; b.inputs['Coat Weight'].default_value = .12; b.inputs['Coat Roughness'].default_value = .35; b.inputs['Subsurface Weight'].default_value = .22; b.inputs['Subsurface Radius'].default_value = (.22, .08, .05)
    p = t.nodes.new('ShaderNodeBump'); p.inputs['Strength'].default_value = .22; p.inputs['Distance'].default_value = .02; L(_noise(t, 22, 6), p.inputs['Height']); L(p.outputs[0], b.inputs['Normal']); return m
def cloth(color, sheen=.5): return plain(color, 0, .8, Sheen_Weight=sheen)
def weave(color, second, scale=9):
    m, t, b = _new('weave'); L = t.links.new; c = t.nodes.new('ShaderNodeTexCoord'); k = t.nodes.new('ShaderNodeTexChecker'); k.inputs['Scale'].default_value = scale; k.inputs['Color1'].default_value = _hex(color); k.inputs['Color2'].default_value = _hex(second); L(c.outputs['Generated'], k.inputs['Vector']); L(k.outputs[0], b.inputs['Base Color']); b.inputs['Roughness'].default_value = .85; b.inputs['Sheen Weight'].default_value = .4; return m

class Head:
    """A face to hang things on. at(y, z) is the point on its surface straight ahead of the viewer; round_(a, z) is the point at an angle round from the nose."""
    def __init__(self, mat, wide=.84, long=1.0, jaw=.62, chin=.2, nose=.2, bridge=.12, cheek=.3, ears=.2, lift=0.0, extra=()):
        self.mat, self.eyes = mat, []
        parts = [(1, (0, 0, .28), (.88, wide, .84 * long)), (jaw, (.2, 0, -.42 * long), (1.05, 1.08, .8)), (chin * 1.2, (.55, 0, -.72 * long), (1.05, 1.4, .85)), (.4, (-.05, 0, -1.0), (1, 1, 1.5))]
        for s in (-1, 1): parts += [(cheek, (.56, s * .4, -.18), (.95, .95, .75)), (.2, (.7, s * .33, .42), (.9, 1.5, .45)), (ears, (-.04, s * (wide + .03), .1), (.55, .42, 1.15)), (ears * .5, (.0, s * (wide + .06), -.12), (.6, .5, .9)), (nose * .52, (.93, s * nose * .62, -.1 + lift), (1, .85, .75))]
        parts += [(nose, (.98 + nose * .28, 0, -.04 + lift), (1.05, .8, .75)), (bridge, (.86, 0, .2 + lift), (1, .75, 1.7)), *extra]; self.flesh = flesh(parts, mat, .026, 8); self.measure()
    def measure(self):
        bpy.context.view_layer.update(); o = self.flesh.evaluated_get(bpy.context.evaluated_depsgraph_get()); me = o.to_mesh(); self.tree = BVHTree.FromPolygons([o.matrix_world @ v.co for v in me.vertices], [tuple(p.vertices) for p in me.polygons]); o.to_mesh_clear()
    def ray(self, o, d): p = self.tree.ray_cast(Vector(o), Vector(d))[0]; return p if p else Vector(o) + Vector(d) * 3
    def at(self, y, z, lift=0.0): p = self.ray((3, y, z), (-1, 0, 0)); return Vector((p.x + lift, y, z))
    def round_(self, a, z, lift=0.0, x=0.0): d = Vector((math.cos(a), math.sin(a), 0)); p = self.ray(Vector((x, 0, z)) + d * 3, -d); return p + d * lift
    def patch(self, top, low, y0, y1, mat, lift=.012, n=26, m=8):
        """Lies on the face between two curves z = top(y) and z = low(y)."""
        bm = bmesh.new(); g = [[bm.verts.new(self.at(y, low(y) + (top(y) - low(y)) * j / m, lift)) for j in range(m + 1)] for y in (y0 + (y1 - y0) * i / n for i in range(n + 1))]
        for i in range(n):
            for j in range(m): bm.faces.new((g[i][j], g[i + 1][j], g[i + 1][j + 1], g[i][j + 1]))
        return _obj(bm, mat, bevel=0, sharp=80)
    def eye(self, s, iris, r=.2, z=.2, y=.36, look=(1, 0, 0), open_=1.0, sad=0.0, shade=None):
        p = Vector((self.at(s * y, z).x - r * .52, s * y, z)); eye(tuple(p), r, iris, .12, look, 1.0, '#efe6d6'); m = shade or self.mat; self.eyes.append(p); open_ -= lid(s) * (open_ + 1.1)
        for way, amax, k in ((1, 1.52 - .5 * open_, 1.23 if 0 < lid(s) < 1 else 1.13), (-1, 1.02 + .1 * (1 - open_), 1.1)):
            axis = Vector((.12, s * sad * way, way)).normalized(); o = lathe([(r * k * math.sin(amax * i / 12), r * k * math.cos(amax * i / 12)) for i in range(13)] + [(r * (k - .1) * math.sin(amax), r * (k - .1) * math.cos(amax))], tuple(p), m, 40, axis.to_track_quat('Z', 'Y').to_euler(), sharp=60)
    def brow(self, s, color, z=.52, y0=.14, y1=.62, arch=.06, tilt=0.0, thick=.034, seed=1, n=26):
        q = random.Random(seed); m = plain(color, 0, .75, Sheen_Weight=.4)
        for i in range(n): t = i / (n - 1); y = y0 + (y1 - y0) * t; h = z + arch * math.sin(math.pi * t) + tilt * (t - .5) + q.uniform(-.02, .02); a = self.at(s * y, h, .005); b = self.at(s * (y + .09), h + .035 + .02 * q.random() - .05 * t, .035); tube([tuple(a), tuple((a + b) / 2 + Vector((.03, 0, .015))), tuple(b)], thick * (1 - .45 * t), m, True, .25)
    def lips(self, color, z=-.44, w=.26, smile=.05, open_=0.0, full=.045, skew=0.0, teeth=None):
        """skew lifts the viewer's right corner. open_ is how far the lips part in the middle."""
        m = plain(color, 0, .4, Coat_Weight=.25, Subsurface_Weight=.15); mid = lambda y: z + smile * (y / w) ** 2 * 2 + skew * y / w; gap = lambda y: open_ * max(0, 1 - (y / w) ** 2) ** .6
        self.patch(lambda y: mid(y) + gap(y) * .5 + .012, lambda y: mid(y) - gap(y) * .5 - .012, -w, w, plain('#1c0608', 0, .5), .012)
        if teeth: self.patch(lambda y: mid(y) + gap(y) * .5, lambda y: mid(y) + gap(y) * (.5 - .72 * teeth), -w * .86, w * .86, plain('#f1e8d6', 0, .2, Coat_Weight=.6), .024); [tube([tuple(self.at(y, mid(y) + gap(y) * .5, .025)), tuple(self.at(y, mid(y) + gap(y) * (.52 - .72 * teeth), .025))], .0045, plain('#8a7a66', 0, .8)) for y in (w * .86 * k / 4 for k in range(-3, 4))]
        for k, f in ((1, .8), (-1, 1.0)): ys = [w * (i / 10 - 1) for i in range(21)]; o = tube([tuple(self.at(y, mid(y) + k * (gap(y) * .5 + full * .55 * (1 - .5 * abs(y / w))), .008)) for y in ys], full * f, m, True); [setattr(p, 'radius', .3 + .7 * math.sin(math.pi * i / 20) ** .7) for i, p in enumerate(o.data.splines[0].points)]
        for s in (-1, 1): c = self.at(s * (w + .035), mid(s * w), -.005); ball(.035, tuple(c), self.mat, (.8, 1, 1.3), 14)
    def stubble(self, color, n=420, seed=3, top=-.3, width=1.15, clear=.33, length=.03):
        q = random.Random(seed); m = plain(color, 0, .8)
        for _ in range(n):
            a = q.uniform(-width, width); z = q.uniform(-.95, top); p = self.round_(a, z, 0, .1)
            if abs(p.y) < clear and -.62 < z < -.3: continue
            d = Vector((math.cos(a), math.sin(a), -.6)); tube([tuple(p), tuple(p + d * length * q.uniform(.5, 1.3))], .0075, m, tip=.3)
    def band(self, z, r, mat, tilt=0.0, lift=.03, n=48, a0=0, a1=math.tau, flat=1.0): return tube([tuple(self.round_(a0 + (a1 - a0) * i / n, z + tilt * math.cos(a0 + (a1 - a0) * i / n), lift)) for i in range(n + 1)], r, mat)

def shoulders(mat, neck=.62, wide=1.0, z=-1.28, collar=None):
    prof = [(1.78 * wide, -3.2), (1.7 * wide, -2.35), (1.5 * wide, -1.82), (1.05 * wide, -1.5), (neck + .06, z), (neck, z + .05)]
    for _ in range(3): prof = [prof[0]] + [(a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t) for a, b in zip(prof, prof[1:]) for t in (.25, .75)] + [prof[-1]]   # rounds the shoulders off
    lathe(prof, (-.18, 0, 0), mat, 72, sharp=80)
def seam(points, mat, r=.018): tube(points, r, mat, True)
def button(p, mat, r=.05): lathe([(r, 0), (r, r * .4), (r * .6, r * .6), (0, r * .6)], p, mat, 20, (0, 1.25, 0), sharp=40)
def on_chest(y, z, wide=1.0):
    """The front of the jacket, at a height."""
    prof = ((-3.2, 1.78), (-2.35, 1.7), (-1.82, 1.5), (-1.5, 1.05), (-1.28, .7)); r = next(r0 + (r1 - r0) * (z - z0) / (z1 - z0) for (z0, r0), (z1, r1) in zip(prof, prof[1:]) if z <= z1) * wide; return Vector((-.18 + math.sqrt(max(.01, r * r - y * y)), y, z))
def leaf(p, way, size, mat, roll=0.0):
    bm = bmesh.new(); n = 8; g = []
    for i in range(n + 1): t = i / n; w = .32 * math.sin(math.pi * t ** .8) * (1 - t * .25); g.append([bm.verts.new((s * w * size, .14 * size * abs(s) * w * 3 - .25 * size * t * t, t * size)) for s in (-1, -.5, 0, .5, 1)])
    for u, v in zip(g, g[1:]):
        for j in range(4): bm.faces.new((u[j], u[j + 1], v[j + 1], v[j]))
    e = Vector(way).to_track_quat('Z', 'Y'); q = e @ Quaternion((0, 0, 1), roll); return _obj(bm, mat, p, q.to_euler(), bevel=0, sharp=80)

def shine(p, r, way, s):
    """A streak of light on its way across a goggle."""
    if 'flash' not in POSE: return
    e = Vector((1, 0, 0)); x = POSE['flash'] + s * .03
    for off, w in ((0, .035), (.075, .014)):
        pts = []
        for i in range(-8, 9): u = i / 8 * .85; y, z = x + off + u * r * .45, u * r; d = r * r - y * y - z * z; d > 0 and pts.append(tuple(Vector(p) + Vector((.45 * math.sqrt(d) * .9 + .1 - z * .32, y, z))))
        if len(pts) > 2: tube(pts, w, lamp('#fff2d8', 5))

def racer():
    """Leather helmet, goggles up, scarf flying even indoors."""
    s_ = skin('#9a5e3a', '#4a2415'); h = Head(s_, .8, 1.0, .6, .19, .19, .12, .29, lift=.02); hide_ = paint('#7a2f22', .05, .5, .7, '#c98a62', .5); g = BRONZE(); cream = paint('#d9cba6', .05, .55, .3)
    for s in (-1, 1): h.eye(s, '#7a4a18', .205, .2, .35, (1, s * -.02 + .06, .02), 1.0); h.brow(s, '#1d100b', .43 + (s > 0) * .04, arch=.07, tilt=.04, seed=s + 3)
    h.lips('#8a3a2e', -.45, .33, .085, .15, .036, .03, teeth=1.0)
    # The helmet follows the skull, with its edge rolled and a racing stripe over the top.
    bm = bmesh.new(); rows = []
    for i in range(33):
        t = i / 32; row = []
        for j in range(65):
            a = math.tau * j / 64; low = .56 - 1.18 * min(1, max(0, (abs((a + math.pi) % math.tau - math.pi) - .86) / .5)) ** .8; z0 = low; th = math.pi / 2 * t; x, y = math.cos(a) * math.cos(th), math.sin(a) * math.cos(th); zt = 1.2; base = h.round_(a, z0, .06); k = math.cos(th) ** .85; row.append(bm.verts.new((base.x * k, base.y * k * (1 + .1 * math.sin(th * 2)), z0 + (zt - z0) * math.sin(th))))
        rows.append(row)
    for u, v in zip(rows, rows[1:]):
        for j in range(64): bm.faces.new((u[j], u[j + 1], v[j + 1], v[j]))
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-4); o = _obj(bm, hide_, bevel=0, sharp=70); m = o.modifiers.new('s', 'SOLIDIFY'); m.thickness = .05; m.offset = 1
    top = lambda a, th: (Vector((h.round_(a, .56, .06).x * math.cos(th) ** .85, 0, .56 + .64 * math.sin(th))))
    for off in (-.1, .1): tube([(p.x + .055 * math.cos(t), off, p.z + .055 * math.sin(t) + .005) for t, p in ((t, top(0, t)) for t in (math.pi / 2 * i / 14 for i in range(15)))], .02, cream, True)
    tube([(p.x + .05 * math.cos(t), 0, p.z + .05 * math.sin(t)) for t, p in ((t, top(0, t)) for t in (math.pi / 2 * i / 14 for i in range(15)))], .055, paint('#d8cba9', .05, .5, .3), True)
    rim = [tuple(h.round_(a, .56 - 1.18 * min(1, max(0, (abs(a) - .86) / .5)) ** .8, .085)) for a in (-1.75 + 3.5 * i / 60 for i in range(61))]; tube(rim, .042, cream)
    for s in (-1, 1):
        p = Vector((-.02, s * .9, .06)); lathe([(.27, 0), (.28, .06), (.22, .13), (.1, .15), (0, .15)], tuple(p), hide_, 40, (s * -math.pi / 2, 0, 0), sharp=40); torus(.255, .025, tuple(p + Vector((0, s * .05, 0))), g, (math.pi / 2, 0, 0)); ball(.05, tuple(p + Vector((0, s * .16, 0))), g, n=14); q = h.round_(s * 1.0, -.72, .05); tube([(p.x + .1, p.y, -.2), tuple(q), tuple(h.at(s * .2, -.93, .04))], .04, hide_, True)
        # Goggles, pushed up.
        c = Vector((h.round_(0, .56, 0).x - .02, s * .33, .84)); way = (0, .95, s * .2); lathe([(.245, -.12), (.26, 0), (.25, .1), (.2, .12), (.195, .07)], tuple(c), g, 44, way, sharp=40); f = Vector((.81, s * .16, .56)).normalized(); o = ball(.2, tuple(c + f * .05), glass('#ff9a2e', .03, .15), (1, 1, .45), 30, way); shine(c + f * .05, .2, way, s); torus(.26, .032, tuple(c - f * .06), paint('#2c2a2e', .1, .6), way); tube([tuple(c + Vector((-.12, s * .22, -.02))), (.5, s * .82, .78), (.05, s * 1.0, .72), (-.4, s * .92, .7)], .05, paint('#2c2a2e', .1, .6), True)
    b = h.round_(0, .56, 0).x; tube([(b + .06, -.12, .9), (b + .1, 0, .92), (b + .06, .12, .9)], .035, g)
    tape = plain('#e8c9a0', 0, .8); 
    for a in (.35, -.6): p = h.at(-.5, -.12, .012); o = box((.02, .3, .085), (0, 0, 0), tape, bevel=.008); o.location = p; o.rotation_euler = (a, -.1, -.5)
    part('head')
    # Jacket with a sheepskin collar, and the scarf.
    shoulders(hide_, .6); fur = plain('#e2d3b2', 0, .9, Sheen_Weight=.9); q = random.Random(2)
    for i in range(38): a = math.tau * i / 38; ball(.2 + .03 * q.random(), (-.12 + .92 * math.cos(a), 1.0 * math.sin(a), -1.55 + .1 * math.cos(a * 2) * 0 + q.uniform(-.03, .03)), fur, (1, 1, .85), 12)
    sc, sd = cloth('#127a74', .7), cloth('#e6dcc4', .6)
    for k in range(5): torus(.6 - k * .012, .115, (-.02 + .02 * k, 0, -1.34 + k * .075), sc if k % 2 else sd, (.05 * (-1) ** k, .1 + .05 * k, 0))
    def tail(start, wave, drop, n=48):
        """One loose end, streaming off to the viewer's right in stripes."""
        mid = [Vector((start[0] - .55 * t, start[1] + 1.75 * t, start[2] + .16 * math.sin(wave + t * 7) * (.3 + t) + drop * t)) for t in (i / n for i in range(n + 1))]
        for j in range(8):
            bm = bmesh.new(); g_ = [[bm.verts.new(p + Vector((.06 * math.cos(wave + i * .5) * u, .02 * u, .19 * u * (1 - .25 * i / n)))) for u in (-1, -.5, 0, .5, 1)] for i, p in enumerate(mid) if j * n // 8 <= i <= (j + 1) * n // 8]
            for u, v in zip(g_, g_[1:]):
                for w in range(4): bm.faces.new((u[w], v[w], v[w + 1], u[w + 1]))
            k = _obj(bm, sc if j % 2 else sd, bevel=0, sharp=80).modifiers.new('s', 'SOLIDIFY'); k.thickness = .05
    for s in (-1, 1): button(tuple(on_chest(s * .3, -1.98) + Vector((.02, 0, 0))), g, .07)
    part('body'); tail((.35, .42, -1.16), 0, .32); tail((.2, .45, -1.3), 1.5, .02); part('scarf')

def union():
    """A hard hat, a broken nose and no intention of moving."""
    s_ = skin('#cf8f70', '#7a3a2a', '#c23c2c'); h = Head(s_, .92, .97, .76, .3, .25, .15, .36, .23, extra=((.5, (.1, 0, -.72), (1.1, 1.5, .8)), (.13, (.9, .06, .12), (1, 1, 1))))
    for s in (-1, 1): h.eye(s, '#3f7f9a', .175, .16, .38, (1, s * -.03, -.02), .55, -.12); h.brow(s, '#8f8a84', .42, .12, .7, .03, .02 + .1, .062, s + 5, 34)
    h.lips('#a0503f', -.5, .3, -.05, 0, .045); g = BRONZE(); grey = plain('#a8a29a', 0, .8, Sheen_Weight=.4); q = random.Random(4)
    # A moustache you could sweep a floor with.
    for s in (-1, 1):
        for i in range(60): y = .02 + .4 * (i / 59); k = q.random(); up = .17 * (i / 59) * (1 if POSE.get('twitch', 0) == s else -.25 if 'twitch' in POSE else 0); a = h.at(s * y, -.3 - .05 * k - .06 * (i / 59) + up * .4, .02); b = a + Vector((.1 - .07 * (i / 59), s * (.07 + .1 * i / 59), -.2 - .05 * k + .02 * (i / 59) + up)); tube([tuple(a), tuple((a + b) / 2 + Vector((.07, 0, .02))), tuple(b)], .034, grey, True, .3)
    for s in (-1, 1):
        for i in range(70): a = q.uniform(1.05, 1.9); z = q.uniform(-.45, .52); p = h.round_(s * a, z, .0); abs(z - .05) < .26 and 1.35 < a < 1.75 or tube([tuple(p), tuple(p + Vector((-.02, s * .04, -.1)))], .026, grey, tip=.3)
    part('head')
    # The hat: ribs, a dent, a lamp, and a brim that has met a girder.
    shell_ = paint('#e8a020', .1, .4, 1.4, '#efe0b8'); prof = [(1.04, 0), (1.06, .06), (1.03, .3), (.9, .56), (.6, .76), (.25, .84), (0, .85)]; o = lathe(prof, (-.06, 0, .6), shell_, 72, (0, -.1, 0), sharp=60)
    lathe([(1.02, 0), (1.3, -.03), (1.32, .0), (1.28, .04), (1.04, .08)], (-.02, 0, .6), shell_, 72, (0, -.07, 0), sharp=60)
    for y in (-.26, 0, .26): tube([(-.06 + 1.01 * math.cos(t) * math.sqrt(1 - (y / 1.05) ** 2) - .1 * math.sin(t) * .8, y, .68 + .82 * math.sin(t) * (1 - abs(y) * .16) + .1 * math.cos(t)) for t in (.12 + 2.7 * i / 24 for i in range(25))], .06 if y == 0 else .04, shell_, True)
    lathe([(.2, -.1), (.22, 0), (.22, .14), (.18, .17), (.17, .1), (0, .1)], (.92, 0, .98), DARK(), 32, (0, 1.35, 0), sharp=40); ball(.16, (1.06, 0, 1.0), lamp('#fff0c4', .12 if 'dark' in POSE else 3.2), (.4, 1, 1), 22); torus(.21, .025, (1.06, 0, 1.01), g, (0, 1.35, 0)); box((.03, .22, .2), (.76, .55, .92), paint('#2f7f78', .1, .5), (-.1, -.42, .62), .015); box((.03, .16, .13), (.76, -.56, .93), paint('#a8332a', .1, .5), (.2, -.42, -.62), .015); part('hat')
    tube([(.1, 1.02, .22), (.55, 1.0, .32)], .035, paint('#d8782a', .05, .5)); lathe([(.035, 0), (.01, .09), (0, .1)], (.55, 1.0, .32), plain('#e0c8a0', 0, .7), 12, (0, 1.35, 0)); part('head')
    # Orange vest, silver tape, a whistle and a badge with a cog on it.
    shoulders(paint('#3d4a5c', .02, .75, .1), .72, 1.1); vest = cloth('#e8641e', .3); tape = plain('#dfe6ea', .3, .3, Coat_Weight=.5)
    for s in (-1, 1):
        for off, m, w, up in ((0, vest, .56, .03), (0, tape, .17, .06)):
            bm = bmesh.new(); g_ = []
            for i in range(15): z = -1.36 - i * .12; y = s * (.72 + .02 * i); g_.append([bm.verts.new(on_chest(y + (k / 4 - .5) * w, max(z, -3.1), 1.1) + Vector((up, 0, up * .7))) for k in range(5)])
            for u, v in zip(g_, g_[1:]):
                for j in range(4): bm.faces.new((u[j], u[j + 1], v[j + 1], v[j]))
            o = _obj(bm, m, bevel=0, sharp=80); k = o.modifiers.new('s', 'SOLIDIFY'); k.thickness = .04
    collar_ = paint('#c9bfa4', .02, .75, .1); [torus(.72 + i * .06, .09, (-.1, 0, -1.28 - i * .1), collar_, (0, .1, 0)) for i in range(2)]
    tube([tuple(on_chest(y, z, 1.1) + Vector((.05, 0, .03))) for y, z in ((-.46, -1.4), (-.34, -1.55), (-.17, -1.68), (0, -1.74), (.17, -1.68), (.34, -1.55), (.46, -1.4))], .022, DARK(), True); c = tuple(on_chest(0, -1.83, 1.1) + Vector((.1, .0, 0))); ball(.1, c, STEEL(), n=20); box((.08, .24, .1), (c[0], .13, c[2] - .03), STEEL(), bevel=.02)
    p = on_chest(-.76, -1.74, 1.1) + Vector((.12, 0, .05)); lathe([(.19, 0), (.19, .04), (.15, .055), (0, .055)], tuple(p), g, 36, (0, 1.15, -.3), sharp=40); [box((.07, .07, .04), tuple(p + Vector((.0 - .4 * .2 * math.sin(a), .2 * math.cos(a), .2 * math.sin(a) * .92))), g, (a, 1.15, -.3), .008) for a in (math.tau * i / 8 for i in range(8))]; ball(.075, tuple(p + Vector((.05, 0, .02))), paint('#a8332a', .2, .4), n=16)

def smuggler():
    """One eye you can see, one tooth you can sell, and a hood for when neither helps."""
    s_ = skin('#b98a5c', '#57341f'); h = Head(s_, .76, 1.05, .54, .17, .19, .13, .25, .18, lift=.0); g = BRONZE(); hair = plain('#14100f', 0, .35, Coat_Weight=.4); q = random.Random(6)
    h.eye(-1, '#4f9a52', .19, .2, .34, (1, .2, -.02), .62, -.06); h.brow(-1, '#14100f', .54, arch=.11, tilt=.08, thick=.036); h.brow(1, '#14100f', .46, arch=.02, tilt=.02, thick=.036, seed=4)
    # The patch is brass and opens like a shutter.
    p = h.at(.34, .2, .02); lathe([(.25, 0), (.26, .04), (.22, .07), (.07, .1), (0, .1)], tuple(p + Vector((-.04, .01, 0))), paint('#3a2a2c', .2, .45), 40, (0, math.pi / 2, .22), sharp=40); torus(.25, .024, tuple(p + Vector((-.02, .01, 0))), g, (0, math.pi / 2, .22))
    for i in range(6): a = math.tau * i / 6; tube([tuple(p + Vector((.055, .07 * math.cos(a), .07 * math.sin(a)))), tuple(p + Vector((.02 - .04 * math.cos(a + .5), .215 * math.cos(a + .5), .215 * math.sin(a + .5))))], .011, g)
    dy, power = POSE.get('lamp', (0, 3)); ball(.035 if power <= 3 else .045, tuple(p + Vector((.07 - dy * .22, .015 + dy, 0))), lamp('#ff5a3c', power) if power else plain('#3a0f0c', 0, .2), n=12); tube([tuple(h.round_(a, .27 + .32 * (math.pi / 2 - a if a < 1.2 else .37), .02)) for a in (.62, .8, 1.0, 1.2, 1.4)], .024, paint('#241a1c', .1, .6)); tube([tuple(h.round_(a, .33 - .42 * (a - .25), .02)) for a in (.12, 0, -.2, -.45, -.7, -.95, -1.2)], .024, paint('#241a1c', .1, .6))
    h.lips('#8f4a3c', -.46, .29, .04, .085, .036, .075, teeth=1.0); t = h.at(.11, -.385, .045); box((.03, .068, .062), tuple(t - Vector((0, 0, .035))), lamp('#ffd873', 2.4) if 'glint' in POSE else plain('#ffc23a', 1, .15), bevel=.01)
    for l, w in ((.13, .011), (.075, .008)) if 'glint' in POSE else ():
        for a in ((0, math.pi / 2) if l > .1 else (.785, 2.356)): d = Vector((0, math.cos(a), math.sin(a))) * l; c = t + Vector((.06, .012, -.012)); [tube([tuple(c), tuple(c + d * k)], w, lamp('#fff6dc', 5), tip=.05) for k in (-1, 1)]
    h.stubble('#2a1d18', 520, 8, -.32, 1.0, .3)
    for i in range(90):  # hair swept across, out from under the hood
        y = q.uniform(-.55, .6); a = Vector((.35 + q.uniform(-.1, .1), y, .98 + q.uniform(-.05, .12))); e = Vector((.82 - abs(y + .1) * .3, y + .34, .62 + .32 * q.random() + (.12 if y > .1 else 0))); tube([tuple(a), tuple(a.lerp(e, .55) + Vector((.2, 0, .16))), tuple(e)], .045, hair, True, .15)
    tube([tuple(h.at(-.46, .42, .012)), tuple(h.at(-.54, -.02, .014)), tuple(h.at(-.5, -.2, .012))], .014, plain('#e0b592', 0, .5), True)
    hood = cloth('#3a2350', .9); lining = cloth('#8a5a1e', .6)
    def rim(t): u = abs(t - .5) * 2; a = math.pi / 2 * min(1, u / .62); d = max(0, u - .62) / .38; w = math.copysign(1, .5 - t); return (1.06 * math.sin(a) - .42 * d ** 1.4) * w, .32 + 1.03 * math.cos(a) - 1.5 * d
    for m, k, r in ((hood, 1.0, .12), (lining, .92, .075)):
        tube([(.42 + (.08 if m is lining else 0) + .2 * max(0, abs(t - .5) * 2 - .7), rim(t)[0] * k, .3 + (rim(t)[1] - .3) * k) for t in (i / 48 for i in range(49))], r, m, True)
    bm = bmesh.new(); rows = []
    for j in range(15):
        s_j = j / 14; row = []
        for i in range(41): y, z = rim(i / 40); w = (1 - s_j ** 2.4 * .7) * (1 + .1 * math.sin(math.pi * s_j)); fold = 1 + .02 * math.sin(i * 1.1 + s_j * 5); row.append(bm.verts.new((.42 - 1.55 * s_j, y * w * fold, .2 + (z - .2) * w * fold + .12 * math.sin(math.pi * s_j) * max(0, z))))
        rows.append(row)
    for u, v in zip(rows, rows[1:]):
        for i in range(40): bm.faces.new((u[i], u[i + 1], v[i + 1], v[i]))
    o = _obj(bm, hood, bevel=0, sharp=80); k = o.modifiers.new('s', 'SOLIDIFY'); k.thickness = .05
    for s in (-1, 1): torus(.11, .02, (.16, s * .86, -.32), g, (0, .15, s * .5 + math.pi / 2), 30) if s < 0 else None
    part('head')
    # A coat with more inside than outside.
    shoulders(paint('#4a3a2a', .02, .6, .3, '#a08560'), .66, 1.02); folds = [cloth('#3a2350', .9), cloth('#4a2d64', .9)]
    for i in range(4): torus(.74 + i * .1, .15, (-.08, 0, -1.2 - i * .12), folds[i % 2], (.06 * (-1) ** i, .16 + .03 * i, 0))
    for n, (y, z) in enumerate(((.52, -1.72), (.86, -1.86), (.5, -2.05), (-.62, -1.8))): p = on_chest(y, z, 1.02) + Vector((.09, 0, .03)); lathe([(.12, 0), (.125, .03), (.1, .045), (0, .045)], tuple(p), g, 30, (0, 1.2, .35), sharp=40); ball(.085, tuple(p + Vector((.035, .012, .01))), plain('#f0e8d2', 0, .2, Coat_Weight=1), (.3, 1, 1), 18); tube([tuple(p + Vector((.065, .012, .012))), tuple(p + Vector((.066, .012 + .05 * math.cos(n * 2), .012 + .05 * math.sin(n * 2))))], .008, DARK()); tube([tuple(p + Vector((0, 0, .12))), tuple(p + Vector((-.06, -.06, .3)))], .01, g)

def botanist(sprouting=False):
    """Things grow on them. They have stopped noticing."""
    s_ = skin('#6a3d26', '#2a130b', '#8a3a24'); h = Head(s_, .84, .97, .62, .2, .22, .12, .32, .19); g = BRONZE(); q = random.Random(11); dark_ = plain('#1a0f0b', 0, .6, Sheen_Weight=.5)
    for s in (-1, 1): h.eye(s, '#5a3a14', .2, .18, .36, (1, 0, .05), .95, .05); h.brow(s, '#1a0f0b', .53, .14, .6, .07, -.05, .034, s + 9)
    h.lips('#7a3230', -.46, .27, .07, 0, .056)
    curl = [plain('#1d120d', 0, .55, Sheen_Weight=.5), plain('#2e1c12', 0, .55, Sheen_Weight=.5)]
    for i in range(430):  # a cloud of curls
        a = q.random() * math.tau; t = math.acos(q.uniform(-.35, 1)); d = Vector((math.sin(t) * math.cos(a), math.sin(t) * math.sin(a), math.cos(t)))
        if d.x > .5 and d.z < .6 or d.z < .1 and d.x > .22: continue
        p = Vector((-.12, 0, .42)) + Vector((d.x * .98, d.y * 1.2, d.z * 1.08)) * q.uniform(.92, 1.06); torus(q.uniform(.075, .12), q.uniform(.04, .055), tuple(p), curl[i % 2], tuple(q.random() * 6 for _ in range(3)), 14)
    ball(.95, (-.3, 0, .46), curl[0], (.98, 1.12, 1.04), 30); greens = [plain(c, 0, .45, Subsurface_Weight=.25, Coat_Weight=.3) for c in ('#4f9a34', '#7fbf46', '#2f7a34')]
    for i in range(46):
        a = q.uniform(-1.9, 1.9); up = q.uniform(.45, 1.35); d = Vector((math.cos(a) * math.cos(up), math.sin(a) * math.cos(up), math.sin(up))); p = Vector((-.1, 0, .44)) + Vector((d.x * 1.02, d.y * 1.24, d.z * 1.12)); leaf(tuple(p), (d + Vector((.3, q.uniform(-.7, .7), q.uniform(-.2, .7)))).normalized(), q.uniform(.22, .4), greens[i % 3], q.uniform(-.8, .8))
    for y, z, x, c in ((-.62, 1.22, .42, '#ff8a5a'), (.5, 1.38, .4, '#ffd24a'), (.92, .92, .4, '#f4efe2')):
        c_ = Vector((x, y, z)); way = Vector((1, y * .5, .5)).normalized(); e = way.to_track_quat('Z', 'Y')
        for k in range(6): a = math.tau * k / 6; v = e @ Vector((math.cos(a), math.sin(a), .25)); ball(.085, tuple(c_ + v * .105), plain(c, 0, .5, Subsurface_Weight=.3), (1, 1, .5), 14, tuple(e.to_euler()))
        ball(.065, tuple(c_ + way * .05), plain('#e0a020', 0, .6), n=14)
    # Spectacles, thick and round, one side mended with twine.
    for s in (-1, 1): p = Vector((h.at(s * .37, .18).x + .15, s * .375, .17)); torus(.295, .032, tuple(p), g, (0, math.pi / 2, s * .16), 60); o = ball(.285, tuple(p), glass('#e8fbff', .01, 1.0), (.1, 1, 1), 32, (0, 0, s * .16)); o.visible_shadow = False; tube([tuple(p + Vector((-.05, s * .29, .04))), (.4, s * .86, .2), (0, s * .9, .17)], .026, g, True)
    m = h.at(0, .2); tube([(m.x + .13, -.1, .22), (m.x + .2, 0, .26), (m.x + .13, .1, .22)], .03, g, True); p = Vector((h.at(.37, .18).x + .1, .66, .2)); [torus(.045, .012, tuple(p + Vector((-.02 * i, .008 * i, 0))), plain('#d8c08a', 0, .9), (0, math.pi / 2, 1.0), 16) for i in range(5)]
    mud = plain('#3a2417', 0, .95); h.patch(lambda y: -.2 + .05 * math.sin(y * 20), lambda y: -.27 + .03 * math.cos(y * 14), .5, .7, mud, .008); part('head')
    shoulders(paint('#c9b98e', .02, .8, .1), .6); denim = paint('#3f6b4a', .02, .7, .5, '#9ab08a')
    for s in (-1, 1): tube([tuple(on_chest(s * y, z) + Vector((.03, 0, .02))) for y, z in ((.66, -1.4), (.58, -1.6), (.5, -1.86))], .085, denim, True); button(tuple(on_chest(s * .5, -1.84) + Vector((.1, 0, 0))), g, .075)
    bm = bmesh.new(); g_ = [[bm.verts.new(on_chest(y, z) + Vector((.05, 0, 0))) for z in (-1.8, -2.0, -2.5, -3.1)] for y in (-.62 + 1.24 * i / 12 for i in range(13))]
    for u, v in zip(g_, g_[1:]):
        for j in range(3): bm.faces.new((u[j], v[j], v[j + 1], u[j + 1]))
    o = _obj(bm, denim, bevel=0, sharp=80); k = o.modifiers.new('s', 'SOLIDIFY'); k.thickness = .06; torus(.62, .1, (-.12, 0, -1.34), paint('#e2d6b4', .02, .8, .1), (0, .12, 0))
    p = Vector((.35, -1.12, -1.68)); lathe([(.14, 0), (.2, .26), (.225, .27), (.225, .33), (.17, .33), (.17, .28), (0, .28)], tuple(p), COPPER(), 32, sharp=40); ball(.17, tuple(p + Vector((0, 0, .28))), plain('#2b1a10', 0, .95), (1, 1, .3), 18); part('body')   # a pot that rides on the shoulder
    for i in range(7): a = i * 2.4; leaf(tuple(p + Vector((.03 * math.cos(a), .03 * math.sin(a), .3))), Vector((.5 * math.cos(a), .5 * math.sin(a), .85)).normalized(), .34 + .05 * (i % 3), greens[i % 3], a)
    part('leaves')
    if sprouting: q0 = p + Vector((.1, .03, .33)); tube([tuple(q0), tuple(q0 + Vector((.02, .03, .2))), tuple(q0 + Vector((.02, .1, .34)))], .018, greens[1], True); leaf(tuple(q0 + Vector((.02, .1, .32))), (.35, .75, .5), .3, greens[1], 1.2); leaf(tuple(q0 + Vector((.02, .09, .31))), (.35, -.5, .75), .22, greens[0], -1.2); part('sprout')

def cartographer():
    """Draws the belt from memory and is usually right. White hair, long nose, four lenses."""
    s_ = skin('#dba98a', '#8a4e3a', '#c8604a'); h = Head(s_, .74, 1.08, .5, .17, .2, .14, .26, .19, lift=-.03, extra=((.16, (1.12, 0, -.14), (1.1, .75, .7)),)); g = BRONZE(); q = random.Random(13); white = [plain(c, 0, .45, Sheen_Weight=.5) for c in ('#e9e4da', '#cfc8bc')]
    h.eye(-1, '#4a6fa8', .19, .2, .33, (1, .05, -.06), .85, .05); near = POSE.get('focus', 0); h.eye(1, '#4a6fa8', .2 + .028 * near, .2, .33, (1, -.03, -.04), 1.0 + .06 * near)
    for s in (-1, 1): h.brow(s, '#d8d2c6', .54, .12, .58, .09 + (s > 0) * .03, -.03, .04, s + 14, 28)
    h.lips('#b05a4c', -.5, .19, .03, 0, .045, .02)
    for s in (-1, 1):  # lines of someone who squints for a living
        for i in range(3): tube([tuple(h.round_(s * (.72 + .02 * i), .2 - i * .07, .001)), tuple(h.round_(s * (.88 + .03 * i), .24 - i * .13, .003))], .009, plain('#8a4e3a', 0, .7), True)
        tube([tuple(h.at(s * .24, -.24, -.001)), tuple(h.at(s * .33, -.38, .0)), tuple(h.at(s * .34, -.52, -.001))], .012, plain('#a8674f', 0, .7), True)
    for i in range(300):  # hair combed back hard and up into a knot
        a = q.uniform(-2.0, 2.0); start = h.round_(a, .72 - .3 * min(1, abs(a) / 1.5) ** 2 - (.2 if abs(a) > 1.5 else 0) + q.uniform(-.03, .05), .01); e = Vector((-.42 + q.uniform(-.1, .1), q.uniform(-.18, .18), 1.3)); mid = start.lerp(e, .45) + Vector((.2 * math.cos(a) + .1, .26 * math.sin(a), .22)); tube([tuple(start), tuple(mid), tuple(e)], .05, white[i % 2], True, .7)
    ball(.92, (-.08, 0, .34), white[1], (.86, .78, .92), 28)
    for i in range(16): torus(.24 + .05 * math.sin(i), .075, (-.4, 0, 1.46 + .02 * (i % 3)), white[i % 2], (q.uniform(-.7, .7), q.uniform(-.7, .7), 0), 24)
    for (y, z, x), (dy, dz), m in (((-.55, 1.72, -.3), (1.0, -.42), paint('#d8982a', .05, .5)), ((.5, 1.85, -.3), (-.9, -.7), paint('#2f7f78', .05, .5))): a, b = Vector((x, y, z)), Vector((x - .1, y + dy, z + dz)); tube([tuple(a), tuple(b)], .042, m); way = (a - b).normalized(); lathe([(.042, 0), (.012, .12), (0, .13)], tuple(a), plain('#e8cfa0', 0, .7), 12, way.to_track_quat('Z', 'Y').to_euler(), sharp=60); ball(.05, tuple(b), COPPER(), n=12)
    # The loupe: a headband, an arm, and lenses that swing down one behind another.
    h.band(.66, .045, paint('#4a2f22', .05, .5, .5), .05, .07, 60); e = h.at(.33, .2); c = Vector((e.x + .2, .34, .2))
    for i, (r, off, col) in enumerate(((.27, 0, '#f4fbff'), (.23, .17, '#fff0d0'))): r += (.014 if i else .008) * near; p = c + Vector((off + .05 * near * i, .012 * i, 0)); torus(r, .03 - i * .004, tuple(p), g, (0, math.pi / 2, .05), 48); o = ball(r * .97, tuple(p), glass(col, .01, 1.0), (.14, 1, 1), 28); o.visible_shadow = False; tube([tuple(p + Vector((0, r, .04))), tuple(p + Vector((-.06, .36, .2))), tuple(h.round_(.72, .62, .12))], .02, g, True)
    p = h.round_(.72, .64, .12); lathe([(.1, 0), (.11, .05), (.06, .09), (0, .09)], tuple(p), g, 24, (0, math.pi / 2, .72), sharp=40); torus(.19, .024, tuple(h.at(-.2, .98, .12) + Vector((.05, -.25, 0))), g, (0, 1.1, -.4)); o = ball(.18, tuple(h.at(-.2, .98, .12) + Vector((.05, -.25, 0))), glass('#ffb0a0', .01, .9), (1, 1, .14), 24, (0, 1.1, -.4))
    part('head')
    # Navy coat; the collar is a chart, folded and pressed.
    shoulders(paint('#22365c', .03, .65, .3, '#7a8cb0'), .58); paper = plain('#eadfc0', 0, .8, Subsurface_Weight=.1); ink = plain('#7a5a3a', 0, .8); red = plain('#c0402c', 0, .7)
    n = 64; fold = lambda i, t: Vector((-.1 + (.66 + .3 * t + (.05 + .03 * t) * (-1) ** i) * math.cos(math.tau * i / n), (.66 + .3 * t + (.05 + .03 * t) * (-1) ** i) * math.sin(math.tau * i / n), -1.5 + .56 * t)); bm = bmesh.new(); g_ = [[bm.verts.new(fold(i, t)) for t in (0, .5, 1)] for i in range(n)]
    for i in range(n):
        for j in range(2): bm.faces.new((g_[i][j], g_[(i + 1) % n][j], g_[(i + 1) % n][j + 1], g_[i][j + 1]))
    k = _obj(bm, paper, bevel=0, sharp=10).modifiers.new('s', 'SOLIDIFY'); k.thickness = .02
    for q0, w in ((.35, .1), (.62, .16), (.86, .08)): tube([tuple(fold(i, q0 + w * math.sin(i * .5 + q0 * 9) + .04 * math.sin(i * 1.7)) + Vector((.018, 0, .0))) for i in range(-n // 4 - 3, n // 4 + 4)], .011, ink)   # a coastline, running round the pleats
    for a in (-.5, .15, .62): ball(.036, tuple(fold(round(a / math.tau * n), .66) + Vector((.03, 0, 0))), red, n=10)
    for s in (-1, 1): [button(tuple(on_chest(s * .3, z) + Vector((.02, 0, 0))), g, .07) for z in (-1.72, -2.02, -2.3)]; seam([tuple(on_chest(s * y, z) + Vector((.02, 0, 0))) for y, z in ((1.2, -1.74), (.9, -1.66), (.62, -1.62))], g, .03)
    p = on_chest(.95, -2.0) + Vector((.1, 0, 0)); lathe([(.09, 0), (.09, .9), (.06, .9), (.06, .8)], tuple(p + Vector((-.25, .12, -.4))), paper, 28, (-.35, .1, 0), sharp=40); torus(.093, .016, tuple(p + Vector((-.21, .24, -.02))), red, (-.35, .1, 0), 28)

def debtor():
    """Owes everyone, slept nowhere, still hopeful. The padlock is Helion's."""
    s_ = skin('#d6a27e', '#6f3f30', '#b8483a'); h = Head(s_, .74, 1.1, .5, .19, .2, .11, .22, .23); g = BRONZE(); q = random.Random(17); red = plain('#a4501e', 0, .7, Sheen_Weight=.4)
    bags = skin('#b07a68', '#6a3a3c')
    for s in (-1, 1): h.eye(s, '#5f8f7a', .225, .17, .35, (1, -.1, .08), .8, .2); h.brow(s, '#8f4218', .56, .1, .54, .03, -.17, .036, s + 20); tube([tuple(h.at(s * y, z, .01)) for y, z in ((.16, .0), (.3, -.1), (.46, -.09), (.58, .0))], .04, bags, True); tube([tuple(h.at(s * y, z, -.004)) for y, z in ((.2, -.1), (.34, -.19), (.5, -.15))], .026, bags, True)
    h.lips('#a85848', -.5, .27, .02, .05, .036, .045, teeth=.9); h.stubble('#a4501e', 900, 5, -.24, 1.25, .28, .045)
    for i in range(80): s = q.choice((-1, 1)); a = q.uniform(.9, 1.9); p = h.round_(s * a, q.uniform(.25, .62), .02); tube([tuple(p), tuple(p + Vector((.08, s * .1, -.1))), tuple(p + Vector((.06, s * (.16 + .1 * q.random()), -.3 - .15 * q.random())))], .032, red, True, .2)
    # A knitted hat, unravelling, with three patches.
    wool, wool2 = cloth('#4f6a8a', .9), cloth('#3f5674', .9)
    for i in range(17): t = i / 16; z = .66 + .74 * t; r = (1 - t ** 2.6) ** .5; torus(.9 * r + .04, .062, (-.1 - .26 * t * t, .1 * t * t, z), wool if i % 2 else wool2, (.03, -.12 - .1 * t, 0), 56)
    ball(.93, (-.12, 0, .7), wool2, (.98, .98, .82), 30)
    for i in range(40): a = math.tau * i / 40; lathe([(.05, -.16), (.065, 0), (.05, .16)], (-.05 + .97 * math.cos(a), .92 * math.sin(a), .66 + .11 * math.cos(a)), wool if i % 2 else cloth('#6a86a6', .9), 10, (0, 0, a), sharp=80)
    for k in range(1): box((.03, .26, .24), ((.86, .8, .66)[k], (-.34, .4, -.05)[k], (.84, .9, 1.12)[k]), cloth(('#b8862c', '#8f3a2c', '#3f7a5a')[k], .5), ((.2, -.15, .1)[k], (-.35, -.5, -.78)[k], (-.35, .5, 0)[k]), .012); 
    for k in range(1):
        c = Vector(((.875, .8, .62)[k], (-.34, .4, -.05)[k], (.95, 1.0, 1.23)[k]))
        for j in range(8): a = math.tau * j / 8; ball(.014, tuple(c + Vector((-.13 * math.sin(a) * (.4 + .2 * k) + .03, .125 * math.cos(a), .115 * math.sin(a)))), plain('#e8dcc0', 0, .8), n=6)
    tube([(-.2, .9, .8), (.05, 1.12, .55), (.1, 1.08, .2), (.2, 1.2, -.1), (.12, 1.14, -.4)], .02, wool, True)
    part('head'); tag = plain('#e6d6ac', 0, .8); p = Vector((.5, -.95, .52)); tube([(.42, -.86, .78), tuple(p + Vector((.04, 0, .1)))], .009, plain('#cdb27c', 0, .9)); prism([(-.13, -.2), (.13, -.2), (.13, .1), (.06, .19), (-.06, .19), (-.13, .1)], .018, tuple(p - Vector((0, 0, .12))), tag, (math.pi / 2, .16, math.pi / 2 - .5), .004); part('tag')
    # A coat bought from three people, a turned-up collar, and the company's chain.
    shoulders(paint('#6a5a44', .02, .85, .4, '#a8967a'), .56, .96)
    for i in range(3): torus(.62 + i * .1, .1, (-.12, 0, -1.2 - i * .1), paint(('#8f8468', '#7a6850', '#8a7a5c')[i], .02, .85, .3, '#b8a88a'), (.05 * (-1) ** i, .1, 0))
    for y, z, w, m, r in ((.8, -1.8, .4, '#3f6a5a', .2), (-.92, -1.95, .36, '#8f4a34', -.25), (-.66, -1.62, .22, '#b8862c', .4)): p = on_chest(y, z, .96) + Vector((.0, 0, 0)); n = Vector((p.x + .18, p.y, .55)).normalized(); o = box((w, w * .9, .04), tuple(p), cloth(m, .4), tuple((n.to_track_quat('Z', 'Y') @ Quaternion((0, 0, 1), r)).to_euler()), .01)
    c = [on_chest(y, z, .96) + Vector((.1, 0, .04)) for y, z in ((-.74 + 1.48 * i / 22, -1.44 - .3 * math.sin(math.pi * i / 22)) for i in range(23))]
    for i, p in enumerate(c): o = torus(.062, .021, tuple(p), STEEL(), (0 if i % 2 else math.pi / 2, .7, 0), 18); o.scale = (1.25, .85, 1)
    part('body'); p = Vector((1.36, 0, -1.94)); box((.16, .4, .34), tuple(p - Vector((0, 0, .17))), g, bevel=.04); tube([tuple(p + Vector((0, y, z))) for y, z in ((-.12, .14), (-.12, .28), (0, .36), (.12, .28), (.12, .14))], .035, STEEL(), True); lathe([(.1, 0), (.1, .02), (0, .02)], tuple(p + Vector((.08, 0, .0))), lamp('#ffb84a', 1.4 + 2.2 * POSE.get('lit', 0)), 28, (0, math.pi / 2, 0)); ring(10, .135, lambda x, y, a: box((.02, .035, .014), tuple(p + Vector((.085, x, y))), lamp('#ffb84a', 1.2 + 3 * POSE.get('lit', 0)), (a, 0, 0), .003)); part('lock')

LIGHT = {'racer': '#ff8a3a', 'union': '#ffb03a', 'smuggler': '#9a4aff', 'botanist': '#5fd06a', 'cartographer': '#3fa0ff', 'debtor': '#ff6a5a'}
def setup(name):
    who, _, what = name.removeprefix('captain-').partition('@'); pose(who, what)
    if what == 'sprout': botanist(True)
    else: globals()[who]()
    w, h, ox, oy, px, scale = frame(who) if what else (256, 256, 128, 114, 61, 2); stage(w, h, ox, oy, elev=math.radians(5), azim=0, samples=int(os.environ.get('SPP', 160)), scale=scale, ground=False, px=px, sun=2.6, exposure=.3)
    if what: layer(who, what)
    for p, col, e, z in (((-3, 3.4, 2.2), LIGHT[who], 420, 1.6), ((-3, -3.4, .5), '#3a7aff', 160, 1.6), ((5, -3.5, 3), '#ffe2bd', 190, 2.0)):
        l = bpy.data.lights.new('a', 'AREA'); l.energy = e; l.color = _hex(col)[:3]; l.size = z; o = bpy.data.objects.new('a', l); bpy.context.collection.objects.link(o); o.location = p; o.rotation_euler = (-Vector(p)).to_track_quat('-Z', 'Y').to_euler()
