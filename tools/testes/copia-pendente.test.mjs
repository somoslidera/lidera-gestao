// A cópia pendente do aparelho não pode ser sobrescrita (31/12/2026), e o registro da falha diz o que estava pendente.
// Antes: a gravação caía, o app fechava, a pessoa voltava, tocava em "Agora não" e lançava outra coisa → o bkpGravar
// escrevia por cima da cópia pendente e a gravação boa seguinte apagava tudo. O lançamento sumia sem rastro.
// Não toca banco: o Supabase é falso, com a trava em atualizado_em, e o localStorage é um objeto comum (com limite opcional).
import test from 'node:test';
import assert from 'node:assert/strict';
import { carregar } from './carregar.mjs';

const cl = (o) => JSON.parse(JSON.stringify(o));
function mundo() {
  const m = { online: true, limite: Infinity, srv: { dados: { insumos: { p1: { id: 'p1', nome: 'Produto', uni: 'kg', estoqueAtual: 10, estoquePor: { principal: 10 } } }, lancamentos: [], estoqueMov: [], fin: {}, conta: {} }, ts: 't0', n: 0 }, erros: [] };
  const loja = {};
  const met = {
    getItem: (k) => (Object.hasOwn(loja, k) ? loja[k] : null),
    setItem: (k, v) => { v = String(v); let t = v.length; for (const x in loja) if (x !== k) t += loja[x].length; if (t > m.limite) throw new Error('QuotaExceeded'); loja[k] = v; },
    removeItem: (k) => { delete loja[k]; },
  };
  for (const k in met) Object.defineProperty(loja, k, { value: met[k], enumerable: false });
  m.loja = loja;
  const from = (tabela) => { let corpo = null, trava; const b = {
    update(r) { corpo = r; return b; }, eq(c, v) { if (c === 'atualizado_em') trava = v; return b; }, select() { return b; }, single() { return b.maybeSingle(); },
    insert(r) { m.erros.push({ tabela, ...r }); return Promise.resolve({ error: null }); },
    async maybeSingle() {
      if (!m.online) throw new TypeError('Failed to fetch');
      if (corpo) { if (trava !== undefined && trava !== m.srv.ts) return { data: null, error: null, status: 200 };
        m.srv.dados = cl(corpo.dados); m.srv.ts = 't' + (++m.srv.n); return { data: { atualizado_em: m.srv.ts }, error: null, status: 200 }; }
      return { data: { atualizado_em: m.srv.ts, dados: cl(m.srv.dados) }, error: null, status: 200 }; } };
    return b; };
  m.sb = { from, rpc: async () => { if (!m.online) throw new TypeError('Failed to fetch'); return { data: null, error: { message: 'sem função' }, status: 404 }; }, auth: { getSession: async () => ({ data: { session: null } }) } };
  return m;
}
// uma aba: carrega o app de novo (memória zerada) sobre o mesmo aparelho e a mesma nuvem
function aba(m) {
  const a = carregar({ globais: { ...(m.globais || {}), localStorage: m.loja, supabase: { createClient: () => m.sb }, performance: { now: () => 0 } } });
  const v = (js) => a.avaliar(js);
  a.ctx.__m = m; a.ctx.__janelas = [];
  v(`modal=h=>{__janelas.push(h);};closeModal=()=>{};aviso=()=>{};avisoFechar=()=>{};toast=()=>{};go=()=>{};renderFoot=()=>{};reRenderVista=()=>{};kpisResumo=()=>({});normData=()=>{};
     ORG={id:'o1'};CLOUD=true;CLOUD_TS=__m.srv.ts;CLOUD_BASE=JSON.parse(JSON.stringify(__m.srv.dados));DB=JSON.parse(JSON.stringify(__m.srv.dados));SAVE_STATE='saved';`);
  return {
    v, janelas: a.ctx.__janelas,
    lancar: (id) => v(`DB.lancamentos.push({id:'${id}',valor:1});pushCloud()`),
    sair: (q) => v(`(function(){const i=DB.insumos.p1;i.estoqueAtual-=${q};i.estoquePor.principal-=${q};DB.estoqueMov.push({id:'m'+${q},insumoId:'p1',q:-${q}});pushCloud();})()`),
    flush: () => v('cloudFlush()'), checar: () => v('checarBackupPendente()'), estado: () => v('SAVE_STATE'),
  };
}
const ids = (m) => m.srv.dados.lancamentos.map((l) => l.id).sort();
const bkps = (m) => Object.keys(m.loja).filter((k) => k.startsWith('flow_bkp'));
async function caiu(m, fazer) { m.online = false; const a = aba(m); fazer(a); await a.flush(); assert.equal(a.estado(), 'error'); m.online = true; return a; }

