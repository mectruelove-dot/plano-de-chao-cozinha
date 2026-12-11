export const DEFAULT_ROUTE_CATEGORIES = ['Cozinha', 'Balcão', 'Rota de Validade', 'Drive-Thru', 'Delivery'];

export const TASK_CATEGORIES = ['SMP', 'Cozinha', 'Balcão', 'Drive-Thru', 'Delivery'];

export const DOUBLE_CHECK_LISTS = {
  'Estoque seco': [
    'ARROZ', 'AMENDOIM', 'AZEITE', 'AÇÚCAR', 'ADOÇANTE', 'BATATA DOCE', 'BATATA COM TEMPERO',
    'BIJU BAUNILHA', 'CAFÉ MOÍDO', 'CAFÉ EM GRÃOS', 'CARNE MOÍDA', 'CASCÃO', 'CASQUINHA',
    'CASQUINHA BLACK', 'CENOURA COM ERVILHA', 'CEBOLA DESIDRATADA', 'CEBOLA SHOYO',
    'CEBOLA EMPANADA', 'CHOCOLATE EM PÓ', 'COBERTURA CHOCOLATE', 'COBERTURA MORANGO',
    'COBERTURA CARAMELO', 'FAROFA', 'FEIJÃO CARIOCA', 'FEIJAO PRETO', 'GORDURA',
    'KETCHUP BAG', 'KETCHUP POUCH', 'KETCHUP SACHET', 'MC MIX PAÇOCA', 'MILHO', 'MOLHO CBO',
    'MOLHO TASTY', 'MOLHO BIGMAC', 'MOLHO MAIONESE', 'MOLHO MEQUINESE', 'MOLHO SWEET BARBECUE',
    'MOLHO NUGGETS BARBECUE', 'MOLHO N RANCH', 'MOLHO NUGGETS CAIPIRA', 'MOLHO NUGGETS AGRIDOCE',
    'MOLHO CAESER', 'MOSTARDA POUCH', 'MOSTARDA SACHET', 'OVOMALTINE FLOCOS', 'OVOMALTINE ROCKS',
    'PEPINO', 'SAL PIMENTA', 'SAL CISNE', 'SAL SACHET', 'MAIONESE VERDE', 'VINAGRE', 'XAPORE MACADÂMIA'
  ],
  'Câmara de resfriados': [],
  'Câmara de congelados': []
};

export const DRY_STOCK_CHECK_ITEMS = DOUBLE_CHECK_LISTS['Estoque seco'];

export const DEFAULT_LAUNCH_CONFIG = {
  categories: [
    { id: 'waste-incomplete', name: 'Desperdício Incompleto', kind: 'waste', supportsPhotos: true, active: true, order: 10 },
    { id: 'waste-complete', name: 'Desperdício Completo', kind: 'waste', supportsPhotos: true, active: true, order: 20 },
    { id: 'breaks', name: 'Breaks', kind: 'breaks', supportsPhotos: false, active: true, order: 30 }
  ],
  presets: {
    'waste-incomplete': [],
    'waste-complete': [],
    breaks: ['Big Mac', 'Batata M', 'Colosso', 'Refri', 'Cheddar']
  }
};

