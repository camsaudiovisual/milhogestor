import { TOTP } from "otpauth"
import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { DatabaseSync } from "node:sqlite"
import { test } from "node:test"
import { armazenamento, abrirNuvem } from "../scripts/nuvem-local.mjs"
import { Conta } from "../servidor/src/conta.js"
import { entrarPorEmail, pedirMensagem } from "../servidor/src/email.js"
import worker from "../servidor/src/index.js"

const migracao = nome => readFileSync(new URL(`../servidor/migracoes/${nome}.sql`, import.meta.url), "utf8")
const usuario = { id: "f68ae09a-47a8-4537-8270-6d48494cb94e", email: "conta@example.com", uid: "produtor" }

test("TST-SRV-30 a migração preserva ID, plano, vencimento e vínculo de contas do Google", () => {
  const db = new DatabaseSync(":memory:")
  try {
    db.exec(migracao("0001_inicial") + migracao("0002_indices"))
    db.prepare("insert into contas values (?, 'google-antigo', ?, 'produtor', 'ativa', '2027-06-30', 'a', 'b')")
      .run(usuario.id, usuario.email)
    const antes = db.prepare("select * from contas").get()
    db.exec(migracao("0003_acesso_email"))
    assert.deepEqual({ ...db.prepare("select * from contas").get() }, { ...antes, firebase_uid: null })
    assert.deepEqual(db.prepare("pragma foreign_key_check").all(), [])
    assert.throws(() => db.prepare("insert into contas (id, firebase_uid, email, criado_em, atualizado_em) values ('outra', 'email', ?, 'a', 'b')")
      .run(usuario.email.toUpperCase()), /UNIQUE/)
    assert.throws(() => db.exec("update contas set firebase_uid = 'email'"), /CHECK/)
  } finally {
    db.close()
  }
})

// Só a fronteira do provedor é substituída. A integração completa usa o emulador em testes/e2e/acesso_email.py.
function provedor(t, respostas) {
  t.mock.method(globalThis, "fetch", async (url, opcoes) => {
    assert.equal(opcoes.method, "POST")
    assert.equal(opcoes.redirect, "error")
    const [operacao, corpo, status = 200] = respostas.shift()
    assert.equal(new URL(url).pathname, operacao === "token" ? "/v1/token" : "/v1/accounts:" + operacao)
    return Response.json(corpo, { status })
  })
  t.after(() => assert.equal(respostas.length, 0))
}

test("O cadastro transfere o aceite ao perfil só após confirmar a mesma identidade", async t => {
  const original = globalThis.fetch
  const nuvem = await abrirNuvem(null)
  t.after(() => { globalThis.fetch = original; nuvem.fechar() })
  nuvem.env.FIREBASE_API_KEY = "local"
  const versao = "2026-12-29"
  provedor(t, [
    ["signUp", login], ["sendOobCode", {}],
    ["signInWithPassword", login], ["lookup", { users: [{ ...pessoa, emailVerified: false }] }],
    ["signInWithPassword", login], ["lookup", { users: [pessoa] }],
  ])
  const post = (rota, corpo) => nuvem.pedir("/auth/v1/" + rota, { method: "POST", body: JSON.stringify(corpo) })
  const entrar = () => post("token?grant_type=password", dados)
  assert.equal((await post("signup", { ...dados, termos_versao: versao })).status, 200)
  assert.equal((await entrar()).status, 400)
  const pendente = await nuvem.DB.prepare("select * from aceites_pendentes").first()
  assert.equal(pendente.versao, versao)
  assert.notEqual(pendente.identidade, usuario.uid)
  const sessao = await (await entrar()).json()
  const r = await nuvem.pedir("/rest/v1/perfis?select=*", {
    headers: { authorization: "Bearer " + sessao.access_token },
  })
  const [perfil] = await r.json()
  assert.equal(perfil.termos_versao, versao)
  assert.equal(perfil.termos_aceitos_em, pendente.aceito_em)
  assert.equal(await nuvem.DB.prepare("select * from aceites_pendentes").first(), null)
})

const login = { localId: usuario.uid, idToken: "prova", refreshToken: "renovacao" }
const pessoa = { email: usuario.email, localId: usuario.uid, emailVerified: true }
const dados = { email: usuario.email, password: "Apenas para teste local", returnSecureToken: true }

test("TST-SRV-34 o Worker anterior ainda consegue iniciar sessão Google após a migração", async () => {
  const conta = new Conta({ storage: armazenamento() }, {})
  conta.inicializarPerfil({ id: usuario.id })
  conta.sql("insert into sessoes values (?, 1, ?)", "anterior", 1)
  assert.equal((await conta.renovar({ sessao: "anterior", n: 1 })).n, 2)
})

