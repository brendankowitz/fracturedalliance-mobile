"""What is left when everything has been said: four chairs round one table, or one chair, and the others put away. And the last plug. Usage: bake.py <out dir> chairs:last-four chairs:last-one chairs:last-plug"""
import os
from forge import *
from hall import light, night, shine, turned

def floor(boards):
    """A round of deck planks with a brass edge."""
    cyl(2.15, .16, (0, 0, -.2), paint('#3a2a22', .1, .5, .5), n=72); torus(2.15, .05, (0, 0, -.06), BRONZE())
    for n in range(17):
        x = (n - 8) * .25; half = math.sqrt(max(0, 2.1 ** 2 - (abs(x) + .1) ** 2))
        if half > .2: box((.235, 2 * half, .06), (x, 0, -.06), boards, (0, 0, (n % 3 - 1) * .004), .012)

# Each looks along x. Nobody has the same one.
def ours():
    """Pipes and a seat out of a ship, mended."""
    steel, red = STEEL(), paint('#c4512c', .1, .5, .5)
    for y in (-.27, .27): tube([(.27, y, 0), (.27, y, .5), (-.25, y, .5), (-.3, y, 1.2)], .035, steel); tube([(-.25, y, .5), (-.3, y, 0)], .035, steel)
    box((.6, .56, .1), (.02, 0, .5), red, bevel=.04); box((.09, .54, .5), (-.29, 0, .72), red, (0, -.08, 0), .04); box((.02, .2, .14), (-.23, .08, .92), plain('#e9e2d2', 0, .7), (.12, -.08, 0), .004)
def kryll():
    """Tall, narrow and straight, with a cushion that nobody was to know about."""
    dark, red, gold = paint('#23202c', .2, .4, .3), plain('#a01628', .1, .45), BRONZE()
    for x in (-.24, .24):
        for y in (-.24, .24): box((.07, .07, .52), (x, y, 0), dark)
    box((.6, .58, .07), (0, 0, .5), dark); box((.5, .48, .08), (.02, 0, .56), red, bevel=.035)
    for y in (-.25, .25): box((.07, .07, 1.35), (-.27, y, .5), dark); ball(.055, (-.27, y, 1.9), gold, n=16)
    prism([(-.25, 0), (.25, 0), (.25, .95), (0, 1.25), (-.25, .95)], .05, (-.29, 0, .68), dark, (math.pi / 2, 0, math.pi / 2)); box((.05, .3, .5), (-.24, 0, .85), red, bevel=.03)
def harbour():
    """Off a ferry: a round back, a rope, and somebody's shawl."""
    wood, green, rope = paint('#8a5a34', .05, .5, .4, '#b98a5a'), paint('#2f7a66', .1, .5, .4), plain('#d9c08a', 0, .8)
    for a in (.8, 2.3, 4.0, 5.4): cyl(.04, .5, (.24 * math.cos(a), .24 * math.sin(a), 0), wood, n=12)
    cyl(.36, .09, (0, 0, .48), green, n=36); cyl(.3, .06, (.01, 0, .57), plain('#e2b25a', 0, .7), n=36)
    tube([(-.33 * math.cos(a), .36 * math.sin(a), 1.02 + .08 * math.cos(a)) for a in (i * .28 - 1.4 for i in range(11))], .05, wood, True)
    for a in (-1.15, -.55, 0, .55, 1.15): cyl(.025, .52, (-.32 * math.cos(a), .35 * math.sin(a), .54), wood, n=10)
    torus(.3, .022, (0, 0, .3), rope)
def grund():
    """Cut out of one stone, before anybody can remember."""
    stone, moss = paint('#6d5f8c', .05, .8, .6, '#8f82ad'), plain('#3fae86', 0, .8)
    box((.72, .72, .5), (0, 0, 0), stone, bevel=.07); box((.26, .72, .72), (-.24, 0, .46), stone, bevel=.08); [box((.42, .15, .22), (.12, y, .48), stone, bevel=.05) for y in (-.29, .29)]
    [ball(.07, (-.2 + .04 * k, .2 - .09 * k, 1.16), moss, (1, 1, .4), 12) for k in range(4)]
SEATS = (ours, kryll, harbour, grund)

