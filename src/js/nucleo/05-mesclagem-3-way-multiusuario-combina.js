/* ===== Mesclagem 3-way (multiusuário: combina edições em vez de sobrescrever) ===== */
function _cloneDB(o){try{return JSON.parse(JSON.stringify(o));}catch(e){return o;}}
function _eq(a,b){return JSON.stringify(a)===JSON.stringify(b);}
/* Igualdade que ignora a ordem das chaves e as chaves com undefined: o jsonb do Postgres devolve os objetos com as
   chaves reordenadas, e aí _eq dá "diferente" para o mesmo dado. Usada no salvamento para reconhecer a própria gravação. */
function _igualDado(a,b){
  if(a===b)return true;
  if(!a||!b||typeof a!=='object'||typeof b!=='object')return false;
  const aa=Array.isArray(a);if(aa!==Array.isArray(b))return false;
  if(aa){if(a.length!==b.length)return false;for(let i=0;i<a.length;i++)if(!_igualDado(a[i],b[i]))return false;return true;}
  const ka=Object.keys(a).filter(k=>a[k]!==undefined),kb=Object.keys(b).filter(k=>b[k]!==undefined);
  if(ka.length!==kb.length)return false;
  for(const k of ka){if(!Object.prototype.hasOwnProperty.call(b,k)||!_igualDado(a[k],b[k]))return false;}
  return true;}
function _isRec(v){return v&&typeof v==='object'&&!Array.isArray(v)&&('id' in v);}
function _isIdMap(o){if(!o||typeof o!=='object'||Array.isArray(o))return false;const v=Object.values(o);return v.length>0&&v.every(_isRec);}
function _mergeArr(base,mine,theirs){ // arrays de {id}: união por id (só-meu/só-dele preservados; ambos-mudaram o mesmo registro → campo a campo, #278)
  const map=a=>{const m={};(a||[]).forEach(x=>{if(x&&x.id!=null)m[String(x.id)]=x;});return m;};
  const b=map(base),mi=map(mine),th=map(theirs),pick={};
  new Set([...Object.keys(b),...Object.keys(mi),...Object.keys(th)]).forEach(k=>{const iB=k in b,iM=k in mi,iT=k in th;
    if(iM&&iT)pick[k]=_eq(mi[k],b[k])?th[k]:_eq(th[k],b[k])?mi[k]:_mergeRegistro(b[k],mi[k],th[k]);
    else if(iM&&!iT){if(!(iB&&_eq(mi[k],b[k])))pick[k]=mi[k];}      // ele apagou e eu não mexi → some; senão mantém o meu
    else if(!iM&&iT){if(!(iB&&_eq(th[k],b[k])))pick[k]=th[k];}});   // eu apaguei e ele não mexeu → some; senão mantém o dele
  // ordem: a da nuvem (dele) primeiro, depois o que só eu tenho. A nuvem vira a base da próxima gravação; com os meus
  // novos no fim, a diferença dessa gravação é um remendo pequeno. Na ordem antiga (meus primeiro) a lista inteira ia
  // como 'set' depois de toda mescla em que os dois lados incluíram registros (#86, medida de 20/12/2026).
  const out=[],seen=new Set();
  (theirs||[]).forEach(x=>{const k=x&&x.id!=null&&String(x.id);if(k&&(k in pick)&&!seen.has(k)){out.push(pick[k]);seen.add(k);}});
  (mine||[]).forEach(x=>{const k=x&&x.id!=null&&String(x.id);if(k&&(k in pick)&&!seen.has(k)){out.push(pick[k]);seen.add(k);}});
  return out;
}
/* listas sem id (ex.: itens da ordem de produção): se só um lado mexeu, vale esse lado; se os dois mexeram, parte do meu,
   tira o que ele apagou e acrescenta o que ele incluiu. Antes era união pura: item apagado aqui voltava a cada mescla. */
function _mergeUnion(base,mine,theirs){mine=mine||[];theirs=theirs||[];const b=Array.isArray(base)?base:[];
  if(_eq(mine,b))return theirs;if(_eq(theirs,b))return mine;
  const tem=(arr,x)=>arr.some(y=>_eq(y,x));
  const out=mine.filter(x=>!(tem(b,x)&&!tem(theirs,x)));
  theirs.forEach(x=>{if(!tem(b,x)&&!tem(out,x))out.push(x);});return out;}
/* Saldo de estoque (#255): é contador, não valor. Se os dois aparelhos mexeram no mesmo produto, o saldo final é o do
   servidor mais a diferença que eu fiz, armazém por armazém (antes vencia o registro inteiro de um lado e o ajuste do
   outro sumia). Os demais campos do produto: vence, campo a campo, quem mudou (o meu, se os dois mudaram). */
function _temSaldo(r){return !!(r&&typeof r==='object'&&('estoqueAtual' in r||(r.estoquePor&&typeof r.estoquePor==='object')));}
function _saldoPor(r){if(!r)return {};if(r.estoquePor&&typeof r.estoquePor==='object'&&!Array.isArray(r.estoquePor))return r.estoquePor;return {principal:+r.estoqueAtual||0};}
function _mergeRegSaldo(b,m,t){
  const out=_mergeCampos(b,m,t);
  const pB=_saldoPor(b),pM=_saldoPor(m),pT=_saldoPor(t),por={},r3=v=>Math.round(v*1000)/1000;
  new Set([...Object.keys(pB),...Object.keys(pM),...Object.keys(pT)]).forEach(a=>{const v=r3((+pT[a]||0)+(+pM[a]||0)-(+pB[a]||0));if(v||a==='principal')por[a]=v;});
  if(m.estoquePor||t.estoquePor)out.estoquePor=por;
  out.estoqueAtual=r3(Object.values(por).reduce((s,v)=>s+(+v||0),0));
  return out;}
/* Registro com id que os dois lados mudaram (#278): mescla CAMPO A CAMPO, não o registro inteiro. Cada campo fica com o
   lado que o mudou em relação à base; se os dois mudaram o mesmo campo, vence o meu. Campo que um lado apagou e o outro
   editou: fica a edição. Campo aninhado (objeto ou lista dentro do registro, ex.: ingredientes da ficha) é UM valor só:
   se os dois lados o mudaram, vence o meu inteiro, sem entrar nele (conservador: não mistura listas sem id nem cria
   combinação que ninguém digitou). Sem base do registro (os dois criaram o mesmo id) ou tipo diferente: vence o meu.
   Registro com saldo de estoque: o saldo soma (_mergeRegSaldo, #255). */
function _isObjPlano(v){return !!v&&typeof v==='object'&&!Array.isArray(v);}
function _mergeRegistro(b,m,t){
  if(!_isObjPlano(b)||!_isObjPlano(m)||!_isObjPlano(t))return m;
  if(_temSaldo(m)&&_temSaldo(t)&&_temSaldo(b))return _mergeRegSaldo(b,m,t);
  return _mergeCampos(b,m,t);}
function _mergeCampos(base,mine,theirs){ // campo a campo, cada campo é um valor atômico (os dois mudaram → meu)
  base=base||{};const out={};
  new Set([...Object.keys(base),...Object.keys(mine),...Object.keys(theirs)]).forEach(k=>{const iB=k in base,iM=k in mine,iT=k in theirs;
    if(iM&&iT)out[k]=_eq(mine[k],base[k])?theirs[k]:mine[k];
    else if(iM&&!iT){if(!(iB&&_eq(mine[k],base[k])))out[k]=mine[k];}
    else if(!iM&&iT){if(!(iB&&_eq(theirs[k],base[k])))out[k]=theirs[k];}});
  return out;}
function _mergeObj(base,mine,theirs,atomic){
  base=base||{};const out={};
  new Set([...Object.keys(base),...Object.keys(mine),...Object.keys(theirs)]).forEach(k=>{const iB=k in base,iM=k in mine,iT=k in theirs;
    if(iM&&iT)out[k]=atomic?(_eq(mine[k],base[k])?theirs[k]:_eq(theirs[k],base[k])?mine[k]:_mergeRegistro(base[k],mine[k],theirs[k])):merge3(base[k],mine[k],theirs[k]);
    else if(iM&&!iT){if(!(iB&&_eq(mine[k],base[k])))out[k]=mine[k];}
    else if(!iM&&iT){if(!(iB&&_eq(theirs[k],base[k])))out[k]=theirs[k];}});
  return out;
}
function merge3(base,mine,theirs){
  if(mine===undefined)return theirs; if(theirs===undefined)return mine;
  const mo=mine&&typeof mine==='object',to=theirs&&typeof theirs==='object';
  if(!mo||!to||Array.isArray(mine)!==Array.isArray(theirs))return _eq(mine,base)?theirs:mine; // folha/scalar: meu se mudei, senão dele
  if(Array.isArray(mine))return (mine.every(_isRec)&&theirs.every(_isRec))?_mergeArr(base,mine,theirs):_mergeUnion(base,mine,theirs);
  return _mergeObj(base,mine,theirs,_isIdMap(mine)||_isIdMap(theirs));
}
/* ---- Diferença do salvar, em modo sombra (#393, parte de #86) ----
   Cada gravação ainda manda o `dados` inteiro (MB em restaurante com um ano de livro de estoque). A virada para mandar só
   o que mudou usa a função do banco em supabase/salvar-parcial.sql (aplicada em 21/12/2026), que reaplica este patch,
   e só acontece com a chave ligada no aparelho (parcialLigado, ver "Salvar parcial: a virada" abaixo). Desligada, o
   app só MEDE: a cada gravação boa calcula o patch entre a base (o que a nuvem tinha) e o que foi enviado e soma o
   tamanho no aparelho (difMedir).
   Formato v1, recursivo:
     {t:'set',v}              troca o valor inteiro (folha, lista sem id, tipo mudou, lista que não dá para remendar)
     {t:'del'}                a chave sumiu do objeto
     {t:'obj',k:{chave:p}}    objeto (inclusive mapa por id, como DB.insumos): só as chaves que mudaram
     {t:'arr',put:[r],del:[id]}  lista de {id} (DB.lancamentos, DB.estoqueMov): os apagados saem, os alterados trocam
                              no lugar e os novos entram no fim. Se a ordem final não sair assim (inserção no meio,
                              reordenação, id repetido, item sem id), vira 'set'.
   Sem mudança: null. A garantia, que os testes conferem, é _igualDado(difAplicar(base,diferenca(base,atual)),atual).
   Chave com undefined conta como ausente (o JSON.stringify do envio a descarta). */
