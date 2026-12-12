-- Radar de clientes: schema `radar` · 12/12/2026
-- ⚠ AINDA NÃO APLICADO. Antes: ensaio transacional (BEGIN … ROLLBACK numa chamada só) e OK do Founder (Adventure)
--   e do responsável técnico da Lidera.
--
-- Para que serve: juntar num lugar só o que se sabe de cada cliente pelas três fontes do radar (skill lid-radar-01,
--   somoslidera/lidera-automacoes): reuniões (anotações do Gemini), grupos de WhatsApp e o próprio Flow. Com isso,
--   placar, promessas e "clientes em silêncio" viram consulta, e não planilha.
--
-- O que NÃO entra aqui: transcrição, mensagem bruta, áudio, nome ou telefone de contato. Só o que foi EXTRAÍDO e
--   MASCARADO (textos curtos, com limite de tamanho) e os números. O bruto fica fora do banco, no Drive da Lidera.
--
-- Quem grava: só o papel radar_ingest (a skill, rodada pela gestão). O app, o cliente e o anon não leem nem gravam.
--   Fase 2: views em public com security_invoker e leitura por eh_admin()/uso_pode_ler(org) para um painel no Flow.
-- Não confundir com o papel radar_leitura que já existe no banco (lê organizacoes; achado de segurança em aberto):
--   este arquivo não usa nem altera esse papel.
--
-- Regras de modelagem (guardrail):
--   - O que vai ser agrupado é coluna com lista fechada (check), nunca texto livre.
--   - Número desconhecido não é gravado (a linha não existe); zero só quando foi medido zero.
--   - Casamento de nome com cliente por semelhança fica conferido = false até uma pessoa confirmar (regra R1).
--   - Total derivado é VIEW.

create schema if not exists radar;
comment on schema radar is 'Radar de clientes (lid-radar-01): fatos extraídos e mascarados de reuniões, grupos e Flow. Sem dado bruto.';
revoke all on schema radar from public, anon, authenticated;

-- Papel de escrita da skill. Nasce sem login; login e senha são definidos à parte pelo admin, fora do repo.
do $$ begin
  if not exists (select 1 from pg_roles where rolname = 'radar_ingest') then
    create role radar_ingest nologin;
  end if;
end $$;
grant usage on schema radar to radar_ingest;

-- 1. Cliente: a identidade que liga as três fontes. Prospect existe sem organização no Flow.
create table if not exists radar.cliente (
  id            uuid primary key default gen_random_uuid(),
  nome          text not null check (char_length(nome) between 1 and 120),
  org_id        uuid references public.organizacoes(id) on delete set null,
  segmento      text check (segmento in ('buffet','a_la_carte','delivery','pizzaria','lanchonete','padaria','marmita','bar','misto')),
  cidade_uf     text check (char_length(cidade_uf) <= 80),
  situacao      text not null default 'prospect'
                  check (situacao in ('prospect','ativo','pausado','encerrado','nao_cliente')),
  observacao    text check (char_length(observacao) <= 500),
  criado_em     timestamptz not null default now(),
  atualizado_em timestamptz not null default now()
);
create unique index if not exists cliente_org_unico on radar.cliente (org_id) where org_id is not null;

-- 2. Apelidos: como o cliente aparece em cada fonte ("PLL | Restaurante Demo", "Sócio 1 - Restaurante Demo"…).
create table if not exists radar.cliente_alias (
  id          bigint generated always as identity primary key,
  cliente_id  uuid not null references radar.cliente(id) on delete cascade,
  fonte       text not null check (fonte in ('reuniao','whatsapp','flow','crm','outro')),
  alias       text not null check (char_length(alias) between 1 and 200),
  alias_norm  text generated always as (lower(btrim(alias))) stored,
  conferido   boolean not null default false,
  criado_em   timestamptz not null default now(),
  unique (fonte, alias_norm)
);

-- 3. Rodada: cada execução da skill, para saber de onde e quando veio cada fato.
create table if not exists radar.rodada (
  id             bigint generated always as identity primary key,
  fonte          text not null check (fonte in ('reuniao','whatsapp','flow')),
  periodo_ini    date not null,
  periodo_fim    date not null check (periodo_fim >= periodo_ini),
  executada_em   timestamptz not null default now(),
  ferramenta     text not null check (char_length(ferramenta) between 1 and 60),
  modelo         text check (char_length(modelo) <= 60),
  itens_lidos    integer check (itens_lidos >= 0),
  itens_gravados integer check (itens_gravados >= 0),
  observacao     text check (char_length(observacao) <= 1000)
);

