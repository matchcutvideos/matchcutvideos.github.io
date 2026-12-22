import { FINDERS } from '../config.js';
import { Plan, FORMATS, paint, clamp } from './logic.js';
import { boardKit } from './board.js';
const $ = q => document.querySelector(q), vid = $('#vid'), over = $('#over'), out = $('#out'), NAME = { rf: 'RF', yolo: 'YOLO' }, MB = { rf: 54, yolo: 19 };
let kind = FINDERS[0], fmt = '9x16', file = null, data = null, plan = null, kit = null, id = 0, saving = null, drag = null, toastT = 0; try { const k = localStorage.getItem('mc.finder'); if (FINDERS.includes(k)) kind = k; } catch {}
let worker = null, tries = 0; const mem = new Map(); // results per finder for this video
const toast = m => { $('#toast').textContent = m; $('#toast').hidden = false; clearTimeout(toastT); toastT = setTimeout(() => $('#toast').hidden = true, 7000); };
const seg = (box, list, now, pick) => { box.replaceChildren(...list.map(([k, n]) => { const b = document.createElement('button'); b.textContent = n; b.type = 'button'; b.setAttribute('aria-pressed', k === now()); b.onclick = () => { pick(k); [...box.children].forEach((c, i) => c.setAttribute('aria-pressed', list[i][0] === now())); }; return b; })); };
const mmss = s => `${Math.floor(s / 60)}:${(s % 60).toFixed(1).padStart(4, '0')}`;
const busy = (p, m) => { $('#busy').hidden = p == null; if (p != null) { $('#pct').textContent = p === '' ? '' : Math.round(p * 100) + '%'; $('#msg').textContent = m; } };

if (FINDERS.length > 1) seg($('#finders'), FINDERS.map(k => [k, NAME[k]]), () => kind, k => { if (k === kind) return; kind = k; try { localStorage.setItem('mc.finder', k); } catch {} hint(); if (file) begin(); else worker.postMessage({ type: 'warm', kind }); }); else $('#finders').hidden = true;
seg($('#formats'), Object.entries(FORMATS).map(([k, f]) => [k, f.name]), () => fmt, k => { fmt = k; size(); draw(); });
const hint = () => { $('#note').textContent = `The first time, the ${NAME[kind]} ball finder is downloaded once (${MB[kind]} MB).`; }; hint();
$('#lic').innerHTML = FINDERS.includes('yolo') ? 'RF-DETR: Apache 2.0. YOLO11 by Ultralytics: AGPL-3.0.' : 'Ball finder: RF-DETR, Apache 2.0.';
hire();
if (!('VideoDecoder' in window)) toast('This browser cannot do it. Open the page in Chrome or Edge on a computer.'); else worker.postMessage({ type: 'warm', kind });

