/* ===== Conciliação bancária (Financeiro › Conciliação): linhas do banco × lançamentos e parcelas do Flow =====
   LADO DO BANCO (linha t, tabela banco_transacoes, lida e gravada pela Edge Function banco-sync):
     conc_tipo = null (pendente) · 'lanc' · 'liq' · 'ignorado'; conc_ref = referências do Flow ("id" ou "id#parcela", separadas por vírgula).
     O servidor corta conc_ref em 120 caracteres, então conc_ref é só uma pista: quem manda no vínculo é a marca no lançamento.
     Transferência entre contas próprias usa o que o servidor já aceita: 'ignorado' com conc_ref "transf:<conta>:<linha par>".
   LADO DO FLOW: l.conc={tx,data} (lançamento à vista) ou l.liquidacoes[i].conc={tx,data,pg,aj} (parcela).
     pg:1 = foi a conciliação que deu a parcela como paga (Desfazer reabre e apaga a baixa).
     aj   = ajuste de diferença feito ao conciliar: {campo:'juros'|'multa'|'desconto',valor} na parcela ou {campo:'valor',de} no lançamento à vista. */
const CONC_PAG=120;           // linhas desenhadas por vez (o extrato de um mês passa de 1.500 linhas)
const CONC_TETO=5000;         // o servidor devolve no máximo 5.000 linhas por consulta
const CONC_REF_MAX=120;       // tamanho que o servidor guarda em conc_ref
const CONC_JANELA=3;          // dias de distância aceitos numa sugestão de mesmo valor
const CONC_JANELA_NOME=15;    // quando, além do valor, o nome no banco bate com o fornecedor
let concState={de:diasSoma(hojeISO(),-30),ate:hojeISO(),conta:'',dados:null,busca:'',filtro:'pend',sentido:'',sel:{},lim:CONC_PAG,seq:0,lote:null};   // sentido: '' todos · 'rec' só entradas · 'pag' só saídas
const CONC_SENTIDOS=[['','Todos'],['rec','Recebimentos'],['pag','Pagamentos']];

/* ----- utilidades ----- */
function concAbs(v){return Math.abs(+v||0);}
function concIgual(a,b){return Math.abs(concAbs(a)-concAbs(b))<0.011;}
function concCent(v){return Math.round(concAbs(v)*100);}
function concDias(a,b){return Math.round(Math.abs((new Date(a+'T12:00:00')-new Date(b+'T12:00:00'))/86400000));}
function concTx(id){return ((concState.dados&&concState.dados.transacoes)||[]).find(t=>t.id===id);}
function concEhTransf(t){return !!t&&t.conc_tipo==='ignorado'&&String(t.conc_ref||'').indexOf('transf:')===0;}
function concTransfInfo(t){const p=String((t&&t.conc_ref)||'').split(':');return {conta:p[1]||'',par:p[2]||''};}
function concContaNome(id){const c=((concState.dados&&concState.dados.conexoes)||[]).find(x=>x.id===id);return c?(BANCO_NOME[c.banco]||c.banco)+(c.apelido?' · '+c.apelido:''):'';}
function concValorHTML(v){return `<span class="num" style="font-weight:700;white-space:nowrap;color:${v>=0?'var(--green)':'var(--red)'}">${v>=0?'+':'−'} ${fmtBRL(Math.abs(v))}</span>`;}
/* folhas de um candidato: as parcelas e lançamentos que ele realmente marca */
function concFolhas(c){return c.tipo==='grupo'?c.itens:[c];}
function concFolhaLivre(x){if(x.tipo==='liq'){const q=x.lanc.liquidacoes&&x.lanc.liquidacoes[x.idx];return !!q&&!q.conc;}return !x.lanc.conc;}
function concCandLivre(c){return concFolhas(c).every(concFolhaLivre);}
/* conc_ref que cabe no servidor: corta numa vírgula, nunca no meio de uma referência */
function concRefCurto(refs){let s='';for(const r of refs){const n=s?s+','+r:r;if(n.length>CONC_REF_MAX)break;s=n;}return s;}
function concRefs(t){return String((t&&t.conc_ref)||'').split(',').map(r=>{const [id,idx]=r.split('#');return {id,idx:idx==null||idx===''?null:+idx};}).filter(r=>r.id);}

/* ----- nome no banco × fornecedor no Flow (o Santander manda o favorecido do PIX e do boleto no complemento) ----- */
const CONC_STOP=new Set('ltda eireli epp mei cia comercio comercial industria distribuidora distribuicao servicos servico alimentos produtos pagamento pagto pagar boleto titulo pix enviado recebido ted doc transferencia transf debito credito cartao outros bancos banco conta para com dos das cred tit cob'.split(' '));
function concPalavras(s){return lmNorm(String(s||'').replace(/\d+/g,' ')).split(' ').filter(w=>w.length>=3&&!CONC_STOP.has(w));}
function concNomeBanco(t){const c=String((t&&t.complemento)||'').trim();return /[A-Za-zÀ-ú]{3}/.test(c)?c:'';}
function concPalavraBate(a,b){return a===b||(a.length>=4&&b.length>=4&&(a.indexOf(b)===0||b.indexOf(a)===0));}
/* 'sim' = uma palavra da linha do banco aparece no fornecedor ou na descrição do Flow
   'nao' = o banco diz o nome da outra ponta, o Flow tem fornecedor e nada bate · '' = não dá para comparar */
function concNomeBate(t,c){if(c.tipo==='grupo'&&c.rec)return '';const l=c.lanc||(c.itens&&c.itens[0]&&c.itens[0].lanc)||null;if(!l)return '';
  const nb=concPalavras(concNomeBanco(t));const banco=nb.concat(concPalavras(t.descricao));if(!banco.length)return '';
  const forn=concPalavras(l.fornecedor);const flow=forn.concat(concPalavras(l.descricao));
  if(banco.some(w=>flow.some(f=>concPalavraBate(w,f))))return 'sim';
  return nb.length&&forn.length?'nao':'';}

/* ----- candidatos do Flow e sugestões ----- */
function concCandidatos(){const out=[];
  (DB.lancamentos||[]).forEach(l=>{if(l.autoTaxa||l.pagtoPendente||foraDoCaixa(l))return;   // permuta, bonificação e troca não passam pelo banco
    const rec=grupoTipo(l.grupo)==='receita';const s=rec?1:-1;const cat=(l.grupo||'')+(l.sub?' · '+l.sub:'');
    if(Array.isArray(l.liquidacoes)&&l.liquidacoes.length){l.liquidacoes.forEach((x,idx)=>{if(!x||!x.data||x.conc)return;out.push({tipo:'liq',ref:l.id+'#'+idx,data:x.data,valor:s*liqCobr(x),nome:(l.descricao||l.fornecedor||cat)+((l.liquidacoes.length>1)?' · '+(idx+1)+'/'+l.liquidacoes.length:''),cat,pago:!!x.pago,lanc:l,idx,rec});});}
    else if(!l.conc){out.push({tipo:'lanc',ref:l.id,data:l.data,valor:s*(+l.valor||0),nome:l.descricao||l.fornecedor||cat,cat,pago:true,lanc:l,rec});}});
  // vendas por meio de recebimento: o banco credita o total do dia (ou da semana) por bandeira
  const grp=new Map();out.filter(c=>c.tipo==='liq'&&c.rec).forEach(c=>{const mr=meioDoLanc(c.lanc);if(!mr||meioRegra(mr)==='prazo')return;const k='rec|'+mr.id+'|'+c.data;let g=grp.get(k);if(!g){g={tipo:'grupo',ref:'',data:c.data,valor:0,nome:'Vendas '+mr.nome+' · '+fmtDataBR(c.data),cat:'Receita',itens:[],rec:true};grp.set(k,g);}g.valor=+(g.valor+c.valor).toFixed(2);g.itens.push(c);});
  grp.forEach(g=>{if(g.itens.length>1){g.ref=g.itens.map(x=>x.ref).join(',');out.push(g);}});
  // parcelas dos itens de uma mesma nota: o banco debita um boleto só (NF + fornecedor + vencimento + nº da parcela)
  const gn=new Map();out.filter(c=>c.tipo==='liq'&&!c.rec&&nfKey(c.lanc.nfe)).forEach(c=>{const l=c.lanc;const k='nf|'+nfKey(l.nfe)+'|'+(l.fornecedor||'').trim().toLowerCase()+'|'+c.data+'|'+c.idx;let g=gn.get(k);if(!g){g={tipo:'grupo',ref:'',data:c.data,valor:0,nome:liqNome(l)+((l.liquidacoes||[]).length>1?' · '+(c.idx+1)+'/'+l.liquidacoes.length:''),cat:c.cat,itens:[],rec:false,pago:true};gn.set(k,g);}g.valor=+(g.valor+c.valor).toFixed(2);g.pago=g.pago&&c.pago;g.itens.push(c);});
  gn.forEach(g=>{if(g.itens.length>1){g.ref=g.itens.map(x=>x.ref).join(',');out.push(g);}});
  return out;}
/* sugestão = mesmo sentido, mesmo valor e data próxima; entre as opções de mesmo valor, ganha a que tem o nome do banco, depois a data mais perto.
   Uma parcela usada numa sugestão (sozinha ou dentro de um grupo) não entra em outra. */
function concSugerir(txs,cands){const usados=new Set();const sug={};const ix=new Map();
  cands.forEach(c=>{const k=concCent(c.valor);let a=ix.get(k);if(!a){a=[];ix.set(k,a);}a.push(c);});
  const ordNome={sim:0,'':1,nao:2},ordTipo={liq:0,grupo:1,lanc:2};
  txs.filter(t=>!t.conc_tipo).sort((a,b)=>a.data.localeCompare(b.data)).forEach(t=>{const v=+t.valor;const k=concCent(v);const ops=[];
    [k-1,k,k+1].forEach(kk=>(ix.get(kk)||[]).forEach(c=>{if(Math.sign(c.valor)!==Math.sign(v)||!concIgual(c.valor,v)||concFolhas(c).some(x=>usados.has(x.ref)))return;
      const d=concDias(c.data,t.data);if(d>CONC_JANELA_NOME)return;const nome=concNomeBate(t,c);if(d<=(nome==='sim'?CONC_JANELA_NOME:CONC_JANELA))ops.push({c,d,nome});}));
    ops.sort((a,b)=>ordNome[a.nome]-ordNome[b.nome]||a.d-b.d||ordTipo[a.c.tipo]-ordTipo[b.c.tipo]);
    if(ops.length){sug[t.id]={c:ops[0].c,n:ops.length,nome:ops[0].nome,d:ops[0].d};concFolhas(ops[0].c).forEach(x=>usados.add(x.ref));}});
  return sug;}
