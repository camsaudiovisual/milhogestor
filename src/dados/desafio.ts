// O cliente de autenticação só recebe tokens depois de confirmar o segundo fator.
type Desafio = {
  cancelar: () => void
  confirmar: (codigo: string) => Promise<string>
}
let atual: Desafio | null = null
const ouvintes = new Set<() => void>()
export const desafioAtual = () => atual
export function observarDesafio(ouvinte: () => void) {
  ouvintes.add(ouvinte)
  return () => { ouvintes.delete(ouvinte) }
}

export const enviarComDesafio: typeof fetch = async (entrada, opcoes) => {
  const resposta = await fetch(entrada, opcoes)
  if (resposta.status !== 401) return resposta
  const url = new URL(resposta.url)
  if (url.pathname !== "/auth/v1/token" || !["pkce", "password"].includes(url.searchParams.get("grant_type") ?? "")) return resposta
  const { ticket, error } = await resposta.clone().json().catch(() => ({}))
  if (error !== "mfa_required" || !ticket) return resposta
  url.searchParams.set("grant_type", "mfa")
  if (atual) return resposta
  return new Promise<Response>((resolver) => {
    function concluir(r: Response) {
      if (atual !== pedido) return
      clearTimeout(prazo)
      atual = null
      ouvintes.forEach((avisar) => avisar())
      resolver(r)
    }
    let enviando = false
    const pedido = {
      cancelar: () => { if (!enviando) concluir(resposta) },
      async confirmar(codigo: string) {
        if (enviando) return ""
        enviando = true
        try {
          const r = await fetch(url, {
            method: "POST", headers: { "content-type": "application/json" },
            body: JSON.stringify({ ticket, codigo }), redirect: "error", signal: AbortSignal.timeout(30_000),
          })
          if (r.ok) { concluir(r); return "" }
          if (r.status === 429) return "Muitas tentativas. Cancele e entre de novo em cinco minutos."
          if (r.status >= 500) return "Não foi possível conferir agora. Tente de novo."
          if ((await r.json()).error === "desafio_expirado") return "O prazo acabou. Cancele e entre novamente."
          return "Código inválido ou já usado. Confira o próximo código."
        } catch {
          return "Confira a internet e tente de novo."
        } finally {
          enviando = false
        }
      },
    }
    const prazo = setTimeout(pedido.cancelar, 300_000)
    atual = pedido
    ouvintes.forEach((avisar) => avisar())
  })
}
