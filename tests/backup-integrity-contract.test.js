import test from 'node:test';
import assert from 'node:assert/strict';
import { parseBackup } from '../src/db.js';
import { backupChecksum } from '../src/model.js';

const data = { shifts: [], routes: [], tasks: [], settings: [], photos: [] };

test('parser aceita backup novo com checksum correto', () => {
  const backup = { app: 'plano-chao-cozinha', schemaVersion: 3, exportedAt: '2026-12-12T00:00:00.000Z', data, checksum: backupChecksum(data) };
  assert.equal(parseBackup(JSON.stringify(backup)).checksum, backup.checksum);
});

test('parser rejeita backup cujo conteúdo mudou depois do checksum', () => {
  const backup = { app: 'plano-chao-cozinha', schemaVersion: 3, data, checksum: backupChecksum(data) };
  backup.data.shifts.push({ id: 's1' });
  assert.throws(() => parseBackup(JSON.stringify(backup)), /incompleto ou foi alterado/);
});
