import { HugeiconsIcon } from "@hugeicons/react"
import { ContrastIcon, Moon02Icon, Sun02Icon } from "@hugeicons/core-free-icons"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group"
import { trocarTema, useTema } from "@/lib/tema"
import type { Tema } from "@/lib/tema"

export function BotaoDeTema({ className }: { className?: string }) {
  const escuro = useTema() === "escuro"
  return (
    <Button variant="ghost" size="icon" className={className} aria-label={escuro ? "Usar modo claro" : "Usar modo escuro"} onClick={(e) => trocarTema(escuro ? "claro" : "escuro", e.currentTarget)}>
      <HugeiconsIcon icon={escuro ? Sun02Icon : Moon02Icon} strokeWidth={2} aria-hidden="true" />
    </Button>
  )
}

const TEMAS = [
  { valor: "claro", nome: "Claro", icone: Sun02Icon },
  { valor: "escuro", nome: "Escuro", icone: Moon02Icon },
  { valor: "sol", nome: "Sol forte", icone: ContrastIcon },
] as const

export function Aparencia() {
  const tema = useTema()
  return (
    <Card className="gap-3">
      <CardHeader>
        <CardTitle>Aparência</CardTitle>
        <CardDescription>Sol forte aumenta o contraste para ler no campo.</CardDescription>
      </CardHeader>
      <CardContent>
        <ToggleGroup
          aria-label="Aparência"
          variant="outline"
          className="grid w-full grid-cols-3 gap-2"
          value={[tema]}
          onValueChange={(v, { event }) => v[0] && trocarTema(v[0] as Tema, event.target as Element)}
        >
          {TEMAS.map(({ valor, nome, icone }) => (
            <ToggleGroupItem key={valor} value={valor} className="h-auto min-h-16 flex-col gap-1 rounded-2xl px-1 py-2">
              <HugeiconsIcon icon={icone} strokeWidth={2} aria-hidden="true" />
              {nome}
            </ToggleGroupItem>
          ))}
        </ToggleGroup>
      </CardContent>
    </Card>
  )
}
