"""Fire and sky from layered noise. Usage: fx.py <out dir> [effect or sky ...]"""
import sys, os
import numpy as np
from PIL import Image
out = sys.argv[1]; os.makedirs(out, exist_ok=True)
def layer(w, h, cells, rng):
    gy, gx = int(cells * h / w) + 3, cells + 3; g = rng.random((gy, gx)); y = np.linspace(0, cells * h / w, h, endpoint=False); x = np.linspace(0, cells, w, endpoint=False); yi, xi = y.astype(int), x.astype(int); fy, fx = y - yi, x - xi; fy, fx = fy * fy * (3 - 2 * fy), fx * fx * (3 - 2 * fx)
    a = g[np.ix_(yi, xi)]; b = g[np.ix_(yi, xi + 1)]; c = g[np.ix_(yi + 1, xi)]; d = g[np.ix_(yi + 1, xi + 1)]; return (a * (1 - fx) + b * fx) * (1 - fy)[:, None] + (c * (1 - fx) + d * fx) * fy[:, None]
def fbm(w, h, cells, seed, oct=6): r = np.random.default_rng(seed); s = sum(layer(w, h, cells * 2 ** o, r) * .5 ** o for o in range(oct)); return s / sum(.5 ** o for o in range(oct))
def warp(f, dx, dy, k): h, w = f.shape; yy, xx = np.mgrid[0:h, 0:w]; return f[np.clip(yy + (dy - .5) * k, 0, h - 1).astype(int), np.clip(xx + (dx - .5) * k, 0, w - 1).astype(int)]
def ramp(v, stops): p = [s[0] for s in stops]; return np.stack([np.interp(v, p, [s[1][i] for s in stops]) for i in range(3)], -1)
FIRE = [(0, (24, 18, 20)), (.25, (62, 34, 30)), (.42, (150, 42, 16)), (.6, (246, 112, 22)), (.8, (255, 206, 96)), (1, (255, 252, 236))]
def boom(n=12, s=192):
    sheet = Image.new('RGBA', (s * n, s)); yy, xx = (np.mgrid[0:s, 0:s] - s / 2) / (s / 2); ang = np.arctan2(yy, xx)
    for i in range(n):
        t = i / (n - 1); f = warp(fbm(s, s, 4, 40, 5), fbm(s, s, 3, 41 + 0, 4), fbm(s, s, 3, 42, 4), 26 + 16 * t); f = np.clip((f - .3) / .42, 0, 1); lob = 1 + .3 * (fbm(s, s, 5, 50, 3) - .5) * 2
        R = .30 + .56 * (1 - (1 - t) ** 2.6); d = np.hypot(xx, yy + t * .08) / (R * lob); body = np.clip((1 - d) * (3.4 - 1.6 * t) + (f - .5) * (.5 + .9 * t), 0, 1); heat = np.clip(body * (1.1 - 1.05 * t) + (f - .5) * .95 + .12 * (1 - t), 0, 1); a = np.clip(body * 2.2 * np.clip((1 - np.hypot(xx, yy)) * 5, 0, 1), 0, 1) * (1 - max(0, t - .5) * 2) ** .8; col = ramp(heat, FIRE)
        if t < .25: k = np.clip(1.2 - np.hypot(xx, yy) / (.42 + t), 0, 1)[..., None] * (1 - t * 3.2); col = col * (1 - k) + np.array((255, 250, 230)) * k
        sheet.paste(Image.fromarray(np.dstack([col, a * 255]).clip(0, 255).astype('uint8')), (i * s, 0))
    sheet.save(f'{out}/boom.png')