/* duas pontas de uma transferência: contas diferentes, sinais opostos, mesmo valor, até 3 dias.
   Vale para duas linhas pendentes e para uma pendente com uma transferência já marcada que ainda não tem par. */
function concParesTransf(txs){const livres=txs.filter(t=>!t.conc_tipo||(concEhTransf(t)&&!concTransfInfo(t).par));const ix=new Map();
  livres.forEach(t=>{const k=concCent(t.valor);let a=ix.get(k);if(!a){a=[];ix.set(k,a);}a.push(t);});
  const par={};const usados=new Set();
  livres.filter(t=>!t.conc_tipo).sort((a,b)=>a.data.localeCompare(b.data)).forEach(t=>{if(usados.has(t.id))return;
    const ops=(ix.get(concCent(t.valor))||[]).filter(o=>o.id!==t.id&&!usados.has(o.id)&&o.conexao_id!==t.conexao_id&&Math.sign(+o.valor)===-Math.sign(+t.valor)&&concDias(o.data,t.data)<=CONC_JANELA).sort((a,b)=>concDias(a.data,t.data)-concDias(b.data,t.data));
    if(ops.length){par[t.id]=ops[0].id;usados.add(t.id);usados.add(ops[0].id);if(!ops[0].conc_tipo)par[ops[0].id]=t.id;}});
  return par;}

/* ----- o que o Flow aprendeu: categoria por descrição da linha e, quando o banco manda, por favorecido ----- */
function concRegraChave(desc){return lmNorm(String(desc||'').replace(/\d+/g,' ')).split(' ').filter(Boolean).slice(0,3).join(' ');}
function concRegraChaveNome(t){const n=concPalavras(concNomeBanco(t)).slice(0,3).join(' ');return n?concRegraChave(t.descricao)+' | '+n:'';}
/* exata = aprendida para este favorecido (ou para uma descrição que não traz favorecido). Regra geral de "PIX enviado" não serve de certeza para outro favorecido. */
function concRegraDe(t){const rg=(DB.fin&&DB.fin.concRegras)||{};const kn=concRegraChaveNome(t);
  if(kn&&rg[kn])return {r:rg[kn],exata:true};const g=rg[concRegraChave(t.descricao)];return g?{r:g,exata:!kn}:null;}
function concRegra(desc){const rg=(DB.fin&&DB.fin.concRegras)||{};return rg[concRegraChave(desc)]||null;}
/* categoria, forma e textos para lançar uma linha sem correspondência. certo = dá para lançar em lote sem perguntar. */
function concLancPadrao(t){const v=+t.valor;const rec=v>0;const grupos=ordPt(Object.keys(DB.categorias||{}).filter(g=>(grupoTipo(g)==='receita')===rec));
  const rd=concRegraDe(t);const rg=(rd&&rd.r)||{};const nomeB=concNomeBanco(t);const dsc=lmNorm(t.descricao);
  const pal=[[/tarifa|iof|anuidade|juros|cesta|pacote serv/,/tarif|banc|financ|juros/],[/energia|eletric|cemig|cpfl|rge|celesc|enel|light/,/energia/],[/agua|sanea|corsan|sabesp|copasa/,/agua/],[/gas|ultragaz|supergas|liquigas/,/gas/],[/telefon|internet|vivo|claro|tim|oi /,/telefon|internet/],[/aluguel|imobili/,/aluguel/],[/contab|contador/,/contab/],[/salario|folha|pagto func/,/salario/],[/fgts/,/fgts/],[/inss|gps|dae/,/inss/],[/das |simples|darf|imposto|tribut/,/simples|darf|imposto/],[/ifood/,/ifood/],[/pix recebido|pix receb/,/pix/],[/cartao|cielo|stone|rede |getnet|pagseguro|mercadopago/,/cart/]];
  const acha=g=>{const subs=((DB.categorias||{})[g]||{subs:[]}).subs||[];for(const [re,rs] of pal){if(re.test(dsc)){const s=subs.find(x=>rs.test(lmNorm(x)));if(s)return s;}}return '';};
  let g0=rg.grupo&&grupos.includes(rg.grupo)?rg.grupo:'';let s0=g0?(rg.sub||''):'';let origem=g0?(rd.exata?'regra':'regra-geral'):'';
  if(!g0){for(const g of grupos){const s=acha(g);if(s){g0=g;s0=s;origem='palavra';break;}}}
  if(!g0){g0=rec?(grupos.includes('Receita')?'Receita':grupos[0]):(grupos.includes('Despesas Gerais')?'Despesas Gerais':grupos[0]);origem='padrao';}
  const forma=(origem.indexOf('regra')===0&&rg.forma)||(/pix/i.test(t.descricao)?'PIX':/bolet|tit |titulo|cobranca/i.test(t.descricao)?'Boleto':/cart|visa|master|elo|stone|cielo|rede|getnet|pagseguro/i.test(t.descricao)?'Cartão de Crédito':'Transferência');
  const exata=origem==='regra';
  return {rec,grupos,grupo:g0||'',sub:s0,forma,origem,certo:(origem==='regra'||origem==='palavra')&&!!g0,
    fornecedor:(exata&&rg.fornecedor)||(!rec?nomeB:''),descricao:(exata&&rg.descricao)||((t.descricao||'')+(nomeB?' · '+nomeB:''))};}

/* ----- marcas no Flow: quem está conciliado com cada linha (não depende de conc_ref) ----- */
function concIndiceFlow(){const m=new Map();const add=(tx,o)=>{if(!tx)return;let a=m.get(tx);if(!a){a=[];m.set(tx,a);}a.push(o);};
  (DB.lancamentos||[]).forEach(l=>{if(l.conc)add(l.conc.tx,{lanc:l,idx:null});(l.liquidacoes||[]).forEach((q,i)=>{if(q&&q.conc)add(q.conc.tx,{lanc:l,idx:i});});});return m;}
function concItemNome(x){const l=x.lanc;return (l.descricao||l.fornecedor||l.grupo||'Lançamento')+(x.idx!=null&&l.liquidacoes&&l.liquidacoes.length>1?' · '+(x.idx+1)+'/'+l.liquidacoes.length:'');}
function concRefVivo(r){const l=(DB.lancamentos||[]).find(x=>x.id===r.id);if(!l)return null;if(r.idx==null)return l.conc?null:{lanc:l,idx:null};const q=l.liquidacoes&&l.liquidacoes[r.idx];return q&&!q.conc?{lanc:l,idx:r.idx}:null;}
/* conferência: linha conciliada sem nada marcado no Flow (lançamento excluído ou regravado) e
   marca no Flow apontando para linha que o banco não registrou (gravação que falhou no meio) */
function concConferir(txs,ix){const prob={};
  txs.forEach(t=>{const its=ix.get(t.id)||[];
    if(t.conc_tipo==='lanc'||t.conc_tipo==='liq'){if(!its.length){const vivos=concRefs(t).map(concRefVivo).filter(Boolean);prob[t.id]={tipo:vivos.length?'semMarca':'removido',its:vivos};}}
    else if(its.length)prob[t.id]={tipo:'orfa',its};});
  return prob;}

/* ----- tela ----- */
function concSentidoHTML(){return `<div class="pill-filter" id="conc_sentido" style="margin:0;flex-wrap:wrap">${CONC_SENTIDOS.map(([k,l])=>`<button class="${concState.sentido===k?'on':''}" data-sentido="${k}" onclick="concSentido('${k}')">${l}</button>`).join('')}</div>`;}
function concSentido(k){concState.sentido=k;concState.lim=CONC_PAG;const el=$('#conc_sentido');if(el)el.outerHTML=concSentidoHTML();concRender();}
function concFiltrosHTML(nConf){const f=[['pend','Pendentes'],['conc','Conciliadas'],['ign','Ignoradas'],['todas','Todas']];if(nConf||concState.filtro==='conf')f.splice(3,0,['conf','A conferir']);
  return `<div class="pill-filter" id="conc_filtros" style="margin:0;flex-wrap:wrap">${f.map(([k,l])=>`<button class="${concState.filtro===k?'on':''}" data-filtro="${k}" onclick="concFiltro('${k}')"${k==='conf'?' style="color:var(--amber)"':''}>${l}</button>`).join('')}</div>`;}
