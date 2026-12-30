import { custoPorTalhao, dividir, estagioAtual, estoque, evolucao, gastosPorCategoria, porSafraETalhao, receita, resumo, sacas } from "./calculos.ts"
import type { Resumo } from "./calculos.ts"
import { dataBR, dinheiro, mesAno, numero, plural, porcento, quantia } from "./formato.ts"
import { CATEGORIAS_DESPESA, CATEGORIAS_INSUMO, ESTAGIOS, nomeDaSafra, TIPOS_DIARIO } from "./listas.ts"
import type { Dados, Despesa, Venda } from "./tipos.ts"

export const RELATORIOS = {
  resumo: "Resumo da safra",
  despesas: "Despesas e receitas",
  insumos: "Consumo de insumos",
  operacoes: "Operações realizadas",
  produtividade: "Produtividade por talhão",
  custos: "Custo por hectare",
  resultado: "Resultado financeiro",
}
export type TipoDeRelatorio = keyof typeof RELATORIOS

/** Vazio quer dizer todos. As datas são AAAA-MM-DD. */
export type Filtros = { safraId: string; fazendaId: string; talhaoId: string; de: string; ate: string }

export type Coluna = { titulo: string; numero?: boolean }
export type Bloco =
  | { tipo: "resumo"; titulo: string; itens: [rotulo: string, valor: string][] }
  | { tipo: "tabela"; titulo: string; colunas: Coluna[]; linhas: string[][]; total?: string[]; vazio: string }

/** Pronto para mostrar. A tela e o PDF usam este mesmo conteúdo. */
export type Relatorio = { titulo: string; filtros: [rotulo: string, valor: string][]; blocos: Bloco[]; notas: string[] }

const TUDO = { safraId: null, fazendaId: null }
/** Sem valor para mostrar. */
export const NADA = "-"
const texto = (titulo: string): Coluna => ({ titulo })
const num = (titulo: string): Coluna => ({ titulo, numero: true })
const soma = <T>(lista: T[], valor: (item: T) => number) => lista.reduce((total, item) => total + valor(item), 0)
const porData = (a: { data: string }, b: { data: string }) => a.data.localeCompare(b.data)

const ha = (n: number) => `${numero(n)} ha`
const sc = (n: number) => plural(n, "saca", "sacas")
const scHa = (n: number | null) => (n == null ? NADA : `${numero(n, 1)} sc/ha`)
const reais = (n: number | null) => (n == null ? NADA : dinheiro(n))

/** Parte de um gasto da fazenda toda que cabe ao talhão: a mesma divisão por área plantada do custo por talhão. */
function parteDoTalhao(d: Dados, talhaoId: string, x: Despesa) {
  const daFazenda = new Set(d.talhoes.filter((t) => t.fazenda_id === x.fazenda_id).map((t) => t.id))
  const plantados = d.plantios.filter((p) => p.safra_id === x.safra_id && daFazenda.has(p.talhao_id))
  return dividir(soma(plantados.filter((p) => p.talhao_id === talhaoId), (p) => p.area_plantada_ha), soma(plantados, (p) => p.area_plantada_ha)) ?? 0
}

/** Parte de um lote vendido que cabe ao talhão: conforme o milho dele que não foi vendido na colheita ou, antes de colher, conforme a área plantada. */
function parteDaVenda(d: Dados, talhaoId: string, x: Venda) {
  const daFazenda = new Set(d.talhoes.filter((t) => t.fazenda_id === x.fazenda_id).map((t) => t.id))
  const doLote = <T extends { safra_id: string; talhao_id: string }>(lista: T[]) => lista.filter((l) => l.safra_id === x.safra_id && daFazenda.has(l.talhao_id))
  const parte = <T extends { talhao_id: string }>(lista: T[], valor: (l: T) => number) => dividir(soma(lista.filter((l) => l.talhao_id === talhaoId), valor), soma(lista, valor))
  return parte(doLote(d.colheitas).filter((c) => c.preco_saca == null), sacas) ?? parte(doLote(d.plantios), (p) => p.area_plantada_ha) ?? 0
}

