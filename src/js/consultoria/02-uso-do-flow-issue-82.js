/* ===== Uso do Flow (issue #82) =====
   Registro: uma linha em app_uso por troca de tela (acao 'abrir') e por ação-chave (salvar_lancamento, contagem, baixa_vendas, leitura_ia).
   Fica numa fila no aparelho e vai em lote: a cada 30 s, com 50 na fila e ao sair da aba. Nada de IP, localização ou texto digitado.
   Só grava com banco e com cliente logado na própria organização (admin e consultor dentro do cliente não contam).
   Se o insert falhar (tabela ainda não criada, RLS), para de tentar nesta sessão, em silêncio: sem toast e sem errRegistrar.
   Painel: Painel Lidera › "📈 Uso" (admin e consultor; a RLS limita a leitura à carteira de quem lê). */
const USO_FILA=[];let USO_OFF=false,USO_ENVIANDO=false,USO_FALHAS=0,USO_ULT='',USO_DISP='';
function usoLigado(){try{return !USO_OFF&&typeof sb!=='undefined'&&!!sb&&!!CLOUD&&!ADMIN_MODE&&!!(ORG&&ORG.id)&&!!DONO_UID&&!(PERFIL&&(PERFIL.papel==='admin'||PERFIL.papel==='consultor'));}catch(e){return false;}}
function usoDispositivo(ua,toque){try{ua=String(ua==null?navigator.userAgent:ua);toque=toque==null?(navigator.maxTouchPoints||0)>1:!!toque;
  const cat=(/iPad|Tablet/i.test(ua)||(/Android/i.test(ua)&&!/Mobile/i.test(ua))||(/Macintosh/.test(ua)&&toque))?'tablet':/Mobi|iPhone|iPod|Android/i.test(ua)?'celular':'computador';
  const nav=/Edg(e|A|iOS)?\//.test(ua)?'Edge':/SamsungBrowser/.test(ua)?'Samsung':/OPR\/|Opera/.test(ua)?'Opera':/Firefox|FxiOS/.test(ua)?'Firefox':/CriOS|Chrome\//.test(ua)?'Chrome':/Safari/.test(ua)?'Safari':'outro';
  return cat+' · '+nav;}catch(e){return 'computador';}}
function usoTelaAtual(){try{const h=rotaHashDe(current);return h?h.slice(2):String(current||'');}catch(e){return String(current||'');}}
function usoReg(acao,tela){try{if(!usoLigado())return;acao=String(acao||'abrir').slice(0,40);const t=String(tela||usoTelaAtual()).slice(0,60);if(!t)return;
  if(acao==='abrir'){const k=ORG.id+'|'+t;if(k===USO_ULT)return;USO_ULT=k;}   // a mesma tela de novo (redesenho, aba igual) não conta
  USO_FILA.push({org_id:ORG.id,user_id:DONO_UID,tela:t,acao,dispositivo:USO_DISP||(USO_DISP=usoDispositivo()),criado_em:new Date().toISOString()});
  if(USO_FILA.length>300)USO_FILA.splice(0,USO_FILA.length-300);
  if(USO_FILA.length>=50)usoFlush();}catch(e){}}
function usoEnviar(lote){return sb.from('app_uso').insert(lote).then(r=>(r&&r.error)?{erro:r.error}:{ok:true});}
async function usoFlush(){if(USO_OFF||USO_ENVIANDO||!USO_FILA.length)return;USO_ENVIANDO=true;const lote=USO_FILA.splice(0,100);let r;
  try{r=await usoEnviar(lote);}catch(e){r={erro:e||{}};}
  USO_ENVIANDO=false;
  if(r&&r.erro){USO_FALHAS++;   // com código = o banco recusou (tabela não existe, RLS): desliga já; sem código = rede: tenta mais 2 vezes
    if(String(r.erro.code||'')||USO_FALHAS>=3){USO_OFF=true;USO_FILA.length=0;}else USO_FILA.unshift(...lote);}
  else USO_FALHAS=0;}
setInterval(()=>{usoFlush();},30000);
document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='hidden')usoFlush();});
window.addEventListener('pagehide',()=>{usoFlush();});

/* ---- painel de uso (admin) ---- */
let USO={dias:30,linhas:null,buscaDias:0,erro:'',carregando:false,org:null,user:null,nomes:{}};
const USO_TEND={subindo:['subindo','tag-green','↗'],estavel:['estável','tag-navy','→'],esfriando:['esfriando','tag-red','↘'],parado:['parado','tag-gray','■'],sem:['sem uso','tag-gray','—']};
const USO_MODULOS=['dashboard','financeiro','faturamento','insumos','fichas','estoque','cmv','desperdicio','buffet','engenharia','folha','equipe','cargos','checklists','pops','formacao','mapa'];
const USO_ACOES={salvar_lancamento:'Lançamentos salvos',contagem:'Contagens',baixa_vendas:'Baixas por vendas',leitura_ia:'Notas lidas pela IA'};
async function usoCarregar(desdeISO){   // lê app_uso desde a data, em páginas de 1000 (até 30 mil linhas); a RLS já filtra a carteira
  if(typeof sb==='undefined'||!sb)return {ok:false,erro:'sem banco'};
  const linhas=[];
  for(let i=0;i<30000;i+=1000){const r=await sb.from('app_uso').select('org_id,user_id,tela,acao,dispositivo,criado_em').gte('criado_em',desdeISO).order('criado_em',{ascending:false}).range(i,i+999);
    if(r.error)return {ok:false,erro:String(r.error.code||r.error.message||'erro')};
    const d=r.data||[];linhas.push(...d);if(d.length<1000)break;}
  return {ok:true,linhas};}
async function usoNomes(ids){if(!ids.length||typeof sb==='undefined'||!sb)return {};
  try{const r=await sb.from('perfis').select('id,nome,email').in('id',ids);const m={};(r.data||[]).forEach(p=>{m[p.id]=p.nome||p.email||'';});return m;}catch(e){return {};}}
async function usoBuscar(){if(USO.carregando)return;USO.carregando=true;USO.erro='';
  const dias=Math.max(USO.dias,60);let r;   // 60 dias no mínimo: a tendência compara os últimos 30 com os 30 anteriores
  try{r=await usoCarregar(new Date(Date.now()-dias*86400000).toISOString());}catch(e){r={ok:false,erro:'falha'};}
  USO.buscaDias=dias;
  if(r&&r.ok){USO.linhas=r.linhas||[];const ids=[...new Set(USO.linhas.map(l=>l.user_id).filter(Boolean))];try{USO.nomes=(await usoNomes(ids))||{};}catch(e){USO.nomes={};}}
  else{USO.linhas=[];USO.erro=(r&&r.erro)||'falha';}
  USO.carregando=false;if(adminModo==='uso'&&!adminSel&&document.getElementById('admin_main'))usoRender();}
