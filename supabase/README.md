# supabase/: back-end do Flow

O código das Edge Functions do projeto `flow` passa a morar aqui, no git, em vez do Drive e do próprio Supabase (decisão D1 do Marco 0).

## De onde veio

Cada `functions/<nome>/index.ts` foi baixado em **26/11/2026** da versão **publicada** no Supabase (Management API, só leitura). Por isso o que está aqui é exatamente o que está rodando hoje.

| Função | Versão publicada | Gateway exige JWT? |
|---|---|---|
| `flow-api` | 27 | não (token por restaurante, `flow_api_keys`) |
| `ler-nota` | 39 | **sim** |
| `criar-cliente` | 27 | não (confere no código que é admin) |
| `anexos-limpar` | 5 | não (`x-cron`) |
| `cofre` | publicada em 08/12/2026; a ação `conferir` e o campo `destino` entram no deploy depois deste PR | não (token do link na página `/enviar/`; ações de admin conferem o JWT e o papel no código) |
| `nfe-sync` | baixada do painel em **09/12/2026** (#320); o #322 muda a função | não (JWT do usuário conferido no código, ou `x-cron` da automação) |
| `flow-observa` | publicada em 19/12/2026 (report diário do Flow Observa, #285/#286; `salvar-fundo` fora dos erros, #455; `salvar-medida` fora de tudo, #474) | não (`x-cron`) |
| `deeliv-sync` | publicada em 10/12/2026 (integração do MPi Delivery / Deeliv; agenda em `deeliv-setup.sql`) | não (JWT do usuário conferido no código, ou `x-cron` da automação) |
| `pdvlegal-sync` | publicada em 17/12/2026 (integração do PDV Legal; agenda em `pdvlegal-setup.sql`) | não (JWT do usuário conferido no código, ou `x-cron` da automação) |

As outras funções do Flow continuam fora do git por enquanto e entram nos próximos PRs do Marco 0: `banco-sync`, `suitable-sync`, `takeat-sync`, `cardapioweb-sync`, `mpi-sync`, `instadelivery-webhook` e `criar-membro`. As funções do Lidera Hub e do Lidera Social, que dividem o mesmo projeto, não fazem parte deste repo.

## Regras

- **Revisão de segurança antes de entrar no repo.** Função nova, ou mudança em quem pode chamar o quê, só entra depois de alguém conferir: quem chama, com qual `orgId` e com qual papel (dono, membro da equipe, consultor, admin). O repo é público, então um problema encontrado vai direto aos responsáveis, nunca para issue ou PR.
- **Nenhum valor de segredo no código.** Tudo vem de `Deno.env.get(...)`, configurado em *Edge Functions → Secrets* no painel do Supabase.
- Mudou uma função? O PR traz o código, e o deploy acontece **depois** do merge, a partir da `main`:
  ```bash
  supabase functions deploy <nome> --project-ref fvcbxorfstqqeewocxkf --use-api --no-verify-jwt
  # exceção: ler-nota é publicada COM verificação de JWT (sem --no-verify-jwt)
  ```
- Antes do deploy, confira que a versão publicada ainda é a do git, para não sobrescrever uma mudança feita direto no painel:
  ```bash
  supabase functions download <nome> --project-ref fvcbxorfstqqeewocxkf --use-api --workdir /tmp/conferir
  diff /tmp/conferir/supabase/functions/<nome>/index.ts supabase/functions/<nome>/index.ts
  ```

## SQL

- `nfe-multi-cnpj-1.sql` e `nfe-multi-cnpj-2.sql` (#320): NF-e com mais de um CNPJ por restaurante. **Ordem:** fase 1 (aditiva, a `nfe-sync` antiga segue funcionando) → deploy da `nfe-sync` nova → conferir que as consultas de hora em hora seguem andando → fase 2 (troca a chave primária; com a função antiga no ar, a ação `config` dela para). Teste local, sem produção: `bash supabase/functions/nfe-sync/teste-local/rodar.sh` (Docker, Deno e openssl).
- `uso-setup.sql`: tabela `app_uso` do registro de uso (#82), aplicada em 08/12/2026, com o job de retenção de 12 meses.
- `observa-setup.sql`: tabela `observa_reports` do Flow Observa (#285). Aplicada em 09/12/2026. Secrets da função `flow-observa`: `OBSERVA_CRON_SECRET` (obrigatório); opcionais `OBSERVA_DESTAQUE_ORG` (id do cliente em destaque) e `OBSERVA_LINK` (link do painel); para a entrega (#286), `OBSERVA_WEBHOOK_URL` (fluxo do n8n que manda no WhatsApp) e `OBSERVA_GITHUB_TOKEN` + `OBSERVA_GITHUB_REPO` (onde a ação `conferir` abre o alerta de report não entregue). A decisão pura fica em `functions/flow-observa/decisao.mjs` e é testada por `tools/testes/observa.test.mjs`.
- `observa-envio.sql`: registro da entrega em `observa_reports` e os jobs `observa_report` (7h30) e `observa_conferir` (8h15), que chamam a função pelo `pg_net` com o segredo no Vault (#286). **Ainda não aplicado.**
- `observa-alertas.sql`: urgências do Flow Observa (#287): `observa_limites` (um limite por tipo, editável sem deploy, o admin pode alterar) e `observa_alertas` (alertas registrados, para o silêncio de 2 h). A ação `vigiar` da `flow-observa` só simula; o envio é a #288. **Ainda não aplicado.**
- `cofre-setup.sql`: tabelas `cofre_links` e `cofre_envios` (RLS ligado, sem políticas: só a função lê) e o bucket privado `cofre`. Secrets da função `cofre`: `COFRE_CHAVE` (32 bytes em base64, gerar com `openssl rand -base64 32`), `COFRE_INFISICAL_CLIENT_ID`, `COFRE_INFISICAL_CLIENT_SECRET`, `COFRE_INFISICAL_PROJECT_ID`, `COFRE_INFISICAL_PATH`; opcionais `COFRE_INFISICAL_ENV` (padrão `prod`), `COFRE_SITE`, `COFRE_AVISO_URL`. Sem os três `COFRE_INFISICAL_*` obrigatórios, o admin mostra a faixa "Cofre de destino não configurado". Para reler o estado depois de uma ação (concluir, cancelar link), a ação de admin `conferir` devolve só contagens: envios com conteúdo guardado, por status, arquivos no bucket, links ativos e se o destino está configurado.

O SQL de criação das tabelas ainda está no Drive do responsável técnico. Ele entra num PR próprio do Marco 0. `anexos-setup.sql` já estava aqui.
