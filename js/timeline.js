// The timeline: ruler, graphics, clips with small pictures, the tracking colours and the sound. Drawn on one canvas, only what is in view.
import { clamp, byHand } from './logic.js';
import { cardLength, KINDS } from './weekly.js';
import { RATE } from './media-rate.js';
const R = 24, G = 30, F = 54, S = 9, A = 34, Y = { card: R + 6, clip: R + G + 12 }; export const HEIGHT = Y.clip + F + S + A + 10;
const COL = { ball: '#c6ff3d', player: '#7f9cd6', play: '#f2b33d', hand: '#b58cff', wait: '#26314a' }, EDGE = 9, PAD = 22, MIN = 0.2;
const stamp = (s, f) => `${Math.floor(s / 60)}:${(s % 60).toFixed(f).padStart(f ? 3 + f : 2, '0')}`;
export class Timeline {
  constructor(box, api) {
    Object.assign(this, { box, api, zoom: 60, seen: new Map(), drag: null, hover: null, fitted: true }); this.wide = document.createElement('div'); this.wide.className = 'wide'; this.can = document.createElement('canvas'); this.wide.append(this.can); box.append(this.wide); this.still = matchMedia('(prefers-reduced-motion: reduce)');
    this.can.style.height = HEIGHT + 'px'; new ResizeObserver(() => { if (this.fitted) this.fit(); else this.draw(); }).observe(box); box.addEventListener('scroll', () => this.draw());
    box.addEventListener('wheel', e => { if (!(e.ctrlKey || e.metaKey)) { if (!e.shiftKey && Math.abs(e.deltaY) > Math.abs(e.deltaX) && this.wide.clientWidth > box.clientWidth + 2) { e.preventDefault(); box.scrollLeft += e.deltaY; } return; } e.preventDefault(); this.scale(this.zoom * Math.exp(-e.deltaY * 0.01), e.clientX - box.getBoundingClientRect().left); }, { passive: false });
    this.can.addEventListener('pointerdown', e => this.down(e)); this.can.addEventListener('pointermove', e => { if (!this.drag) { const h = this.hit(e); this.hover = h; this.can.style.cursor = h.edge ? 'ew-resize' : h.type === 'clip' || h.type === 'card' ? 'grab' : 'pointer'; this.draw(); } }); this.can.addEventListener('pointerleave', () => { this.hover = null; this.draw(); });
  }
  get least() { return Math.max(2, (this.box.clientWidth - 2 * PAD) / Math.max(1, this.api.total())); }
  x(T) { return PAD + T * this.zoom - this.box.scrollLeft; }
  T(x) { return (x - PAD + this.box.scrollLeft) / this.zoom; }
  scale(z, at) { const T = this.T(at), lo = this.least; this.zoom = clamp(z, Math.min(lo, 400), 400); this.fitted = this.zoom <= lo * 1.001; this.size(); this.box.scrollLeft = PAD + T * this.zoom - at; this.draw(); this.api.zoomed(); }
  fit() { this.fitted = true; this.zoom = clamp(this.least, 2, 200); this.size(); this.box.scrollLeft = 0; this.draw(); this.api.zoomed(); }
  part(v) { const lo = Math.min(this.least, 399); if (v == null) return clamp(Math.log(this.zoom / lo) / Math.log(400 / lo), 0, 1); this.scale(lo * (400 / lo) ** v, clamp(this.x(this.api.now()), 0, this.box.clientWidth)); }
  size() { this.wide.style.width = Math.max(this.box.clientWidth, Math.ceil(this.api.total() * this.zoom + 2 * PAD)) + 'px'; }
  follow() { const x = this.x(this.api.now()), w = this.box.clientWidth; if (x < 0 || x > w - 40) this.box.scrollLeft += x - w * 0.15; }
  places() { let T = 0; return this.api.clips().map((c, i) => { const p = { c, i, T, L: c.b - c.a }; T += p.L; return p; }); }
  hit(e) { const r = this.can.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top, T = this.T(x), near = e.pointerType === 'touch' ? 18 : EDGE; if (y < R) return { type: 'ruler', x, y, T };
    if (y < Y.clip - 4) { for (const g of [...this.api.cards()].reverse()) { const a = this.x(g.t), b = this.x(g.t + cardLength(g)); if (x >= a - 3 && x <= b + 3) return { type: 'card', g, x, y, T, edge: g.name && x > b - near ? 'r' : null }; } return { type: 'none', x, y, T }; }
    let best = null; for (const p of this.places()) { const a = this.x(p.T), b = this.x(p.T + p.L); if (x < a - 2 || x > b + 2) continue; const n = Math.min(near, (b - a) / 3), q = { type: 'clip', ...p, x, y, T, edge: x < a + n ? 'l' : x > b - n ? 'r' : null }; if (!best || p.c.id === this.api.sel()?.id) best = q; } return best ? { ...best, T } : { type: 'none', x, y, T }; }
  snap(T, list) { let b = T, d = 7 / this.zoom; this.stuck = null; for (const v of list) if (Math.abs(v - T) < d) { d = Math.abs(v - T); b = v; this.stuck = v; } return b; }
  joints() { const P = this.places(); return [0, ...P.map(p => p.T + p.L)]; }
  down(e) {
    if (e.button) return; const h = this.hit(e), x0 = e.clientX, api = this.api; this.can.setPointerCapture(e.pointerId); this.hover = null; let moved = false, move = () => {}, up = () => {};
    if (h.type === 'ruler' || h.type === 'none') { if (h.type === 'none') api.select(null); move = v => { const r = this.can.getBoundingClientRect(), T = this.T(v.clientX - r.left); api.seek(v.altKey ? T : this.snap(T, this.joints())); }; move(e); }
    else if (h.type === 'card') { api.select({ type: 'card', id: h.g.id }); const t0 = h.g.t, h0 = h.g.hold, L = cardLength(h.g); this.drag = { card: h.g.id }; move = v => { const d = (v.clientX - x0) / this.zoom, S = [...this.joints(), api.now()]; if (h.edge) h.g.hold = clamp(this.snap(t0 + L + d, S) - t0 - L + h0, 0, 30); else h.g.t = clamp(this.snap(t0 + d, S), 0, Math.max(0, api.total() - 0.2)); api.moved(); }; }
    else { const c = h.c; api.select({ type: 'clip', id: c.id }); const a0 = c.a, b0 = c.b, dur = api.src(c.src)?.dur || c.b, f = 1 / (api.src(c.src)?.fps || 25), cuts = (api.src(c.src)?.plan?.shots || []).slice(1).map(s => s.a), grid = t => Math.round(t / f) * f;
      if (h.edge) { this.drag = { trim: c.id, side: h.edge, a0, b0 }; const here = clamp(a0 + api.now() - h.T0, a0, b0); move = v => { const d = (v.clientX - x0) / this.zoom, S = [...cuts, ...(api.now() > h.p0 && api.now() < h.p0 + b0 - a0 ? [here] : [])]; if (h.edge === 'l') { c.a = clamp(grid(this.snap(a0 + d, S)), 0, c.b - MIN); } else c.b = clamp(grid(this.snap(b0 + d, S)), c.a + MIN, dur); this.stuck = null; api.trimming(c, h.edge); }; h.T0 = h.p0 = this.places()[h.i].T; }
      else { const grab = h.T - this.places()[h.i].T; move = v => { const r = this.can.getBoundingClientRect(), T = this.T(v.clientX - r.left) - grab, mid = T + (c.b - c.a) / 2; this.drag = { move: c.id, T }; const L = api.clips().filter(k => k !== c); let n = 0, s = 0; for (const k of L) { if (mid > s + (k.b - k.a) / 2) n++; s += k.b - k.a; } api.order([...L.slice(0, n), c, ...L.slice(n)]); }; up = () => { if (!moved) api.seek(this.T(e.clientX - this.can.getBoundingClientRect().left)); }; } }
    const auto = v => { const r = this.box.getBoundingClientRect(); if (this.wide.clientWidth > this.box.clientWidth) { if (v.clientX > r.right - 24) this.box.scrollLeft += 12; else if (v.clientX < r.left + 24) this.box.scrollLeft -= 12; } };
    this.can.onpointermove = v => { if (!moved && Math.abs(v.clientX - x0) < 4) return; moved = true; auto(v); move(v); this.draw(); };
    this.can.onpointerup = this.can.onpointercancel = () => { this.can.onpointermove = this.can.onpointerup = this.can.onpointercancel = null; const d = this.drag; this.drag = null; this.stuck = null; up(); if (moved || d) api.done(d); if (this.fitted && moved) this.fit(); else { this.size(); this.draw(); } };
  }
  draw() { if (!this.queued) { this.queued = true; requestAnimationFrame(() => { this.queued = false; this.paint(); }); } }
  paint() {
    const D = devicePixelRatio || 1, W = this.box.clientWidth, c = this.can; if (!W) return; if (c.width !== Math.round(W * D)) { c.width = Math.round(W * D); c.style.width = W + 'px'; } if (c.height !== Math.round(HEIGHT * D)) c.height = Math.round(HEIGHT * D);
    const g = c.getContext('2d'), z = this.zoom, api = this.api, total = api.total(); g.setTransform(D, 0, 0, D, 0, 0); g.clearRect(0, 0, W, HEIGHT); g.font = '500 11px Lama,system-ui'; g.textBaseline = 'middle';
    // ruler
    const step = [0.1, 0.2, 0.5, 1, 2, 5, 10, 15, 30, 60, 120, 300, 600].find(s => s * z > 62) || 600, sub = step / 5, from = Math.max(0, Math.floor(this.T(0) / sub)), to = Math.ceil(this.T(W) / sub); g.textAlign = 'center';
    for (let i = from; i <= to; i++) { const T = i * sub, x = this.x(T), big = i % 5 === 0; g.fillStyle = T > total + 1e-6 ? '#2a3550' : big ? '#8995ad' : '#46536e'; g.fillRect(Math.round(x), big ? R - 8 : R - 4, 1, big ? 8 : 4); if (big && x > 8) g.fillText(stamp(T, step < 1 ? 1 : 0), x, 8); }
    // clips
    const P = this.places(), sel = api.sel(); let going = false; const order = this.drag?.move ? [...P.filter(p => p.c.id !== this.drag.move), ...P.filter(p => p.c.id === this.drag.move)] : P, live = new Set(P.map(p => p.c.id)); for (const k of this.seen.keys()) if (!live.has(k)) this.seen.delete(k);
    let lift = 0; if (this.drag?.trim && this.drag.side === 'l') { const p = P.find(p => p.c.id === this.drag.trim); lift = p.c.a - this.drag.a0; this.liftFrom = p.i; }
    for (const p of order) { let T = p.T + (lift && p.i >= this.liftFrom ? lift : 0); const held = this.drag?.move === p.c.id; if (held) T = this.drag.T; let v = this.seen.get(p.c.id) ?? T; if (held || this.drag?.trim || this.still.matches || Math.abs(v - T) * z < 0.5) v = T; else { v += (T - v) * 0.3; going = true; } this.seen.set(p.c.id, v); this.clip(g, p, this.x(v), p.L * z, W, sel?.id === p.c.id, held); }
    if (!P.length) { g.fillStyle = '#98a3b9'; g.textAlign = 'left'; g.fillText('Add a clip to start.', 16, Y.clip + 30); }
    // graphics
    for (const e of api.cards()) { const x = this.x(e.t), w = cardLength(e) * z, on = sel?.id === e.id; if (x > W || x + w < 0) continue; g.fillStyle = on ? '#fff' : '#22304d'; g.beginPath(); g.roundRect(x, Y.card, w, G - 4, 7); g.fill(); g.save(); g.clip(); g.fillStyle = on ? '#05070c' : '#dfe6f5'; g.textAlign = 'left'; g.fillText('★ ' + KINDS[e.kind].name + (e.name ? ' · ' + e.name : ''), Math.max(x, 0) + 9, Y.card + G / 2 - 1.5); if (e.name) { g.fillStyle = on ? '#05070c' : '#98a3b9'; g.fillRect(x + w - 5, Y.card + 7, 2, G - 18); } g.restore(); }
    if (this.stuck != null) { g.fillStyle = '#ffd84d'; g.fillRect(this.x(this.stuck) - 0.5, R, 1, HEIGHT); }
    if (this.hover && this.hover.T >= 0 && this.hover.T <= total && !this.drag) { const x = this.x(this.hover.T); g.fillStyle = '#ffffff55'; g.fillRect(x, R - 4, 1, HEIGHT); }
    const x = this.x(api.now()); g.fillStyle = '#fff'; g.shadowColor = '#000'; g.shadowBlur = 4; g.fillRect(x - 1, 14, 2, HEIGHT); g.beginPath(); g.moveTo(x - 7, 12); g.lineTo(x + 7, 12); g.lineTo(x + 7, 19); g.lineTo(x, 26); g.lineTo(x - 7, 19); g.fill(); g.shadowBlur = 0; if (going) this.draw();
  }
  clip(g, { c, L }, x, w, W, on, held) {
    if (x > W + 4 || x + w < -4) return; const s = this.api.src(c.src), y = Y.clip, h = F + S + A, x0 = Math.max(0, x), x1 = Math.min(W, x + w), t = q => c.a + (q - x) / this.zoom, gap = Math.min(1, w / 8);
    g.save(); if (held) { g.shadowColor = '#000c'; g.shadowBlur = 18; g.globalAlpha = 0.94; } g.beginPath(); g.roundRect(x + gap, y, Math.max(1, w - 2 * gap), h, Math.min(8, w / 3)); g.fillStyle = '#121a2a'; g.fill(); g.shadowBlur = 0; g.clip();
    const tw = F * 16 / 9; if (s?.thumbs) for (let q = x + Math.floor((x0 - x) / tw) * tw; q < x1; q += tw) { let i = clamp(Math.floor((t(q) + tw / 2 / this.zoom) / s.step), 0, s.thumbs.length - 1), b = s.thumbs[i]; for (let d = 1; !b && d < 12; d++) b = s.thumbs[i - d]; if (b) g.drawImage(b, q, y, tw + 0.5, F); }
    // what the camera follows, moment by moment
    const yS = y + F; if (s?.plan) { let a = x0, was = null; for (let q = x0; ; q = Math.min(q + 1, x1)) { const u = Math.min(t(q), c.b - 1e-3), k = q < x1 ? byHand(c, u) ? 'hand' : s.plan.why(u) : null; if (k !== was) { if (was) { g.fillStyle = COL[was]; g.fillRect(a, yS, q - a, S - 2); } a = q; was = k; } if (q >= x1) break; } g.fillStyle = '#05070c'; for (const z of s.plan.shots.slice(1)) if (z.a > c.a && z.a < c.b) g.fillRect(x + (z.a - c.a) * this.zoom - 1, yS, 2, S); } else { g.fillStyle = COL.wait; g.fillRect(x0, yS, x1 - x0, S - 2); if (s?.part) { g.fillStyle = COL.ball; const e = x + (s.part * s.dur - c.a) * this.zoom; g.fillRect(x0, yS, clamp(e, x0, x1) - x0, S - 2); } }
    if (s?.wave) { const m = yS + S + A / 2 - 1; g.fillStyle = c.vol ? '#5f7fb8' : '#333e55'; for (let q = Math.floor(x0 / 3) * 3; q < x1; q += 3) { const a = Math.floor(t(q) * RATE), b = Math.max(a + 1, Math.floor(t(q + 3) * RATE)); let v = 0; for (let i = Math.max(0, a); i < b; i += Math.max(1, (b - a) >> 4)) if (s.wave[i] > v) v = s.wave[i]; const e = Math.max(1, v / 255 * (A - 8) * (0.25 + 0.75 * (c.vol || 1))); g.fillRect(q, m - e / 2, 2, e); } }
    else if (s?.sound === false && w > 90) { g.fillStyle = '#5b6985'; g.font = '500 11px Lama,system-ui'; g.textAlign = 'left'; g.fillText('No sound in this clip', Math.max(x, 0) + 16, yS + S + A / 2 - 1); }
    if (w > 60) { const n = `${c.vol ? '' : 'Muted · '}${L.toFixed(1)} s`; g.font = '600 11px Lama,system-ui'; g.textAlign = 'left'; const m = g.measureText(n).width, q = Math.max(x, 0) + (on ? 16 : 8); g.fillStyle = '#05070cb8'; g.beginPath(); g.roundRect(q - 4, y + 5, m + 8, 17, 5); g.fill(); g.fillStyle = '#fff'; g.fillText(n, q, y + 14); }
    g.fillStyle = '#fff'; for (const k of c.keys) if (k.t >= c.a && k.t < c.b && (!byHand(c, k.t) || c.keys.length < 12)) { const q = x + (k.t - c.a) * this.zoom; g.save(); g.translate(q, yS + 3); g.rotate(Math.PI / 4); g.shadowColor = '#000'; g.shadowBlur = 3; g.fillRect(-4, -4, 8, 8); g.restore(); }
    g.restore(); const hot = this.hover?.c === c && this.hover?.type === 'clip';
    if (on || hot) { g.strokeStyle = on ? '#ffd84d' : '#ffffff66'; g.lineWidth = on ? 2.5 : 1.5; g.beginPath(); g.roundRect(x + 1.2, y + 0.2, Math.max(1, w - 2.4), h, 8); g.stroke(); }
    if (on && w > 26) { g.fillStyle = '#ffd84d'; for (const [q, r] of [[x + 1, [8, 0, 0, 8]], [x + w - 1 - EDGE, [0, 8, 8, 0]]]) { g.beginPath(); g.roundRect(q, y, EDGE, h, r); g.fill(); } g.fillStyle = '#05070c'; g.fillRect(x + EDGE / 2, y + h / 2 - 9, 2, 18); g.fillRect(x + w - EDGE / 2 - 2, y + h / 2 - 9, 2, 18); }
  }
}
