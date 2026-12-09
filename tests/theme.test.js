import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizeTheme, nextTheme, themeLabel } from '../src/theme.js';

test('normaliza apenas os temas suportados e usa sistema como padrão', () => {
  assert.equal(normalizeTheme('light'), 'light');
  assert.equal(normalizeTheme('dark'), 'dark');
  assert.equal(normalizeTheme('system'), 'system');
  assert.equal(normalizeTheme('qualquer-coisa'), 'system');
  assert.equal(normalizeTheme(null), 'system');
});

test('alterna entre sistema, claro e escuro em ciclo previsível', () => {
  assert.equal(nextTheme('system'), 'light');
  assert.equal(nextTheme('light'), 'dark');
  assert.equal(nextTheme('dark'), 'system');
});

test('fornece rótulos curtos para o controle de tema', () => {
  assert.equal(themeLabel('system'), 'Sistema');
  assert.equal(themeLabel('light'), 'Claro');
  assert.equal(themeLabel('dark'), 'Escuro');
});
