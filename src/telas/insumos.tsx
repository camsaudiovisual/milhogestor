import { HugeiconsIcon } from "@hugeicons/react"
import type { IconSvgElement } from "@hugeicons/react"
import { Add01Icon, FlaskConicalIcon, Fuel01Icon, Package01Icon } from "@hugeicons/core-free-icons"
import { Detalhes } from "@/components/detalhes"
import { PulverizadorIcon, SacoDeAduboIcon, SementesIcon } from "@/components/icones"
import { Lista, Vazio } from "@/components/lista"
import { Pagina } from "@/components/pagina"
import { TelaDeRegistro } from "@/components/registro"
import { Badge } from "@/components/ui/badge"
import { BotaoLink } from "@/components/botao-link"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { useDados } from "@/dados/armazem"
import { estoque } from "@/dominio/calculos"
import { dinheiro, quantia } from "@/dominio/formato"
import { opcoesDe } from "@/dominio/formulario"
import { CATEGORIAS_INSUMO, UNIDADES } from "@/dominio/listas"
import { dependentes } from "@/dominio/ligacoes"
import type { CategoriaInsumo } from "@/dominio/tipos"

const ICONES: Record<CategoriaInsumo, IconSvgElement> = {
  semente: SementesIcon,
  fertilizante: SacoDeAduboIcon,
  defensivo: PulverizadorIcon,
  tratamento_semente: FlaskConicalIcon,
  combustivel: Fuel01Icon,
  outro: Package01Icon,
}

export function Insumos() {
  const d = useDados()
  const linhas = d.insumos
    .map((i) => ({ ...i, saldo: estoque(d, i.id).saldo }))
    .sort((a, b) => a.categoria.localeCompare(b.categoria) || a.nome.localeCompare(b.nome, "pt-BR"))
  const novo = (
    <BotaoLink para="/insumos/novo">
      <HugeiconsIcon icon={Add01Icon} strokeWidth={2} data-icon="inline-start" aria-hidden="true" />
      Novo insumo
    </BotaoLink>
  )
  const saldo = (i: (typeof linhas)[number]) => (
    <span className="inline-flex flex-col items-end gap-1">
      {quantia(i.saldo, i.unidade)}
      {i.saldo < 0 ? <Badge variant="destructive">Negativo</Badge> : i.estoque_minimo != null && i.saldo <= i.estoque_minimo && <Badge variant="warning">Estoque baixo</Badge>}
    </span>
  )
  return (
    <Pagina titulo="Insumos" acao={linhas.length > 0 && novo}>
      {linhas.length ? (
        <Lista
          linhas={linhas}
          tabela="insumos"
          rota={(i) => `/insumos/${i.id}`}
          nome="Insumo"
          icone={(i) => ICONES[i.categoria]}
          titulo={(i) => i.nome}
          detalhe={(i) => CATEGORIAS_INSUMO[i.categoria]}
          valor={saldo}
          colunas={[
            { titulo: "Categoria", valor: (i) => CATEGORIAS_INSUMO[i.categoria] },
            { titulo: "Fornecedor", valor: (i) => i.fornecedor ?? "Não informado" },
            { titulo: "Preço de compra", valor: (i) => (i.preco_compra == null ? "Não informado" : `${dinheiro(i.preco_compra)} por ${i.unidade}`), numero: true },
            { titulo: "Estoque", valor: saldo, numero: true },
          ]}
        />
      ) : (
        <Vazio icone={SacoDeAduboIcon} titulo="Nenhum insumo cadastrado" texto="Cadastre sementes, adubos, defensivos e combustíveis para controlar o estoque.">
          {novo}
        </Vazio>
      )}
    </Pagina>
  )
}

export function FormularioInsumo({ id }: { id?: string }) {
  const d = useDados()
  const insumo = d.insumos.find((i) => i.id === id)
  const e = insumo && estoque(d, insumo.id)
  const em = (n: number) => quantia(n, insumo!.unidade)
  return (
    <TelaDeRegistro
      tabela="insumos"
      id={id}
      nome="insumo"
      genero="o"
      voltarPara="/insumos"
      padrao={{ estoque_inicial: "0" }}
      campos={(v) => [
        { nome: "nome", rotulo: "Nome do insumo", tipo: "texto", obrigatorio: true },
        { nome: "categoria", rotulo: "Categoria", tipo: "escolha", obrigatorio: true, opcoes: opcoesDe(CATEGORIAS_INSUMO), meia: true },
        { nome: "unidade", rotulo: "Unidade", tipo: "escolha", obrigatorio: true, opcoes: opcoesDe(UNIDADES), meia: true },
        { nome: "estoque_inicial", rotulo: "Quantidade que você já tem", tipo: "numero", casas: 3, obrigatorio: true, unidade: v.unidade, ajuda: "Só o que já estava guardado. Compras novas entram pelas despesas." },
        { nome: "preco_compra", rotulo: v.unidade ? `Preço de compra por ${v.unidade}` : "Preço de compra", tipo: "numero", unidade: "R$", meia: true },
        { nome: "estoque_minimo", rotulo: "Avisar quando chegar em", tipo: "numero", casas: 3, unidade: v.unidade, meia: true },
        { nome: "fornecedor", rotulo: "Fornecedor", tipo: "texto" },
      ]}
      conferir={(l, linha) => {
        const usado = linha && l.unidade !== linha.unidade && dependentes(d, "insumos", linha.id)
        return { unidade: usado ? `Já existem lançamentos em ${linha.unidade}: ${usado}. Cadastre outro insumo para usar outra unidade.` : undefined }
      }}
    >
      {insumo && e && (
        <Card className="mt-4">
          <CardHeader>
            <CardTitle>Estoque</CardTitle>
          </CardHeader>
          <CardContent className="flex flex-col gap-4">
            <Detalhes
              itens={[
                ["Já tinha", em(insumo.estoque_inicial)],
                ["Comprado", em(e.comprado)],
                ["Usado no diário", em(e.usado)],
                ["Disponível agora", em(e.saldo)],
              ]}
            />
            <BotaoLink variant="outline" para={`/despesas/nova?insumo=${insumo.id}`}>
              <HugeiconsIcon icon={Add01Icon} strokeWidth={2} data-icon="inline-start" aria-hidden="true" />
              Registrar compra
            </BotaoLink>
          </CardContent>
        </Card>
      )}
    </TelaDeRegistro>
  )
}
