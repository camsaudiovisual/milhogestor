import { lerNumero, numero } from "./formato.ts"

/** Tudo o que está nos campos da tela é texto. A conversão acontece só ao salvar. */
export type Valores = Record<string, string>
export type Lido = Record<string, string | number | boolean | null | string[]>
export type Opcao = { valor: string; rotulo: string; grupo?: string; /** Segunda linha do botão. */ detalhe?: string }

export type Campo = {
  nome: string
  rotulo: string
  tipo: "texto" | "longo" | "numero" | "inteiro" | "data" | "escolha" | "botoes" | "marcar" | "varios"
  obrigatorio?: boolean
  opcoes?: Opcao[]
  /** Aparece dentro do campo: ha, kg, R$. */
  unidade?: string
  /** Casas depois da vírgula que o banco guarda. Sem valor, 2. */
  casas?: number
  /** Faixa em que o número costuma ficar. Fora dela, só avisa. */
  comum?: [minimo: number, maximo: number]
  ajuda?: string
  /** Botões abaixo do campo que o preenchem com um valor já conhecido. */
  prontos?: { rotulo: string; valor: string }[]
  /** Ajuda a preencher, mas não é uma coluna do banco. */
  soNaTela?: boolean
  /** Fora da tela, e gravado em branco. */
  oculto?: boolean
  /** O número precisa ser maior que zero. */
  positivo?: boolean
  maximo?: number
  /** Texto da opção em branco de uma escolha. */
  vazio?: string
  sugestoes?: string[]
  /** Título de grupo mostrado antes deste campo. */
  secao?: string
  /** Meia largura quando a tela permite. */
  meia?: boolean
}

const MAXIMO = 99_999_999

const erroDoNumero = (c: Campo, n: number) => {
  const maximo = c.maximo ?? MAXIMO
  const casas = c.casas ?? 2
  if (Number.isNaN(n)) return "Digite só o número, como 1.250,50."
  if (c.tipo === "inteiro" && !Number.isInteger(n)) return "Digite um número inteiro, sem vírgula."
  if (c.positivo && n <= 0) return "O valor precisa ser maior que zero."
  if (n < 0) return "O valor não pode ser negativo."
  if (n > maximo) return `Confira o valor. O máximo é ${numero(maximo)}.`
  if (Number(n.toFixed(casas)) !== n) return casas === 1 ? "Use só uma casa depois da vírgula." : `Use no máximo ${casas} casas depois da vírgula.`
}

/** Aviso que não impede salvar: o número é possível, mas costuma ser erro de digitação. */
export function avisoDoCampo(c: Campo, texto: string) {
  const n = c.comum && !c.oculto ? lerNumero(texto) : null
  if (n == null || erroDoNumero(c, n)) return
  const [minimo, maximo] = c.comum!
  if (n >= minimo && n <= maximo) return
  return `Costuma ficar ${minimo ? `entre ${numero(minimo)} e` : "até"} ${numero(maximo)}. Confira se é isso mesmo.`
}

/** Converte e confere os campos. Só há registro para gravar quando "erros" vem vazio. */
export function lerCampos(campos: Campo[], valores: Valores) {
  const lido: Lido = {}
  const erros: Record<string, string> = {}
  for (const c of campos) {
    const texto = (valores[c.nome] ?? "").trim()
    if (c.tipo === "marcar") {
      lido[c.nome] = !c.oculto && texto === "sim"
      continue
    }
    lido[c.nome] = c.oculto ? null : texto || null
    if (c.oculto) continue
    if (!texto) {
      if (c.obrigatorio) erros[c.nome] = c.tipo === "escolha" || c.tipo === "botoes" ? "Escolha uma opção." : "Preencha este campo."
      continue
    }
    if (c.tipo === "numero" || c.tipo === "inteiro") {
      const n = lerNumero(texto) ?? NaN
      const erro = erroDoNumero(c, n)
      if (erro) erros[c.nome] = erro
      lido[c.nome] = n
    } else if (c.tipo === "data") {
      if (!/^20\d\d-\d\d-\d\d$/.test(texto)) erros[c.nome] = "Confira a data."
    } else if ((c.tipo === "escolha" || c.tipo === "botoes") && !c.opcoes?.some((o) => o.valor === texto)) {
      erros[c.nome] = "Escolha uma opção."
    }
  }
  return { lido, erros }
}

/** Os campos do tipo "varios" guardam os valores marcados separados por vírgula. */
export const lerVarios = (texto: unknown) => (texto ? String(texto).split(",") : [])

/** Opções de uma lista fixa (valor do banco -> nome na tela). */
export const opcoesDe = (lista: Record<string, string>): Opcao[] =>
  Object.entries(lista).map(([valor, rotulo]) => ({ valor, rotulo }))
