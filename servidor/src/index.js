// Porta de entrada: login com o Google e conferência do acesso. Os dados ficam em conta.js, um banco por produtor.
import { agora, Conta, lerJson, resumo, UUID } from "./conta.js"
import { emJson, Erro, json } from "./http.js"
import { credenciais, entrarPorEmail, pedirMensagem } from "./email.js"

import { auditar, conferirAutenticador } from "./seguranca.js"
import { conferirVendas, notificacao, termos } from "./cobranca.js"

export { Conta }

const VALIDADE = 3600
const BASE64 = { alphabet: "base64url", omitPadding: true }
const CABECALHO = new TextEncoder().encode('{"alg":"HS256","typ":"JWT"}').toBase64(BASE64)
const BISCOITO = "__Host-milhogestor"

// Assinatura --------------------------------------------------------------------

const chave = (env) => {
  if (!(env.SEGREDO?.length >= 32)) throw new Error("Falta o SEGREDO")
  return crypto.subtle.importKey("raw", new TextEncoder().encode(env.SEGREDO), { name: "HMAC", hash: "SHA-256" }, false, ["sign", "verify"])
}

const ipDoPedido = (req) => req.headers.get("cf-connecting-ip") ?? "desconhecido"

async function limitar(binding, tipo, chave) {
  const { success } = await binding.limit({ key: `${tipo}:${chave}` })
  // O cliente de autenticação descarta a sessão se a renovação falhar com 4xx.
  if (!success) throw new Erro(tipo === "renovar" ? 503 : 429, "over_request_rate_limit", "Muitos pedidos seguidos")
}

/** O tipo entra na assinatura, para um código de renovação nunca servir no lugar de outro. Com o CABECALHO, o resultado é um JWT. */
async function selar(env, tipo, dados) {
  const corpo = new TextEncoder().encode(JSON.stringify(dados)).toBase64(BASE64)
  const firma = await crypto.subtle.sign("HMAC", await chave(env), new TextEncoder().encode(`${tipo}.${corpo}`))
  return `${corpo}.${new Uint8Array(firma).toBase64(BASE64)}`
}

/** Devolve os dados, ou null se o selo não for deste servidor. */
async function abrir(env, tipo, selo) {
  const [corpo, firma, sobra] = String(selo ?? "").split(".")
  const k = await chave(env)
  let assinatura
  try {
    assinatura = Uint8Array.fromBase64(firma ?? "", { alphabet: "base64url" })
  } catch {
    return null
  }
  if (sobra !== undefined || !(await crypto.subtle.verify("HMAC", k, assinatura, new TextEncoder().encode(`${tipo}.${corpo}`)))) return null
  return lerParte(corpo)
}

const lerParte = (corpo) => JSON.parse(new TextDecoder().decode(Uint8Array.fromBase64(corpo, { alphabet: "base64url" })))

async function lerAcesso(req, env) {
  const [, cabecalho, selo] = /^Bearer ([^.]+)\.(.+)$/.exec(req.headers.get("authorization")) ?? []
  const acesso = cabecalho === CABECALHO ? await abrir(env, CABECALHO, selo) : null
  if (!acesso) throw new Erro(401, "PGRST301", "JWT invalid")
  if (!(acesso.exp > agora())) throw new Erro(401, "PGRST303", "JWT expired")
  return acesso
}

// Conta -------------------------------------------------------------------------

const banco = (env, id) => env.CONTAS.get(env.CONTAS.idFromName(id))

async function interno(env, id, acao, corpo) {
  const r = await banco(env, id).fetch(`https://conta/interno/v1/${acao}`, { method: "POST", body: JSON.stringify(corpo) })
  if (!r.ok) throw new Error(`Conta respondeu ${r.status} em ${acao}`)
  return r.json()
}

const lerConta = (env, id) => env.DB.prepare("select id, email, criado_em, firebase_uid from contas where id = ?").bind(id).first()

