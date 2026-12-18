// Testes de ponta a ponta: abrem o app num navegador do tamanho do Moto G34 (360 x 780)
// e usam as telas como o coordenador usa. Rodar com: npm run test:e2e
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');

const root = fileURLToPath(new URL('.', import.meta.url));
const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.woff2': 'font/woff2', '.webmanifest': 'application/manifest+json' };
const server = createServer(async (req, res) => {
  let path = normalize(decodeURIComponent(new URL(req.url, 'http://x').pathname)).replace(/^(\.\.[/\\])+/, '');
  if (/[/\\]$/.test(path)) path += 'index.html'; // no Windows, normalize troca / por \
  try {
    const body = await readFile(join(root, path));
    res.writeHead(200, { 'content-type': types[extname(path)] || 'application/octet-stream' }).end(body);
  } catch { res.writeHead(404).end(); }
});
await new Promise(r => server.listen(0, '127.0.0.1', r));
const url = `http://127.0.0.1:${server.address().port}/`;
const browser = await chromium.launch();
const KEY = 'plano-de-chao:data:v6';
let failed = 0;

// Cada teste começa num celular "novo", sem dados, com o tour fechado e um plantão aberto.
async function fresh({ shift = true } = {}) {
  const ctx = await browser.newContext({ viewport: { width: 360, height: 780 }, serviceWorkers: 'block' });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.goto(url);
  await page.locator('.modal [data-action="close"]').click();
  if (shift) await page.locator('[data-action="start-shift"]').click();
  return { ctx, page, errors };
}
const data = page => page.evaluate(k => JSON.parse(localStorage.getItem(k)), KEY);
const nav = (page, v) => page.locator(`nav [data-view="${v}"]`).click();
const more = async (page, v) => { await nav(page, 'mais'); await page.locator(`.quick[data-view="${v}"]`).click(); };

// Arrasta a linha pela alça ≡, como o dedo faria: segura, desce aos poucos e solta.
async function dragRow(page, row, by) {
  const h = page.locator(row + ' .drag-h');
  await h.evaluate(e => e.scrollIntoView({ block: 'center' }));
  const b = await h.boundingBox(), step = (await page.locator(row).boundingBox()).height + 5;
  await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2);
  await page.mouse.down();
  for (let k = 1; k <= 8; k++) await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2 + (by * step + Math.sign(by) * 12) * k / 8);
  await page.mouse.up();
}

async function test(name, fn) {
  const t = await fresh(fn.options);
  try {
    await fn(t.page);
    assert.deepEqual(t.errors, [], 'Erros de JavaScript na tela');
    console.log('  ok  ' + name);
  } catch (e) {
    failed++;
    console.log('  FALHOU  ' + name + '\n        ' + String(e.message).split('\n')[0]);
  } finally { await t.ctx.close(); }
}

console.log('Testes de uso (360 x 780):');

await test('Tarefas: a mensagem do Compartilhar é a da última tarefa marcada', async page => {
  await nav(page, 'tarefas');
  const first = page.locator('[data-action="toggle-task"]').first();
  const name = (await first.getAttribute('aria-label')).replace(/ \d\d:\d\d$/, '');
  await first.check();
  assert.ok((await page.evaluate(() => savedMsg('Tarefas'))).startsWith(name));
});

await test('Abrir o plantão mostra a data, o Agora e o Resumo', async page => {
  await page.locator('.hero h2').waitFor();
  assert.equal(await page.locator('.now-tile').count(), 3, 'sem atalho do Check-list (em teste)');
  assert.ok(await page.locator('text=Resumo da operação').isVisible());
});

await test('Marcar um item de rota avança a barra e fica salvo', async page => {
  await nav(page, 'rotas');
  const first = page.locator('.check[data-action="toggle-route"]').first();
  const id = await first.getAttribute('data-id');
  await first.click();
  assert.equal(await page.locator('.progline small').first().textContent().then(t => t.startsWith('1/')), true);
  const d = await data(page);
  assert.ok(d.routes.find(r => r.id === id).checkedBy.includes(d.currentShiftId));
});

await test('Trocar de categoria nas Rotas pela caixa que abre', async page => {
  await nav(page, 'rotas');
  await page.locator('details.cat-pick summary').click();
  const chip = page.locator('details.cat-pick .chip:not(.is-active)').first();
  const name = await chip.textContent();
  await chip.click();
  assert.equal((await page.locator('details.cat-pick summary b').textContent()).trim(), name.trim());
});

await test('Limpar grava a rodada, zera os checks e dá para desfazer', async page => {
  await nav(page, 'rotas');
  await page.locator('.check[data-action="toggle-route"]').first().click();
  await page.locator('[data-action="clear-rounds"]').click();
  await page.locator('[data-action="confirm-clear"]').click();
  assert.equal(await page.locator('.round-card').count(), 1);
  assert.equal(await page.locator('.check[data-action="toggle-route"]:checked').count(), 0);
  await page.locator('[data-action="undo"]').click();
  assert.equal(await page.locator('.round-card').count(), 0);
  assert.equal(await page.locator('.check[data-action="toggle-route"]:checked').count(), 1);
});

await test('Lançar: quantidade com + e digitada entram no lote', async page => {
  await nav(page, 'lancamentos');
  await page.locator('[data-action="pq-plus"]').first().click();
  await page.locator('[data-pqi]').nth(1).fill('5');
  await page.locator('[data-action="save-log"]').click();
  const log = (await data(page)).logs[0];
  assert.deepEqual(log.items.map(i => i.qty), [1, 5]);
});

await test('Editar categoria e salvar o mesmo nome não apaga nada', async page => {
  await nav(page, 'lancamentos');
  const before = Object.values((await data(page)).presets)[0].length;
  await page.locator('details[data-edit="Editar lançamentos"] summary').click();
  await page.locator('[data-action="edit-log-category"]').first().click();
  await page.locator('[data-action="rename-category"]').click();
  assert.equal(Object.values((await data(page)).presets)[0].length, before);
});

