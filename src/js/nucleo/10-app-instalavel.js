/* ---- Flow instalável como app no celular (#62) ----
   O manifest (manifest.webmanifest), os ícones (assets/app-icone-*.png, gerados por tools/smoke/_app-icones.mjs) e as meta tags do
   iPhone ficam no head; o service worker da raiz (sw.js) não guarda cache, só existe para o Flow poder ser instalado (o /pdv/ tem o dele).
   Aqui: registra o service worker, marca o body com .app-instalado quando o Flow abre como app (display-mode standalone ou
   navigator.standalone, no iPhone), abre links de outro site fora do app (no app instalado não há barra do navegador para voltar) e
   mostra a dica de instalação para quem usa pelo celular e ainda não instalou: no iPhone, o caminho Compartilhar → Adicionar à Tela de
   Início; no Android, o botão Instalar (evento beforeinstallprompt). A dica aparece uma vez por aparelho até a pessoa fechar
   (ignorar:'aparelho'). O voltar sem os botões do navegador são as setas ‹ › do topo (rotaSeta), que já aparecem no celular.
   Em navegador de automação (navigator.webdriver: os smokes) não registra nem mostra a dica, para não mexer nos outros testes;
   ?sw=1 força o registro e ?instalar=1 força a dica (preview e tools/smoke/app-instalavel.mjs). */
let APP_PROMPT=null;
function appInstalado(){try{return !!((window.matchMedia&&(matchMedia('(display-mode: standalone)').matches||matchMedia('(display-mode: fullscreen)').matches))||navigator.standalone===true);}catch(e){return false;}}
function appEhIOS(){const u=navigator.userAgent||'';return /iPhone|iPad|iPod/.test(u)||(/Macintosh/.test(u)&&(navigator.maxTouchPoints||0)>1);}
function appParam(n){try{return new URLSearchParams(location.search).get(n);}catch(e){return null;}}
function appMarca(){try{document.body.classList.toggle('app-instalado',appInstalado());}catch(e){}}
function appSwRegistrar(){try{
  if(!('serviceWorker' in navigator))return;
  if(navigator.webdriver&&appParam('sw')!=='1')return;
  if(!(location.protocol==='https:'||/^(localhost|127\.|\[::1\])/.test(location.hostname)))return;
  navigator.serviceWorker.register('sw.js',{scope:'./'}).catch(()=>{});}catch(e){}}
/* no app instalado, link de outro site abre fora (navegador do aparelho), sem levar o Flow junto; o endereço #/… do próprio Flow fica no app */
function appLinkFora(e){try{if(!appInstalado()||e.defaultPrevented)return;const a=e.target&&e.target.closest&&e.target.closest('a[href]');if(!a||a.target||a.hasAttribute('download'))return;
  const u=new URL(a.getAttribute('href'),location.href);if(!/^https?:$/.test(u.protocol)||u.origin===location.origin)return;
  e.preventDefault();window.open(u.href,'_blank','noopener');}catch(_){}}
function appDicaPode(){
  if(appInstalado())return false;
  if(appParam('instalar')==='1')return true;
  if(navigator.webdriver)return false;
  return ehMobile()&&(!!APP_PROMPT||appEhIOS());}
function appDica(){try{
  if(document.getElementById('appDica')||!appDicaPode())return;
  if(!rotaTelaVisivel()||(typeof ADMIN_MODE!=='undefined'&&ADMIN_MODE))return;   // só com o app do restaurante na tela (não no login nem no painel)
  if(document.getElementById('novAviso')||document.getElementById('verAviso')||document.getElementById('bvPassos'))return;   // um assunto por vez
  const base={id:'appDica',tipo:'info',titulo:'Instale o Flow no celular',fixo:true,ignorar:'aparelho',chave:'app-instalar'};
  if(APP_PROMPT)aviso({...base,texto:'Coloque o Flow na tela inicial: ele abre em tela cheia, como um aplicativo, sem a barra do navegador.',rotuloFechar:'Agora não',
    acoes:[{rotulo:'Instalar',primaria:true,fn:appInstalar}]});
  else aviso({...base,texto:'No Safari, toque em Compartilhar (o quadrado com a seta para cima) e depois em "Adicionar à Tela de Início". O Flow passa a abrir em tela cheia, como um aplicativo.',rotuloFechar:'Entendi'});
}catch(e){}}
async function appInstalar(){const p=APP_PROMPT;if(!p)return;APP_PROMPT=null;
  try{p.prompt();const r=await p.userChoice;if(r&&r.outcome==='accepted')toast('Pronto: o Flow está na tela inicial.');
    else avisoLembrar({ignorar:'aparelho',chave:'app-instalar'});}catch(e){}}   // recusou no diálogo do Android: não insiste neste aparelho
addEventListener('beforeinstallprompt',e=>{e.preventDefault();APP_PROMPT=e;});   // o Android oferece instalar: guarda para o botão da dica
addEventListener('appinstalled',()=>{APP_PROMPT=null;avisoFechar('appDica');appMarca();});
document.addEventListener('click',appLinkFora,true);
try{matchMedia('(display-mode: standalone)').addEventListener('change',appMarca);}catch(e){}
appMarca();appSwRegistrar();
setTimeout(appDica,appParam('instalar')==='1'?1500:12000);setInterval(appDica,60000);