async function responderSessao(env, conta, { sessao, n, desafio }, login = false) {
  if (desafio) {
    const ticket = await selar(env, "mfa", { id: conta.id, desafio, exp: agora() + 300 })
    return json({ error: "mfa_required", error_code: "mfa_required", ticket }, 401)
  }
  if (login && sessao) auditar("entrada", conta.id)
  if (!sessao) throw new Erro(400, "refresh_token_not_found", "Acesso vencido")
  const expires_at = agora() + VALIDADE
  const acesso = { sub: conta.id, email: conta.email, aud: "authenticated", role: "authenticated", session_id: sessao, exp: expires_at }
  return json({
    access_token: `${CABECALHO}.${await selar(env, CABECALHO, acesso)}`,
    refresh_token: await selar(env, "renovar", { id: conta.id, sessao, n }),
    token_type: "bearer", expires_in: VALIDADE, expires_at,
    user: {
      id: conta.id, aud: "authenticated", role: "authenticated", email: conta.email,
      user_metadata: {}, app_metadata: { provider: conta.firebase_uid ? "email" : "google" }, identities: [], created_at: conta.criado_em,
    },
  })
}

// Login -------------------------------------------------------------------------

/** Aparece no navegador só quando não há como devolver a pessoa ao app. */
const pagina = (status) =>
  new Response(
    `<!doctype html><html lang="pt-BR"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>MilhoGestor</title>
<body style="font:18px system-ui;max-width:26rem;margin:3rem auto;padding:0 1rem"><h1 style="font-size:1.4rem">A entrada não foi concluída</h1><p>${
      status === 429 ? "Muitas tentativas seguidas. Espere um minuto, volte ao MilhoGestor e tente de novo." : "Volte ao MilhoGestor e toque de novo em Continuar com o Google."
    }</p>`,
    { status, headers: { "content-type": "text/html; charset=utf-8", "content-security-policy": "default-src 'none'; style-src 'unsafe-inline'", "cache-control": "no-store" } }
  )

const redirecionar = (destino, biscoito, duracao) =>
  new Response(null, {
    status: 302,
    headers: {
      location: destino, "cache-control": "no-store", "referrer-policy": "no-referrer",
      // Lax, e não Strict: este cookie precisa voltar quando o Google devolve a pessoa.
      "set-cookie": `${BISCOITO}=${biscoito}; Path=/; Max-Age=${duracao}; HttpOnly; Secure; SameSite=Lax`,
    },
  })

const enderecoDeVolta = (url) => `${url.origin}/auth/v1/callback`

async function authorize(req, env, url) {
  const q = url.searchParams
  const volta = q.get("redirect_to")
  const desafio = q.get("code_challenge") ?? ""
  if (q.get("provider") !== "google" || !env.RETORNOS.includes(volta)) return pagina(400)
  if (q.get("code_challenge_method")?.toLowerCase() !== "s256" || !/^[\w-]{43}$/.test(desafio)) return pagina(400)
  if (!env.GOOGLE_CLIENT_ID || !env.GOOGLE_CLIENT_SECRET) throw new Error("Falta a chave do Google")
  // O cookie prova que quem volta do Google é o navegador que saiu daqui. O Google só vê o resumo dele.
  const biscoito = crypto.getRandomValues(new Uint8Array(32)).toHex()
  const nonce = await resumo(biscoito)
  return redirecionar("https://accounts.google.com/o/oauth2/v2/auth?" + new URLSearchParams({
    client_id: env.GOOGLE_CLIENT_ID, redirect_uri: enderecoDeVolta(url), response_type: "code", scope: "openid email profile",
    prompt: "select_account", nonce, state: await selar(env, "estado", { nonce, volta, desafio, vence: agora() + 600 }),
  }), biscoito, 600)
}

