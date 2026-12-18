# Plano de Chão — beta local funcional v10.2

Beta mobile-first em português brasileiro para organizar plantões de cozinha. Não exige conta e salva os dados no navegador do aparelho.

## Atualização v10.2

- Editar plantão compacto (uma linha por área; produtos antes de pessoas) e Plantão sem faixa de 7 dias.
- Lançar: categorias salvas para escolher, vários presets de uma vez, botões − e + grandes ao lado de cada preset, exclusão de presets em Editar lançamentos, marcação de lote lançado no dashboard.
- Fotos: câmera própria para tirar várias fotos em sequência; botões grandes (Foto, Baixar fotos e, em Rotas, Limpar); lista com nome das fotos do plantão.
- Rotas e Tarefas sem filtro "Todas"; Limpar lança a rodada (com data e hora) e limpa os checks.
- Dupla checagem: data digitada direto na linha, itens em lote por categoria, exclusão de item.
- Relatórios: G.P. e G.A. salvos por plantão; tela mais compacta.
- Configurações: Sistema/Claro/Escuro e contraste em botões; Mais com ícone de engrenagem e versão no rodapé.
- Corrigido: troca de categoria em Lançar, última tela mantida ao atualizar, formulário de itens da dupla checagem.

## Atualização v10.1

- Plantão mais limpo, sem faixa de 7 dias; edição da cozinha mostra produtos antes de pessoas.
- Lançamentos com presets selecionáveis em conjunto, cadastro de presets em lote, controle de quantidade maior e marcação manual do dashboard.
- Rodadas exibem data e hora; limpar checks mantém o histórico e pede confirmação.
- Rotas vêm com os itens informados para Salão, Balcão, Cozinha e câmaras.
- Estoque seco vem com 52 nomes, sem datas; a migração salva tudo uma vez no navegador do aparelho e preserva os dados existentes.
- O app mantém a última tela aberta após atualização/recarregamento.

## Funciona nesta versão

- Plantões com data obrigatória, vários plantões no mesmo dia e histórico.
- Projeção simples por área, sem substituir o chart oficial em papel.
- Rotas por categoria, itens por área, check por plantão e rodadas numeradas.
- Tarefas persistentes, categorias, conclusão separada por plantão, observações e arquivamento.
- Lançamentos de Desperdício Incompleto, Desperdício Completo e Breaks, com várias linhas e quantidade positiva.
- Fotos locais para rotas, tarefas e desperdício; nada é enviado automaticamente.
- Relatório Tempos com limites MFY 50s, OEPE 120s, R2P 90s, Delivery 300s e Pronto 90%.
- Cópia e compartilhamento somente por toque explícito.
- Dupla checagem com itens iniciais em Estoque seco e listas editáveis para Câmara de resfriados e Câmara de congelados.
- Exportação e importação de backup por mesclagem, sem apagar dados existentes.
- Lixeira para plantões e rotas excluídos.
- Tema do sistema, claro/escuro, foco visível e movimento reduzido.
- PWA com manifesto e cache offline do app shell.

## Limites conhecidos do beta

- O navegador decide se câmera, galeria e compartilhamento em lote estão disponíveis.
- Fotos grandes podem ocupar muito armazenamento local; exporte backups regularmente.
- Presets editáveis de lançamentos, reordenação por arrastar, lixeira visual completa e mensagens padrão por contexto ainda precisam de uma rodada específica.
- Não foi testado em aparelho físico nesta sessão.
- O app não envia feedback automaticamente nem conecta WhatsApp, dashboard ou outro serviço.

## Teste local

Use um servidor local para o service worker:

```powershell
npx --yes serve .
```

Abra o endereço local, faça um plantão e teste os botões. Depois desligue a rede do navegador para testar o shell offline.

## Publicação

A publicação no GitHub Pages deve ser feita somente depois de validar o repositório e o deploy. O app não possui backend.

## v11

