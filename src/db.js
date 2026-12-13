import { DEFAULT_ROUTE_CATEGORIES } from './data.js';
import { backupChecksum, classifyBackupRecords } from './model.js';
import { createTrashRecord, restoreTrashRecord, isTrashRecordExpired } from './trash.js';

const DB_NAME = 'plano-chao-cozinha';
const DB_VERSION = 4;
const STORE_NAMES = ['shifts', 'routes', 'tasks', 'settings', 'photos', 'trash'];
const BACKUP_STORE_NAMES = ['shifts', 'routes', 'tasks', 'settings', 'photos', 'trash'];
const BACKUP_CORE_STORES = ['shifts', 'routes', 'tasks'];
const ROUTE_CATEGORIES_ID = 'route-categories';

export function openDatabase({ onBlocked } = {}) {
  return new Promise((resolve, reject) => {
    if (!('indexedDB' in globalThis)) return reject(new Error('Este navegador não oferece armazenamento local compatível.'));
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onblocked = () => onBlocked?.();
    request.onupgradeneeded = () => {
      const db = request.result;
      for (const store of STORE_NAMES) if (!db.objectStoreNames.contains(store)) db.createObjectStore(store, { keyPath: 'id' });
    };
    request.onsuccess = () => {
      const db = request.result;
      db.onversionchange = () => db.close();
      resolve(db);
    };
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

export function saveMany(db, storeName, values) {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, 'readwrite');
    const store = tx.objectStore(storeName);
    for (const value of values) store.put(value);
    tx.oncomplete = () => resolve(values);
    tx.onerror = () => reject(tx.error || new Error('Não foi possível salvar os registros.'));
    tx.onabort = () => reject(tx.error || new Error('O salvamento foi cancelado.'));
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

export async function moveToTrash(db, storeName, id, options = {}) {
  const trashId = `trash-${globalThis.crypto?.randomUUID?.() || `${Date.now()}-${Math.random().toString(16).slice(2)}`}`;
  return new Promise((resolve, reject) => {
    const tx = db.transaction([storeName, 'trash'], 'readwrite');
    const source = tx.objectStore(storeName);
    const trash = tx.objectStore('trash');
    let moved = null;
    const request = source.get(id);
    request.onsuccess = () => {
      if (!request.result) return;
      moved = createTrashRecord(storeName, request.result, { ...options, id: trashId });
      trash.put(moved);
      source.delete(id);
    };
    tx.oncomplete = () => resolve(moved);
    tx.onerror = () => reject(tx.error || new Error('Não foi possível mover o item para a lixeira.'));
    tx.onabort = () => reject(tx.error || new Error('A ação foi cancelada.'));
  });
}

export async function restoreFromTrash(db, trashId) {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(['trash', 'tasks', 'routes', 'shifts', 'photos'], 'readwrite');
    const trash = tx.objectStore('trash');
    let result = { restored: false, reason: 'missing' };
    const entryRequest = trash.get(trashId);
    entryRequest.onsuccess = () => {
      const entry = entryRequest.result;
      if (!entry) return;
      let restored;
      try { restored = restoreTrashRecord(entry); }
      catch (error) { tx.abort(); reject(error); return; }
      const target = tx.objectStore(restored.storeName);
      const existingRequest = target.get(restored.item.id);
      existingRequest.onsuccess = () => {
        if (existingRequest.result) {
          result = { restored: false, reason: 'conflict' };
          return;
        }
        target.put(restored.item);
        trash.delete(trashId);
        result = { restored: true, item: restored.item, storeName: restored.storeName };
      };
    };
    tx.oncomplete = () => resolve(result);
    tx.onerror = () => reject(tx.error || new Error('Não foi possível restaurar o item.'));
    tx.onabort = () => reject(tx.error || new Error('A restauração foi cancelada.'));
  });
}

export async function purgeExpiredTrash(db, retentionDays, now = new Date()) {
  const entries = await getAll(db, 'trash');
  const expired = entries.filter(entry => isTrashRecordExpired(entry, retentionDays, now));
  for (const entry of expired) await deleteOne(db, 'trash', entry.id);
  return expired.length;
}

async function migrateBreadTasks(db) {
  const tasks = await getAll(db, 'tasks');
  const legacyBread = tasks.find(task => task.id === 'task-paes');
  const firstExists = tasks.some(task => task.id === 'task-paes-1');
  const secondExists = tasks.some(task => task.id === 'task-paes-2');
  if (legacyBread) {
    const oldMax = Math.max(1, Number(legacyBread.maxPerShift) || 1);
    const first = { ...legacyBread, id: 'task-paes-1', title: 'Ambientar pães 1', type: 'check', maxPerShift: 1, active: true };
    const second = { ...legacyBread, id: 'task-paes-2', title: 'Ambientar pães 2', type: 'check', maxPerShift: 1, active: true, order: (Number(legacyBread.order) || 10) + 1 };
    await saveOne(db, 'tasks', first);
    if (!secondExists) await saveOne(db, 'tasks', second);
    await deleteOne(db, 'tasks', 'task-paes');
    const shifts = await getAll(db, 'shifts');
    for (const shift of shifts) {
      const progress = shift.taskProgress || {};
      const legacy = progress['task-paes'];
      const count = Math.max(0, Number(legacy?.count) || 0);
      const nextProgress = { ...progress };
      delete nextProgress['task-paes'];
      if (count > 0) nextProgress['task-paes-1'] = { ...legacy, count: 1 };
      if (oldMax > 1 && count > 1 && !nextProgress['task-paes-2']) nextProgress['task-paes-2'] = { count: 1, updatedAt: legacy.updatedAt || shift.updatedAt || shift.createdAt };
      if (legacy) await saveOne(db, 'shifts', { ...shift, taskProgress: nextProgress });
    }
  } else if (firstExists && !secondExists) {
    const bread = tasks.find(task => task.id === 'task-paes-1');
    await saveOne(db, 'tasks', { ...bread, id: 'task-paes-2', title: 'Ambientar pães 2', type: 'check', maxPerShift: 1, active: true, order: (Number(bread.order) || 10) + 1 });
  }
}

async function migrateDefaultRouteLabels(db, routes) {
  for (const seed of routes) {
    if (!String(seed.name || '').startsWith('Quadro de Validade')) continue;
    const oldName = seed.name.replace(/^Quadro de Validade/, 'Tabela de validade');
    const saved = await getOne(db, 'routes', seed.id);
    if (saved?.name === oldName) await saveOne(db, 'routes', { ...saved, name: seed.name });
  }
}

export async function seedIfEmpty(db, routes, tasks) {
  const savedRoutes = await getAll(db, 'routes');
  const savedTasks = await getAll(db, 'tasks');
  if (savedRoutes.length === 0) for (const item of routes) await saveOne(db, 'routes', { ...item, editable: true, createdAt: new Date().toISOString() });
  if (savedTasks.length === 0) for (const item of tasks) await saveOne(db, 'tasks', { ...item, editable: true, createdAt: new Date().toISOString() });
  await migrateDefaultRouteLabels(db, routes);
  await migrateBreadTasks(db);
  const categories = await getOne(db, 'settings', ROUTE_CATEGORIES_ID);
  if (!categories) await saveOne(db, 'settings', { id: ROUTE_CATEGORIES_ID, value: [...DEFAULT_ROUTE_CATEGORIES] });
}

export async function exportBackup(db) {
  const data = {};
  for (const name of BACKUP_STORE_NAMES) {
    const records = await getAll(db, name);
    data[name] = name === 'photos'
      ? await Promise.all(records.map(async record => ({ ...record, blob: await blobToDataUrl(record.blob) })))
      : name === 'trash' ? await Promise.all(records.map(serializeTrashRecord)) : records;
  }
  return { app: DB_NAME, schemaVersion: DB_VERSION, exportedAt: new Date().toISOString(), checksum: backupChecksum(data), data };
}

function blobToDataUrl(blob) {
  if (!(blob instanceof Blob)) return blob ?? null;
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(reader.error || new Error('Não foi possível ler uma foto para o backup.'));
    reader.readAsDataURL(blob);
  });
}

