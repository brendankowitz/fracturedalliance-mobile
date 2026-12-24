"""Modelling and rendering helpers. Everything in the game is modelled in code and path-traced to sprites.

One unit is one grid cell. The camera matches the board: a cell is 64 x 40 px at 1x.
"""
import math, random, warnings
import bpy, bmesh
from mathutils import Vector, noise
warnings.filterwarnings('ignore')

PX = 64 / math.sqrt(2)              # px per unit, across the screen
ELEV = math.asin(40 / 64)           # camera height that makes a cell 64 x 40
_mats = {}

def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True); _mats.clear()

# ---------------------------------------------------------------- materials
def _hex(h):
    h = h.lstrip('#'); h = h if len(h) == 6 else ''.join(ch * 2 for ch in h); v = [int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)]
    return tuple(c / 12.92 if c <= .04045 else ((c + .055) / 1.055) ** 2.4 for c in v) + (1,)

def _mix(t, a, b, fac, mode='MIX'):
    n = t.nodes.new('ShaderNodeMix'); n.data_type = 'RGBA'; n.blend_type = mode
    for i, v in ((6, a), (7, b), (0, fac)):
        if isinstance(v, bpy.types.NodeSocket): t.links.new(v, n.inputs[i])
        else: n.inputs[i].default_value = v
    return n.outputs[2]

def _ramp(t, src, lo, hi):
    n = t.nodes.new('ShaderNodeMapRange'); n.inputs['From Min'].default_value = lo; n.inputs['From Max'].default_value = hi
    t.links.new(src, n.inputs['Value']); return n.outputs['Result']

def _noise(t, scale, detail=6):
    n = t.nodes.new('ShaderNodeTexNoise'); n.inputs['Scale'].default_value = scale; n.inputs['Detail'].default_value = detail
    c = t.nodes.new('ShaderNodeTexCoord'); t.links.new(c.outputs['Object'], n.inputs['Vector']); return n.outputs[0]

def _new(name):
    m = bpy.data.materials.new(name); m.use_nodes = True; t = m.node_tree
    return m, t, t.nodes['Principled BSDF']

def paint(color, metal=.35, rough=.42, wear=1.0, bare='#c9c2b4', grime=.75):
    """Painted plate: bare metal on the edges, dirt in the corners, slow variation over the faces."""
    key = ('paint', color, metal, rough, wear, bare, grime)
    if key in _mats: return _mats[key]
    m, t, b = _new('paint'); L = t.links.new
    patchy = _mix(t, _hex(color), tuple(c * .62 for c in _hex(color)[:3]) + (1,), _ramp(t, _noise(t, 7), .42, .72))
    ao = t.nodes.new('ShaderNodeAmbientOcclusion'); ao.inputs['Distance'].default_value = .16; ao.samples = 6
    dirty = _mix(t, tuple(c * (1 - grime) for c in _hex('#4a3a2c')[:3]) + (1,), patchy, _ramp(t, ao.outputs['AO'], .25, .85))
    geo = t.nodes.new('ShaderNodeNewGeometry'); bev = t.nodes.new('ShaderNodeBevel'); bev.inputs['Radius'].default_value = .022; bev.samples = 6
    dot = t.nodes.new('ShaderNodeVectorMath'); dot.operation = 'DOT_PRODUCT'; L(geo.outputs['Normal'], dot.inputs[0]); L(bev.outputs[0], dot.inputs[1])
    edge = _ramp(t, dot.outputs['Value'], .995, .9); scr = _ramp(t, _noise(t, 34, 3), .4, .62)
    mul = t.nodes.new('ShaderNodeMath'); mul.operation = 'MULTIPLY'; L(edge, mul.inputs[0]); L(scr, mul.inputs[1])
    mu2 = t.nodes.new('ShaderNodeMath'); mu2.operation = 'MULTIPLY'; L(mul.outputs[0], mu2.inputs[0]); mu2.inputs[1].default_value = wear
    L(_mix(t, dirty, _hex(bare), mu2.outputs[0]), b.inputs['Base Color'])
    b.inputs['Metallic'].default_value = metal; L(_ramp(t, _noise(t, 18), .1, 1.25), b.inputs['Roughness']); r = b.inputs['Roughness'].links[0].from_node
    r.inputs['To Min'].default_value = rough - .14; r.inputs['To Max'].default_value = rough + .2
    bump = t.nodes.new('ShaderNodeBump'); bump.inputs['Strength'].default_value = .12; bump.inputs['Distance'].default_value = .01; L(_noise(t, 46, 4), bump.inputs['Height']); L(bump.outputs[0], b.inputs['Normal'])
    _mats[key] = m; return m

