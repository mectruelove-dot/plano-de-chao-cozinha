import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const app = fs.readFileSync(new URL('../src/app.js', import.meta.url), 'utf8');

test('galeria compacta mostra miniatura, nome, horário e estado da foto', () => {
  assert.match(app, /class="photo-thumbnail"/);
  assert.match(app, /photo\.createdAt/);
  assert.match(app, /queuedPhotoStatusLabel\(photo\.status/);
  assert.match(app, /Salva neste aparelho · Pronta para compartilhar/);
});

test('remover foto pede confirmação e cancelar mantém o arquivo local', () => {
  assert.match(app, /confirm\(`Remover a foto/);
  assert.match(app, /if \(!photo \|\| !confirm/);
  assert.match(app, /return;\s*await removeQueuedPhoto\(/);
});

test('falha ao registrar compartilhamento mantém fotos na fila local', () => {
  assert.match(app, /async function markPhotosShared\(/);
  assert.match(app, /if \(!await markPhotosShared\(/);
  assert.match(app, /saveMany\(db, 'photos'/);
  assert.doesNotMatch(app, /saveOne\(db, 'photos',[\s\S]{0,260}?\.catch\(\(\) => \{\}\)/);
  const stateUpdater = app.match(/async function updatePhotoAttemptState\([\s\S]*?\n\}/)?.[0] || '';
  const failurePath = stateUpdater.match(/catch \{([\s\S]*?)\n  \}/)?.[1] || '';
  assert.doesNotMatch(failurePath, /photos\.forEach\(photo => \{ photo\.status = status; \}\)/);
});

test('cancelamento e falha ficam visíveis sem remover a foto da fila', () => {
  assert.match(app, /updatePhotoAttemptState\(/);
  assert.match(app, /result\.cancelled \? 'cancelled' : 'failed'/);
  assert.match(app, /Compartilhamento cancelado/);
  assert.match(app, /Salva neste aparelho · Falhou; tente novamente/);
});
