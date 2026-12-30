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
          const { texto, falha } = (e as CustomEvent<{ texto?: string; falha?: "permissao" | "indisponivel" }>).detail
          if (falha === "permissao") erro(new Error("O Android bloqueou o ditado. Confira a permissão do microfone no serviço de voz do celular."))
          else if (falha) erro(new Error("O reconhecimento de voz não está disponível. Verifique o serviço de voz do Android."))
          else ok(texto ?? "")
        },
        { once: true, signal: sinal },
      )
      window.MilhoGestor!.ouvir()
    })
  return new Promise((ok, erro) => {
    const r = new Reconhecimento!()
    r.lang = "pt-BR"
    r.onresult = (e) => ok(Array.from(e.results, trecho => trecho[0]?.transcript?.trim()).filter(Boolean).join(" "))
    r.onerror = ({ error }) => {
      if (error === "no-speech" || error === "aborted") ok("")
      else if (error === "not-allowed") erro(new Error("O microfone não foi liberado. Libere nas configurações do navegador."))
      else if (error === "audio-capture") erro(new Error("Microfone indisponível. Verifique o aparelho e tente novamente."))
      else if (error === "network" || error === "service-not-allowed") {
        erro(
          new Error(
            navigator.onLine
              ? "Serviço de voz indisponível. Use o microfone do teclado ou Windows + H no campo Observações."
              : "Sem internet. Conecte-se e tente novamente.",
          ),
        )
      }
      else erro(new Error("Não deu para ouvir. Tente de novo."))
    }
    r.onend = () => ok("")
    sinal.addEventListener("abort", () => { ok(""); r.abort() }, { once: true })
    r.start()
  })
}
