// Three layouts of the same vertices (poster, Equal Earth, orthographic globe); any two can be blended.
{
const $ = id => document.getElementById(id), cv = $('map'), ctx = cv.getContext('2d'), pulse = $('pulse'), px = pulse.getContext('2d'), fly = $('fly'), fx = fly.getContext('2d');
const RAD = Math.PI / 180, LON0 = 11.5, GR = 800, K = 2700 / (2 * 2.7066);
const NAMES = { topology: 'Topology', map: 'World map', globe: 'Globe' };
const EXT = { topology: [850, 850], map: [1372, 672], globe: [822, 822] };   // half extents used to fit the view
const CONT = { A: '#74d7ca', E: '#d88672', F: '#d9d873', M: '#7cab58', O: '#c983bd' };
const INK = '#0b1020';
// The look: everything that is not map data. Each preset gives [sea, around the map, text and buttons, land in Relations]
const PRESETS = { Slate: ['#3a4250', '#2a303b', '#d5d9e0', '#15181f'], Charcoal: ['#2f3135', '#1d1e21', '#dadad6', '#0f1012'], Mist: ['#c3c9d1', '#dfe3e8', '#2b3038', '#20242c'], Paper: ['#d8d2c4', '#ebe7dc', '#38342c', '#26231d'], Blue: ['#2c4c8f', '#1c3266', '#a0c887', '#1c2338'] };
const CONTROLS = [['sea', 'Sea'], ['deep', 'Around the map'], ['ui', 'Text and buttons'], ['dark', 'Land in Relations'],
  ['glowW', 'Glow width', .3, 2.5], ['glowA', 'Glow strength', .2, 1.6], ['stripe', 'Stripe width', .4, 2.5], ['line', 'Border width', 0, 3], ['jag', 'Zigzag depth', 0, 3], ['flySize', 'Flying icon size', .5, 2], ['missile', 'Missile size', .4, 3], ['flySpeed', 'Flying speed', .2, 3], ['veil', 'Dim map under arcs', 0, .8], ['dim', 'Dim unconnected on hover', 0, .9], ['rest', 'Unselected arcs', 0, 1],
  ['names', 'Country names', true], ['seaNames', 'Sea names', true], ['grid', 'Grid lines', true], ['pulse', 'Pulse active conflicts', true], ['pulseRate', 'Pulse speed', .3, 3]];
const preset = n => { const [sea, deep, ui, dark] = PRESETS[n]; return { sea, deep, ui, dark }; };
const START = { ...preset('Slate'), glowW: 1, glowA: 1, stripe: 1, line: 1, jag: 1, flySize: 1, flySpeed: 1, veil: .3, dim: .35, rest: .4, missile: 1, names: true, seaNames: true, grid: true, pulse: true, pulseRate: 1 };
let look = { ...START }; try { look = { ...START, ...JSON.parse(localStorage.getItem('look') || '{}') }; } catch {}
const rgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16)), bright = h => { const [r, g, b] = rgb(h); return r * .299 + g * .587 + b * .114 > 140; };
// Seas: name, place on the topology [x, y, degrees, size, radius of the river's curve], place on the map [lon, lat, size]
const rim = (deg, size, up) => [767 * Math.cos(deg * RAD), 767 * Math.sin(deg * RAD), deg + (up ? -90 : 90), size, up ? -767 : 767];
const SEAS = [
  ['North Atlantic Ocean', [-371, -577, -90, 15], [-41, 31, 22]], ['South Atlantic Ocean', [-371, 532, -90, 15], [-14, -30, 22]],
  ['Mediterranean Sea', [-150, -44, 0, 18], [17.8, 34.6, 5.5]], ['Black Sea', [142.3, -391.1, 18.8, 18, 409], [34.4, 43.3, 5]],
  ['Caspian Sea', [408.2, -125.4, 70.8, 18, 380], [50.6, 41.8, 2.6]], ['Red Sea', [124.8, 200, -90, 18], [38, 20.8, 3.4]],
  ['Persian Gulf', [245, 206, -47.6, 14], [51.4, 27, 2]], ['Arabian Sea', [176, 282, -47.6, 13], [64, 15, 8]],
  ['Indian Ocean', [124.8, 540, -90, 18], [80, -24, 28]], ['Caribbean Sea', [-382, -190, -90, 5.5], [-75, 15, 6]],
  ['Pacific Ocean', rim(-2, 19), [164, 28, 26]], ['Pacific Ocean', rim(-172, 19), [-130, -8, 30]], ['Arctic Ocean', rim(-52, 19), [2, 83.5, 14]],
  ['South China Sea', rim(52, 17, true), [114, 13.5, 6]], ['Gulf of Guinea', rim(106, 17, true), [2, 1.5, 6]],
  ['Baltic Sea', rim(-81, 17), [19.4, 57, 2.4]], ['North Sea', rim(-97, 17), [3.2, 56.3, 4]], ['Southern Ocean', rim(90, .01, true), [70, -61, 18]],
].map(([t, tl, gl]) => ({ t, tl, gl }));
const reduce = matchMedia('(prefers-reduced-motion: reduce)');

const A1 = 1.340264, A2 = -.081106, A3 = .000893, A4 = .003796, M = Math.sqrt(3) / 2;
function equalEarth(lon, lat) {
  const t = Math.asin(M * Math.sin(lat * RAD)), t2 = t * t, t6 = t2 * t2 * t2;
  return [K * (lon - LON0) * RAD * Math.cos(t) / (M * (A1 + 3 * A2 * t2 + t6 * (7 * A3 + 9 * A4 * t2))),
    -K * t * (A1 + A2 * t2 + t6 * (A3 + A4 * t2))];
}
const unit = (lon, lat) => { const c = Math.cos(lat * RAD); return [c * Math.cos(lon * RAD), c * Math.sin(lon * RAD), Math.sin(lat * RAD)]; };
const wrap = g => { for (let j = 0; j < g.length; j += 2) if (g[j] >= LON0 - 180) return 0; return 360; };   // pieces wholly past the map's left edge belong on its right
const lerp = (a, b, t) => a + (b - a) * t, clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const undelta = (a, q) => { const o = new Float64Array(a.length); let x = 0, y = 0; for (let i = 0; i < a.length; i += 2) { o[i] = (x += a[i]) / q; o[i + 1] = (y += a[i + 1]) / q; } return o; };

// ---------- state
let C = [], N = 0, P = {}, XYZ, Z, X, Y, bits, facing, byId = {}, ata, lines = [];
let from = 'topology', to = 'map', u = 0, anim = null, queued = null, fill = 'cont', hover = null;
let rot = [15, 20], globeFor = '', view = { k: 1, x: 0, y: 0 }, W = 1, H = 1, box = { x: 0, y: 0, w: 1, h: 1 }, dpr = 1, dirty = false;
const weight = m => (from === m ? 1 - u : 0) + (to === m ? u : 0);
const settled = () => u === 0 ? from : u === 1 ? to : null;

