import { toast } from "@/components/ui/toast"
import { hoje } from "@/dominio/formato"
import type { Despesa, Diario } from "@/dominio/tipos"
import { compartilhar } from "@/lib/arquivos"
import { lerEstado, lerFoto, salvar } from "./armazem"

// Mudanças de um toque, com o aviso que deixa voltar atrás.

const naoSalvou = (e: unknown) => {
  console.error(e)
  toast.add({ type: "error", title: "Não deu para salvar", description: "Tente de novo." })
}

function avisarComVolta(title: string, description: string, voltar: () => Promise<void>) {
  const id = toast.add({
    type: "success",
    title,
    description,
    timeout: 8000,
    actionProps: {
      children: "Desfazer",
      onClick: () => {
        toast.close(id)
        voltar().catch(naoSalvou)
      },
    },
  })
}

export async function marcarComoFeita(x: Diario) {
  try {
    // A data passa a ser a do dia em que foi feita de verdade.
    await salvar("diario", { ...x, situacao: "feita", data: hoje() }, undefined, ["situacao", "data"])
    avisarComVolta("Atividade feita", x.descricao, async () => {
      // Lido agora: o registro pode ter mudado ou sumido enquanto o aviso estava na tela.
      const agora = lerEstado().dados.diario.find((y) => y.id === x.id)
      if (agora) await salvar("diario", { ...agora, situacao: "planejada", data: x.data }, undefined, ["situacao", "data"])
    })
  } catch (e) {
    naoSalvou(e)
  }
}

export async function marcarComoPaga(x: Despesa) {
  try {
    await salvar("despesas", { ...x, pago: true }, undefined, ["pago"])
    avisarComVolta("Conta paga", x.descricao, async () => {
      const agora = lerEstado().dados.despesas.find((y) => y.id === x.id)
      if (agora) await salvar("despesas", { ...agora, pago: false }, undefined, ["pago"])
    })
  } catch (e) {
    naoSalvou(e)
  }
}

export async function enviarPeloWhatsApp(texto: string, fotos: string[] = []) {
  try {
    const prontas = (await Promise.all(fotos.map(lerFoto))).filter((f) => f != null)
    await compartilhar(texto, prontas)
    if (prontas.length < fotos.length) toast.add({ type: "warning", title: "Uma das fotos não foi junto", description: "Ela ainda não chegou neste aparelho." })
  } catch (e) {
    if ((e as Error).name === "AbortError") return
    console.error(e)
    toast.add({ type: "error", title: "Não deu para enviar", description: "Tente de novo." })
  }
}
