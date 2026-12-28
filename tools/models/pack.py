"""Usage: pack.py <bake dir> <art dir>   Turns rendered sprites into the small files the game loads."""
import json, pathlib, shutil, sys
import numpy as np
from PIL import Image, ImageEnhance, ImageFilter
from figures import FIGURES, frame

EFFECTS = {'boom': 12, 'smoke': 1, 'flame': 8, 'trail': 8, 'fire': 8, 'bridge': 7, 'bridge_rail': 7, 'plates': 4, 'clamps': 2, 'rubble': 8, 'cart': 1}  # and how many frames lie side by side
# Px in the file for each board px. The larger ships are drawn smaller on the phone, and a sheet must stay under 400 kB.
DENSITY = {'turn-fighter': 2, 'turn-odo': 2, 'turn-bastion': 1.7, 'turn-freighter': 1.7, 'turn-grund': 1.7, 'turn-contempt': 1.6, 'turn-helion': 2,
           'turn-ferry': 2, 'turn-blast': 2, 'turn-scatter': 2, 'turn-burner': 2, 'turn-breaker': 2, 'turn-decoy': 2}
# Pictures as large as the board. They keep their detail at a lower quality, and the game must stay small.
LARGE = ('rival-', 'tribunal', 'hall-', 'halls', 'harbour', 'last-')


# Missiles are rendered 64 px wide. Their nozzles glow further than that, so each frame is packed 80 px wide.
MARGIN = {'turn-blast': 8, 'turn-scatter': 8, 'turn-burner': 8, 'turn-breaker': 8, 'turn-decoy': 8}


def clean(img):
    """Drops the fill light's faint shadow and feathers what is left at the sprite's edge."""
    a = np.asarray(img).astype(float)
    alpha, light = a[..., 3] / 255, a[..., :3].max(-1)
    faint = np.clip((alpha - .22) / .6, 0, 1)
    dark = np.clip((60 - light) / 30, 0, 1)
    edge = np.minimum(np.arange(img.width), np.arange(img.width)[::-1])
    feather = np.where(alpha < .9, np.clip(edge / 24, 0, 1), 1)
    a[..., 3] = 255 * (alpha * (1 - dark) + faint * alpha.clip(.6, 1) * dark) * feather
    return Image.fromarray(a.round().clip(0, 255).astype('uint8'), 'RGBA')


src, dst = map(pathlib.Path, sys.argv[1:3])
dst.mkdir(parents=True, exist_ok=True)
def bloom(img, k0=1):
    """Lets lamps and engines spill coloured light around them."""
    a = np.asarray(img).astype(float) / 255
    rgb, alpha = a[..., :3], a[..., 3:]
    lit = np.clip((rgb.max(-1, keepdims=True) - .93) / .06, 0, 1) * np.clip((rgb.min(-1, keepdims=True) - .55) / .1, 0, 1) * alpha
    tint = np.clip(rgb.max(-1, keepdims=True) - (rgb.max(-1, keepdims=True) - rgb) * 2.6, 0, 1) * lit
    layer = Image.fromarray((tint * 255).astype('uint8'), 'RGB')
    halo = sum(np.asarray(layer.filter(ImageFilter.GaussianBlur(r * k0))).astype(float) / 255 * k for r, k in ((5, .6), (14, .8), (30, .7)))
    halo = np.clip(halo, 0, 1)
    out = np.clip(1 - (1 - rgb * alpha) * (1 - halo), 0, 1)
    cover = np.clip(np.maximum(alpha, alpha + (1 - alpha) * halo.max(-1, keepdims=True)), 1e-4, 1)
    return Image.fromarray((np.dstack([np.clip(out / cover, 0, 1), cover * (cover > .01)]) * 255).round().astype('uint8'), 'RGBA')


def fade(img, model, reach):
    """Takes glow and shadow down to nothing over the last px before the frame's edge. The model itself keeps its strength."""
    a = np.asarray(img).astype(float)
    y, x = np.mgrid[0:img.height, 0:img.width]
    t = np.clip(np.minimum.reduce([x, y, img.width - 1 - x, img.height - 1 - y]) / reach, 0, 1)
    a[..., 3] = np.maximum(a[..., 3] * t * t * (3 - 2 * t), np.where(np.asarray(model) > 225, a[..., 3], 0))
    return Image.fromarray(a.round().astype('uint8'), 'RGBA')


