import { somarDias } from "./formato.ts"
import type { TipoDiario } from "./tipos.ts"

// Contas do dia a dia da lavoura, que não dependem dos registros guardados.

/** Quanto cada defeito pode ter sem desconto, em porcento. Cada comprador tem a sua tabela: a pessoa muda na tela. */
export const ROMANEIO_PADRAO = { umidadeAceita: 14, impurezaAceita: 1, ardidosAceitos: 6 }

export type Romaneio = { bruto: number; umidade: number; impureza: number; ardidos: number } & typeof ROMANEIO_PADRAO

/**
 * Peso líquido da carga. Impureza e umidade saem pela perda de peso até chegar no aceito. Os ardidos descontam
 * o que passou do aceito. Um desconto incide sobre o que sobrou do anterior.
 */
export function descontarRomaneio(r: Romaneio) {
  const quebra = (tem: number, aceito: number) => (tem > aceito ? (tem - aceito) / (100 - aceito) : 0)
  const semImpureza = r.bruto * (1 - quebra(r.impureza, r.impurezaAceita))
  const seco = semImpureza * (1 - quebra(r.umidade, r.umidadeAceita))
  const liquido = seco * (1 - Math.max(0, r.ardidos - r.ardidosAceitos) / 100)
  return {
    porImpureza: r.bruto - semImpureza,
    porUmidade: semImpureza - seco,
    porArdidos: seco - liquido,
    liquido: Math.round(liquido * 100) / 100,
  }
}

/** Não se dividem pela área: a chuva cai igual em todos, e a mesma equipe trabalha em cada um. */
const IGUAL_EM_TODOS = ["mm", "pessoas"]

/**
 * Quanto vai para cada talhão. Por hectare, multiplica pela área; no total, divide conforme a área.
 * O arredondamento, no milésimo guardado no banco, sobra para o último: a soma é sempre o que a pessoa digitou.
 */
export function repartir(quantidade: number | null, unidade: string | null, porHectare: boolean, areas: number[]): (number | null)[] {
  if (quantidade == null || (unidade && IGUAL_EM_TODOS.includes(unidade))) return areas.map(() => quantidade)
  const milesimo = (n: number) => Math.round(n * 1000) / 1000
  if (porHectare) return areas.map((a) => milesimo(quantidade * a))
  const area = areas.reduce((s, a) => s + a, 0)
  let resta = quantidade
  return areas.map((a, i) => {
    const parte = i === areas.length - 1 ? milesimo(resta) : milesimo((quantidade * a) / area)
    resta -= parte
    return parte
  })
}

type Tarefa = { id: string; dias: number; tipo: TipoDiario; descricao: string }

/** Datas médias de um ciclo normal. Calor, frio e cultivar mudam o ritmo, então são só um lembrete que a pessoa ajusta. */
export const CALENDARIO: Tarefa[] = [
  { id: "emergencia", dias: 7, tipo: "tratos", descricao: "Conferir a emergência e contar as plantas (VE)" },
  { id: "vistoria1", dias: 14, tipo: "pragas_doencas", descricao: "Vistoriar lagarta e percevejo (V2 a V4)" },
  { id: "cobertura", dias: 22, tipo: "adubacao", descricao: "Adubação de cobertura com nitrogênio (V4 a V6)" },
  { id: "vistoria2", dias: 30, tipo: "pragas_doencas", descricao: "Vistoriar lagarta e plantas daninhas (até V8)" },
  { id: "fungicida", dias: 50, tipo: "defensivo", descricao: "Avaliar fungicida antes do pendão (VT)" },
]

export const calendarioDoPlantio = (dataPlantio: string) => CALENDARIO.map((t) => ({ ...t, data: somarDias(dataPlantio, t.dias) }))

export type Tempo = { vento: number; umidade: number; temperatura: number; chuva: number; chanceDeChuva: number }
export type Condicao = { nivel: "boa" | "atencao" | "ruim"; motivos: string[] }

/** Vento em km/h, umidade e chance de chuva em %, temperatura em °C, chuva em mm. */
export function condicaoDePulverizacao(t: Tempo): Condicao {
  const ruim: string[] = []
  const atencao: string[] = []
  if (t.vento > 15) ruim.push("vento forte")
  else if (t.vento > 10) atencao.push("vento perto do limite")
  else if (t.vento < 3) atencao.push("ar parado, com risco de deriva")
  if (t.umidade < 50) ruim.push("ar seco")
  else if (t.umidade < 60) atencao.push("umidade baixa")
  if (t.temperatura > 32) ruim.push("calor forte")
  else if (t.temperatura > 30) atencao.push("calor")
  if (t.chuva > 0.2 || t.chanceDeChuva >= 60) ruim.push("chuva próxima")
  else if (t.chanceDeChuva >= 30) atencao.push("pode chover")
  return ruim.length ? { nivel: "ruim", motivos: [...ruim, ...atencao] } : { nivel: atencao.length ? "atencao" : "boa", motivos: atencao }
}
