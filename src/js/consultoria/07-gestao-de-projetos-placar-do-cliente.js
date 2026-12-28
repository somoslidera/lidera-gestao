/* ===== Gestão de projetos: placar do cliente, camada de resultado no cockpit (#535, fase 2 da #412) =====
   Lê só o resumo organizacoes.kpis (o hist dos últimos 13 meses fechados que o app de cada restaurante grava a cada save, #412); nunca o dados
   de outra organização. Nada aqui é gravado: tudo é calculado na hora a partir do kpis.
   - Último mês fechado = a última chave do hist. CMV = o real da contagem (cmv) quando o último mês tem; senão o da DRE (cmvDre), e a série
     da tendência usa o mesmo tipo do último mês (não mistura os dois). Alvo = kpis.alvo (cmvAlvo do cliente), senão 30.
   - Régua de margem = a reguaPLL.lucro do cliente quando o painel tem (dados.fin), senão a padrão (DRE_LUCRO_REF).
   - Tendência (seta) = os 3 últimos meses: variação do CMV menos variação da margem, em p.p. (> 1 piorando, < -1 melhorando).
   - Motivos de situação (entram no gpInfo): CMV acima do alvo (nível 1; mais de 3 p.p. acima, nível 2), margem abaixo da régua (1),
     3 meses seguidos piorando, ou seja, 3 subidas seguidas do CMV ou 3 quedas seguidas da margem nos 4 últimos meses fechados (1),
     e mês fechado sem lançamentos (1). Com pendência de dados (kpis.saude.total > 0) o número "não é confiável": aparece assim e não gera motivo. */
const GP_RES_P_CRIT=3;   // p.p. acima do alvo de CMV a partir dos quais o motivo é crítico
function gpResMesRot(ym){return ym?String(ym).slice(5,7)+'/'+String(ym).slice(0,4):'';}
function gpResPP(v){const r=Math.round(Math.abs(v)*10)/10;return fmtN(r,r%1?1:0);}
function gpResultado(o){const k=(o&&o.kpis&&typeof o.kpis==='object')?o.kpis:null;const h=k&&k.hist;
  const r={tem:false,motivos:[],mes:'',vazio:false,naoConf:false,pend:0,cmv:null,cmvTipo:'',alvo:null,margem:null,regua:null,cmvDev:null,margDev:null,tend:'',fora:false,piorando:false,desvio:null,pll:null};
  if(!h||typeof h!=='object'||Array.isArray(h))return r;
  const meses=Object.keys(h).filter(x=>/^\d{4}-\d{2}$/.test(x)).sort();if(!meses.length)return r;
  r.tem=true;r.mes=meses[meses.length-1];
  r.pend=+(k.saude&&k.saude.total)||0;r.naoConf=r.pend>0;
  r.alvo=+k.alvo>0?+k.alvo:30;
  const rg=+((((o.dados||{}).fin||{}).reguaPLL||{}).lucro);r.regua=rg>0?rg:(typeof DRE_LUCRO_REF!=='undefined'?DRE_LUCRO_REF:15);
  const ult=h[r.mes];
  if(!ult){r.vazio=true;if(!r.naoConf)r.motivos.push({n:1,t:'mês fechado sem lançamentos ('+gpResMesRot(r.mes)+')'});return r;}
  const fin=v=>v!=null&&v!==''&&isFinite(+v);
  r.cmvTipo=fin(ult.cmv)?'cmv':fin(ult.cmvDre)?'cmvDre':'';
  if(r.cmvTipo){r.cmv=+ult[r.cmvTipo];r.cmvDev=Math.round((r.cmv-r.alvo)*10)/10;}
  if(fin(ult.margem)){r.margem=+ult.margem;r.margDev=Math.round((r.regua-r.margem)*10)/10;}
  r.fora=(r.cmvDev!=null&&r.cmvDev>0)||(r.margDev!=null&&r.margDev>0);
  const devs=[r.cmvDev,r.margDev].filter(v=>v!=null);r.desvio=devs.length?Math.max(...devs):null;
  /* séries dos meses mais recentes (sem buraco: mês null ou sem o número corta a série) */
  const serie=campo=>{const out=[];for(let n=meses.length-1;n>=0&&out.length<4;n--){const m=h[meses[n]];if(!m||!fin(m[campo]))break;out.unshift(+m[campo]);}return out;};
  const sc=r.cmvTipo?serie(r.cmvTipo):[],sm=serie('margem');
  const d3=s=>s.length>=3?s[s.length-1]-s[s.length-3]:null;const dc=d3(sc),dm=d3(sm);
  if(dc!=null||dm!=null){const pior=(dc||0)-(dm||0);r.tend=pior>1?'piorando':pior<-1?'melhorando':'estavel';}
  const seguidas=(s,sobe)=>s.length>=4&&s.slice(1).every((v,n)=>sobe?v>s[n]:v<s[n]);
  r.piorando=seguidas(sc,true)||seguidas(sm,false);
  if(k.entradaPLL&&/^\d{4}-\d{2}$/.test(k.entradaPLL)){const e=h[k.entradaPLL];
    r.pll={mes:k.entradaPLL,dentro:Object.prototype.hasOwnProperty.call(h,k.entradaPLL),ini:e?{cmv:fin(e[r.cmvTipo||'cmv'])?+e[r.cmvTipo||'cmv']:null,margem:fin(e.margem)?+e.margem:null,fat:fin(e.fat)?+e.fat:null}:null};}
  if(!r.naoConf){
    if(r.cmvDev!=null&&r.cmvDev>0)r.motivos.push({n:r.cmvDev>GP_RES_P_CRIT?2:1,t:'CMV '+gpResPP(r.cmvDev)+' p.p. acima do alvo'});
    if(r.margDev!=null&&r.margDev>0)r.motivos.push({n:1,t:'margem de '+fmtN(r.margem,1)+'% abaixo da régua ('+fmtN(r.regua,r.regua%1?1:0)+'%)'});
    if(r.piorando)r.motivos.push({n:1,t:'3 meses piorando'});}
  return r;}
