import test from 'node:test';
import assert from 'node:assert/strict';
import { createShiftRecord, filterRouteItems, HOUR_BLOCKS, localDateISO, normalizeRouteItem, validateBackupShape } from '../src/model.js';

test('mantém dois plantões distintos na mesma data e inicializa os novos campos de projeção', () => {
  const day = createShiftRecord({ date: '2026-12-08', type: 'day', id: 'day-1' });
  const night = createShiftRecord({ date: '2026-12-08', type: 'night', id: 'night-1' });
  assert.notEqual(day.id, night.id);
  assert.match(day.title, /Diurno/);
  assert.match(night.title, /Noturno/);
  assert.deepEqual(day.projection, { peakRange: '', gcs: '', clients: '', products: '', people: '', peakStart: '', peakEnd: '' });
  assert.deepEqual(day.routeRuns, []);
});

test('gera as 24 faixas horárias, incluindo a virada da meia-noite', () => {
  assert.equal(HOUR_BLOCKS.length, 24);
  assert.equal(HOUR_BLOCKS[0], '00 - 01');
  assert.equal(HOUR_BLOCKS[22], '22 - 23');
  assert.equal(HOUR_BLOCKS[23], '23 - 00');
});

test('converte data local em ISO sem deslocar dia por fuso UTC', () => {
  assert.equal(localDateISO(new Date(2026, 11, 8, 0, 5)), '2026-12-08');
});

test('converte áreas legadas e preserva o local detalhado de Câmara', () => {
  const normalized = normalizeRouteItem({ id: 'x', name: 'Molho cheddar', location: 'Câmara', areas: ['general'] });
  assert.deepEqual(normalized.areas, ['Rota de Validade']);
  assert.equal(normalized.locationDetail, 'Câmara');
});

test('filtra por categoria dinâmica, aceita área legada e ordena os itens', () => {
  const items = [
    { id: 'b', name: 'B', areas: ['general'], order: 20 },
    { id: 'a', name: 'A', areas: ['kitchen', 'general'], order: 10 },
    { id: 'c', name: 'C', areas: ['Cozinha'], order: 30, active: false }
  ];
  assert.deepEqual(filterRouteItems(items, 'Cozinha').map(item => item.id), ['a']);
  assert.deepEqual(filterRouteItems(items, 'Rota de Validade').map(item => item.id), ['a', 'b']);
  assert.deepEqual(filterRouteItems(items, '__all__').map(item => item.id), ['a', 'b']);
});

test('aceita backup v1 antigo e backup v2 com configurações', () => {
  assert.equal(validateBackupShape({ app: 'plano-chao-cozinha', schemaVersion: 1, data: { shifts: [], routes: [], tasks: [] } }), true);
  assert.equal(validateBackupShape({ app: 'plano-chao-cozinha', schemaVersion: 2, data: { shifts: [], routes: [], tasks: [], settings: [] } }), true);
  assert.equal(validateBackupShape({ app: 'plano-chao-cozinha', schemaVersion: 2, data: { shifts: [], routes: [], tasks: [] } }), false);
  assert.equal(validateBackupShape({ app: 'outro-app', schemaVersion: 1, data: { shifts: [], routes: [], tasks: [] } }), false);
});
