import test from 'node:test';
import assert from 'node:assert/strict';
import { backupNeedsAttention, createLaunchBatch, createShiftRecord, filterRouteItems, HOUR_BLOCKS, isCopyableTaskNote, localDateISO, matchesSearch, normalizeLaunchConfig, normalizeLaunchHistory, normalizeRouteItem, normalizeTaskCategory, normalizeDoubleCheckEntry, photoSessionLabel, photoStatusLabel, previousWeekThursdayISO, reorderWithinCategory, summarizeBackupRecords, validateBackupShape } from '../src/model.js';
import { DRY_STOCK_CHECK_ITEMS } from '../src/data.js';
import { DEFAULT_LAUNCH_CONFIG } from '../src/data.js';

test('mantém dois plantões distintos na mesma data e inicializa campos de projeção e lançamentos', () => {
  const day = createShiftRecord({ date: '2026-12-08', type: 'day', id: 'day-1' });
  const night = createShiftRecord({ date: '2026-12-08', type: 'night', id: 'night-1' });
  assert.notEqual(day.id, night.id);
  assert.match(day.title, /Diurno/);
  assert.match(night.title, /Noturno/);
  assert.deepEqual(day.projection, { peakRange: '', gcs: '', clients: '', products: '', people: '', peakStart: '', peakEnd: '' });
  assert.equal(day.projectionSaved, false);
  assert.deepEqual(day.routeRuns, []);
  assert.deepEqual(day.breaks, []);
  assert.deepEqual(day.launches, []);
});

test('gera as 24 faixas horárias, incluindo a virada da meia-noite', () => {
  assert.equal(HOUR_BLOCKS.length, 24);
  assert.equal(HOUR_BLOCKS[0], '00 - 01');
  assert.equal(HOUR_BLOCKS[22], '22 - 23');
  assert.equal(HOUR_BLOCKS[23], '23 - 00');
});

test('converte data local em ISO sem deslocar dia por fuso UTC', () => {
  assert.equal(localDateISO(new Date(2026, 11, 8, 0, 5)), '2026-12-08');
});

test('calcula a quinta-feira da semana anterior, preservando a semana -1', () => {
  assert.equal(previousWeekThursdayISO(new Date(2026, 11, 11, 12)), '2026-12-03');
  assert.equal(previousWeekThursdayISO(new Date(2026, 11, 10, 12)), '2026-12-03');
});

test('converte áreas legadas e preserva o local detalhado de Câmara', () => {
  const normalized = normalizeRouteItem({ id: 'x', name: 'Molho cheddar', location: 'Câmara', areas: ['general'] });
  assert.deepEqual(normalized.areas, ['Rota de Validade']);
  assert.equal(normalized.locationDetail, 'Câmara');
});

test('filtra por categoria dinâmica, aceita área legada e ordena os itens', () => {
  const items = [
    { id: 'b', name: 'B', areas: ['general'], order: 20 },
    { id: 'a', name: 'A', areas: ['kitchen', 'general'], order: 10 },
    { id: 'c', name: 'C', areas: ['Cozinha'], order: 30, active: false }
  ];
  assert.deepEqual(filterRouteItems(items, 'Cozinha').map(item => item.id), ['a']);
  assert.deepEqual(filterRouteItems(items, 'Rota de Validade').map(item => item.id), ['a', 'b']);
  assert.deepEqual(filterRouteItems(items, '__all__').map(item => item.id), ['a', 'b']);
});

test('busca itens localmente sem diferenciar maiúsculas, minúsculas ou acentos', () => {
  assert.equal(matchesSearch('Molho Cheddar', 'cheddar'), true);
  assert.equal(matchesSearch('Câmara fria', 'camara'), true);
  assert.equal(matchesSearch('Pão de brioche', 'x-burguer'), false);
  assert.equal(matchesSearch('Qualquer item', ''), true);
});

