import { HugeiconsIcon } from "@hugeicons/react"
import { Add01Icon } from "@hugeicons/core-free-icons"
import { SementesIcon } from "@/components/icones"
import { Lista, Vazio } from "@/components/lista"
import { Pagina } from "@/components/pagina"
import { FaltaTalhao, TelaDeRegistro } from "@/components/registro"
import { BotaoLink } from "@/components/botao-link"
import { salvarNovos, useDados } from "@/dados/armazem"
import { novoId } from "@/dados/local"
import { useOpcoes } from "@/dados/opcoes"
import { useRecorte } from "@/dados/recorte"
import { estagioAtual, filtrar, sementesPorMetro } from "@/dominio/calculos"
import { dataBR, diaMes, diasEntre, hoje, numero, paraCampo, plural } from "@/dominio/formato"
import { calendarioDoPlantio } from "@/dominio/campo"
import { lerVarios } from "@/dominio/formulario"
import type { Lido } from "@/dominio/formulario"
import { colheitasDoPlantio } from "@/dominio/ligacoes"
import { ESTAGIOS } from "@/dominio/listas"

export function Plantios() {
  const d = useDados()
  const { recorte } = useRecorte()
  const plantios = filtrar(d, recorte).plantios.sort((a, b) => b.data_plantio.localeCompare(a.data_plantio))
  const talhao = (id: string) => d.talhoes.find((t) => t.id === id)?.nome ?? "Talhão apagado"
  const novo = (
    <BotaoLink para="/plantios/novo">
      <HugeiconsIcon icon={Add01Icon} strokeWidth={2} data-icon="inline-start" aria-hidden="true" />
      Novo plantio
    </BotaoLink>
  )
  return (
    <Pagina titulo="Plantios" comRecorte acao={plantios.length > 0 && novo}>
      {plantios.length ? (
        <Lista
          linhas={plantios}
          tabela="plantios"
          rota={(p) => `/plantios/${p.id}`}
          nome="Talhão"
          icone={() => SementesIcon}
          titulo={(p) => talhao(p.talhao_id)}
          detalhe={(p) => `${p.cultivar}, plantado em ${dataBR(p.data_plantio)}`}
          valor={(p) => `${numero(p.area_plantada_ha)} ha`}
          colunas={[
            { titulo: "Cultivar", valor: (p) => p.cultivar },
            { titulo: "Plantio", valor: (p) => dataBR(p.data_plantio) },
            { titulo: "Estágio", valor: (p) => ESTAGIOS[estagioAtual(d, p.id)!] ?? "Sem registro" },
            { titulo: "Colheita prevista", valor: (p) => (p.previsao_colheita ? dataBR(p.previsao_colheita) : "Sem previsão") },
            { titulo: "Área", valor: (p) => `${numero(p.area_plantada_ha)} ha`, numero: true },
          ]}
        />
      ) : (
        <Vazio icone={SementesIcon} titulo="Nenhum plantio nesta safra" texto="Lance o plantio de cada talhão para acompanhar custos e produção.">
          {novo}
        </Vazio>
      )}
    </Pagina>
  )
}

/** Só o que ainda vai acontecer: lembrete com data passada nasceria atrasado. */
const lembretes = (dataPlantio: unknown) => (/^20\d\d-\d\d-\d\d$/.test(String(dataPlantio)) ? calendarioDoPlantio(String(dataPlantio)).filter((t) => t.data >= hoje()) : [])

