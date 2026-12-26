"""The ambassadors, seen on the comms screen. The viewer stands at +x; +y is the viewer's right."""
from forge import *
from forge import _hex, _mix, _ramp, _noise, _new, _obj
from mathutils import Matrix
import os
from figures import FIGURES, frame
# What is different in the pose that is being baked. Empty at rest.
POSE = {}
def part(name):
    """Everything built since the last call belongs to this layer. What is left at the end is the body."""
    for o in bpy.context.scene.objects:
        if o.type in ('MESH', 'CURVE') and 'part' not in o: o['part'] = name
def lid(s): return POSE.get('lid', 0) if POSE.get('side', s) == s else 0
def lids(p, r, mat, s, scale=(1, 1, 1), rest=0, lash=None):
    """For whoever has none to be seen while their eyes are open. `rest` is how far they hang when somebody is tired, and `lash` draws the edge of the upper one, and a crease in it."""
    k = max(rest, lid(s))
    for way, amax in ((1, .85 + (.9 if lash else 1.1) * k), (-1, .8 + (.58 if lash else .5) * k)) if k else ():
        axis = Vector((.12, 0, way)).normalized(); o = lathe([(r * 1.24 * math.sin(amax * i / 14), r * 1.24 * math.cos(amax * i / 14)) for i in range(15)] + [(r * 1.08 * math.sin(amax), r * 1.08 * math.cos(amax))], p, mat, 40, axis.to_track_quat('Z', 'Y').to_euler(), sharp=60); o.scale = scale
        for a, thick, m in ((amax, .04 + .03 * k, lash), (amax * .66, .02, plain('#77747b', 0, .7))) if lash and way > 0 else (): torus(r * 1.22 * math.sin(a), r * thick, Vector(p) + axis * r * 1.22 * math.cos(a), m, axis.to_track_quat('Z', 'Y').to_euler())
def layer(who, name):
    """Leaves only one layer to the camera. The others still throw their shadows."""
    part('body'); layers, looks = FIGURES[who]; mine = looks[name][0] if name in looks else name
    for o in bpy.context.scene.objects:
        if 'part' in o: n = layers.index(o['part']) - layers.index(mine); o.is_holdout = n < 0; o.visible_camera = n == 0 or n < 0 and 'pane' not in o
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
def clear(color, much):
    """Lets whatever is behind it through, in whichever layer that is."""
    m, t, b = _new('clear'); b.inputs['Base Color'].default_value = (0, 0, 0, 1); b.inputs['Emission Color'].default_value = _hex(color); b.inputs['Emission Strength'].default_value = 1; b.inputs['Alpha'].default_value = much; return m
def shadow():
    """Darkens what is behind it, most in the middle and not at all at the edge."""
    m = clear('#000000', 0); t = m.node_tree; c = t.nodes.new('ShaderNodeTexCoord'); far = t.nodes.new('ShaderNodeVectorMath'); far.operation = 'LENGTH'; n = t.nodes.new('ShaderNodeVectorMath'); n.operation = 'MULTIPLY_ADD'; n.inputs[1].default_value = (0, 2, 2); n.inputs[2].default_value = (0, -1, -1)
    t.links.new(c.outputs['Generated'], n.inputs[0]); t.links.new(n.outputs[0], far.inputs[0]); lit = _ramp(t, far.outputs['Value'], 1, .35); lit.node.inputs['To Max'].default_value = .4; lit.node.interpolation_type = 'SMOOTHSTEP'; t.links.new(lit, t.nodes['Principled BSDF'].inputs['Alpha']); return m
