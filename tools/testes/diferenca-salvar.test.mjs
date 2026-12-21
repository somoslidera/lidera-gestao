// Diferença do salvar em modo sombra (#393, parte de #86). O app calcula o patch entre a base (o que a nuvem tinha) e o
// que foi enviado, sem enviá-lo. Aqui conferimos: (1) reaplicar o patch devolve exatamente o enviado, nas edições típicas;
// (2) o jsonb reordenando chaves não gera patch fantasma; (3) o envio do cloudCommit continua o mesmo JSON inteiro;
// (4) a medida do aparelho soma e manda o dia anterior uma vez; (5) o Flow Observa ignora a origem da medida.
import test from 'node:test';
import assert from 'node:assert/strict';
import { app, jsonDe } from './demo.mjs';
import { reportDiario, vigiar, LIMITES_PADRAO } from '../../supabase/functions/flow-observa/decisao.mjs';

const a = app();
const J = (js) => jsonDe(a, js);
a.avaliar(`function jsonb(v){if(Array.isArray(v))return v.map(jsonb);if(v&&typeof v==='object'){const o={};Object.keys(v).sort((x,y)=>x.length-y.length||(x<y?-1:x>y?1:0)).forEach(k=>{o[k]=jsonb(v[k]);});return o;}return v;}`);
a.avaliar(`var __DEMO=JSON.stringify(DB);`);

/** Parte da demo como base (do jeito que o Postgres devolve), roda a edição no DB e confere o patch. */
function confere(edicao) {
  a.avaliar(`DB=JSON.parse(__DEMO);var __base=jsonb(_cloneDB(DB));DB=_cloneDB(__base);`);
  a.avaliar(`(function(){${edicao}})()`);
  return J(`(function(){const p=diferenca(__base,DB);const volta=difAplicar(jsonb(_cloneDB(__base)),p?JSON.parse(JSON.stringify(p)):null);
    return {igual:_igualDado(volta,JSON.parse(JSON.stringify(DB))),p,kbP:p?JSON.stringify(p).length/1024:0,kbI:JSON.stringify(DB).length/1024};})()`);
}

test('sem mudança não há patch, nem com o jsonb reordenando as chaves', () => {
  const r = confere('');
  assert.equal(r.p, null);
  assert.equal(J('diferenca(JSON.parse(__DEMO),jsonb(JSON.parse(__DEMO)))'), null);
  // undefined conta como ausente (o envio o descarta)
  assert.equal(J('diferenca({a:1},{a:1,b:undefined})'), null);
});

const EDICOES = {
  'lançamento novo': `DB.lancamentos.push({id:'l-novo',data:'2026-12-08',grupo:'Utilidades',sub:'Energia',descricao:'Conta de luz',valor:812.4,forma:'PIX'});`,
  'lançamento editado': `DB.lancamentos[3].valor=+DB.lancamentos[3].valor+1;DB.lancamentos[3].descricao='editado';`,
  'lançamento excluído': `DB.lancamentos.splice(5,1);`,
  'movimentação de estoque (estMov)': `const id=Object.values(DB.insumos).find(i=>estEstocavel(i)).id;estMov('saida',id,1.5,{origem:'manual',motivo:'Desperdício'});`,
  'movimentação desfeita (estReverter)': `const m=DB.estoqueMov.find(m=>m.origem&&m.refId);if(m)estReverter(m.origem,m.refId,true);`,
  'edição de ficha': `const f=Object.values(DB.fichas)[0];f.nome=f.nome+' (nova)';if(Array.isArray(f.ingredientes)&&f.ingredientes[0])f.ingredientes[0].qtd=(+f.ingredientes[0].qtd||0)+10;`,
  'produto novo e produto apagado': `const ids=Object.keys(DB.insumos);DB.insumos['ins-novo']={id:'ins-novo',nome:'Açafrão',uni:'g',preco:12,qtd:100};delete DB.insumos[ids[1]];`,
  'configuração aninhada (fin)': `DB.fin.receitaBruta=!DB.fin.receitaBruta;(DB.fin.meios||[]).push({id:'m-novo',nome:'Vale refeição',prazo:30});`,
  'chave nova e chave removida': `DB.chaveNova={x:1};const k=Object.keys(DB).find(k=>k!=='lancamentos'&&k!=='insumos'&&DB[k]&&typeof DB[k]==='object');delete DB[k];`,
};
for (const [nome, js] of Object.entries(EDICOES)) {
  test(`edição típica: ${nome} → reaplicar o patch devolve o enviado, e o patch é pequeno`, () => {
    const r = confere(js);
    assert.ok(r.p, 'a edição tinha de gerar patch');
    assert.equal(r.igual, true, 'difAplicar(base, diferenca(base, atual)) tem de ser igual a atual');
    if (nome !== 'chave nova e chave removida') assert.ok(r.kbP < r.kbI * 0.05, `patch de ${r.kbP.toFixed(1)} KB para ${r.kbI.toFixed(0)} KB inteiros`);
  });
}

