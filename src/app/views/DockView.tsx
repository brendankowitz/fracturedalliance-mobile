/** Pushing the harbour in: guard our edge, sound the siren, wait for the ferries, and push. One thumb does all of it. */
import type { ReactElement } from 'react';
import { HOT, SLOW } from '@game/approach';
import type { HarbourState } from '@game/harbour';
import { DECKS, FERRIES, nearest, type Push } from '@game/push';
import { spokenIn } from '../audio/speech';
import { useSpeech, useVoicesOf } from '../audio/useSpeech';
import { Icon } from '../components/icons';
import type { Session } from '../Session';
import { taleWords } from '../story/told';
import { BACK } from '../tells/harbour';
import { Afterwards, Gate } from './Gate';
import './joining.css';
import { Thumb, useKeys } from './thumb';
import type { View } from './view';

const thumb = new Thumb({
  at: ({ state: { harbour: { push } } }) => push?.aim ?? null,
  steer: (session, across) => { session.send({ type: 'swing', across }); },
  lean: (session, on) => { const { push } = session.state.harbour; if (push !== undefined && (on || push.on)) session.send({ type: 'drive', on }); },
});

/** Seconds that something said stays, before it is told again what to do. */
const SAID = 5;
const NAMES = { wren: 'Wren', odo: 'Odo', marlow: 'Marlow', crew: 'The crew' } as const;
/** What somebody says at this moment, if anybody does. Each has a moment of their own. */
function idIn({ phase, deck }: Push): string | null {
  return phase === 'clearing' && deck === 0 ? 'force-ferries' : phase === 'quiet' ? 'force-my-way' : phase !== 'pushing' ? null : (['force-dark', null, 'force-standing', 'force-kitchen'] as const)[deck] ?? null;
}
/** It stays for as long as it takes to say it. */
function saidIn(push: Push): string | null {
  const id = idIn(push);
  const line = id === null ? undefined : taleWords().TALE_ENDINGS.force.during.find(({ voiced }) => voiced?.includes(id));
  return line === undefined || push.since > Math.max(SAID, spokenIn(line.lines.join(' '))) ? null : `${NAMES[line.who as keyof typeof NAMES]}: “${line.lines.join(' ')}”`;
}
function wordsFor(push: Push): string {
  const { PUSHING } = taleWords(), { phase, heat, power, worked, hurried, lift } = push;
  switch (phase) {
    case 'clearing': return hurried > 0 && lift > 1.7 ? PUSHING.hurried[(hurried - 1) % PUSHING.hurried.length] ?? PUSHING.clearing : saidIn(push) ?? PUSHING.clearing;
    case 'pushing': return heat >= 1 ? PUSHING.hot : saidIn(push) ?? (power < 0.2 && worked > 0.02 ? PUSHING.rests : PUSHING.empty);
    case 'resting': return PUSHING.done;
    case 'quiet': return saidIn(push) ?? PUSHING.quiet;
    default: return PUSHING[phase];
  }
}

/** What our edge can still take, as so many lamps. */
function Edge({ push: { edge } }: { readonly push: Push }): ReactElement {
  return (
    <div className={`led tell ${edge <= 1 ? 'red' : edge <= 3 ? 'amber' : 'green'}`} data-testid="edge">
      <small>Our edge can take</small><b>{edge === 0 ? 'Nothing more' : `${edge} more ${edge === 1 ? 'hit' : 'hits'}`}</b>
    </div>
  );
}
/** How it is with the one thing that decides when to press. */
function Now({ push: { phase, inside, heat, speed, deck, gap } }: { readonly push: Push }): ReactElement {
  const at = `Deck ${String(Math.min(DECKS, deck + 1))} of ${String(DECKS)}`;
  if (phase === 'closing') return <div className={`led tell ${speed <= SLOW ? 'green' : 'amber'}`}><small>Speed</small><b>{speed <= SLOW ? 'Slow enough' : gap < 130 ? 'Too fast' : 'Fast'}</b></div>;
  if (phase !== 'pushing') return <div className="led tell amber" data-testid="inside"><small>{at}</small><b>{phase === 'siren' ? `${String(FERRIES[deck] ?? 0)} ferries in it` : inside === 0 ? 'The last one is out' : `${String(inside)} still in it`}</b></div>;
  return <div className={`led tell ${heat >= 1 ? 'red' : heat >= HOT ? 'amber' : 'green'}`} data-testid="heat"><small>{at}, heat</small><b>{heat >= 1 ? 'Too hot' : heat >= HOT ? 'Let it rest' : 'Fine'}</b><div className="bar hot thin"><i style={{ width: `${String(heat * 100)}%` }} /></div></div>;
}

