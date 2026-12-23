// Goal / Assist / Save of the Week: the league's own After Effects design, with MatchCut's exact times and easing.
// Also the SPL logo files. All of it is drawn with the same code in the preview and in the export.
export const KINDS = {
  goal: { en: ['GOAL', 'OF THE', 'WEEK'], tag: 'GOAL OF THE WEEK', ar: ['هدف', '', 'الأسبوع'], tagAr: 'هدف الأسبوع', brand: 'bsf', name: 'Goal of the Week', note: 'BSF' },
  assist: { en: ['ASSIST', 'OF THE', 'WEEK'], tag: 'ASSIST OF THE WEEK', ar: ['صناعة', '', 'الأسبوع'], tagAr: 'صناعة الأسبوع', brand: '', name: 'Assist of the Week', note: 'No sponsor' },
  save: { en: ['SAVE', 'OF THE', 'WEEK'], tag: 'SAVE OF THE WEEK', ar: ['تصدي', '', 'الأسبوع'], tagAr: 'تصدي الأسبوع', brand: 'bcare', name: 'Save of the Week', note: 'B Care' },
};
export const newCard = (kind, lang, t) => ({ id: Math.random().toString(36).slice(2, 8), t, kind, lang, club: '', name: '', hold: 0, card: { x: 0.5, y: 0.5, scale: 1 }, bar: { x: 0.0717, y: 0.728, scale: 1 } });
export const cardLength = e => e.name ? 7 + e.hold : 2.4;
const url = f => new URL('../brand/' + f, import.meta.url);
const pics = new Map(); let fonts = null, told = () => {};
export const whenLoaded = f => { told = f; };
const pic = f => { if (!pics.has(f)) { pics.set(f, null); fetch(url(f)).then(r => { if (!r.ok) throw 0; return r.blob(); }).then(createImageBitmap).then(b => { pics.set(f, b); told(); }).catch(() => {}); } return pics.get(f); };
// The export waits for everything it needs; the preview just draws again when a picture arrives
export async function ready(cards, logos = []) {
  if (cards.length) { fonts ||= Promise.all([['McCond', 'BlackCondensed'], ['McWide', 'BlackExpanded'], ['McHead', 'ExtraBoldCondensed'], ['McArab', 'Black']].map(([n, f]) => { const F = new FontFace(n, `url(${url(`LamaSans-${f}.otf`)})`); return F.load().then(() => (self.fonts || document.fonts).add(F)); })).then(() => told(), () => { fonts = null; }); await fonts; }
  const need = [...logos.map(f => `logo_${f}.png`), ...(cards.length ? ['emblem.webp', 'bar_right.png'] : [])]; for (const e of cards) { const b = KINDS[e.kind].brand; if (b) need.push(b + '.png', b + '_small.png'); if (e.club) need.push(`clubs/${e.club}.webp`); }
  need.forEach(pic); for (let i = 0; i < 200 && need.some(f => !pics.get(f)); i++) await new Promise(r => setTimeout(r, 50)); if (need.some(f => !pics.get(f))) throw new Error('A graphic could not be loaded. Check the internet and try again.');
}
const HAVE = ['9x16_top', '4x5_top', '4x5_corner', '1x1_corner', '16x9_top', '16x9_corner'];
export const logoFile = (fmt, style, board) => { if (fmt === '16x9' && board) style = 'corner'; const f = `${fmt}_${style}`; return HAVE.includes(f) ? f : HAVE.find(h => h.startsWith(fmt + '_')); };
export function drawLogo(ctx, file) { const p = pic(`logo_${file}.png`); if (p) ctx.drawImage(p, 0, 0, ctx.canvas.width, ctx.canvas.height); }

function ease(x, o, i, y2 = 1) { if (x <= 0 || x >= 1) return Math.min(1, Math.max(0, x)); const a = o, b = 1 - i; let lo = 0, hi = 1, p = 0; for (let k = 0; k < 40; k++) { p = (lo + hi) / 2; if (3 * (1 - p) ** 2 * p * a + 3 * (1 - p) * p * p * b + p ** 3 < x) lo = p; else hi = p; } return 3 * (1 - p) * p * p * y2 + p ** 3; }
const N = 1 / 3, key = (t, ...K) => { if (t <= K[0][0]) return K[0][1]; for (let i = 1; i < K.length; i++) if (t < K[i][0]) return K[i - 1][1] + (K[i][1] - K[i - 1][1]) * ease((t - K[i - 1][0]) / (K[i][0] - K[i - 1][0]), K[i - 1][3], K[i][2]); return K[K.length - 1][1]; };
const RT = [.64, .72, .8, .88, .96, 1.04, 1.12, 1.2, 1.32, 1.6], RV = [0, 4.6, 32, 62.4, 77.7, 86.8, 92.5, 96.2, 99.2, 100];
const reveal = t => { if (t <= RT[0]) return 0; for (let i = 1; i < RT.length; i++) if (t < RT[i]) return RV[i - 1] + (RV[i] - RV[i - 1]) * (t - RT[i - 1]) / (RT[i] - RT[i - 1]); return 100; };
const arabic = s => /[؀-ۿ]/.test(s);
const face = (g, s, f, size) => { const a = arabic(s); g.font = a ? `${size * 0.86}px McArab` : `${size}px ${f}`; g.direction = a ? 'rtl' : 'ltr'; g.textAlign = 'left'; g.textBaseline = 'alphabetic'; const m = g.measureText(s || ' '); return { w: m.actualBoundingBoxLeft + m.actualBoundingBoxRight, l: m.actualBoundingBoxLeft, a }; };
const fill = (g, x0, y0, x1, y1, stops) => { const q = g.createLinearGradient(x0, y0, x1, y1); stops.forEach(([k, c]) => q.addColorStop(k, c)); return q; };

