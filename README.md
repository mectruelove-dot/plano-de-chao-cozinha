# Plano de Chão

PWA mobile-first, sem backend, para organizar plantões locais no celular. Não usa login, banco remoto nem envio automático.

## Recursos

- Plantões Diurno/Noturno com histórico e projeções de pico por faixa horária (`00 - 01` até `23 - 00`), GC's, produtos e pessoas.
- Rotas em Cozinha, Balcão, Rota de Validade, Drive-Thru e Delivery. Os filtros/categorias podem ser editados; um item pode aparecer em mais de uma área.
- Rodadas de rota independentes, numeradas e salvas com os checks no plantão.
- Missões persistentes entre plantões até remoção, com conclusão registrada por plantão; ambientação dos pães 1 e 2 é separada.
- Fotos selecionadas junto ao item da rota ou tarefa, removíveis individualmente, com compartilhamento manual pelo menu do aparelho.
- Desperdício por produto e quantidade, backup JSON e importação de backups v1/v2 sem sobrescrever registros locais que não constem no arquivo.

O chart continua na folha A4 com caneta. Tempos, breaks e envio automático não fazem parte do app. A lista inicial de rotas veio das anotações do usuário e não representa uma sequência ou padrão oficial validado.

## Fotos e compartilhamento

O app não impõe um limite fixo ao número de fotos na fila, mas isso não garante que o navegador, a memória do celular ou o WhatsApp aceitem 100 fotos numa única ação. O compartilhamento é sempre manual. Se o menu nativo não aceitar o lote, a fila permanece e cada foto pode ser baixada individualmente para anexação. As fotos ficam apenas em memória enquanto o app está aberto e não entram no histórico nem no backup.

## Dados e instalação

Os dados ficam no IndexedDB deste aparelho. O Moto G34 e o iPhone mantêm históricos separados; para transferir dados, exporte e importe o backup. A atualização do banco mantém os registros existentes e aceita arquivos de backup da versão anterior.

O service worker prepara cache offline após a primeira abertura online em HTTPS. Instale o app pelo navegador compatível. O funcionamento offline, câmera e compartilhamento precisam ser verificados em cada aparelho; compatibilidade pode variar por sistema e navegador.
