# Plano de evolução visual e de usabilidade — Plano de Chão v19

Data: 11/12/2026  
Direção principal: experiência de operação inspirada no Super Productivity.  
Referências de apoio: Shift Log, Denetim Cebi, Saatyar, Ionic Moment, checklist, TREK e FieldProof.

## Decisão de direção

O Plano de Chão não será reescrito do zero. A base atual será preservada: PWA estático, HTML/CSS, módulos ES nativos, IndexedDB, service worker, fotos locais e hospedagem gratuita.

A evolução usará padrões observados nas referências, sem copiar código, identidade, textos, ícones proprietários ou telas literalmente. A inspiração será aplicada ao problema real do coordenador de cozinha: abrir o plantão, conferir o que precisa ser feito, registrar evidências, preparar informações e recuperar tudo depois.

A prioridade específica de validar 320, 360 e 390 px deixa de ser P0 e passa a P5. Isso não significa abandonar a leitura no celular. Significa que a primeira rodada será guiada por fluxo, clareza, fotos, backup e organização. A adaptação estreita continua como critério de acabamento depois que os fluxos prioritários estiverem sólidos.

## O que queremos que o app transmita

O app deve parecer uma ferramenta de trabalho confiável, calma e rápida. A pessoa precisa saber:

- onde está;
- o que está aberto neste plantão;
- o que já foi concluído;
- o que ainda precisa de evidência;
- se uma foto está apenas salva, pronta para compartilhar ou já enviada;
- se os dados estão protegidos por backup;
- se existe uma atualização aguardando um momento seguro.

O visual não deve parecer um formulário antigo nem uma cópia de aplicativo corporativo. A identidade será própria do Plano de Chão: interface operacional, hierarquia forte, azul como ação principal, verde para concluído, âmbar para atenção e vermelho reservado para risco e exclusão.

## Referência visual principal: Super Productivity

### O que absorver

- navegação previsível entre áreas;
- configuração completa em uma seção própria;
- linguagem simples e consistente;
- criação de tarefa com mais contexto sem poluir a lista;
- filtros rápidos por estado e período;
- agrupamento visual por projeto, área ou contexto;
- estados vazios que orientam a próxima ação;
- tema claro e escuro tratados como produtos completos;
- opção de reduzir tonalidade de fundo e decoração;
- feedback visível depois de salvar, concluir, importar ou copiar;
- instalação do PWA apresentada no momento certo;
- seção Sobre, exportação e feedback organizadas nas configurações;
- atalhos que diminuem a quantidade de navegação.

### O que não copiar

- não transformar o Plano de Chão em gerenciador genérico de produtividade;
- não adicionar plugins, integrações ou sincronização remota sem necessidade operacional;
- não colocar tarefas, agenda e relatórios em uma estrutura que esconda o plantão;
- não copiar a paleta, ilustrações, ícones ou componentes literalmente;
- não criar dezenas de configurações que não resolvam um problema real do turno.

## Nova arquitetura de informação

A navegação principal continua curta. O menu de configurações concentra o que é usado poucas vezes ou precisa de explicação.

### Navegação principal

1. **Plantão** — visão do turno atual, horários de pico e atalhos.
2. **Lançamentos** — desperdícios, breaks e outros registros operacionais.
3. **Rotas** — validade, rodadas, checks e evidências.
4. **Tarefas** — tarefas por área, filtros e progresso.
5. **Relatórios** — preenchimento, prévia e cópia.

### Menu “Mais”

- Dupla Checagem.
- Histórico.
- Configurações.
- Backup e restauração.
- Sobre o Plano de Chão.
- Exportar dados.
- Ajuda rápida.
- Enviar feedback preparado para revisão humana.

A opção de feedback deve apenas preparar uma mensagem ou abrir o canal escolhido pelo usuário. Nunca deve enviar automaticamente.

## Configurações inspiradas no Shift Log e no Denetim Cebi

A tela de configurações será organizada em grupos curtos, com uma descrição de uma linha para cada item.

### Perfil da operação

- nome exibido do usuário ou função;
- nome da loja, se o usuário quiser preencher;
- áreas usadas no plantão;
- preferências de nomenclatura;
- opção de manter SMP e GC exatamente conforme o vocabulário local.

