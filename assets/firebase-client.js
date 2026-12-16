import { initializeApp } from 'https://www.gstatic.com/firebasejs/11.4.0/firebase-app.js';
import {
  getAuth,
  GoogleAuthProvider,
  onAuthStateChanged,
  signInAnonymously,
  signInWithPopup,
  signOut
} from 'https://www.gstatic.com/firebasejs/11.4.0/firebase-auth.js';
import {
  collection,
  doc,
  getDoc,
  getDocFromServer,
  getDocs,
  getFirestore,
  limit,
  query,
  serverTimestamp,
  where,
  writeBatch
} from 'https://www.gstatic.com/firebasejs/11.4.0/firebase-firestore.js';

const PA = (window.Promptin = window.Promptin || {});

const OperationType = {
  CREATE: 'create',
  UPDATE: 'update',
  DELETE: 'delete',
  LIST: 'list',
  GET: 'get',
  WRITE: 'write'
};

let app = null;
let auth = null;
let db = null;
const googleProvider = new GoogleAuthProvider();
let currentUser = null;
let authResolved = false;
const authListeners = new Set();

function handleFirestoreError(error, operationType, path) {
  const errInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth?.currentUser?.uid || null,
      email: auth?.currentUser?.email || null,
      emailVerified: auth?.currentUser?.emailVerified ?? null,
      isAnonymous: auth?.currentUser?.isAnonymous ?? null,
      tenantId: auth?.currentUser?.tenantId || null,
      providerInfo:
        auth?.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email
        })) || []
    },
    operationType,
    path
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

function toIsoString(val) {
  if (!val) return new Date().toISOString();
  if (typeof val === 'string') return val;
  if (typeof val.toDate === 'function') {
    return val.toDate().toISOString();
  }
  return new Date().toISOString();
}

async function testConnection() {
  if (!db) return;
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.warn('Firestore sedang offline atau konfigurasi Firebase perlu diperiksa.');
    }
  }
}

async function initFirebase() {
  try {
    const res = await fetch('/firebase-applet-config.json');
    if (!res.ok) return { ok: false };
    const cfg = await res.json();
    if (!cfg || !cfg.projectId || cfg.projectId === 'remixed-project-id') {
      return { ok: false };
    }
    app = initializeApp(cfg);
    auth = getAuth(app);
    db = cfg.firestoreDatabaseId && cfg.firestoreDatabaseId !== '(default)'
      ? getFirestore(app, cfg.firestoreDatabaseId)
      : getFirestore(app);

    let connectionTested = false;
    PA._testFirestoreConnection = async function () {
      if (connectionTested) return;
      connectionTested = true;
      await testConnection();
    };

    await new Promise((resolve) => {
      const unsub = onAuthStateChanged(auth, (user) => {
        currentUser = user;
        if (!authResolved) {
          authResolved = true;
          resolve(user);
        }
        authListeners.forEach((cb) => {
          try {
            cb(user);
          } catch {
            // ignore listener error
          }
        });
      });
      void unsub;
    });

    return { ok: true };
  } catch {
    authResolved = true;
    return { ok: false };
  }
}

const readyPromise = initFirebase();

async function ensureSignedIn() {
  await readyPromise;
  if (!auth) return null;
  if (auth.currentUser) return auth.currentUser;
  try {
    const cred = await signInAnonymously(auth);
    currentUser = cred.user;
    return cred.user;
  } catch (error) {
    const code = error && typeof error === 'object' ? error.code : '';
    if (code === 'auth/operation-not-allowed' || code === 'auth/admin-restricted-operation') {
      throw new Error('Anonymous Auth belum diaktifkan di Firebase Console.');
    }
    throw error;
  }
}

async function getIdToken(options = {}) {
  await readyPromise;
  if (!auth) return null;
  let user = auth.currentUser;
  if (!user && options.allowAnonymous !== false) {
    user = await ensureSignedIn();
  }
  if (!user) return null;
  return user.getIdToken(Boolean(options.forceRefresh));
}

async function signInAdminWithGoogle() {
  await readyPromise;
  if (!auth) throw new Error('Firebase Auth belum terkonfigurasi.');
  const cred = await signInWithPopup(auth, googleProvider);
  currentUser = cred.user;
  return cred.user;
}

async function signOutUser() {
  await readyPromise;
  if (!auth) return;
  await signOut(auth);
  currentUser = null;
}

function getCurrentUser() {
  return auth?.currentUser || currentUser || null;
}

function onAuthChange(cb) {
  authListeners.add(cb);
  return () => authListeners.delete(cb);
}

