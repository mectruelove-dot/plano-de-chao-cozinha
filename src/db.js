const DB_NAME = 'plano-chao-cozinha';
const DB_VERSION = 1;
const STORE_NAMES = ['shifts', 'routes', 'tasks'];

export function openDatabase() {
  return new Promise((resolve, reject) => {
    if (!('indexedDB' in globalThis)) return reject(new Error('Este navegador não oferece armazenamento local compatível.'));
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      for (const store of STORE_NAMES) if (!db.objectStoreNames.contains(store)) db.createObjectStore(store, { keyPath: 'id' });
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error || new Error('Não foi possível abrir o armazenamento local.'));
  });
}

export function getAll(db, storeName) {
  return new Promise((resolve, reject) => {
    const request = db.transaction(storeName, 'readonly').objectStore(storeName).getAll();
    request.onsuccess = () => resolve(request.result || []);
    request.onerror = () => reject(request.error);
  });
}

export function getOne(db, storeName, id) {
  return new Promise((resolve, reject) => {
    const request = db.transaction(storeName, 'readonly').objectStore(storeName).get(id);
    request.onsuccess = () => resolve(request.result || null);
    request.onerror = () => reject(request.error);
  });
}

export function saveOne(db, storeName, value) {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, 'readwrite');
    tx.objectStore(storeName).put(value);
    tx.oncomplete = () => resolve(value);
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error || new Error('Gravação cancelada.'));
  });
}

export function deleteOne(db, storeName, id) {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, 'readwrite');
    tx.objectStore(storeName).delete(id);
    tx.oncomplete = resolve;
    tx.onerror = () => reject(tx.error);
  });
}

export async function seedIfEmpty(db, routes, tasks) {
  const [savedRoutes, savedTasks] = await Promise.all([getAll(db, 'routes'), getAll(db, 'tasks')]);
  if (savedRoutes.length === 0) for (const item of routes) await saveOne(db, 'routes', { ...item, editable: true, createdAt: new Date().toISOString() });
  if (savedTasks.length === 0) for (const item of tasks) await saveOne(db, 'tasks', { ...item, editable: true, createdAt: new Date().toISOString() });
}

export async function exportBackup(db) {
  const data = {};
  for (const name of STORE_NAMES) data[name] = await getAll(db, name);
  return { app: DB_NAME, schemaVersion: DB_VERSION, exportedAt: new Date().toISOString(), data };
}

export function parseBackup(text) {
  let parsed;
  try { parsed = JSON.parse(text); } catch { throw new Error('O arquivo não parece ser um backup JSON válido.'); }
  if (parsed?.app !== DB_NAME || parsed?.schemaVersion !== DB_VERSION || !parsed.data) throw new Error('Este backup não pertence a esta versão do Plano de Chão.');
  for (const name of STORE_NAMES) if (!Array.isArray(parsed.data[name])) throw new Error(`Backup incompleto: lista ${name} ausente.`);
  return parsed;
}

export async function importBackup(db, text) {
  const backup = parseBackup(text);
  const counts = { shifts: 0, routes: 0, tasks: 0 };
  for (const name of STORE_NAMES) {
    for (const item of backup.data[name]) {
      if (!item || typeof item.id !== 'string') continue;
      await saveOne(db, name, item);
      counts[name]++;
    }
  }
  return counts;
}
