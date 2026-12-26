import { useState } from "react"
import type { ReactNode } from "react"
import { HugeiconsIcon } from "@hugeicons/react"
import type { IconSvgElement } from "@hugeicons/react"
import { Pendencia } from "@/components/envio"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import { Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/ui/empty"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import type { Tabela } from "@/dominio/tipos"
import { useTelaLarga } from "@/lib/hooks"
import { Link } from "@/lib/rotas"

export function Vazio({ icone, titulo, texto, children }: { icone: IconSvgElement; titulo: string; texto?: string; children?: ReactNode }) {
  return (
    <Empty>
      <EmptyHeader>
        <EmptyMedia variant="icon">
          <HugeiconsIcon icon={icone} strokeWidth={2} aria-hidden="true" />
        </EmptyMedia>
        <EmptyTitle>{titulo}</EmptyTitle>
        {texto && <EmptyDescription>{texto}</EmptyDescription>}
      </EmptyHeader>
      {children && <EmptyContent>{children}</EmptyContent>}
    </Empty>
  )
}

export type Coluna<L> = { titulo: string; valor: (l: L) => ReactNode; numero?: boolean }

const POR_VEZ = 50

/** Linhas grandes no celular, tabela na tela larga. Tocar em qualquer parte da linha abre o registro. */
export function Lista<L extends { id: string }>({
  linhas, tabela, rota, nome, titulo, detalhe, valor, icone, colunas,
}: {
  linhas: L[]
  tabela: Tabela
  rota: (l: L) => string
  /** Título da primeira coluna da tabela. */
  nome: string
  titulo: (l: L) => string
  detalhe?: (l: L) => ReactNode
  valor?: (l: L) => ReactNode
  icone?: (l: L) => IconSvgElement
  /** Colunas extras da tabela, depois do título. */
  colunas: Coluna<L>[]
}) {
  const larga = useTelaLarga()
  const [limite, setLimite] = useState(POR_VEZ)
  const visiveis = linhas.slice(0, limite)
  const abrir = (l: L) => (
    <Link para={rota(l)} className="font-semibold after:absolute after:inset-0 focus-visible:outline-none focus-visible:after:outline-3 focus-visible:after:-outline-offset-3 focus-visible:after:outline-ring">
      {titulo(l)}
    </Link>
  )
  return (
    <div className="flex flex-col gap-4">
      <Card className="gap-0 py-0">
        {larga ? (
          <Table>
            <TableHeader>
              <TableRow className="hover:bg-transparent">
                <TableHead className="pl-6">{nome}</TableHead>
                {colunas.map((c) => (
                  <TableHead key={c.titulo} className={c.numero ? "text-right" : undefined}>
                    {c.titulo}
                  </TableHead>
                ))}
                <TableHead className="w-10 pr-4">
                  <span className="sr-only">Envio</span>
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {visiveis.map((l) => (
                <TableRow key={l.id} className="relative">
                  <TableCell className="max-w-72 py-3.5 pl-6 wrap-anywhere whitespace-normal">{abrir(l)}</TableCell>
                  {colunas.map((c) => (
                    <TableCell key={c.titulo} className={c.numero ? "text-right tabular-nums" : "max-w-60 wrap-anywhere whitespace-normal"}>
                      {c.valor(l)}
                    </TableCell>
                  ))}
                  <TableCell className="pr-4">
                    <Pendencia chave={`${tabela}/${l.id}`} />
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        ) : (
          <ul className="divide-y">
            {visiveis.map((l) => (
              <li key={l.id} className="relative flex min-h-16 flex-wrap items-center gap-x-3 gap-y-1 px-4 py-3 wrap-anywhere active:bg-secondary">
                {icone && (
                  <span className="grid size-11 shrink-0 place-items-center rounded-full bg-secondary text-primary">
                    <HugeiconsIcon icon={icone(l)} strokeWidth={2} className="size-6" aria-hidden="true" />
                  </span>
                )}
                <div className="min-w-0 flex-[1_1_7rem]">
                  <p className="leading-snug break-words">{abrir(l)}</p>
                  {detalhe && <div className="leading-snug text-muted-foreground">{detalhe(l)}</div>}
                </div>
                {valor && <div className="ml-auto max-w-full text-right font-semibold tabular-nums">{valor(l)}</div>}
                <Pendencia chave={`${tabela}/${l.id}`} />
              </li>
            ))}
          </ul>
        )}
      </Card>
      {linhas.length > limite && (
        <Button variant="outline" onClick={() => setLimite(limite + POR_VEZ)}>
          Mostrar mais
        </Button>
      )}
    </div>
  )
}
