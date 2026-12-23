// ============================================================================
// nfe-sync · Edge Function (Supabase / Deno)
// ----------------------------------------------------------------------------
// Puxa da Sefaz (NFeDistribuicaoDFe, Ambiente Nacional) as NF-e emitidas contra o CNPJ do restaurante,
// usando o e-CNPJ A1 guardado em nfe_integracoes (mTLS). NADA vira lançamento: cada nota entra na
// caixa de entrada (nfe_recebidas) e alguém do fiscal revisa e lança pelo app.
//   · resNFe   -> status 'resumo' (sem XML ainda); se ciencia_auto, registra Ciência da Operação (210210)
//   · procNFe  -> status 'nova' com a nota parseada (itens, unidades, impostos, duplicatas)
//   · eventos  -> guardados na nota (cancelamento muda status para 'cancelada')
// Regras da Sefaz: usar sempre o ultNSU devolvido; depois de 137 (nada novo) esperar 1 h; 656 = bloqueio de 1 h.
// Ações (POST JSON {acao, orgId, cnpj?}): status | config | sync | lista | nota | lancada | ignorar | reabrir | manifestar | importar | cron | certs (admin: validade dos certificados) | saude (admin ou cron: sinal verde, amarelo, vermelho ou desligado por CNPJ; com avisar:true e x-cron, avisa no WhatsApp quando muda, #435)
// Mais de um CNPJ por restaurante (#320): cada CNPJ é uma linha em nfe_integracoes e cada nota guarda o seu
// (nfe_recebidas.cnpj_dest). Chamada SEM cnpj (os fluxos do n8n de antes, telas antigas) vale o CNPJ principal,
// o mais antigo do restaurante. A ciência sempre usa o certificado do CNPJ da própria nota.
// Auth: JWT do usuário (admin/consultor/dono/membro) ou header x-cron = NFE_CRON_SECRET. Na ação saude, o x-cron também pode ser NFE_SAUDE_SECRET (job do banco, #552).
// Deploy: supabase functions deploy nfe-sync --project-ref fvcbxorfstqqeewocxkf --use-api --no-verify-jwt
// ============================================================================
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { classificar, contarAguardandoXml, decidirAvisos, textoAviso, resumo as resumoSaude, fmtCnpj as fmtCnpjSaude } from "./saude.mjs";

const SB_URL = Deno.env.get("SUPABASE_URL")!;
const SB_SERVICE = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const SB_ANON = Deno.env.get("SUPABASE_ANON_KEY")!;
const CRON_SECRET = Deno.env.get("NFE_CRON_SECRET") || "";
const SAUDE_SECRET = Deno.env.get("NFE_SAUDE_SECRET") || "";   // só para a ação saude: o job nfe_saude do banco (pg_cron) chama com ele, sem precisar do NFE_CRON_SECRET da automação de consulta (#552)
const AVISO_URL = Deno.env.get("OBSERVA_WEBHOOK_URL") || "";   // o mesmo fluxo do n8n que entrega o report do Flow Observa no WhatsApp interno (#435)
const AVISO_LINK = Deno.env.get("OBSERVA_LINK") || "";
async function enviarAviso(texto: string): Promise<{ ok: boolean; status: number; erro: string | null }> {
  const ctrl = new AbortController(), t = setTimeout(() => ctrl.abort(), 45000);
  try { const res = await fetch(AVISO_URL, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ texto }), signal: ctrl.signal });
    const corpo = await res.text().catch(() => ""); return { ok: res.ok, status: res.status, erro: res.ok ? null : corpo.replace(/\s+/g, " ").slice(0, 300) || "sem corpo" };
  } catch (e) { return { ok: false, status: 0, erro: String((e as Error)?.message || e).slice(0, 300) }; } finally { clearTimeout(t); }
}
const admin = createClient(SB_URL, SB_SERVICE, { auth: { persistSession: false } });

const URL_DIST = "https://www1.nfe.fazenda.gov.br/NFeDistribuicaoDFe/NFeDistribuicaoDFe.asmx";
const URL_EVENTO = "https://www.nfe.fazenda.gov.br/NFeRecepcaoEvento4/NFeRecepcaoEvento4.asmx";
const CORS = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-cron", "Access-Control-Allow-Methods": "POST, OPTIONS" };
const json = (d: unknown, s = 200) => new Response(JSON.stringify(d), { status: s, headers: { ...CORS, "Content-Type": "application/json" } });
const num = (v: any) => { const n = Number(String(v ?? "").replace(",", ".")); return isFinite(n) ? n : 0; };
const r2 = (v: number) => Math.round(v * 100) / 100;
const tag = (x: string, t: string) => { const m = x.match(new RegExp("<" + t + "(?:\\s[^>]*)?>([\\s\\S]*?)</" + t + ">")); return m ? m[1].trim() : ""; };
const bloco = (x: string, t: string) => { const m = x.match(new RegExp("<" + t + "(?:\\s[^>]*)?>[\\s\\S]*?</" + t + ">")); return m ? m[0] : ""; };
const unesc = (s: string) => s.replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&apos;/g, "'");
const pad15 = (n: string | number) => String(n).replace(/\D/g, "").padStart(15, "0");
const soDig = (v: unknown) => String(v ?? "").replace(/\D/g, "");

// ---------------- integração por (restaurante, CNPJ) ----------------
// Todas as integrações do restaurante, a principal (mais antiga) primeiro.
async function integracoes(orgId: string, cols = "*") {
  const { data, error } = await admin.from("nfe_integracoes").select(cols).eq("org_id", orgId).order("criado_em", { ascending: true }).order("cnpj", { ascending: true });
  if (error) throw new Error(error.message);
  return (data || []) as any[];
}
// Com cnpj: aquela integração (ou null). Sem cnpj: a principal.
async function integ(orgId: string, cnpj?: unknown) {
  const todas = await integracoes(orgId);
  const c = soDig(cnpj);
  const i = c ? todas.find((x) => x.cnpj === c) : todas[0];
  return i ? { ...i, _principal: i.cnpj === todas[0].cnpj } : null;
}
// Grava numa integração só (antes de #320 era .eq("org_id") e pegava a única linha).
const updInteg = (c: any, patch: Record<string, unknown>) => admin.from("nfe_integracoes").update(patch).eq("org_id", c.org_id).eq("cnpj", c.cnpj);
// Notas de um CNPJ. Nota sem cnpj_dest é de antes de #320 e pertence à principal.
const doCnpj = (q: any, c: any) => c._principal ? q.or(`cnpj_dest.eq.${c.cnpj},cnpj_dest.is.null`) : q.eq("cnpj_dest", c.cnpj);
// Integração dona de uma nota (para assinar a ciência com o certificado certo).
async function integDaNota(orgId: string, chave: string, cnpjPedido?: unknown) {
  if (soDig(cnpjPedido)) return await integ(orgId, cnpjPedido);
  const { data: n } = await admin.from("nfe_recebidas").select("cnpj_dest").eq("org_id", orgId).eq("chave", chave).maybeSingle();
  return await integ(orgId, n?.cnpj_dest || undefined);
}

// ---------------- auth ----------------
async function usuarioAutorizado(req: Request, orgId: string) {
  if (CRON_SECRET && req.headers.get("x-cron") === CRON_SECRET) return { email: "cron", cron: true };
  const auth = req.headers.get("Authorization") || ""; const t = auth.replace(/^Bearer\s+/i, "");
  if (!t) return null;
  const sb = createClient(SB_URL, SB_ANON, { global: { headers: { Authorization: auth } } });
  const { data: { user } } = await sb.auth.getUser(t);
  if (!user) return null;
  const { data: perfil } = await admin.from("perfis").select("papel, org_id").eq("id", user.id).maybeSingle();
  if (perfil && (perfil.papel === "admin" || perfil.papel === "consultor")) return { email: user.email, cron: false };
  if (perfil && perfil.org_id === orgId) return { email: user.email, cron: false };
  const { data: org } = await admin.from("organizacoes").select("dados").eq("id", orgId).maybeSingle();
  const email = (user.email || "").toLowerCase();
  const dono = ((org?.dados?.conta?.email) || "").toLowerCase();
  const membro = (org?.dados?.equipe || []).some((m: any) => (m.email || "").toLowerCase() === email);
  if (email && (email === dono || membro)) return { email: user.email, cron: false };
  return null;
}