$('#drop').onclick = () => $('#file').click(); $('#file').onchange = e => { const f = e.target.files[0]; if (f) take(f); e.target.value = ''; };
addEventListener('dragover', e => { e.preventDefault(); document.body.classList.add('over'); }); addEventListener('dragleave', e => { if (!e.relatedTarget) document.body.classList.remove('over'); });
addEventListener('drop', e => { e.preventDefault(); document.body.classList.remove('over'); const f = e.dataTransfer.files[0]; if (f) take(f); });
$('#again').onclick = () => $('#file').click();
function take(f) { if (saving) return toast('Wait for the download to finish first.'); file = f; mem.clear(); if (vid.src) URL.revokeObjectURL(vid.src); vid.src = URL.createObjectURL(f); $('#name').textContent = f.name.replace(/\.[^.]+$/, ''); $('#start').hidden = true; $('#work').hidden = false; begin(); }
size();
function begin() { if (mem.has(kind)) { id++; worker.postMessage({ type: 'stop' }); return use(mem.get(kind)); } plan = null; $('#save').disabled = true; $('#why').textContent = ''; map(); draw(); busy('', 'Starting the ball finder'); worker.postMessage({ type: 'track', file, kind, id: ++id }); }
function hire() { worker = new Worker(new URL('./tracker.js', import.meta.url), { type: 'module' }); worker.onmessage = heard; worker.onerror = e => { console.warn('finder:', e.message); worker.terminate(); if (tries++ < 2) { hire(); worker.postMessage(file && !plan ? { type: 'track', file, kind, id } : { type: 'warm', kind }); } else toast('The ball finder could not start. Reload the page and try again.'); }; }
function heard({ data: d }) {
  if (d.id && d.id !== id) return; if (d.type === 'ready') tries = 0;
  if (d.type === 'load' && file && !plan) busy(d.part, `Getting the ball finder, first time only (${d.mb} MB)`);
  if (d.type === 'at') busy(d.part, `Following the ball with ${NAME[kind]}`);
  if (d.type === 'failed') { if (/unsupported or unrecognizable/.test(d.message)) d.message = 'This file could not be opened as a video. Try an MP4 or MOV.'; toast(d.message); if (file && !plan) busy('', d.message); }
  if (d.type === 'done') { const r = { data: d.data, keys: [], secs: d.secs, calls: d.calls, spent: d.spent, how: d.how }; mem.set(kind, r); use(r); }
}
function use(r) { data = r.data; plan = new Plan(data); plan.keys = r.keys; r.plan = plan; kit = boardKit(plan.board); plan.useBoard = !!plan.board && $('#board').checked; $('#boardBox').hidden = !plan.board; busy(null); $('#save').disabled = !!saving; window.matchcut = { plan, ...r, kind }; size(); map(); draw(); }
$('#board').onchange = e => { if (plan) { plan.useBoard = e.target.checked && !!plan.board; draw(); } };

