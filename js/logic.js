// MatchCut Web: which ball is the real one, and how the camera follows it. Pure maths, no page or video code.
// Positions are shares of the picture (0..1). A look = {t, balls:[[x,y,conf,size]], people:[[x,y,w,h,conf,onPitch]], green, dx, dy}
export const AR = 16 / 9, STEP = 0.04;
export const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const hyp = Math.hypot;
export const FORMATS = { '9x16': { w: 1080, h: 1920, name: '9:16', board: 305 / 1920 }, '4x5': { w: 1080, h: 1350, name: '4:5', board: 181 / 1350 }, '1x1': { w: 1080, h: 1080, name: '1:1', board: 64 / 1080 }, '16x9': { w: 1920, h: 1080, name: '16:9', board: null } };
// Camera styles: the same three as MatchCut, slider values 0-100. Balanced is the camera the tracking was measured with.
export const STYLES = { calm: { smoothing: 80, lead: 35, deadzone: 70 }, balanced: { smoothing: 50, lead: 50, deadzone: 45 }, aggressive: { smoothing: 22, lead: 70, deadzone: 20 } };
const times = (v, mid) => 2 ** ((v - mid) / 50 * 1.5);

export function shotsOf(cuts, dur) {
  const e = [0, ...cuts.filter(c => c > 0.08 && c < dur - 0.08).sort((a, b) => a - b), dur], out = [];
  for (let i = 0; i + 1 < e.length; i++) if (e[i + 1] - e[i] > 1e-3) out.push({ a: e[i], b: e[i + 1] });
  return out;
}

// How far the TV camera has swung since the start of the shot: taking it out puts the ball on the pitch, not on the screen
function swings(S) { const X = [0], Y = [0]; for (let i = 1; i < S.length; i++) { X.push(X[i - 1] + (S[i].dx || 0)); Y.push(Y[i - 1] + (S[i].dy || 0)); } return [X, Y]; }
const nearest = (P, x, y, all) => { let b = 9; for (const p of P) if (all || p[5]) b = Math.min(b, hyp((x - p[0]) * AR, y - (p[1] + p[3] / 2)) / Math.max(0.03, p[3])); return b; };

