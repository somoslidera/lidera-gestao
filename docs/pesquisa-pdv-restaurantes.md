# Pesquisa de mercado: PDV para restaurantes (dez/2026)

**Objetivo:** decidir dois caminhos para o Flow: (a) conectar o Flow aos PDVs que os restaurantes já usam e (b) lançar o Flow PDV (`/pdv/`) como PDV próprio o quanto antes.

**Como foi feita (03/12/2026):**
- Duas passadas de pesquisa com agentes. Foram ~200 agentes e 41 fontes. As 45 afirmações principais foram checadas por 3 votos independentes, e uma afirmação só caía se 2 dos 3 votos a refutassem.
- Uma coleta de preços nas páginas oficiais dos fornecedores.
- A leitura do código do Flow e do Flow PDV em produção (`main` `3ca8557`).
- Um aprofundamento no mesmo dia (seção 6): fiscal de SP, RJ, MG, ES, PR e SC, cobrança na maquininha pela nuvem, hardware no Android e reclamações dos donos. Os pontos críticos foram relidos na fonte oficial.

**Escopo geográfico:** o Flow atende o Brasil todo, com foco em Sudeste e Sul.

**Legenda de confiança:**
- **[verificado]**: passou pela checagem de 3 votos.
- **[coletado]**: lido na página oficial, sem checagem cruzada.
- **[secundário]**: fonte de terceiro ou de concorrente.
- **[proposta]**: síntese nossa, não é achado.

> Preços mudam com frequência. Confirme antes de usar em material de venda.

---

## Resumo: as seis conclusões

1. **O PDV de salão já existe.** O Flow PDV tem caixa, mesas, comandas, KDS, balança por Web Serial, modo offline e envio ao Flow. "Ter o nosso o quanto antes" depende da camada fiscal e de pagamento, não de reescrever o PDV.
2. **No RS, a nota e o pagamento andam juntos.** A NFC-e (modelo 65) é obrigatória, e desde 01/2024 cada pagamento eletrônico precisa sair vinculado à nota (`tpIntegra=1`, `cAut`). A SEFAZ-RS autua desde 01/2026, com multa de **R$8.497,92 por equipamento por mês**. [verificado]
3. **A parte fiscal se compra pronta.** A Focus NFe Retail custa R$62,90/mês por CNPJ (500 NFC-e), chamada por uma Edge Function. [verificado]
4. **O cartão é o gargalo técnico, mas tem atalho.** Cielo Smart e Mercado Pago Point proíbem WebView, então o PWA não roda dentro da maquininha. Só que a Cielo tem integração remota: o backend cria o pedido, a maquininha o busca e a API devolve autorização, NSU e bandeira. Isso evita a ponte Android (seção 6). O Pix dinâmico funciona, porque o `endToEndId` vai no `cAut`. [verificado]
6. **SC exige PDV credenciado.** Lá a NFC-e só pode sair de um PAF-NFC-e de desenvolvedora credenciada na SEF/SC, e usar a Focus ou a NFE.io não dispensa isso. Vender o Flow PDV em SC exige credenciar a Lidera antes (seção 6). [verificado]
5. **O diferencial é o lucro, não o caixa.** 58% dos restaurantes não lucraram em jul/2026 (Abrasel). Ligar a venda à ficha técnica e ao DRE acompanhado pela consultoria é o espaço do Flow. [verificado (dado) / proposta (posicionamento)]

---

## 1. Planos e preços

Valores em R$ por mês, acessados em 03/12/2026.

