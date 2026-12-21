/* ---- relatório em PDF gerado no aparelho (decisão 0003, #489) ----
   Relatório novo para levar ou enviar sai por aqui, a partir dos DADOS (não do HTML da tela): jsPDF + jspdf-autotable, carregados do CDN
   só quando a pessoa toca em "Baixar PDF" (versão fixa + SRI: atualize os dois juntos). O layout é em milímetros, igual em qualquer aparelho.
   Topo: nome do restaurante (sem logo, #485) e título/período; número da página ("2/3") no topo, à direita, só com mais de uma página.
   Sem rodapé. O cabeçalho da tabela repete em toda página e a linha de grupo nunca fica sozinha no fim de uma página.

     relatorioPDF({arquivo:'dre.pdf', titulo:'DRE · jan a dez/2026', paisagem:true, fonte:8,
       colunas:[{cab:'Valores em R$', larg:55},{cab:'jan/26', alin:'right'}, …],      // larg em mm; sem larg = divide o que sobra
       linhas:[{cels:['Receita bruta','1.000,00',…], tipo:'grupo'|'sub'|'total'|'normal'}, …]})
   tipo 'grupo' = linha que abre um bloco (fica junto da primeira linha de baixo), 'sub' = filha recuada, 'total' = linha de resultado. */
const PDF_LIBS=[
  ['https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.1/jspdf.umd.min.js','sha384-JcnsjUPPylna1s1fvi1u12X5qjY5OL56iySh75FdtrwhO/SWXgMjoVqcKyIIWOLk'],
  ['https://cdnjs.cloudflare.com/ajax/libs/jspdf-autotable/3.8.2/jspdf.plugin.autotable.min.js','sha384-fCAW/rDWORTbQXSiB7mOg0QtQ5c+r0f544y6XoKjuVva0nMBlCpNUjiFeG5iMdS3']];
let _pdfLib=null;
function pdfScript(src,sri){return new Promise((ok,err)=>{const s=document.createElement('script');s.src=src;s.integrity=sri;s.crossOrigin='anonymous';s.onload=ok;s.onerror=()=>err(new Error('Não consegui carregar a biblioteca de PDF. Confira a internet e tente de novo.'));document.head.appendChild(s);});}
function pdfCarregar(){if(window.jspdf&&window.jspdf.jsPDF&&(new window.jspdf.jsPDF()).autoTable)return Promise.resolve(window.jspdf.jsPDF);
  if(!_pdfLib)_pdfLib=(async()=>{await pdfScript(...PDF_LIBS[0]);await pdfScript(...PDF_LIBS[1]);return window.jspdf.jsPDF;})().catch(e=>{_pdfLib=null;throw e;});
  return _pdfLib;}
function pdfNomeArq(t){return String(t||'relatorio').normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[^A-Za-z0-9]+/g,'-').replace(/^-|-$/g,'')||'relatorio';}
async function relatorioPDF(o){
  const JsPDF=await pdfCarregar();
  const doc=new JsPDF({orientation:o.paisagem===false?'p':'l',unit:'mm',format:'a4'});
  const W=doc.internal.pageSize.getWidth(),H=doc.internal.pageSize.getHeight(),M=10,TOPO=22;
  const nome=(typeof footNome==='function'?footNome():'')||'Restaurante';
  const cab=()=>{doc.setFont('helvetica','bold');doc.setFontSize(12);doc.setTextColor(29,53,115);doc.text(nome,M,M+4);
    doc.setFont('helvetica','normal');doc.setFontSize(9);doc.setTextColor(90,90,90);doc.text(o.titulo||'',M,M+9.5);doc.setTextColor(0,0,0);};
  /* colunas com larg = largura fixa (o texto longo é cortado com …); sem larg = largura do maior valor, e a sobra é repartida.
     Se os números não cabem em fs, a letra desce de 0,25 em 0,25 até caber (mínimo 6 pt). */
  const util=W-2*M,fixas=o.colunas.reduce((s,c)=>s+(c.larg||0),0),autos=o.colunas.map((c,i)=>c.larg?-1:i).filter(i=>i>=0);
  const pad={top:1.2,bottom:1.2,left:1,right:1};
  let fs=o.fonte||8,larg;
  const medir=f=>{doc.setFontSize(f);return o.colunas.map((c,i)=>{if(c.larg)return c.larg;doc.setFont('helvetica','bold');let m=doc.getTextWidth(String(c.cab));
    o.linhas.forEach(l=>{m=Math.max(m,doc.getTextWidth(String(l.cels[i]==null?'':l.cels[i])));});return m+pad.left+pad.right+.6;});};
  for(;;){larg=medir(fs);const tot=larg.reduce((a,b)=>a+b,0);if(tot<=util||fs<=6)break;fs-=.25;}
  const sobra=util-larg.reduce((a,b)=>a+b,0);if(sobra>0&&autos.length)autos.forEach(i=>{larg[i]+=sobra/autos.length;});
  const estilos={};o.colunas.forEach((c,i)=>{estilos[i]={halign:c.alin||(i?'right':'left'),cellWidth:larg[i],overflow:'ellipsize'};});
  const base={styles:{font:'helvetica',fontSize:fs,cellPadding:pad,lineColor:[220,220,220],lineWidth:.1,textColor:[30,30,30],overflow:'ellipsize'},
    headStyles:{fillColor:[29,53,115],textColor:255,fontStyle:'bold',halign:'right'},columnStyles:estilos,margin:{left:M,right:M,top:TOPO,bottom:M},theme:'grid',showHead:'everyPage',didDrawPage:cab};
  const estilo=t=>t==='grupo'?{fontStyle:'bold',fillColor:[238,241,248]}:t==='total'?{fontStyle:'bold',fillColor:[246,240,228]}:t==='sub'?{textColor:[80,80,80]}:{};
  const corpo=l=>l.cels.map((v,i)=>({content:String(v==null?'':v),styles:Object.assign({},estilo(l.tipo),i===0&&l.tipo==='sub'?{cellPadding:Object.assign({},pad,{left:3})}:{})}));
  /* quebra de página própria: capacidade pela altura de uma linha de uma linha só; grupo não fica no fim da página */
  const rowH=fs/doc.internal.scaleFactor*doc.getLineHeightFactor()+pad.top+pad.bottom,cabH=rowH;
  const cap=Math.max(2,Math.floor((H-M-TOPO-cabH)/rowH)-1);
  const pags=[];let i=0;const L=o.linhas;
  while(i<L.length){let f=Math.min(L.length,i+cap);if(f<L.length){while(f>i+1&&L[f-1].tipo==='grupo')f--;}pags.push(L.slice(i,f));i=f;}
  if(!pags.length)pags.push([]);
  pags.forEach((p,n)=>{if(n)doc.addPage();doc.autoTable(Object.assign({},base,{head:[o.colunas.map(c=>c.cab)],body:p.map(corpo),startY:TOPO}));});
  const n=doc.getNumberOfPages();
  if(n>1)for(let p=1;p<=n;p++){doc.setPage(p);doc.setFont('helvetica','normal');doc.setFontSize(8);doc.setTextColor(120,120,120);doc.text(p+'/'+n,W-M,M+4,{align:'right'});}
  doc.save(o.arquivo||'relatorio.pdf');
  return {paginas:n,linhas:L.length,fonte:fs};}
