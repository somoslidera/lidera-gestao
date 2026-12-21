# Pesquisa de mercado: histórico e análise de compras em ERPs de food service (dez/2026)

**Objetivo:** apoiar o redesenho do "Histórico de compras" do Flow (Estoque & Compras) como uma tela centrada em perguntas, com filtros e visões, e não em planilha (issue #494). Também levanta como os sistemas modelam o insumo de cozinha × o item de compra do fornecedor (issue #496), porque a comparação de preço e de marca depende disso.

**Como foi feita (21/12/2026):**
- Leitura de central de ajuda, documentação e páginas de produto oficiais de MarketMan, Apicbase, Galley, Restaurant365 (R365), Toast xtraCHEF, Lightspeed, MarginEdge, Square, Omie, Bling, TOTVS e Saipos. Cada página foi lida pela ferramenta de busca/leitura de páginas; o que ela devolveu é resumo da página, não captura de tela.
- Não houve acesso a nenhum sistema por dentro (sem trial, sem login). Os padrões de tela vêm do que a documentação descreve, não de uso real.
- Fontes que falharam ou ficaram parciais estão na seção 8.

**Legenda de confiança:**
- **[coletado]**: lido na página oficial (ajuda, documentação ou produto do fabricante).
- **[secundário]**: fonte de terceiro, ou página oficial que não abriu e só apareceu no resultado de busca.
- **[proposta]**: síntese nossa, não é achado.

> Documentação descreve a intenção do produto, não a qualidade da tela. Antes de copiar um padrão, vale ver uma demonstração.

---

## Resumo: as conclusões principais

1. **O padrão mais repetido é uma tabela de "movimentadores de preço" ordenada por variação, com expansão por linha.** Toast xtraCHEF, MarginEdge (Price Movers), Apicbase (Price Evolution) e R365 (Item Price Change Analysis) abrem pela lista dos itens que mais mudaram, não pela lista de todas as compras. O gráfico de linha mora na linha expandida. [coletado, exceto MarginEdge: secundário]
2. **"Subiu quanto?" é sempre um comparativo de dois momentos.** Preço antes do período × preço agora (Apicbase), preço na data inicial × média do período (R365), período 1 × período 2 (xtraCHEF: semana × semana anterior, 4 × 4 semanas). Isso evita o gráfico solto sem referência. [coletado]
3. **Impacto em dinheiro acompanha o percentual.** xtraCHEF mostra "$ impact" e R365 mostra "COGS Impact" ao lado da variação %. Um item com +30% e pouca compra não deve ganhar do que subiu 5% e é o maior gasto. [coletado]
4. **"Quem é mais barato" quase nunca é uma tela de comparação lado a lado nos sistemas de restaurante.** O padrão é o item vinculado a vários itens de fornecedor com uma prioridade (Galley, R365) e relatórios de preço por local (MarginEdge). A comparação direta aparece mais no Square Order Guide ("potencial de economia" por grupo de ingrediente). Existe espaço para o Flow fazer melhor. [coletado]
5. **Gasto por fornecedor vem como rosca + tabela exportável.** Apicbase usa rosca de valor por fornecedor, barras mensais e uma tabela com o detalhe. Omie agrupa as notas por fornecedor com totais e abre as notas ao expandir. Lightspeed mostra total gasto e os 5 maiores fornecedores. [coletado]
6. **Achar a compra pela nota é uma lista de documentos com filtros por fornecedor, nota, data, categoria.** Omie tem o relatório de notas recebidas por fornecedor, com filtros de nota, data de registro, categoria e comprador. R365 liga cada linha de preço à fatura de origem. [coletado]
7. **Divergência contra o histórico existe como relatório próprio.** R365 tem "Contract Violations" (preço da nota × preço de contrato, com % e valor total) e um percentual de variância aceitável por item de fornecedor. MarketMan fala em alertas de preço e de cobrança irregular. [coletado / secundário]
8. **O modelo é consenso: um item "interno" com vários itens do fornecedor.** R365 (purchased item × vendor item), Galley (ingredient × vendor item), Omie (produto × código do fornecedor) e Saipos (insumo × fornecedores) separam os dois. A nota casa por **código do fornecedor**; o nome é só apoio. Cada embalagem diferente do mesmo fornecedor vira um registro próprio. [coletado]
9. **Casamento automático + fila de "não vinculados".** R365 tem o filtro "Unlinked Items"; Omie mostra a nota como "Pendente" até cada linha ser associada e aprende o código depois. [coletado]
10. **Quase ninguém publica "unificar duplicados" como ferramenta.** Não achei, nas fontes oficiais lidas, um assistente de mesclagem de insumos. Os sistemas evitam o problema no vínculo (vários itens de fornecedor sob um mesmo item), que é a Fase 1 do #496. [coletado (ausência nas páginas lidas) / proposta]

---

## 1. O preço subiu? Quanto?

### Como os sistemas resolvem

**Toast xtraCHEF: Price Tracker** [coletado] ([fonte](https://support.toasttab.com/en/article/xtraCHEF-Price-Tracker))
- Aparece como card no painel inicial com a mudança média de preço em % e o impacto em $. Clicar abre a tela completa.
- Filtros: local, fornecedor, categoria, alternância "itens em observação" (close watch, marcados na biblioteca de itens) e ordenação do maior aumento ao maior corte.
- Comparação de períodos por predefinições: esta semana × a anterior, e as últimas 4 semanas × as 4 anteriores.
- Linhas por item da nota, com preço mínimo, máximo, variação média de preço, quantidade total comprada e impacto em $. Cada linha tem um gráfico de linha do histórico, e uma seta expande "mais detalhes e visualização".
- A página não descreve alertas, exportação nem intervalo de datas livre.

**MarginEdge: Price Movers e alertas** [secundário: a página de ajuda deu 403 na leitura direta; o conteúdo vem de resumo de busca sobre ela] ([fonte](https://help.marginedge.com/hc/en-us/articles/217888548-What-is-a-Price-Mover))
- Price Movers sinaliza altas e quedas de preço de fornecedor e ajuda a explicar mudanças no % de custo durante a revisão do P&L.
- Agrupa por produto, não por item de fornecedor: faturas de fornecedores diferentes do mesmo produto contam juntas.
- Abre o histórico do produto a partir da lista, para achar o pedido em que o preço saltou. Exporta CSV e PDF. Não mostra variações abaixo de US$0,01 ou 0,1%.
- Alertas de preço: o usuário define um limite por ingrediente-chave e recebe aviso quando o preço passa dele ([coletado](https://www.marginedge.com/price-alerts)). A página não diz o canal de aviso.

**Apicbase: Price Evolution** [coletado] ([fonte](https://support.apicbase.com/help/price-evolution))
- Tabela acessada em Ingredientes > Mais > "Price Evolution", com período à escolha.
- O "preço antigo" é sempre o de antes do primeiro dia do período; mostra "preço novo", diferença e % de variação, junto com a embalagem e o fornecedor.
- Qualquer coluna ordena; ordenar pela variação % põe as maiores altas e quedas no topo.
- Pré-requisito explícito: os preços precisam estar atualizados no recebimento (automático quando o fornecedor é integrado).
- Gráfico de preço por embalagem: aba "Packages and Pricing" do ingrediente, ícone de gráfico ao lado de cada embalagem ([fonte](https://support.apicbase.com/help/check-the-pricing-history-of-ingredients)). A página não descreve eixos nem opções.

**Restaurant365: Item Price Change Analysis** [coletado] ([fonte](https://docs.restaurant365.com/doc/docs/item-price-change-analysis))
- Compara o preço do item na data inicial com a média do período e calcula o impacto no CMV (COGS).
- Filtros: datas, só itens-chave, categorias, "Percent Diff" (limiar de variação) e mostrar ou não compras não aprovadas.
- Colunas: item, local, unidade de compra padrão, preço na data, média do período, variação, variação %, total real, total ao preço da data, impacto no CMV e fornecedor.
- Drill-down: nome do item, depois a fatura pela aba "Transactions" ([fonte](https://docs.restaurant365.com/docs/purchased-item-record-transactions-tab.md): últimos 90 dias por padrão, com o número do item do fornecedor em cada linha, resultado de busca) [secundário].

**Lightspeed: histórico do item** [coletado] ([fonte](https://k-series-support.lightspeedhq.com/hc/en-us/articles/11207355170203-Purchase-Reports))
- A tabela de compras (padrão "últimos 30 dias") tem busca, filtros por grupo estatístico/contábil e ordenação por nome, custo ou total.
- "History" abre, para um item, um gráfico de variação do preço de custo com data e preço no hover, e embaixo a lista de recebimentos: data, fornecedor, estoque na compra, quantidade, custo unitário e total.

**MarketMan** [secundário: marketing e blog; a ajuda oficial não foi achada]
- Fala em histórico de preço por SKU, volumes de compra por fornecedor e alertas de aumentos e cobranças irregulares ([fonte](https://www.marketman.com/blog/how-to-protect-restaurant-margins-amid-rising-supplier-costs), [fonte](https://www.marketman.com/platform/restaurant-purchasing-software-and-order-management)).
- Uma busca devolveu nomes de relatórios (Price Report, Price Change Report, Irregular Prices), mas **não consegui confirmá-los em página oficial**; não usar esses nomes como fato.

### Padrões de tela que se repetem
- Card-resumo no painel (variação média e impacto) que leva à tela completa. [coletado]
- Tabela ordenada por variação, com período 1 × período 2 ou antes × depois. [coletado]
- Linha expansível com mini-gráfico de linha e, abaixo, a lista de compras do item (data, fornecedor, quantidade, preço). [coletado]
- Limiar de relevância configurável (R365 "Percent Diff", MarginEdge ignora < 0,1%). [coletado / secundário]

---

## 2. Quem vende mais barato?

[coletado, salvo indicação] Aqui os sistemas são menos diretos do que o #494 sugere.

- **Square Order Guide** é o caso mais próximo de comparação explícita: agrupa os itens por ingrediente, mostra o melhor preço, quantidades e prazos de entrega, e calcula "economia potencial" do grupo comparando o item mais barato com a média dos outros ([fonte](https://squareup.com/help/us/en/article/8573-compare-ingredient-prices-with-square-order-guide)). Alimenta-se de planilhas e portais dos fornecedores (PDF, CSV, XLSX), exige unidades de uma lista fixa e limita a 750 itens.
- **Galley**: um ingrediente pode ter vários itens de fornecedor; o primeiro da lista é o usado para custo e compra. O usuário reordena arrastando. Uma configuração da empresa faz o item recebido virar o primeiro ([fonte 1](https://support.galleysolutions.com/how-do-i-link-vendor-items-to-ingredients), [fonte 2](https://support.galleysolutions.com/update-vendor-item-priorities-from-receiving) [secundário: resultado de busca]). A coluna "Last Received" ajuda a ver qual está em uso ([fonte](https://support.galleysolutions.com/how-do-i-see-when-i-received-an-ingredient-last)).
- **MarginEdge: Product Pricing Report** compara o último preço pago por local para um produto; a diferença pode indicar contrato, fornecedor diferente, reajuste ou erro de mapeamento ([fonte](https://help.marginedge.com/hc/en-us/articles/54280634771987-Compare-Product-Pricing-Across-Locations)) [secundário: 403]. É comparação entre **lojas**, não entre fornecedores.
- **Apicbase**: o Price Evolution lista a embalagem e o fornecedor na mesma linha, então a diferença entre fornecedores aparece indiretamente ([fonte](https://support.apicbase.com/help/price-evolution)).
- **R365**: o item do fornecedor guarda preço atual, anterior e de contrato; a relação "vários fornecedores sob um item" existe, mas a documentação lida não descreve uma tela de comparação ([fonte](https://docs.restaurant365.com/docs/vendor-items-vs-purchased-items)).
- **MarketMan** afirma comparar preços entre fornecedores ([fonte](https://www.marketman.com/platform/restaurant-purchasing-software-and-order-management)) [secundário: marketing, sem descrição de tela].
- **Omie**: o relatório "Relação de Produtos por Fornecedor" lista produto, fornecedor, código do fornecedor e preço unitário da última compra, com colunas opcionais como marca, EAN e data da última compra ([fonte](https://ajuda.omie.com.br/pt-BR/articles/6843396-relatorios-compras-estoque-e-producao-relacao-de-produtos-por-fornecedor)). Serve de comparação rudimentar (uma linha por produto e fornecedor).

**Padrões:** (a) grupo por ingrediente com "melhor preço" destacado e economia potencial; (b) fornecedor prioritário por insumo; (c) tabela produto × fornecedor com último preço. Comparar preço só vale com a **mesma unidade** (preço por kg, por litro, por unidade-base). Square e Galley exigem ou tratam conversão justamente por isso. [coletado]

---

## 3. Quanto gastei e com quem?

[coletado, salvo indicação]

- **Apicbase: Supplier Dashboard** (Procurement > Suppliers): filtros de período, intervalo, unidade e fornecedor; rosca "valor entregue por fornecedor"; barras mensais comparando mês atual e anterior; valor por unidade (linha semanal); tabela "por fornecedor por unidade" exportável para Excel. Passar o mouse mostra valores; clicar na legenda oculta categoria; o usuário reorganiza os gráficos ([fonte](https://support.apicbase.com/help/how-can-i-get-insights)).
- **Lightspeed: Purchase module**: total gasto, pedidos feitos e os 5 maiores fornecedores no período; o total considera só pedidos recebidos ([fonte](https://k-series-support.lightspeedhq.com/hc/en-us/articles/11207355170203-Purchase-Reports) para a tabela; o resumo de "top 5" vem de resultado de busca [secundário]).
- **Omie: Notas recebidas por fornecedor**: começa com os totais por fornecedor; "Formatar > Expandir Todos" abre cada nota. Filtros disponíveis incluem fornecedor, nota, data de registro, categoria, comprador e tags ([fonte](https://ajuda.omie.com.br/pt-BR/articles/6847967-relatorios-compras-estoque-e-producao-notas-fiscais-e-conhecimento-de-transportes-ct-e-recebidos-por-fornecedor)).
- **R365: Purchases by Vendor** e AP Invoice Distribution: compras por data e local, com cada fatura ligada à compra ([fonte](https://docs.restaurant365.com/docs/purchasing-reports)) [secundário: resumo de busca].
- **MarginEdge: Purchase Report**: relatório de gastos (só compras); o ajustado por uso fica no Category Report ([fonte](https://help.marginedge.com/hc/en-us/articles/10180516123155)) [secundário: 403, resumo de busca].
- **Curva ABC**: aparece nos ERPs da TOTVS de varejo e hospitalidade. O manual de compras do TOTVS Supermercados (RMS) lista, por item, custo e data da última entrada, custo médio, fornecedor e percentual ABC acumulado ([fonte](https://tdn.totvs.com/display/public/LRMS/Manual+de+Compras)) [secundário: a página deu 403 na leitura direta; vem de resumo de busca]. O TDN do TOTVS RM descreve a curva como consumo do período × um preço (custo médio ou nível de preço), ordenado e classificado por percentuais configurados ([fonte](http://tdn.totvs.com/pages/viewpage.action?pageId=4813533)) [secundário: resumo de busca]. Não encontrei a página do "TOTVS Chef" nem do Consinco com análise de compras por fornecedor.
- Concentração por fornecedor não aparece como indicador pronto nas páginas lidas. A rosca (participação por fornecedor) é o equivalente visual. [proposta: calcular % acumulado e destacar fornecedor acima de um limite]

---

## 4. O que veio nessa nota?

[coletado, salvo indicação]

- **Omie, recebimento da NF-e**: a nota importada aparece no kanban de compras como "Pendente". A tela lista os itens e cada um precisa de uma decisão: cadastrar como novo, associar a produto existente (recomendado) ou ignorar. Permite vincular a pedido de compra e editar quantidade recebida, unidade, local de estoque e CFOP. A documentação **não** descreve comparação automática de preço ou quantidade com o pedido nem alerta de divergência ([fonte](https://ajuda.omie.com.br/pt-BR/articles/1419039-recebimento-da-nf-e-de-fornecedor)).
- **Omie, relatório de notas por fornecedor**: ver seção 3; é o caminho para achar a nota por número, data ou fornecedor.
- **R365: Contract Violations**: lista itens faturados fora do preço de contrato no período, com fornecedor, número do item, nota, data, quantidade, preço de contrato, preço da nota, violação por unidade e total, e %. Filtra por período, fornecedor e número da nota; tem nível "linha a linha" ou "resumo por fornecedor"; mostra ou esconde preços abaixo do contrato ([fonte](https://docs.restaurant365.com/docs/contract-violations)). Cada nota é um link para a fatura.
- **R365: item do fornecedor** guarda preço atual, anterior e "variância aceitável %" (usada na verificação do preço de contrato); o grid tem filtro de "Price Variance" que mostra itens acima da variância aceitável ([fonte](https://docs.restaurant365.com/docs/new-vendor-item-record)) [o filtro do grid vem de resumo de busca: secundário].
- **MarketMan**: recebimento digital que confere a entrega com o pedido e sinaliza quantidades divergentes ou itens faltando; alertas de faltas, substituições, créditos e irregularidades de cobrança ([fonte](https://www.marketman.com/platform/restaurant-purchasing-software-and-order-management)) [coletado como alegação de marketing].
- **Bling**: importação do XML na entrada, com conciliação dos itens da nota com produtos já cadastrados e vínculo com pedidos de compra ([fonte](https://ajuda.bling.com.br/hc/pt-br/articles/360036460513-Como-importar-o-XML-de-nota-de-entrada)) [secundário: resumo de busca; não li o corpo].

**Padrões:** busca da nota por número/fornecedor/data → detalhe com os itens → cada item mostra o preço da nota ao lado do último preço e da média, com a variação em %. A parte "divergência vs histórico" existe de forma explícita só no R365 (contra preço de **contrato**). Contra o **histórico de compras** é uma lacuna nas fontes lidas. [proposta: preencher a lacuna]

---

## 5. Panorama: fornecedores, insumos mais comprados, marcas

[coletado, salvo indicação]

- **Por valor:** rosca/barras de Apicbase por fornecedor; totais por fornecedor do Omie; top 5 fornecedores do Lightspeed (por pedidos, não por valor).
- **Por frequência:** a única referência é o "top 5 fornecedores por número de pedidos" do Lightspeed [secundário]. Nenhuma fonte lida combina valor × frequência na mesma visão.
- **Insumos mais comprados:** Lightspeed lista quantidade comprada e custo total por item no período. MarketMan descreve o "Received by Purchased Item", que traz itens recebidos por local ao longo do tempo com o preço de cada um, ordenável por categoria ou por item, e a participação de cada item no CMV ([fonte](https://www.marketman.com/blog/ultimate-guide-to-restaurant-reporting)).
- **Marcas:** o Omie traz "marca" e EAN como colunas opcionais do relatório de produtos por fornecedor. Nenhuma fonte descreve um painel por marca.
- **Benchmark externo:** o MarginEdge publica uma consulta pública de preço mediano de produtos por região, em 6 ou 12 meses, com faixa dos 50% centrais e % de variação sobre o mês anterior ([fonte](https://www.marginedge.com/product-price-graph)). Estava "em manutenção" na hora da leitura. Não se aplica ao Flow hoje (sem base agregada), mas é um bom padrão de gráfico: mediana + faixa.

---

## 6. Modelo: insumo × item de compra

### Como os sistemas modelam [coletado, salvo indicação]

| Sistema | Registro "interno" | Registro do fornecedor | Chave da nota | Conversão |
|---|---|---|---|---|
| R365 | *Purchased item* (contagem de estoque, preço geral) | *Vendor item* (um por fornecedor **e por unidade de compra**) | Número do item do fornecedor (usado nas importações de fatura EDI e de order guide) | Unidade de compra + unidade "split"; nome da embalagem é só referência |
| Galley | *Ingredient* (entra na receita) | *Vendor item* (não entra em receita) | Não detalhado nas páginas lidas | "Pack size conversion" converte a unidade de custo em unidade utilizável; "unit conversion" e densidade entre volume e peso |
| Omie | Produto | Fornecedor + código do fornecedor para o produto (obrigatórios) | Código do fornecedor na nota: associa automático | Unidade do fornecedor × unidade de controle, até 3 fatores por produto e fornecedor |
| Saipos | Ingrediente/insumo | Fornecedores do insumo, cada um com a descrição usada na nota | Descrição igual à da nota | Fator e valor de conversão (ex.: saco de 20 kg) |
| Apicbase | Ingrediente | Embalagens (*packages*) com fornecedor e preço | Não detalhado | Por embalagem |
| Bling | Produto | Campo "Código no fornecedor" no produto; importação em lote de fornecedores vinculados | XML com conciliação manual | Não detalhado |

Fontes: [R365 vendor items × purchased items](https://docs.restaurant365.com/docs/vendor-items-vs-purchased-items), [R365 vendor item](https://docs.restaurant365.com/docs/new-vendor-item-record), [Galley terminologia](https://support.galleysolutions.com/galley-terminology), [Galley vínculo](https://support.galleysolutions.com/how-do-i-link-vendor-items-to-ingredients), [Omie definir informações por fornecedor](https://ajuda.omie.com.br/pt-BR/articles/3625872-definindo-informacoes-para-compra-de-produtos-para-cada-fornecedor), [Saipos cadastro de insumos](https://intercom.help/meajuda-saipos/pt-BR/articles/17020609-cadastro-de-ingredientes-e-insumos), [Apicbase](https://support.apicbase.com/help/price-evolution), [Bling](https://ajuda.bling.com.br/hc/pt-br/articles/360036462933-Como-inserir-uma-Nota-de-Entrada-de-produtos) [secundário: resumo de busca].

### Pontos relevantes para o #496

- **Vínculo da nota ao insumo:** pelo código do fornecedor (R365, Omie) ou pela descrição da nota (Saipos). Depois da primeira associação manual, as notas seguintes casam sozinhas ("no further actions need to be taken", R365; "o Omie irá associá-lo automaticamente", Omie).
- **Vários fornecedores por insumo:** R365 e Galley sim, com vários itens de fornecedor sob o mesmo item interno. Saipos permite mais de um fornecedor por insumo, mas não repete o mesmo fornecedor duas vezes no mesmo insumo. Galley e R365 permitem **vários itens do mesmo fornecedor** (embalagens diferentes), cada um com a sua conversão.
- **EAN e marca:** o EAN e a marca aparecem como campos do produto no Omie (colunas opcionais). Nenhuma fonte lida usa o EAN como chave do vínculo da nota. [coletado (ausência)]
- **Aprendizado:** o Omie atualiza automaticamente os dados do fornecedor (unidade, fatores) quando a nota traz valores diferentes, e permite travar esse aprendizado por produto ([fonte](https://ajuda.omie.com.br/pt-BR/articles/3625872-definindo-informacoes-para-compra-de-produtos-para-cada-fornecedor)).
- **Itens sem vínculo:** o R365 cria o item do fornecedor automaticamente quando a fatura chega com um número novo, e tem filtro de "Unlinked Items" para tratar depois ([fonte 1](https://docs.restaurant365.com/docs/vendor-item-mapping), [fonte 2](https://docs.restaurant365.com/docs/missing-items) [secundário: resumo de busca]). O Omie exige decidir na entrada (novo, associar ou ignorar).
- **Unificar duplicados:** nas páginas lidas **não achei** uma ferramenta de mesclagem de insumos. A estratégia declarada é evitar a duplicata no vínculo. As perguntas em aberto do #496 (custo médio, unidades diferentes, permissão, desfazer) não têm resposta nas fontes. [proposta: tratar como decisão de produto]
- **Preço por unidade-base:** R365 mostra a "unidade de compra padrão" na análise de variação; Galley converte a unidade de custo em unidade de receita. Para comparar fornecedores é preciso trazer tudo à unidade-base do insumo. [coletado / proposta]

---

## 7. O que copiar, o que evitar e como ficaria a tela

### O que copiar [proposta]
1. **Abrir pela lista dos itens que mais mudaram**, ordenada por variação %, com coluna de impacto em R$ ao lado (xtraCHEF, R365, Apicbase).
2. **Comparar dois momentos** (preço antes do período × agora, e última compra × média), em vez de só um gráfico (Apicbase, R365).
3. **Linha expansível** com gráfico de linha do preço unitário e, abaixo, as compras daquele insumo (data, fornecedor, marca, quantidade, preço, nota) (xtraCHEF, Lightspeed).
4. **Limiar de relevância** configurável e visível, para não encher a tela com variação de centavos (R365 "Percent Diff", MarginEdge).
5. **"Itens em observação"** marcados pelo usuário (xtraCHEF close watch) com filtro e alerta.
6. **Rosca/barras por fornecedor + tabela exportável** para "com quem gastei", com clique na fatia filtrando o resto da tela (Apicbase).
7. **Agrupar por insumo** e destacar o menor preço por unidade-base com "economia potencial" (Square).
8. **Notas por fornecedor** com totais no topo e expansão para as notas (Omie), e **cada linha de preço apontando para a nota de origem** (R365).
9. **Variância aceitável por item** para marcar a nota fora do esperado (R365), aqui contra a média/última compra, já que o Flow não tem preço de contrato.
10. **Fila de "não vinculados"** com sugestão do mesmo insumo primeiro (R365, Omie).
11. Dado base limpo: o Apicbase avisa que o Price Evolution só funciona com o preço atualizado no recebimento. Aqui o preço vem da nota (#267).

### O que evitar [proposta]
1. **Abrir pela tabela de todas as linhas de compra.** É o problema atual; só Lightspeed e Omie ainda começam por listas, e o Omie ao menos agrupa por fornecedor.
2. **Gráfico sem referência** (sem período anterior, sem média). A página do Apicbase sobre o gráfico por embalagem não descreve nada além do ícone.
3. **Agrupar só por item do fornecedor**: o MarginEdge agrupa por produto justamente para juntar fornecedores; no Flow isso depende do #496.
4. **Comparar preço de unidades diferentes** (kg × caixa × un) sem converter.
5. **Percentual sem valor**: +40% em um item de R$ 3/mês não é prioridade.
6. **Exigir planilha do fornecedor** para comparar (Square exige PDF/CSV/XLSX com unidades exatas e tem limite de 750 itens). O Flow já tem as notas.
7. **Esconder a divergência da nota** atrás de relatório separado. Melhor mostrar na própria nota.
8. **Filtros demais na primeira dobra.** Deixar 3 filtros visíveis (período, fornecedor, categoria) e o resto em "mais filtros".
9. **Prometer "mais barato" sem dados suficientes.** Mostrar o nº de compras e a data da última por fornecedor; sem isso o ranking engana.
10. **Depender de um vínculo manual para cada nota.** Isso é o que gerou os duplicados do #496.

### Esboço de estrutura de tela [proposta]

```
HISTÓRICO DE COMPRAS                         [Período: últimos 30 dias ▾]  [Exportar]
Perguntas:  ( Preço subiu? ) ( Quem é mais barato? ) ( Quanto gastei? ) ( Buscar nota ) ( Panorama )
Filtros:    Fornecedor ▾   Categoria ▾   Insumo ▾   Marca ▾   [+ mais filtros]   [★ só observados]

┌─ Cards (clicáveis, aplicam o filtro) ───────────────────────────────────────┐
│ Gasto no período   │ Variação média de preço │ Itens com alta > 5% │ Notas sem vínculo │
│ R$ ..  (vs ant.)   │ +x,x%  (impacto R$ ..)  │ N                   │ N                 │
└─────────────────────────────────────────────────────────────────────────────┘

[1] PREÇO SUBIU?   (padrão ao abrir)
 Insumo          Última   Média   Var. vs média   Impacto R$   Tendência
 ▸ Cream cheese  R$ 38    R$ 33   +15%            +R$ 210      ╱‾╲_╱‾
   └ expandido: gráfico do preço por kg + compras (data | fornecedor | marca | qtd | preço | nota)
 ▸ ...
 (ordenado por impacto; limiar de relevância configurável)

[2] QUEM É MAIS BARATO?   (ao escolher um insumo)
 Insumo: Cream cheese  (preço por kg)
 Fornecedor   Marca   Último preço/kg   Média 90d   Nº compras   Última compra
 ★ F. A       X       R$ 31,50          R$ 32,10    6            12/12
   F. B       Y       R$ 34,00          R$ 33,40    2            03/11   → economia potencial: R$ ../mês

[3] QUANTO GASTEI?
 Rosca por fornecedor | barras por categoria/mês | curva ABC (A=80% do gasto)
 Tabela: fornecedor | valor | % | % acumulado | nº notas   → clique abre as notas

[4] BUSCAR NOTA   [nº da nota] [data] [valor ± ]
 Lista de notas → detalhe: itens, preço da nota × última × média, ⚠ divergência, ⚠ sem vínculo

[5] PANORAMA
 Top fornecedores por valor | por frequência | insumos mais comprados | marcas
```

---

## 8. Fontes e acesso

**Lidas na fonte oficial [coletado]**
- Toast xtraCHEF, Price Tracker: https://support.toasttab.com/en/article/xtraCHEF-Price-Tracker
- MarginEdge, alertas de preço: https://www.marginedge.com/price-alerts
- MarginEdge, gráfico de preço do produto (benchmark público): https://www.marginedge.com/product-price-graph
- Apicbase, Price Evolution: https://support.apicbase.com/help/price-evolution
- Apicbase, histórico de preço do ingrediente: https://support.apicbase.com/help/check-the-pricing-history-of-ingredients
- Apicbase, Supplier Dashboard: https://support.apicbase.com/help/how-can-i-get-insights
- R365, item do fornecedor × item comprado: https://docs.restaurant365.com/docs/vendor-items-vs-purchased-items
- R365, mapeamento de itens do fornecedor: https://docs.restaurant365.com/docs/vendor-item-mapping
- R365, registro de item do fornecedor: https://docs.restaurant365.com/docs/new-vendor-item-record
- R365, Item Price Change Analysis: https://docs.restaurant365.com/doc/docs/item-price-change-analysis
- R365, Contract Violations: https://docs.restaurant365.com/docs/contract-violations
- Galley, vínculo de itens do fornecedor: https://support.galleysolutions.com/how-do-i-link-vendor-items-to-ingredients
- Galley, terminologia: https://support.galleysolutions.com/galley-terminology
- Galley, último recebimento: https://support.galleysolutions.com/how-do-i-see-when-i-received-an-ingredient-last
- Square, Order Guide: https://squareup.com/help/us/en/article/8573-compare-ingredient-prices-with-square-order-guide
- Lightspeed K-Series, relatórios de compras: https://k-series-support.lightspeedhq.com/hc/en-us/articles/11207355170203-Purchase-Reports
- MarketMan, página de compras (marketing): https://www.marketman.com/platform/restaurant-purchasing-software-and-order-management
- MarketMan, blog de margens (marketing): https://www.marketman.com/blog/how-to-protect-restaurant-margins-amid-rising-supplier-costs
- MarketMan, blog de relatórios: https://www.marketman.com/blog/ultimate-guide-to-restaurant-reporting
- Omie, definir informações por fornecedor: https://ajuda.omie.com.br/pt-BR/articles/3625872-definindo-informacoes-para-compra-de-produtos-para-cada-fornecedor
- Omie, notas recebidas por fornecedor: https://ajuda.omie.com.br/pt-BR/articles/6847967-relatorios-compras-estoque-e-producao-notas-fiscais-e-conhecimento-de-transportes-ct-e-recebidos-por-fornecedor
- Omie, relação de produtos por fornecedor: https://ajuda.omie.com.br/pt-BR/articles/6843396-relatorios-compras-estoque-e-producao-relacao-de-produtos-por-fornecedor
- Omie, recebimento da NF-e: https://ajuda.omie.com.br/pt-BR/articles/1419039-recebimento-da-nf-e-de-fornecedor
- Saipos, cadastro de ingredientes e insumos: https://intercom.help/meajuda-saipos/pt-BR/articles/17020609-cadastro-de-ingredientes-e-insumos

**Só por resumo de busca, página não aberta ou bloqueada [secundário]**
- MarginEdge, Price Movers (403): https://help.marginedge.com/hc/en-us/articles/217888548-What-is-a-Price-Mover
- MarginEdge, Product Pricing Report (403): https://help.marginedge.com/hc/en-us/articles/54280634771987-Compare-Product-Pricing-Across-Locations
- MarginEdge, Purchase Report: https://help.marginedge.com/hc/en-us/articles/10180516123155
- R365, relatórios de compras: https://docs.restaurant365.com/docs/purchasing-reports
- R365, aba de transações do item: https://docs.restaurant365.com/docs/purchased-item-record-transactions-tab.md
- R365, itens ausentes: https://docs.restaurant365.com/docs/missing-items
- Galley, prioridade por recebimento: https://support.galleysolutions.com/update-vendor-item-priorities-from-receiving
- Lightspeed, resumo do módulo de compras e Insights: https://o-series-support.lightspeedhq.com/hc/en-us/articles/31329427704731-Optimise-your-purchasing-with-Lightspeed-Insights
- Bling, nota de entrada e importação de XML (403 na leitura): https://ajuda.bling.com.br/hc/pt-br/articles/360036462933-Como-inserir-uma-Nota-de-Entrada-de-produtos e https://ajuda.bling.com.br/hc/pt-br/articles/360036460513-Como-importar-o-XML-de-nota-de-entrada
- TOTVS, manual de compras RMS (403): https://tdn.totvs.com/display/public/LRMS/Manual+de+Compras
- TOTVS, curva ABC no RM: http://tdn.totvs.com/pages/viewpage.action?pageId=4813533
- TOTVS Hospitalidade, curva ABC das compras (403): http://tdn.totvs.com/display/CMNET/3)+Curva+ABC+das+Compras

**Sem cobertura**
- **TOTVS Chef**: nenhuma página oficial achada. Consinco: só a análise ABC de estoque, nada de compras por fornecedor.
- **MarketMan**: a central de ajuda oficial não apareceu nas buscas; só marketing e blog. Os nomes de relatórios (Price Report, Price Change Report, Irregular Prices) vieram de resultado de busca e não foram confirmados.
- **Apicbase**: não achei descrição dos eixos do gráfico por embalagem, nem filtros e exportação do Price Evolution.
- **Bling**: sem página oficial achada sobre histórico de preço de compra. Só importação do XML e campo de código no fornecedor.
- **Saipos**: só o cadastro de insumos; o fluxo de entrada de nota por XML não foi aberto.
- **Galley**: sem tela de histórico de preço ou de compras por fornecedor nas páginas lidas.
- **Toast** (fora do xtraCHEF) e **Lightspeed Restaurant (L-Series)**: não cobertos.
