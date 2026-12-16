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

  global.PlanoSeeds = { apply, routeGroups, stockDryItems };
})(globalThis);