- Tema e contraste mudam na hora (Automático / Claro / Escuro), sem botão Salvar. "Instalar app" em cartão separado.
- Fotos guardadas no IndexedDB (sem o limite de ~5 MB). Tela Fotos com apagar uma ou todas, baixar e compartilhar.
- Rodadas por categoria: "Limpar" grava a rodada, zera os checks e apaga as fotos da categoria. Toque na rodada para ver só os itens não marcados.
- Resumo por produto em Lançar, tela sempre ligada (opcional), aviso de backup antigo.
- Dupla checagem com datas na linha e destaque de vencidos/próximos, usando a data real de hoje.
- Tarefas: "Excluir" no lugar de "Arquivar"; tarefas aparecem em todos os plantões.
- Listas iniciais: Rota hora a hora, Câmaras (congelados/resfriados), nomes "Quadro Validade: ...".

## v12

- Rotas, Tarefas e Lançamentos ganharam o botão **Compartilhar** ao lado de Foto e Baixar.
- A mensagem padrão vai junto com as fotos e também é copiada: "Rota Cozinha✅" nas rotas, "<categoria>✅" nas outras telas.
- Mais de 30 fotos são divididas em partes de até 30, e cada parte é enviada com um toque.
- Se o envio for cancelado ou der erro, o app avisa e as fotos continuam salvas. As fotos enviadas ficam marcadas com ✓.

## v13

- As áreas de editar (Editar rotas, Editar tarefas, Editar lançamentos e Editar lista) agora ficam em caixas que minimizam. Elas começam fechadas, e uma caixa aberta continua aberta depois de salvar.
- O app busca a versão nova na internet primeiro e espera até 3 s. Assim a atualização aparece já na primeira abertura. Sem internet, ele abre a versão guardada no aparelho.

## v14

- **Renomear**: toque no nome de um item de rota ou da Dupla checagem para mudar o nome. Os presets de lançamentos ganharam um lápis em Editar lançamentos. Em Tarefas, o botão Editar agora também muda o nome da tarefa. As categorias já podiam ser renomeadas antes.
- Os lançamentos que já foram salvos continuam com o nome antigo do produto.
- **Mensagem ao compartilhar**: cada área tem a sua mensagem fixa, que você muda dentro da caixa Editar (Rotas, Tarefas e Lançamentos). Por exemplo: "Rota cozinha✅" ou "Pães ambientados✅". Se deixar vazio, vão só as fotos.

## v15

- **Rotas de checklist pré-pico**: novas categorias em Rotas, separadas das rotas de validade: Checklist Cozinha (28 itens), Checklist Balcão (24), Checklist Bebidas (15), Checklist Dessert Center (27) e Checklist Drive-Thru (21). Os itens foram copiados dos PDFs oficiais de checklist pré-pico. Elas entram uma vez só e não apagam nada do que já existe. Dá para renomear, excluir e marcar cada item, como nas outras rotas.

## v16

- **Semana −1**: a tela Plantão mostra, ao lado da data do plantão, a data de 7 dias antes (por exemplo, plantão de 14/12 mostra 07/12). A data é calculada sozinha.
- O título "Plano de Chão" e o ícone ficam centralizados no topo de todas as telas.

## v17

- **Tela Check-list** (menu Mais): as listas de checklist pré-pico saíram da tela Rotas e ganharam uma tela própria. Os filtros mostram só o nome da área: Cozinha, Balcão, Bebidas, Dessert Center e Drive-Thru. Os dados continuam os mesmos e nada foi apagado.
- Uma categoria nova criada na tela Check-list fica nela. A tela Rotas mostra só as rotas de validade.
- Um item novo entra na categoria que está aberta na tela, em vez de cair sempre na primeira.
- O progresso de Rotas na tela Plantão não conta mais os itens de checklist.

## v18

- **Filtros sem rolar de lado**: em Lançar, Rotas e Check-list as categorias aparecem todas de uma vez, em botões lado a lado. Em Lançar, os botões substituem a caixa de seleção. Em Tarefas continua a fileira compacta.
- **Padrões novos**: "Rota de Validade" não vem mais por padrão em Rotas. Para quem já usa o app, ela só sai se estiver vazia. Tarefas ganhou a categoria "Tarefas" e Lançar ganhou a categoria "Promoção". Nenhum dado é apagado.

## v19

- **Painel "Agora" no Plantão**: mostra o pico atual ou o próximo e quanto falta em Rotas, Check-list, Tarefas e Lançamentos. Tocar em uma linha abre a tela.
- **Listas sem lixeira**: para excluir um item, toque no nome dele e use "Excluir item" (ou "Excluir tarefa") dentro da caixa de edição. Assim não se apaga nada sem querer.
- **Barra de progresso fina** no lugar do texto "x de y marcados".
- **Vibração curta** ao marcar um item (em celulares que suportam).