def motkaj(wrapped=False):
    m = hide('#a9622c', '#3f1c0c', .5, .15, 11, .03, .25); p = hide('#c98f5e', '#5a2c18', .5, .15, 14, .02, .3); g = BRONZE(); k = plain('#e8dcc0', 0, .25, Subsurface_Weight=.3, Coat_Weight=.6)
    flesh([(1, (0, 0, .1), (.88, .98, .95)), (.62, (.1, .5, -.5), (1, .9, .8)), (.62, (.1, -.5, -.5), (1, .9, .8)), (.7, (0, 0, -.95), (1, 1.35, .7)), (.24, (.72, .44, .42), (1, 1.3, .55)), (.24, (.72, -.44, .42), (1, 1.3, .55))], m); flesh([(.4, (.8, .27, -.32), (.9, 1, .75)), (.4, (.8, -.27, -.32), (.9, 1, .75)), (.26, (.85, 0, -.66), (.9, 1.5, .7))], p); ball(.19, (1.14, 0, -.05), plain('#3a120c', 0, .22, Coat_Weight=1.0), (.8, 1.35, .8))
    for s in (-1, 1):
        big = .225 if wrapped and s < 0 else .2; eye((.74, s * .37, .2), big, '#d8a020' if s > 0 else '#3fb8a0', .4, (1, -s * .04, -.02)); lids((.74, s * .37, .2), big, m, s); flesh([(.17, (.84, s * .25, .35 - (s < 0) * .03), (.9, 1.2, .5)), (.17, (.8, s * .46, .37 - (s < 0) * .03), (.9, 1.2, .5))], m, .022, 5); tube([(1.02, s * .3, -.52), (1.14, s * .34, -.85), (1.2, s * .3, -1.15), (1.24, s * .24, -1.32)], .085, k, True); torus(.09, .025, (1.08, s * .31, -.62), g, (0, .2, 0))
        flesh([(.27, (-.05, s * 1.0, .1), (.35, .8, 1.15)), (.2, (.02, s * 1.12, -.1), (.35, .6, 1))], m, .025, 6); [torus(.09 + i * .02, .02, (.08, s * (1.18 - i * .02), -.34 - i * .1), g, (0, .3, s * .4)) for i in range(2)]
        for i in range(3): tube([(1.1, s * (.3 + i * .09), -.25 - i * .06), (1.3, s * (.62 + i * .1), -.28 - i * .12), (1.2, s * (.95 + i * .06), -.45 - i * .16)], .013, plain('#1a0d08', 0, .5), True)
    part('head'); rim = torus(.245, .03, (.94, -.37, .2), g, (0, math.pi / 2, 0)); glare = clear('#ffffff', .85)
    # Without a pane and its glints the ring looks like a mark on his face. The head is baked as if there were none.
    for o in (ball(.235, (.95, -.37, .2), clear('#bfe6ff', .1), (.12, 1, 1)), *(prism([(q * math.cos(a), q * math.sin(a)) for q, way in ((far, 1), (near, -1)) for a in [math.radians(mid + way * (k - 4) * wide / 8) for k in range(9)]], .01, (1.0, -.37, .2), glare, (math.pi / 2, 0, math.pi / 2), 0) for far, near, mid, wide in ((.2, .135, 138, 62), (.19, .155, -42, 34)))): o.visible_shadow = o.visible_diffuse = o.visible_glossy = o.visible_transmission = False; o['pane'] = 1
    if wrapped: rim.visible_shadow = False
    else: tube([(.92, -.6, .15), (.7, -.9, -.4), (.8, -.8, -1.2)], .012, g, True)
    part('monocle'); cap = plain('#0d4a4a', 0, .7, Sheen_Weight=.8); lathe([(.72, 0), (.76, .08), (.7, .12), (.56, .6), (.5, .66), (0, .68)], (-.12, 0, .82), cap, 64, (0, -.12, 0), sharp=50); torus(.72, .045, (-.11, 0, .92), g, (0, -.12, 0)); ball(.12, (.58, 0, 1.0), plain('#7a1fc0', .1, .08, Coat_Weight=1.0)); part('hat')
    lathe([(1.95 - .2 * wrapped, -3.2), (1.75 - .2 * wrapped, -1.95), (1.2, -1.4), (.8, -1.25)], (-.15, 0, 0), plain('#0f5a5a', 0, .7, Sheen_Weight=.7), 64, sharp=80); fur = plain('#d9c39a', 0, .9, Sheen_Weight=.9)
    if wrapped: blanket()
    else:
        for i in range(30): a = math.tau * i / 30; o = ball(.25, (-.12 + 1.03 * math.cos(a), 1.12 * math.sin(a), -1.5), fur, (1, 1, .85), 14)
    for i in range(3): ball(.1, (1.22 + i * .1, 0, -1.85 - i * .28), g)
