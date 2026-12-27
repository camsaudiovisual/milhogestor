import { HugeiconsIcon } from "@hugeicons/react"
import { Alert02Icon, CloudCheckIcon, CloudOffIcon, CloudUploadIcon, SmartPhone01Icon } from "@hugeicons/core-free-icons"
import { cn } from "cn"
import { Spinner } from "@/components/ui/spinner"
import { useArmazem } from "@/dados/armazem"
import type { Estado } from "@/dados/armazem"
import { plural } from "@/dominio/formato"

/** Situação do envio em uma frase, para o topo da tela e a tela "Envio". */
export function situacaoDoEnvio(e: Estado) {
  if (e.local) return { icone: SmartPhone01Icon, texto: "Dados neste aparelho", atencao: e.semArmazenamento, fila: 0 }
  const paraEnviar = e.pendentes.filter((p) => !p.desfazer)
  const fila = paraEnviar.length + e.fotosPendentes
  const recusados = paraEnviar.filter((p) => p.erro).length
  if (e.conexao === "entrar") return { icone: Alert02Icon, texto: "Entre de novo para enviar", atencao: true, fila }
  if (e.conexao === "sem_conexao")
    return { icone: CloudOffIcon, texto: fila ? `Sem internet, ${plural(fila, "registro guardado", "registros guardados")} no aparelho` : "Sem internet", atencao: false, fila }
  if (e.sincronizando) return { icone: null, texto: fila ? "Enviando" : "Atualizando", atencao: false, fila }
  if (recusados) return { icone: Alert02Icon, texto: plural(recusados, "registro recusado", "registros recusados"), atencao: true, fila }
  if (e.conexao === "falha") return { icone: CloudOffIcon, texto: `Não deu para ${fila ? "enviar" : "atualizar"} agora`, atencao: false, fila }
  if (fila) return { icone: CloudUploadIcon, texto: `${plural(fila, "registro", "registros")} para enviar`, atencao: false, fila }
  return { icone: CloudCheckIcon, texto: "Tudo enviado", atencao: false, fila }
}

/** Verde quando está tudo no servidor, âmbar quando falta algo e neutro quando os dados são só do aparelho. */
export function corDoEnvio(e: Estado) {
  const { icone, atencao, fila } = situacaoDoEnvio(e)
  if (atencao || fila || icone === CloudOffIcon) return "text-pendente"
  return icone === CloudCheckIcon ? "text-folha" : undefined
}

export function IconeDoEnvio() {
  const { icone } = situacaoDoEnvio(useArmazem())
  return icone ? <HugeiconsIcon icon={icone} strokeWidth={2} aria-hidden="true" /> : <Spinner role={undefined} aria-label={undefined} aria-hidden="true" />
}

/** Aparece só enquanto o registro ainda não chegou ao servidor. */
export function Pendencia({ chave }: { chave: string }) {
  const pendente = useArmazem().pendentes.find((p) => p.chave === chave && !p.desfazer)
  if (!pendente) return null
  const texto = pendente.erro ? "Recusado" : "Esperando envio"
  return (
    <span title={texto} className={cn("inline-flex shrink-0", pendente.erro ? "text-destructive" : "text-muted-foreground")}>
      <HugeiconsIcon icon={pendente.erro ? Alert02Icon : CloudUploadIcon} strokeWidth={2} className="size-5" aria-hidden="true" />
      <span className="sr-only">{texto}</span>
    </span>
  )
}
