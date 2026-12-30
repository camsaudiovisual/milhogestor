// O servidor da Cloudflare visto por fora, pelas mesmas rotas que o app usa.
// Com MINIFLARE=pasta/do/miniflare, roda no motor da Cloudflare em vez do node:sqlite.
import { TOTP } from "otpauth"
import assert from "node:assert/strict"
import { createHash, createHmac, randomBytes, randomUUID } from "node:crypto"
import { readFile } from "node:fs/promises"
import { after, before, test } from "node:test"
import { Conta, PASSOS } from "../servidor/src/conta.js"
import { CATEGORIAS_DESPESA } from "../src/dominio/listas.ts"
import { abrirNuvem, armazenamento, codigoDoGoogle, SEGREDO, SERVIDOR, VOLTA } from "../scripts/nuvem-local.mjs"

let nuvem, ana, beto, dadosDaAna
const DO_PRODUTOR = ["fazendas", "talhoes", "safras", "plantios", "insumos", "diario", "despesas", "acompanhamentos", "colheitas", "vendas"]
const JPEG = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), randomBytes(5000)])

const desafioDe = (v) => createHash("sha256").update(v).digest("base64url")
const authorize = (extra = {}) =>
  nuvem.pedir(`/auth/v1/authorize?${new URLSearchParams({ provider: "google", redirect_to: VOLTA, code_challenge: desafioDe("v".repeat(50)), code_challenge_method: "s256", ...extra })}`)

/** Ida ao Google e volta. Devolve o que chega ao app no endereço de retorno. */
async function passarPeloGoogle(pessoa, { cookie, verificador = "v".repeat(50), ...extra } = {}) {
  const ida = await authorize({ code_challenge: desafioDe(verificador) })
  assert.equal(ida.status, 302)
  const google = new URL(ida.headers.get("location"))
  assert.equal(google.origin, "https://accounts.google.com")
  assert.equal(google.searchParams.get("redirect_uri"), `${SERVIDOR}/auth/v1/callback`)
  const volta = new URLSearchParams({ state: google.searchParams.get("state"), code: codigoDoGoogle({ sub: pessoa.email, name: "Produtor de teste", nonce: google.searchParams.get("nonce"), ...pessoa }), ...extra })
  const r = await nuvem.pedir(`/auth/v1/callback?${volta}`, { headers: { cookie: cookie ?? ida.headers.get("set-cookie").split(";")[0] } })
  assert.equal(r.status, 302)
  const destino = r.headers.get("location")
  assert.ok(destino.startsWith(`${VOLTA}?`), destino)
  return new URLSearchParams(destino.split("?")[1])
}

const token = async (tipo, corpo) => {
  const r = await nuvem.pedir(`/auth/v1/token?grant_type=${tipo}`, { method: "POST", body: JSON.stringify(corpo) })
  return { status: r.status, ...(await r.json()) }
}
const renovar = (refresh_token) => token("refresh_token", { refresh_token })

async function entrar(email, { nome = "Produtor de teste", aceitar = true } = {}) {
  const volta = await passarPeloGoogle({ email, name: nome })
  const s = await token("pkce", { auth_code: volta.get("code"), code_verifier: "v".repeat(50) })
  assert.equal(s.status, 200, s.message)
  const conta = { ...s, id: s.user.id }
  if (aceitar) assert.equal((await mudar(conta, "perfis", conta.id, { termos_versao: "2026-12-29" })).status, 200)
  return conta
}

async function chamar(conta, metodo, caminho, corpo, cabecalhos = {}) {
  const r = await nuvem.pedir(caminho, {
    method: metodo,
    headers: { ...(conta && { authorization: `Bearer ${conta.access_token}` }), ...cabecalhos },
    body: Buffer.isBuffer(corpo) ? corpo : corpo && JSON.stringify(corpo),
  })
  const texto = await r.text()
  return { status: r.status, corpo: texto && JSON.parse(texto) }
}
const ler = async (conta, tabela, busca = "") => {
  const r = await chamar(conta, "GET", `/rest/v1/${tabela}?select=*&order=id.asc${busca}`)
  assert.equal(r.status, 200, `${tabela}: ${JSON.stringify(r.corpo)}`)
  return r.corpo
}
const gravar = (conta, tabela, linha, prefer = "resolution=merge-duplicates") =>
  chamar(conta, "POST", `/rest/v1/${tabela}`, tabela === "perfis" ? linha : { user_id: conta.id, ...linha }, { prefer })
const mudar = (conta, tabela, id, campos) => chamar(conta, "PATCH", `/rest/v1/${tabela}?id=eq.${id}&select=id`, campos)
const apagar = (conta, tabela, id) => chamar(conta, "DELETE", `/rest/v1/${tabela}?id=eq.${id}`)
const inserir = async (conta, tabela, linha) => {
  const r = await gravar(conta, tabela, { id: randomUUID(), ...linha })
  assert.equal(r.status, 200, `${tabela}: ${JSON.stringify(r.corpo)}`)
  return r.corpo[0].id
}
const recusar = async (resposta, status, codigo, motivo) => {
  const { status: s, corpo } = await resposta
  assert.deepEqual([s, corpo.code], [status, codigo], motivo)
}

const fazenda = (id = randomUUID()) => ({ id, nome: "Santa Rita", municipio: "Sorriso", uf: "MT", area_total_ha: 100 })
const talhao = (fazenda_id, id = randomUUID()) => ({ id, fazenda_id, nome: "Talhão 1", area_ha: 10 })
const enviarFoto = (conta, caminho, dados = JPEG) =>
  chamar(conta, "POST", `/storage/v1/object/fotos/${caminho}`, dados, { "x-upsert": "true", "content-type": "image/jpeg" })
const listarFotos = (conta, prefix = conta.id) => chamar(conta, "POST", "/storage/v1/object/list/fotos", { prefix, limit: 100 })
const excluir = (conta, conta_confirmada = conta.id) => chamar(conta, "POST", "/rest/v1/rpc/excluir_minha_conta", { conta_confirmada })
const forjar = (dados, segredo = SEGREDO) => {
  const corpo = [{ alg: "HS256", typ: "JWT" }, dados].map((x) => Buffer.from(JSON.stringify(x)).toString("base64url")).join(".")
  return { access_token: `${corpo}.${createHmac("sha256", segredo).update(corpo).digest("base64url")}` }
}

/** Cria uma linha em cada tabela do produtor. */
async function preencher(conta) {
  const f = await inserir(conta, "fazendas", fazenda())
  const t = await inserir(conta, "talhoes", talhao(f))
  const s = await inserir(conta, "safras", { epoca: "verao", ano_agricola: "2026/2027" })
  const p = await inserir(conta, "plantios", { safra_id: s, talhao_id: t, area_plantada_ha: 10, data_plantio: "2026-10-01", cultivar: "Híbrido A" })
  const i = await inserir(conta, "insumos", { nome: "Ureia", categoria: "fertilizante", unidade: "kg" })
  await inserir(conta, "diario", { tipo: "adubacao", data: "2026-10-20", talhao_id: t, safra_id: s, descricao: "Cobertura", insumo_id: i, quantidade: 5 })
  await inserir(conta, "despesas", { data: "2026-10-01", categoria: "adubacao", descricao: "Ureia", valor: 100, fazenda_id: f, safra_id: s, talhao_id: t, insumo_id: i, quantidade: 50 })
  await inserir(conta, "acompanhamentos", { plantio_id: p, estagio: "emergencia", data: "2026-10-08" })
  await inserir(conta, "colheitas", { safra_id: s, talhao_id: t, data: "2027-02-10", area_colhida_ha: 10, quantidade_kg: 90000 })
  await inserir(conta, "vendas", { fazenda_id: f, safra_id: s, data: "2027-03-01", sacas: 500, preco_saca: 62 })
  assert.equal((await enviarFoto(conta, `${conta.id}/${randomUUID()}.jpg`)).status, 200)
  return { fazenda: f, talhao: t, safra: s, plantio: p, insumo: i }
}

