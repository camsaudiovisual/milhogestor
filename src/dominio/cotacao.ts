import { diasEntre } from "./formato.ts"

/** Preço da saca de 60 kg em um dia. */
export type Cotacao = { data: string; valor: number }

/** Lê o quadro do CEPEA. Se o formato mudar, devolve null em vez de arriscar um número errado. */
export function lerQuadro(texto: string): Cotacao | null {
  const achado = /<td>(\d\d)\/(\d\d)\/(20\d\d)<\/td>\s*<td><span class="maior">Milho<\/span>[^]{0,60}?sc de 60kg<\/span><\/td>\s*<td>R\$ <span class="maior">(\d{1,3}),(\d\d)<\/span>/.exec(texto)
  if (!achado) return null
  const [, dia, mes, ano, reais, centavos] = achado
  return { data: `${ano}-${mes}-${dia}`, valor: Number(`${reais}.${centavos}`) }
}

/** Preço possível e recente. Dez dias cobrem os feriados de fim de ano, quando o CEPEA não publica. */
export function cotacaoValida(c: Partial<Cotacao> | null | undefined, hoje: string): c is Cotacao {
  if (typeof c?.valor !== "number" || !(c.valor >= 10 && c.valor <= 500)) return false
  if (typeof c.data !== "string" || Number.isNaN(Date.parse(c.data))) return false
  const dias = diasEntre(c.data, hoje)
  return dias >= -1 && dias <= 10
}

/** Preço por quilo pago ao produtor em cada estado, na última semana publicada pela Conab. */
export type PrecosPorEstado = Partial<Record<string, { de: string; ate: string; kg: number }>>

/** Preço do estado, se for possível e recente. A Conab publica por semana, e trinta dias cobrem os atrasos. */
export function precoDoEstado(precos: PrecosPorEstado | null, uf: string, hoje: string) {
  const p = precos?.[uf]
  if (typeof p?.kg !== "number" || !(p.kg * 60 >= 10 && p.kg * 60 <= 500)) return null
  if ([p.de, p.ate].some((d) => typeof d !== "string" || Number.isNaN(Date.parse(d)))) return null
  const dias = diasEntre(p.ate, hoje)
  return dias >= -7 && dias <= 30 ? { uf, ...p } : null
}

/** Valor da saca no peso usado pela pessoa, a partir do preço do quilo. */
export const precoDaSaca = (kg: number, peso: number) => Math.round(Number((kg * peso * 100).toFixed(6))) / 100
