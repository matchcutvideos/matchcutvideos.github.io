// Sign-in for MatchCut Web. The app is stored scrambled in app.lock; its key is given by Firebase only to people the owner approved.
import * as C from './cloud.js?v=7';
const $ = s => document.querySelector(s), base = new URL('./', import.meta.url).href;
const el = (t, o = {}, ...k) => { const e = Object.assign(document.createElement(t), o); e.append(...k.filter(Boolean)); return e; };
const b64 = b => btoa(String.fromCharCode(...new Uint8Array(b))), raw = t => Uint8Array.from(atob(t), c => c.charCodeAt(0));
const pack = fetch('app.lock', { cache: 'no-cache' }).then(r => { if (!r.ok) throw Error('missing'); return r.arrayBuffer(); }).then(b => ({ salt: b.slice(0, 16), iv: b.slice(16, 28), data: b.slice(28) })); pack.catch(() => {});
async function unlock(bytes) { const { iv, data } = await pack, k = await crypto.subtle.importKey('raw', bytes, 'AES-GCM', false, ['decrypt']); return JSON.parse(new TextDecoder().decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv }, k, data))); }
async function keyFrom(word) { const { salt } = await pack, k = await crypto.subtle.importKey('raw', new TextEncoder().encode(word), 'PBKDF2', false, ['deriveBits']); return crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations: 1000000 }, k, 256); }
const NOTE = 'The admin of this site can see your name, your email and when you are online. Your videos stay on this computer.';
const LONGER = 'Use a longer password, 8 letters or numbers at least.';
const WHY = { 'auth/invalid-credential': 'That email or password is not right.', 'auth/invalid-email': 'That email address is not right.', 'auth/email-already-in-use': 'This email already has an account. Sign in instead.', 'auth/weak-password': LONGER, 'auth/password-does-not-meet-requirements': LONGER, 'auth/too-many-requests': 'Too many tries. Wait a few minutes.', 'auth/network-request-failed': 'No internet. Check the connection and try again.', 'auth/popup-closed-by-user': 'The Google window was closed.', 'auth/user-disabled': 'This account was closed.' };
let me = null, admin = false, running = false, making = false, off = [];
const say = (t, good) => { const p = $('#gate .say'); if (p) { p.textContent = t; p.classList.toggle('good', !!good); } };
const attempt = async (b, f) => { b.disabled = true; say(''); try { await f(); } catch (e) { console.warn(e?.code || e); say(WHY[e?.code] || 'That did not work. Try again.'); } finally { b.disabled = false; } };
const screen = (title, text, ...rest) => $('#gate').replaceChildren(el('h1', { textContent: title }), el('p', { textContent: text }), ...rest.filter(Boolean), el('p', { className: 'say', role: 'alert' }));
const field = (t, o) => { const i = el('input', { required: true, ...o }); return [el('label', { textContent: t }, i), i]; };
const out = () => el('button', { className: 'ghost', textContent: 'Sign out', onclick: () => leave() });
async function leave() { off.forEach(f => f()); off = []; await C.signOut(me?.uid); location.reload(); }

