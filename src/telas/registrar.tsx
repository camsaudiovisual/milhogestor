import { useRef, useState } from "react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { HugeiconsIcon, type IconSvgElement } from "@hugeicons/react"
import { ArrowRight01Icon, Cancel01Icon, SaleTag02Icon, Search01Icon } from "@hugeicons/core-free-icons"
import { Espiga } from "@/components/marca"
import { SacoDeAduboIcon } from "@/components/icones"
import { ICONES_DIARIO } from "@/components/icones-diario"
import { FaltaTalhao } from "@/components/registro"
import { Pagina } from "@/components/pagina"
import { BotaoDeVoz } from "@/components/botao-voz"
import { useDados } from "@/dados/armazem"
import { useRecorte } from "@/dados/recorte"
import { nomeDaSafra, TIPOS_DIARIO } from "@/dominio/listas"
import type { TipoDiario } from "@/dominio/tipos"
import { Link } from "@/lib/rotas"

const destaques = [
  {
    rota: "/despesas/nova",
    nome: "Despesa",
    termos: "gastos custos",
    arte: (
      <svg viewBox="0 0 64 64" fill="none" aria-hidden="true">
        <g transform="rotate(-10 30 32)">
          <path fill="#e3eee6" stroke="#075b25" strokeWidth="2.4" strokeLinejoin="round" d="M12 54V8l6 4 6-4 6 4 6-4 6 4v42l-6-4-6 4-6-4-6 4z" />
          <path stroke="#075b25" strokeWidth="3" strokeLinecap="round" d="M20 22h14M20 30h11m-11 8h5" />
        </g>
        <circle cx="43" cy="41" r="16" fill="#ffc928" stroke="#fff" strokeWidth="2" />
        <path stroke="#71410b" strokeWidth="2.5" strokeLinecap="round" d="M47 35h-6a3 3 0 0 0 0 6h4a3 3 0 0 1 0 6h-6m4-15v3m0 12v3" />
      </svg>
    ),
  },
  { rota: "/colheitas/nova", nome: "Colheita", arte: <Espiga className="rotate-[18deg]" /> },
  {
    rota: "/lavoura/novo",
    nome: "Estágio da lavoura",
    arte: (
      <svg viewBox="0 0 64 64" fill="none" aria-hidden="true">
        <circle cx="19" cy="17" r="10" fill="#ffc928" />
        <path fill="#159447" d="M31 35C30 17 40 9 57 9 57 24 49 35 31 35Z" />
        <path fill="#075b25" d="M31 44Q7 44 6 24q22-1 25 20Z" />
        <path d="M31 52V36q0-6 15-17" stroke="#075b25" strokeWidth="3.5" strokeLinecap="round" />
        <path d="m17 32 10 8" stroke="#71c47d" strokeWidth="2.5" strokeLinecap="round" />
        <path d="M7 56q25-19 50 0Z" fill="#905324" />
      </svg>
    ),
  },
]

const gestao = [
  { rota: "/vendas/nova", nome: "Nova venda", icone: SaleTag02Icon, termos: "vender contrato entrega" },
  { rota: "/insumos/novo", nome: "Novo insumo", icone: SacoDeAduboIcon, termos: "estoque produto" },
]

function Atividade({ rota, nome, icone }: { rota: string; nome: string; icone: IconSvgElement }) {
  return (
    <Link
      para={rota}
      className="acao-campo flex min-h-16 items-center gap-2 bg-card px-3 py-3 text-[0.9375rem] leading-tight font-semibold wrap-anywhere hover:bg-secondary/60 focus-visible:-outline-offset-3 active:bg-secondary @min-[40rem]/app:gap-4 @min-[40rem]/app:px-5 @min-[40rem]/app:text-base @5xl/app:min-h-[4.5rem]"
    >
      <HugeiconsIcon
        icon={icone}
        strokeWidth={1.8}
        className="size-6 shrink-0 text-primary @min-[40rem]/app:size-7"
        aria-hidden="true"
      />
      {nome}
      <HugeiconsIcon
        icon={ArrowRight01Icon}
        strokeWidth={2}
        className="ml-auto hidden size-5 shrink-0 text-muted-foreground @min-[40rem]/app:block"
        aria-hidden="true"
      />
    </Link>
  )
}

function semAcentos(texto: string) {
  return texto.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase()
}

const termosDoCampo: Partial<Record<TipoDiario, string>> = {
  adubacao: "adubos fertilizantes",
  defensivo: "pulverização",
  plantio: "plantação semeadura",
}

