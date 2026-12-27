import assert from "node:assert/strict"
import { test } from "node:test"
import {
  alertas,
  custoPorTalhao,
  estagioAtual,
  estoque,
  evolucao,
  gastosPorCategoria,
  planoAtual,
  proximasAtividades,
  resumo,
  sementesPorMetro,
} from "../src/dominio/calculos.ts"
import { cotacaoValida, lerQuadro, precoDaSaca, precoDoEstado } from "../src/dominio/cotacao.ts"
import { anoAgricola, atraso, dataBR, diasEntre, dinheiro, epocaDoMes, hoje, lerNumero, paraCampo, quando, quantia, semanaDe, somarDias } from "../src/dominio/formato.ts"
import { avisoDoCampo, lerCampos } from "../src/dominio/formulario.ts"
import type { Campo } from "../src/dominio/formulario.ts"
import { montarRelatorio, RELATORIOS } from "../src/dominio/relatorios.ts"
import type { Bloco, Filtros, TipoDeRelatorio } from "../src/dominio/relatorios.ts"
import { gerarPdf } from "../src/lib/pdf.ts"
import { dependentes } from "../src/dominio/ligacoes.ts"
import type { Colheita, Dados, Despesa, Diario, Plantio } from "../src/dominio/tipos.ts"

const vazio: Dados = {
  perfis: [], fazendas: [], talhoes: [], safras: [], insumos: [], plantios: [], diario: [],
  despesas: [], acompanhamentos: [], colheitas: [], vendas: [], planos: [], assinaturas: [], pagamentos: [],
}

const plantio = (x: Partial<Plantio>): Plantio => ({
  id: "p", safra_id: "s1", talhao_id: "t1", area_plantada_ha: 10, data_plantio: "2026-10-01", cultivar: "Híbrido", sementes_por_ha: null,
  espacamento_cm: null, populacao_ha: null, adubacao: null, fertilizante_kg_ha: null, previsao_colheita: null, produtividade_esperada_sc_ha: null, observacoes: null, ...x,
})
const despesa = (x: Partial<Despesa>): Despesa => ({
  id: "d", data: "2026-10-01", categoria: "outras", descricao: "Gasto", valor: 1, fazenda_id: "f1", safra_id: "s1", talhao_id: null,
  insumo_id: null, quantidade: null, fornecedor: null, observacoes: null, pago: true, vencimento: null, sacas: null, fotos: [], ...x,
})
const colheita = (x: Partial<Colheita>): Colheita => ({
  id: "c", safra_id: "s1", talhao_id: "t1", data: "2027-02-10", area_colhida_ha: 10, quantidade_kg: 60, peso_saca_kg: 60, preco_saca: null,
  encerrada: false, observacoes: null, fotos: [], ...x,
})
const diario = (x: Partial<Diario>): Diario => ({
  id: "a", tipo: "tratos", situacao: "feita", data: "2026-11-01", talhao_id: "t1", safra_id: "s1", descricao: "Capina", insumo_id: null,
  quantidade: null, unidade: null, observacoes: null, fotos: [], ...x,
})

// Conta feita à mão: T1 40 ha colhidos (432.000 kg = 7.200 sc a R$ 62) e T2 30 ha no campo (150 sc/ha, previsão R$ 60).
const fazenda: Dados = {
  ...vazio,
  fazendas: [
    { id: "f1", nome: "Santa Rita", municipio: "Sorriso", uf: "MT", area_total_ha: 100, observacoes: null },
    { id: "f2", nome: "Boa Vista", municipio: "Sinop", uf: "MT", area_total_ha: 50, observacoes: null },
  ],
  talhoes: [["t1", 40, "f1"], ["t2", 30, "f1"], ["t3", 20, "f1"], ["t4", 50, "f2"]].map(([id, area_ha, fazenda_id]) => ({
    id: String(id), nome: String(id).toUpperCase(), area_ha: Number(area_ha), fazenda_id: String(fazenda_id), tipo_solo: null, historico: null, observacoes: null,
  })),
  safras: [
    { id: "s1", epoca: "verao", ano_agricola: "2026/2027", preco_saca_previsto: 60 },
    { id: "s2", epoca: "safrinha", ano_agricola: "2026/2027", preco_saca_previsto: null },
  ],
  plantios: [
    plantio({ id: "p1", talhao_id: "t1", area_plantada_ha: 40, produtividade_esperada_sc_ha: 170, previsao_colheita: "2027-02-05" }),
    plantio({ id: "p2", talhao_id: "t2", area_plantada_ha: 30, produtividade_esperada_sc_ha: 150, previsao_colheita: "2027-02-20" }),
  ],
  despesas: [
    despesa({ id: "d1", talhao_id: "t1", valor: 40_000, categoria: "sementes" }),
    despesa({ id: "d2", talhao_id: "t2", valor: 24_000, categoria: "adubacao", data: "2026-11-10" }),
    despesa({ id: "d3", valor: 14_000, categoria: "sementes", data: "2026-11-10" }),
    despesa({ id: "d4", valor: 999, safra_id: "s2" }),
  ],
  colheitas: [colheita({ id: "c1", talhao_id: "t1", area_colhida_ha: 40, quantidade_kg: 432_000, preco_saca: 62 })],
}
const recorte = { safraId: "s1", fazendaId: null }

