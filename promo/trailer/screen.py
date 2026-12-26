"""The calls. Everybody in the belt has the same thing for them: a pane of glass on a brass foot. Stop motion like puppets.py, which this uses.

    room     the control room of the great move, before anybody calls
    nobody   the engine desk calls, on the last night, and gets no answer
    news     what the belt is told about Odo
    sos      Odo calls, and we answer
    again    the end: another call
    end      whoever answers it

Usage: screen.py <media dir> <scene> ... [--at 0,12,24]     Writes <media dir>/poses/<scene>, as puppets.py does. sos and news are made from the poses of odo, so make those first."""
import opening as O
from opening import *
from PIL import Image, ImageDraw, ImageFont, ImageFilter, ImageChops
TALL, WIDE = 800, 1280; SOS, CYAN, GREEN, WHITE = '#ff5a3c', '#7fe8ff', '#4dffa0', (255, 244, 230); ANSWER, IGNORE = (1010, 700), (270, 700)

# ---------------------------------------------------------------- what is on the glass
def face(size): return ImageFont.truetype(FONT, size)
def rgb(c, k=1.): return tuple(int(int(c[i:i + 2], 16) * k) for i in (1, 3, 5))
def glowing(im, much=.8): return ImageChops.add(im, im.filter(ImageFilter.GaussianBlur(14)).point(lambda v: int(v * much)))
def lines(im, seed=0, hurt=0):
    """What a bad signal does to a picture: rows, grain, and a band or two that slip sideways."""
    a = np.asarray(im).astype(float); r = np.random.default_rng(seed); a *= np.where(np.arange(TALL) % 6 < 2, .75, 1.)[:, None, None]; a += r.normal(0, 6, (TALL, WIDE, 1)) * (a.mean(2, keepdims=True) > 24)
    for _ in range(hurt): y, h, d = int(r.integers(60, TALL - 90)), int(r.integers(12, 46)), int(r.integers(-46, 46)); a[y:y + h] = np.roll(a[y:y + h], d, 1)
    return Image.fromarray(a.clip(0, 255).astype('uint8'))
def ringing(head, what, who, c, beat=0., buttons=False):
    """beat: from 0 to 1, how far the rings have got."""
    im = Image.new('RGB', (WIDE, TALL)); d = ImageDraw.Draw(im); m = WIDE // 2; mid = 270
    for i in range(4): r = 170 + 75 * (i + beat); d.ellipse((m - r, mid - r, m + r, mid + r), outline=rgb(c, max(0, .8 - .2 * (i + beat))), width=7)
    d.rectangle((0, 440, WIDE, TALL), fill=(0, 0, 0)); d.text((m, mid), head, font=face(230), fill=rgb(c), anchor='mm'); d.text((m, 500), what, font=face(88), fill=WHITE, anchor='mm'); who and d.text((m, 590), who, font=face(50), fill=rgb(c, .85), anchor='mm')
    if buttons:
        for (x, y), t, k in ((IGNORE, 'IGNORE', RED), (ANSWER, 'ANSWER', GREEN)): d.rounded_rectangle((x - 180, y - 55, x + 180, y + 55), 55, outline=rgb(k), width=6, fill=rgb(k, .22)); d.text((x, y), t, font=face(54), fill=WHITE, anchor='mm')
    return glowing(im)
def cut_out(pose): return Image.open(f'{P.MEDIA}/poses/{pose}').convert('RGBA')
def person(pose, sway=(0, 0), c='#ff7a50'):
    """Somebody on the line, in the red light of a boat with no power."""
    p = cut_out(pose); w, h = p.size; cut = p.crop((int(w * .19), 0, int(w * .19) + int(h * 1.52), h)).resize((WIDE, int(WIDE / 1.52))); back = Image.new('RGB', cut.size, (30, 9, 8)); d = ImageDraw.Draw(back)
    for x in range(-100, WIDE, 210): d.line((x, 0, x + 60, cut.size[1]), fill=(62, 20, 14), width=16)          # The ribs of the hull.
    d.ellipse((1010, 90, 1150, 230), fill=(255, 90, 50)); back = back.filter(ImageFilter.GaussianBlur(10)); back.paste(cut, sway, cut.getchannel('A')); a = np.asarray(back.crop((0, 0, WIDE, TALL))).astype(float); grey = a.mean(2, keepdims=True)
    im = Image.fromarray(((a * .6 + grey * .4) * (np.array(rgb(c)) / 255 * .75 + .35)).clip(0, 255).astype('uint8')); d = ImageDraw.Draw(im); d.text((60, 45), 'SOS', font=face(74), fill=rgb(SOS)); d.text((60, 730), 'SIGNAL WEAK', font=face(44), fill=(255, 220, 190), anchor='lm'); d.text((WIDE - 60, 730), 'AIR 2%', font=face(44), fill=rgb(SOS), anchor='rm'); return im
