"""The ambassadors, seen on the comms screen. The viewer stands at +x; +y is the viewer's right."""
from forge import *
from forge import _hex, _mix, _ramp, _noise, _new
import os
from figures import FIGURES, frame
# What is different in the pose that is being baked. Empty at rest.
POSE = {}
def part(name):
    """Everything built since the last call belongs to this layer. What is left at the end is the body."""
    for o in bpy.context.scene.objects:
        if o.type in ('MESH', 'CURVE') and 'part' not in o: o['part'] = name
def lid(s): return POSE.get('lid', 0) if POSE.get('side', s) == s else 0
def lids(p, r, mat, s, scale=(1, 1, 1)):
    """For whoever has none to be seen while their eyes are open."""
    k = lid(s)
    for way, amax in ((1, .85 + 1.1 * k), (-1, .8 + .5 * k)) if k else ():
        axis = Vector((.12, 0, way)).normalized(); o = lathe([(r * 1.24 * math.sin(amax * i / 14), r * 1.24 * math.cos(amax * i / 14)) for i in range(15)] + [(r * 1.08 * math.sin(amax), r * 1.08 * math.cos(amax))], p, mat, 40, axis.to_track_quat('Z', 'Y').to_euler(), sharp=60); o.scale = scale
def layer(who, name):
    """Leaves only one layer to the camera. The others still throw their shadows."""
    part('body'); layers, looks = FIGURES[who]; mine = looks[name][0] if name in looks else name
    for o in bpy.context.scene.objects:
        if 'part' in o: n = layers.index(o['part']) - layers.index(mine); o.is_holdout = n < 0; o.visible_camera = n <= 0
    if name in looks:
        w, h, ox, oy, px, _ = frame(who); (l, r, lo, hi), s = looks[name][1], bpy.context.scene.render; s.use_border = True; c = math.cos(math.radians(5))
        s.border_min_x, s.border_max_x, s.border_min_y, s.border_max_y = (ox + l * px) / w, (ox + r * px) / w, 1 - (oy - lo * c * px) / h, 1 - (oy - hi * c * px) / h
def pose(who, name): POSE.clear(); POSE.update(FIGURES[who][1].get(name, (0, 0, {}))[2])
def hide(color, dark, rough=.45, coat=0.0, cell=9, depth=.03, sss=.12):
    m, t, b = _new('hide'); L = t.links.new; col = _mix(t, _hex(dark), _hex(color), _ramp(t, _noise(t, 2.6, 7), .34, .64)); v = t.nodes.new('ShaderNodeTexVoronoi'); v.inputs['Scale'].default_value = cell; c = t.nodes.new('ShaderNodeTexCoord'); L(c.outputs['Object'], v.inputs['Vector'])
    col = _mix(t, col, _mix(t, col, _hex(dark), .55), _ramp(t, v.outputs['Distance'], .5, .1)); ao = t.nodes.new('ShaderNodeAmbientOcclusion'); ao.inputs['Distance'].default_value = .4; ao.samples = 6; L(_mix(t, _hex(dark), col, _ramp(t, ao.outputs['AO'], .2, .8)), b.inputs['Base Color'])
    b.inputs['Roughness'].default_value = rough; b.inputs['Coat Weight'].default_value = coat; b.inputs['Coat Roughness'].default_value = .2; b.inputs['Subsurface Weight'].default_value = sss; b.inputs['Subsurface Radius'].default_value = (.25, .08, .05)
    p = t.nodes.new('ShaderNodeBump'); p.inputs['Distance'].default_value = depth; p.inputs['Strength'].default_value = .7; L(v.outputs['Distance'], p.inputs['Height']); q = t.nodes.new('ShaderNodeBump'); q.inputs['Distance'].default_value = depth * .5; q.inputs['Strength'].default_value = .5; L(_noise(t, 16, 8), q.inputs['Height']); L(p.outputs[0], q.inputs['Normal']); L(q.outputs[0], b.inputs['Normal']); return m
def flesh(parts, mat, voxel=.028, smooth=10):
    """Blobs melted into one body. Each part: (radius, place, scale)."""
    os_ = [ball(r, p, mat, s, 28) for r, p, s in parts]; bpy.ops.object.select_all(action='DESELECT')
    for o in os_: o.select_set(True)
    bpy.context.view_layer.objects.active = os_[0]; bpy.ops.object.join(); o = bpy.context.object; o.modifiers.clear(); r = o.modifiers.new('r', 'REMESH'); r.mode = 'VOXEL'; r.voxel_size = voxel; r.use_smooth_shade = True; s = o.modifiers.new('s', 'SMOOTH'); s.factor = .5; s.iterations = smooth; return o
