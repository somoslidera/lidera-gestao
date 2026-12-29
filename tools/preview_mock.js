/* Restaurante fictício COMPLETO do PREVIEW (tools/preview_build.py injeta este arquivo só no _site/).
   O index.html de produção NÃO tem nada disto, e DEMO_SPECS/buildDemoDados (que também criam as demos de
   verdade no painel admin) não mudam. Na primeira visita ao preview, o preview_build.py monta a demo de
   sempre (buildDemoDados(DEMO_SPECS[0])) e chama flowPreviewMock.montar(), que completa essa demo com
   histórico desde janeiro (financeiro, folha e compras; o livro do estoque só nos últimos 3 meses): estoque pelo livro, fichas, financeiro, folha, buffet, desperdícios, checklists e
   notificações. Com ?demo=base o preview abre só a demo de sempre (os smokes antigos usam isso); com
   ?vazio=1, a base vazia. Com ?contagem=atrasada a última contagem física fica com 10 dias (alerta da Posição, #159).

   Regras:
   - Tudo determinístico: datas relativas a "hoje" e números de um gerador com semente fixa (nada de
     Math.random solto). Os ids (uid()) variam, os valores não.
   - Grava pelos caminhos oficiais do app: estMov / estEntradaDeLanc / estBaixaVendas / estProduzir /
     estTransferir / estPerdaDeDesp (saldo sempre pelo livro, via estAplicaSaldo), aplicarLiquidacoes,
     contasFixasMes (cópia de gerarRecorrentesMes) + syncContaLanc, revendaSync, notificar, chkBuildDefaults.
   - Só nomes inventados e genéricos (Colaborador 1, Sócio 1, Distribuidora Exemplo, Hortifrúti Demo…).
   - Toda tela nova traz aqui, no mesmo PR, os dados que a deixam visível no preview.
   - Mock que grava no DB espera o DB._previewMock: o DB é trocado depois que este arquivo carrega, e o que
     foi gravado antes some sem erro. Grave dentro de montar() (ou espere DB._previewMock), como o da NF-e. */
