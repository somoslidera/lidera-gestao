// Carrega o código do Flow num `vm` do Node, sem navegador (#204).
//
// DE ONDE VEM O CÓDIGO
//   Hoje (antes do corte do #202) o src/ não está commitado. Então este carregador gera o src/ numa
//   pasta temporária com tools/cortar.py, a partir do index.html commitado, e lê os módulos de lá.
//   Depois do #202, o src/ real existe: rode com FLOW_SRC=src (ou troque SRC_PADRAO abaixo para
//   'src') e nada mais muda. O resto do runner só vê "uma pasta com index.parts e js/<módulo>/".
//
// O QUE CARREGA
//   Todos os arquivos .js listados no index.parts, na ordem da montagem (é a mesma ordem do
//   <script> do index.html). O app é um script só: as funções chamam umas às outras por nome, então
//   carregar só nucleo/ e financeiro/ quebraria no primeiro helper de outro módulo.
//
// DOM DE MENTIRA
//   Um Proxy que aceita qualquer chamada e devolve ele mesmo. O app só lê o DOM ao desenhar tela;
//   a lógica de dados e de dinheiro dos testes não passa por ele.
//
// RELÓGIO CONGELADO
//   A demo (tools/preview_mock.js) usa datas relativas a "hoje". O Date do vm é fixado em DATA_FIXA,
//   para o golden valer em qualquer dia.
import vm from 'node:vm';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

// Fuso fixo: a demo monta datas com `new Date('AAAA-MM-DDT12:00:00')` (hora local). Brasília é o fuso do produto.
process.env.TZ = 'America/Sao_Paulo';

const AQUI = path.dirname(fileURLToPath(import.meta.url));
export const RAIZ = path.resolve(AQUI, '..', '..');
export const DATA_FIXA = '2026-12-08T15:00:00.000Z';   // meio-dia em Brasília; os 3 meses da demo: 2026-10, -11 e -12

export function pastaSrc() {
  if (process.env.FLOW_SRC) return path.resolve(RAIZ, process.env.FLOW_SRC);
  // Desde o #202 o src/ é o código: lê direto dele. O corte temporário só serve para um checkout antigo.
  if (fs.existsSync(path.join(RAIZ, 'src', 'index.parts'))) return path.join(RAIZ, 'src');
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'flow-src-'));
  execFileSync('python3', [path.join(RAIZ, 'tools', 'cortar.py'), '--saida', tmp], { stdio: ['ignore', 'ignore', 'ignore'] });
  process.on('exit', () => { try { fs.rmSync(tmp, { recursive: true, force: true }); } catch (e) { /* ok */ } });
  return tmp;
}

function lerPartes(src) {
  const linhas = fs.readFileSync(path.join(src, 'index.parts'), 'utf8').split('\n');
  return linhas.filter(l => l && !l.startsWith('#') && /\.js$/.test(l))
    .map(l => ({ nome: l, texto: fs.readFileSync(path.join(src, l), 'utf8') }));
}

function domFalso() {
  const cache = new WeakMap();
  const mk = () => {
    const alvo = function () {};
    const p = new Proxy(alvo, {
      get(_t, k) {
        if (k === Symbol.toPrimitive) return () => '';
        if (k === 'then') return () => p;                         // document.fonts.ready.then(...) não faz nada
        if (k === 'length') return 0;
        if (k === Symbol.iterator) return function* () {};
        if (k === 'forEach' || k === 'map' || k === 'filter' || k === 'some' || k === 'every') return (...a) => (k === 'map' || k === 'filter') ? [] : (k === 'every');
        if (k === 'matches' || k === 'contains') return () => false;
        if (k === 'value' || k === 'innerHTML' || k === 'textContent' || k === 'className' || k === 'id') return '';
        return p;
      },
      set() { return true; },
      apply() { return p; },
      construct() { return p; },
    });
    return p;
  };
  return mk();
}

export function carregar(opcoes = {}) {
  const src = opcoes.src || pastaSrc();
  const dom = domFalso();
  const guardado = {};
  const storage = {
    getItem: k => (k in guardado ? guardado[k] : null), setItem: (k, v) => { guardado[k] = String(v); },
    removeItem: k => { delete guardado[k]; }, clear: () => { for (const k in guardado) delete guardado[k]; }, key: () => null, length: 0,
  };
  const fixo = new Date(DATA_FIXA).getTime();
  const RealDate = Date;
  class DateFixa extends RealDate {
    constructor(...a) { if (a.length === 0) super(fixo); else super(...a); }
    static now() { return fixo; }
  }
  const sandbox = {
    console: { log() {}, warn() {}, error() {}, info() {}, debug() {} },
    document: dom, navigator: { userAgent: 'node', language: 'pt-BR', onLine: true }, localStorage: storage, sessionStorage: storage,
    location: { search: '', hash: '', href: 'http://localhost/', pathname: '/', hostname: 'localhost', origin: 'http://localhost', reload() {} },
    history: { pushState() {}, replaceState() {} },
    setTimeout: () => 0, setInterval: () => 0, clearTimeout() {}, clearInterval() {}, requestAnimationFrame: () => 0, cancelAnimationFrame() {},
    fetch: () => Promise.reject(new Error('sem rede nos testes')),
    MutationObserver: class { observe() {} disconnect() {} }, ResizeObserver: class { observe() {} disconnect() {} },
    IntersectionObserver: class { observe() {} disconnect() {} },
    matchMedia: () => ({ matches: false, addEventListener() {}, addListener() {} }),
    Date: DateFixa, Intl, Math, JSON,
    addEventListener() {}, removeEventListener() {}, getComputedStyle: () => dom, innerWidth: 1280, innerHeight: 800,
    scrollTo() {}, scrollBy() {}, focus() {}, blur() {}, alert() {}, confirm: () => false, prompt: () => null, open() {}, print() {},
    Notification: undefined, supabase: undefined, XLSX: undefined, pdfjsLib: undefined,
  };
  Object.assign(sandbox, opcoes.globais || {});                 // ex.: {TextEncoder, crypto} para o salvar parcial (#475)
  sandbox.window = sandbox; sandbox.self = sandbox; sandbox.globalThis = sandbox;
  const ctx = vm.createContext(sandbox);
  const erros = [];
  const aoRejeitar = (e) => erros.push(e);
  process.on('unhandledRejection', aoRejeitar);
  const partes = lerPartes(src);
  // O app inteiro é UM <script>: junta as partes e roda de uma vez. O bootApp() do fim é assíncrono e
  // sem banco (sb = null) cai no modo local; erro dele não impede os testes e fica em `erros`.
  const codigo = partes.map(p => p.texto).join('\n');
  try {
    vm.runInContext(codigo, ctx, { filename: 'flow-app.js' });
  } catch (e) { erros.push(e); }
  return { ctx, erros, src, partes, avaliar: (js) => vm.runInContext(js, ctx), RealDate };
}
