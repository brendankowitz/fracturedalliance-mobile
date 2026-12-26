"""What moves in the faces, for the bake and for pack.py. Imports nothing, so that both can read it.

A figure is baked in layers with one camera and one light, and laid over each other they are the whole picture again.
A layer leaves out what is in the layers before it where that is in front, and does not see the layers after it.
A pose bakes one layer again with something changed, and only inside its box: (left, right, low, high) in the model's y and z.
pack.py keeps of it what differs from the layer at rest."""
EYES = (-.78, .78, -.16, .64)
LOOKS = {'half': {'lid': .6}, 'shut': {'lid': 1}, 'left': {'look': (-.42, .0)}, 'right': {'look': (.42, .0)}}
def poses(layer='head', box=EYES, **more): return {**{k: (layer, box, v) for k, v in LOOKS.items()}, **more}

FIGURES = {
    'racer': (('body', 'scarf', 'head'), poses(
        flash1=('head', (-.75, .75, .5, 1.15), {'flash': -.09}), flash2=('head', (-.75, .75, .5, 1.15), {'flash': .07}))),
    'union': (('body', 'head', 'hat'), poses(
        twitch1=('head', (-.75, .75, -.85, -.1), {'twitch': -1}), twitch2=('head', (-.75, .75, -.85, -.1), {'twitch': 1}), dark=('hat', (-.55, .55, .6, 1.5), {'dark': 1}))),
    'smuggler': (('body', 'head'), poses(
        dark=('head', (0, .72, -.12, .5), {'lamp': (0, 0)}), sweep1=('head', (0, .72, -.12, .5), {'lamp': (-.1, 6)}), sweep2=('head', (0, .72, -.12, .5), {'lamp': (.1, 6)}), glint=('head', (-.1, .34, -.62, -.2), {'glint': 1}))),
    'botanist': (('body', 'leaves', 'sprout', 'head'), poses(peek=('head', EYES, {'look': (-.5, -.3)}))),
    'cartographer': (('body', 'head'), poses(
        focus1=('head', (-.05, .85, -.2, .72), {'focus': 1}), focus2=('head', (-.05, .85, -.2, .72), {'focus': 2}))),
    'debtor': (('body', 'lock', 'head', 'tag'), poses(
        peek=('head', EYES, {'look': (.0, -.42)}), wink=('head', EYES, {'lid': 1, 'side': 1}), lit=('lock', (-.45, .45, -2.4, -1.4), {'lit': 1}))),
    'kryll': (('body', 'collar', 'head', 'feeler1', 'feeler2'), poses(box=(-.85, .85, -.2, .68))),
    'motkaj': (('body', 'head', 'monocle', 'hat'), poses(box=(-.72, .72, -.14, .56))),
    'odo_blanket': (('body', 'head', 'monocle', 'hat'), poses(box=(-.72, .72, -.14, .56))),
    'brakkat': (('body', 'head'), poses(box=(-.72, .72, -.05, .45), glow=('head', (-1.15, 1.15, .3, 2.0), {'glow': 1}))),
    'wren': (('body', 'coat', 'hand', 'head'), poses(box=(-.7, .7, -.02, .92), down=('head', (-.7, .7, -.02, .92), {'look': (.14, -.24)}),
        say1=('head', (-.6, .6, -.72, .1), {'say': .5}), say2=('head', (-.6, .6, -.72, .1), {'say': 1}))),
}
# Px wide and high, where the model's origin is, px for each unit, and px rendered for each of those.
CAPTAIN, RIVAL = (272, 272, 136, 130, 61, 3), (390, 420, 195, 205, 100, 2)
frame = lambda who: RIVAL if who in ('kryll', 'motkaj', 'odo_blanket', 'brakkat', 'wren') else CAPTAIN
def bakes(who):
    """The names of everything to bake for one figure."""
    layers, looks = FIGURES[who]; return [f'{who}@{n}' for n in (*layers, *looks)]
if __name__ == '__main__':   # one line of bake-all.sh for each
    for who in FIGURES: print(32, 'bake.py', *(f"{'faces' if frame(who) is RIVAL else 'captains'}:{name}" for name in bakes(who)))