// First visit: the site password, then their own account. Anyone who signed in here before goes straight to Sign in.
let passed = false; const known = v => { try { return v ? localStorage.setItem('mc-known', '1') : localStorage.getItem('mc-known'); } catch { return null; } };
function gate(mail = '') {
  const [l, i] = field('Site password', { type: 'password', autocomplete: 'off' }), go = el('button', { className: 'go', textContent: 'Continue' }), f = el('form', {}, l, go);
  f.onsubmit = e => { e.preventDefault(); attempt(go, async () => { const k = await keyFrom(i.value); try { await unlock(k); } catch { return say('That password is not right.'); } passed = true; door(true, mail); }); };
  screen('Welcome', 'Type the site password you were given. Next you create your own account.', f, el('div', { className: 'two' }, el('button', { className: 'ghost', textContent: 'I have an account', onclick: () => door(false, mail) }))); i.focus();
}
function door(isNew = false, mail = '') {
  if (isNew && !passed) return gate(mail);
  const [n, name] = field('First and last name', { autocomplete: 'name', maxLength: 60 }), [e, email] = field('Email', { type: 'email', autocomplete: 'email', maxLength: 120, value: mail });
  const [p, pass] = field(isNew ? 'Choose a password' : 'Password', { type: 'password', autocomplete: isNew ? 'new-password' : 'current-password', minLength: isNew ? 8 : 1 }), go = el('button', { className: 'go', textContent: isNew ? 'Create account' : 'Sign in' });
  const form = el('form', {}, isNew && n, e, p, go);
  form.onsubmit = ev => {
    ev.preventDefault(); const who = name.value.trim().replace(/\s+/g, ' '); if (isNew && who.length < 2) return say('Please type your name.');
    attempt(go, async () => { if (!isNew) return C.signIn(email.value.trim(), pass.value); making = true; try { await C.signUp(who, email.value.trim(), pass.value); } finally { making = false; } await enter(await C.fresh()); });
  };
  const g = C.GOOGLE && el('button', { className: 'ghost', textContent: 'Continue with Google' }); if (g) g.onclick = () => attempt(g, C.google);
  const other = el('button', { className: 'ghost', textContent: isNew ? 'I have an account' : 'Create an account', onclick: () => door(!isNew, email.value) }), lost = !isNew && el('button', { className: 'ghost', textContent: 'Forgot password' });
  if (lost) lost.onclick = () => email.value ? attempt(lost, async () => { await C.forgot(email.value.trim()); say('If this email has an account, a link to choose a new password is on its way.', true); }) : say('Type your email first.');
  screen(isNew ? 'Create your account' : 'Sign in', isNew ? 'Use your work email if you have one, and choose a password only you know.' : 'Sign in to open MatchCut Web.', g, form, el('div', { className: 'two' }, other, lost));
  $('#gate').append(el('p', { className: 'note', textContent: NOTE })); (isNew ? name : email).focus();
}
function confirmMail(u) {
  const ok = el('button', { className: 'go', textContent: 'I pressed the link' }), again = el('button', { className: 'ghost', textContent: 'Send it again' });
  ok.onclick = () => attempt(ok, async () => { const f = await C.fresh(); if (f.emailVerified) await enter(f); else say('Not confirmed yet. Open the email and press the link.'); });
  again.onclick = () => attempt(again, async () => { await C.confirmAgain(); say('Sent. Look in the junk folder too.', true); });
  screen('Check your email', `We sent a link to ${u.email}. Press it, then come back here.`, el('div', { className: 'two' }, ok, again, out()));
}
function firstTime() { // only the owner sees this, once: it puts the key of the app where approved people can get it
  const [l, i] = field('The old site password', { type: 'password', autocomplete: 'off' }), go = el('button', { className: 'go', textContent: 'Finish' }), f = el('form', {}, l, go);
  f.onsubmit = e => { e.preventDefault(); attempt(go, async () => { const k = await keyFrom(i.value); try { await unlock(k); } catch { return say('That password is not right.'); } await C.write('key', b64(k)); await open(); }); };
  screen('One last step, admin', 'Type the password the site used until now. You only do this once.', f, out());
}
async function open() {
  if (running) return; const k = await C.read('key'); if (!k) return admin ? firstTime() : screen('Almost ready', 'The admin has to finish the set-up first. Try again later.', out());
  let app; try { app = await unlock(raw(k)); } catch { return admin ? firstTime() : screen('Almost ready', 'The site was just updated. Refresh the page in a few minutes.', out()); }
  running = true; await run(app);
}
async function enter(u) {
  if (making) return; off.forEach(f => f()); off = []; me = u; if (!u) return known() ? door() : gate(); known(true); if (!u.emailVerified) return confirmMail(u);
  screen('Opening', 'One moment.'); const old = await C.read('people/' + u.uid);
  if (!old || old.email !== u.email) await C.write('people/' + u.uid, { name: (u.displayName || u.email.split('@')[0]).slice(0, 60), email: u.email, since: C.now() });
  try { await C.read('people'); admin = true; } catch { admin = false; } // the rules let only the owner read the whole list
  C.online(u.uid); if (admin) return open();
  off.push(C.watch('ok/' + u.uid, ok => {
    if (ok === true) open().catch(fail); else if (running) location.reload();
    else screen(ok === false ? 'No access' : 'Waiting for approval', ok === false ? 'The admin removed your access.' : 'The admin has to approve you once. This page opens by itself when that is done.', out());
  }, () => running && location.reload()));
}
const fail = e => { console.warn(e); screen('Something went wrong', 'Check the internet and refresh the page.', out()); };

