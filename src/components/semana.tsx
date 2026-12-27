import { useState } from "react"
import { HugeiconsIcon } from "@hugeicons/react"
import { ArrowLeft01Icon, ArrowRight01Icon } from "@hugeicons/core-free-icons"
import { cn } from "cn"
import { Button } from "@/components/ui/button"
import { dataBR, DIAS_DA_SEMANA, diaMes, hoje, plural, semanaDe, somarDias } from "@/dominio/formato"

/** Sete dias em uma faixa. O contador marca quantos registros há no dia, e tocar em um dia filtra a lista. */
export function Semana({ datas, dia, escolher }: { datas: string[]; dia: string; escolher: (dia: string) => void }) {
  const [base, setBase] = useState(hoje)
  const semana = semanaDe(base)
  const atual = hoje()
  const seta = "text-tinta hover:bg-white/50 dark:text-foreground dark:hover:bg-card"
  return (
    <section aria-label="Semana" className="semana rounded-[1.75rem] bg-milho p-2 text-tinta dark:bg-secondary dark:text-foreground">
      <div className="flex items-center justify-between">
        <Button variant="ghost" size="icon" className={seta} aria-label="Semana anterior" onClick={() => setBase(somarDias(base, -7))}>
          <HugeiconsIcon icon={ArrowLeft01Icon} strokeWidth={2} aria-hidden="true" />
        </Button>
        <h2 aria-live="polite" className="text-center text-lg leading-tight font-bold">
          {diaMes(semana[0])} a {diaMes(semana[6])}
        </h2>
        <Button variant="ghost" size="icon" className={seta} aria-label="Próxima semana" onClick={() => setBase(somarDias(base, 7))}>
          <HugeiconsIcon icon={ArrowRight01Icon} strokeWidth={2} aria-hidden="true" />
        </Button>
      </div>
      <ul className="mt-1 grid grid-cols-7">
        {semana.map((data, i) => {
          const quantos = datas.filter((d) => d === data).length
          return (
            <li key={data}>
              <button
                type="button"
                aria-pressed={data === dia}
                aria-current={data === atual ? "date" : undefined}
                aria-label={`${DIAS_DA_SEMANA[i]}, ${dataBR(data)}, ${quantos ? plural(quantos, "registro", "registros") : "sem registro"}`}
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
                  <span aria-hidden="true" className={cn("mt-0.5 min-h-4 min-w-4 rounded-full px-1 text-[clamp(12px,0.75rem,4vw)] leading-4 font-bold tabular-nums", quantos > 0 && "bg-current/15")}>
                    {quantos > 0 && (quantos > 99 ? "99+" : quantos)}
                  </span>
                </span>
              </button>
            </li>
          )
        })}
      </ul>
    </section>
  )
}
