import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_REPORT_TEMPLATE,
  buildReportText,
  classifyReportMetric,
  hasInvalidReportMetrics,
  normalizeReportTemplate,
  parseReportTimeSeconds
} from '../src/model.js';

test('configuração padrão contém as seções, campos e limites do relatório', () => {
  const template = normalizeReportTemplate(null);
  assert.equal(template.displayTitle, 'Relatório Tempos');
  assert.deepEqual(template.sections.map(section => section.id), ['last-hour', 'day', 'shift', 'month']);
  assert.deepEqual(template.sections[0].fields.map(field => field.label), ['MFY', 'OEPE', 'R2P', 'Delivery']);
  assert.deepEqual(template.sections[0].fields.map(field => field.maxSeconds), [50, 120, 90, 300]);
  assert.deepEqual(template.otherFields.map(field => field.label), ['Venda do Atual', 'G.P.', 'G.A.']);
});

test('tempos vazios continuam como Sem acesso e o mês vazio é omitido', () => {
  const text = buildReportText(DEFAULT_REPORT_TEMPLATE, { values: {} }, { shiftLabel: 'Noturno' });
  assert.match(text, /\*Tempos acumulados última hora\*/);
  assert.match(text, /\*Tempos acumulados do dia\*/);
  assert.match(text, /\*Tempos acumulados do plantão Noturno\*/);
  assert.match(text, /MFY: Sem acesso❌/);
  assert.match(text, /Delivery: Sem acesso❌/);
  assert.doesNotMatch(text, /Tempos acumulados do mês/);
});

test('respeita a inclusão individual das seções', () => {
  const text = buildReportText(DEFAULT_REPORT_TEMPLATE, {
    values: {},
    includeSections: { 'last-hour': false, day: true, shift: false, month: false }
  });
  assert.doesNotMatch(text, /Tempos acumulados última hora/);
  assert.match(text, /Tempos acumulados do dia/);
  assert.doesNotMatch(text, /Tempos acumulados do plantão/);
  assert.doesNotMatch(text, /Tempos acumulados do mês/);
});

test('omite o mês vazio e converte seus valores preenchidos em status', () => {
  const template = normalizeReportTemplate(DEFAULT_REPORT_TEMPLATE);
  const empty = buildReportText(template, {
    values: {}, includeSections: { month: true }, monthStart: '1', monthEnd: '8'
  });
  const included = buildReportText(template, {
    values: { 'month:delivery': '4m18s' },
    includeSections: { month: true }, monthStart: '1', monthEnd: '8'
  });
  assert.doesNotMatch(empty, /Tempos acumulados do mês/);
  assert.match(included, /\*Tempos acumulados do mês 1 a 8\*/);
  assert.match(included, /Delivery: ✅/);
  assert.match(included, /MFY: Sem acesso❌/);
});

test('classifica MFY, OEPE e R2P nos limites e acima deles', () => {
  const fields = DEFAULT_REPORT_TEMPLATE.sections[0].fields;
  assert.equal(classifyReportMetric(fields[0], '50'), 'pass');
  assert.equal(classifyReportMetric(fields[0], '51'), 'fail');
  assert.equal(classifyReportMetric(fields[1], '120'), 'pass');
  assert.equal(classifyReportMetric(fields[1], '121'), 'fail');
  assert.equal(classifyReportMetric(fields[2], '90'), 'pass');
  assert.equal(classifyReportMetric(fields[2], '91'), 'fail');
});

test('interpreta Delivery em segundos, m:ss, m:ss com sufixo ou XmYs', () => {
  const delivery = DEFAULT_REPORT_TEMPLATE.sections[0].fields[3];
  for (const value of ['300', '5:00', '5:00m', '5m00s']) {
    assert.equal(classifyReportMetric(delivery, value), 'pass', value);
  }
  for (const value of ['301', '5:01', '5m01s']) {
    assert.equal(classifyReportMetric(delivery, value), 'fail', value);
  }
  assert.equal(classifyReportMetric(delivery, '4m18s'), 'pass');
  assert.equal(parseReportTimeSeconds('4:18'), 258);
});

test('marca formato inválido e impede cópia enquanto a seção está incluída', () => {
  const template = normalizeReportTemplate(DEFAULT_REPORT_TEMPLATE);
  const draft = { values: { 'last-hour:mfy': 'cinquenta' } };
  assert.equal(classifyReportMetric(template.sections[0].fields[0], 'cinquenta'), 'invalid');
  assert.equal(hasInvalidReportMetrics(template, draft), true);
  assert.equal(hasInvalidReportMetrics(template, {
    ...draft, includeSections: { 'last-hour': false }
  }), false);
});

test('converte status padrão no COPY sem incluir o valor digitado', () => {
  const text = buildReportText(DEFAULT_REPORT_TEMPLATE, {
    values: {
      'last-hour:mfy': '50',
      'last-hour:oepe': '121',
      'last-hour:r2p': '90',
      'last-hour:delivery': '5:01'
    }
  });
  assert.match(text, /MFY: ✅/);
  assert.match(text, /OEPE: ❌/);
  assert.match(text, /R2P: ✅/);
  assert.match(text, /Delivery: ❌/);
  assert.doesNotMatch(text, /MFY: 50/);
});

test('campos de tempo personalizados continuam sendo texto livre', () => {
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
  const text = buildReportText(template, {
    values: { 'last-hour:drive-time': '3m', 'day:drive-time': '5m' }
  });
  const lastHour = text.split('*Tempos acumulados do dia*')[0];
  const day = text.split('*Tempos acumulados do dia*')[1].split('*Tempos acumulados do plantão*')[0];
  assert.match(lastHour, /Drive: 3m/);
  assert.match(day, /Drive: 5m/);
});

test('preserva rótulos e valores com acentos e caracteres semelhantes a HTML', () => {
  const text = buildReportText({
    ...DEFAULT_REPORT_TEMPLATE,
    sections: DEFAULT_REPORT_TEMPLATE.sections.slice(0, 1).map(section => ({
      ...section,
      fields: [{ id: 'custom', label: 'Área <OK>' }]
    })),
    otherFields: [],
    includeTodos: false
  }, { values: { 'last-hour:custom': 'Cozinha & Balcão ✅' } });
  assert.match(text, /Área <OK>: Cozinha & Balcão ✅/);
});