def flame(n=8, w=128, h=288):
    """Engine exhaust: noise scrolling down a tapering jet. The last frame runs into the first."""
    noise = fbm(w, h, 5, 60, 5); noise = np.concatenate([noise, noise[::-1]]); swirl = fbm(w, h, 3, 61, 4)
    y, x = np.mgrid[0:h, 0:w]; v = y / h; sheet = Image.new('RGBA', (w * n, h))
    for i in range(n):
        f = np.clip((np.roll(noise, int(2 * h * i / n), 0)[:h] - .3) / .42, 0, 1)
        u = (x - w / 2) / (w / 2) + (swirl - .5) * v * .5 + (f - .5) * v * .35
        width = .2 + .26 * np.sin(np.pi * np.clip(v * 1.15 + .14, 0, 1)) ** .8
        body = np.clip(1 - np.abs(u) / width, 0, 1)
        heat = np.clip(body * (1.5 - 1.3 * v) + (f - .5) * .7 * v, 0, 1)
        alpha = np.clip(body * 2.4, 0, 1) * np.clip((1 - v) * 2.2 + (f - .8) * 1.5 * v ** .7, 0, 1) * np.clip((h - 1 - y) / h * 6, 0, 1) * np.clip(y / 6, 0, 1)
        col = ramp(heat, FIRE); col = col + np.exp(-((v - .02) / .1) ** 2)[..., None] * body[..., None] * np.array((40, 90, 200))
        sheet.paste(Image.fromarray(np.dstack([col, alpha * 255]).clip(0, 255).astype('uint8')), (i * w, 0))
    sheet.save(f'{out}/flame.png')
def smoke(s=96): yy, xx = (np.mgrid[0:s, 0:s] - s / 2) / (s / 2); f = warp(fbm(s, s, 4, 7, 5), fbm(s, s, 3, 8, 3), fbm(s, s, 3, 9, 3), 26); a = np.clip((1 - np.hypot(xx, yy)) * 1.5 + (f - .5) * 1.5, 0, 1) * .8 * np.clip((s / 2 - .5 - np.maximum(np.abs(xx + 1 / s), np.abs(yy + 1 / s)) * s / 2) / 12, 0, 1); v = 120 + 110 * np.clip(f + (-xx - yy) * .22, 0, 1); Image.fromarray(np.dstack([v * 1.02, v * .97, v * .92, a * 255]).clip(0, 255).astype('uint8')).save(f'{out}/smoke.png')
def sky(name, seed, a, b, planet, w=780, h=1688, after=None):
    r = np.random.default_rng(seed); n1 = warp(fbm(w, h, 3, seed, 7), fbm(w, h, 2, seed + 1, 5), fbm(w, h, 2, seed + 2, 5), 420); n2 = warp(fbm(w, h, 4, seed + 3, 7), fbm(w, h, 3, seed + 4, 4), fbm(w, h, 3, seed + 5, 4), 300); dust = np.clip((fbm(w, h, 5, seed + 6, 7) - .47) * 3.4, 0, 1)
    img = np.ones((h, w, 3)) * np.array((5, 6, 13.)); k1 = np.clip((n1 - .46) * 3.6, 0, 1) ** 1.5 * (1 - .75 * dust); k2 = np.clip((n2 - .5) * 3.6, 0, 1) ** 1.6 * (1 - .85 * dust); img += k1[..., None] * np.array(a) + k2[..., None] * np.array(b)
    big = img * 0
    for _ in range(1500): x, y, m = r.integers(w), r.integers(h), r.random() ** 7; img[y, x] += (60 + 195 * m) * np.array((1, .95 + .05 * r.random(), .85 + .2 * r.random()))
    yy, xx = np.mgrid[0:h, 0:w]
    for _ in range(26): x, y, m = r.integers(w), r.integers(h), 1.2 + 2 * r.random(); d = np.hypot(xx - x, yy - y); big += (np.exp(-(d / m) ** 2) * 230 + np.exp(-d / (m * 4)) * 34)[..., None] * np.array(((1, .9, .78), (.8, .9, 1))[r.integers(2)])
    img += big; px, py, pr, pc = planet; nx, ny = (xx - px) / pr, (yy - py) / pr; q = nx ** 2 + ny ** 2; nz = np.sqrt(np.clip(1 - q, 0, 1)); lit = np.clip(-nx * .72 - ny * .5 + nz * .28, 0, 1) ** .8; bands = fbm(w, h, 2, seed + 9, 6); st = .5 + .5 * np.sin(ny * 17 + (bands - .5) * 9); surf = (np.array(pc) * (.55 + .4 * st + .5 * (bands - .5))[..., None]) * lit[..., None] + 3; mask = np.clip((1 - np.sqrt(q)) * pr / 2, 0, 1)[..., None]; img = img * (1 - mask) + surf * mask
    rim = np.exp(-np.abs(np.sqrt(q) - 1) * pr / 16) * np.clip(-nx * .8 - ny * .55 + .12, 0, 1); img += rim[..., None] * np.array(pc) * .85
    if after: img = after(img, xx, yy)
    Image.fromarray(img.clip(0, 255).astype('uint8')).save(f'{out}/{name}.jpg', quality=88 if name in ('sky-home', 'sky-war') else 80)