def icon(img, size=160):
    """The model alone, filling a palette button but for a small margin."""
    solid = img.getchannel('A').point(lambda v: 255 if v > 225 else 0)
    x0, y0, x1, y1 = solid.getbbox()
    side = round(max(x1 - x0, y1 - y0) * 1.08)
    x, y = (x0 + x1 - side) // 2, (y0 + y1 - side) // 2
    square = img.crop((x, y, x + side, y + side)).resize((size, size), Image.LANCZOS)
    return fade(square, square.getchannel('A'), 18)


def on_map(land, size=216):
    """A rival's own rock as the map shows it. Everything on it is a few px there, so it gets a little more colour and a harder edge than the land it is made from."""
    x0, y0, x1, y1 = land.getchannel('A').point(lambda v: 255 if v > 200 else 0).getbbox()
    side = round(max(x1 - x0, y1 - y0) * 1.1)
    x, y = (x0 + x1 - side) // 2, (y0 + y1 - side) // 2
    small = land.crop((x, y, x + side, y + side)).resize((size, size), Image.LANCZOS)
    alpha = small.getchannel('A')
    small = ImageEnhance.Brightness(ImageEnhance.Color(small.convert('RGB')).enhance(1.15)).enhance(1.08).filter(ImageFilter.UnsharpMask(2, 55, 2))
    small.putalpha(alpha)
    return small


GUNS = ('turn-turret', 'turn-popgun', 'turn-catcher')


def grid(name): return (9, 8) if name in GUNS else (7, 4) if name == 'turn-docking' else (6, 4)  # as turn.py lays them out