test('normaliza desperdício legado sem inventar horário nem classificação', () => {
  assert.deepEqual(normalizeLaunchHistory([
    { product: 'Torta de maçã', quantity: '2' },
    { product: 'Bacon', quantity: '0.5' }
  ]), [{
    id: 'legacy-launches',
    createdAt: '',
    categoryId: '',
    categoryName: '',
    dashboardLaunched: false,
    items: [
      { product: 'Torta de maçã', quantity: '2' },
      { product: 'Bacon', quantity: '0.5' }
    ]
  }]);
  assert.deepEqual(normalizeLaunchHistory(undefined), []);
});

test('cria lote categorizado e inicia confirmação de dashboard desmarcada', () => {
  const batch = createLaunchBatch([
    { product: 'Carne 10:1', quantity: '2' },
    { product: 'Molho', quantity: '0' },
    { product: '', quantity: '1' }
  ], { id: 'waste-1', createdAt: '2026-12-08T08:00:00.000Z', categoryId: 'waste-incomplete', categoryName: 'Desperdício Incompleto' });
  assert.deepEqual(batch, {
    id: 'waste-1',
    createdAt: '2026-12-08T08:00:00.000Z',
    categoryId: 'waste-incomplete',
    categoryName: 'Desperdício Incompleto',
    dashboardLaunched: false,
    items: [{ product: 'Carne 10:1', quantity: 2 }]
  });
});

test('normaliza categorias e presets expansíveis sem descartar lista customizada', () => {
  const config = normalizeLaunchConfig({
    categories: [
      { id: 'custom-1', name: 'Ajuste da loja', kind: 'custom', active: true, order: 5 },
      { id: 'breaks', name: 'Breaks', kind: 'breaks', active: false, order: 20 }
    ],
    presets: { 'custom-1': ['Produto A', 'Produto A', ' Produto B '] }
  }, DEFAULT_LAUNCH_CONFIG);
  assert.deepEqual(config.categories.map(category => category.id), ['custom-1', 'breaks']);
  assert.deepEqual(config.presets['custom-1'], ['Produto A', 'Produto B']);
  assert.deepEqual(config.presets.breaks, ['Big Mac', 'Batata M', 'Colosso', 'Refri', 'Cheddar']);
  assert.equal(config.categories[1].active, false);
});

test('preserva lotes digitados e agrupa registros legados sem confirmação marcada', () => {
  const batch = { id: 'b1', createdAt: '2026-12-08T08:00:00.000Z', categoryId: 'breaks', categoryName: 'Breaks', dashboardLaunched: true, items: [{ product: 'Torta', quantity: 1 }] };
  assert.deepEqual(normalizeLaunchHistory([{ product: 'Pão', quantity: '1' }, batch]), [
    { id: 'legacy-launches', createdAt: '', categoryId: '', categoryName: '', dashboardLaunched: false, items: [{ product: 'Pão', quantity: '1' }] },
    batch
  ]);
});

test('usa Cozinha como categoria visual para tarefas antigas sem reescrever o registro', () => {
  assert.equal(normalizeTaskCategory({ id: 'old-task' }), 'Cozinha');
  assert.equal(normalizeTaskCategory({ category: 'SMP' }), 'SMP');
  assert.equal(normalizeTaskCategory({ category: 'outra' }), 'Cozinha');
});

test('reordena tarefas somente dentro da lista informada e respeita os limites', () => {
  const tasks = [{ id: 'a' }, { id: 'b' }, { id: 'c' }];
  assert.deepEqual(reorderWithinCategory(tasks, 'b', -1).map(task => task.id), ['b', 'a', 'c']);
  assert.deepEqual(reorderWithinCategory(tasks, 'b', 1).map(task => task.id), ['a', 'c', 'b']);
  assert.deepEqual(reorderWithinCategory(tasks, 'a', -1).map(task => task.id), ['a', 'b', 'c']);
  assert.deepEqual(reorderWithinCategory(tasks, 'missing', 1).map(task => task.id), ['a', 'b', 'c']);
});

test('só permite copiar observação quando habilitada e não vazia', () => {
  assert.equal(isCopyableTaskNote({ note: 'Relatório\nPronto', copyableNote: true }), true);
  assert.equal(isCopyableTaskNote({ note: 'Relatório', copyableNote: false }), false);
  assert.equal(isCopyableTaskNote({ note: '   ', copyableNote: true }), false);
  assert.equal(isCopyableTaskNote(null), false);
});

