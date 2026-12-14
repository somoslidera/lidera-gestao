-- Flow Observa: entrega do report diário e agendamento (issue #286, spec #283) · 09/12/2026
-- ⚠ AINDA NÃO APLICADO. Só roda na produção com o OK do Founder (Adventure) e do responsável técnico da Lidera,
--   depois de um ensaio em transação revertida. Aplicar ANTES de publicar a flow-observa desta versão
--   (ela lê as colunas novas).
--
-- O que faz:
--   1. observa_reports ganha o registro da entrega: quando chegou (enviado_em), a última resposta (envio_status,
--      envio_erro), quantas tentativas, e se a conferência abriu alerta de "não entregue" (alerta_em, alerta_ref).
--   2. private.observa_chamar(acao) chama a flow-observa pelo pg_net, com o segredo lido do Vault na hora.
--      O comando do cron guarda só a chamada, nunca o segredo.
--   3. Dois jobs: 'observa_report' às 7h30 e 'observa_conferir' às 8h15 (Brasília, UTC−3 sem horário de verão).
--
-- Antes de aplicar, o segredo precisa estar no Vault com o MESMO valor de OBSERVA_CRON_SECRET da função
-- (o valor nunca entra neste arquivo nem no chat; criar a partir do cofre):
--   select vault.create_secret('<valor>', 'observa_cron_secret', 'x-cron da flow-observa (#286)');
--
-- Limite conhecido: o pg_cron marca o job como sucesso assim que o pg_net enfileira a chamada; a resposta da
-- função fica em net._http_response por poucas horas. Quem garante que o report chegou é a ação 'conferir'
-- (reenvia e, se ainda falhar, abre uma issue por fora do n8n e do WhatsApp). Se a própria função ou o banco
-- estiverem fora às 8h15, nada avisa: o monitor do n8n (flow_ping a cada 5 min) cobre o banco fora do ar.

alter table public.observa_reports
  add column if not exists enviado_em       timestamptz,
  add column if not exists envio_status     integer,
  add column if not exists envio_erro       text    check (envio_erro is null or char_length(envio_erro) <= 500),
  add column if not exists envio_tentativas integer not null default 0 check (envio_tentativas >= 0),
  add column if not exists alerta_em        timestamptz,
  add column if not exists alerta_ref       text    check (alerta_ref is null or char_length(alerta_ref) <= 300);

-- Schema fora da Data API: o PostgREST só expõe public (e graphql_public). Ninguém além do postgres usa.
create schema if not exists private;
revoke all on schema private from public, anon, authenticated;

create or replace function private.observa_chamar(acao text)
returns bigint
language plpgsql
security definer
set search_path = ''
as $$
declare
  s   text;
  rid bigint;
begin
  if acao not in ('report', 'conferir') then
    raise exception 'observa_chamar: acao inválida (%)', acao;
  end if;
  select decrypted_secret into s from vault.decrypted_secrets where name = 'observa_cron_secret';
  if s is null then
    raise exception 'observa_chamar: segredo observa_cron_secret ausente no Vault';
  end if;
  select net.http_post(
    url := 'https://fvcbxorfstqqeewocxkf.supabase.co/functions/v1/flow-observa',
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-cron', s),
    body := jsonb_build_object('acao', acao),
    timeout_milliseconds := 120000
  ) into rid;
  return rid;
end;
$$;
revoke all on function private.observa_chamar(text) from public, anon, authenticated;

-- cron.schedule com um nome que já existe troca o horário e o comando (não duplica)
select cron.schedule('observa_report',   '30 10 * * *', $c$select private.observa_chamar('report')$c$);
select cron.schedule('observa_conferir', '15 11 * * *', $c$select private.observa_chamar('conferir')$c$);

-- conferência: colunas novas, função fora do alcance do app e os 2 jobs ativos
select
  (select count(*) from information_schema.columns where table_schema = 'public' and table_name = 'observa_reports'
     and column_name in ('enviado_em', 'envio_status', 'envio_erro', 'envio_tentativas', 'alerta_em', 'alerta_ref')) as colunas_novas,
  has_function_privilege('authenticated', 'private.observa_chamar(text)', 'EXECUTE') as auth_exec,
  has_function_privilege('anon', 'private.observa_chamar(text)', 'EXECUTE') as anon_exec,
  (select string_agg(jobname || ' ' || schedule || ' ' || active, ', ' order by jobname) from cron.job where jobname like 'observa_%') as jobs,
  (select count(*) from vault.secrets where name = 'observa_cron_secret') as segredo_no_vault;
