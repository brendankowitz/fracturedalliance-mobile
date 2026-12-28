/**
 * Every sound in the game, made on the spot, for as long as the rendered one has not come (see sounds.ts). A recipe is a few layers — a swept oscillator or a
 * swept band of noise, each with its own quick envelope — written as data so the whole set can be
 * read side by side and rendered offline to check the levels against each other.
 */
import type { Cue, CueName } from './cues';

interface Sweep {
  /** Seconds after the cue starts. */
  readonly at?: number;
  readonly seconds: number;
  readonly from: number;
  readonly to: number;
  readonly level: number;
  /** Seconds to reach the level. Short is a click or a knock, long is a breath. */
  readonly attack?: number;
}

/** For a tone `from`/`to` are its pitch; for noise they are the pitch of the filter over it. */
export type Layer =
  | (Sweep & { readonly wave: OscillatorType })
  | (Sweep & { readonly wave: 'noise'; readonly filter: BiquadFilterType; readonly q: number });

export const RECIPES: Readonly<Record<CueName, readonly Layer[]>> = {
  tap: [{ wave: 'triangle', from: 520, to: 640, seconds: 0.05, level: 0.16 }],
  refuse: [
    { wave: 'square', from: 190, to: 170, seconds: 0.07, level: 0.1 },
    { wave: 'square', at: 0.09, from: 150, to: 130, seconds: 0.1, level: 0.1 },
  ],
  // A slab set down, then the drill bolts.
  place: [
    { wave: 'sine', from: 150, to: 52, seconds: 0.2, level: 0.4 },
    { wave: 'noise', filter: 'lowpass', q: 1, from: 1400, to: 300, seconds: 0.14, level: 0.3 },
    { wave: 'square', at: 0.14, from: 900, to: 1200, seconds: 0.05, level: 0.06 },
    { wave: 'square', at: 0.22, from: 900, to: 1200, seconds: 0.05, level: 0.06 },
  ],
  built: [
    { wave: 'triangle', from: 440, to: 440, seconds: 0.1, level: 0.16 },
    { wave: 'triangle', at: 0.08, from: 660, to: 660, seconds: 0.24, level: 0.16 },
  ],
  dig: [
    { wave: 'noise', filter: 'bandpass', q: 3, from: 900, to: 500, seconds: 0.06, level: 0.16 },
    { wave: 'triangle', from: 240, to: 180, seconds: 0.06, level: 0.08 },
  ],
  // A crate lifting off, with a coin inside it.
  sell: [
    { wave: 'sine', from: 380, to: 760, seconds: 0.12, level: 0.15 },
    { wave: 'triangle', at: 0.05, from: 1320, to: 1320, seconds: 0.12, level: 0.09 },
  ],
  dock: [
    { wave: 'sawtooth', from: 74, to: 98, seconds: 0.9, attack: 0.2, level: 0.13 },
    { wave: 'sawtooth', from: 111, to: 147, seconds: 0.9, attack: 0.25, level: 0.09 },
    { wave: 'noise', filter: 'lowpass', q: 1, from: 500, to: 160, seconds: 1.1, attack: 0.3, level: 0.2 },
  ],
  call: [
    { wave: 'sine', from: 880, to: 880, seconds: 0.09, level: 0.13 },
    { wave: 'sine', at: 0.12, from: 1175, to: 1175, seconds: 0.09, level: 0.13 },
    { wave: 'sine', at: 0.24, from: 880, to: 880, seconds: 0.12, level: 0.13 },
  ],
  // The pane of glass is what rings: struck softly, a third and a fifth, and left to ring out.
  ring: [[0, 659], [0.17, 831], [0.34, 988], [0.8, 831], [0.97, 988]].flatMap(([at = 0, pitch = 0]) => [
    { wave: 'sine', at, from: pitch, to: pitch, seconds: 0.85, attack: 0.012, level: 0.095 },
    { wave: 'sine', at, from: pitch * 2.76, to: pitch * 2.76, seconds: 0.22, attack: 0.006, level: 0.02 },
  ] as const),
  // The same glass, touched twice.
  chime: [[0, 831], [0.13, 1109]].flatMap(([at = 0, pitch = 0]) => [
    { wave: 'sine', at, from: pitch, to: pitch, seconds: 0.5, attack: 0.012, level: 0.07 },
    { wave: 'sine', at, from: pitch * 2.76, to: pitch * 2.76, seconds: 0.14, attack: 0.006, level: 0.012 },
  ] as const),
  // Three short, three long, three short, through a bad line.
  sos: [
    ...([[0, 0.07], [0.14, 0.07], [0.28, 0.07], [0.5, 0.2], [0.78, 0.2], [1.06, 0.2], [1.38, 0.07], [1.52, 0.07], [1.66, 0.07]] as const).map(([at, seconds]) => ({ wave: 'triangle', at, from: 740, to: 734, seconds: seconds + 0.05, attack: 0.012, level: 0.12 } as const)),
    { wave: 'noise', filter: 'bandpass', q: 0.8, from: 2300, to: 1500, seconds: 1.9, attack: 0.1, level: 0.045 },
    ...[0.11, 0.43, 0.7, 1.29, 1.6].map((at) => ({ wave: 'noise', filter: 'highpass', q: 1, at, from: 3000, to: 2200, seconds: 0.035, attack: 0.003, level: 0.09 } as const)),
  ],
  // The line opens: a small click, and air.
  answer: [
    { wave: 'triangle', from: 300, to: 180, seconds: 0.04, attack: 0.003, level: 0.16 },
    { wave: 'sine', at: 0.03, from: 520, to: 880, seconds: 0.16, attack: 0.03, level: 0.07 },
    { wave: 'noise', filter: 'bandpass', q: 1, at: 0.02, from: 1200, to: 2600, seconds: 0.22, attack: 0.05, level: 0.06 },
  ],
  siren: [
    { wave: 'sawtooth', from: 330, to: 560, seconds: 0.42, attack: 0.05, level: 0.13 },
    { wave: 'sawtooth', at: 0.42, from: 560, to: 330, seconds: 0.42, attack: 0.02, level: 0.13 },
  ],
  // The two horns of the harbour, a fifth apart.
  horn: [
    { wave: 'sawtooth', from: 147, to: 146, seconds: 1.4, attack: 0.08, level: 0.1 },
    { wave: 'sawtooth', from: 220, to: 218, seconds: 1.4, attack: 0.1, level: 0.08 },
  ],
  gun: [
    { wave: 'square', from: 520, to: 110, seconds: 0.07, level: 0.14 },
    { wave: 'noise', filter: 'bandpass', q: 1, from: 2600, to: 900, seconds: 0.06, level: 0.3 },
  ],
  zap: [{ wave: 'sawtooth', from: 1500, to: 260, seconds: 0.16, level: 0.2 }],
  boom: [
    { wave: 'sine', from: 130, to: 34, seconds: 0.55, level: 0.5 },
    { wave: 'noise', filter: 'lowpass', q: 0.8, from: 2600, to: 120, seconds: 0.6, attack: 0.004, level: 0.55 },
  ],
  shield: [
    { wave: 'sine', from: 300, to: 1100, seconds: 0.2, level: 0.16 },
    { wave: 'triangle', from: 600, to: 420, seconds: 0.34, level: 0.12 },
  ],
  gate: [
    { wave: 'triangle', from: 660, to: 660, seconds: 0.1, level: 0.16 },
    { wave: 'triangle', at: 0.09, from: 990, to: 990, seconds: 0.3, level: 0.16 },
  ],
  // Four small rockets leaving their tubes, one after another.
  racks: [0, 0.09, 0.18, 0.27].map((at) => ({ wave: 'noise', filter: 'bandpass', q: 1.4, at, from: 700, to: 3400, seconds: 0.3, attack: 0.02, level: 0.24 })),
  // The whole rock hums, and then it goes.
  launch: [
    { wave: 'sawtooth', from: 42, to: 88, seconds: 1.6, attack: 0.3, level: 0.16 },
    { wave: 'noise', filter: 'lowpass', q: 0.8, from: 240, to: 1900, seconds: 1.8, attack: 0.25, level: 0.42 },
    { wave: 'noise', filter: 'bandpass', q: 2, at: 0.5, from: 900, to: 3200, seconds: 1.3, attack: 0.4, level: 0.14 },
  ],
  // Down, and down, and down.
  falling: [
    { wave: 'sine', from: 1750, to: 420, seconds: 2.4, attack: 0.5, level: 0.055 },
    { wave: 'noise', filter: 'bandpass', q: 7, from: 2400, to: 600, seconds: 2.4, attack: 0.8, level: 0.09 },
  ],
  broadside: [0, 0.133, 0.266, 0.4].flatMap((at) => [
    { wave: 'sine', at, from: 96, to: 30, seconds: 0.4, level: 0.42 },
    { wave: 'noise', filter: 'lowpass', q: 1.2, at, from: 1500, to: 140, seconds: 0.3, attack: 0.003, level: 0.36 },
  ] as const),
  // A long, hot breath out.
  vents: [
    { wave: 'noise', filter: 'highpass', q: 0.7, from: 4200, to: 1300, seconds: 1.3, attack: 0.05, level: 0.2 },
    { wave: 'triangle', from: 310, to: 150, seconds: 0.9, attack: 0.05, level: 0.1 },
  ],
  ripple: [
    { wave: 'sine', from: 1250, to: 820, seconds: 0.22, level: 0.12 },
    { wave: 'sine', at: 0.03, from: 1880, to: 1230, seconds: 0.18, level: 0.06 },
  ],
  // The bang, and then what is left of it coming down.
  wreck: [
    { wave: 'noise', filter: 'lowpass', q: 0.8, from: 3000, to: 200, seconds: 0.4, attack: 0.004, level: 0.45 },
    { wave: 'sawtooth', at: 0.08, from: 420, to: 60, seconds: 1.2, attack: 0.04, level: 0.09 },
    { wave: 'sine', at: 1.1, from: 90, to: 32, seconds: 0.4, level: 0.35 },
  ],
  powerCut: [{ wave: 'sawtooth', from: 260, to: 40, seconds: 0.6, level: 0.16 }],
  // One breath of rock engines. They come one over the other, so that it never stops.
  roar: [
    { wave: 'noise', filter: 'lowpass', q: 0.7, from: 210, to: 170, seconds: 1.5, attack: 0.5, level: 0.34 },
    { wave: 'sawtooth', from: 46, to: 43, seconds: 1.5, attack: 0.5, level: 0.09 },
  ],
  // An engine chokes twice, and bursts.
  cough: [
    { wave: 'noise', filter: 'lowpass', q: 1, from: 700, to: 160, seconds: 0.11, level: 0.4 },
    { wave: 'noise', filter: 'lowpass', q: 1, at: 0.17, from: 600, to: 130, seconds: 0.13, level: 0.4 },
    { wave: 'sine', at: 0.36, from: 150, to: 30, seconds: 0.7, level: 0.5 },
    { wave: 'noise', filter: 'lowpass', q: 0.8, at: 0.36, from: 3200, to: 110, seconds: 0.8, attack: 0.004, level: 0.55 },
    { wave: 'sawtooth', at: 0.45, from: 210, to: 34, seconds: 1.1, level: 0.12 },
  ],
  whoosh: [{ wave: 'noise', filter: 'bandpass', q: 1.4, from: 1500, to: 260, seconds: 0.34, attack: 0.08, level: 0.24 }],
  // Two rocks: a knock that is felt, a second of grinding, and then it all gives way.
  impact: [
    { wave: 'sine', from: 95, to: 26, seconds: 1.1, level: 0.6 },
    { wave: 'noise', filter: 'bandpass', q: 2, from: 260, to: 900, seconds: 1.05, attack: 0.7, level: 0.4 },
    { wave: 'sine', at: 1.05, from: 120, to: 20, seconds: 2.4, level: 0.7 },
    { wave: 'noise', filter: 'lowpass', q: 0.7, at: 1.05, from: 4200, to: 90, seconds: 3.4, attack: 0.004, level: 0.7 },
    { wave: 'noise', filter: 'lowpass', q: 0.7, at: 1.9, from: 420, to: 60, seconds: 4, attack: 0.6, level: 0.4 },
  ],
  // Something very heavy is set down, and settles.
  thud: [
    { wave: 'sine', from: 82, to: 27, seconds: 1.3, level: 0.55 },
    { wave: 'noise', filter: 'lowpass', q: 0.8, from: 620, to: 70, seconds: 1.6, attack: 0.02, level: 0.4 },
  ],
  // One turn of stone against stone. They come one over the other, so that it never stops.
  grind: [
    { wave: 'noise', filter: 'bandpass', q: 2.6, from: 150, to: 340, seconds: 2, attack: 0.7, level: 0.5 },
    { wave: 'noise', filter: 'bandpass', q: 8, at: 0.3, from: 760, to: 540, seconds: 1.5, attack: 0.6, level: 0.16 },
    { wave: 'sawtooth', from: 37, to: 31, seconds: 2, attack: 0.6, level: 0.14 },
  ],
  // Somebody comes on the old channel: a breath of static, and a click.
  hail: [
    { wave: 'noise', filter: 'bandpass', q: 1.2, from: 1900, to: 1300, seconds: 0.16, attack: 0.03, level: 0.07 },
    { wave: 'sine', at: 0.13, from: 620, to: 560, seconds: 0.07, level: 0.08 },
  ],
  // One turn of a small pump that gives somebody air. It is played lower and more faintly as the air runs out.
  pip: [
    { wave: 'sine', from: 392, to: 370, seconds: 0.34, attack: 0.05, level: 0.13 },
    { wave: 'noise', filter: 'bandpass', q: 1.6, from: 520, to: 900, seconds: 0.5, attack: 0.2, level: 0.09 },
  ],
  // Knuckles on a hull from the inside: twice, and once more.
  knock: [0, 0.2, 0.56].flatMap((at) => [
    { wave: 'sine', at, from: 210, to: 118, seconds: 0.16, attack: 0.002, level: 0.4 },
    { wave: 'triangle', at, from: 640, to: 590, seconds: 0.24, attack: 0.002, level: 0.09 },
    { wave: 'noise', filter: 'lowpass', q: 1, at, from: 1500, to: 300, seconds: 0.05, attack: 0.002, level: 0.3 },
  ] as const),
  // Somebody a long time ago puts down a switch on a line that is open.
  click: [
    { wave: 'noise', filter: 'highpass', q: 1, from: 2600, to: 2100, seconds: 0.03, attack: 0.001, level: 0.32 },
    { wave: 'sine', at: 0.012, from: 340, to: 180, seconds: 0.07, attack: 0.002, level: 0.26 },
    { wave: 'noise', filter: 'lowpass', q: 0.6, at: 0.1, from: 900, to: 700, seconds: 1.5, attack: 0.3, level: 0.035 },
  ],
  // The light falls on us.
  glare: [
    { wave: 'sawtooth', from: 98, to: 104, seconds: 0.9, attack: 0.05, level: 0.12 },
    { wave: 'sine', from: 1240, to: 1310, seconds: 0.7, attack: 0.03, level: 0.07 },
  ],
  // Each begins once the line has opened, and is over half a second later.
  // A small desk bell, very politely, and a sigh.
  ownMarlow: [
    { wave: 'sine', at: 0.16, from: 1568, to: 1568, seconds: 0.3, attack: 0.004, level: 0.07 },
    { wave: 'sine', at: 0.16, from: 4320, to: 4320, seconds: 0.09, attack: 0.002, level: 0.018 },
    { wave: 'noise', filter: 'bandpass', q: 1.2, at: 0.3, from: 1100, to: 480, seconds: 0.3, attack: 0.09, level: 0.06 },
  ],
  // The gavel, twice.
  ownVex: [0.16, 0.34].flatMap((at) => [
    { wave: 'sine', at, from: 235, to: 128, seconds: 0.13, attack: 0.002, level: 0.19 },
    { wave: 'triangle', at, from: 810, to: 700, seconds: 0.05, attack: 0.002, level: 0.09 },
    { wave: 'noise', filter: 'lowpass', q: 1, at, from: 2400, to: 500, seconds: 0.03, attack: 0.001, level: 0.13 },
  ] as const),
  // A wooden spoon on the edge of the pot, and one bubble.
  ownOdo: [
    { wave: 'triangle', at: 0.16, from: 612, to: 604, seconds: 0.24, attack: 0.002, level: 0.13 },
    { wave: 'sine', at: 0.16, from: 1655, to: 1640, seconds: 0.12, attack: 0.002, level: 0.045 },
    { wave: 'sine', at: 0.38, from: 210, to: 560, seconds: 0.11, attack: 0.02, level: 0.15 },
  ],
  // Stone that hums. A small speaker leaves the lowest out, so there is a fifth and an octave above it.
  ownElder: [
    { wave: 'sine', at: 0.16, from: 98, to: 94, seconds: 0.5, attack: 0.14, level: 0.1 },
    { wave: 'triangle', at: 0.16, from: 196, to: 188, seconds: 0.5, attack: 0.17, level: 0.08 },
    { wave: 'sine', at: 0.2, from: 294, to: 282, seconds: 0.44, attack: 0.17, level: 0.045 },
  ],
  // A plug goes in, and the switchboard says so, a little too quickly.
  ownWren: [
    { wave: 'noise', filter: 'highpass', q: 1, at: 0.16, from: 2500, to: 2000, seconds: 0.03, attack: 0.001, level: 0.12 },
    ...[0.24, 0.32, 0.4].map((at) => ({ wave: 'sine', at, from: 1046, to: 1040, seconds: 0.055, attack: 0.008, level: 0.08 } as const)),
  ],
  // Our own handset: it crackles, and somebody lets go of the button.
  ownCrew: [
    { wave: 'noise', filter: 'bandpass', q: 1.6, at: 0.16, from: 1700, to: 2300, seconds: 0.12, attack: 0.006, level: 0.13 },
    { wave: 'triangle', at: 0.29, from: 698, to: 698, seconds: 0.09, attack: 0.006, level: 0.1 },
    { wave: 'triangle', at: 0.39, from: 932, to: 932, seconds: 0.12, attack: 0.006, level: 0.1 },
  ],
  won: [
    { wave: 'triangle', from: 392, to: 392, seconds: 0.16, level: 0.15 },
    { wave: 'triangle', at: 0.15, from: 523, to: 523, seconds: 0.16, level: 0.15 },
    { wave: 'triangle', at: 0.3, from: 659, to: 659, seconds: 0.16, level: 0.15 },
    { wave: 'triangle', at: 0.48, from: 784, to: 784, seconds: 0.8, level: 0.15 },
    { wave: 'sine', at: 0.48, from: 196, to: 196, seconds: 0.8, level: 0.14 },
  ],
  lost: [
    { wave: 'triangle', from: 330, to: 311, seconds: 0.3, level: 0.15 },
    { wave: 'triangle', at: 0.3, from: 262, to: 247, seconds: 0.3, level: 0.15 },
    { wave: 'triangle', at: 0.6, from: 196, to: 98, seconds: 0.8, level: 0.16 },
  ],
};

