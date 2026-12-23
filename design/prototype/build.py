#!/usr/bin/env python3
"""Writes the design canvas (one .dc.html a screen) from the markup below. Usage: build.py <canvas root> [sprite folder]"""
import base64, json, sys, pathlib, shutil, datetime
here = pathlib.Path(__file__).parent; out = pathlib.Path(sys.argv[1]) / 'project'; out.mkdir(parents=True, exist_ok=True)
def nav(on):
    items = [('Scan','Scanner'),('Rock','Main'),('Fleet','Fleet'),('Trade','Trade'),('Comms','Contacts')]
    ico = {'Scan':'<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="4"/><path d="M12 12 18 5.5"/>','Rock':'<path d="M3 9.5 12 5l9 4.5-9 4.5zM3 9.5 6 15l6 5 6-5 3-5.5M12 14v6"/>','Fleet':'<path d="M12 2.5 14.5 11 21 17v2l-6.5-2L12 21l-2.5-4L3 19v-2l6.500-6z"/>','Trade':'<path d="M4 8h14l-3.500-3.500M20 16H6l3.500 3.500"/>','Comms':'<path d="M4 5h16v11h-9l-4 4v-4H4zM8 9h8M8 12h5"/>'}
    return '<nav class="nav" aria-label="Views">' + ''.join(f'<a class="key{" on" if n==on else ""}" href="{f}.dc.html"><svg viewBox="0 0 24 24" aria-hidden="true">{ico[n]}</svg>{n}</a>' for n,f in items) + '</nav>'
def top(date, name, right, strip=''):
    return f'<header class="metal top col"><div class="row"><div class="led date">{date}</div><div class="led blue grow">{name}</div>{right}</div>{strip}</header>'
STAT = '<div class="led row pale sm" style="justify-content: space-between"><span>Power <b class="green">{p}</b></span><span>Crew <b class="green">{c}</b></span><span>Air <b class="green">{a}</b></span><span>Ore <b class="amber">{o}</b></span></div>'
CR = '<div class="led amber">{} cr</div>'
def page(name, title, body, scene=None, ch=844, cls=None):
    logic = cls or f'''class Component extends DCLogic {{
  paint = (el) => {{ if (!el || this.done || !window.FA) return; this.done = true; const go = () => FA.scenes.{scene}(FA.fit(el, 390, {ch}), 390, {ch}, 1); go(); Promise.all([FA.load(...FA.NEED.{scene}), document.fonts && document.fonts.load('600 13px "Chakra Petch"')]).then(go, go); }};
  renderVals() {{ return {{ paint: this.paint }}; }}
}}'''
    canvas = '' if cls and '<canvas' in body else f'<canvas ref="{{{{ paint }}}}" aria-hidden="true" style="width: 390px; height: {ch}px"></canvas>'
    html = f'''<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<title>{title}</title>
<script src="./support.js"></script>
<link rel="stylesheet" href="./fa.css">
<script src="./art.js"></script>
<script src="./kit.js"></script>
<script src="./scenes.js"></script>
<script src="./demo.js"></script>
</head>
<body>
<x-dc>
<helmet>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Chakra+Petch:wght@600;700&display=swap">
<style>
body{{margin:0}}
</style>
</helmet>
<div class="fa" style="width: 390px; height: 844px">
{canvas}
{body}
</div>
</x-dc>
<script type="text/x-dc" data-dc-script data-props='{{"$preview":{{"width":390,"height":844}}}}'>
{logic}
</script>
</body>
</html>
'''
    (out / f'{name}.dc.html').write_text(html)