test("TST-SRV-35 repetir o cadastro após falha de envio exige a mesma senha e reenvia o link", async t => {
  const env = { FIREBASE_API_KEY: "local", DB: { prepare: () => ({ bind: () => ({ first: async () => null }) }) } }
  provedor(t, [
    ["signUp", login], ["sendOobCode", { error: { message: "RESET_PASSWORD_EXCEED_LIMIT" } }, 400],
    ["signUp", { error: { message: "EMAIL_EXISTS" } }, 400],
    ["signInWithPassword", { error: { message: "INVALID_LOGIN_CREDENTIALS" } }, 400],
    ["signUp", { error: { message: "EMAIL_EXISTS" } }, 400],
    ["signInWithPassword", login], ["lookup", { users: [{ ...pessoa, emailVerified: false }] }], ["sendOobCode", {}],
  ])
  const aceites = []
  const registrar = uid => aceites.push(uid)
  await assert.rejects(pedirMensagem(env, "signup", dados, registrar), { status: 429 })
  assert.deepEqual(aceites, [usuario.uid])
  await pedirMensagem(env, "signup", { ...dados, password: "outra frase de teste" }, registrar)
  await pedirMensagem(env, "signup", dados, registrar)
  assert.deepEqual(aceites, [usuario.uid])
})

test("TST-SRV-36 prontidão exige o limite por endereço e o esquema novo no D1", async () => {
  const db = new DatabaseSync(":memory:")
  try {
    db.exec(migracao("0001_inicial") + migracao("0002_indices"))
    const env = {
      DB: { prepare: sql => ({ first: async () => db.prepare(sql).get() }) },
      SEGREDO: "a".repeat(32), GOOGLE_CLIENT_ID: "g", GOOGLE_CLIENT_SECRET: "s",
      TENTATIVAS: { limit: () => ({ success: true }) }, API_LIMITES: { limit: true }, POR_CONTA: { limit: true },
      CONTAS: { idFromName: id => id, get: () => ({ fetch: async () => Response.json({ ok: 1 }) }) },
    }
    const status = async () => (await worker.fetch(new Request("https://app/readyz"), env)).status
    assert.equal(await status(), 503)
    env.POR_EMAIL = { limit: true }
    assert.equal(await status(), 503)
    db.exec(migracao("0003_acesso_email"))
    assert.equal(await status(), 503)
    db.exec(migracao("0006_aceite_cadastro"))
    assert.equal(await status(), 200)
    env.CHAVE_MFA = "invalida"
    assert.equal(await status(), 503)
    env.CHAVE_MFA = "ab".repeat(32)
    const r = await worker.fetch(new Request("https://app/readyz"), env)
    assert.equal(r.status, 200)
    assert.equal(r.headers.get("x-milhogestor-mfa"), "ok")
    assert.deepEqual(await r.json(), { status: "ok", servico: "milhogestor" })
  } finally {
    db.close()
  }
})

test("TST-SRV-31 confirmação obrigatória e senha rejeitada pelo provedor não criam uma conta na nuvem", async t => {
  const env = { FIREBASE_API_KEY: "local", DB: { prepare(sql) {
    assert.match(sql, /^select google from contas/)
    return { bind: () => ({ first: async () => null }) }
  } } }
  provedor(t, [
    ["signUp", { error: { message: "PASSWORD_DOES_NOT_MEET_REQUIREMENTS: Missing password requirements" } }, 400],
    ["signInWithPassword", login], ["lookup", { users: [{ ...pessoa, emailVerified: false }] }],
    ["signInWithPassword", login], ["lookup", { users: [{ ...pessoa, localId: "diferente" }] }],
  ])
  await assert.rejects(pedirMensagem(env, "signup", dados), { code: "weak_password" })
  await assert.rejects(entrarPorEmail(env, dados), { code: "email_not_confirmed" })
  await assert.rejects(entrarPorEmail(env, dados), { code: "invalid_credentials" })
})