test('lista de {id} remendada: apagado sai, alterado troca no lugar, novo vai no fim; o resto não vai no patch', () => {
  const r = confere(`DB.lancamentos.splice(1,1);DB.lancamentos[0].valor=1;DB.lancamentos.push({id:'z1',valor:2});`);
  const p = r.p.k.lancamentos;
  assert.equal(p.t, 'arr');
  assert.equal(p.put.length, 2);
  assert.equal(p.del.length, 1);
  assert.equal(r.igual, true);
});

test('inserção no meio, reordenação, id repetido ou lista sem id: a chave vai inteira (set) e continua igual', () => {
  for (const js of [
    `DB.lancamentos.splice(2,0,{id:'meio',valor:1});`,
    `DB.lancamentos.reverse();`,
    `DB.lancamentos.push(Object.assign({},DB.lancamentos[0]));`,
    `DB.formasPagamento=(DB.formasPagamento||[]).concat(['Cheque']);`,
  ]) {
    const r = confere(js);
    assert.equal(r.igual, true, js);
    const k = Object.keys(r.p.k)[0];
    assert.equal(r.p.k[k].t, 'set', js);
  }
});

test('tipos que mudam e casos de borda', () => {
  const ida = (b, c) => J(`(function(){const b=${b},c=${c};return _igualDado(difAplicar(b,diferenca(b,c)),c);})()`);
  assert.equal(ida('{a:[1,2]}', '{a:{x:1}}'), true);
  assert.equal(ida('{a:{x:1}}', '{a:null}'), true);
  assert.equal(ida('{a:[{id:1}]}', '{a:[]}'), true);
  assert.equal(ida('{a:[]}', '{a:[{id:1}]}'), true);
  assert.equal(ida('{a:[{id:1},{id:"1"}]}', '{a:[{id:1}]}'), true);
  assert.equal(ida('{}', '{a:{b:{c:[{id:"x",v:1}]}}}'), true);
});

test('o envio do cloudCommit continua sendo o JSON inteiro (nada muda no que vai para a nuvem)', async () => {
  a.avaliar(`DB=JSON.parse(__DEMO);CLOUD_BASE=jsonb(_cloneDB(DB));CLOUD_TS='t0';DB.lancamentos.push({id:'l-envio',valor:3});`);
  // o sb do app é const (null sem banco): o cloudCommit é recriado aqui, igual, enxergando um sb falso (como no acucar-saldo)
  a.avaliar(`ORG={id:'org-teste'};var __corpo=null;(function(){
    const sb={from(){const q={update(c){__corpo=c;return q;},eq(){return q;},select(){return q;},async maybeSingle(){return {data:{atualizado_em:'t1'},error:null,status:200};}};return q;}};
    globalThis.__commit=eval('('+cloudCommit.toString()+')');})();`);
  a.ctx.performance = { now: () => 0 };
  const r = await a.avaliar('__commit()');
  assert.equal(r, 'saved');
  assert.deepEqual(J('Object.keys(__corpo).sort()'), ['dados', 'kpis']);
  assert.equal(J('_igualDado(__corpo.dados,JSON.parse(JSON.stringify(DB)))'), true);
});

test('medida no aparelho: soma o dia e, no primeiro salvamento de um dia novo, manda o anterior uma vez (origem salvar-medida)', () => {
  a.avaliar(`ORG={id:'org-med'};localStorage.removeItem(difMedChave());var __reg=[];var __errOrig=errRegistrar;errRegistrar=function(m,o,p){__reg.push({m,o,p:JSON.parse(p)});};`);
  a.ctx.performance = { now: () => 0 };
  a.avaliar(`DB=JSON.parse(__DEMO);var __b=_cloneDB(DB);DB.lancamentos.push({id:'m1',valor:1});difMedir(__b,_cloneDB(DB));difMedir(__b,_cloneDB(DB));`);
  const m = J('JSON.parse(localStorage.getItem(difMedChave()))');
  assert.equal(m.n, 2);
  assert.ok(m.kbInteiro > m.kbPatch * 50);
  assert.equal(m.ult.length, 2);
  assert.equal(J('__reg.length'), 0);
  // dia seguinte: o primeiro salvamento manda o dia anterior e recomeça a soma
  a.avaliar(`(function(){const x=JSON.parse(localStorage.getItem(difMedChave()));x.dia='2026-12-07';localStorage.setItem(difMedChave(),JSON.stringify(x));})();difMedir(__b,_cloneDB(DB));`);
  const reg = J('__reg');
  assert.equal(reg.length, 1);
  assert.equal(reg[0].o, 'salvar-medida');
  assert.equal(reg[0].p.n, 2);
  assert.equal(J('JSON.parse(localStorage.getItem(difMedChave())).n'), 1);
  // base ausente (primeira gravação da sessão sem base) não mede nem quebra
  assert.doesNotThrow(() => a.avaliar('difMedir(null,DB)'));
  a.avaliar('errRegistrar=__errOrig;');
});