// The best believable chain of ball sightings. One real ball moves without jumping; paint, boards and spare balls stay put.
export function pickBall(S, o = {}) {
  const { maxSpeed = 2.3, gap = 8, miss = 0.6, start = 4, centre = 2, swing = 16, after = 1.6, still = 1, stillR = 0.05, far = 1.5, minChain = 3, lone = 0.75, share = 0.25 } = o;
  const n = S.length, fine = n > 2 && (n - 1) / (S[n - 1].t - S[0].t || 1) > 11.5 ? (n - 1) / (S[n - 1].t - S[0].t) / 10 : 1, reach = Math.round(gap * fine), skip = miss / fine, least = Math.ceil(minChain * fine - 1e-9), [X, Y] = swings(S), out = new Array(n).fill(null); if (!n) return out;
  const spots = new Map(), key = (i, j) => i * 1000 + j;
  for (const s of S) for (const k of new Set(s.balls.map(b => key(Math.round(b[0] * 100), Math.round(b[1] * 100))))) spots.set(k, (spots.get(k) || 0) + 1);
  const fixedOnScreen = (x, y) => { const a = Math.round(x * 100), b = Math.round(y * 100), need = Math.max(4, share * n); for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) if ((spots.get(key(a + i, b + j)) || 0) >= need) return true; return false; };
  // which way the TV camera is swinging: it follows the ball, so the ball is not left behind
  const pull = S.map((s, i) => { let v = 0, m = 0; for (let k = 1; k < n; k++) if (S[k].t >= s.t - after && S[k].t <= s.t + 0.3) { v -= S[k].dx / Math.max(0.02, S[k].t - S[k - 1].t); m++; } const z = m ? clamp(v / m / 0.2, -1, 1) : 0; return Math.abs(z) > 0.35 ? z : 0; });
  const all = []; S.forEach((s, i) => s.balls.forEach((b, k) => all.push({ i, k, t: s.t, x: (b[0] - X[i]) * AR, y: b[1] - Y[i], near: nearest(s.people, b[0], b[1]) })));
  const rate = n > 1 ? (n - 1) / (S[n - 1].t - S[0].t || 1) : 10, stuck = new Set();
  if (n > 2) for (const p of all) if (p.near >= far) { // fixed to the stadium for a second with nobody near it
    let a = p.t, b = p.t, alone = true; const at = new Set();
    for (const q of all) if (Math.abs(q.t - p.t) <= still && hyp(q.x - p.x, q.y - p.y) <= stillR) { a = Math.min(a, q.t); b = Math.max(b, q.t); at.add(q.i); if (q.near < far) alone = false; }
    if (alone && b - a >= still && at.size >= 0.5 * still * rate) stuck.add(p.i * 1000 + p.k);
  }
  const C = S.map((s, i) => { const r = []; s.balls.forEach((b, k) => {
    const [x, y, c] = b; if (stuck.has(i * 1000 + k)) return; const near = nearest(s.people, x, y);
    if (fixedOnScreen(x, y) && (x < 0.1 || x > 0.9 || y < 0.1 || y > 0.9 || near > 3)) return;
    let g = Math.log(c / (1 - Math.min(0.99, c))) + 2 - (near > 6 && c < 0.6 ? 0.8 : 0) - centre * Math.max(0, Math.abs(x - 0.5) - 0.2) / 0.3;
    if (pull[i]) g -= swing * Math.abs(pull[i]) * Math.max(0, -0.05 - (x - 0.5) * Math.sign(pull[i])) / 0.2;
    if (x < 0.11 && y > 0.85) g -= 3; // the league badge in the corner
    r.push({ i, x: x - X[i], y: y - Y[i], c, g, best: 0, prev: null, used: false });
  }); return r; });
  for (let i = 0; i < n; i++) for (const q of C[i]) {
    q.best = q.g - start;
    for (let d = 1; d <= reach + 1 && i - d >= 0; d++) { const dt = S[i].t - S[i - d].t; for (const p of C[i - d]) {
      const m = hyp((q.x - p.x) * AR, q.y - p.y); if (m > maxSpeed * dt + 0.02) continue;
      const v = p.best + q.g - (m / (0.35 * dt + 0.01)) ** 2 * 0.05 - skip * (d - 1); if (v > q.best) { q.best = v; q.prev = p; }
    } }
  }
  const order = C.flat().sort((a, b) => b.best - a.best), taken = [];
  for (const e of order) {
    if (e.best <= 0) break; if (e.used) continue; let ch = []; for (let q = e; q && !q.used; q = q.prev) ch.push(q);
    ch.forEach(q => q.used = true); ch = ch.filter(q => !taken.some(([a, b]) => q.i >= a && q.i <= b)); if (!ch.length) continue;
    if (taken.some(([a, b]) => ch[ch.length - 1].i < a && ch[0].i > b)) continue;
    if (ch.length < least && Math.max(...ch.map(q => q.c)) < lone) continue;
    taken.push([ch[ch.length - 1].i, ch[0].i]); for (const q of ch) out[q.i] = { x: q.x + X[q.i], y: q.y + Y[q.i], c: q.c };
  }
  // a ball lost and then "found" far away must be a clear one
  let last = -1; for (let i = 0; i < n; i++) if (out[i]) {
    let j = i; while (j + 1 < n && out[j + 1]) j++;
    if (last >= 0 && S[i].t - S[last].t > 0.35 && hyp((out[i].x - X[i] - out[last].x + X[last]) * AR, out[i].y - Y[i] - out[last].y + Y[last]) > 0.45) {
      const c = out.slice(i, j + 1).map(b => b.c).sort((a, b) => a - b), mid = c[c.length >> 1]; if (mid < 0.3 || c.length < 3) { for (let k = i; k <= j; k++) out[k] = null; i = j; continue; }
    }
    last = j; i = j;
  }
  return out;
}

