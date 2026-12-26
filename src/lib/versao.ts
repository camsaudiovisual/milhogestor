import { toast } from "@/components/ui/toast"
import { enderecoDe } from "./rotas"

/** Liga o funcionamento sem internet e avisa quando existe versão nova do app. */
export async function iniciarServico() {
  if (!import.meta.env.PROD || !("serviceWorker" in navigator)) return
  // Na primeira instalação, a página já é a versão certa e não recarrega.
  let recarregar = Boolean(navigator.serviceWorker.controller)
  const registro = await navigator.serviceWorker.register(enderecoDe("/sw.js"))
  const avisar = () => {
    // Sem versão ativa é a primeira instalação. O controlador não serve de sinal: o Safari já informa um nessa hora.
    if (!registro.waiting || !registro.active) return
    toast.add({
      title: "Tem versão nova do app",
      timeout: 0,
      actionProps: {
        children: "Atualizar",
        onClick: () => {
          recarregar = true
          registro.waiting?.postMessage("atualizar")
        },
      },
    })
  }
  avisar()
  registro.addEventListener("updatefound", () => registro.installing?.addEventListener("statechange", avisar))
  navigator.serviceWorker.addEventListener("controllerchange", () => recarregar && location.reload())
  // O app instalado fica dias aberto; sem isto, ele não procura versão nova.
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible") registro.update().catch(() => {})
  })
}
