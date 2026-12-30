import { useState } from "react"
import type { ReactNode } from "react"
import { HugeiconsIcon } from "@hugeicons/react"
import { Add01Icon, SaleTag02Icon } from "@hugeicons/core-free-icons"
import { BotaoLink } from "@/components/botao-link"
import { BotaoPlanilha } from "@/components/botao-planilha"
import { Detalhes } from "@/components/detalhes"
import { CampoDoFormulario } from "@/components/formulario"
import { Lista, Vazio } from "@/components/lista"
import { Pagina } from "@/components/pagina"
import { TelaDeRegistro } from "@/components/registro"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { useDados } from "@/dados/armazem"
import { useCotacoes } from "@/dados/cotacao"
import { useOpcoes } from "@/dados/opcoes"
import { useRecorte } from "@/dados/recorte"
import { filtrar, resumo } from "@/dominio/calculos"
import type { Resumo } from "@/dominio/calculos"
import { precoDaSaca } from "@/dominio/cotacao"
import { dataBR, dinheiro, hoje, lerNumero, numero, paraCampo } from "@/dominio/formato"
import { opcoesDe } from "@/dominio/formulario"
import { SITUACOES_VENDA } from "@/dominio/listas"
import { Resultado } from "./financeiro"

const sc = (n: number) => `${numero(n, 0)} sc`
/** Menos de meia saca é sobra de conta. */
const sobra = (r: Resumo) => (r.saldoDeMilho > 0.5 ? r.saldoDeMilho : 0)

function useReferencias() {
  const { perfis, fazendas } = useDados()
  const { fazenda } = useRecorte()
  const { cepea, conab } = useCotacoes(fazenda ? [fazenda.uf] : [...new Set(fazendas.map((f) => f.uf))].sort())
  const peso = perfis[0]?.peso_saca_kg ?? 60
  return [
    ...conab.map((p) => ({ fonte: `Conab em ${p.uf}`, data: p.ate, valor: precoDaSaca(p.kg, peso) })),
    ...(cepea ? [{ fonte: "CEPEA em Campinas", data: cepea.data, valor: precoDaSaca(cepea.valor / 60, peso) }] : []),
  ]
}

function VenderAgora({ r, sugerido, referencias }: { r: Resumo; sugerido: number | null; referencias: ReturnType<typeof useReferencias> }) {
  // Enquanto a pessoa não digita, acompanha a cotação, que pode chegar depois da tela.
  const [digitado, setDigitado] = useState<string | null>(null)
  const texto = digitado ?? paraCampo(sugerido)
  const preco = lerNumero(texto)
  const valido = preco != null && preco > 0 && preco <= 100_000
  const entra = valido ? sobra(r) * preco : 0
  return (
    <Card>
      <CardHeader>
        <CardTitle>Se vender o restante hoje</CardTitle>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        <CampoDoFormulario
          campo={{
            nome: "preco-simulado", rotulo: "Preço da saca", tipo: "numero", obrigatorio: true, unidade: "R$",
            prontos: referencias.map((x) => ({ rotulo: `Usar ${dinheiro(x.valor)}, ${x.fonte}`, valor: paraCampo(x.valor) })),
          }}
          valor={texto}
          aoMudar={setDigitado}
        />
        <div aria-live="polite">
          {valido ? (
            <Detalhes
              itens={[
                [`${sc(sobra(r))} a vender`, dinheiro(entra)],
                [`${r.resultado + entra < 0 ? "Prejuízo" : "Lucro"} com o que foi gasto até hoje`, <Resultado key="fim" valor={r.resultado + entra} semPalavra />],
              ]}
            />
          ) : (
            <p className="text-muted-foreground">Digite um preço maior que zero.</p>
          )}
        </div>
      </CardContent>
    </Card>
  )
}