test("TST-SRV-32 renovação tolera indisponibilidade e encerra sessão revogada", async t => {
  const conta = new Conta({ storage: armazenamento() }, { FIREBASE_API_KEY: "local" })
  const sessao = await conta.interno("email", { id: usuario.id, refresh: "primeira" })
  const pedido = { ...usuario, ...sessao }
  provedor(t, [
    ["token", {}, 503],
    ["token", { user_id: usuario.uid, id_token: "token", refresh_token: "segunda" }], ["lookup", { users: [pessoa] }],
    ["token", { error: { message: "TOKEN_EXPIRED" } }, 400],
  ])
  await assert.rejects(conta.renovar(pedido), { status: 503 })
  const renovada = await conta.renovar(pedido)
  assert.deepEqual(renovada, { sessao: sessao.sessao, n: 2 })
  assert.equal(conta.sql("select firebase_refresh from sessoes_email")[0].firebase_refresh, "segunda")
  assert.deepEqual(await conta.renovar({ ...pedido, ...renovada }), {})
  assert.equal(conta.sql("select * from sessoes").length, 0)
  assert.equal(conta.sql("select * from sessoes_email").length, 0)
})

test("Senha incorreta não consome o código do autenticador nem exclui fotos", async t => {
  const env = {
    CHAVE_MFA: "ab".repeat(32), FIREBASE_API_KEY: "local",
    DB: { prepare: () => ({ bind: () => ({
      first: async () => ({ email: usuario.email, firebase_uid: usuario.uid }), run: async () => ({}),
    }) }) },
  }
  provedor(t, [
    ["signInWithPassword", { error: { message: "INVALID_LOGIN_CREDENTIALS" } }, 400],
    ["signInWithPassword", login], ["lookup", { users: [pessoa] }], ["delete", {}],
  ])
  const conta = new Conta({ storage: armazenamento() }, env)
  const { sessao } = await conta.interno("email", { id: usuario.id, refresh: "uma" })
  const rpc = (nome, dados) => conta.fetch(new Request("https://conta/rest/v1/rpc/" + nome, {
    method: "POST", headers: { "x-sessao": sessao }, body: JSON.stringify(dados),
  }))
  const { segredo } = await (await rpc("autenticador", { acao: "preparar" })).json()
  const otp = new TOTP({ secret: segredo })
  assert.equal((await rpc("autenticador", { acao: "ativar", codigo: otp.generate() })).status, 200)
  conta.sql("insert into fotos values ('teste.jpg', ?)", new Uint8Array([1, 2, 3]))
  const codigo = otp.generate({ timestamp: Date.now() + 30000 })
  const excluir = senha => rpc("excluir_minha_conta", { conta_confirmada: usuario.id, senha, codigo })
  assert.equal((await excluir("incorreta")).status, 400)
  assert.equal(conta.sql("select nome from fotos")[0].nome, "teste.jpg")
  assert.equal((await excluir(dados.password)).status, 204)
})

test("TST-SRV-33 se o D1 falhar após exclusão da identidade, o banco é bloqueado e termina a limpeza ao reiniciar", async t => {
  const storage = armazenamento()
  let tentativas = 0
  const env = { FIREBASE_API_KEY: "local", DB: { prepare(sql) {
    return { bind(id) {
      assert.equal(id, usuario.id)
      return {
        first: async () => ({ email: usuario.email, firebase_uid: usuario.uid }),
        run: async () => {
          assert.match(sql, /^delete from contas/)
          if (++tentativas === 1) throw new Error("D1 indisponível")
        },
      }
    } }
  } } }
  provedor(t, [
    ["signInWithPassword", { error: { message: "INVALID_LOGIN_CREDENTIALS" } }, 400],
    ["signInWithPassword", login], ["lookup", { users: [pessoa] }], ["delete", {}],
  ])
  const conta = new Conta({ storage }, env)
  const { sessao } = await conta.interno("email", { id: usuario.id, refresh: "uma" })
  conta.sql("insert into fotos values ('teste.jpg', ?)", new Uint8Array([1, 2, 3]))
  const headers = { "x-sessao": sessao }
  const excluir = senha => new Request("https://conta/rest/v1/rpc/excluir_minha_conta", {
    method: "POST", headers, body: JSON.stringify({ conta_confirmada: usuario.id, senha }),
  })
  assert.equal((await conta.fetch(excluir("incorreta"))).status, 400)
  assert.equal(tentativas, 0)
  assert.equal(conta.sql("select nome from fotos")[0].nome, "teste.jpg")
  assert.equal(conta.excluindo, false)
  await assert.rejects(conta.fetch(excluir(dados.password)), /D1 indisponível/)
  assert.ok(storage.alarme)
  const reinicio = new Conta({ storage }, env)
  assert.equal((await reinicio.fetch(new Request("https://conta/rest/v1/perfis", { headers }))).status, 401)
  await reinicio.alarm()
  assert.equal(tentativas, 2)
  assert.equal(storage.alarme, null)
  assert.equal(reinicio.sql("select 1 from sqlite_master where name = 'fotos'").length, 0)
  assert.equal(new Conta({ storage }, env).pronta, false)
})
