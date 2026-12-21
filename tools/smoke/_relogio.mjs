// Relógio fixo para os smokes de dinheiro (#450).
// O restaurante fictício (tools/preview_mock.js) é montado a partir da data de hoje, então um smoke que soma dias,
// semanas ou meses pode ficar verde num dia e vermelho no outro sem mudança de código (foi o caso do #439).
// Este helper congela o relógio do navegador (Date, Date.now, new Date()) do contexto do Playwright.
//
//   import { fixarRelogio, HOJE_ISO, HOJE } from "./_relogio.mjs";
//   const ctx = await nav.newContext({ ... });
//   await fixarRelogio(ctx);          // antes de abrir a página
//
// Data usada: SMOKE_HOJE=AAAA-MM-DD, senão 2026-12-08 (a mesma de tools/testes/carregar.mjs, uma terça-feira).
// SMOKE_HOJE=real desliga o congelamento (relógio de verdade), só para investigar um vermelho que depende da data.
// Num smoke, use HOJE / HOJE_ISO (e não new Date()) para calcular no Node o que o navegador vai mostrar.
//
//   SMOKE_HOJE=2027-03-17 node tools/smoke/rodar.mjs ah-periodos     # roda com o relógio em outra data
const PADRAO = "2026-12-08";
const env = (process.env.SMOKE_HOJE || "").trim();
export const RELOGIO_REAL = env === "real";
const iso = RELOGIO_REAL ? "" : env || PADRAO;
if (iso && !/^\d{4}-\d{2}-\d{2}$/.test(iso)) { console.error(`_relogio: SMOKE_HOJE inválido: ${env} (use AAAA-MM-DD ou real)`); process.exit(2); }
// 10h no fuso do computador, como o mock.mjs (meio do dia: sem virar o dia por fuso).
export const HOJE = RELOGIO_REAL ? new Date() : new Date(iso + "T10:00:00");
export const HOJE_ISO = RELOGIO_REAL ? new Date().toLocaleDateString("sv-SE") : iso;
// { andando: true }: começa em HOJE e o relógio anda (clock.install). Use quando a tela espera o tempo passar
// (rolagem, animação, debounce por Date.now): com setFixedTime o Date.now() fica parado e a espera nunca termina.
export async function fixarRelogio(ctx, { andando = false } = {}) {
  if (RELOGIO_REAL) return;
  if (andando) await ctx.clock.install({ time: HOJE });
  else await ctx.clock.setFixedTime(HOJE);
}
