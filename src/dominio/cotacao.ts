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
