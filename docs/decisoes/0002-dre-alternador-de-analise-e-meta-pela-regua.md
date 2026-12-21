# 0002 · DRE: alternador de análise e meta pela Régua PLL

- **Status:** Aprovada em 21/12/2026.
- **Data:** 21/12/2026
- **Quem decidiu:** Founder da Adventure, corresponsável pelo sistema, em entrevista (`/grill-with-docs`).
- **Issue:** #488. Relacionadas: #316 (A.H.), #178 (plano de contas), #223.

## Contexto

A #488 pede um alternador na DRE com uma análise por vez (nenhuma, A.H., A.V. e Meta) e, em Meta, a diferença entre o realizado e a meta de cada categoria.

Ao ler o código, apareceram duas coisas que a issue não sabia:

- **A meta por categoria já existe.** É a **Régua de referência PLL** (Parâmetros › Metas, `DB.fin.reguaPLL`): a meta de cada **centro de custo**, em % do faturamento, com faixa mínima e máxima. O CMV usa a meta do próprio restaurante (`DB.cmvAlvo`, padrão 30%). A cor (dentro, no limite, acima, abaixo da faixa) já é calculada em `dreCentroStatus`. A régua também tem meta de lucro (`reguaLucro`).
- **A.V. já existe na DRE em lista.** A coluna "% da receita" é a análise vertical. O que falta é A.V. na **DRE em planilha** (períodos nas colunas).

## Decisão

1. **A meta é a Régua PLL**, por centro de custo e única para todos os meses. Não entra campo novo nem tela nova de Parâmetros. As subcategorias de um centro não têm meta própria.
2. **Onde fica o alternador:**
   - **Planilha:** *nenhuma · A.H. · A.V. · Meta*. Cada opção acrescenta uma subcoluna por período: a variação contra o período anterior, o % da receita do período ou a diferença para a régua.
   - **Lista:** *nenhuma · A.H. · Meta*. O "% da receita" e a referência da régua continuam fixos, porque são a leitura básica da lista. Meta acrescenta a coluna de diferença.
   - **Gráfico:** sem alternador.
   - A escolha fica gravada por aparelho (`localStorage`), numa chave **própria da DRE**. O **Fluxo de caixa continua com o botão A.H. de hoje**: a régua não tem meta para entradas e saídas de caixa.
3. **Coluna de diferença (Meta):**
   - **Centros de custo:** realizado − teto, em pontos percentuais da receita e em reais (realizado − teto × receita). Positivo quer dizer que o gasto passou da meta. A cor é a de `dreCentroStatus`, a mesma do card da DRE.
   - **Lucro líquido:** realizado − meta de lucro da régua. Positivo fica verde; negativo, vermelho.
   - **Receita bruta:** no mês, compara com a **Meta de Referência** das metas de faturamento. Em período que não é mês, mostra "—": fatiar ou somar a meta mensal é outra decisão.
   - **Subcategorias:** "—".

## Alternativas descartadas

- **Meta por subcategoria:** amarraria a #488 ao plano de contas padrão (#178), que ainda está aberto.
- **Meta por mês:** a sazonalidade já está nas metas de faturamento, e a meta de custo em % quase não varia de um mês para outro.
- **A.V. também no alternador da lista, com o "% da receita" escondido por padrão:** tira da lista uma coluna que o cliente já usa, só para as duas telas ficarem iguais.

## Consequências

- A #488 não cria dado novo na base. Ela lê o que já está gravado (régua, CMV alvo e metas de faturamento).
- Para mudar a régua, a pessoa vai a Parâmetros › Metas, como já faz hoje.
- Executor sugerido: agente (Claude). A issue passou a `ready-for-agent`.
