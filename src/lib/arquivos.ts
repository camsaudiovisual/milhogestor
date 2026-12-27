import { linkDoWhatsApp } from "@/dominio/envios"
import { ANDROID } from "./android"

let salvando = false

const emBase64 = (conteudo: Blob) =>
  new Promise<string>((ok, erro) => {
    const leitor = new FileReader()
    leitor.onload = () => ok(String(leitor.result).split(",")[1])
    leitor.onerror = () => erro(leitor.error)
    leitor.readAsDataURL(conteudo)
  })

/** Chama o Android e espera ele dizer se deu certo. Um pedido por vez. */
async function pedirAoAndroid(preparar: () => Promise<(app: NonNullable<Window["MilhoGestor"]>) => void>) {
  const app = window.MilhoGestor
  if (!app || salvando) throw new Error("Não foi possível abrir o seletor de arquivos.")
  salvando = true
  try {
    const chamar = await preparar()
    await new Promise<void>((ok, erro) => {
      function concluir(e: Event) {
        const resultado = (e as CustomEvent).detail
        if (resultado === "ok") ok()
        else if (resultado === "cancelado") erro(new DOMException("Cancelado", "AbortError"))
        else erro(new Error("O Android não conseguiu salvar o arquivo."))
      }
      window.addEventListener("milho-arquivo", concluir, { once: true })
      try {
        chamar(app)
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
  if (ANDROID)
    return pedirAoAndroid(async () => {
      const base64 = await emBase64(conteudo)
      return (app) => app.salvar(nome, base64, compartilhar)
    })
  const url = URL.createObjectURL(conteudo)
  const a = document.createElement("a")
  a.href = url
  a.download = nome
  a.click()
  // O Android lê o arquivo depois do clique; liberar na hora cancela o download.
  setTimeout(() => URL.revokeObjectURL(url), 60_000)
}

/**
 * No Android, abre a escolha de aplicativo com o texto e as fotos. No navegador, texto vai direto para o WhatsApp,
 * que não aceita foto por link: quando o aparelho não compartilha arquivos, elas são baixadas para a pessoa anexar.
 */
export async function compartilhar(texto: string, fotos: Blob[] = []) {
  if (ANDROID)
    return pedirAoAndroid(async () => {
      const prontas = await Promise.all(fotos.map(emBase64))
      return (app) => app.compartilhar(texto, prontas)
    })
  const files = fotos.map((f, i) => new File([f], `milhogestor-foto-${i + 1}.jpg`, { type: "image/jpeg" }))
  if (files.length && navigator.canShare?.({ files, text: texto })) return navigator.share({ files, text: texto })
  window.open(linkDoWhatsApp(texto), "_blank", "noopener")
  for (const f of files) await baixarArquivo(f, f.name)
}