const tall = s => Math.max(0, ...s.people.map(p => p[3]));
export const isClose = S => { const a = S.filter(s => s.people.length); return a.length > 0 && a.filter(s => tall(s) > 0.42).length > a.length / 2; };
function hero(P, last) { // close-up: the big one near the middle, and near where we were looking
  let b = null, m = 0; const f = (d, r) => Math.exp(-((d / r) ** 2));
  for (const p of P) { const v = p[2] * p[3] * p[4] * (0.25 + f(p[0] - 0.5, 0.3)) * (last == null ? 1 : 0.4 + f(p[0] - last, 0.2)); if (v > m) { m = v; b = p[0]; } } return b;
}
function group(P, at) { // wide shot: where most players are, a little in favour of where the ball was
  const Q = P.filter(p => p[5]); if (Q.length < 2) return null; let b = null, m = 0;
  for (const c of Q) { let s = 0, w = 0; for (const p of Q) { const g = Math.exp(-(((p[0] - c[0]) / 0.13) ** 2)); s += g; w += g * p[0]; } const v = s * (at == null ? 1 : 0.35 + Math.exp(-(((c[0] - at) / 0.25) ** 2))); if (v > m) { m = v; b = w / s; } } return b;
}
const along = (T, V, t) => { if (!T.length) return null; if (t <= T[0]) return V[0]; let a = 0, b = T.length - 1; if (t >= T[b]) return V[b]; while (b - a > 1) { const m = (a + b) >> 1; if (T[m] <= t) a = m; else b = m; } return V[a] + (V[b] - V[a]) * (t - T[a]) / (T[b] - T[a]); };

// Where to look, every 1/25 s of a shot, and what that is based on: ball / player / play
export function aim(shot, S) {
  const n = Math.max(2, Math.round((shot.b - shot.a) / STEP) + 1), x = new Array(n).fill(0.5), why = new Array(n).fill('play');
  if (!S.length) return { x, why, ball: [] };
  const T = S.map(s => s.t);
  if (isClose(S)) {
    let last = null; const t = [], v = []; for (const s of S) { const h = hero(s.people, last); if (h != null) { last = h; t.push(s.t); v.push(h); } }
    for (let i = 0; i < n; i++) { x[i] = along(t, v, shot.a + i * STEP) ?? 0.5; why[i] = 'player'; } return { x, why, ball: [], close: true };
  }
  const B = pickBall(S), [X] = swings(S), t = [], v = [], k = []; B.forEach((b, i) => { if (b) { t.push(S[i].t); v.push(b.x); k.push(i); } });
  const gt = [], gv = []; let lastBall = null; S.forEach((s, i) => { if (B[i]) lastBall = B[i].x; const g = group(s.people, lastBall); if (g != null) { gt.push(s.t); gv.push(g); } });
  let q = 0; for (let i = 0; i < n; i++) {
    const now = shot.a + i * STEP; while (q < t.length && t[q] < now) q++;
    const a = q - 1, b = q < t.length ? q : -1, da = a >= 0 ? now - t[a] : 9, db = b >= 0 ? t[b] - now : 9, crowd = along(gt, gv, now);
    if (a < 0 && b < 0) { x[i] = crowd ?? 0.5; continue; }
    const hold = j => clamp(v[j] + along(T, X, now) - X[k[j]], 0, 1); // the spot where it was last seen, on the pitch
    let at = a >= 0 && b >= 0 ? (da + db < 1.6 ? v[a] + (v[b] - v[a]) * da / (da + db || 1) : hold(a) + (hold(b) - hold(a)) * clamp(da / (da + db), 0, 1)) : hold(a >= 0 ? a : b);
    const lost = Math.min(da, db), w = da + db < 1.6 && a >= 0 && b >= 0 || crowd == null ? 0 : clamp((lost - 0.6) / 1.4, 0, 0.75);
    x[i] = at * (1 - w) + (crowd ?? at) * w; if (lost < 0.35) why[i] = 'ball';
  }
  return { x, why, ball: k.map((i, j) => [t[j], B[i].x, B[i].y, B[i].c]) };
}

