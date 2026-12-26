import { atraso, diasEntre, hoje, plural, quantia, somarDias } from "./formato.ts"
import { CATEGORIAS_DESPESA, ORDEM_ESTAGIOS } from "./listas.ts"
import type { CategoriaDespesa, Colheita, Dados, Estagio, Plantio, Talhao } from "./tipos.ts"

/** Recorte da tela: uma safra e, se escolhida, uma fazenda. */
export type Recorte = { safraId: string | null; fazendaId: string | null }

const soma = <T>(lista: T[], valor: (item: T) => number) => lista.reduce((total, item) => total + valor(item), 0)

/** Divisão que devolve null em vez de zero ou infinito quando não há por quanto dividir. */
export const dividir = (a: number, b: number) => (b > 0 ? a / b : null)

export const sacas = (c: Pick<Colheita, "quantidade_kg" | "peso_saca_kg">) => c.quantidade_kg / c.peso_saca_kg
export const receita = (c: Colheita) => (c.preco_saca == null ? 0 : sacas(c) * c.preco_saca)

/** Sementes por metro de linha, a partir da quantidade por hectare e do espaçamento. */
export const sementesPorMetro = (sementesPorHa: number, espacamentoCm: number) =>
  (sementesPorHa * (espacamentoCm / 100)) / 10_000

/** Dados que pertencem ao recorte. */
export function filtrar(d: Dados, { safraId, fazendaId }: Recorte) {
  const fazendas = d.fazendas.filter((f) => !fazendaId || f.id === fazendaId)
  const talhoes = d.talhoes.filter((t) => !fazendaId || t.fazenda_id === fazendaId)
  const ids = new Set(talhoes.map((t) => t.id))
  const doRecorte = (x: { safra_id: string | null; talhao_id: string }) =>
    ids.has(x.talhao_id) && (!safraId || x.safra_id === safraId)
  return {
    fazendas,
    talhoes,
    plantios: d.plantios.filter(doRecorte),
    colheitas: d.colheitas.filter(doRecorte),
    diario: d.diario.filter(doRecorte),
    despesas: d.despesas.filter(
      (x) => (!safraId || x.safra_id === safraId) && (!fazendaId || x.fazenda_id === fazendaId)
    ),
  }
}

export type Resumo = ReturnType<typeof resumo>

export function resumo(d: Dados, recorte: Recorte) {
  const { fazendas, talhoes, plantios, colheitas, despesas } = filtrar(d, recorte)
  const areaTotal = soma(fazendas, (f) => f.area_total_ha)
  const areaPlantada = soma(plantios, (p) => p.area_plantada_ha)
  const areaColhida = soma(colheitas, (c) => c.area_colhida_ha)
  const colhido = soma(colheitas, sacas)
  const gastos = soma(despesas, (x) => x.valor)
  const vendas = soma(colheitas, receita)

  // O que ainda está no campo: área plantada menos a colhida, talhão por talhão, na produtividade esperada.
  const pesoPadrao = d.perfis[0]?.peso_saca_kg ?? 60
  let aColher = 0
  let aColherComPreco = 0
  let receitaAColher = 0
  let semEstimativa = 0
  for (const g of porSafraETalhao(plantios, colheitas)) {
    if (g.areaRestante <= 0) continue
    if (g.esperada == null) {
      semEstimativa++
      continue
    }
    const sc = g.areaRestante * g.esperada
    const preco = d.safras.find((s) => s.id === g.safraId)?.preco_saca_previsto
    aColher += sc
    if (preco != null) {
      aColherComPreco += sc
      receitaAColher += sc * preco
    }
  }

  // Colheita sem preço de venda entra na estimativa pelo preço previsto da safra.
  let receitaSemPreco = 0
  let colhidoSemPreco = 0
  for (const c of colheitas) {
    if (c.preco_saca != null) continue
    const preco = d.safras.find((s) => s.id === c.safra_id)?.preco_saca_previsto
    if (preco == null) colhidoSemPreco += sacas(c)
    else receitaSemPreco += sacas(c) * preco
  }

  const producaoEstimada = colhido + aColher
  const faltaPreco = colhidoSemPreco > 0 || aColher - aColherComPreco > 0
  const receitaEstimada = vendas + receitaSemPreco + receitaAColher

  return {
    areaTotal,
    areaPlantada,
    areaColhida,
    talhoes: talhoes.length,
    talhoesPlantados: new Set(plantios.map((p) => p.talhao_id)).size,
    gastos,
    colhido,
    vendas,
    aColher,
    producaoEstimada,
    pesoPadrao,
    semEstimativa,
    faltaPreco,
    /** Já colhido por área colhida; antes da colheita, o esperado por área plantada. */
    produtividade: areaColhida > 0 ? colhido / areaColhida : semEstimativa ? null : dividir(producaoEstimada, areaPlantada),
    produtividadeReal: areaColhida > 0,
    custoPorHa: dividir(gastos, areaPlantada),
    custoPorSaca: semEstimativa ? null : dividir(gastos, producaoEstimada),
    resultado: vendas - gastos,
    receitaEstimada,
    /** Só existe quando toda a produção tem estimativa e preço. Lavoura perdida tem: é prejuízo. */
    resultadoEstimado: faltaPreco || semEstimativa > 0 || !(plantios.length + colheitas.length) ? null : receitaEstimada - gastos,
  }
}

