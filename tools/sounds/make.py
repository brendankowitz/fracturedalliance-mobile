"""Usage: make.py design/sounds/rendered [names]   Renders the sounds of cues.py, each as a small file. pack.py makes the one file of them that the game loads. Numpy and ffmpeg are all it needs.
The same code gives the same sounds, because every one has a seed of its own. They are mp3, the one kind that Safari, Chrome and Firefox all decode.
An mp3 begins with some 25 to 50 ms of silence, which the encoder needs. src/app/audio/sounds.ts skips it, so each sound here begins at once."""
import pathlib, subprocess, sys, zlib
import numpy as np
from cues import SOUNDS
from dsp import RATE, db, high, loudness, low, shape, span

# They go round and round, and have no beginning.
STEADY = ('roar', 'grind')
PEAK = 0.85

def limit(x):
    """Lets nothing over the top, and leaves all that is well below it as it was."""
    knee = 0.6 * PEAK
    over = np.abs(x) > knee
    x = x.copy()
    x[over] = np.sign(x[over]) * (knee + (PEAK - knee) * np.tanh((np.abs(x[over]) - knee) / (PEAK - knee)))
    return x

def render(name, v):
    make, _, level, _ = SOUNDS[name]
    x = high(make(np.random.default_rng(zlib.crc32(f'{name}-{v}'.encode())), v), 38)
    if name not in STEADY:
        # From the first thing that can be heard to the last.
        there = np.flatnonzero(np.abs(x) > np.abs(x).max() * db(-56))
        x = x[max(0, there[0] - 8):there[-1] + 1]
        seconds = len(x) / RATE
        out = min(0.12, seconds * 0.3)
        x = x * np.minimum(1, np.arange(1, len(x) + 1) / 12) * shape(seconds, (0, 1), (seconds - out, 1), (seconds - 0.002, 0))
    # Bending the peaks costs a little loudness, so it is measured again.
    for _ in range(4): x = limit(x * db(level - loudness(x)))
    return x

def files(name): return [name if SOUNDS[name][1] == 1 else f'{name}-{v + 1}' for v in range(SOUNDS[name][1])]

def write(x, path, rate):
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ar', str(RATE), '-ac', '1', '-i', '-', '-c:a', 'libmp3lame', '-b:a', f'{rate}k', '-compression_level', '0',
                    '-map_metadata', '-1', '-id3v2_version', '0', '-fflags', '+bitexact', '-flags:a', '+bitexact', str(path)], input=x.astype('<f4').tobytes(), check=True)

if __name__ == '__main__':
    folder, names = pathlib.Path(sys.argv[1]), sys.argv[2:] or SOUNDS
    folder.mkdir(parents=True, exist_ok=True)
    for name in names:
        for v, file in enumerate(files(name)): write(render(name, v), folder / f'{file}.mp3', SOUNDS[name][3])
    print(f'{sum(f.stat().st_size for f in folder.glob("*.mp3")) / 1000:.0f} kB in {len(list(folder.glob("*.mp3")))} files')