export function Vendas() {
  const d = useDados()
  const { safra, recorte } = useRecorte()
  const referencias = useReferencias()
  const r = resumo(d, recorte)
  const { vendas, colheitas } = filtrar(d, recorte)
  const fazenda = (id: string) => d.fazendas.find((f) => f.id === id)?.nome ?? "Fazenda apagada"
  const nova = (
    <BotaoLink para="/vendas/nova">
      <HugeiconsIcon icon={Add01Icon} strokeWidth={2} data-icon="inline-start" aria-hidden="true" />
      Nova venda
    </BotaoLink>
  )
  const naColheita = r.vendido - vendas.reduce((s, v) => s + v.sacas, 0)
  const contratos = vendas.filter((v) => v.situacao === "contrato").reduce((s, v) => s + v.sacas, 0)
  const itens: [string, ReactNode][] = [
    ["Colhido", sc(r.colhido)],
    ...(naColheita > 0.5 ? [["Vendido na colheita", sc(naColheita)] as [string, ReactNode]] : []),
    ["Vendido em lotes", sc(r.vendido - naColheita)],
    ...(contratos ? [["Em contrato, para entregar", sc(contratos)] as [string, ReactNode]] : []),
    r.saldoDeMilho < -0.5 ? ["Falta colher para cumprir as vendas", <span key="falta" className="text-destructive">{sc(-r.saldoDeMilho)}</span>] : ["Sem vender", sc(sobra(r))],
  ]
  return (
    <Pagina titulo="Vendas" comRecorte acao={(vendas.length > 0 || colheitas.length > 0) && safra && nova}>
      {!safra || (!vendas.length && !colheitas.length) ? (
        <Vazio icone={SaleTag02Icon} titulo={safra ? "Nenhuma venda nesta safra" : "Crie uma safra para lançar vendas"} texto={safra ? "Lance cada lote vendido ou contrato fechado. O app mostra quanto milho sobra e o preço médio." : undefined}>
          {safra ? nova : <BotaoLink para="/safras/nova">Criar safra</BotaoLink>}
        </Vazio>
      ) : (
        <div className="flex flex-col gap-4">
          <div className="grid items-start gap-4 @5xl/app:grid-cols-2">
            <Card>
              <CardHeader>
                <CardTitle>Estoque de milho</CardTitle>
              </CardHeader>
              <CardContent>
                <Detalhes itens={itens} />
              </CardContent>
            </Card>
            {(r.precoMedioVendido != null || referencias.length > 0) && (
              <Card>
                <CardHeader>
                  <CardTitle>Preço por saca</CardTitle>
                </CardHeader>
                <CardContent>
                  <Detalhes
                    itens={[
                      ...(r.precoMedioVendido != null ? [["Sua média", dinheiro(r.precoMedioVendido)] as [string, ReactNode]] : []),
                      ...referencias.map((x): [string, ReactNode] => [`${x.fonte}, ${dataBR(x.data)}`, dinheiro(x.valor)]),
                      ...(r.custoPorSaca != null ? [["Seu custo", dinheiro(r.custoPorSaca)] as [string, ReactNode]] : []),
                    ]}
                  />
                </CardContent>
              </Card>
            )}
            {sobra(r) > 0 && <VenderAgora r={r} sugerido={referencias.length === 1 ? referencias[0].valor : safra.preco_saca_previsto} referencias={referencias} />}
          </div>
          {vendas.length > 0 && (
            <Lista
              linhas={[...vendas].sort((a, b) => b.data.localeCompare(a.data))}
              tabela="vendas"
              rota={(v) => `/vendas/${v.id}`}
              nome="Comprador"
              icone={() => SaleTag02Icon}
              titulo={(v) => v.comprador ?? "Venda"}
              detalhe={(v) => `${dataBR(v.data)}, ${sc(v.sacas)} a ${dinheiro(v.preco_saca)}${v.situacao === "contrato" ? ", contrato" : ""}`}
              valor={(v) => dinheiro(v.sacas * v.preco_saca)}
              colunas={[
                { titulo: "Data", valor: (v) => dataBR(v.data) },
                { titulo: "Fazenda", valor: (v) => fazenda(v.fazenda_id) },
                { titulo: "Situação", valor: (v) => (v.situacao === "contrato" ? "Para entregar" : "Entregue") },
                { titulo: "Sacas", valor: (v) => sc(v.sacas), numero: true },
                { titulo: "Preço da saca", valor: (v) => dinheiro(v.preco_saca), numero: true },
                { titulo: "Valor", valor: (v) => dinheiro(v.sacas * v.preco_saca), numero: true },
              ]}
            />
          )}
          {d.vendas.length > 0 && <BotaoPlanilha tabela="vendas" className="@5xl/app:self-start" />}
        </div>
      )}
    </Pagina>
  )
}

