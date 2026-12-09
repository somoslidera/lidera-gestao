-- Flow Observa: reports guardados (issue #285, spec #283) · 08/12/2026
-- ⚠ AINDA NÃO APLICADO. Só roda na produção com o OK do Founder (Adventure) e do responsável técnico da Lidera,
--   depois de um ensaio em transação revertida. A função flow-observa só grava aqui na ação 'report' (o 'simular' não grava).
--
-- O que guarda: o report diário e, nas próximas fatias, as leituras da IA. Uma linha por report.
--   tipo: 'diario' | 'semanal' | 'mensal' | 'profunda'   periodo_ini/periodo_fim: a janela lida
--   org_id: só quando o report é de um restaurante (leitura profunda); o diário é da carteira toda (org_id nulo)
--   texto: o que foi (ou seria) enviado; modelo e tokens: só nas leituras da IA
--   numeros: o resumo em números que gerou o texto (para a aba Saúde)
--
-- Quem grava: só a função (chave de serviço, que ignora a RLS). Ninguém grava, altera ou apaga pelo app.
-- Quem lê: o report da carteira toda (org_id nulo), só o admin; o de um restaurante, o admin e o consultor da carteira
--   (public.uso_pode_ler, de uso-setup.sql). O cliente não lê.
--
-- Depende de public.uso_pode_ler() (uso-setup.sql, já aplicado em 08/12/2026) e de public.eh_admin().

create table if not exists public.observa_reports (
  id           bigint generated always as identity primary key,
  tipo         text        not null check (tipo in ('diario', 'semanal', 'mensal', 'profunda')),
  periodo_ini  timestamptz not null,
  periodo_fim  timestamptz not null check (periodo_fim > periodo_ini),
  org_id       uuid        references public.organizacoes(id) on delete cascade,
  texto        text        not null check (char_length(texto) between 1 and 20000),
  numeros      jsonb,
  modelo       text        check (modelo is null or char_length(modelo) <= 60),
  tokens_entrada integer   check (tokens_entrada is null or tokens_entrada >= 0),
  tokens_saida   integer   check (tokens_saida is null or tokens_saida >= 0),
  criado_em    timestamptz not null default now()
);
comment on table public.observa_reports is 'Flow Observa (#283): reports diários e leituras da IA. Grava só a função flow-observa.';

-- um report por tipo, período e restaurante (o diário da carteira tem org_id nulo): rodar de novo não duplica
create unique index if not exists observa_reports_unico
  on public.observa_reports (tipo, periodo_ini, coalesce(org_id, '00000000-0000-0000-0000-000000000000'::uuid));
create index if not exists observa_reports_criado_idx on public.observa_reports (criado_em desc);

alter table public.observa_reports enable row level security;
-- FORCE: sem ele, o dono da tabela ignora a própria RLS. A função usa a chave de serviço (bypassrls) e continua gravando.
alter table public.observa_reports force row level security;
-- Os privilégios padrão do schema public dão ALL a anon e authenticated em toda tabela nova; um GRANT só soma.
revoke all on public.observa_reports from public, anon, authenticated;
grant select on public.observa_reports to authenticated;

drop policy if exists observa_reports_sel on public.observa_reports;
create policy observa_reports_sel on public.observa_reports for select to authenticated
  using (case when org_id is null then public.eh_admin() else public.uso_pode_ler(org_id) end);

-- conferência (authenticated: só SELECT; anon: nada; 1 policy de leitura)
select c.relrowsecurity as rls, c.relforcerowsecurity as forcada,
       has_table_privilege('authenticated', c.oid, 'SELECT') as auth_sel, has_table_privilege('authenticated', c.oid, 'INSERT') as auth_ins,
       has_table_privilege('authenticated', c.oid, 'UPDATE') as auth_upd, has_table_privilege('authenticated', c.oid, 'DELETE') as auth_del,
       has_table_privilege('authenticated', c.oid, 'TRUNCATE') as auth_trunc, has_table_privilege('anon', c.oid, 'SELECT') as anon_sel,
       (select string_agg(policyname || ':' || cmd, ',') from pg_policies where schemaname = 'public' and tablename = 'observa_reports') as policies
from pg_class c where c.oid = 'public.observa_reports'::regclass;
