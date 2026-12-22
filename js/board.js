// Finds the TV scoreboard: the patch near the top left corner that stays the same while the picture behind it changes.
export const RW = 404, RH = 108, ROI = [0.42, 0.2]; // looked at small; shares of the picture
const spread = (m, w, h, rx, ry, need) => { // box filter: need=1 grows, need=all shrinks
  const I = new Int32Array((w + 1) * (h + 1)), o = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) for (let x = 0, r = 0; x < w; x++) { r += m[y * w + x]; I[(y + 1) * (w + 1) + x + 1] = I[y * (w + 1) + x + 1] + r; }
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const a = Math.max(0, x - rx), b = Math.min(w, x + rx + 1), c = Math.max(0, y - ry), d = Math.min(h, y + ry + 1), s = I[d * (w + 1) + b] - I[c * (w + 1) + b] - I[d * (w + 1) + a] + I[c * (w + 1) + a]; o[y * w + x] = need ? s === (b - a) * (d - c) : s > 0; } return o; };
const close = (m, w, h, rx, ry) => spread(spread(m, w, h, rx, ry, 0), w, h, rx, ry, 1);
function blobs(m, w, h, v = 1) { const L = new Int32Array(w * h), out = [], st = []; for (let s = 0; s < w * h; s++) if (m[s] === v && !L[s]) { const id = out.length + 1, b = { id, n: 0, x0: w, x1: 0, y0: h, y1: 0 }; L[s] = id; st.push(s); while (st.length) { const p = st.pop(), x = p % w, y = (p - x) / w; b.n++; b.x0 = Math.min(b.x0, x); b.x1 = Math.max(b.x1, x + 1); b.y0 = Math.min(b.y0, y); b.y1 = Math.max(b.y1, y + 1); for (const [q, ok] of [[p - 1, x > 0], [p + 1, x < w - 1], [p - w, y > 0], [p + w, y < h - 1]]) if (ok && m[q] === v && !L[q]) { L[q] = id; st.push(q); } } out.push(b); } return [L, out]; }
function shape(P, most) {
  const N = RW * RH, med = new Float32Array(N), still = new Uint8Array(N), v = new Uint8Array(P.length), e = new Uint8Array(N);
  for (let i = 0; i < N; i++) { for (let k = 0; k < P.length; k++) v[k] = P[k].g[i]; const s = v.slice().sort(), m = s[s.length >> 1]; med[i] = m; let c = 0; for (const q of v) if (Math.abs(q - m) < 8) c++; still[i] = c / P.length > most; }
  for (let y = 1; y < RH - 1; y++) for (let x = 1; x < RW - 1; x++) { const i = y * RW + x; e[i] = still[i] && Math.hypot(med[i + 1] - med[i - 1], med[i + RW] - med[i - RW]) > 14 ? 1 : 0; }
  const [, B] = blobs(close(e, RW, RH, 15, 6), RW, RH), b = B.sort((p, q) => q.n - p.n)[0];
  if (!b || b.n < 0.02 * N || b.x1 - b.x0 < 0.15 * RW || b.y1 - b.y0 > 0.9 * RH) return null;
  const x0 = Math.max(0, b.x0 - 3), y0 = Math.max(0, b.y0 - 3), w = Math.min(RW, b.x1 + 3) - x0, h = Math.min(RH, b.y1 + 3) - y0; let m = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) m[y * w + x] = still[(y + y0) * RW + x + x0];
  m = spread(spread(m, w, h, 1, 1, 1), w, h, 1, 1, 0); m = close(m, w, h, 4, 2); const [L, G] = blobs(m, w, h), big = new Set(G.filter(g => g.n > 40).map(g => g.id)); for (let i = 0; i < m.length; i++) m[i] = big.has(L[i]) ? 1 : 0;
  const [L0, G0] = blobs(m, w, h, 0), out = new Set(G0.filter(g => g.x0 === 0 || g.y0 === 0 || g.x1 === w || g.y1 === h).map(g => g.id)); for (let i = 0; i < m.length; i++) if (!m[i] && !out.has(L0[i])) m[i] = 1; // changing digits are holes: fill
  let n = 0; for (const q of m) n += q; if (n < 100) return null;
  let mean = 0; for (let i = 0; i < m.length; i++) if (m[i]) mean += med[((i / w | 0) + y0) * RW + i % w + x0] / n;
  const key = []; for (let i = 0; i < m.length; i++) { const j = ((i / w | 0) + y0) * RW + i % w + x0; if (m[i] && Math.abs(med[j] - mean) > 10) key.push(j); } return key.length < 15 ? null : { x0, y0, w, h, m, med, key };
}
function shown(g, s) { let a = 0, b = 0, n = s.key.length, d = 0; for (const j of s.key) { a += g[j]; b += s.med[j]; d += Math.abs(g[j] - s.med[j]); } a /= n; b /= n; let ab = 0, aa = 0, bb = 0; for (const j of s.key) { const u = g[j] - a, v = s.med[j] - b; ab += u * v; aa += u * u; bb += v * v; } return aa > n && ab / Math.sqrt(aa * bb || 1) > 0.6 && d / n < 30; }
function spansOf(P, on, dur, cuts) {
  on = on.map((v, i) => i && i < on.length - 1 ? on[i - 1] + v + on[i + 1] > 1 : v);
  const snap = (t, r) => { let b = t, d = r; for (const c of cuts) if (Math.abs(c - t) < d) { d = Math.abs(c - t); b = c; } return b; }, step = P.length > 1 ? P[1].t - P[0].t : 0.25, spans = []; let a = -1;
  on.forEach((v, i) => { if (v && a < 0) a = i ? snap(P[i].t - step / 2, 0.35) : 0; if (!v && a >= 0) { spans.push([a, snap(P[i].t - step / 2, 0.35)]); a = -1; } }); if (a >= 0) spans.push([a, dur + 1]);
  return spans.filter(([p, q]) => q - p >= 0.4);
}
// The Saudi league's own board always sits in the same place: a dark clock box with white digits, and a white score each side
function league(g) { const part = (x0, y0, x1, y1) => { let a = 0, b = 0, n = 0; for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) { const v = g[y * RW + x]; n++; a += v < 62; b += v > 185; } return [a / n, b / n]; }; const c = part(146, 57, 196, 74), l = part(122, 34, 146, 54), r = part(187, 34, 211, 54); return c[0] > 0.5 && c[1] > 0.06 && c[1] < 0.4 && [l, r].every(q => q[0] > 0.2 && q[1] > 0.1 && q[1] < 0.7); }
const LEAGUE = { x: 98, y: 58, w: 468, h: 94, vis0: 4, vis1: 464 };
function leaguePath(k) { const c = new OffscreenCanvas(Math.round(LEAGUE.w * k), Math.round(LEAGUE.h * k)), g = c.getContext('2d'); g.scale(k, k); g.translate(-LEAGUE.x, -LEAGUE.y); g.beginPath(); g.roundRect(102.5, 68.5, 459, 41, [8, 8, 2, 7]); g.roundRect(272.5, 100, 121, 49, [0, 0, 7, 7]); g.fill(); g.beginPath(); g.ellipse(268.7, 85.5, 25, 21.3, 0, 0, 7); g.fill(); g.beginPath(); g.ellipse(395.5, 85.5, 25, 21.3, 0, 0, 7); g.fill(); g.beginPath(); g.ellipse(331.7, 89, 29.5, 27, 0, 0, 7); g.fill(); return c; }
export function findBoard(P, W, H, dur, cuts) { // P = [{t, g: grey corner}]
  const own = P.map(p => league(p.g)); if (Math.abs(W / H - 16 / 9) < 0.01 && own.filter(Boolean).length >= Math.min(3, P.length)) { const S = spansOf(P, own, dur, cuts), k = H / 1080; if (S.length) return { ...Object.fromEntries(Object.entries(LEAGUE).map(([a, v]) => [a, v * k])), spans: S, league: true }; }
  if (P.length < 10) return null; let s = shape(P, 0.35); if (!s) return null; let on = P.map(p => shown(p.g, s));
  if (on.filter(Boolean).length >= 8) { const z = shape(P.filter((_, i) => on[i]), 0.75); if (z) { s = z; on = P.map(p => shown(p.g, s)); } }
  const S = spansOf(P, on, dur, cuts); if (!S.length) return null;
  const kx = W * ROI[0] / RW, ky = H * ROI[1] / RH; let l = s.w, r = 0; for (let i = 0; i < s.m.length; i++) if (s.m[i]) { l = Math.min(l, i % s.w); r = Math.max(r, i % s.w + 1); }
  return { x: s.x0 * kx, y: s.y0 * ky, w: s.w * kx, h: s.h * ky, vis0: l * kx, vis1: r * kx, spans: S, mw: s.w, mh: s.h, mask: s.m };
}
export function boardKit(b) { if (!b) return null; const ctx = new OffscreenCanvas(2, 2).getContext('2d'); if (b.league) return { mask: leaguePath(2), ctx }; const c = new OffscreenCanvas(b.mw, b.mh), g = c.getContext('2d'), d = g.createImageData(b.mw, b.mh); for (let i = 0; i < b.mask.length; i++) d.data[i * 4 + 3] = b.mask[i] * 255; g.putImageData(d, 0, 0); return { mask: c, ctx }; }
