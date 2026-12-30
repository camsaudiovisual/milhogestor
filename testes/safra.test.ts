import assert from "node:assert/strict"
import { test } from "node:test"
import { avisosDoCelular } from "../src/dominio/avisos.ts"
import { alertas, chuvaMedia, chuvaPorMes, chuvaPorTalhao, contasAPagar, evolucao, linhaDoTempo, rankingDeCultivares, resultadoPorTalhao, resumo, semChuva } from "../src/dominio/calculos.ts"
import { calendarioDoPlantio, condicaoDePulverizacao, descontarRomaneio, repartir, ROMANEIO_PADRAO } from "../src/dominio/campo.ts"
import { montarCsv, planilha, textoDaOcorrencia, textoDoResumo } from "../src/dominio/envios.ts"
import { dependentes } from "../src/dominio/ligacoes.ts"
import { montarRelatorio } from "../src/dominio/relatorios.ts"
import { acharMunicipio, condicaoDoCeu, fraseDaSemana, lerPrevisao } from "../src/dominio/tempo.ts"
import type { Colheita, Dados, Despesa, Diario, Plantio, Venda } from "../src/dominio/tipos.ts"
import { interpretarFala } from "../src/dominio/voz.ts"
import { crc32, criarZip, lerZip } from "../src/lib/zip.ts"

const plantio = (x: Partial<Plantio>): Plantio => ({
  id: "p1", safra_id: "s1", talhao_id: "t1", area_plantada_ha: 10, data_plantio: "2026-10-01", cultivar: "K9606", sementes_por_ha: null, espacamento_cm: null,
  populacao_ha: null, adubacao: null, fertilizante_kg_ha: null, previsao_colheita: null, produtividade_esperada_sc_ha: 100, observacoes: null, ...x,
})
const colheita = (x: Partial<Colheita>): Colheita => ({
  id: "c1", safra_id: "s1", talhao_id: "t1", data: "2027-02-10", area_colhida_ha: 10, quantidade_kg: 60_000, peso_saca_kg: 60, preco_saca: null, encerrada: false, observacoes: null, fotos: [], ...x,
})
const despesa = (x: Partial<Despesa>): Despesa => ({
  id: "d1", data: "2026-10-01", categoria: "outras", descricao: "Gasto", valor: 1, fazenda_id: "f1", safra_id: "s1", talhao_id: null, insumo_id: null, quantidade: null,
  fornecedor: null, observacoes: null, pago: true, vencimento: null, sacas: null, fotos: [], ...x,
})
const venda = (x: Partial<Venda>): Venda => ({
  id: "v1", fazenda_id: "f1", safra_id: "s1", data: "2027-03-01", situacao: "entregue", sacas: 400, preco_saca: 70, comprador: null, observacoes: null, ...x,
})
const chuva = (x: Partial<Diario>): Diario => ({
  id: "h1", tipo: "chuva", situacao: "feita", data: "2026-11-01", talhao_id: "t1", safra_id: "s1", descricao: "Chuva", insumo_id: null, quantidade: 20, unidade: "mm", observacoes: null, fotos: [], ...x,
})

// T1: 10 ha, 1.000 sc colhidas. T2: 30 ha a 100 sc/ha no campo. Previsão de R$ 60 a saca.
const base: Dados = {
  perfis: [], insumos: [{ id: "i1", nome: "Ureia", categoria: "fertilizante", unidade: "kg", estoque_inicial: 0, estoque_minimo: null, preco_compra: null, fornecedor: null }],
  fazendas: [{ id: "f1", nome: "Santa Rita", municipio: "Rio Verde", uf: "GO", area_total_ha: 50, observacoes: null }],
  talhoes: [["t1", "Baixada", 10], ["t2", "Baixada Velha", 30]].map(([id, nome, area]) => ({
    id: String(id), nome: String(nome), area_ha: Number(area), fazenda_id: "f1", tipo_solo: null, historico: null, observacoes: null,
  })),
  safras: [{ id: "s1", epoca: "verao", ano_agricola: "2026/2027", preco_saca_previsto: 60 }],
  plantios: [plantio({}), plantio({ id: "p2", talhao_id: "t2", area_plantada_ha: 30, cultivar: "P3707" })],
  colheitas: [colheita({})],
  despesas: [despesa({ valor: 120_000 })],
  diario: [], acompanhamentos: [], vendas: [], planos: [], assinaturas: [], pagamentos: [],
}
const recorte = { safraId: "s1", fazendaId: null }
const perto = (a: number | null, b: number) => assert.ok(a != null && Math.abs(a - b) < 0.001, `${a} deveria ser ${b}`)

