const STATE_KEY = 'lop-hoc-vui-state-v1';
const DB_NAME = 'lop-hoc-vui-assets';
const STORE_NAME = 'avatars';

export function freshState() {
  return {
    version: 1,
    classes: [],
    settings: {
      sound: true,
      darkMode: false,
      geminiEndpoint: '',
      geminiToken: '',
      teacherVoice: 'giáo viên'
    }
  };
}

export function loadState() {
  try {
    const raw = localStorage.getItem(STATE_KEY);
    if (!raw) return freshState();
    const parsed = JSON.parse(raw);
    return { ...freshState(), ...parsed, settings: { ...freshState().settings, ...(parsed.settings || {}) } };
  } catch (error) {
    console.error('Không thể đọc dữ liệu cục bộ:', error);
    return freshState();
  }
}

export function saveState(state) {
  localStorage.setItem(STATE_KEY, JSON.stringify(state));
}

function openAssetDB() {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, 1);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) db.createObjectStore(STORE_NAME);
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

export async function putAvatar(key, blob) {
  const db = await openAssetDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    tx.objectStore(STORE_NAME).put(blob, key);
    tx.oncomplete = () => { db.close(); resolve(); };
    tx.onerror = () => { db.close(); reject(tx.error); };
  });
}

export async function getAvatar(key) {
  const db = await openAssetDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readonly');
    const req = tx.objectStore(STORE_NAME).get(key);
    req.onsuccess = () => { db.close(); resolve(req.result || null); };
    req.onerror = () => { db.close(); reject(req.error); };
  });
}

export async function deleteAvatar(key) {
  if (!key) return;
  const db = await openAssetDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    tx.objectStore(STORE_NAME).delete(key);
    tx.oncomplete = () => { db.close(); resolve(); };
    tx.onerror = () => { db.close(); reject(tx.error); };
  });
}

export async function exportBackup(state) {
  const backup = { ...state, settings: { ...state.settings, geminiToken: '' }, exportedAt: new Date().toISOString(), avatars: {} };
  for (const cls of state.classes) {
    for (const student of cls.students || []) {
      if (!student.avatarKey) continue;
      const blob = await getAvatar(student.avatarKey);
      if (blob) backup.avatars[student.avatarKey] = await blobToDataURL(blob);
    }
  }
  return backup;
}

export async function importBackup(data) {
  if (!data || !Array.isArray(data.classes)) throw new Error('Tệp sao lưu không đúng định dạng.');
  const { avatars = {}, exportedAt, ...stateData } = data;
  for (const [key, dataUrl] of Object.entries(avatars)) {
    await putAvatar(key, dataURLToBlob(dataUrl));
  }
  return {
    ...freshState(),
    ...stateData,
    settings: { ...freshState().settings, ...(stateData.settings || {}) }
  };
}

function blobToDataURL(blob) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });
}

function dataURLToBlob(dataUrl) {
  const [meta, data] = dataUrl.split(',');
  const mime = meta.match(/:(.*?);/)?.[1] || 'image/jpeg';
  const binary = atob(data);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return new Blob([bytes], { type: mime });
}

export function downloadBlob(blob, filename) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}

export function downloadText(text, filename, type = 'text/plain;charset=utf-8') {
  downloadBlob(new Blob(['\ufeff', text], { type }), filename);
}
