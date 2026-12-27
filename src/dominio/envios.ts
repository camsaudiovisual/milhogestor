import { chuvaMedia, chuvaPorTalhao, contasAPagar, proximasAtividades, resumo } from "./calculos.ts"
import type { Recorte } from "./calculos.ts"
import { dataBR, dinheiro, hoje, numero, plural, quando } from "./formato.ts"
import { CATEGORIAS_DESPESA, ESTAGIOS, nomeDaSafra, OCORRENCIAS } from "./listas.ts"
import type { Acompanhamento, Dados } from "./tipos.ts"

// Textos e planilhas que saem do app pela mão da pessoa.

export const linkDoWhatsApp = (texto: string) => `https://wa.me/?text=${encodeURIComponent(texto)}`

export function textoDoResumo(d: Dados, recorte: Recorte, base = hoje()) {
  const q = resumo(d, recorte)
  const safra = d.safras.find((s) => s.id === recorte.safraId)
  const fazenda = d.fazendas.find((f) => f.id === recorte.fazendaId) ?? (d.fazendas.length === 1 ? d.fazendas[0] : null)
  const chuva = chuvaMedia(chuvaPorTalhao(d, recorte))
  const aPagar = contasAPagar(d.despesas.filter((x) => (!recorte.safraId || x.safra_id === recorte.safraId) && (!recorte.fazendaId || x.fazenda_id === recorte.fazendaId)))
  const proximas = proximasAtividades(d, recorte, base).slice(0, 3)
  const nome = (id: string) => d.talhoes.find((t) => t.id === id)?.nome ?? "Talhão apagado"
  return [
    `*${[fazenda?.nome ?? "Todas as fazendas", safra ? nomeDaSafra(safra) : "todas as safras"].join(", ")}*`,
    `Resumo de ${dataBR(base)}`,
    "",
    `Área plantada: ${numero(q.areaPlantada)} ha`,
    `Gastos: ${dinheiro(q.gastos)}${q.custoPorHa == null ? "" : ` (${dinheiro(q.custoPorHa)}/ha)`}`,
    q.colhido > 0 && `Colhido: ${plural(q.colhido, "saca", "sacas")}${q.areaColhida > 0 ? ` (${numero(q.colhido / q.areaColhida, 1)} sc/ha)` : ""}`,
    q.vendido > 0 && `Vendido: ${plural(q.vendido, "saca", "sacas")}, média de ${dinheiro(q.precoMedioVendido!)}`,
    q.resultadoEstimado != null && `${q.resultadoEstimado < 0 ? "Prejuízo" : "Lucro"} estimado: ${dinheiro(Math.abs(q.resultadoEstimado))}`,
    chuva != null && `Chuva na safra: ${numero(chuva, 0)} mm`,
    aPagar.length > 0 && `A pagar: ${dinheiro(aPagar.reduce((s, x) => s + x.valor, 0))}`,
    proximas.length > 0 && `\nPróximas atividades:\n${proximas.map((a) => `- ${a.titulo}, ${nome(a.talhaoId)}, ${quando(a.data, base)}`).join("\n")}`,
  ]
    .filter((l) => l !== false)
    .join("\n")
}

export function textoDaOcorrencia(d: Dados, a: Acompanhamento) {
  const p = d.plantios.find((x) => x.id === a.plantio_id)
  const t = d.talhoes.find((x) => x.id === p?.talhao_id)
  const f = d.fazendas.find((x) => x.id === t?.fazenda_id)
  const vistas = [...(a.ocorrencia ? [a.ocorrencia] : []), ...a.outras_ocorrencias].map((o) => OCORRENCIAS[o])
  return [
    `*${vistas.length ? vistas.join(", ") : "Acompanhamento da lavoura"}*`,
    [t?.nome, f && `${f.nome}, ${f.municipio}/${f.uf}`].filter(Boolean).join(", "),
    p && `Cultivar ${p.cultivar}, plantada em ${dataBR(p.data_plantio)}`,
    `Vistoria de ${dataBR(a.data)}, em ${ESTAGIOS[a.estagio].toLowerCase()}`,
    a.observacoes,
  ]
    .filter(Boolean)
    .join("\n")
}

/** Planilha que o Excel em português abre direto: ponto e vírgula, vírgula decimal e acentos. */
export function montarCsv(linhas: (string | number | null)[][]) {
  const celula = (v: string | number | null) => {
    if (v == null) return ""
    if (typeof v === "number") return String(v).replace(".", ",")
    // Texto que começa como fórmula seria executado pela planilha.
    const seguro = /^[=+\-@\t\r]/.test(v) ? `'${v}` : v
    return /[";\r\n]/.test(seguro) ? `"${seguro.replaceAll('"', '""')}"` : seguro
  }
  return "\ufeff" + linhas.map((l) => l.map(celula).join(";")).join("\r\n") + "\r\n"
}

export const PLANILHAS = { despesas: "Despesas", colheitas: "Colheitas", vendas: "Vendas" }

export function planilha(d: Dados, tabela: keyof typeof PLANILHAS) {
  const nome = (lista: { id: string; nome: string }[], id: string | null) => lista.find((x) => x.id === id)?.nome ?? null
  const safra = (id: string) => {
    const s = d.safras.find((x) => x.id === id)
    return s ? nomeDaSafra(s) : null
  }
  const porData = <T extends { data: string }>(lista: T[]) => [...lista].sort((a, b) => a.data.localeCompare(b.data))
  if (tabela === "despesas")
    return montarCsv([
      ["Data", "Categoria", "Descrição", "Valor (R$)", "Fazenda", "Talhão", "Safra", "Insumo", "Quantidade", "Fornecedor", "Situação", "Vencimento", "Custo em sacas", "Observações"],
      ...porData(d.despesas).map((x) => [
        dataBR(x.data), CATEGORIAS_DESPESA[x.categoria], x.descricao, x.valor, nome(d.fazendas, x.fazenda_id), x.talhao_id ? nome(d.talhoes, x.talhao_id) : "Fazenda toda",
        safra(x.safra_id), nome(d.insumos, x.insumo_id), x.quantidade, x.fornecedor, x.pago ? "Pago" : "A pagar", x.vencimento && dataBR(x.vencimento), x.sacas, x.observacoes,
      ]),
    ])
  if (tabela === "vendas")
    return montarCsv([
      ["Data", "Situação", "Comprador", "Sacas", "Preço da saca (R$)", "Valor (R$)", "Fazenda", "Safra", "Observações"],
      ...porData(d.vendas).map((x) => [
        dataBR(x.data), x.situacao === "contrato" ? "Contrato" : "Entregue", x.comprador, x.sacas, x.preco_saca, Math.round(x.sacas * x.preco_saca * 100) / 100, nome(d.fazendas, x.fazenda_id), safra(x.safra_id), x.observacoes,
      ]),
    ])
  return montarCsv([
    ["Data", "Fazenda", "Talhão", "Safra", "Área colhida (ha)", "Quantidade (kg)", "Peso da saca (kg)", "Sacas", "Preço da saca (R$)", "Observações"],
    ...porData(d.colheitas).map((x) => [
      dataBR(x.data), nome(d.fazendas, d.talhoes.find((t) => t.id === x.talhao_id)?.fazenda_id ?? null), nome(d.talhoes, x.talhao_id), safra(x.safra_id), x.area_colhida_ha, x.quantidade_kg,
      x.peso_saca_kg, Math.round((x.quantidade_kg / x.peso_saca_kg) * 100) / 100, x.preco_saca, x.observacoes,
    ]),
  ])
}