before(async () => {
  nuvem = await abrirNuvem()
  ana = await entrar("ana@exemplo.com", { nome: "Ana" })
  beto = await entrar("beto@exemplo.com")
  dadosDaAna = await preencher(ana)
})
after(() => nuvem.fechar())

test("TST-SRV-01 conta nova traz o nome do Google, o plano Básico sem limite e nenhum pagamento", async () => {
  const [perfil] = await ler(ana, "perfis")
  assert.deepEqual([perfil.id, perfil.nome, perfil.telefone, perfil.peso_saca_kg], [ana.id, "Ana", null, 60])
  const [assinatura] = await ler(ana, "assinaturas")
  assert.deepEqual([assinatura.id, assinatura.plano_id, assinatura.situacao], [ana.id, "basico", "ativa"])
  assert.deepEqual((await ler(ana, "planos")).map((p) => [p.id, p.max_fazendas, p.max_talhoes]), [["basico", null, null], ["produtor", 3, 30], ["profissional", null, null]])
  assert.deepEqual(await ler(ana, "pagamentos"), [])
  assert.equal((await ler(await entrar("sem-nome@exemplo.com", { nome: "   " }), "perfis"))[0].nome, "Produtor")
  assert.equal((await entrar("ana@exemplo.com")).id, ana.id)
  assert.equal((await ler(ana, "perfis"))[0].nome, "Ana", "entrar de novo não troca o nome")
})

test("TST-SRV-02 um produtor não alcança registros nem fotos de outro", async () => {
  for (const tabela of DO_PRODUTOR) {
    assert.deepEqual(await ler(beto, tabela), [], tabela)
    const [linha] = await ler(ana, tabela)
    assert.equal(linha.user_id, ana.id)
    assert.deepEqual((await mudar(beto, tabela, linha.id, {})).corpo, [], tabela)
    await apagar(beto, tabela, linha.id)
    assert.equal((await ler(ana, tabela)).length, 1, tabela)
  }
  await recusar(gravar(beto, "fazendas", { ...fazenda(), user_id: ana.id }), 403, "42501")
  await recusar(gravar(beto, "talhoes", talhao(dadosDaAna.fazenda)), 409, "23503")
  await recusar(gravar(beto, "perfis", { id: ana.id, nome: "Invasão" }), 403, "42501")
  await recusar(mudar(beto, "perfis", ana.id, { nome: "Invasão" }), 403, "42501")

  const [foto] = (await listarFotos(ana)).corpo
  const caminho = `${ana.id}/${foto.name}`
  assert.deepEqual((await listarFotos(beto, ana.id)).corpo, [])
  assert.deepEqual((await chamar(beto, "DELETE", "/storage/v1/object/fotos", { prefixes: [caminho] })).corpo, [])
  assert.equal((await chamar(beto, "GET", `/storage/v1/object/fotos/${caminho}`)).status, 404)
  await recusar(enviarFoto(beto, caminho), 403, "42501")
  const baixada = await nuvem.pedir(`/storage/v1/object/fotos/${caminho}`, { headers: { authorization: `Bearer ${ana.access_token}` } })
  assert.deepEqual(Buffer.from(await baixada.arrayBuffer()), JPEG)
})

test("Android recusa acesso anônimo, plano manual e sessão encerrada, mesmo com o endereço direto", async () => {
  const cliente = await entrar("android@exemplo.com")
  const caminho = "/android/download"
  for (const metodo of ["POST", "HEAD"]) assert.equal((await nuvem.pedir(caminho, { method: metodo })).status, 405)
  assert.equal((await chamar(null, "GET", caminho)).status, 401)
  assert.equal((await chamar(cliente, "GET", caminho)).status, 403)
  await nuvem.DB.prepare("update contas set plano_id='produtor', situacao='ativa', vence_em='2099-01-01' where id=?").bind(cliente.id).run()
  const baixar = () => nuvem.pedir(caminho, { headers: { authorization: "Bearer " + cliente.access_token, "x-sessao": "externa" } })
  assert.equal((await baixar()).status, 403, "plano manual não comprova pagamento")
  assert.ok(!(await ler(cliente, "assinaturas"))[0].android_liberado)
  assert.equal((await chamar(cliente, "POST", "/auth/v1/logout")).status, 204)
  assert.equal((await baixar()).status, 401, "sair deve invalidar a sessão imediatamente")
})

test("Android entrega a versão privada só à conta compradora, com sessão vigente em cada aparelho", async (t) => {
  const normal = nuvem
  const bindings = { MP_AMBIENTE: "producao", ANDROID_VERSAO: "0.1.29", VENDAS_WEB: "nao" }
  const isolada = await abrirNuvem(process.env.MINIFLARE, { bindings, r2Buckets: ["ANDROID_APK"] })
  nuvem = isolada
  t.after(async () => {
    nuvem = normal
    await isolada.fechar()
  })
  const bytes = Buffer.from("conteúdo privado de teste")
  const arquivo = "MilhoGestor-0.1.29.apk"
  if (isolada.bucket) await (await isolada.bucket("ANDROID_APK")).put(arquivo, bytes)
  else Object.assign(isolada.env, bindings, { ANDROID_APK: {
    async head(chave) { return chave === arquivo ? { size: bytes.length } : null },
    async get(chave) { return chave === arquivo ? { body: new Blob([bytes]).stream(), size: bytes.length } : null },
  } })
  const titular = await entrar("titular@exemplo.com")
  const outraSessao = await entrar("titular@exemplo.com")
  const outraConta = await entrar("visitante@exemplo.com")
  const pedir = (cliente, rota = "download") => isolada.pedir("/android/" + rota, {
    headers: { authorization: "Bearer " + cliente.access_token, origin: "https://site.exemplo" },
  })
  const pedido = randomUUID()
  const instante = new Date().toISOString()
  await isolada.DB.prepare(`insert into pedidos(id,conta_id,centavos,termos,criado_em,expira_em,pago_em,estado,
    liberacao,ambiente,pagamento,fim) values (?,?,2990,'2026-12-29',?,?,?,'pago',?,'producao','42',date('now','+29 days'))`)
    .bind(pedido, titular.id, instante, instante, instante, randomUUID()).run()
  // Mesmo apontando para o mesmo pedido, a segunda conta não é a compradora.
  await isolada.DB.prepare(`update contas set plano_id='produtor', pedido_atual=?, vence_em=date('now','+29 days')
    where id in (?,?)`).bind(pedido, titular.id, outraConta.id).run()
  assert.equal((await pedir(outraConta)).status, 403)
  assert.equal((await pedir(outraConta, "versao")).status, 403)
  assert.equal((await ler(outraConta, "assinaturas"))[0].android_liberado, false)
  assert.equal((await ler(titular, "assinaturas"))[0].android_liberado, true)
  assert.deepEqual(await (await pedir(titular, "versao")).json(), { versao: "0.1.29", tamanho: bytes.length })
  const resposta = await pedir(titular)
  assert.equal(resposta.status, 200)
  assert.equal(resposta.headers.get("cache-control"), "private, no-store")
  assert.equal(resposta.headers.get("access-control-allow-origin"), "https://site.exemplo")
  assert.equal(resposta.headers.get("content-type"), "application/vnd.android.package-archive")
  assert.deepEqual(Buffer.from(await resposta.arrayBuffer()), bytes)
  assert.equal((await chamar(titular, "POST", "/auth/v1/logout?scope=local")).status, 204)
  assert.equal((await pedir(titular)).status, 401)
  assert.equal((await pedir(titular, "versao")).status, 401)
  assert.deepEqual(Buffer.from(await (await pedir(outraSessao)).arrayBuffer()), bytes)
  await isolada.DB.prepare("insert into estornos(pagamento,pedido_id) values('42',?)").bind(pedido).run()
  assert.equal((await pedir(outraSessao)).status, 403)
  assert.equal((await pedir(outraSessao, "versao")).status, 403)
})

