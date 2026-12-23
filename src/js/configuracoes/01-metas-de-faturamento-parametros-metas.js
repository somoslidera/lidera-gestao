/* ===== METAS DE FATURAMENTO (Parâmetros › Metas) =====
   fin.metasFat[ano] = { meses:{ 'AAAA-MM': {minimo, realista, desafiador} } }  ·  fin.diasTrabalho = [1..6] (0=dom)
   Nomes na tela (#137, 01/12/2026): minimo = Meta Piso, realista = Meta Alvo, desafiador = Super Meta. Só o rótulo mudou: as chaves gravadas são as mesmas.
   As três metas são digitadas (27/10/2026: mínimo deixou de ser ano anterior × IPCA). A receita do mesmo mês do ano anterior aparece só como referência de consulta. */
const META_NOME={minimo:'Meta Piso',realista:'Meta Alvo',desafiador:'Super Meta'};
const DIAS_TRAB_PADRAO=[1,2,3,4,5,6];
function diasTrabalho(){DB.fin=DB.fin||{};const d=DB.fin.diasTrabalho;return (Array.isArray(d)&&d.length)?d.map(Number):DIAS_TRAB_PADRAO.slice();}
/* ===== FERIADOS (Parâmetros › Metas de faturamento, 06/11/2026) =====
   fin.feriados = { abre:false, extras:[{data,nome}], excecoes:{'AAAA-MM-DD':true|false}, ocultos:['AAAA-MM-DD'] }
   Feriado FECHADO não conta como dia de funcionamento: meta do dia, dias que restam e compra da semana descontam. Cada cliente decide. */
function feriadosCfg(){DB.fin=DB.fin||{};let f=DB.fin.feriados;if(!f||typeof f!=='object'||Array.isArray(f)){f=DB.fin.feriados={abre:false,extras:[],excecoes:{},ocultos:[]};}if(!Array.isArray(f.extras))f.extras=[];if(!f.excecoes||typeof f.excecoes!=='object')f.excecoes={};if(!Array.isArray(f.ocultos))f.ocultos=[];return f;}
function pascoa(ano){const a=ano%19,b=Math.floor(ano/100),c=ano%100,d=Math.floor(b/4),e=b%4,f=Math.floor((b+8)/25),g=Math.floor((b-f+1)/3),h=(19*a+b-d-g+15)%30,i=Math.floor(c/4),k=c%4,l=(32+2*e+2*i-h-k)%7,m=Math.floor((a+11*h+22*l)/451),mes=Math.floor((h+l-7*m+114)/31),dia=((h+l-7*m+114)%31)+1;return new Date(ano,mes-1,dia,12);}
function feriadosNacionais(ano){const iso=d=>d.toISOString().slice(0,10);const P=pascoa(ano);const mv=(n,nome)=>{const d=new Date(P);d.setDate(P.getDate()+n);return {data:iso(d),nome};};
  const fixos=[['01-01','Confraternização Universal'],['04-21','Tiradentes'],['05-01','Dia do Trabalho'],['09-07','Independência'],['10-12','Nossa Senhora Aparecida'],['11-02','Finados'],['11-15','Proclamação da República'],['11-20','Consciência Negra'],['12-25','Natal']].map(([md,nome])=>({data:ano+'-'+md,nome}));
  return fixos.concat([mv(-48,'Carnaval (segunda)'),mv(-47,'Carnaval (terça)'),mv(-2,'Sexta-feira Santa'),mv(60,'Corpus Christi')]).sort((a,b)=>a.data.localeCompare(b.data));}
function feriadosDoAno(ano){const f=feriadosCfg();ano=+ano;const base=feriadosNacionais(ano).filter(x=>!f.ocultos.includes(x.data)).map(x=>Object.assign({fonte:'nacional'},x));
  const extras=f.extras.filter(x=>x&&/^\d{4}-\d{2}-\d{2}$/.test(x.data||'')&&+x.data.slice(0,4)===ano).map(x=>({data:x.data,nome:x.nome||'Feriado',fonte:'extra'}));
  const todos=base.concat(extras.filter(e=>!base.some(b=>b.data===e.data))).sort((a,b)=>a.data.localeCompare(b.data));
  return todos.map(x=>Object.assign(x,{abre:(x.data in f.excecoes)?!!f.excecoes[x.data]:!!f.abre}));}
let _ferCache={};
function feriadosFechados(ano){const f=feriadosCfg();const k=ano+'|'+JSON.stringify([f.abre,f.extras,f.excecoes,f.ocultos]);if(_ferCache.k!==k){_ferCache={k,set:new Set(feriadosDoAno(ano).filter(x=>!x.abre).map(x=>x.data))};}return _ferCache.set;}
function feriadoFechado(iso){return feriadosFechados(+iso.slice(0,4)).has(iso);}
function feriadosEntre(de,ate){if(!de||!ate||ate<de)return [];const out=[];for(let a=+de.slice(0,4);a<=+ate.slice(0,4);a++)feriadosDoAno(a).forEach(x=>{if(x.data>=de&&x.data<=ate)out.push(x);});return out;}
function feriadosPadraoSet(abre){feriadosCfg().abre=!!abre;save();viewFinanceiro();}
function feriadoAbreToggle(data){const f=feriadosCfg();const atual=feriadosDoAno(+data.slice(0,4)).find(x=>x.data===data);if(!atual)return;const novo=!atual.abre;if(novo===!!f.abre)delete f.excecoes[data];else f.excecoes[data]=novo;save();viewFinanceiro();}
function feriadoAdd(){const d=($('#fer_data')||{}).value||'';const nome=(($('#fer_nome')||{}).value||'').trim();if(!/^\d{4}-\d{2}-\d{2}$/.test(d))return toast('Informe a data do feriado');const f=feriadosCfg();if(feriadosDoAno(+d.slice(0,4)).some(x=>x.data===d))return toast('Essa data já está na lista');f.extras.push({data:d,nome:nome||'Feriado'});if(+d.slice(0,4)!==metasAnoSel)metasAnoSel=+d.slice(0,4);save();viewFinanceiro();}
function feriadoDel(data){const f=feriadosCfg();const n=f.extras.length;f.extras=f.extras.filter(x=>x.data!==data);if(f.extras.length===n&&!f.ocultos.includes(data))f.ocultos.push(data);delete f.excecoes[data];save();viewFinanceiro();}
function feriadoRestaurar(){feriadosCfg().ocultos=[];save();viewFinanceiro();}
function prmFeriadosHTML(ano){const f=feriadosCfg();const lista=feriadosDoAno(ano);const dm=iso=>iso.slice(8,10)+'/'+iso.slice(5,7);const DOW=['dom','seg','ter','qua','qui','sex','sáb'];const ds=diasTrabalho();
  const chips=lista.map(x=>{const dow=new Date(x.data+'T12:00:00').getDay();const foraDia=!ds.includes(dow);return `<button type="button" class="dia-chip ${x.abre?'on':''}" style="display:inline-flex;align-items:center;gap:6px${foraDia?';opacity:.55':''}" onclick="feriadoAbreToggle('${x.data}')" title="${x.abre?'Abre neste feriado: clique para marcar fechado':'Fechado neste feriado: clique para marcar que abre'}${foraDia?' · cai num dia em que a casa já não funciona':''}">${x.abre?'✓ ':''}${dm(x.data)} <span style="font-weight:500">${esc(x.nome)}</span><span class="gp-mini" style="color:inherit;opacity:.7">${DOW[dow]}</span><span onclick="event.stopPropagation();feriadoDel('${x.data}')" title="Tirar da lista" style="opacity:.6;margin-left:2px">×</span></button>`;}).join('');
  return `<div class="field" style="margin:0;min-width:0"><label>Feriados de ${ano} <span class="hint">feriado fechado não conta como dia de funcionamento</span></label>
      <div style="display:flex;gap:6px;flex-wrap:wrap;align-items:center;margin-bottom:8px"><span class="gp-mini">Por padrão a casa</span><button type="button" class="dia-chip ${f.abre?'on':''}" onclick="feriadosPadraoSet(true)">${f.abre?'✓ ':''}abre nos feriados</button><button type="button" class="dia-chip ${!f.abre?'on':''}" onclick="feriadosPadraoSet(false)">${!f.abre?'✓ ':''}fecha nos feriados</button><span class="gp-mini">· ajuste um a um abaixo (✓ = abre)</span></div>
      <div class="mf-fer">${chips||'<span class="gp-mini">Nenhum feriado na lista.</span>'}</div>
      <div style="display:flex;gap:6px;margin-top:8px;align-items:center;flex-wrap:wrap"><input type="date" class="input" id="fer_data" style="width:auto;padding:5px 8px"><input class="input" id="fer_nome" placeholder="Feriado municipal, ponto facultativo…" style="width:230px;padding:5px 8px"><button type="button" class="btn btn-ghost btn-sm" onclick="feriadoAdd()">+ Adicionar</button>${f.ocultos.length?`<a class="gp-link" onclick="feriadoRestaurar()">restaurar feriados nacionais removidos</a>`:''}</div>
    </div>`;}