await test('Renomear item de rota pelo nome', async page => {
  await nav(page, 'rotas');
  await page.locator('[data-action="rename-item"]').first().click();
  await page.locator('#modal-root input[name=name]').fill('Item renomeado no teste');
  await page.locator('[data-action="save-rename"]').click();
  assert.ok(await page.locator('text=Item renomeado no teste').isVisible());
});

await test('Excluir tarefa e desfazer', async page => {
  await nav(page, 'tarefas');
  const n = (await data(page)).tasks.length;
  await page.locator('[data-action="task-notes"]').first().click();
  await page.locator('[data-action="delete-task"]').click();
  assert.equal((await data(page)).tasks.length, n - 1);
  await page.locator('[data-action="undo"]').click();
  assert.equal((await data(page)).tasks.length, n);
});

await test('Ordenar tarefas: descer a primeira e trocar a ordem das categorias', async page => {
  await nav(page, 'tarefas');
  const d0 = await data(page);
  const of = c => d0.tasks.filter(t => !t.archived && (t.categories || []).includes(c)).map(t => t.id);
  const cat = d0.taskCats.find(c => of(c).length >= 2);
  assert.ok(cat, 'precisa de uma categoria com 2 tarefas');
  await page.locator('details.cat-pick summary').click();
  await page.locator(`[data-action="task-filter"][data-filter="${cat}"]`).click();
  const ids = of(cat);
  await page.locator('.progline [data-action="order-toggle"]').click();
  await dragRow(page, `.order-row[data-id="${ids[0]}"]`, 1);
  let d = await data(page);
  const now = d.tasks.filter(t => !t.archived && (t.categories || []).includes(cat)).map(t => t.id);
  assert.deepEqual(now.slice(0, 2), [ids[1], ids[0]]);
  const c0 = d.taskCats[0], c1 = d.taskCats[1];
  assert.equal(await page.locator('.order-row[data-cat]').count(), 0, 'uma lista por vez');
  await page.locator('[data-action="order-tab"][data-v="cats"]').click();
  await page.locator(`.order-row[data-cat="${c0}"] .drag-h`).focus();
  await page.keyboard.press('ArrowDown');
  d = await data(page);
  assert.deepEqual(d.taskCats.slice(0, 2), [c1, c0]);
  await page.locator('.order-box [data-action="order-toggle"]').click();
  assert.equal(await page.locator('.compact-row b').first().textContent(), d.tasks.find(t => t.id === ids[1]).name);
});

await test('Dupla checagem: Categorias mostra as listas da Dupla', async page => {
  await more(page, 'dupla');
  const names = await page.locator('.category-manager .category-line span').allTextContents();
  assert.deepEqual(names, (await data(page)).checkCats);
});

await test('Relatórios: abrir bloco, preencher e ver na prévia', async page => {
  await more(page, 'relatorios');
  await page.locator('details.rb-last summary').click();
  await page.locator('details.rb-last [data-report-section]').check();
  await page.locator('details.rb-last [data-report-key="MFY"]').fill('45');
  assert.match(await page.locator('#report-preview').textContent(), /MFY: 45✅/);
});

