"""Usage: pack.py <bake dir> <art dir>   Turns rendered sprites into the small files the game loads."""
import pathlib, shutil, sys
import numpy as np
from PIL import Image, ImageFilter

EFFECTS = {'boom': 12, 'smoke': 1, 'flame': 8, 'trail': 8, 'fire': 8}  # and how many frames lie side by side
# Px in the file for each board px. The larger ships are drawn smaller on the phone, and a sheet must stay under 400 kB.
DENSITY = {'turn-fighter': 2, 'turn-odo': 2, 'turn-bastion': 1.7, 'turn-freighter': 1.7, 'turn-grund': 1.7, 'turn-contempt': 1.6, 'turn-helion': 2,
           'turn-blast': 2, 'turn-scatter': 2, 'turn-burner': 2, 'turn-breaker': 2, 'turn-decoy': 2}
# Pictures as large as the board. They keep their detail at a lower quality, and the game must stay small.
LARGE = ('rival-', 'tribunal')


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
def bloom(img):
    """Lets lamps and engines spill coloured light around them."""
    a = np.asarray(img).astype(float) / 255
    rgb, alpha = a[..., :3], a[..., 3:]
    lit = np.clip((rgb.max(-1, keepdims=True) - .93) / .06, 0, 1) * np.clip((rgb.min(-1, keepdims=True) - .55) / .1, 0, 1) * alpha
    tint = np.clip(rgb.max(-1, keepdims=True) - (rgb.max(-1, keepdims=True) - rgb) * 2.6, 0, 1) * lit
    layer = Image.fromarray((tint * 255).astype('uint8'), 'RGB')
    halo = sum(np.asarray(layer.filter(ImageFilter.GaussianBlur(r))).astype(float) / 255 * k for r, k in ((5, .6), (14, .8), (30, .7)))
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


def cut(path, cols=1, rows=1):
    """Whether any frame of a packed picture still shows on its outermost px, where it would end in a hard line."""
    a = np.asarray(Image.open(path).convert('RGBA'))[..., 3]
    h, w = a.shape[0] // rows, a.shape[1] // cols
    return a[::h].any() or a[h - 1::h].any() or a[:, ::w].any() or a[:, w - 1::w].any()


NOT_PICKED = ('turret_base', 'home', 'rival', 'pebble', 'kryll', 'motkaj', 'brakkat', 'bell', 'scaffold', 'command', 'captain', 'map', 'tribunal', 'crater')
UNLIT = ('home', 'rival', 'kryll', 'motkaj', 'brakkat')  # packed before lamps had halos

for f in sorted(src.iterdir()):
    if f.suffix == '.png':
        img, small = Image.open(f).convert('RGBA'), {'quality': 88, 'method': 6}
        if f.stem.startswith('turn-'):
            img = turning(img, density=DENSITY.get(f.stem, 2.2), margin=MARGIN.get(f.stem, 0))
            if f.stem in DENSITY:
                small = {'quality': 82, 'alpha_quality': 85, 'method': 6}
        elif f.stem.startswith('find-'):
            img, small = scene(img, f.stem), {'quality': 80, 'method': 6}
        elif f.stem.startswith('icon-'):
            img = icon(bloom(clean(img)))
        elif f.stem in ('trail', 'fire'):
            small = {'quality': 80, 'method': 6}
        elif f.stem not in EFFECTS:
            img = clean(img)
            if f.stem not in UNLIT:
                img = bloom(img)
            if f.stem.startswith(LARGE):
                small = {'quality': 80, 'alpha_quality': 80, 'method': 6}
            if not f.stem.startswith(NOT_PICKED) and not (src / f'icon-{f.stem}.png').exists():
                icon(img).save(dst / f'icon-{f.stem}.webp', quality=88, method=6)
        img.save(dst / (f.stem + '.webp'), **small)
    elif f.suffix == '.jpg':
        shutil.copy(f, dst)
bad = []
for f in sorted(src.glob('*.png')):
    sheets = [(f.stem, 6, 4)] if f.stem.startswith('turn-') else [(f.stem, EFFECTS.get(f.stem, 1), 1)] if f.stem in EFFECTS or f.stem.startswith('icon-') else [(f'icon-{f.stem}', 1, 1)]
    bad += [name for name, cols, rows in sheets if (dst / f'{name}.webp').exists() and cut(dst / f'{name}.webp', cols, rows)]
print(len(list(dst.iterdir())), 'files,', sum(f.stat().st_size for f in dst.iterdir()) // 1024, 'kB')
if bad:
    sys.exit('cut off at the edge of the frame: ' + ', '.join(bad))