test("TST-DOM-40 venda em lote sai do saldo e entra pelo preço dela, sem contar o milho duas vezes", () => {
  const antes = resumo(base, recorte)
  assert.deepEqual([antes.vendas, antes.saldoDeMilho, antes.receitaEstimada], [0, 1000, 240_000])
  const d = { ...base, vendas: [venda({})] }
  const q = resumo(d, recorte)
  assert.deepEqual([q.vendas, q.vendido, q.saldoDeMilho, q.precoMedioVendido], [28_000, 400, 600, 70])
  // 400 a R$ 70 e as outras 3.600 (600 colhidas e 3.000 no campo) a R$ 60.
  perto(q.receitaEstimada, 28_000 + 3600 * 60)
  assert.equal(evolucao(d, recorte).at(-1)!.vendas, 28_000)
  // Vendida na própria colheita: o lote só pode sair do que ainda está no campo.
  const misto = resumo({ ...d, colheitas: [colheita({ preco_saca: 65 })] }, recorte)
  perto(misto.receitaEstimada, 65_000 + 28_000 + 2600 * 60)
  assert.equal(misto.saldoDeMilho, -400)
  // Tudo combinado em contrato: o preço previsto deixa de fazer falta.
  const semPrevisao = { ...base, safras: [{ ...base.safras[0], preco_saca_previsto: null }] }
  assert.equal(resumo(semPrevisao, recorte).resultadoEstimado, null)
  perto(resumo({ ...semPrevisao, vendas: [venda({ sacas: 4000, situacao: "contrato" })] }, recorte).resultadoEstimado, 160_000)
  assert.match(dependentes(d, "safras", "s1")!, /1 venda/)
  assert.match(dependentes(d, "fazendas", "f1")!, /1 venda/)
})

test("Venda além da produção fica separada dos talhões e não infla o preço médio da safra", () => {
  const d = {
    ...base,
    plantios: [plantio({ area_plantada_ha: 20 })], colheitas: [],
    despesas: [despesa({ valor: 1000 })],
    vendas: [venda({ sacas: 5000, preco_saca: 60 })],
  }
  const q = resumo(d, recorte)
  perto(q.pontoDeEquilibrio, 1000 / 20 / 60)
  assert.deepEqual([q.vendas, q.producaoEstimada, q.sacasExcedentes, q.receitaExcedente], [300_000, 2000, 3000, 180_000])
  const talhoes = resultadoPorTalhao(d, recorte)
  perto(talhoes.reduce((s, l) => s + l.receitaPorHa! * l.areaPlantada, 0) + q.receitaExcedente, q.receitaEstimada)
  const outra = { ...base.fazendas[0], id: "f2" }
  const semMisturar = resumo({
    ...base, fazendas: [...base.fazendas, outra],
    vendas: [venda({ fazenda_id: outra.id, sacas: 100, preco_saca: 70, situacao: "contrato" })],
  }, { safraId: "s1", fazendaId: null })
  assert.deepEqual([semMisturar.sacasExcedentes, semMisturar.receitaExcedente], [100, 7000])
  perto(semMisturar.pontoDeEquilibrio, 120_000 / 40 / 60)
})

test("TST-DOM-26 ponto de equilíbrio é o custo por hectare dividido pelo preço médio", () => {
  perto(resumo(base, recorte).pontoDeEquilibrio, 120_000 / 40 / 60)
  assert.equal(resumo({ ...base, safras: [{ ...base.safras[0], preco_saca_previsto: null }] }, recorte).pontoDeEquilibrio, null)
  assert.equal(resumo({ ...base, plantios: [], colheitas: [] }, recorte).pontoDeEquilibrio, null)
})

