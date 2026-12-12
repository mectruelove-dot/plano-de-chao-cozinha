import { openDatabase, getAll, getOne, saveOne, saveMany, deleteOne, seedIfEmpty, exportBackup, importBackup, previewBackup, moveToTrash, restoreFromTrash, purgeExpiredTrash } from './db.js';
import { DEFAULT_LAUNCH_CONFIG, DEFAULT_ROUTE_CATEGORIES, ROUTE_SEED, TASK_CATEGORIES, TASK_SEED, DOUBLE_CHECK_LISTS } from './data.js';
import { createShiftRecord, localDateISO, dateLabel, shortTimeLabel, previousWeekThursdayISO, HOUR_BLOCKS, filterRouteItems, matchesSearch, normalizeRouteItem, createLaunchBatch, normalizeLaunchConfig, normalizeLaunchHistory, normalizeTaskCategory, filterTasksByStatus, normalizeTaskPlanning, filterTasksByDate, filterTasksWithPendingPhoto, reorderWithinCategory, isCopyableTaskNote, normalizePhotoCaptionTemplates, resolvePhotoCaption, DEFAULT_REPORT_TEMPLATE, normalizeReportTemplate, buildReportText, classifyReportMetric, hasInvalidReportMetrics, normalizeDoubleCheckEntry, summarizeBackupRecords, backupNeedsAttention, photoSessionLabel, photoStatusLabel } from './model.js';
import { shareFiles, downloadFile, downloadFiles } from './photos.js';
import { normalizeTheme, nextTheme, themeLabel } from './theme.js';
import { trashRecordLabel } from './trash.js';
import { buildPreferencesExport, parsePreferencesExport } from './preferences.js';

const ACTIVE_KEY = 'plano-cozinha-active-shift';
const APP_VERSION = '20';
const CACHE_VERSION = 'v21';
const ALL_AREAS = '__all__';
const main = document.querySelector('#appMain');
const toastEl = document.querySelector('#toast');
let db;
let activeShift = null;
let currentView = 'shift';
let routeFilter = 'Cozinha';
let routeSearch = '';
let routeCategories = [...DEFAULT_ROUTE_CATEGORIES];
let launchConfig = null;
let activeLaunchCategory = 'waste-incomplete';
let taskFilter = 'Cozinha';
let taskStatusFilter = 'all';
let taskDateFilter = 'all';
let taskPhotoFilter = false;
let taskSearch = '';
let doubleCheckListName = 'Estoque seco';
let toastTimer;
let projectionEditing = false;
let reportTemplate = null;
let reportDraft = null;
let reportDraftOwner = null;
let reportTemplateEditDraft = null;
let reportMode = 'home';
let reportDraftSaveTimer;
const routePhotoQueue = new Map();
const taskPhotoQueue = new Map();
const wastePhotoQueue = new Map();
const photoPreviewUrls = [];
let photoCaptionTemplates = {};
let themePreference = 'system';
let appearancePreference = { textSize: 'normal', density: 'comfortable', reducedMotion: false, colorfulBackground: true };
const BACKUP_STATUS_ID = 'backup-status';
let swRegistration = null;

const esc = value => String(value ?? '').replace(/[&<>"']/g, character => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[character]);
const shiftTypeLabel = type => type === 'day' ? 'Diurno' : 'Noturno';
const makeLocalId = prefix => `${prefix}-${globalThis.crypto?.randomUUID?.() || `${Date.now()}-${Math.random().toString(16).slice(2)}`}`;

function previousThursdayLabel(date = new Date()) {
  const [year, month, day] = previousWeekThursdayISO(date).split('-').map(Number);
  return new Date(year, month - 1, day).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric' });
}

function showToast(message) {
  toastEl.replaceChildren(document.createTextNode(message));
  toastEl.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toastEl.classList.remove('show'), 3000);
}

function showUndoToast(message, onUndo) {
  toastEl.replaceChildren(document.createTextNode(message));
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'toast-undo';
  button.textContent = 'Desfazer';
  button.addEventListener('click', async () => {
    clearTimeout(toastTimer);
    toastEl.classList.remove('show');
    try { await onUndo(); }
    catch { showToast('Não foi possível desfazer. Tente pela lixeira, se o item foi removido.'); }
  }, { once: true });
  toastEl.append(button);
  toastEl.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toastEl.classList.remove('show'), 6000);
}

function applyTheme() {
  document.documentElement.dataset.theme = themePreference;
  document.documentElement.style.colorScheme = themePreference === 'system' ? 'light dark' : themePreference;
  const button = document.querySelector('#themeToggle');
  if (!button) return;
  const label = `Tema: ${themeLabel(themePreference)}`;
  button.title = label;
  button.setAttribute('aria-label', `${label}. Toque para alternar.`);
}

async function loadTheme() {
  const setting = await getOne(db, 'settings', 'theme');
  themePreference = normalizeTheme(setting?.value);
  applyTheme();
}

function applyAppearance() {
  const root = document.documentElement;
  root.dataset.textSize = appearancePreference.textSize;
  root.dataset.density = appearancePreference.density;
  root.dataset.colorTone = appearancePreference.colorfulBackground ? 'colorful' : 'quiet';
  root.dataset.reducedMotion = String(appearancePreference.reducedMotion);
}

async function loadAppearance() {
  const saved = await getOne(db, 'settings', 'appearance');
  appearancePreference = { ...appearancePreference, ...(saved?.value || {}) };
  applyAppearance();
}

async function getBackupSnapshot() {
  const data = {};
  for (const name of ['shifts', 'routes', 'tasks', 'settings', 'photos', 'trash']) data[name] = await getAll(db, name);
  return summarizeBackupRecords(data);
}

async function getBackupStatus() {
  return (await getOne(db, 'settings', BACKUP_STATUS_ID))?.value || null;
}

function backupDateLabel(value) {
  if (!value) return 'Ainda não foi gerado neste aparelho.';
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? 'Data não reconhecida.' : date.toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' });
}

function backupSizeLabel(value) {
  let bytes = Number(value);
  if (!Number.isFinite(bytes) || bytes < 0) return 'Tamanho não registrado em backups antigos.';
  const units = ['B', 'KB', 'MB', 'GB'];
  let unit = 0;
  while (bytes >= 1024 && unit < units.length - 1) { bytes /= 1024; unit++; }
  return `${bytes.toLocaleString('pt-BR', { maximumFractionDigits: 1 })} ${units[unit]}`;
}

async function saveBackupFile(blob, fileName) {
  if (typeof window.showSaveFilePicker === 'function') {
    const handle = await window.showSaveFilePicker({ suggestedName: fileName, types: [{ description: 'Backup JSON', accept: { 'application/json': ['.json'] } }] });
    const writable = await handle.createWritable();
    await writable.write(blob);
    await writable.close();
    return 'seletor';
  }
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
  return 'download';
}

