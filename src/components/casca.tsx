import { DEMO } from "@/lib/rotas"
import { useAvisosDoCelular } from "@/components/avisos"
import { useEffect } from "react"
import type { ReactNode } from "react"
import { HugeiconsIcon } from "@hugeicons/react"
import type { IconSvgElement } from "@hugeicons/react"
import {
  Add01Icon,
  ArrowLeft01Icon,
  BarnsIcon,
  Calendar03Icon,
  ChartHistogramIcon,
  CloudAngledRainIcon,
  Coins01Icon,
  CrownIcon,
  Home01Icon,
  Menu01Icon,
  NotebookTextIcon,
  Plant03Icon,
  SaleTag02Icon,
  SmartPhone01Icon,
  SunCloud02Icon,
  UserCircleIcon,
} from "@hugeicons/core-free-icons"
import { cn } from "cn"
import { IconeDoEnvio, situacaoDoEnvio } from "@/components/envio"
import { ANDROID } from "@/lib/android"
import { EspigaIcon, SacoDeAduboIcon, SementesIcon } from "@/components/icones"
import { Marca } from "@/components/marca"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { BotaoLink } from "@/components/botao-link"
import { useArmazem } from "@/dados/armazem"
import { COMERCIAL } from "@/lib/distribuicao"
import { buscarCotacoes } from "@/dados/cotacao"
import { INICIO_APP, Link, useEndereco } from "@/lib/rotas"
import { useTelaLivre } from "@/lib/versao"

export type ItemDeMenu = { rota: string; nome: string; icone: IconSvgElement }

export const LAVOURA: ItemDeMenu[] = [
  { rota: "/fazendas", nome: "Fazendas e talhões", icone: BarnsIcon },
  { rota: "/safras", nome: "Safras", icone: Calendar03Icon },
  { rota: "/plantios", nome: "Plantios", icone: SementesIcon },
  { rota: "/diario", nome: "Diário de campo", icone: NotebookTextIcon },
  { rota: "/lavoura", nome: "Estágio da lavoura", icone: Plant03Icon },
  { rota: "/chuva", nome: "Chuva", icone: CloudAngledRainIcon },
  ...(!COMERCIAL
    ? [{ rota: "/tempo", nome: "Previsão do tempo", icone: SunCloud02Icon }]
    : []),
  { rota: "/colheitas", nome: "Colheitas", icone: EspigaIcon },
]
export const GESTAO: ItemDeMenu[] = [
  { rota: "/financeiro", nome: "Financeiro", icone: Coins01Icon },
  { rota: "/vendas", nome: "Vendas", icone: SaleTag02Icon },
  { rota: "/insumos", nome: "Insumos", icone: SacoDeAduboIcon },
  { rota: "/relatorios", nome: "Relatórios", icone: ChartHistogramIcon },
]
export const menuDaConta = (local: boolean): ItemDeMenu[] => [
  { rota: "/perfil", nome: "Meu perfil", icone: UserCircleIcon },
  ...(!ANDROID || !local
    ? [{ rota: "/plano", nome: "Meu plano", icone: CrownIcon }]
    : []),
  ...(ANDROID
    ? [
        {
          rota: "/envio",
          nome: "Dados e atualizações",
          icone: SmartPhone01Icon,
        },
      ]
    : []),
]

const BARRA: ItemDeMenu[] = [
  { rota: INICIO_APP, nome: "Início", icone: Home01Icon },
  { rota: "/diario", nome: "Diário", icone: NotebookTextIcon },
  DEMO ? { rota: "/fazendas", nome: "Fazendas", icone: BarnsIcon } : { rota: "/registrar", nome: "Registrar", icone: Add01Icon },
  { rota: "/financeiro", nome: "Financeiro", icone: Coins01Icon },
  { rota: "/mais", nome: "Mais", icone: Menu01Icon },
]

function useRotaAtiva() {
  const caminho = useEndereco().split("?")[0]
  return (rota: string) =>
    rota === "/" || rota === "/painel"
      ? caminho === rota
      : caminho.startsWith(rota)
}

