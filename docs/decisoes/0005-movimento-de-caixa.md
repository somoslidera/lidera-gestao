# 0005 · Movimento de caixa: uma leitura só da parcela

- **Status:** Aprovada em 22/12/2026.
- **Data:** 22/12/2026
- **Quem decidiu:** Founder da Adventure, corresponsável pelo sistema, em entrevista (`/improve-codebase-architecture` seguida de `/grill-with-docs`).
- **Issue:** #532. Relacionadas: #492 e #531 (decisão 0004), #499 (a baixa registra a conta), #86 (desempenho do Fluxo).

## Contexto

Todo dinheiro que entra e sai no Flow vem de quatro lugares: as parcelas de um lançamento (`l.liquidacoes`), o lançamento à vista (sem parcelas), o lançamento espelho de uma conta avulsa paga (`fromConta`, com `caixaEm`) e a conta avulsa em aberto (`DB.fin.contasPagar` e `contasReceber`). Cada tela lê esses lugares por conta própria:

- **A mesma parcela cai em dias diferentes.** `liqDe`, que alimenta o Fluxo e o `saldoEm`, usa a data da baixa (`DB.baixas`) ou, sem ela, o vencimento. `concCandidatos`, da Conciliação, usa a baixa, depois `pagoEm`, depois o vencimento. Quando a baixa passa por `baixaAplicar`, as duas datas coincidem. A diferença aparece na parcela paga **sem registro de baixa**: lançamento criado na conciliação (`concNovoLanc`), parcela antiga e parcela preservada na edição da nota (`liqPagoDe`).
- **Cada tela vê uma metade.** O Fluxo não projeta a conta avulsa em aberto (o custo fixo ainda não pago), e o "a pagar" do Dashboard (`dashCaixa`) só vê a conta avulsa, sem as parcelas das notas.
- O sinal (receita +, despesa −) está repetido em 5 lugares. 7 laços testam `pago` direto, sem passar por `foraDoCaixa` e `pagtoPendente`. `liqDoMes`, `liqEmAberto` e `liqEntreDatas` não têm quem chame.
- `finFluxo` e `cpDados` leem estado de tela (`finDe`, `finAte`, `cpSit`, que vem do `localStorage`). Por isso as regras de dinheiro que moram neles (atrasada de antes do período, saldo inicial da véspera, acumulado) só se testam montando a tela.

## Decisão

1. **Data efetiva da parcela paga**, numa função só: baixa (`DB.baixas`) → `pagoEm` → `caixaEm` (só no espelho de conta avulsa) → vencimento. Quando a data vem só do vencimento, o movimento leva `prevista: true`, e o Fluxo avisa, como já faz com a parcela sem data.
2. **Quatro origens:** `parcela`, `avista`, `espelho` e `conta`. A conta avulsa entra **só enquanto está em aberto**. Depois de paga, quem a representa é o espelho, que segue levando a conta à DRE. Assim nada conta em dobro. Fluxo, Dashboard e Contas a Pagar e Receber leem o mesmo conjunto.
3. **Interface: três funções globais.** Leem o `DB` global, como o resto do app (decisão 0001); todo o resto entra como argumento, e nenhum estado de tela fica dentro delas.
   - `movCaixa({de, ate, situacao, origens, lanc})`: devolve `{data, prevista, venc, valor (com sinal), situacao ('paga', 'aberta' ou 'atrasada'), origem, conc, ref, lanc ou conta, idx}`. Por dentro: `foraDoCaixa`, `pagtoPendente`, a data efetiva, o sinal e a parcela sem data. `lanc` é um predicado opcional, por onde a tela passa o filtro de grupo e a busca.
   - `saldoCaixaEm(data)`: saldo realizado até a data, com o corte da decisão 0004 (devolve `null` antes do corte).
   - `fluxoCaixa({de, ate, lanc})`: as linhas do Fluxo com saldo inicial (o da véspera), acumulado, parcelas atrasadas de antes do período e parcela sem data sempre visível.
   - Na tela fica só ler os filtros, traduzir em argumentos e desenhar. `liqDe` passa a ser detalhe interno. `liqTodas`, `liqDoPeriodo`, `liqAtrasadasAntes`, `liqDoMes`, `liqEmAberto` e `liqEntreDatas` saem.
4. **O #531 entra antes.** O módulo nasce da `main` depois dele e absorve o corte do saldo inicial. `saldoEm` é trocado de uma vez, sem nome antigo repassando.
5. **Conciliação e revisão geral leem do módulo.** A Conciliação aplica por cima só as regras de casamento com o banco: o que já foi conciliado (`conc`), a venda casada em parte (o que resta), o grupo por meio de recebimento e vencimento, o grupo por nota (um boleto só) e a exclusão de `autoTaxa`. A revisão geral (`nucleo/06`) usa `movCaixa` para as despesas vencidas e passa a respeitar `foraDoCaixa` e `pagtoPendente`.
6. **Verificação em três passos.** Primeiro um golden novo (`tools/testes/golden/caixa-casos.json`) fotografa o comportamento de hoje sobre a demo mais os casos de borda: paga sem baixa com `pagoEm`, conta avulsa em aberto, espelho com `caixaEm`, parcela sem data, permuta e bonificação, `pagtoPendente` e venda casada em parte. Depois cada fatia estrutural mantém o golden igual. Por último, os itens 1 e 2 entram numa fatia própria, em que o diff do golden mostra só as linhas que mudaram de propósito, cada uma explicada no PR. Além disso: teste de contrato das três funções (`tools/testes/movimento-caixa.test.mjs`), os smokes de Fluxo, Contas a Pagar e Receber e Conciliação, e o preview em 390 px.

A entrega em cinco PRs está na #532.

## Alternativas descartadas

- **Manter o vencimento nas parcelas pagas antigas e usar `pagoEm` só nas novas:** o número de ninguém mudaria, mas ficariam duas regras de data convivendo, e o Fluxo seguiria discordando da Conciliação na tela do cliente.
- **Deixar a conta avulsa fora do módulo:** ficaria menor, mas cada tela continuaria vendo uma metade do que entra e sai.
- **Uma função só (`movCaixa`) e cada tela somando o acumulado e o saldo:** a interface fica menor, mas a regra da janela do Fluxo e do acumulado volta para quem chama, que é a fricção de hoje.
- **Implementar já com os itens 1 e 2 e regravar o golden uma vez:** mais rápido, mas o revisor não separa o que mudou de propósito do que mudou por acidente, num cálculo de dinheiro.

## Consequências

- **Números que mudam de propósito (só no PR 3, só leitura, nada é gravado no dado do cliente):** a parcela paga sem registro de baixa passa do vencimento para o dia do pagamento, no Fluxo e no saldo. A projeção do Fluxo passa a incluir o custo fixo em aberto (o saldo projetado cai, porque hoje está otimista), e o "a pagar" do Dashboard passa a incluir as parcelas das notas. O saldo realizado só muda pela data das parcelas pagas sem baixa.
- Fluxo e Conciliação dão a mesma data para a mesma parcela, por construção, e isso ganha teste.
- `finFluxo`, `cpDados` e `dashCaixa` passam a só desenhar. As regras de dinheiro ficam testáveis no `vm` dos testes, sem tela.
- Executor sugerido: agente (Claude), com revisão completa por ser cálculo de dinheiro. PRs 0, 1, 2 e 4 são estruturais. O PR 3 muda números na tela do cliente e pede homologação de uma pessoa da Lidera antes do merge.
