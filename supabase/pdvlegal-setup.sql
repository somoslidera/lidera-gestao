-- pdvlegal-sync · agenda a sincronização do PDV Legal a cada 15 minutos.
-- Rodar UMA vez, depois do deploy da função. Trocar __CRON_SECRET__ pelo segredo do projeto (o mesmo das outras
-- integrações de PDV, guardado fora do repositório) e <ref> pelo projeto. Só postgres e service_role executam a função.
-- Usa as mesmas tabelas das outras integrações (pdv_integracoes, pdv_pedidos, pdv_vendas_produto): não cria tabela.
create or replace function public.pdvlegal_cron() returns void
language sql security definer set search_path to ''
as $$
  select net.http_post(url := 'https://<ref>.supabase.co/functions/v1/pdvlegal-sync',
    headers := jsonb_build_object('Content-Type','application/json','x-cron','__CRON_SECRET__'),
    body := '{"acao":"cron"}'::jsonb, timeout_milliseconds := 150000);
$$;
revoke execute on function public.pdvlegal_cron() from public, anon, authenticated;
select cron.schedule('pdvlegal_sync_15min', '13,28,43,58 * * * *', 'select public.pdvlegal_cron()');