/** Só o que entra no relatório. Com um talhão escolhido, o gasto da fazenda toda e as vendas em lote entram na parte que cabe a ele. */
export function recortar(d: Dados, f: Filtros): Dados {
  const noPeriodo = (data: string) => (!f.de || data >= f.de) && (!f.ate || data <= f.ate)
  const talhoes = d.talhoes.filter((t) => (!f.fazendaId || t.fazenda_id === f.fazendaId) && (!f.talhaoId || t.id === f.talhaoId))
  const fazendas = d.fazendas.filter((x) => (!f.fazendaId || x.id === f.fazendaId) && (!f.talhaoId || talhoes.some((t) => t.fazenda_id === x.id)))
  const serve = (x: { talhao_id: string; safra_id: string | null }) => talhoes.some((t) => t.id === x.talhao_id) && (!f.safraId || x.safra_id === f.safraId)

  const despesas = d.despesas
    .filter((x) => noPeriodo(x.data) && (!f.safraId || x.safra_id === f.safraId) && fazendas.some((z) => z.id === x.fazenda_id))
    .flatMap((x) => {
      if (!f.talhaoId || x.talhao_id === f.talhaoId) return x
      const parte = x.talhao_id ? 0 : parteDoTalhao(d, f.talhaoId, x)
      return parte ? { ...x, valor: x.valor * parte } : []
    })
  const diario = d.diario.filter((x) => serve(x) && noPeriodo(x.data) && x.situacao === "feita")
  const colheitas = d.colheitas.filter((x) => serve(x) && noPeriodo(x.data))
  const vendas = d.vendas
    .filter((x) => noPeriodo(x.data) && (!f.safraId || x.safra_id === f.safraId) && fazendas.some((z) => z.id === x.fazenda_id))
    .flatMap((x) => {
      if (!f.talhaoId) return x
      const parte = parteDaVenda(d, f.talhaoId, x)
      return parte ? { ...x, sacas: x.sacas * parte } : []
    })
  const plantios = d.plantios.filter(serve)
  // A área plantada é a da safra inteira. Sem safra escolhida, contam as safras que tiveram movimento no período.
  const comMovimento = new Set([...despesas, ...diario, ...colheitas, ...vendas, ...plantios.filter((p) => noPeriodo(p.data_plantio))].map((x) => x.safra_id))
  return { ...d, fazendas, talhoes, despesas, diario, colheitas, vendas, plantios: f.safraId ? plantios : plantios.filter((p) => comMovimento.has(p.safra_id)) }
}

/** O que os relatórios recebem: dados do recorte, dados da conta, filtros e nomes prontos. */
function contexto(d: Dados, f: Filtros) {
  const r = recortar(d, f)
  const fazenda = (id: string) => d.fazendas.find((x) => x.id === id)?.nome ?? "Fazenda apagada"
  const safra = (id: string | null) => {
    const s = d.safras.find((x) => x.id === id)
    return s ? nomeDaSafra(s) : "Sem safra"
  }
  const talhao = (id: string | null) => {
    const t = d.talhoes.find((x) => x.id === id)
    const nome = t?.nome ?? (id ? "Talhão apagado" : "Fazenda toda")
    return t && r.fazendas.length > 1 ? `${nome} (${fazenda(t.fazenda_id)})` : nome
  }
  /** Coluna e valor da safra, só quando o relatório junta mais de uma. */
  const colunaSafra = f.safraId ? [] : [texto("Safra")]
  const daSafra = (id: string | null) => (f.safraId ? [] : [safra(id)])
  return { d, r, f, q: resumo(r, TUDO), periodo: Boolean(f.de || f.ate), fazenda, safra, talhao, colunaSafra, daSafra }
}
type Contexto = ReturnType<typeof contexto>