function MenuLateral() {
  const ativa = useRotaAtiva()
  const armazem = useArmazem()
  const grupos: [string, ItemDeMenu[]][] = [
    ["Lavoura", LAVOURA],
    ["Gestão", GESTAO],
    ["Conta", menuDaConta(armazem.local)],
  ]
  const item = ({ rota, nome, icone }: ItemDeMenu) => (
    <li key={rota}>
      <Link
        para={rota}
        aria-current={ativa(rota) ? "page" : undefined}
        className={cn(
          "item-lateral flex min-h-11 items-center gap-3 rounded-xl px-3 py-2 leading-tight focus-visible:outline-milho pointer-fine:min-h-9 pointer-fine:py-1.5",
          ativa(rota)
            ? "bg-white/13 font-bold text-white [&_svg]:text-milho"
            : "font-medium text-lateral-texto hover:bg-white/8 hover:text-white"
        )}
      >
        <HugeiconsIcon
          icon={icone}
          strokeWidth={2}
          className="size-5 shrink-0"
          aria-hidden="true"
        />
        {nome}
      </Link>
    </li>
  )
  return (
    <nav
      aria-label="Menu principal"
      className="menu-lateral fixed inset-y-0 left-0 z-30 hidden w-64 flex-col gap-2 overflow-y-auto bg-lateral p-3 @5xl/app:flex"
    >
      <Link
        para={INICIO_APP}
        className="rounded-lg px-2 pt-2 focus-visible:outline-milho"
      >
        <Marca fundo="escuro" />
      </Link>
      <BotaoLink
        para="/registrar"
        aria-current={ativa("/registrar") ? "page" : undefined}
        className="bg-milho text-tinta hover:bg-[#ffda62] focus-visible:outline-white aria-[current=page]:bg-milho-claro aria-[current=page]:text-titulo aria-[current=page]:ring-2 aria-[current=page]:ring-milho aria-[current=page]:ring-offset-2 aria-[current=page]:ring-offset-lateral"
      >
        <HugeiconsIcon
          icon={Add01Icon}
          strokeWidth={2.5}
          data-icon="inline-start"
          aria-hidden="true"
        />
        Registrar
      </BotaoLink>
      <div className="menu-lateral-grupos">
        <ul className="flex flex-col gap-1">
          {item({ rota: INICIO_APP, nome: "Início", icone: Home01Icon })}
        </ul>
        {grupos.filter(([nome]) => !DEMO || nome !== "Conta").map(([nome, grupo], i) => (
          <ul
            key={i}
            className="flex flex-col gap-0.5 border-t border-white/15 pt-2"
          >
            <li className="px-3 pb-1 text-xs font-semibold text-white/55">
              {nome}
            </li>
            {grupo.map(item)}
          </ul>
        ))}
      </div>
      <div className="menu-lateral-rodape mt-auto flex shrink-0 flex-col gap-1 border-t border-white/15 pt-2">
        {!ANDROID && (
          <Link
            para="/"
            className="flex min-h-11 items-center gap-3 rounded-xl px-3 py-2 text-sm font-medium text-lateral-texto hover:bg-white/10 hover:text-white focus-visible:outline-milho [&_svg]:size-5 [&_svg]:shrink-0"
          >
            <HugeiconsIcon
              icon={ArrowLeft01Icon}
              strokeWidth={2}
              aria-hidden="true"
            />
            Voltar à página inicial
          </Link>
        )}
        {!DEMO && <Link
          para="/envio"
          aria-current={ativa("/envio") ? "page" : undefined}
          className="flex min-h-11 items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium text-lateral-texto hover:bg-white/10 focus-visible:outline-milho aria-[current=page]:bg-white/15 aria-[current=page]:font-bold aria-[current=page]:text-white [&_svg]:size-5 [&_svg]:shrink-0"
        >
          <IconeDoEnvio />
          {situacaoDoEnvio(armazem).texto}
        </Link>}
      </div>
    </nav>
  )
}