function _difTipo(v){return v===null||typeof v!=='object'?'f':Array.isArray(v)?'a':'o';}
function _difIds(arr){const s=new Set();for(const x of arr){if(!_isRec(x)||x.id==null)return null;const k=String(x.id);if(s.has(k))return null;s.add(k);}return s;}
function diferenca(base,atual){ // uma passada só: cada valor é comparado uma vez
  if(atual===undefined)return base===undefined?null:{t:'del'};
  const tb=_difTipo(base),ta=_difTipo(atual);
  if(tb!==ta)return {t:'set',v:atual};
  if(ta==='f')return base===atual?null:{t:'set',v:atual};
  if(ta==='a'){const p=_difArr(base,atual);if(p)return (p.put.length||p.del.length)?p:null;return _igualDado(base,atual)?null:{t:'set',v:atual};}
  const k={};let n=0;
  Object.keys(atual).forEach(c=>{if(atual[c]===undefined)return;
    const p=base[c]===undefined?{t:'set',v:atual[c]}:diferenca(base[c],atual[c]);if(p){k[c]=p;n++;}});
  Object.keys(base).forEach(c=>{if(base[c]!==undefined&&atual[c]===undefined){k[c]={t:'del'};n++;}});
  return n?{t:'obj',k}:null;}
// registro igual: o JSON.stringify nativo resolve o caso comum (a base é o que este aparelho enviou, mesma ordem de
// chaves); só quando o texto difere (base relida do jsonb, chaves reordenadas) cai na comparação sem ordem
function _difIgual(a,b){return JSON.stringify(a)===JSON.stringify(b)||_igualDado(a,b);}
function _difArr(base,atual){ // null = não dá para remendar (quem chama decide entre igual e 'set')
  if(!atual.length)return null;                                   // lista vazia: 'set' é menor e mais simples
  const ids=_difIds(atual);if(!ids)return null;
  const idsB=_difIds(base);if(!idsB)return null;
  const porId={};base.forEach(x=>{porId[String(x.id)]=x;});
  const fica=base.filter(x=>ids.has(String(x.id))),del=base.filter(x=>!ids.has(String(x.id))).map(x=>x.id),put=[];
  for(let i=0;i<atual.length;i++){const x=atual[i],c=String(x.id);
    if(i<fica.length){if(String(fica[i].id)!==c)return null;      // ordem mudou: não dá para remendar
      if(!_difIgual(porId[c],x))put.push(x);}
    else{if(idsB.has(c))return null;put.push(x);}}               // novo que não está no fim
  return {t:'arr',put,del};}
function difAplicar(base,p){ // reaplica o patch (o mesmo que a função do banco faz); não altera a base
  if(!p)return base;
  if(p.t==='set')return p.v;
  if(p.t==='obj'){const out=Object.assign({},_difTipo(base)==='o'?base:{});
    Object.keys(p.k).forEach(c=>{const q=p.k[c];if(q.t==='del')delete out[c];else out[c]=difAplicar(out[c],q);});return out;}
  if(p.t==='arr'){const del=new Set((p.del||[]).map(String)),put={};(p.put||[]).forEach(x=>{put[String(x.id)]=x;});
    const out=[],usado=new Set();
    (Array.isArray(base)?base:[]).forEach(x=>{const c=String(x&&x.id);if(del.has(c))return;if(c in put){out.push(put[c]);usado.add(c);}else out.push(x);});
    (p.put||[]).forEach(x=>{if(!usado.has(String(x.id)))out.push(x);});return out;}
  return base;}
/* ---- Texto do jsonb e impressão digital do salvar parcial (#475) ----
   O banco só aplica o patch se o resultado for exatamente o que o app quis gravar: o app manda o SHA-256 do resultado
   esperado e a função do banco compara com o SHA-256 do que montou. Base diferente da nuvem ou patch mal aplicado
   dão impressão diferente, e aí nada é gravado (o app manda o JSON inteiro, como hoje). Para as duas impressões
   baterem, jsonbTexto(v) escreve o valor do jeito que o Postgres escreve dados::text: chaves ordenadas pelo tamanho
   em bytes e depois pelos bytes, ", " e ": " entre os itens, números por extenso (sem expoente) e o resto como o
   JSON.stringify. Conferido byte a byte contra o dados real do maior restaurante (5,2 milhões de caracteres) em 21/12.
   Chave com undefined não entra (o envio também a descarta). Nada chama isto no envio ainda. */
const _JT_NASCII=/[^\x00-\x7f]/,_jtEnc=(typeof TextEncoder!=='undefined')?new TextEncoder():null;
function _jtBytes(s){let n=0;for(const car of s){const c=car.codePointAt(0);n+=c<0x80?1:c<0x800?2:c<0x10000?3:4;}return n;}
function _jtChave(a,b){ // ordem do jsonb: tamanho em bytes UTF-8, depois os bytes (= a ordem dos code points)
  if(!_JT_NASCII.test(a)&&!_JT_NASCII.test(b))return a.length-b.length||(a<b?-1:a>b?1:0);
  const d=_jtBytes(a)-_jtBytes(b);if(d)return d;
  const ca=Array.from(a,car=>car.codePointAt(0)),cb=Array.from(b,car=>car.codePointAt(0));
  for(let i=0;i<Math.min(ca.length,cb.length);i++)if(ca[i]!==cb[i])return ca[i]-cb[i];
  return ca.length-cb.length;}
function _jtNum(n){
  if(!isFinite(n))return 'null';
  let s=String(n);if(s==='-0')s='0';
  if(s.indexOf('e')<0)return s;
  const neg=s[0]==='-';if(neg)s=s.slice(1);                       // expoente → por extenso, como o numeric do Postgres
  const pe=s.split('e'),e=+pe[1],pm=pe[0].split('.'),alg=pm[0]+(pm[1]||''),pos=pm[0].length+e;
  const out=pos<=0?'0.'+'0'.repeat(-pos)+alg:pos>=alg.length?alg+'0'.repeat(pos-alg.length):alg.slice(0,pos)+'.'+alg.slice(pos);
  return (neg?'-':'')+out;}
function jsonbTexto(v){
  if(v===null)return 'null';
  const t=typeof v;
  if(t==='number')return _jtNum(v);
  if(t==='boolean')return v?'true':'false';
  if(t==='string')return JSON.stringify(v);
  if(Array.isArray(v)){let o='[';for(let i=0;i<v.length;i++){if(i)o+=', ';const x=v[i];o+=(x===undefined||typeof x==='function')?'null':jsonbTexto(x);}return o+']';}
  const ks=Object.keys(v).filter(k=>v[k]!==undefined&&typeof v[k]!=='function');
  if(ks.length>1)ks.sort(_jtChave);
  let o='{';for(let i=0;i<ks.length;i++){if(i)o+=', ';o+=JSON.stringify(ks[i])+': '+jsonbTexto(v[ks[i]]);}
  return o+'}';}
async function flowHash(v){ // SHA-256 (hex) do jsonbTexto; null se o navegador não tem crypto.subtle (aí vai o JSON inteiro)
  try{if(typeof crypto==='undefined'||!crypto.subtle||!_jtEnc)return null;
    const b=await crypto.subtle.digest('SHA-256',_jtEnc.encode(jsonbTexto(v)));
    return Array.from(new Uint8Array(b),x=>x.toString(16).padStart(2,'0')).join('');}catch(_){return null;}}
/* Medida no aparelho: soma do dia (gravações, KB do inteiro e do patch, tempo do cálculo, quais chaves caíram em 'set'
   grande) e as 10 últimas gravações. No primeiro salvamento bom de um dia novo, o dia anterior vai para app_erros com
   origem 'salvar-medida' (uma linha por aparelho e dia); o Flow Observa ignora essa origem. Nunca atrapalha o salvar. */
const DIF_MED_ORIGEM='salvar-medida';
function difMedChave(){return 'flow_dif_med_'+((ORG&&ORG.id)||'x');}
function difMedir(base,enviado){try{
  if(!base||!enviado||typeof base!=='object')return;
  const t0=performance.now();const p=diferenca(base,enviado);const ms=performance.now()-t0;
  const kbI=JSON.stringify(enviado).length/1024,kbP=p?JSON.stringify(p).length/1024:0;
  const dia=new Date().toISOString().slice(0,10);
  const m=difMedDia(dia);
  const r=v=>Math.round(v*10)/10;
  m.n++;m.kbInteiro=r(m.kbInteiro+kbI);m.kbPatch=r(m.kbPatch+kbP);m.kbPatchMax=Math.max(m.kbPatchMax,r(kbP));m.msSoma=r(m.msSoma+ms);m.msMax=Math.max(m.msMax,r(ms));
  if(p&&p.t==='obj')Object.keys(p.k).forEach(c=>{const q=p.k[c];if(q.t==='set'&&JSON.stringify(q.v).length>50*1024){m.setGrande[c]=(m.setGrande[c]||0)+1;
    const mot=c+':'+_difArrMotivo(base[c],enviado[c]);m.setMotivo=m.setMotivo||{};m.setMotivo[mot]=(m.setMotivo[mot]||0)+1;}});
  m.ult=m.ult.concat([[Math.round(kbI),r(kbP),Math.round(ms)]]).slice(-10);
  localStorage.setItem(difMedChave(),JSON.stringify(m));}catch(_){}}
/* A medida do dia no aparelho. No primeiro uso de um dia novo, o dia anterior vai para app_erros (uma vez). */
function difMedDia(dia){
  let m=null;try{m=JSON.parse(localStorage.getItem(difMedChave()));}catch(_){}
  if(m&&m.dia&&m.dia!==dia&&(m.n||(m.base&&m.base.n)||(m.parcial&&m.parcial.n))){errRegistrar('Medida do salvar parcial (modo sombra) '+m.dia,DIF_MED_ORIGEM,JSON.stringify(m));m=null;}
  if(!m||m.dia!==dia){m={dia,n:0,kbInteiro:0,kbPatch:0,kbPatchMax:0,msSoma:0,msMax:0,setGrande:{},ult:[]};
    try{localStorage.setItem(difMedChave(),JSON.stringify(m));}catch(_){}} // o dia anterior já foi: não manda de novo
  return m;}
/* Por que uma lista caiu em 'set' (só para a medida): a lista de {id} não deu para remendar. */
function _difArrMotivo(base,atual){try{
  if(!Array.isArray(atual)||!Array.isArray(base))return 'tipo';
  if(!atual.length)return 'vazia';
  if(atual.some(x=>!_isRec(x)||x.id==null)||base.some(x=>!_isRec(x)||x.id==null))return 'sem-id';
  if(!_difIds(atual)||!_difIds(base))return 'id-repetido';
  const ids=_difIds(atual),idsB=_difIds(base),fica=base.filter(x=>ids.has(String(x.id)));
  for(let i=0;i<atual.length;i++){const c=String(atual[i].id);if(i<fica.length){if(String(fica[i].id)!==c)return 'ordem';}else if(idsB.has(c))return 'ordem';}
  return 'outro';}catch(_){return 'erro';}}