function metasAno(ano){DB.fin=DB.fin||{};if(!DB.fin.metasFat||typeof DB.fin.metasFat!=='object')DB.fin.metasFat={};const k=String(ano);if(!DB.fin.metasFat[k])DB.fin.metasFat[k]={ipca:'',meses:{}};const m=DB.fin.metasFat[k];if(!m.meses||typeof m.meses!=='object')m.meses={};return m;}
function metaRefLancada(ym){const p=ym.split('-');const ymAnt=(+p[0]-1)+'-'+p[1];return lancMes(ymAnt).filter(l=>grupoTipo(l.grupo)==='receita').reduce((s,l)=>s+(+l.valor||0),0);}
function metasDoMes(ym){const ano=ym.slice(0,4);const cfg=metasAno(ano);const m=cfg.meses[ym]||{};const refL=metaRefLancada(ym);const refManual=m.ref!=null&&m.ref!==''&&+m.ref>0;const ref=refManual?+m.ref:refL;
  const minimo=+m.minimo||0;const realista=+m.realista||0;const desafiador=+m.desafiador||0;
  return {ym,ref,refManual,refLancada:refL,minimo,realista,desafiador,tem:!!(minimo||realista||desafiador),repetidaDe:metaRepetidaDe(m)};}
/* ===== META REPETIDA (#136) =====
   O mês de hoje sem meta recebe as três metas do último mês que tem meta (até 12 meses para trás; os meses vazios do meio não são preenchidos), gravadas, com a marca de origem m.repetida={de:'AAAA-MM',min,rea,des}.
   Quando grava: só quando alguém que edita metas (Financeiro completo) abre o Dashboard ou Parâmetros › Metas de faturamento.
   Não fica no normData de propósito: o normData roda ao abrir o app e gravaria no banco de todos os clientes sem ninguém ver.
   Regras: só o mês de hoje; só se algum dos 12 meses anteriores tem meta (nunca inventa); nunca sobrescreve: campo digitado ou apagado à mão
   (valor '' gravado) conta como decisão e o mês não é preenchido. Idempotente: depois de copiar, o mês deixa de estar vazio.
   A marca só vale enquanto os valores forem os copiados: editar apaga a marca, e uma aba antiga que edite sem apagá-la também a derruba. */
const META_REPETE_MESES=12;   // até quantos meses para trás a meta repetida procura
function ymAnterior(ym){const [y,m]=ym.split('-').map(Number);return m===1?(y-1)+'-12':y+'-'+String(m-1).padStart(2,'0');}
function ymCurto(ym){return MESES_CURTOS[+ym.slice(5,7)-1]+'/'+ym.slice(2,4);}
function metaRepetidaDe(m){const r=m&&m.repetida;if(!r||typeof r!=='object'||!/^\d{4}-\d{2}$/.test(r.de||''))return '';
  return ((+m.minimo||0)===(+r.min||0)&&(+m.realista||0)===(+r.rea||0)&&(+m.desafiador||0)===(+r.des||0))?r.de:'';}
function metaRepetidaTag(de,ym){return `<span class="tag tag-gray meta-repetida" title="Copiada da meta de ${ymCurto(de)} porque ${ym?ymCurto(ym):'este mês'} estava sem meta. Ao editar, a marca some." style="font-size:10.5px;white-space:nowrap">${ym?ymCurto(ym)+' ':''}repetida de ${ymCurto(de)}</span>`;}
function podeMetas(){return podeArea('financeiro')&&!finSoLanc();}
function metaMesCru(ym){const mf=(DB.fin&&DB.fin.metasFat)||{};const a=mf[ym.slice(0,4)];return (a&&a.meses&&a.meses[ym])||null;}
function metasRepetirMesAtual(){if(!podeMetas())return false;const ym=hojeISO().slice(0,7);
  const m=metaMesCru(ym);if(m&&['minimo','realista','desafiador'].some(k=>m[k]!=null))return false;   // já tem meta (ou alguém apagou à mão): não mexe
  // último mês com meta, buscando para trás até 12 meses (decisão de 01/12: mês sem ninguém no Flow não impede a cópia); só o mês de hoje é preenchido
  let ant=ym,a=null;for(let i=0;i<META_REPETE_MESES&&!a;i++){ant=ymAnterior(ant);const x=metaMesCru(ant);if(x&&['minimo','realista','desafiador'].some(k=>+x[k]>0))a=x;}
  if(!a)return false;   // nenhum mês com meta nos últimos 12: não inventa
  const v=k=>(+a[k]>0)?+a[k]:'';const min=v('minimo'),rea=v('realista'),des=v('desafiador');
  const cfg=metasAno(ym.slice(0,4));cfg.meses[ym]=Object.assign(cfg.meses[ym]||{},{minimo:min,realista:rea,desafiador:des,repetida:{de:ant,min:+min||0,rea:+rea||0,des:+des||0}});
  return true;}
function diasTrabEntre(de,ate){if(!de||!ate||ate<de)return 0;const ds=diasTrabalho();let n=0;const a=new Date(de+'T12:00:00'),b=new Date(ate+'T12:00:00');for(let d=new Date(a);d<=b;d.setDate(d.getDate()+1)){if(ds.includes(d.getDay())&&!feriadoFechado(d.toISOString().slice(0,10)))n++;}return n;}
function diasTrabMes(ym){const [y,m]=ym.split('-').map(Number);const ld=new Date(y,m,0).getDate();return diasTrabEntre(ym+'-01',ym+'-'+String(ld).padStart(2,'0'));}
/* metas somadas num período (mês atual, últimos 3, ano…) */
function metaPeriodo(R){const out={minimo:0,realista:0,desafiador:0,meses:0,tem:false,repetidas:[]};let d=new Date(R.de.slice(0,7)+'-01T12:00:00');const fim=R.ate.slice(0,7);
  while(d.toISOString().slice(0,7)<=fim){const ym=d.toISOString().slice(0,7);const m=metasDoMes(ym);
    // janela móvel (Últimos 30/7 dias, #74): só a parte da meta do mês que cai na janela, pelos dias de funcionamento
    let f=1;if(R.movel){const [yy,mm]=ym.split('-').map(Number);const ini=ym+'-01',fimM=ym+'-'+String(new Date(yy,mm,0).getDate()).padStart(2,'0');const dt=diasTrabMes(ym);f=dt>0?diasTrabEntre(R.de>ini?R.de:ini,R.ate<fimM?R.ate:fimM)/dt:0;}
    out.minimo+=m.minimo*f;out.realista+=m.realista*f;out.desafiador+=m.desafiador*f;out.meses++;if(m.tem)out.tem=true;if(m.repetidaDe&&f>0)(out.repetidas=out.repetidas||[]).push({ym,de:m.repetidaDe});d.setMonth(d.getMonth()+1);}
  out.diasTrab=diasTrabEntre(R.de,R.ate);const h=hojeISO();out.diasTrabDecorr=h<R.de?0:diasTrabEntre(R.de,h<R.ate?h:R.ate);out.diasTrabRest=Math.max(0,out.diasTrab-out.diasTrabDecorr);return out;}
