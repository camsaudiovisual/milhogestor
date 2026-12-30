import { useEffect, useSyncExternalStore } from "react"
import { COMERCIAL } from "@/lib/distribuicao"
import { cotacaoValida, lerQuadro, precoDoEstado } from "@/dominio/cotacao"
import type { Cotacao, PrecosPorEstado } from "@/dominio/cotacao"
import { hoje } from "@/dominio/formato"

const UMA_HORA = 3_600_000

/** Um preço público, com a última resposta guardada no aparelho para valer sem internet. */
function fonte<T>(endereco: string, chave: string, ler: (texto: string) => T | null) {
  let guardado: T | null = null
  try {
    guardado = JSON.parse(localStorage.getItem(chave) ?? "null")
  } catch {
    localStorage.removeItem(chave)
  }
  let ultima = 0
  let buscando = false
  const ouvintes = new Set<() => void>()
  const assinar = (f: () => void) => {
    ouvintes.add(f)
    return () => void ouvintes.delete(f)
  }
  async function buscar() {
    if (buscando || !navigator.onLine || Date.now() - ultima < UMA_HORA) return
    buscando = true
    try {
      const resposta = await fetch(endereco, { credentials: "omit", referrerPolicy: "no-referrer", signal: AbortSignal.timeout(15_000) })
      const novo = resposta.ok ? ler(await resposta.text()) : null
      if (!novo) return
      guardado = novo
      ultima = Date.now()
      localStorage.setItem(chave, JSON.stringify(novo))
      ouvintes.forEach((f) => f())
    } catch (erro) {
      // O preço é uma ajuda. Sem ele, a pessoa digita.
      console.warn("Preço do milho não encontrado.", erro)
    } finally {
      buscando = false
    }
  }
  return { buscar, useGuardado: () => useSyncExternalStore(assinar, () => guardado) }
}

// O MainActivity.java e o vite.config.ts liberam estes dois endereços.
// Quadro que o CEPEA oferece para mostrar as cotações em outros sites. O 77 é o milho em Campinas (SP).
const cepea = fonte<Cotacao>("https://www.cepea.org.br/br/widgetproduto.js.php?id_indicador%5B%5D=77", "milhogestor-cotacao", (texto) => {
  const nova = lerQuadro(texto)
  return cotacaoValida(nova, hoje()) ? nova : null
})
// Resumo do arquivo da Conab, feito todo dia por .github/workflows/precos.yml.
const conab = fonte<PrecosPorEstado>("https://raw.githubusercontent.com/camsaudiovisual/milhogestor/precos/milho-por-estado.json", "milhogestor-conab", JSON.parse)

export function buscarCotacoes() {
  if (COMERCIAL) return
  void cepea.buscar()
  void conab.buscar()
}

/** Preços recentes do milho: o do CEPEA e, dos estados pedidos, os que a Conab publicou. */
export function useCotacoes(estados: string[]) {
  useEffect(buscarCotacoes, [])
  const campinas = cepea.useGuardado()
  const precos = conab.useGuardado()
  if (COMERCIAL) return { cepea: null, conab: [] }
  return {
    cepea: cotacaoValida(campinas, hoje()) ? campinas : null,
    conab: estados.map((uf) => precoDoEstado(precos, uf, hoje())).filter((p) => p !== null),
  }
}
