/** Draws the rock and everything on and above it. It reads the game's state and never changes it. */
import { Application, Container, Graphics, Sprite, Texture } from 'pixi.js';
import { CELLS, CRATERS, FLAT, TAU, cellAt, ground, turnBetween, type Point } from '@game/board';
import { effectHere, fits } from '@game/colony';
import { BUILD_TICKS, type Kind } from '@game/content';
import { hauler } from '@game/trade';
import { ALTITUDE, inPicture, targetsOver, TURRET } from '@game/raid';
import { colonyAt, finished, isEnemy, type Building, type Colony, type GameState, type Ship, type Side } from '@game/state';
import type { GameEvent } from '@game/systems';
import { frameFor, seamArt, sizeOf, TURNING, type Art, type Turning } from './art';
import { Effects } from './Effects';
import { motion } from './motion';
import { newSearch, search, type Search } from './searching';
import { DOCK, flybyPose, haulerPose, MOORING, odoPose } from './paths';
import { skyOf } from './pictures';
import type { Scene } from './scene';

export interface Look {
  /** The building being placed, and where. */
  readonly kind: Kind | null;
  readonly cell: number | null;
}
export type Tapped = { readonly type: 'cell'; readonly cell: number } | { readonly type: 'ship'; readonly ship: number } | { readonly type: 'away' };

const WIDE = 390;
/** What must stay in sight above the middle of the rock, for the hauler, and below it, for the nearest cell. */
const OVERHEAD = 246, BELOW = 118;

function place(sprite: Sprite, name: string): Sprite {
  const size = sizeOf(name);
  sprite.anchor.set(size.x / size.width, size.y / size.height);
  sprite.width = size.width;
  sprite.height = size.height;
  return sprite;
}

/** Ships whose engines burn orange. */
const WARM: readonly Turning[] = ['raider', 'gunship', 'odo', 'contempt'];
/** What a raider looks like, by who sent it. */
export const RAIDERS: Readonly<Record<Side, Turning>> = { us: 'raider', kryll: 'raider', hollum: 'odo', grund: 'grund', helion: 'helion' };
/** Who has sent ships to help us. They fly on our side, in their own colours. */
const lookOf = ({ hull, side }: Ship, helper: Side | null): Turning => (hull === 'raider' ? RAIDERS[side === 'us' ? helper ?? side : side] : hull);