function metasFatSet(ano,ym,campo,v){const cfg=metasAno(ano);if(ym){cfg.meses[ym]=cfg.meses[ym]||{};const n=parseFloat(String(v).replace(/\./g,'').replace(',','.'));cfg.meses[ym][campo]=(v===''||isNaN(n))?'':n;delete cfg.meses[ym].repetida;}save();viewFinanceiro();}   // editar tira a marca "repetida de" (#136)
function diasTrabToggle(d){d=+d;let ds=diasTrabalho();ds=ds.includes(d)?ds.filter(x=>x!==d):ds.concat([d]);if(!ds.length)return toast('Marque ao menos um dia de funcionamento');DB.fin.diasTrabalho=ds.sort();save();viewFinanceiro();}
let metasAnoSel=new Date().getFullYear();
function prmMetasFatHTML(){if(metasRepetirMesAtual())save();const ano=metasAnoSel;const cfg=metasAno(ano);const ds=diasTrabalho();const NOMES_D=['Dom','Seg','Ter','Qua','Qui','Sex','Sáb'];const MESES=['Janeiro','Fevereiro','Março','Abril','Maio','Junho','Julho','Agosto','Setembro','Outubro','Novembro','Dezembro'];
  const money=v=>v>0?fmtN(Math.round(v)):'';const tot={ref:0,min:0,rea:0,des:0};let diasAno=0;
  const ferFech=feriadosDoAno(ano).filter(x=>!x.abre&&ds.includes(new Date(x.data+'T12:00:00').getDay())).length;   // só os que caem em dia aberto descontam
  const linhas=MESES.map((nome,i)=>{const ym=ano+'-'+String(i+1).padStart(2,'0');const m=metasDoMes(ym);const dt=diasTrabMes(ym);diasAno+=dt;tot.ref+=m.ref;tot.min+=m.minimo;tot.rea+=m.realista;tot.des+=m.desafiador;
    return `<tr><td style="padding:6px 0;border-top:1px solid var(--line);white-space:nowrap"><b>${nome}</b><div class="gp-mini">${dt} dias</div>${m.repetidaDe?metaRepetidaTag(m.repetidaDe):''}</td>
      <td class="num" style="padding:6px 4px;border-top:1px solid var(--line);color:var(--muted);white-space:nowrap" title="Receita lançada em ${ano-1}, só para consulta">${m.ref>0?fmtBRL(m.ref):'<span style="color:var(--soft)">—</span>'}</td>
      <td class="num" style="padding:6px 4px;border-top:1px solid var(--line)"><input class="input" inputmode="numeric" value="${money(m.minimo)}" placeholder="—" title="${META_NOME.minimo} do mês, digitada" style="width:104px;padding:5px 8px;text-align:right" onchange="metasFatSet(${ano},'${ym}','minimo',this.value)"></td>
      <td class="num" style="padding:6px 4px;border-top:1px solid var(--line)"><input class="input" inputmode="numeric" value="${money(m.realista)}" placeholder="—" title="${META_NOME.realista} do mês: é a que o Dashboard acompanha" style="width:104px;padding:5px 8px;text-align:right;font-weight:600" onchange="metasFatSet(${ano},'${ym}','realista',this.value)"></td>
      <td class="num" style="padding:6px 4px;border-top:1px solid var(--line)"><input class="input" inputmode="numeric" value="${money(m.desafiador)}" placeholder="—" title="${META_NOME.desafiador} do mês" style="width:104px;padding:5px 8px;text-align:right" onchange="metasFatSet(${ano},'${ym}','desafiador',this.value)"></td>
      <td class="num" style="padding:6px 0 6px 6px;border-top:1px solid var(--line);color:var(--muted);white-space:nowrap">${m.realista>0&&dt?fmtBRL(m.realista/dt):'—'}</td></tr>`;}).join('');
  return `<div class="card card-pad" style="grid-column:1/-1">
    <div class="mf-head"><div class="mf-intro">Três metas por mês, digitadas com o cliente. Mês sem meta repete a do último mês com meta, com a marca "repetida de", até alguém editar.</div>
      <select class="input" style="width:auto;padding:6px 10px" aria-label="Ano das metas" onchange="metasAnoSel=+this.value;viewFinanceiro()">${[ano-1,ano,ano+1].map(a=>`<option value="${a}" ${a===ano?'selected':''}>${a}</option>`).join('')}</select></div>
    <div class="scroll-x"><table style="width:100%"><thead><tr><th style="text-align:left;padding:4px 0;font-size:10.5px;color:var(--soft)">Mês</th><th class="num" style="font-size:10.5px;color:var(--soft)" title="Receita lançada no mesmo mês do ano anterior, só para consulta">Receita ${ano-1}</th><th class="num" style="font-size:10.5px;color:var(--soft)">${META_NOME.minimo}</th><th class="num" style="font-size:10.5px;color:var(--soft)">${META_NOME.realista}</th><th class="num" style="font-size:10.5px;color:var(--soft)">${META_NOME.desafiador}</th><th class="num" style="font-size:10.5px;color:var(--soft)" title="${META_NOME.realista} dividida pelos dias de funcionamento">Referência / dia</th></tr></thead>
      <tbody>${linhas}<tr style="font-weight:700"><td style="padding:8px 0;border-top:2px solid var(--navy)">Ano</td><td class="num" style="padding:8px 4px;border-top:2px solid var(--navy)">${tot.ref>0?fmtBRL(tot.ref):'—'}</td><td class="num" style="padding:8px 4px;border-top:2px solid var(--navy)">${tot.min>0?fmtBRL(tot.min):'—'}</td><td class="num" style="padding:8px 4px;border-top:2px solid var(--navy)">${tot.rea>0?fmtBRL(tot.rea):'—'}</td><td class="num" style="padding:8px 4px;border-top:2px solid var(--navy)">${tot.des>0?fmtBRL(tot.des):'—'}</td><td style="border-top:2px solid var(--navy)"></td></tr></tbody></table></div>
    <div class="gp-mini" style="margin-top:6px">Receita ${ano-1} = o que foi lançado no mesmo mês do ano passado, só para comparar. O Dashboard acompanha a <b>${META_NOME.realista}</b> e mostra a ${META_NOME.minimo} e a ${META_NOME.desafiador} como marcos.</div>
    <div class="mf-cal">
      <div class="field" style="margin:0"><label>Dias de funcionamento <span class="hint">a meta do dia divide por eles</span></label><div class="mf-dias">${NOMES_D.map((n,i)=>{const on=ds.includes(i);return `<button type="button" class="dia-chip ${on?'on':''}" onclick="diasTrabToggle(${i})" title="${on?'Funciona: clique para tirar':'Fechado: clique para marcar'}">${on?'✓ ':''}${n}</button>`;}).join('')}</div>
        <div class="mf-resumo">Em ${ano}, a casa abre <b>${fmtN(diasAno)}</b> dias${ferFech?`, já sem os <b>${ferFech}</b> feriados em que fecha`:''}. A meta do dia é a do mês dividida pelos dias abertos dele.</div></div>
      ${prmFeriadosHTML(ano)}
    </div>
    ${prmOnde(['Dashboard (meta do período e do dia)'])}
  </div>`;}
/* meta de compra da semana: o que foi vendido na semana × CMV alvo (ou a última apuração de CMV, se houver) */
function semanaAtual(){const h=hojeISO();const d=new Date(h+'T12:00:00');const dow=(d.getDay()+6)%7;const seg=new Date(d);seg.setDate(d.getDate()-dow);const dom=new Date(seg);dom.setDate(seg.getDate()+6);const iso=x=>x.toISOString().slice(0,10);return {de:iso(seg),ate:iso(dom),hoje:h};}
/* semana de compras = a do dashboard de controle da Lidera: TERÇA a SEGUNDA (fecha na segunda, já com o fim de semana) */
function semanaCompras(h){h=h||hojeISO();const d=new Date(h+'T12:00:00');const ini=diasSoma(h,-((d.getDay()+5)%7));
  return {ini,fim:diasSoma(ini,6),antIni:diasSoma(ini,-7),antFim:diasSoma(ini,-1),hoje:h};}
const ddmm=iso=>iso?iso.slice(8,10)+'/'+iso.slice(5,7):'';
/* meta de compra da semana = regra do dashboard de controle: vendido na semana anterior (ter–seg) × CMV alvo, fixa a semana inteira;
   comprado = lançamentos do grupo CMV de terça até hoje */
function metaCompraSemana(){const S=semanaCompras();const ls=DB.lancamentos||[];const soma=f=>ls.filter(f).reduce((s,l)=>s+(+l.valor||0),0);
  const alvo=cmvAlvoRef();const vendasBase=soma(l=>l.data>=S.antIni&&l.data<=S.antFim&&grupoTipo(l.grupo)==='receita');const meta=vendasBase*alvo/100;
  const ate=S.hoje<S.fim?S.hoje:S.fim;const comprado=soma(l=>l.grupo==='CMV'&&l.data>=S.ini&&l.data<=ate);const saldo=meta-comprado;
  const status=meta<=0?(comprado>0?'semBase':'semDado'):comprado>meta?'estourou':comprado>=meta*0.85?'limite':'dentro';
  return {S,alvo,vendasBase,meta,comprado,saldo,usoPct:meta>0?comprado/meta*100:null,status};}
/* Vendas da semana: receitas da semana de compras (ter–seg); a semana passada é a base da meta de compra */
function vendasSemana(){const S=semanaCompras();const ls=DB.lancamentos||[];
  const soma=(de,a)=>ls.filter(l=>l.data>=de&&l.data<=a&&grupoTipo(l.grupo)==='receita').reduce((s,l)=>s+(+l.valor||0),0);
  const v=soma(S.ini,S.fim),vAnt=soma(S.antIni,S.antFim);
  const dias=[];for(let d=S.ini;d<=S.fim;d=diasSoma(d,1))dias.push(soma(d,d));let ult=-1;dias.forEach((x,i)=>{if(x>0||diasSoma(S.ini,i)<=S.hoje)ult=i;});
  return {de:S.ini,ate:S.fim,rot:(S.ini.slice(5,7)===S.fim.slice(5,7)?S.ini.slice(8,10):ddmm(S.ini))+' a '+ddmm(S.fim),v,vAnt,antIni:S.antIni,antFim:S.antFim,dias:dias.slice(0,ult+1)};}
const CP_COR_FLOW={estourou:'var(--red)',limite:'var(--amber)',dentro:'var(--green)',semBase:'var(--muted)',semDado:'var(--muted)'};
function reguaCentros(){const o=reguaPLL();return DRE_CENTROS.map(c=>{const x=Object.assign({},c,o[c.id]||{});
  if(x.min!=null&&!(x.min>=0))delete x.min;if(!(x.max>0))x.max=c.max;
  x.ref=x.min!=null?fmtN(x.min,x.min%1?1:0)+'% a '+fmtN(x.max,x.max%1?1:0)+'%':'≤ '+fmtN(x.max,x.max%1?1:0)+'%';return x;});}