const quase = (a: number | null, b: number) => assert.ok(a != null && Math.abs(a - b) < 1e-6, `${a} deveria ser ${b}`)

test("TST-DOM-01 resumo da safra bate com a conta feita à mão", () => {
  const r = resumo(fazenda, recorte)
  assert.deepEqual([r.areaTotal, r.areaPlantada, r.talhoes, r.talhoesPlantados], [150, 70, 4, 2])
  assert.equal(r.gastos, 78_000)
  assert.equal(r.producaoEstimada, 11_700) // 7.200 colhidas + 30 ha x 150
  assert.equal(r.produtividade, 180)
  assert.equal(r.vendas, 446_400)
  assert.equal(r.resultado, 368_400)
  assert.equal(r.resultadoEstimado, 638_400) // 446.400 + 4.500 x 60 - 78.000
  quase(r.custoPorHa, 78_000 / 70)
  quase(r.custoPorSaca, 78_000 / 11_700)
})

test("TST-DOM-02 sem preço ou sem estimativa o lucro fica em branco, nunca zero", () => {
  const semPreco = { ...fazenda, safras: fazenda.safras.map((s) => ({ ...s, preco_saca_previsto: null })) }
  assert.equal(resumo(semPreco, recorte).resultadoEstimado, null)
  assert.equal(resumo(semPreco, recorte).faltaPreco, true)
  const semMeta = { ...fazenda, plantios: [...fazenda.plantios, plantio({ id: "p3", talhao_id: "t3" })] }
  assert.deepEqual([resumo(semMeta, recorte).resultadoEstimado, resumo(semMeta, recorte).custoPorSaca, resumo(semMeta, recorte).semEstimativa], [null, null, 1])
  const nada = resumo(vazio, recorte)
  assert.deepEqual([nada.custoPorHa, nada.custoPorSaca, nada.produtividade, nada.resultadoEstimado], [null, null, null, null])
})

test("TST-DOM-03 colheita encerrada com área perdida não deixa milho fantasma no campo", () => {
  const parcial = { ...fazenda, colheitas: [colheita({ talhao_id: "t2", area_colhida_ha: 20, quantidade_kg: 180_000 })] }
  assert.equal(resumo(parcial, recorte).aColher, 40 * 170 + 10 * 150)
  const encerrada = { ...parcial, colheitas: parcial.colheitas.map((c) => ({ ...c, encerrada: true })) }
  assert.equal(resumo(encerrada, recorte).aColher, 40 * 170)
})

test("TST-DOM-04 custo por talhão divide os gastos gerais pela área e fecha com o total", () => {
  const custos = custoPorTalhao(fazenda, recorte)
  assert.deepEqual(custos.map((c) => [c.talhao?.id, c.direto, c.rateio, c.total, c.porHa]), [
    ["t1", 40_000, 8_000, 48_000, 1_200],
    ["t2", 24_000, 6_000, 30_000, 1_000],
  ])
  const comFazendaSemPlantio = { ...fazenda, despesas: [...fazenda.despesas, despesa({ fazenda_id: "f2", valor: 500 })] }
  const soma = custoPorTalhao(comFazendaSemPlantio, recorte).reduce((s, c) => s + c.total, 0)
  quase(soma, resumo(comFazendaSemPlantio, recorte).gastos)
})