## v20

- **Barra de progresso corrigida**: agora enche conforme os itens marcados (antes aparecia toda verde).
- **Vibração mais forte** ao marcar um item (40 ms em vez de 12 ms). Ao desmarcar não vibra.
- **Painel "Agora" compacto**: o pico numa linha e quatro quadradinhos com quanto falta em Rotas, Check-list, Tarefas e os lotes do dia.

## v21

- **Ordenar** em Rotas e Check-list: toque em "↕ Ordenar" acima da lista. Aparecem setas ↑ ↓ para mudar a ordem das categorias e dos itens da categoria escolhida. Toque em "Pronto" para voltar. A ordem fica salva no aparelho.

## v22

- **Carimbo nas fotos**: data, hora e área escritas no canto de cada foto nova (câmera ou galeria). Liga e desliga em Configurações.
- **Dados e backup** (menu Mais): quando foi o último backup, com aviso depois de 7 dias; quantos plantões, itens, tarefas, lançamentos e fotos estão no celular; espaço usado e quanto cabe; botões Fazer backup, Restaurar, Baixar todas as fotos e Proteger dados.
- **Aparência** (Configurações): cor do app (verde, azul, vermelho, laranja, roxo), cantos (retos, médios, redondos) e densidade (confortável, compacta), com prévia na própria tela.

## v23

- **Lembretes** (Configurações): rota de hora em hora (13:01, 14:01…) com quantos itens faltam, e aviso 10 minutos antes do pico de cada área. Aparecem como notificação, aviso no app e vibração. Botão "Testar aviso".
- **Animações** suaves ao trocar de tela, abrir caixas e marcar itens, com botão para desligar.
- **Tour rápido** de 5 telas na primeira vez (e em Configurações › Ver tour rápido).
- **Relatar problema ou ideia** (menu Mais): monta o texto com a versão do app e o celular; você escolhe para quem enviar ou copia. Nada é enviado sozinho.

## v24

- **Visual sempre atualizado**: o arquivo de estilo agora tem versão, então o celular não fica com a aparência antiga guardada. Era por isso que cor, cantos, densidade, prévia e animações pareciam não funcionar.
- **Amarelo** no lugar do roxo, no tom do app.
- **Tour** explica o que é o app e para que serve cada parte.
- **Relatar problema ou ideia** abre o WhatsApp direto na conversa do responsável, com o texto pronto.
- Animações um pouco mais visíveis.

## v25

- Texto da primeira tela do tour: "Um app para ajudar o coordenador..."

## v26

- Botões liga/desliga não ficam mais espremidos.
- Relatórios: caixinha de marcar ao lado do título de cada bloco e dicas curtas nos campos.
- Novo plantão avisa quando já existe um na mesma data, com opção de abrir o existente ou criar outro.
- Painel Agora e lembrete contam só a rota de hora em hora. Tocar no quadradinho abre essa rota.
- Fazer backup abre o compartilhar (Drive, WhatsApp…) e só conta como feito quando o arquivo é salvo. "Baixar arquivo" salva em Downloads.
- Limpar não apaga mais fotos: elas ficam em Mais › Fotos e saem da próxima rodada.
- Contraste aumentado também troca a cor do app.
- Prévia removida das Configurações.
- **Desfazer** por 6 segundos depois de excluir item ou tarefa e depois de Limpar.
- A barra de progresso, com o nome da categoria, fica fixa no topo ao rolar a lista.

## v0.27

- **Lembrete do relatório** de hora em hora em Configurações › Lembretes, no minuto escolhido (:00, :05…). Tocar na notificação abre Relatórios.
- **Atualizações** em Configurações: mostra a versão (agora no formato v0.27), procura versão nova sozinho ao abrir o app e com o botão Procurar. Quando tem versão nova, mostra o que muda e o botão "Atualizar agora". Quando está em dia, mostra "✓ Você está na versão mais recente".
- Bolinha amarela no Mais quando há atualização.
- A cada versão, as novidades ficam em `notes` no `version.json`, e `APP_BUILD` no app.js acompanha o número do cache.

## v0.28