function dinheiroDaSafra(q: Resumo, periodo: boolean): [string, string][] {
  const realizado: [string, string][] = [
    ["Vendas da colheita", dinheiro(q.vendas)],
    ["Custo total", dinheiro(q.gastos)],
    [periodo ? "Saldo no período" : "Saldo até agora", dinheiro(q.resultado)],
    ["Custo por hectare", reais(q.custoPorHa)],
  ]
  if (periodo) return realizado
  const fim = q.resultadoEstimado
  return [
    ...realizado,
    [q.aColher > 0 ? "Custo por saca (estimado)" : "Custo por saca", reais(q.custoPorSaca)],
    ["Receita estimada", fim == null ? NADA : dinheiro(q.receitaEstimada)],
    ...(fim != null && q.sacasExcedentes > 0
      ? [[`Inclui ${numero(q.sacasExcedentes)} sc acima da produção`, dinheiro(q.receitaExcedente)] as [string, string]]
      : []),
    [fim != null && fim < 0 ? "Prejuízo estimado" : "Lucro estimado", fim == null ? NADA : dinheiro(Math.abs(fim))],
  ]
}

function gastosDoRecorte({ r, q }: Contexto): Bloco {
  return {
    tipo: "tabela",
    titulo: "Gastos por categoria",
    colunas: [texto("Categoria"), num("Parte"), num("Por hectare"), num("Valor")],
    linhas: gastosPorCategoria(r, TUDO).map((g) => [CATEGORIAS_DESPESA[g.categoria], porcento(g.parte), reais(dividir(g.valor, q.areaPlantada)), dinheiro(g.valor)]),
    total: ["Total", "100%", reais(q.custoPorHa), dinheiro(q.gastos)],
    vazio: "Nenhum gasto com estes filtros.",
  }
}