def blanket():
    """Round the shoulders, open in front."""
    bm = bmesh.new(); g = []
    for i in range(121):
        u = i / 120; g.append([])
        for j in range(33):
            v = j / 32; a = .05 + .3 * v * v + (math.tau - .1 - .6 * v * v) * u; q = .95 + .92 * v ** .72 + .045 * math.sin(i * .52 + math.sin(i * .17) * 1.5) * (.35 + v)
            g[-1].append(bm.verts.new((-.15 + q * math.cos(a) * .97, q * math.sin(a), -1.2 - .1 * math.cos(a) - .95 * v ** 1.7 + .1 * math.sin(math.pi * min(1, v * 4)))))
    for a, b in zip(g, g[1:]):
        for j in range(32): bm.faces.new((a[j], b[j], b[j + 1], a[j + 1]))
    o = _obj(bm, plain('#c4ab84', 0, .9, Sheen_Weight=.9), bevel=0, sharp=80); [o.data.materials.append(plain(c, 0, .9, Sheen_Weight=.9)) for c in ('#a5745c', '#7d9086')]; o.modifiers.new('s', 'SOLIDIFY').thickness = .09
    for n, f in enumerate(o.data.polygons): f.material_index = 1 if n // 32 % 8 == 1 or n % 32 % 7 == 2 else 2 if n // 32 % 8 == 5 or n % 32 % 7 == 5 else 0
def odo_blanket(): motkaj(True)
def brakkat():
    from rock import stone, boulder; m = stone('#77629c', '#2c2044', '#a08cc4'); i = SLATE(); c = plain('#0fae9c', .05, .1, Transmission_Weight=.4, Coat_Weight=1.0, Emission_Color=_hex('#0fae9c'), Emission_Strength=.15 + .4 * POSE.get('glow', 0)); B = lambda p, r, k, sc=(1, 1, 1), amp=.16: setattr(boulder(p, r, m, k, 5, amp), 'scale', sc)
    B((0, 0, .15), 1.0, 5.2, (.88, 1.02, 1.05), .14); B((.35, 0, -.62), .72, 9.1, (.9, 1.2, .72)); B((.68, 0, .5), .4, 2, (.85, 2.15, .52), .2); B((.98, 0, .02), .19, 7, (.9, 1, 1.7)); B((-.1, 0, -1.15), .8, 4, (1, 1.2, .8))
    for s in (-1, 1): ball(.17, (.84, s * .37, .2), plain('#0a0610', 0, .6), (.6, 1.45, .8)); lid(s) == 1 or ball(.1, (.95, s * .37 + POSE.get('look', (0, 0))[0] * .2, .2), lamp('#ff9a14', 1.8), (.7, 1.3, .8)); lids((.88, s * .37, .2), .15, m, s, (.9, 1.4, .8)); B((.66, s * .56, -.16), .34, 3 + s, (.9, 1, .8)); B((-.05, s * 1.0, .12), .27, 6 + s); part('head'); lathe([(.9, -.4), (.95, 0), (.78, .34), (.3, .56), (0, .6)], (-.2, s * 1.42, -1.42), i, 64, (s * -.25, 0, 0), sharp=50); torus(.93, .05, (-.2, s * 1.42, -1.42), BRONZE(), (s * -.25, 0, 0)); ring(9, .84, lambda x, y, a: ball(.05, (-.2 + x, s * 1.42 + y, -1.2 - y * s * .25), BRONZE())); part('body')
    box((.2, .6, .06), (.98, 0, -.58), plain('#08050c', 0, .8), (0, .1, 0), .025); r = random.Random(3)
    for s in (-1, 1): B((1.0, s * .2, -.72), .08, 3 + s, (1, 1, 1.3))
    for k in range(13): y = (k - 6) * .125; h = .62 - abs(k - 6) * .05 + r.random() * .15; lathe([(.1, -.3), (.11, h * .65), (.02, h), (0, h * 1.01)], (.05 + r.random() * .2, y, 1.02 - abs(y) * .45), c, 6, (-y * .8, .1 + r.random() * .25, r.random()), sharp=8, bevel=.005)
    part('head')
    lathe([(1.7, -3.2), (1.5, -1.8), (.95, -1.25)], (-.2, 0, 0), DARK(), 48); lathe([(.24, 0), (.2, .08), (0, .1)], (1.0, 0, -1.85), BRONZE(), 8, (0, 1.25, 0)); ball(.1, (1.1, 0, -1.82), c)