function soft(a, secs) { const s = secs / STEP, r = Math.ceil(s * 3), k = []; let z = 0; for (let i = -r; i <= r; i++) { k.push(Math.exp(-i * i / 2 / s / s)); z += k[i + r]; } const N = a.length - 1; return a.map((_, i) => { let v = 0; for (let j = -r; j <= r; j++) v += a[clamp(i + j, 0, N)] * k[j + r]; return v / z; }); }
function rest(a, d) { const go = x => { const o = [x[0]]; for (let i = 1; i < x.length; i++) o.push(clamp(o[i - 1], x[i] - d, x[i] + d)); return o; }, f = go(a), b = go(a.slice().reverse()).reverse(); return f.map((v, i) => (v + b[i]) / 2); }
// The smooth camera: small ball moves don't move it, big ones become one glide that starts early, and the ball stays inside
export function glide(x, win, cam = STYLES.balanced) {
  const lo = win / 2, hi = 1 - win / 2; if (lo >= hi) return x.map(() => 0.5);
  const early = Math.round((cam.lead - 50) / 50 * 0.4 / STEP), N = x.length - 1, a = soft(x, 0.12), s = early ? a.map((_, i) => a[clamp(i + early, 0, N)]) : a;
  let c = soft(rest(s, win * 0.09 * times(cam.deadzone, 45)), 0.45 * times(cam.smoothing, 50));
  for (let i = 0; i < 2; i++) c = soft(c.map((v, j) => clamp(v, a[j] - win * 0.25, a[j] + win * 0.25)), 0.12);
  return c.map(v => clamp(v, lo, hi));
}

const ease = v => { v = clamp(v, 0, 1); return v * v * (3 - 2 * v); };
const FREE = { keys: [], man: [] };
// Is this moment steered by hand? man = [{t, on}] in time order; nothing before the first one means the automatic camera
export const byHand = (c, t) => { let on = false; for (const m of c.man) if (m.t <= t + 1e-6) on = m.on; return on; };