const MONTAR: Record<TipoDeRelatorio, (c: Contexto) => Bloco[]> = {
  resumo: ({ r, f, q, periodo, talhao, colunaSafra, daSafra }) => {
    const esperada = dividir(
      soma(r.plantios, (p) => p.area_plantada_ha * (p.produtividade_esperada_sc_ha ?? 0)),
      soma(r.plantios.filter((p) => p.produtividade_esperada_sc_ha != null), (p) => p.area_plantada_ha)
    )
    return [
      {
        tipo: "resumo",
        titulo: "Área",
        itens: [
          f.talhaoId ? ["Área do talhão", ha(soma(r.talhoes, (t) => t.area_ha))] : ["Área total", ha(q.areaTotal)],
          ["Área plantada", ha(q.areaPlantada)],
          ["Área colhida", ha(q.areaColhida)],
          ["Talhões plantados", `${q.talhoesPlantados} de ${q.talhoes}`],
        ],
      },
      {
        tipo: "resumo",
        titulo: "Produção",
        itens: [
          [periodo ? "Colhido no período" : "Colhido até agora", sc(q.colhido)],
          ["Produtividade colhida", scHa(dividir(q.colhido, q.areaColhida))],
          ["Produtividade esperada", scHa(esperada)],
          ...(periodo ? [] : ([["Falta colher (estimado)", q.semEstimativa ? NADA : sc(q.aColher)], ["Produção estimada", q.semEstimativa ? NADA : sc(q.producaoEstimada)]] as [string, string][])),
        ],
      },
      { tipo: "resumo", titulo: "Dinheiro", itens: dinheiroDaSafra(q, periodo) },
      {
        tipo: "tabela",
        titulo: "Plantios",
        colunas: [...colunaSafra, texto("Talhão"), texto("Cultivar"), texto("Plantio"), num("Área"), texto("Estágio"), texto("Colheita prevista")],
        linhas: [...r.plantios]
          .sort((a, b) => a.data_plantio.localeCompare(b.data_plantio))
          .map((p) => {
            const estagio = estagioAtual(r, p.id)
            return [...daSafra(p.safra_id), talhao(p.talhao_id), p.cultivar, dataBR(p.data_plantio), ha(p.area_plantada_ha), estagio ? ESTAGIOS[estagio] : NADA, p.previsao_colheita ? dataBR(p.previsao_colheita) : NADA]
          }),
        vazio: "Nenhum plantio com estes filtros.",
      },
    ]
  },

  despesas: (c) => {
    const { r, f, q, periodo, talhao, colunaSafra, daSafra } = c
    const proprias = r.despesas.filter((x) => !f.talhaoId || x.talhao_id).sort(porData)
    const divididas = f.talhaoId ? r.despesas.filter((x) => !x.talhao_id) : []
    const antes = colunaSafra.map(() => "")
    return [
      {
        tipo: "resumo",
        titulo: "Total",
        itens: [
          ["Receitas", dinheiro(q.vendas)],
          ["Despesas", dinheiro(q.gastos)],
          [periodo ? "Saldo no período" : "Saldo até agora", dinheiro(q.resultado)],
        ],
      },
      {
        tipo: "tabela",
        titulo: "Despesas",
        colunas: [texto("Data"), ...colunaSafra, texto("Descrição"), texto("Categoria"), texto("Talhão"), texto("Fornecedor"), num("Valor")],
        linhas: [
          ...proprias.map((x) => [dataBR(x.data), ...daSafra(x.safra_id), x.descricao, CATEGORIAS_DESPESA[x.categoria], talhao(x.talhao_id), x.fornecedor ?? NADA, dinheiro(x.valor)]),
          ...(divididas.length ? [[NADA, ...antes, "Parte dos gastos da fazenda toda", "Várias", "Fazenda toda", NADA, dinheiro(soma(divididas, (x) => x.valor))]] : []),
        ],
        total: ["Total", ...antes, "", "", "", "", dinheiro(q.gastos)],
        vazio: "Nenhuma despesa com estes filtros.",
      },
      {
        tipo: "tabela",
        titulo: "Receitas",
        colunas: [texto("Data"), ...colunaSafra, texto("Talhão"), num("Quantidade"), num("Preço da saca"), num("Valor")],
        linhas: [...r.colheitas].sort(porData).map((x) => [dataBR(x.data), ...daSafra(x.safra_id), talhao(x.talhao_id), sc(sacas(x)), x.preco_saca == null ? (r.vendas.length ? "Vendida em lotes ou guardada" : "Não vendida") : dinheiro(x.preco_saca), x.preco_saca == null ? NADA : dinheiro(receita(x))]),
        total: ["Total", ...antes, "", sc(q.colhido), "", dinheiro(soma(r.colheitas, receita))],
        vazio: "Nenhuma colheita com estes filtros.",
      },
      ...(r.vendas.length
        ? [{
            tipo: "tabela" as const,
            titulo: "Vendas em lotes e contratos",
            colunas: [texto("Data"), ...colunaSafra, texto("Comprador"), texto("Situação"), num("Quantidade"), num("Preço da saca"), num("Valor")],
            linhas: [...r.vendas].sort(porData).map((x) => [dataBR(x.data), ...daSafra(x.safra_id), x.comprador ?? NADA, x.situacao === "contrato" ? "Contrato" : "Entregue", sc(x.sacas), dinheiro(x.preco_saca), dinheiro(x.sacas * x.preco_saca)]),
            total: ["Total", ...antes, "", "", sc(soma(r.vendas, (x) => x.sacas)), "", dinheiro(soma(r.vendas, (x) => x.sacas * x.preco_saca))],
            vazio: "",
          }]
        : []),
      gastosDoRecorte(c),
    ]
  },

  insumos: ({ d, r, f, talhao }) => {
    const usos = new Map<string, { insumoId: string; talhaoId: string; quantidade: number }>()
    for (const x of r.diario) {
      if (!x.insumo_id || !x.quantidade) continue
      const chave = `${x.talhao_id}/${x.insumo_id}`
      usos.set(chave, { insumoId: x.insumo_id, talhaoId: x.talhao_id, quantidade: (usos.get(chave)?.quantidade ?? 0) + x.quantidade })
    }
    const lista = [...usos.values()]
    const insumo = (id: string) => d.insumos.find((i) => i.id === id)
    // A compra para a fazenda toda não tem um talhão, então a coluna só aparece sem esse filtro.
    const comCompra = !f.talhaoId
    const linhas = d.insumos
      .map((i) => ({
        i,
        comprado: comCompra ? soma(r.despesas.filter((x) => x.insumo_id === i.id), (x) => x.quantidade ?? 0) : 0,
        usado: soma(lista.filter((u) => u.insumoId === i.id), (u) => u.quantidade),
      }))
      .filter((l) => l.comprado || l.usado)
      .sort((a, b) => a.i.nome.localeCompare(b.i.nome, "pt-BR"))
    return [
      {
        tipo: "tabela",
        titulo: "Insumos",
        colunas: [texto("Insumo"), texto("Categoria"), ...(comCompra ? [num("Comprado")] : []), num("Estoque hoje"), num("Usado")],
        linhas: linhas.map(({ i, comprado, usado }) => [
          i.nome,
          CATEGORIAS_INSUMO[i.categoria],
          ...(comCompra ? [quantia(comprado, i.unidade)] : []),
          quantia(estoque(d, i.id).saldo, i.unidade),
          quantia(usado, i.unidade),
        ]),
        vazio: "Nenhuma compra ou uso de insumo com estes filtros.",
      },
      {
        tipo: "tabela",
        titulo: "Uso por talhão",
        colunas: [texto("Talhão"), texto("Insumo"), num("Por hectare"), num("Usado")],
        linhas: lista
          .map((u) => {
            const area = soma(r.plantios.filter((p) => p.talhao_id === u.talhaoId), (p) => p.area_plantada_ha)
            const unidade = insumo(u.insumoId)?.unidade ?? null
            return [talhao(u.talhaoId), insumo(u.insumoId)?.nome ?? "Insumo apagado", area ? `${numero(u.quantidade / area)} ${unidade ?? ""}/ha` : NADA, quantia(u.quantidade, unidade)]
          })
          .sort((a, b) => a[0].localeCompare(b[0], "pt-BR") || a[1].localeCompare(b[1], "pt-BR")),
        vazio: "Nenhum uso de insumo no diário com estes filtros.",
      },
    ]
  },

  operacoes: ({ d, r, f, talhao }) => {
    const noPeriodo = (data: string) => (!f.de || data >= f.de) && (!f.ate || data <= f.ate)
    const operacoes = [
      ...r.diario.map((x) => ({
        data: x.data,
        tipo: TIPOS_DIARIO[x.tipo],
        talhaoId: x.talhao_id,
        descricao: [x.descricao, x.observacoes].filter(Boolean).join("\n"),
        insumo: d.insumos.find((i) => i.id === x.insumo_id)?.nome ?? NADA,
        quantidade: x.quantidade == null ? NADA : quantia(x.quantidade, x.unidade),
      })),
      ...r.plantios
        .filter((p) => noPeriodo(p.data_plantio))
        .map((p) => ({ data: p.data_plantio, tipo: "Plantio", talhaoId: p.talhao_id, descricao: `Cultivar ${p.cultivar}`, insumo: NADA, quantidade: ha(p.area_plantada_ha) })),
      ...r.colheitas.map((c) => ({ data: c.data, tipo: "Colheita", talhaoId: c.talhao_id, descricao: sc(sacas(c)), insumo: NADA, quantidade: ha(c.area_colhida_ha) })),
    ].sort(porData)
    const porTipo = new Map<string, number>()
    operacoes.forEach((o) => porTipo.set(o.tipo, (porTipo.get(o.tipo) ?? 0) + 1))
    return [
      { tipo: "resumo", titulo: "Registros por atividade", itens: [...porTipo].sort((a, b) => b[1] - a[1]).map(([tipo, n]) => [tipo, numero(n)]) },
      {
        tipo: "tabela",
        titulo: "Operações",
        colunas: [texto("Data"), texto("Atividade"), texto("Talhão"), texto("Descrição"), texto("Insumo"), num("Quantidade")],
        linhas: operacoes.map((o) => [dataBR(o.data), o.tipo, talhao(o.talhaoId), o.descricao, o.insumo, o.quantidade]),
        vazio: "Nenhuma operação realizada com estes filtros.",
      },
    ]
  },

  produtividade: ({ r, q, talhao, colunaSafra, daSafra }) => {
    const grupos = porSafraETalhao(r.plantios, r.colheitas)
    const comEsperada = grupos.filter((g) => g.esperada != null)
    const kg = (lista: typeof r.colheitas) => `${numero(soma(lista, (c) => c.quantidade_kg), 0)} kg`
    return [
      {
        tipo: "tabela",
        titulo: "Talhões",
        colunas: [...colunaSafra, texto("Talhão"), texto("Cultivar"), num("Área plantada"), num("Área colhida"), num("Colhido"), num("Sacas"), num("Esperada"), num("Produtividade")],
        linhas: grupos
          .sort((a, b) => (b.produtividade ?? -1) - (a.produtividade ?? -1))
          .map((g) => [
            ...daSafra(g.safraId),
            talhao(g.talhaoId),
            [...new Set(g.plantios.map((p) => p.cultivar))].join(", ") || NADA,
            ha(g.areaPlantada),
            ha(g.areaColhida),
            kg(g.colheitas),
            numero(g.colhido, 0),
            scHa(g.esperada),
            scHa(g.produtividade),
          ]),
        total: [
          "Total",
          ...colunaSafra.map(() => ""),
          "",
          ha(q.areaPlantada),
          ha(q.areaColhida),
          kg(r.colheitas),
          numero(q.colhido, 0),
          scHa(dividir(soma(comEsperada, (g) => g.esperada! * g.areaPlantada), soma(comEsperada, (g) => g.areaPlantada))),
          scHa(dividir(q.colhido, q.areaColhida)),
        ],
        vazio: "Nenhum plantio ou colheita com estes filtros.",
      },
    ]
  },

  custos: (c) => {
    const { r, q, fazenda, talhao } = c
    const custos = custoPorTalhao(r, TUDO)
    return [
      {
        tipo: "tabela",
        titulo: "Talhões",
        colunas: [texto("Talhão"), num("Área plantada"), num("Gastos do talhão"), num("Parte dos gastos gerais"), num("Custo total"), num("Custo por hectare")],
        linhas: custos.map((l) => [l.talhao ? talhao(l.talhao.id) : `${fazenda(l.fazendaId)}, sem talhão plantado`, ha(l.areaPlantada), dinheiro(l.direto), dinheiro(l.rateio), dinheiro(l.total), reais(l.porHa)]),
        total: ["Total", ha(q.areaPlantada), dinheiro(soma(custos, (l) => l.direto)), dinheiro(soma(custos, (l) => l.rateio)), dinheiro(q.gastos), reais(q.custoPorHa)],
        vazio: "Nenhum gasto ou plantio com estes filtros.",
      },
      gastosDoRecorte(c),
    ]
  },

  resultado: (c) => {
    const { r, q, periodo } = c
    // Só o último dia de cada mês, que já traz a soma acumulada.
    const meses = new Map(evolucao(r, TUDO).map((p) => [p.data.slice(0, 7), p]))
    let antes = { gastos: 0, vendas: 0 }
    return [
      { tipo: "resumo", titulo: "Resultado", itens: dinheiroDaSafra(q, periodo) },
      gastosDoRecorte(c),
      {
        tipo: "tabela",
        titulo: "Mês a mês",
        colunas: [texto("Mês"), num("Vendas"), num("Gastos"), num("Saldo do mês"), num("Saldo acumulado")],
        linhas: [...meses].map(([mes, p]) => {
          const gastos = p.gastos - antes.gastos
          const vendas = p.vendas - antes.vendas
          antes = p
          return [mesAno(mes), dinheiro(vendas), dinheiro(gastos), dinheiro(vendas - gastos), dinheiro(p.vendas - p.gastos)]
        }),
        total: ["Total", dinheiro(q.vendas), dinheiro(q.gastos), dinheiro(q.resultado), ""],
        vazio: "Nenhum gasto ou venda com estes filtros.",
      },
    ]
  },
}