/* ---- Conferência da base, em modo sombra (#475, item 2 do "Antes de aplicar") ----
   O salvar parcial manda só a diferença contra CLOUD_BASE e o banco a aplica sobre o dados da versão CLOUD_TS. Só é
   seguro se CLOUD_BASE for exatamente aquela versão. Uma vez por dia e aparelho, depois de uma gravação boa, com a aba
   visível e rede boa, o app relê a nuvem e compara. Se outra gravação entrou no meio (atualizado_em mudou), não
   compara e tenta de novo mais tarde (até 3 vezes no dia). O resultado entra na medida do dia (salvar-medida):
   base.n (comparou), ok, dif (diferente, com as chaves de 1º nível que diferem), mudou, erro. Só lê; nada grava. */
const BASE_CONF_TENTATIVAS=3;
function baseConferirAgendar(){try{
  if(!CLOUD||!sb||!ORG||!CLOUD_TS||!CLOUD_BASE)return;
  const dia=new Date().toISOString().slice(0,10),m=difMedDia(dia),b=m.base||{};
  if(b.n||(b.tent||0)>=BASE_CONF_TENTATIVAS)return;              // já comparou hoje, ou desistiu
  if(document.visibilityState!=='visible'||navigator.onLine===false)return;
  const c=navigator.connection||{};if(c.saveData||(c.effectiveType&&c.effectiveType!=='4g'))return; // baixa o dados inteiro
  clearTimeout(window._baseConfT);window._baseConfT=setTimeout(()=>baseConferir(),5000);}catch(_){}}
async function baseConferir(ler){ // ler(orgId) → {data,error}; o padrão lê pelo sb (o teste passa outro)
  ler=ler||(id=>sb.from('organizacoes').select('atualizado_em,dados').eq('id',id).maybeSingle());
  if(!CLOUD||!ORG||!CLOUD_TS||!CLOUD_BASE||_CLOUD_VOO||document.visibilityState!=='visible')return;
  const org=ORG.id,ts=CLOUD_TS,base=CLOUD_BASE,dia=new Date().toISOString().slice(0,10);
  const anota=f=>{try{if(!ORG||ORG.id!==org)return;const m=difMedDia(dia);m.base=m.base||{n:0,ok:0,dif:0,mudou:0,erro:0,tent:0};
    m.base.tent=(m.base.tent||0)+1;f(m.base);localStorage.setItem(difMedChave(),JSON.stringify(m));}catch(_){}};
  let res;try{res=await ler(org);}catch(_){anota(b=>{b.erro++;});return;}
  if(!res||res.error||!res.data){anota(b=>{b.erro++;});return;}
  if(res.data.atualizado_em!==ts){anota(b=>{b.mudou++;});return;} // outra gravação entrou: comparar não diz nada
  const nuvem=res.data.dados||{};
  if(_igualDado(base,nuvem)){anota(b=>{b.n++;b.ok++;});return;}
  let chaves=[];try{const p=diferenca(nuvem,base);chaves=p&&p.t==='obj'?Object.keys(p.k).slice(0,8):['(raiz)'];}catch(_){}
  anota(b=>{b.n++;b.dif++;b.chaves=chaves;});}
/* ===== Falha ao salvar na nuvem: registro (#255) =====
   Antes, uma gravação que falhava só mostrava "Sem conexão · salvo neste aparelho" e não deixava rastro: não dava para
   saber se foi rede, tempo esgotado, login vencido ou tamanho. Agora cada falha guarda no aparelho a mensagem e o
   contexto (tamanho do que ia, tempo, tentativa, rede, aba visível) e vai para app_erros no próximo salvamento que der
   certo, quando há conexão com certeza. Repetições da mesma falha viram um contador. Nada de dado do restaurante. */
function salvarFalhaChave(){return 'flow_salvar_falha_'+((ORG&&ORG.id)||'x');}
/* O que estava esperando para ir à nuvem quando a gravação caiu: só a coleção e a quantidade de registros (ex.:
   {"estoqueMov":2,"insumos":2}), nunca o conteúdo. Sem isso não dava para responder se uma falha antiga levou embora
   um lançamento (31/12/2026). null = sem base para comparar; {} = nada mudou. */
function salvarFalhaPend(){try{
  const p=diferenca(CLOUD_BASE,DB);if(!p)return {};if(p.t!=='obj')return null;
  const n=x=>x.t==='arr'?x.put.length+x.del.length:x.t==='obj'?Object.keys(x.k).length:1;
  const l=Object.keys(p.k).map(c=>[c.slice(0,24),n(p.k[c])]).sort((a,b)=>b[1]-a[1]),out=Object.fromEntries(l.slice(0,8));
  if(l.length>8)out.outras=l.length-8;return out;}catch(_){return null;}}
function salvarFalhaReg(etapa,err,ms,att,status){try{
  const e=err||{};
  const msg='Salvar na nuvem falhou ('+etapa+'): '+String(e.message||e.msg||e||'sem mensagem').slice(0,200)+(e.code?' [código '+e.code+']':'')+(status?' [HTTP '+status+']':'');
  let kb=null;try{kb=Math.round(JSON.stringify(DB).length/1024);}catch(_){}
  const c=navigator.connection||{};
  const det={etapa,http:status||null,kb,ms:Math.round(ms||0),tentativa:att,online:navigator.onLine,rede:c.effectiveType||null,mbps:c.downlink||null,visivel:document.visibilityState,quando:new Date().toISOString(),pend:salvarFalhaPend()};
  const fundo=salvarFalhaDeFundo(e,status,det);
  const lista=salvarFalhaLer();
  const f=lista.find(x=>x.msg===msg);
  if(f){const nf=salvarFalhaNFundo(f);f.n=(f.n||1)+1;f.nf=nf+(fundo?1:0);delete f.fundo;f.ultima=det;}
  else{lista.push({msg,n:1,nf:fundo?1:0,primeira:det,ultima:det});while(lista.length>SALVAR_FALHAS_MAX)lista.shift();} // cada mensagem diferente é um registro
  localStorage.setItem(salvarFalhaChave(),JSON.stringify(lista));}catch(_){}}
/* #392: o aparelho guarda uma LISTA de falhas (uma por mensagem diferente), não mais só a última. Valor antigo (objeto
   único, de antes desta versão) vira lista de 1. Limite de 20 mensagens diferentes; repetição só incrementa o contador. */
const SALVAR_FALHAS_MAX=20;
function salvarFalhaLer(){let f=null;try{f=JSON.parse(localStorage.getItem(salvarFalhaChave()));}catch(_){}
  if(!f)return [];return (Array.isArray(f)?f:[f]).filter(x=>x&&x.msg);}
/* Gravação cortada pelo celular, não pela rede nem pelo servidor (18/12/2026). O app vai para segundo plano ou a tela
   apaga no meio do envio (o JSON do restaurante tem MB), o sistema congela a aba e o envio cai com "Failed to fetch"
   ("Load failed" no iPhone): sem resposta HTTP, com a aba escondida ou depois de mais de SALVAR_FUNDO_MS parado (o
   aparelho dormiu com o envio em voo). A cópia no aparelho segura o que foi digitado e a gravação sai ao voltar
   (salvarAoVoltar). Vai para app_erros com origem 'salvar-fundo', separada das falhas de gravação de verdade: o
   Flow Observa conta à parte e não dispara alerta por ela. Cada falha da série conta pelo que foi (#479): a série
   guarda o total (n) e quantas foram em segundo plano (nf), e vai para app_erros em até duas linhas, 'salvar-fundo'
   com as nf e 'salvar' com as outras. Antes, UMA falha visível fazia a série inteira contar como 'salvar'. */
const SALVAR_FUNDO_MS=120000;
function salvarFalhaDeFundo(e,status,det){
  if(status)return false;                                          // o servidor respondeu: falha de verdade
  // corte de rede: o fetch lançou, ou o supabase-js devolveu {error:{message:'TypeError: Failed to fetch'},status:0}
  if(!/failed to fetch|load failed|networkerror|network connection was lost/i.test(String((e&&(e.message||e.msg))||e||'')))return false;
  return det.visivel==='hidden'||det.ms>=SALVAR_FUNDO_MS;}
function salvarFalhaEnviar(){ // chamado depois de um salvamento bom
  try{const cf=_bkpFalha;_bkpFalha=null;
    if(cf)errRegistrar('Cópia local não coube no navegador','copia-local',JSON.stringify({kb:cf.kb,baseDescartada:cf.baseDescartada,quando:cf.quando}));}catch(_){}
  const lista=salvarFalhaLer();try{localStorage.removeItem(salvarFalhaChave());}catch(_){}
  lista.forEach(salvarFalhaEnviarUma);}
/* Quantas falhas da série foram em segundo plano. Registro de antes do #479 não tem nf: o fundo:true dele valia para a
   série inteira, o false para nenhuma. */
function salvarFalhaNFundo(f){const n=f.n||1;
  if(typeof f.nf==='number')return Math.max(0,Math.min(n,f.nf));return f.fundo?n:0;}
function salvarFalhaEnviarUma(f){
  const n=f.n||1,nf=salvarFalhaNFundo(f),nv=n-nf,agora=new Date().toISOString();
  if(nf)errRegistrar('Gravação interrompida com o app em segundo plano; salvou ao voltar'+(nf>1?' ('+nf+' vezes)':''),'salvar-fundo',JSON.stringify({primeira:f.primeira,ultima:f.ultima,recuperou:agora,erro:f.msg}));
  if(nv)errRegistrar(f.msg+(nv>1?' ('+nv+' vezes)':''),'salvar',JSON.stringify({primeira:f.primeira,ultima:f.ultima,recuperou:agora}));}
/* ---- Salvar parcial: a virada (#475, #86) ----
   Ligado por padrão em todo aparelho (22/12/2026). ?parcial=0 na URL desliga NESTE aparelho (grava '0' no
   localStorage) e ?parcial=1 apaga a marca e volta ao padrão. Ligado, o cloudCommit
   manda só a diferença contra CLOUD_BASE pela função flow_salvar_parcial, com o SHA-256 do jsonbTexto do resultado
   esperado. A função trava em atualizado_em = CLOUD_TS, aplica o patch e só grava se a impressão digital bater.
   parcialTentar devolve:
     {r:'ok',ts}  gravou; o cloudCommit segue o caminho de sucesso de hoje
     {r:'trava'}  outra gravação entrou no meio: o mesmo caminho de hoje para 0 linhas (relê e mescla pela merge3)
     {r:'rede'}   caiu sem resposta, ou 5xx (pode ter gravado): erro, e o envio entra em "em dúvida" (#391)
     {r:'inteiro'} qualquer outra coisa: manda o JSON inteiro como hoje, na mesma tentativa. Sem base ou versão,
                  patch do tamanho do inteiro, sem crypto.subtle, base divergente da nuvem ('divergente', nada
                  gravado), erro 4xx (ex.: a função não existe).
   Com gravação em dúvida pendente (#391) também vai o remendo (27/12/2026): se o envio em dúvida chegou, a versão da
   nuvem mudou e a função devolve 'trava', que relê e reconhece o meu envio (talvezAchar), igual ao caminho do envio
   inteiro; se não chegou, a base ainda vale. Antes, a primeira queda de rede fazia toda nova tentativa mandar os MB do
   restaurante inteiro, justo na rede que já não dava conta.
   A medida do dia (salvar-medida) ganha o bloco parcial: n (chamadas), ok, trava, div, erro, rede, msHash (soma e
   máximo do diferenca + jsonbTexto + SHA-256 no aparelho). */
