# 0003 · Relatório impresso: PDF gerado no aparelho, a partir dos dados

- **Status:** Aprovada em 21/12/2026.
- **Data:** 21/12/2026
- **Quem decidiu:** Founder da Adventure, corresponsável pelo sistema, em entrevista (`/grill-with-docs`).
- **Issue:** #489. Relacionadas: #485 (folha sem logo), #229 e #375 (sanfona padrão).

## Contexto

A #489 pede a DRE de 12 meses em PDF para levar à reunião com o cliente, e o "expandir/recolher tudo" nas tabelas com grupos.

Hoje toda folha impressa do Flow é a impressão do navegador (`window.print()` em 15 lugares, com folhas `print-only` e `@page`). Esse caminho é a origem dos problemas de design da impressão:

- **O resultado muda com o navegador e com o aparelho.** O Safari do iPhone ignora parte do `@page`, muda a escala por conta própria e corta colunas. A maioria dos clientes usa o Flow pelo celular.
- **Cabeçalho e rodapé do navegador** (endereço, data, "1/2") aparecem se a pessoa não desmarcar a opção.
- **Não há controle da quebra de página:** grupo numa página e filhos na outra, e o cabeçalho da tabela não se repete.
- **Não há largura garantida:** um nome longo empurra a tabela para fora da folha.

## Decisão

1. **Relatório impresso novo é um PDF gerado no aparelho, com jsPDF + jspdf-autotable**, a partir dos **dados** (`dreDe`/`dreCentros`) e não do HTML da tela.
   - O layout é desenhado em milímetros (A4, margem, fonte, largura das colunas). O arquivo sai igual no iPhone, no Android e no computador.
   - O cabeçalho da tabela se repete em toda página e a linha de grupo não fica órfã. No topo vão o nome do restaurante (sem logo, #485) e o período (ex.: "DRE · jan a dez/2026").
   - **Sem rodapé**, como em toda folha do Flow (CLAUDE.md, Impressão): sem data de emissão, sem marca e sem usuário. O número da página vai **no cabeçalho, discreto, à direita** ("2/3") e só aparece quando o relatório tem mais de uma página.
   - A biblioteca é carregada do CDN **só quando a pessoa toca em "Baixar PDF"**, com versão fixa e hash de integridade (SRI). Não pesa na abertura do app. As fontes padrão do PDF já cobrem os acentos do português.
   - A geração fica num **módulo único**, `src/js/nucleo/relatorio-pdf.js` (cabeçalho, rodapé, estilos e `tabelaPDF(colunas, linhas)`), para os próximos relatórios não repetirem código.
2. **A DRE de 12 meses é o primeiro relatório:**
   - Botão "Baixar PDF (12 meses)" na DRE em planilha, só na visão por mês.
   - A4 paisagem, os **12 meses que terminam no mês escolhido**, a coluna **Total** e uma coluna final de **% da receita do total**. Sem A.H. nem Meta, porque não cabem com letra legível. A letra fica em 8 pt.
   - As linhas saem **como estão na tela**: o que estiver recolhido sai recolhido. Na tela, a planilha continua com 6 meses.
3. **As outras 15 folhas continuam como estão.** Elas migram uma por uma, quando houver motivo (issue própria).
4. **Expandir tudo / Recolher tudo entra agora, sem esperar a #375:** um ajudante pequeno em `src/js/nucleo/`, o botão duplo que recebe o estado de grupos da tela, usado na DRE (lista e planilha) e no Fluxo de caixa em planilha. A #375 adota esse ajudante quando for feita. As outras listas agrupadas (#229) ficam fora da #489. O estado aberto/fechado continua por tela, sem gravar na base.

## Alternativas descartadas

- **Impressão do navegador com uma folha `print-only`:** é o caminho de hoje, e os problemas listados acima vêm dele.
- **Gerar no servidor com Chrome sem tela:** é o resultado mais fiel, mas a Edge Function não roda Chrome. Seria um serviço novo, com custo e manutenção.
- **"Foto" da tela (html2canvas, html2pdf):** o texto fica borrado e não pode ser selecionado, e a tabela é cortada no meio da linha.
- **pdfmake:** faz o mesmo que o jsPDF, com cerca de 1 MB por causa das fontes embutidas.

## Consequências

- Entra a primeira biblioteca externa de relatório no Flow, carregada só quando alguém pede o PDF. A versão fixa e o SRI precisam ser atualizados juntos.
- Relatório impresso novo passa a ser feito por este módulo, e não por folha `print-only`. A seção Impressão do CLAUDE.md e a lista de bibliotecas por CDN registram isso.
- Executor sugerido: agente (Claude). A issue passou a `ready-for-agent`.
