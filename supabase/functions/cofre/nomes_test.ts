// Teste local dos nomes do cofre:  deno test -A supabase/functions/cofre/   (sem banco; nomes e CNPJ fictícios)
import { nomesCertificado, nomesGenericos, nomeMascarado, extSegura, slug } from './nomes.ts'

function igual(a: unknown, b: unknown, msg: string) { if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error(`${msg}: esperado ${JSON.stringify(b)}, veio ${JSON.stringify(a)}`) }

Deno.test('certificado: nome vem da org e do CNPJ, nunca do arquivo', () => {
  const r: any = nomesCertificado('Restaurante Demo Ltda', '12.345.678/0001-95', [{ rotulo: 'Senha do certificado', valor: 'x' }],
    [{ nome: 'cert-SENHA-hunter2.pfx', b64: 'QQ==' }])
  igual(r.itens.map((i: any) => i.nome), ['CERT_A1_RESTAURANTE_DEMO_LTDA_12345678_SENHA', 'CERT_A1_RESTAURANTE_DEMO_LTDA_12345678_PFX_B64'], 'nomes')
  if (r.itens.some((i: any) => /HUNTER2/i.test(i.nome))) throw new Error('nome do arquivo vazou para o secret')
})
Deno.test('certificado: PEM + KEY viram CERT_B64 e KEY_B64', () => {
  const r: any = nomesCertificado('Demo', '12345678000195', [], [{ nome: 'a.crt', b64: '1' }, { nome: 'b.key', b64: '2' }])
  igual(r.itens.map((i: any) => i.nome), ['CERT_A1_DEMO_12345678_CERT_B64', 'CERT_A1_DEMO_12345678_KEY_B64'], 'nomes')
})
Deno.test('certificado: sem CNPJ ou dois pfx → erro', () => {
  if (!('erro' in nomesCertificado('Demo', '', [], []))) throw new Error('aceitou sem CNPJ')
  if (!('erro' in nomesCertificado('Demo', '12345678000195', [], [{ nome: 'a.pfx', b64: '1' }, { nome: 'b.p12', b64: '2' }]))) throw new Error('aceitou dois pfx')
})
Deno.test('genérico: arquivo secreto não usa o nome do arquivo', () => {
  const r = nomesGenericos('SISTEMA_DEMO', [{ rotulo: 'Sistema', valor: 'a' }], [{ rotulo: 'Chave', valor: 'b' }], [{ nome: 'senha-123.key', b64: 'c' }])
  igual(r.map((i) => i.nome), ['SISTEMA_DEMO_SISTEMA', 'SISTEMA_DEMO_CHAVE', 'SISTEMA_DEMO_ARQ1_KEY_B64'], 'nomes')
})
Deno.test('máscara guarda só a extensão', () => {
  igual(nomeMascarado('cert senha=abc123.PFX'), 'arquivo-secreto.pfx', 'pfx')
  igual(nomeMascarado('semextensao'), 'arquivo-secreto', 'sem ext')
  igual(extSegura('x.p12'), 'p12', 'ext')
  igual(slug('Café São João'), 'CAFE_SAO_JOAO', 'slug')
})