Esses dados serão opcionais. O app continuará funcionando sem conta e sem cadastro obrigatório.

### Aparência

- Sistema, claro ou escuro;
- tonalidade colorida de fundo: ligada/desligada;
- tamanho do texto: padrão, maior ou grande;
- densidade: confortável ou compacta;
- movimento reduzido;
- prévia de contraste para textos e botões.

A aparência será salva em `settings`, sem alterar registros de plantão.

### Organização do Plano de Chão

- gerenciar filtros de rotas;
- gerenciar categorias de tarefas;
- gerenciar tipos de lançamento;
- gerenciar opções pré-salvas;
- editar mensagens padrão de compartilhamento;
- editar modelo de relatório;
- restaurar apenas preferências padrão, sem apagar dados do plantão.

### Dados e backup

- status do último backup;
- data e tamanho do último arquivo;
- quantidade de plantões, rotas, tarefas e fotos incluídos;
- exportar backup completo;
- exportar somente preferências;
- importar backup sem sobrescrever registros existentes;
- visualizar conflitos antes de importar;
- abrir a lixeira de recuperação;
- instrução clara: dados locais não são o mesmo que backup externo.

### PWA e manutenção

- status offline/online;
- versão do app;
- versão do cache do service worker;
- data da última verificação de atualização;
- botão “Verificar atualização”;
- aviso “Atualização pronta” com atualização manual;
- link para Sobre e changelog simples.

## Evolução da tela Plantão

A tela Plantão será tratada como painel de decisão do turno, não como uma lista de configurações.

### Hierarquia desejada

1. cabeçalho do plantão atual;
2. estado do backup e do modo offline, sem competir com o título;
3. cartão de horários de pico por área;
4. atalhos de pendências;
5. resumo curto do que foi concluído;
6. ações secundárias no menu.

### Horários de pico

O cartão terá quatro áreas: Cozinha, Balcão, Drive-Thru e McDelivery. Cada área exibirá o intervalo e os valores registrados. O texto explicativo será reduzido. O cartão terá edição clara e estado salvo.

A regra de negócio não será alterada. O objetivo é melhorar leitura, confirmação e retorno ao plantão.

## Evolução de fotos e evidências

Esta é a maior prioridade funcional da próxima rodada.

### Estado explícito da foto

Cada foto terá um estado local compreensível:

- **Nova:** capturada e ainda não compartilhada;
- **Salva neste aparelho:** persistida no IndexedDB;
- **Preparada para envio:** selecionada no lote atual;
- **Compartilhada:** o compartilhamento do sistema foi aberto e concluído sem cancelamento;
- **Cancelada:** o usuário cancelou, mantendo a foto;
- **Falhou:** houve erro e a foto continua disponível para tentar novamente.

Não será usado “enviada para WhatsApp”, porque o app não controla o resultado do WhatsApp.

### Galeria de rota

A rota exibirá uma galeria compacta com:

- miniatura;
- nome ou item associado;
- data e hora da captura;
- indicador de nova ou histórica;
- abrir em tela maior;
- remover somente após confirmação;
- baixar;
- selecionar para o lote.

O botão principal será **Compartilhar fotos da rota**. O usuário não precisará compartilhar item por item.

### Sessões de envio

O histórico usará o `sessionId` existente para agrupar fotos por envio. Exemplo:

- Fotos novas desta rodada;
- Envio de 11/12 às 18:42;
- Envio de 10/12 às 21:10.

As fotos novas nunca serão misturadas com as já compartilhadas. O usuário poderá iniciar uma nova rodada sem apagar o histórico anterior.

### Câmera e galeria

Inspirado no Ionic Moment:

- captura com retorno claro para a rota;
- escolha de uma ou várias fotos;
- miniaturas imediatamente após a captura;
- compressão opcional para reduzir peso;
- visualização em tela cheia;
- zoom sem alterar o arquivo original;
- fallback para download quando o compartilhamento em lote não for suportado;
- mensagem clara quando o compartilhamento for cancelado;
- preservação no IndexedDB antes de permitir que a fila seja considerada segura.

