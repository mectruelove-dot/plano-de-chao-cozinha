# Plano de Chão — beta local funcional v10.1

Beta mobile-first em português brasileiro para organizar plantões de cozinha. Não exige conta e salva os dados no navegador do aparelho.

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