- **Padrão novo para quem instala do zero**: as categorias e itens de Rotas (incluindo os Check-lists), os presets do Lançar e as tarefas vêm iguais ao backup do Vinicius de 17/12, na mesma ordem (`userDefaults` em `seed-data.js`).
- Quem já usa o app não muda nada: o padrão só entra quando o aparelho não tem dados salvos.

## Testes

- `npm test`: confere os arquivos (versões, cache, textos e regras básicas).
- `npm run test:e2e`: abre o app num navegador do tamanho do Moto G34 (360 x 780) e usa as telas como o coordenador. Ele inicia o plantão, marca rotas, usa Limpar e Desfazer, lança quantidades, edita categorias, renomeia, preenche relatórios, restaura um backup com defeito e testa dados danificados. Precisa do Playwright (`npm install` e depois `npx playwright install chromium`).
- No GitHub, os dois rodam sozinhos em cada PR (aba Actions). Um PR com X vermelho tem algo quebrado.

## v0.36

Etapa 6 do roteiro (ux-copy). Revisão dos textos que aparecem na tela:

- "Preset" virou "produto" em tudo que aparece: Salvar produtos, Produtos salvos, Excluir produto, "3 produtos salvos".
- Avisos dizem o que aconteceu e o que fazer:
  - "Este arquivo não é um backup do Plano de Chão."
  - "Celular sem espaço. Faça um backup e apague fotos antigas em Mais › Fotos."
  - "Coloque a quantidade de pelo menos um produto."
  - "Foto muito grande (mais de 40 MB). Escolha outra."
  - "Para instalar, abra o menu ⋮ do Chrome e toque em Instalar app."
- Erro ao compartilhar fotos não mostra mais o nome técnico do erro.
- Compartilhar relatório: antes aparecia "Mensagem pronta para compartilhar" mesmo quando você cancelava. Agora não aparece nada no compartilhar; e, sem compartilhar, aparece "Relatório copiado. Cole no WhatsApp."
- Telas vazias com instrução: Histórico ("Os plantões que você abrir aparecem aqui."), Dupla ("Adicione itens em Editar lista, abaixo.") e Lançar sem produtos.
- Agora: "s/ dash" virou "sem dash".

## v0.35

Etapa 5 do roteiro (design-system + simplify):

- styles.css reorganizado: os blocos que cada versão empilhava por cima da anterior viraram uma regra só por elemento, com uma regra por linha (527 linhas). Saíram 64 regras de telas e componentes que não existem mais. O arquivo caiu de 46,6 KB para 38,9 KB.
- Conferido pixel a pixel: 117 capturas (12 telas e o formulário do plantão, em claro, escuro, tons azul e amarelo, cantos retos e redondos, densidade compacta, contraste aumentado e sem animações) ficaram idênticas antes e depois.
- Única mudança visível de propósito: as quantidades do Lançar agora usam a letra de letreiro, como os outros números.

## v0.34

Etapa 4 do roteiro (tech-debt):

- Remover categoria (Rotas, Tarefas, Dupla, Lançar): o aviso diz quantos itens vão junto. Itens só daquela categoria vão para a lixeira interna, e os que têm outra categoria ficam nela. Dá para desfazer. Antes, os itens ficavam escondidos para sempre.
- Código morto removido: 5 funções que ninguém chamava (logPresets, pendLogs, progressRoutes, progressTasks, weekRange) e 4 ações sem botão (use-preset, save-preset, save-check-date, modal-start).
- Salvar relatório usa a mesma função que lê o formulário (antes o código estava copiado duas vezes).
- Ficou para depois: picos que passam da meia-noite contam como encerrados; o Desfazer volta o estado inteiro dos últimos 6 s; o app.js continua em linhas muito longas.

## v0.33

Revisão de bugs e segurança:

- Lançar: o número digitado direto no campo de quantidade agora vale ao salvar o lote (antes só + e − contavam).
- Editar categoria: salvar sem mudar o nome apagava a categoria e todos os itens dela (Lançar e Dupla checagem). Agora nada some, e nome repetido é recusado.
- Nova categoria na Dupla checagem com nome que já existe não zera mais a lista.
- Dupla checagem: o bloco Categorias mostrava as categorias do Lançar; agora mostra as listas da Dupla.
- Restaurar backup ignora itens quebrados (sem id ou sem nome) e chaves perigosas do arquivo.
- Se os dados salvos estiverem danificados, o app guarda uma cópia antes de começar do zero.
- Nome de categoria no painel Agora passa por escape de HTML.
- Lembrete de pico das 00h agora avisa às 23:50.
- O arquivo version.json não é mais guardado no cache a cada verificação.

