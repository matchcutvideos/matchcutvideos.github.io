// Opens a video quickly: its size and frame rate, small pictures for the timeline, and the shape of its sound.
import * as MB from '../vendor/mediabunny.min.mjs';
import { RATE } from './media-rate.js';
const TW = 112, TH = 63; // small picture size
let line = Promise.resolve();
self.onmessage = ({ data: { id, file, only } }) => { line = line.then(() => open(id, file, only)).catch(e => { console.warn(e); const m = String(e?.message || e); postMessage({ type: 'failed', id, message: /unsupported or unrecognizable/.test(m) ? 'This file could not be opened as a video. Try an MP4 or MOV.' : m }); }); };
async function open(id, file, only) {
  const input = new MB.Input({ source: new MB.BlobSource(file), formats: MB.ALL_FORMATS }), vt = await input.getPrimaryVideoTrack(), at = await input.getPrimaryAudioTrack();
  if (!vt || !await vt.canDecode()) throw new Error('This browser cannot read the video. Export it as an H.264 MP4 and try again.');
  const W = vt.displayWidth, H = vt.displayHeight, dur = await vt.computeDuration(); if (W / H < 1.5) throw new Error('This video is not wide. Drop in a 16:9 video.');
  const r = (await vt.computePacketStats(120)).averagePacketRate, fps = [23.976, 24, 25, 29.97, 30, 50, 59.94, 60].reduce((a, b) => Math.abs(b - r) < Math.abs(a - r) ? b : a), step = Math.max(0.5, dur / 300);
  if (!only) postMessage({ type: 'info', id, W, H, dur, fps, step, sound: !!at });
  const pictures = async () => { const T = []; for (let t = step / 2; t < dur || !T.length; t += step) T.push(Math.min(t, dur - 0.05)); let i = 0; for await (const c of new MB.CanvasSink(vt, { width: TW, height: TH, fit: 'cover' }).canvasesAtTimestamps(T)) { if (c) { const b = await createImageBitmap(c.canvas); postMessage({ type: 'thumb', id, i, n: T.length, b }, [b]); } i++; } };
  const sound = async () => { if (!at || !await at.canDecode()) return; const P = new Float32Array(Math.ceil(dur * RATE) + 1); let ch = null; for await (const s of new MB.AudioSampleSink(at).samples()) { const n = s.numberOfFrames; if (!ch || ch.length < n) ch = new Float32Array(n); s.copyTo(ch, { planeIndex: 0, format: 'f32-planar' }); const k = RATE / s.sampleRate; for (let i = 0; i < n; i++) { const j = (s.timestamp * RATE + i * k) | 0, v = Math.abs(ch[i]); if (v > P[j]) P[j] = v; } s.close(); } const top = P.reduce((a, b) => Math.max(a, b), 0.05), o = Uint8Array.from(P, v => Math.round(Math.sqrt(v / top) * 255)); postMessage({ type: 'wave', id, wave: o }); };
  await Promise.all([pictures(), sound().catch(e => console.warn('sound', e))]); postMessage({ type: 'opened', id });
}