test("TST-DOM-12 com várias safras, o gasto geral de uma não cai no talhão plantado só na outra", () => {
  const duas = {
    ...fazenda,
    plantios: [...fazenda.plantios, plantio({ id: "p9", safra_id: "s2", talhao_id: "t3", area_plantada_ha: 20 })],
    despesas: [...fazenda.despesas, despesa({ id: "d9", safra_id: "s2", valor: 1_001 })],
  }
  const custos = custoPorTalhao(duas, { safraId: null, fazendaId: null })
  assert.deepEqual(custos.map((c) => [c.talhao?.id, c.areaPlantada, c.total, c.porHa]), [["t1", 40, 48_000, 1_200], ["t2", 30, 30_000, 1_000], ["t3", 20, 2_000, 100]])
  quase(custos.reduce((s, c) => s + c.total, 0), resumo(duas, { safraId: null, fazendaId: null }).gastos)
})

test("TST-DOM-13 lavoura toda perdida aparece como prejuízo, não como falta de dados", () => {
  const perdida = {
    ...fazenda,
    plantios: [fazenda.plantios[0]],
    colheitas: [colheita({ talhao_id: "t1", area_colhida_ha: 40, quantidade_kg: 0, encerrada: true })],
  }
  const r = resumo(perdida, recorte)
  assert.deepEqual([r.producaoEstimada, r.produtividade, r.custoPorSaca, r.resultadoEstimado], [0, 0, null, -78_000])
})

test("TST-DOM-05 filtro por fazenda, categorias e evolução acumulada", () => {
  assert.equal(resumo(fazenda, { safraId: "s1", fazendaId: "f2" }).gastos, 0)
  assert.deepEqual(gastosPorCategoria(fazenda, recorte).map((g) => [g.categoria, g.valor]), [["sementes", 54_000], ["adubacao", 24_000]])
  assert.deepEqual(evolucao(fazenda, recorte), [
    { data: "2026-10-01", gastos: 40_000, vendas: 0 },
    { data: "2026-11-10", gastos: 78_000, vendas: 0 },
    { data: "2027-02-10", gastos: 78_000, vendas: 446_400 },
  ])
})

test("TST-DOM-06 estoque soma compras, desconta só o que foi feito e avisa quando acaba", () => {
  const d: Dados = {
    ...fazenda,
    insumos: [{ id: "i", nome: "Ureia", categoria: "fertilizante", unidade: "kg", estoque_inicial: 100, estoque_minimo: 400, preco_compra: null, fornecedor: null }],
    despesas: [...fazenda.despesas, despesa({ insumo_id: "i", quantidade: 500 })],
    diario: [diario({ insumo_id: "i", quantidade: 230.5 }), diario({ id: "b", insumo_id: "i", quantidade: 50, situacao: "planejada" })],
  }
  assert.deepEqual(estoque(d, "i"), { comprado: 500, usado: 230.5, saldo: 369.5 })
  assert.ok(alertas(d, "2026-11-01").some((a) => a.titulo === "Estoque baixo: Ureia"))
  const centavos = { ...d, insumos: d.insumos.map((i) => ({ ...i, estoque_inicial: 0.1, estoque_minimo: null })), despesas: [despesa({ insumo_id: "i", quantidade: 0.2 })], diario: [diario({ insumo_id: "i", quantidade: 0.3 })] }
  assert.equal(estoque(centavos, "i").saldo, 0)
  assert.ok(!alertas(centavos, "2026-11-01").some((a) => a.titulo.startsWith("Estoque")))
})

