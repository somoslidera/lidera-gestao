// Teste do cadastro da Equipe: a senha digitada para um membro nunca fica guardada no JSON da organização.
// Abre o membro, confere que o campo de senha vem vazio (e mascarado), salva e confere que nenhum membro
// da Equipe ficou com o campo `senha` (nem os que já tinham de antes). Roda contra o _site/ (sem banco):
//
//   python3 ../preview_build.py && node membro-senha.mjs
import { chromium } from "playwright";
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { extname, resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const AQUI = dirname(fileURLToPath(import.meta.url));
const SITE = resolve(AQUI, "../../_site");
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
const b = await chromium.launch(); const p = await b.newPage(); const out = []; let ok = true;
const erros = []; p.on("pageerror", (e) => erros.push(e.message));
const checa = (c, msg) => { out.push((c ? "ok   " : "FAIL ") + msg); if (!c) ok = false; };
await p.goto(BASE + "/?demo=base", { waitUntil: "load" }); await p.waitForTimeout(1500);
await p.evaluate(() => {
  DB.equipe = [
    { id: "m1", nome: "Ana", email: "ana@x.com", senha: "antiga1", nivel: "compras", permissoes: [] },
    { id: "m2", nome: "Beto", email: "beto@x.com", senha: "antiga2", nivel: "compras", permissoes: [] },
  ];
  editMembro("m1");
});
await p.waitForSelector("#mb_senha");
const campo = await p.evaluate(() => { const i = document.querySelector("#mb_senha"); return { v: i.value, t: i.type }; });
checa(campo.v === "", "o campo de senha abre vazio (não mostra a senha guardada)");
checa(campo.t === "password", "o campo de senha é mascarado");
await p.fill("#mb_senha", "nova123");
await p.evaluate(() => saveMembro()); await p.waitForTimeout(300);
const r = await p.evaluate(() => DB.equipe.map((x) => ({ id: x.id, tem: "senha" in x, nome: x.nome })));
checa(r.length === 2 && r.every((x) => !x.tem), "depois de salvar, nenhum membro tem senha guardada (" + JSON.stringify(r) + ")");
checa(r.find((x) => x.id === "m1")?.nome === "Ana", "o resto do membro continua salvo");
checa(!erros.length, "sem erro de JavaScript" + (erros.length ? ": " + erros[0] : ""));
console.log(out.join("\n")); await b.close(); srv.close(); process.exit(ok ? 0 : 1);
