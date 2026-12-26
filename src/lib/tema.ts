import { useSyncExternalStore } from "react"
import { flushSync } from "react-dom"

const CHAVE = "milhogestor-tema"
const raiz = document.documentElement
const ouvintes = new Set<() => void>()
const guardado = () => localStorage.getItem(CHAVE) === "escuro"
let escuro = guardado()

function aplicar() {
  raiz.classList.toggle("dark", escuro)
  document.querySelector('meta[name="theme-color"]')?.setAttribute("content", escuro ? "#0b130e" : "#075b25")
  window.MilhoGestor?.tema(escuro)
  ouvintes.forEach((f) => f())
}

// Antes da primeira tela, para o app não abrir claro e escurecer depois.
aplicar()
window.addEventListener("storage", (e) => {
  if (e.key !== CHAVE) return
  escuro = guardado()
  aplicar()
})

export const useTemaEscuro = () =>
  useSyncExternalStore(
    (f) => {
      ouvintes.add(f)
      return () => void ouvintes.delete(f)
    },
    () => escuro
  )

/** O tema novo se abre em círculo a partir do botão, menos para quem pede menos movimento no aparelho. */
export function trocarTema(botao: HTMLElement) {
  const trocar = () => {
    escuro = !escuro
    flushSync(aplicar)
    localStorage.setItem(CHAVE, escuro ? "escuro" : "claro")
  }
  if (!document.startViewTransition || matchMedia("(prefers-reduced-motion: reduce)").matches) return trocar()
  const { x, y, width, height } = botao.getBoundingClientRect()
  raiz.style.setProperty("--tema-x", `${x + width / 2}px`)
  raiz.style.setProperty("--tema-y", `${y + height / 2}px`)
  document.startViewTransition(trocar)
}
