import { openDatabase, getAll, getOne, saveOne, deleteOne, seedIfEmpty, exportBackup, importBackup } from './db.js';
import { DEFAULT_ROUTE_CATEGORIES, ROUTE_SEED, TASK_SEED } from './data.js';
import { createShiftRecord, localDateISO, dateLabel, shortTimeLabel, HOUR_BLOCKS, filterRouteItems, normalizeRouteItem, createLaunchBatch, normalizeLaunchHistory } from './model.js';
import { shareFiles, downloadFile } from './photos.js';

const ACTIVE_KEY = 'plano-cozinha-active-shift';
const ALL_AREAS = '__all__';
const main = document.querySelector('#appMain');
const toastEl = document.querySelector('#toast');
let db;
let activeShift = null;
let currentView = 'shift';
let routeFilter = 'Cozinha';
let routeCategories = [...DEFAULT_ROUTE_CATEGORIES];
let toastTimer;
let projectionEditing = false;
const routePhotoQueue = new Map();
const taskPhotoQueue = new Map();
const wastePhotoQueue = new Map();

const esc = value => String(value ?? '').replace(/[&<>"']/g, character => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[character]);
const shiftTypeLabel = type => type === 'day' ? 'Diurno' : 'Noturno';
const makeLocalId = prefix => `${prefix}-${globalThis.crypto?.randomUUID?.() || `${Date.now()}-${Math.random().toString(16).slice(2)}`}`;

function showToast(message) {
  toastEl.textContent = message;
  toastEl.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toastEl.classList.remove('show'), 3000);
}

async function saveShift(patch = {}) {
  if (!activeShift) return;
  activeShift = { ...activeShift, ...patch, updatedAt: new Date().toISOString() };
  await saveOne(db, 'shifts', activeShift);
}

async function loadActiveShift() {
  const id = localStorage.getItem(ACTIVE_KEY);
  activeShift = id ? await getOne(db, 'shifts', id) : null;
  projectionEditing = false;
  if (id && !activeShift) localStorage.removeItem(ACTIVE_KEY);
}

async function loadCategories() {
  const setting = await getOne(db, 'settings', 'route-categories');
  routeCategories = Array.isArray(setting?.value) ? [...setting.value] : [...DEFAULT_ROUTE_CATEGORIES];
  if (routeFilter !== ALL_AREAS && !routeCategories.includes(routeFilter)) routeFilter = routeCategories[0] || ALL_AREAS;
}

async function saveCategories(next) {
  routeCategories = [...new Set(next.map(value => String(value).trim()).filter(Boolean))];
  await saveOne(db, 'settings', { id: 'route-categories', value: routeCategories });
}

function pageHeading(title) {
  return `<h1 class="page-title">${esc(title)}</h1>`;
}

function navTo(view) {
  currentView = view;
  document.querySelectorAll('.nav-button').forEach(button => button.classList.toggle('active', button.dataset.view === view));
  render();
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

function bindViewButtons() {
  document.querySelectorAll('[data-view]').forEach(button => {
    if (button.classList.contains('nav-button')) return;
    button.addEventListener('click', () => navTo(button.dataset.view));
  });
}

function shiftFormMarkup() {
  return `<form id="newShiftForm" class="card stack">
    <div class="field"><label for="shiftDate">Data do plantão</label><input id="shiftDate" name="date" type="date" value="${localDateISO()}" required></div>
    <fieldset class="field fieldset-clean"><legend>Tipo do plantão</legend><div class="segmented"><label><input type="radio" name="type" value="day" required> Diurno</label><label><input type="radio" name="type" value="night"> Noturno</label></div></fieldset>
    <button class="primary" type="submit">Iniciar plantão</button>
  </form>`;
}

function projectionValues(projection = {}) {
  return {
    peakRange: projection.peakRange || inferPeakRange(projection),
    gcs: projection.gcs ?? projection.clients ?? '',
    products: projection.products ?? '',
    people: projection.people ?? ''
  };
}

function inferPeakRange(projection = {}) {
  const start = String(projection.peakStart || '').slice(0, 2);
  const end = String(projection.peakEnd || '').slice(0, 2);
  if (start && end) {
    const candidate = `${start} - ${end}`;
    if (HOUR_BLOCKS.includes(candidate)) return candidate;
  }
  if (start) return HOUR_BLOCKS[Number(start)] || '';
  return '';
}

function projectionHasValues(projection = {}) {
  return Object.values(projectionValues(projection)).some(value => String(value ?? '').trim() !== '');
}

function projectionFormMarkup(projection = {}) {
  const value = projectionValues(projection);
  const isSaved = activeShift?.projectionSaved === true || projectionHasValues(projection);
  if (isSaved && !projectionEditing) {
    return `<section class="card projection-summary"><h2>Horário Pico</h2><div class="projection-readonly"><div><span>Hora</span><strong>${esc(value.peakRange || '—')}</strong></div><div><span>GC's Projetados</span><strong>${esc(value.gcs || '—')}</strong></div><div><span>Produtos Projetados</span><strong>${esc(value.products || '—')}</strong></div><div><span>Pessoas</span><strong>${esc(value.people || '—')}</strong></div></div><button type="button" id="editProjection" class="quiet small-button">Editar</button></section>`;
  }
  const options = HOUR_BLOCKS.map(range => `<option value="${range}" ${value.peakRange === range ? 'selected' : ''}>${range}</option>`).join('');
  return `<form id="projectionForm" class="card projection-form">
    <h2>Horário Pico</h2>
    <div class="field"><label for="peakRange">Hora</label><select id="peakRange" name="peakRange"><option value="">Selecione</option>${options}</select></div>
    <div class="grid-2"><div class="field"><label for="projectedGcs">GC's Projetados</label><input id="projectedGcs" name="gcs" type="number" min="0" step="1" inputmode="numeric" value="${esc(value.gcs)}"></div><div class="field"><label for="projectedProducts">Produtos Projetados</label><input id="projectedProducts" name="products" type="number" min="0" step="1" inputmode="numeric" value="${esc(value.products)}"></div></div>
    <div class="field"><label for="projectedPeople">Pessoas</label><input id="projectedPeople" name="people" type="number" min="0" step="1" inputmode="numeric" value="${esc(value.people)}"></div>
    <div class="projection-actions"><button class="primary" type="submit">Salvar</button>${isSaved ? '<button type="button" id="cancelProjectionEdit" class="quiet">Cancelar</button>' : ''}</div>
  </form>`;
}

function bindProjectionForm() {
  document.querySelector('#editProjection')?.addEventListener('click', () => {
    projectionEditing = true;
    render();
  });
  document.querySelector('#cancelProjectionEdit')?.addEventListener('click', () => {
    projectionEditing = false;
    render();
  });
  document.querySelector('#projectionForm')?.addEventListener('submit', async event => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const peakRange = String(form.get('peakRange') || '');
    const [start = '', end = ''] = peakRange.split(' - ');
    const gcs = String(form.get('gcs') || '');
    await saveShift({ projection: {
      ...(activeShift.projection || {}),
      peakRange,
      gcs,
      clients: gcs,
      products: String(form.get('products') || ''),
      people: String(form.get('people') || ''),
      peakStart: start ? `${start}:00` : '',
      peakEnd: end ? `${end}:00` : ''
    }, projectionSaved: true });
    projectionEditing = false;
    showToast('Salvo.');
    render();
  });
}

function render() {
  document.querySelectorAll('.nav-button').forEach(button => button.classList.toggle('active', button.dataset.view === currentView));
  if (currentView === 'shift') renderShift();
  else if (currentView === 'kitchen') renderOperation();
  else if (currentView === 'routes') renderRoutes();
  else if (currentView === 'tasks') renderTasks();
  else renderHistory();
}

function renderShift() {
  if (!activeShift) {
    main.innerHTML = shiftFormMarkup();
    document.querySelector('#newShiftForm').addEventListener('submit', createShiftFromForm);
    return;
  }
  main.innerHTML = `<section class="card shift-card"><div><strong>${esc(activeShift.title)}</strong><span>${shiftTypeLabel(activeShift.type)}</span></div><div class="action-row"><button type="button" class="secondary small-button" data-action="new-shift">Novo plantão</button><button type="button" class="quiet small-button" data-action="finish-shift">Encerrar</button></div></section>${projectionFormMarkup(activeShift.projection)}`;
  bindProjectionForm();
  bindShiftActions();
}

function bindShiftActions() {
  document.querySelector('[data-action="new-shift"]')?.addEventListener('click', () => {
    main.innerHTML = `${shiftFormMarkup()}<button type="button" class="quiet back-button" data-action="cancel-new">Voltar</button>`;
    document.querySelector('#newShiftForm').addEventListener('submit', createShiftFromForm);
    document.querySelector('[data-action="cancel-new"]').addEventListener('click', renderShift);
  });
  document.querySelector('[data-action="finish-shift"]')?.addEventListener('click', () => {
    if (!confirm('Encerrar este plantão?')) return;
    localStorage.removeItem(ACTIVE_KEY);
    activeShift = null;
    showToast('Plantão encerrado.');
    renderShift();
  });
}

async function createShiftFromForm(event) {
  event.preventDefault();
  const form = new FormData(event.currentTarget);
  const record = createShiftRecord({ date: form.get('date'), type: form.get('type') });
  await saveOne(db, 'shifts', record);
  activeShift = record;
  projectionEditing = false;
  localStorage.setItem(ACTIVE_KEY, record.id);
  showToast(`${shiftTypeLabel(record.type)} iniciado.`);
  currentView = 'shift';
  render();
}

function launchRowMarkup(kind, index) {
  const id = `launch-${kind}-product-${index + 1}`;
  return `<div class="launch-row" data-launch-row><div class="field launch-product-field"><label for="${id}">Produto ${index + 1}</label><input id="${id}" name="product" data-launch-name placeholder="Nome do produto"></div><div class="qty-stepper"><button type="button" class="icon-button" data-qty-step="-1" aria-label="Diminuir quantidade do produto ${index + 1}">−</button><label><span>Qtd.</span><input name="quantity" type="number" min="0" step="any" inputmode="decimal" value="0" aria-label="Quantidade do produto ${index + 1}"></label><button type="button" class="icon-button" data-qty-step="1" aria-label="Aumentar quantidade do produto ${index + 1}">+</button></div></div>`;
}

function launchHistoryMarkup(kind) {
  const batches = normalizeLaunchHistory(activeShift?.[kind] || []);
  if (!batches.length) return '<div class="empty launch-empty">Nenhum lançamento neste plantão.</div>';
  return `<div class="launch-history"><h3>Histórico deste plantão</h3>${batches.map(batch => `<article class="launch-batch"><strong>${batch.createdAt ? `Lançado às ${esc(shortTimeLabel(batch.createdAt))}` : 'Registro antigo — horário não salvo'}</strong><div class="launch-batch-items">${batch.items.map(item => `<div class="row"><span>${esc(item.product)}</span><span>Qtd. ${esc(item.quantity)}</span></div>`).join('')}</div></article>`).join('')}</div>`;
}

function launchFormMarkup(kind) {
  const title = kind === 'waste' ? 'Desperdício' : 'Breaks';
  const rows = Array.from({ length: 3 }, (_, index) => launchRowMarkup(kind, index)).join('');
  const photos = kind === 'waste' ? `<div class="waste-photo-tools"><label class="secondary small-button photo-picker">Tirar foto<input class="sr-only" type="file" accept="image/*" capture="environment" multiple data-waste-photo></label><button type="button" id="shareWastePhotos" class="secondary small-button" ${wastePhotoQueue.get(activeShift.id)?.length ? '' : 'disabled'}>Enviar foto${wastePhotoQueue.get(activeShift.id)?.length ? ` (${wastePhotoQueue.get(activeShift.id).length})` : ''}</button></div>${queuedPhotosMarkup(wastePhotoQueue, activeShift.id, 'waste')}` : '';
  return `<section class="card launch-card"><h2>${title}</h2><form id="${kind}Form" class="launch-form"><div class="launch-rows" data-launch-rows="${kind}">${rows}</div><button class="primary wide-button" type="submit">Lançar</button></form>${photos}${launchHistoryMarkup(kind)}</section>`;
}

function bindDynamicNameRows(container, makeRow) {
  if (!container) return;
  container.addEventListener('input', event => {
    const rows = [...container.querySelectorAll('[data-batch-name-row]')];
    const lastInput = rows.at(-1)?.querySelector('[data-batch-name]');
    if (event.target === lastInput && lastInput.value.trim()) container.insertAdjacentHTML('beforeend', makeRow(rows.length));
  });
}

function bindLaunchForm(kind) {
  const form = document.querySelector(`#${kind}Form`);
  const rows = form?.querySelector('[data-launch-rows]');
  if (!form || !rows) return;
  rows.addEventListener('input', event => {
    const lastRow = rows.querySelector('[data-launch-row]:last-child');
    const lastName = lastRow?.querySelector('[data-launch-name]');
    if (event.target === lastName && lastName.value.trim()) rows.insertAdjacentHTML('beforeend', launchRowMarkup(kind, rows.querySelectorAll('[data-launch-row]').length));
  });
  form.addEventListener('click', event => {
    const button = event.target.closest('[data-qty-step]');
    if (!button) return;
    const input = button.parentElement.querySelector('input[name="quantity"]');
    const next = Math.max(0, (Number(input.value) || 0) + Number(button.dataset.qtyStep));
    input.value = String(Math.round(next * 100) / 100);
  });
  form.addEventListener('submit', async event => {
    event.preventDefault();
    const entered = [...form.querySelectorAll('[data-launch-row]')].map(row => ({
      product: row.querySelector('[name="product"]').value.trim(),
      quantity: row.querySelector('[name="quantity"]').value
    })).filter(item => item.product);
    if (!entered.length) { showToast('Informe ao menos um produto.'); return; }
    if (entered.some(item => !Number.isFinite(Number(item.quantity)) || Number(item.quantity) <= 0)) { showToast('Informe uma quantidade maior que zero para cada produto.'); return; }
    const batch = createLaunchBatch(entered, { id: makeLocalId(kind), createdAt: new Date().toISOString() });
    const history = normalizeLaunchHistory(activeShift[kind] || []);
    await saveShift({ [kind]: [...history, batch] });
    showToast(`${kind === 'waste' ? 'Desperdício' : 'Breaks'} lançado.`);
    renderOperation();
  });
}

async function shareWastePhotos(shiftId) {
  const photos = wastePhotoQueue.get(shiftId) || [];
  if (!photos.length) return;
  const result = await shareFiles(photos.map(photo => photo.file), 'Desperdício✅');
  if (result.shared) {
    wastePhotoQueue.delete(shiftId);
    showToast('Compartilhamento aberto. Escolha o WhatsApp e o grupo.');
    renderOperation();
  } else if (result.cancelled) showToast('Compartilhamento cancelado; as fotos continuam na lista.');
  else showToast('Não foi possível compartilhar em lote. Use ↓ para baixar fotos individualmente; a lista foi mantida.');
}

async function renderOperation() {
  if (!activeShift) {
    main.innerHTML = `${pageHeading('Operação')}<section class="card empty-card"><button class="primary" data-view="shift">Começar plantão</button></section>`;
    bindViewButtons();
    return;
  }
  const routes = (await getAll(db, 'routes')).map(normalizeRouteItem);
  const tasks = await getAll(db, 'tasks');
  const kitchenRoutes = filterRouteItems(routes, 'Cozinha');
  const runs = (activeShift.routeRuns || []).filter(run => run.area === 'Cozinha').sort((a, b) => String(a.createdAt).localeCompare(String(b.createdAt)));
  const currentRun = runs[runs.length - 1];
  const routeDone = kitchenRoutes.filter(item => currentRun?.checks?.[item.id]?.checked).length;
  const visibleTasks = tasks.filter(task => task.active !== false);
  const taskDone = visibleTasks.filter(task => Number(activeShift.taskProgress?.[task.id]?.count) > 0).length;
  const projection = activeShift.projection || {};
  main.innerHTML = `${pageHeading('Operação')}${projectionFormMarkup(projection)}
    <div class="summary-grid"><button class="summary-card" data-view="routes"><span>Validades</span><strong>${routeDone}/${kitchenRoutes.length}</strong></button><button class="summary-card" data-view="tasks"><span>Tarefas</span><strong>${taskDone}/${visibleTasks.length}</strong></button></div>
    <section class="card shortcut-card"><div class="shortcut-grid"><button class="secondary" data-view="routes">Abrir rotas</button><button class="secondary" data-view="tasks">Abrir tarefas</button><button class="quiet" data-view="history">Histórico</button></div></section>
    ${launchFormMarkup('waste')}${launchFormMarkup('breaks')}`;
  bindProjectionForm();
  bindViewButtons();
  bindLaunchForm('waste');
  bindLaunchForm('breaks');
  document.querySelectorAll('[data-waste-photo]').forEach(input => input.addEventListener('change', () => {
    appendPhotos(wastePhotoQueue, activeShift.id, input.files);
    input.value = '';
    renderOperation();
  }));
  bindPhotoQueueActions(wastePhotoQueue, 'waste', renderOperation);
  document.querySelector('#shareWastePhotos')?.addEventListener('click', () => shareWastePhotos(activeShift.id));
}

function noShiftCard() {
  return `<section class="card empty-card"><button class="primary" data-view="shift">Começar plantão</button></section>`;
}

function routeShareText(area) {
  return `${String(area).toLocaleLowerCase('pt-BR').startsWith('rota ') ? area : `Rota ${area}`}✅`;
}

function getRunForArea(area) {
  const runs = (activeShift.routeRuns || []).filter(run => run.area === area).sort((a, b) => String(a.createdAt).localeCompare(String(b.createdAt)));
  const selectedId = activeShift.routeRunSelection?.[area];
  return runs.find(run => run.id === selectedId) || runs[runs.length - 1] || null;
}

async function ensureRunForArea(area, routes) {
  const existing = getRunForArea(area);
  if (existing) return existing;
  const runs = (activeShift.routeRuns || []).filter(run => run.area === area);
  const run = { id: makeLocalId('run'), area, label: `Rodada ${runs.length + 1}`, createdAt: new Date().toISOString(), checks: {} };
  if (runs.length === 0) {
    for (const item of filterRouteItems(routes, area)) {
      const legacy = activeShift.routeChecks?.[item.id];
      const status = legacy?.checks?.[0]?.status || legacy?.status || 'pending';
      if (status !== 'pending') run.checks[item.id] = { checked: true, status, updatedAt: new Date().toISOString() };
    }
  }
  const routeRuns = [...(activeShift.routeRuns || []), run];
  const routeRunSelection = { ...(activeShift.routeRunSelection || {}), [area]: run.id };
  await saveShift({ routeRuns, routeRunSelection });
  return run;
}

function categoryManagerMarkup() {
  return `<details class="card category-manager"><summary>Editar filtros</summary><form id="categoryForm" class="category-add"><input name="category" aria-label="Novo filtro" placeholder="Novo filtro" required><button class="secondary small-button" type="submit">Adicionar</button></form><div class="category-manager-list">${routeCategories.map(category => `<div class="row"><span>${esc(category)}</span><button type="button" class="icon-button remove-category" data-remove-category="${esc(category)}" aria-label="Remover filtro ${esc(category)}">×</button></div>`).join('')}</div></details>`;
}

function routeBatchNameRow(index) {
  const id = `route-item-${index + 1}`;
  return `<div class="batch-name-row" data-batch-name-row><label for="${id}">Item ${index + 1}</label><input id="${id}" name="names" data-batch-name placeholder="Nome do item"></div>`;
}

function routeFormMarkup(item = null) {
  const selected = item?.areas?.length ? item.areas : [routeFilter !== ALL_AREAS ? routeFilter : routeCategories.includes('Cozinha') ? 'Cozinha' : routeCategories[0]].filter(Boolean);
  const areaChecks = routeCategories.map(area => `<label class="category-choice"><input type="checkbox" name="areas" value="${esc(area)}" ${selected.includes(area) ? 'checked' : ''}><span>${esc(area)}</span></label>`).join('');
  const detail = item?.locationDetail ? `<div class="legacy-location">Local existente: ${esc(item.locationDetail)}</div>` : '';
  const areaField = `<fieldset class="field fieldset-clean"><legend>Área / local</legend><div class="category-checks">${areaChecks}</div>${detail}</fieldset>`;
  if (item) return `<form id="routeForm" class="stack"><input type="hidden" name="id" value="${esc(item.id)}"><div class="field"><label for="routeName">Nome do item</label><input id="routeName" name="name" required value="${esc(item.name || '')}" placeholder="Nome do item"></div>${areaField}<div class="field"><label for="routeNote">Observação</label><input id="routeNote" name="note" value="${esc(item.note || '')}" placeholder="Opcional"></div><button class="primary" type="submit">Salvar</button><button class="danger" type="button" id="deleteRoute">Remover item</button></form>`;
  return `<form id="routeForm" class="stack"><div class="batch-name-list" data-route-name-list">${Array.from({ length: 3 }, (_, index) => routeBatchNameRow(index)).join('')}</div>${areaField}<div class="field"><label for="routeNote">Observação para os itens</label><input id="routeNote" name="note" placeholder="Opcional"></div><button class="primary" type="submit">Adicionar itens</button></form>`;
}

function queuedPhotosMarkup(queue, ownerId, kind) {
  const photos = queue.get(ownerId) || [];
  if (!photos.length) return '';
  return `<div class="photo-list">${photos.map(photo => `<div class="photo-file"><span>${esc(photo.name)}</span><span class="photo-buttons"><button type="button" class="icon-button photo-download" data-${kind}-photo-download="${esc(ownerId)}" data-photo-id="${esc(photo.id)}" aria-label="Baixar ${esc(photo.name)}">↓</button><button type="button" class="icon-button photo-remove" data-${kind}-photo-remove="${esc(ownerId)}" data-photo-id="${esc(photo.id)}" aria-label="Remover ${esc(photo.name)}">×</button></span></div>`).join('')}</div>`;
}

function appendPhotos(queue, ownerId, fileList) {
  const existing = queue.get(ownerId) || [];
  for (const file of Array.from(fileList || [])) {
    if (file.type?.startsWith('image/')) existing.push({ id: makeLocalId('photo'), file, name: file.name || 'Foto' });
  }
  if (existing.length) queue.set(ownerId, existing);
}

function removeQueuedPhoto(queue, ownerId, photoId) {
  const remaining = (queue.get(ownerId) || []).filter(photo => photo.id !== photoId);
  if (remaining.length) queue.set(ownerId, remaining);
  else queue.delete(ownerId);
}

function bindPhotoQueueActions(queue, kind, rerender = null) {
  const redraw = rerender || (() => kind === 'route' ? renderRoutes() : renderTasks());
  document.querySelectorAll(`[data-${kind}-photo-remove]`).forEach(button => button.addEventListener('click', () => {
    removeQueuedPhoto(queue, button.dataset[`${kind}PhotoRemove`], button.dataset.photoId);
    redraw();
  }));
  document.querySelectorAll(`[data-${kind}-photo-download]`).forEach(button => button.addEventListener('click', () => {
    const photo = (queue.get(button.dataset[`${kind}PhotoDownload`]) || []).find(item => item.id === button.dataset.photoId);
    if (photo) downloadFile(photo.file);
  }));
}

async function shareRoutePhotos(area) {
  const items = filterRouteItems((await getAll(db, 'routes')).map(normalizeRouteItem), area);
  const photos = items.flatMap(item => routePhotoQueue.get(item.id) || []);
  if (!photos.length) { showToast('Adicione fotos primeiro.'); return; }
  const result = await shareFiles(photos.map(photo => photo.file), routeShareText(area));
  if (result.shared) {
    for (const item of items) routePhotoQueue.delete(item.id);
    showToast('Compartilhamento aberto. Escolha o WhatsApp e o grupo.');
    renderRoutes();
  } else if (result.cancelled) showToast('Compartilhamento cancelado; as fotos continuam na lista.');
  else showToast('Não foi possível compartilhar em lote. Use ↓ para baixar fotos individualmente; a lista foi mantida.');
}

async function renderRoutes() {
  if (!activeShift) {
    main.innerHTML = `${pageHeading('Rota de Validade')}${noShiftCard()}`;
    bindViewButtons();
    return;
  }
  await loadCategories();
  const allRoutes = (await getAll(db, 'routes')).map(normalizeRouteItem);
  const visible = filterRouteItems(allRoutes, routeFilter);
  let runs = [];
  let currentRun = null;
  if (routeFilter !== ALL_AREAS) {
    currentRun = await ensureRunForArea(routeFilter, allRoutes);
    runs = (activeShift.routeRuns || []).filter(run => run.area === routeFilter).sort((a, b) => String(a.createdAt).localeCompare(String(b.createdAt)));
    currentRun = runs.find(run => run.id === currentRun.id) || currentRun;
  }
  const filters = `<div class="route-filter" aria-label="Filtros de rota">${routeCategories.map(category => `<button type="button" data-route-filter="${esc(category)}" class="${routeFilter === category ? 'selected' : ''}">${esc(category)}</button>`).join('')}<button type="button" data-route-filter="${ALL_AREAS}" class="${routeFilter === ALL_AREAS ? 'selected' : ''}">Todos</button></div>`;
  const runControls = routeFilter === ALL_AREAS ? '<div class="run-hint">Escolha uma área para marcar uma rodada.</div>' : `<div class="run-controls"><select id="routeRunSelect" aria-label="Rodada">${runs.map((run, index) => `<option value="${esc(run.id)}" ${run.id === currentRun?.id ? 'selected' : ''}>${esc(run.label || `Rodada ${index + 1}`)} · ${shortTimeLabel(run.createdAt)}</option>`).join('')}</select><button type="button" id="newRouteRun" class="secondary small-button">Nova rodada</button></div>`;
  const pendingCount = routeFilter === ALL_AREAS ? 0 : visible.reduce((sum, item) => sum + (routePhotoQueue.get(item.id)?.length || 0), 0);
  const shareButton = routeFilter === ALL_AREAS ? '' : `<button type="button" id="shareRoutePhotos" class="secondary share-button" ${pendingCount ? '' : 'disabled'}>Compartilhar fotos${pendingCount ? ` (${pendingCount})` : ''}</button>`;
  const itemCards = visible.map((item, index) => {
    const checked = currentRun?.checks?.[item.id]?.checked === true;
    const details = [item.areas.join(' · '), item.locationDetail].filter(Boolean).join(' · ');
    return `<article class="route-card"><div class="route-item-top"><label class="route-toggle"><input type="checkbox" data-route-check="${esc(item.id)}" ${checked ? 'checked' : ''} ${routeFilter === ALL_AREAS ? 'disabled' : ''}><span class="checkmark" aria-hidden="true"></span></label><div class="route-title"><strong>${esc(item.name)}</strong>${details ? `<small>${esc(details)}</small>` : ''}</div></div>
      ${queuedPhotosMarkup(routePhotoQueue, item.id, 'route')}
      <div class="route-actions"><button type="button" class="quiet small-button" data-route-edit="${esc(item.id)}">Editar</button><label class="secondary small-button photo-picker">Foto<input class="sr-only" type="file" accept="image/*" capture="environment" multiple data-route-photo="${esc(item.id)}"></label><button type="button" class="icon-button" data-route-up="${esc(item.id)}" aria-label="Mover ${esc(item.name)} para cima" ${index === 0 ? 'disabled' : ''}>↑</button><button type="button" class="icon-button" data-route-down="${esc(item.id)}" aria-label="Mover ${esc(item.name)} para baixo" ${index === visible.length - 1 ? 'disabled' : ''}>↓</button></div></article>`;
  }).join('');
  main.innerHTML = `${pageHeading('Rota de Validade')}${filters}${runControls}<div class="route-share-row">${shareButton}</div>${categoryManagerMarkup()}<div class="route-list">${itemCards || '<div class="empty">Nenhum item nesta rota.</div>'}</div><details id="routeEditor" class="card editor-card"><summary>Adicionar itens</summary>${routeFormMarkup()}</details>`;
  bindDynamicNameRows(document.querySelector('[data-route-name-list]'), routeBatchNameRow);
  bindViewButtons();
  document.querySelectorAll('[data-route-filter]').forEach(button => button.addEventListener('click', () => {
    routeFilter = button.dataset.routeFilter;
    renderRoutes();
  }));
  document.querySelector('#routeRunSelect')?.addEventListener('change', async event => {
    await saveShift({ routeRunSelection: { ...(activeShift.routeRunSelection || {}), [routeFilter]: event.target.value } });
    renderRoutes();
  });
  document.querySelector('#newRouteRun')?.addEventListener('click', async () => {
    const areaRuns = (activeShift.routeRuns || []).filter(run => run.area === routeFilter);
    const run = { id: makeLocalId('run'), area: routeFilter, label: `Rodada ${areaRuns.length + 1}`, createdAt: new Date().toISOString(), checks: {} };
    await saveShift({ routeRuns: [...(activeShift.routeRuns || []), run], routeRunSelection: { ...(activeShift.routeRunSelection || {}), [routeFilter]: run.id } });
    renderRoutes();
  });
  document.querySelectorAll('[data-route-check]').forEach(input => input.addEventListener('change', async () => {
    if (!currentRun || routeFilter === ALL_AREAS) return;
    const checks = { ...(currentRun.checks || {}), [input.dataset.routeCheck]: { checked: input.checked, status: input.checked ? 'ok' : 'pending', updatedAt: new Date().toISOString() } };
    const routeRuns = (activeShift.routeRuns || []).map(run => run.id === currentRun.id ? { ...run, checks } : run);
    await saveShift({ routeRuns });
    renderRoutes();
  }));
  document.querySelectorAll('[data-route-photo]').forEach(input => input.addEventListener('change', () => {
    appendPhotos(routePhotoQueue, input.dataset.routePhoto, input.files);
    input.value = '';
    renderRoutes();
  }));
  bindPhotoQueueActions(routePhotoQueue, 'route');
  document.querySelector('#shareRoutePhotos')?.addEventListener('click', () => shareRoutePhotos(routeFilter));
  document.querySelectorAll('[data-route-edit]').forEach(button => button.addEventListener('click', () => editRoute(button.dataset.routeEdit)));
  document.querySelectorAll('[data-route-up],[data-route-down]').forEach(button => button.addEventListener('click', () => moveRoute(button.dataset.routeUp || button.dataset.routeDown, button.hasAttribute('data-route-up') ? -1 : 1)));
  document.querySelector('#routeForm')?.addEventListener('submit', addRoute);
  document.querySelectorAll('[data-remove-category]').forEach(button => button.addEventListener('click', () => removeCategory(button.dataset.removeCategory)));
  document.querySelector('#categoryForm')?.addEventListener('submit', addCategory);
}

async function addCategory(event) {
  event.preventDefault();
  const form = new FormData(event.currentTarget);
  const name = String(form.get('category') || '').trim();
  if (!name || routeCategories.some(category => category.toLocaleLowerCase('pt-BR') === name.toLocaleLowerCase('pt-BR'))) {
    showToast('Esse filtro já existe.');
    return;
  }
  await saveCategories([...routeCategories, name]);
  routeFilter = name;
  renderRoutes();
}

async function removeCategory(name) {
  const nextCategories = routeCategories.filter(category => category !== name);
  const routes = await getAll(db, 'routes');
  for (const oldItem of routes) {
    const item = normalizeRouteItem(oldItem);
    if (!item.areas.includes(name)) continue;
    const areas = item.areas.filter(area => area !== name);
    await saveOne(db, 'routes', { ...item, areas, location: areas[0] || '' });
  }
  await saveCategories(nextCategories);
  if (routeFilter === name) routeFilter = nextCategories[0] || ALL_AREAS;
  renderRoutes();
}

async function addRoute(event) {
  event.preventDefault();
  const form = new FormData(event.currentTarget);
  const areas = [...new Set(form.getAll('areas').map(value => String(value)))];
  if (!areas.length) { showToast('Escolha uma área/local.'); return; }
  const all = await getAll(db, 'routes');
  const id = String(form.get('id') || '');
  if (id) {
    const existing = all.find(route => route.id === id);
    if (!existing) { showToast('Este item não está mais disponível.'); return; }
    const prior = normalizeRouteItem(existing);
    const item = { ...existing, name: String(form.get('name') || '').trim(), areas, location: areas[0], locationDetail: prior.locationDetail || '', note: String(form.get('note') || '').trim(), active: true, editable: true };
    if (!item.name) { showToast('Informe o nome do item.'); return; }
    await saveOne(db, 'routes', item);
    showToast('Item atualizado.');
  } else {
    const names = form.getAll('names').map(value => String(value || '').trim()).filter(Boolean);
    if (!names.length) { showToast('Informe ao menos um item.'); return; }
    const baseOrder = Math.max(all.length * 10, 0, ...all.map(route => Number(route.order) || 0));
    const now = new Date().toISOString();
    const note = String(form.get('note') || '').trim();
    for (const [index, name] of names.entries()) await saveOne(db, 'routes', { id: makeLocalId('route'), name, areas, location: areas[0], locationDetail: '', note, order: baseOrder + (index + 1) * 10, active: true, editable: true, createdAt: now });
    showToast(`${names.length} item(ns) adicionado(s).`);
  }
  renderRoutes();
}

async function editRoute(id) {
  const stored = await getOne(db, 'routes', id);
  if (!stored) return;
  const route = normalizeRouteItem(stored);
  const editor = document.querySelector('#routeEditor');
  editor.open = true;
  editor.innerHTML = `<summary>Editar item</summary>${routeFormMarkup(route)}`;
  document.querySelector('#routeForm').addEventListener('submit', addRoute);
  document.querySelector('#deleteRoute').addEventListener('click', async () => {
    if (!confirm(`Remover “${route.name}” da lista?`)) return;
    await deleteOne(db, 'routes', id);
    routePhotoQueue.delete(id);
    renderRoutes();
  });
  editor.scrollIntoView({ behavior: 'smooth', block: 'center' });
}

async function moveRoute(id, delta) {
  const items = filterRouteItems((await getAll(db, 'routes')).map(normalizeRouteItem), routeFilter);
  const index = items.findIndex(item => item.id === id);
  const nextIndex = index + delta;
  if (index < 0 || nextIndex < 0 || nextIndex >= items.length) return;
  const first = items[index];
  const second = items[nextIndex];
  [first.order, second.order] = [second.order, first.order];
  await Promise.all([saveOne(db, 'routes', first), saveOne(db, 'routes', second)]);
  renderRoutes();
}

function missionBatchRowMarkup(index) {
  const titleId = `mission-title-${index + 1}`;
  const noteId = `mission-note-${index + 1}`;
  return `<div class="mission-batch-row" data-batch-name-row><div class="field"><label for="${titleId}">Missão ${index + 1}</label><input id="${titleId}" name="title" data-batch-name placeholder="Nome da missão"></div><div class="field"><label for="${noteId}">Observação</label><input id="${noteId}" name="note" placeholder="Opcional"></div></div>`;
}

function taskFormMarkup(task = null) {
  if (task) return `<form id="taskForm" class="stack"><input type="hidden" name="id" value="${esc(task.id)}"><div class="field"><label for="taskTitle">Nome da tarefa</label><input id="taskTitle" name="title" required value="${esc(task.title || '')}" placeholder="Nome da missão"></div><div class="field"><label for="taskNote">Observação</label><textarea id="taskNote" name="note" placeholder="Opcional">${esc(task.note || '')}</textarea></div><button class="primary" type="submit">Salvar</button><button type="button" id="deleteTaskEdit" class="danger">Remover missão</button></form>`;
  return `<form id="taskForm" class="stack"><div class="mission-batch-list" data-mission-name-list>${Array.from({ length: 3 }, (_, index) => missionBatchRowMarkup(index)).join('')}</div><button class="primary" type="submit">Adicionar missões</button></form>`;
}

function taskPhotoShareButton(taskId) {
  const count = taskPhotoQueue.get(taskId)?.length || 0;
  return `<button type="button" class="secondary small-button" data-task-photo-share="${esc(taskId)}" ${count ? '' : 'disabled'}>Enviar foto${count ? ` (${count})` : ''}</button>`;
}

async function renderTasks() {
  if (!activeShift) {
    main.innerHTML = `${pageHeading('Tarefas')}${noShiftCard()}`;
    bindViewButtons();
    return;
  }
  const tasks = (await getAll(db, 'tasks')).filter(task => task.active !== false).sort((a, b) => (Number(a.order) || 0) - (Number(b.order) || 0) || String(a.title).localeCompare(String(b.title), 'pt-BR'));
  const progress = activeShift.taskProgress || {};
  const cards = tasks.map(task => {
    const done = Number(progress[task.id]?.count) > 0;
    return `<article class="task-card" data-task-card="${esc(task.id)}"><div class="task-card-header"><label class="task-check-row"><input class="task-checkbox" type="checkbox" data-task-check="${esc(task.id)}" ${done ? 'checked' : ''}><span class="checkmark" aria-hidden="true"></span><strong>${esc(task.title)}</strong></label><button type="button" class="task-drag-handle" data-task-drag aria-label="Arrastar ${esc(task.title)} para ordenar">↕</button></div>
      ${task.note ? `<p class="task-note">${esc(task.note)}</p>` : ''}${queuedPhotosMarkup(taskPhotoQueue, task.id, 'task')}
      <div class="task-actions"><label class="secondary small-button photo-picker">Foto<input class="sr-only" type="file" accept="image/*" capture="environment" multiple data-task-photo="${esc(task.id)}"></label>${taskPhotoShareButton(task.id)}<button type="button" class="quiet small-button" data-task-edit="${esc(task.id)}">Editar</button><button type="button" class="danger small-button" data-task-delete="${esc(task.id)}">Remover</button></div></article>`;
  }).join('');
  main.innerHTML = `${pageHeading('Tarefas')}<p class="drag-hint">Segure a alça ↕ e arraste para reordenar as missões.</p><div class="task-list">${cards || '<div class="empty">Nenhuma missão.</div>'}</div><details id="taskEditor" class="card editor-card"><summary>Adicionar missão</summary>${taskFormMarkup()}</details>`;
  bindDynamicNameRows(document.querySelector('[data-mission-name-list]'), missionBatchRowMarkup);
  bindTaskReordering(document.querySelector('.task-list'));
  document.querySelector('#taskForm').addEventListener('submit', addTask);
  document.querySelectorAll('[data-task-check]').forEach(input => input.addEventListener('change', () => setTaskDone(input.dataset.taskCheck, input.checked)));
  document.querySelectorAll('[data-task-photo]').forEach(input => input.addEventListener('change', () => {
    appendPhotos(taskPhotoQueue, input.dataset.taskPhoto, input.files);
    input.value = '';
    renderTasks();
  }));
  bindPhotoQueueActions(taskPhotoQueue, 'task', renderTasks);
  document.querySelectorAll('[data-task-photo-share]').forEach(button => button.addEventListener('click', () => shareTaskPhotos(button.dataset.taskPhotoShare)));
  document.querySelectorAll('[data-task-edit]').forEach(button => button.addEventListener('click', () => editTask(button.dataset.taskEdit)));
  document.querySelectorAll('[data-task-delete]').forEach(button => button.addEventListener('click', () => removeTask(button.dataset.taskDelete)));
}

async function setTaskDone(id, checked) {
  const taskProgress = { ...(activeShift.taskProgress || {}) };
  if (checked) taskProgress[id] = { count: 1, updatedAt: new Date().toISOString() };
  else delete taskProgress[id];
  await saveShift({ taskProgress });
  renderTasks();
}

function bindTaskReordering(list) {
  if (!list) return;
  let draggedCard = null;
  let activeHandle = null;
  let moved = false;
  const finishDrag = async () => {
    if (!draggedCard) return;
    draggedCard.classList.remove('dragging');
    draggedCard = null;
    activeHandle = null;
    if (!moved) return;
    const cards = [...list.querySelectorAll('[data-task-card]')];
    const storedTasks = await getAll(db, 'tasks');
    const taskById = new Map(storedTasks.map(task => [task.id, task]));
    await Promise.all(cards.map((card, index) => {
      const task = taskById.get(card.dataset.taskCard);
      return task ? saveOne(db, 'tasks', { ...task, order: (index + 1) * 10 }) : Promise.resolve();
    }));
    showToast('Ordem das missões salva.');
  };
  list.querySelectorAll('[data-task-drag]').forEach(handle => {
    handle.addEventListener('pointerdown', event => {
      if (event.pointerType === 'mouse' && event.button !== 0) return;
      event.preventDefault();
      draggedCard = handle.closest('[data-task-card]');
      activeHandle = handle;
      moved = false;
      draggedCard?.classList.add('dragging');
      handle.setPointerCapture(event.pointerId);
    });
    handle.addEventListener('pointermove', event => {
      if (!draggedCard || activeHandle !== handle) return;
      const target = document.elementFromPoint(event.clientX, event.clientY)?.closest('[data-task-card]');
      if (!target || target === draggedCard) return;
      const rect = target.getBoundingClientRect();
      const insertBeforeTarget = event.clientY < rect.top + rect.height / 2;
      const nextSibling = insertBeforeTarget ? target : target.nextElementSibling;
      if (nextSibling !== draggedCard) {
        list.insertBefore(draggedCard, nextSibling);
        moved = true;
      }
    });
    handle.addEventListener('pointerup', finishDrag);
    handle.addEventListener('pointercancel', finishDrag);
  });
}

async function addTask(event) {
  event.preventDefault();
  const form = new FormData(event.currentTarget);
  const id = String(form.get('id') || '');
  const all = await getAll(db, 'tasks');
  if (id) {
    const existing = await getOne(db, 'tasks', id);
    if (!existing) { showToast('Esta missão não está mais disponível.'); return; }
    const title = String(form.get('title') || '').trim();
    if (!title) { showToast('Informe o nome da missão.'); return; }
    await saveOne(db, 'tasks', { ...existing, title, note: String(form.get('note') || '').trim(), active: true, editable: true });
    showToast('Missão atualizada.');
  } else {
    const titles = form.getAll('title').map(value => String(value || '').trim());
    const notes = form.getAll('note');
    const entries = titles.map((title, index) => ({ title, note: String(notes[index] || '').trim() })).filter(entry => entry.title);
    if (!entries.length) { showToast('Informe ao menos uma missão.'); return; }
    const baseOrder = Math.max(0, ...all.map(item => Number(item.order) || 0));
    const now = new Date().toISOString();
    for (const [index, entry] of entries.entries()) await saveOne(db, 'tasks', { id: makeLocalId('task'), ...entry, type: 'check', maxPerShift: 1, active: true, editable: true, order: baseOrder + (index + 1) * 10, createdAt: now });
    showToast(`${entries.length} missão(ões) adicionada(s).`);
  }
  renderTasks();
}

async function editTask(id) {
  const task = await getOne(db, 'tasks', id);
  if (!task) return;
  const editor = document.querySelector('#taskEditor');
  editor.open = true;
  editor.innerHTML = `<summary>Editar missão</summary>${taskFormMarkup(task)}`;
  document.querySelector('#taskForm').addEventListener('submit', addTask);
  document.querySelector('#deleteTaskEdit').addEventListener('click', () => removeTask(id));
  editor.scrollIntoView({ behavior: 'smooth', block: 'center' });
}

async function removeTask(id) {
  const task = await getOne(db, 'tasks', id);
  if (!task || !confirm(`Remover a missão “${task.title}”?`)) return;
  await deleteOne(db, 'tasks', id);
  taskPhotoQueue.delete(id);
  renderTasks();
}

async function shareTaskPhotos(taskId) {
  const task = await getOne(db, 'tasks', taskId);
  const photos = taskPhotoQueue.get(taskId) || [];
  if (!photos.length) return;
  const result = await shareFiles(photos.map(photo => photo.file), `Missão ${task?.title || ''}✅`);
  if (result.shared) {
    taskPhotoQueue.delete(taskId);
    showToast('Compartilhamento aberto. Escolha o WhatsApp e o grupo.');
    renderTasks();
  } else if (result.cancelled) showToast('Compartilhamento cancelado; as fotos continuam na lista.');
  else showToast('Não foi possível compartilhar em lote. Use ↓ para baixar fotos individualmente; a lista foi mantida.');
}

async function renderHistory() {
  const shifts = (await getAll(db, 'shifts')).sort((a, b) => String(b.date).localeCompare(String(a.date)) || String(b.createdAt).localeCompare(String(a.createdAt)));
  main.innerHTML = `${pageHeading('Histórico')}<section class="card backup-card"><h2>Backup</h2><p>Plantões, projeções, rotas e missões. Fotos ficam fora.</p><div class="action-row"><button type="button" id="exportBackup" class="secondary">Exportar</button><label class="quiet import-label">Importar<input id="importBackup" class="sr-only" type="file" accept="application/json,.json"></label></div></section>
    <section class="card history-card"><h2>Plantões salvos <span class="tag">${shifts.length}</span></h2>${shifts.length ? `<div class="list">${shifts.map(shift => `<div class="list-item history-item"><div><strong>${esc(shift.title)}</strong><small>${shift.id === activeShift?.id ? 'Aberto agora' : shiftTypeLabel(shift.type)}</small></div><button type="button" class="secondary small-button" data-open-shift="${esc(shift.id)}">Abrir</button></div>`).join('')}</div>` : '<div class="empty">Nenhum plantão salvo.</div>'}</section><p class="footer-note">Dados locais neste aparelho.</p>`;
  document.querySelector('#exportBackup').addEventListener('click', async () => {
    const backup = await exportBackup(db);
    const blob = new Blob([JSON.stringify(backup, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `plano-de-chao-backup-${localDateISO()}.json`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 10000);
    showToast('Backup exportado.');
  });
  document.querySelector('#importBackup').addEventListener('change', async event => {
    const file = event.target.files?.[0];
    if (!file) return;
    try {
      const counts = await importBackup(db, await file.text());
      await seedIfEmpty(db, ROUTE_SEED, TASK_SEED);
      await loadCategories();
      await loadActiveShift();
      showToast(`Importado: ${counts.shifts} plantão(ões), ${counts.routes} rotas, ${counts.tasks} missões.`);
      renderHistory();
    } catch (error) {
      showToast(error.message || 'Backup inválido.');
    }
    event.target.value = '';
  });
  document.querySelectorAll('[data-open-shift]').forEach(button => button.addEventListener('click', async () => {
    const shift = await getOne(db, 'shifts', button.dataset.openShift);
    if (!shift) return;
    activeShift = shift;
    projectionEditing = false;
    localStorage.setItem(ACTIVE_KEY, shift.id);
    currentView = 'shift';
    render();
  }));
}

function updateNetworkBadge() {
  const badge = document.querySelector('#networkBadge');
  const online = navigator.onLine;
  badge.textContent = online ? 'Online' : 'Offline';
  badge.classList.toggle('offline', !online);
}

async function start() {
  try {
    db = await openDatabase();
    await seedIfEmpty(db, ROUTE_SEED, TASK_SEED);
    await loadCategories();
    await loadActiveShift();
    document.querySelectorAll('.nav-button').forEach(button => button.addEventListener('click', () => navTo(button.dataset.view)));
    window.addEventListener('online', updateNetworkBadge);
    window.addEventListener('offline', updateNetworkBadge);
    updateNetworkBadge();
    render();
    if ('serviceWorker' in navigator && location.protocol !== 'file:') navigator.serviceWorker.register('./sw.js').catch(() => {});
  } catch (error) {
    main.innerHTML = `${pageHeading('Erro ao abrir')}<section class="card notice">${esc(error.message)} <button type="button" class="quiet" data-view="shift">Voltar</button></section>`;
    bindViewButtons();
  }
}

start();
