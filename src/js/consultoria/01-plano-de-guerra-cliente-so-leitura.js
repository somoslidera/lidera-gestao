/* ===================== PLANO DE GUERRA (cliente · só leitura) =====================
   Espelha o Controle de Projeto que a Lidera edita no painel admin (dados._projeto).
   O cliente acompanha, mas não edita: quem manda no plano é o consultor — assim o
   salvamento do cliente nunca briga com o do painel. A etapa "Onboarding" é interna
   (contrato, cobrança, drive) e fica escondida daqui, igual já não conta no %.       */
function ringSVG(pct){const r=34,c=2*Math.PI*r,off=c*(1-clamp(pct,0,100)/100);
  return `<svg width="92" height="92" viewBox="0 0 92 92"><circle cx="46" cy="46" r="34" fill="none" stroke="var(--line)" stroke-width="9"/><circle cx="46" cy="46" r="34" fill="none" stroke="var(--green)" stroke-width="9" stroke-linecap="round" stroke-dasharray="${c}" stroke-dashoffset="${off}" transform="rotate(-90 46 46)"/></svg>`;}
function pgTarefas(){const p=DB._projeto;const arr=(p&&Array.isArray(p.tarefas))?p.tarefas:[];
  return arr.filter(t=>t&&t.fase!=='Onboarding'&&projFaseNoModelo(p,t.fase));}
function pgProj(){return (DB._projeto&&Array.isArray(DB._projeto.tarefas))?DB._projeto:{tarefas:[]};}
function pgFases(ts){const fases=[];ts.forEach(t=>{const nome=t.fase||'Outras';let f=fases.find(x=>x.nome===nome);
  if(!f){f={nome,itens:[]};fases.push(f);}f.itens.push(t);});return fases;}
function pgRefEtapa(fase,fases){const o={dados:DB,criado_em:(typeof ORG!=='undefined'&&ORG&&ORG.criado_em)||''};return projRefEtapa(o,fase,fases);}
const PG_COLS='22px minmax(160px,1fr) 150px 104px';   // status · tarefa · responsável · prazo
function pgCabecalho(){return `<div style="display:grid;grid-template-columns:${PG_COLS};gap:10px;padding:0 0 6px;font-size:10.5px;text-transform:uppercase;letter-spacing:.4px;color:var(--soft);font-weight:700;border-bottom:1px solid var(--line)">
    <span></span><span>Tarefa</span><span>Responsável</span><span style="text-align:right">Prazo</span></div>`;}
function pgResp(t){return t.resp?esc(t.resp):'<span style="color:var(--soft)">a definir</span>';}
function pgCheck(t){const P=pgProj();const idx=(P.tarefas||[]).indexOf(t);const pode=idx>=0&&pgPodeMarcar()&&(t.feito||pgFaseAbertaCliente(P,t.fase));
  return `<button type="button" class="pg-chk${t.feito?' on':''}" ${pode?`onclick="pgToggle(${idx})" title="${t.feito?'Clique para reabrir':'Clique para marcar como concluída'}"`:'disabled'}>${t.feito?'✓':'○'}</button>`;}
function pgLinha(t,hoje){const atrasada=!t.feito&&t.prazo&&t.prazo<hoje;
  return `<div style="display:grid;grid-template-columns:${PG_COLS};gap:10px;align-items:center;padding:9px 0;border-bottom:1px solid var(--line)">
    ${pgCheck(t)}
    <div style="min-width:0;font-size:13.5px;${t.feito?'color:var(--soft);text-decoration:line-through':'font-weight:500'}">${esc(t.titulo||'')}${t.tema?' '+projTemaTag(t.tema):''}</div>
    <div style="min-width:0;font-size:12px;color:var(--muted);overflow:hidden;text-overflow:ellipsis;white-space:nowrap" title="${t.resp?esc(t.resp):'Responsável a definir'}">${pgResp(t)}</div>
    <div style="font-size:11.5px;text-align:right;white-space:nowrap;${atrasada?'color:var(--red);font-weight:600':'color:var(--soft)'}">${t.prazo?(atrasada?'⚠ ':'')+fmtDataBR(t.prazo):'—'}</div>
  </div>`;}