LOOP = '''  canvas = (el) => { if (!el || this.el === el || !window.FA) return; this.el = el; this.c = FA.fit(el, 390, 844); this.g.draw(this.c); FA.load(...this.need).then(() => this.g.draw(this.c)); };
  point = (e) => { const r = this.el.getBoundingClientRect(); return [(e.clientX - r.left) * 390 / r.width, (e.clientY - r.top) * 844 / r.height]; };
  wake() { if (this.g.draw && this.c) this.g.draw(this.c); this.forceUpdate(); if (!this.raf && this.g.running) { this.last = performance.now(); this.raf = requestAnimationFrame(this.tick); } }
  tick = (now) => { const dt = Math.min(.05, (now - this.last) / 1000); this.last = now; this.g.step(dt); this.g.draw(this.c); if (now - (this.ui || 0) > 200) { this.ui = now; this.forceUpdate(); } this.raf = this.g.running ? requestAnimationFrame(this.tick) : 0; };
  componentWillUnmount() { cancelAnimationFrame(this.raf); }
'''
page('Main', 'Colony', '''<canvas ref="{{ canvas }}" onPointerDown="{{ tap }}" role="img" aria-label="Your asteroid, seen from above. Tap ground to place a building." style="width: 390px; height: 844px"></canvas>
<header class="metal top col"><div class="row"><div class="led date">Day {{ day }}</div><div class="led blue grow">Anvil</div><div class="led amber">{{ credits }} cr</div><button class="key" style="width: 62px; height: 40px" onClick="{{ pause }}">{{ pauseLabel }}</button></div>
<div class="led row pale sm" style="justify-content: space-between"><span>Power <b class="green">{{ power }}</b></span><span>Crew free <b class="green">{{ crew }}</b></span><span>Crates <b class="amber">{{ crates }}</b></span></div></header>
<section class="metal bot col"><div class="row" style="align-items: stretch"><p class="led grow amber" role="status" style="min-height: 58px; display: flex; align-items: center">{{ note }}</p>
<sc-if value="{{ showGo }}" hint-placeholder-val="{{ false }}"><button class="{{ goClass }}" onClick="{{ go }}" style="width: 128px">{{ goLabel }}</button></sc-if></div>
<div class="tray"><sc-for list="{{ kinds }}" as="k" hint-placeholder-count="5"><button class="{{ k.cls }}" onClick="{{ k.pick }}"><img src="{{ k.icon }}" alt="">{{ k.name }}<span class="amber">{{ k.cost }}</span></button></sc-for></div>
''' + nav('Rock') + '</section>', cls='''class Component extends DCLogic {
  need = window.FA ? FA.NEED.colony : [];
  g = window.FA ? new FA.Colony() : { note: '', ships: [] };
''' + LOOP + '''  tap = (e) => { this.g.tap(...this.point(e)); this.wake(); };
  go = () => { const g = this.g; g.running = true; if (g.cell) g.build(); else if (g.ships.length) { g.alert = !g.alert; g.note = g.alert ? 'Red alert: mines stop, turrets fire twice as fast.' : 'Alert off. Mines are digging again.'; } else if (g.dock) g.sell(); this.wake(); };
  pause = () => { this.g.running = !this.g.running; this.wake(); };
  renderVals() { const g = this.g; if (!window.FA) return { kinds: [], note: 'Loading' }; const bad = g.cell ? g.problem() : ''; const go = g.cell ? bad || 'Build ' + FA.BUILD[g.kind].cost : g.ships.length ? (g.alert ? 'Stand down' : 'Red alert') : g.dock && g.crates ? `Load ${g.crates} for ${g.crates * 72}` : '';
    return { canvas: this.canvas, tap: this.tap, go: this.go, pause: this.pause, pauseLabel: g.running ? 'Pause' : 'Play', day: Math.floor(g.day), credits: g.credits.toLocaleString('en-US'), power: g.power, crew: g.crew, crates: g.crates, note: g.note, showGo: !!go, goLabel: go, goClass: 'go' + (bad ? ' dim' : !g.cell && g.ships.length ? ' hot' : ''),
      kinds: Object.entries(FA.BUILD).map(([k, d]) => ({ name: d.name, cost: d.cost, icon: FA.src('icon-' + k), cls: 'card' + (g.kind === k ? ' on' : ''), pick: () => { g.choose(k); g.running = true; this.wake(); } })) }; }
}''')
page('Barrage', 'Missile barrage', '''<canvas ref="{{ canvas }}" onPointerDown="{{ down }}" onPointerMove="{{ move }}" onPointerUp="{{ up }}" role="img" aria-label="The rival asteroid. Drag across it to draw where the missiles land." style="width: 390px; height: 844px"></canvas>
<header class="metal top col"><div class="row"><div class="led date">Day 41</div><div class="led red grow">Tribunal, Kryll</div><a class="key" href="Scanner.dc.html" style="width: 66px; height: 40px">Back</a></div></header>
<section class="metal bot col"><p class="led amber" role="status" style="min-height: 58px; display: flex; align-items: center">{{ note }}</p>
<div class="tray"><button class="card on"><img src="./art/icon-scatter.webp" alt="">Scatter<span class="amber">7 loaded</span></button><button class="card on"><img src="./art/icon-blast.webp" alt="">Blast<span class="amber">3 loaded</span></button><button class="card"><img src="./art/icon-burner.webp" alt="">Burner<span class="amber">2</span></button><button class="card"><img src="./art/icon-breaker.webp" alt="">Breaker<span class="amber">1</span></button><button class="card"><img src="./art/icon-decoy.webp" alt="">Decoy<span class="amber">4</span></button></div>
<button class="{{ cls }}" onClick="{{ fire }}" style="min-height: 58px; font-size: 19px">{{ label }}</button></section>''', cls='''class Component extends DCLogic {
  need = window.FA ? FA.NEED.barrage : [];
  g = window.FA ? new FA.Barrage() : { line: [] };
''' + LOOP + '''  down = (e) => { e.currentTarget.setPointerCapture && e.currentTarget.setPointerCapture(e.pointerId); this.g.down(...this.point(e)); this.wake(); };
  move = (e) => { if (this.g.drag) { this.g.move(...this.point(e)); this.g.draw(this.c); } };
  up = () => { this.g.up(); this.wake(); };
  fire = () => { this.g.fire(); this.wake(); };
  renderVals() { const g = this.g; const over = g.fired && !g.fly.length;
    return { canvas: this.canvas, down: this.down, move: this.move, up: this.up, fire: this.fire, cls: g.fired ? 'go dim' : 'go hot', label: over ? 'Reload' : g.fired ? 'Missiles away' : 'Launch 10 missiles', note: over ? `${g.hits} buildings hit. ${g.stopped} missiles shot down.` : g.fired ? 'Their turrets are picking some off.' : 'Drag across the rock to draw the strike.' }; }
}''')
page('Scanner', 'Belt scanner', top('Day 34','Sector 7',CR.format('6,240')) + '''<section class="metal bot col"><div class="led col" style="gap: 6px"><div class="row" style="justify-content: space-between"><h1>Tribunal</h1><span class="red">Kryll, hostile</span></div>
<p class="pale">9 buildings seen, 3 turrets. Strike group arrives in 4 days.</p><div class="row sm pale" style="justify-content: space-between"><span>Mass <b class="amber">Heavy</b></span><span>Shield <b class="green">None</b></span><span>Scanned <b class="amber">70%</b></span></div></div>
<div class="row"><button class="go hot grow">Send fleet</button><a class="go grow" href="Barrage.dc.html">Missiles</a><button class="go dim grow">Scan</button></div>''' + nav('Scan') + '</section>', scene='scanner')
page('Fleet', 'Ship fitting', top('Day 27','Space dock',CR.format('8,900')) + '''
<section class="metal bot col"><div class="led col" style="gap: 6px"><div class="row" style="justify-content: space-between"><h1>Bastion</h1><span class="amber">2,400 cr, 6 days</span></div>
<div class="row sm pale" style="justify-content: space-between"><span>Hull <i class="pip on"></i><i class="pip on"></i><i class="pip on"></i><i class="pip on"></i><i class="pip"></i></span><span>Guns <i class="pip on"></i><i class="pip on"></i><i class="pip on"></i><i class="pip"></i><i class="pip"></i></span><span>Speed <i class="pip on"></i><i class="pip"></i><i class="pip"></i><i class="pip"></i><i class="pip"></i></span></div>
<p class="pale">Drag a part onto a mount. One mount is empty.</p></div>
<div class="tray"><button class="card on"><img src="./art/icon-turret.webp" alt="">Twin gun<span class="amber">180</span></button><button class="card"><img src="./art/icon-scatter.webp" alt="">Rack<span class="amber">260</span></button><button class="card"><img src="./art/icon-shield.webp" alt="">Shield<span class="amber">340</span></button><button class="card"><img src="./art/icon-reactor.webp" alt="">Overdrive<span class="amber">220</span></button><button class="card"><img src="./art/icon-breaker.webp" alt="">Drill ram<span class="amber">410</span></button></div>
<div class="row"><button class="card hull"><img src="./art/icon-scout.webp" alt="Scout"></button><button class="card hull"><img src="./art/icon-fighter.webp" alt="Fighter"></button><button class="card hull on"><img src="./art/icon-bastion.webp" alt="Bastion"></button><button class="go grow" style="height: 70px">Build ship</button></div>''' + nav('Fleet') + '</section>', scene='fitting')
page('Battle', 'Fleet battle', top('Day 36','Anvil under attack','<button class="key" style="width: 66px; height: 40px">Pause</button>') + '''<section class="metal bot col"><div class="led col" style="gap: 6px"><div class="row" style="justify-content: space-between"><span class="green">Your fleet <i class="pip on"></i><i class="pip on"></i><i class="pip on"></i><i class="pip on"></i></span><span class="red">Kryll <i class="pip bad"></i><i class="pip bad"></i><i class="pip bad"></i><i class="pip"></i><i class="pip"></i></span></div><p class="pale">Tap a ship to focus fire. Drag to pull the fleet back.</p></div>
<div class="row"><button class="go hot grow">Red alert</button><button class="go grow">Fire racks</button><button class="go dim grow">Withdraw</button></div></section>''', scene='battle')
page('Trade', 'Transporter', top('Day 24','Transporter docked',CR.format('3,180')) + '''<section class="metal bot col"><div class="row" style="align-items: stretch"><div class="led grow"><p class="pale">Flick crates up to load them.</p><p class="sm amber">Leaves in 18 seconds</p></div><div class="led" style="text-align: right"><p class="sm pale">In the hold</p><p class="big green">1,046 cr</p></div></div>
<div class="led col" style="gap: 2px"><div class="row" style="min-height: 48px"><img src="./art/icon-seam-asteros.webp" alt="" width="42" height="42"><span class="grow pale">Asteros <span class="sm amber">8 crates</span></span><svg width="84" height="30" viewBox="0 0 84 30" role="img" aria-label="Price rising"><polyline points="2,24 16,20 30,22 44,14 58,16 72,7 82,4" fill="none" stroke="#8fe8b8" stroke-width="3" stroke-linejoin="round" stroke-linecap="round"/></svg><span class="green" style="width: 44px; text-align: right">94</span></div>
<div class="row" style="min-height: 48px"><img src="./art/icon-seam-crystalite.webp" alt="" width="42" height="42"><span class="grow pale">Crystalite <span class="sm amber">5 crates</span></span><svg width="84" height="30" viewBox="0 0 84 30" role="img" aria-label="Price falling"><polyline points="2,5 16,8 30,6 44,15 58,18 72,22 82,25" fill="none" stroke="#ff8f7d" stroke-width="3" stroke-linejoin="round" stroke-linecap="round"/></svg><span class="red" style="width: 44px; text-align: right">162</span></div>
<div class="row" style="min-height: 48px"><img src="./art/icon-seam-selenium.webp" alt="" width="42" height="42"><span class="grow pale">Selenium <span class="sm amber">12 crates</span></span><svg width="84" height="30" viewBox="0 0 84 30" role="img" aria-label="Price steady"><polyline points="2,15 16,13 30,16 44,14 58,15 72,13 82,14" fill="none" stroke="#a9bcff" stroke-width="3" stroke-linejoin="round" stroke-linecap="round"/></svg><span class="blue" style="width: 44px; text-align: right">38</span></div></div>
''' + nav('Trade') + '</section>', scene='trade')
def contact(y, who, clan, trust, bad, mood, act):
    pips = ''.join(f'<i class="pip{" bad" if n < trust and bad else " on" if n < trust else ""}"></i>' for n in range(5))
    return f'<div class="col" style="position: absolute; left: 204px; right: 14px; top: {y}px; height: 215px; justify-content: center; gap: 7px"><div><h1>{who}</h1><p class="sm">{clan}</p></div><p class="sm pale">{mood}</p><p class="sm pale">Trust {pips}</p>{act}</div>'
