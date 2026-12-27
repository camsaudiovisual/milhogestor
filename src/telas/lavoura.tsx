import { HugeiconsIcon } from "@hugeicons/react"
import { Add01Icon, SproutIcon, WhatsappIcon } from "@hugeicons/core-free-icons"
import { Pendencia } from "@/components/envio"
import { Vazio } from "@/components/lista"
import { Pagina } from "@/components/pagina"
import { PeDeMilho, TrilhaDaLavoura } from "@/components/planta"
import { TelaDeRegistro } from "@/components/registro"
import { Fotos } from "@/components/visor"
import { Badge } from "@/components/ui/badge"
import { BotaoLink } from "@/components/botao-link"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { enviarPeloWhatsApp } from "@/dados/acoes"
import { useDados } from "@/dados/armazem"
import { useRecorte } from "@/dados/recorte"
import { estagioAtual, filtrar } from "@/dominio/calculos"
import { textoDaOcorrencia } from "@/dominio/envios"
import { dataBR, diasEntre, hoje, plural } from "@/dominio/formato"
import { lerVarios, opcoesDe } from "@/dominio/formulario"
import { ESTAGIOS, nomeDaSafra, OCORRENCIAS, ORDEM_ESTAGIOS, SIGLAS_ESTAGIOS } from "@/dominio/listas"
import { Link } from "@/lib/rotas"

export function Lavoura() {
  const d = useDados()
  const { recorte } = useRecorte()
  const plantios = filtrar(d, recorte).plantios
  const talhao = (id: string) => d.talhoes.find((t) => t.id === id)?.nome ?? "Talhão apagado"
  return (
    <Pagina titulo="Estágio da lavoura" comRecorte>
      {!plantios.length && (
        <Vazio icone={SproutIcon} titulo="Nenhum plantio nesta safra" texto="O acompanhamento começa quando o plantio do talhão é lançado.">
          <BotaoLink para="/plantios/novo">
            Lançar plantio
          </BotaoLink>
        </Vazio>
      )}
      <div className="grid items-start gap-4 @5xl/app:grid-cols-2">
        {plantios.map((p) => {
          const atual = estagioAtual(d, p.id)
          const registros = d.acompanhamentos.filter((a) => a.plantio_id === p.id).sort((a, b) => b.data.localeCompare(a.data))
          const dias = diasEntre(p.data_plantio, hoje())
          return (
            <Card key={p.id}>
              <CardHeader>
                <CardTitle>{talhao(p.talhao_id)}</CardTitle>
                <CardDescription>
                  {p.cultivar}
                  {dias >= 0 && `, ${plural(dias, "dia", "dias")} desde o plantio`}
                </CardDescription>
              </CardHeader>
              <CardContent className="flex flex-col gap-4">
                <div>
                  <TrilhaDaLavoura atual={atual} plantioId={p.id} registros={registros} />
                  <p className="mt-2 font-semibold">{atual ? ESTAGIOS[atual] : "Nenhum estágio registrado"}</p>
                </div>
                <BotaoLink variant="outline" para={`/lavoura/novo?plantio=${p.id}`}>
                  <HugeiconsIcon icon={Add01Icon} strokeWidth={2} data-icon="inline-start" aria-hidden="true" />
                  Registrar estágio
                </BotaoLink>
                {registros.length > 0 && (
                  <ul className="-mx-(--card-spacing) -mb-(--card-spacing) divide-y border-t">
                    {registros.map((a) => (
                      <li key={a.id} className="relative px-(--card-spacing) py-3 leading-snug active:bg-secondary @5xl/app:hover:bg-secondary/60">
                        <div className="flex flex-wrap items-start justify-between gap-x-3 gap-y-1">
                          <Link para={`/lavoura/${a.id}`} className="font-semibold after:absolute after:inset-0">
                            {ESTAGIOS[a.estagio]}
                          </Link>
                          <span className="flex items-center gap-2 text-muted-foreground tabular-nums">
                            {dataBR(a.data)}
                            <Pendencia chave={`acompanhamentos/${a.id}`} />
                          </span>
                        </div>
                        {a.ocorrencia && (
                          <p className="mt-1 flex flex-wrap gap-1">
                            {[a.ocorrencia, ...a.outras_ocorrencias].map((o) => (
                              <Badge key={o} variant="warning">
                                {OCORRENCIAS[o]}
                              </Badge>
                            ))}
                          </p>
                        )}
                        {a.observacoes && <p className="mt-1 break-words">{a.observacoes}</p>}
                        {a.fotos.length > 0 && (
                          <div className="mt-2 flex flex-wrap gap-2">
                            <Fotos caminhos={a.fotos} texto={textoDaOcorrencia(d, a)} />
                          </div>
                        )}
                        {a.ocorrencia && (
                          <Button size="sm" variant="secondary" className="relative z-10 mt-2" onClick={() => void enviarPeloWhatsApp(textoDaOcorrencia(d, a), a.fotos)}>
                            <HugeiconsIcon icon={WhatsappIcon} strokeWidth={2} data-icon="inline-start" aria-hidden="true" />
                            Enviar ao agrônomo
                          </Button>
                        )}
                      </li>
                    ))}
                  </ul>
                )}
              </CardContent>
            </Card>
          )
        })}
      </div>
    </Pagina>
  )
}