## Evolução de tarefas inspirada no Super Productivity

A lista continuará específica para o plantão, mas ganhará mais contexto quando uma tarefa for criada ou editada.

### Campos planejados

- título;
- área;
- observação;
- permitir copiar observação;
- prioridade operacional;
- data planejada opcional;
- horário opcional;
- repetir: não repetir, diariamente, semanalmente ou em dias escolhidos;
- lembrete local opcional, se suportado pelo navegador;
- arquivar em vez de apagar;
- anexar fotos ou evidências.

A agenda será opcional. Uma tarefa rápida continuará podendo ser criada com apenas um título.

### Filtros rápidos

- Todas;
- Pendentes;
- Concluídas;
- Hoje;
- Amanhã;
- Próxima semana;
- Com foto pendente;
- Por área.

O filtro deve ajudar o funcionário a encontrar a próxima ação. Não deve criar uma segunda camada confusa de planejamento.

### Recuperação

Concluir, arquivar ou remover deve permitir desfazer por alguns segundos. A lixeira manterá itens arquivados por período configurável antes da remoção definitiva.

## Checklist inspirado no Denetim Cebi

As rotas terão uma leitura de inspeção, sem perder o vocabulário de validade:

- progresso da rota;
- pendências visíveis;
- evidência ligada ao item;
- observação curta;
- data e hora da última conferência;
- rodada atual;
- histórico de rodadas;
- conclusão manual da rota;
- resumo pronto para o relatório.

O app não vai inventar aprovação automática a partir da foto. A decisão continua humana. Quando algo estiver incompleto, o estado será “pendente” ou “precisa revisar”.

## Backup, restauração e lixeira

### Backup completo

O backup incluirá:

- plantões;
- rotas;
- tarefas;
- lançamentos;
- configurações;
- modelos de relatório;
- histórico de fotos;
- fotos pendentes e compartilhadas;
- versão do schema;
- data de exportação;
- resumo de contagens;
- checksum simples do conteúdo exportado.

### Restauração segura

A importação seguirá quatro etapas visíveis:

1. selecionar arquivo;
2. validar origem e versão;
3. mostrar quantos registros são novos, iguais ou conflitantes;
4. importar sem sobrescrever automaticamente.

Depois da importação, a fila de fotos pendentes será recarregada sem exigir fechar o app.

### Migrações

As migrações serão versionadas, cumulativas, idempotentes e preservadoras. Nenhuma store será apagada para corrigir incompatibilidade. Registros desconhecidos e campos antigos serão mantidos quando possível.

Antes de uma migração de conteúdo importante, o app deverá informar o que será feito e preservar uma cópia de recuperação local ou exportável.

### Lixeira

A lixeira será usada para:

- tarefas removidas;
- itens de rota removidos;
- plantões apagados pelo usuário;
- fotos removidas manualmente.

A exclusão definitiva será separada da ação normal. A lixeira não deve ser usada para esconder dados nem substituir backup externo.

## Atualização do PWA inspirada no Shift Log

O service worker continuará sendo responsável pelo app shell. O IndexedDB continuará sendo a fonte dos dados do usuário.

Fluxo planejado:

1. o app verifica atualização;
2. uma nova versão é instalada em segundo plano;
3. o usuário vê “Nova versão pronta”;
4. o usuário escolhe atualizar agora ou depois;
5. o app não recarrega sozinho durante um plantão;
6. após atualização, o app mostra a versão ativa;
7. o cache antigo da própria aplicação é removido de forma controlada.

O botão de atualização nunca apagará dados locais.

## Sistema visual proposto

### Cores

A paleta será própria, com o azul como ação primária e cores de estado bem separadas:

| Função | Direção |
|---|---|
| Fundo principal | neutro quente muito claro no modo claro; carvão azulado no escuro |
| Superfície | branco suave no claro; grafite elevado no escuro |
| Ação principal | azul operacional, não vermelho |
| Concluído | verde discreto |
| Atenção | âmbar legível |
| Perigo | vermelho reservado para apagar, falha e risco |
| Destaque | dourado discreto para missão, rodada ou prioridade |

### Tipografia