page('Contacts', 'Comms', contact(92, 'Magistrate Vex', 'Kryll', 1, True, 'Calling you now, about noise.', '<a class="go hot" href="Comms.dc.html">Answer</a>') + contact(310, 'Uncle Odo', 'Motkaj', 3, False, 'Wants quazinc. Pays over the odds.', '<button class="go">Make a deal</button>') + contact(528, 'The Elder', 'Brakkat', 4, False, 'Truce holds for 22 more days.', '<button class="go dim">Call</button>') + top('Day 29','Comms',CR.format('3,410')) + '<section class="metal bot col">' + nav('Comms') + '</section>', scene='contacts')
page('Comms', 'Incoming call', '''<div style="position: absolute; left: 0; right: 0; top: 440px; bottom: 0; background: #0b0d14"></div>''' + top('Day 29','Incoming call','<div class="led red">Kryll</div>') + '''<section class="metal bot col"><div class="led col" style="gap: 6px"><div class="row" style="justify-content: space-between"><h1>Magistrate Vex</h1><span class="sm red">Trust <i class="pip bad"></i><i class="pip"></i><i class="pip"></i><i class="pip"></i><i class="pip"></i></span></div>
<p class="pale">Your refinery has been weighed and found loud. Pay the noise fine, or my fleet will deliver the verdict in person.</p></div>
<button class="go" style="min-height: 58px">Pay 600 cr<span class="sm">No raids for 20 days</span></button>
<button class="go" style="min-height: 58px">Offer 6 crystalite a month<span class="sm">Signs a truce. Trust goes up</span></button>
<button class="go hot" style="min-height: 58px">Laugh and hang up<span class="sm">Raid within 5 days. Motkaj will like it</span></button>''' + nav('Comms') + '</section>', scene='comms', ch=460)
page('Burn', 'Ramming run', top('Day 58','Anvil, under way','<div class="led red">Impact 9 s</div>') + '''<section class="metal bot col"><div class="led col" style="gap: 6px"><div class="row" style="justify-content: space-between"><h1>Brace for Tribunal</h1><span class="amber">3 engines</span></div><div class="row sm pale" style="justify-content: space-between"><span>Your damage <b class="green">4 to 6 buildings</b></span><span>Theirs <b class="red">All of it</b></span></div></div>
<div class="row"><button class="go hot grow" style="min-height: 58px; font-size: 18px">Hold to overburn</button><button class="go dim" style="width: 118px; min-height: 58px">Veer off</button></div></section>''', scene='burn')
page('Keep', 'Contract won', top('Day 61','Contract won','<div class="led amber">+4,000 cr</div>') + '''<section class="metal bot col"><div class="led"><h1>Tribunal is rubble</h1><p class="pale">Keep one blueprint for the rest of this charter.</p></div>
<button class="card wide"><img src="./art/icon-turret.webp" alt=""><span class="grow"><span class="amber" style="font-size: 17px">Hungry guns</span>Turrets use no power, but fire only on red alert.</span></button>
<button class="card wide on"><img src="./art/icon-scatter.webp" alt=""><span class="grow"><span class="amber" style="font-size: 17px">Split warheads</span>Scatter missiles split again. Silos hold 4, not 6.</span></button>
<button class="card wide"><img src="./art/icon-engine.webp" alt=""><span class="grow"><span class="amber" style="font-size: 17px">Cold start</span>Engines light at once, and the first burn is free.</span></button>
<a class="go" href="Scanner.dc.html" style="min-height: 56px; font-size: 18px">Keep split warheads</a></section>''', scene='keep')
if len(sys.argv) > 2:
    art = pathlib.Path(sys.argv[2]); shutil.copytree(art, out / 'art', dirs_exist_ok=True)
    # The canvas rewrites paths written in markup but not ones set from script, so scripts get their sprites inline.
    data = {f.stem: f'data:image/{"jpeg" if f.suffix == ".jpg" else "webp"};base64,' + base64.b64encode(f.read_bytes()).decode() for f in sorted(art.iterdir()) if f.stem != 'metal'}
    (out / 'art.js').write_text('window.FA_ART = ' + json.dumps(data) + ';\n')
