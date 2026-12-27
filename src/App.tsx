import { Component, lazy, Suspense, useEffect } from "react"
import type { ReactNode } from "react"
import { Casca } from "@/components/casca"
import { Espiga } from "@/components/marca"
import { Button } from "@/components/ui/button"
import { Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyTitle } from "@/components/ui/empty"
import { Skeleton } from "@/components/ui/skeleton"
import { sincronizar, useArmazem } from "@/dados/armazem"
import { useConta } from "@/dados/conta"
import { configurado } from "@/dados/supabase"
import { navegar, useEndereco } from "@/lib/rotas"
import { AceitarTermos, Cadastro, Entrar, InicioSemConta, NovaSenha, RecuperarSenha, SemConfiguracao } from "@/telas/acesso"
import { SEM_CONTA } from "@/lib/android"
import { Colheitas, FormularioColheita } from "@/telas/colheitas"
import { Chuva } from "@/telas/chuva"
import { TempoDaFazenda } from "@/telas/tempo"
import { Comecar } from "@/telas/comecar"
import { Alertas, Envio, Mais, Novidades, Perfil, Plano, Privacidade } from "@/telas/conta"
import { DiarioDeCampo, FormularioDiario } from "@/telas/diario"
import { DetalheDoTalhao, Fazendas, FormularioFazenda, FormularioTalhao } from "@/telas/fazendas"
import { Financeiro, FormularioDespesa } from "@/telas/financeiro"
import { FormularioInsumo, Insumos } from "@/telas/insumos"
import { FormularioAcompanhamento, Lavoura } from "@/telas/lavoura"
import { Painel } from "@/telas/painel"
import { FormularioPlantio, Plantios } from "@/telas/plantios"
import { Registrar } from "@/telas/registrar"
import { FormularioSafra, Safras } from "@/telas/safras"
import { FormularioVenda, Vendas } from "@/telas/vendas"

const Relatorios = lazy(() => import("@/telas/relatorios"))

type Tela = (id?: string) => ReactNode
const PRINCIPAIS: Record<string, Tela> = {
  "/": () => <Painel />,
  "/registrar": () => <Registrar />,
  "/diario": () => <DiarioDeCampo />,
  "/financeiro": () => <Financeiro />,
  "/mais": () => <Mais />,
  "/fazendas": () => <Fazendas />,
  "/safras": () => <Safras />,
  "/plantios": () => <Plantios />,
  "/lavoura": () => <Lavoura />,
  "/colheitas": () => <Colheitas />,
  "/chuva": () => <Chuva />,
  "/tempo": () => <TempoDaFazenda />,
  "/vendas": () => <Vendas />,
  "/insumos": () => <Insumos />,
  "/relatorios": () => <Relatorios />,
  "/alertas": () => <Alertas />,
  "/envio": () => <Envio />,
  "/novidades": () => <Novidades />,
  "/plano": () => <Plano />,
  "/talhoes/:id": (id) => <DetalheDoTalhao id={id!} />,
}
/** Telas com botão de salvar, sem a barra de baixo. */
const FORMULARIOS: Record<string, Tela> = {
  "/perfil": () => <Perfil />,
  "/comecar": () => <Comecar />,
  "/fazendas/nova": () => <FormularioFazenda />,
  "/fazendas/:id": (id) => <FormularioFazenda id={id} />,
  "/talhoes/novo": () => <FormularioTalhao />,
  "/talhoes/:id/editar": (id) => <FormularioTalhao id={id} />,
  "/safras/nova": () => <FormularioSafra />,
  "/safras/:id": (id) => <FormularioSafra id={id} />,
  "/plantios/novo": () => <FormularioPlantio />,
  "/plantios/:id": (id) => <FormularioPlantio id={id} />,
  "/diario/novo": () => <FormularioDiario />,
  "/diario/:id": (id) => <FormularioDiario id={id} />,
  "/lavoura/novo": () => <FormularioAcompanhamento />,
  "/lavoura/:id": (id) => <FormularioAcompanhamento id={id} />,
  "/colheitas/nova": () => <FormularioColheita />,
  "/colheitas/:id": (id) => <FormularioColheita id={id} />,
  "/vendas/nova": () => <FormularioVenda />,
  "/vendas/:id": (id) => <FormularioVenda id={id} />,
  "/insumos/novo": () => <FormularioInsumo />,
  "/insumos/:id": (id) => <FormularioInsumo id={id} />,
  "/despesas/nova": () => <FormularioDespesa />,
  "/despesas/:id": (id) => <FormularioDespesa id={id} />,
}

const UUID = /[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}/

