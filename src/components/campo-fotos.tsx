import { useCallback, useRef, useState } from "react"
import { HugeiconsIcon } from "@hugeicons/react"
import { Camera01Icon, Cancel01Icon, Image01Icon } from "@hugeicons/core-free-icons"
import { cn } from "cn"
import { Button } from "@/components/ui/button"
import { Field, FieldDescription, FieldError, FieldTitle } from "@/components/ui/field"
import { Spinner } from "@/components/ui/spinner"
import { Fotos } from "@/components/visor"
import { caminhoNovo, reduzirFoto } from "@/dados/fotos"
import { fotoJpeg, MAXIMO_DE_FOTOS } from "@/dados/local"
import { useConta } from "@/dados/conta"

export type FotoNova = { caminho: string; bytes: ArrayBuffer }

function Previa({ bytes, className }: { bytes: ArrayBuffer; className: string }) {
  const montar = useCallback((img: HTMLImageElement | null) => {
    if (!img) return
    const url = URL.createObjectURL(fotoJpeg(bytes))
    img.src = url
    return () => URL.revokeObjectURL(url)
  }, [bytes])
  return <img ref={montar} alt="" className={cn("object-cover", className)} />
}

/** Fotos já guardadas mais as que acabaram de ser escolhidas, que só são gravadas junto com o registro. */
export function CampoFotos({
  guardadas,
  novas,
  abrindo,
  setAbrindo,
  aoMudar,
}: {
  guardadas: string[]
  novas: FotoNova[]
  abrindo: boolean
  setAbrindo: (abrindo: boolean) => void
  aoMudar: (guardadas: string[], novas: FotoNova[]) => void
}) {
  const { usuario } = useConta()
  const camera = useRef<HTMLInputElement>(null)
  const galeria = useRef<HTMLInputElement>(null)
  const [erro, setErro] = useState("")
  const total = guardadas.length + novas.length

  async function receber(entrada: HTMLInputElement) {
    const arquivos = [...(entrada.files ?? [])]
    entrada.value = ""
    if (abrindo || !arquivos.length) return
    setErro(total + arquivos.length > MAXIMO_DE_FOTOS ? `Cada registro guarda até ${MAXIMO_DE_FOTOS} fotos.` : "")
    setAbrindo(true)
    try {
      const prontas: FotoNova[] = []
      for (const arquivo of arquivos.slice(0, MAXIMO_DE_FOTOS - total)) {
        try {
          const bytes = await reduzirFoto(arquivo)
          prontas.push({ caminho: caminhoNovo(usuario!.id), bytes })
        } catch (e) {
          console.error(e)
          setErro("Não deu para abrir uma das fotos. Escolha outra.")
        }
      }
      aoMudar(guardadas, [...novas, ...prontas])
    } finally {
      setAbrindo(false)
    }
  }

  const miniatura = (chave: string, indice: number, conteudo: React.ReactNode, tirar: () => void) => (
    <li key={chave} className="relative">
      {conteudo}
      <Button type="button" variant="secondary" size="icon-sm" className="absolute -top-2 -right-2 z-20 ring-2 ring-card" aria-label={total > 1 ? `Remover foto ${indice + 1} de ${total}` : "Remover foto"} disabled={abrindo} onClick={tirar}>
        <HugeiconsIcon icon={Cancel01Icon} strokeWidth={2.5} aria-hidden="true" />
      </Button>
    </li>
  )
  const quadro = "aspect-square w-full rounded-xl"

  return (
    <Field data-invalid={erro ? true : undefined}>
      <FieldTitle className="text-base">Fotos ({total} de {MAXIMO_DE_FOTOS})</FieldTitle>
      {total > 0 && (
        // O X fica sobre a miniatura, mas nunca sobre Salvar ou o cabeçalho fixo.
        <ul className="isolate grid grid-cols-3 gap-4 pt-2 pr-2 @min-[40rem]/app:grid-cols-4">
          <Fotos caminhos={guardadas} texto="" className={quadro} envolver={(botao, c, i) =>
            miniatura(c, i, <div className="*:w-full">{botao}</div>, () => aoMudar(guardadas.filter((x) => x !== c), novas))
          } />
          {novas.map((f, i) =>
            miniatura(f.caminho, guardadas.length + i, <Previa bytes={f.bytes} className={quadro} />, () => aoMudar(guardadas, novas.filter((x) => x !== f)))
          )}
        </ul>
      )}
      <div className="flex flex-wrap gap-2 *:w-auto">
        {/* No Android, só o campo com "capture" abre a câmera direto. */}
        <Button type="button" variant="outline" className="hidden pointer-coarse:inline-flex" disabled={abrindo || total >= MAXIMO_DE_FOTOS} onClick={() => camera.current?.click()}>
          <HugeiconsIcon icon={Camera01Icon} strokeWidth={2} data-icon="inline-start" aria-hidden="true" />
          Tirar foto
        </Button>
        <Button type="button" variant="outline" disabled={abrindo || total >= MAXIMO_DE_FOTOS} onClick={() => galeria.current?.click()}>
          {abrindo ? <Spinner data-icon="inline-start" /> : <HugeiconsIcon icon={Image01Icon} strokeWidth={2} data-icon="inline-start" aria-hidden="true" />}
          Escolher foto
        </Button>
      </div>
      <input ref={camera} type="file" accept="image/*" capture="environment" className="hidden" aria-label="Tirar foto" onChange={(e) => void receber(e.currentTarget)} />
      <input ref={galeria} type="file" accept="image/*" multiple className="hidden" aria-label="Escolher foto" onChange={(e) => void receber(e.currentTarget)} />
      {total >= MAXIMO_DE_FOTOS && !erro && <FieldDescription>Limite de {MAXIMO_DE_FOTOS} fotos por registro.</FieldDescription>}
      {erro && <FieldError>{erro}</FieldError>}
    </Field>
  )
}
