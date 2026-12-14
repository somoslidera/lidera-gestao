// Teste do orgDadosAplicar: o único caminho para trocar algumas chaves do JSON de outro restaurante
// (organizacoes.dados) a partir do painel admin ou da transferência entre unidades.
// Sem trava, o painel relia o JSON, o dono salvava pelo app e o painel gravava o JSON inteiro por cima,
// apagando o que o dono tinha acabado de salvar.
//
// O preview não tem banco (sb = null, constante), então este smoke não abre o navegador: tira do _site/index.html
// o código do módulo e roda em Node com um banco falso que imita o update com .eq('atualizado_em') do Supabase
// (o servidor troca atualizado_em a cada gravação). Confere:
//   1) o dono grava entre a leitura e a gravação do painel → o painel relê, a chave do dono sobrevive e a do painel entra;
//   2) 5 conflitos seguidos → erro em português e nada gravado por cima;
//   3) aplicar que devolve false → não grava;
//   4) a cópia parcial do painel (ADMIN_ORGS) recebe só as chaves pedidas, e chave apagada some dela;
//   5) nenhum update({dados…}) em organizacoes fora do módulo, do app do cliente (cloudCommit, que envia a cópia `enviado` do DB desde o #367) e das demos.
//
//   python3 ../preview_build.py && node org-gravar.mjs
import { readFile } from "node:fs/promises";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import vm from "node:vm";

const AQUI = dirname(fileURLToPath(import.meta.url));
const SITE = resolve(AQUI, "../../_site/index.html");
const html = await readFile(SITE, "utf8");
const falhas = [];
const checa = (cond, msg) => { if (!cond) falhas.push(msg); };

// ---- o código do módulo, como vai ao ar
const ini = html.indexOf("const ORG_GRAVAR_TENTATIVAS");
const FIM = "chaves.forEach(k=>{if(k in dados)o.dados[k]=dados[k];else delete o.dados[k];});}";
const fim = html.indexOf(FIM, ini);
if (ini < 0 || fim < 0) { console.error("org-gravar: não achei o orgDadosAplicar no _site/index.html"); process.exit(1); }
const codigo = html.slice(ini, fim + FIM.length);

// ---- banco falso: uma linha por organização; cada gravação troca atualizado_em
function bancoFalso(linhas) {
  let relogio = 1;
  const db = { linhas, gravacoes: 0, antesDeGravar: null };
  db.from = (tabela) => {
    if (tabela !== "organizacoes") throw new Error("tabela inesperada " + tabela);
    const q = { filtros: {}, op: "select", payload: null };
    const exec = async () => {
      const lin = db.linhas[q.filtros.id];
      if (q.op === "select") return lin ? { data: JSON.parse(JSON.stringify(lin)), error: null } : { data: null, error: { message: "não encontrada" } };
      if (db.antesDeGravar) { const f = db.antesDeGravar; db.antesDeGravar = null; f(db); }
      if (!lin) return { data: null, error: null };
      if ("atualizado_em" in q.filtros && q.filtros.atualizado_em !== lin.atualizado_em) return { data: null, error: null };
      lin.dados = JSON.parse(JSON.stringify(q.payload.dados));
      lin.atualizado_em = "t" + ++relogio; db.gravacoes++;
      return { data: { atualizado_em: lin.atualizado_em }, error: null };
    };
    const b = {
      select() { return b; },
      update(p) { q.op = "update"; q.payload = p; return b; },
      eq(k, v) { q.filtros[k] = v; return b; },
      single: exec, maybeSingle: exec,
    };
    return b;
  };
  db.donoGrava = (id, fn) => { const l = db.linhas[id]; fn(l.dados); l.atualizado_em = "t" + ++relogio; };
  return db;
}

function carrega(db, adminOrgs) {
  const ctx = vm.createContext({ sb: db, ADMIN_ORGS: adminOrgs, console });
  vm.runInContext(codigo + "\nthis.orgDadosAplicar=orgDadosAplicar;", ctx);
  return ctx.orgDadosAplicar;
}

const ORG = "org-1";
const novo = () => bancoFalso({ [ORG]: { atualizado_em: "t1", dados: { insumos: { a: { id: "a", nome: "Arroz" } }, conta: { restaurante: "Restaurante Demo" }, _projeto: { etapa: 1 } } } });

