// Reads the video and looks for the ball and the players, on this computer's own graphics card. Nothing is uploaded.
import * as ort from '../vendor/ort/ort.webgpu.bundle.min.mjs';
import * as MB from '../vendor/mediabunny.min.mjs';
import { PIECES } from '../config.js';
import { findBoard, RW, RH, ROI } from './board.js';
ort.env.wasm.wasmPaths = new URL('../vendor/ort/', import.meta.url).href; ort.env.wasm.numThreads = 1; ort.env.logLevel = 'error';

const KINDS = {
  rf: { size: 384, square: 512, file: 'rf', bytes: [54235587, 107833684], person: 0.4, check: r => near(r.boxes, 0.4731, 0.3395, 0.05) && near(r.scores, -5.876, 0.7318, 0.25) },
  yolo: { size: 640, square: 640, file: 'yolo', bytes: [19027949, 37896381], person: 0.35, check: r => near(r.out, 143.3754, 178.1213, 2) },
};
const near = ({ data: d }, mean, sd, tol) => { let m = 0, v = 0; for (const q of d) m += q / d.length; for (const q of d) v += (q - m) ** 2 / d.length; return Math.abs(m - mean) < tol && Math.abs(Math.sqrt(v) - sd) < tol; };
const MEAN = [0.485, 0.456, 0.406], STD = [0.229, 0.224, 0.225], loaded = {}; let run = 0;
const say = (type, o = {}) => postMessage({ type, ...o });

async function* bytesOf(path) { // a file, or its pieces one after the other
  const n = PIECES[path] || 0;
  for (let i = 0; i < (n || 1); i++) {
    const r = await fetch(new URL(`../${path}${n ? '.' + i : ''}?v=1`, import.meta.url)); if (!r.ok) throw new Error('The ball finder could not be downloaded.');
    for (const rd = r.body.getReader(); ;) { const { done, value } = await rd.read(); if (done) break; yield value; }
  }
}
async function fetchModel(k, half) {
  const path = `models/${k.file}-${half ? 'half' : 'full'}.onnx`, url = new URL(`../${path}?v=1`, import.meta.url).href; let box = null;
  try { box = await caches.open('matchcut-finders'); const hit = await box.match(url); if (hit) return new Uint8Array(await hit.arrayBuffer()); } catch {}
  const all = k.bytes[half ? 0 : 1], parts = []; let got = 0, told = 0;
  for await (const v of bytesOf(path)) { parts.push(v); got += v.length; if (got - told > 4e5) { told = got; say('load', { part: Math.min(1, got / all), mb: Math.round(all / 1e6) }); } }
  if (got !== all) throw new Error('The ball finder could not be downloaded.');
  const b = new Blob(parts); try { await box?.put(url, new Response(b)); } catch {} return new Uint8Array(await b.arrayBuffer());
}
const WASM = 'vendor/ort/ort-wasm-simd-threaded.asyncify.wasm'; let engine = null;
const joinEngine = () => engine ||= (async () => { if (!PIECES[WASM]) return; const parts = []; for await (const v of bytesOf(WASM)) parts.push(v); ort.env.wasm.wasmBinary = await new Blob(parts).arrayBuffer(); })().catch(e => { engine = null; throw e; });
function load(name) {
  return loaded[name] ||= (async () => {
    await joinEngine(); const k = KINDS[name], z = k.size, test = new Float32Array(3 * z * z);
    for (let c = 0, i = 0; c < 3; c++) for (let y = 0; y < z; y++) for (let x = 0; x < z; x++) { const v = 0.5 + 0.5 * Math.sin(x * 0.05 * (c + 1) + y * 0.03 * (3 - c)); test[i++] = name === 'rf' ? (v - MEAN[c]) / STD[c] : v; }
    let a = null; try { a = await navigator.gpu?.requestAdapter({ powerPreference: 'high-performance' }); } catch {}
    const tries = a ? [...(a.features.has('shader-f16') ? [[true, 'webgpu']] : []), [false, 'webgpu'], [false, 'wasm']] : [[false, 'wasm']];
    for (const [half, ep] of tries) try {
      const s = await ort.InferenceSession.create(await fetchModel(k, half), { executionProviders: [ep], graphOptimizationLevel: 'all', logSeverityLevel: 3 });
      const r = await s.run({ image: new ort.Tensor('float32', test, [1, 3, z, z]) }); // some graphics cards give wrong answers without an error
      if (!k.check(r)) { s.release().catch(() => {}); throw new Error('self-test failed'); } return { ...k, name, s, how: ep === 'wasm' ? 'processor' : half ? 'graphics card, fast' : 'graphics card' };
    } catch (e) { console.warn(name, half ? 'half' : 'full', ep, String(e?.message || e)); if (/downloaded/.test(e?.message)) throw e; }
    throw new Error('The ball finder could not start in this browser.');
  })().catch(e => { delete loaded[name]; throw e; });
}

