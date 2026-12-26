const formatadores = new Map<string, Intl.NumberFormat>()

function formatar(valor: number, opcoes: Intl.NumberFormatOptions) {
  const chave = JSON.stringify(opcoes)
  // Sem "negative", uma sobra de conta de computador aparece como "-R$ 0,00".
  if (!formatadores.has(chave)) formatadores.set(chave, new Intl.NumberFormat("pt-BR", { signDisplay: "negative", ...opcoes }))
  // O Intl separa "R$" com espaço rígido, que a fonte do PDF não tem.
  return formatadores.get(chave)!.format(valor).replace(/\u00a0/g, " ")
}

export const numero = (valor: number, casas = 2) => formatar(valor, { maximumFractionDigits: casas })
export const dinheiro = (valor: number) => formatar(valor, { style: "currency", currency: "BRL" })
export const dinheiroCurto = (valor: number) =>
  formatar(valor, { style: "currency", currency: "BRL", notation: "compact", maximumFractionDigits: 1 })
export const porcento = (fracao: number) => formatar(fracao, { style: "percent", maximumFractionDigits: 0 })

/**
 * Lê um número digitado no padrão brasileiro. Vazio vira null; texto inválido vira NaN.
 * Um ponto seguido de três dígitos é milhar (1.500 = mil e quinhentos); fora disso é decimal (1.5).
 */
export function lerNumero(texto: string): number | null {
  const t = texto.replace(/[\s\u00a0]|R\$/g, "")
  if (!t) return null
  if (!/^-?[\d.,]*\d[\d.,]*$/.test(t)) return NaN
  if (t.includes(",")) return /^-?(\d{1,3}(\.\d{3})+|\d*),\d*$/.test(t) ? Number(t.replace(/\./g, "").replace(",", ".")) : NaN
  if (/^-?[1-9]\d{0,2}(\.\d{3})+$/.test(t)) return Number(t.replace(/\./g, ""))
  return Number(t)
}

/** Texto para preencher um campo de número: sem pontos de milhar trocados ao editar. */
export const paraCampo = (valor: number | null | undefined, casas = 3) => (valor == null ? "" : numero(valor, casas))

// Datas ----------------------------------------------------------------------

const emUTC = (data: string) => Date.parse(`${data}T00:00:00Z`)
const DIA = 86_400_000

export function hoje(agora = new Date()) {
  const dois = (n: number) => String(n).padStart(2, "0")
  return `${agora.getFullYear()}-${dois(agora.getMonth() + 1)}-${dois(agora.getDate())}`
}

export const somarDias = (data: string, dias: number) => new Date(emUTC(data) + dias * DIA).toISOString().slice(0, 10)
export const diasEntre = (de: string, ate: string) => Math.round((emUTC(ate) - emUTC(de)) / DIA)
export const dataBR = (data: string) => data.slice(0, 10).split("-").reverse().join("/")

const MESES = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"]
export const diaMes = (data: string) => `${Number(data.slice(8, 10))} ${MESES[Number(data.slice(5, 7)) - 1]}`
export const DIAS_DA_SEMANA = ["segunda-feira", "terça-feira", "quarta-feira", "quinta-feira", "sexta-feira", "sábado", "domingo"]
/** Os sete dias, de segunda a domingo, da semana em que a data cai. */
export function semanaDe(data: string) {
  const segunda = somarDias(data, -((new Date(emUTC(data)).getUTCDay() + 6) % 7))
  return DIAS_DA_SEMANA.map((_, i) => somarDias(segunda, i))
}
/** "2026-09" vira "set/2026". */
export const mesAno = (mes: string) => `${MESES[Number(mes.slice(5, 7)) - 1]}/${mes.slice(0, 4)}`

/** "hoje", "amanhã", "em 5 dias", "há 3 dias". */
export function quando(data: string, base = hoje()) {
  const d = diasEntre(base, data)
  if (d === 0) return "hoje"
  if (d === 1) return "amanhã"
  if (d === -1) return "ontem"
  return d > 0 ? `em ${d} dias` : `há ${-d} dias`
}

export const atraso = (data: string, base = hoje()) => `atraso de ${plural(diasEntre(data, base), "dia", "dias")}`

/** Ano agrícola em vigor: vira em julho. */
export function anoAgricola(data = hoje()) {
  const ano = Number(data.slice(0, 4)) - (Number(data.slice(5, 7)) < 7 ? 1 : 0)
  return `${ano}/${ano + 1}`
}

/** Época em que o milho costuma ser plantado no mês da data. */
export function epocaDoMes(data = hoje()) {
  const mes = Number(data.slice(5, 7))
  return mes <= 3 ? "safrinha" : mes <= 6 ? "inverno" : "verao"
}

const PLURAIS: Record<string, string> = { saco: "sacos", dose: "doses" }

/** Quantidade com unidade: "98 sacos", "1 saco", "1.400 kg". */
export const quantia = (valor: number, unidade: string | null) =>
  [numero(valor, 3), Math.abs(valor) === 1 ? unidade : (PLURAIS[unidade ?? ""] ?? unidade)].filter(Boolean).join(" ")

export const plural = (n: number, um: string, varios: string) => `${numero(n, 0)} ${n === 1 ? um : varios}`
