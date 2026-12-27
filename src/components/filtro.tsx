import type { ComponentProps } from "react"
import { HugeiconsIcon, type IconSvgElement } from "@hugeicons/react"
import { FilterHorizontalIcon } from "@hugeicons/core-free-icons"
import { cn } from "cn"
import { NativeSelect } from "@/components/ui/native-select"

export function Filtro({ icone = FilterHorizontalIcon, className, ...props }: ComponentProps<typeof NativeSelect> & { icone?: IconSvgElement }) {
  return (
    <div className={cn("filtro relative min-w-0", className)}>
      <HugeiconsIcon
        icon={icone}
        strokeWidth={2}
        className="pointer-events-none absolute top-1/2 left-3.5 z-10 size-4.5 -translate-y-1/2 text-primary"
        aria-hidden="true"
      />
      <NativeSelect
        size="sm"
        className="w-full [&>select]:rounded-full [&>select]:border-transparent [&>select]:pr-9 [&>select]:pl-10 [&>select]:font-semibold [&>select]:text-titulo [&>select]:shadow-papel [&>select]:hover:bg-secondary [&>select]:focus-visible:outline-2 [&>select]:focus-visible:outline-ring [&>svg]:right-3"
        {...props}
      />
    </div>
  )
}