const PARCIAL_CHAVE='flow_salvar_parcial';
function parcialLigado(){try{
  const m=/[?&]parcial=([01])(?:&|$)/.exec(location.search||'');
  if(m){if(m[1]==='0')localStorage.setItem(PARCIAL_CHAVE,'0');else localStorage.removeItem(PARCIAL_CHAVE);}
  return localStorage.getItem(PARCIAL_CHAVE)!=='0';}catch(_){return false;}}
function parcialMedir(campo,ms){try{
  const m=difMedDia(new Date().toISOString().slice(0,10)),r=v=>Math.round(v*10)/10;
  const p=m.parcial=m.parcial||{n:0,ok:0,trava:0,div:0,erro:0,rede:0,msHash:0,msHashMax:0};
  p.n++;p[campo]=(p[campo]||0)+1;
  if(ms!=null){p.msHash=r(p.msHash+ms);p.msHashMax=Math.max(p.msHashMax,r(ms));}
  localStorage.setItem(difMedChave(),JSON.stringify(m));}catch(_){}}
async function parcialTentar(enviado,chamar,kpis){ // chamar(args) → sb.rpc('flow_salvar_parcial',args) (o teste passa outro)
  const base=CLOUD_BASE,ts=CLOUD_TS;
  if(!base||!ts||!ORG)return {r:'inteiro'};
  let p,hash,ms;
  try{const t0=performance.now();
    p=diferenca(base,enviado)||{t:'obj',k:{}};                    // nada mudou: remendo vazio (atualiza os kpis), nunca o JSON inteiro
    if(p.t!=='obj')return {r:'inteiro'};
    const tamP=JSON.stringify(p).length;
    if(tamP>=16*1024&&tamP>=JSON.stringify(enviado).length)return {r:'inteiro'};
    hash=await flowHash(enviado);ms=performance.now()-t0;
    if(!hash)return {r:'inteiro'};
  }catch(_){return {r:'inteiro'};}
  let res;
  try{res=await chamar({p_org:ORG.id,p_ts:ts,p_patch:{v:'1',p},p_hash:hash,p_kpis:kpis});}
  catch(e){parcialMedir('rede',ms);return {r:'rede',e};}
  const {data,error,status}=res||{};
  if(error||!data){
    if(!status||status>=500){parcialMedir('rede',ms);return {r:'rede',e:error||'sem resposta',status};}
    parcialMedir('erro',ms);return {r:'inteiro'};}
  if(data.r==='ok'&&data.ts){parcialMedir('ok',ms);return {r:'ok',ts:data.ts};}
  if(data.r==='trava'){parcialMedir('trava',ms);return {r:'trava'};}
  parcialMedir('div',ms);return {r:'inteiro'};}
/* Tempo limite do envio e da releitura (#392). Sem ele, um envio de MB em rede lenta ficava pendurado por minutos. O limite é
   max(45 s, kb ÷ velocidade × 2 + 15 s), no máximo 180 s: com o JSON de MB e rede de ~1,2 Mbps, 45 s fixos cortariam
   envios que hoje terminam e o aparelho nunca salvaria. Estourou: aborta a requisição, conta como queda de rede (entra em
   "talvez chegou", #391, e na nova tentativa) e o status mostra SALVAR_MSG_LIMITE. */
const SALVAR_MSG_LIMITE='Sem conexão estável — suas alterações estão guardadas neste aparelho e serão enviadas de novo.';
let _SALVAR_ESTOUROU=false; // a última falha foi tempo esgotado (setSaveStatus escolhe o texto)
function salvarLimiteMs(kb){
  if(typeof window!=='undefined'&&window._SALVAR_LIMITE_MS)return window._SALVAR_LIMITE_MS; // só para teste
  const c=(typeof navigator!=='undefined'&&navigator.connection)||{};
  const mbps=c.downlink>0?c.downlink:1;                       // sem estimativa: 1 Mbps
  const seg=(kb*8/1024)/mbps*2+15;                            // kb → megabits ÷ Mbps, dobrado, mais 15 s
  return Math.round(Math.min(180000,Math.max(45000,seg*1000)));}
function comLimite(fazer,ms){ // fazer(signal) → promessa; rejeita com {timeout:true} se passar de ms
  const ac=typeof AbortController!=='undefined'?new AbortController():null;let t;
  const lim=new Promise((_,rej)=>{t=setTimeout(()=>{_SALVAR_ESTOUROU=true;
    rej({timeout:true,message:'Tempo esgotado ('+Math.round(ms/1000)+' s)'});try{ac&&ac.abort();}catch(_){}},ms);}); // rejeita ANTES de abortar: o aborto também faz a requisição falhar, e a mensagem certa é a do tempo
  let p;try{p=Promise.resolve(fazer(ac?ac.signal:undefined));}catch(e){p=Promise.reject(e);}
  return Promise.race([p,lim]).finally(()=>clearTimeout(t));}
function comSinal(q,sig){return (sig&&q&&typeof q.abortSignal==='function')?q.abortSignal(sig):q;}
async function cloudCommit(){ // grava; se outra sessão salvou, mescla e regrava. Retorna 'saved'|'error'|'unresolved'
  for(let att=0;att<5;att++){
    // envia uma CÓPIA: o DB continua mudando enquanto a gravação está em voo, e a base nova tem de ser o que foi de fato
    // para a nuvem, não o DB de quando a resposta voltar (senão as mudanças do meio passam por "já salvas" e se perdem)
    const enviado=_cloneDB(DB);
    const t0=performance.now();
    let kbEnv=0;try{kbEnv=JSON.stringify(enviado).length/1024;}catch(_){}
    const lim=salvarLimiteMs(kbEnv);
    let data=null;
    // #475: com a chave ligada, tenta mandar só a diferença; em qualquer dúvida cai no envio inteiro abaixo
    const pr=parcialLigado()?await parcialTentar(enviado,args=>comLimite(sig=>comSinal(sb.rpc('flow_salvar_parcial',args),sig),lim),kpisResumo()):{r:'inteiro'};
    if(pr.r==='rede'){talvezAnotar(enviado);salvarFalhaReg('gravar',pr.e,performance.now()-t0,att+1,pr.status);return 'error';}
    if(pr.r==='ok')data={atualizado_em:pr.ts};
    else if(pr.r==='inteiro'){
      let q=sb.from('organizacoes').update({dados:enviado,kpis:kpisResumo()}).eq('id',ORG.id);
      if(CLOUD_TS)q=q.eq('atualizado_em',CLOUD_TS);
      let res;try{res=await comLimite(sig=>comSinal(q.select('atualizado_em'),sig).maybeSingle(),lim);}catch(e){talvezAnotar(enviado);salvarFalhaReg('gravar',e,performance.now()-t0,att+1);return 'error';}
      const {error,status}=res;data=res.data;
      if(error){salvarFalhaReg('gravar',error,performance.now()-t0,att+1,status);return 'error';}
    }                                                                // 'trava': data fica null e cai no caminho de 0 linhas
    if(data){const baseAnt=CLOUD_BASE;CLOUD_TS=data.atualizado_em;CLOUD_BASE=enviado;talvezZerar();salvarFalhaEnviar();
      if(typeof difMedir==='function')setTimeout(()=>{difMedir(baseAnt,enviado);baseConferirAgendar();},0); // #393/#475: só mede, depois da gravação; nada muda no envio
      return 'saved';}
    // 0 linhas → alguém salvou antes: busca a versão do servidor e mescla
    const t1=performance.now();
    let cur;try{cur=await comLimite(sig=>comSinal(sb.from('organizacoes').select('atualizado_em,dados').eq('id',ORG.id),sig).maybeSingle(),lim);}catch(e){salvarFalhaReg('reler',e,performance.now()-t1,att+1);return 'error';}
    if(!cur||!cur.data){salvarFalhaReg('reler',(cur&&cur.error)||'sem resposta',performance.now()-t1,att+1,cur&&cur.status);return 'error';}
    const theirs=cur.data.dados||{};CLOUD_TS=cur.data.atualizado_em;
    if(_igualDado(theirs,DB)){CLOUD_BASE=theirs;talvezZerar();return 'saved';}   // já é igual ao nosso
    // uma gravação que caiu por erro de rede tinha chegado: a nuvem é exatamente o que eu mandei (qualquer um dos envios
    // em dúvida, #391). Não é mudança de outra pessoa; mesclar com a base antiga somaria a minha diferença de saldo de
    // novo. Ajusta a base e regrava o DB.
    const meu=talvezAchar(theirs);
    if(meu){CLOUD_BASE=meu;talvezZerar();continue;}
    talvezZerar();
    DB=merge3(CLOUD_BASE||theirs,DB,theirs);                         // combina as duas edições
    CLOUD_BASE=_cloneDB(theirs);                                     // a nova base é a versão do servidor (CLOUD_TS já é a dela): se outra gravação entrar no meio, a próxima mescla parte daqui
    if(typeof normData==='function')normData();
    _mergeHouve=true;                                               // regrava o resultado no próximo giro do laço
  }
  salvarFalhaReg('conflito','5 mesclagens seguidas sem conseguir gravar',0,5);
  return 'unresolved';
}
async function cloudFlush(){
  if(!CLOUD||!sb||!ORG||CLOUD_CONFLICT)return;
  if(_CLOUD_VOO){_CLOUD_DE_NOVO=true;return;}   // já há uma gravação em voo: ela grava de novo quando voltar
  _CLOUD_VOO=true;_SALVAR_REPETIR=false;let houveMerge=false;
  try{
    for(let volta=0;volta<5;volta++){
      _CLOUD_DE_NOVO=false;const ver=_DB_VER;
      _SALVAR_ESTOUROU=false;setSaveStatus('saving');_mergeHouve=false;
      const r=await cloudCommit();
      houveMerge=houveMerge||_mergeHouve;
      if(r==='saved'){SAVE_RETRY=0;
        if(_CLOUD_DE_NOVO||_DB_VER!==ver)continue;               // mudou enquanto gravava: manda o resto
        bkpLimpar();setSaveStatus('saved');
        if(houveMerge){toast('Alterações de outra pessoa foram mescladas');if(typeof reRenderVista==='function')reRenderVista();}return;}
      if(r==='error'){setSaveStatus('error');scheduleRetry();return;}
      CLOUD_CONFLICT=true;setSaveStatus('conflict');avisarConflito();return; // fallback raro
    }
    setSaveStatus('pending');clearTimeout(window._cloudT);window._cloudT=setTimeout(cloudFlush,800); // mudanças sem parar: segue no próximo giro
  }catch(e){salvarFalhaReg('excecao',e,0,0);setSaveStatus('error');scheduleRetry();}
  finally{_CLOUD_VOO=false;}
}
function scheduleRetry(){
  SAVE_RETRY=Math.min(SAVE_RETRY+1,6);_SALVAR_REPETIR=true;   // há gravação de verdade esperando (salvarAoVoltar)
  const delay=Math.min(30000,1000*Math.pow(2,SAVE_RETRY));
  clearTimeout(window._cloudRetry);window._cloudRetry=setTimeout(cloudFlush,delay);
}
function avisarConflito(){if(typeof avisoFechar==='function')avisoFechar('avConflito'); // #307: nunca oferece sobrescrever a nuvem; só juntar de novo (merge3) ou descartar as minhas
  modal(`<div class="modal-head"><h3>Alterações ainda não salvas</h3><button class="x" onclick="conflitoDepois()" aria-label="Agora não" title="Agora não">${typeof icoX!=='undefined'?icoX:'×'}</button></div>
  <div class="modal-body">
    <div class="alert alert-amber" style="margin-bottom:12px">${typeof icoWarn!=='undefined'?icoWarn:''}<div>Outra pessoa ou outro aparelho está salvando este restaurante ao mesmo tempo, e o Flow não conseguiu <b>sincronizar as duas versões</b> agora.</div></div>
    <div style="font-size:13px;color:var(--muted)">Suas mudanças estão <b>guardadas neste aparelho</b>. Tente sincronizar novamente em alguns segundos. Se fechar o Flow, ao entrar de novo ele oferece sincronizar o que ficou aqui.</div>
  </div>
  <div class="modal-foot">
    <button class="btn btn-ghost" onclick="conflitoRecarregar()">Descartar as minhas e recarregar</button>
    <button class="btn btn-primary" onclick="conflitoJuntar()">Sincronizar novamente</button>
  </div>`,true);
}
/* "Agora não": a janela fecha e o assunto fica na região de avisos, com o caminho de volta (as mudanças seguem só neste aparelho) */
function conflitoDepois(){closeModal();aviso({id:'avConflito',tipo:'atencao',titulo:'Alterações ainda não salvas',texto:'Suas mudanças estão guardadas neste aparelho, mas ainda não chegaram à nuvem.',fixo:true,acoes:[{rotulo:'Ver opções',primaria:true,fn:avisarConflito}]});}
function conflitoRecarregar(){bkpLimpar();location.reload();}
function conflitoJuntar(){ // relê a nuvem e mescla de novo pelo cloudCommit (merge3); se ainda não der, o aviso volta
  closeModal();CLOUD_CONFLICT=false;cloudFlush();
}
function reRenderVista(){ // re-renderiza a tela atual após uma mesclagem, se for seguro (sem modal aberto nem input em foco)
  if(document.querySelector('#modalRoot .modal-overlay'))return;
  const ae=document.activeElement;if(ae&&/^(INPUT|SELECT|TEXTAREA)$/.test(ae.tagName))return;
  const rota=document.querySelector('#nav a[data-route].active');
  if(rota&&rota.dataset.route)try{go(rota.dataset.route);}catch(e){}
}
/* Sair da aba com gravação na fila (#343). No celular, trocar de app congela ou descarta a aba, e o envio que estava
   esperando os 800 ms do pushCloud sai tarde e morre no meio ("Load failed" no iPhone, "Failed to fetch" no Android).
   Agora a gravação pendente sai na hora em que a aba some. Só age com 'pending' (nada em voo): 'saving' já está
   enviando e 'error' segue o retry. A cópia no aparelho (bkpGravar) continua sendo a rede de segurança. */
