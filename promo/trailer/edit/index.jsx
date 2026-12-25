/** The cut. What is said, how long a shot is and what it shows come from ../shots.json, and the sound from mix.json. cut.mjs renders it. */
import React from 'react';
import { AbsoluteFill, Composition, Html5Audio, Img, OffthreadVideo, Sequence, continueRender, delayRender, interpolate, random, registerRoot, staticFile, useCurrentFrame } from 'remotion';

const FPS = 30, W = 1280, HT = 720, at = (s) => Math.round(s * FPS);
const mid = { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' };
const go = (f, from, to, a, b) => interpolate(f, [from, to], [a, b], mid);

if (typeof document !== 'undefined') {
  const wait = delayRender('fonts');
  Promise.all([500, 700].map((w) => new FontFace('Chakra', `url(${staticFile(`art/${w}.woff2`)})`, { weight: String(w) }).load().then((f) => document.fonts.add(f)))).then(() => continueRender(wait));
}

/** Where the camera is at the start and end of a shot: [scale, x %, y %]. */
const MOVE = {
  concord: [[1.32, 0, -6], [1.12, 0, 5]], engines: [[1.25, -3, 5], [1.1, 3, -3]], phone: [[1.05, 0, 0], [1.22, -4, -2]], gone: [[1.0, 0, 0], [1.12, 0, 0]],
  fee: [[1.3, 7, 2], [1.1, -4, -1]], anvil: [[1.4, 9, 8], [1.05, 0, 0]], surface: [[1.35, 5, 2], [1.12, -5, -2]], raider: [[1.08, 0, 4], [1.24, -2, 0]],
  vex: [[1.02, 0, 5], [1.3, 0, 0]], odo: [[1.22, 3, 0], [1.08, -2, 0]], elder: [[1.05, 0, 0], [1.28, -1, 1]],
  contempt: [[1.02, 9, -4], [1.62, -8, 3]], bastion: [[1.0, -6, 2], [1.5, 5, -2]], bell: [[1.45, 0, 9], [1.05, 0, -2]], ram: [[1.0, 2, 0], [1.22, -9, 3]],
  doors: [[1.0, 0, 0], [1.42, 5, 2]], kettlephone: [[1.24, -4, -2], [1.05, 0, 0]],
};
const SKY = { concord: 'home', engines: 'home', gone: 'war', fee: 'home', anvil: 'home', surface: 'home', raider: 'home', bastion: 'war', ferry: 'home', playground: 'frost', ruin: 'home', contempt: 'war', bell: 'home', ram: 'tribunal', doors: 'tribunal' };
const SHAKE = { engines: 3, anvil: 2.5, contempt: 3, bastion: 4, bell: 6, ram: 4 };

const Sky = ({ name, k, x = 0 }) => <AbsoluteFill style={{ transform: `scale(${1.12 + k * 0.05}) translate(${x * 0.2}%,0)`, backgroundImage: `url(${staticFile(`art/sky-${name}.jpg`)})`, backgroundSize: 'cover', backgroundPosition: '50% 20%' }} />;
/** Dust and small rocks that go by, nearer than everything else. */
const Dust = ({ seed, f, n = 34, speed = 1 }) => <AbsoluteFill>{Array.from({ length: n }, (_, i) => {
  const near = random(`${seed}n${i}`), x = ((random(`${seed}x${i}`) * 1.2 + f * speed * (0.0004 + near * 0.0016)) % 1.2 - 0.1) * W, y = random(`${seed}y${i}`) * HT + Math.sin(f / 50 + i) * 8;
  return <i key={i} style={{ position: 'absolute', left: x, top: y, width: 1.5 + near * 4, height: 1.5 + near * 4, borderRadius: 9, background: '#e9d3b0', opacity: 0.12 + near * 0.3, filter: near > 0.8 ? 'blur(2px)' : undefined }} />; })}</AbsoluteFill>;
/** A still with a camera on it. The sky behind moves less than what is in front, which is what gives it depth. */
const Still = ({ name, move = name, f, len, sky = SKY[name], fit }) => {
  const [a, b] = MOVE[move] ?? [[1.05, 0, 0], [1.15, 0, 0]], k = f / len, s = a[0] + (b[0] - a[0]) * k, x = a[1] + (b[1] - a[1]) * k, y = a[2] + (b[2] - a[2]) * k, q = SHAKE[move] ?? 0;
  const style = { position: 'absolute', width: '100%', height: '100%', objectFit: 'cover', objectPosition: fit, transform: `translate(${x + (random(`${name}a${f}`) - 0.5) * q * 0.12}%,${y + (random(`${name}b${f}`) - 0.5) * q * 0.12}%) scale(${s})` };
  return <AbsoluteFill>{sky && sky !== 'curtain' && <Sky name={sky} k={k} x={x} />}{sky === 'curtain' && <AbsoluteFill style={{ background: 'radial-gradient(circle at 50% 42%,#0000 10%,#0009 62%,#000d),repeating-linear-gradient(90deg,#4a0c14 0,#7d1a22 26px,#3a0910 58px,#5a1018 74px)' }} />}
    <Img src={staticFile(`stills/${name}.png`)} style={style} /><Img src={staticFile(`stills/${name}-glow.jpg`)} style={{ ...style, mixBlendMode: 'screen', opacity: 0.6 }} /></AbsoluteFill>;
};
/** Play, on a phone: `high` is the phone's height, and `eye` how far down it we look. */
const Play = ({ name, high, eye, rate = 1, skip = 0, x = 0, turn = 0, back = true }) => <AbsoluteFill>
  {back && <Img src={staticFile(`film/${name}-back.jpg`)} style={{ position: 'absolute', width: '100%', height: '100%', objectFit: 'cover', transform: 'scale(1.1)', opacity: 0.75 }} />}
  <div style={{ position: 'absolute', left: W / 2 + x, top: HT / 2 - eye * high, height: high, width: high * 0.462, transform: `translateX(-50%) rotate(${turn}deg)`, borderRadius: high * 0.035, overflow: 'hidden', boxShadow: '0 0 0 8px #15161c,0 0 0 10px #555b66,0 24px 70px #000' }}>
    <OffthreadVideo muted src={staticFile(`film/${name}.mp4`)} trimBefore={skip} playbackRate={rate} style={{ width: '100%', height: '100%', objectFit: 'cover' }} /></div></AbsoluteFill>;

const PLATES = ['The engineer', 'The clerk', 'The ticket seller', 'The false vote', 'The prospectus', 'The family name'];
const Six = ({ f, len }) => <AbsoluteFill><AbsoluteFill style={{ opacity: 0.4 }}><Still name="gone" f={f} len={len} /></AbsoluteFill>
  <div style={{ position: 'absolute', inset: '105px 100px', display: 'grid', gridTemplateColumns: 'repeat(3,1fr)', gap: '38px 34px' }}>{PLATES.map((t, i) => {
    const on = f - 3 - i * 15, lines = f > 84 && random(`l${i}${Math.floor((f - 84) / 9)}`) > 0.45 && f < 142;
    return <b key={t} style={{ opacity: on >= 0 ? 1 : 0, transform: `rotate(${[-2, 1.4, -0.8, 1.6, -1.5, 2][i]}deg) scale(${go(on, 0, 4, 1.6, 1)})`, height: 172, display: 'grid', placeItems: 'center', fontSize: 34, color: '#2a1c10', background: 'radial-gradient(circle at 30% 30%,#d9c08c,#b2935c 70%,#5a4022)', borderRadius: 9, boxShadow: 'inset 0 0 26px #3a2410,0 12px 26px #000b', position: 'relative' }}>{t}{lines && <i style={{ position: 'absolute', left: '8%', right: '8%', top: '50%', height: 7, background: '#b3261c', transform: 'rotate(-5deg)', borderRadius: 3 }} />}</b>; })}</div></AbsoluteFill>;
const Title = ({ f, len, name }) => { const [one, two] = name.toUpperCase().split(' '); return <AbsoluteFill><Sky name="tribunal" k={f / len} /><AbsoluteFill style={{ opacity: 0.55, transform: 'scale(1.25)' }}><Still name="gone" sky={null} f={f} len={len} /></AbsoluteFill><Dust seed="t" f={f} />
  <AbsoluteFill style={{ display: 'grid', placeContent: 'center', textAlign: 'center', fontWeight: 700, lineHeight: 0.95, textShadow: '0 6px 30px #000' }}><div style={{ fontSize: 118, letterSpacing: `${go(f, 0, len, 0.02, 0.06)}em`, opacity: go(f, 4, 20, 0, 1) }}>{one}<br /><span style={{ fontSize: 140, color: '#ffc877' }}>{two}</span></div>
    <div style={{ fontSize: 34, fontWeight: 500, marginTop: 38, opacity: go(f, 60, 75, 0, 1) }}>Everyone was there. Everyone kept quiet.</div></AbsoluteFill></AbsoluteFill>; };

const Picture = ({ shot, f, len }) => {
  const { img } = shot;
  if (img === 'kettle') return <><OffthreadVideo muted src={staticFile('film/kettle.mp4')} style={{ width: '100%', height: '100%' }} /><AbsoluteFill style={{ background: '#000', opacity: go(f, 0, 30, 1, 0) }} /></>;
  if (img === 'g:build') return <Play name="build" high={go(f, 0, len, 1080, 1300)} eye={go(f, 0, len, 0.48, 0.44)} />;
  if (img === 'g:plate') return <Play name="plate" high={go(f, 0, len, 1000, 1500)} eye={go(f, 0, len, 0.46, 0.4)} />;
  if (img === 'g:battle') return <Play name="battle" high={go(f, 0, len, 1400, 1250)} eye={0.29} />;
  if (img === 'g:barrage') return <><Sequence durationInFrames={56}><Play name="aiming" high={1350} eye={0.32} skip={7} rate={1.2} /></Sequence><Sequence from={56}><Play name="barrage" high={go(f, 56, len, 1350, 1500)} eye={0.33} /></Sequence></>;
  // It stops before the two rocks touch. That is not to be shown.
  if (img === 'g:ram') return <Play name="ram" high={go(f, 0, len, 1000, 1450)} eye={go(f, 0, len, 0.45, 0.36)} rate={0.76} />;
  if (img === 'trip') { const n = Math.min(2, Math.floor(f / (len / 3))), name = ['ferry', 'playground', 'ruin'][n]; return <><Still name={name} move="find" f={f - n * len / 3} len={len / 3} /><Dust seed={name} f={f} n={18} /></>; }
  if (img === 'split') return <>{['elder', 'odo'].map((n, i) => <div key={n} style={{ position: 'absolute', top: 0, bottom: 0, left: i ? '50%' : 0, width: '50%', overflow: 'hidden', borderLeft: i ? '6px solid #0b0a10' : 0, transform: `translateX(${go(f, 0, 8, i ? 100 : -100, 0)}%)` }}><Still name={n} move="find" sky={i ? 'dust' : 'frost'} fit="52% 50%" f={f} len={len} /></div>)}</>;
  if (img === 'six') return <Six f={f} len={len} />;
  if (img === 'black') return null;
  if (img === 'title') return <Title f={f} len={len} name={shot.title} />;
  if (img === 'cta') return <><Sky name="home" k={f / len} /><Play back={false} name="build" high={600} eye={0.55} skip={60} x={-390} turn={-5} /><Play back={false} name="ram" high={600} eye={0.55} x={390} turn={5} rate={0.7} /><Play back={false} name="battle" high={680} eye={0.54} />
    <p style={{ position: 'absolute', left: 0, right: 0, bottom: 0, margin: 0, padding: '80px 0 30px', textAlign: 'center', fontSize: 46, fontWeight: 700, background: 'linear-gradient(#0000,#000e 60%)', opacity: go(f, 8, 20, 0, 1) }}>Play it free in your browser</p></>;
  if (img === 'kettlephone') return <><AbsoluteFill style={{ filter: `saturate(.75) brightness(${f > 69 ? 0.5 : 1.05 + 0.1 * Math.sin(f / 5)})` }}><Still name="phone" move="kettlephone" sky={null} f={f} len={len} /></AbsoluteFill><Dust seed="k" f={f} n={22} speed={0.3} /><AbsoluteFill style={{ background: '#000', opacity: go(f, 150, 176, 0, 1) }} /></>;
  if (img === 'phone') return <Still name="phone" sky={null} f={f} len={len} />;
  const sky = shot.sky ?? SKY[img], white = img === 'raider' ? go(f, 39, 41, 0, 1) * go(f, 41, 54, 1, 0) : img === 'gone' ? go(f, 0, 36, 1, 0) : 0;
  return <><Still name={img} sky={sky} f={f} len={len} />{sky && sky !== 'curtain' && <Dust seed={img} f={f} speed={img === 'gone' ? 0.6 : 2} />}{white > 0 && <AbsoluteFill style={{ background: '#fff', opacity: white }} />}</>;
};
const Shot = ({ shot, len }) => { const f = useCurrentFrame(), low = shot.n === 5 || shot.n === 6;
  return <AbsoluteFill style={{ background: '#000' }}><Picture shot={shot} f={f} len={len} />
    {shot.img !== 'black' && <AbsoluteFill style={{ boxShadow: 'inset 0 0 150px #000b' }} />}
    {shot.card && <div style={{ position: 'absolute', textShadow: '0 2px 14px #000,0 0 3px #000', opacity: go(f, 10, 22, 0, 1) * go(f, len - 10, len - 2, 1, 0), ...(low ? { left: 0, right: 0, top: shot.n === 5 ? '84%' : '13%', textAlign: 'center', fontSize: 52, fontWeight: 500 } : { left: 50, top: 40, fontSize: 40, fontWeight: 700 }) }}>{shot.card}</div>}</AbsoluteFill>; };

/** What is being said, a sentence or two at a time, for whoever watches without sound. */
const Words = ({ line, len }) => { const f = useCurrentFrame(), bits = line.match(/[^.?!]+[.?!]+/g).reduce((all, s) => { const last = all.at(-1); if (last && (last + s).length < 46) all[all.length - 1] = last + s; else all.push(s.trim()); return all; }, []), total = bits.join('').length;
  let end = 0; const now = bits.find((b) => { end += b.length / total * len; return f < end; }) ?? bits.at(-1);
  return <div style={{ position: 'absolute', left: 60, right: 60, bottom: 30, textAlign: 'center' }}><span style={{ fontSize: 31, fontWeight: 500, padding: '5px 16px', background: '#000a', borderRadius: 6, WebkitBoxDecorationBreak: 'clone', lineHeight: 1.5 }}>{now}</span></div>; };

const Sound = ({ cue, quiet = [] }) => { const f = useCurrentFrame(), t = cue.from + f / FPS, len = cue.to - cue.from;
  const fade = (cue.in ? go(f / FPS, 0, cue.in, 0, 1) : 1) * (cue.out ? go(f / FPS, len - cue.out, len, 1, 0) : 1);
  // Music steps back while somebody speaks.
  const duck = quiet.reduce((least, [a, b]) => Math.min(least, interpolate(t, [a - 0.25, a, b, b + 0.5], [1, 0.38, 0.38, 1], mid)), 1);
  return <Html5Audio src={staticFile(`audio/${cue.file}.wav`)} trimBefore={at(cue.skip ?? 0)} volume={cue.gain * fade * duck} />; };
const Cue = (p) => <Sequence from={at(p.cue.from)} durationInFrames={at(p.cue.to) - at(p.cue.from)}><Sound {...p} /></Sequence>;

const Trailer = ({ shots, mix, spoken }) => {
  let t = 0; const starts = Object.fromEntries(shots.map((s) => { const start = t; t += s.d; return [s.n, start]; }));
  const lines = shots.flatMap((s) => s.say.map(([who, line]) => ({ n: s.n, who: who.toLowerCase(), line })));
  const voices = mix.voices.map((v) => { const from = starts[v.shot] + v.at, [n, who] = v.file.split('-'); return { file: v.file, from, to: from + spoken[v.file], gain: Math.min(1, 0.8 * (v.gain ?? 1)), line: lines.find((l) => l.n === Number(n) && l.who === who).line }; });
  return <AbsoluteFill style={{ background: '#000', color: '#f4ead2', fontFamily: 'Chakra' }}>
    {shots.map((s) => <Sequence key={s.n} from={at(starts[s.n])} durationInFrames={at(s.d)}><Shot shot={s} len={at(s.d)} /></Sequence>)}
    {voices.map((v) => <React.Fragment key={v.file}><Cue cue={v} /><Sequence from={at(v.from)} durationInFrames={at(v.to) - at(v.from) + 6}><Words line={v.line} len={at(v.to) - at(v.from)} /></Sequence></React.Fragment>)}
    {mix.music.map((m, i) => <Cue key={i} cue={m} quiet={voices.map((v) => [v.from, v.to])} />)}
    {mix.sounds.map((m, i) => <Cue key={i} cue={m} />)}
  </AbsoluteFill>;
};
registerRoot(() => <Composition id="trailer" component={Trailer} width={W} height={HT} fps={FPS} durationInFrames={1} defaultProps={{ shots: [], mix: { voices: [], music: [], sounds: [] }, spoken: {} }} calculateMetadata={({ props }) => ({ durationInFrames: Math.max(1, at(props.shots.reduce((sum, s) => sum + s.d, 0))) })} />);