const DE_DINHEIRO: TipoDeRelatorio[] = ["resumo", "despesas", "custos", "resultado"]

function notas({ d, r, f, q, periodo }: Contexto, tipo: TipoDeRelatorio) {
  const lista: string[] = []
  const deDinheiro = DE_DINHEIRO.includes(tipo)
  if (deDinheiro && r.despesas.some((x) => !x.talhao_id))
    if (f.talhaoId) lista.push("Os gastos da fazenda toda entram na parte que cabe a este talhão, conforme a área plantada.")
    else if (tipo === "custos") lista.push("Os gastos da fazenda toda são divididos entre os talhões plantados, conforme a área.")
  if (deDinheiro && f.talhaoId && r.vendas.length) lista.push("As vendas em lote entram na parte que cabe a este talhão, conforme o milho colhido nele.")
  if (deDinheiro && r.despesas.some((x) => !x.pago)) lista.push(`Os gastos incluem ${dinheiro(soma(r.despesas.filter((x) => !x.pago), (x) => x.valor))} que ainda não foram pagos.`)
  if (!f.safraId && new Set(r.plantios.map((p) => p.safra_id)).size > 1 && tipo !== "operacoes") lista.push("A área plantada soma todas as safras.")
  if (periodo && tipo !== "operacoes") lista.push("Com datas escolhidas, entra só o que aconteceu entre elas, sem estimativas. A área plantada é a da safra inteira.")
  if (!periodo && (tipo === "resumo" || tipo === "resultado")) {
    if (q.semEstimativa) lista.push(`Para ver o lucro estimado, informe a produtividade esperada nos plantios. Falta em ${plural(q.semEstimativa, "talhão", "talhões")}.`)
    else if (q.faltaPreco) lista.push("Para ver o lucro estimado, informe o preço previsto da saca na safra.")
    else if (q.aColher > 0) lista.push("As estimativas usam a produtividade esperada de cada plantio e o preço previsto da saca na safra.")
  }
  if (f.safraId && (tipo === "operacoes" || tipo === "insumos")) {
    const soltas = recortar(d, { ...f, safraId: "" }).diario.filter((x) => !x.safra_id).length
    if (soltas) lista.push(`${plural(soltas, "registro do diário está", "registros do diário estão")} sem safra e não ${soltas === 1 ? "entrou" : "entraram"} aqui. Escolha todas as safras para ver.`)
  }
  if (tipo === "insumos") lista.push("O estoque de hoje é o da conta toda, sem os filtros.")
  return lista
}

export function montarRelatorio(d: Dados, tipo: TipoDeRelatorio, f: Filtros): Relatorio {
  const c = contexto(d, f)
  const { de, ate } = f
  return {
    titulo: RELATORIOS[tipo],
    filtros: [
      ["Safra", f.safraId ? c.safra(f.safraId) : "Todas as safras"],
      ["Fazenda", c.r.fazendas.length === 1 ? c.r.fazendas[0].nome : "Todas as fazendas"],
      ["Talhão", f.talhaoId ? (c.r.talhoes[0]?.nome ?? "Talhão apagado") : "Todos os talhões"],
      ["Período", de && ate ? `${dataBR(de)} a ${dataBR(ate)}` : de ? `A partir de ${dataBR(de)}` : ate ? `Até ${dataBR(ate)}` : "Todas as datas"],
    ],
    // Sem linhas não há o que somar.
    blocos: MONTAR[tipo](c)
      .map((b) => (b.tipo === "tabela" && !b.linhas.length ? { ...b, total: undefined } : b))
      .filter((b) => b.tipo === "tabela" || b.itens.length > 0),
    notas: notas(c, tipo),
  }
}
