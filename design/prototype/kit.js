/* Fractured Alliance runtime art: baked sprites, the board's geometry, and the few things drawn live.
 * Sprites come from tools/models, already lit from the upper left. Nothing here paints a building. */
(function (root) {
  const TW = 64, TH = 40, N = 6, TAU = Math.PI * 2;
  const iso = (i, j) => [(i - j) * TW / 2, (i + j) * TH / 2], cellAt = (i, j) => iso(i - (N - 1) / 2, j - (N - 1) / 2);
  function pick(x, y) { const a = x / (TW / 2), b = y / (TH / 2); return [Math.round((a + b) / 2 + (N - 1) / 2), Math.round((b - a) / 2 + (N - 1) / 2)]; }
  function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  const KINDS = ['command', 'habitat', 'life', 'solar', 'reactor', 'mine', 'refinery', 'vault', 'turret', 'shield', 'silo', 'engine', 'scaffold'];
  // name: [width, height, origin x, origin y] in board pixels
  const SIZE = { home: [480, 540, 240, 200], rival: [480, 540, 240, 200], scout: [70, 70, 35, 41], fighter: [90, 100, 45, 56], bastion: [110, 170, 55, 91], raider: [90, 90, 45, 51], gunship: [150, 160, 75, 86], hauler: [170, 140, 85, 82], bell: [60, 72, 30, 14] };
  for (const k of KINDS) SIZE[k] = [104, 128, 52, 94];
  for (const k of ['blast', 'scatter', 'burner', 'breaker', 'decoy']) SIZE[k] = [60, 72, 30, 36];
  for (const k of ['selenium', 'asteros', 'crystalite', 'quazinc']) SIZE['seam-' + k] = [80, 80, 40, 52];
  for (const k of ['wild', 'ally', 'kryll', 'motkaj']) SIZE['pebble-' + k] = [80, 80, 40, 40];
  for (const k of ['kryll', 'motkaj', 'brakkat']) SIZE[k] = [390, 420, 195, 205];
  for (const k of ['turret', 'scatter']) SIZE['icon-' + k] = [60, 60, 30, 30];
  SIZE.smoke = [96, 96, 48, 48]; SIZE.boom = [2304, 192, 0, 0]; SIZE['sky-home'] = SIZE['sky-war'] = [390, 844, 0, 0];
  const img = {}, src = (k) => (root.FA_ART || {})[k] || './art/' + k + (k.startsWith('sky') ? '.jpg' : '.webp');
  const load = (...names) => Promise.all(names.map((k) => { if (!img[k]) { img[k] = new Image(); img[k].src = src(k); } return img[k].decode().catch(() => {}); }));
  const ok = (k) => img[k] && img[k].complete && img[k].naturalWidth;
  function put(c, k, x, y, s = 1, a = 1, rot = 0) { if (!ok(k)) return; const [w, h, ox, oy] = SIZE[k]; c.save(); c.translate(x, y); if (rot) c.rotate(rot); if (a !== 1) c.globalAlpha *= a; c.drawImage(img[k], -ox * s, -oy * s, w * s, h * s); c.restore(); }
  const line = (c, pts, col, w) => { c.beginPath(); pts.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y))); c.strokeStyle = col; c.lineWidth = w; c.lineCap = c.lineJoin = 'round'; c.stroke(); };
  const oval = (c, x, y, rx, ry, col) => { c.beginPath(); c.ellipse(x, y, rx, ry, 0, 0, TAU); c.fillStyle = col; c.fill(); };
  const glow = (c, x, y, r, col, a = 1) => { const g = c.createRadialGradient(x, y, 0, x, y, r); g.addColorStop(0, col); g.addColorStop(.35, col + '70'); g.addColorStop(1, col + '00'); c.save(); c.globalCompositeOperation = 'lighter'; c.globalAlpha = a; oval(c, x, y, r, r, g); c.restore(); };
  /** p runs 0 to 1 through the fireball. */
  function boom(c, x, y, r, p) { const n = Math.max(0, Math.min(11, Math.floor(p * 12))); if (!ok('boom')) return; glow(c, x, y, r * 2.6, '#ff8a3a', .7 * (1 - p)); c.save(); c.translate(x, y); c.rotate((x * 1.7 + y) % 6.28); if (Math.round(x + y) % 2) c.scale(-1, 1); c.drawImage(img.boom, n * 192, 0, 192, 192, -r * 1.6, -r * 1.6, r * 3.2, r * 3.2); c.restore(); if (p < .6) { const q = rng(Math.round(x * 7 + y)); for (let i = 0; i < 9; i++) { const a = q() * TAU, d = r * (.5 + p * 2.6) * (.5 + q()); glow(c, x + Math.cos(a) * d, y + Math.sin(a) * d * .8, 4, '#ffc46a', 1 - p); } } }
  function smoke(c, x, y, t, k = 1) { for (let i = 0; i < 6; i++) { const p = ((t * .35 + i / 6) % 1); put(c, 'smoke', x + p * 16 * k + Math.sin(i * 9) * 3, y - p * 62 * k, (.13 + p * .42) * k, (1 - p) * .62, i + p); } glow(c, x, y + 1, 17 * k, '#ff6a20', .6 + .2 * Math.sin(t * 17 + x)); }
  function trail(c, x0, y0, x1, y1) { const n = 16; for (let i = n; i >= 0; i--) { const q = i / n; put(c, 'smoke', x0 + (x1 - x0) * q + Math.sin(i * 2.3) * 2 * q, y0 + (y1 - y0) * q, .06 + q * .16, .62 * (1 - q), i); } glow(c, x0, y0, 17, '#ffb04a'); }
  function beam(c, x0, y0, x1, y1, col) { c.save(); c.globalCompositeOperation = 'lighter'; line(c, [[x0, y0], [x1, y1]], col + '2a', 13); line(c, [[x0, y0], [x1, y1]], col + '80', 5); line(c, [[x0, y0], [x1, y1]], '#ffffff', 1.5); c.restore(); glow(c, x0, y0, 15, col); glow(c, x1, y1, 24, col); }
  function tracer(c, x0, y0, x1, y1, col = '#ff8a3a') { const n = Math.hypot(x1 - x0, y1 - y0) / 7; for (let i = 0; i < n; i++) { const q = i / n, x = x0 + (x1 - x0) * q, y = y0 + (y1 - y0) * q; glow(c, x, y, 5.5, col); oval(c, x, y, 1.15, 1.15, '#fff3d6'); } glow(c, x0, y0, 18, col); glow(c, x1, y1, 20, col); }
  function flame(c, x, y, h, t = 0) { if (!ok('flame')) return; const n = Math.floor(t * 18 + x) % 8, w = h * .46; glow(c, x, y + 8, 62, '#ff7a2a', .6); c.save(); c.globalCompositeOperation = 'screen'; c.drawImage(img.flame, n * 128, 0, 128, 288, x - w / 2, y, w, h); c.drawImage(img.flame, ((n + 3) % 8) * 128, 0, 128, 288, x - w * .36, y, w * .72, h * .7); c.restore(); glow(c, x, y + 4, 24, '#bfe0ff', .8); }
  function dish(c, x, y, e, fill, stroke, w = 1.4) { c.beginPath(); [[-e, e], [e, e], [e, -e], [-e, -e]].forEach(([i, j], n) => { const q = iso(i, j); n ? c.lineTo(x + q[0], y + q[1]) : c.moveTo(x + q[0], y + q[1]); }); c.closePath(); if (fill) { c.fillStyle = fill; c.fill(); } c.strokeStyle = stroke; c.lineWidth = w; c.stroke(); }
  /** The whole rock. st = { rock, cells: {'i,j': {kind, done, hurt}}, seams, craters, ghost } */
  function colony(c, st, o = {}) {
    const t = o.t || 0, bells = Object.entries(st.cells).filter(([, b]) => b.kind === 'engine' && b.done >= 1).map(([k]) => k.split(',').map(Number)).map(([i, j]) => { const [x, y] = cellAt(i, j); return [x * 1.02, y + 54]; });
    put(c, st.rock, 0, 0); for (const [x, y] of bells) { if (o.burn) flame(c, x, y + 26, 150 * o.burn, t); put(c, 'bell', x, y, .82); }
    const each = (f) => { for (let s = 0; s <= 2 * (N - 1); s++) for (let i = Math.max(0, s - N + 1); i <= Math.min(N - 1, s); i++) { const j = s - i, k = i + ',' + j; f(i, j, k, ...cellAt(i, j), st.cells[k]); } };
    if (o.open) each((i, j, k, x, y, b) => { if (b || st.craters.includes(k)) return; const yes = o.open(i, j); dish(c, x, y, .455, yes ? 'rgba(255,196,96,.2)' : null, yes ? 'rgba(255,214,140,.95)' : 'rgba(255,240,214,.16)', yes ? 1.8 : 1); });
    if (o.reach) { const [x, y] = cellAt(...o.reach.at); c.beginPath(); c.ellipse(x, y, o.reach.r * TW * .7, o.reach.r * TH * .7, 0, 0, TAU); c.fillStyle = 'rgba(120,240,220,.09)'; c.fill(); c.strokeStyle = 'rgba(150,250,230,.85)'; c.lineWidth = 1.6; c.setLineDash([6, 5]); c.stroke(); c.setLineDash([]); }
    each((i, j, k, x, y, b) => { const ore = st.seams[k];
      if (ore && !b) { put(c, 'seam-' + ore, x, y, 1.02); }
      if (b && b.done < 1) { put(c, 'scaffold', x, y); c.save(); c.beginPath(); c.rect(x - 60, y - 96 + 116 * (1 - b.done), 120, 220); c.clip(); put(c, b.kind, x, y); c.restore(); glow(c, x - 14 + 28 * ((t * 1.7) % 1), y - 76 + 90 * (1 - b.done), 11, '#8fd8ff', .5 + .5 * Math.sin(t * 40)); }
      else if (b) { if (ore) put(c, 'seam-' + ore, x + 17, y - 5, .55); put(c, b.kind, x, y); if (b.hurt) smoke(c, x + 2, y - 22, t + i); }
      if (st.ghost && st.ghost.i === i && st.ghost.j === j) { dish(c, x, y, .49, 'rgba(130,245,225,.28)', '#b9fff0', 2.4); put(c, st.ghost.kind, x, y - 5 - 2 * Math.sin(t * 4), 1.04, .9); } });
  }
  root.FA = { TW, TH, N, KINDS, SIZE, iso, cellAt, pick, rng, load, src, put, line, oval, glow, boom, smoke, trail, beam, tracer, flame, dish, colony };
})(typeof window === 'undefined' ? globalThis : window);
