# 0004 · Saldo inicial com data, por conta bancária

- **Status:** Aprovada em 21/12/2026.
- **Data:** 21/12/2026
- **Quem decidiu:** Founder da Adventure, corresponsável pelo sistema, em entrevista (`/grill-with-docs`).
- **Issue:** #492. Relacionada: #428 (corte em lote da conciliação).

## Contexto

Hoje `saldoEm(data)` soma o saldo de todas as contas (`DB.fin.contasBancarias[].saldo`, sem data) com **todo** movimento pago até aquela data, desde o primeiro lançamento. Movimentos anteriores ao começo real do uso entram no acumulado, e o Fluxo de caixa fica distorcido.

Uma restrição pesa na decisão: **a baixa não guarda de qual conta bancária o dinheiro saiu.** A parcela paga tem `pagoEm` e `pagoForma`, mas não tem a conta. Por isso o Flow não consegue separar os movimentos de cada conta.

## Decisão

1. **A data fica em cada conta:** "Saldo em dd/mm/aaaa" ao lado do valor, em Parâmetros › Contas bancárias. É assim que acontece no banco: cada conta tem o seu extrato, e as datas podem ser diferentes. A conciliação e o corte da #428 também são por conta.
2. **Como o Fluxo calcula enquanto a baixa não registrar a conta:**
   - O caixa começa na **data mais recente entre as contas**. Saldo em D = soma dos saldos iniciais + baixas com data **depois** dessa data, até D. Uma baixa com data igual ou anterior já está dentro do saldo do banco e não soma de novo.
   - Antes dessa data, o acumulado aparece como "—", com a nota "o saldo das contas só fecha a partir de dd/mm".
   - Se as contas tiverem datas diferentes, Parâmetros avisa: "as contas têm datas diferentes; o Fluxo conta a partir de dd/mm (a mais recente). Para começar antes, informe todas na mesma data."
3. **Conta já existente sem data:** a data fica **vazia** (nada de valor inferido em produção). Parâmetros pede a data. **Enquanto alguma conta estiver sem data, o Fluxo segue a regra de hoje** (soma tudo, sem corte), com o aviso fixo "Saldo inicial sem data: o acumulado pode incluir movimentos que já estão no saldo do banco", com a ação "Informar data". A regra nova vale quando **todas** as contas tiverem data. O número de ninguém muda sem o cliente agir, e uma aba antiga aberta ignora o campo novo, que é opcional.
4. **A #492 não depende da #428.** A #428 ganha um passo: ao confirmar o corte, a tela pede o saldo da conta na data do corte (digitado pelo cliente, ou o saldo que o próprio extrato informa) e grava esse valor como o saldo inicial da conta, com aquela data. Se a conta já tiver saldo com outra data, mostra os dois e pergunta qual fica.

## Alternativas descartadas

- **Uma data só para o restaurante:** a conta fica mais simples, mas não é assim que os extratos chegam, e o modelo não acompanha a baixa por conta quando ela vier.
- **Aplicar o corte por conta já agora:** sem saber de qual conta saiu cada baixa, uma baixa entre duas datas é contada a mais ou a menos. Daria um saldo que parece preciso e está errado.
- **Preencher a data das contas antigas com a do primeiro lançamento:** é valor inferido gravado em dado de cliente.

## Consequências

- Campo novo e opcional em cada conta (`data` do saldo). Não precisa migrar dados.
- Quando a baixa passar a registrar a conta (issue própria, ainda não aberta), o saldo por conta fica exato sem mudar este modelo.
- Executor sugerido: agente (Claude). A issue passou a `ready-for-agent`. O passo novo da #428 fica como comentário nela, que continua `hitl`.
