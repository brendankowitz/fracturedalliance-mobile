/* Cuts the trailer. Usage: node promo/trailer/edit/cut.mjs <media dir> <out.mp4> [more flags for `remotion render`]
   The media dir holds poses/ (puppets.py, which wants the sound first: POSES=0 makes only that), film/ (FILM=<dir> npm run screenshots),
   and voices/, music/ and sfx/, which cannot be made again.
   SCORE=score-suspense gives it other music: whatever that file has takes the place of the same part of mix.json. */
import { execFileSync, spawnSync } from 'node:child_process';
import { copyFileSync, cpSync, existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const H = dirname(fileURLToPath(import.meta.url)), R = resolve(H, '../../..'), [media, out, ...flags] = process.argv.slice(2);
if (out === undefined) { console.error('usage: cut.mjs <media dir> <out.mp4> [remotion flags]'); process.exit(2); }
const M = resolve(media), P = M + '/cut', mix = { ...JSON.parse(readFileSync(H + '/mix.json', 'utf8')), ...(process.env.SCORE ? JSON.parse(readFileSync(`${H}/${process.env.SCORE}.json`, 'utf8')) : {}) };
for (const d of ['', '/film', '/audio', '/art', '/poses']) mkdirSync(P + d, { recursive: true });
const ff = (...a) => execFileSync('ffmpeg', ['-v', 'error', '-y', ...a]);
const fresh = (to, from) => existsSync(to) && statSync(to).mtimeMs > Math.max(statSync(from).mtimeMs, statSync(H + '/mix.json').mtimeMs);
const length = (f) => Number(execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', f]));

for (const f of readdirSync(R + '/design/art').filter((n) => n.startsWith('sky-'))) copyFileSync(`${R}/design/art/${f}`, `${P}/art/${f}`);
for (const w of [500, 700]) copyFileSync(`${R}/node_modules/@fontsource/chakra-petch/files/chakra-petch-latin-${w}-normal.woff2`, `${P}/art/${w}.woff2`);
// Play. The last frame is held, so that a shot can be longer than what was filmed.
if (process.env.POSES !== '0') for (const n of readdirSync(M + '/film').filter((n) => existsSync(`${M}/film/${n}/0000.jpg`))) {
  const first = `${M}/film/${n}/0000.jpg`;
  if (!fresh(`${P}/film/${n}.mp4`, first)) ff('-framerate', '30', '-i', `${M}/film/${n}/%04d.jpg`, '-vf', 'tpad=stop_mode=clone:stop_duration=6', '-c:v', 'libx264', '-crf', '14', '-g', '15', '-pix_fmt', 'yuv420p', `${P}/film/${n}.mp4`);
  ff('-i', first, '-vf', 'crop=780:440:0:330,scale=320:-1,gblur=sigma=10,eq=brightness=-0.12', '-frames:v', '1', `${P}/film/${n}-back.jpg`);
}
// Voices, all as loud as each other, and with the silence before them taken off.
// `lift` is [from, to, dB], for words that were said too softly to be heard.
// A voice with `line` comes down a bad line, a little lower, so that nobody can say whose it is. "known" is the same line, for a voice that is to be recognised.
const LOWER = 'aresample=48000,asetrate=48000*0.95,aresample=48000,atempo=1.0526,', LINE = 'highpass=f=380:p=2,lowpass=f=3300:p=2,lowpass=f=3300:p=2,acompressor=threshold=-24dB:ratio=5:attack=4:release=80:makeup=3,volume=5dB,asoftclip=type=tanh,equalizer=f=2000:t=q:w=1:g=4,';
const spoken = {};
for (const { file, skip, lift, line } of mix.voices) {
  const from = `${M}/voices/${file}.mp3`, to = `${P}/audio/${file}.wav`;
  if (!fresh(to, from)) ff('-i', from, '-af', `${skip ? `aselect='not(between(t,${skip[0]},${skip[1]}))',asetpts=N/SR/TB,` : ''}${lift ? `volume=${lift[2]}dB:enable='between(t,${lift[0]},${lift[1]})',` : ''}silenceremove=start_periods=1:start_threshold=-45dB,${line === true ? LOWER : ''}${line ? LINE : ''}loudnorm=I=-16:TP=-1.5:LRA=11`, '-ar', '48000', '-ac', '2', to);
  spoken[file] = length(to);
}
for (const file of new Set(mix.music.map((c) => c.file))) ff('-i', `${M}/music/${file}.wav`, '-ar', '48000', '-ac', '2', `${P}/audio/${file}.wav`);
// Sounds come at very different levels. Each is brought up to the same peak, so that a gain in mix.json means the same for all of them.
for (const file of new Set(mix.sounds.map((c) => c.file))) {
  const from = `${M}/sfx/${file}.mp3`, peak = Number(/max_volume: ([-\d.]+)/.exec(spawnSync('ffmpeg', ['-hide_banner', '-i', from, '-af', 'volumedetect', '-f', 'null', '-'], { encoding: 'utf8' }).stderr)[1]);
  const even = mix.sounds.some((c) => c.file === file && c.even) ? 'dynaudnorm=f=250:g=15:m=40,volume=-6dB' : `volume=${-2 - peak}dB`;
  ff('-i', from, '-af', even, '-ar', '48000', '-ac', '2', `${P}/audio/${file}.wav`);
}
if (process.env.POSES === '0') process.exit(0);
for (const scene of readdirSync(M + '/poses')) cpSync(`${M}/poses/${scene}`, `${P}/poses/${scene}`, { recursive: true, preserveTimestamps: true, filter: (from) => !/\/\.[^/]*$|ttf$/.test(from) });
const poses = Object.fromEntries(readdirSync(P + '/poses').map((s) => [s, readdirSync(`${P}/poses/${s}`).filter((f) => /^\d+\.webp$/.test(f)).map((f) => parseInt(f, 10)).sort((a, b) => a - b)]));
writeFileSync(P + '/props.json', JSON.stringify({ shots: JSON.parse(readFileSync(H + '/../shots.json', 'utf8')).filter((s) => s.n), mix, spoken, poses }));

const { status } = spawnSync('npx', ['remotion', 'render', 'index.jsx', 'trailer', resolve(out), `--props=${P}/props.json`, `--public-dir=${P}`, ...flags], { cwd: H, stdio: 'inherit' });
process.exit(status ?? 1);
