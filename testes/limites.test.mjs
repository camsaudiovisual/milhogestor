import { test } from "node:test"
import assert from "node:assert/strict"
import { createHmac, randomUUID } from "node:crypto"
import worker from "../servidor/src/index.js"
import { lerBytes } from "../servidor/src/conta.js"
import { SEGREDO, SERVIDOR } from "../scripts/nuvem-local.mjs"

test("cada limite interrompe os pedidos antes de acessar dados e permite tentar de novo", async () => {
  for (const [rota, method, tipo, status] of [
    ["/auth/v1/authorize", "GET", "login", 429],
    ["/auth/v1/token?grant_type=pkce", "POST", "login", 429],
    ["/auth/v1/signup", "POST", "login", 429],
    ["/auth/v1/resend", "POST", "login", 429],
    ["/auth/v1/recover", "POST", "login", 429],
    ["/auth/v1/token?grant_type=password", "POST", "login", 429],
    ["/auth/v1/token?grant_type=refresh_token", "POST", "renovar", 503],
    ["/auth/v1/logout", "POST", "sair", 429],
    ["/rest/v1/fazendas", "GET", "origem", 429],
    ["/rest/v1/rpc/carimbos", "POST", "origem", 429],
    ["/storage/v1/object/fotos", "POST", "origem", 429],
    ["/readyz", "GET", "saude", 429],
  ]) {
    const chaves = []
    const recusar = { limit({ key }) { chaves.push(key); return { success: false } } }
    const req = new Request(SERVIDOR + rota, { method, headers: { "cf-connecting-ip": "192.0.2.1" } })
    const r = await worker.fetch(req, { API_LIMITES: recusar, TENTATIVAS: recusar })
    assert.equal(r.status, status)
    assert.equal(r.headers.get("retry-after"), "60")
    assert.equal(r.headers.get("cache-control"), "no-store")
    assert.deepEqual(chaves, [tipo + ":192.0.2.1"])
  }
})

test("limite da conta usa a identidade autenticada independentemente do IP", async () => {
  const sub = randomUUID(), chaves = []
  const base64 = (x) => Buffer.from(JSON.stringify(x)).toString("base64url")
  const dados = base64({ alg: "HS256", typ: "JWT" }) + "." + base64({ sub, exp: Date.now() / 1000 + 60 })
  const token = dados + "." + createHmac("sha256", SEGREDO).update(dados).digest("base64url")
  const env = {
    SEGREDO, API_LIMITES: { limit: () => ({ success: true }) },
    POR_CONTA: { limit({ key }) { chaves.push(key); return { success: false } } },
  }
  for (const ip of ["192.0.2.1", "192.0.2.2"]) {
    const req = new Request(SERVIDOR + "/rest/v1/perfis", { headers: { authorization: "Bearer " + token, "cf-connecting-ip": ip } })
    assert.equal((await worker.fetch(req, env)).status, 429)
  }
  assert.deepEqual(chaves, ["conta:" + sub, "conta:" + sub])
})

test("um endereço compartilha limite de envio entre redes e mantém tentativas de entrada separadas", async () => {
  const chaves = []
  const env = {
    TENTATIVAS: { limit: () => ({ success: true }) },
    POR_EMAIL: { limit({ key }) { chaves.push(key); return { success: false } } },
  }
  for (const [i, acao] of ["signup", "resend", "recover", "token?grant_type=password"].entries()) {
    const req = new Request(SERVIDOR + "/auth/v1/" + acao, {
      method: "POST", headers: { "cf-connecting-ip": "192.0.2." + (i + 1) },
      body: JSON.stringify({ email: i ? "  ANA@example.com " : "ana@example.com", password: "Frase para o teste", termos_versao: "2026-12-29" }),
    })
    const r = await worker.fetch(req, env)
    assert.equal(r.status, 429)
    assert.equal(r.headers.get("retry-after"), "60")
  }
  assert.equal(chaves.length, 4)
  assert.ok(chaves.every(chave => !chave.includes("@")))
  assert.deepEqual(chaves.slice(0, 3), Array(3).fill(chaves[0]))
  assert.notEqual(chaves[0], chaves[3])
})

test("interrompe o fluxo ao ultrapassar o limite mesmo sem tamanho declarado", async () => {
  let cancelou = false
  const body = new ReadableStream({ pull(c) { c.enqueue(new Uint8Array(11)) }, cancel() { cancelou = true } })
  await assert.rejects(lerBytes(new Request(SERVIDOR, { method: "POST", body, duplex: "half" }), 20), { status: 413 })
  assert.ok(cancelou)
})