/** How long a cue lasts: to the end of its last layer. */
export function cueSeconds(name: CueName): number {
  return Math.max(...RECIPES[name].map((layer) => (layer.at ?? 0) + layer.seconds));
}

const SILENT = 0.0001;
const noiseByContext = new WeakMap<BaseAudioContext, AudioBuffer>();

/** A second of white noise, made once per context and shared by every layer that wants some. */
function noiseOf(context: BaseAudioContext): AudioBuffer {
  let buffer = noiseByContext.get(context);
  if (buffer === undefined) {
    buffer = context.createBuffer(1, context.sampleRate, context.sampleRate);
    const samples = buffer.getChannelData(0);
    for (let i = 0; i < samples.length; i += 1) samples[i] = Math.random() * 2 - 1;
    noiseByContext.set(context, buffer);
  }
  return buffer;
}

/** The last stage everything passes through, so that several cues at once squash rather than clip. */
export function createOutput(context: BaseAudioContext, into: AudioNode): AudioNode {
  const compressor = context.createDynamicsCompressor();
  compressor.threshold.value = -14;
  compressor.knee.value = 8;
  compressor.ratio.value = 8;
  compressor.attack.value = 0.003;
  compressor.release.value = 0.2;
  compressor.connect(into);
  return compressor;
}

