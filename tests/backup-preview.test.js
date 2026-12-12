import test from 'node:test';
import assert from 'node:assert/strict';
import { backupChecksum, classifyBackupRecords } from '../src/model.js';

test('checksum é repetível e muda quando o conteúdo muda', () => {
  const data = { shifts: [{ id: 's1', title: 'Diurno' }], photos: [] };
  assert.equal(backupChecksum(data), backupChecksum(data));
  assert.notEqual(backupChecksum(data), backupChecksum({ ...data, shifts: [{ id: 's1', title: 'Noturno' }] }));
  assert.match(backupChecksum(data), /^fnv1a32:[0-9a-f]{8}$/);
});

test('prévia separa registros novos, iguais e conflitantes sem substituir nada', () => {
  const preview = classifyBackupRecords(
    { shifts: [{ id: 'new' }, { id: 'same', title: 'A' }, { id: 'conflict', title: 'Backup' }] },
    { shifts: [{ id: 'same', title: 'A' }, { id: 'conflict', title: 'Local' }] }
  );
  assert.deepEqual(preview.shifts, { new: 1, same: 1, conflicts: 1 });
  assert.equal(preview.total.new, 1);
  assert.equal(preview.total.same, 1);
  assert.equal(preview.total.conflicts, 1);
});

test('prévia não conta duas vezes como novo o mesmo identificador no arquivo', () => {
  const preview = classifyBackupRecords(
    { shifts: [{ id: 'same', title: 'A' }, { id: 'same', title: 'A' }] },
    { shifts: [] }
  );
  assert.deepEqual(preview.shifts, { new: 1, same: 1, conflicts: 0 });
});
