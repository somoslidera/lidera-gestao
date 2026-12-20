-- Salvar só o que mudou (#86, desenho em #393) · RASCUNHO de 19/12/2026
-- ✗ NÃO APLICADO. Aplicar só com o OK do Founder (Adventure) e do responsável técnico da Lidera, depois de ensaio em
--   transação revertida e da medida do modo sombra (#393) mostrar o ganho real. Nenhum app chama estas funções ainda.
-- Rodar de novo é seguro: create or replace.
--
-- POR QUÊ
--   Cada gravação do app manda o JSON inteiro do restaurante (organizacoes.dados). No maior restaurante isso já passa
--   de 4 MB, e em 4G fraco o envio leva dezenas de segundos e cai no meio. Com o patch, uma gravação típica (um
--   lançamento, uma movimentação de estoque) manda poucos KB.
--
-- O QUE FAZ
--   flow_patch_aplicar(alvo, patch): reaplica o patch do app (formato v1, ver diferenca()/difAplicar() em
--     src/js/nucleo/05-mesclagem-3-way-multiusuario-combina.js) e devolve o JSON novo. Função pura, sem tabela.
--       {t:'set',v}                 troca o valor inteiro
--       {t:'del'}                   apaga a chave (só dentro de 'obj')
--       {t:'obj',k:{chave:patch}}   objeto: aplica só nas chaves listadas
--       {t:'arr',put:[r],del:[id]}  lista de {id}: os do del saem, os do put com id existente trocam no lugar,
--                                   os do put com id novo entram no fim, na ordem do put
--   flow_salvar_parcial(org, ts, patch, kpis): a mesma gravação que o app faz hoje
--     (update organizacoes set dados, kpis where id = org and atualizado_em = ts), só que com o dados montado no banco
--     a partir do patch. Devolve o atualizado_em novo, ou null quando a trava não bate (outra gravação entrou no meio):
--     o app então relê e mescla pela merge3, exatamente como hoje com 0 linhas.
--
-- SEGURANÇA
--   security invoker: roda com o papel de quem chama, então valem a RLS de organizacoes (policy org_upd: admin,
--   consultor da carteira ou a própria organização) e os gatilhos de hoje (touch_org grava o atualizado_em,
--   snapshot_org guarda o histórico a cada 15 min). Não lê nem devolve o dados: a resposta é só a data.
--   Patch fora do formato levanta erro e não grava nada.
--
-- A TRAVA É O QUE GARANTE A BASE
--   O patch só vale em cima da versão exata de onde o app partiu (CLOUD_BASE). A trava em atualizado_em garante que o
--   banco ainda está nessa versão. Por isso a virada no app só acontece depois que o modo sombra mostrar que a base do
--   aparelho bate com a nuvem; até lá, e em qualquer dúvida (base ausente, gravação em dúvida do #391), o app manda o
--   JSON inteiro como hoje.
--
-- ENSAIO (antes de aplicar): BEGIN; <este arquivo>; select das funções com um patch de teste numa org Demo; ROLLBACK;
--   `node tools/testes/salvar-parcial-sql.mjs` roda o mesmo patch do teste de lógica num Postgres local (Docker) e compara.

create or replace function public.flow_patch_aplicar(alvo jsonb, p jsonb)
returns jsonb
language plpgsql immutable
set search_path to 'public'
as $$
declare
  k text;
  q jsonb;
  saida jsonb;
  lista jsonb;
  puts jsonb;
  dels jsonb;
  ids jsonb;
begin
  if p is null then return alvo; end if;
  case p->>'t'
  when 'set' then
    if not (p ? 'v') then raise exception 'flow_patch_aplicar: set sem v'; end if;
    return p->'v';
  when 'obj' then
    if jsonb_typeof(p->'k') is distinct from 'object' then raise exception 'flow_patch_aplicar: obj sem k'; end if;
    saida := case when jsonb_typeof(alvo) = 'object' then alvo else '{}'::jsonb end;
    for k, q in select e.key, e.value from jsonb_each(p->'k') e loop
      if q->>'t' = 'del' then
        saida := saida - k;
      else
        saida := jsonb_set(saida, array[k], public.flow_patch_aplicar(saida->k, q), true);
      end if;
    end loop;
    return saida;
  when 'arr' then
    lista := case when jsonb_typeof(alvo) = 'array' then alvo else '[]'::jsonb end;
    -- índices por id (objeto jsonb = busca por chave, sem varrer a lista a cada item)
    select coalesce(jsonb_object_agg(e->>'id', e), '{}'::jsonb) into puts
      from jsonb_array_elements(coalesce(p->'put', '[]'::jsonb)) e;
    select coalesce(jsonb_object_agg(d, true), '{}'::jsonb) into dels
      from jsonb_array_elements_text(coalesce(p->'del', '[]'::jsonb)) d;
    select coalesce(jsonb_object_agg(e->>'id', true), '{}'::jsonb) into ids
      from jsonb_array_elements(lista) e where e ? 'id';
    -- 1) a lista atual, na ordem, sem os apagados e com os alterados trocados no lugar
    -- 2) no fim, os novos (id que não estava na lista), na ordem do put
    select coalesce((
             select jsonb_agg(coalesce(puts->(e->>'id'), e) order by i)
               from jsonb_array_elements(lista) with ordinality t(e, i)
              where not (dels ? coalesce(e->>'id', ''))
           ), '[]'::jsonb)
        || coalesce((
             select jsonb_agg(e order by i)
               from jsonb_array_elements(coalesce(p->'put', '[]'::jsonb)) with ordinality t(e, i)
              where not (ids ? (e->>'id'))
           ), '[]'::jsonb)
      into saida;
    return saida;
  else
    raise exception 'flow_patch_aplicar: tipo de patch desconhecido (%)', coalesce(p->>'t', 'nulo');
  end case;
end $$;

comment on function public.flow_patch_aplicar(jsonb, jsonb) is
  'Reaplica o patch v1 do Flow (diferenca/difAplicar do app) num jsonb. Pura. #86/#393.';

create or replace function public.flow_salvar_parcial(p_org uuid, p_ts timestamptz, p_patch jsonb, p_kpis jsonb default null)
returns timestamptz
language plpgsql
security invoker
set search_path to 'public'
as $$
declare
  novo timestamptz;
begin
  if p_patch is null or p_patch->>'v' is distinct from '1' or jsonb_typeof(p_patch->'p') is distinct from 'object' then
    raise exception 'flow_salvar_parcial: patch fora do formato v1';
  end if;
  update public.organizacoes
     set dados = public.flow_patch_aplicar(dados, p_patch->'p'),
         kpis  = coalesce(p_kpis, kpis)
   where id = p_org
     and atualizado_em = p_ts
  returning atualizado_em into novo;
  return novo;   -- null: a trava não bateu (ou a RLS não deixou); o app relê e mescla como hoje
end $$;

comment on function public.flow_salvar_parcial(uuid, timestamptz, jsonb, jsonb) is
  'Grava organizacoes.dados a partir do patch do app, com trava em atualizado_em. RLS e gatilhos valem (invoker). #86.';

revoke all on function public.flow_salvar_parcial(uuid, timestamptz, jsonb, jsonb) from public, anon;
grant execute on function public.flow_salvar_parcial(uuid, timestamptz, jsonb, jsonb) to authenticated;
grant execute on function public.flow_patch_aplicar(jsonb, jsonb) to authenticated;
