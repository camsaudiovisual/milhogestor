import { useSyncExternalStore } from "react"

// O Chrome avisa uma vez, logo ao abrir, que o app pode ser instalado. Guardamos o aviso para o botão.
type Convite = Event & { prompt: () => Promise<void> }
let convite: Convite | null = null
const ouvintes = new Set<() => void>()
const mudar = (novo: Convite | null) => {
  convite = novo
  ouvintes.forEach((f) => f())
}

window.addEventListener("beforeinstallprompt", (e) => {
  e.preventDefault()
  mudar(e as Convite)
})
window.addEventListener("appinstalled", () => mudar(null))

async function instalar() {
  await convite?.prompt()
  mudar(null)
}

/** Função que abre a instalação, ou null quando o navegador não oferece ou o app já está instalado. */
export const useInstalacao = () =>
  useSyncExternalStore(
    (f) => {
      ouvintes.add(f)
      return () => void ouvintes.delete(f)
    },
    () => (convite ? instalar : null)
  )