export class Turned {
  readonly view = new Container();
  readonly shadow: Sprite;
  readonly #body: Sprite;
  readonly #jet: Sprite;
  readonly #frames: readonly Texture[];
  constructor(art: Art, name: Turning, scale = 1) {
    const size = TURNING[name];
    this.#frames = art.turning(name);
    this.#body = new Sprite(this.#frames[0] ?? Texture.EMPTY);
    this.#body.anchor.set(size.x / size.width, size.y / size.height);
    this.#body.width = size.width * scale;
    this.#body.height = size.height * scale;
    this.#jet = new Sprite(art.glow);
    this.#jet.anchor.set(0.5);
    this.#jet.blendMode = 'add';
    this.#jet.tint = WARM.includes(name) ? 0xff8a3a : 0x9fd8ff;
    this.#jet.width = this.#jet.height = size.width * scale * 0.42;
    this.shadow = new Sprite(art.glow);
    this.shadow.anchor.set(0.5);
    this.shadow.tint = 0x000000;
    this.shadow.width = size.width * scale * 0.85;
    this.shadow.height = size.width * scale * 0.5;
    this.view.addChild(this.#jet, this.#body);
    this.#reach = size.width * scale * 0.33;
  }
  readonly #reach: number;
  pose(x: number, y: number, heading: number, thrust: number): void {
    this.view.position.set(x, y);
    this.#body.texture = this.#frames[frameFor(heading)] ?? this.#body.texture;
    // The jet is always behind, whichever way the nose is.
    this.#jet.position.set(-Math.cos(heading) * this.#reach, -Math.sin(heading) * this.#reach * 0.79);
    this.#jet.alpha = thrust * (0.65 + Math.random() * 0.35);
  }
}

/** How far above the ground the middle of a turret's dome is. It is tilted about that point, or it would slide about on its base. */
const DOME = 14;
interface Stood { readonly view: Container; readonly body: Sprite; readonly head: Sprite | null; readonly scaffold: Sprite; readonly mask: Graphics; readonly mark: Graphics; readonly deep: Sprite; recoil: number; smoke: number; readonly search: Search }

/** One rock from above, and the sky over it. */
export class Board implements Scene<Look> {
  readonly #app: Application;
  readonly #art: Art;
  readonly #sky: Sprite;
  readonly #world = new Container();
  readonly #tiles = new Graphics();
  readonly #things = new Container({ sortableChildren: true });
  readonly #shadows = new Container();
  readonly #air = new Container();
  readonly #rounds = new Graphics();
  readonly #effects: Effects;
  readonly #rock: Sprite;
  readonly #craters = new Container();
  readonly #seams = new Map<number, Sprite>();
  readonly #stood = new Map<number, Stood>();
  readonly #ships = new Map<number, { turned: Turned; bar: Graphics; hp: number }>();
  readonly #hauler: Turned;
  readonly #beam = new Graphics();
  readonly #visitor: Turned;
  /** Odo's ship, where he deals with whoever is on the rock. */
  #odo: Turned | null = null;
  readonly #ghost: Sprite;
  /** Which rock of which game is laid out. */
  #laid = '';
  #look = '';
  #time = 0;
  #flashed = false;
  #shake = 0;
  #middle = 0;