test('aceita backup v1 antigo e backup v2 com configurações', () => {
  assert.equal(validateBackupShape({ app: 'plano-chao-cozinha', schemaVersion: 1, data: { shifts: [], routes: [], tasks: [] } }), true);
  assert.equal(validateBackupShape({ app: 'plano-chao-cozinha', schemaVersion: 2, data: { shifts: [], routes: [], tasks: [], settings: [] } }), true);
  assert.equal(validateBackupShape({ app: 'plano-chao-cozinha', schemaVersion: 2, data: { shifts: [], routes: [], tasks: [] } }), false);
  assert.equal(validateBackupShape({ app: 'outro-app', schemaVersion: 1, data: { shifts: [], routes: [], tasks: [] } }), false);
});

test('identifica backup ausente, não confirmado e alterações desde o último backup', () => {
  const snapshot = summarizeBackupRecords({ shifts: [{ id: 's', updatedAt: '2026-12-11T10:00:00.000Z' }], photos: [] });
  assert.equal(backupNeedsAttention(null, snapshot), true);
  assert.equal(backupNeedsAttention({ exportedAt: '2026-12-11T10:00:00.000Z' }, snapshot), true);
  assert.equal(backupNeedsAttention({ exportedAt: '2026-12-11T10:00:00.000Z', confirmedAt: '2026-12-11T10:01:00.000Z', snapshot }, snapshot), false);
  assert.equal(backupNeedsAttention({ exportedAt: '2026-12-11T10:00:00.000Z', confirmedAt: '2026-12-11T10:01:00.000Z', snapshot }, summarizeBackupRecords({ shifts: [{ id: 's', updatedAt: '2026-12-11T10:02:00.000Z' }], photos: [] })), true);
});

test('mantém a lista de estoque seco na ordem operacional do quadro', () => {
  assert.equal(DRY_STOCK_CHECK_ITEMS[0], 'ARROZ');
  assert.equal(DRY_STOCK_CHECK_ITEMS[1], 'AMENDOIM');
  assert.equal(DRY_STOCK_CHECK_ITEMS.at(-1), 'XAPORE MACADÂMIA');
  assert.equal(new Set(DRY_STOCK_CHECK_ITEMS).size, DRY_STOCK_CHECK_ITEMS.length);
});

test('normaliza uma dupla checagem com validade digitada em três partes', () => {
  assert.deepEqual(normalizeDoubleCheckEntry({ item: ' arroz ', day: '3', month: '7', year: '27', checked: true }), {
    item: 'ARROZ', day: '03', month: '07', year: '27', checked: true
  });
});

test('normaliza validade em uma única caixa e considera preenchimento como conferência', () => {
  assert.deepEqual(normalizeDoubleCheckEntry({ item: ' arroz ', date: '3/7/27' }), {
    item: 'ARROZ', date: '03/07/27', day: '03', month: '07', year: '27', checked: true
  });
  assert.equal(normalizeDoubleCheckEntry({ item: 'ARROZ', date: '03/07' }).checked, false);
});

test('traduz estados de foto para linguagem operacional sem afirmar envio ao WhatsApp', () => {
  assert.equal(photoStatusLabel('pending'), 'Salva neste aparelho');
  assert.equal(photoStatusLabel('shared'), 'Compartilhada manualmente');
  assert.equal(photoStatusLabel('failed'), 'Falhou — tentar novamente');
  assert.equal(photoStatusLabel('unknown'), 'Disponível');
});

test('gera rótulo humano para uma sessão de fotos e mantém fallback para registros antigos', () => {
  assert.equal(photoSessionLabel({ sessionId: 'photo-session-1', sharedAt: '2026-12-11T18:42:00.000Z' }), 'Envio de 11/12/2026 às 15:42');
  assert.equal(photoSessionLabel({}), 'Fotos compartilhadas anteriormente');
});