/** What it has cost us, over all tries. Whatever was mended since is not damaged any more. */
function Cost({ session: { colony, state: { harbour: { toll } } } }: { readonly session: Session }): ReactElement | null {
  if (toll === undefined) return null;
  const { gone } = toll, damaged = colony.buildings.filter(({ id, hurt }) => hurt && toll.hurt.includes(id)).length, are = (n: number): string => (n === 1 ? 'is' : 'are');
  if (gone + damaged === 0) return <p>It has not cost us a single building.</p>;
  return <p>{gone > 0 && <><b className="red">{gone}</b> of our buildings {are(gone)} gone</>}{gone > 0 && damaged > 0 && ', and '}{damaged > 0 && <><b className="amber">{damaged}</b>{gone === 0 && ' of our buildings'} {are(damaged)} damaged</>}.</p>;
}
function Result({ session, push }: { readonly session: Session; readonly push: Push }): ReactElement {
  const all = FERRIES.reduce<number>((sum, n) => sum + n, 0);
  return (
    <div className="join">
      <div className="led" role="status" data-testid="whole">
        <h2>It is all one place now</h2>
        <p><b className="green">All {all} ferries</b> got away.{push.hurried > 0 && ` We pushed too soon ${push.hurried === 1 ? 'once' : `${String(push.hurried)} times`}, and they waited.`}</p>
        <Cost session={session} />
      </div>
      <button type="button" className="go whole" data-testid="look" onClick={() => { session.send({ type: 'stepOut' }); if (session.speed === 0) session.setSpeed(1); }}>Look around</button>
    </div>
  );
}

/** Everything on the picture swings the gun, and so does the big button while it is held. */
function DockPanel({ session }: { readonly session: Session }): ReactElement | null {
  const { push, phase: where, settled } = session.state.harbour;
  useKeys(thumb, session);
  if (where === 'gate') return <div className="gate"><Gate session={session} /></div>;
  if (settled) return <div className="gate after"><Afterwards session={session} /></div>;
  if (push === undefined) return null;
  const { phase, on, aim } = push;
  if (phase === 'resting') return <Result session={session} push={push} />;
  // A game that is opened again stands still, wherever it was left.
  if (session.speed === 0) return <div className="join"><button type="button" className="go whole" data-testid="go-on" onClick={() => { session.setSpeed(1); }}>Carry on</button></div>;
  if (phase === 'quiet') return null;
  const next = nearest(push), at = (n: number): string => `${String(50 + n * 44)}%`, met = next !== undefined && next.held > 0;
  return (
    <div className="join">
      <div className="row"><Edge push={push} /><Now push={push} /></div>
      <div className="wheel" {...thumb.on(session)} aria-hidden="true">
        {next !== undefined && <i className={`goal-mark ${met ? 'met' : ''}`} style={{ left: at(next.lane) }} />}<i className="knob gun" style={{ left: at(aim) }} />
      </div>
      {phase === 'siren' ? <button type="button" className="go whole hold" data-testid="siren" onClick={() => { session.send({ type: 'sound' }); }}>Sound the siren</button>
        : (
          <button type="button" className={`go ${phase === 'clearing' ? 'dim' : 'hot'} whole hold ${on ? 'pressed' : ''}`} data-testid={phase === 'closing' ? 'hold' : 'push'} {...thumb.onButton(session)}>
            {phase === 'closing' ? (on ? 'Holding back' : 'Hold to slow down') : phase === 'clearing' ? 'Wait for the ferries' : thumb.holds(session) && !on ? 'Lift your thumb, then push' : on ? 'Pushing' : 'Hold to push'}
          </button>
        )}
    </div>
  );
}
/** Whoever is here again reads why, for as long as we lie here. */
function atGate({ cutOff, tries, streets }: HarbourState): string {
  return cutOff === true ? taleWords().LINE.cutOff[Math.min(2, streets.filter((street) => street === 'open').length)] ?? '' : tries > 0 ? BACK : 'At the harbour gate';
}
function DockTop({ session }: { readonly session: Session }): ReactElement {
  const { push, settled } = session.state.harbour, id = push === undefined || session.speed === 0 || saidIn(push) === null ? null : idIn(push);
  useVoicesOf(push === undefined || settled ? null : taleWords().TALE_ENDINGS.force.during);
  useSpeech(id === null ? null : [id]);
  return <header className="metal join-top"><p className="led" role="status">{push !== undefined ? wordsFor(push) : !settled ? atGate(session.state.harbour) : session.state.harbour.end === 'force' ? 'Concord' : 'The harbour is open'}</p><button type="button" className="key small" aria-label="Menu" onClick={() => { session.setMenu(true); }}><Icon name="menu" /></button></header>;
}

export const dockView: View<'dock'> = {
  id: 'dock',
  scene: 'dock',
  Top: DockTop,
  Panel: DockPanel,
  drag(session, _scene, { from, to, phase }) { if (phase === 'move') thumb.pull(session, 'picture', from.x, to.x); else thumb.letGo(session, 'picture'); return null; },
};
