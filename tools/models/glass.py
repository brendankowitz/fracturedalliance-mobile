"""For the pane of glass that calls come on: its brass foot, the badges of two callers with no face, and the half of a boat that Odo calls from.

Seen from +x, and +y is to the right. pack.py lays the boat over the stars."""
import os
from mathutils import Euler, Matrix
from mathutils.geometry import delaunay_2d_cdt
from forge import *
from forge import _hex, _obj

UP = (math.pi / 2, 0, math.pi / 2)      # turns a flat outline to face the viewer, its x to the right and its y up
SHOWS = {'glass-foot': (240, 62, 120, 50, 100, 13), 'glass-badge': (150, 150, 75, 75, 100, 0), 'glass-ours': (150, 150, 75, 75, 100, 0), 'glass-wreck': (364, 400, 182, 398, 100, 0)}
BRASS = lambda: paint('#d9a044', .85, .26, .6, '#ffe9b8', .55)

def rounded(w, h, r, n=6): return [(sx * (w / 2 - r) + r * math.cos(a), sy * (h / 2 - r) + r * math.sin(a)) for sx, sy, q in ((1, 1, 0), (-1, 1, 1), (-1, -1, 2), (1, -1, 3)) for a in ((q + i / n) * math.pi / 2 for i in range(n + 1))]
def foot():
    """A heavy bar in two steps, with a slot along it for the glass, a screw at each end, and sockets for three lamps."""
    b, d = BRASS(), DARK()
    prism(rounded(.62, 2.24, .16), .1, (0, 0, 0), b, bevel=.03); prism(rounded(.46, 1.98, .13), .17, (0, 0, .1), b, bevel=.04)
    for x in (.12, -.12): box((.09, 1.72, .11), (x, 0, .26), b, bevel=.03)
    box((.13, 1.66, .06), (0, 0, .27), d)
    for y in (-.72, .72): cyl(.075, .07, (.16, y, .315), b, rot=(0, math.pi / 2, 0), n=28); box((.02, .1, .018), (.228, y, .306), d, (.5 if y > 0 else -.3, 0, 0), .003)
    for y in (-.17, 0, .17): torus(.05, .014, (.235, y, .185), b, (0, math.pi / 2, 0), 24); cyl(.044, .02, (.222, y, .185), d, rot=(0, math.pi / 2, 0), n=20, bev=.004)
    for y in (-.5, .5): box((.02, .34, .012), (.232, y, .19), d, bevel=.003); box((.02, .34, .012), (.232, y, .165), d, bevel=.003)
def medal(enamel):
    """A brass rim round a face of enamel. What stands on it says whose it is."""
    b, face = BRASS(), (0, math.pi / 2, 0)
    lathe([(.0, 0), (.66, 0), (.69, .04), (.66, .1), (.6, .1), (.58, .06), (0, .06)], (0, 0, 0), b, 72, face, sharp=40); cyl(.585, .012, (.06, 0, 0), plain(enamel, 0, .22, Coat_Weight=1.0), rot=face, n=72, bev=.003)
    return b
def badge():
    """A small sun, polished by somebody who likes their job."""
    b = medal('#1c2c52')
    for i in range(12):
        a = math.tau * i / 12; k = .5 if i % 2 == 0 else .42
        prism([(-.045, .24), (.045, .24), (.012, k), (-.012, k)], .035, (.07, 0, 0), b, UP, .008).rotation_euler = (Matrix.Rotation(a, 3, 'X') @ Euler(UP).to_matrix()).to_euler()
    ball(.19, (.06, 0, 0), b, (.55, 1, 1), 48)
