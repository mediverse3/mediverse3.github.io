import * as CFG from './firebase-config.js';
const firebaseConfig = CFG.firebaseConfig, enableUploads = CFG.enableUploads;
const CLD = CFG.cloudinary || {};
const cldOn = !!(CLD.cloudName && CLD.uploadPreset && !/PASTE/.test(CLD.cloudName + CLD.uploadPreset));
import { initializeApp } from 'https://www.gstatic.com/firebasejs/10.14.1/firebase-app.js';
import { getAuth, onAuthStateChanged, GoogleAuthProvider, OAuthProvider, signInWithPopup, signInWithRedirect, signOut }
  from 'https://www.gstatic.com/firebasejs/10.14.1/firebase-auth.js';
import { getFirestore, collection, doc, addDoc, setDoc, getDoc, deleteDoc, onSnapshot, query, orderBy as fsOrderBy }
  from 'https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js';

const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const fs = getFirestore(app);
const PUSH = CFG.push || {};
const pushOn = !!(PUSH.vapidKey && PUSH.endpoint && !/PASTE/.test(PUSH.vapidKey + PUSH.endpoint));
let msgMod = null, msgInst = null;
async function getMsg() {
  if (!msgMod) msgMod = await import('https://www.gstatic.com/firebasejs/10.14.1/firebase-messaging.js');
  if (!msgInst) msgInst = msgMod.getMessaging(app);
  return msgMod;
}

const wrap = s => ({ id: s.id, exists: s.exists(), data: () => s.data() });
function mkQuery(base, cons) {
  return {
    orderBy: (f, d) => mkQuery(base, cons.concat(fsOrderBy(f, d || 'asc'))),
    onSnapshot: (next, err) => onSnapshot(query(base, ...cons), s => next({ docs: s.docs.map(wrap) }), err),
    add: async data => { const r = await addDoc(base, data); return { id: r.id }; }
  };
}
const db = {
  collection: path => mkQuery(collection(fs, ...path.split('/')), []),
  doc: path => {
    const r = doc(fs, ...path.split('/'));
    return {
      get: async () => wrap(await getDoc(r)),
      set: data => setDoc(r, data),
      delete: () => deleteDoc(r),
      onSnapshot: (next, err) => onSnapshot(r, s => next(wrap(s)), err)
    };
  }
};

let storageApi = null;
function cloudinaryApi() {
  return {
    maxBytes: 10 * 1048576,
    upload: async file => {
      const fd = new FormData();
      fd.append('file', file);
      fd.append('upload_preset', CLD.uploadPreset);
      fd.append('folder', 'mediverse');
      const r = await fetch('https://api.cloudinary.com/v1_1/' + encodeURIComponent(CLD.cloudName) + '/auto/upload', { method: 'POST', body: fd });
      const j = await r.json().catch(() => ({}));
      if (!r.ok || !j.secure_url) throw new Error((j.error && j.error.message) || 'Upload failed. Check the Cloudinary settings.');
      return { id: j.public_id || '', url: j.secure_url, contentType: file.type };
    },
    delete: async () => {}
  };
}
async function loadStorage() {
  if (cldOn) return cloudinaryApi();
  if (!enableUploads) return null;
  const m = await import('https://www.gstatic.com/firebasejs/10.14.1/firebase-storage.js');
  const st = m.getStorage(app);
  return {
    upload: async file => {
      const path = 'uploads/' + Date.now() + '-' + Math.random().toString(36).slice(2, 8) + '-' + file.name.replace(/[^\w.\-]+/g, '_');
      const ref = m.ref(st, path);
      await m.uploadBytes(ref, file, { contentType: file.type || 'application/octet-stream' });
      return { id: path, url: await m.getDownloadURL(ref), contentType: file.type };
    },
    delete: async path => m.deleteObject(m.ref(st, path))
  };
}

export const FB = {
  db,
  get storage() { return storageApi; },
  signInYahoo: async () => {
    const p = new OAuthProvider('yahoo.com');
    p.addScope('profile');
    p.addScope('email');
    try { await signInWithPopup(auth, p); }
    catch (e) {
      if (e && (e.code === 'auth/popup-blocked' || e.code === 'auth/operation-not-supported-in-this-environment')) await signInWithRedirect(auth, p);
      else throw e;
    }
  },
  signIn: async () => {
    const p = new GoogleAuthProvider();
    try { await signInWithPopup(auth, p); }
    catch (e) {
      if (e && (e.code === 'auth/popup-blocked' || e.code === 'auth/operation-not-supported-in-this-environment')) await signInWithRedirect(auth, p);
      else throw e;
    }
  },
  pushOn,
  pushEndpoint: () => String(PUSH.endpoint || '').replace(/\/+$/, ''),
  pushToken: async () => {
    if (!pushOn || !('serviceWorker' in navigator) || !('PushManager' in window)) return '';
    const m = await getMsg();
    if (!(await m.isSupported())) return '';
    const reg = await navigator.serviceWorker.ready;
    return (await m.getToken(msgInst, { vapidKey: PUSH.vapidKey, serviceWorkerRegistration: reg })) || '';
  },
  idToken: async () => (auth.currentUser ? auth.currentUser.getIdToken() : ''),
  pushDelete: async () => {
    try { if (!pushOn) return; const m = await getMsg(); await m.deleteToken(msgInst); } catch (e) {}
  },
  signOut: async () => { try { await Promise.race([FB.pushDelete(), new Promise(r => setTimeout(r, 2500))]); } catch (e) {} return signOut(auth); },
  start(cb) {
    onAuthStateChanged(auth, async u => {
      if (!u) { cb(null); return; }
      let admin = false;
      try { admin = (await getDoc(doc(fs, 'admins', (u.email || '').toLowerCase()))).exists(); } catch (e) {}
      try { storageApi = admin ? await loadStorage() : null; } catch (e) { storageApi = null; }
      cb({ uid: u.uid, name: u.displayName || '', email: u.email || '', admin });
    });
  }
};
