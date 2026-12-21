/* ---- sanfona de lista agrupada (#375, parte da #229) ----
   O subtítulo de um grupo (data, setor, categoria, seção…) recolhe e expande as linhas dele. Recolhido, mostra a contagem de linhas
   e, se a tela passar, o total do grupo. Aberto/fechado fica no aparelho (localStorage, por tela), nunca no banco. A folha impressa
   sai sempre com tudo aberto (regra de impressão no CSS e folhas montadas dos dados).

   Uso na tela:
     sanfonaAcoesHTML('minha-tela')                                   // "Recolher tudo · Expandir tudo" (omita com 1 grupo só)
     sanfonaHTML({tela:'minha-tela', id:grupo.id, titulo:grupo.nome, n:linhas.length, total:'1.234,00', corpo:htmlDasLinhas})
   `id` precisa ser estável entre redesenhos (id do registro, nunca a posição). `n` e `total` aparecem só recolhido.
   Para a lista que rola por dentro com subtítulo preso, o CSS da tela prende `.sanf-h`.
   Tela cujos grupos são linhas de tabela (DRE, planilhas): sanfonaAcoesHTML('minha-tela', fechar=>{…devolve quantos mudou…}) registra o gancho que os botões chamam.
   Recolher/Expandir tudo: sanfonaTodas(tela, fechar, raiz?) mexe em todos os grupos da tela que estão no DOM e devolve quantos mudou;
   sanfonaEstado(tela) diz {total, fechadas} para a tela habilitar/desabilitar os botões. Quem precisar de outro gatilho (DRE, Fluxo
   em planilha, #489) chama sanfonaTodas em vez de criar outro ajudante. */
const SANF_CHEV='<path d="m6 9 6 6 6-6"/>';
const SANF_CHAVES={chk:'flow_chk_fechadas'};   // Checklists já guardava assim (antes do componente): o estado antigo continua valendo
function sanfonaChave(tela){return SANF_CHAVES[tela]||('flow_sanf_'+tela);}
function sanfonaFechadas(tela){try{const v=JSON.parse(localStorage.getItem(sanfonaChave(tela)));return v&&typeof v==='object'&&!Array.isArray(v)?v:{};}catch(e){return {};}}
function sanfonaGrava(tela,v){try{if(Object.keys(v).length)localStorage.setItem(sanfonaChave(tela),JSON.stringify(v));else localStorage.removeItem(sanfonaChave(tela));}catch(e){}}
function sanfonaPlural(n,un){const u=un||['item','itens'];return n+' '+(n===1?u[0]:u[1]);}
function sanfonaHTML(o){
  const tela=o.tela,id=String(o.id),fechada=!!sanfonaFechadas(tela)[id],n=+o.n||0;
  const a=esc(JSON.stringify(tela))+','+esc(JSON.stringify(id));
  return `<div class="sanf${o.cls?' '+esc(o.cls):''}${fechada?' fechada':''}" data-sanf-tela="${esc(tela)}" data-sanf="${esc(id)}"${o.attrs||''}>
     <button type="button" class="sanf-h" aria-expanded="${!fechada}" onclick="sanfonaToggle(${a},this)">${UX_SVG(SANF_CHEV)}<span class="sanf-t">${esc(o.titulo)}</span><span class="sanf-n">${sanfonaPlural(n,o.unidade)}${o.total!=null&&o.total!==''?` <span class="sanf-tot">${esc(o.total)}</span>`:''}</span></button>
     <div class="sanf-l">${o.corpo||''}</div>
   </div>`;
}
function sanfonaAcoesHTML(tela,gancho){if(gancho)sanfonaGancho(tela,gancho);const t=esc(JSON.stringify(tela));
  return `<div class="sanf-acoes" data-sanf-acoes="${esc(tela)}"><button type="button" class="btn btn-ghost btn-sm" onclick="sanfonaTodas(${t},true)">Recolher tudo</button><button type="button" class="btn btn-ghost btn-sm" onclick="sanfonaTodas(${t},false)">Expandir tudo</button></div>`;}
function sanfonaAplica(sec,fechar){sec.classList.toggle('fechada',fechar);const b=sec.querySelector(':scope>.sanf-h');if(b)b.setAttribute('aria-expanded',String(!fechar));}
function sanfonaToggle(tela,id,btn){const sec=btn.closest('.sanf');if(!sec)return;const f=sanfonaFechadas(tela),fechar=!sec.classList.contains('fechada');
  if(fechar)f[id]=1;else delete f[id];sanfonaGrava(tela,f);sanfonaAplica(sec,fechar);}
function sanfonaSecs(tela,raiz){return [...(raiz||document).querySelectorAll('.sanf[data-sanf-tela]')].filter(s=>s.dataset.sanfTela===tela);}
/* Tela cujos grupos NÃO são .sanf (linhas de tabela, como a DRE e as planilhas, #489) registra aqui quem recolhe/expande tudo dela:
   os botões de sanfonaAcoesHTML(tela) chamam sanfonaTodas, que passa para o gancho (fechar:boolean) e devolve o que ele devolver. */
const SANF_GANCHOS={};
function sanfonaGancho(tela,fn){SANF_GANCHOS[tela]=fn;}
function sanfonaTodas(tela,fechar,raiz){if(!raiz&&SANF_GANCHOS[tela])return SANF_GANCHOS[tela](fechar)||0;const f=sanfonaFechadas(tela);let mudou=0;
  sanfonaSecs(tela,raiz).forEach(sec=>{const id=sec.dataset.sanf;if(sec.classList.contains('fechada')!==fechar)mudou++;
    if(fechar)f[id]=1;else delete f[id];sanfonaAplica(sec,fechar);});
  sanfonaGrava(tela,f);return mudou;}
function sanfonaEstado(tela,raiz){const s=sanfonaSecs(tela,raiz);return {total:s.length,fechadas:s.filter(x=>x.classList.contains('fechada')).length};}