def plain(color, metal=0, rough=.5, **k):
    key = ('plain', color, metal, rough, tuple(k.items()))
    if key in _mats: return _mats[key]
    m, t, b = _new('plain'); b.inputs['Base Color'].default_value = _hex(color); b.inputs['Metallic'].default_value = metal; b.inputs['Roughness'].default_value = rough
    for n, v in k.items(): b.inputs[n.replace('_', ' ')].default_value = v
    _mats[key] = m; return m

def lamp(color, power=6):
    key = ('lamp', color, power)
    if key in _mats: return _mats[key]
    m, t, b = _new('lamp'); b.inputs['Base Color'].default_value = (0, 0, 0, 1); b.inputs['Emission Color'].default_value = _hex(color); b.inputs['Emission Strength'].default_value = power
    _mats[key] = m; return m

def glass(color, rough=.04, trans=.9): return plain(color, 0, rough, Transmission_Weight=trans, IOR=1.3, Coat_Weight=1.0)

COPPER = lambda: paint('#b4543a', .55, .36); BRONZE = lambda: paint('#c08a35', .75, .34); VERD = lambda: paint('#3d8f78', .4, .42)
STEEL = lambda: paint('#7d8899', .75, .36); DARK = lambda: paint('#2c313c', .6, .45); CREAM = lambda: paint('#d8cba9', .2, .45); SLATE = lambda: paint('#4a5a78', .55, .4)
WINDOW = lambda: lamp('#ffb84a', 2.2)

# ---------------------------------------------------------------- shapes
def finish(o, mat, bevel=.012, sharp=32):
    me = o.data; bm = bmesh.new(); bm.from_mesh(me); bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    for f in bm.faces: f.smooth = True
    for e in bm.edges:
        if len(e.link_faces) == 2: e.smooth = e.calc_face_angle(0) < math.radians(sharp)
    bm.to_mesh(me); bm.free(); me.materials.clear(); me.materials.append(mat)
    if bevel:
        b = o.modifiers.new('b', 'BEVEL'); b.width = bevel; b.segments = 3; b.limit_method = 'ANGLE'; b.angle_limit = math.radians(sharp); b.harden_normals = True
    return o

def _obj(bm, mat, loc=(0, 0, 0), rot=(0, 0, 0), bevel=.012, sharp=32):
    me = bpy.data.meshes.new('m'); bm.to_mesh(me); bm.free(); o = bpy.data.objects.new('o', me); bpy.context.collection.objects.link(o)
    o.location = loc; o.rotation_euler = rot; return finish(o, mat, bevel, sharp)

def box(size, loc, mat, rot=(0, 0, 0), bevel=.014, taper=1.0):
    """loc is the middle of the base."""
    bm = bmesh.new(); bmesh.ops.create_cube(bm, size=1)
    for v in bm.verts:
        k = taper if v.co.z > 0 else 1; v.co = Vector((v.co.x * size[0] * k, v.co.y * size[1] * k, (v.co.z + .5) * size[2]))
    return _obj(bm, mat, loc, rot, bevel)

