// Makes the finished MP4s on this computer. Every picture is painted by the same code as the preview; several sizes share one pass.
import * as MB from '../vendor/mediabunny.min.mjs';
import { Plan, FORMATS, paint } from './logic.js';
import { boardKit } from './board.js';
import { ready, drawCard, drawLogo, logoFile, loadClubs } from './weekly.js';
const OPEN = new Map(), opened = async (s) => { if (!OPEN.has(s.id)) { const input = new MB.Input({ source: new MB.BlobSource(s.file), formats: MB.ALL_FORMATS }); OPEN.set(s.id, { vt: await input.getPrimaryVideoTrack(), at: await input.getPrimaryAudioTrack() }); } return OPEN.get(s.id); };
const FADE = 0.06; // seconds of sound that overlap at a cut

// All the sound of the edit, mixed: every cut is cross-faded, clips that simply continue are left alone
async function mix(clips, src, total) {
  let rate = 0; for (const c of clips) { const { at } = await opened(src[c.src]); if (at && await at.canDecode()) { rate = at.sampleRate; break; } } if (!rate) return null;
  const N = Math.round(total * rate), out = [new Float32Array(N), new Float32Array(N)], runs = []; let T = 0;
  for (const c of clips) { const L = c.b - c.a, p = runs[runs.length - 1]; if (p && p.src === c.src && Math.abs(p.b - c.a) < 1e-3 && p.vol === c.vol) p.b = c.b; else runs.push({ src: c.src, a: c.a, b: c.b, vol: c.vol, T }); T += L; }
  for (let i = 0; i < runs.length; i++) { const r = runs[i]; if (!r.vol) continue; const { at } = await opened(src[r.src]); if (!at || !await at.canDecode()) continue;
    const h = FADE / 2, lead = i ? h : 0, tail = i + 1 < runs.length ? h : 0, end = r.T + r.b - r.a; let ch = [];
    for await (const s of new MB.AudioSampleSink(at).samples(Math.max(0, r.a - lead - 0.05), r.b + tail + 0.05)) {
      const n = s.numberOfFrames, C = Math.min(2, s.numberOfChannels), sr = s.sampleRate; if (!ch[0] || ch[0].length < n + 1) ch = [new Float32Array(n + 1), new Float32Array(n + 1)]; for (let q = 0; q < C; q++) { s.copyTo(ch[q].subarray(0, n), { planeIndex: q, format: 'f32-planar' }); ch[q][n] = ch[q][n - 1]; }
      const t0 = r.T + s.timestamp - r.a, k0 = Math.max(0, Math.ceil(t0 * rate - 1e-6), Math.round((r.T - lead) * rate)), k1 = Math.min(N, Math.ceil((t0 + n / sr) * rate - 1e-6), Math.round((end + tail) * rate));
      for (let k = k0; k < k1; k++) { const p = Math.max(0, (k / rate - t0) * sr), j = Math.min(n - 1, Math.floor(p + 1e-4)), f = Math.max(0, p - j); let g = r.vol; const x = k / rate; if (lead && x < r.T + h) g *= Math.sin(Math.PI / 2 * (x - r.T + h) / FADE); if (tail && x > end - h) g *= Math.cos(Math.PI / 2 * (x - end + h) / FADE);
        for (let q = 0; q < 2; q++) { const d = ch[q < C ? q : 0]; out[q][k] += g * (f < 1e-3 ? d[j] : d[j] + (d[j + 1] - d[j]) * f); } }
      s.close(); }
  }
  return { rate, out };
}
// Loudness as the platforms measure it (ITU-R BS.1770), so every download plays at the same level
export function loudness([L, R], fs) {
  const filt = (x, b, a) => { const y = new Float32Array(x.length); let x1 = 0, x2 = 0, y1 = 0, y2 = 0; for (let i = 0; i < x.length; i++) { const v = b[0] * x[i] + b[1] * x1 + b[2] * x2 - a[0] * y1 - a[1] * y2; x2 = x1; x1 = x[i]; y2 = y1; y1 = v; y[i] = v; } return y; };
  const shelf = () => { const K = Math.tan(Math.PI * 1681.974450955533 / fs), Q = 0.7071752369554196, V = 10 ** (3.999843853973347 / 20), B = V ** 0.4996667741545416, a = 1 + K / Q + K * K; return [[(V + B * K / Q + K * K) / a, 2 * (K * K - V) / a, (V - B * K / Q + K * K) / a], [2 * (K * K - 1) / a, (1 - K / Q + K * K) / a]]; };
  const high = () => { const K = Math.tan(Math.PI * 38.13547087602444 / fs), Q = 0.5003270373238773, a = 1 + K / Q + K * K; return [[1, -2, 1], [2 * (K * K - 1) / a, (1 - K / Q + K * K) / a]]; };
  const n = Math.round(0.4 * fs), hop = Math.round(0.1 * fs), P = []; const E = [L, R].map(c => { const y = filt(filt(c, ...shelf()), ...high()), s = new Float64Array(y.length + 1); for (let i = 0; i < y.length; i++) s[i + 1] = s[i] + y[i] * y[i]; return s; });
  for (let i = 0; i + n <= L.length; i += hop) P.push((E[0][i + n] - E[0][i] + E[1][i + n] - E[1][i]) / n); const lu = p => -0.691 + 10 * Math.log10(p || 1e-12), mean = a => a.reduce((x, y) => x + y, 0) / (a.length || 1), A = P.filter(p => lu(p) > -70); if (!A.length) return null; const g = lu(mean(A)) - 10; return lu(mean(A.filter(p => lu(p) > g)));
}
function level({ rate, out }, want) { const l = loudness(out, rate); if (l == null) return null; let peak = 1e-6; for (const c of out) for (const v of c) if (Math.abs(v) > peak) peak = Math.abs(v); const g = Math.min(10 ** ((want - l) / 20), 10 ** (-1 / 20) / peak); for (const c of out) for (let i = 0; i < c.length; i++) c[i] *= g; return l + 20 * Math.log10(g); }