function concFiltro(k){concState.filtro=k;concState.lim=CONC_PAG;concRender();}
function concBusca(v){concState.busca=v;concState.lim=CONC_PAG;clearTimeout(concState._deb);concState._deb=setTimeout(concRender,160);}
function concPeriodo(campo,v){if(!v)return;concState[campo]=v;concState.sel={};concState.lim=CONC_PAG;concCarregar();}
function finConciliacao(){if(!((typeof sb!=='undefined'&&sb&&CLOUD&&ORG)||window.__concPreview))return `<div class="card card-pad"><div class="ttl">Conciliação bancária</div><div class="desc">Disponível quando o restaurante está logado na nuvem.</div></div>`;
  setTimeout(concState.dados?concRender:concCarregar,30);
  return `<div class="card card-pad" style="max-width:1320px">
    <div class="section-head"><div><div class="ttl">Conciliação bancária</div><div class="desc">De um lado, o que saiu e entrou no banco. Do outro, o que existe no Flow. O que não existir no Flow você lança daqui; transferência entre contas suas não vira receita nem despesa.</div></div>
      <div style="display:flex;gap:8px;flex-wrap:wrap"><button class="btn btn-ghost btn-sm" onclick="bancoSync()">⟳ Puxar extrato</button><button class="btn btn-ghost btn-sm" onclick="ofxImportar()">Importar OFX</button><button class="btn btn-primary btn-sm" onclick="concAuto()" title="Marca as linhas com sugestão segura e mostra o resumo antes de conciliar">✓ Conciliar sugestões</button></div></div>
    <div class="conc-topo" style="display:flex;gap:8px;flex-wrap:wrap;align-items:flex-end;margin-bottom:10px">
      <div class="field" style="margin:0"><label>De</label><input type="date" class="input" value="${concState.de}" onchange="concPeriodo('de',this.value)"></div>
      <div class="field" style="margin:0"><label>Até</label><input type="date" class="input" value="${concState.ate}" onchange="concPeriodo('ate',this.value)"></div>
      <div class="field" style="margin:0"><label>Conta</label><select class="input" id="conc_conta" onchange="concState.conta=this.value;concState.lim=CONC_PAG;concRender()"><option value="">Todas</option>${((concState.dados&&concState.dados.conexoes)||bancosCache||[]).map(c=>`<option value="${c.id}" ${concState.conta===c.id?'selected':''}>${esc(BANCO_NOME[c.banco]||c.banco)}${c.apelido?' · '+esc(c.apelido):''} ${esc(c.conta||'')}</option>`).join('')}</select></div>
      ${concFiltrosHTML(0)}
      ${concSentidoHTML()}
      <div class="field" style="margin:0;flex:1;min-width:160px"><label>Buscar</label><input class="input" value="${esc(concState.busca)}" placeholder="descrição, favorecido, valor, documento" oninput="concBusca(this.value)"></div>
    </div>
    <div id="conc_kpis" style="display:flex;gap:10px;flex-wrap:wrap;margin-bottom:10px"></div>
    <div id="conc_aviso"></div>
    <div id="conc_lote"></div>
    <div id="conc_lista">${concState.dados?'':'<div class="gp-mini">Carregando o extrato…</div>'}</div>
    <details class="ux-ajuda"><summary>Como funciona</summary><div style="font-size:11.5px;color:var(--soft);margin-top:14px;border-top:1px solid var(--line);padding-top:10px;line-height:1.55">O Flow procura, para cada linha do banco, uma parcela (Contas a Pagar/Receber) ou um lançamento à vista com o <b>mesmo valor</b> e data até <b>${CONC_JANELA} dias</b> de diferença; quando o nome que o banco informa bate com o fornecedor, aceita até ${CONC_JANELA_NOME} dias. Vendas no cartão e no PIX são comparadas pelo total do dia por meio de recebimento. Ao conciliar uma parcela em aberto, ela é dada como paga na data do banco; <b>Desfazer</b> reabre. <b>Outra</b> busca outro lançamento, deixa marcar vários para a mesma linha e ajustar juros, multa ou desconto quando o valor não é igual. <b>Lançar</b> cria o lançamento no DRE já conciliado e o Flow aprende a categoria. <b>Transferência</b> liga a saída de uma conta à entrada na outra, sem passar pelo DRE. Marque as caixas para conciliar e lançar várias linhas de uma vez.</div></details>
  </div>`;}
async function concCarregar(){const seq=++concState.seq;const r=await chamarFn('banco-sync',{acao:'listar',orgId:ORG&&ORG.id,de:concState.de,ate:concState.ate});if(seq!==concState.seq)return;   // resposta de um período que já foi trocado
  if(!r.data||!r.data.ok){const el=$('#conc_lista');if(el)el.innerHTML='<span style="color:var(--red)">Não foi possível carregar: '+esc((r.data&&r.data.erro)||r.status)+'</span>';return;}
  concState.dados=r.data;bancosCache=r.data.conexoes||bancosCache;const sel=$('#conc_conta');if(sel&&sel.options.length<=1&&(r.data.conexoes||[]).length){viewFinanceiro();return;}concRender();}

// o que a sugestão é (fornecedor, categoria, vencimento, situação, nota) e por que foi sugerida (o critério real: valor, data e nome)
function concDetalhe(c){const l=c.lanc||(c.itens&&c.itens[0]&&c.itens[0].lanc)||null;const p=[];
  if(c.tipo==='grupo'&&c.rec)p.push(c.itens.length+' vendas');else if(c.multi)p.push(c.itens.length+' lançamentos');else if(l){const f=String(l.fornecedor||'').trim()||(c.rec?String(l.forma||'').trim():'');p.push((c.rec?'Origem: ':'Fornecedor: ')+(f||'não informado'));}
  if(!c.multi&&(c.tipo!=='grupo'||!c.rec)){if(l&&l.grupo)p.push(l.grupo+(l.sub?' › '+l.sub:''));else if(c.cat)p.push(c.cat);}
  if(!c.multi)p.push((c.tipo==='lanc'?'Data ':'Vencimento ')+fmtDataBR(c.data));
  const fs=concFolhas(c);const soLanc=fs.every(x=>x.tipo==='lanc');const pago=fs.every(x=>x.pago);const n=fs.filter(x=>x.tipo==='liq').length;
  p.push(soLanc?'à vista':(pago?(n>1?'parcelas pagas':'parcela paga'):(n>1?'parcelas em aberto':'parcela em aberto')));
  if(!c.multi&&l&&nfKey(l.nfe))p.push('NF '+l.nfe);
  return p.map(esc).join(' · ');}
function concDistTxt(d){return d===0?'mesma data':d+(d===1?' dia':' dias')+' de diferença';}
function concMotivo(c,t,n,nome){if(nome===undefined)nome=concNomeBate(t,c);
  return 'mesmo valor · '+concDistTxt(concDias(c.data,t.data))+(nome==='sim'?' · nome confere com o banco':nome==='nao'?' · o nome no banco é outro, confira':'')+(n>1?' · '+n+' opções com o mesmo valor':'');}
function concTxBusca(t){return lmNorm([t.descricao,t.complemento,t.documento,fmtBRL(Math.abs(+t.valor)),String(Math.abs(+t.valor))].join(' '));}
function concRender(){const D=concState.dados;const el=$('#conc_lista');if(!el||!D)return;const todas=D.transacoes||[];
  let txs=todas.filter(t=>!concState.conta||t.conexao_id===concState.conta);
  const cands=concCandidatos();const sug=concSugerir(txs,cands);const ix=concIndiceFlow();const prob=concConferir(txs,ix);const pares=concParesTransf(todas);
  Object.keys(prob).forEach(id=>{delete sug[id];});   // linha com pendência de conferência não recebe outra sugestão
  Object.assign(concState,{sug,cands,ix,prob,pares});
  const q=lmNorm(concState.busca);const tot={n:txs.length,pend:0,conc:0,ign:0,ent:0,sai:0};
  txs.forEach(t=>{if(!t.conc_tipo)tot.pend++;else if(t.conc_tipo==='ignorado'&&!concEhTransf(t))tot.ign++;else tot.conc++;if(+t.valor>0)tot.ent+=+t.valor;else tot.sai+=-t.valor;});
  const nSug=Object.keys(sug).length;const nConf=Object.keys(prob).length;const cons=D.conexoes||[];
  const saldoCon=(concState.conta?cons.filter(c=>c.id===concState.conta):cons).reduce((s,c)=>s+(+c.saldo||0),0);
  $('#conc_kpis').innerHTML=`<div class="dash-pill"><span>Linhas do banco</span><b>${tot.n}</b></div><div class="dash-pill"><span>Pendentes</span><b style="color:${tot.pend?'var(--amber)':'var(--green)'}">${tot.pend}</b></div><div class="dash-pill"><span>Com sugestão</span><b>${nSug}</b></div><div class="dash-pill"><span>Conciliadas</span><b style="color:var(--green)">${tot.conc}</b></div>${nConf?`<div class="dash-pill" style="cursor:pointer" onclick="concFiltro('conf')" title="Ver as linhas a conferir"><span>A conferir</span><b style="color:var(--amber)">${nConf}</b></div>`:''}<div class="dash-pill"><span>Entradas</span><b style="color:var(--green)">${fmtBRL(tot.ent)}</b></div><div class="dash-pill"><span>Saídas</span><b style="color:var(--red)">${fmtBRL(tot.sai)}</b></div>${cons.some(c=>c.saldo!=null)?`<div class="dash-pill"><span>Saldo no banco</span><b style="color:var(--navy)">${fmtBRL(saldoCon)}</b></div>`:''}`;
  const fl=$('#conc_filtros');if(fl)fl.outerHTML=concFiltrosHTML(nConf);
  const av=$('#conc_aviso');if(av)av.innerHTML=(todas.length>=CONC_TETO?`<div class="alert alert-amber" style="margin-bottom:10px">${icoWarn}<div>O período tem mais linhas do que cabem de uma vez: aparecem as <b>${CONC_TETO} mais antigas</b>. Diminua o período para ver o restante.</div></div>`:'')+(nConf&&concState.filtro!=='conf'?`<div class="alert alert-amber" style="margin-bottom:10px">${icoWarn}<div><b>${nConf} linha(s) a conferir:</b> o banco e o Flow não dizem a mesma coisa (lançamento excluído depois de conciliado ou gravação que não chegou ao banco). <a href="#" onclick="concFiltro('conf');return false" style="font-weight:600">Ver e resolver</a></div></div>`:'');
  txs=txs.filter(t=>{if(concState.sentido==='rec'&&!(+t.valor>0))return false;if(concState.sentido==='pag'&&!(+t.valor<0))return false;
    const f=concState.filtro;if(f==='pend'&&t.conc_tipo)return false;if(f==='conc'&&(!t.conc_tipo||(t.conc_tipo==='ignorado'&&!concEhTransf(t))))return false;if(f==='ign'&&(t.conc_tipo!=='ignorado'||concEhTransf(t)))return false;if(f==='conf'&&!prob[t.id])return false;
    if(q&&!concTxBusca(t).includes(q))return false;return true;});
  concState.visiveis=txs.slice(0,concState.lim).map(t=>t.id);
  Object.keys(concState.sel).forEach(id=>{const t=concTx(id);if(!t||t.conc_tipo||prob[id])delete concState.sel[id];});
  concLoteBarra();
  if(!txs.length){el.innerHTML=`<div style="text-align:center;padding:26px 0;color:var(--soft)">${todas.length?'Nada nesse filtro.':'Nenhuma linha de extrato no período. Clique em <b>Puxar extrato</b> ou <b>Importar OFX</b>.'}</div>`;return;}
  const temSel=txs.slice(0,concState.lim).some(t=>!t.conc_tipo&&!prob[t.id]);
  el.innerHTML=`<div class="conc-head"><span>${temSel?`<input type="checkbox" id="conc_todas" title="Marcar todas as linhas que aparecem" onchange="concSelTodas(this.checked)" ${concState.visiveis.filter(id=>{const t=concTx(id);return t&&!t.conc_tipo&&!prob[id];}).every(id=>concState.sel[id])?'checked':''}>`:''}</span><span>No banco</span><span>No Flow</span></div>`
    +txs.slice(0,concState.lim).map(concLinhaHTML).join('')
    +(txs.length>concState.lim?`<div style="text-align:center;padding:14px 0"><button class="btn btn-ghost btn-sm" id="conc_mais" onclick="concState.lim+=CONC_PAG;concRender()">Mostrar mais ${Math.min(CONC_PAG,txs.length-concState.lim)} (faltam ${txs.length-concState.lim})</button></div>`:'');}