test('custo do cálculo na demo (informativo; o PR registra o número)', () => {
  a.ctx.__agora = () => performance.now();
  const mede = (base) => {
    a.avaliar(`DB=JSON.parse(__DEMO);var __base=${base};DB=JSON.parse(__DEMO);DB.lancamentos.push({id:'perf',valor:1});estMov('saida',Object.values(DB.insumos).find(i=>estEstocavel(i)).id,1,{origem:'manual'});`);
    return J(`(function(){const t=__agora();for(let i=0;i<5;i++)diferenca(__base,DB);return (__agora()-t)/5;})()`);
  };
  const comum = mede('JSON.parse(__DEMO)'), relida = mede('jsonb(JSON.parse(__DEMO))');
  const kb = J('JSON.stringify(DB).length/1024');
  console.log(`diferenca(): ${comum.toFixed(1)} ms com a base enviada por este aparelho, ${relida.toFixed(1)} ms com a base relida do jsonb, demo de ${kb.toFixed(0)} KB (Node, Mac)`);
  assert.ok(comum < 1000 && relida < 1000);
});

test('Flow Observa: a medida não conta como erro no report nem nos alertas', () => {
  const ontem = '2026-12-07T15:00:00Z';
  const ORGS = [{ id: 'o-b', nome: 'Restaurante B' }];
  const med = (criado_em) => ({ org_id: 'o-b', usuario: 'a', msg: 'Medida do salvar parcial (modo sombra) 2026-12-06', origem: 'salvar-medida', criado_em });
  const r = reportDiario({ agora: Date.parse('2026-12-08T14:05:00Z'), orgs: ORGS, uso: [{ org_id: 'o-b', user_id: 'u', acao: 'abrir', criado_em: ontem }], erros: [med(ontem)] });
  assert.match(r.texto, /Nenhum erro de tela/);
  assert.doesNotMatch(r.texto, /⚠️/);
  const agora = Date.parse('2026-12-08T14:05:00Z');
  const muitas = Array.from({ length: 30 }, (_, i) => ({ ...med(new Date(agora - 60000).toISOString()), usuario: 'u' + i }));
  const v = vigiar({ agora, orgs: ORGS, erros: muitas, ia: [], usoHoje: [{ org_id: 'o-b', criado_em: new Date(agora - 60000).toISOString() }], destaque: null, limites: LIMITES_PADRAO, recentes: [] });
  assert.deepEqual(v.alertas, []);
});

// Impressão digital do salvar parcial (#475): jsonbTexto escreve igual ao dados::text do Postgres. Os textos esperados
// abaixo seguem o formato do Postgres; quem confere contra o banco de verdade (Postgres 17, inclusive com o dado real de
// um restaurante) é o ensaio tools/testes/salvar-parcial-sql.mjs, que precisa de Docker.
test('jsonbTexto: ordem das chaves do jsonb (tamanho em bytes, depois bytes), espaços e números por extenso', () => {
  assert.equal(J(`jsonbTexto({b:1,aa:2,a:[1e-7,1e21,'x',null,true],c:{}})`), '{"a": [0.0000001, 1000000000000000000000, "x", null, true], "b": 1, "c": {}, "aa": 2}');
  assert.equal(J(`jsonbTexto({'é':1,z:2,ab:3})`), '{"z": 2, "ab": 3, "é": 1}');   // "é" tem 2 bytes: vem com as de 2
  assert.equal(J(`jsonbTexto([-0,0.1+0.2,-1.5e-8,{x:undefined,y:1}])`), '[0, 0.30000000000000004, -0.000000015, {"y": 1}]');
  assert.equal(J(`jsonbTexto('aspas " barra \\\\ e controle \\u0001')`), '"aspas \\" barra \\\\ e controle \\u0001"');
});

test('jsonbTexto: o texto da demo inteira não depende da ordem em que as chaves foram criadas', () => {
  const t1 = J('jsonbTexto(JSON.parse(__DEMO))');
  const t2 = J('jsonbTexto(jsonb(JSON.parse(__DEMO)))');
  assert.equal(t1, t2);
  assert.equal(JSON.stringify(JSON.parse(t1)).length > 1000, true);
});
