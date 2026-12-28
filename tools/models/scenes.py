"""What the short scenes of the story need and the game did not have: the Elder's halls, Anvil by night, and the lamps on Odo's half of a ship.

Each thing is baked in the dark, and then once for each of its lamps with nothing else shining: a picture on black, which the game
lays over the dark one as light. pack.py puts the lights of one thing into one file. Usage: bake.py <out dir> scenes:halls scenes:halls-door ...
"""
from lands import *
from forge import _new, _hex
import buildings, turn, wrecks

lit = set()
def shine(group, color, power):
    """A lamp that only burns in the picture of its own group."""
    m, t, b = _new('shine'); b.inputs['Base Color'].default_value = (.02, .02, .025, 1); b.inputs['Roughness'].default_value = .3
    b.inputs['Emission Color'].default_value = _hex(color); b.inputs['Emission Strength'].default_value = power if group in lit else 0
    return m
def cast(group, p, color, energy, r=.12):
    """The light that such a lamp throws on whatever is round it."""
    if group in lit: glow(p, color, energy * 5, r)

def by_night(moon=1.0):
    """No sun: a cold light from behind that draws the edges, and hardly any from the front. With a lamp burning there is no other light at all."""
    s = bpy.context.scene; bg = s.world.node_tree.nodes['Background']
    suns = [o for o in bpy.data.objects if o.type == 'LIGHT' and o.data.type == 'SUN']
    if lit:
        for o in suns: o.data.energy = 0
        bg.inputs[1].default_value = 0; s.view_settings.look = 'None'; return
    for o, e, col in zip(suns, (1.1, 3.4, .16, .7), ('#93a4ff', '#7f9dff', '#b9a4ff', '#86a8ff')): o.data.energy = e * moon; o.data.color = _hex(col)[:3]
    bg.inputs[1].default_value = .45 * moon