function concLinhaHTML(t){const v=+t.valor;const s=concState.sug[t.id];const pb=concState.prob[t.id];const par=concState.pares[t.id];const its=concState.ix.get(t.id)||[];
  const B=(cls,txt,fn,tit)=>`<button class="btn ${cls} btn-sm" onclick="${fn}"${tit?` title="${tit}"`:''}>${txt}</button>`;
  let sit='',acoes='';
  if(pb){const nomes=pb.its.map(concItemNome);const quem=nomes.length?'<b>'+esc(nomes.length>2?nomes.length+' lançamentos':nomes.join(' + '))+'</b>':'';
    if(pb.tipo==='removido'){sit=`<span class="tag tag-amber" style="margin-right:4px">a conferir</span>O lançamento que estava casado com esta linha foi excluído do Flow.`;acoes=B('btn-primary','Voltar para pendentes',`concDesfazer('${t.id}')`);}
    else if(pb.tipo==='semMarca'){sit=`<span class="tag tag-amber" style="margin-right:4px">a conferir</span>O banco diz que esta linha está conciliada com ${quem}, mas no Flow a marca se perdeu (o lançamento foi editado ou regravado).`;acoes=B('btn-primary','Marcar de novo',`concRemarcar('${t.id}')`)+B('btn-ghost','Voltar para pendentes',`concDesfazer('${t.id}')`);}
    else{sit=`<span class="tag tag-amber" style="margin-right:4px">a conferir</span>No Flow, ${quem} já está conciliado com esta linha, mas o banco não registrou.`;acoes=B('btn-primary','Confirmar conciliação',`concRemarcar('${t.id}')`)+B('btn-ghost','Soltar o lançamento',`concSoltarOrfa('${t.id}')`);}}
  else if(concEhTransf(t)){const inf=concTransfInfo(t);const p=inf.par&&concTx(inf.par);
    sit=`<span class="tag tag-navy" style="margin-right:4px">⇄ transferência</span>${p?'casada com '+(+p.valor>=0?'a entrada':'a saída')+' de '+fmtBRL(Math.abs(+p.valor))+' em '+fmtDataBR(p.data)+(concContaNome(p.conexao_id)?' · '+esc(concContaNome(p.conexao_id)):''):inf.conta&&inf.conta!=='fora'?esc(concContaNome(inf.conta)||'outra conta')+' · a outra ponta ainda não apareceu no extrato':'conta fora do Flow, aplicação ou resgate'}<div class="gp-mini">Não entra no DRE.</div>`;
    acoes=B('btn-ghost','Desfazer',`concDesfazer('${t.id}')`);}
  else if(t.conc_tipo==='ignorado'){sit='<span class="tag tag-gray">ignorada</span>';acoes=B('btn-ghost','Desfazer',`concDesfazer('${t.id}')`);}
  else if(t.conc_tipo){const nomes=its.map(concItemNome);const vendas=its.length>2&&its.every(x=>grupoTipo(x.lanc.grupo)==='receita');const criado=its.some(x=>x.lanc.fromBanco===t.id);
    const tot=its.reduce((a,x)=>a+(x.idx!=null?liqCobr(x.lanc.liquidacoes[x.idx]):(+x.lanc.valor||0)),0);const aj=its.map(x=>x.idx!=null?x.lanc.liquidacoes[x.idx].conc.aj:x.lanc.conc.aj).find(Boolean);
    sit=`<span class="tag tag-green" style="margin-right:4px">✓ conciliada</span>${esc(nomes.length>2?nomes.length+(vendas?' vendas':' lançamentos'):nomes.join(' + '))}<div class="gp-mini">${[criado?'lançado a partir do extrato':'',its[0]&&its[0].lanc.fromLote?'em lote':'',aj?(aj.campo==='valor'?'valor corrigido pelo banco':aj.campo+' de '+fmtBRL(aj.valor)):'',!concIgual(tot,v)?'<b style="color:var(--amber)">Flow '+fmtBRL(tot)+' × banco '+fmtBRL(Math.abs(v))+'</b>':''].filter(Boolean).join(' · ')}</div>`;
    acoes=(its.length?B('btn-ghost','Editar',`concEditar('${its[0].lanc.id}')`,'Abrir o lançamento do Flow'):'')+B('btn-ghost','Desfazer',`concDesfazer('${t.id}')`);}
  else if(par){const p=concTx(par);sit=`<div class="conc-par" style="font-size:12.5px;min-width:0"><span class="tag tag-navy" style="margin-right:4px">possível transferência</span>${+p.valor>=0?'Entrada':'Saída'} de ${fmtBRL(Math.abs(+p.valor))} em ${fmtDataBR(p.data)} · ${esc(concContaNome(p.conexao_id)||'outra conta')}<div class="gp-mini conc-motivo"><b>Por quê:</b> mesmo valor, sentido contrário, em outra conta sua · ${esc(concDistTxt(concDias(p.data,t.data)))}</div></div>`;
    acoes=B('btn-primary','Transferência',`concTransf('${t.id}')`)+B('btn-ghost',s?'Outra':'Escolher',`concEscolher('${t.id}')`)+B('btn-ghost','Lançar',`concLancar('${t.id}')`);}
  else if(s){sit=`<div class="conc-sug" style="font-size:12.5px;min-width:0"><span class="tag tag-gold" style="margin-right:4px">sugestão</span>${esc(s.c.nome)} · <b class="num">${fmtBRL(Math.abs(s.c.valor))}</b><div class="gp-mini">${concDetalhe(s.c)}</div><div class="gp-mini conc-motivo"${s.nome==='nao'?' style="color:var(--amber)"':''}><b>Por quê:</b> ${esc(concMotivo(s.c,t,s.n,s.nome))}</div></div>`;
    acoes=B('btn-primary','Conciliar',`concAceitar('${t.id}')`)+B('btn-ghost','Outra',`concEscolher('${t.id}')`,'Buscar outro lançamento, marcar vários ou criar um novo')+B('btn-ghost','Editar',`concEditar('${concFolhas(s.c)[0].lanc.id}')`,'Corrigir o lançamento sugerido sem sair da conciliação');}
  else{const p=concLancPadrao(t);sit=`<span class="gp-mini">sem correspondência no Flow${p.certo?' · '+(p.origem==='regra'?'já vi: ':'categoria provável: ')+'<b>'+esc(p.grupo+' › '+p.sub)+'</b>':''}</span>`;
    acoes=B('btn-primary','Lançar',`concLancar('${t.id}')`)+B('btn-ghost','Escolher',`concEscolher('${t.id}')`)+B('btn-ghost','Transferência',`concTransf('${t.id}')`,'Dinheiro que só mudou de conta: não entra no DRE')+B('btn-ghost','Ignorar',`concIgnorar('${t.id}')`,'Estorno, lançamento duplicado do banco…');}
  const podeSel=!t.conc_tipo&&!pb;
  return `<div class="conc-row ${t.conc_tipo&&!pb?'ok':''} ${concState.sel[t.id]?'sel':''}" data-tx="${t.id}"><div class="conc-chk">${podeSel?`<input type="checkbox" aria-label="Marcar a linha" ${concState.sel[t.id]?'checked':''} onchange="concSel('${t.id}',this.checked)">`:''}</div>
    <div class="conc-banco"><div style="min-width:0"><div class="conc-data">${fmtDataBR(t.data)}${concContaNome(t.conexao_id)?' · '+esc(concContaNome(t.conexao_id)):''}</div><div class="conc-desc">${esc(t.descricao||'Sem descrição')}</div>${t.complemento||t.documento||t.origem==='ofx'?`<div class="gp-mini">${[t.complemento?esc(t.complemento):'',t.documento?'doc '+esc(t.documento):'',t.origem==='ofx'?'OFX':''].filter(Boolean).join(' · ')}</div>`:''}</div><div class="num conc-valor" style="color:${v>=0?'var(--green)':'var(--red)'}">${v>=0?'+':'−'} ${fmtBRL(Math.abs(v))}</div></div>
    <div class="conc-flow"><div class="conc-sit">${sit}</div><div class="conc-acoes">${acoes}</div></div></div>`;}

/* ----- gravação ----- */
async function concGravar(itens){let ok=true;for(let i=0;i<itens.length;i+=100){const r=await chamarFn('banco-sync',{acao:'conciliar',orgId:ORG&&ORG.id,itens:itens.slice(i,i+100)});if(!r.data||!r.data.ok){ok=false;   // o banco não gravou: a linha volta a pendente na tela; o que já foi marcado no Flow aparece em "A conferir" para confirmar de novo
      itens.slice(i).forEach(it=>{const t=concTx(it.id);if(t){t.conc_tipo=null;t.conc_ref=null;t.conc_em=null;}});concRender();
      toast('O banco não gravou a conciliação ('+((r.data&&r.data.erro)||'sem resposta')+'). Veja em "A conferir" e confirme de novo.',9000);break;}}return ok;}