function usoDiaDe(t){const d=new Date(t);return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');}
function usoCat(disp){const s=String(disp||'');return /^celular/.test(s)?'celular':/^tablet/.test(s)?'tablet':/^computador/.test(s)?'computador':'outro';}
function usoModulo(tela){const s=String(tela||'').split('/')[0];const r=ROTA_DO_SLUG[s]||s;return r==='dre'?'financeiro':r;}
function usoTelaNome(tela){const p=String(tela||'').split('/');const r=ROTA_DO_SLUG[p[0]]||p[0];const t=(ROUTES[r]&&ROUTES[r].title)||p[0]||'—';
  const aba=p[1]&&ROTA_ABA_DO_SLUG[r]?ROTA_ABA_DO_SLUG[r][p[1]]:null;if(!aba)return t;
  let nAba='';try{const l=r==='estoque'?EST_ABAS:r==='financeiro'?finTabsLista():[];const x=l.find(a=>a[0]===aba);if(x)nAba=x[1];}catch(e){}   // o nome da aba como aparece na tela
  if(!nAba){nAba=String(p[1]).replace(/-/g,' ');nAba=nAba.charAt(0).toUpperCase()+nAba.slice(1);}
  return t+' › '+nAba;}
/* conta por organização e por usuário. Tendência e alerta: usuários-dia ativos nos últimos 30 dias contra os 30 anteriores (queda > 50% = esfriando) */
function usoAgrega(linhas,agoraMs,dias){const D=86400000,ini=agoraMs-dias*D,i7=agoraMs-7*D,i30=agoraMs-30*D,i60=agoraMs-60*D;const orgs={};
  (linhas||[]).forEach(l=>{const t=Date.parse(l.criado_em);if(!(t>0)||!l.org_id)return;
    const o=orgs[l.org_id]||(orgs[l.org_id]={u7:new Set(),u30:new Set(),dias:new Set(),ult:0,a30:new Set(),p30:new Set(),n:0,users:{},heat:Array.from({length:7},()=>Array(24).fill(0)),disp:{},mods:{},acoes:{}});
    const dia=usoDiaDe(t),ud=l.user_id+'|'+dia;if(t>o.ult)o.ult=t;
    if(t>=i7)o.u7.add(l.user_id);
    if(t>=i30){o.u30.add(l.user_id);o.a30.add(ud);}else if(t>=i60)o.p30.add(ud);
    if(t<ini)return;
    o.n++;o.dias.add(dia);const dt=new Date(t);o.heat[(dt.getDay()+6)%7][dt.getHours()]++;
    const cat=usoCat(l.dispositivo);o.disp[cat]=(o.disp[cat]||0)+1;
    const ab=!l.acao||l.acao==='abrir';
    if(ab){const m=usoModulo(l.tela);o.mods[m]=(o.mods[m]||0)+1;}else o.acoes[l.acao]=(o.acoes[l.acao]||0)+1;
    const u=o.users[l.user_id]||(o.users[l.user_id]={id:l.user_id,dias:new Set(),ult:0,n:0,telas:{},disp:{},acoes:{}});
    u.n++;u.dias.add(dia);if(t>u.ult)u.ult=t;u.disp[cat]=(u.disp[cat]||0)+1;
    if(ab)u.telas[l.tela]=(u.telas[l.tela]||0)+1;else u.acoes[l.acao]=(u.acoes[l.acao]||0)+1;});
  Object.values(orgs).forEach(o=>{const a=o.a30.size,p=o.p30.size;o.tend=!a?'parado':!p?'subindo':a<p*0.5?'esfriando':a>p*1.5?'subindo':'estavel';o.queda=p?Math.round((1-a/p)*100):0;});
  return orgs;}
function usoOrgsCarteira(){const arqd=o=>!!(o.dados&&o.dados._arquivado),dem=o=>!!(o.dados&&o.dados._demo),grp=o=>!!(o.dados&&o.dados._grupo);
  return (ADMIN_ORGS||[]).filter(o=>!arqd(o)&&!dem(o)&&!grp(o));}
function usoQuando(t){if(!t)return '—';const dias=Math.floor((Date.now()-t)/86400000);const hh=new Date(t).toTimeString().slice(0,5);
  return dias<=0?'hoje '+hh:dias===1?'ontem '+hh:dias<30?'há '+dias+' dias':fmtDataBR(usoDiaDe(t));}
function usoNum(v){return `<span style="font-family:var(--font-num);font-variant-numeric:tabular-nums">${v}</span>`;}
function usoTag(k){const t=USO_TEND[k]||USO_TEND.sem;return `<span class="tag ${t[1]}" style="white-space:nowrap">${t[2]} ${t[0]}</span>`;}
function usoNomeUser(id,i){const n=USO.nomes&&USO.nomes[id];return n||('Usuário '+(i+1));}
function usoSet(k,v){USO[k]=v;if(k==='org')USO.user=null;usoRender();try{document.getElementById('admin_main').scrollIntoView({block:'start'});}catch(e){}}
function usoDispBarra(disp){const tot=Object.values(disp).reduce((s,x)=>s+x,0)||1;const cor={celular:'var(--uso-c)',computador:'var(--gold)',tablet:'var(--green)',outro:'var(--soft)'};
  const ks=['celular','computador','tablet','outro'].filter(k=>disp[k]);if(!ks.length)return '<div class="gp-mini">sem registros</div>';
  return `<div style="display:flex;height:10px;border-radius:6px;overflow:hidden;background:var(--line)">${ks.map(k=>`<i style="display:block;width:${disp[k]/tot*100}%;background:${cor[k]}"></i>`).join('')}</div>
    <div style="display:flex;gap:12px;flex-wrap:wrap;margin-top:6px;font-size:12px">${ks.map(k=>`<span style="display:inline-flex;align-items:center;gap:5px"><i style="width:9px;height:9px;border-radius:2px;background:${cor[k]};display:inline-block"></i>${k} ${usoNum(Math.round(disp[k]/tot*100)+'%')}</span>`).join('')}</div>`;}
function usoHeatHTML(heat){const max=Math.max(1,...heat.map(r=>Math.max(...r)));const dn=['Seg','Ter','Qua','Qui','Sex','Sáb','Dom'];
  return `<div class="uso-heat" role="img" aria-label="Uso por hora e dia da semana">
    <span></span>${Array.from({length:24},(_,h)=>`<span class="uso-hh">${h%3===0?h:''}</span>`).join('')}
    ${heat.map((r,d)=>`<span class="uso-hd">${dn[d]}</span>${r.map((v,h)=>`<i title="${dn[d]} ${h}h: ${v} registro${v===1?'':'s'}" style="${v?`background:var(--uso-c);opacity:${(0.18+0.82*v/max).toFixed(2)}`:''}"></i>`).join('')}`).join('')}</div>`;}
function usoRender(){const el=$('#admin_main');if(!el)return;const mob=ehMobile();
  if(!USO.linhas||USO.buscaDias<Math.max(USO.dias,60)){el.innerHTML=`<div class="card card-pad" style="color:var(--muted)">Carregando o uso…</div>`;usoBuscar();return;}
  const per=`<div class="pill-filter" style="margin:0">${[7,30,90].map(d=>`<button class="${USO.dias===d?'on':''}" onclick="usoSet('dias',${d})">${d} dias</button>`).join('')}</div>`;
  const topo=(titulo,sub,volta)=>`<div style="display:flex;justify-content:space-between;align-items:flex-start;gap:10px;flex-wrap:wrap;margin-bottom:12px">
    <div style="min-width:0">${volta||''}<div style="font-family:'Inter',system-ui,sans-serif;font-size:${mob?'19px':'21px'};font-weight:700;line-height:1.2">${titulo}</div><div class="gp-mini" style="font-size:12px;margin-top:2px">${sub}</div></div>
    <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap">${per}<button class="btn btn-ghost btn-sm" onclick="USO.linhas=null;usoRender()" title="Buscar de novo">↻ Atualizar</button></div></div>`;
  if(USO.erro){el.innerHTML=`<div class="card card-pad">${topo('Uso do Flow','Quem usa, quando, em que aparelho e quais módulos')}
    <div class="uso-aviso">O registro de uso ainda não está ligado no banco. Assim que a tabela de uso for criada (issue #82), os acessos dos clientes começam a aparecer aqui.</div></div>`;return;}
  const ag=usoAgrega(USO.linhas,Date.now(),USO.dias);const orgs=usoOrgsCarteira();
  const o=USO.org&&orgs.find(x=>x.id===USO.org);
  if(o){el.innerHTML=usoOrgHTML(o,ag[o.id],topo,mob);uxTabelasUso(el);return;}
  USO.org=null;
  const linhas=orgs.map(x=>({o:x,a:ag[x.id]||null})).map(r=>Object.assign(r,{tend:r.a?r.a.tend:'sem'}));
  const ordem={esfriando:0,parado:1,sem:2,estavel:3,subindo:3};
  linhas.sort((a,b)=>(ordem[a.tend]-ordem[b.tend])||((b.a?b.a.u30.size:0)-(a.a?a.a.u30.size:0))||(a.o.nome||'').localeCompare(b.o.nome||'','pt',{sensitivity:'base'}));
  const comUso=linhas.filter(r=>r.a&&r.a.n).length,users=new Set();linhas.forEach(r=>{if(r.a)Object.keys(r.a.users).forEach(u=>users.add(u));});
  const esf=linhas.filter(r=>r.tend==='esfriando').length,par=linhas.filter(r=>r.tend==='parado'||r.tend==='sem').length;
  const kpi=(rot,v,cor)=>`<div class="uso-kpi"><div class="gp-mini" style="font-size:11.5px">${rot}</div><div style="font-family:var(--font-num);font-variant-numeric:tabular-nums;font-size:22px;font-weight:700;${cor?'color:'+cor:''}">${v}</div></div>`;
  el.innerHTML=`<div class="card card-pad">${topo('Uso do Flow',`Carteira nos últimos ${USO.dias} dias · só o uso dos clientes (a Lidera não entra)`)}
    <div class="uso-kpis">${kpi('Restaurantes com uso',comUso+' de '+linhas.length)}${kpi('Usuários ativos',users.size)}${kpi('Esfriando (queda > 50%)',esf,esf?'var(--red)':'')}${kpi('Parados ou sem uso',par,par?'var(--amber)':'')}</div>
    ${linhas.length?`<div class="scroll-x"><table class="tc uso-tb" id="usoCarteira"><thead><tr><th>Restaurante</th><th class="num">Usuários 7d</th><th class="num">Usuários 30d</th><th class="num">Dias ativos</th><th>Último acesso</th><th>Tendência</th></tr></thead><tbody>
      ${linhas.map(r=>`<tr class="uso-lin" onclick="usoSet('org','${r.o.id}')" tabindex="0" onkeydown="if(event.key==='Enter')usoSet('org','${r.o.id}')">
        <td><span style="display:inline-flex;align-items:center;gap:8px;min-width:0">${orgAvatar(r.o,24)}<span style="min-width:0;overflow-wrap:anywhere">${esc(r.o.nome||'')}</span></span></td>
        <td class="num" data-l="Usuários 7d">${usoNum(r.a?r.a.u7.size:0)}</td><td class="num" data-l="Usuários 30d">${usoNum(r.a?r.a.u30.size:0)}</td>
        <td class="num" data-l="Dias ativos">${usoNum(r.a?r.a.dias.size:0)}</td><td data-l="Último acesso" data-ord-v="${ordIso(r.a&&r.a.ult)}">${r.a?usoQuando(r.a.ult):'nunca'}</td>
        <td data-l="Tendência">${usoTag(r.tend)}${r.tend==='esfriando'?` <span class="gp-mini" style="color:var(--red)">−${usoNum(r.a.queda+'%')}</span>`:''}</td></tr>`).join('')}
    </tbody></table></div>`:`<div class="uso-aviso">Nenhum cliente ativo na carteira.</div>`}
    <div class="gp-mini" style="margin-top:10px">Tendência: dias de uso por pessoa nos últimos 30 dias comparados com os 30 anteriores. Toque num restaurante para ver horários, aparelhos, módulos e cada usuário.</div></div>`;
  uxTabelasUso(el);}
function uxTabelasUso(el){try{if(typeof uxTabelas==='function')uxTabelas(el);}catch(e){}}
function usoOrgHTML(o,a,topo,mob){const volta=`<button class="btn btn-ghost btn-sm" style="margin-bottom:8px" onclick="usoSet('org',null)">← Carteira</button>`;
  const sub=`Últimos ${USO.dias} dias`+(a?` · ${a.u30.size} usuário${a.u30.size===1?'':'s'} em 30 dias · último acesso ${usoQuando(a.ult)}`:'');
  const cab=topo(`<span style="display:inline-flex;align-items:center;gap:10px">${orgAvatar(o,mob?30:34)}<span>${esc(o.nome||'')}</span></span>`,sub,volta);
  if(!a||!a.n)return `<div class="card card-pad">${cab}<div style="margin-bottom:8px">${usoTag(a?a.tend:'sem')}</div><div class="uso-aviso">Nenhum acesso registrado neste período.</div></div>`;
  const users=Object.values(a.users).sort((x,y)=>y.dias.size-x.dias.size||y.n-x.n);
  const usados=USO_MODULOS.filter(m=>ROUTES[m]&&a.mods[m]).sort((x,y)=>a.mods[y]-a.mods[x]),naoUsados=USO_MODULOS.filter(m=>ROUTES[m]&&!a.mods[m]);
  const maxMod=Math.max(1,...usados.map(m=>a.mods[m]));
  const u=USO.user&&a.users[USO.user];const ui=u?users.indexOf(u):-1;
  const acoes=Object.keys(USO_ACOES).filter(k=>a.acoes[k]);
  return `<div class="card card-pad">${cab}
    <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin-bottom:14px">${usoTag(a.tend)}${a.tend==='esfriando'?`<span style="font-size:12.5px;color:var(--red);font-weight:600">Uso caiu ${usoNum(a.queda+'%')} nos últimos 30 dias</span>`:''}${acoes.map(k=>`<span class="tag tag-gray">${USO_ACOES[k]}: ${usoNum(a.acoes[k])}</span>`).join('')}</div>
    <div class="uso-grid">
      <section><h4 class="uso-h">Usuários</h4>
        <div class="scroll-x"><table class="tc uso-tb" id="usoUsuarios"><thead><tr><th>Usuário</th><th class="num">Dias ativos</th><th>Último acesso</th><th>Aparelho</th></tr></thead><tbody>
        ${users.map((x,i)=>{const tot=x.n||1;const cel=Math.round(((x.disp.celular||0)+(x.disp.tablet||0))/tot*100);return `<tr class="uso-lin ${u===x?'on':''}" onclick="usoSet('user',USO.user==='${x.id}'?null:'${x.id}')" tabindex="0" onkeydown="if(event.key==='Enter')this.click()">
          <td>${esc(usoNomeUser(x.id,i))}</td><td class="num" data-l="Dias ativos">${usoNum(x.dias.size)}</td><td data-l="Último acesso" data-ord-v="${ordIso(x.ult)}">${usoQuando(x.ult)}</td><td data-l="Aparelho">${cel>=50?'📱 celular':'💻 computador'} ${usoNum(Math.max(cel,100-cel)+'%')}</td></tr>`;}).join('')}
        </tbody></table></div>
        ${u?usoUserHTML(u,ui):`<div class="gp-mini" style="margin-top:6px">Toque num usuário para ver as telas que ele mais usa.</div>`}</section>
      <section><h4 class="uso-h">Horários</h4>${usoHeatHTML(a.heat)}
        <h4 class="uso-h" style="margin-top:16px">Aparelho</h4>${usoDispBarra(a.disp)}</section>
      <section class="uso-full"><h4 class="uso-h">Módulos usados</h4>
        ${usados.length?usados.map(m=>`<div class="uso-mod"><span>${esc(ROUTES[m].title)}</span><span class="uso-modbar"><i style="width:${Math.max(4,a.mods[m]/maxMod*100)}%"></i></span>${usoNum(a.mods[m])}</div>`).join(''):'<div class="gp-mini">nenhum</div>'}
        <h4 class="uso-h" style="margin-top:14px">Não usados no período</h4>
        <div style="display:flex;gap:6px;flex-wrap:wrap">${naoUsados.length?naoUsados.map(m=>`<span class="tag tag-gray">${esc(ROUTES[m].title)}</span>`).join(''):'<span class="gp-mini">usou todos</span>'}</div></section>
    </div></div>`;}
function usoUserHTML(u,i){const telas=Object.entries(u.telas).sort((a,b)=>b[1]-a[1]).slice(0,8);const max=Math.max(1,...telas.map(t=>t[1]));
  const acoes=Object.keys(USO_ACOES).filter(k=>u.acoes[k]);
  return `<div class="uso-user" id="usoUser"><div style="display:flex;justify-content:space-between;gap:8px;align-items:center"><b>${esc(usoNomeUser(u.id,i))}</b><button class="icon-btn" title="Fechar" onclick="usoSet('user',null)">${icoX}</button></div>
    <div class="gp-mini" style="margin:2px 0 10px">${usoNum(u.dias.size)} dia${u.dias.size===1?'':'s'} ativo${u.dias.size===1?'':'s'} · último acesso ${usoQuando(u.ult)}</div>
    <div style="font-size:12px;font-weight:700;margin-bottom:6px">Telas mais usadas</div>
    ${telas.length?telas.map(([t,n])=>`<div class="uso-mod"><span>${esc(usoTelaNome(t))}</span><span class="uso-modbar"><i style="width:${Math.max(4,n/max*100)}%"></i></span>${usoNum(n)}</div>`).join(''):'<div class="gp-mini">sem telas no período</div>'}
    ${acoes.length?`<div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:8px">${acoes.map(k=>`<span class="tag tag-gray">${USO_ACOES[k]}: ${usoNum(u.acoes[k])}</span>`).join('')}</div>`:''}
    <div style="font-size:12px;font-weight:700;margin:12px 0 6px">Celular × computador</div>${usoDispBarra(u.disp)}</div>`;}
let ADMIN_ERROS=null;
async function adminErrosCarregar(){if(ADMIN_ERROS||window._adminErrBusca||typeof sb==='undefined'||!sb)return;window._adminErrBusca=1;
  try{const r=await sb.from('app_erros').select('criado_em,org_id,usuario,msg,origem,tela').gte('criado_em',new Date(Date.now()-7*86400000).toISOString()).order('criado_em',{ascending:false}).limit(200);ADMIN_ERROS=r.error?[]:(r.data||[]);if(ADMIN_ERROS.length&&document.getElementById('admin_modo'))renderAdmin();}catch(e){ADMIN_ERROS=[];}window._adminErrBusca=0;}
function adminErrosHTML(){if(!ADMIN_ERROS){setTimeout(adminErrosCarregar,500);return '';}if(!ADMIN_ERROS.length)return '';
  return `<a onclick="adminErrosModal()" title="Erros que aconteceram na tela dos clientes nos últimos 7 dias" style="font-size:12px;font-weight:600;color:var(--red);cursor:pointer;white-space:nowrap">⚠ ${ADMIN_ERROS.length} erro${ADMIN_ERROS.length>1?'s':''} de tela em 7 dias</a>`;}
function adminErrosModal(){const nome=id=>{const o=(ADMIN_ORGS||[]).find(x=>x.id===id);return o?o.nome:'';};
  modal(`<div class="modal-head"><h3>Erros de tela · últimos 7 dias</h3><button class="x" onclick="closeModal()">${icoX}</button></div><div class="modal-body">
    ${(ADMIN_ERROS||[]).map(e=>`<div style="padding:8px 0;border-bottom:1px solid var(--line);font-size:12.5px"><div style="font-weight:600;overflow-wrap:anywhere">${esc(e.msg||'')}</div><div class="gp-mini">${fmtDataBR(String(e.criado_em).slice(0,10))} ${esc(String(e.criado_em).slice(11,16))} · ${esc(nome(e.org_id)||'sem cliente')}${e.usuario?' · '+esc(e.usuario):''}${e.tela?' · tela '+esc(e.tela):''}${e.origem?' · '+esc(e.origem):''}</div></div>`).join('')}
  </div><div class="modal-foot"><button class="btn btn-ghost" onclick="closeModal()">Fechar</button></div>`,true);}
function kpisResumo(){try{const k=kpisDe(DB);k.em=new Date().toISOString();try{k.saude=saudeDados();}catch(e){}return k;}catch(e){return null;}}   // gravado na coluna organizacoes.kpis a cada save; o admin lê daqui em vez de baixar o JSON inteiro
let _adminKpiBusca=new Set(),_adminKpiT=null,_adminKpiFila=Promise.resolve();
const KPIS_V=2;   // versão do resumo (#52): a v2 traz vendas, ticket, meta do mês, estoque, alvo de CMV, o mês e o mês anterior (ant)
function kpisAtual(k){return !!(k&&typeof k==='object'&&+k.v>=KPIS_V);}
function adminKpis(o){if(!o)return {fat:0,cmv:0,real:null,lucro:0,nf:0,ni:0};
  if(kpisAtual(o.kpis))return o.kpis;
  if(o.dados&&o.dados.insumos&&!o.dados._leve)return kpisDe(o.dados);
  adminKpisBuscar(o);   // sem resumo, ou resumo anterior à v2: recalcula uma vez pelo mesmo kpisDe do app e grava a coluna
  if(o.kpis&&typeof o.kpis==='object'&&o.kpis.fat!=null)return Object.assign({},o.kpis,{pendente:true});   // enquanto isso, os números que o resumo antigo já tinha continuam na tela
  const n=(o.dados&&o.dados._n)||{};return {fat:0,cmv:0,real:null,lucro:0,nf:+n.fichas||0,ni:+n.insumos||0,pendente:true};}
function adminKpisBuscar(o){if(!o||_adminKpiBusca.has(o.id)||!(typeof sb!=='undefined'&&sb))return;_adminKpiBusca.add(o.id);   // uma org por vez (fila): o JSON inteiro é pesado e o banco é pequeno
  _adminKpiFila=_adminKpiFila.then(()=>adminKpisRecalc(o)).catch(()=>{});}
async function adminKpisRecalc(o){   // baixa o JSON dela UMA vez por sessão, calcula e grava a coluna
  try{const r=await sb.from('organizacoes').select('dados').eq('id',o.id).maybeSingle();const d=r.data&&r.data.dados;if(!d)return;const k=kpisDe(d);k.em=new Date().toISOString();try{k.saude=withDB(d,saudeDados);}catch(e){}o.kpis=k;
    try{await sb.from('organizacoes').update({kpis:k}).eq('id',o.id);}catch(e){}
    clearTimeout(_adminKpiT);_adminKpiT=setTimeout(()=>{try{if(!adminSel&&document.getElementById('gp_res'))gpRenderResultados();   // Gestão na tela: só os resultados (a busca não perde o foco)
      else if(document.getElementById('admin_main'))renderAdminMain();if(document.getElementById('admin_listc'))renderAdminList();}catch(e){}},400);}catch(e){}}
async function adminCarregarOrgs(){   // lista leve (view organizacoes_admin: só as chaves que o admin usa + kpis); cai para a tabela inteira se a view não existir
  try{const r=await sb.from('organizacoes_admin').select('*').order('nome',{ascending:true});if(!r.error&&Array.isArray(r.data))return r.data;}catch(e){}
  try{return (await sb.from('organizacoes').select('*').order('nome',{ascending:true})).data||[];}catch(e){return [];}}
/* Resumo do restaurante (organizacoes.kpis). v2 (#52, visão Números da Gestão): além do que já havia (fat, cmv teórico, real da última
   contagem fechada, lucro, nf, ni), leva vendas e ticket (totaisGerais), a Meta Alvo do mês, o valor do estoque, o alvo de CMV do
   cliente, o mês (AAAA-MM) e o bloco ant: faturamento do mês anterior inteiro (fat) e até o mesmo dia do mês (fatAte, a comparação justa
   com um mês em andamento), CMV teórico e o real da contagem fechada anterior. Tudo sai das funções que o app já usa; nada é estimado. */
function kpisDe(dados){return withDB((dados&&dados.insumos)?dados:emptyDB(),()=>{const t=totaisGerais();const regs=cmvRegsFechadas().sort((a,b)=>(b.data||'').localeCompare(a.data||''));
  const k={fat:t.faturamento,cmv:t.cmv,real:regs.length?regs[0].pct:null,lucro:t.lucro,nf:Object.keys(DB.fichas).length,ni:Object.keys(DB.insumos).length,
    v:KPIS_V,mes:hojeISO().slice(0,7),vendas:t.vendas,ticket:t.ticket,meta:null,est:null,alvo:null,ant:null};
  try{const m=metaMesCru(k.mes);k.meta=(m&&+m.realista>0)?+m.realista:null;}catch(e){}
  try{k.est=+estoqueValorTotal().toFixed(2);}catch(e){}
  try{k.alvo=cmvAlvoRef();}catch(e){}
  try{const R=periodoRange('mesAnterior'),a=totaisGerais(R);const dia=hojeISO().slice(8,10);const ate=R.de.slice(0,8)+dia<R.ate?R.de.slice(0,8)+dia:R.ate;
    k.ant={fat:a.faturamento,fatAte:ate===R.ate?a.faturamento:totaisGerais({de:R.de,ate,nm:1}).faturamento,ate,cmv:a.cmv,real:regs.length>1?regs[1].pct:null};}catch(e){}
  try{k.hist=kpisHist();}catch(e){}
  try{k.entradaPLL=kpisEntradaPLL();}catch(e){}
  return k;});}
/* Placar do cliente, fase 1 (#412): resultado dos últimos 13 meses FECHADOS (o mês corrente não entra), chave 'AAAA-MM', do mais
   antigo ao mais novo. Recalculado inteiro a cada salvamento (a coluna kpis é trocada inteira; não há merge com o hist antigo).
   Mesma régua da DRE do mês: dreLancDe (lançamentos por competência + contas em aberto + taxas calculadas) e dreCentros; o CMV real
   é o da contagem (cmvRealPeriodo, o mesmo do Dashboard e do Controle de CMV). Mês sem nenhum lançamento = null (nunca zero).
   Campos: fat = receita bruta; cmv = CMV real % pela contagem (null sem as duas contagens); cmvDre = centro CMV da DRE ÷ receita, em %;
   margem = resultado ÷ receita, em %; lucro = resultado da DRE; lanc = nº de lançamentos; diasSemRec = dias do mês sem receita lançada;
   notasAuto = % das notas de compra do mês que vieram da Sefaz (nfeChave), null sem nota; contagem = houve contagem no mês.
   Uma passada só pelos lançamentos (agrupados por mês) para não pesar no salvamento. */
const KPIS_HIST_N=13;
function kpisHistMeses(h){let a=+h.slice(0,4),m=+h.slice(5,7);const out=[];
  for(let i=0;i<KPIS_HIST_N;i++){m--;if(m<1){m=12;a--;}out.unshift(a+'-'+String(m).padStart(2,'0'));}return out;}
function kpisHist(){const meses=kpisHistMeses(hojeISO()),dentro=new Set(meses),por={},recDias={},notas={};
  (DB.lancamentos||[]).forEach(l=>{if(!l||!l.data)return;const ym=ymOf(l.data);if(!dentro.has(ym))return;(por[ym]=por[ym]||[]).push(l);
    if(grupoTipo(l.grupo)==='receita'){(recDias[ym]=recDias[ym]||new Set()).add(String(l.data).slice(0,10));return;}
    const nk=nfKey(l.nfe);if(!nk||NF_INT_RE.test(String(l.nfe||'')))return;const ch=nk+'|'+String(l.fornecedor||'').trim().toLowerCase();
    const n=(notas[ym]=notas[ym]||{});n[ch]=n[ch]||!!l.nfeChave;});
  const cont={};estContagens().forEach(c=>{if(c&&c.data)cont[ymOf(c.data)]=1;});(DB.cmvRegistros||[]).forEach(r=>{if(r&&r.data&&!cmvRegCalc(r).aberta)cont[ymOf(r.data)]=1;});
  const r2=v=>Math.round((+v||0)*100)/100,pc=(v,b)=>b>0?r2(v/b*100):null,hist={};
  try{_cmvDiasMemo=cmvContagemDias();}catch(e){_cmvDiasMemo=null;}
  try{
  meses.forEach(ym=>{const ls=por[ym];if(!ls||!ls.length){hist[ym]=null;return;}
    const d=dreLancDe(ls,contasAbertasMes(ym)),rec=d.recTot,cen=dreCentros(d).find(c=>c.id==='cmv');
    let real=null;try{const v=cmvRealPeriodo({de:ym+'-01',ate:cmvUltimoDiaMes(ym)});real=v==null||!isFinite(v)?null:r2(v);}catch(e){}
    const nDias=+cmvUltimoDiaMes(ym).slice(8,10),nt=notas[ym]?Object.values(notas[ym]):[];
    hist[ym]={fat:r2(rec),cmv:real,cmvDre:pc(cen?cen.total:0,rec),margem:pc(d.resultado,rec),lucro:r2(d.resultado),
      lanc:ls.length,diasSemRec:nDias-(recDias[ym]?recDias[ym].size:0),notasAuto:nt.length?r2(nt.filter(Boolean).length/nt.length*100):null,contagem:!!cont[ym]};});
  }finally{_cmvDiasMemo=null;}
  return hist;}
/* mês de entrada no PLL: o dia em que o Onboarding abriu no projeto do cliente (_projeto.aberturas.Onboarding); sem ele, null */
function kpisEntradaPLL(){const p=DB._projeto,d=p&&p.aberturas&&p.aberturas.Onboarding;return d&&/^\d{4}-\d{2}/.test(String(d))?String(d).slice(0,7):null;}
/* ---- ADMIN · estado e projetos ---- */
let adminSel=null, adminBusca='', adminProjTab='dados';
let ADMIN_ORGS=[], ADMIN_PEND=[];
/* Anexo C · Onboarding [tarefa, responsável] */
const PROJ_ONB_TPL=[
 ['Contrato assinado','Cliente'],['Pagamento da entrada confirmado','Financeiro'],['Reunião de onboarding','Jamur'],['Pasta do cliente criada no Drive','Lidera'],
 ['Acessos ao Flow criados para o dono e o braço direito','Lidera'],['Cadastro da empresa no Flow (unidades, segmento, carteira Lidera)','Lidera'],
 ['Enviar o link do perfil comportamental','Lidera'],['Salvar o resultado do perfil comportamental no Drive','Lidera'],['Resumo consolidado para o Charles','Jamur'],
 ['Reunião de diagnóstico inicial com o consultor','Charles'],['Plano de Guerra montado e validado internamente','Jamur e Charles'],
 ['Apresentar o Plano de Guerra, com a regra da porta combinada','Jamur'],['Tarefas do plano subidas no Controle de projeto','Jamur']
];
const PROJETO_FASES=[{nome:'Onboarding',tarefas:PROJ_ONB_TPL.map(x=>x[0])},{nome:'Etapa 1',tarefas:[]},{nome:'Etapa 2',tarefas:[]},{nome:'Etapa 3',tarefas:[]},{nome:'Etapa 4',tarefas:[]},{nome:'Etapa 5',tarefas:[]},{nome:'Etapa 6',tarefas:[]}];
function projSeed(){const arr=[];PROJETO_FASES.forEach((f,fi)=>f.tarefas.forEach((t,ti)=>arr.push({id:'f'+fi+'t'+ti,titulo:t,fase:f.nome,feito:false,prazo:''})));return arr;}
function projOnboardingSeed(){return projOnbTplSeed();}
function projEnsure(o){if(!o)return{tarefas:[]};o.dados=o.dados||{};
  const deConsultor=orgDeConsultor(o); // cliente de consultor: projeto vazio (metodologia própria). Dono multi-unidade é cliente da Lidera e recebe o plano padrão.
  if(!o.dados._projeto||!Array.isArray(o.dados._projeto.tarefas)){o.dados._projeto=deConsultor?{tarefas:[],criadoEm:hojeISO(),_obV2:true}:{tarefas:projOnboardingSeed(),criadoEm:hojeISO(),_obV2:true,etapaAtual:'Onboarding',aberturas:{Onboarding:hojeISO()}};}  // cliente novo começa só com o Onboarding; as etapas do Plano de Guerra entram pelo PDF depois da reunião
  const p=o.dados._projeto;
  if(!p._obV2){if(!deConsultor){const ob=p.tarefas.filter(t=>t.fase==='Onboarding');if(!ob.length||ob.every(t=>!t.feito&&!t.prazo)){const resto=p.tarefas.filter(t=>t.fase!=='Onboarding');p.tarefas=projOnboardingSeed().concat(resto);}}p._obV2=true;}
  return p;}
function projPct(p){const t=projTarefasContam(p);if(!t.length)return 0;return Math.round(t.filter(x=>x.feito).length/t.length*100);}
function projAtrasadas(p){const h=hojeISO();return ((p&&p.tarefas)||[]).filter(x=>!x.feito&&x.prazo&&x.prazo<h&&projFaseNoModelo(p,x.fase)).length;}
function projCur(){return ADMIN_ORGS.find(o=>o.id===adminSel);}
async function projSaveOrg(o){if(!o)return;const proj=o.dados._projeto;try{await orgDadosAplicar(o.id,d=>{d._projeto=proj;},{chaves:['_projeto']});}catch(e){toast('Erro ao salvar projeto');}}

async function showAdmin(){if(!PNL_BOOTED){PNL_BOOTED=true;painelPendDoHash();}marcaAplica('');applyTheme(temaPainel(),true);const b=adminBox();b.style.display='block';hideLogin();rotaSairDoApp(true);
  const cs=document.getElementById('consScreen');if(cs)cs.style.display='none';
  b.innerHTML=`<header class="adm-top" data-adm-top></header><div class="admin-wrap">
    <div id="admin_cab"></div>
    <div id="admin_modo" class="adm-sub"></div>
    <div style="display:flex;gap:18px;align-items:flex-start;flex-wrap:wrap">
      <aside id="admin_side" style="flex:0 0 300px;width:300px;max-width:100%"><div style="color:var(--muted)">Carregando…</div></aside>
      <main id="admin_main" style="flex:1;min-width:280px"></main>
    </div></div>`;
  ADMIN_ORGS=await adminCarregarOrgs();
  try{ADMIN_PEND=(await sb.from('perfis').select('*').eq('papel','cliente').is('org_id',null)).data||[];}catch(e){ADMIN_PEND=[];}
  if(IS_SUPER){try{CONSULTORES=(await sb.from('perfis').select('*').eq('papel','consultor').order('nome',{ascending:true})).data||[];}catch(e){CONSULTORES=[];}}else{CONSULTORES=[];}
  await crmCarregar();
  renderAdmin();
  await painelBoot();   // 1ª abertura da página: aplica o endereço do painel (#/painel/…, #417) depois de carregar a carteira
}
function consNome(id){if(!id)return 'Lidera';const c=CONSULTORES.find(x=>x.id===id);return c?(c.nome||c.email||'Consultor'):(IS_SUPER?'Lidera · grupo '+donoNome(id):'Lidera');}
function renderAdmin(){
  const hub=adminModo==='inicio'&&!adminSel;const scr=document.getElementById('adminScreen');if(scr)scr.classList.toggle('hub-on',hub);
  const gestao=((adminModo==='gestao'||adminModo==='uso'||adminModo==='config'||adminModo==='inicio')&&!adminSel);const escondeLista=gestao||(ehMobile()&&!!adminSel);
  const mo=$('#admin_modo');if(mo)mo.innerHTML=hub?'':`${adminErrosHTML()}${adminCertsHTML()}`;
  const cb=$('#admin_cab');if(cb)cb.innerHTML=hub?'':admCabModo();
  const sd=$('#admin_side');if(sd)sd.style.display=escondeLista?'none':'';
  renderAdminSide();renderAdminMain();admTopoRender();}
function renderAdminSide(){const el=$('#admin_side');if(!el)return;
  const arqd=o=>!!(o.dados&&o.dados._arquivado), dem=o=>!!(o.dados&&o.dados._demo);
  const ativos=ADMIN_ORGS.filter(o=>!arqd(o)&&!dem(o)&&!grupoDe(o)), arq=ADMIN_ORGS.filter(o=>arqd(o)&&!dem(o)&&!(grupoDe(o)&&arqd(grupoDe(o)))), demos=ADMIN_ORGS.filter(dem);
  el.innerHTML=`
   ${IS_SUPER&&CONSULTORES.length?`<select class="input" style="margin-bottom:10px" onchange="adminConsFiltro=this.value;adminSel=null;renderAdminList();renderAdminMain()"><option value="" ${adminConsFiltro===''?'selected':''}>Todos os consultores</option><option value="__lidera__" ${adminConsFiltro==='__lidera__'?'selected':''}>Lidera (meus clientes)</option>${CONSULTORES.map(c=>`<option value="${c.id}" ${adminConsFiltro===c.id?'selected':''}>${esc(c.nome||c.email||'Consultor')}</option>`).join('')}</select>`:''}
   <div class="pill-filter" style="margin-bottom:10px;flex-wrap:nowrap;gap:6px"><button class="${adminTab==='ativos'?'on':''}" style="flex:1;padding:7px 4px;font-size:12px;white-space:nowrap" onclick="adminTab='ativos';renderAdminSide();renderAdminMain()">Ativos (${ativos.length})</button><button class="${adminTab==='arquivados'?'on':''}" style="flex:1;padding:7px 4px;font-size:12px;white-space:nowrap" onclick="adminTab='arquivados';renderAdminSide();renderAdminMain()">Arquiv. (${arq.length})</button>${IS_SUPER?`<button class="${adminTab==='demo'?'on':''}" style="flex:1;padding:7px 4px;font-size:12px;white-space:nowrap" onclick="adminTab='demo';adminSel=null;renderAdminSide();renderAdminMain()">Demo (${demos.length})</button>`:''}</div>
   ${IS_SUPER&&adminTab==='demo'?`<button class="btn btn-primary btn-sm" onclick="criarDemos()" style="width:100%;margin-bottom:8px">${icoPlus} Gerar restaurantes demo</button><button class="btn btn-ghost btn-sm" onclick="atualizarDemos()" style="width:100%;margin-bottom:10px">↻ Atualizar demos existentes</button>`:''}
   <input class="input" id="admin_busca" placeholder="🔎 Buscar restaurante…" value="${esc(adminBusca)}" oninput="adminBusca=this.value;renderAdminList()" style="margin-bottom:10px">
   <div id="admin_listc" class="card" style="padding:6px;max-height:68vh;overflow:auto"></div>`;
  renderAdminList();
}
function renderAdminList(){const el=$('#admin_listc');if(!el)return;
  const arqd=o=>!!(o.dados&&o.dados._arquivado), dem=o=>!!(o.dados&&o.dados._demo);
  let lista=adminTab==='demo'?ADMIN_ORGS.filter(dem):adminTab==='arquivados'?ADMIN_ORGS.filter(o=>arqd(o)&&!dem(o)):ADMIN_ORGS.filter(o=>!arqd(o)&&!dem(o));
  if(IS_SUPER&&adminConsFiltro){if(adminConsFiltro==='__lidera__')lista=lista.filter(o=>!orgDeConsultor(o));else lista=lista.filter(o=>o.consultor_id===adminConsFiltro);}
  if(adminTab==='ativos')lista=lista.filter(o=>!grupoDe(o));   // unidades de um cliente-grupo ficam dentro do grupo
  if(adminTab==='arquivados')lista=lista.filter(o=>{const g=grupoDe(o);return !(g&&arqd(g));});   // arquivadas junto com o grupo aparecem dentro dele
  const q=lmNorm(adminBusca);
  if(q)lista=lista.filter(o=>lmNorm(o.nome).includes(q)||lmNorm(cadDe(o).segmento).includes(q)||lmNorm(cadDe(o).socios).includes(q));
  lista=lista.slice().sort((a,b)=>(a.nome||'').localeCompare(b.nome||'','pt',{sensitivity:'base'}));
  el.innerHTML=lista.length?lista.map(o=>{const p=(o.dados&&o.dados._projeto)?o.dados._projeto:null;const pct=p?projPct(p):0;const atr=p?projAtrasadas(p):0;const sel=o.id===adminSel;const susp=o.status==='suspenso';return `
    <div onclick="adminSelOrg('${o.id}')" style="cursor:pointer;padding:9px 10px;border-radius:9px;margin:2px 0;${sel?'background:var(--navy);color:#fff':''}">
      <div style="display:flex;justify-content:space-between;align-items:center;gap:6px">
        <span style="display:flex;align-items:center;gap:7px;min-width:0;font-weight:600;font-size:13.5px;${sel?'color:#fff':''}">${orgAvatar(o,24)}<span style="min-width:0"><span title="${(GP_SIT[gpInfo(o).sit]||[''])[0]}" style="display:inline-block;width:8px;height:8px;border-radius:50%;background:${(GP_SIT[gpInfo(o).sit]||GP_SIT.ok)[2]};margin-right:6px"></span>${esc(o.nome||'')}</span></span>
        <span style="display:flex;gap:6px;align-items:center;flex:0 0 auto">${cadDe(o).drive?`<a href="${esc(cadLink('drive',cadDe(o).drive))}" target="_blank" rel="noopener" title="Pasta no Drive" onclick="event.stopPropagation()" style="font-size:12px;text-decoration:none">📁</a>`:''}${cadDe(o).ifood?`<a href="${IFOOD_PORTAL}" target="_blank" rel="noopener" title="Portal do iFood" onclick="event.stopPropagation()" style="font-size:12px;text-decoration:none">🛵</a>`:''}${adminSaudeSelo(o)}<span title="Cliente desde ${fmtDataBR(cadIngresso(o))}" style="font-size:10.5px;white-space:nowrap;${sel?'color:#cdd6ea':'color:var(--soft)'}">${esc(cadDesdeLabel(o,true))}</span>${atr?`<span title="${atr} atrasada(s)" style="color:${sel?'#ffb4b4':'var(--red)'};font-size:11px;font-weight:600">⚠ ${atr}</span>`:''}</span>
      </div>
      <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;margin-top:3px">
        <span style="font-size:11px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;${sel?'color:#cdd6ea':'color:var(--soft)'}">${ehGrupo(o)?'👥 grupo · '+grupoUnidades(o).length+' unidade'+(grupoUnidades(o).length===1?'':'s'):IS_SUPER?esc(consNome(o.consultor_id)):(susp?'suspenso':esc(o.responsavel||'')||'—')}${cadDe(o).segmento?' · '+esc(cadDe(o).segmento):''}</span>
        <span style="display:flex;align-items:center;gap:8px;flex:0 0 auto"><span style="font-size:11px;${sel?'color:#cdd6ea':'color:var(--soft)'}">${p?pct+'%':'—'}</span>${ehGrupo(o)?'':`<button type="button" class="adm-abrir${sel?' sel':''}" data-adm-abrir onclick="event.stopPropagation();abrirCliente('${o.id}')" title="Abrir o app deste cliente">Abrir app</button>`}</span>
      </div>
      ${p?`<div style="height:4px;border-radius:3px;background:${sel?'rgba(255,255,255,.25)':'var(--line)'};margin-top:5px"><div style="height:4px;border-radius:3px;width:${pct}%;background:${pct>=100?'var(--green)':'var(--gold)'}"></div></div>`:''}
    </div>`;}).join(''):`<div style="color:var(--muted);padding:12px;font-size:13px">${q?'Nada encontrado.':'Nenhum cliente.'}</div>`;
}
async function adminSelOrg(id){adminSel=id;adminProjTab='dados';
  const o=ADMIN_ORGS.find(x=>x.id===id);let mudou=false;
  if(o){const antes=JSON.stringify((o.dados&&o.dados._projeto)||null);projEnsure(o);mudou=JSON.stringify(o.dados._projeto)!==antes;}
  renderAdminList();renderAdminMain();
  if(o&&mudou)await projSaveOrg(o);}
function renderAdminMain(){const el=$('#admin_main');if(!el)return;
  if(!adminSel){if(adminModo==='inicio'){el.innerHTML=hubHTML();return;}if(adminModo==='config'){el.innerHTML=adminConfigHTML();return;}if(adminModo==='gestao'){renderGestao();return;}if(adminModo==='uso'){usoRender();return;}el.innerHTML=adminOverviewHTML();return;}
  const o=ADMIN_ORGS.find(x=>x.id===adminSel);
  if(!o){adminSel=null;el.innerHTML=adminOverviewHTML();return;}
  const k=adminKpis(o);const susp=o.status==='suspenso';const arq=!!(o.dados&&o.dados._arquivado);const nm=(o.nome||'').replace(/'/g,'');
  const cad=cadDe(o);const i=gpInfo(o);const mob=ehMobile();
  const opAb=gpTarefasOp(o).filter(t=>!t.feito).length;const grp=ehGrupo(o),unidDe=grupoDe(o);
  const tabs=grp?[['dados','Unidades ('+grupoUnidades(o).length+')'],['cadastro','Cadastro'],['projeto','Controle de projeto'],['tarefas','Tarefas'+(opAb?' ('+opAb+')':'')],['reunioes','Reuniões']]
    :unidDe?[['dados','Dados de hoje'],['cadastro','Cadastro']]
    :[['dados','Dados de hoje'],['cadastro','Cadastro'],['projeto','Controle de projeto'],['tarefas','Tarefas'+(opAb?' ('+opAb+')':'')],['reunioes','Reuniões']];
  if(!tabs.some(t=>t[0]===adminProjTab))adminProjTab=tabs[0][0];
  el.innerHTML=`
   <div class="card card-pad" style="padding:${mob?'14px':'18px 22px'}">
     <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:10px">
       <div style="min-width:0"><div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap">${orgAvatar(o,mob?36:42)}<div style="font-family:'Inter',system-ui,sans-serif;font-size:${mob?'20px':'22px'};font-weight:700;line-height:1.15">${esc(o.nome||'')}</div>${gpSitTag(i)}<span class="tag ${arq?'tag-gray':susp?'tag-red':o.status==='teste'?'tag-amber':'tag-green'}">${arq?'arquivado':esc(o.status||'')}</span></div>
       <div class="gp-mini" style="font-size:12.5px;margin-top:3px">${esc([o.responsavel||'',cad.segmento||'',cadSociosLinha(cad),IS_SUPER?consNome(o.consultor_id):''].filter(Boolean).join(' · '))||'sem responsável'}</div>
       <div class="gp-mini" style="font-size:12px;margin-top:2px">${esc(cadDesdeLabel(o))}${cad.email?' · '+esc(cad.email):''}${cad.whatsapp?' · '+esc(cad.whatsapp):''}</div>
       ${cadAtalhosHTML(o)?`<div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:8px">${cadAtalhosHTML(o)}</div>`:''}
       ${unidDe?`<div class="gp-mini" style="margin-top:4px">Unidade do cliente <a class="gp-link" onclick="adminSelOrg('${unidDe.id}')">${esc(unidDe.nome||'')}</a> · reuniões, plano de guerra e demandas ficam no cliente</div>`:''}</div>
       <div style="display:flex;gap:6px;flex:0 0 auto">${grp?'':`<button class="btn btn-primary btn-sm" data-cli-abrir onclick="abrirCliente('${o.id}')" title="Abrir o app deste cliente">Abrir app</button>`}${(mob||unidDe)?'':`<button class="btn btn-ghost btn-sm" onclick="gpReuniaoModal('${o.id}')">${icoGpCal} Registrar reunião</button>`}<button class="icon-btn" title="Fechar" onclick="adminSel=null;renderAdmin()">${icoX}</button></div>
     </div>
     ${unidDe?'':gpResumoClienteHTML(o,i)}
     <div class="pill-filter" style="margin:14px 0 0">${tabs.map(([v,l])=>`<button class="${adminProjTab===v?'on':''}" onclick="adminProjTab='${v}';renderAdminMain()">${l}</button>`).join('')}</div>
   </div>
   <div style="margin-top:12px">${adminProjTab==='projeto'?projetoHTML(o):adminProjTab==='tarefas'?tarefasClienteHTML(o):adminProjTab==='reunioes'?reunioesHTML(o):adminProjTab==='cadastro'?cadastroHTML(o):grp?grupoUnidadesHTML(o):dadosHTML(o,k,nm,arq)}</div>`;
  setTimeout(iaUsoCarregar,0);
}
/* Leitor de notas: consumo de IA do cliente (tabela ia_uso, gravada pela Edge Function ler-nota) */
async function iaUsoCarregar(){const box=document.getElementById('ia_uso_box');if(!box||!sb||!box.dataset.org)return;const orgId=box.dataset.org;
  try{const de=diasSoma(hojeISO(),-30);const {data,error}=await sb.from('ia_uso').select('criado_em,modo,chamadas,entrada,saida,raciocinio,custo_est,revisada,ok,email').eq('org_id',orgId).gte('criado_em',de+'T00:00:00').order('criado_em',{ascending:false}).limit(2000);
    if(error||!data||!data.length){box.innerHTML='';return;}
    const notas=data.filter(x=>x.modo==='nota');const custo=data.reduce((s,x)=>s+(+x.custo_est||0),0);const hoje=hojeISO();const dHoje=data.filter(x=>(x.criado_em||'').slice(0,10)===hoje);
    const custoHoje=dHoje.reduce((s,x)=>s+(+x.custo_est||0),0);const rev=notas.filter(x=>x.revisada).length;const tok=data.reduce((s,x)=>s+(+x.entrada||0)+(+x.saida||0)+(+x.raciocinio||0),0);
    const porDia={};data.forEach(x=>{const d=(x.criado_em||'').slice(0,10);porDia[d]=porDia[d]||{n:0,c:0};if(x.modo==='nota')porDia[d].n++;porDia[d].c+=(+x.custo_est||0);});
    const dias=Object.entries(porDia).sort((a,b)=>b[0].localeCompare(a[0])).slice(0,7);
    const quem={};notas.forEach(x=>{const e=x.email||'?';quem[e]=(quem[e]||0)+1;});const topQuem=Object.entries(quem).sort((a,b)=>b[1]-a[1]).slice(0,3);
    box.innerHTML=`<div class="card card-pad" style="margin-bottom:14px"><div class="section-head" style="margin-bottom:6px"><div><div class="ttl">Leitor de notas (IA) · últimos 30 dias</div><div class="desc">Custo estimado pelo consumo de tokens do Gemini. Só a Lidera vê.</div></div></div>
      <div class="kpi-grid kpi5" style="margin-bottom:8px"><div class="kpi"><div class="k-lbl">Notas lidas</div><div class="k-val">${notas.length}</div><div class="k-sub">${rev} precisaram de releitura</div></div><div class="kpi"><div class="k-lbl">Custo 30 dias</div><div class="k-val">${fmtBRL(custo)}</div><div class="k-sub">${notas.length?fmtBRL(custo/notas.length)+' por nota':''}</div></div><div class="kpi"><div class="k-lbl">Hoje</div><div class="k-val">${fmtBRL(custoHoje)}</div><div class="k-sub">${dHoje.filter(x=>x.modo==='nota').length} nota(s)</div></div><div class="kpi"><div class="k-lbl">Tokens</div><div class="k-val">${fmtN(Math.round(tok/1000))}k</div><div class="k-sub">entrada + saída + raciocínio</div></div><div class="kpi"><div class="k-lbl">Quem mais lança</div><div class="k-val" style="font-size:13px">${topQuem.map(([e,n])=>esc(e.split('@')[0])+' '+n).join('<br>')||'—'}</div></div></div>
      <div class="gp-mini">Últimos dias: ${dias.map(([d,v])=>fmtDataBR(d).slice(0,5)+' '+v.n+' nota(s) '+fmtBRL(v.c)).join(' · ')}</div></div>`;
  }catch(e){box.innerHTML='';}}
function gpResumoClienteHTML(o,i){i=i||gpInfo(o);const h=hojeISO();const t=i.prox;const atras=t&&t.prazo&&t.prazo<h;
  const fact=(k,v,s,cor)=>`<div class="gp-fact"><div class="k">${k}</div><div class="v" style="${cor?'color:'+cor:''}" title="${esc(v.replace(/<[^>]+>/g,''))}">${v}</div>${s?`<div class="s">${s}</div>`:''}</div>`;
  const corU=!i.ultR?'var(--amber)':i.diasSem>GP_DIAS_CRITICO?'var(--red)':i.diasSem>GP_DIAS_ATENCAO?'var(--amber)':'';
  return `<div class="gp-facts">
    ${fact('Etapa atual',esc(i.etapa||'—')+(i.etapaAuto?'':' <span class="gp-mini">· manual</span>'),(i.etapaRef?projRefTag(i.etapaRef,i.etapaFeitas<i.etapaTot,h)+' ':'')+(i.etapaTot?`${i.etapaFeitas}/${i.etapaTot} nesta etapa · ${i.pct}% do projeto`:(i.ts.length?i.pct+'% do projeto':'')),i.etapaRef&&i.etapaRef<h&&i.etapaFeitas<i.etapaTot?'var(--red)':'')}
    ${fact('Próxima tarefa',t?esc(t.titulo):'<span class="gp-mini">nada pendente</span>',t?[esc(t.resp||''),t.prazo?(atras?'atrasada '+gpHa(t.prazo):'até '+fmtDataBR(t.prazo).slice(0,5)+' · '+gpEm(t.prazo)):'sem prazo'].filter(Boolean).join(' · '):'',atras?'var(--red)':'')}
    ${fact('Última reunião',i.ultR?fmtDataBR(i.ultR.data).slice(0,5)+' <span style="font-weight:400">· '+gpHa(i.ultR.data)+'</span>':'nunca',i.ultR?esc(i.ultR.tipo||'')+(i.nReun>1?' · '+i.nReun+' reuniões':''):'',corU)}
    ${fact('Demandas abertas',i.opAb?`<a class="gp-link" onclick="adminProjTab='tarefas';renderAdminMain()">${i.opLid} nossa${i.opLid===1?'':'s'} · ${i.opCli} do cliente</a>`:'<span class="gp-mini">nenhuma</span>',i.opAtr?i.opAtr+' atrasada'+(i.opAtr>1?'s':''):'',i.opAtr?'var(--red)':'')}
    ${fact('Próxima reunião',i.proxR?fmtDataBR(i.proxR.data).slice(0,5)+(i.proxR.hora?' '+esc(i.proxR.hora):'')+' <span style="font-weight:400;color:var(--muted)">· '+gpEm(i.proxR.data)+'</span>':`<a class="gp-link" onclick="gpReuniaoModal('${o.id}','','agendar')">+ Agendar</a>`,i.proxR?esc(i.proxR.tipo||''):(i.pendConf.length?`<a class="gp-link" style="color:var(--amber);font-size:11.5px" onclick="gpConfirmarReuniao('${i.pendConf[i.pendConf.length-1]._org||o.id}','${i.pendConf[i.pendConf.length-1].id}')">${fmtDataBR(i.pendConf[i.pendConf.length-1].data).slice(0,5)} aconteceu?</a>`:''),i.proxR?'var(--navy)':'')}
    ${gpResultadoFactHTML(o,i)}
  </div>`;}
/* ---- Cadastro do cliente (admin): segmento, sócios, redes, perfil comportamental. Fica em dados._cadastro,
   salvo por merge (lê o dados atual, troca só _cadastro) para não pisar no que o cliente está usando no app. ---- */
const CAD_SEGMENTOS=['Buffet / Self-service','Restaurante à la carte','Hamburgueria','Pizzaria','Marmitaria','Lanchonete','Bar / Boteco','Cafeteria','Padaria','Confeitaria / Doceria','Churrascaria','Japonês / Sushi','Açaí / Sorveteria','Só delivery (dark kitchen)','Food truck','Outro'];
const CAD_CAMPOS=[
 ['ingresso','Cliente desde','Data de entrada na Lidera (vazio = data do cadastro no Flow)','date'],
 ['segmento','Segmento','Ex.: Buffet, Hamburgueria, Pizzaria…','input'],
 ['socios','Nome dos sócios','Um por linha','textarea'],
 ['email','E-mail','contato@restaurante.com.br','input'],
 ['whatsapp','WhatsApp','(51) 99999-0000','input'],
 ['drive','Pasta no Drive','Link da pasta do cliente no Google Drive','input'],
 ['instagram','Instagram','@usuario ou link','input'],
 ['google','Google Perfil de Empresas','Link do perfil (ou nome como aparece no Google)','input'],
 ['perfil','Perfil Comportamental','Ex.: João: Dominância (D) · Maria: Influência (I) · link do relatório','textarea']];
function cadDe(o){return (o&&o.dados&&o.dados._cadastro)||{};}
const IFOOD_PORTAL='https://portal.ifood.com.br/login';   // o mesmo endereço para todos os clientes (12/11/2026)
function cadIfoodHTML(o){const tem=!!cadDe(o).ifood;const b=(v,l)=>`<button type="button" class="${tem===v?'on':''}" onclick="cadSet('${o.id}','ifood',${v});renderAdminList();renderAdminMain()">${l}</button>`;
  return `<div class="field"><label>Tem iFood?${tem?` <a href="${IFOOD_PORTAL}" target="_blank" rel="noopener" style="font-weight:600;color:var(--gold);margin-left:6px;font-size:11.5px">abrir o portal ↗</a>`:''}</label><div class="pill-filter" style="margin:0">${b(true,'Sim')}${b(false,'Não')}</div></div>`;}
function grupoUnidadesHTML(g){const us=grupoUnidades(g);const dono=DONOS[g.consultor_id];const gArq=!!(g.dados&&g.dados._arquivado);const nm=(g.nome||'').replace(/'/g,'');
  return `<div class="card card-pad"><div class="section-head"><div><div class="ttl">Unidades do cliente</div><div class="desc">${dono?'Dono: '+esc(dono.nome||dono.email||'')+'. ':''}${gArq?'Cliente arquivado: as unidades foram arquivadas junto e voltam ao restaurar.':'Reuniões, plano de guerra e demandas ficam aqui no cliente; os números abaixo são de cada unidade. Arquivar o cliente arquiva todas as unidades.'}</div></div><div style="display:flex;gap:6px;flex-wrap:wrap">${gArq?`<button class="btn btn-primary btn-sm" onclick="arquivarCliente('${g.id}',false)">↩ Restaurar com as unidades</button><button class="btn btn-ghost btn-sm" style="color:var(--red);border-color:var(--red)" onclick="excluirCliente('${g.id}','${nm}')">${icoTrash} Excluir</button>`:`<button class="btn btn-ghost btn-sm" onclick="grupoVincularModal('${g.id}')">🔗 Vincular unidade existente</button><button class="btn btn-ghost btn-sm" onclick="grupoNovaUnidade('${g.id}')">${icoPlus} Nova unidade</button><button class="btn btn-ghost btn-sm" title="Arquiva o cliente e todas as unidades" onclick="arquivarCliente('${g.id}',true)">Arquivar cliente e unidades</button>`}</div></div>
  ${us.length?`<div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(270px,1fr));gap:12px">${us.map(u=>{const k=adminKpis(u);const susp=u.status==='suspenso';return `<div class="gp-card" style="cursor:default"><div class="h"><div style="min-width:0"><div class="nm">${esc(u.nome||'')}</div><div class="gp-mini">${esc(orgNomeExib(u))}${susp?' · <span style="color:var(--red)">suspenso</span>':''}${u.dados&&u.dados._arquivado?' · <span class="tag tag-gray" style="font-size:10px">arquivada</span>':''}</div></div><button class="btn btn-primary btn-sm" style="flex:0 0 auto" data-un-abrir onclick="abrirCliente('${u.id}')" title="Abrir o app desta unidade">Abrir app</button></div>
    <div style="display:grid;grid-template-columns:1fr 1fr 1fr;gap:8px;margin:10px 0"><div><div class="k-lbl">Faturamento</div><div style="font-weight:700;font-size:14px">${fmtBRL(k.fat)}</div></div><div><div class="k-lbl">CMV</div><div style="font-weight:700;font-size:14px">${k.real!=null?fmtPct(k.real):fmtPct(k.cmv)}</div></div><div><div class="k-lbl">Lucro</div><div style="font-weight:700;font-size:14px;color:${k.lucro>=0?'var(--green)':'var(--red)'}">${fmtBRL(k.lucro)}</div></div></div>
    <div style="display:flex;gap:8px"><button class="btn btn-ghost btn-sm" style="flex:1;justify-content:center" onclick="adminSelOrg('${u.id}')">Dados da unidade</button>${unidadeVinculadaPorId(u)?`<button class="icon-btn" title="Tirar esta unidade do grupo" onclick="grupoDesvincular('${u.id}')">${icoX}</button>`:''}</div></div>`;}).join('')}</div>`
  :`<div class="gp-mini">Nenhuma unidade ainda. Use "Vincular unidade existente" ou "Nova unidade"${dono?'; unidades com o dono '+esc(dono.email||'')+' entram sozinhas':''}.</div>`}</div>`;}
function grupoVincularModal(gid){const g=ADMIN_ORGS.find(x=>x.id===gid);if(!g)return;const livres=ADMIN_ORGS.filter(o=>!ehGrupo(o)&&!grupoDe(o)&&!(o.dados&&(o.dados._demo||o.dados._arquivado))).sort((a,b)=>(a.nome||'').localeCompare(b.nome||'','pt',{sensitivity:'base'}));
  modal(`<div class="modal-head"><h3>Vincular unidade a ${esc(g.nome||'')}</h3><button class="x" onclick="closeModal()">${icoX}</button></div>
  <div class="modal-body"><div class="field"><label>Unidade</label><select class="input" id="gv_org">${livres.map(o=>`<option value="${o.id}">${esc(o.nome||'')}</option>`).join('')}</select></div>
  <div style="font-size:12.5px;color:var(--muted);line-height:1.5">A unidade passa a aparecer dentro do cliente e some da lista solta. O financeiro, o estoque e as fichas continuam só dela; reuniões, plano e demandas passam a ser do cliente. Não mexe no login de ninguém.</div></div>
  <div class="modal-foot"><button class="btn btn-ghost" onclick="closeModal()">Cancelar</button><button class="btn btn-primary" onclick="grupoVincular('${gid}')">Vincular</button></div>`);}
async function grupoVincular(gid){const oid=($('#gv_org')||{}).value;const o=ADMIN_ORGS.find(x=>x.id===oid);if(!o)return toast('Escolha a unidade');
  try{await orgDadosAplicar(oid,d=>{d._grupoId=gid;},{chaves:['_grupoId']});}catch(e){return toast('Não foi possível vincular: '+((e&&e.message)||e));}
  closeModal();toast('Unidade vinculada ✓');await showAdmin();adminSelOrg(gid);}
async function grupoDesvincular(oid){const o=ADMIN_ORGS.find(x=>x.id===oid);if(!o)return;const g=grupoDe(o);if(!confirm('Tirar '+(o.nome||'esta unidade')+' do grupo? Ela volta a aparecer como cliente solto.'))return;
  try{await orgDadosAplicar(oid,d=>{delete d._grupoId;},{chaves:['_grupoId']});}catch(e){return toast('Erro ao desvincular');}
  toast('Unidade desvinculada');await showAdmin();if(g)adminSelOrg(g.id);}
function grupoNovaUnidade(gid){const g=ADMIN_ORGS.find(x=>x.id===gid);if(!g)return;
  modal(`<div class="modal-head"><h3>Nova unidade de ${esc(g.nome||'')}</h3><button class="x" onclick="closeModal()">${icoX}</button></div>
  <div class="modal-body"><div class="field"><label>Nome da unidade</label><input class="input" id="gu_nome" placeholder="Ex.: ${esc(g.nome||'Restaurante')} · Centro" onkeydown="if(event.key==='Enter')grupoNovaUnidadeSalvar('${gid}')"></div>
  <div style="font-size:12px;color:var(--soft)">A unidade nasce vinculada ao dono do grupo: ele a vê no seletor de unidades ao entrar.</div></div>
  <div class="modal-foot"><button class="btn btn-ghost" onclick="closeModal()">Cancelar</button><button class="btn btn-primary" onclick="grupoNovaUnidadeSalvar('${gid}')">Criar unidade</button></div>`);
  setTimeout(()=>{const e=$('#gu_nome');if(e)e.focus();},40);}
async function grupoNovaUnidadeSalvar(gid){const g=ADMIN_ORGS.find(x=>x.id===gid);const nome=(($('#gu_nome')&&$('#gu_nome').value)||'').trim();if(!g||!nome)return toast('Informe o nome da unidade');
  let res;try{res=await sb.from('organizacoes').insert({nome,responsavel:g.responsavel||'',status:'ativo',dados:{_grupoId:gid},consultor_id:g.consultor_id||null}).select('id').single();}catch(e){res={error:e};}
  if(res.error)return toast('Não foi possível criar: '+(res.error.message||res.error));
  closeModal();toast('Unidade criada ✓');await showAdmin();adminSelOrg(gid);}
function grupoCriarModal(donoId){const us=ADMIN_ORGS.filter(x=>!ehGrupo(x)&&orgDonoId(x)===donoId&&!(x.dados&&x.dados._demo));const dono=DONOS[donoId];
  modal(`<div class="modal-head"><h3>Agrupar unidades em um cliente</h3><button class="x" onclick="closeModal()">${icoX}</button></div>
  <div class="modal-body">
    <div class="field"><label>Nome do cliente (grupo)</label><input class="input" id="gc_nome" value="${esc((dono&&dono.nome)||'')}" placeholder="Ex.: Grupo Pimenta Rosa"></div>
    <div style="font-size:13px;color:var(--muted)">Unidades que entram no grupo:</div><ul style="margin:6px 0 12px 18px;font-size:13px">${us.map(u=>`<li>${esc(u.nome||'')}${u.dados&&u.dados._arquivado?' <span class="gp-mini">(arquivada)</span>':''}</li>`).join('')}</ul>
    <div style="font-size:12.5px;color:var(--muted);line-height:1.5">O cliente passa a ser um só na lista e na Gestão de Projetos. O plano de guerra e o cadastro da unidade mais avançada viram os do cliente; as demandas abertas das unidades são movidas para ele; as reuniões já registradas continuam aparecendo no histórico. Os números (financeiro, estoque, fichas) seguem em cada unidade.</div>
  </div>
  <div class="modal-foot"><button class="btn btn-ghost" onclick="closeModal()">Cancelar</button><button class="btn btn-primary" onclick="grupoCriar('${donoId}')">Criar cliente-grupo</button></div>`);}
async function grupoCriar(donoId){const nome=(($('#gc_nome')&&$('#gc_nome').value)||'').trim();if(!nome)return toast('Informe o nome do cliente');
  const us=ADMIN_ORGS.filter(x=>!ehGrupo(x)&&orgDonoId(x)===donoId&&!(x.dados&&x.dados._demo));if(!us.length)return toast('Nenhuma unidade deste dono');
  const score=u=>gpReunioes(u).length*10+(((u.dados||{})._projeto||{}).tarefas||[]).filter(t=>t.feito).length;
  const base=us.slice().sort((a,b)=>score(b)-score(a))[0];
  const dados={_grupo:true};if(base.dados&&base.dados._projeto)dados._projeto=JSON.parse(JSON.stringify(base.dados._projeto));if(base.dados&&base.dados._cadastro)dados._cadastro=JSON.parse(JSON.stringify(base.dados._cadastro));
  if(us.every(u=>u.dados&&u.dados._arquivado))dados._arquivado=true;
  const btn=document.querySelector('.modal-foot .btn-primary');if(btn){btn.disabled=true;btn.textContent='Criando…';}
  let res;try{res=await sb.from('organizacoes').insert({nome,responsavel:base.responsavel||'',status:'ativo',dados,consultor_id:donoId}).select('id').single();}catch(e){res={error:e};}
  if(res.error||!res.data){if(btn){btn.disabled=false;btn.textContent='Criar cliente-grupo';}return toast('Não foi possível criar: '+((res.error&&res.error.message)||'erro'));}
  const gid=res.data.id;
  // demandas abertas das unidades passam para o grupo (com a origem anotada)
  const tarefas=[];for(const u of us){const c=ADMIN_CRM[u.id];if(!c||!Array.isArray(c.tarefas)||!c.tarefas.length)continue;
    c.tarefas.forEach(t=>tarefas.push(Object.assign({},t,{obs:[t.obs||'',u.nome?'de '+u.nome:''].filter(Boolean).join(' · ')})));
    try{const cur=await sb.from('crm_clientes').select('dados').eq('org_id',u.id).maybeSingle();const d2=Object.assign({},(cur&&cur.data&&cur.data.dados)||{},{tarefas:[]});await sb.from('crm_clientes').upsert({org_id:u.id,dados:d2,atualizado_em:new Date().toISOString()});}catch(e){}}
  if(tarefas.length){try{await sb.from('crm_clientes').upsert({org_id:gid,dados:{reunioes:[],tarefas},atualizado_em:new Date().toISOString()});}catch(e){}}
  closeModal();toast('Cliente-grupo criado ✓');await showAdmin();adminSelOrg(gid);}
/* ---- Logo da organização (#79, parte 1). Fica em dados.conta.logo: a URL pública do bucket "logos" (Storage, caminho
   <org_id>/logo-<timestamp>.png, SQL em supabase/logos-setup.sql) ou, no modo local e no onboarding antigo, a imagem embutida.
   Toda imagem vira um PNG quadrado de 256 px antes de sair do aparelho (a logo inteira cabe, sem cortar). Sem logo, as iniciais. ---- */
const LOGO_BUCKET='logos',LOGO_PX=256;
function orgLogo(o){const c=o&&o.dados&&o.dados.conta;const v=c&&typeof c.logo==='string'?c.logo:'';return /^(https:\/\/|data:image\/)/.test(v)?v:'';}
function orgIniciais(nome){const ps=String(nome||'').normalize('NFD').replace(/[̀-ͯ]/g,'').replace(/[^A-Za-z0-9]+/g,' ').trim().split(' ').filter(Boolean);
  const fortes=ps.filter(p=>!/^(restaurante|de|da|do|das|dos|e|the)$/i.test(p));const u=fortes.length?fortes:ps;
  if(!u.length)return '?';return (u.length===1?u[0].slice(0,2):u[0][0]+u[1][0]).toUpperCase();}
function orgAvatarHTML(nome,logo,px){px=px||32;return `<span class="org-av" aria-hidden="true" style="width:${px}px;height:${px}px;font-size:${Math.round(px*.38)}px;border-radius:${Math.round(px*.28)}px">${esc(orgIniciais(nome))}${logo?`<img src="${esc(logo)}" alt="" loading="lazy" onerror="this.remove()">`:''}</span>`;}
function orgAvatar(o,px){return orgAvatarHTML(orgNomeExib(o),orgLogo(o),px);}
function logoQuadrado(file){return new Promise((ok,falha)=>{
  if(!file||!(/^image\//.test(file.type||'')||/\.(png|jpe?g|webp|avif|svg)$/i.test(file.name||'')))return falha(new Error('escolha uma imagem (PNG, JPG, WEBP ou SVG)'));
  if(file.size>8*1024*1024)return falha(new Error('a imagem passa de 8 MB'));
  const url=URL.createObjectURL(file);const img=new Image();
  img.onload=()=>{try{const w=img.naturalWidth||LOGO_PX,h=img.naturalHeight||LOGO_PX;const c=document.createElement('canvas');c.width=c.height=LOGO_PX;const g=c.getContext('2d');
      const sc=Math.min(LOGO_PX/w,LOGO_PX/h),dw=w*sc,dh=h*sc;g.imageSmoothingQuality='high';g.drawImage(img,(LOGO_PX-dw)/2,(LOGO_PX-dh)/2,dw,dh);URL.revokeObjectURL(url);
      c.toBlob(b=>b?ok(b):falha(new Error('não foi possível converter a imagem')),'image/png');}catch(e){URL.revokeObjectURL(url);falha(e);}};
  img.onerror=()=>{URL.revokeObjectURL(url);falha(new Error('não foi possível abrir esta imagem'));};img.src=url;});}
function logoDataURL(b){return new Promise((ok,falha)=>{const r=new FileReader();r.onload=()=>ok(r.result);r.onerror=()=>falha(new Error('falha ao ler a imagem'));r.readAsDataURL(b);});}
/* envia e devolve o que vai em conta.logo; sem banco (preview/modo local) ou sem organização, guarda a imagem embutida */
async function logoEnviarArquivo(orgId,file){const png=await logoQuadrado(file);
  if(!(typeof sb!=='undefined'&&sb)||!orgId)return await logoDataURL(png);
  const path=orgId+'/logo-'+Date.now()+'.png';
  const r=await sb.storage.from(LOGO_BUCKET).upload(path,png,{contentType:'image/png',cacheControl:'31536000',upsert:false});
  if(r.error)throw r.error;
  return sb.storage.from(LOGO_BUCKET).getPublicUrl(path).data.publicUrl;}
function logoCaminhoNoBucket(ref){const m=/\/storage\/v1\/object\/public\/logos\/([^?#]+)/.exec(String(ref||''));return m?decodeURIComponent(m[1]):'';}
async function logoApagarAntigo(ref){const p=logoCaminhoNoBucket(ref);if(p&&typeof sb!=='undefined'&&sb){try{await sb.storage.from(LOGO_BUCKET).remove([p]);}catch(e){}}}
function logoCampoHTML(nome,logo,onFile,onRemover,stId){
  return `<div class="field"><label>Logo <span class="hint">PNG, JPG, WEBP ou SVG · aparece no menu, no seletor de unidades e na lista da Lidera; sem logo, as iniciais</span></label>
    <div style="display:flex;align-items:center;gap:12px;flex-wrap:wrap">${orgAvatarHTML(nome,logo,56)}
      <label class="btn btn-ghost btn-sm" style="cursor:pointer">${logo?'Trocar logo':'Enviar logo'}<input type="file" accept="image/png,image/jpeg,image/webp,image/avif,image/svg+xml" style="display:none" onchange="${onFile}"></label>
      ${logo?`<button type="button" class="btn btn-ghost btn-sm" onclick="${onRemover}">Remover</button>`:''}<span id="${stId}" style="font-size:12px;color:var(--soft)"></span></div></div>`;}
/* admin: relê o dados inteiro e troca só conta.logo (a lista do admin é parcial) */
async function cadLogoSalvar(orgId,ref){const cur=(await sb.from('organizacoes').select('dados').eq('id',orgId).single()).data;
  const antes=cur&&cur.dados&&cur.dados.conta&&cur.dados.conta.logo;await cadContaSalvar(orgId,'logo',ref);
  if(antes&&antes!==ref)logoApagarAntigo(antes);}
async function cadLogoArquivo(orgId,input){const f=input.files&&input.files[0];input.value='';if(!f)return;const st=$('#cad_logo_st');if(st)st.textContent='Enviando…';
  try{await cadLogoSalvar(orgId,await logoEnviarArquivo(orgId,f));}catch(e){if(st)st.textContent='';return toast('Não foi possível salvar a logo: '+((e&&e.message)||e));}
  toast('Logo salva ✓');renderAdminList();renderAdminMain();}
function cadLogoRemover(orgId){uxConfirma({titulo:'Remover a logo?',texto:'O avatar volta a mostrar as iniciais.',sim:'Remover',perigo:true},async()=>{
  try{await cadLogoSalvar(orgId,'');}catch(e){return toast('Não foi possível remover: '+((e&&e.message)||e));}toast('Logo removida');renderAdminList();renderAdminMain();});}
/* dono (Configurações → Conta): grava em DB.conta.logo pelo save() de sempre */
async function contaLogoArquivo(input){const f=input.files&&input.files[0];input.value='';if(!f)return;const st=$('#conta_logo_st');if(st)st.textContent='Enviando…';
  const orgId=(typeof CLOUD!=='undefined'&&CLOUD&&typeof ORG!=='undefined'&&ORG)?ORG.id:'';
  try{const ref=await logoEnviarArquivo(orgId,f);DB.conta=DB.conta||{};const antes=DB.conta.logo;DB.conta.logo=ref;save();if(antes&&antes!==ref)logoApagarAntigo(antes);}
  catch(e){if(st)st.textContent='';return toast('Não foi possível salvar a logo: '+((e&&e.message)||e));}
  toast('Logo salva ✓');renderFoot();viewConta();}
function contaLogoRemover(){uxConfirma({titulo:'Remover a logo?',texto:'O menu volta a mostrar as iniciais do restaurante.',sim:'Remover',perigo:true},()=>{
  DB.conta=DB.conta||{};const antes=DB.conta.logo;DB.conta.logo='';save();if(antes)logoApagarAntigo(antes);toast('Logo removida');renderFoot();viewConta();});}
const MARCAS={brasa:{nome:'Brasa',desc:'carvão e fogo',p:'#2B1E18',hi:'#3A2A22',a:'#E08A4C'},laca:{nome:'Laca',desc:'preto e vermelho',p:'#211B1B',hi:'#302828',a:'#D9574C'},grafite:{nome:'Grafite',desc:'preto e latão',p:'#2A2A2D',hi:'#3A3A3D',a:'#C9A54E'},vinho:{nome:'Vinho',desc:'bordô e mel',p:'#561820',hi:'#6A1E27',a:'#D8A845'},rubi:{nome:'Rubi',desc:'vermelho e ouro',p:'#68111A',hi:'#74161E',a:'#D9B45E'},terracota:{nome:'Terracota',desc:'laranja queimado',p:'#6A2F10',hi:'#6E3011',a:'#E39A4E'},rustico:{nome:'Rústico',desc:'café e trigo',p:'#4A2F20',hi:'#5A3B29',a:'#C9A26A'},horta:{nome:'Horta',desc:'verde e palha',p:'#184629',hi:'#1B4C2D',a:'#C8A853'},cobalto:{nome:'Cobalto',desc:'azul e âmbar',p:'#163294',hi:'#1A389E',a:'#E2A840'},mostarda:{nome:'Mostarda',desc:'oliva e amarelo',p:'#3B3410',hi:'#4A4216',a:'#E0C21E'}};
/* aplica as cores do restaurante aberto ('' = azul e dourado da Lidera). Também pinta a barra do navegador no celular. */
function marcaAplica(id){const b=document.body;if(!b)return;const ok=id&&MARCAS[id]?id:'';
  if(ok)b.setAttribute('data-marca',ok);else b.removeAttribute('data-marca');
  const mt=document.querySelector('meta[name="theme-color"]');if(mt)mt.setAttribute('content',ok&&!b.hasAttribute('data-tema')?MARCAS[ok].p:'#1D3573');}
function marcaDe(o){const c=o&&o.dados&&o.dados.conta;return (c&&MARCAS[c.tema])?c.tema:'';}
function marcaGridHTML(atual,onPick){const op=(id,nome,desc,p,hi,a)=>`<button type="button" class="marca-op${atual===id?' on':''}" aria-pressed="${atual===id}" onclick="${onPick.replace('§',id)}"><span class="sw" style="background:linear-gradient(135deg,${hi},${p})"><i style="background:${a}"></i></span><span><b>${nome}</b><small>${desc}</small></span></button>`;
  return `<div class="marca-grid">${op('','Lidera','azul e dourado','#1D3573','#2B4C99','#C2A875')}${Object.entries(MARCAS).map(([k,m])=>op(k,m.nome,m.desc,m.p,m.hi,m.a)).join('')}</div>`;}
/* admin: grava só conta.<campo>, relendo o dados (a lista do admin é parcial) */
async function cadContaSalvar(orgId,campo,valor){const o=ADMIN_ORGS.find(x=>x.id===orgId);if(!o)return;
  await orgDadosAplicar(orgId,d=>{d.conta=Object.assign({},d.conta||{},{[campo]:valor});},{chaves:['conta']});}
async function cadMarcaSet(orgId,id){try{await cadContaSalvar(orgId,'tema',id);}catch(e){return toast('Não foi possível salvar as cores: '+((e&&e.message)||e));}
  toast(id?'Cores '+MARCAS[id].nome+' salvas ✓':'Cores da Lidera salvas ✓');renderAdminMain();}
function contaMarcaSet(id){DB.conta=DB.conta||{};DB.conta.tema=id;save();marcaAplica(id);toast(id?'Cores '+MARCAS[id].nome+' aplicadas':'Cores da Lidera aplicadas');viewConta();}
function marcaContaHtml(){const at=(DB.conta&&MARCAS[DB.conta.tema])?DB.conta.tema:'';const temaOn=document.body.hasAttribute('data-tema');
  return `<div class="card card-pad" style="max-width:740px;margin-bottom:14px"><div class="section-head"><div><div class="ttl">Cores do restaurante</div><div class="desc">Muda o menu, os botões e os destaques para todos da equipe. As cores de alerta (verde, vermelho, âmbar) continuam as mesmas.${temaOn?' Agora vale o visual opcional escolhido abaixo; volte ao padrão para ver estas cores.':''}</div></div></div>${marcaGridHTML(at,"contaMarcaSet('§')")}</div>`;}
function cadSociosLinha(c){return (c.socios||'').split('\n').map(x=>x.trim()).filter(Boolean).join(', ');}
function cadLink(campo,v){v=(v||'').trim();if(!v)return '';
  if(campo==='instagram'){const u=/^https?:/i.test(v)?v:'https://instagram.com/'+v.replace(/^@/,'').replace(/^instagram\.com\//i,'');return u;}
  if(campo==='google')return /^https?:/i.test(v)?v:'https://www.google.com/search?q='+encodeURIComponent(v);
  if(campo==='drive')return /^https?:/i.test(v)?v:'https://'+v;
  if(campo==='email')return 'mailto:'+v;
  if(campo==='whatsapp'){const d=v.replace(/\D/g,'');return d?'https://wa.me/'+(d.length<=11?'55'+d:d):'';}
  return '';}
/* data de ingresso do cliente (cadastro) ou, se vazia, a data em que entrou no Flow */
function cadIngresso(o){const c=cadDe(o);return (c.ingresso||'').slice(0,10)||(o&&o.criado_em?String(o.criado_em).slice(0,10):'');}
function cadDesdeLabel(o,curto){const d=cadIngresso(o);if(!d)return '';const m=Math.max(0,Math.round(gpDias(d,hojeISO())/30.4));return curto?('desde '+d.slice(8,10)+'/'+d.slice(5,7)+'/'+d.slice(2,4)):('cliente desde '+fmtDataBR(d)+(m>=1?' · '+(m>=12?Math.floor(m/12)+' ano'+(m>=24?'s':'')+(m%12?' e '+(m%12)+' m':''):m+' '+(m===1?'mês':'meses')):' · este mês'));}
function cadAtalhosHTML(o){const c=cadDe(o);const b=[];
  if(c.drive)b.push(`<a class="btn btn-ghost btn-sm" href="${esc(cadLink('drive',c.drive))}" target="_blank" rel="noopener" title="Abrir a pasta do cliente no Google Drive">📁 Drive</a>`);
  if(c.ifood)b.push(`<a class="btn btn-ghost btn-sm" href="${IFOOD_PORTAL}" target="_blank" rel="noopener" title="Abrir o Portal do Parceiro iFood">🛵 iFood</a>`);
  if(c.whatsapp)b.push(`<a class="btn btn-ghost btn-sm" href="${esc(cadLink('whatsapp',c.whatsapp))}" target="_blank" rel="noopener" title="${esc(c.whatsapp)}">💬 WhatsApp</a>`);
  if(c.email)b.push(`<a class="btn btn-ghost btn-sm" href="${esc(cadLink('email',c.email))}" title="${esc(c.email)}">✉ E-mail</a>`);
  return b.join('');}
/* Plano de Guerra: data de referência de cada etapa (cerca de 1 mês por etapa, contado da entrada do cliente; Onboarding = 15 dias). Pode ser ajustada por etapa em _projeto.etapasRef */
function mesesSoma(iso,n){if(!iso)return '';const d=new Date(iso+'T12:00:00');const dia=d.getDate();d.setMonth(d.getMonth()+n);if(d.getDate()!==dia)d.setDate(0);return d.toISOString().slice(0,10);}
function projRefBase(o){const p=(o&&o.dados&&o.dados._projeto)||{};return cadIngresso(o)||(p.criadoEm||'').slice(0,10)||hojeISO();}
function projRefEtapa(o,fase,fases){const p=(o&&o.dados&&o.dados._projeto)||{};const ov=p.etapasRef&&p.etapasRef[fase];if(ov)return ov;
  const base=projRefBase(o);if(fase==='Onboarding')return diasSoma(base,15);const lista=(fases||[]).filter(f=>f!=='Onboarding');const k=lista.indexOf(fase);return k<0?'':mesesSoma(base,k+1);}
function projRefTag(ref,pend,h){if(!ref)return '';h=h||hojeISO();const passou=pend&&ref<h;const perto=pend&&!passou&&ref<=diasSoma(h,7);return `<span class="tag ${passou?'tag-red':perto?'tag-amber':'tag-gray'}" title="Data de referência para concluir a etapa (cerca de 1 mês por etapa a partir da entrada do cliente)">ref. ${fmtDataBR(ref).slice(0,5)}${passou?' · '+gpHa(ref):''}</span>`;}
function projRefSet(fase,v){const o=projCur();if(!o)return;const p=projEnsure(o);p.etapasRef=p.etapasRef||{};if(v)p.etapasRef[fase]=v;else delete p.etapasRef[fase];projSaveOrg(o);renderAdminMain();}
let cadSub='rel';   // Cadastro do cliente: relacionamento (só a Lidera vê) ou dados do negócio (os mesmos do app, #104)
function cadSubHTML(o){if(ehGrupo(o))return '';const b=(v,l)=>`<button class="${cadSub===v?'on':''}" onclick="cadSub='${v}';renderAdminMain()">${l}</button>`;
  return `<div class="pill-filter" style="margin:0 0 12px">${b('rel','Relacionamento')}${b('negocio','Dados do negócio')}</div>`;}
function cadastroHTML(o){const c=cadDe(o);
  if(cadSub==='negocio'&&!ehGrupo(o))return cadSubHTML(o)+dnAdminHTML(o);
  return `${cadSubHTML(o)}<div class="card card-pad" style="max-width:760px">
    <div class="section-head" style="margin-bottom:6px"><div><div class="ttl">Cadastro do cliente</div><div class="desc">Informações de relacionamento. Só a Lidera vê; o cliente não enxerga no app.</div></div><span id="cad_status" style="font-size:12px;color:var(--soft)"></span></div>
    <div class="field"><label>Nome do restaurante <span class="hint">como aparece para a Lidera e no app do cliente (aceita acento)</span></label><input class="input" id="cad_nome" value="${esc(orgNomeExib(o))}" placeholder="Ex.: Restaurante Lidera" oninput="cadNomeSet('${o.id}',this.value)" onchange="renderAdminList()"></div>
    ${logoCampoHTML(orgNomeExib(o),orgLogo(o),`cadLogoArquivo('${o.id}',this)`,`cadLogoRemover('${o.id}')`,'cad_logo_st')}
    <div class="field"><label>Cores do app <span class="hint">menu, botões e destaques do cliente; a Lidera continua azul e dourado no painel</span></label>${marcaGridHTML(marcaDe(o),`cadMarcaSet('${o.id}','§')`)}</div>
    <datalist id="cad_seg_opts">${CAD_SEGMENTOS.map(x=>`<option value="${esc(x)}"></option>`).join('')}</datalist>
    ${CAD_CAMPOS.map(([k,l,ph,tipo])=>{const link=cadLink(k,c[k]);
      return `<div class="field"><label>${l}${link?` <a href="${esc(link)}" target="_blank" rel="noopener" style="font-weight:600;color:var(--gold);margin-left:6px;font-size:11.5px">abrir ↗</a>`:''}</label>
        ${tipo==='textarea'?`<textarea class="input" rows="${k==='socios'?3:3}" placeholder="${esc(ph)}" oninput="cadSet('${o.id}','${k}',this.value)">${esc(c[k]||'')}</textarea>`
        :`<input class="input" ${k==='segmento'?'list="cad_seg_opts"':''} ${tipo==='date'?'type="date"':k==='email'?'type="email"':k==='drive'?'type="url"':''} value="${esc(c[k]||(k==='ingresso'?(o.criado_em||'').slice(0,10):''))}" placeholder="${esc(ph)}" oninput="cadSet('${o.id}','${k}',this.value)" onchange="renderAdminList();if('${k}'==='ingresso'||'${k}'==='drive'||'${k}'==='email'||'${k}'==='whatsapp')renderAdminMain()">`}</div>${k==='drive'?cadIfoodHTML(o):''}`;}).join('')}
    <div style="font-size:11.5px;color:var(--soft);margin-top:4px">Salva sozinho ao digitar. O segmento aparece na lista de clientes e serve para buscar (ex.: digite "pizzaria" na busca).</div>
  </div>
  ${cadCliHTML(o)}
  <div class="card card-pad" style="max-width:760px;margin-top:14px;border-left:4px solid var(--red)">
    <div class="ttl" style="margin-bottom:2px">Zona de risco · zerar movimentações de estoque</div>
    <div class="desc" style="margin-bottom:10px">Para depois de um período de teste da equipe. Apaga contagens, requisições, retornos, transferências, baixas por venda, produções, ajustes e os saldos gerados por eles até a data de corte. <b>Não apaga</b> produtos, fichas, preparados, categorias e vínculos com estoques, estoques cadastrados, mínimo e crítico, usuários, fornecedores, notas e financeiro.</div>
    <button class="btn btn-ghost" style="color:var(--red);border-color:var(--red)" onclick="adminZerarEstoqueModal('${o.id}')">Zerar movimentações…</button>
  </div>`;}
const ZERAR_LISTAS=[['estoqueMov','movimentação(ões) do livro','data'],['contagens','contagem(ns)','data'],['requisicoes','requisição(ões)','data'],['retornos','retorno(s) ao principal','data'],['transferencias','transferência(s)','data'],['vendasBaixa','baixa(s) por venda','data'],['producoes','produção(ões)','data'],['vendasPendentes','dia(s) de vendas do PDV pendentes','data']];
function adminZerarResumo(d,corte){const out=[];ZERAR_LISTAS.forEach(([k,rot,campo])=>{const arr=Array.isArray(d[k])?d[k]:[];const n=arr.filter(x=>x&&((x[campo]||'').slice(0,10)<=corte)).length;if(n)out.push({k,rot,n});});return out;}
function adminZerarEstoqueModal(orgId,corte){const o=ADMIN_ORGS.find(x=>x.id===orgId);if(!o)return;corte=corte||hojeISO();const d=o.dados||{};const res=adminZerarResumo(d,corte);const tot=res.reduce((s,x)=>s+x.n,0);
  modal(`<div class="modal-head"><h3>Zerar movimentações · ${esc(o.nome||'')}</h3><button class="x" onclick="closeModal()">${icoX}</button></div>
  <div class="modal-body">
    <div class="field"><label>Data de corte <span class="hint">apaga tudo até esta data, inclusive</span></label><input type="date" class="input" style="max-width:180px" value="${corte}" onchange="adminZerarEstoqueModal('${orgId}',this.value)"></div>
    <div class="alert alert-amber" style="margin-bottom:10px">${icoWarn}<div><b>Vai apagar ${tot} registro(s)</b> até ${fmtDataBR(corte)}:${res.length?'<ul style="margin:4px 0 0 16px;padding:0">'+res.map(x=>`<li>${x.n} ${x.rot}</li>`).join('')+'</ul>':' nada encontrado nesse período.'}<div style="margin-top:6px">Depois disso os saldos de todos os estoques são recalculados só com o que ficou (normalmente zero). Notas lançadas continuam no financeiro, mas a entrada delas no estoque até a data de corte é apagada junto.</div></div></div>
    <div class="gp-mini">Mantém: produtos, fichas, preparados, categorias e vínculos com setores, estoques, mínimo e crítico, equipe, fornecedores, lançamentos financeiros. Não tem desfazer.</div>
  </div><div class="modal-foot"><button class="btn btn-ghost" onclick="closeModal()">Cancelar</button><button class="btn btn-primary" style="background:var(--red);border-color:var(--red)" ${tot?'':'disabled'} onclick="adminZerarEstoqueExec('${orgId}','${corte}')">Zerar ${tot} registro(s)…</button></div>`);}
async function adminZerarEstoqueExec(orgId,corte){const o=ADMIN_ORGS.find(x=>x.id===orgId);if(!o)return;const d=o.dados||{};const res=adminZerarResumo(d,corte);const tot=res.reduce((s,x)=>s+x.n,0);if(!tot)return;
  if(!confirm('1/2 · Apagar '+tot+' registro(s) de estoque de '+(o.nome||'')+' até '+fmtDataBR(corte)+'? Não tem desfazer.'))return;
  const dig=prompt('2/2 · Para confirmar, digite o nome do cliente exatamente como aparece: '+(o.nome||''));if((dig||'').trim().toLowerCase()!==(o.nome||'').trim().toLowerCase())return toast('Nome não confere. Nada foi apagado.');
  withDB(d,()=>{ZERAR_LISTAS.forEach(([k,rot,campo])=>{if(Array.isArray(d[k]))d[k]=d[k].filter(x=>!(x&&((x[campo]||'').slice(0,10)<=corte)));});
    Object.values(d.insumos||{}).forEach(i=>{i.estoquePor={};i.estoqueAtual=0;delete i.critAvisado;});
    (d.estoqueMov||[]).forEach(m=>{const i=(d.insumos||{})[m.insumoId];if(i)estAplicaSaldo(i,m.arm||EST_ARM_PRINCIPAL,+m.q||0);});
    Object.values(d.insumos||{}).forEach(i=>{Object.keys(i.estoquePor||{}).forEach(a=>{if(!i.estoquePor[a]&&a!==EST_ARM_PRINCIPAL)delete i.estoquePor[a];});});});
  closeModal();const ok=await adminSaveKeys(o,ZERAR_LISTAS.map(x=>x[0]).concat(['insumos']));toast(ok?'Movimentações zeradas até '+fmtDataBR(corte)+' · '+tot+' registro(s) apagado(s)':'Erro ao salvar. Confira a conexão e tente de novo.',6000);renderAdminMain();}
let _cadSaveT=null;
/* Nome do restaurante pelo admin: grava só dados.conta.restaurante (o mesmo campo que o dono edita em Perfil),
   relendo o dados atual antes; a coluna organizacoes.nome, usada por outros apps, não muda. */
let _cadNomeT=null;
function cadNomeSet(orgId,valor){const o=ADMIN_ORGS.find(x=>x.id===orgId);if(!o)return;const v=(valor||'').trim();if(!v)return;
  o.dados=o.dados||{};o.dados.conta=Object.assign({},o.dados.conta||{},{restaurante:v});
  const st=$('#cad_status');if(st){st.textContent='Salvando…';st.style.color='var(--amber)';}
  clearTimeout(_cadNomeT);_cadNomeT=setTimeout(()=>cadNomeSave(o,v),700);}
async function cadNomeSave(o,v){const st=$('#cad_status');
  try{await orgDadosAplicar(o.id,d=>{d.conta=Object.assign({},d.conta||{},{restaurante:v});},{chaves:['conta']});
    if(st){st.textContent='Salvo ✓';st.style.color='var(--green)';}}
  catch(e){if(st){st.textContent='Erro ao salvar';st.style.color='var(--red)';}toast('Erro ao salvar o nome');}}
/* ---- Dados do cliente (no app), pelo admin (#92): os campos de dados.conta que o dono edita em Configurações → Conta.
   Mesmo padrão do Dados do negócio: lê o dados inteiro ao abrir, guarda um rascunho, e o Salvar relê o dados e grava só os campos
   que mudaram (orgDadosAplicar), sem desfazer o que o cliente salvou enquanto isso. O e-mail da conta é à parte (administrador). ---- */
const CAD_CLI_CAMPOS=[['nome','Nome completo','Nome de quem é o dono','text'],['telefone','Telefone','(11) 99999-9999','tel'],['cpf','CPF','000.000.000-00','text'],['nascimento','Data de nascimento','','date'],['cnpj','CNPJ do restaurante','00.000.000/0000-00','text'],['tipoNegocio','Tipo de negócio','','sel']];
const CAD_TIPOS_NEGOCIO=['Buffet / por quilo','À la carte','Fast-food','Hamburgueria','Pizzaria','Cafeteria / Padaria','Bar / Petiscaria','Outro'];
let CADCLI=null;
async function cadAcessosOrg(orgId){if(!sb)return [];const r=await sb.from('perfis').select('id,nome,email').eq('org_id',orgId);if(r.error)throw r.error;return r.data||[];}
function cadCliBase(conta){const b={};CAD_CLI_CAMPOS.forEach(([k])=>{b[k]=conta&&conta[k]!=null?String(conta[k]):'';});return b;}
function cadCliSujo(){return !!(CADCLI&&CADCLI.base&&CAD_CLI_CAMPOS.some(([k])=>CADCLI.base[k]!==CADCLI.rasc[k]));}
function cadCliHTML(o){
  if(!CADCLI||CADCLI.orgId!==o.id){const id=o.id;CADCLI={orgId:id,carregando:true,salvando:false,email:''};
    Promise.resolve().then(()=>dnAdminLer(id)).then(d=>{if(CADCLI&&CADCLI.orgId===id){const c=(d&&d.conta)||{};CADCLI.carregando=false;CADCLI.base=cadCliBase(c);CADCLI.rasc=Object.assign({},CADCLI.base);CADCLI.email=(c.email||'').trim();cadCliRender();}})
      .catch(e=>{if(CADCLI&&CADCLI.orgId===id){CADCLI.carregando=false;CADCLI.erro=(e&&e.message)||String(e);cadCliRender();}});}
  return `<div id="cadcli" style="max-width:760px;margin-top:14px">${cadCliInner()}</div>`;}
function cadCliRender(){const el=document.getElementById('cadcli');if(el)el.innerHTML=cadCliInner();}
function cadCliInner(){const c=CADCLI;if(!c)return '';
  if(c.carregando)return `<div class="card card-pad"><div class="desc">Carregando os dados do cliente…</div></div>`;
  if(c.erro)return `<div class="card card-pad"><div class="alert alert-red">${icoWarn}<div>Não foi possível carregar os dados do cliente: ${esc(c.erro)}</div></div><button class="btn btn-ghost btn-sm" style="margin-top:10px" onclick="CADCLI=null;renderAdminMain()">Tentar de novo</button></div>`;
  const suj=cadCliSujo();
  const campo=([k,l,ph,t])=>t==='sel'
    ?`<div class="field"><label>${l}</label><select class="input" data-cadcli="${k}" onchange="cadCliPut('${k}',this.value)"><option value="">— selecione —</option>${(CAD_TIPOS_NEGOCIO.includes(c.rasc[k])||!c.rasc[k]?CAD_TIPOS_NEGOCIO:CAD_TIPOS_NEGOCIO.concat([c.rasc[k]])).map(x=>`<option ${x===c.rasc[k]?'selected':''}>${esc(x)}</option>`).join('')}</select></div>`
    :`<div class="field"><label>${l}</label><input class="input" data-cadcli="${k}" type="${t==='date'?'date':t==='tel'?'tel':'text'}" value="${esc(c.rasc[k])}" placeholder="${esc(ph)}" oninput="cadCliPut('${k}',this.value)"></div>`;
  return `<div class="card card-pad" id="cadcli_dados">
      <div class="section-head" style="margin-bottom:10px"><div><div class="ttl">Dados do cliente (no app)</div><div class="desc">O que o dono preenche em Configurações → Conta. Você edita pelo cliente, sem entrar na conta dele. Salvar grava só o que você mudou, sem desfazer o que ele salvou no meio.</div></div></div>
      <div class="grid-2">${CAD_CLI_CAMPOS.map(campo).join('')}</div>
      <div class="dn-foot"><span class="dn-st" data-cadcli-st>${c.salvando?'Salvando…':suj?'Alterações não salvas':''}</span><button type="button" class="btn btn-primary btn-sm" data-cadcli-salvar onclick="cadCliSalvar()" ${suj&&!c.salvando?'':'disabled'}>Salvar</button></div>
    </div>
    <div class="card card-pad" id="cadcli_adm" style="margin-top:14px">
      <div class="section-head" style="margin-bottom:10px"><div><div class="ttl">Administrador da conta</div><div class="desc">O e-mail abaixo é quem entra com acesso total neste restaurante. Trocar passa o acesso total para outro e-mail: o sistema mostra quem perde e quem ganha antes de gravar. Só aceita um e-mail que já tenha login neste restaurante ou esteja na Equipe dele.</div></div></div>
      <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:flex-end"><div class="field" style="margin:0;flex:1 1 260px"><label for="cadcli_email">E-mail do administrador</label><input class="input" id="cadcli_email" type="email" value="${esc(c.email)}" placeholder="dono@email.com"></div>
      <button type="button" class="btn btn-ghost" id="cadcli_trocar" onclick="cadAdminTrocar()">Trocar administrador…</button></div>
    </div>`;}
function cadCliPut(k,v){if(!CADCLI||!CADCLI.rasc)return;CADCLI.rasc[k]=v;const suj=cadCliSujo();
  const st=document.querySelector('[data-cadcli-st]'),bt=document.querySelector('[data-cadcli-salvar]');if(st)st.textContent=suj?'Alterações não salvas':'';if(bt)bt.disabled=!suj||!!CADCLI.salvando;}
async function cadCliSalvar(){const c=CADCLI;if(!c||!c.base||c.salvando||!cadCliSujo())return;
  const base=Object.assign({},c.base),rasc=Object.assign({},c.rasc);const mudar=CAD_CLI_CAMPOS.map(x=>x[0]).filter(k=>base[k]!==rasc[k]);
  c.salvando=true;cadCliRender();
  try{const d=await orgDadosAplicar(c.orgId,d=>{d.conta=Object.assign({},d.conta||{});mudar.forEach(k=>{d.conta[k]=rasc[k];});},{chaves:['conta']});
    if(CADCLI!==c)return;c.salvando=false;
    // o que mudou no rascunho durante a gravação continua como "não salvo"
    const depois=Object.assign({},c.rasc);c.base=cadCliBase(d.conta);const nova=Object.assign({},c.base);
    CAD_CLI_CAMPOS.forEach(([k])=>{if(depois[k]!==rasc[k])nova[k]=depois[k];});c.rasc=nova;c.email=((d.conta||{}).email||'').trim();
    DN=null;   // o Dados do negócio do cliente relê o que valia ao abrir
    cadCliRender();try{renderAdminList();}catch(e){}toast('Dados do cliente: salvo no cliente');}
  catch(e){if(CADCLI===c){c.salvando=false;cadCliRender();}toast('Não foi possível salvar: '+((e&&e.message)||e));}}
/* trocar o administrador (conta.email): confirma mostrando quem perde e quem ganha o acesso total */
async function cadAdminTrocar(){const c=CADCLI;if(!c||c.salvando)return;const inp=document.getElementById('cadcli_email');const novo=((inp&&inp.value)||'').trim().toLowerCase();
  if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(novo))return toast('Digite um e-mail válido para o administrador');
  const id=c.orgId;let d,perfis;
  try{d=await dnAdminLer(id);perfis=await cadAcessosOrg(id);}catch(e){return toast('Não foi possível conferir os acessos: '+((e&&e.message)||e));}
  if(CADCLI!==c)return;
  const atual=(((d||{}).conta||{}).email||'').trim().toLowerCase();
  if(novo===atual)return toast('Este e-mail já é o administrador da conta');
  const eq=Array.isArray(d.equipe)?d.equipe:[];const emEq=x=>eq.find(m=>m&&(m.email||'').trim().toLowerCase()===x)||null;const emPf=x=>(perfis||[]).find(p=>(p.email||'').trim().toLowerCase()===x)||null;
  if(!emEq(novo)&&!emPf(novo))return toast('Esse e-mail não tem login neste restaurante nem está na Equipe. Cadastre a pessoa na Equipe do cliente ou crie o acesso antes.',6000);
  const nome=x=>{const m=emEq(x)||null,p=emPf(x)||null;return (m&&m.nome)||(p&&p.nome)||'';};
  const quem=(x)=>`<b>${esc(x)}</b>${nome(x)?' · '+esc(nome(x)):''}`;
  const perde=atual?`${quem(atual)}${emEq(atual)?'. Continua na Equipe, só com as permissões que já tem lá.':'. Como não está na Equipe, deixa de ter acesso ao restaurante.'}`:'Ninguém: esta conta ainda não tinha administrador gravado.';
  modal(`<div class="modal-head"><h3>Trocar o administrador da conta?</h3><button class="x" onclick="closeModal()">${icoX}</button></div>
    <div class="modal-body"><div class="alert alert-amber" style="margin-bottom:12px">${icoWarn}<div>O administrador tem acesso total a todos os módulos do restaurante.</div></div>
      <div class="field"><label>Perde o acesso total</label><div>${perde}</div></div>
      <div class="field"><label>Ganha o acesso total</label><div>${quem(novo)}</div></div></div>
    <div class="modal-foot"><button class="btn btn-ghost" onclick="closeModal()">Cancelar</button><button class="btn btn-primary" id="cadcli_conf" onclick="cadAdminGravar(${esc(JSON.stringify(JSON.stringify([id,novo,atual])))})">Trocar administrador</button></div>`);}
async function cadAdminGravar(arg){let id,novo,atual;try{[id,novo,atual]=JSON.parse(arg);}catch(e){return;}
  try{const d=await orgDadosAplicar(id,d=>{const agora=((d.conta||{}).email||'').trim().toLowerCase();
      if(agora!==atual)throw new Error('o administrador mudou enquanto você confirmava; abra a troca de novo');
      d.conta=Object.assign({},d.conta||{},{email:novo});},{chaves:['conta']});
    closeModal();if(CADCLI&&CADCLI.orgId===id){CADCLI.email=((d.conta||{}).email||'').trim();}DN=null;cadCliRender();toast('Administrador da conta trocado');}
  catch(e){closeModal();toast('Não foi possível trocar o administrador: '+((e&&e.message)||e),6000);}}
function cadSet(orgId,campo,valor){const o=ADMIN_ORGS.find(x=>x.id===orgId);if(!o)return;o.dados=o.dados||{};o.dados._cadastro=o.dados._cadastro||{};o.dados._cadastro[campo]=valor;
  const st=$('#cad_status');if(st){st.textContent='Salvando…';st.style.color='var(--amber)';}
  clearTimeout(_cadSaveT);_cadSaveT=setTimeout(()=>cadSaveOrg(o),700);}
async function cadSaveOrg(o){if(!o)return;const st=$('#cad_status');
  const cad=o.dados._cadastro||{};
  try{await orgDadosAplicar(o.id,d=>{d._cadastro=cad;},{chaves:['_cadastro']});
    if(st){st.textContent='Salvo ✓';st.style.color='var(--green)';}}
  catch(e){if(st){st.textContent='Erro ao salvar';st.style.color='var(--red)';}toast('Erro ao salvar o cadastro');}}
function dadosHTML(o,k,nm,arq){return `${adminSaudeHTML(o)}<div id="ia_uso_box" data-org="${o.id}"></div><div class="card card-pad">
  <div class="kpi-grid" style="margin:0 0 14px">
   <div class="kpi"><div class="k-lbl">Faturamento</div><div class="k-val" style="font-size:20px">${fmtBRL(k.fat)}</div></div>
   <div class="kpi"><div class="k-lbl">CMV</div><div class="k-val" style="font-size:20px">${k.real!=null?fmtPct(k.real):fmtPct(k.cmv)}</div></div>
   <div class="kpi"><div class="k-lbl">Lucro</div><div class="k-val" style="font-size:20px;color:${k.lucro>=0?'var(--green)':'var(--red)'}">${fmtBRL(k.lucro)}</div></div>
   <div class="kpi"><div class="k-lbl">Fichas / Produtos</div><div class="k-val" style="font-size:20px">${k.nf} / ${k.ni}</div></div>
  </div>
  <div style="display:flex;gap:8px;flex-wrap:wrap">
   ${orgDonoId(o)&&!grupoDe(o)?`<button class="btn btn-ghost btn-sm" title="Cria o cliente-grupo: reuniões, plano de guerra e demandas passam a ficar no dono, e as unidades entram dentro dele" onclick="grupoCriarModal('${orgDonoId(o)}')">👥 Agrupar unidades do dono</button>`:''}
   <button class="btn btn-ghost btn-sm" onclick="donoModal('${o.id}')">👥 Dono / Unidades</button>
   <button class="btn btn-ghost btn-sm" onclick="apiModal('${o.id}')">🔌 API</button>
   ${arq?`<button class="btn btn-primary btn-sm" onclick="arquivarCliente('${o.id}',false)">↩ Restaurar</button>
     <button class="btn btn-ghost btn-sm" style="color:var(--red);border-color:var(--red)" onclick="excluirCliente('${o.id}','${nm}')">${icoTrash} Excluir</button>`
     :`<button class="btn btn-ghost btn-sm" onclick="arquivarCliente('${o.id}',true)">Arquivar</button>`}
  </div></div>`;}
