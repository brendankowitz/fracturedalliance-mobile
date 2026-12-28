"""Renders a model at 24 headings, with the light held still, into one sheet of 6 x 4 frames. Turret heads get 72, in 9 x 8.

Usage: turn.py <out dir> <name> ...      Frame n points n x 15 degrees (a turret 5) clockwise from the right of the screen.

Ships and turret heads turn on the ground plane, so a heading is a direction across the board. Missiles
climb and dive as well, so theirs is the direction on the screen itself, and the nose always follows the path.
"""
import math, os, sys, tempfile
import bpy
from mathutils import Quaternion, Vector
from PIL import Image
import buildings, forge, harbour, hulls, ships

FRAMES, COLS = 24, 6
GUN_FRAMES, GUN_COLS = 72, 9  # they turn slowly on the spot, where a step of 15 degrees shows
SHIP_ELEV = math.radians(52)
# name: (model, frame size in board px, which way the model's nose points, px per unit)
SHIPS = {'scout': (ships.scout, 64, 180, 1), 'fighter': (ships.fighter, 92, 180, 1), 'bastion': (ships.bastion, 168, 180, 1),
         'raider': (ships.raider, 92, 0, 1), 'gunship': (ships.gunship, 150, 0, 1), 'hauler': (ships.hauler, 172, 180, 1.3),
         'freighter': (hulls.freighter, 160, 180, 1), 'odo': (hulls.odo, 104, 180, 1), 'grund': (hulls.grund, 156, 180, 1),
         'contempt': (hulls.contempt, 204, 0, 1), 'helion': (hulls.helion, 128, 180, 1),
         'ferry': (harbour.ferry, 104, 180, 1)}
# The hauler over our own rock is seen all the time, and turns slowly. It gets steps of its own for the way it comes and goes:
# name: (ship, first heading in degrees, step, frames, columns)
ARCS = {'docking': ('hauler', -37.5, 2.5, 28, 7)}
GUNS = ('turret', 'popgun', 'catcher')
MISSILES = ('blast', 'scatter', 'burner', 'breaker', 'decoy')


def iron(): return forge.paint('#3a4252', .25, .68, .3, '#8b93a0')  # fins in flight: bright steel flashes white at some headings


def rig():
    """Hangs every mesh in the scene on one handle."""
    handle = bpy.data.objects.new('handle', None)
    bpy.context.collection.objects.link(handle)
    for o in list(bpy.data.objects):
        if o is not handle and o.parent is None:
            o.parent = handle
    return handle


def sheet(out, name, size, pose, count=FRAMES, cols=COLS, first=0, step=None):
    scene = bpy.context.scene
    scene.render.use_persistent_data = True
    with tempfile.TemporaryDirectory() as tmp:
        frames = []
        for n in range(int(os.environ.get('ONLY', count))):
            pose(math.tau * n / count if step is None else math.radians(first + step * n))
            forge.render(f'{tmp}/{n}.png')
            frames.append(Image.open(f'{tmp}/{n}.png').convert('RGBA'))
        w, h = frames[0].size
        img = Image.new('RGBA', (w * cols, h * -(-count // cols)))
        for n, f in enumerate(frames):
            img.paste(f, (n % cols * w, n // cols * h))
        img.save(f'{out}/turn-{name}.png')


def turn(out, name):
    forge.reset()
    file, (name, first, step, count, cols) = name, ARCS.get(name, (name, 0, 0, FRAMES, COLS))
    spp = int(os.environ.get('SPP', 40))
    if name in MISSILES:
        getattr(ships, name)(*[iron] * (name in ('scatter', 'breaker')))
        forge.ball(.085, (0, 0, -.045), forge.lamp('#ffb060', 5), (1, 1, .55), 20)  # burning
        handle = rig()
        for o in handle.children:
            o.location.z -= .42
        forge.stage(64, 64, 32, 32, elev=math.radians(8), azim=30, samples=spp, ground=False, px=56, exposure=.4, scale=3, sun=3.3)
        for light in bpy.data.lights:
            if light.type == 'SUN':
                light.angle = .5  # flat fins would flash white at the one heading that mirrors a small sun
        bpy.context.view_layer.update()
        view = bpy.context.scene.camera.matrix_world.to_quaternion()
        right, up = view @ Vector((1, 0, 0)), view @ Vector((0, 1, 0))
        handle.rotation_mode = 'QUATERNION'

        def pose(a):
            handle.rotation_quaternion = Quaternion(view @ Vector((0, 0, 1)), -a - math.pi / 2) @ Vector((0, 0, 1)).rotation_difference(up)
        return sheet(out, name, 64, pose)
    if name in GUNS:
        getattr(buildings, name + '_head')(0)
        handle = rig()
        forge.stage(88, 88, 44, 58, samples=spp, ground=False, exposure=.35, scale=3)
        azim, nose = 45, 0
    else:
        model, size, nose, k = SHIPS[name]
        model()
        handle = rig()
        forge.stage(size, size, size / 2, size / 2 + 4, elev=SHIP_ELEV, azim=0, samples=spp, ground=False, px=forge.PX * k, exposure=.4, scale=3 if size < 120 else 2.5)
        azim = 0

    def pose(a):
        handle.rotation_euler = (0, 0, math.radians(90 - azim - nose) - a)
    if file in ARCS:
        return sheet(out, file, 0, pose, count, cols, first, step)
    sheet(out, name, 0, pose, *((GUN_FRAMES, GUN_COLS) if name in GUNS else ()))


if __name__ == '__main__':
    out = sys.argv[1]
    os.makedirs(out, exist_ok=True)
    for name in sys.argv[2:]:
        turn(out, name)
        print('turned', name, flush=True)