/** Junta plantios e colheitas do mesmo talhão na mesma safra. */
export function porSafraETalhao(plantios: Plantio[], colheitas: Colheita[]) {
  const grupos = new Map<string, { safraId: string; talhaoId: string; plantios: Plantio[]; colheitas: Colheita[] }>()
  const grupo = (x: { safra_id: string; talhao_id: string }) => {
    const chave = `${x.safra_id}/${x.talhao_id}`
    if (!grupos.has(chave)) grupos.set(chave, { safraId: x.safra_id, talhaoId: x.talhao_id, plantios: [], colheitas: [] })
    return grupos.get(chave)!
  }
  plantios.forEach((p) => grupo(p).plantios.push(p))
  colheitas.forEach((c) => grupo(c).colheitas.push(c))

  return [...grupos.values()].map((g) => {
    const areaPlantada = soma(g.plantios, (p) => p.area_plantada_ha)
    const areaColhida = soma(g.colheitas, (c) => c.area_colhida_ha)
    const semMeta = g.plantios.some((p) => p.produtividade_esperada_sc_ha == null)
    const colhido = soma(g.colheitas, sacas)
    return {
      ...g,
      areaPlantada,
      areaColhida,
      areaRestante: g.colheitas.some((c) => c.encerrada) ? 0 : Math.max(0, areaPlantada - areaColhida),
      colhido,
      produtividade: dividir(colhido, areaColhida),
      esperada: semMeta ? null : dividir(soma(g.plantios, (p) => p.area_plantada_ha * p.produtividade_esperada_sc_ha!), areaPlantada),
    }
  })
}

export function gastosPorCategoria(d: Dados, recorte: Recorte) {
  const { despesas } = filtrar(d, recorte)
  const total = soma(despesas, (x) => x.valor)
  return (Object.keys(CATEGORIAS_DESPESA) as CategoriaDespesa[])
    .map((categoria) => {
      const valor = soma(despesas.filter((x) => x.categoria === categoria), (x) => x.valor)
      return { categoria, valor, parte: dividir(valor, total) ?? 0 }
    })
    .filter((x) => x.valor > 0)
    .sort((a, b) => b.valor - a.valor)
}

export type CustoTalhao = {
  talhao: Talhao | null // null = gasto geral de fazenda sem nenhum talhão plantado
  fazendaId: string
  areaPlantada: number
  direto: number
  rateio: number
  total: number
  porHa: number | null
}

/**
 * Custo de cada talhão: os gastos dele mais a parte dos gastos gerais da fazenda, dividida pela área plantada.
 * A divisão é feita safra por safra, senão o talhão de uma pagaria o gasto da outra. A soma das linhas é sempre o gasto total.
 */
export function custoPorTalhao(d: Dados, recorte: Recorte): CustoTalhao[] {
  const linhas = new Map<string, CustoTalhao>()
  for (const { id } of d.safras.filter((s) => !recorte.safraId || s.id === recorte.safraId))
    for (const c of custoNaSafra(d, { ...recorte, safraId: id })) {
      const chave = c.talhao?.id ?? c.fazendaId
      const l = linhas.get(chave) ?? { ...c, areaPlantada: 0, direto: 0, rateio: 0, total: 0 }
      const total = l.total + c.total
      const areaPlantada = l.areaPlantada + c.areaPlantada
      linhas.set(chave, { ...l, areaPlantada, direto: l.direto + c.direto, rateio: l.rateio + c.rateio, total, porHa: dividir(total, areaPlantada) })
    }
  return [...linhas.values()]
}

