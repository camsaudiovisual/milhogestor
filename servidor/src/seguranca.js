import { Secret, TOTP } from "otpauth"
import { Erro } from "./http.js"

const bytes = new TextEncoder()
const agora = () => Math.floor(Date.now() / 1000)
const aleatorio = (n) => crypto.getRandomValues(new Uint8Array(n))
const negar = () => new Erro(400, "codigo_invalido")
const indisponivel = () => new Erro(503, "autenticador_indisponivel")

// Somente identificador interno, evento e hora. Nunca grave credenciais nem o corpo da requisição.
export function auditar(evento, conta) {
  console.info(JSON.stringify({ evento, conta, instante: new Date().toISOString() }))
}

export const migracao = `
  create table inicio_sessao (
    id text primary key references sessoes(id) on delete cascade,
    inicio integer not null
  ) strict, without rowid;
  create table autenticador (
    id integer primary key check(id=1), segredo text not null, reserva text not null,
    ultimo integer not null, pendente text references sessoes(id) on delete cascade, vence integer not null
  ) strict;
  create table desafios (
    id text primary key, vence integer not null, renovacao text
  ) strict, without rowid;
  create table tentativas_mfa (instante integer not null) strict;
`

// Chave independente da assinatura de sessões. A conta faz parte da autenticação da cifra.
async function chave(env) {
  if (!/^[0-9a-f]{64}$/i.test(env.CHAVE_MFA ?? "")) throw indisponivel()
  return crypto.subtle.importKey("raw", Uint8Array.fromHex(env.CHAVE_MFA), "AES-GCM", false, ["encrypt", "decrypt"])
}

// A sonda usa um valor descartável, sem acessar nenhuma conta ou devolver a chave.
export async function conferirAutenticador(env) {
  const prova = crypto.randomUUID()
  const cifra = await cifrar(env, "prontidao", prova)
  if (await abrir(env, "prontidao", cifra) !== prova) throw indisponivel()
}

async function cifrar(env, id, segredo) {
  const iv = aleatorio(12)
  const cifra = await crypto.subtle.encrypt({ name: "AES-GCM", iv, additionalData: bytes.encode(id) }, await chave(env), bytes.encode(segredo))
  return iv.toHex() + new Uint8Array(cifra).toHex()
}

async function abrir(env, id, segredo) {
  const iv = Uint8Array.fromHex(segredo.slice(0, 24))
  const dado = await crypto.subtle.decrypt({ name: "AES-GCM", iv, additionalData: bytes.encode(id) }, await chave(env), Uint8Array.fromHex(segredo.slice(24)))
  return new TextDecoder().decode(dado)
}

const digest = async (s) => new Uint8Array(await crypto.subtle.digest("SHA-256", bytes.encode(s))).toHex()
const atual = (c) => c.sql("select * from autenticador where id=1")[0]
export const ativo = (c) => atual(c)?.pendente === null

function conferirSessao(c, sessao, recente = false) {
  const [s] = c.sql("select coalesce(inicio,0) as inicio from sessoes left join inicio_sessao using(id) where id=?", sessao)
  if (!s) throw new Erro(401, "PGRST301")
  if (recente && s.inicio < agora() - 600) throw new Erro(403, "entre_novamente")
}

export function desafiar(c, refresh) {
  const desafio = crypto.randomUUID()
  c.sql("delete from desafios where vence <= ?", agora())
  c.sql("delete from desafios where id in (select id from desafios order by vence desc limit -1 offset 4)")
  c.sql("insert into desafios values(?,?,?)", desafio, agora() + 300, refresh)
  return { desafio }
}