test('"Agora não" e lançar outra coisa: a cópia pendente continua lá e ainda sincroniza', async () => {
  const m = mundo(); await caiu(m, (a) => a.lancar('perdido'));
  const b = aba(m); await b.checar(); assert.equal(b.janelas.length, 1);
  b.v('bkpDepois()'); b.lancar('novo'); await b.flush();
  assert.equal(b.estado(), 'saved'); assert.deepEqual(ids(m), ['novo']);
  const c = aba(m); await c.checar();
  assert.equal(c.janelas.length, 1, 'o aviso volta na próxima entrada (antes: a cópia tinha sido apagada)');
  assert.match(c.janelas[0], /1 lançamento/);
  await c.v('restaurarBackup()');
  assert.deepEqual(ids(m), ['novo', 'perdido']); assert.deepEqual(bkps(m), [], 'aparelho limpo');
});

test('gravação automática logo ao entrar, antes da janela, não apaga a pendente', async () => {
  const m = mundo(); await caiu(m, (a) => a.lancar('perdido'));
  const b = aba(m); b.lancar('auto'); await b.flush();
  await b.checar(); assert.equal(b.janelas.length, 1);
  await b.v('restaurarBackup()'); assert.deepEqual(ids(m), ['auto', 'perdido']);
});

test('sincronizar com alteração ainda não salva nesta sessão: as duas chegam', async () => {
  const m = mundo(); await caiu(m, (a) => a.lancar('perdido'));
  const b = aba(m); await b.checar(); b.v('bkpDepois()'); b.lancar('agora');
  await b.checar(); await b.v('restaurarBackup()');
  assert.deepEqual(ids(m), ['agora', 'perdido']); assert.deepEqual(bkps(m), []);
});

test('saldo não dobra: sincronizar com a rede caindo no meio e abrir de novo', async () => {
  const m = mundo(); await caiu(m, (a) => a.sair(3));
  const b = aba(m); await b.checar(); b.v('bkpDepois()'); b.sair(2); await b.flush();
  assert.equal(m.srv.dados.insumos.p1.estoqueAtual, 8);
  await b.checar();
  b.v(`__cf=cloudFlush;cloudFlush=async()=>{__m.online=false;return __cf();}`);
  await b.v('restaurarBackup()'); assert.equal(b.estado(), 'error');
  m.online = true;
  const c = aba(m); await c.checar(); await c.v('restaurarBackup()'); await c.checar();
  assert.equal(m.srv.dados.insumos.p1.estoqueAtual, 5, '10 − 2 − 3, uma vez cada');
  assert.equal(m.srv.dados.estoqueMov.length, 2); assert.deepEqual(bkps(m), []);
});

test('saldo não dobra: o envio tinha chegado sem resposta, veio outra mudança, "Agora não", e só depois sincroniza', async () => {
  const m = mundo(); const a = aba(m); a.sair(3);
  const real = m.sb.from; m.sb.from = (t) => { const b = real(t), f = b.maybeSingle; b.maybeSingle = async () => { await f(); throw new TypeError('Failed to fetch'); }; return b; };
  await a.flush(); m.sb.from = real; assert.equal(m.srv.dados.insumos.p1.estoqueAtual, 7);
  a.lancar('depois');                                   // só na cópia do aparelho
  const b = aba(m); await b.checar(); assert.equal(b.janelas.length, 1); b.v('bkpDepois()');
  b.sair(1); await b.flush();
  await b.checar(); await b.v('restaurarBackup()');
  assert.equal(m.srv.dados.insumos.p1.estoqueAtual, 6); assert.deepEqual(ids(m), ['depois']);
});

test('duas abas: quem estava sem rede e conseguiu salvar tira a própria cópia; a outra não oferece de novo', async () => {
  const m = mundo(); const a = await caiu(m, (x) => x.sair(3));
  const b = aba(m); await b.checar(); b.v('bkpDepois()'); b.lancar('b'); await b.flush();
  await a.flush(); assert.equal(a.estado(), 'saved'); assert.equal(m.srv.dados.insumos.p1.estoqueAtual, 7);
  const n = b.janelas.length; await b.checar();
  assert.equal(b.janelas.length, n); assert.deepEqual(bkps(m), []);
});

