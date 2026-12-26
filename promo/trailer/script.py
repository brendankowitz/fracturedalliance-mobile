"""Writes promo/trailer/script.md from shots.json, so that the script is only ever changed in one place. Usage: script.py"""
import json, os
HERE = os.path.dirname(os.path.abspath(__file__))
STILL = {'trip': 'ferry playground ruin'}
clock = lambda s: f'{int(s) // 60}:{int(s) % 60:02d}'
shots = json.load(open(f'{HERE}/shots.json', encoding='utf-8'))
total = sum(s.get('d', 0) for s in shots)
out = ['# The announcement trailer', '', '<!-- Written by promo/trailer/script.py from shots.json. Change that, not this. -->', '',
       f"Script and shot list, {clock(total)} long, for a wide screen. Spoken lines are the game's own, some of them shortened, except in the opening, the neighbours, the lie, the second call, the Elder's in shot 21b, and the ending.", '',
       '`promo/trailer/build.sh` makes every board again. Shots marked *play* are filmed from the game.', '',
       '**Do not give away:** who did it, who did not answer, the red handle on the engine desk, or which ending is chosen.']
at = 0
for s in shots:
    if 'act' in s:
        out += ['', '## ' + s['act'], '', s['note'], '', '| Shot | Time | Made from | Picture | Words | Sound |', '|---|---|---|---|---|---|']; continue
    made = {'opening': f"`opening.py {dict(gather='drift').get(s['img'], s['img'])}`", 'blender': f"`cine.py {STILL.get(s['img'], s['img'])}`", 'screen': f"`screen.py {s['img']}`", 'game': '*play*', 'titles': 'titles'}[s['src']]
    words = ' '.join(f'**{who}:** "{line}"' for who, line in s['say'])
    if 'title' in s: words = f"On screen: {s['title']}. {words}".strip()
    if 'card' in s: words = f"On screen: {s['card'].rstrip('.')}. {words}".strip()
    out.append(f"| {s.get('label', s['n'])} | {clock(at)} | {made} | {s['pic']} | {words} | {s['snd']} |"); at += s['d']
out += ['', '## Before it is published', '', '*Asteroid Alliance* and *Chelk* still need a proper trademark check. A trailer makes the name public, so that comes first.']
open(f'{HERE}/script.md', 'w', encoding='utf-8').write('\n'.join(out) + '\n')