const GP_RES_TEND={melhorando:['↘','melhorando','var(--green)'],estavel:['→','estável','var(--muted)'],piorando:['↗','piorando','var(--red)']};
function gpResTendHTML(r){const t=GP_RES_TEND[r.tend];if(!t)return '';return `<span class="gp-res-tend" data-gp-res-tend="${r.tend}" style="color:${t[2]};white-space:nowrap" title="Tendência dos 3 últimos meses fechados">${t[0]} ${t[1]}</span>`;}
/* célula "Resultado" da Lista (tabela e cartão) */
function gpResultadoHTML(i){const r=i.res||gpResultado(i.o);const num='font-family:var(--font-num);font-variant-numeric:tabular-nums';
  if(!r.tem)return `<span class="gp-mini" data-gp-res="sem" title="O restaurante ainda não salvou com o resultado mensal">—</span>`;
  if(r.naoConf)return `<div data-gp-res="naoconf"><div style="font-size:12.5px;font-weight:600;color:var(--amber)">número não confiável</div><div class="gp-mini">${r.pend} pendência${r.pend===1?'':'s'} de dados</div></div>`;
  if(r.vazio)return `<div data-gp-res="vazio"><div style="font-size:12.5px;font-weight:600;color:var(--amber)">sem lançamentos</div><div class="gp-mini">em ${gpResMesRot(r.mes)}</div></div>`;
  const cor=(dev,lim)=>dev==null?'var(--muted)':dev>lim?'var(--red)':dev>0?'var(--amber)':'var(--green)';
  const cmv=r.cmv==null?'<span class="gp-mini">CMV —</span>':`<span style="color:${cor(r.cmvDev,GP_RES_P_CRIT)};font-weight:600">CMV <span style="${num}">${fmtN(r.cmv,1)}%</span></span> <span class="gp-mini">alvo ${fmtN(r.alvo,r.alvo%1?1:0)}%${r.cmvTipo==='cmvDre'?' · DRE':''}</span>`;
  const mg=r.margem==null?'<span class="gp-mini">margem —</span>':`<span style="color:${cor(r.margDev,1e9)};font-weight:600">margem <span style="${num}">${fmtN(r.margem,1)}%</span></span> <span class="gp-mini">régua ${fmtN(r.regua,r.regua%1?1:0)}%</span>`;
  return `<div data-gp-res="${r.fora?'fora':'ok'}" style="font-size:12.5px;line-height:1.45"><div>${cmv}</div><div>${mg}</div><div class="gp-mini">${gpResMesRot(r.mes)}${r.tend?' · ':''}${gpResTendHTML(r)}</div></div>`;}
/* fato "Resultado" do resumo do cliente, com a comparação mês de entrada no PLL × último mês fechado */
function gpResultadoFactHTML(o,i){const r=(i&&i.res)||gpResultado(o);if(!r.tem)return '';
  let v,s='',corV='';
  if(r.naoConf){v='número não confiável';s=r.pend+' pendência'+(r.pend===1?'':'s')+' de dados';corV='var(--amber)';}
  else if(r.vazio){v='sem lançamentos';s='em '+gpResMesRot(r.mes);corV='var(--amber)';}
  else{v=[r.cmv!=null?'CMV '+fmtN(r.cmv,1)+'%':'',r.margem!=null?'margem '+fmtN(r.margem,1)+'%':''].filter(Boolean).join(' · ')||'—';
    s=gpResMesRot(r.mes)+' · alvo '+fmtN(r.alvo,r.alvo%1?1:0)+'% · régua '+fmtN(r.regua,r.regua%1?1:0)+'%'+(r.tend?' · '+GP_RES_TEND[r.tend][0]+' '+GP_RES_TEND[r.tend][1]:'');
    corV=r.fora?'var(--red)':'';}
  let pll='';if(r.pll){const e=r.pll.ini;
    if(!e)pll=`<div class="s" data-gp-res-pll>Entrada no PLL em ${gpResMesRot(r.pll.mes)}: ${r.pll.dentro?'mês sem lançamentos':'fora dos 13 meses do histórico'}</div>`;
    else{const par=(rot,a,b,menorMelhor)=>{if(a==null||b==null)return '';const d=b-a;const ok=menorMelhor?d<0:d>0;return `${rot} ${fmtN(a,1)}% → ${fmtN(b,1)}% <span style="color:${Math.abs(d)<.05?'var(--muted)':ok?'var(--green)':'var(--red)'}">(${d>0?'+':d<0?'−':''}${gpResPP(d)} p.p.)</span>`;};
      const partes=[par('CMV',e.cmv,r.naoConf||r.vazio?null:r.cmv,true),par('margem',e.margem,r.naoConf||r.vazio?null:r.margem,false)].filter(Boolean);
      pll=`<div class="s" data-gp-res-pll>Entrada no PLL (${gpResMesRot(r.pll.mes)}) × ${gpResMesRot(r.mes)}: ${partes.join(' · ')||'sem número para comparar'}</div>`;}}
  return `<div class="gp-fact" data-gp-res-fact><div class="k">Resultado do último mês fechado</div><div class="v" style="${corV?'color:'+corV:''}">${esc(v)}</div><div class="s">${esc(s)}</div>${pll}</div>`;}