function reguaLucro(){const v=+reguaPLL().lucro;return v>0?v:DRE_LUCRO_REF;}
function reguaSet(id,campo,v){DB.fin.reguaPLL=DB.fin.reguaPLL||{};const n=parseFloat(String(v).replace(',','.'));
  if(id==='lucro'){if(n>0)DB.fin.reguaPLL.lucro=n;else delete DB.fin.reguaPLL.lucro;}
  else{const o=DB.fin.reguaPLL[id]||{};if(isFinite(n)&&n>=0)o[campo]=n;else delete o[campo];if(o.min!=null&&o.max!=null&&o.min>o.max)o.min=o.max;if(Object.keys(o).length)DB.fin.reguaPLL[id]=o;else delete DB.fin.reguaPLL[id];}
  save();viewFinanceiro();}
function reguaReset(){delete DB.fin.reguaPLL;save();viewFinanceiro();toast('Régua de volta ao padrão PLL');}
function dreCentroDe(grupo,sub){const g=lmNorm(grupo),s=lmNorm(sub);
  if(g==='cmv')return 'cmv';
  if(g==='mao de obra'||g==='encargos sociais'||g==='beneficios')return 'cmo';
  if(g==='impostos')return 'impostos';
  if(g==='publicidade'||g.includes('marketing'))return 'mkt';
  if(s.includes('manuten'))return 'manut';
  if(g==='despesas financeiras'&&s.includes('taxa')&&(s.includes('cart')||s.includes('receb')))return 'taxas';
  return 'fixas';}
function dreCentros(d){const alvo=DB.cmvAlvo||30;const cs=reguaCentros().map(c=>Object.assign({},c,{total:0,itens:[]}));const m={};cs.forEach(c=>m[c.id]=c);
  m.cmv.max=alvo;m.cmv.ref='≤ '+fmtN(alvo,alvo%1?1:0)+'%';   // o CMV usa a meta do próprio restaurante (padrão 30%)
  Object.keys(d.despesa).forEach(g=>Object.entries(d.despesa[g]).forEach(([sub,v])=>{const c=m[dreCentroDe(g,sub)];c.total+=v;c.itens.push({g,s:sub,v});}));
  cs.forEach(c=>c.itens.sort((a,b)=>b.v-a.v));return cs;}
function dreCentroStatus(c,p,temRec){if(!temRec)return {cor:'var(--soft)',txt:''};
  if(!(c.total>0))return {cor:'var(--green)',txt:'sem gasto no mês'};   // zerado fica verde, não amarelo
  if(c.min!=null&&p<c.min)return {cor:'var(--amber)',txt:'abaixo da faixa'};
  if(p<=c.max)return {cor:'var(--green)',txt:'dentro'};
  if(p<=c.max*1.15)return {cor:'var(--amber)',txt:'no limite'};
  return {cor:'var(--red)',txt:'acima'};}
const dreOpen=new Set();   // centros começam recolhidos: o DRE abre em 7 linhas
function dreToggleCentro(id){if(dreOpen.has(id))dreOpen.delete(id);else dreOpen.add(id);viewDRE();}
const dreCollapsed=new Set();
/* Prime cost: CMV + CMO, o custo primário do restaurante. Na DRE é um nível acima dos dois centros (aberto por padrão; recolhe como
   a receita). Teto = soma dos tetos de CMV e CMO da régua PLL, sem parâmetro novo. Só exibição: nada vai para a base. */
const DRE_PC_IDS=['cmv','cmo'];
function drePrimeCost(centros){const cs=centros.filter(c=>DRE_PC_IDS.includes(c.id));const max=cs.reduce((s,c)=>s+(+c.max||0),0);
  return {id:'pc',nome:'Prime cost',total:cs.reduce((s,c)=>s+(+c.total||0),0),max,ref:'≤ '+fmtN(max,max%1?1:0)+'%',itens:[].concat(...cs.map(c=>c.itens||[]))};}
let DRE_PC_INI=false;   // planilha: o Prime cost começa aberto (uma vez por sessão; depois vale o que a pessoa escolheu)
function dreToggle(g){if(dreCollapsed.has(g))dreCollapsed.delete(g);else dreCollapsed.add(g);viewDRE();}
/* Recolher tudo / Expandir tudo (#489): botões do componente de sanfona (sanfonaAcoesHTML), com o estado nos mesmos conjuntos da tela.
   Lista: receita e os 5 centros. Planilha: as linhas recolhíveis (plTodas). Só na memória da tela, nada vai para a base. */
function dreTodos(fechar){const ids=reguaCentros().map(c=>c.id);let n=0;const pr=dreCollapsed.has('__rec__');
  const pc=dreCollapsed.has('__pc__');
  if(fechar){if(!pr){dreCollapsed.add('__rec__');n++;}if(!pc){dreCollapsed.add('__pc__');n++;}ids.forEach(id=>{if(dreOpen.delete(id))n++;});}
  else{if(pr){dreCollapsed.delete('__rec__');n++;}if(pc){dreCollapsed.delete('__pc__');n++;}ids.forEach(id=>{if(!dreOpen.has(id)){dreOpen.add(id);n++;}});}
  viewDRE();return n;}
/* PDF dos 12 meses que terminam no mês escolhido (#489, decisão 0003): só visão por mês; as linhas saem como estão na tela
   (recolhido sai recolhido); colunas = 12 meses + Total + % da receita do total; sem A.H. nem Meta. */
const DRE_MES_CURTO=['jan','fev','mar','abr','mai','jun','jul','ago','set','out','nov','dez'];
function dreMesCurto(ym){return DRE_MES_CURTO[(+ym.slice(5,7))-1]+'/'+ym.slice(2,4);}
function drePdfModelo(per){
  const {D,L,totRec}=drePlanilhaDados(per,12,false);
  const tipoDe=ln=>ln.l==='cen'||ln.l==='rec'||ln.l==='pc'?'grupo':(ln.l==='lucro'||ln.l==='margem')?'total':'sub';
  const vis=L.filter(ln=>!ln.pai||plAberta(ln,L));
  const fm=(v,ln)=>v==null?'—':ln.fmt==='pct'?fmtPct(v):(v?fmtN(v,2):'—');
  const linhas=vis.map(ln=>{const ps=ln.fmt==='pct'?'':(totRec&&ln.tot!=null?fmtPct(ln.l==='lucro'||ln.l==='rec'||ln.l==='rec-s'?ln.tot/totRec*100:Math.abs(ln.tot)/totRec*100):'—');
    return {tipo:tipoDe(ln),cels:[ln.nome].concat(D.map(x=>fm(ln.v[x.p.k],ln)),[fm(ln.tot,ln),ps])};});
  const colunas=[{cab:'Valores em R$',larg:46,alin:'left'}].concat(D.map(x=>({cab:dreMesCurto(x.p.ym)})),[{cab:'Total'},{cab:'% receita'}]);   // meses, Total e % pegam a largura do maior valor
  return {colunas,linhas,de:D[0].p.ym,ate:D[D.length-1].p.ym};}
async function dreBaixarPDF(btn){const per=drePerAtual();if(per.agr!=='mes')return;
  const t0=btn?btn.textContent:'';if(btn){btn.disabled=true;btn.textContent='Gerando PDF…';}
  try{const m=drePdfModelo(per);
    await relatorioPDF({arquivo:'DRE-12-meses-'+m.ate+'.pdf',titulo:'DRE · '+dreMesCurto(m.de)+' a '+dreMesCurto(m.ate)+' · valores em reais',colunas:m.colunas,linhas:m.linhas,paisagem:true,fonte:8});
    toast('PDF da DRE gerado.');
  }catch(e){toast(e&&e.message?e.message:'Não consegui gerar o PDF.');}
  finally{if(btn){btn.disabled=false;btn.textContent=t0;}}}

/* ----- A.H. % · análise horizontal (#316) -----
   Só exibição: lê os mesmos números que a tela já mostra e nunca grava no DB. A escolha liga/desliga fica no aparelho (flow_ah).
   Variação = (atual − anterior) / |anterior|. Anterior zerado ou ausente: "—" (nunca infinito nem 0%).
   bom: 1 = subir é bom (receita, saldo, lucro), -1 = subir é ruim (despesa), 0 = sem cor. */
let AH_MEM=null;
function ahOn(){if(AH_MEM!==null)return AH_MEM;try{return localStorage.getItem('flow_ah')==='1';}catch(e){return false;}}
function ahToggle(){const v=!ahOn();AH_MEM=v;try{localStorage.setItem('flow_ah',v?'1':'0');}catch(e){}if(current==='financeiro')viewFinanceiro();else viewDRE();}
function ahPct(atual,ant){if(atual==null||ant==null)return null;atual=+atual;ant=+ant;if(!isFinite(atual)||!isFinite(ant)||Math.abs(ant)<0.005)return null;return (atual-ant)/Math.abs(ant)*100;}
function ahHTML(p,bom){if(p==null)return '<span class="ah ah-nd" data-ah="">—</span>';
  const t=fmtN(Math.abs(p),1),z=t==='0,0',sinal=z?'':(p>0?'+':'−');
  const cor=z||!bom?'var(--soft)':(p*bom>0?'var(--green)':'var(--red)');
  return `<span class="ah" data-ah="${p.toFixed(4)}" style="color:${cor}">${sinal}${t}%</span>`;}
