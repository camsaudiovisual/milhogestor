import { useState } from "react"
import type { ReactNode } from "react"
import { HugeiconsIcon } from "@hugeicons/react"
import type { IconSvgElement } from "@hugeicons/react"
import { Add01Icon, Agreement01Icon, Coins01Icon, DeliveryTruck01Icon, Fuel01Icon, LaborIcon, ReceiptTextIcon, ShovelIcon, TestTube01Icon, TractorIcon } from "@hugeicons/core-free-icons"
import { cn } from "cn"
import { Detalhes } from "@/components/detalhes"
import { Filtro } from "@/components/filtro"
import { Barras, GraficoAcumulado } from "@/components/graficos"
import { EspigaIcon, PulverizadorIcon, SacoDeAduboIcon, SementesIcon } from "@/components/icones"
import { Lista, Vazio } from "@/components/lista"
import { Pagina } from "@/components/pagina"
import { TelaDeRegistro } from "@/components/registro"
import { BotaoLink } from "@/components/botao-link"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { NativeSelectOption } from "@/components/ui/native-select"
import { useDados } from "@/dados/armazem"
import { useOpcoes } from "@/dados/opcoes"
import { useRecorte } from "@/dados/recorte"
import { custoPorTalhao, evolucao, filtrar, gastosPorCategoria, resumo } from "@/dominio/calculos"
import type { Resumo } from "@/dominio/calculos"
import { dataBR, dinheiro, hoje, lerNumero, paraCampo, porcento } from "@/dominio/formato"
import { opcoesDe } from "@/dominio/formulario"
import type { Valores } from "@/dominio/formulario"
import { CATEGORIAS_DESPESA } from "@/dominio/listas"
import type { CategoriaDespesa, CategoriaInsumo } from "@/dominio/tipos"
import { Link } from "@/lib/rotas"

const ICONES: Record<CategoriaDespesa, IconSvgElement> = {
  analise_solo: TestTube01Icon,
  preparo_solo: ShovelIcon,
  sementes: SementesIcon,
  adubacao: SacoDeAduboIcon,
  defensivos: PulverizadorIcon,
  combustiveis: Fuel01Icon,
  maquinas: TractorIcon,
  mao_de_obra: LaborIcon,
  colheita: EspigaIcon,
  terceirizados: Agreement01Icon,
  fretes: DeliveryTruck01Icon,
  outras: ReceiptTextIcon,
}

/** Os centavos ficam menores onde o número é grande. */
export function Valor({ valor }: { valor: number }) {
  const texto = dinheiro(valor)
  return (
    <>
      {texto.slice(0, -3)}
      <span className="centavos">{texto.slice(-3)}</span>
    </>
  )
}

/** Valor em destaque, verde se sobrou e vermelho se faltou. Sem a palavra, o rótulo ao lado precisa dizer. */
export function Resultado({ valor, semPalavra }: { valor: number; semPalavra?: boolean }) {
  return (
    <span className={cn("tabular-nums", valor < 0 ? "text-destructive" : "text-primary")}>
      <Valor valor={Math.abs(valor)} /> {!semPalavra && <span className="font-semibold">de {valor < 0 ? "prejuízo" : "lucro"}</span>}
    </span>
  )
}

/** O que falta preencher para o lucro estimado aparecer, com o atalho para resolver. */
export function FaltaParaEstimar({ r, safraId }: { r: Resumo; safraId: string }) {
  const atalho = (rota: string, texto: string) => (
    <Link para={rota} className="font-semibold text-primary underline underline-offset-4">
      {texto}
    </Link>
  )
  let aviso: ReactNode
  if (!r.areaPlantada && !r.colhido) aviso = <>Para ver o lucro estimado, {atalho("/plantios/novo", "lance um plantio")}.</>
  else if (r.semEstimativa) aviso = <>Para ver o lucro estimado, informe a produtividade esperada {atalho("/plantios", "nos plantios")}.</>
  else if (r.faltaPreco) aviso = <>Para ver o lucro estimado, informe o preço previsto da saca {atalho(`/safras/${safraId}`, "na safra")}.</>
  return aviso ? <p className="text-muted-foreground">{aviso}</p> : null
}