const pad = (w, h) => { const c = new OffscreenCanvas(w, h).getContext('2d', { willReadFrequently: true, alpha: false }); c.imageSmoothingQuality = 'medium'; return c; };
const PW = 240, PH = 135, tiny = pad(64, 36), pic = pad(PW, PH), corner = pad(RW, RH), tile = { 384: pad(384, 384), 640: pad(640, 640) };
const grey = d => { const g = new Float32Array(d.length / 4); for (let i = 0, j = 0; j < g.length; i += 4, j++) g[j] = d[i] * 0.299 + d[i + 1] * 0.587 + d[i + 2] * 0.114; return g; };
const isGrass = (d, p) => d[p + 1] > 45 && d[p + 1] > d[p] * 1.06 && d[p + 1] > d[p + 2] * 1.2;

function prepare(m, v, [x, y, w, h, whole]) {
  const z = m.size, c = tile[z], fit = whole && m.name === 'yolo' ? Math.min(z / w, z / h) : 0, dw = fit ? w * fit : z, dh = fit ? h * fit : z;
  if (fit) { c.fillStyle = '#727272'; c.fillRect(0, 0, z, z); } v.draw(c, x, y, w, h, 0, 0, dw, dh);
  const d = c.getImageData(0, 0, z, z).data, N = z * z, f = new Float32Array(3 * N), rf = m.name === 'rf';
  for (let i = 0, j = 0; j < N; i += 4, j++) for (let q = 0; q < 3; q++) f[q * N + j] = rf ? (d[i + q] / 255 - MEAN[q]) / STD[q] : d[i + q] / 255;
  return { input: new ort.Tensor('float32', f, [1, 3, z, z]), dw, dh, job: [x, y, w, h, whole] };
}
function read(m, r, { dw, dh, job: [x, y, w, h, whole] }, balls, people, W, H) {
  const rf = m.name === 'rf', add = (cx, cy, bw, bh, p, ball) => { // cx.. = shares of the square
    if (ball) { if (!whole) balls.push([(x + cx * w) / W, (y + cy * h) / H, p, Math.max(bw * w, bh * h) / W]); return; }
    const l = cx - bw / 2, a = cy - bh / 2, cut = !whole && (l < 0.006 && x > 1 || a < 0.006 && y > 1 || l + bw > 0.994 && x + w < W - 1 || a + bh > 0.994 && y + h < H - 1);
    people.push({ x: (x + cx * w) / W, y: (y + cy * h) / H, w: bw * w / W, h: bh * h / H, p, cut });
  };
  if (rf) { const b = r.boxes.data, s = r.scores.data, C = r.scores.dims[2], S = q => 1 / (1 + Math.exp(-q)); for (let i = 0; i < r.boxes.dims[1]; i++) for (const [k, th] of [[37, 0.08], [1, m.person]]) { const p = S(s[i * C + k]); if (p >= th) add(b[i * 4], b[i * 4 + 1], b[i * 4 + 2], b[i * 4 + 3], p, k === 37); } }
  else { const o = r.out.data, n = r.out.dims[2]; for (let i = 0; i < n; i++) for (const [k, th] of [[5, 0.08], [4, m.person]]) { const p = o[k * n + i]; if (p >= th) add(o[i] / dw, o[n + i] / dh, o[2 * n + i] / dw, o[3 * n + i] / dh, p, k === 5); } }
}
function once(balls, people) {
  const B = []; for (const b of balls.sort((p, q) => q[2] - p[2])) if (B.every(k => Math.abs(b[0] - k[0]) > 0.008 || Math.abs(b[1] - k[1]) > 0.014)) B.push(b);
  const P = []; for (const q of people.sort((a, b) => a.cut - b.cut || b.p - a.p)) { const A = q.w * q.h; if (P.every(k => { const iw = Math.min(q.x + q.w / 2, k.x + k.w / 2) - Math.max(q.x - q.w / 2, k.x - k.w / 2), ih = Math.min(q.y + q.h / 2, k.y + k.h / 2) - Math.max(q.y - q.h / 2, k.y - k.h / 2); if (iw <= 0 || ih <= 0) return true; const I = iw * ih, K = k.w * k.h; return I / (A + K - I) <= 0.5 && I / Math.min(A, K) <= (q.cut ? 0.5 : 0.8); })) P.push(q); }
  return [B.slice(0, 6), P.slice(0, 40)];
}
// The squares to look at: rows over the pitch, plus a little above it for high balls
function squares(W, H, m, top, green, near = 1) {
  const s = Math.min(W, H, m.square * near * H / 1080), y0 = clamp(top * H - 0.12 * H, 0, H - s), fit = (a, b) => { const n = b - a <= s + 1 ? 1 : Math.ceil((b - a - s) / (s * 0.88) - 1e-6) + 1; return Array.from({ length: n }, (_, i) => n > 1 ? a + i * (b - a - s) / (n - 1) : a); };
  return green < 0.12 ? [] : fit(y0, H).flatMap(y => fit(0, W).map(x => [x, y, s]));
}
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
function pan(P, Q) { // how far the picture shifted between two looks (shares), and how badly it still differs
  const cost = (dx, dy, st) => { let s = 0, n = 0; for (let y = Math.max(28, 28 - dy); y < Math.min(PH - 4, PH - 4 - dy); y += st) for (let x = Math.max(2, 2 - dx); x < Math.min(PW - 2, PW - 2 - dx); x += st) { s += Math.min(60, Math.abs(P[y * PW + x] - Q[(y + dy) * PW + x + dx])); n++; } return s / (n || 1); };
  let b = [0, 0, cost(0, 0, 3)]; const still = b[2]; for (let dy = -8; dy <= 8; dy += 2) for (let dx = -32; dx <= 32; dx += 2) { const c = cost(dx, dy, 3); if (c < b[2]) b = [dx, dy, c]; }
  let e = [b[0], b[1], cost(b[0], b[1], 2)]; for (let dy = b[1] - 2; dy <= b[1] + 2; dy++) for (let dx = b[0] - 2; dx <= b[0] + 2; dx++) { const c = cost(dx, dy, 2); if (c < e[2]) e = [dx, dy, c]; }
  const l = cost(e[0] - 1, e[1], 2), r = cost(e[0] + 1, e[1], 2), k = l + r - 2 * e[2]; return [(e[0] + (k > 1e-6 ? clamp((l - r) / 2 / k, -0.5, 0.5) : 0)) / PW, e[1] / PH, e[2], still];
}

