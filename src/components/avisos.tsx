import { useEffect, useState } from "react"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { toast } from "@/components/ui/toast"
import { EXEMPLO } from "@/dados/android"
import { useDados } from "@/dados/armazem"
import { useConta } from "@/dados/conta"
import { avisosDoCelular } from "@/dominio/avisos"
import { ANDROID } from "@/lib/android"

const chaveDe = (userId: string) => `milhogestor-avisos-${userId}`
const mandar = (d: Parameters<typeof avisosDoCelular>[0]) => window.MilhoGestor?.avisos(JSON.stringify(avisosDoCelular(d)))

/** Mantém no Android a lista de avisos igual aos registros. Trocar de perfil ou sair apaga a lista, em limparHistorico. */
export function useAvisosDoCelular() {
  const d = useDados()
  const id = useConta().usuario?.id
  useEffect(() => {
    if (ANDROID && id && localStorage.getItem(chaveDe(id))) mandar(d)
  }, [d, id])
}

function pedirPermissao() {
  return new Promise<boolean>((ok) => {
    window.addEventListener("milho-avisos", (e) => ok((e as CustomEvent).detail === "ok"), { once: true })
    window.MilhoGestor!.pedirAvisos()
  })
}

export function AvisosDoCelular() {
  const d = useDados()
  const id = useConta().usuario?.id ?? ""
  const [ligados, setLigados] = useState(() => localStorage.getItem(chaveDe(id)) != null)
  if (!ANDROID || !window.MilhoGestor || id === EXEMPLO.id) return null
  async function trocar() {
    if (ligados) {
      localStorage.removeItem(chaveDe(id))
      window.MilhoGestor?.avisos("")
      return setLigados(false)
    }
    if (!(await pedirPermissao())) return void toast.add({ type: "warning", title: "O Android não liberou os avisos. Libere em Configurações, Apps, MilhoGestor, Notificações." })
    localStorage.setItem(chaveDe(id), "sim")
    mandar(d)
    setLigados(true)
  }
  return (
    <Card className="gap-3">
      <CardHeader>
        <CardTitle>Avisos no celular</CardTitle>
        <CardDescription>
          {ligados ? "Ligados. Um aviso pela manhã nos dias com atividade, colheita ou conta." : "Receba pela manhã as atividades, colheitas e contas do dia, mesmo com o app fechado."}
        </CardDescription>
      </CardHeader>
      <CardContent>
        <Button variant="outline" className="w-full" onClick={() => void trocar()}>{ligados ? "Desligar avisos" : "Ligar avisos"}</Button>
      </CardContent>
    </Card>
  )
}