function viewMapa(){
  const ts=pgTarefas(), hoje=hojeISO();
  if(!ts.length){$('#view').innerHTML=`<div class="card card-pad" style="max-width:760px">
    <div class="ttl" style="font-size:18px">Plano de Guerra</div>
    <div class="desc" style="margin-top:6px">Seu plano ainda está sendo montado pela Lidera. Assim que as etapas forem definidas com o seu consultor, elas aparecem aqui com prazos, responsáveis e o seu percentual de avanço.</div>
  </div>`;return;}
  const feitas=ts.filter(t=>t.feito).length, pct=Math.round(feitas/ts.length*100);
  const atrasadas=ts.filter(t=>!t.feito&&t.prazo&&t.prazo<hoje).length;
  // próximas etapas: pendentes, com prazo primeiro (mais perto na frente), depois a ordem do plano
  const pendAb=ts.filter(t=>!t.feito&&pgFaseAbertaCliente(pgProj(),t.fase));const pend=pendAb.length?pendAb:ts.filter(t=>!t.feito);
  const proximas=[...pend].sort((a,b)=>{const pa=a.prazo||'9999-99-99',pb=b.prazo||'9999-99-99';
    return pa!==pb?pa.localeCompare(pb):ts.indexOf(a)-ts.indexOf(b);}).slice(0,5);
  const fases=pgFases(ts);
  $('#view').innerHTML=`<div style="max-width:860px">
    <div class="card card-pad" style="margin-bottom:16px">
      <div style="display:flex;align-items:center;gap:18px;flex-wrap:wrap">
        <div style="position:relative;flex-shrink:0">${ringSVG(pct)}<div style="position:absolute;inset:0;display:flex;align-items:center;justify-content:center;font-weight:700;font-family:var(--font-num);font-variant-numeric:tabular-nums;font-size:19px">${pct}%</div></div>
        <div style="flex:1;min-width:200px">
          <div class="ttl" style="font-size:18px">Plano de Guerra</div>
          <div class="desc">${feitas} de ${ts.length} tarefas concluídas${atrasadas?` · <span style="color:var(--red);font-weight:600">${atrasadas} atrasada(s)</span>`:''}</div>
          <div style="margin-top:10px;height:10px;border-radius:6px;background:var(--line);overflow:hidden"><div style="height:10px;width:${pct}%;background:${pct>=100?'var(--green)':'var(--gold)'};transition:width .3s"></div></div>
        </div>
      </div>
    </div>
    ${proximas.length?`<div class="card card-pad" style="margin-bottom:16px;border-color:var(--gold)">
      <div class="ttl" style="font-size:15px">Próximas etapas</div>
      <div class="desc" style="margin-bottom:6px">O que vem agora no seu plano</div>
      <div class="scroll-x"><div style="min-width:470px">${pgCabecalho()}
      ${proximas.map(t=>`<div style="display:grid;grid-template-columns:${PG_COLS};gap:10px;align-items:center;padding:9px 0;border-bottom:1px solid var(--line)">
        ${pgCheck(t)}
        <div style="min-width:0">
          <div style="font-size:13.5px;font-weight:500">${esc(t.titulo||'')}</div>
          <div style="font-size:11px;color:var(--soft);margin-top:1px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${esc(t.fase||'')}</div>
        </div>
        <div style="min-width:0;font-size:12px;color:var(--muted);overflow:hidden;text-overflow:ellipsis;white-space:nowrap" title="${t.resp?esc(t.resp):'Responsável a definir'}">${pgResp(t)}</div>
        <div style="font-size:11.5px;text-align:right;white-space:nowrap;${t.prazo&&t.prazo<hoje?'color:var(--red);font-weight:600':'color:var(--soft)'}">${t.prazo?((t.prazo<hoje?'⚠ ':'')+fmtDataBR(t.prazo)):'—'}</div>
      </div>`).join('')}</div></div>
    </div>`:`<div class="card card-pad" style="margin-bottom:16px;border-color:var(--green)">
      <div style="font-size:13.5px">🎉 Todas as tarefas do plano estão concluídas. Fale com seu consultor sobre os próximos passos.</div></div>`}
    ${(function(){const P=pgProj();const atual=pgEtapaCliente(P);const ia=fases.findIndex(f=>f.nome===atual);
      const anteriores=ia>0?fases.slice(0,ia).filter(f=>f.itens.every(t=>t.feito)):[];const abertas=fases.filter((f,i)=>ia<0?pgFaseAbertaCliente(P,f.nome):(i===ia||(i<ia&&f.itens.some(t=>!t.feito))));const depois=ia>=0?fases.length-ia-1:fases.filter(f=>!pgFaseAbertaCliente(P,f.nome)).length;
      const card=f=>{const d=f.itens.filter(x=>x.feito).length,p2=Math.round(d/f.itens.length*100);
        return `<div class="card card-pad" style="margin-bottom:12px">
        <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;margin-bottom:4px">
          <div style="font-family:'Inter',system-ui,sans-serif;font-size:16px;font-weight:600">${esc(f.nome)} <span class="tag ${f.nome===atual?'tag-gold':'tag-amber'}" style="font-family:inherit;font-size:10.5px;vertical-align:middle">${f.nome===atual?'etapa atual':'pendências'}</span></div>
          <div style="font-size:12px;color:var(--soft);display:flex;gap:8px;align-items:center">${(function(){const r=pgRefEtapa(f.nome,fases.map(x=>x.nome));return r?projRefTag(r,d<f.itens.length,hoje):'';})()}<span>${d}/${f.itens.length} · ${p2}%</span></div>
        </div>
        <div style="height:6px;border-radius:4px;background:var(--line);overflow:hidden;margin-bottom:6px"><div style="height:6px;width:${p2}%;background:${p2>=100?'var(--green)':'var(--gold)'}"></div></div>
        <div class="scroll-x"><div style="min-width:470px">${pgCabecalho()}${f.itens.map(t=>pgLinha(t,hoje)).join('')}</div></div>
      </div>`;};
      const resumo=anteriores.length?`<div class="card card-pad" style="margin-bottom:12px;background:var(--bg)">
        <div style="font-size:12px;font-weight:700;text-transform:uppercase;letter-spacing:.4px;color:var(--soft);margin-bottom:6px">Etapas anteriores</div>
        ${anteriores.map(f=>`<div style="display:flex;justify-content:space-between;gap:10px;padding:6px 0;border-bottom:1px solid var(--line);font-size:13px"><span style="color:var(--muted)">✓ ${esc(f.nome)}</span><span style="font-size:12px;color:var(--green);white-space:nowrap">${f.itens.length}/${f.itens.length} · concluída</span></div>`).join('')}
      </div>`:'';
      const aviso=depois>0?`<div class="card card-pad" style="margin-bottom:12px;background:var(--bg);color:var(--muted);font-size:13px">🔒 ${depois===1?'A próxima etapa é liberada':'As próximas '+depois+' etapas são liberadas'} pela Lidera quando a etapa atual for concluída.</div>`:'';
      return resumo+abertas.map(card).join('')+aviso;})()}
    <div style="font-size:11.5px;color:var(--soft);margin-top:6px">${pgPodeMarcar()?'Toque no círculo de uma tarefa para marcar como concluída. ':''}Este plano é conduzido pela Lidera junto com você. Para incluir ou mudar alguma etapa, fale com seu consultor.</div>
  </div>`;
}

