import { lerCampos } from "@/dominio/formulario"
import type { Campo } from "@/dominio/formulario"

export type Simulacao = { gastos: string; sacas: string; preco: string }
const CHAVE = "milhogestor-simulacao"
const DURACAO = 30 * 60_000

const campos: Campo[] = [
  { nome: "gastos", rotulo: "Gastos", tipo: "numero", obrigatorio: true },
  { nome: "sacas", rotulo: "Sacas previstas", tipo: "numero", obrigatorio: true, positivo: true },
  { nome: "preco", rotulo: "Preço da saca", tipo: "numero", obrigatorio: true, positivo: true, maximo: 100_000 },
]

export function validarSimulacao(valores: Simulacao) {
  const { lido, erros } = lerCampos(campos, valores)
  const campo = campos.find((c) => erros[c.nome])
  const mensagem = campo && (campo.nome === "gastos" && !valores.gastos.trim()
    ? "Informe os gastos em reais, a partir de zero."
    : `${campo.rotulo}. ${erros[campo.nome]}`)
  return { mensagem, erros, gastos: Number(lido.gastos), sacas: Number(lido.sacas), preco: Number(lido.preco) }
}

// Só a ação de continuar o cadastro guarda os valores. Nada financeiro vai na URL ou para o servidor.
export function guardarSimulacao(valores: Simulacao | null) {
  try {
    if (valores) sessionStorage.setItem(CHAVE, JSON.stringify({ valores, ate: Date.now() + DURACAO }))
    else sessionStorage.removeItem(CHAVE)
    return true
  } catch {
    return false
  }
}

export function lerSimulacao(): Simulacao | null {
  try {
    const texto = sessionStorage.getItem(CHAVE)
    if (!texto) return null
    const { valores, ate } = JSON.parse(texto)
    if (ate > Date.now() && !validarSimulacao(valores).mensagem) return valores
  } catch {
    return null
  }
  return null
}