test("TST-DOM-07 próximas atividades, atrasos e plano vencido", () => {
  const d: Dados = {
    ...fazenda,
    diario: [diario({ id: "x", situacao: "planejada", data: "2027-02-01", descricao: "Pulverizar" }), diario({ id: "y", situacao: "planejada", data: "2027-02-12", safra_id: null, descricao: "Roçar" })],
    planos: [
      { id: "basico", nome: "Básico", ordem: 1, max_fazendas: 1, max_talhoes: 5, preco_mensal: null },
      { id: "produtor", nome: "Produtor", ordem: 2, max_fazendas: 3, max_talhoes: 30, preco_mensal: null },
    ],
    assinaturas: [{ id: "u", plano_id: "produtor", situacao: "ativa", vence_em: "2027-02-09" }],
  }
  // T1 já foi colhido, então só T2 aparece como colheita prevista.
  assert.deepEqual(proximasAtividades(d, recorte, "2027-02-10").map((a) => [a.id, a.atrasada]), [["x", true], ["y", false], ["p2", false]])
  const titulos = alertas(d, "2027-02-10").map((a) => a.titulo)
  assert.deepEqual(titulos, ["Atividade atrasada: Pulverizar", "Seu plano venceu", "Colheita chegando"])
  assert.equal(planoAtual(d, "2027-02-09")?.id, "produtor")
  assert.equal(planoAtual(d, "2027-02-10")?.id, "basico")
})

test("TST-DOM-08 estágio atual é o último registrado", () => {
  const a = (id: string, estagio: "vegetativo" | "emergencia" | "florescimento", data: string) => ({ id, plantio_id: "p1", estagio, data, ocorrencia: null, observacoes: null, fotos: [] })
  const d = { ...fazenda, acompanhamentos: [a("1", "vegetativo", "2026-11-20"), a("2", "emergencia", "2026-10-08"), a("3", "florescimento", "2026-11-20")] }
  assert.equal(estagioAtual(d, "p1"), "florescimento")
  assert.equal(estagioAtual(d, "p2"), null)
})

test("TST-DOM-09 número digitado no padrão brasileiro", () => {
  const casos: [string, number | null][] = [
    ["", null], ["  ", null], ["1.234,56", 1234.56], ["1234,5", 1234.5], ["12.500", 12500], ["1.234.567", 1234567],
    ["1.5", 1.5], ["0.125", 0.125], [",5", 0.5], ["R$ 1.200,00", 1200], ["60", 60],
  ]
  for (const [texto, esperado] of casos) assert.equal(lerNumero(texto), esperado, texto)
  for (const texto of ["abc", "1,2,3", "1,234.56", "12.34,5", "1.2.3", "-"]) assert.ok(Number.isNaN(lerNumero(texto)), texto)
  for (const n of [0, 0.125, 1.5, 1234.56, 12500, 1234567.891]) assert.equal(lerNumero(paraCampo(n)), n)
  assert.equal(dinheiro(1234.5), "R$ 1.234,50")
})

test("TST-DOM-10 datas não mudam de dia com o fuso", () => {
  assert.equal(hoje(new Date(2026, 11, 31, 23, 30)), "2026-12-31")
  assert.equal(somarDias("2026-12-31", 1), "2027-01-01")
  assert.equal(diasEntre("2026-10-01", "2027-02-04"), 126)
  assert.equal(dataBR("2026-12-26"), "26/12/2026")
  const virada = ["2026-12-28", "2026-12-29", "2026-12-30", "2026-12-31", "2027-01-01", "2027-01-02", "2027-01-03"]
  for (const dia of [virada[0], virada[4], virada[6]]) assert.deepEqual(semanaDe(dia), virada)
  assert.deepEqual([quando("2026-12-27", "2026-12-26"), quando("2026-12-20", "2026-12-26")], ["amanhã", "há 6 dias"])
  assert.deepEqual([anoAgricola("2026-12-26"), anoAgricola("2027-02-01"), anoAgricola("2027-07-01")], ["2026/2027", "2026/2027", "2027/2028"])
})

test("TST-DOM-11 sementes por metro de linha", () => {
  quase(sementesPorMetro(65_000, 50), 3.25)
})

