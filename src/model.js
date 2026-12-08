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
    projection: { peakStart: '', peakEnd: '', clients: '', products: '' },
    routeChecks: {},
    taskProgress: {},
    waste: [],
    notes: ''
  };
}

export function filterRouteItems(items, filter = 'all') {
  return [...items]
    .filter(item => item.active !== false && (filter === 'all' || (item.areas || []).includes(filter)))
    .sort((a, b) => (Number(a.order) || 0) - (Number(b.order) || 0) || String(a.name).localeCompare(String(b.name), 'pt-BR'));
}

export function validateBackupShape(backup) {
  return Boolean(backup && backup.app === 'plano-chao-cozinha' && backup.schemaVersion === 1 && backup.data && ['shifts', 'routes', 'tasks'].every(key => Array.isArray(backup.data[key])));
}