test("TST-SRV-03 plano, assinatura e pagamento são só para leitura", async () => {
  for (const tabela of ["planos", "assinaturas", "pagamentos"]) {
    await recusar(gravar(beto, tabela, { id: beto.id, plano_id: "profissional" }), 403, "42501", tabela)
    await recusar(mudar(beto, tabela, beto.id, { plano_id: "profissional" }), 403, "42501", tabela)
    await recusar(apagar(beto, tabela, beto.id), 403, "42501", tabela)
  }
  await recusar(apagar(beto, "perfis", beto.id), 403, "42501")
  for (const tabela of ["contas", "sessoes", "codigos", "esquema", "sqlite_master", "fazendas;drop"]) assert.equal((await chamar(beto, "GET", `/rest/v1/${tabela}`)).status, 404, tabela)
})

test("TST-SRV-04 limite do plano barra cadastro novo, mas não edição", async () => {
  const carla = await entrar("carla@exemplo.com")
  const contratar = (plano, situacao, vence) =>
    nuvem.DB.prepare("update contas set plano_id = ?, situacao = ?, vence_em = ? where id = ?").bind(plano, situacao, vence, carla.id).run()
  await nuvem.DB.prepare("update planos set max_fazendas = 1, max_talhoes = 5 where id = 'basico'").run()
  try {
    const primeira = fazenda()
    await inserir(carla, "fazendas", primeira)
    const recusada = async (motivo) => {
      const r = await gravar(carla, "fazendas", fazenda())
      assert.ok(r.status === 400 && r.corpo.message.includes("limite_do_plano"), motivo)
    }
    await recusada("Básico")
    assert.equal((await gravar(carla, "fazendas", { ...primeira, nome: "Novo nome" })).status, 200, "edição enviada como cadastro")
    assert.deepEqual((await ler(carla, "fazendas")).map((f) => f.nome), ["Novo nome"])
    await contratar("produtor", "ativa", "2000-01-01")
    await recusada("plano vencido")
    await contratar("produtor", "cancelada", null)
    await recusada("plano cancelado")
    await contratar("produtor", "ativa", "2999-01-01")
    await inserir(carla, "fazendas", fazenda())
    await contratar("basico", "ativa", null)
    for (let n = 0; n < 5; n++) await inserir(carla, "talhoes", talhao(primeira.id))
    assert.match((await gravar(carla, "talhoes", talhao(primeira.id))).corpo.message, /limite_do_plano/)
    assert.equal((await ler(carla, "talhoes")).length, 5)
  } finally {
    await nuvem.DB.prepare("update planos set max_fazendas = null, max_talhoes = null where id = 'basico'").run()
  }
})

test("TST-SRV-05 sem acesso válido, nada responde", async () => {
  const vencido = forjar({ sub: ana.id, session_id: "x", exp: 1 })
  const outro = forjar({ sub: ana.id, session_id: "x", exp: 9e9 }, "outro-segredo-0123456789-0123456789")
  const inexistente = forjar({ sub: randomUUID(), session_id: "x", exp: 9e9 })
  for (const conta of [null, { access_token: "chave-publica" }, { access_token: "a.b.c" }, { access_token: ana.refresh_token }, vencido, outro, inexistente]) {
    for (const caminho of ["/rest/v1/fazendas", "/rest/v1/planos", `/storage/v1/object/fotos/${ana.id}/${randomUUID()}.jpg`])
      assert.equal((await chamar(conta, "GET", caminho)).status, 401, caminho)
    assert.equal((await excluir({ ...conta, id: ana.id })).status, 401)
  }
  assert.equal((await chamar(ana, "POST", "/interno/v1/entrar", { id: ana.id })).status, 404)
  assert.equal((await chamar(ana, "POST", "/rest/v1/../../interno/v1/entrar", { id: ana.id })).status, 404)
})

test("TST-SRV-06 fotos ficam só na pasta do dono, em JPEG e dentro do tamanho", async () => {
  const foto = `${randomUUID()}.jpg`
  for (const nome of [`${ana.id}/${foto}`, foto, `${beto.id}/outra/${foto}`, `${beto.id}/pagina.html`]) await recusar(enviarFoto(beto, nome), 403, "42501", nome)
  assert.equal((await enviarFoto(beto, `${beto.id}/${foto}`, Buffer.from("<html>"))).status, 415)
  const pesada = Buffer.concat([JPEG, Buffer.alloc(5 * 1024 * 1024)])
  assert.equal((await enviarFoto(beto, `${beto.id}/${foto}`, pesada)).status, 413)
  assert.deepEqual((await listarFotos(beto)).corpo, [])
  const maior = pesada.subarray(0, 5 * 1024 * 1024)
  for (const dados of [JPEG, maior]) assert.equal((await enviarFoto(beto, `${beto.id}/${foto}`, dados)).status, 200)
  assert.deepEqual((await listarFotos(beto)).corpo.map((f) => f.name), [foto])
  const r = await nuvem.pedir(`/storage/v1/object/authenticated/fotos/${beto.id}/${foto}`, { headers: { authorization: `Bearer ${beto.access_token}` } })
  assert.equal(r.headers.get("content-type"), "image/jpeg")
  assert.ok(Buffer.from(await r.arrayBuffer()).equals(maior))
  assert.equal((await chamar(beto, "DELETE", "/storage/v1/object/fotos", { prefixes: [`${beto.id}/${foto}`] })).corpo.length, 1)
})