function load(d) {
  C = d.c; for (const c of C) for (const r of c.r) for (let j = 0; j < r.n.length; j += 3) N += r.n[j];
  P = { topology: new Float32Array(2 * N), map: new Float32Array(2 * N), globe: new Float32Array(2 * N) };
  XYZ = new Float32Array(3 * N); Z = new Float32Array(N); X = new Float32Array(N); Y = new Float32Array(N); bits = new Uint8Array(N); facing = { ge: new Uint8Array(N), tp: new Uint8Array(N) };
  let i = 0;
  for (const c of [...C, ...SEAS]) { c.gxy = equalEarth(c.gl[0] + wrap([c.gl[0]]), c.gl[1]); c.gu = unit(c.gl[0], c.gl[1]); }
  for (const c of C) {
    byId[c.id] = c; c.lines = c.t.split('\n');
    for (const r of c.r) {
      const g = undelta(r.g, 1e4), t = undelta(r.t, 20), cut = wrap(g), n = t.length / 2; r.i0 = i; r.i1 = i + n;
      for (let j = 0, a = i; j < r.n.length; j += 3) for (let c = r.n[j]; c--; a++) { facing.ge[a] = r.n[j + 1]; facing.tp[a] = r.n[j + 2]; bits[a] = (r.n[j + 1] > 0) + 2 * (r.n[j + 2] > 0); }
      for (let j = 0; j < n; j++, i++) {
        const lon = g[2 * j], lat = g[2 * j + 1];
        P.topology[2 * i] = t[2 * j]; P.topology[2 * i + 1] = t[2 * j + 1];   // the poster, turned so that north is up
        P.map.set(equalEarth(lon + cut, lat), 2 * i); XYZ.set(unit(lon, lat), 3 * i);
      }
      r.g = r.t = r.n = null;
    }
  }
  const line = (n, f, closed) => { const l = { map: [], u: [], closed }; for (let j = 0; j <= n; j++) { const p = f(j / n); l.map.push(equalEarth(...p)); l.u.push(unit(...p)); } return l; };
  const e = 179.99;
  for (let lon = -150; lon <= 180; lon += 30) lines.push(line(60, t => [lon < LON0 - 180 ? lon + 360 : lon, -90 + 180 * t]));
  for (let lat = -60; lat <= 60; lat += 30) lines.push(line(90, t => [LON0 - e + 2 * e * t, lat]));
  const a = undelta(d.ata, 1e4); ata = { map: [], u: [], closed: true };
  for (let j = 0; j < a.length; j += 2) { ata.map.push(equalEarth(a[j], a[j + 1])); ata.u.push(unit(a[j], a[j + 1])); }
}

// ---------- geometry
let m = [];
function setRotation() {
  const l = rot[0] * RAD, f = rot[1] * RAD, cl = Math.cos(l), sl = Math.sin(l), cf = Math.cos(f), sf = Math.sin(f);
  m = [-sl, cl, 0, -sf * cl, -sf * sl, cf, cf * cl, cf * sl, sf];        // rows: right, up, towards viewer
}
function onGlobe(v, i = 0) {                                              // far side is pressed onto the rim
  const a = v[i], b = v[i + 1], c = v[i + 2]; let x = m[0] * a + m[1] * b, y = m[3] * a + m[4] * b + m[5] * c; const z = m[6] * a + m[7] * b + m[8] * c;
  if (z < 0) { const h = Math.hypot(x, y) || 1; x /= h; y /= h; }
  return [x * GR, -y * GR, z];
}
function computeGlobe() {
  const key = rot.join(); if (key === globeFor) return; globeFor = key; setRotation(); const G = P.globe;
  for (let i = 0, k = 0; i < N; i++, k += 3) { const p = onGlobe(XYZ, k); G[2 * i] = p[0]; G[2 * i + 1] = p[1]; Z[i] = p[2]; }
  for (const c of C) for (const r of c.r) { r.back = true; for (let i = r.i0; i < r.i1; i++) if (Z[i] >= 0) { r.back = false; break; } }
}
const fit = k => Math.min(box.w / 2 / EXT[k][0], box.h / 2 / EXT[k][1]);
let T = {};
function transform() {
  const s = Math.exp(lerp(Math.log(fit(from)), Math.log(fit(to)), u)) * view.k;
  T = { s, x: box.x + view.x, y: box.y + view.y };
}
const place = (x, y) => [T.x + x * T.s, T.y + y * T.s];
function geoPlace(l, j) {                                                  // backdrop: map and globe only
  const wm = weight('map'), wg = weight('globe'), w = wm + wg; if (!w) return [0, 0, 0];
  const g = wg ? onGlobe(l.u[j]) : [0, 0, 1], q = l.map[j];
  return [...place((q[0] * wm + g[0] * wg) / w, (q[1] * wm + g[1] * wg) / w), g[2]];
}
function build() {
  transform(); if (weight('globe')) computeGlobe();
  const A = P[from], B = P[to], { s, x, y } = T, wg = weight('globe'), wt = weight('topology'), geoBorders = wt < 1;
  for (let i = 0; i < N; i++) { const p = A[2 * i] + (B[2 * i] - A[2 * i]) * u, q = A[2 * i + 1] + (B[2 * i + 1] - A[2 * i + 1]) * u; X[i] = x + p * s; Y[i] = y + q * s; }
  const both = new Path2D, tp = new Path2D, ge = new Path2D;
  for (const k of C) {
    k.path = new Path2D; k.far = null;
    for (const r of k.r) {
      const back = wg > 0 && r.back; if (back && wg === 1) { r.box = null; continue; }
      let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9; const pa = back ? (k.far ??= new Path2D) : k.path;
      for (let i = r.i0; i < r.i1; i++) { const a = X[i], b = Y[i]; i === r.i0 ? pa.moveTo(a, b) : pa.lineTo(a, b); if (a < x0) x0 = a; if (a > x1) x1 = a; if (b < y0) y0 = b; if (b > y1) y1 = b; }
      pa.closePath(); r.box = [x0, y0, x1, y1];
      if (back) continue;
      let pen = 0;
      for (let i = r.i0; i < r.i1; i++) {
        const v = rel && fill === 'rel' ? bits[i] & ~jagged[i] : bits[i], j = i + 1 === r.i1 ? r.i0 : i + 1;
        if (!v || (wg === 1 && Z[i] < 0 && Z[j] < 0) || (!geoBorders && !(v & 2)) || (wt === 0 && !(v & 1))) { pen = 0; continue; }
        const q = v === 3 ? both : v === 2 ? tp : ge;
        if (pen !== v) q.moveTo(X[i], Y[i]); q.lineTo(X[j], Y[j]); pen = v;
      }
    }
  }
  paths = { both, tp, ge };
}
let paths = {};

