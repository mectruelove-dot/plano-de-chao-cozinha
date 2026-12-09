export const HOUR_BLOCKS = Array.from({ length: 24 }, (_, hour) => {
  const start = String(hour).padStart(2, '0');
  const end = String((hour + 1) % 24).padStart(2, '0');
  return `${start} - ${end}`;
});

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

export function localDateISO(date = new Date()) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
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
  if (!backup || backup.app !== 'plano-chao-cozinha' || ![1, 2].includes(backup.schemaVersion) || !backup.data) return false;
  if (!coreLists.every(key => Array.isArray(backup.data[key]))) return false;
  return backup.schemaVersion === 1 || Array.isArray(backup.data.settings);
}
