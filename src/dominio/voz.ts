import { hoje, lerNumero, somarDias } from "./formato.ts"
import type { CategoriaDespesa, Dados, TipoDiario } from "./tipos.ts"

const limpar = (t: string) => t.toLowerCase().normalize("NFD").replace(/\p{M}/gu, "").replace(/\s+/g, " ").trim()

const TIPOS: [TipoDiario, RegExp][] = [
  ["chuva", /\b(choveu|chuva|chovendo)\b/],
  ["irrigacao", /\b(irrig\w*|pivo)\b/],
  ["defensivo", /\b(herbicida|fungicida|inseticida|defensivos?|pulveriz\w*|veneno|glifosato|atrazina)\b/],
  ["adubacao", /\b(adub\w*|ureia|npk|cobertura|fertiliz\w*|calcario)\b/],
  ["pragas_doencas", /\b(lagartas?|percevejos?|cigarrinhas?|pragas?|doencas?|ferrugem|vistori\w*)\b/],
  ["preparo_solo", /\b(gradagem|gradeei|arei|aracao|subsol\w*|preparo do solo)\b/],
  ["tratos", /\b(capin\w*|rocad\w*|rocei)\b/],
  ["maquinas", /\b(trator|colheitadeira|maquinas?|manutencao)\b/],
  ["mao_de_obra", /\b(diaristas?|mao de obra|funcionarios?)\b/],
]
const CATEGORIAS: [CategoriaDespesa, RegExp][] = [
  ["analise_solo", /\banalise (de|do) solo\b/],
  ["combustiveis", /\b(diesel|gasolina|combustive(l|is)|etanol|oleo)\b/],
  ["sementes", /\bsementes?\b/],
  ["defensivos", /\b(herbicida|fungicida|inseticida|defensivos?|veneno|glifosato|atrazina)\b/],
  ["adubacao", /\b(adub\w*|ureia|npk|fertiliz\w*|calcario)\b/],
  ["colheita", /\bcolheita\b/],
  ["fretes", /\b(fretes?|transporte|caminhao)\b/],
  ["preparo_solo", /\b(gradagem|aracao|preparo do solo)\b/],
  ["maquinas", /\b(trator|pecas?|oficina|manutencao|pneus?|maquinas?)\b/],
  ["mao_de_obra", /\b(diaristas?|diarias?|mao de obra|funcionarios?|salarios?)\b/],
  ["terceirizados", /\b(terceirizad\w*|agronomo|consultoria)\b/],
]

export type Fala = { rota: "/diario/novo" | "/despesas/nova"; valores: Record<string, string> }

/** Número falado: "1.800", "25,5" ou "2 mil". O reconhecimento do aparelho já escreve os números com algarismos. */
function lerQuantia(trecho: string | undefined, mil: string | undefined) {
  const n = trecho ? lerNumero(trecho) : null
  return n == null || Number.isNaN(n) || n <= 0 ? null : String(mil ? n * 1000 : n).replace(".", ",")
}

/** Transforma uma frase em campos de um formulário novo. Nada é salvo: a pessoa confere e confirma. null = não entendeu. */
export function interpretarFala(frase: string, d: Pick<Dados, "talhoes" | "fazendas" | "insumos">, base = hoje()): Fala | null {
  const t = limpar(frase)
  if (!t) return null
  const contem = (nome: string) => new RegExp(`(^|\\W)${limpar(nome).replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(\\W|$)`).test(t)
  // O nome mais longo ganha: "Baixada Velha" antes de "Baixada". Dois talhões com o mesmo nome ficam para a pessoa escolher.
  const achar = <T extends { nome: string }>(lista: T[]) => {
    const achados = lista.filter((x) => contem(x.nome)).sort((a, b) => b.nome.length - a.nome.length)
    return achados[0] && achados.filter((x) => limpar(x.nome) === limpar(achados[0].nome)).length === 1 ? achados[0] : undefined
  }
  const talhao = achar(d.talhoes)
  const data = /\banteontem\b/.test(t) ? somarDias(base, -2) : /\bontem\b/.test(t) ? somarDias(base, -1) : /\bamanha\b/.test(t) ? somarDias(base, 1) : base
  const descricao = (frase.trim()[0].toUpperCase() + frase.trim().slice(1)).slice(0, 200)
  const comuns = { data, descricao, ...(talhao && { talhao_id: talhao.id }) }

  const [, moeda, mil1, reais, mil2] = /r\$ ?([\d.,]*\d)( mil\b)?|([\d.,]*\d)( mil)?(?: de)? (?:reais|real|conto)/.exec(t) ?? []
  const valor = lerQuantia(moeda ?? reais, mil1 ?? mil2)
  if (valor || /\b(despesa|gastei|gasto|paguei|comprei|compra de)\b/.test(t)) {
    const categoria = CATEGORIAS.find(([, r]) => r.test(t))?.[0] ?? "outras"
    const fazenda = talhao ? d.fazendas.find((f) => f.id === talhao.fazenda_id) : achar(d.fazendas)
    return { rota: "/despesas/nova", valores: { ...comuns, categoria, ...(valor && { valor }), ...(fazenda && { fazenda_id: fazenda.id }) } }
  }

  const tipo = TIPOS.find(([, r]) => r.test(t))?.[0]
  if (!tipo) return null
  const situacao = data > base || /\b(vou|preciso|planej\w*|lembrar)\b/.test(t) ? "planejada" : "feita"
  if (tipo === "chuva") {
    const [, mm] = /([\d.,]*\d) ?(?:mm|milimetros?)/.exec(t) ?? []
    const quantidade = lerQuantia(mm, undefined)
    return { rota: "/diario/novo", valores: { ...comuns, descricao: "Chuva", tipo, situacao: "feita", ...(quantidade && { quantidade }) } }
  }
  const insumo = achar(d.insumos)
  const [, usado, mil] = /([\d.,]*\d)( mil)? ?(?:kg|quilos?|litros?|l|t|toneladas?|sacos?|doses?)\b/.exec(t) ?? []
  const quantidade = insumo && lerQuantia(usado, mil)
  return { rota: "/diario/novo", valores: { ...comuns, tipo, situacao, ...(insumo && { insumo_id: insumo.id }), ...(quantidade && { quantidade }) } }
}