// ---------- flags
let flagSrc = null, flagWait = false; const flag = {};
async function loadFlags() {
  if (flagSrc || flagWait) return; flagWait = true;
  try { const r = await fetch('flags.json'); if (!r.ok) throw r.status; flagSrc = await r.json(); } catch { flagWait = false; return; }
  for (const c of C) {
    const im = new Image; im.src = URL.createObjectURL(new Blob([flagSrc[c.id]], { type: 'image/svg+xml' }));
    im.onload = () => { flag[c.id] = { im, avg: null }; flag[c.id].small = raster(im, 192); flag[c.id].avg = dominant(flag[c.id].small); draw(); };
  }
}
function raster(im, w) { const k = document.createElement('canvas'); k.width = w; k.height = w * .75; k.getContext('2d').drawImage(im, 0, 0, w, w * .75); return k; }
function dominant(src) {
  const k = document.createElement('canvas'); k.width = 24; k.height = 18; const g = k.getContext('2d', { willReadFrequently: true }); g.drawImage(src, 0, 0, 24, 18);
  const d = g.getImageData(0, 0, 24, 18).data, n = {}; let best = '', top = 0, q0 = '';
  for (let i = 0; i < d.length; i += 4) { q0 = `${d[i] >> 4},${d[i + 1] >> 4},${d[i + 2] >> 4}`; if ((n[q0] = (n[q0] || 0) + 1) > top) { top = n[q0]; best = `rgb(${d[i]},${d[i + 1]},${d[i + 2]})`; } }
  return best;
}
function drawFlag(f, r, ang, k, wt) {                                             // cover the ring's box, measured along the label's angle
  const c = Math.cos(ang), s = Math.sin(ang); let a = 1e9, b = -1e9, d = 1e9, e = -1e9;
  for (let i = r.i0; i < r.i1; i++) { const p = X[i] * c + Y[i] * s, q = Y[i] * c - X[i] * s; if (p < a) a = p; if (p > b) b = p; if (q < d) d = q; if (q > e) e = q; }
  let sx = (b - a) / 4, sy = (e - d) / 3; if (sx > sy) sy = Math.max(sy, sx / 1.5); else sx = Math.max(sx, sy / 1.5);
  let w = sx * 4 + 1, h = sy * 3 + 1, cx = (a + b) / 2, cy = (d + e) / 2;
  if (k.id === 'CHN' && wt) { const q = place(745, 225), t = wt * wt; w = lerp(w, 480 * T.s, t); h = lerp(h, 360 * T.s, t); cx = lerp(cx, q[0] * c + q[1] * s, t); cy = lerp(cy, q[1] * c - q[0] * s, t); }   // keep the big star on the poster's China
  if (w * dpr > 230 && !f.big) f.big = raster(f.im, 960);
  ctx.save(); ctx.rotate(ang); ctx.drawImage(w * dpr > 230 ? f.big : f.small, cx - w / 2, cy - h / 2, w, h); ctx.restore();
}
function ringPath(r) { const p = new Path2D; for (let i = r.i0; i < r.i1; i++) p.lineTo(X[i], Y[i]); p.closePath(); return p; }

// ---------- alliances: one stripe per bloc, hatched where membership is suspended
let blocs = null, blocWait = false; const NONE = '#c9ccd3', BAND = 16;
async function loadBlocs() {
  if (blocs || blocWait) return; blocWait = true;
  try { const r = await fetch('alliances.json'); if (!r.ok) throw r.status; blocs = (await r.json()).blocs; } catch { blocWait = false; return; }
  for (const k of C) {
    const id = k.id === 'GUF' ? 'FRA' : k.id;
    k.in = blocs.filter(b => b.members.includes(id)).map(b => ({ b })); k.out = blocs.filter(b => b.suspended[id]).map(b => ({ b, note: b.suspended[id] }));
    k.also = blocs.filter(b => b.others[id]).map(b => ({ b, note: b.others[id] }));
    k.stripes = blocs.flatMap(b => b.members.includes(id) ? [{ c: b.color }] : b.suspended[id] ? [{ c: b.color, off: true }] : []);
    k.tile = k.stripes.length > 1 || k.stripes[0]?.off ? ctx.createPattern(stripeTile(k.stripes), 'repeat') : null;
  }
  legend(); sync(); draw();
}
function stripeTile(st) {
  const k = document.createElement('canvas'); k.width = BAND * st.length; k.height = BAND; const g = k.getContext('2d');
  st.forEach((x, i) => { g.fillStyle = x.off ? NONE : x.c; g.fillRect(i * BAND, 0, BAND, BAND); if (x.off) { g.fillStyle = x.c; g.fillRect(i * BAND, 0, BAND, BAND * .5); } });
  return k;
}
function blocFill(k, wt) {                                                        // stripes are pinned to the country and sized to it
  if (!k.tile) return k.stripes?.[0]?.c || NONE;
  const b = k.r.find(r => r.box)?.box; if (!b) return k.stripes[0].c;
  const w = clamp(Math.sqrt(Math.min(b[2] - b[0], b[3] - b[1])) * 1.1, 2, 16) * look.stripe / BAND;
  k.tile.setTransform(new DOMMatrix().translate((b[0] + b[2]) / 2, (b[1] + b[3]) / 2).rotate(45 + k.tl[2] * wt).scale(w)); return k.tile;
}
function legend(reopen = true) {
  if (!hasKey()) return;
  const box = $('keyList'), el = (t, c, x) => { const e = document.createElement(t); if (c) e.className = c; if (x) e.textContent = x; return e; };
  const row = (name, bg) => { const l = el('li'), s = el('span', 'sw'); s.style.background = bg; l.append(s, name); return l; };
  const hatch = c => `repeating-linear-gradient(45deg,${c} 0 3px,${NONE} 3px 6px)`; box.replaceChildren(); if (reopen) $('key').open = innerWidth > 900;
  if (ex && (over.attack || over.support)) flyKey(box, el);
  if (fill !== 'ally' && fill !== 'rel') return;
  if (fill === 'rel') {
    const zig = () => { const l = row('', 'none'); l.firstChild.className = 'sw zig'; l.append(`Armed conflict since ${rel.since}`); return l; }, now = el('li'); now.append(icon('attack'), 'Armed conflict, active');
    const ul = el('ul'); ul.append(...LEVELS.slice(1).map(l => row(l.name, `linear-gradient(90deg,${look.dark},${l.c})`)), zig(), now); return box.append(el('h3', '', 'Relations across each border'), ul);
  }
  for (const [kind, title] of [['military', 'Defence pacts'], ['political', 'Political and economic']]) {
    const ul = el('ul'); ul.append(...blocs.filter(b => b.kind === kind).map(b => row(b.name, b.color))); box.append(el('h3', '', title), ul);
  }
  const ul = el('ul'); ul.append(row('Suspended or disputed', hatch('#5b6270')), row('None of these', NONE)); box.append(el('h3', '', 'Other'), ul);
}

