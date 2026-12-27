import { ANDROID } from "./android"

type Reconhecedor = {
  lang: string
  start(): void
  abort(): void
  onresult: ((e: { results: { transcript: string }[][] }) => void) | null
  onerror: ((e: { error: string }) => void) | null
  onend: (() => void) | null
}
const janela = window as unknown as { SpeechRecognition?: new () => Reconhecedor; webkitSpeechRecognition?: new () => Reconhecedor }
const Reconhecimento = janela.SpeechRecognition ?? janela.webkitSpeechRecognition

export const temVoz = ANDROID ? Boolean(window.MilhoGestor) : Boolean(Reconhecimento)

/** Ouve uma frase com o reconhecimento de voz do aparelho. Vazio quando a pessoa desiste ou não fala nada. */
export function ouvir(sinal: AbortSignal): Promise<string> {
  if (ANDROID)
    return new Promise((ok, erro) => {
      sinal.addEventListener("abort", () => ok(""), { once: true })
      window.addEventListener(
        "milho-fala",
        (e) => {
          const { texto, falha } = (e as CustomEvent<{ texto?: string; falha?: boolean }>).detail
          if (falha) erro(new Error("Este celular não tem reconhecimento de voz. Instale ou ative o app do Google."))
          else ok(texto ?? "")
        },
        { once: true, signal: sinal },
      )
      window.MilhoGestor!.ouvir()
    })
  return new Promise((ok, erro) => {
    const r = new Reconhecimento!()
    r.lang = "pt-BR"
    r.onresult = (e) => ok(e.results[0]?.[0]?.transcript ?? "")
    r.onerror = ({ error }) => {
      if (error === "no-speech" || error === "aborted") ok("")
      else if (error === "not-allowed" || error === "service-not-allowed") erro(new Error("O microfone não foi liberado. Libere nas configurações do navegador."))
      else if (error === "network") erro(new Error("A voz precisa de internet neste navegador."))
      else erro(new Error("Não deu para ouvir. Tente de novo."))
    }
    r.onend = () => ok("")
    sinal.addEventListener("abort", () => r.abort(), { once: true })
    r.start()
  })
}