function salvarAoEsconder(){try{
  if(!CLOUD||!sb||!ORG||CLOUD_CONFLICT||SAVE_STATE!=='pending')return;
  clearTimeout(window._cloudT);cloudFlush();}catch(e){}}
/* Voltar para o app com gravação que falhou (18/12/2026): sai na hora, em vez de esperar o próximo giro do
   scheduleRetry (até 30 s). A falha quase sempre foi o próprio segundo plano cortando o envio. */
let _SALVAR_REPETIR=false; // só o scheduleRetry liga: o 'error' do "Juntar" sem rede (restaurarBackup) não tem o que gravar,
                           // e gravar ali limparia a cópia que ainda não foi juntada
function salvarAoVoltar(){try{
  if(!CLOUD||!sb||!ORG||CLOUD_CONFLICT||SAVE_STATE!=='error'||!_SALVAR_REPETIR)return;
  clearTimeout(window._cloudRetry);cloudFlush();}catch(e){}}
/* #392: a rede voltou (ou a aba voltou a ficar visível) com gravação que falhou: tenta na hora, sem esperar o intervalo */
window.addEventListener('online',salvarAoVoltar);
document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='hidden')salvarAoEsconder();else if(document.visibilityState==='visible')salvarAoVoltar();});
window.addEventListener('pagehide',salvarAoEsconder);
async function chamarFn(nome,body){const s=(await sb.auth.getSession()).data.session;const r=await fetch(SUPA_URL+'/functions/v1/'+nome,{method:'POST',headers:{'Content-Type':'application/json','apikey':SUPA_ANON,'Authorization':'Bearer '+(s?s.access_token:'')},body:JSON.stringify(body||{})});let j={};try{j=await r.json();}catch(e){}return {status:r.status,data:j};}

/* ---- BOOT ---- */
async function bootApp(){
  if(!sb){renderFoot();go('dashboard');return;} // sem backend → modo local (arquivo único)
  if((location.hash&&location.hash.indexOf('type=recovery')>=0)||RECOVERY){RECOVERY=true;telaNovaSenha();return;} // chegou pelo link de recuperação
  let session=null;try{session=(await sb.auth.getSession()).data.session;}catch(e){}
  if(!session){showLogin();return;}
  await afterAuth();
}
async function afterAuth(){
  hideLogin();
  let user;try{user=(await sb.auth.getUser()).data.user;}catch(e){showLogin();return;}
  const uid=user.id, email=(user.email||'').toLowerCase();
  let perfil=null;try{perfil=(await sb.from('perfis').select('*').eq('id',uid).single()).data;}catch(e){}
  PERFIL=perfil||{papel:'cliente',org_id:null};
  if(PERFIL.papel==='admin'||PERFIL.papel==='consultor'){IS_SUPER=(PERFIL.papel==='admin');MY_UID=uid;MY_LIMITE=(PERFIL.limite_clientes!=null?PERFIL.limite_clientes:5);MEMBRO_PERMS=null;
    // recarregar a página com um cliente aberto volta para o mesmo cliente e a mesma tela (por aba do navegador), não para o painel
    const voltaOrg=admOrgAberta(),voltaAlvo=rotaLer(location.hash);await showAdmin();
    if(voltaOrg){ROTA_PEND={alvo:voltaAlvo};await abrirCliente(voltaOrg);}}
  else{await entrarClienteRouter(uid,PERFIL.org_id,email);}
}
// Cliente-dono pode administrar VÁRIAS unidades (as que têm consultor_id = uid). Se tiver 2+, mostra o seletor de unidades.
async function entrarClienteRouter(uid,orgId,email){
  DONO_UID=uid;DONO_EMAIL=email;DONO_MODE=false;DONO_UNIDADES=[];
  let unidades=[];
  try{unidades=(uid?(await sb.from('organizacoes').select('id,nome,status,dados,consultor_id,atualizado_em').eq('consultor_id',uid)).data:null)||[];}catch(e){unidades=[];}
  if(orgId&&!unidades.some(u=>u.id===orgId)){try{const p=(await sb.from('organizacoes').select('id,nome,status,dados,consultor_id,atualizado_em').eq('id',orgId).single()).data;if(p)unidades.unshift(p);}catch(e){}}
  for(const g of unidades.filter(u=>u&&u.dados&&u.dados._grupo)){try{const extra=(await sb.from('organizacoes').select('id,nome,status,dados,consultor_id,atualizado_em').eq('dados->>_grupoId',g.id)).data||[];extra.forEach(e=>{if(!unidades.some(u=>u.id===e.id))unidades.push(e);});}catch(e){}}
  unidades=unidades.filter(u=>u&&!(u.dados&&(u.dados._arquivado||u.dados._grupo)));   // o cliente-grupo (admin) não é uma unidade
  unidades.sort((a,b)=>((a.dados&&a.dados.conta&&a.dados.conta.restaurante)||a.nome||'').localeCompare((b.dados&&b.dados.conta&&b.dados.conta.restaurante)||b.nome||'','pt',{sensitivity:'base'}));
  DONO_UNIDADES=unidades;
  if(unidades.length>=2){DONO_MODE=true;showUnidades();}
  else{await entrarComoCliente(orgId||(unidades[0]&&unidades[0].id)||null,email);}
}
function showUnidades(){
  hideAdmin();rotaSairDoApp();const b=authBox();b.style.display='flex';
  const cards=DONO_UNIDADES.map(u=>{const nomeTx=(u.dados&&u.dados.conta&&u.dados.conta.restaurante)||u.nome||'Unidade';const nome=esc(nomeTx);const susp=u.status==='suspenso';
    return `<button class="unidade-card" style="flex-direction:row;align-items:center;gap:12px" ${susp?'disabled':''} onclick="abrirUnidade('${u.id}')">${orgAvatarHTML(nomeTx,orgLogo(u),40)}<span style="display:flex;flex-direction:column;gap:2px;min-width:0"><span class="un-nome">${nome}</span><span class="un-sub">${susp?'acesso suspenso':'toque para abrir'}</span></span></button>`;}).join('');
  b.innerHTML=authHTML(`<div class="auth-card" style="max-width:460px"><div class="auth-wm" style="text-align:center">Flow</div><div class="auth-by" style="text-align:center">by Lidera</div>
    <div style="font-size:17px;font-weight:700;margin:16px 0 3px;text-align:center">Suas unidades</div>
    <div style="font-size:13px;color:var(--muted);margin-bottom:15px;text-align:center">Escolha qual unidade você quer gerenciar. Você pode trocar a qualquer momento pelo menu lateral.</div>
    <div class="unidade-list">${cards}</div>
    <div style="text-align:center;margin-top:16px"><a onclick="logout()" style="color:var(--muted);cursor:pointer;font-size:12.5px">Sair</a></div></div>`);
}
async function abrirUnidade(id){hideLogin();await entrarComoCliente(id,DONO_EMAIL);}
/* Quem entra como o quê (regra pura, testada em tools/smoke/acesso.mjs):
   - administrador da conta = e-mail gravado em conta.email; sem e-mail gravado, só quem entra numa conta com a Equipe ainda vazia;
   - dono de várias unidades (donoGrupo) também é administrador, se não estiver na Equipe;
   - quem está na Equipe usa as permissões dela; os demais ficam sem acesso. */