def wren():
    m = hide('#a3a5ab', '#696971', .55, .1, 8, .01, .2); p = hide('#dccbbb', '#a8968a', .55, .1, 7, .005, .3); lash = plain('#332c30', 0, .7); hair = plain('#424b5c', 0, .5, Sheen_Weight=.5); white = plain('#f1eadc', 0, .6, Sheen_Weight=.4); wool = plain('#34507e', 0, .75, Sheen_Weight=.6); horn = plain('#c9b590', 0, .4, Coat_Weight=.3); say = POSE.get('say', 0)
    flesh([(1, (0, 0, .1), (.88, .95, .95)), (.62, (.1, .5, -.48), (1, .9, .85)), (.62, (.1, -.5, -.48), (1, .9, .85)), (.8, (-.05, 0, -1.0), (1, 1.1, .9)), (.78, (-.08, 0, -1.4), (1, 1.1, .9))], m); flesh([(.38, (.8, .25, -.28), (.9, 1, .78)), (.38, (.8, -.25, -.28), (.9, 1, .78))], p); flesh([(.27, (.8, 0, -.54 - .2 * say), (.9, 1.25, .6))], p); ball(.2, (.84, 0, -.52), plain('#3a1517', 0, .5), (.8, 1.1, .7)); ball(.16, (1.12, 0, -.03), plain('#4a3a3c', 0, .25, Coat_Weight=1.0), (.8, 1.35, .75))
    r = random.Random(5)
    for i in range(34):   # parted on one side and brushed flat, thinner towards the brow and the temples
        front = max(0, i - 20) / 13; x0 = -.55 + i * .035 + front * r.uniform(-.01, .03)
        for end in (-1.2, 1.12):
            to, thick = end * (1 - .38 * front) + r.uniform(-.16, .1), .034 - .02 * front
            way = [(x0 - .26 * t * t, -.42 + (to + .42) * t, t) for j in range(11) for t in [j / 10]]; tube([(x, .955 * c * math.sin(a), .1 + .955 * c * math.cos(a)) for x, a, t in way for c in [math.sqrt(1 - (x / .885) ** 2) * (1 - .025 * t)]], thick, hair, True, .15)
    for s in (-1, 1):
        eye((.74, s * .36, .18), .19, '#4d2f1c', .08, (1, -s * .04, -.02)); lids((.74, s * .36, .18), .19, m, s, rest=.24, lash=lash); flesh([(.1 - k * .006, (.9 - .012 * k * k, s * (.16 + k * .075), .5 - .008 * k * k), (.9, 1.1, .6)) for k in range(6)], white, .02, 5)
        tube([(1.0, s * .25, -.5), (1.1, s * .28, -.8), (1.14, s * .25, -1.12)], .075, white, True, .6)
        for i in range(15): y = i / 14; tube([(1.13 - y * .1, s * (.05 + y * .33), -.17 - y * .03), (1.21 - y * .14, s * (.14 + y * .56), -.33 - y * .05), (1.14 - y * .22, s * (.2 + y * .7), -.7 + y * .06)], .03, white, True, .35)
    for o in bpy.context.scene.objects: o.matrix_world = Matrix.Translation((0, 0, .24)) @ Matrix.Rotation(.06, 4, 'Y') @ Matrix.Scale(.9, 4) @ o.matrix_basis   # smaller than Odo, and a little bowed
    part('head'); lathe([(1.72, -3.2), (1.7, -2.4), (1.63, -2.05), (1.5, -1.75), (1.33, -1.5), (1.13, -1.3), (.9, -1.14), (.7, -1.05)], (-.2, 0, 0), wool, 64, sharp=80); lathe([(.93, -1.3), (.82, -.97), (.76, -.95), (.74, -1.25)], (-.12, 0, 0), white, 64, sharp=50); [prism([(0, .12), (s * .34, .1), (s * .3, -.12), (s * .13, -.27)], .05, (.8, 0, -1.12), white, (math.pi / 2 - .5, 0, math.pi / 2), .02) for s in (-1, 1)]
    lathe([(.75, -1.25), (.752, -.965), (.6, -.955), (0, -.955)], (-.12, 0, 0), plain('#5d5a5e', 0, .8, Emission_Color=_hex('#5d5a5e'), Emission_Strength=.3), 64, sharp=80)   # his neck goes on in the collar, for when he tilts his head. It lights itself, because it is dark in there
    for i in range(3): [ball(.065, (1.0 + i * .16, y, -1.32 - i * .2), horn, (.7, 1, 1)) for y in (-.25, .25)]
    part('body')
    # One arm carries somebody's coat, and the other hand keeps it straight.
    had = set(bpy.context.scene.objects)
    tube([(-.1, .9, -1.55), (.4, 1.42, -1.72), (.85, 1.6, -1.84), (1.25, 1.3, -1.8), (1.42, .6, -1.67), (1.44, .02, -1.6)], .21, wool, True); part('body')
    oil = plain('#d2ac2c', 0, .5, Coat_Weight=.35); cord = plain('#5a3820', 0, .85, Sheen_Weight=.7); bm = bmesh.new(); g = []
    for i in range(45):
        u = i / 44; g.append([bm.verts.new((1.56 - .16 * u + dx + .075 * math.sin(i * .62 + math.sin(i * .3)) * (.15 - 1.8 * min(0, dz)), .1 + .84 * u + (u - .4) * -.5 * min(0, dz), -1.6 - .16 * u * u + dz + .03 * math.sin(i * .4))) for j in range(27) for dx, dz in [(-.3 * math.cos(math.pi * j / 10), .3 * math.sin(math.pi * j / 10)) if j < 11 else (.3 + .006 * (j - 10), -.05 * (j - 10))]])
    for a, b in zip(g, g[1:]):
        for j in range(26): bm.faces.new((a[j], b[j], b[j + 1], a[j + 1]))
    _obj(bm, oil, bevel=0, sharp=80).modifiers.new('s', 'SOLIDIFY').thickness = .05
    tube([(1.72, .81, -1.42), (1.95, .8, -1.62), (2.05, .86, -2.4)], .1, oil, True, 1.4); [ball(.045, (1.98, .66, -1.66 - i * .24), cord, (.6, 1, 1)) for i in range(2)]; part('coat')
    for o in set(bpy.context.scene.objects) - had: o.location += Vector((.04, -.1, .16))
    # It lies on the front of the cloth, fingers along the folds and the thumb over the edge. Its shadow is a piece of the same layer, so that it goes where the hand goes.
    tube([(1.2, -1.75, -2.95), (1.75, -.95, -2.2), (1.98, -.42, -1.76)], .2, wool, True); lathe([(.2, 0), (.225, .02), (.22, .14), (.17, .14)], (1.97, -.44, -1.78), white, 40, Vector((.12, .62, .48)).to_track_quat('Z', 'Y').to_euler())
    skin = m.copy(); next(n for n in skin.node_tree.nodes if n.type == 'AMBIENT_OCCLUSION').only_local = True   # or the shadow would leave specks on it
    flesh([(.17, (2.0, -.3, -1.64), (.8, 1, 1)), (.23, (2.04, -.12, -1.57), (.6, 1.1, 1)), (.23, (2.05, .02, -1.57), (.55, 1, 1.05)),
        *((.102 - .012 * t, (2.1 - .1 * t * t, .06 + long * t * math.cos(tilt), z + long * t * math.sin(tilt)), (.9, 1, .92)) for z, tilt, long in ((-1.4, .0, .31), (-1.575, -.13, .36), (-1.745, -.3, .29)) for t in [k / 11 for k in range(12)]),
        *((.092 - .01 * t, (2.06 - .1 * t, -.12 + .2 * t, -1.42 + .2 * t), (.9, 1, 1)) for t in [k / 7 for k in range(8)])], skin, .014, 7)
    shade = ball(1, (2.05, .2, -1.66), shadow(), (.01, .46, .38)); shade.visible_shadow = shade.visible_diffuse = shade.visible_glossy = False; shade['pane'] = 1; part('hand')
    for o in bpy.context.scene.objects:
        if o.get('part') == 'hand': o.visible_shadow = False
MOOD = {'kryll': '#ff2a3a', 'motkaj': '#ff9a3a', 'brakkat': '#7a5aff', 'odo_blanket': '#ff9a3a', 'wren': '#ffc890'}
def setup(name):
    name, _, what = name.partition('@'); pose(name, what); globals()[name](); w, h, ox, oy, px, scale = frame(name); stage(w, h, ox, oy, elev=math.radians(5), azim=0, samples=int(os.environ.get('SPP', 160)) * (8 if what == 'hand' else 1), scale=scale, ground=False, px=px, sun=2.6, exposure=.25)
    if what: layer(name, what)
    for p, col, e, z in (((-3, 3.4, 2.2), MOOD[name], 420, 1.6), ((-3, -3.4, .5), '#3a7aff', 160, 1.6), ((5, -3.5, 3), '#ffe2bd', 190, 2.0)):
        l = bpy.data.lights.new('a', 'AREA'); l.energy = e; l.color = _hex(col)[:3]; l.size = z; o = bpy.data.objects.new('a', l); bpy.context.collection.objects.link(o); o.location = p; o.rotation_euler = (-Vector(p)).to_track_quat('-Z', 'Y').to_euler()
