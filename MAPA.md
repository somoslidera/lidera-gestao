# MAPA do código do Flow

Gerado por `python3 tools/mapa.py` a partir do corte do `index.html` em `src/` (#201). Não edite à mão.
Cada linha começa com o arquivo em `src/`: `arquivo:N ===== TÍTULO` é um banner de seção na
linha N; `arquivo: nome:N …` são as funções e constantes de nível superior e a linha de cada uma.
Busque o nome aqui e abra só o trecho do arquivo. Enquanto o `src/` não é commitado, edite o
`index.html` (a função fica no banner de mesmo título) e rode o comando acima antes do PR.
`src/dados/` (textos fixos) aparece só pelo nome. 2811 símbolos.

## nucleo

src/js/nucleo/01-lidera-gestao-v2-gestao-financeira-p.js:1 ===== LIDERA GESTÃO v2, gestão financeira p/ restaurante
src/js/nucleo/01-lidera-gestao-v2-gestao-financeira-p.js:131 ===== MOTOR DE CÁLCULO
src/js/nucleo/01-lidera-gestao-v2-gestao-financeira-p.js: STORE_KEY:5 fmtBRL:6 fmtN:7 fmtPct:8 fmtMoneyInput:10 fmtUnitInput:12 lmVunInput:13 lmVunBlur:14 moneyMask:15 moneyVal:16 uid:17 $:18 clamp:19 UNIDADES:21 BASE:22 TO_BASE:23 USYM:24 BSYM:25 ULABEL:26 uSym:27 bSym:28 DEF_CAT_INSUMO:29
src/js/nucleo/01-lidera-gestao-v2-gestao-financeira-p.js: DEF_CAT_PRATO:30 CAT_INSUMO:31 dbCats:32 ordPt:33 catPratoEmUso:34 catPratoSync:35 catList:36 isCatPadrao:37 subOptionsCMV:38 catOptions:39 fornOptions:40 fornDatalist:41 ensureFornecedor:42 load:45 save:46 saveNow:48 seed:60
src/js/nucleo/01-lidera-gestao-v2-gestao-financeira-p.js: custoInsumoBase:132
src/js/nucleo/02-roteador.js:1 ===== ROTEADOR
src/js/nucleo/02-roteador.js:35 ===== Endereço por tela e voltar/avançar do navegador
src/js/nucleo/02-roteador.js:94 ===== Menu lateral com subpáginas, subitens ocultáveis e menu escondido no computador
src/js/nucleo/02-roteador.js: ROUTES:2 go:25 toggleSidebar:34 ROTA_SLUG:41 PROD_ABAS:43 PROD_ABA_DO_SLUG:44 ROTA_ABAS:46 rotaInv:49 ROTA_DO_SLUG:50 rotaLer:51 rotaAplicaAba:55 rotaHashDe:59 rotaModalAberto:63 rotaAppVisivel:64 rotaTelaVisivel:65 rotaUrl:68 rotaSt:69 rotaSairDoApp:70 rotaPush:75
src/js/nucleo/02-roteador.js: rotaSoModalAntes:77 rotaSeta:78 ROTA_FIN_NOMES:79 rotaPodeTela:80 rotaIrTela:81 rotaTrilhaHTML:82 rotaNavAtualiza:89 NAV_SUB:102 ICO_CHEV:106 ICO_OLHO:107 ICO_OLHO_OFF:108 ICO_CADEADO:109 ICO_LAPIS:110 navLer:112 navGrava:113 navOcultosChave:114 navOcultos:115
src/js/nucleo/02-roteador.js: navAbertos:116 navSubItens:117 navContadores:120 navSubAtualiza:126 navSubAlterna:161 navEditar:162 navOcultoSet:163 navRestaurar:165 navSubClique:166 sideEscondido:182 sideAplica:183 sideAlterna:187 rotaSync:194 rotaModalVer:204 fecharTopo:209 normData:231 footNome:306
src/js/nucleo/02-roteador.js: footPodeConta:307 renderFoot:308 applyTheme:311 temaPainel:313 temaApp:314 toggleTheme:315 TEMAS:319 TEMAS_OPCIONAIS:323 temaAtual:324 temaFonte:325 aplicarTema:326 temaEscolher:330 temaCardHtml:331 toastHtml:340 toast:341 modal:342 closeModal:343
src/js/nucleo/03-ajustes-de-interface-19-11-2026.js:1 ===== AJUSTES DE INTERFACE
src/js/nucleo/03-ajustes-de-interface-19-11-2026.js: UX_SVG:7 UX_P:8 UX_EMOJI:22 UX_RE:23 UX_GEAR:24 uxIcones:25 uxTabelas:29 kpiFit:37 uxAplicar:44 uxAgendar:46 THF_ANIM:57 THF_RAIZ:58 thfCab:62 thfTabelas:66 thfOv:69 thfEhRolador:71 THF_CAMPOS:80 thfTemCampos:82 thfBarras:84 thfFundo:97
src/js/nucleo/03-ajustes-de-interface-19-11-2026.js: abasFixasAjusta:102 abasPresas:114 lcFunilAltura:120 abasAltPara:127 thfAjusta:133 thfFaixa:169 thfSombra:171 thfAgendar:178 uxConfirma:186 uxFinTop:197
src/js/nucleo/04-helpers.js:1 ===== HELPERS
src/js/nucleo/04-helpers.js:5 ===== SAAS: AUTH + NUVEM + ADMIN
src/js/nucleo/04-helpers.js:23 ===== Notificações internas. Ficam no JSON do restaurante; cada sessão puxa a nuvem a cada 45 s.
src/js/nucleo/04-helpers.js:294 ===== Gravação de chaves no JSON de outro restaurante
src/js/nucleo/04-helpers.js: filtrarLinhas:2 emptyState:3 SUPA_URL:6 pode:10 podeArea:12 meusSetores:13 setorPermitido:14 podeIdeal:16 souDoPrincipal:17 podeVerValores:19 armazensPermitidos:20 quemSou:21 meuEmail:22 notifs:25 notificar:26 notifParaMim:28 notifMinhas:31 notifLida:32 renderBell:33
src/js/nucleo/04-helpers.js: NOTIF_ICO_ABA:37 NOTIF_ICO_SINO:41 notifArea:42 NOTIF_AREAS:43 notifIco:44 notifSwitchHTML:47 notifItemHTML:49 bellListaHTML:51 NTF_MOV:57 ntfSaiDaLista:59 ntfSome:60 ntfSwipeInit:64 notifQuando:73 folhaLogoHTML:77 pgWrap:78 prLimpo:79 prEnxuga:81 prVazios:89
src/js/nucleo/04-helpers.js: estPosImprimir:91 imprimirTela:122 ddMais:165 ddToggle:166 ddFora:167 dicaAlvo:172 dicaFoco:173 dicaDesfoca:174 dicaTeclaAlvo:175 dicaHTML:176 dicaBal:177 dicaHover:178 dicaSai:179 dicaClick:180 dicaAbrir:181 dicaFechar:188 dicaFora:191 dicaTecla:192 dicaRola:193
src/js/nucleo/04-helpers.js: ddFechar:194 topFit:200 topFitAgenda:224 topFitIniciar:225 bellToggle:229 bellFora:230 bellLerTodas:232 bellRedesenha:239 bellVerTodas:240 notifDiaRot:243 notifListaFiltrada:244 notifListaInner:247 notifListaPag:250 viewNotificacoes:251 bellMarcar:261
src/js/nucleo/04-helpers.js: bellDesmarcarTodas:265 bellAbrir:266 iniciarPoll:274 cloudPoll:276 cloudPollUma:277 emptyDB:291 dbDaOrg:293 ORG_GRAVAR_TENTATIVAS:304 orgDadosAplicar:305 orgDadosCache:313 localBackupKey:316 localBackupBaseKey:317 bkpGravar:323 bkpLimpar:331 bkpLer:332 setSaveStatus:338
src/js/nucleo/04-helpers.js: pushCloud:352
src/js/nucleo/05-mesclagem-3-way-multiusuario-combina.js:1 ===== Mesclagem 3-way
src/js/nucleo/05-mesclagem-3-way-multiusuario-combina.js:81 ===== Falha ao salvar na nuvem: registro
src/js/nucleo/05-mesclagem-3-way-multiusuario-combina.js:274 ===== Alterações que não chegaram à nuvem
src/js/nucleo/05-mesclagem-3-way-multiusuario-combina.js: _cloneDB:2 _eq:3 _igualDado:6 _isRec:15 _isIdMap:16 _mergeArr:17 _mergeUnion:31 _temSaldo:39 _saldoPor:40 _mergeRegSaldo:41 _isObjPlano:54 _mergeRegistro:55 _mergeCampos:59 _mergeObj:66 merge3:74 salvarFalhaChave:86 salvarFalhaReg:87
src/js/nucleo/05-mesclagem-3-way-multiusuario-combina.js: salvarFalhaEnviar:96 cloudCommit:99 cloudFlush:129 scheduleRetry:150 avisarConflito:155 conflitoRecarregar:166 conflitoJuntar:167 reRenderVista:170 salvarAoEsconder:180 chamarFn:185 bootApp:188 afterAuth:195 entrarClienteRouter:208
src/js/nucleo/05-mesclagem-3-way-multiusuario-combina.js: showUnidades:220 abrirUnidade:230 acessoLogin:235 entrarComoCliente:239 BKP_ROTULOS:282 bkpResumo:284 bkpAvaliar:296 bkpJuntar:302 checarBackupPendente:306 descartarBackup:329 restaurarBackup:330 aplicarAcessoMembro:343 OLHO_ICO:353
src/js/nucleo/05-mesclagem-3-way-multiusuario-combina.js: senhaCampo:356 senhaOlhoSegura:359 senhaOlhoEstado:360 senhaOlho:361 senhaEsconder:366 LOGIN_ARTE:377 authHTML:381 authBox:389 showLogin:390 hideLogin:400 authErr:401 doLogin:402 doSignup:404 sairConfirma:408 logout:412 secMsg:415
src/js/nucleo/05-mesclagem-3-way-multiusuario-combina.js: trocarSenha:417 telaEsqueci:431 doEsqueci:442 telaNovaSenha:455 doNovaSenha:465 telaMensagem:476 bannerCloud:479 adminBox:483 hideAdmin:484 withDB:485
src/js/nucleo/06-revisao-geral-de-12-11-2026-saude-dos.js:1 ===== Revisão geral de 12/11/2026: saúde dos dados, trava de data, versão nova e registro de er…
src/js/nucleo/06-revisao-geral-de-12-11-2026-saude-dos.js: dataValida:4 dataForaDoComum:5 anoErrado:6 saudeDados:7 saudeLinhas:15 adminSaudeDe:25 adminSaudeBuscar:26 adminSaudeHTML:29 adminSaudeSelo:32 lmDatasConferir:34 datasAnoRuins:39 datasAnoNova:40 datasAnoBannerHTML:41 datasAnoModal:43
src/js/nucleo/06-revisao-geral-de-12-11-2026-saude-dos.js: datasAnoCorrigir:56 VER_MAIOR:64 verChecar:66 salvarAntesDeSair:72 verRecarregar:78 verAtualizar:79 verAviso:84 NOVIDADES:90 novChave:102 novVista:103 novFechar:104 novChecar:105
src/js/nucleo/07-rascunho-no-aparelho-e-tela-estavel-29.js:1 ===== Rascunho no aparelho e tela estável
src/js/nucleo/07-rascunho-no-aparelho-e-tela-estavel-29.js: RASC_DIAS:8 RASC_FEM:9 RASC_NOMES:10 rascUsuario:11 rascOrg:12 rascChave:13 rascLer:14 rascLimpar:15 rascNaoTerminado:16 RASC_ULT:17 rascPreenchido:18 rascEstado:20 rascResumo:34 rascQuando:43 rascTick:46 rascBarHTML:52 rascOferecerModal:53
src/js/nucleo/07-rascunho-no-aparelho-e-tela-estavel-29.js: rascContinuar:56 rascAvisoInicial:80 telaEmAndamento:91 telaRedesenhar:99 telaAvisoNovidades:103 telaDepoisDaNuvem:107

## cardapio-producao

src/js/cardapio-producao/01-revenda-09-11-2026-produto-vendido-como.js:1 ===== REVENDA: produto vendido como chega.
src/js/cardapio-producao/01-revenda-09-11-2026-produto-vendido-como.js:98 ===== CANAIS DE VENDA
src/js/cardapio-producao/01-revenda-09-11-2026-produto-vendido-como.js: REV_DOSE_RE:9 revendaNomeQtd:10 embNomeQtd:17 revendaQtdBase:25 revendaSemConteudo:26 revendaComps:27 fRev:29 fichaDoseDe:30 fichaDoseCandidata:32 revendaDoseNome:33 revendaDoseSync:34 fichaRevendaDe:45 fichaRevendaCandidata:47
src/js/cardapio-producao/01-revenda-09-11-2026-produto-vendido-como.js: revendaSync:48 revendaDesfazer:57 revendaNormalizar:58 updRevenda:66 updDose:76 custoFicha:81 custoProduto:84 pesoFichaKg:87 custoPorKgFicha:91 impostoVarPct:95 impostoMensal:96 regimeLabel:97 CANAIS_MAX:103 canaisVenda:104
src/js/cardapio-producao/01-revenda-09-11-2026-produto-vendido-como.js: canalPorId:105 canalMix:106 canalTaxa:107 mixDelivery:108 mixBalcao:109 precoDoCanal:110 metricasCanal:111 metricasFicha:123 cmvAlvoRef:140 cmvUpRef:141 cmvClasse:142 cmvCorRef:143 healthFicha:144 fichasVendaveis:145
src/js/cardapio-producao/01-revenda-09-11-2026-produto-vendido-como.js: INSS_FAIXAS_2026:147 inssFaixas:148 inssProgressivo:149 folhaCampos:152 funcExtras:153 custoFuncionario:157 PROV_13:176 folhaTotal:177 custoSocio:178 proLaboreTotal:179 custosEstruturais:180 CUSTOS_FIXOS_ARQUIVADO:194
src/js/cardapio-producao/01-revenda-09-11-2026-produto-vendido-como.js: custosFixosAtivos:195 custosFixosTotais:196
src/js/cardapio-producao/02-fichas-tecnicas.js:1 ===== FICHAS TÉCNICAS
src/js/cardapio-producao/02-fichas-tecnicas.js:102 ===== Setor da ficha escolhido à mão
src/js/cardapio-producao/02-fichas-tecnicas.js:144 ===== Grade de fichas: cartão compacto com foto, nome e categoria, uma linha de
src/js/cardapio-producao/02-fichas-tecnicas.js:151 ===== Ícone ilustrativo do prato
src/js/cardapio-producao/02-fichas-tecnicas.js: hoje:4 viewFichas:6 souAdminConta:47 subprodLotePreps:49 subprodLoteVisivel:50 subprodLoteVisiveis:51 subprodLoteFora:53 subprodLoteAbrir:55 subprodLoteModal:56 subprodLoteToggle:67 subprodLoteFiltrar:69 subprodLoteMarcar:71 subprodLoteMudancas:73
src/js/cardapio-producao/02-fichas-tecnicas.js: subprodLoteResumo:74 subprodLoteAplicar:76 fichasArmLoteModal:89 fichasArmLoteVisiveis:99 fichasArmLoteMarcar:100 fichasArmLoteAplicar:101 fichaSetorPode:105 prepSetorPode:107 fichaSetoresValidos:108 fichaSetorNomes:109 fichaSetorResumo:111
src/js/cardapio-producao/02-fichas-tecnicas.js: fichaSetorCampoHTML:114 fichaSetorLer:118 fichasSetorItens:121 fichasSetorVisiveis:124 fichasSetorAbrir:125 fichasSetorModal:126 fichasSetorToggle:138 fichasSetorMarcar:139 fichasSetorAplicar:140 FC_HUES:147 fcHue:148 fcFotoOk:150
src/js/cardapio-producao/03-icone-ilustrativo-do-prato-271.js:66 ===== PORÇÃO do preparado: quanto é uma porção e como se chama
src/js/cardapio-producao/03-icone-ilustrativo-do-prato-271.js:197 ===== FICHA MODULAR
src/js/cardapio-producao/03-icone-ilustrativo-do-prato-271.js: PRATO_FOTO_CATS:1 pratoFotoCasa:22 pratoFotoCat:29 pratoIcoSVG:30 fcFotoHTML:32 fcNumHTML:40 fcActsHTML:41 fichaImprimirCard:43 fichaNovaCard:44 fichaCard:46 prepUnG:69 prepUnPeso:70 prepUnEqTxt:71 prepUnPesoTxt:72 prepPorcao:73
src/js/cardapio-producao/03-icone-ilustrativo-do-prato-271.js: prepPlural:74 prepPorcoesDe:75 prepPorcaoTxt:76 prepCustoPorcao:77 preparadoCard:78 duplicarFicha:95 filtrarCards:96 novoPreparado:97 prepTab:98 updPrepPreview:99 fxResumo:106 editPreparado:108 renderRendForn:178 savePreparado:181
src/js/cardapio-producao/03-icone-ilustrativo-do-prato-271.js: duplicarPreparado:195 opcaoCusto:200 custoLink:201 custoModular:202 linkOpts:206 modOptRow:207 modularModalHTML:216 editModular:244 modRerender:249 modUpdCusto:250 modAddModulo:251 modDelModulo:252 modAddOpcao:253 modDelOpcao:254
src/js/cardapio-producao/03-icone-ilustrativo-do-prato-271.js: modSetPadrao:255 modToggleLink:256 saveModular:260 modularFichaCard:264 duplicarModular:277 delModular:278 simularPreco:280 simRecalc:300 fichaAOA:316 baixarModeloFichas:324 exportFichas:329 importarFichas:334 aplicarImportFichas:338
src/js/cardapio-producao/03-icone-ilustrativo-do-prato-271.js: editFicha:357 fichaTab:443 renderFichaFoto:448 fichaFoto:454 nNum:458 renderInsumosPanel:459 fichaCompQty:501 fichaCompUnit:506 fichaInsumoSearch:507 addCompById:514 toggleNovoInsumo:516 salvarNovoInsumoFicha:533 renderModoList:541
src/js/cardapio-producao/03-icone-ilustrativo-do-prato-271.js: addModo:547 fichaCustoAtual:548 recalcFicha:549 coletarPrecosCanais:581 coletarFichaForm:585 saveFicha:593 delFicha:598 imprimirFicha:599 imprimirPreparado:630
src/js/cardapio-producao/04-engenharia-de-menu.js:1 ===== ENGENHARIA DE MENU
src/js/cardapio-producao/04-engenharia-de-menu.js: engSetCat:7 engSetModo:8 classificar:9 ENG_COR:26 ENG_GLYPH:27 ENG_GUIA:28 ENG_GUIA_MC:29 ENG_QUAD_CMV:30 ENG_QUAD_MC:31 engTag:32 viewEngenharia:33
src/js/cardapio-producao/05-mapa-do-buffet-nativo-usa-nossas-fichas.js:1 ===== MAPA DO BUFFET
src/js/cardapio-producao/05-mapa-do-buffet-nativo-usa-nossas-fichas.js:129 ===== BUFFET DO DIA
src/js/cardapio-producao/05-mapa-do-buffet-nativo-usa-nossas-fichas.js: CMV_ALVO_BUFFET:2 custoPorKgItem:4 buffetData:9 buffetNormCubas:26 cubaHTML:28 buffetArea:29 buffetLegenda:30 prMapa:32 cubaCol:35 viewBuffet:39 buffetAddCuba:103 buffetUpdCuba:107 buffetDelCuba:108 buffetRot:109
src/js/cardapio-producao/05-mapa-do-buffet-nativo-usa-nossas-fichas.js: buffetDeselect:110 buffetCubaDown:111 buffetCubaMove:118 buffetCubaUp:124 BD_SEM:138 bdDias:139 bdCurData:140 bdIso:141 bdIsoAdd:142 bdSem:143 bdCurto:144 bdN:145 bdInp:146 bdKg:147 bdKgN:148 bdPct:149 bdHtml:150 bdNumIn:152
src/js/cardapio-producao/05-mapa-do-buffet-nativo-usa-nossas-fichas.js: bdPk:154 bdPl:155 bdRef:156 bdNome:157 bdCuba:158 bdCubasOrdem:159 bdCusto:160 bdInsZero:161 bdItemCalc:162 bdDiaCalc:173 bdTocar:200 bdNovoItem:204 bdCriar:205 bdApagarDia:211 bdIr:213 bdItem:214 bdAdd:215 bdDel:217
src/js/cardapio-producao/05-mapa-do-buffet-nativo-usa-nossas-fichas.js: bdSetPrato:220 bdSetNome:225 bdLista:226 bdSet:227 bdSetExtra:229 bdAcabou:233 bdMais:234 bdRepPadrao:235 bdRepAdd:236 bdRepDel:240 bdSetDia:241 bdFoco:249 bdAbrirDia:250 bdRelDoDia:251 bdRefresh:253 bdResHTML:258 bdRepsHTML:263
src/js/cardapio-producao/05-mapa-do-buffet-nativo-usa-nossas-fichas.js: bdKpisHTML:266 bdTotHTML:272 bdRecTxt:278 bdFechHTML:279 bdBoardHTML:290 buffetTabsHTML:298 bdOpcoesPratos:299 bdRowHTML:302 bdViewDia:323 bdPeriodo:384 bdPerIr:389 bdSimVal:393 bdRel:394 bdRelSimReceita:418 bdRelLead:419
src/js/cardapio-producao/05-mapa-do-buffet-nativo-usa-nossas-fichas.js: bdRelNums:430 bdRelAchados:433 bdRelPend:457 bdRelSecs:472 bdPerBarHTML:525 bdViewHist:535 bdRelImprimir:550 bdFolhaModal:570 bdFolha:583 BD_DOW:611 bdSemKey:612 bdTemPeso:613 bdTemPratos:614 bdDiaTemFech:615 bdProxAberto:616
src/js/cardapio-producao/05-mapa-do-buffet-nativo-usa-nossas-fichas.js: bdItensCopia:618 bdCopiarDia:621 bdCopiarModal:623 bdCopiarPara:641 bdCopiarResto:645 bdCopiarDe:647 bdSemDias:652 bdSemLinhasDe:653 bdSemCalc:657 bdSemMedias:669 bdSemIr:673 bdSemAdd:674 bdSemPendDel:676 bdSemEscolhe:677
src/js/cardapio-producao/05-mapa-do-buffet-nativo-usa-nossas-fichas.js: bdSemPendNome:681 bdSemPendCusto:684 bdSemSet:685 bdSemLimparDia:696 bdSemDiaAcao:699 bdSemCopiarAnterior:705 bdSemDoMapa:707 bdSemLimpar:711 bdSemKpisHTML:713 bdSemFootHTML:721 bdSemCatHTML:730 bdSemRefresh:733 bdViewSem:736
src/js/cardapio-producao/05-mapa-do-buffet-nativo-usa-nossas-fichas.js: bdSemImprimir:792
src/js/cardapio-producao/06-ordem-de-producao-09-11-2026-pedido-do.js:1 ===== ORDEM DE PRODUÇÃO
src/js/cardapio-producao/06-ordem-de-producao-09-11-2026-pedido-do.js:120 ===== #126: a tela Produção em sub-abas, ordens em cartões resumidos com
src/js/cardapio-producao/06-ordem-de-producao-09-11-2026-pedido-do.js: estOrdens:5 OP_STATUS:6 opStatusTag:7 opArmPadrao:8 opQtdUni:9 OP_DIM:14 opForaEscala:15 opItQtd:16 opItAviso:20 opQtdTxt:21 opInsumos:22 opAchar:28 opGrava:29 opNova:30 opSalvarNova:31 opEditar:37 opFootNovoHTML:58
src/js/cardapio-producao/06-ordem-de-producao-09-11-2026-pedido-do.js: opPrincipal:63 opFootGravadaHTML:69 opDuplicar:79 opSet:82 opAddItem:83 opSetQtd:84 opDelItem:85 opCancelar:86 opGerarRequisicao:88 opProduzirMenu:94 opProduzir:96 opRegistrar:99 opImprimir:102 OP_ORD_STATUS:124 opNums:126
src/js/cardapio-producao/06-ordem-de-producao-09-11-2026-pedido-do.js: opFechadaSt:127 opContaSt:128 opFiltradas:129 opCartaoHTML:138 opListaHTML:148 opFiltro:152 opLimparFiltros:154 opSecaoHTML:155 PROD_ORDS:169 prodPrefChave:171 prodPref:172 prodPrefSet:173 PROD_HUES:174 prodHue:175
src/js/cardapio-producao/06-ordem-de-producao-09-11-2026-pedido-do.js: prodAvatarHTML:177 prodQtd:178 prodQtdCel:180 prodLinhas:181 prodOrdena:189 prodPillsHTML:195 prodAcoesHTML:197 prodListaHTML:198 prodListaRender:217 prodTodosAlterna:218 prodVis:219 prodPorcHTML:220 prodSemSubHTML:229
src/js/cardapio-producao/06-ordem-de-producao-09-11-2026-pedido-do.js: prodRegistradasHTML:230 prodAbasHTML:236 prodTopHTML:237 estProducaoHTML:240 estProdComparacaoHTML:245 EST_PROD_RET:263 estProdRetDe:264 estProdParaMuda:265 estProdRetHint:266 estProdIdsPermitidos:267 estProdArmsDoMembro:268
src/js/cardapio-producao/06-ordem-de-producao-09-11-2026-pedido-do.js: PROD_MEDIA_LIMITE:278 prodMedia:279 prodForaMedia:281 prodQtdMediaTxt:283 prodForaMediaTxt:284 prodMediaAviso:285 estProducaoModal:289 estProdFornPadrao:311 estProdEsperado:312 estProdPiso:314 estProdAprovHTML:315
src/js/cardapio-producao/06-ordem-de-producao-09-11-2026-pedido-do.js: estProdPorcoes:319 estProdRecalc:320 estProducaoSalvar:331 estProducaoVer:352 REQ_TURNOS:358 REQ_STATUS:360 estReqStatusTag:361 estReqEditavel:362 estReqEmFila:363 estReqConcluida:364 estReqHoras:365 estReqTetoDe:366
src/js/cardapio-producao/06-ordem-de-producao-09-11-2026-pedido-do.js: estReqTeto:367 estReqAcimaTeto:368 estReqEnviar:369 estReqIniciar:376 estReqPronta:377 estReqCancelar:381 estReqConcluirModal:386 estReqConcluir:398 estReqConfirmar:407 estReqDestinoPadrao:409 estRequisicoesHTML:410
src/js/cardapio-producao/06-ordem-de-producao-09-11-2026-pedido-do.js: estArmCozinhaRapido:424 estReqSetoresDestino:425 estReqDestinoOk:427 estReqMinha:428 estReqNova:429 estReqAbrir:433 estReqDel:434 estReqArredonda:440 estQReq:448 estQReqOrig:449 estReqDiaSemana:454 estReqMediaVendas:456
src/js/cardapio-producao/06-ordem-de-producao-09-11-2026-pedido-do.js: estReqEditorHTML:459 estReqImprimir:500 estReqSet:514 estReqInsRel:519 estReqSetoresDosComps:525 estReqCompsRel:528 estReqSetoresDaFicha:531 estReqInsLigado:533 estReqSetorFiltra:536 estReqNoSetor:538 estReqPrepsHTML:542
src/js/cardapio-producao/06-ordem-de-producao-09-11-2026-pedido-do.js: estReqPratosDoSetor:548 estReqInsHTML:550 estReqPrato:553 estReqPreencherMedia:554 estReqComMargem:558 estReqMargemPratos:559 estReqMargem:561 estReqMargemHTML:562 estReqCopiarUltima:568 estReqGerar:570 estReqQtd:579
src/js/cardapio-producao/06-ordem-de-producao-09-11-2026-pedido-do.js: estReqRemItem:580 estReqAvulsoEscolher:582 estReqAddItem:583 estReqConfirmar:586

## financeiro

src/js/financeiro/01-espelhar-custos-fixos-da-anamnese-aba.js:1 ===== Espelhar custos fixos da anamnese → aba Custos Fixos
src/js/financeiro/01-espelhar-custos-fixos-da-anamnese-aba.js: anamneseFixosItens:2 syncAnamneseCustosFixos:36
src/js/financeiro/02-faturamento.js:1 ===== FATURAMENTO
src/js/financeiro/02-faturamento.js: viewFaturamento:2 editMixIfood:38 saveMixIfood:47
src/js/financeiro/03-categorias-lancamentos-dre-fluxo-de.js:1 ===== Categorias + Lançamentos
src/js/financeiro/03-categorias-lancamentos-dre-fluxo-de.js:61 ===== período livre do Financeiro · vale para Lançamentos, Contas a Pagar/Receber e Fluxo
src/js/financeiro/03-categorias-lancamentos-dre-fluxo-de.js:123 ===== COMPETÊNCIA × CAIXA
src/js/financeiro/03-categorias-lancamentos-dre-fluxo-de.js:139 ===== FISCAL × FINANCEIRO · pagamento definido depois da nota
src/js/financeiro/03-categorias-lancamentos-dre-fluxo-de.js:242 ===== BOLETOS · leitura da linha digitável e do código de barras, sem IA e sem serviço externo
src/js/financeiro/03-categorias-lancamentos-dre-fluxo-de.js: CMV_SUBS_PADRAO:2 CMV_SUBS_ANTIGAS:3 migrarSubsCMV:4 DRE_DEFAULT:18 FORMAS_DEFAULT:33 FORMAS_LADO_PADRAO:37 formaLado:38 formaLadoSet:39 formaLadoDel:40 ladoDeGrupo:41 formasDoLado:43 formaOptsHTML:46 migrarLadoFormas:49 hojeISO:55 ymOf:56
src/js/financeiro/03-categorias-lancamentos-dre-fluxo-de.js: fmtDataBR:57 ymLabel:58 finRangeAtivo:63 finRange:64 finSetDe:65 finSetAte:66 finLimparPeriodo:67 finAtalho:68 finPeriodoHTML:70 finFiltroAtivo:78 finFiltroOk:79 finFiltroBarHTML:80 liqDoPeriodo:87 liqDataExib:92 lancSetFiltro:93
src/js/financeiro/03-categorias-lancamentos-dre-fluxo-de.js: lancSetFiltroData:94 lancLimparFiltro:95 NF_INT_RE:100 nfInterna:101 nfKey:102 nfProximaInterna:103 lmNumerarSemNF:108 nfJaLancada:115 curYM:118 ymNow:119 ymMinus1:120 grupoTipo:121 lancMes:122 diasSoma:129 mesesSoma:131 liqValor:136
src/js/financeiro/03-categorias-lancamentos-dre-fluxo-de.js: sepAtivo:144 podeFinPagto:145 podeFinNota:146 finSoLanc:147 finTabsPermitidas:148 podeAbrirDre:150 finTabAjustar:151 liqCobr:153 liqExtras:154 liqPagoDe:156 liqExtrasDe:157 liqExtrasTxt:158 pagtoPendentes:159 pagtoNavBadge:164
src/js/financeiro/03-categorias-lancamentos-dre-fluxo-de.js: pagtoPendHTML:165 pagtoDefinirModal:180 pagtoSalvar:187 lmParcCopia:195 lmParcGuardar:196 lmParcCancelar:197 prmSepSet:201 prmSepHTML:202 liqDe:207 liqDoMes:217 liqAtrasadasAntes:228 liqNome:233 liqAgrupar:236 BOL_BANCOS:246
src/js/financeiro/03-categorias-lancamentos-dre-fluxo-de.js: BOL_SEGMENTOS:247 bolDig:248 bolMod10:249 bolMod11Banco:250 bolMod11Arrec:251 bolISO:252 bolVencDoFator:254 bolCodParaLinha:256 bolLinhaParaCod:258 bolLer:261 bolLinhaFmt:278 bolAcharNoTexto:281 BOL_ITF:288 bolITFModulos:289 bolITFSvg:290
src/js/financeiro/03-categorias-lancamentos-dre-fluxo-de.js: BOL_BUCKET:297 bolMapa:300 bolPode:301 bolNuvem:302 bolChaveG:303 bolDeG:304 bolDeConta:306 bolAlvoG:307 bolAlvoConta:308 bolAlvoRasc:309 bolAlvoRec:310 bolAlvoInfo:314 bolLimpaVazio:317 bolNomeRec:318 bolOndeEsta:320 bolTam:321 bolH:322
src/js/financeiro/03-categorias-lancamentos-dre-fluxo-de.js: bolSelo:324 bolConfere:326 bolSecHTML:330 bolSecRender:363 viewFinanceiroSoLista:364 bolMsg:366 bolInput:367 bolAplicar:372 bolRemoverLinha:378 bolCopiarTxt:379 bolCopiar:381 bolAmpliar:382 bolAmpliarFechar:387 bolB64Blob:389 bolAnexar:390
src/js/financeiro/03-categorias-lancamentos-dre-fluxo-de.js: bolAbrirAnexo:414 bolRemoverAnexo:419 bolScript:424 bolDetector:425 bolDetectar:429 bolCanvasDe:431 bolImgDe:433 bolLerImagem:434 bolLerPdf:436 bolLerArquivo:445 bolLerDeArquivo:446 bolCamera:449 bolCamMsg:461 bolCamAbrir:462 bolCamLuz:483
src/js/financeiro/03-categorias-lancamentos-dre-fluxo-de.js: bolCamZoom:484 bolCamFoto:485 bolCamFechar:487 bolGruposAbertos:489 bolDias:490 bolCandidatos:491 bolBuscarModal:497 bolBuscaInput:511 bolBuscaLer:514 bolBuscaMostrar:515 bolIrPara:526 bolGravarEm:527 bolBuscaVincular:528
src/js/financeiro/03-categorias-lancamentos-dre-fluxo-de.js: bolBuscaAvulsa:535 bolSecG:540
src/js/financeiro/04-detalhe-da-parcela-boleto-12-11-2026-de.js:1 ===== Detalhe da parcela / boleto: de Contas a Pagar/Receber, clicar na parcela mostra vencimen…
src/js/financeiro/04-detalhe-da-parcela-boleto-12-11-2026-de.js:27 ===== CNPJ do beneficiário e pagamento em lote pelo DDA
src/js/financeiro/04-detalhe-da-parcela-boleto-12-11-2026-de.js:121 ===== Baixa com a forma e a data reais
src/js/financeiro/04-detalhe-da-parcela-boleto-12-11-2026-de.js: liqNotaDe:5 liqNotaParcelas:6 liqMiniInfo:8 liqSitTxt:10 liqDetalhe:13 liqDetalheIr:14 liqDetalheBaixa:16 liqIrParaNota:20 docLimpo:32 docValido:33 docFmt:37 copiarTxt:38 fornReg:40 fornDocsDasNotas:42 fornDoc:44 fornDocSet:45
src/js/financeiro/04-detalhe-da-parcela-boleto-12-11-2026-de.js: fornCnpjCampo:47 benNome:51 benAbertos:52 benAtual:53 benSecG:54 benSecRender:55 benSecHTML:56 benSalvarDoc:83 benMarca:85 benMarcaTodos:86 benAbrir:87 benBaixar:88 liqDetalheRender:90 liqTogglePagoMulti:116 liqTogglePago:120
src/js/financeiro/04-detalhe-da-parcela-boleto-12-11-2026-de.js: baixaMapa:128 baixaDe:129 baixaChave:132 baixaApagar:133 baixaDesfazer:135 baixaAplicar:136 baixaResumo:141 contaBaixaRow:147 contaBaixaResumo:148 contaBaixaAplicar:150 baixaModal:152 baixaVoltar:166 baixaFechar:169 baixaConfirmar:170
src/js/financeiro/04-detalhe-da-parcela-boleto-12-11-2026-de.js: liqTodas:177 liqEntreDatas:178 saldoContas:180 saldoEm:183 liqEmAberto:186 aplicarLiquidacoes:192 liqParcelas:212 contasAbertas:220 contasAbertasMes:222 dreLanc:226 dreLancIntervalo:227 dreLancDe:228 dreEhBebida:242 dreCmvSplit:243
src/js/financeiro/04-detalhe-da-parcela-boleto-12-11-2026-de.js: dreCmvSplitDe:244 DRE_CENTROS:247 DRE_LUCRO_REF:255 reguaPLL:257
src/js/financeiro/05-taxas-de-cartao-pix-automaticas-no-dre.js:1 ===== Taxas de cartão/PIX automáticas no DRE
src/js/financeiro/05-taxas-de-cartao-pix-automaticas-no-dre.js:2 ===== MEIOS DE RECEBIMENTO
src/js/financeiro/05-taxas-de-cartao-pix-automaticas-no-dre.js:92 ===== Seletor de categoria › subcategoria
src/js/financeiro/05-taxas-de-cartao-pix-automaticas-no-dre.js: TAXA_SUB:6 sincronizarMeios:9 renomearMeio:20 meiosRec:29 meioPorId:30 meioTaxa:31 meioPrazo:32 MEIO_REGRAS:35 DIAS_SEMANA:36 meioRegra:37 meioRegraTxt:38 meioProximaData:41 meioReaplicar:49 receitaEhBruta:53 meioDoLanc:55
src/js/financeiro/05-taxas-de-cartao-pix-automaticas-no-dre.js: taxasRecebimento:63 taxaMediaRec:73 taxaInfo:75 ensureTaxaSubs:76 syncTaxaLanc:77 syncAllTaxas:80 addLancamento:83 LM_GC:91 catBtn:95 catBtnSet:96 catPickerOpen:97 catPickerRender:102 catPickerGrupo:108 catPickerPick:109
src/js/financeiro/05-taxas-de-cartao-pix-automaticas-no-dre.js: catPickerOut:110 catPickerKey:111 catPickerClose:112 insEmbDe:114 embEhAvulsa:117 lmEmbAvulsaNome:118 EMB_SIGLA:119 embFamilia:120 lmEmbAplica:122 custoRefsDe:129 custoEmbSuspeito:134 lmCustoEmbFora:138 lmEmbAviso:142 lmEntraTxt:152
src/js/financeiro/05-taxas-de-cartao-pix-automaticas-no-dre.js: lmEmbBloco:157 lmEmbEscolher:172 lmEmbWrap:176 lmEmbRefresh:177 lmBlank:178 lmTotalLinha:179 lmAgrupar:180 subDoGrupo:188 subOptions:189 lancarModal:191 lmPagtoSet:253 ehMobile:254 renderLmRowsMobile:260 renderLmRows:281
src/js/financeiro/05-taxas-de-cartao-pix-automaticas-no-dre.js: lmAplicarTodas:299 lmAtualizaTotal:303 lmSetTotal:306 lmReescalaParcelas:311 lmRecalc:313 lmDescCel:315 lmLoading:322 lmAcharInsumo:333 GRUPOS_SEM_ESTOQUE:349 grupoSemEstoque:350 lmProdutoCel:352 lmPadraoCompraModal:363
src/js/financeiro/05-taxas-de-cartao-pix-automaticas-no-dre.js: lmPadraoCompraSalvar:390 lmGuardaUni:397 lmDesvincular:398 lmVoltarLanc:401 lmVincularModal:402 lmAplicarVinculo:454 lvFiltrar:468 lmVincularExistente:476 lpSubRefresh:483 lpSubMaybeNew:484 updLpEmb:485 lmSalvarNovoProduto:490
src/js/financeiro/05-taxas-de-cartao-pix-automaticas-no-dre.js: lmEhBoleto:515 lmBolPadrao:516 lmBolExige:524 LM_BOL_VISTA:527 lmBolSync:528 lmFormaSet:529 lmParcelasCel:531 lmRow:539 lmGerarLista:540 lmNotaRows:542 lmNotaParcelasAtuais:543 lmNotaParcelar:547 lmNotaAplicarParcelas:553
src/js/financeiro/05-taxas-de-cartao-pix-automaticas-no-dre.js: lmCondLabel:560 lmNotaAutoCond:562 lmNotaParcInfo:568 lmParcelasModal:573 lmParcGerar:578 lmParcGerarSel:580 lmParcAdd:585 lmParcDel:587 lmParcSet:588 lmParcRender:592 lmParcLimpar:634 lmParcSemData:640 lmParcFechar:649 lmSubRefresh:660
src/js/financeiro/05-taxas-de-cartao-pix-automaticas-no-dre.js: lmAddRow:661 lmRemoveRow:662 lmIaStatus:664 lmFileToB64:665 lmComprimeImg:668 lmNorm:676 lmFuzzyFind:677 lmMatchCat:678 lmMatchSub:679 lmInferGrupo:680 lmLerNota:687
src/js/financeiro/06-financeiro.js:1 ===== FINANCEIRO
src/js/financeiro/06-financeiro.js: curFolhaYM:3 ICO_FOLHA:5 viewFolha:7 FIN_TEMPLATES:8 finAdd:19 finTouch:20 finList:21 finTabsLista:34 finTabsHTML:35 viewFinanceiro:38 finCard:57 FUNC_CATS_DEFAULT:63 funcCats:64 funcCatsRows:65 addFuncCat:66 delFuncCat:67 funcCatsModal:68
src/js/financeiro/06-financeiro.js: FOLHA_CAMPOS_SUGESTOES:76 folhaCamposRows:77 folhaCamposRefresh:83 folhaCampoAdd:84 folhaCampoAddNovo:87 folhaCampoDel:88 folhaCamposModal:91 funcExtrasModal:99 funcExtrasSave:111 funcExtrasCopiar:116 funcRmLanc:119 funcRmAllLancs:120 funcDel:121 rsParcelas:155
src/js/financeiro/06-financeiro.js: rsPrevia:157 rsLancar:161 funcDelAplicar:169 FREQ_LABEL:187 funcPagtos:188 funcPagoTotal:189 funcSugestao:190 funcPagtosModal:196 funcPagtoAdd:222 funcPagtoDel:228 funcSyncPago:232 funcTogglePago:234 funcDespKey:257 funcDespLancados:258 funcDespItens:259
src/js/financeiro/06-financeiro.js: funcDespModal:273 funcDespTotal:305 funcDespLancar:306 funcConfirmPago:317 funcEdit:330 funcSave:362 finFolha:369 syncContaLanc:430 contaToggle:443 contaSetGrupo:446 contaResync:448
src/js/financeiro/07-contas-a-pagar-receber-em-lista-unica.js:1 ===== Contas a pagar/receber em LISTA ÚNICA
src/js/financeiro/07-contas-a-pagar-receber-em-lista-unica.js:70 ===== Boleto já no lançamento da nota
src/js/financeiro/07-contas-a-pagar-receber-em-lista-unica.js:124 ===== Impressão dos pagamentos de um dia ou período
src/js/financeiro/07-contas-a-pagar-receber-em-lista-unica.js: cpListaHTML:5 finAddConta:45 contaModalFechar:46 contaModalExcluir:47 contaModal:50 bolContaModal:69 bolRascTem:73 bolRascAbrir:74 bolRascFechar:80 bolColher:81 finContas:89 pad2:115 cpVenc:119 mesNomeYM:123 cpLinhasPeriodo:126
src/js/financeiro/07-contas-a-pagar-receber-em-lista-unica.js: cpImprimirModal:136 cpImpAtalho:150 cpImpLer:152 cpImpPrevia:153 cpImprimir:156 gerarRecorrentesMes:177 setRecAte:190 rmContaLanc:193 contaParcelarModal:195 contaParcelarPrev:212 contaParcelarExec:216 deleteConta:226
src/js/financeiro/07-contas-a-pagar-receber-em-lista-unica.js: delContaRecorrente:231 delRecAplicar:246 recSetGrupo:264 finRecorrentes:265 finVisao:280 finCustosFixos:324 meiosEditorHTML:335 meioAdd:361 meioSet:362 meioDel:372 canaisEditorHTML:375 canalAdd:396 canalSet:398 canaisArquivados:403
src/js/financeiro/07-contas-a-pagar-receber-em-lista-unica.js: canalDel:404 canalRestaurar:409

## inicio

src/js/inicio/01-filtro-de-periodo-dashboard-faturamento.js:1 ===== Filtro de período
src/js/inicio/01-filtro-de-periodo-dashboard-faturamento.js: periodoRange:3 setPeriodo:14 setPeriodoCustom:15 setComparar:18 periodoSeletor:19 totaisGerais:27
src/js/inicio/02-dashboard.js:1 ===== DASHBOARD
src/js/inicio/02-dashboard.js: gaugeSVG:2
src/js/inicio/03-dashboard-do-dono.js:1 ===== DASHBOARD do dono
src/js/inicio/03-dashboard-do-dono.js:29 ===== Comparar com: só Faturamento, CMV %, Lucro e Ticket, sem mudar o cálculo do período atual
src/js/inicio/03-dashboard-do-dono.js: periodoAnterior:5 diasPeriodo:9 diasDecorridos:10 dashCentros:12 dashMesVals:20 dashMeses:22 dashCaixa:25 MESES_CURTOS:30 isoAnoMenos:31 periodoComparado:35 dashPratos:45 dashCmpDados:47 dashVar:50 fmtMil:56 dashSpark:58 dashBullet:62 MESES_EXT:65 dashMesExt:66
src/js/inicio/03-dashboard-do-dono.js: dashDifTxt:67 dashArc:71 dashSvgMeses:74 dashCmvBars:87 dashCmvRealLinha:97 viewDashboard:102 alertRow:218 miniEngenharia:219 ico:224
src/js/inicio/04-boas-vindas-em-3-passos-61.js:1 ===== Boas-vindas em 3 passos
src/js/inicio/04-boas-vindas-em-3-passos-61.js: ETAPAS_INICIO:10 bvChave:24 bvVista:25 bvMarcar:27 contaNova:33 bvEtapas:35 boasVindasAuto:37 boasVindasAbrir:41 bvRender:43 bvPasso:57 bvFechar:58 bvIr:59 bvComecar:60 ERR_VISTOS:62 errRegistrar:63

## equipe

src/js/equipe/01-checklists.js:1 ===== CHECKLISTS
src/js/equipe/01-checklists.js: CHK_ST:2 CHK_ORDER:9 CHK_RAW:10 _chkSlug:295 chkBuildDefaults:296 chkReg:307 chkStats:308 viewChecklists:309 chkSnapTirar:342 chkEditEntrar:343 chkEditConcluir:344 chkEditMudou:345 chkEditRestaurar:346 chkEditCancelar:356 CHK_CHEV:361 chkFechadas:362
src/js/equipe/01-checklists.js: chkFechadasGrava:363 chkSanf:364 chkSanfTodas:366 chkListaAltura:370 chkSecaoHTML:378 chkCycle:397 chkNova:409 chkRenChecklist:410 chkExcluirChecklist:411 chkAddSecao:412 chkRenSecao:413 chkDelSecao:414 chkAddTarefa:415 chkRenTarefa:416 chkDelTarefa:417
src/js/equipe/01-checklists.js: chkInjectPrintCss:419 chkImprimir:465
src/js/equipe/02-rh-descricoes-de-cargo.js:1 ===== RH · DESCRIÇÕES DE CARGO
src/js/equipe/03-rh-descricoes-de-cargo.js:203 ===== RH · POPS
src/js/equipe/03-rh-descricoes-de-cargo.js: cargoBuildDefaults:1 cargoCss:3 viewCargos:72 cargoToggleEdit:108 cargoSetCampo:112 cargoFmt:113 docLinhaTabela:115 docRowTools:137 docRowLigar:146 docRowSumir:161 docRowAcao:162 cargoNovo:189 cargoDuplicar:190 cargoExcluir:191 cargoImprimir:192
src/js/equipe/04-rh-pops-procedimentos-operacionais.js: popBuildDefaults:1 viewPops:3 popToggleEdit:45 popSetCampo:49 popFmt:50 popNovo:51 popDuplicar:52 popExcluir:53 popImprimir:54
src/js/equipe/05-equipe.js:1 ===== EQUIPE
src/js/equipe/05-equipe.js: ACESSOS:2 ESTOQUE_SUBS:4 SUB_TUDO:5 subDe:6 SUB_OPER:7 NIVEIS:8 normMembro:21 membroSetoresTxt:22 viewEquipe:23 addMembro:42 editMembro:44 redefinirSenhaMembro:70 membroSetNivel:83 membroTogglePerm:87 membroErro:88 membroErroTraduz:90 saveMembro:97 removerMembro:131

## compras-estoque

src/js/compras-estoque/01-cmv-real-a-partir-da-contagem-fisica-180.js:1 ===== CMV real a partir da Contagem física
src/js/compras-estoque/01-cmv-real-a-partir-da-contagem-fisica-180.js: CMV_FECHA_PADRAO:6 CMV_FECHA_DIAS:7 cmvUltimoDiaMes:8 cmvContData:9 cmvContMescla:12 cmvContagemDias:17 cmvRealFisico:27 cmvRealDepois:37 cmvRealDetalhe:41 cmvRealDetalheReg:42 cmvRealUltimoFechado:57 cmvRealPeriodo:60
src/js/compras-estoque/01-cmv-real-a-partir-da-contagem-fisica-180.js: cmvRealPerTxt:62 cmvRealContTxt:63 cmvRealDepoisTxt:64 cmvRealFaltaTxt:66 cmvLancPeriodo:68
src/js/compras-estoque/02-insumos.js:1 ===== INSUMOS
src/js/compras-estoque/02-insumos.js:42 ===== FORNECEDOR DERIVADO DAS COMPRAS
src/js/compras-estoque/02-insumos.js:223 ===== INGREDIENTE APAGADO E TROCA DE UNIDADE
src/js/compras-estoque/02-insumos.js: SORT:4 SORTCOLS:5 setSort:8 applySort:9 thS:10 viewInsumos:11 insFornecedores:46 insFornAtual:49 insFornResumoHTML:50 lcFornSelectHTML:53 lcFornSet:55 LC_AGRUP:57 lcGuardavel:62 lcImprimir:64 lcSet:65 lcToggle:66 insGrupoOptions:68 insSubOptions:69
src/js/compras-estoque/02-insumos.js: insSubRefresh:70 insSubMaybeNew:71 editInsumo:72 updUniLabels:157 updUniOptions:158 setInsTipo:160 applyInsTipo:161 renderInsCompList:165 insCompCost:176 addInsComp:177 fmtBRLp:178 updEmb:179 updInsPreview:186 saveInsumo:193 insDim:229 insDimIncompat:230
src/js/compras-estoque/02-insumos.js: insRecN:231 insUsos:232 compUniTroca:236 recPendencias:237 recPendTxt:244 insApagadoNome:246 insApagadosLimpar:247 compQtdTxt:248 compApagadoLinhaPrint:250 prepUsaAlgum:251 insSugestoes:253 insConvPergunta:257 insApagar:261 insRerender:264 delInsumo:265
src/js/compras-estoque/02-insumos.js: insTrocaModal:271 insTrocaCtx:272 insTrocaPode:276 insTrocaRender:277 insTrocaBusca:297 qtdIgual:302 insTrocarEmReceitas:305 recDoUso:316 insTrocaMesmaQtd:318 insTrocaFim:321 insTrocaAplicar:323 insTrocaSem:331 fichasPendModal:338 insConvInfo:354
src/js/compras-estoque/02-insumos.js: insConvCheck:356 insConvPrev:364 insConvLer:369 insConvAplicar:374 compApagadoCard:377 fichaSubBusca:385 fichaSubEscolher:390 fichaCompConcluir:395 gerenciarCategorias:399 CATF:456 catFerrHTML:457 catChkHTML:459 catLinhaSync:461 catContagens:464 catChkToggle:467
src/js/compras-estoque/02-insumos.js: catColToggle:470 catEntradaSel:478 catDelLinha:479 catSoMarc:480 catFiltrar:481 addCatItem:486 delSubIns:491 delCatIdx:496 fornCondSet:497 fornCond:500 delForn:502 baixarTemplateInsumos:505 insumoAOA:524 exportarInsumos:530 loadXLSX:540 parseCSV:541 normUni:547
src/js/compras-estoque/02-insumos.js: parseNumBR:548 importarInsumos:551 aplicarImportInsumos:559 parseNFe:583 nfeCalcExtras:616 nfeAplicaDups:639 nfeCustoItem:648 nfeComImp:649 nfeImpRefresh:650 nfeMatch:654 NFE_UNIDS:658 nfeBrNum:659 ensurePdfJs:660 pdfRows:661 parseDanfePdf:668 importarNFe:720
src/js/compras-estoque/02-insumos.js: nfeEnsureCats:732 nfeSubRefresh:733 nfeMapChanged:734 nfeRowTot:735 nfeTotEdit:738 nfeConfirmModal:739 nfeAplicar:788
src/js/compras-estoque/03-nota-sem-valor-bonificacao-e-troca.js:1 ===== NOTA SEM VALOR: BONIFICAÇÃO E TROCA
src/js/compras-estoque/03-nota-sem-valor-bonificacao-e-troca.js:59 ===== PERMUTA COM FORNECEDOR
src/js/compras-estoque/03-nota-sem-valor-bonificacao-e-troca.js: NOTA_TIPOS:6 ehNotaGratis:8 foraDoCaixa:9 lmGratis:10 lmLinhaOk:11 notaTipoDetecta:13 lmTipoSet:22 lmTipoRender:23 lmNotaMarca:37 lmEntradaGratis:43 notaGratisTag:47 lmAbrirDoXml:49 PERMUTA:64 ehPermutaForma:66 ehPermuta:67 permNome:68
src/js/compras-estoque/03-nota-sem-valor-bonificacao-e-troca.js: permutaFormaNome:69 permutaTem:70 permutaSaldos:71 permutaSaldoDe:75 lmPermutaRefresh:77 lmPermutaOk:88 permutaLancar:90 finPermutas:94
src/js/compras-estoque/04-controle-de-cmv-real-por-contagem.js:1 ===== CONTROLE DE CMV
src/js/compras-estoque/04-controle-de-cmv-real-por-contagem.js:15 ===== Controle de CMV: cálculo aberto e comparação de contagens
src/js/compras-estoque/04-controle-de-cmv-real-por-contagem.js:110 ===== CONTROLE DE DESPERDÍCIOS
src/js/compras-estoque/04-controle-de-cmv-real-por-contagem.js:234 ===== Controle de CMV: mesmo padrão da Lista de Compras. Subabas →
src/js/compras-estoque/04-controle-de-cmv-real-por-contagem.js: MESES_PT:2 semanaISO:3 fmtDataBR:4 cmvRegAberta:8 cmvRegCalc:9 cmvRegsFechadas:12 cmvCls:13 cmvClsCor:14 cmvSelId:17 cmvCalcCardHTML:19 CMV_CMP_N:39 cmvCmpContagens:40 cmvCustoNaData:42 cmvContQtd:43 cmvCmpDados:45 cmvCmpSet:70
src/js/compras-estoque/04-controle-de-cmv-real-por-contagem.js: cmvCmpCardHTML:71 DESP_MOTIVOS:111 despCurYM:113 fichaDom:114 despUnitItem:115 despItensFlat:122 despNome:126 despSearch:127 despPick:131 despRefresh:132 despAddItem:134 despDelDraft:139 renderDespDraft:140 registrarDesperdicio:151
src/js/compras-estoque/04-controle-de-cmv-real-por-contagem.js: delDesperdicio:157 despMotivosModal:158 despMotivosRows:166 despAddMotivo:167 despDelMotivo:168 viewDesperdicio:169 imprimirDesperdicio:216 CMV_EVO_N:241 cmvMesesAtras:242 cmvPerRange:244 cmvNoPer:250 CMV_PER_NOMES:251 cmvPerTxt:252
src/js/compras-estoque/04-controle-de-cmv-real-por-contagem.js: cmvPerSet:254 cmvPerData:255 cmvAbaSet:256 cmvClsSet:257 cmvVis:266 cmvVisSet:267 cmvVisBar:268 cmvSinal:274 cmvVarHTML:275 CMV_CONTAS:276 cmvDemHTML:278 cmvContaGraf:304 cmvPerHTML:317 cmvKpisHTML:326 viewCMV:348 editCmvReg:399
src/js/compras-estoque/04-controle-de-cmv-real-por-contagem.js: cmvAutoRefresh:436 updCmvPrev:445 saveCmvReg:455 delCmvReg:462
src/js/compras-estoque/05-estoque-compras.js:1 ===== ESTOQUE & COMPRAS
src/js/compras-estoque/05-estoque-compras.js:17 ===== PORCIONADOS NO ESTOQUE
src/js/compras-estoque/05-estoque-compras.js:168 ===== LISTA DE COMPRAS: decisão de quem compra
src/js/compras-estoque/05-estoque-compras.js:217 ===== LISTA DE COMPRAS: pedido por fornecedor
src/js/compras-estoque/05-estoque-compras.js:297 ===== LISTA DE COMPRAS: indicadores e Funil
src/js/compras-estoque/05-estoque-compras.js: custoUnitCompra:3 EMB_SUGESTOES:7 insEmb:8 uniCompat:9 lmQtdNaUnidade:10 embDatalist:16 prepPorcaoNomeOk:19 estEhPorc:20 estNPorc:21 estPorcRot:22 estQP:24 estFiltrarFilhos:26 estNecDerivada:30 estDerivPor:44 estDerivDetTxt:45 estIdealVal:49
src/js/compras-estoque/05-estoque-compras.js: estIdealSet:50 estPosIdealMudou:55 estPosTrocaTopo:60 estPosSaiu:63 estAtualCel:71 estContSetP:74 estContFiltrar:75 estReqQtdVal:82 estReqQtdIn:83 opAddPorNome:86 opSugAbrir:88 opAddTecla:90 estProdSubAbrir:92 estProdSubSaiu:93 opQtdAviso:94
src/js/compras-estoque/05-estoque-compras.js: lcProduzirHTML:99 opNovaDoIdeal:104 MSEL:110 ICO_CHK:111 ICO_SETA:112 mselLab:113 mselHTML:114 mselAbrir:118 mselFechar:122 mselFora:123 mselTecla:124 mselRender:127 mselToggle:136 mselVisiveis:137 mselEscolher:138 mselAplicar:139 mselChama:140
src/js/compras-estoque/05-estoque-compras.js: lcDdHTML:143 lcSelAplicar:144 insCatSet:146 estCatSet:147 fichaCatSet:148 histFornSet:149 ecCatSet:150 ffGrupoSet:151 ffFormaSet:152 chkSelSet:153 cargoSelSet:154 popSelSet:155 buscaLista:157 lcCompradosHTML:158 lcFiltrar:161 lcBuscaOutras:164
src/js/compras-estoque/05-estoque-compras.js: lcPuladoValido:176 diaLocalDe:180 lcChegou:183 lcPodeMexer:184 lcItem:185 lcQuemQuando:186 lcIncluir:187 lcTirar:189 lcPular:191 lcVoltar:195 lcQtdSet:196 lcQtdTela:201 lcNivel:202 lcTodosSet:203 lcTodosQtd:204 lcTodosRefresh:211 lcLoteForn:224
src/js/compras-estoque/05-estoque-compras.js: lcLoteAplicar:225 lcPularLote:230 lcSelMarca:236 lcSelGrupo:237 lcSelLimpar:238 lcSelBarRefresh:239 lcOpcoesHTML:245 lcLinhaHTML:250 lcPedidoHTML:271 visoesHTML:295 lcVisaoSet:303 lcCritSet:304 lcChegouNotas:305 lcKpisHTML:310 lcFunilHTML:322
src/js/compras-estoque/05-estoque-compras.js: lcMarcarComprado:343 lcFunilArrasta:347 lcFunilSobre:348 lcFunilSolta:349 lcAcoes:357 lcDetToggle:366 lcEsperaHTML:367 lcPuladosHTML:370 lcAddModal:375 lcAddCandidato:384 lcAddBusca:385 lcAddTecla:386 lcAddResolve:387 lcAddInfo:388 lcAddSalvar:397
src/js/compras-estoque/05-estoque-compras.js: qcPreparados:407 lcCalcHTML:408 qcBaseU:422 qcNum:423 qcCompra:424 lcCalc:425 prepCopiaLimpa:455 prepNovoTamanho:456 prepNovoTamanhoSalvar:464 insDuplicar:469 estQReqBase:473 estoqueItens:475 estoqueValorTotal:495 estUniNorm:498 EST_NOME_1UN:499
src/js/compras-estoque/05-estoque-compras.js: estConfEmbMap:500 estPrecoVar:505 estPosFiltroOk:506 estUltCompraCel:507 estPacotesCel:510 estPosKpisHTML:516 estUniPillsHTML:524 estUniSet:527 estCompraArredonda:528 estCritAvisos:530 estAjusteRapido:533 ehInsumoCMV:536 estoqueValorCMV:537
src/js/compras-estoque/05-estoque-compras.js: cmvPeriodoAuto:539 lancarCmvDoEstoque:543 imprimirContagem:544 viewEstoque:565
src/js/compras-estoque/06-estoque-entradas-e-saidas-kardex.js:1 ===== ESTOQUE · ENTRADAS E SAÍDAS
src/js/compras-estoque/06-estoque-entradas-e-saidas-kardex.js:253 ===== Histórico de compras: subabas, indicadores no topo e duas visões, no padrão da Lista de C…
src/js/compras-estoque/06-estoque-entradas-e-saidas-kardex.js: EST_TIPOS:11 EST_MOTIVOS_SAIDA:12 EST_ARM_PRINCIPAL:13 estCfg:14 estArmCurto:15 estArmazens:16 estArm:17 estArmNome:18 estUnidadesDestino:20 estTransfEntreUnidades:24 estTransfParaSelect:25 estEnsureSubTransf:27 estMultiArm:28
src/js/compras-estoque/06-estoque-entradas-e-saidas-kardex.js: catSetoresMap:30 catSetorKey:31 catEntradaMap:33 catEntradaDe:34 catEntradaSet:35 estArmEntradaDe:36 catSetoresDe:37 catSetorToggle:38 setorConfigurado:42 prodNoSetor:43 podeEditarSetoresProduto:47 nProdutosDaSub:48
src/js/compras-estoque/06-estoque-entradas-e-saidas-kardex.js: setoresSemPrincipal:49 estArmValido:50 estArmSelect:51 estEstocavel:52 estPor:53 estSaldoArm:54 estSyncPor:55 estAplicaSaldo:57 estMovs:58 estCustoAtual:59 estR:60 estMov:62 estAutor:75 estMovsDesfeitos:77 estDesfeitoReg:79
src/js/compras-estoque/06-estoque-entradas-e-saidas-kardex.js: estReverter:82 estExplodir:87 estConsumo:98 estUltimoMov:101 estCobertura:102 estInfoProduto:103 estContagens:106 estBaixas:107 estProducoes:108 estTransfs:109 estRequisicoes:110 estCompraAtiva:116 estCompraDiaMes:117 estCompraTxt:118
src/js/compras-estoque/06-estoque-entradas-e-saidas-kardex.js: estCompraQuando:119 estCompraTagHTML:120 estCompraReqTxt:124 estPosColsChave:128 estPosCompleta:129 estPosColsSet:130 estCritChave:136 estMostraCrit:137 estCritSet:138 estCritToggleHTML:139 estPosColsHTML:140 estCompraModal:141
src/js/compras-estoque/06-estoque-entradas-e-saidas-kardex.js: estCompraSalvar:150 estCompraLimpar:153 estCompraChegou:156 estCompraChegouNota:159 estCompraReqHint:163 estEntradaDeLanc:165 estPerdaDeDesp:167 estArmVendaDe:176 fichasSemSetorVenda:177 estBaixaVendas:178 estTransferir:186
src/js/compras-estoque/06-estoque-entradas-e-saidas-kardex.js: estTransfDel:193 estNegativos:196 estRegularizarNegativos:197 estCustoPorcaoCel:204 estSubprodutos:207 estReceitaPara:209 estProduzir:214 estProducaoDel:228 pdvMapa:232 pdvChave:233 pdvAcharFicha:234 pdvVincular:239 pdvPendentes:241
src/js/compras-estoque/06-estoque-entradas-e-saidas-kardex.js: pdvProcessarPendentes:242 EST_ABAS:252 HC_PER:263 hcIso:264 estHistPeriodo:265 estHistTodas:271 estHistLinhas:278 estHistPreco:280 estHistAbrir:281 hcNotas:282 hcProdutos:284 hcForns:287 hcSemProduto:291 hcVar:294 hcPor:299 hcMais:300
src/js/compras-estoque/06-estoque-entradas-e-saidas-kardex.js: HC_ROT:301 hcResumoTxt:302 hcTemFiltro:303 hcIr:304 hcAltaSet:305 hcVisaoSet:306 hcPerSet:307 hcLimpar:308 hcVerProduto:309 hcVerForn:310 hcVerNota:311 hcFiltrar:313 hcKpisHTML:318 hcToolsHTML:330 hcTabHTML:341 hcB:344 hcItensHTML:345
src/js/compras-estoque/06-estoque-entradas-e-saidas-kardex.js: hcNotasHTML:352 hcProdutosHTML:360 hcFornsHTML:369 hcSemProdutoHTML:376 hcAcoes:383 estHistHTML:408 EST_ABA_PERM:432 estAbasPermitidas:433 abasHTML:438 subabasHTML:439 abasFade:441 abasAjusta:442 kpiSecHTML:446 estTabsHTML:447
src/js/compras-estoque/06-estoque-entradas-e-saidas-kardex.js: estTipoTag:448 estProdDatalist:449 estProdPorNome:450 estSugFechar:460 estSugPos:461 estSugAbrir:471 estSugMostra:475 estSugTxt:480 lmFornNomes:483 estSugEscolher:484 estSugTecla:485 estSugSaiu:490 ltxtOpcoes:494 ltxtAbrir:495
src/js/compras-estoque/06-estoque-entradas-e-saidas-kardex.js: ltxtAlvo:503 estFocoGuardar:511 estFocoVoltar:512 estQ:513 estArmChip:514 estAlertasHTML:515 estCfgModal:529 estArmAdd:546 estArmRenomear:550 estArmRemover:551 estKardex:556 estOrigemTxt:570 estMovDel:571 EST_MOV_TIPOS:577
src/js/compras-estoque/06-estoque-entradas-e-saidas-kardex.js: estMovArmDef:578 estOutrosArm:581 estMovOutrosHTML:583 estMovUsarArm:586 estArmNaObs:587 estMovModal:589 estMovCols:619 estMovLer:620 estMovPesoQTxt:623 estMovPesoQ:624 estMovLinhas:625 estMovProd:634 estMovValidos:640 estMovResumo:641
src/js/compras-estoque/06-estoque-entradas-e-saidas-kardex.js: estMovBulkToggle:646 estMovBulkRender:649 estMovBulkLista:654 estMovBulkSet:658 estMovSalvar:662 estTransfModal:680 estTransfLer:696 estTransfLinhas:697 estTransfBulkToggle:707 estTransfBulkRender:708 estTransfBulkLista:713
src/js/compras-estoque/06-estoque-entradas-e-saidas-kardex.js: estTransfBulkSet:718 estTransfAddRecebidos:722 estTransfProd:727 estTransfSalvar:731 estTransfUnidade:742 estTransfRepetir:768 estPorTxt:773 estPorOk:774 estPorFiltroHTML:775 estDesfeitosHTML:778 estMovHTML:784 estContarHTML:804
src/js/compras-estoque/06-estoque-entradas-e-saidas-kardex.js: estContGrupos:813 estContAcoesHTML:823 estContCelulas:825 estContLinhaHTML:826 estContAbre:833 estContItensTxt:836 estContagemNova:839 estContItensDe:871 estContForaN:872 estContCatDe:874 estContOrdena:875 estContQtd:877
src/js/compras-estoque/06-estoque-entradas-e-saidas-kardex.js: estContFaltam:879 estContFaltaAviso:883 estContIrPara:918 estContLivro:922 estContDifTxt:923 estContTotalCont:926 estContTotalContTd:928 estContTotalTxt:929 estContSet:932 estContagemSalvar:934 cmvFechaMesPerguntar:949
src/js/compras-estoque/06-estoque-entradas-e-saidas-kardex.js: cmvFechaMesAplicar:955 estContagemVer:957 estContagemDel:967
src/js/compras-estoque/07-retorno-ao-estoque-principal-com-aceite.js:1 ===== Retorno ao estoque principal com aceite do estoquista
src/js/compras-estoque/07-retorno-ao-estoque-principal-com-aceite.js: estRetornos:3 estArmsProducao:4 podeDevolverDe:5 estRetornoModal:7 estRetornoCriar:20 estRetornoAceitarModal:26 estRetornoAceitar:33 estRetornoRecusar:40 estRetornoCancelar:43 estRetornosHTML:44 estVendasHTML:56
src/js/compras-estoque/07-retorno-ao-estoque-principal-com-aceite.js: pdvVincularPendente:74 estVendaTotTxt:79 estVendaTot:80 estVendasBaixar:81 estBaixaDel:86 estVendasCSV:88

## relatorios

src/js/relatorios/01-dre.js:1 ===== DRE
src/js/relatorios/01-dre.js: dreCustosDetalhe:2 GRAF_SERIES:36 GRAF_PADRAO:39 GRAF_CMP:40 GRAF_N:41 grafLS:42 grafVista:43 grafRedesenha:44 grafSetVista:45 grafSeries:46 grafSerie:47 grafCmp:48 grafSetCmp:49 grafSubabasHTML:50 grafPerCmp:52 grafRotCurto:54 grafCmpRot:57 grafCtrlHTML:59
src/js/relatorios/01-dre.js: grafSvgHTML:63 dreGrafVals:81 dreGrafPontos:83 dreGrafico:86 fluxoGrafVals:92 fluxoGrafPontos:94 fluxoGraficoHTML:97
src/js/relatorios/02-ponto-de-equilibrio.js:1 ===== PONTO DE EQUILÍBRIO por dia e por período
src/js/relatorios/02-ponto-de-equilibrio.js: PE_DOW:11 PE_ST_ROT:12 peRecPorDia:13 peDias:14 peMeses:33 peCorRes:40 peSinal:41 peDiaTxt:42 peSvgDias:48 peSvgDow:63 peSvgMeses:77 peCalHTML:90 peStatusTxt:98 peDesenha:103 peDesenhaDepois:105 finEquilibrio:108

## configuracoes

src/js/configuracoes/01-metas-de-faturamento-parametros-metas.js:1 ===== METAS DE FATURAMENTO
src/js/configuracoes/01-metas-de-faturamento-parametros-metas.js:8 ===== FERIADOS
src/js/configuracoes/01-metas-de-faturamento-parametros-metas.js:41 ===== META REPETIDA
src/js/configuracoes/01-metas-de-faturamento-parametros-metas.js: META_NOME:5 DIAS_TRAB_PADRAO:6 diasTrabalho:7 feriadosCfg:11 pascoa:12 feriadosNacionais:13 feriadosDoAno:16 feriadosFechados:21 feriadoFechado:22 feriadosEntre:23 feriadosPadraoSet:24 feriadoAbreToggle:25 feriadoAdd:26 feriadoDel:27
src/js/configuracoes/01-metas-de-faturamento-parametros-metas.js: feriadoRestaurar:28 prmFeriadosHTML:29 metasAno:36 metaRefLancada:37 metasDoMes:38 META_REPETE_MESES:48 ymAnterior:49 ymCurto:50 metaRepetidaDe:51 metaRepetidaTag:53 podeMetas:54 metaMesCru:55 metasRepetirMesAtual:56 diasTrabEntre:64
src/js/configuracoes/01-metas-de-faturamento-parametros-metas.js: diasTrabMes:65 metaPeriodo:67 metasFatSet:73 diasTrabToggle:74 prmMetasFatHTML:76 semanaAtual:100 semanaCompras:102 ddmm:104 metaCompraSemana:107 vendasSemana:113 CP_COR_FLOW:118 reguaCentros:119 reguaLucro:122 reguaSet:123
src/js/configuracoes/01-metas-de-faturamento-parametros-metas.js: reguaReset:127 dreCentroDe:128 dreCentros:136 dreCentroStatus:140 dreToggleCentro:147 dreToggle:149 ahOn:155 ahToggle:156 ahPct:157 ahHTML:158 ahBtnHTML:162 DRE_MODOS:166 DRE_COLS:167 dreAgr:169 dreSetAgr:170 dreModo:171
src/js/configuracoes/01-metas-de-faturamento-parametros-metas.js: dreSetModo:172 dreSetRef:173 drePerAtual:174 dreDe:175 dreCmvDe:176 dreTemLanc:177 drePickHTML:178 dreCabHTML:183 drePlanilha:189 viewDRE:226 lancSubRefresh:283
src/js/configuracoes/02-parametros-painel-de-configuracoes.js:1 ===== PARÂMETROS · painel de configurações
src/js/configuracoes/02-parametros-painel-de-configuracoes.js: PRM_ICO:5 PRM_SECOES:16 prmIr:28 prmBuscar:29 prmBuscaEnter:33 prmResumo:34 prmOnde:37 finParamCompleto:38 prmImpostosHTML:46 prmCanaisHTML:73 prmRecebimentoHTML:76 prmFormasHTML:78 prmCategoriasHTML:82 prmMetasHTML:83 prmContasHTML:109
src/js/configuracoes/02-parametros-painel-de-configuracoes.js: prmEstoqueHTML:113
src/js/configuracoes/03-configuracoes-conta.js:1 ===== CONFIGURAÇÕES / CONTA
src/js/configuracoes/03-configuracoes-conta.js: RECURSOS_CLIENTE:5 recursoOn:6 souLidera:7 recursoSet:8 recursosCardHtml:11 esc:15 exportDados:16 importarBackup:17 comecarVazio:18 navMenuCardHtml:22 viewConta:35
src/js/configuracoes/04-dados-do-negocio-104.js:1 ===== DADOS DO NEGÓCIO
src/js/configuracoes/04-dados-do-negocio-104.js: DN_CONTA:9 DN_FIN:10 DN_LISTAS:11 dnClone:12 dnGet:13 dnSet:14 dnIdPos:15 dnIdsLista:16 dnProjeta:17 dnFonte:24 dnNaFonte:25 dnMontar:26 dnVazio:28 dnSecVal:29 dnSujo:30 dnAplica:32 dnRebaseSec:49 dnRebaseLista:55 dnRebaseLimpos:58 dnSync:60 dnV:69
src/js/configuracoes/04-dados-do-negocio-104.js: dnPut:70 dnLbl:71 fNum:72 fInt:73 fMoney:74 fTxt:75 fSel:76 fSeg:77 fFoto:78 dnFoto:79 dnAdd:80 dnDel:81 subBox:82 dnNada:83 dnBtnAdd:84 dnEhSocio:85 DN_SECOES:87 dnLogoCardHTML:171 dnResumo:183 dnSecHTML:186 dnPaginaInner:193 dnIndic:207 dnRender:210
src/js/configuracoes/04-dados-do-negocio-104.js: dnPaginaApp:212 dnAbrir:216 dnIrPara:217 dnIdx:224 dnMarca:225 dnRefresh:229 dnSalvar:234 dnAdminLer:243 dnAdminHTML:244 dnAdminSalvar:249

## addons

src/js/addons/01-nf-e-recebidas-da-sefaz-caixa-de.js:1 ===== NF-e recebidas da Sefaz
src/js/addons/01-nf-e-recebidas-da-sefaz-caixa-de.js:3 ===== Aviso de vencimento do certificado digital
src/js/addons/01-nf-e-recebidas-da-sefaz-caixa-de.js: CERT_AVISO_DIAS:8 certDias:9 certQuando:10 certAvisoHTML:11 certChecar:14 adminCertsCarregar:21 adminCertsHTML:23 nfeAtivo:27 nfeNuvem:30 nfeOrg:31 nfeFn:32 nfeGuardarCfgs:34 fmtCnpj:36 nfeRotulo:37 nfeChaveLancada:38 normUniNfe:39
src/js/addons/01-nf-e-recebidas-da-sefaz-caixa-de.js: embDaUnidade:40 nfeInboxHTML:41 nfeInboxCarregar:43 nfeCnpjsDaCaixa:48 nfeFiltrar:49 nfeInboxRender:50 nfeNavBadge:74 nfeSync:75 nfeIgnorar:84 nfeMarcarLancada:86 nfeReabrir:87 nfeHistoricoModal:88 nfeRevisar:93 nfeCardHTML:123 nfeContagemTxt:143
src/js/addons/01-nf-e-recebidas-da-sefaz-caixa-de.js: nfeCfgLinhaHTML:144 nfeFormPreencher:151 nfeSelecionar:157 nfeNovoCnpj:158 nfeStatusRender:159 nfeCarregarStatus:162 nfeLerArquivo:167 nfeSalvar:168 nfeLigar:178 notaItens:182 editNota:184 finRedesenhar:193 lancarModalSalvarEdicao:194
src/js/addons/01-nf-e-recebidas-da-sefaz-caixa-de.js: lmCustoEmbOk:226 lmSemVinculo:234 lmSemVinculoAviso:235 lmParcAviso:252 lancarModalSalvar:265 lmSemConvMsg:313 delLancamento:314 formaSelect:317 formasEditRows:318 formaLadoOpts:324 formaLadoMudar:325 fpRefresh:326 addForma:327 renForma:330
src/js/addons/01-nf-e-recebidas-da-sefaz-caixa-de.js: delForma:338 finFormasInner:342 elFormaRefresh:346 elSubRefresh:347 semDataDe:350 semDataPodeNota:351 semDataBtn:352 semDataAbrir:353 editLancamento:361 saveLancamento:389 lancFiltrados:398 lancInfoHTML:413 lancCardsHTML:415 lancMobileHTML:425
src/js/addons/01-nf-e-recebidas-da-sefaz-caixa-de.js: lancRowsHTML:432 lancFootHTML:436 lancRefreshTabela:437 lancTotaisPeriodo:446 lancAbaAtual:449 lancAbaNovas:450 lancAbaBadge:451 lancAbaContar:452 lancAbasHTML:454 finLancamentos:456 finLancNovo:457 finLancFeitos:469 fluxoSetJanela:507
src/js/addons/01-nf-e-recebidas-da-sefaz-caixa-de.js: FLUXO_VISOES:511 FLUXO_ABERTOS:512 fluxoVisao:513 fluxoSetVisao:514 fluxoSemIni:515 agrPeriodo:518 agrAnterior:526 agrProximo:527 AGR_ROT:528 fluxoGrupo:529 fluxoGrpToggle:531 FLUXO_MODOS:538 FLUXO_PL_ABERTOS:539 fluxoModo:540 fluxoSetModo:541
src/js/addons/01-nf-e-recebidas-da-sefaz-caixa-de.js: fluxoPlToggle:542 FXP_POR_FOLHA:545 plTabelaHTML:548 fluxoPlanilhaHTML:559 finFluxo:587 parseDataISO:709 mesNum:715 lancModeloAOA:717 baixarModeloLanc:723 modeloLancModal:727 normHdr:735 colIdx:736 importarLancamentos:737 catAddSub:772
src/js/addons/01-nf-e-recebidas-da-sefaz-caixa-de.js: saveNovoSub:777 ngTipo:780 catDelSub:781 catAddGrupo:782 saveNovoGrupo:797 catDelGrupo:800 finCategorias:801
src/js/addons/02-bancos-santander-bradesco-ofx-e.js:1 ===== Bancos e Conciliação bancária · as credenciais ficam só no servidor
src/js/addons/02-bancos-santander-bradesco-ofx-e.js:198 ===== Integração Takeat · a chave fica só no servidor
src/js/addons/02-bancos-santander-bradesco-ofx-e.js: BANCO_NOME:2 bancoChip:4 prmBancosHTML:5 bancosGuiaHTML:14 bancosCarregar:20 bancoModal:29 bancoModalModo:59 lerArquivoTexto:60 bancoSalvar:61 dig:72 bancoTestar:73 bancoSync:74 bancoRemover:77 ofxParse:80 ofxImportar:86 finConciliacao:96
src/js/addons/02-bancos-santander-bradesco-ofx-e.js: concCarregar:112 concCandidatos:114 concSugerir:125 concRegraChave:130 concRegra:131 concRender:132 concTx:151 concAplicarLocal:152 concGravar:154 concAceitar:155 concAuto:158 concIgnorar:162 concDesfazer:163 concEscolher:166 concEscolherRows:175
src/js/addons/02-bancos-santander-bradesco-ofx-e.js: concEscolherFiltra:176 concLancar:177 concLancSubs:191 concLancarSalvar:192 instadeliveryCardHTML:199 instaCarregarStatus:221 instaSalvar:229 instaLigar:232 instaRecarregar:233 instaReprocessar:235 takeatCardHTML:236 takeatCarregarStatus:258
src/js/addons/02-bancos-santander-bradesco-ofx-e.js: takeatSalvar:264 takeatSync:268 takeatConferir:273 takeatConferirExec:277 takeatDiag:283 takeatLigar:292 cardapiowebCardHTML:294 cwCarregarStatus:315 cwSalvar:321 cwSync:325 cwDiag:330 cwLigar:339 mpiCardHTML:341 mpiCarregarStatus:362
src/js/addons/02-bancos-santander-bradesco-ofx-e.js: mpiSalvar:368 mpiSync:372 mpiDiag:377 mpiLigar:387 deelivOrg:389 deelivCardHTML:390 deelivCarregarStatus:411 deelivSalvar:417 deelivSync:421 DEELIV_ST:426 DEELIV_TIPO:427 deelivDiag:428 deelivLigar:440 estVendasProdutoHTML:443 vpAtalho:458
src/js/addons/02-bancos-santander-bradesco-ofx-e.js: vpCarregar:459 vpRender:460
src/js/addons/03-integracao-suitable-pdv-a-chave-fica-so.js:1 ===== Integração Suitable · a chave fica só no servidor
src/js/addons/03-integracao-suitable-pdv-a-chave-fica-so.js: suitableCardHTML:3 suitableCarregarStatus:25 suitableSalvar:30 suitableSync:34 suitableDiag:39 suitableLigar:47

## consultoria

src/js/consultoria/01-plano-de-guerra-cliente-so-leitura.js:1 ===== PLANO DE GUERRA
src/js/consultoria/01-plano-de-guerra-cliente-so-leitura.js:87 ===== FORMAÇÃO EM GESTÃO
src/js/consultoria/01-plano-de-guerra-cliente-so-leitura.js: ringSVG:6 pgTarefas:8 pgProj:10 pgFases:11 pgRefEtapa:13 PG_COLS:14 pgCabecalho:15 pgResp:17 pgCheck:18 pgLinha:20 viewMapa:27 ytId:89 loadFormacao:90 viewFormacao:99 renderFormacaoView:104 abrirVideo:136 fecharVideo:151
src/js/consultoria/02-uso-do-flow-issue-82.js:1 ===== Uso do Flow
src/js/consultoria/02-uso-do-flow-issue-82.js: USO_FILA:7 usoLigado:8 usoDispositivo:9 usoTelaAtual:13 usoReg:14 usoEnviar:19 usoFlush:20 USO_TEND:32 USO_MODULOS:33 USO_ACOES:34 usoCarregar:35 usoNomes:42 usoBuscar:44 usoDiaDe:51 usoCat:52 usoModulo:53 usoTelaNome:54 usoAgrega:60 usoOrgsCarteira:76
src/js/consultoria/02-uso-do-flow-issue-82.js: usoQuando:78 usoNum:80 usoTag:81 usoNomeUser:82 usoSet:83 usoDispBarra:84 usoHeatHTML:88 usoRender:92 uxTabelasUso:121 usoOrgHTML:122 usoUserHTML:147 adminErrosCarregar:156 adminErrosHTML:158 adminErrosModal:160 kpisResumo:164 adminKpis:166
src/js/consultoria/02-uso-do-flow-issue-82.js: adminKpisBuscar:170 adminCarregarOrgs:174 kpisDe:177 PROJ_ONB_TPL:182 PROJETO_FASES:189 projSeed:190 projOnboardingSeed:191 projEnsure:192 projPct:198 projAtrasadas:199 projCur:200 projSaveOrg:201 showAdmin:203 consNome:218 renderAdmin:219
src/js/consultoria/02-uso-do-flow-issue-82.js: renderAdminSide:226 renderAdminList:237 adminSelOrg:259 renderAdminMain:264 iaUsoCarregar:292 gpResumoClienteHTML:304 CAD_SEGMENTOS:316 CAD_CAMPOS:317 cadDe:327 IFOOD_PORTAL:328 cadIfoodHTML:329 grupoUnidadesHTML:331 grupoVincularModal:337
src/js/consultoria/02-uso-do-flow-issue-82.js: grupoVincular:342 grupoDesvincular:345 grupoNovaUnidade:348 grupoNovaUnidadeSalvar:354 grupoCriarModal:358 grupoCriar:366 LOGO_BUCKET:385 orgLogo:386 orgIniciais:387 orgAvatarHTML:390 orgAvatar:391 logoQuadrado:392 logoDataURL:400 logoEnviarArquivo:402
src/js/consultoria/02-uso-do-flow-issue-82.js: logoCaminhoNoBucket:408 logoApagarAntigo:409 logoCampoHTML:410 cadLogoSalvar:416 cadLogoArquivo:419 cadLogoRemover:422 contaLogoArquivo:425 contaLogoRemover:430 MARCAS:432 marcaAplica:434 marcaDe:437 marcaGridHTML:438 cadContaSalvar:441 cadMarcaSet:443
src/js/consultoria/02-uso-do-flow-issue-82.js: contaMarcaSet:445 marcaContaHtml:446 cadSociosLinha:448 cadLink:449 cadIngresso:457 cadDesdeLabel:458 cadAtalhosHTML:459 mesesSoma:466 projRefBase:467 projRefEtapa:468 projRefTag:470 projRefSet:471 cadSubHTML:473 cadastroHTML:475 ZERAR_LISTAS:495
src/js/consultoria/02-uso-do-flow-issue-82.js: adminZerarResumo:496 adminZerarEstoqueModal:497 adminZerarEstoqueExec:504 cadNomeSet:516 cadNomeSave:520 CAD_CLI_CAMPOS:527 CAD_TIPOS_NEGOCIO:528 cadAcessosOrg:530 cadCliBase:531 cadCliSujo:532 cadCliHTML:533 cadCliRender:538 cadCliInner:539
src/js/consultoria/02-uso-do-flow-issue-82.js: cadCliPut:556 cadCliSalvar:558 cadAdminTrocar:570 cadAdminGravar:587 cadSet:593 cadSaveOrg:596 dadosHTML:601
src/js/consultoria/03-controle-de-projeto-v2-portoes-modelo.js:1 ===== CONTROLE DE PROJETO v2 · portões, modelo, travado, temas, recorrentes
src/js/consultoria/03-controle-de-projeto-v2-portoes-modelo.js: PROJ_TEMAS:6 projTemaCor:7 projTemaTag:8 PROJ_FREQS:9 projFreqRot:10 PLANO_TPL:12 PLANO_REC_TPL:64 projModelo:79 projNNoModelo:80 projFasesLista:81 projFaseN:82 projFaseNoModelo:84 projFasesVisiveis:85 projTarefasContam:86
src/js/consultoria/03-controle-de-projeto-v2-portoes-modelo.js: projBloqueio:87 projEtapaInferida:89 projEtapaEfetiva:94 pgEtapaCliente:95 pgFaseAbertaCliente:96 pgPodeMarcar:97 pgToggle:98 projFaseAberta:102 projFaseAnterior:103 projProxFase:104 projPortao:105 projPortaoFechado:106 projTravado:107
src/js/consultoria/03-controle-de-projeto-v2-portoes-modelo.js: projTravadoDias:108 projQuem:109 projRecs:110 projRecProxPrazo:111 projRecVisivel:112 projRecAtiva:113 projRecAtivar:114 projAbrirFase:115 projAvancarSePortao:117 projPodeMarcar:119 projBloqueioMsg:120 projTemaFiltro:122 projTema:123
src/js/consultoria/03-controle-de-projeto-v2-portoes-modelo.js: projPortaoToggle:124 projModeloSet:125 projEtapaAtualSet:130 projLiberar:133 projLiberarExec:139 projTravarModal:141 projTravarExec:146 projDestravar:148 projTplTarefa:152 projTplRec:153 projOnbTplSeed:154 projTplModal:155
src/js/consultoria/03-controle-de-projeto-v2-portoes-modelo.js: projTplSeg:167 projTplAplicar:168 projRecConcluir:179 projRecPrazo:182 projRecCampo:183 projRecDel:184 projRecAdd:185 projRecAddSave:194 projRecorrentesHTML:197 projetoHTML:215 adminOverviewHTML:286
src/js/consultoria/04-gestao-de-projetos-cockpit-da-carteira.js:1 ===== GESTÃO DE PROJETOS · cockpit da carteira
src/js/consultoria/04-gestao-de-projetos-cockpit-da-carteira.js:13 ===== Painel Lidera → Início: a tela de entrada depois do login de admin/consultor.
src/js/consultoria/04-gestao-de-projetos-cockpit-da-carteira.js:98 ===== Painel: barra canônica
src/js/consultoria/04-gestao-de-projetos-cockpit-da-carteira.js:292 ===== Demandas do dia a dia, separadas do Plano de Guerra.
src/js/consultoria/04-gestao-de-projetos-cockpit-da-carteira.js: GP_DIAS_ATENCAO:4 GP_AGUARDA:5 gpFaseParaTarefa:6 GP_TIPOS_REUNIAO:7 GP_DEF:10 gpPersist:12 HUB_ICO:16 hubContagem:23 hubSaudacao:25 isoSemana:29 hubAno:31 hubTempoHTML:33 hubCalNav:48 hubCalVai:49 hubCalTroca:51 hubCalHTML:52
src/js/consultoria/04-gestao-de-projetos-cockpit-da-carteira.js: hubCards:64 hubPrimeiroNome:73 hubHTML:75 adminConfigHTML:88 ADM_ICO:104 admOv:107 admTelaAtual:108 admNav:109 admPodeVoltar:110 admTopoHTML:111 admTopoAjusta:118 admTopoRender:123 admCabHTML:125 admCabModo:126 admTema:131 admIr:132
src/js/consultoria/04-gestao-de-projetos-cockpit-da-carteira.js: admVoltar:142 adminSetModo:149 gpDias:150 gpHa:151 gpEm:152 orgDeConsultor:156 orgDonoId:157 ehGrupo:160 grupoDe:161 grupoUnidades:164 unidadeVinculadaPorId:165 orgNomeExib:166 gpGrupo:167 donoNome:168 crmCarregar:169 gpCrm:174
src/js/consultoria/04-gestao-de-projetos-cockpit-da-carteira.js: gpReunioes:175 gpReunioesGrupo:176 crmSalvar:177 adminSaveOrgKeys:186 adminSaveKeys:190 gpI:194 GP_LINKS:215 gpLinksHTML:216 gpGcalLink:217 N8N_AGENDA_URL:224 GCAL_PADRAO_ID:225 GCAL_MODELO_DEF:226 gcalModelo:227 gcalAgendas:228
src/js/consultoria/04-gestao-de-projetos-cockpit-da-carteira.js: gpN8n:229 gpAgendasCarregar:235 gcalCorAgenda:240 gcalEmails:241 gcalChips:242 gcalMin:243 gcalHora:244 gcalIniMudou:246 gcalFimMudou:247 gcalDuracao:248 gcalLerForm:249 gcalSalvarModelo:254 gcalFormHTML:256 gcalFormInit:285
src/js/consultoria/04-gestao-de-projetos-cockpit-da-carteira.js: gpAgendaGoogle:287 GP_QUEM:294 gpTarefasOp:295 gpOpNova:296 gpSubs:298 gpSubsInfo:299 gpOpPrazo:300 gpSubAbrir:302 gpSubToggle:303 gpSubsHTML:309 gpOpLinhas:313 gpOpCriarDeTexto:314 gpOpToggle:315 gpOpDel:316 gpOpAddRapido:317
src/js/consultoria/04-gestao-de-projetos-cockpit-da-carteira.js: gpOpQuem:319 gtSubsHTML:321 gtSubsLer:327 gtSubsDesenhar:328 gtSubAdd:329 gtSubDel:331 gtSubFeito:332 gpOpModal:333 gpOpSalvar:353 gpOpRowHTML:360 gpPlanoRowHTML:365 tarefasClienteHTML:370 gpTarefasHTML:380 gpAcaoTarefa:399
src/js/consultoria/04-gestao-de-projetos-cockpit-da-carteira.js: gpAplicarPlanoPadrao:404 gpInfo:411 GP_SIT:454 gpCarteira:455 gpFiltrar:456 gpSet:482 gpLimpar:483 gpAtalho:484 gpAbrir:485 gpVivo:487 gpToggleFiltros:489 gpStatsHTML:490 renderGestao:502 gpRenderResultados:540
src/js/consultoria/05-gestao-de-projetos-rolagem-dentro-da.js:1 ===== Gestão de projetos: rolagem dentro da área de dados. No computador, a caixa [data-gp-rol]…
src/js/consultoria/05-gestao-de-projetos-rolagem-dentro-da.js:263 ===== Importar plano de projeto de um PDF
src/js/consultoria/05-gestao-de-projetos-rolagem-dentro-da.js: gpPagHTML:5 gpPagIr:9 gpRolAjusta:10 gpSitTag:24 gpMotivosHTML:25 gpEtapaHTML:27 gpTarefaHTML:31 gpUltReuniaoHTML:37 gpProxReuniaoHTML:40 gpReunioesCelHTML:44 gpCardHTML:51 gpTabelaHTML:61 gpKanbanHTML:73 gpAgendaHTML:79 gpRefresh:110
src/js/consultoria/05-gestao-de-projetos-rolagem-dentro-da.js: gpConcluir:111 gpDesfazer:114 gpConfirmarReuniao:115 gpReuniaoModal:118 gpReuniaoDia:152 gpReuniaoPassos:154 grPassosInicial:157 grPassosLer:161 grPassosHTML:162 grPassosDesenhar:168 grPassoAdd:169 grPassoDel:171 grPassosColher:172
src/js/consultoria/05-gestao-de-projetos-rolagem-dentro-da.js: gpOpCriarItens:174 gpReuniaoModo:182 gpReuniaoSalvar:187 gpReuniaoDel:209 gpNotas:212 gpEtapaManual:214 gpHistBusca:217 gpContexto:219 gpTimelineHTML:221 reunioesHTML:241 gpExportCSV:258 PROJ_RE_ETAPA:267 PROJ_RE_BULLET:268
src/js/consultoria/05-gestao-de-projetos-rolagem-dentro-da.js: PROJ_RE_DATA:269 PROJ_RE_LIXO:270 projPdfData:271 projPdfLimpa:275 projPdfEhEtapa:277 projPdfParsePLL:287 projPdfParse:310 projImportarPdf:332 projImportModal:339 projImpDelFase:364 projImpDelTarefa:365 projImportAplicar:367
src/js/consultoria/05-gestao-de-projetos-rolagem-dentro-da.js: projToggle:379 projRespFase:382 projResp:389 projPrazo:390 projFeitoEm:391 projRename:392 projRenameFase:393 projDragStart:395 projDragEnd:396 projDragOver:397 projDragLeave:398 projReorderFases:399 projDropTask:400 projDropFase:404
src/js/consultoria/05-gestao-de-projetos-rolagem-dentro-da.js: projDelFase:408 projDel:416 projAdd:417 projAddSave:427 formBox:431 showFormacaoAdmin:432 fecharFormacaoAdmin:441 renderFormAdmin:442 moduloEditorHTML:448 videoEditorHTML:459 formModField:477 formModMove:478 formModDel:479
src/js/consultoria/05-gestao-de-projetos-rolagem-dentro-da.js: formAddModulo:480 formAddVideo:481 formVidField:482 formVidYt:483 formVidMove:484 formVidDel:485 formAddMat:486 formMatField:487 formMatDel:488 formSaveSoon:489 formSaveNow:490 arquivarOrgDados:491 arquivarCliente:492 excluirCliente:507
src/js/consultoria/05-gestao-de-projetos-rolagem-dentro-da.js: clientesDe:514 novoCliente:515 doNovoCliente:534 vincularPerfil:552 donoModal:554 donoVincular:578 donoDesvincular:586 FLOW_API_BASE:592 apiModal:593 apiCopiar:614 apiGerar:615 apiRevogar:621 toggleStatus:626 admOrgAberta:628
src/js/consultoria/05-gestao-de-projetos-rolagem-dentro-da.js: admOrgLembra:629 abrirCliente:630 voltarAdmin:633 consBox:636 fecharConsultores:637 showConsultores:638 renderConsultores:646 verClientesCons:660 novoConsultor:661 doNovoConsultor:671 consEditarLimite:685 consRemover:687 demoFunc:692
src/js/consultoria/05-gestao-de-projetos-rolagem-dentro-da.js: demoFoto:693 buildDemoDados:702 DEMO_SPECS:728 criarDemos:885 atualizarDemos:895

## dados

src/dados/CARGO_DEFAULTS.js: CARGO_DEFAULTS:1
src/dados/POP_DEFAULTS.js: POP_DEFAULTS:1
src/dados/PRATO_ICO.js: PRATO_ICO:1

## css

src/css/02-celular-a-maioria-dos-clientes-usa-o.css:1 ===== CELULAR: a maioria dos clientes usa o Flow pelo telefone
src/css/02-celular-a-maioria-dos-clientes-usa-o.css:94 ===== Auth / Admin
src/css/02-celular-a-maioria-dos-clientes-usa-o.css:118 ===== Painel: barra canônica, cabeçalho de página e faixa de submenu
src/css/02-celular-a-maioria-dos-clientes-usa-o.css:189 ===== Painel Lidera → Início: fundo orbital e cards amplos
src/css/03-marca-flow-botao-de-tema.css:1 ===== marca Flow + botão de tema
src/css/03-marca-flow-botao-de-tema.css:13 ===== TEMA ESCURO
src/css/03-marca-flow-botao-de-tema.css:205 ===== UX v2, polimento premium
src/css/04-ficha-tecnica-modal-em-2-paineis.css:1 ===== Ficha técnica, modal em 2 painéis
src/css/04-ficha-tecnica-modal-em-2-paineis.css:72 ===== Impressão da ficha técnica
src/css/04-ficha-tecnica-modal-em-2-paineis.css:104 ===== Impressão da planilha de desperdícios
src/css/04-ficha-tecnica-modal-em-2-paineis.css:289 ===== GESTÃO DE PROJETOS · componentes do cockpit, painel do cliente e reuniões
src/css/05-parametros-painel-de-configuracoes.css:1 ===== Parâmetros
src/css/05-parametros-painel-de-configuracoes.css:31 ===== Dashboard
src/css/05-parametros-painel-de-configuracoes.css:224 ===== Buffet do dia
src/css/05-parametros-painel-de-configuracoes.css:278 ===== Telas médias: notebook pequeno, tablet deitado, monitor em pé
src/css/05-parametros-painel-de-configuracoes.css:348 ===== Ponto de equilíbrio por dia e por período
src/css/06-mapa-do-buffet-bancada-escura-e-cubas.css:1 ===== Mapa do Buffet: bancada escura e cubas de inox
src/css/06-mapa-do-buffet-bancada-escura-e-cubas.css:86 ===== Programação da semana
src/css/06-mapa-do-buffet-bancada-escura-e-cubas.css:107 ===== Ajustes de interface: celular, contraste, hierarquia de abas, confirmações, ícones e tecl…
src/css/06-mapa-do-buffet-bancada-escura-e-cubas.css:188 ===== TEMA VISUAL OPCIONAL
src/css/06-mapa-do-buffet-bancada-escura-e-cubas.css:227 ===== base comum às 3 direções
src/css/06-mapa-do-buffet-bancada-escura-e-cubas.css:270 ===== 1. NOITE DE GALA
src/css/07-2-linho.css:1 ===== 2. LINHO
src/css/07-2-linho.css:70 ===== 3. MARINHO MODERNO
src/css/07-2-linho.css:132 ===== paleta de dados
src/css/07-2-linho.css:154 ===== Menu lateral: subpáginas, modo de edição e menu escondido no computador
src/css/07-2-linho.css:252 ===== CORES DO CLIENTE: cada restaurante pode ter a paleta da sua marca, escolhida pela Lidera…
