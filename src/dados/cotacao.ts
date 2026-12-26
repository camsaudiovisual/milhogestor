import { useEffect, useSyncExternalStore } from "react"
import { cotacaoValida, lerQuadro } from "@/dominio/cotacao"
import type { Cotacao } from "@/dominio/cotacao"
import { hoje } from "@/dominio/formato"

// Quadro que o CEPEA oferece para mostrar as cotações em outros sites. O 77 é o milho em Campinas (SP).
// O MainActivity.java e o vite.config.ts liberam este endereço.
const QUADRO = "https://www.cepea.org.br/br/widgetproduto.js.php?id_indicador%5B%5D=77"
const CHAVE = "milhogestor-cotacao"
const UMA_HORA = 3_600_000

let cotacao: Cotacao | null = null
try {
  cotacao = JSON.parse(localStorage.getItem(CHAVE) ?? "null")
} catch {
  localStorage.removeItem(CHAVE)
}
let ultima = 0
let buscando = false
const ouvintes = new Set<() => void>()

/** Busca o preço do dia. Sem internet, vale o último guardado no aparelho. */
export async function buscarCotacao() {
  if (buscando || !navigator.onLine || Date.now() - ultima < UMA_HORA) return
  buscando = true
  try {
    const resposta = await fetch(QUADRO, { credentials: "omit", referrerPolicy: "no-referrer", signal: AbortSignal.timeout(15_000) })
    const nova = resposta.ok ? lerQuadro(await resposta.text()) : null
    if (!cotacaoValida(nova, hoje())) return
    cotacao = nova
    ultima = Date.now()
    localStorage.setItem(CHAVE, JSON.stringify(nova))
    ouvintes.forEach((f) => f())
  } catch (erro) {
    // O preço é uma ajuda. Sem ele, a pessoa digita.
    console.warn("Preço do milho não encontrado.", erro)
  } finally {
    buscando = false
  }
}

const assinar = (f: () => void) => {
  ouvintes.add(f)
  return () => void ouvintes.delete(f)
}

/** Último preço do milho no CEPEA, ou null se não houver um recente. */
export function useCotacao() {
  useEffect(() => void buscarCotacao(), [])
  const atual = useSyncExternalStore(assinar, () => cotacao)
  return cotacaoValida(atual, hoje()) ? atual : null
}
