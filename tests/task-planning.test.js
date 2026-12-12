import test from 'node:test';
import assert from 'node:assert/strict';
import { filterTasksByDate, filterTasksWithPendingPhoto, normalizeTaskPlanning } from '../src/model.js';

test('tarefas antigas recebem padrões simples sem perder os dados existentes', () => {
  assert.deepEqual(normalizeTaskPlanning({ id: 'legacy', title: 'Limpar chapa', note: 'Fora do pico' }), {
    priority: 'normal', plannedDate: '', plannedTime: '', repeat: 'none', repeatDays: []
  });
});

test('planejamento opcional mantém prioridade, data, hora e dias escolhidos válidos', () => {
  assert.deepEqual(normalizeTaskPlanning({
    priority: 'high', plannedDate: '2026-12-14', plannedTime: '08:30', repeat: 'custom', repeatDays: [1, 3, 1, 9]
  }), {
    priority: 'high', plannedDate: '2026-12-14', plannedTime: '08:30', repeat: 'custom', repeatDays: [1, 3]
  });
});

test('valores de planejamento inválidos voltam a padrões sem alterar os campos antigos', () => {
  const task = { id: 'legacy', title: 'Conferir', priority: 'critical', plannedDate: '2026-99-48', plannedTime: '25:61', repeat: 'yearly', repeatDays: ['segunda'] };
  assert.deepEqual(normalizeTaskPlanning(task), {
    priority: 'normal', plannedDate: '', plannedTime: '', repeat: 'none', repeatDays: []
  });
  assert.equal(task.title, 'Conferir');
});

test('filtros de data usam o dia local e a próxima semana de segunda a domingo', () => {
  const tasks = [
    { id: 'today', plannedDate: '2026-12-12' },
    { id: 'tomorrow', plannedDate: '2026-12-13' },
    { id: 'next-week-start', plannedDate: '2026-12-14' },
    { id: 'next-week-end', plannedDate: '2026-12-20' },
    { id: 'later', plannedDate: '2026-12-21' },
    { id: 'undated' }
  ];
  assert.deepEqual(filterTasksByDate(tasks, 'today', '2026-12-12').map(task => task.id), ['today']);
  assert.deepEqual(filterTasksByDate(tasks, 'tomorrow', '2026-12-12').map(task => task.id), ['tomorrow']);
  assert.deepEqual(filterTasksByDate(tasks, 'next-week', '2026-12-12').map(task => task.id), ['next-week-start', 'next-week-end']);
  assert.deepEqual(filterTasksByDate(tasks, 'all', '2026-12-12'), tasks);
});

test('filtro de fotos pendentes considera apenas IDs de tarefas com evidência na fila', () => {
  const tasks = [{ id: 'a' }, { id: 'b' }, { id: 'c' }];
  assert.deepEqual(filterTasksWithPendingPhoto(tasks, new Set(['b'])), [{ id: 'b' }]);
  assert.deepEqual(filterTasksWithPendingPhoto(tasks, new Set()), []);
});
