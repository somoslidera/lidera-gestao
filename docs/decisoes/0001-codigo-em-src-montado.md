# 0001 · Código do Flow em `src/`, com o `index.html` montado

- **Status:** Aprovada em 03/12/2026 pelo Founder da Adventure, corresponsável pelo sistema (D3). Dia do corte: previsto até 09/12/2026; feito em 14/12/2026 (PR #380), quando a fila de PRs no `index.html` caiu para um.
- **Data:** 03/12/2026
- **Quem decidiu:** Founder da Adventure, em entrevista (`/grill-with-docs`). Registro interno: D26 no `lidera-interno`.
- **EPIC:** #167, entrega 2 (esta é a conversa de decisão que ela pedia).

## Contexto

O Flow inteiro está num arquivo só: `index.html`, com cerca de 17,1 mil linhas e 2,36 MB (HTML, ~2,5 mil linhas de CSS e ~14,5 mil linhas de JS, com ~2,2 mil funções). Algumas linhas passam de 85 mil caracteres (`CARGO_DEFAULTS`, `POP_DEFAULTS`).

Quem programa no Flow programa com assistente de IA. Um arquivo desse tamanho não cabe no contexto do assistente, e um `grep` que acerta uma linha de dados joga dezenas de milhares de caracteres no contexto. Além disso, Lidera e Adventure editam o mesmo arquivo, e todo PR disputa as mesmas linhas.

Merge na `main` é deploy em produção. Uma aba aberta com código antigo continua gravando no mesmo banco.

## Prioridades (nesta ordem)

1. O código precisa ser fácil de ler e navegar por IA.
2. Nenhuma etapa pode arriscar a produção.
3. Desempenho fica por último: hoje o app está rápido.

## Decisão

**Etapa 1: divisão mecânica, com prova byte a byte.**

- O código passa a morar em `src/`, cortado nos banners de seção que já existem (`/* ===== DASHBOARD ===== */` etc.). Nenhuma linha de lógica muda.
- O JS continua em escopo global: sem módulos, sem framework, sem bundler.
- `tools/montar.py` junta as partes na ordem de `src/index.parts` e gera o `index.html`.
- **Prova:** o `index.html` montado é idêntico, byte a byte, ao `index.html` de produção antes da divisão. Se for idêntico, o que vai ao ar não mudou.
- O `index.html` montado **continua commitado** na `main`, e o workflow "Publicar site" não muda. Só uma coisa muda por vez.
- Uma checagem no PR falha se o `index.html` não bater com o que o `src/` monta. Quem editar o `index.html` direto fica com o check vermelho.

Organização pelas áreas do menu, que são os módulos do produto (taxonomia da EPIC #167):

```
src/
  index.parts        ordem da montagem (fonte da verdade)
  head.html          <head> e CDNs
  css/               cortado nos blocos existentes (base, celular, impressão, tema…)
  body.html          menu lateral e esqueleto
  js/
    nucleo/          o que todos usam: salvar e mesclar (save, cloudCommit, merge3),
                     normData, motor de cálculo, rotas, menu, permissões, formatação e escape
    inicio/          dashboard
    financeiro/      lançamentos, contas, boletos, fluxo, folha
    compras-estoque/ produtos e insumos, compras, estoque
    cardapio-producao/ fichas, ficha modular, engenharia de menu, buffet, produção
    relatorios/      DRE, DFC, DRE global
    equipe/          cargos, checklists, POPs
    consultoria/     painel Lidera, gestão de projetos, formação
    addons/          NF-e Sefaz, leitura por IA, integrações
    configuracoes/   parâmetros, aparência, usuários
  dados/             CARGO_DEFAULTS, POP_DEFAULTS e outros textos fixos
MAPA.md              gerado: função → arquivo:linha
```

Quando uma seção serve a dois módulos, ela fica no módulo da tela que a chama primeiro, e o `MAPA.md` resolve a busca. Mover uma seção de pasta depois é barato: o check byte a byte continua valendo.

- Cada arquivo tem no máximo ~1.000 linhas, sempre cortado num banner, nunca no meio de uma seção.
- O `MAPA.md` é gerado pelo `montar.py`. (Atualização 15/12/2026: saiu do git, como o `index.html`, porque todo PR conflitava nele e cada merge exigia atualizar a branch e rodar o CI de novo.) O assistente lê o mapa e abre só o trecho que precisa.
- `src/dados/` fica fora da busca do assistente, a não ser quando a tarefa é nos textos.

**Etapa 1b: o `index.html` sai do repo (#203).** Logo depois da etapa 1, sem esperar uma a duas semanas (revisto em 14/12): enquanto o `index.html` montado é commitado, todo PR leva o arquivo regenerado e conflita nele, e o ganho do corte (PRs em módulos diferentes sem conflito) não aparece. Num PR pequeno: o workflow "Publicar site" roda `python3 tools/montar.py` antes de separar os arquivos, e o `index.html` deixa de ser commitado. Rollback: reverter esse PR.

**Etapa 1.5: testes de caracterização, antes de qualquer refatoração.**

- Rodam em `node:test`, sem dependência nova, carregando os arquivos de `src/js/nucleo/` num `vm` do Node com um DOM mínimo.
- Cobrem: `merge3`, `normData`, `dbDaOrg` (perda ou duplicação de dados), `dreLanc`, `liqDe` (dinheiro), `fmtBRL`, `parseNumBR` (formato).
- A entrada é o restaurante fictício do `preview_mock.js`. A saída de hoje fica gravada como esperada ("golden"): trava o comportamento atual, mesmo os bugs.
- Rodam no mesmo check do PR que os smokes.
- A partir daí, PR que mexe em `nucleo/` ou `financeiro/` precisa desses testes verdes.

**Etapa 2: módulos e bundler (Vite), só depois da 1.5, e área por área.** A saída deixa de ser idêntica, então a rede passa a ser os testes de caracterização mais os smokes. Entra quando o desempenho virar prioridade ou quando os módulos forem necessários para seguir.

## Execução da etapa 1

- **Janela de congelamento combinada com a Lidera:** antes, os PRs abertos entram em produção ou ficam parados. Durante a janela (cerca de 2 horas), ninguém abre PR. Depois, cada branch que sobrou é refeita sobre o `src/`.
- No mesmo PR, o `CLAUDE.md` passa a dizer "edite em `src/`, nunca no `index.html`". O assistente dos dois lados lê o `CLAUDE.md`, então a regra chega a todo mundo.
- A divisão não usa a pista rápida `homolog`: vai por PR próprio, com a prova byte a byte no check.

## Hospedagem (sem mudança)

Produção continua no GitHub Pages e o preview no Cloudflare Pages (plano grátis). O plano Hobby da Vercel proíbe uso comercial, então não serve para o Flow. A escolha de um plano pago fica para quando houver receita.

## Consequências

- Mais fácil: o assistente acha e lê só o trecho certo; dois PRs em áreas diferentes deixam de disputar as mesmas linhas; dá para testar a lógica de dinheiro fora do navegador.
- Mais difícil: quem programa precisa rodar `tools/montar.py` antes de testar (o `preview_build.py` passa a chamar o montar). Branch aberta antes da divisão precisa ser refeita.
- Sem efeito: o app no ar, o banco e o formato dos dados.