// Everything known about one video. A clip on the timeline ({keys, man}) adds the hand work done on it.
export class Plan {
  constructor({ W, H, dur, cuts, looks, board }) {
    Object.assign(this, { W, H, dur, board: board || null, useBoard: !!board, cam: STYLES.balanced, memo: {} }); this.shots = shotsOf(cuts, dur);
    this.aims = this.shots.map(s => aim(s, looks.filter(l => l.t >= s.a - 1e-3 && l.t < s.b - 1e-3)));
  }
  shot(t) { let i = this.shots.length - 1; while (i > 0 && t < this.shots[i].a - 1e-3) i--; return i; }
  boardSeen(t) { return !!this.board && this.board.spans.some(([a, b]) => t >= a && t < b); }
  boardOn(t, fmt) { return this.useBoard && FORMATS[fmt].board != null && this.boardSeen(t); }
  size(fmt, t) { const f = FORMATS[fmt], y = this.boardOn(t, fmt) ? this.board.y + this.board.h + 4 : 0, h0 = this.H - y, w = Math.min(this.W, h0 * f.w / f.h), h = w * f.h / f.w; return { y: y + (h0 - h) / 2, w, h }; }
  auto(fmt, t) { const i = this.shot(t), s = this.shots[i], win = Math.min(1, this.H * FORMATS[fmt].w / FORMATS[fmt].h / this.W), c = this.cam, P = this.memo[[fmt, i, c.smoothing, c.lead, c.deadzone]] ||= glide(this.aims[i].x, win, c), f = clamp((t - s.a) / STEP, 0, P.length - 1), k = Math.floor(f); return k + 1 < P.length ? P[k] + (P[k + 1] - P[k]) * (f - k) : P[k]; }
  // On Auto a hand fix pins the picture at one moment and eases back to the automatic camera; never across a cut
  fixed(fmt, t, c, s) {
    const K = c.keys.filter(k => k.t >= s.a - 1e-3 && k.t < s.b && !byHand(c, k.t)), base = this.auto(fmt, t); let add = 0;
    if (K.length) { const off = k => k.x - this.auto(fmt, k.t), a = K.filter(k => k.t <= t).pop(), b = K.find(k => k.t > t);
      if (a && b && b.t - a.t < 3) add = off(a) + (off(b) - off(a)) * ease((t - a.t) / (b.t - a.t)); else { if (a) add += off(a) * (1 - ease((t - a.t) / 1.5)); if (b) add += off(b) * (1 - ease((b.t - t) / 1.5)); } }
    return base + add;
  }
  // On Manual only your own points move the picture; with none in this shot it stays where Manual began
  steered(fmt, t, c, s) {
    const K = c.keys.filter(k => k.t >= s.a - 1e-3 && k.t < s.b && byHand(c, k.t));
    if (!K.length) { let from = s.a; for (const m of c.man) if (m.on && m.t <= t + 1e-6 && m.t > from) from = m.t; return this.auto(fmt, from); }
    if (t <= K[0].t) return K[0].x; const b = K.findIndex(k => k.t > t); if (b < 0) return K[K.length - 1].x;
    const p = K[b - 1], q = K[b], f = (t - p.t) / (q.t - p.t); return p.x + (q.x - p.x) * (q.t - p.t > 0.3 ? ease(f) : f);
  }
  at(fmt, t, c = FREE) {
    const s = this.shots[this.shot(t)], on = byHand(c, t), v = on ? this.steered(fmt, t, c, s) : this.fixed(fmt, t, c, s); let turn = null, was = false;
    for (const m of c.man) { if (m.on !== was && m.t <= t + 1e-6 && m.t > s.a + 1e-3) turn = m.t; was = m.on; }
    if (turn == null || t - turn >= 1.5) return v; const other = q => on ? this.fixed(fmt, q, c, s) : this.steered(fmt, turn - 1e-3, c, s), now = on ? this.steered(fmt, turn, c, s) : this.fixed(fmt, turn, c, s), secs = clamp(Math.abs(now - other(turn)) * 4, 0.5, 1.5);
    if (t - turn >= secs) return v; const o = other(t); return o + (v - o) * ease((t - turn) / secs); // changing over is a glide, longer when the way is longer
  }
  crop(fmt, t, c, x = this.at(fmt, t, c)) { const z = this.size(fmt, t), w = z.w / this.W; x = clamp(x, w / 2, 1 - w / 2); return { x: (x - w / 2) * this.W, y: z.y, w: z.w, h: z.h }; }
  why(t) { const i = this.shot(t), w = this.aims[i].why; return w[clamp(Math.round((t - this.shots[i].a) / STEP), 0, w.length - 1)]; }
  ballAt(t) { let b = null, d = 0.13; for (const q of this.aims[this.shot(t)].ball) if (Math.abs(q[0] - t) < d) { d = Math.abs(q[0] - t); b = q; } return b; }
  seen(i) { const w = this.aims[i].why; return w.filter(q => q === 'ball').length / w.length; }
}
export const pin = (c, t, x) => { c.keys = c.keys.filter(k => Math.abs(k.t - t) > 0.15); c.keys.push({ t, x }); c.keys.sort((a, b) => a.t - b.t); };
// Auto or Manual from this moment on (keeps what was before it)
export const turn = (c, t, on) => { const was = byHand(c, t - 1e-3); c.man = c.man.filter(m => m.t < t - 1e-6); if (was !== on || !c.man.length) c.man.push({ t, on }); };