async function callback(req, env, url) {
  const q = url.searchParams
  const estado = await abrir(env, "estado", q.get("state"))
  if (!estado) return pagina(400)
  const voltar = (dados) => redirecionar(`${estado.volta}?${new URLSearchParams(dados)}`, "", 0)
  const biscoito = (req.headers.get("cookie") ?? "").split(/;\s*/).find((c) => c.startsWith(`${BISCOITO}=`))?.slice(BISCOITO.length + 1)
  if (estado.vence < agora() || !biscoito || (await resumo(biscoito)) !== estado.nonce) return voltar({ error: "access_denied", error_code: "bad_oauth_state" })
  if (!q.get("code")) return voltar({ error: "access_denied" })
  try {
    const r = await fetch("https://oauth2.googleapis.com/token", {
      method: "POST",
      body: new URLSearchParams({
        code: q.get("code"), client_id: env.GOOGLE_CLIENT_ID, client_secret: env.GOOGLE_CLIENT_SECRET,
        redirect_uri: enderecoDeVolta(url), grant_type: "authorization_code",
      }),
    })
    if (!r.ok) throw new Error(`Google respondeu ${r.status}`)
    // O token vem direto do Google por HTTPS, então dispensa conferir a assinatura (OpenID Connect Core, 3.1.3.7).
    const g = lerParte((await r.json()).id_token.split(".")[1])
    if (!["https://accounts.google.com", "accounts.google.com"].includes(g.iss) || g.aud !== env.GOOGLE_CLIENT_ID || !(g.exp > agora()) || g.nonce !== estado.nonce)
      throw new Error("Token do Google não confere")
    if (!g.sub || !g.email?.trim() || g.email_verified !== true) return voltar({ error: "access_denied", error_code: "email_not_confirmed" })
    const data = new Date().toISOString()
    const registro = await env.DB.prepare(
      `insert into contas (id, google, email, criado_em, atualizado_em) values (?, ?, ?, ?, ?)
       on conflict (google) do update set email = excluded.email
       where not exists (select 1 from contas c where c.email = excluded.email and c.google is not excluded.google)
       on conflict (email) do nothing returning id`
    ).bind(crypto.randomUUID(), g.sub, g.email.trim().toLowerCase(), data, data).first()
    if (!registro) return voltar({ error: "access_denied", error_code: "identity_conflict" })
    const { id } = registro
    const { codigo } = await interno(env, id, "entrar", { id, nome: g.name, desafio: estado.desafio })
    return voltar({ code: `${id}.${codigo}` })
  } catch {
    console.error(JSON.stringify({ evento: "falha_login" }))
    return voltar({ error: "server_error" })
  }
}

async function porEmail(env, corpo, acao) {
  const dados = credenciais(corpo, acao)
  if (acao === "signup" && corpo.termos_versao !== termos) throw new Erro(400, "termos_invalidos")
  await limitar(env.POR_EMAIL, acao === "password" ? "senha" : "mensagem", await resumo(dados.email))
  if (acao !== "password") {
    await pedirMensagem(env, acao, dados, async (uid) => {
      await env.DB.prepare("delete from aceites_pendentes where expira_em <= ?").bind(agora()).run()
      await env.DB.prepare("insert into aceites_pendentes (identidade, versao, aceito_em, expira_em) values (?, ?, ?, ?)")
        .bind(await resumo(uid), termos, new Date().toISOString(), agora() + 7 * 86400).run()
    })
    return json({ ok: true })
  }
  const { conta, refresh } = await entrarPorEmail(env, dados)
  const identidade = await resumo(conta.firebase_uid)
  const aceite = await env.DB.prepare("select versao, aceito_em from aceites_pendentes where identidade = ? and expira_em > ?")
    .bind(identidade, agora()).first()
  const resultado = await interno(env, conta.id, "email", { id: conta.id, refresh, aceite })
  if (aceite) await env.DB.prepare("delete from aceites_pendentes where identidade = ?").bind(identidade).run()
  return responderSessao(env, conta, resultado, true)
}

async function mensagem(req, env, url) {
  return porEmail(env, await lerJson(req), url.pathname.slice(9))
}

async function token(req, env, url) {
  const corpo = await lerJson(req)
  if (url.searchParams.get("grant_type") === "mfa") {
    const prova = await abrir(env, "mfa", corpo.ticket)
    if (!prova || prova.exp <= agora()) throw new Erro(400, "desafio_expirado")
    const conta = await lerConta(env, prova.id)
    if (!conta) throw new Erro(400, "desafio_expirado")
    const resultado = await interno(env, conta.id, "mfa", { desafio: prova.desafio, codigo: corpo.codigo })
    if (resultado.erro === "limite_mfa") throw new Erro(429, "limite_mfa")
    if (resultado.erro === "autenticador_indisponivel") throw new Erro(503, resultado.erro)
    if (!resultado.sessao) throw new Erro(400, resultado.erro || "desafio_expirado")
    return responderSessao(env, conta, resultado, true)
  }
  if (url.searchParams.get("grant_type") === "password") return porEmail(env, corpo, "password")
  if (url.searchParams.get("grant_type") === "pkce") {
    const [id, codigo] = String(corpo.auth_code ?? "").split(".")
    const conta = UUID.test(id) && codigo ? await lerConta(env, id) : null
    if (!conta) throw new Erro(400, "flow_state_not_found", "Código inválido")
    return responderSessao(env, conta, await interno(env, id, "trocar", { codigo, verificador: String(corpo.code_verifier ?? "") }), true)
  }
  if (url.searchParams.get("grant_type") !== "refresh_token") throw new Erro(400, "unsupported_grant_type")
  const pedido = await abrir(env, "renovar", corpo.refresh_token)
  const conta = pedido && (await lerConta(env, pedido.id))
  return responderSessao(env, conta, conta ? await interno(env, pedido.id, "renovar",
    { ...pedido, uid: conta.firebase_uid, email: conta.email }) : {})
}