test("TST-SRV-07 valores impossíveis são recusados", async () => {
  const { safra, talhao: t, fazenda: f } = dadosDaAna
  const plantio = { safra_id: safra, talhao_id: t, area_plantada_ha: 1, data_plantio: "2026-10-01", cultivar: "A" }
  const casos = [
    ["fazendas", { ...fazenda(), area_total_ha: -1 }], ["fazendas", { ...fazenda(), area_total_ha: "10" }], ["fazendas", { ...fazenda(), area_total_ha: 1e10 }],
    ["fazendas", { ...fazenda(), area_total_ha: 0.001 }], ["fazendas", { ...fazenda(), uf: "XX" }], ["fazendas", { ...fazenda(), nome: "  " }],
    ["fazendas", { ...fazenda(), nome: "a".repeat(201) }], ["fazendas", { ...fazenda(), observacoes: "a".repeat(4001) }], ["fazendas", { ...fazenda(), nome: null }],
    ["fazendas", { ...fazenda(), nome: 5 }], ["fazendas", { ...fazenda(), coluna: 1 }], ["fazendas", { ...fazenda(), id: "1" }], ["fazendas", { id: randomUUID(), nome: "Só nome" }],
    ["safras", { epoca: "verao", ano_agricola: "2026/2030" }], ["safras", { epoca: "outono", ano_agricola: "2026/2027" }], ["safras", { epoca: "verao", ano_agricola: "26/27" }],
    ["plantios", { ...plantio, previsao_colheita: "2026-09-01" }], ["plantios", { ...plantio, data_plantio: "2026-02-30" }], ["plantios", { ...plantio, data_plantio: "now" }],
    ["plantios", { ...plantio, sementes_por_ha: 1.5 }], ["plantios", { ...plantio, populacao_ha: 3e9 }],
    ["colheitas", { safra_id: safra, talhao_id: t, data: "2027-02-10", area_colhida_ha: 1, quantidade_kg: -1 }],
    ["colheitas", { safra_id: safra, talhao_id: t, data: "2027-02-10", area_colhida_ha: 1, quantidade_kg: 1, encerrada: 1 }],
    ["diario", { tipo: "chuva", data: "2026-10-20", talhao_id: t, descricao: "X", fotos: Array(7).fill("a") }],
    ["diario", { tipo: "chuva", data: "2026-10-20", talhao_id: t, descricao: "X", fotos: "a" }],
    ["despesas", { data: "2026-10-01", categoria: "outras", descricao: "X", valor: 0, fazenda_id: f, safra_id: safra }],
    ["despesas", { data: "2026-10-01", categoria: "lazer", descricao: "X", valor: 1, fazenda_id: f, safra_id: safra }],
    ["despesas", { data: "2026-10-01", categoria: null, descricao: "X", valor: 1, fazenda_id: f, safra_id: safra }],
    ["despesas", { data: "2026-10-01", descricao: "X", valor: 1, fazenda_id: f, safra_id: safra }],
    ...[{ pago: 1 }, { pago: null }, { vencimento: "2026-02-30" }, { sacas: 0 }, { fotos: Array(7).fill("a") }].map((x) =>
      ["despesas", { data: "2026-10-01", categoria: "outras", descricao: "X", valor: 1, fazenda_id: f, safra_id: safra, ...x }]),
    ...[{ sacas: 0 }, { preco_saca: 0 }, { preco_saca: null }, { situacao: "doada" }, { data: "2026-02-30" }].map((x) =>
      ["vendas", { fazenda_id: f, safra_id: safra, data: "2027-03-01", sacas: 1, preco_saca: 60, ...x }]),
    ["acompanhamentos", { plantio_id: dadosDaAna.plantio, estagio: "vegetativo", data: "2026-10-20", outras_ocorrencias: ["seca"] }],
  ]
  for (const [tabela, linha] of casos) {
    const r = await gravar(ana, tabela, { id: randomUUID(), ...linha })
    assert.equal(r.status, 400, `${tabela} ${JSON.stringify(linha).slice(0, 200)}`)
  }
  for (const tabela of DO_PRODUTOR) assert.equal((await ler(ana, tabela)).length, 1, `${tabela} ficou com sobra`)
  for (const corpo of ["[]", "{", "null"]) assert.equal((await nuvem.pedir("/rest/v1/fazendas", { method: "POST", body: corpo, headers: { authorization: `Bearer ${ana.access_token}` } })).status, 400)
})

test("TST-SRV-08 excluir a conta apaga tudo do produtor, nada dos outros, e derruba os acessos dele", async () => {
  const davi = await entrar("davi@exemplo.com")
  await preencher(davi)
  assert.match((await excluir(davi, ana.id)).corpo.message, /conta_mudou/)
  assert.match((await excluir(davi, null)).corpo.message, /conta_mudou/)
  assert.match((await excluir(davi)).corpo.message, /fotos_restantes/)
  const fotos = (await listarFotos(davi)).corpo.map((f) => `${davi.id}/${f.name}`)
  await chamar(davi, "DELETE", "/storage/v1/object/fotos", { prefixes: fotos })
  assert.equal((await excluir(davi)).status, 204)
  assert.equal((await chamar(davi, "GET", "/rest/v1/perfis")).status, 401)
  assert.equal((await enviarFoto(davi, `${davi.id}/${randomUUID()}.jpg`)).status, 401)
  assert.equal((await renovar(davi.refresh_token)).status, 400)
  assert.equal(await nuvem.DB.prepare("select 1 from contas where id = ?").bind(davi.id).first(), null)
  for (const tabela of DO_PRODUTOR) assert.equal((await ler(ana, tabela)).length, 1, tabela)
  const denovo = await entrar("davi@exemplo.com", { aceitar: false })
  assert.notEqual(denovo.id, davi.id)
  assert.deepEqual(await ler(denovo, "fazendas"), [])
})

test("TST-SRV-09 o aceite dos termos vale uma vez, com a data do servidor, e libera a gravação", async () => {
  const ivo = await entrar("ivo@exemplo.com", { aceitar: false })
  const perfil = async () => (await ler(ivo, "perfis"))[0]
  const novo = await perfil()
  assert.deepEqual([novo.termos_versao, novo.termos_aceitos_em], [null, null])
  for (const tabela of DO_PRODUTOR) await recusar(gravar(ivo, tabela, { id: randomUUID() }), 403, "42501", tabela)
  await recusar(apagar(ivo, "fazendas", randomUUID()), 403, "42501")
  await recusar(enviarFoto(ivo, `${ivo.id}/${randomUUID()}.jpg`), 403, "42501")
  for (const campos of [{ termos_versao: "v1" }, { termos_aceitos_em: "2001-01-01" }, { termos_versao: " ", termos_aceitos_em: "2001-01-01" }]) {
    await mudar(ivo, "perfis", ivo.id, campos)
    assert.equal((await perfil()).termos_aceitos_em, null)
  }
  await mudar(ivo, "perfis", ivo.id, { termos_versao: "2026-12-29", termos_aceitos_em: "2001-01-01", criado_em: "2001-01-01" })
  const aceito = await perfil()
  assert.equal(aceito.termos_versao, "2026-12-29")
  assert.ok(Math.abs(Date.now() - Date.parse(aceito.termos_aceitos_em)) < 60_000)
  assert.equal(aceito.criado_em, novo.criado_em)
  await gravar(ivo, "perfis", { ...aceito, nome: "Ivo", termos_versao: "v2", termos_aceitos_em: null })
  assert.deepEqual({ ...(await perfil()), atualizado_em: 0 }, { ...aceito, nome: "Ivo", atualizado_em: 0 })
  await preencher(ivo)
})

test("TST-SRV-10 a despesa de um talhão é sempre da fazenda dele, e quem tem dependente não sai", async () => {
  const eva = await entrar("eva@exemplo.com")
  const { talhao: t, safra, fazenda: f } = await preencher(eva)
  const outra = await inserir(eva, "fazendas", fazenda())
  const despesa = { data: "2026-10-01", categoria: "outras", descricao: "Frete", valor: 1, safra_id: safra }
  await recusar(gravar(eva, "despesas", { ...despesa, fazenda_id: outra, talhao_id: t }), 409, "23503")
  await inserir(eva, "despesas", { ...despesa, fazenda_id: outra })
  await recusar(mudar(eva, "talhoes", t, { fazenda_id: outra }), 409, "23503")
  await recusar(apagar(eva, "fazendas", f), 409, "23503")
  assert.equal((await ler(eva, "fazendas")).length, 2)
})