export function Registrar() {
  const [busca, setBusca] = useState("")
  const campo = useRef<HTMLInputElement>(null)
  const termos = semAcentos(busca.trim()).split(/\s+/)
  function inclui(nome: string, outros = "") {
    const texto = semAcentos(`${nome} ${outros}`)
    return termos.every((termo) => texto.includes(termo) ||
      (termo.length > 3 && texto.includes(termo.replace(/oes$/, "ao").replace(/s$/, ""))))
  }
  const principais = destaques.filter((d) => inclui(d.nome, d.termos))
  const atividades = (Object.keys(ICONES_DIARIO) as TipoDiario[]).filter((tipo) => inclui(TIPOS_DIARIO[tipo], termosDoCampo[tipo]))
  const cadastros = gestao.filter((d) => inclui(d.nome, d.termos))
  const quantidade = principais.length + atividades.length + cadastros.length
  const { fazenda, safra } = useRecorte()
  const { talhoes } = useDados()
  if (!talhoes.some((t) => !fazenda || t.fazenda_id === fazenda.id)) return <FaltaTalhao titulo="Registrar" />
  return (
    <Pagina titulo="O que você fez hoje?">
      {(fazenda || safra) && (
        <p className="mb-2 text-sm font-semibold wrap-anywhere text-muted-foreground">
          {[fazenda?.nome, safra && nomeDaSafra(safra)].filter(Boolean).join(" · ")}
        </p>
      )}
      <BotaoDeVoz />
      <div className="relative mb-4 max-w-lg">
        <HugeiconsIcon
          icon={Search01Icon}
          className="pointer-events-none absolute top-1/2 left-3 size-5 -translate-y-1/2 text-muted-foreground"
          aria-hidden="true"
        />
        <Input
          ref={campo}
          value={busca}
          onChange={(e) => setBusca(e.target.value)}
          placeholder="Buscar atividade"
          aria-label="Buscar atividade"
          className="rounded-full px-11"
        />
        {busca && (
          <Button
            variant="ghost"
            size="icon"
            aria-label="Limpar busca"
            className="absolute top-1/2 right-0 -translate-y-1/2"
            onClick={() => {
              setBusca("")
              campo.current?.focus()
            }}
          >
            <HugeiconsIcon icon={Cancel01Icon} aria-hidden="true" />
          </Button>
        )}
      </div>
      <p role="status" className={quantidade ? "sr-only" : "text-muted-foreground"}>
        {quantidade ? (quantidade === 1 ? "1 opção" : `${quantidade} opções`) : "Nenhuma atividade encontrada. Tente outro nome ou limpe a busca."}
      </p>
      {principais.length > 0 && (
        <>
          <h2 className="mb-3 text-lg font-bold @5xl/app:text-xl">Lavoura e dinheiro</h2>
          <div
            className={`destaques grid gap-1 ${principais.length === 3 ? "grid-cols-3" : principais.length === 2 ? "grid-cols-2" : "grid-cols-1"}`}
          >
            {principais.map(({ rota, nome, arte }) => (
              <Link
                key={rota}
                para={rota}
                className="flex flex-col items-center gap-2 rounded-md bg-secondary px-2 py-4 text-center text-[0.9375rem] leading-tight font-bold wrap-anywhere text-titulo first:rounded-l-3xl last:rounded-r-3xl even:bg-milho-claro focus-visible:-outline-offset-3 @min-[40rem]/app:flex-row @min-[40rem]/app:gap-3 @min-[40rem]/app:px-4 @min-[40rem]/app:py-6 @min-[40rem]/app:text-left @min-[40rem]/app:text-lg"
              >
                <span className="block size-12 shrink-0 @min-[40rem]/app:size-14 [&_svg]:size-full">{arte}</span>
                {nome}
              </Link>
            ))}
          </div>
        </>
      )}
      {cadastros.length > 0 && (
        <div className={`acoes-campo mt-3 grid grid-cols-2 gap-px overflow-hidden rounded-2xl bg-border shadow-papel ${busca.trim() ? "filtradas" : ""}`}>
          {cadastros.map((item) => <Atividade key={item.rota} {...item} />)}
        </div>
      )}
      {atividades.length > 0 && (
        <>
          <h2 className="mt-6 mb-3 text-lg font-bold @5xl/app:text-xl">No campo</h2>
          <div
            className={`acoes-campo grid grid-cols-2 gap-px overflow-hidden rounded-2xl bg-border shadow-papel ${busca.trim() ? "filtradas" : ""}`}
          >
            {atividades.map((t) => (
              <Atividade key={t} rota={`/diario/novo?tipo=${t}`} nome={TIPOS_DIARIO[t]} icone={ICONES_DIARIO[t]} />
            ))}
          </div>
        </>
      )}
    </Pagina>
  )
}
