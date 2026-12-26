import { useEffect, useState } from "react"
import { lerFoto } from "./armazem"
import { novoId } from "./local"

const LADO_MAXIMO = 1600

/** Reduz a foto antes de guardar. Redesenhar também remove a localização gravada pela câmera. */
export async function reduzirFoto(arquivo: File): Promise<ArrayBuffer> {
  const imagem = await createImageBitmap(arquivo)
  const escala = Math.min(1, LADO_MAXIMO / Math.max(imagem.width, imagem.height))
  const tela = document.createElement("canvas")
  try {
    tela.width = Math.max(1, Math.round(imagem.width * escala))
    tela.height = Math.max(1, Math.round(imagem.height * escala))
    tela.getContext("2d")!.drawImage(imagem, 0, 0, tela.width, tela.height)
  } finally {
    imagem.close()
  }
  const jpeg = await new Promise<Blob>((ok, erro) =>
    tela.toBlob((b) => (b ? ok(b) : erro(new Error("Foto não convertida"))), "image/jpeg", 0.8)
  )
  tela.width = tela.height = 0
  return jpeg.arrayBuffer()
}

export const caminhoNovo = (userId: string) => `${userId}/${novoId()}.jpg`

/** Endereço para mostrar a foto. null = carregando; false = não está no aparelho nem deu para baixar. */
export function useFoto(caminho: string) {
  const [url, setUrl] = useState<string | null | false>(null)
  useEffect(() => {
    let criado: string | undefined
    let ativo = true
    lerFoto(caminho).then(
      (blob) => {
        if (!ativo) return
        criado = blob ? URL.createObjectURL(blob) : undefined
        setUrl(criado ?? false)
      },
      () => ativo && setUrl(false)
    )
    return () => {
      ativo = false
      if (criado) URL.revokeObjectURL(criado)
    }
  }, [caminho])
  return url
}