def lit(field, k=14): gy, gx = np.gradient(field); return np.clip(.62 + (gx * .75 + gy * .66) * k, 0, 1.25)  # relief, lit from the upper left like everything else
def over(img, col, a): return img * (1 - a[..., None]) + col * a[..., None]
def broken(img, xx, yy):
    """What is left of Concord: a dead world split into plates, still warm in the cracks, its crumbs strung out across the sky."""
    h, w = xx.shape; cx, cy, R = 590, 400, 330; r = np.random.default_rng(31); ground = fbm(w, h, 5, 90, 8); rough = fbm(w, h, 9, 91, 6); bx, by = (rough - .5) * 60, (fbm(w, h, 9, 92, 6) - .5) * 60
    pts = [(cx + R * q * np.cos(t), cy + R * q * np.sin(t)) for q, t in zip(np.sqrt(r.random(15)) * .98, r.random(15) * 6.28)]; haze = np.exp(-np.hypot((xx - cx + 60) / 420, (yy - cy - 90) / 360) ** 2 * 1.6); img = img + haze[..., None] * np.array((78, 30, 40)) * (.5 + ground[..., None])
    for n, (px, py) in enumerate(pts):
        push = 1.03 + .30 * np.clip((cx - px + (py - cy)) / R, 0, 1.2) ** 1.3; dx, dy = (px - cx) * (push - 1) * 1.7, (py - cy) * (push - 1) * 1.7; X, Y = xx - dx, yy - dy
        d = np.stack([np.hypot(X + bx - a, Y + by - b) for a, b in pts]); near = np.sort(d, 0); mine = d[n] <= near[0] + 1e-6; gap = np.where(mine, near[1] - near[0], 0); q = np.hypot(X - cx, Y - cy) / R; body = np.clip(gap / 2.5, 0, 1) * np.clip((1 - q) * R / 1.6, 0, 1)
        nx, ny = (X - cx) / R, (Y - cy) / R; nz = np.sqrt(np.clip(1 - q * q, 0, 1)); light = np.clip(-nx * .72 - ny * .5 + nz * .36, 0, 1) ** .85; tex = lit(np.roll(ground, (int(dy), int(dx)), (0, 1)), 26); sea = np.clip((np.roll(ground, (int(dy), int(dx)), (0, 1)) - .5) * 9 + .5, 0, 1)[..., None]
        col = (np.array((96, 122, 150)) * (1 - sea) + np.array((176, 142, 118)) * sea) * (tex * light)[..., None] + np.array((7, 6, 13)); hot = np.exp(-gap / 7.) * np.clip(1 - q, 0, 1) ** .3 * (.35 + rough); col = col * (1 - .75 * np.exp(-gap / 11.))[..., None] + hot[..., None] * np.array((255, 96, 34)) * .8
        img = over(img, col, body)
    for _ in range(240):  # crumbs, thicker towards the break
        t = r.random() ** .8; x, y = cx - 120 - t * 560 + r.normal() * (30 + 90 * t), cy + 190 + t * 330 + r.normal() * (24 + 80 * t); s = 1 + 13 * r.random() ** 5 * (1.3 - t); x0, x1, y0, y1 = int(max(0, x - s * 2)), int(min(w, x + s * 2 + 2)), int(max(0, y - s * 2)), int(min(h, y + s * 2 + 2))
        if x1 <= x0 or y1 <= y0: continue
        X, Y = xx[y0:y1, x0:x1] - x, yy[y0:y1, x0:x1] - y; an = np.arctan2(Y, X); turn = r.random() * 3; long = X * np.cos(turn) + Y * np.sin(turn); wide = Y * np.cos(turn) - X * np.sin(turn); rad = s * (1 + .1 * np.sin(an * 4 + x) + .12 * np.sin(an * 7 + y)); a = np.clip(rad - np.maximum(np.hypot(long * .75, wide * 1.25), np.abs(long * .5 + wide) * 1.2) + .5, 0, 1); shade = np.clip(.55 - (X * .7 + Y * .6) / s * .55, .06, 1.1); img[y0:y1, x0:x1] = over(img[y0:y1, x0:x1], np.array((168, 140, 124)) * shade[..., None], a)
    return img
