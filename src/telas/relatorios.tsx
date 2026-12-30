import { useId, useState } from "react"
import { HugeiconsIcon } from "@hugeicons/react"
import {
  Download04Icon,
  FileChartColumnIcon,
  Share08Icon,
} from "@hugeicons/core-free-icons"
import { cn } from "cn"
import { BotaoLink } from "@/components/botao-link"
import { Detalhes } from "@/components/detalhes"
import { Vazio } from "@/components/lista"
import { Pagina } from "@/components/pagina"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import {
  Field,
  FieldError,
  FieldGroup,
  FieldLabel,
} from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select"
import {
  Table,
  TableBody,
  TableCell,
  TableFooter,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import { toast } from "@/components/ui/toast"
import { EXEMPLO } from "@/dados/android"
import { useDados } from "@/dados/armazem"
import { useRecorte } from "@/dados/recorte"
import { dataBR, hoje } from "@/dominio/formato"
import { opcoesDe } from "@/dominio/formulario"
import type { Opcao } from "@/dominio/formulario"
import { nomeDaSafra } from "@/dominio/listas"
import { montarRelatorio, NADA, RELATORIOS } from "@/dominio/relatorios"
import type {
  Bloco,
  Coluna,
  Filtros,
  TipoDeRelatorio,
} from "@/dominio/relatorios"
import { baixarArquivo } from "@/lib/arquivos"
import { enderecoDe } from "@/lib/rotas"
import { ANDROID } from "@/lib/android"
import { useTelaLarga } from "@/lib/hooks"
import { gerarPdf } from "@/lib/pdf"

const PDF = "application/pdf"
const dataPorExtenso = new Intl.DateTimeFormat("pt-BR", { dateStyle: "long", timeZone: "UTC" })
const porExtenso = (iso: string) => dataPorExtenso.format(new Date(`${iso}T00:00:00Z`))

function periodo(de: string, ate: string) {
  if (de && ate) return de === ate ? porExtenso(de) : `De ${porExtenso(de)} até ${porExtenso(ate)}`
  if (de) return `A partir de ${porExtenso(de)}`
  if (ate) return `Até ${porExtenso(ate)}`
  return "Todo o período selecionado"
}

const PODE_COMPARTILHAR = ANDROID || Boolean(
  navigator.canShare?.({
    files: [new File([""], "relatorio.pdf", { type: PDF })],
  })
)
const POR_VEZ = 30

function Escolha({
  rotulo,
  valor,
  todos,
  opcoes,
  aoMudar,
}: {
  rotulo: string
  valor: string
  todos?: string
  opcoes: Opcao[]
  aoMudar: (valor: string) => void
}) {
  const id = useId()
  return (
    <Field>
      <FieldLabel htmlFor={id}>{rotulo}</FieldLabel>
      <NativeSelect
        id={id}
        className="w-full"
        value={valor}
        onChange={(e) => aoMudar(e.target.value)}
      >
        {todos && <NativeSelectOption value="">{todos}</NativeSelectOption>}
        {opcoes.map((o) => (
          <NativeSelectOption key={o.valor} value={o.valor}>
            {o.rotulo}
          </NativeSelectOption>
        ))}
      </NativeSelect>
    </Field>
  )
}

function Data({
  rotulo,
  valor,
  erro,
  aoMudar,
}: {
  rotulo: string
  valor: string
  erro?: string
  aoMudar: (valor: string) => void
}) {
  const id = useId()
  return (
    <Field data-invalid={erro ? true : undefined}>
      <FieldLabel htmlFor={id}>
        {rotulo}{" "}
        <span className="font-normal text-muted-foreground">(opcional)</span>
      </FieldLabel>
      <Input
        id={id}
        type="date"
        min="2000-01-01"
        max="2099-12-31"
        value={valor}
        aria-invalid={erro ? true : undefined}
        aria-describedby={erro ? `${id}-erro` : undefined}
        onChange={(e) => aoMudar(e.target.value)}
      />
      {erro && <FieldError id={`${id}-erro`}>{erro}</FieldError>}
    </Field>
  )
}

/** Lista no celular e quatro colunas na tela larga, onde o valor ficaria longe do nome. */
function Resumo({ itens }: { itens: [string, string][] }) {
  if (!useTelaLarga()) return <Detalhes itens={itens} />
  return (
    <dl className="grid grid-cols-4 gap-x-6 gap-y-4">
      {itens.map(([rotulo, valor]) => (
        <div key={rotulo}>
          <dt className="text-muted-foreground">{rotulo}</dt>
          <dd className="text-lg font-semibold tabular-nums">{valor}</dd>
        </div>
      ))}
    </dl>
  )
}

/** No celular, cada linha da tabela vira um item: nome e valor principal em cima, o resto embaixo. */
function Item({
  colunas,
  linha,
  nome,
  principal,
}: {
  colunas: Coluna[]
  linha: string[]
  nome: number
  principal: number
}) {
  const resto = colunas
    .map((c, i) => ({ titulo: c.titulo, texto: linha[i], i }))
    .filter(
      (x) => x.i !== nome && x.i !== principal && x.texto && x.texto !== NADA
    )
  return (
    <li className="px-(--card-spacing) py-3 leading-snug">
      <div className="flex flex-wrap items-baseline justify-between gap-x-3 font-semibold">
        <span className="min-w-0 break-words">{linha[nome]}</span>
        <span className="ml-auto text-right tabular-nums">
          {linha[principal]}
        </span>
      </div>
      <dl className="flex flex-wrap gap-x-4">
        {resto.map((x) => (
          <div key={x.titulo} className="flex min-w-0 flex-wrap gap-x-1.5">
            <dt className="max-w-full text-muted-foreground">{x.titulo}</dt>
            <dd className="min-w-0 break-words whitespace-pre-line tabular-nums">
              {x.texto}
            </dd>
          </div>
        ))}
      </dl>
    </li>
  )
}

function Tabela({ bloco: b }: { bloco: Extract<Bloco, { tipo: "tabela" }> }) {
  const larga = useTelaLarga()
  const [limite, setLimite] = useState(POR_VEZ)
  const visiveis = b.linhas.slice(0, limite)
  if (!b.linhas.length)
    return (
      <p className="px-(--card-spacing) text-muted-foreground">{b.vazio}</p>
    )

  const estilo = (i: number) =>
    cn(
      i === 0 && "pl-(--card-spacing)",
      i === b.colunas.length - 1 && "pr-(--card-spacing)",
      b.colunas[i].numero && "text-right"
    )
  const celulas = (l: string[]) =>
    l.map((texto, i) => (
      <TableCell
        key={i}
        className={cn(
          "align-top",
          estilo(i),
          b.colunas[i].numero ? "tabular-nums" : "whitespace-pre-line"
        )}
      >
        {texto}
      </TableCell>
    ))
  const nome = b.colunas.findIndex(
    (c) => c.titulo !== "Data" && c.titulo !== "Safra"
  )
  const principal = b.colunas.findLastIndex((c) => c.numero)
  return (
    <>
      {larga ? (
        <Table>
          <TableHeader>
            <TableRow className="hover:bg-transparent">
              {b.colunas.map((c, i) => (
                <TableHead key={c.titulo} className={estilo(i)}>
                  {c.titulo}
                </TableHead>
              ))}
            </TableRow>
          </TableHeader>
          <TableBody>
            {visiveis.map((l, i) => (
              <TableRow key={i} className="hover:bg-transparent">
                {celulas(l)}
              </TableRow>
            ))}
          </TableBody>
          {b.total && (
            <TableFooter className="font-semibold">
              <TableRow className="hover:bg-transparent">
                {celulas(b.total)}
              </TableRow>
            </TableFooter>
          )}
        </Table>
      ) : (
        <div>
          <div
            className="flex justify-between gap-3 border-b px-(--card-spacing) pb-2 font-semibold text-muted-foreground"
            aria-hidden="true"
          >
            <span>{b.colunas[nome].titulo}</span>
            <span className="text-right">{b.colunas[principal].titulo}</span>
          </div>
          <ul className="divide-y">
            {visiveis.map((l, i) => (
              <Item
                key={i}
                colunas={b.colunas}
                linha={l}
                nome={nome}
                principal={principal}
              />
            ))}
          </ul>
          {b.total && (
            <ul className="border-t bg-muted/50">
              <Item
                colunas={b.colunas}
                linha={b.total}
                nome={0}
                principal={principal}
              />
            </ul>
          )}
        </div>
      )}
      {b.linhas.length > limite && (
        <div className="p-(--card-spacing)">
          <Button
            variant="outline"
            className="w-full"
            onClick={() => setLimite(b.linhas.length)}
          >
            Mostrar as {b.linhas.length} linhas
          </Button>
        </div>
      )}
    </>
  )
}

export default function Relatorios() {
  const d = useDados()
  const { safras, recorte } = useRecorte()
  const [tipo, setTipo] = useState<TipoDeRelatorio>("resumo")
  const [pdfSalvo, setPdfSalvo] = useState(false)
  const [f, setF] = useState<Filtros>({
    safraId: recorte.safraId ?? "",
    fazendaId: d.fazendas.length > 1 ? (recorte.fazendaId ?? "") : "",
    talhaoId: "",
    de: "",
    ate: "",
  })
  const mudar = (parte: Partial<Filtros>) => {
    setPdfSalvo(false)
    setF((antes) => ({ ...antes, ...parte }))
  }

  if (!d.safras.length)
    return (
      <Pagina titulo="Relatórios" voltarPara="/mais">
        <Vazio
          icone={FileChartColumnIcon}
          titulo="Crie uma safra para ver os relatórios"
          texto="Cada gasto, plantio e colheita entra no relatório da safra."
        >
          <BotaoLink para="/safras/nova">Criar safra</BotaoLink>
        </Vazio>
      </Pagina>
    )

  const erroDeData = (valor: string) => valor && !/^20\d\d-\d\d-\d\d$/.test(valor) ? "Use uma data entre 2000 e 2099." : undefined
  const erroInicial = erroDeData(f.de)
  const erroFinal = erroDeData(f.ate) ?? (!erroInicial && f.de && f.ate && f.ate < f.de ? "A data final vem antes da inicial." : undefined)
  const datasInvalidas = Boolean(erroInicial || erroFinal)
  const r = montarRelatorio(d, tipo, f)
  const fazenda = (id: string) => d.fazendas.find((x) => x.id === id)?.nome
  const talhoes = d.talhoes.filter(
    (t) => !f.fazendaId || t.fazenda_id === f.fazendaId
  )

  async function gerar() {
    const logo = await fetch(enderecoDe("/icones/apple-touch-icon.png"))
      .then(async (resposta) => new Uint8Array(await resposta.arrayBuffer()))
      .catch(() => undefined)
    const exemplo = d.perfis[0]?.id === EXEMPLO.id
    const pdf = gerarPdf(r, {
      exemplo,
      produtor: d.perfis[0]?.nome ?? "",
      emitidoEm: dataBR(hoje()),
      logo,
    })
    return new File(
      [pdf.output("blob")],
      `${exemplo ? "Exemplo - Dados fictícios - " : ""}${r.titulo} - ${r.filtros[0][1]}.pdf`.replaceAll("/", "-"),
      { type: PDF }
    )
  }

  async function entregar(como: "baixar" | "compartilhar") {
    if (como === "baixar") setPdfSalvo(false)
    try {
      const arquivo = await gerar()
      if (como === "compartilhar" && ANDROID)
        return await baixarArquivo(arquivo, arquivo.name, true)
      if (como === "compartilhar")
        return await navigator.share({ files: [arquivo], title: r.titulo })
      await baixarArquivo(arquivo, arquivo.name)
      if (ANDROID) return setPdfSalvo(true)
      toast.add({
        id: "pdf-baixado",
        type: "success",
        title: "PDF baixado",
        description: "Está nos downloads do aparelho.",
      })
    } catch (erro) {
      // A pessoa fechou a janela de compartilhar.
      if ((erro as Error).name === "AbortError") return
      console.error(erro)
      toast.add({
        type: "error",
        title: `Não deu para ${como} o PDF`,
        description: "Tente de novo.",
      })
    }
  }

  return (
    <Pagina titulo="Relatórios" voltarPara="/mais">
      <div className="flex flex-col gap-4">
        <Card>
          <CardContent className="flex flex-col gap-6">
            <FieldGroup className="grid items-start gap-5 @min-[40rem]/app:grid-cols-2 @5xl/app:grid-cols-3">
              <Escolha
                rotulo="Relatório"
                valor={tipo}
                opcoes={opcoesDe(RELATORIOS)}
                aoMudar={(v) => {
                  setPdfSalvo(false)
                  setTipo(v as TipoDeRelatorio)
                }}
              />
              <Escolha
                rotulo="Safra"
                valor={f.safraId}
                todos="Todas as safras"
                opcoes={safras.map((s) => ({
                  valor: s.id,
                  rotulo: nomeDaSafra(s),
                }))}
                aoMudar={(safraId) => mudar({ safraId })}
              />
              {d.fazendas.length > 1 && (
                <Escolha
                  rotulo="Fazenda"
                  valor={f.fazendaId}
                  todos="Todas as fazendas"
                  opcoes={d.fazendas.map((x) => ({
                    valor: x.id,
                    rotulo: x.nome,
                  }))}
                  aoMudar={(fazendaId) => mudar({ fazendaId, talhaoId: "" })}
                />
              )}
              <Escolha
                rotulo="Talhão"
                valor={f.talhaoId}
                todos="Todos os talhões"
                opcoes={talhoes.map((t) => ({
                  valor: t.id,
                  rotulo:
                    d.fazendas.length > 1 && !f.fazendaId
                      ? `${t.nome} (${fazenda(t.fazenda_id)})`
                      : t.nome,
                }))}
                aoMudar={(talhaoId) => mudar({ talhaoId })}
              />
              <Data
                rotulo="Data inicial"
                valor={f.de}
                erro={erroInicial}
                aoMudar={(de) => mudar({ de })}
              />
              <Data
                rotulo="Data final"
                valor={f.ate}
                erro={erroFinal}
                aoMudar={(ate) => mudar({ ate })}
              />
            </FieldGroup>
            {!datasInvalidas && (
              <p role="status" className="text-sm font-medium text-muted-foreground">
                {periodo(f.de, f.ate)}
              </p>
            )}
            <div className="flex flex-col gap-3 @min-[40rem]/app:flex-row">
              <Button
                size="lg"
                disabled={datasInvalidas}
                onClick={() => void entregar("baixar")}
              >
                <HugeiconsIcon
                  icon={Download04Icon}
                  strokeWidth={2}
                  data-icon="inline-start"
                  aria-hidden="true"
                />
                Baixar PDF
              </Button>
              {PODE_COMPARTILHAR && (
                <Button
                  size="lg"
                  variant="outline"
                  disabled={datasInvalidas}
                  onClick={() => void entregar("compartilhar")}
                >
                  <HugeiconsIcon
                    icon={Share08Icon}
                    strokeWidth={2}
                    data-icon="inline-start"
                    aria-hidden="true"
                  />
                  Compartilhar PDF
                </Button>
              )}
            </div>
            {pdfSalvo && (
              <p role="status" className="text-muted-foreground -mt-4 text-sm">
                PDF salvo na pasta escolhida.
              </p>
            )}
          </CardContent>
        </Card>
        {!datasInvalidas && (
          <section
            className="flex min-w-0 flex-col gap-4"
            aria-label={r.titulo}
          >
            {r.blocos.map((b) => (
              <Card
                key={`${tipo}-${b.titulo}`}
                className={
                  b.tipo === "tabela" && b.linhas.length ? "pb-0" : undefined
                }
              >
                <CardHeader>
                  <CardTitle>{b.titulo}</CardTitle>
                </CardHeader>
                {b.tipo === "resumo" ? (
                  <CardContent>
                    <Resumo itens={b.itens} />
                  </CardContent>
                ) : (
                  <Tabela bloco={b} />
                )}
              </Card>
            ))}
            {r.notas.map((nota) => (
              <p key={nota} className="px-1 text-muted-foreground">
                {nota}
              </p>
            ))}
          </section>
        )}
      </div>
    </Pagina>
  )
}