function ahBtnHTML(){const on=ahOn();return `<div class="pill-filter ah-tog" role="group" aria-label="Análise horizontal"><button type="button" data-ah-btn class="${on?'on':''}" aria-pressed="${on}" onclick="ahToggle()" title="Mostra a variação (A.H. %) de cada período contra o anterior">A.H.</button></div>`;}
/* ----- DRE: alternador de análise (#488, decisão 0002) -----
   Uma análise por vez: nenhuma · A.H. · A.V. · Meta. Só exibição: lê o que a DRE já calcula e nunca grava no DB; a escolha fica no
   aparelho (flow_dre_analise). A lista não tem A.V. (a coluna "% da receita" já é a A.V. dela). O Fluxo de caixa segue com o botão A.H. (flow_ah).
   Meta = Régua PLL (reguaCentros/reguaLucro; o CMV usa o CMV alvo do restaurante), a mesma de dreCentroStatus.
   Diferença do centro = realizado − teto: pontos percentuais da receita e reais (realizado − teto × receita); positivo = gastou acima da meta.
   Lucro = realizado − meta de lucro (positivo = verde). Receita bruta: só no mês, contra a Meta Alvo (diferença em % da meta e em reais);
   sem receita no período, sem meta do mês ou fora do mês: "—". Subcategoria não tem meta: "—". */
const DRE_ANALISES=[['nenhuma','Nenhuma'],['ah','A.H.'],['av','A.V.'],['meta','Meta']];
const DRE_AN_DICA={ah:'Variação de cada período contra o anterior',av:'Quanto cada linha pesa na receita do período',meta:'Diferença entre o realizado e a meta de cada centro (régua PLL)'};
function dreAnalise(modo){let v='',ok=false;try{v=localStorage.getItem('flow_dre_analise')||'';}catch(e){}
  ok=DRE_ANALISES.some(([k])=>k===v);
  if(!ok){v=ahOn()?'ah':'nenhuma';try{localStorage.setItem('flow_dre_analise',v);}catch(e){}}   // 1ª vez: quem já usava a A.H. na DRE continua com ela
  return v==='av'&&modo!=='planilha'?'nenhuma':v;}
function dreSetAnalise(v){if(!DRE_ANALISES.some(([k])=>k===v))return;const at=dreAnalise(ehMobile()?'lista':dreModo());
  const novo=(v==='ah'&&at==='ah')?'nenhuma':v;   // tocar de novo na A.H. ligada desliga (como o botão de antes)
  try{localStorage.setItem('flow_dre_analise',novo);}catch(e){}viewDRE();}
function dreAnaliseHTML(modo){const at=dreAnalise(modo);
  return `<span class="fx-rot fxp-rot no-print">Análise</span><div class="pill-filter dre-an ah-tog" role="group" aria-label="Análise da DRE">${DRE_ANALISES.filter(([k])=>k!=='av'||modo==='planilha').map(([k,l])=>`<button type="button" data-dre-an="${k}"${k==='ah'?' data-ah-btn':''} class="${at===k?'on':''}" aria-pressed="${at===k}" onclick="dreSetAnalise('${k}')"${DRE_AN_DICA[k]?` title="${DRE_AN_DICA[k]}"`:''}>${l}</button>`).join('')}</div>`;}
/* A.V. de uma linha: valor ÷ receita do período, em %. Sem receita (ou zerada): null. */
function avPct(v,rec){v=+v;rec=+rec;if(!isFinite(v)||!isFinite(rec)||!(rec>0))return null;return v/rec*100;}
function avHTML(p){if(p==null)return '<span class="ah ah-nd av" data-av="">—</span>';return `<span class="ah av" data-av="${p.toFixed(4)}" style="color:var(--muted)">${fmtPct(p)}</span>`;}
/* Diferença para a meta. Cada função devolve null (mostra "—") ou {pp,rs,un,cor}: pp em pontos percentuais da receita (un 'pp') ou em % da meta (un '%', só a receita). */
function dreMetaCentro(c,total,rec){total=+total||0;rec=+rec||0;if(!(rec>0))return null;const p=total/rec*100,teto=+c.max;
  return {pp:p-teto,rs:total-teto*rec/100,un:'pp',cor:dreCentroStatus(Object.assign({},c,{total}),p,true).cor};}
function dreMetaLucro(lucro,rec){lucro=+lucro||0;rec=+rec||0;if(!(rec>0))return null;const meta=reguaLucro(),p=lucro/rec*100;
  return {pp:p-meta,rs:lucro-meta*rec/100,un:'pp',cor:p-meta>=0?'var(--green)':'var(--red)'};}
function dreMetaReceita(rec,per){rec=+rec||0;if(!per||per.agr!=='mes'||!(rec>0))return null;const m=metaMesCru(per.ym),meta=m&&+m.realista>0?+m.realista:0;if(!meta)return null;
  const base=m&&+m.minimo>0?+m.minimo:0;   // abaixo da Meta Alvo: âmbar se bateu a Meta Piso, vermelho se nem ela
  return {pp:(rec-meta)/meta*100,rs:rec-meta,un:'%',cor:rec>=meta?'var(--green)':(base&&rec>=base?'var(--amber)':'var(--red)')};}
function dreSinal(v,d){const t=fmtN(Math.abs(v),d);return (t==='0'||t==='0,0'||t==='0,00'?'':v>0?'+':'−')+t;}
function dreMetaTxt(m,curto){const r=Math.abs(m.rs);   // curto (celular): reais inteiros, para a coluna caber nos 390 px
  return {pp:dreSinal(m.pp,1)+(m.un==='%'?'%':' p.p.'),rs:(m.rs>0.004?'+':m.rs<-0.004?'−':'')+(curto?'R$\u00a0'+fmtN(Math.round(r),0):fmtBRL(r))};}
function dreMetaHTML(m){if(!m)return '<span class="ah ah-nd dre-meta-nd" data-meta="">—</span>';const t=dreMetaTxt(m,ehMobile());
  return `<span class="dre-meta" data-meta="${m.pp.toFixed(4)}" data-meta-rs="${m.rs.toFixed(2)}" style="color:${m.cor}"><b>${t.pp}</b><small>${t.rs}</small></span>`;}
/* ----- DRE por período (#316): mesmas visões do Fluxo ----- */
/* Ver por Dia · Semana · Mês · Trimestre · Semestre · Ano, e Lista (um período, como sempre foi o do mês) ou Planilha (períodos lado a lado,
   só no computador). Tudo sai do mesmo dreLancDe; o que muda é só o recorte. Visão, agrupamento e A.H. ficam no aparelho. */
const DRE_MODOS=[['lista','Lista'],['planilha','Planilha']];
const DRE_COLS={dia:14,semana:8,mes:6,tri:4,sem:4,ano:3};   // quantos períodos a planilha mostra, terminando no escolhido
let dreRef='';   // data dentro do período escolhido (só vale para os agrupamentos que não são mês)
function dreAgr(){let v='';try{v=localStorage.getItem('flow_dre_agr')||'';}catch(e){}return AGR_ROT[v]?v:'mes';}
function dreSetAgr(v){if(!AGR_ROT[v])return;try{localStorage.setItem('flow_dre_agr',v);}catch(e){}viewDRE();}
function dreModo(){if(ehMobile())return 'lista';let v='';try{v=localStorage.getItem('flow_dre_modo')||'';}catch(e){}return v==='planilha'?'planilha':'lista';}
function dreSetModo(v){if(!DRE_MODOS.some(([k])=>k===v))return;try{localStorage.setItem('flow_dre_modo',v);}catch(e){}viewDRE();}
function dreSetRef(iso){if(!iso)return;dreRef=iso;lancYM=iso.slice(0,7);viewDRE();}
function drePerAtual(){const agr=dreAgr();return agrPeriodo(agr==='mes'||!dreRef?curYM()+'-01':dreRef,agr);}
function dreDe(p){return p.agr==='mes'?dreLanc(p.ym):dreLancIntervalo(p.de,p.ate);}
function dreCmvDe(p){return p.agr==='mes'?dreCmvSplit(p.ym):dreCmvSplitDe((DB.lancamentos||[]).filter(l=>l.data>=p.de&&l.data<=p.ate),(function(){try{return contasAbertas(p.de,p.ate);}catch(e){return [];}})());}
function dreTemLanc(p){return p.agr==='mes'?lancMes(p.ym).length>0:(DB.lancamentos||[]).some(l=>l.data>=p.de&&l.data<=p.ate);}
function drePickHTML(p){if(p.agr==='mes')return `<input type="month" class="input" style="max-width:170px" value="${p.ym}" onchange="dreSetRef(this.value+'-01')" aria-label="Mês">`;
  if(p.agr==='dia'||p.agr==='semana')return `<input type="date" class="input" style="max-width:170px" value="${p.de}" onchange="dreSetRef(this.value)" aria-label="${p.agr==='dia'?'Dia':'Semana que contém o dia'}">`;
  const ds=(DB.lancamentos||[]).map(l=>l.data).filter(Boolean).sort();const ini=ds.length?ds[0]:hojeISO();let q=agrPeriodo(ini<p.de?ini:p.de,p.agr);const lim=agrPeriodo(hojeISO()>p.ate?hojeISO():p.ate,p.agr).k;
  const ops=[];for(let i=0;i<60;i++){ops.push(q);if(q.k===lim)break;q=agrProximo(q);}
  return `<select class="input" style="max-width:170px" onchange="dreSetRef(this.value)" aria-label="${AGR_ROT[p.agr]}">${ops.map(o=>`<option value="${o.de}"${o.k===p.k?' selected':''}>${esc(o.rot)}</option>`).join('')}</select>`;}