def lathe(profile, loc, mat, n=48, rot=(0, 0, 0), bevel=0, sharp=32):
    """Spins (radius, height) pairs round the vertical."""
    bm = bmesh.new(); rings = []
    for r, z in profile:
        rings.append([bm.verts.new((0, 0, z))] if r < 1e-5 else [bm.verts.new((r * math.cos(a), r * math.sin(a), z)) for a in (math.tau * i / n for i in range(n))])
    for a, b in zip(rings, rings[1:]):
        for i in range(n):
            j = (i + 1) % n
            if len(a) == 1 and len(b) == 1: continue
            if len(a) == 1: bm.faces.new((a[0], b[j], b[i]))
            elif len(b) == 1: bm.faces.new((a[i], a[j], b[0]))
            else: bm.faces.new((a[i], a[j], b[j], b[i]))
    for ring in (rings[0], rings[-1]):
        if len(ring) > 1: bm.faces.new(ring)
    return _obj(bm, mat, loc, rot, bevel, sharp)

def cyl(r, h, loc, mat, r2=None, n=40, rot=(0, 0, 0), bev=.014):
    r2 = r if r2 is None else r2; b = min(bev, h * .3)
    return lathe([(r, 0), (r - (r - r2) * .5 * b / h, h - b), (r2 - b * .4, h - b * .3), (r2 - b, h)], loc, mat, n, rot, sharp=55 if b > .004 else 32)