-- 4. Evento: uma unidade de fonte. Reunião = 1 evento; grupo de WhatsApp = 1 evento por mês; Flow = 1 evento por mês.
--    ref_externa identifica a origem sem dado pessoal (id do arquivo no Drive, hash do grupo + mês, org + mês).
create table if not exists radar.evento (
  id              bigint generated always as identity primary key,
  rodada_id       bigint not null references radar.rodada(id),
  fonte           text not null check (fonte in ('reuniao','whatsapp','flow')),
  ref_externa     text not null check (char_length(ref_externa) between 1 and 200),
  cliente_id      uuid references radar.cliente(id) on delete set null,
  data            date not null,
  estagio         text check (estagio in ('diagnostico_venda','onboarding','acompanhamento','renovacao',
                                          'marketing','treinamento','interno','outro')),
  resultado_venda text check (resultado_venda in ('fechou','nao_fechou','pendente')),
  duracao_min     integer check (duracao_min >= 0),
  resumo          text check (char_length(resumo) <= 600),
  criado_em       timestamptz not null default now(),
  unique (fonte, ref_externa),
  check (resultado_venda is null or estagio = 'diagnostico_venda')
);
create index if not exists evento_cliente_data on radar.evento (cliente_id, data desc);

-- 5. Achado: o que foi extraído de um evento (texto curto, mascarado).
create table if not exists radar.achado (
  id         bigint generated always as identity primary key,
  evento_id  bigint not null references radar.evento(id) on delete cascade,
  tipo       text not null check (tipo in ('pedido_flow','pdv','dor','objecao','risco','aprendizado')),
  tema       text check (tema in ('estoque','nota_fiscal','ficha_tecnica','integracao','dre','fluxo_caixa','cmv',
                                  'relatorio','acesso','metas','conciliacao','usabilidade','outro')),
  natureza   text check (natureza in ('bug','melhoria','nova_funcao','integracao','duvida_uso')),
  texto      text not null check (char_length(texto) between 1 and 400),
  criado_em  timestamptz not null default now(),
  check (tipo <> 'pedido_flow' or (tema is not null and natureza is not null))
);
create index if not exists achado_evento on radar.achado (evento_id);
create index if not exists achado_tipo_tema on radar.achado (tipo, tema);

-- 6. Promessa: um pedido ao Flow que alguém se comprometeu a entregar. O status muda com o tempo, por isso fica
--    numa tabela à parte: "entregue" exige prova (o evento que confirmou ou a issue fechada).
create table if not exists radar.promessa (
  id                   bigint generated always as identity primary key,
  achado_id            bigint not null unique references radar.achado(id) on delete cascade,
  situacao             text not null default 'aberta' check (situacao in ('aberta','entregue','descartada')),
  evidencia_evento_id  bigint references radar.evento(id) on delete set null,
  issue_url            text check (char_length(issue_url) <= 300 and issue_url like 'https://github.com/%'),
  atualizado_em        timestamptz not null default now(),
  check (situacao <> 'entregue' or evidencia_evento_id is not null or issue_url is not null)
);

-- 7. Sistemas citados (PDV, delivery, maquininha…): nome canônico e categoria, para contar por cliente.
create table if not exists radar.sistema_citado (
  evento_id  bigint not null references radar.evento(id) on delete cascade,
  sistema    text not null check (char_length(sistema) between 1 and 80),
  categoria  text not null check (categoria in ('pdv','delivery','pagamento','planilha','erp_financeiro','ia','banco','outro')),
  primary key (evento_id, sistema)
);

-- 8. Métrica mensal por cliente. A origem diz quem afirmou o número: o cliente em reunião, o Flow ou o grupo.
--    O que foi dito em reunião aponta para o evento. Número que ninguém apurou não vira linha.
create table if not exists radar.metrica (
  id           bigint generated always as identity primary key,
  cliente_id   uuid not null references radar.cliente(id) on delete cascade,
  competencia  date not null check (extract(day from competencia) = 1),
  metrica      text not null check (metrica in ('faturamento','cmv_pct','margem_liquida_pct','resultado','lancamentos',
                                               'dias_sem_receita','notas_automaticas_pct','mensagens_grupo','reunioes')),
  valor        numeric not null,
  origem       text not null check (origem in ('dito_em_reuniao','flow','whatsapp')),
  evento_id    bigint references radar.evento(id) on delete set null,
  rodada_id    bigint not null references radar.rodada(id),
  criado_em    timestamptz not null default now(),
  unique (cliente_id, metrica, competencia, origem),
  check (origem <> 'dito_em_reuniao' or evento_id is not null),
  check (metrica not like '%_pct' or valor between -100 and 1000)
);

