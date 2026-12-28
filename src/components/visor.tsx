import { useEffect, useRef, useState } from "react"
import type { PointerEvent } from "react"
import { Dialog } from "@base-ui/react/dialog"
import { HugeiconsIcon } from "@hugeicons/react"
import { ArrowLeft01Icon, ArrowRight01Icon, Cancel01Icon, Share08Icon, ZoomInIcon, ZoomOutIcon } from "@hugeicons/core-free-icons"
import { cn } from "cn"
import { Button } from "@/components/ui/button"
import { Skeleton } from "@/components/ui/skeleton"
import { toast } from "@/components/ui/toast"
import { lerFoto } from "@/dados/armazem"
import { useFoto } from "@/dados/fotos"
import { compartilhar } from "@/lib/arquivos"

const MAXIMO = 5
const INTEIRA = { escala: 1, x: 0, y: 0 }
type Vista = typeof INTEIRA
type Ponto = { x: number; y: number }

function Foto({ caminho, alt = "", className }: { caminho: string; alt?: string; className?: string }) {
  const url = useFoto(caminho)
  if (url === null) return <Skeleton className={className} />
  if (!url) return <span className={cn("grid place-items-center bg-muted p-2 text-center text-sm text-muted-foreground", className)}>Foto ainda não chegou neste aparelho</span>
  return <img src={url} alt={alt} className={cn("object-cover", className)} />
}

/** Amplia ou reduz mantendo parado o ponto que está embaixo dos dedos. */
function ampliar(v: Vista, fator: number, centro: Ponto): Vista {
  const escala = Math.min(MAXIMO, Math.max(1, v.escala * fator))
  if (escala === 1) return INTEIRA
  const f = escala / v.escala
  return { escala, x: centro.x - (centro.x - v.x) * f, y: centro.y - (centro.y - v.y) * f }
}

function Ampliavel({ caminho, vista, mudar, passar }: { caminho: string; vista: Vista; mudar: (f: (v: Vista) => Vista) => void; passar: (lado: number) => void }) {
  const area = useRef<HTMLDivElement>(null)
  const dedos = useRef(new Map<number, Ponto>())
  const inicio = useRef<Ponto | null>(null)
  const toqueAnterior = useRef(0)

  /** Medido a partir do centro da tela, que é a origem da ampliação. */
  const ponto = (e: { clientX: number; clientY: number }) => {
    const r = area.current!.getBoundingClientRect()
    return { x: e.clientX - r.left - r.width / 2, y: e.clientY - r.top - r.height / 2 }
  }
  const limitar = (v: Vista): Vista => {
    const sobraX = (area.current!.clientWidth * (v.escala - 1)) / 2
    const sobraY = (area.current!.clientHeight * (v.escala - 1)) / 2
    return { ...v, x: Math.min(sobraX, Math.max(-sobraX, v.x)), y: Math.min(sobraY, Math.max(-sobraY, v.y)) }
  }

  function descer(e: PointerEvent) {
    e.currentTarget.setPointerCapture(e.pointerId)
    dedos.current.set(e.pointerId, ponto(e))
    inicio.current = dedos.current.size === 1 ? ponto(e) : null
  }
  function mover(e: PointerEvent) {
    const antes = dedos.current.get(e.pointerId)
    if (!antes) return
    const agora = ponto(e)
    const outro = [...dedos.current].find(([id]) => id !== e.pointerId)?.[1]
    dedos.current.set(e.pointerId, agora)
    if (outro) {
      const distancia = (a: Ponto) => Math.max(1, Math.hypot(a.x - outro.x, a.y - outro.y))
      const fator = distancia(agora) / distancia(antes)
      mudar((v) => limitar(ampliar(v, fator, { x: (agora.x + outro.x) / 2, y: (agora.y + outro.y) / 2 })))
    } else mudar((v) => (v.escala === 1 ? v : limitar({ ...v, x: v.x + agora.x - antes.x, y: v.y + agora.y - antes.y })))
  }
  function soltar(e: PointerEvent) {
    dedos.current.delete(e.pointerId)
    const comeco = inicio.current
    inicio.current = null
    if (!comeco || e.type !== "pointerup") return
    const fim = ponto(e)
    const andou = fim.x - comeco.x
    if (Math.hypot(andou, fim.y - comeco.y) < 8) {
      const duplo = e.timeStamp - toqueAnterior.current < 300
      toqueAnterior.current = duplo ? 0 : e.timeStamp
      if (duplo) mudar((v) => (v.escala > 1 ? INTEIRA : limitar(ampliar(v, 2.5, fim))))
    } else if (vista.escala === 1 && Math.abs(andou) > 50 && Math.abs(andou) > Math.abs(fim.y - comeco.y)) passar(andou < 0 ? 1 : -1)
  }

  return (
    <div
      ref={area}
      className="absolute inset-0 touch-none overflow-hidden"
      onPointerDown={descer}
      onPointerMove={mover}
      onPointerUp={soltar}
      onPointerCancel={soltar}
      onWheel={(e) => { const p = ponto(e); mudar((v) => limitar(ampliar(v, e.deltaY < 0 ? 1.2 : 1 / 1.2, p))) }}
    >
      <div className="size-full" style={{ transform: `translate(${vista.x}px, ${vista.y}px) scale(${vista.escala})` }}>
        <Foto caminho={caminho} alt="Foto do registro" className="pointer-events-none size-full bg-transparent object-contain text-white" />
      </div>
    </div>
  )
}

