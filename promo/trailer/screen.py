"""The video call: a small screen in a thick old case. Trial pictures of the three calls: 0 the SOS, 1 Odo, 2 the control room, 3 the end, 4 the news about Odo.

Usage: screen.py <media dir> screen [--at=0,1,2,3]     Writes <media dir>/poses/screen, as puppets.py does."""
import opening as O
from opening import *
from PIL import Image, ImageDraw, ImageFont, ImageFilter, ImageChops
TALL, WIDE = 800, 1280; CYAN = '#7fe8ff'

def face(size): return ImageFont.truetype(FONT, size)
def rgb(c): return tuple(int(c[i:i + 2], 16) for i in (1, 3, 5))
def glowing(im, much=.8): return ImageChops.add(im, im.filter(ImageFilter.GaussianBlur(16)).point(lambda v: int(v * much)))
def lines(im, seed=0, hurt=0):
    """What a bad signal does to a picture: rows, grain, and a band or two that slip sideways."""
    a = np.asarray(im).astype(float); r = np.random.default_rng(seed); a *= np.where(np.arange(TALL) % 6 < 2, .72, 1.)[:, None, None]; a += r.normal(0, 7, (TALL, WIDE, 1))
    for _ in range(hurt): y, h, d = int(r.integers(60, TALL - 90)), int(r.integers(12, 46)), int(r.integers(-46, 46)); a[y:y + h] = np.roll(a[y:y + h], d, 1)
    return Image.fromarray(a.clip(0, 255).astype('uint8'))
def ringing(head, what, who, c, beat=1., answer=True):
    im = Image.new('RGB', (WIDE, TALL), tuple(int(v * .07) + 4 for v in rgb(c))); d = ImageDraw.Draw(im); m = WIDE // 2; dim = tuple(int(v * .45) for v in rgb(c))
    for i, r in enumerate((190, 270, 350, 430)): d.ellipse((m - r, 330 - r, m + r, 330 + r), outline=tuple(int(v * beat * (.55 - i * .12)) for v in rgb(c)), width=7)
    d.text((m, 330), head, font=face(250), fill=rgb(c), anchor='mm'); d.rectangle((0, 520, WIDE, TALL), fill=tuple(int(v * .07) + 4 for v in rgb(c)))
    d.text((m, 585), what, font=face(92), fill=(255, 244, 230), anchor='mm'); d.text((m, 680), who, font=face(50), fill=dim if not answer else tuple(int(v * .75) for v in rgb(c)), anchor='mm')
    return glowing(im)
def person(pose, c='#ff7a50'):
    """Somebody on the line, out of the poses we already have, in the red light of a boat with no power."""
    p = Image.open(f'{P.MEDIA}/poses/{pose}').convert('RGBA'); w, h = p.size; k = 1.05; cut = p.crop((int(w * .14), 0, int(w * .14) + int(h * 1.6 / k), h)).resize((WIDE, int(WIDE * k / 1.6)))
    back = Image.new('RGB', cut.size, (30, 9, 8)); d = ImageDraw.Draw(back)
    for x in range(-100, WIDE, 210): d.line((x, 0, x + 60, cut.size[1]), fill=(62, 20, 14), width=16)          # The ribs of the hull.
    d.ellipse((950, 60, 1110, 220), fill=(255, 90, 50)); back = back.filter(ImageFilter.GaussianBlur(10)); back.paste(cut, mask=cut.getchannel('A')); im = back.resize((WIDE, back.size[1])).crop((0, 0, WIDE, TALL))
    a = np.asarray(im).astype(float); grey = a.mean(2, keepdims=True); im = Image.fromarray(((a * .6 + grey * .4) * (np.array(rgb(c)) / 255 * .75 + .35)).clip(0, 255).astype('uint8')); d = ImageDraw.Draw(im)
    d.text((50, 40), 'SOS', font=face(74), fill=rgb('#ff5a3c')); d.text((50, 735), 'SIGNAL WEAK', font=face(44), fill=(255, 220, 190), anchor='lm'); d.text((WIDE - 50, 735), 'AIR 2%', font=face(44), fill=rgb('#ff5a3c'), anchor='rm')
    return im