- uma família sem serifa de sistema para desempenho offline;
- títulos com peso forte e tamanho contido;
- corpo com leitura confortável;
- números operacionais com peso e alinhamento próprios;
- labels em frase normal, sem excesso de caixa alta;
- nenhuma informação dependerá apenas de cor.

### Componentes

- cartões com função clara, não um cartão para cada detalhe;
- botões com verbos concretos: Salvar, Compartilhar fotos, Baixar novas, Restaurar;
- chips para filtros rápidos;
- bottom sheet ou `details` para ações secundárias;
- toasts para confirmação curta;
- banners persistentes para offline, backup e atualização;
- ícones acompanhados por nome em ações importantes;
- estados vazios com uma próxima ação.

### Movimento

- feedback curto ao concluir tarefa;
- transição suave ao abrir galeria ou configurações;
- nenhum movimento decorativo contínuo;
- respeito a `prefers-reduced-motion`;
- nenhuma animação que atrase captura, check ou compartilhamento.

## Acessibilidade e usabilidade

- foco visível em teclado;
- nomes acessíveis para ícones;
- mensagens de erro específicas;
- status de salvamento anunciado em `aria-live`;
- checkbox com área de toque confortável;
- contraste verificado para claro e escuro;
- campos com label associado;
- suporte a texto maior;
- não usar apenas vermelho/verde para informar estado;
- confirmação antes de exclusão;
- desfazer depois de ações reversíveis;
- sem envio automático de fotos ou mensagens.

## Ordem de implementação

### Etapa 1 — sistema visual e configurações

Criar tokens de cor, tipografia, superfície, estado e espaçamento. Reorganizar configurações em Aparência, Organização, Dados e backup, PWA, Sobre e Feedback. Não alterar dados existentes.

### Etapa 2 — fotos e evidências

Implementar miniaturas, estado explícito, persistência aguardada, galeria, compartilhamento em lote e agrupamento por sessão. Adicionar testes para cancelamento, fallback e importação de fotos.

### Etapa 3 — backup e recuperação

Fortalecer migrações, prévia de conflitos, recarga pós-importação, lixeira e exportação verificável. Adicionar checksum e informações de versão sem tornar a restauração destrutiva.

### Etapa 4 — tarefas e checklist

Adicionar filtros rápidos, prioridade, data opcional, repetição opcional, arquivamento e desfazer. Só adicionar lembretes se o navegador oferecer uma experiência confiável e explicável.

### Etapa 5 — atualização do PWA

Adicionar aviso de nova versão, ação manual de atualização, versão ativa e checklist de release. Nunca atualizar automaticamente durante o uso.

### Etapa 6 — acabamento

Refinar relatórios, estados vazios, textos, acessibilidade, ícones, loading e pequenos detalhes de interação. A validação de larguras estreitas entra aqui como P5.

## Critérios para considerar cada etapa pronta

- comportamento antigo continua funcionando;
- registros e fotos antigos permanecem acessíveis;
- `npm test` passa;
- novos comportamentos têm teste antes da implementação;
- não há envio automático;
- backup exportado pode ser validado e reimportado sem sobrescrever;
- console sem erros no navegador;
- service worker não serve versões incompatíveis de JS e CSS;
- o usuário entende o estado sem precisar conhecer IndexedDB;
- cada etapa pode ser revertida por commit separado;
- nenhuma etapa publica automaticamente.

## Métricas de experiência

- tempo para iniciar um plantão;
- tempo para encontrar uma tarefa pendente;
- quantidade de toques para anexar e compartilhar uma rota;
- quantidade de fotos que permanecem salvas após cancelar o compartilhamento;
- tempo para localizar um envio antigo;
- sucesso ao exportar e reimportar um backup com fotos;
- quantidade de ações destrutivas desfeitas pela lixeira;
- clareza percebida do estado offline, backup e atualização;
- quantidade de erros no console durante os fluxos principais.

## Resultado esperado

O Plano de Chão continuará sendo simples e específico para a cozinha, mas passará a ter a maturidade de uma ferramenta de operação: configurações organizadas, fotos confiáveis, backup compreensível, recuperação, atualização segura, tarefas mais úteis e uma linguagem visual consistente nos modos claro e escuro.
