import { HugeiconsIcon } from "@hugeicons/react"
import { Add01Icon, ArrowRight01Icon, BarnsIcon, CrownIcon, PencilEdit01Icon } from "@hugeicons/core-free-icons"
import { Detalhes } from "@/components/detalhes"
import { Pendencia } from "@/components/envio"
import { Vazio } from "@/components/lista"
import { Pagina } from "@/components/pagina"
import { PeDeMilho } from "@/components/planta"
import { NaoEncontrado, TelaDeRegistro } from "@/components/registro"
import { BotaoLink } from "@/components/botao-link"
import { Card, CardAction, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { useDados } from "@/dados/armazem"
import { estagioAtual, ordemDaSafra, planoAtual, porSafraETalhao } from "@/dominio/calculos"
import { dataBR, numero, plural } from "@/dominio/formato"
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

/** Tudo sobre um talhão: dados, situação da lavoura e histórico de uso. */
export function DetalheDoTalhao({ id }: { id: string }) {
  const d = useDados()
  const t = d.talhoes.find((x) => x.id === id)
  if (!t) return <NaoEncontrado voltarPara="/fazendas" />
  const fazenda = d.fazendas.find((f) => f.id === t.fazenda_id)
  const usos = porSafraETalhao(d.plantios.filter((p) => p.talhao_id === id), d.colheitas.filter((c) => c.talhao_id === id))
    .map((u) => ({ ...u, safra: d.safras.find((s) => s.id === u.safraId) }))
    .sort((a, b) => (b.safra ? ordemDaSafra(b.safra) : "").localeCompare(a.safra ? ordemDaSafra(a.safra) : ""))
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
        <Card>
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
    </Pagina>
  )
}