function dataUrlToBlob(value, type = 'image/jpeg') {
  if (typeof value !== 'string' || !value.startsWith('data:')) return value;
  const [header, encoded] = value.split(',', 2);
  const bytes = Uint8Array.from(atob(encoded), character => character.charCodeAt(0));
  const contentType = header.match(/^data:([^;]+)/)?.[1] || type;
  return new Blob([bytes], { type: contentType });
}

async function serializeTrashRecord(record) {
  if (record?.storeName !== 'photos' || !record.item) return record;
  return { ...record, item: { ...record.item, blob: await blobToDataUrl(record.item.blob) } };
}

function deserializeTrashRecord(record) {
  if (record?.storeName !== 'photos' || !record.item) return record;
  return { ...record, item: { ...record.item, blob: dataUrlToBlob(record.item.blob, record.item.type) } };
}

export function parseBackup(text) {
  let parsed;
  try { parsed = JSON.parse(text); } catch { throw new Error('O arquivo não parece ser um backup JSON válido.'); }
  if (parsed?.app !== DB_NAME || ![1, 2, 3, 4].includes(parsed.schemaVersion) || !parsed.data) throw new Error('Este backup não pertence a uma versão compatível do Plano de Chão.');
  for (const name of BACKUP_CORE_STORES) if (!Array.isArray(parsed.data[name])) throw new Error(`Backup incompleto: lista ${name} ausente.`);
  if (parsed.schemaVersion === 2 && !Array.isArray(parsed.data.settings)) throw new Error('Backup incompleto: lista settings ausente.');
  if (parsed.schemaVersion === 4 && !Array.isArray(parsed.data.trash)) throw new Error('Backup incompleto: lista trash ausente.');
  if (parsed.checksum && parsed.checksum !== backupChecksum(parsed.data)) throw new Error('O backup está incompleto ou foi alterado. Gere uma nova cópia e tente novamente.');
  if (!Array.isArray(parsed.data.settings)) parsed.data.settings = [];
  if (!Array.isArray(parsed.data.photos)) parsed.data.photos = [];
  if (!Array.isArray(parsed.data.trash)) parsed.data.trash = [];
  return parsed;
}