for f in ('kit.js','scenes.js','demo.js','fa.css'): shutil.copy(here / f, out / f)
order = ['Main','Scanner','Fleet','Trade','Contacts','Comms','Barrage','Battle','Burn','Keep']; titles = ['Colony: playable','Scanner: explore and plot','Ship fitting','Transporter','Comms: the neighbours','Incoming call','Missile barrage: playable','Fleet battle','Ramming run','Contract won']
boards = {f'{n}.dc.html': {'x': (i%6 if i<6 else i-6)*470, 'y': (i//6)*1290, 'w': 390, 'h': 844, 'title': titles[i], 'radius': 36, **({'is_interactive': True} if n in ('Main','Barrage') else {})} for i,n in enumerate(order)}
(out/'canvas.json').write_text(json.dumps({'v':3,'createdOnFiles':{'v':1,'at':datetime.datetime.now(datetime.timezone.utc).strftime('%Y-%m-%dT%H:%M:%SZ')},'title':'Fractured Alliance mobile','launch':{'view':'canvas'},'pages':[],'boards':boards,'order':list(boards),'notes':{'run':{'x':0,'y':-260,'text':'Run the rock','kind':'title1','maxW':2740},'war':{'x':0,'y':1030,'text':'Go to war','kind':'title1','maxW':1800}},'designSystems':[]}, indent=1))