export function Financeiro() {
  const d = useDados()
  const { safra, recorte } = useRecorte()
  const [categoria, setCategoria] = useState("")
  const r = resumo(d, recorte)
  const { despesas } = filtrar(d, recorte)
  const pontos = evolucao(d, recorte)
  const custos = custoPorTalhao(d, recorte)
  const talhao = (id: string | null) => (id ? (d.talhoes.find((t) => t.id === id)?.nome ?? "Talhão apagado") : "Fazenda toda")
  const lista = despesas.filter((x) => !categoria || x.categoria === categoria).sort((a, b) => b.data.localeCompare(a.data))
  const nova = (
    <BotaoLink para="/despesas/nova">
      <HugeiconsIcon icon={Add01Icon} strokeWidth={2} data-icon="inline-start" aria-hidden="true" />
      Nova despesa
    </BotaoLink>
  )

  if (!safra)
    return (
      <Pagina titulo="Financeiro">
        <Vazio icone={Coins01Icon} titulo="Crie uma safra para lançar gastos" texto="Cada despesa fica ligada a uma safra. É assim que o app calcula o custo e o lucro.">
          <BotaoLink para="/safras/nova">
            Criar safra
          </BotaoLink>
        </Vazio>
      </Pagina>
    )

  return (
    <Pagina titulo="Financeiro" comRecorte acao={nova}>
      <div className="flex flex-col gap-4">
        <div className="grid gap-4 @5xl/app:grid-cols-2 @5xl/app:[&>:last-child:nth-child(odd)]:col-span-2">
          <Card>
            <CardHeader>
              <CardTitle>Resultado da safra</CardTitle>
            </CardHeader>
            <CardContent className="flex flex-1 flex-col gap-4">
              <Detalhes
                className="flex-1"
                itens={[
                  ["Vendas da colheita", dinheiro(r.vendas)],
                  ["Custo total", dinheiro(r.gastos)],
                  ["Saldo até agora", <span key="saldo" className={r.resultado < 0 ? "text-destructive" : undefined}>{dinheiro(r.resultado)}</span>],
                  ...(r.resultadoEstimado != null
                    ? [[r.resultadoEstimado < 0 ? "Prejuízo estimado" : "Lucro estimado", <Resultado key="fim" valor={r.resultadoEstimado} semPalavra />] as [string, ReactNode]]
                    : []),
                  ["Custo por hectare", r.custoPorHa == null ? "Sem plantio" : dinheiro(r.custoPorHa)],
                  [r.aColher > 0 ? "Custo por saca (estimado)" : "Custo por saca", r.custoPorSaca == null ? (r.semEstimativa ? "Sem estimativa" : "Sem produção") : dinheiro(r.custoPorSaca)],
                ]}
              />
              <FaltaParaEstimar r={r} safraId={safra.id} />
            </CardContent>
          </Card>
          {pontos.length > 0 && (
            <Card>
              <CardHeader>
                <CardTitle>Evolução na safra</CardTitle>
              </CardHeader>
              <CardContent>
                <GraficoAcumulado pontos={pontos} />
              </CardContent>
            </Card>
          )}
          {r.gastos > 0 && (
            <Card>
              <CardHeader>
                <CardTitle>Gastos por categoria</CardTitle>
              </CardHeader>
              <CardContent>
                <Barras
                  cor="bg-terra"
                  itens={gastosPorCategoria(d, recorte).map((g) => ({ chave: g.categoria, rotulo: CATEGORIAS_DESPESA[g.categoria], valor: g.valor, texto: dinheiro(g.valor), detalhe: porcento(g.parte) }))}
                />
              </CardContent>
            </Card>
          )}
          {custos.length > 0 && (
            <Card>
              <CardHeader>
                <CardTitle>Custo por talhão</CardTitle>
                {custos.some((c) => c.rateio > 0) && <p className="text-muted-foreground">Os gastos da fazenda toda são divididos entre os talhões plantados, conforme a área.</p>}
              </CardHeader>
              <CardContent>
                <ul className="divide-y">
                  {custos.map((c) => (
                    <li key={c.talhao?.id ?? c.fazendaId} className="py-3 leading-snug first:pt-0 last:pb-0">
                      <div className="flex flex-wrap items-baseline justify-between gap-x-3 font-semibold">
                        <span className="min-w-0 break-words">{c.talhao?.nome ?? `${d.fazendas.find((f) => f.id === c.fazendaId)?.nome}, sem talhão plantado`}</span>
                        <span className="tabular-nums">{dinheiro(c.total)}</span>
                      </div>
                      {c.porHa != null && <p className="text-muted-foreground">{dinheiro(c.porHa)} por hectare</p>}
                    </li>
                  ))}
                </ul>
              </CardContent>
            </Card>
          )}
        </div>
        <h2 className="mt-2 text-lg font-semibold">Despesas</h2>
        {despesas.length > 0 && (
          <Filtro className="w-full @5xl/app:w-72" aria-label="Categoria" value={categoria} onChange={(e) => setCategoria(e.target.value)}>
            <NativeSelectOption value="">Todas as categorias</NativeSelectOption>
            {Object.entries(CATEGORIAS_DESPESA).map(([valor, rotulo]) => (
              <NativeSelectOption key={valor} value={valor}>
                {rotulo}
              </NativeSelectOption>
            ))}
          </Filtro>
        )}
        {lista.length ? (
          <Lista
            linhas={lista}
            tabela="despesas"
            rota={(x) => `/despesas/${x.id}`}
            nome="Despesa"
            icone={(x) => ICONES[x.categoria]}
            titulo={(x) => x.descricao}
            detalhe={(x) => `${dataBR(x.data)}, ${talhao(x.talhao_id)}`}
            valor={(x) => dinheiro(x.valor)}
            colunas={[
              { titulo: "Data", valor: (x) => dataBR(x.data) },
              { titulo: "Categoria", valor: (x) => CATEGORIAS_DESPESA[x.categoria] },
              { titulo: "Talhão", valor: (x) => talhao(x.talhao_id) },
              { titulo: "Valor", valor: (x) => dinheiro(x.valor), numero: true },
            ]}
          />
        ) : (
          <Vazio icone={Coins01Icon} titulo={categoria ? "Nenhuma despesa nesta categoria" : "Nenhuma despesa nesta safra"} />
        )}
      </div>
    </Pagina>
  )
}

