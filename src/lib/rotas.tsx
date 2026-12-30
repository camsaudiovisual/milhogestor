import { useState, useSyncExternalStore } from "react"
import type { ComponentProps } from "react"
import { toast } from "@/components/ui/toast"
import { ANDROID } from "@/lib/android"

// O site de demonstração fica em uma subpasta. As telas usam rotas como "/diario", sem saber disso.
const RAIZ = import.meta.env.BASE_URL.slice(0, -1)
export const INICIO_APP = ANDROID ? "/" : "/painel"
export const enderecoDe = (rota: string) => RAIZ + rota

// A demonstração ocupa um documento separado, sem inicializar a conta do navegador.
export const rotaDeConsulta = (rota: string) =>
  /^\/(painel|fazendas|safras|plantios|diario|lavoura|chuva|tempo|colheitas|financeiro|vendas|insumos|relatorios|alertas|mais|novidades|talhoes\/[\da-f-]{36})$/.test(rota.split("?")[0])
export const DEMO = !ANDROID && rotaDeConsulta(location.pathname.slice(RAIZ.length)) && new URLSearchParams(location.search).get("demo") === "1"
const destino = (rota: string) => enderecoDe(DEMO && rotaDeConsulta(rota) ? rota + (rota.includes("?") ? "&" : "?") + "demo=1" : rota)

const ouvir = (f: () => void) => {
  window.addEventListener("popstate", f)
  return () => window.removeEventListener("popstate", f)
}

export const useEndereco = () => useSyncExternalStore(ouvir, () => location.pathname.slice(RAIZ.length) + location.search)

/** Voltar da edição recupera os filtros desta visita. Abrir pelo menu começa uma visita nova. */
export function useFiltroDaTela<T extends string | number | boolean>(chave: string, inicial: T) {
  const [valor, setValor] = useState<T>(() => history.state?.filtros?.[chave] ?? inicial)
  function mudar(novo: T) {
    const filtros = { ...history.state?.filtros, [chave]: novo }
    history.replaceState({ ...history.state, filtros }, "")
    setValor(novo)
  }
  return [valor, mudar] as const
}

export function navegar(para: string, substituir = false) {
  if (DEMO && !rotaDeConsulta(para)) {
    if (["/", "/entrar", "/criar-conta"].includes(para)) location.assign(enderecoDe(para))
    else toast.add({ type: "warning", title: "A fazenda de exemplo é apenas para consulta." })
    return
  }
  if (substituir) history.replaceState(history.state, "", destino(para))
  else {
    // Um aviso da tela anterior cobriria o botão de salvar desta.
    // Ao voltar de uma gravação, preserve a confirmação até quem fez a alteração poder lê-la.
    toast.close()
    history.pushState({ interno: true }, "", destino(para))
  }
  window.dispatchEvent(new PopStateEvent("popstate"))
  window.scrollTo(0, 0)
}

/** Volta para a tela anterior do app; se a pessoa entrou direto nesta, vai para a tela informada. */
export const voltar = (padrao: string) => (history.state?.interno ? history.back() : navegar(padrao, true))

export function Link({ para, onClick, ...props }: ComponentProps<"a"> & { para: string }) {
  if (DEMO && !rotaDeConsulta(para) && para !== "/") {
    return <span className={props.className} aria-disabled="true">{props.children}</span>
  }
  // Alguns WebViews com WebKit pulam links sem tabIndex na navegação por teclado.
  return (
    <a
      href={destino(para)}
      tabIndex={0}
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