def news(pose, head, what):
    """A bulletin: a picture without colour, and two lines."""
    p = Image.open(f'{P.MEDIA}/poses/{pose}').convert('RGBA'); w, h = p.size; back = Image.new('RGB', p.size, (120, 124, 128)); back.paste(p, mask=p.getchannel('A')); k = 560 / h
    im = Image.new('RGB', (WIDE, TALL), (14, 20, 26)); im.paste(back.convert('L').convert('RGB').resize((int(w * k), 560)).crop((int(w * k / 2) - 270, 0, int(w * k / 2) + 270, 560)), (WIDE // 2 - 270, 30)); d = ImageDraw.Draw(im); m = WIDE // 2
    d.rectangle((m - 270, 30, m + 270, 590), outline=(200, 206, 210), width=6); d.text((40, 60), 'BELT', font=face(50), fill=rgb(CYAN)); d.text((40, 112), 'NEWS', font=face(50), fill=rgb(CYAN)); d.text((m, 660), head, font=face(92), fill=(255, 244, 230), anchor='mm'); d.text((m, 745), what, font=face(52), fill=rgb('#ff8a70'), anchor='mm')
    return im

class Screen:
    """Faces +x. `at` is the middle of the foot, on the table."""
    def __init__(self, at, turn=0, big=1.):
        shell = clay.clay('#7a3a2a', '#4a2018'); w, h, z = 1.44, .9, .72
        def body():
            box((.2, w + .26, h + .3), (-.02, 0, z - h / 2 - .19), shell, bevel=.07); box((.05, w + .07, h + .07), (.075, 0, z - h / 2 - .035), DARK(), bevel=.02); cyl(.4, .07, (-.1, 0, 0), shell); torus(.4, .018, (-.1, 0, .035), BRONZE())
            for y in (-.2, .2): tube([(-.12, y, .03), (-.13, y, .3)], .04, BRONZE())
            for y in (-1, 1):
                for u in (-1, 1): ball(.03, (.085, y * (w / 2 + .085), z + u * (h / 2 + .085)), BRONZE(), (.5, 1, 1), n=14)
            tube([(-.05, -.6, z + .55), (-.08, -.68, z + .98)], .013, BRONZE()); ball(.045, (-.08, -.68, z + 1.0), lamp(RED, 14))
            for y, c in ((.26, '#5cff9a'), (.5, RED)): cyl(.06, .05, (.075, y, z - h / 2 - .115), lamp(c, 5), rot=(0, math.pi / 2, 0), n=24); torus(.066, .012, (.09, y, z - h / 2 - .115), BRONZE(), (0, math.pi / 2, 0))
            for i in range(5): box((.02, .035, .07), (.085, -.62 + i * .075, z - h / 2 - .15), DARK(), bevel=.004)
        things = new(body); n = 16; m = bpy.data.meshes.new('screen'); bulge = lambda a, b: .1 + .035 * (1 - a * a) * (1 - b * b)
        m.from_pydata([(bulge(i / n * 2 - 1, j / n * 2 - 1), (i / n - .5) * w, z + (j / n - .5) * h) for j in range(n + 1) for i in range(n + 1)], [], [(j * (n + 1) + i, j * (n + 1) + i + 1, (j + 1) * (n + 1) + i + 1, (j + 1) * (n + 1) + i) for j in range(n) for i in range(n)])
        uv = m.uv_layers.new(); [setattr(uv.data[l.index], 'uv', ((l.vertex_index % (n + 1)) / n, (l.vertex_index // (n + 1)) / n)) for l in m.loops]; o = bpy.data.objects.new('screen', m); bpy.context.collection.objects.link(o)
        mat = bpy.data.materials.new('screen'); mat.use_nodes = True; t = mat.node_tree; b = t.nodes['Principled BSDF']; self.tex = t.nodes.new('ShaderNodeTexImage'); t.links.new(self.tex.outputs['Color'], b.inputs['Emission Color']); b.inputs['Base Color'].default_value = (.01, .01, .012, 1); b.inputs['Roughness'].default_value = .12; self.on = b.inputs['Emission Strength']; self.on.default_value = 1.5; m.materials.append(mat)
        self.rig = Rig(things + [o], (0, 0, 0)); self.rig.set(at, (0, 0, turn), big)
    def show(self, im, name):
        f = f'{P.MEDIA}/poses/screen/.{name}.png'; im.save(f); self.tex.image = bpy.data.images.load(f)

def table(): cyl(6, .1, (0, 0, -.2), clay.clay('#8a5a34', '#55341c'), n=64); box((.1, 14, 6), (-3.2, 0, -1), clay.clay('#6a5240', '#3e2e24'))
def trial(shot=35, which=int(os.environ.get('TRIAL', 0))):
    if which in (0, 1, 4):
        table(); s = Screen((0, 0, -.1), .0); once = []
        if which == 4: s.show(lines(news('odo/0010.webp', 'UNCLE ODO', 'BOAT DESTROYED. NO SURVIVORS.'), 6), 'news')
        else: s.show(lines(ringing('SOS', 'INCOMING CALL', 'OLD RESCUE CHANNEL', '#ff5a3c'), 1), 'sos') if which == 0 else s.show(lines(person('odo/0030.webp'), 3, 5), 'odo')
        def pose(n):
            cam((3.7, .75, 1.0), (0, 0, .62), 44, .35, dof=3.7, f=4)
            if not once: once.append(1); night(.18); glow((1.4, -1.9, 1.7), '#ffb878', 45, .4); glow((.8, 0, .7), '#bfe4ff' if which == 4 else '#ff5a3c', 9, .4)
        return pose
    if which == 2:
        it = Room('STABILITY CRITICAL'); s = Screen((.1, 1.45, -.1), .25, .8); s.show(lines(ringing('CALLING', 'ENGINE DESK', 'NO ANSWER', AMBER, .8), 2, 2), 'calling'); once = []
        def pose(n):
            it(n, .9, 1); it.plan(1, 1); cam((3.5, 1.5, .8), (-.3, 1.2, .55), 34, .4, roll=-.05, dof=3.4, f=2.6)
            if not once: once.append(1); night(.08); glow((1.3, 2.9, 1.3), '#ffb070', 14, .3)
        return pose
    skin = clay.clay('#b98468', '#8a5a44'); coat = clay.clay('#26304a', '#121828'); m = O.Mouth(skin, clay.clay('#a45a50', '#7a3e38'), clay.clay('#160606', '#080303')); once = []
    cyl(.46, 1.3, (-.2, 0, -2.0), skin, n=48); [ball(.21, (-.02, q * .79, .2), skin, (.75, .32, 1.1), n=32) for q in (-1, 1)]
    lathe([(.47, .1), (.56, .12), (.62, 0), (.95, -.22), (1.6, -.42), (1.6, -.6), (.6, -.4)], (-.2, 0, -1.36), coat, 64); torus(.565, .022, (-.2, 0, -1.235), BRONZE())
    def pose(n):
        m(1., 0)
        cam((4.7, -.3, -.42), (0, -.12, -.5), 46, .35)
        if not once: once.append(1); night(.03); glow((2.3, .5, -1.5), '#ff5a3c', 95, .6); glow((-.9, 1.9, .5), '#ff8a4a', 40, .3); glow((3.4, -2.6, .6), '#7aa4e0', 24, .9)
    return pose
P.SCENES = {'screen': (trial, 35, 4, .8)}
if __name__ == '__main__': n = int(os.environ.get('TRIAL', 0)); P.shoot('screen', [n])