def bulletin(pose, head, what):
    """A picture without colour, and two lines."""
    p = cut_out(pose); w, h = p.size; back = Image.new('RGB', p.size, (120, 124, 128)); back.paste(p, mask=p.getchannel('A')); k = 540 / h; m = WIDE // 2
    im = Image.new('RGB', (WIDE, TALL), (10, 16, 22)); im.paste(back.convert('L').convert('RGB').resize((int(w * k), 540)).crop((int(w * k / 2) - 270, 0, int(w * k / 2) + 270, 540)), (m - 270, 40)); d = ImageDraw.Draw(im); d.rectangle((m - 270, 40, m + 270, 580), outline=(200, 206, 210), width=6)
    d.text((60, 50), 'BELT', font=face(56), fill=rgb(CYAN)); d.text((60, 108), 'NEWS', font=face(56), fill=rgb(CYAN)); d.text((m, 645), head, font=face(88), fill=WHITE, anchor='mm'); d.text((m, 730), what, font=face(50), fill=rgb('#ff8a70'), anchor='mm'); return im

def nobody_knows(n, loud, worse):
    """Whoever is calling: a head and shoulders, dark against the snow of a very bad line. It must not be possible to say who it is, or of which people."""
    r = np.random.default_rng(n); h, w = TALL // 5, WIDE // 5; snow = r.random((h, w)); y, x = np.mgrid[0:h, 0:w]; mx = w / 2 + 3 * math.sin(n / 5) + jog('nx', n, 2); my = h * .5 + jog('ny', n, 1.5) - 4 * loud
    head = ((x - mx) / 27) ** 2 + ((y - my) / 33) ** 2; neck = np.where(y > my, ((x - mx) / 17) ** 2, 9); body = ((x - mx) / 74) ** 2 + ((y - h * 1.12) / 58) ** 2; edge = np.clip(1.35 - np.minimum(np.minimum(head, neck), body), 0, .7) / .7        # A soft edge, so that there is no outline to read.
    a = (.34 + .5 * snow) * (1 - .92 * edge) + .1 * snow; a *= .8 + .2 * np.sin(y / 5 + n * 1.7); a = np.where(r.random((h, 1)) < .03 + .06 * worse, r.random((h, w)), a); a = np.asarray(Image.fromarray((a.clip(0, 1) * 255).astype('uint8')).resize((WIDE, TALL), Image.BILINEAR)).astype(float) / 255
    im = Image.fromarray((a[..., None] * np.array(rgb(AMBER))).clip(0, 255).astype('uint8'))
    if n % 17 in (11, 12): im = Image.fromarray((np.repeat(np.repeat(r.random((h, w)), 5, 0), 5, 1)[..., None] * np.array(rgb(AMBER, .8))).astype('uint8'))         # For a moment there is nothing but snow.
    d = ImageDraw.Draw(im); d.rectangle((0, 0, WIDE, 150), fill=(16, 11, 4)); d.text((60, 76), 'LINE OPEN', font=face(84), fill=rgb(AMBER), anchor='lm'); d.text((WIDE - 60, 76), 'ENGINE DESK', font=face(62), fill=WHITE, anchor='rm')
    return im

