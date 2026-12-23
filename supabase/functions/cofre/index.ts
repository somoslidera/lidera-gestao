// cofre: o cliente manda à Lidera chave de API, acesso a banco de dados ou certificado digital por um link,
// em vez de mandar pelo WhatsApp. SQL em supabase/cofre-setup.sql. Deploy com --no-verify-jwt (a página
// pública não tem login; as ações de admin conferem o JWT e o papel aqui dentro).
//
// Ações (POST {acao, ...}):
//   públicas, com o token do link:  link_info · cert_conferir · enviar
//   só admin (JWT, perfis.papel = 'admin'):  link_criar · link_revogar · listar · conferir · anexo_ver · infisical · concluir
//   (infisical: o nome do secret nunca sai do nome do arquivo; confere se já existe e devolve 409 ja_existe, só grava por cima com sobrescrever:true)
//   (conferir: só contagens, para reler o estado depois de uma ação; nunca valor)
//
// Regra do repo: NENHUMA ação devolve segredo para a tela. O admin vê o resumo (o que não é secreto) e manda os
// valores, do servidor, para o Infisical. anexo_ver só abre anexo marcado como documentação (secreto=false).
//
// Secrets da função (Deno.env): COFRE_CHAVE (32 bytes em base64), opcionais COFRE_SITE, COFRE_AVISO_URL,
// COFRE_INFISICAL_{CLIENT_ID,CLIENT_SECRET,PROJECT_ID,ENV,PATH}, COFRE_INFISICAL_URL.
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'
import { lerCertificado, EXT_PFX, EXT_CERT, EXT_KEY, type Arq } from './certificado.ts'
import { slug, nomeMascarado, nomesCertificado, nomesGenericos, type Item } from './nomes.ts'

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, content-type, apikey, x-client-info',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}
const json = (b: unknown, status = 200) =>
  new Response(JSON.stringify(b), { status, headers: { ...cors, 'Content-Type': 'application/json' } })
const erro = (msg: string, status = 400) => json({ ok: false, erro: msg }, status)

const TIPOS = ['api', 'banco', 'certificado', 'outro']
const MAX_CAMPOS = 20, MAX_VALOR = 8000, MAX_ANEXOS = 6, MAX_ARQ = 5 * 1024 * 1024, MAX_TOTAL = 12 * 1024 * 1024
const BUCKET = 'cofre'

