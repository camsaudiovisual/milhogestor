import { useState } from "react"
import { HugeiconsIcon } from "@hugeicons/react"
import { Add01Icon, ArrowRight01Icon, BarnsIcon, Coins01Icon, CrownIcon, PencilEdit01Icon, Plant03Icon } from "@hugeicons/core-free-icons"
import { cn } from "cn"
import { Detalhes } from "@/components/detalhes"
import { Pendencia } from "@/components/envio"
import { EspigaIcon, SementesIcon } from "@/components/icones"
import { ICONES_DIARIO } from "@/components/icones-diario"
import { Vazio } from "@/components/lista"
import { Pagina } from "@/components/pagina"
import { PeDeMilho, TrilhaDaLavoura } from "@/components/planta"
import { NaoEncontrado, TelaDeRegistro } from "@/components/registro"
import { Fotos } from "@/components/visor"
import { BotaoLink } from "@/components/botao-link"
import { Button } from "@/components/ui/button"
import { Card, CardAction, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { useDados } from "@/dados/armazem"
import { useRecorte } from "@/dados/recorte"
import { chuvaPorTalhao, custoPorTalhao, estagioAtual, linhaDoTempo, ordemDaSafra, planoAtual, porSafraETalhao, resumo } from "@/dominio/calculos"
import { dataBR, dinheiro, numero, plural, porcento } from "@/dominio/formato"
import { opcoesDe } from "@/dominio/formulario"
import { ESTAGIOS, nomeDaSafra, SOLOS, UFS } from "@/dominio/listas"
import { Link } from "@/lib/rotas"

const ha = (v: number) => `${numero(v)} ha`

export function Fazendas() {
  const { fazendas, talhoes } = useDados()
  const nova = (
    <BotaoLink para="/fazendas/nova">
      <HugeiconsIcon icon={Add01Icon} strokeWidth={2} data-icon="inline-start" aria-hidden="true" />
      Nova fazenda
    </BotaoLink>
  )
  return (
    <Pagina titulo="Fazendas e talhões" acao={fazendas.length > 0 && nova}>
      {!fazendas.length && (
        <Vazio icone={BarnsIcon} titulo="Cadastre sua primeira fazenda" texto="Depois divida a área em talhões. Tudo no app parte deles.">
          {nova}
        </Vazio>
      )}
      <div className="grid gap-4 @5xl/app:grid-cols-2">
        {fazendas.map((f) => {
          const dela = talhoes.filter((t) => t.fazenda_id === f.id).sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR", { numeric: true }))
          return (
            <Card key={f.id} className="gap-3">
              <CardHeader>
                <CardTitle className="flex items-center gap-2 text-xl">
                  {f.nome}
                  <Pendencia chave={`fazendas/${f.id}`} />
                </CardTitle>
                <CardDescription>
                  {f.municipio}, {f.uf}
                </CardDescription>
                <CardAction>
                  <BotaoLink variant="ghost" size="icon" para={`/fazendas/${f.id}`} aria-label={`Editar ${f.nome}`}>
                    <HugeiconsIcon icon={PencilEdit01Icon} strokeWidth={2} aria-hidden="true" />
                  </BotaoLink>
                </CardAction>
              </CardHeader>
              <CardContent className="flex flex-1 flex-col gap-3">
                <p>
                  <strong className="tabular-nums">{ha(f.area_total_ha)}</strong> no total, {plural(dela.length, "talhão", "talhões")} somando{" "}
                  {ha(dela.reduce((s, t) => s + t.area_ha, 0))}
                </p>
                <ul className="-mx-(--card-spacing) divide-y border-y">
                  {dela.map((t) => (
                    <li key={t.id}>
                      <Link para={`/talhoes/${t.id}`} className="flex min-h-14 items-center gap-3 px-(--card-spacing) py-2 active:bg-secondary @5xl/app:hover:bg-secondary/60">
                        <span className="min-w-0 flex-1 leading-snug">
                          <span className="block font-semibold break-words">{t.nome}</span>
                          {t.tipo_solo && <span className="text-muted-foreground">Solo: {SOLOS[t.tipo_solo].toLowerCase()}</span>}
                        </span>
                        <Pendencia chave={`talhoes/${t.id}`} />
                        <span className="font-semibold tabular-nums">{ha(t.area_ha)}</span>
                        <HugeiconsIcon icon={ArrowRight01Icon} strokeWidth={2} className="size-5 text-muted-foreground" aria-hidden="true" />
                      </Link>
                    </li>
                  ))}
                </ul>
                <BotaoLink variant="outline" className="mt-auto" para={`/talhoes/novo?fazenda=${f.id}`}>
                  <HugeiconsIcon icon={Add01Icon} strokeWidth={2} data-icon="inline-start" aria-hidden="true" />
                  Novo talhão
                </BotaoLink>
              </CardContent>
            </Card>
          )
        })}
      </div>
    </Pagina>
  )
}

/** Avisa antes de a pessoa preencher um cadastro que o servidor recusaria. */
function LimiteDoPlano({ titulo, texto }: { titulo: string; texto: string }) {
  return (
    <Pagina titulo={titulo} voltarPara="/fazendas" estreita>
      <Vazio icone={CrownIcon} titulo="Você chegou ao limite do seu plano" texto={texto}>
        <BotaoLink para="/plano">Ver meu plano</BotaoLink>
      </Vazio>
    </Pagina>
  )
}

export function FormularioFazenda({ id }: { id?: string }) {
  const d = useDados()
  const { fazendas, talhoes } = d
  const plano = planoAtual(d)
  if (!id && plano?.max_fazendas != null && fazendas.length >= plano.max_fazendas)
    return <LimiteDoPlano titulo="Nova fazenda" texto={`O plano ${plano.nome} tem até ${plural(plano.max_fazendas, "fazenda", "fazendas")}.`} />
  return (
    <TelaDeRegistro
      tabela="fazendas"
      id={id}
      nome="fazenda"
      genero="a"
      voltarPara="/fazendas"
      padrao={{}}
      campos={() => [
        { nome: "nome", rotulo: "Nome da fazenda", tipo: "texto", obrigatorio: true },
        { nome: "municipio", rotulo: "Município", tipo: "texto", obrigatorio: true, meia: true },
        { nome: "uf", rotulo: "Estado", tipo: "escolha", obrigatorio: true, opcoes: UFS.map((uf) => ({ valor: uf, rotulo: uf })), meia: true },
        { nome: "area_total_ha", rotulo: "Área total", tipo: "numero", obrigatorio: true, positivo: true, unidade: "ha" },
        { nome: "observacoes", rotulo: "Observações", tipo: "longo" },
      ]}
      conferir={(lido) => {
        const usada = talhoes.filter((t) => t.fazenda_id === id).reduce((s, t) => s + t.area_ha, 0)
        return { area_total_ha: Number(lido.area_total_ha) < usada ? `Os talhões desta fazenda já somam ${ha(usada)}.` : undefined }
      }}
    />
  )
}

export function FormularioTalhao({ id }: { id?: string }) {
  const d = useDados()
  const { fazendas, talhoes, despesas } = d
  const plano = planoAtual(d)
  const fazenda = new URLSearchParams(location.search).get("fazenda") ?? (fazendas.length === 1 ? fazendas[0].id : "")
  /** Área da fazenda que ainda não está em nenhum outro talhão. */
  const livre = (fazendaId: unknown) => {
    const f = fazendas.find((x) => x.id === fazendaId)
    return f && Math.round((f.area_total_ha - talhoes.filter((t) => t.fazenda_id === f.id && t.id !== id).reduce((s, t) => s + t.area_ha, 0)) * 100) / 100
  }
  if (!id && plano?.max_talhoes != null && talhoes.length >= plano.max_talhoes)
    return <LimiteDoPlano titulo="Novo talhão" texto={`O plano ${plano.nome} tem até ${plural(plano.max_talhoes, "talhão", "talhões")}.`} />
  return (
    <TelaDeRegistro
      tabela="talhoes"
      id={id}
      nome="talhão"
      genero="o"
      voltarPara="/fazendas"
      aoApagarIrPara="/fazendas"
      padrao={{ fazenda_id: fazenda }}
      campos={(v) => {
        const resta = livre(v.fazenda_id)
        return [
          { nome: "fazenda_id", rotulo: "Fazenda", tipo: "escolha", obrigatorio: true, opcoes: fazendas.map((f) => ({ valor: f.id, rotulo: f.nome })) },
          { nome: "nome", rotulo: "Nome ou número do talhão", tipo: "texto", obrigatorio: true, meia: true },
          { nome: "area_ha", rotulo: "Área", tipo: "numero", obrigatorio: true, positivo: true, unidade: "ha", meia: true, ajuda: resta === undefined ? undefined : `Área livre na fazenda: ${ha(resta)}.` },
          { nome: "tipo_solo", rotulo: "Tipo de solo", tipo: "escolha", opcoes: opcoesDe(SOLOS) },
          { nome: "historico", rotulo: "Histórico de uso", tipo: "longo", ajuda: "O que já foi plantado aqui antes, como soja, pasto ou milho. Os plantios lançados no app entram sozinhos." },
          { nome: "observacoes", rotulo: "Observações", tipo: "longo" },
        ]
      }}
      conferir={(lido, linha) => {
        const resta = livre(lido.fazenda_id)
        const mudouDeFazenda = linha && lido.fazenda_id !== linha.fazenda_id
        return {
          fazenda_id: mudouDeFazenda && despesas.some((x) => x.talhao_id === id) ? "Este talhão já tem despesas lançadas e não pode mudar de fazenda." : undefined,
          area_ha: resta !== undefined && Number(lido.area_ha) > resta ? `Passa da área da fazenda. Restam ${ha(resta)}.` : undefined,
        }
      }}
    />
  )
}

const ICONES_DO_TEMPO = { ...ICONES_DIARIO, plantio: SementesIcon, colheita: EspigaIcon, estagio: Plant03Icon, despesa: Coins01Icon }
const POR_VEZ = 12

function LinhaDoTempo({ id, nome }: { id: string; nome: string }) {
  const marcos = linhaDoTempo(useDados(), id)
  const [limite, setLimite] = useState(POR_VEZ)
  return (
    <Card>
      <CardHeader>
        <CardTitle>Linha do tempo</CardTitle>
      </CardHeader>
      <CardContent>
        {!marcos.length && <p className="text-muted-foreground">O que você registrar neste talhão aparece aqui, por data.</p>}
        <ol className="linha-do-tempo">
          {marcos.slice(0, limite).map((m) => (
            <li key={m.id} className="relative flex gap-3 pb-4 last:pb-0">
              <span className="relative grid size-9 shrink-0 place-items-center rounded-full bg-secondary text-primary ring-4 ring-card">
                <HugeiconsIcon icon={ICONES_DO_TEMPO[m.tipo]} strokeWidth={2} className="size-5" aria-hidden="true" />
              </span>
              <div className="min-w-0 flex-1 leading-snug">
                <Link para={m.rota} className="block min-h-9 after:absolute after:inset-0">
                  <span className="block font-semibold break-words">{m.titulo}</span>
                  <span className="text-muted-foreground tabular-nums">{[dataBR(m.data), m.detalhe].filter(Boolean).join(", ")}</span>
                </Link>
                {m.fotos.length > 0 && (
                  <div className="mt-2 flex gap-2">
                    <Fotos caminhos={m.fotos} mostrar={3} texto={`${m.titulo}, ${nome}, ${dataBR(m.data)}`} />
                  </div>
                )}
              </div>
            </li>
          ))}
        </ol>
        {marcos.length > limite && (
          <Button variant="outline" className="mt-4 w-full" onClick={() => setLimite(limite + POR_VEZ)}>
            Mostrar mais
          </Button>
        )}
      </CardContent>
    </Card>
  )
}

/** Tudo sobre um talhão: como está a lavoura, quanto custou, o que aconteceu e o histórico de uso. */
export function DetalheDoTalhao({ id }: { id: string }) {
  const d = useDados()
  const { safra } = useRecorte()
  const t = d.talhoes.find((x) => x.id === id)
  if (!t) return <NaoEncontrado voltarPara="/fazendas" />
  const fazenda = d.fazendas.find((f) => f.id === t.fazenda_id)
  const usos = porSafraETalhao(d.plantios.filter((p) => p.talhao_id === id), d.colheitas.filter((c) => c.talhao_id === id))
    .map((u) => ({ ...u, safra: d.safras.find((s) => s.id === u.safraId) }))
    .sort((a, b) => (b.safra ? ordemDaSafra(b.safra) : "").localeCompare(a.safra ? ordemDaSafra(a.safra) : ""))
  const recorte = { safraId: safra?.id ?? null, fazendaId: t.fazenda_id }
  const atual = usos.find((u) => u.safraId === safra?.id)
  const plantio = atual?.plantios.reduce((u, p) => (p.data_plantio > u.data_plantio ? p : u), atual.plantios[0])
  const estagio = plantio && estagioAtual(d, plantio.id)
  const custo = custoPorTalhao(d, recorte).find((c) => c.talhao?.id === id)?.porHa
  const media = resumo(d, recorte).custoPorHa
  const diferenca = custo != null && media ? custo / media - 1 : 0
  const chuva = chuvaPorTalhao(d, recorte).find((c) => c.talhao.id === id)
  const capa = linhaDoTempo(d, id).find((m) => m.fotos.length)
  return (
    <Pagina
      titulo={t.nome}
      voltarPara="/fazendas"
      acao={
        <BotaoLink variant="outline" para={`/talhoes/${id}/editar`}>
          <HugeiconsIcon icon={PencilEdit01Icon} strokeWidth={2} data-icon="inline-start" aria-hidden="true" />
          Editar talhão
        </BotaoLink>
      }
    >
      <div className="grid items-start gap-4 @5xl/app:grid-cols-2">
        <div className="flex min-w-0 flex-col gap-4">
          <Card className={capa && "overflow-hidden pt-0"}>
            {capa && (
              <figure className="*:first:w-full">
                <Fotos caminhos={capa.fotos} mostrar={1} texto={`${capa.titulo}, ${t.nome}, ${dataBR(capa.data)}`} className="h-52 w-full rounded-none" />
                <figcaption className="px-(--card-spacing) pt-2 text-sm text-muted-foreground">{capa.titulo}, {dataBR(capa.data)}</figcaption>
              </figure>
            )}
            <CardContent>
              <Detalhes
                itens={[
                  ["Fazenda", fazenda?.nome ?? "Apagada"],
                  ["Área", ha(t.area_ha)],
                  ["Tipo de solo", t.tipo_solo ? SOLOS[t.tipo_solo] : "Não informado"],
                ]}
              />
              {t.observacoes && <p className="mt-4 border-t pt-4 break-words whitespace-pre-line">{t.observacoes}</p>}
            </CardContent>
          </Card>
          {safra && (
            <Card>
              <CardHeader>
                <CardTitle>{nomeDaSafra(safra)}</CardTitle>
                {plantio && <CardDescription>{plantio.cultivar}, plantado em {dataBR(plantio.data_plantio)}</CardDescription>}
              </CardHeader>
              <CardContent className="flex flex-col gap-4">
                {plantio ? (
                  <div>
                    <TrilhaDaLavoura atual={estagio ?? null} plantioId={plantio.id} registros={d.acompanhamentos} />
                    <p className="mt-2 font-semibold">{estagio ? ESTAGIOS[estagio] : "Nenhum estágio registrado"}</p>
                  </div>
                ) : (
                  <BotaoLink variant="outline" para={`/plantios/novo?talhao=${id}`}>Lançar plantio</BotaoLink>
                )}
                <Detalhes
                  itens={[
                    ["Chuva acumulada", chuva ? `${numero(chuva.mm, 1)} mm` : "Sem registro"],
                    ["Custo por hectare", custo == null ? "Sem gastos" : (
                      <>
                        {dinheiro(custo)}
                        {Math.abs(diferenca) >= 0.005 && (
                          <span className={cn("block text-sm font-medium", diferenca > 0 ? "text-destructive" : "text-primary")}>
                            {porcento(Math.abs(diferenca))} {diferenca > 0 ? "acima" : "abaixo"} da média da fazenda
                          </span>
                        )}
                      </>
                    )],
                    ...(atual?.produtividade != null ? [["Produtividade", `${numero(atual.produtividade, 1)} sc/ha`] as [string, string]] : []),
                  ]}
                />
              </CardContent>
            </Card>
          )}
        <Card>
          <CardHeader>
            <CardTitle>Histórico de uso</CardTitle>
          </CardHeader>
          <CardContent>
            {!usos.length && !t.historico && <p className="text-muted-foreground">Nenhum plantio lançado neste talhão.</p>}
            <ul className="flex flex-col divide-y">
              {usos.map((u) => {
                const estagio = u.plantios[0] && estagioAtual(d, u.plantios[0].id)
                return (
                  <li key={u.safraId} className="flex gap-3 py-3 first:pt-0">
                    <PeDeMilho estagio={u.colheitas.length ? "colheita" : (estagio ?? "emergencia")} className="h-14 w-10 shrink-0" />
                    <div className="min-w-0 leading-snug">
                      <p className="font-semibold">{u.safra ? nomeDaSafra(u.safra) : "Safra apagada"}</p>
                      {u.plantios.map((p) => (
                        <Link key={p.id} para={`/plantios/${p.id}`} className="flex min-h-11 flex-wrap items-center gap-x-1">
                          <span className="font-medium text-primary underline underline-offset-4">{p.cultivar}</span>
                          <span>
                            {ha(p.area_plantada_ha)}, plantado em {dataBR(p.data_plantio)}
                          </span>
                        </Link>
                      ))}
                      <p className="text-muted-foreground">
                        {u.produtividade != null ? `Colheu ${numero(u.produtividade, 1)} sc/ha` : estagio ? ESTAGIOS[estagio] : "Sem acompanhamento lançado"}
                      </p>
                    </div>
                  </li>
                )
              })}
            </ul>
            {t.historico && <p className="mt-3 border-t pt-3 break-words whitespace-pre-line">{t.historico}</p>}
          </CardContent>
        </Card>
        </div>
        <LinhaDoTempo id={id} nome={t.nome} />
      </div>
    </Pagina>
  )
}
