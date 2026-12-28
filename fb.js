import { firebaseConfig, enableUploads } from './firebase-config.js';
import { initializeApp } from 'https://www.gstatic.com/firebasejs/10.14.1/firebase-app.js';
import { getAuth, onAuthStateChanged, GoogleAuthProvider, signInWithPopup, signInWithRedirect, signOut }
  from 'https://www.gstatic.com/firebasejs/10.14.1/firebase-auth.js';
import { getFirestore, collection, doc, addDoc, setDoc, getDoc, deleteDoc, onSnapshot, query, orderBy as fsOrderBy }
  from 'https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js';

const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const fs = getFirestore(app);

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
async function loadStorage() {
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
  signIn: async () => {
    const p = new GoogleAuthProvider();
    try { await signInWithPopup(auth, p); }
    catch (e) {
      if (e && (e.code === 'auth/popup-blocked' || e.code === 'auth/operation-not-supported-in-this-environment')) await signInWithRedirect(auth, p);
      else throw e;
    }
  },
  signOut: () => signOut(auth),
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
