# Pesquisa de mercado: PDV para restaurantes (dez/2026)

**Objetivo:** decidir dois caminhos para o Flow: (a) conectar o Flow aos PDVs que os restaurantes já usam e (b) lançar o Flow PDV (`/pdv/`) como PDV próprio o quanto antes.

**Como foi feita (03/12/2026):**
- Duas passadas de pesquisa com agentes. Foram ~200 agentes e 41 fontes. As 45 afirmações principais foram checadas por 3 votos independentes, e uma afirmação só caía se 2 dos 3 votos a refutassem.
- Uma coleta de preços nas páginas oficiais dos fornecedores.
- A leitura do código do Flow e do Flow PDV em produção (`main` `3ca8557`).

**Legenda de confiança:**
- **[verificado]**: passou pela checagem de 3 votos.
- **[coletado]**: lido na página oficial, sem checagem cruzada.
- **[secundário]**: fonte de terceiro ou de concorrente.
- **[proposta]**: síntese nossa, não é achado.

> Preços mudam com frequência. Confirme antes de usar em material de venda.

---

## Resumo: as cinco conclusões

1. **O PDV de salão já existe.** O Flow PDV tem caixa, mesas, comandas, KDS, balança por Web Serial, modo offline e envio ao Flow. "Ter o nosso o quanto antes" depende da camada fiscal e de pagamento, não de reescrever o PDV.
2. **No RS, a nota e o pagamento andam juntos.** A NFC-e (modelo 65) é obrigatória, e desde 01/2024 cada pagamento eletrônico precisa sair vinculado à nota (`tpIntegra=1`, `cAut`). A SEFAZ-RS autua desde 01/2026, com multa de **R$8.497,92 por equipamento por mês**. [verificado]
3. **A parte fiscal se compra pronta.** A Focus NFe Retail custa R$62,90/mês por CNPJ (500 NFC-e), chamada por uma Edge Function. [verificado]
4. **O cartão é o gargalo técnico.** Cielo Smart e Mercado Pago Point proíbem WebView, então não dá para cobrar cartão direto do PWA no terminal. O Pix dinâmico funciona, porque o `endToEndId` vai no `cAut`. [verificado]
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
| Cartão integrado | Ponte Android nativa mínima (TWA ou Capacitor) que recebe a venda do PWA e chama o terminal por deep link (Cielo `lio://payment`) ou SDK (Mercado Pago), devolvendo autorização e credenciadora. Começar com uma adquirente. A alternativa é TEF em desktop (SiTef/PayGo) com PinPad. | verificado (proibição de WebView) · proposta (ponte) |
| Impressão | Trocar `window.print` por ESC/POS via WebUSB no Chrome desktop. Em Android e iOS, usar a impressora do Smart POS ou um agente local. | verificado (WebUSB Chrome 61+; no Windows exige WinUSB) |
| Balança | Já existe via Web Serial (Chrome 89+ desktop). O suporte no Android segue em aberto. | verificado |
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
| 0 · pré-requisito | Fontes do Flow PDV versionadas no repo (#9). |
| 1 · MVP vendável | NFC-e (Focus NFe via Edge Function) + Pix dinâmico integrado. Atende o RS para quem aceita Pix e dinheiro. Cartão numa maquininha não conectada só é legal fora do RS ou se a loja não aceitar cartão. Piloto com 1–2 restaurantes. |
| 2 · cartão + margem | Ponte Android com uma adquirente; impressão ESC/POS; envio ao Flow por venda (baixa de estoque, CMV e DRE do dia em tempo real). |
| 3 · canais | Open Delivery (Keeta, 99Food), depois homologação no iFood. |

**Próximos conectores (já existem 5) [proposta]**
1. Fim da trava de uma integração por restaurante.
2. Vendas por item em todas as integrações (#162).
3. Saipos e Consumer: layout de planilha reconhecido automaticamente ou o XML das NFC-e emitidas.
4. Open Delivery / iFood direto no Flow.

**Perguntas em aberto**
- Qual PDV as 58 organizações sem integração usam fora do Flow (o campo livre ficou vazio em todas): perguntar no onboarding ou na consultoria.
- Reclamações reais dos donos sobre os PDVs atuais: a pesquisa não trouxe nada verificado. A melhor fonte é entrevistar 5 clientes.
- Stone, PagBank, Getnet e Rede têm deep link sem WebView? Só Cielo e Mercado Pago foram verificados.
- Web Serial e Web Bluetooth no Android, para balança e impressora.
- Regras fiscais fora do RS não foram checadas.

**Refutado na checagem (não usar):**
- "NFC-e obrigatória em todos os estados exceto SC"
- "1,5 mi de estabelecimentos / 5 mi de empregos"
- "Anota AI não tem DRE nem integração iFood"
- "Omie PDV só integra iFood Mercado"
- "Web Serial no Android só via polyfill"

---

## Fontes principais

- Receita Estadual RS: [integração NFC-e × pagamento](https://estado.rs.gov.br/varejistas-devem-estar-atentos-a-obrigatoriedade-de-integracao-entre-nota-fiscal-e-meios-de-pagamento-eletronico) · [autuações (22/01/2026)](https://estado.rs.gov.br/receita-estadual-inicia-autuacoes-por-falta-de-integracao-entre-nfc-e-e-meios-de-pagamento-em-nova-etapa-de-fiscalizacao) · [FAQ Pix](https://atendimento.receita.rs.gov.br/15-como-deve-ser-feita-a-integracao-quando-o-pagamento-for-feito-com-pix)
- [Focus NFe preços](https://focusnfe.com.br/precos/) · [NFE.io NFC-e](https://nfe.io/precos/emissao-nfce)
- [Open Delivery (Abrasel)](https://github.com/Abrasel-Nacional/opendelivery) · [Keeta Open Delivery](https://api-docs.mykeeta.com/apis/opendelivery/orderspolling/pollingevents.md) · [iFood homologação Order](https://developer.ifood.com.br/en-US/docs/food/guides/modules/order/homologation)
- [Cielo Smart deep link](https://github.com/DeveloperCielo/LIO-SDK-Sample-Integracao-Local) · [Mercado Pago SmartApps restrições](https://www.mercadopago.com.br/developers/pt/docs/smartapps/restrictions) · [POS-SiTef Browser](https://docs.apis-fiserv.com/latam/docs/pos-sitef-browser)
- [WebUSB](https://developer.chrome.com/docs/capabilities/usb) · [Web Serial](https://developer.chrome.com/articles/serial)
- Preços: [Saipos](https://saipos.com/planos-e-precos) · [Consumer](https://loja.consumer.com.br/) · [Goomer](https://goomer.com.br/planos) · [Kyte](https://www.kyteapp.com/pt/precos) · [Grand Chef](https://www.grandchef.com.br/#prices) · [Bling](https://www.bling.com.br/planos-e-precos) · [Omie](https://www.omie.com.br/precos/) · [Yooga](https://www.yooga.com.br/planos) · [Sischef](https://www.sischef.com/planos) · [Cardápio Web (termos)](https://cardapioweb.com/termos-de-uso.pdf) · [Takeat](https://takeat.app) · [Suitable](https://www.suitable.com.br) · [Vuca](https://vucasolution.com.br) · [Meu ERP Online](https://meuerponline.com.br) · [InstaDelivery (Ticket)](https://www.ticket.com.br/?p=5300)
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
