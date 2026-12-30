import { useEffect, useRef } from "react"
import type { ReactNode } from "react"
import { HugeiconsIcon } from "@hugeicons/react"
import {
  ArrowLeft01Icon,
  BarnsIcon,
  Calendar03Icon,
  Notification01Icon,
} from "@hugeicons/core-free-icons"
import { cn } from "cn"
import { Espiga } from "@/components/marca"
import { Filtro } from "@/components/filtro"
import { corDoEnvio, IconeDoEnvio, situacaoDoEnvio } from "@/components/envio"
import { BotaoDeTema } from "@/components/tema"
import { Button } from "@/components/ui/button"
import { BotaoLink } from "@/components/botao-link"
import { NativeSelectOption } from "@/components/ui/native-select"
import { useArmazem, useDados } from "@/dados/armazem"
import { escolher, useRecorte } from "@/dados/recorte"
import { alertas } from "@/dominio/calculos"
import { plural } from "@/dominio/formato"
import { nomeDaSafra } from "@/dominio/listas"
import { voltar } from "@/lib/rotas"

const NO_TOPO = "text-titulo hover:bg-secondary [&_svg]:size-[1.375rem]"
const CONTADOR =
  "absolute top-0 right-0 min-w-[20px] rounded-full bg-milho px-1 text-center text-[clamp(12px,0.75rem,15px)] leading-[20px] font-bold text-tinta"

function Atalhos() {
  const armazem = useArmazem()
  const envio = situacaoDoEnvio(armazem)
  const avisos = alertas(armazem.dados).length
  return (
    <div className="ml-auto flex items-center rounded-full bg-card shadow-papel">
      {/* No celular, a aparência fica em Mais, e o espaço é do título. */}
      <BotaoDeTema className={cn(NO_TOPO, "hidden @5xl/app:inline-flex")} />
      <BotaoLink
        variant="ghost"
        size="icon"
        className={cn("relative", NO_TOPO, corDoEnvio(armazem))}
        para="/envio"
        aria-label={envio.texto}
        title={envio.texto}
      >
        <IconeDoEnvio />
        {(envio.fila > 0 || envio.atencao) && (
          <span className={CONTADOR}>{envio.fila || "!"}</span>
        )}
      </BotaoLink>
      <span aria-hidden="true" className="h-5 border-l" />
      <BotaoLink
        variant="ghost"
        size="icon"
        className={cn("relative", NO_TOPO)}
        para="/alertas"
        aria-label={
          avisos ? plural(avisos, "alerta", "alertas") : "Nenhum alerta"
        }
      >
        <HugeiconsIcon
          icon={Notification01Icon}
          strokeWidth={2}
          aria-hidden="true"
        />
        {avisos > 0 && <span className={CONTADOR}>{avisos}</span>}
      </BotaoLink>
    </div>
  )
}

/** Escolha de fazenda e safra, sempre no topo das telas que dependem dela. */
function EscolhaDoRecorte({ filtro }: { filtro?: ReactNode }) {
  const { fazendas } = useDados()
  const { safra, fazenda, safras } = useRecorte()
  if (!safras.length && fazendas.length < 2 && !filtro) return null
  const estilo = "flex-1 sm:max-w-64"
  return (
    <div className="filtros mx-auto flex max-w-6xl gap-2 px-4 pt-1 pb-3 @5xl/app:px-8 @5xl/app:pt-3 @5xl/app:pb-0">
      {fazendas.length > 1 && (
        <Filtro
          icone={BarnsIcon}
          className={estilo}
          aria-label="Fazenda"
          value={fazenda?.id ?? ""}
          onChange={(e) => escolher({ fazendaId: e.target.value })}
        >
          <NativeSelectOption value="">Todas as fazendas</NativeSelectOption>
          {fazendas.map((f) => (
            <NativeSelectOption key={f.id} value={f.id}>
              {f.nome}
            </NativeSelectOption>
          ))}
        </Filtro>
      )}
      {safras.length > 0 && (
        <Filtro
          icone={Calendar03Icon}
          className={estilo}
          aria-label="Safra"
          value={safra?.id}
          onChange={(e) => escolher({ safraId: e.target.value })}
        >
          {safras.map((s) => (
            <NativeSelectOption key={s.id} value={s.id}>
              {nomeDaSafra(s)}
            </NativeSelectOption>
          ))}
        </Filtro>
      )}
      {filtro}
    </div>
  )
}

