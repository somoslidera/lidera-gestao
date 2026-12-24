# Arquitetura do Flow em dois desenhos

Esta página mostra duas coisas: de onde vem cada tela do Flow e o que acontece entre um commit e o site no ar. O GitHub e o VS Code desenham os blocos `mermaid` direto no Markdown. Só entra aqui o que já é público neste repositório (o código e os workflows). Banco, infraestrutura e riscos ficam fora.

## 1. Módulos do código: de onde vem uma tela

O Flow é um app de uma página só, feito de HTML, CSS e JS puro. O código mora em `src/`, dividido em módulos (`src/js/<módulo>/`, mais `src/css/` e `src/dados/`). O `tools/montar.py` junta os arquivos na ordem de `src/index.parts` e gera o `index.html`, que é o que vai ao ar. Todas as funções ficam no mesmo escopo global, então qualquer módulo pode chamar uma função de outro.

```mermaid
flowchart LR
  src["src/<br/>módulos em src/js, src/css e src/dados"] -->|"tools/montar.py, na ordem de src/index.parts"| index["index.html<br/>montado, fora do git"]
  src -->|"tools/montar.py"| mapa["MAPA.md<br/>cada função com arquivo e linha"]
  src -->|"tools/arquitetura.py"| doc["este desenho"]
  index -->|"navegador do cliente"| tela["telas do Flow"]
```

**Para achar uma tela:** o endereço dela (`#/estoque/contar`, por exemplo) leva à função que a desenha pelo roteador do `nucleo` (`ROTA_SLUG`, `go()`). Busque o nome da função no `MAPA.md`: ele diz o arquivo de `src/` e a linha. O desenho abaixo diz em que módulo ela mora e de quais outros módulos ela depende.