export function FormularioVenda({ id }: { id?: string }) {
  const d = useDados()
  const { safra, fazenda } = useRecorte()
  const opcoes = useOpcoes()
  const editando = d.vendas.find((v) => v.id === id)
  /** Sacas colhidas e sem venda, sem contar esta. */
  const disponivel = (safraId: unknown, fazendaId: unknown) => {
    if (!safraId || !fazendaId) return null
    const desta = editando?.safra_id === safraId && editando?.fazenda_id === fazendaId ? editando.sacas : 0
    return resumo(d, { safraId: String(safraId), fazendaId: String(fazendaId) }).saldoDeMilho + desta
  }
  if (!id && (!d.fazendas.length || !d.safras.length))
    return (
      <Pagina titulo="Nova venda" voltarPara="/vendas" estreita>
        <Vazio icone={SaleTag02Icon} titulo={d.fazendas.length ? "Falta criar a safra" : "Falta cadastrar a fazenda"} texto="Cada venda fica ligada a uma fazenda e a uma safra.">
          <BotaoLink para={d.fazendas.length ? "/safras/nova" : "/fazendas/nova"}>{d.fazendas.length ? "Criar safra" : "Cadastrar fazenda"}</BotaoLink>
        </Vazio>
      </Pagina>
    )
  return (
    <TelaDeRegistro
      tabela="vendas"
      id={id}
      nome="venda"
      genero="a"
      voltarPara="/vendas"
      padrao={{ situacao: "entregue", data: hoje(), safra_id: safra?.id ?? "", fazenda_id: fazenda?.id ?? "" }}
      campos={(v) => {
        const livre = disponivel(v.safra_id, v.fazenda_id)
        return [
          { nome: "situacao", rotulo: "Situação", tipo: "botoes", obrigatorio: true, opcoes: opcoesDe(SITUACOES_VENDA) },
          { nome: "safra_id", rotulo: "Safra", tipo: "escolha", obrigatorio: true, opcoes: opcoes.safras, meia: true },
          { nome: "fazenda_id", rotulo: "Fazenda", tipo: "escolha", obrigatorio: true, opcoes: opcoes.fazendas, meia: true },
          { nome: "sacas", rotulo: "Quantidade vendida", tipo: "numero", obrigatorio: true, positivo: true, unidade: "sacas", meia: true, ajuda: livre == null ? undefined : `Colhido e sem vender: ${numero(Math.max(0, livre))} sacas.` },
          { nome: "preco_saca", rotulo: "Preço da saca", tipo: "numero", obrigatorio: true, positivo: true, maximo: 100_000, comum: [20, 200], unidade: "R$", meia: true },
          { nome: "data", rotulo: "Data da venda", tipo: "data", obrigatorio: true, meia: true },
          { nome: "comprador", rotulo: "Comprador", tipo: "texto", meia: true, sugestoes: [...new Set(d.vendas.flatMap((x) => x.comprador ?? []))].sort() },
          { nome: "observacoes", rotulo: "Observações", tipo: "longo" },
        ]
      }}
      conferir={(l) => ({ data: String(l.data) > hoje() ? "Esta data ainda não chegou." : undefined })}
      confirmarAntesDeSalvar={(l) => {
        if (l.situacao !== "entregue") return
        const livre = disponivel(l.safra_id, l.fazenda_id)
        const quantidade = Number(l.sacas)
        if (livre == null || quantidade - livre < 0.005) return
        // Uma correção no comprador ou preço de uma entrega já confirmada não consome mais estoque.
        if (editando?.situacao === "entregue" && editando.fazenda_id === l.fazenda_id &&
            editando.safra_id === l.safra_id && quantidade <= editando.sacas) return
        return {
          titulo: "Entrega acima do estoque disponível",
          texto: `Você informou ${numero(quantidade)} sc, mas há ${numero(Math.max(0, livre))} sc livres nesta fazenda e safra, descontados os contratos. Confirme apenas se usou estoque externo ou uma colheita ainda não registrada. Se a entrega é futura, cancele e escolha a opção de contrato.`,
          acao: "Confirmar entrega",
        }
      }}
      contas={(l) => {
        const sacas = Number(l.sacas) || 0
        const livre = disponivel(l.safra_id, l.fazenda_id)
        if (!sacas) return []
        return [
          ...(Number(l.preco_saca) ? [["Valor da venda", dinheiro(sacas * Number(l.preco_saca))] as [string, string]] : []),
          ...(livre == null ? [] : [sacas - livre >= 0.005 ? (["Passa do saldo livre em", `${numero(sacas - livre)} sc`] as [string, string]) : (["Sobra sem vender", sc(Math.max(0, livre - sacas))] as [string, string])]),
        ]
      }}
    />
  )
}