def dusty(img, xx, yy):
    """Banks of dust, near ones darker, with a small sun drowned behind them."""
    h, w = xx.shape; sun = np.hypot(xx - 215, yy - 330); img = img * .55 + np.exp(-(sun / 330) ** 1.1)[..., None] * np.array((176, 104, 44)) + (np.exp(-(sun / 38) ** 4)[..., None] * np.array((255, 226, 176)) * .85)
    for n, (y0, k, col) in enumerate(((250, .55, (112, 70, 36)), (640, .6, (92, 54, 30)), (1050, .66, (66, 38, 25)), (1420, .75, (38, 23, 18)))):
        f = warp(fbm(w, h, 3 + n, 120 + n * 5, 7), fbm(w, h, 3, 121 + n * 5, 5), fbm(w, h, 2, 122 + n * 5, 5), 300); edge = np.clip((yy - y0 - (f - .5) * 620 - (xx - w / 2) * (.22 - .13 * n)) / 210, 0, 1); a = edge * k * np.clip((f - .3) * 3, .2, 1); rimmed = np.exp(-((edge - .28) / .2) ** 2) * np.exp(-(sun / 700) ** 2)
        img = over(img, np.array(col) * lit(f, 16)[..., None] + rimmed[..., None] * np.array((92, 54, 22)), a)
    r = np.random.default_rng(140)
    for _ in range(420): x, y, m = r.integers(3, w - 3), r.integers(3, h - 3), r.random() ** 4; img[y:y + 1 + int(m * 2), x:x + 1 + int(m * 2)] += np.array((150, 104, 60)) * (.25 + m)
    return img
def frosty(img, xx, yy):
    """Curtains of blown ice, a ringed white world, and glints."""
    h, w = xx.shape; r = np.random.default_rng(160); fall = fbm(w, h, 4, 150, 6)
    for x0, sl, k, col in ((160, .34, 1.0, (60, 170, 176)), (420, .22, .8, (70, 120, 200)), (690, .4, .6, (96, 200, 190))):
        u = xx - x0 - (yy - 760) * sl * -.6 - (fbm(w, h, 2, 151 + x0, 2) - .5) * 420; ray = np.convolve(np.pad(fbm(w, 4, 34, 152 + x0, 2)[1], 12, 'edge'), np.ones(25) / 25, 'valid'); ray = ray[np.clip(u + w / 2, 0, w - 1).astype(int)]; cur = np.exp(-np.clip(u, 0, None) / 150) * np.exp(np.clip(u, None, 0) / 34); img = img + (cur * (.25 + ray * .75) * np.clip((yy - 420) / 400, 0, 1) * np.clip((1620 - yy) / 700, 0, 1) * (.4 + fall))[..., None] * np.array(col) * .62 * k
    cx, cy, a = 175, 300, -.38; X, Y = (xx - cx) * np.cos(a) + (yy - cy) * np.sin(a), -(xx - cx) * np.sin(a) + (yy - cy) * np.cos(a); q = np.hypot(X, Y / .24); ang = fbm(w, h, 6, 156, 4)
    band = np.clip((q - 205) / 5, 0, 1) * np.clip((338 - q) / 12, 0, 1) * (.45 + .55 * np.sin(q * .33) ** 2) * (1 - .85 * np.exp(-((q - 276) / 6) ** 2)) * (.7 + .6 * ang); front = (Y > 0) | (np.hypot(xx - cx, yy - cy) > 150); shadow = 1 - .82 * np.clip((X + 10) / 60, 0, 1) * (np.abs(Y) < 200) * (Y < 0); img = over(img, np.array((190, 222, 240)) * (.86 * shadow)[..., None], np.clip(band * front * .8, 0, 1))
    for _ in range(300):
        x, y, m = r.integers(8, w - 8), r.integers(8, h - 8), r.random() ** 5; img[y, x] += np.array((190, 230, 255)) * (.3 + m)
        if m > .5:
            for k in range(1, 6): img[y, x - k] += 150 * (1 - k / 6) * m; img[y, x + k] += 150 * (1 - k / 6) * m; img[y - k, x] += 150 * (1 - k / 6) * m; img[y + k, x] += 150 * (1 - k / 6) * m
    return img