def turning(sheet, cols=6, rows=4, density=2.2, margin=0):
    """A sheet of headings: every frame gets its own glow, at the detail a phone can show."""
    w, h, m = sheet.width // cols, sheet.height // rows, margin * 3
    small = (round((w + 2 * m) * density / 3) // 2 * 2, round((h + 2 * m) * density / 3) // 2 * 2)
    out = Image.new('RGBA', (small[0] * cols, small[1] * rows))
    for n in range(cols * rows):
        x, y = n % cols, n // cols
        frame = Image.new('RGBA', (w + 2 * m, h + 2 * m))
        frame.paste(clean(sheet.crop((x * w, y * h, (x + 1) * w, (y + 1) * h))), (m, m))
        frame = fade(bloom(frame), frame.getchannel('A'), 30)
        out.paste(frame.resize(small, Image.LANCZOS), (x * small[0], y * small[1]))
    return out


# Which sky each find lies under, and the corner of it that shows.
OVERHEAD = {'find-ferry': ('sky-home', 100, 900), 'find-playground': ('sky-home', 60, 480), 'find-hum': ('sky-tribunal', 80, 1000), 'find-garden': ('sky-home', 120, 60), 'find-signal': ('sky-frost', 60, 420),
            'find-wreck': ('sky-dust', 20, 60), 'find-stranger': ('sky-frost', 20, 1250), 'find-ruin': ('sky-tribunal', 140, 20), 'find-vault': ('sky-home', 0, 900), 'find-cache': ('sky-dust', 0, 500)}


def scene(img, name):
    """Lays a find over its sky, with lamps glowing and the corners a little darker."""
    sky, x, y = OVERHEAD[name]
    folder = src if (src / f'{sky}.jpg').exists() else dst
    back = Image.open(folder / f'{sky}.jpg').convert('RGBA').crop((x, y, x + 640, y + 400))
    back.alpha_composite(bloom(img))
    v, u = np.mgrid[-1:1:400j, -1:1:640j]
    shade = 1 - .38 * np.clip(np.hypot(u, v) - .62, 0, 1) ** 1.3
    return Image.fromarray((np.asarray(back.convert('RGB')) * shade[..., None]).round().astype('uint8'))


def wrecked(img):
    """Half a boat over the stars, in the colours of a cold evening. It lies behind somebody, so it can do with few px."""
    x, y = 60, 480
    folder = src if (src / 'sky-home.jpg').exists() else dst
    back = ImageEnhance.Brightness(Image.open(folder / 'sky-home.jpg').convert('RGB').crop((x, y, x + 364, y + 400)).resize(img.size, Image.LANCZOS)).enhance(1.25).convert('RGBA')
    back.alpha_composite(bloom(img))
    return back.convert('RGB').resize((728, 800), Image.LANCZOS)


def cut(path, cols=1, rows=1):
    """Whether any frame of a packed picture still shows on its outermost px, where it would end in a hard line."""
    a = np.asarray(Image.open(path).convert('RGBA'))[..., 3]
    h, w = a.shape[0] // rows, a.shape[1] // cols
    return a[::h].any() or a[h - 1::h].any() or a[:, ::w].any() or a[:, w - 1::w].any()


# Px in the file for each px of a figure's frame. A figure may weigh 60 kB.
FIGURE_DENSITY = {'captain': 2.5, 'rival': 1.7}


def figure(who):
    """Everything that moves in one face, side by side in a picture, and where each piece of it goes: [x, y, wide, high, x in the picture, y in the picture]."""
    w, h, *_, scale = frame(who)
    layers, looks = FIGURES[who]
    rival = scale == 2
    density = FIGURE_DENSITY['rival' if rival else 'captain']
    load = lambda name: Image.open(src / f'{who}@{name}.png').convert('RGBA')
    glow = lambda img: img if rival else bloom(img, 1.5)

    dark = {}

    def posed(name):
        """The layer with what was baked of a pose laid into it."""
        layer, (l, r, lo, hi), _ = looks[name]
        ox, oy, px = frame(who)[2:5]
        img = (dark.get(layer) or load(layer)).copy()
        box = [round(v * scale) for v in (ox + l * px, oy - hi * .9962 * px, ox + r * px, oy - lo * .9962 * px)]
        box = [box[0] + 2, box[1] + 2, box[2] - 2, box[3] - 2]
        # What is lit by a lamp goes on beyond the box, so its edge is let fade.
        fade = Image.new('L', (box[2] - box[0], box[3] - box[1]))
        fade.paste(255, (12, 12, fade.width - 12, fade.height - 12))
        baked = Image.composite(load(name).crop(box), img.crop(box), fade.filter(ImageFilter.GaussianBlur(5)))
        img.paste(baked, box[:2])
        return img

    def patch(on, off):
        """What there is of one picture where it differs from another, with a soft edge."""
        a, b = (np.asarray(i).astype(float) for i in (on, off))
        a_, b_ = (np.dstack([i[..., :3] * i[..., 3:] / 255, i[..., 3]]) for i in (a, b))
        differs = Image.fromarray(((np.abs(a_ - b_).max(-1) > 14) * 255).astype('uint8'))
        soft = differs.filter(ImageFilter.MedianFilter(5)).filter(ImageFilter.MaxFilter(11)).filter(ImageFilter.GaussianBlur(2.5))
        a[..., 3] *= np.asarray(soft).astype(float) / 255
        return Image.fromarray(a.round().astype('uint8'), 'RGBA')

    # A lamp that can go out is a piece of its own, with its glow, over a layer that was baked without.
    if 'dark' in looks:
        dark[looks['dark'][0]] = posed('dark')
    pieces = {n: glow(dark.get(n) or load(n)) for n in layers}
    for n, (layer, *_) in looks.items():
        pieces['lamp' if n == 'dark' else n] = patch(glow(load(layer) if n == 'dark' else posed(n)), pieces[layer])
    cut_, size = {}, (round(w * density), round(h * density))
    for n, img in pieces.items():
        img = img.resize(size, Image.LANCZOS)
        box = img.getchannel('A').point(lambda v: 255 if v > 5 else 0).getbbox()
        cut_[n] = (box, img.crop(box))
    # On shelves, the tallest first, with a gap so that no piece shows an edge of the next.
    wide, x, y, shelf, places = round(size[0] * 1.3), 0, 0, 0, {}
    for n, (box, img) in sorted(cut_.items(), key=lambda e: -e[1][1].height):
        if x + img.width > wide:
            x, y, shelf = 0, y + shelf + 2, 0
        places[n], x, shelf = (x, y), x + img.width + 2, max(shelf, img.height)
    sheet = Image.new('RGBA', (max(places[n][0] + i.width for n, (_, i) in cut_.items()), y + shelf))
    for n, (_, img) in cut_.items():
        sheet.paste(img, places[n])
    sheet.save(dst / f'figure-{who}.webp', quality=72, alpha_quality=70, method=6)
    return {'size': sheet.size, 'frame': size, 'parts': {n: (box[0], box[1], *img.size, *places[n]) for n, (box, img) in cut_.items()}}


# Everything at the harbour that can be lit on its own.
HARBOUR_LIGHTS = ('1', '2', '3', '4', 'doors-1', 'doors-2', 'doors-3', 'doors-4', 'kitchen', 'gate')


def harbour(density=1.5):
    """It was baked in the dark, and once with each light. What a light adds is a picture on black, to be laid over it as light. All of them go into one file, one below the other,
    with where each belongs: [x, y, wide, high, y in the file], in px of the file. Its gate standing open covers the shut one, and has a file of its own."""
    flat = lambda name: (lambda a: a[..., :3] * a[..., 3:] / 255)(np.asarray(bloom(clean(Image.open(src / f'{name}.png').convert('RGBA')))).astype(float))
    dark, cuts = flat('harbour'), {}
    for name in HARBOUR_LIGHTS:
        # A bake is never without noise, and that is not light.
        more = np.clip((flat(f'harbour-{name}') - dark - 5) * 1.05, 0, 255)
        img = Image.fromarray(more.round().astype('uint8'), 'RGB').filter(ImageFilter.MedianFilter(3))
        img = img.resize((round(img.width * density / 2), round(img.height * density / 2)), Image.LANCZOS)
        box = Image.fromarray(((np.asarray(img).max(-1) > 6) * 255).astype('uint8')).filter(ImageFilter.MedianFilter(3)).getbbox()
        cuts[name] = (box, img.crop(box))
    sheet, y, places = Image.new('RGB', (max(i.width for _, i in cuts.values()), sum(i.height + 2 for _, i in cuts.values()))), 0, {}
    for name, (box, img) in cuts.items():
        sheet.paste(img, (0, y))
        places[name], y = (box[0], box[1], *img.size, y), y + img.height + 2
    sheet.save(dst / 'harbour-lights.webp', quality=80, method=6)
    (dst / 'harbour.json').write_text(json.dumps({'density': density, 'lights': places}) + '\n')
    a, b = (np.asarray(bloom(clean(Image.open(src / f'{n}.png').convert('RGBA')))).astype(float) for n in ('harbour-welcome', 'harbour-gate'))
    differs = Image.fromarray(((np.abs(a - b).max(-1) > 26) * 255).astype('uint8')).filter(ImageFilter.MedianFilter(7)).filter(ImageFilter.MaxFilter(15)).filter(ImageFilter.GaussianBlur(4))
    a[..., 3] *= np.asarray(differs).astype(float) / 255
    Image.fromarray(a.round().astype('uint8'), 'RGBA').save(dst / 'harbour-welcome.webp', quality=80, alpha_quality=80, method=6)


# What the scenes of the story lay over a dark picture, and how many px for each px of its frame. Those were baked with that one lamp and nothing else, so they are light already.
SCENE_LIGHTS = {'halls': (2, 1.5, ('first', 'windows', 'sides', 'door', 'steps', 'crown')), 'anvil': (2, 1.5, ('camp', 'dock', 'engines')), 'half': (4, 2.5, ('window', 'torn'))}
SCENE_PARTS = {f'{what}-{name}' for what, (_, _, names) in SCENE_LIGHTS.items() for name in names}


def lamps_of(what):
    """All the lamps of one thing in one file, one below the other, and where each belongs: [x, y, wide, high, y in the file], in px of the file."""
    baked, density, names = SCENE_LIGHTS[what]
    cuts, places, y = {}, {}, 0
    for name in names:
        a = np.asarray(Image.open(src / f'{what}-{name}.png').convert('RGBA')).astype(float)
        light = a[..., :3] * a[..., 3:] / 255
        # A bake is never quite black where it is dark.
        light = np.clip((light - 3) * 1.012, 0, 255)
        img = Image.fromarray(light.round().astype('uint8'), 'RGB')
        img = img.resize((round(img.width * density / baked), round(img.height * density / baked)), Image.LANCZOS)
        box = Image.fromarray(((np.asarray(img).max(-1) > 3) * 255).astype('uint8')).filter(ImageFilter.MedianFilter(3)).getbbox()
        cuts[name] = (box, img.crop(box))
    sheet = Image.new('RGB', (max(i.width for _, i in cuts.values()), sum(i.height + 2 for _, i in cuts.values())))
    for name, (box, img) in cuts.items():
        sheet.paste(img, (0, y))
        places[name], y = (box[0], box[1], *img.size, y), y + img.height + 2
    sheet.save(dst / f'{what}-lamps.webp', quality=78, method=6)
    return {'density': density, 'lamps': places}


UNCLEANED = ('glue', 'flag')  # rendered without a shadow, and glue is meant to be seen through
NOT_PICKED = ('turret_base', 'popgun_base', 'catcher_base', 'canteen_dark', 'home', 'rival', 'pebble', 'bell', 'scaffold', 'command', 'map', 'tribunal', 'crater', 'half', 'wreck', 'hall', 'harbour', 'last', 'halls', *UNCLEANED)
UNLIT = ('home', 'rival')  # packed before lamps had halos

for f in sorted(src.iterdir()):
    if f.suffix == '.png' and '@' not in f.stem and not f.stem.startswith('harbour-') and f.stem not in SCENE_PARTS:
        img, small = Image.open(f).convert('RGBA'), {'quality': 88, 'method': 6}
        if f.stem.startswith('turn-'):
            img = turning(img, *grid(f.stem), density=DENSITY.get(f.stem, 2.2), margin=MARGIN.get(f.stem, 0))
            if f.stem == 'turn-helion':
                side = img.width // 6
                on_map(img.crop((3 * side, 0, 4 * side, side))).save(dst / 'map-helion.webp', quality=88, method=6)
            if f.stem in DENSITY:
                small = {'quality': 82, 'alpha_quality': 85, 'method': 6}
        elif f.stem.startswith('find-'):
            img, small = scene(img, f.stem), {'quality': 80, 'method': 6}
        elif f.stem == 'glass-wreck':
            img, small = wrecked(img), {'quality': 78, 'method': 6}
        elif f.stem.startswith('glass-'):
            img = img.resize((img.width * 5 // 6, img.height * 5 // 6), Image.LANCZOS)
        elif f.stem.startswith('icon-'):
            img = icon(bloom(clean(img)))
        elif f.stem in ('trail', 'fire'):
            small = {'quality': 80, 'method': 6}
        elif f.stem not in EFFECTS:
            if f.stem not in UNCLEANED:
                img = clean(img)
            if f.stem not in (*UNLIT, *UNCLEANED):
                img = bloom(img)
            if f.stem.startswith('rival-'):
                on_map(img).save(dst / f'map-{f.stem[6:]}.webp', quality=88, method=6)
            if f.stem.startswith(LARGE):
                small = {'quality': 80, 'alpha_quality': 80, 'method': 6}
            if not f.stem.startswith(NOT_PICKED) and not (src / f'icon-{f.stem}.png').exists():
                icon(img).save(dst / f'icon-{f.stem}.webp', quality=88, method=6)
        img.save(dst / (f.stem + '.webp'), **small)
    elif f.suffix == '.jpg':
        shutil.copy(f, dst)
if (src / 'harbour-welcome.png').exists():
    harbour()
lamps = {what: lamps_of(what) for what, (_, _, names) in SCENE_LIGHTS.items() if all((src / f'{what}-{name}.png').exists() for name in names)}
if lamps:
    known = json.loads((dst / 'lamps.json').read_text()) if (dst / 'lamps.json').exists() else {}
    (dst / 'lamps.json').write_text('{\n' + ',\n'.join(f'  {json.dumps(what)}: {json.dumps(at)}' for what, at in sorted({**known, **lamps}.items())) + '\n}\n')
figures = {who: figure(who) for who in FIGURES if (src / f'{who}@head.png').exists()}
if figures:
    known = json.loads((dst / 'figures.json').read_text()) if (dst / 'figures.json').exists() else {}
    (dst / 'figures.json').write_text('{\n' + ',\n'.join(f'  {json.dumps(who)}: {json.dumps(at)}' for who, at in sorted({**known, **figures}.items())) + '\n}\n')
bad = []
for f in sorted(src.glob('*.png')):
    if '@' in f.stem or f.stem.startswith('harbour-') or f.stem in SCENE_PARTS:
        continue
    sheets = [(f.stem, *grid(f.stem))] if f.stem.startswith('turn-') else [(f.stem, EFFECTS.get(f.stem, 1), 1)] if f.stem in EFFECTS or f.stem.startswith('icon-') else [(f'icon-{f.stem}', 1, 1)]
    bad += [name for name, cols, rows in sheets if (dst / f'{name}.webp').exists() and cut(dst / f'{name}.webp', cols, rows)]
print(len(list(dst.iterdir())), 'files,', sum(f.stat().st_size for f in dst.iterdir()) // 1024, 'kB')
if bad:
    sys.exit('cut off at the edge of the frame: ' + ', '.join(bad))