test("TST-DOM-27 a receita dos talhões fecha com a da safra, e o ranking não junta cultivares do mesmo talhão", () => {
  const d = { ...base, vendas: [venda({})] }
  const linhas = resultadoPorTalhao(d, recorte)
  perto(linhas.reduce((s, l) => s + l.receitaPorHa! * l.areaPlantada, 0), resumo(d, recorte).receitaEstimada)
  perto(linhas.reduce((s, l) => s + l.custoPorHa! * l.areaPlantada, 0), 120_000)
  const colhidos = { ...base, colheitas: [colheita({}), colheita({ id: "c2", talhao_id: "t2", area_colhida_ha: 30, quantidade_kg: 270_000 })] }
  const { linhas: cultivares, misturados } = rankingDeCultivares(colhidos, recorte)
  assert.deepEqual(cultivares.map((c) => [c.cultivar, c.produtividade, c.lucroPorHa]), [["P3707", 150, 6000], ["K9606", 100, 3000]])
  assert.equal(misturados, 0)
  const dividido = rankingDeCultivares({ ...colhidos, plantios: [...base.plantios, plantio({ id: "p3", cultivar: "Outra" })] }, recorte)
  assert.deepEqual([dividido.linhas.map((c) => c.cultivar), dividido.misturados], [["P3707"], 1])
})

test("TST-DOM-28 relatório de um talhão leva só a parte dele nas vendas em lote", () => {
  const colheitas = [colheita({}), colheita({ id: "c2", talhao_id: "t2", area_colhida_ha: 30, quantidade_kg: 180_000 })]
  const d = { ...base, colheitas, vendas: [venda({})] }
  const vendas = (talhaoId: string) => {
    const r = montarRelatorio(d, "resultado", { safraId: "s1", fazendaId: "", talhaoId, de: "", ate: "" })
    const b = r.blocos[0]
    assert.ok(b.tipo === "resumo")
    return b.itens.find(([rotulo]) => rotulo === "Vendas da colheita")![1]
  }
  assert.deepEqual([vendas("t1"), vendas("t2"), vendas("")], ["R$ 7.000,00", "R$ 21.000,00", "R$ 28.000,00"])
  assert.doesNotMatch(JSON.stringify(montarRelatorio(d, "despesas", { safraId: "", fazendaId: "", talhaoId: "", de: "", ate: "" })), /NaN|undefined|null/)
})

test("TST-DOM-29 a conta a pagar entra no custo e avisa antes de vencer", () => {
  const contas = [
    despesa({ id: "a", descricao: "Ureia", pago: false, vencimento: "2026-12-20", valor: 100 }), despesa({ id: "b", descricao: "Semente", pago: false, vencimento: "2026-12-30", valor: 6000, sacas: 100 }),
    despesa({ id: "c", pago: false, vencimento: "2027-03-30" }), despesa({ id: "d", pago: false }), despesa({ id: "e", vencimento: "2026-12-01" }),
  ]
  const d = { ...base, despesas: contas }
  assert.equal(resumo(d, recorte).gastos, 6103)
  assert.deepEqual(contasAPagar(contas).map((x) => x.id), ["a", "b", "c", "d"])
  const avisos = alertas(d, "2026-12-27").filter((a) => a.id.startsWith("conta-"))
  assert.deepEqual(avisos.map((a) => [a.id, a.nivel]), [["conta-a", "grave"], ["conta-b", "atencao"]])
  assert.match(avisos[1].texto, /R\$ 6\.000,00, ou 100 sacas, vence em 3 dias/)
})

test("TST-DOM-30 a chuva é média pela área, e a falta dela só conta onde há registro", () => {
  const d = { ...base, colheitas: [], diario: [chuva({ quantidade: 40 }), chuva({ id: "h2", talhao_id: "t2", quantidade: 20, data: "2026-12-20" }), chuva({ id: "h3", situacao: "planejada", quantidade: 99 })] }
  const linhas = chuvaPorTalhao(d, recorte)
  assert.deepEqual(linhas.map((l) => [l.talhao.id, l.mm, l.ultima]), [["t1", 40, "2026-11-01"], ["t2", 20, "2026-12-20"]])
  perto(chuvaMedia(linhas), 25)
  assert.equal(chuvaMedia([]), null)
  const secos = (x: Partial<Dados>) => semChuva({ ...d, ...x }, recorte, "2026-12-27").map((s) => [s.talhaoId, s.dias])
  assert.deepEqual(secos({}), [["t1", 56]])
  assert.deepEqual(secos({ diario: [] }), [], "sem registro, não dá para dizer que faltou chuva")
  assert.deepEqual(secos({ colheitas: [colheita({})] }), [], "talhão já colhido")
  assert.deepEqual(secos({ diario: [...d.diario, chuva({ id: "h4", tipo: "irrigacao", data: "2026-12-26" })] }), [], "irrigação também é água")
  const estagio = (e: "florescimento" | "maturacao") => ({ ...d, acompanhamentos: [{ id: "a", plantio_id: "p1", estagio: e, data: "2026-12-01", ocorrencia: null, outras_ocorrencias: [], observacoes: null, fotos: [] }] })
  assert.equal(alertas(estagio("florescimento"), "2026-12-27").find((a) => a.id === "chuva-p1")?.nivel, "grave")
  assert.equal(alertas(estagio("maturacao"), "2026-12-27").find((a) => a.id === "chuva-p1"), undefined)
})