# ---------------------------------------------------------------- the Elder's halls
WARM, COLD = '#ffab4e', '#a9c4ff'
R = .2; ACROSS, ALONG = R * math.sqrt(3), R * 1.5   # six-sided columns, flat side to the front
FRONT_X = 1.0  # where the wall stands, with the forecourt before it
def halls():
    """A stand of basalt as high as a street is long, with halls cut into it. The front looks along +x."""
    q = random.Random(7); basalt = [stone('#6a5a88', '#2a2040', '#9686b6', 3.2), stone('#5b4d78', '#241b36', '#8474a4', 2.6), stone('#77679a', '#33284c', '#a798c6', 3.6)]
    pale = stone('#9f90bd', '#4a3e68', '#cabfe0', 3.0); gold = BRONZE()
    def pillar(x, y, lo, hi, m=None, r=R * .985, flat=False):
        if hi - lo < .02: return
        lathe([(r * .9, lo), (r, lo + .02), (r, hi - .03), (r * (.9 if flat else .82), hi)], (x, y, 0), m or q.choice(basalt), 6, (0, 0, math.pi / 6), sharp=20, bevel=.012)
    def arch(y):
        """What is cut out of the wall there: how high, and how deep."""
        a = abs(y)
        if a < .8: return 2.2 - .8 * (a / .8) ** 2, -1.1
        if .0 < 1.72 - .36 < a < 1.72 + .3: return 1.02 - .3 * abs(a - 1.72) / .33, -.1
        return 0, 9
    for i in range(-7, 8):
        for j in range(-11, 12):
            x, y = i * ACROSS + (ACROSS / 2 if j % 2 else 0), j * ALONG
            far = math.hypot(x / 2.35, y / 3.15) + .07 * noise.noise(Vector((x, y, 3)))
            if far > 1: continue
            keel = -.75 - 2.9 * (1 - far ** 1.7) * (.75 + .5 * noise.noise(Vector((x * .9, y * .9, 8)))) - q.random() * .5
            if x > FRONT_X:   # the forecourt, worn flat, and broken at its edge
                pillar(x, y, keel, (0 if far < .86 else -q.uniform(.02, .5)) + q.uniform(-.012, .012), pale if far < .86 and q.random() < .45 else None, flat=True); continue
            tall = .5 + 3.5 * math.exp(-(y / 1.25) ** 2) * (1 - .22 * abs(x - .3)) + 1.1 * math.exp(-((abs(y) - 1.95) / .5) ** 2) + q.uniform(-.2, .22)
            if x < -1: tall *= .8
            high, deep = arch(y)
            if x > deep: pillar(x, y, keel, 0, pale, flat=True); pillar(x, y, high + q.uniform(-.05, .05), max(tall, high + .3))
            else: pillar(x, y, keel, tall)
    # Every door has a rim of brass that follows the stones, and the tall windows sit on the flat sides of the columns.
    def window(y, z, h, group, j=0):
        x = FRONT_X - .02 + ACROSS / 2 + j
        box((.05, .17, h + .06), (x - .01, y, z - .03), pale, bevel=.012); box((.05, .095, h), (x + .004, y, z), shine(group, '#ff9d3a', 1.7), bevel=.004); [box((.06, .1, .014), (x + .006, y, z + h * k), DARK(), bevel=.002) for k in (.34, .67)]
        cast(group, (x + .22, y, z + h * .45), WARM, 1.6, .06)
    fronts = {}
    for j in range(-11, 12):
        xs = [i * ACROSS + (ACROSS / 2 if j % 2 else 0) for i in range(-7, 8)]; fronts[j] = max(x for x in xs if x <= FRONT_X)
    def at(j, z, h, group): window(j * ALONG, z, h, group, fronts[j] + ACROSS / 2 - (FRONT_X - .02 + ACROSS / 2) + .02)
    at(-2, 2.32, .46, 'first')
    for j, z, h in ((0, 2.62, .56), (2, 2.3, .46), (-1, 3.2, .34), (1, 3.18, .34), (-4, 1.5, .3), (4, 1.52, .3), (-7, 1.0, .26), (7, 1.02, .26)): at(j, z, h, 'windows')
    # The great hall: a way of lanterns to a wall with a wheel of brass on it.
    for k in range(3):
        for s in (-1, 1): x, y = .55 - k * .6, s * (.5 - .03 * k); tube([(x, y, 2.0), (x, y, 1.12)], .009, gold); ball(.06, (x, y, 1.07), shine('door', '#ffc877', 14), n=16); torus(.062, .012, (x, y, 1.07), gold)
    lathe([(.0, 0), (.44, 0)], (-1.02, .3, 1.0), shine('door', '#ff9a3c', 1.0), 40, (0, math.pi / 2, 0)); torus(.46, .04, (-1.0, .3, 1.0), gold, (0, math.pi / 2, 0)); [box((.03, .9, .03), (-.99, .3, .985), gold, (math.pi * k / 4, 0, 0), .004) for k in range(4)]
    for x, e in ((.5, 9), (-.4, 8)): cast('door', (x, 0, 1.0), WARM, e, .3)
    cast('door', (1.5, 0, .9), WARM, 7, .35)
    for s in (-1, 1):   # the lower halls, one to each side
        y = s * 1.72; cast('sides', (.62, y, .5), WARM, 5, .15); cast('sides', (1.35, y, .5), WARM, 2.4, .2); ball(.05, (.7, y, .74), shine('sides', '#ffc877', 14), n=14); box((.03, .5, .7), (.02, y, .02), shine('sides', '#ff9a3c', .8), bevel=.01)
    # Down to the landing: broad steps, and a lamp to each side of every flight.
    edge_x = 1.98
    for k in range(6): box((.2, 1.5 - k * .05, .1), (edge_x + k * .16, 0, -.06 - k * .115), pale, bevel=.02)
    box((.62, 1.7, .12), (edge_x + 1.2, 0, -.78), basalt[0], bevel=.03); [box((.06, .09, .55), (edge_x + 1.4, s * .72, -1.2), DARK(), bevel=.01) for s in (-1, 1)]
    def post(x, y, z, h=.5): lathe([(.07, 0), (.07, .05), (.03, .1), (.022, h)], (x, y, z), gold, 14, sharp=40); ball(.055, (x, y, z + h + .04), shine('steps', '#ffd08a', 16), n=14); cyl(.045, .035, (x, y, z + h + .09), DARK(), n=12); cast('steps', (x + .02, y, z + h + .04), WARM, 1.7, .05)
    for s in (-1, 1): post(1.4, s * .92, 0); post(1.86, s * .92, 0); post(edge_x + 1.4, s * .72, -.66, .42)
    # Standing stones at the ends of the forecourt, with a splinter of light in each.
    teal = plain('#0fae9c', .05, .1, Transmission_Weight=.4, Coat_Weight=1.0, Emission_Color=_hex('#0fae9c'), Emission_Strength=0 if lit else .3)
    for x, y, h, w in ((1.5, -2.05, .8, .1), (1.42, 2.1, .9, -.12), (1.16, -2.5, .55, -.1)): box((.2, .32, h), (x, y, -.04), pale, (w, w * .6, .2), .05, .7); lathe([(.03, -.05), (.035, .07), (0, .13)], (x + .09, y, h * .55), teal, 6, (0, 1.2, 0), sharp=8, bevel=.003)
    # The light on the top, that can be seen from the other end of the belt.
    top_z = 4.12; lathe([(.3, 0), (.3, .06), (.2, .1), (.2, .2)], (.2, 0, top_z - .1), gold, 24, sharp=40); ball(.16, (.2, 0, top_z + .28), shine('crown', '#dfe9ff', 26), n=24); [tube([(.2 + .2 * math.cos(a), .2 * math.sin(a), top_z + .08), (.2 + .2 * math.cos(a), .2 * math.sin(a), top_z + .46)], .014, gold) for a in (math.tau * k / 6 for k in range(6))]
    dome(.24, .16, (.2, 0, top_z + .46), VERD(), 24); ball(.03, (.2, 0, top_z + .64), gold, n=12)
    cast('crown', (.2, 0, top_z + .3), COLD, 26, .15); cast('crown', (1.5, 0, top_z + 1.0), COLD, 14, .2)