async function logout(req, env) {
  const { sub, session_id } = await lerAcesso(req, env)
  await interno(env, sub, "sair", { sessao: session_id })
  auditar("saida", sub)
  return new Response(null, { status: 204 })
}

async function saude(req, env, pronto) {
  if (req.method !== "GET") throw new Erro(405, "metodo_invalido")
  if (pronto) {
    await limitar(env.TENTATIVAS, "saude", ipDoPedido(req))
    if (!(env.SEGREDO?.length >= 32 && env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET && env.API_LIMITES?.limit && env.POR_CONTA?.limit && env.POR_EMAIL?.limit))
      throw new Erro(503, "indisponivel")
    if (env.LOGIN_EMAIL === "sim" && !env.FIREBASE_API_KEY) throw new Erro(503, "indisponivel")
    try {
      await conferirVendas(env)
    } catch {
      throw new Erro(503, "indisponivel")
    }
    const plano = await env.DB.prepare("select 1 as ok, exists(select firebase_uid from contas), exists(select identidade, versao, aceito_em, expira_em from aceites_pendentes) from planos where id = 'basico'").first()
    if (!plano?.ok || !(await interno(env, "saude", "verificar", {})).ok) throw new Erro(503, "indisponivel")
  }
  const resposta = json({ status: "ok", servico: "milhogestor" })
  if (pronto && env.CHAVE_MFA !== undefined) {
    await conferirAutenticador(env)
    resposta.headers.set("x-milhogestor-mfa", "ok")
  }
  return resposta
}

const LOGIN = {
  "GET authorize": authorize, "GET callback": callback, "POST token": token, "POST logout": logout,
  "POST signup": mensagem, "POST resend": mensagem, "POST recover": mensagem,
}

// Filtro local antes do banco e dos provedores. O webhook e o retorno do Google
// têm validação própria e não dependem de uma origem do navegador.
function filtrar(req, env, url) {
  const caminho = url.pathname
  if (url.href.length > 8192) throw new Erro(414, "url_longa")
  if (!["GET", "POST", "DELETE", "PATCH", "OPTIONS"].includes(req.method)) throw new Erro(405, "metodo_invalido")
  if (/^\/(rest|storage|auth)\/v1\//.test(caminho) && caminho !== "/auth/v1/callback") {
    const origem = req.headers.get("origin")
    if (origem && !env.ORIGENS?.includes(origem)) throw new Erro(403, "origem_invalida")
    if (req.headers.has("x-http-method-override") || req.headers.has("x-method-override"))
      throw new Erro(400, "metodo_invalido")
    if (req.method !== "OPTIONS" && caminho.startsWith("/rest/v1/rpc/") &&
        !/^\/rest\/v1\/rpc\/(autenticador|carimbos|comprar_produtor|excluir_minha_conta)$/.test(caminho))
      throw new Erro(404, "PGRST202")
    // A rotina de fotos já mede o fluxo durante o envio, inclusive sem Content-Length.
    if (!caminho.startsWith("/storage/") && Number(req.headers.get("content-length")) > 200_000)
      throw new Erro(413, "muito_grande")
  }
}

