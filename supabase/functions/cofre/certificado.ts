// Leitura de certificado A1 para a função cofre (separado para poder testar: certificado_test.ts).
import forge from 'npm:node-forge@1.3.1'

// Certificado A1. Aceita o .pfx/.p12 (com a senha) ou o certificado em PEM/DER (.pem .crt .cer .der) com a chave
// privada em PEM (.key ou dentro do .pem; cifrada ou não). Devolve só o que é público: titular, CNPJ, validade e
// se há chave privada que combina com o certificado.
export const EXT_PFX = /\.(pfx|p12)$/i, EXT_CERT = /\.(pem|crt|cer|der)$/i, EXT_KEY = /\.(key|pem)$/i
export type Arq = { nome: string; base64: string }
export type CertRes = { ok: boolean; erro?: string; titular?: string; cnpj?: string; validade?: string; vencido?: boolean; temChave?: boolean; aviso?: string }

function infoCert(cert: any) {
  const cn = String((cert.subject.getField('CN') || {}).value || '')
  const cnpj = (cn.match(/(\d{14})\s*$/) || [])[1] || ''
  const validade = cert.validity.notAfter.toISOString()
  return { titular: cn.replace(/:\d{11,14}\s*$/, ''), cnpj, validade, vencido: Date.parse(validade) < Date.now() }
}
const ehTitular = (c: any) => !(c.getExtension('basicConstraints') || {}).cA

function lerPfx(b64: string, senha: string): CertRes {
  let p12
  try {
    p12 = forge.pkcs12.pkcs12FromAsn1(forge.asn1.fromDer(forge.util.decode64(b64)), senha)
  } catch (_e) {
    return { ok: false, erro: 'Não conseguimos abrir o certificado. Confira a senha e se o arquivo é o .pfx (ou .p12).' }
  }
  const certs = (p12.getBags({ bagType: forge.pki.oids.certBag })[forge.pki.oids.certBag] || []).map((b: any) => b.cert).filter(Boolean)
  const temChave = ((p12.getBags({ bagType: forge.pki.oids.pkcs8ShroudedKeyBag })[forge.pki.oids.pkcs8ShroudedKeyBag] || []).length +
    (p12.getBags({ bagType: forge.pki.oids.keyBag })[forge.pki.oids.keyBag] || []).length) > 0
  if (!certs.length) return { ok: false, erro: 'O arquivo não tem certificado dentro.' }
  if (!temChave) return { ok: false, erro: 'O arquivo não tem a chave privada. Exporte o certificado A1 completo (.pfx).' }
  return { ok: true, temChave: true, ...infoCert(certs.find(ehTitular) || certs[0]) }
}

export function lerCertificado(arqs: Arq[], senha: string): CertRes {
  const pfx = arqs.find((a) => EXT_PFX.test(a.nome))
  if (pfx) return lerPfx(pfx.base64, senha)
  // PEM/DER: acha o certificado do titular e a chave
  const certs: any[] = []
  let chave: any = null, chaveCifradaSemSenha = false, chaveInvalida = false
  for (const a of arqs) {
    const bin = forge.util.decode64(a.base64)
    const texto = /-----BEGIN /.test(bin) ? bin : ''
    if (texto) {
      for (const m of texto.match(/-----BEGIN CERTIFICATE-----[\s\S]+?-----END CERTIFICATE-----/g) || []) {
        try { certs.push(forge.pki.certificateFromPem(m)) } catch (_e) { /* ignora bloco ruim */ }
      }
      const k = texto.match(/-----BEGIN (?:RSA |ENCRYPTED )?PRIVATE KEY-----[\s\S]+?-----END (?:RSA |ENCRYPTED )?PRIVATE KEY-----/)
      if (k) {
        const cifrada = /ENCRYPTED PRIVATE KEY|Proc-Type: 4,ENCRYPTED/.test(k[0])
        try {
          chave = cifrada ? forge.pki.decryptRsaPrivateKey(k[0], senha) : forge.pki.privateKeyFromPem(k[0])
          if (!chave) { if (senha) chaveInvalida = true; else chaveCifradaSemSenha = true }
        } catch (_e) { chaveInvalida = true }
      }
    } else if (EXT_CERT.test(a.nome)) {
      try { certs.push(forge.pki.certificateFromAsn1(forge.asn1.fromDer(bin))) } catch (_e) { /* não é DER */ }
    }
  }
  if (!certs.length) return { ok: false, erro: 'Não achamos o certificado. Envie o .pfx (ou .p12), ou o certificado em .pem, .crt ou .cer.' }
  const cert = certs.find(ehTitular) || certs[0]
  if (chaveCifradaSemSenha) return { ok: false, erro: 'A chave privada está protegida por senha. Digite a senha.' }
  if (chaveInvalida) return { ok: false, erro: 'Não conseguimos abrir a chave privada. Confira a senha.' }
  if (chave && !(chave.n && cert.publicKey.n && chave.n.equals(cert.publicKey.n)))
    return { ok: false, erro: 'A chave privada não é deste certificado. Confira se os arquivos são do mesmo certificado.' }
  return { ok: true, temChave: !!chave, ...infoCert(cert),
    aviso: chave ? '' : 'Veio só o certificado, sem a chave privada. Para a NF-e é preciso a chave (o .pfx, ou o .key junto).' }
}