export function drawCard(ctx, e, t) { // t = seconds since the card started
  if (t < 0 || t >= cardLength(e)) return; const W = ctx.canvas.width, H = ctx.canvas.height, u = Math.min(W / 1080, H / 1200);
  if (t < 2.4) big(ctx, e, t, W, H, u);
  if (e.name) { let q = t - 1.96; if (q >= 2.6) q = Math.max(2.6, q - e.hold); if (q >= 0 && q < 5) bar(ctx, e, q, W, H, u); }
}
function big(g, e, t, W, H, u) {
  const K = KINDS[e.kind], ar = e.lang === 'ar', S = key(t, [0, 1, N, N], [2.36, 1.2, N, N]) * u * e.card.scale; g.save(); g.translate(e.card.x * W - 226 * S, e.card.y * H - 430 * S); g.scale(S, S); g.save();
  const o = key(t, [0, 0, N, N], [1, 1, 1, N]), py = key(t, [1.56, 486, N, 1], [2.36, 1236, 1, N]), hu = K.brand ? 617 : 504;
  g.beginPath(); g.rect(0, -900, 452, 1760); g.clip(); if (o > 0.002) { g.save(); g.translate(226 - 225 * o, py - 308.5 * o); g.scale(o, o); const p = new Path2D(); p.roundRect(0, 0, 450, hu, 35); const m = g.getTransform(); g.fillStyle = fill(g, 0, 20, 450, hu - 20, [[0, '#3E5277'], [.35, '#202A3D'], [1, '#131924']]); g.fill(p); g.clip(p); g.setTransform(m); g.scale(1 / o, 1 / o); g.translate(-(226 - 225 * o), -(py - 308.5 * o));
    const ts = key(t, [0, 1.7, N, N], [1.4, 1, 1, N]), L = ar ? K.ar : K.en;
    [[L[0], 0, 'McHead', 115, 0, -26], [L[1], 30, 'McWide', 30, .08, 44], [L[2], 0, 'McHead', 115, .2, 158]].forEach(([s, base, f, size, t0, y0]) => { if (!s || t < t0) return; g.save(); const m = face(g, s, f, size * 1.3), wide = m.a ? 1 : base ? .962 : .927, k = ts * Math.min(1, 400 / Math.max(1, m.w * wide)), y = key(t, [t0, y0 + 490, N, N], [t0 + .8, y0, 1, N], [1.56, y0, 1, 1], [2.36, y0 + 636, 1, N]);
      g.translate(226 + (-2.4 - m.w * wide / 2) * k, 430 + (y - base) * ts); g.scale(wide * k, k); g.fillStyle = '#fff'; g.fillText(s, m.l, 0); g.restore(); });
    if (K.brand && t >= .44) { const p = key(t, [.44, 960, N, N], [1.24, 622, 1, N], [1.4, 622, 1, 1], [2.2, 862, 1, N]), b = pic(K.brand + '.png'); g.fillStyle = '#fff'; g.fillRect(0, p, 452, 270); if (b) { if (K.brand === 'bcare') g.drawImage(b, 70.3, p + 26.1, 319.4, 319.4 * b.height / b.width); else { const f = .507407 * .9; g.drawImage(b, 228 - 329 * f, p + 59.8 - 78 * f, b.width * f, b.height * f); } } }
    g.restore(); }
  g.restore(); const A = pic('emblem.webp'); if (A) { let y = key(t, [0, 310, N, N], [.8, 174.68, 1, N]); if (t > 1.52) y = 174.68 + 368.69 * ease((t - 1.52) / .8, 1, 1, .482); const s = key(t, [1.92, 288, N, 1], [2.32, 0, 1, N]), i = Math.min(59, Math.round(t * 25)); if (s > .5) g.drawImage(A, i % 10 * 300, Math.floor(i / 10) * 300, 300, 300, 225 - s / 2, y - s / 2, s, s); }
  g.restore();
}
let clubs = {}; export async function loadClubs() { const l = await (await fetch(url('clubs.json'))).json(); clubs = Object.fromEntries(l.map(c => [c[0], c])); return l; }
function bar(g, e, t, W, H, u) {
  const K = KINDS[e.kind], S = .8 * u * e.bar.scale, x0 = e.bar.x * W, y0 = e.bar.y * H, cy = key(t, [.8, -40, N, N], [1.6, 0, 1, N], [2.88, 0, 1, 1], [3.64, -24, 1, N]);
  const at = (x, y) => { g.translate(x0 + x * S, y0 + y * S); g.scale(S, S); };
  if (t >= 1.2 && t < 4.08) { // the small tag above the name
    const ty = key(t, [1.2, -32, N, N], [2, -90, 1, N], [2.88, -90, 1, 1], [3.68, 0, 1, N]), s = e.lang === 'ar' ? K.tagAr : K.tag, a = arabic(s), left = K.brand === 'bsf' ? 171 : K.brand ? 138 : 22; let x = 0;
    const P = (a ? [s] : s.split(' ')).map(w => { const sm = !a && (w === 'OF' || w === 'THE'), size = 44.5 * (sm ? .7 : 1), m = face(g, w, 'McCond', size), p = { w, sm, size, m, x }; x += m.w + (sm ? 4 : 7); return p; }), w = Math.max(250, Math.floor(left + x + 17));
    g.save(); at(.6, ty - 60); g.fillStyle = fill(g, w * .5, 0, w * .7, 0, [[0, '#fff'], [1, '#AECBFF']]); g.beginPath(); g.roundRect(0, 0, w, 120, 20); g.fill(); g.clip(); const b = K.brand && pic(K.brand + '_small.png'); if (b) K.brand === 'bsf' ? g.drawImage(b, 10, 2, b.width, b.height) : g.drawImage(b, 12, 9, 108, 108 * b.height / b.width);
    g.fillStyle = '#131924'; for (const p of P) { face(g, p.w, 'McCond', p.size); g.fillText(p.w, left + p.x + p.m.l, p.sm ? 43 : 46.5); } g.restore(); }
  if (t >= .52) {
    const s = arabic(e.name) ? e.name : e.name.toUpperCase(), m = face(g, s, 'McHead', 113.29), room = (W - W * (H > W * 1.5 ? 140 / 1080 : .05) - x0) / S - 313.5, k = Math.max(.35, Math.min(1, 900 / Math.max(1, m.w), room / Math.max(1, m.w))), right = 243.5 + m.w * k + 70, bw = Math.round(right - 48.8), dx = key(t, [.52, -1340, N, N], [1.32, 0, 1, N], [3.8, 0, 1, 1], [4.6, -1363, 1, N]);
    g.save(); at(0, cy - 90); g.beginPath(); g.rect(48.8, -5, 3000, 190); g.clip(); g.beginPath(); g.roundRect(right + dx - bw, 0, bw, 180, [0, 30, 30, 0]); g.clip(); g.save(); g.translate(right + dx - bw, 0); const r0 = bw - 81; g.fillStyle = fill(g, r0 + 10, -26, r0 - 280, 211, [[0, '#3E5277'], [.28, '#263349'], [1, '#131924']]); g.fillRect(0, 0, bw, 180); const p = pic('bar_right.png'), n = Math.min(240, bw); if (p) g.drawImage(p, 240 - n, 0, n, 180, bw - n, 0, n, 180); g.restore();
    if (t >= .64) { const sh = reveal(t); g.translate(243.5, 139.9); g.scale(k, k); face(g, s, 'McHead', 113.29); g.fillStyle = '#fff'; if (sh < 100 && !m.a) { const n = s.length * sh / 100, i = Math.floor(n), a0 = g.measureText(s.slice(0, i)).width, a1 = g.measureText(s.slice(0, i + 1)).width; for (const [l, r, al] of [[-20, a0 + 1, 1], [a0 + 1, a1 + 1, n - i]]) { g.save(); g.globalAlpha = al; g.beginPath(); g.rect(l, -200, r - l, 300); g.clip(); g.fillText(s, m.l, 0); g.restore(); } } else g.fillText(s, m.l, 0); }
    g.restore(); }
  const s = key(t, [0, 0, N, N], [.8, 1.6446, 1, N], [4.04, 1.6446, N, 1], [4.84, 0, N, N]); if (s > .01) { g.save(); at(98.94, cy + .17); g.scale(s, s); g.beginPath(); g.roundRect(-60, -55, 120, 110, [20, 0, 20, 0]); g.fillStyle = clubs[e.club]?.[3] || '#3E5277'; g.fill(); const l = e.club && pic(`clubs/${e.club}.webp`); if (l) { const z = 89 / Math.max(l.width, l.height); g.drawImage(l, -l.width * z / 2, -l.height * z / 2, l.width * z, l.height * z); } g.restore(); }
}
