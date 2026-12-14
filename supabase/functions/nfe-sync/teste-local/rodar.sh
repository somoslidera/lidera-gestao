#!/bin/bash
# Teste local da nfe-sync com mais de um CNPJ (#320). Precisa de Docker, Deno e openssl. Não fala com a produção.
# Sobe Postgres + PostgREST descartáveis, roda a função da main (antiga) e a deste diretório (nova) e apaga tudo no fim.
set -euo pipefail
cd "$(dirname "$0")"
RAIZ="$(git rev-parse --show-toplevel)"
ANTIGA="$(mktemp -d)/nfe-sync-main.ts"
# "antiga" = a nfe-sync como estava publicada em 09/12/2026 (antes de #320); BASE=<commit> troca a referência
git show "${BASE:-fed3a37}:supabase/functions/nfe-sync/index.ts" > "$ANTIGA"
limpar() { docker rm -f nfe320-db nfe320-rest >/dev/null 2>&1 || true; docker network rm nfe320 >/dev/null 2>&1 || true; }
trap limpar EXIT
limpar
docker network create nfe320 >/dev/null
docker run -d --name nfe320-db --network nfe320 -e POSTGRES_PASSWORD=teste -p 127.0.0.1:55432:5432 postgres:15-alpine >/dev/null
for i in $(seq 1 30); do docker exec nfe320-db pg_isready -U postgres >/dev/null 2>&1 && break; sleep 1; done
sleep 1
docker exec -i nfe320-db psql -q -v ON_ERROR_STOP=1 -U postgres < schema.sql
docker run -d --name nfe320-rest --network nfe320 -p 127.0.0.1:53000:3000 \
  -e PGRST_DB_URI=postgres://authenticator:teste@nfe320-db:5432/postgres -e PGRST_DB_SCHEMAS=public \
  -e PGRST_DB_ANON_ROLE=anon -e PGRST_JWT_SECRET=segredo-de-teste-local-com-32-caracteres-ou-mais \
  public.ecr.aws/supabase/postgrest:v16.6 >/dev/null
sleep 2
deno run -A --no-check roteiro.ts "$RAIZ" "$ANTIGA"
