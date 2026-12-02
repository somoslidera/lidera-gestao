// Teste do resumo fixo na edição da ficha técnica (#60): CMV %, MC no balcão e MC em cada canal de delivery
// ficam sempre à vista enquanto se edita (rodapé da janela, junto dos botões), no topo do formulário e depois de
// rolar até o fim; os valores são os mesmos do cartão detalhado e mudam ao alterar preço e quantidade, sem tirar o
// foco do campo. Vale para ficha comum, ficha de revenda e preparado (custo da receita, por unidade e por porção).
// No celular a janela rola num lugar só e os botões (Atualizar Ficha) também ficam à vista.
// Roda contra o _site/ (sem banco, restaurante fictício), em 1280×900 e 390 px com toque:
//
//   python3 ../preview_build.py && node ficha-resumo.mjs
//
// Prints em tools/smoke/prints/ficha-resumo-<caso>-<largura>.png.
import { chromium } from "playwright";
import { createServer } from "node:http";
import { readFile, mkdir } from "node:fs/promises";
import { extname, join, resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const AQUI = dirname(fileURLToPath(import.meta.url));
const SITE = resolve(AQUI, "../../_site");
const PRINTS = join(AQUI, "prints");
const TIPOS = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".json": "application/json" };
const srv = createServer(async (req, res) => {
  try {
    let p = decodeURIComponent(new URL(req.url, "http://x").pathname);
    if (p.endsWith("/")) p += "index.html";
    const arq = resolve(SITE, "." + p);
    if (!arq.startsWith(SITE)) { res.writeHead(403); return res.end(); }
    res.writeHead(200, { "Content-Type": TIPOS[extname(arq)] || "application/octet-stream" });
    res.end(await readFile(arq));
  } catch { res.writeHead(404); res.end(); }
});
await new Promise((ok) => srv.listen(0, "127.0.0.1", ok));
const BASE = `http://127.0.0.1:${srv.address().port}`;
const falhas = [];
const nav = await chromium.launch();
await mkdir(PRINTS, { recursive: true });
function checa(cond, msg) { if (!cond) falhas.push(msg); }

// resumo e botão principal inteiros na tela, dentro da janela e sem nada por cima (a faixa PREVIEW não conta: não pega clique)
const VISIVEL = `(()=>{const vh=innerHeight,vw=innerWidth;const m=document.querySelector('#modalRoot .modal').getBoundingClientRect();
  const r=document.getElementById('f_resumo');if(!r||!r.children.length)return 'resumo vazio';
  const alvo=[...r.children,document.querySelector('.fx-foot .btn-gold')];const fx=document.getElementById('flowPreviewFaixa');if(fx)fx.style.visibility='hidden';
  try{for(const e of alvo){const b=e.getBoundingClientRect();const nome=e.dataset.k||e.textContent.trim();
    if(b.height<10)return nome+' sem altura';
    if(b.top<Math.max(0,m.top)-1||b.bottom>Math.min(vh,m.bottom)+1||b.left<-1||b.right>vw+1)return nome+' fora da tela ('+Math.round(b.top)+'–'+Math.round(b.bottom)+' de '+vh+')';
    const el=document.elementFromPoint(b.left+b.width/2,b.top+b.height/2);if(!el||!(e===el||e.contains(el)))return nome+' coberto por '+(el&&(el.id||el.className));}
  }finally{if(fx)fx.style.visibility='';}return '';})()`;
const ROLAR = (onde) => `(()=>{const s=ehMobile()||innerWidth<=760?document.querySelector('#modalRoot .ficha-split'):document.querySelector('#modalRoot .fx-right-body');
  s.scrollTop=${onde === "fim" ? "s.scrollHeight" : "0"};return s.scrollHeight>s.clientHeight+20;})()`;
const RS = `(()=>{const o={};document.querySelectorAll('#f_resumo .fx-rs').forEach(e=>o[e.dataset.k]=e.querySelector('.v').textContent.trim());return o;})()`;
// valores do cartão detalhado (#f_calc) e do CMV ao lado do preço
const DET = `(()=>{const o={cmv:document.getElementById('f_mc').textContent.trim()};const ls=[...document.querySelectorAll('#f_calc .line.big')];
  o.mcb=ls[0].querySelector('b').textContent.trim();canaisVenda().forEach((c,i)=>{o['mc_'+c.id]=ls[i+1].querySelector('b').textContent.trim();});return o;})()`;
const igual = (a, b) => JSON.stringify(a) === JSON.stringify(b);

