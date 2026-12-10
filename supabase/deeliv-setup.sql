-- deeliv-sync · agenda a sincronização do MPi Delivery (Deeliv) a cada 15 minutos.
-- Rodar UMA vez, depois do deploy da função. Trocar __CRON_SECRET__ pelo segredo do projeto (o mesmo das outras
-- integrações de PDV, guardado fora do repositório) e <ref> pelo projeto. Só postgres e service_role executam a função.
create or replace function public.deeliv_cron() returns void
language sql security definer set search_path to ''
as $$
  select net.http_post(url := 'https://<ref>.supabase.co/functions/v1/deeliv-sync',
    headers := jsonb_build_object('Content-Type','application/json','x-cron','__CRON_SECRET__'),
    body := '{"acao":"cron"}'::jsonb, timeout_milliseconds := 150000);
$$;
revoke execute on function public.deeliv_cron() from public, anon, authenticated;
select cron.schedule('deeliv_sync_15min', '8,23,38,53 * * * *', 'select public.deeliv_cron()');