// ---------- utilidades ----------
const b64e = (u: Uint8Array) => { let s = ''; for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode(...u.subarray(i, i + 0x8000)); return btoa(s) }
const b64d = (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0))
const b64url = (u: Uint8Array) => b64e(u).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
async function sha256(t: string) {
  const h = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(t)))
  return Array.from(h, (b) => b.toString(16).padStart(2, '0')).join('')
}
let _chave: CryptoKey | null = null
async function chave() {
  if (_chave) return _chave
  const raw = Deno.env.get('COFRE_CHAVE')
  if (!raw) throw new Error('COFRE_CHAVE não configurada')
  const bytes = b64d(raw)
  if (bytes.length !== 32) throw new Error('COFRE_CHAVE precisa ter 32 bytes')
  _chave = await crypto.subtle.importKey('raw', bytes, 'AES-GCM', false, ['encrypt', 'decrypt'])
  return _chave
}
async function cifrar(entrada: Uint8Array) {
  const dados = new Uint8Array(entrada)   // cópia com ArrayBuffer próprio (exigência de tipo do WebCrypto)
  const iv = crypto.getRandomValues(new Uint8Array(12))
  const ct = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await chave(), dados))
  const out = new Uint8Array(12 + ct.length); out.set(iv); out.set(ct, 12); return out
}
async function decifrar(dados: Uint8Array) {
  return new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: new Uint8Array(dados.subarray(0, 12)) }, await chave(), new Uint8Array(dados.subarray(12))))
}
const txt = (v: unknown, max = 200) => String(v ?? '').trim().slice(0, max)

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors })
  if (req.method !== 'POST') return erro('use POST', 405)
  const url = Deno.env.get('SUPABASE_URL')!
  const service = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
  const anon = Deno.env.get('SUPABASE_ANON_KEY')!
  const db = createClient(url, service)
  let b: any
  try { b = await req.json() } catch { return erro('corpo inválido') }
  const acao = String(b?.acao || '')

  try {
    // ---------- ações públicas (token do link) ----------
    if (['link_info', 'cert_conferir', 'enviar'].includes(acao)) {
      const token = txt(b.token, 100)
      if (token.length < 30) return erro('Link inválido.', 404)
      const { data: link } = await db.from('cofre_links').select('id, org_id, rotulo, expira_em, revogado, usos, max_usos').eq('token_hash', await sha256(token)).maybeSingle()
      if (!link || link.revogado || Date.parse(link.expira_em) < Date.now()) return erro('Este link venceu ou foi cancelado. Peça um novo à Lidera.', 404)
      if (link.usos >= link.max_usos) return erro('Este link já recebeu o número máximo de envios. Peça um novo à Lidera.', 429)

      if (acao === 'link_info') {
        const { data: org } = await db.from('organizacoes').select('nome').eq('id', link.org_id).maybeSingle()
        return json({ ok: true, restaurante: org?.nome || '', rotulo: link.rotulo, expira_em: link.expira_em })
      }

      if (acao === 'cert_conferir') {
        const arqs: Arq[] = (Array.isArray(b.arquivos) ? b.arquivos : []).slice(0, 4)
          .map((a: any) => ({ nome: txt(a.nome, 120), base64: String(a.base64 || '') })).filter((a: Arq) => a.base64)
        if (arqs.some((a) => a.base64.length > MAX_ARQ * 1.4)) return erro('O arquivo passa de 5 MB.')
        const r = lerCertificado(arqs, String(b.senha || ''))
        return json(r, r.ok ? 200 : 400)
      }

      // enviar
      const tipo = TIPOS.includes(b.tipo) ? b.tipo : 'outro'
      const sistema = txt(b.sistema, 80)
      const camposIn = Array.isArray(b.campos) ? b.campos.slice(0, MAX_CAMPOS) : []
      const campos = camposIn.map((c: any) => ({ rotulo: txt(c.rotulo, 60), valor: String(c.valor ?? '').slice(0, MAX_VALOR), secreto: !!c.secreto }))
        .filter((c: any) => c.rotulo && c.valor.trim())
      const obs = String(b.obs ?? '').slice(0, 4000)
      const anexosIn = Array.isArray(b.anexos) ? b.anexos.slice(0, MAX_ANEXOS) : []
      if (!campos.length && !anexosIn.length) return erro('Preencha pelo menos um campo ou anexe um arquivo.')

      const arquivos: { nome: string; mime: string; secreto: boolean; bytes: Uint8Array }[] = []
      let total = 0
      for (const a of anexosIn) {
        const bytes = b64d(String(a.base64 || ''))
        if (!bytes.length) continue
        if (bytes.length > MAX_ARQ) return erro(`O arquivo "${txt(a.nome, 60)}" passa de 5 MB.`)
        total += bytes.length
        if (total > MAX_TOTAL) return erro('Os anexos passam de 12 MB juntos.')
        const nome = txt(a.nome, 120) || 'arquivo'
        // certificado, chave e afins são sempre secretos, mesmo que a página diga o contrário
        const secreto = !!a.secreto || /\.(pfx|p12|key|pem|crt|cer|der|jks|keystore)$/i.test(nome)
        arquivos.push({ nome, mime: txt(a.mime, 80) || 'application/octet-stream', secreto, bytes })
      }

      const resumo: any = { tipo, sistema, campos: campos.map((c: any) => c.secreto ? { rotulo: c.rotulo, secreto: true, tamanho: c.valor.length } : { rotulo: c.rotulo, secreto: false, valor: c.valor }) }
      if (tipo === 'certificado') {
        const arqsCert = arquivos.filter((a) => EXT_PFX.test(a.nome) || EXT_CERT.test(a.nome) || EXT_KEY.test(a.nome))
        if (!arqsCert.length) return erro('Anexe o certificado (.pfx, .p12, .pem, .crt ou .cer).')
        const senha = campos.find((c: any) => /senha/i.test(c.rotulo))?.valor || ''
        const r = lerCertificado(arqsCert.map((a) => ({ nome: a.nome, base64: b64e(a.bytes) })), senha)
        if (!r.ok) return erro(r.erro!)
        resumo.certificado = { titular: r.titular, cnpj: r.cnpj, validade: r.validade, vencido: r.vencido, temChave: r.temChave }
      }

      const envioId = crypto.randomUUID()
      const segredo = { campos: campos.filter((c: any) => c.secreto).map((c: any) => ({ rotulo: c.rotulo, valor: c.valor })), obs }
      const cifrado = b64e(await cifrar(new TextEncoder().encode(JSON.stringify(segredo))))
      const anexos = []
      for (let i = 0; i < arquivos.length; i++) {
        const a = arquivos[i]
        const path = `${link.org_id}/${envioId}/${i}`
        const up = await db.storage.from(BUCKET).upload(path, await cifrar(a.bytes), { contentType: 'application/octet-stream', upsert: false })
        if (up.error) {
          await db.storage.from(BUCKET).remove(anexos.map((x: any) => x.path))
          return erro('Não conseguimos guardar o arquivo. Tente de novo.', 500)
        }
        // o nome do arquivo secreto não é gravado (o cliente pode ter posto a senha nele): fica só a extensão
        anexos.push({ nome: a.secreto ? nomeMascarado(a.nome) : a.nome, mime: a.mime, tamanho: a.bytes.length, secreto: a.secreto, path })
      }
      const ins = await db.from('cofre_envios').insert({ id: envioId, org_id: link.org_id, link_id: link.id, tipo, sistema, resumo, cifrado, anexos })
      if (ins.error) {
        await db.storage.from(BUCKET).remove(anexos.map((x) => x.path))
        return erro('Não conseguimos guardar o envio. Tente de novo.', 500)
      }
      await db.from('cofre_links').update({ usos: link.usos + 1, ultimo_envio: new Date().toISOString() }).eq('id', link.id)
      const aviso = Deno.env.get('COFRE_AVISO_URL')
      if (aviso) {
        // aviso sem segredo: só que chegou um envio, de qual restaurante e de que tipo
        const { data: org } = await db.from('organizacoes').select('nome').eq('id', link.org_id).maybeSingle()
        fetch(aviso, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ evento: 'cofre_envio', restaurante: org?.nome || '', tipo, sistema }) }).catch(() => {})
      }
      return json({ ok: true, certificado: resumo.certificado || null })
    }

    // ---------- ações de admin ----------
    const jwt = (req.headers.get('Authorization') || '').replace('Bearer ', '')
    const { data: ud } = await createClient(url, anon, { global: { headers: { Authorization: `Bearer ${jwt}` } } }).auth.getUser()
    const uid = ud?.user?.id
    if (!uid) return erro('Entre no Flow com a conta da Lidera.', 401)
    const { data: perfil } = await db.from('perfis').select('papel').eq('id', uid).maybeSingle()
    if (perfil?.papel !== 'admin') return erro('Somente admin da Lidera.', 403)

    if (acao === 'link_criar') {
      const orgId = txt(b.orgId, 40)
      const { data: org } = await db.from('organizacoes').select('id, nome').eq('id', orgId).maybeSingle()
      if (!org) return erro('Restaurante não encontrado.')
      const dias = Math.min(30, Math.max(1, parseInt(b.dias) || 7))
      const token = b64url(crypto.getRandomValues(new Uint8Array(32)))
      const expira = new Date(Date.now() + dias * 86400000).toISOString()
      const r = await db.from('cofre_links').insert({ org_id: org.id, token_hash: await sha256(token), rotulo: txt(b.rotulo, 80), criado_por: uid, expira_em: expira }).select('id').single()
      if (r.error) return erro('Não conseguimos criar o link.', 500)
      const site = Deno.env.get('COFRE_SITE') || 'https://flow.somoslidera.com.br/enviar/'
      // o token vai no fragmento (#): não aparece em log de servidor nem em Referer
      return json({ ok: true, id: r.data.id, url: `${site}#t=${token}`, expira_em: expira, restaurante: org.nome })
    }

    if (acao === 'link_revogar') {
      await db.from('cofre_links').update({ revogado: true }).eq('id', txt(b.id, 40))
      return json({ ok: true })
    }

    // destino configurado = "Mandar para o cofre" funciona; sem ele, o que chega fica guardado (cifrado) no Flow
    const destinoOk = () => !!(Deno.env.get('COFRE_INFISICAL_CLIENT_ID') && Deno.env.get('COFRE_INFISICAL_CLIENT_SECRET') && Deno.env.get('COFRE_INFISICAL_PROJECT_ID'))

    if (acao === 'conferir') {
      const agora = new Date().toISOString()
      const conta = async (q: any) => { const r = await q; return r.error ? null : (r.count ?? 0) }
      const [comConteudo, recebidos, noCofre, concluidos, linksAtivos] = await Promise.all([
        conta(db.from('cofre_envios').select('id', { count: 'exact', head: true }).not('cifrado', 'is', null)),
        conta(db.from('cofre_envios').select('id', { count: 'exact', head: true }).eq('status', 'recebido')),
        conta(db.from('cofre_envios').select('id', { count: 'exact', head: true }).eq('status', 'no_cofre')),
        conta(db.from('cofre_envios').select('id', { count: 'exact', head: true }).eq('status', 'concluido')),
        conta(db.from('cofre_links').select('id', { count: 'exact', head: true }).eq('revogado', false).gt('expira_em', agora)),
      ])
      // arquivos no bucket: <org>/<envio>/<n>; o volume é pequeno, então lista as duas camadas de pasta
      let arquivos = 0
      const orgs = await db.storage.from(BUCKET).list('', { limit: 1000 })
      for (const o of orgs.data || []) {
        const envs = await db.storage.from(BUCKET).list(o.name, { limit: 1000 })
        for (const e of envs.data || []) arquivos += ((await db.storage.from(BUCKET).list(`${o.name}/${e.name}`, { limit: 1000 })).data || []).length
      }
      return json({ ok: true, destino: destinoOk(), envios_com_conteudo: comConteudo, recebidos, no_cofre: noCofre, concluidos, links_ativos: linksAtivos, arquivos_no_bucket: arquivos })
    }

    if (acao === 'listar') {
      const desde = new Date(Date.now() - 60 * 86400000).toISOString()
      const [links, envios] = await Promise.all([
        db.from('cofre_links').select('id, org_id, rotulo, criado_em, expira_em, revogado, usos, ultimo_envio').gte('criado_em', desde).order('criado_em', { ascending: false }).limit(200),
        db.from('cofre_envios').select('id, org_id, tipo, sistema, resumo, anexos, status, criado_em, infisical_em, infisical_nomes, concluido_em').order('criado_em', { ascending: false }).limit(200),
      ])
      const ids = [...new Set([...(links.data || []), ...(envios.data || [])].map((x: any) => x.org_id))]
      const { data: orgs } = ids.length ? await db.from('organizacoes').select('id, nome').in('id', ids) : { data: [] }
      const nome: Record<string, string> = Object.fromEntries((orgs || []).map((o: any) => [o.id, o.nome]))
      return json({
        ok: true,
        destino: destinoOk(),
        links: (links.data || []).map((l: any) => ({ ...l, restaurante: nome[l.org_id] || '' })),
        // anexos sem o caminho do arquivo
        envios: (envios.data || []).map((e: any) => ({ ...e, restaurante: nome[e.org_id] || '', anexos: (e.anexos || []).map((a: any) => ({ nome: a.secreto ? nomeMascarado(a.nome) : a.nome, mime: a.mime, tamanho: a.tamanho, secreto: a.secreto })) })),
      })
    }

    const envioId = txt(b.id, 40)
    const { data: env } = await db.from('cofre_envios').select('*').eq('id', envioId).maybeSingle()
    if (!env) return erro('Envio não encontrado.', 404)

    if (acao === 'anexo_ver') {
      const a = (env.anexos || [])[parseInt(b.idx)]
      if (!a) return erro('Anexo não encontrado.', 404)
      if (a.secreto) return erro('Arquivo secreto: ele só vai para o cofre, não abre na tela.', 403)
      const dl = await db.storage.from(BUCKET).download(a.path)
      if (dl.error || !dl.data) return erro('Arquivo indisponível.', 404)
      const bytes = await decifrar(new Uint8Array(await dl.data.arrayBuffer()))
      return json({ ok: true, nome: a.nome, mime: a.mime, base64: b64e(bytes) })
    }

    if (acao === 'infisical') {
      if (!env.cifrado) return erro('Este envio já foi concluído.')
      const cfg = {
        base: Deno.env.get('COFRE_INFISICAL_URL') || 'https://app.infisical.com',
        id: Deno.env.get('COFRE_INFISICAL_CLIENT_ID'), segredo: Deno.env.get('COFRE_INFISICAL_CLIENT_SECRET'),
        projeto: Deno.env.get('COFRE_INFISICAL_PROJECT_ID'), env: Deno.env.get('COFRE_INFISICAL_ENV') || 'prod',
        path: Deno.env.get('COFRE_INFISICAL_PATH') || '/',
      }
      if (!cfg.id || !cfg.segredo || !cfg.projeto) return erro('O cofre (Infisical) não está configurado na função.', 500)
      const seg = JSON.parse(new TextDecoder().decode(await decifrar(b64d(env.cifrado))))
      const naoSecretos = (env.resumo?.campos || []).filter((c: any) => !c.secreto).map((c: any) => ({ rotulo: c.rotulo, valor: c.valor }))
      const anexosSec: { nome: string; b64: string }[] = []
      for (const a of (env.anexos || [])) {
        if (!a.secreto) continue
        const dl = await db.storage.from(BUCKET).download(a.path)
        if (dl.error || !dl.data) return erro('Um dos arquivos secretos está indisponível.', 500)
        anexosSec.push({ nome: a.nome, b64: b64e(await decifrar(new Uint8Array(await dl.data.arrayBuffer()))) })
      }
      // O nome do secret NUNCA sai do nome do arquivo anexado. Certificado: CERT_A1_<ORG>_<CNPJ8>_… (dados do próprio
      // certificado); o prefixo digitado na tela só vale para os outros tipos.
      let itens: Item[]
      if (env.tipo === 'certificado') {
        const { data: org } = await db.from('organizacoes').select('nome').eq('id', env.org_id).maybeSingle()
        const n = nomesCertificado(org?.nome || '', env.resumo?.certificado?.cnpj || '', [...naoSecretos, ...(seg.campos || [])], anexosSec)
        if ('erro' in n) return erro(n.erro)
        itens = n.itens
      } else {
        itens = nomesGenericos(slug(txt(b.prefixo, 40) || env.sistema || env.tipo), naoSecretos, seg.campos || [], anexosSec)
      }
      const login = await fetch(`${cfg.base}/api/v1/auth/universal-auth/login`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ clientId: cfg.id, clientSecret: cfg.segredo }) })
      const tok = (await login.json().catch(() => ({})))?.accessToken
      if (!tok) return erro('O cofre (Infisical) recusou o acesso da função.', 502)
      const h = { Authorization: `Bearer ${tok}`, 'Content-Type': 'application/json' }
      const urlSecret = (nome: string) => `${cfg.base}/api/v3/secrets/raw/${encodeURIComponent(nome)}`
      // Antes de gravar qualquer coisa: o nome já existe no cofre? Sobrescrever apaga o par de outro envio (ou de outro
      // restaurante). Nome que este próprio envio gravou antes ("Mandar de novo") pode ser regravado; o resto só com
      // confirmação explícita (sobrescrever: true), e a tela mostra os nomes antes.
      const meus = new Set<string>(env.infisical_nomes?.nomes || [])
      const existem: string[] = [], achados = new Set<string>()
      for (const it of itens) {
        const q = new URLSearchParams({ workspaceId: cfg.projeto!, environment: cfg.env, secretPath: cfg.path, type: 'shared' })
        const r = await fetch(`${urlSecret(it.nome)}?${q}`, { headers: h })
        if (r.status === 404) continue
        if (!r.ok) return erro(`Não conseguimos conferir se ${it.nome} já existe no cofre (${r.status}). Nada foi gravado.`, 502)
        achados.add(it.nome)
        if (!meus.has(it.nome)) existem.push(it.nome)
      }
      if (existem.length && b.sobrescrever !== true)
        return json({ ok: false, codigo: 'ja_existe', existem, erro: `Estes nomes já existem no cofre e seriam sobrescritos: ${existem.join(', ')}. Nada foi gravado.` }, 409)
      const gravados: string[] = []
      for (const it of itens) {
        const corpo = { workspaceId: cfg.projeto, environment: cfg.env, secretPath: cfg.path, secretValue: it.valor, type: 'shared' }
        const ja = achados.has(it.nome)
        const r = await fetch(urlSecret(it.nome), { method: ja ? 'PATCH' : 'POST', headers: h, body: JSON.stringify(corpo) })
        if (!r.ok) return erro(`O cofre recusou ${it.nome} (${r.status}). Gravados antes dele: ${gravados.join(', ') || 'nenhum'}.`, 502)
        gravados.push(it.nome)
      }
      await db.from('cofre_envios').update({ status: 'no_cofre', infisical_em: new Date().toISOString(), infisical_por: uid, infisical_nomes: { path: cfg.path, env: cfg.env, nomes: gravados } }).eq('id', env.id)
      return json({ ok: true, path: cfg.path, nomes: gravados })
    }

    if (acao === 'concluir') {
      const paths = (env.anexos || []).map((a: any) => a.path).filter(Boolean)
      if (paths.length) await db.storage.from(BUCKET).remove(paths)
      await db.from('cofre_envios').update({ status: 'concluido', cifrado: null, anexos: (env.anexos || []).map((a: any) => ({ nome: a.secreto ? nomeMascarado(a.nome) : a.nome, mime: a.mime, tamanho: a.tamanho, secreto: a.secreto })), concluido_em: new Date().toISOString(), concluido_por: uid }).eq('id', env.id)
      return json({ ok: true })
    }

    return erro('ação desconhecida')
  } catch (e) {
    console.error('cofre', acao, String(e))   // sem corpo da requisição no log
    return erro('Falha no servidor. Tente de novo.', 500)
  }
})