  constructor(app: Application, art: Art) {
    this.#app = app;
    this.#art = art;
    this.#sky = new Sprite(art.still('sky-home'));
    this.#effects = new Effects(art);
    this.#hauler = new Turned(art, 'hauler');
    this.#visitor = new Turned(art, 'gunship');
    this.#ghost = new Sprite();
    this.#ghost.visible = false;
    this.#rounds.blendMode = this.#beam.blendMode = 'add';
    this.#rock = place(new Sprite(art.still('home')), 'home');
    this.#world.addChild(this.#rock, this.#craters, this.#tiles, this.#beam, this.#things, this.#shadows, this.#hauler.view, this.#air, this.#visitor.view, this.#rounds, this.#effects.view);
    app.stage.addChild(this.#sky, this.#world);
    this.resize(0, 0);
  }

  /** Fits the rock into what the panels above and below leave free. */
  resize(top: number, bottom: number): void {
    const { width, height } = this.#app.screen, free = height - top - bottom;
    const scale = Math.min(width / WIDE, Math.max(0.6, free / (OVERHEAD + BELOW)));
    this.#world.scale.set(scale);
    this.#world.x = width / 2;
    this.#middle = top + Math.max(free / 2, OVERHEAD * scale);
    this.#world.y = this.#middle;
    const cover = Math.max(width / WIDE, height / 844);
    this.#sky.width = WIDE * cover;
    this.#sky.height = 844 * cover;
    this.#sky.x = (width - this.#sky.width) / 2;
  }

  tap(x: number, y: number, colony: Colony): Tapped {
    const p = { x: (x - this.#world.x) / this.#world.scale.x, y: (y - this.#world.y) / this.#world.scale.y };
    const ship = targetsOver(colony).map((s) => ({ s, at: inPicture(s, s.high) }))
      .find(({ at }) => (at.x - p.x) ** 2 + (at.y - p.y) ** 2 < 32 ** 2);
    if (ship !== undefined) return { type: 'ship', ship: ship.s.id };
    // A little below the finger's point, because buildings stand up from their cell.
    const cell = cellAt(p.x, p.y + 5);
    return cell === null ? { type: 'away' } : { type: 'cell', cell };
  }

  events(state: GameState, rock: number, events: readonly GameEvent[]): void {
    const colony = colonyAt(state, rock);
    if (colony === undefined) return;
    for (const event of events) {
      if (!('rock' in event) || event.rock !== rock) continue;
      switch (event.type) {
        case 'placed': case 'scrapped': { const p = this.#top(event.cell); this.#effects.puff(p.x, p.y + 10, 46, 0.9); break; }
        case 'built': case 'repaired': { const p = this.#top(event.cell); this.#effects.sparks(p.x, p.y, 10, 34, 0x8fe8ff); this.#effects.flash(p.x, p.y, 90, 0x8fe8ff, 0.3); break; }
        case 'drilled': { const p = this.#top(event.cell); this.#effects.boom(p.x, p.y + 12, 26); this.#effects.puff(p.x, p.y + 14, 60, 1.5); this.#shake = 0.4; break; }
        case 'dug': { const p = this.#top(event.cell); this.#effects.sparks(p.x, p.y + 12, 4, 20, 0xffd98a); break; }
        case 'sold': {
          const vaults = colony.buildings.filter((b) => b.kind === 'vault' || b.kind === 'command'), store = vaults[state.shipped % vaults.length];
          const from = this.#top(store?.cell ?? 14);
          const to = hauler(state).docked ? { x: DOCK.x - 14 + (state.shipped % 4) * 10, y: DOCK.y + 6 } : MOORING;
          this.#effects.crate(this.#art.still(seamArt(event.ore)), from, to);
          break;
        }
        case 'boughtOre': case 'salvaged': {
          const from = event.type === 'salvaged' ? event.at : MOORING, vault = colony.buildings.find((b) => b.kind === 'vault' || b.kind === 'command');
          this.#effects.crate(this.#art.still(seamArt(event.ore)), from, this.#top(vault?.cell ?? 14));
          break;
        }
        case 'dry': { const p = this.#top(event.cell); this.#effects.puff(p.x, p.y + 10, 60, 1.6); break; }
        case 'fired': {
          this.#effects.flash(event.at.x, event.at.y, event.side === colony.owner ? 30 : 40, event.side === colony.owner ? 0xffc36a : 0xff4050, 0.1);
          const stood = event.building === null ? undefined : this.#stood.get(event.building);
          if (stood !== undefined) { stood.recoil = 1; stood.search.off = stood.search.to = 0; }
          break;
        }
        case 'shipHit': this.#effects.sparks(event.at.x, event.at.y, 3, 18, 0xffd08a); break;
        case 'missileDown': this.#effects.boom(event.at.x, event.at.y, 20); break;
        case 'shipDown': this.#effects.boom(event.at.x, event.at.y, 34); this.#shake = 0.5; break;
        case 'hit': case 'destroyed': {
          // The fire is on the side the shot came from.
          const p = this.#top(event.cell), dx = event.at.x - p.x, dy = event.at.y - p.y, far = Math.max(1, Math.sqrt(dx * dx + dy * dy));
          this.#effects.boom(p.x + (dx / far) * 9, p.y + (dy / far) * 9, event.type === 'hit' ? 22 : 40);
          this.#shake = event.type === 'hit' ? 0.7 : 1;
          break;
        }
        case 'shielded': { const p = this.#top(event.cell); this.#effects.shell(p.x, p.y + 14); break; }
        default: break;
      }
    }
  }
  #top(cell: number): Point { return inPicture(ground(cell), 18); }

  draw(state: GameState, rock: number, look: Look, part: number, dt: number): void {
    const colony = colonyAt(state, rock);
    if (colony === undefined) return;
    this.#time += dt;
    this.#layRock(state, colony);
    this.#layTiles(state, colony, look);
    this.#stand(state, colony, dt);
    this.#fly(colony, state.relations.helper, part);
    this.#visit(state, colony, part);
    this.#shoot(colony, part);
    this.#effects.update(dt);
    this.#shake = Math.max(0, this.#shake - dt * 3);
    this.#world.y = this.#middle + Math.sin(this.#time * 60) * (motion.calm ? 0 : this.#shake * 4);
  }

  #layRock(state: GameState, colony: Colony): void {
    const laid = `${state.seed}|${colony.rock}|${colony.owner}|${colony.site.craters.length}|${colony.site.seams.filter((seam) => seam !== null).length}`;
    if (this.#laid === laid) return;
    const sky = skyOf(state.condition);
    this.#art.later(sky).then((texture) => { if (this.#laid === laid && !this.#sky.destroyed) this.#sky.texture = texture; }, () => undefined);
    this.#laid = laid;
    for (const sprite of this.#seams.values()) sprite.destroy();
    for (const stood of this.#stood.values()) stood.view.destroy({ children: true });
    this.#seams.clear();
    this.#stood.clear();
    this.#show(this.#rock, colony.owner === 'us' ? 'home' : `rival-${colony.owner}`, 'home', laid);
    for (const old of this.#craters.removeChildren()) old.destroy();
    for (const cell of colony.site.craters.filter((c) => !CRATERS.includes(c))) {
      const hole = new Sprite(), p = inPicture(ground(cell));
      hole.position.set(p.x, p.y);
      this.#craters.addChild(hole);
      this.#show(hole, 'crater-new', 'crater-new', laid);
    }
    colony.site.seams.forEach((seam, cell) => {
      if (seam === null) return;
      const name = seamArt(seam), sprite = place(new Sprite(this.#art.still(name)), name), p = inPicture(ground(cell));
      sprite.position.set(p.x, p.y);
      sprite.zIndex = p.y * 10;
      this.#things.addChild(sprite);
      this.#seams.set(cell, sprite);
    });
  }

  /** Puts a picture on a sprite once it is here, unless another rock has been laid out in the meantime. */
  #show(sprite: Sprite, name: string, size: string, laid: string): void {
    if (name === 'home') { sprite.texture = this.#art.still(name); place(sprite, size); return; }
    this.#art.later(name).then((texture) => { if (this.#laid === laid && !sprite.destroyed) { sprite.texture = texture; place(sprite, size); } }, () => undefined);
  }

  #dish(cell: number, reach: number): Graphics {
    const p = inPicture(ground(cell)), w = 32 * 2 * reach, h = w * FLAT;
    return this.#tiles.poly([p.x, p.y - h, p.x + w, p.y, p.x, p.y + h, p.x - w, p.y]);
  }

  #layTiles(state: GameState, colony: Colony, look: Look): void {
    const key = `${look.kind ?? ''}|${look.cell ?? ''}|${colony.buildings.length}|${this.#laid}`;
    const p = look.cell === null ? null : inPicture(ground(look.cell));
    this.#ghost.visible = look.kind !== null && p !== null;
    if (p !== null) this.#ghost.y = p.y - 5 - 2 * Math.sin(this.#time * 4);
    if (key === this.#look) return;
    this.#look = key;
    this.#tiles.clear();
    if (look.kind !== null) {
      for (let cell = 0; cell < CELLS; cell += 1) {
        if (fits(state, colony, look.kind, cell)) this.#dish(cell, 0.45).fill({ color: 0xffc460, alpha: 0.2 }).stroke({ color: 0xffd68c, width: 1.8, alpha: 0.95 });
      }
    }
    if (look.cell === null || p === null) return;
    const kind = look.kind ?? colony.buildings.find((b) => b.cell === look.cell)?.kind;
    if (kind === 'turret') this.#tiles.ellipse(p.x, p.y, TURRET.range, TURRET.range * FLAT).fill({ color: 0x78f0dc, alpha: 0.08 }).stroke({ color: 0x96fae6, width: 1.6, alpha: 0.7 });
    if (kind === 'refinery' || kind === 'shield' || kind === 'habitat') this.#dish(look.cell, 1.48).fill({ color: 0x78f0dc, alpha: 0.07 }).stroke({ color: 0x96fae6, width: 1.6, alpha: 0.6 });
    this.#dish(look.cell, 0.49).fill({ color: 0x82f5e1, alpha: 0.28 }).stroke({ color: 0xb9fff0, width: 2.4 });
    if (look.kind !== null) {
      this.#ghost.texture = look.kind === 'turret' ? this.#art.still('turret_base') : this.#art.still(look.kind);
      place(this.#ghost, look.kind);
      this.#ghost.x = p.x;
      this.#ghost.zIndex = p.y * 10 + 2;
      this.#ghost.alpha = effectHere(state, colony, look.kind, look.cell).startsWith('Touches no') ? 0.6 : 0.88;
      this.#things.addChild(this.#ghost);
    }
  }

  #raise(b: Building): Stood {
    const view = new Container(), p = inPicture(ground(b.cell)), name = b.kind === 'turret' ? 'turret_base' : b.kind;
    const body = place(new Sprite(this.#art.still(name)), name), scaffold = place(new Sprite(this.#art.still('scaffold')), 'scaffold');
    const mask = new Graphics(), mark = new Graphics();
    let head: Sprite | null = null;
    if (b.kind === 'turret') {
      const size = TURNING.turret;
      head = new Sprite(this.#art.turning('turret')[0] ?? Texture.EMPTY);
      head.anchor.set(size.x / size.width, (size.y - DOME) / size.height);
      head.width = size.width;
      head.height = size.height;
    }
    view.position.set(p.x, p.y);
    view.zIndex = p.y * 10 + 1;
    // A second, smaller tower in front of the first shows a deep drill.
    const deep = place(new Sprite(this.#art.still('mine')), 'mine');
    deep.scale.set(deep.scale.x * 0.56, deep.scale.y * 0.56);
    deep.position.set(-19, 7);
    deep.visible = false;
    view.addChild(scaffold, body, deep);
    if (head !== null) view.addChild(head);
    view.addChild(mask, mark);
    this.#things.addChild(view);
    // Power is off, but nothing is broken.
    mark.circle(0, 0, 9).fill({ color: 0x10131c, alpha: 0.92 }).stroke({ color: 0xffb347, width: 1.6 })
      .poly([1.5, -6, -4, 1, -0.5, 1, -1.5, 6, 4, -1, 0.5, -1]).fill(0xffb347);
    mark.position.set(0, -52);
    return { view, body, head, scaffold, mask, mark, deep, recoil: 0, smoke: Math.random(), search: newSearch() };
  }

  #stand(state: GameState, colony: Colony, dt: number): void {
    const alive = new Set(colony.buildings.map((b) => b.id));
    for (const [id, stood] of this.#stood) {
      if (alive.has(id)) continue;
      stood.view.destroy({ children: true });
      this.#stood.delete(id);
    }
    for (const [cell, seam] of this.#seams) {
      const worked = colony.buildings.some((b) => b.cell === cell), p = inPicture(ground(cell)), size = sizeOf(seamArt('ember'));
      seam.position.set(p.x + (worked ? 17 : 0), p.y - (worked ? 5 : 0));
      seam.width = size.width * (worked ? 0.55 : 1.02);
      seam.height = size.height * (worked ? 0.55 : 1.02);
    }
    const busy = targetsOver(colony).length > 0;
    for (const b of colony.buildings) {
      let stood = this.#stood.get(b.id);
      if (stood === undefined) { stood = this.#raise(b); this.#stood.set(b.id, stood); }
      const done = Math.min(1, b.built / BUILD_TICKS), ready = finished(b);
      stood.scaffold.visible = !ready;
      stood.body.mask = ready ? null : stood.mask;
      stood.mask.visible = !ready;
      if (stood.head !== null) stood.head.visible = ready;
      if (!ready) {
        const line = -88 + 112 * (1 - done);
        stood.mask.clear().rect(-60, line, 120, 160).fill(0xffffff);
        if (Math.random() < dt * 14) { const p = inPicture(ground(b.cell)); this.#effects.sparks(p.x + (Math.random() - 0.5) * 34, p.y + line + 6, 2, 12, 0x8fd8ff); }
      }
      // What has stopped goes dull. What is damaged is scorched, and smokes.
      stood.body.tint = b.hurt ? 0x8d7468 : b.on || !ready ? 0xffffff : 0x8f94a6;
      stood.deep.visible = state.quick.deep.includes(b.id);
      stood.deep.tint = stood.body.tint;
      stood.mark.visible = ready && !b.hurt && !b.on;
      if (b.hurt) {
        stood.smoke += dt * 2.6;
        if (stood.smoke > 1) { stood.smoke = 0; const p = this.#top(b.cell); this.#effects.puff(p.x + 2, p.y - 6, 40, 1.9); this.#effects.flash(p.x, p.y + 6, 40, 0xff6a20, 0.45); }
      }
      if (stood.head !== null) {
        stood.recoil = Math.max(0, stood.recoil - dt * 9);
        const awake = ready && !b.hurt && b.on && b.restUntil <= state.tick && !(colony.owner === 'us' && state.rules.turretsNeedAlert && !colony.alert);
        search(stood.search, !awake ? 'still' : busy ? 'alarm' : motion.calm ? 'still' : 'idle', dt);
        const aim = b.aim + stood.search.off, frame = frameFor(aim);
        stood.head.texture = this.#art.turning('turret')[frame] ?? stood.head.texture;
        // The picture turns in steps of 15 degrees. The rest is made up by tilting it.
        stood.head.rotation = turnBetween(frame * (TAU / 24), aim) * FLAT;
        stood.head.tint = stood.body.tint;
        stood.head.position.set(-Math.cos(aim) * 3.5 * stood.recoil, -DOME - Math.sin(aim) * 3.5 * FLAT * stood.recoil);
      }
      if (b.kind === 'shield' && b.on && b.restUntil <= state.tick && Math.random() < dt * 1.6) { const p = this.#top(b.cell); this.#effects.flash(p.x, p.y - 14, 34, 0x59d8ff, 0.5); }
      // The tower stands still. Only the point of the drill is busy.
      if (b.kind === 'mine' && b.on && !colony.alert && !motion.calm) {
        const pit = inPicture(ground(b.cell), 3);
        if (Math.random() < dt * 0.7) { this.#effects.ember(pit.x, pit.y, 28, 0xffa844, 1.8); this.#effects.sparks(pit.x, pit.y, 2, 11, 0xffc46a); }
        if (Math.random() < dt * 0.3) this.#effects.puff(pit.x + 5, pit.y, 13, 1.5);
      }
    }
  }

  #fly(colony: Colony, helper: Side | null, part: number): void {
    const alive = new Set(colony.ships.map((s) => s.id));
    for (const [id, ship] of this.#ships) {
      if (alive.has(id)) continue;
      ship.turned.view.destroy({ children: true });
      ship.turned.shadow.destroy();
      ship.bar.destroy();
      this.#ships.delete(id);
    }
    for (const ship of colony.ships) {
      let shown = this.#ships.get(ship.id);
      if (shown === undefined) {
        shown = { turned: new Turned(this.#art, lookOf(ship, helper), ship.side === 'us' ? 0.8 : 0.86), bar: new Graphics(), hp: ship.hp };
        this.#shadows.addChild(shown.turned.shadow);
        this.#air.addChild(shown.turned.view, shown.bar);
        this.#ships.set(ship.id, shown);
      }
      this.#poseShip(ship, shown, part, isEnemy(colony, ship), colony.focus === ship.id);
    }
  }
  #poseShip(ship: Ship, shown: { turned: Turned; bar: Graphics; hp: number }, part: number, enemy: boolean, marked: boolean): void {
    const step = (ship.speed / 30) * part, x = ship.x + Math.cos(ship.heading) * step, y = (ship.y + Math.sin(ship.heading) * step) * FLAT;
    shown.turned.pose(x, y - ALTITUDE, ship.heading, 1);
    // The shadow only falls on the rock, not on space.
    shown.turned.shadow.position.set(x, y);
    shown.turned.shadow.alpha = Math.max(0, 0.5 - Math.max(0, Math.abs(ship.x) + Math.abs(ship.y) - 170) / 70);
    if (!enemy) return;
    shown.bar.position.set(x, y - ALTITUDE - 40);
    shown.bar.clear().rect(-17, 0, 34, 5).fill({ color: 0, alpha: 0.7 }).rect(-16, 1, 32 * Math.max(0, ship.hp / shown.hp), 3).fill(0xff6a50);
    if (marked) shown.bar.circle(0, 40, 34).stroke({ color: 0xffb347, width: 2.4 });
  }

  #visit(state: GameState, colony: Colony, part: number): void {
    // Only Anvil has visitors.
    const home = colony.rock === 0, pose = home ? haulerPose(state, part) : null;
    this.#hauler.view.visible = pose !== null;
    this.#beam.clear();
    if (pose !== null) {
      this.#hauler.pose(pose.x, pose.y, pose.heading, pose.thrust);
      if (pose.thrust === 0) {
        for (let n = 0; n < 9; n += 1) {
          const k = 1 - n / 9;
          this.#beam.poly([DOCK.x - 26 * k, DOCK.y + 14, DOCK.x + 26 * k, DOCK.y + 14, 4 + 62 * k, -10, 4 - 62 * k, -10]).fill({ color: 0xffd68c, alpha: 0.02 });
        }
      }
    }
    const odo = home ? odoPose(state, part) : null;
    if (this.#odo !== null) this.#odo.view.visible = odo !== null;
    if (odo !== null) {
      if (this.#odo === null) { this.#odo = new Turned(this.#art, 'odo'); this.#air.addChild(this.#odo.view); }
      this.#odo.pose(odo.x, odo.y, odo.heading, odo.thrust);
    }
    const visitor = home ? flybyPose(state, part) : null;
    this.#visitor.view.visible = visitor !== null;
    if (visitor === null) { this.#flashed = false; return; }
    this.#visitor.pose(visitor.x, visitor.y, visitor.heading, visitor.thrust);
    if (visitor.flash && !this.#flashed) {
      this.#flashed = true;
      this.#effects.flash(visitor.x + Math.cos(visitor.heading) * 44, visitor.y + Math.sin(visitor.heading) * 34, 520, 0xffffff, 0.5);
    }
  }

  #shoot(colony: Colony, part: number): void {
    this.#rounds.clear();
    for (const shot of colony.shots) {
      const p = Math.min(1, (shot.age + part) / shot.life), back = Math.max(0, p - 0.34);
      const at = (q: number): Point => ({ x: shot.from.x + (shot.to.x - shot.from.x) * q, y: shot.from.y + (shot.to.y - shot.from.y) * q });
      const a = at(back), b = at(p), color = shot.side === colony.owner ? 0xffa64a : 0xff3a50;
      this.#rounds.moveTo(a.x, a.y).lineTo(b.x, b.y).stroke({ color, width: 6, alpha: 0.35, cap: 'round' });
      this.#rounds.moveTo(a.x, a.y).lineTo(b.x, b.y).stroke({ color: 0xfff3d6, width: 2, cap: 'round' });
    }
  }

  destroy(): void {
    for (const view of [this.#sky, this.#world]) { this.#app.stage.removeChild(view); view.destroy({ children: true }); }
  }
}
