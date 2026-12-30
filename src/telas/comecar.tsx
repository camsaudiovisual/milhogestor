import { useState } from "react"
import { Formulario } from "@/components/formulario"
import { salvarNovos, useDados } from "@/dados/armazem"
import { novoId } from "@/dados/local"
import { escolher } from "@/dados/recorte"
import { planoAtual } from "@/dominio/calculos"
import { anoAgricola, epocaDoMes, hoje, lerNumero, numero } from "@/dominio/formato"
import { opcoesDe } from "@/dominio/formulario"
import type { Campo, Lido } from "@/dominio/formulario"
import { EPOCAS, UFS } from "@/dominio/listas"
import type { Safra } from "@/dominio/tipos"
import { guardarSimulacao, lerSimulacao, validarSimulacao } from "@/lib/simulacao"
import { INICIO_APP } from "@/lib/rotas"
import { FormularioFazenda } from "./fazendas"

const MAXIMO_DE_TALHOES = 20

/** Fazenda, talhões e safra de uma vez, para quem está abrindo o app pela primeira vez. */
export function Comecar() {
  const d = useDados()
  const [simulacao] = useState(() => new URLSearchParams(location.search).get("simulacao") === "1" ? lerSimulacao() : null)
  const [jaTinha] = useState(d.fazendas.length > 0)
  const [ids] = useState(() => ({ fazenda: novoId(), safra: novoId(), despesa: novoId(), talhoes: Array.from({ length: MAXIMO_DE_TALHOES }, novoId) }))
  if (jaTinha) return <FormularioFazenda />

  const pedido = new URLSearchParams(location.search)
  const preco = simulacao?.preco ?? pedido.get("preco")?.slice(0, 20) ?? ""
  const gastos = simulacao ? (validarSimulacao(simulacao).gastos > 0 ? simulacao.gastos : "") : pedido.get("gastos")?.slice(0, 20) ?? ""
  const maximo = Math.min(MAXIMO_DE_TALHOES, planoAtual(d)?.max_talhoes ?? MAXIMO_DE_TALHOES)
  const ano = anoAgricola()
  const quantos = (n: number | null) => (n != null && Number.isInteger(n) && n > 0 ? Math.min(n, maximo) : 0)
  const talhoes = (l: Lido) => ids.talhoes.slice(0, quantos(l.quantos as number | null)).map((id, i) => ({ id, nome: String(l[`talhao_${i}`] ?? "").trim(), area: Number(l[`area_${i}`] ?? 0) }))
  const soma = (l: Lido) => Math.round(talhoes(l).reduce((s, t) => s + t.area, 0) * 100) / 100

  return (
    <Formulario
      titulo="Cadastro rápido"
      voltarPara={INICIO_APP}
      inicial={{ quantos: "1", talhao_0: "Talhão 1", epoca: epocaDoMes(), preco, gastos }}
      topo={simulacao ? () => (
        <p className="mb-4 text-muted-foreground">Confira os gastos e o preço da simulação antes de salvar. A previsão de {simulacao.sacas} sacas é só uma referência. Informe a produtividade por hectare ao registrar o plantio.</p>
      ) : undefined}
      campos={(v) => [
        { nome: "nome", rotulo: "Nome da fazenda", tipo: "texto", obrigatorio: true },
        { nome: "municipio", rotulo: "Município", tipo: "texto", obrigatorio: true, meia: true },
        { nome: "uf", rotulo: "Estado", tipo: "escolha", obrigatorio: true, opcoes: UFS.map((uf) => ({ valor: uf, rotulo: uf })), meia: true },
        { nome: "quantos", rotulo: "Quantos talhões", tipo: "inteiro", obrigatorio: true, positivo: true, maximo, secao: "Talhões", ajuda: "Talhão é cada pedaço da área que você planta e colhe junto." },
        ...Array.from({ length: quantos(lerNumero(v.quantos ?? "")) }, (_, i): Campo[] => [
          { nome: `talhao_${i}`, rotulo: `Nome do talhão ${i + 1}`, tipo: "texto", obrigatorio: true, meia: true },
          { nome: `area_${i}`, rotulo: `Área do talhão ${i + 1}`, tipo: "numero", obrigatorio: true, positivo: true, unidade: "ha", meia: true },
        ]).flat(),
        { nome: "area_total", rotulo: "Área total da fazenda", tipo: "numero", positivo: true, unidade: "ha", ajuda: "Em branco, vale a soma dos talhões." },
        { nome: "epoca", rotulo: "Época", tipo: "escolha", obrigatorio: true, opcoes: opcoesDe(EPOCAS), secao: `Safra ${ano}`, meia: true },
        { nome: "preco", rotulo: "Preço previsto da saca", tipo: "numero", positivo: true, maximo: 100_000, comum: [20, 200], unidade: "R$", meia: true },
        { nome: "gastos", rotulo: "Quanto já gastou nesta safra", tipo: "numero", positivo: true, unidade: "R$", ajuda: "Entra como uma despesa só. Depois você pode trocar pelas despesas detalhadas." },
      ]}
      aoMudar={(v, nome) =>
        nome === "quantos" ? Object.fromEntries(Array.from({ length: quantos(lerNumero(v.quantos)) }, (_, i) => [`talhao_${i}`, v[`talhao_${i}`] || `Talhão ${i + 1}`])) : undefined
      }
      conferir={(l) => {
        const nomes = talhoes(l).map((t) => t.nome.toLocaleLowerCase("pt-BR"))
        const repetido = nomes.findIndex((n, i) => n && nomes.indexOf(n) < i)
        return {
          area_total: l.area_total != null && Number(l.area_total) < soma(l) ? `Os talhões já somam ${numero(soma(l))} ha.` : undefined,
          ...(repetido >= 0 && { [`talhao_${repetido}`]: "Já tem um talhão com este nome." }),
        }
      }}
      contas={(l) => (soma(l) > 0 ? [["Soma dos talhões", `${numero(soma(l))} ha`]] : [])}
      gravar={async (l) => {
        const safraId = d.safras.find((s) => s.ano_agricola === ano && s.epoca === l.epoca)?.id ?? ids.safra
        await salvarNovos([
          { tabela: "fazendas", linha: { id: ids.fazenda, nome: String(l.nome), municipio: String(l.municipio), uf: String(l.uf), area_total_ha: Number(l.area_total ?? soma(l)), observacoes: null } },
          ...(safraId === ids.safra ? [{ tabela: "safras" as const, linha: { id: safraId, epoca: l.epoca as Safra["epoca"], ano_agricola: ano, preco_saca_previsto: l.preco as number | null } }] : []),
          ...talhoes(l).map((t) => ({ tabela: "talhoes" as const, linha: { id: t.id, fazenda_id: ids.fazenda, nome: t.nome, area_ha: t.area, tipo_solo: null, historico: null, observacoes: null } })),
          ...(l.gastos != null
            ? [{
                tabela: "despesas" as const,
                linha: {
                  id: ids.despesa, data: hoje(), categoria: "outras" as const, descricao: "Gastos antes de usar o app", valor: Number(l.gastos), fazenda_id: ids.fazenda, safra_id: safraId,
                  talhao_id: null, insumo_id: null, quantidade: null, fornecedor: null, observacoes: null, pago: true, vencimento: null, sacas: null, fotos: [],
                },
              }]
            : []),
        ])
        guardarSimulacao(null)
        escolher({ safraId, fazendaId: ids.fazenda })
      }}
      avisoDeSalvo="Safra criada. Agora registre o plantio."
    />
  )
}
