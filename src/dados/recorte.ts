import { useMemo, useSyncExternalStore } from "react"
import { DEMO } from "@/lib/rotas"
import { ordemDaSafra } from "@/dominio/calculos"
import { useDados } from "./armazem"

// Safra e fazenda escolhidas no topo da tela. Valem para o app todo e ficam lembradas no aparelho.
type Escolha = { safraId?: string; fazendaId?: string }

const CHAVE = "milhogestor-recorte"
let escolha: Escolha = {}
try {
  const salvo = !DEMO && JSON.parse(localStorage.getItem(CHAVE) ?? "{}")
  if (typeof salvo?.safraId === "string") escolha.safraId = salvo.safraId
  if (typeof salvo?.fazendaId === "string") escolha.fazendaId = salvo.fazendaId
} catch {
  localStorage.removeItem(CHAVE)
}
const ouvintes = new Set<() => void>()

export function escolher(parcial: Escolha) {
  escolha = { ...escolha, ...parcial }
  if (!DEMO) localStorage.setItem(CHAVE, JSON.stringify(escolha))
  ouvintes.forEach((f) => f())
}

export function useRecorte() {
  const { safras, fazendas } = useDados()
  const atual = useSyncExternalStore(
    (f) => {
      ouvintes.add(f)
      return () => void ouvintes.delete(f)
    },
    () => escolha
  )
  return useMemo(() => {
    const ordenadas = [...safras].sort((a, b) => ordemDaSafra(b).localeCompare(ordemDaSafra(a)))
    const safra = ordenadas.find((s) => s.id === atual.safraId) ?? ordenadas[0] ?? null
    const fazenda = fazendas.find((f) => f.id === atual.fazendaId) ?? (fazendas.length === 1 ? fazendas[0] : null)
    return { safra, fazenda, safras: ordenadas, recorte: { safraId: safra?.id ?? null, fazendaId: fazenda?.id ?? null } }
  }, [safras, fazendas, atual])
}
