import { DEMO } from "@/lib/rotas"
import { HugeiconsIcon } from "@hugeicons/react"
import { Add01Icon, CheckmarkCircle02Icon, NotebookTextIcon } from "@hugeicons/core-free-icons"
import { Pendencia } from "@/components/envio"
import { Filtro } from "@/components/filtro"
import { cn } from "cn"
import { ICONES_DIARIO } from "@/components/icones-diario"
import { Vazio } from "@/components/lista"
import { Pagina } from "@/components/pagina"
import { FaltaTalhao, TelaDeRegistro } from "@/components/registro"
import { Semana } from "@/components/semana"
import { Fotos } from "@/components/visor"
import { Button } from "@/components/ui/button"
import { BotaoLink } from "@/components/botao-link"
import { Card } from "@/components/ui/card"
import { NativeSelectOption } from "@/components/ui/native-select"
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group"
import { marcarComoFeita } from "@/dados/acoes"
import { salvarNovos, useDados } from "@/dados/armazem"
import { useConta } from "@/dados/conta"
import { caminhoNovo } from "@/dados/fotos"
import { novoId } from "@/dados/local"
import { useOpcoes } from "@/dados/opcoes"
import { useRecorte } from "@/dados/recorte"
import { estoque, filtrar } from "@/dominio/calculos"
import { atraso, dataBR, hoje, numero, quando, quantia } from "@/dominio/formato"
import { repartir } from "@/dominio/campo"
import { lerVarios, opcoesDe } from "@/dominio/formulario"
import type { Campo, Lido, Opcao } from "@/dominio/formulario"
import { SITUACOES_DIARIO, TIPOS_DIARIO } from "@/dominio/listas"
import type { Diario, TipoDiario } from "@/dominio/tipos"
import { COMERCIAL } from "@/lib/distribuicao"
import { SemaforoDePulverizacao } from "@/telas/tempo"
import { useTelaLarga } from "@/lib/hooks"
import { Link, useFiltroDaTela } from "@/lib/rotas"

const POR_VEZ = 40
const FICHA = "h-11 shrink-0 rounded-full bg-card px-4 whitespace-nowrap"

function Registro({ x, talhao }: { x: Diario; talhao: string }) {
  const planejada = x.situacao === "planejada"
  const atrasada = planejada && x.data < hoje()
  return (
    <li className="relative flex gap-3 px-4 py-3 active:bg-secondary @5xl/app:hover:bg-secondary/60">
      <span className={cn("grid size-11 shrink-0 place-items-center rounded-full", atrasada ? "bg-destructive/10 text-destructive" : "bg-secondary text-primary")}>
        <HugeiconsIcon icon={ICONES_DIARIO[x.tipo]} strokeWidth={2} className="size-6" aria-hidden="true" />
      </span>
      <div className="flex min-w-0 flex-1 flex-wrap items-center leading-snug @min-[40rem]/app:grid @min-[40rem]/app:grid-cols-[minmax(0,1fr)_auto] @min-[40rem]/app:*:col-start-1">
        <Link para={`/diario/${x.id}`} className="w-full font-semibold break-words after:absolute after:inset-0">
          {x.descricao}
        </Link>
        {planejada && (
          <p className={cn("w-full font-medium", atrasada && "text-destructive")}>
            {dataBR(x.data)}, {atrasada ? atraso(x.data) : quando(x.data)}
          </p>
        )}
        <p className="w-full text-muted-foreground">
          {talhao}
          {x.descricao !== TIPOS_DIARIO[x.tipo] && `, ${TIPOS_DIARIO[x.tipo].toLowerCase()}`}
        </p>
        {x.observacoes && <p className="mt-1 line-clamp-2 w-full break-words">{x.observacoes}</p>}
        {x.fotos.length > 0 && (
          <div className="mt-2 flex w-full gap-2">
            <Fotos caminhos={x.fotos} mostrar={3} texto={`${x.descricao}, ${talhao}, ${dataBR(x.data)}`} />
          </div>
        )}
        <div className="mt-1 flex w-full flex-wrap items-center gap-2 empty:hidden @min-[40rem]/app:contents">
          {x.quantidade != null && <p className="tabular-nums @min-[40rem]/app:col-start-1">{quantia(x.quantidade, x.unidade)}</p>}
        {!DEMO && planejada && (
          <Button size="sm" variant="secondary" aria-label={`Marcar feita: ${x.descricao}`} className="z-10 ml-auto @min-[40rem]/app:col-start-2! @min-[40rem]/app:row-span-3 @min-[40rem]/app:row-start-1 @min-[40rem]/app:ml-3" onClick={() => void marcarComoFeita(x)}>
            <HugeiconsIcon icon={CheckmarkCircle02Icon} strokeWidth={2} data-icon="inline-start" aria-hidden="true" />
            Marcar feita
          </Button>
        )}
        </div>
      </div>
      <Pendencia chave={`diario/${x.id}`} />
    </li>
  )
}

