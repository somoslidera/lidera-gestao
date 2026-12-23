-- Painel de saúde da NF-e (issue #435) · 23/12/2026
-- ⚠ AINDA NÃO APLICADO. Só roda na produção com o OK do Founder (Adventure) e do responsável técnico da Lidera,
--   depois de um ensaio em transação revertida. O painel (ação 'saude' da nfe-sync) funciona sem este arquivo;
--   ele só é necessário para o AVISO automático no WhatsApp.
--
-- O que faz:
--   1. nfe_integracoes ganha o último estado registrado do CNPJ (saude_estado: verde | amarelo | vermelho | desligado) e quando
--      (saude_em). É o que impede o aviso de repetir a cada rodada: a função só avisa quando o sinal de agora é
--      diferente do registrado, e só grava o novo estado depois que a mensagem saiu.
--   2. private.nfe_saude_chamar() chama a nfe-sync (ação saude, avisar:true) pelo pg_net, com o segredo lido do Vault
--      na hora. O comando do cron guarda só a chamada, nunca o segredo.
--   3. Um job 'nfe_saude' a cada 15 minutos. Fica FORA do n8n de propósito: o caso de "nenhuma consulta há 3 h" é
--      justamente quando a automação de consulta parou, e quem vigia não pode ser quem parou.
--
-- Antes de aplicar:
--   · o segredo precisa estar no Vault com o MESMO valor de NFE_SAUDE_SECRET da função (#552). É um segredo só
--     desta chamada: a nfe-sync o aceita apenas na ação saude, e o NFE_CRON_SECRET da automação de consulta não
--     muda. O valor nunca entra neste arquivo nem no chat; gerar num script e gravar nos dois lados:
--       select vault.create_secret('<valor>', 'nfe_saude_secret', 'x-cron da ação saude da nfe-sync (#552)');
--   · a nfe-sync nova precisa estar publicada (ela lê estas colunas só na ação saude, e sem elas apenas não avisa);
--   · a nfe-sync precisa do secret OBSERVA_WEBHOOK_URL (o mesmo fluxo do n8n que entrega o report do Flow Observa).
--     Sem ele a função não grava o estado e avisa na resposta; o aviso sai assim que o destino existir.
--   · extensões pg_cron e pg_net já existem (observa-envio.sql).

alter table public.nfe_integracoes
  add column if not exists saude_estado text check (saude_estado is null or saude_estado in ('verde', 'amarelo', 'vermelho', 'desligado')),
  add column if not exists saude_em     timestamptz;

create schema if not exists private;
revoke all on schema private from public, anon, authenticated;

create or replace function private.nfe_saude_chamar()
returns bigint
language plpgsql
security definer
set search_path = ''
as $$
declare
  s   text;
  rid bigint;
begin
  select decrypted_secret into s from vault.decrypted_secrets where name = 'nfe_saude_secret';
  if s is null then
    raise exception 'nfe_saude_chamar: segredo nfe_saude_secret ausente no Vault';
  end if;
  select net.http_post(
    url := 'https://fvcbxorfstqqeewocxkf.supabase.co/functions/v1/nfe-sync',
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-cron', s),
    body := jsonb_build_object('acao', 'saude', 'avisar', true),
    timeout_milliseconds := 120000
  ) into rid;
  return rid;
end;
$$;
revoke all on function private.nfe_saude_chamar() from public, anon, authenticated;

-- cron.schedule com um nome que já existe troca o horário e o comando (não duplica)
select cron.schedule('nfe_saude', '*/15 * * * *', $c$select private.nfe_saude_chamar()$c$);

-- conferência (esperado: colunas_novas = 2, auth_exec e anon_exec = false, job ativo, segredo_no_vault = 1)
select
  (select count(*) from information_schema.columns where table_schema = 'public' and table_name = 'nfe_integracoes'
     and column_name in ('saude_estado', 'saude_em')) as colunas_novas,
  has_function_privilege('authenticated', 'private.nfe_saude_chamar()', 'EXECUTE') as auth_exec,
  has_function_privilege('anon', 'private.nfe_saude_chamar()', 'EXECUTE') as anon_exec,
  (select string_agg(jobname || ' ' || schedule || ' ' || active, ', ') from cron.job where jobname = 'nfe_saude') as job,
  (select count(*) from vault.secrets where name = 'nfe_saude_secret') as segredo_no_vault;
