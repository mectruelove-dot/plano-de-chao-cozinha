import test from 'node:test';
import assert from 'node:assert/strict';
import { moveToTrash, parseBackup, restoreFromTrash } from '../src/db.js';
import { backupChecksum, classifyBackupRecords } from '../src/model.js';
import { createTrashRecord, restoreTrashRecord, isTrashRecordExpired, trashRecordLabel } from '../src/trash.js';

class MemoryDatabase {
  constructor(initial = {}) {
    this.stores = new Map(Object.entries(initial).map(([name, records]) => [name, new Map(records.map(record => [record.id, record]))]));
  }

  transaction(storeNames) {
    const names = Array.isArray(storeNames) ? storeNames : [storeNames];
    let pending = 0;
    let finished = false;
    const tx = {
      error: null,
      objectStore: name => {
        if (!names.includes(name)) throw new Error(`Store fora da transação: ${name}`);
        const records = this.stores.get(name) || new Map();
        this.stores.set(name, records);
        const enqueue = action => {
          pending += 1;
          queueMicrotask(() => {
            action();
            pending -= 1;
            settle();
          });
        };
        return {
          get: id => {
            const request = {};
            pending += 1;
            queueMicrotask(() => {
              request.result = records.get(id);
              request.onsuccess?.();
              pending -= 1;
              settle();
            });
            return request;
          },
          put: value => enqueue(() => records.set(value.id, structuredClone(value))),
          delete: id => enqueue(() => records.delete(id)),
          getAll: () => {
            const request = {};
            pending += 1;
            queueMicrotask(() => {
              request.result = [...records.values()];
              request.onsuccess?.();
              pending -= 1;
              settle();
            });
            return request;
          }
        };
      }
    };
    const settle = () => queueMicrotask(() => {
      if (!finished && pending === 0) { finished = true; tx.oncomplete?.(); }
    });
    return tx;
  }
}

test('lixeira guarda o registro original, sua origem e a data da remoção', () => {
  const original = { id: 'task-1', title: 'Limpar bancada', note: 'Ao fim do turno' };
  const entry = createTrashRecord('tasks', original, { id: 'trash-1', deletedAt: '2026-12-12T00:00:00.000Z' });
  assert.deepEqual(entry, {
    id: 'trash-1', storeName: 'tasks', itemId: 'task-1',
    item: original, deletedAt: '2026-12-12T00:00:00.000Z'
  });
});

test('restaurar recupera o mesmo registro sem perder campos', () => {
  const original = { id: 'photo-1', blob: 'conteudo', status: 'shared', extra: { safe: true } };
  const entry = createTrashRecord('photos', original, { id: 'trash-2', deletedAt: '2026-12-12T00:00:00.000Z' });
  assert.deepEqual(restoreTrashRecord(entry), { storeName: 'photos', item: original });
});

test('a lixeira só aceita registros de tarefas, rotas, plantões e fotos', () => {
  assert.throws(() => createTrashRecord('settings', { id: 'x' }), /não pode ir para a lixeira/i);
  assert.throws(() => createTrashRecord('tasks', { title: 'Sem id' }), /identificador/i);
});

test('a exclusão definitiva só vence após o período configurado', () => {
  const entry = createTrashRecord('tasks', { id: 'task-2' }, { id: 'trash-3', deletedAt: '2026-12-01T00:00:00.000Z' });
  assert.equal(isTrashRecordExpired(entry, 30, new Date('2026-12-30T00:00:00.000Z')), false);
  assert.equal(isTrashRecordExpired(entry, 30, new Date('2027-01-01T00:00:00.000Z')), true);
  assert.equal(isTrashRecordExpired(entry, 0, new Date('2027-01-01T00:00:00.000Z')), false);
});

test('backup v4 inclui lixeira e verifica checksum sem descartar seus registros', () => {
  const data = { shifts: [], routes: [], tasks: [], settings: [], photos: [], trash: [{ id: 'trash-1', storeName: 'tasks', itemId: 't1', item: { id: 't1' } }] };
  const backup = { app: 'plano-chao-cozinha', schemaVersion: 4, data, checksum: backupChecksum(data) };
  assert.deepEqual(parseBackup(JSON.stringify(backup)).data.trash, data.trash);
  assert.throws(() => parseBackup(JSON.stringify({ ...backup, data: { ...data, trash: undefined } })), /lista trash ausente/);
});

test('backup antigo continua válido e recebe lista de lixeira vazia', () => {
  const data = { shifts: [], routes: [], tasks: [], settings: [], photos: [] };
  const parsed = parseBackup(JSON.stringify({ app: 'plano-chao-cozinha', schemaVersion: 3, data }));
  assert.deepEqual(parsed.data.trash, []);
});

test('prévia conta itens da lixeira sem misturá-los com tarefas ativas', () => {
  const preview = classifyBackupRecords({ trash: [{ id: 'trash-1' }] }, { trash: [] });
  assert.deepEqual(preview.trash, { new: 1, same: 0, conflicts: 0 });
  assert.equal(preview.total.new, 1);
});

test('mover para a lixeira e restaurar preserva o registro original', async () => {
  const original = { id: 'task-3', title: 'Limpar mesa', note: 'Área toda' };
  const db = new MemoryDatabase({ tasks: [original] });
  const entry = await moveToTrash(db, 'tasks', original.id);
  assert.equal(db.stores.get('tasks').has(original.id), false);
  assert.deepEqual(db.stores.get('trash').get(entry.id), entry);
  const restored = await restoreFromTrash(db, entry.id);
  assert.equal(restored.restored, true);
  assert.deepEqual(db.stores.get('tasks').get(original.id), original);
  assert.equal(db.stores.get('trash').has(entry.id), false);
});

test('arquivar tarefa mostra estado de arquivo e permite restaurá-la', async () => {
  const original = { id: 'task-archived', title: 'Conferir freezer', active: true };
  const db = new MemoryDatabase({ tasks: [original] });
  const entry = await moveToTrash(db, 'tasks', original.id, { action: 'archived' });
  assert.equal(entry.action, 'archived');
  assert.equal(trashRecordLabel(entry), 'Tarefa arquivada: Conferir freezer');
  assert.equal(db.stores.get('tasks').has(original.id), false);
  const restored = await restoreFromTrash(db, entry.id);
  assert.equal(restored.restored, true);
  assert.deepEqual(db.stores.get('tasks').get(original.id), original);
});

test('restaurar não sobrescreve registro ativo com o mesmo identificador', async () => {
  const original = { id: 'route-1', name: 'Bancada' };
  const newer = { id: 'route-1', name: 'Bancada atualizada' };
  const entry = createTrashRecord('routes', original, { id: 'trash-route-1', deletedAt: '2026-12-12T00:00:00.000Z' });
  const db = new MemoryDatabase({ routes: [newer], trash: [entry] });
  const restored = await restoreFromTrash(db, entry.id);
  assert.deepEqual(restored, { restored: false, reason: 'conflict' });
  assert.deepEqual(db.stores.get('routes').get(original.id), newer);
  assert.equal(db.stores.get('trash').has(entry.id), true);
});