function Carregando() {
  return (
    <div className="mx-auto max-w-6xl p-4 @5xl/app:px-8 @5xl/app:pt-8" role="status" aria-label="Carregando">
      <Skeleton className="h-9 w-48" />
      <div className="mt-6 grid gap-4 @5xl/app:grid-cols-2">
        <Skeleton className="h-72 rounded-2xl" />
        <Skeleton className="h-72 rounded-2xl" />
      </div>
    </div>
  )
}

/** Primeiro acesso neste aparelho e a busca dos dados falhou: nunca mostrar como se a conta estivesse vazia. */
function PrimeiraBuscaFalhou({ venceu }: { venceu: boolean }) {
  return (
    <Empty className="min-h-svh">
      <Espiga className="size-16" />
      <EmptyHeader>
        <EmptyTitle>Não deu para buscar seus dados</EmptyTitle>
        <EmptyDescription>
          {venceu
            ? "Seu acesso venceu antes da primeira busca neste aparelho. Entre de novo para continuar."
            : "É o primeiro acesso neste aparelho e ele precisa de internet. Depois disso, o app abre até sem sinal."}
        </EmptyDescription>
      </EmptyHeader>
      <EmptyContent>
        <Button size="lg" onClick={() => (venceu ? navegar("/entrar") : void sincronizar({ baixar: true }))}>
          {venceu ? "Entrar" : "Tentar de novo"}
        </Button>
      </EmptyContent>
    </Empty>
  )
}

/** Um erro em uma tela não derruba o resto do app. */
class SeDerErro extends Component<{ children: ReactNode }, { erro: boolean }> {
  state = { erro: false }
  static getDerivedStateFromError = () => ({ erro: true })
  render() {
    if (!this.state.erro) return this.props.children
    return (
      <Empty className="min-h-[70svh]">
        <EmptyHeader>
          <EmptyTitle>Esta tela deu problema</EmptyTitle>
          <EmptyDescription>Seus registros continuam guardados. Abra o app de novo; se não resolver, volte para o início.</EmptyDescription>
        </EmptyHeader>
        <EmptyContent>
          <Button onClick={() => location.reload()}>Abrir de novo</Button>
          <Button variant="outline" onClick={() => navegar("/")}>
            Ir para o início
          </Button>
        </EmptyContent>
      </Empty>
    )
  }
}

function Redirecionar({ para }: { para: string }) {
  useEffect(() => navegar(para, true), [para])
  return null
}

export default function App() {
  const endereco = useEndereco()
  const caminho = endereco.split("?")[0]
  const { situacao, trocandoSenha } = useConta()
  const armazem = useArmazem()

  if (!configurado) return <SemConfiguracao />
  if (caminho === "/privacidade") return <Privacidade />
  if (SEM_CONTA && situacao !== "dentro") return situacao === "abrindo" ? <Carregando /> : <InicioSemConta />
  if (SEM_CONTA && (caminho === "/nova-senha" || (armazem.local && ["/entrar", "/plano"].includes(caminho)))) return <Redirecionar para="/" />
  if (trocandoSenha || caminho === "/nova-senha") return situacao === "abrindo" ? <Carregando /> : <NovaSenha />
  if (caminho === "/entrar") return <Entrar />
  if (situacao === "abrindo") return <Carregando />
  if (situacao === "fora") {
    if (caminho === "/cadastro") return <Cadastro />
    if (caminho === "/recuperar-senha") return <RecuperarSenha />
    return <Entrar />
  }

  if (!armazem.aberto || (!armazem.atualizadoEm && armazem.sincronizando)) return <Carregando />
  if (!armazem.atualizadoEm && !armazem.semArmazenamento) return <PrimeiraBuscaFalhou venceu={armazem.conexao === "entrar"} />

  // Conta criada pelo Google: o cadastro não passou pelo aceite.
  const [perfil] = armazem.dados.perfis
  if (!armazem.local && perfil && !perfil.termos_aceitos_em) return <AceitarTermos perfil={perfil} />

  const id = caminho.match(UUID)?.[0]
  const padrao = caminho.replace(UUID, ":id")
  const formulario = FORMULARIOS[padrao]
  const tela = formulario ?? PRINCIPAIS[padrao]
  if (!tela) return <Redirecionar para="/" />
  return (
    <Casca semBarra={Boolean(formulario)}>
      {/* A chave troca o formulário inteiro quando o endereço muda. */}
      <SeDerErro key={endereco}>
        <Suspense fallback={<Carregando />}>{tela(id)}</Suspense>
      </SeDerErro>
    </Casca>
  )
}
