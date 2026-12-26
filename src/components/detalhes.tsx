import type { ReactNode } from "react"
import { cn } from "cn"

/** Lista de "nome ... valor", fácil de ler em tela pequena. */
export function Detalhes({ itens, className }: { itens: [rotulo: string, valor: ReactNode][]; className?: string }) {
  return (
    <dl className={cn("flex flex-col divide-y", className)}>
      {itens.map(([rotulo, valor]) => (
        <div key={rotulo} className="flex flex-1 flex-wrap items-center justify-between gap-x-4 py-2 first:pt-0 last:pb-0">
          <dt className="text-muted-foreground">{rotulo}</dt>
          <dd className="ml-auto min-w-0 text-right font-semibold break-words tabular-nums">{valor}</dd>
        </div>
      ))}
    </dl>
  )
}
