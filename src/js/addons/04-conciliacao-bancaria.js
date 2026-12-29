/* ===== Conciliação bancária (Financeiro › Conciliação): linhas do banco × lançamentos e parcelas do Flow =====
   LADO DO BANCO (linha t, tabela banco_transacoes, lida e gravada pela Edge Function banco-sync):
     conc_tipo = null (pendente) · 'lanc' · 'liq' · 'ignorado'; conc_ref = referências do Flow ("id" ou "id#parcela", separadas por vírgula).
     O servidor corta conc_ref em 120 caracteres, então conc_ref é só uma pista: quem manda no vínculo é a marca no lançamento.
     Transferência entre contas próprias usa o que o servidor já aceita: 'ignorado' com conc_ref "transf:<conta>:<linha par>".
   LADO DO FLOW: l.conc={tx,data} (lançamento à vista) ou l.liquidacoes[i].conc={tx,data,pg,aj} (parcela).
     pg:1 = foi a conciliação que deu a parcela como paga (Desfazer reabre e apaga a baixa).
     aj   = ajuste de diferença feito ao conciliar: {campo:'juros'|'multa'|'desconto',valor} na parcela ou {campo:'valor',de} no lançamento à vista.
   VÁRIAS LINHAS DO BANCO PARA UMA VENDA: o PDV lança um total por dia e forma de pagamento, e o banco credita esse total em
     várias linhas (cada PIX, cada bandeira). A receita à vista guarda l.concPartes=[{tx,data,valor}] (valor = o que a linha creditou).
     Enquanto a soma das partes não alcança o que a venda vale no banco, ela segue aparecendo para casar, pelo que resta.
     l.concFim=true = a pessoa fechou a venda com diferença (taxa, dinheiro que não passa pelo banco). No banco, cada linha fica
     'lanc' com conc_ref = id da venda (o servidor aceita várias linhas com a mesma referência). Só receita à vista: parcela em
     aberto recebe baixa, e baixa em partes não existe. Um lançamento tem l.conc (uma linha, inteiro) OU l.concPartes, nunca os dois. */
const CONC_PAG=120;           // linhas desenhadas por vez (o extrato de um mês passa de 1.500 linhas)
const CONC_TETO=5000;         // o servidor devolve no máximo 5.000 linhas por consulta
const CONC_REF_MAX=120;       // tamanho que o servidor guarda em conc_ref
const CONC_JANELA=3;          // dias de distância aceitos numa sugestão de mesmo valor
const CONC_JANELA_NOME=15;    // quando, além do valor, o nome no banco bate com o fornecedor
const CONC_VALIDADE=60000;   // ms: depois disso, voltar à aba relê o banco (outra pessoa pode ter conciliado)
let concState={de:diasSoma(hojeISO(),-30),ate:hojeISO(),conta:'',dados:null,busca:'',filtro:'pend',sentido:'',sel:{},lim:CONC_PAG,seq:0,lote:null,org:'',em:0};   // sentido: '' todos · 'rec' só entradas · 'pag' só saídas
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
function concFolhaLivre(x){if(x.tipo==='liq'){const q=x.lanc.liquidacoes&&x.lanc.liquidacoes[x.idx];return !!q&&!q.conc;}
  if(x.lanc.conc)return false;if(!concPartesDe(x.lanc).length)return true;return !!x.parcial&&concAberta(x.lanc);}   // venda casada em parte: só entra de novo pelo que resta
/* ----- partes: várias linhas do banco para uma venda ----- */
function concPartesDe(l){return l&&Array.isArray(l.concPartes)?l.concPartes.filter(p=>p&&p.tx&&+p.valor>0):[];}
function concPartesSoma(l){return +concPartesDe(l).reduce((s,p)=>s+(+p.valor||0),0).toFixed(2);}
/* quem pode receber em partes: receita à vista, sem parcela, que passa pelo caixa e ainda não foi conciliada inteira com uma linha */
function concParteCabe(l){return !!l&&!l.conc&&grupoTipo(l.grupo)==='receita'&&!(Array.isArray(l.liquidacoes)&&l.liquidacoes.length)&&!l.autoTaxa&&!l.pagtoPendente&&!foraDoCaixa(l);}
function concEsperado(l){const qs=liqDe(l);return qs.length?+qs.reduce((s,q)=>s+concAbs(q.valor),0).toFixed(2):concAbs(l.valor);}   // o que a venda vale no banco (líquido da taxa do meio de recebimento); se virou parcelada depois, a soma das parcelas
function concRestante(l){return +(concEsperado(l)-concPartesSoma(l)).toFixed(2);}
function concAberta(l){return concPartesDe(l).length>0&&!l.concFim&&concRestante(l)>0.011;}
function concEhPdv(l){return !!l&&CONC_PDV_MARCAS.some(k=>l[k]);}
function concCandLivre(c){return concFolhas(c).every(concFolhaLivre);}
/* o que a folha vale no banco: parcela = o que é cobrado; à vista = o que de fato pinga (receita em meio com taxa entra líquida) */
function concFolhaValor(l,idx){const s=grupoTipo(l.grupo)==='receita'?1:-1;if(idx!=null)return s*liqCobr(l.liquidacoes[idx]);const q=liqDe(l)[0];return s*(q?+q.valor||0:+l.valor||0);}
/* a tela guarda referências aos lançamentos; quando a nuvem traz novidade o DB é trocado inteiro e essas referências ficam velhas.
   Toda ação que grava resolve de novo, pelo id, no DB de agora. Devolve null se algo sumiu. */
function concFolhaViva(x){const l=(DB.lancamentos||[]).find(y=>y.id===x.lanc.id);if(!l)return null;
  if(x.tipo==='liq'){const q=l.liquidacoes&&l.liquidacoes[x.idx];if(!q)return null;return Object.assign({},x,{lanc:l,pago:!!q.pago,valor:concFolhaValor(l,x.idx)});}
  const pt=concPartesDe(l).length>0;return Object.assign({},x,{lanc:l,parcial:pt,valor:pt?concRestante(l):concFolhaValor(l,null)});}
function concCandVivo(c){const fs=concFolhas(c).map(concFolhaViva);if(fs.some(f=>!f))return null;if(c.tipo!=='grupo')return fs[0];
  return Object.assign({},c,{itens:fs,valor:+fs.reduce((a,x)=>a+x.valor,0).toFixed(2)});}
/* dar baixa é de quem tem a permissão "definir pagamentos": conciliar parcela em aberto dá baixa */
function concPodePagar(c){return concFolhas(c).every(x=>x.tipo!=='liq'||x.pago)||typeof podeFinPagto!=='function'||podeFinPagto();}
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
  (DB.lancamentos||[]).forEach(l=>{if(!l||l.autoTaxa||l.pagtoPendente||foraDoCaixa(l)||l.conc)return;
    if(concPartesDe(l).length&&Array.isArray(l.liquidacoes)&&l.liquidacoes.length)return;   // casada em parte e depois parcelada: as parcelas não viram candidato (o dinheiro já está ligado às linhas do banco)   // permuta, bonificação e troca não passam pelo banco; lançamento já conciliado inteiro não volta, mesmo que ganhe parcela depois
    const rec=grupoTipo(l.grupo)==='receita';const s=rec?1:-1;const cat=(l.grupo||'')+(l.sub?' · '+l.sub:'');
    if(Array.isArray(l.liquidacoes)&&l.liquidacoes.length){l.liquidacoes.forEach((x,idx)=>{if(!x||!x.data||x.conc)return;const quando=x.pago?(((baixaDe(l.id,idx)||{}).data)||x.pagoEm||x.data):x.data;   // parcela paga: o banco debitou no dia da baixa, não no vencimento
      out.push({tipo:'liq',ref:l.id+'#'+idx,data:quando,venc:x.data,valor:s*liqCobr(x),nome:(l.descricao||l.fornecedor||cat)+((l.liquidacoes.length>1)?' · '+(idx+1)+'/'+l.liquidacoes.length:''),cat,pago:!!x.pago,lanc:l,idx,rec});});}
    else{const q=liqDe(l)[0]||{};const pt=concPartesDe(l);
      if(pt.length){if(!concParteCabe(l)||!concAberta(l))return;const r=concRestante(l);   // venda casada em parte: volta a aparecer só pelo que resta
        out.push({tipo:'lanc',ref:l.id,data:q.data||l.data,valor:r,total:concEsperado(l),nPartes:pt.length,parcial:true,nome:(l.descricao||l.fornecedor||cat)+' · o que resta de '+fmtBRL(concEsperado(l)),cat,pago:true,lanc:l,rec:true});return;}
      out.push({tipo:'lanc',ref:l.id,data:q.data||l.data,valor:s*(q.valor!=null?+q.valor||0:+l.valor||0),nome:l.descricao||l.fornecedor||cat,cat,pago:true,lanc:l,rec});}});
  // vendas por meio de recebimento: o banco credita o total do dia (ou da semana) por bandeira
  const grp=new Map();out.filter(c=>c.tipo==='liq'&&c.rec).forEach(c=>{const mr=meioDoLanc(c.lanc);if(!mr||meioRegra(mr)==='prazo')return;const k='rec|'+mr.id+'|'+c.venc;let g=grp.get(k);if(!g){g={tipo:'grupo',ref:'',data:c.data,venc:c.venc,valor:0,nome:'Vendas '+mr.nome+' · '+fmtDataBR(c.venc),cat:'Receita',itens:[],rec:true};grp.set(k,g);}g.valor=+(g.valor+c.valor).toFixed(2);g.itens.push(c);});
  grp.forEach(g=>{if(g.itens.length>1){g.ref=g.itens.map(x=>x.ref).join(',');out.push(g);}});
  // parcelas dos itens de uma mesma nota: o banco debita um boleto só (NF + fornecedor + vencimento + nº da parcela)
  const gn=new Map();out.filter(c=>c.tipo==='liq'&&!c.rec&&nfKey(c.lanc.nfe)).forEach(c=>{const l=c.lanc;const k='nf|'+nfKey(l.nfe)+'|'+(l.fornecedor||'').trim().toLowerCase()+'|'+c.venc+'|'+c.idx+'|'+c.data;let g=gn.get(k);if(!g){g={tipo:'grupo',ref:'',data:c.data,venc:c.venc,valor:0,nome:liqNome(l)+((l.liquidacoes||[]).length>1?' · '+(c.idx+1)+'/'+l.liquidacoes.length:''),cat:c.cat,itens:[],rec:false,pago:true};gn.set(k,g);}g.valor=+(g.valor+c.valor).toFixed(2);g.pago=g.pago&&c.pago;g.itens.push(c);});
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
   Vale para duas linhas pendentes e para uma pendente com uma transferência já marcada que ainda não tem par.
   Linha que tem lançamento do Flow com o mesmo valor (sugestão) é pagamento, não transferência: fica de fora. */
