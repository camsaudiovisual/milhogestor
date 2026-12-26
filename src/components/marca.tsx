import { useId } from "react"
import { cn } from "cn"

// Espiga desenhada em um quadro de 64 x 64. O mesmo desenho está em public/icones/marca.svg.
const FILEIRAS = [
  { y: 10, x: [32] },
  { y: 15.5, x: [28.4, 35.6] },
  { y: 21, x: [24.8, 32, 39.2] },
  { y: 26.5, x: [21.2, 28.4, 35.6, 42.8] },
  { y: 32, x: [24.8, 32, 39.2] },
  { y: 37.5, x: [21.2, 28.4, 35.6, 42.8] },
  { y: 43, x: [24.8, 32, 39.2] },
  { y: 48.5, x: [28.4, 35.6] },
]

export function Espiga({ fundo = "claro", className }: { fundo?: "claro" | "escuro"; className?: string }) {
  const id = useId()
  const [folhaA, folhaB] = fundo === "claro" ? ["var(--folha)", "var(--planta)"] : ["#5cc983", "#2fae60"]
  return (
    <svg viewBox="0 0 64 64" className={cn("shrink-0", className)} aria-hidden="true">
      <clipPath id={id}>
        <path d="M32 3C40.500 3 45 14 45 28S40 55 32 55 19 42 19 28 23.500 3 32 3Z" />
      </clipPath>
      <g clipPath={`url(#${id})`}>
        <path fill="#d99a00" d="M0 0h64v64H0z" />
        {FILEIRAS.flatMap(({ y, x }) =>
          x.map((cx) => <rect key={`${cx}-${y}`} x={cx - 3.1} y={y - 2.4} width="6.200" height="4.800" rx="2.300" fill="#ffc928" />)
        )}
      </g>
      <path fill={folhaA} d="M31 62C15 60 6 46 9 25c9 5 19 16 22 37Z" />
      <path fill={folhaB} d="M33 62c16-2 25-16 22-37-9 5-19 16-22 37Z" />
    </svg>
  )
}

export function Marca({ fundo = "claro", className }: { fundo?: "claro" | "escuro"; className?: string }) {
  return (
    <span className={cn("inline-flex items-center gap-2 text-2xl font-bold tracking-tight", className)}>
      <Espiga fundo={fundo} className="size-[1.5em]" />
      <span className={fundo === "claro" ? "text-primary" : "text-white"}>
        Milho<span className={fundo === "claro" ? "text-folha" : "text-milho"}>Gestor</span>
      </span>
    </span>
  )
}