async function concDesgravar(ids){const r=await chamarFn('banco-sync',{acao:'desconciliar',orgId:ORG&&ORG.id,ids});if(!r.data||!r.data.ok)toast('Falha ao desfazer no servidor. Atualize a tela e confira.',7000);return !!(r.data&&r.data.ok);}
/* marca o lado do Flow. Parcela em aberto recebe a baixa na data do banco (mesmo registro de Contas a Pagar: o Fluxo de Caixa passa a contar no dia certo). */
function concAplicarLocal(t,c,aj){const fs=concFolhas(c);const alvos=new Map();
  fs.forEach(x=>{if(x.tipo==='liq'){const q=x.lanc.liquidacoes[x.idx];if(!q)return;const m={tx:t.id,data:t.data};
      if(!q.pago){m.pg=1;const k=baixaChave(x.lanc)+'|'+x.idx;let a=alvos.get(k);if(!a){a={ids:[],idx:x.idx,forma:x.lanc.forma||''};alvos.set(k,a);}a.ids.push(x.lanc.id);}
      q.conc=m;}
    else x.lanc.conc={tx:t.id,data:t.data};});
  alvos.forEach(a=>baixaAplicar([{ids:a.ids,idx:a.idx}],a.forma||(/pix/i.test(t.descricao)?'PIX':/bolet/i.test(t.descricao)?'Boleto':'Transferência'),t.data));
  if(aj&&aj.campo){const x=aj.campo==='valor'?fs.find(f=>f.tipo==='lanc'):fs.find(f=>f.tipo==='liq');
    if(x&&aj.campo==='valor'){x.lanc.conc.aj={campo:'valor',de:+x.lanc.valor||0};x.lanc.valor=+concAbs(t.valor).toFixed(2);}
    else if(x){const q=x.lanc.liquidacoes[x.idx];q[aj.campo]=+((+q[aj.campo]||0)+aj.valor).toFixed(2);q.conc.aj={campo:aj.campo,valor:aj.valor};}}
  return {conc_tipo:fs.every(x=>x.tipo==='lanc')?'lanc':'liq',conc_ref:concRefCurto(fs.map(x=>x.ref))};}
/* tira a marca de um item do Flow e devolve o que a conciliação tinha mexido (ajuste e, se reabrir, a baixa) */
function concSoltar(x,reabrir){const l=x.lanc;if(x.idx==null){const m=l.conc;if(m&&m.aj&&m.aj.campo==='valor'&&m.aj.de!=null)l.valor=m.aj.de;delete l.conc;return;}
  const q=l.liquidacoes&&l.liquidacoes[x.idx];if(!q)return;const m=q.conc||{};
  if(m.aj&&m.aj.campo&&m.aj.campo!=='valor'){const v=+((+q[m.aj.campo]||0)-m.aj.valor).toFixed(2);if(v>0.004)q[m.aj.campo]=v;else delete q[m.aj.campo];}
  delete q.conc;if(m.pg||reabrir)baixaDesfazer([l.id],x.idx);}
/* conciliação antiga (antes de existir a marca pg): parcela paga na data do banco e sem registro de baixa. Não dá para saber quem pagou. */
function concLegado(x){if(x.idx==null)return false;const q=x.lanc.liquidacoes&&x.lanc.liquidacoes[x.idx];return !!(q&&q.conc&&!q.conc.pg&&q.pago&&q.pagoEm&&q.pagoEm===q.conc.data&&!baixaDe(x.lanc.id,x.idx));}
function concDesfazerLocal(t,resp){resp=resp||{};const its=(concIndiceFlow().get(t.id)||[]);const apagar=new Set();
  its.forEach(x=>{const leg=concLegado(x);if(resp.excluir&&x.lanc.fromBanco===t.id)apagar.add(x.lanc.id);concSoltar(x,leg&&resp.reabrir);});
  if(apagar.size)DB.lancamentos=DB.lancamentos.filter(l=>!apagar.has(l.id)&&!apagar.has(l.fromTaxa));
  t.conc_tipo=null;t.conc_ref=null;t.conc_em=null;}
async function concAceitar(id,cand,aj){const t=concTx(id);if(!t||t.conc_tipo)return;const c=cand||(concState.sug[id]&&concState.sug[id].c);if(!c)return;
  if(!concCandLivre(c)){concRender();return toast('Esse lançamento já está conciliado com outra linha');}
  const dif=+(concAbs(t.valor)-concAbs(c.valor)).toFixed(2);if(Math.abs(dif)>=0.011&&aj===undefined)return concAjusteModal(id,c,dif);
  const it=concAplicarLocal(t,c,aj||null);t.conc_tipo=it.conc_tipo;t.conc_ref=it.conc_ref;t.conc_em=new Date().toISOString();delete concState.sel[id];save();concRender();
  if(await concGravar([{id,conc_tipo:it.conc_tipo,conc_ref:it.conc_ref}]))toast('Conciliado com '+c.nome);}
/* valor do banco diferente do valor no Flow: registra a diferença na parcela (juros, multa ou desconto) ou concilia sem ajustar */
function concAjusteModal(id,c,dif){const t=concTx(id);if(!t)return;window._concAj={id,c,dif};const fs=concFolhas(c);const temLiq=fs.some(x=>x.tipo==='liq');const mais=dif>0;const rec=+t.valor>0;const adif=Math.abs(dif);
  const l0=fs.length===1&&fs[0].tipo==='lanc'?fs[0].lanc:null;const podeValor=!!l0&&!l0.insumoId&&!nfKey(l0.nfe);
  const ops=[];if(temLiq){if(mais){ops.push(['juros',rec?'Juros recebidos':'Juros']);ops.push(['multa',rec?'Multa recebida':'Multa']);}else ops.push(['desconto',rec?'Desconto dado ou taxa descontada':'Desconto']);}
  if(podeValor)ops.push(['valor','Corrigir o valor do lançamento para '+fmtBRL(concAbs(t.valor))]);
  ops.push(['','Conciliar sem ajustar (o Flow continua com '+fmtBRL(concAbs(c.valor))+')']);
  modal(`<div class="modal-head"><h3>O valor do banco é diferente</h3><button class="x" onclick="closeModal()">${icoX}</button></div><div class="modal-body">
    <div class="conc-soma" style="margin-bottom:12px"><div><span>No banco</span><b class="num">${fmtBRL(concAbs(t.valor))}</b></div><div><span>No Flow</span><b class="num">${fmtBRL(concAbs(c.valor))}</b></div><div><span>Diferença</span><b class="num" style="color:var(--amber)">${fmtBRL(adif)} ${mais?'a mais':'a menos'}</b></div></div>
    <div style="font-size:13px;margin-bottom:8px"><b>${esc(c.nome)}</b><div class="gp-mini">${concDetalhe(c)}</div></div>
    <div style="font-size:12.5px;font-weight:600;margin-bottom:6px">O que é essa diferença?</div>
    ${ops.map(([k,l],i)=>`<label style="display:flex;gap:8px;align-items:center;font-size:13px;padding:6px 0;cursor:pointer"><input type="radio" name="conc_aj" value="${k}" ${i===0?'checked':''} style="width:16px;height:16px"> ${esc(l)}</label>`).join('')}
    <div class="gp-mini" style="margin-top:8px">${temLiq?'Juros, multa e desconto ficam registrados na parcela: aparecem em Contas a '+(rec?'Receber':'Pagar')+' e no Fluxo de Caixa. O DRE continua com o valor da nota. ':''}Desfazer a conciliação devolve o ajuste.</div>
  </div><div class="modal-foot"><button class="btn btn-ghost" onclick="closeModal()">Cancelar</button><button class="btn btn-primary" id="conc_aj_ok" onclick="concAjusteOk()">Conciliar</button></div>`);}
function concAjusteOk(){const a=window._concAj;if(!a)return;const r=document.querySelector('input[name="conc_aj"]:checked');const campo=r?r.value:'';window._concAj=null;closeModal();concAceitar(a.id,a.c,campo?{campo,valor:Math.abs(a.dif)}:null);}
function concAuto(){const sug=concState.sug||{};const ids=Object.keys(sug).filter(id=>sug[id].n===1&&sug[id].nome!=='nao');if(!ids.length)return toast('Nenhuma sugestão segura para conciliar: confira as linhas uma a uma');
  concState.sel={};ids.forEach(id=>{concState.sel[id]=true;});concRender();concLote();}
async function concIgnorar(id){const t=concTx(id);if(!t||t.conc_tipo)return;t.conc_tipo='ignorado';t.conc_ref='';delete concState.sel[id];concRender();await concGravar([{id,conc_tipo:'ignorado',conc_ref:''}]);}
async function concDesfazer(id,resp){const t=concTx(id);if(!t||!t.conc_tipo)return;
  if(t.conc_tipo==='ignorado'){const ids=[id];if(concEhTransf(t)){const p=concTx(concTransfInfo(t).par);if(p&&concEhTransf(p)&&concTransfInfo(p).par===id)ids.push(p.id);}   // transferência: as duas pontas voltam juntas
    ids.forEach(i=>{const x=concTx(i);x.conc_tipo=null;x.conc_ref=null;});concRender();await concDesgravar(ids);if(ids.length>1)toast('As duas pontas da transferência voltaram para pendentes');return;}
  const its=concIndiceFlow().get(id)||[];
  if(resp===undefined){const cri=its.filter(x=>x.lanc.fromBanco===id);const leg=its.filter(concLegado);
    if(cri.length)return uxConfirma({titulo:'Excluir o lançamento junto?',texto:'<b>'+esc(concItemNome(cri[0]))+'</b> · '+fmtBRL(+cri[0].lanc.valor||0)+' foi criado a partir desta linha do banco. Se ele ficar, continua no DRE sem conciliação.',sim:'Excluir o lançamento',nao:'Manter no DRE',perigo:true},()=>concDesfazer(id,{excluir:true}),()=>concDesfazer(id,{}));
    if(leg.length)return uxConfirma({titulo:'Reabrir a parcela?',texto:'Esta conciliação é antiga e o Flow não sabe se <b>'+esc(leg.length>1?leg.length+' parcelas':concItemNome(leg[0]))+'</b> já estava paga antes dela. Se foi a conciliação que deu a baixa, reabra para a conta voltar a aparecer em aberto.',sim:'Reabrir a parcela',nao:'Manter como paga'},()=>concDesfazer(id,{reabrir:true}),()=>concDesfazer(id,{}));}
  const reabertas=its.filter(x=>x.idx!=null&&x.lanc.liquidacoes[x.idx].conc&&(x.lanc.liquidacoes[x.idx].conc.pg||(resp&&resp.reabrir&&concLegado(x)))).length;
  concDesfazerLocal(t,resp);save();concRender();await concDesgravar([id]);
  if(reabertas)toast(reabertas>1?reabertas+' parcelas voltaram a ficar em aberto':'A parcela voltou a ficar em aberto');}
