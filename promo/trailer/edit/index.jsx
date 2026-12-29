/** The cut. What is said, how long a shot is and what it shows come from ../shots.json, and the sound from mix.json. cut.mjs renders it. */
import React from 'react';
import { AbsoluteFill, Composition, Html5Audio, Img, OffthreadVideo, Sequence, continueRender, delayRender, interpolate, random, registerRoot, staticFile, useCurrentFrame } from 'remotion';

const FPS = 24, POSE = 2, W = 1280, HT = 720, BAR = 69, at = (s) => Math.round(s * FPS);
const mid = { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' };
const go = (f, from, to, a, b) => interpolate(f, [from, to], [a, b], mid);

if (typeof document !== 'undefined') {
  const wait = delayRender('fonts');
  Promise.all([500, 700].map((w) => new FontFace('Chakra', `url(${staticFile(`art/${w}.woff2`)})`, { weight: String(w) }).load().then((f) => document.fonts.add(f)))).then(() => continueRender(wait));
}

const SKY = { apart: 'war', drift: 'war', engines: 'home', gone: 'war', fee: 'home', anvil: 'home', surface: 'home', wake: 'war', raider: 'home', bastion: 'war', ferry: 'home', playground: 'frost', ruin: 'home', contempt: 'war', bell: 'home', ram: 'tribunal', doors: 'tribunal' };

const Sky = ({ name, k, x = 0 }) => <AbsoluteFill style={{ transform: `scale(${1.12 + k * 0.05}) translate(${x * 0.2}%,0)`, backgroundImage: `url(${staticFile(`art/sky-${name}.jpg`)})`, backgroundSize: 'cover', backgroundPosition: '50% 20%' }} />;
/** Dust and small rocks that go by, nearer than everything else. */
const Dust = ({ seed, f: exact, n = 34, speed = 1 }) => { const f = Math.floor(exact / 2.5) * 2.5; return <AbsoluteFill>{Array.from({ length: n }, (_, i) => {
  const near = random(`${seed}n${i}`), x = ((random(`${seed}x${i}`) * 1.2 + f * speed * (0.0004 + near * 0.0016)) % 1.2 - 0.1) * W, y = random(`${seed}y${i}`) * HT + Math.sin(f / 50 + i) * 8;
  return <i key={i} style={{ position: 'absolute', left: x, top: y, width: 1.5 + near * 4, height: 1.5 + near * 4, borderRadius: 9, background: '#e9d3b0', opacity: 0.12 + near * 0.3, filter: near > 0.8 ? 'blur(2px)' : undefined }} />; })}</AbsoluteFill>; };
/** Which poses there are. In a rough cut there are only some, and each is held until the next. */
let SHOT = {};
const held = (name, n) => (SHOT[name] ?? []).reduce((last, k) => k <= n ? k : last, SHOT[name]?.[0] ?? n);
/** Stop motion: puppets.py's poses, two frames each. The sky behind is a painted sheet, which is moved between poses like everything else. */
const Poses = ({ name, count, sky = SKY[name], fit, from = 0, back = false }) => {
  const step = Math.floor(useCurrentFrame() / POSE), n = back ? Math.max(0, from - step) : Math.min(count - 1, from + step), file = `poses/${name}/${String(held(name, n)).padStart(4, '0')}`, style = { position: 'absolute', width: '100%', height: '100%', objectFit: 'cover', objectPosition: fit };
  return <AbsoluteFill>{sky && sky !== 'curtain' && <Sky name={sky} k={n / count} x={-3 * n / count} />}{sky === 'curtain' && <AbsoluteFill style={{ transform: `scaleX(${1.02 + 0.01 * Math.sin(Math.floor(n / 3))})`, background: 'radial-gradient(circle at 50% 42%,#0000 10%,#0009 62%,#000d),repeating-linear-gradient(90deg,#4a0c14 0,#7d1a22 26px,#3a0910 58px,#5a1018 74px)' }} />}
    <Img src={staticFile(`${file}.webp`)} style={style} /><Img src={staticFile(`${file}-glow.jpg`)} style={{ ...style, mixBlendMode: 'screen', opacity: 0.55 }} /></AbsoluteFill>;
};
/** Play, on a phone: `high` is the phone's height, and `eye` how far down it we look. */
const Play = ({ name, high, eye, rate = 1, skip = 0, x = 0, turn = 0, back = true }) => <AbsoluteFill>
  {back && <Img src={staticFile(`film/${name}-back.jpg`)} style={{ position: 'absolute', width: '100%', height: '100%', objectFit: 'cover', transform: 'scale(1.1)', opacity: 0.75 }} />}
  <div style={{ position: 'absolute', left: W / 2 + x, top: HT / 2 - eye * high, height: high, width: high * 0.462, transform: `translateX(-50%) rotate(${turn}deg)`, borderRadius: high * 0.035, overflow: 'hidden', boxShadow: '0 0 0 8px #15161c,0 0 0 10px #555b66,0 24px 70px #000' }}>
    <OffthreadVideo muted src={staticFile(`film/${name}.mp4`)} trimBefore={at(skip / 30)} playbackRate={rate} style={{ width: '100%', height: '100%', objectFit: 'cover' }} /></div></AbsoluteFill>;

const Title = () => <AbsoluteFill><Poses name="title" sky="tribunal" count={60} /></AbsoluteFill>;

/** The last seconds before the two rocks meet: everybody in it, in shorter and shorter looks. When, in thirtieths, then who, and from which pose. */
const RUSH = [[66, 'vex', 84], [82, 'engines', 30], [96, 'elder2', 20], [108, 'contempt', 40], [119, 'bastion', 18], [129, 'odo2', 20], [138, 'bell', 50], [146, 'ram', 50], [153, null]];
const RUSHSKY = { vex: 'curtain', elder2: 'frost', odo2: 'dust' };
const Rush = () => RUSH.slice(0, -1).map(([from, name, pose], i) => { const a = at(from / 30), n = at(RUSH[i + 1][0] / 30) - a; return <Sequence key={name} from={a} durationInFrames={n}><AbsoluteFill style={{ background: '#000' }}><Poses name={name} sky={RUSHSKY[name] ?? SKY[name]} count={pose + 30} from={pose} /></AbsoluteFill></Sequence>; });
/** Shots that come out of the dark, a quarter of a second late, on a hit. */
const DARK = [11, 13, 16, 23, 34];

const Picture = ({ shot, f, len }) => {
  const { img } = shot;
  const count = Math.round(len / 2.5);
  if (img === 'room') return <><AbsoluteFill style={{ transform: `translateY(${go(f, 0, 200, 0, 58)}px)` }}><Poses name="room" sky={null} count={count} /></AbsoluteFill><AbsoluteFill style={{ background: '#000', opacity: go(f, 0, 14, 1, 0) }} /></>;
  if (img === 'g:build') return <Play name="build" high={go(f, 0, len, 1080, 1300)} eye={go(f, 0, len, 0.48, 0.44)} />;
  if (img === 'g:plate') return <Play name="plate" high={go(f, 0, len, 1000, 1500)} eye={go(f, 0, len, 0.46, 0.4)} />;
  if (img === 'g:battle') return <Play name="battle" high={go(f, 0, len, 1400, 1250)} eye={0.29} />;
  if (img === 'g:barrage') return <><Sequence durationInFrames={at(56 / 30)}><Play name="aiming" high={1350} eye={0.32} skip={7} rate={1.2} /></Sequence><Sequence from={at(56 / 30)}><Play name="barrage" high={go(f, 56, len, 1350, 1500)} eye={0.33} /></Sequence></>;
  // It stops before the two rocks touch. That is not to be shown.
  if (img === 'g:ram') return <><Play name="ram" high={go(f, 0, len, 1000, 1450)} eye={go(f, 0, len, 0.45, 0.36)} rate={0.76} /><Rush /></>;
  if (img === 'trip') return ['ferry', 'playground', 'ruin'].map((name, n) => <Sequence key={name} from={n * at(5 / 3)} durationInFrames={at(5 / 3)}><Poses name={name} count={20} /><Dust seed={name} f={f} n={18} /></Sequence>);
  if (img === 'black') return null;
  if (img === 'title') return <Title />;
  if (img === 'cta') return <><Sky name="home" k={f / len} /><Play back={false} name="build" high={600} eye={0.55} skip={60} x={-390} turn={-5} /><Play back={false} name="ram" high={600} eye={0.55} x={390} turn={5} rate={0.7} /><Play back={false} name="battle" high={680} eye={0.54} />
    <p style={{ position: 'absolute', left: 0, right: 0, bottom: 0, margin: 0, padding: `80px 0 ${BAR + 18}px`, textAlign: 'center', fontSize: 46, fontWeight: 700, background: 'linear-gradient(#0000,#000e 60%)', opacity: go(f, 8, 20, 0, 1) }}>Play it free in your browser</p></>;
  if (['nobody', 'news', 'order', 'sos', 'again'].includes(img)) return <Poses name={img} sky={null} count={count} />;
  if (img === 'end') return <Poses name="end" sky={null} count={count} />;
  // The pieces that drifted apart, the other way round.
  if (img === 'gather') return <><Poses name="drift" count={96} from={74} back /><Dust seed="drift" f={f} speed={0.6} /></>;
  const sky = shot.sky ?? SKY[img], white = img === 'raider' ? go(f, 38, 40, 0, 0.6) * go(f, 40, 50, 1, 0) : img === 'apart' ? go(f, 4, 6, 0, 0.75) * go(f, 6, 18, 1, 0) : 0;
  return <><Poses name={img} sky={sky} count={count} />{sky && sky !== 'curtain' && <Dust seed={img} f={f} speed={['apart', 'drift', 'wake'].includes(img) ? 0.6 : 2} />}{white > 0 && <AbsoluteFill style={{ background: '#fff', opacity: white }} />}</>;
};
/** f and len are in thirtieths of a second, which is how play is filmed. */
const Shot = ({ shot, len }) => { const f = useCurrentFrame() * 30 / FPS, low = shot.n === 6;
  return <AbsoluteFill style={{ background: '#000' }}><Picture shot={shot} f={f} len={len} />{DARK.includes(shot.n) && f < 7 && <AbsoluteFill style={{ background: '#000' }} />}
    {shot.img !== 'black' && <AbsoluteFill style={{ boxShadow: 'inset 0 0 150px #000b' }} />}
    {shot.card && <div style={{ position: 'absolute', textShadow: '0 2px 14px #000,0 0 3px #000', opacity: go(f, 10, 22, 0, 1) * go(f, len - 10, len - 2, 1, 0), ...(low ? { left: 0, right: 0, top: '14%', textAlign: 'center', fontSize: 52, fontWeight: 500 } : { left: 50, top: BAR + 22, fontSize: 40, fontWeight: 700 }) }}>{shot.card}</div>}</AbsoluteFill>; };

/** When, in frames, there is something to see that is not in the game. Play says nothing, and neither do the black and the titles, which show no game at all. */
const staged = (shots) => { let t = 0; const spans = [];
  for (const { n, d, img } of shots) {
    const start = at(t), end = at(t += d), from = img === 'g:ram' ? start + at(RUSH[0][0] / 30) : start, to = img === 'g:ram' ? start + at(RUSH.at(-1)[0] / 30) : end;
    if ((img.startsWith('g:') && img !== 'g:ram') || ['black', 'title', 'cta', 'end'].includes(img)) continue;
    // One that goes on in the next shot is not taken away between the two.
    if (spans.at(-1)?.to === from) spans.at(-1).to = to; else spans.push({ n, from, to });
  }
  return spans; };
const Label = () => <div style={{ position: 'absolute', left: 0, right: 0, top: 0, height: BAR, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 24, fontWeight: 500, opacity: 0.8 }}>Not in-game footage</div>;

const Tagline = () => <div style={{ position: 'absolute', left: 0, right: 0, bottom: 14, textAlign: 'center', fontSize: 32, fontWeight: 500, opacity: go(useCurrentFrame(), 58, 67, 0, 1) }}>Everyone was there. Everyone kept quiet.</div>;

/** What is being said, a sentence or two at a time (`turn` in mix.json: when, in seconds, the second is heard), for whoever watches without sound. */
const Words = ({ line, len, turn }) => { const f = useCurrentFrame(), bits = line.match(/[^.?!]+[.?!]+/g).reduce((all, s) => { const last = all.at(-1); if (last && (last + s).length < 46) all[all.length - 1] = last + s; else all.push(s.trim()); return all; }, []), total = bits.join('').length;
  let end = 0; const now = turn ? bits[f / FPS < turn ? 0 : 1] : bits.find((b) => { end += b.length / total * len; return f < end; }) ?? bits.at(-1);
  return <div style={{ position: 'absolute', left: 60, right: 60, bottom: 7, textAlign: 'center' }}><span style={{ fontSize: 31, fontWeight: 500, padding: '5px 16px', background: '#000a', borderRadius: 6, WebkitBoxDecorationBreak: 'clone', lineHeight: 1.5 }}>{now}</span></div>; };

const Sound = ({ cue, quiet = [] }) => { const f = useCurrentFrame(), t = cue.from + f / FPS, len = cue.to - cue.from;
  const fade = (cue.in ? go(f / FPS, 0, cue.in, 0, 1) : 1) * (cue.out ? go(f / FPS, len - cue.out, len, 1, 0) : 1);
  // Music steps back while somebody speaks.
  const duck = quiet.reduce((least, [a, b]) => Math.min(least, interpolate(t, [a - 0.25, a, b, b + 0.5], [1, 0.38, 0.38, 1], mid)), 1);
  return <Html5Audio src={staticFile(`audio/${cue.file}.wav`)} trimBefore={at(cue.skip ?? 0)} volume={cue.gain * fade * duck} />; };
const Cue = (p) => <Sequence from={at(p.cue.from)} durationInFrames={at(p.cue.to) - at(p.cue.from)}><Sound {...p} /></Sequence>;

const Trailer = ({ shots, mix, spoken, poses }) => {
  SHOT = poses;
  let t = 0; const starts = Object.fromEntries(shots.map((s) => { const start = t; t += s.d; return [s.n, start]; }));
  const lines = shots.flatMap((s) => s.say.map(([who, line]) => ({ n: s.n, who: who.toLowerCase(), line })));
  const voices = mix.voices.map((v) => { const from = starts[v.shot] + v.at, [n, who] = v.file.split('-'); return { file: v.file, turn: v.turn, from, to: from + spoken[v.file], gain: Math.min(1, 0.8 * (v.gain ?? 1)), line: lines.find((l) => l.n === Number(n) && l.who === who).line }; });
  return <AbsoluteFill style={{ background: '#000', color: '#f4ead2', fontFamily: 'Chakra' }}>
    {shots.map((s) => <Sequence key={s.n} from={at(starts[s.n])} durationInFrames={at(s.d)}><Shot shot={s} len={s.d * 30} /></Sequence>)}
    {[{ top: 0 }, { bottom: 0 }].map((side, i) => <div key={i} style={{ position: 'absolute', left: 0, right: 0, height: BAR, background: '#000', ...side }} />)}
    {staged(shots).map(({ n, from, to }) => <Sequence key={n} from={from} durationInFrames={to - from}><Label /></Sequence>)}
    <Sequence from={at(starts[27])} durationInFrames={at(shots.find((s) => s.n === 27).d)}><Tagline /></Sequence>
    {voices.map((v) => <React.Fragment key={v.file}><Cue cue={v} /><Sequence from={at(v.from)} durationInFrames={Math.min(at(v.to) + 6, ...voices.filter((o) => o.from > v.from).map((o) => at(o.from))) - at(v.from)}><Words line={v.line} turn={v.turn} len={at(v.to) - at(v.from)} /></Sequence></React.Fragment>)}
    {mix.music.map((m, i) => <Cue key={i} cue={m} quiet={voices.map((v) => [v.from, v.to])} />)}
    {mix.sounds.map((m, i) => <Cue key={i} cue={m} />)}
  </AbsoluteFill>;
};
registerRoot(() => <Composition id="trailer" component={Trailer} width={W} height={HT} fps={FPS} durationInFrames={1} defaultProps={{ shots: [], mix: { voices: [], music: [], sounds: [] }, spoken: {}, poses: {} }} calculateMetadata={({ props }) => ({ durationInFrames: Math.max(1, at(props.shots.reduce((sum, s) => sum + s.d, 0))) })} />);