function acessoLogin(emailLogin,donoEmail,equipe,donoGrupo){emailLogin=(emailLogin||'').trim().toLowerCase();donoEmail=(donoEmail||'').trim().toLowerCase();
  const naEquipe=emailLogin?(equipe||[]).find(x=>(x.email||'').trim().toLowerCase()===emailLogin)||null:null;
  const ehAdmin=!!emailLogin&&((donoEmail?emailLogin===donoEmail:(!naEquipe&&!(equipe||[]).length))||(!!donoGrupo&&!naEquipe));
  return {naEquipe,ehAdmin};}
async function entrarComoCliente(orgId,email){
  if(!orgId){telaMensagem('Conta sem restaurante vinculado','Sua conta foi criada, mas ainda não está liberada por um administrador. Aguarde a liberação.');return;}
  let org=null;try{org=(await sb.from('organizacoes').select('*').eq('id',orgId).single()).data;}catch(e){}
  if(!org){telaMensagem('Acesso indisponível','Não foi possível carregar seu restaurante. Tente novamente mais tarde.');return;}
  ORG=org;CLOUD_TS=org.atualizado_em||null;CLOUD_CONFLICT=false;SAVE_RETRY=0;CLOUD_BASE=_cloneDB(org.dados||{});
  if(org.status==='suspenso'){telaMensagem('Acesso suspenso','Seu acesso está temporariamente suspenso. Fale com a Lidera para reativar.');return;}
  DB=dbDaOrg(org);
  CLOUD=true;ADMIN_MODE=false;hideAdmin();
  // O ADMINISTRADOR da conta tem SEMPRE acesso total a todos os módulos, mesmo que o e-mail dele também esteja na Equipe.
  // Admin = e-mail cadastrado em Configurações (conta.email); se ainda não houver, quem NÃO está na Equipe é o dono.
  MEMBRO_PERMS=null;MEMBRO_SUB=null;MEMBRO_SETORES=null;MEMBRO_NOME='';MEMBRO_NIVEL='';
  DB.conta=DB.conta||{};
  const emailLogin=(email||'').trim().toLowerCase();
  const donoEmail=(DB.conta.email||'').trim().toLowerCase();
  // Dono de várias unidades (organizacoes.consultor_id = ele) entra com acesso total em cada uma.
  const donoGrupo=!!(ORG&&ORG.consultor_id&&DONO_UID&&ORG.consultor_id===DONO_UID);
  const {naEquipe,ehAdmin}=acessoLogin(emailLogin,donoEmail,DB.equipe,donoGrupo);
  if(ehAdmin){
    if(!donoEmail&&emailLogin&&!donoGrupo){DB.conta.email=emailLogin;setTimeout(()=>{try{save();}catch(e){}},800);} // fixa o admin da conta 1x, p/ nunca mais ser limitado se for adicionado à Equipe
  }else if(naEquipe){
    MEMBRO_PERMS=(naEquipe.permissoes||[]).slice();normMembro(naEquipe);
    const ehAdminEquipe=naEquipe.nivel==='admin';
    MEMBRO_SUB=(!ehAdminEquipe&&naEquipe.sub&&typeof naEquipe.sub==='object')?Object.assign({},naEquipe.sub):null;
    MEMBRO_SETORES=ehAdminEquipe?null:(naEquipe.setores||[]).slice();MEMBRO_NOME=naEquipe.nome||emailLogin;MEMBRO_NIVEL=naEquipe.nivel||'';
    if(!MEMBRO_PERMS.length){telaMensagem('Acesso não configurado','Seu acesso ainda não tem áreas liberadas. Fale com o responsável pela conta.');return;}
  }else{
    // login desta conta que não é o administrador nem está na Equipe: sem acesso até alguém cadastrar em Equipe
    telaMensagem('Acesso não configurado','Seu e-mail ainda não está na Equipe deste restaurante. Peça ao responsável pela conta para cadastrar você em Equipe.');return;
  }
  bannerCloud();renderFoot();setSaveStatus('saved');iniciarPoll();
  if(MEMBRO_PERMS){aplicarAcessoMembro();go(MEMBRO_PERMS[0]);}
  else{go('dashboard');}   // primeiro acesso: o assistente antigo saiu (#104); só as boas-vindas em 3 passos, uma vez por pessoa (#61)
  setTimeout(checarBackupPendente,600);
  {const quem=DONO_UID||emailLogin;setTimeout(()=>boasVindasAuto(quem),1200);}
}
/* ===== Alterações que não chegaram à nuvem (#255) =====
   Se a gravação falhou e o app fechou, a cópia do aparelho (bkpGravar) fica guardada. Ao entrar de novo, o app oferece
   JUNTAR essa cópia com a nuvem pela mesma mesclagem em 3 vias do salvamento (merge3), a partir da versão de onde as
   mudanças partiram. Nunca substitui a nuvem inteira: antes, "Restaurar" trocava o banco todo pela cópia, e o que fora
   salvo depois (por esta pessoa em outro aparelho, ou por outra pessoa) era desfeito.
   bkpAvaliar decide sem tocar na rede: 'vazio' (a cópia não traz nada além da nuvem → some sem perguntar), 'juntar'
   (há a base → dá para mesclar) ou 'sem_base' (cópia antiga ou sem espaço para a base, e a nuvem mudou desde então:
   não dá para juntar sem risco, então só descartar). */
const BKP_ROTULOS={lancamentos:['lançamento','lançamentos'],estoqueMov:['movimentação de estoque','movimentações de estoque'],
  insumos:['produto','produtos'],fichas:['ficha técnica','fichas técnicas'],contagens:['contagem','contagens'],boletos:['boleto','boletos']};
function bkpResumo(base,dados){ // o que a cópia tem de diferente da base, por coleção; [] = nada
  base=base||{};dados=dados||{};const out=[];let outros=0;
  const porId=v=>{const m={};if(Array.isArray(v))v.forEach(x=>{if(x&&x.id!=null)m[String(x.id)]=x;});else if(_isIdMap(v))Object.assign(m,v);return m;};
  new Set([...Object.keys(base),...Object.keys(dados)]).forEach(k=>{
    const b=base[k],d=dados[k];if(_eq(b,d))return;
    const col=(Array.isArray(d)&&d.every(_isRec))||_isIdMap(d);
    if(!col||!BKP_ROTULOS[k]){outros++;return;}
    const mb=porId(b),md=porId(d);let n=0;
    new Set([...Object.keys(mb),...Object.keys(md)]).forEach(id=>{if(!_eq(mb[id],md[id]))n++;});
    if(n)out.push(n+' '+BKP_ROTULOS[k][n===1?0:1]);else outros++;});
  if(outros)out.push(outros===1?'outro ajuste':'outros '+outros+' ajustes');
  return out;}
function bkpAvaliar(bkp,nuvem,nuvemTs){
  if(!bkp||!bkp.dados)return {modo:'vazio',resumo:[]};
  // #391: a nuvem é uma gravação minha que chegou sem a resposta voltar (marca guardada no aparelho). Ela já leva as
  // minhas mudanças até ali: a base é a própria nuvem, e só o que veio depois (se veio) se junta.
  if(bkp.talvez&&nuvem&&bkp.talvez.includes(_hashDado(nuvem))){
    if(_igualDado(nuvem,bkp.dados))return {modo:'vazio',resumo:[]};   // a cópia é a própria gravação (jsonb reordena as chaves)
    const resumo=bkpResumo(nuvem,bkp.dados);return resumo.length?{modo:'juntar',resumo,base:nuvem}:{modo:'vazio',resumo};}
  const base=bkp.base||((bkp.baseTs&&nuvemTs&&bkp.baseTs===nuvemTs)?nuvem:null);
  if(!base){const resumo=bkpResumo(nuvem,bkp.dados);return {modo:resumo.length?'sem_base':'vazio',resumo};}
  const resumo=bkpResumo(base,bkp.dados);
  return resumo.length?{modo:'juntar',resumo,base}:{modo:'vazio',resumo};}
function bkpJuntar(bkp,nuvem,nuvemTs){ // → {ok,dados}: a nuvem atual com as mudanças da cópia por cima
  const av=bkpAvaliar(bkp,nuvem,nuvemTs);
  if(av.modo!=='juntar')return {ok:av.modo==='vazio',dados:nuvem,modo:av.modo};
  return {ok:true,dados:merge3(_cloneDB(av.base),_cloneDB(bkp.dados),_cloneDB(nuvem)),modo:'juntar'};}
let _bkpVaga=''; // a cópia que a janela está mostrando: '' = a chave de sempre; '#sid' = pendente de outra sessão
async function checarBackupPendente(){
  if(!CLOUD||!ORG)return;
  const org=ORG;let vaga='',bkp=null,av=null;
  bkpEstacionar();   // a cópia de antes desta sessão sai do caminho do bkpGravar já, com a janela ainda aberta
  // as pendentes primeiro; a da chave de sempre só se não for a desta sessão no meio de um salvamento
  for(const v of bkpVagas().concat(['pending','saving','error','conflict'].includes(SAVE_STATE)&&bkpDono()===bkpSid()?[]:[''])){
    const b=await bkpLer(v);if(ORG!==org)return;   // bkpLer é assíncrono (cópia compactada): trocou de restaurante no meio → não mostra
    if(!b)continue;
    const a=bkpAvaliar(b,CLOUD_BASE,CLOUD_TS);
    if(a.modo==='vazio'){bkpApagar(v);continue;}
    if(a.modo==='juntar'&&a.base!==b.base){await bkpFixarBase(v,b,a.base);if(ORG!==org)return;}
    vaga=v;bkp=b;av=a;break;}
  if(!bkp)return;
  _bkpVaga=vaga;
  if(typeof avisoFechar==='function')avisoFechar('avBkp');   // o typeof é para os smokes que rodam só este trecho, sem a tela
  const quando=bkp.ts?new Date(bkp.ts):null;
  const qTxt=quando?(String(quando.getDate()).padStart(2,'0')+'/'+String(quando.getMonth()+1).padStart(2,'0')+' às '+String(quando.getHours()).padStart(2,'0')+':'+String(quando.getMinutes()).padStart(2,'0')):'';
  const lista=`<ul style="margin:6px 0 0 18px;padding:0">${av.resumo.map(t=>`<li>${esc(t)}</li>`).join('')}</ul>`;
  const juntar=av.modo==='juntar';
  modal(`<div class="modal-head"><h3>Alterações que não chegaram à nuvem</h3><button class="x" onclick="bkpDepois()" aria-label="Agora não" title="Agora não">${typeof icoX!=='undefined'?icoX:'×'}</button></div>
  <div class="modal-body">
    <div class="alert alert-amber" style="margin-bottom:12px">${typeof icoWarn!=='undefined'?icoWarn:''}<div>${qTxt?'Em <b>'+qTxt+'</b>, este':'Este'} aparelho guardou alterações que <b>não foram salvas na nuvem</b> (a gravação falhou: sem internet, ou o app fechou antes de terminar). Ficou só aqui:${lista}</div></div>
    <div style="font-size:13px;color:var(--muted)">${juntar
      ?'<b>Sincronizar alterações</b> envia essas alterações para a nuvem sem apagar nada do que foi salvo depois, por você ou por outra pessoa. Se o mesmo item mudou nos dois lugares, fica a versão deste aparelho.'
      :'A nuvem mudou depois disso, e esta cópia não guarda a versão de onde partiu. Sincronizar agora poderia desfazer o que foi salvo depois, por isso o Flow não sincroniza esta cópia. Confira na tela o que está salvo e refaça o que faltar.'}</div>
  </div>
  <div class="modal-foot">
    ${juntar?`<button class="btn btn-ghost" onclick="descartarBackup()">Descartar</button>
    <button class="btn btn-primary" onclick="restaurarBackup()">Sincronizar alterações</button>`
    :`<button class="btn btn-ghost" onclick="closeModal()">Agora não</button>
    <button class="btn btn-primary" onclick="descartarBackup()">Descartar a cópia</button>`}
  </div>`,true);
}
/* A base que vale para esta cópia só dá para saber AGORA (a nuvem ainda é a versão de onde ela partiu, ou é o meu envio em
   dúvida, #391). Depois de "Agora não" a nuvem anda, e aí a cópia viraria 'sem_base' ou somaria o saldo de novo: grava já. */
