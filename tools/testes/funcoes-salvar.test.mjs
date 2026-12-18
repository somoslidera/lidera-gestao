// salvar() das Edge Functions que gravam no JSON do restaurante: nunca gravar em cima do que não foi lido.
// Roda a função de verdade (extraída do index.ts de cada Edge Function) contra um banco de mentira que imita
// a cadeia do supabase-js: leitura que falha devolve { data: null, error }, sem lançar.
// Função nova que tenha um `salvar(orgId, mutar)` entra no teste sozinha.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import * as modulo from 'node:module';
import { RAIZ } from './carregar.mjs';

const PASTA = path.join(RAIZ, 'supabase', 'functions');
const semTipos = typeof modulo.stripTypeScriptTypes === 'function' ? (ts) => modulo.stripTypeScriptTypes(ts) : null;

/** Recorta `async function salvar(...) {...}` do arquivo, casando parênteses e chaves. */
function recortar(src) {
  const i = src.indexOf('async function salvar(');
  if (i < 0) return null;
  let j = src.indexOf('(', i), par = 0;
  for (; j < src.length; j++) { if (src[j] === '(') par++; else if (src[j] === ')') { par--; if (!par) break; } }
  let k = src.indexOf('{', j), n = 0;
  for (; k < src.length; k++) { if (src[k] === '{') n++; else if (src[k] === '}') { n--; if (!n) break; } }
  return src.slice(i, k + 1);
}

/** Banco de mentira: uma organização, leituras que falham quando `falha(nLeitura)` manda, gravação com trava de versão. */
function bancoFalso(falha) {
  const banco = {
    dados: { lancamentos: Array.from({ length: 500 }, (_, i) => ({ id: 'l' + i, valor: 10 })), insumos: { a: 1, b: 2 }, fichas: { f: 1 }, equipe: [1, 2, 3], fin: { meios: [] } },
    atualizado_em: '2026-12-17T10:00:00.000Z',
  };
  const reg = { leituras: 0, gravacoes: [] };
  const admin = {
    from() {
      const st = { filtros: {}, upd: null };
      const q = {
        select() { return q; }, update(p) { st.upd = p; return q; },
        eq(c, v) { st.filtros[c] = v; return q; }, is(c, v) { st.filtros[c] = v; return q; },
        async maybeSingle() {
          if (!st.upd) {
            const modo = falha(++reg.leituras);
            if (modo === 'erro') return { data: null, error: { message: 'canceling statement due to statement timeout' } };
            if (modo === 'vazio') return { data: null, error: null };
            return { data: JSON.parse(JSON.stringify(banco)), error: null };
          }
          const comTrava = 'atualizado_em' in st.filtros;
          if (comTrava && st.filtros.atualizado_em !== banco.atualizado_em) return { data: null, error: null };   // outra pessoa gravou antes
          reg.gravacoes.push({ chaves: Object.keys(st.upd.dados).sort(), lancamentos: (st.upd.dados.lancamentos || []).length, comTrava });
          banco.dados = st.upd.dados; banco.atualizado_em = st.upd.atualizado_em;
          return { data: { id: 'org' }, error: null };
        },
      };
      return q;
    },
  };
  return { banco, reg, admin };
}

const funcoes = fs.readdirSync(PASTA).filter((d) => fs.existsSync(path.join(PASTA, d, 'index.ts')))
  .map((d) => ({ nome: d, fn: recortar(fs.readFileSync(path.join(PASTA, d, 'index.ts'), 'utf8')) })).filter((x) => x.fn);

test('há pelo menos duas Edge Functions com salvar() no repositório (flow-api e deeliv-sync)', () => {
  assert.ok(funcoes.some((f) => f.nome === 'flow-api') && funcoes.some((f) => f.nome === 'deeliv-sync'), funcoes.map((f) => f.nome).join(', '));
});

for (const { nome, fn } of funcoes) {
  const montar = (falha) => {
    const b = bancoFalso(falha);
    const real = new Function('admin', 'sleep', `${semTipos(fn)}\nreturn salvar;`)(b.admin, () => Promise.resolve());
    // 3º argumento: a versão lida na autenticação, que a flow-api antiga recebia de quem chamava e usava como trava
    // quando a leitura falhava (era assim que ela gravava o vazio). As funções de hoje não têm esse parâmetro.
    const salvar = (org, mutar) => real(org, mutar, b.banco.atualizado_em);
    return { ...b, salvar };
  };
  const mudar = (d) => { d.lancamentos = d.lancamentos || []; d.lancamentos.push({ id: 'novo', valor: 99 }); };
  const CHAVES = ['equipe', 'fichas', 'fin', 'insumos', 'lancamentos'];
  const t = (titulo, corpo) => test(`${nome}: ${titulo}`, { skip: semTipos ? false : 'este Node não tira os tipos do TypeScript' }, corpo);

  t('leitura normal grava a mudança por cima do que leu, com a trava de versão', async () => {
    const x = montar(() => 'ok');
    assert.equal(await x.salvar('org', mudar), true);
    assert.deepStrictEqual(x.reg.gravacoes, [{ chaves: CHAVES, lancamentos: 501, comTrava: true }]);
  });

  t('leitura que falha uma vez NÃO grava o restaurante vazio: lê de novo e grava inteiro', async () => {
    const x = montar((n) => (n === 1 ? 'erro' : 'ok'));
    assert.equal(await x.salvar('org', mudar), true);
    assert.deepStrictEqual(x.reg.gravacoes, [{ chaves: CHAVES, lancamentos: 501, comTrava: true }]);
    assert.equal(x.banco.dados.lancamentos.length, 501);
    assert.deepStrictEqual(Object.keys(x.banco.dados).sort(), CHAVES);
  });

  t('leitura que falha sempre devolve false e não grava nada', async () => {
    const x = montar(() => 'erro');
    assert.equal(await x.salvar('org', mudar), false);
    assert.deepStrictEqual(x.reg.gravacoes, []);
    assert.equal(x.banco.dados.lancamentos.length, 500);
  });

  t('leitura sem o restaurante (nenhuma linha) devolve false e não grava nada', async () => {
    const x = montar(() => 'vazio');
    assert.equal(await x.salvar('org', mudar), false);
    assert.deepStrictEqual(x.reg.gravacoes, []);
  });

  t('conflito (outra pessoa gravou no meio): relê e grava por cima da versão nova, sem perder a dela', async () => {
    const x = montar(() => 'ok');
    let primeira = true;
    const ok = await x.salvar('org', (d) => {
      if (primeira) { primeira = false; x.banco.dados.lancamentos.push({ id: 'do-app', valor: 5 }); x.banco.atualizado_em = '2026-12-17T10:00:05.000Z'; }
      mudar(d);
    });
    assert.equal(ok, true);
    assert.deepStrictEqual(x.reg.gravacoes, [{ chaves: CHAVES, lancamentos: 502, comTrava: true }]);
    assert.ok(x.banco.dados.lancamentos.some((l) => l.id === 'do-app') && x.banco.dados.lancamentos.some((l) => l.id === 'novo'));
  });
}
