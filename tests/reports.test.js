import test from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_REPORT_TEMPLATE, buildReportText, normalizeReportTemplate } from '../src/model.js';

test('configuração padrão contém as seções e os campos do relatório de tempos', () => {
  const template = normalizeReportTemplate(null);
  assert.equal(template.displayTitle, 'Relatório Tempos');
  assert.deepEqual(template.sections.map(section => section.id), ['last-hour', 'day', 'shift', 'month']);
  assert.deepEqual(template.sections[0].fields.map(field => field.label), ['MFY', 'OEPE', 'R2P', 'Delivery']);
  assert.deepEqual(template.otherFields.map(field => field.label), ['Venda do Atual', 'G.P.', 'G.A.']);
});

test('gera seções obrigatórias e usa Sem acesso❌ para tempos vazios', () => {
  const text = buildReportText(DEFAULT_REPORT_TEMPLATE, { values: {} }, { shiftLabel: 'Noturno' });
  assert.match(text, /\*Tempos acumulados última hora\*/);
  assert.match(text, /\*Tempos acumulados do dia\*/);
  assert.match(text, /\*Tempos acumulados do plantão Noturno\*/);
  assert.match(text, /MFY: Sem acesso❌/);
  assert.match(text, /Delivery: Sem acesso❌/);
  assert.doesNotMatch(text, /Tempos acumulados do mês/);
});

test('omite o mês sem dados e inclui o período configurado quando há algum valor mensal', () => {
  const template = normalizeReportTemplate(DEFAULT_REPORT_TEMPLATE);
  const omitted = buildReportText(template, { values: {}, includeSections: { month: false }, monthStart: '1', monthEnd: '8' });
  const empty = buildReportText(template, { values: {}, includeSections: { month: true }, monthStart: '1', monthEnd: '8' });
  const included = buildReportText(template, { values: { 'month:delivery': '4m18s✅' }, includeSections: { month: true }, monthStart: '1', monthEnd: '8' });
  assert.doesNotMatch(omitted, /Tempos acumulados do mês/);
  assert.doesNotMatch(empty, /Tempos acumulados do mês/);
  assert.match(included, /\*Tempos acumulados do mês 1 a 8\*/);
  assert.match(included, /Delivery: 4m18s✅/);
  assert.match(included, /Delivery: Sem acesso❌/);
});

test('preserva valor 0, duração, emoji e texto digitado nas métricas', () => {
  const text = buildReportText(DEFAULT_REPORT_TEMPLATE, {
    values: { 'last-hour:mfy': '0', 'last-hour:oepe': '4m18s✅', 'last-hour:r2p': '❌', 'last-hour:delivery': 'Sem acesso❌' }
  });
  assert.match(text, /MFY: 0/);
  assert.match(text, /OEPE: 4m18s✅/);
  assert.match(text, /R2P: ❌/);
  assert.match(text, /Delivery: Sem acesso❌/);
});

test('campos adicionados no modelo viram linhas preenchíveis do relatório', () => {
  const template = normalizeReportTemplate({
    ...DEFAULT_REPORT_TEMPLATE,
    sections: DEFAULT_REPORT_TEMPLATE.sections.map(section => section.id === 'last-hour'
      ? { ...section, fields: [...section.fields, { id: 'break-time', label: 'Break' }] }
      : section)
  });
  const text = buildReportText(template, { values: { 'last-hour:break-time': '22m✅' } });
  assert.match(text, /Break: 22m✅/);
});

test('o mesmo indicador mantém valores independentes em cada período', () => {
  const template = normalizeReportTemplate({
    ...DEFAULT_REPORT_TEMPLATE,
    sections: DEFAULT_REPORT_TEMPLATE.sections.map(section => ({
      ...section,
      fields: [...section.fields, { id: 'drive-time', label: 'Drive' }]
    }))
  });
  const text = buildReportText(template, { values: { 'last-hour:drive-time': '3m', 'day:drive-time': '5m' } });
  const lastHour = text.split('*Tempos acumulados do dia*')[0];
  const day = text.split('*Tempos acumulados do dia*')[1].split('*Tempos acumulados do plantão*')[0];
  assert.match(lastHour, /Drive: 3m/);
  assert.match(day, /Drive: 5m/);
});

test('preserva rótulos e valores com caracteres acentuados ou semelhantes a HTML como texto', () => {
  const text = buildReportText({
    ...DEFAULT_REPORT_TEMPLATE,
    sections: DEFAULT_REPORT_TEMPLATE.sections.slice(0, 1).map(section => ({ ...section, fields: [{ id: 'custom', label: 'Área <OK>' }] })),
    otherFields: [],
    includeTodos: false
  }, { values: { 'last-hour:custom': 'Cozinha & Balcão ✅' } });
  assert.match(text, /Área <OK>: Cozinha & Balcão ✅/);
});
