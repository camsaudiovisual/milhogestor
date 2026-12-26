import { HugeiconsIcon } from "@hugeicons/react"
import { Add01Icon } from "@hugeicons/core-free-icons"
import { Barras } from "@/components/graficos"
import { EspigaIcon } from "@/components/icones"
import { Lista, Vazio } from "@/components/lista"
import { Pagina } from "@/components/pagina"
import { TelaDeRegistro } from "@/components/registro"
import { BotaoLink } from "@/components/botao-link"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { useDados } from "@/dados/armazem"
import { useOpcoes } from "@/dados/opcoes"
import { useRecorte } from "@/dados/recorte"
import { dividir, filtrar, porSafraETalhao, produtividadePorSafra, receita, resumo, sacas } from "@/dominio/calculos"
import { dataBR, dinheiro, hoje, numero, paraCampo } from "@/dominio/formato"
import type { Lido, Valores } from "@/dominio/formulario"
import { nomeDaSafra } from "@/dominio/listas"

const sc = (n: number) => `${numero(n, 0)} sc`
const scHa = (n: number) => `${numero(n, 1)} sc/ha`

export function Colheitas() {
  const d = useDados()
  const { recorte } = useRecorte()
  const { colheitas, plantios } = filtrar(d, recorte)
  const r = resumo(d, recorte)
  const talhao = (id: string) => d.talhoes.find((t) => t.id === id)?.nome ?? "Talhão apagado"
  const porTalhao = porSafraETalhao(plantios, colheitas)
    .filter((g) => g.produtividade != null)
    .sort((a, b) => b.produtividade! - a.produtividade!)
  const porSafra = produtividadePorSafra(d, recorte.fazendaId)
  const nova = (
    <BotaoLink para="/colheitas/nova">
      <HugeiconsIcon icon={Add01Icon} strokeWidth={2} data-icon="inline-start" aria-hidden="true" />
      Nova colheita
    </BotaoLink>
  )
  return (
    <Pagina titulo="Colheitas" comRecorte acao={colheitas.length > 0 && nova}>
      <div className="flex flex-col gap-4">
        {colheitas.length ? (
          <Lista
            linhas={[...colheitas].sort((a, b) => b.data.localeCompare(a.data))}
            tabela="colheitas"
            rota={(c) => `/colheitas/${c.id}`}
            icone={() => EspigaIcon}
            nome="Talhão"
            titulo={(c) => talhao(c.talhao_id)}
            detalhe={(c) => `${dataBR(c.data)}, ${numero(c.area_colhida_ha)} ha${c.preco_saca == null ? ", sem preço de venda" : ""}`}
            valor={(c) => (
              <>
                {sc(sacas(c))}
                <span className="block font-normal text-muted-foreground">{scHa(sacas(c) / c.area_colhida_ha)}</span>
              </>
            )}
            colunas={[
              { titulo: "Data", valor: (c) => dataBR(c.data) },
              { titulo: "Área", valor: (c) => `${numero(c.area_colhida_ha)} ha`, numero: true },
              { titulo: "Sacas", valor: (c) => sc(sacas(c)), numero: true },
              { titulo: "Produtividade", valor: (c) => scHa(sacas(c) / c.area_colhida_ha), numero: true },
              { titulo: "Preço da saca", valor: (c) => (c.preco_saca == null ? "Não vendida" : dinheiro(c.preco_saca)), numero: true },
              { titulo: "Receita", valor: (c) => (c.preco_saca == null ? "Não vendida" : dinheiro(receita(c))), numero: true },
            ]}
          />
        ) : (
          <Vazio icone={EspigaIcon} titulo="Nenhuma colheita nesta safra" texto="Ao lançar a colheita, o app calcula sacas, produtividade e receita.">
            {nova}
          </Vazio>
        )}
        {(porTalhao.length > 0 || porSafra.length > 1) && (
          <div className="grid items-start gap-4 @5xl/app:grid-cols-2">
            {porTalhao.length > 0 && (
              <Card>
                <CardHeader>
                  <CardTitle>Produtividade por talhão</CardTitle>
                </CardHeader>
                <CardContent>
                  <Barras
                    itens={porTalhao.map((g) => ({ chave: g.talhaoId, rotulo: talhao(g.talhaoId), valor: g.produtividade!, texto: scHa(g.produtividade!) }))}
                    media={porTalhao.length > 1 ? { valor: r.produtividade!, texto: `Média da safra: ${scHa(r.produtividade!)}` } : undefined}
                  />
                </CardContent>
              </Card>
            )}
            {porSafra.length > 1 && (
              <Card>
                <CardHeader>
                  <CardTitle>Produtividade por safra</CardTitle>
                </CardHeader>
                <CardContent>
                  <Barras itens={porSafra.map((s) => ({ chave: s.safra.id, rotulo: nomeDaSafra(s.safra), valor: s.produtividade!, texto: scHa(s.produtividade!) }))} />
                </CardContent>
              </Card>
            )}
          </div>
        )}
      </div>
    </Pagina>
  )
}