SKIES = {'sky-home': (11, (28, 52, 110), (70, 36, 84), (700, 330, 300, (120, 160, 215))), 'sky-war': (23, (120, 38, 26), (52, 40, 96), (40, 1240, 460, (225, 120, 70))),
         'sky-tribunal': (37, (74, 26, 58), (40, 30, 92), (-400, -400, 60, (0, 0, 0)), broken), 'sky-dust': (52, (96, 58, 26), (70, 36, 26), (-400, -400, 60, (0, 0, 0)), dusty), 'sky-frost': (68, (22, 74, 104), (36, 52, 112), (175, 300, 150, (196, 222, 236)), frosty)}
def rolling(noise, h, i, n, up): return np.clip((np.roll(noise, (-1 if up else 1) * int(2 * h * i / n), 0)[:h] - .28) / .44, 0, 1)
def looped(w, h, cells, seed, oct): f = fbm(w, h, cells, seed, oct); return np.concatenate([f, f[::-1]])
def stack(front, a, back, b): k = np.clip(a + b * (1 - a), 1e-4, 1); return (front * a[..., None] + back * (b * (1 - a))[..., None]) / k[..., None], k
def side_fade(x, w): return np.clip(np.minimum(x, w - 1 - x) / 10, 0, 1)
def trail(n=8, w=96, h=256):
    """What a missile leaves behind it: a white-hot spike that turns to rolling smoke. Lies like flame does, with the nozzle at the top."""
    fine, soft = looped(w, h, 4, 70, 4), looped(w, h, 3, 73, 2); curl = fbm(w, h, 2, 71, 3); y, x = np.mgrid[0:h, 0:w]; v = y / h; sheet = Image.new('RGBA', (w * n, h))
    for i in range(n):
        f, g = rolling(fine, h, i, n, False), rolling(soft, h, i, n, False); u = (x - w / 2) / (w / 2) + (curl - .5) * v * .5 + (g - .5) * v * .35
        core = np.clip(1 - np.abs(u) / (.05 + .24 * np.sin(np.pi * np.clip(v * 2.3 + .16, 0, 1)) ** .8), 0, 1) ** 1.1 * np.clip((.44 - v) * 4.5, 0, 1); hot = ramp(np.clip(.42 + core * .75 - v * .5 + (f - .5) * .4 * v, 0, 1), FIRE)
        puffs = np.clip(1 - np.abs(u) / (.12 + .66 * v ** .7), 0, 1); smoke = np.clip(puffs * 1.7 + (f - .5) * .7 + (g - .5) * .6 - .12, 0, 1) * np.clip((v - .06) * 6, 0, 1) * np.clip((1 - v) * 1.6, 0, 1) ** 1.3 * .75
        shade = np.clip(.78 + .3 * (f - .4) + .35 * (g - .4) - .42 * u, .35, 1.25); warm = np.exp(-(v / .32) ** 2)[..., None]; col, a = stack(hot, np.clip(core * 2.4, 0, 1), np.array((178, 170, 165)) * shade[..., None] * (1 - .55 * warm) + np.array((255, 122, 44)) * warm * .7, smoke)
        sheet.paste(Image.fromarray(np.dstack([col, a * np.clip(y / 3, 0, 1) * side_fade(x, w) * 255]).clip(0, 255).astype('uint8')), (i * w, 0))
    sheet.save(f'{out_dir()}/trail.png')
