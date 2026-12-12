export const HOUR_BLOCKS = Array.from({ length: 24 }, (_, hour) => {
  const start = String(hour).padStart(2, '0');
  const end = String((hour + 1) % 24).padStart(2, '0');
  return `${start} - ${end}`;
});

export function normalizeDoubleCheckEntry(entry = {}) {
  const pad = value => String(value ?? '').trim().replace(/\D/g, '').slice(0, 2).padStart(2, '0');
  const rawDate = String(entry.date ?? '').trim();
  const dateDigits = rawDate.includes('/')
    ? rawDate.split('/').map(value => pad(value)).join('').slice(0, 6)
    : rawDate.replace(/\D/g, '').slice(0, 6);
  const hasLegacyParts = entry.day != null || entry.month != null || entry.year != null;
  const legacyDigits = [entry.day, entry.month, entry.year].map(value => pad(value)).join('');
  const digits = hasLegacyParts && dateDigits.length < 6 ? legacyDigits : (dateDigits || legacyDigits);
  const day = digits.slice(0, 2);
  const month = digits.slice(2, 4);
  const year = digits.slice(4, 6);
  const normalized = {
    ...entry,
    item: String(entry.item || '').trim().toLocaleUpperCase('pt-BR'),
    day: day || '00',
    month: month || '00',
    year,
    checked: digits.length === 6 || entry.checked === true
  };
  if (!hasLegacyParts || rawDate) normalized.date = digits.length ? [day, month, year].filter(Boolean).join('/') : '';
  return normalized;
}

export const TASK_CATEGORIES = ['SMP', 'Cozinha', 'Balcão', 'Drive-Thru', 'Delivery'];

const LEGACY_AREA_MAP = {
  kitchen: 'Cozinha',
  general: 'Rota de Validade'
};

export function normalizeRouteAreas(areas = []) {
  const source = Array.isArray(areas) ? areas : areas ? [areas] : [];
  return [...new Set(source.map(area => LEGACY_AREA_MAP[area] || String(area).trim()).filter(Boolean))];
}

export function normalizeRouteItem(item = {}) {
  const areas = normalizeRouteAreas(item.areas || item.area || []);
  const oldLocation = String(item.location || '').trim();
  const locationDetail = item.locationDetail || (
    oldLocation && !areas.includes(oldLocation) && !Object.values(LEGACY_AREA_MAP).includes(oldLocation)
      ? oldLocation
      : ''
  );
  return {
    ...item,
    areas,
    location: areas[0] || oldLocation,
    locationDetail
  };
}

export function normalizeTaskCategory(task = {}) {
  return TASK_CATEGORIES.includes(task.category) ? task.category : 'Cozinha';
}

export function filterTasksByStatus(tasks = [], filter = 'all', progress = {}) {
  if (filter === 'pending') return tasks.filter(task => !(Number(progress[task.id]?.count) > 0));
  if (filter === 'completed') return tasks.filter(task => Number(progress[task.id]?.count) > 0);
  return [...tasks];
}

function validDateISO(value) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [year, month, day] = value.split('-').map(Number);
  const date = new Date(year, month - 1, day, 12);
  return date.getFullYear() === year && date.getMonth() === month - 1 && date.getDate() === day;
}

export function normalizeTaskPlanning(task = {}) {
  const priority = ['normal', 'high', 'urgent'].includes(task.priority) ? task.priority : 'normal';
  const plannedDate = typeof task.plannedDate === 'string' && validDateISO(task.plannedDate) ? task.plannedDate : '';
  const plannedTime = typeof task.plannedTime === 'string' && /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(task.plannedTime) ? task.plannedTime : '';
  const repeat = ['none', 'daily', 'weekly', 'custom'].includes(task.repeat) ? task.repeat : 'none';
  const repeatDays = repeat === 'custom' && Array.isArray(task.repeatDays)
    ? [...new Set(task.repeatDays.filter(day => Number.isInteger(day) && day >= 0 && day <= 6))].sort((a, b) => a - b)
    : [];
  return { priority, plannedDate, plannedTime, repeat, repeatDays };
}

