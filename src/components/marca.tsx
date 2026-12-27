import { useId } from "react"
import { cn } from "cn"

// Espiga desenhada em um quadro de 64 x 64. O ícone do app, em public/icones, é outro desenho, com volume.
/** Nove fileiras de grãos. Os das bordas são mais estreitos e descem um pouco, como em uma espiga redonda. */
const GRAOS = Array.from({ length: 9 }, (_, i) => {
  const y = 9.6 + i * 5
  const meia = y < 30 ? 12.2 * Math.sqrt(1 - ((y - 30) / 27.5) ** 2) : 12.2
  const n = meia > 8.5 ? 5 : 3
  return Array.from({ length: n }, (_, k) => {
    const angulo = ((k - (n - 1) / 2) * Math.PI) / (n + 0.35)
    const largura = Math.max(2.2, ((2 * meia) / n) * Math.cos(angulo) * (n === 5 ? 1.35 : 1.15) - 0.4)
    return { x: 32 + meia * Math.sin(angulo) - largura / 2, y: y + Math.abs(Math.sin(angulo)) * 1.6, largura, frente: k > 0 && k < n - 1 }
  })
}).flat()

export function Espiga({ fundo = "claro", className }: { fundo?: "claro" | "escuro"; className?: string }) {
  const id = useId()
  const [folhaA, folhaB, nervura] = fundo === "claro" ? ["var(--folha)", "var(--planta)", "#2fae60"] : ["#5cc983", "#2fae60", "#a5e8b9"]
  return (
    <svg viewBox="0 0 64 64" className={cn("shrink-0", className)} aria-hidden="true">
      <clipPath id={id}>
        <path d="M32 2.500C40 2.500 45.500 14 45.500 29S40 56 32 56 18.500 44 18.500 29 24 2.500 32 2.500Z" />
      </clipPath>
      <g clipPath={`url(#${id})`}>
        <path fill="#d08f00" d="M0 0h64v64H0z" />
        {GRAOS.map((g, i) => (
          <rect key={i} x={g.x} y={g.y - 2.2} width={g.largura} height="4.400" rx="1.900" fill="#ffc928" />
        ))}
        {GRAOS.map((g, i) => g.frente && <rect key={i} x={g.x + 1} y={g.y - 1.5} width={g.largura * 0.45} height="1.200" rx="0.600" fill="#ffe48a" />)}
      </g>
      <path fill={folhaB} d="M32.500 62C49 61 59 47 54.500 24 44.500 30 34.500 43 32.500 62Z" />
      <path fill={folhaA} d="M31.500 62C15 61 5 47 9.500 24c10 6 20 19 22 38Z" />
      <path d="M12.500 30C17 41 23 51 30 59.500" stroke={nervura} strokeWidth="1.600" strokeLinecap="round" fill="none" />
      <path d="M51.500 30C47 41 41 51 34 59.500" stroke={folhaA} strokeWidth="1.600" strokeLinecap="round" fill="none" />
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
