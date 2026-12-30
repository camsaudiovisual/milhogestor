import { useState } from "react"
import { BarnsIcon } from "@hugeicons/core-free-icons"
import { Vazio } from "@/components/lista"
import { useRecorte } from "@/dados/recorte"
import { Formulario } from "@/components/formulario"
import type { PropsDoFormulario } from "@/components/formulario"
import type { FotoNova } from "@/components/campo-fotos"
import { Pagina } from "@/components/pagina"
import { BotaoLink } from "@/components/botao-link"
import { Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyTitle } from "@/components/ui/empty"
import { apagar, salvar, useArmazem } from "@/dados/armazem"
import { novoId } from "@/dados/local"
import type { Gravavel, Linha } from "@/dados/local"
import { paraCampo } from "@/dominio/formato"
import type { Campo, Lido, Valores } from "@/dominio/formulario"
import { dependentes } from "@/dominio/ligacoes"

/** Texto de cada coluna da linha, para preencher o formulário. */
function paraValores(linha: object): Valores {
  return Object.fromEntries(
    Object.entries(linha).map(([k, v]) => [k, typeof v === "number" ? paraCampo(v) : typeof v === "boolean" ? (v ? "sim" : "") : typeof v === "string" ? v : ""])
  )
}

export function FaltaTalhao({ titulo, voltarPara }: { titulo: string; voltarPara?: string }) {
  const { fazenda, safra } = useRecorte()
  return (
    <Pagina titulo={titulo} voltarPara={voltarPara}>
      <Vazio icone={BarnsIcon} titulo="Primeiro, cadastre um talhão" texto={fazenda ? `A fazenda ${fazenda.nome} ainda não tem talhões.` : "Todo registro do campo fica ligado a um talhão da fazenda."}>
        {fazenda ? (
          <BotaoLink para={`/talhoes/novo?fazenda=${fazenda.id}`}>Cadastrar talhão</BotaoLink>
        ) : (
          <BotaoLink para="/fazendas">Ir para fazendas e talhões</BotaoLink>
        )}
        {!voltarPara && fazenda && safra && <BotaoLink para="/despesas/nova" variant="outline">Registrar despesa da fazenda</BotaoLink>}
      </Vazio>
    </Pagina>
  )
}

export function NaoEncontrado({ voltarPara }: { voltarPara: string }) {
  return (
    <Pagina titulo="Registro não encontrado" voltarPara={voltarPara} estreita>
      <Empty>
        <EmptyHeader>
          <EmptyTitle>Este registro não está mais aqui</EmptyTitle>
          <EmptyDescription>Ele pode ter sido apagado neste ou em outro aparelho.</EmptyDescription>
        </EmptyHeader>
        <EmptyContent>
          <BotaoLink para={voltarPara}>
            Voltar para a lista
          </BotaoLink>
        </EmptyContent>
      </Empty>
    </Pagina>
  )
}

type Props<T extends Gravavel> = Pick<PropsDoFormulario, "campos" | "aoMudar" | "confirmarAntesDeSalvar" | "contas" | "icones" | "topo" | "children"> & {
  tabela: T
  /** Sem id, o formulário cria um registro novo. */
  id?: string
  nome: string
  genero: "a" | "o"
  voltarPara: string
  /** Valores de um registro novo. */
  padrao: Valores
  /** Ajusta os valores ao abrir um registro já salvo. */
  deLinha?: (linha: Linha<T>) => Valores
  /** Converte o que foi lido da tela nas colunas da tabela. */
  paraLinha?: (lido: Lido) => Lido
  conferir?: (lido: Lido, linha: Linha<T> | undefined) => Record<string, string | undefined>
  comFotos?: boolean
  /** Troca a gravação do registro novo, quando ele leva outros junto. */
  gravarNovo?: (linha: Linha<T>, fotos: FotoNova[], lido: Lido) => Promise<void>
  aoSalvar?: (id: string) => void
  /** Tela para onde ir depois de apagar, quando a anterior era a do próprio registro. */
  aoApagarIrPara?: string
}

/** O que veio pronto no endereço, como a fala que virou registro. Só entra o que é campo desta tela. */
function doEndereco(campos: Campo[]): Valores {
  const pedido = new URLSearchParams(location.search)
  return Object.fromEntries(campos.filter((c) => pedido.get(c.nome)).map((c) => [c.nome, pedido.get(c.nome)!.slice(0, 200)]))
}