export function FormularioPlantio({ id }: { id?: string }) {
  const d = useDados()
  const { safra } = useRecorte()
  const opcoes = useOpcoes({ novoNoCampo: !id })
  if (!id && !opcoes.talhoes.length) return <FaltaTalhao titulo="Novo plantio" voltarPara="/plantios" />
  /** Área do talhão que ainda não foi plantada na safra. */
  const livre = (talhaoId: unknown, safraId: unknown) => {
    const t = d.talhoes.find((x) => x.id === talhaoId)
    const plantada = d.plantios.filter((p) => p.talhao_id === talhaoId && p.safra_id === safraId && p.id !== id).reduce((s, p) => s + p.area_plantada_ha, 0)
    return t ? Math.max(0, Math.round((t.area_ha - plantada) * 100) / 100) : null
  }
  /** Colheitas e plantios do mesmo talhão e safra, para o que já foi colhido nunca ficar sem plantio. */
  const noLugar = (talhaoId: unknown, safraId: unknown) => {
    const daqui = (x: { talhao_id: string; safra_id: string }) => x.talhao_id === talhaoId && x.safra_id === safraId
    const colheitas = d.colheitas.filter(daqui)
    return {
      colhida: colheitas.reduce((s, c) => s + c.area_colhida_ha, 0),
      primeiraColheita: colheitas.map((c) => c.data).sort()[0],
      outros: d.plantios.filter((p) => daqui(p) && p.id !== id),
    }
  }
  const areaLivre = (talhaoId: unknown, safraId: unknown) => paraCampo(livre(talhaoId, safraId) || null)
  const sugerido = new URLSearchParams(location.search).get("talhao") ?? opcoes.talhaoPadrao
  // Se o talhão já está todo plantado, a pessoa escolhe outro.
  const talhaoInicial = livre(sugerido, safra?.id) ? sugerido : ""
  const contas = (l: Lido): [string, string][] => {
    const area = Number(l.area_plantada_ha) || 0
    const sementes = Number(l.sementes_por_ha) || 0
    const espacamento = Number(l.espacamento_cm) || 0
    const adubo = Number(l.fertilizante_kg_ha) || 0
    const meta = Number(l.produtividade_esperada_sc_ha) || 0
    const itens: [string, string][] = []
    if (sementes && espacamento) itens.push(["Sementes por metro de linha", numero(sementesPorMetro(sementes, espacamento), 2)])
    if (sementes && area) itens.push(["Sementes para o talhão", numero(sementes * area, 0)])
    if (adubo && area) itens.push(["Fertilizante para o talhão", `${numero(adubo * area, 0)} kg`])
    if (meta && area) itens.push(["Produção esperada", `${numero(meta * area, 0)} sacas`])
    if (l.data_plantio && l.previsao_colheita) {
      const dias = diasEntre(String(l.data_plantio), String(l.previsao_colheita))
      if (dias > 0) itens.push(["Do plantio à colheita", plural(dias, "dia", "dias")])
    }
    return itens
  }

  return (
    <TelaDeRegistro
      tabela="plantios"
      id={id}
      nome="plantio"
      genero="o"
      voltarPara="/plantios"
      padrao={{
        safra_id: safra?.id ?? "",
        talhao_id: talhaoInicial,
        area_plantada_ha: areaLivre(talhaoInicial, safra?.id),
        data_plantio: hoje(),
      }}
      gravarNovo={(plantio, _fotos, lido) =>
        salvarNovos([
          { tabela: "plantios", linha: plantio },
          ...lembretes(plantio.data_plantio)
            .filter((t) => lerVarios(lido.calendario).includes(t.id))
            .map((t) => ({
              tabela: "diario" as const,
              linha: {
                id: novoId(), tipo: t.tipo, situacao: "planejada" as const, data: t.data, descricao: t.descricao, talhao_id: plantio.talhao_id, safra_id: plantio.safra_id,
                insumo_id: null, quantidade: null, unidade: null, observacoes: null, fotos: [],
              },
            })),
        ])
      }
      campos={(v) => {
        const calendario = id ? [] : lembretes(v.data_plantio)
        const resta = livre(v.talhao_id, v.safra_id)
        return [
          { nome: "safra_id", rotulo: "Safra", tipo: "escolha", obrigatorio: true, opcoes: opcoes.safras, meia: true },
          { nome: "talhao_id", rotulo: "Talhão", tipo: "escolha", obrigatorio: true, opcoes: opcoes.talhoes, meia: true },
          { nome: "area_plantada_ha", rotulo: "Área plantada", tipo: "numero", obrigatorio: true, positivo: true, unidade: "ha", meia: true, ajuda: resta == null ? undefined : resta ? `Área livre no talhão: ${numero(resta)} ha.` : "Este talhão já está todo plantado nesta safra." },
          { nome: "data_plantio", rotulo: "Data do plantio", tipo: "data", obrigatorio: true, meia: true },
          { nome: "cultivar", rotulo: "Cultivar ou híbrido", tipo: "texto", obrigatorio: true, sugestoes: opcoes.cultivares },
          { nome: "produtividade_esperada_sc_ha", rotulo: "Produtividade esperada", tipo: "numero", positivo: true, maximo: 1000, comum: [0, 300], unidade: "sc/ha", meia: true, ajuda: "Usada na produção e no lucro estimados." },
          { nome: "previsao_colheita", rotulo: "Previsão de colheita", tipo: "data", meia: true },
          { nome: "sementes_por_ha", rotulo: "Sementes por hectare", tipo: "inteiro", positivo: true, comum: [30_000, 120_000], meia: true, secao: "Semente" },
          { nome: "espacamento_cm", rotulo: "Espaçamento entre linhas", tipo: "numero", casas: 1, positivo: true, maximo: 1000, comum: [30, 120], unidade: "cm", meia: true },
          { nome: "populacao_ha", rotulo: "População desejada", tipo: "inteiro", positivo: true, comum: [30_000, 120_000], unidade: "pl/ha", ajuda: "Plantas por hectare que você espera ter na colheita." },
          { nome: "adubacao", rotulo: "Adubação usada", tipo: "texto", secao: "Adubação", ajuda: "Por exemplo: NPK 08-28-16 no plantio. A adubação de cobertura vai no diário." },
          { nome: "fertilizante_kg_ha", rotulo: "Quantidade de fertilizante", tipo: "numero", unidade: "kg/ha", maximo: 99_999, comum: [0, 2_000] },
          { nome: "observacoes", rotulo: "Observações", tipo: "longo" },
          {
            nome: "calendario", rotulo: "Planejar no diário", tipo: "varios", soNaTela: true, oculto: !calendario.length, secao: "Próximas atividades",
            opcoes: calendario.map((t) => ({ valor: t.id, rotulo: `${diaMes(t.data)}: ${t.descricao}` })),
            ajuda: "Datas médias do ciclo do milho. No diário, você muda a data de cada uma.",
          },
        ]
      }}
      aoMudar={(v, nome, antes) => {
        if (nome !== "talhao_id" && nome !== "safra_id") return
        // Preenche a área com a do talhão, sem mexer no que a pessoa digitou.
        const automatica = areaLivre(antes.talhao_id, antes.safra_id)
        if (!v.area_plantada_ha || v.area_plantada_ha === automatica) return { area_plantada_ha: areaLivre(v.talhao_id, v.safra_id) }
      }}
      conferir={(l, linha) => {
        const resta = livre(l.talhao_id, l.safra_id)
        const area = Number(l.area_plantada_ha)
        const data = String(l.data_plantio)
        const { colhida, primeiraColheita, outros } = noLugar(l.talhao_id, l.safra_id)
        const mudouDeLugar = linha && (l.talhao_id !== linha.talhao_id || l.safra_id !== linha.safra_id)
        const falta = (area: number) => Math.round((colhida - outros.reduce((s, p) => s + p.area_plantada_ha, area)) * 100) > 0
        const estagio = d.acompanhamentos.filter((a) => a.plantio_id === id).map((a) => a.data).sort()[0]
        return {
          talhao_id: mudouDeLugar && colheitasDoPlantio(d, linha.id) ? "Este plantio já tem colheita lançada. Apague a colheita antes de mudar o talhão ou a safra." : undefined,
          area_plantada_ha:
            resta != null && area > resta ? `Passa da área do talhão nesta safra. Restam ${numero(resta)} ha.`
            : linha && falta(area) ? `Já foram colhidos ${numero(colhida)} ha neste talhão.`
            : undefined,
          data_plantio:
            primeiraColheita && ![data, ...outros.map((p) => p.data_plantio)].some((x) => x <= primeiraColheita) ? `Já existe colheita em ${dataBR(primeiraColheita)}. O plantio precisa ser antes.`
            : estagio && data > estagio ? `Já existe estágio registrado em ${dataBR(estagio)}. O plantio precisa ser antes.`
            : undefined,
          populacao_ha:
            l.populacao_ha && l.sementes_por_ha && Number(l.populacao_ha) > Number(l.sementes_por_ha) ? "Não pode ter mais plantas do que sementes por hectare." : undefined,
          previsao_colheita: l.previsao_colheita && l.data_plantio && l.previsao_colheita <= l.data_plantio ? "A colheita precisa ser depois do plantio." : undefined,
        }
      }}
      contas={contas}
    />
  )
}