/* A conferir: recoloca a marca no Flow (ou confirma no banco a marca que já existe) */
async function concRemarcar(id){const t=concTx(id);const pb=concState.prob&&concState.prob[id];if(!t||!pb||!pb.its.length)return;
  if(pb.tipo==='semMarca'){const fs=pb.its.map(x=>x.idx==null?{tipo:'lanc',ref:x.lanc.id,lanc:x.lanc}:{tipo:'liq',ref:x.lanc.id+'#'+x.idx,lanc:x.lanc,idx:x.idx,pago:!!x.lanc.liquidacoes[x.idx].pago});
    concAplicarLocal(t,fs.length>1?{tipo:'grupo',itens:fs}:fs[0],null);save();concRender();return toast('Marca recolocada no Flow');}
  const refs=pb.its.map(x=>x.idx==null?x.lanc.id:x.lanc.id+'#'+x.idx);const tipo=pb.its.every(x=>x.idx==null)?'lanc':'liq';
  t.conc_tipo=tipo;t.conc_ref=concRefCurto(refs);t.conc_em=new Date().toISOString();concRender();if(await concGravar([{id,conc_tipo:tipo,conc_ref:t.conc_ref}]))toast('Conciliação confirmada no banco');}
function concSoltarOrfa(id){const pb=concState.prob&&concState.prob[id];if(!pb||pb.tipo!=='orfa')return;pb.its.forEach(x=>concSoltar(x,false));save();concRender();toast('Lançamento solto: a linha voltou a aceitar sugestão');}
/* chamado quando um lançamento é excluído em Lançamentos: se era o único casado com a linha do banco, a linha volta para pendentes */
function concAoExcluir(l){if(!l)return;const txs=new Set();if(l.conc&&l.conc.tx)txs.add(l.conc.tx);(l.liquidacoes||[]).forEach(q=>{if(q&&q.conc&&q.conc.tx)txs.add(q.conc.tx);});if(!txs.size)return;
  const ix=concIndiceFlow();const livres=[...txs].filter(tx=>!(ix.get(tx)||[]).some(x=>x.lanc.id!==l.id));if(!livres.length)return;
  livres.forEach(tx=>{const t=concTx(tx);if(t){t.conc_tipo=null;t.conc_ref=null;}});
  if((typeof sb!=='undefined'&&sb&&CLOUD&&ORG)||window.__concPreview)concDesgravar(livres);}
function concEditar(lancId){const l=(DB.lancamentos||[]).find(x=>x.id===lancId);if(!l)return toast('Esse lançamento não existe mais');closeModal();
  if(nfKey(l.nfe)&&typeof editNota==='function'&&podeFinNota())editNota(l.id);else editLancamento(l.id);}

/* linha com pendência de conferência (o Flow já tem um lançamento marcado para ela): resolve a conferência antes de lançar ou casar de novo */
function concPreso(id){if(concState.prob&&concState.prob[id]){toast('Resolva antes a conferência desta linha (filtro A conferir)',5000);return true;}return false;}

/* ----- Outra / Escolher: buscar no Flow, marcar um ou vários, ou criar ----- */
function concEscolher(id){const t=concTx(id);if(!t||t.conc_tipo||concPreso(id))return;concState._escId=id;concState._escSel={};concState._escQ='';window._concOps=concEscolherOps(t,'');const v=+t.valor;
  modal(`<div class="modal-head"><h3>Casar com um lançamento do Flow</h3><button class="x" onclick="closeModal()">${icoX}</button></div><div class="modal-body">
    <div style="font-size:13px;margin-bottom:8px"><b>${esc(t.descricao||'')}</b>${t.complemento?' · '+esc(t.complemento):''} · ${fmtDataBR(t.data)} · <b style="color:${v>=0?'var(--green)':'var(--red)'}">${fmtBRL(Math.abs(v))}</b></div>
    <input class="input" id="conc_esc_q" placeholder="Buscar por nome, fornecedor, nota ou valor" oninput="concEscolherFiltra(this.value)" style="margin-bottom:8px">
    <div id="conc_ops" style="max-height:46vh;overflow:auto;border:1px solid var(--line);border-radius:12px">${concEscolherRows(window._concOps,'',id)}</div>
    <div class="conc-soma" id="conc_soma" style="margin-top:10px">${concEscolherSoma()}</div>
    <div class="gp-mini" style="margin-top:8px">Sem busca, aparecem os itens do Flow de mesmo sentido até 45 dias de distância: primeiro os de mesmo valor, depois os que têm o nome informado pelo banco, depois o valor mais próximo; com busca, o Flow procura em todas as datas. Marque as caixas quando um pagamento do banco quita vários lançamentos. Não é receita nem despesa? <a href="#" onclick="closeModal();concTransf('${id}');return false">Marcar como transferência</a> ou <a href="#" onclick="closeModal();concIgnorar('${id}');return false">ignorar a linha</a>.</div>
  </div><div class="modal-foot"><button class="btn btn-ghost" onclick="closeModal()">Cancelar</button><button class="btn btn-ghost" id="conc_criar" onclick="closeModal();concLancar('${id}')">＋ Criar lançamento</button><button class="btn btn-primary" id="conc_varios" onclick="concEscolherVarios()" disabled>Conciliar marcados</button></div>`,true);}
function concEscolherOps(t,q){const v=+t.valor;const n=lmNorm(q);
  const txt=c=>{const l=c.lanc||(c.itens&&c.itens[0]&&c.itens[0].lanc)||{};return lmNorm([c.nome,c.cat,l.fornecedor,l.nfe,fmtBRL(Math.abs(c.valor)),String(Math.abs(c.valor))].join(' '));};
  return (concState.cands||[]).filter(c=>Math.sign(c.valor)===Math.sign(v)&&concCandLivre(c)&&(n?txt(c).includes(n):concDias(c.data,t.data)<=45))
    .map(c=>({c,dv:Math.abs(concAbs(c.valor)-concAbs(v)),dif:concAbs(c.valor)-concAbs(v),dd:concDias(c.data,t.data),nome:concNomeBate(t,c)}))
    .sort((a,b)=>(a.dv<0.011?0:1)-(b.dv<0.011?0:1)||(a.nome==='sim'?0:1)-(b.nome==='sim'?0:1)||a.dv-b.dv||a.dd-b.dd).slice(0,n?80:40);}   // mesmo valor primeiro; depois quem tem o nome do banco; depois o valor mais perto
function concEscolherRows(ops,q,txId){const sel=concState._escSel||{};
  return ops.length?ops.map((o,i)=>`<div class="conc-op"><input type="checkbox" aria-label="Marcar" ${sel[o.c.ref]?'checked':''} onchange="concEscolherSel(${i},this.checked)"><div style="min-width:0"><div style="font-weight:600">${esc(o.c.nome)}</div><div class="gp-mini">${concDetalhe(o.c)}</div><div class="gp-mini conc-dif">${o.dv<0.011?'mesmo valor':'<b style="color:var(--amber)">diferença de '+fmtBRL(o.dv)+(o.dif>0?' a mais':' a menos')+' que o banco</b>'} · ${concDistTxt(o.dd)}${o.nome==='sim'?' · nome confere com o banco':''}</div></div><div style="display:flex;flex-direction:column;align-items:flex-end;gap:6px"><div class="num" style="font-weight:600;white-space:nowrap;color:${o.dv<0.011?'var(--green)':'var(--amber)'}">${fmtBRL(Math.abs(o.c.valor))}</div><div style="display:flex;gap:6px"><button class="btn btn-ghost btn-sm" onclick="concEditar('${concFolhas(o.c)[0].lanc.id}')">Editar</button><button class="btn btn-primary btn-sm" onclick="concEscolherUm(${i})">Casar</button></div></div></div>`).join('')
    :'<div style="padding:14px;color:var(--soft);font-size:13px">Nada parecido. Use <b>Criar lançamento</b>, abaixo, para lançar a partir da linha do banco.</div>';}
function concEscolherFiltra(q){const t=concTx(concState._escId);if(!t)return;concState._escQ=q;window._concOps=concEscolherOps(t,q);const el=$('#conc_ops');if(el)el.innerHTML=concEscolherRows(window._concOps,q,t.id);}
function concEscolherUm(i){const o=(window._concOps||[])[i];const id=concState._escId;if(!o)return;closeModal();concAceitar(id,o.c);}
/* marcados ficam guardados pela referência, para a busca não perder o que já foi marcado */
function concEscolherSel(i,on){const o=(window._concOps||[])[i];if(!o)return;concState._escSel=concState._escSel||{};if(on)concState._escSel[o.c.ref]=o.c;else delete concState._escSel[o.c.ref];const el=$('#conc_soma');if(el)el.innerHTML=concEscolherSoma();}
function concEscolherFolhas(){const vistos=new Set();const fs=[];Object.values(concState._escSel||{}).forEach(c=>concFolhas(c).forEach(x=>{if(!vistos.has(x.ref)){vistos.add(x.ref);fs.push(x);}}));return fs;}
function concEscolherSoma(){const t=concTx(concState._escId);if(!t)return '';const fs=concEscolherFolhas();const soma=+fs.reduce((a,x)=>a+concAbs(x.valor),0).toFixed(2);const dif=+(concAbs(t.valor)-soma).toFixed(2);
  const b=$('#conc_varios');if(b){b.disabled=!fs.length;b.textContent=fs.length?'Conciliar '+fs.length+' marcado'+(fs.length>1?'s':''):'Conciliar marcados';}
  return `<div><span>No banco</span><b class="num">${fmtBRL(concAbs(t.valor))}</b></div><div><span>Marcado${fs.length?' ('+fs.length+')':''}</span><b class="num">${fmtBRL(soma)}</b></div><div><span>Diferença</span><b class="num" style="color:${!fs.length?'var(--soft)':Math.abs(dif)<0.011?'var(--green)':'var(--amber)'}">${fs.length?(Math.abs(dif)<0.011?'fechou':fmtBRL(Math.abs(dif))+(dif>0?' faltando':' sobrando')):'marque as caixas'}</b></div>`;}
