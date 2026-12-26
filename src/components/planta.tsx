import { cn } from "cn"
import { Espiga } from "@/components/marca"
import { aoAparecer } from "@/components/movimento"
import { ESTAGIOS, ORDEM_ESTAGIOS } from "@/dominio/listas"
import type { Estagio } from "@/dominio/tipos"

const VERDE = "var(--folha)"
const ESCURO = "var(--planta)"
const PALHA = "#c79a3b"
const PALHA_ESCURA = "#94691d"
const MILHO = "#ffc928"
const OURO = "#d99a00"
const TERRA = "#8a4b14"

type Folha = [altura: number, comprimento: number, subida: number]
const ADULTA: Folha[] = [[47, 12, 8], [43, 15, 10], [38, 16, 10], [33, 16, 10], [28, 14, 10], [24, 10, 9]]

/** Topo do caule, folhas de baixo para cima e o que mais aparece em cada estágio. */
const DESENHO: Record<Exclude<Estagio, "colheita">, { topo: number; folhas: Folha[]; pendao?: boolean; espiga?: number; seca?: boolean }> = {
  emergencia: { topo: 46, folhas: [[50, 9, 9], [48, 8, 10]] },
  vegetativo: { topo: 28, folhas: [[48, 11, 8], [44, 14, 10], [39, 14, 11], [35, 11, 12], [32, 7, 13]] },
  florescimento: { topo: 18, folhas: ADULTA, pendao: true },
  espigas: { topo: 18, folhas: ADULTA, pendao: true, espiga: 0.8 },
  enchimento: { topo: 18, folhas: ADULTA, pendao: true, espiga: 1.25 },
  maturacao: { topo: 18, folhas: ADULTA, pendao: true, espiga: 1.25, seca: true },
}

/** Pé de milho no estágio pedido, em um quadro de 40 x 56. */
export function PeDeMilho({ estagio, className }: { estagio: Estagio; className?: string }) {
  if (estagio === "colheita") return <Espiga className={className} />

  const { topo, folhas, pendao, espiga, seca } = DESENHO[estagio]
  return (
    <svg viewBox="0 0 40 56" className={className} aria-hidden="true">
      <path d={`M20 53V${topo}`} stroke={seca ? PALHA_ESCURA : ESCURO} strokeWidth="2.200" strokeLinecap="round" />
      {folhas.map(([y, comprimento, subida], i) => {
        const x = (parte: number) => 20 + (i % 2 ? 1 : -1) * comprimento * parte
        const queda = seca ? 5 : 0
        return (
          <path
            key={y}
            d={`M20 ${y}C${x(0.2)} ${y - subida} ${x(0.7)} ${y - subida} ${x(1)} ${y - subida * 0.3 + queda}C${x(0.75)} ${y - subida * 0.55} ${x(0.35)} ${y - subida * 0.35} 20 ${y + 2.5}Z`}
            fill={seca ? (i % 2 ? PALHA : PALHA_ESCURA) : i % 2 ? VERDE : ESCURO}
          />
        )
      })}
      {pendao && <path d={`M20 ${topo}V6M20 ${topo - 3}l-5-6M20 ${topo - 3}l5-6M20 ${topo - 6}l-3-5M20 ${topo - 6}l3-5`} stroke={seca ? PALHA_ESCURA : OURO} strokeWidth="1.600" strokeLinecap="round" fill="none" />}
      {espiga && (
        <g transform={`translate(24 34) rotate(20) scale(${espiga})`}>
          {!seca && <path d="M-.5-8c-2-2-1-4-3-5M0-8c0-3 2-3 2-5.500M.5-8c2-1 3-2 5-2" stroke={TERRA} strokeWidth="1.200" strokeLinecap="round" fill="none" />}
          <path d="M0-9c3 0 4 4.500 4 9s-1.500 7-4 7-4-2.500-4-7 1-9 4-9Z" fill={estagio === "espigas" ? VERDE : MILHO} stroke={estagio === "espigas" ? ESCURO : OURO} strokeWidth="0.900" />
          {estagio !== "espigas" && <path d="M0 9C-5 8-6 2-5-4c3 2 5 7 5 13Zm0 0C5 8 6 2 5-4 2-2 0 3 0 9Z" fill={seca ? PALHA : VERDE} stroke={seca ? PALHA_ESCURA : ESCURO} strokeWidth="0.700" />}
        </g>
      )}
      <path d="M8 53.500h24" stroke={TERRA} strokeWidth="3" strokeLinecap="round" />
    </svg>
  )
}

/** Linha com os sete estágios, do nascimento à colheita. */
export function TrilhaDaLavoura({ atual }: { atual: Estagio | null }) {
  const posicao = atual ? ORDEM_ESTAGIOS.indexOf(atual) : -1
  return (
    <div>
      <ol ref={aoAparecer} className="trilha grid grid-cols-7 gap-0.5">
        {ORDEM_ESTAGIOS.map((e, i) => (
          <li key={e} aria-current={i === posicao ? "step" : undefined} className="flex flex-col items-center">
            <PeDeMilho estagio={e} className={cn("h-14 w-full max-w-10", i > posicao && "opacity-50 grayscale", i === posicao && "rounded-lg bg-milho-claro")} />
            <span className={cn("mt-1.5 h-1.5 w-full rounded-full", i < posicao ? "bg-folha" : i === posicao ? "bg-primary" : "bg-muted")} />
            <span className="sr-only">
              {ESTAGIOS[e]}
              {i < posicao ? ", concluído" : i === posicao ? ", estágio atual" : ", ainda não chegou"}
            </span>
          </li>
        ))}
      </ol>
    </div>
  )
}
