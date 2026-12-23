// Keeps edits on this computer (IndexedDB), so a closed tab loses nothing. Nothing is sent anywhere.
let db = null;
const open = () => db ||= new Promise((ok, no) => { const r = indexedDB.open('matchcut-web', 1); r.onupgradeneeded = () => { r.result.createObjectStore('edits', { keyPath: 'id' }); r.result.createObjectStore('files', { keyPath: 'id' }); }; r.onsuccess = () => ok(r.result); r.onerror = () => { db = null; no(r.error); }; });
const run = async (where, how, f) => { const d = await open(); return new Promise((ok, no) => { const t = d.transaction(where, how), q = f(t.objectStore(where)); t.oncomplete = () => ok(q?.result); t.onerror = t.onabort = () => no(t.error || q?.error); }); };
export const put = (w, v) => run(w, 'readwrite', s => s.put(v));
export const get = (w, k) => run(w, 'readonly', s => s.get(k));
export const edits = async () => (await run('edits', 'readonly', s => s.getAll())).sort((a, b) => b.at - a.at);
export async function remove(id) { // the edit, and the videos no other edit uses
  const all = await edits(), gone = all.find(e => e.id === id), kept = new Set(all.filter(e => e.id !== id).flatMap(e => e.files)); await run('edits', 'readwrite', s => s.delete(id)); for (const f of gone?.files || []) if (!kept.has(f)) await run('files', 'readwrite', s => s.delete(f));
}
