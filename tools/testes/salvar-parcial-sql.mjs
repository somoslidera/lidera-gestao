// Ensaio LOCAL da função do banco do salvar parcial (supabase/salvar-parcial.sql, #86/#393). Não toca produção.
// Sobe um Postgres 17 descartável no Docker, aplica o SQL, e para cada edição típica da demo confere que
// flow_patch_aplicar(base, diferenca(base, atual)) no banco devolve exatamente o que o app reaplica (difAplicar) e o
// enviado (atual). Também confere a trava do flow_salvar_parcial (ts certo grava, ts velho devolve null).
// Fica fora do `node --test` (precisa de Docker): `node tools/testes/salvar-parcial-sql.mjs`.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { app, jsonDe } from './demo.mjs';
import { RAIZ } from './carregar.mjs';

const a = app();
a.avaliar(`function jsonb(v){if(Array.isArray(v))return v.map(jsonb);if(v&&typeof v==='object'){const o={};Object.keys(v).sort((x,y)=>x.length-y.length||(x<y?-1:x>y?1:0)).forEach(k=>{o[k]=jsonb(v[k]);});return o;}return v;}`);
a.avaliar('var __DEMO=JSON.stringify(DB);');

const EDICOES = {
  'lancamento-novo': `DB.lancamentos.push({id:'l-novo',data:'2026-12-08',grupo:'Utilidades',sub:'Energia',descricao:'Conta de luz',valor:812.4,forma:'PIX'});`,
  'lancamento-editado-e-excluido': `DB.lancamentos[3].valor=+DB.lancamentos[3].valor+1;DB.lancamentos.splice(5,1);`,
  'estoque-mov': `const id=Object.values(DB.insumos).find(i=>estEstocavel(i)).id;estMov('saida',id,1.5,{origem:'manual',motivo:'Desperdício'});`,
  'estoque-reverter': `const m=DB.estoqueMov.find(m=>m.origem&&m.refId);if(m)estReverter(m.origem,m.refId,true);`,
  'ficha': `const f=Object.values(DB.fichas)[0];f.nome=f.nome+' (nova)';`,
  'produto-novo-e-apagado': `const ids=Object.keys(DB.insumos);DB.insumos['ins-novo']={id:'ins-novo',nome:'Açafrão',uni:'g'};delete DB.insumos[ids[1]];`,
  'fin-aninhado': `DB.fin.receitaBruta=!DB.fin.receitaBruta;(DB.fin.meios||[]).push({id:'m-novo',nome:'Vale',prazo:30});`,
  'insercao-no-meio-vira-set': `DB.lancamentos.splice(2,0,{id:'meio',valor:1});`,
  'chave-nova-e-removida': `DB.chaveNova={x:[1,2]};delete DB.notificacoes;`,
  'ids-numericos': `DB.listaNum=[{id:1,v:'a'},{id:2,v:'b'}];`,
};

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'flow-sql-'));
fs.chmodSync(dir, 0o755);
const casos = [];
for (const [nome, js] of Object.entries(EDICOES)) {
  a.avaliar(`DB=JSON.parse(__DEMO);var __base=jsonb(_cloneDB(DB));DB=_cloneDB(__base);(function(){${js}})();`);
  const r = jsonDe(a, `{base:__base,atual:DB,p:diferenca(__base,DB),app:difAplicar(_cloneDB(__base),diferenca(__base,DB))}`);
  fs.writeFileSync(path.join(dir, nome + '.base.json'), JSON.stringify(r.base));
  fs.writeFileSync(path.join(dir, nome + '.patch.json'), JSON.stringify({ v: 1, p: r.p }));
  casos.push({ nome, r });
}
fs.copyFileSync(path.join(RAIZ, 'supabase', 'salvar-parcial.sql'), path.join(dir, 'salvar-parcial.sql'));
for (const f of fs.readdirSync(dir)) fs.chmodSync(path.join(dir, f), 0o644);

