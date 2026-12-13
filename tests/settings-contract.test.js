import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const html = fs.readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const app = fs.readFileSync(new URL('../src/app.js', import.meta.url), 'utf8');
const css = fs.readFileSync(new URL('../styles.css', import.meta.url), 'utf8');
const sw = fs.readFileSync(new URL('../sw.js', import.meta.url), 'utf8');
const settingsView = app.match(/async function renderSettings\(\) \{([\s\S]*?)\n\}/)?.[1] || '';

test('Configurações pode ser aberta pelo menu Mais', () => {
  assert.match(html, /id="topMenu"[\s\S]*data-view="settings"[^>]*>Configurações/);
  assert.match(app, /currentView === 'settings'\) renderSettings\(\)/);
});

test('Configurações permite escolher tema e acessar backup sem apagar dados', () => {
  assert.match(settingsView, /id="settingsTheme"/);
  assert.match(settingsView, /\['system', 'Sistema'\].*\['light', 'Claro'\].*\['dark', 'Escuro'\]/);
  assert.match(settingsView, /saveOne\(db, 'settings', \{ id: 'theme', value: themePreference \}\)/);
  assert.match(settingsView, /data-view="history"/);
  assert.match(settingsView, /dados ficam salvos neste aparelho/i);
});

test('Configurações não mostra ação manual de atualização e o service worker atualiza sozinho', () => {
  assert.doesNotMatch(settingsView, /Atualização do app|checkForUpdate/);
  assert.match(settingsView, /APP_VERSION/);
  assert.match(sw, /self\.skipWaiting\(\)/);
});

test('preferências visuais são salvas separadas dos dados do plantão', () => {
  assert.match(settingsView, /id="settingsTextSize"/);
  assert.match(settingsView, /id="settingsDensity"/);
  assert.match(settingsView, /id="settingsReducedMotion"/);
  assert.match(app, /id: 'appearance'/);
});

test('Configurações oferece perfil opcional e backup separado de preferências', () => {
  assert.match(settingsView, /id="settingsProfileRole"/);
  assert.match(settingsView, /id="settingsStoreName"/);
  assert.match(settingsView, /id="exportPreferences"/);
  assert.match(settingsView, /id="importPreferences"/);
  assert.match(app, /buildPreferencesExport/);
  assert.match(app, /parsePreferencesExport/);
  assert.match(settingsView, /Dados do plantão e fotos não serão alterados/);
});

test('restaurar padrões altera só preferências e pede confirmação', () => {
  assert.match(settingsView, /id="restorePreferencesDefaults"/);
  assert.match(settingsView, /restorePreferencesDefaults/);
  assert.match(app, /Preferências padrão restauradas/);
  assert.match(app, /Dados do plantão e fotos não serão alterados/);
});

test('prévia de aparência mostra texto e botões com foco de teclado visível', () => {
  assert.match(settingsView, /class="appearance-preview"/);
  assert.match(css, /:focus-visible/);
  assert.match(css, /\.appearance-preview/);
});