function custoNaSafra(d: Dados, recorte: Recorte): CustoTalhao[] {
  const { fazendas, talhoes, plantios, despesas } = filtrar(d, recorte)
  return fazendas.flatMap((f) => {
    const gerais = soma(despesas.filter((x) => x.fazenda_id === f.id && !x.talhao_id), (x) => x.valor)
    const linhas = talhoes
      .filter((t) => t.fazenda_id === f.id)
      .map((t) => ({
        talhao: t,
        areaPlantada: soma(plantios.filter((p) => p.talhao_id === t.id), (p) => p.area_plantada_ha),
        direto: soma(despesas.filter((x) => x.talhao_id === t.id), (x) => x.valor),
      }))
      .filter((l) => l.areaPlantada > 0 || l.direto > 0)
    const area = soma(linhas, (l) => l.areaPlantada)
    const custos: CustoTalhao[] = linhas.map((l) => {
      const rateio = area > 0 ? (gerais * l.areaPlantada) / area : 0
      const total = l.direto + rateio
      return { ...l, fazendaId: f.id, rateio, total, porHa: dividir(total, l.areaPlantada) }
    })
    if (gerais > 0 && area === 0)
      custos.push({ talhao: null, fazendaId: f.id, areaPlantada: 0, direto: gerais, rateio: 0, total: gerais, porHa: null })
    return custos
  })
}

/** Gastos e vendas somados dia a dia. */
export function evolucao(d: Dados, recorte: Recorte) {
  const { despesas, colheitas } = filtrar(d, recorte)
  const dias = new Map<string, { gastos: number; vendas: number }>()
  const dia = (data: string) => {
    if (!dias.has(data)) dias.set(data, { gastos: 0, vendas: 0 })
    return dias.get(data)!
  }
  despesas.forEach((x) => (dia(x.data).gastos += x.valor))
  colheitas.filter((c) => c.preco_saca != null).forEach((c) => (dia(c.data).vendas += receita(c)))
  let gastos = 0
  let vendas = 0
  return [...dias.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([data, v]) => ({ data, gastos: (gastos += v.gastos), vendas: (vendas += v.vendas) }))
}

/** Produtividade de cada safra, para comparar uma com a outra. */
export function produtividadePorSafra(d: Dados, fazendaId: string | null) {
  return d.safras
    .map((safra) => {
      const { colheitas } = filtrar(d, { safraId: safra.id, fazendaId })
      return {
        safra,
        sacas: soma(colheitas, sacas),
        produtividade: dividir(soma(colheitas, sacas), soma(colheitas, (c) => c.area_colhida_ha)),
      }
    })
    .filter((x) => x.produtividade != null)
    .sort((a, b) => ordemDaSafra(a.safra).localeCompare(ordemDaSafra(b.safra)))
}

export const ordemDaSafra = (s: { epoca: string; ano_agricola: string }) =>
  s.ano_agricola + ["verao", "safrinha", "inverno"].indexOf(s.epoca)

/** Estoque = inicial + compras lançadas nas despesas - uso registrado no diário. */
export function estoque(d: Dados, insumoId: string) {
  const insumo = d.insumos.find((i) => i.id === insumoId)
  if (!insumo) return { comprado: 0, usado: 0, saldo: 0 }
  const comprado = soma(d.despesas.filter((x) => x.insumo_id === insumoId), (x) => x.quantidade ?? 0)
  const usado = soma(d.diario.filter((x) => x.insumo_id === insumoId && x.situacao === "feita"), (x) => x.quantidade ?? 0)
  // Arredonda no milésimo guardado no banco, senão 0,1 + 0,2 - 0,3 vira um estoque "negativo".
  return { comprado, usado, saldo: Math.round((insumo.estoque_inicial + comprado - usado) * 1000) / 1000 }
}

/** Estágio mais recente registrado para o plantio. */
export function estagioAtual(d: Dados, plantioId: string): Estagio | null {
  const registros = d.acompanhamentos.filter((a) => a.plantio_id === plantioId)
  if (!registros.length) return null
  return registros.reduce((ultimo, a) => {
    const ordem = a.data.localeCompare(ultimo.data) || ORDEM_ESTAGIOS.indexOf(a.estagio) - ORDEM_ESTAGIOS.indexOf(ultimo.estagio)
    return ordem > 0 ? a : ultimo
  }).estagio
}

export type Atividade = {
  id: string
  tipo: "diario" | "colheita"
  data: string
  titulo: string
  talhaoId: string
  atrasada: boolean
}

