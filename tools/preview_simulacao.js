/* Painel "Simular" do PREVIEW (tools/preview_build.py injeta este arquivo só no _site/).
   O index.html de produção NÃO tem nada disto. Tudo aqui roda no navegador de quem abriu o preview:
   nada vai para o banco (no preview não existe banco: sb = null).

   Perfil: cria um membro fictício em DB.equipe e roda o MESMO trecho do login de membro do Flow
   (copiado de entrarComoCliente pelo preview_build.py na hora do build; se o login mudar, o trecho
   copiado muda junto, e se o build não achar o trecho, ele falha).
   Cenários: montam dados fictícios na demonstração, só no navegador. */
(function(){
  'use strict';
  if(typeof sb!=='undefined'&&sb)return;                       // nunca roda conectado a banco
  if(typeof DB==='undefined'||typeof NIVEIS==='undefined')return;

  var SIM_KEY='flow_preview_sim_v1';
  var SIM_ID='sim-preview';
  var SIM_EMAIL='simulacao@preview.invalid';

  /* ===== trecho do login de membro (entrarComoCliente), copiado pelo preview_build.py ===== */
  function loginComo(email){
    /*@@TRECHO_LOGIN@@*/
    return true;
  }

  function lerEstado(){try{return JSON.parse(localStorage.getItem(SIM_KEY)||'null');}catch(e){return null;}}
  function gravarEstado(st){try{if(st)localStorage.setItem(SIM_KEY,JSON.stringify(st));else localStorage.removeItem(SIM_KEY);}catch(e){}}
  function h(s){return typeof esc==='function'?esc(s):String(s==null?'':s);}
  function subCompleto(N){return Object.fromEntries(ESTOQUE_SUBS.map(function(a){return [a[0],N&&N.sub?!!N.sub[a[0]]:true];}));}
  function rotulo(st){if(!st)return 'Dono';var N=NIVEIS[st.nivel]||NIVEIS.personalizado;var s=(st.setores||[]).map(function(id){return estArmNome(id);});return N.label+(s.length&&st.nivel!=='admin'?' · '+s.join(', '):'');}

  /* membro fictício, no mesmo formato que saveMembro grava */
  function membroDe(st){
    var N=NIVEIS[st.nivel]||NIVEIS.personalizado;
    var m={id:SIM_ID,nome:'Simulação do preview',email:SIM_EMAIL,nivel:st.nivel,
      permissoes:st.nivel==='personalizado'?(st.permissoes||[]).slice():N.perms.slice(),
      setores:st.nivel==='admin'?[]:(st.setores||[]).slice(),
      sub:st.nivel==='personalizado'?Object.assign(subCompleto(null),st.sub||{}):subCompleto(N)};
    if(st.nivel==='admin')m.permissoes=NIVEIS.admin.perms.slice();
    return m;
  }
  function porMembro(st){
    DB.equipe=(DB.equipe||[]).filter(function(x){return x.id!==SIM_ID;});
    if(st)DB.equipe.push(membroDe(st));
  }

  /* entra como o membro de teste. Garante o membro na Equipe antes do login copiado e nunca deixa o ramo
     de dono fixar DB.conta.email com o e-mail fictício. Devolve false se o login não entrou como membro. */
  function entrar(st){
    porMembro(st);
    DB.conta=DB.conta||{};var emailAntes=DB.conta.email;
    var ok=loginComo(SIM_EMAIL);
    if(emailAntes===undefined)delete DB.conta.email;else DB.conta.email=emailAntes;
    if(ok===undefined)return false;                             // telaMensagem: perfil sem área
    if(!MEMBRO_PERMS){toast('A simulação caiu no acesso de dono: o membro de teste não foi achado');return false;}
    return true;
  }
  function desfazer(msg){porMembro(null);save();gravarEstado(null);if(msg)toast(msg);setTimeout(function(){location.reload();},msg?1200:0);}
  function aplicar(st){
    if(!st||st.nivel==='dono'){voltarDono();return true;}
    var m=membroDe(st);
    if(!m.permissoes.length){toast('Esse perfil não tem nenhuma área liberada');return false;}   // valida antes de gravar
    gravarEstado(st);
    if(!entrar(st)){desfazer('Não deu para entrar com esse perfil; voltando a dono');return false;}
    save();selo();return true;
  }
  function voltarDono(){
    porMembro(null);save();gravarEstado(null);
    location.reload();                                          // dono = abrir o app de novo, como no login real
  }

  /* ===== cenários de dados (só neste navegador) ===== */
  function garantirArm(id,nome,extra){var arms=estArmazens();var a=arms.find(function(x){return x.id===id;});if(!a){a=Object.assign({id:id,nome:nome},extra||{});arms.push(a);}else Object.assign(a,extra||{});return a;}
  function entradaSeVazio(ins,q,arm){if(!ins||!estEstocavel(ins))return;if(Math.abs(estSaldoArm(ins,arm||EST_ARM_PRINCIPAL))>0.0005)return;
    estMov('entrada',ins.id,q,{arm:arm||EST_ARM_PRINCIPAL,origem:'simulacao',obs:'cenário do preview'});}
  function qPadrao(ins){var u=(ins.uni||'').toLowerCase();return u==='un'?48:(u==='g'||u==='ml'||u==='gr')?5000:20;}
  function insPorNome(re){return Object.values(DB.insumos).find(function(i){return re.test(i.nome||'');});}

  function cenarioSetores(){
    garantirArm('cozinha','Cozinha',{producao:true});garantirArm('pizzaria','Pizzaria');garantirArm('churrascaria','Churrascaria');
    var m=catSetoresMap();
    var vinc={'Hortifruti':['cozinha'],'Grãos':['cozinha'],'Molhos':['cozinha'],'Proteínas':['cozinha','churrascaria'],'Frios e Laticínios':['pizzaria'],'Massas':['pizzaria'],'Óleos':['cozinha','pizzaria','churrascaria']};
    Object.keys(vinc).forEach(function(sub){m[catSetorKey('CMV',sub)]=vinc[sub].slice();});
    // produtos da pizzaria (fictícios, id fixo para não duplicar)
    if(!DB.insumos['sim-farinha'])DB.insumos['sim-farinha']={id:'sim-farinha',nome:'Farinha de trigo',cat:'Massas',grupo:'CMV',sub:'Massas',tipo:'pronto',uni:'kg',preco:4.9,qtd:1,fornecedor:'Atacadão'};
    var oleo=insPorNome(/óleo/i);
    if(!DB.insumos['sim-massa'])DB.insumos['sim-massa']={id:'sim-massa',nome:'Massa de pizza',cat:'Massas',grupo:'CMV',sub:'Massas',tipo:'preparado',estocavel:true,uni:'g',rendimento:5000,
      comps:[['sim-farinha',3000]].concat(oleo?[[oleo.id,100]]:[]),setores:['pizzaria'],fornecedor:'',modoPreparo:[],utensilios:'',tempoPreparo:''};
    var est=insPorNome(/estrogonofe/i);if(est&&est.tipo==='preparado'){est.estocavel=true;}
    // estoque: entra no principal e vai uma parte para cada setor (pelo livro, como no app)
    Object.values(DB.insumos).forEach(function(i){if(estEstocavel(i)&&i.tipo!=='preparado')entradaSeVazio(i,qPadrao(i));});
    var hoje=hojeISO();
    setoresSemPrincipal().forEach(function(a){
      var ja=estTransfs().some(function(t){return t.origem==='simulacao'&&t.para===a.id;});if(ja)return;
      var itens=Object.values(DB.insumos).filter(function(i){return estEstocavel(i)&&i.tipo!=='preparado'&&prodNoSetor(i,a.id);})
        .map(function(i){return {insumoId:i.id,q:Math.max(1,Math.round(qPadrao(i)/5))};});
      if(itens.length)estTransferir(hoje,EST_ARM_PRINCIPAL,a.id,itens,'cenário do preview',{origem:'simulacao'});
    });
    var massa=DB.insumos['sim-massa'];if(massa&&!estSaldoArm(massa,'pizzaria'))estMov('ajuste',massa.id,0,{delta:4000,arm:'pizzaria',origem:'simulacao',obs:'cenário do preview'});
    if(est&&est.estocavel&&!estSaldoArm(est,'cozinha'))estMov('ajuste',est.id,0,{delta:3000,arm:'cozinha',origem:'simulacao',obs:'cenário do preview'});
    save();refazer();toast('Restaurante com setores: Cozinha, Pizzaria e Churrascaria');
  }

  function cenarioPacotes(){
    var hoje=hojeISO();
    function lanc(id,ins,qtd,uni,valor){if(!ins||DB.lancamentos.some(function(l){return l.id===id;}))return;
      DB.lancamentos.push({id:id,data:hoje,grupo:'CMV',sub:ins.sub||ins.cat||'',descricao:'Compra de demonstração · '+ins.nome,valor:valor,insumoId:ins.id,qtd:qtd,uni:uni,forma:'',fornecedor:ins.fornecedor||''});}
    var arroz=insPorNome(/arroz/i),oleo=insPorNome(/óleo/i),refri=insPorNome(/refrigerante/i),feijao=insPorNome(/feijão/i),tomate=insPorNome(/tomate/i);
    if(arroz){arroz.embNome='PCT';arroz.embQtd=5;entradaSeVazio(arroz,30);lanc('sim-pct-arroz',arroz,6,'PCT',156);}          // pacote de 5 kg
    if(oleo){oleo.embNome='CX';oleo.embQtd=18;entradaSeVazio(oleo,36);lanc('sim-cx-oleo',oleo,2,'CX',270);}                 // caixa com 18 L
    if(refri){refri.embNome='FD';refri.embQtd=12;entradaSeVazio(refri,48);lanc('sim-fd-refri',refri,4,'FD',153.6);}          // fardo com 12 latas
    if(feijao){feijao.embNome='PCT';feijao.embQtd=1;entradaSeVazio(feijao,10);lanc('sim-pct-feijao',feijao,10,'PCT',78);}    // 1 kg por pacote: "confira?"
    if(tomate){delete tomate.embNome;tomate.embQtd=0;entradaSeVazio(tomate,8);lanc('sim-cx-tomate',tomate,2,'CX',95);}       // chegou em CX sem embalagem
    save();refazer();toast('Produtos em pacote e caixa prontos (veja Estoque › Posição)');
  }

  /* dias fracos (Financeiro › Ponto de equilíbrio): a demo vende acima do equilíbrio todo dia; uma provisão fictícia de R$ 40 mil/mês
     sobe o custo fixo e deixa os dias fracos (seg, ter, qua) abaixo do equilíbrio do dia. Id fixo para não duplicar; Zerar desfaz. */
  function cenarioDiasFracos(){DB.fin.provisoes=DB.fin.provisoes||[];
    if(!DB.fin.provisoes.some(function(p){return p.id==='sim-pe-fraco';}))DB.fin.provisoes.push({id:'sim-pe-fraco',nome:'Reserva de expansão (simulação)',valor:40000});
    save();finTab='equilibrio';go('financeiro');refazer();toast('Custo fixo maior: os dias fracos ficam abaixo do equilíbrio (Financeiro › Ponto de equilíbrio)');
  }
  /* preparado com porção e 8 ingredientes (Estoque › Quanto comprar): fictício, id fixo para não duplicar */
  function cenarioReceita8(){
    var itens=[['sim-r8-tomate','Tomate italiano','Hortifruti','kg',3000,2],['sim-r8-cebola','Cebola','Hortifruti','kg',800,0],['sim-r8-alho','Alho','Hortifruti','kg',100,0.5],
      ['sim-r8-azeite','Azeite','Óleos','L',200,0,'GF',0.5],['sim-r8-ovo','Ovo','Frios e Laticínios','un',6,2,'BDJ',30],['sim-r8-creme','Creme de leite','Frios e Laticínios','kg',600,0],
      ['sim-r8-sal','Sal','Grãos','kg',30,5],['sim-r8-manj','Manjericão','Hortifruti','g',40,0]];
    itens.forEach(function(x){if(!DB.insumos[x[0]]){var o={id:x[0],nome:x[1],cat:x[2],grupo:'CMV',sub:x[2],tipo:'pronto',uni:x[3],preco:10,qtd:1,fornecedor:'Fornecedor Demo',noEstoque:true};if(x[6]){o.embNome=x[6];o.embQtd=x[7];}DB.insumos[x[0]]=o;}
      if(x[5])entradaSeVazio(DB.insumos[x[0]],x[5]);});
    if(!DB.insumos['sim-r8'])DB.insumos['sim-r8']={id:'sim-r8',nome:'Molho da casa (demo)',cat:'Molhos',grupo:'CMV',sub:'Molhos',tipo:'preparado',estocavel:true,uni:'g',rendimento:5000,porcaoBase:250,porcaoNome:'porção',
      comps:itens.map(function(x){return [x[0],x[4]];}),fornecedor:'',modoPreparo:[],utensilios:'',tempoPreparo:''};
    save();refazer();toast('Preparado com 8 ingredientes pronto (veja Estoque › Quanto comprar)');
  }


  /* Painel Lidera de mentira (só no preview): banco em memória com 6 restaurantes fictícios, para ver a logo na lista,
     no cabeçalho e no Cadastro do cliente. Enviar, trocar e remover logo funcionam; recarregar a página volta ao app. */
  function svgLogo(fundo,letra,cor,forma){var f=forma==='c'?'<circle cx="32" cy="32" r="30" fill="'+fundo+'"/>':'<rect width="64" height="64" rx="12" fill="'+fundo+'"/>';
    return 'data:image/svg+xml,'+encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">'+f+'<text x="32" y="42" font-family="Georgia,serif" font-size="30" font-weight="700" fill="'+cor+'" text-anchor="middle">'+letra+'</text></svg>');}
  function usoMock(orgs){   // determinístico: semente fixa, datas relativas a hoje
    var s=82;function rnd(){s=(s*1103515245+12345)%2147483648;return s/2147483648;}
    var D=86400000,hoje=new Date();hoje.setHours(0,0,0,0);
    var telas=['dashboard','dashboard','financeiro/lancamentos','financeiro/lancamentos','financeiro/dre','financeiro/contas-a-pagar','financeiro/fluxo-de-caixa',
      'estoque/posicao','estoque/posicao','estoque/contar','estoque/lista-de-compras','estoque/baixa-por-vendas','estoque/movimentacoes','fichas-tecnicas','produtos','buffet','folha','cmv'];
    var acoes=['salvar_lancamento','contagem','baixa_vendas','leitura_ia'];
    var aparelhos=['celular · Safari','computador · Chrome','celular · Chrome','tablet · Safari'];
    var nomesBase=['Sócio','Colaborador','Gerente Demo'];
    /* [prob. de uso por dia nos dias 0–29, prob. nos dias 30–59] para cada usuário do restaurante */
    var perfis=[[[.85,.8],[.6,.6],[.45,.5]],[[.2,.85],[.05,.7],[0,.6]],[[.75,.15],[.6,.1]],[[0,.55],[0,.3]],[],[[.5,.5]]];
    var linhas=[],nomes={};
    orgs.forEach(function(o,oi){(perfis[oi]||[]).forEach(function(pu,ui){
      var uid='00000000-0000-4000-9000-'+('000000000000'+(oi+1)+'0'+(ui+1)).slice(-12);
      nomes[uid]=ui===0?'Sócio '+(oi+1):ui===1?'Colaborador '+(oi+1):'Gerente Demo '+(oi+1);
      var ap=aparelhos[(oi+ui)%aparelhos.length];
      for(var d=59;d>=0;d--){if(rnd()>=(d<31?pu[0]:pu[1]))continue;   // 31: o dia 30 cai metade na janela dos últimos 30 dias
        var dia=new Date(hoje.getTime()-d*D),wd=dia.getDay(),rSeg=rnd();if(wd===1&&rSeg<.6)continue;   // segunda mais fraca; o sorteio roda todo dia, senão o dia da semana de hoje muda a sequência inteira (e o smoke uso falhava às quintas e sextas, #164)
        var n=3+Math.floor(rnd()*6);
        var h0=ui===0?(rnd()<.5?9:20):ui===1?(rnd()<.6?14:10):(rnd()<.5?11:16);
        for(var k=0;k<n;k++){var h=Math.min(23,h0+Math.floor(rnd()*3)),m=Math.floor(rnd()*60);var t=dia.getTime()+h*3600000+m*60000;if(t>Date.now())t=Date.now()-(n-k)*60000;
          linhas.push({org_id:o.id,user_id:uid,tela:telas[Math.floor(rnd()*telas.length)],acao:'abrir',dispositivo:(ui===0&&rnd()<.2)?'computador · Chrome':ap,criado_em:new Date(t).toISOString()});
          if(rnd()<.12)linhas.push({org_id:o.id,user_id:uid,tela:'financeiro/lancamentos',acao:acoes[Math.floor(rnd()*acoes.length)],dispositivo:ap,criado_em:new Date(t+30000).toISOString()});}}});});
    linhas.sort(function(a,b){return a.criado_em<b.criado_em?1:-1;});
    return {linhas:linhas,nomes:nomes};}
  /* no preview o Sair abre a tela de login (#100); para sair do painel de mentira, um botão que recarrega o app de demonstração */
  /* o botão fica na barra canônica do painel (redesenhada a cada troca de tela), à esquerda do Sair */
  function voltarAppBtn(){var b=document.querySelector('#adminScreen [data-adm-sair]');if(!b||document.querySelector('#adminScreen #fsimVoltarApp'))return;
    var v=document.createElement('button');v.id='fsimVoltarApp';v.className='btn btn-ghost btn-sm';v.title='← App de demonstração';v.textContent='← App';v.onclick=function(){try{history.replaceState(null,'',location.pathname+location.search);}catch(e){}location.reload();};   /* sem o #/painel/…, que reabriria o painel (#417) */b.parentNode.insertBefore(v,b);if(typeof admTopoAjusta==='function')admTopoAjusta();}
  function painelLidera(modo){
    var alvo=(typeof modo==='string')?modo:'clientes';   // 'uso' abre direto na aba 📈 Uso (#82)
    fechar();
    var hoje=new Date().toISOString();
    var base=[['Restaurante Demo Brasa',svgLogo('#1a120d','B','#e0702a','c'),'brasa'],['Pizzaria Exemplo',svgLogo('#7a141b','P','#f2d38a'),'rubi'],
      ['Cantina Fictícia',svgLogo('#f4ead8','C','#4a2f20','c'),'rustico'],['Hamburgueria Teste',svgLogo('#111','H','#fff','c'),'grafite'],
      ['Buffet Modelo','',''],['Sushi Demonstração','','']];
    var ORGS=base.map(function(b,i){return {id:'00000000-0000-4000-8000-00000000000'+(i+1),nome:b[0],status:'ativo',consultor_id:null,responsavel:'Sócio '+(i+1),criado_em:'2026-08-01',atualizado_em:hoje,kpis:{},
      dados:{conta:{restaurante:b[0],logo:b[1],tema:b[2]},_cadastro:{segmento:'Restaurante à la carte',instagram:'https://www.instagram.com/exemplo/'}}};});
    /* Dados do negócio (#104) do 1º cliente, para a aba Cadastro → Dados do negócio abrir preenchida */
    ORGS[0].dados.conta.nome='Sócio 1';ORGS[0].dados.conta.tipoNegocio='Hamburgueria';
    /* Dados do cliente (#92): o que o dono preenche em Configurações → Conta, o administrador da conta e a Equipe do 1º cliente */
    Object.assign(ORGS[0].dados.conta,{email:'dono@exemplo.com',telefone:'(11) 90000-0000',cpf:'000.000.000-00',nascimento:'1985-05-20',cnpj:'00.000.000/0001-00'});
    ORGS[0].dados.equipe=[{id:'pl-m-1',nome:'Gerente 1',email:'gerente@exemplo.com',nivel:'gerente'}];
    ORGS[0].dados.fin={regime:'simples',mei:false,aliquota:6,imovel:{aluguel:5200,iptuAnual:3600},utilidades:{energia:2100,agua:380,internet:150},
      operacionais:{gas:900,oleo:380,descartaveis:1100},sistemas:{software:199,contabil:750},
      funcionarios:[{id:'pl-f-1',regime:'Sócio',nome:'Sócio 1',cargo:'Sócio-administrador',salario:7000},{id:'pl-f-2',regime:'CLT',nome:'Colaborador 1',cargo:'Chapeiro',salario:2400,diasTrabalhados:22,vt:200}],
      marketplaces:[{id:'pl-mp-1',plataforma:'iFood',mensalidade:130,comissao:27,pctVendas:35}],custosFixos:[]};
    /* ?clientes=N (até 120): completa a carteira com restaurantes fictícios numerados, para ver a paginação e a rolagem da Gestão */
    (function(){var m=/[?&]clientes=(\d+)/.exec(location.search);var n=m?Math.min(120,+m[1]):0;
      var segs=['Restaurante à la carte','Buffet por quilo','Pizzaria','Hamburgueria','Cafeteria'];
      for(var k=ORGS.length;k<n;k++){var nn=('0'+(k+1)).slice(-2);ORGS.push({id:'00000000-0000-4000-8000-0000000001'+nn,nome:'Restaurante Demo '+nn,status:'ativo',consultor_id:null,responsavel:'Sócio '+(k+1),criado_em:'2026-08-01',atualizado_em:hoje,kpis:{},
        dados:{conta:{restaurante:'Restaurante Demo '+nn,logo:'',tema:''},_cadastro:{segmento:segs[k%segs.length]}}});}})();
    /* Números do mês fictícios (#52): o resumo organizacoes.kpis na v2, para a visão Números da Gestão abrir preenchida. Semente fixa e
       datas relativas a hoje. De propósito: um restaurante com resumo antigo (sem v:2, fica "—"), um com o resumo do mês passado,
       um sem meta, uns com CMV real (contagem fechada) e outros só com o teórico, e donos preenchidos em parte dos cadastros. */
    (function(){var h=new Date(),p2=function(n){return ('0'+n).slice(-2);},ym=h.getFullYear()+'-'+p2(h.getMonth()+1);
      var dm=new Date(h.getFullYear(),h.getMonth()+1,0).getDate(),fr=h.getDate()/dm;
      var pa=new Date(h.getFullYear(),h.getMonth(),0),ymA=pa.getFullYear()+'-'+p2(pa.getMonth()+1),ateA=ymA+'-'+p2(Math.min(h.getDate(),pa.getDate()));
      var r=function(i,n){var x=Math.sin((i+1)*97.13+n*13.7)*10000;return x-Math.floor(x);};
      ORGS.forEach(function(o,i){var cheio=60000+r(i,1)*330000,fat=Math.round(cheio*fr/100)*100,cmv=+(26+r(i,2)*12).toFixed(1),vendas=Math.max(1,Math.round(fat/(38+r(i,3)*60)));
        var antCheio=Math.round(cheio*(.82+r(i,4)*.36)/100)*100,real=r(i,6)>.4?+(cmv+(r(i,7)-.4)*6).toFixed(1):null;
        o.kpis={fat:fat,cmv:cmv,real:real,lucro:Math.round(fat*(.04+r(i,8)*.14)),nf:20+Math.round(r(i,9)*60),ni:60+Math.round(r(i,10)*200),
          v:2,mes:ym,vendas:vendas,ticket:+(fat/vendas).toFixed(2),meta:r(i,5)>.15?Math.round(cheio*(.85+r(i,12)*.35)/1000)*1000:null,est:Math.round(6000+r(i,11)*52000),alvo:i%5===3?32:30,
          ant:{fat:antCheio,fatAte:Math.round(antCheio*fr/100)*100,ate:ateA,cmv:cmv,real:real!=null&&r(i,13)>.3?+(real+(r(i,14)-.5)*4).toFixed(1):null},em:h.toISOString()};
        if(i%3!==2)o.dados._cadastro.socios='Sócio '+(i+1)+(i%4===0?'\nSócia '+(i+1):'');});
      if(ORGS[4]){var k4=ORGS[4].kpis;ORGS[4].kpis={fat:k4.fat,cmv:k4.cmv,real:k4.real,lucro:k4.lucro,nf:k4.nf,ni:k4.ni,em:k4.em};}   // resumo antigo, de antes da v2
      if(ORGS[5]){ORGS[5].kpis.mes=ymA;ORGS[5].kpis.fat=ORGS[5].kpis.ant.fat;ORGS[5].kpis.em=new Date(pa.getFullYear(),pa.getMonth(),pa.getDate(),18).toISOString();}   // ninguém salvou neste mês
      /* Placar do cliente (#535): o kpis.hist (#412) dos 13 últimos meses fechados nos 4 primeiros clientes. 1º em queda (CMV real subindo
         3 meses seguidos, o último 4 p.p. acima do alvo de 30%), 2º em melhora (CMV caindo para dentro do alvo, margem subindo), 3º com
         pendência de dados (saude.total > 0: "número não confiável"), 4º estável dentro da régua (alvo 32%). Os outros ficam sem hist ("—").
         Os dois primeiros têm entradaPLL 6 meses atrás, para a comparação no resumo do cliente. */
      var hm=[];for(var q=13;q>=1;q--){var dq=new Date(h.getFullYear(),h.getMonth()-q,1);hm.push(dq.getFullYear()+'-'+p2(dq.getMonth()+1));}
      var hist=function(cmvs,margens,real){var o2={};hm.forEach(function(m,n){var c=cmvs[n],mg=margens[n];if(c==null){o2[m]=null;return;}var fat=150000+n*2500;
        o2[m]={fat:fat,cmv:real?c:null,cmvDre:real?+(c+0.6).toFixed(1):c,margem:mg,lucro:Math.round(fat*mg/100),lanc:180+n,diasSemRec:0,notasAuto:80,contagem:!!real};});return o2;};
      var placar=[
        [[29.1,29.4,null,29.8,30.2,29.9,30.1,29.7,30.0,30.5,31.8,33.0,34.0],[17,16.8,null,16.5,16.4,16.6,16.2,16.5,16.4,16.0,16.5,16.1,16.2],true,6],
        [[36.5,36.0,35.8,36.2,35.9,35.4,35.6,35.0,34.8,35.0,33.0,31.0,29.5],[10,10.5,11,10.8,11.2,11.5,11.4,12,12.2,12.0,14.0,15.5,17.0],true,6],
        [[38,39,40,41,40,42,41,40,41,42,43,44,45],[5,4,4,3,4,2,3,3,2,2,1,1,0.5],false,0],
        [[31,31.2,30.8,31.1,31,30.9,31.2,31,30.8,31.1,31,30.9,31],[16,16.2,16.1,16,16.3,16.2,16,16.1,16.2,16,16.1,16.2,16.1],true,0]];
      placar.forEach(function(pl,n){var o=ORGS[n];if(!o)return;o.kpis.hist=hist(pl[0],pl[1],pl[2]);o.kpis.entradaPLL=pl[3]?hm[hm.length-pl[3]]:null;
        o.kpis.saude={total:n===2?3:0,ano:0,semPreco:n===2?2:0,custoMaior:n===2?1:0,unPeso:0,ingApagado:0,estNeg:0,venc:0};});
    })();
    /* Plano fictício (#581): cada cliente numa etapa, para a Gestão mostrar o número e a ordem das etapas. 1º na Etapa 2, 2º na 4, 3º no Onboarding,
       4º com etapas de nome próprio (o número é a posição no plano), 5º sem plano e 6º na Etapa 5; com ?clientes=N, os demais se revezam. */
    (function(){var E=['Onboarding','Etapa 1','Etapa 2','Etapa 3','Etapa 4','Etapa 5','Etapa 6'],P=['Onboarding','Diagnóstico','Compras e estoque','Cardápio e preço','Vendas'];
      var hj=hojeISO(),plano=function(i,fases,atual,feitas){var ts=[];
        fases.forEach(function(f,n){var ti=f==='Onboarding'?['Reunião de abertura','Coleta de dados','Acesso ao Flow']:PLANO_TPL.filter(function(x){return x[0]===n;}).slice(0,4).map(function(x){return x[2];});
          ti.forEach(function(t,k){var ok=n<atual||(n===atual&&k<feitas);ts.push({id:'pl'+i+'-'+n+'-'+k,titulo:t,fase:f,feito:ok,feitoEm:'',prazo:n===atual&&!ok?diasSoma(hj,10+k*7+i%5):'',resp:'Lidera'});});});
        return {tarefas:ts,criadoEm:'2026-08-01',_obV2:true};};
      ORGS.forEach(function(o,i){if(i===4)return;
        o.dados._projeto=i===0?plano(i,E,2,1):i===1?plano(i,E,4,2):i===2?plano(i,E,0,1):i===3?plano(i,P,3,1):i===5?plano(i,E,5,3):plano(i,E,i%7,i%3);});
    })();
    /* Demandas fictícias da Gestão (#432): uma de cada situação de cobrança nos primeiros clientes (cobrar hoje 1ª e lembrete, na pauta, bloqueio por reunião e por D+10,
       dependência, nossa antes da reunião e sem reunião) e, nos demais, uma demanda do cliente em dias variados. Tudo relativo a "hoje" (dia útil mais recente);
       window.flowSemearGestao(hoje) refaz com outro dia (os smokes congelam o relógio). */
    function semearGestao(hojeRef){
      var du=function(iso,n){return n>=0?diasUteisSoma(iso,n):diasUteisAntes(iso,-n);};
      var H=hojeRef||hojeISO();if(new Date(H+'T12:00:00').getDay()%6===0)H=diasUteisAntes(H,1);   // fim de semana: usa a sexta
      var n=0,sid=function(){return 's'+(++n);};
      ORGS.forEach(function(o,i){
        var reu=[],ts=[];
        var reuniao=function(data,feita){var r={id:'r'+i+'-'+(++n),data:data,hora:'10:00',tipo:'Acompanhamento',resumo:feita?'Ponto de situação do mês.':'',realizada:!!feita};reu.push(r);return r;};
        var dem=function(quem,titulo,ata,prox,subs,extra){var m=gpMarcos(ata,prox||'');var prazo=quem==='cliente'?m.d3:m.nossa;
          var t=Object.assign({id:'d'+i+'-'+(++n),titulo:titulo,quem:quem,feito:false,feitoEm:'',prazo:prazo,criadoEm:ata,obs:'',deReuniao:'',reuniaoData:ata,ataEnvio:ata,
            subs:(subs||[titulo]).map(function(x){return {id:sid(),t:x,feito:false,feitoEm:'',prazo:prazo};})},extra||{});ts.push(t);return t;};
        var proxFut=function(d){reuniao(du(H,d),false);return du(H,d);};
        if(i===0){var a=du(H,-1);reuniao(a,true);var p=proxFut(10);dem('cliente','Enviar as notas fiscais do mês',a,p,['Enviar as notas de compra','Enviar o extrato do banco']);dem('lidera','Atualizar as fichas técnicas',a,p);}
        else if(i===1){var a=du(H,-3);reuniao(a,true);var p=proxFut(8);dem('cliente','Mandar o cardápio atualizado',a,p);}
        else if(i===2){var a=du(H,-5);reuniao(a,true);var p=proxFut(7);dem('cliente','Contar o estoque do mês',a,p);}
        else if(i===3){var a=du(H,-8);reuniao(a,true);var seg=du(H,-2);reuniao(seg,true);proxFut(9);dem('cliente','Assinar o contrato de fornecedor',a,seg);}
        else if(i===4){var a=du(H,-12);reuniao(a,true);dem('cliente','Enviar a folha de pagamento',a,'');}
        else if(i===5){var a=du(H,-2);reuniao(a,true);var p=proxFut(6);var A=dem('cliente','Enviar as notas fiscais',a,p);dem('lidera','Lançar as notas no Flow',a,p,null,{dependeDe:A.id});}
        else if(i===6){var a=du(H,-2);reuniao(a,true);var p=proxFut(6);dem('lidera','Montar a ficha de custo dos pratos',a,p);}
        else if(i===7){var a=du(H,-2);reuniao(a,true);dem('lidera','Revisar o plano de metas',a,'');}
        else{var k=i-8;var a=du(H,-(k%11+1));reuniao(a,true);var seg=(k%4===0)?du(a,2+(k%3)):'';if(seg&&seg<H)reuniao(seg,true);var p=proxFut(2+(k%12));dem('cliente',['Enviar as notas do mês','Mandar o extrato do banco','Confirmar o inventário','Enviar o cardápio'][k%4],a,seg||p);
          if(k%3===0)dem('lidera','Preparar a análise do mês',a,p);}
        o.dados._crm=Object.assign(o.dados._crm||{},{reunioes:reu,tarefas:ts});
        if(typeof ADMIN_CRM!=='undefined'&&ADMIN_CRM)ADMIN_CRM[o.id]=o.dados._crm;
      });}
    window.flowSemearGestao=function(h){semearGestao(h);if(typeof renderAdminMain==='function')renderAdminMain();};
    semearGestao();
    /* o sb do app é const (null no preview): em vez de banco falso, as funções do painel que leem e gravam trabalham em memória */
    var acha=function(id){return ORGS.find(function(x){return x.id===id;});};
    var salvo=function(){var st=document.getElementById('cad_status');if(st){st.textContent='Salvo ✓ (só neste navegador)';st.style.color='var(--green)';}};
    window.adminCarregarOrgs=function(){return Promise.resolve(ORGS);};
    window.cadSaveOrg=function(){salvo();return Promise.resolve(true);};
    window.cadNomeSave=function(o,v){var x=acha(o.id);if(x){x.dados.conta.restaurante=v;}salvo();return Promise.resolve(true);};
    window.projSaveOrg=function(){return Promise.resolve(true);};
    window.adminSaveOrgKeys=function(){return Promise.resolve(true);};
    var conta=function(id,campo,valor){var x=acha(id);if(!x)return;x.dados.conta=Object.assign({},x.dados.conta||{},(function(o){o[campo]=valor;return o;})({}));};
    window.cadLogoSalvar=function(id,ref){conta(id,'logo',ref);return Promise.resolve();};
    if(typeof cadContaSalvar==='function')window.cadContaSalvar=function(id,campo,valor){conta(id,campo,valor);return Promise.resolve();};
    window.logoEnviarArquivo=function(id,f){return logoQuadrado(f).then(logoDataURL);};
    var copia=function(v){return JSON.parse(JSON.stringify(v));};
    window.cadAcessosOrg=function(id){return Promise.resolve(id===ORGS[0].id?[{id:'pl-u-1',nome:'Dono Demo',email:'dono@exemplo.com'},{id:'pl-u-2',nome:'Financeiro Demo',email:'financeiro@exemplo.com'}]:[]);};
    window.dnAdminLer=function(id){var x=acha(id);return Promise.resolve(copia((x&&x.dados)||{}));};
    /* o único caminho de gravação no JSON de outro restaurante (orgDadosAplicar) em memória: mesma interface, sem trava (não há concorrência no preview) */
    window.orgDadosAplicar=function(id,aplicar){var x=acha(id);if(!x)return Promise.reject(new Error('cliente não encontrado'));var d=copia(x.dados);if(aplicar(d)!==false)x.dados=d;return Promise.resolve(copia(x.dados));};
    /* Uso do Flow (#82): 60 dias de acessos fictícios por restaurante, para o modo "📈 Uso" não abrir vazio.
       Um de cada tendência: estável (Brasa), esfriando (Pizzaria), subindo (Cantina), parado (Hamburgueria), sem uso (Buffet), estável (Sushi). */
    var USO_MOCK=usoMock(ORGS);
    window.usoCarregar=function(desde){var d=Date.parse(desde)||0;return Promise.resolve({ok:true,linhas:USO_MOCK.linhas.filter(function(l){return Date.parse(l.criado_em)>=d;})});};
    window.usoNomes=function(){return Promise.resolve(USO_MOCK.nomes);};
    /* "Abrir app" de um cliente fictício: entra no app de demonstração como a Lidera entra num cliente (faixa dourada com
       "← Voltar ao painel", o mesmo bannerCloud/voltarAdmin do app). Os dados continuam os da demonstração deste navegador. */
    window.abrirCliente=function(id){var x=acha(id);if(!x)return toast('Erro ao abrir');try{ORG={id:x.id,nome:x.nome};ADMIN_MODE=true;MEMBRO_PERMS=null;}catch(e){}
      hideAdmin();try{applyTheme(temaApp(),true);}catch(e){}bannerCloud();try{renderFoot();}catch(e){}document.querySelectorAll('#nav a[data-route]').forEach(function(a){a.style.display='';});go('dashboard');return Promise.resolve();};
    if(!window.__fsimTopo&&typeof admTopoRender==='function'){window.__fsimTopo=admTopoRender;window.admTopoRender=function(){window.__fsimTopo();voltarAppBtn();};}
    if(!window.__fsimShowAdmin){window.__fsimShowAdmin=showAdmin;window.showAdmin=function(){return Promise.resolve(window.__fsimShowAdmin.apply(this,arguments)).then(function(r){voltarAppBtn();return r;});};}   // "← Voltar ao painel" redesenha o topo
    /* Certificados digitais (#420): validades fictícias para a faixa do Início e Configurações › Certificados digitais.
       Os dois primeiros têm WhatsApp no cadastro (o botão abre a conversa); os outros abrem o WhatsApp para escolher o contato.
       &certs=0 tira os certificados (a faixa de aviso some do topo; o gestao-rolagem mede assim). */
    ORGS[0].dados._cadastro.whatsapp='(11) 90000-0001';ORGS[1].dados._cadastro.whatsapp='(11) 90000-0002';
    if(!/[?&]certs=0(&|$)/.test(location.search))try{var cd=function(i,uso,dias,ativo){var v=diasSoma(hojeISO(),dias);return {org_id:ORGS[i].id,org:ORGS[i].nome,uso:uso,cnpj:'',validade:v,ativo:ativo!==false,dias:dias};};
      ADMIN_CERTS=[cd(1,'Notas da Sefaz',-3),cd(0,'Notas da Sefaz',5),cd(0,'Banco Santander',5),cd(2,'Notas da Sefaz',28),cd(3,'Banco Bradesco',120,false),cd(4,'Notas da Sefaz',300)];}catch(e){}
    try{IS_SUPER=true;}catch(e){}
    try{if(!PERFIL||!PERFIL.nome)PERFIL=Object.assign({},PERFIL||{},{nome:'Sócio Demo',email:'socio.demo@exemplo.com',papel:'admin'});}catch(e){}   // saudação do Início com o primeiro nome
    Promise.resolve().then(function(){return showAdmin();}).catch(function(e){console.error(e);}).then(function(){
      try{if(!window.__fsimHash){adminModo=alvo;adminSel=null;}}catch(e){}
      try{renderAdmin();}catch(e){try{renderAdminList();renderAdminMain();}catch(e2){}}
      voltarAppBtn();
      try{if(typeof painelBoot==='function')painelBoot();}catch(e){}
      toast('Painel Lidera de mentira: 6 restaurantes fictícios. "← App de demonstração" (no topo) volta ao app.');});
  }

  /* telas de senha (#100): no preview não há banco, então o login nunca aparece sozinho. Abre a tela por cima do app. */
  function telaLogin(){showLogin(false);}
  function telaNovaSenhaSim(){telaNovaSenha();}
  /* boas-vindas em 3 passos (#61): sem banco não há login, então o preview usa uma "pessoa" fixa por perfil simulado.
     ?boasvindas=1 roda a mesma regra do login sobre os dados abertos (na demonstração, que já tem dados, NÃO abre: conta antiga).
     ?contanova=1 abre, na primeira visita, uma conta recém-criada (o DB padrão vazio, como a Lidera cria) e roda a mesma regra:
     abre uma vez; recarregar não abre de novo. O botão do painel abre sempre. */
  function pessoaPreview(){var st=lerEstado();return 'preview-'+(st?st.nivel:'dono');}
  function boasVindasLogin(){return boasVindasAuto(pessoaPreview());}
  function boasVindasSim(){fechar();boasVindasAbrir();}
  /* Sair e entrar de novo no preview: sem banco, o logout do app só recarregaria a página e o login nunca apareceria.
     Aqui o Sair abre a tela de login de verdade, e Entrar / Criar conta / Salvar nova senha / Enviar link, com os campos
     válidos, devolvem à demonstração (o caminho de erro continua sendo o do app). Nada vai para servidor nenhum. */
  function voltarDoLogin(msg){hideLogin();toast(msg);}
  function campo(id){var e=document.getElementById(id);return e?e.value:'';}
  var orig={doLogin:doLogin,doSignup:doSignup,doNovaSenha:doNovaSenha,doEsqueci:doEsqueci};
  window.logout=function(){showLogin(false);};
  window.doLogin=function(){if(!campo('auth_email').trim()||!campo('auth_pass'))return orig.doLogin();senhaEsconder();voltarDoLogin('Preview sem banco: entrou de volta na demonstração');};
  window.doSignup=function(){if(!campo('auth_email').trim()||campo('auth_pass').length<6)return orig.doSignup();senhaEsconder();voltarDoLogin('Preview sem banco: nenhuma conta foi criada');};
  window.doNovaSenha=function(){var a=campo('nv_p1'),b=campo('nv_p2');if(!a||a.length<6||a!==b)return orig.doNovaSenha();senhaEsconder();voltarDoLogin('Preview sem banco: a senha não foi trocada de verdade');};
  window.doEsqueci=function(){if(!campo('rec_email').trim())return orig.doEsqueci();showLogin(false);toast('Preview sem banco: nenhum e-mail foi enviado');};
  function zerarDemo(){
    fechar();
    uxConfirma({titulo:'Zerar e recarregar a demonstração?',texto:'Apaga o que você fez neste preview (só neste navegador) e abre o restaurante de demonstração do zero.',sim:'Zerar',nao:'Cancelar',perigo:true},function(){
      try{localStorage.removeItem(STORE_KEY);localStorage.removeItem('flow_preview_demo_v2');localStorage.removeItem('flow_preview_contanova');}catch(e){}
      gravarEstado(null);location.reload();
    });
  }

  function carregarArquivo(inp){
    var f=inp.files&&inp.files[0];if(!f)return;
    var r=new FileReader();
    r.onload=function(){
      var j=null;try{j=JSON.parse(r.result);}catch(e){}
      var ok=function(x){return !!(x&&x.insumos&&x.fichas);};          // mesma checagem do importarBackup
      var d=ok(j)?j:(j&&ok(j.dados)?j.dados:null);
      if(!d){toast('Arquivo não parece um Flow exportado (falta "insumos" ou "fichas")');return;}
      var st=lerEstado();DB=d;
      try{localStorage.setItem('flow_preview_demo_v2','1');}catch(e){}
      fechar();
      if(st){if(!entrar(st)){desfazer('Não deu para entrar com o perfil simulado; voltando a dono');return;}}
      save();if(!st)go('dashboard');
      toast('Arquivo aberto só neste navegador');
    };
    r.readAsText(f);
  }

  function refazer(){var st=lerEstado();if(st){if(!entrar(st)){desfazer('Não deu para entrar com o perfil simulado; voltando a dono');return;}save();}else{try{go(current||'dashboard');}catch(e){go('dashboard');}}renderPainel();}

  /* ===== interface ===== */
  var css=document.createElement('style');
  css.textContent=[
    '#fsimBtn{position:fixed;right:12px;bottom:36px;z-index:300;max-width:calc(100vw - 24px);border:1px solid #A48A57;background:#fff;color:#1D3573;border-radius:999px;padding:6px 12px;font:600 12px/1.2 Inter,system-ui,sans-serif;box-shadow:0 4px 14px rgba(16,32,63,.18);cursor:pointer;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;opacity:.92}',
    '#fsimBtn:hover{opacity:1}',
    '#fsimBtn.on{background:#A48A57;color:#fff;border-color:#A48A57}',
    '#fsimBg{position:fixed;inset:0;z-index:1160;background:rgba(16,32,63,.35)}',
    '#fsimPainel{position:fixed;top:0;right:0;bottom:0;width:400px;max-width:100vw;z-index:1170;background:#fff;color:#1b2540;box-shadow:-8px 0 30px rgba(16,32,63,.25);display:flex;flex-direction:column;font:13px/1.4 Inter,system-ui,sans-serif}',
    '#fsimPainel .fs-h{display:flex;align-items:center;justify-content:space-between;padding:14px 16px;border-bottom:1px solid #e6e8ef}',
    '#fsimPainel .fs-h b{font:700 16px/1.2 Inter,system-ui,sans-serif;color:#1D3573}',
    '#fsimPainel .fs-x{border:0;background:transparent;font-size:22px;line-height:1;cursor:pointer;color:#5b6478;padding:4px 8px}',
    '#fsimPainel .fs-c{overflow-y:auto;padding:12px 16px 24px;flex:1}',
    '#fsimPainel .fs-aviso{background:#fdf3e1;border:1px solid #e9c98d;color:#7a4b06;border-radius:10px;padding:8px 10px;font-weight:600;margin-bottom:12px}',
    '#fsimPainel .fs-t{font-weight:700;color:#1D3573;margin:14px 0 6px;text-transform:uppercase;font-size:11px;letter-spacing:.06em}',
    '#fsimPainel .fs-d{color:#5b6478;font-size:12px;margin:4px 0 8px}',
    '#fsimPainel select,#fsimPainel .fs-btn{width:100%;box-sizing:border-box;min-height:40px;border-radius:10px;border:1px solid #cfd4e0;padding:8px 10px;font:inherit;background:#fff;color:inherit}',
    '#fsimPainel .fs-btn{cursor:pointer;text-align:left;margin-top:6px}',
    '#fsimPainel .fs-btn.pri{background:#1D3573;color:#fff;border-color:#1D3573;text-align:center;font-weight:600}',
    '#fsimPainel .fs-row{display:flex;gap:8px}#fsimPainel .fs-row .fs-btn{flex:1 1 0;width:0;text-align:center}',
    '#fsimPainel .fs-ck{display:grid;grid-template-columns:1fr 1fr;gap:6px 12px}',
    '#fsimPainel .fs-ck label{display:flex;gap:6px;align-items:flex-start;font-size:12.5px;cursor:pointer}',
    '#fsimPainel .fs-ck input{width:16px;height:16px;margin-top:1px;accent-color:#1D3573;flex:none}',
    '#fsimPainel .fs-ag{font-size:12px;color:#5b6478;margin-top:8px}',
    /* #84: o botão fica DENTRO da faixa PREVIEW (embaixo, largura toda), e a tela ganha um espaço no fim do mesmo
       tamanho; assim ele nunca fica por cima de Abrir/Excluir da última linha. Tudo sob html.fsim-faixa, que o tema.mjs tira
       para comparar com a main. */
    'html.fsim-faixa #flowPreviewFaixa{box-sizing:border-box;height:var(--fsim-h);line-height:var(--fsim-h);padding:0 var(--fsim-pr,96px) 0 10px;text-align:left;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;opacity:1}',
    'html.fsim-faixa #fsimBtn{z-index:100000;bottom:4px;right:6px;height:calc(var(--fsim-h) - 8px);padding:0 12px;max-width:min(60vw,320px);opacity:1;box-shadow:none}',
    'html.fsim-faixa{--fsim-h:34px}',
    'html.fsim-faixa .content::after{content:"";display:block;height:calc(var(--fsim-h) + 8px)}',
    '@media(max-width:640px){html.fsim-faixa{--fsim-h:40px}html.fsim-faixa .modal-foot{padding-bottom:calc(10px + env(safe-area-inset-bottom) + var(--fsim-h))}}',
    '@media(max-width:640px){#fsimBtn{bottom:46px;right:8px}#fsimPainel{top:auto;left:0;width:auto;max-height:88vh;border-radius:16px 16px 0 0}#fsimPainel .fs-ck{grid-template-columns:1fr}#fsimPainel .fs-c{padding-bottom:64px}#fsimPainel select{font-size:16px}}'
  ].join('\n');
  document.head.appendChild(css);

  var btn=document.createElement('button');btn.id='fsimBtn';btn.type='button';btn.onclick=abrir;document.body.appendChild(btn);
  if(document.getElementById('flowPreviewFaixa'))document.documentElement.classList.add('fsim-faixa');
  /* o texto da faixa para antes do botão (que muda de largura com "Simulando: …") */
  function faixaAjusta(){var f=document.getElementById('flowPreviewFaixa');if(f)document.documentElement.style.setProperty('--fsim-pr',(btn.offsetWidth+16)+'px');}
  function selo(){var st=lerEstado();btn.classList.toggle('on',!!st);btn.textContent=st?'Simulando: '+rotulo(st):'Simular';btn.title=st?'Você está vendo o Flow como '+rotulo(st)+'. Clique para trocar ou voltar a dono.':'Simular outro perfil de usuário ou outro cenário de dados (só neste preview)';faixaAjusta();}
  window.addEventListener('resize',faixaAjusta);

  var rasc=null;   // escolha no painel antes de aplicar
  function abrir(){var st=lerEstado();rasc=st?JSON.parse(JSON.stringify(st)):{nivel:'dono',setores:[]};renderPainel(true);}
  function fechar(){['fsimBg','fsimPainel'].forEach(function(id){var e=document.getElementById(id);if(e)e.remove();});}

  function renderPainel(forcar){
    var p=document.getElementById('fsimPainel');if(!p&&!forcar)return;
    if(!rasc)rasc={nivel:'dono',setores:[]};
    if(!p){var bg=document.createElement('div');bg.id='fsimBg';bg.onclick=fechar;document.body.appendChild(bg);p=document.createElement('div');p.id='fsimPainel';p.setAttribute('role','dialog');document.body.appendChild(p);}
    var st=lerEstado();var nv=rasc.nivel;var N=NIVEIS[nv];
    var opts='<option value="dono"'+(nv==='dono'?' selected':'')+'>Dono (acesso total)</option>'+Object.keys(NIVEIS).map(function(k){return '<option value="'+k+'"'+(nv===k?' selected':'')+'>'+h(NIVEIS[k].label)+'</option>';}).join('');
    var multi=estMultiArm();
    var setoresHTML=(nv!=='dono'&&nv!=='admin')?'<div class="fs-t">Setores do membro</div>'+(multi?'<div class="fs-ck" id="fsimSetores">'+estArmazens().map(function(a){return '<label><input type="checkbox" data-setor="'+h(a.id)+'"'+((rasc.setores||[]).includes(a.id)?' checked':'')+'> '+h(a.nome)+'</label>';}).join('')+'</div>':'<div class="fs-d">Este restaurante tem um estoque só, então o setor não muda nada. Para testar setores, use o cenário "Restaurante com setores" abaixo.</div>'):'';
    var persHTML=nv==='personalizado'?'<div class="fs-t">Áreas</div><div class="fs-ck" id="fsimPerms">'+ACESSOS.map(function(a){return '<label><input type="checkbox" data-perm="'+a[0]+'"'+((rasc.permissoes||[]).includes(a[0])?' checked':'')+'> '+h(a[1])+'</label>';}).join('')+'</div>'+
      '<div class="fs-t">Permissões</div><div class="fs-ck" id="fsimSubs">'+ESTOQUE_SUBS.map(function(a){return '<label><input type="checkbox" data-sub="'+a[0]+'"'+(!rasc.sub||rasc.sub[a[0]]?' checked':'')+'> '+h(a[1])+'</label>';}).join('')+'</div>':'';
    p.innerHTML='<div class="fs-h"><b>Simular</b><button type="button" class="fs-x" aria-label="Fechar" id="fsimFechar">×</button></div><div class="fs-c">'+
      '<div class="fs-aviso">Nada aqui vai para o banco: tudo fica neste navegador.</div>'+
      '<button type="button" class="fs-btn pri" id="fsimUso" style="margin:0 0 6px">📈 Painel Lidera › Uso dos clientes</button>'+
      '<div class="fs-d" style="margin-top:0">Abre o painel da Lidera (clientes fictícios) direto na aba Uso. Link direto: <b>?painel=uso</b></div>'+
      '<div class="fs-d">Agora: <b>'+h(rotulo(st))+'</b></div>'+
      '<div class="fs-t">Perfil de quem está logado</div><select id="fsimNivel">'+opts+'</select>'+
      '<div class="fs-d">'+(nv==='dono'?'Dono do restaurante: vê tudo.':h(N?N.desc:''))+'</div>'+setoresHTML+persHTML+
      '<div class="fs-row"><button type="button" class="fs-btn pri" id="fsimAplicar">Aplicar perfil</button>'+(st?'<button type="button" class="fs-btn" id="fsimDono">Voltar a dono</button>':'')+'</div>'+
      '<div class="fs-ag">O perfil entra como um membro de teste na Equipe ("Simulação do preview") e passa pelo mesmo código do login de membro.</div>'+
      '<div class="fs-t">Cenários de dados</div>'+
      '<button type="button" class="fs-btn" id="fsimSetoresCen">Restaurante com setores<div class="fs-d" style="margin:2px 0 0">Cozinha, Pizzaria e Churrascaria, com produtos e preparados vinculados e saldo em cada um</div></button>'+
      '<button type="button" class="fs-btn" id="fsimPacotes">Produtos em pacote e caixa<div class="fs-d" style="margin:2px 0 0">Arroz em PCT, óleo em CX, refrigerante em FD e notas em CX para conferir</div></button>'+
      '<button type="button" class="fs-btn" id="fsimReceita8">Preparado com 8 ingredientes<div class="fs-d" style="margin:2px 0 0">Molho da casa com porção de 250 g, ovo em bandeja e azeite em garrafa, para o Quanto comprar</div></button>'+
      '<button type="button" class="fs-btn" id="fsimDiasFracos">Dias fracos no ponto de equilíbrio<div class="fs-d" style="margin:2px 0 0">Soma R$ 40 mil/mês de custo fixo fictício: segunda a quarta fecham abaixo do equilíbrio do dia</div></button>'+
      '<button type="button" class="fs-btn" id="fsimLidera">Painel Lidera (clientes fictícios)<div class="fs-d" style="margin:2px 0 0">Lista de clientes com logo ou iniciais, cabeçalho e Cadastro do cliente; enviar, trocar e remover logo. Recarregue a página para voltar ao app</div></button>'+
      '<div class="fs-t">Telas de senha</div>'+
      '<button type="button" class="fs-btn" id="fsimLogin">Tela de login<div class="fs-d" style="margin:2px 0 0">Entrar e Criar conta, com o olho para mostrar a senha. Sem banco, Entrar não entra de verdade. Recarregue a página para voltar ao app</div></button>'+
      '<button type="button" class="fs-btn" id="fsimNovaSenha">Definir nova senha<div class="fs-d" style="margin:2px 0 0">A tela que abre pelo link do e-mail, com os dois campos de senha. Recarregue a página para voltar ao app</div></button>'+
      '<div class="fs-t">Primeiro acesso</div>'+
      '<button type="button" class="fs-btn" id="fsimBoasVindas">Boas-vindas em 3 passos<div class="fs-d" style="margin:2px 0 0">A janela que abre sozinha uma vez por pessoa depois do login, só em conta nova. Aqui abre sempre; para ver a regra de verdade, use o endereço com ?contanova=1 (conta recém-criada: abre uma vez)</div></button>'+
      '<button type="button" class="fs-btn" id="fsimZerar">Zerar e recarregar demonstração</button>'+
      '<label class="fs-btn" style="display:block">Abrir um arquivo .json exportado<div class="fs-d" style="margin:2px 0 0">Só lê o arquivo escolhido, neste navegador. Nada é enviado. Nunca coloque esse arquivo no repositório.</div><input type="file" accept=".json,application/json" id="fsimArq" style="display:none"></label>'+
      '</div>';
    var q=function(id){return document.getElementById(id);};
    q('fsimFechar').onclick=fechar;
    q('fsimNivel').onchange=function(){var n=this.value;var N2=NIVEIS[n];lerChecks();var ant=rasc.nivel;rasc.nivel=n;
      if(n==='personalizado'){if(ant!=='personalizado'){var base=(ant&&ant!=='dono'&&NIVEIS[ant])||NIVEIS.gerente;rasc.permissoes=base.perms.slice();rasc.sub=subCompleto(base);}}
      else{delete rasc.permissoes;delete rasc.sub;}
      if(n!=='personalizado')rasc.setores=(N2&&N2.setorPrincipal)?[EST_ARM_PRINCIPAL]:[];   // setores recomeçam do padrão do nível
      renderPainel();};
    q('fsimAplicar').onclick=function(){lerChecks();
      if(rasc.nivel==='dono'){if(st)voltarDono();else fechar();return;}
      var m=membroDe(rasc);
      if(!m.permissoes.length){toast('Escolha ao menos uma área');return;}
      if(rasc.nivel!=='admin'&&m.permissoes.includes('estoque')&&estMultiArm()&&(m.sub.req_criar||m.sub.contagem||m.sub.posicao)&&!m.setores.length){toast('Escolha ao menos um setor (como no cadastro de membro)');return;}
      var novo={nivel:rasc.nivel,setores:m.setores.slice()};if(rasc.nivel==='personalizado'){novo.permissoes=m.permissoes.slice();novo.sub=Object.assign({},m.sub);}
      fechar();aplicar(novo);};
    if(q('fsimDono'))q('fsimDono').onclick=voltarDono;
    q('fsimSetoresCen').onclick=cenarioSetores;
    q('fsimPacotes').onclick=cenarioPacotes;
    q('fsimReceita8').onclick=cenarioReceita8;
    q('fsimDiasFracos').onclick=cenarioDiasFracos;
    q('fsimLidera').onclick=painelLidera;
    q('fsimUso').onclick=function(){painelLidera('uso');};
    q('fsimLogin').onclick=function(){fechar();telaLogin();};
    q('fsimNovaSenha').onclick=function(){fechar();telaNovaSenhaSim();};
    q('fsimBoasVindas').onclick=boasVindasSim;
    q('fsimZerar').onclick=zerarDemo;
    q('fsimArq').onchange=function(){carregarArquivo(this);};
  }
  function lerChecks(){
    var s=document.querySelectorAll('#fsimSetores input[data-setor]');if(s.length)rasc.setores=[].map.call([].filter.call(s,function(c){return c.checked;}),function(c){return c.dataset.setor;});
    var pm=document.querySelectorAll('#fsimPerms input[data-perm]');if(pm.length)rasc.permissoes=[].map.call([].filter.call(pm,function(c){return c.checked;}),function(c){return c.dataset.perm;});
    var sb2=document.querySelectorAll('#fsimSubs input[data-sub]');if(sb2.length)rasc.sub=Object.fromEntries([].map.call(sb2,function(c){return [c.dataset.sub,c.checked];}));
  }

  /* API para o teste automatizado (tools/smoke/simulacao.mjs) e para quem preferir o console */
  window.flowSim={aplicar:function(st){return aplicar(st);},dono:voltarDono,setores:cenarioSetores,pacotes:cenarioPacotes,receita8:cenarioReceita8,diasFracos:cenarioDiasFracos,painel:painelLidera,login:telaLogin,novaSenha:telaNovaSenhaSim,boasVindas:boasVindasSim,boasVindasLogin:boasVindasLogin,estado:lerEstado,abrir:abrir};

  // recarregou com uma simulação ligada: entra de novo como o membro de teste
  var st0=lerEstado();
  // o login de verdade abre a tela do endereço (#/…): o login simulado também, respeitando as permissões do perfil
  if(st0){try{if(typeof rotaLer==='function')ROTA_PEND={alvo:rotaLer(location.hash)};}catch(e){}}
  if(st0){if(entrar(st0))save();else desfazer('A simulação salva não abriu; voltando a dono');}
  selo();
  /* link direto: ?painel=uso (ou clientes, inicio, gestao; com &clientes=40 para uma carteira grande) abre o Painel Lidera de mentira; o parâmetro sai do endereço, para o Sair voltar ao app */
  (function(){var m=/[?&]painel=(uso|clientes|inicio|gestao|1)(?:&|$)/.exec(location.search);
    /* #417: o endereço do painel (#/painel/…) também abre o Painel Lidera de mentira (F5 e link colado), na tela do endereço */
    var h=typeof painelLer==='function'&&(painelLer(location.hash)||painelLer(PNL_HASH0));if(!m&&!h)return;
    try{var u=new URL(location.href);u.searchParams.delete('painel');history.replaceState(history.state,'',u.pathname+u.search+u.hash);}catch(e){}
    if(h&&typeof painelPendDoHash==='function'){painelPendDoHash();window.__fsimHash=true;}
    setTimeout(function(){painelLidera(m?(m[1]==='1'?'clientes':m[1]):'inicio');},300);})();
  // ?contanova=1: na 1ª visita troca a demonstração por uma conta recém-criada (emptyDB, só neste navegador)
  var CONTA_NOVA=/[?&]contanova=1(&|$)/.test(location.search);
  if(CONTA_NOVA){try{if(!localStorage.getItem('flow_preview_contanova')){DB=emptyDB();save();localStorage.setItem('flow_preview_contanova','1');renderFoot();go('dashboard');}}catch(e){console.warn('[preview] conta nova não abriu',e);}}
  // ?boasvindas=1 ou ?contanova=1: como se a pessoa tivesse acabado de entrar (só em conta nova; abre uma vez; recarregar não abre de novo)
  if(CONTA_NOVA||/[?&]boasvindas=1(&|$)/.test(location.search))setTimeout(boasVindasLogin,800);
})();
