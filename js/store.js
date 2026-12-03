// Persistência local: IndexedDB (com fallback para localStorage).
const DB_NAME = 'kage';
const STORE = 'kv';
const KEY = 'state';

function openDb() {
  return new Promise((resolve, reject) => {
    if (!('indexedDB' in globalThis)) return reject(new Error('IndexedDB indisponível'));
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(STORE);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function tx(mode, fn) {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const t = db.transaction(STORE, mode);
    const r = fn(t.objectStore(STORE));
    t.oncomplete = () => resolve(r && r.result);
    t.onerror = () => reject(t.error);
  });
}

export async function loadState() {
  try {
    return (await tx('readonly', s => s.get(KEY))) || null;
  } catch (e) {
    console.warn('[kage] IndexedDB falhou, usando localStorage', e);
    const raw = localStorage.getItem(`${DB_NAME}:${KEY}`);
    return raw ? JSON.parse(raw) : null;
  }
}

export async function saveState(state) {
  try {
    await tx('readwrite', s => s.put(state, KEY));
  } catch (e) {
    console.warn('[kage] IndexedDB falhou, usando localStorage', e);
    localStorage.setItem(`${DB_NAME}:${KEY}`, JSON.stringify(state));
  }
}

export async function clearState() {
  try { await tx('readwrite', s => s.delete(KEY)); } catch { /* ignora */ }
  localStorage.removeItem(`${DB_NAME}:${KEY}`);
}

export async function requestPersistence() {
  try { if (navigator.storage && navigator.storage.persist) await navigator.storage.persist(); } catch { /* ignora */ }
}
