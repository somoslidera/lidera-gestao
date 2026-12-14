// Roteiro de teste da #320: banco local descartável (Postgres + PostgREST em Docker), função antiga e nova,
// aplicando as duas fases do SQL na ordem em que vão ao ar. Nada aqui fala com a produção.
// Uso: bash supabase/functions/nfe-sync/teste-local/rodar.sh   (veja o rodar.sh)
const [WT, FN_ANTIGA] = Deno.args;
const FN_NOVA = WT + "/supabase/functions/nfe-sync/index.ts";
const SECRET = "segredo-de-teste-local-com-32-caracteres-ou-mais";
const CRON = "cron-de-teste-local";
const ORG = "aaaaaaaa-0000-4000-8000-000000000001";
const C1 = "11111111000191", C2 = "22222222000192";

let falhas = 0, oks = 0;
function ok(cond: unknown, nome: string, extra?: unknown) {
  if (cond) { oks++; console.log("  ✓ " + nome); } else { falhas++; console.log("  ✗ " + nome + (extra !== undefined ? " → " + JSON.stringify(extra).slice(0, 400) : "")); }
}

// ---------- JWT service_role ----------
const b64u = (b: Uint8Array | string) => btoa(typeof b === "string" ? b : String.fromCharCode(...b)).replace(/=+$/, "").replace(/\+/g, "-").replace(/\//g, "_");
async function jwt(role: string) {
  const h = b64u(JSON.stringify({ alg: "HS256", typ: "JWT" })), p = b64u(JSON.stringify({ role, exp: Math.floor(Date.now() / 1000) + 3600 }));
  const k = await crypto.subtle.importKey("raw", new TextEncoder().encode(SECRET), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return h + "." + p + "." + b64u(new Uint8Array(await crypto.subtle.sign("HMAC", k, new TextEncoder().encode(h + "." + p))));
}
const SERVICE = await jwt("service_role");

// ---------- proxy /rest/v1 -> PostgREST ----------
const proxy = Deno.serve({ port: 53100, hostname: "127.0.0.1", onListen() {} }, async (req) => {
  const u = new URL(req.url); const alvo = "http://127.0.0.1:53000" + u.pathname.replace(/^\/rest\/v1/, "") + u.search;
  const h = new Headers(req.headers); h.delete("host");
  const r = await fetch(alvo, { method: req.method, headers: h, body: req.body ? await req.arrayBuffer() : undefined });
  const corpo = [101, 204, 205, 304].includes(r.status) ? null : await r.arrayBuffer();
  return new Response(corpo, { status: r.status, headers: r.headers });
});

// ---------- psql ----------
async function sql(q: string) {
  const c = new Deno.Command("docker", { args: ["exec", "-i", "nfe320-db", "psql", "-q", "-At", "-v", "ON_ERROR_STOP=1", "-U", "postgres"], stdin: "piped", stdout: "piped", stderr: "piped" }).spawn();
  const w = c.stdin.getWriter(); await w.write(new TextEncoder().encode(q)); await w.close();
  const o = await c.output(); const err = new TextDecoder().decode(o.stderr);
  if (!o.success) throw new Error("SQL: " + err);
  return new TextDecoder().decode(o.stdout).trim();
}

// ---------- funções ----------
async function subir(arquivo: string, porta: number) {
  const p = new Deno.Command("deno", { args: ["run", "-A", "--quiet", "--no-check", arquivo], env: { SUPABASE_URL: "http://127.0.0.1:53100", SUPABASE_SERVICE_ROLE_KEY: SERVICE, SUPABASE_ANON_KEY: SERVICE, NFE_CRON_SECRET: CRON, DENO_SERVE_ADDRESS: "tcp:127.0.0.1:" + porta }, stdout: "null", stderr: "inherit" }).spawn();
  for (let i = 0; i < 60; i++) { try { const r = await fetch("http://127.0.0.1:" + porta, { method: "OPTIONS" }); await r.text(); return p; } catch { await new Promise((r) => setTimeout(r, 500)); } }
  throw new Error("função não subiu na porta " + porta);
}
async function chama(porta: number, body: Record<string, unknown>) {
  const r = await fetch("http://127.0.0.1:" + porta, { method: "POST", headers: { "content-type": "application/json", "x-cron": CRON }, body: JSON.stringify(body) });
  return await r.json();
}

// ---------- XML sintético da Sefaz ----------
async function gzB64(s: string) {
  const cs = new CompressionStream("gzip"); const w = cs.writable.getWriter(); w.write(new TextEncoder().encode(s)); w.close();
  return btoa(String.fromCharCode(...new Uint8Array(await new Response(cs.readable).arrayBuffer())));
}
const chave = (n: number) => "4325120" + String(n).padStart(37, "0");
const agora = () => new Date(Date.now() - 3600e3).toISOString().slice(0, 19) + "-03:00";
async function retDist(cStat: string, ult: number, docs: { nsu: number; chave: string }[]) {
  const pad = (n: number) => String(n).padStart(15, "0");
  let lote = "";
  for (const d of docs) {
    const res = `<resNFe><chNFe>${d.chave}</chNFe><CNPJ>99999999000199</CNPJ><xNome>Fornecedor Teste</xNome><IE>1</IE><dhEmi>${agora()}</dhEmi><tpNF>1</tpNF><vNF>100.00</vNF><cSitNFe>1</cSitNFe></resNFe>`;
    lote += `<docZip NSU="${pad(d.nsu)}" schema="resNFe_v1.01.xsd">${await gzB64(res)}</docZip>`;
  }
  return `<retDistDFeInt><cStat>${cStat}</cStat><xMotivo>teste</xMotivo><dhResp>x</dhResp><ultNSU>${pad(ult)}</ultNSU><maxNSU>${pad(ult)}</maxNSU>${lote ? "<loteDistDFeInt>" + lote + "</loteDistDFeInt>" : ""}</retDistDFeInt>`;
}
// certificados de teste gerados na hora (autoassinados, descartáveis)
const TMP = await Deno.makeTempDir();
for (const n of [1, 2]) {
  const o = await new Deno.Command("openssl", { args: ["req", "-x509", "-newkey", "rsa:2048", "-nodes", "-keyout", `${TMP}/k${n}.pem`, "-out", `${TMP}/c${n}.pem`, "-subj", `/CN=EMPRESA TESTE ${n}`, "-days", "30"], stdout: "null", stderr: "null" }).output();
  if (!o.success) throw new Error("openssl falhou");
}
const cert1 = await Deno.readTextFile(TMP + "/c1.pem"), key1 = await Deno.readTextFile(TMP + "/k1.pem");
const cert2 = await Deno.readTextFile(TMP + "/c2.pem"), key2 = await Deno.readTextFile(TMP + "/k2.pem");
const der = (pem: string) => pem.replace(/-----[^-]+-----/g, "").replace(/\s+/g, "");
const lit = (s: string) => "'" + s.replace(/'/g, "''") + "'";
const linha = async (cnpj: string, col: string) => await sql(`select ${col} from nfe_integracoes where org_id='${ORG}' and cnpj='${cnpj}';`);
const dest = async (n: number) => await sql(`select coalesce(cnpj_dest,'NULL') from nfe_recebidas where chave='${chave(n)}';`);

const procs: Deno.ChildProcess[] = [];
try {
  // ---------- semente: restaurante com 1 integração e 2 notas ----------
  await sql(`truncate nfe_integracoes, nfe_recebidas, organizacoes;
    insert into organizacoes(id,nome) values ('${ORG}','Restaurante Demo');
    insert into nfe_integracoes(org_id,cnpj,cert_pem,key_pem,cert_validade,ult_nsu,criado_em) values ('${ORG}','${C1}',${lit(cert1)},${lit(key1)},'2027-01-01','000000000000010', now()-interval '30 days');
    insert into nfe_recebidas(org_id,chave,nsu,status,fornecedor,dh_emi,valor) values ('${ORG}','${chave(1)}','000000000000009','resumo','F', now()-interval '1 day',10),('${ORG}','${chave(2)}','000000000000010','resumo','F', now()-interval '1 day',10);`);

  console.log("FASE 0 · esquema de hoje, função de hoje");
  const ANT = 8001, NOVA = 8002;
  procs.push(await subir(FN_ANTIGA, ANT));
  let r = await chama(ANT, { acao: "status", orgId: ORG });
  ok(r.ok && r.cfg?.cnpj === C1, "função antiga lê a integração", r);
  r = await chama(ANT, { acao: "importar", orgId: ORG, xml: await retDist("138", 11, [{ nsu: 11, chave: chave(3) }]) });
  ok(r.ok && r.resumos === 1, "função antiga importa uma nota", r);

  console.log("FASE 1 aplicada (aditiva)");
  await sql(await Deno.readTextFile(WT + "/supabase/nfe-multi-cnpj-1.sql"));
  ok((await sql(`select count(*) from nfe_recebidas where cnpj_dest is null;`)) === "0", "notas antigas ganharam cnpj_dest");
  ok((await dest(3)) === C1, "nota da fase 0 ficou no CNPJ 1");
  r = await chama(ANT, { acao: "importar", orgId: ORG, xml: await retDist("138", 12, [{ nsu: 12, chave: chave(4) }]) });
  ok(r.ok && r.resumos === 1, "função ANTIGA continua importando depois da fase 1", r);
  ok((await dest(4)) === "NULL", "nota gravada pela função antiga fica sem cnpj_dest (esperado)");
  r = await chama(ANT, { acao: "config", orgId: ORG, ciencia_auto: true });
  ok(r.ok, "função ANTIGA continua salvando a config depois da fase 1", r);
  r = await chama(ANT, { acao: "ponteiro", orgId: ORG });
  ok(r.ok && r.soap.includes(`<CNPJ>${C1}</CNPJ>`), "função antiga: ponteiro igual", r);

  console.log("FUNÇÃO NOVA no ar, antes da fase 2");
  procs.push(await subir(FN_NOVA, NOVA));
  r = await chama(NOVA, { acao: "status", orgId: ORG });
  ok(r.ok && r.cfg?.cnpj === C1 && r.cfgs?.length === 1 && r.cfgs[0].principal === true, "status sem cnpj = principal, cfgs com 1", r);
  r = await chama(NOVA, { acao: "ponteiro", orgId: ORG });
  ok(r.ok && r.cnpj === C1 && r.soap.includes(`<CNPJ>${C1}</CNPJ>`), "ponteiro sem cnpj (n8n de hoje) = CNPJ 1", r);
  ok([1, 2, 3, 4].every((n) => r.pendentes_ciencia.includes(chave(n))), "fila de ciência do principal inclui a nota sem cnpj_dest", r.pendentes_ciencia);
  r = await chama(NOVA, { acao: "importar", orgId: ORG, xml: await retDist("137", 12, []) });
  ok(r.ok && r.cnpj === C1, "importar sem cnpj (n8n de hoje) = CNPJ 1", r);
  r = await chama(NOVA, { acao: "config", orgId: ORG, cnpj: C2 });
  ok(!r.ok, "segundo CNPJ antes da fase 2 é recusado pelo banco (esperado)", r);
  ok((await linha(C1, "ult_nsu")) === "000000000000012" && (await sql(`select count(*) from nfe_integracoes;`)) === "1", "integração 1 intacta depois da recusa");

  console.log("FASE 2 aplicada (troca a chave)");
  await sql(await Deno.readTextFile(WT + "/supabase/nfe-multi-cnpj-2.sql"));
  ok((await dest(4)) === C1, "fase 2 completa o cnpj_dest da nota gravada pela função antiga");
  r = await chama(ANT, { acao: "config", orgId: ORG, ciencia_auto: true });
  ok(!r.ok, "função ANTIGA deixa de salvar config depois da fase 2 (por isso o deploy vem antes)", r);

  console.log("DOIS CNPJs");
  r = await chama(NOVA, { acao: "config", orgId: ORG, cnpj: C2 });
  ok(r.ok && r.novo === true && r.cnpj === C2, "config com CNPJ novo cria outra integração", r);
  ok((await linha(C2, "ativo")) === "f", "CNPJ novo sem certificado entra desligado");
  ok((await linha(C1, "cert_pem")) === cert1.trim() || (await linha(C1, "length(cert_pem)")) === String(cert1.length), "certificado do CNPJ 1 intacto");
  ok((await linha(C1, "ult_nsu")) === "000000000000012", "ponteiro do CNPJ 1 intacto");
  r = await chama(NOVA, { acao: "config", orgId: ORG, cnpj: C2, cert_pem: cert2, key_pem: key2, apelido: "Delivery", ativo: true, cert_validade: "2027-07-29" });
  ok(r.ok && r.novo === false, "config do CNPJ 2 com certificado", r);
  r = await chama(NOVA, { acao: "importar", orgId: ORG, cnpj: C2, xml: await retDist("138", 1, [{ nsu: 1, chave: chave(5) }]) });
  ok(r.ok && r.cnpj === C2 && r.resumos === 1, "importar com cnpj 2", r);
  ok((await dest(5)) === C2, "nota do CNPJ 2 marcada com o CNPJ 2");
  ok((await linha(C2, "ult_nsu")) === "000000000000001" && (await linha(C1, "ult_nsu")) === "000000000000012", "cada CNPJ com o seu ponteiro");
  r = await chama(NOVA, { acao: "importar", orgId: ORG, xml: await retDist("138", 13, [{ nsu: 13, chave: chave(6) }]) });
  ok(r.ok && r.cnpj === C1 && (await dest(6)) === C1, "importar sem cnpj continua no CNPJ 1", r);
  r = await chama(NOVA, { acao: "ponteiro", orgId: ORG, cnpj: C2 });
  ok(r.ok && r.soap.includes(`<CNPJ>${C2}</CNPJ>`) && JSON.stringify(r.pendentes_ciencia) === JSON.stringify([chave(5)]), "ponteiro do CNPJ 2: consulta e ciência só dele", r);
  r = await chama(NOVA, { acao: "ponteiro", orgId: ORG });
  ok(r.ok && !r.pendentes_ciencia.includes(chave(5)), "ciência do CNPJ 1 não pega nota do CNPJ 2", r.pendentes_ciencia);
  r = await chama(NOVA, { acao: "assinar", orgId: ORG, chave: chave(5) });
  ok(r.ok && r.cnpj === C2 && r.envelope.includes(`<CNPJ>${C2}</CNPJ>`) && r.envelope.includes(der(cert2)) && !r.envelope.includes(der(cert1)), "assinatura da nota do CNPJ 2 usa o certificado do CNPJ 2", { cnpj: r.cnpj, erro: r.erro });
  r = await chama(NOVA, { acao: "assinar", orgId: ORG, chave: chave(1) });
  ok(r.ok && r.cnpj === C1 && r.envelope.includes(der(cert1)), "assinatura da nota do CNPJ 1 usa o certificado do CNPJ 1", { cnpj: r.cnpj, erro: r.erro });
  r = await chama(NOVA, { acao: "lista", orgId: ORG });
  ok(r.ok && r.notas.length === 6 && r.notas.find((n: any) => n.chave === chave(5))?.cnpjDest === C2, "lista sem cnpj traz as notas dos dois, com o CNPJ de cada", r.notas?.length);
  r = await chama(NOVA, { acao: "lista", orgId: ORG, cnpj: C2 });
  ok(r.ok && r.notas.length === 1 && r.notas[0].chave === chave(5), "lista filtrada pelo CNPJ 2", r.notas?.length);
  r = await chama(NOVA, { acao: "status", orgId: ORG });
  ok(r.ok && r.cfgs.length === 2 && r.cfgs[0].cnpj === C1 && r.cfgs[0].principal && r.cfgs[1].apelido === "Delivery" && r.cfgs[1].contagem.resumo === 1 && r.cfgs[0].contagem.resumo === 5 && r.cfg.cnpj === C1, "status: os dois CNPJs, principal primeiro, contagem por CNPJ", r.cfgs?.map((c: any) => [c.cnpj, c.contagem]));
  r = await chama(NOVA, { acao: "status", orgId: ORG, cnpj: C2 });
  ok(r.ok && r.cfg.cnpj === C2, "status pedindo o CNPJ 2", r.cfg?.cnpj);
  r = await chama(NOVA, { acao: "desligar", orgId: ORG, cnpj: C2 });
  ok(r.ok && (await linha(C2, "ativo")) === "f" && (await linha(C1, "ativo")) === "t", "desligar o CNPJ 2 não mexe no 1", r);
  r = await chama(NOVA, { acao: "ligar", orgId: ORG, cnpj: C2 });
  ok(r.ok && (await linha(C2, "ativo")) === "t", "ligar o CNPJ 2");
  r = await chama(NOVA, { acao: "desligar", orgId: ORG });
  ok(r.ok && (await linha(C1, "ativo")) === "f" && (await linha(C2, "ativo")) === "t", "desligar sem cnpj (tela antiga) = só o principal", r);
  await chama(NOVA, { acao: "ligar", orgId: ORG });
  r = await chama(NOVA, { acao: "certs" });
  const usos = (r.certs || []).map((c: any) => c.uso);
  ok(r.ok && usos.includes("Notas da Sefaz (Delivery)") && usos.includes("Notas da Sefaz (CNPJ 11.111.111/0001-91)"), "alerta de vencimento: um por certificado, com o nome do CNPJ", usos);
  // NSU é por CNPJ: o NSU 1 do CNPJ 2 não pode tirar da fila o NSU 1 pendente do CNPJ 1
  await sql(`update nfe_integracoes set nsus_pendentes='["000000000000001","000000000000002"]' where org_id='${ORG}' and cnpj='${C1}';`);
  r = await chama(NOVA, { acao: "importar", orgId: ORG, consulta_nsu: "2", xml: await retDist("656", 13, []) });
  ok(r.ok && r.pendentes === 2 && (await linha(C1, "nsus_pendentes")).includes("000000000000001"), "pendência de NSU do CNPJ 1 não some por causa de nota do CNPJ 2", r);
  r = await chama(NOVA, { acao: "config", orgId: ORG, ciencia_auto: false });
  ok(r.ok && r.cnpj === C1 && (await linha(C1, "ciencia_auto")) === "f" && (await linha(C2, "ciencia_auto")) === "t", "config sem cnpj (tela antiga) mexe só no principal", r);
  r = await chama(NOVA, { acao: "importar", orgId: ORG, cnpj: "33333333000193", xml: "" });
  ok(!r.ok && /não está configurado/.test(r.erro || ""), "CNPJ que não é do restaurante é recusado", r);
} catch (e) { falhas++; console.log("  ✗ ERRO: " + (e as Error).message); }
finally { for (const p of procs) { try { p.kill(); } catch { /* já saiu */ } } await proxy.shutdown(); }
console.log(`\nresultado: ${oks} ok, ${falhas} falha(s)`);
Deno.exit(falhas ? 1 : 0);