# ---------------------------------------------------------------- the thing itself
W_, H_, FOOT = 1.6, 1.0, .14
def on_glass(at): return Vector((.03, (at[0] / WIDE - .5) * W_, FOOT + (1 - at[1] / TALL) * H_))
class Glass:
    """Faces +x. `at` is the middle of its foot, on the table."""
    def __init__(self, at, turn=0, big=1.):
        z = FOOT + H_ / 2; r = .09; pts = [(sy * (W_ / 2 - r) + r * math.cos(a), sz * (H_ / 2 - r) + r * math.sin(a)) for sy, sz, a0 in ((1, 1, 0), (-1, 1, 1), (-1, -1, 2), (1, -1, 3)) for a in (a0 * math.pi / 2 + i * math.pi / 12 for i in range(7))]; self.pts = pts
        def body():
            box((.24, .95, .06), (0, 0, 0), BRONZE(), bevel=.025); box((.12, .8, .1), (0, 0, .05), DARK(), bevel=.02); [ball(.018, (.115, y, .035), lamp(CYAN, 5), n=10) for y in (-.08, 0, .08)]
            prism(pts, .03, (-.02, 0, z), forge.glass('#cfeaf2', .03, 1.0), (math.pi / 2, 0, math.pi / 2), .006)
        things = new(body); edge = new(tube, [(.0, y, z + q) for y, q in pts + pts[:1]], .009, lamp(CYAN, 3)); self.edge = edge[0].data.materials[0] = lamp(CYAN, 3).copy(); self.edge = self.edge.node_tree.nodes['Principled BSDF'].inputs
        m = bpy.data.meshes.new('pane'); m.from_pydata([(.016, y, z + q) for y, q in pts], [], [tuple(range(len(pts)))]); uv = m.uv_layers.new()
        for l in m.loops: y, q = pts[l.vertex_index]; uv.data[l.index].uv = (y / W_ + .5, q / H_ + .5)
        o = bpy.data.objects.new('pane', m); bpy.context.collection.objects.link(o); mat = bpy.data.materials.new('pane'); mat.use_nodes = True; t = mat.node_tree; t.nodes.clear(); out, mix, clear, shine, self.tex = (t.nodes.new(k) for k in ('ShaderNodeOutputMaterial', 'ShaderNodeMixShader', 'ShaderNodeBsdfTransparent', 'ShaderNodeEmission', 'ShaderNodeTexImage'))
        t.links.new(self.tex.outputs['Color'], shine.inputs['Color']); t.links.new(self.tex.outputs['Alpha'], mix.inputs[0]); t.links.new(clear.outputs[0], mix.inputs[1]); t.links.new(shine.outputs[0], mix.inputs[2]); t.links.new(mix.outputs[0], out.inputs[0]); self.on = shine.inputs[1]; self.on.default_value = 1.4; m.materials.append(mat)
        self.light = lit(CYAN, (.7, 0, z), 9, .45); self.rig = Rig(things + edge + [o, self.light[0]], (0, 0, 0)); self.at, self.turn, self.big = Vector(at), turn, big; self.shake(); self.last = None
    def shake(self, go=(0, 0, 0), r=(0, 0, 0)): self.rig.set(tuple(self.at + Vector(go)), (r[0], r[1], self.turn + r[2]), self.big)
    def show(self, im, solid=.12, c=CYAN, power=1.):
        """solid: how much of what is behind the glass the picture hides where it is dark."""
        a = np.asarray(im).astype(float); see = np.clip(a.max(2) / 150, solid, 1); self.count = getattr(self, 'count', 0) + 1; f = f'{P.MEDIA}/poses/.pane{os.getpid()}-{self.count}.png'; Image.fromarray(np.dstack([a, see * 255]).astype('uint8')).save(f)
        if self.last: os.remove(self.last)                                                              # The old file is kept until now: the renderer reads it late. Each has its own name, or the renderer shows the first one for ever.
        self.last = f; old = self.tex.image; self.tex.image = bpy.data.images.load(f); old and bpy.data.images.remove(old); self.tex.id_data.update_tag(); k = tuple(((v / 255) ** 2.2) for v in rgb(c)); self.light[0].data.color = k; self.light[0].data.energy = 9 * power; self.edge['Emission Color'].default_value = (*k, 1); self.edge['Emission Strength'].default_value = 3 * power

def finger():
    """A right hand with one finger out. The tip of the finger is at the origin, and it points along -x."""
    skin = clay.clay('#b98468', '#8a5a44'); coat = clay.clay('#26304a', '#121828')
    def build():
        tube([(.03, 0, 0), (.17, .02, .03), (.33, .06, .0)], .036, skin, True); ball(.037, (.032, 0, 0), skin); ball(.046, (.33, .06, 0), skin)
        for i, (y, z) in enumerate(((.075, -.05), (.1, -.115), (.12, -.17))): tube([(.36, y, z + .02), (.22, y - .01, z + .01), (.2, y, z - .05), (.3, y + .01, z - .07)], .036 - i * .002, skin, True)
        tube([(.42, .03, -.12), (.3, .0, -.1), (.22, .015, -.07)], .036, skin, True); ball(.036, (.22, .015, -.07), skin); ball(1, (.45, .11, -.07), skin, (.17, .09, .13), n=36, rot=(0, .15, .2)); tube([(.5, .13, -.09), (.75, .22, -.17), (1.0, .33, -.27)], .078, skin, True)
        d = Vector((.5, .2, -.2)).normalized(); r = d.to_track_quat('Z', 'Y').to_euler(); lathe([(.1, 0), (.125, .01), (.14, .12), (.2, 1.8)], (.78, .235, -.185), coat, 40, r); torus(.122, .013, (.785, .237, -.187), BRONZE(), r)
    return Rig(new(build), (0, 0, 0))