/** O que vem pela frente: atividades planejadas no diário e colheitas previstas. */
export function proximasAtividades(d: Dados, recorte: Recorte, base = hoje()): Atividade[] {
  const { diario, plantios, colheitas, talhoes } = filtrar(d, recorte)
  const doRecorte = new Set(talhoes.map((t) => t.id))
  // Atividade planejada sem safra também aparece, para não se perder quando a safra muda.
  const planejadas = recorte.safraId ? [...diario, ...d.diario.filter((x) => !x.safra_id && doRecorte.has(x.talhao_id))] : diario
  const lista: Atividade[] = planejadas
    .filter((x) => x.situacao === "planejada")
    .map((x) => ({ id: x.id, tipo: "diario", data: x.data, titulo: x.descricao, talhaoId: x.talhao_id, atrasada: x.data < base }))
  for (const g of porSafraETalhao(plantios, colheitas)) {
    if (g.areaRestante <= 0) continue
    for (const p of g.plantios)
      if (p.previsao_colheita)
        lista.push({ id: p.id, tipo: "colheita", data: p.previsao_colheita, titulo: "Colheita prevista", talhaoId: p.talhao_id, atrasada: p.previsao_colheita < base })
  }
  return lista.sort((a, b) => a.data.localeCompare(b.data))
}

const NIVEIS = ["grave", "atencao", "lembrete"] as const
export type Alerta = { id: string; nivel: (typeof NIVEIS)[number]; titulo: string; texto: string; rota: string }

export function alertas(d: Dados, base = hoje()): Alerta[] {
  const lista: Alerta[] = []
  const talhao = (id: string) => d.talhoes.find((t) => t.id === id)?.nome ?? "Talhão apagado"

  for (const a of proximasAtividades(d, { safraId: null, fazendaId: null }, base)) {
    const falta = diasEntre(base, a.data)
    const rota = a.tipo === "diario" ? `/diario/${a.id}` : `/plantios/${a.id}`
    if (falta < 0)
      lista.push({
        id: `atraso-${a.id}`,
        nivel: "grave",
        titulo: a.tipo === "colheita" ? "Colheita passou da data prevista" : `Atividade atrasada: ${a.titulo}`,
        texto: `${talhao(a.talhaoId)}, ${atraso(a.data, base)}`,
        rota,
      })
    else if (a.tipo === "colheita" && falta <= 15)
      lista.push({ id: `colheita-${a.id}`, nivel: "lembrete", titulo: "Colheita chegando", texto: `${talhao(a.talhaoId)}, ${falta === 0 ? "previsão para hoje" : `${falta === 1 ? "falta" : "faltam"} ${plural(falta, "dia", "dias")}`}`, rota })
  }

  for (const i of d.insumos) {
    const { saldo } = estoque(d, i.id)
    const rota = `/insumos/${i.id}`
    if (saldo < 0)
      lista.push({ id: `estoque-${i.id}`, nivel: "grave", titulo: `Estoque negativo: ${i.nome}`, texto: "O uso no diário passou do que foi comprado. Confira os lançamentos.", rota })
    else if (i.estoque_minimo != null && saldo <= i.estoque_minimo)
      lista.push({ id: `estoque-${i.id}`, nivel: "atencao", titulo: `Estoque baixo: ${i.nome}`, texto: saldo ? `Restam ${quantia(saldo, i.unidade)}.` : "Acabou.", rota })
  }

  for (const s of d.safras) {
    if (s.preco_saca_previsto != null) continue
    if (d.colheitas.some((c) => c.safra_id === s.id && c.preco_saca == null) || d.plantios.some((p) => p.safra_id === s.id))
      lista.push({ id: `preco-${s.id}`, nivel: "lembrete", titulo: "Safra sem preço previsto", texto: "Informe o preço da saca para ver o lucro estimado.", rota: `/safras/${s.id}` })
  }

  const assinatura = d.assinaturas[0]
  if (assinatura?.vence_em && assinatura.vence_em <= somarDias(base, 7)) {
    const venceu = assinatura.vence_em < base
    lista.push({ id: "plano", nivel: venceu ? "grave" : "atencao", titulo: venceu ? "Seu plano venceu" : "Seu plano está vencendo", texto: venceu ? "Seus dados continuam aqui, com os limites do plano Básico." : "Veja a data na tela do plano.", rota: "/plano" })
  }

  return lista.sort((a, b) => NIVEIS.indexOf(a.nivel) - NIVEIS.indexOf(b.nivel))
}

/** Plano que vale agora: vencido ou cancelado cai para o Básico, igual ao banco. */
export function planoAtual(d: Dados, base = hoje()) {
  const a = d.assinaturas[0]
  const vale = a && (a.situacao === "ativa" || a.situacao === "teste") && (!a.vence_em || a.vence_em >= base)
  return d.planos.find((p) => p.id === (vale ? a.plano_id : "basico")) ?? null
}