const NOME = 'flow-sql-ensaio-' + process.pid;
const sh = (args, input) => execFileSync('docker', args, { encoding: 'utf8', input, maxBuffer: 256 * 1024 * 1024 });
const psql = (sql) => sh(['exec', '-i', NOME, 'psql', '-U', 'postgres', '-At', '-v', 'ON_ERROR_STOP=1', '-q'], sql);
let falhas = 0;
try {
  sh(['run', '--rm', '-d', '--name', NOME, '-e', 'POSTGRES_PASSWORD=ensaio', 'postgres:17']);
  sh(['cp', dir + '/.', NOME + ':/f']);   // cópia, não volume: a pasta temporária do Mac nem sempre é compartilhada com o Docker
  for (let i = 0; i < 60; i++) { try { sh(['exec', NOME, 'pg_isready', '-U', 'postgres', '-q']); psql('select 1;'); break; } catch (e) { execFileSync('sleep', ['1']); } }
  // o mínimo do Supabase que o SQL usa: papéis e a tabela com o gatilho que grava atualizado_em
  psql(`create role anon; create role authenticated;
    create table public.organizacoes (id uuid primary key, dados jsonb, kpis jsonb, atualizado_em timestamptz default now());
    create function public.touch_org() returns trigger language plpgsql as $$ begin new.atualizado_em = clock_timestamp(); return new; end $$;
    create trigger trg_touch_org before update on public.organizacoes for each row execute function public.touch_org();`);
  psql(fs.readFileSync(path.join(dir, 'salvar-parcial.sql'), 'utf8'));
  const canon = (v) => JSON.stringify(v, (k, x) => (x && typeof x === 'object' && !Array.isArray(x)) ? Object.fromEntries(Object.keys(x).sort().map((c) => [c, x[c]])) : x);
  for (const { nome, r } of casos) {
    const t0 = Date.now();
    const out = psql(`select public.flow_patch_aplicar(pg_read_file('/f/${nome}.base.json')::jsonb, (pg_read_file('/f/${nome}.patch.json')::jsonb)->'p');`);
    const ms = Date.now() - t0;
    const banco = JSON.parse(out);
    const ok = canon(banco) === canon(r.atual) && canon(banco) === canon(r.app);
    const kb = (JSON.stringify(r.p || null).length / 1024).toFixed(1);
    console.log(`${ok ? 'ok   ' : 'FALHA'} ${nome.padEnd(32)} patch ${kb.padStart(8)} KB · ${ms} ms (com o psql)`);
    if (!ok) falhas++;
  }
  // trava: ts certo grava e devolve a data nova; ts velho devolve null e não grava
  const trava = psql(`insert into public.organizacoes (id, dados) values ('00000000-0000-0000-0000-000000000001', '{"a":[{"id":1,"v":1}]}');
    select atualizado_em from public.organizacoes \\gset
    select (public.flow_salvar_parcial('00000000-0000-0000-0000-000000000001', :'atualizado_em', '{"v":1,"p":{"t":"obj","k":{"a":{"t":"arr","put":[{"id":2,"v":2}],"del":[]}}}}'::jsonb, '{"k":1}'::jsonb) is not null)
      || ' ' || (public.flow_salvar_parcial('00000000-0000-0000-0000-000000000001', :'atualizado_em', '{"v":1,"p":{"t":"obj","k":{"b":{"t":"set","v":1}}}}'::jsonb) is null);
    select dados::text || kpis::text from public.organizacoes;`).trim().replace('\n', ' ');   // a leitura vai num comando próprio: no mesmo comando ela veria a linha de antes
  const tOk = trava === 'true true {"a": [{"v": 1, "id": 1}, {"v": 2, "id": 2}]}{"k": 1}';
  console.log(`${tOk ? 'ok   ' : 'FALHA'} trava em atualizado_em (${trava})`);
  if (!tOk) falhas++;
  // patch fora do formato não grava
  let recusou = false;
  try { psql(`select public.flow_salvar_parcial('00000000-0000-0000-0000-000000000001', now(), '{"p":{}}'::jsonb);`); } catch (e) { recusou = true; }
  console.log(`${recusou ? 'ok   ' : 'FALHA'} patch sem versão é recusado`);
  if (!recusou) falhas++;
} finally {
  try { sh(['rm', '-f', NOME]); } catch (e) { /* já saiu */ }
  fs.rmSync(dir, { recursive: true, force: true });
}
console.log(falhas ? `\n${falhas} falha(s)` : '\ntudo igual: o banco reaplica o patch como o app');
process.exit(falhas ? 1 : 0);