function toolbar() {
  document.querySelector('body > header').append(el('div', { id: 'mine' }, admin && el('button', { className: 'ghost small', id: 'who', textContent: 'People', onclick: people }), el('button', { className: 'ghost small', textContent: 'Sign out', title: me.email, onclick: () => leave() })));
  if (!admin) return; let a = {}, b = {}; const count = () => { const n = Object.keys(a || {}).filter(k => k !== me.uid && (b || {})[k] === undefined).length; $('#who').textContent = n ? `People (${n} new)` : 'People'; };
  C.watch('people', v => { a = v; count(); }); C.watch('ok', v => { b = v; count(); });
}
const ago = t => { if (!t) return 'Never'; const m = (Date.now() - t) / 6e4; return m < 1 ? 'Just now' : m < 60 ? `${Math.floor(m)} min ago` : m < 1440 ? `${Math.floor(m / 60)} h ago` : new Date(t).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }); };
function people() {
  const S = { people: {}, ok: {}, here: {}, seen: {} }, body = el('tbody'), sum = el('span'), back = document.activeElement, stops = []; let sure = null, tick = 0;
  const key = e => { e.stopPropagation(); if (e.key === 'Escape') close(); }, close = () => { stops.forEach(f => f()); clearInterval(tick); removeEventListener('keydown', key, true); box.remove(); back?.focus(); };
  const box = el('div', { id: 'people', onclick: e => { if (e.target === box) close(); } }, el('section', { role: 'dialog', ariaModal: 'true', ariaLabel: 'People' },
    el('header', {}, el('h2', { textContent: 'People' }), sum, el('button', { className: 'ghost small', textContent: 'Close', onclick: close })),
    el('div', { className: 'scroll' }, el('table', {}, el('thead', {}, el('tr', {}, ...['Name', 'Email', 'Last seen', 'Access'].map(t => el('th', { textContent: t })))), body))));
  const draw = () => {
    const isNew = p => p.ok === undefined && p.id !== me.uid ? 0 : 1, P = Object.entries(S.people).map(([id, p]) => ({ id, ...p, ok: S.ok[id], on: !!S.here[id], seen: S.seen[id] })).sort((a, b) => isNew(a) - isNew(b) || b.on - a.on || (b.seen || 0) - (a.seen || 0));
    sum.textContent = `${P.filter(p => p.on).length} online now`;
    body.replaceChildren(...P.map(p => {
      const set = v => C.write('ok/' + p.id, v).catch(() => { sum.textContent = 'That was not saved. Try again.'; });
      const b = p.id === me.uid ? 'You, admin' : p.ok === true ? el('button', { className: 'ghost small', textContent: sure === p.id ? 'Remove for sure?' : 'Remove', onclick: () => { if (sure === p.id) { sure = null; set(false); } else { sure = p.id; draw(); } } }) : el('button', { className: 'go small', textContent: p.ok === false ? 'Let in again' : 'Approve', onclick: () => set(true) });
      return el('tr', {}, el('td', {}, el('span', { className: 'dot' + (p.on ? ' on' : ''), role: 'img', ariaLabel: p.on ? 'Online' : 'Offline' }), p.name), el('td', { textContent: p.email }), el('td', { textContent: p.on ? 'Online now' : ago(p.seen) }), el('td', {}, b));
    }));
  };
  for (const k of Object.keys(S)) stops.push(C.watch(k, v => { S[k] = v || {}; draw(); }));
  tick = setInterval(draw, 30000); addEventListener('keydown', key, true); document.body.append(box); box.querySelector('button').focus();
}

async function run({ body, mods, art }) {
  const pics = {}; for (const [f, [type, b]] of Object.entries(art)) pics[f] = URL.createObjectURL(new Blob([Uint8Array.from(atob(b), c => c.charCodeAt(0))], { type }));
  const urls = {}; for (const [name, code] of mods) { // in order: a file comes after everything it uses
    const here = base + 'js/' + name, text = code.replace(/(['"])\.\/([\w-]+\.js)\1/g, (m, q, f) => { if (!urls[f]) throw Error('order ' + f); return `'${urls[f]}'`; }).replace(/(from\s*)(['"])\.\.\/([^'"]+)\2/g, (m, a, q, f) => `${a}'${base}${f}${f === 'config.js' ? '?v=4' : ''}'`).replace("new URL('../brand/' + f, import.meta.url)", () => `(${JSON.stringify(pics)})[f]`).replaceAll('import.meta.url', `'${here}'`);
    urls[name] = URL.createObjectURL(new Blob([text], { type: 'text/javascript' }));
  }
  document.body.innerHTML = body; await import(urls['app.js']);
  toolbar();
}
function onlyChrome() {
  $('#gate').innerHTML = '<h1>Open this in Chrome</h1><p>MatchCut Web works in Google Chrome on a computer. Copy the link and paste it there.</p><button class="go" id="copy">Copy link</button><p id="link"></p>'; $('#link').textContent = base;
  $('#copy').onclick = async () => { try { await navigator.clipboard.writeText(base); $('#copy').textContent = 'Copied'; } catch { getSelection().selectAllChildren($('#link')); } };
}
if (!/Chrome\//.test(navigator.userAgent)) onlyChrome(); else C.onUser(u => { if (!running) enter(u).catch(fail); });