def four():
    floor(paint('#8c6440', .05, .5, .5, '#b98a5a')); wood, gold = paint('#6b4028', .05, .42, .4, '#b98a5a'), BRONZE()
    for n, seat in enumerate(SEATS): a = math.pi / 4 + n * math.pi / 2 + .12; turned((1.38 * math.cos(a), 1.38 * math.sin(a), 0), a + math.pi, seat)
    cyl(.09, .5, (0, 0, 0), wood, n=20); cyl(.3, .05, (0, 0, 0), wood, n=32); cyl(.66, .07, (0, 0, .5), wood, n=56); torus(.66, .02, (0, 0, .555), gold)
    # Soup, four bowls of it, and a lamp.
    lathe([(0, 0), (.17, 0), (.22, .1), (.21, .2), (.24, .22)], (-.12, .12, .57), VERD(), 36); cyl(.2, .01, (-.12, .12, .76), plain('#c8742a', 0, .3), n=32); tube([(-.05, .16, .74), (.12, .28, .98)], .014, gold)
    for n in range(4): a = math.pi / 4 + n * math.pi / 2 + .12; lathe([(0, 0), (.06, 0), (.1, .07)], (.5 * math.cos(a), .5 * math.sin(a), .57), plain('#e9e2d2', 0, .3), 24); cyl(.085, .006, (.5 * math.cos(a), .5 * math.sin(a), .615), plain('#c8742a', 0, .3), n=20)
    cyl(.07, .03, (.2, -.16, .57), gold, n=20); ball(.075, (.2, -.16, .7), lamp('#ffd28a', 12), n=20); cyl(.08, .03, (.2, -.16, .78), gold, .02, 20)
    light((.2, -.16, .95), '#ffb45a', 85, .12); light((0, 0, 2.6), '#ffb060', 60, .5); shine((4.5, -4.5, 6), (0, 0, 0), '#93a6e6', 120, 4)
    night(.4, .8, w=220, h=210, at=(110, 128), fine=4, exposure=.95)

def edge():
    """A thin cold light along one side of the tall chair, or it would look like a hole and not like a chair that nobody uses."""
    cold = lamp('#8fb0e6', .13)
    for y in (-.25, .25): tube([(-.3, y + .034, .02 if y > 0 else .55), (-.3, y + .034, 1.84)], .008, cold)
    tube([(-.318, .22, 1.67), (-.318, 0, 1.93), (-.318, -.2, 1.69)], .008, cold)

def one():
    floor(paint('#56504c', .1, .6, .6, '#7d766e')); dark = paint('#3b3a42', .2, .5, .5)
    turned((-.05, .05, 0), -math.pi / 4, ours)
    # The table is bare, and pushed aside. The others are piled up, or have their backs to us.
    turned((1.35, .75, 0), .3, lambda: (cyl(.09, .5, (0, 0, 0), dark, n=20), cyl(.3, .05, (0, 0, 0), dark, n=32), cyl(.5, .07, (0, 0, .5), dark, n=48)))
    turned((-1.4, -.7, 0), 2.2, lambda: (kryll(), edge())); turned((.6, 1.6, 0), 1.3, grund)
    def over():
        from mathutils import Matrix
        before = set(bpy.data.objects); harbour(); bpy.context.view_layer.update(); m = Matrix.Translation((-.55, 1.72, .38)) @ Matrix.Rotation(1.75, 4, 'X')
        for o in set(bpy.data.objects) - before: o.matrix_world = m @ o.matrix_world
    over()
    light((-.05, .05, 2.6), '#b9d0ff', 130, .15); shine((4.5, -4.5, 6), (0, 0, 0), '#6f86c8', 70, 4)
    night(.26, .5, w=220, h=210, at=(110, 128), fine=4, exposure=.8)

def plug():
    """A brass jack on a red cord, as they are pulled out of a switchboard."""
    brass, red, dark = paint('#d9a441', .85, .25, .2), paint('#c4412c', .05, .45, .3), paint('#1c1a22', .1, .45, .3)
    def make():
        cyl(.14, .72, (0, 0, .5), dark, .16, 32); cyl(.17, .08, (0, 0, .46), brass, n=32); cyl(.17, .07, (0, 0, 1.2), brass, n=32); cyl(.06, .42, (0, 0, 1.26), brass, n=24); cyl(.066, .03, (0, 0, 1.5), dark, n=24); ball(.075, (0, 0, 1.7), brass, (1, 1, 1.3), 24)
        tube([(0, 0, .5), (0, 0, .2), (.1, -.05, -.15), (.35, -.1, -.45), (.3, 0, -.85), (0, .1, -1.05), (-.3, .05, -1.35)], .055, red, True)
    make(); shine((3, -4, 5), (0, 0, .5), '#ffd9a0', 260, 3); shine((-3, -2, 4), (0, 0, .5), '#8fb0ff', 120, 3)
    night(.6, 1.2, w=60, h=150, at=(30, 90), fine=4, exposure=.2)

SCENES = {'last-four': four, 'last-one': one, 'last-plug': plug}
setup = lambda name: SCENES[name]()
