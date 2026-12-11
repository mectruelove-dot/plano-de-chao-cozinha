import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_REPORT_TEMPLATE,
  buildReportText,
  classifyReportMetric,
  hasInvalidReportMetrics,
  normalizeReportTemplate,
  parseReportPercentage,
  parseReportTimeSeconds
} from '../src/model.js';

test('configuração padrão contém as seções, campos e limites do relatório', () => {
  const template = normalizeReportTemplate(null);
  assert.equal(template.displayTitle, 'Relatório Tempos');
  assert.deepEqual(template.sections.map(section => section.id), ['last-hour', 'day', 'shift', 'month']);
  assert.deepEqual(template.sections[0].fields.map(field => field.label), ['MFY', 'OEPE', 'R2P', 'Delivery']);
  assert.deepEqual(template.sections[0].fields.map(field => field.maxSeconds), [50, 120, 90, 300]);
  assert.equal(template.version, 3);
  assert.deepEqual(template.sections.map(section => section.fields.some(field => field.id === 'ready-button')), [false, true, false, false]);
  assert.equal(template.sections[1].fields[template.sections[1].fields.length - 1].label, 'Botão pronto');
  assert.deepEqual(template.otherFields.map(field => field.label), ['Venda do Atual', 'G.P.', 'G.A.']);
  assert.equal(template.otherTitle, 'Indicadores comerciais');
});

test('migra template antigo uma vez sem reaplicar o campo depois de uma remoção', () => {
  const legacy = {
    ...DEFAULT_REPORT_TEMPLATE,
    version: 1,
    sections: DEFAULT_REPORT_TEMPLATE.sections.map(section => ({
      ...section,
      fields: section.fields.filter(field => field.id !== 'ready-button')
    }))
  };
  const migrated = normalizeReportTemplate(legacy);
  assert.equal(migrated.version, 3);
  assert.equal(migrated.sections.find(section => section.id === 'day').fields.some(field => field.id === 'ready-button'), true);
  const edited = normalizeReportTemplate({
    ...migrated,
    sections: migrated.sections.map(section => section.id === 'day'
      ? { ...section, fields: section.fields.filter(field => field.id !== 'ready-button') }
      : section)
  });
  assert.equal(edited.sections.find(section => section.id === 'day').fields.some(field => field.id === 'ready-button'), false);
});

test('migra o título padrão Outras sem substituir títulos personalizados', () => {
  const base = { ...DEFAULT_REPORT_TEMPLATE, version: 2, otherTitle: 'Outras' };
  assert.equal(normalizeReportTemplate(base).otherTitle, 'Indicadores comerciais');
  assert.equal(normalizeReportTemplate({ ...base, otherTitle: 'Indicadores do turno' }).otherTitle, 'Indicadores do turno');
  assert.equal(normalizeReportTemplate({ ...DEFAULT_REPORT_TEMPLATE, otherTitle: 'Outras' }).otherTitle, 'Outras');
});

test('seção comercial pode ser omitida e mantém COPY direto sem status calculado', () => {
  const values = { 'current-sales': '12500', gp: '17', ga: '23' };
  const included = buildReportText(DEFAULT_REPORT_TEMPLATE, { values, includeOther: true });
  assert.match(included, /\*Indicadores comerciais\*/);
  assert.match(included, /Venda do Atual: R\$ 12500/);
  assert.match(included, /G\.P\.: 17/);
  assert.match(included, /G\.A\.: 23/);
  assert.doesNotMatch(included, /Venda do Atual:.*[✅❌]/);
  const excluded = buildReportText(DEFAULT_REPORT_TEMPLATE, { values, includeOther: false });
  assert.doesNotMatch(excluded, /Indicadores comerciais|Venda do Atual|G\.P\.|G\.A\./);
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
  assert.match(included, /Delivery: 4m18s✅/);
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

test('classifica Botão pronto a partir de 90% e valida a porcentagem', () => {
  const readyButton = DEFAULT_REPORT_TEMPLATE.sections[1].fields.find(field => field.id === 'ready-button');
  assert.equal(parseReportPercentage('90%'), 90);
  assert.equal(parseReportPercentage('89,5%'), 89.5);
  assert.equal(classifyReportMetric(readyButton, '89'), 'fail');
  assert.equal(classifyReportMetric(readyButton, '89%'), 'fail');
  assert.equal(classifyReportMetric(readyButton, '90'), 'pass');
  assert.equal(classifyReportMetric(readyButton, '90%'), 'pass');
  assert.equal(classifyReportMetric(readyButton, '100%'), 'pass');
  for (const value of ['101%', '-1%', 'texto']) {
    assert.equal(classifyReportMetric(readyButton, value), 'invalid', value);
  }
});

test('inclui Botão pronto apenas no acumulado do dia', () => {
  const text = buildReportText(DEFAULT_REPORT_TEMPLATE, {
    values: { 'day:ready-button': '100%' }
  });
  const daySection = text.split('*Tempos acumulados do dia*')[1].split('*Tempos acumulados do plantão*')[0];
  assert.match(daySection, /Botão pronto: 100%✅/);
  const failedText = buildReportText(DEFAULT_REPORT_TEMPLATE, {
    values: { 'day:ready-button': '89' }
  });
  assert.match(failedText, /Botão pronto: 89%❌/);
  assert.doesNotMatch(text.split('*Tempos acumulados do dia*')[0], /Botão pronto/);
  assert.doesNotMatch(text.split('*Tempos acumulados do plantão*')[1], /Botão pronto/);
});

test('marca formato inválido e impede cópia enquanto a seção está incluída', () => {
  const template = normalizeReportTemplate(DEFAULT_REPORT_TEMPLATE);
  const draft = { values: { 'day:ready-button': '101%' } };
  assert.equal(classifyReportMetric(template.sections[0].fields[0], 'cinquenta'), 'invalid');
  assert.equal(classifyReportMetric(template.sections[1].fields.find(field => field.id === 'ready-button'), '101%'), 'invalid');
  assert.equal(hasInvalidReportMetrics(template, draft), true);
  assert.equal(hasInvalidReportMetrics(template, {
    ...draft, includeSections: { day: false }
  }), false);
});

test('mantém os valores dos tempos no COPY junto ao status calculado', () => {
  const text = buildReportText(DEFAULT_REPORT_TEMPLATE, {
    values: {
      'last-hour:mfy': '49',
      'last-hour:oepe': '121',
      'last-hour:r2p': '95',
      'last-hour:delivery': '4:15'
    }
  });
  assert.match(text, /MFY: 49✅/);
  assert.match(text, /OEPE: 121❌/);
  assert.match(text, /R2P: 95❌/);
  assert.match(text, /Delivery: 4:15✅/);
  assert.match(text, /OEPE: Sem acesso❌/);
});

test('não duplica o emoji quando ele já vem digitado no valor', () => {
  const text = buildReportText(DEFAULT_REPORT_TEMPLATE, {
    values: {
      'last-hour:mfy': '49✅',
      'day:delivery': '4:15 ✅',
      'day:ready-button': '100%✅'
    }
  });
  assert.match(text, /MFY: 49✅/);
  assert.match(text, /Delivery: 4:15✅/);
  assert.match(text, /Botão pronto: 100%✅/);
  assert.doesNotMatch(text, /✅✅|❌❌/);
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
