// Ensaio LOCAL da função do banco do salvar parcial (supabase/salvar-parcial.sql, #86/#393). Não toca produção.
// Sobe um Postgres 17 descartável no Docker, aplica o SQL, e para cada edição típica da demo confere que
// flow_patch_aplicar(base, diferenca(base, atual)) no banco devolve exatamente o que o app reaplica (difAplicar) e o
// enviado (atual). Também confere a trava do flow_salvar_parcial (ts certo grava, ts velho devolve null).
// Desde 21/12 cada caso passa também pela flow_salvar_parcial com a impressão digital (SHA-256 do jsonbTexto do
// resultado esperado): grava quando bate, devolve 'divergente' sem gravar quando a base do aparelho não é a da nuvem,
// 'trava' quando a versão mudou. E o texto que o banco guarda tem de ser igual ao jsonbTexto do app, byte a byte.
// Fica fora do `node --test` (precisa de Docker): `node tools/testes/salvar-parcial-sql.mjs`.
// Com FLOW_ENSAIO_DADOS=<arquivo .json.gz com o dados::text de um restaurante> roda os mesmos casos sobre ele.
// O arquivo é dado de cliente: fica fora do repositório, numa pasta temporária 0700 e no container descartável.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import crypto from 'node:crypto';
import zlib from 'node:zlib';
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


const sha = (txt) => crypto.createHash('sha256').update(txt, 'utf8').digest('hex');
const jt = (expr) => jsonDe(a, `jsonbTexto(${expr})`);   // o texto do jsonb, escrito pelo app

// Casos de gravação: base que está na nuvem, base que o aparelho acha que está lá, e o que o aparelho quer gravar.
// O app calcula patch = diferenca(baseAparelho, atual) e hash = sha256(jsonbTexto(atual)).
function casosDe(rotulo, fonte) {
  a.avaliar(`var __F=${fonte};`);
  const lista = [];
  const caso = (nome, js, esperado) => {
    a.avaliar(`(function(){var nuvem=JSON.parse(__F),aparelho=JSON.parse(__F),atual;${js}
      var p=diferenca(aparelho,atual);window.__c={nuvem:nuvem,p:p,atual:atual};})()`);
    const c = jsonDe(a, '{nuvem:__c.nuvem,p:__c.p}');
    lista.push({ nome: `${rotulo}:${nome}`, esperado, nuvem: c.nuvem, patch: { v: 1, p: c.p || { t: 'obj', k: {} } },
      texto: jt('__c.atual'), textoNuvem: jt('__c.nuvem'), kb: JSON.stringify(c.p || null).length / 1024 });
  };
  const L = `if(!Array.isArray(X.lancamentos))X.lancamentos=[];`;
  const M = `if(!Array.isArray(X.estoqueMov))X.estoqueMov=[];`;
  const ed = (js) => js.replace(/X\./g, 'atual.');
  caso('lancamento-novo', `atual=JSON.parse(__F);${ed(L)}atual.lancamentos.push({id:'ens-l1',data:'2026-12-21',descricao:'Ensaio',valor:12.34,forma:'PIX'});`, 'ok');
  caso('lancamento-editado', `atual=JSON.parse(__F);${ed(L)}if(atual.lancamentos[0])atual.lancamentos[0].descricao=(atual.lancamentos[0].descricao||'')+' (ensaio)';else atual.lancamentos.push({id:'ens-l0',valor:1});`, 'ok');
  caso('movimentacao-nova', `atual=JSON.parse(__F);${ed(M)}atual.estoqueMov.push({id:'ens-m1',tipo:'saida',insumoId:'x',q:1.5,data:'2026-12-21',hora:'09:00',arm:'principal'});`, 'ok');
  caso('numeros-dificeis', `atual=JSON.parse(__F);atual.__ensaio={a:1e-7,b:1e21,c:0.1+0.2,d:-0,e:123456789.125,f:'aç\u00e3o "x" \\\\ \u0001 \u2028',g:[null,true,{}],'chave longa':1,'é':2,z:3};`, 'ok');
  caso('mescla-dois-aparelhos', `${M.replace(/X\./g,'nuvem.')}nuvem.estoqueMov.push({id:'ens-dele',q:4});
    var base=JSON.parse(__F);${M.replace(/X\./g,'base.')}var meu=JSON.parse(JSON.stringify(base));meu.estoqueMov.push({id:'ens-meu',q:3});
    atual=merge3(base,meu,nuvem);aparelho=JSON.parse(JSON.stringify(nuvem));`, 'ok');   // depois da mescla a base do app é a nuvem
  caso('base-do-aparelho-diferente', `aparelho.__soNoAparelho=1;atual=JSON.parse(JSON.stringify(aparelho));${ed(L)}atual.lancamentos.push({id:'ens-l9',valor:9});`, 'divergente');
  caso('versao-mudou', `atual=JSON.parse(__F);atual.__x=1;`, 'trava');
  return lista;
}

