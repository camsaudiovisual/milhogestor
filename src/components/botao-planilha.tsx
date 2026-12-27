import { HugeiconsIcon } from "@hugeicons/react"
import { Csv01Icon } from "@hugeicons/core-free-icons"
import { Button } from "@/components/ui/button"
import { toast } from "@/components/ui/toast"
import { useDados } from "@/dados/armazem"
import { planilha, PLANILHAS } from "@/dominio/envios"
import { hoje } from "@/dominio/formato"
import { baixarArquivo } from "@/lib/arquivos"

/** Baixa a tabela inteira, de todas as safras, para abrir no Excel. */
export function BotaoPlanilha({ tabela, className }: { tabela: keyof typeof PLANILHAS; className?: string }) {
  const dados = useDados()
  async function baixar() {
    try {
      await baixarArquivo(new Blob([planilha(dados, tabela)], { type: "text/csv" }), `milhogestor-${tabela}-${hoje()}.csv`)
      toast.add({ type: "success", title: "Planilha baixada", description: `${PLANILHAS[tabela]} de todas as safras.` })
    } catch (erro) {
      if ((erro as Error).name !== "AbortError") toast.add({ type: "error", title: "Não foi possível salvar a planilha" })
    }
  }
  return (
    <Button variant="outline" className={className} aria-label={`Baixar planilha de ${PLANILHAS[tabela].toLowerCase()}`} onClick={() => void baixar()}>
      <HugeiconsIcon icon={Csv01Icon} strokeWidth={2} data-icon="inline-start" aria-hidden="true" />
      Baixar planilha
    </Button>
  )
}
