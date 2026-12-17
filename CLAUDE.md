# CLAUDE.md: Flow · by Lidera

Contexto para quem programa no Flow, gente ou agente. **Este repositório é público e o arquivo também fica no ar em `flow.somoslidera.com.br/CLAUDE.md`.** Aqui não entra dado de cliente, nome de pessoa, segredo, endereço de servidor nem problema de segurança.

## O que é

ERP web para restaurantes, usado pelos clientes da consultoria Lidera (Programa Lucro e Liberdade, PLL). Cobre financeiro (com DRE, fluxo de caixa e folha), custo de cardápio (fichas técnicas), estoque e compras, buffet, equipe e o acompanhamento da consultoria. O Flow PDV (`/pdv/`) é um app separado de ponto de venda.

Quem usa é dono de restaurante e a equipe dele, e **a maioria usa pelo celular**.

## Regras que valem sempre

1. **Não existe homologação com banco.** A homologação é no link de preview do PR, com dados de demonstração (passo 5 abaixo). O `index.html` deste repo fala com o banco de **produção**. Para testar, use `tools/` (preview sem banco, veja `tools/README.md`). Nunca teste gravando na produção.
2. **Tudo por PR**, a partir de uma branch. Ninguém faz push direto na `main`.
3. **Merge na `main` é deploy em produção.** O GitHub Pages publica a `main` em `flow.somoslidera.com.br` em poucos minutos. Antes de clicar em Merge, teste no link de preview do PR.
4. **Mudança de tela anexa um print do preview em 390 px** no PR. O ERP inteiro é responsivo (veja "Celular" abaixo).
5. **Repo público:** sem nome real de cliente ou de pessoa (use "Sócio 1", "Restaurante Demo"), sem segredo (só `Deno.env.get`) e sem problema de segurança em código, issue ou PR. Problema de segurança vai direto para os responsáveis, fora do GitHub.
6. **Edge Function:** o código vem no PR e o deploy acontece **depois** do merge. Veja `supabase/README.md`.
7. **Dado de cliente só muda com OK do cliente.** Nunca corrija dado de um restaurante por SQL, script ou admin sem o pedido dele e sem backup antes.

## Como uma mudança chega ao ar