let small = null;
// Draws one finished picture. Used by the preview and by the export, so what you see is what you get.
export function paint(ctx, pic, plan, fmt, t, kit, clip, o = {}) {
  const f = FORMATS[fmt], W = ctx.canvas.width, H = ctx.canvas.height; ctx.imageSmoothingQuality = 'high';
  const put = (g, ...a) => pic.draw ? pic.draw(g, ...a) : g.drawImage(pic, ...a), c = plan.crop(fmt, t, clip, o.x);
  put(ctx, c.x, c.y, c.w, c.h, 0, 0, W, H); if (!kit || !plan.board) return; const b = plan.board;
  if (!plan.boardOn(t, fmt)) { if (o.blur && plan.boardSeen(t)) { // the broadcaster's scoreboard under a soft blur
    const q = W / c.w, m = b.h * 0.12, x = (b.x - m - c.x) * q, y = (b.y - m - c.y) * q, w = (b.w + 2 * m) * q, h = (b.h + 2 * m) * q; if (x + w <= 0 || x >= W) return;
    small ||= new OffscreenCanvas(16, 4).getContext('2d'); small.imageSmoothingQuality = 'high'; put(small, b.x - m, b.y - m, b.w + 2 * m, b.h + 2 * m, 0, 0, 16, 4);
    const g = kit.ctx, e = Math.max(1, h * 0.09); g.canvas.width = Math.ceil(w); g.canvas.height = Math.ceil(h); g.filter = `blur(${e / 2}px)`; g.fillRect(e, e, w - 2 * e, h - 2 * e); g.filter = 'none'; g.globalCompositeOperation = 'source-in'; g.imageSmoothingQuality = 'high'; g.drawImage(small.canvas, 0, 0, w, h); g.globalCompositeOperation = 'source-over'; ctx.drawImage(g.canvas, x, y); } return; }
  const k = W / plan.H * 1.1, w = Math.round(b.w * k), h = Math.round(b.h * k), g = kit.ctx;
  if (g.canvas.width !== w || g.canvas.height !== h) { g.canvas.width = w; g.canvas.height = h; }
  g.globalCompositeOperation = 'copy'; g.imageSmoothingQuality = 'high'; put(g, b.x, b.y, b.w, b.h, 0, 0, w, h); g.globalCompositeOperation = 'destination-in'; g.drawImage(kit.mask, 0, 0, w, h); g.globalCompositeOperation = 'source-over';
  ctx.drawImage(g.canvas, Math.round(W / 2 - (b.vis0 + b.vis1) / 2 * k), Math.round(H * f.board));
}

// "Track again": the first tracking stays. The closer look only fills moments where the ball was not seen, and only with a clear ball.
export function fillGaps(data, shots, extra) {
  const p = new Plan(data); let looks = data.looks, won = 0;
  for (const i of shots) {
    const q = p.shots[i], inside = l => l.t >= q.a - 1e-3 && l.t < q.b - 1e-3, A = data.looks.filter(inside), B = extra.filter(inside); if (A.length < 2 || p.aims[i].close || isClose(B)) continue;
    const X = [0], Y = [0]; for (let k = 1; k < A.length; k++) { X.push(X[k - 1] + A[k].dx); Y.push(Y[k - 1] + A[k].dy); } const T = A.map(l => l.t), runs = []; let from = null; for (let t = q.a; ; t = Math.min(t + STEP, q.b)) { const g = t < q.b && p.why(t) === 'play'; if (g && from == null) from = t; if (from != null && (!g || t - from >= 1)) { runs.push([from, t]); from = g ? t : null; } if (t >= q.b) break; }
    const join = R => { const g = t => R.some(([a, b]) => t >= a && t < b); return [...A.filter(l => !g(l.t)), ...B.filter(l => g(l.t))].sort((a, b) => a.t - b.t).map((l, k, M) => k ? { ...l, dx: along(T, X, l.t) - along(T, X, M[k - 1].t), dy: along(T, Y, l.t) - along(T, Y, M[k - 1].t) } : { ...l, dx: 0, dy: 0 }); };
    const good = []; for (const r of runs) { const got = aim(q, join([...good, r])).ball.filter(b => b[0] >= r[0] && b[0] < r[1]).map(b => b[3]).sort((a, b) => a - b); if (got.length >= 3 && got[got.length >> 1] >= 0.45) good.push(r); } if (!good.length) continue; const mix = join(good);
    won++; looks = [...looks.filter(l => !inside(l)), ...mix].sort((a, b) => a.t - b.t);
  }
  return { won, data: won ? { ...data, looks } : data };
}