test("TST-DOM-31 romaneio desconta só o que passa do aceito, um desconto sobre o outro", () => {
  const carga = { bruto: 10_000, umidade: 14, impureza: 1, ardidos: 6, ...ROMANEIO_PADRAO }
  assert.equal(descontarRomaneio(carga).liquido, 10_000)
  assert.equal(descontarRomaneio({ ...carga, umidade: 10, impureza: 0, ardidos: 0 }).liquido, 10_000, "carga seca não ganha peso")
  perto(descontarRomaneio({ ...carga, umidade: 22.6 }).liquido, 9000)
  const r = descontarRomaneio({ ...carga, umidade: 22.6, impureza: 10.9, ardidos: 16 })
  assert.deepEqual([r.porImpureza, r.porUmidade, r.porArdidos, r.liquido].map((n) => Math.round(n)), [1000, 900, 810, 7290])
})

test("TST-DOM-32 calendário do ciclo e semáforo da pulverização", () => {
  assert.deepEqual(calendarioDoPlantio("2026-12-20").slice(0, 3).map((t) => t.data), ["2026-12-27", "2027-01-03", "2027-01-11"])
  const bom = { vento: 6, umidade: 70, temperatura: 25, chuva: 0, chanceDeChuva: 5 }
  assert.deepEqual(condicaoDePulverizacao(bom), { nivel: "boa", motivos: [] })
  for (const [mudanca, nivel] of [[{ vento: 16 }, "ruim"], [{ vento: 11 }, "atencao"], [{ vento: 1 }, "atencao"], [{ umidade: 45 }, "ruim"], [{ temperatura: 33 }, "ruim"], [{ chuva: 1 }, "ruim"], [{ chanceDeChuva: 40 }, "atencao"]] as const)
    assert.equal(condicaoDePulverizacao({ ...bom, ...mudanca }).nivel, nivel, JSON.stringify(mudanca))
})

test("TST-DOM-33 a fala preenche o formulário certo e não adivinha o que não ouviu", () => {
  const ouvir = (t: string) => interpretarFala(t, base, "2026-12-27")
  assert.deepEqual(ouvir("Choveu 25 mm no talhão Baixada Velha ontem"), {
    rota: "/diario/novo", valores: { data: "2026-12-26", descricao: "Chuva", talhao_id: "t2", tipo: "chuva", situacao: "feita", quantidade: "25" },
  })
  assert.equal(ouvir("choveu 12,5 milímetros")!.valores.quantidade, "12,5")
  assert.equal(ouvir("choveu na baixada")!.valores.quantidade, undefined)
  const diesel = ouvir("despesa de 1.800 reais de diesel na Baixada")!
  assert.deepEqual([diesel.rota, diesel.valores.valor, diesel.valores.categoria, diesel.valores.talhao_id, diesel.valores.fazenda_id], ["/despesas/nova", "1800", "combustiveis", "t1", "f1"])
  assert.equal(ouvir("paguei R$ 2 mil de frete")!.valores.valor, "2000")
  assert.equal(ouvir("gastei com frete")!.valores.valor, undefined)
  const ureia = ouvir("apliquei 400 kg de ureia na baixada")!
  assert.deepEqual([ureia.valores.tipo, ureia.valores.insumo_id, ureia.valores.quantidade], ["adubacao", "i1", "400"])
  assert.equal(ouvir("amanhã vou aplicar fungicida")!.valores.situacao, "planejada")
  assert.equal(ouvir("bom dia"), null)
  assert.equal(ouvir(""), null)
  // Dois talhões com o mesmo nome: a pessoa escolhe.
  assert.equal(interpretarFala("choveu 5 mm na sede", { ...base, talhoes: base.talhoes.map((t) => ({ ...t, nome: "Sede" })) })!.valores.talhao_id, undefined)
})