function concParesTransf(txs,sug){sug=sug||{};const livres=txs.filter(t=>(!t.conc_tipo&&!sug[t.id])||(concEhTransf(t)&&!concTransfInfo(t).par));const ix=new Map();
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
/* a subcategoria vale no grupo? grupo sem subcategoria aceita vazio; grupo com subcategorias exige uma delas */
function concSubVale(g,s){const subs=(((DB.categorias||{})[g])||{}).subs||[];return subs.length?subs.includes(s):true;}
function concRegra(desc){const rg=(DB.fin&&DB.fin.concRegras)||{};return rg[concRegraChave(desc)]||null;}
/* categoria, forma e textos para lançar uma linha sem correspondência. certo = dá para lançar em lote sem perguntar.
   origem: 'regra' (aprendida para este favorecido), 'regra-geral' (aprendida só pela descrição), 'palavra' (palpite pelo texto), 'padrao'. */
/* ----- receita com PDV integrado: a venda já entra pelo PDV, então a entrada do banco só pode ser CASADA com ela.
   Lançar a mesma entrada pelo extrato duplicaria a receita. Vale a partir do dia da primeira venda que o PDV trouxe:
   antes disso (ou com a integração marcada para começar depois) o extrato continua podendo lançar receita. ----- */
const CONC_PDV_MARCAS=['fromSuitable','fromTakeat','fromCardapioWeb','fromMpi','fromDeeliv','fromInstadelivery','fromPdvLegal','fromApi'];
function concPdvDesde(){let d='';(DB.lancamentos||[]).forEach(l=>{if(l&&l.data&&CONC_PDV_MARCAS.some(k=>l[k])&&(!d||l.data<d))d=l.data;});return d;}
function concPdvNome(){return String((DB.fin&&DB.fin.pdvNome)||'PDV');}
function concPdvTrava(t,d){if(d===undefined)d=concPdvDesde();return !!d&&!!t&&+t.valor>0&&String(t.data||'')>=d;}
function concPdvAviso(){return 'A receita deste restaurante entra pelo '+concPdvNome()+'. Lançar esta entrada pelo extrato duplicaria a venda: use Escolher para casar com as vendas do dia.';}
function concLancPadrao(t){const v=+t.valor;const rec=v>0;const grupos=ordPt(Object.keys(DB.categorias||{}).filter(g=>(grupoTipo(g)==='receita')===rec));
  const rd=concRegraDe(t);const rg=(rd&&rd.r)||{};const nomeB=concNomeBanco(t);const dsc=lmNorm(t.descricao);
  const pal=[[/\b(tarifa|iof|anuidade|juros|cesta|pacote serv)/,/\b(tarif|banc|financ|juros)/],[/\b(energia|eletric|cemig|cpfl|celesc|enel|light)|\brge\b/,/\benergia/],[/\b(agua|saneamento|corsan|sabesp|copasa)\b/,/\bagua\b/],[/\b(gas|ultragaz|supergas|liquigas)\b/,/\bgas\b/],[/\b(telefon|internet)|\b(vivo|claro|tim|oi)\b/,/\b(telefon|internet)/],[/\b(aluguel|imobili)/,/\baluguel/],[/\b(contab|contador)/,/\bcontab/],[/\b(salario|folha|pagto func)/,/\bsalario/],[/\bfgts\b/,/\bfgts\b/],[/\b(inss|gps|dae)\b/,/\binss\b/],[/\bdas\b|\b(simples|darf|imposto|tribut)/,/\b(simples|darf|imposto)/],[/\bifood\b/,/\bifood\b/],[/\bpix receb/,/\bpix\b/]].concat(rec?[[/\b(cartao|cielo|stone|rede|getnet|pagseguro|mercadopago)\b/,/\bcart/]]:[]);   // cartão só é palpite para o que entra (repasse da maquininha): saída com 'cartão' é compra, não taxa
  const acha=g=>{const subs=((DB.categorias||{})[g]||{subs:[]}).subs||[];for(const [re,rs] of pal){if(re.test(dsc)){const s=subs.find(x=>rs.test(lmNorm(x)));if(s)return s;}}return '';};
  let g0=rg.grupo&&grupos.includes(rg.grupo)?rg.grupo:'';let s0=g0?(rg.sub||''):'';let origem=g0?(rd.exata?'regra':'regra-geral'):'';
  const subOk=!g0||concSubVale(g0,s0);if(!subOk)s0='';   // subcategoria apagada depois (ou vinda de mescla): a regra continua dando o grupo, mas deixa de ser certeza
  if(!g0){for(const g of grupos){const s=acha(g);if(s){g0=g;s0=s;origem='palavra';break;}}}
  if(!g0){g0=rec?(grupos.includes('Receita')?'Receita':grupos[0]):(grupos.includes('Despesas Gerais')?'Despesas Gerais':grupos[0]);origem='padrao';}
  const forma=(origem.indexOf('regra')===0&&rg.forma)||(/pix/i.test(t.descricao)?'PIX':/bolet|tit |titulo|cobranca/i.test(t.descricao)?'Boleto':/cart|visa|master|elo|stone|cielo|rede|getnet|pagseguro/i.test(t.descricao)?'Cartão de Crédito':'Transferência');
  const exata=origem==='regra';
  return {rec,grupos,grupo:g0||'',sub:s0,forma,origem,certo:origem==='regra'&&!!g0&&subOk,   // certeza só do que a pessoa já lançou e mandou lembrar; palavra parecida é palpite
    fornecedor:(exata&&rg.fornecedor)||(!rec?nomeB:''),descricao:(exata&&rg.descricao)||((t.descricao||'')+(nomeB?' · '+nomeB:''))};}

/* ----- marcas no Flow: quem está conciliado com cada linha (não depende de conc_ref) ----- */
function concIndiceFlow(){const m=new Map();const add=(tx,o)=>{if(!tx)return;let a=m.get(tx);if(!a){a=[];m.set(tx,a);}a.push(o);};
  (DB.lancamentos||[]).forEach(l=>{if(l.conc)add(l.conc.tx,{lanc:l,idx:null});concPartesDe(l).forEach(p=>add(p.tx,{lanc:l,idx:null,parte:p}));(l.liquidacoes||[]).forEach((q,i)=>{if(q&&q.conc)add(q.conc.tx,{lanc:l,idx:i});});});return m;}
function concItemNome(x){const l=x.lanc;return (l.descricao||l.fornecedor||l.grupo||'Lançamento')+(x.idx!=null&&l.liquidacoes&&l.liquidacoes.length>1?' · '+(x.idx+1)+'/'+l.liquidacoes.length:'');}
function concRefVivo(r){const l=(DB.lancamentos||[]).find(x=>x.id===r.id);if(!l)return null;if(r.idx==null)return l.conc?null:{lanc:l,idx:null};const q=l.liquidacoes&&l.liquidacoes[r.idx];return q&&!q.conc?{lanc:l,idx:r.idx}:null;}
/* conferência: linha conciliada sem nada marcado no Flow (lançamento excluído ou regravado), parcela conciliada que voltou a ficar
   em aberto, e marca no Flow apontando para linha que o banco não registrou (gravação que falhou no meio) */
function concProbAgora(id){const t=concTx(id);return t?concConferir([t],concIndiceFlow())[id]||null:null;}
function concConferir(txs,ix){const prob={};
  txs.forEach(t=>{const its=ix.get(t.id)||[];
    if(t.conc_tipo==='lanc'||t.conc_tipo==='liq'){if(!its.length){const vivos=concRefs(t).map(concRefVivo).filter(Boolean);prob[t.id]={tipo:vivos.length?'semMarca':'removido',its:vivos};}
      else{const ab=its.filter(x=>x.idx!=null&&!x.lanc.liquidacoes[x.idx].pago);if(ab.length)prob[t.id]={tipo:'reaberta',its:ab};}}   // a baixa foi desfeita em Contas a Pagar depois da conciliação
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
  const org=(ORG&&ORG.id)||'';if(concState.org!==org)Object.assign(concState,{org,dados:null,sel:{},lote:null,conta:'',lim:CONC_PAG,em:0});   // trocou de restaurante (consultor, grupo de unidades): o extrato do outro não serve
  setTimeout(()=>{if(concState.dados)concRender();if(!concState.dados||Date.now()-concState.em>CONC_VALIDADE)concCarregar();},30);
  return `<div class="card card-pad" style="max-width:1320px">
    <div class="section-head"><div><div class="ttl">Conciliação bancária</div><div class="desc">De um lado, o que saiu e entrou no banco. Do outro, o que existe no Flow. O que não existir no Flow você lança daqui; transferência entre contas suas não vira receita nem despesa.</div></div>
      <div style="display:flex;gap:8px;flex-wrap:wrap"><button class="btn btn-ghost btn-sm" onclick="bancoSync()">⟳ Puxar extrato</button><button class="btn btn-ghost btn-sm" onclick="ofxImportar()">Importar OFX</button>${typeof corteBotaoHTML==='function'?corteBotaoHTML():''}<button class="btn btn-ghost btn-sm" id="conc_btn_rg" onclick="concRegrasAbrir()" title="Ver, editar ou excluir o que o Flow aprendeu de cada favorecido">Favorecidos</button><button class="btn btn-primary btn-sm" onclick="concAuto()" title="Marca as linhas com sugestão segura e mostra o resumo antes de conciliar">✓ Conciliar sugestões</button></div></div>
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
    <details class="ux-ajuda"><summary>Como funciona</summary><div style="font-size:11.5px;color:var(--soft);margin-top:14px;border-top:1px solid var(--line);padding-top:10px;line-height:1.55">O Flow procura, para cada linha do banco, uma parcela (Contas a Pagar/Receber) ou um lançamento à vista com o <b>mesmo valor</b> e data até <b>${CONC_JANELA} dias</b> de diferença; quando o nome que o banco informa bate com o fornecedor, aceita até ${CONC_JANELA_NOME} dias. Vendas no cartão e no PIX são comparadas pelo total do dia por meio de recebimento. Ao conciliar uma parcela em aberto, ela é dada como paga na data do banco; <b>Desfazer</b> reabre. <b>Outra</b> busca outro lançamento, deixa marcar vários para a mesma linha e ajustar juros, multa ou desconto quando o valor não é igual. <b>Lançar</b> cria o lançamento no DRE já conciliado e o Flow aprende a categoria. <b>Transferência</b> liga a saída de uma conta à entrada na outra, sem passar pelo DRE. Marque as caixas para conciliar e lançar várias linhas de uma vez. Quando vários créditos do banco são a mesma venda do dia (cada PIX, cada bandeira do cartão), marque as entradas e use <b>Casar com uma venda</b>: a venda fica aberta pelo que ainda resta até as linhas fecharem o valor. <b>Favorecidos</b> mostra o que o Flow aprendeu e deixa trocar a categoria ou excluir.</div></details>
  </div>`;}
/* toda chamada ao banco passa por aqui: sem rede o fetch estoura, e isso precisa virar "não gravou", não um erro solto */
async function concChamar(corpo){try{return await chamarFn('banco-sync',Object.assign({orgId:ORG&&ORG.id},corpo));}catch(e){return {status:0,data:{ok:false,erro:'sem conexão'}};}}
async function concCarregar(){const seq=++concState.seq;const org=(ORG&&ORG.id)||'';const r=await concChamar({acao:'listar',de:concState.de,ate:concState.ate});if(seq!==concState.seq||((ORG&&ORG.id)||'')!==org)return;   // resposta de um período, ou de um restaurante, que já foi trocado
  if(!r.data||!r.data.ok){const el=$('#conc_lista');if(el)el.innerHTML='<span style="color:var(--red)">Não foi possível carregar: '+esc((r.data&&r.data.erro)||r.status)+'</span>';return;}
  concState.dados=r.data;concState.org=org;concState.em=Date.now();bancosCache=r.data.conexoes||bancosCache;const sel=$('#conc_conta');if(sel&&sel.options.length<=1&&(r.data.conexoes||[]).length){viewFinanceiro();return;}concRender();}

// o que a sugestão é (fornecedor, categoria, vencimento, situação, nota) e por que foi sugerida (o critério real: valor, data e nome)
function concDetalhe(c){const l=c.lanc||(c.itens&&c.itens[0]&&c.itens[0].lanc)||null;const p=[];
  if(c.tipo==='grupo'&&c.rec)p.push(c.itens.length+' vendas');else if(c.multi)p.push(c.itens.length+' lançamentos');else if(l){const f=String(l.fornecedor||'').trim()||(c.rec?String(l.forma||'').trim():'');p.push((c.rec?'Origem: ':'Fornecedor: ')+(f||'não informado'));}
  if(!c.multi&&(c.tipo!=='grupo'||!c.rec)){if(l&&l.grupo)p.push(l.grupo+(l.sub?' › '+l.sub:''));else if(c.cat)p.push(c.cat);}
  if(!c.multi)p.push((c.tipo==='lanc'?'Data ':'Vencimento ')+fmtDataBR(c.venc||c.data)+(c.venc&&c.data!==c.venc?' · baixa em '+fmtDataBR(c.data):''));
  const fs=concFolhas(c);const soLanc=fs.every(x=>x.tipo==='lanc');const pago=fs.every(x=>x.pago);const n=fs.filter(x=>x.tipo==='liq').length;
  p.push(soLanc?'à vista':(pago?(n>1?'parcelas pagas':'parcela paga'):(n>1?'parcelas em aberto':'parcela em aberto')));
  if(!c.multi&&l&&nfKey(l.nfe))p.push('NF '+l.nfe);
  return p.map(esc).join(' · ');}
function concDistTxt(d){return d===0?'mesma data':d+(d===1?' dia':' dias')+' de diferença';}
function concMotivo(c,t,n,nome){if(nome===undefined)nome=concNomeBate(t,c);
  return (c.parcial?'fecha o que resta da venda, já casada com '+c.nPartes+' linha(s) do banco':'mesmo valor')+' · '+concDistTxt(concDias(c.data,t.data))+(nome==='sim'?' · nome confere com o banco':nome==='nao'?' · o nome no banco é outro, confira':'')+(n>1?' · '+n+' opções com o mesmo valor':'');}
function concTxBusca(t){return lmNorm([t.descricao,t.complemento,t.documento,fmtBRL(Math.abs(+t.valor)),String(Math.abs(+t.valor))].join(' '));}
function concRender(){const D=concState.dados;const el=$('#conc_lista');if(!el||!D)return;concState.pdvDesde=concPdvDesde();const todas=D.transacoes||[];
  let txs=todas.filter(t=>!concState.conta||t.conexao_id===concState.conta);const nCorte=txs.filter(corteEsconde).length;if(nCorte)txs=txs.filter(t=>!corteEsconde(t));   // #428: antes do corte em lote, o extrato fica escondido (Ver tudo mostra)
  const cands=concCandidatos();const sug=concSugerir(todas,cands);const ix=concIndiceFlow();const prob=concConferir(todas,ix);   // sugestão e conferência olham todas as contas: o filtro de conta só muda o que aparece
  Object.keys(prob).forEach(id=>{delete sug[id];});   // linha com pendência de conferência não recebe outra sugestão
  const pares=concParesTransf(todas,sug);
  Object.assign(concState,{sug,cands,ix,prob,pares});
  const q=lmNorm(concState.busca);const tot={n:txs.length,pend:0,conc:0,ign:0,ent:0,sai:0};
  txs.forEach(t=>{if(!t.conc_tipo)tot.pend++;else if(t.conc_tipo==='ignorado'&&!concEhTransf(t))tot.ign++;else tot.conc++;if(+t.valor>0)tot.ent+=+t.valor;else tot.sai+=-t.valor;});
  const nSug=txs.filter(t=>sug[t.id]).length;const nConf=txs.filter(t=>prob[t.id]).length;const cons=D.conexoes||[];
  const saldoCon=(concState.conta?cons.filter(c=>c.id===concState.conta):cons).reduce((s,c)=>s+(+c.saldo||0),0);
  $('#conc_kpis').innerHTML=`<div class="dash-pill"><span>Linhas do banco</span><b>${tot.n}</b></div><div class="dash-pill"><span>Pendentes</span><b style="color:${tot.pend?'var(--amber)':'var(--green)'}">${tot.pend}</b></div><div class="dash-pill"><span>Com sugestão</span><b>${nSug}</b></div><div class="dash-pill"><span>Conciliadas</span><b style="color:var(--green)">${tot.conc}</b></div>${nConf?`<div class="dash-pill" style="cursor:pointer" onclick="concFiltro('conf')" title="Ver as linhas a conferir"><span>A conferir</span><b style="color:var(--amber)">${nConf}</b></div>`:''}<div class="dash-pill"><span>Entradas</span><b style="color:var(--green)">${fmtBRL(tot.ent)}</b></div><div class="dash-pill"><span>Saídas</span><b style="color:var(--red)">${fmtBRL(tot.sai)}</b></div>${cons.some(c=>c.saldo!=null)?`<div class="dash-pill"><span>Saldo no banco</span><b style="color:var(--navy)">${fmtBRL(saldoCon)}</b></div>`:''}`;
  const fl=$('#conc_filtros');if(fl)fl.outerHTML=concFiltrosHTML(nConf);
  const av=$('#conc_aviso');if(av)av.innerHTML=corteAvisoHTML(nCorte)+(todas.length>=CONC_TETO?`<div class="alert alert-amber" style="margin-bottom:10px">${icoWarn}<div>O período tem mais linhas do que cabem de uma vez: aparecem as <b>${CONC_TETO} mais antigas</b>. Diminua o período para ver o restante.</div></div>`:'');
  /* #464: "a conferir" é pendência, vai para a região de avisos (o limite de linhas acima é estado da lista e fica na página) */
  concState.nConf=nConf;
  if(nConf&&concState.filtro!=='conf'&&current==='financeiro'&&finTab==='conc')aviso({id:'avConcConf',classe:'conc-conf-aviso',tipo:'atencao',fixo:true,titulo:nConf+(nConf===1?' linha':' linhas')+' da conciliação a conferir',
    texto:'O banco e o Flow não dizem a mesma coisa (lançamento excluído, parcela reaberta ou gravação que não chegou ao banco).',acoes:[{rotulo:'Ver e resolver',primaria:true,fn:()=>concFiltro('conf')}],
    ignorar:'sessao',chave:'concConf:'+nConf,vale:()=>current==='financeiro'&&finTab==='conc'&&concState.nConf>0&&concState.filtro!=='conf'});
  else avisoFechar('avConcConf');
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
  const trv=concPdvTrava(t,concState.pdvDesde);   // entrada de restaurante com PDV integrado: casa com a venda do PDV, não cria receita
  let sit='',acoes='';
  if(pb){const nomes=pb.its.map(concItemNome);const quem=nomes.length?'<b>'+esc(nomes.length>2?nomes.length+' lançamentos':nomes.join(' + '))+'</b>':'';
    if(pb.tipo==='removido'){sit=`<span class="tag tag-amber" style="margin-right:4px">a conferir</span>O lançamento que estava casado com esta linha foi excluído do Flow.`;acoes=B('btn-primary','Voltar para pendentes',`concDesfazer('${t.id}')`);}
    else if(pb.tipo==='semMarca'){sit=`<span class="tag tag-amber" style="margin-right:4px">a conferir</span>O banco diz que esta linha está conciliada com ${quem}, mas no Flow a marca se perdeu (o lançamento foi editado ou regravado).`;acoes=B('btn-primary','Marcar de novo',`concRemarcar('${t.id}')`)+B('btn-ghost','Voltar para pendentes',`concDesfazer('${t.id}')`);}
    else if(pb.tipo==='reaberta'){sit=`<span class="tag tag-amber" style="margin-right:4px">a conferir</span>${quem} foi conciliado com esta linha e depois a baixa foi desfeita: a conta voltou a aparecer em aberto, mas o banco mostra que foi paga.`;acoes=B('btn-primary','Dar baixa de novo',`concRemarcar('${t.id}')`)+B('btn-ghost','Voltar para pendentes',`concDesfazer('${t.id}')`);}
    else{sit=`<span class="tag tag-amber" style="margin-right:4px">a conferir</span>No Flow, ${quem} já está conciliado com esta linha, mas o banco não registrou.`;acoes=B('btn-primary','Confirmar conciliação',`concRemarcar('${t.id}')`)+B('btn-ghost','Soltar o lançamento',`concSoltarOrfa('${t.id}')`);}}
  else if(concEhTransf(t)){const inf=concTransfInfo(t);const p=inf.par&&concTx(inf.par);
    sit=`<span class="tag tag-navy" style="margin-right:4px">⇄ transferência</span>${p?'casada com '+(+p.valor>=0?'a entrada':'a saída')+' de '+fmtBRL(Math.abs(+p.valor))+' em '+fmtDataBR(p.data)+(concContaNome(p.conexao_id)?' · '+esc(concContaNome(p.conexao_id)):''):inf.par?'casada com a outra ponta, que está fora do período mostrado':inf.conta&&inf.conta!=='fora'?esc(concContaNome(inf.conta)||'outra conta')+' · a outra ponta ainda não apareceu no extrato':'conta fora do Flow, aplicação ou resgate'}<div class="gp-mini">Não entra no DRE.</div>`;
    acoes=B('btn-ghost','Desfazer',`concDesfazer('${t.id}')`);}
  else if(t.conc_tipo==='ignorado'){sit='<span class="tag tag-gray">ignorada</span>';acoes=B('btn-ghost','Desfazer',`concDesfazer('${t.id}')`);}
  else if(t.conc_tipo&&its.some(x=>x.parte)){const x=its.find(y=>y.parte);const l=x.lanc;const n=concPartesDe(l).length;const r=concRestante(l);const fim=!concAberta(l);
    sit=`<span class="tag tag-green" style="margin-right:4px">✓ conciliada</span>parte de ${esc(concItemNome(x))}<div class="gp-mini conc-parte">${n} linha${n>1?'s':''} do banco nesta venda · ${fmtBRL(concPartesSoma(l))} de ${fmtBRL(concEsperado(l))} · ${!fim?'<b style="color:var(--amber)">resta '+fmtBRL(r)+'</b>':r>0.011?'fechada com diferença de '+fmtBRL(r):r<-0.011?'<b style="color:var(--amber)">as linhas passam '+fmtBRL(-r)+' do que a venda vale</b>':'venda fechada'}</div>`;
    acoes=B('btn-ghost','Editar',`concEditar('${l.id}')`,'Abrir o lançamento do Flow')+B('btn-ghost','Desfazer',`concDesfazer('${t.id}')`,'Solta só esta linha: as outras partes da venda ficam');}
  else if(t.conc_tipo){const nomes=its.map(concItemNome);const vendas=its.length>2&&its.every(x=>grupoTipo(x.lanc.grupo)==='receita');const criado=its.some(x=>x.lanc.fromBanco===t.id);
    const tot=its.reduce((a,x)=>a+concAbs(concFolhaValor(x.lanc,x.idx)),0);const aj=its.map(x=>x.idx!=null?x.lanc.liquidacoes[x.idx].conc.aj:x.lanc.conc.aj).find(Boolean);
    sit=`<span class="tag tag-green" style="margin-right:4px">✓ conciliada</span>${esc(nomes.length>2?nomes.length+(vendas?' vendas':' lançamentos'):nomes.join(' + '))}<div class="gp-mini">${[criado?'lançado a partir do extrato':'',its[0]&&its[0].lanc.fromLote?'em lote':'',aj?(aj.campo==='valor'?'valor corrigido pelo banco':aj.campo+' de '+fmtBRL(aj.valor)):'',!concIgual(tot,v)?'<b style="color:var(--amber)">Flow '+fmtBRL(tot)+' × banco '+fmtBRL(Math.abs(v))+'</b>':''].filter(Boolean).join(' · ')}</div>`;
    acoes=(its.length?B('btn-ghost','Editar',`concEditar('${its[0].lanc.id}')`,'Abrir o lançamento do Flow'):'')+B('btn-ghost','Desfazer',`concDesfazer('${t.id}')`);}
  else if(s){sit=`<div class="conc-sug" style="font-size:12.5px;min-width:0"><span class="tag tag-gold" style="margin-right:4px">sugestão</span>${esc(s.c.nome)} · <b class="num">${fmtBRL(Math.abs(s.c.valor))}</b><div class="gp-mini">${concDetalhe(s.c)}</div><div class="gp-mini conc-motivo"${s.nome==='nao'?' style="color:var(--amber)"':''}><b>Por quê:</b> ${esc(concMotivo(s.c,t,s.n,s.nome))}</div></div>`;
    acoes=B('btn-primary','Conciliar',`concAceitar('${t.id}')`)+B('btn-ghost','Outra',`concEscolher('${t.id}')`,trv?'Buscar outro lançamento ou marcar vários':'Buscar outro lançamento, marcar vários ou criar um novo')+B('btn-ghost','Editar',`concEditar('${concFolhas(s.c)[0].lanc.id}')`,'Corrigir o lançamento sugerido sem sair da conciliação');}
  else if(par&&concTx(par)){const p=concTx(par);sit=`<div class="conc-par" style="font-size:12.5px;min-width:0"><span class="tag tag-navy" style="margin-right:4px">possível transferência</span>${+p.valor>=0?'Entrada':'Saída'} de ${fmtBRL(Math.abs(+p.valor))} em ${fmtDataBR(p.data)} · ${esc(concContaNome(p.conexao_id)||'outra conta')}<div class="gp-mini conc-motivo"><b>Por quê:</b> mesmo valor, sentido contrário, em outra conta sua · ${esc(concDistTxt(concDias(p.data,t.data)))}</div></div>`;
    acoes=B('btn-primary','Transferência',`concTransf('${t.id}')`)+B('btn-ghost','Escolher',`concEscolher('${t.id}')`)+(trv?'':B('btn-ghost','Lançar',`concLancar('${t.id}')`));}
  else if(trv){sit=`<span class="gp-mini">sem correspondência no Flow</span><div class="gp-mini conc-pdv">A receita entra pelo <b>${esc(concPdvNome())}</b>: case esta entrada com as vendas do dia em <b>Escolher</b>. Se a venda chegou em vários créditos, marque as caixas deles e use <b>Casar com uma venda</b>. Lançar de novo duplicaria a venda.</div>`;
    acoes=B('btn-primary','Escolher',`concEscolher('${t.id}')`,'Casar com as vendas que o PDV já lançou')+B('btn-ghost','Transferência',`concTransf('${t.id}')`,'Dinheiro que só mudou de conta: não entra no DRE')+B('btn-ghost','Ignorar',`concIgnorar('${t.id}')`,'Estorno, lançamento duplicado do banco…');}
  else{const p=concLancPadrao(t);sit=`<span class="gp-mini">sem correspondência no Flow${p.origem!=='padrao'&&p.sub?' · '+(p.certo?'já vi: ':'categoria provável: ')+'<b>'+esc(p.grupo+' › '+p.sub)+'</b>':''}</span>`;
    acoes=B('btn-primary','Lançar',`concLancar('${t.id}')`)+B('btn-ghost','Escolher',`concEscolher('${t.id}')`)+B('btn-ghost','Transferência',`concTransf('${t.id}')`,'Dinheiro que só mudou de conta: não entra no DRE')+B('btn-ghost','Ignorar',`concIgnorar('${t.id}')`,'Estorno, lançamento duplicado do banco…');}
  const podeSel=!t.conc_tipo&&!pb;
  return `<div class="conc-row ${t.conc_tipo&&!pb?'ok':''} ${concState.sel[t.id]?'sel':''}" data-tx="${t.id}"><div class="conc-chk">${podeSel?`<input type="checkbox" aria-label="Marcar a linha" ${concState.sel[t.id]?'checked':''} onchange="concSel('${t.id}',this.checked)">`:''}</div>
    <div class="conc-banco"><div style="min-width:0"><div class="conc-data">${fmtDataBR(t.data)}${concContaNome(t.conexao_id)?' · '+esc(concContaNome(t.conexao_id)):''}</div><div class="conc-desc">${esc(t.descricao||'Sem descrição')}</div>${t.complemento||t.documento||t.origem==='ofx'?`<div class="gp-mini">${[t.complemento?esc(t.complemento):'',t.documento?'doc '+esc(t.documento):'',t.origem==='ofx'?'OFX':''].filter(Boolean).join(' · ')}</div>`:''}</div><div class="num conc-valor" style="color:${v>=0?'var(--green)':'var(--red)'}">${v>=0?'+':'−'} ${fmtBRL(Math.abs(v))}</div></div>
    <div class="conc-flow"><div class="conc-sit">${sit}</div><div class="conc-acoes">${acoes}</div></div></div>`;}

/* ----- gravação ----- */
async function concGravar(itens,achar){achar=achar||concTx;let ok=true;   // achar: onde está a linha (o corte em lote grava linhas que não estão no período da tela)
  for(let i=0;i<itens.length;i+=100){const r=await concChamar({acao:'conciliar',itens:itens.slice(i,i+100)});if(!r.data||!r.data.ok){ok=false;   // o banco não gravou: a linha volta a pendente na tela; o que já foi marcado no Flow aparece em "A conferir" para confirmar de novo
      itens.slice(i).forEach(it=>{const t=achar(it.id);if(t){t.conc_tipo=null;t.conc_ref=null;t.conc_em=null;}});concRender();
      toast('O banco não gravou a conciliação ('+((r.data&&r.data.erro)||'sem resposta')+'). Veja em "A conferir" e confirme de novo.',9000);break;}}return ok;}
async function concDesgravar(ids){const r=await concChamar({acao:'desconciliar',ids});if(!r.data||!r.data.ok){concState.em=0;toast('O banco não registrou o desfazer ('+((r.data&&r.data.erro)||'sem resposta')+'). Ao reabrir a tela, a linha aparece em "A conferir".',9000);}return !!(r.data&&r.data.ok);}
/* marca o lado do Flow. Parcela em aberto recebe a baixa na data do banco (mesmo registro de Contas a Pagar: o Fluxo de Caixa passa a contar no dia certo). */
function concAplicarLocal(t,c,aj){const fs=concFolhas(c);const alvos=new Map();
  if(c.tipo==='lanc'&&(c.parcial||(aj&&(aj.campo==='parte'||aj.campo==='parteFim')))){const l=c.lanc;   // mais uma linha do banco na mesma venda
    l.concPartes=concPartesDe(l).filter(p=>p.tx!==t.id).concat([{tx:t.id,data:t.data,valor:+concAbs(t.valor).toFixed(2)}]);
    if(aj&&aj.campo==='parteFim'&&concRestante(l)>0.011)l.concFim=true;
    return {conc_tipo:'lanc',conc_ref:l.id};}
  fs.forEach(x=>{if(x.tipo==='liq'){const q=x.lanc.liquidacoes[x.idx];if(!q)return;const m={tx:t.id,data:t.data};
      if(!q.pago){m.pg=1;const k=baixaChave(x.lanc)+'|'+x.idx;let a=alvos.get(k);if(!a){a={ids:[],idx:x.idx,forma:x.lanc.forma||''};alvos.set(k,a);}a.ids.push(x.lanc.id);}
      q.conc=m;}
    else x.lanc.conc={tx:t.id,data:t.data};});
  alvos.forEach(a=>baixaAplicar([{ids:a.ids,idx:a.idx}],a.forma||(/pix/i.test(t.descricao)?'PIX':/bolet/i.test(t.descricao)?'Boleto':'Transferência'),t.data));
  if(aj&&aj.campo){const x=aj.campo==='valor'?fs.find(f=>f.tipo==='lanc'):fs.filter(f=>f.tipo==='liq').sort((a,b)=>liqCobr(b.lanc.liquidacoes[b.idx])-liqCobr(a.lanc.liquidacoes[a.idx]))[0];   // o ajuste vai na maior parcela do grupo
    if(x&&aj.campo==='valor'){x.lanc.conc.aj={campo:'valor',de:+x.lanc.valor||0};x.lanc.valor=+concAbs(t.valor).toFixed(2);}
    else if(x&&!(aj.campo==='desconto'&&aj.valor>=liqCobr(x.lanc.liquidacoes[x.idx])-0.004)){const q=x.lanc.liquidacoes[x.idx];q[aj.campo]=+((+q[aj.campo]||0)+aj.valor).toFixed(2);q.conc.aj={campo:aj.campo,valor:aj.valor};}}
  return {conc_tipo:fs.every(x=>x.tipo==='lanc')?'lanc':'liq',conc_ref:concRefCurto(fs.map(x=>x.ref))};}
/* tira a marca de um item do Flow e devolve o que a conciliação tinha mexido (ajuste e, se reabrir, a baixa) */
function concSoltar(x,reabrir){const l=x.lanc;
  if(x.idx==null&&x.parte){const r=concPartesDe(l).filter(p=>p.tx!==x.parte.tx);if(r.length)l.concPartes=r;else delete l.concPartes;delete l.concFim;return;}   // sai só esta linha; a venda volta a ficar aberta pelo que resta
  if(x.idx==null){const m=l.conc;if(m&&m.aj&&m.aj.campo==='valor'&&m.aj.de!=null)l.valor=m.aj.de;delete l.conc;return;}
  const q=l.liquidacoes&&l.liquidacoes[x.idx];if(!q)return;const m=q.conc||{};
  if(m.aj&&m.aj.campo&&m.aj.campo!=='valor'){const v=+((+q[m.aj.campo]||0)-m.aj.valor).toFixed(2);if(v>0.004)q[m.aj.campo]=v;else delete q[m.aj.campo];}
  delete q.conc;if(m.pg||reabrir)baixaDesfazer([l.id],x.idx);}
/* conciliação antiga (antes de existir a marca pg): parcela paga na data do banco e sem registro de baixa. Não dá para saber quem pagou. */
function concLegado(x){if(x.idx==null)return false;const q=x.lanc.liquidacoes&&x.lanc.liquidacoes[x.idx];return !!(q&&q.conc&&!q.conc.pg&&q.pago&&q.pagoEm&&q.pagoEm===q.conc.data&&!baixaDe(x.lanc.id,x.idx));}
function concDesfazerLocal(t,resp){resp=resp||{};const its=(concIndiceFlow().get(t.id)||[]);const apagar=new Set();
  its.forEach(x=>{const leg=concLegado(x);if(resp.excluir&&x.lanc.fromBanco===t.id)apagar.add(x.lanc.id);concSoltar(x,leg&&resp.reabrir);});
  if(apagar.size)DB.lancamentos=DB.lancamentos.filter(l=>!apagar.has(l.id)&&!apagar.has(l.fromTaxa));
  t.conc_tipo=null;t.conc_ref=null;t.conc_em=null;}
async function concAceitar(id,cand,aj){const t=concTx(id);if(!t||t.conc_tipo)return;const c0=cand||(concState.sug[id]&&concState.sug[id].c);if(!c0)return;
  const c=concCandVivo(c0);if(!c){concRender();return toast('Esse lançamento mudou ou não existe mais. Confira a linha de novo.');}
  if(!concCandLivre(c)){concRender();return toast('Esse lançamento já está conciliado com outra linha');}
  if(c.tipo==='grupo'&&concFolhas(c).some(x=>x.tipo==='lanc'&&concPartesDe(x.lanc).length)){concRender();return toast('Uma dessas vendas já está casada em parte com outras linhas do banco: case-a sozinha, pelo que resta.',7000);}
  const emParte=!!aj&&(aj.campo==='parte'||aj.campo==='parteFim');
  if(emParte&&!(c.tipo==='lanc'&&concParteCabe(c.lanc))){concRender();return toast('Essa venda mudou e não pode mais receber em partes. Confira a linha de novo.');}
  if(!concPodePagar(c))return toast('Conciliar parcela em aberto dá baixa nela: só quem tem a permissão "definir pagamentos"');
  const dif=+(concAbs(t.valor)-concAbs(c.valor)).toFixed(2);if(Math.abs(dif)>=0.011&&aj===undefined)return concAjusteModal(id,c,dif);
  if(aj&&aj.campo&&aj.campo!=='valor'){if(Math.abs(dif)<0.011)aj=null;else aj={campo:aj.campo,valor:Math.abs(dif)};}   // o ajuste é sempre a diferença de agora, não a de quando o modal abriu
  const it=concAplicarLocal(t,c,aj||null);t.conc_tipo=it.conc_tipo;t.conc_ref=it.conc_ref;t.conc_em=new Date().toISOString();delete concState.sel[id];save();concRender();
  const lp=c.tipo==='lanc'&&concPartesDe(c.lanc).length?c.lanc:null;
  if(await concGravar([{id,conc_tipo:it.conc_tipo,conc_ref:it.conc_ref}]))toast(lp?'Casada como parte de '+concItemNome({lanc:lp,idx:null})+(concAberta(lp)?' · resta '+fmtBRL(concRestante(lp)):' · venda fechada'):'Conciliado com '+c.nome,lp?6000:undefined);}
/* valor do banco diferente do valor no Flow: registra a diferença na parcela (juros, multa ou desconto) ou concilia sem ajustar */
function concAjusteModal(id,c,dif){const t=concTx(id);if(!t)return;window._concAj={id,c,dif};const fs=concFolhas(c);const temLiq=fs.some(x=>x.tipo==='liq');const mais=dif>0;const rec=+t.valor>0;const adif=Math.abs(dif);
  const l0=fs.length===1&&fs[0].tipo==='lanc'?fs[0].lanc:null;const podeValor=!!l0&&!l0.insumoId&&!nfKey(l0.nfe)&&!l0.fromConta&&!l0.fromFunc&&!meioDoLanc(l0)&&!concEhPdv(l0)&&!concPartesDe(l0).length;   // venda do PDV: quem manda no valor é o PDV
  const lp=l0&&rec&&concParteCabe(l0)?l0:null;const jaTem=!!lp&&concPartesDe(lp).length>0;   // receita à vista: a linha pode ser só uma parte da venda   // espelho de conta fixa, folha e venda em meio com taxa têm o valor mandado por outro lugar
  const maior=fs.filter(x=>x.tipo==='liq').reduce((m,x)=>Math.max(m,liqCobr(x.lanc.liquidacoes[x.idx])),0);
  const ops=[];if(temLiq){if(mais){ops.push(['juros',rec?'Juros recebidos':'Juros']);ops.push(['multa',rec?'Multa recebida':'Multa']);}else if(adif<maior-0.004)ops.push(['desconto',rec?'Desconto dado ou taxa descontada':'Desconto']);}
  const opParte=lp&&!mais?[['parte','É parte desta venda: outras linhas do banco ainda vão completar (ficam faltando '+fmtBRL(adif)+')']].concat(jaTem?[['parteFim','É a última parte: fechar a venda ('+fmtBRL(adif)+' não passam pelo banco: taxa ou dinheiro)']]:[]):[];
  if(opParte.length&&(jaTem||concEhPdv(lp)))ops.push(...opParte);   // venda do PDV ou já casada em parte: é o caso mais comum, vem primeiro
  if(podeValor)ops.push(['valor','Corrigir o valor do lançamento para '+fmtBRL(concAbs(t.valor))]);
  if(opParte.length&&!(jaTem||concEhPdv(lp)))ops.push(...opParte);
  if(jaTem){if(mais)ops.push(['','Conciliar assim mesmo: a venda fica fechada com '+fmtBRL(adif)+' a mais no banco']);}
  else ops.push(['','Conciliar sem ajustar (o Flow continua com '+fmtBRL(concAbs(c.valor))+')']);
  modal(`<div class="modal-head"><h3>O valor do banco é diferente</h3><button class="x" onclick="closeModal()">${icoX}</button></div><div class="modal-body">
    <div class="conc-soma" style="margin-bottom:12px"><div><span>No banco</span><b class="num">${fmtBRL(concAbs(t.valor))}</b></div><div><span>${jaTem?'Resta no Flow':'No Flow'}</span><b class="num">${fmtBRL(concAbs(c.valor))}</b></div><div><span>Diferença</span><b class="num" style="color:var(--amber)">${fmtBRL(adif)} ${mais?'a mais':'a menos'}</b></div></div>
    <div style="font-size:13px;margin-bottom:8px"><b>${esc(c.nome)}</b><div class="gp-mini">${concDetalhe(c)}</div>${jaTem?`<div class="gp-mini">Já casada com ${concPartesDe(lp).length} linha(s) do banco: ${fmtBRL(concPartesSoma(lp))} de ${fmtBRL(concEsperado(lp))}.</div>`:''}</div>
    <div style="font-size:12.5px;font-weight:600;margin-bottom:6px">O que é essa diferença?</div>
    ${ops.map(([k,l],i)=>`<label style="display:flex;gap:8px;align-items:center;font-size:13px;padding:6px 0;cursor:pointer"><input type="radio" name="conc_aj" value="${k}" ${i===0?'checked':''} style="width:16px;height:16px"> ${esc(l)}</label>`).join('')}
    <div class="gp-mini" style="margin-top:8px">${temLiq?'Juros, multa e desconto ficam registrados na parcela: aparecem em Contas a '+(rec?'Receber':'Pagar')+' e no Fluxo de Caixa. O DRE continua com o valor da nota. ':''}Desfazer a conciliação devolve o ajuste.</div>
  </div><div class="modal-foot"><button class="btn btn-ghost" onclick="closeModal()">Cancelar</button><button class="btn btn-primary" id="conc_aj_ok" onclick="concAjusteOk()">Conciliar</button></div>`);}
function concAjusteOk(escolha){const a=window._concAj;if(!a)return;const r=document.querySelector('input[name="conc_aj"]:checked');const campo=escolha!==undefined?escolha:(r?r.value:'');   /* escolha: só os testes passam (sem DOM); o botão lê a opção marcada */window._concAj=null;closeModal();concAceitar(a.id,a.c,campo?{campo,valor:Math.abs(a.dif)}:null);}
function concAuto(){const sug=concState.sug||{};const ids=Object.keys(sug).filter(id=>sug[id].n===1&&sug[id].nome!=='nao'&&!sug[id].c.parcial);if(!ids.length)return toast('Nenhuma sugestão segura para conciliar: confira as linhas uma a uma');
  concState.sel={};ids.forEach(id=>{concState.sel[id]=true;});concRender();concLote();}
async function concIgnorar(id){const t=concTx(id);if(!t||t.conc_tipo)return;t.conc_tipo='ignorado';t.conc_ref='';delete concState.sel[id];concRender();await concGravar([{id,conc_tipo:'ignorado',conc_ref:''}]);}
async function concDesfazer(id,resp){const t=concTx(id);if(!t||!t.conc_tipo)return;
  if(t.conc_tipo==='ignorado'){const ids=[id];if(concEhTransf(t)){const pid=concTransfInfo(t).par;const p=pid&&concTx(pid);if(pid&&(!p||(concEhTransf(p)&&concTransfInfo(p).par===id)))ids.push(pid);}   // transferência: as duas pontas voltam juntas, mesmo com a outra fora do período mostrado
    ids.forEach(i=>{const x=concTx(i);if(x){x.conc_tipo=null;x.conc_ref=null;}});concRender();await concDesgravar(ids);if(ids.length>1)toast('As duas pontas da transferência voltaram para pendentes');return;}
  const its=concIndiceFlow().get(id)||[];
  if(resp===undefined){const cri=its.filter(x=>x.lanc.fromBanco===id);const leg=its.filter(concLegado);
    if(cri.length)return uxConfirma({titulo:'Excluir o lançamento junto?',texto:'<b>'+esc(concItemNome(cri[0]))+'</b> · '+fmtBRL(+cri[0].lanc.valor||0)+' foi criado a partir desta linha do banco. Se ele ficar, continua no DRE sem conciliação.',sim:'Excluir o lançamento',nao:'Manter no DRE',perigo:true},()=>concDesfazer(id,{excluir:true}),()=>concDesfazer(id,{}));
    if(leg.length)return uxConfirma({titulo:'Reabrir a parcela?',texto:'Esta conciliação é antiga e o Flow não sabe se <b>'+esc(leg.length>1?leg.length+' parcelas':concItemNome(leg[0]))+'</b> já estava paga antes dela. Se foi a conciliação que deu a baixa, reabra para a conta voltar a aparecer em aberto.',sim:'Reabrir a parcela',nao:'Manter como paga'},()=>concDesfazer(id,{reabrir:true}),()=>concDesfazer(id,{}));}
  const reabertas=its.filter(x=>x.idx!=null&&x.lanc.liquidacoes[x.idx].conc&&(x.lanc.liquidacoes[x.idx].conc.pg||(resp&&resp.reabrir&&concLegado(x)))).length;
  concDesfazerLocal(t,resp);save();concRender();await concDesgravar([id]);
  if(reabertas)toast(reabertas>1?reabertas+' parcelas voltaram a ficar em aberto':'A parcela voltou a ficar em aberto');}
/* A conferir: recoloca a marca no Flow (ou confirma no banco a marca que já existe) */
/* remonta o que estava casado com a linha quando a marca se perdeu. conc_ref só guarda as referências que cabem em 120 caracteres:
   se a soma delas não fecha com o banco, completa com os outros itens da mesma nota (mesmo fornecedor, vencimento e nº da parcela). */
function concRemontar(t,its){const soma=a=>a.reduce((s,x)=>s+concAbs(concFolhaValor(x.lanc,x.idx)),0);if(concIgual(soma(its),t.valor))return its;
  const b=its.find(x=>x.idx!=null&&nfKey(x.lanc.nfe));if(!b)return null;const q0=b.lanc.liquidacoes[b.idx];const forn=(b.lanc.fornecedor||'').trim().toLowerCase();
  const irm=(DB.lancamentos||[]).filter(l=>nfKey(l.nfe)===nfKey(b.lanc.nfe)&&(l.fornecedor||'').trim().toLowerCase()===forn&&l.liquidacoes&&l.liquidacoes[b.idx]&&!l.liquidacoes[b.idx].conc&&l.liquidacoes[b.idx].data===q0.data).map(l=>({lanc:l,idx:b.idx}));
  return concIgual(soma(irm),t.valor)?irm:null;}
/* A conferir: recoloca a marca no Flow, dá a baixa de novo ou confirma no banco a marca que já existe. Sempre com o estado de agora. */
async function concRemarcar(id){let t=concTx(id);let pb=concProbAgora(id);if(!t||!pb||!pb.its.length)return concRender();
  if(pb.tipo==='semMarca'){const u=pb.its.length===1&&pb.its[0].idx==null&&+t.valor>0?pb.its[0].lanc:null;
    // a linha era parte de uma venda casada com várias linhas (a venda ainda tem outras partes, ou vale mais do que esta linha): volta como parte
    if(u&&concParteCabe(u)&&(concPartesDe(u).length||concAbs(t.valor)<concEsperado(u)-0.011)){concAplicarLocal(t,{tipo:'lanc',ref:u.id,lanc:u,parcial:true},{campo:'parte'});save();concRender();return toast('Marca recolocada: a linha voltou a ser parte de '+concItemNome({lanc:u,idx:null}),6000);}
    const its=concRemontar(t,pb.its);if(!its)return toast('Não deu para remontar sozinho o que estava casado com esta linha. Use "Voltar para pendentes" e concilie de novo.',8000);
    const fs=its.map(x=>x.idx==null?{tipo:'lanc',ref:x.lanc.id,lanc:x.lanc}:{tipo:'liq',ref:x.lanc.id+'#'+x.idx,lanc:x.lanc,idx:x.idx,pago:!!x.lanc.liquidacoes[x.idx].pago});
    const c=fs.length>1?{tipo:'grupo',itens:fs}:fs[0];if(!concPodePagar(c))return toast('Só quem tem a permissão "definir pagamentos" dá baixa');
    concAplicarLocal(t,c,null);save();concRender();return toast('Marca recolocada no Flow');}
  if(pb.tipo==='reaberta'){if(typeof podeFinPagto==='function'&&!podeFinPagto())return toast('Só quem tem a permissão "definir pagamentos" dá baixa');
    const alvos=new Map();pb.its.forEach(x=>{const k=baixaChave(x.lanc)+'|'+x.idx;let a=alvos.get(k);if(!a){a={ids:[],idx:x.idx,forma:x.lanc.forma||''};alvos.set(k,a);}a.ids.push(x.lanc.id);x.lanc.liquidacoes[x.idx].conc.pg=1;});
    alvos.forEach(a=>baixaAplicar([{ids:a.ids,idx:a.idx}],a.forma||'Transferência',t.data));save();concRender();return toast('Baixa refeita na data do banco');}
  await concCarregar();t=concTx(id);pb=concProbAgora(id);   // relê o banco antes: outra pessoa pode já ter confirmado
  if(!t||!pb||pb.tipo!=='orfa')return toast('A situação desta linha mudou. Confira de novo.');
  const refs=pb.its.map(x=>x.idx==null?x.lanc.id:x.lanc.id+'#'+x.idx);const tipo=pb.its.every(x=>x.idx==null)?'lanc':'liq';
  t.conc_tipo=tipo;t.conc_ref=concRefCurto(refs);t.conc_em=new Date().toISOString();concRender();if(await concGravar([{id,conc_tipo:tipo,conc_ref:t.conc_ref}]))toast('Conciliação confirmada no banco');}
async function concSoltarOrfa(id){await concCarregar();const pb=concProbAgora(id);   // relê o banco antes de mexer na parcela de alguém
  if(!pb||pb.tipo!=='orfa'){concRender();return toast('O banco já tem esta linha conciliada: nada foi solto.');}
  pb.its.forEach(x=>concSoltar(x,false));save();concRender();toast('Lançamento solto: a linha voltou a aceitar sugestão');}
/* chamado quando um lançamento é excluído em Lançamentos: se era o único casado com a linha do banco, a linha volta para pendentes */
function concAoExcluir(l){if(!l)return;const txs=new Set();if(l.conc&&l.conc.tx)txs.add(l.conc.tx);concPartesDe(l).forEach(p=>txs.add(p.tx));(l.liquidacoes||[]).forEach(q=>{if(q&&q.conc&&q.conc.tx)txs.add(q.conc.tx);});if(!txs.size)return;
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
  </div><div class="modal-foot"><button class="btn btn-ghost" onclick="closeModal()">Cancelar</button>${concPdvTrava(t)?'':`<button class="btn btn-ghost" id="conc_criar" onclick="closeModal();concLancar('${id}')">＋ Criar lançamento</button>`}<button class="btn btn-primary" id="conc_varios" onclick="concEscolherVarios()" disabled>Conciliar marcados</button></div>`,true);}
function concEscolherOps(t,q){const v=+t.valor;const n=lmNorm(q);
  const txt=c=>{const l=c.lanc||(c.itens&&c.itens[0]&&c.itens[0].lanc)||{};return lmNorm([c.nome,c.cat,l.fornecedor,l.nfe,fmtBRL(Math.abs(c.valor)),String(Math.abs(c.valor))].join(' '));};
  return (concState.cands||[]).filter(c=>Math.sign(c.valor)===Math.sign(v)&&concCandLivre(c)&&(n?txt(c).includes(n):concDias(c.data,t.data)<=45))
    .map(c=>({c,dv:Math.abs(concAbs(c.valor)-concAbs(v)),dif:concAbs(c.valor)-concAbs(v),dd:concDias(c.data,t.data),nome:concNomeBate(t,c)}))
    .sort((a,b)=>(a.dv<0.011?0:1)-(b.dv<0.011?0:1)||(a.nome==='sim'?0:1)-(b.nome==='sim'?0:1)||a.dv-b.dv||a.dd-b.dd).slice(0,n?80:40);}   // mesmo valor primeiro; depois quem tem o nome do banco; depois o valor mais perto
function concEscolherRows(ops,q,txId){const sel=concState._escSel||{};
  return ops.length?ops.map((o,i)=>`<div class="conc-op"><input type="checkbox" aria-label="Marcar" ${sel[o.c.ref]?'checked':''} onchange="concEscolherSel(${i},this.checked)"><div style="min-width:0"><div style="font-weight:600">${esc(o.c.nome)}</div><div class="gp-mini">${concDetalhe(o.c)}</div><div class="gp-mini conc-dif">${o.dv<0.011?'mesmo valor':'<b style="color:var(--amber)">diferença de '+fmtBRL(o.dv)+(o.dif>0?' a mais':' a menos')+' que o banco</b>'} · ${concDistTxt(o.dd)}${o.nome==='sim'?' · nome confere com o banco':''}</div></div><div style="display:flex;flex-direction:column;align-items:flex-end;gap:6px"><div class="num" style="font-weight:600;white-space:nowrap;color:${o.dv<0.011?'var(--green)':'var(--amber)'}">${fmtBRL(Math.abs(o.c.valor))}</div><div style="display:flex;gap:6px"><button class="btn btn-ghost btn-sm" onclick="concEditar('${concFolhas(o.c)[0].lanc.id}')">Editar</button><button class="btn btn-primary btn-sm" onclick="concEscolherUm(${i})">Casar</button></div></div></div>`).join('')
    :concPdvTrava(concTx(txId))?'<div style="padding:14px;color:var(--soft);font-size:13px" id="conc_ops_pdv">Nada parecido. A receita deste restaurante entra pelo <b>'+esc(concPdvNome())+'</b>: confira se as vendas do dia já foram sincronizadas, ou busque pelo valor. Daqui não se cria receita, para a venda não entrar duas vezes.</div>'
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
  if(fs.length>1&&fs.some(x=>x.parcial))return toast('Uma das marcadas já está casada em parte com outras linhas do banco: case-a sozinha, pelo que resta.',7000);
  const c=fs.length===1?fs[0]:{tipo:'grupo',multi:true,itens:fs,ref:fs.map(x=>x.ref).join(','),data:fs[0].data,valor:s*+fs.reduce((a,x)=>a+concAbs(x.valor),0).toFixed(2),nome:fs.length+' lançamentos ('+fs.slice(0,2).map(x=>x.nome).join(', ')+(fs.length>2?'…':'')+')',cat:'',rec:s>0};
  closeModal();concAceitar(t.id,c);}

/* ----- Lançar a partir do extrato ----- */
function concLancar(id){const t=concTx(id);if(!t||t.conc_tipo||concPreso(id))return;if(concPdvTrava(t))return toast(concPdvAviso(),7000);const v=+t.valor;const p=concLancPadrao(t);const rec=p.rec;const subs=ordPt(((DB.categorias||{})[p.grupo]||{subs:[]}).subs);const kn=concRegraChaveNome(t);
  window._concLanc=id;
  modal(`<div class="modal-head"><h3>Lançar a partir do extrato</h3><button class="x" onclick="closeModal()">${icoX}</button></div><div class="modal-body">
    <div class="gp-mini" style="margin-bottom:10px">Linha do banco: <b>${esc(t.descricao||'')}</b>${t.complemento?' · '+esc(t.complemento):''} · ${fmtDataBR(t.data)} · ${fmtBRL(Math.abs(v))}</div>
    <div class="grid-2"><div class="field"><label>Data no DRE (competência)</label><input type="date" class="input" id="cl_data" value="${t.data}"></div><div class="field"><label>Valor</label><div class="money-wrap"><span class="money-pre">R$</span><input class="input money-inp" id="cl_valor" inputmode="numeric" value="${fmtMoneyInput(Math.abs(v))}" oninput="moneyMask(this)"></div></div></div>
    <div class="grid-2"><div class="field"><label>Grupo</label><select class="input" id="cl_grupo" onchange="concLancSubs()">${p.grupos.map(g=>`<option value="${esc(g)}" ${g===p.grupo?'selected':''}>${esc(g)}</option>`).join('')}</select></div><div class="field"><label>Subcategoria</label><select class="input" id="cl_sub">${subs.map(s=>`<option value="${esc(s)}" ${s===p.sub?'selected':''}>${esc(s)}</option>`).join('')}</select></div></div>
    <div class="field"><label>Descrição</label><input class="input" id="cl_desc" value="${esc(p.descricao)}"></div>
    <div class="grid-2"><div class="field"><label>${rec?'Cliente / origem':'Fornecedor'}</label><input class="input" id="cl_forn" value="${esc(p.fornecedor)}" list="cl_forn_lista"><datalist id="cl_forn_lista">${((DB.fin&&DB.fin.fornecedores)||[]).map(f=>`<option value="${esc(f.nome)}">`).join('')}</datalist></div><div class="field"><label>Forma</label>${formaSelect(p.forma,'',rec?'receber':'pagar').replace('<select ','<select id="cl_forma" ')}</div></div>
    <label style="display:flex;gap:8px;align-items:center;font-size:12.5px;cursor:pointer"><input type="checkbox" id="cl_aprender" checked style="width:15px;height:15px"> Lembrar essa categoria para "${esc(kn?kn.replace(' | ',' · '):concRegraChave(t.descricao))}"</label>
    <div class="gp-mini" style="margin-top:8px">O ${rec?'recebimento':'pagamento'} entra no caixa em ${fmtDataBR(t.data)}, a data do banco. Mude a data acima só se a despesa ou receita for de outro período.</div>
  </div><div class="modal-foot"><button class="btn btn-ghost" onclick="closeModal()">Cancelar</button><button class="btn btn-primary" onclick="concLancarSalvar()">Lançar e conciliar</button></div>`,true);}
function concLancSubs(){const g=$('#cl_grupo').value;const subs=ordPt(((DB.categorias||{})[g]||{subs:[]}).subs);$('#cl_sub').innerHTML=subs.map(s=>`<option value="${esc(s)}">${esc(s)}</option>`).join('');}
/* monta o lançamento novo já conciliado. Competência diferente da data do banco vira parcela paga na data do banco (DRE num mês, caixa no outro). */
function concNovoLanc(t,o){const valor=+(+o.valor).toFixed(2);const novo={id:uid(),data:o.data||t.data,grupo:o.grupo,sub:subDoGrupo(o.grupo,o.sub),descricao:(o.descricao||'').trim(),fornecedor:(o.fornecedor||'').trim(),valor,forma:o.forma||'',fromBanco:t.id};
  if(novo.data!==t.data){novo.liquidacoes=[{data:t.data,valor,pago:true,pagoEm:t.data,conc:{tx:t.id,data:t.data}}];return {novo,conc_tipo:'liq',conc_ref:novo.id+'#0'};}
  novo.conc={tx:t.id,data:t.data};return {novo,conc_tipo:'lanc',conc_ref:novo.id};}
function concAprender(t,novo){DB.fin.concRegras=DB.fin.concRegras||{};DB.fin.concRegras[concRegraChaveNome(t)||concRegraChave(t.descricao)]={grupo:novo.grupo,sub:novo.sub,forma:novo.forma,fornecedor:novo.fornecedor,descricao:novo.descricao,sent:+t.valor>0?'rec':'pag'};}   // sent: a linha era entrada ou saída (a janela Favorecidos usa para oferecer só os grupos que servem)
async function concLancarSalvar(){const id=window._concLanc;const t=concTx(id);if(!t||t.conc_tipo)return closeModal();if(!$('#cl_valor'))return;const valor=moneyVal('cl_valor');if(!(valor>0))return toast('Informe o valor');
  if(concPdvTrava(t)&&grupoTipo($('#cl_grupo').value)==='receita'){closeModal();return toast(concPdvAviso(),7000);}   // a primeira venda do PDV chegou com a janela aberta
  const r=concNovoLanc(t,{data:$('#cl_data').value,valor,grupo:$('#cl_grupo').value,sub:$('#cl_sub').value,descricao:$('#cl_desc').value,fornecedor:$('#cl_forn').value,forma:$('#cl_forma').value});
  DB.lancamentos=DB.lancamentos||[];DB.lancamentos.push(r.novo);if($('#cl_aprender').checked)concAprender(t,r.novo);
  window._concLanc=null;t.conc_tipo=r.conc_tipo;t.conc_ref=r.conc_ref;t.conc_em=new Date().toISOString();delete concState.sel[id];save();closeModal();concRender();
  if(await concGravar([{id,conc_tipo:r.conc_tipo,conc_ref:r.conc_ref}]))toast('Lançado no DRE e conciliado');}

/* ----- Favorecidos aprendidos: lista, edição e exclusão do que a conciliação guardou em fin.concRegras -----
   chave = 'descrição da linha | nome que o banco informa' (favorecido) ou só 'descrição da linha' (linha sem nome no banco, ou regra geral antiga).
   A chave não muda: ela sai da linha do banco. O que se edita é o que o Flow propõe quando a linha aparecer de novo.
   sent = 'rec' | 'pag' (a linha que ensinou era entrada ou saída) · '?' = editada sem dar para saber. Regra antiga não tem o campo. */
/* sentidos em que cada chave aparece no extrato aberto: Map chave → {rec,pag} */
function concRegrasNoExtrato(){const m=new Map();const p=(k,rec)=>{if(!k)return;const o=m.get(k)||{};o[rec?'rec':'pag']=true;m.set(k,o);};
  ((concState.dados&&concState.dados.transacoes)||[]).forEach(t=>{const rec=+t.valor>0;p(concRegraChaveNome(t),rec);p(concRegraChave(t.descricao),rec);});return m;}
/* entrada ('rec') ou saída ('pag'): o que a linha que ensinou dizia; senão o extrato aberto; senão o tipo do grupo guardado; '' = não dá para saber */
function concRegraSentido(k,ext){const r=((DB.fin&&DB.fin.concRegras)||{})[k];if(!r||typeof r!=='object')return '';
  if(r.sent==='rec'||r.sent==='pag')return r.sent;
  const e=(ext||concRegrasNoExtrato()).get(k);if(e&&(!!e.rec)!==(!!e.pag))return e.rec?'rec':'pag';
  if(r.sent==='?'||(e&&e.rec&&e.pag))return '';
  return (DB.categorias||{})[r.grupo]?(grupoTipo(r.grupo)==='receita'?'rec':'pag'):'';}
function concRegrasLista(q){const rg=(DB.fin&&DB.fin.concRegras)||{};const n=lmNorm(q);const ext=concRegrasNoExtrato();
  return Object.keys(rg).filter(k=>rg[k]&&typeof rg[k]==='object'&&!Array.isArray(rg[k])).map(k=>{const r=rg[k];const i=k.indexOf(' | ');const nome=i>=0?k.slice(i+3):'';const linha=i>=0?k.slice(0,i):k;
      const cat=(DB.categorias||{})[r.grupo];const semCat=!cat||!concSubVale(r.grupo,r.sub||'');   // categoria apagada depois: o Flow deixa de tratar a regra como certeza
      const sent=concRegraSentido(k,ext);const contra=!!cat&&!!sent&&(grupoTipo(r.grupo)==='receita')!==(sent==='rec');   // grupo de receita em linha de saída (ou o contrário): o Flow não usa
      return {k,r,nome,linha,geral:!nome,semCat,sent,contra};})
    .filter(x=>!n||lmNorm([x.k,x.r.grupo,x.r.sub,x.r.fornecedor,x.r.descricao,x.r.forma].join(' ')).includes(n))
    .sort((a,b)=>(a.geral?1:0)-(b.geral?1:0)||(a.nome||a.linha).localeCompare(b.nome||b.linha,'pt-BR')||a.linha.localeCompare(b.linha,'pt-BR'));}
/* grava a edição. Recusa grupo que não existe, grupo do sentido errado e subcategoria que não é do grupo. o.sent = sentido conhecido na hora da edição ('' = não se sabe) */
function concRegraGravar(k,o){const rg=DB.fin&&DB.fin.concRegras;if(!k||!rg||!rg[k]||typeof rg[k]!=='object'||!o||!o.grupo||!(DB.categorias||{})[o.grupo])return false;
  const sent=o.sent==='rec'||o.sent==='pag'?o.sent:'';if(sent&&(grupoTipo(o.grupo)==='receita')!==(sent==='rec'))return false;
  const sub=String(o.sub||'');if(!concSubVale(o.grupo,sub))return false;
  rg[k]=Object.assign({},rg[k],{grupo:o.grupo,sub:subDoGrupo(o.grupo,sub),forma:String(o.forma||''),fornecedor:String(o.fornecedor||'').trim(),descricao:String(o.descricao||'').trim(),sent:sent||'?'});return true;}
function concRegraApagar(k){const rg=DB.fin&&DB.fin.concRegras;if(!k||!rg||!Object.prototype.hasOwnProperty.call(rg,k))return false;delete rg[k];return true;}
function concRegraCatTxt(r){return String(r.grupo||'sem grupo')+(r.sub?' › '+r.sub:'');}
function concRegrasRows(q){const L=concRegrasLista(q);window._concRg=L.map(x=>x.k);
  return L.length?L.map((x,i)=>{const nm=esc(String(x.nome||x.linha).toUpperCase());return `<div class="conc-rg"><div style="min-width:0"><div class="conc-rg-nome">${nm}</div>
      <div class="gp-mini">${x.geral?'qualquer linha “'+esc(x.linha)+'” sem favorecido próprio':'linha “'+esc(x.linha)+'”'}</div>
      <div class="gp-mini">${x.semCat?'<b style="color:var(--amber)">categoria não existe mais: '+esc(concRegraCatTxt(x.r))+'</b>':x.contra?'<b style="color:var(--amber)">'+esc(concRegraCatTxt(x.r))+' é de '+(x.sent==='rec'?'despesa e a linha é de entrada':'receita e a linha é de saída')+': o Flow não usa</b>':'<b>'+esc(concRegraCatTxt(x.r))+'</b>'}${x.r.forma?' · '+esc(x.r.forma):''}${x.r.fornecedor?' · '+esc(x.r.fornecedor):''}</div></div>
    <div class="conc-acoes"><button class="btn btn-ghost btn-sm" aria-label="Editar ${nm}" onclick="concRegraEditar(${i})">Editar</button><button class="btn btn-ghost btn-sm" aria-label="Excluir ${nm}" onclick="concRegraExcluir(${i})">Excluir</button></div></div>`;}).join('')
    :`<div style="padding:14px;color:var(--soft);font-size:13px">${lmNorm(q)?'Nada encontrado com essa busca.':'O Flow ainda não aprendeu nenhum favorecido. Quando você usa <b>Lançar</b> numa linha do banco com “Lembrar essa categoria” marcado, ela aparece aqui.'}</div>`;}
function concRegrasTotal(){const n=concRegrasLista('').length;const v=(window._concRg||[]).length;return n?(v===n?n+(n>1?' aprendidos':' aprendido'):v+' de '+n+' aprendidos'):'';}
function concRegrasAbrir(q){q=typeof q==='string'?q:'';window._concRgQ=q;window._concRgEd=null;const rows=concRegrasRows(q);
  modal(`<div class="modal-head"><h3>Favorecidos aprendidos</h3><button class="x" onclick="closeModal()">${icoX}</button></div><div class="modal-body">
    <div class="gp-mini" style="margin-bottom:10px">O que o Flow lembra de cada favorecido ou tipo de linha do banco. É daqui que sai o “já vi” da conciliação. Editar ou excluir vale para as próximas linhas: o que já foi lançado não muda.</div>
    <input class="input" id="conc_rg_q" value="${esc(q)}" aria-label="Buscar favorecido ou categoria" placeholder="Buscar favorecido ou categoria" oninput="concRegrasFiltra(this.value)" style="margin-bottom:8px">
    <div id="conc_rg_lista" style="max-height:46vh;overflow:auto;border:1px solid var(--line);border-radius:12px">${rows}</div>
    <div class="gp-mini" id="conc_rg_tot" style="margin-top:8px">${concRegrasTotal()}</div>
  </div><div class="modal-foot"><button class="btn btn-ghost" onclick="closeModal()">Fechar</button></div>`,true);}
function concRegrasFiltra(q){window._concRgQ=q;const el=$('#conc_rg_lista');if(!el)return;el.innerHTML=concRegrasRows(q);const tt=$('#conc_rg_tot');if(tt)tt.textContent=concRegrasTotal();}
function concRegraSubOpts(g,atual){const subs=ordPt((((DB.categorias||{})[g])||{}).subs||[]);if(!g)return '<option value="">Escolha o grupo primeiro</option>';if(!subs.length)return '<option value="">sem subcategoria</option>';
  return (subs.includes(atual)?'':'<option value="" selected>Escolha a subcategoria</option>')+subs.map(s=>`<option value="${esc(s)}" ${s===atual?'selected':''}>${esc(s)}</option>`).join('');}
function concRegraEditar(i){const k=(window._concRg||[])[i];const x=k?concRegrasLista('').find(y=>y.k===k):null;if(!x)return concRegrasAbrir(window._concRgQ);
  const r=x.r;const sent=x.sent;const rec=sent==='rec';const cats=DB.categorias||{};
  const todos=ordPt(Object.keys(cats));const doTipo=t=>todos.filter(g=>(grupoTipo(g)==='receita')===t);
  const grupos=sent?doTipo(rec):todos;const g0=grupos.includes(r.grupo)?r.grupo:'';
  const og=L=>L.map(g=>`<option value="${esc(g)}" ${g===g0?'selected':''}>${esc(g)}</option>`).join('');
  window._concRgEd=k;window._concRgSent=sent;
  modal(`<div class="modal-head"><h3>${x.geral?'Editar tipo de linha':'Editar favorecido'}</h3><button class="x" onclick="closeModal()">${icoX}</button></div><div class="modal-body">
    <div style="font-size:13px;margin-bottom:4px;overflow-wrap:anywhere"><b>${esc(String(x.nome||x.linha).toUpperCase())}</b></div>
    <div class="gp-mini" style="margin-bottom:10px">${x.geral?'Vale para qualquer linha “'+esc(x.linha)+'” que não tenha favorecido próprio.':'Vale para a linha “'+esc(x.linha)+'” com esse nome no banco.'}</div>
    ${x.semCat?`<div class="gp-mini" style="margin-bottom:10px;color:var(--amber)"><b>A categoria guardada (${esc(concRegraCatTxt(r))}) não existe mais.</b> Escolha a categoria certa para o Flow voltar a reconhecer.</div>`:''}
    ${x.contra?`<div class="gp-mini" style="margin-bottom:10px;color:var(--amber)"><b>A categoria guardada (${esc(concRegraCatTxt(r))}) é de ${rec?'despesa, e esta linha é de entrada':'receita, e esta linha é de saída'}.</b> O Flow não usa. Escolha um grupo de ${rec?'receita':'despesa'}.</div>`:''}
    ${sent?'':`<div class="gp-mini" style="margin-bottom:10px">O Flow não sabe se esta linha é de entrada ou de saída. Escolha grupo de despesa para dinheiro que sai e de receita para dinheiro que entra: o Flow só usa quando o grupo combina com a linha.</div>`}
    <div class="grid-2"><div class="field"><label for="crg_grupo">Grupo</label><select class="input" id="crg_grupo" onchange="concRegraSubs()">${g0?'':'<option value="" selected>Escolha o grupo</option>'}${sent?og(grupos):`<optgroup label="Despesa (dinheiro que sai)">${og(doTipo(false))}</optgroup><optgroup label="Receita (dinheiro que entra)">${og(doTipo(true))}</optgroup>`}</select></div><div class="field"><label for="crg_sub">Subcategoria</label><select class="input" id="crg_sub">${concRegraSubOpts(g0,r.sub||'')}</select></div></div>
    <div class="field"><label for="crg_desc">Descrição do lançamento</label><input class="input" id="crg_desc" value="${esc(r.descricao||'')}"></div>
    <div class="grid-2"><div class="field"><label for="crg_forn">${rec?'Cliente / origem':'Fornecedor'}</label><input class="input" id="crg_forn" value="${esc(r.fornecedor||'')}" list="crg_forn_lista"><datalist id="crg_forn_lista">${((DB.fin&&DB.fin.fornecedores)||[]).map(f=>`<option value="${esc(f.nome)}">`).join('')}</datalist></div><div class="field"><label for="crg_forma">Forma</label>${formaSelect(r.forma||'','',rec?'receber':'pagar').replace('<select ','<select id="crg_forma" ')}</div></div>
    <div class="gp-mini" style="margin-top:8px">Vale para as próximas linhas do banco. Os lançamentos já feitos continuam como estão.</div>
  </div><div class="modal-foot"><button class="btn btn-ghost" onclick="concRegrasAbrir(window._concRgQ)">Voltar</button><button class="btn btn-primary" onclick="concRegraSalvar()">Salvar</button></div>`,true);}
function concRegraSubs(){$('#crg_sub').innerHTML=concRegraSubOpts($('#crg_grupo').value,'');}
function concRegraSalvar(){const k=window._concRgEd;if(!$('#crg_grupo'))return;const rg=DB.fin&&DB.fin.concRegras;
  if(!k||!rg||!rg[k]){toast('Esse favorecido não está mais na lista');return concRegrasAbrir(window._concRgQ);}   // outra pessoa excluiu enquanto a janela estava aberta
  const g=$('#crg_grupo').value,sb=$('#crg_sub').value;
  if(!g||!(DB.categorias||{})[g])return toast('Escolha o grupo');
  if(!concSubVale(g,sb))return toast('Escolha a subcategoria');
  if(!concRegraGravar(k,{grupo:g,sub:sb,forma:$('#crg_forma').value,fornecedor:$('#crg_forn').value,descricao:$('#crg_desc').value,sent:window._concRgSent}))return toast('Esse grupo não serve para esta linha. Escolha outro.');
  window._concRgEd=null;save();concRender();concRegrasAbrir(window._concRgQ);toast('Favorecido atualizado');}
function concRegraExcluir(i){const k=(window._concRg||[])[i];const x=k?concRegrasLista('').find(y=>y.k===k):null;if(!x)return concRegrasFiltra(window._concRgQ||'');
  uxConfirma({titulo:'Excluir o que o Flow aprendeu?',texto:x.geral?'O Flow deixa de sugerir categoria para as linhas <b>'+esc(x.linha)+'</b> sem favorecido próprio. Os lançamentos já feitos não mudam.':'O Flow deixa de lembrar a categoria de <b>'+esc(x.nome.toUpperCase())+'</b>. Na próxima linha do banco para esse favorecido, ele volta a pedir a categoria. Os lançamentos já feitos não mudam.',sim:'Excluir',perigo:true},
    ()=>{if(!concRegraApagar(k))return concRegrasFiltra(window._concRgQ||'');save();concRender();concRegrasFiltra(window._concRgQ||'');toast('Favorecido excluído');});}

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
  el.innerHTML=`<div class="conc-lote"><span><b>${ids.length}</b> ${ids.length>1?'linhas marcadas':'linha marcada'}${ent?' · entradas <b class="num">'+fmtBRL(ent)+'</b>':''}${sai?' · saídas <b class="num">'+fmtBRL(sai)+'</b>':''}</span><span style="flex:1"></span><button class="btn btn-primary btn-sm" id="conc_lote_ok" onclick="concLote()">Conciliar e lançar</button>${concVariasPode()?`<button class="btn btn-ghost btn-sm" id="conc_varias_btn" onclick="concVarias()" title="Vários créditos do banco que são a mesma venda do dia (cada PIX, cada bandeira do cartão)">Casar com uma venda</button>`:''}<button class="btn btn-ghost btn-sm" onclick="concLoteIgnorar()">Ignorar</button><button class="btn btn-ghost btn-sm" onclick="concSelLimpar()">Limpar</button></div>`;}
/* plano do lote: sugestão do Flow vira conciliação; linha sem correspondência é lançada só quando a categoria é conhecida; o resto fica de fora */
function concLotePlano(){const pl={conc:[],atencao:[],lancar:[],fora:[]};const usadas=new Set();const pdvDesde=concPdvDesde();
  Object.keys(concState.sel).forEach(id=>{const t=concTx(id);if(!t||t.conc_tipo||concState.prob[id])return;
    const s0=concState.sug[id];const cv=s0&&concCandVivo(s0.c);const s=cv?Object.assign({},s0,{c:cv}):null;
    if(s0&&!s)return pl.fora.push({t,motivo:'o lançamento sugerido mudou'});
    if(s){if(!concCandLivre(s.c)||concFolhas(s.c).some(x=>usadas.has(x.ref)))return pl.fora.push({t,motivo:'a sugestão já foi usada'});if(!concIgual(s.c.valor,t.valor))return pl.fora.push({t,motivo:'o valor do lançamento sugerido mudou'});if(!concPodePagar(s.c))return pl.fora.push({t,motivo:'dar baixa pede a permissão "definir pagamentos"'});concFolhas(s.c).forEach(x=>usadas.add(x.ref));return (s.n>1||s.nome==='nao'||s.c.parcial?pl.atencao:pl.conc).push({t,s});}
    if(concState.pares[id])return pl.fora.push({t,motivo:'parece transferência entre contas'});
    if(concPdvTrava(t,pdvDesde))return pl.fora.push({t,motivo:'a receita entra pelo '+concPdvNome()+': case com as vendas do dia (Escolher, ou Casar com uma venda)'});
    const p=concLancPadrao(t);if(p.certo)pl.lancar.push({t,p});else pl.fora.push({t,motivo:p.origem==='palavra'?'categoria provável ('+p.sub+'): confirme uma vez pela linha':p.origem==='regra-geral'?'sem categoria conhecida para este favorecido':'sem categoria conhecida'});});
  return pl;}
function concLote(){const pl=concLotePlano();window._concLote=pl;const soma=a=>a.reduce((s,x)=>s+concAbs(x.t.valor),0);
  if(!pl.conc.length&&!pl.atencao.length&&!pl.lancar.length&&!pl.fora.length)return toast('Marque as linhas pendentes que quer conciliar');
  const cats=new Map();pl.lancar.forEach(x=>{const k=x.p.grupo+' › '+x.p.sub;const c=cats.get(k)||{n:0,v:0};c.n++;c.v+=concAbs(x.t.valor);cats.set(k,c);});
  const lin=(t,extra)=>`<div class="conc-lote-lin"><span>${fmtDataBR(t.data)} · ${esc(t.descricao||'')}${t.complemento?' · '+esc(t.complemento):''}${extra?' · <i>'+extra+'</i>':''}</span><b class="num">${fmtBRL(concAbs(t.valor))}</b></div>`;
  const lista=(a,f)=>a.slice(0,8).map(f).join('')+(a.length>8?`<div class="gp-mini" style="padding:4px 0">e mais ${a.length-8}</div>`:'');
  modal(`<div class="modal-head"><h3>Conciliar e lançar em lote</h3><button class="x" onclick="closeModal()">${icoX}</button></div><div class="modal-body" id="conc_lote_resumo">
    ${pl.conc.length?`<div class="conc-lote-bloco"><b>Conciliar com a sugestão do Flow: ${pl.conc.length} linha(s) · ${fmtBRL(soma(pl.conc))}</b><div class="gp-mini">Mesmo valor, uma opção só. Parcelas em aberto são dadas como pagas na data do banco.</div></div>`:''}
    ${pl.atencao.length?`<div class="conc-lote-bloco"><label style="display:flex;gap:8px;align-items:flex-start;cursor:pointer"><input type="checkbox" id="conc_lote_at" style="width:16px;height:16px;margin-top:2px"><span><b>Incluir também ${pl.atencao.length} sugestão(ões) que pedem conferência · ${fmtBRL(soma(pl.atencao))}</b><div class="gp-mini">Têm mais de uma opção com o mesmo valor, o nome no banco é diferente do fornecedor, ou completam uma venda já casada em parte. Sem marcar, ficam pendentes.</div></span></label>${lista(pl.atencao,x=>lin(x.t,esc(x.s.c.nome)+(x.s.c.parcial&&x.s.n<=1&&x.s.nome!=='nao'?', completa uma venda já casada em parte':x.s.nome==='nao'?', nome diferente':', '+x.s.n+' opções')))}</div>`:''}
    ${pl.lancar.length?`<div class="conc-lote-bloco"><b>Lançar no DRE e conciliar: ${pl.lancar.length} linha(s) · ${fmtBRL(soma(pl.lancar))}</b><div class="gp-mini">Um lançamento por linha, na categoria que o Flow já aprendeu.</div>${[...cats].map(([k,c])=>`<div class="conc-lote-lin"><span>${c.n} × ${esc(k)}</span><b class="num">${fmtBRL(c.v)}</b></div>`).join('')}</div>`:''}
    ${pl.fora.length?`<div class="conc-lote-bloco"><b style="color:var(--amber)">Ficam de fora: ${pl.fora.length} linha(s)</b><div class="gp-mini">Continuam pendentes. Lance uma vez pela linha para o Flow aprender a categoria.</div>${lista(pl.fora,x=>lin(x.t,esc(x.motivo)))}</div>`:''}
  </div><div class="modal-foot"><button class="btn btn-ghost" onclick="closeModal()">Cancelar</button><button class="btn btn-primary" id="conc_lote_confirma" onclick="concLoteAplicar(!!($('#conc_lote_at')||{}).checked)" ${pl.conc.length||pl.atencao.length||pl.lancar.length?'':'disabled'}>Confirmar</button></div>`,true);}
async function concLoteAplicar(comAtencao){const pl=window._concLote;if(!pl)return;window._concLote=null;const conc=pl.conc.concat(comAtencao?pl.atencao:[]);const itens=[];const agora=new Date().toISOString();const loteId=uid();
  const feito=[];   // o que o lote fez em cada linha: é só isso que o Desfazer o lote devolve
  conc.forEach(x=>{const t=concTx(x.t.id);const c=t&&!t.conc_tipo&&concCandVivo(x.s.c);if(!c||!concCandLivre(c)||!concIgual(c.valor,t.valor)||!concPodePagar(c))return;   // linha e lançamento resolvidos de novo: o resumo pode ter ficado aberto enquanto a nuvem trazia novidade
    const it=concAplicarLocal(t,c,null);t.conc_tipo=it.conc_tipo;t.conc_ref=it.conc_ref;t.conc_em=agora;itens.push({id:t.id,...it});feito.push({id:t.id,refs:concFolhas(c).map(f=>f.ref).sort().join(',')});});
  DB.lancamentos=DB.lancamentos||[];
  pl.lancar.forEach(x=>{const t=concTx(x.t.id);const p=x.p;if(!t||t.conc_tipo||concPdvTrava(t))return;const r=concNovoLanc(t,{data:t.data,valor:concAbs(t.valor),grupo:p.grupo,sub:p.sub,descricao:p.descricao,fornecedor:p.fornecedor,forma:p.forma});r.novo.fromLote=loteId;DB.lancamentos.push(r.novo);t.conc_tipo=r.conc_tipo;t.conc_ref=r.conc_ref;t.conc_em=agora;itens.push({id:t.id,conc_tipo:r.conc_tipo,conc_ref:r.conc_ref});feito.push({id:t.id,lanc:r.novo.id});});
  closeModal();if(!itens.length){concRender();return toast('Nada para conciliar: marque a caixa das sugestões que pedem conferência ou lance pela linha');}
  concState.sel={};concState.lote={id:loteId,ids:itens.map(i=>i.id),feito};save();concRender();   // uma gravação só para o lote inteiro
  if(await concGravar(itens))toast(itens.length+' linha(s) conciliadas de uma vez',5000);}
/* ----- várias linhas do banco para UMA venda: marca as entradas, escolhe a venda, grava tudo de uma vez ----- */
function concVariasIds(){return Object.keys(concState.sel||{}).filter(id=>{const t=concTx(id);return !!t&&!t.conc_tipo&&!(concState.prob||{})[id]&&+t.valor>0;});}
function concVariasPode(){return concVariasIds().length>1&&!Object.keys(concState.sel||{}).some(id=>{const t=concTx(id);return !!t&&!t.conc_tipo&&+t.valor<0;});}   // duas entradas pendentes ou mais, e nenhuma saída marcada
function concVariasSoma(){return +concVariasIds().reduce((s,id)=>s+concAbs(concTx(id).valor),0).toFixed(2);}
function concVariasOps(q){const txs=concVariasIds().map(concTx);if(!txs.length)return [];const soma=concVariasSoma();const ds=txs.map(t=>t.data).sort();const d0=ds[0],d1=ds[ds.length-1];const n=lmNorm(q);
  const txt=c=>lmNorm([c.nome,c.cat,c.lanc.forma,fmtBRL(Math.abs(c.valor)),String(Math.abs(c.valor)),fmtDataBR(c.data)].join(' '));
  return (concState.cands||[]).filter(c=>c.tipo==='lanc'&&c.rec&&c.valor>0&&concParteCabe(c.lanc)&&concCandLivre(c)&&(n?txt(c).includes(n):Math.min(concDias(c.data,d0),concDias(c.data,d1))<=45))
    .map(c=>({c,dif:+(soma-concAbs(c.valor)).toFixed(2),dd:Math.min(concDias(c.data,d0),concDias(c.data,d1))}))
    .sort((a,b)=>(Math.abs(a.dif)<0.011?0:1)-(Math.abs(b.dif)<0.011?0:1)||a.dd-b.dd||Math.abs(a.dif)-Math.abs(b.dif)).slice(0,n?80:40);}   // fecha o valor primeiro; depois a data mais perto; depois o valor mais perto
function concVariasRows(ops){
  return ops.length?ops.map((o,i)=>{const c=o.c;const ex=Math.abs(o.dif)<0.011;const falta=o.dif<0;const b=(txt,fim,cls,tit)=>`<button class="btn ${cls} btn-sm" onclick="concVariasAplicar(${i},${fim})" title="${tit}">${txt}</button>`;
      return `<div class="conc-op conc-v-op" style="grid-template-columns:minmax(0,1fr) auto"><div style="min-width:0"><div style="font-weight:600">${esc(c.nome)}</div><div class="gp-mini">${concDetalhe(c)}</div>
        <div class="gp-mini conc-dif">${c.parcial?'já casada com '+c.nPartes+' linha(s) · ':''}${ex?'<b style="color:var(--green)">as linhas marcadas fecham a venda</b>':falta?'<b style="color:var(--amber)">ainda ficam faltando '+fmtBRL(-o.dif)+'</b>':'<b style="color:var(--amber)">as linhas passam '+fmtBRL(o.dif)+' do que a venda vale</b>'} · ${esc(concDistTxt(o.dd))}</div></div>
        <div style="display:flex;flex-direction:column;align-items:flex-end;gap:6px"><div class="num" style="font-weight:600;white-space:nowrap;color:${ex?'var(--green)':'var(--amber)'}">${fmtBRL(Math.abs(c.valor))}</div>
          <div style="display:flex;gap:6px;flex-wrap:wrap;justify-content:flex-end">${ex?b('Casar',false,'btn-primary','As linhas fecham o valor da venda'):falta?b('Casar em parte',false,'btn-primary','A venda continua aberta pelo que resta: outras linhas do banco ainda vão completar')+b('Casar e fechar',true,'btn-ghost','O que falta não passa pelo banco (taxa, dinheiro): a venda fica fechada'):b('Casar assim mesmo',false,'btn-ghost','A venda fica fechada com o banco a mais')}</div></div></div>`;}).join('')
    :'<div style="padding:14px;color:var(--soft);font-size:13px" id="conc_v_vazio">Nenhuma venda à vista em aberto perto dessas datas. Busque pelo nome, pela forma de pagamento ou pelo valor. Venda parcelada (com vencimento) se concilia linha a linha.</div>';}
function concVarias(){const ids=concVariasIds();if(ids.length<2)return toast('Marque ao menos duas entradas do banco que sejam da mesma venda');
  if(!concVariasPode())return toast('Desmarque as saídas: aqui só entram créditos do banco');
  window._concVOps=concVariasOps('');const soma=concVariasSoma();const ds=ids.map(id=>concTx(id).data).sort();const quando=ds[0]===ds[ds.length-1]?fmtDataBR(ds[0]):fmtDataBR(ds[0])+' a '+fmtDataBR(ds[ds.length-1]);
  modal(`<div class="modal-head"><h3>Casar várias linhas com uma venda</h3><button class="x" onclick="closeModal()">${icoX}</button></div><div class="modal-body">
    <div class="conc-soma" style="margin-bottom:10px"><div><span>Linhas marcadas</span><b class="num">${ids.length}</b></div><div><span>Soma no banco</span><b class="num" id="conc_v_soma">${fmtBRL(soma)}</b></div><div><span>Data no banco</span><b>${quando}</b></div></div>
    <input class="input" id="conc_v_q" placeholder="Buscar a venda por nome, forma de pagamento, data ou valor" oninput="concVariasFiltra(this.value)" style="margin-bottom:8px">
    <div id="conc_v_ops" style="max-height:46vh;overflow:auto;border:1px solid var(--line);border-radius:12px">${concVariasRows(window._concVOps)}</div>
    <div class="gp-mini" style="margin-top:8px">Aparecem as vendas à vista até 45 dias de distância: primeiro a que fecha com a soma, depois a data mais perto. O valor mostrado é o que a venda vale no banco (já sem a taxa do meio de recebimento) ou o que ainda resta dela. Nada muda no DRE: as linhas só ficam ligadas à venda.</div>
  </div><div class="modal-foot"><button class="btn btn-ghost" onclick="closeModal()">Cancelar</button></div>`,true);}
function concVariasFiltra(q){window._concVOps=concVariasOps(q);const el=$('#conc_v_ops');if(el)el.innerHTML=concVariasRows(window._concVOps);}
async function concVariasAplicar(i,fechar){const o=(window._concVOps||[])[i];if(!o)return;window._concVOps=null;const c=concCandVivo(o.c);
  if(!c||c.tipo!=='lanc'||!concParteCabe(c.lanc)||!concCandLivre(c)){closeModal();concRender();return toast('Essa venda mudou ou já foi conciliada. Confira de novo.');}
  const l=c.lanc;const itens=[];const feito=[];const agora=new Date().toISOString();const loteId=uid();
  concVariasIds().forEach(id=>{const t=concTx(id);if(!t||t.conc_tipo)return;   // linha resolvida de novo: a janela pode ter ficado aberta enquanto a nuvem trazia novidade
    const it=concAplicarLocal(t,c,{campo:'parte'});t.conc_tipo=it.conc_tipo;t.conc_ref=it.conc_ref;t.conc_em=agora;itens.push({id:t.id,conc_tipo:it.conc_tipo,conc_ref:it.conc_ref});feito.push({id:t.id,refs:l.id});});
  closeModal();if(!itens.length){concRender();return toast('Nenhuma das linhas marcadas está pendente');}
  if(fechar&&concRestante(l)>0.011)l.concFim=true;
  concState.sel={};concState.lote={id:loteId,ids:itens.map(x=>x.id),feito};save();concRender();   // uma gravação só; "Desfazer o lote" solta as linhas
  if(await concGravar(itens))toast(itens.length+' linha(s) casadas com '+concItemNome({lanc:l,idx:null})+(concAberta(l)?' · resta '+fmtBRL(concRestante(l)):' · venda fechada'),6000);}
async function concLoteIgnorar(){const ids=Object.keys(concState.sel).filter(id=>{const t=concTx(id);return t&&!t.conc_tipo;});if(!ids.length)return;
  uxConfirma({titulo:'Ignorar '+ids.length+' linha(s)?',texto:'Elas saem das pendentes e não entram no DRE. Dá para desfazer uma a uma em Ignoradas.',sim:'Ignorar'},async()=>{ids.forEach(id=>{const t=concTx(id);t.conc_tipo='ignorado';t.conc_ref='';});concState.sel={};concRender();await concGravar(ids.map(id=>({id,conc_tipo:'ignorado',conc_ref:''})));});}
/* desfaz o último lote inteiro: o que foi lançado por ele sai do DRE, o que ele pagou volta a ficar em aberto */
async function concLoteDesfazer(){const L=concState.lote;if(!L)return;
  uxConfirma({titulo:'Desfazer o lote?',texto:'As '+L.ids.length+' linha(s) voltam para pendentes. Os lançamentos criados pelo lote saem do DRE e as parcelas que ele pagou voltam a ficar em aberto. O que foi mexido depois do lote fica como está.',sim:'Desfazer o lote',perigo:true},async()=>{const ids=[];let mexidas=0;const ix=concIndiceFlow();
    (L.feito||[]).forEach(f=>{const t=concTx(f.id);if(!t||!t.conc_tipo||t.conc_tipo==='ignorado')return;const its=ix.get(f.id)||[];
      const igual=f.lanc?(its.length===1&&its[0].lanc.id===f.lanc&&its[0].lanc.fromLote===L.id):(its.map(x=>x.idx==null?x.lanc.id:x.lanc.id+'#'+x.idx).sort().join(',')===f.refs);
      if(!igual){mexidas++;return;}   // desfeita e refeita à mão depois do lote: não é mais do lote
      concDesfazerLocal(t,{excluir:!!f.lanc});ids.push(f.id);});
    concState.lote=null;save();concRender();if(ids.length&&await concDesgravar(ids))toast(ids.length+' linha(s) voltaram para pendentes'+(mexidas?' · '+mexidas+' foram mexidas depois do lote e ficaram como estão':''),6000);else if(!ids.length)toast('Nada do lote estava como ele deixou: nada foi desfeito');});}