// ---------- relations: each shared border glows inside both countries
const LEVELS = [null, { name: 'Hostile', c: '#ff3b3b' }, { name: 'Tense', c: '#ff9130' }, { name: 'Mixed', c: '#ffe04a' }, { name: 'Good', c: '#a9e07c' }, { name: 'Close', c: '#12a87b' }];
let rel = null, relWait = false, jagged = null, jags = [];
const pairOf = (a, b) => rel.pairs[a < b ? `${a}-${b}` : `${b}-${a}`];
async function loadRel() {
  if (rel || relWait) return; relWait = true; let d;
  try { const r = await fetch('relations.json'); if (!r.ok) throw r.status; d = await r.json(); } catch { relWait = false; return; }
  rel = d; near = Object.entries(d.pairs).filter(([, v]) => v.conflict?.active).flatMap(([p, { conflict: c }]) => { const [a, b] = p.split('-').map(i => byId[i]), e = (a, b) => ({ a, b, kind: 'attack', near: true, active: true, lane: 1, mutual: c.by === 'both' }); return c.by === 'both' ? [e(a, b), e(b, a)] : c.by === a.id ? [e(a, b)] : [e(b, a)]; });
  jagged = new Uint8Array(N); jags = [];
  for (const k of C) {
    k.glow = [];
    k.r.forEach((r, n) => {
      const at = (f, i) => { const o = C[f[i] - 1]; return o && pairOf(k.id, o.id) ? o : null; }, put = (list, i, key, v) => { const l = list.at(-1); if (l && l.b === i && l.key === key) l.b++; else list.push({ a: i, b: i + 1, key, ...v }); };
      const G = [], J = { ge: [], tp: [] };
      for (let i = r.i0; i < r.i1; i++) {
        const o = { ge: at(facing.ge, i), tp: at(facing.tp, i) }, lv = x => x ? pairOf(k.id, x.id).rating : 0, g = lv(o.ge), t = lv(o.tp);
        if (g && g === t) put(G, i, '3' + g, { lv: g, cls: 3 }); else { if (g) put(G, i, '1' + g, { lv: g, cls: 1 }); if (t) put(G, i, '2' + t, { lv: t, cls: 2 }); }
        for (const [f, bit] of [['ge', 1], ['tp', 2]]) { const c = o[f] && pairOf(k.id, o[f].id).conflict; if (c) { jagged[i] |= bit; if (k.id < o[f].id) put(J[f], i, o[f].id, { active: c.active, f, r }); } }
      }
      k.glow.push(...G.map(x => ({ ...x, r }))); jags.push(...J.ge, ...J.tp.filter(x => !n || !jags.some(y => y.k === k && y.f === 'tp' && y.key === x.key)).map(x => ({ ...x, k })));
    });
  }
  legend(); sync(); draw(); fleet();
}
const SOFT = [[1, .1], [.86, .13], [.72, .16], [.58, .2], [.44, .26], [.3, .36], [.17, .6]], FAST = [[1, .22], [.68, .36], [.32, .72]];   // stroke widths and strengths; fewer while morphing
const small = () => clamp(Math.min(box.w, box.h) / 850, .5, 1);
function glow(k, wt, wg) {
  const b = k.r.find(r => r.box)?.box; if (!k.glow?.length || !b || !k.r.some(r => !offscreen(r.box))) return;
  const m = Math.min(b[2] - b[0], b[3] - b[1]), w = clamp(Math.min(Math.sqrt(m) * 3.6 * small(), m * .5) * look.glowW, 2, 110), g = {};
  for (const { a, b: e, lv, cls, r } of k.glow) {
    if ((cls === 1 && wt === 1) || (cls === 2 && wt === 0) || offscreen(r.box) || (wg && r.back)) continue;
    const p = g[cls * 8 + lv] ??= new Path2D; let pen = false;
    for (let i = a; i < e; i++) { const j = i + 1 === r.i1 ? r.i0 : i + 1; if (wg && Z[i] < 0 && Z[j] < 0) { pen = false; continue; } if (!pen) p.moveTo(X[i], Y[i]); p.lineTo(X[j], Y[j]); pen = true; }
  }
  ctx.save(); ctx.clip(k.path); ctx.lineJoin = ctx.lineCap = 'round';
  for (const [f, al] of settled() && !anim ? SOFT : FAST) for (const q in g) { const cls = q >> 3; ctx.globalAlpha = Math.min(1, al * look.glowA) * (cls === 3 ? 1 : cls === 2 ? wt : 1 - wt); ctx.strokeStyle = LEVELS[q & 7].c; ctx.lineWidth = w * f; ctx.stroke(g[q]); }
  ctx.restore();
}
function drawJags(wt, wg) {                                                       // a zigzag for armed conflict; active ones also get a halo on its own canvas, which CSS pulses, and missiles, see exchanges
  px.setTransform(dpr, 0, 0, dpr, 0, 0); px.clearRect(0, 0, W, H); if (fill !== 'rel' || !rel) return;
  const z = clamp(Math.sqrt(view.k), 1, 2) * clamp(small() * 1.2, .6, 1);
  for (const { a, b, f, r, active } of jags) {
    const al = f === 'tp' ? wt : 1 - wt; if (al <= 0 || offscreen(r.box) || (wg && r.back)) continue;
    const pts = []; for (let i = a; i <= b; i++) { const j = i === r.i1 ? r.i0 : i; if (wg > .5 && Z[j] < 0) continue; pts.push([X[j], Y[j]]); }
    let len = 0; const at = pts.map((p, i) => len += i ? Math.hypot(p[0] - pts[i - 1][0], p[1] - pts[i - 1][1]) : 0); if (len < 3) continue;
    const n = Math.max(4, Math.round(len / (4.5 * z))), amp = Math.min(3.4 * z, len / n) * .55 * look.jag, p = new Path2D; let s = 1; p.moveTo(...pts[0]);
    for (let q = 1; q < n; q++) { const d = len * q / n; while (at[s] < d && s < at.length - 1) s++; const A = pts[s - 1], B = pts[s], L = at[s] - at[s - 1] || 1, t = (d - at[s - 1]) / L, o = q % 2 ? amp : -amp; p.lineTo(A[0] + (B[0] - A[0]) * t - (B[1] - A[1]) / L * o, A[1] + (B[1] - A[1]) * t + (B[0] - A[0]) / L * o); }
    p.lineTo(...pts.at(-1)); ctx.lineJoin = 'miter'; ctx.globalAlpha = al; ctx.strokeStyle = INK; ctx.lineWidth = 4.2 * z; ctx.stroke(p); ctx.strokeStyle = '#fff'; ctx.lineWidth = 1.6 * z; ctx.stroke(p); ctx.globalAlpha = 1;
    if (active) { px.lineJoin = 'round'; px.strokeStyle = '#ff2a2a'; for (const [wd, o] of [[13, .3], [7, .6], [2.4, 1]]) { px.globalAlpha = al * o; px.lineWidth = wd * z; px.stroke(p); } px.globalAlpha = al; px.strokeStyle = '#fff'; px.lineWidth = z; px.stroke(p); }
  }
}
function borderAt(k, p) {                                                         // the rated neighbour whose border is under the pointer
  const f = weight('topology') > .5 ? facing.tp : facing.ge, b = k.r[0].box, max = b ? clamp(Math.min(b[2] - b[0], b[3] - b[1]) * .3, 5, 16) : 10; let best = max, hit = null;
  for (const r of k.r) if (r.box) for (let i = r.i0; i < r.i1; i++) {
    const o = C[f[i] - 1]; if (!o || !pairOf(k.id, o.id)) continue; const j = i + 1 === r.i1 ? r.i0 : i + 1, dx = X[j] - X[i], dy = Y[j] - Y[i], t = clamp(((p[0] - X[i]) * dx + (p[1] - Y[i]) * dy) / (dx * dx + dy * dy || 1)), d = Math.hypot(p[0] - X[i] - dx * t, p[1] - Y[i] - dy * t);
    if (d < best) { best = d; hit = o; }
  }
  return hit;
}
function relText(k, o) {
  const p = (x, c) => { const e = document.createElement('div'); e.textContent = x; if (c) e.style.color = c; return e; }, b = document.createElement('b');
  if (o) {
    const d = pairOf(k.id, o.id), c = d.conflict; b.textContent = `${k.name} and ${o.name}`;
    return [b, p(LEVELS[d.rating].name, LEVELS[d.rating].c), p(d.reason), ...(c ? [p(`Armed conflict ${c.years}${c.active ? ', active' : ''}: ${c.what}`)] : []), p(`${d.basis === 'official' ? 'Based on an official statement' : 'Our judgement'}, checked ${new Date(d.checked + 'T12:00').toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' })}. Source: ${new URL(d.source).hostname.replace(/^www\./, '')}`, '#b9c3da')];
  }
  b.textContent = k.name; const by = {}; for (const id of k.nb) { const d = pairOf(k.id, id); if (d) (by[d.rating] ??= []).push(byId[id].name); }
  const rows = Object.keys(by).map(l => { const e = p(''), h = document.createElement('span'); h.textContent = LEVELS[l].name + ': '; h.style.color = LEVELS[l].c; e.append(h, by[l].sort((a, b) => a.localeCompare(b)).join(', ')); return e; });
  return [b, ...(rows.length ? [...rows, p('Point at a border for the reason.', '#b9c3da')] : [p('No land borders')])];
}

