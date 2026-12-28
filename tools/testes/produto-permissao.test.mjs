// "Cadastrar produto novo" é permissão da pessoa (Equipe → acesso), não chave geral do restaurante.
// podeCriarProd(): dono e administrador sempre; membro segue a caixinha gravada (sub.prod_novo); quem nunca teve a caixinha gravada
// segue o que valia antes: liberado; onde a antiga trava geral ficou ligada, só quem tinha sido liberado à mão (sub.prod_criar===true).
import test from 'node:test';
import assert from 'node:assert/strict';
import { app, comDB, dbDaDemo, jsonDe } from './demo.mjs';

const a = app();
/** quem = {perms, sub, nivel}; travaAntiga = estoqueCfg.prodTravado gravado no restaurante */
function pode(quem, travaAntiga) {
  const db = dbDaDemo(a); db.fin = db.fin || {}; db.fin.estoqueCfg = Object.assign({}, db.fin.estoqueCfg || {});
  if (travaAntiga) db.fin.estoqueCfg.prodTravado = true; else delete db.fin.estoqueCfg.prodTravado;
  a.ctx.__quem = JSON.stringify(quem);
  return comDB(a, db, () => jsonDe(a, `(function(){var q=JSON.parse(__quem),p=MEMBRO_PERMS,s=MEMBRO_SUB,n=MEMBRO_NIVEL;
    MEMBRO_PERMS=q.perms;MEMBRO_SUB=q.sub;MEMBRO_NIVEL=q.nivel||'';var r=podeCriarProd();MEMBRO_PERMS=p;MEMBRO_SUB=s;MEMBRO_NIVEL=n;return r;})()`));
}
const DONO = { perms: null, sub: null };
const membro = (sub, nivel) => ({ perms: ['insumos', 'estoque'], sub, nivel: nivel || 'personalizado' });

test('dono e administrador sempre cadastram, com qualquer marcação', () => {
  for (const trava of [false, true]) {
    assert.equal(pode(DONO, trava), true);
    assert.equal(pode(membro(null, 'admin'), trava), true);
    assert.equal(pode(membro({ prod_novo: false }, 'admin'), trava), true);
  }
});

test('a caixinha da pessoa manda: marcada cadastra, desmarcada não', () => {
  for (const trava of [false, true]) {
    assert.equal(pode(membro({ mov: true, prod_novo: true }), trava), true);
    assert.equal(pode(membro({ mov: true, prod_novo: false }), trava), false);
    assert.equal(pode(membro({ prod_novo: false, prod_criar: true }), trava), false);   // a caixinha nova vence a marca antiga
  }
});

test('desmarcar uma pessoa basta: não precisa de chave geral ligada', () => {
  assert.equal(pode(membro({ prod_novo: false }), false), false);
});

test('quem nunca teve a caixinha gravada continua cadastrando (nenhum restaurante muda sozinho)', () => {
  assert.equal(pode(membro(null), false), true);                       // membro sem sub
  assert.equal(pode(membro({ mov: true, nota: true }), false), true);   // sub gravado antes de a permissão existir
  assert.equal(pode(membro(null, 'gerente'), false), true);
});

test('membro salvo enquanto existia a chave geral ficou com prod_criar desmarcado sem ninguém pedir: não perde o cadastro', () => {
  assert.equal(pode(membro({ mov: true, prod_criar: false }), false), true);
});

test('restaurante que tinha ligado a antiga trava geral: quem não foi marcado continua sem cadastrar', () => {
  assert.equal(pode(membro(null), true), false);
  assert.equal(pode(membro({ mov: true, nota: true }), true), false);
  assert.equal(pode(membro({ mov: true, prod_criar: false }), true), false);
  assert.equal(pode(membro({ mov: true, prod_criar: true }), true), true);   // a pessoa liberada à mão continua liberada
  assert.equal(pode(membro({ mov: true, prod_criar: true }), false), true);
});

test('caixinha na janela do acesso: mostra o gravado; sem gravação, o padrão do restaurante', () => {
  const marcado = (m, k, trava) => {
    const db = dbDaDemo(a); db.fin = db.fin || {}; db.fin.estoqueCfg = Object.assign({}, db.fin.estoqueCfg || {});
    if (trava) db.fin.estoqueCfg.prodTravado = true; else delete db.fin.estoqueCfg.prodTravado;
    a.ctx.__m = JSON.stringify(m);
    return comDB(a, db, () => jsonDe(a, `subMarcado(JSON.parse(__m),${JSON.stringify(k)})`));
  };
  assert.equal(marcado({}, 'prod_novo', false), true);
  assert.equal(marcado({ sub: { mov: true } }, 'prod_novo', false), true);
  assert.equal(marcado({ sub: { mov: true, prod_criar: false } }, 'prod_novo', false), true);
  assert.equal(marcado({}, 'prod_novo', true), false);
  assert.equal(marcado({ sub: { mov: true } }, 'prod_novo', true), false);
  assert.equal(marcado({ sub: { prod_criar: true } }, 'prod_novo', true), true);
  assert.equal(marcado({ sub: { prod_novo: true } }, 'prod_novo', true), true);
  assert.equal(marcado({ sub: { prod_novo: false } }, 'prod_novo', false), false);
  // as outras caixinhas seguem como eram
  assert.equal(marcado({}, 'mov', false), true);
  assert.equal(marcado({}, 'ideal_editar', false), false);
  assert.equal(marcado({ sub: { mov: true } }, 'mov', false), true);
  assert.equal(marcado({ sub: { mov: false } }, 'mov', false), false);
  assert.equal(marcado({ sub: { mov: true } }, 'contagem', false), false);
  assert.equal(marcado({ sub: { ideal_editar: true } }, 'ideal_editar', false), true);
});

test('modelos de acesso: quem lança nota ou vê Produtos nasce com a permissão; chefe de setor e produção, sem', () => {
  const n = jsonDe(a, `Object.fromEntries(Object.keys(NIVEIS).map(function(k){return [k,NIVEIS[k].sub?NIVEIS[k].sub.prod_novo:null];}))`);
  assert.deepEqual(n, { admin: true, gerente: true, operador: true, estoquista: true, estoquista_compras: true, chefe: false, producao: false,
    compras: true, fiscal: true, financeiro: true, personalizado: null });
  assert.equal(jsonDe(a, `ESTOQUE_SUBS.filter(function(x){return x[0]==='prod_novo';})[0][1]`), 'Cadastrar produto novo');
  assert.equal(jsonDe(a, `SUB_MARCAR.indexOf('prod_novo')`), -1);
  assert.equal(jsonDe(a, `ESTOQUE_SUBS.some(function(x){return x[0]==='prod_criar';})`), false);   // a chave antiga não volta para a tela
  assert.equal(jsonDe(a, `NIVEIS.gerente.sub.ideal_editar`), false);   // mínimo e crítico continua só marcado à mão
});
