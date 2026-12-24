// Three layouts of the same vertices (poster, Equal Earth, orthographic globe); any two can be blended.
{
const $ = id => document.getElementById(id), cv = $('map'), ctx = cv.getContext('2d');
const RAD = Math.PI / 180, LON0 = 11.5, GR = 800, K = 2700 / (2 * 2.7066);
const NAMES = { topology: 'Topology', map: 'World map', globe: 'Globe' };
const EXT = { topology: [850, 850], map: [1372, 672], globe: [822, 822] };   // half extents used to fit the view
const CONT = { A: '#74d7ca', E: '#d88672', F: '#d9d873', M: '#7cab58', O: '#c983bd' };
const LAND = '#a0c887', INK = '#0b1020', SEA = [44, 76, 143], DEEP = [28, 50, 102];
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
const lerp = (a, b, t) => a + (b - a) * t, clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const undelta = (a, q) => { const o = new Float64Array(a.length); let x = 0, y = 0; for (let i = 0; i < a.length; i += 2) { o[i] = (x += a[i]) / q; o[i + 1] = (y += a[i + 1]) / q; } return o; };

// ---------- state
let C = [], N = 0, P = {}, XYZ, Z, X, Y, bits, byId = {}, ata, lines = [];
let from = 'topology', to = 'map', u = 0, anim = null, queued = null, fill = 'green', hover = null;
let rot = [15, 20], globeFor = '', view = { k: 1, x: 0, y: 0 }, W = 1, H = 1, box = { x: 0, y: 0, w: 1, h: 1 }, dpr = 1, dirty = false;
const weight = m => (from === m ? 1 - u : 0) + (to === m ? u : 0);
const settled = () => u === 0 ? from : u === 1 ? to : null;

function load(d) {
  C = d.c; for (const c of C) for (const r of c.r) N += r.b.length;
  P = { topology: new Float32Array(2 * N), map: new Float32Array(2 * N), globe: new Float32Array(2 * N) };
  XYZ = new Float32Array(3 * N); Z = new Float32Array(N); X = new Float32Array(N); Y = new Float32Array(N); bits = new Uint8Array(N);
  let i = 0;
  for (const c of [...C, ...SEAS]) { c.gxy = equalEarth(c.gl[0], c.gl[1]); c.gu = unit(c.gl[0], c.gl[1]); }
  for (const c of C) {
    byId[c.id] = c; c.lines = c.t.split('\n');
    for (const r of c.r) {
      const g = undelta(r.g, 1e4), t = undelta(r.t, 20), n = r.b.length; r.i0 = i; r.i1 = i + n;
      for (let j = 0; j < n; j++, i++) {
        const lon = g[2 * j], lat = g[2 * j + 1];
        P.topology[2 * i] = t[2 * j]; P.topology[2 * i + 1] = t[2 * j + 1];   // the poster, turned so that north is up
        P.map.set(equalEarth(lon, lat), 2 * i); XYZ.set(unit(lon, lat), 3 * i); bits[i] = +r.b[j];
      }
      r.g = r.t = r.b = null;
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
        const v = bits[i], j = i + 1 === r.i1 ? r.i0 : i + 1;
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
  legend(); $('key').open = innerWidth > 900; sync(); draw();
}
function stripeTile(st) {
  const k = document.createElement('canvas'); k.width = BAND * st.length; k.height = BAND; const g = k.getContext('2d');
  st.forEach((x, i) => { g.fillStyle = x.off ? NONE : x.c; g.fillRect(i * BAND, 0, BAND, BAND); if (x.off) { g.fillStyle = x.c; g.fillRect(i * BAND, 0, BAND, BAND * .5); } });
  return k;
}
function blocFill(k, wt) {                                                        // stripes are pinned to the country and sized to it
  if (!k.tile) return k.stripes?.[0]?.c || NONE;
  const b = k.r.find(r => r.box)?.box; if (!b) return k.stripes[0].c;
  const w = clamp(Math.sqrt(Math.min(b[2] - b[0], b[3] - b[1])) * 1.1, 2, 16) / BAND;
  k.tile.setTransform(new DOMMatrix().translate((b[0] + b[2]) / 2, (b[1] + b[3]) / 2).rotate(45 + k.tl[2] * wt).scale(w)); return k.tile;
}
function legend() {
  const box = $('keyList'), el = (t, c, x) => { const e = document.createElement(t); if (c) e.className = c; if (x) e.textContent = x; return e; };
  const row = (name, bg) => { const l = el('li'), s = el('span', 'sw'); s.style.background = bg; l.append(s, name); return l; };
  const hatch = c => `repeating-linear-gradient(45deg,${c} 0 3px,${NONE} 3px 6px)`; box.replaceChildren();
  for (const [kind, title] of [['military', 'Defence pacts'], ['political', 'Political and economic']]) {
    const ul = el('ul'); ul.append(...blocs.filter(b => b.kind === kind).map(b => row(b.name, b.color))); box.append(el('h3', '', title), ul);
  }
  const ul = el('ul'); ul.append(row('Suspended or disputed', hatch('#5b6270')), row('None of these', NONE)); box.append(el('h3', '', 'Other'), ul);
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
  document.body.style.setProperty('--bg', mix(DEEP, SEA, clamp(wt * 2.2))); document.body.classList.toggle('zoomed', view.k > 1.02); ctx.clearRect(0, 0, W, H);
  if (geo > 0) {
    ctx.globalAlpha = geo; ctx.fillStyle = mix(SEA, SEA, 0); ctx.fill(outline());
    ctx.strokeStyle = '#ffffff2e'; ctx.lineWidth = .8; for (const l of lines) ctx.stroke(trace(l));
    if (wg < 1 || ata.u.some(v => onGlobe(v)[2] > 0)) { ctx.fillStyle = '#dfe8e6'; ctx.fill(trace(ata)); }
    ctx.globalAlpha = 1;
  }
  seaLabels(wt, wg);
  const near = hover && new Set(hover.nb), ang = k => k.tl[2] * RAD * wt;
  for (const k of C) {
    const f = fill === 'flags' && flag[k.id]; ctx.fillStyle = f ? f.avg : fill === 'ally' ? blocFill(k, wt) : fill === 'cont' ? CONT[k.cont] : LAND;
    if (k.far) { ctx.globalAlpha = 1 - wg; ctx.fill(k.far); ctx.globalAlpha = 1; }
    ctx.fill(k.path);
    if (f) k.r.forEach((r, i) => {
      if (offscreen(r.box) || (wg && r.back) || (i && Math.max(r.box[2] - r.box[0], r.box[3] - r.box[1]) < 14)) return;
      ctx.save(); ctx.clip(i ? ringPath(r) : k.path); drawFlag(f, r, ang(k), k, i ? 0 : wt); ctx.restore();
    });
    if (hover) { if (k === hover) { ctx.fillStyle = '#ffffffb8'; ctx.fill(k.path); } else if (fill !== 'ally' && near.has(k.id)) { ctx.fillStyle = '#ffffff5c'; ctx.fill(k.path); } }
  }
  const lw = lerp(clamp(.55 * Math.sqrt(view.k), .55, 1.4), 1.9 * T.s, wt); ctx.strokeStyle = INK; ctx.lineJoin = 'round'; ctx.lineWidth = lw;
  ctx.stroke(paths.both); if (wt > 0) { ctx.globalAlpha = wt; ctx.stroke(paths.tp); } if (wt < 1) { ctx.globalAlpha = 1 - wt; ctx.stroke(paths.ge); }
  ctx.globalAlpha = 1; labels(wt, wg, ang);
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
  ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic'; ctx.fillStyle = '#c9dcff';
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
  ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic'; ctx.lineJoin = 'round';
  for (const k of C) {
    const p = spot(k, wt, wg, 26); if (!p) continue; const { q, s, al } = p;
    ctx.save(); ctx.globalAlpha = al; ctx.translate(...q); ctx.rotate(ang(k)); ctx.font = `${s}px Andika, "Trebuchet MS", sans-serif`;
    k.lines.forEach((t, i) => {
      const b = s * (BASE + (i - (k.lines.length - 1) / 2) * PITCH);
      if (fill === 'flags' || fill === 'ally') { ctx.strokeStyle = '#fff'; ctx.lineWidth = s * .26; ctx.strokeText(t, 0, b); }
      ctx.fillStyle = '#000'; ctx.fillText(t, 0, b);
    });
    ctx.restore();
  }
}
const BASE = .415, PITCH = .89;                                             // Andika metrics, as fitted to the poster
function draw() { if (!dirty) { dirty = true; requestAnimationFrame(paint); } }

// ---------- morphing
function sync() {
  const s = settled(); document.querySelectorAll('[data-mode]').forEach(b => b.setAttribute('aria-pressed', b.dataset.mode === (queued || (anim ? (anim.b ? to : from) : s))));
  document.querySelectorAll('[data-fill]').forEach(b => b.setAttribute('aria-pressed', b.dataset.fill === fill));
  $('from').textContent = NAMES[from]; $('to').textContent = NAMES[to]; $('u').value = Math.round(u * 1000); $('key').hidden = fill !== 'ally' || !blocs; $('blurb').style.opacity = fill === 'ally' ? 0 :  clamp(weight('topology') * 3 - 2);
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
document.querySelectorAll('[data-fill]').forEach(b => b.onclick = () => { fill = b.dataset.fill; if (fill === 'flags') loadFlags(); if (fill === 'ally') loadBlocs(); setHover(null); sync(); draw(); });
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
  setHover(k); if (!k) return; const t = $('tip');
  t.style.transform = `translate(${clamp(p[0] + 16, 0, Math.max(0, W - t.offsetWidth - 8))}px,${clamp(p[1] + 18 + t.offsetHeight > H ? p[1] - t.offsetHeight - 12 : p[1] + 18, 0, H)}px)`;
}
function setHover(k) {
  const t = $('tip'); t.hidden = !k; if (k === hover) return; hover = k; draw(); if (!k) return;
  const b = document.createElement('b'); b.textContent = k.name; if (fill === 'ally' && k.in) return t.replaceChildren(b, ...allyText(k));
  t.replaceChildren(b, k.nb.length ? 'Borders ' + k.nb.map(i => byId[i].name).sort((a, b) => a.localeCompare(b)).join(', ') : 'No land borders');
}
function allyText(k) {
  const p = x => { const e = document.createElement('div'); e.textContent = x; return e; };
  return [...(k.in.length ? [p(k.in.map(x => x.b.with ? `${x.b.name} (${x.b.with[k.id]})` : x.b.name).join(', '))] : k.out.length ? [] : [p('Not a member of any listed bloc')]), ...k.out.map(x => p(`${x.b.name}: ${x.note}`)), ...k.also.map(x => p(`${x.b.name}: ${x.note}`))];
}
$('aboutBtn').onclick = $('aboutClose').onclick = () => { const a = $('about'); a.hidden = !a.hidden; $('aboutBtn').setAttribute('aria-expanded', !a.hidden); if (a.hidden) $('aboutBtn').focus(); };

const ro = new ResizeObserver(() => { W = cv.clientWidth; H = cv.clientHeight; const b = $('stage').getBoundingClientRect(); box = { x: b.left + b.width / 2, y: b.top + b.height / 2, w: b.width, h: b.height }; dpr = Math.min(2.5, devicePixelRatio || 1); cv.width = W * dpr; cv.height = H * dpr; if (N) paint(); });
ro.observe(cv); ro.observe($('stage'));
setRotation(); sync();
fetch('data.json').then(r => { if (!r.ok) throw r.status; return r.json(); }).then(d => {
  load(d); const h = location.hash.slice(1); if (h === 'map') u = 1; else if (h === 'globe') { to = 'globe'; u = 1; }
  sync(); draw(); document.fonts?.load('20px Andika').then(draw);
}).catch(() => { $('blurb').textContent = 'The map data could not be loaded. Reload the page to try again.'; $('blurb').style.display = 'block'; });
}