const DESPESA_DO_INSUMO: Record<CategoriaInsumo, CategoriaDespesa> = {
  semente: "sementes",
  tratamento_semente: "sementes",
  fertilizante: "adubacao",
  defensivo: "defensivos",
  combustivel: "combustiveis",
  outro: "outras",
}

export function FormularioDespesa({ id }: { id?: string }) {
  const d = useDados()
  const { safra, fazenda } = useRecorte()
  const opcoes = useOpcoes()
  const insumo = (iid: string) => d.insumos.find((i) => i.id === iid)
  const pedido = insumo(new URLSearchParams(location.search).get("insumo") ?? "")
  /** Campos que vêm do insumo comprado. */
  const doInsumo = (i: typeof pedido): Valores =>
    i ? { categoria: DESPESA_DO_INSUMO[i.categoria], descricao: `Compra de ${i.nome}`, fornecedor: i.fornecedor ?? "" } : {}
  const ultima = d.despesas.reduce<(typeof d.despesas)[number] | undefined>((a, b) => (a && a.data >= b.data ? a : b), undefined)
  const valorPeloPreco = (v: Valores) => {
    const preco = insumo(v.insumo_id)?.preco_compra
    const quantidade = lerNumero(v.quantidade ?? "")
    return preco && quantidade ? paraCampo(Math.round(preco * quantidade * 100) / 100) : ""
  }

  if (!id && (!d.fazendas.length || !d.safras.length))
    return (
      <Pagina titulo="Nova despesa" voltarPara="/financeiro" estreita>
        <Vazio icone={Coins01Icon} titulo={d.fazendas.length ? "Falta criar a safra" : "Falta cadastrar a fazenda"} texto="Cada despesa fica ligada a uma fazenda e a uma safra.">
          <BotaoLink para={d.fazendas.length ? "/safras/nova" : "/fazendas/nova"}>
            {d.fazendas.length ? "Criar safra" : "Cadastrar fazenda"}
          </BotaoLink>
        </Vazio>
      </Pagina>
    )
  return (
    <TelaDeRegistro
      tabela="despesas"
      id={id}
      nome="despesa"
      genero="a"
      voltarPara="/financeiro"
      padrao={{
        data: hoje(),
        fazenda_id: fazenda?.id ?? ultima?.fazenda_id ?? "",
        safra_id: safra?.id ?? "",
        insumo_id: pedido?.id ?? "",
        ...doInsumo(pedido),
      }}
      campos={(v) => {
        const comprado = insumo(v.insumo_id)
        const daFazenda = new Set(d.talhoes.filter((t) => t.fazenda_id === v.fazenda_id).map((t) => t.id))
        return [
          { nome: "categoria", rotulo: "Categoria", tipo: "escolha", obrigatorio: true, opcoes: opcoesDe(CATEGORIAS_DESPESA), meia: true },
          { nome: "valor", rotulo: "Valor total", tipo: "numero", obrigatorio: true, positivo: true, unidade: "R$", meia: true },
          { nome: "descricao", rotulo: "Descrição", tipo: "texto", obrigatorio: true },
          { nome: "insumo_id", rotulo: "Insumo comprado", tipo: "escolha", opcoes: opcoes.insumos, vazio: "Nenhum", oculto: !opcoes.insumos.length, ajuda: "Escolha só se a compra entra no estoque.", meia: true },
          { nome: "quantidade", rotulo: "Quantidade comprada", tipo: "numero", casas: 3, obrigatorio: true, positivo: true, unidade: comprado?.unidade, oculto: !comprado, meia: true },
          { nome: "data", rotulo: "Data", tipo: "data", obrigatorio: true, meia: true },
          { nome: "fazenda_id", rotulo: "Fazenda", tipo: "escolha", obrigatorio: true, opcoes: opcoes.fazendas, meia: true },
          { nome: "talhao_id", rotulo: "Talhão", tipo: "escolha", opcoes: opcoes.talhoes.filter((o) => daFazenda.has(o.valor)).map((o) => ({ ...o, grupo: undefined })), vazio: "Fazenda toda", meia: true },
          { nome: "safra_id", rotulo: "Safra", tipo: "escolha", obrigatorio: true, opcoes: opcoes.safras, meia: true },
          { nome: "fornecedor", rotulo: "Fornecedor", tipo: "texto", meia: true },
          { nome: "observacoes", rotulo: "Observações", tipo: "longo" },
        ]
      }}
      aoMudar={(v, nome, antes): Valores | undefined => {
        if (nome === "fazenda_id") return { talhao_id: "" }
        if (nome === "categoria") {
          const nomes = CATEGORIAS_DESPESA as Record<string, string>
          return !v.descricao || v.descricao === nomes[antes.categoria] ? { descricao: nomes[v.categoria] ?? "" } : undefined
        }
        if (nome !== "insumo_id" && nome !== "quantidade") return
        // Preenche pelo cadastro do insumo só o que a pessoa ainda não digitou.
        const automatico = doInsumo(insumo(antes.insumo_id))
        const nomes = CATEGORIAS_DESPESA as Record<string, string>
        const livre = (campo: string) => !v[campo] || v[campo] === automatico[campo] || (campo === "descricao" && v.descricao === nomes[antes.categoria])
        const doNovo = nome === "insumo_id" ? Object.entries(doInsumo(insumo(v.insumo_id))).filter(([campo]) => livre(campo)) : []
        return {
          ...Object.fromEntries(doNovo),
          ...(!v.valor || v.valor === valorPeloPreco(antes) ? { valor: valorPeloPreco(v) } : {}),
        }
      }}
      contas={(l) => {
        const comprado = insumo(String(l.insumo_id))
        if (!comprado || !Number(l.quantidade) || !Number(l.valor)) return []
        return [[`Preço por ${comprado.unidade}`, dinheiro(Number(l.valor) / Number(l.quantidade))]]
      }}
    />
  )
}