function addDaysToISO(dateISO, days) {
  if (!validDateISO(dateISO)) return '';
  const [year, month, day] = dateISO.split('-').map(Number);
  const date = new Date(year, month - 1, day, 12);
  date.setDate(date.getDate() + days);
  return localDateISO(date);
}

export function filterTasksByDate(tasks = [], filter = 'all', todayISO = localDateISO()) {
  if (filter === 'all') return [...tasks];
  if (!validDateISO(todayISO)) return [];
  if (filter === 'today') return tasks.filter(task => task.plannedDate === todayISO);
  if (filter === 'tomorrow') {
    const tomorrow = addDaysToISO(todayISO, 1);
    return tasks.filter(task => task.plannedDate === tomorrow);
  }
  if (filter === 'next-week') {
    const [year, month, day] = todayISO.split('-').map(Number);
    const weekdayFromMonday = (new Date(year, month - 1, day, 12).getDay() + 6) % 7;
    const start = addDaysToISO(todayISO, 7 - weekdayFromMonday);
    const end = addDaysToISO(start, 6);
    return tasks.filter(task => typeof task.plannedDate === 'string' && task.plannedDate >= start && task.plannedDate <= end);
  }
  return [...tasks];
}

export function filterTasksWithPendingPhoto(tasks = [], pendingTaskIds = new Set()) {
  return tasks.filter(task => pendingTaskIds.has(task.id));
}
export function reorderWithinCategory(tasks = [], id, delta) {
  const list = [...tasks];
  const index = list.findIndex(task => task.id === id);
  const nextIndex = index + Number(delta || 0);
  if (index < 0 || nextIndex < 0 || nextIndex >= list.length) return list;
  [list[index], list[nextIndex]] = [list[nextIndex], list[index]];
  return list;
}

