import { plural } from "./formato.ts"
import type { Dados, Tabela } from "./tipos.ts"

type Ligacao = [tabela: Tabela, coluna: string, um: string, varios: string]
const plantios: Ligacao = ["plantios", "talhao_id", "plantio", "plantios"]
const colheitas: Ligacao = ["colheitas", "talhao_id", "colheita", "colheitas"]
const despesas: Ligacao = ["despesas", "talhao_id", "despesa", "despesas"]
const diario: Ligacao = ["diario", "talhao_id", "registro do diário", "registros do diário"]
const vendas: Ligacao = ["vendas", "safra_id", "venda", "vendas"]
const por = (coluna: string, [tabela, , um, varios]: Ligacao): Ligacao => [tabela, coluna, um, varios]

// Mesmas ligações das chaves estrangeiras do banco, que recusa apagar quem ainda tem dependentes.
const LIGACOES: Partial<Record<Tabela, Ligacao[]>> = {
  fazendas: [["talhoes", "fazenda_id", "talhão", "talhões"], por("fazenda_id", despesas), por("fazenda_id", vendas)],
  talhoes: [plantios, colheitas, despesas, diario],
  safras: [plantios, colheitas, despesas, diario, vendas].map((l) => por("safra_id", l)),
  insumos: [despesas, diario].map((l) => por("insumo_id", l)),
  plantios: [["acompanhamentos", "plantio_id", "estágio da lavoura", "estágios da lavoura"]],
}

/** Colheitas do talhão na safra, quando a área dos outros plantios não cobre o que já foi colhido. */
export function colheitasDoPlantio(d: Dados, plantioId: string) {
  const p = d.plantios.find((x) => x.id === plantioId)!
  const mesmoLugar = (x: { talhao_id: string; safra_id: string }) => x.talhao_id === p.talhao_id && x.safra_id === p.safra_id
  const colheitas = d.colheitas.filter(mesmoLugar)
  const colhida = colheitas.reduce((s, c) => s + c.area_colhida_ha, 0)
  const outros = d.plantios.reduce((s, x) => (x.id !== plantioId && mesmoLugar(x) ? s + x.area_plantada_ha : s), 0)
  return colhida - outros > 0.005 ? colheitas.length : 0
}

/** O que ainda usa este registro, em uma frase. null = pode apagar. */
export function dependentes(d: Dados, tabela: Tabela, id: string): string | null {
  const partes = (LIGACOES[tabela] ?? [])
    .map(([t, coluna, um, varios]) => {
      const n = (d[t] as unknown as Record<string, unknown>[]).filter((l) => l[coluna] === id).length
      return n ? plural(n, um, varios) : ""
    })
    .filter(Boolean)
  if (tabela === "plantios") {
    const n = colheitasDoPlantio(d, id)
    if (n) partes.push(plural(n, "colheita", "colheitas"))
  }
  return partes.length ? partes.join(", ").replace(/, ([^,]*)$/, " e $1") : null
}
