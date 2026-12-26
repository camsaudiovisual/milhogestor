import { ANDROID } from "./android"

let salvando = false

async function salvarNoAndroid(conteudo: Blob, nome: string, compartilhar: boolean) {
  const app = window.MilhoGestor
  if (!app || salvando) throw new Error("Não foi possível abrir o seletor de arquivos.")
  salvando = true
  try {
    const base64 = await new Promise<string>((ok, erro) => {
      const leitor = new FileReader()
      leitor.onload = () => ok(String(leitor.result).split(",")[1])
      leitor.onerror = () => erro(leitor.error)
      leitor.readAsDataURL(conteudo)
    })
    await new Promise<void>((ok, erro) => {
      function concluir(e: Event) {
        const resultado = (e as CustomEvent).detail
        if (resultado === "ok") ok()
        else if (resultado === "cancelado") erro(new DOMException("Cancelado", "AbortError"))
        else erro(new Error("O Android não conseguiu salvar o arquivo."))
      }
      window.addEventListener("milho-arquivo", concluir, { once: true })
      try {
        app!.salvar(nome, base64, compartilhar)
      } catch (e) {
        window.removeEventListener("milho-arquivo", concluir)
        erro(e)
      }
    })
  } finally {
    salvando = false
  }
}

/** Baixa um conteúdo criado no próprio navegador. */
export async function baixarArquivo(conteudo: Blob, nome: string, compartilhar = false) {
  if (ANDROID) return salvarNoAndroid(conteudo, nome, compartilhar)
  const url = URL.createObjectURL(conteudo)
  const a = document.createElement("a")
  a.href = url
  a.download = nome
  a.click()
  // O Android lê o arquivo depois do clique; liberar na hora cancela o download.
  setTimeout(() => URL.revokeObjectURL(url), 60_000)
}