/* ===================== FORMAÇÃO EM GESTÃO (cliente · estilo Netflix) ===================== */
let FORMACAO=null;
function ytId(u){if(!u)return'';u=(''+u).trim();if(/^[\w-]{11}$/.test(u))return u;const m=u.match(/(?:youtu\.be\/|[?&]v=|\/embed\/|\/shorts\/|\/live\/)([\w-]{11})/);return m?m[1]:'';}
async function loadFormacao(force){
  if(FORMACAO&&!force)return {data:FORMACAO};
  if(typeof sb==='undefined'||!sb)return {error:'sem-conexao'};
  try{const r=await sb.from('formacao').select('dados').eq('id',1).single();
    if(r.error)return {error:r.error};
    FORMACAO=(r.data&&r.data.dados&&Array.isArray(r.data.dados.modulos))?r.data.dados:{modulos:[]};
    return {data:FORMACAO};
  }catch(e){return {error:e};}
}
async function viewFormacao(){
  $('#view').innerHTML=`<div style="color:var(--muted)">Carregando formação…</div>`;
  const r=await loadFormacao();
  renderFormacaoView((r&&r.data)||{modulos:[]});
}
function renderFormacaoView(cat){
  const mods=(cat.modulos||[]).map((m,mi)=>({m,mi})).filter(o=>o.m&&(o.m.videos||[]).some(v=>v&&ytId(v.yt)));
  let html=`<style>
    .fz-row{display:flex;gap:14px;overflow-x:auto;padding:6px 2px 16px;scroll-snap-type:x proximity}
    .fz-row::-webkit-scrollbar{height:8px}.fz-row::-webkit-scrollbar-thumb{background:var(--line);border-radius:4px}
    .fz-card{flex:0 0 262px;width:262px;scroll-snap-align:start;cursor:pointer;border-radius:12px;overflow:hidden;background:#0c1322;box-shadow:0 2px 10px rgba(0,0,0,.12);transition:transform .18s,box-shadow .18s}
    .fz-card:hover{transform:translateY(-4px) scale(1.02);box-shadow:0 12px 26px rgba(0,0,0,.28)}
    .fz-thumb{position:relative;width:100%;padding-top:56.25%;background:#0c1322 center/cover no-repeat}
    .fz-ov{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;background:linear-gradient(180deg,rgba(0,0,0,.02),rgba(0,0,0,.5));opacity:0;transition:opacity .18s}
    .fz-card:hover .fz-ov{opacity:1}
    .fz-ov span{width:54px;height:54px;border-radius:50%;background:rgba(255,255,255,.95);display:flex;align-items:center;justify-content:center;color:#1D3573;font-size:20px;padding-left:5px;box-shadow:0 4px 14px rgba(0,0,0,.4)}
    .fz-meta{padding:11px 13px}.fz-meta .t{color:#fff;font-weight:600;font-size:13.5px;line-height:1.3;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;min-height:35px}
    .fz-dur{position:absolute;right:8px;bottom:8px;background:rgba(0,0,0,.82);color:#fff;font-size:11px;padding:2px 6px;border-radius:5px;font-weight:600}
  </style>
  <div class="card" style="padding:28px 30px;margin-bottom:24px;background:linear-gradient(120deg,#1D3573 0%,#162a5c 55%,#0f1f47 100%);border:none;position:relative;overflow:hidden">
    <div style="position:absolute;right:-30px;top:-30px;width:180px;height:180px;border-radius:50%;background:radial-gradient(circle,rgba(164,138,87,.35),transparent 70%)"></div>
    <div style="font-family:'Inter',system-ui,sans-serif;font-size:25px;font-weight:700;color:#fff">Formação em Gestão</div>
    <div style="font-size:14px;color:#cdd6ea;margin-top:7px;max-width:660px;line-height:1.5">Aulas e materiais para você dominar a gestão do seu restaurante: do financeiro à operação, no seu ritmo.</div>
  </div>`;
  if(!mods.length){html+=`<div class="card card-pad" style="color:var(--muted);text-align:center;padding:40px">🎬<div style="margin-top:10px">Os conteúdos da formação aparecerão aqui em breve.</div></div>`;$('#view').innerHTML=html;return;}
  mods.forEach(({m,mi})=>{const vids=(m.videos||[]).map((v,vi)=>({v,vi})).filter(o=>o.v&&ytId(o.v.yt));
    html+=`<div style="margin-bottom:28px">
      <div style="display:flex;align-items:baseline;gap:10px;margin-bottom:8px;flex-wrap:wrap"><div style="font-family:'Inter',system-ui,sans-serif;font-size:19px;font-weight:700">${esc(m.titulo||'Módulo')}</div>${m.descricao?`<div style="font-size:12.5px;color:var(--muted)">${esc(m.descricao)}</div>`:''}</div>
      <div class="fz-row">${vids.map(({v,vi})=>{const id=ytId(v.yt);return `
        <div class="fz-card" onclick="abrirVideo(${mi},${vi})">
          <div class="fz-thumb" style="background-image:url('https://i.ytimg.com/vi/${id}/hqdefault.jpg')"><div class="fz-ov"><span>▶</span></div>${v.dur?`<div class="fz-dur">${esc(v.dur)}</div>`:''}</div>
          <div class="fz-meta"><div class="t">${esc(v.titulo||'Aula')}</div></div>
        </div>`;}).join('')}</div>
    </div>`;
  });
  $('#view').innerHTML=html;
}
function abrirVideo(mi,vi){const cat=FORMACAO||{modulos:[]};const m=(cat.modulos||[])[mi];if(!m)return;const v=(m.videos||[])[vi];if(!v)return;const id=ytId(v.yt);if(!id)return;
  let ov=document.getElementById('vidOverlay');if(!ov){ov=document.createElement('div');ov.id='vidOverlay';document.body.appendChild(ov);}
  ov.style.cssText='position:fixed;inset:0;z-index:400;background:rgba(8,12,24,.93);display:flex;align-items:flex-start;justify-content:center;padding:30px 18px;overflow:auto';
  ov.onclick=e=>{if(e.target===ov)fecharVideo();};
  const mats=(v.materiais||[]).filter(x=>x&&x.url);
  ov.innerHTML=`<div style="width:100%;max-width:920px">
    <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:12px;gap:12px"><div style="color:#fff;font-family:'Inter',system-ui,sans-serif;font-size:21px;font-weight:700;line-height:1.2">${esc(v.titulo||'Vídeo')}</div><button onclick="fecharVideo()" style="background:rgba(255,255,255,.14);color:#fff;border:none;border-radius:9px;padding:9px 14px;cursor:pointer;font-size:14px;flex:0 0 auto">✕ Fechar</button></div>
    <div style="position:relative;width:100%;padding-top:56.25%;border-radius:14px;overflow:hidden;background:#000;box-shadow:0 20px 60px rgba(0,0,0,.5)">
      <iframe src="https://www.youtube-nocookie.com/embed/${id}?autoplay=1&rel=0&modestbranding=1&playsinline=1" style="position:absolute;inset:0;width:100%;height:100%;border:0" allow="autoplay; encrypted-media; picture-in-picture; fullscreen" allowfullscreen></iframe>
    </div>
    ${v.desc?`<div style="color:#cdd6ea;font-size:14px;margin-top:14px;line-height:1.55">${esc(v.desc).replace(/\n/g,'<br>')}</div>`:''}
    ${mats.length?`<div style="margin-top:16px"><div style="color:#8fa0c0;font-size:12px;text-transform:uppercase;letter-spacing:.6px;margin-bottom:8px">Material de apoio</div><div style="display:flex;flex-wrap:wrap;gap:8px">${mats.map(x=>`<a href="${esc(x.url)}" target="_blank" rel="noopener" style="display:inline-flex;align-items:center;gap:7px;background:var(--gold);color:#1b1304;text-decoration:none;font-weight:600;font-size:13px;padding:9px 13px;border-radius:9px">📄 ${esc(x.titulo||'Material')}</a>`).join('')}</div></div>`:''}
  </div>`;
  document.body.style.overflow='hidden';
}
function fecharVideo(){const ov=document.getElementById('vidOverlay');if(ov)ov.remove();document.body.style.overflow='';}

