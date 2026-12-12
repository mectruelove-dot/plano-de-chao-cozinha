const TRASHABLE_STORES = new Set(['tasks', 'routes', 'shifts', 'photos']);

export function createTrashRecord(storeName, item, { id, deletedAt = new Date().toISOString(), action } = {}) {
  if (!TRASHABLE_STORES.has(storeName)) throw new Error('Este tipo de dado não pode ir para a lixeira.');
  if (!item || typeof item.id !== 'string' || !item.id) throw new Error('O registro precisa de um identificador para ser movido.');
  if (typeof id !== 'string' || !id) throw new Error('O item da lixeira precisa de um identificador.');
  if (action && (action !== 'archived' || storeName !== 'tasks')) throw new Error('Esta ação só pode arquivar tarefas.');
  return { id, storeName, itemId: item.id, item, deletedAt, ...(action ? { action } : {}) };
}

export function restoreTrashRecord(entry) {
  if (!entry || !TRASHABLE_STORES.has(entry.storeName) || !entry.item || entry.item.id !== entry.itemId) {
    throw new Error('Este item da lixeira não pode ser restaurado.');
  }
  return { storeName: entry.storeName, item: entry.item };
}

export function isTrashRecordExpired(entry, retentionDays, now = new Date()) {
  const days = Number(retentionDays);
  const removedAt = Date.parse(entry?.deletedAt || '');
  if (!Number.isFinite(days) || days <= 0 || !Number.isFinite(removedAt)) return false;
  return now.getTime() - removedAt >= days * 24 * 60 * 60 * 1000;
}

export function trashRecordLabel(entry) {
  const item = entry?.item || {};
  if (entry?.storeName === 'tasks') return `${entry.action === 'archived' ? 'Tarefa arquivada' : 'Tarefa'}: ${item.title || item.id}`;
  if (entry?.storeName === 'routes') return `Item de rota: ${item.name || item.id}`;
  if (entry?.storeName === 'shifts') return `Plantão: ${item.title || item.id}`;
  if (entry?.storeName === 'photos') return `Foto: ${item.name || item.id}`;
  return 'Registro removido';
}
