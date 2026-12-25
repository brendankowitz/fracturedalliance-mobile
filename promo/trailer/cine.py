"""Stills for the trailer: a film camera on the game's own models. Needs bpy, like the rest of tools/models.

Usage: cine.py <out dir> <shot> ...   Shots are the *_s functions below, without the _s. They have no sky: it is laid behind them afterwards.
SPP is samples and W the width in px. SPP=10 W=480 takes a few seconds a shot, and shows whether the framing works."""
import sys, os, math, time
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'tools', 'models')); sys.dont_write_bytecode = True
import bpy, forge
from mathutils import Vector
from forge import *
import buildings as B, ships, hulls, rock, lands, maprocks, faces, finds
from lands import group, glow
W = int(os.environ.get('W', 960)); SPP = int(os.environ.get('SPP', 40))

def cam(eye, to, lens=35, exposure=.3, sun=4.4, roll=0, dof=None, f=2.0):
    s = bpy.context.scene
    if not s.camera: stage(W, W * 9 // 16, W / 2, W * 9 / 32, samples=SPP, scale=1, ground=False, sun=sun, exposure=exposure)
    s.cycles.samples = SPP; s.render.resolution_x = W; s.render.resolution_y = W * 9 // 16; s.view_settings.exposure = exposure
    c = s.camera; c.data.type = 'PERSP'; c.data.lens = lens; c.data.shift_x = c.data.shift_y = 0; c.data.clip_start = .01
    c.location = eye; q = (Vector(to) - Vector(eye)).to_track_quat('-Z', 'Y'); c.rotation_euler = q.to_euler(); c.rotation_euler.rotate_axis('Z', roll)
    if dof: c.data.dof.use_dof = True; c.data.dof.focus_distance = dof; c.data.dof.aperture_fstop = f

def put(make, i, j, top, k=1): x, y = rock.CELL(i, j); group(make, (x, y, 0), 0, k=k)
def colony(top, engines=False):
    plan = {(2, 2): B.command, (1, 1): B.mine, (4, 1): B.mine, (2, 1): B.refinery, (3, 2): B.life, (3, 3): B.habitat, (1, 3): B.solar, (4, 3): B.canteen, (1, 2): B.water, (4, 4): B.turret, (0, 2): B.turret, (3, 1): B.vault, (2, 4): B.solar, (3, 0): B.popgun, (5, 2): B.reactor, (4, 2): B.habitat, (2, 3): B.shield}
    for (i, j), b in plan.items(): put(b, i, j, top)
def plume(p, d, L, r):
    d = Vector(d).normalized()
    for k, (c, e, w) in enumerate((('#ff6a1a', 6, 1), ('#ffb84a', 14, .62), ('#fff1c8', 30, .32))):
        o = lathe([(0, 0), (r * w, .05 * L), (r * w * 1.1, .2 * L), (r * w * .7, .6 * L), (0, L * (1 - .18 * k))], (0, 0, 0), lamp(c, e) if k else soft(c, 5), 32, sharp=80)
        o.matrix_world = __import__('mathutils').Matrix.Translation(p) @ d.to_track_quat('Z', 'Y').to_matrix().to_4x4()
    glow(tuple(Vector(p) + d * L * .3), '#ff8a3a', 90, .4)
def soft(c, e):
    m = bpy.data.materials.new('soft'); m.use_nodes = True; t = m.node_tree; b = t.nodes['Principled BSDF']; b.inputs['Base Color'].default_value = (0, 0, 0, 1); b.inputs['Emission Color'].default_value = forge._hex(c); b.inputs['Emission Strength'].default_value = e; b.inputs['Alpha'].default_value = .35; return m
def anvil(burn=False):
    top, *_ = rock.land(*rock.ROCKS['home']); mouths = rock.thrusters(); colony(top)
    if burn: [plume(p, (0, 0, -1), 3.4, r * .85) for p, r in mouths]

def lid(): lathe([(.25, .67), (.22, .73), (.1, .78), (0, .79)], (0, 0, 0), CREAM(), 48, sharp=60); ball(.05, (0, 0, .82), DARK())
def kettle():
    """The one new prop. In every version of the truth, somebody takes a kettle off the heat."""
    c = paint('#b4543a', .35, .3, 1.4)
    lathe([(0, 0), (.5, 0), (.56, .05), (.57, .16), (.5, .42), (.36, .6), (.24, .66), (.24, .68)], (0, 0, 0), c, 64, sharp=60)
    lid()
    tube([(.0, .46, .2), (0, .66, .3), (0, .76, .52), (0, .86, .6)], .085, c, True, .55)
    tube([(0, -.36, .5), (0, -.44, .95), (0, 0, 1.16), (0, .4, .95), (0, .32, .52)], .035, DARK(), True); torus(.565, .014, (0, 0, .13), BRONZE())
def desk():
    cyl(6, .1, (0, 0, -.2), paint('#4a3428', .02, .5), n=64); lathe([(.62, -.1), (.66, -.06), (.6, 0), (.3, 0)], (0, 0, 0), DARK()); torus(.42, .03, (0, 0, -.02), lamp('#ff5a1a', 7)); torus(.26, .03, (0, 0, -.02), lamp('#ff5a1a', 7)); kettle()
    # The engine desk: a red handle, a telephone off to one side with its lamp lit, and rows of lamps behind.
    lever(); phone(); board()
def lever(): box((.5, .5, .12), (-.3, -1.5, -.1), SLATE()); tube([(-.3, -1.5, 0), (-.3, -1.5, .7)], .035, STEEL()); ball(.12, (-.3, -1.5, .74), paint('#d02a22', .1, .25))
def handset():
    m = plain('#7a1f1c', 0, .4); tube([(-.12, 1.44, .3), (-.12, 1.52, .36), (-.12, 1.98, .36), (-.12, 2.06, .3)], .05, m, True)
    for y in (1.43, 2.07): lathe([(.0, 0), (.085, 0), (.1, .03), (.09, .09), (.05, .12), (0, .125)], (-.12, y, .2), m, 28, sharp=60); torus(.093, .012, (-.12, y, .215), BRONZE())
def phone():
    m = plain('#7a1f1c', 0, .4); box((.6, .58, .06), (-.08, 1.75, -.1), m, bevel=.012); prism([(-.27, 0), (.25, 0), (.2, .07), (-.06, .24), (-.22, .24)], .46, (-.08, 1.98, -.05), m, (math.pi / 2, 0, 0), .014)
    for y in (1.6, 1.9): [tube([(x, y, .17), (x, y, .27), (x + (.05 if x > -.12 else -.05), y, .33)], .016, BRONZE(), True) for x in (-.18, -.06)]
    # The dial, on the slope that faces us.
    n = Vector((.17, 0, .26)).normalized(); q = n.to_track_quat('Z', 'Y'); c = Vector((.0, 1.75, .125)); cyl(.135, .02, tuple(c), CREAM(), rot=q.to_euler()); torus(.135, .012, tuple(c + n * .02), BRONZE(), q.to_euler()); cyl(.045, .03, tuple(c + n * .012), BRONZE(), rot=q.to_euler())
    for i in range(10): a = .5 + i * .52; ball(.018, tuple(c + n * .02 + q @ Vector((.092 * math.cos(a), .092 * math.sin(a), 0))), plain('#1a1210', 0, .5), n=10)
    handset(); bulb()
def bulb(): cyl(.05, .03, (.13, 1.47, -.04), BRONZE()); ball(.042, (.13, 1.47, .02), lamp('#ff2a1a', 30)); glow((.36, 1.47, .12), '#ff2a1a', 1.2)
def board():
    box((.3, 9, 2.6), (-2.6, 0, -.1), SLATE())
    for i in range(16):
        for j in range(5): ball(.035, (-2.43, -3 + i * .4, .35 + j * .38), lamp('#ffb84a' if (i * 7 + j * 3) % 5 else '#ff4a2a', 5 if (i + j) % 3 else .3), n=10)

def night(e=.25):
    for o in bpy.data.objects:
        if o.type == 'LIGHT' and o.data.type == 'SUN': o.data.energy *= e
    bpy.context.scene.world.node_tree.nodes['Background'].inputs[1].default_value *= e

def kettle_s(): desk(); cam((3.4, .5, .75), (0, .15, .42), 50, .2, dof=3.4, f=1.2); night(.12); glow((1.4, -1.6, 2), '#ffb070', 40, .3); glow((.9, 0, .1), '#ff5a1a', 6, .3)
def concord_s(): maprocks.concord(); cam((3.9, -8.2, 3.3), (0, 0, -.75), 40, .35)
def surface_s(): anvil(); cam((3.9, -3.5, 1.0), (-.5, .5, .35), 26, .45, dof=4.6, f=2.0)
def anvil_s(): anvil(True); cam((10, -13.5, 3.4), (0, .3, -2.0), 36, .3)
def tribunal_s(): lands.tribunal(); cam((2.6, -2.2, .55), (-3.2, 3.2, 1.0), 34, .1); night(.7)
def doors_s(): lands.tribunal(True); cam((3.2, -3.0, .35), (-2.1, 2.1, 1.2), 30, .1); night(.6)
def vex_s(): faces.setup('kryll'); cam((6.4, 1.7, -1.3), (0, 0, .2), 46, .35)
def odo_s(): faces.setup('motkaj'); cam((6.2, -2.0, .2), (0, 0, .15), 46, .25)
def elder_s(): faces.setup('brakkat'); cam((6.4, 1.9, -.9), (0, .0, .2), 46, .2)
def contempt_s(): hulls.contempt(); cam((3.0, -1.6, -.75), (.1, .05, .12), 30, .9); glow((2.2, .5, -1.4), '#ff5a3a', 60, .5)
def fee_s(): group(ships.scout, (0, 0, 0), .0); group(maprocks.rock3, (7, 7.2, -.2), 1, k=1.6); group(maprocks.rock1, (6, .2, 1.9), 2, k=.7); group(maprocks.rock5, (5, 2.6, -2.2), 2, k=.8); group(maprocks.rock4, (9, 3, 3.2), 2, k=.8); cam((-1.9, -1.5, .35), (.75, .75, .15), 26, .45)
def finds_view(make, eye, to, lens, n=.5): make(); cam(eye, to, lens, .3); night(n)
def ferry_s(): finds.setup('find-ferry'); cam((7.4, -.9, .55), (0, 0, 1.2), 32, .3)
def playground_s(): finds.setup('find-playground'); cam((6.6, 1.1, .5), (0, 0, .75), 32, .2); night(.55)
def ruin_s(): finds.setup('find-ruin'); cam((6.4, -1.1, .55), (0, 0, .85), 32, .2); night(.5)
def bastion_s(): ships.bastion(); group(ships.fighter, (-.2, 1.9, .5)); group(ships.fighter, (-.5, -1.45, -.1)); cam((-3.2, -2.6, .75), (.1, .05, .15), 28, .45)
def engines_s():
    maprocks.concord()
    for i in range(7):
        a = -1.05 + (i - 3) * .42; r = 1.75; p = (r * math.cos(a), r * math.sin(a), -2.3 - .12 * (i % 2)); group(ships.bell, p, 0, k=1.05); plume(p, (0, 0, -1), 2.1 if i != 4 else 3.0, .24 if i != 4 else .33)
    cam((4.4, -8.6, -3.4), (0, 0, -1.9), 34, .3, roll=.05); night(.5)
def phone_s(): desk(); cam((1.9, 2.9, .75), (-.05, 1.72, .02), 45, .2, dof=2.2, f=1.4); night(.1); glow((1.2, .6, 1.4), '#ffb070', 14, .3)
def gone_s(): maprocks.core(); [group(getattr(maprocks, f'rock{n}'), p, n, k=k) for n, p, k in ((1, (2, -3.6, 1.6), .8), (2, (-1, 4.2, 1.9), 1.0), (5, (1.5, 3.6, -2), .9), (4, (2, -4.4, -1.6), .8), (6, (-3, -5, 2.6), .7))]; cam((9.6, -1, 1.2), (0, 0, .1), 34, .1); night(.6)
def ram_s():
    from mathutils import Matrix
    lands.tribunal(); keep = set(bpy.data.objects); anvil(True); bpy.context.view_layer.update()
    m = Matrix.Translation((9.6, 1.6, 3.0)) @ Matrix.Rotation(-.95, 4, Vector((-.55, .83, 0))) @ Matrix.Scale(.72, 4)
    for o in set(bpy.data.objects) - keep: o.matrix_world = m @ o.matrix_world
    cam((13, -19, 4.6), (4.2, .2, .5), 40, .3); night(.85)
def bell_s(): anvil(True); cam((3.9, -5.4, -6.3), (1.2, -1.2, -2.6), 24, .2)
def raider_s(): anvil(); group(ships.raider, (1.3, -1.6, 2.1), 2.3, (.1, .12), k=1.5); cam((5.6, -5.2, .9), (.2, -.2, 1.35), 30, .5); glow((2.2, -2.6, 1.7), '#ffffff', 60, .1)
if __name__ == '__main__':
    out = sys.argv[1]
    for n in sys.argv[2:]:
        t = time.time(); forge.reset(); globals()[n + '_s'](); bpy.context.scene.render.threads_mode = 'FIXED'; bpy.context.scene.render.threads = 2; forge.render(f'{out}/{n}.png'); print(n, round(time.time() - t, 1), flush=True)
