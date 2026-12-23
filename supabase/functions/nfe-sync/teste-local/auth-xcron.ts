// Teste do portão x-cron da nfe-sync (#552), sem banco: confere quem passa (status ≠ 401) e quem leva 401.
// NFE_SAUDE_SECRET só abre a ação saude; NFE_CRON_SECRET (automação de consulta) abre tudo, como antes.
// Uso: deno run -A --no-check supabase/functions/nfe-sync/teste-local/auth-xcron.ts
const FN = Deno.args[0] || new URL("../index.ts", import.meta.url).pathname;
const porta = 53991;
const p = new Deno.Command("deno", { args: ["run", "-A", "--quiet", "--no-check", FN], env: { SUPABASE_URL: "http://127.0.0.1:1", SUPABASE_SERVICE_ROLE_KEY: "x", SUPABASE_ANON_KEY: "x", NFE_CRON_SECRET: "c-consulta", NFE_SAUDE_SECRET: "c-saude", DENO_SERVE_ADDRESS: "tcp:127.0.0.1:" + porta }, stdout: "null", stderr: "null" }).spawn();
for (let i = 0; i < 50; i++) { try { await fetch("http://127.0.0.1:" + porta); break; } catch { await new Promise(r => setTimeout(r, 200)); } }
async function st(acao: string, xc?: string) { const h: Record<string, string> = { "content-type": "application/json" }; if (xc) h["x-cron"] = xc; const r = await fetch("http://127.0.0.1:" + porta, { method: "POST", headers: h, body: JSON.stringify({ acao, avisar: false }) }); await r.body?.cancel(); return r.status; }
const casos: [string, string | undefined, boolean][] = [
  ["saude", "c-saude", true], ["saude", "c-consulta", true], ["saude", "errado", false], ["saude", undefined, false],
  ["cron", "c-saude", false], ["certs", "c-saude", false], ["cron", "c-consulta", true],
];
let f = 0;
for (const [a, x, passa] of casos) { const s = await st(a, x); const ok = passa ? s !== 401 : s === 401; if (!ok) f++; console.log((ok ? "✓ " : "✗ ") + a + " x-cron=" + (x ?? "-") + " → " + s + (passa ? " (esperado passar)" : " (esperado 401)")); }
p.kill(); Deno.exit(f ? 1 : 0);
