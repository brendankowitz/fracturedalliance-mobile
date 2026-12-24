"""Usage: bake.py <out dir> building:command rock:3 ...   Renders each named model to a sprite."""
import sys, os, time
import forge, buildings
from importlib import import_module
def main():
    out, jobs = sys.argv[1], sys.argv[2:]; os.makedirs(out, exist_ok=True)
    for j in jobs:
        kind, _, name = j.partition(':'); t = time.time(); forge.reset()
        if kind == 'building': buildings.ALL[name](); forge.stage(104, 128, 52, 94, samples=int(os.environ.get('SPP', 128)), exposure=.35, ground=name != 'canteen_dark')
        else: import_module(kind).setup(name)
        forge.render(os.path.join(out, name + '.png')); print('baked', j, round(time.time() - t, 1), flush=True)
main()
