import test from 'node:test';
import assert from 'node:assert/strict';
import { createShiftRecord, filterRouteItems, localDateISO, validateBackupShape } from '../src/model.js';

test('mantém dois plantões distintos na mesma data sem sobrescrita', () => {
  const day = createShiftRecord({ date: '2026-12-08', type: 'day', id: 'day-1' });
  const night = createShiftRecord({ date: '2026-12-08', type: 'night', id: 'night-1' });
  assert.notEqual(day.id, night.id);
  assert.match(day.title, /Diurno/);
  assert.match(night.title, /Noturno/);
  assert.deepEqual(day.projection, { peakStart: '', peakEnd: '', clients: '', products: '' });
});

test('converte data local em ISO sem deslocar dia por fuso UTC', () => {
  assert.equal(localDateISO(new Date(2026, 11, 8, 0, 5)), '2026-12-08');
});

test('filtra rota por área e mantém ordenação configurada', () => {
  const items = [
    { id: 'b', name: 'B', areas: ['general'], order: 20 },
    { id: 'a', name: 'A', areas: ['kitchen', 'general'], order: 10 },
    { id: 'c', name: 'C', areas: ['kitchen'], order: 30, active: false }
  ];
  assert.deepEqual(filterRouteItems(items, 'kitchen').map(item => item.id), ['a']);
  assert.deepEqual(filterRouteItems(items, 'general').map(item => item.id), ['a', 'b']);
});

test('aceita apenas backup com o schema esperado', () => {
  assert.equal(validateBackupShape({ app: 'plano-chao-cozinha', schemaVersion: 1, data: { shifts: [], routes: [], tasks: [] } }), true);
  assert.equal(validateBackupShape({ app: 'outro-app', schemaVersion: 1, data: { shifts: [], routes: [], tasks: [] } }), false);
});
