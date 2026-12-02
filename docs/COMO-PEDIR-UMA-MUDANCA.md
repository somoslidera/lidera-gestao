# Como eu peço uma mudança no Flow agora

Uma página só. Você não precisa saber programar: o Claude faz a parte técnica, e você **testa** e **aprova**.

## O que mudou

- O Flow agora mora **neste repositório** (`somoslidera/lidera-gestao`). A pasta "Ágil Disc" do Drive vira **só consulta**: não edite mais por lá.
- Ninguém publica direto. Toda mudança vira um **PR**: um pedido de mudança com link de teste.
- **Quando você clica em Merge, a mudança vai para o ar** em `flow.somoslidera.com.br` em uns 2 minutos.

## Uma vez só: preparar a pasta

Abra o Claude Code numa pasta fora do Drive (por exemplo, `~/Code`) e cole:

> Clone o repositório `somoslidera/lidera-gestao` em `~/Code/lidera-gestao` e leia o `CLAUDE.md` dele. A partir de agora, todo trabalho no Flow é feito nesta pasta, e não no Drive.

Depois disso, abra o Claude sempre dentro de `~/Code/lidera-gestao`.

## Primeiro: que tipo de pedido é este?

Todo pedido, de cliente, da equipe ou nosso, começa como uma **issue** no GitHub: a tela, o que acontece hoje e o que deveria acontecer. Depois, ache o tipo na tabela. O tipo decide quanto cuidado o pedido precisa antes de ir para o ar.

| Tipo | Exemplo | Caminho | Prazo |
|---|---|---|---|
| **A. Quebrou no ar** | tela trava, valor errado, cliente parado | Achar a causa antes de mexer → teste automático que mostra o erro → correção mínima → PR → preview rápido → Merge. Se piorar, **Revert** (veja abaixo). | horas |
| **B. Ajuste pequeno** | texto, botão, cor, ícone, uma tela, sem mexer em dado | O passo a passo abaixo: branch → PR → preview → Merge. | mesmo dia |
| **C. Melhoria média** | regra nova dentro de um módulo (ex.: um cálculo do Estoque) | Issue bem descrita (etiqueta `ready-for-agent`) → o Claude escreve primeiro o teste automático e depois a mudança → PR com a etiqueta `homologar` → **quem pediu testa** no preview e comenta "homologado" → Merge. | 1 a 3 dias |
| **D. Funcionalidade grande** | várias telas, muda como o dado é salvo, muda permissões | Conversa de decisão antes de codar (perguntas e respostas registradas) → protótipo no preview, se a tela ainda estiver incerta → especificação → vários tickets pequenos → um PR por ticket, cada um homologado. | semanas |
| **E. Visual, tema ou pedido de um cliente** | cores, layout, "o restaurante X quer…" | **Nunca uma versão do código só para um cliente:** vira parâmetro, tema ou permissão que liga e desliga. Depois segue o caminho B, C ou D, conforme o tamanho. | conforme o tamanho |
| **F. Banco, Edge Function, senha ou segurança** | tabela nova, chave, integração, falha de segurança | **Só com a Adventure** (veja "O que fica com a Adventure"). Segurança nunca vai em issue nem em PR. | com janela combinada |

Na dúvida entre dois tipos, escolha o mais cuidadoso. Se mexe em dinheiro, em dado de cliente ou em permissão, é no mínimo **C**.

> Este roteiro faz parte do EPIC #167 (Flow pronto para o lançamento). A pista rápida da branch `homolog` (link fixo de teste para vários ajustes pequenos juntos) está em decisão lá. Enquanto isso, o ajuste pequeno segue o passo a passo abaixo.

## Toda vez que quiser mudar algo

**1. Peça ao Claude.** Diga a tela, o que acontece hoje e o que você quer. Modelo para colar:

> Quero mudar [tela, ex.: Financeiro → Lançamentos → Notas da Sefaz]. Hoje acontece [o que acontece]. Quero que [o que deveria acontecer]. Siga o CLAUDE.md: crie uma branch, faça a mudança, teste no preview sem banco, abra o PR e me mande o link do PR, o link do preview e o print em 390 px.

**2. Receba os três links.** O Claude cria a branch, faz a mudança, testa e abre o PR. Ele te devolve:
- o link do PR (`github.com/somoslidera/lidera-gestao/pull/…`);
- o link do preview (`<nome-da-branch>.flow-preview.pages.dev`), que leva uns 2 minutos para ficar pronto e também aparece num comentário do Cloudflare dentro do PR;
- o print da tela no celular (390 px).

**3. Teste no link do preview.** É o Flow com a mudança, mas **sem banco**: ele abre num restaurante de demonstração e nada do que você fizer ali chega aos clientes. Teste no computador e no celular.
- Não ficou bom? Diga ao Claude o que falta. Ele corrige no mesmo PR, e o preview se atualiza sozinho.

**4. Aprove.** Ficou certo? Abra o link do PR e clique no botão verde **Merge pull request** e depois em **Confirm merge**.
- Se aparecer "This branch is out-of-date", clique antes em **Update branch** e espere o preview terminar.

**5. Confira no ar.** Depois de uns 2 minutos, recarregue `flow.somoslidera.com.br` e veja a mudança funcionando. Quem já está com o Flow aberto recebe a versão nova ao recarregar.

## Deu problema depois do merge?

No PR que entrou, clique em **Revert** e depois em **Merge**. O Flow volta a ser como era antes. Avise a Adventure.

## O que fica com a Adventure

- Mudança em **Edge Function** (o código entra pelo PR, mas o deploy é feito depois, à parte), no **SQL** ou no **banco**.
- Qualquer coisa que precise de **senha, chave ou certificado**.
- **Problema de segurança:** nunca em issue nem em PR, porque o repositório é público. Fale direto com a Adventure.

## Regras rápidas

- Nada de nome de cliente, dado pessoal, senha ou chave no PR. O repositório é público.
- Sem teste no preview, sem Merge.
- Mudança de tela sempre com print do celular.