test("TST-DOM-34 planilha abre no Excel em português e não executa texto como fórmula", () => {
  assert.equal(montarCsv([["a;b", 1.5, null], ['diz "oi"', "=1+1", "x\ny"]]), '\ufeff"a;b";1,5;\r\n"diz ""oi""";\'=1+1;"x\ny"\r\n')
  const linhas = planilha({ ...base, despesas: [despesa({ valor: 10.5, pago: false, vencimento: "2027-01-05" })] }, "despesas").split("\r\n")
  assert.match(linhas[1], /^01\/10\/2026;Outras despesas;Gasto;10,5;Santa Rita;Fazenda toda;Verão 2026\/2027;.*A pagar;05\/01\/2027/)
  for (const t of ["colheitas", "vendas"] as const) {
    const [titulos, primeira] = planilha({ ...base, vendas: [venda({})] }, t).split("\r\n")
    assert.equal(primeira.split(";").length, titulos.split(";").length, t)
  }
})

test("TST-DOM-35 os textos para o WhatsApp levam os números da tela", () => {
  const texto = textoDoResumo({ ...base, vendas: [venda({})], despesas: [despesa({ valor: 120_000, pago: false })] }, recorte, "2026-12-27")
  for (const trecho of ["*Santa Rita, Verão 2026/2027*", "Área plantada: 40 ha", "R$ 120.000,00", "Vendido: 400 sacas, média de R$ 70,00", "A pagar: R$ 120.000,00"]) assert.ok(texto.includes(trecho), trecho)
  assert.doesNotMatch(texto, /NaN|undefined|null|false/)
  const vazio = { ...base, plantios: [], colheitas: [], despesas: [], fazendas: [], talhoes: [], safras: [] }
  assert.doesNotMatch(textoDoResumo(vazio, { safraId: null, fazendaId: null }), /NaN|undefined|null|false/)
  const ocorrencia = textoDaOcorrencia(base, { id: "a", plantio_id: "p1", estagio: "vegetativo", data: "2026-11-01", ocorrencia: "praga", outras_ocorrencias: ["vento"], observacoes: "Lagarta", fotos: [] })
  assert.match(ocorrencia, /^\*Praga, Vento forte ou acamamento\*\nBaixada, Santa Rita, Rio Verde\/GO/)
})

test("TST-DOM-36 o zip volta igual e recusa arquivo cortado ou mexido", async () => {
  assert.equal(crc32(new TextEncoder().encode("123456789")), 0xcbf43926)
  const foto = new Uint8Array(5000).map((_, i) => i * 7)
  const bytes = await criarZip([{ nome: "backup.json", dados: new TextEncoder().encode('{"ação":1}') }, { nome: "fotos/a.jpg", dados: foto }]).arrayBuffer()
  const lido = lerZip(bytes)
  assert.deepEqual([...lido.keys()], ["backup.json", "fotos/a.jpg"])
  assert.deepEqual(lido.get("fotos/a.jpg"), foto)
  assert.throws(() => lerZip(bytes.slice(0, -10)))
  const mexido = bytes.slice(0)
  new Uint8Array(mexido)[2000] ^= 1
  assert.throws(() => lerZip(mexido), /Zip inválido/)
})

const respostaDoTempo = {
  current: { temperature_2m: 31.4, relative_humidity_2m: 62, apparent_temperature: 35.2, precipitation: 0, weather_code: 2, wind_speed_10m: 7.5, is_day: 1 },
  hourly: { precipitation_probability: [10, 20, null, 15] },
  daily: {
    time: ["2026-12-27", "2026-12-28", "2026-12-29"],
    weather_code: [2, 63, null],
    temperature_2m_max: [34, 30, 29],
    temperature_2m_min: [22, 21, 20],
    apparent_temperature_max: [37, 33, 31],
    precipitation_probability_max: [20, 80, 90],
  },
}

