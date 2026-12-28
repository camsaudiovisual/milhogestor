import { useRef } from "react"
import { useFiltroDaTela } from "@/lib/rotas"
import { HugeiconsIcon } from "@hugeicons/react"
import { ArrowLeft01Icon, ArrowRight01Icon, DropletIcon } from "@hugeicons/core-free-icons"
import { cn } from "cn"
import type { Diario } from "@/dominio/tipos"
import { Button } from "@/components/ui/button"
import { dataBR, DIAS_DA_SEMANA, diaMes, hoje, plural, semanaDe, somarDias } from "@/dominio/formato"

const ARRASTO = 48

/** Sete dias em uma faixa. O contador marca quantos registros há no dia: vermelho se algo atrasou, com a gota se choveu. Tocar em um dia filtra a lista. */
export function Semana({ registros, dia, escolher }: { registros: Pick<Diario, "data" | "tipo" | "situacao">[]; dia: string; escolher: (dia: string) => void }) {
  const [base, mudarBase] = useFiltroDaTela("semana", hoje())
  function setBase(data: string) {
    if (dia) escolher("")
    mudarBase(data)
  }
  const semana = semanaDe(base)
  const atual = hoje()
  const toque = useRef<{ x: number; y: number } | null>(null)
  const seta = "text-tinta hover:bg-white/50 dark:text-foreground dark:hover:bg-card"
  return (
    <section aria-label="Semana" className="semana rounded-[1.75rem] bg-milho p-2 text-tinta dark:bg-secondary dark:text-foreground"
      onTouchStart={(e) => (toque.current = e.touches.length === 1 ? { x: e.touches[0].clientX, y: e.touches[0].clientY } : null)}
      onTouchEnd={(e) => {
        const inicio = toque.current
        toque.current = null
        if (!inicio) return
        const x = e.changedTouches[0].clientX - inicio.x
        const y = e.changedTouches[0].clientY - inicio.y
        // Só o gesto claramente de lado troca a semana. O de cima para baixo é a rolagem da tela.
        if (Math.abs(x) > ARRASTO && Math.abs(x) > Math.abs(y) * 1.5) setBase(somarDias(base, x < 0 ? 7 : -7))
      }}
    >
      <div className="flex items-center justify-between">
        <Button variant="ghost" size="icon" className={seta} aria-label="Semana anterior" onClick={() => setBase(somarDias(base, -7))}>
          <HugeiconsIcon icon={ArrowLeft01Icon} strokeWidth={2} aria-hidden="true" />
        </Button>
        <h2 aria-live="polite" className="ml-auto text-center text-lg leading-tight font-bold">
          {diaMes(semana[0])} a {diaMes(semana[6])}
        </h2>
        {!semana.includes(atual) && (
          <Button variant="ghost" size="sm" className={cn("ml-1", seta)} aria-label="Voltar para a semana de hoje" onClick={() => setBase(atual)}>
            Hoje
          </Button>
        )}
        <Button variant="ghost" size="icon" className={cn("ml-auto", seta)} aria-label="Próxima semana" onClick={() => setBase(somarDias(base, 7))}>
          <HugeiconsIcon icon={ArrowRight01Icon} strokeWidth={2} aria-hidden="true" />
        </Button>
      </div>
      <ul className="mt-1 grid grid-cols-7">
        {semana.map((data, i) => {
          const doDia = registros.filter((r) => r.data === data)
          const quantos = doDia.length
          const atrasou = data < atual && doDia.some((r) => r.situacao === "planejada")
          const choveu = doDia.some((r) => r.tipo === "chuva" && r.situacao === "feita")
          return (
            <li key={data}>
              <button
                type="button"
                aria-pressed={data === dia}
                aria-current={data === atual ? "date" : undefined}
                aria-label={`${DIAS_DA_SEMANA[i]}, ${dataBR(data)}, ${atrasou ? "com atraso, " : ""}${choveu ? "com chuva, " : ""}${quantos ? plural(quantos, "registro", "registros") : "sem registro"}`}
                className="block w-full rounded-2xl px-[2px]"
                onClick={() => escolher(data === dia ? "" : data)}
              >
                <span
                  className={cn(
                    "dia flex flex-col items-center gap-0.5 rounded-2xl py-2 leading-tight",
                    data === dia
                      ? "bg-tinta text-white dark:bg-primary dark:text-primary-foreground"
                      : data === atual && "bg-white/50 dark:bg-white/10 dark:ring-1 dark:ring-primary/50"
                  )}
                >
                  <span className="text-[clamp(12px,0.75rem,4vw)] font-semibold">{data === atual ? "Hoje" : DIAS_DA_SEMANA[i].slice(0, 3)}</span>
                  <span className="text-[min(1.125rem,8vw)] leading-none font-bold tabular-nums">{Number(data.slice(8))}</span>
                  <span aria-hidden="true" className={cn("mt-0.5 flex min-h-4 min-w-4 items-center justify-center gap-0.5 rounded-full px-1 text-[clamp(12px,0.75rem,4vw)] leading-4 font-bold tabular-nums", quantos > 0 && (atrasou ? "bg-destructive text-card" : "bg-current/15"))}>
                    {choveu && <HugeiconsIcon icon={DropletIcon} strokeWidth={3} className="size-3" />}
                    {quantos > 0 && (quantos > 99 ? "99+" : quantos)}
                  </span>
                </span>
              </button>
            </li>
          )
        })}
      </ul>
      {!dia && !semana.includes(atual) && (
        <p className="mt-2 text-center text-sm">Todos os dias. Toque em uma data para filtrar.</p>
      )}
    </section>
  )
}