test("TST-SRV-11 nenhuma ligação aponta para registro de outra conta", async () => {
  const dora = await entrar("dora@exemplo.com")
  const dela = await preencher(dora)
  const novas = {
    talhoes: talhao(dela.fazenda),
    plantios: { safra_id: dela.safra, talhao_id: dela.talhao, area_plantada_ha: 1, data_plantio: "2026-10-01", cultivar: "X" },
    diario: { tipo: "adubacao", data: "2026-10-20", talhao_id: dela.talhao, safra_id: dela.safra, descricao: "X", insumo_id: dela.insumo },
    despesas: { data: "2026-10-01", categoria: "adubacao", descricao: "X", valor: 1, fazenda_id: dela.fazenda, safra_id: dela.safra, insumo_id: dela.insumo },
    acompanhamentos: { plantio_id: dela.plantio, estagio: "vegetativo", data: "2026-10-20" },
    colheitas: { safra_id: dela.safra, talhao_id: dela.talhao, data: "2027-02-10", area_colhida_ha: 1, quantidade_kg: 0, encerrada: true },
    vendas: { fazenda_id: dela.fazenda, safra_id: dela.safra, data: "2027-03-01", sacas: 1, preco_saca: 60 },
  }
  for (const [tabela, linha] of Object.entries(novas)) {
    await inserir(dora, tabela, linha)
    for (const coluna of Object.keys(linha).filter((c) => c.endsWith("_id")))
      await recusar(gravar(dora, tabela, { ...linha, id: randomUUID(), [coluna]: dadosDaAna[coluna.replace("_id", "")] }), 409, "23503", `${tabela}.${coluna}`)
  }
  assert.ok((await ler(dora, "colheitas")).some((c) => c.encerrada === true && c.quantidade_kg === 0))
})

test("TST-SRV-12 reenvio não duplica nem desfaz correção, e as páginas trazem tudo", async () => {
  const lia = await entrar("lia@exemplo.com")
  const f = { ...fazenda(), area_total_ha: 1.005 }
  const ignorar = "resolution=ignore-duplicates,return=representation"
  assert.deepEqual((await gravar(lia, "fazendas", f, ignorar)).corpo, [{ id: f.id }])
  const [criada] = await ler(lia, "fazendas")
  assert.equal(criada.area_total_ha, 1.01)
  assert.deepEqual((await mudar(lia, "fazendas", f.id, { nome: "Corrigida", observacoes: null })).corpo, [{ id: f.id }])
  assert.deepEqual((await gravar(lia, "fazendas", f, ignorar)).corpo, [])
  const [depois] = await ler(lia, "fazendas")
  assert.deepEqual([depois.nome, depois.criado_em], ["Corrigida", criada.criado_em])
  assert.deepEqual((await mudar(lia, "fazendas", randomUUID(), { nome: "X" })).corpo, [])
  for (let i = 0; i < 4; i++) await inserir(lia, "fazendas", fazenda())
  const paginas = [...(await ler(lia, "fazendas", "&offset=0&limit=3")), ...(await ler(lia, "fazendas", "&offset=3&limit=3"))]
  assert.equal(new Set(paginas.map((x) => x.id)).size, 5)
  assert.equal((await apagar(lia, "fazendas", f.id)).status, 204)
  assert.equal((await ler(lia, "fazendas")).length, 4)
  const foto = `${lia.id}/${randomUUID()}.jpg`
  const t = await inserir(lia, "talhoes", talhao(paginas.find((x) => x.id !== f.id).id))
  await inserir(lia, "diario", { tipo: "chuva", data: "2026-10-20", talhao_id: t, descricao: "Chuva", fotos: [foto] })
  assert.deepEqual((await ler(lia, "diario"))[0].fotos, [foto])
})

test("TST-SRV-13 o acesso se renova, sobrevive a uma resposta perdida e cai quando é copiado", async () => {
  const leo = await entrar("leo@exemplo.com")
  const segundo = await renovar(leo.refresh_token)
  assert.equal(segundo.status, 200)
  assert.notEqual(segundo.refresh_token, leo.refresh_token)
  // A resposta se perdeu: o app repete o código antigo e recebe o mesmo de novo.
  assert.equal((await renovar(leo.refresh_token)).refresh_token, segundo.refresh_token)
  const terceiro = await renovar(segundo.refresh_token)
  assert.equal((await ler(terceiro, "perfis")).length, 1)
  assert.equal((await renovar(leo.refresh_token)).status, 400)
  assert.equal((await renovar(terceiro.refresh_token)).status, 400, "a sessão copiada foi encerrada")
  assert.equal((await renovar(leo.access_token)).status, 400)
  assert.equal((await renovar(undefined)).status, 400)

  const outra = await entrar("leo@exemplo.com")
  const vizinha = await entrar("leo@exemplo.com")
  assert.equal((await chamar(outra, "POST", "/auth/v1/logout?scope=local")).status, 204)
  assert.equal((await renovar(outra.refresh_token)).status, 400)
  assert.equal((await renovar(vizinha.refresh_token)).status, 200, "sair de um aparelho não derruba o outro")
})

test("TST-SRV-14 o login só volta para o app e só vale para quem começou", async () => {
  for (const extra of [{ redirect_to: "https://golpe.exemplo/" }, { redirect_to: `${VOLTA}.golpe` }, { redirect_to: "https://site.exemplo/app/outra" }, { provider: "github" }, { code_challenge: "" }, { code_challenge_method: "plain" }])
    assert.equal((await authorize(extra)).status, 400, JSON.stringify(extra))
  const pessoa = { email: "gil@exemplo.com" }
  const erro = async (p, extra) => assert.ok((await passarPeloGoogle({ ...pessoa, ...p }, extra)).get("error"), JSON.stringify([p, extra]))
  await erro({}, { cookie: "" })
  await erro({}, { cookie: "__Host-milhogestor=outro" })
  await erro({}, { code: "" })
  await erro({ aud: "outro app" })
  await erro({ iss: "https://golpe.exemplo" })
  await erro({ exp: 1 })
  await erro({ nonce: "outro" })
  await erro({ email_verified: false })
  assert.equal((await nuvem.pedir("/auth/v1/callback?code=x&state=a.b")).status, 400)
  assert.equal(await nuvem.DB.prepare("select 1 from contas where email = 'gil@exemplo.com'").first(), null)

  const volta = await passarPeloGoogle(pessoa, { verificador: "w".repeat(50) })
  const trocar = (code, code_verifier) => token("pkce", { auth_code: code, code_verifier })
  assert.equal((await trocar(volta.get("code"), "v".repeat(50))).status, 400, "outro aparelho")
  assert.equal((await trocar(volta.get("code"), "w".repeat(50))).status, 400, "código já gasto")
  for (const codigo of ["falso", `${randomUUID()}.x`, "", null]) assert.equal((await trocar(codigo, "x")).status, 400)
  const boa = await passarPeloGoogle(pessoa, { verificador: "w".repeat(50) })
  assert.equal((await trocar(boa.get("code"), "w".repeat(50))).status, 200)
  assert.equal((await trocar(boa.get("code"), "w".repeat(50))).status, 400, "uma vez só")
})

test("TST-SRV-15 só o app e o site leem as respostas pelo navegador, até as de erro", async () => {
  const pedir = (origin, method = "GET") => nuvem.pedir("/rest/v1/fazendas", { method, headers: { origin, "access-control-request-headers": "authorization,prefer" } })
  const previa = await pedir("https://site.exemplo", "OPTIONS")
  assert.deepEqual([previa.status, previa.headers.get("access-control-allow-origin"), previa.headers.get("access-control-allow-headers")], [204, "https://site.exemplo", "authorization,prefer"])
  const erro = await pedir("https://site.exemplo")
  assert.deepEqual([erro.status, erro.headers.get("access-control-allow-origin")], [401, "https://site.exemplo"])
  assert.equal((await pedir("https://golpe.exemplo", "OPTIONS")).headers.get("access-control-allow-origin"), null)
})