function dreCabHTML(per,modo){const mob=ehMobile(),rot=per.agr==='mes'?ymLabel(per.ym):per.rot;
  return `<div style="display:flex;justify-content:space-between;align-items:center;gap:12px;margin-bottom:10px;flex-wrap:wrap">
    <div style="font-size:13px;color:var(--muted)">${modo!=='lista'?'Até':'Período'}: <b style="color:var(--ink);text-transform:capitalize">${esc(rot)}</b> · alimentado pelos <b>Lançamentos</b> do Financeiro</div>
    <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap">${drePickHTML(per)}</div></div>
  <div class="fx-bar"><span class="fx-rot">Ver por</span><div class="pill-filter dre-agr" role="group" aria-label="Ver o DRE por">${FLUXO_VISOES.map(([k,l])=>`<button type="button" data-dreagr="${k}" class="${per.agr===k?'on':''}" aria-pressed="${per.agr===k}" onclick="dreSetAgr('${k}')">${l}</button>`).join('')}</div>${mob||modo==='grafico'?'':`<span class="fx-rot fxp-rot no-print">Mostrar em</span><div class="pill-filter dre-modo" role="group" aria-label="Mostrar o DRE em">${DRE_MODOS.map(([k,l])=>`<button type="button" data-drem="${k}" class="${modo===k?'on':''}" aria-pressed="${modo===k}" onclick="dreSetModo('${k}')">${l}</button>`).join('')}</div>`}${modo==='grafico'?'':dreAnaliseHTML(modo)}</div>
  <div class="print-only fx-visao-pr" style="font-size:11px;color:var(--soft);margin-bottom:6px">Visão ${({dia:'por dia',semana:'por semana (segunda a domingo)',mes:'por mês',tri:'por trimestre',sem:'por semestre',ano:'por ano'})[per.agr]}${modo==='planilha'?' · em planilha (períodos nas colunas)':''}${modo==='grafico'?' · em gráfico':({ah:' · com A.H. % contra o período anterior',av:' · com A.V. % (peso na receita do período)',meta:' · com a diferença para a meta (régua PLL)'})[dreAnalise(modo)]||''}</div>`;}
