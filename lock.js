// The app is stored scrambled in app.lock (AES-256-GCM). The key is made from the password and is never on this site.
const $ = s => document.querySelector(s), base = new URL('./', import.meta.url).href;
const db = () => new Promise((ok, no) => { const r = indexedDB.open('matchcut-lock', 1); r.onupgradeneeded = () => r.result.createObjectStore('k'); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
const ask = async (mode, f) => { const d = await db(); return new Promise((ok, no) => { const r = f(d.transaction('k', mode).objectStore('k')); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); }).finally(() => d.close()); };
const pack = fetch('app.lock', { cache: 'no-cache' }).then(r => { if (!r.ok) throw Error('missing'); return r.arrayBuffer(); }).then(b => ({ salt: b.slice(0, 16), iv: b.slice(16, 28), data: b.slice(28) })); pack.catch(() => {});
async function makeKey(word, salt) { const k = await crypto.subtle.importKey('raw', new TextEncoder().encode(word), 'PBKDF2', false, ['deriveKey']); return crypto.subtle.deriveKey({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations: 1000000 }, k, { name: 'AES-GCM', length: 256 }, false, ['decrypt']); }
async function unlock(key) { const { iv, data } = await pack; return JSON.parse(new TextDecoder().decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv }, key, data))); }
// After the password: who is this? Asked once on each computer, and kept only in this browser
const whoIsIt = () => new Promise(ok => {
  $('#gate h1').textContent = 'What is your name?'; $('#gate p').textContent = 'Type your first and last name.'; $('#wrong').textContent = '';
  const f = document.createElement('form'); f.innerHTML = '<input id="who" type="text" autocomplete="name" maxlength="60" aria-label="Your name" aria-describedby="wrong" required><button class="go">Continue</button>'; $('#form').replaceWith(f); $('#gate').hidden = false; $('#who').focus();
  f.onsubmit = async e => { e.preventDefault(); const n = $('#who').value.trim().replace(/\s+/g, ' '); if (n.length < 2) { $('#wrong').textContent = 'Please type your name.'; return; } try { await ask('readwrite', s => s.put(n, 'name')); } catch { /* private window */ } ok(n); };
});
async function start(app) { let n = null; try { n = await ask('readonly', s => s.get('name')); } catch { /* private window */ } await run(app, n || await whoIsIt()); }
async function run({ body, mods, art }, name) {
  const pics = {}; for (const [f, [type, b]] of Object.entries(art)) pics[f] = URL.createObjectURL(new Blob([Uint8Array.from(atob(b), c => c.charCodeAt(0))], { type }));
  const urls = {}; for (const [name, code] of mods) { // in order: a file comes after everything it uses
    const here = base + 'js/' + name, text = code.replace(/(['"])\.\/([\w-]+\.js)\1/g, (m, q, f) => { if (!urls[f]) throw Error('order ' + f); return `'${urls[f]}'`; }).replace(/(from\s*)(['"])\.\.\/([^'"]+)\2/g, (m, a, q, f) => `${a}'${base}${f}${f === 'config.js' ? '?v=4' : ''}'`).replace("new URL('../brand/' + f, import.meta.url)", () => `(${JSON.stringify(pics)})[f]`).replaceAll('import.meta.url', `'${here}'`);
    urls[name] = URL.createObjectURL(new Blob([text], { type: 'text/javascript' }));
  }
  document.body.innerHTML = body; await import(urls['app.js']);
  const me = document.createElement('span'); me.style.marginLeft = '8px'; me.textContent = `Signed in as ${name}`; document.querySelector('footer')?.append(me);
  const b = document.createElement('button'); b.className = 'ghost small'; b.style.marginLeft = '8px'; b.textContent = 'Lock on this computer'; b.onclick = async () => { await ask('readwrite', s => s.clear()); location.reload(); }; document.querySelector('footer')?.append(b);
}
const chrome = /Chrome\//.test(navigator.userAgent); // Chrome and Edge. Safari, Firefox and iPhone browsers do not have it
function onlyChrome() {
  $('#gate').innerHTML = '<h1>Open this in Chrome</h1><p>MatchCut Web works in Google Chrome on a computer. Copy the link and paste it there.</p><button class="go" id="copy">Copy link</button><p id="link"></p>'; $('#link').textContent = base; $('#gate').hidden = false;
  $('#copy').onclick = async () => { try { await navigator.clipboard.writeText(base); $('#copy').textContent = 'Copied'; } catch { getSelection().selectAllChildren($('#link')); } };
}
const gate = () => { $('#gate').hidden = false; $('#word').focus(); };
let key = null, app = null; if (chrome) try { key = await ask('readonly', s => s.get('key')); if (key) app = await unlock(key); } catch { app = null; }
if (!chrome) onlyChrome(); else if (app) await start(app); else gate();
$('#form')?.addEventListener('submit', async e => {
  e.preventDefault(); const go = $('#open'); go.disabled = true; $('#wrong').textContent = ''; let p; try { p = await pack; } catch { $('#wrong').textContent = 'The app could not be loaded. Check the internet and refresh the page.'; go.disabled = false; return; }
  let got, k; try { k = await makeKey($('#word').value, p.salt); got = await unlock(k); } catch { $('#wrong').textContent = 'That password is not right. Try again.'; go.disabled = false; $('#word').select(); return; }
  try { await ask('readwrite', s => s.put(k, 'key')); } catch { /* private window: asks again next time */ } await start(got);
});