for (const largura of [1280, 390]) {
  const ctx = await nav.newContext({ viewport: { width: largura, height: largura < 600 ? 844 : 900 }, hasTouch: largura < 600, isMobile: largura < 600 });
  const pag = await ctx.newPage();
  const erros = [];
  pag.on("pageerror", (e) => erros.push(e.message));
  pag.on("request", (r) => { if (/supabase\.co/.test(r.url())) erros.push("chamada ao banco: " + r.url()); });
  await pag.goto(BASE + "/#/fichas-tecnicas");   // demo: mock (padrão do preview)
  await pag.waitForFunction(() => typeof DB !== "undefined" && Object.keys(DB.fichas || {}).length > 5, null, { timeout: 20000 });
  await pag.waitForTimeout(800);
  const L = largura + "px";

  // ---------- ficha comum, com preço de balcão e canais ----------
  const id = await pag.evaluate(() => { const f = Object.values(DB.fichas).find((f) => !fRev(f) && f.precoVenda > 0 && (f.comps || []).length >= 2); editFicha(f.id); return f.id; });
  await pag.waitForSelector("#f_resumo .fx-rs");
  const nCanais = await pag.evaluate(() => canaisVenda().length);
  checa(nCanais >= 1, `${L}: restaurante fictício sem canal de delivery`);
  let rs = await pag.evaluate(RS), det = await pag.evaluate(DET);
  checa(Object.keys(rs).length === 2 + nCanais, `${L} ficha: resumo com ${Object.keys(rs).length} cartões (esperado ${2 + nCanais}): ${JSON.stringify(rs)}`);
  checa(igual(rs, det), `${L} ficha: resumo ≠ cartão detalhado: ${JSON.stringify(rs)} × ${JSON.stringify(det)}`);
  checa(/%$/.test(rs.cmv) && /R\$/.test(rs.mcb), `${L} ficha: formato do resumo: ${JSON.stringify(rs)}`);
  const fonte = await pag.evaluate(() => { const v = document.querySelector("#f_resumo .fx-rs .v"); const cs = getComputedStyle(v); return [cs.fontFamily, cs.fontVariantNumeric]; });
  checa(!/Fraunces/i.test(fonte[0]) && /tabular-nums/.test(fonte[1]), `${L} ficha: número do resumo fora da fonte dos números: ${fonte.join(" / ")}`);
  let v = await pag.evaluate(VISIVEL); checa(!v, `${L} ficha, topo do formulário: ${v}`);
  await pag.waitForTimeout(450); await pag.screenshot({ path: join(PRINTS, `ficha-resumo-ficha-${largura}.png`) });
  const rola = await pag.evaluate(ROLAR("fim")); checa(rola, `${L} ficha: formulário não tem o que rolar (teste não prova nada)`);
  await pag.waitForTimeout(150);
  v = await pag.evaluate(VISIVEL); checa(!v, `${L} ficha, fim do formulário: ${v}`);
  await pag.waitForTimeout(450); await pag.screenshot({ path: join(PRINTS, `ficha-resumo-ficha-fim-${largura}.png`) });

  // mudar o preço de balcão: CMV e MC balcão mudam, foco fica no campo
  await pag.evaluate(ROLAR("topo"));
  await pag.locator("#f_preco").scrollIntoViewIfNeeded();
  await pag.locator("#f_preco").click();
  await pag.keyboard.press("End");
  await pag.keyboard.type("9");
  const foco = await pag.evaluate(() => document.activeElement && document.activeElement.id);
  checa(foco === "f_preco", `${L} ficha: digitar o preço tirou o foco do campo (${foco})`);
  let rs2 = await pag.evaluate(RS); det = await pag.evaluate(DET);
  checa(rs2.cmv !== rs.cmv && rs2.mcb !== rs.mcb, `${L} ficha: resumo não mudou com o preço: ${JSON.stringify(rs)} → ${JSON.stringify(rs2)}`);
  checa(igual(rs2, det), `${L} ficha: depois do preço, resumo ≠ cartão: ${JSON.stringify(rs2)} × ${JSON.stringify(det)}`);
  v = await pag.evaluate(VISIVEL); checa(!v, `${L} ficha, editando o preço: ${v}`);

  // mudar a quantidade do 1º produto: o custo sobe, a MC cai
  await pag.evaluate(() => { fichaEditIdx = 0; renderInsumosPanel(); });
  const qtd = pag.locator("#fx_left_custos .ins-card.edit input[type=number]");
  await qtd.scrollIntoViewIfNeeded();
  const q0 = Number(await qtd.inputValue());
  await qtd.fill(String(q0 * 3 || 300));
  const rs3 = await pag.evaluate(RS); det = await pag.evaluate(DET);
  checa(rs3.mcb !== rs2.mcb && rs3.cmv !== rs2.cmv, `${L} ficha: resumo não mudou com a quantidade: ${JSON.stringify(rs2)} → ${JSON.stringify(rs3)}`);
  checa(igual(rs3, det), `${L} ficha: depois da quantidade, resumo ≠ cartão: ${JSON.stringify(rs3)} × ${JSON.stringify(det)}`);
  v = await pag.evaluate(VISIVEL); checa(!v, `${L} ficha, editando a quantidade: ${v}`);
  // fechar sem salvar não grava nada
  const antes = await pag.evaluate((id) => JSON.stringify(DB.fichas[id]), id);
  await pag.evaluate(() => closeModal());
  checa(antes === (await pag.evaluate((id) => JSON.stringify(DB.fichas[id]), id)), `${L} ficha: fechar sem salvar mudou a ficha`);

  // ---------- ficha de revenda ----------
  const temRev = await pag.evaluate(() => { const f = Object.values(DB.fichas).find((f) => fRev(f) && f.precoVenda > 0); if (!f) return false; editFicha(f.id); return true; });
  checa(temRev, `${L}: restaurante fictício sem revenda com preço`);
  if (temRev) {
    await pag.waitForSelector("#f_resumo .fx-rs");
    rs = await pag.evaluate(RS); det = await pag.evaluate(DET);
    checa(igual(rs, det), `${L} revenda: resumo ≠ cartão: ${JSON.stringify(rs)} × ${JSON.stringify(det)}`);
    v = await pag.evaluate(VISIVEL); checa(!v, `${L} revenda, topo: ${v}`);
    await pag.evaluate(ROLAR("fim")); await pag.waitForTimeout(100);
    v = await pag.evaluate(VISIVEL); checa(!v, `${L} revenda, fim: ${v}`);
    await pag.waitForTimeout(450); await pag.screenshot({ path: join(PRINTS, `ficha-resumo-revenda-${largura}.png`) });
    await pag.evaluate(() => closeModal());
  }

  // ---------- preparado: custo da receita, por unidade e por porção ----------
  const prep = await pag.evaluate(() => { const p = Object.values(DB.insumos).find((i) => i.tipo === "preparado" && (i.comps || []).length >= 2 && i.porcaoBase > 0) || Object.values(DB.insumos).find((i) => i.tipo === "preparado" && (i.comps || []).length >= 2); if (!p) return null; editPreparado(p.id); return { id: p.id, porcao: p.porcaoBase > 0 }; });
  checa(prep, `${L}: restaurante fictício sem preparado`);
  if (prep) {
    await pag.waitForSelector("#f_resumo .fx-rs");
    rs = await pag.evaluate(RS);
    const prev = await pag.evaluate(() => document.getElementById("i_preview").textContent);
    checa(rs.receita && rs.uni && prev.includes(rs.receita) && prev.includes(rs.uni), `${L} preparado: resumo ≠ prévia do custo: ${JSON.stringify(rs)} × ${prev}`);
    checa(!prep.porcao || (rs.porcao && prev.includes(rs.porcao)), `${L} preparado: custo por porção fora do resumo: ${JSON.stringify(rs)} × ${prev}`);
    checa(!("cmv" in rs), `${L} preparado: resumo com CMV (preparado não tem preço de venda)`);
    v = await pag.evaluate(VISIVEL); checa(!v, `${L} preparado, topo: ${v}`);
    await pag.waitForTimeout(450); await pag.screenshot({ path: join(PRINTS, `ficha-resumo-preparado-${largura}.png`) });
    const rend = pag.locator("#i_rend");
    await rend.scrollIntoViewIfNeeded();
    const r0 = Number(await rend.inputValue()) || 1000;
    await rend.fill(String(r0 * 2));
    const rsP = await pag.evaluate(RS);
    checa(rsP.uni !== rs.uni && rsP.receita === rs.receita, `${L} preparado: rendimento não mudou o custo por unidade: ${JSON.stringify(rs)} → ${JSON.stringify(rsP)}`);
    await pag.evaluate(ROLAR("fim")); await pag.waitForTimeout(100);
    v = await pag.evaluate(VISIVEL); checa(!v, `${L} preparado, fim: ${v}`);
    await pag.evaluate(() => closeModal());
  }

  // ---------- escuro e tema opcional: o resumo continua à vista ----------
  await pag.evaluate((id) => { document.body.classList.add("dark"); document.body.dataset.tema = "gala"; editFicha(id); }, id);
  await pag.waitForSelector("#f_resumo .fx-rs");
  v = await pag.evaluate(VISIVEL); checa(!v, `${L} escuro + Noite de gala: ${v}`);
  await pag.waitForTimeout(450); await pag.screenshot({ path: join(PRINTS, `ficha-resumo-escuro-${largura}.png`) });
  await pag.evaluate(() => { closeModal(); document.body.classList.remove("dark"); delete document.body.dataset.tema; });

  const lado = await pag.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  checa(lado <= 0, `${L}: rolagem lateral de ${lado}px`);
  checa(!erros.length, `${L}: erros: ${erros.join(" | ")}`);
  await ctx.close();
}

await nav.close();
srv.close();
if (falhas.length) { console.log("FALHOU ficha-resumo:\n - " + falhas.join("\n - ")); process.exit(1); }
console.log("ok ficha-resumo: resumo fixo de CMV e margens na edição de ficha, revenda e preparado, em 1280 e 390 px");