export async function previewBackup(db, text) {
  const backup = parseBackup(text);
  const current = {};
  for (const name of BACKUP_STORE_NAMES) current[name] = await getAll(db, name);
  current.photos = await Promise.all(current.photos.map(async record => ({ ...record, blob: await blobToDataUrl(record.blob) })));
  current.trash = await Promise.all(current.trash.map(serializeTrashRecord));
  return classifyBackupRecords(backup.data, current);
}

export async function importBackup(db, text) {
  const backup = parseBackup(text);
  const counts = { shifts: 0, routes: 0, tasks: 0, settings: 0, photos: 0, trash: 0, skipped: 0, conflicts: 0 };
  for (const name of BACKUP_STORE_NAMES) {
    for (const item of backup.data[name] || []) {
      if (!item || typeof item.id !== 'string') continue;
      const existing = await getOne(db, name, item.id);
      if (existing) {
        counts.skipped++;
        if (JSON.stringify(existing) !== JSON.stringify(item)) counts.conflicts++;
        continue;
      }
      const value = name === 'photos' ? { ...item, blob: dataUrlToBlob(item.blob, item.type) } : name === 'trash' ? deserializeTrashRecord(item) : item;
      await saveOne(db, name, value);
      counts[name]++;
    }
  }
  await migrateBreadTasks(db);
  return counts;
}
