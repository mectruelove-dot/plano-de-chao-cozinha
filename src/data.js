export const ROUTE_SEED = [
  { id: 'k-condimentos', name: 'Tabela de validade de condimentos', location: 'Cozinha', areas: ['kitchen'], order: 10, checksPerShift: 1, note: '' },
  { id: 'k-molhos', name: 'Tabela de validade de molhos — lados 1 e 2', location: 'Cozinha', areas: ['kitchen'], order: 20, checksPerShift: 1, note: 'Conferir os dois lados.' },
  { id: 'k-carnes-brancas', name: 'Tabela de validade de carnes brancas', location: 'Cozinha', areas: ['kitchen'], order: 30, checksPerShift: 1, note: '' },
  { id: 'k-101', name: 'Tabela de validade de carnes vermelhas 10:1', location: 'Cozinha', areas: ['kitchen'], order: 40, checksPerShift: 1, note: '' },
  { id: 'k-41', name: 'Tabela de validade de carnes vermelhas 4:1', location: 'Cozinha', areas: ['kitchen'], order: 50, checksPerShift: 1, note: 'Você anotou também ceboleiros e saleiros nesta tabela.' },
  { id: 'k-tortas-table', name: 'Tabela de validade de tortas', location: 'Cozinha', areas: ['kitchen', 'general'], order: 60, checksPerShift: 1, note: '' },
  { id: 'k-torta-banana', name: 'Torta de banana', location: 'Cozinha', areas: ['kitchen', 'general'], order: 70, checksPerShift: 1, note: '' },
  { id: 'k-torta-maca', name: 'Torta de maçã', location: 'Cozinha', areas: ['kitchen', 'general'], order: 80, checksPerShift: 1, note: '' },
  { id: 'k-mayo-verde', name: 'Maionese verde FIFO', location: 'Cozinha', areas: ['kitchen'], order: 90, checksPerShift: 1, note: '' },
  { id: 'k-molho-cheddar', name: 'Molho cheddar', location: 'Cozinha', areas: ['kitchen'], order: 100, checksPerShift: 1, note: '' },
  { id: 'k-molho-maionese', name: 'Molho maionese', location: 'Cozinha', areas: ['kitchen'], order: 110, checksPerShift: 1, note: '' },
  { id: 'k-tasty', name: 'Molho Tasty', location: 'Cozinha', areas: ['kitchen'], order: 120, checksPerShift: 1, note: '' },
  { id: 'k-queijo-cheddar', name: 'Queijo cheddar', location: 'Cozinha', areas: ['kitchen'], order: 130, checksPerShift: 2, checkLabels: ['Manhã', 'Antes do fim da validade'], note: 'Você informou validade total de 6h: 2h de ambientação e 4h de uso. Os rótulos ajudam a organizar as duas conferências, mas não geram alarmes.' },
  { id: 'k-queijo-emental', name: 'Queijo emental', location: 'Cozinha', areas: ['kitchen'], order: 140, checksPerShift: 2, checkLabels: ['Manhã', 'Antes do fim da validade'], note: 'Você indicou as mesmas duas conferências do cheddar; confirme o tempo de validade usado na loja. O app não gera alarmes.' },
  { id: 'k-cebola-crispy', name: 'Cebola crispy', location: 'Cozinha', areas: ['kitchen'], order: 150, checksPerShift: 1, note: '' },
  { id: 'k-bacon-triturado', name: 'Bacon triturado', location: 'Cozinha', areas: ['kitchen'], order: 160, checksPerShift: 1, note: 'Há outro registro de bacon triturado no Balcão; manter locais separados.' },
  { id: 'k-mequinese', name: 'Molho mequinese', location: 'Cozinha', areas: ['kitchen'], order: 170, checksPerShift: 1, note: '' },
  { id: 'k-geleia', name: 'Molho geleia defumada', location: 'Cozinha', areas: ['kitchen'], order: 180, checksPerShift: 1, note: 'Sazonal.' },
  { id: 'k-ovos', name: 'Ovos — café da manhã', location: 'Cozinha', areas: ['kitchen'], order: 190, checksPerShift: 1, note: '' },
  { id: 'k-manteiga', name: 'Manteiga FIFO — café da manhã', location: 'Cozinha', areas: ['kitchen'], order: 200, checksPerShift: 1, note: '' },
  { id: 'g-cebola-desidratada', name: 'Cebola desidratada', location: 'Câmara', areas: ['general'], order: 210, checksPerShift: 1, note: 'Rota geral de validades.' },
  { id: 'g-molho-cheddar-camara', name: 'Molho cheddar', location: 'Câmara', areas: ['general'], order: 220, checksPerShift: 1, note: 'Item de câmara; distinto do molho cheddar da Cozinha.' },
  { id: 'g-cheddar-pouch-camara', name: 'Cheddar pouch', location: 'Câmara', areas: ['general'], order: 230, checksPerShift: 1, note: 'Item de câmara; manter separado de itens com o mesmo nome em outras áreas.' },
  { id: 'g-sucos-camara', name: 'Sucos', location: 'Câmara', areas: ['general'], order: 240, checksPerShift: 1, note: 'Detalhar os sabores/itens conforme a rota da loja.' },
  { id: 'g-bacon-camara', name: 'Bacon', location: 'Câmara', areas: ['general'], order: 250, checksPerShift: 1, note: 'Item de câmara; distinto do bacon triturado da Cozinha.' },
  { id: 'g-sanitizantes', name: 'Sanitizantes', location: 'Loja — confirmar local', areas: ['general'], order: 260, checksPerShift: 1, note: 'Rota geral de validades; local editável.' }
];

export const TASK_SEED = [
  { id: 'task-paes', title: 'Ambientar pães', type: 'count', maxPerShift: 2, appliesTo: 'all', note: 'Você indicou 1 ou 2 vezes no dia. Marque conforme fizer durante este plantão.' },
  { id: 'task-cubas', title: 'Conferir sistema de cubas', type: 'check', maxPerShift: 1, appliesTo: 'all', note: 'Função da gerência da área da Cozinha, conforme sua anotação.' }
];