// ---------- exchanges: attacks and support flying between countries, on a canvas of their own
const KINDS = {
  attack: { name: 'Attack', c: '#ff2f2f', size: .55, out: 'Attacked', in: 'Attacked by', turn: true, d: 'M-8-2.3H3Q7.5-2 9 0Q7.5 2 3 2.3H-8ZM-8-2.3L-11-5.4H-7.4L-4-2.3ZM-8 2.3L-11 5.4H-7.4L-4 2.3Z' },
  weapons: { name: 'Weapons', c: '#ff8a5e', out: 'Weapons to', in: 'Weapons from', d: 'M-11-2.4L-5.5-2.8L-4.5-4H3.5V-2.8H11V-1H3.5V.8H1.6L2.8 6H-.6L-1.8.8H-3.2L-4.4 5H-7L-5.8.8L-11 2.8Z' },
  milfund: { name: 'Military funding', c: '#ffa3b8', out: 'Military funding to', in: 'Military funding from', d: 'M0-8L7-5.5V0Q6 6 0 9Q-6 6-7 0V-5.5Z', t: '$' },
  fund: { name: 'Other funding', c: '#6fe08f', out: 'Funding to', in: 'Funding from', d: 'M7.5 0A7.5 7.5 0 1 1-7.5 0A7.5 7.5 0 1 1 7.5 0Z', t: '$' },
  troops: { name: 'Troops', c: '#d8465f', out: 'Troops to', in: 'Troops from', d: 'M-7 3Q-7.5-6.5 0-6.5Q7.5-6.5 7 3H9.5V5.5H-9.5V3Z' },
};
for (const k in KINDS) { const q = KINDS[k]; q.path = new Path2D(q.d); if (q.ink) q.lines = new Path2D(q.ink); }
let ex = null, near = [], exWait = false, arcs = [], arc = null, flying = 0; const over = { attack: false, support: false }, shown = { attack: true, weapons: true, milfund: true, fund: true, troops: true, past: true };
const hasKey = () => !!((ex && (over.attack || over.support)) || (fill === 'ally' ? blocs : fill === 'rel' && rel));
const flies = () => !!((ex && (over.attack || over.support)) || (fill === 'rel' && rel));
const isOn = e => e.near ? fill === 'rel' || over.attack : (e.kind === 'attack' ? over.attack : over.support && shown[e.kind]) && (shown.past || e.active);
async function loadEx() {
  if (ex || exWait) return; exWait = true;
  try { const r = await fetch('exchanges.json'); if (!r.ok) throw r.status; ex = (await r.json()).entries.filter(e => byId[e.from] && byId[e.to]); } catch { exWait = false; return; }
  const n = {}; for (const e of ex) { const p = e.from + e.to; e.lane = n[p] = (n[p] ?? -1) + 1; e.a = byId[e.from]; e.b = byId[e.to]; }
  loadRel(); legend(); sync(); fleet();
}
const icon = k => { const c = document.createElement('canvas'); c.className = 'ico'; c.width = c.height = 44; const g = c.getContext('2d'); g.translate(22, 22); g.scale(1.8, 1.8); drawIcon(g, k); return c; };
function flyKey(box, el) {
  const ul = el('ul'), add = (k, name, icon) => { const li = el('li'), l = el('label'), i = el('input'); i.type = 'checkbox'; i.checked = shown[k]; i.onchange = () => { shown[k] = i.checked; fleet(); }; l.append(i, icon, name); li.append(l); ul.append(li); };
  if (over.attack) { const li = el('li'); li.append(icon('attack'), 'Attack, or active fighting between neighbours'); ul.append(li); }
  if (over.support) for (const k of ['weapons', 'milfund', 'fund', 'troops']) add(k, KINDS[k].name, icon(k));
  add('past', 'Include ended ones (fainter)', ''); const li = el('li', '', 'Dashed: involves an armed group'); ul.append(li); box.append(el('h3', '', `Since ${rel?.since || 2016}`), ul);
}
function drawIcon(g, kind) {
  const q = KINDS[kind]; g.lineJoin = 'round'; g.lineWidth = 2.6; g.strokeStyle = INK; g.stroke(q.path); g.fillStyle = q.c; g.fill(q.path);
  if (q.lines) { g.lineWidth = 1; g.stroke(q.lines); } if (q.t) { g.fillStyle = INK; g.font = 'bold 11px Andika, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'alphabetic'; g.fillText(q.t, 0, 4); }
}
function anchor(k) {
  const wt = weight('topology'), wm = weight('map'), wg = weight('globe'); let x = k.tl[0] * wt + k.gxy[0] * wm, y = k.tl[1] * wt + k.gxy[1] * wm, z = 1;
  if (wg) { const g = onGlobe(k.gu); x += g[0] * wg; y += g[1] * wg; z = lerp(1, clamp(g[2] * 6), wg); } return [...place(x, y), z];
}
function layout() {                                                               // each arc bends to its own side, so a reply does not cover the attack
  arcs = []; for (const e of [...ex || [], ...near]) if (isOn(e)) {
    const a = anchor(e.a), b = anchor(e.b), z = Math.min(a[2], b[2]); if (z <= 0) continue; const dx = b[0] - a[0], dy = b[1] - a[1], L = Math.hypot(dx, dy) || 1, h = L * (.2 + .09 * e.lane) + 8;
    arcs.push({ e, a, b, z, L, c: [(a[0] + b[0]) / 2 + dy / L * h, (a[1] + b[1]) / 2 - dx / L * h] });
  }
}
const along = ({ a, b, c }, t) => { const s = 1 - t; return [s * s * a[0] + 2 * s * t * c[0] + t * t * b[0], s * s * a[1] + 2 * s * t * c[1] + t * t * b[1], Math.atan2(s * (c[1] - a[1]) + t * (b[1] - c[1]), s * (c[0] - a[0]) + t * (b[0] - c[0]))]; };
function drawFly(now) {
  fx.setTransform(dpr, 0, 0, dpr, 0, 0); fx.clearRect(0, 0, W, H); if (!flies()) return; layout();
  if (over.attack || over.support) fx.globalAlpha = look.veil, fx.fillStyle = look.sea, fx.fillRect(0, 0, W, H);
  const S = look.flySize * clamp(small() * 1.15, .65, 1) * clamp(Math.sqrt(view.k), 1, 1.6), lit = q => arc ? q.e === arc : !hover || q.e.a === hover || q.e.b === hover;
  for (const q of arcs) {
    q.lit = lit(q); q.al = q.z * (q.e.active ? 1 : .5) * (q.lit ? 1 : look.rest); const p = new Path2D; p.moveTo(q.a[0], q.a[1]); p.quadraticCurveTo(q.c[0], q.c[1], q.b[0], q.b[1]);
    fx.setLineDash(q.e.group ? [5, 5] : []); fx.globalAlpha = q.al * .5; fx.strokeStyle = INK; fx.lineWidth = 3.4; fx.stroke(p); fx.globalAlpha = q.al * .85; fx.strokeStyle = KINDS[q.e.kind].c; fx.lineWidth = q.e === arc ? 2.6 : 1.4; fx.stroke(p);
  }
  fx.setLineDash([]);
  arcs.forEach((q, i) => {
    if (!q.lit) return; const K = KINDS[q.e.kind], sz = S * (K.size ? K.size * look.missile : 1), life = clamp(q.L * 9, 1800, 5200) / look.flySpeed, t = reduce.matches ? .6 : ((now / life + i * .37) % 1), f = clamp(t * 1.12), p = along(q, f);
    fx.save(); fx.translate(p[0], p[1]); fx.globalAlpha = Math.min(1, q.al * 1.3) * clamp(t * 14) * (f < 1 ? 1 : 0); if (KINDS[q.e.kind].turn) fx.rotate(p[2]); fx.scale(sz * .85, sz * .85); drawIcon(fx, q.e.kind); fx.restore();
    if (f >= 1 && !reduce.matches) { const g = (t - 1 / 1.12) / (1 - 1 / 1.12); fx.globalAlpha = q.al * (1 - g); fx.strokeStyle = KINDS[q.e.kind].c; fx.lineWidth = 2; fx.beginPath(); fx.arc(q.b[0], q.b[1], 2 + g * 13 * sz, 0, 7); fx.stroke(); }
  });
}
function fleet() {                                                                // one loop while anything is shown; a single frame when motion is reduced
  cancelAnimationFrame(flying); const on = flies(); if (!on || reduce.matches) return drawFly(0);
  (function loop(now) { drawFly(now); flying = requestAnimationFrame(loop); })(performance.now());
}
function linked() {                                                                // what stays bright while a country or an arc is pointed at
  if (arc) return new Set([arc.a, arc.b]); if (!hover) return null; const s = new Set([hover, ...hover.nb.map(i => byId[i])]);
  if (flies()) for (const e of [...ex || [], ...near]) if (isOn(e)) { if (e.a === hover) s.add(e.b); if (e.b === hover) s.add(e.a); }
  if (fill === 'ally' && hover.in) { const mine = new Set([...hover.in, ...hover.out].map(x => x.b)); for (const k of C) if ([...k.in, ...k.out].some(x => mine.has(x.b))) s.add(k); }
  return s;
}
function arcAt(p) { let best = 6, hit = null; for (const q of arcs) if (q.lit || arc) for (let i = 0; i <= 40; i++) { const s = along(q, i / 40), d = Math.hypot(s[0] - p[0], s[1] - p[1]) - Math.min(4, q.L / 90); if (d < best && i > 2 && i < 38) { best = d; hit = q.e; } } return hit; }
function arcText(e) {
  const p = (x, c) => { const d = document.createElement('div'); d.textContent = x; if (c) d.style.color = c; return d; }, b = document.createElement('b'); b.textContent = `${e.a.name} to ${e.b.name}`;
  return [b, p(`${KINDS[e.kind].name}${e.group ? ` (${e.group})` : ''}, ${e.years}${e.active && e.years.endsWith('2026') ? ', ongoing' : ''}`, KINDS[e.kind].c), p(e.what), p(`Checked ${new Date(e.checked + 'T12:00').toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' })}. Source: ${new URL(e.source).hostname.replace(/^www\./, '')}`, '#b9c3da')];
}
function exText(k) {
  const by = {}; if (over.attack && fill !== 'rel') for (const e of near) if (e.a === k && e.mutual || !e.mutual && (e.a === k || e.b === k)) { const key = e.mutual ? 'Fighting with' : KINDS.attack[e.a === k ? 'out' : 'in']; (by[key] ??= { c: KINDS.attack.c, n: [] }).n.push(e.a === k ? e.b.name : e.a.name); }
  for (const e of ex || []) if (isOn(e) && (e.a === k || e.b === k)) { const o = e.a === k, key = KINDS[e.kind][o ? 'out' : 'in']; (by[key] ??= { c: KINDS[e.kind].c, n: [] }).n.push((o ? e.b.name : e.a.name) + (e.group ? ` (${e.group})` : '')); }
  return Object.entries(by).map(([key, { c, n }]) => { const d = document.createElement('div'), h = document.createElement('span'); h.textContent = key + ': '; h.style.color = c; d.append(h, n.sort((a, b) => a.localeCompare(b)).join(', ')); return d; });
}

// ---------- painting
const mix = (a, b, t) => `rgb(${a.map((v, i) => Math.round(lerp(v, b[i], t))).join()})`;
const offscreen = b => !b || b[2] < 0 || b[3] < 0 || b[0] > W || b[1] > H;
function trace(l) { const p = new Path2D; let pen = false; const g = weight('globe') === 1; for (let j = 0; j < l.map.length; j++) { const q = geoPlace(l, j); if (g && !l.closed && q[2] < 0) { pen = false; continue; } pen ? p.lineTo(q[0], q[1]) : p.moveTo(q[0], q[1]); pen = true; } if (l.closed) p.closePath(); return p; }
function outline() {
  const p = new Path2D, wm = weight('map'), wg = weight('globe'), w = wm + wg;
  for (const side of [1, -1]) for (let i = 0; i <= 60; i++) {
    const lat = side * (-90 + 3 * i), q = equalEarth(LON0 + side * 180, lat), x = (q[0] * wm + side * Math.cos(lat * RAD) * GR * wg) / w, y = (q[1] * wm - Math.sin(lat * RAD) * GR * wg) / w;
    p.lineTo(...place(x, y));
  }
  p.closePath(); return p;
}
function paint() {
  dirty = false; if (!N) return;
  const wt = weight('topology'), wg = weight('globe'), geo = clamp(1 - wt * 2.2);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0); build();
  document.body.style.setProperty('--bg', mix(rgb(look.deep), rgb(look.sea), clamp(wt * 2.2))); document.body.classList.toggle('zoomed', view.k > 1.02); ctx.clearRect(0, 0, W, H);
  if (geo > 0) {
    ctx.globalAlpha = geo; ctx.fillStyle = look.sea; ctx.fill(outline());
    ctx.strokeStyle = bright(look.sea) ? '#0000001f' : '#ffffff2e'; ctx.lineWidth = .8; if (look.grid) for (const l of lines) ctx.stroke(trace(l));
    if (wg < 1 || ata.u.some(v => onGlobe(v)[2] > 0)) { ctx.fillStyle = '#dfe8e6'; ctx.fill(trace(ata)); }
    ctx.globalAlpha = 1;
  }
  seaLabels(wt, wg);
  const lit = linked(), ang = k => k.tl[2] * RAD * wt;
  for (const k of C) {
    const f = fill === 'flags' && flag[k.id]; ctx.fillStyle = f ? f.avg : fill === 'ally' ? blocFill(k, wt) : fill === 'rel' ? look.dark : CONT[k.cont];
    if (k.far) { ctx.globalAlpha = 1 - wg; ctx.fill(k.far); ctx.globalAlpha = 1; }
    ctx.fill(k.path);
    if (f) k.r.forEach((r, i) => {
      if (offscreen(r.box) || (wg && r.back) || (i && Math.max(r.box[2] - r.box[0], r.box[3] - r.box[1]) < 14)) return;
      ctx.save(); ctx.clip(i ? ringPath(r) : k.path); drawFlag(f, r, ang(k), k, i ? 0 : wt); ctx.restore();
    });
    if (fill === 'rel' && rel) glow(k, wt, wg);
    if (lit && !lit.has(k)) { ctx.globalAlpha = look.dim; ctx.fillStyle = look.sea; ctx.fill(k.path); ctx.globalAlpha = 1; }
    if (hover) { if (k === hover) { ctx.fillStyle = fill === 'rel' ? '#ffffff2e' : '#ffffffb8'; ctx.fill(k.path); } }
  }
  const lw = lerp(clamp(.55 * Math.sqrt(view.k), .55, 1.4), 1.9 * T.s, wt) * look.line; ctx.strokeStyle = INK; ctx.lineJoin = 'round'; ctx.lineWidth = lw || 1e-3;
  ctx.stroke(paths.both); if (wt > 0) { ctx.globalAlpha = wt; ctx.stroke(paths.tp); } if (wt < 1) { ctx.globalAlpha = 1 - wt; ctx.stroke(paths.ge); }
  ctx.globalAlpha = 1; drawJags(wt, wg); labels(wt, wg, ang); if (reduce.matches) drawFly(0);
}
// Where a label sits and how big it is. Each layout's size is settled in pixels first and only then blended,
// so the size limit used on the map and globe cannot make text jump when a morph starts or ends.
function spot(k, wt, wg, limit) {
  const wm = weight('map'), px = (size, mode) => size * fit(mode) * view.k;
  let x = k.tl[0] * wt + k.gxy[0] * wm, y = k.tl[1] * wt + k.gxy[1] * wm, s = px(k.tl[3], 'topology') * wt + Math.min(limit, px(k.gl[2], 'map')) * wm, al = 1;
  if (wg) { const g = onGlobe(k.gu); x += g[0] * wg; y += g[1] * wg; s += Math.min(limit, px(k.gl[2] * 1.8 * Math.max(.3, g[2]), 'globe')) * wg; al = lerp(1, clamp((g[2] - .15) * 5), wg); }
  al *= clamp((s - lerp(5.5, 2.5, wt)) / 2); const q = place(x, y);
  return al <= 0 || q[0] < -200 || q[1] < -200 || q[0] > W + 200 || q[1] > H + 200 ? null : { q, s, al };
}
function seaLabels(wt, wg) {
  if (!look.seaNames) return;
  ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic'; ctx.fillStyle = bright(look.sea) ? '#3c4654' : mix(rgb(look.sea), [255, 255, 255], .72);
  for (const k of SEAS) {
    const p = spot(k, wt, wg, 30); if (!p) continue;
    ctx.save(); ctx.globalAlpha = p.al; ctx.translate(...p.q); ctx.rotate(k.tl[2] * RAD * wt); ctx.font = `italic ${p.s}px Andika, "Trebuchet MS", sans-serif`;
    const bend = k.tl[4] ? wt / (k.tl[4] * T.s) : 0, b = p.s * .33;       // curvature of the river, easing to straight
    if (!bend) ctx.fillText(k.t, 0, b);
    else {
      const all = ctx.measureText(k.t).width;
      for (let i = 0; i < k.t.length; i++) {
        const w = ctx.measureText(k.t[i]).width, d = ctx.measureText(k.t.slice(0, i + 1)).width - w / 2 - all / 2, a = d * bend;
        ctx.save(); ctx.translate(Math.sin(a) / bend, (1 - Math.cos(a)) / bend); ctx.rotate(a); ctx.fillText(k.t[i], 0, b); ctx.restore();
      }
    }
    ctx.restore();
  }
}
function labels(wt, wg, ang) {
  const lit = linked();
  if (!look.names) return;
  ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic'; ctx.lineJoin = 'round';
  for (const k of C) {
    const p = spot(k, wt, wg, 26); if (!p) continue; const { q, s, al } = p;
    ctx.save(); ctx.globalAlpha = al * (lit && !lit.has(k) ? 1 - look.dim * .8 : 1); ctx.translate(...q); ctx.rotate(ang(k)); ctx.font = `${s}px Andika, "Trebuchet MS", sans-serif`;
    k.lines.forEach((t, i) => {
      const b = s * (BASE + (i - (k.lines.length - 1) / 2) * PITCH);
      if (fill === 'flags' || fill === 'ally' || fill === 'rel') { ctx.strokeStyle = fill === 'rel' && !bright(look.dark) ? look.dark : '#fff'; ctx.lineWidth = s * .26; ctx.strokeText(t, 0, b); }
      ctx.fillStyle = fill === 'rel' && !bright(look.dark) ? '#fff' : '#000'; ctx.fillText(t, 0, b);
    });
    ctx.restore();
  }
}
const BASE = .415, PITCH = .89;                                             // Andika metrics, as fitted to the poster
function draw() { if (!dirty) { dirty = true; requestAnimationFrame(paint); } }

