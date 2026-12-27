import { contasAPagar, proximasAtividades } from "./calculos.ts"
import { dinheiro, hoje, somarDias } from "./formato.ts"
import type { Dados } from "./tipos.ts"

export type Aviso = { dia: string; titulo: string; texto: string }

/** Um aviso por manhã, com tudo o que cai no dia, para os próximos 60 dias. O Android mostra mesmo com o app fechado. */
export function avisosDoCelular(d: Dados, base = hoje()): Aviso[] {
  const porDia = new Map<string, string[]>()
  const juntar = (dia: string, linha: string) => {
    if (dia >= base && dia <= somarDias(base, 60)) porDia.set(dia, [...(porDia.get(dia) ?? []), linha])
  }
  const talhao = (id: string) => d.talhoes.find((t) => t.id === id)?.nome
  for (const a of proximasAtividades(d, { safraId: null, fazendaId: null }, base)) juntar(a.data, [a.titulo, talhao(a.talhaoId)].filter(Boolean).join(", "))
  for (const x of contasAPagar(d.despesas)) {
    if (!x.vencimento) continue
    juntar(somarDias(x.vencimento, -1), `Conta vence amanhã: ${x.descricao}, ${dinheiro(x.valor)}`)
    juntar(x.vencimento, `Conta vence hoje: ${x.descricao}, ${dinheiro(x.valor)}`)
  }
  return [...porDia]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([dia, linhas]) => ({ dia, titulo: linhas.length === 1 ? "Para hoje" : `${linhas.length} avisos para hoje`, texto: linhas.join("\n").slice(0, 1000) }))
}