-- Para casar nome com organização sem dar à skill leitura de organizacoes (o JSON do ERP): só id, nome e situação.
create or replace function radar.orgs_para_casar() returns table (id uuid, nome text, status text)
language sql stable security definer set search_path to 'public' as $$
  select o.id, o.nome, o.status from public.organizacoes o;
$$;
revoke all on function radar.orgs_para_casar() from public, anon, authenticated;
grant execute on function radar.orgs_para_casar() to radar_ingest;

-- Views (security_invoker: respeitam a RLS das tabelas de baixo).
create or replace view radar.v_ultimo_contato as
  select c.id as cliente_id, c.nome, c.situacao, e.fonte, max(e.data) as ultimo, current_date - max(e.data) as dias
  from radar.cliente c join radar.evento e on e.cliente_id = c.id
  group by c.id, c.nome, c.situacao, e.fonte;

create or replace view radar.v_promessas_abertas as
  select p.id as promessa_id, e.cliente_id, a.tema, a.natureza, a.texto, e.data as prometida_em,
         current_date - e.data as dias_em_aberto
  from radar.promessa p join radar.achado a on a.id = p.achado_id join radar.evento e on e.id = a.evento_id
  where p.situacao = 'aberta';

create or replace view radar.v_eventos_sem_cliente as
  select fonte, ref_externa, data, estagio from radar.evento where cliente_id is null;

alter view radar.v_ultimo_contato      set (security_invoker = true);
alter view radar.v_promessas_abertas   set (security_invoker = true);
alter view radar.v_eventos_sem_cliente set (security_invoker = true);

-- Privilégios e RLS de TODAS as tabelas e views do schema. Default privileges do Supabase podem dar ALL a anon e
-- authenticated em objeto novo; um GRANT só soma, então o REVOKE vem antes.
do $$
declare t text;
begin
  foreach t in array array['cliente','cliente_alias','rodada','evento','achado','promessa','sistema_citado','metrica'] loop
    execute format('alter table radar.%I enable row level security', t);
    execute format('alter table radar.%I force row level security', t);
    execute format('revoke all on radar.%I from public, anon, authenticated', t);
    if exists (select 1 from pg_roles where rolname = 'n8n_service') then
      execute format('revoke all on radar.%I from n8n_service', t);
    end if;
    execute format('grant select, insert, update on radar.%I to radar_ingest', t);
    execute format('drop policy if exists %I on radar.%I', t || '_ingest', t);
    execute format('create policy %I on radar.%I for all to radar_ingest using (true) with check (true)', t || '_ingest', t);
  end loop;
  -- reprocessar um evento apaga e regrava os achados e sistemas dele
  grant delete on radar.achado, radar.sistema_citado to radar_ingest;
  foreach t in array array['v_ultimo_contato','v_promessas_abertas','v_eventos_sem_cliente'] loop
    execute format('revoke all on radar.%I from public, anon, authenticated', t);
    if exists (select 1 from pg_roles where rolname = 'n8n_service') then
      execute format('revoke all on radar.%I from n8n_service', t);
    end if;
    execute format('grant select on radar.%I to radar_ingest', t);
  end loop;
end $$;
grant usage, select on all sequences in schema radar to radar_ingest;

-- conferência: RLS ligada e forçada, 1 policy por tabela, authenticated e anon sem nada, radar_ingest sem TRUNCATE
select c.relname, c.relkind, c.relrowsecurity as rls, c.relforcerowsecurity as forcada,
       (select count(*) from pg_policies p where p.schemaname = 'radar' and p.tablename = c.relname) as policies,
       has_table_privilege('authenticated', c.oid, 'SELECT') as auth_sel,
       has_table_privilege('anon', c.oid, 'SELECT') as anon_sel,
       has_table_privilege('radar_ingest', c.oid, 'TRUNCATE') as ingest_trunc,
       c.reloptions
from pg_class c join pg_namespace n on n.oid = c.relnamespace
where n.nspname = 'radar' and c.relkind in ('r','v') order by c.relkind, c.relname;