// 1) o dono grava no meio
{
  const db = novo(); const adm = [{ id: ORG, dados: { conta: { restaurante: "Restaurante Demo" } } }];
  const aplicar = carrega(db, adm);
  let chamadas = 0;
  db.antesDeGravar = (d) => d.donoGrava(ORG, (x) => { x.insumos.b = { id: "b", nome: "Feijão" }; });
  const r = await aplicar(ORG, (d) => { chamadas++; d._projeto = { etapa: 2 }; }, { chaves: ["_projeto"] });
  const fin = db.linhas[ORG].dados;
  checa(fin.insumos && fin.insumos.b, "1: o produto que o dono salvou no meio sumiu (lost update)");
  checa(fin._projeto && fin._projeto.etapa === 2, "1: a chave do painel não foi gravada");
  checa(chamadas === 2, `1: aplicar deveria rodar 2 vezes (releitura), rodou ${chamadas}`);
  checa(db.gravacoes === 1, `1: deveria gravar 1 vez, gravou ${db.gravacoes}`);
  checa(r && r._projeto && r._projeto.etapa === 2, "1: não devolveu o dados gravado");
  // 4) cópia parcial: só a chave pedida
  checa(adm[0].dados._projeto && adm[0].dados._projeto.etapa === 2, "4: ADMIN_ORGS não recebeu _projeto");
  checa(!adm[0].dados.insumos, "4: ADMIN_ORGS recebeu chave que não foi pedida (insumos)");
}

// 2) conflito sem fim
{
  const db = novo(); const aplicar = carrega(db, []);
  const antes = JSON.stringify(db.linhas[ORG].dados);
  const sabota = (d) => { d.donoGrava(ORG, (x) => { x.n = (x.n || 0) + 1; }); db.antesDeGravar = sabota; };
  db.antesDeGravar = sabota;
  let erro = null;
  try { await aplicar(ORG, (d) => { d._projeto = { etapa: 9 }; }); } catch (e) { erro = e; }
  db.antesDeGravar = null;
  checa(erro && /outra pessoa está salvando/.test(erro.message), "2: depois de 5 conflitos deveria dar o erro em português, deu " + (erro && erro.message));
  checa(db.gravacoes === 0, "2: gravou por cima mesmo com conflito");
  checa(db.linhas[ORG].dados._projeto.etapa === 1 && db.linhas[ORG].dados.n === 5, "2: estado final inesperado " + JSON.stringify(db.linhas[ORG].dados) + " (antes " + antes + ")");
}

// 3) aplicar devolve false
{
  const db = novo(); const aplicar = carrega(db, []);
  const r = await aplicar(ORG, () => false);
  checa(db.gravacoes === 0, "3: aplicar devolveu false e mesmo assim gravou");
  checa(r && r.conta, "3: deveria devolver o dados lido");
  // e aplicar que não devolve nada grava (não pode depender de return true)
  await aplicar(ORG, (d) => { d.x = 1; });
  checa(db.gravacoes === 1, "3: aplicar sem return deveria gravar");
}

// 4b) chave apagada some da cópia parcial
{
  const db = novo(); const adm = [{ id: ORG, dados: { _grupoId: "g1" } }];
  db.linhas[ORG].dados._grupoId = "g1";
  const aplicar = carrega(db, adm);
  await aplicar(ORG, (d) => { delete d._grupoId; }, { chaves: ["_grupoId"] });
  checa(!("_grupoId" in adm[0].dados), "4: _grupoId apagado continuou na cópia do painel");
}

// 5) nenhum caminho novo grava o JSON de uma organização sem passar pelo módulo
{
  const permitidos = [/update\(\{dados\}\)\.eq\('id',orgId\);if\(r\.data/, /update\(\{dados:enviado,kpis:kpisResumo\(\)\}\)/, /buildDemoDados\(spec\)/];
  const linhas = html.split("\n").filter((l) => /from\('organizacoes'\)[^;]*update\(\{dados/.test(l));
  const soltas = linhas.filter((l) => !permitidos.some((re) => re.test(l)));
  checa(soltas.length === 0, "5: update de organizacoes.dados fora do orgDadosAplicar:\n   " + soltas.map((l) => l.trim().slice(0, 140)).join("\n   "));
  checa(!/async function dnAdminGravar/.test(html), "5: dnAdminGravar voltou (use orgDadosAplicar)");
}

if (falhas.length) { console.error("org-gravar: FALHOU\n- " + falhas.join("\n- ")); process.exit(1); }
console.log("org-gravar: ok (lost update, conflito sem fim, aplicar=false, cópia parcial, nenhum caminho solto)");