function size() { const f = FORMATS[fmt], k = 0.5; out.width = f.w * k; out.height = f.h * k; out.style.aspectRatio = `${f.w}/${f.h}`; }
function draw() {
  const r = over.getBoundingClientRect(), D = devicePixelRatio || 1; if (over.width !== Math.round(r.width * D)) { over.width = Math.round(r.width * D); over.height = Math.round(r.height * D); }
  const g = over.getContext('2d'), t = drag ? drag.t : vid.currentTime; g.clearRect(0, 0, over.width, over.height); $('#time').textContent = `${mmss(t)} / ${mmss(vid.duration || 0)}`; $('#head').style.left = (vid.duration ? t / vid.duration * 100 : 0) + '%'; $('#line').setAttribute('aria-valuenow', t.toFixed(1)); $('#line').setAttribute('aria-valuemax', (vid.duration || 0).toFixed(1));
  const o = out.getContext('2d', { alpha: false }); if (!plan) { o.fillRect(0, 0, out.width, out.height); return; }
  { const z = plan.at; if (drag) plan.at = () => drag.x; if (vid.readyState > 1) paint(o, vid, plan, fmt, t, kit); const c = plan.crop(fmt, t); if (drag) plan.at = z; const s = over.width / plan.W, y = c.y * s, x = c.x * s, w = c.w * s, h = c.h * s; g.fillStyle = '#05070ca8'; g.fillRect(0, 0, over.width, over.height); g.clearRect(x, y, w, h); g.strokeStyle = '#fff'; g.lineWidth = 2 * D; g.strokeRect(x + D, y + D, w - 2 * D, h - 2 * D); }
  $('#why').textContent = { ball: 'Ball seen', player: 'Close-up of a player', play: 'Ball hidden, follows the play' }[plan.why(t)]; const k = plan.keys.find(k => Math.abs(k.t - t) < 0.15); $('#unpin').hidden = !k; $('#clear').hidden = !plan.keys.length;
}
function map() { const c = $('#map'), D = devicePixelRatio || 1; c.width = c.clientWidth * D; c.height = c.clientHeight * D; const g = c.getContext('2d'); g.clearRect(0, 0, c.width, c.height); if (!plan) return; const C = { ball: '#c6ff3d', player: '#7f9cd6', play: '#f2b33d' }; for (let x = 0; x < c.width; x++) { g.fillStyle = C[plan.why(x / c.width * plan.dur)]; g.fillRect(x, c.height * 0.62, 1, c.height * 0.2); } g.fillStyle = '#05070c'; for (const s of plan.shots.slice(1)) g.fillRect(s.a / plan.dur * c.width - D, 0, 2 * D, c.height); g.fillStyle = '#fff'; for (const k of plan.keys) { const x = k.t / plan.dur * c.width; g.beginPath(); g.arc(x, c.height * 0.32, 5 * D, 0, 7); g.fill(); } }
new ResizeObserver(() => { map(); draw(); }).observe($('#orig'));
const tick = () => { draw(); if (!vid.paused) requestAnimationFrame(tick); }; vid.onplay = () => { $('#play').textContent = 'Pause'; tick(); }; vid.onpause = vid.onended = () => { $('#play').textContent = 'Play'; draw(); }; vid.onseeked = vid.onloadeddata = vid.oncanplay = draw;
const toggle = () => { if (!vid.src) return; vid.paused ? vid.play().catch(() => {}) : vid.pause(); }; $('#play').onclick = toggle;
const seek = t => { vid.currentTime = clamp(t, 0, Math.max(0, (vid.duration || 0) - 0.01)); };
addEventListener('keydown', e => { if (!file || e.target.matches('input,button') && e.key === ' ') return; if (e.key === ' ') { e.preventDefault(); toggle(); } if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') { e.preventDefault(); vid.pause(); seek(vid.currentTime + (e.key === 'ArrowLeft' ? -0.04 : 0.04)); } });
$('#line').onpointerdown = e => { const L = $('#line'); L.setPointerCapture(e.pointerId); const go = v => { const r = L.getBoundingClientRect(); seek((v.clientX - r.left) / r.width * (vid.duration || 0)); }; go(e); L.onpointermove = go; L.onpointerup = L.onpointercancel = () => { L.onpointermove = null; }; };
over.onpointerdown = e => { if (!plan) return; vid.pause(); const t = vid.currentTime, r = over.getBoundingClientRect(), c = plan.crop(fmt, t), w = c.w / plan.W, x0 = c.x / plan.W + w / 2; let moved = false; over.setPointerCapture(e.pointerId); over.classList.add('drag'); drag = { t, x: x0 };
  over.onpointermove = v => { moved ||= Math.abs(v.clientX - e.clientX) > 3; drag.x = clamp(x0 + (v.clientX - e.clientX) / r.width, w / 2, 1 - w / 2); draw(); };
  over.onpointerup = over.onpointercancel = v => { over.onpointermove = null; over.classList.remove('drag'); const x = drag.x; drag = null; if (moved && v.type === 'pointerup') { plan.pin(t, x); mem.get(kind).keys = plan.keys; map(); } draw(); }; };
$('#unpin').onclick = () => { plan.keys = plan.keys.filter(k => Math.abs(k.t - vid.currentTime) >= 0.15); mem.get(kind).keys = plan.keys; map(); draw(); }; $('#clear').onclick = () => { plan.keys = []; mem.get(kind).keys = []; map(); draw(); };

$('#save').onclick = () => {
  if (!plan || saving) return; vid.pause(); const b = $('#save'), name = `${$('#name').textContent} ${fmt}.mp4`; b.disabled = true; b.textContent = '0%'; saving = new Worker(new URL('./exporter.js', import.meta.url), { type: 'module' });
  const end = m => { saving.terminate(); saving = null; b.disabled = !plan; b.textContent = 'Download'; if (m) toast(m); };
  saving.onmessage = ({ data: d }) => { if (d.type === 'at') b.textContent = Math.round(d.part * 100) + '%'; if (d.type === 'failed') end(d.message); if (d.type === 'done') { const blob = new Blob([d.buf], { type: 'video/mp4' }); window.matchcutLast = blob; const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 60000); end(d.silent ? 'Saved, but without sound: this browser cannot read the sound in this video.' : 'Saved to your downloads.'); } };
  saving.onerror = () => end('The download could not be made. Try again.'); saving.postMessage({ file, data, keys: plan.keys, useBoard: plan.useBoard, fmt });
};
addEventListener('beforeunload', e => { if (saving) e.preventDefault(); });