def cut_stone(edge, peaks, h, loc, mat):
    """A flat stone with facets: its edge lies on the ground, and each peak (x, y, height) stands up inside it."""
    n = len(edge); at = [Vector(p) for p in edge] + [Vector(p[:2]) for p in peaks]
    _, _, faces, *_ = delaunay_2d_cdt(at, [(i, (i + 1) % n) for i in range(n)], [], 1, 1e-5)
    bm = bmesh.new(); low = [bm.verts.new((*p, 0)) for p in edge]; top = [bm.verts.new((*p, h)) for p in edge] + [bm.verts.new((x, y, h + z)) for x, y, z in peaks]
    for f in faces: bm.faces.new([top[i] for i in f])
    for i in range(n): bm.faces.new((low[i], low[(i + 1) % n], top[(i + 1) % n], top[i]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces); return _obj(bm, mat, loc, UP, .006, 1)
def ours():
    """Our own, made to go with it: Anvil seen a little from above, with its ridge, its dome, and three engines at work."""
    b, flame, top, side = medal('#0c4150'), plain('#ff7a1c', 0, .25, Coat_Weight=1.0), paint('#f2d28c', .5, .36, .5, '#fff0cc', .3), paint('#c08a3e', .75, .34, .5, '#f0cf8c', .4)
    up = lambda pts, h, m, bev=.008: prism(pts[::-1], h, (.07, 0, 0), m, UP, bev)
    cut_stone([(-.47, .2), (-.45, .34), (-.37, .45), (-.27, .47), (-.2, .39), (-.08, .36), (.04, .28), (.1, .2)], [(-.36, .32, .07), (-.24, .33, .08), (-.08, .27, .05)], .02, (.07, 0, 0), side)
    cut_stone([(-.49, .2), (-.36, .1), (-.1, .06), (.14, .07), (.38, .11), (.49, .2), (.47, .06), (.4, -.02), (.33, -.05), (.27, -.14), (.17, -.18), (.09, -.28), (-.03, -.3), (-.11, -.2), (-.25, -.15), (-.31, -.05), (-.41, -.01), (-.48, .08)],
              [(-.37, .04, .04), (-.2, -.03, .08), (-.02, -.1, .1), (.18, -.04, .08), (.37, .05, .04)], .02, (.07, 0, 0), side)
    up([(-.5, .2), (-.45, .26), (-.2, .275), (.2, .27), (.44, .27), (.5, .2), (.39, .1), (.15, .055), (-.11, .045), (-.37, .09)], .055, top, .015)
    up([(.02, .145), (.38, .145), (.38, .175), (.02, .175)], .1, b, .012); lathe([(.155 * math.cos(a * math.pi / 24), .175 * math.sin(a * math.pi / 24)) for a in range(13)], (.12, .2, .172), plain('#4fcfee', 0, .12, Coat_Weight=1.0), 48, sharp=80)
    for x, y, k in ((-.33, -.1, .9), (.03, -.27, .95), (.35, -.1, .9)):
        up([(x - .035 * k, y + .06), (x + .035 * k, y + .06), (x + .045 * k, y), (x + .08 * k, y - .05 * k), (x - .08 * k, y - .05 * k), (x - .045 * k, y)], .11, b, .008)
        up([(x + k * px, y - k * (.075 + py)) for px, py in ((-.05, 0), (.05, 0), (.078, .05), (.045, .115), (0, .175), (-.045, .115), (-.078, .05))], .05, flame, .012)
def wreck():
    """The end of a small boat, torn open to the sky on the right. Everything that was in it has gone out of it, but for one lamp."""
    q = random.Random(9); plate = [paint(c, .5, .5, 1.0, '#8d95a4', .8) for c in ('#46566a', '#3b4a5e', '#526072')]; rib, d = paint('#5b4a3c', .6, .45), DARK(); z = -.1
    n = 0
    while z < 4.1:                                                              # the skin of the hull, plank by plank, each torn somewhere else
        h = .42 + q.uniform(-.05, .05); end = .55 + .55 * math.sin(z * 1.3 + 2.2) + q.uniform(-.22, .22) + .25; teeth = [(end + q.uniform(-.2, .2), h * k / 5) for k in range(6)]
        prism([(-2.4, 0), *teeth, (-2.4, h)], .05, (-1.1 + .22 * abs(z - 2) ** 1.6 * .4, 0, z), plate[n % 3], UP, .01)
        for y in (-1.62, -.86, -.1): [ball(.02, (-1.03 + .22 * abs(z - 2) ** 1.6 * .4, y + s, z + h * .5), d, n=10) for s in (-.11, .11) if y + s < end - .3]
        z += h; n += 1
    for i, y in enumerate((-1.62, -.86, -.1)):                                    # its ribs
        tube([(-.95 + .22 * abs(k - 2) ** 1.6 * .4, y, k) for k in (0, .5, 1, 1.5, 2, 2.5, 3, 3.5, 4.1)], .075, rib, True)
    tube([(-.95, .62, 4.1), (-.93, .64, 3.6), (-.8, .74, 3.2), (-.45, .98, 2.98)], .07, rib, True); tube([(-.95, .6, -.1), (-.9, .66, .5), (-.6, .85, .86)], .07, rib, True)       # one of them is broken
    for y, l, s in ((.18, 1.25, .16), (.36, .8, -.1), (-.45, .55, .1)): tube([(-.7, y, 4.1), (-.62, y + s * .3, 4.1 - l * .5), (-.55, y + s, 4.1 - l), (-.5, y + s * 1.9, 4.1 - l * 1.06)], .016, plain('#1a1c22', 0, .6), True)
    box((.12, .42, .3), (-.86, -1.25, 2.2), d, (.1, 0, 0)); [ball(.03, (-.79, -1.36 + k * .11, 2.4), plain('#20242c'), n=10) for k in range(3)]
    lathe([(.07, 0), (.1, .03), (.1, .06)], (-.72, -1.18, 3.14), d, 20, (0, .5, 0)); bulb = Vector((-.62, -1.2, 3.1)); ball(.06, tuple(bulb), lamp('#ff7a3a', 5), n=16)
    for p, e, c, s in (((-.45, -1.15, 3.02), 8, '#ff6a30', .1), ((1.4, 2.6, 2.4), 150, '#86aee8', 1.2)):
        l = bpy.data.lights.new('l', 'AREA' if s > 1 else 'POINT'); l.color = _hex(c)[:3]; l.energy = e; o = bpy.data.objects.new('l', l); bpy.context.collection.objects.link(o); o.location = p
        if s > 1: l.size = s; o.rotation_euler = (Vector((-1, -.6, 2)) - Vector(p)).to_track_quat('-Z', 'Y').to_euler()
        else: l.shadow_soft_size = s
ALL = {'glass-foot': foot, 'glass-badge': badge, 'glass-ours': ours, 'glass-wreck': wreck}
def setup(name):
    w, h, ox, oy, px, elev = SHOWS[name]; dark = name == 'glass-wreck'; ALL[name]()
    stage(w, h, ox, oy, elev=math.radians(elev), azim=0, samples=int(os.environ.get('SPP', 128)), scale=2.4 if dark else 3, ground=False, px=px, sun=.5 if dark else 5.0, exposure=.25 if dark else 1.35)
    if dark: bpy.data.worlds['w'].node_tree.nodes['Background'].inputs[1].default_value = .2
