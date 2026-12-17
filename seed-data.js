(function (global) {
  const routeGroups = {
    'Rota Salão': [
      'Validades sanitizantes', 'Ketchup bag', 'Banheiros', 'Salão',
      'Área de crianças', 'Mesas (limpeza e estocagem)', 'Escadas'
    ],
    'Balcão': [
      'Cookies baunilha', 'Cookies chocolate', 'Calda pistache', 'Calda Ovomaltine',
      'Leite em pó', 'KitKat', 'Biju (caixa)', 'Leite (expositor)',
      'Chocolate em pó (os dois)', 'Xaropes (todos)', 'Suco sazonal', 'Molhos nuggets',
      'Saleiros', 'Cheddar Pouch', 'Bacon triturado', 'Ketchup sachê',
      'Mostarda sachê', 'Açúcar sachê', 'Adoçante sachê', 'Molho Caesar sachê',
      'Quadro validade DESSERT', 'Quadro validade complementos DESSERT',
      'Quadro validade leite', 'Quadro validades suco'
    ],
    'Cozinha': [
      'Quadro validades condimentos', 'Quadro validades molhos lado 1 e 2',
      'Quadro validades tomate', 'Quadro de validades break', 'Quadro validades tortas',
      'Quadro validades carnes brancas', 'Quadro validades carnes vermelhas',
      'Validade dos pães', 'Maionese Pouch', 'Molho Cheddar', 'Geleia defumada FIFO',
      'Sal pimenta', 'Cebola empanada', 'Manteiga FIFO', 'Pote manteiga', 'Ovos',
      'Queijo cheddar ambientado', 'Queijo emental ambientado', 'Bacon triturado',
      'Cheddar Pouch', 'Farofa defumada'
    ],
    'Câmara congelados': ['Pão de queijo'],
    'Câmara resfriados': [
      'Cebola desidratada', 'Cebola shoyu', 'Cheddar Pouch', 'Molho Cheddar',
      'Queijo refrigerado', 'Rocks', 'Amendoim', 'Cebola empanada', 'Cebola',
      'Gotas de chocolate', 'Picles', 'Suco de uva', 'Suco de laranja',
      'Suco sazonal', 'Alface', 'Leite', 'Ovos', 'Chantilly', 'Bacon',
      'Quadro validades resfriados', 'Quadro validade congelados',
      'Quadro validade estoque seco', 'Café grão'
    ]
  };

  const stockDryItems = [
    'ARROZ', 'AMENDOIM', 'AZEITE', 'AÇÚCAR', 'ADOÇANTE', 'BATATA DOCE',
    'BATATA COM TEMPERO', 'BIJU BAUNILHA', 'CAFÉ MOÍDO', 'CAFÉ EM GRÃOS',
    'CARNE MOÍDA', 'CASCÃO', 'CASQUINHA', 'CASQUINHA BLACK',
    'CENOURA COM ERVILHA', 'CEBOLA DESIDRATADA', 'CEBOLA SHOYO',
    'CEBOLA EMPANADA', 'CHOCOLATE EM PÓ', 'COBERTURA CHOCOLATE',
    'COBERTURA MORANGO', 'COBERTURA CARAMELO', 'FAROFA', 'FEIJÃO CARIOCA',
    'FEIJÃO PRETO', 'GORDURA', 'KETCHUP BAG', 'KETCHUP POUCH',
    'KETCHUP SACHET', 'MC MIX PAÇOCA', 'MILHO', 'MOLHO CBO', 'MOLHO TASTY',
    'MOLHO BIGMAC', 'MOLHO MAIONESE', 'MOLHO MEQUINESE',
    'MOLHO SWEET BARBECUE', 'MOLHO NUGGETS BARBECUE', 'MOLHO N RANCH',
    'MOLHO NUGGETS CAIPIRA', 'MOLHO NUGGETS AGRIDOCE', 'MOLHO CAESER',
    'MOSTARDA POUCH', 'MOSTARDA SACHET', 'OVOMALTINE FLOCOS',
    'OVOMALTINE ROCKS', 'PEPINO', 'SAL PIMENTA', 'SAL CISNE', 'SAL SACHET',
    'VINAGRE', 'XAROPE MACADÂMIA'
  ];

  const clean = value => String(value).normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '').toLocaleLowerCase('pt-BR')
    .replace(/\s+/g, ' ').trim();

  function apply(state) {
    state.settings ||= {};
    if (state.settings.initialRouteAndStockSeedV10_1) return false;
    state.routes ||= [];
    state.routeCats ||= [];
    state.checks ||= {};

    for (const [category, names] of Object.entries(routeGroups)) {
      if (!state.routeCats.includes(category)) state.routeCats.push(category);
      for (const name of names) {
        const exists = state.routes.some(route =>
          clean(route.name) === clean(name) &&
          (route.categories || []).some(existingCategory => clean(existingCategory) === clean(category))
        );
        if (!exists) {
          const slug = `${clean(category)}-${clean(name)}`.replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
          state.routes.push({ id: `seed-v10-${slug}`, name, categories: [category], checkedBy: [] });
        }
      }
    }

    state.checks['Estoque seco'] ||= [];
    for (const name of stockDryItems) {
      const exists = state.checks['Estoque seco'].some(item => clean(item.name) === clean(name));
      if (!exists) {
        const slug = clean(name).replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
        state.checks['Estoque seco'].push({ id: `seed-v10-check-${slug}`, name, date: '', done: false });
      }
    }

    state.settings.initialRouteAndStockSeedV10_1 = true;
    return true;
  }

  // v11: rota hora a hora, listas das câmaras (dupla checagem) e padrão "Quadro Validade: ..."
  const hourlyRoute = [
    'Bacon triturado', 'Molho cheddar', 'Cheddar pouch',
    'Quadro validades: casquinha', 'Quadro validades: colosso', 'Quadro validades: tortas',
    'Quadro validade: carnes brancas', 'Quadro validade: carne 10', 'Quadro validade: carne 4',
    'Quadro validade: ceboleiros', 'Quadro validade: tomate', 'Quadro validade: molhos',
    'Quadro validade: condimentos', 'Quadro validade: breaks',
    'Queijos refrigerados', 'Câmara resfriados'
  ];

  const freezerItems = [
    'BACON EM TIRAS', 'BOLO', 'CARNE CRISPY', 'CARNE CHICKEN', 'CARNE JR', 'CARNE GRIL',
    'CARNE NUGGATS', 'CARNE REGULAR', 'CARNE QUARTERÃO', 'CARNE TASTY', 'CARNE PICANHA',
    'FRITAS', 'PÃO CLUB', 'PÃO BIG', 'PÃO TASTY', 'PÃO CHEDDAR', 'PÃO REGULAR',
    'TORTA BANANA', 'TORTA MAÇÃ', 'QUEIJO EMPANADO', 'Pão quarteirão', 'pão de Queijo',
    'cookie chocolate', 'cookie baunilha'
  ];

  const coolerItems = [
    'ÁGUA MINERAL 350ML', 'ÁGUA MINERAL 500 ML', 'ALFACE AMERICANA', 'ALFACE CRESPA',
    'CEBOLA FRESCA', 'DANONE', 'FRUTA FABRICAÇÃO', 'MIX DE BAUNILHA', 'MIX DE CHOCOLATE',
    'QUEIJO CHEDDAR', 'QUEIJO EMENTAL', 'SUCO LARANJA', 'SUCO UVA', 'SUCO MARACUJÁ',
    'SUCO ICE TEA LEÃO', 'TOMATE FABRICAÇÃO', 'GOTAS DE CHOCOLATE', 'MOLHO CHEDDAR',
    'MOLHO CHEDDAR POUCH', 'COCA COLA LATA', 'COCA COLA ZERO LATA'
  ];

  function normQuadro(name) {
    const m = /^\s*quadros?\s+(?:de\s+)?validades?\s*:?\s*(.+)$/i.exec(String(name));
    if (!m) return name;
    let t = m[1].trim().toLowerCase();
    t = t.charAt(0).toUpperCase() + t.slice(1);
    t = t.replace(/\bdessert\b/g, 'Dessert');
    return 'Quadro Validade: ' + t;
  }

  function applyV11(state) {
    state.settings ||= {};
    if (state.settings.seedV11) return false;
    state.routes ||= [];
    state.routeCats ||= [];
    state.checks ||= {};
    state.checkCats ||= [];

    const oldName = 'Rota 1h a 1h', hourly = 'Rota hora a hora';
    const i = state.routeCats.indexOf(oldName);
    if (i >= 0 && !state.routeCats.includes(hourly)) {
      state.routeCats[i] = hourly;
      state.routes.forEach(route => { route.categories = (route.categories || []).map(c => c === oldName ? hourly : c); });
    }
    if (!state.routeCats.includes(hourly)) state.routeCats.push(hourly);

    state.routes.forEach(route => { route.name = normQuadro(route.name); });
    for (const raw of hourlyRoute) {
      const name = normQuadro(raw);
      const exists = state.routes.some(route => clean(route.name) === clean(name) && (route.categories || []).includes(hourly));
      if (!exists) {
        const slug = clean(name).replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
        state.routes.push({ id: `seed-v11-hora-${slug}`, name, categories: [hourly], checkedBy: [] });
      }
    }

    const lists = { 'Câmara de congelados': freezerItems, 'Câmara de resfriados': coolerItems };
    for (const [category, names] of Object.entries(lists)) {
      if (!state.checkCats.includes(category)) state.checkCats.push(category);
      state.checks[category] ||= [];
      for (const name of names) {
        if (!state.checks[category].some(item => clean(item.name) === clean(name))) {
          const slug = `${clean(category)}-${clean(name)}`.replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
          state.checks[category].push({ id: `seed-v11-check-${slug}`, name, date: '', done: false });
        }
      }
    }

    state.settings.seedV11 = true;
    return true;
  }

  function applyAll(state) {
    const first = apply(state);
    const second = applyV11(state);
    return first || second;
  }

  global.PlanoSeeds = { apply, applyV11, applyAll, normQuadro, routeGroups, stockDryItems, hourlyRoute, freezerItems, coolerItems };
})(globalThis);
