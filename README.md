# Plano de Chão — Cozinha

PWA local e mobile-first para organizar registros pessoais de plantão. Não usa login, backend, banco remoto ou envio automático.

## Escopo desta primeira versão

- Criar plantões Diurno ou Noturno por data; um registro novo não substitui os anteriores.
- Anotar horário/faixa do pico, clientes projetados e produtos/sanduíches consultados no relatório impresso da semana -1.
- Conferir itens iniciais editáveis das rotas Cozinha e Geral; adicionar, editar, remover e reordenar.
- Registrar tarefas/Missões editáveis, ambientação de pães e conferência do sistema de cubas.
- Anotar desperdício somente por produto e quantidade.
- Exportar/importar backup JSON pelo Histórico.
- Selecionar fotos e abrir o compartilhamento manual do celular quando o navegador suportar. Escolha WhatsApp e o grupo manualmente.

O chart continua na folha A4 com caneta. Tempos, relatório de copiar/colar, breaks e envio automático não fazem parte desta etapa. A lista inicial de rota veio das anotações do usuário e não é uma ordem ou padrão oficial validado. Os itens detalhados dos checklists em PDF ainda precisam ser confirmados antes de cadastrá-los.

## Dados e privacidade

Os registros ficam no IndexedDB do navegador deste aparelho. Sem backend, o Moto G34 e o iPhone têm históricos separados; transfira dados exportando e importando o backup. A importação atualiza registros com o mesmo ID e mantém registros locais que não existam no arquivo. O backup contém plantões, projeções, configuração de rotas/tarefas e desperdícios. As fotos selecionadas para compartilhar ficam somente em memória enquanto a tela permanece aberta e não entram no backup; use o grupo “ROTA” do WhatsApp para conservar as evidências enviadas.

Faça backups periódicos. Apagar os dados do navegador ou desinstalar/limpar o perfil pode remover o histórico local.

## Instalação e teste

O PWA está preparado para cache offline após a primeira abertura em contexto seguro (HTTPS ou `localhost`). Abrir o arquivo diretamente (`file://`) não ativa service worker. Acessar por IP local da rede Wi‑Fi em HTTP também não garante instalação/offline. A hospedagem não foi escolhida nem publicada; antes disso, conferir custo e compatibilidade. Em Safari no iPhone, use o menu Compartilhar > Adicionar à Tela de Início; em Chrome no Android, use “Instalar app” ou “Adicionar à tela inicial”, quando disponível.

A captura de câmera e o compartilhamento de várias fotos dependem do navegador e serão validados nos aparelhos Moto G34 5G e iPhone 11. Se o compartilhamento de arquivos não estiver disponível, o app baixa as imagens para anexação manual.
