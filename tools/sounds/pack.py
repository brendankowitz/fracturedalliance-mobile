"""Usage: pack.py <folder...>   Puts the sounds of these folders into design/sounds/effects.pack, the one file that the game fetches.
They are called <cue>.mp3, or <cue>-1.mp3, <cue>-2.mp3 and so on where a cue has several takes. Whatever a later folder has of a cue replaces all that an
earlier one had of it. The same files always give the same pack: "AAFX", the length of the index as four bytes, lowest first, the index
{cue: [[offset, bytes], ...]} as JSON, and then every mp3 end to end. Offsets count from the first of them.
Roar and grind have to go round without a seam: see steady() in cues.py, and STEADY in src/app/audio/sounds.ts."""
import json, pathlib, re, struct, sys

MAGIC, OUT = b'AAFX', pathlib.Path(__file__).resolve().parents[2] / 'design/sounds/effects.pack'

def collect(folders):
    takes = {}
    for folder in folders:
        here = {}
        for path in pathlib.Path(folder).glob('*.mp3'):
            cue, n = re.fullmatch(r'([A-Za-z]+)(?:-(\d+))?', path.stem).groups()
            here.setdefault(cue, []).append((int(n or 0), path.read_bytes()))
        if not here: sys.exit(f'There are no sounds in {folder}')
        takes.update({cue: [sound for _, sound in sorted(all_, key=lambda take: take[0])] for cue, all_ in here.items()})
    return dict(sorted(takes.items()))

def pack(takes):
    index, sounds = {}, b''
    for cue, all_ in takes.items():
        for sound in all_:
            index.setdefault(cue, []).append([len(sounds), len(sound)])
            sounds += sound
    head = json.dumps(index, separators=(',', ':')).encode()
    return MAGIC + struct.pack('<I', len(head)) + head + sounds

if __name__ == '__main__':
    if len(sys.argv) < 2: sys.exit(__doc__)
    takes = collect(sys.argv[1:])
    OUT.write_bytes(pack(takes))
    print(f'{OUT.stat().st_size / 1000:.0f} kB, {len(takes)} cues, {sum(map(len, takes.values()))} takes')
