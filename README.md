# Plano de Chão

PWA mobile-first, sem backend, para organizar plantões locais no celular. Não usa login, banco remoto nem envio automático.

## Recursos

- Plantões Diurno/Noturno por data, com histórico e projeções de pico por faixa horária (`00 - 01` até `23 - 00`), GC's, produtos e pessoas. Depois de salvar, o resumo fica somente para leitura; **Editar** reabre os campos.
- A tela principal de trabalho chama-se **Operação** e reúne indicadores, Desperdício e Breaks.
- Rotas por área/local editáveis; cada item permanece distinto, pode pertencer a mais de uma área e pode ser ordenado. O cadastro aceita vários itens por vez, com a área compartilhada pré-selecionada conforme o filtro atual (Cozinha por padrão).
- Rodadas de rota independentes, numeradas e salvas com os checks no plantão.
- Missões persistentes entre plantões até remoção, com conclusão registrada por plantão. É possível adicionar várias missões de uma vez, incluir observação por missão e reordená-las arrastando a alça.
- Lançamentos de Desperdício e Breaks com vários produtos e quantidades por envio, horário e histórico agrupado por plantão; lançamentos antigos continuam visíveis sem atribuir horário retroativamente.
- Captura ou seleção de fotos do desperdício e compartilhamento manual. A fila temporária é separada por plantão; nada é enviado automaticamente.
- Backup JSON e importação de backups v1/v2 sem sobrescrever registros locais que não constem no arquivo.

O chart continua na folha A4 com caneta. Tempos e envio automático não fazem parte do app. A lista inicial de rotas veio das anotações do usuário e não representa uma sequência ou padrão oficial validado.

## Fotos e compartilhamento

As fotos ficam apenas em memória enquanto o app está aberto e não entram no histórico nem no backup. O compartilhamento é sempre iniciado manualmente pelo usuário. O app não impõe um limite fixo ao número de fotos na fila, mas isso não garante que o navegador, a memória do celular ou o WhatsApp aceitem lotes grandes numa única ação. Se o menu nativo não aceitar o lote, a fila permanece e cada foto pode ser baixada individualmente para anexação.

## Dados e instalação

Os dados ficam no IndexedDB deste aparelho. O Moto G34 e o iPhone mantêm históricos separados; para transferir dados, exporte e importe o backup. A atualização do banco mantém os registros existentes e aceita arquivos de backup da versão anterior.

O service worker prepara cache offline após a primeira abertura online em HTTPS. Instale o app pelo navegador compatível. O funcionamento offline, câmera e compartilhamento precisam ser verificados em cada aparelho; compatibilidade pode variar por sistema e navegador.