def table(): cyl(6, .1, (0, 0, -.1), clay.clay('#8a5a34', '#55341c'), n=64); box((.1, 14, 6), (-3.2, 0, -1), clay.clay('#6a5240', '#3e2e24'))
def cue(shot, file): return round((next(c['from'] for c in P.MIX['sounds'] if c['file'] == file and P.STARTS[shot] - 1 <= c['from'] < P.STARTS[shot] + P.LONG[shot] / P.RATE) - P.STARTS[shot]) * P.RATE)
def press(hand, n, at, up):
    """The hand comes, touches the glass at `up`, and goes."""
    tip = on_glass(at); k = key(n, (up - 13, 1.), (up - 3, .12), (up, 0.), (up + 2, 0.), (up + 13, 1.)); hand.set(tuple(tip + Vector((1.1 * k, .75 * k, -.55 * k)))); show(hand.things, up - 13 < n < up + 13)

# ---------------------------------------------------------------- the calls
def room(shot=1):
    """All is well, and the line is open. Then the sign comes on."""
    it = Room('ENGINE 4: OFF COURSE'); g = Glass((.0, 1.5, -.16), .2, 1.); im = Image.new('RGB', (WIDE, TALL)); d = ImageDraw.Draw(im); d.ellipse((WIDE // 2 - 110, 400, WIDE // 2 + 110, 620), outline=rgb(CYAN, .8), width=8); d.text((WIDE // 2, 210), 'LINE OPEN', font=face(170), fill=rgb(CYAN), anchor='mm'); im = glowing(im, .5); once = []; since = 8
    def pose(n):
        on = flash(n, since); it(n, on, key(n, (since, .0), (since + 10, .35), (130, .55))); it.plan(None if n < 40 else 0, 0, on, key(n, (0, 0.), (130, .2))); g.show(lines(im, n // 3), .2, CYAN, .35)
        cam((key(n, (0, 5.7), (131, 3.5)), key(n, (0, 1.6), (131, .5)), key(n, (0, 1.75), (131, 1.85))), (-3.6, key(n, (0, .1), (131, -.05)), key(n, (0, 1.75), (131, 1.95))), 27, .35)
        if not once: once.append(1); night(.08); glow((1.4, 2.5, 2.2), '#ffb070', 30, .5)
    return pose
def nobody(shot=4):
    it = Room('STABILITY CRITICAL'); g = Glass((.2, 1.4, -.12), .2, .9); dust = O.Falling(26, (.1, 1.4, -.1), (.9, 1.3), 1.9); say = heard(shot, who='desk'); once = []
    def pose(n):
        w = key(n, (0, .5), (60, 1.), (71, 1.7)); on = flash(n + 5); it(n, on, 1); it.plan(1, 1); dust(n); k = .016 * w
        g.show(lines(nobody_knows(n, min(1, say(n)), w - .5), n, 1 + int(w * 3)), .8, AMBER); g.shake((jog('x', n, .012 * w), jog('y', n, .014 * w), abs(jog('z', n, .02 * w))), (jog('q', n, .04 * w), jog('p', n, .03 * w), jog('s', n, .03 * w)))
        cam((key(n, (0, 3.5), (71, 2.9)) + jog('a', n, k), 1.7 + jog('b', n, k), .75 + jog('c', n, k)), (-.3, 1.32 + jog('d', n, k), .5 + jog('e', n, k)), 34, .4, roll=-.05 + jog('r', n, .01 * w), dof=3.1, f=2.6)
        if not once: once.append(1); night(.08); glow((1.3, 2.9, 1.3), '#ffb070', 14, .3)
    return pose
def news(shot=33):
    table(); g = Glass((0, 0, 0)); im = bulletin('odo/0010.webp', 'UNCLE ODO', 'BOAT DESTROYED. NO SURVIVORS.'); once = []
    def pose(n):
        b = (.1, .7, .3, 1)[min(3, n)]; g.show(lines(im.point(lambda v: int(v * b)), n // 2, 3 if n < 4 else 0), .8, '#a8dcf0', b)
        cam((3.5 - n * .009, .55 - n * .004, .95), (0, 0, .6), 44, .35, dof=3.4, f=4)
        if not once: once.append(1); night(.16); glow((1.6, -2.1, 1.7), '#ffb878', 40, .4)
    return pose
def sos(shot=35, dark=False):
    table(); g = Glass((0, 0, 0)); hand = finger(); ring = heard(shot, 'alert'); up = cue(shot, 'answer'); once = []; say = None if dark else heard(shot, who='odo'); talk = heard(12, who='odo'); have = sorted(int(f[:4]) for f in os.listdir(f'{P.MEDIA}/poses/odo') if f.endswith('.webp') and f[0] != '.' and 22 <= int(f[:4]) <= 44)
    mouths = [min(have, key=lambda n: (abs(P.mouth(talk(n)) - v), abs(n - 32))) for v in (0, .35, .7, 1.)]
    def pose(n):
        r = 1 if ring(n) > .25 else 0; beat = n % 9 / 9
        if n < up: g.show(lines(ringing('SOS', 'INCOMING CALL', '', SOS, beat, True), n // 2, 1 if n % 7 == 0 else 0), .12, SOS, 1.15 if r else .6)
        elif dark: g.show(lines(ringing('SOS', 'CONNECTED', '', SOS, 0), n // 2, 1), .12, SOS, .8)
        elif n < up + 3: g.show(lines(Image.new('RGB', (WIDE, TALL), (90, 40, 30)), n, 6), .8, SOS, .8)
        else: m = [0, .35, .7, 1.].index(P.mouth(say(n))); g.show(lines(person(f'odo/{mouths[m]:04d}.webp', (int(jog('ox', n // 3, 7)), int(10 + jog('oy', n // 3, 6)))), n, 3 if n < up + 8 else 2 if n % 13 < 2 else 0), .88, SOS, 1.)
        press(hand, n, ANSWER, up); t = 0 if dark else key(n, (up + 6, 0.), (P.LONG[shot], 1.)); cam((3.6 - .75 * t, .6 - .45 * t, .98 - .2 * t), (0, .02, .6), 44, .35, dof=3.5 - .75 * t, f=4)
        if not once: once.append(1); night(.05 if dark else .16); glow((1.6, -2.1, 1.7), '#ffb878', 12 if dark else 45, .4)
    return pose
def again(shot=29): return sos(shot, True)
def end(shot=32):
    """Whoever picked it up. Only ever this much of them: it is the player, so it could be anybody. The light on them is the call."""
    skin = clay.clay('#b98468', '#8a5a44'); coat = clay.clay('#26304a', '#121828'); mouth = O.Mouth(skin, clay.clay('#a45a50', '#7a3e38'), clay.clay('#160606', '#080303')); cyl(.46, 1.3, (-.2, 0, -2.0), skin, n=48); [ball(.21, (-.02, q * .79, .2), skin, (.75, .32, 1.1), n=32) for q in (-1, 1)]
    lathe([(.47, .1), (.56, .12), (.62, 0), (.95, -.22), (1.6, -.42), (1.6, -.6), (.6, -.4)], (-.2, 0, -1.36), coat, 64); torus(.565, .022, (-.2, 0, -1.235), BRONZE())
    red = lit(SOS, (2.3, .5, -1.5), 95, .6); rim = lit('#ff8a4a', (-.9, 1.9, .5), 40, .3); cool = lit('#7aa4e0', (3.4, -2.6, .6), 24, .9); say = heard(shot, who='you'); off = cue(shot, 'close'); once = []
    def pose(n):
        k = key(n, (36, 0.), (54, 1.)); word = min(1, say(n)) if n < off - 3 else 0; mouth(k, 0 if word < .15 else .45 if word < .5 else .9); on = key(n, (0, .15), (34, .3), (54, 1.), (off - 1, 1.), (off + 1, 0.)) * (.8 + .2 * (n // 3 % 2) if n < 50 else 1)
        red[0].data.energy = red[1] * on; rim[0].data.energy = rim[1] * key(n, (0, .3), (54, 1.), (off, 1.), (off + 2, .45)); cool[0].data.energy = cool[1] * key(n, (0, .4), (54, .8)); cam((4.7 - n * .006, -.3, -.55), (0, -.1, -.62), 58, .35)
        if not once: once.append(1); night(.03)
    return pose
P.SCENES = {'room': (room, 1, 0, .8), 'nobody': (nobody, 4, 0, .8), 'news': (news, 33, 0, .8), 'sos': (sos, 35, 0, .8), 'again': (again, 29, 0, .8), 'end': (end, 32, 0, .8)}
if __name__ == '__main__':
    at = next((a[5:] for a in sys.argv if a.startswith('--at=')), None)
    for name in P.ARGS[1:] or P.current(P.SCENES): P.shoot(name, [int(v) for v in at.split(',')] if at else None)
