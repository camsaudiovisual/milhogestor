// Somente o Worker fala com o Firebase. Não encaminhe o corpo, as chaves ou os erros do provedor ao app.
import { Erro } from "./http.js"

const invalido = () => new Erro(400, "invalid_credentials")
const indisponivel = () => new Erro(503, "email_unavailable")

async function chamar(env, operacao, dados) {
  if (!env.FIREBASE_API_KEY) throw indisponivel()
  const renovar = operacao === "token"
  const destino = renovar
    ? "https://securetoken.googleapis.com/v1/token"
    : `https://identitytoolkit.googleapis.com/v1/accounts:${operacao}`
  const resposta = await fetch(`${destino}?key=${encodeURIComponent(env.FIREBASE_API_KEY)}`, {
    method: "POST", redirect: "error", signal: AbortSignal.timeout(12_000),
    headers: { "content-type": renovar ? "application/x-www-form-urlencoded" : "application/json", "x-firebase-locale": "pt-BR" },
    body: renovar ? new URLSearchParams(dados) : JSON.stringify(dados),
  })
  if (resposta.status === 429) throw new Erro(429, "over_request_rate_limit")
  if (resposta.status >= 500) throw indisponivel()
  const corpo = await resposta.json()
  if (resposta.ok && !corpo.error) return corpo
  const motivo = String(corpo.error?.message).split(/[\s:]/)[0]
  if (["TOO_MANY_ATTEMPTS_TRY_LATER", "QUOTA_EXCEEDED", "RESET_PASSWORD_EXCEED_LIMIT"].includes(motivo))
    throw new Erro(429, "over_request_rate_limit")
  if (["WEAK_PASSWORD", "PASSWORD_DOES_NOT_MEET_REQUIREMENTS"].includes(motivo)) throw new Erro(400, "weak_password")
  if (motivo === "EMAIL_EXISTS" && operacao === "signUp") return null
  if (motivo === "INVALID_EMAIL") throw new Erro(400, "email_address_invalid")
  if (["EMAIL_NOT_FOUND", "USER_NOT_FOUND", "INVALID_PASSWORD", "INVALID_LOGIN_CREDENTIALS", "USER_DISABLED",
    "TOKEN_EXPIRED", "INVALID_REFRESH_TOKEN", "INVALID_GRANT", "INVALID_ID_TOKEN"].includes(motivo)) throw invalido()
  throw indisponivel()
}

export function credenciais({ email, password }, acao) {
  const endereco = typeof email === "string" ? email.trim().toLowerCase() : ""
  if (endereco.length > 254 || [...endereco].some((c) => c.charCodeAt(0) < 32) || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(endereco))
    throw new Erro(400, "email_address_invalid")
  if (acao === "recover") return { email: endereco }
  if (typeof password !== "string" || !password || password.length > 4096) throw invalido()
  if (acao === "signup" && ([...password].length < 12 || [...password].length > 128)) throw new Erro(400, "weak_password")
  return { email: endereco, password, returnSecureToken: true }
}

async function consultar(env, token, uid, email) {
  if (!token || !uid) throw indisponivel()
  const { users } = await chamar(env, "lookup", { idToken: token })
  const pessoa = users?.[0]
  if (users?.length !== 1 || pessoa?.localId !== uid || pessoa.disabled || pessoa.email?.toLowerCase() !== email.toLowerCase()) throw invalido()
  return pessoa
}

export async function pedirMensagem(env, acao, dados, registrarAceite) {
  if (!env.FIREBASE_API_KEY) throw indisponivel()
  const atual = await env.DB.prepare("select google from contas where email = ?").bind(dados.email).first()
  // Mesma resposta para cadastros existentes e novos. A confirmação não vincula outra identidade.
  if (atual?.google || (atual && acao !== "recover")) return
  try {
    if (acao === "recover") {
      await chamar(env, "sendOobCode", { requestType: "PASSWORD_RESET", email: dados.email })
      return
    }
    // Se o envio falhou depois do cadastro, repetir só reenvia com a senha correta.
    const nova = acao === "signup" ? await chamar(env, "signUp", dados) : null
    const login = nova ?? await chamar(env, "signInWithPassword", dados)
    if (!nova && (await consultar(env, login.idToken, login.localId, dados.email)).emailVerified) return
    if (!login.idToken) throw indisponivel()
    // O pedido de reenvio não deve perder nem substituir o aceite original.
    if (nova) {
      if (!nova.localId) throw indisponivel()
      await registrarAceite(nova.localId)
    }
    await chamar(env, "sendOobCode", { requestType: "VERIFY_EMAIL", idToken: login.idToken })
  } catch (e) {
    if (e.code !== "invalid_credentials") throw e
  }
}

async function autenticar(env, dados) {
  const login = await chamar(env, "signInWithPassword", dados)
  const pessoa = await consultar(env, login.idToken, login.localId, dados.email)
  if (pessoa.emailVerified !== true) throw new Erro(400, "email_not_confirmed")
  return login
}

export async function entrarPorEmail(env, dados) {
  const login = await autenticar(env, dados)
  if (!login.refreshToken) throw indisponivel()
  const data = new Date().toISOString()
  const conta = await env.DB.prepare(
    `insert into contas (id, firebase_uid, email, criado_em, atualizado_em) values (?, ?, ?, ?, ?)
     on conflict (firebase_uid) do update set atualizado_em = excluded.atualizado_em where email = excluded.email
     on conflict (email) do nothing returning id, email, firebase_uid, criado_em`
  ).bind(crypto.randomUUID(), login.localId, dados.email, data, data).first()
  if (!conta) throw new Erro(409, "identity_conflict")
  return { conta, refresh: login.refreshToken }
}

/** Uma redefinição de senha, revogação ou exclusão também encerra a sessão do MilhoGestor. */
export async function renovarIdentidade(env, refresh, uid, email) {
  try {
    const nova = await chamar(env, "token", { grant_type: "refresh_token", refresh_token: refresh })
    if (nova.user_id !== uid) return null
    const pessoa = await consultar(env, nova.id_token, uid, email)
    if (!nova.refresh_token) throw indisponivel()
    return pessoa.emailVerified === true ? nova.refresh_token : null
  } catch (e) {
    if (e.code === "invalid_credentials") return null
    throw e
  }
}

export async function apagarIdentidade(env, id, senha, confirmar) {
  const conta = await env.DB.prepare("select firebase_uid, email from contas where id = ?").bind(id).first()
  if (!conta) return // O D1 já foi apagado e faltou limpar o banco individual.
  if (!conta.firebase_uid) throw invalido()
  const login = await autenticar(env, credenciais({ email: conta.email, password: senha }, "password"))
  if (login.localId !== conta.firebase_uid) throw invalido()
  await confirmar()
  await chamar(env, "delete", { idToken: login.idToken })
}