## v0.32

- Letra de letreiro (Barlow Condensed, licença OFL, guardada em fonts/ para funcionar offline) nos títulos das telas e nos números: data do plantão, Semana −1, Agora, quantidades.
- Cartão do plantão como comanda: Semana −1 separada por linha picotada.
- Rótulos pequenos sem MAIÚSCULAS.

## v0.31

- Botão Mais da barra de baixo com três pontinhos.
- Configurações (dentro de Mais) com o ícone de engrenagem.

## v0.30

Melhorias de design (itens 1 a 8 da crítica):

- Plantão: painel Agora logo abaixo do cartão do plantão; aviso de backup em uma linha.
- Rotas e Check-list: categoria escolhida numa caixa que abre e fecha; barra de foto mais fina.
- Limpar fica no cabeçalho das Rodadas, longe do botão Foto.
- Um só estilo de selecionado (verde cheio) nos filtros.
- Títulos das telas com a mesma altura.
- Nomes todos em maiúsculas aparecem em letra normal; textos longos sem negrito.
- Resumo do Lançar com seletor menor.
- Relatórios: cada bloco abre e fecha, com "Incluir no relatório" dentro.

## v0.29

- **Acessibilidade** (revisão com axe-core em todas as telas, claro e escuro, a 360 px): zero problemas depois das correções.
  - Contraste: verde e texto cinza mais escuros no modo claro; tons laranja e amarelo do modo claro ajustados para passar de 4,5:1.
  - Leitor de tela: filtros anunciados como grupo com o botão selecionado; campo de quantidade, caixinhas das tarefas e seletor de fotos com nome.
  - Toque: nomes dos itens e caixinhas um pouco maiores.

## v0.37

Correção pedida no uso: com as animações ligadas, a tela inteira piscava a cada toque (marcar item, + e − do Lançar).

- A animação de entrada agora roda só quando você troca de tela, não quando a mesma tela se atualiza.
- A caixa Editar anima só no momento em que você abre, e não de novo a cada toque dentro dela.
- Teste novo de uso confere que marcar e tocar em + não repetem a animação.

## v0.38

Velocidade, medida com o Lighthouse num celular simulado (processador 4 vezes mais lento, como um celular intermediário):

- Na primeira abertura, o app montava as listas iniciais comparando os mesmos nomes milhares de vezes. Agora ele guarda cada nome já normalizado e reaproveita.
- Tempo de travamento na abertura (TBT): de cerca de 314 ms para cerca de 23 ms. Nota de desempenho: de 92 para 100 (média de 3 medições).
- As listas criadas são idênticas às de antes (conferido comparando o resultado das duas versões).
- Marcar, tocar em + e trocar de tela já respondiam em menos de 20 ms e não mudaram.

## v0.39

Auditoria de uso (ux-ui-audit) medida em 360 x 780, modo claro e escuro, nas 12 telas:

- Marcar item em Rotas, Check-list e Tarefas: a área de toque era só a caixinha de 28 x 28 px. Agora é 44 x 44 px (o mínimo recomendado para dedo), sem mudar o visual.
- Textos de 9,3 px a 11,2 px no Plantão e na barra de baixo ("faltam", cabeçalho do Resumo da operação, nomes dos quadradinhos, nomes da barra) subiram para 11,5 a 12 px.
- Caixinhas de categoria nas caixas Editar: 35 px de altura passaram para 44 px.
- "Novidades desta versão" tinha 16 px de altura para tocar; agora tem 40 px.
- "Pular para o conteúdo" (só aparece com teclado) tinha contraste 1,93:1 no modo escuro; agora usa as cores do texto e do fundo.

## v0.40

Missão principal, pedida no grupo ROTA: um bloco no Plantão, logo abaixo do Agora, com o que precisa sair em todo turno.