function concEscolherVarios(){const t=concTx(concState._escId);const fs=concEscolherFolhas();if(!t||!fs.length)return;const s=+t.valor>0?1:-1;
  const c=fs.length===1?fs[0]:{tipo:'grupo',multi:true,itens:fs,ref:fs.map(x=>x.ref).join(','),data:fs[0].data,valor:s*+fs.reduce((a,x)=>a+concAbs(x.valor),0).toFixed(2),nome:fs.length+' lançamentos ('+fs.slice(0,2).map(x=>x.nome).join(', ')+(fs.length>2?'…':'')+')',cat:'',rec:s>0};
  closeModal();concAceitar(t.id,c);}

/* ----- Lançar a partir do extrato ----- */
function concLancar(id){const t=concTx(id);if(!t||t.conc_tipo||concPreso(id))return;const v=+t.valor;const p=concLancPadrao(t);const rec=p.rec;const subs=ordPt(((DB.categorias||{})[p.grupo]||{subs:[]}).subs);const kn=concRegraChaveNome(t);
  window._concLanc=id;
  modal(`<div class="modal-head"><h3>Lançar a partir do extrato</h3><button class="x" onclick="closeModal()">${icoX}</button></div><div class="modal-body">
    <div class="gp-mini" style="margin-bottom:10px">Linha do banco: <b>${esc(t.descricao||'')}</b>${t.complemento?' · '+esc(t.complemento):''} · ${fmtDataBR(t.data)} · ${fmtBRL(Math.abs(v))}</div>
    <div class="grid-2"><div class="field"><label>Data no DRE (competência)</label><input type="date" class="input" id="cl_data" value="${t.data}"></div><div class="field"><label>Valor</label><div class="money-wrap"><span class="money-pre">R$</span><input class="input money-inp" id="cl_valor" inputmode="numeric" value="${fmtMoneyInput(Math.abs(v))}" oninput="moneyMask(this)"></div></div></div>
    <div class="grid-2"><div class="field"><label>Grupo</label><select class="input" id="cl_grupo" onchange="concLancSubs()">${p.grupos.map(g=>`<option ${g===p.grupo?'selected':''}>${esc(g)}</option>`).join('')}</select></div><div class="field"><label>Subcategoria</label><select class="input" id="cl_sub">${subs.map(s=>`<option ${s===p.sub?'selected':''}>${esc(s)}</option>`).join('')}</select></div></div>
    <div class="field"><label>Descrição</label><input class="input" id="cl_desc" value="${esc(p.descricao)}"></div>
    <div class="grid-2"><div class="field"><label>${rec?'Cliente / origem':'Fornecedor'}</label><input class="input" id="cl_forn" value="${esc(p.fornecedor)}" list="cl_forn_lista"><datalist id="cl_forn_lista">${((DB.fin&&DB.fin.fornecedores)||[]).map(f=>`<option value="${esc(f.nome)}">`).join('')}</datalist></div><div class="field"><label>Forma</label>${formaSelect(p.forma,'',rec?'receber':'pagar').replace('<select ','<select id="cl_forma" ')}</div></div>
    <label style="display:flex;gap:8px;align-items:center;font-size:12.5px;cursor:pointer"><input type="checkbox" id="cl_aprender" checked style="width:15px;height:15px"> Lembrar essa categoria para "${esc(kn?kn.replace(' | ',' · '):concRegraChave(t.descricao))}"</label>
    <div class="gp-mini" style="margin-top:8px">O ${rec?'recebimento':'pagamento'} entra no caixa em ${fmtDataBR(t.data)}, a data do banco. Mude a data acima só se a despesa ou receita for de outro período.</div>
  </div><div class="modal-foot"><button class="btn btn-ghost" onclick="closeModal()">Cancelar</button><button class="btn btn-primary" onclick="concLancarSalvar()">Lançar e conciliar</button></div>`,true);}
function concLancSubs(){const g=$('#cl_grupo').value;const subs=ordPt(((DB.categorias||{})[g]||{subs:[]}).subs);$('#cl_sub').innerHTML=subs.map(s=>`<option>${esc(s)}</option>`).join('');}
/* monta o lançamento novo já conciliado. Competência diferente da data do banco vira parcela paga na data do banco (DRE num mês, caixa no outro). */
function concNovoLanc(t,o){const valor=+(+o.valor).toFixed(2);const novo={id:uid(),data:o.data||t.data,grupo:o.grupo,sub:subDoGrupo(o.grupo,o.sub),descricao:(o.descricao||'').trim(),fornecedor:(o.fornecedor||'').trim(),valor,forma:o.forma||'',fromBanco:t.id};
  if(novo.data!==t.data){novo.liquidacoes=[{data:t.data,valor,pago:true,pagoEm:t.data,conc:{tx:t.id,data:t.data}}];return {novo,conc_tipo:'liq',conc_ref:novo.id+'#0'};}
  novo.conc={tx:t.id,data:t.data};return {novo,conc_tipo:'lanc',conc_ref:novo.id};}
function concAprender(t,novo){DB.fin.concRegras=DB.fin.concRegras||{};DB.fin.concRegras[concRegraChaveNome(t)||concRegraChave(t.descricao)]={grupo:novo.grupo,sub:novo.sub,forma:novo.forma,fornecedor:novo.fornecedor,descricao:novo.descricao};}
async function concLancarSalvar(){const id=window._concLanc;const t=concTx(id);if(!t||t.conc_tipo)return closeModal();if(!$('#cl_valor'))return;const valor=moneyVal('cl_valor');if(!(valor>0))return toast('Informe o valor');
  const r=concNovoLanc(t,{data:$('#cl_data').value,valor,grupo:$('#cl_grupo').value,sub:$('#cl_sub').value,descricao:$('#cl_desc').value,fornecedor:$('#cl_forn').value,forma:$('#cl_forma').value});
  DB.lancamentos=DB.lancamentos||[];DB.lancamentos.push(r.novo);if($('#cl_aprender').checked)concAprender(t,r.novo);
  window._concLanc=null;t.conc_tipo=r.conc_tipo;t.conc_ref=r.conc_ref;t.conc_em=new Date().toISOString();delete concState.sel[id];save();closeModal();concRender();
  if(await concGravar([{id,conc_tipo:r.conc_tipo,conc_ref:r.conc_ref}]))toast('Lançado no DRE e conciliado');}

/* ----- Transferência entre contas próprias: não vira receita nem despesa ----- */
function concTransfOps(t){return ((concState.dados&&concState.dados.transacoes)||[]).filter(o=>o.id!==t.id&&o.conexao_id!==t.conexao_id&&Math.sign(+o.valor)===-Math.sign(+t.valor)&&concIgual(o.valor,t.valor)&&concDias(o.data,t.data)<=7&&(!o.conc_tipo||(concEhTransf(o)&&!concTransfInfo(o).par))).sort((a,b)=>concDias(a.data,t.data)-concDias(b.data,t.data));}
function concTransf(id){const t=concTx(id);if(!t||t.conc_tipo||concPreso(id))return;const v=+t.valor;const ops=concTransfOps(t);const outras=((concState.dados&&concState.dados.conexoes)||[]).filter(c=>c.id!==t.conexao_id);window._concTransf=id;
  modal(`<div class="modal-head"><h3>Transferência entre contas</h3><button class="x" onclick="closeModal()">${icoX}</button></div><div class="modal-body">
    <div style="font-size:13px;margin-bottom:10px"><b>${esc(t.descricao||'')}</b> · ${fmtDataBR(t.data)} · ${concValorHTML(v)}${concContaNome(t.conexao_id)?' · '+esc(concContaNome(t.conexao_id)):''}</div>
    <div class="field"><label>${v<0?'Para onde foi o dinheiro':'De onde veio o dinheiro'}</label><select class="input" id="ct_destino">
      ${ops.map(o=>`<option value="par:${o.id}">${+o.valor>=0?'Entrada':'Saída'} de ${fmtBRL(Math.abs(+o.valor))} em ${fmtDataBR(o.data)} · ${esc(concContaNome(o.conexao_id))}</option>`).join('')}
      ${outras.map(c=>`<option value="conta:${c.id}">${esc(concContaNome(c.id))} · a outra ponta ainda não apareceu no extrato</option>`).join('')}
      <option value="fora">Conta que não está no Flow, aplicação ou resgate</option></select></div>
    <div class="gp-mini">Transferência entre contas suas só muda o dinheiro de lugar: a linha sai das pendentes e <b>não entra no DRE</b>. ${ops.length?'O Flow achou a outra ponta no extrato da outra conta: as duas ficam casadas uma com a outra.':'Quando o extrato da outra conta trouxer a outra ponta, o Flow oferece o casamento.'}</div>
  </div><div class="modal-foot"><button class="btn btn-ghost" onclick="closeModal()">Cancelar</button><button class="btn btn-primary" id="ct_ok" onclick="concTransfSalvar()">Marcar como transferência</button></div>`);}
function concTransfSalvar(){const id=window._concTransf;const sel=$('#ct_destino');if(!id||!sel)return closeModal();window._concTransf=null;return concTransfAplicar(id,sel.value||'fora');}
async function concTransfAplicar(id,val){const t=concTx(id);if(!t||t.conc_tipo)return closeModal();const itens=[];
  if(val.indexOf('par:')===0){const p=concTx(val.slice(4));if(!p||(p.conc_tipo&&!(concEhTransf(p)&&!concTransfInfo(p).par))){closeModal();concRender();return toast('A outra ponta já foi usada. Abra de novo.');}
    t.conc_tipo='ignorado';t.conc_ref='transf:'+p.conexao_id+':'+p.id;p.conc_tipo='ignorado';p.conc_ref='transf:'+t.conexao_id+':'+t.id;delete concState.sel[p.id];
    itens.push({id:t.id,conc_tipo:'ignorado',conc_ref:t.conc_ref},{id:p.id,conc_tipo:'ignorado',conc_ref:p.conc_ref});}
  else{t.conc_tipo='ignorado';t.conc_ref='transf:'+(val.indexOf('conta:')===0?val.slice(6):'fora')+':';itens.push({id:t.id,conc_tipo:'ignorado',conc_ref:t.conc_ref});}
  delete concState.sel[id];closeModal();concRender();if(await concGravar(itens))toast(itens.length>1?'Transferência casada nas duas contas':'Marcada como transferência');}

