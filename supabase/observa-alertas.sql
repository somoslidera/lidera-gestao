-- Flow Observa: urgências (issue #287, spec #283) · 10/12/2026
-- ⚠ AINDA NÃO APLICADO. Só roda na produção com o OK do Founder (Adventure) e do responsável técnico da Lidera,
--   depois de um ensaio em transação revertida.
--
-- observa_limites: um limite por tipo de urgência, editável sem deploy (a decisão pura tem os mesmos padrões;
--   tipo ausente aqui usa o padrão do código). Mudar 'valor' muda quando o alerta dispara.
-- observa_alertas: cada alerta registrado (a fatia 5, #288, grava e envia; aqui a ação 'vigiar' só simula e lê
--   esta tabela para o silêncio de 2 h). chave = deduplicação: a mesma chave não sai de novo antes de silencio_min.
--
-- Quem grava: só a função (chave de serviço). Quem lê: limites e alertas da carteira, só o admin; alerta de um
--   restaurante, o admin e o consultor da carteira (public.uso_pode_ler). O admin pode editar os limites.
-- Depende de public.eh_admin() e public.uso_pode_ler() (uso-setup.sql, aplicado em 08/12/2026).

create table if not exists public.observa_limites (
  tipo          text primary key check (tipo in ('erro_usuarios', 'erro_volume', 'salvar_falha', 'destaque_sem_uso', 'ia_falha_seq')),
  valor         integer not null check (valor > 0),
  janela_min    integer not null default 60  check (janela_min >= 0 and janela_min <= 1440),
  silencio_min  integer not null default 120 check (silencio_min >= 0 and silencio_min <= 10080),
  ativo         boolean not null default true,
  descricao     text    check (descricao is null or char_length(descricao) <= 300),
  atualizado_em timestamptz not null default now()
);
comment on table public.observa_limites is 'Flow Observa (#287): limites das urgências, um por tipo. Editável sem deploy.';

insert into public.observa_limites (tipo, valor, janela_min, silencio_min, descricao) values
  ('erro_usuarios',    3, 60, 120, 'O mesmo erro de tela em N ou mais usuários na janela'),
  ('erro_volume',     20, 60, 120, 'N ou mais erros de tela num restaurante na janela'),
  ('salvar_falha',     3, 60, 120, 'N ou mais falhas de gravação na nuvem numa organização na janela'),
  ('destaque_sem_uso',11,  0, 1440, 'Cliente em destaque sem nenhum uso até a hora N, em dia útil (uma vez por dia)'),
  ('ia_falha_seq',     3, 60, 120, 'As N leituras de nota pela IA mais recentes da janela, todas com falha')
on conflict (tipo) do nothing;

create table if not exists public.observa_alertas (
  id           bigint generated always as identity primary key,
  tipo         text        not null check (tipo in ('erro_usuarios', 'erro_volume', 'salvar_falha', 'destaque_sem_uso', 'ia_falha_seq')),
  org_id       uuid        references public.organizacoes(id) on delete cascade,
  chave        text        not null check (char_length(chave) between 1 and 200),
  texto        text        not null check (char_length(texto) between 1 and 4000),
  criado_em    timestamptz not null default now(),
  enviado_em   timestamptz,
  status       text        not null default 'aberto' check (status in ('aberto', 'issue', 'resolvido')),
  issue_numero integer     check (issue_numero is null or issue_numero > 0)
);
comment on table public.observa_alertas is 'Flow Observa (#287): urgências registradas. Grava só a função flow-observa.';
create index if not exists observa_alertas_chave_idx on public.observa_alertas (chave, criado_em desc);
create index if not exists observa_alertas_criado_idx on public.observa_alertas (criado_em desc);

-- RLS ligada e forçada; os privilégios padrão do schema public dão ALL a anon e authenticated: revogar antes de conceder.
alter table public.observa_limites enable row level security;
alter table public.observa_limites force row level security;
alter table public.observa_alertas enable row level security;
alter table public.observa_alertas force row level security;
revoke all on public.observa_limites from public, anon, authenticated;
revoke all on public.observa_alertas from public, anon, authenticated;
grant select, update on public.observa_limites to authenticated;
grant select on public.observa_alertas to authenticated;

drop policy if exists observa_limites_sel on public.observa_limites;
drop policy if exists observa_limites_upd on public.observa_limites;
create policy observa_limites_sel on public.observa_limites for select to authenticated using (public.eh_admin());
create policy observa_limites_upd on public.observa_limites for update to authenticated using (public.eh_admin()) with check (public.eh_admin());

drop policy if exists observa_alertas_sel on public.observa_alertas;
create policy observa_alertas_sel on public.observa_alertas for select to authenticated
  using (case when org_id is null then public.eh_admin() else public.uso_pode_ler(org_id) end);

-- conferência: RLS forçada nas duas; authenticated lê as duas, edita só limites, não grava alertas; anon nada; 5 limites
select c.relname as tabela, c.relrowsecurity as rls, c.relforcerowsecurity as forcada,
       has_table_privilege('authenticated', c.oid, 'SELECT') as auth_sel, has_table_privilege('authenticated', c.oid, 'INSERT') as auth_ins,
       has_table_privilege('authenticated', c.oid, 'UPDATE') as auth_upd, has_table_privilege('authenticated', c.oid, 'DELETE') as auth_del,
       has_table_privilege('anon', c.oid, 'SELECT') as anon_sel,
       (select string_agg(policyname || ':' || cmd, ',' order by policyname) from pg_policies where schemaname = 'public' and tablename = c.relname) as policies,
       (select count(*) from public.observa_limites) as limites
from pg_class c where c.oid in ('public.observa_limites'::regclass, 'public.observa_alertas'::regclass) order by 1;