1. Branch a partir da `main` (`git switch -c <tema>`).
2. Editar o código em **`src/`** (ou `pdv/`, `supabase/`) e rodar `python3 tools/montar.py`, que grava o `index.html` e o `MAPA.md`, os dois locais e fora do git. **Nenhum dos dois é commitado** (#203; o `MAPA.md` saiu do git em 15/12/2026 para os PRs não conflitarem nele): a publicação e o preview montam a partir do `src/`. Commite só o `src/`; o check "Ida e volta do src/" fica vermelho com o `index.html` ou o `MAPA.md` de volta no git.
3. Testar local: `python3 tools/preview_build.py && python3 tools/serve.py`, abrir `http://localhost:4179`. Antes de abrir o PR, rodar os smokes que o PR toca, com `node tools/smoke/rodar.mjs <nome> [<nome>…]`: ele decide pelo código de saída de cada um e termina com `smokes=N falharam=M -> lista`. **A suíte inteira não roda no Mac:** ela leva horas, e a máquina sobrecarregada gera timeouts falsos de 600 s (11/12: 13 em uma rodada, 0 no CI). Quem roda a suíte completa é o CI. O mesmo script roda no GitHub em todo PR para a `main` (check "Smokes do preview") e também a cada push na `main`. **O CI de smokes é informativo e não bloqueia o merge** (não há proteção de branch). **A barra antes do merge, feita na sua máquina:** os testes de lógica (`node --test "tools/testes/*.test.mjs"`), os smokes do próprio PR e a conferência no preview. A suíte completa roda depois do merge, na `main`; se ela ficar vermelha, o CI abre a issue "main vermelha: smokes" e **main vermelha é a primeira tarefa do dia**. Hotfix pode ir para a `main` depois só dessas conferências rápidas. Todo `pag.goto` de smoke diz qual demo abre (`?demo=base`, `?vazio=1` ou o comentário `// demo: …`); o `.githooks/pre-push` confere antes do push (ativar uma vez por clone: `git config core.hooksPath .githooks`). Pasta nova que vai ao ar entra só na lista `COPIAR` do `tools/preview_build.py`: o preview e o `pages.yml` publicam a partir dela. Veja `tools/README.md`.
4. Abrir o PR (o modelo em `.github/pull_request_template.md` já traz a checklist) com a etiqueta **`homologar`**. O Cloudflare Pages gera um link de preview, sem banco e com o restaurante de demonstração: `https://<branch-com-hifens>.flow-preview.pages.dev`, com o nome cortado em 28 caracteres. Por isso, prefira nomes de branch curtos. O link fixo `flow-preview.pages.dev` é a `main`, que já está em produção, e não serve para homologar.
   **Toda mudança de tela traz, no mesmo PR, os dados fictícios que a deixam visível no preview (em tools/preview_mock.js). O link de teste nunca pode abrir a tela nova vazia.** O preview abre com um restaurante fictício completo (cerca de 3 meses de histórico); `?demo=base` abre só a demo simples e `?vazio=1`, a base vazia. Veja `tools/README.md`.
5. **Homologação:** quem vai usar testa no link do PR, no celular (390 px) e no computador, e comenta "homologado". Anexar o print no PR.
6. Tirar a etiqueta `homologar` e fazer o merge. Conferir no ar que a mudança está lá (`flow.somoslidera.com.br`).

**Testes de caracterização da lógica de dados e de dinheiro (#204):** `node --test "tools/testes/*.test.mjs"` (Node 22 ou mais novo, sem dependência nova, sem navegador, uns 2 s). Cobrem `merge3` (inclusive o saldo de estoque do #255), `normData`, `dbDaOrg`, `dreLanc`, `liqDe`, `fmtBRL` e `parseNumBR`, em cima do restaurante fictício de `tools/preview_mock.js` com o relógio congelado. Eles travam o comportamento de hoje, **inclusive os bugs** (os testes `BUG DOCUMENTADO` dizem qual). **PR que mexe em `nucleo/` ou `financeiro/` (hoje, o trecho equivalente do `index.html`) precisa desses testes verdes. O golden (`tools/testes/golden/`) só muda com a mudança explicada no PR:** rode `ATUALIZAR_GOLDEN=1 node --test "tools/testes/*.test.mjs"`, comite o diff do golden e diga no corpo do PR o que mudou e por quê. Teste vermelho por causa de uma correção de bug de propósito: atualize o teste no mesmo PR e diga que o comportamento mudou. Veja `tools/README.md`.

**Aviso de versão nova:** numa atualização maior, suba no MESMO PR a constante `VER_MAIOR='AAAA-MM-DD'` do `index.html` e o `versao.json` (`{"maior":"AAAA-MM-DD"}`). O app confere o `versao.json` a cada 10 min e mostra "Saiu uma versão nova" só se a data do arquivo for maior que a dele. Ajuste pequeno não sobe a data. Para anunciar novidade, acrescente um item na lista `NOVIDADES` (aparece uma vez por pessoa e aparelho, só para quem tem acesso à área).

**Uma aba aberta com código antigo continua rodando o código antigo** até recarregar, e salva na mesma base. Mudança que reescreve dados (migração no `normData`, por exemplo) precisa conviver com a versão anterior.

## Trabalho em equipe: antes de começar

Duas frentes mexem no Flow ao mesmo tempo, a Lidera e a Adventure. As duas usam a mesma conta do GitHub, e quase tudo está num arquivo só. Para ninguém desfazer o trabalho do outro, o Claude segue estes passos em toda sessão, sem precisar que peçam:

1. **Atualizar antes de tudo:** `git switch main && git pull --ff-only`. Se houver mudança local que não foi salva num commit, pare e pergunte o que fazer com ela.
2. **Ver o que está em andamento:** `gh pr list --state open`. Em cada PR aberto, olhe o título e as funções que ele mexe (`gh pr diff <n>`). Se algum mexe na mesma tela ou nas mesmas funções do pedido, **pare e avise**: "a tela X está em andamento no PR #N; combine com o outro responsável antes". Não continue por cima.
3. **Marcar a tela como ocupada logo no começo:** crie a branch com o prefixo de quem pediu (`lidera/<tema>` ou `adv/<tema>`), faça um primeiro commit pequeno e abra o PR como **rascunho** (`gh pr create --draft`), com a tela no título (ex.: "Estoque → Posição: …"). O rascunho é o aviso para o outro lado.
4. **Um assunto por PR.** Pedido de outra tela vai em outra branch e outro PR.
5. **Quem fez fica no commit:** como a conta do GitHub é compartilhada, o nome da pessoa vai no autor do commit. Na primeira sessão nesta pasta, se `git config user.name` estiver vazio ou genérico, pergunte o nome e rode `git config user.name "<nome> (<empresa>)"`. A configuração vale só para esta pasta.
6. **No corpo do PR, sempre:** quem pediu, quem fez (pessoa ou agente) e se foi testado no preview.
7. **O Claude só faz o merge com ordem explícita.** Pode rodar `gh pr merge <n> --squash --delete-branch`, mas **só quando a pessoa disser, na conversa, que testou no preview e que pode subir**. Antes, `gh pr view <n>` precisa mostrar a branch em dia com a `main`. Se não estiver, atualize e espere o preview novo. Lembre: merge é deploy em produção.
8. **Conflito:** se o GitHub acusar conflito ou "out-of-date", o Claude atualiza a branch com a `main` e resolve. Se o conflito cair numa parte que o outro lado acabou de mudar, pergunte antes de escolher qual versão fica.

## Agente sem ninguém olhando (AFK)

Vale para o agente que pega issues sozinho, sem uma pessoa na conversa (decisão de 01/12/2026). Tudo da seção anterior continua valendo. Como não há a quem perguntar, onde ela diz "pare e avise" ou "pergunte", o agente **comenta no PR ou na issue e para**.

1. **Só pega issue `ready-for-agent`.** `hitl` é de pessoa. Issue com "Blocked by" apontando para um PR ou uma issue ainda aberta continua bloqueada, mesmo com a etiqueta.
2. **Antes de começar, confere se já não foi feita:** `gh pr list --state merged --search "#<n>"`. Se um PR mergeado já resolveu a issue, não refaz: comenta na issue com o número do PR. Issue entregue em partes (ex.: "parte 2") só segue com o que falta.
3. **Fim do trabalho do agente = PR pronto para homologar**, nunca o merge: PR com a etiqueta `homologar`, link do preview, print em 390 px, dados fictícios no `tools/preview_mock.js`, smoke novo em `tools/smoke/` e os smokes passando. Só então sai do rascunho. O merge continua com quem homologa (regra 7).
4. **O CI de smokes é informativo (veja o passo 3 de "Como uma mudança chega ao ar"):** não bloqueia o merge, mas o agente não tira PR do rascunho com smoke vermelho. Se o vermelho já existe na `main`, diz isso no PR. **Antes de investigar um smoke vermelho, confira a `main`:** `gh run list -w smokes.yml -b main -L 3` ou `node tools/smoke/rodar.mjs <smoke>` num checkout da `main`. Vermelho lá também é de outra frente: avise quem cuida dela e não corrija no seu PR.
5. **No corpo do PR, `Closes #<n>`** quando o PR entrega a issue inteira, para ela fechar sozinha no merge; entrega parcial usa `Parte de #<n>` e diz o que falta.
6. **Um PR de agente por módulo ao mesmo tempo:** o código fica em `src/js/<módulo>/` (#202/#203). Com um PR de agente aberto mexendo num módulo, o agente não abre outro no mesmo módulo; pega uma issue de outro módulo ou para. Mudança em `src/css/` ou `src/js/nucleo/` (compartilhados) vale como um módulo próprio.
7. **Nunca:** aplicar migration ou SQL na produção, gravar dado de cliente, usar credencial, mexer em Edge Function publicada ou no `pages.yml` sem a issue pedir.

## Como está organizado

| Caminho | O que é |
|---|---|
| `src/` | **O código do Flow** (#202, decisão 0001): HTML, CSS e JS puro, sem build nem framework, em ~60 arquivos de até ~1.000 linhas. `src/js/<módulo>/` (nucleo, inicio, financeiro, compras-estoque, cardapio-producao, relatorios, equipe, consultoria, addons, configuracoes), `src/css/`, `src/dados/` (textos fixos) e `src/index.parts` (a ordem da montagem). Bibliotecas por CDN (supabase-js, pdf.js, xlsx). |
| `index.html` | **Gerado** por `python3 tools/montar.py` a partir do `src/` (~19 mil linhas), **fora do git** (#203): o "Publicar site" e o preview montam na hora. Local, existe depois do `montar.py` ou do `preview_build.py`; não edite à mão. |
| `docs/arquitetura.md` | Dois desenhos (Mermaid, #245): os módulos do `src/` e quem chama quem (gerado por `tools/arquitetura.py`, que o `montar.py` também roda; commite o `docs/arquitetura.md` junto do `src/` quando ele mudar, já que o `MAPA.md` fica fora do git), e o caminho de uma mudança da branch até o ar, com o que pode falhar e quem decide em cada passo. |
| `docs/decisoes/` | Decisões de arquitetura do código, uma por arquivo (a 0001 é o corte em `src/`). |
| `pdv/index.html`, `pdv/sw.js` | Flow PDV (PWA). O `index.html` é gerado a partir de fontes que ainda não estão no repo (`parte1.html`, `parte2.js`, `parte3.js`, `parte4.js` e `montar.py`). Até entrarem, não edite o `pdv/index.html` à mão. |
| `versao.json` | Data da última versão maior (veja acima). |
| `CNAME` | Domínio do GitHub Pages. Não mexer. |
| `supabase/functions/` | Edge Functions (Deno). |
| `supabase/*.sql` | SQL do banco. A maior parte ainda vai entrar no repo. |
| `tools/` | Preview sem banco, servidor local e smoke com Playwright. |
| `tools/testes/` | Testes `node:test` da lógica de dados e de dinheiro, com golden (#204). Comando na seção "Como uma mudança chega ao ar". |
| `MAPA.md` | Gerado pelo `python3 tools/montar.py` (#201), local e fora do git: cada função, constante e seção do app com o arquivo e a linha em `src/`, por módulo. Rode o `montar.py` antes de consultar. |
| `.ignore` | Tira `src/dados/` da busca do agente (ripgrep). |

**Achar uma função sem ler o arquivo inteiro:** rode `python3 tools/montar.py` e busque o nome no `MAPA.md` (`grep -n "nomeDaFuncao" MAPA.md`): a linha diz o arquivo de `src/` e a linha dele; edite nesse arquivo. Seção nova com banner `/* ===== … */` precisa do título na tabela `MODULOS` do `tools/cortar.py` para cair no módulo certo.

**Textos fixos (`src/dados/`):** `CARGO_DEFAULTS`, `POP_DEFAULTS` e outros, com linhas de dezenas de milhares de caracteres. Ficam fora da busca padrão (`.ignore`) e só aparecem no mapa pelo nome. Abra `src/dados/<NOME>.js` (ou busque com `rg --no-ignore-dot`) **só quando a tarefa é nesses textos**: mudar um cargo ou um POP padrão, ou subir o `_popsV`. Para ler o código que usa o texto, o mapa basta.

## Modelo de dados e salvamento

- **Cada restaurante é uma linha em `organizacoes`, e quase todo o ERP dele é um JSON só:** `organizacoes.dados`, que é o objeto `DB` do app (lançamentos, insumos, fichas, estoque, equipe, folha…). O resto (perfis, CRM, histórico, PDV, NF-e, erros) fica em tabelas próprias.
- Papéis em `perfis.papel`: `admin` (Lidera), `consultor` (vê só a carteira dele) e `cliente` (dono e equipe, presos à própria organização). Os níveis de equipe (Gerente, Estoquista, Compras…) ficam em `NIVEIS` e as permissões finas em `ESTOQUE_SUBS`. No código, pergunte sempre por `pode('<acesso>')` e `podeVerValores()`.
- **Salvar:** `save()` → `cloudCommit()`. O app grava o JSON inteiro com trava otimista em `atualizado_em`. Se outra sessão gravou antes, ele busca a versão do servidor e faz a **mesclagem em 3 vias** (`merge3`): coleções com `id` são combinadas por registro, listas simples viram união e, nos valores simples, vence o meu se eu mudei.
  - **Registro com id: campo a campo (#278):** se os dois lados mudaram o mesmo registro, cada campo fica com quem o mudou; no mesmo campo vence o meu. Campo apagado de um lado e editado do outro fica com a edição. Campo aninhado (lista ou objeto dentro do registro, ex.: ingredientes) é um valor só: se os dois mudaram, vence o meu inteiro. Registro sem base (os dois criaram o mesmo id) vence o meu. Apagado de um lado e editado do outro: a edição mantém o registro. Funciona em mapas por id e em listas de `{id}` (`_mergeRegistro`/`_mergeCampos`).
  - **Saldo de estoque soma, não vence (#255):** se os dois lados mexeram no mesmo produto, `estoqueAtual`/`estoquePor` ficam com o saldo do servidor mais a diferença que eu fiz, armazém por armazém (`_mergeRegSaldo`), e os outros campos do produto vencem campo a campo. Antes, o registro inteiro de um lado vencia e o ajuste do outro sumia. `tools/smoke/saldo-merge.mjs` confere.
  - **Cópia no aparelho e "Juntar com a nuvem" (#255):** a cada gravação, `bkpGravar()` guarda no `localStorage` o `DB` e a **base** de onde ele partiu (`CLOUD_BASE` + `atualizado_em`, numa chave própria). Se a gravação falha e o app fecha, ao entrar de novo `checarBackupPendente()` mostra o que ficou só no aparelho e oferece **juntar** pela `merge3` (`bkpJuntar`). **Nunca substitua a nuvem pela cópia** (`DB=bkp.dados`): isso desfazia o que fora salvo depois. Cópia sem base com a nuvem mudada não se junta (só Descartar); cópia igual à nuvem some sem aviso. Limpar sempre por `bkpLimpar()`. `tools/smoke/restaurar-merge.mjs` confere; no preview, `?bkp=1` abre o aviso.
  - **Gravação que chegou sem a resposta voltar (#367, #391):** cada envio que cai por erro de rede entra em `_CLOUD_TALVEZ` (os 3 últimos, na memória) e deixa uma marca no aparelho (`flow_bkp_talvez_<org>`, hash do JSON com as chaves em ordem, por `_hashDado`). Se a nuvem relida é um desses envios, ele é meu: o `cloudCommit` só ajusta a base, e o "Juntar com a nuvem" (depois de recarregar) usa a própria nuvem como base, sem mesclar de novo. Sem isso o saldo de estoque dobrava a diferença. Só existe depois de uma falha; `talvezZerar()` limpa a cada gravação boa e o `bkpLimpar()` também. `tools/testes/acucar-saldo.test.mjs` confere.
  - **Falha ao salvar deixa registro (#255):** cada erro do `cloudCommit` (gravar, reler, conflito sem fim, exceção) é guardado no aparelho por `salvarFalhaReg` com o contexto (tamanho, tempo, tentativa, rede, aba visível) e vai para `app_erros` (origem `salvar`) no próximo salvamento bom, já que sem rede o registro não sai. Repetição vira contador. **Quem recarrega o app espera o salvamento:** `verAtualizar` ("Atualizar agora") chama `salvarAntesDeSair()` e, se não salvou, pergunta. Caminho novo que recarrega ou sai faz o mesmo. `tools/smoke/salvar-falha.mjs` confere.
  - **Conflito sem fim (#307):** depois de 5 mesclagens seguidas sem gravar, o aviso "Alterações ainda não salvas" oferece só **Tentar juntar de novo** (`conflitoJuntar` → `cloudFlush`, que relê a nuvem e mescla pela `merge3`) ou Descartar as minhas. **Nunca ofereça gravar o `DB` deste aparelho por cima da nuvem:** isso desfazia o que outra pessoa salvou no meio. `tools/smoke/conflito-juntar.mjs` confere.
  - Por isso **todo registro de coleção precisa de `id`**, e os dados padrão usam **IDs determinísticos** (ex.: checklists `chk-<slug>`). Sem isso, o merge duplica.
  - `cloudPoll` puxa a versão do servidor a cada 45 s (e ao voltar para a aba) quando não há nada pendente. Depois de trazer os dados, `telaDepoisDaNuvem()` só redesenha Estoque e Dashboard se não houver trabalho em andamento (janela aberta, campo em uso, contagem ou baixa com valores); senão mostra "Há novidades de outra pessoa · Atualizar". O redesenho guarda a rolagem.
  - **Rascunho no aparelho:** nota, movimentação, transferência, produção, contagem física e baixa por vendas ficam no `localStorage` (`flow_rasc:<org>:<usuário>:<tipo>`) a cada 2 s e ao sair da aba, porque o celular descarta a aba quando a pessoa troca de app. Ao abrir a tela de novo aparece "Continuar / Descartar". Some ao lançar, ao Descartar ou depois de 7 dias; Cancelar e X não apagam. Tela nova de lançamento entra em `RASC_NOMES`, `rascEstado`, `rascResumo` e `rascContinuar`, com `rascLimpar('<tipo>')` no caminho de sucesso.
  - Cada gravação pode gerar uma versão em `organizacoes_historico` (no máximo uma a cada 15 min). Restaurar é manual.
- **`normData`** roda ao abrir e completa ou migra o `DB`. Migração nova entra aqui, idempotente.
- **`dbDaOrg(org)`** completa o `DB` padrão sem perder chave existente. Nunca troque por "se não tem X, usa `emptyDB()`": uma organização preenchida só por integração já perdeu dados assim.
- **No painel admin, `o.dados` é PARCIAL** (a lista vem de uma view leve). Toda escrita no JSON de um restaurante que não é o aberto no app (painel admin, transferência entre unidades) passa por **`orgDadosAplicar(orgId, aplicar, {chaves})`**: relê o `dados` inteiro, aplica e grava com trava em `atualizado_em`, tentando de novo se o dono salvou no meio. `aplicar(dados)` só mexe no objeto que recebe (roda de novo a cada tentativa) e devolve `false` para não gravar; `chaves` atualiza a cópia parcial do painel. Nunca grave `update({dados})` direto: `tools/smoke/org-gravar.mjs` barra. (`adminSaveOrgKeys`, `projSaveOrg`, `cadSaveOrg` e os outros são adaptadores dele.)
- Sem banco (`sb = null`), o app roda no **modo local**, com os dados no `localStorage` (`STORE_KEY`). É o modo que o preview usa.

## Convenções do código

- **Textos** em português do Brasil, na linguagem do dono de restaurante. Números e moeda no formato brasileiro (`fmtBRL`, `fmtN`, `parseNumBR`).
- **Escape:** todo texto vindo de dado passa por `esc()` antes de ir para o HTML. `toast(msg)` recebe texto puro (não use `esc()` ali); `toastHtml` é a exceção e o dado dentro dele leva `esc()`. JSON em atributo: `${esc(JSON.stringify(x))}`.
- **Chave é `id`, nunca nome.** Meios de pagamento, canais, armazéns e categorias têm `id` fixo; o nome é só rótulo e pode ser renomeado.
- **Confirmação:** use `uxConfirma({titulo,texto,sim,nao,perigo},cb)`, não `confirm()`. Ação que apaga sempre pergunta.
- **Busca:** toda busca compara por `lmNorm()` nos dois lados (o texto digitado e o texto do item): "agua" acha "Água" (#169). Nunca `toLowerCase().includes`. `tools/smoke/busca-acento.mjs` confere.
- **Filtros:** filtro com muitas opções usa `mselHTML(id,cfg)` (busca, contagem, folha de baixo no celular); lista longa ganha `buscaLista`.
- **Aba, subaba, filtro e indicadores (#150, #51):** aba que troca de tela usa `abasHTML(itens,ativo,acao)` (fileira com linha de base, a ativa como orelha; rola de lado, nunca quebra linha); visão dentro da tela usa `subabasHTML(...)` (segmentado, como Lançamentos e Produção); filtro continua chip (`.pill-filter`). Os cartões de KPI do topo, com os chips de status logo abaixo, vão numa seção própria (`kpiSecHTML(corpo)` → `.kpi-sec`), separada da tabela. `tools/smoke/abas-kpis.mjs` confere. **Abas e subabas ficam presas no topo ao rolar, em toda tela** (`abasFixasAjusta`, no começo de `thfAjusta`): vale para a barra de `abasHTML`/`subabasHTML` que é **filha direta do `#view`** (não ponha a barra dentro de um invólucro, senão ela não gruda). No computador ela para no topo do `.content`; até 900 px a página rola, e o topo (título e menu) também fica preso, com as abas logo abaixo. Cabeçalho de tabela e barra de filtro que grudam (#125) descem a altura das abas (`abasAltPara`). Fileira de botões própria não gruda: tela nova usa os dois componentes. `tools/smoke/abas-fixas.mjs` confere todas as telas. **Ordem da tela que tem números:** abas → subabas → indicadores (`kpiSecHTML`) → filtros, logo acima da tabela → tabela. Indicador que é um recorte da lista filtra ao clicar (ex.: "No crítico" na Lista de Compras). **Mais de uma visão do mesmo conteúdo** (ex.: Pedido e Funil na Lista de Compras): `visoesHTML(itens,ativo,acao)`, no cabeçalho dos indicadores, com a escolha guardada no aparelho; a impressão sai sempre da visão principal.
- **Dica (i) (#269):** texto explicativo de mais de uma linha usa `dicaHTML(texto,{titulo})`, não `<div class="hint">` solto nem `title=` (que não aparece no toque). É um `button` (i) ao lado do rótulo, com `aria-label` e `aria-expanded`; o balão (`#dicaBal`, `role="tooltip"`) abre no hover do mouse, no toque/clique (fica aberto até tocar fora ou no (i) de novo) e no teclado (Enter abre, Esc fecha); no celular, texto longo (mais de 110 caracteres) abre como folha de baixo. O texto e o título passam por `esc()` dentro do componente. Já aplicado nos KPIs do Dashboard; a varredura das outras telas é a #274. `tools/smoke/dica.mjs` confere.
- **Ação principal** da tela fica em `#topActions` (`btn-primary`); Imprimir é secundário (`btn-ghost`). Barra com mais de 3 ações usa `ddMais`.
- **Redesenho:** não redesenhe a tela inteira a cada tecla (perde o foco). Atualize só os totais, como em `bdRefresh`.
- **Erros de tela** vão para `app_erros` (`errRegistrar`), que o admin vê.
- **Notificação interna:** `notificar(alvo,titulo,texto,{rota,…})`, com alvo por permissão, setor ou admin.
- **Nada de regra fixa para um cliente no código.** Tudo é genérico e ligado por parâmetro ou permissão.
- Identidade visual: azul `#1D3573`, dourado `#A48A57`, off-white `#F2F2F2`; **só fontes sem serifa** (Inter; desde 03/12/2026 a Fraunces saiu do Flow inteiro).
- **Nada em serifa, número e KPI menos ainda.** Todo valor, percentual ou quantidade em destaque usa `font-family:var(--font-num);font-variant-numeric:tabular-nums` (Inter na aparência atual; cada tema opcional aponta o token para a sua fonte sem serifa). Títulos também são sem serifa. Ao trocar a fonte de um número, confira que ele ainda cabe na caixa. `tools/smoke/tema.mjs` confere as duas coisas nas telas principais e barra qualquer elemento em serifa.
- **Tema opcional (protótipo, issue #45):** **Desligado até o lançamento (#167):** a constante `TEMAS_OPCIONAIS=false` no `index.html` esconde a escolha em Aparência e faz o app ignorar o `flow_tema` salvo (a chave fica no aparelho); para religar, troque para `true`. Configurações → Aparência liga uma direção visual por usuário e aparelho (`localStorage` `flow_tema`), desligada por padrão. Ligada, o `body` ganha `data-tema="gala|linho|marinho"` e o bloco "TEMA VISUAL OPCIONAL" do CSS troca só tokens e superfícies (claro/escuro continua em `body.dark`); a fonte da direção vem do Google Fonts só quando alguém escolhe. Sem escolha, nada muda além da fonte dos números (regra acima): `tools/smoke/tema.mjs` compara com a `main`. A carro-chefe é a **Noite de gala** (régua de números com divisórias, abas sublinhadas, títulos em Geist, campos como poços). Cor de dado tem papel fixo nas 3 direções (`--d-rec` azul = receita, `--d-desp` latão = despesas, verde-água = bom, laranja = atenção, carmim = ruim): não use o dourado de texto para pintar barra.
- No menu lateral, acrescentar acesso pode (ex.: o mesmo item em dois lugares, como a Folha de Pagamento em RH e dentro do Financeiro); mover, remover ou renomear item precisa do OK do responsável.
- **Menu lateral com subpáginas (decisão D23):** item com abas ganha a seta › (`NAV_SUB`): clicar no nome abre a tela e expande, clicar na seta só expande ou recolhe. Hoje são Estoque & Compras e Financeiro, e a Folha é subpágina do Financeiro (e item em RH). Os subitens saem das mesmas listas das abas (`estAbasPermitidas()`, `finTabsPermitidas(finTabsLista())`): aba nova entra nessas listas e aparece no menu sozinha, e quem não pode abrir a aba não vê o subitem. Aberto/fechado fica no aparelho (`flow_menu_abertos`). Contador (#135) fica no subitem a que pertence, com a explicação no `title` (`navContadores`: notas aguardando pagamento em Contas a Pagar, notas da Sefaz em Lançamentos); o item de 1º nível mostra no máximo um ponto sem número, quando algum contador não está à vista. Subitens podem ser ocultados pelo lápis "Editar menu" ou em Configurações → Menu lateral, por usuário e aparelho (`flow_menu_ocultos_<id>`, nunca no banco); os itens de primeiro nível são obrigatórios. No computador, o botão de painel no cabeçalho do menu, ao lado da marca (`#sideBtn`, e Ctrl/Cmd+B), esconde o menu (`body.side-off`, `flow_menu_escondido`); com o menu escondido, o mesmo ícone aparece no canto esquerdo do topo (`#sideBtnTopo`) e traz o menu de volta; depois da transição o app dispara um `resize`, que reajusta `kpiFit` e os gráficos. O Sair fica no rodapé do menu (e no topo com o menu escondido). **Topo no computador (03/12/2026):** título | ações da tela (`#topActions`, ex.: filtros de data) | Salvo · impressora · sino · claro/escuro (`#themeBtn`, que saiu do menu lateral) no canto direito, pela `order` do CSS (no celular a ordem do HTML continua: ícones na 1ª linha, ações embaixo), com confirmação (`sairConfirma`).
- **Endereço por tela:** cada tela tem um endereço `#/<tela>` e, no Estoque e no Financeiro, `#/<tela>/<aba>` (ex.: `#/estoque/contar`, `#/financeiro/dre`). Os nomes ficam em `ROTA_SLUG` e `ROTA_ABAS`; tela nova entra lá. `go()` empilha uma entrada no histórico (a mesma tela não empilha de novo) e o voltar/avançar do navegador abre a tela sem empilhar. Modal aberto ganha uma entrada: o voltar fecha o que está por cima e fica na tela, com a mesma regra do Esc (`fecharTopo()`); janela sem X obriga uma escolha e não fecha. `go()` só mexe no endereço com o app de cliente na tela (não com login ou painel por cima). Depois do login, o endereço abre a tela dele, respeitando as permissões (o endereço mostra a tela que de fato abriu). Só o `#/…` é do app: `?parâmetros` e o `#access_token…` do link de senha não são tocados. Abas de outras telas (Configurações, Buffet, seções de Parâmetros) ainda não entram no endereço. No topo, as setas ‹ › (`rotaSeta`) usam o mesmo histórico (‹ fica inativo na 1ª tela do Flow, para não sair do app) e o caminho clicável (`rotaTrilhaHTML`, ex.: Início › Estoque & Compras › Lista de Compras) é redesenhado por `rotaNavAtualiza()`; no celular a área do meio some, porque já está no título.

### Celular

- Toda tela nova é conferida em 375 a 390 px. `ehMobile()` (`innerWidth<=640`) decide o layout por JS.
- Regras globais em `@media(max-width:640px)`: `.input` com 16 px de fonte (evita o zoom do iOS) e 44 px de altura, botões de 38 a 46 px, modal vira folha de baixo.
- `<table class="tc">` vira cartões no celular. Classes úteis: `mob-stack`, `mob-head`, `mob-hide`, `mob-only`.
- Nenhuma tela pode ter rolagem lateral: meça `documentElement.scrollWidth > clientWidth`.
- Telas de operação (contagem, recebimento de nota, requisição, produção, checklist, lista de compras) são desenhadas para o celular primeiro. Telas de cadastro pesado podem ser otimizadas para o computador, mas não podem quebrar no celular.
- Input de arquivo: `capture` esconde a galeria e os PDFs no iPhone. Por isso a nota tem dois inputs, um com câmera e um sem.

### Impressão

- `window.print()` da tela sai em branco (o `.main` tem altura fixa). Toda folha usa `#printArea` + classe própria (`print-contagem`, `print-ficha`, `print-buffet`, `print-rel`, `print-desp`).
- Todo `@page` é nomeado com `margin:0`, e a margem vem de `pgWrap(html,tipo)`. A moldura se chama `folhapg` porque `.pg` já existe.
- **Nenhuma folha leva rodapé** ("Flow by Lidera", "Gerado em…", usuário).
- `imprimirTela()` clona a tela atual e limpa botões, filtros e inputs.
- Para ver a folha sem abrir o diálogo: `window.print=()=>{}` e olhar o `#printArea`.

## Regras de negócio por módulo

### Financeiro

- **Lançamento (`DB.lancamentos`)** é a fonte do resultado real: alimenta DRE, Fluxo de Caixa e Dashboard. `data` = competência (o DRE lê por `dreLanc()`); `liquidacoes` = caixa (o Fluxo lê por `liqDe()`). Sem `liquidacoes`, o lançamento é à vista na própria data.
- **Nunca grave campo novo dentro de `l.liquidacoes`:** as parcelas são refeitas a cada edição da nota e o campo some. Dados por parcela (boletos e anexos) ficam em `DB.boletos`.
- **Meios de pagamento (`fin.meios`)**, com `id` fixo, viram forma de pagamento e subcategoria de Receita. Prazo padrão: D+0 dinheiro e PIX, D+1 débito, D+30 crédito; também há regra mensal, semanal e convênio. A taxa de cartão é **calculada** no DRE ("Taxas de recebimento", marcada CALCULADO) e nunca gravada como lançamento.
- **Forma de pagar x forma de receber (#314):** `DB.formasPagamento` segue uma lista de nomes; o lado de cada uma fica em `DB.formasLado` (`{nome em minúscula: 'pagar'|'receber'|'ambas'}`). Menu "Forma" de despesa = `formasDoLado('pagar',atual)`; de receita = `formasDoLado('receber',atual)` (receita é o grupo com `grupoTipo()==='receita'`, `ladoDeGrupo(g)`); `atual` é a forma já gravada, que **continua na lista** mesmo "do outro lado". Filtros usam a lista inteira. Migração `migrarLadoFormas()` (normData e `sincronizarMeios`, idempotente, só preenche quem não tem lado): meio de `fin.meios` = receber, padrão do Flow = `FORMAS_LADO_PADRAO`, o resto (criada pelo cliente) = as duas. `tools/smoke/formas-lado.mjs` confere.
- **Conciliação bancária (#338, #357, #365):** a tela inteira mora em `src/js/addons/04-conciliacao-bancaria.js` (o modelo está no comentário do topo). **O casamento tem dois lados e os dois precisam concordar:** a linha do banco (`banco_transacoes.conc_tipo` = `lanc`, `liq` ou `ignorado`; a Edge Function só aceita esses três e corta `conc_ref` em 120 caracteres, por isso `conc_ref` é só uma pista) e a marca no Flow (`l.conc` no lançamento à vista, `l.liquidacoes[i].conc` na parcela, sempre com `tx` = id da linha). Quem lê "o que está casado com esta linha" usa `concIndiceFlow()`, nunca `conc_ref`. Parcela em aberto conciliada é paga por `baixaAplicar` na data do banco e ganha `conc.pg=1`: só essas o Desfazer reabre. Diferença de valor vira juros, multa ou desconto na parcela (`conc.aj`), que mexem no caixa e não no DRE. Transferência entre contas é `ignorado` com `conc_ref` `transf:<conta|fora>:<linha par>`: não cria lançamento. Lote grava uma vez no aparelho e manda um `conciliar` só. `concConferir()` mostra em "A conferir" o que ficou pela metade (lançamento excluído, marca perdida, gravação que não chegou ao banco); quem exclui lançamento chama `concAoExcluir(l)`. Lançamento que não passa pelo caixa (`foraDoCaixa`) não é candidato. **A tela guarda referências a lançamentos e o `cloudPoll` troca o `DB` inteiro:** toda ação que grava resolve de novo pelo id (`concCandVivo`, `concProbAgora`) e a linha por `concTx(id)`; nunca grave marca num objeto guardado em `concState` ou em `window._conc*`. Toda chamada à Edge Function passa por `concChamar` (sem rede o `fetch` estoura; ali vira "não gravou"). O extrato vale para um restaurante (`concState.org`) e por 60 s (`CONC_VALIDADE`). **Lançamento criado a partir do extrato (`fromBanco`) não tem meio de recebimento** (`meioDoLanc` devolve `null`): o valor já é o que entrou na conta, sem taxa nem prazo. No lote só entra categoria aprendida (`concLancPadrao().certo`); palpite por palavra só preenche o formulário. `tools/testes/conciliacao.test.mjs` e `tools/smoke/conc-fase2.mjs` conferem. **O que a tela aprende** mora em `fin.concRegras`: a chave é a descrição da linha do banco, com ` | nome` quando o banco informa o favorecido, e não se edita (sai da linha). A regra guarda `sent` (`rec`/`pag`: a linha que ensinou era entrada ou saída; `?` = editada sem dar para saber) e só vale como certeza (`certo`, entra no lote) quando o grupo é do mesmo sentido da linha e a subcategoria ainda pertence ao grupo (`concSubVale`). A janela Favorecidos (`concRegrasAbrir`) lista, edita e exclui por essa chave (`concRegraGravar`, `concRegraApagar`); ela nunca mexe em lançamento já feito. `tools/smoke/conc-favorecidos.mjs` confere.
- `fin.receitaBruta` (padrão ligado): desligue quando o cliente lança o líquido que caiu na conta, senão a taxa sai duas vezes.
- **Fora do caixa** (`foraDoCaixa`): permuta, bonificação, troca e lançamento com pagamento pendente. Fora do DRE: nota grátis (valor 0), juros, multa e desconto da cobrança, e a conta avulsa MANUAL.
- **Separação fiscal × financeiro** (`fin.sepFiscalFin`): quem lança a nota (`fin_nota`) não define o pagamento (`fin_pagto`); a nota entra com `pagtoPendente` e vai para uma fila. Membro antigo sem a chave = liberado.
- **Compra a prazo:** um lançamento por item da nota, cada um com suas parcelas; "Parcelar a nota" dá a todos os itens as mesmas datas. Sem vencimento, o padrão é 30/60/90 sem entrada. A condição do fornecedor nunca sobrescreve parcelas já definidas.
- **Número da NF:** `nfKey()` compara só os dígitos sem zeros à esquerda; `nfJaLancada` avisa duplicata. Compra sem NF ganha número interno `INT-0001`.
- **Impostos no custo da nota:** entram ICMS-ST, FCP-ST, IPI, frete, seguro e outras despesas, item a item. O ICMS normal **não** entra (já está no preço). `extrasSuspeito` quase sempre é item não lido no PDF, não imposto.
- **Padrão de compra:** o produto tem `uni` (g, ml, un, kg, L) e uma embalagem opcional (`embNome` + `embQtd`). `lmQtdNaUnidade` converte a quantidade da nota; se não consegue, o custo não atualiza e a linha mostra o aviso âmbar que abre `lmPadraoCompraModal`. **Salvar a nota nunca altera `ins.uni`.** A embalagem "só nesta nota" fica na linha (`r.embLanc`). Cada linha vinculada mostra o seletor de embalagem (`lmEmbBloco`: a lembrada, **unidade avulsa** = embalagem de 1 gravada como `embQtd:1`, e "Outra embalagem…") e a quantidade que entra no estoque antes de lançar; `lmEmbAviso` sugere a unidade avulsa quando o `uCom` da nota não bate com a embalagem lembrada ou a nota é troca/bonificação (#152). Escolher na linha nunca muda o produto.
- **Bonificação e troca:** valor 0 com `tipoNota`, sem mudar o preço de compra do produto. Bonificação entra no estoque com custo zero; troca entra pelo custo médio e dá saída do devolvido.
- **Dados do negócio (#104):** as perguntas da antiga anamnese (imóvel, utilidades, equipamentos, marketing, sócios, funcionários…) ficam em Configurações → Dados do negócio (`DN_SECOES`), abertas pelo clique no logo ou no nome do restaurante no rodapé do menu (sem nome, o rodapé mostra "Completar cadastro"). Não há assistente nem nada que abra sozinho. Cada seção tem o seu Salvar e grava só o que mudou (`dnAplica`, listas registro por registro pelo `id`); a Lidera edita as mesmas seções em Cadastro do cliente → Dados do negócio (`dnAdminGravar`, com trava em `atualizado_em`).
- **Login e boas-vindas (#61):** o login, o Esqueci e a Definir nova senha ficam em 2 colunas no computador (`authHTML`): a arte à esquerda vem de `LOGIN_ARTE`, o único ponto para trocar a imagem e a frase (hoje uma foto provisória de banco de imagens em `assets/login-arte-*.webp`, com um véu azul por cima; a pasta `assets/` é publicada pelo `pages.yml` e copiada pelo `preview_build.py`); no celular, só o formulário. O fluxo de autenticação não mudou. Depois do login como cliente, as boas-vindas em 3 passos (`ETAPAS_INICIO`: Produtos → Fichas e CMV → Financeiro, as primeiras etapas da liberação gradual de módulos da #20) abrem sozinhas uma vez por pessoa e **só em conta nova** (`contaNova()`: sem lançamentos, fichas nem movimentos de estoque; conta que já usa o Flow não vê, nem o membro novo da Equipe dela) (`DB.boasVindas[<id do login>]` e `flow_boasvindas:<id>` no aparelho), só com os passos das áreas que a pessoa acessa. Nenhum módulo é bloqueado por elas.
- **Folha:** encargos (`fe_`) e rescisão são despesa real e ficam mesmo quando se remove o colaborador; só os salários (`fn_`) saem.

### DRE e metas

- 13 grupos padrão da planilha-modelo do PLL (Receita, CMV, Mão-de-Obra, Encargos Sociais, Benefícios, Impostos, Despesas Prediais, Terceiros, Utilidades, Publicidade, Materiais, Despesas Gerais, Despesas Financeiras).
- **7 centros da referência PLL:** CMV ≤ 30%, CMO ≤ 25%, Fixas ≤ 15%, Impostos ≤ 8%, Taxas de cartão ≤ 3%, Marketing 2 a 5%, Manutenção 1 a 2%, Lucro ≥ 15%. A régua é ajustável por cliente: leia sempre por `reguaCentros()`/`reguaLucro()`, nunca pelas constantes.
- **Dashboard:** uma tela sem rolagem no computador. Os números vêm de `dashCentros` (o mesmo do DRE). O Ponto de Equilíbrio fica no Financeiro (aba própria, #402), não como bloco do Dashboard; exceção pedida pelo Founder em 15/12/2026 (#400): no card da Meta, cada pessoa pode escolher a Meta Base pelo equilíbrio (CMV do último mês fechado). Blocos removidos a pedido não voltam sem pedido.
- **Compra da semana:** semana de **terça a segunda**; meta = vendido na semana anterior × CMV alvo, fixa a semana inteira. A regra é igual à do painel de controle comercial da Lidera: **se um mudar, os dois mudam juntos.**
- Metas de faturamento são digitadas por mês, com os nomes **Meta Base**, **Meta de Referência** e **Super Meta** (#137; as chaves gravadas continuam `minimo`, `realista`, `desafiador`, e os rótulos saem de `META_NOME`). O Dashboard acompanha a de Referência. Dias de funcionamento e feriados descontam do ritmo diário.
- **Meta repetida (#136):** o mês de hoje sem meta recebe a do último mês com meta (até 12 meses para trás; os meses vazios do meio ficam vazios), gravada com a marca "repetida de <mês de origem>" (`m.repetida`), quando alguém com o Financeiro completo abre o Dashboard ou Parâmetros › Metas (`metasRepetirMesAtual`, de propósito fora do `normData`). Nunca sobrescreve, não inventa meta sem nenhum mês com meta e editar tira a marca.

### Fichas técnicas e produtos

- 5 unidades oficiais: `gr`, `ml`, `un`, `kg`, `lt`. Não troque a convenção.
- Quantidade de ingrediente na ficha é sempre na **unidade-base** (g, ml, un). Bebida em garrafa é cadastrada em ml ou L, nunca em "un".
- Preparado = insumo com `tipo:'preparado'` (sub-receita com rendimento). Com `estocavel:true` vira subproduto: tem estoque próprio e a venda baixa o subproduto, não o bruto.
- **Porção** é só conversão (`porcaoBase` na unidade-base). Estoque, custo e lançamentos continuam na unidade do preparado.
- **Revenda:** produto com `revenda:true` gera uma ficha espelho travada; dose de bebida usa só `f.revDose`. Use `fRev(f)` para saber se a ficha é espelho.
- Trocar a unidade entre dimensões (kg ↔ un) exige converter as receitas (`insConvCheck`). Apagar ingrediente em uso pergunta pelo substituto e deixa lápide em `DB.insApagados`.
- Canais de delivery (até 3) em `fin.canais`, com preço por canal em `ficha.precos[id]`. Balcão não é canal.

### Estoque

- O saldo é resultado do **livro** `DB.estoqueMov` (kardex). Função central: `estMov(tipo,insumoId,q,opts)`; desfazer por origem: `estReverter(origem,refId)`. Custo médio ponderado em `ins.cmp`.
- **`estAplicaSaldo` é o único caminho para mexer em saldo.** Mexer em `estoqueAtual` ou `estoquePor` à mão desalinha o total e os armazéns.
- **Registre a entrada da compra ANTES de atualizar `ins.preco/qtd`**, senão o custo médio anterior vira o preço novo.
- Saldo negativo só avisa, nunca bloqueia (a importação do PDV não pode travar).
- Armazéns (`fin.armazens`, sempre com `principal`) são opcionais. Transferência, requisição para a cozinha, produção e retorno ao principal passam pelo livro.
- Na Posição, valores em dinheiro só aparecem com `podeVerValores()`.
- Chaves internas das abas: a aba **Posição** é `contagem`; a **Contagem física** é `contar`.

### NF-e (Sefaz)

- **Regra de ouro: nada vira lançamento sozinho.** A nota entra na caixa "Notas recebidas da Sefaz" e alguém do fiscal clica em "Revisar e lançar" (`nfeRevisar`), que abre a mesma tela de lançamento já preenchida.
- O vínculo item → produto é aprendido no lançamento (`fin.nfeCodigos`).
- A consulta à Sefaz roda fora das Edge Functions, numa automação separada. A ciência da nota só vale até 10 dias da emissão.

### Buffet

- Mapa do Buffet (cubas, preço por kg, CMV por cuba), Buffet do dia, Semana e Relatório.
- Regra da consultoria: CMV ideal de 30% e regra 80/20 (80% dos itens com CMV ≤ 30%).
- Método A/B/C/D em `bdDiaCalc`: A teórico, B o que o cliente comeu, C real (B + descarte), D com o almoço da equipe. Dia passado guarda o custo de quando foi digitado.

### PDV e integrações de venda

- **Receita = o que entrou no caixa, por dia e por meio:** um lançamento por (dia, meio), com chave de idempotência por integração. Vendas por prato vão para `vendasPendentes` e são baixadas ao abrir "Baixa por vendas", casando por `codPdv` ou nome da ficha.
- Cancelamento depois de contado é estornado. O dia do negócio é ajustado pelo relógio de cada PDV.
- Cliente que já digitava a receita à mão fica duplicado quando a integração liga: confira antes de ligar.
- Flow PDV: app isolado do Flow (tabelas, sessão e service worker só em `/pdv/`), com livro de eventos só de inclusão. **Não pode impactar os clientes atuais do Flow.**

### Equipe, checklists, POPs e formação

- Membro da equipe em `DB.equipe[]`, com setores (`m.setores`) e permissões (`m.sub`). Membro antigo sem `sub` = tudo liberado dentro das áreas dele.
- Checklists: o foco é a **folha impressa** mensal para preencher à mão.
- POPs: novo documento padrão entra em `POP_DEFAULTS` e sobe `_popsV` nos dois pontos de `viewPops`.
- Formação: catálogo único com vídeos do YouTube (nocookie) num player dentro do app.

### Consultoria (admin)

- **Início do painel (hub, 03/12/2026):** o login de admin/consultor abre em `adminModo='inicio'` (`hubHTML`): cards amplos para Gestão de projetos, Clientes, Educação (só a Lidera, abre a Formação), Uso e Configurações (`adminConfigHTML`), sobre o fundo orbital (`#adminScreen.hub-on`). Saudação com o primeiro nome do perfil (`hubPrimeiroNome`: `PERFIL.nome`, senão o e-mail antes do @). Abrir um cliente pelo painel e o F5 com cliente aberto não passam pelo hub. No preview: `?painel=inicio`.
- **Barra canônica do painel (03/12/2026):** TODAS as telas do painel (Início, Gestão, Clientes, Educação/Formação, Uso, Configurações e Consultores) usam a mesma barra presa no topo (`admTopoHTML` em `[data-adm-top]`, redesenhada por `admTopoRender`): Voltar · marca "Flow" (leva ao Início) · Gestão de projetos, Clientes, Educação (só a Lidera), Uso, Configurações · claro/escuro · Sair. Embaixo vêm o cabeçalho da página (`admCabHTML(título, subtítulo, ações, seção)`) e a faixa de submenu da página (`#admin_modo.adm-sub`). Tela nova do painel usa esse trio e navega por `admIr('<tela>')` (que guarda o histórico); nunca um cabeçalho ou botão de voltar próprio. Voltar (`admVoltar`): com cliente aberto volta à lista; senão, à tela anterior do painel (`ADM_PILHA`); sem histórico, ao Início. `tools/smoke/hub-lidera.mjs` confere que a barra é a mesma (itens, posição e altura) em todas as telas.
- **Endereço do painel (#417):** cada tela do painel tem endereço, no mesmo padrão do app do cliente: `#/painel` (Início), `#/painel/gestao/{lista|etapas|agenda|tarefas|gantt}`, `#/painel/clientes`, `#/painel/clientes/<id>[/<aba>]` (aba = `dados`, `cadastro`, `projeto`, `tarefas`, `reunioes`), `#/painel/uso`, `#/painel/configuracoes[/consultores]` e `#/painel/educacao`. `painelLer`/`painelHashDe` (puras, `tools/testes/painel-rotas.test.mjs`) convertem; `painelSync` acompanha a tela (chamado por `admTopoRender`, `renderAdminMain` e `renderGestao`) e `painelAplica` abre a tela do endereço no F5, no link colado e no voltar/avançar do navegador (`popstate`). Id inexistente, endereço desconhecido ou sem permissão (Educação e Consultores só para a Lidera) caem no Início. O Voltar da barra usa `history.back()` quando a entrada anterior é do painel (`painelVoltaHist`); sem ela, a `ADM_PILHA`. Filtros da Gestão NÃO entram no endereço (ficam em `flow_gp`). Tela nova do painel entra em `PNL_SLUG`/`PNL_TELA_DO_SLUG`. `tools/smoke/painel-rotas.mjs` confere.
- **Visual do painel (03/12/2026):** as três telas do painel (`#adminScreen`, `#consScreen`, `#formAdminScreen`) têm a classe `adm-fundo`: fundo orbital e cartões de vidro (`.card`, `.gp-stat`, `.client-card`, `.kpi`). Cartão dentro de cartão e cartões do kanban ficam sólidos para ler bem. O topo do Início tem 3 colunas: saudação | semana ISO em destaque (`isoSemana`) no meio de uma rosca com as semanas do ano já percorridas, ex.: 49 de 53 (`hubTempoHTML`) | calendário do mês começando no domingo, com seletores de mês e ano, ‹ › e "Hoje" (`hubCalHTML`, `hubCalNav`, `hubCalVai`; a navegação troca só o miolo do cartão). **Tema do painel:** chave própria `flow_theme_painel`, escuro por padrão (`temaPainel()`, aplicado em `showAdmin` e no botão da barra `admTema`); ao abrir o app de um cliente volta o tema do app (`temaApp()`). `applyTheme(t,true)` aplica sem gravar.
- **Gestão de projetos, rolagem (03/12/2026):** no computador (> 640 px) a área de dados de cada visão fica numa caixa `[data-gp-rol]` que `gpRolAjusta()` dimensiona até o fim da tela: a página fica parada e a caixa rola (cabeçalho da tabela preso; no kanban, cada coluna rola com o título fixo). No celular a página rola normalmente. A Lista é paginada (`GP.pp` = 25/50/100, `GP_PAG`; filtro novo volta à página 1). Visão nova da Gestão põe o conteúdo dentro de `[data-gp-rol]`. **Filtros no topo (#438, substitui a barra lateral do #417):** no computador não há barra lateral. Uma caixa só no topo (`.gp-tool`), no padrão de Financeiro › Lançamentos: 1ª fileira com as visões, a busca, a Ordem e o Exportar; 2ª fileira (`#gp_frow`) com os filtros em chips "Rótulo: valor" (`mselHTML` com `rot`, rótulo curto em `GP_ROT_CURTO`; ids `gpf_<campo>`), o contador, "Limpar filtros" e a contagem; 3ª fileira (`#gp_bar2`, só na visão Tarefas) com a fileira da Tarefas, que `gpTarefasHTML` põe ali em vez de numa caixa própria. Os indicadores do topo ficam numa linha baixa (valor + rótulo; o complemento vai no `title`) e os avisos em faixa fina (`.gp-aviso`). No celular continua a folha de baixo (`#gp_side`, `.gp-lay.sheet-on`) aberta pelo botão "Filtros", com "Ver N clientes" para fechar. Filtro novo entra em `chaves` e no `filtros` do `renderGestao`. `tools/smoke/gestao-filtros.mjs` confere. No preview: `?painel=gestao&clientes=40`. `tools/smoke/gestao-rolagem.mjs` confere.
- **Cobrança pela ata (#432):** a regra de prazo das demandas que nascem da reunião tem como **âncora a data de envio da ata** (`t.ataEnvio`, campo da demanda; o modo reunião grava a data da reunião; demanda antiga sem `ataEnvio` continua com o prazo que tem). Dias úteis = segunda a sexta (feriado conta). Do cliente: D+1 e D+3 aparecem em "Cobrar hoje"; de D+3 em diante fica "Na pauta" da próxima reunião; passou a reunião seguinte ao envio e continua aberta (no máximo D+10) vira "Bloqueio não resolvido" e sai do fluxo do dia (bloco recolhido no fim da visão Tarefas, fora das atrasadas). Nossa: prazo 1 dia útil antes da próxima reunião, sem reunião marcada D+5. **Marcos e estado são calculados na hora** (`gpMarcos`, `gpCobrarEstado`, `gpOpEstado`; `diasUteisSoma/Antes/Entre`), nunca gravados: o que fica gravado é só `ataEnvio`, o prazo da demanda (cliente D+3, nossa pela regra) e `dependeDe`. Filtro "Cobrança do cliente" (`GP.cob`: `hoje|pauta|bloqueio`) na fileira de filtros do topo. **Depende de** (`t.dependeDe`, uma demanda do mesmo cliente): nunca em ciclo (`gpDepCiclo`), a demanda mostra "Aguarda: …" enquanto a outra está aberta. O texto do `#gr_prazos` (`gpReuniaoPrazosTexto`) explica a regra com as datas da reunião aberta. `tools/testes/cobrar.test.mjs` e `tools/smoke/gp-cobrar.mjs` conferem; no preview, `?painel=gestao&clientes=40` traz uma demanda de cada situação (`flowSemearGestao(hoje)` refaz a semeadura com outro dia).
- **Gantt, indicadores e gráficos da cobrança (#432):** a 5ª visão da Gestão (`GP.view==='gantt'`, `#/painel/gestao/gantt`) mora em `src/js/consultoria/06-gestao-de-projetos-gantt-indicadores.js`: uma linha por cliente e uma barra por demanda (do `ataEnvio` até o prazo; cliente em dourado, nossa em azul, bloqueio em vermelho), marcos D+1 e D+3, reuniões, hoje e seta de "Depende de"; a janela é de 7 semanas (3 para trás) e rola de lado só dentro da caixa `[data-gp-rol]` (`.gp-gt-sc`), com a tabela alternativa em "Ver como tabela". Os 6 indicadores (`gpIndicadoresHTML`, `kpiSecHTML` com os `.gp-stat`; clicar filtra: os três primeiros pelo filtro `cob`, os três de taxa abrem as concluídas) e os 3 gráficos (ranking de cumprimento, tendência semanal de 8 semanas, idade dos bloqueios) saem das funções puras `gpIndicadores` e `gpGanttModelo` (`tools/testes/gantt.test.mjs`), calculadas na hora; a única coisa gravada é a data de conclusão (`feitoEm`) da demanda e da subtarefa. Cumprimento do cliente = concluída até D+3 (últimas 4 semanas); nossas no prazo = concluída antes da reunião seguinte ao envio (sem reunião, até D+5); tempo de resolução = média de dias úteis do envio à conclusão. `tools/smoke/gp-gantt.mjs` confere.
- Painel admin com a lista de clientes e o cockpit de Gestão de Projetos (Plano de Guerra por etapas, reuniões, demandas). O CRM fica fora do `dados` do cliente, porque o cliente não pode ver as anotações internas.
- Cliente-grupo: dono com várias unidades vira uma linha extra com `dados._grupo=true`.
- Demos: organizações com `dados._demo=true`, fora da contagem de clientes.
- **Uso do Flow (#82):** `usoReg(acao,tela)` põe na fila uma linha de `app_uso` a cada tela nova (gancho no fim de `go()` e na troca de aba) e nas ações-chave (`salvar_lancamento`, `contagem`, `baixa_vendas`, `leitura_ia`); `usoFlush` manda em lote (30 s, 50 na fila, ao sair da aba). Só grava com banco e cliente na própria organização; falha do insert desliga em silêncio. Ação-chave nova entra com `usoReg('<acao>','<tela>')` no caminho de sucesso e em `USO_ACOES`. O painel é Painel Lidera › 📈 Uso (`usoRender`). SQL em `supabase/uso-setup.sql`.

## Armadilhas conhecidas

- `python3 -m http.server` puro quebra o app (`SyntaxError`) porque manda `text/html` sem `charset=utf-8`. Use `tools/serve.py`.
- Não sirva arquivos direto de pasta do Google Drive (`PermissionError`).
- Com o painel do navegador escondido, `innerWidth` vale 0 e `ehMobile()` vira true. Fixe o tamanho da janela antes de testar o layout do computador.
- Captura headless com `--window-size=375` não emula celular. Use a emulação do Playwright (`tools/smoke`).
- `html{scroll-behavior:smooth}`: desligue antes de `scrollTo` para capturar a tela.
- Especificidade de CSS: um seletor mais específico fora do `@media` vence a regra do `@media`. Repita o seletor completo dentro dele.
- `input` dentro de flex estoura a tela sem `width:0;flex:1 1 0;min-width:0`.
- Valor unitário aceita até 4 casas: use `parseNumBR`/`fmtUnitInput`, não a máscara de centavos.
- Mapeamento de colunas de planilha por `includes`: `'nf'` casaria com "Informações". Termos curtos só como cabeçalho inteiro.
- O mesmo fornecedor com dois nomes separa listas de boletos, saldos de permuta e CNPJ. Ainda não há unificação.
- Nunca rode varredura SQL pesada (`jsonb_array_elements` em todas as organizações) na produção. O banco é pequeno e trava. Auditoria de dados é feita offline, em cópia de backup.
- O mesmo projeto Supabase também atende outros apps da Lidera. Mudança global de banco, de plano ou de autenticação afeta todos.

## Integrações (só os nomes; detalhes fora do repo)

- **Supabase:** Postgres, Auth, Storage (anexos) e Edge Functions.
- **Leitor de notas por IA:** Edge Function `ler-nota` (Gemini). Exige usuário logado.
- **Flow API v1:** Edge Function `flow-api` (`POST /v1/vendas`, `GET /v1/fichas`, `GET /v1/resumo`), com token por restaurante. Reenviar a mesma `chave` substitui a venda do dia. O `/v1/resumo` é soma simples, não o DRE.
- **NF-e Sefaz:** `nfe-sync` + automação de consulta.
- **PDVs e ERPs de venda:** `suitable-sync`, `takeat-sync`, `cardapioweb-sync`, `mpi-sync`, `instadelivery-webhook`.
- **Bancos:** `banco-sync` (API direta e OFX).
- **Cadastro de usuários:** `criar-cliente`, `criar-membro`.
- **Anexos:** `anexos-limpar` (limpeza agendada).
- **Google Agenda e Meet:** reuniões da Gestão de Projetos.
- **Bibliotecas por CDN:** supabase-js, pdf.js (DANFE e Plano de Guerra) e xlsx.

## O que nunca fazer

- Gravar no banco de produção para testar.
- Fazer merge sem testar no preview, ou publicar sem o OK de um dos dois responsáveis.
- Pôr segredo, nome de cliente, dado pessoal ou achado de segurança no repo, em issue ou em PR.
- Mudar dados de um restaurante sem o OK dele e sem backup antes.
- Criar função no banco ou na Edge Function que devolva certificado, chave privada ou qualquer segredo.
- Imprimir chave de integração no chat ou em log.
- Trocar `dbDaOrg` por `emptyDB()` ao abrir uma organização.
- Converter em massa dados de clientes (produtos, unidades, revendas). O dono decide item a item.

## Como pedir ajuda ao Claude neste repo

- Diga a tela e o fluxo (ex.: "Lançamentos → Notas da Sefaz → Revisar e lançar") e o que você esperava ver.
- Peça para o Claude criar a branch e o PR, e testar no preview com o print de 390 px.
- Você testa no link do preview do PR e, se estiver certo, clica em Merge ou diz ao Claude que pode subir (veja "Trabalho em equipe", passo 7).
- O Claude não grava no banco de produção, não faz deploy de Edge Function e não mexe em segredo.

## Como revisar mudança de permissão ou de dado

- O preview já abre com um restaurante fictício completo (`tools/preview_mock.js`): estoque com livro, contagens, requisições e produção; fichas; financeiro de 3 meses; folha; buffet. Teste em cima dele e acrescente lá o que a sua tela precisar.
- No link de preview (ou no `tools/serve.py`), use o botão **Simular**: troque o perfil (Dono, cada nível da Equipe ou Personalizado, com setores) e monte cenários de dados (restaurante com setores, produtos em pacote ou caixa). Nada vai para o banco.
- O perfil passa pelo mesmo código do login de membro. Não cole comandos no console para trocar permissão: use o painel ou `flowSim` (veja `tools/README.md`).
- O painel existe só no preview. O `index.html` não ganha nada dele, e `tools/smoke/simulacao.mjs` confere isso.
- Regras do servidor (RLS, Edge Functions, gravação na nuvem) não são simuladas.
