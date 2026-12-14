-- Registro de uso do Flow (issue #82) · 01/12/2026
-- ✓ APLICADO em produção em 08/12/2026, com o OK do Founder (Adventure) e do responsável técnico da Lidera, depois de ensaio em transação revertida.
-- Rodar de novo é seguro: if not exists, create or replace, drop policy if exists e cron.schedule pelo nome.
-- O front já convive com a tabela ausente: se o insert falhar, ele para de tentar na sessão, em silêncio.
--
-- O que grava: uma linha por troca de tela e por ação-chave (salvar lançamento, contagem, baixa por vendas, leitura de nota pela IA).
-- Colunas: organização, usuário (auth.uid), tela (ex.: "estoque/contar"), ação, categoria do aparelho ("celular · Safari") e data.
-- NÃO grava IP, localização, texto digitado nem valores. O front manda em lote (a cada 30 s, ao sair da aba ou com 50 na fila).
--
-- Quem grava: só o próprio usuário (user_id = auth.uid()), só na organização dele (perfis.org_id) ou numa unidade que ele administra
-- (organizacoes.consultor_id = ele, sendo cliente). Admin e consultor não gravam: o front também não manda quando eles entram no cliente.
-- Quem lê: admin (eh_admin) e o consultor da carteira (organizacoes.consultor_id = ele, com papel consultor). O cliente não lê.
-- Ninguém altera nem apaga pelo app (sem policy de update/delete). Retenção: 12 meses (job no fim).
--
-- Depende de public.eh_admin() e public.minha_org(), as mesmas de anexos-setup.sql.

create table if not exists public.app_uso (
  id           bigint generated always as identity primary key,
  org_id       uuid        not null references public.organizacoes(id) on delete cascade,
  user_id      uuid        not null default auth.uid() references auth.users(id) on delete cascade,
  tela         text        not null check (char_length(tela) between 1 and 60),
  acao         text        not null default 'abrir' check (char_length(acao) between 1 and 40),
  dispositivo  text        check (dispositivo is null or char_length(dispositivo) <= 40),
  criado_em    timestamptz not null default now()
);
comment on table public.app_uso is 'Uso do Flow por tela e ação (issue #82). Sem dado pessoal além do usuário; retenção 12 meses.';

-- painel: por organização e período; por usuário; e a limpeza por data
create index if not exists app_uso_org_criado_idx  on public.app_uso (org_id, criado_em desc);
create index if not exists app_uso_user_criado_idx on public.app_uso (user_id, criado_em desc);
create index if not exists app_uso_criado_idx      on public.app_uso (criado_em);

create or replace function public.uso_pode_gravar(p_org uuid) returns boolean
language sql stable security definer set search_path to 'public' as $$
  select exists (
    select 1 from public.organizacoes o
    join public.perfis p on p.id = auth.uid()
    where o.id = p_org
      and p.papel = 'cliente'
      and (o.id = public.minha_org() or o.consultor_id = auth.uid()));
$$;
revoke all on function public.uso_pode_gravar(uuid) from public, anon;
grant execute on function public.uso_pode_gravar(uuid) to authenticated;

create or replace function public.uso_pode_ler(p_org uuid) returns boolean
language sql stable security definer set search_path to 'public' as $$
  select public.eh_admin() or exists (
    select 1 from public.organizacoes o
    join public.perfis p on p.id = auth.uid()
    where o.id = p_org and p.papel = 'consultor' and o.consultor_id = auth.uid());
$$;
revoke all on function public.uso_pode_ler(uuid) from public, anon;
grant execute on function public.uso_pode_ler(uuid) to authenticated;

alter table public.app_uso enable row level security;
-- FORCE: sem ele, o dono da tabela ignora a própria RLS. (O job de retenção roda como postgres, que tem bypassrls; continua apagando.)
alter table public.app_uso force row level security;
-- Os privilégios padrão do schema public dão ALL (inclusive UPDATE, DELETE e TRUNCATE) a anon e authenticated em toda tabela nova.
-- Um GRANT só soma; por isso o REVOKE inclui authenticated antes de devolver só SELECT e INSERT.
revoke all on public.app_uso from public, anon, authenticated;
grant select, insert on public.app_uso to authenticated;

drop policy if exists app_uso_ins on public.app_uso;
drop policy if exists app_uso_sel on public.app_uso;
-- criado_em vem do aparelho (o lote sai até 30 s depois do clique): aceita só até 2 dias para trás e 10 min para a frente
create policy app_uso_ins on public.app_uso for insert to authenticated
  with check (user_id = auth.uid()
              and public.uso_pode_gravar(org_id)
              and criado_em > now() - interval '2 days'
              and criado_em < now() + interval '10 minutes');
create policy app_uso_sel on public.app_uso for select to authenticated
  using (public.uso_pode_ler(org_id));

-- conferência (authenticated deve ter só SELECT e INSERT; anon, nada)
select count(*) as linhas from public.app_uso;
select c.relrowsecurity as rls, c.relforcerowsecurity as forcada,
       has_table_privilege('authenticated', c.oid, 'SELECT') as auth_sel, has_table_privilege('authenticated', c.oid, 'INSERT') as auth_ins,
       has_table_privilege('authenticated', c.oid, 'UPDATE') as auth_upd, has_table_privilege('authenticated', c.oid, 'DELETE') as auth_del,
       has_table_privilege('authenticated', c.oid, 'TRUNCATE') as auth_trunc, has_table_privilege('anon', c.oid, 'SELECT') as anon_sel
from pg_class c where c.oid = 'public.app_uso'::regclass;
select policyname, cmd from pg_policies where schemaname = 'public' and tablename = 'app_uso' order by 1;

-- Retenção de 12 meses (combinada em 08/12/2026): job diário no pg_cron, às 3h30 UTC.
-- cron.schedule com o mesmo nome atualiza o job existente, então rodar de novo não duplica.
select cron.schedule('app_uso_retencao', '30 3 * * *', $$delete from public.app_uso where criado_em < now() - interval '12 months'$$);
select jobname, schedule from cron.job where jobname = 'app_uso_retencao';
