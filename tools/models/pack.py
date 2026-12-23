"""Usage: pack.py <bake dir> <art dir>   Turns rendered sprites into the small files the game loads."""
import pathlib, shutil, sys
import numpy as np
from PIL import Image, ImageFilter

EFFECTS = {'boom', 'smoke', 'flame'}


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


def icon(img, size=160):
    """The model alone, trimmed to fill a palette button."""
    solid = img.getchannel('A').point(lambda v: 255 if v > 225 else 0)
    img = img.crop(solid.getbbox())
    img.thumbnail((size, size), Image.LANCZOS)
    square = Image.new('RGBA', (size, size))
    square.paste(img, ((size - img.width) // 2, (size - img.height) // 2))
    return square


def turning(sheet, cols=6, rows=4, density=2.2):
    """A sheet of headings: every frame gets its own glow, at the detail a phone can show."""
    w, h = sheet.width // cols, sheet.height // rows
    small = (round(w * density / 3) // 2 * 2, round(h * density / 3) // 2 * 2)
    out = Image.new('RGBA', (small[0] * cols, small[1] * rows))
    for n in range(cols * rows):
        x, y = n % cols, n // cols
        frame = bloom(clean(sheet.crop((x * w, y * h, (x + 1) * w, (y + 1) * h))))
        out.paste(frame.resize(small, Image.LANCZOS), (x * small[0], y * small[1]))
    return out


NOT_PICKED = ('turret_base', 'home', 'rival', 'pebble', 'kryll', 'motkaj', 'brakkat', 'bell', 'scaffold', 'command')

for f in sorted(src.iterdir()):
    if f.suffix == '.png':
        img = Image.open(f).convert('RGBA')
        if f.stem.startswith('turn-'):
            img = turning(img)
        elif f.stem not in EFFECTS:
            img = clean(img)
            if f.stem not in ('home', 'rival', 'kryll', 'motkaj', 'brakkat'):
                img = bloom(img)
            if not f.stem.startswith(NOT_PICKED):
                icon(img).save(dst / f'icon-{f.stem}.webp', quality=88, method=6)
        img.save(dst / (f.stem + '.webp'), quality=88, method=6)
    elif f.suffix == '.jpg':
        shutil.copy(f, dst)
print(len(list(dst.iterdir())), 'files,', sum(f.stat().st_size for f in dst.iterdir()) // 1024, 'kB')