/* linhas da DRE em planilha: n períodos terminando em per. Serve a tela (n = DRE_COLS, sem as colunas vazias do começo) e o PDF (#489: 12 meses, todos) */
function drePlanilhaDados(per,n,cortaVazios){
  const agr=per.agr;const r2=v=>+(+v||0).toFixed(2);
  let ps=[per];for(let i=1;i<n;i++)ps.unshift(agrAnterior(ps[0]));
  let D=ps.map(p=>({p,d:dreDe(p)}));D.forEach(x=>{x.tem=Object.keys(x.d.receita).length>0||Object.keys(x.d.despesa).length>0;});
  if(cortaVazios){let i0=0;while(i0<D.length-1&&!D[i0].tem)i0++;D=D.slice(i0);}
  const dow=['dom','seg','ter','qua','qui','sex','sáb'];
  const cols=D.map(x=>{const p=x.p;let cab=esc(p.rot);
    if(agr==='dia')cab=`<span class="fxp-sem">${dow[new Date(p.de+'T12:00:00').getDay()]}</span>${fmtDataBR(p.de).slice(0,5)}`;
    else if(agr==='semana')cab=`${fmtDataBR(p.de).slice(0,5)}<br>a ${fmtDataBR(p.ate).slice(0,5)}`;
    return {k:p.k,cab,tit:p.rot};});
  const mapa=f=>Object.fromEntries(D.map(x=>[x.p.k,r2(f(x))]));
  const soma=o=>r2(Object.values(o).reduce((a,b)=>a+b,0));
  const L=[];
  const vRec=mapa(x=>x.d.recTot);
  L.push({l:'rec',nome:'Receita bruta',v:vRec,tot:soma(vRec),cls:'fxp-tipo fxp-ent',k:'dre|rec',bom:1,meta:Object.fromEntries(D.map(x=>[x.p.k,dreMetaReceita(x.d.recTot,x.p)]))});
  const subsRec={};D.forEach(x=>Object.keys(x.d.receita).forEach(g=>Object.keys(x.d.receita[g]).forEach(sb=>{subsRec[g+'\u0001'+sb]=[g,sb];})));
  Object.keys(subsRec).sort((a,b)=>subsRec[a][1].localeCompare(subsRec[b][1],'pt-BR')).forEach(key=>{const [g,sb]=subsRec[key];const m=mapa(x=>(x.d.receita[g]||{})[sb]||0);
    L.push({l:'rec-s',nome:sb,v:m,tot:soma(m),cls:'fxp-sub',pai:'dre|rec',bom:1});});
  const CD=D.map(x=>dreCentros(x.d));const ids=reguaCentros().map(c=>c.id);const PC_K='dre|pc',pc1=ids.find(id=>DRE_PC_IDS.includes(id));
  ids.forEach(id=>{const cs=CD.map(a=>a.find(c=>c.id===id));const nome=cs[0].nome,noPC=DRE_PC_IDS.includes(id);
    if(id===pc1){const pcs=CD.map(a=>drePrimeCost(a));const pp=Object.fromEntries(D.map((x,i)=>[x.p.k,r2(pcs[i].total)]));
      L.push({l:'pc',nome:'Prime cost (CMV + CMO)',v:Object.fromEntries(Object.entries(pp).map(([k,v])=>[k,v?-v:0])),a:pp,tot:-soma(pp),cls:'fxp-tipo fxp-sai',k:PC_K,bom:-1,meta:Object.fromEntries(D.map((x,i)=>[x.p.k,dreMetaCentro(pcs[i],pcs[i].total,x.d.recTot)]))});}
    const pos=Object.fromEntries(D.map((x,i)=>[x.p.k,r2(cs[i].total)]));const neg=Object.fromEntries(Object.entries(pos).map(([k,v])=>[k,v?-v:0]));
    L.push(Object.assign({l:'cen',nome,v:neg,a:pos,tot:-soma(pos),cls:'fxp-tipo fxp-sai'+(noPC?' fxp-sub fxp-n2':''),k:'dre|c|'+id,bom:-1,meta:Object.fromEntries(D.map((x,i)=>[x.p.k,dreMetaCentro(cs[i],cs[i].total,x.d.recTot)]))},noPC?{pai:PC_K}:{}));
    const its={};cs.forEach(c=>c.itens.forEach(it=>{its[it.g+'\u0001'+it.s]=[it.g,it.s];}));
    Object.keys(its).sort((a,b)=>its[a][1].localeCompare(its[b][1],'pt-BR')).forEach(key=>{const [g,sb]=its[key];
      const ps2=Object.fromEntries(D.map((x,i)=>[x.p.k,r2((cs[i].itens.find(it=>it.g===g&&it.s===sb)||{v:0}).v)]));
      const ng=Object.fromEntries(Object.entries(ps2).map(([k,v])=>[k,v?-v:0]));
      L.push({l:'cen-s',nome:g+' › '+sb,v:ng,a:ps2,tot:-soma(ps2),cls:'fxp-sub'+(noPC?' fxp-n3':''),pai:'dre|c|'+id,bom:-1});});});
  const vLuc=mapa(x=>x.d.resultado);
  L.push({l:'lucro',nome:'(=) Lucro líquido',v:vLuc,tot:soma(vLuc),cls:'fxp-saldo fxp-sep',sinal:1,bom:1,meta:Object.fromEntries(D.map(x=>[x.p.k,dreMetaLucro(x.d.resultado,x.d.recTot)]))});
  const totRec=soma(vRec);
  const mg=Object.fromEntries(D.map(x=>[x.p.k,x.d.recTot?r2(x.d.resultado/x.d.recTot*100):null]));
  L.push({l:'margem',nome:'Margem líquida (% da receita)',v:mg,tot:totRec?r2(soma(vLuc)/totRec*100):null,cls:'fxp-saldo fxp-fim',fmt:'pct',semAh:true});
  return {D,cols,L,totRec};
}
function drePlanilha(){
  const per=drePerAtual(),agr=per.agr;
  if(!DRE_PC_INI){DRE_PC_INI=true;FLUXO_PL_ABERTOS.add('dre|pc');}
  const {D,cols,L}=drePlanilhaDados(per,DRE_COLS[agr],true);const an=dreAnalise('planilha');
  const vazio=!D.some(x=>x.tem);
  $('#view').innerHTML=dreCabHTML(per,'planilha')+(vazio?`<div class="card card-pad">${emptyState('Sem lançamentos neste período','Registre receitas e despesas em Financeiro › Lançamentos para gerar o DRE.','go(&#39;financeiro&#39;)')}</div>`
    :`<div class="card card-pad" style="max-width:none"><div class="section-head"><div><div class="ttl">Demonstrativo de Resultado (DRE)</div><div class="desc">Cada período com as mesmas regras do DRE mensal: competência, taxas de recebimento calculadas e centros da referência PLL. Despesas em negativo.</div></div><div class="dre-acoes" style="display:flex;gap:8px;align-items:center;flex-wrap:wrap">${sanfonaAcoesHTML('dre-planilha',plTodas)}${agr==='mes'?'<button type="button" class="btn btn-ghost btn-sm" id="drePdfBtn" onclick="dreBaixarPDF(this)">Baixar PDF (12 meses)</button>':''}</div></div>${plTabelaHTML(cols,L,{visao:agr,rotNm:'Valores em R$',analise:an,rec:L[0].v})}</div>`);
  $('#view').insertAdjacentHTML('afterbegin',grafSubabasHTML('dre'));if(current==='financeiro'&&finTab==='dre')$('#view').insertAdjacentHTML('afterbegin',finTabsHTML());
}
function viewDRE(){
  if(grafVista('dre')==='grafico'){dreGrafico();$('#view').insertAdjacentHTML('afterbegin',grafSubabasHTML('dre'));if(current==='financeiro'&&finTab==='dre')$('#view').insertAdjacentHTML('afterbegin',finTabsHTML());return;}   // sub-aba Gráfico (#318)
  if(dreModo()==='planilha'){drePlanilha();return;}
  const per=drePerAtual(), ym=per.ym, d=dreDe(per), rec=d.recTot;
  const pct=v=>rec?v/rec*100:0;
  const pctTxt=v=>rec?fmtPct(v/rec*100):'—'; // sem receita lançada, % sobre receita não faz sentido
  const cmvRS=Object.values(d.despesa['CMV']||{}).reduce((a,b)=>a+b,0);
  const cmvPct=pct(cmvRS), alvo=DB.cmvAlvo||30;
  const cmvCls=cmvClasse(cmvPct);const cmvStatus=cmvCls==='excelente'?['CMV excelente','var(--green)']:cmvCls==='atencao'?['dentro do aceitável','var(--amber)']:['acima da meta','var(--red)'];
  const centros=dreCentros(d);const cs2=dreCmvDe(per);
  const mob=ehMobile();   // no celular a referência vai embaixo do nome (3 colunas); no desktop tem coluna própria
  const recGrupos=Object.keys(d.receita);
  const lucro=d.resultado;
  const barC=v=>v>=15?'var(--green)':v>=0?'var(--amber)':'var(--red)';
  const temLanc=dreTemLanc(per);
  // A.H. % (#316): o período anterior da mesma visão, lido do mesmo dreLancDe; sem lançamento nele, tudo vira "—"
  const an=dreAnalise('lista'),meta=an==='meta',ah=an==='ah',perA=agrAnterior(per),dp=ah?dreDe(perA):null,dpOk=!!(dp&&(dp.recTot||dp.despTot));
  const aRec=dpOk?dp.recTot:null,aLucro=dpOk?dp.resultado:null;
  const aRecSub=(g,s)=>dpOk&&dp.receita[g]&&dp.receita[g][s]!=null?dp.receita[g][s]:null;
  const aCentro={},aItem={};if(dpOk){dreCentros(dp).forEach(c=>{aCentro[c.id]=c.total;c.itens.forEach(x=>{aItem[x.g+'\u0001'+x.s]=x.v;});});}
  const aCs2=dpOk?dreCmvDe(perA):{cozinha:null,bebidas:null};
  const tdAH=(a,b,bom)=>ah?`<td class="num ah-c" title="contra ${esc(perA.agr==='mes'?ymLabel(perA.ym):perA.rot)}">${ahHTML(ahPct(a,b),bom)}</td>`:'';
  const nCol=(mob?3:4)+(ah?1:0)+(meta?1:0);
  const tdM=m=>meta?`<td class="num dre-meta-c">${dreMetaHTML(m)}</td>`:'';
  $('#view').innerHTML=`
  ${dreCabHTML(per,'lista')}
  ${!temLanc?`<div class="card card-pad">${emptyState(per.agr==='mes'?'Sem lançamentos neste mês':'Sem lançamentos neste período','Registre receitas e despesas em Financeiro › Lançamentos para gerar o DRE.','go(&#39;financeiro&#39;)')}</div>`:`
  <div style="display:grid;grid-template-columns:1.3fr 1fr;gap:20px" class="dash-grid">
    <div class="card"><div class="card-pad" style="padding-bottom:6px;display:flex;justify-content:space-between;align-items:flex-start;gap:10px;flex-wrap:wrap"><div><div class="ttl">Demonstrativo de Resultado (DRE)</div><div class="desc">Resultado real ${per.agr==='mes'?'do mês':'do período'}, receitas e despesas lançadas</div></div>${sanfonaAcoesHTML('dre-lista',dreTodos)}</div>
      <table class="dre-table${ah||meta?' dre-ah':''}${meta?' dre-mt':''}"><tbody>
        <tr style="font-size:10px;text-transform:uppercase;letter-spacing:.5px;color:var(--soft)"><td style="padding:4px 13px"></td><td class="num" style="padding:4px 13px">R$</td>${ah?'<td class="num ah-c" style="padding:4px 6px;white-space:nowrap" title="Variação contra o mês anterior">A.H. %</td>':''}<td class="num" style="padding:4px 13px">% receita</td>${meta?'<td class="num dre-meta-c" style="padding:4px 8px;white-space:nowrap" title="Realizado menos a meta da régua PLL: pontos percentuais e reais">Dif. meta</td>':''}${mob?'':'<td class="num" style="padding:4px 13px;white-space:nowrap">Ref. PLL</td>'}</tr>
        ${(function(){const colR=dreCollapsed.has('__rec__');return `<tr class="grp" onclick="dreToggle('__rec__')" style="cursor:pointer"><td><span style="display:inline-block;width:12px;color:var(--muted)">${colR?'▸':'▾'}</span> Receita Bruta</td><td class="num">${fmtBRL(rec)}</td>${tdAH(rec,aRec,1)}<td class="num" style="color:var(--soft)">${rec?'100%':'—'}</td>${tdM(dreMetaReceita(rec,per))}${mob?'':'<td></td>'}</tr>`
          +(colR?'':recGrupos.map(g=>Object.entries(d.receita[g]).map(([s,v])=>`<tr class="ind"><td>${esc(s)}</td><td class="num">${fmtBRL(v)}</td>${tdAH(v,aRecSub(g,s),1)}<td class="num" style="color:var(--soft)">${pctTxt(v)}</td>${tdM(null)}${mob?'':'<td></td>'}</tr>`).join('')).join(''));})()}
        ${(function(){const pcAb=!dreCollapsed.has('__pc__'),pc=drePrimeCost(centros),pcSt=dreCentroStatus(pc,pct(pc.total),!!rec);
          const pcLinha=`<tr class="dre-pc" onclick="dreToggle('__pc__')" style="cursor:pointer" title="CMV + CMO: o custo primário. Clique para ${pcAb?'recolher':'abrir'}"><td style="font-size:11px;letter-spacing:.5px;color:var(--gold);text-transform:uppercase;font-weight:700;padding:10px 13px 8px"><span style="display:inline-block;width:12px;color:var(--muted)">${pcAb?'▾':'▸'}</span> Prime cost <span style="font-weight:500;text-transform:none;letter-spacing:0;color:var(--soft)">(CMV + CMO)</span>${mob?`<div style="font-size:10.5px;font-weight:500;letter-spacing:0;text-transform:none;color:var(--muted);margin:2px 0 0 15px"><span style="display:inline-block;width:7px;height:7px;border-radius:50%;background:${pcSt.cor};margin-right:4px"></span>ref. ${pc.ref}</div>`:''}</td><td class="num" style="font-weight:700;color:${pc.total?'var(--red)':'var(--soft)'}">${fmtBRL(-pc.total)}</td>${tdAH(pc.total,dpOk?(+aCentro.cmv||0)+(+aCentro.cmo||0):null,-1)}<td class="num" style="font-weight:700;color:${pcSt.cor}">${pctTxt(pc.total)}</td>${tdM(dreMetaCentro(pc,pc.total,rec))}${mob?'':`<td class="num" style="font-size:11.5px;color:var(--muted);white-space:nowrap" title="${pcSt.txt}"><span style="display:inline-block;width:8px;height:8px;border-radius:50%;background:${pcSt.cor};margin-right:5px"></span>${pc.ref}</td>`}</tr>`;
          return centros.map(c=>{const n2=DRE_PC_IDS.includes(c.id);const antes=c.id===(centros.find(x=>DRE_PC_IDS.includes(x.id))||{}).id?pcLinha:'';if(n2&&!pcAb)return antes;
          const p=pct(c.total);const st=dreCentroStatus(c,p,!!rec);const ab=dreOpen.has(c.id);const varios=new Set(c.itens.map(x=>x.g)).size>1;const ind=n2?'ind n3':'ind';
          return antes+`<tr class="dre-cat${n2?' dre-n2':''}" onclick="dreToggleCentro('${c.id}')" style="cursor:pointer" title="${c.itens.length?'Clique para ver o que compõe este centro':'Nenhum lançamento neste centro no mês'}"><td style="font-size:11px;letter-spacing:.5px;color:var(--gold);text-transform:uppercase;font-weight:700;padding:10px 13px 8px ${n2?'28px':'13px'}"><span style="display:inline-block;width:12px;color:var(--muted)">${c.itens.length?(ab?'▾':'▸'):''}</span> ${c.nome}${mob?`<div style="font-size:10.5px;font-weight:500;letter-spacing:0;text-transform:none;color:var(--muted);margin:2px 0 0 15px"><span style="display:inline-block;width:7px;height:7px;border-radius:50%;background:${st.cor};margin-right:4px"></span>ref. ${c.ref}</div>`:''}</td><td class="num" style="font-weight:700;color:${c.total?'var(--red)':'var(--soft)'}">${fmtBRL(-c.total)}</td>${tdAH(c.total,dpOk?aCentro[c.id]:null,-1)}<td class="num" style="font-weight:700;color:${st.cor}">${pctTxt(c.total)}</td>${tdM(dreMetaCentro(c,c.total,rec))}${mob?'':`<td class="num" style="font-size:11.5px;color:var(--muted);white-space:nowrap" title="${st.txt}"><span style="display:inline-block;width:8px;height:8px;border-radius:50%;background:${st.cor};margin-right:5px"></span>${c.ref}</td>`}</tr>`
          +(ab&&c.id==='cmv'&&cs2.bebidas>0?`<tr class="${ind}" style="font-weight:600"><td>Cozinha (produção)</td><td class="num" style="color:var(--red)">${fmtBRL(-cs2.cozinha)}</td>${tdAH(cs2.cozinha,aCs2.cozinha,-1)}<td class="num" style="color:var(--soft)">${pctTxt(cs2.cozinha)}</td>${tdM(null)}${mob?'':'<td></td>'}</tr><tr class="${ind}" style="font-weight:600"><td>Bebidas e revenda <span class="gp-mini" title="Compras de produtos marcados como revenda ou da subcategoria Bebidas">revenda + subcategoria Bebidas</span></td><td class="num" style="color:var(--red)">${fmtBRL(-cs2.bebidas)}</td>${tdAH(cs2.bebidas,aCs2.bebidas,-1)}<td class="num" style="color:var(--soft)">${pctTxt(cs2.bebidas)}</td>${tdM(null)}${mob?'':'<td></td>'}</tr><tr class="${ind}"><td colspan="${nCol}" style="font-size:10.5px;color:var(--soft);padding:6px 13px 2px">Por subcategoria</td></tr>`:'')
          +(ab?c.itens.map(x=>`<tr class="${ind}"><td>${varios?`<span style="color:var(--soft)">${esc(x.g)} › </span>`:''}${esc(x.s)}${(x.g===TAXA_GRUPO&&x.s===TAXA_SUB)?` <span class="tag tag-gray" style="font-size:9px;letter-spacing:.3px" title="Calculado a partir das receitas × a taxa de cada bandeira (Financeiro → Parâmetros). Não é um lançamento.">CALCULADO</span>`:''}</td><td class="num" style="color:var(--red)">${fmtBRL(-x.v)}</td>${tdAH(x.v,dpOk&&aItem[x.g+'\u0001'+x.s]!=null?aItem[x.g+'\u0001'+x.s]:null,-1)}<td class="num" style="color:var(--soft)">${pctTxt(x.v)}</td>${tdM(null)}${mob?'':'<td></td>'}</tr>`).join(''):'');}).join('');})()}
        <tr class="total"><td>(=) Lucro líquido${mob?`<div style="font-size:10.5px;font-weight:500;color:var(--muted);margin-top:2px">ref. ≥ ${reguaLucro()}%</div>`:''}</td><td class="num" style="color:${lucro>=0?'var(--green)':'var(--red)'}">${fmtBRL(lucro)}</td>${tdAH(lucro,aLucro,1)}<td class="num" style="color:${lucro>=0?'var(--green)':'var(--red)'}">${pctTxt(lucro)}</td>${tdM(dreMetaLucro(lucro,rec))}${mob?'':`<td class="num" style="font-size:11.5px;white-space:nowrap;font-weight:600"><span style="display:inline-block;width:8px;height:8px;border-radius:50%;background:${!rec?'var(--soft)':pct(lucro)>=reguaLucro()?'var(--green)':pct(lucro)>=0?'var(--amber)':'var(--red)'};margin-right:5px"></span>≥ ${reguaLucro()}%</td>`}</tr>
      </tbody></table>
    </div>
    <div>
      <div class="card card-pad" style="margin-bottom:16px"><div class="k-lbl">Margem líquida</div>
        <div class="k-val" style="color:${lucro>=0?'var(--green)':'var(--red)'};font-size:34px">${pctTxt(lucro)}</div>
        <div class="bar"><i style="width:${clamp(pct(lucro),2,100)}%;background:${barC(pct(lucro))}"></i></div>
        <div style="font-size:12.5px;color:var(--muted);margin-top:10px">${lucro>=0?'Operação no azul. ':'Resultado negativo. '}Referência PLL: lucro líquido de <b>${reguaLucro()}%</b> ou mais.</div></div>
      <div class="card card-pad" style="margin-bottom:16px"><div class="k-lbl">CMV real</div>
        <div class="k-val" style="color:${rec?cmvCorRef(cmvPct):'var(--soft)'};font-size:34px">${rec?fmtPct(cmvPct):'—'}</div>
        <div style="font-size:12.5px;color:var(--muted);margin-top:6px">Meta (CMV alvo): ${fmtPct(alvo)}${rec?` · <b style="color:${cmvStatus[1]}">${cmvStatus[0]}</b>`:' · sem receita lançada'}</div>
        ${rec&&cs2.bebidas>0?`<div style="display:flex;gap:14px;flex-wrap:wrap;margin-top:10px;padding-top:10px;border-top:1px solid var(--line)"><div style="flex:1 1 120px"><div class="gp-mini">Cozinha (produção)</div><div style="font-size:17px;font-weight:700">${fmtPct(pct(cs2.cozinha))}</div><div class="gp-mini">${fmtBRL(cs2.cozinha)}</div></div><div style="flex:1 1 120px"><div class="gp-mini">Bebidas e revenda</div><div style="font-size:17px;font-weight:700">${fmtPct(pct(cs2.bebidas))}</div><div class="gp-mini">${fmtBRL(cs2.bebidas)}</div></div></div><div style="font-size:11px;color:var(--soft);margin-top:6px">% sobre a receita total. Bebidas e revenda = compras de produtos marcados como revenda ou da subcategoria Bebidas.</div>`:''}</div>
      <div class="card card-pad"><div class="ttl" style="margin-bottom:4px">Composição da receita</div><div class="desc" style="margin-bottom:14px">Cada centro comparado à Estrutura de Referência PLL</div>
        ${centros.map(c=>{const v=pct(c.total);const st=dreCentroStatus(c,v,!!rec);return `<div style="margin-bottom:11px"><div style="display:flex;justify-content:space-between;gap:8px;font-size:13px"><span>${c.nome} <span style="font-size:11px;color:var(--soft)">${c.ref}</span></span><b style="color:${st.cor}">${rec?fmtPct(v):'—'}</b></div><div class="bar"><i style="width:${clamp(v,0,100)}%;background:${rec?st.cor:'var(--gold)'}"></i></div></div>`;}).join('')}
        <div style="margin-top:4px"><div style="display:flex;justify-content:space-between;font-size:13px"><span>Lucro líquido <span style="font-size:11px;color:var(--soft)">≥ ${reguaLucro()}%</span></span><b>${pctTxt(lucro)}</b></div><div class="bar"><i style="width:${clamp(pct(lucro),0,100)}%;background:var(--green)"></i></div></div>
      </div>
    </div>
  </div>`}`;
  $('#view').insertAdjacentHTML('afterbegin',grafSubabasHTML('dre'));if(current==='financeiro'&&finTab==='dre')$('#view').insertAdjacentHTML('afterbegin',finTabsHTML());
}
/* ----- Lançamentos ----- */
function lancSubRefresh(){const g=$('#lc_grupo');const s=$('#lc_sub');if(!g||!s)return;const c=DB.categorias[g.value];s.innerHTML=ordPt(c?c.subs:[]).map(x=>`<option>${esc(x)}</option>`).join('');}