const casos = casosDe('demo', 'JSON.stringify(DB)');
const REAL = process.env.FLOW_ENSAIO_DADOS;
let textoReal = null;
if (REAL) {
  textoReal = zlib.gunzipSync(fs.readFileSync(REAL)).toString('utf8');
  a.ctx.__real = textoReal;
  // o app escreve o dado real exatamente como o Postgres o devolveu (dados::text)?
  const igual = jsonDe(a, 'jsonbTexto(JSON.parse(__real))') === textoReal;
  console.log(`${igual ? 'ok   ' : 'FALHA'} real: jsonbTexto do app = dados::text do Postgres (${(textoReal.length / 1e6).toFixed(1)} M caracteres)`);
  if (!igual) process.exitCode = 1;
  casos.push(...casosDe('real', '__real'));
}

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'flow-sql-'));
fs.chmodSync(dir, 0o700);
const NOME = 'flow-sql-ensaio-' + process.pid;
const sh = (args, input) => execFileSync('docker', args, { encoding: 'utf8', input, maxBuffer: 256 * 1024 * 1024 });
const psql = (sql) => sh(['exec', '-i', NOME, 'psql', '-U', 'postgres', '-At', '-v', 'ON_ERROR_STOP=1', '-q'], sql);
let falhas = process.exitCode ? 1 : 0;
try {
  casos.forEach((c, i) => {
    fs.writeFileSync(path.join(dir, `c${i}.nuvem.json`), JSON.stringify(c.nuvem));
    fs.writeFileSync(path.join(dir, `c${i}.patch.json`), JSON.stringify(c.patch));
  });
  fs.copyFileSync(path.join(RAIZ, 'supabase', 'salvar-parcial.sql'), path.join(dir, 'salvar-parcial.sql'));
  sh(['run', '--rm', '-d', '--name', NOME, '-e', 'POSTGRES_PASSWORD=ensaio', 'postgres:17']);
  for (let i = 0; i < 60; i++) { try { sh(['exec', NOME, 'pg_isready', '-U', 'postgres', '-q']); psql('select 1;'); break; } catch (e) { execFileSync('sleep', ['1']); } }
  sh(['exec', NOME, 'mkdir', '-p', '/f']);
  sh(['cp', dir + '/.', NOME + ':/f']);   // cópia, não volume: a pasta temporária do Mac nem sempre é compartilhada com o Docker
  sh(['exec', NOME, 'chown', '-R', 'postgres', '/f']);
  fs.rmSync(dir, { recursive: true, force: true });   // o dado real não fica no Mac além do arquivo de origem
  // o mínimo do Supabase que o SQL usa: papéis e a tabela com o gatilho que grava atualizado_em
  psql(`create role anon; create role authenticated;
    create table public.organizacoes (id uuid primary key, dados jsonb, kpis jsonb, atualizado_em timestamptz default now());
    create function public.touch_org() returns trigger language plpgsql as $$ begin new.atualizado_em = clock_timestamp(); return new; end $$;
    create trigger trg_touch_org before update on public.organizacoes for each row execute function public.touch_org();
    insert into public.organizacoes (id, dados) values ('00000000-0000-0000-0000-000000000001', '{}');`);
  psql(fs.readFileSync(path.join(RAIZ, 'supabase', 'salvar-parcial.sql'), 'utf8'));
  if (textoReal) {
    const volta = psql(`select md5(pg_read_file('/f/../f/c${casos.findIndex(c => c.nome.startsWith('real:'))}.nuvem.json')::jsonb::text);`).trim();
    const ok = volta === crypto.createHash('md5').update(textoReal, 'utf8').digest('hex');
    console.log(`${ok ? 'ok   ' : 'FALHA'} real: carregado no Postgres local, o dados::text é o mesmo da produção (md5)`);
    if (!ok) falhas++;
  }
  casos.forEach((c, i) => {
    const ORG = "'00000000-0000-0000-0000-000000000001'";
    psql(`update public.organizacoes set dados = pg_read_file('/f/c${i}.nuvem.json')::jsonb where id = ${ORG};`);
    const ts = psql(`select atualizado_em from public.organizacoes where id = ${ORG};`).trim();
    const tsUsado = c.esperado === 'trava' ? '2000-01-01 00:00:00+00' : ts;
    const t0 = Date.now();
    const r = JSON.parse(psql(`select public.flow_salvar_parcial(${ORG}, '${tsUsado}', pg_read_file('/f/c${i}.patch.json')::jsonb, '${sha(c.texto)}');`));
    const ms = Date.now() - t0;
    const depois = psql(`select md5(dados::text) from public.organizacoes where id = ${ORG};`).trim();
    const md5 = (t) => crypto.createHash('md5').update(t, 'utf8').digest('hex');
    const gravouCerto = r.r === 'ok' ? depois === md5(c.texto) : depois === md5(c.textoNuvem);   // não gravou: a nuvem ficou como estava
    const ok = r.r === c.esperado && gravouCerto;
    console.log(`${ok ? 'ok   ' : 'FALHA'} ${c.nome.padEnd(34)} ${r.r.padEnd(10)} patch ${c.kb.toFixed(1).padStart(8)} KB · ${String(ms).padStart(4)} ms (com o psql)`);
    if (!ok) falhas++;
  });
  // patch fora do formato e impressão digital ausente não gravam
  for (const [rot, sql] of [['patch sem versão é recusado', `'{"p":{}}'::jsonb, '${'0'.repeat(64)}'`], ['impressão digital ausente é recusada', `'{"v":1,"p":{"t":"obj","k":{}}}'::jsonb, null`]]) {
    let recusou = false;
    try { psql(`select public.flow_salvar_parcial('00000000-0000-0000-0000-000000000001', now(), ${sql});`); } catch (e) { recusou = true; }
    console.log(`${recusou ? 'ok   ' : 'FALHA'} ${rot}`);
    if (!recusou) falhas++;
  }
} finally {
  try { sh(['rm', '-f', NOME]); } catch (e) { /* já saiu */ }
  fs.rmSync(dir, { recursive: true, force: true });
}
console.log(falhas ? `\n${falhas} falha(s)` : '\ntudo certo: o banco grava só o que o app quis gravar');
process.exit(falhas ? 1 : 0);
