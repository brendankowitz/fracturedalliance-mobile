import { it } from 'vitest';
import { appendFileSync } from 'node:fs';
import { newGame } from '@game/newGame';
import { promise } from '@game/belt';
import { dayOf } from '@game/state';
import { play } from './player';
import { EVERY, GOOD_TURRETS, SOME_TURRETS, talker, tendSecond } from './people';
it('x', () => { for (const [l, list] of [['good', GOOD_TURRETS], ['some', SOME_TURRETS]] as const) for (const lent of [true, false]) for (const seed of [1, 2, 3]) { const s = newGame('4', seed), m = talker(EVERY, true); if (lent) promise(s); let made = 0, ref = 0, due: number | null = null, out = ''; const p = play(s, list, 0.5, true, Infinity, { ...m, manage(st) { const d = st.relations.demands; m.manage(st); tendSecond(st); if (due !== null && d.due === null || d.made > made && d.due === null) { out += ` ${d.made}${d.refused > ref ? 'R' : 'P'}@${dayOf(st)}(t${st.relations.trust.kryll}${st.relations.truce.kryll !== null ? 'T' : ''} cr${Math.round(st.credits)})`; ref = d.refused; } made = d.made; due = d.due; } }); appendFileSync('agent-working/dbg.txt', `${l} lent=${lent} ${seed} ${s.result} ${p.day} ship${s.shipped}:${out}\n`); } });
