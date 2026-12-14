// Teste local da leitura de certificado (não precisa de banco):  deno test -A supabase/functions/cofre/
// Gera certificados de teste na hora (titular fictício) e confere .pfx, PEM, DER, chave cifrada e chave trocada.
// Se houver openssl na máquina, também confere um .pfx gerado por ele (cifra AES/PBKDF2 do openssl 3).
import forge from 'npm:node-forge@1.3.1'
import { lerCertificado } from './certificado.ts'

const CN = 'RESTAURANTE TESTE LTDA:12345678000195'
const b64 = (bin: string) => forge.util.encode64(bin)
const pem64 = (pem: string) => b64(pem)
function igual(a: unknown, b: unknown, msg: string) { if (a !== b) throw new Error(`${msg}: esperado ${b}, veio ${a}`) }

function gerar() {
  const keys = forge.pki.rsa.generateKeyPair(1024)
  const cert = forge.pki.createCertificate()
  cert.publicKey = keys.publicKey
  cert.serialNumber = '01'
  cert.validity.notBefore = new Date(Date.now() - 864e5)
  cert.validity.notAfter = new Date(Date.now() + 200 * 864e5)
  cert.setSubject([{ name: 'commonName', value: CN }])
  cert.setIssuer([{ name: 'commonName', value: 'AC TESTE' }])
  cert.sign(keys.privateKey, forge.md.sha256.create())
  return { keys, cert }
}
const { keys, cert } = gerar()
const outro = gerar()
const certPem = forge.pki.certificateToPem(cert)
const keyPem = forge.pki.privateKeyToPem(keys.privateKey)
const keyCifrada = forge.pki.encryptRsaPrivateKey(keys.privateKey, 'senha123')
const pfx = forge.asn1.toDer(forge.pkcs12.toPkcs12Asn1(keys.privateKey, [cert], 'senha123', { algorithm: '3des' })).getBytes()

Deno.test('pfx com a senha certa', () => {
  const r = lerCertificado([{ nome: 'cert.pfx', base64: b64(pfx) }], 'senha123')
  igual(r.ok, true, 'ok'); igual(r.cnpj, '12345678000195', 'cnpj'); igual(r.titular, 'RESTAURANTE TESTE LTDA', 'titular'); igual(r.temChave, true, 'chave'); igual(r.vencido, false, 'vencido')
})
Deno.test('pfx com a senha errada', () => {
  const r = lerCertificado([{ nome: 'cert.p12', base64: b64(pfx) }], 'errada')
  igual(r.ok, false, 'ok')
})
Deno.test('crt + key sem senha', () => {
  const r = lerCertificado([{ nome: 'cert.crt', base64: pem64(certPem) }, { nome: 'chave.key', base64: pem64(keyPem) }], '')
  igual(r.ok, true, 'ok'); igual(r.temChave, true, 'chave'); igual(r.aviso, '', 'aviso')
})
Deno.test('pem com cert e chave cifrada juntos', () => {
  const r = lerCertificado([{ nome: 'tudo.pem', base64: pem64(certPem + keyCifrada) }], 'senha123')
  igual(r.ok, true, 'ok'); igual(r.temChave, true, 'chave')
})
Deno.test('chave cifrada sem senha pede a senha', () => {
  const r = lerCertificado([{ nome: 'cert.pem', base64: pem64(certPem) }, { nome: 'chave.key', base64: pem64(keyCifrada) }], '')
  igual(r.ok, false, 'ok')
})
Deno.test('só o certificado (DER .cer) avisa que falta a chave', () => {
  const der = forge.asn1.toDer(forge.pki.certificateToAsn1(cert)).getBytes()
  const r = lerCertificado([{ nome: 'cert.cer', base64: b64(der) }], '')
  igual(r.ok, true, 'ok'); igual(r.temChave, false, 'chave'); igual(!!r.aviso, true, 'aviso')
})
Deno.test('chave de outro certificado é recusada', () => {
  const r = lerCertificado([{ nome: 'cert.crt', base64: pem64(certPem) }, { nome: 'chave.key', base64: pem64(forge.pki.privateKeyToPem(outro.keys.privateKey)) }], '')
  igual(r.ok, false, 'ok')
})
Deno.test('arquivo que não é certificado', () => {
  const r = lerCertificado([{ nome: 'foto.crt', base64: b64('isto não é certificado') }], '')
  igual(r.ok, false, 'ok')
})
Deno.test('pfx gerado pelo openssl (se houver openssl)', async () => {
  let ok = true
  try { await new Deno.Command('openssl', { args: ['version'] }).output() } catch { ok = false }
  if (!ok) return
  const dir = await Deno.makeTempDir()
  await Deno.writeTextFile(`${dir}/c.pem`, certPem); await Deno.writeTextFile(`${dir}/k.pem`, keyPem)
  const r1 = await new Deno.Command('openssl', { args: ['pkcs12', '-export', '-in', `${dir}/c.pem`, '-inkey', `${dir}/k.pem`, '-out', `${dir}/c.pfx`, '-passout', 'pass:senha123'] }).output()
  if (!r1.success) throw new Error('openssl não gerou o pfx: ' + new TextDecoder().decode(r1.stderr))
  const bytes = await Deno.readFile(`${dir}/c.pfx`)
  await Deno.remove(dir, { recursive: true })
  const r = lerCertificado([{ nome: 'c.pfx', base64: forge.util.encode64(String.fromCharCode(...bytes)) }], 'senha123')
  igual(r.ok, true, 'ok (' + (r.erro || '') + ')'); igual(r.cnpj, '12345678000195', 'cnpj')
})
