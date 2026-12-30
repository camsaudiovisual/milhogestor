import { Fragment, useEffect, useRef, useState } from "react"
import type { FormEvent, ReactNode } from "react"
import { HugeiconsIcon } from "@hugeicons/react"
import { Delete02Icon } from "@hugeicons/core-free-icons"
import { cn } from "cn"
import { CampoFotos } from "@/components/campo-fotos"
import type { FotoNova } from "@/components/campo-fotos"
import { Detalhes } from "@/components/detalhes"
import { Pagina } from "@/components/pagina"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { Checkbox } from "@/components/ui/checkbox"
import { Field, FieldDescription, FieldError, FieldGroup, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { NativeSelect, NativeSelectOptGroup, NativeSelectOption } from "@/components/ui/native-select"
import { Spinner } from "@/components/ui/spinner"
import { BotaoDeVoz } from "./botao-voz"
import { Textarea } from "@/components/ui/textarea"
import { toast } from "@/components/ui/toast"
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group"
import { lerEstado } from "@/dados/armazem"
import { useConta } from "@/dados/conta"
import { ConflitoDeRegistro } from "@/dados/local"
import { lerNumero, paraCampo } from "@/dominio/formato"
import { avisoDoCampo, lerCampos, lerVarios } from "@/dominio/formulario"
import type { Campo, Lido, Opcao, Valores } from "@/dominio/formulario"
import { navegar, voltar } from "@/lib/rotas"

function Opcoes({ opcoes }: { opcoes: Opcao[] }) {
  const grupos = [...new Set(opcoes.map((o) => o.grupo))]
  return grupos.map((g) => {
    const itens = opcoes
      .filter((o) => o.grupo === g)
      .map((o) => (
        <NativeSelectOption key={o.valor} value={o.valor}>
          {o.rotulo}
        </NativeSelectOption>
      ))
    return g ? (
      <NativeSelectOptGroup key={g} label={g}>
        {itens}
      </NativeSelectOptGroup>
    ) : (
      <Fragment key="sem-grupo">{itens}</Fragment>
    )
  })
}

/** Um campo com rótulo, ajuda e erro, ligado aos valores do formulário. */
export function CampoDoFormulario({
  campo: c,
  valor,
  erro,
  aoMudar,
  icones,
}: {
  campo: Campo
  valor: string
  erro?: string
  aoMudar: (valor: string) => void
  icones?: Record<string, ReactNode>
}) {
  const [digitando, setDigitando] = useState(false)
  const id = `campo-${c.nome}`
  const aviso = erro || digitando ? undefined : avisoDoCampo(c, valor)
  const grupo = c.tipo === "escolha" && c.nome === "talhao_id" ? c.opcoes?.find((o) => o.valor === valor)?.grupo : undefined
  const descricoes = [erro && `${id}-erro`, c.unidade && `${id}-unidade`, grupo && `${id}-grupo`, aviso && `${id}-aviso`, c.ajuda && `${id}-ajuda`].filter(Boolean).join(" ") || undefined
  const comum = { id, name: c.nome, "aria-invalid": erro ? true : undefined, "aria-describedby": descricoes, "aria-required": c.obrigatorio || undefined }
  const numerico = c.tipo === "numero" || c.tipo === "inteiro"
  const emReais = c.unidade === "R$"

  let controle: ReactNode
  if (c.tipo === "marcar")
    return (
      <Field orientation="horizontal" className="gap-3">
        <Checkbox {...comum} checked={valor === "sim"} onCheckedChange={(v) => aoMudar(v ? "sim" : "")} />
        <FieldLabel htmlFor={id} className="min-h-11 items-center leading-snug font-medium">
          {c.rotulo}
        </FieldLabel>
      </Field>
    )
  if (c.tipo === "escolha")
    controle = (
      <NativeSelect className="w-full" {...comum} value={valor} onChange={(e) => aoMudar(e.target.value)}>
        {(c.vazio || !c.obrigatorio || !valor) && <NativeSelectOption value="">{c.vazio ?? "Escolha"}</NativeSelectOption>}
        <Opcoes opcoes={c.opcoes ?? []} />
      </NativeSelect>
    )
  else if (c.tipo === "botoes")
    controle = (
      <ToggleGroup
        {...comum}
        aria-labelledby={`${id}-rotulo`}
        variant="outline"
        className={cn("w-full items-stretch", icones ? "grid grid-cols-2 @min-[40rem]/app:grid-cols-3" : "flex-wrap")}
        value={valor ? [valor] : []}
        onValueChange={(v) => v[0] && aoMudar(v[0])}
      >
        {c.opcoes!.map((o) => (
          <ToggleGroupItem
            key={o.valor}
            value={o.valor}
            className={cn(
              icones
                ? "h-auto w-full flex-col gap-1.5 rounded-2xl px-2 py-3 leading-tight whitespace-normal aria-pressed:border-primary aria-pressed:bg-secondary aria-pressed:text-primary aria-pressed:ring-2 aria-pressed:ring-primary"
                : "h-auto min-h-12 flex-1 py-1.5 leading-tight whitespace-normal"
            )}
          >
            {icones?.[o.valor]}
            {o.detalhe ? (
              <span>
                {o.rotulo}{" "}
                <span className="block text-sm font-normal text-muted-foreground">{o.detalhe}</span>
              </span>
            ) : (
              o.rotulo
            )}
          </ToggleGroupItem>
        ))}
      </ToggleGroup>
    )
  else if (c.tipo === "varios") {
    const marcados = lerVarios(valor)
    controle = (
      <div role="group" id={id} aria-labelledby={`${id}-rotulo`} aria-describedby={descricoes} className="grid gap-x-4 @min-[40rem]/app:grid-cols-2">
        {c.opcoes!.map((o) => (
          <div key={o.valor} className="flex min-h-12 items-center gap-3">
            <Checkbox id={`${id}-${o.valor}`} checked={marcados.includes(o.valor)} onCheckedChange={(v) => aoMudar((v ? [...marcados, o.valor] : marcados.filter((m) => m !== o.valor)).join(","))} />
            <label htmlFor={`${id}-${o.valor}`} className="flex min-h-12 flex-1 items-center py-1.5 leading-snug">
              {o.rotulo}
            </label>
          </div>
        ))}
      </div>
    )
  } else if (c.tipo === "longo")
    controle = <Textarea {...comum} maxLength={4000} value={valor} onChange={(e) => aoMudar(e.target.value)} />
  else
    controle = (
      <div className="relative">
        <Input
          {...comum}
          type={c.tipo === "data" ? "date" : "text"}
          inputMode={c.tipo === "numero" ? "decimal" : c.tipo === "inteiro" ? "numeric" : undefined}
          maxLength={c.tipo === "data" ? undefined : numerico ? 20 : 200}
          min={c.tipo === "data" ? "2000-01-01" : undefined}
          max={c.tipo === "data" ? "2099-12-31" : undefined}
          list={c.sugestoes?.length ? `${id}-lista` : undefined}
          autoComplete="off"
          enterKeyHint="next"
          className={cn(numerico && "tabular-nums", c.unidade && (emReais ? "pl-12" : "pr-16"))}
          value={emReais && !digitando ? valor.replace(/,\d$/, "$&0") : valor}
          onChange={(e) => aoMudar(e.target.value)}
          onFocus={() => setDigitando(true)}
          onBlur={() => {
            setDigitando(false)
            // Reescreve no formato brasileiro, para a pessoa ver como o número foi entendido. Nunca arredonda.
            const n = numerico ? lerNumero(valor) : null
            if (n != null && valor !== paraCampo(n) && lerNumero(paraCampo(n)) === n) aoMudar(paraCampo(n))
          }}
        />
        {c.unidade && <span id={`${id}-unidade`} className={cn("pointer-events-none absolute inset-y-0 flex items-center text-muted-foreground", emReais ? "left-4" : "right-4")}>{c.unidade}</span>}
        {c.sugestoes && c.sugestoes.length > 0 && (
          <datalist id={`${id}-lista`}>
            {c.sugestoes.map((s) => (
              <option key={s} value={s} />
            ))}
          </datalist>
        )}
      </div>
    )

  return (
    <Field data-invalid={erro ? true : undefined} className={cn(!c.meia && "@min-[40rem]/app:col-span-2")}>
      <FieldLabel id={`${id}-rotulo`} htmlFor={c.tipo === "botoes" || c.tipo === "varios" ? undefined : id}>
        {c.rotulo}
        {!c.obrigatorio && <span className="font-normal text-muted-foreground">(opcional)</span>}
      </FieldLabel>
      {controle}
      {c.tipo === "longo" && c.nome === "observacoes" && <BotaoDeVoz campo={id} aoMudar={aoMudar} />}
      {grupo && <FieldDescription id={`${id}-grupo`}>Fazenda {grupo}</FieldDescription>}
      {c.prontos?.filter((o) => o.valor !== valor).map((o) => (
        <Button key={o.rotulo} type="button" variant="secondary" className="h-auto min-h-11 w-full whitespace-normal" onClick={() => aoMudar(o.valor)}>
          {o.rotulo}
        </Button>
      ))}
      {erro && <FieldError id={`${id}-erro`}>{erro}</FieldError>}
      {aviso && (
        <p id={`${id}-aviso`} role="status" className="rounded-lg bg-milho-claro px-3 py-2 leading-snug font-medium">
          {aviso}
        </p>
      )}
      {c.ajuda && <FieldDescription id={`${id}-ajuda`}>{c.ajuda}</FieldDescription>}
    </Field>
  )
}

const UM_DIA = 86_400_000

/** O que foi digitado e ainda não foi salvo, para não se perder se o Android fechar o app. */
function lerRascunho(chave: string): Valores | null {
  try {
    const { quando, valores } = JSON.parse(localStorage.getItem(chave) ?? "null") ?? {}
    return Date.now() - quando < UM_DIA ? valores : null
  } catch {
    return null
  }
}

export type PropsDoFormulario = {
  titulo: string
  escopoRascunho?: string
  voltarPara: string
  inicial: Valores
  campos: (v: Valores) => Campo[]
  /** Outros campos que mudam junto, como a unidade ao trocar o insumo. */
  aoMudar?: (v: Valores, nome: string, antes: Valores) => Valores | undefined
  /** Regras que dependem de mais de um campo. */
  conferir?: (lido: Lido) => Record<string, string | undefined>
  confirmarAntesDeSalvar?: (lido: Lido) => { titulo: string; texto: string; acao: string } | undefined
  /** Contas mostradas acima do botão de salvar. */
  contas?: (lido: Lido) => [rotulo: string, valor: string][]
  gravar: (lido: Lido, fotos: { novas: FotoNova[]; removidas: string[] }, soNaTela: string[]) => Promise<void>
  avisoDeSalvo: string
  fotos?: string[]
  icones?: Record<string, Record<string, ReactNode>>
  /** Mostrado antes dos campos, conforme o que já foi preenchido. */
  topo?: (v: Valores) => ReactNode
  apagar?: { nome: string; impedimento: string | null; confirmar: () => Promise<void>; irPara?: string }
  children?: ReactNode
}

const AVISO = "registro"

export function Formulario(p: PropsDoFormulario) {
  const { usuario } = useConta()
  const [chave] = useState(() => `milhogestor-rascunho-${usuario?.id}-${p.escopoRascunho ?? ""}${location.pathname}${location.search}`)
  const [rascunho] = useState(() => lerRascunho(chave))
  const [recuperado, setRecuperado] = useState(rascunho !== null)
  const [valores, setValores] = useState<Valores>(() => ({ ...p.inicial, ...rascunho }))
  const [inicial] = useState(p.inicial)
  const [tentouSalvar, setTentouSalvar] = useState(false)
  const [confirmando, setConfirmando] = useState(false)
  const [aoAbrir] = useState(p.fotos ?? [])
  const [guardadas, setGuardadas] = useState(aoAbrir)
  const [novas, setNovas] = useState<FotoNova[]>([])
  const [preparandoFotos, setPreparandoFotos] = useState(false)
  const [salvando, setSalvando] = useState(false)
  const [apagando, setApagando] = useState(false)
  const form = useRef<HTMLFormElement>(null)

  useEffect(() => {
    if (salvando) return
    const mudou = Object.entries(valores).filter(([k, v]) => v !== (inicial[k] ?? ""))
    if (mudou.length) localStorage.setItem(chave, JSON.stringify({ quando: Date.now(), valores: Object.fromEntries(mudou) }))
    else localStorage.removeItem(chave)
  }, [valores, inicial, chave, salvando])

  const todos = p.campos(valores)
  const campos = todos.filter((c) => !c.oculto)
  const { lido, erros: porCampo } = lerCampos(todos, valores)

  function validar() {
    const erros = { ...porCampo }
    for (const [nome, erro] of Object.entries(p.conferir?.(lido) ?? {})) if (erro && !erros[nome]) erros[nome] = erro
    return erros
  }

  // Uma alteração também pode corrigir (ou invalidar) outros campos do formulário.
  const erros = tentouSalvar ? validar() : {}
  const confirmacao = confirmando ? p.confirmarAntesDeSalvar?.(lido) : undefined

  function mudar(nome: string, valor: string) {
    setValores((antes) => {
      const depois = { ...antes, [nome]: valor }
      return { ...depois, ...p.aoMudar?.(depois, nome, antes) }
    })
  }

  function enviar(e: FormEvent) {
    e.preventDefault()
    void salvar(false)
  }

  async function salvar(confirmado: boolean) {
    if (salvando || preparandoFotos) return
    setTentouSalvar(true)
    if (confirmado) setConfirmando(false)
    const atuais = tentouSalvar ? erros : validar()
    const primeiro = campos.find((c) => atuais[c.nome])
    if (primeiro) {
      const alvo = form.current!.querySelector<HTMLElement>(`#campo-${primeiro.nome}`)
      ;(primeiro.tipo === "botoes" ? alvo?.querySelector<HTMLElement>("button") : alvo)?.focus()
      return
    }
    if (!confirmado && p.confirmarAntesDeSalvar?.(lido)) {
      setConfirmando(true)
      return
    }
    setSalvando(true)
    try {
      await p.gravar(lido, { novas, removidas: aoAbrir.filter((c) => !guardadas.includes(c)) }, todos.filter((c) => c.soNaTela).map((c) => c.nome))
      localStorage.removeItem(chave)
      toast.add({
        id: AVISO,
        type: "success",
        title: p.avisoDeSalvo,
        description: lerEstado().local || navigator.onLine ? undefined : "Ficou guardado no aparelho e vai ser enviado quando a internet voltar.",
      })
      voltar(p.voltarPara)
    } catch (erro) {
      console.error(erro)
      toast.add({ type: "error", title: "Não deu para salvar", description: erro instanceof ConflitoDeRegistro ? erro.message : "Confira o espaço livre do aparelho e tente de novo." })
      setSalvando(false)
    }
  }

  async function confirmarExclusao() {
    try {
      await p.apagar!.confirmar()
      localStorage.removeItem(chave)
      toast.add({ id: AVISO, type: "success", title: "Registro apagado" })
      if (p.apagar!.irPara) navegar(p.apagar!.irPara, true)
      else voltar(p.voltarPara)
    } catch (erro) {
      console.error(erro)
      toast.add({ type: "error", title: "Não deu para apagar", description: "Tente de novo." })
      setApagando(false)
    }
  }

  const contas = p.contas?.(lido) ?? []

  return (
    <Pagina titulo={p.titulo} voltarPara={p.voltarPara} estreita>
      <form ref={form} noValidate onFocusCapture={() => toast.close(AVISO)} onSubmit={enviar}>
        {recuperado && (
          <Alert className="mb-4">
            <AlertTitle>Recuperamos o que você tinha começado</AlertTitle>
            <AlertDescription>
              {p.apagar && <p>O registro só muda quando você salva.</p>}
              <Button
                type="button"
                variant="link"
                className="min-h-11 px-0 text-left underline"
                onClick={() => {
                  setValores(inicial)
                  setTentouSalvar(false)
                  setRecuperado(false)
                }}
              >
                Descartar rascunho
              </Button>
            </AlertDescription>
          </Alert>
        )}
        {p.topo?.(valores)}
        <Card>
          <CardContent>
            <FieldGroup className="grid items-start gap-5 @min-[40rem]/app:grid-cols-2">
              {campos.map((c) => (
                <Fragment key={c.nome}>
                  {c.secao && <h2 className="mt-2 border-t pt-5 text-lg font-semibold first:mt-0 first:border-0 first:pt-0 @min-[40rem]/app:col-span-2">{c.secao}</h2>}
                  <CampoDoFormulario campo={c} valor={valores[c.nome] ?? ""} erro={erros[c.nome]} icones={p.icones?.[c.nome]} aoMudar={(v) => mudar(c.nome, v)} />
                </Fragment>
              ))}
              {p.fotos && (
                <div className="@min-[40rem]/app:col-span-2">
                  <CampoFotos
                    guardadas={guardadas}
                    novas={novas}
                    abrindo={preparandoFotos || salvando}
                    setAbrindo={setPreparandoFotos}
                    aoMudar={(g, n) => {
                      setGuardadas(g)
                      setNovas(n)
                    }}
                  />
                </div>
              )}
            </FieldGroup>
          </CardContent>
        </Card>
        {contas.length > 0 && (
          <Card size="sm" className="mt-4 bg-secondary" aria-live="polite">
            <CardContent>
              <Detalhes itens={contas} />
            </CardContent>
          </Card>
        )}
        <div className="sticky bottom-0 z-10 -mx-4 mt-4 flex flex-wrap gap-2 border-t bg-background px-4 pt-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))] @5xl/app:static @5xl/app:mx-0 @5xl/app:border-0 @5xl/app:px-0">
          {p.apagar && (
            <Button type="button" variant="outline" aria-label="Cancelar edição" className="px-3 @max-[20rem]/tela:px-2" disabled={salvando || preparandoFotos} onClick={() => {
              localStorage.removeItem(chave)
              voltar(p.voltarPara)
            }}>
              Cancelar
            </Button>
          )}
          <Button type="submit" size="lg" className="grow @max-[20rem]/tela:px-1 @5xl/app:min-w-48 @5xl/app:grow-0" disabled={salvando || preparandoFotos}>
            {(salvando || preparandoFotos) && <Spinner data-icon="inline-start" />}
            {preparandoFotos ? "Preparando fotos" : "Salvar"}
          </Button>
        </div>
      </form>
      {p.confirmarAntesDeSalvar && <AlertDialog open={!!confirmacao} onOpenChange={setConfirmando}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{confirmacao?.titulo}</AlertDialogTitle>
            <AlertDialogDescription>{confirmacao?.texto}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction disabled={salvando} onClick={() => void salvar(true)}>{confirmacao?.acao}</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>}
      {p.children}
      {p.apagar && (
        <>
          <Button type="button" variant="ghost" disabled={preparandoFotos || salvando} className="mt-4 w-full text-destructive hover:bg-destructive/10 @5xl/app:w-auto" onClick={() => {
            setApagando(true)
            toast.close(AVISO)
          }}>
            <HugeiconsIcon icon={Delete02Icon} strokeWidth={2} data-icon="inline-start" aria-hidden="true" />
            Apagar {p.apagar.nome}
          </Button>
          <AlertDialog open={apagando} onOpenChange={setApagando}>
            <AlertDialogContent>
              <AlertDialogHeader>
                <AlertDialogTitle>{p.apagar.impedimento ? "Ainda não dá para apagar" : `Apagar ${p.apagar.nome}?`}</AlertDialogTitle>
                <AlertDialogDescription>
                  {p.apagar.impedimento ?? "Não dá para desfazer."}
                </AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel variant={p.apagar.impedimento ? "default" : "outline"}>{p.apagar.impedimento ? "Entendi" : "Cancelar"}</AlertDialogCancel>
                {!p.apagar.impedimento && (
                  <AlertDialogAction variant="destructive" onClick={() => void confirmarExclusao()}>
                    Apagar
                  </AlertDialogAction>
                )}
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>
        </>
      )}
    </Pagina>
  )
}