/** Miniaturas que abrem a foto em tela cheia. O z-10 deixa o toque passar por cima do link do cartão. */
export function Fotos({ caminhos, mostrar = caminhos.length, texto, className, envolver }: {
  caminhos: string[]
  mostrar?: number
  /** Vai junto quando a foto é compartilhada. */
  texto: string
  className?: string
  envolver?: (botao: React.ReactNode, caminho: string, indice: number) => React.ReactNode
}) {
  const [aberta, setAberta] = useState<number | null>(null)
  const [vista, setVista] = useState(INTEIRA)
  const [enviando, setEnviando] = useState(false)
  const total = caminhos.length
  const visivel = aberta != null

  // O botão voltar do celular fecha a foto em vez de sair da tela.
  useEffect(() => {
    if (!visivel) return
    const fechar = () => setAberta(null)
    window.addEventListener("popstate", fechar)
    return () => window.removeEventListener("popstate", fechar)
  }, [visivel])

  function abrir(i: number) {
    history.pushState({ interno: true }, "")
    setVista(INTEIRA)
    setAberta(i)
  }
  function passar(lado: number) {
    setVista(INTEIRA)
    setAberta((i) => (i == null ? i : (i + lado + total) % total))
  }
  async function enviar() {
    setEnviando(true)
    try {
      const blob = await lerFoto(caminhos[aberta!])
      if (!blob) throw new Error("Foto ausente")
      await compartilhar(texto, [blob])
    } catch (e) {
      if ((e as Error).name !== "AbortError") toast.add({ type: "error", title: "Não deu para compartilhar a foto" })
    }
    setEnviando(false)
  }
  const botao = "bg-black/55 text-white hover:bg-black/75 focus-visible:outline-white"

  return (
    <>
      {caminhos.slice(0, mostrar).map((c, i) => {
        const botao = (
          <button key={c} type="button" className="relative z-10 rounded-lg" aria-label={`Ampliar foto ${i + 1} de ${total}`} onClick={() => abrir(i)}>
            <Foto caminho={c} className={cn("size-20 rounded-lg", className)} />
            {i === mostrar - 1 && total > mostrar && (
              <span className="absolute inset-0 grid place-items-center rounded-lg bg-black/55 font-bold text-white" aria-hidden="true">+{total - mostrar}</span>
            )}
          </button>
        )
        return envolver ? envolver(botao, c, i) : botao
      })}
      <Dialog.Root open={visivel} onOpenChange={(abre) => { if (!abre) history.back() }}>
        <Dialog.Portal>
          <Dialog.Backdrop className="fixed inset-0 z-50 bg-black" />
          <Dialog.Popup
            className="fixed inset-0 z-50 text-white outline-none [--spacing:min(0.25rem,4px)]"
            onKeyDown={(e) => { if (total > 1 && e.key === "ArrowRight") passar(1); else if (total > 1 && e.key === "ArrowLeft") passar(-1) }}
          >
            <Dialog.Title className="sr-only">{visivel ? `Foto ${aberta + 1} de ${total}` : "Foto"}</Dialog.Title>
            {visivel && <Ampliavel key={caminhos[aberta]} caminho={caminhos[aberta]} vista={vista} mudar={setVista} passar={(l) => total > 1 && passar(l)} />}
            <div className="absolute inset-x-0 top-0 flex items-center gap-2 p-3 pt-[max(0.75rem,env(safe-area-inset-top))]">
              <Dialog.Close render={<Button variant="ghost" size="icon" className={botao} aria-label="Fechar foto" />}>
                <HugeiconsIcon icon={Cancel01Icon} strokeWidth={2} aria-hidden="true" />
              </Dialog.Close>
              {total > 1 && visivel && <span className="rounded-full bg-black/55 px-3 py-1 text-sm font-semibold whitespace-nowrap tabular-nums" aria-hidden="true">{aberta + 1} de {total}</span>}
              <Button variant="ghost" className={cn("ml-auto @max-[20rem]/app:size-12 @max-[20rem]/app:px-0", botao)} disabled={enviando} onClick={() => void enviar()}>
                <HugeiconsIcon icon={Share08Icon} strokeWidth={2} aria-hidden="true" />
                <span className="@max-[20rem]/app:sr-only">Compartilhar</span>
              </Button>
            </div>
            <div className="absolute inset-x-0 bottom-0 flex justify-center gap-2 p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
              {total > 1 && (
                <Button variant="ghost" size="icon" className={botao} aria-label="Foto anterior" onClick={() => passar(-1)}>
                  <HugeiconsIcon icon={ArrowLeft01Icon} strokeWidth={2} aria-hidden="true" />
                </Button>
              )}
              <Button variant="ghost" size="icon" className={botao} aria-label="Diminuir" disabled={vista.escala === 1} onClick={() => setVista((v) => ampliar(v, 1 / 1.6, { x: 0, y: 0 }))}>
                <HugeiconsIcon icon={ZoomOutIcon} strokeWidth={2} aria-hidden="true" />
              </Button>
              <Button variant="ghost" size="icon" className={botao} aria-label="Aumentar" disabled={vista.escala === MAXIMO} onClick={() => setVista((v) => ampliar(v, 1.6, { x: 0, y: 0 }))}>
                <HugeiconsIcon icon={ZoomInIcon} strokeWidth={2} aria-hidden="true" />
              </Button>
              {total > 1 && (
                <Button variant="ghost" size="icon" className={botao} aria-label="Próxima foto" onClick={() => passar(1)}>
                  <HugeiconsIcon icon={ArrowRight01Icon} strokeWidth={2} aria-hidden="true" />
                </Button>
              )}
            </div>
          </Dialog.Popup>
        </Dialog.Portal>
      </Dialog.Root>
    </>
  )
}
