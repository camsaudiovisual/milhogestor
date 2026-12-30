import { HugeiconsIcon } from "@hugeicons/react"
import { Add01Icon } from "@hugeicons/core-free-icons"
import { Barras } from "@/components/graficos"
import { EspigaIcon } from "@/components/icones"
import { Lista, Vazio } from "@/components/lista"
import { Pagina } from "@/components/pagina"
import { TelaDeRegistro } from "@/components/registro"
import { BotaoLink } from "@/components/botao-link"
import { BotaoPlanilha } from "@/components/botao-planilha"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { useDados } from "@/dados/armazem"
import { useOpcoes } from "@/dados/opcoes"
import { useRecorte } from "@/dados/recorte"
import { dividir, filtrar, porSafraETalhao, produtividadePorSafra, rankingDeCultivares, receita, resumo, sacas } from "@/dominio/calculos"
import { descontarRomaneio, ROMANEIO_PADRAO } from "@/dominio/campo"
import { dataBR, dinheiro, hoje, lerNumero, numero, paraCampo, plural } from "@/dominio/formato"
import type { Campo, Lido, Valores } from "@/dominio/formulario"
import { nomeDaSafra } from "@/dominio/listas"

const sc = (n: number) => `${numero(n, 0)} sc`
const scHa = (n: number) => `${numero(n, 1)} sc/ha`

export function Colheitas() {
  const d = useDados()
  const { recorte } = useRecorte()
  const { colheitas, plantios, vendas } = filtrar(d, recorte)
  const r = resumo(d, recorte)
  const talhao = (id: string) => d.talhoes.find((t) => t.id === id)?.nome ?? "Talhão apagado"
  const porTalhao = porSafraETalhao(plantios, colheitas)
    .filter((g) => g.produtividade != null)
    .sort((a, b) => b.produtividade! - a.produtividade!)
  const ranking = rankingDeCultivares(d, recorte)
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
            detalhe={(c) => `${dataBR(c.data)}, ${numero(c.area_colhida_ha)} ha`}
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
              { titulo: "Preço na colheita", valor: (c) => (c.preco_saca == null ? "Não informado" : dinheiro(c.preco_saca)), numero: true },
              { titulo: "Receita na colheita", valor: (c) => (c.preco_saca == null ? "—" : dinheiro(receita(c))), numero: true },
            ]}
          />
        ) : (
          <Vazio icone={EspigaIcon} titulo="Nenhuma colheita nesta safra" texto="Ao lançar a colheita, o app calcula sacas, produtividade e receita.">
            {nova}
          </Vazio>
        )}
        {vendas.length > 0 && <BotaoLink para="/vendas" variant="outline">Ver vendas por lote da safra</BotaoLink>}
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
                    referencias={[
                      ...(porTalhao.length > 1 ? [{ valor: r.produtividade!, texto: `Média da safra: ${scHa(r.produtividade!)}` }] : []),
                      ...(r.pontoDeEquilibrio != null ? [{ valor: r.pontoDeEquilibrio, texto: `Para pagar a safra: ${scHa(r.pontoDeEquilibrio)}`, tracejada: true }] : []),
                    ]}
                  />
                </CardContent>
              </Card>
            )}
            {ranking.linhas.length > 0 && (
              <Card>
                <CardHeader>
                  <CardTitle>Cultivares</CardTitle>
                </CardHeader>
                <CardContent>
                  <ol className="divide-y">
                    {ranking.linhas.map((c) => (
                      <li key={c.cultivar} className="py-3 leading-snug first:pt-0 last:pb-0">
                        <div className="flex flex-wrap items-baseline justify-between gap-x-3 font-semibold">
                          <span className="min-w-0 break-words">{c.cultivar}</span>
                          <span className="ml-auto tabular-nums">{c.lucroPorHa == null ? scHa(c.produtividade) : `${dinheiro(Math.abs(c.lucroPorHa))} de ${c.lucroPorHa < 0 ? "prejuízo" : "lucro"} por ha`}</span>
                        </div>
                        <p className="text-muted-foreground">
                          {c.lucroPorHa != null && `${scHa(c.produtividade)}, `}
                          {c.custoPorHa != null && `custo de ${dinheiro(c.custoPorHa)} por ha, `}
                          {c.talhoes.join(", ")}
                        </p>
                      </li>
                    ))}
                  </ol>
                  {ranking.misturados > 0 && <p className="mt-3 text-muted-foreground">{plural(ranking.misturados, "talhão com mais de uma cultivar ficou", "talhões com mais de uma cultivar ficaram")} fora desta conta.</p>}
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
        {d.colheitas.length > 0 && <BotaoPlanilha tabela="colheitas" className="@5xl/app:self-start" />}
      </div>
    </Pagina>
  )
}

