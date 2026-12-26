import { useCallback, useState, useSyncExternalStore } from "react"

// A mesma regra de largura e tamanho de letra que exibe o menu decide se cabem tabelas e colunas.
const menuLateral = () => document.querySelector<HTMLElement>(".menu-lateral")
function observarMenu(atualizar: () => void) {
  const menu = menuLateral()
  const observador = new ResizeObserver(atualizar)
  if (menu) observador.observe(menu)
  return () => observador.disconnect()
}
export const useTelaLarga = () => useSyncExternalStore(observarMenu, () => Boolean(menuLateral()?.offsetWidth))

/** Largura do elemento em pixels, atualizada quando a tela gira ou muda de tamanho. */
export function useLargura() {
  const [largura, setLargura] = useState(0)
  const ref = useCallback((el: HTMLElement | null) => {
    if (!el) return
    const observador = new ResizeObserver(([e]) => setLargura(e.contentRect.width))
    observador.observe(el)
    return () => observador.disconnect()
  }, [])
  return [ref, largura] as const
}
