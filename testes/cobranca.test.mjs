import assert from "node:assert/strict"
import { createHmac, randomUUID } from "node:crypto"
import { test } from "node:test"
import { abrirNuvem, armazenamento } from "../scripts/nuvem-local.mjs"
import { Conta } from "../servidor/src/conta.js"

test("Compra web, reconciliação, estorno e exclusão sem acessar o provedor real", async (t) => {
  const nuvem = await abrirNuvem(null)
  t.after(() => nuvem.fechar())
  const { DB, env } = nuvem
  const conta = randomUUID()
  const termos = "2026-12-29"
  const pedido = { conta, termos, centavos: 2990 }
  const data = new Date().toISOString()
  await DB.prepare("insert into contas(id,google,email,criado_em,atualizado_em) values (?,?,?,?,?)")
    .bind(conta, "exemplo", "teste@example.com", data, data).run()
  const objeto = new Conta({ storage: armazenamento() }, env)
  objeto.inicializarPerfil({ id: conta, nome: "Teste" })
  const { sessao } = objeto.novaSessao()
  const comprar = (dados = pedido, chave = sessao) => objeto.fetch(new Request("https://conta/rest/v1/rpc/comprar_produtor",
    { method: "POST", body: JSON.stringify(dados), headers: { "x-sessao": chave } }))
  const baixar = (caminho = "download", chave = sessao) => objeto.fetch(new Request("https://conta/android/" + caminho, { headers: { "x-sessao": chave } }))
  const assinatura = () => DB.prepare("select * from contas where id=?").bind(conta).first()
  assert.equal((await comprar(pedido, "outra")).status, 401)
  assert.equal((await comprar()).status, 403)
  await objeto.tabela(new Request("https://conta/rest/v1/perfis", { method: "PATCH", body: JSON.stringify({ termos_versao: termos }) }),
    "perfis", new URLSearchParams({ id: "eq." + conta }))
  assert.equal((await comprar()).status, 404)
  assert.equal((await baixar()).status, 403)
  const apk = new Blob(["APK de ensaio local"])
  let leituras = 0
  const ensaio = {
    async head(chave) {
      assert.equal(chave, "MilhoGestor-0.1.29.apk")
      return { size: apk.size }
    },
    async get(chave) {
      assert.equal(chave, "MilhoGestor-0.1.29.apk")
      leituras++
      return { body: apk.stream(), size: apk.size }
    },
  }
  Object.assign(env, { MP_AMBIENTE: "teste", MP_TOKEN: "teste", MP_ASSINATURA: "teste", MP_RECEBEDOR: "13",
    VENDAS_WEB: "sim", SITE_VENDAS: "https://site.exemplo/" })
  assert.equal((await nuvem.pedir("/readyz")).status, 503)
  assert.equal((await comprar()).status, 409, "não vender se o Básico já for ilimitado")
  await DB.exec("update planos set max_fazendas=1,max_talhoes=5 where id='basico';update planos set preco_mensal=29.90 where id='produtor'")
  env.ANDROID_VERSAO = "0.1.29"
  env.ANDROID_APK = { get: () => assert.fail("ensaio não pode tocar no APK real") }
  assert.equal((await nuvem.pedir("/readyz")).status, 503, "sem instalador de ensaio")
  assert.equal((await comprar()).status, 503)
  env.ANDROID_APK_TESTE = ensaio
  assert.equal((await nuvem.pedir("/readyz")).status, 200)
  env.LOGIN_EMAIL = "sim"
  assert.equal((await nuvem.pedir("/readyz")).status, 503)
  delete env.LOGIN_EMAIL
  for (const outro of [{ conta: randomUUID() }, { termos: "anterior" }, { centavos: 1 }])
    assert.equal((await comprar({ ...pedido, ...outro })).status, 409)
  const checkout = "https://sandbox.mercadopago.com.br/checkout/v1/redirect?pref_id=teste"
  const p = { id: 124, collector_id: 13, transaction_amount: 29.9, currency_id: "BRL", status: "pending", live_mode: false,
    date_approved: data, date_last_updated: data }
  let preferencias = 0
  t.mock.method(globalThis, "fetch", async (url, opcoes) => {
    assert.equal(opcoes.headers.Authorization, "Bearer teste")
    if (url === "https://api.mercadopago.com/checkout/preferences") {
      preferencias++
      const pref = JSON.parse(opcoes.body)
      assert.equal(pref.items[0].unit_price, 29.9)
      assert.equal(pref.back_urls.success, "https://site.exemplo/plano?retorno=1")
      assert.ok(!opcoes.body.includes(conta))
      p.external_reference = pref.external_reference
      return Response.json({ sandbox_init_point: checkout, collector_id: 13 })
    }
    assert.equal(url, "https://api.mercadopago.com/v1/payments/" + p.id)
    return Response.json(p)
  })
  const legado = randomUUID()
  await DB.prepare(`insert into pedidos(id,conta_id,centavos,termos,criado_em,expira_em,checkout)
    values(?,?,?,?,?,'2099-01-01',?)`).bind(legado, conta, pedido.centavos, termos, data, checkout).run()
  for (let i = 0; i < 2; i++) assert.deepEqual(await (await comprar()).json(), { checkout })
  assert.equal((await DB.prepare("select estado from pedidos where id=?").bind(legado).first()).estado, "expirado")
  assert.equal(preferencias, 1)
  const notificar = async (segredo = "teste", ts = Date.now()) => {
    const assinatura = createHmac("sha256", segredo).update(`id:${p.id};request-id:evento;ts:${ts};`).digest("hex")
    const resultado = await nuvem.pedir("/pagamentos/mp?type=payment&data.id=" + p.id, {
      method: "POST", headers: { "x-request-id": "evento", "x-signature": `ts=${ts},v1=${assinatura}` },
      body: JSON.stringify({ status: "approved" }),
    })
    return resultado.status
  }
  assert.equal(await notificar("errado"), 401)
  assert.equal(await notificar("teste", Date.now() - 400000), 401)
  assert.equal(await notificar(), 200)
  assert.equal((await comprar()).status, 409, "um pagamento pendente não abre novo checkout")
  assert.equal((await objeto.cobranca("pagamentos"))[0].situacao, "pendente")
  assert.equal((await baixar()).status, 403, "pagamento pendente")
  p.status = "cancelled"
  assert.equal(await notificar(), 200)
  assert.equal((await baixar()).status, 403)
  assert.deepEqual(await (await comprar()).json(), { checkout })
  assert.equal(preferencias, 1, "a tentativa cancelada permite repetir dentro da mesma preferência")
  p.status = "approved"
  assert.equal(await notificar(), 200)
  assert.equal((await baixar()).status, 403, "a transação cancelada não pode ser reativada")
  p.id++
  for (const [campo, valor, status] of [["collector_id", 99, 403], ["live_mode", true, 403], ["transaction_amount", 1, 409], ["currency_id", "USD", 409]]) {
    const original = p[campo]
    p[campo] = valor
    assert.equal(await notificar(), status)
    p[campo] = original
  }
  assert.equal((await assinatura()).plano_id, "basico")
  assert.equal((await baixar()).status, 403, "pagamento divergente")
  assert.equal(leituras, 0)
  env.VENDAS_WEB = "nao"
  assert.equal(await notificar(), 200)
  const pago = await assinatura()
  assert.equal(pago.plano_id, "produtor")
  assert.equal((await comprar()).status, 404, "a pausa não impede a confirmação anterior")
  const [plano] = await objeto.cobranca("assinaturas")
  assert.equal(plano.vendas_ativas, false)
  assert.equal(plano.android_liberado, true)
  assert.equal((await baixar("download", "outra")).status, 401)
  assert.deepEqual(await (await baixar("versao")).json(), { versao: "0.1.29", tamanho: apk.size })
  assert.equal(leituras, 0, "consulta de versão não baixa o APK")
  const resposta = await baixar()
  assert.equal(resposta.status, 200)
  assert.equal(resposta.headers.get("content-disposition"), 'attachment; filename="MilhoGestor.apk"')
  assert.equal(resposta.headers.get("content-type"), "application/vnd.android.package-archive")
  assert.equal(resposta.headers.get("cache-control"), "private, no-store")
  assert.equal(await resposta.text(), "APK de ensaio local")
  assert.equal(leituras, 1)
  env.MP_AMBIENTE = "producao"
  assert.equal((await baixar()).status, 403, "pedido de teste não vale em produção")
  env.MP_AMBIENTE = "teste"
  delete env.ANDROID_APK_TESTE
  assert.equal((await baixar()).status, 503, "sem bucket de teste não usar o real")
  env.ANDROID_APK_TESTE = { get: async () => null }
  assert.equal((await baixar()).status, 503, "arquivo ausente")
  env.ANDROID_APK_TESTE = ensaio
  await DB.prepare("update pedidos set liberacao=null where id=?").bind(pago.pedido_atual).run()
  assert.equal((await baixar()).status, 403, "sem confirmação")
  await DB.prepare("update pedidos set liberacao=? where id=?").bind(randomUUID(), pago.pedido_atual).run()
  await DB.prepare("update contas set situacao='teste' where id=?").bind(conta).run()
  assert.equal((await baixar()).status, 403, "cortesia não vale como compra ativa")
  await DB.prepare("update contas set situacao='ativa' where id=?").bind(conta).run()
  assert.equal(pago.vence_em, new Date(Date.parse(data) + 29 * 86400000).toLocaleDateString("sv-SE", { timeZone: "America/Sao_Paulo" }))
  assert.equal(await notificar(), 200)
  assert.deepEqual(await assinatura(), pago)
  assert.equal((await objeto.cobranca("pagamentos"))[0].situacao, "pago")
  env.VENDAS_WEB = "sim"
  assert.equal((await comprar()).status, 409)
  p.id++
  assert.equal(await notificar(), 409)
  p.id--
  p.date_last_updated = null
  p.status = "refunded"
  assert.equal(await notificar(), 200)
  assert.equal((await baixar()).status, 403, "estorno bloqueia a próxima solicitação")
  assert.equal((await baixar("versao")).status, 403)
  assert.equal((await assinatura()).plano_id, "basico")
  p.status = "approved"
  await notificar()
  assert.equal((await assinatura()).plano_id, "basico")
  assert.equal((await objeto.cobranca("pagamentos"))[0].situacao, "cancelado")
  assert.equal((await baixar()).status, 403, "repetir uma aprovação não desfaz o estorno")
  p.date_last_updated = data
  p.id++
  const renovar = async () => {
    const resposta = await comprar()
    assert.equal(resposta.status, 200)
    return p.external_reference
  }
  const anterior = await renovar()
  p.status = "charged_back"
  assert.equal(await notificar(), 200)
  p.status = "approved"
  await notificar()
  assert.equal((await assinatura()).plano_id, "basico")
  p.id++
  const pendente = await renovar()
  assert.notEqual(pendente, anterior)
  await DB.prepare("update pedidos set checkout=null, criado_em='2020-01-01' where id=?").bind(pendente).run()
  const atrasado = await renovar()
  assert.notEqual(atrasado, pendente)
  await DB.prepare("update pedidos set expira_em='2020-01-01' where id=?").bind(atrasado).run()
  assert.equal(await notificar(), 409)
  assert.equal((await assinatura()).plano_id, "basico")
  assert.equal((await baixar()).status, 403, "em revisão")
  assert.equal((await DB.prepare("select estado from pedidos where id=?").bind(atrasado).first()).estado, "revisao")
  assert.equal((await comprar()).status, 409)
  await DB.prepare("update pedidos set estado='cancelado' where id=?").bind(atrasado).run()
  p.id++
  await renovar()
  assert.equal(await notificar(), 200)
  const primeira = { ...p }
  await DB.prepare("update pedidos set fim='2020-01-01' where id=?").bind(p.external_reference).run()
  await DB.prepare("update contas set vence_em='2020-01-01' where id=?").bind(conta).run()
  assert.equal((await baixar()).status, 403, "compra vencida")
  p.id++
  await renovar()
  assert.equal(await notificar(), 200)
  const renovada = await assinatura()
  assert.equal(renovada.plano_id, "produtor")
  Object.assign(p, primeira, { status: "refunded" })
  assert.equal(await notificar(), 200)
  assert.deepEqual(await assinatura(), renovada)
  assert.equal((await baixar()).status, 200, "estorno antigo não derruba renovação")
  await DB.prepare("insert into estornos(pagamento,pedido_id) select pagamento,id from pedidos where id=?").bind(renovada.pedido_atual).run()
  assert.equal((await baixar()).status, 403, "estorno registrado mesmo antes da baixa do plano")
  await DB.prepare("delete from contas where id=?").bind(conta).run()
  assert.deepEqual(await objeto.cobranca("pagamentos"), [])
  assert.equal(await notificar(), 200)
})