export function matchesSearch(value, query) {
  const normalize = input => String(input ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLocaleLowerCase('pt-BR').trim();
  const needle = normalize(query);
  return !needle || normalize(value).includes(needle);
}

export function isCopyableTaskNote(task = {}) {
  return Boolean(task && typeof task === 'object' && task.copyableNote === true && String(task.note || '').trim());
}

export function normalizeLaunchConfig(value, defaults = { categories: [], presets: {} }) {
  const source = value && typeof value === 'object' ? value : defaults;
  const sourceCategories = Array.isArray(source.categories) && source.categories.length
    ? source.categories
    : (defaults.categories || []);
  const categories = sourceCategories
    .filter(category => category && typeof category.id === 'string' && String(category.name || '').trim())
    .map((category, index) => ({
      ...category,
      id: category.id,
      name: String(category.name).trim(),
      kind: String(category.kind || 'custom'),
      supportsPhotos: category.supportsPhotos === true,
      active: category.active !== false,
      order: Number.isFinite(Number(category.order)) ? Number(category.order) : (index + 1) * 10
    }))
    .sort((a, b) => a.order - b.order || a.name.localeCompare(b.name, 'pt-BR'));
  const presets = {};
  for (const category of categories) {
    const configured = source.presets?.[category.id];
    const fallback = defaults.presets?.[category.id] || [];
    const items = Array.isArray(configured) ? configured : fallback;
    presets[category.id] = [...new Set(items.map(item => String(item || '').trim()).filter(Boolean))];
  }
  return { categories, presets };
}

export function normalizePhotoCaptionTemplates(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return {};
  return Object.fromEntries(Object.entries(value).filter(([key, caption]) => typeof key === 'string' && typeof caption === 'string'));
}

export function resolvePhotoCaption(key, fallback, templates = {}) {
  const normalizedKey = String(key ?? '');
  const normalized = normalizePhotoCaptionTemplates(templates);
  return Object.prototype.hasOwnProperty.call(normalized, normalizedKey)
    ? normalized[normalizedKey]
    : String(fallback ?? '');
}

const DEFAULT_REPORT_METRICS = [
  { id: 'mfy', label: 'MFY', maxSeconds: 50, timeFormat: 'seconds' },
  { id: 'oepe', label: 'OEPE', maxSeconds: 120, timeFormat: 'seconds' },
  { id: 'r2p', label: 'R2P', maxSeconds: 90, timeFormat: 'seconds' },
  { id: 'delivery', label: 'Delivery', maxSeconds: 300, timeFormat: 'duration' }
];

const DEFAULT_REPORT_DAY_METRICS = [
  ...DEFAULT_REPORT_METRICS,
  { id: 'ready-button', label: 'Botão pronto', minPercent: 90, metricType: 'percentage' }
];

export const DEFAULT_REPORT_TEMPLATE = {
  version: 3,
  displayTitle: 'Relatório Tempos',
  reportHeading: 'Acompanhamento Loja (DCR)',
  sections: [
    { id: 'last-hour', title: 'Tempos acumulados última hora', optional: false, dateRange: false, fields: DEFAULT_REPORT_METRICS },
    { id: 'day', title: 'Tempos acumulados do dia', optional: false, dateRange: false, fields: DEFAULT_REPORT_DAY_METRICS },
    { id: 'shift', title: 'Tempos acumulados do plantão', optional: false, dateRange: false, fields: DEFAULT_REPORT_METRICS },
    { id: 'month', title: 'Tempos acumulados do mês', optional: true, dateRange: true, fields: DEFAULT_REPORT_METRICS }
  ],
  otherTitle: 'Indicadores comerciais',
  otherFields: [
    { id: 'current-sales', label: 'Venda do Atual', prefix: 'R$ ' },
    { id: 'gp', label: 'G.P.', prefix: '' },
    { id: 'ga', label: 'G.A.', prefix: '' }
  ],
  includeTodos: true,
  footer: '@todos'
};

function normalizeReportFields(value, fallback = []) {
  const fields = Array.isArray(value) ? value : fallback;
  return fields.map((field, index) => {
    const inherited = fallback.find(item => item.id === field?.id) || {};
    const rawLimit = field?.maxSeconds ?? inherited.maxSeconds;
    const maxSeconds = rawLimit === undefined || rawLimit === null || rawLimit === '' ? undefined : Number(rawLimit);
    const rawMinPercent = field?.minPercent ?? inherited.minPercent;
    const minPercent = rawMinPercent === undefined || rawMinPercent === null || rawMinPercent === '' ? undefined : Number(rawMinPercent);
    const timeFormat = String(field?.timeFormat || inherited.timeFormat || '');
    const metricType = String(field?.metricType || inherited.metricType || '');
    return {
      id: String(field?.id || `field-${index + 1}`),
      label: String(field?.label || '').trim(),
      prefix: String(field?.prefix || ''),
      ...(Number.isFinite(maxSeconds) ? { maxSeconds } : {}),
      ...(Number.isFinite(minPercent) ? { minPercent } : {}),
      ...(metricType ? { metricType } : {}),
      ...(timeFormat ? { timeFormat } : {})
    };
  }).filter(field => field.label);
}

export function normalizeReportTemplate(value) {
  const source = value && typeof value === 'object' && !Array.isArray(value) ? value : {};
  const templateVersion = Number(source.version) || 1;
  const sourceSections = Array.isArray(source.sections) ? source.sections : DEFAULT_REPORT_TEMPLATE.sections;
  const sections = sourceSections.map((section, index) => {
    const fallback = DEFAULT_REPORT_TEMPLATE.sections.find(item => item.id === section?.id) || DEFAULT_REPORT_TEMPLATE.sections[index];
    return {
      id: String(section?.id || fallback?.id || `section-${index + 1}`),
      title: String(section?.title || fallback?.title || '').trim(),
      optional: typeof section?.optional === 'boolean' ? section.optional : (fallback?.optional === true),
      dateRange: typeof section?.dateRange === 'boolean' ? section.dateRange : (fallback?.dateRange === true),
      fields: normalizeReportFields(section?.fields, fallback?.fields || [])
    };
  }).filter(section => section.title);
  if (templateVersion < DEFAULT_REPORT_TEMPLATE.version) {
    const daySection = sections.find(section => section.id === 'day');
    const readyButton = DEFAULT_REPORT_DAY_METRICS.find(field => field.id === 'ready-button');
    if (daySection && readyButton && !daySection.fields.some(field => field.id === readyButton.id)) {
      daySection.fields.push({ ...readyButton });
    }
  }
  return {
    version: DEFAULT_REPORT_TEMPLATE.version,
    displayTitle: String(source.displayTitle || DEFAULT_REPORT_TEMPLATE.displayTitle).trim() || DEFAULT_REPORT_TEMPLATE.displayTitle,
    reportHeading: String(source.reportHeading || DEFAULT_REPORT_TEMPLATE.reportHeading).trim() || DEFAULT_REPORT_TEMPLATE.reportHeading,
    sections,
    otherTitle: String(templateVersion < 3 && source.otherTitle === 'Outras' ? DEFAULT_REPORT_TEMPLATE.otherTitle : source.otherTitle || DEFAULT_REPORT_TEMPLATE.otherTitle).trim() || DEFAULT_REPORT_TEMPLATE.otherTitle,
    otherFields: normalizeReportFields(source.otherFields, DEFAULT_REPORT_TEMPLATE.otherFields),
    includeTodos: typeof source.includeTodos === 'boolean' ? source.includeTodos : DEFAULT_REPORT_TEMPLATE.includeTodos,
    footer: String(source.footer ?? DEFAULT_REPORT_TEMPLATE.footer)
  };
}

export function parseReportTimeSeconds(value) {
  const raw = String(value ?? '').trim().toLowerCase().replace(/\s+/g, '').replace(',', '.');
  if (!raw) return null;
  const normalized = raw.replace(/[✅❌]$/, '');
  if (/^\d+(?:\.\d+)?$/.test(normalized)) return Number(normalized);
  let match = normalized.match(/^(\d+):([0-5]?\d)(?:m|min)?$/);
  if (match) return Number(match[1]) * 60 + Number(match[2]);
  match = normalized.match(/^(\d+(?:\.\d+)?)(?:m|min|minutes?)(\d+(?:\.\d+)?)(?:s|sec|seconds?)?$/);
  if (match) return Number(match[1]) * 60 + Number(match[2]);
  match = normalized.match(/^(\d+(?:\.\d+)?)(?:s|sec|seconds?)$/);
  if (match) return Number(match[1]);
  match = normalized.match(/^(\d+(?:\.\d+)?)(?:m|min|minutes?)$/);
  if (match) return Number(match[1]) * 60;
  return null;
}

export function parseReportPercentage(value) {
  const raw = String(value ?? '').trim().replace(/\s+/g, '').replace(',', '.');
  if (!raw) return null;
  const normalized = raw.replace(/[✅❌]$/, '').replace(/%$/, '');
  if (!/^\d+(?:\.\d+)?$/.test(normalized)) return null;
  const percentage = Number(normalized);
  return percentage >= 0 && percentage <= 100 ? percentage : null;
}

export function classifyReportMetric(field, value) {
  const limit = Number(field?.maxSeconds);
  const percentLimit = Number(field?.minPercent);
  const percentageMetric = field?.metricType === 'percentage' && Number.isFinite(percentLimit);
  if (!Number.isFinite(limit) && !percentageMetric) return 'text';
  const raw = String(value ?? '').trim();
  if (!raw || /^sem\s*acesso(?:❌)?$/i.test(raw)) return 'missing';
  if (raw === '✅') return 'pass';
  if (raw === '❌') return 'fail';
  if (percentageMetric) {
    const percentage = parseReportPercentage(raw);
    if (!Number.isFinite(percentage)) return 'invalid';
    return percentage >= percentLimit ? 'pass' : 'fail';
  }
  const seconds = parseReportTimeSeconds(raw);
  if (!Number.isFinite(seconds)) return 'invalid';
  return seconds <= limit ? 'pass' : 'fail';
}

export function hasInvalidReportMetrics(templateValue, draft = {}) {
  const template = normalizeReportTemplate(templateValue);
  const values = draft?.values && typeof draft.values === 'object' ? draft.values : {};
  for (const section of template.sections) {
    const configured = draft?.includeSections?.[section.id];
    const included = typeof configured === 'boolean' ? configured : !section.optional;
    if (!included) continue;
    for (const field of section.fields) {
      const value = values[`${section.id}:${field.id}`];
      if (String(value ?? '').trim() && classifyReportMetric(field, value) === 'invalid') return true;
    }
  }
  return false;
}

export function buildReportText(templateValue, draft = {}, { shiftLabel = '', missingTime = 'Sem acesso❌' } = {}) {
  const template = normalizeReportTemplate(templateValue);
  const values = draft?.values && typeof draft.values === 'object' ? draft.values : {};
  const lines = [`*${template.reportHeading}*`, ''];
  for (const section of template.sections) {
    const configured = draft?.includeSections?.[section.id];
    const included = typeof configured === 'boolean' ? configured : !section.optional;
    if (!included) continue;
    const hasAnyValue = section.fields.some(field => String(values[`${section.id}:${field.id}`] ?? '').trim());
    if (section.optional && !hasAnyValue) continue;
    let heading = section.title;
    if (section.id === 'shift' && shiftLabel) heading = `${heading} ${shiftLabel}`;
    if (section.dateRange) {
      const start = String(draft?.monthStart ?? '1').trim();
      const end = String(draft?.monthEnd ?? '').trim();
      if (start && end) heading = `${heading} ${start} a ${end}`;
    }
    lines.push(`*${heading}*`);
    for (const field of section.fields) {
      const value = String(values[`${section.id}:${field.id}`] ?? '').trim();
      const status = classifyReportMetric(field, value);
      const statusEmoji = status === 'pass' ? '✅' : status === 'fail' ? '❌' : '';
      const preserveValue = field.metricType === 'percentage' || Number.isFinite(field.maxSeconds);
      const copiedValue = field.metricType === 'percentage'
        ? `${parseReportPercentage(value)}%`
        : value.replace(/\s*[✅❌]$/, '');
      const output = status === 'text' ? (value || missingTime)
        : status === 'missing' ? missingTime
          : preserveValue && statusEmoji
            ? `${copiedValue}${statusEmoji}`
          : status === 'pass' ? '✅'
            : status === 'fail' ? '❌' : 'Formato inválido';
      lines.push(`${field.label}: ${output}`);
    }
    lines.push('');
  }
  if (template.otherFields.length && draft?.includeOther !== false) {
    lines.push(`*${template.otherTitle}*`);
    for (const field of template.otherFields) {
      const value = String(values[field.id] ?? '').trim();
      const prefix = value && field.prefix && !value.startsWith(field.prefix.trim()) ? field.prefix : (value ? '' : field.prefix.trimEnd());
      lines.push(`${field.label}: ${prefix}${value}`);
    }
    lines.push('');
  }
  const includeTodos = typeof draft?.includeTodos === 'boolean' ? draft.includeTodos : template.includeTodos;
  if (includeTodos && template.footer.trim()) lines.push(template.footer.trim());
  return lines.join('\n').trim();
}

export function localDateISO(date = new Date()) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function previousWeekThursdayISO(date = new Date()) {
  const value = new Date(date);
  const daysSinceThursday = (value.getDay() + 7 - 4) % 7;
  value.setDate(value.getDate() - (daysSinceThursday + 7));
  return localDateISO(value);
}

export function dateLabel(dateISO) {
  const [year, month, day] = String(dateISO).split('-').map(Number);
  if (!year || !month || !day) return String(dateISO || 'Data sem título');
  return new Date(year, month - 1, day).toLocaleDateString('pt-BR', { day: '2-digit', month: 'short', year: 'numeric' });
}

export function shortTimeLabel(iso) {
  if (!iso) return '';
  return new Date(iso).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
}

export function normalizeLaunchHistory(value) {
  if (!Array.isArray(value) || value.length === 0) return [];
  const batches = [];
  const legacyItems = [];
  for (const record of value) {
    if (record && Array.isArray(record.items)) {
      batches.push({
        ...record,
        id: String(record.id || `launch-${batches.length + 1}`),
        createdAt: String(record.createdAt || ''),
        categoryId: String(record.categoryId || ''),
        categoryName: String(record.categoryName || ''),
        dashboardLaunched: record.dashboardLaunched === true,
        items: record.items.filter(item => item && typeof item === 'object').map(item => ({
          ...item,
          product: String(item.product || '').trim(),
          quantity: item.quantity ?? ''
        })).filter(item => item.product)
      });
    } else if (record && typeof record === 'object' && String(record.product || '').trim()) {
      legacyItems.push({ product: String(record.product).trim(), quantity: record.quantity ?? '' });
    }
  }
  if (legacyItems.length) batches.unshift({ id: 'legacy-launches', createdAt: '', categoryId: '', categoryName: '', dashboardLaunched: false, items: legacyItems });
  return batches;
}

export function createLaunchBatch(items, { id = `launch-${globalThis.crypto?.randomUUID?.() || `${Date.now()}-${Math.random().toString(16).slice(2)}`}`, createdAt = new Date().toISOString(), categoryId = '', categoryName = '', dashboardLaunched = false } = {}) {
  const validItems = Array.from(items || []).map(item => ({
    product: String(item?.product || '').trim(),
    quantity: Number(item?.quantity)
  })).filter(item => item.product && Number.isFinite(item.quantity) && item.quantity > 0);
  return { id, createdAt, categoryId: String(categoryId), categoryName: String(categoryName), dashboardLaunched: dashboardLaunched === true, items: validItems };
}

export function createShiftRecord({ date, type, id = globalThis.crypto?.randomUUID?.() || `${Date.now()}-${Math.random().toString(16).slice(2)}`, createdAt = new Date().toISOString() }) {
  if (!date || !['day', 'night'].includes(type)) throw new Error('Informe a data e escolha Diurno ou Noturno.');
  const typeLabel = type === 'day' ? 'Diurno' : 'Noturno';
  return {
    id,
    date,
    type,
    title: `${dateLabel(date)} · ${typeLabel}`,
    createdAt,
    updatedAt: createdAt,
    projection: { peakRange: '', gcs: '', clients: '', products: '', people: '', peakStart: '', peakEnd: '' },
    projectionSaved: false,
    routeChecks: {},
    routeRuns: [],
    routeRunSelection: {},
    taskProgress: {},
    waste: [],
    breaks: [],
    launches: [],
    notes: ''
  };
}

export function filterRouteItems(items, filter = 'all') {
  const all = filter === 'all' || filter === '__all__';
  return [...items]
    .map(normalizeRouteItem)
    .filter(item => item.active !== false && (all || item.areas.includes(filter)))
    .sort((a, b) => (Number(a.order) || 0) - (Number(b.order) || 0) || String(a.name).localeCompare(String(b.name), 'pt-BR'));
}

export function validateBackupShape(backup) {
  const coreLists = ['shifts', 'routes', 'tasks'];
  if (!backup || backup.app !== 'plano-chao-cozinha' || ![1, 2, 3, 4].includes(backup.schemaVersion) || !backup.data) return false;
  if (!coreLists.every(key => Array.isArray(backup.data[key]))) return false;
  if (backup.schemaVersion === 4 && !Array.isArray(backup.data.trash)) return false;
  return backup.schemaVersion === 1 || Array.isArray(backup.data.settings);
}

export function backupChecksum(data) {
  const text = JSON.stringify(data);
  let hash = 0x811c9dc5;
  for (let index = 0; index < text.length; index += 1) {
    hash ^= text.charCodeAt(index);
    hash = Math.imul(hash, 0x01000193);
  }
  return `fnv1a32:${(hash >>> 0).toString(16).padStart(8, '0')}`;
}

export function classifyBackupRecords(incomingData = {}, existingData = {}) {
  const stores = ['shifts', 'routes', 'tasks', 'settings', 'photos', 'trash'];
  const result = { total: { new: 0, same: 0, conflicts: 0 } };
  for (const store of stores) {
    const existing = new Map((Array.isArray(existingData[store]) ? existingData[store] : []).filter(item => item?.id).map(item => [item.id, item]));
    const counts = { new: 0, same: 0, conflicts: 0 };
    for (const item of Array.isArray(incomingData[store]) ? incomingData[store] : []) {
      if (!item?.id) continue;
      const local = existing.get(item.id);
      const key = !local ? 'new' : JSON.stringify(local) === JSON.stringify(item) ? 'same' : 'conflicts';
      counts[key] += 1;
      result.total[key] += 1;
      if (!local) existing.set(item.id, item);
    }
    result[store] = counts;
  }
  return result;
}

export function summarizeBackupRecords(data = {}) {
  const stores = ['shifts', 'routes', 'tasks', 'settings', 'photos', 'trash'];
  return Object.fromEntries(stores.map(name => {
    const records = (Array.isArray(data[name]) ? data[name] : []).filter(record => !(name === 'settings' && record?.id === 'backup-status'));
    const entries = records.map(record => ({
      id: String(record?.id ?? ''),
      updatedAt: String(record?.updatedAt || record?.sharedAt || record?.createdAt || ''),
      value: name === 'photos' ? `${record?.name || ''}|${record?.type || ''}|${record?.blob?.size || 0}` : JSON.stringify(record?.value ?? '')
    })).sort((a, b) => a.id.localeCompare(b.id, 'pt-BR'));
    return [name, { count: records.length, entries }];
  }));
}

export function backupNeedsAttention(status, currentSnapshot) {
  if (!status?.exportedAt || !status?.confirmedAt || !status.snapshot) return true;
  const exportedAt = Date.parse(status.exportedAt);
  const isOld = Number.isFinite(exportedAt) && Date.now() - exportedAt > 7 * 24 * 60 * 60 * 1000;
  return isOld || JSON.stringify(status.snapshot) !== JSON.stringify(currentSnapshot || {});
}


const PHOTO_STATUS_LABELS = {
  pending: 'Salva neste aparelho',
  shared: 'Compartilhada manualmente',
  failed: 'Falhou — tentar novamente',
  cancelled: 'Compartilhamento cancelado',
  ready: 'Pronta para compartilhar'
};

export function photoStatusLabel(status) {
  return PHOTO_STATUS_LABELS[String(status || '')] || 'Disponível';
}

export function photoSessionLabel(record = {}) {
  if (!record.sessionId || !record.sharedAt) return 'Fotos compartilhadas anteriormente';
  const date = new Date(record.sharedAt);
  if (Number.isNaN(date.getTime())) return 'Fotos compartilhadas anteriormente';
  const datePart = date.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric' });
  const timePart = date.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit', hour12: false });
  return `Envio de ${datePart} às ${timePart}`;
}