async function bkpFixarBase(vaga,bkp,base){if(!vaga||!bkp.baseTs)return;
  const k=bkpChaves(vaga),txt=JSON.stringify({baseTs:bkp.baseTs,base});
  const por=t=>{try{if(localStorage.getItem(k[0])==null)return true;localStorage.setItem(k[1],t);localStorage.removeItem(k[2]);return true;}catch(e){return false;}};
  if(por(txt)||!_bkpZPode())return;
  try{por(JSON.stringify({v:3,z:await _bkpGz(txt)}));}catch(e){}}
function descartarBackup(){bkpApagar(_bkpVaga);if(!_bkpVaga)bkpLimpar();closeModal();if(typeof avisoFechar==='function')avisoFechar('avBkp');
  if(bkpVagas().length)checarBackupPendente();}   // havia mais de uma: mostra a próxima
/* "Agora não": a cópia continua no aparelho e o aviso guarda o caminho de volta para a mesma janela */
function bkpDepois(){closeModal();aviso({id:'avBkp',tipo:'atencao',titulo:'Alterações que não chegaram à nuvem',texto:'Ficaram só neste aparelho. Sincronize antes de continuar lançando.',fixo:true,acoes:[{rotulo:'Ver alterações',primaria:true,fn:()=>{checarBackupPendente();}}]});}
let _restaurando=false;
async function restaurarBackup(){
  if(_restaurando)return;_restaurando=true;closeModal();   // dois toques em "Juntar": um só (dois somariam o saldo duas vezes)
  try{await restaurarBackupUma();}finally{_restaurando=false;}}
async function restaurarBackupUma(){
  const vaga=_bkpVaga,org=ORG;
  // a pessoa pode ter continuado trabalhando depois do "Agora não": o DB vai ser trocado pela nuvem + cópia, então o que
  // ela fez agora precisa chegar à nuvem antes
  if(vaga&&!(await salvarAntesDeSair())){toast('Ainda não deu para salvar o que você fez agora. A cópia continua no aparelho: tente de novo em instantes.');if(ORG===org)bkpDepois();return;}
  const bkp=await bkpLer(vaga);if(!bkp||ORG!==org)return;
  setSaveStatus('saving');
  let cur=null;try{cur=await sb.from('organizacoes').select('atualizado_em,dados').eq('id',ORG.id).maybeSingle();}catch(e){}
  if(!cur||!cur.data){setSaveStatus('error');toast('Sem conexão com a nuvem agora. A cópia continua no aparelho: entre de novo para sincronizar.');if(vaga)bkpDepois();return;}
  const nuvem=cur.data.dados||{};const j=bkpJuntar(bkp,nuvem,cur.data.atualizado_em);
  if(j.modo!=='juntar'){setSaveStatus('saved');if(j.modo==='vazio')bkpApagar(vaga);return checarBackupPendente();}
  DB=j.dados;CLOUD_TS=cur.data.atualizado_em;CLOUD_BASE=_cloneDB(nuvem);CLOUD_CONFLICT=false;
  if(typeof normData==='function')normData();
  if(vaga){_bkpAdotada=vaga;bkpGravar();}   // vira a MINHA cópia (com a nuvem de agora como base): se a gravação cair, não junta duas vezes
  renderFoot();go('dashboard');
  await cloudFlush();   // grava com a trava de sempre; se alguém salvou no meio, mescla de novo
  if(vaga&&SAVE_STATE!=='saved'){toast('Alterações do aparelho juntadas. Falta salvar na nuvem: o Flow tenta de novo sozinho.');return;}
  toast('Alterações do aparelho sincronizadas');
  if(bkpVagas().length)checarBackupPendente();
}
function aplicarAcessoMembro(){
  document.querySelectorAll('#nav a[data-route]').forEach(a=>{a.style.display=(MEMBRO_PERMS&&MEMBRO_PERMS.includes(a.dataset.route))?'':'none';});
  renderFoot();
}

/* ---- CAMPO DE SENHA COM OLHO (#100) ----
   Um componente só para os campos de senha da pessoa (login e Criar conta, nova senha pelo link, Configurações › Segurança).
   Chaves e tokens das integrações NÃO usam: continuam sempre escondidos.
   O olho não rouba o foco do campo (pointerdown/mousedown sem default), é type="button" (não envia nada) e o Enter
   continua no campo. Ao enviar (senhaEsconder) e ao redesenhar a tela a senha volta a ficar escondida. Nada vai para o aparelho. */
const OLHO_ICO={
  ver:'<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/></svg>',
  esconder:'<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M10.6 5.1A10.4 10.4 0 0 1 12 5c6.4 0 10 7 10 7a17.6 17.6 0 0 1-2.9 3.8"/><path d="M6.6 6.6C3.7 8.4 2 12 2 12s3.6 7 10 7a9.7 9.7 0 0 0 5.4-1.6"/><path d="M9.9 9.9a3 3 0 0 0 4.2 4.2"/><path d="M3 3l18 18"/></svg>'};
function senhaCampo(id,o={}){
  return `<div class="senha-box"><input class="input" id="${id}" type="password" placeholder="${esc(o.placeholder||'')}"${o.autocomplete?` autocomplete="${o.autocomplete}"`:''}${o.enter?` onkeydown="if(event.key==='Enter')${o.enter}"`:''}>`+
    `<button type="button" class="senha-olho" aria-controls="${id}" aria-label="Mostrar senha" aria-pressed="false" onpointerdown="senhaOlhoSegura(event,this)" onmousedown="event.preventDefault()" onclick="senhaOlho(this)">${OLHO_ICO.ver}</button></div>`;}
function senhaOlhoSegura(e,b){const i=b.previousElementSibling;b._foco=!!i&&document.activeElement===i;e.preventDefault();}
function senhaOlhoEstado(b,ver){b.setAttribute('aria-pressed',ver?'true':'false');b.setAttribute('aria-label',ver?'Esconder senha':'Mostrar senha');b.innerHTML=ver?OLHO_ICO.esconder:OLHO_ICO.ver;}
function senhaOlho(b){const i=b.previousElementSibling;if(!i)return;
  const foco=b._foco||document.activeElement===i;b._foco=false;
  const ini=i.selectionStart,fim=i.selectionEnd,ver=i.type==='password';
  i.type=ver?'text':'password';senhaOlhoEstado(b,ver);
  if(foco){i.focus();try{i.setSelectionRange(ini,fim);}catch(e){}}}
function senhaEsconder(){document.querySelectorAll('.senha-box').forEach(w=>{const i=w.querySelector('input'),b=w.querySelector('.senha-olho');
  if(i)i.type='password';if(b)senhaOlhoEstado(b,false);});}

/* ---- LOGIN ---- */
/* Coluna da esquerda do login no computador (#61). ÚNICO ponto para trocar a arte da Lidera:
   imagem = caminho ou URL da imagem grande (~1400 px; vazio = placeholder azul e dourado desenhado no CSS);
   imagemMenor = a mesma imagem menor (~900 px), usada em tela comum, com a grande nas telas de alta densidade (opcional);
   foco = qual parte da foto fica sempre à vista (background-position, ex.: '60% 25%');
   frase e sub = o texto de valor por cima da arte. No celular a coluna some e fica só o formulário.
   Arquivo do repo fica em assets/ (publicado pelo .github/workflows/pages.yml). Foto provisória: banco de imagens com
   licença livre (Pexels), até a Lidera mandar a definitiva; origem e licença no PR #123. */
const LOGIN_ARTE={imagem:'assets/login-arte-1400.webp',imagemMenor:'assets/login-arte-900.webp',foco:'50% 100%',
  frase:'A gestão do seu restaurante num lugar só.',sub:'Custo do cardápio, estoque e financeiro, com o acompanhamento da Lidera.'};
/* Login e demais telas de acesso em 2 colunas: arte à esquerda (só no computador) e o cartão do formulário à direita.
   Só muda a moldura: os campos, os ids e as funções de entrar, criar conta e senha continuam os mesmos. */
function authHTML(card){const img=String(LOGIN_ARTE.imagem||'').trim(),menor=String(LOGIN_ARTE.imagemMenor||'').trim();
  const u=s=>`url('${esc(s)}')`;
  const estilo=img?` style="background-image:${u(img)};${menor?`background-image:image-set(${u(menor)} 1x,${u(img)} 2x);`:''}background-position:${esc(LOGIN_ARTE.foco||'center')}"`:'';
  return `<div class="auth-arte${img?' com-img':''}" aria-hidden="true"${estilo}><div class="auth-arte-tx">
      <div class="auth-arte-wm">Flow <span>by Lidera</span></div>
      <div class="auth-arte-frase">${esc(LOGIN_ARTE.frase||'')}</div>
      <div class="auth-arte-sub">${esc(LOGIN_ARTE.sub||'')}</div></div></div>
    <div class="auth-lado">${card}</div>`;}