| Fornecedor | Planos (R$/mês) | NFC-e | Plataforma | Contrato | API p/ ERP | Confiança |
|---|---|---|---|---|---|---|
| Consumer | 0 (até 200 pedidos) · 59,90 · 179,90 · 269,90 | Inclusa desde o Essencial (ilimitada) | PC, tablet, celular; TEF com PinPad USB | Sem fidelidade | Não divulga | coletado |
| Saipos | a partir de 240,79 (em 2025, 219) | Inclusa (A1) + XML p/ contabilidade | Balança, SmartPOS, KDS, app garçom, QR | Anual sem preço público | Não divulga | verificado |
| Grand Chef | 199,90 · 299,90 (anual 169,92 · 254,92) | Não emite ("em breve") | App garçom + web | — | Não divulga | coletado |
| Goomer | 0 · 99,90 · 184,90 · 299,90 | Não (cardápio/QR/totem) | Web | Mensal ou anual | Integra com PDV no plano Integrar | coletado |
| Anota AI (iFood) | 249,99 · 299,99 · 389,99 | Não divulga | Web/WhatsApp | Sem fidelidade | Não divulga | secundário |
| Kyte | 0 · 49,90 · 69,90 · 99,90 | Não divulga | Android/iOS + web | Renovação automática | Não divulga | coletado |
| Bling | 60 · 120 · 650 · 1.250+ | Emite (A1/A3) | Web (ERP genérico) | Sem fidelidade | Sim, em todos | coletado |
| Omie | 339 (sem PDV) · 468 (com caixa) | "Emissão de notas" | Web (ERP genérico) | Sem fidelidade | Sim, API + webhooks | verificado (webhooks) |
| MarketUP | 0 · 149,99+ · 999 | Incerto; PDV passou a ser pago | Web + apps | — | Não divulga | secundário |
| Neemo (Linx) | 129 · 189 · 289 | — | Web/app delivery | — | — | secundário |
| Cardápio Web | sob consulta | Módulo pago à parte (via eNotas) | Web | Trimestral/semestral/anual sem cancelamento | API operada pelo cliente | verificado |
| Yooga | sob consulta | Inclusa no Completo | "Qualquer dispositivo" | Sem multa | — | coletado |
| Sischef | sob consulta | Inclusa nos 3 planos | Desktop instalado | — | Sim (Premium) | coletado |
| Stone PDV/Ton, Colibri, Linx Degust, Teknisa, Menew, TOTVS Chef, Zig, CloudFy | sob consulta | — | — | — | Stone tem programa de parceiros PDV/ERP | secundário |

**Padrões do mercado**
- A faixa de entrada com PDV e nota fica entre **R$60 e R$300/mês**. O Consumer (R$59,90 com NFC-e ilimitada) é o piso.
- "Sem taxa por pedido" e "sem fidelidade" viraram padrão. Cobrar por pedido só aparece no freemium.
- Ter NFC-e inclusa separa PDV de verdade de cardápio digital.
- O modelo base + módulos pagos (bot, entrega, estoque avançado, fiscal) é comum.
- API aberta para ERP é rara. Só ERPs genéricos (Omie, Bling) e o Sischef Premium oferecem.

**Posicionamento de preço [proposta]**
- Não brigar no piso do Consumer. Vender o Flow PDV embutido na assinatura do Flow/PLL, com a NFC-e repassada ao custo (~R$63 por CNPJ) ou incluída.
- Sem fidelidade, como o mercado. A retenção vem do histórico financeiro dentro do Flow.

---

## 2. Fiscal (RS)

**Nota Integrada RS.** Vale desde 01/01/2024, para qualquer porte, e cobre débito, crédito, private label, transferência e Pix. A regra só conta como cumprida se **todos** os equipamentos de pagamento estiverem integrados. As autuações em lote começaram em 22/01/2026. A multa é de R$8.497,92 por equipamento por mês (300 UPF-RS de 2026). Base legal: Decreto 56.670/22 e IN RE 37/2023. [verificado]

**O que a NFC-e precisa levar**
- Modelo 65. O RS nunca adotou SAT (SP) nem MFE (CE).
- `tpIntegra=1`: pagamento integrado com o sistema de automação.
- `cAut`: o código da operação, igual ao impresso no comprovante.
- Pix dinâmico: `tPag=17` com `cAut = endToEndId` (desde 07/2024). Pix estático: `tPag=20`, sem `cAut`.
- A contingência só é aceita por falha de hardware (código 22).

**APIs fiscais (NFC-e)**

| Provedor | R$/mês | Franquia | Confiança |
|---|---|---|---|
| Focus NFe Retail | 62,90 | 1 CNPJ, 500 NFC-e + 100 NF-e; R$0,055 por nota extra | verificado |
| Focus NFe Retail+ | 657,90 | CNPJs ilimitados, 9.000 NFC-e | verificado |
| NFE.io Inicial | ~88 (anual) | 700 notas, 2 CNPJs | verificado |
| NFE.io Base / Crescimento | 220 / 410 | 2.000 / 5.000 notas | verificado |
| Webmania PME | 249,90 | 1 CNPJ, 500 notas | secundário |
| PlugNotas, Nuvem Fiscal | sob consulta | — | — |

A Focus NFe sinaliza mudança de preços em 2027 por causa da Reforma Tributária.

---

## 3. Técnico: stack sobre o que já existe

A recomendação é manter o PWA atual (JS puro + Supabase + IndexedDB) e acoplar os serviços abaixo.