// ---------------- mTLS ----------------
const clientes = new Map<string, any>();
function mtls(c: any) {
  const k = c.org_id + ":" + c.cnpj + ":" + (c.cert_pem || "").length;
  let cl = clientes.get(k);
  if (!cl) {
    if (!c.cert_pem || !c.key_pem) throw new Error("Certificado e chave privada são obrigatórios");
    cl = (Deno as any).createHttpClient({ cert: c.cert_pem, key: c.key_pem, certChain: c.cert_pem, privateKey: c.key_pem, http1: true, http2: false });   // a Sefaz exige HTTP/1.1 (com h2 dá "endpoint requires HTTP/1.1")
    clientes.set(k, cl);
  }
  return cl;
}
async function soap(c: any, url: string, action: string, body: string) {
  const env = `<?xml version="1.0" encoding="utf-8"?><soap12:Envelope xmlns:soap12="http://www.w3.org/2003/05/soap-envelope"><soap12:Body>${body}</soap12:Body></soap12:Envelope>`;
  const r = await fetch(url, { method: "POST", client: mtls(c), headers: { "Content-Type": `application/soap+xml; charset=utf-8; action="${action}"`, "User-Agent": "Mozilla/5.0 (compatible; FlowLidera/1.0; +https://flow.somoslidera.com.br)", "Accept": "application/soap+xml, text/xml, */*", "Accept-Encoding": "identity", "Connection": "close" }, body: env } as any);
  const txt = await r.text();
  if (!r.ok) throw new Error("Sefaz HTTP " + r.status + ": " + txt.slice(0, 200));
  return txt;
}

// ---------------- distribuição ----------------
async function distribuicao(c: any, ultNSU: string) {
  const body = `<nfeDistDFeInteresse xmlns="http://www.portalfiscal.inf.br/nfe/wsdl/NFeDistribuicaoDFe"><nfeDadosMsg><distDFeInt xmlns="http://www.portalfiscal.inf.br/nfe" versao="1.01"><tpAmb>1</tpAmb><cUFAutor>${c.cuf_autor || 26}</cUFAutor><CNPJ>${c.cnpj}</CNPJ><distNSU><ultNSU>${pad15(ultNSU)}</ultNSU></distNSU></distDFeInt></nfeDadosMsg></nfeDistDFeInteresse>`;
  const x = await soap(c, URL_DIST, "http://www.portalfiscal.inf.br/nfe/wsdl/NFeDistribuicaoDFe/nfeDistDFeInteresse", body);
  return await parseRetDistAsync(x);
}
async function gunzipAsync(gz: Uint8Array): Promise<string> {
  const ds = new DecompressionStream("gzip"); const w = ds.writable.getWriter(); w.write(gz); w.close();
  return await new Response(ds.readable).text();
}
async function parseRetDistAsync(x: string) {
  const docs: { nsu: string; schema: string; xml: string }[] = [];
  for (const m of x.matchAll(/<docZip NSU="(\d+)" schema="([^"]+)">([^<]+)<\/docZip>/g)) {
    try { const gz = Uint8Array.from(atob(m[3]), (ch) => ch.charCodeAt(0)); docs.push({ nsu: m[1], schema: m[2], xml: await gunzipAsync(gz) }); } catch (e) { docs.push({ nsu: m[1], schema: m[2], xml: "" }); }
  }
  return { cStat: tag(x, "cStat"), xMotivo: tag(x, "xMotivo"), ultNSU: tag(x, "ultNSU"), maxNSU: tag(x, "maxNSU"), dhResp: tag(x, "dhResp"), docs };
}

