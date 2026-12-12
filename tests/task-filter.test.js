import test from 'node:test';
import assert from 'node:assert/strict';
import { filterTasksByStatus } from '../src/model.js';

const tasks = [{ id: 'a' }, { id: 'b' }, { id: 'c' }];
const progress = { b: { count: 1 } };

test('filtro de tarefas mantém todas ou separa pendentes e concluídas', () => {
  assert.deepEqual(filterTasksByStatus(tasks, 'all', progress).map(task => task.id), ['a', 'b', 'c']);
  assert.deepEqual(filterTasksByStatus(tasks, 'pending', progress).map(task => task.id), ['a', 'c']);
  assert.deepEqual(filterTasksByStatus(tasks, 'completed', progress).map(task => task.id), ['b']);
});