export function DiarioDeCampo() {
  const d = useDados()
  const { recorte } = useRecorte()
  const [tipo, setTipo] = useFiltroDaTela<string>("tipo", "")
  const [dia, setDia] = useFiltroDaTela<string>("dia", "")
  const [limite, setLimite] = useFiltroDaTela<number>("limite", POR_VEZ)
  // No celular, o botão Registrar da barra de baixo já faz isso.
  const telaLarga = useTelaLarga()
  const talhoes = new Map(d.talhoes.map((t) => [t.id, t.nome]))
  const doRecorte = [
    ...filtrar(d, recorte).diario,
    // Registro sem safra aparece em qualquer safra.
    ...(recorte.safraId ? filtrar(d, { ...recorte, safraId: null }).diario.filter((x) => !x.safra_id) : []),
  ]
  const doTipo = doRecorte.filter((x) => !tipo || x.tipo === tipo)
  const registros = doTipo.filter((x) => !dia || x.data === dia)
  const aFazer = registros.filter((x) => x.situacao === "planejada").sort((a, b) => a.data.localeCompare(b.data))
  const feitas = registros.filter((x) => x.situacao === "feita").sort((a, b) => b.data.localeCompare(a.data))
  const visiveis = feitas.slice(0, limite)
  const novo = (
    <BotaoLink para="/registrar" variant={doRecorte.length ? "secondary" : "default"}>
      <HugeiconsIcon icon={Add01Icon} strokeWidth={2} data-icon="inline-start" aria-hidden="true" />
      Novo registro
    </BotaoLink>
  )

  const bloco = (titulo: string, lista: Diario[]) => (
    <section key={titulo}>
      <h2 className="mb-2 px-1 text-lg font-bold">{titulo}</h2>
      <Card className="gap-0 py-0">
        <ul className="divide-y">
          {lista.map((x) => (
            <Registro key={x.id} x={x} talhao={talhoes.get(x.talhao_id) ?? "Talhão apagado"} />
          ))}
        </ul>
      </Card>
    </section>
  )

  const tipos = (Object.keys(TIPOS_DIARIO) as TipoDiario[]).filter((t) => t === tipo || doRecorte.some((x) => x.tipo === t))
  const fichas = tipos.length > 1 && (
    <ToggleGroup
      aria-label="Tipo de registro"
      variant="outline"
      className="-mx-4 mb-4 w-auto max-w-none justify-start gap-2 overflow-x-auto px-4 py-1 [scrollbar-width:none]"
      value={[tipo || "todos"]}
      onValueChange={(v) => v[0] && setTipo(v[0] === "todos" ? "" : v[0])}
    >
      <ToggleGroupItem value="todos" className={FICHA}>Todos</ToggleGroupItem>
      {tipos.map((t) => (
        <ToggleGroupItem key={t} value={t} className={FICHA}>
          <HugeiconsIcon icon={ICONES_DIARIO[t]} strokeWidth={2} data-icon="inline-start" aria-hidden="true" />
          {TIPOS_DIARIO[t]}
        </ToggleGroupItem>
      ))}
    </ToggleGroup>
  )
  const filtro = doRecorte.length > 0 && (
    <Filtro className="flex-1" aria-label="Tipo de registro" value={tipo} onChange={(e) => setTipo(e.target.value)}>
      <NativeSelectOption value="">Todos os tipos</NativeSelectOption>
      {Object.entries(TIPOS_DIARIO).map(([valor, rotulo]) => (
        <NativeSelectOption key={valor} value={valor}>
          {rotulo}
        </NativeSelectOption>
      ))}
    </Filtro>
  )

  return (
    <Pagina titulo="Diário de campo" comRecorte filtro={telaLarga && filtro} acao={telaLarga && doRecorte.length > 0 && novo}>
      {!telaLarga && fichas}
      <div className="flex flex-col gap-5">
        {doRecorte.length > 0 && <Semana registros={doTipo} dia={dia} escolher={setDia} />}
        {dia && registros.length > 0 && <Button variant="outline" onClick={() => setDia("")}>Ver todos os dias</Button>}
        {aFazer.length > 0 && bloco("Para fazer", aFazer)}
        {[...new Set(visiveis.map((x) => x.data))].map((data) =>
          bloco(data >= hoje() ? "Hoje" : `${dataBR(data)}, ${quando(data)}`, visiveis.filter((x) => x.data === data))
        )}
        {feitas.length > limite && (
          <Button variant="outline" onClick={() => setLimite(limite + POR_VEZ)}>
            Mostrar mais
          </Button>
        )}
        {!registros.length && (
          <Vazio icone={NotebookTextIcon} titulo={dia ? `Nenhum registro em ${dataBR(dia)}` : doRecorte.length ? "Nenhum registro deste tipo" : "O diário está em branco"} texto={doRecorte.length ? undefined : "Anote o que foi feito em cada talhão. Funciona sem internet."}>
            {!doRecorte.length && novo}
            {dia && <Button variant="secondary" onClick={() => setDia("")}>Ver todos os dias</Button>}
          </Vazio>
        )}
      </div>
    </Pagina>
  )
}