// ---------- look panel
function applyLook(save) {
  const st = document.documentElement.style; st.setProperty('--ui', look.ui); st.setProperty('--on-ui', bright(look.ui) ? '#12151b' : '#fff'); st.colorScheme = bright(look.sea) ? 'light' : 'dark';
  document.body.classList.toggle('still', !look.pulse); st.setProperty('--pulse', 1.1 / look.pulseRate + 's'); if (save) try { localStorage.setItem('look', JSON.stringify(look)); } catch {}
  for (const i of document.querySelectorAll('[data-look]')) i.type === 'checkbox' ? i.checked = look[i.dataset.look] : i.value = look[i.dataset.look];
  document.querySelectorAll('[data-preset]').forEach(b => b.setAttribute('aria-pressed', Object.entries(preset(b.dataset.preset)).every(([k, v]) => look[k] === v)));
  legend(false); draw();
}
function buildLook() {
  const box = $('lookList'), row = document.createElement('div'); row.className = 'presets';
  for (const n in PRESETS) { const b = document.createElement('button'); b.textContent = n; b.dataset.preset = n; b.onclick = () => { Object.assign(look, preset(n)); applyLook(true); }; row.append(b); }
  box.append(row);
  for (const [k, name, a, b] of CONTROLS) {
    const l = document.createElement('label'), i = document.createElement('input'); i.dataset.look = k; i.type = a === true ? 'checkbox' : a === undefined ? 'color' : 'range'; if (b) { i.min = a; i.max = b; i.step = .05; }
    i.oninput = () => { look[k] = a === true ? i.checked : b ? +i.value : i.value; applyLook(true); }; l.append(name, i); box.append(l);
  }
  $('lookReset').onclick = () => { look = { ...START }; applyLook(true); };
  $('lookCopy').onclick = async () => { let ok = true; try { await navigator.clipboard.writeText(JSON.stringify(look)); } catch { ok = false; } $('lookCopy').textContent = ok ? 'Copied' : 'Could not copy'; setTimeout(() => $('lookCopy').textContent = 'Copy settings', 1500); };
  $('lookBtn').onclick = $('lookClose').onclick = () => { const a = $('look'); a.hidden = !a.hidden; $('lookBtn').setAttribute('aria-expanded', !a.hidden); if (!a.hidden) { $('about').hidden = true; $('aboutBtn').setAttribute('aria-expanded', false); } else $('lookBtn').focus(); };
}

