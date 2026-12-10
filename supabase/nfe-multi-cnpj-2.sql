-- NF-e com mais de um CNPJ por restaurante (#320) · FASE 2 de 2
--
-- Só rodar DEPOIS do deploy da nfe-sync nova (passo 2 da fase 1) e de conferir que as consultas
-- seguem andando. Com a função antiga no ar, a ação "config" dela (upsert pela chave org_id)
-- para de funcionar depois deste arquivo.

-- notas que a função antiga gravou entre a fase 1 e o deploy (sem cnpj_dest)
update public.nfe_recebidas r
   set cnpj_dest = i.cnpj
  from public.nfe_integracoes i
 where i.org_id = r.org_id
   and r.cnpj_dest is null
   and (select count(*) from public.nfe_integracoes x where x.org_id = r.org_id) = 1;

-- chave primária passa de (org_id) para (org_id, cnpj), aproveitando o índice da fase 1
alter table public.nfe_integracoes drop constraint nfe_integracoes_pkey;
alter table public.nfe_integracoes add constraint nfe_integracoes_pkey primary key using index nfe_integracoes_org_cnpj;

-- a API do banco (PostgREST) passa a enxergar as colunas/chave novas na hora
notify pgrst, 'reload schema';

-- conferência (esperado: PRIMARY KEY (org_id, cnpj) e sem_cnpj_dest = 0)
select pg_get_constraintdef(oid) as chave from pg_constraint where conrelid = 'public.nfe_integracoes'::regclass and contype = 'p';
select count(*) as sem_cnpj_dest from public.nfe_recebidas where cnpj_dest is null;