test("TST-DOM-37 a previsão é lida com cuidado e o município só vale no estado certo", () => {
  const p = lerPrevisao(respostaDoTempo, "2026-12-27T12:00:00Z")!
  assert.deepEqual([p.agora.temperatura, p.agora.sensacao, p.agora.chanceDeChuva, p.agora.dia], [31.4, 35.2, 20, true])
  // O dia sem condição não entra.
  assert.deepEqual(p.dias.map((d) => [d.data, d.chance]), [["2026-12-27", 20], ["2026-12-28", 80]])
  assert.equal(fraseDaSemana(p.dias), "Chuva provável amanhã, com 80% de chance.")
  assert.equal(condicaoDePulverizacao(p.agora).nivel !== "ruim", true)
  for (const ruim of [null, {}, "x", { ...respostaDoTempo, current: { ...respostaDoTempo.current, wind_speed_10m: null } }, { ...respostaDoTempo, daily: {} }]) assert.equal(lerPrevisao(ruim, ""), null)

  const lugar = (x: object) => ({ name: "Bom Jesus", country_code: "BR", feature_code: "PPL", latitude: -9.07444, longitude: -44.35861, ...x })
  const achados = { results: [lugar({ admin1: "Rio Grande do Sul", latitude: -28.6 }), lugar({ admin1: "Piauí", feature_code: "AIRP", latitude: -1 }), lugar({ admin1: "Piauí" })] }
  assert.deepEqual(acharMunicipio(achados, "bom  jesus", "PI"), { lat: -9.07, lon: -44.36 })
  assert.equal(acharMunicipio(achados, "Bom Jesus", "BA"), null)
  assert.equal(acharMunicipio({}, "Bom Jesus", "PI"), null)
  assert.deepEqual([0, 3, 45, 51, 61, 82, 77, 96].map((c) => condicaoDoCeu(c).ceu), ["limpo", "nublado", "neblina", "garoa", "chuva", "chuva", "frio", "raios"])
})

test("TST-DOM-38 os avisos do celular juntam o dia e não repetem o que passou ou foi pago", () => {
  const atividade = (x: Partial<Diario>) => chuva({ id: "z", tipo: "tratos", situacao: "planejada", data: "2026-12-28", descricao: "Capina", quantidade: null, unidade: null, ...x })
  const conta = (x: Partial<Despesa>) => despesa({ pago: false, vencimento: "2026-12-29", descricao: "Adubo", valor: 1500, ...x })
  const d: Dados = {
    ...base, plantios: [], colheitas: [],
    diario: [atividade({}), atividade({ id: "y", data: "2026-12-20" }), atividade({ id: "w", situacao: "feita" })],
    despesas: [conta({}), conta({ id: "paga", pago: true }), conta({ id: "longe", vencimento: "2027-12-29" })],
  }
  const avisos = avisosDoCelular(d, "2026-12-27")
  assert.deepEqual(avisos.map((a) => [a.dia, a.titulo]), [["2026-12-28", "2 avisos para hoje"], ["2026-12-29", "Para hoje"]])
  assert.match(avisos[0].texto, /^Capina, .+\nConta vence amanhã: Adubo, R\$\s1\.500,00$/)
  assert.deepEqual(avisosDoCelular({ ...d, diario: [], despesas: [] }, "2026-12-27"), [])
})

test("TST-DOM-39 repartir não perde quantidade, a chuva do mês é média pela área e a linha do tempo é só do talhão", () => {
  assert.deepEqual(repartir(100, "kg", false, [10, 10, 10]), [33.333, 33.333, 33.334])
  assert.deepEqual(repartir(2, "L", true, [10, 30]), [20, 60])
  assert.deepEqual(repartir(25, "mm", false, [10, 30]), [25, 25])
  assert.deepEqual(repartir(null, "kg", false, [10]), [null])
  const d: Dados = { ...base, diario: [chuva({}), chuva({ id: "h2", talhao_id: "t2", quantidade: 40 }), chuva({ id: "h3", data: "2026-12-05", situacao: "planejada" })] }
  // (20 mm em 10 ha e 40 mm em 30 ha) = 35 mm
  assert.deepEqual(chuvaPorMes(d, recorte), [{ mes: "2026-11", mm: 35 }])
  assert.deepEqual(linhaDoTempo(d, "t1").map((m) => m.tipo), ["colheita", "chuva", "plantio"])
})
