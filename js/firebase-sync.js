import { firebaseConfig } from '../firebase-config.js';

let auth = null;
let db = null;
let uid = null;
let unsubscribe = null;
let onRemoteClasses = () => {};
let onStatus = () => {};
let modules = null;

export function firebaseIsConfigured() {
  return Boolean(firebaseConfig?.apiKey && firebaseConfig.apiKey !== 'YOUR_API_KEY' && firebaseConfig?.projectId);
}

export async function initialiseFirebase({ remoteClasses, status }) {
  onRemoteClasses = remoteClasses;
  onStatus = status;
  if (!firebaseIsConfigured()) {
    onStatus({ configured: false, signedIn: false, message: 'Chưa cấu hình Firebase.' });
    return;
  }
  try {
    const [appMod, authMod, dbMod] = await Promise.all([
      import('https://www.gstatic.com/firebasejs/11.6.0/firebase-app.js'),
      import('https://www.gstatic.com/firebasejs/11.6.0/firebase-auth.js'),
      import('https://www.gstatic.com/firebasejs/11.6.0/firebase-firestore.js')
    ]);
    modules = { ...appMod, ...authMod, ...dbMod };
    const app = modules.initializeApp(firebaseConfig);
    auth = modules.getAuth(app);
    db = modules.getFirestore(app);
    modules.onAuthStateChanged(auth, async user => {
      uid = user?.uid || null;
      if (unsubscribe) { unsubscribe(); unsubscribe = null; }
      if (!user) {
        onStatus({ configured: true, signedIn: false, message: 'Chưa đăng nhập đồng bộ.' });
        return;
      }
      onStatus({ configured: true, signedIn: true, email: user.email || '', message: 'Đang đồng bộ dữ liệu…' });
      const ref = modules.collection(db, 'users', uid, 'classes');
      unsubscribe = modules.onSnapshot(ref, snapshot => {
        const classes = snapshot.docs.map(d => ({ ...d.data(), id: d.id }));
        onRemoteClasses(classes);
        onStatus({ configured: true, signedIn: true, email: user.email || '', message: 'Đã đồng bộ với Firebase.' });
      }, error => {
        console.error(error);
        onStatus({ configured: true, signedIn: true, email: user.email || '', message: `Lỗi đồng bộ: ${error.message}` });
      });
    });
  } catch (error) {
    console.error(error);
    onStatus({ configured: true, signedIn: false, message: `Không khởi tạo được Firebase: ${error.message}` });
  }
}

export async function signIn(email, password) {
  if (!auth) throw new Error('Firebase chưa sẵn sàng.');
  await modules.signInWithEmailAndPassword(auth, email, password);
}

export async function signUp(email, password) {
  if (!auth) throw new Error('Firebase chưa sẵn sàng.');
  await modules.createUserWithEmailAndPassword(auth, email, password);
}

export async function signOut() {
  if (auth) await modules.signOut(auth);
}

function classForCloud(cls) {
  // Portrait files live in IndexedDB and are intentionally not copied to Firestore.
  // The avatarKey remains so the local device can reconnect its own photo.
  return JSON.parse(JSON.stringify(cls));
}

export async function saveClassToCloud(cls) {
  if (!uid || !modules) return;
  const ref = modules.doc(db, 'users', uid, 'classes', cls.id);
  const payload = classForCloud(cls);
  const size = new TextEncoder().encode(JSON.stringify(payload)).length;
  if (size > 850_000) throw new Error('Lớp có quá nhiều dữ liệu cho một bản ghi đồng bộ. Hãy xuất bản sao lưu và liên hệ để nâng cấp cấu trúc lưu trữ.');
  await modules.setDoc(ref, payload);
}

export async function deleteClassFromCloud(classId) {
  if (!uid || !modules) return;
  await modules.deleteDoc(modules.doc(db, 'users', uid, 'classes', classId));
}

export function isCloudSignedIn() { return Boolean(uid); }