const igual = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b)

/** Formulário ligado a uma tabela: cria, edita e apaga. */
export function TelaDeRegistro<T extends Exclude<Gravavel, "perfis">>(props: Props<T>) {
  const { tabela, id, voltarPara, ...opcoes } = props
  const { dados, pendentes } = useArmazem()
  const linha = id ? (dados[tabela] as Linha<T>[]).find((l) => l.id === id) : undefined
  if (id && pendentes.some((p) => p.chave === `${tabela}/${id}` && p.desfazer))
    return (
      <Pagina titulo="Aguarde a conexão para editar" voltarPara={voltarPara} estreita>
        <p>Você descartou uma mudança. Quando a internet voltar, o app vai buscar a versão salva no servidor.</p>
        <BotaoLink className="mt-4" para="/envio">Ver envio</BotaoLink>
      </Pagina>
    )
  if (id && !linha) return <NaoEncontrado voltarPara={voltarPara} />
  const usado = linha ? dependentes(dados, tabela, linha.id) : null
  return <RegistroEditavel key={`${tabela}/${id}`} {...opcoes} tabela={tabela} voltarPara={voltarPara} linha={linha} usado={usado} />
}

function RegistroEditavel<T extends Exclude<Gravavel, "perfis">>({
  tabela, linha, usado, nome, genero, voltarPara, padrao, deLinha, paraLinha, conferir, comFotos, gravarNovo, aoSalvar, aoApagarIrPara, ...resto
}: Omit<Props<T>, "id"> & { linha?: Linha<T>; usado: string | null }) {
  // Depois de um descarte, a referência é a linha recuperada, que a pessoa realmente viu no formulário.
  const [aoAbrir] = useState(linha)
  // Um só para esta tela: tentar salvar de novo nunca cria outro registro.
  const [idNovo] = useState(novoId)
  const { recorte } = useRecorte()
  const porSafra = !linha && ["diario", "plantios", "colheitas", "despesas", "vendas", "acompanhamentos"].includes(tabela)
  const Nome = nome[0].toUpperCase() + nome.slice(1)
  return (
    <Formulario
      {...resto}
      escopoRascunho={porSafra ? `${recorte.fazendaId ?? "todas"}-${recorte.safraId ?? "sem-safra"}` : undefined}
      titulo={linha ? `Editar ${nome}` : `${genero === "a" ? "Nova" : "Novo"} ${nome}`}
      voltarPara={voltarPara}
      inicial={linha ? { ...paraValores(linha), ...deLinha?.(linha) } : { ...padrao, ...doEndereco(resto.campos(padrao)) }}
      conferir={(lido) => conferir?.(lido, linha) ?? {}}
      fotos={comFotos ? ((linha as { fotos?: string[] } | undefined)?.fotos ?? []) : undefined}
      avisoDeSalvo={`${Nome} ${genero === "a" ? "salva" : "salvo"}`}
      gravar={async (lido, fotos, soNaTela) => {
        const colunas = paraLinha ? paraLinha(lido) : lido
        // Só o que a pessoa mudou: o resto pode ter chegado de outro aparelho com esta tela aberta.
        const mudou = Object.entries(colunas).filter(([k, v]) => !soNaTela.includes(k) && (!aoAbrir || !igual(v, aoAbrir[k as keyof Linha<T>])))
        const nova = { ...(comFotos && { fotos: [] }), ...linha, ...Object.fromEntries(mudou), id: linha?.id ?? idNovo }
        if (!linha && gravarNovo) await gravarNovo(nova as unknown as Linha<T>, fotos.novas, lido)
        else await salvar(tabela, nova as unknown as Linha<T>, fotos, mudou.map(([k]) => k))
        aoSalvar?.(nova.id)
      }}
      apagar={
        linha && {
          nome,
          impedimento: usado ? `Antes, apague o que depende dele: ${usado}.`.replace("dele", genero === "a" ? "dela" : "dele") : null,
          confirmar: () => apagar(tabela, linha),
          irPara: aoApagarIrPara,
        }
      }
    />
  )
}