export function Pagina({
  titulo,
  voltarPara,
  acao,
  comRecorte,
  filtro,
  estreita,
  foto,
  className,
  children,
}: {
  titulo: string
  /** Tela para onde a seta volta quando não há histórico. Sem ela, a página é uma das principais. */
  voltarPara?: string
  acao?: ReactNode
  comRecorte?: boolean
  filtro?: ReactNode
  /** Largura de leitura, para formulários e textos. */
  estreita?: boolean
  /** Foto por trás do título, no celular. */
  foto?: string
  /** Variação visual da tela sem alterar sua navegação ou dados. */
  className?: string
  children: ReactNode
}) {
  const semInternet = useArmazem().conexao === "sem_conexao"
  const h1 = useRef<HTMLHeadingElement>(null)
  useEffect(() => {
    document.title = `${titulo} - MilhoGestor`
  }, [titulo])
  useEffect(() => {
    // Quem usa leitor de tela ouve o título da nova tela.
    if (history.state?.interno) h1.current?.focus({ preventScroll: true })
  }, [])

  const largura = estreita ? "max-w-2xl" : "max-w-6xl"
  return (
    <div className={cn("pagina-shell", className)}>
      <header className="cabecalho @container sticky top-0 z-20 bg-background pt-[env(safe-area-inset-top)] @5xl/app:static">
        {foto && (
          <div
            className="absolute inset-0 -z-10 overflow-hidden [mask-image:linear-gradient(105deg,transparent_25%,black),linear-gradient(to_top,transparent,black_35%)] [mask-composite:intersect] opacity-10 @5xl/app:hidden"
            aria-hidden="true"
          >
            <img src={foto} alt="" className="size-full object-cover" />
          </div>
        )}
        {/* Com letra muito grande, o título desce para a linha de baixo. */}
        <div
          className={cn(
            "mx-auto flex min-h-14 flex-wrap items-center gap-x-2 px-4 py-2 @5xl/app:gap-x-4 @5xl/app:px-8 @5xl/app:pt-6",
            largura
          )}
        >
          {voltarPara ? (
            <Button
              variant="ghost"
              size="icon"
              className={cn("-ml-3", NO_TOPO)}
              aria-label="Voltar"
              onClick={() => voltar(voltarPara)}
            >
              <HugeiconsIcon
                icon={ArrowLeft01Icon}
                strokeWidth={2}
                className="size-6"
                aria-hidden="true"
              />
            </Button>
          ) : (
            <Espiga className="-ml-1 size-9 @max-[26rem]:hidden @5xl/app:hidden" />
          )}
          <h1
            ref={h1}
            tabIndex={-1}
            className="min-w-0 flex-1 text-[1.35rem] leading-tight font-bold tracking-[-0.035em] text-titulo outline-none @max-xs:order-last @max-xs:basis-full @5xl/app:text-[2rem]"
          >
            {titulo}
          </h1>
          {acao && <div className="hidden @5xl/app:block">{acao}</div>}
          <Atalhos />
        </div>
        {comRecorte && <EscolhaDoRecorte filtro={filtro} />}
        <div role="status">
          {semInternet && (
            <p className="bg-milho px-2 py-1.5 text-center text-sm font-semibold text-tinta">
              Sem internet. Tudo fica guardado no aparelho.
            </p>
          )}
        </div>
      </header>
      <div
        className={cn(
          "conteudo mx-auto px-4 pt-3 pb-4 @5xl/app:px-8 @5xl/app:py-6",
          largura
        )}
      >
        {acao && <div className="mb-4 grid @5xl/app:hidden">{acao}</div>}
        {children}
      </div>
    </div>
  )
}
