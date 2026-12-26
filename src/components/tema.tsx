import { HugeiconsIcon } from "@hugeicons/react"
import { Moon02Icon, Sun02Icon } from "@hugeicons/core-free-icons"
import { Button } from "@/components/ui/button"
import { trocarTema, useTemaEscuro } from "@/lib/tema"

export function BotaoDeTema({ className }: { className?: string }) {
  const escuro = useTemaEscuro()
  return (
    <Button variant="ghost" size="icon" className={className} aria-label={escuro ? "Usar modo claro" : "Usar modo escuro"} onClick={(e) => trocarTema(e.currentTarget)}>
      <HugeiconsIcon icon={escuro ? Sun02Icon : Moon02Icon} strokeWidth={2} aria-hidden="true" />
    </Button>
  )
}