// ---------- morphing
function sync() {
  const s = settled(); document.querySelectorAll('[data-mode]').forEach(b => b.setAttribute('aria-pressed', b.dataset.mode === (queued || (anim ? (anim.b ? to : from) : s))));
  document.querySelectorAll('[data-fill]').forEach(b => b.setAttribute('aria-pressed', b.dataset.fill === fill));
  $('from').textContent = NAMES[from]; $('to').textContent = NAMES[to]; $('u').value = Math.round(u * 1000); $('key').hidden = !hasKey(); document.querySelectorAll('[data-over]').forEach(b => b.setAttribute('aria-pressed', over[b.dataset.over])); $('blurb').style.opacity = hasKey() ? 0 :  clamp(weight('topology') * 3 - 2);
}
const ease = t => t < .5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2;
function run(b) {
  hover = null; $('tip').hidden = true; const a = u, v0 = { ...view }, t0 = performance.now(), ms = reduce.matches ? 1 : 2600 * Math.max(.35, Math.abs(b - a)), id = anim = { b };
  (function step(now) {
    if (anim !== id) return; const t = clamp((now - t0) / ms), e = ease(t), v = Math.min(1, e * 2.5);
    u = t === 1 ? b : lerp(a, b, e); view = { k: Math.exp(lerp(Math.log(v0.k), 0, v)), x: lerp(v0.x, 0, v), y: lerp(v0.y, 0, v) };
    if (t < 1) requestAnimationFrame(step); else { anim = null; const q = queued; queued = null; if (q) go(q); }
    sync(); draw();
  })(t0);
  sync();
}
function go(mode) {
  if (mode === to) return u < 1 || anim ? run(1) : undefined;
  if (mode === from) return u > 0 || anim ? run(0) : undefined;
  const s = !anim && settled(); if (s) { from = s; to = mode; u = 0; return run(1); }
  queued = mode; if (anim) sync(); else run(u < .5 ? 0 : 1);
}
document.querySelectorAll('[data-mode]').forEach(b => b.onclick = () => { go(b.dataset.mode); history.replaceState(null, '', '#' + b.dataset.mode); });
document.querySelectorAll('[data-fill]').forEach(b => b.onclick = () => { fill = b.dataset.fill; if (fill === 'flags') loadFlags(); if (fill === 'ally') loadBlocs(); if (fill === 'rel') loadRel(); legend(); setHover(null); fleet(); sync(); draw(); });
document.querySelectorAll('[data-over]').forEach(b => b.onclick = () => { over[b.dataset.over] = !over[b.dataset.over]; arc = null; loadEx(); legend(); setHover(null); sync(); fleet(); });
$('u').oninput = e => { anim = queued = null; hover = null; $('tip').hidden = true; u = e.target.value / 1000; sync(); draw(); };
addEventListener('hashchange', () => { const h = location.hash.slice(1); if (NAMES[h]) go(h); });

