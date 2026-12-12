import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const css = fs.readFileSync(new URL('../styles.css', import.meta.url), 'utf8');
const app = fs.readFileSync(new URL('../src/app.js', import.meta.url), 'utf8');
const html = fs.readFileSync(new URL('../index.html', import.meta.url), 'utf8');

test('projeção usa duas colunas em larguras móveis até 390px', () => {
  const mobileBlock = css.match(/@media \(max-width: 390px\) \{([\s\S]*?)\n\}/g)?.at(-1) || '';
  assert.match(mobileBlock, /\.projection-area-form\s*\{[^}]*grid-template-columns:\s*repeat\(2,\s*minmax\(0,\s*1fr\)\)/);
  assert.doesNotMatch(mobileBlock, /grid-template-columns:\s*minmax\(68px,\s*1fr\)\s+72px\s+45px\s+52px\s+58px/);
});

test('service worker usa namespace de cache v16 ou superior', () => {
  const sw = fs.readFileSync(new URL('../sw.js', import.meta.url), 'utf8');
  const version = Number(sw.match(/CACHE_NAME\s*=\s*'plano-chao-v(\d+)/)?.[1] || 0);
  assert.ok(version >= 16, `cache antigo detectado: v${version}`);
});

test('service worker não pula a confirmação e só aguarda comando explícito', () => {
  const sw = fs.readFileSync(new URL('../sw.js', import.meta.url), 'utf8');
  const install = sw.match(/self\.addEventListener\('install',[\s\S]*?\n\}\);/)?.[0] || '';
  assert.doesNotMatch(install, /skipWaiting/);
  assert.match(sw, /event\.data\?\.type === 'SKIP_WAITING'\) self\.skipWaiting\(\)/);
  assert.match(sw, /key\.startsWith\('plano-chao-'/);
});

test('lixeira tem acesso visível, ações de restauração e botão Desfazer clicável', () => {
  assert.match(html, /data-view="trash">Lixeira/);
  assert.match(app, /data-trash-restore=/);
  assert.match(app, /data-trash-delete=/);
  assert.match(app, /function showUndoToast\(/);
  assert.match(css, /\.toast\.show\s*\{[^}]*pointer-events:\s*auto/);
});

test('tarefas oferecem Arquivar e o rótulo da lixeira diferencia itens arquivados', () => {
  assert.match(app, /data-task-archive=/);
  assert.match(app, /moveToTrash\(db, 'tasks', id, \{ action: 'archived' \}\)/);
  assert.match(app, /Tarefa arquivada/);
  assert.doesNotMatch(app, /data-task-delete=/);
});

test('tela de tarefas expõe campos opcionais de planejamento ao criar e editar', () => {
  assert.match(app, /function taskPlanningFieldsMarkup\(/);
  for (const field of ['priority', 'plannedDate', 'plannedTime', 'repeat', 'repeatDays']) {
    assert.match(app, new RegExp(`name="${field}"`));
  }
  assert.match(app, /const planning = normalizeTaskPlanning\(\{ priority: form\.get\('priority'\)/);
  assert.match(app, /\.\.\.normalizeTaskPlanning\(\{ priority: row\.querySelector/);
  assert.match(app, /taskPlanningSummaryMarkup\(task\)/);
});

test('tela de tarefas oferece os filtros rápidos de data e foto pendente', () => {
  assert.match(app, /\['all','Todas as datas'\],\['today','Hoje'\],\['tomorrow','Amanhã'\],\['next-week','Próxima semana'\]/);
  assert.match(app, /data-task-date="\$\{value\}"/);
  assert.match(app, /data-task-photo-filter/);
  assert.match(app, /filterTasksByDate\(statusTasks, taskDateFilter/);
  assert.match(app, /filterTasksWithPendingPhoto\(dateTasks, pendingPhotoTaskIds\)/);
});

test('rotas mostram progresso, histórico de rodadas e conclusão manual', () => {
  assert.match(app, /data-route-run-select/);
  assert.match(app, /data-start-route-run/);
  assert.match(app, /data-complete-route-run/);
  assert.match(app, /routeRunSelection/);
  assert.match(app, /completedAt/);
  assert.match(app, /route-run-progress/);
  assert.match(app, /data-route-note/);
  assert.match(app, /data-copy-route-summary/);
  assert.match(app, /Resumo desta rodada/);
});

test('rodada concluída pode ser reaberta manualmente', () => {
  assert.match(app, /data-reopen-route-run/);
  assert.match(app, /delete reopened\.completedAt/);
});

test('service worker guarda o módulo novo e identifica esta atualização', () => {
  const sw = fs.readFileSync(new URL('../sw.js', import.meta.url), 'utf8');
  assert.match(sw, /src\/preferences\.js/);
  assert.match(sw, /CACHE_NAME\s*=\s*'plano-chao-v22-/);
  assert.match(app, /APP_VERSION = '21'/);
});

test('painel do plantão mostra estado de conexão e cópia externa do backup', () => {
  assert.match(app, /class="card shift-status"/);
  assert.match(app, /getBackupStatus\(\)/);
  assert.match(app, /navigator\.onLine \? 'Online' : 'Offline'/);
  assert.match(app, /data-view="history"/);
});

test('status de backup registra e exibe o tamanho do arquivo', () => {
  assert.match(app, /fileSize: blob\.size/);
  assert.match(app, /backupSizeLabel\(status\?\.fileSize\)/);
});


test('service worker lê cada recurso somente do cache da versão ativa', () => {
  const sw = fs.readFileSync(new URL('../sw.js', import.meta.url), 'utf8');
  const navigationFallback = sw.match(/async function networkFirst\(request\) \{([\s\S]*?)\n\}/)?.[1] || '';
  assert.match(navigationFallback, /cache\.match\(request\)/);
  assert.doesNotMatch(navigationFallback, /caches\.match\(request\)/);
  const handler = sw.match(/async function staleWhileRevalidate\(request\) \{([\s\S]*?)\n\}/)?.[1] || '';
  assert.match(handler, /const cache = await caches\.open\(CACHE_NAME\)/);
  assert.match(handler, /cache\.match\(request\)/);
  assert.doesNotMatch(handler, /caches\.match\(request\)/);
});

test('botão Atualizar funciona mesmo se o módulo principal falhar', async () => {
  const vm = await import('node:vm');
  const fallback = html.match(/<script id="updateFallback">([\s\S]*?)<\/script>/)?.[1] || '';
  assert.ok(fallback, 'script clássico de fallback ausente');

  let clickHandler;
  let controllerChangeHandler;
  let postedMessage;
  let reloaded = false;
  const button = {
    dataset: {},
    addEventListener(type, handler) { if (type === 'click') clickHandler = handler; }
  };
  const registration = { waiting: { postMessage(message) { postedMessage = message; } } };
  const navigatorStub = {
    serviceWorker: {
      async getRegistration() { return registration; },
      addEventListener(type, handler) { if (type === 'controllerchange') controllerChangeHandler = handler; }
    }
  };
  const storage = new Map();
  const context = {
    document: { querySelector(selector) { return selector === '#applyUpdate' ? button : null; } },
    navigator: navigatorStub,
    sessionStorage: {
      setItem(key, value) { storage.set(key, value); },
      getItem(key) { return storage.get(key) ?? null; },
      removeItem(key) { storage.delete(key); }
    },
    window: { location: { reload() { reloaded = true; } } }
  };
  vm.runInNewContext(fallback, context);
  assert.equal(button.dataset.bound, 'true');
  await clickHandler();
  assert.equal(postedMessage?.type, 'SKIP_WAITING');
  controllerChangeHandler();
  assert.equal(reloaded, true);
});