- Itens padrão: Dupla checagem estoque seco, Quadros de validade, Dupla checagem câmaras e Check-list bebidas. Contador "2 de 4" no topo.
- Marcar vale só para o plantão aberto: um plantão novo começa zerado.
- "Abrir ›" leva direto para a lista do item (Dupla checagem na lista certa, Check-list em Bebidas).
- Marca sozinho quando a lista ligada termina: Check-list bebidas com todos os itens marcados no plantão; Dupla checagem com todos os itens marcados como conferidos. Aparece "Lista concluída".
- "Quadros de validade" não tem lista ligada e é marcado à mão.
- "Editar missão": renomear, adicionar e remover (com Desfazer).
- Quem já usa o app recebe os 4 itens padrão uma vez; o backup passa a levar a missão.

## v0.41

- **Quadro de missão principal retirado** do Plantão, a pedido. Quem usou a v0.40 não perde nada: os itens continuam guardados e o backup ainda os leva.

Falhas que aconteciam sem aviso (cada uma reproduzida num teste que falhava antes):

- **Compartilhar fotos**: se uma foto tinha sumido do armazenamento do celular, ela era pulada sem aviso e mesmo assim ficava marcada como enviada (✓). Agora só as que foram de verdade ganham ✓, e o aviso diz quantas não foram encontradas. O mesmo aviso aparece em Baixar.
- **Compartilhar relatório**: se o compartilhar falhava (sem ser cancelamento), nada acontecia. Agora o texto é copiado e o aviso manda colar no WhatsApp.
- **Foto sem espaço**: quando o celular não tinha espaço para a foto, ela era guardada junto com os dados do app; isso enchia o armazenamento e os próximos salvamentos (checks, lotes) podiam falhar. Agora o app avisa "Celular sem espaço para fotos" e não guarda a foto, mantendo o resto salvando normalmente.

## v0.42

- **↕ Ordenar em Tarefas**, igual Rotas e Check-list: setas ↑↓ para mudar a ordem das categorias e das tarefas da categoria aberta. Toque em Pronto para voltar à lista.

## v0.43

Revisão de vibração e animações:

- **Por que não vibrava**: o pulso de 40 ms era curto demais para o motor de muitos celulares, e o Chrome no Android não vibra com o celular no modo silencioso. Agora o toque ao marcar tem 60 ms e o + e − do Lançar dão um toque leve de 30 ms.
- **Lembretes**: o app tentava vibrar sozinho na hora do lembrete, o que o Chrome bloqueia quando ninguém tocou na tela. Agora a vibração vai junto com o aviso do Android.
- **Configurações**: novo liga/desliga **Vibração** e botão **Testar vibração**, que diz o que conferir se não sentir nada.
- **Troca de tela** com animações ligadas: de cerca de 0,5 s para 0,33 s no total.

## v0.44

Comparação com apps de checklist (itens 1 e 4 escolhidos):

- **Lista completa**: quando todos os itens de uma rota, check-list ou categoria de tarefas são marcados, aparece "✓ Tudo feito em …" com os botões Foto e Compartilhar. Some se desmarcar algum.
- **↕ Ordenar** agora fica na mesma linha da barra de progresso em Rotas, Check-list e Tarefas, sem gastar uma linha só para ele. Tarefas também mostra o nome da categoria na barra.

## v0.45

- **Ordenar arrastando**, no jeito do Spotify: no ↕ Ordenar de Rotas, Check-list e Tarefas, cada linha tem uma alça ≡ à direita. Segure e arraste: a linha sobe acima das outras, as vizinhas abrem espaço e o celular dá um toque leve a cada troca de posição. Perto do topo ou do fim da tela, a lista rola sozinha. As setas ↑↓ saíram; no teclado, as setas continuam movendo pela alça.

## v0.46

Itens marcados no plano "de PWA a app de verdade":

- **Hora em cada check**: rotas e check-lists mostram "✓ 14:32" no item marcado, e tarefas mostram a hora em que foram feitas.
- **Tarefas com horário e rodadas**: na edição da tarefa, o campo **Horários** aceita "10:00, 15:00". Cada horário vira uma linha ("1ª rodada · 10:00"), a linha atrasada fica marcada e o painel Agora conta as atrasadas. Lembrete opcional "Tarefas com horário" em Configurações.
- **Atalhos no ícone**: segurar o ícone mostra Foto (abre a câmera), Rotas e Lançar.
- **Receber fotos da galeria**: o app instalado aparece no Compartilhar do Android; escolha onde guardar (Geral, uma rota, uma tarefa ou um produto).
- **Envios de fotos**: em Fotos, a caixa "Envios de fotos" lista os últimos envios com **Reenviar** e **Baixar**.
- **Dados protegidos**: Dados e backup diz se o Chrome aprovou guardar os dados de vez. O aviso de backup agora salva com 1 toque.
- **Registro de erros**: erros do app ficam guardados no celular (os 20 últimos) e vão junto no Relatar problema.
- **Correções**: pico que passa da meia-noite não aparece mais como encerrado; Desfazer não apaga o que você mudou depois; itens de uma categoria excluída voltam em "Sem categoria".
- **Página de apresentação**: sobre.html, aberta por Configurações › Sobre o app.