test("TST-SRV-17 a fazenda de exemplo, com tudo o que o app grava, vai e volta igual", async () => {
  const nina = await entrar("nina@exemplo.com")
  const exemplo = JSON.parse(await readFile(new URL("../src/dados/exemplo.json", import.meta.url), "utf8"))
  assert.deepEqual(Object.keys(exemplo).sort(), [...DO_PRODUTOR].sort())
  for (const tabela of DO_PRODUTOR) {
    for (const linha of exemplo[tabela]) assert.equal((await gravar(nina, tabela, linha, "resolution=ignore-duplicates,return=representation")).status, 200, `${tabela} ${JSON.stringify(linha)}`)
    const voltou = (await ler(nina, tabela)).map(({ criado_em, atualizado_em, user_id, ...linha }) => {
      assert.ok(Date.parse(criado_em) && Date.parse(atualizado_em) && user_id === nina.id)
      return linha
    })
    assert.deepEqual(voltou, exemplo[tabela].toSorted((a, b) => (a.id < b.id ? -1 : 1)), tabela)
  }
})

test("TST-SRV-18 se apagar os dados falhar no meio, a pessoa ainda consegue repetir a exclusão", async () => {
  // Direto na classe, porque de fora não há como quebrar o armazenamento.
  let falhar = true
  const consulta = { bind: () => consulta, run: async () => ({}) }
  const storage = {
    sql: { exec: (sql) => ({ toArray: () => (/from fotos/.test(sql) ? [] : [{ id: "eu", versao: 99 }]) }) },
    deleteAll: async () => { if (falhar) throw new Error("falhou") },
  }
  const conta = new Conta({ storage }, { DB: { prepare: () => consulta } })
  const pedir = () => conta.fetch(new Request("https://conta/rest/v1/rpc/excluir_minha_conta", { method: "POST", body: '{"conta_confirmada":"eu"}' }))
  await assert.rejects(pedir(), /falhou/)
  falhar = false
  assert.equal((await pedir()).status, 204)
  assert.equal((await pedir()).status, 401)
})

test("TST-SRV-19 o servidor aceita todas as categorias de despesa que o app oferece", async () => {
  const caio = await entrar("categorias@exemplo.com")
  const f = await inserir(caio, "fazendas", fazenda())
  const s = await inserir(caio, "safras", { epoca: "verao", ano_agricola: "2026/2027" })
  for (const categoria of Object.keys(CATEGORIAS_DESPESA)) await inserir(caio, "despesas", { data: "2026-10-01", categoria, descricao: "X", valor: 1, fazenda_id: f, safra_id: s })
})

test("TST-SRV-20 conta criada antes das categorias novas mantém as despesas e as regras ao se atualizar", async () => {
  const storage = armazenamento()
  const sql = (texto, ...valores) => storage.sql.exec(texto, ...valores).toArray()
  const [f, t, s] = [randomUUID(), randomUUID(), randomUUID()]
  const d = "2026-12-26T00:00:00.000Z"
  sql(PASSOS[0])
  sql("create table esquema (versao integer not null) strict")
  sql("insert into esquema values (1)")
  sql("insert into fazendas (id, nome, municipio, uf, area_total_ha, criado_em, atualizado_em) values (?, 'A', 'B', 'CE', 1, ?, ?)", f, d, d)
  sql("insert into talhoes (id, fazenda_id, nome, area_ha, criado_em, atualizado_em) values (?, ?, 'T', 1, ?, ?)", t, f, d, d)
  sql("insert into safras (id, epoca, ano_agricola, criado_em, atualizado_em) values (?, 'verao', '2026/2027', ?, ?)", s, d, d)
  const COLUNAS = "id, data, categoria, descricao, valor, fazenda_id, safra_id, talhao_id, insumo_id, quantidade, fornecedor, observacoes, criado_em, atualizado_em"
  const gravar = (categoria, talhao) =>
    sql(`insert into despesas (${COLUNAS}) values (?, '2026-10-01', ?, 'Frete', 10.5, ?, ?, ?, null, 2, 'Zé', 'obs', ?, ?)`, randomUUID(), categoria, f, s, talhao, d, d)
  gravar("fretes", t)
  gravar("outras", null)
  assert.throws(() => gravar("colheita", t), /CHECK/)
  const antes = sql("select * from despesas order by id")
  assert.equal(antes.length, 2)
  new Conta({ storage }, {})
  assert.deepEqual(sql("select * from despesas order by id").map((l) => ({ ...l })), antes.map((l) => ({ ...l, fotos: "[]", pago: 1, vencimento: null, sacas: null })))
  assert.equal(sql("select versao from esquema")[0].versao, PASSOS.length)
  gravar("colheita", t)
  assert.throws(() => gravar("colheita", randomUUID()), /FOREIGN KEY/)
  new Conta({ storage }, {})
  assert.equal(sql("select * from despesas").length, 3)
})

test("TST-SRV-21 o resumo das tabelas muda a cada gravação, correção e exclusão, e só na tabela mexida", async () => {
  const rui = await entrar("rui@exemplo.com")
  const carimbos = async () => {
    const r = await chamar(rui, "POST", "/rest/v1/rpc/carimbos", {})
    assert.equal(r.status, 200)
    return r.corpo
  }
  const mudaram = async (acao) => {
    const antes = await carimbos()
    await acao()
    const depois = await carimbos()
    return Object.keys(depois).filter((t) => depois[t] !== antes[t])
  }
  const esperar = () => new Promise((ok) => setTimeout(ok, 5)) // a data do servidor tem milésimos
  assert.deepEqual(Object.keys(await carimbos()).sort(), ["perfis", ...DO_PRODUTOR].sort())
  assert.deepEqual(await mudaram(() => {}), [])
  let a, b
  assert.deepEqual(await mudaram(async () => void (a = await inserir(rui, "fazendas", fazenda()))), ["fazendas"])
  await inserir(rui, "fazendas", fazenda())
  await esperar()
  assert.deepEqual(await mudaram(() => mudar(rui, "fazendas", a, { nome: "Outra" })), ["fazendas"])
  // Apagar uma e criar outra mantém o total: a troca ainda aparece.
  assert.deepEqual(await mudaram(async () => { await apagar(rui, "fazendas", a); b = await inserir(rui, "fazendas", fazenda()) }), ["fazendas"])
  assert.deepEqual(await mudaram(() => apagar(rui, "fazendas", b)), ["fazendas"])
  assert.equal((await chamar(null, "POST", "/rest/v1/rpc/carimbos", {})).status, 401)
})