function authBox(){let b=document.getElementById('authScreen');if(!b){b=document.createElement('div');b.id='authScreen';document.body.appendChild(b);}return b;}
function showLogin(signup){const b=authBox();b.style.display='flex';
  b.innerHTML=authHTML(`<div class="auth-card">
    <div class="auth-wm">Flow</div><div class="auth-by">by Lidera</div>
    <div id="auth_err" style="display:none;background:var(--red-bg);color:var(--red);font-size:13px;padding:10px 12px;border-radius:10px;margin-bottom:12px"></div>
    <div class="field"><label>E-mail</label><input class="input" id="auth_email" type="email" placeholder="voce@restaurante.com"></div>
    <div class="field"><label>Senha</label>${senhaCampo('auth_pass',{placeholder:'••••••••',enter:signup?'doSignup()':'doLogin()'})}</div>
    <button class="btn btn-primary" style="width:100%;justify-content:center;margin-top:6px" onclick="${signup?'doSignup()':'doLogin()'}">${signup?'Criar conta':'Entrar'}</button>
    ${signup?'':'<div style="text-align:center;margin-top:12px"><a onclick="telaEsqueci()" style="color:var(--muted);cursor:pointer;font-size:12.5px">Esqueci minha senha</a></div>'}
    <div style="text-align:center;font-size:12.5px;color:var(--muted);margin-top:${signup?'14':'8'}px">${signup?'Já tem conta? <a onclick="showLogin(false)" style="color:var(--navy);cursor:pointer">Entrar</a>':'É um novo cliente? <a onclick="showLogin(true)" style="color:var(--navy);cursor:pointer">Criar conta</a>'}</div>
  </div>`);}
function hideLogin(){const b=document.getElementById('authScreen');if(b)b.style.display='none';}
function authErr(m){const e=document.getElementById('auth_err');if(e){e.style.display='block';e.textContent=m;}}
async function doLogin(){senhaEsconder();const email=$('#auth_email').value.trim(),pass=$('#auth_pass').value;if(!email||!pass)return authErr('Informe e-mail e senha.');
  const {error}=await sb.auth.signInWithPassword({email,password:pass});if(error)return authErr('E-mail ou senha inválidos.');await afterAuth();}
async function doSignup(){senhaEsconder();const email=$('#auth_email').value.trim(),pass=$('#auth_pass').value;if(!email||pass.length<6)return authErr('Informe e-mail e uma senha de ao menos 6 caracteres.');
  const {error}=await sb.auth.signUp({email,password:pass});if(error)return authErr(error.message);
  authErr('');telaMensagem('Conta criada!','Sua conta foi criada. Aguarde a liberação do acesso pela Lidera para começar a usar.');}
/* Sair pelo menu lateral (e pelo topo, com o menu escondido no computador): confirma antes; com alteração ainda não enviada, avisa e tenta enviar antes de sair. */
function sairConfirma(){const pend=typeof CLOUD!=='undefined'&&CLOUD&&['pending','saving','error','conflict'].includes(SAVE_STATE);
  uxConfirma({titulo:'Sair do Flow?',aviso:pend,perigo:pend,sim:pend?'Sair mesmo assim':'Sair',nao:'Cancelar',
    texto:pend?'Há alterações que ainda não foram enviadas. Espere aparecer "Salvo" no topo antes de sair, ou elas podem ficar só neste aparelho.':'Para voltar, entre de novo com seu e-mail e senha.'},
    async()=>{if(pend){try{await saveNow();}catch(e){}}logout();});}
async function logout(){try{sessionStorage.removeItem('flow_adm_org');}catch(e){}if(sb)await sb.auth.signOut();CLOUD=false;ORG=null;PERFIL=null;location.reload();}

/* ---- TROCAR SENHA (logado · Configurações › Segurança) ---- */
function secMsg(m,kind){const e=document.getElementById('sec_msg');if(!e)return;e.style.display='block';e.textContent=m;
  if(kind==='green'){e.style.background='var(--green-bg)';e.style.color='var(--green)';}else{e.style.background='var(--red-bg)';e.style.color='var(--red)';}}
async function trocarSenha(){
  senhaEsconder();if(!sb)return;
  const n1=$('#sec_p1').value, n2=$('#sec_p2').value;
  if(!n1||n1.length<6)return secMsg('A nova senha precisa de ao menos 6 caracteres.','red');
  if(n1!==n2)return secMsg('As senhas não coincidem.','red');
  const btn=event&&event.target;if(btn)btn.disabled=true;
  const {error}=await sb.auth.updateUser({password:n1});
  if(btn)btn.disabled=false;
  if(error)return secMsg(error.message||'Não foi possível atualizar a senha.','red');
  $('#sec_p1').value='';$('#sec_p2').value='';
  secMsg('Senha atualizada com sucesso! Use a nova senha no próximo acesso.','green');
}

/* ---- ESQUECI MINHA SENHA (envia link por e-mail) ---- */
function telaEsqueci(){const b=authBox();b.style.display='flex';
  b.innerHTML=authHTML(`<div class="auth-card">
    <div class="auth-wm">Flow</div><div class="auth-by">by Lidera</div>
    <div style="font-size:16px;font-weight:700;font-family:'Inter',system-ui,sans-serif;text-align:center;margin-bottom:4px">Recuperar acesso</div>
    <div style="font-size:13px;color:var(--muted);text-align:center;line-height:1.5;margin-bottom:18px">Informe seu e-mail e enviaremos um link para você definir uma nova senha.</div>
    <div id="auth_err" style="display:none;background:var(--red-bg);color:var(--red);font-size:13px;padding:10px 12px;border-radius:10px;margin-bottom:12px"></div>
    <div id="auth_ok" style="display:none;background:var(--green-bg);color:var(--green);font-size:13px;padding:10px 12px;border-radius:10px;margin-bottom:12px"></div>
    <div class="field"><label>E-mail</label><input class="input" id="rec_email" type="email" placeholder="voce@restaurante.com" onkeydown="if(event.key==='Enter')doEsqueci()"></div>
    <button class="btn btn-primary" style="width:100%;justify-content:center;margin-top:6px" onclick="doEsqueci()">Enviar link de recuperação</button>
    <div style="text-align:center;font-size:12.5px;color:var(--muted);margin-top:14px"><a onclick="showLogin(false)" style="color:var(--navy);cursor:pointer">← Voltar ao login</a></div>
  </div>`);}
async function doEsqueci(){
  const email=$('#rec_email').value.trim();if(!email)return authErr('Informe seu e-mail.');
  const redir=location.origin+location.pathname;
  const btn=event&&event.target;if(btn)btn.disabled=true;
  const {error}=await sb.auth.resetPasswordForEmail(email,{redirectTo:redir});
  if(btn)btn.disabled=false;
  if(error)return authErr(error.message||'Não foi possível enviar o e-mail.');
  const ok=document.getElementById('auth_ok'),er=document.getElementById('auth_err');
  if(er)er.style.display='none';
  if(ok){ok.style.display='block';ok.innerHTML='Se houver uma conta com esse e-mail, o link de recuperação foi enviado. <b>Verifique sua caixa de entrada e o spam.</b>';}
}

/* ---- DEFINIR NOVA SENHA (chegou pelo link de recuperação) ---- */
function telaNovaSenha(){hideAdmin();const b=authBox();b.style.display='flex';
  b.innerHTML=authHTML(`<div class="auth-card">
    <div class="auth-wm">Flow</div><div class="auth-by">by Lidera</div>
    <div style="font-size:16px;font-weight:700;font-family:'Inter',system-ui,sans-serif;text-align:center;margin-bottom:4px">Definir nova senha</div>
    <div style="font-size:13px;color:var(--muted);text-align:center;line-height:1.5;margin-bottom:18px">Escolha uma nova senha para sua conta.</div>
    <div id="auth_err" style="display:none;background:var(--red-bg);color:var(--red);font-size:13px;padding:10px 12px;border-radius:10px;margin-bottom:12px"></div>
    <div class="field"><label>Nova senha</label>${senhaCampo('nv_p1',{placeholder:'Mínimo 6 caracteres',autocomplete:'new-password'})}</div>
    <div class="field"><label>Confirmar nova senha</label>${senhaCampo('nv_p2',{placeholder:'Repita a nova senha',autocomplete:'new-password',enter:'doNovaSenha()'})}</div>
    <button class="btn btn-primary" style="width:100%;justify-content:center;margin-top:6px" onclick="doNovaSenha()">Salvar nova senha</button>
  </div>`);}
async function doNovaSenha(){senhaEsconder();
  const n1=$('#nv_p1').value,n2=$('#nv_p2').value;
  if(!n1||n1.length<6)return authErr('A nova senha precisa de ao menos 6 caracteres.');
  if(n1!==n2)return authErr('As senhas não coincidem.');
  const btn=event&&event.target;if(btn)btn.disabled=true;
  const {error}=await sb.auth.updateUser({password:n1});
  if(btn)btn.disabled=false;
  if(error)return authErr(error.message||'Não foi possível salvar a senha.');
  try{history.replaceState(null,'',location.origin+location.pathname);}catch(e){}
  RECOVERY=false;await afterAuth();toast('Senha redefinida com sucesso!');
}
function telaMensagem(t,d){hideAdmin();const b=authBox();b.style.display='flex';b.innerHTML=authHTML(`<div class="auth-card" style="text-align:center"><div class="auth-wm">Flow</div><div class="auth-by">by Lidera</div><div style="font-size:17px;font-weight:700;margin:10px 0 6px;font-family:'Inter',system-ui,sans-serif">${t}</div><div style="font-size:13.5px;color:var(--muted);line-height:1.5">${d}</div><button class="btn btn-ghost" style="margin-top:18px" onclick="logout()">Sair</button></div>`);}

/* ---- BANNER (admin vendo cliente) ---- */
function bannerCloud(){let bn=document.getElementById('cloudBanner');if(ADMIN_MODE){if(!bn){bn=document.createElement('div');bn.id='cloudBanner';bn.className='cloud-banner';const m=document.querySelector('.main');m.insertBefore(bn,m.firstChild);}bn.style.display='flex';bn.innerHTML=`👁️ Você está vendo o cliente: <b style="margin:0 auto 0 4px">${(ORG&&ORG.nome)||''}</b><button onclick="voltarAdmin()">← Voltar ao painel</button>`;}else if(bn){bn.style.display='none';}}

/* ---- ADMIN ---- */
let adminTab='ativos';
function adminBox(){let b=document.getElementById('adminScreen');if(!b){b=document.createElement('div');b.id='adminScreen';b.className='adm-fundo';b.style.cssText='position:fixed;inset:0;z-index:250;background:var(--bg);overflow:auto';document.body.appendChild(b);}return b;}
function hideAdmin(){const b=document.getElementById('adminScreen');if(b)b.style.display='none';}
function withDB(d,fn){const bak=DB;DB=d;try{return fn();}finally{DB=bak;}}
