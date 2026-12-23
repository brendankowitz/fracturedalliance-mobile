"""Fire and sky from layered noise. Usage: fx.py <out dir> [one effect]"""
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
        alpha = np.clip(body * 2.4, 0, 1) * np.clip((1 - v) * 2.2 + (f - .8) * 1.5 * v ** .7, 0, 1) * np.clip((1 - v) * 6, 0, 1) * np.clip(y / 6, 0, 1)
        col = ramp(heat, FIRE); col = col + np.exp(-((v - .02) / .1) ** 2)[..., None] * body[..., None] * np.array((40, 90, 200))
        sheet.paste(Image.fromarray(np.dstack([col, alpha * 255]).clip(0, 255).astype('uint8')), (i * w, 0))
    sheet.save(f'{out}/flame.png')
def smoke(s=96): yy, xx = (np.mgrid[0:s, 0:s] - s / 2) / (s / 2); f = warp(fbm(s, s, 4, 7, 5), fbm(s, s, 3, 8, 3), fbm(s, s, 3, 9, 3), 26); a = np.clip((1 - np.hypot(xx, yy)) * 1.5 + (f - .5) * 1.5, 0, 1) * .8; v = 120 + 110 * np.clip(f + (-xx - yy) * .22, 0, 1); Image.fromarray(np.dstack([v * 1.02, v * .97, v * .92, a * 255]).clip(0, 255).astype('uint8')).save(f'{out}/smoke.png')
def sky(name, seed, a, b, planet, w=780, h=1688):
    r = np.random.default_rng(seed); n1 = warp(fbm(w, h, 3, seed, 7), fbm(w, h, 2, seed + 1, 5), fbm(w, h, 2, seed + 2, 5), 420); n2 = warp(fbm(w, h, 4, seed + 3, 7), fbm(w, h, 3, seed + 4, 4), fbm(w, h, 3, seed + 5, 4), 300); dust = np.clip((fbm(w, h, 5, seed + 6, 7) - .47) * 3.4, 0, 1)
    img = np.ones((h, w, 3)) * np.array((5, 6, 13.)); k1 = np.clip((n1 - .46) * 3.6, 0, 1) ** 1.5 * (1 - .75 * dust); k2 = np.clip((n2 - .5) * 3.6, 0, 1) ** 1.6 * (1 - .85 * dust); img += k1[..., None] * np.array(a) + k2[..., None] * np.array(b)
    big = img * 0
    for _ in range(1500): x, y, m = r.integers(w), r.integers(h), r.random() ** 7; img[y, x] += (60 + 195 * m) * np.array((1, .95 + .05 * r.random(), .85 + .2 * r.random()))
    yy, xx = np.mgrid[0:h, 0:w]
    for _ in range(26): x, y, m = r.integers(w), r.integers(h), 1.2 + 2 * r.random(); d = np.hypot(xx - x, yy - y); big += (np.exp(-(d / m) ** 2) * 230 + np.exp(-d / (m * 4)) * 34)[..., None] * np.array(((1, .9, .78), (.8, .9, 1))[r.integers(2)])
    img += big; px, py, pr, pc = planet; nx, ny = (xx - px) / pr, (yy - py) / pr; q = nx ** 2 + ny ** 2; nz = np.sqrt(np.clip(1 - q, 0, 1)); lit = np.clip(-nx * .72 - ny * .5 + nz * .28, 0, 1) ** .8; bands = fbm(w, h, 2, seed + 9, 6); st = .5 + .5 * np.sin(ny * 17 + (bands - .5) * 9); surf = (np.array(pc) * (.55 + .4 * st + .5 * (bands - .5))[..., None]) * lit[..., None] + 3; mask = np.clip((1 - np.sqrt(q)) * pr / 2, 0, 1)[..., None]; img = img * (1 - mask) + surf * mask
    rim = np.exp(-np.abs(np.sqrt(q) - 1) * pr / 16) * np.clip(-nx * .8 - ny * .55 + .12, 0, 1); img += rim[..., None] * np.array(pc) * .85; Image.fromarray(img.clip(0, 255).astype('uint8')).save(f'{out}/{name}.jpg', quality=88)
def metal(w=780, h=520):
    """Brushed gunmetal for the console."""
    r = np.random.default_rng(5); streak = np.repeat(r.random((h, 14)), w // 14 + 1, 1)[:, :w]; k = np.ones(90) / 90; streak = np.apply_along_axis(lambda v: np.convolve(v, k, 'same'), 1, streak + r.random((h, w)) * 1.3); streak = (streak - streak.mean()) / streak.std(); stain = fbm(w, h, 4, 77, 6) - .5; fine = r.normal(size=(h, w))
    v = 116 + streak * 5.5 + stain * 58 + fine * 2.2; scr = np.zeros((h, w))
    for _ in range(46): x, y, n, a = r.integers(w), r.integers(h), r.integers(12, 90), r.normal() * .5; q = np.arange(n); yy = np.clip((y + q * np.sin(a)).astype(int), 0, h - 1); xx = np.clip((x + q * np.cos(a)).astype(int), 0, w - 1); scr[yy, xx] = r.uniform(12, 44)
    v += scr; Image.fromarray(np.dstack([v * .97, v, v * 1.05]).clip(0, 255).astype('uint8')).save(f'{out}/metal.jpg', quality=90)
if len(sys.argv) > 2: globals()[sys.argv[2]]()
else: boom(); smoke(); flame(); metal(); sky('sky-home', 11, (28, 52, 110), (70, 36, 84), (700, 330, 300, (120, 160, 215)));  sky('sky-war', 23, (120, 38, 26), (52, 40, 96), (40, 1240, 460, (225, 120, 70)))