test('descartar tira só a cópia mostrada; duas pendentes aparecem uma de cada vez', async () => {
  const m = mundo(); await caiu(m, (a) => a.lancar('p1'));
  m.online = false; const b = aba(m); await b.checar(); b.v('bkpDepois()'); b.lancar('p2'); await b.flush(); m.online = true;
  const c = aba(m); await c.checar(); assert.equal(c.janelas.length, 1);
  c.v('descartarBackup()'); for (let i = 0; i < 5; i++) await new Promise((r) => setImmediate(r));
  assert.equal(c.janelas.length, 2);
  await c.v('restaurarBackup()'); assert.equal(ids(m).length, 1); assert.deepEqual(bkps(m), []);
});

test('cópia de antes desta versão (sem sid) também é protegida', async () => {
  const m = mundo();
  m.loja.flow_bkp_o1 = JSON.stringify({ v: 2, dados: { ...cl(m.srv.dados), lancamentos: [{ id: 'velho', valor: 1 }] }, ts: 1, baseTs: 't0' });
  const b = aba(m); await b.checar(); b.v('bkpDepois()'); b.lancar('novo'); await b.flush();
  await b.checar(); await b.v('restaurarBackup()');       // sem base guardada: valeu a nuvem do momento em que a janela abriu
  assert.deepEqual(ids(m), ['novo', 'velho']);
});

test('aparelho cheio: avisa, e a pendente não é sacrificada', async () => {
  const m = mundo(); await caiu(m, (a) => a.lancar('perdido'));
  m.limite = Object.values(m.loja).reduce((t, x) => t + x.length, 0) + 60;
  const b = aba(m); await b.checar(); b.v('bkpDepois()'); b.lancar('novo');
  assert.equal(b.v('_bkpSemEspaco'), true); await b.flush(); assert.deepEqual(ids(m), ['novo']);
  m.limite = Infinity; await b.checar(); await b.v('restaurarBackup()'); assert.deepEqual(ids(m), ['novo', 'perdido']);
});

test('restaurante grande (cópia compactada): a pendente sobrevive ao "Agora não" e sincroniza', async () => {
  const m = mundo(); m.globais = { CompressionStream, DecompressionStream, Blob, Response, Uint8Array, btoa, atob };
  m.srv.dados.estoqueMov = Array.from({ length: 6000 }, (_, i) => ({ id: 'g' + i, insumoId: 'p1', q: 1, tipo: 'saida' }));
  m.limite = 200000; assert.ok(JSON.stringify(m.srv.dados).length > m.limite);
  const pronto = async (a) => { for (let i = 0; i < 300 && a.v('_bkpZVoo'); i++) await new Promise((r) => setTimeout(r, 10)); };
  m.online = false; const a = aba(m); a.sair(3); await pronto(a); await a.flush(); m.online = true;
  assert.match(m.loja.flow_bkp_o1.slice(0, 40), /^\{"v":3,"sid":"/);
  const b = aba(m); await b.checar(); assert.equal(b.janelas.length, 1); b.v('bkpDepois()'); b.sair(2); await pronto(b); await b.flush();
  assert.equal(b.estado(), 'saved'); assert.equal(m.srv.dados.insumos.p1.estoqueAtual, 8);
  const c = aba(m); await c.checar(); await c.v('restaurarBackup()'); await pronto(c);
  assert.equal(m.srv.dados.insumos.p1.estoqueAtual, 5); assert.deepEqual(bkps(m), []);
});

test('registro da falha diz o que estava pendente, sem conteúdo', async () => {
  const m = mundo(); const a = await caiu(m, (x) => { x.sair(3); x.lancar('segredo'); });
  await a.flush();
  const r = m.erros.find((e) => e.origem === 'salvar'); assert.ok(r, 'foi para app_erros');
  assert.deepEqual(JSON.parse(r.pilha).primeira.pend, { insumos: 1, lancamentos: 1, estoqueMov: 1 });
  assert.doesNotMatch(r.pilha, /segredo|Produto/);
  // pior caso cabe no limite da coluna (o app corta em 1500 caracteres, e cortado o JSON não abre)
  a.v(`for(let i=0;i<30;i++)DB['colecao_com_nome_bem_comprido_'+i]=[{id:1}];salvarFalhaReg('gravar',{message:'x'.repeat(200)},1,1);salvarFalhaReg('gravar',{message:'x'.repeat(200)},1,1)`);
  const f = a.v('JSON.stringify(salvarFalhaLer()[0])'); assert.ok(f.length < 1500, `${f.length} caracteres`);
});