def ball(r, loc, mat, scale=(1, 1, 1), n=32, rot=(0, 0, 0)):
    bm = bmesh.new(); bmesh.ops.create_uvsphere(bm, u_segments=n, v_segments=n // 2, radius=r)
    for v in bm.verts: v.co = Vector((v.co.x * scale[0], v.co.y * scale[1], v.co.z * scale[2]))
    return _obj(bm, mat, loc, rot, 0, 80)

def dome(r, h, loc, mat, n=48): return lathe([(r * math.cos(a), h * math.sin(a)) for a in (math.pi / 2 * i / 14 for i in range(15))], loc, mat, n, sharp=70)

def torus(r, t, loc, mat, rot=(0, 0, 0), n=48):
    bm = bmesh.new(); m = 12; g = [[bm.verts.new(((r + t * math.cos(b)) * math.cos(a), (r + t * math.cos(b)) * math.sin(a), t * math.sin(b))) for b in (math.tau * j / m for j in range(m))] for a in (math.tau * i / n for i in range(n))]
    for i in range(n):
        for j in range(m): bm.faces.new((g[i][j], g[(i + 1) % n][j], g[(i + 1) % n][(j + 1) % m], g[i][(j + 1) % m]))
    return _obj(bm, mat, loc, rot, 0, 80)

def tube(points, r, mat, smooth=False, tip=1.0):
    """tip is how thick the far end is, against the near one."""
    cu = bpy.data.curves.new('c', 'CURVE'); cu.dimensions = '3D'; cu.bevel_depth = r; cu.bevel_resolution = 4; cu.use_fill_caps = True; cu.resolution_u = 10
    s = cu.splines.new('NURBS' if smooth else 'POLY'); s.points.add(len(points) - 1)
    if smooth: s.use_endpoint_u = True; s.order_u = 3
    for i, (p, q) in enumerate(zip(s.points, points)): p.co = (*q, 1); p.radius = 1 + (tip - 1) * i / (len(points) - 1)
    o = bpy.data.objects.new('t', cu); bpy.context.collection.objects.link(o); cu.materials.append(mat); return o

def prism(pts, h, loc, mat, rot=(0, 0, 0), bevel=.014, top=1.0, sharp=32):
    """Extrudes a flat outline upwards."""
    bm = bmesh.new(); a = [bm.verts.new((x, y, 0)) for x, y in pts]; b = [bm.verts.new((x * top, y * top, h)) for x, y in pts]; n = len(pts); bm.faces.new(a[::-1]); bm.faces.new(b)
    for i in range(n): bm.faces.new((a[i], a[(i + 1) % n], b[(i + 1) % n], b[i]))
    return _obj(bm, mat, loc, rot, bevel, sharp)

def ring(n, r, f, start=0.0):
    for i in range(n):
        a = start + math.tau * i / n; f(r * math.cos(a), r * math.sin(a), a)

def windows(r, z, n, start=0, w=.05, h=.05, mat=None):
    ring(n, r, lambda x, y, a: box((.02, w, h), (x, y, z), mat or WINDOW(), (0, 0, a), .004), start)

# ---------------------------------------------------------------- light, camera, render
def stage(w, h, ox, oy, elev=ELEV, azim=45, samples=96, scale=3, ground=True, px=PX, sun=4.2, exposure=0.0):
    """Frames w x h px with the origin at (ox, oy) from the top left."""
    s = bpy.context.scene; s.render.engine = 'CYCLES'; c = s.cycles; c.samples = samples; c.use_denoising = True; c.max_bounces = 6; c.use_adaptive_sampling = True; c.adaptive_threshold = .02
    s.render.film_transparent = True; s.render.resolution_x = int(w * scale); s.render.resolution_y = int(h * scale); s.render.resolution_percentage = 100
    s.render.image_settings.file_format = 'PNG'; s.render.image_settings.color_mode = 'RGBA'; s.render.threads_mode = 'AUTO'
    s.view_settings.view_transform = 'AgX'; s.view_settings.look = 'AgX - Medium High Contrast'; s.view_settings.exposure = exposure
    cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam')); bpy.context.collection.objects.link(cam); s.camera = cam; cam.data.type = 'ORTHO'; big = max(w, h); cam.data.ortho_scale = big / px
    az = math.radians(azim); d = Vector((math.cos(-az) * math.cos(elev), math.sin(-az) * math.cos(elev), math.sin(elev))); cam.location = d * 40; cam.rotation_euler = (math.pi / 2 - elev, 0, math.pi / 2 - az); cam.data.clip_end = 200
    cam.data.shift_x = (w / 2 - ox) / big; cam.data.shift_y = (oy - h / 2) / big
    right = Vector((math.cos(math.pi / 2 - az), math.sin(math.pi / 2 - az), 0)); up = Vector((0, 0, 1)); fwd = Vector((d.x, d.y, 0)).normalized()
    def light(kind, frm, col, e, size):
        l = bpy.data.lights.new('l', kind); l.color = _hex(col)[:3]; l.energy = e; o = bpy.data.objects.new('l', l); bpy.context.collection.objects.link(o)
        if kind == 'SUN': l.angle = size
        else: l.size = size
        o.location = frm; o.rotation_euler = (-frm).to_track_quat('-Z', 'Y').to_euler(); return o
    light('SUN', (-right * 1.0 + up * 1.05 + fwd * .3) * 10, '#ffe6c4', sun, .03)
    light('SUN', (right * 1.1 + up * .5 - fwd * .8) * 10, '#6f9bff', sun * .33, .3)
    w_ = bpy.data.worlds.new('w'); s.world = w_; w_.use_nodes = True; t = w_.node_tree; bg = t.nodes['Background']; co = t.nodes.new('ShaderNodeTexCoord'); se = t.nodes.new('ShaderNodeSeparateXYZ'); r = t.nodes.new('ShaderNodeValToRGB')
    t.links.new(co.outputs['Generated'], se.inputs[0]); t.links.new(se.outputs[2], r.inputs[0]); t.links.new(r.outputs[0], bg.inputs[0]); r.color_ramp.elements[0].color = _hex('#4a3f38'); r.color_ramp.elements[1].color = _hex('#b9c8e6'); r.color_ramp.elements[1].position = .9
    m = r.color_ramp.elements.new(.32); m.color = _hex('#3a4258'); bg.inputs[1].default_value = .62
    if ground:
        bpy.ops.mesh.primitive_plane_add(size=6); g = bpy.context.object; g.is_shadow_catcher = True

def render(path):
    bpy.context.scene.render.filepath = path; bpy.ops.render.render(write_still=True)