async function atender(req, env, url) {
  const comprimento = Number(req.headers.get("content-length"))
  if (Number.isFinite(comprimento) && comprimento > 6 * 1024 * 1024) throw new Erro(413, "muito_grande")
  if (url.pathname === "/healthz" || url.pathname === "/readyz") return saude(req, env, url.pathname === "/readyz")
  if (url.pathname === "/pagamentos/mp") {
    await limitar(env.API_LIMITES, "pagamento", ipDoPedido(req))
    return notificacao(req, env, url)
  }
  if (url.pathname.startsWith("/auth/v1/")) {
    const nome = `${req.method} ${url.pathname.slice(9)}`
    const rota = Object.hasOwn(LOGIN, nome) ? LOGIN[nome] : null
    if (!rota) throw new Erro(404, "rota_desconhecida")
    const naTela = req.method === "GET"
    const renovar = rota === token && url.searchParams.get("grant_type") === "refresh_token"
    try {
      if (renovar || rota === logout) await limitar(env.API_LIMITES, renovar ? "renovar" : "sair", ipDoPedido(req))
      else await limitar(env.TENTATIVAS, "login", ipDoPedido(req))
    } catch (e) {
      if (naTela && e instanceof Erro && e.status === 429) return pagina(429)
      throw e
    }
    return rota(req, env, url)
  }
  const android = url.pathname === "/android/download" || url.pathname === "/android/versao"
  if (android && req.method !== "GET") throw new Erro(405, "metodo_invalido")
  if (!android && !/^\/(rest\/v1|storage\/v1\/object)\/./.test(url.pathname)) throw new Erro(404, "rota_desconhecida")
  await limitar(env.API_LIMITES, "origem", ipDoPedido(req))
  const { sub, session_id } = await lerAcesso(req, env)
  await limitar(env.POR_CONTA, "conta", sub)
  if (url.pathname === "/rest/v1/rpc/autenticador") await limitar(env.POR_CONTA, "autenticador", sub)
  if (android) await limitar(env.POR_EMAIL, "android", sub)
  if (url.pathname === "/rest/v1/rpc/comprar_produtor") await limitar(env.POR_EMAIL, "comprar", sub)
  if (url.pathname === "/rest/v1/rpc/excluir_minha_conta") await limitar(env.POR_EMAIL, "excluir", sub)
  // A conta confere a sessão: sem isso, o acesso ainda valeria até uma hora depois de sair.
  const pedido = new Request(req)
  pedido.headers.set("x-sessao", session_id)
  return banco(env, sub).fetch(pedido)
}

export default {
  async fetch(req, env) {
    const url = new URL(req.url)
    const origem = req.headers.get("origin")
    const inicio = performance.now()
    let resposta
    try {
      filtrar(req, env, url)
      resposta = req.method === "OPTIONS" ? new Response(null, { status: 204 }) : await atender(req, env, url)
    } catch (e) {
      // Falha nossa responde 503: o app guarda a fila e a sessão e tenta depois. Um 4xx aqui descartaria as duas.
      resposta = e instanceof Erro ? emJson(e) : url.pathname.startsWith("/auth/v1/") && req.method === "GET" ? pagina(503) : emJson(new Erro(503, "indisponivel", "Tente de novo em instantes"))
      if (e instanceof Erro && e.code === "over_request_rate_limit") resposta.headers.set("retry-after", "60")
    }
    resposta = new Response(resposta.body, resposta)
    if (!resposta.headers.has("cache-control")) resposta.headers.set("cache-control", "no-store")
    if (resposta.status === 429) resposta.headers.set("retry-after", "60")
    resposta.headers.set("x-frame-options", "DENY")
    resposta.headers.set("x-content-type-options", "nosniff")
    resposta.headers.set("referrer-policy", "no-referrer")
    resposta.headers.set("permissions-policy", "geolocation=(), camera=(), microphone=()")
    resposta.headers.set("content-security-policy", "default-src 'none'; style-src 'unsafe-inline'; frame-ancestors 'none'; base-uri 'none'")
    if (url.protocol === "https:") resposta.headers.set("strict-transport-security", "max-age=31536000; includeSubDomains")
    const ms = Math.round(performance.now() - inicio)
    resposta.headers.set("server-timing", `app;dur=${ms}`)
    const rota = /^\/(auth|storage|rest|healthz|readyz|pagamentos|android)\b/.exec(url.pathname)?.[1] ?? "outra"
    const log = JSON.stringify({ evento: "pedido", rota, status: resposta.status, ms })
    if (resposta.status >= 500) console.error(log)
    else if (resposta.status === 429 || ms >= 1500 || env.LOG_REQUESTS === "true") console.log(log)
    if (!env.ORIGENS?.includes(origem)) return resposta
    resposta.headers.set("access-control-allow-origin", origem)
    resposta.headers.append("vary", "Origin")
    if (req.method === "OPTIONS") {
      resposta.headers.set("access-control-allow-methods", "GET, POST, PATCH, DELETE")
      resposta.headers.set("access-control-allow-headers", req.headers.get("access-control-request-headers") ?? "")
      resposta.headers.set("access-control-max-age", "86400")
    }
    return resposta
  },
}