function bindThemeToggle() {
  const button = document.querySelector('#themeToggle');
  if (!button || button.dataset.bound) return;
  button.dataset.bound = 'true';
  button.addEventListener('click', async () => {
    themePreference = nextTheme(themePreference);
    applyTheme();
    await saveOne(db, 'settings', { id: 'theme', value: themePreference });
    showToast(`Tema ${themeLabel(themePreference).toLowerCase()} ativado.`);
  });
  applyTheme();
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

async function loadLaunchConfig() {
  const setting = await getOne(db, 'settings', 'launch-config');
  launchConfig = normalizeLaunchConfig(setting?.value, DEFAULT_LAUNCH_CONFIG);
  if (!setting) await saveOne(db, 'settings', { id: 'launch-config', value: launchConfig });
  const active = launchConfig.categories.find(category => category.id === activeLaunchCategory && category.active);
  if (!active) activeLaunchCategory = launchConfig.categories.find(category => category.active)?.id || launchConfig.categories[0]?.id || '';
}

async function saveLaunchConfig(next) {
  launchConfig = normalizeLaunchConfig(next, DEFAULT_LAUNCH_CONFIG);
  await saveOne(db, 'settings', { id: 'launch-config', value: launchConfig });
}

async function loadPhotoCaptionTemplates() {
  const setting = await getOne(db, 'settings', 'photo-captions');
  photoCaptionTemplates = normalizePhotoCaptionTemplates(setting?.value);
}

async function loadReportTemplate() {
  const setting = await getOne(db, 'settings', 'report-template');
  reportTemplate = normalizeReportTemplate(setting?.value || DEFAULT_REPORT_TEMPLATE);
  const storedVersion = Number(setting?.value?.version) || 0;
  if (!setting || storedVersion < reportTemplate.version) {
    await saveOne(db, 'settings', { id: 'report-template', value: reportTemplate });
  }
}

function createReportDraft() {
  const today = new Date();
  return {
    values: {},
    includeSections: { 'last-hour': true, day: true, shift: true, month: false },
    includeOther: true,
    monthStart: '1',
    monthEnd: today.getDate() > 1 ? String(today.getDate() - 1) : ''
  };
}

function normalizeReportDraft(value) {
  const source = value && typeof value === 'object' && !Array.isArray(value) ? value : {};
  const blank = createReportDraft();
  return {
    ...blank,
    ...source,
    values: source.values && typeof source.values === 'object' && !Array.isArray(source.values) ? { ...source.values } : {},
    includeSections: source.includeSections && typeof source.includeSections === 'object' && !Array.isArray(source.includeSections) ? { ...blank.includeSections, ...source.includeSections } : { ...blank.includeSections },
    includeOther: typeof source.includeOther === 'boolean' ? source.includeOther : true
  };
}

async function loadReportDraft() {
  const owner = activeShift?.id || '';
  const saved = activeShift ? activeShift.reportDraft : (await getOne(db, 'settings', 'report-draft'))?.value;
  reportDraft = normalizeReportDraft(saved);
  reportDraftOwner = owner;
}

async function saveReportDraft() {
  if (!reportDraft) return;
  if (activeShift) {
    await saveShift({ reportDraft });
    reportDraftOwner = activeShift.id;
  } else {
    await saveOne(db, 'settings', { id: 'report-draft', value: reportDraft });
    reportDraftOwner = '';
  }
}

function reportDraftHasData(draft = reportDraft) {
  return Boolean(draft && (
    Object.values(draft.values || {}).some(value => String(value ?? '').trim())
  ));
}

async function savePhotoCaptionTemplate(key, caption) {
  photoCaptionTemplates = { ...photoCaptionTemplates, [key]: String(caption ?? '') };
  await saveOne(db, 'settings', { id: 'photo-captions', value: photoCaptionTemplates });
}

function photoCaptionMarkup(key, fallback) {
  const caption = resolvePhotoCaption(key, fallback, photoCaptionTemplates);
  return `<div class="photo-caption-editor"><label><span>Mensagem que acompanha as fotos</span><textarea rows="2" data-photo-caption="${esc(key)}">${esc(caption)}</textarea></label><button type="button" class="secondary small-button" data-photo-caption-save="${esc(key)}">Salvar padrão</button></div>`;
}

function photoCaptionValue(key, fallback) {
  const field = [...document.querySelectorAll('[data-photo-caption]')].find(input => input.dataset.photoCaption === key);
  return field ? field.value : resolvePhotoCaption(key, fallback, photoCaptionTemplates);
}

function bindPhotoCaptionEditors() {
  document.querySelectorAll('[data-photo-caption-save]').forEach(button => button.addEventListener('click', async () => {
    const field = button.closest('.photo-caption-editor')?.querySelector('[data-photo-caption]');
    if (!field) return;
    try {
      await savePhotoCaptionTemplate(field.dataset.photoCaption, field.value);
      showToast('Mensagem padrão salva.');
    } catch {
      showToast('Não foi possível salvar a mensagem neste aparelho.');
    }
  }));
}

async function persistPhotoCaptionBeforeShare(key, caption) {
  try {
    await savePhotoCaptionTemplate(key, caption);
    return true;
  } catch {
    showToast('A mensagem padrão não foi salva; tentando compartilhar as fotos mesmo assim.');
    return true;
  }
}

function launchCategory(id = activeLaunchCategory) {
  return launchConfig?.categories.find(category => category.id === id) || null;
}

function pageHeading(title) {
  return `<h1 class="page-title">${esc(title)}</h1>`;
}

function quickLinksMarkup(summary = {}) {
  return `<section class="card shortcut-card"><h2>Acesso rápido</h2><div class="shortcut-list">
    <button type="button" class="summary-link" data-view="routes"><span>Validades</span><strong>${summary.routeDone || 0}/${summary.routeTotal || 0}</strong></button>
    <button type="button" class="summary-link" data-view="tasks"><span>Tarefas</span><strong>${summary.taskDone || 0}/${summary.taskTotal || 0}</strong></button>
    <button type="button" class="summary-link" data-view="launches"><span>Lançamentos</span><strong>${summary.launchCount || 0} no plantão</strong></button>
    <button type="button" class="summary-link" data-view="reports"><span>Relatórios</span><strong>›</strong></button>
    <button type="button" class="summary-link" data-view="history"><span>Histórico</span><strong>›</strong></button>
  </div></section>`;
}

function closeTopMenu() {
  const menu = document.querySelector('#topMenu');
  const toggle = document.querySelector('#topMenuToggle');
  if (menu) menu.hidden = true;
  toggle?.setAttribute('aria-expanded', 'false');
}

function bindTopMenu() {
  const menu = document.querySelector('#topMenu');
  const toggle = document.querySelector('#topMenuToggle');
  if (!menu || !toggle || toggle.dataset.bound) return;
  toggle.dataset.bound = 'true';
  toggle.addEventListener('click', () => {
    menu.hidden = !menu.hidden;
    toggle.setAttribute('aria-expanded', String(!menu.hidden));
  });
  document.addEventListener('click', event => {
    if (!event.target.closest('.topbar-actions')) closeTopMenu();
  });
  document.addEventListener('keydown', event => {
    if (event.key === 'Escape') closeTopMenu();
  });
}

function navTo(view) {
  currentView = view;
  closeTopMenu();
  document.querySelectorAll('.nav-button').forEach(button => button.classList.toggle('active', button.dataset.view === view));
  render();
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

function bindViewButtons() {
  document.querySelectorAll('[data-view]').forEach(button => {
    if (button.classList.contains('nav-button') || button.dataset.boundView) return;
    button.dataset.boundView = 'true';
    button.addEventListener('click', () => navTo(button.dataset.view));
  });
}

function shiftFormMarkup() {
  return `<form id="newShiftForm" class="card stack">
    <div class="field"><label for="shiftDate">Data do plantão</label><input id="shiftDate" name="date" type="date" value="${localDateISO()}" required></div>
    <fieldset class="field fieldset-clean"><legend>Tipo do plantão</legend><div class="segmented"><label><input type="radio" name="type" value="day" required><span>Diurno</span></label><label><input type="radio" name="type" value="night"><span>Noturno</span></label></div></fieldset>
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

function doubleCheckEntries(listName) {
  const saved = activeShift?.doubleChecks?.[listName] || {};
  return (DOUBLE_CHECK_LISTS[listName] || []).map(item => normalizeDoubleCheckEntry({ item, ...(saved[item] || {}) }));
}

function doubleCheckMarkup() {
  const entries = doubleCheckEntries(doubleCheckListName);
  const done = entries.filter(entry => entry.checked).length;
  const tabs = Object.keys(DOUBLE_CHECK_LISTS).map(name => `<button type="button" data-double-check-list="${esc(name)}" class="${name === doubleCheckListName ? 'selected' : ''}">${esc(name)}</button>`).join('');
  const rows = entries.length ? entries.map(entry => `<div class="double-check-row"><span class="double-check-item">${esc(entry.item)}</span><input class="double-check-date" data-double-check-field="date" data-double-check-item="${esc(entry.item)}" inputmode="numeric" maxlength="8" placeholder="DD/MM/AA" value="${esc(entry.date || '')}" aria-label="Validade de ${esc(entry.item)}"></div>`).join('') : '<p class="muted-note">Lista reservada para você cadastrar os itens desta câmara.</p>';
  return `<section class="card double-check-card"><div class="row"><div><h2>Dupla Checagem</h2><p>Validade preenchida = conferido · ${done}/${entries.length}</p></div><span class="tag">Missão</span></div><div class="double-check-tabs">${tabs}</div>${entries.length ? '<div class="double-check-head"><span>Produto</span><span>Validade (DD/MM/AA)</span></div>' : ''}<div class="double-check-list">${rows}</div></section>`;
}

function bindDoubleCheck() {
  document.querySelectorAll('[data-double-check-list]').forEach(button => button.addEventListener('click', () => { doubleCheckListName = button.dataset.doubleCheckList; renderDoubleCheck(); }));
  document.querySelectorAll('[data-double-check-field]').forEach(input => input.addEventListener('input', async () => {
    const item = input.dataset.doubleCheckItem;
    const list = { ...(activeShift.doubleChecks?.[doubleCheckListName] || {}) };
    const current = normalizeDoubleCheckEntry({ item, ...(list[item] || {}) });
    const digits = input.value.replace(/\D/g, '').slice(0, 6);
    input.value = digits.length > 4 ? `${digits.slice(0, 2)}/${digits.slice(2, 4)}/${digits.slice(4)}` : digits.length > 2 ? `${digits.slice(0, 2)}/${digits.slice(2)}` : digits;
    list[item] = normalizeDoubleCheckEntry({ ...current, date: input.value });
    await saveShift({ doubleChecks: { ...(activeShift.doubleChecks || {}), [doubleCheckListName]: list } });
    if (input.value.length === 8) showToast('Validade conferida e salva.');
  }));
}

async function renderDoubleCheck() {
  if (!activeShift) {
    main.innerHTML = `${pageHeading('Dupla Checagem')}${noShiftCard()}`;
    bindViewButtons();
    return;
  }
  main.innerHTML = `${pageHeading('Dupla Checagem')}${doubleCheckMarkup()}`;
  bindDoubleCheck();
}

function projectionFormMarkup(projection = {}) {
  const areas = ['Cozinha', 'Balcão', 'Drive-Thru', 'McDelivery'];
  const legacy = projectionValues(projection);
  const values = projection.areas && typeof projection.areas === 'object' ? projection.areas : { Cozinha: legacy };
  const isSaved = activeShift?.projectionSaved === true || areas.some(area => projectionHasValues(values[area] || {}));
  if (isSaved && !projectionEditing) {
    return `<section class="card projection-summary"><div class="row"><h2>Horários de pico</h2><span class="tag">4 áreas</span></div><div class="projection-area-grid">${areas.map(area => { const value = values[area] || {}; return `<div class="projection-area"><strong>${esc(area)}</strong><span>${esc(value.peakRange || '—')}</span><small>GC ${esc(value.gcs || '—')} · Prod. ${esc(value.products || '—')} · Pessoas ${esc(value.people || '—')}</small></div>`; }).join('')}</div><button type="button" id="editProjection" class="quiet small-button">Editar</button></section>`;
  }
  const rows = areas.map(area => { const value = values[area] || {}; const areaOptions = HOUR_BLOCKS.map(range => `<option value="${range}" ${value.peakRange === range ? 'selected' : ''}>${range}</option>`).join(''); return `<div class="projection-area-form"><strong>${esc(area)}</strong><select name="peakRange-${esc(area)}" aria-label="Horário de pico ${esc(area)}"><option value="">Hora</option>${areaOptions}</select><input name="gcs-${esc(area)}" type="number" min="0" inputmode="numeric" placeholder="GC" value="${esc(value.gcs || '')}"><input name="products-${esc(area)}" type="number" min="0" inputmode="numeric" placeholder="Prod." value="${esc(value.products || '')}"><input name="people-${esc(area)}" type="number" min="0" inputmode="numeric" placeholder="Pessoas" value="${esc(value.people || '')}"></div>`; }).join('');
  return `<form id="projectionForm" class="card projection-form"><h2>Horários de pico</h2><div class="projection-area-forms">${rows}</div><div class="projection-actions"><button class="primary" type="submit">Salvar</button>${isSaved ? '<button type="button" id="cancelProjectionEdit" class="quiet">Cancelar</button>' : ''}</div></form>`;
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
    const areas = {};
    for (const area of ['Cozinha', 'Balcão', 'Drive-Thru', 'McDelivery']) {
      const peakRange = String(form.get(`peakRange-${area}`) || '');
      const [start = '', end = ''] = peakRange.split(' - ');
      areas[area] = { peakRange, gcs: String(form.get(`gcs-${area}`) || ''), products: String(form.get(`products-${area}`) || ''), people: String(form.get(`people-${area}`) || ''), peakStart: start ? `${start}:00` : '', peakEnd: end ? `${end}:00` : '' };
    }
    await saveShift({ projection: {
      ...(activeShift.projection || {}),
      areas,
      ...areas.Cozinha
    }, projectionSaved: true });
    projectionEditing = false;
    showToast('Salvo.');
    render();
  });
}

function render() {
  clearPhotoPreviewUrls();
  document.querySelectorAll('.nav-button').forEach(button => button.classList.toggle('active', button.dataset.view === currentView));
  if (currentView === 'shift') renderShift();
  else if (currentView === 'kitchen') { currentView = 'shift'; renderShift(); }
  else if (currentView === 'launches') renderLaunches();
  else if (currentView === 'routes') renderRoutes();
  else if (currentView === 'tasks') renderTasks();
  else if (currentView === 'double-check') renderDoubleCheck();
  else if (currentView === 'reports') renderReports();
  else if (currentView === 'settings') renderSettings();
  else if (currentView === 'trash') renderTrash();
  else renderHistory();
}

async function renderSettings() {
  const themes = [['system', 'Sistema'], ['light', 'Claro'], ['dark', 'Escuro']];
  const lastUpdateCheck = await getOne(db, 'settings', 'last-update-check');
  const profile = (await getOne(db, 'settings', 'profile'))?.value || {};
  const workerStatus = navigator.serviceWorker?.controller ? 'Service worker ativo neste aparelho.' : 'O modo PWA ainda não está ativo.';
  main.innerHTML = `${pageHeading('Configurações')}
    <section class="card">
      <h2>Aparência</h2>
      <p>Escolha como o app aparece. A preferência fica salva neste aparelho.</p>
      <div class="field">
        <label for="settingsTheme">Tema</label>
        <select id="settingsTheme">
          ${themes.map(([value, label]) => `<option value="${value}"${themePreference === value ? ' selected' : ''}>${label}</option>`).join('')}
        </select>
      </div>
      <div class="field"><label for="settingsTextSize">Tamanho do texto</label><select id="settingsTextSize"><option value="normal" ${appearancePreference.textSize === 'normal' ? 'selected' : ''}>Padrão</option><option value="large" ${appearancePreference.textSize === 'large' ? 'selected' : ''}>Maior</option><option value="largest" ${appearancePreference.textSize === 'largest' ? 'selected' : ''}>Grande</option></select></div>
      <div class="field"><label for="settingsDensity">Espaçamento</label><select id="settingsDensity"><option value="comfortable" ${appearancePreference.density === 'comfortable' ? 'selected' : ''}>Confortável</option><option value="compact" ${appearancePreference.density === 'compact' ? 'selected' : ''}>Compacto</option></select></div>
      <label class="task-option"><input id="settingsColorfulBackground" type="checkbox" ${appearancePreference.colorfulBackground ? 'checked' : ''}>Fundo colorido</label>
      <label class="task-option"><input id="settingsReducedMotion" type="checkbox" ${appearancePreference.reducedMotion ? 'checked' : ''}>Reduzir movimentos</label>
      <div class="appearance-preview" aria-label="Prévia de contraste"><strong>Prévia</strong><span>Texto de exemplo</span><button type="button" class="primary small-button">Botão principal</button><button type="button" class="secondary small-button">Ação secundária</button></div>
    </section>
    <section class="card">
      <h2>Perfil da operação</h2><p>Opcional. Fica neste aparelho e não cria uma conta.</p>
      <div class="field"><label for="settingsProfileRole">Seu nome ou função</label><input id="settingsProfileRole" maxlength="80" value="${esc(profile.role || '')}" placeholder="Ex.: Coordenação"></div>
      <div class="field"><label for="settingsStoreName">Nome da loja</label><input id="settingsStoreName" maxlength="100" value="${esc(profile.storeName || '')}" placeholder="Opcional"></div>
      <button type="button" class="secondary small-button" id="saveSettingsProfile">Salvar perfil</button>
    </section>
    <section class="card">
      <h2>Organização</h2><p>Edite cada lista na tela em que ela é usada.</p>
      <div class="action-row"><button type="button" class="secondary small-button" data-view="routes">Rotas e filtros</button><button type="button" class="secondary small-button" data-view="tasks">Categorias de tarefas</button><button type="button" class="secondary small-button" data-view="launches">Tipos e opções de lançamento</button><button type="button" class="secondary small-button" data-view="reports">Modelo de relatório</button></div>
    </section>
    <section class="card">
      <h2>Dados e backup</h2>
      <p>Seus dados ficam salvos neste aparelho. Para manter uma cópia fora dele, gere e salve um backup.</p>
      <button type="button" class="secondary" id="openBackupSettings" data-view="history">Abrir histórico e backup</button>
      <div class="action-row"><button type="button" class="secondary small-button" id="exportPreferences">Exportar preferências</button><label class="quiet small-button import-label">Importar preferências<input id="importPreferences" class="sr-only" type="file" accept="application/json,.json"></label></div>
      <p>Importar preferências pode atualizar as opções salvas. Dados do plantão e fotos não serão alterados.</p>
      <button type="button" class="quiet small-button" id="restorePreferencesDefaults">Restaurar preferências padrão</button>
    </section>
    <section class="card">
      <h2>Atualização do app</h2>
      <p>Versão ${APP_VERSION} · cache ${CACHE_VERSION}. ${esc(navigator.onLine ? 'Online' : 'Offline')} · ${esc(workerStatus)}</p>
      <p>Última verificação: ${esc(backupDateLabel(lastUpdateCheck?.value))}</p>
      <button type="button" class="secondary" id="checkForUpdate">Verificar atualização</button>
    </section>
    <section class="card">
      <h2>Sobre</h2>
      <p>O Plano de Chão ajuda a organizar o plantão e não exige conta. Versão ${APP_VERSION}.</p><a href="mailto:?subject=Feedback%20do%20Plano%20de%20Ch%C3%A3o&body=Descreva%20sua%20sugest%C3%A3o%20ou%20problema%3A%0A" class="secondary small-button">Preparar feedback por e-mail</a>
    </section>`;

  const themeSelect = main.querySelector('#settingsTheme');
  themeSelect.addEventListener('change', async () => {
    themePreference = normalizeTheme(themeSelect.value);
    applyTheme();
    try {
      await saveOne(db, 'settings', { id: 'theme', value: themePreference });
      showToast(`Tema ${themeLabel(themePreference).toLowerCase()} ativado.`);
    } catch {
      showToast('Não foi possível salvar o tema neste aparelho.');
    }
  });
  const saveAppearance = async () => {
    appearancePreference = {
      textSize: main.querySelector('#settingsTextSize').value,
      density: main.querySelector('#settingsDensity').value,
      colorfulBackground: main.querySelector('#settingsColorfulBackground').checked,
      reducedMotion: main.querySelector('#settingsReducedMotion').checked
    };
    applyAppearance();
    try { await saveOne(db, 'settings', { id: 'appearance', value: appearancePreference }); showToast('Aparência salva neste aparelho.'); }
    catch { showToast('Não foi possível salvar as preferências.'); }
  };
  ['#settingsTextSize', '#settingsDensity', '#settingsColorfulBackground', '#settingsReducedMotion'].forEach(selector => main.querySelector(selector).addEventListener('change', saveAppearance));
  main.querySelector('#saveSettingsProfile').addEventListener('click', async () => {
    const value = { role: main.querySelector('#settingsProfileRole').value.trim(), storeName: main.querySelector('#settingsStoreName').value.trim() };
    try { await saveOne(db, 'settings', { id: 'profile', value }); showToast('Perfil salvo neste aparelho.'); }
    catch { showToast('Não foi possível salvar o perfil.'); }
  });
  main.querySelector('#openBackupSettings').addEventListener('click', () => navTo('history'));
  main.querySelector('#exportPreferences').addEventListener('click', async () => {
    try {
      const data = buildPreferencesExport(await getAll(db, 'settings'));
      const url = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }));
      const link = document.createElement('a');
      link.href = url;
      link.download = `plano-de-chao-preferencias-${localDateISO()}.json`;
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 10000);
      showToast('Arquivo de preferências baixado.');
    } catch { showToast('Não foi possível exportar as preferências.'); }
  });
  main.querySelector('#importPreferences').addEventListener('change', async event => {
    const file = event.target.files?.[0];
    if (!file) return;
    try {
      const parsed = parsePreferencesExport(await file.text());
      if (!confirm(`Importar ${parsed.preferences.length} preferência(s)? Opções com o mesmo nome serão atualizadas. Dados do plantão e fotos não serão alterados.`)) {
        showToast('Importação cancelada; nada foi alterado.');
        return;
      }
      await saveMany(db, 'settings', parsed.preferences);
      await Promise.all([loadTheme(), loadAppearance(), loadCategories(), loadLaunchConfig(), loadPhotoCaptionTemplates(), loadReportTemplate()]);
      showToast('Preferências importadas. Os registros do plantão e as fotos foram mantidos.');
      renderSettings();
    } catch (error) { showToast(error.message || 'Não foi possível importar as preferências.'); }
    finally { event.target.value = ''; }
  });
  main.querySelector('#restorePreferencesDefaults').addEventListener('click', async () => {
    if (!confirm('Restaurar aparência, perfil e opções padrão? Dados do plantão e fotos não serão alterados.')) return;
    const defaults = [
      { id: 'theme', value: 'system' },
      { id: 'appearance', value: { textSize: 'normal', density: 'comfortable', reducedMotion: false, colorfulBackground: true } },
      { id: 'profile', value: { role: '', storeName: '' } },
      { id: 'route-categories', value: [...DEFAULT_ROUTE_CATEGORIES] },
      { id: 'launch-config', value: structuredClone(DEFAULT_LAUNCH_CONFIG) },
      { id: 'photo-captions', value: normalizePhotoCaptionTemplates({}) },
      { id: 'report-template', value: structuredClone(DEFAULT_REPORT_TEMPLATE) },
      { id: 'trash-retention', value: 0 }
    ];
    try {
      await saveMany(db, 'settings', defaults);
      await Promise.all([loadTheme(), loadAppearance(), loadCategories(), loadLaunchConfig(), loadPhotoCaptionTemplates(), loadReportTemplate()]);
      showToast('Preferências padrão restauradas. Dados do plantão e fotos foram mantidos.');
      renderSettings();
    } catch { showToast('Não foi possível restaurar as preferências.'); }
  });
  main.querySelector('#checkForUpdate').addEventListener('click', async () => {
    const checkedAt = new Date().toISOString();
    try {
      if (!navigator.onLine) { showToast('Conecte-se à internet para verificar atualizações.'); return; }
      if (!swRegistration) { showToast('O serviço de atualização ainda não está disponível.'); return; }
      await swRegistration.update();
      await saveOne(db, 'settings', { id: 'last-update-check', value: checkedAt });
      if (swRegistration.waiting) showUpdateBanner(swRegistration);
      else showToast('Verificação concluída. Você está usando a versão disponível.');
      renderSettings();
    } catch {
      showToast('Não foi possível verificar agora. Tente novamente com internet.');
    }
  });
}

function reportHomeCardMarkup() {
  const actions = reportMode === 'edit' ? '' : '<div class="action-row"><button type="button" class="secondary small-button" data-report-new>Novo relatório</button><button type="button" class="quiet small-button" data-report-edit>Editar modelo</button></div>';
  return `<section class="card shift-card report-home-card"><div><strong>${esc(reportTemplate.displayTitle)}</strong><span>${esc(reportTemplate.reportHeading)}</span></div>${actions}</section>`;
}

function reportSectionHeading(section) {
  return section.id === 'shift' && activeShift ? `${section.title} ${shiftTypeLabel(activeShift.type)}` : section.title;
}

function reportMetricStatusText(status) {
  if (status === 'missing') return 'Sem acesso❌';
  if (status === 'pass') return '✅';
  if (status === 'fail') return '❌';
  return 'Formato inválido';
}

function reportValueFieldMarkup(field, scope = 'other') {
  const key = scope === 'other' ? field.id : `${scope}:${field.id}`;
  const value = reportDraft.values?.[key] ?? '';
  const suffix = field.prefix ? ` (${field.prefix.trim()})` : '';
  const secondsMetric = Number.isFinite(field.maxSeconds);
  const percentageMetric = field.metricType === 'percentage' && Number.isFinite(field.minPercent);
  const numericMetric = secondsMetric || percentageMetric;
  const placeholder = percentageMetric ? 'Ex.: 100%' : secondsMetric ? (field.timeFormat === 'duration' ? 'Ex.: 4:18' : `Ex.: ${field.maxSeconds}`) : '';
  return `<label class="field report-value-field"><span>${esc(field.label + suffix)}</span><input type="text" data-report-value="${esc(key)}" value="${esc(value)}" ${placeholder ? `placeholder="${placeholder}"` : ''} autocomplete="off"></label>`;
}
function reportSectionFormMarkup(section) {
  const configured = reportDraft.includeSections?.[section.id];
  const included = typeof configured === 'boolean' ? configured : !section.optional;
  const period = section.dateRange ? `<div class="report-period-row"><label class="field"><span>De (dia)</span><input type="number" min="1" max="31" inputmode="numeric" data-report-month="start" value="${esc(reportDraft.monthStart)}"></label><label class="field"><span>Até (dia)</span><input type="number" min="1" max="31" inputmode="numeric" data-report-month="end" value="${esc(reportDraft.monthEnd)}"></label></div>` : '';
  const fields = section.fields.map(field => reportValueFieldMarkup(field, section.id)).join('');
  return `<section class="card report-section"><h2>${esc(reportSectionHeading(section))}</h2><label class="report-include-toggle"><input type="checkbox" data-report-section-toggle="${esc(section.id)}" ${included ? 'checked' : ''}><span>Incluir esta seção no relatório</span></label>${included ? `${period}<div class="report-fields">${fields || '<p class="muted-note">Nenhum campo configurado.</p>'}</div>` : '<p class="muted-note">Esta seção não aparecerá no COPY enquanto estiver desmarcada.</p>'}</section>`;
}

function reportFormMarkup() {
  const sections = reportTemplate.sections.map(reportSectionFormMarkup).join('');
  const otherFields = reportTemplate.otherFields.map(field => reportValueFieldMarkup(field, 'other')).join('');
  const otherIncluded = reportDraft.includeOther !== false;
  const text = buildReportText(reportTemplate, reportDraft, { shiftLabel: activeShift ? shiftTypeLabel(activeShift.type) : '' });
  const todos = reportTemplate.footer.trim() ? `<label class="report-include-toggle"><input type="checkbox" data-report-todos ${(reportDraft.includeTodos ?? reportTemplate.includeTodos) ? 'checked' : ''}><span>Incluir ${esc(reportTemplate.footer)}</span></label>` : '';
  return `<section class="card report-compose-card"><div class="row"><h2>Novo relatório</h2><button type="button" class="quiet small-button" data-report-back>Voltar</button></div></section>${sections}<section class="card report-section"><h2>${esc(reportTemplate.otherTitle)}</h2><label class="report-include-toggle"><input type="checkbox" data-report-other-toggle ${otherIncluded ? 'checked' : ''}><span>Incluir esta seção no relatório</span></label>${otherIncluded ? `<div class="report-fields">${otherFields || '<p class="muted-note">Nenhum campo configurado.</p>'}</div>${todos}` : '<p class="muted-note">Esta seção não aparecerá no COPY.</p>'}</section><section class="card report-preview-card"><h2>Prévia para copiar</h2><pre id="reportPreview" class="report-preview" aria-live="off">${esc(text)}</pre><button type="button" class="primary wide-button" id="copyReport">Copiar relatório</button></section>`;
}
function reportTemplateFieldRowMarkup(field, scope, index, count) {
  const prefix = scope === 'other' ? `<label class="field report-prefix-field"><span>Prefixo</span><input type="text" data-report-template-prefix="${esc(field.id)}" value="${esc(field.prefix || '')}"></label>` : '';
  return `<div class="report-template-field-row"><label class="field"><span>Nome do campo</span><input type="text" data-report-template-scope="${esc(scope)}" data-report-template-field="${esc(field.id)}" value="${esc(field.label)}"></label>${prefix}<div class="report-template-field-actions"><button type="button" class="icon-button" data-report-move-field="${esc(field.id)}" data-report-scope="${esc(scope)}" data-delta="-1" aria-label="Mover ${esc(field.label)} para cima" ${index === 0 ? 'disabled' : ''}>↑</button><button type="button" class="icon-button" data-report-move-field="${esc(field.id)}" data-report-scope="${esc(scope)}" data-delta="1" aria-label="Mover ${esc(field.label)} para baixo" ${index === count - 1 ? 'disabled' : ''}>↓</button><button type="button" class="danger small-button" data-report-remove-field="${esc(field.id)}" data-report-scope="${esc(scope)}">Remover</button></div></div>`;
}

function reportTemplateEditorMarkup() {
  const config = reportTemplateEditDraft;
  const sections = config.sections.map(section => `<section class="card report-template-section"><h2>${esc(section.title)}</h2><label class="field"><span>Título da seção</span><input type="text" data-report-section-title="${esc(section.id)}" value="${esc(section.title)}"></label>${section.dateRange ? '<p class="muted-note">Seção mensal: o período sugerido termina no último dia completo e pode ser alterado ao preencher o relatório.</p>' : ''}<div class="report-template-fields">${section.fields.map((field, index) => reportTemplateFieldRowMarkup(field, section.id, index, section.fields.length)).join('')}</div><button type="button" class="secondary small-button" data-report-add-field="${esc(section.id)}">Adicionar tempo</button></section>`).join('');
  const otherFields = config.otherFields.map((field, index) => reportTemplateFieldRowMarkup(field, 'other', index, config.otherFields.length)).join('');
  return `<section class="card report-template-editor"><h2>Editar modelo</h2><label class="field"><span>Título editável da aba</span><input type="text" data-report-display-title value="${esc(config.displayTitle)}" required></label><label class="field"><span>Título enviado no WhatsApp</span><input type="text" data-report-heading value="${esc(config.reportHeading)}" required></label>${sections}<button type="button" class="secondary wide-button" data-report-add-time-all>Adicionar tempo a todos os períodos</button><p class="muted-note">Cria um campo independente de última hora, dia, plantão e mês.</p><section class="card report-template-section"><h2>Outras informações</h2><label class="field"><span>Título da seção</span><input type="text" data-report-other-title value="${esc(config.otherTitle)}"></label><div class="report-template-fields">${otherFields}</div><button type="button" class="secondary small-button" data-report-add-other>Adicionar informação</button><label class="report-include-toggle"><input type="checkbox" data-report-include-todos ${config.includeTodos ? 'checked' : ''}><span>Incluir ${esc(config.footer || '@todos')}</span></label><label class="field"><span>Texto final</span><input type="text" data-report-footer value="${esc(config.footer)}"></label></section><div class="action-row"><button type="button" class="primary" data-report-template-save>Salvar modelo</button><button type="button" class="quiet" data-report-template-cancel>Cancelar</button></div></section>`;
}

function collectReportTemplateEditor() {
  const config = reportTemplateEditDraft;
  const fieldList = (scope, original) => [...document.querySelectorAll('[data-report-template-scope]')]
    .filter(input => input.dataset.reportTemplateScope === scope)
    .map(input => {
      const field = original.find(item => item.id === input.dataset.reportTemplateField) || { id: input.dataset.reportTemplateField, prefix: '' };
      const prefixInput = [...document.querySelectorAll('[data-report-template-prefix]')].find(item => item.dataset.reportTemplatePrefix === field.id);
      return { ...field, label: input.value, prefix: prefixInput?.value ?? field.prefix ?? '' };
    });
  const sections = config.sections.map(section => {
    const title = [...document.querySelectorAll('[data-report-section-title]')].find(input => input.dataset.reportSectionTitle === section.id)?.value ?? section.title;
    return { ...section, title, fields: fieldList(section.id, section.fields) };
  });
  return normalizeReportTemplate({
    ...config,
    displayTitle: document.querySelector('[data-report-display-title]')?.value ?? config.displayTitle,
    reportHeading: document.querySelector('[data-report-heading]')?.value ?? config.reportHeading,
    sections,
    otherTitle: document.querySelector('[data-report-other-title]')?.value ?? config.otherTitle,
    otherFields: fieldList('other', config.otherFields),
    includeTodos: document.querySelector('[data-report-include-todos]')?.checked === true,
    footer: document.querySelector('[data-report-footer]')?.value ?? config.footer
  });
}

function reportFieldsForScope(config, scope) {
  return scope === 'other' ? config.otherFields : config.sections.find(section => section.id === scope)?.fields || [];
}

function setReportFieldsForScope(config, scope, fields) {
  if (scope === 'other') config.otherFields = fields;
  else config.sections = config.sections.map(section => section.id === scope ? { ...section, fields } : section);
}

function bindReportTemplateEditor() {
  document.querySelector('[data-report-add-time-all]')?.addEventListener('click', () => {
    const config = collectReportTemplateEditor();
    const id = makeLocalId('report-metric');
    config.sections = config.sections.map(section => ({ ...section, fields: [...section.fields, { id, label: 'Novo tempo', prefix: '' }] }));
    reportTemplateEditDraft = config;
    renderReports();
  });
  document.querySelectorAll('[data-report-add-field]').forEach(button => button.addEventListener('click', () => {
    const config = collectReportTemplateEditor();
    const sectionId = button.dataset.reportAddField;
    const section = config.sections.find(item => item.id === sectionId);
    if (!section) return;
    section.fields.push({ id: makeLocalId('report-metric'), label: 'Novo tempo', prefix: '' });
    reportTemplateEditDraft = config;
    renderReports();
  }));
  document.querySelector('[data-report-add-other]')?.addEventListener('click', () => {
    const config = collectReportTemplateEditor();
    config.otherFields.push({ id: makeLocalId('report-field'), label: 'Nova informação', prefix: '' });
    reportTemplateEditDraft = config;
    renderReports();
  });
  document.querySelectorAll('[data-report-remove-field]').forEach(button => button.addEventListener('click', () => {
    const config = collectReportTemplateEditor();
    const scope = button.dataset.reportScope;
    const fields = reportFieldsForScope(config, scope).filter(field => field.id !== button.dataset.reportRemoveField);
    setReportFieldsForScope(config, scope, fields);
    reportTemplateEditDraft = config;
    renderReports();
  }));
  document.querySelectorAll('[data-report-move-field]').forEach(button => button.addEventListener('click', () => {
    const config = collectReportTemplateEditor();
    const scope = button.dataset.reportScope;
    const fields = reportFieldsForScope(config, scope);
    const index = fields.findIndex(field => field.id === button.dataset.reportMoveField);
    const target = index + Number(button.dataset.delta);
    if (index < 0 || target < 0 || target >= fields.length) return;
    [fields[index], fields[target]] = [fields[target], fields[index]];
    setReportFieldsForScope(config, scope, fields);
    reportTemplateEditDraft = config;
    renderReports();
  }));
  document.querySelector('[data-report-template-save]')?.addEventListener('click', async () => {
    const next = collectReportTemplateEditor();
    if (!next.displayTitle || !next.reportHeading) { showToast('Preencha os títulos do relatório.'); return; }
    try {
      reportTemplate = next;
      await saveOne(db, 'settings', { id: 'report-template', value: reportTemplate });
      reportTemplateEditDraft = null;
      reportMode = 'home';
      showToast('Modelo do relatório salvo.');
      renderReports();
    } catch {
      showToast('Não foi possível salvar o modelo neste aparelho.');
    }
  });
  document.querySelector('[data-report-template-cancel]')?.addEventListener('click', () => {
    reportTemplateEditDraft = null;
    reportMode = 'home';
    renderReports();
  });
}

function collectReportDraftFromForm() {
  const next = normalizeReportDraft(reportDraft);
  for (const input of document.querySelectorAll('[data-report-value]')) next.values[input.dataset.reportValue] = input.value;
  for (const input of document.querySelectorAll('[data-report-section-toggle]')) next.includeSections[input.dataset.reportSectionToggle] = input.checked;
  const start = document.querySelector('[data-report-month="start"]');
  const end = document.querySelector('[data-report-month="end"]');
  if (start) next.monthStart = start.value;
  if (end) next.monthEnd = end.value;
  const other = document.querySelector('[data-report-other-toggle]');
  if (other) next.includeOther = other.checked;
  const todos = document.querySelector('[data-report-todos]');
  if (todos) next.includeTodos = todos.checked;
  reportDraft = next;
  return next;
}

function scheduleReportDraftSave() {
  clearTimeout(reportDraftSaveTimer);
  reportDraftSaveTimer = setTimeout(() => saveReportDraft().catch(() => showToast('Não foi possível salvar o rascunho.')), 250);
}

function updateReportPreview() {
  const draft = collectReportDraftFromForm();
  const preview = document.querySelector('#reportPreview');
  if (preview) preview.textContent = buildReportText(reportTemplate, draft, { shiftLabel: activeShift ? shiftTypeLabel(activeShift.type) : '' });
  for (const output of document.querySelectorAll('[data-report-result]')) {
    const key = output.dataset.reportResult;
    let metric = null;
    for (const section of reportTemplate.sections) {
      const prefix = `${section.id}:`;
      if (!key.startsWith(prefix)) continue;
      metric = section.fields.find(field => field.id === key.slice(prefix.length)) || null;
      if (metric) break;
    }
    if (metric) output.textContent = `Resultado: ${reportMetricStatusText(classifyReportMetric(metric, draft.values[key]))}`;
  }
  scheduleReportDraftSave();
}

async function copyReportToClipboard() {
  const draft = collectReportDraftFromForm();
  let saved = true;
  try { await saveReportDraft(); } catch { saved = false; }
  if (hasInvalidReportMetrics(reportTemplate, draft)) {
    showToast('Corrija os tempos em formato inválido antes de copiar.');
    return;
  }
  const text = buildReportText(reportTemplate, draft, { shiftLabel: activeShift ? shiftTypeLabel(activeShift.type) : '' });
  try {
    if (navigator.clipboard?.writeText) await navigator.clipboard.writeText(text);
    else {
      const field = document.createElement('textarea');
      field.value = text;
      field.setAttribute('readonly', '');
      field.style.position = 'fixed';
      field.style.opacity = '0';
      document.body.append(field);
      field.select();
      const copied = document.execCommand('copy');
      field.remove();
      if (!copied) throw new Error('Clipboard indisponível.');
    }
    showToast(saved ? 'Relatório copiado. Cole no grupo do WhatsApp.' : 'Relatório copiado, mas o rascunho não foi salvo neste aparelho.');
  } catch {
    showToast('Não foi possível copiar; selecione o texto da prévia manualmente.');
  }
}

async function startNewReport() {
  if (reportDraftHasData() && !confirm('Iniciar um relatório novo? Os campos deste rascunho serão limpos.')) return;
  reportDraft = createReportDraft();
  reportDraftOwner = activeShift?.id || '';
  reportMode = 'compose';
  try { await saveReportDraft(); } catch { showToast('Não foi possível salvar o rascunho inicial.'); }
  renderReports();
}

async function renderReports() {
  if (!reportTemplate) await loadReportTemplate();
  const owner = activeShift?.id || '';
  if (reportDraftOwner !== owner || !reportDraft) await loadReportDraft();
  if (reportMode === 'edit') {
    main.innerHTML = `${pageHeading('Relatórios')}${reportHomeCardMarkup()}${reportTemplateEditorMarkup()}`;
    bindReportTemplateEditor();
    return;
  }
  if (reportMode === 'compose') {
    main.innerHTML = `${pageHeading('Relatórios')}${reportHomeCardMarkup()}${reportFormMarkup()}`;
    document.querySelector('[data-report-new]')?.addEventListener('click', startNewReport);
    document.querySelector('[data-report-edit]')?.addEventListener('click', () => { reportTemplateEditDraft = normalizeReportTemplate(reportTemplate); reportMode = 'edit'; renderReports(); });
    document.querySelector('[data-report-back]')?.addEventListener('click', () => { reportMode = 'home'; renderReports(); });
    document.querySelectorAll('[data-report-value],[data-report-month]').forEach(input => input.addEventListener('input', updateReportPreview));
    document.querySelectorAll('[data-report-section-toggle]').forEach(input => input.addEventListener('change', () => { collectReportDraftFromForm(); renderReports(); scheduleReportDraftSave(); }));
    document.querySelector('[data-report-other-toggle]')?.addEventListener('change', () => { collectReportDraftFromForm(); renderReports(); scheduleReportDraftSave(); });
    document.querySelector('[data-report-todos]')?.addEventListener('change', updateReportPreview);
    document.querySelector('#copyReport')?.addEventListener('click', copyReportToClipboard);
    return;
  }
  const draftAction = reportDraftHasData() ? '<section class="card report-resume-card"><h2>Rascunho salvo</h2><p>Você pode continuar o preenchimento ou iniciar outro relatório.</p><button type="button" class="secondary wide-button" data-report-resume>Continuar relatório</button></section>' : '';
  main.innerHTML = `${pageHeading('Relatórios')}${reportHomeCardMarkup()}${draftAction}`;
  document.querySelector('[data-report-new]')?.addEventListener('click', startNewReport);
  document.querySelector('[data-report-edit]')?.addEventListener('click', () => { reportTemplateEditDraft = normalizeReportTemplate(reportTemplate); reportMode = 'edit'; renderReports(); });
  document.querySelector('[data-report-resume]')?.addEventListener('click', () => { reportMode = 'compose'; renderReports(); });
}

async function renderShift() {
  if (!activeShift) {
    main.innerHTML = shiftFormMarkup();
    document.querySelector('#newShiftForm').addEventListener('submit', createShiftFromForm);
    return;
  }
  const routes = (await getAll(db, 'routes')).map(normalizeRouteItem);
  const kitchenRoutes = filterRouteItems(routes, 'Cozinha');
  const currentRun = getRunForArea('Cozinha');
  const routeDone = kitchenRoutes.filter(item => currentRun?.checks?.[item.id]?.checked).length;
  const tasks = (await getAll(db, 'tasks')).filter(task => task.active !== false);
  const taskDone = tasks.filter(task => Number(activeShift.taskProgress?.[task.id]?.count) > 0).length;
  const launchCount = (activeShift.launches || []).length + (activeShift.waste || []).length + (activeShift.breaks || []).length;
  const backupStatus = await getBackupStatus();
  const backupLabel = backupStatus?.confirmedAt ? `Último backup confirmado em ${backupDateLabel(backupStatus.confirmedAt)}` : backupStatus?.exportedAt ? 'Backup gerado, falta confirmar que o arquivo foi salvo' : 'Backup externo ainda não gerado';
  main.innerHTML = `<section class="card shift-card"><div><strong>${esc(activeShift.title)}</strong><span>${shiftTypeLabel(activeShift.type)}</span></div><div class="action-row quick-actions"><button type="button" class="primary small-button" data-view="routes">Abrir rotas</button><button type="button" class="secondary small-button" data-view="tasks">Ver tarefas</button><button type="button" class="secondary small-button" data-view="launches">Lançar agora</button><button type="button" class="quiet small-button" data-action="new-shift">Novo plantão</button><button type="button" class="quiet small-button" data-action="finish-shift">Encerrar</button></div></section><section class="card shift-status" role="status"><div><strong class="shift-network-state">${navigator.onLine ? 'Online' : 'Offline'}</strong><span>${esc(backupLabel)}</span></div><button type="button" class="secondary small-button" data-view="history">Ver backup</button></section><section class="card previous-thursday-card"><strong>Semana anterior</strong><time>${esc(previousThursdayLabel())}</time></section>${projectionFormMarkup(activeShift.projection)}${quickLinksMarkup({ routeDone, routeTotal: kitchenRoutes.length, taskDone, taskTotal: tasks.length, launchCount })}`;
  bindProjectionForm();
  bindShiftActions();
  bindViewButtons();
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

function launchQuickPresetsMarkup(category) {
  const presets = launchConfig.presets[category.id] || [];
  if (!presets.length) return '';
  return `<div class="launch-quick-presets"><span>Opções pré-salvas</span><div class="launch-quick-list">${presets.map(item => `<button type="button" class="launch-preset-chip" data-launch-quick-preset="${esc(item)}">${esc(item)}</button>`).join('')}</div></div>`;
}

function launchRowMarkup(category, index) {
  const id = `launch-product-${index + 1}`;
  return `<div class="launch-row" data-launch-row><div class="field launch-product-field"><label for="${id}">Produto ${index + 1}</label><input id="${id}" name="product" data-launch-name placeholder="Digite o produto" autocomplete="off"></div><div class="qty-stepper"><button type="button" class="icon-button" data-qty-step="-1" aria-label="Diminuir quantidade do produto ${index + 1}">−</button><label><span>Qtd.</span><input name="quantity" type="number" min="0" step="any" inputmode="decimal" value="0" aria-label="Quantidade do produto ${index + 1}"></label><button type="button" class="icon-button" data-qty-step="1" aria-label="Aumentar quantidade do produto ${index + 1}">+</button></div></div>`;
}
function launchBatchMarkup(batch, legacyKey = '') {
  const posted = batch.dashboardLaunched === true || Boolean(legacyKey && activeShift.legacyLaunchStatus?.[legacyKey]);
  const check = legacyKey
    ? `<label class="launch-posted"><input type="checkbox" data-legacy-launch-posted="${esc(legacyKey)}" ${posted ? 'checked' : ''}>Já lancei no dashboard</label>`
    : `<label class="launch-posted"><input type="checkbox" data-batch-posted="${esc(batch.id)}" ${posted ? 'checked' : ''}>Já lancei no dashboard</label>`;
  return `<article class="launch-batch ${posted ? 'posted' : ''}"><strong>${batch.createdAt ? `Lançado às ${esc(shortTimeLabel(batch.createdAt))}` : 'Registro antigo — horário não salvo'}</strong><div class="launch-batch-items">${batch.items.map(item => `<div class="row"><span>${esc(item.product)}</span><span>Qtd. ${esc(item.quantity)}</span></div>`).join('')}</div>${check}</article>`;
}

function launchHistoryMarkup(category) {
  const batches = normalizeLaunchHistory((activeShift.launches || []).filter(batch => batch?.categoryId === category.id));
  if (category.id === 'breaks') {
    const oldBreaks = normalizeLaunchHistory(activeShift.breaks || []).map((batch, index) => ({ ...batch, id: `legacy-break-${batch.id}-${index}`, categoryId: 'breaks', categoryName: 'Breaks' }));
    batches.unshift(...oldBreaks);
  }
  if (!batches.length) return '<div class="empty launch-empty">Nenhum lançamento neste plantão.</div>';
  return `<div class="launch-history"><h3>Histórico deste plantão</h3>${batches.map(batch => launchBatchMarkup(batch, batch.id.startsWith('legacy-break-') ? `breaks:${batch.id}` : '')).join('')}</div>`;
}

function legacyWasteHistoryMarkup() {
  const batches = normalizeLaunchHistory(activeShift.waste || []);
  if (!batches.length) return '';
  return `<section class="card launch-card"><h2>Desperdício antigo — sem classificação</h2><p>Esses registros foram mantidos como estavam e não foram classificados como incompletos ou completos.</p><div class="launch-history">${batches.map(batch => launchBatchMarkup(batch, `waste:${batch.id}`)).join('')}</div></section>`;
}

function launchTabsMarkup() {
  return `<div class="launch-tabs" aria-label="Tipo de lançamento">${launchConfig.categories.filter(category => category.active).map(category => `<button type="button" data-launch-category="${esc(category.id)}" class="${activeLaunchCategory === category.id ? 'selected' : ''}">${esc(category.name)}</button>`).join('')}</div>`;
}

function launchManagerMarkup(category) {
  const categoryRows = launchConfig.categories.map((item, index) => `<div class="launch-manager-row"><span>${esc(item.name)}${item.active ? '' : ' · arquivado'}</span><div class="launch-manager-actions"><button type="button" class="icon-button" data-launch-move="${esc(item.id)}" data-delta="-1" aria-label="Mover ${esc(item.name)} para cima" ${index === 0 ? 'disabled' : ''}>↑</button><button type="button" class="icon-button" data-launch-move="${esc(item.id)}" data-delta="1" aria-label="Mover ${esc(item.name)} para baixo" ${index === launchConfig.categories.length - 1 ? 'disabled' : ''}>↓</button><button type="button" class="icon-button" data-launch-rename="${esc(item.id)}" aria-label="Renomear ${esc(item.name)}">✎</button><button type="button" class="icon-button" data-launch-toggle="${esc(item.id)}">${item.active ? '−' : '+'}</button></div></div>`).join('');
  const presets = launchConfig.presets[category?.id] || [];
  const presetRows = presets.map((item, index) => `<div class="row preset-manager-row"><label class="preset-select"><input type="checkbox" data-preset-selected="${index}" aria-label="Selecionar ${esc(item)} para remoção"><span>${esc(item)}</span></label><span class="launch-manager-actions"><button type="button" class="icon-button" data-preset-move="${index}" data-delta="-1" aria-label="Mover ${esc(item)} para cima" ${index === 0 ? 'disabled' : ''}>↑</button><button type="button" class="icon-button" data-preset-move="${index}" data-delta="1" aria-label="Mover ${esc(item)} para baixo" ${index === presets.length - 1 ? 'disabled' : ''}>↓</button><button type="button" class="icon-button" data-preset-rename="${index}" aria-label="Renomear ${esc(item)}">✎</button></span></div>`).join('');
  const removeSelected = presets.length ? '<button type="button" class="danger small-button" data-preset-remove-selected>Remover selecionadas</button>' : '';
  return `<details class="card category-manager"><summary>Gerenciar lançamentos e opções pré-salvas</summary><form id="launchCategoryForm" class="category-add"><input name="category" aria-label="Nova categoria de lançamento" placeholder="Nova categoria" required><button class="secondary small-button" type="submit">Adicionar</button></form><div class="launch-manager-list">${categoryRows}</div>${category ? `<h3 class="launch-preset-heading">Opções de ${esc(category.name)}</h3><form id="launchPresetForm" class="stack launch-preset-form"><div class="batch-name-list" data-launch-preset-list>${Array.from({ length: 3 }, (_, index) => launchPresetNameRow(index)).join('')}</div><button class="secondary small-button" type="submit">Adicionar opções</button></form><div class="launch-presets">${presetRows || '<div class="meta">Nenhuma opção pré-salva neste tipo.</div>'}</div>${removeSelected}` : ''}</details>`;
}
function bindDynamicNameRows(container, makeRow) {
  if (!container) return;
  container.addEventListener('input', event => {
    const rows = [...container.querySelectorAll('[data-batch-name-row]')];
    const lastInput = rows.at(-1)?.querySelector('[data-batch-name]');
    if (event.target === lastInput && lastInput.value.trim()) container.insertAdjacentHTML('beforeend', makeRow(rows.length));
  });
}

function bindLaunchForm(category) {
  const form = document.querySelector('#launchForm');
  const rows = form?.querySelector('[data-launch-rows]');
  if (!form || !rows || !category) return;
  rows.addEventListener('input', event => {
    const lastRow = rows.querySelector('[data-launch-row]:last-child');
    const lastName = lastRow?.querySelector('[data-launch-name]');
    if (event.target === lastName && lastName.value.trim()) rows.insertAdjacentHTML('beforeend', launchRowMarkup(category, rows.querySelectorAll('[data-launch-row]').length));
  });
  form.addEventListener('click', event => {
    const preset = event.target.closest('[data-launch-quick-preset]');
    if (preset) {
      let target = [...rows.querySelectorAll('[data-launch-row]')].find(row => !row.querySelector('[data-launch-name]').value.trim());
      if (!target) {
        rows.insertAdjacentHTML('beforeend', launchRowMarkup(category, rows.querySelectorAll('[data-launch-row]').length));
        target = rows.querySelector('[data-launch-row]:last-child');
      }
      const input = target.querySelector('[data-launch-name]');
      input.value = preset.dataset.launchQuickPreset;
      input.dispatchEvent(new Event('input', { bubbles: true }));
      input.focus();
      return;
    }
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
    const batch = createLaunchBatch(entered, { id: makeLocalId('launch'), createdAt: new Date().toISOString(), categoryId: category.id, categoryName: category.name });
    await saveShift({ launches: [...normalizeLaunchHistory(activeShift.launches || []), batch] });
    showToast('Lançamento salvo no histórico. Marque quando entrar no dashboard.');
    renderLaunches();
  });
}
async function addLaunchCategory(event) {
  event.preventDefault();
  const name = String(new FormData(event.currentTarget).get('category') || '').trim();
  if (!name || launchConfig.categories.some(item => item.name.toLocaleLowerCase('pt-BR') === name.toLocaleLowerCase('pt-BR'))) { showToast('Essa categoria já existe ou está vazia.'); return; }
  const id = makeLocalId('launch-category');
  const order = Math.max(0, ...launchConfig.categories.map(item => Number(item.order) || 0)) + 10;
  await saveLaunchConfig({ categories: [...launchConfig.categories, { id, name, kind: 'custom', supportsPhotos: false, active: true, order }], presets: { ...launchConfig.presets, [id]: [] } });
  activeLaunchCategory = id;
  renderLaunches();
}

async function renameLaunchCategory(id) {
  const category = launchCategory(id);
  if (!category) return;
  const name = String(prompt('Novo nome da categoria:', category.name) || '').trim();
  if (!name || name === category.name) return;
  if (launchConfig.categories.some(item => item.id !== id && item.name.toLocaleLowerCase('pt-BR') === name.toLocaleLowerCase('pt-BR'))) { showToast('Esse nome já está em uso.'); return; }
  await saveLaunchConfig({ ...launchConfig, categories: launchConfig.categories.map(item => item.id === id ? { ...item, name } : item) });
  renderLaunches();
}

async function toggleLaunchCategory(id) {
  const category = launchCategory(id);
  if (!category) return;
  const active = !category.active;
  await saveLaunchConfig({ ...launchConfig, categories: launchConfig.categories.map(item => item.id === id ? { ...item, active } : item) });
  if (!active && activeLaunchCategory === id) activeLaunchCategory = launchConfig.categories.find(item => item.active)?.id || '';
  else if (active) activeLaunchCategory = id;
  renderLaunches();
}

async function moveLaunchCategory(id, delta) {
  const items = [...launchConfig.categories].sort((a, b) => a.order - b.order);
  const index = items.findIndex(item => item.id === id);
  const nextIndex = index + delta;
  if (index < 0 || nextIndex < 0 || nextIndex >= items.length) return;
  [items[index], items[nextIndex]] = [items[nextIndex], items[index]];
  await saveLaunchConfig({ ...launchConfig, categories: items.map((item, i) => ({ ...item, order: (i + 1) * 10 })) });
  renderLaunches();
}

async function addLaunchPresets(event) {
  event.preventDefault();
  const category = launchCategory();
  if (!category) return;
  const names = new FormData(event.currentTarget).getAll('presets').map(value => String(value || '').trim()).filter(Boolean);
  if (!names.length) { showToast('Informe ao menos um produto pré-salvo.'); return; }
  const presets = [...(launchConfig.presets[category.id] || [])];
  const known = new Set(presets.map(item => item.toLocaleLowerCase('pt-BR')));
  const additions = names.filter(name => {
    const normalized = name.toLocaleLowerCase('pt-BR');
    if (known.has(normalized)) return false;
    known.add(normalized);
    return true;
  });
  if (!additions.length) { showToast('Esses produtos já estão nas opções.'); return; }
  await saveLaunchConfig({ ...launchConfig, presets: { ...launchConfig.presets, [category.id]: [...presets, ...additions] } });
  showToast(additions.length === 1 ? 'Opção pré-salva adicionada.' : 'Opções pré-salvas adicionadas.');
  renderLaunches();
}

async function editLaunchPreset(index, action, delta = 0) {
  const category = launchCategory();
  if (!category) return;
  const presets = [...(launchConfig.presets[category.id] || [])];
  if (index < 0 || index >= presets.length) return;
  if (action === 'rename') {
    const name = String(prompt('Novo nome da opção:', presets[index]) || '').trim();
    if (!name) return;
    presets[index] = name;
  } else {
    const target = index + delta;
    if (target < 0 || target >= presets.length) return;
    [presets[index], presets[target]] = [presets[target], presets[index]];
  }
  await saveLaunchConfig({ ...launchConfig, presets: { ...launchConfig.presets, [category.id]: presets } });
  renderLaunches();
}
function bindLaunchManager() {
  document.querySelector('#launchCategoryForm')?.addEventListener('submit', addLaunchCategory);
  bindDynamicNameRows(document.querySelector('[data-launch-preset-list]'), launchPresetNameRow);
  document.querySelector('#launchPresetForm')?.addEventListener('submit', addLaunchPresets);
  document.querySelectorAll('[data-launch-rename]').forEach(button => button.addEventListener('click', () => renameLaunchCategory(button.dataset.launchRename)));
  document.querySelectorAll('[data-launch-toggle]').forEach(button => button.addEventListener('click', () => toggleLaunchCategory(button.dataset.launchToggle)));
  document.querySelectorAll('[data-launch-move]').forEach(button => button.addEventListener('click', () => moveLaunchCategory(button.dataset.launchMove, Number(button.dataset.delta))));
  document.querySelectorAll('[data-preset-rename]').forEach(button => button.addEventListener('click', () => editLaunchPreset(Number(button.dataset.presetRename), 'rename')));
  document.querySelectorAll('[data-preset-move]').forEach(button => button.addEventListener('click', () => editLaunchPreset(Number(button.dataset.presetMove), 'move', Number(button.dataset.delta))));
  document.querySelector('[data-preset-remove-selected]')?.addEventListener('click', async () => {
    const selected = new Set([...document.querySelectorAll('[data-preset-selected]:checked')].map(input => Number(input.dataset.presetSelected)));
    if (!selected.size) { showToast('Selecione uma ou mais opções para remover.'); return; }
    const category = launchCategory();
    if (!category) return;
    const presets = (launchConfig.presets[category.id] || []).filter((_, index) => !selected.has(index));
    await saveLaunchConfig({ ...launchConfig, presets: { ...launchConfig.presets, [category.id]: presets } });
    showToast(selected.size === 1 ? 'Opção removida.' : `${selected.size} opções removidas.`);
    await renderLaunches();
    document.querySelector('.category-manager')?.setAttribute('open', '');
  });
}
async function renderLaunches() {
  clearPhotoPreviewUrls();
  if (!activeShift) {
    main.innerHTML = `${pageHeading('Lançamentos')}${noShiftCard()}`;
    bindViewButtons();
    return;
  }
  if (!launchConfig) await loadLaunchConfig();
  const category = launchCategory();
  const activeCategories = launchConfig.categories.filter(item => item.active);
  const tabs = launchTabsMarkup();
  const launchPhotoCount = wastePhotoQueue.get(activeShift.id)?.length || 0;
  const captionEditor = category?.supportsPhotos && launchPhotoCount ? photoCaptionMarkup(`launch:${category.id}`, 'Desperdício✅') : '';
  const form = category?.active ? `<section class="card launch-card"><h2>${esc(category.name)}</h2><form id="launchForm" class="launch-form">${launchQuickPresetsMarkup(category)}<div class="launch-rows" data-launch-rows>${Array.from({ length: 3 }, (_, index) => launchRowMarkup(category, index)).join('')}</div><button class="primary wide-button" type="submit">Lançar</button></form>${category.supportsPhotos ? `<div class="waste-photo-tools"><label class="secondary small-button photo-picker">Tirar foto<input class="sr-only" type="file" accept="image/*" capture="environment" multiple data-waste-photo></label><button type="button" id="shareWastePhotos" class="secondary small-button" ${wastePhotoQueue.get(activeShift.id)?.length ? '' : 'disabled'}>Enviar foto${wastePhotoQueue.get(activeShift.id)?.length ? ` (${wastePhotoQueue.get(activeShift.id).length})` : ''}</button></div>${queuedPhotosMarkup(wastePhotoQueue, activeShift.id, 'waste')}` : ''}${launchHistoryMarkup(category)}</section>` : '<section class="card notice">Ative ou crie uma categoria para fazer lançamentos.</section>';
  main.innerHTML = `${pageHeading('Lançamentos')}${tabs}${form}${captionEditor}${category?.kind === 'waste' ? legacyWasteHistoryMarkup() : ''}${launchManagerMarkup(category)}${activeCategories.length ? '' : '<div class="empty">Não há tipos ativos. Reative um tipo no gerenciador.</div>'}`;
  bindViewButtons();
  if (category?.active) bindLaunchForm(category);
  bindLaunchManager();
  bindPhotoCaptionEditors();
  document.querySelectorAll('[data-launch-category]').forEach(button => button.addEventListener('click', () => { activeLaunchCategory = button.dataset.launchCategory; renderLaunches(); }));
  document.querySelectorAll('[data-batch-posted]').forEach(input => input.addEventListener('change', async () => {
    const launches = normalizeLaunchHistory(activeShift.launches || []).map(batch => batch.id === input.dataset.batchPosted ? { ...batch, dashboardLaunched: input.checked } : batch);
    await saveShift({ launches });
    renderLaunches();
  }));
  document.querySelectorAll('[data-legacy-launch-posted]').forEach(input => input.addEventListener('change', async () => {
    await saveShift({ legacyLaunchStatus: { ...(activeShift.legacyLaunchStatus || {}), [input.dataset.legacyLaunchPosted]: input.checked } });
    renderLaunches();
  }));
  document.querySelectorAll('[data-waste-photo]').forEach(input => input.addEventListener('change', async () => {
    await appendPhotos(wastePhotoQueue, activeShift.id, input.files);
    input.value = '';
    renderLaunches();
  }));
  bindPhotoQueueActions(wastePhotoQueue, 'waste', renderLaunches);
  document.querySelector('#shareWastePhotos')?.addEventListener('click', () => shareWastePhotos(activeShift.id));
}

async function shareWastePhotos(shiftId) {
  const photos = wastePhotoQueue.get(shiftId) || [];
  if (!photos.length) return;
  const category = launchCategory();
  const key = `launch:${category?.id || activeLaunchCategory}`;
  const caption = photoCaptionValue(key, 'Desperdício✅');
  if (!await persistPhotoCaptionBeforeShare(key, caption)) return;
  const result = await shareFiles(photos.map(photo => photo.file), caption);
  if (result.shared) {
    if (!await markPhotosShared(photos, 'waste', shiftId)) { renderLaunches(); return; }
    wastePhotoQueue.delete(shiftId);
    showToast('Compartilhamento aberto. Escolha o WhatsApp e o grupo.');
    renderLaunches();
  } else {
    await updatePhotoAttemptState(photos, 'waste', shiftId, result.cancelled ? 'cancelled' : 'failed');
    showToast(result.cancelled ? 'Compartilhamento cancelado; as fotos continuam na lista.' : 'Não foi possível compartilhar em lote. Use ↓ para baixar fotos individualmente; a lista foi mantida.');
    renderLaunches();
  }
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

function launchPresetNameRow(index) {
  const id = `launch-preset-${index + 1}`;
  return `<div class="batch-name-row" data-batch-name-row><label for="${id}">Produto ${index + 1}</label><input id="${id}" name="presets" data-batch-name placeholder="Produto pré-salvo"></div>`;
}

function routeFormMarkup(item = null) {
  const selected = item?.areas?.length ? item.areas : [routeFilter !== ALL_AREAS ? routeFilter : routeCategories.includes('Cozinha') ? 'Cozinha' : routeCategories[0]].filter(Boolean);
  const areaChecks = routeCategories.map(area => `<label class="category-choice"><input type="checkbox" name="areas" value="${esc(area)}" ${selected.includes(area) ? 'checked' : ''}><span>${esc(area)}</span></label>`).join('');
  const detail = item?.locationDetail ? `<div class="legacy-location">Local existente: ${esc(item.locationDetail)}</div>` : '';
  const areaField = `<fieldset class="field fieldset-clean"><legend>Área / local</legend><div class="category-checks">${areaChecks}</div>${detail}</fieldset>`;
  if (item) return `<form id="routeForm" class="stack"><input type="hidden" name="id" value="${esc(item.id)}"><div class="field"><label for="routeName">Nome do item</label><input id="routeName" name="name" required value="${esc(item.name || '')}" placeholder="Nome do item"></div>${areaField}<div class="field"><label for="routeNote">Observação</label><input id="routeNote" name="note" value="${esc(item.note || '')}" placeholder="Opcional"></div><button class="primary" type="submit">Salvar</button><button class="danger" type="button" id="deleteRoute">Remover item</button></form>`;
  return `<form id="routeForm" class="stack"><div class="batch-name-list" data-route-name-list>${Array.from({ length: 3 }, (_, index) => routeBatchNameRow(index)).join('')}</div><button type="button" class="quiet small-button" data-add-route-row>Adicionar outra linha</button>${areaField}<div class="field"><label for="routeNote">Observação para os itens</label><input id="routeNote" name="note" placeholder="Opcional"></div><button class="primary" type="submit">Adicionar itens</button></form>`;
}

function queuedPhotoStatusLabel(status) {
  if (status === 'pending' || status === 'ready') return 'Salva neste aparelho · Pronta para compartilhar';
  if (status === 'cancelled') return 'Salva neste aparelho · Compartilhamento cancelado';
  if (status === 'failed') return 'Salva neste aparelho · Falhou; tente novamente';
  return photoStatusLabel(status);
}

function queuedPhotosMarkup(queue, ownerId, kind) {
  const photos = queue.get(ownerId) || [];
  if (!photos.length) return '';
  return `<div class="photo-list" aria-label="Fotos ${kind === 'route' ? 'da rota' : 'pendentes'}">${photos.map(photo => {
    const preview = URL.createObjectURL(photo.file);
    photoPreviewUrls.push(preview);
    const capturedAt = photo.createdAt ? new Date(photo.createdAt).toLocaleString('pt-BR') : 'Data não disponível';
    return `<div class="photo-file"><a class="photo-preview-link" href="${preview}" target="_blank" rel="noopener" aria-label="Abrir foto ${esc(photo.name)} em tamanho maior"><img class="photo-thumbnail" src="${preview}" alt="Prévia: ${esc(photo.name)}"></a><span><strong>${esc(photo.name)}</strong><small>${esc(capturedAt)} · ${esc(queuedPhotoStatusLabel(photo.status || 'pending'))}</small></span><span class="photo-buttons"><button type="button" class="icon-button photo-download" data-${kind}-photo-download="${esc(ownerId)}" data-photo-id="${esc(photo.id)}" aria-label="Baixar ${esc(photo.name)}">↓</button><button type="button" class="icon-button photo-remove" data-${kind}-photo-remove="${esc(ownerId)}" data-photo-id="${esc(photo.id)}" aria-label="Remover ${esc(photo.name)}">×</button></span></div>`;
  }).join('')}</div>`;
}

function clearPhotoPreviewUrls() {
  for (const url of photoPreviewUrls) URL.revokeObjectURL(url);
  photoPreviewUrls.length = 0;
}

async function appendPhotos(queue, ownerId, fileList) {
  const existing = queue.get(ownerId) || [];
  for (const file of Array.from(fileList || [])) {
    if (file.type?.startsWith('image/')) {
      const id = makeLocalId('photo');
      try {
        const createdAt = new Date().toISOString();
        await saveOne(db, 'photos', { id, kind: queue === routePhotoQueue ? 'route' : queue === taskPhotoQueue ? 'task' : 'waste', ownerId: String(ownerId), name: file.name || 'Foto', type: file.type || 'image/jpeg', blob: file, createdAt, status: 'pending' });
        existing.push({ id, file, name: file.name || 'Foto', createdAt, status: 'pending' });
      } catch {
        showToast('Não foi possível preservar esta foto neste aparelho. Tente novamente.');
      }
    }
  }
  if (existing.length) queue.set(ownerId, existing);
}

async function loadPendingPhotos() {
  routePhotoQueue.clear();
  taskPhotoQueue.clear();
  wastePhotoQueue.clear();
  const records = await getAll(db, 'photos');
  for (const record of records.filter(item => item.status !== 'shared' && item.blob)) {
    const file = typeof File === 'function' ? new File([record.blob], record.name || 'Foto', { type: record.type || record.blob.type || 'image/jpeg' }) : record.blob;
    const target = record.kind === 'route' ? routePhotoQueue : record.kind === 'task' ? taskPhotoQueue : wastePhotoQueue;
    const current = target.get(record.ownerId) || [];
    if (!current.some(photo => photo.id === record.id)) current.push({ id: record.id, file, name: record.name || 'Foto', createdAt: record.createdAt || '', status: record.status || 'pending' });
    target.set(record.ownerId, current);
  }
}

async function removeQueuedPhoto(queue, ownerId, photoId, redraw) {
  const entry = await moveToTrash(db, 'photos', photoId);
  if (!entry) { showToast('Esta foto não está mais disponível.'); return; }
  const remaining = (queue.get(ownerId) || []).filter(photo => photo.id !== photoId);
  if (remaining.length) queue.set(ownerId, remaining);
  else queue.delete(ownerId);
  showUndoToast('Foto movida para a lixeira.', async () => {
    const restored = await restoreFromTrash(db, entry.id);
    if (restored.restored) { await loadPendingPhotos(); showToast('Foto restaurada.'); }
    else showToast('Não foi possível restaurar a foto. Ela continua na lixeira.');
    redraw();
  });
}

async function updatePhotoAttemptState(photos, kind, ownerId, status, metadata = {}) {
  try {
    await saveMany(db, 'photos', photos.map(photo => ({ id: photo.id, kind, ownerId: String(ownerId), name: photo.name, type: photo.file.type || 'image/jpeg', blob: photo.file, createdAt: photo.createdAt || new Date().toISOString(), ...metadata, status })));
    photos.forEach(photo => { photo.status = status; });
    return true;
  } catch {
    showToast('Não foi possível salvar o estado. As fotos continuam disponíveis nesta lista.');
    return false;
  }
}

async function markPhotosShared(photos, kind, ownerId) {
  return updatePhotoAttemptState(photos, kind, ownerId, 'shared', { sessionId: makeLocalId('photo-session'), sharedAt: new Date().toISOString() });
}

async function shareQueuedPhoto(queue, kind, ownerId, photoId) {
  const photo = (queue.get(ownerId) || []).find(item => item.id === photoId);
  if (!photo) return;
  const key = kind === 'route' ? `route:${routeFilter}` : kind === 'task' ? `task:${ownerId}` : `launch:${activeLaunchCategory}`;
  const fallback = kind === 'route' ? routeShareText(routeFilter) : kind === 'task' ? `Tarefa ${ownerId}✅` : 'Desperdício✅';
  const result = await shareFiles([photo.file], photoCaptionValue(key, fallback));
  if (!result.shared) {
    await updatePhotoAttemptState([photo], kind, kind === 'route' ? routeFilter : ownerId, result.cancelled ? 'cancelled' : 'failed');
    showToast(result.cancelled ? 'Compartilhamento cancelado; a foto continua salva na lista.' : 'Não foi possível compartilhar esta foto. Use ↓ para baixar.');
    if (kind === 'route') renderRoutes(); else if (kind === 'task') renderTasks(); else renderLaunches();
    return;
  }
  if (!await markPhotosShared([photo], kind, kind === 'route' ? routeFilter : ownerId)) {
    if (kind === 'route') renderRoutes(); else if (kind === 'task') renderTasks(); else renderLaunches();
    return;
  }
  const remaining = (queue.get(ownerId) || []).filter(item => item.id !== photoId);
  if (remaining.length) queue.set(ownerId, remaining); else queue.delete(ownerId);
  if (kind === 'route') renderRoutes(); else if (kind === 'task') renderTasks(); else renderLaunches();
}

function bindPhotoQueueActions(queue, kind, rerender = null) {
  const redraw = rerender || (() => kind === 'route' ? renderRoutes() : renderTasks());
  document.querySelectorAll(`[data-${kind}-photo-remove]`).forEach(button => button.addEventListener('click', async () => {
    const photo = (queue.get(button.dataset[`${kind}PhotoRemove`]) || []).find(item => item.id === button.dataset.photoId);
    if (!photo || !confirm(`Remover a foto “${photo.name}” para a lixeira?`)) return;
    await removeQueuedPhoto(queue, button.dataset[`${kind}PhotoRemove`], button.dataset.photoId, redraw);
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
  const key = `route:${area}`;
  const caption = photoCaptionValue(key, routeShareText(area));
  if (!await persistPhotoCaptionBeforeShare(key, caption)) return;
  const result = await shareFiles(photos.map(photo => photo.file), caption);
  if (result.shared) {
    if (!await markPhotosShared(photos, 'route', area)) { renderRoutes(); return; }
    for (const item of items) routePhotoQueue.delete(item.id);
    showToast('Compartilhamento aberto. Escolha o WhatsApp e o grupo.');
    renderRoutes();
  } else {
    await updatePhotoAttemptState(photos, 'route', area, result.cancelled ? 'cancelled' : 'failed');
    showToast(result.cancelled ? 'Compartilhamento cancelado; as fotos continuam na lista.' : 'Não foi possível compartilhar em lote. Use ↓ para baixar fotos individualmente; a lista foi mantida.');
    renderRoutes();
  }
}

async function shareRoutePhotoHistory(area) {
  const records = (await getAll(db, 'photos')).filter(item => item.kind === 'route' && item.ownerId === area && item.status === 'shared' && item.blob);
  if (!records.length) return;
  const files = records.map(record => typeof File === 'function' ? new File([record.blob], record.name || 'Foto', { type: record.type || 'image/jpeg' }) : record.blob);
  const result = await shareFiles(files, routeShareText(area));
  if (result.shared) showToast('Histórico reaberto para reenvio manual.');
  else if (!result.cancelled) showToast('Não foi possível reabrir o histórico em lote.');
}

async function downloadRoutePhotoHistory(area) {
  const records = (await getAll(db, 'photos')).filter(item => item.kind === 'route' && item.ownerId === area && item.status === 'shared' && item.blob);
  const files = records.map(record => typeof File === 'function' ? new File([record.blob], record.name || 'Foto', { type: record.type || 'image/jpeg' }) : record.blob);
  const count = downloadFiles(files);
  showToast(count ? `${count} foto(s) do histórico enviadas para Downloads.` : 'Nenhuma foto no histórico.');
}

async function downloadRoutePending(area) {
  const items = filterRouteItems((await getAll(db, 'routes')).map(normalizeRouteItem), area);
  const files = items.flatMap(item => routePhotoQueue.get(item.id) || []).map(photo => photo.file);
  const count = downloadFiles(files);
  showToast(count ? `${count} foto(s) novas enviadas para Downloads.` : 'Nenhuma foto nova para baixar.');
}

function routePhotoHistoryMarkup(history, area) {
  const records = history.filter(item => item.kind === 'route' && item.ownerId === area && item.status === 'shared');
  const sessions = new Map();
  for (const record of records) {
    const key = record.sessionId || 'legacy';
    if (!sessions.has(key)) sessions.set(key, { label: photoSessionLabel(record), count: 0 });
    sessions.get(key).count += 1;
  }
  const sessionMarkup = [...sessions.values()].map(session => `<li><strong>${esc(session.label)}</strong><span>${session.count} foto(s) · ${esc(photoStatusLabel('shared'))}</span></li>`).join('');
  return records.length ? `<details class="card photo-history"><summary>Histórico de fotos da rota · ${records.length}</summary><p>Fotos já compartilhadas ficam separadas da rodada atual.</p><ul class="photo-session-list">${sessionMarkup}</ul><div class="photo-history-actions"><button type="button" class="secondary small-button" data-route-photo-history="${esc(area)}">Reenviar histórico</button><button type="button" class="quiet small-button" data-route-photo-download-history="${esc(area)}">Baixar histórico</button><button type="button" class="danger small-button" data-route-photo-clear-history="${esc(area)}">Limpar histórico</button></div></details>` : '';
}

async function clearRoutePending(area) {
  const items = filterRouteItems((await getAll(db, 'routes')).map(normalizeRouteItem), area);
  const ids = items.flatMap(item => (routePhotoQueue.get(item.id) || []).map(photo => photo.id));
  const entries = [];
  for (const id of ids) { const entry = await moveToTrash(db, 'photos', id); if (entry) entries.push(entry); }
  for (const item of items) routePhotoQueue.delete(item.id);
  showUndoToast(`${entries.length} foto(s) nova(s) movida(s) para a lixeira.`, async () => {
    for (const entry of entries) await restoreFromTrash(db, entry.id);
    await loadPendingPhotos();
    showToast('Fotos novas restauradas.');
    renderRoutes();
  });
  renderRoutes();
}

async function clearRoutePhotoHistory(area) {
  if (!confirm('Limpar o histórico de fotos desta rota? As fotos novas não serão removidas.')) return;
  const records = (await getAll(db, 'photos')).filter(item => item.kind === 'route' && item.ownerId === area && item.status === 'shared');
  const entries = [];
  for (const record of records) { const entry = await moveToTrash(db, 'photos', record.id); if (entry) entries.push(entry); }
  showUndoToast(`${entries.length} foto(s) do histórico movida(s) para a lixeira.`, async () => {
    for (const entry of entries) await restoreFromTrash(db, entry.id);
    showToast('Histórico restaurado.');
    renderRoutes();
  });
  renderRoutes();
}

function routeRunSummaryText(area, run, visibleItems) {
  const checked = visibleItems.filter(item => run.checks?.[item.id]?.checked === true).length;
  const pending = visibleItems.length - checked;
  const status = run.completedAt ? 'concluída' : 'em andamento';
  return `${area} · ${run.label || 'Rodada'}: ${checked} de ${visibleItems.length} itens conferidos; ${pending} pendentes. Rodada ${status}.`;
}

async function copyPlainText(text) {
  if (navigator.clipboard?.writeText) return navigator.clipboard.writeText(text);
  const field = document.createElement('textarea');
  field.value = text;
  field.setAttribute('readonly', '');
  field.style.position = 'fixed';
  field.style.opacity = '0';
  document.body.append(field);
  field.select();
  const copied = document.execCommand('copy');
  field.remove();
  if (!copied) throw new Error('Não foi possível copiar.');
}

function routeRunControlsMarkup(runs, currentRun, visibleItems) {
  if (!currentRun) return '';
  const checkedCount = visibleItems.filter(item => currentRun.checks?.[item.id]?.checked === true).length;
  const lastCheck = Object.values(currentRun.checks || {}).map(check => check.updatedAt).filter(Boolean).sort().at(-1);
  const lastCheckLabel = lastCheck ? new Date(lastCheck).toLocaleString('pt-BR') : 'Ainda não conferida';
  const options = runs.map((run, index) => {
    const date = run.createdAt ? new Date(run.createdAt).toLocaleDateString('pt-BR') : '';
    const label = `${run.label || `Rodada ${index + 1}`}${date ? ` · ${date}` : ''}${run.completedAt ? ' · concluída' : ''}`;
    return `<option value="${esc(run.id)}" ${run.id === currentRun.id ? 'selected' : ''}>${esc(label)}</option>`;
  }).join('');
  const completeButton = currentRun.completedAt
    ? `<button type="button" class="quiet small-button" data-complete-route-run disabled>Rodada concluída</button><button type="button" class="secondary small-button" data-reopen-route-run>Reabrir rodada</button>`
    : `<button type="button" class="secondary small-button" data-complete-route-run ${checkedCount === visibleItems.length && visibleItems.length ? '' : 'disabled'}>Concluir rodada</button>`;
  return `<section class="card route-round-tools"><div class="field"><label for="routeRunSelect">Rodada atual / histórico</label><select id="routeRunSelect" data-route-run-select>${options}</select></div><p class="route-run-progress"><strong>Progresso:</strong> ${checkedCount} de ${visibleItems.length} item(ns) conferido(s)</p><p class="route-run-summary">Resumo desta rodada: ${checkedCount} de ${visibleItems.length} itens conferidos; ${visibleItems.length - checkedCount} pendentes.</p><p class="meta">Última conferência: ${esc(lastCheckLabel)}</p><div class="action-row"><button type="button" class="quiet small-button" data-start-route-run>Iniciar nova rodada</button><button type="button" class="secondary small-button" data-copy-route-summary>Copiar resumo</button>${completeButton}</div></section>`;
}

async function renderRoutes() {
  clearPhotoPreviewUrls();
  if (!activeShift) {
    main.innerHTML = `${pageHeading('Quadro de Validade')}${noShiftCard()}`;
    bindViewButtons();
    return;
  }
  await loadCategories();
  const allRoutes = (await getAll(db, 'routes')).map(normalizeRouteItem);
  const photoHistory = await getAll(db, 'photos');
  const visible = filterRouteItems(allRoutes, routeFilter);
  let runs = [];
  let currentRun = null;
  if (routeFilter !== ALL_AREAS) {
    currentRun = await ensureRunForArea(routeFilter, allRoutes);
    runs = (activeShift.routeRuns || []).filter(run => run.area === routeFilter).sort((a, b) => String(a.createdAt).localeCompare(String(b.createdAt)));
    currentRun = runs.find(run => run.id === currentRun.id) || currentRun;
  }
  const filters = `<div class="route-filter" aria-label="Filtros de rota">${routeCategories.map(category => `<button type="button" data-route-filter="${esc(category)}" class="${routeFilter === category ? 'selected' : ''}">${esc(category)}</button>`).join('')}<button type="button" data-route-filter="${ALL_AREAS}" class="${routeFilter === ALL_AREAS ? 'selected' : ''}">Todos</button></div>`;
  const runControls = routeFilter === ALL_AREAS ? '' : routeRunControlsMarkup(runs, currentRun, visible);
  const pendingCount = routeFilter === ALL_AREAS ? 0 : visible.reduce((sum, item) => sum + (routePhotoQueue.get(item.id)?.length || 0), 0);
  const shareButton = routeFilter === ALL_AREAS ? '' : `<div class="route-photo-actions"><button type="button" id="shareRoutePhotos" class="primary share-button" ${pendingCount ? '' : 'disabled'}>Enviar lote${pendingCount ? ` (${pendingCount})` : ''}</button><button type="button" id="downloadRoutePending" class="quiet share-button" ${pendingCount ? '' : 'disabled'}>Baixar novas</button><button type="button" id="clearRoutePending" class="danger share-button" ${pendingCount ? '' : 'disabled'}>Limpar novas</button></div>`;
  const captionEditor = routeFilter !== ALL_AREAS && pendingCount ? photoCaptionMarkup(`route:${routeFilter}`, routeShareText(routeFilter)) : '';
  const routeGroups = new Map();
  for (const item of visible) {
    const groupArea = routeFilter === ALL_AREAS ? (item.areas[0] || 'Sem área') : routeFilter;
    if (!routeGroups.has(groupArea)) routeGroups.set(groupArea, []);
    routeGroups.get(groupArea).push(item);
  }
  const itemCards = [...routeGroups.entries()].map(([area, items]) => {
    const cards = items.map(item => {
      const checked = currentRun?.checks?.[item.id]?.checked === true;
      const details = item.locationDetail || '';
      return `<article class="route-card ${checked ? 'completed' : ''}" data-route-card data-search-text="${esc(`${item.name} ${details} ${item.note || ''}`)}"><div class="route-item-top"><label class="route-toggle"><input type="checkbox" data-route-check="${esc(item.id)}" ${checked ? 'checked' : ''} ${routeFilter === ALL_AREAS ? 'disabled' : ''}><span class="checkmark" aria-hidden="true"></span></label><div class="route-title"><strong>${esc(item.name)}</strong>${details ? `<small>${esc(details)}</small>` : ''}</div></div>${item.note ? `<p class="route-note" data-route-note>${esc(item.note)}</p>` : ''}
        ${queuedPhotosMarkup(routePhotoQueue, item.id, 'route')}
        <div class="route-actions"><button type="button" class="quiet small-button" data-route-edit="${esc(item.id)}">Editar</button><label class="secondary small-button photo-picker">Foto<input class="sr-only" type="file" accept="image/*" capture="environment" multiple data-route-photo="${esc(item.id)}"></label><button type="button" class="quiet small-button route-history-button" data-route-history="${esc(routeFilter)}">Histórico</button></div></article>`;
    }).join('');
    return `<section class="route-area-group"><h2>${esc(area)}</h2><div class="route-area-items">${cards}</div></section>`;
  }).join('');
  main.innerHTML = `${pageHeading('Quadro de Validade')}${filters}${runControls}<div class="route-share-row">${shareButton}</div>${captionEditor}${routeFilter === ALL_AREAS ? '' : routePhotoHistoryMarkup(photoHistory, routeFilter)}<div class="route-list">${itemCards || '<div class="empty">Nenhum item nesta rota.</div>'}</div><div class="route-tools"><details id="routeEditor" class="card editor-card"><summary>Adicionar itens</summary>${routeFormMarkup()}</details>${categoryManagerMarkup()}</div>`;
  bindDynamicNameRows(document.querySelector('[data-route-name-list]'), routeBatchNameRow);
  document.querySelector('[data-add-route-row]')?.addEventListener('click', () => {
    const list = document.querySelector('[data-route-name-list]');
    if (list) list.insertAdjacentHTML('beforeend', routeBatchNameRow(list.querySelectorAll('[data-batch-name-row]').length));
  });
  bindViewButtons();
  bindPhotoCaptionEditors();
  document.querySelectorAll('[data-route-filter]').forEach(button => button.addEventListener('click', () => {
    routeFilter = button.dataset.routeFilter;
    renderRoutes();
  }));
  document.querySelector('[data-route-run-select]')?.addEventListener('change', async event => {
    const routeRunSelection = { ...(activeShift.routeRunSelection || {}), [routeFilter]: event.currentTarget.value };
    await saveShift({ routeRunSelection });
    renderRoutes();
  });
  document.querySelector('[data-copy-route-summary]')?.addEventListener('click', async () => {
    if (!currentRun) return;
    try {
      await copyPlainText(routeRunSummaryText(routeFilter, currentRun, visible));
      showToast('Resumo da rota copiado para o relatório.');
    } catch { showToast('Não foi possível copiar o resumo.'); }
  });
  document.querySelector('[data-start-route-run]')?.addEventListener('click', async () => {
    const areaRuns = (activeShift.routeRuns || []).filter(run => run.area === routeFilter);
    const run = { id: makeLocalId('run'), area: routeFilter, label: `Rodada ${areaRuns.length + 1}`, createdAt: new Date().toISOString(), checks: {} };
    await saveShift({ routeRuns: [...(activeShift.routeRuns || []), run], routeRunSelection: { ...(activeShift.routeRunSelection || {}), [routeFilter]: run.id } });
    showToast('Nova rodada iniciada.');
    renderRoutes();
  });
  document.querySelector('[data-complete-route-run]')?.addEventListener('click', async () => {
    if (!currentRun || visible.length === 0 || !visible.every(item => currentRun.checks?.[item.id]?.checked === true)) return;
    const routeRuns = (activeShift.routeRuns || []).map(run => run.id === currentRun.id ? { ...run, completedAt: new Date().toISOString() } : run);
    await saveShift({ routeRuns });
    showToast('Rodada concluída manualmente.');
    renderRoutes();
  });
  document.querySelector('[data-reopen-route-run]')?.addEventListener('click', async () => {
    if (!currentRun?.completedAt || !confirm('Reabrir esta rodada? O histórico e as conferências serão mantidos.')) return;
    const routeRuns = (activeShift.routeRuns || []).map(run => {
      if (run.id !== currentRun.id) return run;
      const reopened = { ...run };
      delete reopened.completedAt;
      return reopened;
    });
    await saveShift({ routeRuns });
    showToast('Rodada reaberta. As conferências foram mantidas.');
    renderRoutes();
  });
  document.querySelectorAll('[data-route-check]').forEach(input => input.addEventListener('change', async () => {
    if (!currentRun || routeFilter === ALL_AREAS) return;
    const shiftId = activeShift.id;
    const previous = currentRun.checks?.[input.dataset.routeCheck];
    const checks = { ...(currentRun.checks || {}), [input.dataset.routeCheck]: { checked: input.checked, status: input.checked ? 'ok' : 'pending', updatedAt: new Date().toISOString() } };
    const routeRuns = (activeShift.routeRuns || []).map(run => run.id === currentRun.id ? { ...run, checks } : run);
    await saveShift({ routeRuns });
    input.closest('.route-card')?.classList.toggle('completed', input.checked);
    showUndoToast(input.checked ? 'Rota concluída.' : 'Rota reaberta.', async () => {
      const saved = await getOne(db, 'shifts', shiftId);
      if (!saved) { showToast('O plantão não está disponível para desfazer.'); return; }
      const revertedRuns = (saved.routeRuns || []).map(run => {
        if (run.id !== currentRun.id) return run;
        const revertedChecks = { ...(run.checks || {}) };
        if (previous) revertedChecks[input.dataset.routeCheck] = previous;
        else delete revertedChecks[input.dataset.routeCheck];
        return { ...run, checks: revertedChecks };
      });
      await saveOne(db, 'shifts', { ...saved, routeRuns: revertedRuns, updatedAt: new Date().toISOString() });
      if (activeShift?.id === shiftId) activeShift = { ...activeShift, routeRuns: revertedRuns };
      renderRoutes();
    });
  }));
  document.querySelectorAll('[data-route-photo]').forEach(input => input.addEventListener('change', async () => {
    await appendPhotos(routePhotoQueue, input.dataset.routePhoto, input.files);
    input.value = '';
    renderRoutes();
  }));
  bindPhotoQueueActions(routePhotoQueue, 'route');
  document.querySelector('#shareRoutePhotos')?.addEventListener('click', () => shareRoutePhotos(routeFilter));
  document.querySelector('[data-route-photo-history]')?.addEventListener('click', () => shareRoutePhotoHistory(routeFilter));
  document.querySelector('[data-route-photo-download-history]')?.addEventListener('click', () => downloadRoutePhotoHistory(routeFilter));
  document.querySelector('[data-route-photo-clear-history]')?.addEventListener('click', () => clearRoutePhotoHistory(routeFilter));
  document.querySelector('#clearRoutePending')?.addEventListener('click', () => clearRoutePending(routeFilter));
  document.querySelector('#downloadRoutePending')?.addEventListener('click', () => downloadRoutePending(routeFilter));
  document.querySelectorAll('[data-route-history]').forEach(button => button.addEventListener('click', () => {
    const history = document.querySelector('.photo-history');
    if (history) { history.open = true; history.scrollIntoView({ behavior: 'smooth', block: 'center' }); }
    else showToast('Ainda não há fotos no histórico desta rota.');
  }));
  document.querySelectorAll('[data-route-edit]').forEach(button => button.addEventListener('click', () => editRoute(button.dataset.routeEdit)));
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
    const entry = await moveToTrash(db, 'routes', id);
    if (!entry) { showToast('Este item não está mais na lista.'); return; }
    routePhotoQueue.delete(id);
    showUndoToast('Item de rota movido para a lixeira.', async () => {
      const restored = await restoreFromTrash(db, entry.id);
      if (restored.restored) { await loadPendingPhotos(); showToast('Item de rota restaurado.'); }
      else showToast('Não foi possível restaurar este item. Ele continua na lixeira.');
      renderRoutes();
    });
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

function taskPlanningFieldsMarkup(task = {}) {
  const plan = normalizeTaskPlanning(task);
  const priorities = [['normal', 'Normal'], ['high', 'Alta'], ['urgent', 'Urgente']];
  const repeats = [['none', 'Não repetir'], ['daily', 'Diariamente'], ['weekly', 'Semanalmente'], ['custom', 'Dias escolhidos']];
  const weekdays = [['0', 'Dom'], ['1', 'Seg'], ['2', 'Ter'], ['3', 'Qua'], ['4', 'Qui'], ['5', 'Sex'], ['6', 'Sáb']];
  const open = plan.priority !== 'normal' || plan.plannedDate || plan.plannedTime || plan.repeat !== 'none';
  return `<details class="task-schedule-fields" ${open ? 'open' : ''}><summary>Detalhes opcionais</summary><div class="task-planning-fields"><label class="field"><span>Prioridade operacional</span><select name="priority">${priorities.map(([value, label]) => `<option value="${value}" ${plan.priority === value ? 'selected' : ''}>${label}</option>`).join('')}</select></label><label class="field"><span>Data planejada</span><input type="date" name="plannedDate" value="${esc(plan.plannedDate)}"></label><label class="field"><span>Horário planejado</span><input type="time" name="plannedTime" value="${esc(plan.plannedTime)}"></label><label class="field"><span>Repetir</span><select name="repeat">${repeats.map(([value, label]) => `<option value="${value}" ${plan.repeat === value ? 'selected' : ''}>${label}</option>`).join('')}</select></label><fieldset class="field repeat-days" data-repeat-days ${plan.repeat === 'custom' ? '' : 'hidden'}><legend>Em quais dias?</legend><div class="task-filter">${weekdays.map(([value, label]) => `<label class="task-option"><input type="checkbox" name="repeatDays" value="${value}" ${plan.repeatDays.includes(Number(value)) ? 'checked' : ''}>${label}</label>`).join('')}</div></fieldset><p class="muted-note">Datas ajudam a filtrar as tarefas. Avisos com o app fechado não são garantidos pelo navegador.</p></div></details>`;
}

function bindTaskPlanningControls(root) {
  if (root.dataset.taskPlanningBound === 'true') return;
  root.dataset.taskPlanningBound = 'true';
  root.addEventListener('change', event => {
    const select = event.target.closest?.('select[name="repeat"]');
    if (!select) return;
    const days = select.closest('.task-planning-fields')?.querySelector('[data-repeat-days]');
    if (days) days.hidden = select.value !== 'custom';
  });
}
function missionBatchRowMarkup(index) {
  const titleId = `mission-title-${index + 1}`;
  const noteId = `mission-note-${index + 1}`;
  const categoryId = `mission-category-${index + 1}`;
  return `<div class="mission-batch-row" data-batch-name-row data-mission-row><div class="field"><label for="${titleId}">Tarefa ${index + 1}</label><input id="${titleId}" name="title" data-batch-name placeholder="Nome da tarefa"></div><div class="field"><label for="${noteId}">Observação / relatório</label><textarea id="${noteId}" name="note" placeholder="Opcional; as quebras de linha serão mantidas"></textarea></div><div class="field"><label for="${categoryId}">Categoria</label><select id="${categoryId}" name="category">${TASK_CATEGORIES.map(category => `<option value="${esc(category)}" ${category === 'Cozinha' ? 'selected' : ''}>${esc(category)}</option>`).join('')}</select></div><label class="task-option"><input name="copyableNote" type="checkbox">Permitir copiar observação</label>${taskPlanningFieldsMarkup()}</div>`;
}

function taskCategoryOptions(selected = 'Cozinha') {
  return TASK_CATEGORIES.map(category => `<option value="${esc(category)}" ${category === selected ? 'selected' : ''}>${esc(category)}</option>`).join('');
}

function taskFormMarkup(task = null) {
  if (task) return `<form id="taskForm" class="stack"><input type="hidden" name="id" value="${esc(task.id)}"><div class="field"><label for="taskTitle">Nome da tarefa</label><input id="taskTitle" name="title" required value="${esc(task.title || '')}" placeholder="Nome da tarefa"></div><div class="field"><label for="taskNote">Observação / relatório</label><textarea id="taskNote" name="note" placeholder="Opcional; mantenha o texto que deseja copiar">${esc(task.note || '')}</textarea></div><div class="field"><label for="taskCategory">Categoria</label><select id="taskCategory" name="category">${taskCategoryOptions(normalizeTaskCategory(task))}</select></div><label class="task-option"><input name="copyableNote" type="checkbox" ${task.copyableNote === true ? 'checked' : ''}>Permitir copiar observação</label>${taskPlanningFieldsMarkup(task)}<button class="primary" type="submit">Salvar</button><button type="button" id="archiveTaskEdit" class="danger">Arquivar tarefa</button></form>`;
  return `<form id="taskForm" class="stack"><div class="mission-batch-list" data-mission-name-list>${Array.from({ length: 3 }, (_, index) => missionBatchRowMarkup(index)).join('')}</div><button class="primary" type="submit">Adicionar tarefas</button></form>`;
}

function taskPlanningSummaryMarkup(task = {}) {
  const plan = normalizeTaskPlanning(task);
  const priorities = { normal: 'Normal', high: 'Alta', urgent: 'Urgente' };
  const repeatLabels = { daily: 'Diariamente', weekly: 'Semanalmente' };
  const repeatText = plan.repeat === 'custom' ? `Nos dias: ${plan.repeatDays.map(day => ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'][day]).join(', ')}` : repeatLabels[plan.repeat];
  const parts = [];
  if (plan.priority !== 'normal') parts.push(`Prioridade: ${priorities[plan.priority]}`);
  if (plan.plannedDate) parts.push(`Planejada para ${dateLabel(plan.plannedDate)}${plan.plannedTime ? ` às ${plan.plannedTime}` : ''}`);
  if (repeatText) parts.push(`Repete: ${repeatText}`);
  return parts.length ? `<p class="task-planning-summary">${parts.map(esc).join(' · ')}</p>` : '';
}
function taskPhotoShareButton(taskId) {
  const count = taskPhotoQueue.get(taskId)?.length || 0;
  return `<button type="button" class="secondary small-button" data-task-photo-share="${esc(taskId)}" ${count ? '' : 'disabled'}>Enviar foto${count ? ` (${count})` : ''}</button>`;
}

async function renderTasks() {
  clearPhotoPreviewUrls();
  if (!activeShift) {
    main.innerHTML = `${pageHeading('Tarefas')}${noShiftCard()}`;
    bindViewButtons();
    return;
  }
  const allTasks = (await getAll(db, 'tasks')).filter(task => task.active !== false).sort((a, b) => (Number(a.order) || 0) - (Number(b.order) || 0) || String(a.title).localeCompare(String(b.title), 'pt-BR'));
  const progress = activeShift.taskProgress || {};
  const areaTasks = allTasks.filter(task => taskFilter === 'all' || normalizeTaskCategory(task) === taskFilter);
  const statusTasks = filterTasksByStatus(areaTasks, taskStatusFilter, progress);
  const dateTasks = filterTasksByDate(statusTasks, taskDateFilter, localDateISO());
  const pendingPhotoTaskIds = new Set([...taskPhotoQueue.entries()].filter(([, photos]) => photos.length).map(([id]) => id));
  const tasks = taskPhotoFilter ? filterTasksWithPendingPhoto(dateTasks, pendingPhotoTaskIds) : dateTasks;
  const categories = taskFilter === 'all' ? TASK_CATEGORIES.filter(category => tasks.some(task => normalizeTaskCategory(task) === category)) : [taskFilter];
  const groups = categories.map(category => {
    const categoryTasks = tasks.filter(task => normalizeTaskCategory(task) === category);
    const cards = categoryTasks.map(task => {
      const done = Number(progress[task.id]?.count) > 0;
      return `<article class="task-card ${done ? 'completed' : ''}" data-task-card="${esc(task.id)}" data-search-text="${esc(`${task.title} ${task.note || ''}`)}"><div class="task-card-header"><label class="task-check-row"><input class="task-checkbox" type="checkbox" data-task-check="${esc(task.id)}" ${done ? 'checked' : ''}><span class="checkmark" aria-hidden="true"></span><strong>${esc(task.title)}</strong></label><span class="task-order-actions"><button type="button" class="icon-button" data-task-move="${esc(task.id)}" data-delta="-1" aria-label="Mover ${esc(task.title)} para cima">↑</button><button type="button" class="icon-button" data-task-move="${esc(task.id)}" data-delta="1" aria-label="Mover ${esc(task.title)} para baixo">↓</button></span></div>
        ${taskPlanningSummaryMarkup(task)}${task.note ? `<p class="task-note">${esc(task.note)}</p>${isCopyableTaskNote(task) ? `<div class="task-note-actions"><button type="button" class="secondary small-button copy-note-button" data-task-copy="${esc(task.id)}">Copiar observação</button></div>` : ''}` : ''}${queuedPhotosMarkup(taskPhotoQueue, task.id, 'task')}${taskPhotoQueue.get(task.id)?.length ? photoCaptionMarkup(`task:${task.id}`, `Tarefa ${task.title}✅`) : ''}
        <div class="task-actions"><label class="secondary small-button photo-picker">Foto<input class="sr-only" type="file" accept="image/*" capture="environment" multiple data-task-photo="${esc(task.id)}"></label>${taskPhotoShareButton(task.id)}<button type="button" class="quiet small-button" data-task-edit="${esc(task.id)}">Editar</button><button type="button" class="danger small-button" data-task-archive="${esc(task.id)}">Arquivar</button></div></article>`;
    }).join('');
    return `<section class="task-category-group"><h2>${esc(category)}</h2><div class="task-category-list" data-task-category-list data-task-group="${esc(category)}">${cards}</div></section>`;
  }).join('');
  const filters = `<div class="task-filter" aria-label="Filtrar tarefas por área">${['all', ...TASK_CATEGORIES].map(category => `<button type="button" data-task-filter="${esc(category)}" class="${taskFilter === category ? 'selected' : ''}" aria-pressed="${taskFilter === category}">${category === 'all' ? 'Todas' : esc(category)}</button>`).join('')}</div><div class="task-filter" aria-label="Filtrar tarefas por estado">${[['all','Todos os estados'],['pending','Pendentes'],['completed','Concluídas']].map(([value,label]) => `<button type="button" data-task-status="${value}" class="${taskStatusFilter === value ? 'selected' : ''}" aria-pressed="${taskStatusFilter === value}">${label}</button>`).join('')}</div><div class="task-filter" aria-label="Filtrar tarefas por data">${[['all','Todas as datas'],['today','Hoje'],['tomorrow','Amanhã'],['next-week','Próxima semana']].map(([value,label]) => `<button type="button" data-task-date="${value}" class="${taskDateFilter === value ? 'selected' : ''}" aria-pressed="${taskDateFilter === value}">${label}</button>`).join('')}</div><div class="task-filter"><button type="button" data-task-photo-filter class="${taskPhotoFilter ? 'selected' : ''}" aria-pressed="${taskPhotoFilter}">Com foto pendente</button></div>`;
  main.innerHTML = `${pageHeading('Tarefas')}${filters}<p class="drag-hint">Use ↑ e ↓ para ordenar dentro da categoria.</p><div class="task-list">${groups || '<div class="empty">Nenhuma tarefa nesta categoria.</div>'}</div><details id="taskEditor" class="card editor-card"><summary>Adicionar tarefa</summary>${taskFormMarkup()}</details>`;
  bindDynamicNameRows(document.querySelector('[data-mission-name-list]'), missionBatchRowMarkup);
  bindTaskPlanningControls(main);
  document.querySelectorAll('[data-task-move]').forEach(button => button.addEventListener('click', () => moveTaskWithinCategory(button.dataset.taskMove, Number(button.dataset.delta))));
  document.querySelector('#taskForm').addEventListener('submit', addTask);
  document.querySelectorAll('[data-task-filter]').forEach(button => button.addEventListener('click', () => { taskFilter = button.dataset.taskFilter; renderTasks(); }));
  document.querySelectorAll('[data-task-status]').forEach(button => button.addEventListener('click', () => { taskStatusFilter = button.dataset.taskStatus; renderTasks(); }));
  document.querySelectorAll('[data-task-date]').forEach(button => button.addEventListener('click', () => { taskDateFilter = button.dataset.taskDate; renderTasks(); }));
  document.querySelector('[data-task-photo-filter]')?.addEventListener('click', () => { taskPhotoFilter = !taskPhotoFilter; renderTasks(); });
  document.querySelectorAll('[data-task-check]').forEach(input => input.addEventListener('change', () => setTaskDone(input.dataset.taskCheck, input.checked, input)));
  document.querySelectorAll('[data-task-photo]').forEach(input => input.addEventListener('change', async () => {
    await appendPhotos(taskPhotoQueue, input.dataset.taskPhoto, input.files);
    input.value = '';
    renderTasks();
  }));
  bindPhotoQueueActions(taskPhotoQueue, 'task', renderTasks);
  bindPhotoCaptionEditors();
  document.querySelectorAll('[data-task-photo-share]').forEach(button => button.addEventListener('click', () => shareTaskPhotos(button.dataset.taskPhotoShare)));
  document.querySelectorAll('[data-task-edit]').forEach(button => button.addEventListener('click', () => editTask(button.dataset.taskEdit)));
  document.querySelectorAll('[data-task-archive]').forEach(button => button.addEventListener('click', () => archiveTask(button.dataset.taskArchive)));
  document.querySelectorAll('[data-task-copy]').forEach(button => button.addEventListener('click', () => copyTaskNote(button.dataset.taskCopy)));
}
async function setTaskDone(id, checked, input = null) {
  const shiftId = activeShift.id;
  const previous = activeShift.taskProgress?.[id];
  const taskProgress = { ...(activeShift.taskProgress || {}) };
  if (checked) taskProgress[id] = { count: 1, updatedAt: new Date().toISOString() };
  else delete taskProgress[id];
  await saveShift({ taskProgress });
  if (taskStatusFilter !== 'all') renderTasks();
  else input?.closest('.task-card')?.classList.toggle('completed', checked);
  showUndoToast(checked ? 'Tarefa concluída.' : 'Tarefa reaberta.', async () => {
    const saved = await getOne(db, 'shifts', shiftId);
    if (!saved) { showToast('O plantão não está disponível para desfazer.'); return; }
    const reverted = { ...(saved.taskProgress || {}) };
    if (previous) reverted[id] = previous;
    else delete reverted[id];
    await saveOne(db, 'shifts', { ...saved, taskProgress: reverted, updatedAt: new Date().toISOString() });
    if (activeShift?.id === shiftId) activeShift = { ...activeShift, taskProgress: reverted };
    renderTasks();
  });
}

async function moveTaskWithinCategory(id, delta) {
  const stored = (await getAll(db, 'tasks')).filter(task => task.active !== false);
  const target = stored.find(task => task.id === id);
  if (!target) return;
  const category = normalizeTaskCategory(target);
  const current = stored.filter(task => normalizeTaskCategory(task) === category).sort((a, b) => (Number(a.order) || 0) - (Number(b.order) || 0));
  const reordered = reorderWithinCategory(current, id, delta);
  if (reordered.every((task, index) => task.id === current[index]?.id)) return;
  await Promise.all(reordered.map((task, index) => saveOne(db, 'tasks', { ...task, order: (index + 1) * 10 })));
  showToast('Ordem das tarefas salva.');
  renderTasks();
}
async function addTask(event) {
  event.preventDefault();
  const formElement = event.currentTarget;
  const form = new FormData(formElement);
  const id = String(form.get('id') || '');
  const all = await getAll(db, 'tasks');
  if (id) {
    const existing = await getOne(db, 'tasks', id);
    if (!existing) { showToast('Esta tarefa não está mais disponível.'); return; }
    const title = String(form.get('title') || '').trim();
    if (!title) { showToast('Informe o nome da tarefa.'); return; }
    const planning = normalizeTaskPlanning({ priority: form.get('priority'), plannedDate: form.get('plannedDate'), plannedTime: form.get('plannedTime'), repeat: form.get('repeat'), repeatDays: form.getAll('repeatDays').map(Number) });
    await saveOne(db, 'tasks', { ...existing, title, note: String(form.get('note') || '').trim(), category: TASK_CATEGORIES.includes(form.get('category')) ? String(form.get('category')) : 'Cozinha', copyableNote: form.get('copyableNote') === 'on', ...planning, active: true, editable: true });
    showToast('Tarefa atualizada.');
  } else {
    const entries = [...formElement.querySelectorAll('[data-mission-row]')].map(row => ({
      title: String(row.querySelector('[name="title"]')?.value || '').trim(),
      note: String(row.querySelector('[name="note"]')?.value || '').trim(),
      category: TASK_CATEGORIES.includes(row.querySelector('[name="category"]')?.value) ? row.querySelector('[name="category"]').value : 'Cozinha',
      copyableNote: row.querySelector('[name="copyableNote"]')?.checked === true,
      ...normalizeTaskPlanning({ priority: row.querySelector('[name="priority"]')?.value, plannedDate: row.querySelector('[name="plannedDate"]')?.value, plannedTime: row.querySelector('[name="plannedTime"]')?.value, repeat: row.querySelector('[name="repeat"]')?.value, repeatDays: [...row.querySelectorAll('[name="repeatDays"]:checked')].map(input => Number(input.value)) })
    })).filter(entry => entry.title);
    if (!entries.length) { showToast('Informe ao menos uma tarefa.'); return; }
    const baseOrder = Math.max(0, ...all.map(item => Number(item.order) || 0));
    const now = new Date().toISOString();
    for (const [index, entry] of entries.entries()) await saveOne(db, 'tasks', { id: makeLocalId('task'), ...entry, type: 'check', maxPerShift: 1, active: true, editable: true, order: baseOrder + (index + 1) * 10, createdAt: now });
    showToast(`${entries.length} tarefa(s) adicionada(s).`);
  }
  renderTasks();
}

async function editTask(id) {
  const task = await getOne(db, 'tasks', id);
  if (!task) return;
  const editor = document.querySelector('#taskEditor');
  editor.open = true;
  editor.innerHTML = `<summary>Editar tarefa</summary>${taskFormMarkup(task)}`;
  bindTaskPlanningControls(editor);
  document.querySelector('#taskForm').addEventListener('submit', addTask);
  document.querySelector('#archiveTaskEdit').addEventListener('click', () => archiveTask(id));
  editor.scrollIntoView({ behavior: 'smooth', block: 'center' });
}

async function archiveTask(id) {
  const task = await getOne(db, 'tasks', id);
  if (!task || !confirm(`Arquivar “${task.title}”? Ela ficará na lixeira e poderá ser restaurada.`)) return;
  const entry = await moveToTrash(db, 'tasks', id, { action: 'archived' });
  if (!entry) { showToast('Esta tarefa não está mais disponível.'); return; }
  taskPhotoQueue.delete(id);
  showUndoToast('Tarefa arquivada.', async () => {
    const restored = await restoreFromTrash(db, entry.id);
    if (restored.restored) { await loadPendingPhotos(); showToast('Tarefa restaurada.'); }
    else showToast('Não foi possível desfazer. A tarefa continua na lixeira.');
    renderTasks();
  });
  renderTasks();
}

async function shareTaskPhotos(taskId) {
  const task = await getOne(db, 'tasks', taskId);
  const photos = taskPhotoQueue.get(taskId) || [];
  if (!photos.length) return;
  const key = `task:${taskId}`;
  const fallback = `Tarefa ${task?.title || ''}✅`;
  const caption = photoCaptionValue(key, fallback);
  if (!await persistPhotoCaptionBeforeShare(key, caption)) return;
  const result = await shareFiles(photos.map(photo => photo.file), caption);
  if (result.shared) {
    if (!await markPhotosShared(photos, 'task', taskId)) { renderTasks(); return; }
    taskPhotoQueue.delete(taskId);
    showToast('Compartilhamento aberto. Escolha o WhatsApp e o grupo.');
    renderTasks();
  } else {
    await updatePhotoAttemptState(photos, 'task', taskId, result.cancelled ? 'cancelled' : 'failed');
    showToast(result.cancelled ? 'Compartilhamento cancelado; as fotos continuam na lista.' : 'Não foi possível compartilhar em lote. Use ↓ para baixar fotos individualmente; a lista foi mantida.');
    renderTasks();
  }
}

async function copyTaskNote(taskId) {
  const task = await getOne(db, 'tasks', taskId);
  if (!isCopyableTaskNote(task)) { showToast('Ative “Permitir copiar observação” no editor da tarefa.'); return; }
  const text = String(task.note || '');
  try {
    if (navigator.clipboard?.writeText) await navigator.clipboard.writeText(text);
    else {
      const field = document.createElement('textarea');
      field.value = text;
      field.setAttribute('readonly', '');
      field.style.position = 'fixed';
      field.style.opacity = '0';
      document.body.append(field);
      field.select();
      const copied = document.execCommand('copy');
      field.remove();
      if (!copied) throw new Error('Clipboard indisponível.');
    }
    showToast('Observação copiada. Cole no grupo quando estiver pronto.');
  } catch {
    showToast('Não foi possível copiar. Tente novamente ou selecione o texto manualmente.');
  }
}

const TRASH_RETENTION_OPTIONS = [30, 60, 90, 0];

function trashRetentionLabel(days) {
  return days === 0 ? 'Nunca apagar sozinho' : `${days} dias`;
}

async function renderTrash() {
  const setting = await getOne(db, 'settings', 'trash-retention');
  const savedDays = Number(setting?.value);
  const retentionDays = TRASH_RETENTION_OPTIONS.includes(savedDays) ? savedDays : 0;
  const removedCount = await purgeExpiredTrash(db, retentionDays);
  const entries = (await getAll(db, 'trash')).sort((a, b) => String(b.deletedAt).localeCompare(String(a.deletedAt)));
  const options = TRASH_RETENTION_OPTIONS.map(days => `<option value="${days}" ${days === retentionDays ? 'selected' : ''}>${trashRetentionLabel(days)}</option>`).join('');
  const cards = entries.map(entry => {
    const deleted = new Date(entry.deletedAt);
    const date = Number.isNaN(deleted.getTime()) ? 'Data não disponível' : deleted.toLocaleString('pt-BR');
    return `<article class="trash-item"><div><strong>${esc(trashRecordLabel(entry))}</strong><small>Removido em ${esc(date)}</small></div><div class="trash-actions"><button type="button" class="secondary small-button" data-trash-restore="${esc(entry.id)}">Restaurar</button><button type="button" class="danger small-button" data-trash-delete="${esc(entry.id)}">Apagar de vez</button></div></article>`;
  }).join('');
  main.innerHTML = `${pageHeading('Lixeira')}<section class="card"><div class="field"><label for="trashRetention">Apagar itens da lixeira após</label><select id="trashRetention">${options}</select></div><p>Por padrão, nada é apagado sozinho. Se escolher um prazo, os itens antigos serão removidos ao abrir a lixeira. Apagar de vez não pode ser desfeito.</p></section><section class="card history-card"><h2>Itens removidos <span class="tag">${entries.length}</span></h2>${cards || '<div class="empty">A lixeira está vazia.</div>'}</section>`;
  document.querySelector('#trashRetention')?.addEventListener('change', async event => {
    const days = Number(event.target.value);
    if (!TRASH_RETENTION_OPTIONS.includes(days)) return;
    await saveOne(db, 'settings', { id: 'trash-retention', value: days });
    showToast(days ? `Itens serão apagados após ${days} dias.` : 'A limpeza automática foi desligada.');
    renderTrash();
  });
  document.querySelectorAll('[data-trash-restore]').forEach(button => button.addEventListener('click', () => restoreTrashItem(button.dataset.trashRestore)));
  document.querySelectorAll('[data-trash-delete]').forEach(button => button.addEventListener('click', () => permanentlyDeleteTrashItem(button.dataset.trashDelete)));
  if (removedCount) showToast(`${removedCount} item(ns) antigo(s) apagado(s), conforme o prazo escolhido.`);
}

async function restoreTrashItem(id) {
  const result = await restoreFromTrash(db, id);
  if (!result.restored) {
    showToast(result.reason === 'conflict' ? 'Já existe um item com esse identificador. O item continua na lixeira.' : 'Esse item não está mais na lixeira.');
    return;
  }
  await loadPendingPhotos();
  showToast('Item restaurado.');
  renderTrash();
}

async function permanentlyDeleteTrashItem(id) {
  const entry = await getOne(db, 'trash', id);
  if (!entry || !confirm(`Apagar de vez “${trashRecordLabel(entry)}”? Essa ação não pode ser desfeita.`)) return;
  await deleteOne(db, 'trash', id);
  showToast('Item apagado de vez.');
  renderTrash();
}

async function renderHistory() {
  const shifts = (await getAll(db, 'shifts')).sort((a, b) => String(b.date).localeCompare(String(a.date)) || String(b.createdAt).localeCompare(String(a.createdAt)));
  const status = await getBackupStatus();
  const snapshot = await getBackupSnapshot();
  const needsAttention = backupNeedsAttention(status, snapshot);
  const statusText = needsAttention ? 'Backup precisa de atenção' : 'Backup confirmado';
  const statusClass = needsAttention ? 'backup-status attention' : 'backup-status confirmed';
  const changeText = status?.snapshot && JSON.stringify(status.snapshot) !== JSON.stringify(snapshot) ? 'Há alterações desde o backup confirmado.' : 'Nenhuma alteração detectada desde o backup.';
  main.innerHTML = `${pageHeading('Histórico')}<section class="card backup-card"><div class="row"><h2>Backup seguro</h2><span class="tag ${needsAttention ? 'backup-tag-attention' : 'backup-tag-confirmed'}">${statusText}</span></div><p>Os dados estão salvos neste aparelho. O backup externo só existe depois que você salvar o arquivo fora do navegador.</p><div class="backup-status ${statusClass}"><strong>Último backup gerado</strong><span>${backupDateLabel(status?.exportedAt)}</span><small>${status?.fileName ? `Arquivo: ${esc(status.fileName)} · ` : ''}${esc(changeText)}${status?.counts ? ` Inclui ${status.counts.shifts || 0} plantão(s), ${status.counts.routes || 0} rotas, ${status.counts.tasks || 0} tarefas e ${status.counts.photos || 0} fotos.` : ''}${status?.exportedAt && Date.now() - Date.parse(status.exportedAt) > 7 * 24 * 60 * 60 * 1000 ? ' Backup com mais de 7 dias.' : ''}</small></div><div class="action-row"><button type="button" id="exportBackup" class="secondary">Gerar e salvar backup</button><label class="quiet import-label">Importar<input id="importBackup" class="sr-only" type="file" accept="application/json,.json"></label></div>${status?.exportedAt && !status?.confirmedAt ? '<button type="button" id="confirmBackup" class="primary wide-button">Confirmei que salvei o arquivo</button>' : ''}</section>
    <section class="card history-card"><h2>Plantões salvos <span class="tag">${shifts.length}</span></h2>${shifts.length ? `<div class="list">${shifts.map(shift => `<div class="list-item history-item"><div class="history-item-main"><strong>${esc(shift.title)}</strong><small>${shift.id === activeShift?.id ? 'Aberto agora' : shiftTypeLabel(shift.type)}</small></div><div class="history-actions"><button type="button" class="secondary small-button" data-open-shift="${esc(shift.id)}">Abrir</button><button type="button" class="danger small-button" data-delete-shift="${esc(shift.id)}">Apagar</button></div></div>`).join('')}</div>` : '<div class="empty">Nenhum plantão salvo.</div>'}</section><p class="footer-note">Dados locais neste aparelho.</p>`;
  const fileSizeLabel = document.createElement('small');
  fileSizeLabel.className = 'backup-file-size';
  fileSizeLabel.textContent = `Tamanho do último arquivo: ${backupSizeLabel(status?.fileSize)}`;
  document.querySelector('.backup-status')?.append(fileSizeLabel);
  document.querySelector('#exportBackup').addEventListener('click', async () => {
    try {
      const backup = await exportBackup(db);
      const fileName = `plano-de-chao-backup-${localDateISO()}.json`;
      const blob = new Blob([JSON.stringify(backup, null, 2)], { type: 'application/json' });
      const method = await saveBackupFile(blob, fileName);
      await saveOne(db, 'settings', { id: BACKUP_STATUS_ID, value: { exportedAt: backup.exportedAt, confirmedAt: '', fileName, fileSize: blob.size, snapshot: await getBackupSnapshot(), counts: Object.fromEntries(Object.entries(backup.data).map(([key, value]) => [key, value.length])) } });
      showToast(method === 'seletor' ? 'Backup salvo no local escolhido. Confirme abaixo.' : 'Download do backup iniciado. Confirme abaixo após guardar o arquivo.');
      renderHistory();
    } catch (error) {
      if (error?.name !== 'AbortError') showToast('Não foi possível salvar o backup.');
    }
  });
  document.querySelector('#confirmBackup')?.addEventListener('click', async () => {
    const current = await getBackupStatus();
    if (!current?.exportedAt) return;
    await saveOne(db, 'settings', { id: BACKUP_STATUS_ID, value: { ...current, confirmedAt: new Date().toISOString() } });
    showToast('Backup marcado como confirmado.');
    renderHistory();
  });
  document.querySelector('#importBackup').addEventListener('change', async event => {
    const file = event.target.files?.[0];
    if (!file) return;
    try {
      const backupText = await file.text();
      const preview = await previewBackup(db, backupText);
      const { new: newCount, same, conflicts } = preview.total;
      const summary = `Novos: ${newCount}\n\nIguais aos locais: ${same}\n\nConflitos: ${conflicts}\n\n\n\nOs registros existentes serão mantidos. Importar somente os novos?`;
      if (!confirm(summary)) { showToast('Importação cancelada; seus dados não foram alterados.'); return; }
      const counts = await importBackup(db, backupText);
      await seedIfEmpty(db, ROUTE_SEED, TASK_SEED);
      await loadCategories();
      await loadLaunchConfig();
      await loadPhotoCaptionTemplates();
      await loadReportTemplate();
      await loadActiveShift();
      await loadPendingPhotos();
      reportDraftOwner = null;
      showToast(`Backup analisado: ${counts.shifts} novos, ${counts.skipped || 0} preservados${counts.conflicts ? `, ${counts.conflicts} conflito(s)` : ''}.`);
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
  document.querySelectorAll('[data-delete-shift]').forEach(button => button.addEventListener('click', () => deleteShiftFromHistory(button.dataset.deleteShift)));
}

async function deleteShiftFromHistory(id) {
  const shift = await getOne(db, 'shifts', id);
  if (!shift) { showToast('Este plantão já não existe.'); return; }
  if (!confirm(`Mover “${shift.title}” para a lixeira?`)) return;
  const entry = await moveToTrash(db, 'shifts', id);
  if (!entry) { showToast('Este plantão não está mais disponível.'); return; }
  wastePhotoQueue.delete(id);
  const wasActive = activeShift?.id === id;
  if (wasActive) {
    localStorage.removeItem(ACTIVE_KEY);
    activeShift = null;
  }
  showUndoToast('Plantão movido para a lixeira.', async () => {
    const restored = await restoreFromTrash(db, entry.id);
    if (!restored.restored) { showToast('Não foi possível restaurar o plantão. Ele continua na lixeira.'); return; }
    if (wasActive) { activeShift = restored.item; localStorage.setItem(ACTIVE_KEY, restored.item.id); await loadPendingPhotos(); }
    showToast('Plantão restaurado.');
    render();
  });
  renderHistory();
}

function updateNetworkBadge() {
  const badge = document.querySelector('#networkBadge');
  const online = navigator.onLine;
  badge.textContent = online ? 'Online' : 'Offline';
  badge.classList.toggle('offline', !online);
  const shiftStatus = document.querySelector('.shift-network-state');
  if (shiftStatus) shiftStatus.textContent = online ? 'Online' : 'Offline';
}

function showUpdateBanner(registration) {
  const banner = document.querySelector('#updateBanner');
  const button = document.querySelector('#applyUpdate');
  if (!banner || !button || !registration?.waiting) return;
  banner.hidden = false;
  if (button.dataset.bound) return;
  button.dataset.bound = 'true';
  button.addEventListener('click', () => {
    sessionStorage.setItem('plano-chao-updating', '1');
    registration.waiting.postMessage({ type: 'SKIP_WAITING' });
  });
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (sessionStorage.getItem('plano-chao-updating') !== '1') return;
    sessionStorage.removeItem('plano-chao-updating');
    window.location.reload();
  }, { once: true });
}

function watchServiceWorker(registration) {
  swRegistration = registration;
  showUpdateBanner(registration);
  registration.addEventListener('updatefound', () => {
    const worker = registration.installing;
    if (!worker) return;
    worker.addEventListener('statechange', () => {
      if (worker.state === 'installed' && navigator.serviceWorker.controller) showUpdateBanner(registration);
    });
  });
}

async function start() {
  try {
    db = await openDatabase();
    await seedIfEmpty(db, ROUTE_SEED, TASK_SEED);
    await loadCategories();
    await loadLaunchConfig();
    await loadPhotoCaptionTemplates();
    await loadReportTemplate();
    await loadTheme();
    await loadAppearance();
    await loadActiveShift();
    await loadPendingPhotos();
    document.querySelectorAll('.nav-button').forEach(button => button.addEventListener('click', () => navTo(button.dataset.view)));
    bindTopMenu();
    bindThemeToggle();
    bindViewButtons();
    window.addEventListener('online', updateNetworkBadge);
    window.addEventListener('offline', updateNetworkBadge);
    updateNetworkBadge();
    render();
    if ('serviceWorker' in navigator && location.protocol !== 'file:') {
      navigator.serviceWorker.register('./sw.js').then(registration => {
        watchServiceWorker(registration);
        return registration.update();
      }).catch(() => {});
    }
  } catch (error) {
    main.innerHTML = `${pageHeading('Erro ao abrir')}<section class="card notice">${esc(error.message)} <button type="button" class="quiet" data-view="shift">Voltar</button></section>`;
    bindViewButtons();
  }
}

start();