const DEFEITOS = [
  { nome: "umidade", rotulo: "Umidade", aceito: ROMANEIO_PADRAO.umidadeAceita, comum: [10, 35] as [number, number] },
  { nome: "impureza", rotulo: "Impureza", aceito: ROMANEIO_PADRAO.impurezaAceita, comum: [0, 10] as [number, number] },
  { nome: "ardidos", rotulo: "Ardidos e avariados", aceito: ROMANEIO_PADRAO.ardidosAceitos, comum: [0, 20] as [number, number] },
]

/** Desconto do romaneio com o que está na tela, ou null se falta peso ou há número inválido. */
function romaneio(v: Record<string, unknown>) {
  const ler = (nome: string) => (typeof v[nome] === "number" ? (v[nome] as number) : (lerNumero(String(v[nome] ?? "")) ?? 0))
  const lido = {
    bruto: ler("rom_bruto"),
    umidade: ler("rom_umidade"), umidadeAceita: ler("rom_umidade_aceita"),
    impureza: ler("rom_impureza"), impurezaAceita: ler("rom_impureza_aceita"),
    ardidos: ler("rom_ardidos"), ardidosAceitos: ler("rom_ardidos_aceita"),
  }
  const { bruto, ...partes } = lido
  return bruto > 0 && Object.values(partes).every((p) => p >= 0 && p < 100) ? descontarRomaneio(lido) : null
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
  const opcoes = useOpcoes({ novoNoCampo: !id })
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

  if (!id && !d.plantios.some((p) => opcoes.idsTalhoes.has(p.talhao_id)))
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
      comFotos
      padrao={{
        ...Object.fromEntries(DEFEITOS.map((x) => [`rom_${x.nome}_aceita`, paraCampo(x.aceito)])),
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
        return {
          ...Object.fromEntries(DEFEITOS.map((x) => [`rom_${x.nome}_aceita`, paraCampo(x.aceito)])),
          ...(exata ? { quantidade: paraCampo(emSacas), medida: "sacas" } : { quantidade: paraCampo(c.quantidade_kg), medida: "kg" }),
        }
      }}
      campos={(v) => {
        const talhoes = comMilho(v.safra_id)
        const plantou = d.plantios.some((p) => p.safra_id === v.safra_id && opcoes.idsTalhoes.has(p.talhao_id))
        return [
          { nome: "safra_id", rotulo: "Safra", tipo: "escolha", obrigatorio: true, opcoes: opcoes.safras, meia: true },
          { nome: "talhao_id", rotulo: "Talhão", tipo: "escolha", obrigatorio: true, opcoes: talhoes, meia: true, ajuda: talhoes.length ? undefined : plantou ? "Tudo o que foi plantado nesta safra já foi colhido." : "Nenhum talhão plantado nesta safra." },
          { nome: "data", rotulo: "Data da colheita", tipo: "data", obrigatorio: true, meia: true },
          { nome: "area_colhida_ha", rotulo: "Área colhida", tipo: "numero", obrigatorio: true, positivo: true, unidade: "ha", meia: true, ajuda: v.talhao_id ? `Falta colher neste talhão: ${numero(falta(v.talhao_id, v.safra_id))} ha.` : undefined },
          { nome: "encerrada", rotulo: "Terminei a colheita deste talhão", tipo: "marcar" },
          { nome: "romaneio", rotulo: "Calcular o desconto do romaneio", tipo: "marcar", soNaTela: true, secao: "Produção" },
          { nome: "rom_bruto", rotulo: "Peso da carga, sem o caminhão", tipo: "numero", obrigatorio: true, positivo: true, unidade: "kg", soNaTela: true, oculto: v.romaneio !== "sim" },
          ...DEFEITOS.flatMap((x): Campo[] => [
            { nome: `rom_${x.nome}`, rotulo: x.rotulo, tipo: "numero", maximo: 99, comum: x.comum, unidade: "%", meia: true, soNaTela: true, oculto: v.romaneio !== "sim" },
            { nome: `rom_${x.nome}_aceita`, rotulo: `${x.rotulo}: aceito sem desconto`, tipo: "numero", obrigatorio: true, maximo: 99, unidade: "%", meia: true, soNaTela: true, oculto: v.romaneio !== "sim" },
          ]),
          { nome: "medida", rotulo: "Informar a produção em", tipo: "botoes", obrigatorio: true, opcoes: MEDIDAS, soNaTela: true },
          { nome: "quantidade", rotulo: "Quantidade colhida", tipo: "numero", casas: 3, obrigatorio: true, unidade: v.medida, soNaTela: true, ajuda: v.romaneio === "sim" ? "Peso líquido calculado acima. Se o armazém usou outra tabela, corrija aqui." : "Já com o desconto de umidade e impureza. Perdeu tudo? Digite 0." },
          { nome: "preco_saca", rotulo: "Preço de venda da saca", tipo: "numero", positivo: true, maximo: 100_000, comum: [20, 200], unidade: "R$", meia: true, ajuda: "Só se vendeu toda esta colheita. Para vender em partes, deixe em branco e lance em Vendas." },
          { nome: "peso_saca_kg", rotulo: "Peso da saca", tipo: "numero", obrigatorio: true, positivo: true, maximo: 1000, comum: [40, 70], unidade: "kg", meia: true },
          { nome: "observacoes", rotulo: "Observações", tipo: "longo" },
        ]
      }}
      aoMudar={(v, nome, antes): Valores | undefined => {
        if (nome === "romaneio" || nome.startsWith("rom_")) {
          const conta = v.romaneio === "sim" ? romaneio(v) : null
          return conta ? { quantidade: paraCampo(conta.liquido), medida: "kg" } : undefined
        }
        // Colheu tudo o que faltava: marca como terminada. Colheu menos: desmarca, e a pessoa decide.
        if (nome === "area_colhida_ha") {
          const area = lerNumero(v.area_colhida_ha)
          if (area === lerNumero(antes.area_colhida_ha ?? "")) return
          return { encerrada: area === falta(v.talhao_id, v.safra_id) ? "sim" : "" }
        }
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
        const desconto = l.romaneio ? romaneio(l) : null
        const descontos: [string, string][] = desconto
          ? ([["Desconto de impureza", desconto.porImpureza], ["Desconto de umidade", desconto.porUmidade], ["Desconto de ardidos", desconto.porArdidos]] as const).filter(([, q]) => q > 0).map(([nome, q]) => [nome, `${numero(q, 0)} kg`])
          : []
        if (!kg || !peso) return descontos
        const total = kg / peso
        const produtividade = dividir(total, area)
        const itens: [string, string][] = [...descontos, ["Sacas", `${numero(total, 1)} sc`]]
        if (l.medida === "sacas") itens.push(["Peso total", `${numero(kg, 0)} kg`])
        if (produtividade != null) itens.push(["Produtividade", scHa(produtividade)])
        if (preco) itens.push(["Receita", dinheiro(total * preco)])
        return itens
      }}
      paraLinha={(l) => ({ ...l, quantidade_kg: emQuilos(l) })}
    />
  )
}