self.onmessage = async ({ data: { clips, srcs, cards, opt, jobs, clubs } }) => {
  try {
    if (clubs) await loadClubs(); const src = Object.fromEntries(srcs.map(s => [s.id, s])), total = clips.reduce((n, c) => n + c.b - c.a, 0), fps = Math.min(60, Math.max(...clips.map(c => src[c.src].fps)));
    for (const s of srcs) { s.plan = new Plan(s.data); s.plan.cam = opt.cam; s.plan.useBoard = opt.board && !!s.plan.board; s.kit = boardKit(s.plan.board); }
    const anyBoard = srcs.some(s => s.plan.board), logos = opt.logo ? [...new Set(jobs.map(j => logoFile(j.fmt, opt.logoStyle, anyBoard)))] : []; await ready(cards, logos);
    const sound = await mix(clips, src, total), wanted = clips.some(c => src[c.src].sound && c.vol), got = sound && opt.even ? level(sound, -14) : null, aac = sound && (await MB.canEncodeAudio('aac', { sampleRate: sound.rate, numberOfChannels: 2 }) ? 'aac' : await MB.canEncodeAudio('opus') ? 'opus' : null);
    const frames = Math.max(1, Math.round(total * fps)), at = 3; let done = 0; const all = Math.ceil(jobs.length / at) * frames;
    for (let g = 0; g < jobs.length; g += at) {
      const O = []; for (const j of jobs.slice(g, g + at)) { const f = FORMATS[j.fmt], can = new OffscreenCanvas(f.w, f.h); if (!await MB.canEncodeVideo('avc', { width: f.w, height: f.h, bitrate: j.rate })) throw new Error('This browser cannot make MP4 files. Use Chrome or Edge on a computer.');
        const out = new MB.Output({ format: new MB.Mp4OutputFormat({ fastStart: 'in-memory' }), target: new MB.BufferTarget() }), vs = new MB.CanvasSource(can, { codec: 'avc', bitrate: j.rate, keyFrameInterval: 1 }); out.addVideoTrack(vs, { frameRate: fps }); let as = null; if (aac) { as = new MB.AudioSampleSource({ codec: aac, bitrate: j.audio }); out.addAudioTrack(as); } await out.start(); O.push({ j, out, vs, as, ctx: can.getContext('2d', { alpha: false }) }); }
      const hear = async () => { if (!aac) return; const n = sound.out[0].length, B = Math.round(sound.rate / 2); for (let i = 0; i < n; i += B) { const m = Math.min(B, n - i), d = new Float32Array(2 * m); d.set(sound.out[0].subarray(i, i + m), 0); d.set(sound.out[1].subarray(i, i + m), m); for (const o of O) { const s = new MB.AudioSample({ data: d, format: 'f32-planar', numberOfChannels: 2, sampleRate: sound.rate, timestamp: i / sound.rate }); await o.as.add(s); s.close(); } } for (const o of O) o.as.close(); };
      const see = async () => { let k = 0, T0 = 0, told = 0; for (const c of clips) { const s = src[c.src], T1 = T0 + c.b - c.a, { vt } = await opened(s), K = []; for (; k < frames && k / fps < T1 - 1e-4; k++) K.push(k); const when = q => Math.min(s.dur - 0.001, c.a + q / fps - T0 + 0.002); let i = 0;
        for await (const v of new MB.VideoSampleSink(vt).samplesAtTimestamps(K.map(when))) { const q = K[i++], t = Math.max(c.a, when(q) - 0.002), T = q / fps; if (v) { for (const o of O) { paint(o.ctx, v, s.plan, o.j.fmt, t, s.kit, c, { blur: opt.blur }); if (opt.logo) drawLogo(o.ctx, logoFile(o.j.fmt, opt.logoStyle, anyBoard)); for (const e of cards) drawCard(o.ctx, e, T - e.t); } v.close(); } await Promise.all(O.map(o => o.vs.add(T, 1 / fps))); if (++done - told > 5) { told = done; postMessage({ type: 'at', part: done / all }); } } T0 = T1; } for (const o of O) o.vs.close(); };
      await Promise.all([see(), hear()]); for (const o of O) { await o.out.finalize(); const buf = o.out.target.buffer; postMessage({ type: 'file', job: o.j, buf }, [buf]); }
    }
    postMessage({ type: 'done', silent: wanted && !aac, loud: got });
  } catch (e) { console.warn(e); postMessage({ type: 'failed', message: String(e?.message || e) }); }
};
