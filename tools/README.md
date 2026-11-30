# tools/: rodar e testar o Flow sem tocar no banco

O Flow não tem homologação: o `index.html` do repo fala com o banco de **produção**. Estas ferramentas montam uma cópia **sem banco**, para testar mudanças e gerar o preview de cada PR.

| Arquivo | Para quê |
|---|---|
| `smoke/req-margem.mjs` | Teste da margem % sobre a "Média do dia da semana" na requisição: média × 1,2 com +20%, trocar 20% → 40% não acumula, a barra de 0 a 100% recalcula da média, prato digitado à mão fica fora e "Repetir a última" não leva margem, em 1280 e 390 px. `node req-margem.mjs` depois do `preview_build.py`. |
| `preview_build.py` | Monta `_site/`: tira a URL do Supabase (o app roda no "modo local", só no navegador), força a demonstração no PDV, põe a faixa "PREVIEW · sem banco" e carrega um restaurante de demonstração na primeira visita. Se sobrar qualquer menção ao banco de produção, **o build falha**. |
| `preview_mock.js` | **Restaurante fictício completo** do preview. O `preview_build.py` injeta só no `_site/`; na primeira visita ele completa a demo de sempre (`buildDemoDados(DEMO_SPECS[0])`, que não muda) com cerca de 3 meses de histórico, gravando pelos caminhos oficiais do app. Tudo é determinístico: datas relativas a hoje e semente fixa. Veja "Dados fictícios do preview" abaixo. |
| `smoke/mock.mjs` | Teste do restaurante fictício: abre o preview padrão e confere que nenhuma tela principal (Dashboard, Financeiro e abas, DRE, Estoque e todas as abas, Fichas, Folha, Buffet, Desperdícios, Checklists) mostra estado vazio ou só zeros, sem erro de JS, sem chamada ao banco, sem rolagem lateral em 390 px e com os saldos do estoque iguais ao livro; `?demo=base` e `?vazio=1` continuam valendo. 1280 e 390 px. `node mock.mjs` depois do `preview_build.py`. |
| `preview_simulacao.js` | Painel **Simular** do preview (veja abaixo). O `preview_build.py` injeta só no `_site/`; o `index.html` do repo não ganha nada. |
| `smoke/sino.mjs` | Teste do sininho e da página de notificações: o popup mostra só as não lidas, com o ícone da área (requisição = prancheta); a chave (ligada = lida) faz a notificação deslizar para fora sem abrir nem fechar a lista; arrastar para o lado (toque) faz o mesmo; "marcar todas como lidas" esvazia o popup; "Ver todas" abre `#/notificacoes` com separador por dia, os dois botões (marcar todas lidas e não lidas), o filtro "Não lidas" (a marcada desliza para fora) e a busca sem acento; sem rolagem lateral e sem erro de JS, em 1280 e 390 px. `node sino.mjs` depois do `preview_build.py`. |
| `smoke/acesso.mjs` | Teste da regra de quem entra como o quê no login (`acessoLogin`): administrador gravado, membro da Equipe, login que não está em nenhum dos dois, conta sem administrador (com a Equipe vazia ou não), dono de várias unidades e e-mail com maiúsculas e espaços. `node acesso.mjs` depois do `preview_build.py`. |
| `smoke/simulacao.mjs` | Teste do painel Simular: o painel existe no `_site/` e não no `index.html` do repo; Chefe de setor com 1 setor esconde as outras áreas e a Posição mostra só o setor; voltar a dono restaura tudo. 1280 e 390 px. `node simulacao.mjs` depois do `preview_build.py`. |
| `serve.py` | Serve o `_site/` em `http://localhost:4179`. Com `--producao`, serve o repo como está (cuidado: banco de produção). |
| `smoke/compra-status.mjs` | Teste do "Comprado / aguardando chegada": marcar na Lista de Compras, aviso na Lista, Posição (coluna "Compra" logo depois de Crítico, com data e quem) e Requisição, "Itens a comprar" sem os comprados, nota ou entrada que limpa a marca, o "×" e quem não tem a permissão, em 1280 e 390 px. `node compra-status.mjs` depois do `preview_build.py`. |
| `smoke/` | Teste com Playwright: abre Flow e PDV do `_site/`, confere que nenhuma requisição vai ao Supabase e tira prints em 1280 px e 390 px (regra D9). |
| `smoke/subprodutos.mjs` | Teste de "Subprodutos em lote" (Fichas Técnicas → Mais): nasce tudo marcado, desmarcar e aplicar com confirmação, aviso de mudança fora do filtro, cancelar não muda nada, gerente não vê. É recurso por cliente: desligado, ninguém vê; só a Lidera vê o interruptor em Configurações → Conta. `node subprodutos.mjs` depois do `preview_build.py`. |
| `smoke/escuro-calendario.mjs` | Teste do tema escuro nos campos de mês: ícone do calendário claro (`color-scheme: dark`) e "novembro de 2026" inteiro, no Dashboard, Financeiro e DRE, em 1280 e 390 px, sem rolagem lateral. `node escuro-calendario.mjs` depois do `preview_build.py`. |
| `smoke/kpi.mjs` | Teste dos cartões de KPI: valor longo (milhões, com centavos) não pode ficar cortado no Dashboard nem na Posição do estoque, em 1024, 1280 e 390 px, e em 1024 e 1280 com o menu lateral escondido (a fonte reduz só o que não cabe; cartão estreito põe o ícone em cima), no tema atual e em cada tema opcional, claro e escuro. `node kpi.mjs` depois do `preview_build.py`. |
| `smoke/tema.mjs` | Teste do tema visual opcional (Configurações → Aparência, protótipo da issue #45): desligado (padrão), o Flow fica idêntico à `main`, menos a fonte dos números (KPI e dado saem da serifa para o token `--font-num`; fora desses elementos tudo bate, e a comparação é repetida uma vez se a fonte da internet ainda não tinha assentado) (estilos computados de todos os elementos e o print do Dashboard, Posição e Contagem física, 1280 e 390 px, claro e escuro, comparados com um `_site` montado do merge-base); cada direção ligada (Noite de gala, Linho, Marinho moderno), nas mesmas telas e na janela de Nova contagem: sem rolagem lateral, sem erro de JS, número do KPI na fonte nova com algarismos tabulares e sem corte, contraste mínimo do texto (4,5:1; 3:1 no texto grande) medido nos pixels do print; o seletor liga, troca, desliga e lembra a escolha após recarregar. Fonte dos números: nas 4 aparências (atual e as 3 direções), em 13 telas (Dashboard, Financeiro, DRE, Fluxo, Custos fixos, Posição, Lista de compras, CMV, Folha, Engenharia, Desperdícios, Buffet, Fichas), todo KPI e número de tabela usa a fonte do token, nenhum texto que é só número sai em serifa e nenhum número vaza da caixa. Prints em `prints/tema-*.png`. Precisa de internet para as fontes do Google (sem ela, avisa e mede com a fonte reserva). `node tema.mjs` depois do `preview_build.py`. |
| `smoke/tema-lado.mjs` | Prints lado a lado (claro \| escuro) de uma direção do tema opcional, para o PR: Dashboard, Posição, Contagem física e a janela de Nova contagem, em 1280 e 390 px, em `prints/lado-<tema>-<tela>-<largura>.png`. Também falha se, em 390 px, algum botão, campo ou filtro dessas telas tiver menos de 44 px de altura. `node tema-lado.mjs [gala\|linho\|marinho]` depois do `preview_build.py`. |
| `smoke/posicao.mjs` | Teste da aba Estoque → Posição: seletor "Colunas: Essencial / Completa" (Essencial padrão sem Categoria, Subcategoria, Fornecedor e colunas de custo; Completa com tudo; escolha lembrada por usuário após recarregar; ordenar, buscar e imprimir nas duas), colunas "Última compra" e "Em pacotes", filtro de unidade e os filtros Conferir embalagem, Preço subiu e Total em kg (chips na faixa de status), em 1280 e 390 px. `node posicao.mjs` depois do `preview_build.py`. |
| `smoke/posicao-topo.mjs` | Teste do topo da Posição (#48): três faixas na ordem KPIs de valor → status com os chips Conferir embalagem, Preço subiu e Total em kg (`#estPosStatus`) → uma barra de filtros só com "Colunas" na mesma linha (`#estPosBar`). Em 1440 e 1280 px nenhuma linha de faixa ocupa menos da metade da largura; os chips filtram e limpam; sem `podeVerValores()` não há Preço subiu nem valor em reais no topo; 390 px na mesma ordem e sem rolagem lateral. `node posicao-topo.mjs` depois do `preview_build.py`. |
| `smoke/contagem-aviso.mjs` | Teste do aviso de itens não contados na contagem física: com 3 de 10 em branco aparece o modal do Flow com a lista (por categoria, com o saldo de livro; item com livro 0 não entra), "Voltar e contar" não salva e foca o 1º em branco, "Salvar sem eles" salva 7 sem mexer no saldo dos 3, "Zerar" pede a 2ª confirmação com a perda (só dos saldos positivos; saldo negativo aparece à parte, como ganho), "Cancelar" volta ao aviso e "Zerar e salvar" salva 10 com os 3 em 0; o Tab fica preso no aviso; a lista de contagens mostra "7 contados · 3 zerados" (ou "3 fora (mantidos)"); porcionado aparece em porções no aviso e no detalhe; a contagem guarda quem ficou de fora (mantido/zerado) e o detalhe mostra; na contagem por setor só entra o que o setor mostra. 1280 e 390 px. `node contagem-aviso.mjs` depois do `preview_build.py`. |
| `smoke/rotas.mjs` | Teste do endereço por tela (`#/estoque/contar`, `#/financeiro/dre`…): menu e abas mudam o endereço, voltar/avançar voltam à tela e à aba certas, voltar com modal (ou confirmação) aberto fecha só o modal, recarregar abre a tela do endereço, endereço inválido cai na tela padrão, `?parâmetro` fica, membro (`flowSim`) com endereço de área proibida cai na área liberada com o endereço corrigido e voltar antes do início sai do app, em 1280 e 390 px. `node rotas.mjs` depois do `preview_build.py`. |
| `smoke/rotas-setas.mjs` | Teste das setas ‹ › e do caminho clicável no topo: no Dashboard não há caminho e as setas ficam inativas; trocar de tela e de aba mostra Início › Área › Aba (no celular, Início › Aba); ‹ volta, › avança e ‹ fica inativo na 1ª tela sem sair do app; clicar em Início ou na área abre a tela. 1280 e 390 px, sem rolagem lateral. `node rotas-setas.mjs` depois do `preview_build.py`. |
| `smoke/folha-atalho.mjs` | Teste do acesso à Folha a partir do Financeiro: no menu, a Folha é subpágina do Financeiro (não é item solto no grupo FINANCEIRO) e continua em RH; o botão "Folha de pagamento" no topo aparece na Visão Geral e ao lado de botão que já existe (Lançamentos), e não cria linha nova no topo das outras abas; na Folha, "← Financeiro" volta para a Visão Geral e o texto liga ao DRE (Mão-de-Obra) só para quem abre o DRE. Perfis: dono, nível Financeiro, financeiro sem Folha (personalizado e Compras), financeiro restrito com Folha com e sem DRE, e só Folha (não ganha o Financeiro). 1280 e 390 px, sem rolagem lateral. `node folha-atalho.mjs` depois do `preview_build.py`. |
| `smoke/menu-sub.mjs` | Teste do menu lateral com subpáginas (D23): seta e expansão (a seta só expande, o nome abre a tela), subitem abre a aba e o endereço certos e fica destacado, a Folha dentro do Financeiro e em RH (e não solta em FINANCEIRO), perfis do `flowSim` só veem as abas permitidas, modo de edição pelo lápis (olho oculta, cadeado nos obrigatórios, recarregar lembra), Configurações → Menu lateral e "Restaurar padrão", menu escondido no computador (botão e Ctrl/Cmd+B, lembrado, KPIs reajustados) em 1280 e 1024 px, e Sair com confirmação. 1280 e 390 px, claro e escuro, sem rolagem lateral nem erro de JS. `node menu-sub.mjs` depois do `preview_build.py`. |
| `smoke/quanto-comprar.mjs` | Teste da aba Estoque › Quanto comprar (`#/estoque/quanto-comprar`): vem logo depois da Lista de Compras, que perde a calculadora e ganha o atalho "Calcular porções →"; com o cenário *Preparado com 8 ingredientes*, 20 porções dão 8 linhas (insumo · quantidade · un · saldo atual · falta comprar, arredondado pela embalagem); com preparado, gramas por porção e perda ficam travados; à mão dá o bruto com a perda; imprimir sai com a lista; Compras vê a aba e Estoquista não (nem pelo endereço). 1280 e 390 px, sem rolagem lateral. `node quanto-comprar.mjs` depois do `preview_build.py`. |
| `smoke/rascunho.mjs` | Teste do rascunho no aparelho e da tela estável: nota, movimentação e contagem guardam o que foi digitado; ao recarregar aparece o aviso "não terminado"; ao abrir a tela, a barra Continuar/Descartar devolve ou apaga; rascunho com mais de 7 dias some; quando outra pessoa salva, com trabalho em andamento a tela não é redesenhada (aviso "Há novidades") e sem nada em andamento redesenha mantendo a rolagem. Em 1280 e 390 px. |
| `smoke/produto-digitando.mjs` | Campo "Produto" da Movimentação e da Transferência: digitar letra por letra não escolhe produto nem pula o cursor; nome completo (ou escolhido na lista) leva à quantidade; começo de nome que só um produto tem é reconhecido ao sair do campo, com o foco onde a pessoa clicou; produto, quantidade e X alinhados; a lista de produtos própria fica parada colada no campo enquanto digita, com clique, setas + Enter e Esc; no Item avulso da Requisição, a mesma lista só com produtos do setor e o Adicionar não pega produto pela 1ª letra. Em 1280 e 390 px. |
| `smoke/busca-varios.mjs` | "Adicionar vários de uma vez" da Transferência e da Movimentação: o filtro aceita digitar letra por letra (texto certo, cursor no fim, o mesmo campo do começo ao fim) e a quantidade de uma linha entra no rascunho sem perder o filtro. Em várias telas, o texto das buscas com lupa começa depois do ícone. 1280 e 390 px com toque. |
| `smoke/producao-retorno.mjs` | "+ adicionar preparado" da Ordem de produção e campo Subproduto do Registrar produção: lista própria colada ao campo, 1ª letra não escolhe, escolher inclui/troca, sair sem escolher volta o nome. Registrar produção de quem é da produção e não mexe no principal: o destino oferece "Estoque principal (pede aceite)", o porcionado entra no setor e já sai um retorno pendente que o estoquista aceita; escolhendo a Produção não cria retorno. Mescla: item apagado de lista sem id (itens da ordem de produção) não volta quando outra pessoa salva. 1280 e 390 px. |
| `smoke/marca.mjs` | Teste das cores do cliente (`dados.conta.tema`): sem escolha nada muda; as 10 paletas trocam menu, botão e acento com contraste medido no navegador (branco sobre a primária ≥ 7:1 no claro e ≥ 4,5:1 no escuro; acento ≥ 3:1 sobre o cartão claro e ≥ 4,5:1 no escuro); com tema opcional (`data-tema`) ele manda; seletor em Aparência e no Cadastro do cliente, em 1280 e 390 px. `node marca.mjs` depois do `preview_build.py`. |
| `smoke/logo.mjs` | Teste da logo da organização (#79): avatar com a logo ou as iniciais no rodapé do menu, campo Logo em Configurações → Conta (imagem não quadrada vira PNG 256×256 sem cortar, arquivo que não é imagem não apaga a logo, Remover volta às iniciais), campo Logo no Cadastro do cliente e avatar no seletor de unidades, em 1280 e 390 px. `node logo.mjs` depois do `preview_build.py`. |
| `smoke/ideal.mjs` | Teste da trava do estoque ideal e crítico: dono, administrador e quem tem a permissão marcada alteram; gerente, chefe e personalizado sem a permissão só veem, na Posição e no cadastro do produto. `node ideal.mjs` depois do `preview_build.py`. |

## Uso rápido

```bash
python3 tools/preview_build.py          # monta _site/
python3 tools/serve.py                  # abre em http://localhost:4179
# smoke (1ª vez: cd tools/smoke && npm ci && npx playwright install chromium)
node tools/smoke/req-setor.mjs          # requisição por setor: chefe só pede para o próprio setor (pela tela e pelas funções), em 1280 e 390 px
cd tools/smoke && npm run smoke         # prints em tools/smoke/prints/
node lc-derivado.mjs                     # Lista de compras: quanto do bruto vai para cada preparado, em 1280 e 390 px
```

Para abrir o preview com a base vazia: `?vazio=1`. Com só a demo simples (sem o restaurante fictício completo): `?demo=base`. O parâmetro vale na primeira visita: para trocar, limpe os dados do site no navegador (ou use uma aba anônima).

## Dados fictícios do preview (`preview_mock.js`)

**Regra: toda mudança de tela traz, no mesmo PR, os dados fictícios que a deixam visível no preview (em tools/preview_mock.js). O link de teste nunca pode abrir a tela nova vazia.** Acrescente em `montar()` o que a tela precisa e uma conferência em `smoke/mock.mjs`.

O que o restaurante fictício tem (nomes sempre inventados: Colaborador 1, Sócio 1, Distribuidora Exemplo, Hortifrúti Demo…):

- **Estoque:** cerca de 40 produtos em kg, L e un, vários com embalagem (PCT, CX, FD); armazéns Estoque principal, Produção e Bar (bebidas entram direto no Bar); ideal e crítico preenchidos; livro (`estoqueMov`) com saldo inicial, compras (`estEntradaDeLanc`), baixas por vendas (`estBaixaVendas`), requisições da Produção (`estTransferir`), produções (`estProduzir`), desperdícios (`estPerdaDeDesp`) e 3 contagens (fim dos dois meses anteriores e uma de hoje, com itens não contados e dois zerados). Itens na Lista de Compras, um "Comprado · chega dd/mm", um com preço que subiu e um com embalagem a conferir; requisições do dia aberta, solicitada e pronta.
- **Fichas:** os 5 pratos do buffet da demo e mais 9 (executivo, feijoada, parmegiana, massa, peixe, marmita, sobremesa, suco, café), preços por canal (iFood e delivery próprio), revenda de bebidas e preparados estocáveis com porção (a feijoada tem 9 ingredientes).
- **Financeiro:** receita diária por meio de pagamento (com o recebimento pelas regras de cada meio), compras por nota com parcelas e boletos, despesas nos 13 grupos do DRE (CMV perto de 30–33%), custos fixos que viram contas a pagar (pagas, a vencer e uma vencida), contas a receber, metas de faturamento e Controle de CMV dos meses fechados.
- **Equipe e Folha:** 8 colaboradores CLT e o Sócio 1, com os meses pagos, salários e encargos lançados; três membros com acesso na Equipe.
- **O resto:** buffet dos últimos 21 dias, checklists com registros e notificações no sino.

Os smokes que foram escritos contra a demo simples abrem `/?demo=base`.

## Simular perfil de usuário e cenário de dados (painel "Simular")

No preview, o app abre sempre como **dono** e com o restaurante de demonstração. Para revisar uma mudança que depende de **quem** está logado ou de **como** está o dado, use o botão **Simular** (canto de baixo, à direita, acima da faixa PREVIEW). Nada vai para o banco: tudo fica no navegador de quem abriu.

- **Perfil:** escolha Dono, um nível de `NIVEIS` (Administrador, Gerente, Operador, Estoquista, Estoquista + compras, Chefe de setor, Chefe da produção, Compras, Fiscal, Financeiro) ou Personalizado (marque áreas e permissões). Para níveis com setor, marque os setores. **Aplicar perfil** cria um membro de teste na Equipe ("Simulação do preview") e roda o **mesmo trecho do login de membro** do `index.html` (o `preview_build.py` copia o trecho de `entrarComoCliente` na hora do build; se o login mudar e o trecho sumir, o build falha). O botão vira o selo "Simulando: …". Recarregar a página mantém a simulação. **Voltar a dono** apaga o membro de teste e reabre o app.
- **Cenários de dados** (só dados fictícios da demonstração):
  - *Restaurante com setores*: cria Cozinha, Pizzaria e Churrascaria além do principal, vincula categorias aos setores, cria a Farinha de trigo e o preparado Massa de pizza (da Pizzaria) e põe saldo em cada setor pelo livro (entrada + transferência).
  - *Produtos em pacote e caixa*: arroz em PCT de 5 kg, óleo em CX, refrigerante em FD, feijão com 1 kg por pacote ("confira?") e tomate que chegou em CX sem embalagem.
  - *Preparado com 8 ingredientes*: cria o Molho da casa (demo), com porção de 250 g e 8 ingredientes fictícios (ovo em bandeja, azeite em garrafa, parte com saldo), para conferir Estoque › Quanto comprar.
  - *Zerar e recarregar demonstração*: apaga o que foi feito neste navegador e recarrega a demonstração.
  - *Abrir um arquivo .json exportado*: abre um `DB` exportado (botão "Exportar backup (JSON)" nas Configurações) só neste navegador. O painel só lê o arquivo escolhido; nada é enviado. **Nunca coloque esse arquivo no repositório.**
- **Pelo console** (para testes automáticos): `flowSim.aplicar({nivel:'chefe',setores:['cozinha']})`, `flowSim.setores()`, `flowSim.pacotes()`, `flowSim.receita8()`, `flowSim.dono()`.

O que o painel **não** simula: regras do servidor (RLS do Supabase, Edge Functions, gravação na nuvem, `merge3`, notificações entre sessões), login de verdade (senha, troca de unidade, painel admin/consultor) e o que depende de `CLOUD` ou `ORG` (por exemplo, transferência entre unidades). Isso continua precisando de teste combinado com os responsáveis.

## Preview por PR (Cloudflare Pages, decisão D5)

Configuração do projeto no Cloudflare Pages, ligado a este repo:

| Campo | Valor |
|---|---|
| Framework preset | None |
| Build command | `python3 tools/preview_build.py` |
| Build output directory | `_site` |
| Production branch | `main` (vira só mais um preview sem banco, em `*.pages.dev`) |

A produção de verdade continua no GitHub Pages (`flow.somoslidera.com.br`). O Cloudflare **nunca** recebe o `CNAME` e nunca fala com o banco.

## Como abrir a revisão de nota sem a Sefaz

A tela **Novo lançamento** com itens da nota (aviso âmbar "CX ≠ kg", Padrão de compra, desvincular e vincular) normalmente vem das notas da Sefaz, que dependem do servidor. No preview, sem banco, dá para chegar nela pela nota de teste:

1. Financeiro → Lançamentos → **Importar NF-e (XML ou PDF)** → escolha `tools/fixtures/nfe-demo-troca.xml`.
2. A nota é fictícia: o fornecedor é de demonstração, com CNPJ zerado, e o único item é COCO RALADO 24X100G, em CX. A natureza "TROCA DE MERCADORIA" faz o Flow abrir a **tela de revisão** em vez de importar direto.
3. Se o caso pedir uma compra, troque o tipo para **Compra** no topo.

Uma nota sem natureza de troca ou bonificação importa direto, sem passar pela revisão.

Para gravar uma demonstração, rode o roteiro antes no Playwright, contra o preview, e só depois grave.

## Quando o build falha

O `preview_build.py` procura trechos exatos do `index.html` e do `pdv/index.html`, como `const SUPA_URL='…'` e `DEMO=QS.has('demo')||`. Se alguém mudar essas linhas, o build para com a mensagem "O código mudou". Ajuste o padrão no script. Não desligue a conferência.

O mesmo vale para o painel Simular: o build copia o trecho do login de membro de `entrarComoCliente` (de `MEMBRO_PERMS=null;…` até `if(MEMBRO_PERMS){aplicarAcessoMembro();go(MEMBRO_PERMS[0]);}`). Se esse trecho mudar de forma, o build falha. Ajuste `trecho_login()` no `preview_build.py` e rode `tools/smoke/simulacao.mjs`.