export const ROUTE_SEED = [
  { id: 'k-condimentos', name: 'Quadro de Validade de condimentos', location: 'Cozinha', areas: ['Cozinha'], order: 10, note: '' },
  { id: 'k-molhos', name: 'Quadro de Validade de molhos — lados 1 e 2', location: 'Cozinha', areas: ['Cozinha'], order: 20, note: 'Conferir os dois lados.' },
  { id: 'k-carnes-brancas', name: 'Quadro de Validade de carnes brancas', location: 'Cozinha', areas: ['Cozinha'], order: 30, note: '' },
  { id: 'k-101', name: 'Quadro de Validade de carnes vermelhas 10:1', location: 'Cozinha', areas: ['Cozinha'], order: 40, note: '' },
  { id: 'k-41', name: 'Quadro de Validade de carnes vermelhas 4:1', location: 'Cozinha', areas: ['Cozinha'], order: 50, note: 'Você anotou também ceboleiros e saleiros nesta tabela.' },
  { id: 'k-tortas-table', name: 'Quadro de Validade de tortas', location: 'Cozinha', areas: ['Cozinha', 'Rota de Validade'], order: 60, note: '' },
  { id: 'k-torta-banana', name: 'Torta de banana', location: 'Cozinha', areas: ['Cozinha', 'Rota de Validade'], order: 70, note: '' },
  { id: 'k-torta-maca', name: 'Torta de maçã', location: 'Cozinha', areas: ['Cozinha', 'Rota de Validade'], order: 80, note: '' },
  { id: 'k-mayo-verde', name: 'Maionese verde FIFO', location: 'Cozinha', areas: ['Cozinha'], order: 90, note: '' },
  { id: 'k-molho-cheddar', name: 'Molho cheddar', location: 'Cozinha', areas: ['Cozinha'], order: 100, note: '' },
  { id: 'k-molho-maionese', name: 'Molho maionese', location: 'Cozinha', areas: ['Cozinha'], order: 110, note: '' },
  { id: 'k-tasty', name: 'Molho Tasty', location: 'Cozinha', areas: ['Cozinha'], order: 120, note: '' },
  { id: 'k-queijo-cheddar', name: 'Queijo cheddar', location: 'Cozinha', areas: ['Cozinha'], order: 130, note: 'Manhã e antes do fim da validade.' },
  { id: 'k-queijo-emental', name: 'Queijo emental', location: 'Cozinha', areas: ['Cozinha'], order: 140, note: 'Manhã e antes do fim da validade.' },
  { id: 'k-cebola-crispy', name: 'Cebola crispy', location: 'Cozinha', areas: ['Cozinha'], order: 150, note: '' },
  { id: 'k-bacon-triturado', name: 'Bacon triturado', location: 'Cozinha', areas: ['Cozinha'], order: 160, note: 'Item de Cozinha; distinto de bacon em outras áreas.' },
  { id: 'k-mequinese', name: 'Molho mequinese', location: 'Cozinha', areas: ['Cozinha'], order: 170, note: '' },
  { id: 'k-geleia', name: 'Molho geleia defumada', location: 'Cozinha', areas: ['Cozinha'], order: 180, note: 'Sazonal.' },
  { id: 'k-ovos', name: 'Ovos — café da manhã', location: 'Cozinha', areas: ['Cozinha'], order: 190, note: '' },
  { id: 'k-manteiga', name: 'Manteiga FIFO — café da manhã', location: 'Cozinha', areas: ['Cozinha'], order: 200, note: '' },
  { id: 'g-cebola-desidratada', name: 'Cebola desidratada', location: 'Câmara', areas: ['Rota de Validade'], order: 210, note: 'Rota geral de validades.' },
  { id: 'g-molho-cheddar-camara', name: 'Molho cheddar', location: 'Câmara', areas: ['Rota de Validade'], order: 220, note: 'Item de câmara; distinto do molho cheddar da Cozinha.' },
  { id: 'g-cheddar-pouch-camara', name: 'Cheddar pouch', location: 'Câmara', areas: ['Rota de Validade'], order: 230, note: 'Item de câmara; manter separado de itens com o mesmo nome em outras áreas.' },
  { id: 'g-sucos-camara', name: 'Sucos', location: 'Câmara', areas: ['Rota de Validade'], order: 240, note: 'Detalhar os sabores/itens conforme a rota da loja.' },
  { id: 'g-bacon-camara', name: 'Bacon', location: 'Câmara', areas: ['Rota de Validade'], order: 250, note: 'Item de câmara; distinto do bacon da Cozinha.' },
  { id: 'g-sanitizantes', name: 'Sanitizantes', location: 'Loja — confirmar local', areas: ['Rota de Validade'], order: 260, note: 'Rota geral de validades; local editável.' }
];

export const TASK_SEED = [
  { id: 'task-paes-1', title: 'Ambientar pães 1', type: 'check', maxPerShift: 1, note: '' },
  { id: 'task-paes-2', title: 'Ambientar pães 2', type: 'check', maxPerShift: 1, note: '' },
  { id: 'task-cubas', title: 'Conferir sistema de cubas', type: 'check', maxPerShift: 1, note: 'Função da gerência da área da Cozinha, conforme sua anotação.' }
];