const MEDIDAS = [
  { valor: "sacas", rotulo: "Sacas" },
  { valor: "kg", rotulo: "Quilos" },
  { valor: "t", rotulo: "Toneladas" },
]

const emQuilos = (l: Lido) => {
  const q = Number(l.quantidade) || 0
  // Duas casas, como no banco.
  return Math.round(q * (l.medida === "t" ? 1000 : l.medida === "sacas" ? Number(l.peso_saca_kg) || 0 : 1) * 100) / 100
}

export function FormularioColheita({ id }: { id?: string }) {
  const d = useDados()
  const { safra } = useRecorte()
  const opcoes = useOpcoes()
  const editando = d.colheitas.find((c) => c.id === id)

  /** Área plantada no talhão que ainda não foi colhida na safra. */
  const falta = (talhaoId: unknown, safraId: unknown) => {
    const doTalhao = (x: { talhao_id: string; safra_id: string }) => x.talhao_id === talhaoId && x.safra_id === safraId
    const plantada = d.plantios.filter(doTalhao).reduce((s, p) => s + p.area_plantada_ha, 0)
    const colhida = d.colheitas.filter((c) => doTalhao(c) && c.id !== id).reduce((s, c) => s + c.area_colhida_ha, 0)
    return Math.max(0, Math.round((plantada - colhida) * 100) / 100)
  }
  const comMilho = (safraId: string) => opcoes.talhoes.filter((o) => falta(o.valor, safraId) > 0 || (o.valor === editando?.talhao_id && safraId === editando.safra_id))
  const daSafra = comMilho(safra?.id ?? "")
  const pedido = new URLSearchParams(location.search).get("talhao")
  const inicial = daSafra.find((o) => o.valor === pedido)?.valor ?? (daSafra.length === 1 ? daSafra[0].valor : "")

  if (!id && !d.plantios.length)
    return (
      <Pagina titulo="Nova colheita" voltarPara="/colheitas" estreita>
        <Vazio icone={EspigaIcon} titulo="Falta lançar o plantio" texto="A colheita é ligada ao plantio do talhão. Lance o plantio e volte aqui.">
          <BotaoLink para="/plantios/novo">
            Lançar plantio
          </BotaoLink>
        </Vazio>
      </Pagina>
    )

  return (
    <TelaDeRegistro
      tabela="colheitas"
      id={id}
      nome="colheita"
      genero="a"
      voltarPara="/colheitas"
      padrao={{
        safra_id: safra?.id ?? "",
        talhao_id: inicial,
        data: hoje(),
        area_colhida_ha: inicial && paraCampo(falta(inicial, safra?.id)),
        medida: "sacas",
        peso_saca_kg: paraCampo(d.perfis[0]?.peso_saca_kg ?? 60),
        encerrada: inicial ? "sim" : "",
      }}
      deLinha={(c) => {
        // Abre em sacas quando a conta é exata; senão, em quilos, para não arredondar o que foi lançado.
        const emSacas = Math.round(sacas(c) * 100) / 100
        const exata = Math.abs(emSacas * c.peso_saca_kg - c.quantidade_kg) < 0.005
        return exata ? { quantidade: paraCampo(emSacas), medida: "sacas" } : { quantidade: paraCampo(c.quantidade_kg), medida: "kg" }
      }}
      campos={(v) => {
        const talhoes = comMilho(v.safra_id)
        const plantou = d.plantios.some((p) => p.safra_id === v.safra_id)
        return [
          { nome: "safra_id", rotulo: "Safra", tipo: "escolha", obrigatorio: true, opcoes: opcoes.safras, meia: true },
          { nome: "talhao_id", rotulo: "Talhão", tipo: "escolha", obrigatorio: true, opcoes: talhoes, meia: true, ajuda: talhoes.length ? undefined : plantou ? "Tudo o que foi plantado nesta safra já foi colhido." : "Nenhum talhão plantado nesta safra." },
          { nome: "data", rotulo: "Data da colheita", tipo: "data", obrigatorio: true, meia: true },
          { nome: "area_colhida_ha", rotulo: "Área colhida", tipo: "numero", obrigatorio: true, positivo: true, unidade: "ha", meia: true, ajuda: v.talhao_id ? `Falta colher neste talhão: ${numero(falta(v.talhao_id, v.safra_id))} ha.` : undefined },
          { nome: "encerrada", rotulo: "Terminei a colheita deste talhão", tipo: "marcar" },
          { nome: "medida", rotulo: "Informar a produção em", tipo: "botoes", obrigatorio: true, opcoes: MEDIDAS, secao: "Produção" },
          { nome: "quantidade", rotulo: "Quantidade colhida", tipo: "numero", casas: 3, obrigatorio: true, unidade: v.medida, ajuda: "Já com o desconto de umidade e impureza. Perdeu tudo? Digite 0." },
          { nome: "preco_saca", rotulo: "Preço de venda da saca", tipo: "numero", positivo: true, maximo: 100_000, comum: [20, 200], unidade: "R$", meia: true, ajuda: "Deixe em branco se ainda não vendeu." },
          { nome: "peso_saca_kg", rotulo: "Peso da saca", tipo: "numero", obrigatorio: true, positivo: true, maximo: 1000, comum: [40, 70], unidade: "kg", meia: true },
          { nome: "observacoes", rotulo: "Observações", tipo: "longo" },
        ]
      }}
      aoMudar={(v, nome, antes): Valores | undefined => {
        // Colheu tudo o que faltava: marca como terminada. Colheu menos: desmarca, e a pessoa decide.
        if (nome === "area_colhida_ha") return { encerrada: v.area_colhida_ha === paraCampo(falta(v.talhao_id, v.safra_id)) ? "sim" : "" }
        if (nome !== "talhao_id" && nome !== "safra_id") return
        // Ao trocar a safra, o talhão escolhido pode não ter milho nela.
        const talhao = comMilho(v.safra_id).find((o) => o.valor === v.talhao_id)?.valor ?? ""
        const automatica = paraCampo(falta(antes.talhao_id, antes.safra_id))
        if (v.area_colhida_ha && v.area_colhida_ha !== automatica) return { talhao_id: talhao }
        return { talhao_id: talhao, area_colhida_ha: talhao && paraCampo(falta(talhao, v.safra_id)), encerrada: talhao && "sim" }
      }}
      conferir={(l) => {
        const resta = falta(l.talhao_id, l.safra_id)
        const plantio = d.plantios.filter((p) => p.talhao_id === l.talhao_id && p.safra_id === l.safra_id).map((p) => p.data_plantio).sort()[0]
        return {
          data:
            String(l.data) > hoje() ? "Esta data ainda não chegou."
            : plantio && String(l.data) < plantio ? `Precisa ser depois do plantio, feito em ${dataBR(plantio)}.`
            : undefined,
          area_colhida_ha: Number(l.area_colhida_ha) > resta ? `Passa da área plantada. Falta colher ${numero(resta)} ha.` : undefined,
        }
      }}
      contas={(l) => {
        const kg = emQuilos(l)
        const peso = Number(l.peso_saca_kg) || 0
        const area = Number(l.area_colhida_ha) || 0
        const preco = Number(l.preco_saca) || 0
        if (!kg || !peso) return []
        const total = kg / peso
        const produtividade = dividir(total, area)
        const itens: [string, string][] = [["Sacas", `${numero(total, 1)} sc`]]
        if (l.medida === "sacas") itens.push(["Peso total", `${numero(kg, 0)} kg`])
        if (produtividade != null) itens.push(["Produtividade", scHa(produtividade)])
        if (preco) itens.push(["Receita", dinheiro(total * preco)])
        return itens
      }}
      paraLinha={({ quantidade: _quantidade, medida: _medida, ...colunas }) => ({
        ...colunas,
        quantidade_kg: emQuilos({ ...colunas, quantidade: _quantidade, medida: _medida }),
      })}
    />
  )
}
