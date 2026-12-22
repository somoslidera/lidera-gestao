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

**Como ler as setas:** `A --> B` com o número N quer dizer que o código do módulo A cita N funções ou constantes definidas no módulo B. Quanto maior o número, mais uma mudança em B pode mexer numa tela de A. O bloco abaixo é gerado pelo `tools/arquitetura.py` a partir do `src/` (o `tools/montar.py` também o regrava). Não edite à mão: o teste do mapa (`python3 tools/test_mapa.py`, no check `ida-e-volta`) falha se ele não bater com o código.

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
  m_nucleo -->|13| m_cardapio_producao
  m_nucleo -->|34| m_financeiro
  m_nucleo -->|33| m_compras_estoque
  m_nucleo -->|12| m_consultoria
  m_cardapio_producao -->|54| m_nucleo
  m_cardapio_producao -->|87| m_compras_estoque
  m_financeiro -->|44| m_nucleo
  m_financeiro -->|16| m_cardapio_producao
  m_financeiro -->|38| m_compras_estoque
  m_financeiro -->|12| m_addons
  m_inicio -->|19| m_nucleo
  m_inicio -->|15| m_cardapio_producao
  m_inicio -->|10| m_financeiro
  m_inicio -->|13| m_configuracoes
  m_equipe -->|16| m_nucleo
  m_equipe -->|11| m_compras_estoque
  m_compras_estoque -->|63| m_nucleo
  m_compras_estoque -->|41| m_cardapio_producao
  m_compras_estoque -->|28| m_financeiro
  m_compras_estoque -->|12| m_addons
  m_relatorios -->|10| m_nucleo
  m_relatorios -->|16| m_financeiro
  m_relatorios -->|10| m_configuracoes
  m_configuracoes -->|42| m_nucleo
  m_configuracoes -->|29| m_financeiro
  m_configuracoes -->|19| m_addons
  m_configuracoes -->|11| m_consultoria
  m_addons -->|37| m_nucleo
  m_addons -->|76| m_financeiro
  m_addons -->|26| m_compras_estoque
  m_addons -->|10| m_configuracoes
  m_consultoria -->|47| m_nucleo
```

No desenho, só as setas com 10 nomes ou mais. Todas as ligações, com quantas funções ou constantes de um módulo o outro cita:

| Quem chama | Quem é chamado | Nomes |
|---|---|---:|
| `nucleo` | `cardapio-producao` | 13 |
| `nucleo` | `financeiro` | 34 |
| `nucleo` | `inicio` | 4 |
| `nucleo` | `equipe` | 6 |
| `nucleo` | `compras-estoque` | 33 |
| `nucleo` | `configuracoes` | 5 |
| `nucleo` | `addons` | 1 |
| `nucleo` | `consultoria` | 12 |
| `cardapio-producao` | `nucleo` | 54 |
| `cardapio-producao` | `financeiro` | 6 |
| `cardapio-producao` | `inicio` | 2 |
| `cardapio-producao` | `compras-estoque` | 87 |
| `cardapio-producao` | `configuracoes` | 3 |
| `cardapio-producao` | `consultoria` | 2 |
| `cardapio-producao` | `dados` | 1 |
| `financeiro` | `nucleo` | 44 |
| `financeiro` | `cardapio-producao` | 16 |
| `financeiro` | `inicio` | 4 |
| `financeiro` | `compras-estoque` | 38 |
| `financeiro` | `relatorios` | 2 |
| `financeiro` | `configuracoes` | 3 |
| `financeiro` | `addons` | 12 |
| `financeiro` | `consultoria` | 1 |
| `inicio` | `nucleo` | 19 |
| `inicio` | `cardapio-producao` | 15 |
| `inicio` | `financeiro` | 10 |
| `inicio` | `compras-estoque` | 9 |
| `inicio` | `configuracoes` | 13 |
| `equipe` | `nucleo` | 16 |
| `equipe` | `financeiro` | 1 |
| `equipe` | `compras-estoque` | 11 |
| `equipe` | `configuracoes` | 1 |
| `equipe` | `dados` | 2 |
| `compras-estoque` | `nucleo` | 63 |
| `compras-estoque` | `cardapio-producao` | 41 |
| `compras-estoque` | `financeiro` | 28 |
| `compras-estoque` | `inicio` | 2 |
| `compras-estoque` | `equipe` | 3 |
| `compras-estoque` | `configuracoes` | 3 |
| `compras-estoque` | `addons` | 12 |
| `compras-estoque` | `consultoria` | 5 |
| `relatorios` | `nucleo` | 10 |
| `relatorios` | `cardapio-producao` | 4 |
| `relatorios` | `financeiro` | 16 |
| `relatorios` | `inicio` | 5 |
| `relatorios` | `compras-estoque` | 2 |
| `relatorios` | `configuracoes` | 10 |
| `relatorios` | `addons` | 2 |
| `configuracoes` | `nucleo` | 42 |
| `configuracoes` | `cardapio-producao` | 9 |
| `configuracoes` | `financeiro` | 29 |
| `configuracoes` | `inicio` | 3 |
| `configuracoes` | `compras-estoque` | 8 |
| `configuracoes` | `relatorios` | 3 |
| `configuracoes` | `addons` | 19 |
| `configuracoes` | `consultoria` | 11 |
| `addons` | `nucleo` | 37 |
| `addons` | `cardapio-producao` | 2 |
| `addons` | `financeiro` | 76 |
| `addons` | `compras-estoque` | 26 |
| `addons` | `relatorios` | 3 |
| `addons` | `configuracoes` | 10 |
| `addons` | `consultoria` | 4 |
| `consultoria` | `nucleo` | 47 |
| `consultoria` | `cardapio-producao` | 3 |
| `consultoria` | `financeiro` | 7 |
| `consultoria` | `inicio` | 4 |
| `consultoria` | `compras-estoque` | 8 |
| `consultoria` | `configuracoes` | 7 |
| `consultoria` | `addons` | 5 |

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