test("TST-SRV-22 contas a pagar, vendas e ocorrências extras vão e voltam iguais", async () => {
  const iza = await entrar("iza@exemplo.com")
  const { fazenda: f, safra, plantio } = await preencher(iza)
  const foto = `${iza.id}/${randomUUID()}.jpg`
  const casos = {
    despesas: { data: "2026-10-01", categoria: "outras", descricao: "X", valor: 6200, fazenda_id: f, safra_id: safra, pago: false, vencimento: "2027-03-30", sacas: 100.5, fotos: [foto] },
    vendas: { fazenda_id: f, safra_id: safra, data: "2026-11-01", situacao: "contrato", sacas: 1000, preco_saca: 61.5, comprador: "Cerealista", observacoes: null },
    acompanhamentos: { plantio_id: plantio, estagio: "vegetativo", data: "2026-10-20", ocorrencia: "praga", outras_ocorrencias: ["vento", "daninhas"] },
  }
  for (const [tabela, linha] of Object.entries(casos)) {
    const id = await inserir(iza, tabela, linha)
    const voltou = (await ler(iza, tabela)).find((l) => l.id === id)
    for (const [c, v] of Object.entries(linha)) assert.deepEqual(voltou[c], v, `${tabela}.${c}`)
  }
  // Versão anterior do app: não manda as colunas novas, e o que já estava lá continua.
  const [conta] = (await ler(iza, "despesas")).filter((d) => !d.pago)
  await gravar(iza, "despesas", { id: conta.id, data: "2026-10-02", categoria: "outras", descricao: "Y", valor: 6200, fazenda_id: f, safra_id: safra })
  const depois = (await ler(iza, "despesas")).find((d) => d.id === conta.id)
  assert.deepEqual([depois.descricao, depois.pago, depois.vencimento, depois.fotos], ["Y", false, "2027-03-30", [foto]])
})

test("TST-SRV-23 depois de sair, o acesso já emitido não abre mais nada, e o outro aparelho continua", async () => {
  const celular = await entrar("leo@exemplo.com")
  const outro = await entrar("leo@exemplo.com")
  assert.equal((await chamar(celular, "POST", "/auth/v1/logout")).status, 204)
  await recusar(chamar(celular, "GET", "/rest/v1/perfis"), 401, "PGRST301")
  await recusar(chamar({ access_token: celular.access_token }, "GET", "/rest/v1/perfis", undefined, { "x-sessao": "outra" }), 401, "PGRST301")
  await recusar(listarFotos(celular), 401, "PGRST301")
  assert.equal((await ler(outro, "perfis")).length, 1)
})

test("TST-SRV-24 conta sem espaço recusa registro e foto, mas ainda lê e apaga", async () => {
  const storage = armazenamento()
  const conta = new Conta({ storage }, { DB: { prepare: () => ({ bind: () => ({ first: async () => ({ limite: null }) }) }) } })
  const id = randomUUID()
  const { codigo } = await conta.entrar({ id, nome: "Cheia", desafio: desafioDe("v") })
  const { sessao } = await conta.trocar({ codigo, verificador: "v" })
  const pedir = async (method, caminho, corpo) =>
    (await conta.fetch(new Request(`https://conta${caminho}`, { method, headers: { "x-sessao": sessao }, body: Buffer.isBuffer(corpo) ? corpo : corpo && JSON.stringify(corpo) }))).status
  const f = fazenda()
  assert.equal(await pedir("PATCH", `/rest/v1/perfis?id=eq.${id}`, { termos_versao: "2026-12-29" }), 200)
  assert.equal(await pedir("POST", "/rest/v1/fazendas", f), 200)
  storage.sql.databaseSize = 501 * 1024 * 1024
  assert.equal(await pedir("POST", "/rest/v1/fazendas", fazenda()), 413)
  assert.equal(await pedir("PATCH", `/rest/v1/fazendas?id=eq.${f.id}`, { nome: "Outra" }), 413)
  assert.equal(await pedir("POST", `/storage/v1/object/fotos/${id}/${randomUUID()}.jpg`, JPEG), 413)
  assert.equal(await pedir("GET", "/rest/v1/fazendas"), 200)
  assert.equal(await pedir("DELETE", `/rest/v1/fazendas?id=eq.${f.id}`), 204)
})

test("TST-SRV-25 a lista de fotos só aceita endereço de foto", async () => {
  const eva = await entrar("eva@exemplo.com")
  const { talhao: talhao_id } = await preencher(eva)
  const linha = (fotos) => ({ id: randomUUID(), tipo: "chuva", data: "2026-10-01", talhao_id, descricao: "Chuva", fotos })
  const boa = `${eva.id}/${randomUUID()}.jpg`
  await recusar(gravar(eva, "diario", linha([`${beto.id}/${randomUUID()}.jpg`])), 403, "42501")
  for (const ruim of ["qualquer coisa", "", `../${boa}`, `${boa}/x`, boa.replace(".jpg", ".svg"), boa.replace("/", "-")])
    await recusar(gravar(eva, "diario", linha([boa, ruim])), 400, "22P02", ruim)
  assert.equal((await gravar(eva, "diario", linha([boa]))).status, 200)
})

test("TST-SRV-26 sondas só leem, sem expor conta, cache ou rota administrativa", async () => {
  for (const caminho of ["/healthz", "/readyz"]) {
    const r = await nuvem.pedir(caminho)
    assert.equal(r.status, 200)
    assert.deepEqual(await r.json(), { status: "ok", servico: "milhogestor" })
    assert.equal((await nuvem.pedir(caminho, { method: "POST" })).status, 405)
  }
  assert.equal((await chamar(ana, "POST", "/ops/pitr", {})).status, 404)
  assert.equal((await chamar(ana, "POST", "/interno/v1/verificar", {})).status, 404)
  for (const caminho of ["/readyz", "/rest/v1/perfis", "/auth/v1/authorize", "/inexistente"]) {
    const r = await nuvem.pedir(caminho)
    assert.equal(r.headers.get("cache-control"), "no-store")
    assert.equal(r.headers.get("x-content-type-options"), "nosniff")
    assert.equal(r.headers.get("x-frame-options"), "DENY")
    assert.match(r.headers.get("content-security-policy"), /frame-ancestors 'none'/)
    assert.match(r.headers.get("strict-transport-security"), /max-age=/)
    assert.match(r.headers.get("server-timing"), /^app;dur=/)
  }
})

test("TST-SRV-27 limite do JSON considera bytes e rejeita UTF-8 inválido", async () => {
  const grande = { nome: "á".repeat(100_001) }
  await recusar(gravar(ana, "fazendas", grande), 413, "muito_grande")
  const invalido = Buffer.concat([Buffer.from('{"nome":"'), Buffer.from([0xff]), Buffer.from('"}')])
  await recusar(chamar(ana, "POST", "/rest/v1/fazendas", invalido), 400, "PGRST102")
})

test("TST-SRV-28 Google não vincula nem substitui uma identidade por e-mail", async () => {
  const id = randomUUID(), data = new Date().toISOString()
  const email = "isolada@example.com"
  await nuvem.DB.prepare("insert into contas (id, firebase_uid, email, criado_em, atualizado_em) values (?, ?, ?, ?, ?)")
    .bind(id, "teste-por-email", email, data, data).run()
  for (const sub of ["outra-pessoa", "ana@exemplo.com"]) {
    const volta = await passarPeloGoogle({ sub, email: email.toUpperCase() })
    assert.equal(volta.get("error_code"), "identity_conflict")
    assert.equal(volta.has("code"), false)
  }
  const isolada = await nuvem.DB.prepare("select id, google from contas where email = ?").bind(email).first()
  assert.equal(isolada.id, id)
  assert.equal(isolada.google, null)
  const original = await nuvem.DB.prepare("select email from contas where id = ?").bind(ana.id).first()
  assert.equal(original.email, "ana@exemplo.com")
  assert.equal((await ler(ana, "fazendas")).length, 1)
})

test("Cadastro rejeita aceite ausente ou desatualizado antes de contatar o Firebase", async () => {
  for (const termos_versao of [undefined, false, true, "2020-01-01"]) {
    const r = await chamar(null, "POST", "/auth/v1/signup", {
      email: "aceite@example.com", password: "frase de teste segura", termos_versao,
    })
    assert.equal(r.status, 400)
    assert.equal(r.corpo.code, "termos_invalidos")
  }
})