await test('Restaurar backup com itens quebrados não trava o app', async page => {
  await more(page, 'backup');
  const file = { name: 'ruim.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify({ format: 'plano-de-chao-backup', data: { routes: [{ id: 'sem-nome' }, null, { id: 'bom', name: 'Rota do backup', categories: ['Cozinha'], checkedBy: [] }], presets: { __proto__: ['x'] } } })) };
  await page.locator('#import-file').setInputFiles(file);
  await page.waitForFunction(() => document.querySelector('#toast')?.textContent.includes('Backup restaurado'));
  const ids = (await data(page)).routes.map(r => r.id);
  assert.ok(ids.includes('bom') && !ids.includes('sem-nome'));
  await nav(page, 'rotas');
  await nav(page, 'plantao');
});

await test('Dados danificados ganham uma cópia antes de recomeçar', async page => {
  await page.evaluate(k => localStorage.setItem(k, '{quebrado'), KEY);
  await page.reload();
  const copies = await page.evaluate(() => Object.keys(localStorage).filter(k => k.includes(':recuperar-')).map(k => localStorage.getItem(k)));
  assert.deepEqual(copies, ['{quebrado']);
}, );

await test('Remover categoria de rota leva os itens dela e dá para desfazer', async page => {
  page.on('dialog', d => d.accept());
  await nav(page, 'rotas');
  await page.locator('details[data-edit="Editar rotas"] summary').click();
  const cat = await page.locator('[data-action="delete-category"][data-type="route"]').first().getAttribute('data-category');
  const before = await data(page);
  const only = before.routes.filter(r => r.categories.length === 1 && r.categories[0] === cat).length;
  await page.locator('[data-action="delete-category"][data-type="route"]').first().click();
  const after = await data(page);
  assert.ok(!after.routeCats.includes(cat));
  assert.equal(after.routes.length, before.routes.length - only);
  assert.ok(after.routes.every(r => !r.categories.includes(cat)));
  await page.locator('[data-action="undo"]').click();
  assert.equal((await data(page)).routes.length, before.routes.length);
});

await test('Com animações ligadas, tocar em + ou marcar não repete a animação da tela', async page => {
  const views = () => page.evaluate(() => document.getAnimations().filter(a => a.animationName === 'viewIn').length);
  await nav(page, 'lancamentos');
  await page.locator('details.edit-box > summary').first().click();
  await page.waitForTimeout(700);
  await page.locator('[data-action="pq-plus"]').first().click();
  assert.equal(await views(), 0, 'a tela piscou ao tocar em +');
  await nav(page, 'rotas');
  await page.waitForTimeout(700);
  await page.locator('#app .check').first().click();
  assert.equal(await views(), 0, 'a tela piscou ao marcar');
});

await test('A área de toque para marcar tem 44 px e marca uma vez só', async page => {
  for (const v of ['rotas', 'tarefas']) {
    await nav(page, v);
    const id = await page.locator('.compact-row .check').first().getAttribute('data-id');
    const hit = page.locator(`.check-hit:has(.check[data-id="${id}"])`);
    const box = await hit.boundingBox();
    assert.ok(box.width >= 44 && box.height >= 44, `área ${box.width}x${box.height}`);
    await page.mouse.click(box.x + 3, box.y + 3);
    assert.equal(await page.locator(`.check[data-id="${id}"]`).isChecked(), true, v + ': marcar pela borda');
    const b2 = await hit.boundingBox();
    await page.mouse.click(b2.x + b2.width - 3, b2.y + b2.height - 3);
    assert.equal(await page.locator(`.check[data-id="${id}"]`).isChecked(), false, v + ': desmarcar pela borda');
  }
});

// Foto pequena de verdade (JPEG 1x1) para os testes de fotos.
const JPEG = Buffer.from('/9j/4AAQSkZJRgABAQEASABIAAD/2wBDAP//////////////////////////////////////////////////////////////////////////////////////wgALCAABAAEBAREA/8QAFBABAAAAAAAAAAAAAAAAAAAAAP/aAAgBAQABPxA=', 'base64');
const addPhotos = async (page, n) => {
  await more(page, 'fotos');
  await page.locator('input.photo-capture').setInputFiles(Array.from({ length: n }, (_, i) => ({ name: `f${i}.jpg`, mimeType: 'image/jpeg', buffer: JPEG })));
  await page.waitForFunction(k => (JSON.parse(localStorage.getItem(k)).photos || []).length >= 1, KEY);
};
const lastToast = page => page.locator('#toast').textContent();

await test('Compartilhar: foto que sumiu do aparelho é avisada e não fica marcada como enviada', async page => {
  await addPhotos(page, 2);
  await page.evaluate(() => { navigator.canShare = () => true; navigator.share = async () => {}; });
  const gone = (await data(page)).photos[0].id;
  await page.evaluate(id => new Promise(r => { const q = indexedDB.open('plano-de-chao-fotos', 1); q.onsuccess = () => { const t = q.result.transaction('photos', 'readwrite'); t.objectStore('photos').delete(id); t.oncomplete = r; }; }), gone);
  await page.locator('[data-action="fotos-share"]').click();
  await page.waitForFunction(k => (JSON.parse(localStorage.getItem(k)).photos || []).some(p => p.sharedAt), KEY);
  const ph = (await data(page)).photos;
  assert.ok(!ph.find(p => p.id === gone).sharedAt, 'a foto que sumiu não pode ficar como enviada');
  assert.match(await lastToast(page), /não encontrada/);
});

await test('Relatório: se o compartilhar falhar, o texto é copiado e avisa', async page => {
  await page.evaluate(() => { navigator.share = async () => { throw new DOMException('x', 'NotAllowedError'); }; navigator.clipboard.writeText = async t => { window.__copied = t; }; });
  await more(page, 'relatorios');
  await page.locator('[data-action="share-report"]').click();
  await page.waitForFunction(() => window.__copied);
  assert.match(await lastToast(page), /copiado/i);
});

await test('Sem espaço para a foto: avisa e não enche os dados do app', async page => {
  await page.evaluate(() => { IDBObjectStore.prototype.put = function () { throw new DOMException('cheio', 'QuotaExceededError'); }; });
  await more(page, 'fotos');
  await page.locator('input.photo-capture').setInputFiles([{ name: 'f.jpg', mimeType: 'image/jpeg', buffer: JPEG }]);
  await page.locator('#toast', { hasText: /espaço/ }).waitFor();
  const d = await data(page);
  assert.ok(!(d.photos || []).some(p => p.data), 'foto não pode ir para os dados do app');
});

await test('Vibração: marcar e + vibram, e o botão em Configurações desliga', async page => {
  await page.evaluate(() => { window.__v = []; Object.defineProperty(navigator, 'vibrate', { configurable: true, value: p => (window.__v.push(p), true) }); });
  const v = () => page.evaluate(() => window.__v);
  await nav(page, 'rotas');
  const id = await page.locator('[data-action="toggle-route"]').first().getAttribute('data-id');
  await page.locator(`[data-action="toggle-route"][data-id="${id}"]`).click();
  assert.deepEqual(await v(), [60]);
  await page.locator(`[data-action="toggle-route"][data-id="${id}"]`).click();
  assert.deepEqual(await v(), [60], 'desmarcar não vibra');
  await nav(page, 'lancamentos');
  const plus = page.locator('[data-action="pq-plus"]').first();
  await plus.click();
  assert.deepEqual(await v(), [60, 30]);
  await more(page, 'config');
  assert.equal(await page.locator('[data-action="toggle-haptics"]').isVisible(), false, 'caixa começa fechada');
  await page.locator('details[data-edit="cfg-tq"] summary').click();
  await page.locator('[data-action="toggle-haptics"]').click();
  assert.equal((await data(page)).settings.haptics, false);
  await nav(page, 'lancamentos');
  await page.locator('[data-action="pq-plus"]').first().click();
  assert.deepEqual(await v(), [60, 30], 'desligado não vibra');
  await more(page, 'config');
  await page.locator('[data-action="test-haptics"]').click();
  assert.deepEqual((await v()).at(-1), [200, 100, 200], 'testar vibra mesmo desligado');
});

await test('Lista completa: painel embaixo com Foto, Compartilhar e Salvar, que grava a rodada', async page => {
  await nav(page, 'rotas');
  assert.equal(await page.locator('.progline [data-action="order-toggle"]').count(), 1);
  assert.equal(await page.locator('.done-sheet').count(), 0);
  const ids = await page.locator('[data-action="toggle-route"]').evaluateAll(l => l.map(e => e.dataset.id));
  for (const id of ids) await page.locator(`[data-action="toggle-route"][data-id="${id}"]`).click();
  await page.locator('.done-sheet').waitFor();
  const box = await page.locator('.done-sheet').boundingBox();
  assert.ok(box.y > 400, 'painel fica embaixo, perto do dedo');
  assert.equal(await page.locator('.done-sheet [data-action="share-photos"][data-context="Rotas"]').count(), 1);
  await page.locator(`[data-action="toggle-route"][data-id="${ids[0]}"]`).click();
  assert.equal(await page.locator('.done-sheet').count(), 0, 'some ao desmarcar');
  await page.locator(`[data-action="toggle-route"][data-id="${ids[0]}"]`).click();
  await page.locator('.done-sheet [data-action="save-round"]').click();
  assert.equal(await page.locator('.round-card').count(), 1, 'rodada salva');
  assert.equal(await page.locator('.check[data-action="toggle-route"]:checked').count(), 0, 'checks zerados');
  assert.equal(await page.locator('.done-sheet').count(), 0);
});

await test('Ordenar arrastando: levar o 1º item da rota para 3º e voltar com o teclado', async page => {
  await nav(page, 'rotas');
  await page.locator('.progline [data-action="order-toggle"]').click();
  const ids = await page.locator('.order-row[data-move="move-item"]').evaluateAll(l => l.map(e => e.dataset.id));
  await dragRow(page, `.order-row[data-id="${ids[0]}"]`, 2);
  let now = await page.locator('.order-row[data-move="move-item"]').evaluateAll(l => l.map(e => e.dataset.id));
  assert.deepEqual(now.slice(0, 3), [ids[1], ids[2], ids[0]]);
  const d = await data(page);
  assert.ok(d.routes.findIndex(r => r.id === ids[0]) > d.routes.findIndex(r => r.id === ids[2]), 'ficou salvo');
  await page.locator(`.order-row[data-id="${ids[0]}"] .drag-h`).focus();
  await page.keyboard.press('ArrowUp');
  await page.keyboard.press('ArrowUp');
  now = await page.locator('.order-row[data-move="move-item"]').evaluateAll(l => l.map(e => e.dataset.id));
  assert.deepEqual(now.slice(0, 3), ids.slice(0, 3));
});

await test('Desfazer não apaga o que foi mudado depois', async page => {
  await nav(page, 'rotas');
  await page.locator('.check[data-action="toggle-route"]').first().click();
  await page.locator('[data-action="clear-rounds"]').click();
  await page.locator('[data-action="confirm-clear"]').click();
  await page.locator('.check[data-action="toggle-route"]').nth(1).click();
  await page.locator('[data-action="undo"]').click();
  assert.equal(await page.locator('.round-card').count(), 1, 'a rodada continua gravada');
  assert.match(await lastToast(page), /Não deu para desfazer/);
});

await test('Cada check de rota guarda e mostra a hora', async page => {
  await nav(page, 'rotas');
  const first = page.locator('.check[data-action="toggle-route"]').first(), id = await first.getAttribute('data-id');
  await first.click();
  const r = (await data(page)).routes.find(x => x.id === id);
  assert.ok(Object.values(r.checkedAt || {})[0], 'hora salva');
  assert.match(await page.locator(`[data-id="${id}"]`).first().locator('xpath=ancestor::*[contains(@class,"compact-row")][1]').locator('.chk-time').textContent(), /✓ \d{2}:\d{2}/);
});

await test('Tarefa com horários vira uma linha por rodada e marca cada uma', async page => {
  const id = await page.evaluate(() => { const t = state.tasks[0]; t.times = ['10:00', '15:00']; save(); render(); return t.id; });
  await nav(page, 'tarefas');
  const rows = page.locator(`.check[data-action="toggle-task"][data-id="${id}"]`);
  assert.equal(await rows.count(), 2);
  await page.locator(`.check[data-action="toggle-task"][data-id="${id}"][data-time="10:00"]`).click();
  const t = (await data(page)).tasks.find(x => x.id === id);
  assert.ok((t.doneBy || []).some(k => k.endsWith('@10:00')), 'rodada das 10:00 marcada');
  assert.ok(!(t.doneBy || []).some(k => k.endsWith('@15:00')), 'a das 15:00 continua aberta');
  assert.match(await page.locator('.task-time').first().textContent(), /1ª rodada · 10:00/);
});

await test('Pico que passa da meia-noite não aparece como encerrado', async page => {
  await page.clock.setFixedTime(new Date('2026-12-18T22:00:00'));
  await page.evaluate(() => { Object.keys(shift().areas).forEach(a => shift().areas[a].peak = ''); shift().areas[Object.keys(shift().areas)[0]].peak = '01 - 02'; save(); render(); });
  assert.match(await page.locator('.pq-row.is-next').textContent(), /Próximo01 - 02/);
  assert.doesNotMatch(await page.locator('.now-card').textContent(), /encerrad/);
});

await test('Erro do app entra no Relatar problema', async page => {
  await page.evaluate(() => window.dispatchEvent(new ErrorEvent('error', { message: 'teste-erro' })));
  const txt = await page.evaluate(() => { const f = document.createElement('form'); f.innerHTML = '<input name="tipo" value="problema"><input name="texto" value="x">'; return feedbackText(f); });
  assert.match(txt, /Erros recentes/);
  assert.match(txt, /teste-erro/);
});

await test('Dados e backup mostra se os dados estão protegidos; Permissões ficam em Configurações', async page => {
  await more(page, 'backup');
  await page.waitForFunction(() => /is-(ok|warn)/.test(document.querySelector('#persist-badge')?.className || ''));
  assert.match(await page.locator('#persist-title').textContent(), /protegidos/i);
  assert.equal(await page.locator('.perm-row').count(), 0, 'Permissões saíram de Dados e backup');
  await more(page, 'config');
  await page.locator('details[data-edit="cfg-pm"] summary').click();
  await page.waitForFunction(() => document.querySelector('[data-perm-state]')?.textContent !== '…');
  assert.equal(await page.locator('.perm-row').count(), 4, 'Câmera, Notificações, Downloads e Som');
  await page.locator('[data-action="perm-help"][data-perm="sound"]').click();
  assert.match(await page.locator('.modal h2').textContent(), /Som/);
});

await test('Mais: Relatórios no Turno e Relatar problema num lugar só', async page => {
  await nav(page, 'mais');
  assert.equal(await page.locator('.mais-group[aria-label="Turno"] [data-view="relatorios"]').count(), 1);
  assert.equal(await page.locator('.mais-group[aria-label="App"] a.quick[href="sobre.html"]').count(), 1, 'Sobre o app em Mais');
  await page.locator('.quick[data-view="config"]').click();
  assert.equal(await page.locator('[data-action="open-feedback"]').count(), 0, 'não repete em Configurações');
  assert.equal(await page.locator('a[href="sobre.html"]').count(), 0, 'Sobre não repete em Configurações');
  await nav(page, 'mais');
  await page.locator('[data-action="open-feedback"]').click();
  await page.locator('#fb-text').fill('Teste do relato');
  await page.evaluate(() => { window.open = u => { window.__open = u; return {}; }; });
  await page.locator('[data-action="fb-send"]').click();
  const u = new URL(await page.evaluate(() => window.__open));
  assert.equal(u.origin + u.pathname, 'https://wa.me/5587991180892', 'vai para o WhatsApp, sem pedir conta');
  assert.match(u.searchParams.get('text'), /Teste do relato/);
});

await test('Backup: botões dizem o destino e o selo avisa cópia só no celular', async page => {
  await more(page, 'backup');
  assert.equal((await page.locator('[data-action="export-backup"]').textContent()).trim(), 'Mandar para Drive ou WhatsApp');
  const dl = page.waitForEvent('download');
  await page.locator('[data-action="download-backup"]').click();
  await dl;
  assert.equal((await data(page)).settings.lastBackupWhere, 'celular');
  assert.match(await page.locator('.badges .badge').first().textContent(), /Cópia só no celular/);
});

await test('Backup restaurado num celular novo traz rotas, tarefas e ordem', async page => {
  await nav(page, 'rotas');
  await page.locator('.check[data-action="toggle-route"]').first().click();
  await page.evaluate(() => { state.tasks.push({ ...state.tasks[0], id: 'do-backup', name: 'Tarefa do backup', doneBy: [], times: ['10:00'] }); save(); });
  const before = await data(page);
  await more(page, 'backup');
  const [dl] = await Promise.all([page.waitForEvent('download'), page.locator('[data-action="download-backup"]').click()]);
  const buffer = Buffer.from(await (await dl.createReadStream()).toArray().then(c => Buffer.concat(c)));
  const other = await fresh();
  try {
    await more(other.page, 'backup');
    await other.page.locator('#import-file').setInputFiles({ name: 'backup.json', mimeType: 'application/json', buffer });
    await other.page.waitForFunction(() => document.querySelector('#toast')?.textContent.includes('Backup restaurado'));
    const after = await data(other.page);
    assert.deepEqual(after.routes.map(r => r.id), before.routes.map(r => r.id), 'mesmas rotas na mesma ordem');
    assert.ok(after.tasks.some(t => t.name === 'Tarefa do backup' && t.times?.[0] === '10:00'), 'tarefa nova veio junto, com horário');
    assert.equal(after.shifts.length >= 1, true);
    assert.deepEqual(other.errors, []);
  } finally { await other.ctx.close(); }
});

await test('Fotos recebidas da galeria vão para o lugar escolhido', async page => {
  await page.evaluate(async b64 => { const c = await caches.open('plano-share'); const bin = Uint8Array.from(atob(b64), ch => ch.charCodeAt(0)); await c.put('./shared/1-0', new Response(new Blob([bin], { type: 'image/jpeg' }), { headers: { 'content-type': 'image/jpeg', 'x-name': 'galeria.jpg' } })); }, JPEG.toString('base64'));
  await page.goto(url + '?share=1');
  await page.locator('#share-dest').waitFor();
  const opt = await page.locator('#share-dest option').nth(1).getAttribute('value');
  await page.locator('#share-dest').selectOption(opt);
  await page.locator('[data-action="save-shared"]').click();
  await page.waitForFunction(k => (JSON.parse(localStorage.getItem(k)).photos || []).length === 1, KEY);
  const ph = (await data(page)).photos[0];
  assert.equal(ph.category, opt.split('|').slice(1).join('|'));
  assert.equal(await page.evaluate(async () => (await (await caches.open('plano-share')).keys()).length), 0, 'cache limpo');
});

await test('Envios de fotos ficam no histórico e dá para reenviar', async page => {
  await addPhotos(page, 2);
  await page.evaluate(() => { navigator.canShare = () => true; window.__sent = 0; navigator.share = async () => { window.__sent++; }; });
  await page.locator('[data-action="fotos-share"]').click();
  await page.waitForFunction(k => (JSON.parse(localStorage.getItem(k)).shareLog || []).length === 1, KEY);
  await page.locator('details.share-log summary').click();
  await page.locator('[data-action="share-again"]').first().click();
  await page.waitForFunction(() => window.__sent >= 2);
});

await test('Tarefa: escolher horário no seletor, sem digitar', async page => {
  await nav(page, 'tarefas');
  const id = await page.locator('[data-action="task-notes"]').first().getAttribute('data-id');
  await page.locator('[data-action="task-notes"]').first().click();
  await page.locator('[data-time-new]').fill('10:00');
  await page.locator('[data-time-new]').fill('15:30');
  await page.locator('[data-time-new]').fill('15:30');
  assert.equal(await page.locator('.time-chip').count(), 2);
  await page.locator('.time-chip[data-t="10:00"]').click();
  await page.locator('[data-action="save-notes"]').click();
  assert.deepEqual((await data(page)).tasks.find(t => t.id === id).times, ['15:30']);
});

await test('Pico escolhido pela hora vira a faixa do Resumo', async page => {
  await page.locator('[data-action="edit-shift"]').click();
  await page.locator('[data-action="peak-pick"][data-area="Cozinha"]').click();
  assert.equal(await page.locator('.hour-btn').count(), 24, 'só horas cheias, sem botão Sem pico');
  assert.deepEqual(await page.locator('.hour-btn').evaluateAll(b => [b[0].textContent, b[22].textContent, b[23].textContent]), ['01', '23', '00'], 'de 01 a 00');
  await page.locator('.hour-btn[data-h="12"]').click();
  assert.equal(await page.locator('[data-action="peak-pick"][data-area="Cozinha"]').textContent(), '12 - 13');
  await page.locator('[data-action="save-shift"]').click();
  assert.equal((await data(page)).shifts[0].areas.Cozinha.peak, '12 - 13');
  await page.locator('[data-action="edit-shift"]').click();
  await page.locator('[data-action="peak-pick"][data-area="Cozinha"]').click();
  await page.locator('.hour-btn.is-on').click();
  await page.locator('[data-action="save-shift"]').click();
  assert.equal((await data(page)).shifts[0].areas.Cozinha.peak || '', '', 'tocar de novo na hora marcada apaga');
});

await test('Reenviar o mesmo lote soma no histórico em vez de duplicar', async page => {
  await addPhotos(page, 2);
  await page.evaluate(() => { navigator.canShare = () => true; navigator.share = async () => {}; });
  await page.locator('[data-action="fotos-share"]').click();
  await page.waitForFunction(k => (JSON.parse(localStorage.getItem(k)).shareLog || []).length === 1, KEY);
  await page.locator('details.share-log summary').click();
  await page.locator('[data-action="share-again"]').first().click();
  await page.waitForFunction(k => (JSON.parse(localStorage.getItem(k)).shareLog || [])[0]?.times === 2, KEY);
  assert.equal((await data(page)).shareLog.length, 1);
  assert.match(await page.locator('.share-log .log-row small').first().textContent(), /enviado 2x/);
});

await test('Apagar dados pede APAGAR e deixa o app como novo', async page => {
  await more(page, 'backup');
  await page.locator('[data-action="wipe-ask"]').click();
  await page.locator('[data-action="wipe-do"]').click();
  assert.match(await lastToast(page), /APAGAR/);
  assert.ok(await data(page), 'nada apagado sem confirmar');
  await page.locator('[data-wipe-input]').fill('apagar');
  await Promise.all([page.waitForNavigation(), page.locator('[data-action="wipe-do"]').click()]);
  await page.waitForTimeout(900);
  assert.equal(await page.locator('.modal .tour, .modal [data-action="tour-next"]').count(), 0, 'tour não volta: este celular já viu');
  assert.equal((await data(page)).shifts.length, 0);
});

await test('Legenda vai junto do primeiro lote, sem opção separada', async page => {
  await nav(page, 'rotas');
  await page.locator('input.photo-capture').setInputFiles([{ name: 'a.jpg', mimeType: 'image/jpeg', buffer: JPEG }]);
  await page.waitForFunction(k => (JSON.parse(localStorage.getItem(k)).photos || []).length === 1, KEY);
  await page.evaluate(() => { navigator.canShare = () => true; window.__shares = []; navigator.share = async d => { window.__shares.push(d); }; });
  await page.locator('.photo-bar [data-action="share-photos"]').click();
  await page.waitForFunction(() => window.__shares.length === 1);
  const sh = await page.evaluate(() => window.__shares.map(d => ({ text: d.text || '', files: (d.files || []).length })));
  assert.ok(sh[0].text && sh[0].files === 1, 'legenda e foto no mesmo envio');
  await more(page, 'config');
  assert.equal(await page.locator('[data-action="toggle-capfirst"]').count(), 0);
});

await test('Agora: caixa com a fila dos picos, próximo primeiro', async page => {
  await page.clock.setFixedTime(new Date('2026-12-18T09:00:00'));
  await page.evaluate(() => { const a = shift().areas; a.Cozinha.peak = '12 - 13'; a.Balcão.peak = '13 - 14'; a.Drive.peak = '13 - 14'; a.Delivery.peak = '07 - 08'; save(); render(); });
  const rows = await page.locator('.peak-queue .pq-row').evaluateAll(r => r.map(x => x.className + '|' + x.textContent));
  assert.deepEqual(rows, ['pq-row is-next|Próximo12 - 13Cozinha', 'pq-row|13 - 14Balcão, Drive', 'pq-row is-past|✓07 - 08Delivery']);
  await page.clock.setFixedTime(new Date('2026-12-18T12:20:00'));
  await page.evaluate(() => render());
  assert.match(await page.locator('.pq-row.is-live').textContent(), /Agora12 - 13Cozinha/);
  assert.doesNotMatch(await page.locator('.now-card').textContent(), /encerrad/);
});

await test('Lançar: menu de tipos e linhas compactas', async page => {
  await nav(page, 'lancamentos');
  await page.locator('details.cat-pick summary').click();
  await page.locator('details.cat-pick [data-action="preset-filter"][data-filter="Breaks"]').click();
  assert.equal((await page.locator('details.cat-pick summary b').textContent()).trim(), 'Breaks');
  const h = (await page.locator('.preset-row').first().boundingBox()).height;
  assert.ok(h <= 60, 'linha de produto com até 60 px (era ~110): ' + h);
});

await test('Lançar: resumo e lotes começam fechados, numa linha cada', async page => {
  await page.evaluate(() => { const sh = shift(); for (let k = 0; k < 3; k++) state.logs.push({ id: 'L' + k, shiftId: sh.id, type: 'Breaks', at: new Date().toISOString(), items: [{ product: 'Coca ' + k, qty: 2 }, { product: 'Água ' + k, qty: 1 }] }); save(); });
  await nav(page, 'lancamentos');
  assert.equal(await page.locator('details.sum-type').count(), 1);
  assert.match(await page.locator('details.sum-type summary').textContent(), /Breaks6 produtos · 9 un\./);
  assert.equal(await page.locator('details.sum-type[open], details.lot-row[open]').count(), 0, 'tudo fechado');
  assert.equal(await page.locator('.sum-row:visible, .lot-list:visible').count(), 0);
  const lh = (await page.locator('details.lot-row').first().boundingBox()).height;
  assert.ok(lh <= 64, 'lote fechado numa linha: ' + lh);
  await page.locator('details.lot-row summary').first().click();
  assert.match(await page.locator('details.lot-row[open] .lot-list').textContent(), /Coca \d · 2/);
  await page.locator('[data-action="toggle-dashboard"]').first().click();
  assert.equal(await page.locator('details.lot-row[open]').count(), 1, 'continua aberto depois de marcar');
});

await test('Backup: Mandar envia .txt; se o celular recusar, salva e o selo fica certo', async page => {
  await more(page, 'backup');
  await page.evaluate(() => { window.__sh = []; navigator.canShare = d => d.files.every(f => !/\.json$/.test(f.name)); navigator.share = async d => { window.__sh.push(d.files.map(f => f.name + '|' + f.type)); }; });
  await page.locator('[data-action="export-backup"]').click();
  await page.waitForFunction(() => window.__sh.length === 1);
  assert.match((await page.evaluate(() => window.__sh[0][0])), /^plano-de-chao-backup-.*\.txt\|text\/plain$/);
  await page.waitForFunction(k => JSON.parse(localStorage.getItem(k)).settings.lastBackupWhere === 'fora', KEY);
  await page.evaluate(() => { navigator.share = async () => { throw new DOMException('x', 'NotAllowedError'); }; });
  const dl = page.waitForEvent('download');
  await page.locator('[data-action="export-backup"]').click();
  await dl;
  assert.match(await lastToast(page), /salvo na pasta Downloads/);
  assert.equal((await data(page)).settings.lastBackupWhere, 'celular');
  await page.evaluate(() => { navigator.share = async () => { throw new DOMException('x', 'AbortError'); }; });
  await page.locator('[data-action="export-backup"]').click();
  await page.waitForFunction(() => /cancelado/.test(document.querySelector('#toast').textContent));
  assert.equal(await page.locator('#import-file').getAttribute('accept'), 'application/json,text/plain,.json,.txt');
});

await test('Restaurar aceita o backup salvo como .txt', async page => {
  await page.evaluate(() => { state.routes.push({ id: 'rx', name: 'Item do txt', categories: ['Rota cozinha'], checkedBy: [] }); save(); });
  const bk = await page.evaluate(() => JSON.stringify({ format: 'plano-de-chao-backup', createdAt: new Date().toISOString(), data: state }));
  const { page: p2, ctx } = await fresh();
  await more(p2, 'backup');
  await p2.locator('#import-file').setInputFiles([{ name: 'plano-de-chao-backup.txt', mimeType: 'text/plain', buffer: Buffer.from(bk) }]);
  await p2.waitForFunction(() => /restaurado/.test(document.querySelector('#toast').textContent));
  assert.ok((await data(p2)).routes.some(r => r.id === 'rx'));
  await ctx.close();
});

await test('Permissões: passos curtos e Som sem falar de vibração', async page => {
  await more(page, 'config');
  await page.locator('details[data-edit="cfg-pm"] summary').click();
  assert.doesNotMatch(await page.locator('details[data-edit="cfg-pm"]').textContent(), /vibra/i);
  await page.locator('[data-action="perm-help"][data-perm="sound"]').click();
  assert.equal(await page.locator('.modal .steps-list li').count(), 2);
});

// v50 ------------------------------------------------------------------
const putShared = (page, name, type, text) => page.evaluate(async ([name, type, text]) => {
  const c = await caches.open('plano-share');
  await c.put('./shared/9-0', new Response(new Blob([text], { type }), { headers: { 'content-type': type, 'x-name': encodeURIComponent(name) } }));
}, [name, type, text]);

await test('Backup aberto pelo Compartilhar (WhatsApp): pergunta, restaura e limpa', async page => {
  await page.evaluate(() => { state.routes.push({ id: 'zap', name: 'Item do WhatsApp', categories: ['Rota cozinha'], checkedBy: [] }); save(); });
  const bk = await page.evaluate(() => JSON.stringify({ format: 'plano-de-chao-backup', createdAt: new Date().toISOString(), data: state }));
  const { page: p2, ctx } = await fresh();
  await putShared(p2, 'plano-de-chao-backup-2026-12-18.txt', 'text/plain', bk);
  await p2.goto(url + '?share=1');
  await p2.locator('[data-action="shared-backup-ok"]').waitFor();
  assert.match(await p2.locator('.modal').textContent(), /Backup recebido[\s\S]*Não apaga nada/);
  assert.ok(!(await data(p2)).routes.some(r => r.id === 'zap'), 'não restaura antes do toque');
  await p2.locator('[data-action="shared-backup-ok"]').click();
  await p2.waitForFunction(() => /restaurado/.test(document.querySelector('#toast').textContent));
  assert.ok((await data(p2)).routes.some(r => r.id === 'zap'));
  assert.equal(await p2.evaluate(async () => (await (await caches.open('plano-share')).keys()).length), 0, 'cache limpo');
  await ctx.close();
});

await test('Backup pelo Compartilhar: Agora não deixa tudo como está; arquivo errado avisa', async page => {
  const before = JSON.stringify((await data(page)).routes);
  await putShared(page, 'backup.json', 'application/json', JSON.stringify({ format: 'plano-de-chao-backup', createdAt: new Date().toISOString(), data: { routes: [{ id: 'nao', name: 'Não entra', categories: ['X'], checkedBy: [] }] } }));
  await page.goto(url + '?share=1');
  await page.locator('[data-action="shared-backup-skip"]').click();
  assert.equal(JSON.stringify((await data(page)).routes), before);
  assert.equal(await page.evaluate(async () => (await (await caches.open('plano-share')).keys()).length), 0);
  await putShared(page, 'lista.txt', 'text/plain', 'só um texto');
  await page.goto(url + '?share=1');
  await page.waitForFunction(() => /não é um backup/.test(document.querySelector('#toast').textContent));
  assert.equal(await page.locator('.modal').count(), 0);
});

await test('Relatório do mês: período automático até o dia anterior ao plantão (24 h fechadas); o 1 a 13 antigo sai', async page => {
  await page.evaluate(() => { localStorage.setItem('plano-de-chao:data:v6', JSON.stringify({ ...JSON.parse(localStorage.getItem('plano-de-chao:data:v6')), reportMonth: { start: '1', end: '13' }, settings: { ...state.settings, monthAutoV50: undefined } })); });
  await page.reload();
  await more(page, 'relatorios');
  const day = await page.evaluate(d => { const y = new Date(d + 'T12:00:00'); y.setDate(y.getDate() - 1); return String(y.getDate()); }, (await data(page)).shifts.at(-1).date);
  assert.deepEqual(await page.evaluate(() => state.reportMonth), { start: '', end: '' }, 'padrão antigo virou automático');
  await page.locator('details.rb-month summary').click();
  assert.equal(await page.locator('[data-month="end"]').inputValue(), day, 'caixa já vem preenchida');assert.equal(await page.locator('[data-month="start"]').inputValue(), '1');
  await page.locator('details.rb-month [data-report-section]').check();
  await page.locator('details.rb-month [data-report-key="MFY"]').fill('49');
  assert.match(await page.locator('#report-preview').textContent(), new RegExp('do mês 1 a ' + day + '\\*'));
  await page.locator('[data-month="end"]').fill('10');
  assert.match(await page.locator('#report-preview').textContent(), /do mês 1 a 10\*/);
});

await test('Permissões: quatro linhas iguais, Download, selo só quando o app sabe', async page => {
  await more(page, 'config');
  await page.locator('details[data-edit="cfg-pm"] summary').click();
  const box = page.locator('details[data-edit="cfg-pm"]');
  assert.equal(await box.locator('.perm-row').count(), 4);
  assert.equal(await box.locator('.perm-row .pill').count(), 2, 'selo só em Câmera e Notificações');
  assert.doesNotMatch(await box.textContent(), /No Chrome|Downloads automáticos/);
  assert.equal((await box.locator('.perm-row[data-perm="downloads"] b').textContent()).trim(), 'Download');
  const rows = await box.locator('.perm-row').evaluateAll(l => l.map(r => { const a = r.getBoundingClientRect(), c = r.closest('details').getBoundingClientRect(); return { h: Math.round(a.height), fora: a.right > c.right + 0.5 }; }));
  assert.ok(rows.every(r => !r.fora), 'nada sai do cartão');
  assert.ok(Math.max(...rows.map(r => r.h)) - Math.min(...rows.map(r => r.h)) <= 4, 'mesma altura: ' + rows.map(r => r.h));
});

await test('Configurações: chave nunca cobre o texto, minuto junto da chave, testes à direita', async page => {
  await page.evaluate(() => { Object.assign(state.settings, { remindHourly: true, remindReport: true }); save(); });
  await more(page, 'config');
  await page.evaluate(() => document.documentElement.style.setProperty('font-size', '130%'));
  await page.evaluate(() => document.querySelectorAll('details.set-box').forEach(d => d.open = true));
  const bad = await page.evaluate(() => [...document.querySelectorAll('.setting')].filter(r => { const s = r.querySelector('.switch'), t = r.firstElementChild; return s && t.getBoundingClientRect().right > s.getBoundingClientRect().left; }).map(r => r.innerText.slice(0, 20)));
  assert.deepEqual(bad, []);
  assert.equal(await page.locator('.setting + .remind-min').count(), 2, 'minuto logo abaixo da sua chave');
  const right = await page.evaluate(() => ['test-haptics', 'test-notify'].map(a => { const b = document.querySelector('[data-action="' + a + '"]').getBoundingClientRect(), box = document.querySelector('[data-action="' + a + '"]').closest('details').getBoundingClientRect(); return box.right - b.right < 40; }));
  assert.deepEqual(right, [true, true]);
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'sem rolagem lateral');
});

await test('Dupla checagem: menu de listas igual ao de Rotas', async page => {
  await more(page, 'dupla');
  await page.locator('.cat-pick summary').click();
  await page.locator('.cat-pick [data-action="check-filter"][data-filter="Câmara de congelados"]').click();
  assert.match(await page.locator('.cat-pick summary').textContent(), /Câmara de congelados/);
  assert.match(await page.locator('.ref-box summary').textContent(), /vence em até \d+ dias/);
});

await test('Todas as telas abrem sem erro', async page => {
  for (const v of ['plantao', 'lancamentos', 'rotas', 'tarefas']) await nav(page, v);
  for (const v of ['historico', 'checklist', 'dupla', 'fotos', 'backup', 'relatorios', 'config']) await more(page, v);
});

await browser.close();
server.close();
if (failed) { console.log(`\n${failed} teste(s) falharam.`); process.exit(1); }
console.log('\nTestes de uso: OK');
