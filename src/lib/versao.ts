import { useEffect } from "react"
import { enderecoDe } from "./rotas"

/** Logo depois de abrir, trocar de versão não interrompe ninguém. */
const ABERTURA = 10_000

let livre = false
let conferir = () => {}

/** Avisa se o app pode reiniciar sem a pessoa perder o que está fazendo. Sem aviso, não pode. */
export function useTelaLivre(valor: boolean) {
  useEffect(() => {
    const avisar = (v: boolean) => {
      livre = v
      window.MilhoGestor?.ocupado(!v)
      conferir()
    }
    avisar(valor)
    return () => avisar(false)
  }, [valor])
}

/** Liga o funcionamento sem internet e troca a versão sozinho, ao abrir ou quando a pessoa sai do app. */
export async function iniciarServico() {
  if (!import.meta.env.PROD || !("serviceWorker" in navigator)) return
  // Na primeira instalação, a página já é a versão certa e não recarrega.
  let controlada = Boolean(navigator.serviceWorker.controller)
  let recarregar = false
  const registro = await navigator.serviceWorker.register(enderecoDe("/sw.js"))
  if (!registro) return
  conferir = () => {
    if (!livre) return
    if (recarregar) return location.reload()
    // Sem versão ativa é a primeira instalação. O controlador não serve de sinal: o Safari já informa um nessa hora.
    if (registro.waiting && registro.active && (performance.now() < ABERTURA || document.visibilityState === "hidden")) registro.waiting.postMessage("atualizar")
  }
  // A atualização pode ter iniciado antes de register() devolver o registro.
  const observar = () => registro.installing?.addEventListener("statechange", conferir)
  registro.addEventListener("updatefound", observar)
  observar()
  navigator.serviceWorker.addEventListener("controllerchange", () => {
    recarregar = controlada
    controlada = true
    conferir()
  })
  conferir()
  // O app instalado fica dias aberto; sem isto, ele não procura versão nova.
  document.addEventListener("visibilitychange", () => {
    conferir()
    if (document.visibilityState === "visible") registro.update().catch(() => {})
  })
}