## v0.47

Correções pedidas pelos prints de 18/12:

- **Plantão**: os quadradinhos do Agora (Rota hora, Check-list, Tarefas, Lotes) ficam embaixo do Resumo, perto do polegar.
- **Mais**: três grupos (Turno, Registros, App), em linhas mais baixas, e tudo cabe sem rolar.
- **Configurações**: um cartão por assunto: Atualizações (status numa linha só), Aparência, Toque e fotos (o Testar vibração fica logo abaixo da Vibração), Notificações e lembretes, Aplicativo, Ajuda e sobre.
- **Notificações e lembretes**: o aviso do pico agora vem 15 minutos antes. O grupo "De hora em hora" tem Rota da hora e Relatório da hora, cada um com o seu minuto.
- **Dados e backup**: selos no topo (Backup em dia ou atrasado, Dados protegidos ou não). Em seguida vêm "Guardar uma cópia" e "Trazer de volta", os números deste celular com o espaço usado, as Permissões (Câmera e Notificações: mostra o status e deixa ativar; para desativar, ensina o caminho no Chrome) e **Apagar dados deste celular**, que pede para escrever APAGAR e oferece o backup antes.
- **Rotas**: "Limpar" virou **Salvar rodada**. Quando a lista fica completa, sobe um painel embaixo com Foto, Compartilhar e Salvar.
- **Tarefas**: mesmo seletor de categoria de Rotas ("Mostrando … · Trocar"). Os horários são escolhidos no relógio do celular e aparecem como etiquetas que dá para tirar.
- **Plantão › Editar**: o pico é escolhido pela hora de início (relógio), sem a lista enorme.
- **Envios de fotos**: mandar de novo o mesmo lote soma na mesma linha ("enviado 2x").
- **WhatsApp**: nova opção "Legenda em mensagem separada" (Configurações › Toque e fotos). Ela manda primeiro a legenda e depois as fotos. O app não escolhe em qual foto o WhatsApp põe a legenda; essa opção é o jeito de garantir a ordem.
- **Atalhos do ícone** com desenho próprio (câmera, check, +) e aviso "App instalado" para abrir pelo ícone. A instrução de instalar não aparece mais por cima do botão.

## v0.49

Correções pedidas pelos prints de 18/12 (terceira rodada):

- **Plantão › Editar › Pico**: grade de 01 a 00 (24 horas, sem o botão "Sem pico"). Para apagar o pico, toque de novo na hora marcada.
- **Agora**: caixa com a fila dos picos do dia. O próximo vem primeiro ("Próximo"), o que está acontecendo fica verde ("Agora"), depois os outros em ordem. Áreas com o mesmo pico ficam na mesma linha. Os que já passaram ficam no fim, apagados, com ✓.
- **Lançar**: o Resumo por produto mostra uma linha por tipo ("Breaks · 6 produtos · 9 un.") e abre ao tocar. Cada lote salvo também fica numa linha (tipo, hora e quantos itens) e abre ao tocar.
- **Dados e backup**: "Mandar para Drive ou WhatsApp" falhava sempre porque o Chrome do Android não compartilha arquivo .json. Agora o backup vai como .txt (o conteúdo é o mesmo). Se o celular recusar mesmo assim, o app salva na pasta Downloads e o selo mostra "Cópia só no celular". "Restaurar backup" aceita .json e .txt.
- **Relatar problema ou ideia**: volta para o WhatsApp. A lista do GitHub pedia conta no GitHub.
- **Tour rápido**: aparece só na primeira vez neste celular. Depois de "Apagar dados deste celular" ele não volta; para ver de novo, use Configurações › Ver tour rápido.
- **Permissões**: o site não consegue desligar uma permissão (só o Chrome). Os passos de "Como conferir" ficaram com 2 linhas. Som: "Para sons de páginas".