test("TST-DOM-14 campos: casas que o banco guarda, negativo, zero e aviso de valor fora do comum", () => {
  const campo = (x: Partial<Campo>): Campo => ({ nome: "n", rotulo: "N", tipo: "numero", ...x })
  const erro = (c: Campo, texto: string) => lerCampos([c], { n: texto }).erros.n
  assert.equal(erro(campo({ positivo: true }), "0,001"), "Use no máximo 2 casas depois da vírgula.")
  assert.equal(erro(campo({ casas: 3 }), "0,125"), undefined)
  assert.equal(erro(campo({ casas: 1 }), "45,55"), "Use só uma casa depois da vírgula.")
  for (const n of ["0,29", "1,15", "99.999.999,99", "4,35"]) assert.equal(erro(campo({ maximo: 1e9 }), n), undefined, n)
  assert.equal(erro(campo({}), "-1"), "O valor não pode ser negativo.")
  assert.equal(erro(campo({}), "0"), undefined)
  assert.equal(erro(campo({ positivo: true }), "0"), "O valor precisa ser maior que zero.")
  assert.equal(erro(campo({ tipo: "inteiro" }), "1,5"), "Digite um número inteiro, sem vírgula.")
  const populacao = campo({ tipo: "inteiro", comum: [30_000, 120_000] })
  assert.equal(avisoDoCampo(populacao, "6.500"), "Costuma ficar entre 30.000 e 120.000. Confira se é isso mesmo.")
  for (const n of ["", "65.000", "abc"]) assert.equal(avisoDoCampo(populacao, n), undefined, n)
  assert.equal(avisoDoCampo(campo({ comum: [0, 300] }), "1.500"), "Costuma ficar até 300. Confira se é isso mesmo.")
})

test("TST-DOM-15 plantio com colheita não pode ser apagado sozinho", () => {
  assert.equal(dependentes(fazenda, "plantios", "p1"), "1 colheita")
  assert.equal(dependentes(fazenda, "plantios", "p2"), null)
  const comOutro = (area_plantada_ha: number) => ({ ...fazenda, plantios: [...fazenda.plantios, plantio({ id: "p3", talhao_id: "t1", area_plantada_ha })] })
  assert.equal(dependentes(comOutro(40), "plantios", "p1"), null)
  assert.equal(dependentes(comOutro(10), "plantios", "p1"), "1 colheita")
  assert.equal(dependentes(fazenda, "talhoes", "t1"), "1 plantio, 1 colheita e 1 despesa")
})

test("TST-DOM-16 atraso, época do mês e unidades no plural", () => {
  assert.deepEqual([atraso("2026-12-25", "2026-12-26"), atraso("2026-12-20", "2026-12-26")], ["atraso de 1 dia", "atraso de 6 dias"])
  assert.deepEqual(["2027-02-01", "2027-05-01", "2026-10-01"].map(epocaDoMes), ["safrinha", "inverno", "verao"])
  assert.deepEqual([quantia(2, "dose"), quantia(1, "saco"), quantia(0.5, "saco"), quantia(3, null)], ["2 doses", "1 saco", "0,5 sacos", "3"])
})

// Relatórios -------------------------------------------------------------------------

const semFiltro: Filtros = { safraId: "s1", fazendaId: "", talhaoId: "", de: "", ate: "" }
const TIPOS = Object.keys(RELATORIOS) as TipoDeRelatorio[]
const relatorio = (tipo: TipoDeRelatorio, f: Partial<Filtros> = {}, d = fazenda) => montarRelatorio(d, tipo, { ...semFiltro, ...f })
const tabela = (blocos: Bloco[], titulo: string) => {
  const b = blocos.find((x) => x.titulo === titulo)
  assert.ok(b?.tipo === "tabela", `sem a tabela ${titulo}`)
  return b
}
const item = (blocos: Bloco[], rotulo: string) => blocos.flatMap((b) => (b.tipo === "resumo" ? b.itens : [])).find(([r]) => r === rotulo)?.[1]

test("TST-DOM-17 relatórios da safra mostram os mesmos números das telas", () => {
  const { blocos } = relatorio("resumo")
  assert.deepEqual(
    ["Área plantada", "Colhido até agora", "Falta colher (estimado)", "Vendas da colheita", "Custo total", "Lucro estimado"].map((r) => item(blocos, r)),
    ["70 ha", "7.200 sacas", "4.500 sacas", "R$ 446.400,00", "R$ 78.000,00", "R$ 638.400,00"]
  )
  const custos = tabela(relatorio("custos").blocos, "Talhões")
  assert.deepEqual(custos.linhas, [
    ["T1", "40 ha", "R$ 40.000,00", "R$ 8.000,00", "R$ 48.000,00", "R$ 1.200,00"],
    ["T2", "30 ha", "R$ 24.000,00", "R$ 6.000,00", "R$ 30.000,00", "R$ 1.000,00"],
  ].map((l) => [`${l[0]} (Santa Rita)`, ...l.slice(1)]))
  assert.equal(custos.total?.at(-2), "R$ 78.000,00")
  const meses = tabela(relatorio("resultado").blocos, "Mês a mês")
  assert.deepEqual(meses.linhas, [
    ["out/2026", "R$ 0,00", "R$ 40.000,00", "-R$ 40.000,00", "-R$ 40.000,00"],
    ["nov/2026", "R$ 0,00", "R$ 38.000,00", "-R$ 38.000,00", "-R$ 78.000,00"],
    ["fev/2027", "R$ 446.400,00", "R$ 0,00", "R$ 446.400,00", "R$ 368.400,00"],
  ])
})

