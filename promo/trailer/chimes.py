"""The sounds a call makes, worked out rather than recorded: alert (somebody is calling), answer (the line opens: hiss, and room), close, and crackle (a very bad line). Usage: chimes.py <media dir>"""
import subprocess, sys, wave, numpy as np
R = 48000; rnd = np.random.default_rng(4)
def note(f, s, soft=.012, fall=9.): t = np.arange(int(R * s)) / R; return (np.sin(2 * np.pi * f * t) + .35 * np.sin(4 * np.pi * f * t) + .12 * np.sin(6 * np.pi * f * t + 1)) * np.minimum(1, t / soft) * np.exp(-t * fall)
def lay(long, notes):
    x = np.zeros(int(R * long))
    for at, y in notes: a = int(R * at); y = y[:len(x) - a]; x[a:a + len(y)] += y
    return x
def hiss(s): n = np.convolve(rnd.normal(0, 1, int(R * s)), np.ones(9) / 9, 'same'); t = np.arange(len(n)) / R; return n * np.minimum(1, t / .05) * (.75 + .25 * np.sin(2 * np.pi * 1.3 * t))
ALERT = lay(6, [(b + k * .19, note(f, .5, fall=8)) for b in (0, 1.75, 3.5, 5.25) for k, f in enumerate((622, 932, 622, 932))])
ANSWER = lay(4, [(0, note(622, .3)), (.09, note(1244, .5)), (.12, .09 * hiss(3.8))]); CLOSE = lay(.6, [(0, note(932, .3)), (.1, note(466, .5))])
def crackle(s):
    """Hiss, pops, and a burst each time the picture on the glass is lost: poses 11 and 12 of every 17, as in screen.py."""
    n = hiss(s); t = np.arange(len(n)) / R; n *= .5 + .5 * np.repeat(rnd.random(int(s * 14) + 1), R // 14 + 1)[:len(n)]; n /= abs(n).max(); lost = (t * 12 % 17 >= 11) & (t * 12 % 17 < 13); x = n * np.where(lost, .75, .22)
    for at in rnd.integers(0, len(x) - 900, int(s * 26)): k = int(rnd.integers(60, 800)); x[at:at + k] += rnd.normal(0, 1, k) * np.exp(-np.arange(k) / (k / 5)) * rnd.uniform(.1, .5)
    return np.clip(x, -1, 1)
for name, x in (('crackle', crackle(6)), ('alert', ALERT), ('answer', ANSWER), ('close', CLOSE)):
    f = f'{sys.argv[1]}/sfx/{name}'; w = wave.open(f + '.wav', 'wb'); w.setnchannels(1); w.setsampwidth(2); w.setframerate(R); w.writeframes((x / abs(x).max() * 26000).astype('<i2').tobytes()); w.close(); subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', f + '.wav', '-b:a', '192k', f + '.mp3'], check=True); subprocess.run(['rm', f + '.wav'])
