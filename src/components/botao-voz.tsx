import { useEffect, useRef, useState } from "react"
import { HugeiconsIcon } from "@hugeicons/react"
import { Mic01Icon, StopIcon } from "@hugeicons/core-free-icons"
import { Button } from "@/components/ui/button"
import { toast } from "@/components/ui/toast"
import { useDados } from "@/dados/armazem"
import { interpretarFala } from "@/dominio/voz"
import { navegar } from "@/lib/rotas"
import { ouvir, temVoz } from "@/lib/voz"

/** Fala vira formulário preenchido. Quem salva é a pessoa, depois de conferir. */
export function BotaoDeVoz({ campo, aoMudar }: { campo?: string; aoMudar?: (texto: string) => void } = {}) {
  const d = useDados()
  const [ouvindo, setOuvindo] = useState(false)
  const emCurso = useRef<AbortController | null>(null)
  useEffect(() => () => emCurso.current?.abort(), [])
  if (!temVoz) return campo ? (
    <p className="text-sm text-muted-foreground">Para ditar, use o microfone do teclado ou pressione Windows + H no PC.</p>
  ) : null
  async function falar() {
    if (emCurso.current) return emCurso.current.abort()
    const controle = new AbortController()
    emCurso.current = controle
    setOuvindo(true)
    try {
      const frase = await ouvir(controle.signal)
      if (controle.signal.aborted) return
      if (!frase.trim()) {
        toast.add({ type: "warning", title: "Não ouvi a fala. Tente novamente." })
        return
      }
      if (campo && aoMudar) {
        const area = document.getElementById(campo)
        if (!(area instanceof HTMLTextAreaElement)) return
        const texto = [area.value, frase.trim()].filter(Boolean).join(" ")
        if (texto.length > area.maxLength) {
          toast.add({ type: "warning", title: "A fala ultrapassa o limite das observações. Dite um trecho menor." })
          return
        }
        aoMudar(texto)
        area.focus()
        return
      }
      const fala = interpretarFala(frase, d)
      if (fala) navegar(`${fala.rota}?${new URLSearchParams(fala.valores)}`)
      else toast.add({ type: "warning", title: `Não entendi "${frase.slice(0, 80)}". Tente "Choveu 25 milímetros no talhão Sul".` })
    } catch (e) {
      toast.add({ type: "warning", title: (e as Error).message })
    } finally {
      emCurso.current = null
      setOuvindo(false)
    }
  }
  return (
    <div className="mb-4 max-w-lg">
      <Button type="button" size="lg" variant={campo ? "outline" : "default"} className="w-full" onClick={() => void falar()}>
        <HugeiconsIcon icon={ouvindo ? StopIcon : Mic01Icon} strokeWidth={2} data-icon="inline-start" aria-hidden="true" />
        {ouvindo ? "Parar de ouvir" : campo ? "Ditar observações" : "Registrar por voz"}
      </Button>
      {(!campo || ouvindo) && <p role="status" className="mt-2 text-[0.9375rem] text-muted-foreground">
        {ouvindo ? "Ouvindo. Fale o que você fez." : "Fale, por exemplo: \"Gastei 1.800 reais de diesel ontem\". Você confere antes de salvar."}
      </p>}
    </div>
  )
}