const DESENHOS = Object.fromEntries(ORDEM_ESTAGIOS.map((e) => [e, <PeDeMilho key={e} estagio={e} className="size-16" />]))

export function FormularioAcompanhamento({ id }: { id?: string }) {
  const d = useDados()
  const { recorte } = useRecorte()
  const registro = d.acompanhamentos.find((a) => a.id === id)
  const daSafra = filtrar(d, recorte).plantios
  // Ao editar, o plantio pode ser de outra safra e precisa continuar na lista.
  const plantios = d.plantios.filter((p) => daSafra.includes(p) || p.id === registro?.plantio_id)
  const pedido = new URLSearchParams(location.search).get("plantio")
  const inicial = plantios.find((p) => p.id === pedido)?.id ?? (plantios.length === 1 ? plantios[0].id : "")
  const proximo = (plantioId: string) => {
    const atual = estagioAtual(d, plantioId)
    return ORDEM_ESTAGIOS[Math.min(atual ? ORDEM_ESTAGIOS.indexOf(atual) + 1 : 0, 6)]
  }

  if (!id && !plantios.length)
    return (
      <Pagina titulo="Novo estágio" voltarPara="/lavoura" estreita>
        <Vazio icone={SproutIcon} titulo="Nenhum plantio nesta safra" texto="Lance primeiro o plantio do talhão que você quer acompanhar.">
          <BotaoLink para="/plantios/novo">
            Lançar plantio
          </BotaoLink>
        </Vazio>
      </Pagina>
    )
  return (
    <TelaDeRegistro
      tabela="acompanhamentos"
      id={id}
      nome="estágio"
      genero="o"
      voltarPara="/lavoura"
      comFotos
      padrao={{ plantio_id: inicial, estagio: inicial && proximo(inicial), data: hoje() }}
      campos={(v) => [
        {
          nome: "plantio_id", rotulo: "Plantio", tipo: "escolha", obrigatorio: true,
          opcoes: plantios.map((p) => {
            const safra = d.safras.find((s) => s.id === p.safra_id)
            return { valor: p.id, rotulo: `${d.talhoes.find((t) => t.id === p.talhao_id)?.nome ?? "Talhão"}, ${p.cultivar}`, grupo: safra && nomeDaSafra(safra) }
          }),
        },
        { nome: "estagio", rotulo: "Como a lavoura está", tipo: "botoes", obrigatorio: true, opcoes: ORDEM_ESTAGIOS.map((e) => ({ valor: e, rotulo: ESTAGIOS[e], detalhe: SIGLAS_ESTAGIOS[e] })) },
        { nome: "data", rotulo: "Data", tipo: "data", obrigatorio: true, meia: true },
        { nome: "ocorrencia", rotulo: "Ocorrência", tipo: "escolha", opcoes: opcoesDe(OCORRENCIAS), vazio: "Nenhuma", meia: true },
        { nome: "outras_ocorrencias", rotulo: "Viu mais alguma coisa?", tipo: "varios", opcoes: opcoesDe(OCORRENCIAS).filter((o) => o.valor !== v.ocorrencia), oculto: !v.ocorrencia },
        { nome: "observacoes", rotulo: "Observações", tipo: "longo" },
      ]}
      deLinha={(a) => ({ outras_ocorrencias: a.outras_ocorrencias.join(",") })}
      paraLinha={(l) => ({ ...l, outras_ocorrencias: lerVarios(l.outras_ocorrencias).filter((o) => o !== l.ocorrencia) })}
      aoMudar={(v, nome) => (nome === "plantio_id" && v.plantio_id ? { estagio: proximo(v.plantio_id) } : undefined)}
      conferir={(l) => {
        const plantio = d.plantios.find((p) => p.id === l.plantio_id)
        return {
          data:
            String(l.data) > hoje() ? "Esta data ainda não chegou."
            : plantio && String(l.data) < plantio.data_plantio ? `Precisa ser depois do plantio, feito em ${dataBR(plantio.data_plantio)}.`
            : undefined,
        }
      }}
      icones={{ estagio: DESENHOS }}
    />
  )
}