/** Unidades que fazem sentido por hectare. Hora e diária, não. */
const POR_AREA = ["kg", "L", "sacos", "unidades"]
const SEM_INSUMO: TipoDiario[] = ["chuva", "mao_de_obra"]
const CATEGORIA_DO_TIPO: Partial<Record<TipoDiario, string>> = {
  plantio: "Sementes",
  adubacao: "Fertilizantes",
  defensivo: "Defensivos",
  pragas_doencas: "Defensivos",
  maquinas: "Combustíveis",
}
const UNIDADES_LIVRES: Partial<Record<TipoDiario, string[]>> = {
  irrigacao: ["mm", "horas"],
  mao_de_obra: ["diárias", "horas", "pessoas"],
  maquinas: ["horas", "km", "L"],
}

export function FormularioDiario({ id }: { id?: string }) {
  const d = useDados()
  const { safra } = useRecorte()
  const opcoes = useOpcoes({ novoNoCampo: !id })
  const parametros = new URLSearchParams(location.search)
  const tipoInicial = (parametros.get("tipo") ?? "") as TipoDiario | ""
  const { usuario } = useConta()
  if (!id && !opcoes.talhoes.length) return <FaltaTalhao titulo="Novo registro no diário" voltarPara="/diario" />
  const insumo = (iid: string) => d.insumos.find((i) => i.id === iid)
  const talhao = (tid: string) => d.talhoes.find((t) => t.id === tid)
  const unidadeDe = (l: Lido) => (l.quantidade == null ? null : (insumo(String(l.insumo_id))?.unidade ?? (l.tipo === "chuva" ? "mm" : (l.unidade as string | null))))
  /** O que fica em cada talhão, com a quantidade dele. */
  const porTalhao = (l: Lido) => {
    const outros = lerVarios(l.outros).filter((tid) => opcoes.idsTalhoes.has(tid))
    const ids = [...new Set([String(l.talhao_id), ...outros])]
    const partes = repartir(l.quantidade as number | null, unidadeDe(l), l.por === "ha", ids.map((t) => talhao(t)?.area_ha ?? 0))
    return ids.map((t, i) => ({ id: t, quantidade: partes[i] }))
  }

  return (
    <TelaDeRegistro
      tabela="diario"
      id={id}
      nome="registro no diário"
      genero="o"
      voltarPara="/diario"
      comFotos
      topo={(v) => !COMERCIAL && v.tipo === "defensivo" && v.data === hoje() && <SemaforoDePulverizacao fazenda={d.fazendas.find((f) => f.id === talhao(v.talhao_id)?.fazenda_id)} />}
      padrao={{
        tipo: tipoInicial,
        descricao: tipoInicial && TIPOS_DIARIO[tipoInicial],
        situacao: "feita",
        data: hoje(),
        talhao_id: parametros.get("talhao") ?? opcoes.talhaoPadrao,
        safra_id: safra?.id ?? "",
        por: "total",
        unidade: tipoInicial === "chuva" ? "mm" : (tipoInicial && UNIDADES_LIVRES[tipoInicial]?.[0]) || "",
      }}
      campos={(v) => {
        const tipo = v.tipo as TipoDiario
        const chuva = tipo === "chuva"
        const doTipo = CATEGORIA_DO_TIPO[tipo]
        const escolhido = insumo(v.insumo_id)
        // Primeiro os insumos que combinam com a atividade.
        const insumos = [...opcoes.insumos].sort((a, b) => Number(b.grupo === doTipo) - Number(a.grupo === doTipo))
        const livres = UNIDADES_LIVRES[tipo] ?? ["kg", "L", "sacos", "horas", "unidades"]
        const unidades: Opcao[] = [...new Set([...livres, ...(v.unidade ? [v.unidade] : [])])].map((u) => ({ valor: u, rotulo: u }))
        const irrigacao = tipo === "irrigacao" && !escolhido
        const rotuloIrrigacao = v.unidade === "horas" ? "Tempo de irrigação em horas" : v.unidade === "mm" ? "Água aplicada em mm" : "Quantidade de água"
        const porArea = Boolean(escolhido) || POR_AREA.includes(v.unidade)
        const quantidade: Campo = {
          nome: "quantidade", rotulo: chuva ? "Quanto choveu" : irrigacao ? rotuloIrrigacao : porArea && v.por === "ha" ? "Quantidade por hectare" : "Quantidade total usada", tipo: "numero", casas: 3, obrigatorio: Boolean(escolhido) || chuva,
          unidade: escolhido?.unidade ?? (chuva ? "mm" : undefined), meia: true,
        }
        const outros = id ? [] : opcoes.talhoes.filter((o) => o.valor !== v.talhao_id)
        return [
          { nome: "tipo", rotulo: "Atividade", tipo: "escolha", obrigatorio: true, opcoes: opcoesDe(TIPOS_DIARIO) },
          { nome: "situacao", rotulo: "Situação", tipo: "botoes", obrigatorio: true, opcoes: opcoesDe(SITUACOES_DIARIO), oculto: chuva },
          { nome: "data", rotulo: v.situacao === "planejada" ? "Para quando" : "Data", tipo: "data", obrigatorio: true, meia: true },
          { nome: "talhao_id", rotulo: "Talhão", tipo: "escolha", obrigatorio: true, opcoes: opcoes.talhoes, meia: true },
          {
            nome: "outros", rotulo: "Foi igual em outros talhões?", tipo: "varios", soNaTela: true, oculto: !v.talhao_id || !outros.length, opcoes: outros.map((o) => ({ ...o, rotulo: o.grupo ? `${o.rotulo}, ${o.grupo}` : o.rotulo })),
            ajuda: "Cada talhão marcado ganha o próprio registro.",
          },
          ...(chuva ? [quantidade] : []),
          { nome: "descricao", rotulo: "Descrição", tipo: "texto", obrigatorio: true },
          {
            nome: "insumo_id", rotulo: "Insumo usado", tipo: "escolha", opcoes: insumos, vazio: "Nenhum", oculto: SEM_INSUMO.includes(tipo) || !insumos.length,
            ajuda: escolhido && `Em estoque: ${quantia(estoque(d, escolhido.id).saldo, escolhido.unidade)}. O uso é descontado quando a atividade é feita.`,
          },
          { nome: "por", rotulo: "Informar a quantidade", tipo: "botoes", soNaTela: true, opcoes: [{ valor: "total", rotulo: lerVarios(v.outros).length ? "Total dos talhões" : "No talhão todo" }, { valor: "ha", rotulo: "Por hectare" }], oculto: !porArea || chuva },
          ...(chuva ? [] : [quantidade]),
          { nome: "unidade", rotulo: "Unidade", tipo: "escolha", opcoes: unidades, oculto: Boolean(escolhido) || chuva, vazio: "Nenhuma", meia: true },
          { nome: "safra_id", rotulo: "Safra", tipo: "escolha", opcoes: opcoes.safras, vazio: "Fora de safra", oculto: !opcoes.safras.length },
          { nome: "observacoes", rotulo: "Observações", tipo: "longo" },
        ]
      }}
      aoMudar={(v, nome, antes) => {
        if (nome === "insumo_id") return { unidade: insumo(v.insumo_id)?.unidade ?? UNIDADES_LIVRES[v.tipo as TipoDiario]?.[0] ?? "" }
        if (nome !== "tipo") return
        const tipo = v.tipo as TipoDiario
        const padraoAntigo = TIPOS_DIARIO[antes.tipo as TipoDiario] ?? ""
        return {
          ...(!v.descricao || v.descricao === padraoAntigo ? { descricao: TIPOS_DIARIO[tipo] ?? "" } : {}),
          ...(insumo(v.insumo_id) && !SEM_INSUMO.includes(tipo) ? {} : { unidade: UNIDADES_LIVRES[tipo]?.[0] ?? "" }),
        }
      }}
      conferir={(l) => ({
        data:
          l.situacao === "planejada" || String(l.data) <= hoje() ? undefined
          : l.tipo === "chuva" ? "Esta data ainda não chegou."
          : 'Esta data ainda não chegou. Marque "Ainda vou fazer" ou mude a data.',
      })}
      contas={(l) => {
        const partes = porTalhao(l)
        if (l.quantidade == null || !l.talhao_id || (partes.length === 1 && l.por !== "ha")) return []
        return partes.map((x) => [`${talhao(x.id)?.nome}, ${numero(talhao(x.id)?.area_ha ?? 0)} ha`, quantia(x.quantidade!, unidadeDe(l))])
      }}
      paraLinha={(l) => ({ ...l, situacao: l.situacao ?? "feita", unidade: unidadeDe(l), quantidade: porTalhao({ ...l, outros: null })[0].quantidade })}
      gravarNovo={(linha, fotos, lido) =>
        salvarNovos(
          porTalhao(lido).map((x, i) => ({
            tabela: "diario",
            linha: { ...linha, id: i ? novoId() : linha.id, talhao_id: x.id, quantidade: x.quantidade },
            // Cada registro tem as próprias fotos: apagar um não tira a foto do outro.
            novas: i ? fotos.map((f) => ({ ...f, caminho: caminhoNovo(usuario!.id) })) : fotos,
          }))
        )
      }
    />
  )
}
