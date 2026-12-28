/* Flow: service worker da raiz (#62). Existe para o Flow poder ser instalado como app no celular.
   Não guarda nada em cache: o Flow sempre vem da rede, como no navegador (versão nova, banco e API nunca ficam presos aqui).
   Só a abertura da página (navegação) passa por ele; sem internet, mostra um aviso simples em vez da tela de erro do navegador.
   NÃO interfere no Flow PDV: tudo em /pdv/ fica com o service worker próprio do PDV (pdv/sw.js). */
const ESCOPO = new URL('./', self.location).pathname;
const PDV = ESCOPO + 'pdv/';
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));
const SEM_REDE = '<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"><meta name="theme-color" content="#1D3573"><title>Flow · sem internet</title>'
  + '<style>body{margin:0;min-height:100vh;display:flex;align-items:center;justify-content:center;background:#1D3573;color:#fff;font-family:Inter,system-ui,-apple-system,sans-serif;text-align:center;padding:24px;box-sizing:border-box}'
  + 'h1{font-size:22px;margin:0 0 8px}p{margin:0 0 20px;color:rgba(255,255,255,.8);font-size:15px;line-height:1.5}button{font:inherit;font-weight:600;border:0;border-radius:10px;padding:12px 22px;min-height:44px;background:#A48A57;color:#fff}</style></head>'
  + '<body><main><h1>Sem internet</h1><p>O Flow precisa de internet para abrir.<br>Confira a conexão e tente de novo.</p><button type="button" onclick="location.reload()">Tentar de novo</button></main></body></html>';
self.addEventListener('fetch', (e) => {
  const r = e.request;
  if (r.method !== 'GET' || r.mode !== 'navigate') return;   // arquivos, banco e API: direto pela rede, sem passar por aqui
  const u = new URL(r.url);
  if (u.origin !== self.location.origin || u.pathname.startsWith(PDV)) return;   // /pdv/ é do PDV
  e.respondWith(fetch(r).catch(() => new Response(SEM_REDE, { status: 503, headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' } })));
});
