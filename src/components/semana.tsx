import { useState } from "react"
import { HugeiconsIcon } from "@hugeicons/react"
import { ArrowLeft01Icon, ArrowRight01Icon } from "@hugeicons/core-free-icons"
import { cn } from "cn"
import { Button } from "@/components/ui/button"
import { dataBR, DIAS_DA_SEMANA, diaMes, hoje, plural, semanaDe, somarDias } from "@/dominio/formato"

/** Sete dias em uma faixa. O ponto marca os dias com registro, e tocar em um dia filtra a lista. */
export function Semana({ datas, dia, escolher }: { datas: string[]; dia: string; escolher: (dia: string) => void }) {
  const [base, setBase] = useState(hoje)
  const semana = semanaDe(base)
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
                aria-current={data === hoje() ? "date" : undefined}
                aria-label={`${DIAS_DA_SEMANA[i]}, ${dataBR(data)}, ${quantos ? plural(quantos, "registro", "registros") : "sem registro"}`}
                className="group/dia block w-full rounded-2xl px-[2px]"
                onClick={() => escolher(data === dia ? "" : data)}
              >
                <span
                  className={cn(
                    "dia flex flex-col items-center gap-0.5 rounded-2xl bg-white/45 py-2 leading-tight dark:bg-card",
                    "group-aria-[current=date]/dia:ring-2 group-aria-[current=date]/dia:ring-tinta/60 dark:group-aria-[current=date]/dia:ring-primary/60",
                    "group-aria-pressed/dia:bg-tinta group-aria-pressed/dia:text-white dark:group-aria-pressed/dia:bg-primary dark:group-aria-pressed/dia:text-primary-foreground"
                  )}
                >
                  <span className="text-[0.75rem]">{DIAS_DA_SEMANA[i].slice(0, 3)}</span>
                  <span className="text-lg leading-none font-bold tabular-nums">{Number(data.slice(8))}</span>
                  <span className={cn("mt-0.5 size-[6px] rounded-full bg-current", !quantos && "invisible")} />
                </span>
              </button>
            </li>
          )
        })}
      </ul>
    </section>
  )
}