def eye(p, r, iris, glow, look=(1, 0, 0), slit=1.0, white='#e9dcc2'):
    k = POSE.get('look', (0, 0)); d = (Vector(look).normalized() + Vector((0, *k))).normalized(); q = d.to_track_quat('Z', 'Y').to_euler(); P = Vector(p); ball(r, p, plain(white, 0, .12, Coat_Weight=1.0))
    if lid(math.copysign(1, P.y)) == 1: return   # the iris stands out further than a lid
    for k, h, m in ((.66, .80, plain('#120a08', 0, .3)), (.58, .87, plain(iris, 0, .2, Emission_Color=_hex(iris), Emission_Strength=glow)), (.27, .97, plain('#050303', 0, .1))):
        a = lathe([(0, 0), (r * k * .7, 0), (r * k, -r * (1 - h) * .9)], P + d * r * (h + .15 * (k < .6) + .04), m, 32, q, sharp=80)
        if k < .3: a.scale = (slit, 1, 1)
    g = ball(r * 1.09, P + d * r * .06, glass('#ffffff', .02, 1.0)); g.visible_shadow = False
def kryll():
    m = hide('#a81f34', '#2e0710', .32, .8, 5, .035); d = hide('#5c0f22', '#1c0409', .35, .8, 7, .03); g = BRONZE()
    flesh([(1, (0, 0, .1), (.92, 1.0, .9)), (.5, (.55, 0, -.42), (1, 1.15, .7)), (.36, (.5, .5, -.1), (1, 1, .8)), (.36, (.5, -.5, -.1), (1, 1, .8)), (.55, (-.1, 0, -1.0), (1, 1, 1.2))], m)
    for i in range(5): z = .95 - abs(i - 2) * .12; a = (i - 2) * .42; lathe([(.2, 0), (.15, .25), (.06, .5), (0, .62)], (-.05, .9 * math.sin(a), .1 + .82 * math.cos(a)), d, 20, (-a, -.25, 0), sharp=80)
    for s in (-1, 1):
        eye((.74, s * .4, .16), .235, '#ff6a00', .35, (1, -s * .08, -.05), .35); lids((.74, s * .4, .16), .235, d, s)
        prism([(-.5, -.1), (.42, -.18), (.5, .02), (.1, .17), (-.42, .15)], .3, (.76, s * .43, .36), d, (math.pi / 2 + .2, 0, math.pi / 2) if False else (.0, .35, 0), bevel=.06) if False else flesh([(.17, (.86, s * .12, .27), (1.1, 1, .7)), (.18, (.88, s * .32, .38), (1.1, 1.2, .7)), (.17, (.78, s * .55, .5), (1.1, 1.2, .7)), (.13, (.62, s * .75, .6), (1, 1, .7))], d, .022, 6)
        part('head'); tube([(.35, s * .45, .8), (.3, s * .72, 1.15), (.35, s * .86, 1.5), (.5, s * 1.05, 1.72)], .05, m, True); ball(.085, (.5, s * 1.05, 1.73), lamp('#ff9a2a', 2.2)); part('feeler1' if s < 0 else 'feeler2')
        for k in range(3): tube([(.75, s * (.16 + k * .15), -.36), (1.05, s * (.3 + k * .16), -.5), (1.12, s * (.24 + k * .12), -.78 + k * .06), (1.05, s * (.08 + k * .09), -.92 + k * .1)], .062 - k * .008, d, True)
        prism([(0, -.1), (.7, .1), (.95, .5), (.5, .32), (0, .22)], .1, (-.2, s * .82, -.05), m, (math.pi / 2, 0, s * 1.35 + (0 if s > 0 else 0)), bevel=.045); part('head')
        lathe([(.62, -.18), (.7, 0), (.56, .16), (.2, .24)], (-.2, s * 1.28, -1.45), g, sharp=50); torus(.6, .04, (-.2, s * 1.28, -1.4), COPPER()); part('body')
    box((.12, .3, .1), (.92, 0, -.56), plain('#0a0204', 0, .4), bevel=.03); part('head'); robe = plain('#2a1338', 0, .75, Sheen_Weight=.6); lathe([(1.7, -3.2), (1.55, -1.9), (1.05, -1.45), (.72, -1.2)], (-.15, 0, 0), robe, 64, sharp=80); part('body')
    ring(26, .8, lambda x, y, a: box((.3, .12, .34), (x - .1, y, -1.36), plain('#e6dcc4', 0, .7, Subsurface_Weight=.2), (0, .55, a), .035)); part('collar'); cyl(.2, .09, (.98, 0, -1.72), g, rot=(0, 1.3, 0)); ball(.11, (1.08, 0, -1.7), plain('#c01838', .1, .08, Coat_Weight=1.0)); tube([(.7, -.65, -1.4), (1.0, -.3, -1.66), (1.0, .3, -1.66), (.7, .65, -1.4)], .035, g, True)