(function(){
  'use strict';
  if(typeof sb!=='undefined'&&sb)return;                       // nunca roda conectado a banco

  /* gerador com semente fixa (mulberry32) */
  function semente(s){return function(){s|=0;s=(s+0x6D2B79F5)|0;var t=Math.imul(s^(s>>>15),1|s);t=(t+Math.imul(t^(t>>>7),61|t))^t;return ((t^(t>>>14))>>>0)/4294967296;};}
  function r2(v){return Math.round((+v||0)*100)/100;}
  function r3(v){return Math.round((+v||0)*1000)/1000;}

  var FORN={atac:'Atacado Exemplo',acou:'Açougue Demo',hort:'Hortifrúti Demo',lat:'Laticínios Exemplo',dist:'Distribuidora Exemplo',emb:'Embalagens Demo',pesc:'Pescados Demo'};
  /* fornecedor: dia(s) da semana da entrega (0=dom), dias de cobertura, condição de pagamento */
  var ROTA={atac:{dias:[2],cob:12,pag:{parcelas:2},bol:true},acou:{dias:[1,4],cob:6,pag:{dias:21},bol:true},hort:{dias:[2,5],cob:6,pag:null},
    lat:{dias:[3],cob:10,pag:{dias:14},bol:false},dist:{dias:[4],cob:11,pag:{dias:28},bol:true},emb:{dias:[1],cob:18,pag:{dias:28},bol:false},pesc:{dias:[3],cob:10,pag:{dias:7},bol:false}};

  /* produtos novos: chave, nome, categoria, unidade, preço, fornecedor, subcategoria do DRE, [embalagem, qtd] */
  var NOVOS=[
    ['acucar','Açúcar refinado','Grãos','kg',4.6,'atac','Mercearia'],
    ['sal','Sal refinado','Temperos','kg',2.3,'atac','Temperos'],
    ['farinha','Farinha de trigo','Grãos','kg',4.9,'atac','Mercearia',['PCT',5]],
    ['macarrao','Macarrão espaguete','Grãos','kg',7.4,'atac','Mercearia',['PCT',0.5]],
    ['farofa','Farinha de mandioca','Grãos','kg',8.9,'atac','Mercearia'],
    ['extrato','Extrato de tomate','Molhos','kg',11.5,'atac','Molhos'],
    ['leitecond','Leite condensado','Mercearia','kg',19.8,'atac','Mercearia',['CX',7.9]],
    ['cafe','Café torrado e moído','Mercearia','kg',38,'atac','Mercearia',['PCT',0.5]],
    ['ovos','Ovos brancos','Proteínas','un',0.79,'atac','Proteína - Aves',['CX',30]],
    ['linguica','Linguiça toscana','Proteínas','kg',24.9,'acou','Proteína - Suína'],
    ['costela','Costela bovina','Proteínas','kg',29.9,'acou','Proteína - Bovina'],
    ['bacon','Bacon em cubos','Proteínas','kg',33.9,'acou','Proteína - Suína'],
    ['tilapia','Filé de tilápia','Proteínas','kg',44.9,'pesc','Proteína - Frutos do Mar'],
    ['cebola','Cebola','Hortifruti','kg',4.9,'hort','Hortifruti'],
    ['alho','Alho descascado','Temperos','kg',29.9,'hort','Temperos'],
    ['alface','Alface crespa','Hortifruti','un',3.2,'hort','Hortifruti'],
    ['cenoura','Cenoura','Hortifruti','kg',4.8,'hort','Hortifruti'],
    ['limao','Limão taiti','Hortifruti','kg',5.9,'hort','Hortifruti'],
    ['cheiro','Cheiro-verde (maço)','Hortifruti','un',2.5,'hort','Hortifruti'],
    ['laranja','Laranja pera','Hortifruti','kg',3.9,'hort','Hortifruti'],
    ['manteiga','Manteiga','Frios e Laticínios','kg',46.9,'lat','Laticínios'],
    ['leite','Leite integral','Frios e Laticínios','L',5.3,'lat','Laticínios',['CX',12]],
    ['parmesao','Queijo parmesão','Frios e Laticínios','kg',64,'lat','Laticínios'],
    ['creme','Creme de leite','Frios e Laticínios','kg',17.9,'lat','Laticínios'],
    ['agua','Água mineral 500 ml','Bebidas','un',1.35,'dist','Bebidas',['FD',12]],
    ['cerveja','Cerveja long neck 355 ml','Bebidas','un',4.9,'dist','Bebidas',['CX',24]],
    ['marmitex','Marmitex nº 8 com tampa','Embalagens','un',1.3,'emb','Embalagens',['PCT',100]]
  ];
  /* produtos da demo de sempre: como achar, subcategoria certa, fornecedor e embalagem */
  var DA_BASE=[['arroz',/^arroz/i,'Grãos','atac',['PCT',5]],['feijao',/^feij/i,'Grãos','atac'],['contra',/contrafil/i,'Proteína - Bovina','acou'],['frango',/frango/i,'Proteína - Aves','acou'],
    ['batata',/batata/i,'Hortifruti','hort'],['tomate',/^tomate/i,'Hortifruti','hort'],['oleo',/óleo/i,'Óleos','atac',['CX',18]],['queijo',/mussarela/i,'Laticínios','lat'],['refri',/refrigerante/i,'Bebidas','dist',['FD',12]]];

  /* fichas novas: nome, categoria, preço balcão, iFood, delivery próprio, [[chave, qtd na unidade-base]], vendas por semana, extra */
  var FICHAS=[
    ['Prato executivo de frango','Prato Principal',32.9,38.9,35.9,[['arroz',150],['feijao',80],['frango',180],['alface',0.2],['tomate',40],['oleo',10],['sal',3]],140],
    ['Feijoada completa','Prato Principal',39.9,46.9,42.9,[['feijoada',400],['arroz',120],['farofa',40],['laranja',80]],70],
    ['Bife à parmegiana','Prato Principal',44.9,52.9,48.9,[['contra',180],['ovos',1],['farinha',30],['queijo',60],['molho',120],['oleo',40],['arroz',120],['batata',150]],60],
    ['Espaguete ao sugo','Massas',29.9,35.9,32.9,[['macarrao',130],['molho',180],['parmesao',15],['manteiga',10]],50],
    ['Tilápia grelhada com legumes','Prato Principal',42.9,49.9,46.9,[['tilapia',200],['cenoura',80],['batata',100],['manteiga',15],['limao',20],['arroz',120],['sal',3]],45],
    ['Marmita do dia','Delivery',24.9,29.9,26.9,[['arroz',150],['feijao',90],['frango',120],['batata',80],['oleo',15],['cenoura',30],['vinagrete',60],['marmitex',1]],120,{emb:0}],
    ['Pudim de leite','Sobremesa',12.9,15.9,13.9,[['leitecond',80],['leite',80],['ovos',1],['acucar',25]],80],
    ['Suco de laranja 400 ml','Bebidas',9.9,12.9,10.9,[['laranja',600],['acucar',20]],150],
    ['Café expresso','Bebidas',5.5,0,0,[['cafe',8],['acucar',5]],300]
  ];
  var VENDAS_BASE={'Arroz branco':220,'Feijão preto':170,'Contrafilé grelhado':125,'Estrogonofe de frango':160,'Batata frita':180};
  var REVENDA=[['refri',7,200],['cerveja',12.9,120],['agua',5,160]];   // chave, preço, vendas por semana

  function montar(){
    if(typeof DB==='undefined'||!DB||!DB.insumos)return false;
    var R=semente(20261127);
    var rnd=function(a,b){return a+(b-a)*R();};
    var HOJE=hojeISO();
    var dow=function(iso){return new Date(iso+'T12:00:00').getDay();};
    var ymDe=function(iso){return iso.slice(0,7);};
    var fimDoMes=function(ym){var p=ym.split('-');return ym+'-'+pad2(new Date(+p[0],+p[1],0).getDate());};
    var ymSoma=function(ym,n){var p=ym.split('-');var d=new Date(+p[0],+p[1]-1+n,1);return d.getFullYear()+'-'+pad2(d.getMonth()+1);};
    /* histórico desde janeiro do ano corrente (no mínimo 3 meses, para o começo do ano não abrir vazio) */
    var YM=ymDe(HOJE),YM0=YM.slice(0,4)+'-01';if(YM0>ymSoma(YM,-2))YM0=ymSoma(YM,-2);
    var INI=YM0+'-01';
    /* o livro do estoque (kardex) é detalhado só nos últimos 3 meses: antes disso, as compras entram só no financeiro.
       Com o ano inteiro no livro, o JSON passa de 4,5 MB e encosta no limite do localStorage (~5 MB, menor no iPhone). */
    var EST_INI=ymSoma(YM,-2)+'-01';if(EST_INI<INI)EST_INI=INI;
    var MESES=[];for(var ymI=YM0;ymI<=YM;ymI=ymSoma(ymI,1))MESES.push(ymI);
    var horaDe=function(n){return pad2(8+(n%10))+':'+pad2((n*17)%60);};
    var emISO=function(iso,hh){return new Date(iso+'T'+(hh||'10:00')+':00').toISOString();};

    try{normData();}catch(e){}
    DB._previewMock=1;
    DB.conta=DB.conta||{};DB.conta.nome='Sócio 1';DB.conta.restaurante='Lidera Food';
    /* logo fictícia (#154): aparece no rodapé do menu e no topo das folhas impressas */
    DB.conta.logo='data:image/svg+xml,'+encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 160 64"><rect width="160" height="64" rx="10" fill="#1D3573"/><text x="80" y="41" text-anchor="middle" font-family="Inter,Arial,sans-serif" font-size="26" font-weight="700" fill="#fff">Demo</text></svg>');
    var f=DB.fin;
    /* ---------- base: tira o que a demo simples tinha só no mês atual (o histórico é refeito aqui) ---------- */
    DB.lancamentos=[];DB.desperdicios=[];DB.cmvRegistros=[];DB.estoqueMov=[];DB.contagens=[];DB.vendasBaixa=[];DB.producoes=[];DB.transferencias=[];DB.requisicoes=[];DB.notificacoes=[];
    f.contasPagar=[];f.contasReceber=[];f.recGerados={};
    f.servicoRepassePct=85;                                      // Parâmetros › Estoque e PDV › taxa de serviço repassada (padrão 90; 85 mostra um valor próprio)
    f.diasTrabalho=[0,1,2,3,4,5,6];                              // self-service aberto todos os dias (almoço)
    f.fornecedores=Object.keys(FORN).map(function(k){return {id:'forn-'+k,nome:FORN[k],contato:''};});
    f.canais=[{id:'ifood',nome:'iFood',taxa:27,mix:8},{id:'proprio',nome:'Delivery próprio',taxa:0,mix:4}];
    f.meios=[{id:'mrPix',nome:'PIX',tipo:'PIX',taxa:0,prazo:0},{id:'mrCred',nome:'Cartão de Crédito',tipo:'Crédito',taxa:3.2,prazo:30},{id:'mrDeb',nome:'Cartão de Débito',tipo:'Débito',taxa:1.99,prazo:1},
      {id:'mrDin',nome:'Dinheiro',tipo:'Dinheiro',taxa:0,prazo:0},{id:'mrVR',nome:'Cartão Alimentação',tipo:'Voucher',taxa:5.5,prazo:30},{id:'mrIfood',nome:'iFood',tipo:'Crédito',taxa:3.5,regra:'semanal',diaSemana:3,corte:7}];
    try{sincronizarMeios();}catch(e){}
    f.contasBancarias=[{id:'cb-principal',nome:'Conta corrente (banco exemplo)',saldo:38500}];
    /* armazéns: principal, Produção (a cozinha que produz os preparados) e Bar; bebidas entram direto no Bar */
    f.armazens=[{id:EST_ARM_PRINCIPAL,nome:'Estoque principal'},{id:'producao',nome:'Produção',producao:true},{id:'bar',nome:'Bar'}];
    catEntradaMap()[catSetorKey('CMV','Bebidas')]='bar';
    catSetoresMap()[catSetorKey('CMV','Bebidas')]=['bar'];
    /* #134: lista longa em Produtos → ≡ Categorias e em Fornecedores e condições, para a busca e o filtro "Só marcadas" terem o que mostrar.
       Subcategorias novas sem produto; as do Bar só se somam a Bebidas (o Bar já era configurado), então nenhum setor passa a ver outra coisa. */
    var cmvCat=DB.categorias&&DB.categorias.CMV;
    if(cmvCat){['Destilados','Vinhos','Gelo','Cafés e chás','Padaria','Doces e sobremesas','Frutas','Massas frescas','Pescados congelados','Conservas','Descartáveis de cozinha','Sucos e polpas'].forEach(function(s){if(cmvCat.subs.indexOf(s)<0)cmvCat.subs.push(s);});
      ['Destilados','Vinhos','Gelo','Cafés e chás'].forEach(function(s){catSetoresMap()[catSetorKey('CMV',s)]=['bar'];});}
    /* mais 3 setores, como nos restaurantes de verdade (a matriz de Categorias com 5 colunas). Sem saldo próprio.
       A Confeitaria só recebe subcategorias novas, sem produto; Cozinha quente e Salão ficam sem vínculo (veem o que não é de outro setor). */
    f.armazens.push({id:'cozinha-quente',nome:'Cozinha quente'},{id:'confeitaria',nome:'Confeitaria'},{id:'salao',nome:'Salão'});
    if(cmvCat)['Doces e sobremesas','Padaria','Massas frescas'].forEach(function(s){catSetoresMap()[catSetorKey('CMV',s)]=['confeitaria'];});
    ['Bebidas Exemplo','Frigorífico Demo','Padaria Exemplo','Café Demo','Congelados Exemplo','Descartáveis Demo','Limpeza Exemplo','Gás Demo','Vinhos Exemplo','Gelo Demo','Polpas Exemplo','Massas Demo','Conservas Exemplo'].forEach(function(n,k){
      f.fornecedores.push({id:'forn-x'+(k+1),nome:n,contato:'',condN:k%3===0?2:0,condIv:k%3===0?'30':undefined});});

    /* ---------- produtos ---------- */
    var K={};
    DA_BASE.forEach(function(b){var ins=Object.values(DB.insumos).find(function(i){return i.tipo!=='preparado'&&b[1].test(i.nome||'');});if(!ins)return;K[b[0]]=ins;
      ins.sub=b[2];ins.fornecedor=FORN[b[3]];ins._f=b[3];if(b[4]){ins.embNome=b[4][0];ins.embQtd=b[4][1];}});
    NOVOS.forEach(function(a){var id='mock-'+a[0];var ins={id:id,nome:a[1],cat:a[2],grupo:'CMV',sub:a[6],tipo:'pronto',uni:a[3],preco:a[4],qtd:1,fornecedor:FORN[a[5]],_f:a[5]};
      if(a[7]){ins.embNome=a[7][0];ins.embQtd=a[7][1];}DB.insumos[id]=ins;K[a[0]]=ins;});
    var C=function(k){return K[k]&&K[k].id;};
    /* preparados: estrogonofe (já existia) vira subproduto; feijoada com 9 ingredientes; molho; vinagrete (não estocável) */
    var est=Object.values(DB.insumos).find(function(i){return i.tipo==='preparado'&&/estrogonofe/i.test(i.nome||'');});
    if(est){Object.assign(est,{estocavel:true,porcaoBase:220,porcaoNome:'porção',rendimento:3000,uni:'g',comps:[[C('frango'),1300],[C('creme'),400],[C('cebola'),180],[C('tomate'),200],[C('oleo'),60],[C('sal'),18]]});K.estrog=est;}
    var prep=function(id,nome,cat,sub,uni,rend,comps,extra){var p=Object.assign({id:id,nome:nome,cat:cat,grupo:'CMV',sub:sub,tipo:'preparado',uni:uni,rendimento:rend,comps:comps.map(function(c){return [C(c[0]),c[1]];}).filter(function(c){return c[0];}),fornecedor:'',modoPreparo:[],utensilios:'',tempoPreparo:''},extra||{});DB.insumos[id]=p;return p;};
    K.feijoada=prep('mock-feijoada','Feijoada (base)','Molhos','Grãos','kg',12,[['feijao',2500],['linguica',1500],['costela',2000],['bacon',600],['cebola',500],['alho',120],['oleo',150],['sal',60],['cheiro',4]],{estocavel:true,porcaoBase:400,porcaoNome:'porção',tempoPreparo:'3 h'});
    K.molho=prep('mock-molho','Molho de tomate da casa','Molhos','Molhos','kg',5,[['tomate',4000],['extrato',800],['cebola',400],['alho',60],['oleo',100],['sal',30],['acucar',40]],{estocavel:true,porcaoBase:150,porcaoNome:'concha',tempoPreparo:'1 h'});
    K.maminha=prep('mock-maminha','Maminha porção 360 g','Carnes','Carnes','un',10,[['frango',3600]],{estocavel:true,unG:360});
    K.vinagrete=prep('mock-vinagrete','Vinagrete','Molhos','Hortifruti','g',900,[['tomate',500],['cebola',250],['cheiro',1],['limao',150]]);
    /* setores com produtos ligados (#130): as subcategorias de comida ficam na Produção e as Bebidas no Bar;
       laranja, limão e açúcar vão para os dois (sucos e drinques), pelo "Disponível nos setores" do produto */
    Object.values(DB.insumos).forEach(function(i){if(i.tipo==='preparado')return;var k=catSetorKey(i.grupo||'CMV',i.sub||i.cat||'');if(k!==catSetorKey('CMV','Bebidas'))catSetoresMap()[k]=['producao'];});
    ['laranja','limao','acucar'].forEach(function(k){if(K[k])K[k].setores=['producao','bar'];});

    /* ---------- fichas ---------- */
    var semana={};   // fichaId -> pratos por semana (antes da escala)
    /* pratos do buffet (da demo de sempre): o preço da porção é o peso dela ao preço do quilo do buffet */
    var kgBuffet=+((DB.buffet||{}).precoVendaKg)||45.9;
    Object.values(DB.fichas).forEach(function(fi){if(!VENDAS_BASE[fi.nome])return;semana[fi.id]=VENDAS_BASE[fi.nome];fi.precos=Object.assign({},fi.precos||{});
      var g=(fi.comps||[]).reduce(function(t,c){var i=DB.insumos[c[0]];return t+((i&&(BASE[i.uni]==='g'||BASE[i.uni]==='ml'))?(+c[1]||0):0);},0);
      if(g>0)fi.precoVenda=r2(g/1000*kgBuffet);});
    FICHAS.forEach(function(a,i){var id='mock-ficha-'+(i+1);var x=a[7]||{};
      DB.fichas[id]={id:id,nome:a[0],cat:a[1],porcoes:1,custoEmbalagem:x.emb!=null?x.emb:(a[3]?1.1:0),precoVenda:a[2],precoIfood:a[3]||0,precos:a[3]?{ifood:a[3],proprio:a[4]}:{},vendasMes:0,tempoPreparo:12,utensilios:'',modoPreparo:[],padraoFinalizacao:'',comps:a[5].map(function(c){return [C(c[0]),c[1]];}).filter(function(c){return c[0];})};
      semana[id]=a[6];});
    /* fotos fictícias (#58): ilustração em SVG de um prato visto de cima, gerada aqui (sem arquivo nem internet). Uma parte das fichas
       fica sem foto, para a grade mostrar os dois casos: foto e placeholder pela categoria. */
    var fotoPrato=function(fundo,borda,itens){var svg='<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 320 200"><rect width="320" height="200" fill="'+fundo+'"/>'
      +'<ellipse cx="160" cy="108" rx="104" ry="86" fill="rgba(0,0,0,.14)"/><circle cx="160" cy="100" r="88" fill="#fbfaf6"/><circle cx="160" cy="100" r="88" fill="none" stroke="'+borda+'" stroke-width="5"/><circle cx="160" cy="100" r="66" fill="#f1eee6"/>'
      +itens.map(function(c){return '<circle cx="'+c[0]+'" cy="'+c[1]+'" r="'+c[2]+'" fill="'+c[3]+'"/>';}).join('')+'</svg>';
      return 'data:image/svg+xml;charset=utf-8,'+encodeURIComponent(svg);};
    var FOTOS={1:fotoPrato('#6b4a2f','#d8cbb5',[[132,88,30,'#f7f3e8'],[176,80,24,'#5a2e1b'],[170,120,26,'#d9a441'],[136,126,12,'#4f8a3a'],[150,132,8,'#c0392b']]),
      2:fotoPrato('#3d2a1e','#c9b79c',[[160,100,46,'#2b1a14'],[146,90,12,'#7a3b22'],[176,108,10,'#a0522d'],[120,70,14,'#f7f3e8'],[204,128,12,'#e8a23a']]),
      3:fotoPrato('#7a2f22','#e2d4bd',[[152,96,44,'#c4502e'],[150,92,30,'#f2d36b'],[200,128,18,'#e7c26a'],[116,124,16,'#f7f3e8']]),
      4:fotoPrato('#8c3b2a','#e9dcc6',[[160,100,50,'#e8c46a'],[160,100,34,'#c8402a'],[148,92,6,'#f6f0d8'],[172,108,6,'#f6f0d8'],[160,84,5,'#3f7d2c']]),
      7:fotoPrato('#5e3a5a','#efe3cf',[[160,100,46,'#e8b96a'],[160,100,30,'#c98a3a'],[160,100,12,'#8a4b1c']]),
      8:fotoPrato('#2f5d3a','#f3e9d2',[[160,100,40,'#f39c1f'],[160,100,30,'#f7b84a'],[188,72,10,'#3f7d2c']])};
    Object.keys(FOTOS).forEach(function(n){var fi=DB.fichas['mock-ficha-'+n];if(fi)fi.foto=FOTOS[n];});
    if(K.feijoada)K.feijoada.foto=fotoPrato('#3d2a1e','#c9b79c',[[160,100,56,'#2b1a14'],[140,86,14,'#7a3b22'],[182,112,12,'#a0522d'],[170,80,8,'#5b3a24']]);
    /* página do prato (#58, 2ª parte): descrição (anotação interna da cozinha), modo de preparo e finalização em um prato e num preparado */
    (function(){var bp=DB.fichas['mock-ficha-3'];if(bp){bp.descricao='Prato da casa. O molho vai por cima só na hora de servir, para o empanado não amolecer.';bp.utensilios='Frigideira funda, travessa de inox';
      bp.modoPreparo=['Bater o bife até ficar com 1 cm.','Empanar: farinha, ovo e farinha de novo.','Fritar a 170 °C até dourar dos dois lados.','Cobrir com o molho e o queijo e gratinar por 4 minutos.'];bp.padraoFinalizacao='Arroz à esquerda, batata à direita e o bife no centro do prato.';}
      if(K.feijoada){K.feijoada.descricao='Base da feijoada de sábado. Deixar o feijão de molho na véspera.';K.feijoada.modoPreparo=['Dessalgar as carnes por 12 horas, trocando a água 3 vezes.','Cozinhar o feijão com as carnes na pressão por 40 minutos.','Refogar cebola e alho no óleo e juntar ao feijão.'];}})();
    REVENDA.forEach(function(rv){var ins=K[rv[0]];if(!ins)return;ins.revenda=true;var fi=revendaSync(ins);if(!fi)return;fi.precoVenda=rv[1];fi.cat='Bebidas';fi.armVenda='bar';semana[fi.id]=rv[2];});
    /* bebidas sem ingrediente ligado a setor (#144): sem setor escolhido, aparecem na previsão de TODOS os setores da Nova requisição.
       Para escolher o setor na ficha (campo Setor) ou em lote (Fichas › ⋯ › Setor em lote). Sem vendas: não mexem no DRE. */
    [['mock-bebida-vinho','Taça de vinho tinto',24.9],['mock-bebida-cachaca','Dose de cachaça',12.9],['mock-bebida-drink','Drinque da casa',22.9]].forEach(function(b){
      DB.fichas[b[0]]={id:b[0],nome:b[1],cat:'Bebidas',porcoes:1,custoEmbalagem:0,precoVenda:b[2],precoIfood:0,precos:{},vendasMes:0,tempoPreparo:2,utensilios:'',modoPreparo:[],padraoFinalizacao:'',comps:[],armVenda:'bar'};});
    /* escala: o consumo pelas fichas fica perto de 31% da receita (CMV) */
    var RECEITA_DIA=5450,FATOR_DIA=[1.3,0.82,0.9,0.95,1.0,1.1,1.22];
    var custoPrato=function(fi){var acc=estExplodir(fi,1);var s=0;Object.keys(acc).forEach(function(id){var i=DB.insumos[id];if(!i)return;s+=acc[id]*(i.tipo==='preparado'?estCustoAtual(i):custoUnitCompra(i));});return s;};
    var vSemana=0;Object.keys(semana).forEach(function(id){vSemana+=semana[id]*custoPrato(DB.fichas[id]);});
    var escala=vSemana>0?(RECEITA_DIA*7.29*0.33)/vSemana:1;
    Object.keys(semana).forEach(function(id){semana[id]=Math.max(1,Math.round(semana[id]*escala));DB.fichas[id].vendasMes=Math.round(semana[id]*4.3);});

    /* consumo diário previsto de cada produto (venda direta + o que as produções gastam), na unidade dele */
    var uso={};
    var somaUso=function(acc,mult){Object.keys(acc).forEach(function(id){uso[id]=(uso[id]||0)+acc[id]*mult;});};
    Object.keys(semana).forEach(function(id){somaUso(estExplodir(DB.fichas[id],semana[id]/7),1);});
    ['estrog','feijoada','molho'].forEach(function(k){var s=K[k];if(!s||!uso[s.id])return;estReceitaPara(s,uso[s.id]).forEach(function(x){uso[x.insumoId]=(uso[x.insumoId]||0)+x.q;});});

    /* ideal e crítico, em números redondos como alguém digitaria */
    var redondo=function(v,i){if(i.uni==='un'||v>=10)return Math.ceil(v);if(i.tipo==='preparado'&&i.uni==='g')return Math.ceil(v/100)*100;return Math.ceil(v*2)/2;};
    Object.values(DB.insumos).forEach(function(i){if(!estEstocavel(i)||!uso[i.id])return;var r=ROTA[i._f];var cob=r?r.cob:4;
      i.estoqueMin=redondo(Math.max(1,uso[i.id]*cob),i);i.estoqueCrit=redondo(Math.max(0.5,uso[i.id]*cob*0.35),i);});
    /* alguns com o ponto de pedido alto (sempre aparecem na Lista de Compras) e dois que zeram na contagem de hoje */
    ['acucar','ovos','parmesao','cenoura','cerveja','linguica'].forEach(function(k){var i=K[k];if(i&&i.estoqueMin)i.estoqueCrit=redondo(i.estoqueMin*0.92,i);});
    /* mínimo de alta temporada (#355) em alguns: com o modo ligado na Lista de Compras, eles entram antes e pedem mais */
    ['cerveja','arroz','feijao','oleo','linguica','camarao'].forEach(function(k){var i=K[k];if(i&&i.estoqueMin&&i.tipo!=='preparado')i.estoqueMinAlta=redondo(i.estoqueMin*2,i);});
    var ZERA=['alface','cheiro'];
    /* produção sai em lotes: a compra cobre também um lote inteiro do que vai para os preparados */
    var LOTE={},porLote={};
    ['estrog','feijoada','molho'].forEach(function(k){var s=K[k];if(!s||!uso[s.id])return;var lote=(+s.rendimento||1);LOTE[k]=Math.max(lote,Math.ceil(uso[s.id]*5/lote)*lote);
      estReceitaPara(s,LOTE[k]).forEach(function(x){porLote[x.insumoId]=(porLote[x.insumoId]||0)+x.q*1.05;});});

    /* ---------- livro: saldo inicial (implantação) ---------- */
    var D0=diasSoma(EST_INI,-1);
    Object.values(DB.insumos).forEach(function(i){if(!estEstocavel(i)||!uso[i.id]||i.tipo==='preparado')return;var r=ROTA[i._f];var q=r3(uso[i.id]*(r?r.cob:4)*rnd(0.6,0.9));if(i.uni==='un')q=Math.ceil(q);
      estMov('ajuste',i.id,0,{delta:q,custo:custoUnitCompra(i),arm:estArmEntradaDe(i),data:D0,hora:'07:30',origem:'manual',motivo:'Saldo inicial',obs:'implantação do estoque'});});
    estMov('ajuste','mock-maminha',0,{delta:50,custo:estCustoAtual(K.maminha),arm:EST_ARM_PRINCIPAL,data:D0,hora:'07:30',origem:'manual',motivo:'Saldo inicial',obs:'implantação do estoque'});
    ['estrog','feijoada','molho'].forEach(function(k){var s=K[k];if(!s||!uso[s.id])return;var q=r3(uso[s.id]*2);estMov('ajuste',s.id,0,{delta:q,custo:estCustoAtual(s),arm:EST_ARM_PRINCIPAL,data:D0,hora:'07:30',origem:'manual',motivo:'Saldo inicial',obs:'implantação do estoque'});});

    var valorEstoque=function(){var s=0;Object.values(DB.insumos).forEach(function(i){if(!estEstocavel(i))return;s+=(+i.estoqueAtual||0)*estCustoAtual(i);});return r2(s);};
    var eiMes={};eiMes[YM0]=valorEstoque();

    /* ---------- helpers do financeiro ---------- */
    var nfSeq={atac:48110,acou:7302,hort:2210,lat:15540,dist:88021,emb:3305,pesc:941};
    var linhaBoleto=function(){var d='';for(var k=0;k<44;k++)d+=Math.floor(R()*10);return '99990.'+d.slice(0,5)+' '+d.slice(5,10)+'.'+d.slice(10,16)+' '+d.slice(16,21)+'.'+d.slice(21,27)+' '+d.slice(27,28)+' '+d.slice(28,42);};
    var vencidasPagar=0;
    var baixaLiq=function(l,podeVencer){(l.liquidacoes||[]).forEach(function(q){if(q.data<=HOJE){
      if(podeVencer&&vencidasPagar<3&&q.data>=diasSoma(HOJE,-6)&&q.data<HOJE){vencidasPagar++;return;}   // poucas contas vencidas, recentes
      q.pago=true;q.pagoEm=q.data;}});};
    var despesa=function(data,g,sub,desc,valor,forma){if(data>HOJE||!(valor>0))return null;var l={id:uid(),data:data,grupo:g,sub:sub,descricao:desc,valor:r2(valor),forma:forma||'PIX',fornecedor:''};DB.lancamentos.push(l);return l;};

    var precoHoje=function(i,data){var dias=gpDias(EST_INI,data)||0;var base=+i._p0||+i.preco||0;return r2(base*(1+dias*0.0006)*rnd(0.97,1.03));};
    Object.values(DB.insumos).forEach(function(i){if(i.tipo!=='preparado')i._p0=custoUnitCompra(i);});
    var tomateSobe=null;   // a última compra do tomate veio bem mais cara ("Preço subiu" na Posição)
    var ultimaHort=null;for(var dd=HOJE;dd>=diasSoma(HOJE,-6);dd=diasSoma(dd,-1)){if(ROTA.hort.dias.indexOf(dow(dd))>=0){ultimaHort=dd;break;}}
    var limaoCx=false;

    /* compra antes do livro do estoque: só o lançamento (CMV, boleto, preço), sem entrada no kardex */
    function comprarSoFin(data,fk){var r=ROTA[fk];
      var cond=r.pag?(r.pag.parcelas?{parcelas:r.pag.parcelas}:{vencimento:diasSoma(data,r.pag.dias)}):null;var nf=null;
      Object.values(DB.insumos).forEach(function(i){if(i._f!==fk||!uso[i.id]||i.tipo==='preparado')return;
        var q=uso[i.id]*r.cob*rnd(0.5,0.68)+(porLote[i.id]||0)*0.2;/* calibrado: CMV perto dos meses com livro (~30%) */q=i.uni==='un'?Math.ceil(q):Math.ceil(q*2)/2;var emb=insEmb(i);var nEmb=null;if(emb){nEmb=Math.max(1,Math.ceil(q/emb.qtd-1e-9));q=r3(nEmb*emb.qtd);}
        if(!(q>0))return;if(!nf){nfSeq[fk]++;nf=String(nfSeq[fk]);}
        var pu=precoHoje(i,data);var l={id:uid(),data:data,grupo:'CMV',sub:i.sub||i.cat||'',descricao:i.nome,valor:r2(pu*q),insumoId:i.id,qtd:emb?nEmb:q,uni:emb?emb.nome:i.uni,forma:cond?'Boleto':'PIX',fornecedor:FORN[fk],nfe:nf};
        if(cond)aplicarLiquidacoes(l,cond);if(r.bol)(l.liquidacoes||[]).forEach(function(x){x.bol={linha:linhaBoleto(),em:data,por:'Colaborador 7'};});
        baixaLiq(l,false);DB.lancamentos.push(l);});}

    function comprar(data,fk){var r=ROTA[fk];var itens=[];
      Object.values(DB.insumos).forEach(function(i){if(i._f!==fk||!uso[i.id])return;
        var tem=estSaldoArm(i,estArmEntradaDe(i));   // o saldo de onde a compra entra (a sobra da requisição fica na Produção e não serve para o principal) (#106)
        if(i===K.linguica&&data>diasSoma(HOJE,-3)&&tem>uso[i.id]*4)return;   // a última compra da linguiça está a caminho (marcada como comprada), se o saldo aguenta até ela chegar
        var alvo=uso[i.id]*r.cob+(porLote[i.id]||0);var falta=alvo-tem;if(falta<uso[i.id]*0.8)return;
        var q=i.uni==='un'?Math.ceil(falta):Math.ceil(falta*2)/2;var emb=insEmb(i);var nEmb=null;if(emb){nEmb=Math.max(1,Math.ceil(q/emb.qtd-1e-9));q=r3(nEmb*emb.qtd);}
        itens.push({i:i,q:q,nEmb:nEmb,emb:emb});});
      if(!itens.length)return;
      nfSeq[fk]++;var nf=String(nfSeq[fk]);var forn=FORN[fk];var cond=r.pag?(r.pag.parcelas?{parcelas:r.pag.parcelas}:{vencimento:diasSoma(data,r.pag.dias)}):null;
      itens.forEach(function(it){var i=it.i;var pu=precoHoje(i,data);
        if(i===K.tomate&&data===ultimaHort){pu=r2(pu*1.6);tomateSobe=pu;}
        var valor=r2(pu*it.q);
        var l={id:uid(),data:data,grupo:'CMV',sub:i.sub||i.cat||'',descricao:i.nome,valor:valor,insumoId:i.id,qtd:it.emb?it.nEmb:it.q,uni:it.emb?it.emb.nome:i.uni,forma:cond?'Boleto':'PIX',fornecedor:forn,nfe:nf};
        if(cond)aplicarLiquidacoes(l,cond);
        if(r.bol)(l.liquidacoes||[]).forEach(function(q){q.bol={linha:linhaBoleto(),em:data,por:'Colaborador 7'};});
        baixaLiq(l,!!cond);
        DB.lancamentos.push(l);
        estEntradaDeLanc(l,i,it.q,valor);          // a entrada vai pelo livro ANTES de atualizar o preço
        i.preco=pu;i.qtd=1;});
      if(fk==='hort'&&data===ultimaHort&&!limaoCx&&K.limao){limaoCx=true;   // chegou em CX e o limão não tem embalagem: "Conferir embalagem"
        DB.lancamentos.push({id:uid(),data:data,grupo:'CMV',sub:'Hortifruti',descricao:'LIMAO TAHITI CX',valor:58,insumoId:K.limao.id,qtd:1,uni:'CX',forma:'PIX',fornecedor:forn,nfe:nf});}
    }

    /* produção: requisição da Produção (sai do principal, entra na Produção) e produção que volta ao principal */
    var reqN=0;
    function produzir(data,k){var s=K[k];if(!s||!uso[s.id])return;var saldo=estSaldoArm(s,EST_ARM_PRINCIPAL);if(saldo>uso[s.id]*4.5)return;   // a venda entra no livro com até 4 dias de atraso (quarta e domingo): o saldo tem de cobrir isso (#106)
      var qtd=LOTE[k];
      var comps=estReceitaPara(s,qtd);
      var itensReq=comps.map(function(c){var i=DB.insumos[c.insumoId];var q=c.q*1.05;q=i&&i.uni==='un'?Math.ceil(q):r3(q);return {insumoId:c.insumoId,qtd:q,entregue:q};});
      reqN++;var hh=horaDe(reqN);
      var req={id:uid(),data:data,turno:'dia',de:EST_ARM_PRINCIPAL,para:'producao',status:'retirada',pratos:[],itens:itensReq,obs:'Produção de '+s.nome,criadoEm:emISO(data,'07:'+pad2(reqN%50)),
        enviadaEm:emISO(data,'07:'+pad2(reqN%50+5)),separadoPor:'Colaborador 7',prontaEm:emISO(data,'08:00'),retiradaEm:emISO(data,'08:20'),concluidoPor:'Colaborador 7',por:'Colaborador 1',transfId:''};
      var t=estTransferir(data,EST_ARM_PRINCIPAL,'producao',itensReq.map(function(x){return {insumoId:x.insumoId,q:x.qtd};}),'Requisição do dia',{origem:'requisicao',reqId:req.id});
      if(t)req.transfId=t.id;DB.requisicoes.push(req);
      var p=estProduzir({subId:s.id,qtd:qtd,data:data,armDe:'producao',armPara:EST_ARM_PRINCIPAL,comps:comps,obs:'',por:'Colaborador 2',esperado:qtd});
      void p;void hh;}

    var ultBaixa=D0;
    function baixar(data){var dias=gpDias(ultBaixa,data)||1;ultBaixa=data;
      var itens=Object.keys(semana).map(function(id){return {fichaId:id,qtd:Math.max(0,Math.round(semana[id]*dias/7*rnd(0.92,1.08)))};}).filter(function(x){return x.qtd>0;});
      estBaixaVendas(data,itens,'Vendas do PDV ('+dias+' dia'+(dias>1?'s':'')+')',{origem:'manual'});}

    var MOTIVOS=[['tomate','Maturação/perda','Descarte',3],['alface','Murchou','Descarte',6],['contra','Ponto passado no buffet','Descarte',2.2],['frango','Sobra do buffet','Descarte',2.5],['estrog','Sobra do buffet','Descarte',1800],['batata','Brotou','Descarte',4],['leite','Vencido','Descarte',3]];
    var despN=0;
    function desperdicio(data){var m=MOTIVOS[despN%MOTIVOS.length];despN++;var i=K[m[0]];if(!i)return;var qtd=r3(m[3]*rnd(0.7,1.2));if(i.uni==='un')qtd=Math.max(1,Math.round(qtd));
      var cu=estCustoAtual(i);var dz={id:uid(),data:data,tipo:'insumo',refId:i.id,nome:i.nome,qtd:qtd,unidade:i.uni,custoUnit:r2(cu),custoTotal:r2(qtd*cu),motivo:m[1],responsavel:'Colaborador '+(1+despN%3),acao:m[2]};
      DB.desperdicios.push(dz);estPerdaDeDesp(dz);}

    function contagem(data,parcial){var itens=[],nao=[];var arm=EST_ARM_PRINCIPAL;
      Object.values(DB.insumos).forEach(function(i){if(!estEstocavel(i)||!uso[i.id])return;var teo=r3(estSaldoArm(i,arm));
        var ehZera=parcial&&ZERA.some(function(k){return K[k]===i;});
        if(parcial&&!ehZera&&R()<0.25){if(teo>0)nao.push({insumoId:i.id,teorico:teo,trat:'mantido'});return;}
        if(teo<=0&&!ehZera)return;
        var cont=ehZera?0:r3(teo*rnd(0.955,1.01));if(i.uni==='un'||(i.tipo!=='preparado'&&insEmb(i)&&i.uni==='un'))cont=Math.round(cont);
        var dif=r3(cont-teo),cu=estCustoAtual(i),it={insumoId:i.id,teorico:teo,contado:cont,dif:dif,valorDif:r2(dif*cu)};if(parcial)it.valorCont=r2(cont*cu);itens.push(it);});
      var c={id:uid(),data:data,arm:arm,itens:itens,obs:parcial?'Contagem de hoje (parte do estoque)':'Contagem de fim de mês',totalDif:r2(itens.reduce(function(s,x){return s+x.valorDif;},0)),por:'Colaborador 7',em:emISO(data,parcial?'09:40':'16:30')};
      if(nao.length)c.naoContados=nao;
      /* a de hoje já guarda o total contado (como o app salva desde 04/12/2026); a de fim do mês passado fica sem, e a lista mostra a estimativa com "~" */
      if(parcial)c.totalCont=r2(itens.reduce(function(s,x){return s+(x.valorCont||0);},0));
      itens.forEach(function(x){if(x.dif)estMov('ajuste',x.insumoId,0,{delta:x.dif,arm:arm,origem:'contagem',refId:c.id,data:data,hora:parcial?'09:40':'16:30',motivo:'Contagem física',obs:x.dif<0?'faltou na contagem':'sobrou na contagem'});});
      DB.contagens.push(c);return c;}

    /* forma Boleto na lista de formas (só de pagar): sem ela o preview não deixa escolher Boleto em Lançar nota (#312) */
    DB.formasPagamento=DB.formasPagamento||[];if(!DB.formasPagamento.some(function(x){return /^boleto/i.test(x);}))DB.formasPagamento.push('Boleto');
    DB.formasLado=DB.formasLado||{};if(!DB.formasLado.boleto)DB.formasLado.boleto='pagar';

    /* ---------- custos fixos (viram contas a pagar todo mês) ---------- */
    f.custosFixos=(f.custosFixos||[]).map(function(c){return Object.assign(c,{desde:YM0});});
    [['Internet e telefone',189,'Utilidades','Telefonia / Internet',8],['Dedetização',280,'Terceiros','Limpeza / Higiene',12],['Sistema do PDV',199,'Terceiros','Informática / TI',5],['IPTU (parcela)',420,'Despesas Prediais','IPTU',20]]
      .forEach(function(a,i){f.custosFixos.push({id:'mock-cf-'+(i+1),nome:a[0],valor:a[1],grupo:a[2],sub:a[3],diaVenc:a[4],desde:YM0,forma:'Boleto'});});

    /* contas CUSTO FIXO de cada mês da Demo, no mesmo formato (e com as mesmas chaves recGerados) de gerarRecorrentesMes: com Custos Fixos
       religado (CUSTOS_FIXOS_ARQUIVADO=false), o app acha o mês atual já gerado e não duplica. */
    function contasFixasMes(ym){f.contasPagar=f.contasPagar||[];f.recGerados=f.recGerados||{};var last=new Date(+ym.slice(0,4),+ym.slice(5,7),0).getDate();
      (f.custosFixos||[]).forEach(function(c){var src='cf_'+c.id,k=src+'|'+ym;if(!(c.diaVenc>0)||f.recGerados[k]||(c.desde&&ym<c.desde)||(c.ate&&ym>c.ate))return;
        f.contasPagar.push({id:uid(),descricao:c.nome||'Custo fixo',grupo:c.grupo||'Despesas Gerais',sub:c.sub||'',vencimento:ym+'-'+pad2(Math.min(last,Math.max(1,c.diaVenc))),valor:c.valor||0,pago:false,fromRec:src,mesRef:ym,forma:c.forma||''});
        f.recGerados[k]=true;});}

    /* ---------- folha: 8 colaboradores CLT + sócio ---------- */
    var CARGOS=[['Cozinheiro(a) chefe','Cozinha',3800],['Cozinheiro(a)','Cozinha',2900],['Auxiliar de cozinha','Cozinha',2200],['Auxiliar de cozinha','Cozinha',2100],['Atendente de caixa','Salão',2050],['Garçom / garçonete','Salão',2150],['Estoquista','Estoque',2350],['Auxiliar de limpeza','Apoio',1850]];
    f.funcionarios=CARGOS.map(function(a,i){var fu=demoFunc('Colaborador '+(i+1),a[0],a[2]);fu.id='mock-func-'+(i+1);fu.categoria=a[1];fu.vt=220;fu.desde=YM0;fu.freq='mensal';fu.forma='PIX';fu.pagosMes={};return fu;});
    var socio=demoFunc('Sócio 1','Sócio-administrador',8000,'Sócio');socio.id='mock-func-socio';socio.desde=YM0;socio.freq='mensal';socio.forma='PIX';socio.pagosMes={};f.funcionarios.push(socio);
    function folhaMes(ym){f.funcionarios.forEach(function(fu,ix){var data=ym+'-05';if(data>HOJE)return;if(ym===YM&&ix===4)return;   // um pagamento do mês ainda em aberto
      var m=custoFuncionario(fu,ym);fu.pagosMes[ym]=true;
      DB.lancamentos.push({id:uid(),fromFunc:'fn_'+fu.id+'|'+ym,data:data,grupo:'Mão-de-Obra',sub:fu.regime==='Sócio'?'Pró-labore':'Salários',descricao:fu.nome+' · líquido',valor:r2(m.liquido),forma:'PIX'});
      funcDespItens(fu,ym).forEach(function(it){if(!it.on||!(it.v>0))return;var d=it.k==='vt'?ym+'-05':ym+'-20';if(d>HOJE)return;
        DB.lancamentos.push({id:uid(),fromFunc:funcDespKey(fu,ym,it.k),data:d,grupo:it.g,sub:it.s,descricao:it.nome+' · '+fu.nome+' · '+ymLabel(ym),valor:it.v,forma:'PIX',fornecedor:''});});});}

    /* ---------- simulação dia a dia ---------- */
    var receitaMes={};
    var MIX=[['mrPix',0.28],['mrCred',0.30],['mrDeb',0.17],['mrDin',0.08],['mrVR',0.07],['mrIfood',0.10]];
    var mesAtual=null;
    for(var d=INI;d<=HOJE;d=diasSoma(d,1)){
      var ym=ymDe(d),w=dow(d);
      if(ym!==mesAtual){mesAtual=ym;eiMes[ym]=eiMes[ym]!=null?eiMes[ym]:valorEstoque();
        contasFixasMes(ym);(f.contasPagar||[]).forEach(function(c){if(c.mesRef===ym&&/Energia|Água|Gás/.test(c.descricao||''))c.valor=r2(c.valor*rnd(0.92,1.1));});
        folhaMes(ym);}
      /* receita do dia, um lançamento por meio */
      var mesIdx=MESES.indexOf(ym);var tot=RECEITA_DIA*FATOR_DIA[w]*(1+0.015*mesIdx)*rnd(0.9,1.1);receitaMes[ym]=(receitaMes[ym]||0)+tot;
      MIX.forEach(function(mx){var m=meioPorId(mx[0]);if(!m)return;var v=r2(tot*mx[1]*rnd(0.85,1.15));
        var l={id:uid(),data:d,grupo:'Receita',sub:m.nome,descricao:'Vendas · '+m.nome,valor:v,forma:m.nome,meioId:m.id,fornecedor:''};aplicarLiquidacoes(l,{});
        (l.liquidacoes||[]).forEach(function(q){if(q.data<=HOJE&&!(m.id==='mrIfood'&&q.data>=diasSoma(HOJE,-7)&&q.data<HOJE)){q.pago=true;q.pagoEm=q.data;}});
        DB.lancamentos.push(l);});
      /* compras do dia */
      var noLivro=d>=EST_INI;
      Object.keys(ROTA).forEach(function(fk){if(ROTA[fk].dias.indexOf(w)>=0&&(fk!=='emb'||gpDias(INI,d)%14<7))(noLivro?comprar:comprarSoFin)(d,fk);});
      /* produção, vendas, perdas (só no período do livro) */
      if(noLivro){['feijoada','molho','estrog'].forEach(function(k){produzir(d,k);});
        if(w===3||w===0||d===HOJE)baixar(d);
        if(gpDias(INI,d)%9===4||d===HOJE||(d===diasSoma(HOJE,-1)&&ymDe(d)===YM))desperdicio(d);}   // hoje e ontem (se for do mesmo mês) sempre têm desperdício: a tela é do mês atual e não pode abrir vazia no dia 1º (#106)
      /* despesas variáveis */
      var dia=+d.slice(8,10);
      if(dia===20)despesa(d,'Impostos','Simples Nacional','DAS Simples Nacional',(receitaMes[ymSoma(ym,-1)]||RECEITA_DIA*30)*0.062,'Boleto');
      if(dia===3)despesa(d,'Publicidade','Marketing Digital','Agência de marketing digital',2800);
      if(dia===15)despesa(d,'Publicidade','Publicidade e Propaganda','Impulsionamento nas redes',r2(rnd(800,1100)));
      if(dia===6||dia===21)despesa(d,'Materiais','Material de Limpeza','Material de limpeza',r2(rnd(420,780)));
      if(dia===12)despesa(d,'Materiais','Material de Cozinha','Utensílios de cozinha',r2(rnd(250,420)));
      if(dia===9)despesa(d,'Despesas Prediais','Manutenção Predial','Manutenção da coifa',r2(rnd(380,620)));
      if(dia===17)despesa(d,'Despesas Gerais','Manutenção Geral','Conserto de equipamento',r2(rnd(600,1400)));
      if(dia===25)despesa(d,'Despesas Gerais','Despesas Diversas','Pequenas despesas do mês',r2(rnd(200,380)),'Dinheiro');
      if(dia===10)despesa(d,'Despesas Gerais','Associações / Sindicatos','Contribuição sindical patronal',120,'Boleto');
      if(dia===28)despesa(d,'Despesas Financeiras','Tarifas Bancárias','Tarifas do banco',r2(rnd(120,160)),'Débito em conta');
      if(w===6)despesa(d,'Terceiros','Motoboy / Delivery','Motoboys da semana',r2(rnd(560,720)));
      /* contas fixas que vencem hoje: pagas no dia (sobram as que ainda vão vencer e uma vencida) */
      (f.contasPagar||[]).forEach(function(c){if(c.vencimento===d&&!c.pago){if(ym===YM&&/Internet/.test(c.descricao||'')&&d<HOJE&&d>=diasSoma(HOJE,-10))return;if(d<=HOJE){c.pago=true;syncContaLanc('contasPagar',c);}}});
      /* fim de mês: contagem e Controle de CMV */
      if(d===fimDoMes(ym)&&d<HOJE&&d<diasSoma(EST_INI,-1)){var e0=valorEstoque();   // antes do livro: Controle de CMV sem contagem
        var compras0=DB.lancamentos.filter(function(l){return l.grupo==='CMV'&&ymDe(l.data)===ym;}).reduce(function(s,l){return s+(+l.valor||0);},0);
        DB.cmvRegistros.push({id:'mock-cmv-'+ym,data:d,ei:eiMes[ym],compras:r2(compras0),ef:e0,vendas:r2(receitaMes[ym])});eiMes[ymSoma(ym,1)]=e0;}
      if(d===fimDoMes(ym)&&d<HOJE&&d>=diasSoma(EST_INI,-1)){contagem(d,false);
        var compras=DB.lancamentos.filter(function(l){return l.grupo==='CMV'&&ymDe(l.data)===ym;}).reduce(function(s,l){return s+(+l.valor||0);},0);
        var ef=valorEstoque();DB.cmvRegistros.push({id:'mock-cmv-'+ym,data:d,ei:eiMes[ym],compras:r2(compras),ef:ef,vendas:r2(receitaMes[ym])});eiMes[ymSoma(ym,1)]=ef;}
    }
    /* #180: o dia 10 do mês passado tem 3 contagens parciais (por categoria) do mesmo armazém, sem ajuste de saldo: a lista da Contagem física mostra UMA linha do dia, com as parciais ao abrir (um item repetido em duas parciais vale o da última). Fica fora do fim de mês, então não mexe no CMV real dos períodos. */
    (function(){var d=ymSoma(YM,-1)+'-10';if(d<EST_INI||d>=HOJE)return;var arm=EST_ARM_PRINCIPAL;
      var its=Object.values(DB.insumos).filter(function(i){return estEstocavel(i)&&uso[i.id]&&r3(estSaldoArm(i,arm))>0;}).slice(0,9);
      [its.slice(0,3),its.slice(3,6),its.slice(5,9)].forEach(function(grp,k){var itens=grp.map(function(i){var t=r3(estSaldoArm(i,arm));return {insumoId:i.id,teorico:t,contado:t,dif:0,valorDif:0,valorCont:r2(t*estCustoAtual(i))};});
        var fora=its.filter(function(i){return !grp.some(function(g){return g===i;});}).slice(0,1).map(function(i){return {insumoId:i.id,teorico:r3(estSaldoArm(i,arm)),trat:'mantido'};});
        DB.contagens.push({id:uid(),data:d,arm:arm,itens:itens,naoContados:fora,obs:'Parcial '+(k+1)+' do dia (categoria)',totalDif:0,totalCont:r2(itens.reduce(function(s,x){return s+x.valorCont;},0)),por:'Colaborador '+(k+3),em:emISO(d,pad2(8+k)+':15')});});})();
    contagem(HOJE,true);   // contagem de hoje: parte do estoque, com itens não contados (mantidos) e dois zerados
    /* #159: com ?contagem=atrasada a última contagem física tem 10 dias (prazo é 7): a faixa da Posição mostra "contagem atrasada: há 10 dias".
       Sem o parâmetro nada muda (a contagem é de hoje). Toda contagem mais nova que isso (a de hoje e, nos primeiros dias do mês, a de fim do mês passado) volta para essa data, com os ajustes dela; o resto do restaurante fica igual. */
    if(typeof location!=='undefined'&&/[?&]contagem=atrasada(&|$)/.test(location.search)){var dAtr=diasSoma(HOJE,-10);
      DB.contagens.forEach(function(c){if(c.data<=dAtr||c.data>HOJE)return;c.data=dAtr;c.em=emISO(dAtr,'09:40');
        (DB.estoqueMov||[]).forEach(function(m){if(m.origem==='contagem'&&m.refId===c.id)m.data=dAtr;});});}
    /* #151: o mês de hoje também tem as duas contagens do CMV real (a inicial é a de fim do mês passado, a final é a de hoje),
       para o card CMV do Dashboard (Mês atual) mostrar o Real com as datas. Sem sorteio: não muda o resto do restaurante. */
    (function(){var co=DB.lancamentos.filter(function(l){return l.grupo==='CMV'&&ymDe(l.data)===YM&&l.data<=HOJE;}).reduce(function(s,l){return s+(+l.valor||0);},0);
      if(!DB.cmvRegistros.some(function(r){return r.data===HOJE;}))DB.cmvRegistros.push({id:'mock-cmv-'+YM,data:HOJE,de:YM+'-01',ei:eiMes[YM],compras:r2(co),ef:valorEstoque(),vendas:r2(receitaMes[YM])});})();
    /* #151: caso SEM a contagem de fechamento: o 1º mês do histórico ficou "em andamento" (só o estoque inicial).
       No Dashboard, Selecionar período… nesse mês mostra "falta a contagem de fechamento"; no Controle de CMV, o aviso âmbar. */
    DB.cmvRegistros.forEach(function(r){if(r.id==='mock-cmv-'+YM0){r.de=YM0+'-01';r.ef=0;r.compras=0;r.vendas=0;}});

    /* ---------- metas de faturamento ---------- */
    /* o mês de hoje fica SEM meta: ao abrir o Dashboard (ou Parâmetros › Metas) o Flow repete a do mês anterior com a marca "repetida de" (#136) */
    MESES.forEach(function(ym,i){if(ym===YM)return;var base=RECEITA_DIA*30.4*(1+0.015*i);var cfg=metasAno(ym.slice(0,4));
      cfg.meses[ym]={minimo:Math.round(base*0.92/1000)*1000,realista:Math.round(base*1.02/1000)*1000,desafiador:Math.round(base*1.12/1000)*1000};});

    /* ---------- contas a receber ---------- */
    f.contasReceber=[
      {id:'mock-cr-1',descricao:'Evento corporativo · Empresa Exemplo',grupo:'Receita',sub:'Outras Receitas',vencimento:diasSoma(HOJE,12),valor:4800,recebido:false,forma:'PIX'},
      {id:'mock-cr-2',descricao:'Convênio de refeições · Empresa Demo',grupo:'Receita',sub:'Outras Receitas',vencimento:diasSoma(HOJE,-4),valor:3250,recebido:false,forma:'Boleto'},
      {id:'mock-cr-3',descricao:'Festa de aniversário (buffet fechado)',grupo:'Receita',sub:'Outras Receitas',vencimento:diasSoma(HOJE,-15),valor:2100,recebido:true,forma:'PIX'}];
    f.contasReceber.forEach(function(c){if(c.recebido)syncContaLanc('contasReceber',c);});

    /* ---------- notas lançadas pelo fiscal aguardando o financeiro definir o pagamento (#135: contador em Contas a Pagar no menu).
       Sem produto vinculado (não mexem no estoque); a primeira tem 2 itens da mesma NF e conta como 1 nota ---------- */
    [['mock-pp-1',diasSoma(HOJE,-1),'Embalagens','Sacola kraft média',86.4,FORN.emb,'7101'],['mock-pp-2',diasSoma(HOJE,-1),'Embalagens','Pote com tampa 500 ml',64.9,FORN.emb,'7101'],
     ['mock-pp-3',diasSoma(HOJE,-3),'Mercearia','Guardanapo de papel',42.5,FORN.atac,'8820']].forEach(function(a){
      DB.lancamentos.push({id:a[0],data:a[1],grupo:'CMV',sub:a[2],descricao:a[3],valor:a[4],forma:'',fornecedor:a[5],nfe:a[6],pagtoPendente:true});});

    /* ---------- parcela sem data (#279): compra em 2 parcelas, a 2ª sem vencimento. Aparece no Fluxo de Caixa como "sem data" pendente,
       com aviso. Valores redondos e sem produto vinculado: não mexe no estoque. ---------- */
    DB.lancamentos.push({id:'mock-sd-1',data:diasSoma(HOJE,-2),grupo:'CMV',sub:'Mercearia',descricao:'Compra com parcela sem data',valor:80,forma:'Boleto',fornecedor:FORN.atac,nfe:'9901',
      liquidacoes:[{data:diasSoma(HOJE,12),valor:40,pago:false},{valor:40,pago:false}]});

    /* ---------- porcionados abaixo do mínimo (#128): mais 3 bases da produção sem saldo, para a tabela "Porcionados abaixo do mínimo"
       da Lista de Compras ter várias linhas (porções e equivalente em kg). Só cadastro e mínimo: nenhum movimento no livro. ---------- */
    [['mock-porc-arroz','Arroz branco (base)','Grãos',3,[['arroz',1200],['oleo',40],['sal',20]],150,'porção',4.5],
     ['mock-porc-pure','Purê de batata','Hortifruti',2,[['batata',1800],['sal',15]],120,'porção',2.4],
     ['mock-porc-farofa','Farofa da casa','Grãos',1,[['farofa',900],['sal',10]],50,'colher',1]].forEach(function(a){
      var p=prep(a[0],a[1],'Molhos',a[2],'kg',a[3],a[4],{estocavel:true,porcaoBase:a[5],porcaoNome:a[6],tempoPreparo:'40 min'});p.estoqueMin=a[7];});

    /* ---------- estoque: comprado aguardando chegada, requisições abertas ---------- */
    if(K.linguica)K.linguica.compra={status:'comprado',qtd:r3(K.linguica.estoqueMin||10),fornecedor:FORN.acou,previsao:diasSoma(HOJE,2),em:emISO(HOJE,'08:15'),por:'Colaborador 7'};
    /* lista de compras: um produto acima do ideal adicionado por causa de uma reserva e um que a pessoa decidiu não comprar */
    try{var LI=estoqueItens().filter(function(x){return x.ins.tipo!=='preparado'&&!x.ins.compra;});
      var acima=LI.filter(function(x){return x.min>0&&x.atual>=x.min&&x.custo>0;})[0];
      if(acima)acima.ins.lcIncluir={qtd:r3(Math.max(1,acima.min)),manual:true,obs:'Reserva de 40 pessoas no sábado',em:emISO(HOJE,'09:10'),por:'Colaborador 7'};
      var pul=LI.filter(function(x){return x.comprar&&!(x.crit>0&&x.atual<=x.crit)&&(!acima||x.ins!==acima.ins);})[0];
      if(pul)pul.ins.lcPular={saldo:r3(pul.atual),critico:false,em:emISO(HOJE,'09:12'),por:'Colaborador 7'};}catch(e){}
    var reqHoje=function(id,para,status,itens,extra){var r=Object.assign({id:id,data:HOJE,turno:'dia',de:EST_ARM_PRINCIPAL,para:para,status:status,pratos:[],itens:itens.filter(function(x){return x.insumoId;}),obs:'',criadoEm:emISO(HOJE,'07:40'),transfId:'',por:'Colaborador 1'},extra||{});DB.requisicoes.push(r);return r;};
    reqHoje('mock-req-1','producao','solicitada',[{insumoId:C('tomate'),qtd:6},{insumoId:C('cebola'),qtd:3},{insumoId:C('frango'),qtd:8},{insumoId:C('creme'),qtd:2}],{enviadaEm:emISO(HOJE,'07:45'),obs:'Para o almoço'});
    reqHoje('mock-req-2','bar','pronta',[{insumoId:C('laranja'),qtd:10},{insumoId:C('limao'),qtd:2},{insumoId:C('acucar'),qtd:2}],{enviadaEm:emISO(HOJE,'07:50'),separandoEm:emISO(HOJE,'08:05'),prontaEm:emISO(HOJE,'08:25'),separadoPor:'Colaborador 7',por:'Colaborador 6'});
    reqHoje('mock-req-3','producao','aberta',[{insumoId:C('feijao'),qtd:5},{insumoId:C('linguica'),qtd:3}],{obs:'Rascunho para amanhã'});
    /* ordens de produção (#126) em vários status: Estoque › Produção abre com cartões e o "Produção e porcionamento" mostra
       só os preparados com ordem aberta (o molho fica só com uma ordem cancelada, para o "Mostrar todos" trazer mais um).
       Só o registro da ordem: nada passa pelo livro aqui (as produções ligadas são as que o histórico acima já gravou). */
    try{var ultProd=function(k){var s=K[k];if(!s)return null;return DB.producoes.filter(function(p){return p.subId===s.id;}).sort(function(x,y){return (y.data||'').localeCompare(x.data||'');})[0]||null;};
      var opIt=function(k,porcoes,prod){var s=K[k];if(!s)return null;var pz=prepPorcao(s);var q=pz?r3(porcoes*pz.base/(TO_BASE[s.uni]||1)):r3(porcoes);
        return {subId:s.id,uni:s.uni,qtdUni:prod?r3(Math.max(q,+prod.qtd||0)):q,produzido:prod?r3(+prod.qtd||0):0,producoes:prod?[prod.id]:[]};};
      var opNova=function(id,data,status,itens,extra){var o=Object.assign({id:id,data:data,para:'producao',status:status,itens:itens.filter(Boolean),obs:'',criadoEm:emISO(data,'07:10'),por:'Colaborador 2',reqId:''},extra||{});
        DB.ordensProducao.push(o);return o;};
      DB.ordensProducao=[];
      var pE=ultProd('estrog'),pF=ultProd('feijoada');
      if(pE)opNova('mock-op-1',pE.data,'concluida',[opIt('estrog',0,pE)],{obs:'Reposição da semana',concluidaEm:emISO(pE.data,'15:00')});
      opNova('mock-op-2',diasSoma(HOJE,-5),'cancelada',[opIt('molho',30)],{obs:'Evento adiado'});
      if(pF){var itF=opIt('feijoada',Math.ceil((+pF.qtd||0)/0.4)+20,pF);opNova('mock-op-3',diasSoma(HOJE,-1),'producao',[itF,opIt('estrog',25)],{obs:'Feijoada de sábado'});}
      /* #127: a Nº 4 pede 200 porções de estrogonofe (44 kg), perto da média das produções do histórico (45 kg): "Registrar produzido"
         grava em 1 passo; digitar 440000 g (um zero a mais) mostra o aviso de fora da média e pede a 2ª confirmação. */
      opNova('mock-op-4',HOJE,'requisitada',[opIt('estrog',200)],{reqId:'mock-req-1',obs:'Almoço de hoje'});
      opNova('mock-op-5',diasSoma(HOJE,1),'aberta',[opIt('feijoada',30),opIt('estrog',20)],{obs:'Produção de amanhã',criadoEm:emISO(HOJE,'10:30')});
      /* #249: ordem antiga gravada quando a feijoada contava em unidade (it.uni 'un'); hoje ela conta em kg. A Produção e porcionamento
         mostra "Revise a ordem" na feijoada e não soma essa quantidade; abrir a Nº 6 mostra o aviso no item. */
      if(K.feijoada)opNova('mock-op-6',diasSoma(HOJE,-8),'aberta',[{subId:K.feijoada.id,uni:'un',qtdUni:120,produzido:0,producoes:[]}],{obs:'Ordem de antes da troca de unidade',criadoEm:emISO(diasSoma(HOJE,-8),'09:00')});}catch(e){}

    /* ---------- equipe com acesso ---------- */
    var subDe=function(N){return Object.fromEntries(ESTOQUE_SUBS.map(function(a){return [a[0],N&&N.sub?!!N.sub[a[0]]:true];}));};
    [['mock-m-1','Colaborador 1','gerente',[]],['mock-m-2','Colaborador 2','producao',['producao']],['mock-m-3','Colaborador 7','estoquista',[EST_ARM_PRINCIPAL]]].forEach(function(a){var nivel=NIVEIS[a[2]]?a[2]:'gerente';var N=NIVEIS[nivel];
      DB.equipe=(DB.equipe||[]).filter(function(m){return m.id!==a[0];});
      DB.equipe.push({id:a[0],nome:a[1],email:a[0]+'@restaurante-demo.invalid',senha:'',nivel:nivel,permissoes:N.perms.slice(),setores:a[3].slice(),sub:subDe(N)});});

    /* ---------- logo fictícia (#79): aparece no rodapé do menu e em Configurações → Conta ---------- */
    DB.conta.logo='data:image/svg+xml,'+encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" rx="14" fill="#1D3573"/><circle cx="32" cy="30" r="15" fill="none" stroke="#A48A57" stroke-width="4"/><path d="M24 30h16M32 22v16" stroke="#F2F2F2" stroke-width="4" stroke-linecap="round"/><text x="32" y="58" font-family="Arial" font-size="8" font-weight="700" fill="#F2F2F2" text-anchor="middle">DEMO</text></svg>');
    /* ---------- dados do negócio (#104): Configurações → Dados do negócio abre preenchido. Só as chaves da antiga anamnese;
       não roda o espelho em Custos Fixos, para não mudar os números do financeiro do preview ---------- */
    DB.conta.whatsapp='51 90000-0000';DB.conta.tipoNegocio='Buffet / por quilo';
    f.imovel={aluguel:6500,iptuAnual:5040};
    f.utilidades={energia:2800,agua:650,internet:189,telefone:0,alarme:120,seguranca:0};
    f.servicosRec={dedetizacao:280,lixo:150,limpeza:380};
    f.operacionais={gas:1200,oleo:450,descartaveis:600};
    f.servicosMensais=[{id:'mock-sm-1',desc:'Manutenção das câmaras frias',valor:250}];
    f.equipamentos=[{id:'mock-eq-1',nome:'Forno combinado',valorPago:38000,vidaUtilAnos:8},{id:'mock-eq-2',nome:'Câmara fria',valorPago:22000,vidaUtilAnos:10}];
    f.sistemas={software:199,contabil:900,aluguelMaquininha:120};
    f.veiculos=[{id:'mock-ve-1',nome:'Utilitário de entregas',parcela:1450,ipvaAnual:1800,seguroAnual:2400,combustivel:900}];
    f.marketing={agencia:1200,canais:[{id:'mock-mk-1',nome:'Meta Ads',valor:800},{id:'mock-mk-2',nome:'Google Ads',valor:400}],brindeUnit:3.5,brindeQtd:60};
    f.marketplaces=[{id:'mock-mp-1',plataforma:'iFood',mensalidade:130,comissao:27,pctVendas:22}];
    f.operadorasCartao=[{id:'mock-op-1',operadora:'Maquininha 1',taxaDebito:1.4,taxaCredito:3.1}];
    /* ---------- buffet: os últimos 21 dias, hoje incluído (o mapa já vem da demo) ---------- */
    var bf=DB.buffet||{};var kg=+bf.precoVendaKg||45.9;
    if((bf.cubas||[]).length){DB.buffetDias={};for(var k=20;k>=0;k--){var iso=diasSoma(HOJE,-k);var cons=0;
      var itens=bf.cubas.map(function(c,i){var a=+c.pesoKg||0,nr=(i+k)%3,v=((i+k)%4===0)?+(a*0.15).toFixed(1):'',dc=((i*3+k)%5===0)?+(a*0.1).toFixed(1):'';cons+=a*(1+nr)-(+v||0)-(+dc||0);
        return {id:'mock-bd-'+k+'-'+i,c:c.id,f:c.fichaId,n:'',a:a,r:Array(nr).fill(a),v:v,d:dc};});
      var kgV=+(cons*rnd(0.9,0.97)).toFixed(1);DB.buffetDias[iso]={itens:itens,pk:kg,kgV:kgV,pes:Math.round(kgV/0.48),eq:+(cons*0.04).toFixed(1),vnd:+(kgV*kg*rnd(1.0,1.06)).toFixed(2)};}}

    /* ---------- checklists (folha do mês) e notificações ---------- */
    try{DB.checklists=chkBuildDefaults();DB.checklistReg={};
      DB.checklists.slice(0,3).forEach(function(cl,ci){for(var k=12;k>=1;k--){var dia=diasSoma(HOJE,-k);var reg=chkReg(cl.id,dia);
        (cl.secoes||[]).forEach(function(s){(s.tarefas||[]).forEach(function(t,ti){var x=R();reg.st[t.id]=x<0.86?'ok':x<0.93?'in':'no';void ti;});});void ci;}});}catch(e){}
    var notif=function(alvo,titulo,texto,quando,extra){var n=notificar(alvo,titulo,texto,extra||{});if(n){n.criadoEm=quando;n.por=n.por||'Colaborador 7';}};
    notif({perm:'req_separar'},'Requisição nova: Produção','4 item(ns) · '+fmtDataBR(HOJE)+' · pedido por Colaborador 1',emISO(HOJE,'07:45'),{rota:'estoque',tab:'requisicoes',reqId:'mock-req-1'});
    notif({setor:'bar'},'Requisição pronta para retirada: Bar','3 item(ns) separados por Colaborador 7',emISO(HOJE,'08:25'),{rota:'estoque',tab:'requisicoes',reqId:'mock-req-2'});
    notif({perm:'compras'},'Linguiça toscana marcada como comprada','Chega em '+fmtDataBR(diasSoma(HOJE,2)),emISO(HOJE,'08:15'),{rota:'estoque',tab:'compras'});
    notif({admin:true},'Contagem salva com divergência','Contagem de hoje · itens não contados mantidos',emISO(HOJE,'09:40'),{rota:'estoque',tab:'contar'});
    notif({perm:'financeiro'},'Contas vencidas','Há boletos de fornecedor vencidos nos últimos dias',emISO(diasSoma(HOJE,-1),'18:00'),{rota:'financeiro',tab:'pagar'});

    /* #152: produto com embalagem lembrada (pacote com 12 un), no fim para não mexer na sequência dos números acima */
    guaranaLata();

    /* #187: quem lançou cada movimentação (coluna "Por" e filtro em Movimentações). O saldo inicial fica sem autor, como os
       movimentos de antes da mudança ("—"); contagem com o estoquista, produção com o chefe da produção, baixa por vendas com o
       gerente; o resto com o dono. Mais 1 movimentação desfeita hoje, para a tabela "Desfeitas no mês". */
    (DB.estoqueMov||[]).forEach(function(m){delete m.porId;
      if(m.motivo==='Saldo inicial'){delete m.por;return;}
      m.por=m.origem==='contagem'?'Colaborador 7':m.origem==='producao'?'Colaborador 2':m.tipo==='venda'?'Colaborador 1':'Sócio 1';});
    try{var dIns=K.maminha||Object.values(DB.insumos).find(function(i){return estEstocavel(i);});
      if(dIns)DB.estoqueMovDesfeitos=[{id:'mock-mov-desfeito-1',data:HOJE,hora:'08:05',tipo:'ajuste',insumoId:dIns.id,q:-7,custo:estCustoAtual(dIns),valor:r3(7*estCustoAtual(dIns)),
        saldo:+dIns.estoqueAtual||0,arm:EST_ARM_PRINCIPAL,origem:'manual',refId:'',motivo:'Ajuste',obs:'lançado no produto errado',por:'Colaborador 7',desfeitoPor:'Sócio 1',desfeitoEm:emISO(HOJE,'08:20')}];}catch(e){}

    /* #260: produto com saldo zero no Estoque principal e saldo na Cozinha quente e no Bar, para a Saída avisar o negativo e mostrar onde ele está */
    DB.insumos['mock-creme-leite']={id:'mock-creme-leite',nome:'Creme de leite (saída demo)',cat:'Laticínios',grupo:'CMV',sub:'Laticínios',tipo:'pronto',uni:'un',preco:4.9,qtd:1,fornecedor:'',noEstoque:true};
    try{estMov('entrada','mock-creme-leite',41,{custo:4.9,arm:'cozinha-quente',data:diasSoma(hojeISO(),-2),hora:'09:00',origem:'manual',motivo:'Compra',obs:'direto para a cozinha'});}catch(e){}

    /* #496: o mesmo produto cadastrado duas vezes (um por fornecedor), para a ferramenta Produtos › ⋯ Mais › "Unificar produtos".
       "Cream cheese" (2 kg a R$ 40/kg) e "Cream cheese B" (1 kg a R$ 46/kg); a "Torta de cream cheese (demo)" usa o B.
       Unificar o B no primeiro dá 3 kg a R$ 42/kg e a torta passa a usar o que fica. ?nota=cream abre uma nota do fornecedor do B. */
    creamCheese();
    /* limpa as marcas internas da simulação */
    Object.values(DB.insumos).forEach(function(i){delete i._f;delete i._p0;});
    void tomateSobe;
    try{normData();}catch(e){}
    return true;
  }

  /* notas da Sefaz para revisar (#135: contador em Lançamentos no menu). A caixa da Sefaz em Lançamentos depende do servidor e
     não aparece no preview; aqui só a lista em memória que o contador lê (NFE_CACHE), a cada abertura, nada gravado */
  function sefazFicticia(){try{if(DB&&DB._previewMock&&typeof NFE_CACHE!=='undefined'&&!NFE_CACHE){var H=hojeISO();
    NFE_CACHE=[['00000000000000000000000000000000000000009101','Distribuidora Exemplo','9101',812.4],['00000000000000000000000000000000000000004417','Laticínios Exemplo','4417',356.8],
      ['00000000000000000000000000000000000000002230','Hortifrúti Demo','2230',198.0]].map(function(a,i){return {chave:a[0],fornecedor:a[1],nnf:a[2],serie:'1',valor:a[3],dhEmi:H+'T0'+(8+i)+':00:00',status:'nova',nItens:3+i};});
    if(typeof navSubAtualiza==='function')navSubAtualiza();}}catch(e){}}

  /* #152: nota de TROCA com 3 latas avulsas de um produto que a casa compra em pacote com 12 un.
     Abre sozinha com ?nota=troca no endereço do preview (ou flowPreviewMock.notaTroca() no console). Nada gravado até clicar em Lançar. */
  var TROCA_FORN='Bebidas Exemplo',TROCA_ID='mock-guarana-lata';
  function guaranaLata(){if(typeof DB==='undefined'||!DB||!DB.insumos)return null;var ins=DB.insumos[TROCA_ID];
    if(!ins){ins={id:TROCA_ID,nome:'Guaraná lata 350 ml',cat:'Bebidas',grupo:'CMV',sub:'Bebidas',tipo:'pronto',uni:'un',preco:38.4,qtd:12,fornecedor:TROCA_FORN,
        embNome:'pacote',embQtd:12,apelidos:['GUARANA LATA 350ML'],noEstoque:true};DB.insumos[TROCA_ID]=ins;
      try{estMov('entrada',TROCA_ID,24,{custo:3.2,arm:estArmEntradaDe(ins),data:diasSoma(hojeISO(),-6),hora:'09:10',origem:'manual',motivo:'Compra',obs:'2 pacotes com 12 un'});}catch(e){}}
    return ins;}
  var CREAM_A='mock-cream-cheese',CREAM_B='mock-cream-cheese-b',CREAM_FORN_B='Frios Exemplo';
  function creamCheese(){if(typeof DB==='undefined'||!DB||!DB.insumos)return false;if(DB.insumos[CREAM_A])return true;
    DB.insumos[CREAM_A]={id:CREAM_A,nome:'Cream cheese',cat:'Laticínios',grupo:'CMV',sub:'Laticínios',tipo:'pronto',uni:'kg',preco:40,qtd:1,fornecedor:'Laticínios Exemplo',noEstoque:true};
    DB.insumos[CREAM_B]={id:CREAM_B,nome:'Cream cheese B',cat:'Laticínios',grupo:'CMV',sub:'Laticínios',tipo:'pronto',uni:'kg',preco:46,qtd:1,fornecedor:CREAM_FORN_B,noEstoque:true};
    try{estMov('entrada',CREAM_A,2,{custo:40,arm:EST_ARM_PRINCIPAL,data:diasSoma(hojeISO(),-5),hora:'08:30',origem:'manual',motivo:'Compra',obs:'Laticínios Exemplo'});
      estMov('entrada',CREAM_B,1,{custo:46,arm:EST_ARM_PRINCIPAL,data:diasSoma(hojeISO(),-3),hora:'08:40',origem:'manual',motivo:'Compra',obs:CREAM_FORN_B});}catch(e){}
    DB.fichas['mock-ficha-torta-cream']={id:'mock-ficha-torta-cream',nome:'Torta de cream cheese (demo)',cat:'Sobremesas',porcoes:8,custoEmbalagem:0,precoVenda:18,precoIfood:0,precos:{},vendasMes:0,tempoPreparo:40,utensilios:'',modoPreparo:[],padraoFinalizacao:'',comps:[[CREAM_B,400]]};
    return true;}
  function notaCream(){if(typeof lmAbrirDoXml!=='function'||!creamCheese())return false;
    var d={fornecedor:CREAM_FORN_B,cnpj:'00000000000000',nNF:'4960',data:hojeISO(),natOp:'VENDA',itens:[{desc:'CREAM CHEESE MARCA X 1,2KG',uCom:'UN',qtd:2,vUn:55.2,vTotal:110.4}]};
    lmAbrirDoXml(d,{tipo:'compra'});return true;}
  if(/[?&]nota=cream(&|$)/.test(location.search)){var tc=0;(function abrirC(){tc++;
    var pronto=typeof DB!=='undefined'&&DB&&DB._previewMock&&typeof go==='function'&&document.getElementById('topActions');
    if(!pronto){if(tc<80)setTimeout(abrirC,250);return;}
    try{if(typeof current==='undefined'||current!=='financeiro')go('financeiro');}catch(e){}
    setTimeout(notaCream,300);})();}
  function notaTroca(){if(typeof lmAbrirDoXml!=='function')return false;var novo=!(DB&&DB.insumos&&DB.insumos[TROCA_ID]);if(!guaranaLata())return false;if(novo)try{save();}catch(e){}
    var d={fornecedor:TROCA_FORN,cnpj:'00000000000000',nNF:'7152',data:hojeISO(),natOp:'TROCA PROD.IMPROPRIO',
      itens:[{desc:'GUARANA LATA 350ML',uCom:'UN',qtd:3,vUn:3.4,vTotal:10.2}]};
    lmAbrirDoXml(d,{tipo:'troca',semPagto:false,natOp:d.natOp});return true;}
  if(/[?&]nota=troca(&|$)/.test(location.search)){var tent=0;(function abrir(){tent++;
    var pronto=typeof DB!=='undefined'&&DB&&DB._previewMock&&typeof go==='function'&&document.getElementById('topActions');
    if(!pronto){if(tent<80)setTimeout(abrir,250);return;}
    try{if(typeof current==='undefined'||current!=='financeiro')go('financeiro');}catch(e){}
    setTimeout(notaTroca,300);})();}

  /* ?bkp=1: o aviso "Alterações que não chegaram à nuvem" (#255) com uma cópia fictícia (1 lançamento e 1 movimentação).
     O aviso só existe com nuvem; aqui liga CLOUD/ORG só para desenhar e desliga em seguida. "Sincronizar alterações" no preview só avisa
     que está sem conexão (não há banco); "Descartar" apaga a cópia. */
  if(/[?&]bkp=1(&|$)/.test(location.search)){var tb=0;(async function abrirBkp(){tb++;
    var pronto=typeof DB!=='undefined'&&DB&&typeof checarBackupPendente==='function'&&typeof bkpGravar==='function'&&document.getElementById('topActions');
    if(!pronto){if(tb<80)setTimeout(abrirBkp,250);return;}
    try{var cl=function(o){return JSON.parse(JSON.stringify(o));};
      ORG={id:'x'};CLOUD=true;CLOUD_TS='preview';CLOUD_BASE=cl(DB);
      var real=DB;DB=cl(real);
      DB.lancamentos=(DB.lancamentos||[]).concat([{id:'prev-bkp-l',data:hojeISO(),valor:35,descricao:'Compra lançada sem internet'}]);
      DB.estoqueMov=(DB.estoqueMov||[]).concat([{id:'prev-bkp-m',tipo:'saida',q:-1,data:hojeISO(),origem:'manual'}]);
      bkpGravar();DB=real;
      await checarBackupPendente();   // assíncrono desde a cópia compactada: CLOUD/ORG só desligam depois do aviso
    }catch(e){console.warn('[preview] aviso de cópia não abriu',e);}
    finally{CLOUD=false;ORG=null;}})();}

  /* ?avisos=1: a região única de avisos com um de cada (os mesmos textos e ações do app). Abre em Financeiro › Contas a Pagar,
     onde o aviso das notas pendentes já aparece sozinho, e soma: três avisos iguais (viram ×3), um de erro, a versão nova,
     a novidade de outra pessoa, o certificado perto de vencer e uma novidade do Flow (7 avisos: a pilha mostra 2 no celular e 3 no computador, o resto na etiqueta "+N avisos"). window.flowAvisosDemo() repete a qualquer hora. */
  window.flowAvisosDemo=function(){
    try{finTab='pagar';go('financeiro');}catch(e){}
    try{toast('Lançamento salvo');toast('Lançamento salvo');toast('Lançamento salvo');toast('Sem conexão com a nuvem agora. Tente de novo em instantes.',6000);}catch(e){}
    try{verAviso();}catch(e){}
    try{telaAvisoNovidades();}catch(e){}
    try{aviso({id:'avCert',tipo:'erro',fixo:true,titulo:'O certificado digital vence em 5 dias ('+fmtDataBR(diasSoma(hojeISO(),5))+').',texto:'Depois dessa data as notas da Sefaz param de chegar no Flow. Renove o e-CNPJ com a certificadora e envie o arquivo novo para a Lidera.'});}catch(e){}
    try{var nv=NOVIDADES[NOVIDADES.length-1];aviso({id:'novAviso',tipo:'info',fixo:true,rotuloFechar:'Entendi',titulo:nv.titulo,texto:nv.texto,acoes:[{rotulo:nv.rotulo,primaria:true,fn:function(){try{nv.ir();}catch(e){}}},{rotulo:'Entendi',fn:function(){}}]});}catch(e){}};
  if(/[?&]avisos=1(&|$)/.test(location.search)){var ta=0;(function abrirAvisos(){ta++;
    var pronto=typeof DB!=='undefined'&&DB&&typeof aviso==='function'&&document.getElementById('topActions')&&document.getElementById('view')&&document.getElementById('view').children.length;
    if(!pronto){if(ta<80)setTimeout(abrirAvisos,250);return;}
    try{for(var i=localStorage.length-1;i>=0;i--){var k=localStorage.key(i);if(k&&k.indexOf('flow_aviso_ign:')===0)localStorage.removeItem(k);}}catch(e){}   // quem homologa vê tudo de novo a cada visita
    setTimeout(window.flowAvisosDemo,300);})();}

  /* ?versao=obrigatoria (#582): a atualização do Flow como a pessoa vê. Cobre a tela com "Atualize o Flow para continuar"
     (com janela aberta, espera fechar). "Atualizar agora" recarrega sem o parâmetro. */
  var VERP=/[?&]versao=obrigatoria(&|$)/.test(location.search);
  if(VERP){var tv=0;(function abrirVersao(){tv++;
    var pronto=typeof DB!=='undefined'&&DB&&typeof verPendente==='function'&&document.getElementById('view')&&document.getElementById('view').children.length;
    if(!pronto){if(tv<80)setTimeout(abrirVersao,250);return;}
    try{sessionStorage.removeItem('flow_ver_tent');var u=new URL(location.href);u.searchParams.delete('versao');history.replaceState(history.state,'',u.toString());verPendente('maior','preview');
      var es=document.createElement('style');es.textContent='@media(max-width:640px){#verBloqueio{padding-bottom:42px}}';document.head.appendChild(es);}catch(e){console.warn('[preview] aviso de versão não abriu',e);}})();}

  /* ?conflito=1: o aviso "Alterações ainda não salvas" (#307), que só aparece depois de 5 conflitos seguidos com a nuvem.
     No preview não há banco: "Sincronizar novamente" só fecha o aviso; "Descartar" recarrega. */
  if(/[?&]conflito=1(&|$)/.test(location.search)){var tc=0;(function abrirConflito(){tc++;
    var pronto=typeof DB!=='undefined'&&DB&&typeof avisarConflito==='function'&&document.getElementById('topActions');
    if(!pronto){if(tc<80)setTimeout(abrirConflito,250);return;}
    try{avisarConflito();}catch(e){console.warn('[preview] aviso de conflito não abriu',e);}})();}

  /* ?nfe=1 (um CNPJ) ou ?nfe=2 (dois CNPJs, #320): uma nfe-sync de mentira em window.__MOCK_NFE, que o index.html usa no
     lugar do servidor (nfeFn). Liga a caixa "Notas recebidas da Sefaz" em Lançamentos e o cartão em Parâmetros › Estoque e PDV.
     Tudo em memória: salvar, ligar, desligar e ignorar mudam só esta aba. Nada vai para o banco (não há banco no preview). */
  var NFE_PREV=(location.search.match(/[?&]nfe=(\d)/)||[])[1],nfpLigar=null,NFE_SEM_CHAVE=/[?&]nfesemchave=1(&|$)/.test(location.search);
  if(NFE_PREV){
    var NFP={cfgs:[],notas:[],antiga:/[?&]nfeantiga=1(&|$)/.test(location.search)};
    var nfpCfg=function(cnpj,apelido,dias,nsu,ord){return {org_id:'preview',cnpj:cnpj,apelido:apelido,cuf_autor:43,cert_validade:null,_valDias:dias,ativo:true,ciencia_auto:true,ult_nsu:nsu,max_nsu:nsu,
      proxima_em:null,ultimo_sync:null,ultimo_erro:null,log:[{cStat:'137',xMotivo:'Nenhum documento localizado',novas:0}],criado_em:'2026-0'+ord+'-01T12:00:00Z'};};
    NFP.cfgs.push(nfpCfg('11222333000181','',220,'000000000004264',1));
    if(NFE_PREV==='2')NFP.cfgs.push(nfpCfg('44555666000177','Delivery',232,'000000000000058',2));
    var nfpNota=function(i,cnpj,forn,nnf,valor,status,itens){return {chave:'4325120000000000000000000000000000000000'+String(1000+i),cnpjDest:cnpj,status:status,fornecedor:forn,cnpj:'00000000000000',
      nnf:nnf,serie:'1',valor:valor,nItens:itens,_h:8+i,eventos:[]};};
    [['Distribuidora Exemplo','9101',812.4,'nova',3],['Laticínios Exemplo','4417',356.8,'nova',4],['Hortifrúti Demo','2230',198,'nova',5],['Atacado Exemplo','',143.2,'resumo',0]]
      .forEach(function(a,i){NFP.notas.push(nfpNota(i,NFP.cfgs[0].cnpj,a[0],a[1],a[2],a[3],a[4]));});
    if(NFE_PREV==='2')[['Embalagens Demo','5583',240.5,'nova',2],['Bebidas Exemplo','7710',189.9,'nova',6]]
      .forEach(function(a,i){NFP.notas.push(nfpNota(10+i,NFP.cfgs[1].cnpj,a[0],a[1],a[2],a[3],a[4]));});
    var nfpAgora=function(){var H=hojeISO();NFP.cfgs.forEach(function(c){if(!c.cert_validade&&c._valDias)c.cert_validade=diasSoma(H,c._valDias);if(!c.ultimo_sync&&c.cert_validade)c.ultimo_sync=new Date(Date.now()-20*60000).toISOString();});
      NFP.notas.forEach(function(n){if(!n.dhEmi)n.dhEmi=H+'T'+String(n._h%24).padStart(2,'0')+':00:00';});};
    var nfpPrinc=function(){return NFP.cfgs[0];};
    var nfpAchar=function(cnpj){var c=String(cnpj||'').replace(/\D/g,'');return c?NFP.cfgs.filter(function(x){return x.cnpj===c;})[0]:nfpPrinc();};
    var nfpCont=function(cnpj){var k={};NFP.notas.forEach(function(n){if(!cnpj||n.cnpjDest===cnpj)k[n.status]=(k[n.status]||0)+1;});return k;};
    var nfpLeve=function(c,i){var o=JSON.parse(JSON.stringify(c));delete o._valDias;o.principal=i===0;o.contagem=nfpCont(c.cnpj);return o;};
    var nfpOk=function(d){d.ok=d.ok!==false;return {status:200,data:d};};
    window.__MOCK_NFE=function(b){nfpAgora();var a=b.acao,c;
      if(a==='status'){c=nfpAchar(b.cnpj);var st={cfg:c?nfpLeve(c,NFP.cfgs.indexOf(c)):null,cfgs:NFP.cfgs.map(nfpLeve),contagem:nfpCont('')};
        if(NFP.antiga){delete st.cfgs;if(st.cfg){delete st.cfg.principal;delete st.cfg.contagem;delete st.cfg.apelido;}}   // &nfeantiga=1: resposta da nfe-sync de antes de #320
        return nfpOk(st);}
      if(a==='lista'){var cn=String(b.cnpj||'').replace(/\D/g,'');return nfpOk({notas:NFP.notas.filter(function(n){return !cn||n.cnpjDest===cn;}).map(function(n){var o=JSON.parse(JSON.stringify(n));delete o._h;if(NFP.antiga)delete o.cnpjDest;return o;})});}
      if(a==='config'){var cj=String(b.cnpj||'').replace(/\D/g,'');if(cj.length!==14)return {status:400,data:{erro:'CNPJ inválido'}};c=nfpAchar(cj);var novo=!c;
        if(novo){c=nfpCfg(cj,'',0,'000000000000000',NFP.cfgs.length+1);c.ativo=!!(b.cert_pem&&b.key_pem);c.log=[];NFP.cfgs.push(c);}
        if(b.apelido!=null)c.apelido=String(b.apelido).trim().slice(0,40);if(b.cuf_autor!=null)c.cuf_autor=+b.cuf_autor||26;if(b.ciencia_auto!=null)c.ciencia_auto=!!b.ciencia_auto;
        if(b.cert_pem&&b.key_pem&&!c.cert_validade)c.cert_validade=diasSoma(hojeISO(),365);return nfpOk({cnpj:cj,novo:novo});}
      if(a==='ligar'||a==='desligar'){c=nfpAchar(b.cnpj);if(!c)return {status:400,data:{erro:'Este CNPJ não está configurado na NF-e deste restaurante'}};c.ativo=a==='ligar';return nfpOk({cnpj:c.cnpj});}
      if(a==='ignorar'||a==='lancada'||a==='reabrir'){var n=NFP.notas.filter(function(x){return x.chave===b.chave;})[0];if(!n)return {status:404,data:{erro:'nota não encontrada'}};
        n.status=a==='reabrir'?'nova':(a==='ignorar'?'ignorada':'lancada');n.motivo=a==='ignorar'?String(b.motivo||''):null;return nfpOk({status:n.status});}
      if(a==='nota')return {status:400,data:{erro:'no preview a nota não tem o XML completo'}};
      if(a==='certs')return nfpOk({certs:[]});
      return {status:400,data:{erro:'ação sem simulação no preview: '+a}};};
    nfpLigar=function(){if(typeof DB==='undefined'||!DB||!DB.fin)return false;DB.fin.nfeSefaz=true;if(typeof NFE_CACHE!=='undefined')NFE_CACHE=null;   // a caixa busca a lista na nfe-sync de mentira
      try{if(typeof navSubAtualiza==='function')navSubAtualiza();}catch(e){}return true;};
    var tn=0;(function ligarNfe(){tn++;   // espera o restaurante fictício completo (o preview troca o DB ao montar)
      var pronto=typeof DB!=='undefined'&&DB&&DB._previewMock&&DB.fin&&typeof go==='function'&&document.getElementById('topActions');
      if(!pronto){if(tn<80)setTimeout(ligarNfe,250);return;}if(!NFE_SEM_CHAVE)nfpLigar();})();   // &nfesemchave=1: integração ativa no servidor e chave vazia no Flow (#444)
  }

  /* ?nfesaude=1 (Painel Lidera: Configurações › Saúde da NF-e, #435): a ação 'saude' da nfe-sync de mentira, com um CNPJ em cada estado
     (verde, amarelo, vermelho e desligado, inclusive 2º CNPJ do mesmo restaurante). Dados fictícios; o sinal já vem pronto porque a régua mora no servidor (saude.mjs, testada à parte).
     Se ?nfe= também está na URL, só acrescenta a ação 'saude' à nfe-sync de mentira que ele montou. */
  if(/[?&]nfesaude=1(&|$)/.test(location.search)){
    var nsAgo=function(m){return new Date(Date.now()-m*60000).toISOString();};
    var nsL=function(org,cnpj,rot,princ,sinal,motivo,min,cstat,xml,cic,val,extra){var l={chave:org+'|'+cnpj,org_id:'o-'+org,org:org,cnpj:cnpj,apelido:rot,principal:princ,rotulo:rot,sinal:sinal,motivo:motivo,motivos:[{sinal:sinal,texto:motivo}],
      cstat:cstat,minutos:min,ultimo_sync:min==null?null:nsAgo(min),ultimo_erro:null,aguardando_xml:xml,ciencia_cstat:cic,ciencia_em:cic?nsAgo(90):null,cert_validade:val,ativo:true};if(extra)for(var k in extra)l[k]=extra[k];return l;};
    var nsLinhas=function(){var H=hojeISO();return [
      nsL('Restaurante Demo A','11222333000181','Delivery',false,'vermelho','Nenhuma consulta há 5 h',300,'137',0,'135 Evento registrado',diasSoma(H,200)),
      nsL('Restaurante Demo D','55666777000199','',true,'vermelho','Erro de certificado ou SSL: invalid peer certificate: UnknownIssuer',40,'',0,null,diasSoma(H,90),{ultimo_erro:'invalid peer certificate: UnknownIssuer'}),
      nsL('Restaurante Demo B','22333444000155','',true,'amarelo','Sefaz pediu espera (cStat 656: consultas demais)',25,'656',0,'135 Evento registrado',diasSoma(H,150)),
      nsL('Restaurante Demo C','33444555000133','',true,'amarelo','3 notas aguardando o XML há mais de 24 h',15,'138',3,'135 Evento registrado',diasSoma(H,60)),
      nsL('Restaurante Demo A','11222333000100','Matriz',true,'verde','Consultou há 20 min, sem erro',20,'137',0,'135 Evento registrado',diasSoma(H,220)),
      nsL('Restaurante Demo E','44555666000122','',true,'verde','Consultou há 35 min, sem erro',35,'138',0,'135 Evento registrado',diasSoma(H,300)),
      nsL('Restaurante Demo E','44555666000200','Filial',false,'verde','Consultou há 35 min, sem erro',35,'137',0,null,diasSoma(H,310)),
      nsL('Restaurante Demo F','66777888000111','',true,'desligado','Integração desligada: não está consultando a Sefaz',null,'',0,null,diasSoma(H,120),{ativo:false})];};
    var nsAnt=window.__MOCK_NFE;
    window.__MOCK_NFE=function(b){if(b&&b.acao==='saude'){var ls=nsLinhas(),r={verde:0,amarelo:0,vermelho:0,desligado:0};ls.forEach(function(l){r[l.sinal]++;});return {status:200,data:{ok:true,agora:new Date().toISOString(),resumo:r,linhas:ls}};}
      return nsAnt?nsAnt(b):{status:400,data:{erro:'ação sem simulação no preview: '+(b&&b.acao)}};};
  }

  /* ?pdv=deeliv: cartão "MPi Delivery · integração automática" em Parâmetros › Estoque e PDV, com respostas fictícias
     da Edge Function deeliv-sync (status, sincronizar, diagnóstico). Nada vai para a API nem para o banco. */
  if(/[?&]pdv=deeliv(&|$)/.test(location.search)){var td=0;(function abrirDeeliv(){td++;
    var pronto=typeof DB!=='undefined'&&DB&&DB._previewMock&&typeof prmIr==='function'&&typeof deelivCardHTML==='function'&&document.getElementById('topActions');
    if(!pronto){if(td<80)setTimeout(abrirDeeliv,250);return;}
    window.__deelivPreview=true;DB.fin=DB.fin||{};
    DB.fin.deelivFormas=[{id:'dinheiro',nome:'Dinheiro',tipo:'Dinheiro',sub:'Dinheiro'},{id:'pix',nome:'PIX',tipo:'PIX',sub:'Pix'},{id:'infopago',nome:'PIX',tipo:'PIX',sub:'Pix - Infopago'},{id:'cartao_debito',nome:'Cartão de Débito',tipo:'Débito',sub:'Cartão de débito'},{id:'cartao_credito',nome:'Cartão de Crédito',tipo:'Crédito',sub:'Cartão de crédito'},{id:'indefinido',nome:'A conferir',tipo:'Dinheiro',sub:'Não informada no PDV'}];
    var h=hojeISO(),d1=diasSoma(h,-1),d2=diasSoma(h,-2);
    var cfg={tipo:'deeliv',ativo:true,desde:h.slice(0,8)+'01',dia_vira:2,loja:'Restaurante Demo',client_id:'1234',ultimo_sync:new Date(Date.now()-6*60000).toISOString(),pendentes:0,ultimo_erro:null,
      log:[{novos:14,recebido:1286.4,estornos:1,dias:[d2,d1,h]}]};
    var real=window.chamarFn;
    window.chamarFn=async function(nome,body){if(nome!=='deeliv-sync')return real?real(nome,body):{status:0,data:{ok:false,erro:'sem banco no preview'}};
      var a=(body&&body.acao)||'status';
      if(a==='status')return {status:200,data:{ok:true,cfg:cfg,pedidos:212}};
      if(a==='config')return {status:200,data:{ok:true,loja:'Restaurante Demo',estabelecimento:'1234',desde:body.desde,ativo:true}};
      if(a==='sync')return {status:200,data:{ok:true,novos:3,recebido:184.5,estornos:0,restantes:0,aviso:''}};
      if(a==='ligar'||a==='desligar'){cfg.ativo=a==='ligar';return {status:200,data:{ok:true}};}
      if(a==='diagnostico')return {status:200,data:{ok:true,loja:'Restaurante Demo',fuso:'-03:00',
        status:{COL:{n:5,ultimo:d1+' 21:40:00'},LOC:{n:0,ultimo:''},ENT:{n:38,ultimo:h+' 13:05:00'},RET:{n:61,ultimo:h+' 12:51:00'},COM:{n:104,ultimo:h+' 13:22:00'},AVA:{n:4,ultimo:d2+' 20:10:00'},REJ:{n:3,ultimo:d2+' 19:00:00'},DES:{n:8,ultimo:d1+' 18:12:00'},ABE:{n:0,ultimo:''},PEN:{n:1,ultimo:h+' 13:30:00'},ACE:{n:2,ultimo:h+' 13:28:00'},PRE:{n:0,ultimo:''}},
        por_hora:{'11':9,'12':31,'13':27,'14':8,'18':6,'19':22,'20':29,'21':18,'22':7},tipos:{BAL:88,ENT:41,RET:22,CON:6},formas_7d:{'Cartão de débito':52,'Pix':41,'Dinheiro':23,'Cartão de crédito':31,'Não informada no PDV':10}}};
      return {status:200,data:{ok:false,erro:'ação sem simulação no preview'}};};
    try{prmIr('estoque');setTimeout(function(){var c=document.getElementById('deeliv_status');if(c)c.scrollIntoView({block:'center'});},400);}catch(e){console.warn('[preview] cartão MPi Delivery não abriu',e);}})();}
  /* ?pdv=pdvlegal: cartão "PDV Legal · integração automática" em Parâmetros › Estoque e PDV, com respostas fictícias
     da Edge Function pdvlegal-sync (status, sincronizar, diagnóstico). Nada vai para a API nem para o banco. */
  if(/[?&]pdv=pdvlegal(&|$)/.test(location.search)){var tl=0;(function abrirPdvLegal(){tl++;
    var pronto=typeof DB!=='undefined'&&DB&&DB._previewMock&&typeof prmIr==='function'&&typeof pdvlCardHTML==='function'&&document.getElementById('topActions');
    if(!pronto){if(tl<80)setTimeout(abrirPdvLegal,250);return;}
    window.__pdvlPreview=true;DB.fin=DB.fin||{};
    DB.fin.pdvlegalFormas=[{id:'1',nome:'Dinheiro',tipo:'Dinheiro',sub:'DINHEIRO'},{id:'501',nome:'Cartão de Crédito',tipo:'Crédito',sub:'CREDITO'},{id:'502',nome:'Cartão de Débito',tipo:'Débito',sub:'DEBITO'},{id:'503',nome:'PIX',tipo:'PIX',sub:'PIX'}];
    var h=hojeISO(),d1=diasSoma(h,-1),d2=diasSoma(h,-2);
    var cfg={tipo:'pdvlegal',ativo:true,desde:h.slice(0,8)+'01',dia_vira:0,loja:'Restaurante Demo',client_id:'12345',cursor_ate:h,ultimo_sync:new Date(Date.now()-6*60000).toISOString(),pendentes:0,ultimo_erro:null,
      log:[{novos:17,recebido:1432.9,estornos:1,alterados:0,dias:[d2,d1,h]}]};
    var real=window.chamarFn;
    window.chamarFn=async function(nome,body){if(nome!=='pdvlegal-sync')return real?real(nome,body):{status:0,data:{ok:false,erro:'sem banco no preview'}};
      var a=(body&&body.acao)||'status';
      if(a==='status')return {status:200,data:{ok:true,cfg:cfg,pedidos:348}};
      if(a==='config')return {status:200,data:{ok:true,loja:'Restaurante Demo',filial:'12345',desde:body.desde,ativo:true}};
      if(a==='sync')return {status:200,data:{ok:true,novos:4,recebido:231.7,estornos:0,restantes:0,aviso:''}};
      if(a==='ligar'||a==='desligar'){cfg.ativo=a==='ligar';return {status:200,data:{ok:true}};}
      if(a==='diagnostico'){var dias={};dias[d2]={pdv:3261.59,n:35,estornado:0,flow:3261.59,nFlow:35};dias[d1]={pdv:1678.17,n:21,estornado:36.22,flow:1678.17,nFlow:21};dias[h]={pdv:1897.51,n:28,estornado:0,flow:1665.81,nFlow:24};
        return {status:200,data:{ok:true,loja:'Restaurante Demo',filial:'12345',desde:cfg.desde,dia_vira:0,de:diasSoma(h,-6),ate:h,dias:dias,
          por_hora:{'11':6,'12':31,'13':27,'14':14,'15':6},tipos:{B:84},com_item_cancelado:9,
          formas_7d:[{nome:'CREDITO',total:2903.22,n:31},{nome:'DEBITO',total:2187.66,n:29},{nome:'PIX',total:1262.98,n:17},{nome:'DINHEIRO',total:483.41,n:7}]}};}
      return {status:200,data:{ok:false,erro:'ação sem simulação no preview'}};};
    try{prmIr('estoque');setTimeout(function(){var c=document.getElementById('pdvl_status');if(c)c.scrollIntoView({block:'center'});},400);}catch(e){console.warn('[preview] cartão PDV Legal não abriu',e);}})();}

  /* Conciliação bancária (Financeiro › Conciliação, #373, #372 e fase 2): extrato fictício de DUAS contas, com entradas e saídas.
     Tem de tudo o que a tela trata: pendentes com sugestão (nome conferindo e nome diferente) e sem sugestão, boleto pago com
     juros, um boleto que quita 14 itens da mesma nota, PIX recebidos para lançar em lote, as duas pontas de uma transferência
     entre as contas, uma conciliada, duas ignoradas e três linhas "a conferir". Responde às ações listar, conciliar e
     desconciliar da Edge Function banco-sync, cortando conc_ref em 120 caracteres como o servidor de verdade; nada vai para o
     banco. window.__concFalha=true faz a gravação falhar, para testar a rede caindo. Liga sozinho no restaurante fictício completo.
     ?conc=pdv: o mesmo extrato num restaurante com PDV integrado (vendas "PDV Demo" dos últimos 6 dias): a entrada do banco casa
     com a venda do PDV e o extrato não cria receita. Traz também uma venda que chega em vários créditos (três PIX que fecham
     a venda do dia; débito em três linhas, por bandeira), para casar várias linhas do banco com uma venda só. */
  var tcc=0;(function ligarConc(){tcc++;
    var pronto=typeof DB!=='undefined'&&DB&&DB._previewMock&&DB.fin&&typeof concCandidatos==='function'&&document.getElementById('topActions');
    if(!pronto){if(tcc<80)setTimeout(ligarConc,250);return;}
    window.__concPreview=true;
    var conta={id:'prev-conta-1',banco:'santander',apelido:'Conta movimento',conta:'12345-6',saldo:18432.57};
    var conta2={id:'prev-conta-2',banco:'outro',apelido:'Conta delivery',conta:'98765-4',saldo:3120.4};
    var txs=null;
    function montarExtrato(){var h=hojeISO(),de=diasSoma(h,-28),out=[],n=0;
      function tx(data,valor,descricao,extra){n++;var t=Object.assign({id:'prev-tx-'+n,conexao_id:conta.id,data:data,valor:valor,descricao:descricao,complemento:'',documento:'',origem:'api',conc_tipo:null,conc_ref:null},extra||{});out.push(t);return t;}
      // pendentes com sugestão: o mesmo valor de lançamentos do Flow (pagamentos e um recebimento)
      var cands=[];try{cands=concCandidatos().filter(function(c){return c.data>=de&&c.data<=h&&c.tipo!=='grupo';});}catch(e){}
      var pag=cands.filter(function(c){return c.valor<0;}),saida=pag.slice(0,2),entrada=cands.filter(function(c){return c.valor>0;}).slice(0,1);
      // a segunda saída cai 2 dias depois do vencimento, para o motivo da sugestão mostrar a diferença de datas (#372)
      saida.forEach(function(c,i){var d=i?diasSoma(c.data,2):c.data;if(d>h)d=diasSoma(c.data,-2);tx(d,+c.valor.toFixed(2),'PAGTO BOLETO '+String(c.nome||'').toUpperCase().slice(0,28));});
      entrada.forEach(function(c){tx(c.data,+c.valor.toFixed(2),'CRED '+String(c.nome||'').toUpperCase().slice(0,28));});
      // pendentes sem sugestão
      tx(diasSoma(h,-3),-39.9,'TARIFA PACOTE SERVICOS',{documento:'000123'});
      tx(diasSoma(h,-5),-212.35,'PAGTO CONTA ENERGIA ELETRICA');
      tx(diasSoma(h,-2),187.4,'PIX RECEBIDO CLIENTE EVENTO',{complemento:'Cliente 1'});
      tx(diasSoma(h,-9),640,'TED RECEBIDA ALUGUEL ESPACO');
      // conciliada (o lançamento do Flow leva a marca, como na conciliação de verdade) e ignoradas
      var vista=(DB.lancamentos||[]).filter(function(l){return grupoTipo(l.grupo)!=='receita'&&!(l.liquidacoes&&l.liquidacoes.length)&&l.data>=de&&!l.conc&&!l.autoTaxa&&!l.insumoId;});
      var lc=vista[0];var tc=tx(diasSoma(h,-12),-(lc?+lc.valor||98:98),'PAGTO FORNECEDOR',{conc_tipo:'lanc',conc_ref:lc?lc.id:'',conc_em:new Date().toISOString()});
      if(lc)lc.conc={tx:tc.id,data:tc.data};
      tx(diasSoma(h,-7),-1500,'ESTORNO DE LANCAMENTO DUPLICADO',{conc_tipo:'ignorado',conc_ref:''});
      tx(diasSoma(h,-14),2350,'CRED ANTECIPACAO CARTOES',{conc_tipo:'ignorado',conc_ref:''});
      // ---- fase 2 ----
      // nome no banco diferente do fornecedor do Flow: mesmo valor de uma parcela, favorecido que não tem nada a ver
      var comForn=pag.slice(2).filter(function(c){return c.tipo==='liq'&&String(c.lanc.fornecedor||'').trim()&&!c.pago;});
      if(comForn[0])tx(comForn[0].data,+comForn[0].valor.toFixed(2),'PIX ENVIADO',{complemento:'ZULMIRA QUEXADA XAVIER'});
      // boleto pago com juros: R$ 12,34 a mais que a parcela em aberto (não vira sugestão; casa por Escolher e ajusta a diferença)
      if(comForn[1])tx(comForn[1].data,+(comForn[1].valor-12.34).toFixed(2),'PAGAMENTO DE BOLETO OUTROS BANCOS',{complemento:String(comForn[1].lanc.fornecedor).toUpperCase().slice(0,30),documento:'JUROS'});
      // um boleto que quita 14 itens da mesma nota (o conc_ref passa dos 120 caracteres que o servidor guarda)
      var dn=diasSoma(h,-6),soma=0,g=Object.keys(DB.categorias||{}).filter(function(k){return grupoTipo(k)!=='receita';})[0]||'CMV',sb0=(((DB.categorias||{})[g]||{}).subs||[])[0]||'';
      var jaTem=(DB.lancamentos||[]).some(function(l){return l.id==='prevnf01';});   // o DB do preview fica guardado no aparelho: ao recarregar, não duplica a nota
      for(var i=1;i<=14;i++){var val=+(18.5+i*7.25).toFixed(2);soma+=val;if(!jaTem)DB.lancamentos.push({id:'prevnf'+(i<10?'0':'')+i,data:diasSoma(dn,-20),grupo:g,sub:sb0,descricao:'ITEM '+i+' DA NOTA GRANDE',fornecedor:'ATACADO MODELO LTDA',nfe:'998877',valor:val,forma:'Boleto',liquidacoes:[{data:dn,valor:val,pago:false}]});}
      tx(dn,-(+soma.toFixed(2)),'PAGAMENTO DE BOLETO',{complemento:'ATACADO MODELO LTDA',documento:'NF998877'});
      // PIX recebidos sem favorecido (o banco manda só o documento): categoria já aprendida, vão em lote
      DB.fin.concRegras=DB.fin.concRegras||{};var gr=Object.keys(DB.categorias||{}).filter(function(k){return grupoTipo(k)==='receita';})[0]||'Receita',sr=(((DB.categorias||{})[gr]||{}).subs||[])[0]||'';
      if(!DB.fin.concRegras['pix recebido'])DB.fin.concRegras['pix recebido']={grupo:gr,sub:sr,forma:'PIX',fornecedor:'',descricao:'PIX RECEBIDO'};
      [[-1,64.9],[-1,128],[-2,45.5],[-2,212.3],[-3,89],[-4,153.75]].forEach(function(x,k){tx(diasSoma(h,x[0]),x[1],'PIX RECEBIDO',{complemento:'0'+(1234567800010+k)});});
      // PIX enviados: o Flow aprendeu a categoria de UM favorecido; o outro só tem a regra geral e fica de fora do lote
      if(!DB.fin.concRegras['pix enviado'])DB.fin.concRegras['pix enviado']={grupo:g,sub:sb0,forma:'PIX',fornecedor:'',descricao:'PIX ENVIADO'};
      DB.fin.concRegras['pix enviado | joaquim diarista souza']={grupo:g,sub:sb0,forma:'PIX',fornecedor:'Joaquim Diarista Souza',descricao:'Diária Joaquim'};
      tx(diasSoma(h,-2),-180,'PIX ENVIADO',{complemento:'JOAQUIM DIARISTA SOUZA'});
      tx(diasSoma(h,-2),-333.33,'PIX ENVIADO',{complemento:'BERENICE OUTRA PESSOA'});
      // transferência entre as duas contas: a saída de uma e a entrada na outra
      tx(diasSoma(h,-4),-800,'TRANSF ENVIADA MESMA TITULARIDADE',{complemento:'CONTA DELIVERY'});
      tx(diasSoma(h,-4),800,'TRANSF RECEBIDA MESMA TITULARIDADE',{conexao_id:conta2.id,origem:'ofx'});
      tx(diasSoma(h,-8),-47.9,'MANUTENCAO MENSAL CONTA DELIVERY',{conexao_id:conta2.id,origem:'ofx'});
      // ?conc=pdv: restaurante com PDV integrado há 6 dias. As vendas entram pelo PDV; a entrada do banco só casa com elas
      // (o extrato não cria receita, para a venda não entrar duas vezes). Sem o parâmetro, as vendas fictícias do PDV saem.
      DB.lancamentos=(DB.lancamentos||[]).filter(function(l){return !/^prev-pdv-/.test(String(l&&l.id));});
      if(/[?&]conc=pdv(&|$)/.test(location.search)){DB.fin.pdvNome='PDV Demo';
        var sPdv=((DB.categorias||{})[gr]||{}).subs||[],sDeb=sPdv.indexOf('Cartão de Débito')>=0?'Cartão de Débito':(sPdv[0]||''),sPix=sPdv.indexOf('PIX')>=0?'PIX':(sPdv[1]||sPdv[0]||'');
        for(var dp=6;dp>=1;dp--){var dd=diasSoma(h,-dp);
          DB.lancamentos.push({id:'prev-pdv-d'+dp,data:dd,grupo:gr,sub:sDeb,descricao:'Vendas PDV Demo · '+sDeb,valor:+(1234.5+dp*37).toFixed(2),forma:sDeb,fromPdvLegal:true,nPedidos:20+dp,liqAplicada:false});
          DB.lancamentos.push({id:'prev-pdv-p'+dp,data:dd,grupo:gr,sub:sPix,descricao:'Vendas PDV Demo · '+sPix,valor:+(456.7+dp*13).toFixed(2),forma:sPix,fromPdvLegal:true,nPedidos:8+dp,liqAplicada:false});}
        var cp=null;try{cp=concCandidatos().filter(function(c){return c.ref==='prev-pdv-d3';})[0];}catch(e){}
        if(cp)tx(cp.data,+(+cp.valor).toFixed(2),'CRED CARTAO DEBITO MASTER');   // mesmo valor da venda do PDV: vira sugestão
        tx(diasSoma(h,-1),987.65,'CRED CARTAO CREDITO VISA');                      // sem venda de mesmo valor: só dá para casar, não para lançar
        // várias linhas do banco para UMA venda: o PIX do dia chega em três créditos que fecham a venda; o débito chega por bandeira
        // (duas linhas num dia, o resto no dia seguinte), para casar em parte e completar depois
        var cx=null,cd=null;try{var cs=concCandidatos();cx=cs.filter(function(c){return c.ref==='prev-pdv-p5';})[0];cd=cs.filter(function(c){return c.ref==='prev-pdv-d4';})[0];}catch(e){}
        if(cx){var px=+(+cx.valor).toFixed(2),p1=150,p2=+(px*0.4).toFixed(2),p3=+(px-p1-p2).toFixed(2);[p1,p2,p3].forEach(function(v,k){tx(cx.data,v,'PIX RECEBIDO',{complemento:'PDVPIX-'+(k+1)});});}
        if(cd){var dx=+(+cd.valor).toFixed(2),d1=+(dx*0.45).toFixed(2),d2=+(dx*0.35).toFixed(2),d3=+(dx-d1-d2).toFixed(2);
          tx(diasSoma(cd.data,1),d1,'CRED CARTAO DEBITO VISA',{complemento:'PDVDEB-1'});tx(diasSoma(cd.data,1),d2,'CRED CARTAO DEBITO MASTER',{complemento:'PDVDEB-2'});tx(diasSoma(cd.data,2),d3,'CRED CARTAO DEBITO ELO',{complemento:'PDVDEB-3'});}
      }else if(DB.fin.pdvNome==='PDV Demo')delete DB.fin.pdvNome;
      // a conferir: lançamento excluído depois de conciliado, marca perdida no Flow e gravação que não chegou ao banco
      tx(diasSoma(h,-15),-77.7,'PAGTO FORNECEDOR EXCLUIDO',{conc_tipo:'lanc',conc_ref:'nao-existe-mais',conc_em:new Date().toISOString()});
      if(vista[1])tx(diasSoma(h,-13),-(+vista[1].valor||55),'PAGTO MARCA PERDIDA',{conc_tipo:'lanc',conc_ref:vista[1].id,conc_em:new Date().toISOString()});
      if(vista[2]){var to=tx(diasSoma(h,-11),-(+vista[2].valor||66),'PAGTO GRAVACAO INCOMPLETA');vista[2].conc={tx:to.id,data:to.data};}
      return out;}
    var real=window.chamarFn;
    window.chamarFn=async function(nome,body){if(nome!=='banco-sync')return real?real(nome,body):{status:0,data:{ok:false,erro:'sem banco no preview'}};
      var a=(body&&body.acao)||'';if(!txs)txs=montarExtrato();window.__concChamadas=(window.__concChamadas||[]).concat([{acao:a,n:((body.itens||body.ids||[]).length)}]);
      if(a==='listar'){var de=body.de||'',ate=body.ate||'9999';return {status:200,data:{ok:true,conexoes:[conta,conta2],transacoes:txs.filter(function(t){return t.data>=de&&t.data<=ate;}).map(function(t){return Object.assign({},t);})}};}   // cópia: o que a tela muda só chega ao "servidor" pela ação conciliar
      if(window.__concFalha&&(a==='conciliar'||a==='desconciliar'))return {status:500,data:{ok:false,erro:'rede caiu (simulado)'}};
      if(a==='conciliar'){(body.itens||[]).forEach(function(it){var t=txs.find(function(x){return x.id===it.id;});if(t){t.conc_tipo=it.conc_tipo;t.conc_ref=it.conc_ref?String(it.conc_ref).slice(0,120):null;}});return {status:200,data:{ok:true}};}
      if(a==='desconciliar'){(body.ids||[]).forEach(function(id){var t=txs.find(function(x){return x.id===id;});if(t){t.conc_tipo=null;t.conc_ref=null;}});return {status:200,data:{ok:true}};}
      return {status:200,data:{ok:false,erro:'sem banco no preview'}};};
  })();

  window.flowPreviewMock={montar:function(){var ok=montar();if(!NFE_PREV)sefazFicticia();else if(nfpLigar&&!NFE_SEM_CHAVE)nfpLigar();return ok;},notaTroca:notaTroca,notaCream:notaCream};
  /* o sino de notificações só aparece com nuvem; no preview rico ele aparece (gancho que o index.html já tem: window.__MOCK) */
  try{if(DB&&DB._previewMock){window.__MOCK=true;if(typeof renderBell==='function')renderBell();}}catch(e){}
  if(!NFE_PREV)sefazFicticia();
})();
