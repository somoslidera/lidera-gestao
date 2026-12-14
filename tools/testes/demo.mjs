// Carrega o Flow + o restaurante fictício de tools/preview_mock.js, com o relógio congelado (#204).
// É a mesma demo que o preview mostra: buildDemoDados(DEMO_SPECS[0]) completada por flowPreviewMock.montar().
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { carregar, RAIZ } from './carregar.mjs';

export const MESES_DEMO = ['2026-10', '2026-11', '2026-12'];   // os 3 últimos meses, com a data fixa de carregar.mjs

let _cache = null;
export function app() {
  if (_cache) return _cache;
  const a = carregar();
  vm.runInContext(fs.readFileSync(path.join(RAIZ, 'tools', 'preview_mock.js'), 'utf8'), a.ctx, { filename: 'preview_mock.js' });
  a.avaliar('DB=buildDemoDados(DEMO_SPECS[0]);');
  if (a.avaliar('flowPreviewMock.montar()') !== true) throw new Error('A demo (preview_mock.js) não montou');
  _cache = a;
  return a;
}

/** Roda `js` dentro do vm e devolve o resultado já como objeto do Node (via JSON), para os asserts não dependerem do realm do vm. */
export function jsonDe(a, js) {
  return JSON.parse(a.avaliar(`JSON.stringify((function(){return (${js});})())`));
}

/** Cópia profunda do DB da demo, para o teste mexer sem sujar os outros. */
export function dbDaDemo(a) { return JSON.parse(a.avaliar('JSON.stringify(DB)')); }

/** Centavos inteiros: o golden compara dinheiro centavo a centavo, sem ruído de ponto flutuante. */
export const cents = (v) => Math.round((+v || 0) * 100);

/** Roda `fn` com o DB global trocado por `db` (objeto do Node) e devolve o DB original no fim, mesmo se `fn` falhar. */
export function comDB(a, db, fn) {
  const original = a.avaliar('JSON.stringify(DB)');
  a.ctx.__db = JSON.stringify(db);
  a.avaliar('DB=JSON.parse(__db)');
  try { return fn(); } finally { a.ctx.__orig = original; a.avaliar('DB=JSON.parse(__orig)'); }
}