function BarraInferior() {
  const ativa = useRotaAtiva()
  const indice = BARRA.findIndex(({ rota }) => ativa(rota))
  return (
    <nav
      aria-label="Menu principal"
      className="barra fixed inset-x-0 bottom-0 z-30 @5xl/app:hidden"
    >
      <div className="relative isolate mx-auto max-w-lg rounded-[32px] bg-card/95 backdrop-blur-xl [--recuo-aba:9px]">
        <div
          aria-hidden="true"
          className="selecao-abas pointer-events-none absolute top-(--recuo-aba) left-0 -z-10 flex w-1/5 justify-center"
          style={{
            transform: `translateX(${Math.max(0, indice) * 100}%)`,
            opacity: indice < 0 ? 0 : 1,
          }}
        >
          <span className="h-[min(2rem,36px)] w-[min(3.25rem,15vw)] rounded-full bg-primary/15" />
        </div>
        <ul className="grid grid-cols-5">
          {BARRA.map(({ rota, nome, icone }) => (
            <li key={rota}>
              <Link
                para={rota}
                aria-current={ativa(rota) ? "page" : undefined}
                className={cn(
                  "aba flex flex-col items-center gap-[4px] rounded-3xl py-(--recuo-aba) text-[clamp(12px,3.4vw,0.8125rem)] leading-tight tracking-tight focus-visible:-outline-offset-4",
                  ativa(rota)
                    ? "font-bold text-primary"
                    : "font-semibold text-muted-foreground"
                )}
              >
                <span
                  className={cn(
                    "grid h-[min(2rem,36px)] w-[min(3.25rem,15vw)] place-items-center",
                    rota === "/registrar" &&
                      "rounded-full bg-milho text-tinta shadow-(--sombra-botao)"
                  )}
                >
                  <HugeiconsIcon
                    icon={icone}
                    strokeWidth={rota === "/registrar" ? 2.5 : 2}
                    className="size-[min(1.5rem,29px)]"
                    aria-hidden="true"
                  />
                </span>
                {nome}
              </Link>
            </li>
          ))}
        </ul>
      </div>
    </nav>
  )
}

/** Moldura das telas de quem entrou: menu, avisos de conexão e o conteúdo. */
export function Casca({
  semBarra,
  children,
}: {
  semBarra?: boolean
  children: ReactNode
}) {
  const { conexao, semArmazenamento, pendentes } = useArmazem()
  // Busca ao abrir o app, para o preço já estar no aparelho quando a pessoa criar a safra.
  useEffect(buscarCotacoes, [])
  useAvisosDoCelular()
  // Formulário guarda o que foi digitado, e o relatório, os filtros e o PDF em preparo.
  const relatorio = useEndereco().startsWith("/relatorios")
  useTelaLivre(!semBarra && !relatorio)
  const avisoEntrada = conexao === "entrar" && (
    <Alert variant="warning" className="shadow-lg">
      <AlertTitle>Entre de novo para enviar seus registros</AlertTitle>
      <AlertDescription className="flex flex-col items-start gap-3">
        {pendentes.length
          ? "Eles continuam guardados neste aparelho."
          : "Seu acesso venceu."}
        <BotaoLink size="sm" para="/entrar">
          Entrar
        </BotaoLink>
      </AlertDescription>
    </Alert>
  )
  return (
    <div className="@5xl/app:pl-[17.5rem]">
      <MenuLateral />
      <main
        className={cn(
          "@container/tela min-h-svh",
          !semBarra &&
            "pb-[calc(5.5rem+env(safe-area-inset-bottom))] @5xl/app:pb-0"
        )}
      >
        {DEMO && (
          <div className="flex flex-wrap items-center justify-between gap-x-4 bg-secondary px-4 py-2 text-sm font-semibold">
            Fazenda de exemplo · Somente leitura
            <Link para="/" className="inline-flex min-h-11 items-center underline @5xl/app:hidden">Voltar à página inicial</Link>
          </div>
        )}
        {children}
        {semBarra && avisoEntrada && (
          <div className="sticky bottom-20 mx-auto max-w-2xl px-4 @5xl/app:bottom-6">
            {avisoEntrada}
          </div>
        )}
        {semArmazenamento && (
          <div className="mx-auto max-w-2xl px-4 pb-6">
            <Alert variant="destructive">
              <AlertTitle>Este navegador não deixa guardar dados</AlertTitle>
              <AlertDescription>
                Saia da janela anônima ou libere espaço no aparelho e abra o
                MilhoGestor de novo.
              </AlertDescription>
            </Alert>
          </div>
        )}
      </main>
      {!semBarra && avisoEntrada && (
        // Fora do main para ficar acima das notificações (z-40) e abaixo das janelas (z-50).
        <div className="aviso-entrada sticky bottom-[calc(5rem+env(safe-area-inset-bottom))] z-[45] mx-auto max-w-2xl px-4 @5xl/app:bottom-6 @5xl/app:mb-6">
          {avisoEntrada}
        </div>
      )}
      {!semBarra && <BarraInferior />}
    </div>
  )
}
