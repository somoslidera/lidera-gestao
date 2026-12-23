// Nomes dos secrets no cofre (separado para poder testar: nomes_test.ts).
// Regra: o nome de um secret NUNCA sai do nome do arquivo que o cliente anexou (o cliente já pôs senha no nome do
// arquivo). Para certificado, o nome vem dos dados lidos do próprio certificado: CERT_A1_<SLUG_DA_ORG>_<CNPJ8>_...
import { EXT_PFX, EXT_CERT, EXT_KEY } from './certificado.ts'

export const slug = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toUpperCase().replace(/[^A-Z0-9]+/g, '_').replace(/^_+|_+$/g, '').slice(0, 40) || 'CAMPO'

// só a extensão sobrevive (letras e números, até 6): é o que a tela do admin pode mostrar de um anexo secreto
export const extSegura = (nome: string) => ((String(nome || '').match(/\.([A-Za-z0-9]{1,6})$/) || [])[1] || '').toLowerCase()
export const nomeMascarado = (nome: string) => 'arquivo-secreto' + (extSegura(nome) ? '.' + extSegura(nome) : '')

export type Item = { nome: string; valor: string }
export type AnexoSecreto = { nome: string; b64: string }
export type CampoSecreto = { rotulo: string; valor: string }

// Certificado A1: CERT_A1_<ORG>_<CNPJ8>_PFX_B64 e CERT_A1_<ORG>_<CNPJ8>_SENHA. Devolve erro (texto) se faltar dado.
export function nomesCertificado(orgNome: string, cnpj: string, campos: CampoSecreto[], anexos: AnexoSecreto[]): { itens: Item[] } | { erro: string } {
  const cnpj8 = String(cnpj || '').replace(/\D/g, '').slice(0, 8)
  if (cnpj8.length !== 8) return { erro: 'O certificado não trouxe o CNPJ; sem ele o nome no cofre não pode ser montado.' }
  const org = slug(orgNome || '')
  if (!orgNome || org === 'CAMPO') return { erro: 'O restaurante do envio não tem nome; sem ele o nome no cofre não pode ser montado.' }
  const base = `CERT_A1_${org}_${cnpj8}`
  const itens: Item[] = []
  for (const c of campos) itens.push({ nome: `${base}_${/senha/i.test(c.rotulo) ? 'SENHA' : slug(c.rotulo)}`, valor: c.valor })
  for (const a of anexos) {
    const papel = EXT_PFX.test(a.nome) ? 'PFX' : /\.key$/i.test(a.nome) ? 'KEY' : EXT_CERT.test(a.nome) ? 'CERT' : EXT_KEY.test(a.nome) ? 'KEY' : 'ARQ'
    itens.push({ nome: `${base}_${papel}_B64`, valor: a.b64 })
  }
  const vistos = new Set<string>()
  for (const i of itens) {
    if (vistos.has(i.nome)) return { erro: `Dois itens do envio cairiam no mesmo nome (${i.nome}). Mande um arquivo de cada tipo por envio.` }
    vistos.add(i.nome)
  }
  return { itens }
}

// Outros tipos (API, banco…): o prefixo vem do admin; arquivo secreto vira _ARQ<n>_<EXT>_B64, nunca o nome do arquivo.
export function nomesGenericos(prefixo: string, camposNaoSecretos: CampoSecreto[], camposSecretos: CampoSecreto[], anexos: AnexoSecreto[]): Item[] {
  const itens: Item[] = []
  for (const c of [...camposNaoSecretos, ...camposSecretos]) itens.push({ nome: `${prefixo}_${slug(c.rotulo)}`, valor: c.valor })
  anexos.forEach((a, i) => { const e = extSegura(a.nome).toUpperCase(); itens.push({ nome: `${prefixo}_ARQ${i + 1}${e ? '_' + e : ''}_B64`, valor: a.b64 }) })
  return itens
}