async function loadPrds() {
  await readyPromise;
  if (!db) return [];
  const user = auth?.currentUser;
  const uid = user?.uid;
  if (!uid) return [];
  if (PA._testFirestoreConnection) void PA._testFirestoreConnection();

  const path = 'prds';
  try {
    const q = query(
      collection(db, path),
      where('userId', '==', uid),
      limit(50)
    );
    const snap = await getDocs(q);
    const prds = [];
    for (const d of snap.docs) {
      const data = d.data();
      prds.push({
        id: data.id || d.id,
        userId: data.userId,
        title: data.title,
        projectType: data.projectType,
        idea: data.idea,
        answers: data.answers || {},
        skipped: data.skipped || {},
        sections: Array.isArray(data.sections) ? data.sections : [],
        currentVersion: Number(data.currentVersion) || 1,
        versions: [
          {
            n: Number(data.currentVersion) || 1,
            label: 'Versi ' + (Number(data.currentVersion) || 1),
            note: 'Versi terbaru',
            createdAt: toIsoString(data.updatedAt || data.createdAt),
            sections: Array.isArray(data.sections) ? data.sections : []
          }
        ],
        createdAt: toIsoString(data.createdAt),
        updatedAt: toIsoString(data.updatedAt),
        versionsLoaded: false
      });
    }
    return prds;
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

async function loadPrdById(prdId) {
  await readyPromise;
  if (!db || !prdId) return null;
  const user = auth?.currentUser;
  const uid = user?.uid;
  if (!uid) return null;
  if (PA._testFirestoreConnection) void PA._testFirestoreConnection();

  const prdPath = `prds/${prdId}`;
  let data = null;
  try {
    const snap = await getDoc(doc(db, 'prds', prdId));
    if (!snap.exists()) return null;
    data = snap.data();
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, prdPath);
  }

  const versionsPath = 'prdVersions';
  let versions = [];
  try {
    const vq = query(
      collection(db, versionsPath),
      where('userId', '==', uid),
      where('prdId', '==', prdId),
      limit(50)
    );
    const vSnap = await getDocs(vq);
    versions = vSnap.docs
      .map((vd) => {
        const v = vd.data();
        return {
          n: Number(v.versionNumber) || 1,
          label: v.label || 'Versi ' + (Number(v.versionNumber) || 1),
          note: v.note || 'Perubahan tersimpan',
          createdAt: toIsoString(v.createdAt),
          sections: Array.isArray(v.sections) ? v.sections : []
        };
      })
      .sort((a, b) => a.n - b.n);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, versionsPath);
  }

  if (!versions.length) {
    versions.push({
      n: Number(data.currentVersion) || 1,
      label: 'Versi ' + (Number(data.currentVersion) || 1),
      note: 'PRD pertama dari ide dan klarifikasi',
      createdAt: toIsoString(data.createdAt),
      sections: Array.isArray(data.sections) ? data.sections : []
    });
  }

  return {
    id: data.id || prdId,
    userId: data.userId,
    title: data.title,
    projectType: data.projectType,
    idea: data.idea,
    answers: data.answers || {},
    skipped: data.skipped || {},
    sections: Array.isArray(data.sections) ? data.sections : [],
    currentVersion: Number(data.currentVersion) || 1,
    versions,
    createdAt: toIsoString(data.createdAt),
    updatedAt: toIsoString(data.updatedAt),
    versionsLoaded: true
  };
}

async function saveNewPrd(prdInput) {
  await readyPromise;
  if (!db) throw new Error('Firestore belum siap.');
  const user = await ensureSignedIn();
  if (!user) throw new Error('Autentikasi anonim gagal.');

  const prdId = prdInput.id;
  const versionDocId = `${prdId}-v1`;
  const batch = writeBatch(db);

  batch.set(doc(db, 'prds', prdId), {
    id: prdId,
    userId: user.uid,
    title: String(prdInput.title || '').slice(0, 200),
    projectType: prdInput.projectType,
    idea: String(prdInput.idea || '').slice(0, 2000),
    answers: prdInput.answers || {},
    skipped: prdInput.skipped || {},
    sections: prdInput.sections,
    currentVersion: 1,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp()
  });

  batch.set(doc(db, 'prdVersions', versionDocId), {
    prdId,
    userId: user.uid,
    versionNumber: 1,
    label: 'Versi 1',
    note: 'PRD pertama dari ide dan klarifikasi',
    sections: prdInput.sections,
    createdAt: serverTimestamp()
  });

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `prds/${prdId}`);
  }
}

async function addPrdVersion(prd, newSections, note) {
  await readyPromise;
  if (!db) throw new Error('Firestore belum siap.');
  const user = await ensureSignedIn();
  if (!user) throw new Error('Autentikasi anonim gagal.');

  const nextN =
    (prd.versions || []).reduce((max, v) => Math.max(max, Number(v.n) || 0), 0) + 1;
  const versionDocId = `${prd.id}-v${nextN}`;
  const label = `Versi ${nextN}`;
  const cleanNote = String(note || 'Perubahan tersimpan').slice(0, 300);

  const batch = writeBatch(db);
  batch.update(doc(db, 'prds', prd.id), {
    title: String(prd.title || '').slice(0, 200),
    sections: newSections,
    currentVersion: nextN,
    updatedAt: serverTimestamp()
  });
  batch.set(doc(db, 'prdVersions', versionDocId), {
    prdId: prd.id,
    userId: user.uid,
    versionNumber: nextN,
    label,
    note: cleanNote,
    sections: newSections,
    createdAt: serverTimestamp()
  });

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `prds/${prd.id}`);
  }

  return {
    n: nextN,
    label,
    note: cleanNote,
    createdAt: new Date().toISOString(),
    sections: newSections
  };
}

async function loadTemplates() {
  await readyPromise;
  if (!db) return [];
  const path = 'templates';
  try {
    const q = query(collection(db, path), limit(20));
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...d.data() }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

PA.fb = {
  ready: readyPromise,
  ensureSignedIn,
  getIdToken,
  getCurrentUser,
  onAuthChange,
  signInAdminWithGoogle,
  signOutUser,
  loadPrds,
  loadPrdById,
  saveNewPrd,
  addPrdVersion,
  loadTemplates
};
