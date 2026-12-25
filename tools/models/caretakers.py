"""What Concord's caretakers leave behind: a flag that says whose turn it is, and the glue."""
import os
from forge import *
from forge import _hex, _new

PINK = '#ff5fa2'
SIDE = Vector((1, 1, 0)).normalized(); FRONT = Vector((1, -1, 0)).normalized()  # across the picture, and towards whoever looks


def piece(u, v):
    """Whether a point lies in a piece of a jigsaw, two wide, about the middle."""
    knob = lambda x, y: math.hypot(u - x, v - y) < .36
    return (max(abs(u), abs(v)) < .72 and not knob(-.62, 0) and not knob(0, -.62)) or knob(.95, 0) or knob(0, .95)


def flag():
    tube([(0, 0, 0), (0, 0, 1.3)], .034, paint('#e9e4d6', .3, .4)); ball(.06, (0, 0, 1.33), BRONZE()); lathe([(.13, 0), (.1, .05), (.03, .08)], (0, 0, 0), STEEL())
    long, high, n, m = .82, .62, 160, 120; bm = bmesh.new()
    at = lambda i, j: (lambda u, v: SIDE * (.03 + u) + FRONT * (.05 * math.sin(u * 7.2) * min(1, u * 4)) + Vector((0, 0, .66 + v - .05 * u)))(long * i / n, high * j / m)
    grid = [[bm.verts.new(at(i, j)) for j in range(m + 1)] for i in range(n + 1)]
    for i in range(n):
        for j in range(m):
            f = bm.faces.new((grid[i][j], grid[i + 1][j], grid[i + 1][j + 1], grid[i][j + 1])); u, v = long * (i + .5) / n, high * (j + .5) / m
            f.smooth = True; f.material_index = 1 if piece((u - long * .47) / .22, (v - high * .46) / .22) else 0
    me = bpy.data.meshes.new('cloth'); bm.to_mesh(me); bm.free(); o = bpy.data.objects.new('cloth', me); bpy.context.collection.objects.link(o)
    me.materials.append(plain('#fbf7ee', 0, .7, Emission_Color=(1, .95, .85, 1), Emission_Strength=.55)); me.materials.append(plain('#e0186f', 0, .6, Emission_Color=(.75, .01, .16, 1), Emission_Strength=.3))


def jelly():
    """Seen through in the middle and thick at the rim, with the light on it."""
    m, t, b = _new('jelly'); L = t.links.new; b.inputs['Base Color'].default_value = _hex(PINK); b.inputs['Roughness'].default_value = .06; b.inputs['Coat Weight'].default_value = 1
    b.inputs['Emission Color'].default_value = _hex(PINK); b.inputs['Emission Strength'].default_value = .25
    clear = t.nodes.new('ShaderNodeBsdfTransparent'); rim = t.nodes.new('ShaderNodeLayerWeight'); rim.inputs[0].default_value = .35; mix = t.nodes.new('ShaderNodeMixShader')
    thick = t.nodes.new('ShaderNodeMapRange'); thick.inputs['From Min'].default_value = .05; thick.inputs['From Max'].default_value = .75; thick.inputs['To Min'].default_value = .2; thick.inputs['To Max'].default_value = .95
    L(rim.outputs['Facing'], thick.inputs['Value']); L(thick.outputs[0], mix.inputs[0]); L(clear.outputs[0], mix.inputs[1]); L(b.outputs[0], mix.inputs[2]); L(mix.outputs[0], t.nodes['Material Output'].inputs['Surface'])
    return m


def glue():
    """A jelly mould of it, as large as any building, that has run out over the ground."""
    bm = bmesh.new(); bmesh.ops.create_uvsphere(bm, u_segments=96, v_segments=48, radius=1); bmesh.ops.delete(bm, geom=[v for v in bm.verts if v.co.z < -.001], context='VERTS')
    for v in bm.verts:
        x, y, z = v.co; a = math.atan2(y, x); r = math.hypot(x, y); q = r ** .55 * (1 + .1 * abs(math.sin(2 * a)) ** 3); v.co = Vector((.47 * q * math.cos(a), .47 * q * math.sin(a), 1.02 * z ** .5 if z > 0 else 0))
    me = bpy.data.meshes.new('g'); bm.to_mesh(me); bm.free(); o = bpy.data.objects.new('g', me); bpy.context.collection.objects.link(o); finish(o, jelly(), 0, 80); o.visible_shadow = False
    wet = plain(PINK, 0, .1, Coat_Weight=1.0, Subsurface_Weight=.4, Emission_Color=(1, .1, .35, 1), Emission_Strength=.12); rnd = random.Random(5); drops = []
    # Only on the near side. Behind the building it would show through as if it lay in front.
    for k in range(-20, 21):
        a = -math.pi / 4 + math.radians(6.4 * k); out = 1 - (abs(k) / 21) ** 4; r = .47 + rnd.random() * .05 * out; drops.append(ball(.05 + .055 * out + rnd.random() * .02, (r * math.cos(a), r * math.sin(a), .03), wet, (1, 1, .7), 20))
    on = lambda a, z: (.47 * (1 - z * z) ** .28 * math.cos(a), .47 * (1 - z * z) ** .28 * math.sin(a), 1.02 * z ** .5)
    # Poured from above: a thick cap, and what has run down from it.
    for k in range(40):
        a = -math.pi / 4 + math.radians(4.6 * (k - 19.5)); drops += [ball(.05, on(a, z), wet, n=12) for z in (.8 + .03 * math.sin(k * .9), .88, .95)]
    drops.append(ball(.2, (0, 0, .93), wet, (1, 1, .5), 24))
    for way, down in ((-74, .32), (-41, .62), (-12, .42), (22, .66), (52, .22), (80, .55)):
        a = -math.pi / 4 + math.radians(way); drops += [ball(.036 + .016 * (n < 2), on(a, z), wet, n=12) for n, z in enumerate(down + (.82 - down) * i / 26 for i in range(27))]
    bpy.ops.object.select_all(action='DESELECT'); [d.select_set(True) for d in drops]; bpy.context.view_layer.objects.active = drops[0]; bpy.ops.object.join(); o = bpy.context.object; o.modifiers.clear()
    r = o.modifiers.new('r', 'REMESH'); r.mode = 'VOXEL'; r.voxel_size = .012; r.use_smooth_shade = True; w = o.modifiers.new('s', 'SMOOTH'); w.iterations = 12; w.factor = .6


def setup(name):
    if name == 'flag': flag(); stage(64, 88, 16, 76, samples=int(os.environ.get('SPP', 96)), exposure=.35, ground=False)
    else: glue(); stage(104, 128, 52, 94, samples=int(os.environ.get('SPP', 96)), exposure=.35, ground=False)