// from/to/near: a second, closer look at one part (more pictures, smaller squares); its own cuts and scoreboard are not used
async function track({ file, kind, id, from = 0, to = 1e9, near = 1, gap = 0.1 }) {
  const T0 = performance.now(), m = await load(kind); if (id !== run) return; say('ready', { how: m.how });
  const input = new MB.Input({ source: new MB.BlobSource(file), formats: MB.ALL_FORMATS }), vt = await input.getPrimaryVideoTrack();
  if (!vt || !await vt.canDecode()) throw new Error('This browser cannot read the video. Export it as an H.264 MP4 and try again.');
  const W = vt.displayWidth, H = vt.displayHeight, dur = await vt.computeDuration(); if (W / H < 1.5) throw new Error('This video is not wide. Drop in a 16:9 video.');
  const looks = [], cuts = [], corners = []; let prev = null, avg = 0.02, last = -9, lookAt = -1, boardAt = -1, before = null, peak = [0, 0], res = 6, n = 0, calls = 0; const spent = { decode: 0, wait: 0, prepare: 0, small: 0 }; let mark = performance.now();
  for await (const v of new MB.VideoSampleSink(vt).samples(from, to)) {
    spent.decode += performance.now() - mark; try {
      if (id !== run) return; const t = Math.max(0, v.timestamp); v.draw(tiny, 0, 0, 64, 36); const D = tiny.getImageData(0, 0, 64, 36).data, g = grey(D);
      if (prev) { // a cut: one big jump, compared with the movement just before it
        let z = 0, ma = 0, mb = 0; for (let i = 0; i < D.length; i++) if (i % 4 < 3) z += Math.abs(D[i] - prev.D[i]); z /= 64 * 36 * 3 * 255; for (let i = 0; i < g.length; i++) { ma += g[i] / g.length; mb += prev.g[i] / g.length; }
        let ab = 0, aa = 0, bb = 0; for (let i = 0; i < g.length; i++) { const a = g[i] - ma, b = prev.g[i] - mb; ab += a * b; aa += a * a; bb += b * b; } const same = ab / Math.sqrt(aa * bb || 1);
        if (t - last > 0.3 && (z > 0.09 && z > avg * 3.2 + 0.02 || same < 0.35 && z > avg * 2 + 0.03)) { cuts.push(t); last = t; before = null; lookAt = -1; avg = 0.02; peak = [0, 0]; } else { avg = avg * 0.75 + z * 0.25; if (z > peak[0]) peak = [z, t]; }
      }
      prev = { D, g };
      if (t >= boardAt) { boardAt = t + Math.max(0.25, dur / 160); v.draw(corner, 0, 0, W * ROI[0], H * ROI[1], 0, 0, RW, RH); corners.push({ t, g: Uint8Array.from(grey(corner.getImageData(0, 0, RW, RH).data)) }); }
      if (t < lookAt - 0.005) continue; lookAt = t + gap;
      v.draw(pic, 0, 0, PW, PH); const d = pic.getImageData(0, 0, PW, PH).data, G = grey(d), rows = []; let green = 0; for (let y = 0; y < PH; y++) { let q = 0; for (let x = 0; x < PW; x++) q += isGrass(d, (y * PW + x) * 4); rows.push(q / PW); green += q / PW / PH; }
      let top = 0; for (let y = 0; y < PH - 5; y++) if (rows.slice(y, y + 5).every(q => q > 0.35)) { top = y / PH; break; }
      let mv = before ? pan(before, G) : [0, 0, 0, 0];
      if (before && peak[1] - last > 0.3 && t - last > 0.4 && mv[2] > 11 && mv[2] > res * 2.4 && peak[0] > 0.03) { cuts.push(peak[1]); last = peak[1]; mv = [0, 0, 0, 0]; res = 6; } else if (before) res = res * 0.7 + mv[2] * 0.3; // from one wide view to another: no camera move explains it
      before = G; peak = [0, 0]; const balls = [], people = [], list = squares(W, H, m, top, green, near);
      const jobs = list.map(([x, y, s]) => [x, y, s, s, false]); if (!list.length || n % 3 === 0 || green < 0.45) jobs.push([0, 0, W, H, true]);
      for (let i = 0, now = prepare(m, v, jobs[0]); now; i++) { const going = m.s.run({ image: now.input }), p0 = performance.now(), next = i + 1 < jobs.length ? prepare(m, v, jobs[i + 1]) : null, p1 = performance.now(), got = await going; spent.prepare += p1 - p0; spent.wait += performance.now() - p1; read(m, got, now, balls, people, W, H); now = next; calls++; } n++;
      const [B, P] = once(balls, people); const feet = p => { const x = Math.round(p.x * PW), y = Math.round((p.y + p.h / 2) * PH); let a = 0, k = 0; for (let j = -2; j <= 3; j++) for (let i = -4; i <= 4; i++) { const u = x + i, w = y + j; if (u >= 0 && w >= 0 && u < PW && w < PH) { k++; a += isGrass(d, (w * PW + u) * 4); } } return k ? a / k > 0.4 : p.h > 0.3; };
      looks.push({ t, green, dx: mv[0], dy: mv[1], balls: B, people: P.map(p => [p.x, p.y, p.w, p.h, p.p, feet(p)]) });
      say('at', { id, part: clamp((t - from) / (Math.min(to, dur) - from), 0, 0.99) });
    } finally { v.close(); mark = performance.now(); }
  }
  say('done', { id, data: { W, H, dur, cuts, looks, board: findBoard(corners, W, H, dur, cuts) }, secs: (performance.now() - T0) / 1000, calls, spent, how: m.how });
}
self.onmessage = ({ data: d }) => {
  if (d.type === 'warm') load(d.kind).then(m => say('ready', { how: m.how }), e => say('failed', { message: e.message }));
  if (d.type === 'stop') run = -1;
  if (d.type === 'track') { run = d.id; track(d).catch(e => { console.warn(e); say('failed', { id: d.id, message: String(e?.message || e) }); }); }
};
