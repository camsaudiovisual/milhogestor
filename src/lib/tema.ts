import { useSyncExternalStore } from "react"
import { flushSync } from "react-dom"

export type Tema = "claro" | "escuro" | "sol"
const COR_DO_NAVEGADOR: Record<Tema, string> = { claro: "#075b25", escuro: "#0b130e", sol: "#00301a" }

const CHAVE = "milhogestor-tema"
const raiz = document.documentElement
const ouvintes = new Set<() => void>()
function guardado(): Tema {
  const t = localStorage.getItem(CHAVE)
  return t === "escuro" || t === "sol" ? t : "claro"
}
let tema = guardado()

function aplicar() {
  raiz.classList.toggle("dark", tema === "escuro")
  raiz.classList.toggle("sol", tema === "sol")
  document.querySelector('meta[name="theme-color"]')?.setAttribute("content", COR_DO_NAVEGADOR[tema])
  window.MilhoGestor?.tema(tema === "escuro")
  ouvintes.forEach((f) => f())
}

// Antes da primeira tela, para o app não abrir claro e escurecer depois.
aplicar()
window.addEventListener("storage", (e) => {
  if (e.key !== CHAVE) return
  tema = guardado()
  aplicar()
})

export const useTema = () =>
  useSyncExternalStore(
    (f) => {
      ouvintes.add(f)
      return () => void ouvintes.delete(f)
    },
    () => tema
  )

/** O tema novo se abre em círculo a partir do botão, menos para quem pede menos movimento no aparelho. */
export function trocarTema(novo: Tema, botao: Element) {
  const trocar = () => {
    tema = novo
    flushSync(aplicar)
    localStorage.setItem(CHAVE, tema)
  }
  if (!document.startViewTransition || matchMedia("(prefers-reduced-motion: reduce)").matches) return trocar()
  const { x, y, width, height } = botao.getBoundingClientRect()
  raiz.style.setProperty("--tema-x", `${x + width / 2}px`)
  raiz.style.setProperty("--tema-y", `${y + height / 2}px`)
  document.startViewTransition(trocar)
}