test("TST-DOM-18 filtro de talhão leva só a parte dele nos gastos da fazenda toda", () => {
  const t2 = relatorio("despesas", { talhaoId: "t2" }).blocos
  assert.deepEqual(tabela(t2, "Despesas").linhas.map((l) => [l[1], l.at(-1)]), [["Gasto", "R$ 24.000,00"], ["Parte dos gastos da fazenda toda", "R$ 6.000,00"]])
  assert.equal(tabela(t2, "Despesas").total?.at(-1), "R$ 30.000,00")
  assert.equal(tabela(relatorio("custos", { talhaoId: "t2" }).blocos, "Talhões").linhas[0].at(-1), "R$ 1.000,00")
  assert.deepEqual(tabela(t2, "Receitas").linhas, [])
  assert.match(relatorio("custos", { talhaoId: "t2" }).notas.join(), /parte que cabe a este talhão/)
})

test("TST-DOM-19 filtro de período traz só o que aconteceu nele, sem estimativas", () => {
  const { blocos, notas, filtros } = relatorio("resumo", { de: "2026-11-01", ate: "2026-11-30" })
  assert.deepEqual([item(blocos, "Custo total"), item(blocos, "Vendas da colheita"), item(blocos, "Área plantada"), item(blocos, "Lucro estimado")], ["R$ 38.000,00", "R$ 0,00", "70 ha", undefined])
  assert.deepEqual(filtros.at(-1), ["Período", "01/11/2026 a 30/11/2026"])
  assert.match(notas.join(), /sem estimativas/)
  // Sem safra escolhida, a safra sem movimento no período não entra na área plantada.
  const comOutra = { ...fazenda, plantios: [...fazenda.plantios, plantio({ id: "p9", safra_id: "s2", talhao_id: "t3", data_plantio: "2027-02-01" })] }
  assert.equal(item(relatorio("resumo", { safraId: "", de: "2026-11-01", ate: "2026-11-30" }, comOutra).blocos, "Área plantada"), "70 ha")
  assert.equal(item(relatorio("resumo", { safraId: "" }, comOutra).blocos, "Área plantada"), "80 ha")
})

test("TST-DOM-20 consumo conta só o que foi feito e avisa o que ficou fora da safra", () => {
  const comUso: Dados = {
    ...fazenda,
    insumos: [{ id: "i1", nome: "Ureia", categoria: "fertilizante", unidade: "kg", estoque_inicial: 100, estoque_minimo: null, preco_compra: null, fornecedor: null }],
    despesas: [despesa({ insumo_id: "i1", quantidade: 9_000 })],
    diario: [
      diario({ id: "a1", insumo_id: "i1", quantidade: 8_000 }),
      diario({ id: "a2", insumo_id: "i1", quantidade: 500, situacao: "planejada" }),
      diario({ id: "a3", insumo_id: "i1", quantidade: 200, safra_id: null }),
    ],
  }
  const { blocos, notas } = relatorio("insumos", {}, comUso)
  assert.deepEqual(tabela(blocos, "Insumos").linhas, [["Ureia", "Fertilizantes", "9.000 kg", "900 kg", "8.000 kg"]])
  assert.deepEqual(tabela(blocos, "Uso por talhão").linhas, [["T1 (Santa Rita)", "Ureia", "200 kg/ha", "8.000 kg"]])
  assert.match(notas.join(), /1 registro do diário está sem safra e não entrou aqui/)
  assert.equal(tabela(relatorio("operacoes", {}, comUso).blocos, "Operações").linhas.length, 1 + 2 + 1) // diário, dois plantios e a colheita
})

