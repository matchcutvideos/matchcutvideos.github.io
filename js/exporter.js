// Makes the finished MP4 on this computer: every picture is painted exactly as in the preview, the sound is kept as it was.
import * as MB from '../vendor/mediabunny.min.mjs';
import { Plan, FORMATS, paint } from './logic.js';
import { boardKit } from './board.js';
self.onmessage = async ({ data: { file, data, keys, useBoard, fmt } }) => {
  try {
    const plan = new Plan(data), f = FORMATS[fmt], kit = boardKit(plan.board), can = new OffscreenCanvas(f.w, f.h), ctx = can.getContext('2d', { alpha: false }); plan.keys = keys; plan.useBoard = useBoard && !!plan.board;
    const input = new MB.Input({ source: new MB.BlobSource(file), formats: MB.ALL_FORMATS }), vt = await input.getPrimaryVideoTrack(), at = await input.getPrimaryAudioTrack();
    if (!await MB.canEncodeVideo('avc', { width: f.w, height: f.h, bitrate: 14e6 })) throw new Error('This browser cannot make MP4 files. Use Chrome or Edge on a computer.');
    const out = new MB.Output({ format: new MB.Mp4OutputFormat({ fastStart: 'in-memory' }), target: new MB.BufferTarget() }), vs = new MB.CanvasSource(can, { codec: 'avc', bitrate: 14e6, keyFrameInterval: 1 }); out.addVideoTrack(vs);
    let as = null, copy = false; if (at) { copy = at.codec === 'aac'; if (copy) as = new MB.EncodedAudioPacketSource('aac'); else if (await at.canDecode() && await MB.canEncodeAudio('aac')) as = new MB.AudioSampleSource({ codec: 'aac', bitrate: 256e3 }); if (as) out.addAudioTrack(as); }
    await out.start();
    const sound = async () => { if (!as) return; if (copy) { const meta = { decoderConfig: await at.getDecoderConfig() }; for await (const p of new MB.EncodedPacketSink(at).packets()) if (p.timestamp >= 0) await as.add(p, meta); } else for await (const s of new MB.AudioSampleSink(at).samples()) { if (s.timestamp >= 0) await as.add(s); s.close(); } as.close(); };
    const picture = async () => { let told = 0; for await (const v of new MB.VideoSampleSink(vt).samples()) { const t = Math.max(0, v.timestamp); paint(ctx, v, plan, fmt, t, kit); const d = v.duration; v.close(); await vs.add(t, d); if (t - told > 0.2) { told = t; postMessage({ type: 'at', part: t / plan.dur }); } } vs.close(); };
    await Promise.all([picture(), sound()]); await out.finalize();
    postMessage({ type: 'done', buf: out.target.buffer, silent: !!at && !as }, [out.target.buffer]);
  } catch (e) { console.warn(e); postMessage({ type: 'failed', message: String(e?.message || e) }); }
};
