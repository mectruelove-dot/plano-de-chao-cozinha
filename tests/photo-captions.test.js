import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizePhotoCaptionTemplates, resolvePhotoCaption } from '../src/model.js';

test('usa a mensagem padrão quando não existe substituição para o contexto', () => {
  assert.equal(resolvePhotoCaption('task:checklist-day', 'Tarefa Check-list Diurno✅', {}), 'Tarefa Check-list Diurno✅');
});

test('usa a mensagem salva para o contexto específico', () => {
  assert.equal(resolvePhotoCaption('task:checklist-day', 'Tarefa Check-list Diurno✅', {
    'task:checklist-day': 'Check-list Diurno concluído ✅'
  }), 'Check-list Diurno concluído ✅');
});

test('preserva mensagem personalizada vazia para compartilhar somente as fotos', () => {
  assert.equal(resolvePhotoCaption('task:checklist-day', 'Tarefa Check-list Diurno✅', {
    'task:checklist-day': ''
  }), '');
});

test('normaliza mapa inválido sem descartar mensagens de texto válidas', () => {
  assert.deepEqual(normalizePhotoCaptionTemplates({
    'task:day': 'Concluído ✅',
    'route:kitchen': 42,
    'launch:waste': null
  }), { 'task:day': 'Concluído ✅' });
  assert.deepEqual(normalizePhotoCaptionTemplates(null), {});
  assert.deepEqual(normalizePhotoCaptionTemplates(['não é mapa']), {});
});

test('preserva acentos, emojis, espaços e caracteres que também aparecem em HTML', () => {
  const caption = 'Revisão da cozinha <OK> & balcão ✅';
  const templates = normalizePhotoCaptionTemplates({ 'route:Cozinha': caption });
  assert.equal(resolvePhotoCaption('route:Cozinha', 'Rota Cozinha✅', templates), caption);
});
