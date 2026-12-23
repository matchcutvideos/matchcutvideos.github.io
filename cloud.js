// The only file that talks to Google Firebase: who signs in, the list of people, who is online. No video ever passes through here.
import { initializeApp } from 'https://www.gstatic.com/firebasejs/13.4.0/firebase-app.js';
import * as A from 'https://www.gstatic.com/firebasejs/13.4.0/firebase-auth.js';
import * as D from 'https://www.gstatic.com/firebasejs/13.4.0/firebase-database.js';
const app = initializeApp({ apiKey: 'AIzaSyBcNS1e3afgDqby0SK4MgF_DVhBK7FRaAY', authDomain: 'matchcut-96e4e.firebaseapp.com', projectId: 'matchcut-96e4e', appId: '1:110188503584:web:a5d7f1a1b489f3030ed245', databaseURL: 'https://matchcut-96e4e-default-rtdb.europe-west1.firebasedatabase.app' }); // public by design: the rules protect the data
const auth = A.getAuth(app), db = D.getDatabase(app), at = p => D.ref(db, p);
export const GOOGLE = false; // on once Google sign-in is switched on in Firebase
export const onUser = f => A.onAuthStateChanged(auth, f);
export const signIn = (e, p) => A.signInWithEmailAndPassword(auth, e, p);
export const signUp = async (n, e, p) => { const { user } = await A.createUserWithEmailAndPassword(auth, e, p); await A.updateProfile(user, { displayName: n }); await A.sendEmailVerification(user); };
export const google = () => A.signInWithPopup(auth, new A.GoogleAuthProvider());
export const confirmAgain = () => A.sendEmailVerification(auth.currentUser);
export const forgot = e => A.sendPasswordResetEmail(auth, e);
export const fresh = async () => { await auth.currentUser.reload(); await auth.currentUser.getIdToken(true); return auth.currentUser; };
export const read = async p => (await D.get(at(p))).val();
export const write = (p, v) => D.set(at(p), v);
export const watch = (p, f, no) => D.onValue(at(p), s => f(s.val()), no);
export const now = () => D.serverTimestamp();
let here = null, stop = null;
export function online(uid) { // each open tab adds one mark; Firebase itself removes it when the tab closes or the internet drops
  stop = D.onValue(at('.info/connected'), async s => { if (!s.val()) return; const h = D.push(at('here/' + uid)); await D.onDisconnect(h).remove(); await D.onDisconnect(at('seen/' + uid)).set(now()); await D.set(h, true); await D.set(at('seen/' + uid), now()); here = h; });
}
export async function signOut(uid) { stop?.(); try { if (here) { await D.set(at('seen/' + uid), now()); await D.remove(here); } } catch {} await A.signOut(auth); }