| Camada | Recomendação | Base |
|---|---|---|
| Emissão NFC-e | Edge Function → Focus NFe. Certificado A1 e CSC cadastrados por CNPJ no provedor; o XML e a DANFE voltam para o Supabase. A venda fica "pendente de nota" na fila offline até a emissão. | verificado (preço) · proposta (arquitetura) |
| Pix integrado | Cobrança Pix dinâmica via API de PSP, webhook de confirmação numa Edge Function e `endToEndId` gravado no `cAut`. Atende o RS **sem maquininha**. | verificado (regra) · proposta (stack) |
| Cartão integrado | **Primeiro:** integração remota da Cielo (Edge Function cria o pedido, a maquininha busca, webhook devolve autorização/NSU/bandeira), sem app nativo (seção 6). **Se não der:** ponte Android nativa mínima (TWA ou Capacitor) que recebe a venda do PWA e chama o terminal por deep link (Cielo `lio://payment`) ou SDK (Mercado Pago), devolvendo autorização e credenciadora. Começar com uma adquirente. A alternativa é TEF em desktop (SiTef/PayGo) com PinPad. | verificado (proibição de WebView) · proposta (ponte) |
| Impressão | Trocar `window.print` por ESC/POS via WebUSB no Chrome desktop. Em Android e iOS, usar a impressora do Smart POS ou um agente local. | verificado (WebUSB Chrome 61+; no Windows exige WinUSB) |
| Balança | Já existe via Web Serial (Chrome 89+ desktop). No Android: só balança Bluetooth (Chrome 138+); USB-serial depende do Android 17 (seção 6). | verificado |
| Delivery | Conector **Open Delivery** (Abrasel, v1.7.1, Apache 2.0): polling `/v1/events:polling` por cron ou webhook com HMAC. Cobre Keeta e 99Food. O **iFood** usa API própria: polling ≥30 s, ack de todo evento e confirmação em até 8 min. | verificado |

**Ponto de atenção:** WebUSB e Web Serial não existem no Safari/iOS nem no Firefox. Para o caixa, o Flow PDV precisa de Chrome em PC/Android ou de um Smart POS. Isso deve estar escrito no material de venda.

---

## 4. O Flow PDV hoje

| Capacidade | Estado no código | Prioridade |
|---|---|---|
| Caixa (abrir, movimentar, fechar, reabrir) + relatórios + CSV | Pronto | — |
| Mesas, comandas, transferência, divisão por pessoa | Pronto | — |
| KDS / cozinha por setor de preparo | Pronto | — |
| Balança (buffet por quilo, tara, estabilidade) | Pronto (Web Serial) | — |
| Offline (IndexedDB + fila) + tempo real | Pronto | — |
| Cardápio = fichas técnicas do Flow | Pronto (`fpdv_catalogo`) | — |
| NFC-e | Ausente; o cupom diz "Não é documento fiscal" | bloqueia venda |
| Pagamento integrado (Pix / cartão) | Ausente; os meios são só rótulos | bloqueia no RS |
| Baixa de estoque e CMV por venda | Envio ao Flow só no fechamento do caixa | diferencial |
| Impressão térmica direta | `window.print` | operação |
| Delivery (iFood, Open Delivery) | Ausente | fase 3 |

