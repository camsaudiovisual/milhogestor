import { useEffect, useState } from "react"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Spinner } from "@/components/ui/spinner"
import { toast } from "@/components/ui/toast"
import { lerMeusRegistros } from "@/dados/android"
import { levarMeusRegistros, useArmazem } from "@/dados/armazem"
import { useConta } from "@/dados/conta"
import { plural } from "@/dominio/formato"
import { SEM_CONTA } from "@/lib/android"

/** Oferece copiar para a conta o que foi lançado antes de entrar. Nada vai sem a pessoa tocar no botão. */
export function LevarRegistros({ adiavel = false }: { adiavel?: boolean }) {
  const { usuario } = useConta()
  const { local } = useArmazem()
  const adiado = `milhogestor-levar-${usuario?.id}`
  const [total, setTotal] = useState(0)
  const [levando, setLevando] = useState(false)
  useEffect(() => {
    if (!SEM_CONTA || local || (adiavel && localStorage.getItem(adiado))) return
    lerMeusRegistros().then((r) => setTotal(r?.total ?? 0), console.error)
  }, [local, adiavel, adiado])
  if (!total) return null

  async function levar() {
    setLevando(true)
    try {
      await levarMeusRegistros()
      setTotal(0)
      toast.add({ type: "success", title: "Registros copiados para a conta", description: "O envio termina quando houver internet." })
    } catch (e) {
      console.error(e)
      toast.add({ type: "error", title: "Os registros não foram copiados", description: "Eles continuam em Meus registros. Confira o espaço do aparelho e tente de novo." })
    }
    setLevando(false)
  }
  return (
    <Card>
      <CardHeader>
        <CardTitle>Levar seus registros para a conta?</CardTitle>
        <CardDescription className="break-words">
          {plural(total, "registro está", "registros estão")} só neste aparelho, em Meus registros. A conta {usuario?.email} recebe uma cópia, com as fotos.
        </CardDescription>
      </CardHeader>
      <CardContent className="flex flex-wrap gap-2">
        <Button disabled={levando} onClick={() => void levar()}>
          {levando && <Spinner data-icon="inline-start" />}
          Levar para a conta
        </Button>
        {adiavel && (
          <Button variant="outline" disabled={levando} onClick={() => { localStorage.setItem(adiado, "sim"); setTotal(0) }}>
            Agora não
          </Button>
        )}
      </CardContent>
    </Card>
  )
}