test("TST-SRV-29 dados de cadastro inválidos não criam conta nem devolvem a senha", async () => {
  for (const [email, senha, codigo] of [["sem-endereco", "Senha de teste local", "email_address_invalid"],
    ["teste-curto@example.com", "curta", "weak_password"], ["teste-grande@example.com", "a".repeat(129), "weak_password"]]) {
    const r = await chamar(null, "POST", "/auth/v1/signup", { email, password: senha })
    assert.equal(r.status, 400)
    assert.equal(r.corpo.code, codigo)
    assert.ok(!JSON.stringify(r.corpo).includes(senha))
    assert.equal(await nuvem.DB.prepare("select id from contas where email = ?").bind(email).first(), null)
  }
})

const configurar = (s, acao, codigo) => chamar(s, "POST", "/rest/v1/rpc/autenticador", { acao, codigo })
async function primeiroFator(email) {
  const volta = await passarPeloGoogle({ email })
  const resposta = await token("pkce", { auth_code: volta.get("code"), code_verifier: "v".repeat(50) })
  assert.equal(resposta.status, 401)
  assert.equal(resposta.error, "mfa_required")
  assert.ok(resposta.ticket && !resposta.access_token && !resposta.refresh_token)
  return resposta.ticket
}

test("MFA confirma antes de ativar, revoga outros aparelhos e consome cada código uma vez", async () => {
  const email = "duplo@exemplo.com"
  const outro = await entrar(email)
  const s = await entrar(email)
  const { segredo, reserva } = (await configurar(s, "preparar")).corpo
  assert.equal((await configurar(s, "estado")).corpo.ativa, false)
  const totp = new TOTP({ secret: segredo })
  const anterior = totp.generate({ timestamp: Date.now() - 30000 })
  await recusar(configurar(outro, "ativar", anterior), 400, "codigo_invalido")
  assert.equal((await configurar(s, "ativar", anterior)).corpo.ativa, true)
  assert.equal((await configurar(outro, "estado")).status, 401)
  assert.equal((await renovar(outro.refresh_token)).status, 400)
  await recusar(excluir(s), 400, "codigo_invalido")
  const ticket = await primeiroFator(email)
  assert.equal((await token("mfa", { ticket, codigo: anterior })).status, 400)
  const codigo = totp.generate()
  const tentativas = await Promise.all([token("mfa", { ticket, codigo }), token("mfa", { ticket, codigo })])
  assert.deepEqual(tentativas.map(r => r.status).sort(), [200, 400])
  const sessao = tentativas.find(r => r.status === 200)
  assert.equal((await ler(sessao, "perfis"))[0].id, s.id)
  await recusar(configurar(sessao, "desativar", codigo), 400, "codigo_invalido")
  const perdido = await primeiroFator(email)
  const recuperada = await token("mfa", { ticket: perdido, codigo: reserva })
  assert.equal(recuperada.status, 200)
  assert.equal((await configurar(recuperada, "estado")).corpo.ativa, false)
  assert.equal((await configurar(s, "estado")).status, 401)
  assert.equal((await token("mfa", { ticket: perdido, codigo: reserva })).status, 400)
})

test("MFA limita erros por conta mesmo entre pedidos de login diferentes", async () => {
  const email = "limite-mfa@exemplo.com"
  const s = await entrar(email)
  const { segredo } = (await configurar(s, "preparar")).corpo
  assert.equal((await configurar(s, "ativar", new TOTP({ secret: segredo }).generate())).status, 200)
  const ticket = await primeiroFator(email)
  for (let i = 0; i < 5; i++) assert.equal((await token("mfa", { ticket, codigo: "errado" })).status, 400)
  assert.equal((await token("mfa", { ticket: await primeiroFator(email), codigo: "errado" })).status, 429)
})

test("MFA protege e-mail, cifra a chave e exige login recente para ativação", async () => {
  const conta = new Conta({ storage: armazenamento() }, { CHAVE_MFA: "ab".repeat(32) })
  const id = randomUUID()
  const { sessao } = await conta.interno("email", { id, refresh: "renovacao" })
  const rpc = (acao, codigo) => conta.fetch(new Request("https://conta/rest/v1/rpc/autenticador", {
    method: "POST", headers: { "x-sessao": sessao }, body: JSON.stringify({ acao, codigo }),
  }))
  const { segredo, reserva } = await (await rpc("preparar")).json()
  const registro = JSON.stringify(conta.sql("select * from autenticador"))
  assert.ok(!registro.includes(segredo) && !registro.includes(reserva))
  const otp = new TOTP({ secret: segredo })
  const codigo = otp.generate({ timestamp: Date.now() - 30000 })
  assert.equal((await rpc("ativar", codigo)).status, 200)
  const { desafio, sessao: antes } = await conta.interno("email", { id, refresh: "outra" })
  assert.ok(desafio && !antes)
  const novo = await conta.interno("mfa", { desafio, codigo: otp.generate() })
  assert.equal(conta.sql("select firebase_refresh from sessoes_email where id=?", novo.sessao)[0].firebase_refresh, "outra")
  assert.equal((await rpc("desativar", otp.generate({ timestamp: Date.now() + 30000 }))).status, 200)
  assert.equal((await rpc("preparar")).status, 200)
  conta.sql("update autenticador set vence=0")
  assert.equal((await (await rpc("ativar", "000000")).json()).code, "configuracao_expirada")
  assert.equal(conta.sql("select count(*) as n from tentativas_mfa")[0].n, 0)
  conta.sql("update inicio_sessao set inicio=0")
  assert.equal((await rpc("preparar")).status, 403)
})

test("Filtro do Worker aplica origens, métodos e tamanho antes da API", async () => {
  const alvo = "/rest/v1/rpc/autenticador"
  const pedir = (headers, method = "POST") => chamar(ana, method, alvo, { acao: "estado" }, headers)
  assert.equal((await pedir({ origin: "https://site.exemplo" })).status, 200)
  assert.equal((await pedir({ origin: "https://fora.invalid" })).status, 403)
  assert.equal((await pedir({ "x-http-method-override": "DELETE" })).status, 400)
  assert.equal((await pedir({}, "PUT")).status, 405)
  assert.equal((await chamar(ana, "POST", alvo + "/extra", {})).status, 404)
  assert.equal((await nuvem.pedir(alvo + "?q=" + "x".repeat(8200))).status, 414)
})

// Por último: quebra a lista central.
test("TST-SRV-16 falha do servidor responde 503, e nem a sessão nem a conta se perdem", async () => {
  await nuvem.DB.prepare("alter table contas rename to contas_fora").run()
  assert.equal((await nuvem.pedir("/readyz")).status, 503)
  assert.equal((await nuvem.pedir("/healthz")).status, 200)
  const r = await renovar(ana.refresh_token)
  assert.equal(r.status, 503)
  assert.equal((await gravar(ana, "fazendas", fazenda())).status, 503)
  const fotos = (await listarFotos(ana)).corpo.map((f) => `${ana.id}/${f.name}`)
  await chamar(ana, "DELETE", "/storage/v1/object/fotos", { prefixes: fotos })
  assert.equal((await excluir(ana)).status, 503)
  assert.ok((await passarPeloGoogle({ email: "ana@exemplo.com" })).get("error"))
  await nuvem.DB.prepare("alter table contas_fora rename to contas").run()
  assert.equal((await ler(ana, "fazendas")).length, 1)
  assert.equal((await renovar(ana.refresh_token)).status, 200)
})