// ---------------- parse da NF-e completa ----------------
const TPAG: Record<string, string> = { "01": "Dinheiro", "02": "Cheque", "03": "Cartão de crédito", "04": "Cartão de débito", "05": "Crédito loja", "10": "Vale alimentação", "11": "Vale refeição", "13": "Vale combustível", "14": "Duplicata mercantil", "15": "Boleto", "16": "Depósito", "17": "PIX", "18": "Transferência", "19": "Fidelidade", "90": "Sem pagamento", "99": "Outros" };
function parseNota(xml: string) {
  const inf = bloco(xml, "infNFe"); const ide = bloco(inf, "ide"); const emit = bloco(inf, "emit"); const dest = bloco(inf, "dest"); const tot = bloco(inf, "ICMSTot"); const transp = bloco(inf, "transp"); const cobr = bloco(inf, "cobr"); const infAdic = bloco(inf, "infAdic");
  const chave = (inf.match(/Id="NFe(\d{44})"/) || [])[1] || tag(xml, "chNFe");
  const itens: any[] = [];
  for (const d of inf.matchAll(/<det nItem="(\d+)">([\s\S]*?)<\/det>/g)) {
    const p = bloco(d[2], "prod"); const imp = bloco(d[2], "imposto");
    const icmsST = num(tag(bloco(imp, "ICMS"), "vICMSST")) + num(tag(bloco(imp, "ICMS"), "vFCPST"));
    const ipi = num(tag(bloco(imp, "IPI"), "vIPI"));
    itens.push({ n: +d[1], cProd: unesc(tag(p, "cProd")), xProd: unesc(tag(p, "xProd")), ncm: tag(p, "NCM"), ean: tag(p, "cEAN"), eanTrib: tag(p, "cEANTrib"), uCom: unesc(tag(p, "uCom")), qCom: num(tag(p, "qCom")), vUnCom: num(tag(p, "vUnCom")), vProd: num(tag(p, "vProd")), cfop: tag(p, "CFOP"), uTrib: unesc(tag(p, "uTrib")), qTrib: num(tag(p, "qTrib")), vDesc: num(tag(p, "vDesc")), vFrete: num(tag(p, "vFrete")), vSeg: num(tag(p, "vSeg")), vOutro: num(tag(p, "vOutro")), icmsST: r2(icmsST), ipi: r2(ipi), infAd: unesc(tag(d[2], "infAdProd")) });
  }
  const dups = [...cobr.matchAll(/<dup>([\s\S]*?)<\/dup>/g)].map((m) => ({ n: tag(m[1], "nDup"), venc: tag(m[1], "dVenc"), valor: num(tag(m[1], "vDup")) }));
  const pags = [...inf.matchAll(/<detPag>([\s\S]*?)<\/detPag>/g)].map((m) => ({ tPag: tag(m[1], "tPag"), nome: TPAG[tag(m[1], "tPag")] || tag(m[1], "tPag"), valor: num(tag(m[1], "vPag")) }));
  const prot = bloco(xml, "protNFe");
  return {
    chave, nNF: tag(ide, "nNF"), serie: tag(ide, "serie"), dhEmi: tag(ide, "dhEmi"), natOp: unesc(tag(ide, "natOp")), tpNF: tag(ide, "tpNF"), finNFe: tag(ide, "finNFe"),
    emit: { cnpj: tag(emit, "CNPJ") || tag(emit, "CPF"), nome: unesc(tag(emit, "xNome")), fant: unesc(tag(emit, "xFant")), ie: tag(emit, "IE"), uf: tag(bloco(emit, "enderEmit"), "UF"), mun: unesc(tag(bloco(emit, "enderEmit"), "xMun")) },
    dest: { cnpj: tag(dest, "CNPJ") || tag(dest, "CPF"), nome: unesc(tag(dest, "xNome")) },
    totais: { vProd: num(tag(tot, "vProd")), vFrete: num(tag(tot, "vFrete")), vSeg: num(tag(tot, "vSeg")), vDesc: num(tag(tot, "vDesc")), vOutro: num(tag(tot, "vOutro")), vIPI: num(tag(tot, "vIPI")), vST: num(tag(tot, "vST")) + num(tag(tot, "vFCPST")), vICMS: num(tag(tot, "vICMS")), vNF: num(tag(tot, "vNF")) },
    transp: { modFrete: tag(transp, "modFrete"), nome: unesc(tag(bloco(transp, "transporta"), "xNome")) },
    pagamentos: pags, duplicatas: dups, infCpl: unesc(tag(infAdic, "infCpl")).slice(0, 2000),
    protocolo: { nProt: tag(prot, "nProt"), dhRecbto: tag(prot, "dhRecbto"), cStat: tag(prot, "cStat") },
    itens,
  };
}
// bonificação ou troca: pela natureza da operação e pelo CFOP (x910/x911); "sem pagamento" quando só há tPag 90, sem boleto e a natureza é remessa ou outras saídas
function tipoNotaDe(n: any) {
  if (!n) return { tipoNota: "", semPagto: false, natOp: "" };
  const nat = String(n.natOp || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
  const cfops = (n.itens || []).map((i: any) => String(i.cfop || "").replace(/\D/g, "")).filter(Boolean);
  let tipoNota = "";
  if (/bonific|brinde|doac|amostra gr/.test(nat) || (cfops.length && cfops.every((c: string) => /^[1256]91[01]$/.test(c)))) tipoNota = "bonif";
  else if (/\btrocas?\b/.test(nat)) tipoNota = "troca";   // "substituição" não: pegaria "substituição tributária"
  const tp = (n.pagamentos || []).map((p: any) => String(p.tPag || ""));
  const semPagto = !tipoNota && tp.length > 0 && tp.every((t: string) => t === "90") && !(n.duplicatas || []).some((d: any) => +d.valor > 0) && /\bremessa\b|\boutras? saidas?\b/.test(nat);
  return { tipoNota, semPagto, natOp: String(n.natOp || "") };
}
function parseResumo(xml: string) {
  return { chave: tag(xml, "chNFe"), cnpj: tag(xml, "CNPJ") || tag(xml, "CPF"), nome: unesc(tag(xml, "xNome")), ie: tag(xml, "IE"), dhEmi: tag(xml, "dhEmi"), tpNF: tag(xml, "tpNF"), vNF: num(tag(xml, "vNF")), cSitNFe: tag(xml, "cSitNFe"), nsu: tag(xml, "NSU") };
}
function parseEvento(xml: string) {
  return { chave: tag(xml, "chNFe"), tpEvento: tag(xml, "tpEvento"), xEvento: unesc(tag(xml, "xEvento") || tag(xml, "descEvento")), dhEvento: tag(xml, "dhEvento"), nSeq: tag(xml, "nSeqEvento"), cStat: tag(bloco(xml, "retEvento"), "cStat") };
}

// grava os documentos de uma resposta na caixa de entrada
// Aviso (evento) de uma nota que o Flow não tem: não é nota a lançar e o XML não vem. Fica guardado fora da caixa de entrada; se a nota chegar depois, volta sozinho.
const SO_EVENTO = "Só aviso da Sefaz sobre nota que não chegou ao Flow (sem XML)";
async function guardarDocs(orgId: string, cnpjDest: string, docs: { nsu: string; schema: string; xml: string }[]) {   // cnpjDest = CNPJ da integração que buscou (#320)
  const res = { resumos: 0, notas: 0, eventos: 0, novas: 0, canceladas: 0, erros: [] as string[] };
  for (const d of docs) {
    try {
      if (!d.xml) { res.erros.push(d.nsu + ": sem conteúdo"); continue; }
      if (/^resNFe/.test(d.schema)) {
        const r = parseResumo(d.xml); res.resumos++;
        const { data: ex } = await admin.from("nfe_recebidas").select("status, motivo, cnpj_dest").eq("org_id", orgId).eq("chave", r.chave).maybeSingle();
        if (ex) { const soEv = ex.status === "ignorada" && ex.motivo === SO_EVENTO;
          await admin.from("nfe_recebidas").update({ resumo: r, atualizado_em: new Date().toISOString(), ...(ex.cnpj_dest ? {} : { cnpj_dest: cnpjDest }), ...(soEv ? { status: "resumo", motivo: null, fornecedor: r.nome, cnpj_emit: r.cnpj, dh_emi: r.dhEmi || null, valor: r.vNF } : {}), ...(r.cSitNFe === "3" && ex.status !== "lancada" ? { status: "cancelada" } : {}) }).eq("org_id", orgId).eq("chave", r.chave); continue; }
        await admin.from("nfe_recebidas").insert({ org_id: orgId, cnpj_dest: cnpjDest, chave: r.chave, nsu: d.nsu, status: r.cSitNFe === "3" ? "cancelada" : "resumo", fornecedor: r.nome, cnpj_emit: r.cnpj, dh_emi: r.dhEmi || null, valor: r.vNF, resumo: r });
      } else if (/^procNFe/.test(d.schema)) {
        const n = parseNota(d.xml); res.notas++;
        if (n.tpNF === "0" || !n.itens.length) { /* nota de entrada emitida pelo próprio ou sem itens: guarda mesmo assim */ }
        const { data: ex } = await admin.from("nfe_recebidas").select("status, motivo, cnpj_dest").eq("org_id", orgId).eq("chave", n.chave).maybeSingle();
        const base = { ...(ex?.cnpj_dest ? {} : { cnpj_dest: cnpjDest }), nsu: d.nsu, fornecedor: n.emit.nome, cnpj_emit: n.emit.cnpj, nnf: n.nNF, serie: n.serie, dh_emi: n.dhEmi || null, valor: n.totais.vNF, n_itens: n.itens.length, nota: n, xml: d.xml, atualizado_em: new Date().toISOString() };
        if (ex) { const soEv = ex.status === "ignorada" && ex.motivo === SO_EVENTO; const st = (ex.status === "resumo" || soEv) ? "nova" : ex.status; await admin.from("nfe_recebidas").update({ ...base, status: st, ...(soEv ? { motivo: null } : {}) }).eq("org_id", orgId).eq("chave", n.chave); if (st === "nova" && ex.status !== "nova") res.novas++; }
        else { await admin.from("nfe_recebidas").insert({ org_id: orgId, chave: n.chave, status: "nova", ...base }); res.novas++; }
      } else if (/Evento/.test(d.schema)) {
        const e = parseEvento(d.xml); res.eventos++;
        const { data: ex } = await admin.from("nfe_recebidas").select("status, eventos").eq("org_id", orgId).eq("chave", e.chave).maybeSingle();
        if (!ex) { const canc = e.tpEvento === "110111"; await admin.from("nfe_recebidas").insert({ org_id: orgId, cnpj_dest: cnpjDest, chave: e.chave, nsu: d.nsu, status: canc ? "cancelada" : "ignorada", motivo: canc ? null : SO_EVENTO, eventos: [e] }); continue; }
        const evs = Array.isArray(ex.eventos) ? ex.eventos : []; if (!evs.some((x: any) => x.tpEvento === e.tpEvento && x.nSeq === e.nSeq)) evs.push(e);
        const upd: any = { eventos: evs, atualizado_em: new Date().toISOString() };
        if (e.tpEvento === "110111" && ex.status !== "lancada") { upd.status = "cancelada"; res.canceladas++; }
        await admin.from("nfe_recebidas").update(upd).eq("org_id", orgId).eq("chave", e.chave);
      }
    } catch (err) { res.erros.push(d.nsu + ": " + String((err as Error).message).slice(0, 120)); }
  }
  return res;
}

// ---------------- manifestação do destinatário (Ciência da Operação) ----------------
function pemToDer(pem: string, label: string) {
  const m = pem.match(new RegExp("-----BEGIN " + label + "-----([\\s\\S]*?)-----END " + label + "-----"));
  if (!m) throw new Error(label + " não encontrado no PEM");
  return Uint8Array.from(atob(m[1].replace(/\s+/g, "")), (c) => c.charCodeAt(0));
}
const b64 = (u: Uint8Array) => btoa(String.fromCharCode(...u));
function dhBrasilia() { const d = new Date(Date.now() - 3 * 3600 * 1000); return d.toISOString().slice(0, 19) + "-03:00"; }
async function assinarEvento(c: any, chave: string, tpEvento: string, descEvento: string, nSeq = 1) {
  const id = "ID" + tpEvento + chave + String(nSeq).padStart(2, "0");
  // infEvento em forma canônica (c14n): xmlns herdado declarado, sem espaços, elementos vazios expandidos
  const infEvento = `<infEvento xmlns="http://www.portalfiscal.inf.br/nfe" Id="${id}"><cOrgao>91</cOrgao><tpAmb>1</tpAmb><CNPJ>${c.cnpj}</CNPJ><chNFe>${chave}</chNFe><dhEvento>${dhBrasilia()}</dhEvento><tpEvento>${tpEvento}</tpEvento><nSeqEvento>${nSeq}</nSeqEvento><verEvento>1.00</verEvento><detEvento versao="1.00"><descEvento>${descEvento}</descEvento></detEvento></infEvento>`;
  const digest = b64(new Uint8Array(await crypto.subtle.digest("SHA-1", new TextEncoder().encode(infEvento))));
  const signedInfo = `<SignedInfo xmlns="http://www.w3.org/2000/09/xmldsig#"><CanonicalizationMethod Algorithm="http://www.w3.org/TR/2001/REC-xml-c14n-20010315"></CanonicalizationMethod><SignatureMethod Algorithm="http://www.w3.org/2000/09/xmldsig#rsa-sha1"></SignatureMethod><Reference URI="#${id}"><Transforms><Transform Algorithm="http://www.w3.org/2000/09/xmldsig#enveloped-signature"></Transform><Transform Algorithm="http://www.w3.org/TR/2001/REC-xml-c14n-20010315"></Transform></Transforms><DigestMethod Algorithm="http://www.w3.org/2000/09/xmldsig#sha1"></DigestMethod><DigestValue>${digest}</DigestValue></Reference></SignedInfo>`;
  const key = await crypto.subtle.importKey("pkcs8", pemToDer(c.key_pem, "PRIVATE KEY"), { name: "RSASSA-PKCS1-v1_5", hash: "SHA-1" }, false, ["sign"]);
  const sig = b64(new Uint8Array(await crypto.subtle.sign("RSASSA-PKCS1-v1_5", key, new TextEncoder().encode(signedInfo))));
  const cert = b64(pemToDer(c.cert_pem, "CERTIFICATE"));   // primeiro certificado = o do titular
  // no envelope o infEvento vai SEM o xmlns próprio (herda do envEvento), que é como o c14n o reconstrói
  const infNoEnv = infEvento.replace(' xmlns="http://www.portalfiscal.inf.br/nfe"', "");
  const signedNoNs = signedInfo.replace(' xmlns="http://www.w3.org/2000/09/xmldsig#"', "");
  const evento = `<evento versao="1.00">${infNoEnv}<Signature xmlns="http://www.w3.org/2000/09/xmldsig#">${signedNoNs}<SignatureValue>${sig}</SignatureValue><KeyInfo><X509Data><X509Certificate>${cert}</X509Certificate></X509Data></KeyInfo></Signature></evento>`;
  return `<envEvento xmlns="http://www.portalfiscal.inf.br/nfe" versao="1.00"><idLote>${Date.now() % 1000000000}</idLote>${evento}</envEvento>`;
}
async function manifestar(c: any, chave: string, tpEvento = "210210") {
  const desc: Record<string, string> = { "210200": "Confirmacao da Operacao", "210210": "Ciencia da Operacao", "210220": "Desconhecimento da Operacao", "210240": "Operacao nao Realizada" };
  const env = await assinarEvento(c, chave, tpEvento, desc[tpEvento] || "Ciencia da Operacao");
  const body = `<nfeDadosMsg xmlns="http://www.portalfiscal.inf.br/nfe/wsdl/NFeRecepcaoEvento4">${env}</nfeDadosMsg>`;
  const x = await soap(c, URL_EVENTO, "http://www.portalfiscal.inf.br/nfe/wsdl/NFeRecepcaoEvento4/nfeRecepcaoEvento", body);
  const ret = bloco(x, "retEvento") || x;
  return { cStat: tag(ret, "cStat") || tag(x, "cStat"), xMotivo: tag(ret, "xMotivo") || tag(x, "xMotivo"), nProt: tag(ret, "nProt"), lote: { cStat: tag(x, "cStat"), xMotivo: tag(x, "xMotivo") } };
}
// Fila da ciência (12/11/2026): só resumos sem ciência, do MAIS NOVO para o mais antigo. A Sefaz só aceita ciência até 10 dias
// depois da emissão (cStat 596), então nota mais velha que isso nem entra; recusa definitiva (575 = quem assina não é o
// destinatário, 596 = prazo vencido) também não, senão a mesma nota recusada trava a fila para sempre (cliente piloto, 11 e 12/11).
const CIENCIA_DEFINITIVO = /^(575|596)/;
const CIENCIA_PRAZO_DIAS = 10;
async function filaCiencia(c: any, limite = 20): Promise<string[]> {   // só as notas do CNPJ desta integração: o certificado dela só assina por ele (#320)
  const { data } = await doCnpj(admin.from("nfe_recebidas").select("chave, dh_emi, ciencia_cstat").eq("org_id", c.org_id).eq("status", "resumo").is("ciencia_em", null), c).order("dh_emi", { ascending: false, nullsFirst: false }).limit(500);
  const corte = Date.now() - (CIENCIA_PRAZO_DIAS + 1) * 86400000;   // um dia de folga: quem decide o prazo é a Sefaz
  return (data || []).filter((x: any) => !CIENCIA_DEFINITIVO.test(String(x.ciencia_cstat || "")) && (!x.dh_emi || new Date(x.dh_emi).getTime() >= corte)).slice(0, limite).map((x: any) => x.chave);
}
async function cienciaPendentes(c: any, limite = 20) {
  const pend = (await filaCiencia(c, limite)).map((chave) => ({ chave }));
  const out: any[] = [];
  for (const r of (pend || [])) {
    try { const m = await manifestar(c, r.chave, "210210"); const ok = ["135", "136", "573"].includes(m.cStat);   // 573 = evento já registrado antes
      await admin.from("nfe_recebidas").update({ ciencia_em: ok ? new Date().toISOString() : null, ciencia_cstat: m.cStat + " " + m.xMotivo }).eq("org_id", c.org_id).eq("chave", r.chave); out.push({ chave: r.chave, ...m }); }
    catch (e) { out.push({ chave: r.chave, erro: String((e as Error).message).slice(0, 160) }); }
  }
  return out;
}

// ---------------- sync ----------------
async function sync(orgId: string, cnpj: unknown, por: string, forcar = false) {
  const c = await integ(orgId, cnpj);
  if (!c) throw new Error("Integração com a Sefaz não configurada");
  if (!c.ativo && !forcar) return { ok: true, pulado: "integração desligada" };
  if (!forcar && c.proxima_em && new Date(c.proxima_em) > new Date()) return { ok: true, pulado: "a Sefaz pede 1 h entre consultas · próxima " + c.proxima_em, proxima_em: c.proxima_em };
  const ini = Date.now(); let ult = c.ult_nsu || "000000000000000"; const tot = { resumos: 0, notas: 0, eventos: 0, novas: 0, canceladas: 0, erros: [] as string[] }; let rodadas = 0, cStat = "", xMotivo = "", maxNSU = "";
  while (rodadas++ < 10) {
    const body = `<nfeDistDFeInteresse xmlns="http://www.portalfiscal.inf.br/nfe/wsdl/NFeDistribuicaoDFe"><nfeDadosMsg><distDFeInt xmlns="http://www.portalfiscal.inf.br/nfe" versao="1.01"><tpAmb>1</tpAmb><cUFAutor>${c.cuf_autor || 26}</cUFAutor><CNPJ>${c.cnpj}</CNPJ><distNSU><ultNSU>${pad15(ult)}</ultNSU></distNSU></distDFeInt></nfeDadosMsg></nfeDistDFeInteresse>`;
    const x = await soap(c, URL_DIST, "http://www.portalfiscal.inf.br/nfe/wsdl/NFeDistribuicaoDFe/nfeDistDFeInteresse", body);
    const r = await parseRetDistAsync(x); cStat = r.cStat; xMotivo = r.xMotivo; maxNSU = r.maxNSU || maxNSU;
    if (r.cStat === "138") {
      const g = await guardarDocs(orgId, c.cnpj, r.docs); tot.resumos += g.resumos; tot.notas += g.notas; tot.eventos += g.eventos; tot.novas += g.novas; tot.canceladas += g.canceladas; tot.erros.push(...g.erros);
      ult = r.ultNSU || ult;
      if (!r.ultNSU || r.ultNSU === r.maxNSU) break;
      continue;
    }
    if (r.cStat === "137") { if (r.ultNSU) ult = r.ultNSU; break; }
    if (r.cStat === "656") { if (r.ultNSU && r.ultNSU > ult) ult = r.ultNSU; break; }
    throw new Error("Sefaz " + r.cStat + ": " + r.xMotivo);
  }
  const proxima = new Date(Date.now() + 61 * 60 * 1000).toISOString();   // 137/656/138 até o fim: só volta daqui a 1 h
  let ciencia: any[] = [];
  if (c.ciencia_auto !== false) { try { ciencia = await cienciaPendentes(c); } catch (e) { tot.erros.push("ciência: " + String((e as Error).message).slice(0, 120)); } }
  const resumo = { em: new Date().toISOString(), por, cStat, xMotivo, ultNSU: ult, maxNSU, ...tot, ciencia: ciencia.length, ms: Date.now() - ini };
  const log = Array.isArray(c.log) ? c.log : []; log.unshift(resumo);
  await updInteg(c, { ult_nsu: ult, max_nsu: maxNSU || c.max_nsu, proxima_em: proxima, ultimo_sync: resumo.em, ultimo_erro: tot.erros.length ? tot.erros.slice(0, 3).join(" | ") : null, log: log.slice(0, 40) });
  return { ok: true, cnpj: c.cnpj, ...resumo, cienciaDetalhe: ciencia.slice(0, 10) };
}

// item público da caixa de entrada (sem XML)
const pub = (n: any) => ({ chave: n.chave, cnpjDest: n.cnpj_dest || "", nsu: n.nsu, status: n.status, fornecedor: n.fornecedor || n.resumo?.nome || "", cnpj: n.cnpj_emit || n.resumo?.cnpj || "", nnf: n.nnf || "", serie: n.serie || "", dhEmi: n.dh_emi, valor: Number(n.valor || 0), nItens: n.n_itens || 0, recebidoEm: n.recebido_em, lancadoEm: n.lancado_em, lancadoPor: n.lancado_por, motivo: n.motivo, cienciaEm: n.ciencia_em, cienciaCstat: n.ciencia_cstat, eventos: (n.eventos || []).map((e: any) => ({ tpEvento: e.tpEvento, xEvento: e.xEvento, dhEvento: e.dhEvento })), temXml: !!n.nota });

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (req.method !== "POST") return json({ ok: true, fn: "nfe-sync" });
  const body = await req.json().catch(() => ({}));
  const acao = String(body.acao || "status");
  try {
    if (acao === "cron") {
      if (!CRON_SECRET || req.headers.get("x-cron") !== CRON_SECRET) return json({ erro: "não autorizado" }, 401);
      const { data: ativos } = await admin.from("nfe_integracoes").select("org_id, cnpj").eq("ativo", true);
      const out: any[] = [];
      for (const r of (ativos || [])) { try { out.push({ org: r.org_id, ...(await sync(r.org_id, r.cnpj, "cron")) }); } catch (e) { await updInteg(r, { ultimo_erro: String((e as Error).message).slice(0, 400) }); out.push({ org: r.org_id, cnpj: r.cnpj, erro: String((e as Error).message) }); } }
      return json({ ok: true, rodadas: out });
    }
    if (acao === "certs") {   // validade dos certificados digitais de todos os clientes (Sefaz e bancos): só o administrador da Lidera ou o cron
      let pode = !!(CRON_SECRET && req.headers.get("x-cron") === CRON_SECRET);
      if (!pode) { const auth = req.headers.get("Authorization") || ""; const t = auth.replace(/^Bearer\s+/i, "");
        if (t) { const sbU = createClient(SB_URL, SB_ANON, { global: { headers: { Authorization: auth } } }); const { data: { user: u } } = await sbU.auth.getUser(t);
          if (u) { const { data: pf } = await admin.from("perfis").select("papel").eq("id", u.id).maybeSingle(); pode = !!(pf && pf.papel === "admin"); } } }
      if (!pode) return json({ erro: "não autorizado" }, 401);
      const [nf, bc, orgs] = await Promise.all([admin.from("nfe_integracoes").select("org_id, cnpj, apelido, cert_validade, ativo"), admin.from("banco_conexoes").select("org_id, banco, cert_validade, ativo"), admin.from("organizacoes").select("id, nome")]);
      const nome: Record<string, string> = {}; (orgs.data || []).forEach((o: any) => { nome[o.id] = o.nome; });
      const hoje = Date.parse(new Date().toISOString().slice(0, 10) + "T12:00:00Z");
      const out: any[] = [];
      const add = (r: any, uso: string) => { if (!r.cert_validade) return; const validade = String(r.cert_validade).slice(0, 10); out.push({ org_id: r.org_id, org: nome[r.org_id] || "", uso, cnpj: r.cnpj_uso || "", validade, ativo: !!r.ativo, dias: Math.round((Date.parse(validade + "T12:00:00Z") - hoje) / 86400000) }); };
      const qtdNf: Record<string, number> = {}; (nf.data || []).forEach((r: any) => { qtdNf[r.org_id] = (qtdNf[r.org_id] || 0) + 1; });
      const fmtCnpj = (c: string) => c.replace(/^(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})$/, "$1.$2.$3/$4-$5");
      (nf.data || []).forEach((r: any) => add({ ...r, cnpj_uso: r.cnpj }, qtdNf[r.org_id] > 1 ? "Notas da Sefaz (" + (r.apelido || "CNPJ " + fmtCnpj(r.cnpj)) + ")" : "Notas da Sefaz")); (bc.data || []).forEach((r: any) => add(r, "Banco " + r.banco));
      return json({ ok: true, certs: out.sort((a, b) => a.dias - b.dias) });
    }
    if (acao === "saude") {   // painel de saúde da NF-e (#435): uma linha por CNPJ, com o sinal (verde, amarelo, vermelho ou desligado). Só admin da Lidera ou o cron
      const xc = req.headers.get("x-cron") || "";
      const cron = !!xc && ((!!CRON_SECRET && xc === CRON_SECRET) || (!!SAUDE_SECRET && xc === SAUDE_SECRET));
      let pode = cron;
      if (!pode) { const auth = req.headers.get("Authorization") || ""; const t = auth.replace(/^Bearer\s+/i, "");
        if (t) { const sbU = createClient(SB_URL, SB_ANON, { global: { headers: { Authorization: auth } } }); const { data: { user: u } } = await sbU.auth.getUser(t);
          if (u) { const { data: pf } = await admin.from("perfis").select("papel").eq("id", u.id).maybeSingle(); pode = !!(pf && pf.papel === "admin"); } } }
      if (!pode) return json({ erro: "não autorizado" }, 401);
      const agora = Date.now();
      const [nf, rs, ci, orgs] = await Promise.all([
        admin.from("nfe_integracoes").select("org_id, cnpj, apelido, cert_validade, ativo, ultimo_sync, ultimo_erro, log, criado_em").order("criado_em", { ascending: true }).order("cnpj", { ascending: true }),
        admin.from("nfe_recebidas").select("org_id, cnpj_dest, recebido_em, dh_emi, ciencia_cstat").eq("status", "resumo").limit(20000),
        admin.from("nfe_recebidas").select("org_id, cnpj_dest, ciencia_cstat, ciencia_em, atualizado_em").not("ciencia_cstat", "is", null).order("atualizado_em", { ascending: false }).limit(5000),
        admin.from("organizacoes").select("id, nome"),
      ]);
      if (nf.error) throw new Error(nf.error.message);
      const nome: Record<string, string> = {}; (orgs.data || []).forEach((o: any) => { nome[o.id] = o.nome; });
      const principal: Record<string, string> = {}; (nf.data || []).forEach((r: any) => { if (!principal[r.org_id]) principal[r.org_id] = r.cnpj; });   // a mais antiga do restaurante
      const qtd: Record<string, number> = {}; (nf.data || []).forEach((r: any) => { qtd[r.org_id] = (qtd[r.org_id] || 0) + 1; });
      const chaveDe = (org: string, cnpj: string | null) => org + "|" + (cnpj || principal[org] || "");   // nota sem cnpj_dest é da principal (#320)
      const resumos: Record<string, any[]> = {}; (rs.data || []).forEach((n: any) => { (resumos[chaveDe(n.org_id, n.cnpj_dest)] ||= []).push(n); });
      const ultCiencia: Record<string, any> = {}; (ci.data || []).forEach((n: any) => { const k = chaveDe(n.org_id, n.cnpj_dest); if (!ultCiencia[k]) ultCiencia[k] = n; });
      const linhas = (nf.data || []).map((r: any) => {
        const chave = r.org_id + "|" + r.cnpj, aguard = contarAguardandoXml(resumos[chave] || [], agora);
        const s = classificar(r, { agora, aguardandoXml: aguard });
        const cc = ultCiencia[chave];
        return { chave, org_id: r.org_id, org: nome[r.org_id] || "", cnpj: r.cnpj, apelido: r.apelido || "", principal: principal[r.org_id] === r.cnpj, rotulo: qtd[r.org_id] > 1 ? (r.apelido || "CNPJ " + fmtCnpjSaude(r.cnpj)) : "",
          sinal: s.sinal, motivo: s.motivo, motivos: s.motivos, cstat: s.cstat, minutos: s.minutos, ultimo_sync: r.ultimo_sync || null, ultimo_erro: r.ultimo_erro ? String(r.ultimo_erro).slice(0, 300) : null,
          aguardando_xml: aguard, ciencia_cstat: cc ? String(cc.ciencia_cstat).slice(0, 80) : null, ciencia_em: cc ? cc.ciencia_em : null, cert_validade: r.cert_validade ? String(r.cert_validade).slice(0, 10) : null, ativo: !!r.ativo };
      });
      const ordem: Record<string, number> = { vermelho: 0, amarelo: 1, verde: 2, desligado: 3 };
      linhas.sort((a: any, b: any) => ordem[a.sinal] - ordem[b.sinal] || String(a.org).localeCompare(String(b.org), "pt"));
      const saida: any = { ok: true, agora: new Date(agora).toISOString(), resumo: resumoSaude(linhas), linhas };
      if (body.avisar === true) {   // o aviso só sai pelo cron (x-cron): a tela do admin só lê. Uma mensagem por rodada, só para quem mudou
        if (!cron) return json({ erro: "avisar só com x-cron" }, 401);
        const st = await admin.from("nfe_integracoes").select("org_id, cnpj, saude_estado");
        if (st.error) { saida.aviso = { enviou: false, motivo: "colunas saude_estado ainda não existem (supabase/nfe-saude.sql não aplicado)" }; return json(saida); }
        const estados: Record<string, string> = {}; (st.data || []).forEach((r: any) => { if (r.saude_estado) estados[r.org_id + "|" + r.cnpj] = r.saude_estado; });
        const { avisar, registrar } = decidirAvisos(linhas, estados);
        const grava = (itens: { chave: string; para: string }[]) => Promise.all(itens.map((x) => { const [org, cnpj] = x.chave.split("|"); return admin.from("nfe_integracoes").update({ saude_estado: x.para, saude_em: new Date().toISOString() }).eq("org_id", org).eq("cnpj", cnpj); }));
        await grava(registrar);
        saida.aviso = { enviou: false, mudancas: avisar.length, registradas: registrar.length };
        if (avisar.length) {
          if (!AVISO_URL) { saida.aviso.motivo = "OBSERVA_WEBHOOK_URL não configurado: o estado não foi gravado, o aviso sai quando o destino existir"; return json(saida); }
          const res = await enviarAviso(textoAviso(avisar, { link: AVISO_LINK || null }));
          saida.aviso.enviou = res.ok; saida.aviso.status = res.status; if (!res.ok) saida.aviso.motivo = res.erro;
          if (res.ok) await grava(avisar.map((a) => ({ chave: a.chave, para: a.para })));   // só grava o estado depois que a mensagem saiu: se falhou, tenta de novo na próxima rodada
        }
      }
      return json(saida);
    }
    const orgId = String(body.orgId || "");
    if (!orgId) return json({ erro: "orgId obrigatório" }, 400);
    const user = await usuarioAutorizado(req, orgId);
    if (!user) return json({ erro: "não autorizado" }, 401);

    if (acao === "status") {   // cfg = a pedida (ou a principal), como antes; cfgs = todos os CNPJs do restaurante (#320)
      const todas = await integracoes(orgId, "org_id, cnpj, apelido, cuf_autor, cert_validade, ativo, ciencia_auto, ult_nsu, max_nsu, proxima_em, ultimo_sync, ultimo_erro, log, criado_em");
      const cont: Record<string, number> = {}; const contPor: Record<string, Record<string, number>> = {};
      if (todas.length) { const { data: rows } = await admin.from("nfe_recebidas").select("status, cnpj_dest").eq("org_id", orgId);
        (rows || []).forEach((r: any) => { cont[r.status] = (cont[r.status] || 0) + 1; const k = r.cnpj_dest || todas[0].cnpj; (contPor[k] ||= {})[r.status] = (contPor[k][r.status] || 0) + 1; }); }
      const leve = (c: any, i: number) => ({ ...c, principal: i === 0, log: (c.log || []).slice(0, 10), contagem: contPor[c.cnpj] || {} });
      const pedido = soDig(body.cnpj); const iPed = pedido ? todas.findIndex((c) => c.cnpj === pedido) : 0;
      return json({ ok: true, cfg: iPed >= 0 && todas[iPed] ? leve(todas[iPed], iPed) : null, cfgs: todas.map(leve), contagem: cont });
    }
    if (acao === "config") {
      // Salvar com um CNPJ que o restaurante ainda não tem CRIA outra integração: nunca troca o CNPJ de uma existente
      // (antes de #320 trocava, e a integração que funcionava parava de buscar as notas do primeiro CNPJ).
      const principal = await integ(orgId);
      const row: any = { org_id: orgId, cnpj: soDig(body.cnpj || principal?.cnpj || ""), ultimo_erro: null };
      if (!row.cnpj || row.cnpj.length !== 14) return json({ erro: "CNPJ inválido" }, 400);
      const atual = principal && principal.cnpj === row.cnpj ? principal : await integ(orgId, row.cnpj);
      if (body.apelido != null) row.apelido = String(body.apelido).trim().slice(0, 40);
      if (body.cuf_autor != null) row.cuf_autor = Number(body.cuf_autor) || 26;
      if (body.cert_pem) { if (!/BEGIN CERTIFICATE/.test(body.cert_pem)) return json({ erro: "Certificado inválido (PEM com BEGIN CERTIFICATE)" }, 400); row.cert_pem = String(body.cert_pem).trim(); }
      if (body.key_pem) { if (!/PRIVATE KEY/.test(body.key_pem)) return json({ erro: "Chave privada inválida (PEM com PRIVATE KEY, sem senha)" }, 400); row.key_pem = String(body.key_pem).trim(); }
      if (body.cert_validade) row.cert_validade = String(body.cert_validade).slice(0, 10);
      if (body.ciencia_auto != null) row.ciencia_auto = !!body.ciencia_auto;
      if (body.ult_nsu != null && String(body.ult_nsu).trim() !== "") row.ult_nsu = pad15(body.ult_nsu);
      if (body.ativo != null) row.ativo = !!body.ativo;
      else if (!atual) row.ativo = !!(row.cert_pem && row.key_pem);   // CNPJ novo sem certificado entra desligado
      const { error } = await admin.from("nfe_integracoes").upsert(row, { onConflict: "org_id,cnpj" });
      if (error) throw new Error(error.message);
      await admin.from("organizacoes").select("id").eq("id", orgId).maybeSingle();
      return json({ ok: true, cnpj: row.cnpj, novo: !atual });
    }
    const cfg = await integ(orgId, body.cnpj);
    if (!cfg) return json({ erro: soDig(body.cnpj) ? "Este CNPJ não está configurado na NF-e deste restaurante" : "Integração com a Sefaz não configurada" }, 400);

    if (acao === "sync") { try { return json(await sync(orgId, cfg.cnpj, user.email || "app", !!body.forcar)); } catch (e) { await updInteg(cfg, { ultimo_erro: String((e as Error).message).slice(0, 400) }); throw e; } }
    if (acao === "lista") {
      const st = body.status ? String(body.status) : null;
      let q = admin.from("nfe_recebidas").select("chave, cnpj_dest, nsu, status, fornecedor, cnpj_emit, nnf, serie, dh_emi, valor, n_itens, resumo, eventos, recebido_em, lancado_em, lancado_por, motivo, ciencia_em, ciencia_cstat, nota").eq("org_id", orgId).order("dh_emi", { ascending: false }).limit(Number(body.limite) || 200);
      if (st) q = q.eq("status", st);
      if (soDig(body.cnpj)) q = doCnpj(q, cfg);   // sem cnpj: todas as notas do restaurante, de todos os CNPJs
      const { data, error } = await q; if (error) throw new Error(error.message);
      return json({ ok: true, notas: (data || []).map((n: any) => ({ ...pub(n), ...tipoNotaDe(n.nota), nota: undefined })) });
    }
    if (acao === "nota") {
      const { data: n } = await admin.from("nfe_recebidas").select("*").eq("org_id", orgId).eq("chave", String(body.chave || "")).maybeSingle();
      if (!n) return json({ erro: "nota não encontrada" }, 404);
      return json({ ok: true, nota: n.nota, info: pub(n), xml: body.xml ? n.xml : undefined });
    }
    if (acao === "lancada" || acao === "ignorar" || acao === "reabrir") {
      const chave = String(body.chave || ""); if (!chave) return json({ erro: "chave obrigatória" }, 400);
      const upd: any = { atualizado_em: new Date().toISOString() };
      if (acao === "lancada") { upd.status = "lancada"; upd.lancado_em = upd.atualizado_em; upd.lancado_por = user.email || "app"; upd.lancamento_ids = Array.isArray(body.ids) ? body.ids : null; }
      if (acao === "ignorar") { upd.status = "ignorada"; upd.motivo = String(body.motivo || "").slice(0, 300); upd.lancado_por = user.email || "app"; }
      if (acao === "reabrir") { const { data: n } = await admin.from("nfe_recebidas").select("nota").eq("org_id", orgId).eq("chave", chave).maybeSingle(); upd.status = n?.nota ? "nova" : "resumo"; upd.motivo = null; upd.lancado_em = null; upd.lancamento_ids = null; }
      const { error } = await admin.from("nfe_recebidas").update(upd).eq("org_id", orgId).eq("chave", chave); if (error) throw new Error(error.message);
      return json({ ok: true, status: upd.status });
    }
    if (acao === "manifestar") {
      const chave = String(body.chave || ""); const tp = String(body.tpEvento || "210210");
      if (!/^\d{44}$/.test(chave)) return json({ erro: "chave inválida" }, 400);
      const dona = await integDaNota(orgId, chave, body.cnpj); if (!dona) return json({ erro: "CNPJ da nota não configurado" }, 400);
      const m = await manifestar(dona, chave, tp);
      const ok = ["135", "136", "573"].includes(m.cStat);
      if (tp === "210210") await admin.from("nfe_recebidas").update({ ciencia_em: ok ? new Date().toISOString() : null, ciencia_cstat: m.cStat + " " + m.xMotivo }).eq("org_id", orgId).eq("chave", chave);
      return json({ ok, ...m });
    }
    if (acao === "importar") {   // o executor externo (n8n, com OpenSSL e o certificado na credencial dele) chama a Sefaz e entrega aqui o XML do retDistDFeInt
      if (!user.cron) return json({ erro: "só pelo cron/secret" }, 403);
      const r = await parseRetDistAsync(String(body.xml || ""));
      const g = r.docs.length ? await guardarDocs(orgId, cfg.cnpj, r.docs) : { resumos: 0, notas: 0, eventos: 0, novas: 0, canceladas: 0, erros: [] as string[] };
      const pend: string[] = Array.isArray(cfg.nsus_pendentes) ? cfg.nsus_pendentes.map((x: any) => pad15(x)) : [];
      const log = Array.isArray(cfg.log) ? cfg.log : [];
      if (body.consulta_nsu) {   // resposta de um consNSU (documento pulado): grava e tira da lista; o ponteiro não muda
        const nsu = pad15(body.consulta_nsu); const resolvido = r.cStat === "138" || r.cStat === "137";   // 137 aqui = NSU sem documento (não existe mais)
        // relê a lista na hora (chamadas em sequência podem ter mudado) e também tira NSUs que já estão gravados em nfe_recebidas
        const { data: fresco } = await admin.from("nfe_integracoes").select("nsus_pendentes").eq("org_id", orgId).eq("cnpj", cfg.cnpj).maybeSingle();
        const atualPend: string[] = Array.isArray(fresco?.nsus_pendentes) ? fresco!.nsus_pendentes.map((x: any) => pad15(x)) : pend;
        const { data: ja } = await doCnpj(admin.from("nfe_recebidas").select("nsu").eq("org_id", orgId).in("nsu", atualPend), cfg);   // o NSU é por CNPJ
        const vistos = new Set((ja || []).map((x: any) => pad15(x.nsu)));
        const novos = atualPend.filter((x) => (x !== nsu || !resolvido) && !vistos.has(x));
        log.unshift({ em: new Date().toISOString(), por: String(body.por || "n8n"), consNSU: nsu, cStat: r.cStat, xMotivo: r.xMotivo, ...g });
        await updInteg(cfg, { nsus_pendentes: novos, log: log.slice(0, 40), ultimo_erro: g.erros.length ? g.erros.slice(0, 3).join(" | ") : cfg.ultimo_erro });
        return json({ ok: true, cnpj: cfg.cnpj, consNSU: nsu, cStat: r.cStat, xMotivo: r.xMotivo, docs: r.docs.length, ...g, pendentes: novos.length });
      }
      let ult = cfg.ult_nsu || "000000000000000"; const antes = ult;
      if (r.cStat === "138" || r.cStat === "137") { if (r.ultNSU) ult = r.ultNSU; }
      else if (r.cStat === "656") { if (r.ultNSU && r.ultNSU > ult) ult = r.ultNSU; }
      if (body.ult_nsu) ult = pad15(body.ult_nsu);
      // salto sem documentos (outro sistema consumiu a fila): os NSUs pulados ficam pendentes p/ consulta individual
      const recebidos = new Set(r.docs.map((d) => pad15(d.nsu)));
      // primeira carga (ponteiro em zero): a Sefaz só devolve os últimos 90 dias, então o que vem antes do primeiro documento recebido não é salto
      const primeira = BigInt(antes) === 0n;
      const menor = r.docs.length ? r.docs.map((d) => BigInt(pad15(d.nsu))).reduce((a, b) => (b < a ? b : a)) : 0n;
      const de = primeira ? (menor > 0n ? menor : BigInt(ult) + 1n) : BigInt(antes) + 1n;
      if (ult > antes) { for (let n = de; n <= BigInt(ult); n++) { const k = String(n).padStart(15, "0"); if (!recebidos.has(k) && !pend.includes(k) && pend.length < 200) pend.push(k); } }
      const resumo = { em: new Date().toISOString(), por: String(body.por || "n8n"), cStat: r.cStat, xMotivo: r.xMotivo, ultNSU: ult, maxNSU: r.maxNSU, ...g, ciencia: 0, ms: 0, pulados: pend.length };
      log.unshift(resumo);
      await updInteg(cfg, { ult_nsu: ult, max_nsu: r.maxNSU || cfg.max_nsu, nsus_pendentes: pend, proxima_em: new Date(Date.now() + (r.cStat === "138" && r.maxNSU && ult < pad15(r.maxNSU) ? 3 : 61) * 60 * 1000).toISOString(), ultimo_sync: resumo.em, ultimo_erro: g.erros.length ? g.erros.slice(0, 3).join(" | ") : (r.cStat && !["137", "138", "656"].includes(r.cStat) ? "Sefaz " + r.cStat + " " + r.xMotivo : null), log: log.slice(0, 40) });
      return json({ ok: true, cnpj: cfg.cnpj, ...resumo, docs: r.docs.length });
    }
    if (acao === "ponteiro") {   // p/ o executor externo: o que consultar (sem nenhum segredo; o certificado fica na credencial do n8n)
      if (!user.cron) return json({ erro: "só pelo cron/secret" }, 403);
      const pend = cfg.proxima_em && new Date(cfg.proxima_em) > new Date() && !body.forcar;
      const soap = `<?xml version="1.0" encoding="utf-8"?><soap12:Envelope xmlns:soap12="http://www.w3.org/2003/05/soap-envelope"><soap12:Body><nfeDistDFeInteresse xmlns="http://www.portalfiscal.inf.br/nfe/wsdl/NFeDistribuicaoDFe"><nfeDadosMsg><distDFeInt xmlns="http://www.portalfiscal.inf.br/nfe" versao="1.01"><tpAmb>1</tpAmb><cUFAutor>${cfg.cuf_autor || 26}</cUFAutor><CNPJ>${cfg.cnpj}</CNPJ><distNSU><ultNSU>${pad15(cfg.ult_nsu || "0")}</ultNSU></distNSU></distDFeInt></nfeDadosMsg></nfeDistDFeInteresse></soap12:Body></soap12:Envelope>`;
      const pc = (await filaCiencia(cfg, 20)).map((chave) => ({ chave }));
      const nsusPend: string[] = (Array.isArray(cfg.nsus_pendentes) ? cfg.nsus_pendentes : []).slice(0, 20).map((x: any) => pad15(x));
      const soapNSU = (nsu: string) => `<?xml version="1.0" encoding="utf-8"?><soap12:Envelope xmlns:soap12="http://www.w3.org/2003/05/soap-envelope"><soap12:Body><nfeDistDFeInteresse xmlns="http://www.portalfiscal.inf.br/nfe/wsdl/NFeDistribuicaoDFe"><nfeDadosMsg><distDFeInt xmlns="http://www.portalfiscal.inf.br/nfe" versao="1.01"><tpAmb>1</tpAmb><cUFAutor>${cfg.cuf_autor || 26}</cUFAutor><CNPJ>${cfg.cnpj}</CNPJ><consNSU><NSU>${nsu}</NSU></consNSU></distDFeInt></nfeDadosMsg></nfeDistDFeInteresse></soap12:Body></soap12:Envelope>`;
      return json({ ok: true, cnpj: cfg.cnpj, ativo: cfg.ativo, aguardar: !!pend, proxima_em: cfg.proxima_em, ult_nsu: pad15(cfg.ult_nsu || "0"), url: URL_DIST, action: "http://www.portalfiscal.inf.br/nfe/wsdl/NFeDistribuicaoDFe/nfeDistDFeInteresse", soap, ciencia_auto: cfg.ciencia_auto !== false, pendentes_ciencia: (pc || []).map((x: any) => x.chave), nsus_pendentes: nsusPend.map((nsu) => ({ nsu, soap: soapNSU(nsu) })) });
    }
    if (acao === "assinar") {   // devolve o envelope assinado da manifestação (a chave privada não sai daqui)
      if (!user.cron) return json({ erro: "só pelo cron/secret" }, 403);
      const chave = String(body.chave || ""); const tp = String(body.tpEvento || "210210"); if (!/^\d{44}$/.test(chave)) return json({ erro: "chave inválida" }, 400);
      const desc: Record<string, string> = { "210200": "Confirmacao da Operacao", "210210": "Ciencia da Operacao", "210220": "Desconhecimento da Operacao", "210240": "Operacao nao Realizada" };
      const dona = await integDaNota(orgId, chave, body.cnpj); if (!dona) return json({ erro: "CNPJ da nota não configurado" }, 400);   // certificado do CNPJ da nota (#320)
      const env = await assinarEvento(dona, chave, tp, desc[tp] || "Ciencia da Operacao");
      return json({ ok: true, chave, cnpj: dona.cnpj, envelope: `<?xml version="1.0" encoding="utf-8"?><soap12:Envelope xmlns:soap12="http://www.w3.org/2003/05/soap-envelope"><soap12:Body><nfeDadosMsg xmlns="http://www.portalfiscal.inf.br/nfe/wsdl/NFeRecepcaoEvento4">${env}</nfeDadosMsg></soap12:Body></soap12:Envelope>`, url: URL_EVENTO, action: "http://www.portalfiscal.inf.br/nfe/wsdl/NFeRecepcaoEvento4/nfeRecepcaoEvento" });
    }
    if (acao === "ciencia_ok") {   // o executor registra o resultado da manifestação
      if (!user.cron) return json({ erro: "só pelo cron/secret" }, 403);
      const chave = String(body.chave || ""); const cStat = String(body.cStat || ""); const ok = ["135", "136", "573"].includes(cStat);
      await admin.from("nfe_recebidas").update({ ciencia_em: ok ? new Date().toISOString() : null, ciencia_cstat: (cStat + " " + String(body.xMotivo || "")).trim() }).eq("org_id", orgId).eq("chave", chave);
      return json({ ok });
    }
    if (acao === "ligar") { await updInteg(cfg, { ativo: true }); return json({ ok: true, cnpj: cfg.cnpj }); }   // sem cnpj: a principal
    if (acao === "desligar") { await updInteg(cfg, { ativo: false }); return json({ ok: true, cnpj: cfg.cnpj }); }
    return json({ erro: "ação desconhecida" }, 400);
  } catch (e) { return json({ ok: false, erro: String((e as Error).message || e) }, 500); }
});