def fire(n=8, w=128, h=160):
    """A building alight: tongues that climb and tear off, and soot above. Stands on its bottom edge. The last frame runs into the first."""
    fine, soft = looped(w, h, 5, 80, 4), looped(w, h, 3, 81, 3); y, x = np.mgrid[0:h, 0:w]; v = 1 - y / h; sheet = Image.new('RGBA', (w * n, h)); tongues = ((-.46, .4, .2), (-.2, .64, .25), (.14, .76, .24), (.44, .5, .2), (0, .42, .5))
    for i in range(n):
        p = 2 * np.pi * i / n; f, g = rolling(fine, h, i, n, True), rolling(soft, h, i, n, True); u = (x - w / 2) / (w / 2) + (g - .5) * v * .34 + (f - .5) * .16 * v; body = np.zeros((h, w))
        for k, (c, top, wide) in enumerate(tongues):
            t = top * (1 + .15 * np.sin(p + k * 1.9)) + (f - .5) * .12; lift = .05 + .22 * (c * 1.3) ** 2; at = np.clip((v - lift) / np.maximum(t - lift, .05), 0, 1); body = np.maximum(body, np.clip(1 - np.abs(u - c * (1 - v * .45)) / (wide * np.sin(np.pi * np.clip(at * .86 + .14, 0, 1)) ** .75 + .015), 0, 1) * (at < 1))
        base = np.clip((v - .03 - .16 * u ** 2) * 11, 0, 1); body = body * base; heat = np.clip(.42 + body * .62 - v * .34 + (f - .5) * .34, 0, .97); a = np.clip(body * 2.6, 0, 1) ** 1.3
        cone = np.clip(1 - np.abs(u) / (.34 + .5 * v), 0, 1); soot = np.clip(cone * 1.5 + (f - .55) * .9 + (g - .5) * .7 - .1, 0, 1) * np.clip((v - .32) * 3, 0, 1) * np.clip((1 - v) * 3.2, 0, 1) * .55; dark = np.array((66, 56, 54)) * np.clip(.8 + .5 * (g - .4) - .4 * u, .3, 1.3)[..., None] + np.array((130, 52, 16)) * np.clip(.75 - v, 0, 1)[..., None]
        col, k = stack(ramp(heat, FIRE), a, dark, soot)
        for q in range(6): life = (i / n + q * .37) % 1; sx, sy = w / 2 + (q - 2.5) * 15 + 9 * np.sin(p + q), h * (.75 - .68 * life); s = np.exp(-(((x - sx) ** 2 + (y - sy) ** 2) / 3)) * (1 - life); col, k = stack(np.ones((h, w, 3)) * np.array((255, 206, 120)), s, col, k)
        sheet.paste(Image.fromarray(np.dstack([col, k * side_fade(x, w) * 255]).clip(0, 255).astype('uint8')), (i * w, 0))
    sheet.save(f'{out_dir()}/fire.png')
def out_dir(): return sys.argv[1]
def metal(w=780, h=520):
    """Brushed gunmetal for the console."""
    r = np.random.default_rng(5); streak = np.repeat(r.random((h, 14)), w // 14 + 1, 1)[:, :w]; k = np.ones(90) / 90; streak = np.apply_along_axis(lambda v: np.convolve(v, k, 'same'), 1, streak + r.random((h, w)) * 1.3); streak = (streak - streak.mean()) / streak.std(); stain = fbm(w, h, 4, 77, 6) - .5; fine = r.normal(size=(h, w))
    v = 116 + streak * 5.5 + stain * 58 + fine * 2.2; scr = np.zeros((h, w))
    for _ in range(46): x, y, n, a = r.integers(w), r.integers(h), r.integers(12, 90), r.normal() * .5; q = np.arange(n); yy = np.clip((y + q * np.sin(a)).astype(int), 0, h - 1); xx = np.clip((x + q * np.cos(a)).astype(int), 0, w - 1); scr[yy, xx] = r.uniform(12, 44)
    v += scr; Image.fromarray(np.dstack([v * .97, v, v * 1.05]).clip(0, 255).astype('uint8')).save(f'{out}/metal.jpg', quality=90)
def run(name): return sky(name, *SKIES[name][:4], after=SKIES[name][4] if len(SKIES[name]) > 4 else None) if name in SKIES else globals()[name]()
for job in sys.argv[2:] or ('boom', 'smoke', 'flame', 'trail', 'fire', 'metal', *SKIES): run(job)
