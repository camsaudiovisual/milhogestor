import { HugeiconsIcon } from "@hugeicons/react"
import { Add01Icon, CloudAngledRainIcon } from "@hugeicons/core-free-icons"
import { BotaoLink } from "@/components/botao-link"
import { Barras } from "@/components/graficos"
import { Vazio } from "@/components/lista"
import { Pagina } from "@/components/pagina"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { useDados } from "@/dados/armazem"
import { useRecorte } from "@/dados/recorte"
import { chuvaMedia, chuvaPorMes, chuvaPorTalhao, semChuva } from "@/dominio/calculos"
import { mesAno, numero, plural, quando } from "@/dominio/formato"

const mm = (n: number) => `${numero(n, 1)} mm`

export function Chuva() {
  const d = useDados()
  const { recorte } = useRecorte()
  const linhas = chuvaPorTalhao(d, recorte)
  const media = chuvaMedia(linhas)
  const secos = semChuva(d, recorte)
  const meses = chuvaPorMes(d, recorte)
  const talhao = (id: string) => d.talhoes.find((t) => t.id === id)?.nome ?? "Talhão apagado"
  const registrar = (
    <BotaoLink para="/diario/novo?tipo=chuva">
      <HugeiconsIcon icon={Add01Icon} strokeWidth={2} data-icon="inline-start" aria-hidden="true" />
      Registrar chuva
    </BotaoLink>
  )
  return (
    <Pagina titulo="Chuva" comRecorte acao={linhas.length > 0 && registrar}>
      <div className="flex flex-col gap-4">
        {secos.length > 0 && (
          <Alert variant="warning">
            <AlertTitle>Dias seguidos sem chuva nem irrigação registrada</AlertTitle>
            <AlertDescription>{secos.map((s) => `${talhao(s.talhaoId)}: ${plural(s.dias, "dia", "dias")}`).join(". ")}.</AlertDescription>
          </Alert>
        )}
        {linhas.length ? (
          <div className="grid items-start gap-4 @5xl/app:grid-cols-2">
            <Card>
              <CardHeader>
                <CardTitle>Acumulado na safra</CardTitle>
                {linhas.length > 1 && <CardDescription>Média dos talhões com registro, conforme a área</CardDescription>}
              </CardHeader>
              <CardContent>
                <p className="mb-5 text-4xl leading-none font-bold tracking-tight tabular-nums">{mm(media ?? 0)}</p>
                <Barras
                  cor="bg-agua"
                  itens={[...linhas].sort((a, b) => b.mm - a.mm).map((l) => ({ chave: l.talhao.id, rotulo: l.talhao.nome, valor: l.mm, texto: mm(l.mm), nota: `Última chuva ${quando(l.ultima)}` }))}
                />
              </CardContent>
            </Card>
            {meses.length > 1 && (
              <Card>
                <CardHeader>
                  <CardTitle>Por mês</CardTitle>
                </CardHeader>
                <CardContent>
                  <Barras cor="bg-agua" itens={meses.map((m) => ({ chave: m.mes, rotulo: mesAno(m.mes), valor: m.mm, texto: mm(m.mm) }))} />
                </CardContent>
              </Card>
            )}
          </div>
        ) : (
          <Vazio icone={CloudAngledRainIcon} titulo="Nenhuma chuva registrada nesta safra" texto="Anote os milímetros do pluviômetro de cada talhão. O app soma na safra e avisa quando ficar muitos dias sem chuva.">
            {d.talhoes.length > 0 && registrar}
          </Vazio>
        )}
      </div>
    </Pagina>
  )
}