test("TST-DOM-21 todo relatório, com qualquer filtro, tem colunas e linhas do mesmo tamanho e vira PDF", () => {
  const filtros: Partial<Filtros>[] = [{}, { safraId: "" }, { talhaoId: "t2" }, { talhaoId: "t4", fazendaId: "f2" }, { de: "2030-01-01" }, { safraId: "", ate: "2026-10-15" }]
  for (const d of [fazenda, vazio])
    for (const tipo of TIPOS)
      for (const f of filtros) {
        const r = relatorio(tipo, f, d)
        assert.ok(r.blocos.length > 0)
        for (const b of r.blocos)
          if (b.tipo === "tabela") for (const l of [...b.linhas, ...(b.total ? [b.total] : [])]) assert.equal(l.length, b.colunas.length, `${tipo}, ${b.titulo}: ${l}`)
        assert.ok(!/NaN|undefined|Infinity|null/.test(JSON.stringify(r)), `${tipo} ${JSON.stringify(f)}`)
        const pdf = gerarPdf(r, { produtor: "João \u{1F33D} “Zé”", emitidoEm: "26/12/2026" })
        assert.ok(pdf.output().startsWith("%PDF-"))
      }
})

test("TST-DOM-22 relatório longo quebra em várias páginas", () => {
  const muitas = { ...fazenda, despesas: Array.from({ length: 200 }, (_, i) => despesa({ id: `d${i}`, descricao: `Compra ${i}`, valor: 10 })) }
  const r = relatorio("despesas", {}, muitas)
  assert.equal(tabela(r.blocos, "Despesas").total?.at(-1), "R$ 2.000,00")
  assert.ok(gerarPdf(r, { produtor: "João", emitidoEm: "26/12/2026" }).getNumberOfPages() > 3)
})

test("TST-DOM-23 lê o preço do quadro do CEPEA e recusa o que não for um preço recente do milho", () => {
  const quadro = (data: string, produto: string, preco: string) =>
    `document.write(\`<tbody>\n  <tr>\n    <td>${data}</td>\n    <td><span class="maior">${produto}</span><br /> <span class="unidade">sc de 60kg</span></td>\n    <td>R$ <span class="maior">${preco}</span></td>\n  </tr></tbody>\`)`
  const lido = lerQuadro(quadro("23/12/2026", "Milho", "65,92"))
  assert.deepEqual(lido, { data: "2026-12-23", valor: 65.92 })
  for (const errado of ["", "<html>Bloqueado</html>", quadro("23/12/2026", "Soja", "140,00"), quadro("23/12/2026", "Milho", "-")]) assert.equal(lerQuadro(errado), null)
  assert.ok(cotacaoValida(lido, "2026-12-23") && cotacaoValida(lido, "2027-01-02"))
  assert.ok(!cotacaoValida(lido, "2027-01-03")) // preço velho
  assert.ok(!cotacaoValida(lido, "2026-12-20")) // data no futuro
  for (const errado of [null, {}, { data: "2026-13-45", valor: 60 }, { data: "2026-12-23", valor: 0 }, { data: "2026-12-23", valor: 900 }]) assert.ok(!cotacaoValida(errado, "2026-12-23"))
})

test("TST-DOM-24 usa o preço do estado só se for possível e recente", () => {
  const mt = { de: "2026-12-14", ate: "2026-12-18", kg: 0.72 }
  assert.deepEqual(precoDoEstado({ MT: mt }, "MT", "2026-12-26"), { uf: "MT", ...mt })
  assert.ok(precoDoEstado({ MT: mt }, "MT", "2027-01-17"))
  assert.equal(precoDoEstado({ MT: mt }, "MT", "2027-01-18"), null) // preço velho
  assert.equal(precoDoEstado({ MT: mt }, "PB", "2026-12-26"), null)
  assert.equal(precoDoEstado(null, "MT", "2026-12-26"), null)
  assert.equal(precoDoEstado({ MT: { ...mt, kg: 43.2 } }, "MT", "2026-12-26"), null)
  assert.equal(precoDoEstado({ MT: { ...mt, ate: "sem data" } }, "MT", "2026-12-26"), null)
  assert.equal(precoDaSaca(0.72, 60), 43.2)
  assert.equal(precoDaSaca(65.92 / 60, 60), 65.92)
  assert.equal(precoDaSaca(65.92 / 60, 50), 54.93)
})
