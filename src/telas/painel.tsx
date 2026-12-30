import { DEMO } from "@/lib/rotas"
import { lerSimulacao } from "@/lib/simulacao"
import type { ReactNode } from "react"
import { HugeiconsIcon } from "@hugeicons/react"
import {
  Alert02Icon,
  ArrowRight01Icon,
  CheckmarkCircle02Icon,
  Coins01Icon,
  InformationCircleIcon,
  WhatsappIcon,
} from "@hugeicons/core-free-icons"
import { cn } from "cn"
import { Barras, GraficoAcumulado, Segmentos } from "@/components/graficos"
import { ICONES_DIARIO } from "@/components/icones-diario"
import { LevarRegistros } from "@/components/levar-registros"
import { Milharal } from "@/components/milharal"
import { Pagina } from "@/components/pagina"
import { TrilhaDaLavoura } from "@/components/planta"
import { Button } from "@/components/ui/button"
import { BotaoLink } from "@/components/botao-link"
import {
  Card,
  CardAction,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import { enviarPeloWhatsApp, marcarComoFeita } from "@/dados/acoes"
import { useDados } from "@/dados/armazem"
import { useRecorte } from "@/dados/recorte"
import {
  alertas,
  estagioAtual,
  evolucao,
  filtrar,
  gastosPorCategoria,
  proximasAtividades,
  resumo,
} from "@/dominio/calculos"
import type { Alerta } from "@/dominio/calculos"
import {
  atraso,
  diaMes,
  dinheiro,
  numero,
  plural,
  porcento,
  quando,
} from "@/dominio/formato"
import { textoDoResumo } from "@/dominio/envios"
import { CATEGORIAS_DESPESA, ESTAGIOS } from "@/dominio/listas"
import type { TipoDiario } from "@/dominio/tipos"
import { useTelaLarga } from "@/lib/hooks"
import { enderecoDe, Link } from "@/lib/rotas"
import { COMERCIAL } from "@/lib/distribuicao"
import { CartaoDoTempo, PedirLocalizacao } from "./tempo"
import {
  FaltaParaEstimar,
  receitaPrevista,
  Resultado,
  Valor,
} from "./financeiro"

function Secao({
  titulo,
  rota,
  verTudo,
  className,
  children,
}: {
  titulo: string
  rota?: string
  verTudo?: string
  className?: string
  children: ReactNode
}) {
  return (
    <Card className={cn("gap-3", className)}>
      <CardHeader>
        <CardTitle>{titulo}</CardTitle>
        {rota && (
          <CardAction>
            <Link
              para={rota}
              className="-my-2.5 flex min-h-11 items-center gap-1 text-sm font-bold text-primary underline-offset-4 hover:underline"
            >
              {verTudo}
              <HugeiconsIcon
                icon={ArrowRight01Icon}
                strokeWidth={2}
                className="size-5"
                aria-hidden="true"
              />
            </Link>
          </CardAction>
        )}
      </CardHeader>
      <CardContent>{children}</CardContent>
    </Card>
  )
}

const ALERTA = {
  grave: { icone: Alert02Icon, cor: "bg-destructive text-card" },
  atencao: { icone: Alert02Icon, cor: "bg-milho-claro text-foreground" },
  lembrete: { icone: InformationCircleIcon, cor: "bg-secondary text-primary" },
}

// Na demonstração, abra a lista correspondente, sem oferecer edição do registro.
function consultaDoAlerta(rota: string) {
  if (rota.startsWith("/despesas/")) return "/financeiro"
  if (rota === "/plano") return "/alertas"
  return `/${rota.split("/")[1]}`
}

export function ListaDeAlertas({ itens }: { itens: Alerta[] }) {
  return (
    <ul className="avisos-painel -mx-(--card-spacing) divide-y">
      {itens.map((a) => (
        <li key={a.id}>
          <Link
            para={DEMO ? consultaDoAlerta(a.rota) : a.rota}
            className="flex min-h-14 items-center gap-3 px-(--card-spacing) py-2.5 leading-snug active:bg-secondary @5xl/app:hover:bg-secondary/60"
          >
            <span
              className={cn(
                "grid size-9 shrink-0 place-items-center rounded-full",
                ALERTA[a.nivel].cor
              )}
            >
              <HugeiconsIcon
                icon={ALERTA[a.nivel].icone}
                strokeWidth={2}
                className="size-5"
                aria-hidden="true"
              />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block font-semibold break-words">
                {a.titulo}
              </span>
              <span className="text-muted-foreground">{a.texto}</span>
            </span>
            <HugeiconsIcon
              icon={ArrowRight01Icon}
              strokeWidth={2}
              className="size-5 shrink-0 text-muted-foreground"
              aria-hidden="true"
            />
          </Link>
        </li>
      ))}
    </ul>
  )
}

/** Guia de quem está começando. Some quando os quatro passos estão feitos. */
function PrimeirosPassos() {
  const d = useDados()
  const passos = [
    {
      feito: d.fazendas.length > 0,
      titulo: "Cadastre a fazenda",
      texto: "Nome, município e área",
      rota: "/fazendas/nova",
      lista: "/fazendas",
    },
    {
      feito: d.talhoes.length > 0,
      titulo: "Divida em talhões",
      texto: "Cada pedaço da área, com o tamanho",
      rota: "/talhoes/novo",
      lista: "/fazendas",
    },
    {
      feito: d.safras.length > 0,
      titulo: "Crie a safra",
      texto: "Verão, safrinha ou inverno",
      rota: "/safras/nova",
      lista: "/safras",
    },
    {
      feito: d.plantios.length > 0,
      titulo: "Lance o primeiro plantio",
      texto: "Talhão, data e cultivar",
      rota: "/plantios/novo",
      lista: "/plantios",
    },
  ]
  const atual = passos.findIndex((p) => !p.feito)
  // No celular, depois do primeiro passo, dê espaço à próxima ação acima do aviso de sucesso.
  const emAndamento = d.fazendas.length > 0
  return (
    <Card className="overflow-hidden pt-0 @5xl/app:grid @5xl/app:grid-cols-2 @5xl/app:gap-0 @5xl/app:py-0">
      <img
        src={enderecoDe("/fotos/plantio.webp")}
        alt=""
        width={900}
        height={428}
        className={cn(
          "h-[clamp(6rem,38vw,14rem)] w-full object-cover @max-[23rem]/tela:h-[29vw] @5xl/app:h-full",
          emAndamento && "@max-5xl/app:hidden"
        )}
      />
      <CardContent className="@5xl/app:py-6">
        <div className={emAndamento ? "@max-5xl/app:hidden" : undefined}>
          <h2 className="max-w-xl text-xl leading-tight font-bold tracking-tight text-titulo @5xl/app:text-2xl">
            Saiba quanto custa cada saca
          </h2>
          <p className="mt-1.5 max-w-xl text-sm text-muted-foreground @5xl/app:text-base">
            O MilhoGestor junta o diário, os insumos, os gastos e a colheita,
            mesmo sem sinal, e calcula o resultado da safra.
          </p>
        </div>
        <div className="mt-6 flex flex-wrap items-center justify-between gap-2">
          <CardTitle className="text-xl">Comece por aqui</CardTitle>
          <span className="text-sm font-semibold text-primary">
            {passos.filter((p) => p.feito).length} de {passos.length} concluídos
          </span>
        </div>
        {!d.fazendas.length && !DEMO && lerSimulacao() && (
          <BotaoLink para="/comecar?simulacao=1" className="mt-3 w-full">Usar simulação</BotaoLink>
        )}
        {!d.fazendas.length && (
          <BotaoLink
            para="/comecar"
            variant="secondary"
            className="mt-3 w-full"
          >
            Cadastrar fazenda, talhões e safra
          </BotaoLink>
        )}
        <ol className="passos mt-3">
          {passos.map((p, i) => (
            <li
              key={p.rota}
              aria-current={i === atual ? "step" : undefined}
              className="relative flex min-h-12 items-center gap-3 py-1 leading-snug @5xl/app:min-h-16 @5xl/app:py-2"
            >
              <span
                className={cn(
                  "relative grid size-8 shrink-0 place-items-center rounded-full font-bold ring-4 ring-card",
                  p.feito
                    ? "bg-secondary text-primary"
                    : i === atual
                      ? "bg-milho text-tinta"
                      : "bg-muted text-muted-foreground"
                )}
              >
                {p.feito ? (
                  <HugeiconsIcon
                    icon={CheckmarkCircle02Icon}
                    strokeWidth={2}
                    className="size-5"
                    aria-label="Feito"
                  />
                ) : (
                  i + 1
                )}
              </span>
              <span className="min-w-0 flex-1">
                {p.feito ? (
                  <Link
                    para={p.lista}
                    className="flex min-h-11 items-center font-semibold text-muted-foreground underline underline-offset-4"
                  >
                    {p.titulo}
                  </Link>
                ) : (
                  <>
                    <span className="block font-bold">{p.titulo}</span>
                    <span className="text-[0.9375rem] text-muted-foreground">
                      {p.texto}
                    </span>
                  </>
                )}
              </span>
              {i === atual && (
                <BotaoLink
                  para={p.rota}
                  aria-label={p.titulo}
                  className="px-3.5"
                >
                  Começar
                </BotaoLink>
              )}
            </li>
          ))}
        </ol>
      </CardContent>
    </Card>
  )
}

const ATALHOS: { tipo: TipoDiario; nome: string }[] = [
  { tipo: "chuva", nome: "Chuva" },
  { tipo: "defensivo", nome: "Defensivo" },
  { tipo: "adubacao", nome: "Adubação" },
]

/** Um número do resumo da safra, com o nome em cima. */
function Indicador({
  nome,
  valor,
  unidade,
  complemento,
  className,
}: {
  nome: string
  valor: string
  unidade?: string
  complemento?: string
  className?: string
}) {
  return (
    <div className={cn("flex min-w-0 flex-col justify-between", className)}>
      <dt className="text-[0.9375rem] leading-tight text-muted-foreground">
        {nome}
      </dt>
      <dd className="mt-1 text-2xl leading-tight font-bold tracking-tight break-words tabular-nums">
        {valor}
        {unidade && (
          <span className="text-sm font-normal tracking-normal text-muted-foreground">
            {" "}
            {unidade}
          </span>
        )}
        {complemento && (
          <span className="block text-sm font-normal text-muted-foreground">
            {complemento}
          </span>
        )}
      </dd>
    </div>
  )
}

export function Painel() {
  const d = useDados()
  const larga = useTelaLarga()
  const { safra, fazenda, recorte } = useRecorte()
  const r = resumo(d, recorte)
  const { plantios } = filtrar(d, recorte)
  const avisos = alertas(d)
  const atividades = proximasAtividades(d, recorte)
  const pontos = evolucao(d, recorte)
  const talhao = (id: string) =>
    d.talhoes.find((t) => t.id === id)?.nome ?? "Talhão apagado"
  const comecando = !d.plantios.length

  const atalhos = d.talhoes.length > 0 && (
    <nav
      aria-label="Registrar"
      className="atalhos grid grid-cols-4 gap-1 @5xl/app:hidden"
    >
      {ATALHOS.map((a) => (
        <Atalho
          key={a.tipo}
          rota={`/diario/novo?tipo=${a.tipo}`}
          nome={a.nome}
          icone={ICONES_DIARIO[a.tipo]}
        />
      ))}
      <Atalho rota="/despesas/nova" nome="Despesa" icone={Coins01Icon} />
    </nav>
  )

  const fracaoColhida = r.areaPlantada > 0 ? r.areaColhida / r.areaPlantada : 0
  const progresso =
    fracaoColhida > 0 && fracaoColhida < 0.01
      ? "<1%"
      : fracaoColhida > 0.99 && fracaoColhida < 1
        ? ">99%"
        : porcento(fracaoColhida)

  const resultado = safra && (
    <Card className="resumo-safra gap-0 rounded-[1.75rem] pt-0">
      <CardContent className="saldo relative isolate overflow-hidden bg-mata py-4 text-white @5xl/app:py-6">
        <Milharal />
        <h2 className="text-[0.9375rem] leading-snug font-medium tracking-normal text-[#e1f0e6]">
          {r.resultadoEstimado != null
            ? "Resultado estimado da safra"
            : "Gastos acumulados na safra"}
        </h2>
        <p
          key={`${safra.id}-${fazenda?.id}`}
          className="valor-safra mt-1 leading-tight font-bold tracking-[-0.04em]"
        >
          {r.resultadoEstimado != null ? (
            <Resultado valor={r.resultadoEstimado} />
          ) : (
            <span className="tabular-nums">
              <Valor valor={r.gastos} />
            </span>
          )}
        </p>
      </CardContent>
      {r.custoPorSaca != null && (
        <Link
          para="/financeiro"
          className="flex min-h-12 flex-wrap items-center gap-x-3 gap-y-1 bg-secondary px-(--card-spacing) py-2 text-primary hover:underline focus-visible:-outline-offset-3"
        >
          <span className="min-w-0 flex-1 basis-32 text-sm font-semibold">
            {r.aColher > 0 ? "Custo estimado por saca" : "Custo por saca"}
          </span>
          <span className="flex min-w-0 items-center gap-1 text-lg font-bold tabular-nums">
            <span className="wrap-anywhere">{dinheiro(r.custoPorSaca)}</span>
            <HugeiconsIcon
              icon={ArrowRight01Icon}
              className="size-5 shrink-0"
              aria-hidden="true"
            />
          </span>
          {(r.pontoDeEquilibrio != null ||
            safra.preco_saca_previsto != null) && (
            <span className="w-full text-sm text-foreground tabular-nums">
              {safra.preco_saca_previsto != null &&
                `Preço previsto de ${dinheiro(safra.preco_saca_previsto)}. `}
              {r.pontoDeEquilibrio != null &&
                `Empata com ${numero(r.pontoDeEquilibrio, 1)} sc/ha.`}
            </span>
          )}
        </Link>
      )}
      <CardContent className="pt-(--card-spacing)">
        {r.areaPlantada > 0 && (
          <div className="mb-4">
            <p className="mb-2 flex flex-wrap justify-between gap-x-3 text-[0.9375rem] leading-tight">
              <span className="text-muted-foreground">
                Área colhida{" "}
                <strong className="ml-1 text-primary tabular-nums">
                  {progresso}
                </strong>
              </span>
              <span className="font-bold tabular-nums">
                {numero(r.areaColhida)} de {numero(r.areaPlantada)} ha
              </span>
            </p>
            <Segmentos parte={fracaoColhida} />
          </div>
        )}
        <FaltaParaEstimar r={r} safraId={safra.id} />
        <dl className="indicadores painel-metricas grid grid-cols-2 gap-2.5 not-first:mt-3 @5xl/app:grid-cols-3">
          <Indicador
            nome="Gastos acumulados"
            valor={dinheiro(r.gastos)}
            className="gastos-safra rounded-xl bg-muted/55 p-3"
          />
          <Indicador
            nome="Produção estimada"
            valor={
              r.producaoEstimada || r.areaColhida
                ? numero(r.producaoEstimada, 0)
                : "Sem estimativa"
            }
            unidade={r.producaoEstimada || r.areaColhida ? "sacas" : undefined}
            complemento={
              r.producaoEstimada && r.semEstimativa ? "parcial" : undefined
            }
            className="rounded-xl bg-muted/55 p-3"
          />
          <Indicador
            nome={
              r.produtividadeReal
                ? "Produtividade colhida"
                : "Produtividade esperada"
            }
            valor={
              r.produtividade == null
                ? "Sem estimativa"
                : numero(r.produtividade, 1)
            }
            unidade={r.produtividade == null ? undefined : "sc/ha"}
            className="rounded-xl bg-muted/55 p-3"
          />
        </dl>
        <p className="mt-4 text-[0.9375rem] text-muted-foreground tabular-nums">
          {numero(r.areaPlantada)} de {numero(r.areaTotal)} ha plantados ·{" "}
          {plural(r.talhoes, "talhão", "talhões")}
        </p>
        <Button
          variant="outline"
          className="mt-4 w-full"
          onClick={() => void enviarPeloWhatsApp(textoDoResumo(d, recorte))}
        >
          <HugeiconsIcon
            icon={WhatsappIcon}
            strokeWidth={2}
            data-icon="inline-start"
            aria-hidden="true"
          />
          Enviar resumo da safra
        </Button>
      </CardContent>
    </Card>
  )

  const limiteAlertas = larga
    ? 3
    : Math.max(1, avisos.slice(0, 3).filter((a) => a.nivel === "grave").length)
  const cartaoDeAlertas = avisos.length > 0 && (
    <Secao
      className="max-md:gap-1 max-md:pb-1"
      titulo="Alertas"
      rota={avisos.length > limiteAlertas ? "/alertas" : undefined}
      verTudo={`Ver os ${avisos.length}`}
    >
      <ListaDeAlertas itens={avisos.slice(0, limiteAlertas)} />
    </Secao>
  )

  const proximas = !comecando && (
    <Secao titulo="Próximas atividades" rota="/diario" verTudo="Diário">
      {!atividades.length && (
        <p className="text-muted-foreground">
          Nada planejado. No diário, marque "Ainda vou fazer" para ver a
          atividade aqui.
        </p>
      )}
      <ul className="divide-y">
        {atividades.slice(0, 4).map((a) => (
          <li
            key={a.id}
            className="flex flex-wrap items-center gap-2.5 py-3 leading-snug first:pt-0 last:pb-0"
          >
            <span
              className={cn(
                "w-12 shrink-0 rounded-xl py-1.5 text-center text-sm leading-none font-bold [&>:first-child]:text-xl [&>:first-child]:leading-tight",
                a.atrasada
                  ? "bg-destructive/10 text-destructive"
                  : "bg-secondary text-primary"
              )}
            >
              {diaMes(a.data)
                .split(" ")
                .map((x) => (
                  <span key={x} className="block">
                    {x}
                  </span>
                ))}
            </span>
            <Link
              para={
                a.tipo === "diario" ? `/diario/${a.id}` : `/plantios/${a.id}`
              }
              className="min-w-[min(100%,6rem)] flex-1 text-[0.9375rem] wrap-anywhere"
            >
              <span className="block text-base font-semibold">{a.titulo}</span>
              <span className="text-muted-foreground">
                {talhao(a.talhaoId)},{" "}
              </span>
              <span
                className={
                  a.atrasada
                    ? "font-medium text-destructive"
                    : "text-muted-foreground"
                }
              >
                {a.atrasada ? atraso(a.data) : quando(a.data)}
              </span>
            </Link>
            {DEMO ? null : a.tipo === "diario" ? (
              <Button
                size="sm"
                variant="secondary"
                aria-label={`Marcar feita: ${a.titulo}`}
                onClick={() =>
                  void marcarComoFeita(d.diario.find((x) => x.id === a.id)!)
                }
              >
                <HugeiconsIcon
                  icon={CheckmarkCircle02Icon}
                  strokeWidth={2}
                  data-icon="inline-start"
                  className="hidden sm:block"
                  aria-hidden="true"
                />
                Marcar feita
              </Button>
            ) : (
              <BotaoLink
                size="sm"
                variant="secondary"
                para={`/colheitas/nova?talhao=${a.talhaoId}`}
                aria-label={`Lançar colheita: ${talhao(a.talhaoId)}`}
              >
                Colher
              </BotaoLink>
            )}
          </li>
        ))}
      </ul>
    </Secao>
  )

  const estagios = plantios.length > 0 && (
    <Secao titulo="Estágio da lavoura" rota="/lavoura" verTudo="Ver tudo">
      <ul className="flex flex-col gap-5">
        {plantios.slice(0, 4).map((p) => {
          const estagio = estagioAtual(d, p.id)
          return (
            <li key={p.id}>
              <p className="mb-2 flex flex-wrap items-baseline justify-between gap-x-3">
                <span className="font-semibold">{talhao(p.talhao_id)}</span>
                <span className="ml-auto text-right text-muted-foreground">
                  {estagio ? ESTAGIOS[estagio] : "Sem registro"}
                </span>
              </p>
              <TrilhaDaLavoura
                atual={estagio}
                plantioId={p.id}
                registros={d.acompanhamentos}
              />
            </li>
          )
        })}
      </ul>
    </Secao>
  )

  const grafico = pontos.length > 0 && (
    <Secao
      titulo={
        pontos[pontos.length - 1].vendas > 0
          ? "Gastos e vendas na safra"
          : "Gastos na safra"
      }
    >
      <GraficoAcumulado pontos={pontos} previsto={receitaPrevista(r)} />
    </Secao>
  )

  const gastos = r.gastos > 0 && (
    <Secao
      titulo="Para onde foi o dinheiro"
      rota="/financeiro"
      verTudo="Financeiro"
    >
      <Barras
        cor="bg-terra"
        itens={gastosPorCategoria(d, recorte)
          .slice(0, 5)
          .map((g) => ({
            chave: g.categoria,
            rotulo: CATEGORIAS_DESPESA[g.categoria],
            valor: g.valor,
            texto: dinheiro(g.valor),
            detalhe: porcento(g.parte),
          }))}
      />
    </Secao>
  )

  const urgente = avisos[0]?.nivel === "grave"
  const coluna = "flex min-w-0 flex-col gap-4"
  return (
    <Pagina
      titulo={fazenda?.nome ?? "Início"}
      className="pagina-painel"
      comRecorte
      foto={comecando ? undefined : enderecoDe("/fotos/plantio.webp")}
    >
      <div className={coluna}>
        {!DEMO && !COMERCIAL && <PedirLocalizacao />}
        {!DEMO && <LevarRegistros adiavel />}
        {comecando && <PrimeirosPassos />}
        {larga ? (
          <div className="painel-grid grid items-start gap-4 @5xl/app:grid-cols-2">
            <div className={coluna}>
              {resultado}
              {estagios}
              {gastos}
            </div>
            <div className={coluna}>
              {!COMERCIAL && <CartaoDoTempo />}
              {cartaoDeAlertas}
              {proximas}
              {grafico}
            </div>
          </div>
        ) : (
          <>
            {urgente && cartaoDeAlertas}
            {!DEMO && atalhos}
            {!COMERCIAL && <CartaoDoTempo />}
            {resultado}
            {proximas}
            {!urgente && cartaoDeAlertas}
            {estagios}
            {grafico}
            {gastos}
          </>
        )}
      </div>
    </Pagina>
  )
}

function Atalho({
  rota,
  nome,
  icone,
}: {
  rota: string
  nome: string
  icone: typeof Coins01Icon
}) {
  return (
    <Link
      para={rota}
      className="atalho flex min-h-[4.5rem] flex-col items-center justify-center gap-1.5 text-sm font-semibold active:text-primary"
    >
      <span className="grid size-12 place-items-center rounded-2xl bg-secondary text-primary">
        <HugeiconsIcon
          icon={icone}
          strokeWidth={1.8}
          className="size-6"
          aria-hidden="true"
        />
      </span>
      {nome}
    </Link>
  )
}