def motkaj():
    m = hide('#a9622c', '#3f1c0c', .5, .15, 11, .03, .25); p = hide('#c98f5e', '#5a2c18', .5, .15, 14, .02, .3); g = BRONZE(); k = plain('#e8dcc0', 0, .25, Subsurface_Weight=.3, Coat_Weight=.6)
    flesh([(1, (0, 0, .1), (.88, .98, .95)), (.62, (.1, .5, -.5), (1, .9, .8)), (.62, (.1, -.5, -.5), (1, .9, .8)), (.7, (0, 0, -.95), (1, 1.35, .7)), (.24, (.72, .44, .42), (1, 1.3, .55)), (.24, (.72, -.44, .42), (1, 1.3, .55))], m); flesh([(.4, (.8, .27, -.32), (.9, 1, .75)), (.4, (.8, -.27, -.32), (.9, 1, .75)), (.26, (.85, 0, -.66), (.9, 1.5, .7))], p); ball(.19, (1.14, 0, -.05), plain('#3a120c', 0, .22, Coat_Weight=1.0), (.8, 1.35, .8))
    for s in (-1, 1):
        eye((.74, s * .37, .2), .2, '#d8a020' if s > 0 else '#3fb8a0', .4, (1, -s * .04, -.02)); lids((.74, s * .37, .2), .2, m, s); flesh([(.17, (.84, s * .25, .35 - (s < 0) * .03), (.9, 1.2, .5)), (.17, (.8, s * .46, .37 - (s < 0) * .03), (.9, 1.2, .5))], m, .022, 5); tube([(1.02, s * .3, -.52), (1.14, s * .34, -.85), (1.2, s * .3, -1.15), (1.24, s * .24, -1.32)], .085, k, True); torus(.09, .025, (1.08, s * .31, -.62), g, (0, .2, 0))
        flesh([(.27, (-.05, s * 1.0, .1), (.35, .8, 1.15)), (.2, (.02, s * 1.12, -.1), (.35, .6, 1))], m, .025, 6); [torus(.09 + i * .02, .02, (.08, s * (1.18 - i * .02), -.34 - i * .1), g, (0, .3, s * .4)) for i in range(2)]
        for i in range(3): tube([(1.1, s * (.3 + i * .09), -.25 - i * .06), (1.3, s * (.62 + i * .1), -.28 - i * .12), (1.2, s * (.95 + i * .06), -.45 - i * .16)], .013, plain('#1a0d08', 0, .5), True)
    part('head'); torus(.245, .03, (.94, -.37, .2), g, (0, math.pi / 2, 0)); tube([(.92, -.6, .15), (.7, -.9, -.4), (.8, -.8, -1.2)], .012, g, True); part('monocle'); cap = plain('#0d4a4a', 0, .7, Sheen_Weight=.8); lathe([(.72, 0), (.76, .08), (.7, .12), (.56, .6), (.5, .66), (0, .68)], (-.12, 0, .82), cap, 64, (0, -.12, 0), sharp=50); torus(.72, .045, (-.11, 0, .92), g, (0, -.12, 0)); ball(.12, (.58, 0, 1.0), plain('#7a1fc0', .1, .08, Coat_Weight=1.0)); part('hat')
    lathe([(1.95, -3.2), (1.75, -1.95), (1.2, -1.4), (.8, -1.25)], (-.15, 0, 0), plain('#0f5a5a', 0, .7, Sheen_Weight=.7), 64, sharp=80); fur = plain('#d9c39a', 0, .9, Sheen_Weight=.9)
    for i in range(30): a = math.tau * i / 30; o = ball(.25, (-.12 + 1.03 * math.cos(a), 1.12 * math.sin(a), -1.5), fur, (1, 1, .85), 14)
    for i in range(3): ball(.1, (1.22 + i * .1, 0, -1.85 - i * .28), g)