export function playCue(context: BaseAudioContext, output: AudioNode, cue: Cue, when: number): void {
  const bend = 2 ** ((cue.pitch ?? 0) / 12);

  for (const layer of RECIPES[cue.name]) {
    const start = when + (layer.at ?? 0);
    const end = start + layer.seconds;

    const gain = context.createGain();
    gain.gain.setValueAtTime(SILENT, start);
    gain.gain.exponentialRampToValueAtTime(layer.level * (cue.strength ?? 1), start + (layer.attack ?? 0.008));
    gain.gain.exponentialRampToValueAtTime(SILENT, end);
    gain.connect(output);

    let source: AudioScheduledSourceNode;
    let frequency: AudioParam;
    if (layer.wave === 'noise') {
      const noise = context.createBufferSource();
      noise.buffer = noiseOf(context);
      noise.loop = true;
      const filter = context.createBiquadFilter();
      filter.type = layer.filter;
      filter.Q.value = layer.q;
      noise.connect(filter).connect(gain);
      source = noise;
      frequency = filter.frequency;
    } else {
      const oscillator = context.createOscillator();
      oscillator.type = layer.wave;
      oscillator.connect(gain);
      source = oscillator;
      frequency = oscillator.frequency;
    }

    frequency.setValueAtTime(layer.from * bend, start);
    frequency.exponentialRampToValueAtTime(layer.to * bend, end);
    source.start(start);
    source.stop(end);
  }
}