// ---------- pan, rotate, zoom, inspect
const isGlobe = () => settled() === 'globe', ptr = new Map; let moved = 0, pinch = 0;
function zoomAt(f, x = box.x, y = box.y) {
  const k = clamp(view.k * f, 1, 60); f = k / view.k; view.k = k;
  if (isGlobe()) view.x = view.y = 0; else { view.x = (view.x + box.x - x) * f + x - box.x; view.y = (view.y + box.y - y) * f + y - box.y; }
  if (k === 1) view.x = view.y = 0; draw();
}
function turn(dx, dy) { const d = 57.3 / (GR * fit('globe') * view.k); rot = [((rot[0] - dx * d) % 360 + 360) % 360, clamp(rot[1] + dy * d, -90, 90)]; draw(); }
function pan(dx, dy) { if (isGlobe()) turn(dx, dy); else { const [a, b] = [W * view.k / 2, H * view.k / 2]; view.x = clamp(view.x + dx, -a, a); view.y = clamp(view.y + dy, -b, b); draw(); } }
const local = e => { const r = cv.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
cv.onpointerdown = e => { cv.setPointerCapture(e.pointerId); ptr.set(e.pointerId, local(e)); moved = 0; pinch = 0; };
cv.onpointermove = e => {
  const p = local(e), o = ptr.get(e.pointerId);
  if (!o) { if (e.pointerType === 'mouse') inspect(p); return; }
  ptr.set(e.pointerId, p); moved += Math.hypot(p[0] - o[0], p[1] - o[1]);
  if (ptr.size === 1) { if (moved > 4) { setHover(null); pan(p[0] - o[0], p[1] - o[1]); } }
  else { const [a, b] = [...ptr.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]); if (pinch) zoomAt(d / pinch, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2); pinch = d; }
};
cv.onpointerup = cv.onpointercancel = e => { ptr.delete(e.pointerId); pinch = 0; if (e.type === 'pointerup' && moved <= 4) inspect(local(e)); };
cv.onpointerleave = () => { if (!ptr.size) setHover(null); };
cv.addEventListener('wheel', e => { e.preventDefault(); setHover(null); zoomAt(Math.exp(-e.deltaY * (e.ctrlKey ? .01 : .0018)), ...local(e)); }, { passive: false });
cv.onkeydown = e => { const d = { ArrowLeft: [40, 0], ArrowRight: [-40, 0], ArrowUp: [0, 40], ArrowDown: [0, -40] }[e.key]; if (d) { e.preventDefault(); pan(...d); } else if (e.key === '+' || e.key === '=') zoomAt(1.5); else if (e.key === '-') zoomAt(1 / 1.5); };
$('zin').onclick = () => zoomAt(1.6); $('zout').onclick = () => zoomAt(1 / 1.6); $('zfit').onclick = () => { view = { k: 1, x: 0, y: 0 }; rot = [15, 20]; draw(); };
function inspect(p) {
  if (anim || !N) return; let k = null; ctx.setTransform(1, 0, 0, 1, 0, 0);
  for (let i = C.length; i-- && !k;) if (C[i].path && ctx.isPointInPath(C[i].path, p[0], p[1])) k = C[i];
  const t = $('tip'), on = flies(), was = arc, hit = on ? arcAt(p) : null;
  if (hit) { setHover(null); arc = hit; t.hidden = false; t.replaceChildren(...(hit.near ? relText(hit.a, hit.b) : arcText(hit))); if (reduce.matches) drawFly(0); } else { arc = null; setHover(k, p); }
  if (arc !== was) draw(); if (!hit && !k) return;
  t.style.transform = `translate(${clamp(p[0] + 16, 0, Math.max(0, W - t.offsetWidth - 8))}px,${clamp(p[1] + 18 + t.offsetHeight > H ? p[1] - t.offsetHeight - 12 : p[1] + 18, 0, H)}px)`;
}
function setHover(k, p) {
  const t = $('tip'); t.hidden = !k; if (!k && arc) { arc = null; draw(); }
  if (k && p && fill === 'rel' && rel) t.replaceChildren(...relText(k, borderAt(k, p)), ...exText(k));
  if (k === hover) return; hover = k; draw(); if (!k || (fill === 'rel' && rel)) return;
  const b = document.createElement('b'); b.textContent = k.name; if (fill === 'ally' && k.in) return t.replaceChildren(b, ...allyText(k), ...exText(k));
  t.replaceChildren(b, k.nb.length ? 'Borders ' + k.nb.map(i => byId[i].name).sort((a, b) => a.localeCompare(b)).join(', ') : 'No land borders', ...exText(k));
}
function allyText(k) {
  const p = x => { const e = document.createElement('div'); e.textContent = x; return e; };
  return [...(k.in.length ? [p(k.in.map(x => x.b.with ? `${x.b.name} (${x.b.with[k.id]})` : x.b.name).join(', '))] : k.out.length ? [] : [p('Not a member of any listed bloc')]), ...k.out.map(x => p(`${x.b.name}: ${x.note}`)), ...k.also.map(x => p(`${x.b.name}: ${x.note}`))];
}
$('aboutBtn').onclick = $('aboutClose').onclick = () => { const a = $('about'); a.hidden = !a.hidden; $('aboutBtn').setAttribute('aria-expanded', !a.hidden); $('look').hidden = true; $('lookBtn').setAttribute('aria-expanded', false); if (a.hidden) $('aboutBtn').focus(); };

const ro = new ResizeObserver(() => { W = cv.clientWidth; H = cv.clientHeight; const b = $('stage').getBoundingClientRect(); box = { x: b.left + b.width / 2, y: b.top + b.height / 2, w: b.width, h: b.height }; dpr = Math.min(2.5, devicePixelRatio || 1); cv.width = W * dpr; cv.height = H * dpr; pulse.width = cv.width; pulse.height = cv.height; fly.width = cv.width; fly.height = cv.height; if (N) paint(); });
ro.observe(cv); ro.observe($('stage'));
setRotation(); buildLook(); applyLook(); sync();
fetch('data.json').then(r => { if (!r.ok) throw r.status; return r.json(); }).then(d => {
  load(d); const h = location.hash.slice(1); if (h === 'map') u = 1; else if (h === 'globe') { to = 'globe'; u = 1; }
  sync(); draw(); document.fonts?.load('20px Andika').then(draw);
}).catch(() => { $('blurb').textContent = 'The map data could not be loaded. Reload the page to try again.'; $('blurb').style.display = 'block'; });
}
