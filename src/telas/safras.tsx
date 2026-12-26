import { HugeiconsIcon } from "@hugeicons/react"
import { Add01Icon, Calendar03Icon } from "@hugeicons/core-free-icons"
import { Lista, Vazio } from "@/components/lista"
import { Pagina } from "@/components/pagina"
import { TelaDeRegistro } from "@/components/registro"
import { BotaoLink } from "@/components/botao-link"
import { useDados } from "@/dados/armazem"
import { useCotacao } from "@/dados/cotacao"
import { escolher, useRecorte } from "@/dados/recorte"
import { resumo } from "@/dominio/calculos"
import { anoAgricola, dataBR, dinheiro, epocaDoMes, numero, paraCampo } from "@/dominio/formato"
import { opcoesDe } from "@/dominio/formulario"
import { EPOCAS, nomeDaSafra } from "@/dominio/listas"

export function Safras() {
  const d = useDados()
  const { safras } = useRecorte()
  const nova = (
    <BotaoLink para="/safras/nova">
      <HugeiconsIcon icon={Add01Icon} strokeWidth={2} data-icon="inline-start" aria-hidden="true" />
      Nova safra
    </BotaoLink>
  )
  const linhas = safras.map((s) => ({ ...s, r: resumo(d, { safraId: s.id, fazendaId: null }) }))
  return (
    <Pagina titulo="Safras" acao={linhas.length > 0 && nova}>
      {linhas.length ? (
        <Lista
          linhas={linhas}
          tabela="safras"
          rota={(s) => `/safras/${s.id}`}
          nome="Safra"
          icone={() => Calendar03Icon}
          titulo={nomeDaSafra}
          detalhe={(s) => (s.preco_saca_previsto ? `Preço previsto: ${dinheiro(s.preco_saca_previsto)} por saca` : "Sem preço previsto")}
          valor={(s) => `${numero(s.r.areaPlantada)} ha`}
          colunas={[
            { titulo: "Área plantada", valor: (s) => `${numero(s.r.areaPlantada)} ha`, numero: true },
            { titulo: "Produção estimada", valor: (s) => (s.r.producaoEstimada || s.r.areaColhida ? `${numero(s.r.producaoEstimada, 0)} sc${s.r.semEstimativa ? " (parcial)" : ""}` : "Sem estimativa"), numero: true },
            { titulo: "Preço previsto", valor: (s) => (s.preco_saca_previsto ? dinheiro(s.preco_saca_previsto) : "Não informado"), numero: true },
          ]}
        />
      ) : (
        <Vazio icone={Calendar03Icon} titulo="Crie a safra que você vai acompanhar" texto="Plantios, gastos e colheitas ficam separados por safra.">
          {nova}
        </Vazio>
      )}
    </Pagina>
  )
}

export function FormularioSafra({ id }: { id?: string }) {
  const { safras, perfis } = useDados()
  const cotacao = useCotacao()
  // O CEPEA usa a saca de 60 kg. As contas do app usam a do perfil.
  const peso = perfis[0]?.peso_saca_kg ?? 60
  const preco = cotacao && Math.round((cotacao.valor * peso * 100) / 60) / 100
  const atual = Number(anoAgricola().slice(0, 4))
  const anos = Array.from({ length: 8 }, (_, i) => `${atual + 1 - i}/${atual + 2 - i}`)
  const linha = safras.find((s) => s.id === id)
  if (linha && !anos.includes(linha.ano_agricola)) anos.push(linha.ano_agricola)
  return (
    <TelaDeRegistro
      tabela="safras"
      id={id}
      nome="safra"
      genero="a"
      voltarPara="/safras"
      padrao={{ ano_agricola: anoAgricola(), epoca: epocaDoMes(), preco_saca_previsto: paraCampo(preco) }}
      campos={() => [
        { nome: "epoca", rotulo: "Época", tipo: "escolha", obrigatorio: true, opcoes: opcoesDe(EPOCAS), meia: true },
        { nome: "ano_agricola", rotulo: "Ano agrícola", tipo: "escolha", obrigatorio: true, opcoes: anos.map((a) => ({ valor: a, rotulo: a })), meia: true, ajuda: `Vai de julho a junho. A safrinha plantada no começo de ${atual + 1} é do ano ${atual}/${atual + 1}.` },
        { nome: "preco_saca_previsto", rotulo: "Preço previsto da saca", tipo: "numero", positivo: true, maximo: 100_000, comum: [20, 200], unidade: "R$",
          pronto: preco ? { rotulo: `Usar ${dinheiro(preco)}, preço do CEPEA`, valor: paraCampo(preco) } : undefined,
          ajuda: (cotacao ? `O CEPEA registrou ${dinheiro(cotacao.valor)} por saca de 60 kg em ${dataBR(cotacao.data)}, em Campinas (SP). Na sua região o preço pode ser outro. ` : "") + "Serve para estimar o lucro antes da venda. Você pode mudar quando o mercado mudar.",
        },
      ]}
      conferir={(lido) => ({
        epoca: safras.some((s) => s.id !== id && s.epoca === lido.epoca && s.ano_agricola === lido.ano_agricola) ? "Esta safra já está cadastrada." : undefined,
      })}
      aoSalvar={(nova) => !id && escolher({ safraId: nova })}
    />
  )
}
