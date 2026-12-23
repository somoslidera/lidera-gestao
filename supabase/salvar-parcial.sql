-- Salvar só o que mudou (#86, desenho em #393) · RASCUNHO de 19/12/2026, conferência por SHA-256 em 21/12/2026
-- ✓ APLICADO em produção em 21/12/2026 ~09h58 (ordem do Founder, responsável técnico; ensaio 10/10 no #475).
--   Conferido no pg_proc: flow_salvar_parcial é invoker e só authenticated/service_role executam. Nenhum app chama
--   estas funções ainda: a virada no cloudCommit vem em PR próprio, desligada por padrão.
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
--   flow_salvar_parcial(org, ts, patch, hash, kpis): a mesma gravação que o app faz hoje
--     (update organizacoes set dados, kpis where id = org and atualizado_em = ts), só que com o dados montado no banco
--     a partir do patch. Devolve {r:'ok',ts} com o atualizado_em novo; {r:'trava'} quando outra gravação entrou no
--     meio (o app relê e mescla pela merge3, como hoje com 0 linhas); {r:'divergente'} quando o resultado montado não
--     tem a impressão digital que o app mandou (nada é gravado; o app manda o JSON inteiro).
--
-- SEGURANÇA
--   security invoker: roda com o papel de quem chama, então valem a RLS de organizacoes (policy org_upd: admin,
--   consultor da carteira ou a própria organização) e os gatilhos de hoje (touch_org grava o atualizado_em,
--   snapshot_org guarda o histórico a cada 15 min). Não lê nem devolve o dados: a resposta é só a data.
--   Patch fora do formato levanta erro e não grava nada.
--
-- A TRAVA E A IMPRESSÃO DIGITAL GARANTEM O RESULTADO (21/12/2026)
--   O patch só vale em cima da versão exata de onde o app partiu (CLOUD_BASE). A trava em atualizado_em garante que o
--   banco ainda está naquela versão; a impressão digital garante que o que vai ser gravado é exatamente o que o app
--   quis gravar: o app manda o SHA-256 do texto do resultado esperado (jsonbTexto, que escreve igual ao dados::text do
--   Postgres) e a função compara com o SHA-256 do que montou. Se a base do aparelho não for a da nuvem, ou o patch for
--   mal aplicado, as impressões não batem e NADA é gravado. Errar para esse lado só custa um envio inteiro, como hoje.
--   Em qualquer dúvida (base ausente, gravação em dúvida do #391, navegador sem crypto.subtle), o app manda o JSON
--   inteiro.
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

-- Assinatura antiga (rascunho de 19/12, nunca aplicada): sai para não ficar uma versão sem a conferência.
drop function if exists public.flow_salvar_parcial(uuid, timestamptz, jsonb, jsonb);

create or replace function public.flow_salvar_parcial(p_org uuid, p_ts timestamptz, p_patch jsonb, p_hash text, p_kpis jsonb default null)
returns jsonb
language plpgsql
security invoker
set search_path to 'public'
as $$
declare
  atual jsonb;
  montado jsonb;
  novo timestamptz;
begin
  if p_patch is null or p_patch->>'v' is distinct from '1' or jsonb_typeof(p_patch->'p') is distinct from 'object' then
    raise exception 'flow_salvar_parcial: patch fora do formato v1';
  end if;
  if p_hash is null or p_hash !~ '^[0-9a-f]{64}$' then
    raise exception 'flow_salvar_parcial: impressão digital ausente ou fora do formato (sha256 hex)';
  end if;
  -- trava: só a versão de onde o app partiu; "for update" segura a linha até gravar
  select dados into atual from public.organizacoes where id = p_org and atualizado_em = p_ts for update;
  if not found then return jsonb_build_object('r', 'trava'); end if;   -- outra gravação entrou (ou a RLS não deixou)
  montado := public.flow_patch_aplicar(atual, p_patch->'p');
  -- conferência: o resultado tem de ser exatamente o que o app quis gravar (jsonbTexto + SHA-256 no app)
  if encode(sha256(convert_to(montado::text, 'UTF8')), 'hex') <> p_hash then
    return jsonb_build_object('r', 'divergente');                     -- nada gravado: o app manda o JSON inteiro
  end if;
  update public.organizacoes
     set dados = montado,
         kpis  = coalesce(p_kpis, kpis)
   where id = p_org
     and atualizado_em = p_ts
  returning atualizado_em into novo;
  if novo is null then return jsonb_build_object('r', 'trava'); end if;
  return jsonb_build_object('r', 'ok', 'ts', novo);
end $$;

comment on function public.flow_salvar_parcial(uuid, timestamptz, jsonb, text, jsonb) is
  'Grava organizacoes.dados a partir do patch do app, com trava em atualizado_em e conferência do resultado por SHA-256. RLS e gatilhos valem (invoker). Devolve {r:ok,ts} | {r:trava} | {r:divergente}. #86/#475.';

revoke all on function public.flow_salvar_parcial(uuid, timestamptz, jsonb, text, jsonb) from public, anon;
grant execute on function public.flow_salvar_parcial(uuid, timestamptz, jsonb, text, jsonb) to authenticated;
-- A função auxiliar só é chamada por dentro de flow_salvar_parcial (usuário logado). Sem EXECUTE para public/anon.
revoke all on function public.flow_patch_aplicar(jsonb, jsonb) from public, anon;
grant execute on function public.flow_patch_aplicar(jsonb, jsonb) to authenticated;