## v0.48

Correções pedidas pelos prints de 18/12 (segunda rodada):

- **Plantão › Editar › Pico**: grade só com horas cheias (começando às 06h). Tocar em 12 mostra "12 - 13", o mesmo formato do relatório de tempos. Tem "Sem pico" para limpar.
- **Agora**: o app não diz mais "encerrados". Depois do último pico, mostra "Último pico · 12 - 13 · Cozinha". O plantão só termina quando você abre outro.
- **Mais**: Relatórios foi para Turno. "Relatar problema ou ideia" fica só em Mais › App.
- **Configurações**: Aparência, Toque e fotos, Notificações e lembretes e Permissões abrem e fecham (começam fechadas). Atualizações numa linha com selo. Permissões saíram de Dados e backup e ganharam Downloads automáticos e Som (o Chrome não deixa o site ler essas duas, então o app ensina onde conferir). "Sobre o app" foi para Mais › App, com ícone de informação, e o texto novo (gerente de área, sem "Como instalar").
- **Aplicativo**: no Chrome, com o app já instalado, aparece "Já instalado neste celular" no lugar do botão Instalar.
- **Dados e backup**: botões dizem para onde vai a cópia: **Mandar para Drive ou WhatsApp** (fora do celular) ou **Salvar no celular** (pasta Downloads). O selo mostra "Cópia só no celular" quando a cópia não saiu do aparelho.
- **Relatar problema**: abre a lista de relatos do app no GitHub com o texto pronto; você toca em Create. A lista é pública.
- **Ordenar**: uma lista por vez, com a chave "Itens de …" ou "Categorias", em linhas mais baixas.
- **Lançar**: mesmo menu "Mostrando · Trocar" das Rotas e produtos com metade da altura.
- **Tarefas**: o botão "+ Horário" abre o relógio e o horário entra ao tocar em Definir.
- **Envios de fotos**: a caixa fica sempre em Mais › Fotos, mesmo antes do primeiro envio.
- **WhatsApp**: a opção "Legenda em mensagem separada" saiu. A legenda volta a ir junto com o primeiro lote de fotos.

## v0.50

- **Permissões**: Câmera, Notificações, Download e Som no mesmo molde (nome em cima, estado embaixo). Só Câmera e Notificações têm selo, porque só delas o app lê o estado; Download e Som dizem "Ver no Chrome".
- **Dupla checagem**: menu "Mostrando · Trocar" igual ao de Rotas e Tarefas. O destaque diz "Destaca o que vence em até 30 dias".
- **Relatórios**: o mês não fica mais em 1 a 13. Com os campos vazios, vai do dia 1 até o dia do plantão; os campos "Do dia" e "Até o dia" ficam no mesmo grid dos tempos. Campos de tempo abrem o teclado numérico.
- **Aparência** mais compacta (opções numa linha, cores só com a bolinha).
- **Notificações e lembretes**: a chave nunca cobre o texto; "Avisar no minuto" fica logo abaixo da sua chave. Testar vibração e Testar aviso ficam à direita.
- **Backup pelo Compartilhar**: no WhatsApp, segure o arquivo do backup › Compartilhar › Plano de Chão. O app mostra de quando é o backup e só junta depois de tocar em Restaurar. Não apaga nada.
- **Sobre o app**: página nova no estilo landing page, com um só botão "Abrir o app".

## v0.51

- **Menos negrito**: títulos, botões, números e a categoria escolhida continuam fortes; nomes de itens, rótulos e opções não escolhidas ficam mais leves, para o olho achar primeiro o que importa.
- **Pico**: saiu o texto "Toque de novo na hora marcada para apagar".
- **Relatório do mês**: vai até o dia anterior ao plantão (24 h fechadas). As caixas já vêm com 1 e esse dia.
- **Informações**: novo nome de Indicadores comerciais; "Salvar G.P. e G.A." numa linha só.
- **Plantão**: saiu o atalho do Check-list no Agora (o Check-list está só em teste e continua em Mais).
- **Tarefas**: ao compartilhar, a mensagem leva o nome da última tarefa marcada (e a rodada, quando tem mais de uma).