def halls_view(): stage(390, 560, 196, 330, elev=math.radians(16), azim=24, samples=int(os.environ.get('SPP', 72)), scale=float(os.environ.get('SCALE', 2)), ground=False, px=51, exposure=.35)

# ---------------------------------------------------------------- Anvil by night
def anvil(light):
    """Only the light that falls on our own rock: from the lamps round the command, from the lamp over the dock, and from the engines."""
    top, _, _ = land(*ROCKS['home']); mouths = thrusters()
    for o in [o for o in bpy.data.objects if o.type == 'LIGHT']: bpy.data.objects.remove(o)
    if light != 'engines':
        for o in bpy.data.objects:
            for slot in o.material_slots:
                if slot.material is not None and slot.material.name.startswith('lamp'): slot.material = DARK()
    if light == 'camp':
        x, y = CELL(2, 2); group(buildings.command, (x, y, 0))
        for k in range(8): a = math.tau * (k + .5) / 8; glow((x + .62 * math.cos(a), y + .62 * math.sin(a), .22), WARM, 4.5, .05)
        glow((x, y, 1.05), '#ff7a4a', 8, .05)
    elif light == 'dock':
        # The dock is at the far corner, and the lamp hangs under whoever lies there.
        glow((-1.9, 1.9, 1.7), '#ffd9a0', 260, .25)
    else:
        for p, r in mouths: d = Vector((p.x, p.y, 0)).normalized(); glow(tuple(p + d * .1 - Vector((0, 0, .9))), '#ff7a2a', 620 * r, .4); glow(tuple(p + d * 1.5 - Vector((0, 0, .5))), '#ff8a3a', 420 * r, .4)
    daylight()

# ---------------------------------------------------------------- the lamps that Odo's half of a ship still has
def half(light):
    wrecks.half_boat()
    for o in bpy.data.objects:
        for slot in o.material_slots:
            if slot.material is not None and slot.material.name.startswith('lamp'): slot.material = DARK()
    at = wrecks.at
    if light == 'window':
        a = 1.18; y, z = .6 * math.cos(a), .3 + .6 * math.sin(a); tilt = -(math.pi / 2 - a)
        cyl(.25, .036, at(.42, y, z), shine('window', '#ffac4e', .9), n=40, rot=(tilt, 0, 0)); cast('window', at(.42, y * 1.35, z + .3), WARM, 1.2, .1)
    else:
        cast('torn', at(-.34, .1, .5), '#ffb066', 5, .06); cast('torn', at(-.75, -.1, .45), '#ff9a4a', 2.4, .1); ball(.045, at(-.3, .12, .62), shine('torn', '#ffd08a', 12), n=14)
    turn.rig().rotation_euler = (0, 0, -math.radians(90)); stage(200, 150, 100, 78, elev=turn.SHIP_ELEV, azim=0, exposure=.4, samples=int(os.environ.get('SPP', 96)), scale=float(os.environ.get('SCALE', 4)), ground=False)

def setup(name):
    what, _, light = name.rpartition('-') if '-' in name else (name, '', ''); lit.clear(); light and lit.add(light)
    if what == 'halls': halls(); halls_view()
    elif what == 'anvil': anvil(light)
    else: half(light)
    by_night()