def brakkat():
    from rock import stone, boulder; m = stone('#77629c', '#2c2044', '#a08cc4'); i = SLATE(); c = plain('#0fae9c', .05, .1, Transmission_Weight=.4, Coat_Weight=1.0, Emission_Color=_hex('#0fae9c'), Emission_Strength=.15 + .4 * POSE.get('glow', 0)); B = lambda p, r, k, sc=(1, 1, 1), amp=.16: setattr(boulder(p, r, m, k, 5, amp), 'scale', sc)
    B((0, 0, .15), 1.0, 5.2, (.88, 1.02, 1.05), .14); B((.35, 0, -.62), .72, 9.1, (.9, 1.2, .72)); B((.68, 0, .5), .4, 2, (.85, 2.15, .52), .2); B((.98, 0, .02), .19, 7, (.9, 1, 1.7)); B((-.1, 0, -1.15), .8, 4, (1, 1.2, .8))
    for s in (-1, 1): ball(.17, (.84, s * .37, .2), plain('#0a0610', 0, .6), (.6, 1.45, .8)); lid(s) == 1 or ball(.1, (.95, s * .37 + POSE.get('look', (0, 0))[0] * .2, .2), lamp('#ff9a14', 1.8), (.7, 1.3, .8)); lids((.88, s * .37, .2), .15, m, s, (.9, 1.4, .8)); B((.66, s * .56, -.16), .34, 3 + s, (.9, 1, .8)); B((-.05, s * 1.0, .12), .27, 6 + s); part('head'); lathe([(.9, -.4), (.95, 0), (.78, .34), (.3, .56), (0, .6)], (-.2, s * 1.42, -1.42), i, 64, (s * -.25, 0, 0), sharp=50); torus(.93, .05, (-.2, s * 1.42, -1.42), BRONZE(), (s * -.25, 0, 0)); ring(9, .84, lambda x, y, a: ball(.05, (-.2 + x, s * 1.42 + y, -1.2 - y * s * .25), BRONZE())); part('body')
    box((.2, .6, .06), (.98, 0, -.58), plain('#08050c', 0, .8), (0, .1, 0), .025); r = random.Random(3)
    for s in (-1, 1): B((1.0, s * .2, -.72), .08, 3 + s, (1, 1, 1.3))
    for k in range(13): y = (k - 6) * .125; h = .62 - abs(k - 6) * .05 + r.random() * .15; lathe([(.1, -.3), (.11, h * .65), (.02, h), (0, h * 1.01)], (.05 + r.random() * .2, y, 1.02 - abs(y) * .45), c, 6, (-y * .8, .1 + r.random() * .25, r.random()), sharp=8, bevel=.005)
    part('head')
    lathe([(1.7, -3.2), (1.5, -1.8), (.95, -1.25)], (-.2, 0, 0), DARK(), 48); lathe([(.24, 0), (.2, .08), (0, .1)], (1.0, 0, -1.85), BRONZE(), 8, (0, 1.25, 0)); ball(.1, (1.1, 0, -1.82), c)
MOOD = {'kryll': '#ff2a3a', 'motkaj': '#ff9a3a', 'brakkat': '#7a5aff'}
def setup(name):
    name, _, what = name.partition('@'); pose(name, what); globals()[name](); w, h, ox, oy, px, scale = frame(name); stage(w, h, ox, oy, elev=math.radians(5), azim=0, samples=int(os.environ.get('SPP', 160)), scale=scale, ground=False, px=px, sun=2.6, exposure=.25)
    if what: layer(name, what)
    for p, col, e, z in (((-3, 3.4, 2.2), MOOD[name], 420, 1.6), ((-3, -3.4, .5), '#3a7aff', 160, 1.6), ((5, -3.5, 3), '#ffe2bd', 190, 2.0)):
        l = bpy.data.lights.new('a', 'AREA'); l.energy = e; l.color = _hex(col)[:3]; l.size = z; o = bpy.data.objects.new('a', l); bpy.context.collection.objects.link(o); o.location = p; o.rotation_euler = (-Vector(p)).to_track_quat('-Z', 'Y').to_euler()
