-- cópia do esquema de produção (09/12/2026) só das tabelas que a nfe-sync usa
create role anon nologin; create role authenticated nologin; create role service_role nologin bypassrls;
create role authenticator login password 'teste' noinherit; grant anon, authenticated, service_role to authenticator;
create table public.organizacoes (id uuid primary key, nome text, dados jsonb default '{}');
create table public.perfis (id uuid primary key, papel text, org_id uuid);
create table public.banco_conexoes (org_id uuid, banco text, cert_validade date, ativo boolean default true);
create table public.nfe_integracoes (
  org_id uuid not null, cnpj text not null, cuf_autor integer default 26 not null, cert_pem text, key_pem text,
  cert_validade date, ativo boolean default true not null, ciencia_auto boolean default true not null,
  ult_nsu text default '000000000000000' not null, max_nsu text, proxima_em timestamptz, ultimo_sync timestamptz,
  ultimo_erro text, log jsonb default '[]' not null, criado_em timestamptz default now() not null,
  nsus_pendentes jsonb default '[]' not null,
  constraint nfe_integracoes_pkey primary key (org_id));
create table public.nfe_recebidas (
  org_id uuid not null, chave text not null, nsu text, status text default 'nova' not null, fornecedor text, cnpj_emit text,
  nnf text, serie text, dh_emi timestamptz, valor numeric, n_itens integer, resumo jsonb, nota jsonb, xml text,
  eventos jsonb default '[]' not null, ciencia_em timestamptz, ciencia_cstat text, lancado_em timestamptz, lancado_por text,
  lancamento_ids jsonb, motivo text, recebido_em timestamptz default now() not null, atualizado_em timestamptz default now() not null,
  constraint nfe_recebidas_pkey primary key (org_id, chave));
create index nfe_recebidas_org_status on public.nfe_recebidas (org_id, status, dh_emi desc);
alter table public.nfe_integracoes enable row level security; alter table public.nfe_recebidas enable row level security;
grant usage on schema public to anon, authenticated, service_role;
grant all on all tables in schema public to service_role;
alter default privileges in schema public grant all on tables to service_role;
