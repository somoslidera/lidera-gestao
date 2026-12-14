-- NF-e com mais de um CNPJ por restaurante (#320) · FASE 1 de 2 (aditiva)
--
-- Ordem de ir ao ar (não pular passo):
--   1. ESTE arquivo. Só acrescenta: a nfe-sync publicada hoje continua funcionando igual.
--   2. Deploy da nfe-sync nova (supabase/functions/nfe-sync). Ela aceita chamada com e sem CNPJ:
--      sem CNPJ (n8n de hoje, tela antiga) vale o CNPJ principal, o mais antigo do restaurante.
--   3. Conferir que as consultas de hora em hora seguem andando (ult_nsu subindo, sem ultimo_erro novo).
--   4. supabase/nfe-multi-cnpj-2.sql (troca a chave primária). Só depois dele um restaurante
--      consegue ter a segunda linha.
--
-- Nada aqui toca certificado, chave privada, ponteiro NSU ou status das notas.

-- apelido do CNPJ na tela (ex.: "Matriz", "Delivery"); vazio = só o CNPJ
alter table public.nfe_integracoes add column if not exists apelido text not null default '';

-- uma integração por (restaurante, CNPJ). Convive com a chave atual (org_id) até a fase 2.
create unique index if not exists nfe_integracoes_org_cnpj on public.nfe_integracoes (org_id, cnpj);

-- de qual CNPJ do restaurante é cada nota (o resumo da Sefaz não traz o destinatário:
-- vale o CNPJ da integração que buscou a nota). A ciência é assinada com o certificado desse CNPJ.
alter table public.nfe_recebidas add column if not exists cnpj_dest text;

-- notas que já estão no Flow: hoje cada restaurante tem uma integração só, então é o CNPJ dela
update public.nfe_recebidas r
   set cnpj_dest = i.cnpj
  from public.nfe_integracoes i
 where i.org_id = r.org_id
   and r.cnpj_dest is null;

create index if not exists nfe_recebidas_org_cnpj_status on public.nfe_recebidas (org_id, cnpj_dest, status, dh_emi desc);

-- a API do banco (PostgREST) passa a enxergar as colunas/chave novas na hora
notify pgrst, 'reload schema';

-- conferência (esperado: sem_cnpj_dest = 0 e uma linha por restaurante em nfe_integracoes)
select (select count(*) from public.nfe_recebidas where cnpj_dest is null) as sem_cnpj_dest,
       (select count(*) from public.nfe_integracoes) as integracoes,
       (select count(distinct org_id) from public.nfe_integracoes) as restaurantes;
