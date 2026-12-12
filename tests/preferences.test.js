import test from 'node:test';
import assert from 'node:assert/strict';
import { buildPreferencesExport, parsePreferencesExport } from '../src/preferences.js';

const appSettings = [
  { id: 'theme', value: 'dark' },
  { id: 'appearance', value: { textSize: 'large' } },
  { id: 'report-draft', value: { content: 'turno' } },
  { id: 'backup-status', value: { fileName: 'backup.json' } },
  { id: 'profile', value: { storeName: 'Loja opcional' } }
];

test('exporta preferências sem incluir rascunhos ou estado do backup', () => {
  const file = buildPreferencesExport(appSettings);
  assert.equal(file.app, 'plano-chao-cozinha-preferences');
  assert.deepEqual(file.preferences.map(item => item.id), ['theme', 'appearance', 'profile']);
});

test('valida arquivo de preferências e mantém seus valores', () => {
  const input = JSON.stringify(buildPreferencesExport(appSettings));
  assert.deepEqual(parsePreferencesExport(input).preferences, [appSettings[0], appSettings[1], appSettings[4]]);
});

test('rejeita arquivo malformado ou com preferência desconhecida', () => {
  assert.throws(() => parsePreferencesExport('{'), /JSON válido/);
  assert.throws(() => parsePreferencesExport(JSON.stringify({ app: 'plano-chao-cozinha-preferences', schemaVersion: 1, preferences: [{ id: 'tasks', value: [] }] })), /preferência não permitida/);
});
