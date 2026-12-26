import { useSyncExternalStore } from "react"
import type { ComponentProps } from "react"
import { toast } from "@/components/ui/toast"

const ouvir = (f: () => void) => {
  window.addEventListener("popstate", f)
  return () => window.removeEventListener("popstate", f)
}

export const useEndereco = () => useSyncExternalStore(ouvir, () => location.pathname + location.search)

export function navegar(para: string, substituir = false) {
  if (substituir) history.replaceState(history.state, "", para)
  else {
    // Um aviso da tela anterior cobriria o botão de salvar desta.
    // Ao voltar de uma gravação, preserve a confirmação até quem fez a alteração poder lê-la.
    toast.close()
    history.pushState({ interno: true }, "", para)
  }
  window.dispatchEvent(new PopStateEvent("popstate"))
  window.scrollTo(0, 0)
}

/** Volta para a tela anterior do app; se a pessoa entrou direto nesta, vai para a tela informada. */
export const voltar = (padrao: string) => (history.state?.interno ? history.back() : navegar(padrao, true))

export function Link({ para, onClick, ...props }: ComponentProps<"a"> & { para: string }) {
  return (
    <a
      href={para}
      onClick={(e) => {
        onClick?.(e)
        if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return
        e.preventDefault()
        navegar(para)
      }}
      {...props}
    />
  )
}
