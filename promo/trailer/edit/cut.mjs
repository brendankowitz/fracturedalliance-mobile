/* Cuts the trailer. Usage: node promo/trailer/edit/cut.mjs <media dir> <out.mp4> [more flags for `remotion render`]
   The media dir holds stills/ (build.sh), film/ (FILM=<dir> npm run screenshots), and clips/, voices/, music/ and sfx/, which cannot be made again. */
import { execFileSync, spawnSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const H = dirname(fileURLToPath(import.meta.url)), R = resolve(H, '../../..'), [media, out, ...flags] = process.argv.slice(2);
if (out === undefined) { console.error('usage: cut.mjs <media dir> <out.mp4> [remotion flags]'); process.exit(2); }
const M = resolve(media), P = M + '/cut', mix = JSON.parse(readFileSync(H + '/mix.json', 'utf8'));
for (const d of ['', '/stills', '/film', '/audio', '/art']) mkdirSync(P + d, { recursive: true });
const ff = (...a) => execFileSync('ffmpeg', ['-v', 'error', '-y', ...a]);
const fresh = (to, from) => existsSync(to) && statSync(to).mtimeMs > Math.max(statSync(from).mtimeMs, statSync(H + '/mix.json').mtimeMs);
const length = (f) => Number(execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', f]));

for (const f of readdirSync(R + '/design/art').filter((n) => n.startsWith('sky-'))) copyFileSync(`${R}/design/art/${f}`, `${P}/art/${f}`);
for (const w of [500, 700]) copyFileSync(`${R}/node_modules/@fontsource/chakra-petch/files/chakra-petch-latin-${w}-normal.woff2`, `${P}/art/${w}.woff2`);
// A glow for each still, made once: blurring in the browser on every frame is slow.
for (const f of readdirSync(M + '/stills')) {
  copyFileSync(`${M}/stills/${f}`, `${P}/stills/${f}`);
  const glow = `${P}/stills/${f.replace('.png', '-glow.jpg')}`;
  if (!fresh(glow, `${M}/stills/${f}`)) ff('-i', `${M}/stills/${f}`, '-filter_complex', "color=black:s=1120x630[b];[b][0:v]overlay=shortest=1,eq=brightness=-0.12:contrast=2.2,gblur=sigma=18,scale=560:-1", '-frames:v', '1', glow);
}
// Play. The last frame is held, so that a shot can be longer than what was filmed.
for (const n of readdirSync(M + '/film').filter((n) => existsSync(`${M}/film/${n}/0000.jpg`))) {
  const first = `${M}/film/${n}/0000.jpg`;
  if (!fresh(`${P}/film/${n}.mp4`, first)) ff('-framerate', '30', '-i', `${M}/film/${n}/%04d.jpg`, '-vf', 'tpad=stop_mode=clone:stop_duration=6', '-c:v', 'libx264', '-crf', '14', '-g', '15', '-pix_fmt', 'yuv420p', `${P}/film/${n}.mp4`);
  ff('-i', first, '-vf', 'crop=780:440:0:330,scale=320:-1,gblur=sigma=10,eq=brightness=-0.12', '-frames:v', '1', `${P}/film/${n}-back.jpg`);
}
copyFileSync(M + '/clips/kettle.mp4', P + '/film/kettle.mp4');
// Voices, all as loud as each other, and with the silence before them taken off.
const spoken = {};
for (const { file, skip } of mix.voices) {
  const from = `${M}/voices/${file}.mp3`, to = `${P}/audio/${file}.wav`;
  if (!fresh(to, from)) ff('-i', from, '-af', `${skip ? `aselect='not(between(t,${skip[0]},${skip[1]}))',asetpts=N/SR/TB,` : ''}silenceremove=start_periods=1:start_threshold=-45dB,loudnorm=I=-16:TP=-1.5:LRA=11`, '-ar', '48000', '-ac', '2', to);
  spoken[file] = length(to);
}
for (const file of new Set(mix.music.map((c) => c.file))) ff('-i', `${M}/music/${file}.wav`, '-ar', '48000', '-ac', '2', `${P}/audio/${file}.wav`);
// Sounds come at very different levels. Each is brought up to the same peak, so that a gain in mix.json means the same for all of them.
for (const file of new Set(mix.sounds.map((c) => c.file))) {
  const from = `${M}/sfx/${file}.mp3`, peak = Number(/max_volume: ([-\d.]+)/.exec(spawnSync('ffmpeg', ['-hide_banner', '-i', from, '-af', 'volumedetect', '-f', 'null', '-'], { encoding: 'utf8' }).stderr)[1]);
  const even = mix.sounds.some((c) => c.file === file && c.even) ? 'dynaudnorm=f=250:g=15:m=40,volume=-6dB' : `volume=${-2 - peak}dB`;
  ff('-i', from, '-af', even, '-ar', '48000', '-ac', '2', `${P}/audio/${file}.wav`);
}
writeFileSync(P + '/props.json', JSON.stringify({ shots: JSON.parse(readFileSync(H + '/../shots.json', 'utf8')).filter((s) => s.n), mix, spoken }));

const { status } = spawnSync('npx', ['remotion', 'render', 'index.jsx', 'trailer', resolve(out), `--props=${P}/props.json`, `--public-dir=${P}`, ...flags], { cwd: H, stdio: 'inherit' });
process.exit(status ?? 1);