**Como ler as setas:** `A --> B` quer dizer que o código do módulo A cita pelo menos 10 funções ou constantes definidas no módulo B: uma mudança em B pode mexer numa tela de A. O desenho não traz o número exato, porque ele muda em quase todo PR e fazia este arquivo conflitar na `main` (#465). A tabela com todas as ligações e a contagem sai local, no `LIGACOES.md` (rode `python3 tools/montar.py`). O bloco abaixo é gerado pelo `tools/arquitetura.py` a partir do `src/` (o `tools/montar.py` também o regrava). Não edite à mão: o teste do mapa (`python3 tools/test_mapa.py`, no check `ida-e-volta`) falha se ele não bater com o código.

<!-- arquitetura.py: início do bloco gerado. Não edite à mão: rode python3 tools/arquitetura.py -->
```mermaid
flowchart LR
  m_nucleo["<b>nucleo</b><br/>base de tudo: login, salvar na nuvem e mesclagem, roteador e menu, cálculos e ajudantes"]
  m_cardapio_producao["<b>cardapio-producao</b><br/>Fichas técnicas, Engenharia de menu, Buffet, Produção e canais de venda"]
  m_financeiro["<b>financeiro</b><br/>Lançamentos, Contas a Pagar e Receber, Faturamento, meios de recebimento e taxas"]
  m_inicio["<b>inicio</b><br/>Dashboard, filtro de período e boas-vindas"]
  m_equipe["<b>equipe</b><br/>Equipe, Checklists, Descrições de cargo e POPs"]
  m_compras_estoque["<b>compras-estoque</b><br/>Produtos, Estoque, Contagem, Lista de Compras, Controle de CMV e desperdícios"]
  m_relatorios["<b>relatorios</b><br/>DRE"]
  m_configuracoes["<b>configuracoes</b><br/>Parâmetros, Metas, Configurações e Dados do negócio"]
  m_addons["<b>addons</b><br/>Notas da Sefaz, Bancos e integrações de PDV"]
  m_consultoria["<b>consultoria</b><br/>Painel Lidera: Gestão de projetos, Plano de Guerra, Formação e Uso"]
  m_dados["<b>dados</b><br/>textos fixos: cargos, POPs e ícones dos pratos"]
  m_css["<b>css</b><br/>aparência: estilos, celular, tema escuro e impressão (não chama funções)"]
  m_nucleo --> m_cardapio_producao
  m_nucleo --> m_financeiro
  m_nucleo --> m_compras_estoque
  m_nucleo --> m_consultoria
  m_cardapio_producao --> m_nucleo
  m_cardapio_producao --> m_compras_estoque
  m_financeiro --> m_nucleo
  m_financeiro --> m_cardapio_producao
  m_financeiro --> m_compras_estoque
  m_financeiro --> m_addons
  m_inicio --> m_nucleo
  m_inicio --> m_cardapio_producao
  m_inicio --> m_financeiro
  m_inicio --> m_configuracoes
  m_equipe --> m_nucleo
  m_equipe --> m_compras_estoque
  m_compras_estoque --> m_nucleo
  m_compras_estoque --> m_cardapio_producao
  m_compras_estoque --> m_financeiro
  m_compras_estoque --> m_addons
  m_relatorios --> m_nucleo
  m_relatorios --> m_financeiro
  m_relatorios --> m_configuracoes
  m_configuracoes --> m_nucleo
  m_configuracoes --> m_financeiro
  m_configuracoes --> m_addons
  m_configuracoes --> m_consultoria
  m_addons --> m_nucleo
  m_addons --> m_financeiro
  m_addons --> m_compras_estoque
  m_addons --> m_configuracoes
  m_consultoria --> m_nucleo
  m_consultoria --> m_financeiro
  m_consultoria --> m_compras_estoque
```

No desenho, só as setas com 10 nomes ou mais, sem o número (ele muda em quase todo PR). A tabela com todas as ligações e a contagem sai local: rode `python3 tools/montar.py` e abra o `LIGACOES.md`.

Sem ligação com outro módulo: `css`.
<!-- arquitetura.py: fim do bloco gerado -->

## 2. Caminho de uma mudança até a produção

Retrata as regras de hoje do `CLAUDE.md` ("Como uma mudança chega ao ar" e "Agente sem ninguém olhando") e os workflows de `.github/workflows/`. **Merge na `main` é publicação em produção**, e hoje nenhum check bloqueia o merge: a `main` não tem proteção de branch. Quem segura é a homologação feita por uma pessoa.

```mermaid
flowchart TD
  A["1. Branch a partir da main<br/>lidera/tema ou adv/tema<br/><i>Decide: quem programa, pessoa ou agente</i>"]
  B["2. Mudança em src/ e python3 tools/montar.py<br/>commit do src/ com MAPA.md e docs/arquitetura.md<br/><i>Pode falhar: MAPA.md desatualizado ou index.html da raiz no git</i><br/><i>Barra local: pre-push confere o MAPA.md e a demo de cada smoke</i>"]
  C["3. Testes locais antes do PR<br/>node --test tools/testes, smokes do próprio PR, preview local<br/><i>Pode falhar: golden mudou sem explicação, smoke vermelho</i><br/><i>Decide: quem programa</i>"]
  D["4. PR para a main, em rascunho<br/>etiqueta homologar<br/><i>Pode falhar: outro PR aberto na mesma tela, conflito com a main</i><br/><i>Decide: quem programa avisa e combina com o outro lado</i>"]
  subgraph checks["5. Checks no PR, rodam sozinhos"]
    C1["ida-e-volta<br/>workflow Ida e volta do src/<br/>testes do corte, da montagem, do mapa e da lógica de dinheiro<br/><i>Pode falhar: src/ não monta, MAPA.md ou diagrama desatualizado, golden diferente</i>"]
    C2["smokes 1/4, smokes 2/4, smokes 3/4, smokes 4/4 e smokes<br/>workflow Smokes do preview, Playwright no build local<br/><i>Pode falhar: alguma tela quebrou. PR só de .md ou docs/ não roda</i>"]
    C3["Cloudflare Pages<br/>link de preview da branch, sem banco, com o restaurante de demonstração<br/><i>Pode falhar: build do preview</i>"]
  end
  E["6. Sai do rascunho<br/><i>Decide: quem programa. Agente não tira do rascunho com smoke vermelho</i>"]
  F["7. Homologação no link do preview<br/>celular 390 px e computador, print no PR, comentário homologado<br/><i>Pode falhar: a tela não faz o que foi pedido</i><br/><i>Decide: quem vai usar e homologa</i>"]
  G["8. Merge na main, squash<br/>só com a branch em dia com a main<br/><i>Decide: um dos dois responsáveis. O Claude só faz com ordem explícita na conversa</i>"]
  H["9. Publicar site<br/>workflow pages.yml: montar e publicar no GitHub Pages<br/><i>Pode falhar: montagem ou envio. Decide: CI</i>"]
  I["10. flow.somoslidera.com.br no ar<br/>quem homologou confere a mudança no site<br/>aba aberta segue com o código antigo até recarregar"]
  J["Depois do merge, na main<br/>ida-e-volta e smokes rodam de novo<br/><i>Vermelho: o job main-issue abre a issue main vermelha: smokes</i><br/><i>Decide: a primeira tarefa do dia é consertar</i>"]

  A --> B --> C --> D --> checks
  checks --> E --> F
  F -->|homologado| G
  F -->|"pede ajuste"| B
  G --> H --> I
  G --> J
  J -->|"vermelho: correção em novo PR"| A

  C1 -.->|"informativo: não bloqueia o merge"| E
  C2 -.->|"informativo: não bloqueia o merge"| E
  C3 -->|"o link é onde a homologação acontece"| F
```

### O que bloqueia e o que é informativo

| Passo | Quem decide | Bloqueia o merge? |
|---|---|---|
| `pre-push` (MAPA.md e demo dos smokes) | quem programa | Bloqueia o push na máquina, não o merge. Pula com `--no-verify`. |
| `ida-e-volta` | CI | Não, é informativo. Vermelho quer dizer que o `src/` não monta igual ou que um arquivo gerado está desatualizado: não faça o merge. |
| `smokes 1/4` a `smokes 4/4` e `smokes` | CI | Não, é informativo. O agente não tira PR do rascunho com smoke vermelho; vermelho que já existe na `main` é de outra frente. |
| `Cloudflare Pages` | CI | Não. É o link onde a homologação acontece. |
| Homologação ("homologado" no PR) | quem vai usar | É a barra de verdade: sem ela, não há merge. |
| Merge | um dos dois responsáveis | É a publicação: `Publicar site` roda sozinho em seguida. |
| `main-issue` | CI | Depois do merge. Abre ou fecha a issue "main vermelha: smokes". |

Quando a `main` ganhar proteção de branch (#240), este desenho muda junto.
