"""Usage: check.py <folder> <picture folder> [names]   For whoever cannot listen: measures the finished files, and draws each as a spectrogram (needs pillow too)."""
import pathlib, subprocess, sys
import numpy as np
from PIL import Image, ImageDraw
from cues import SOUNDS
from dsp import RATE, heard, loudness, span
from make import STEADY, files

def read(path): return np.frombuffer(subprocess.run(['ffmpeg', '-v', 'error', '-i', str(path), '-f', 'f32le', '-ac', '1', '-ar', str(RATE), '-'], capture_output=True, check=True).stdout, '<f4').astype(float)

def numbers(x):
    """Peak, loudness, ms until it is within 6 dB of its peak on a phone, share of its energy above 300 Hz, and how far below its peak the first and the last ms are."""
    power, f = np.abs(np.fft.rfft(x)) ** 2, np.fft.rfftfreq(len(x), 1 / RATE)
    y = np.abs(heard(x))
    edge = lambda part: 20 * np.log10(max(1e-6, np.abs(part).max() / np.abs(x).max()))
    return np.abs(x).max(), loudness(x), np.argmax(y > y.max() / 2) / RATE * 1000, power[f > 300].sum() / power.sum(), edge(x[:8]), edge(x[-44:])

def picture(x, high=150, step=0.004):
    """Low at the bottom, from 60 Hz to 16 kHz, 70 dB from white to black."""
    size, hop = 2048, span(step)
    y = np.pad(x, (size // 2, size))
    frames = np.stack([y[i:i + size] * np.hanning(size) for i in range(0, len(x), hop)])
    level = 20 * np.log10(np.abs(np.fft.rfft(frames)) / size * 4 + 1e-7)
    rows = np.geomspace(60, 16000, high) / RATE * size
    image = np.stack([np.interp(rows, np.arange(level.shape[1]), frame) for frame in level], 1)[::-1]
    return Image.fromarray(np.uint8(np.clip((image + 85) / 70, 0, 1) * 255))

if __name__ == '__main__':
    folder, to, names = pathlib.Path(sys.argv[1]), pathlib.Path(sys.argv[2]), sys.argv[3:] or list(SOUNDS)
    to.mkdir(parents=True, exist_ok=True)
    sheet, x0, y0, n = Image.new('L', (1500, 1000), 40), 5, 5, 0
    def put():
        global n
        sheet.save(to / f'sheet-{n}.png')
        n += 1
    print('                   s  peak  loud  ms>300Hz  first last')
    for name in names:
        for file in files(name):
            x = read(folder / f'{file}.mp3')
            begins = int(np.argmax(np.abs(x) > 0.002))
            peak, loud, attack, share, first, last = numbers(x[begins:])
            print(f'{file:12s} {len(x[begins:]) / RATE:6.2f} {peak:5.2f} {loud:5.1f} {attack:4.0f} {share:5.2f} {first:6.0f} {last:4.0f}{"  steady" if name in STEADY else ""}')
            shot = picture(x[begins:])
            if x0 + shot.width > 1495: x0, y0 = 5, y0 + 185
            if y0 + 170 > 1000: put(); sheet, x0, y0 = Image.new('L', (1500, 1000), 40), 5, 5
            draw = ImageDraw.Draw(sheet)
            draw.text((x0, y0), file, fill=255)
            sheet.paste(shot, (x0, y0 + 13))
            wave = x[begins:][:shot.width * span(0.004)]
            for i in range(shot.width):
                bit = wave[i * span(0.004):(i + 1) * span(0.004)]
                if len(bit): draw.line((x0 + i, y0 + 172 - 0, x0 + i, y0 + 172 - 9 * float(np.abs(bit).max())), fill=255)
            x0 += max(shot.width, 60) + 6
    put()
