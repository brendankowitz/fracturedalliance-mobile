"""The trailer's look: the game's own models made again in modelling clay. Import this before anything that builds a model.

Skin, rock, cloth and painted plate become coloured clay: matt, soft at the edges, not quite evenly mixed, and with thumbprints in it.
What a model maker would cut from tin or bend from wire stays metal: brass, copper, steel and iron. Lamps stay lamps. Only the trailer does this. The game's art is baked from the same models with its own materials."""
import sys, os, math
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'tools', 'models')); sys.dont_write_bytecode = True
import bpy, forge
from forge import _hex, _mix, _ramp, _noise, _new, _mats
SIZE = 1.0      # How big the set is against the thumb that made it. A face is 1, and a colony is less, because its thumb is as big as a house.

PRINT = .05     # How deep the thumbprints are. None on a face, where they look like a fault.
_grain = []     # The finest grain of the surface, which is all that a hand changes between poses.
def touch(k):
    """Handled again. The grain drifts a very little. Colours, dents and thumbprints stay where they are."""
    for w in _grain: w.default_value = k * .12
_reset = forge.reset
def _fresh(*a, **k): _grain.clear(); return _reset(*a, **k)
forge.reset = _fresh

def clay(color, second=None, shine=.0, glow=None, wax=.12):
    key = ('clay', color, second, shine, glow, wax, SIZE, PRINT)
    if key in _mats: return _mats[key]
    m, t, b = _new('clay'); L = t.links.new; N = t.nodes.new; c = _hex(color); dark = _hex(second) if second else tuple(v * .62 for v in c[:3]) + (1,)
    at = N('ShaderNodeTexCoord').outputs['Object']
    def tex(kind, scale, **k):
        n = N(kind); n.inputs['Scale'].default_value = scale / SIZE; L(at, n.inputs['Vector'])
        for a, v in k.items(): n.inputs[a].default_value = v
        return n
    def math_(op, a, v): n = N('ShaderNodeMath'); n.operation = op; L(a, n.inputs[0]); L(v, n.inputs[1]) if isinstance(v, bpy.types.NodeSocket) else setattr(n.inputs[1], 'default_value', v); return n.outputs[0]
    streaks = tex('ShaderNodeTexNoise', 1.6, Detail=1, Distortion=1.6)      # Two lumps of clay kneaded together, but not for long.
    L(_mix(t, dark, c, _ramp(t, streaks.outputs[0], .3, .56)), b.inputs['Base Color'])
    b.inputs['Roughness'].default_value = .62 - .3 * shine; b.inputs['Specular IOR Level'].default_value = .4; b.inputs['Subsurface Weight'].default_value = wax; b.inputs['Subsurface Radius'].default_value = (.3, .14, .08); b.inputs['Subsurface Scale'].default_value = .25 * SIZE
    if glow: b.inputs['Emission Color'].default_value = _hex(glow[0]); b.inputs['Emission Strength'].default_value = glow[1]
    # Pressed with a thumb: dents, and in some of them the print itself.
    dents = tex('ShaderNodeTexNoise', 3.1, Detail=1); print_ = tex('ShaderNodeTexWave', 13, Distortion=7, Detail=0); print_.wave_type = 'RINGS'; where = tex('ShaderNodeTexNoise', 2.3, Detail=0)
    ridges = math_('MULTIPLY', print_.outputs[1], _ramp(t, where.outputs[0], .54, .66)); height = math_('ADD', math_('MULTIPLY', dents.outputs[0], 2.2), math_('MULTIPLY', ridges, PRINT)); fine = tex('ShaderNodeTexNoise', 26, Detail=1); fine.noise_dimensions = '4D'; _grain.append(fine.inputs['W']); height = math_('ADD', height, math_('MULTIPLY', fine.outputs[0], .09))
    p = N('ShaderNodeBump'); p.inputs['Distance'].default_value = .055 * SIZE; p.inputs['Strength'].default_value = .85; L(height, p.inputs['Height']); L(p.outputs[0], b.inputs['Normal']); _mats[key] = m; return m
def _emits(k): c = k.get('Emission_Color'); return (('#%02x%02x%02x' % tuple(int(255 * (12.92 * v if v < .0031308 else 1.055 * min(1, v) ** (1 / 2.4) - .055)) for v in c[:3])), min(.5, k.get('Emission_Strength', 0))) if c else None
def tin(color, rough=.34):
    """Sheet metal and wire, handled, so that it is a little dull in places."""
    key = ('tin', color, rough)
    if key in _mats: return _mats[key]
    m, t, b = _new('tin'); b.inputs['Base Color'].default_value = _hex(color); b.inputs['Metallic'].default_value = 1; r = _ramp(t, _noise(t, 5 / SIZE, 2), .3, .7); t.links.new(r, b.inputs['Roughness']); r.node.inputs['To Min'].default_value = rough - .1; r.node.inputs['To Max'].default_value = rough + .16
    _mats[key] = m; return m
METAL = {'#c08a35': '#d9a045', '#b4543a': '#c9694a', '#7d8899': '#a4acb8', '#2c313c': '#4a505c'}     # brass, copper, steel, iron
forge.paint = lambda color, metal=.35, rough=.42, wear=1.0, bare='', grime=.75: tin(METAL[color]) if color in METAL and metal >= .5 else clay(color)
forge.plain = lambda color, metal=0, rough=.5, **k: clay(color, shine=1 if rough < .2 else 0, glow=_emits(k))
forge.glass = lambda color, rough=.04, trans=.9: clay(color, shine=1) if color != '#ffffff' else _clear()
def _clear():
    if 'clear' not in _mats:
        m = bpy.data.materials.new('clear'); m.use_nodes = True; t = m.node_tree; o = next(n for n in t.nodes if n.type == 'OUTPUT_MATERIAL'); t.links.new(t.nodes.new('ShaderNodeBsdfTransparent').outputs[0], o.inputs[0]); _mats['clear'] = m
    return _mats['clear']
_finish = forge.finish
def _soft(o, mat, bevel=.012, sharp=32): return _finish(o, mat, bevel * 2.4 if bevel else 0, sharp)   # Nothing made by hand has a sharp edge.
forge.finish = _soft
import rock
rock.stone = lambda tint='#94887c', dark='#4c433f', lit='', cracks=1.6: clay(tint, dark)
import lands, faces
lands.stoneware = lambda: clay('#cfc4ac', '#8f8472')
def _between(a, b): return '#' + ''.join('%02x' % ((int(a[i:i + 2], 16) * 3 + int(b[i:i + 2], 16) * 2) // 5) for i in (1, 3, 5))
faces.hide = lambda color, dark, *a: clay(color, _between(color, dark), wax=.2)      # A face is to be read, so its streaks are faint.
