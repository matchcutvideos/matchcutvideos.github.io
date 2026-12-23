// Plays the edit: two video elements take turns, so the next clip is ready before the cut and the sound cross-fades.
import { clamp } from './logic.js';
export class Player {
  constructor(vids, get, hooks) { Object.assign(this, { vids, get, hooks, k: 0, now: 0, playing: false, i: 0 }); for (const v of vids) { v.preload = 'auto'; v.addEventListener('seeked', () => { if (v.next != null) { const t = v.next; v.next = null; v.currentTime = t; } else if (v === this.el) hooks.draw(); }); for (const e of ['loadeddata', 'canplay']) v.addEventListener(e, () => { if (v === this.el && !this.playing) hooks.draw(); }); } this.show(0); }
  get el() { return this.vids[this.k]; }
  get total() { return this.get().clips.reduce((n, c) => n + c.b - c.a, 0); }
  where(T = this.now) { const { clips } = this.get(); let T0 = 0; for (let i = 0; i < clips.length; i++) { const c = clips[i], L = c.b - c.a; if (T < T0 + L - 1e-6 || i === clips.length - 1) return { i, c, T0, t: clamp(c.a + T - T0, c.a, Math.max(c.a, c.b - 1 / this.fps(c))) }; T0 += L; } return null; }
  fps(c) { return this.get().src(c.src)?.fps || 25; }
  set(v, c, t) { const s = this.get().src(c.src); if (!s) return; if (v.of !== s.id) { v.of = s.id; v.next = null; v.src = s.url; } t = Math.min(t + 0.002, s.dur - 0.001); if (v.seeking && v.readyState) v.next = t; else if (Math.abs(v.currentTime - t) > 5e-4) v.currentTime = t; }
  show(k) { this.k = k; this.vids.forEach((v, j) => v.classList.toggle('on', j === k)); }
  seek(T) { const was = this.playing; this.now = clamp(T, 0, this.total); const w = this.where(); if (!w) return this.hooks.draw(); if (was) this.halt(); this.i = w.i; if (this.el.of !== w.c.src && this.vids[1 - this.k].of === w.c.src) this.show(1 - this.k); this.set(this.el, w.c, w.t); if (was) this.play(); this.hooks.draw(); }
  refresh() { this.seek(Math.min(this.now, this.total)); }
  prepare() { const { clips } = this.get(), n = clips[this.i + 1]; if (n && !this.joins(clips[this.i], n)) this.set(this.vids[1 - this.k], n, n.a); }
  joins(a, b) { return a.src === b.src && Math.abs(a.b - b.a) < 1e-3; }
  async play() { if (this.now >= this.total - 0.03) { this.now = 0; } const w = this.where(); if (!w) return; this.i = w.i; this.set(this.el, w.c, w.t); this.playing = true; this.hooks.state(); this.el.volume = w.c.vol; try { await this.el.play(); } catch { if (this.playing) this.pause(); return; } if (!this.playing) return; this.prepare(); cancelAnimationFrame(this.raf); this.raf = requestAnimationFrame(() => this.tick()); }
  halt() { this.playing = false; cancelAnimationFrame(this.raf); for (const v of this.vids) v.pause(); }
  pause() { if (!this.playing) return; this.halt(); this.seek(this.now); this.hooks.state(); }
  toggle() { this.playing ? this.pause() : this.play(); }
  tick() {
    if (!this.playing) return; const { clips } = this.get(), c = clips[this.i], v = this.el; if (!c) return this.pause(); let T0 = 0; for (let i = 0; i < this.i; i++) T0 += clips[i].b - clips[i].a;
    const t = v.currentTime; this.now = clamp(T0 + t - c.a, T0, T0 + c.b - c.a);
    if (t >= c.b - 0.01 || v.ended) { const n = clips[this.i + 1]; if (!n) { this.now = this.total; this.halt(); this.hooks.state(); this.hooks.draw(); return; }
      this.i++; this.hooks.cut?.(); this.now = T0 + c.b - c.a; if (this.joins(c, n)) v.volume = n.vol; else { const o = this.vids[1 - this.k]; this.set(o, n, n.a); this.show(1 - this.k); const from = performance.now(), va = c.vol, vb = n.vol; o.volume = 0; o.play().catch(() => {}); const f = () => { const p = clamp((performance.now() - from) / 60, 0, 1); v.volume = va * Math.cos(p * Math.PI / 2); o.volume = vb * Math.sin(p * Math.PI / 2); if (p < 1 && this.playing) requestAnimationFrame(f); else { v.pause(); o.volume = vb; this.prepare(); } }; f(); } }
    this.hooks.draw(); this.raf = requestAnimationFrame(() => this.tick());
  }
}