**Pré-requisito:** o `pdv/index.html` é gerado a partir de fontes que ainda não estão no repo (`parte1–4`, `montar.py`, ver #9). Sem elas, não dá para evoluir o PDV por PR.

---

## 4b. Os PDVs que os clientes do Flow já usam

Sistemas levantados no código do Flow (Parâmetros › Estoque e PDV); contagem lida no banco em 03/12/2026 com a consulta do apêndice. Detalhes comerciais vêm dos sites oficiais, acessados em 03/12/2026 [coletado].

**Quantos restaurantes usam cada um (03/12/2026, 65 organizações) [verificado]**

| PDV no Flow | Organizações |
|---|---|
| Nenhum informado | 58 (89%) |
| Suitable | 3 |
| Takeat | 2 |
| Cardápio Web | 1 |
| ERP MPi | 1 |
| InstaDelivery | 0 |

Conectar uma integração grava o nome do PDV sozinho. Então os 7 com nome são as integrações automáticas já conectadas, e nenhuma organização digitou um PDV à mão (Saipos, Consumer, Vuca etc.). As 58 sem nome usam planilha, lançam vendas à mão ou não usam o módulo; o número inclui organizações de teste e demonstração, que a consulta não separa.

| Sistema | Como entra no Flow | O que é | Preço | NFC-e | API própria | Tem DRE próprio? |
|---|---|---|---|---|---|---|
| Takeat | Automática, a cada hora (comandas + notas de compra) | PDV de salão, totem, KDS, delivery; 4.500+ restaurantes, foco em redes | sob consulta | Emite, integrada | Sim: OpenAPI, OAuth2, MCP ([docs.takeat.app](https://docs.takeat.app)) | Sim (DRE, CMV por prato) |
| Suitable | Automática, a cada 15 min | PDV food service com TEF, KDS, delivery | sob consulta | Módulo NFC-e | Divulgada (pedidos), sem doc pública | Sim, mas integra com F360 e Lucro Fácil |
| Cardápio Web | Automática, a cada 15 min (balcão, mesa, iFood, 99Food) | Cardápio e pedidos | sob consulta | Módulo pago (eNotas) | API operada pelo cliente | Não |
| ERP MPi (Meu ERP Online) | Automática, a cada 15 min (cupons fiscais, com estorno) | ERP genérico com PDV Windows/Android | sob consulta | Emite | Não divulgada | Sim |
| InstaDelivery (Ticket) | Webhook, na hora | Delivery próprio + PDV leve | 0 · 67,90 · 127,90 + 2,99% no cartão online | Não divulga | Não divulgada | Não (só contas) |
| Vuca | Planilha (citado no campo "Nome do PDV") | ERP de restaurante, 18 módulos; 1.400+ restaurantes | sob consulta | "Integrações fiscais" | Não documentada | Sim (DRE, conciliação) |
| Saipos, Consumer | Planilha (citados no campo "Nome do PDV") | Ver seção 1 | 240,79 · 59,90+ | Inclusa | Não divulgada | Parcial |

**O que isso muda**
- **A maior fatia da base não tem PDV ligado ao Flow.** São 58 de 65 organizações: é ali que o Flow PDV entra sem disputar com ninguém.
- **A camada de conectores já existe.** São 5 integrações automáticas, mais a API do Flow, a planilha e a caixa de entrada de NF-e.
- **Takeat, Vuca e MPi têm DRE próprio** e concorrem com o Flow no financeiro. O que segura o cliente no Flow é a consultoria e o PLL.
- **A Suitable é aliada natural:** já integra com ERPs financeiros externos. É candidata a parceria formal.
- **Uma integração por restaurante** (`outroPdv`). Quem usa PDV de salão + Cardápio Web no delivery precisa escolher um dos dois. Permitir mais de uma é ganho rápido.
- **O Flow já guarda o certificado A1** de cada restaurante (caixa de NF-e). A NFC-e do Flow PDV pode reaproveitar o mesmo cadastro.

**Para quem o Flow PDV serve [proposta]**
- Cliente sem PDV ligado ao Flow (58 de 65 organizações hoje: planilha, lançamento manual ou nenhum sistema): alvo nº 1.
- Cliente InstaDelivery ou Cardápio Web: usa o Flow PDV no salão, e o delivery continua pela integração (com o fim da trava de uma integração só).
- Cliente Takeat ou Suitable: já tem PDV completo e integrado, então não é alvo de troca no curto prazo.

---

## 5. Posicionamento e plano

**"O PDV que fecha o DRE."** Para o dono de restaurante pequeno ou médio, cada venda baixa a ficha técnica, atualiza o CMV e alimenta o DRE que a consultoria acompanha. O mercado tem cerca de 720 mil empresas não-MEI e 148 mil aberturas por ano (Abrasel, 11/2024), com faturamento projetado de R$540 bi em 2026. [verificado (dados) / proposta (posicionamento)]

| Fase | Entrega |
|---|---|
| 0 · pré-requisito | Fontes do Flow PDV versionadas no repo (#9). Abrir já o credenciamento da Lidera como desenvolvedora de PAF-NFC-e em SC (decisão de 03/12/2026: SC entra no lançamento). |
| 1 · MVP vendável | NFC-e (Focus NFe via Edge Function) + Pix dinâmico integrado. Atende o RS para quem aceita Pix e dinheiro. Cartão numa maquininha não conectada só é legal fora do RS ou se a loja não aceitar cartão. Piloto com 1–2 restaurantes. |
| 2 · cartão + margem | Cartão pela integração remota da Cielo (ponte Android só se precisar); impressão ESC/POS; envio ao Flow por venda (baixa de estoque, CMV e DRE do dia em tempo real). |
| 3 · canais | Open Delivery (Keeta, 99Food), depois homologação no iFood. |

**Próximos conectores (já existem 5) [proposta]**
1. Fim da trava de uma integração por restaurante.
2. Vendas por item em todas as integrações (#162).
3. Saipos e Consumer: layout de planilha reconhecido automaticamente ou o XML das NFC-e emitidas.
4. Open Delivery / iFood direto no Flow.

**Perguntas em aberto** (as respostas do aprofundamento estão na seção 6)
- Qual PDV as 58 organizações sem integração usam fora do Flow (o campo livre ficou vazio em todas): perguntar no onboarding ou na consultoria.
- Validar as dores com 5 clientes, usando o roteiro da seção 6.4.
- Mercado Pago Point: o `GET /v1/payments/{id}` traz código de autorização? Só um teste real responde.
- Cielo: a integração remota segue no portal novo (docs.cielo.com.br) e vale para toda Cielo Smart? Confirmar com a Cielo.
- SC: cronograma do Anexo I do Ato DIAT 54/2026 e custo de credenciar a Lidera como desenvolvedora de PAF-NFC-e.
- RJ, ES e PR: as fontes oficiais não abriram ou eram antigas. Confirmar antes de vender nesses estados.
- Prova de bancada: 1 tablet Android, 1 impressora USB e 1 balança Toledo Bluetooth.

**Refutado na checagem (não usar):**
- "NFC-e obrigatória em todos os estados exceto SC"
- "1,5 mi de estabelecimentos / 5 mi de empregos"
- "Anota AI não tem DRE nem integração iFood"
- "Omie PDV só integra iFood Mercado"
- "Web Serial no Android só via polyfill"

---

## 6. Aprofundamento (03/12/2026): Sudeste e Sul, maquininha, hardware e clientes

### 6.1 Fiscal no Sudeste e no Sul

| UF | Documento | Pagamento ligado à nota? | Credenciamento | Confiança |
|---|---|---|---|---|
| **SP** | NFC-e para todo o varejo desde 01/01/2026. CF-e-SAT emitido depois disso é rejeitado. | Sem regra estadual. | Credenciamento prévio por estabelecimento em nfce.fazenda.sp.gov.br; CSC no portal. | verificado |
| **RJ** | NFC-e (Decreto 44.785/2014). | Sem regra encontrada. | Autorização prévia da SEFAZ. | coletado (portal oficial bloqueou o acesso) |
| **MG** | NFC-e. NF modelo 2 vedada desde 01/08/2026; caiu a dispensa da ME até R$120 mil. | Sem regra encontrada. | Credenciamento no Portal SPED MG; CSC no credenciamento. | verificado |
| **ES** | NFC-e, com credenciamento obrigatório no varejo. | Sem regra encontrada. | CSC após o credenciamento. | coletado (fontes de 2017–2019) |
| **PR** | NFC-e para todo o varejo (Res. SEFA 145/2015). | Sem regra encontrada. | Autorização de uso + CSC no portal da Receita/PR. | coletado (normas de 2014–2015) |
| **SC** | NFC-e na venda a pessoa física; ECF vedado desde 01/08/2025. | Sem multa como a do RS, mas o PAF-NFC-e precisa registrar tPag, CNPJ da credenciadora e conciliação financeira. | **O PDV precisa ser PAF-NFC-e de desenvolvedora credenciada na SEF/SC.** | verificado |
| RS | Ver seção 2. | Sim, com multa por equipamento. | — | verificado |

**SC, o ponto crítico** [verificado na legislação da SEF/SC]
- **NFC-e só por PDV credenciado.** O art. 95-A do Anexo 11 do RICMS/SC (Decreto 1.058/2025, efeitos desde 25/07/2025) diz que a NFC-e só pode sair de um PAF-NFC-e de empresa credenciada. Pelo art. 95-B, a regra é um PAF por estabelecimento, e outro sistema de vendas precisa operar integrado a ele.
- **Como a desenvolvedora se credencia.** O Ato DIAT 54/2026, publicado em 11/09/2026, define o processo:
  - credenciamento no DTEC;
  - termos de compromisso e certidão da Junta;
  - taxa por DARE;
  - pedido em PDF assinado com e-CNPJ, enviado para cadastropaf@sef.sc.gov.br.
- **API fiscal não dispensa.** O art. 2º §2º diz que usar mensageria (Focus, NFE.io) não afasta as obrigações da desenvolvedora.
- **PDV na nuvem é permitido.** O Anexo II prevê PAF-NFC-e em nuvem (SaaS/Web) e traz requisitos técnicos (cerca de 50 páginas, com arquivo de registros assinado).
- **O que não foi confirmado:** o cronograma de quando o estabelecimento passa a só poder usar PAF credenciado. Ele está no Anexo I, que não pôde ser lido.
- **O que isso muda:** o Flow PDV pode estrear em RS, SP, MG e PR com API fiscal. SC exige credenciar a Lidera como desenvolvedora antes de vender lá.
- **Decisão (03/12/2026): SC entra no lançamento.** O credenciamento começa na fase 0, e o Flow PDV precisa cumprir os requisitos do Anexo II do Ato DIAT 54/2026 (PAF-NFC-e em nuvem).

**Pagamento ligado à nota fora do RS.** Nenhum dos seis estados tem regra com penalidade. Os estados com regra parecida são CE, GO, PB, RN e MT [coletado]. No plano nacional, a NT 2026.006 cria o grupo YC, que vincula a nota à transação de pagamento (split payment da Reforma). As datas de obrigatoriedade divergem entre as fontes [coletado].

**Reforma Tributária na NFC-e** [coletado; as NTs oficiais não foram lidas]
- **Regime normal:** o grupo IBS/CBS por item é obrigatório desde 03/08/2026.
- **Simples e MEI:** sem data firme.
- **Novas NTs:** NT 2026.005 (totais do Simples), 2026.006 (vínculo com pagamento) e 2026.008 (valor líquido), em produção a partir de 14/12/2026.
- **Mesmo com API fiscal,** o PDV precisa mandar por item o cClassTrib, o CST do IBS/CBS e o CRT. Confirmar com o fornecedor quando ele suporta as NTs 2026.005 e 2026.006.

**MEI.**
- **MG:** obriga MEI a emitir documento fiscal eletrônico desde 01/08/2026 [verificado].
- **RJ, ES, PR e SC:** dispensam ou deixam opcional [coletado].
- **SP:** não confirmado.

**Contingência offline.**
- **SC:** reenvio até o primeiro dia útil seguinte [verificado].
- **PR:** 24 h [coletado].
- **Demais estados:** não confirmado.

### 6.2 Cobrar cartão sem app nativo

A cobrança pela nuvem funciona assim: o backend cria o pedido, a maquininha o busca e o resultado volta por webhook. Assim o PWA não precisa rodar dentro da maquininha.

| PSP | Nuvem sem app? | Autorização / NSU / bandeira | Acesso | Confiança |
|---|---|---|---|---|
| **Cielo Smart** | Sim: integração remota (`POST /order-management/v1/orders`; o terminal busca o pedido) | **Completo:** `authorization_code`, `number` (NSU), `brand` | Client-ID no portal, com sandbox | verificado. A doc antiga não é atualizada desde 24/06/2026 e aponta para docs.cielo.com.br |
| **Mercado Pago Point** | Sim: `POST /v1/orders` com o terminal em modo PDV; webhook `order.processed` | **Parcial:** só bandeira e dígitos do cartão. Sem autorização nem NSU na resposta | Autoatendimento | verificado |
| **Stone Connect** | Sim (API Pagar.me, webhook `Charge.Paid`; T8/D400) | Autorização e bandeira; NSU não aparece | Exige parceria e homologação | coletado |
| SumUp (Solo) | Sim | Não traz dados do cartão | Affiliate Key | coletado |
| PagBank, Getnet, Rede | Sem doc oficial de nuvem: app nativo ou TEF | — | — | não confirmado |

- **Cielo primeiro.** É a única opção verificada com os dados completos para a NFC-e integrada do RS. Isso tira a ponte Android do caminho crítico [proposta].
- **Mercado Pago depois de um teste.** Só serve no RS se um teste real mostrar a autorização em outro endpoint.
- **CNPJ da credenciadora.** Nenhuma API devolve esse campo. Vira uma constante por PSP no PDV.

### 6.3 Balança e impressora

| API | Chrome Android | Chrome desktop | iOS | Uso |
|---|---|---|---|---|
| Web Serial por Bluetooth (RFCOMM) | Sim, Chrome 138+ | Sim | Não | Balança ou impressora Bluetooth clássica |
| Web Serial por USB | Não: proposto para o Chrome 148, depende do Android 17 | Sim, Chrome 89+ | Não | Balança RS-232 com conversor USB |
| WebUSB | Sim, Chrome 61+ (classe impressora liberada) | Sim | Não | Impressora térmica USB |
| Web Bluetooth | Só BLE | Sim | Não | Impressora BLE |

Fontes: chromestatus, developer.chrome.com e caniuse [verificado].

- **Impressora embutida da maquininha:** só por SDK nativo.
- **Impressora de rede:** precisa de um agente local na loja, porque o PWA não abre socket.

**Hardware do MVP [proposta]**
- **Caixa com balança:** mini-PC ou notebook com Chrome.
- **Impressora:** térmica de 80 mm USB com ESC/POS, via WebUSB. Funciona no desktop e no Android.
- **Balança:** Toledo Prix 3 (RS-232, USB por conversor, ou o módulo Bluetooth opcional).
- **Tablet Android:** só em piloto, depois de testar em bancada.
- **Fora do MVP:** iPad.

### 6.4 O que os donos reclamam

**Como foi a coleta.**
- O Reclame Aqui bloqueia leitura automática. Os números de lá vêm de trechos de busca, que mostram períodos de 6 meses de 2026.
- A Play Store foi lida direto em 03/12/2026 [coletado].
- Takeat, Vuca e Suitable não têm página no RA que tenha sido encontrada.

| Sistema | Reclame Aqui | Play Store (gestão) | Queixas que se repetem |
|---|---|---|---|
| Saipos | 7,2; ~400 reclamações em 6 meses; 75,7% resolvidas | 3,8 (25) | Cupom fiscal falhando, integração com cardápios, cobrança depois de cancelar, taxa de integração revelada depois |
| Anota AI | 6,0 | 2,8 (504) | Cobrança depois de cancelar, repasse atrasado, suporte 24h que não existe |
| Yooga | 7,2; 80,6% resolvidas | 4,0 (170) | Renovação anual automática com reajuste, cancelamento difícil |
| Cardápio Web | 8,4–8,6 | — | Suporte ruim no pico, instabilidade, recurso prometido que não existia |
| Consumer | 8,0 | 4,6 (61) | Atualização que quebrou o delivery, implantação cobrada, suporte lento |
| Goomer | 9,0 | — | Repasse do cartão, estorno, pedido errado na integração |
| Bling / Omie | "Ótima" / 8,2 | 2,4 (964) / 2,5 (197) | App desloga, não funciona sem internet |

**Temas que se repetem, do mais citado para o menos citado:**
1. Cobrança depois de cancelar, renovação automática com reajuste e taxa escondida.
2. Suporte ausente no horário de pico.
3. Atualização que quebra a operação.
4. Integração frágil entre sistemas.
5. Falhas na NFC-e e na impressão.
6. Repasse retido.
7. Dependência de internet.
8. Relatórios fracos para gestão.

**Posicionamento que sai daí [proposta]**
- Sem fidelidade, preço e taxas publicados, cancelamento em um clique.
- Funciona sem internet (fila offline + NFC-e em contingência).
- Suporte no horário do restaurante.
- A venda vira DRE e CMV: é a lacuna de gestão que os donos apontam.

**Roteiro para entrevistar 5 clientes (30 min)**
1. Quais sistemas você usa no caixa, no delivery e na gestão, e por que escolheu cada um?
2. Conte a última vez que o sistema falhou num horário de movimento. Quanto isso custou?
3. Como foi o suporte quando você precisou?
4. Já teve surpresa na cobrança (taxa, reajuste, multa, cobrança depois de cancelar)?
5. O que te impede de trocar de sistema?
6. Como você emite nota? Já teve problema com NFC-e ou impressora?
7. Os pedidos do iFood e dos outros canais entram sozinhos, ou ainda tem digitação?
8. Você sabe seu CMV e a margem por prato? De onde vem esse número?
9. Que relatório você queria ver toda segunda-feira e não consegue?
10. Quanto pagaria por um sistema que resolvesse isso, e que garantia precisaria ver para trocar?

---

## Fontes principais

- Receita Estadual RS: [integração NFC-e × pagamento](https://estado.rs.gov.br/varejistas-devem-estar-atentos-a-obrigatoriedade-de-integracao-entre-nota-fiscal-e-meios-de-pagamento-eletronico) · [autuações (22/01/2026)](https://estado.rs.gov.br/receita-estadual-inicia-autuacoes-por-falta-de-integracao-entre-nfc-e-e-meios-de-pagamento-em-nova-etapa-de-fiscalizacao) · [FAQ Pix](https://atendimento.receita.rs.gov.br/15-como-deve-ser-feita-a-integracao-quando-o-pagamento-for-feito-com-pix)
- [Focus NFe preços](https://focusnfe.com.br/precos/) · [NFE.io NFC-e](https://nfe.io/precos/emissao-nfce)
- [Open Delivery (Abrasel)](https://github.com/Abrasel-Nacional/opendelivery) · [Keeta Open Delivery](https://api-docs.mykeeta.com/apis/opendelivery/orderspolling/pollingevents.md) · [iFood homologação Order](https://developer.ifood.com.br/en-US/docs/food/guides/modules/order/homologation)
- [Cielo Smart deep link](https://github.com/DeveloperCielo/LIO-SDK-Sample-Integracao-Local) · [Mercado Pago SmartApps restrições](https://www.mercadopago.com.br/developers/pt/docs/smartapps/restrictions) · [POS-SiTef Browser](https://docs.apis-fiserv.com/latam/docs/pos-sitef-browser)
- [WebUSB](https://developer.chrome.com/docs/capabilities/usb) · [Web Serial](https://developer.chrome.com/articles/serial)
- Preços: [Saipos](https://saipos.com/planos-e-precos) · [Consumer](https://loja.consumer.com.br/) · [Goomer](https://goomer.com.br/planos) · [Kyte](https://www.kyteapp.com/pt/precos) · [Grand Chef](https://www.grandchef.com.br/#prices) · [Bling](https://www.bling.com.br/planos-e-precos) · [Omie](https://www.omie.com.br/precos/) · [Yooga](https://www.yooga.com.br/planos) · [Sischef](https://www.sischef.com/planos) · [Cardápio Web (termos)](https://cardapioweb.com/termos-de-uso.pdf) · [Takeat](https://takeat.app) · [Suitable](https://www.suitable.com.br) · [Vuca](https://vucasolution.com.br) · [Meu ERP Online](https://meuerponline.com.br) · [InstaDelivery (Ticket)](https://www.ticket.com.br/?p=5300)
- Fiscal Sudeste e Sul: [SEFAZ-SP NFC-e](https://portal.fazenda.sp.gov.br/servicos/nfce) · [SEFAZ-SP fim do SAT](https://portal.fazenda.sp.gov.br/servicos/sat) · [SC Decreto 1.058/2025](https://legislacao.sef.sc.gov.br/html/decretos/2025/dec_25_1058.htm) · [SC Ato DIAT 54/2026](https://legislacao.sef.sc.gov.br/html/atos_diat/2026/AtoDiat_26_054.htm) · [MG Res. SEF 5.981/2025](https://www.fazenda.mg.gov.br/empresas/legislacao_tributaria/resolucoes/2025/rr5981_2025.html) · [mapa de NTs (secundário)](https://migrate.info/en/blog/brasil/rejeicoes-nfe-16-novembro-14-dezembro-mapa-por-nt) · [pagamento × nota por UF (secundário)](https://www.deliveryintegrado.com.br/fiscal/pagamento-eletronico-nfe-nfce)
- Maquininha pela nuvem: [Cielo integração remota](https://developercielo.github.io/manual/cielo-lio) · [Mercado Pago Point Orders](https://www.mercadopago.com.br/developers/pt/docs/mp-point/payment-processing) · [MP get order](https://www.mercadopago.com.br/developers/pt/reference/in-person-payments/point/orders/get-order/get) · [Stone Connect](https://connect-stone.stone.com.br/docs/processo-de-integração.md) · [SumUp Cloud API](https://developer.sumup.com/terminal-payments/cloud-api/index.md)
- Hardware: [Web Serial Bluetooth Android](https://chromestatus.com/feature/5139978918821888) · [Web Serial USB Android](https://chromestatus.com/feature/6043992171085824) · [WebUSB classes](https://usb.spec.whatwg.org/#protected-interface-class) · [Toledo Prix 3](https://toledobrasil.com/blob/products/5_pt_catalog_1724259710.pdf)
- Reclamações: Reclame Aqui (páginas `reclameaqui.com.br/empresa/<empresa>/`, via busca) e Google Play, coletados em 03/12/2026
- Mercado: [Abrasel: faturamento e lucratividade](https://abcdoabc.com.br/bares-e-restaurantes-faturamento-540bi-em-2026) · [Abrasel: aberturas](https://www.folhape.com.br/economia/setor-de-alimentacao-fora-do-lar-registra-mais-de-148-mil-novas/383063/)

---

## Apêndice: quantos restaurantes usam cada PDV

Consulta só de leitura e agregada, sem nome de restaurante. Rodar no SQL Editor do projeto `flow`, fora do horário de pico: ela abre o `dados` de cada organização, e o CLAUDE.md pede cuidado com varredura de JSON na produção. Se a base crescer, rodar numa cópia de backup.

```sql
select coalesce(nullif(lower(trim(dados->'fin'->>'pdvNome')), ''), '(não preenchido)') as pdv,
       count(*) as restaurantes
from organizacoes
group by 1
order by 2 desc;
```

Resultado de 03/12/2026 na seção 4b. As integrações automáticas guardam a configuração nas tabelas das Edge Functions `*-sync`, que ainda não estão no repo (#9). A contagem por integração entra quando essas funções forem versionadas.
