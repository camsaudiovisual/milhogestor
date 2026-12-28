import { useMemo } from "react"
import { CATEGORIAS_INSUMO, nomeDaSafra } from "@/dominio/listas"
import type { Opcao } from "@/dominio/formulario"
import { useDados } from "./armazem"
import { useRecorte } from "./recorte"

const emOrdem = (a: { rotulo: string }, b: { rotulo: string }) => a.rotulo.localeCompare(b.rotulo, "pt-BR", { numeric: true })

/** Opções dos campos de escolha, tiradas do que o produtor já cadastrou. */
export function useOpcoes({ novoNoCampo = false } = {}) {
  const d = useDados()
  const { safras, fazenda } = useRecorte()
  const pedido = new URLSearchParams(location.search)
  const talhaoPedido = pedido.get("talhao") ?? pedido.get("talhao_id")
  return useMemo(() => {
    // O atalho de um talhão indica a fazenda. Na edição, mantenha o acesso ao registro original.
    const fazendaId = novoNoCampo ? d.talhoes.find((t) => t.id === talhaoPedido)?.fazenda_id ?? fazenda?.id : undefined
    const variasFazendas = d.fazendas.length > 1
    const fazendas: Opcao[] = d.fazendas.map((f) => ({ valor: f.id, rotulo: f.nome })).sort(emOrdem)
    const talhoes: Opcao[] = fazendas.filter((f) => !fazendaId || f.valor === fazendaId).flatMap((f) =>
      d.talhoes
        .filter((t) => t.fazenda_id === f.valor)
        .map((t) => ({ valor: t.id, rotulo: t.nome, grupo: variasFazendas ? f.rotulo : undefined }))
        .sort(emOrdem)
    )
    const insumos: Opcao[] = Object.entries(CATEGORIAS_INSUMO).flatMap(([categoria, grupo]) =>
      d.insumos
        .filter((i) => i.categoria === categoria)
        .map((i) => ({ valor: i.id, rotulo: i.nome, grupo }))
        .sort(emOrdem)
    )
    // O talhão do último registro costuma ser o do próximo.
    const doRecorte = new Set(talhoes.map((t) => t.valor))
    const ultimo = d.diario.filter((x) => doRecorte.has(x.talhao_id)).sort((a, b) => b.data.localeCompare(a.data))[0]
    return {
      fazendas,
      talhoes,
      idsTalhoes: doRecorte,
      insumos,
      safras: safras.map((s) => ({ valor: s.id, rotulo: nomeDaSafra(s) })),
      cultivares: [...new Set([...d.plantios.map((p) => p.cultivar), ...d.insumos.filter((i) => i.categoria === "semente").map((i) => i.nome)])].sort(),
      talhaoPadrao: ultimo?.talhao_id ?? (doRecorte.size === 1 ? [...doRecorte][0] : ""),
    }
  }, [d, safras, fazenda, novoNoCampo, talhaoPedido])
}
