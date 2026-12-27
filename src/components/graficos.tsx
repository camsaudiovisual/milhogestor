import { useId, useState } from "react"
import type { KeyboardEvent, PointerEvent } from "react"
import { HugeiconsIcon } from "@hugeicons/react"
import { ArrowDown01Icon } from "@hugeicons/core-free-icons"
import { cn } from "cn"
import { aoAparecer } from "@/components/movimento"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { dataBR, diaMes, diasEntre, dinheiro, dinheiroCurto, somarDias } from "@/dominio/formato"
import { useLargura } from "@/lib/hooks"

export type Barra = { chave: string; rotulo: string; valor: number; texto: string; detalhe?: string; /** Linha de apoio abaixo da barra. */ nota?: string; /** Parte do valor, desenhada mais clara no fim da barra. */ rateio?: number }

type Referencia = { valor: number; texto: string; tracejada?: boolean }

/** Barras deitadas com o valor escrito em cada uma. As linhas de referência marcam a média e o ponto de equilíbrio. */
export function Barras({ itens, referencias = [], cor = "bg-folha" }: { itens: Barra[]; referencias?: Referencia[]; cor?: string }) {
  const maximo = Math.max(...itens.map((i) => i.valor), ...referencias.map((r) => r.valor)) || 1
  const largura = (v: number) => `${(v / maximo) * 100}%`
  return (
    <div>
      <ul ref={aoAparecer} className="flex flex-col gap-3.5">
        {itens.map((i) => (
          <li key={i.chave}>
            <div className="flex flex-wrap items-baseline justify-between gap-x-3 leading-snug">
              <span className="min-w-0 break-words">{i.rotulo}</span>
              <span className="ml-auto font-semibold tabular-nums">
                {i.texto}
                {i.detalhe && <span className="ml-2 inline-block min-w-10 text-right font-normal text-muted-foreground">{i.detalhe}</span>}
              </span>
            </div>
            <div className="relative mt-2 h-3.5 rounded-full bg-muted">
              <div className={cn("barra-dados flex h-full origin-left justify-end overflow-hidden rounded-full", cor)} style={{ width: largura(i.valor) }}>
                {!!i.rateio && <span className="h-full border-l-2 border-card bg-card/55" style={{ width: `${(i.rateio / i.valor) * 100}%` }} />}
              </div>
              {referencias.map((r) => (
                <span key={r.texto} className={cn("absolute -inset-y-1 border-l-2 border-foreground", r.tracejada && "border-dashed border-destructive")} style={{ left: `calc(${largura(r.valor)} - 1px)` }} />
              ))}
            </div>
            {i.nota && <p className="mt-1.5 leading-snug text-muted-foreground">{i.nota}</p>}
          </li>
        ))}
      </ul>
      {referencias.length > 0 && (
        <ul className="mt-4 flex flex-col gap-1 text-muted-foreground">
          {referencias.map((r) => (
            <li key={r.texto} className="flex items-center gap-2">
              <span className={cn("h-4 border-l-2 border-foreground", r.tracejada && "border-dashed border-destructive")} aria-hidden="true" />
              {r.texto}
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

const SEGMENTOS = 24

/** Barra em pedaços. O número vai escrito ao lado, por isso o leitor de tela não a anuncia. */
export function Segmentos({ parte }: { parte: number }) {
  // Pouco não é nada, e quase tudo não é tudo.
  const cheios = parte >= 1 ? SEGMENTOS : parte > 0 ? Math.min(SEGMENTOS - 1, Math.max(1, Math.round(parte * SEGMENTOS))) : 0
  return (
    <div aria-hidden="true" className="flex gap-[3px]">
      {Array.from({ length: SEGMENTOS }, (_, i) => (
        <span key={i} className={cn("h-2.5 flex-1 rounded-[3px]", i < cheios ? "bg-folha" : "bg-muted")} />
      ))}
    </div>
  )
}

/** Valores redondos para o eixo, de zero até passar do máximo. */
function marcas(maximo: number) {
  const bruto = maximo / 3
  const base = 10 ** Math.floor(Math.log10(bruto))
  const passo = [1, 2, 2.5, 5, 10].map((m) => m * base).find((p) => p >= bruto)!
  return Array.from({ length: Math.ceil(maximo / passo) + 1 }, (_, i) => i * passo)
}

const SERIES = [
  { nome: "Gastos", campo: "gastos", traco: "stroke-terra", marca: "bg-terra", ponto: "fill-terra", area: "[stop-color:var(--terra)]" },
  { nome: "Vendas", campo: "vendas", traco: "stroke-folha", marca: "bg-folha", ponto: "fill-folha", area: "[stop-color:var(--folha)]" },
] as const

const ALTURA = 206
const M = { topo: 12, direita: 8, baixo: 12, esquerda: 6 }

/** Gastos e vendas acumulados na safra. Tocar, passar o mouse ou usar as setas mostra o valor do dia. */
export function GraficoAcumulado({ pontos, previsto }: { pontos: { data: string; gastos: number; vendas: number }[]; /** Receita prevista para a safra toda, em linha tracejada. */ previsto?: number | null }) {
  const [ref, largura] = useLargura()
  const id = useId()
  const [foco, setFoco] = useState<number | null>(null)
  const ultimo = pontos[pontos.length - 1]
  const primeiro = pontos[0]
  const temVendas = ultimo.vendas > 0
  const series = temVendas ? SERIES : SERIES.slice(0, 1)
  const eixo = marcas(Math.max(ultimo.gastos, ultimo.vendas, previsto ?? 0))
  const topo = eixo[eixo.length - 1]
  const dias = Math.max(1, diasEntre(primeiro.data, ultimo.data))
  const x = (data: string) => M.esquerda + (diasEntre(primeiro.data, data) / dias) * (largura - M.esquerda - M.direita)
  const y = (v: number) => M.topo + (1 - v / topo) * (ALTURA - M.topo - M.baixo)
  const selecionado = foco == null ? null : pontos[foco]
  const meio = dias > 60 ? somarDias(primeiro.data, Math.round(dias / 2)) : null

  const mover = (e: PointerEvent<SVGSVGElement>) => {
    const px = e.clientX - e.currentTarget.getBoundingClientRect().left
    setFoco(pontos.reduce((melhor, p, i) => (Math.abs(x(p.data) - px) < Math.abs(x(pontos[melhor].data) - px) ? i : melhor), 0))
  }
  const teclar = (e: KeyboardEvent) => {
    const passo = { ArrowLeft: -1, ArrowRight: 1 }[e.key]
    if (!passo) return
    e.preventDefault()
    setFoco(Math.min(pontos.length - 1, Math.max(0, (foco ?? pontos.length - 1 - passo) + passo)))
  }

  return (
    <div>
      <ul className="mb-3 flex flex-wrap gap-x-6 gap-y-1">
        {series.map((s) => (
          <li key={s.nome} className="min-w-0">
            <span className={temVendas || previsto ? "flex items-center gap-2" : "sr-only"}>
              <span className={cn("h-1 w-5 rounded-full", s.marca)} aria-hidden="true" />
              {s.nome}
            </span>
            <span className="block text-2xl leading-tight font-bold tracking-tight wrap-anywhere tabular-nums">{dinheiro((selecionado ?? ultimo)[s.campo])}</span>
          </li>
        ))}
        {previsto && (
          <li className="min-w-0">
            <span className="flex items-center gap-2">
              <span className="w-5 border-t-2 border-dashed border-primary" aria-hidden="true" />
              Receita prevista
            </span>
            <span className="block text-2xl leading-tight font-bold tracking-tight wrap-anywhere tabular-nums">{dinheiro(previsto)}</span>
          </li>
        )}
        <li className="w-full text-muted-foreground">até {dataBR((selecionado ?? ultimo).data)}</li>
      </ul>
      {/* Os rótulos acompanham o tamanho da letra. O SVG recebe só a largura restante. */}
      <div className="@container/eixos grid grid-cols-[fit-content(55%)_minmax(0,1fr)] text-[0.8125rem] text-muted-foreground">
        <div aria-hidden="true" className="flex flex-col-reverse justify-between text-right leading-none tabular-nums" style={{ marginTop: M.topo, marginBottom: M.baixo }}>
          {eixo.map((v) => (
            <span key={v} className="flex h-0 items-center justify-end">{dinheiroCurto(v)}</span>
          ))}
        </div>
        <div ref={ref} style={{ height: ALTURA }}>
          {largura > 0 && (
            <svg
              width={largura}
              height={ALTURA}
              role="img"
              aria-label={`${temVendas ? "Gastos e vendas" : "Gastos"} acumulados de ${dataBR(primeiro.data)} a ${dataBR(ultimo.data)}. Use as setas para ver cada data.`}
              tabIndex={0}
              className="block touch-pan-y rounded-lg outline-none focus-visible:outline-3 focus-visible:outline-ring"
              onPointerMove={mover}
              onPointerDown={mover}
              onPointerLeave={() => setFoco(null)}
              onBlur={() => setFoco(null)}
              onKeyDown={teclar}
            >
              {eixo.map((v) => (
                <line key={v} x1={M.esquerda} x2={largura - M.direita} y1={y(v)} y2={y(v)} className={v ? "stroke-border" : "stroke-input"} />
              ))}
              {previsto && <line x1={M.esquerda} x2={largura - M.direita} y1={y(previsto)} y2={y(previsto)} strokeWidth="2" strokeDasharray="6 5" className="stroke-primary" />}
              {selecionado && <line x1={x(selecionado.data)} x2={x(selecionado.data)} y1={M.topo} y2={ALTURA - M.baixo} className="stroke-input" />}
              {series.map((s) => {
                // O acumulado só muda no dia do lançamento: a linha anda na horizontal e sobe de uma vez.
                const caminho = pontos.map((p, i) => (i ? `H${x(p.data)}V${y(p[s.campo])}` : `M${x(p.data)} ${y(0)}V${y(p[s.campo])}`)).join("")
                const p = selecionado ?? ultimo
                return (
                  <g key={s.nome}>
                    <linearGradient id={id + s.campo} x2="0" y2="1">
                      <stop stopOpacity="0.32" className={s.area} />
                      <stop offset="1" stopOpacity="0" className={s.area} />
                    </linearGradient>
                    <path d={`${caminho}V${y(0)}Z`} fill={`url(#${id + s.campo})`} />
                    <path d={caminho} fill="none" strokeWidth="2.5" strokeLinejoin="round" className={s.traco} />
                    <circle cx={x(p.data)} cy={y(p[s.campo])} r="8" opacity="0.25" className={s.ponto} />
                    <circle cx={x(p.data)} cy={y(p[s.campo])} r="4.5" className={s.ponto} />
                  </g>
                )
              })}
            </svg>
          )}
        </div>
        <div aria-hidden="true" className="col-start-2 flex justify-between gap-x-1 leading-tight @max-[14rem]/eixos:mt-1" style={{ paddingLeft: M.esquerda, paddingRight: M.direita }}>
          <span>{diaMes(primeiro.data)}</span>
          {meio && <span className="@max-[16rem]/eixos:hidden">{diaMes(meio)}</span>}
          {ultimo.data !== primeiro.data && <span className="text-right">{diaMes(ultimo.data)}</span>}
        </div>
      </div>
      <details className="group mt-3">
        <summary className="flex min-h-11 w-fit cursor-pointer items-center gap-1.5 rounded-lg font-semibold text-primary underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-ring">
          Ver em tabela
          <HugeiconsIcon icon={ArrowDown01Icon} className="size-5 group-open:rotate-180" aria-hidden="true" />
        </summary>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Data</TableHead>
              {series.map((s) => (
                <TableHead key={s.nome} className="text-right">
                  {s.nome}
                </TableHead>
              ))}
            </TableRow>
          </TableHeader>
          <TableBody>
            {pontos.map((p) => (
              <TableRow key={p.data}>
                <TableCell>{dataBR(p.data)}</TableCell>
                {series.map((s) => (
                  <TableCell key={s.nome} className="text-right tabular-nums">
                    {dinheiro(p[s.campo])}
                  </TableCell>
                ))}
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </details>
    </div>
  )
}