/* ----- lote: marcar várias linhas e conciliar/lançar de uma vez (uma gravação só) ----- */
function concSel(id,on){if(on)concState.sel[id]=true;else delete concState.sel[id];const r=document.querySelector('.conc-row[data-tx="'+id+'"]');if(r)r.classList.toggle('sel',!!on);
  const tod=$('#conc_todas');if(tod)tod.checked=(concState.visiveis||[]).filter(i=>{const t=concTx(i);return t&&!t.conc_tipo&&!concState.prob[i];}).every(i=>concState.sel[i]);concLoteBarra();}
function concSelTodas(on){(concState.visiveis||[]).forEach(id=>{const t=concTx(id);if(!t||t.conc_tipo||concState.prob[id])return;if(on)concState.sel[id]=true;else delete concState.sel[id];});concRender();}
function concSelLimpar(){concState.sel={};concRender();}
function concLoteBarra(){const el=$('#conc_lote');if(!el)return;const ids=Object.keys(concState.sel);
  if(!ids.length){el.innerHTML=concState.lote?`<div class="conc-lote" style="position:static"><span>Último lote: <b>${concState.lote.ids.length} linha(s)</b> conciliadas de uma vez.</span><span style="flex:1"></span><button class="btn btn-ghost btn-sm" id="conc_lote_desfazer" onclick="concLoteDesfazer()">Desfazer o lote</button></div>`:'';return;}
  let ent=0,sai=0;ids.forEach(id=>{const t=concTx(id);if(!t)return;if(+t.valor>0)ent+=+t.valor;else sai+=-t.valor;});
  el.innerHTML=`<div class="conc-lote"><span><b>${ids.length}</b> ${ids.length>1?'linhas marcadas':'linha marcada'}${ent?' · entradas <b class="num">'+fmtBRL(ent)+'</b>':''}${sai?' · saídas <b class="num">'+fmtBRL(sai)+'</b>':''}</span><span style="flex:1"></span><button class="btn btn-primary btn-sm" id="conc_lote_ok" onclick="concLote()">Conciliar e lançar</button><button class="btn btn-ghost btn-sm" onclick="concLoteIgnorar()">Ignorar</button><button class="btn btn-ghost btn-sm" onclick="concSelLimpar()">Limpar</button></div>`;}
/* plano do lote: sugestão do Flow vira conciliação; linha sem correspondência é lançada só quando a categoria é conhecida; o resto fica de fora */
function concLotePlano(){const pl={conc:[],atencao:[],lancar:[],fora:[]};const usadas=new Set();
  Object.keys(concState.sel).forEach(id=>{const t=concTx(id);if(!t||t.conc_tipo||concState.prob[id])return;
    if(concState.pares[id])return pl.fora.push({t,motivo:'parece transferência entre contas'});
    const s=concState.sug[id];
    if(s){if(!concCandLivre(s.c)||concFolhas(s.c).some(x=>usadas.has(x.ref)))return pl.fora.push({t,motivo:'a sugestão já foi usada'});concFolhas(s.c).forEach(x=>usadas.add(x.ref));return (s.n>1||s.nome==='nao'?pl.atencao:pl.conc).push({t,s});}
    const p=concLancPadrao(t);if(p.certo)pl.lancar.push({t,p});else pl.fora.push({t,motivo:'sem categoria conhecida'});});
  return pl;}
function concLote(){const pl=concLotePlano();window._concLote=pl;const soma=a=>a.reduce((s,x)=>s+concAbs(x.t.valor),0);
  if(!pl.conc.length&&!pl.atencao.length&&!pl.lancar.length&&!pl.fora.length)return toast('Marque as linhas pendentes que quer conciliar');
  const cats=new Map();pl.lancar.forEach(x=>{const k=x.p.grupo+' › '+x.p.sub;const c=cats.get(k)||{n:0,v:0};c.n++;c.v+=concAbs(x.t.valor);cats.set(k,c);});
  const lin=(t,extra)=>`<div class="conc-lote-lin"><span>${fmtDataBR(t.data)} · ${esc(t.descricao||'')}${t.complemento?' · '+esc(t.complemento):''}${extra?' · <i>'+extra+'</i>':''}</span><b class="num">${fmtBRL(concAbs(t.valor))}</b></div>`;
  const lista=(a,f)=>a.slice(0,8).map(f).join('')+(a.length>8?`<div class="gp-mini" style="padding:4px 0">e mais ${a.length-8}</div>`:'');
  modal(`<div class="modal-head"><h3>Conciliar e lançar em lote</h3><button class="x" onclick="closeModal()">${icoX}</button></div><div class="modal-body" id="conc_lote_resumo">
    ${pl.conc.length?`<div class="conc-lote-bloco"><b>Conciliar com a sugestão do Flow: ${pl.conc.length} linha(s) · ${fmtBRL(soma(pl.conc))}</b><div class="gp-mini">Mesmo valor, uma opção só. Parcelas em aberto são dadas como pagas na data do banco.</div></div>`:''}
    ${pl.atencao.length?`<div class="conc-lote-bloco"><label style="display:flex;gap:8px;align-items:flex-start;cursor:pointer"><input type="checkbox" id="conc_lote_at" style="width:16px;height:16px;margin-top:2px"><span><b>Incluir também ${pl.atencao.length} sugestão(ões) que pedem conferência · ${fmtBRL(soma(pl.atencao))}</b><div class="gp-mini">Têm mais de uma opção com o mesmo valor, ou o nome no banco é diferente do fornecedor. Sem marcar, ficam pendentes.</div></span></label>${lista(pl.atencao,x=>lin(x.t,esc(x.s.c.nome)+(x.s.nome==='nao'?', nome diferente':', '+x.s.n+' opções')))}</div>`:''}
    ${pl.lancar.length?`<div class="conc-lote-bloco"><b>Lançar no DRE e conciliar: ${pl.lancar.length} linha(s) · ${fmtBRL(soma(pl.lancar))}</b><div class="gp-mini">Um lançamento por linha, na categoria que o Flow já aprendeu.</div>${[...cats].map(([k,c])=>`<div class="conc-lote-lin"><span>${c.n} × ${esc(k)}</span><b class="num">${fmtBRL(c.v)}</b></div>`).join('')}</div>`:''}
    ${pl.fora.length?`<div class="conc-lote-bloco"><b style="color:var(--amber)">Ficam de fora: ${pl.fora.length} linha(s)</b><div class="gp-mini">Continuam pendentes. Lance uma vez pela linha para o Flow aprender a categoria.</div>${lista(pl.fora,x=>lin(x.t,x.motivo))}</div>`:''}
  </div><div class="modal-foot"><button class="btn btn-ghost" onclick="closeModal()">Cancelar</button><button class="btn btn-primary" id="conc_lote_confirma" onclick="concLoteAplicar(!!($('#conc_lote_at')||{}).checked)" ${pl.conc.length||pl.atencao.length||pl.lancar.length?'':'disabled'}>Confirmar</button></div>`,true);}
async function concLoteAplicar(comAtencao){const pl=window._concLote;if(!pl)return;window._concLote=null;const conc=pl.conc.concat(comAtencao?pl.atencao:[]);const itens=[];const agora=new Date().toISOString();const loteId=uid();
  conc.forEach(({t,s})=>{if(t.conc_tipo||!concCandLivre(s.c))return;const it=concAplicarLocal(t,s.c,null);t.conc_tipo=it.conc_tipo;t.conc_ref=it.conc_ref;t.conc_em=agora;itens.push({id:t.id,...it});});
  DB.lancamentos=DB.lancamentos||[];
  pl.lancar.forEach(({t,p})=>{if(t.conc_tipo)return;const r=concNovoLanc(t,{data:t.data,valor:concAbs(t.valor),grupo:p.grupo,sub:p.sub,descricao:p.descricao,fornecedor:p.fornecedor,forma:p.forma});r.novo.fromLote=loteId;DB.lancamentos.push(r.novo);t.conc_tipo=r.conc_tipo;t.conc_ref=r.conc_ref;t.conc_em=agora;itens.push({id:t.id,conc_tipo:r.conc_tipo,conc_ref:r.conc_ref});});
  closeModal();if(!itens.length){concRender();return toast('Nada para conciliar: marque a caixa das sugestões que pedem conferência ou lance pela linha');}
  concState.sel={};concState.lote={id:loteId,ids:itens.map(i=>i.id)};save();concRender();   // uma gravação só para o lote inteiro
  if(await concGravar(itens))toast(itens.length+' linha(s) conciliadas de uma vez',5000);}
async function concLoteIgnorar(){const ids=Object.keys(concState.sel).filter(id=>{const t=concTx(id);return t&&!t.conc_tipo;});if(!ids.length)return;
  uxConfirma({titulo:'Ignorar '+ids.length+' linha(s)?',texto:'Elas saem das pendentes e não entram no DRE. Dá para desfazer uma a uma em Ignoradas.',sim:'Ignorar'},async()=>{ids.forEach(id=>{const t=concTx(id);t.conc_tipo='ignorado';t.conc_ref='';});concState.sel={};concRender();await concGravar(ids.map(id=>({id,conc_tipo:'ignorado',conc_ref:''})));});}
/* desfaz o último lote inteiro: o que foi lançado por ele sai do DRE, o que ele pagou volta a ficar em aberto */
async function concLoteDesfazer(){const L=concState.lote;if(!L)return;
  uxConfirma({titulo:'Desfazer o lote?',texto:'As '+L.ids.length+' linha(s) voltam para pendentes. Os lançamentos criados pelo lote saem do DRE e as parcelas que ele pagou voltam a ficar em aberto.',sim:'Desfazer o lote',perigo:true},async()=>{const ids=[];
    L.ids.forEach(id=>{const t=concTx(id);if(!t||!t.conc_tipo||t.conc_tipo==='ignorado')return;concDesfazerLocal(t,{excluir:true});ids.push(id);});concState.lote=null;save();concRender();if(ids.length&&await concDesgravar(ids))toast(ids.length+' linha(s) voltaram para pendentes');});}