// Contador por produtor, inclusive quando os pedidos chegam de localidades distintas.
async function validar(c, cadastro, codigo, permitirReserva) {
  c.sql("delete from tentativas_mfa where instante <= ?", agora() - 300)
  if (c.sql("select count(*) as n from tentativas_mfa")[0].n >= 5) throw new Erro(429, "limite_mfa")
  c.sql("insert into tentativas_mfa values(?)", agora())
  const id = c.perfil().id
  if (typeof codigo === "string" && permitirReserva && /^[0-9a-f]{32}$/i.test(codigo)
      && await digest(codigo.toLowerCase()) === cadastro.reserva) return "reserva"
  if (typeof codigo === "string" && /^\d{6}$/.test(codigo)) {
    const secret = await abrir(c.env, id, cadastro.segredo)
    const timestamp = Date.now()
    const delta = new TOTP({ secret }).validate({ token: codigo, timestamp, window: 1 })
    if (delta !== null) return Math.floor(timestamp / 30000) + delta
  }
  auditar("mfa_recusada", id)
  throw negar()
}

// Releitura após Web Crypto e consumo atômico impedem reutilização em pedidos concorrentes.
function consumir(c, cadastro, passo) {
  const a = atual(c)
  if (!a || a.segredo !== cadastro.segredo || a.pendente !== cadastro.pendente ||
      (passo !== "reserva" && passo <= a.ultimo)) throw negar()
  if (passo === "reserva") {
    c.sql("delete from autenticador")
    c.sql("delete from sessoes")
    c.sql("delete from desafios")
    c.sql("delete from codigos")
  } else c.sql("update autenticador set ultimo=?", passo)
  c.sql("delete from tentativas_mfa")
}

export async function completar(c, { desafio, codigo }) {
  const cadastro = atual(c)
  if (!cadastro || cadastro.pendente !== null || !c.sql("select 1 from desafios where id=? and vence>?", desafio, agora()).length) return {}
  try {
    const passo = await validar(c, cadastro, codigo, true)
    const r = c.banco.transactionSync(() => {
      const [d] = c.sql("delete from desafios where id=? and vence>? returning renovacao", desafio, agora())
      if (!d) throw new Erro(400, "desafio_expirado")
      consumir(c, cadastro, passo)
      return c.novaSessao(d.renovacao, true)
    })
    auditar(passo === "reserva" ? "mfa_recuperada" : "mfa_confirmada", c.perfil().id)
    return r
  } catch (e) {
    if (e instanceof Erro) return { erro: e.code }
    throw e
  }
}

export async function configurar(c, sessao, { acao, codigo }) {
  const cadastro = atual(c)
  const id = c.perfil().id
  if (acao === "estado") return { ativa: ativo(c), disponivel: /^[0-9a-f]{64}$/i.test(c.env.CHAVE_MFA ?? "") }
  if (acao === "preparar") {
    conferirSessao(c, sessao, true)
    if (ativo(c)) throw negar()
    const segredo = new Secret({ size: 20 }).base32
    const reserva = aleatorio(16).toHex()
    const cifra = await cifrar(c.env, id, segredo)
    const hash = await digest(reserva)
    conferirSessao(c, sessao, true)
    if (ativo(c)) throw negar()
    c.sql("insert or replace into autenticador values(1,?,?,-1,?,?)", cifra, hash, sessao, agora() + 600)
    return { segredo, reserva }
  }
  const ativar = acao === "ativar"
  if (!cadastro || (ativar ? cadastro.pendente !== sessao : acao !== "desativar" || !ativo(c))) throw negar()
  const conferirPrazo = () => {
    conferirSessao(c, sessao)
    if (ativar && cadastro.vence <= agora()) throw new Erro(400, "configuracao_expirada")
  }
  conferirPrazo()
  const passo = await validar(c, cadastro, codigo, false)
  c.banco.transactionSync(() => {
    conferirPrazo()
    consumir(c, cadastro, passo)
    if (ativar) c.sql("update autenticador set pendente=null, vence=0")
    else c.sql("delete from autenticador")
    c.sql("delete from sessoes where id<>?", sessao)
    c.sql("delete from desafios")
    c.sql("delete from codigos")
  })
  auditar(ativar ? "mfa_ativada" : "mfa_desativada", id)
  return { ativa: ativar }
}

export async function confirmarExclusao(c, sessao, codigo) {
  const cadastro = atual(c)
  if (cadastro?.pendente !== null) {
    conferirSessao(c, sessao)
    return false
  }
  const passo = await validar(c, cadastro, codigo, false)
  conferirSessao(c, sessao)
  consumir(c, cadastro, passo)
  return true
}
