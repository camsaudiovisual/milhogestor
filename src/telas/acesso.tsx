import { useEffect, useState } from "react"
import type { FormEvent, ReactNode } from "react"
import { Marca } from "@/components/marca"
import { Paisagem } from "@/components/paisagem"
import { Alert, AlertTitle } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import { Field, FieldError, FieldGroup } from "@/components/ui/field"
import { Spinner } from "@/components/ui/spinner"
import { salvar } from "@/dados/armazem"
import { abrirPerfilLocal, entrarComGoogle, sair, useConta, VERSAO_DOS_TERMOS } from "@/dados/conta"
import { comGoogle } from "@/dados/supabase"
import type { Perfil } from "@/dominio/tipos"
import { ANDROID } from "@/lib/android"
import { useTelaLivre } from "@/lib/versao"
import { enderecoDe, Link, navegar } from "@/lib/rotas"
import { cn } from "cn"
import { Apresentacao } from "./apresentacao"

function Moldura({ titulo, texto, foto = "colheitadeira", children }: { titulo: string; texto?: string; foto?: "colheitadeira" | "fazenda"; children: ReactNode }) {
  useEffect(() => {
    document.title = `${titulo} - MilhoGestor`
  }, [titulo])
  return (
    <main className="acesso bg-card">
      <div className="entrada min-h-svh @5xl/app:grid @5xl/app:grid-cols-[1.1fr_1fr] @5xl/app:gap-6 @5xl/app:p-5">
        <div className={cn(
          "relative isolate flex flex-col justify-end overflow-hidden bg-lateral px-6 pt-[calc(2.5rem+env(safe-area-inset-top))] pb-12 text-white @5xl/app:rounded-[2rem] @5xl/app:p-12",
          foto === "fazenda" ? "min-h-[clamp(10rem,21svh,14rem)]" : "min-h-[clamp(12rem,29svh,19rem)]"
        )}>
          <img src={enderecoDe(`/fotos/${foto}.webp`)} alt="" className="absolute inset-0 -z-10 size-full object-cover object-[50%_35%] @5xl/app:object-center" />
          <div className="absolute inset-0 -z-10 bg-linear-to-t from-mata from-10% via-mata/75 via-43% to-transparent @5xl/app:via-mata/45 @5xl/app:via-40%" />
          <Marca fundo="escuro" className="-ml-1 text-[clamp(min(1.6rem,10vw),8vw,2.4rem)] @5xl/app:text-5xl" />
          <p className="mt-1 font-medium text-white @5xl/app:mt-3 @5xl/app:text-xl">Planeje • Controle • Produza Mais.</p>
        </div>
        <div className="relative mx-auto -mt-6 flex w-full max-w-md flex-col justify-center rounded-t-[1.75rem] bg-card px-6 py-7 @5xl/app:mt-0">
          <h1 className="text-[1.75rem] leading-tight font-bold tracking-tight text-titulo @5xl/app:text-[2.25rem]">{titulo}</h1>
          {texto && <p className="mt-1.5 wrap-anywhere text-muted-foreground">{texto}</p>}
          <div className="mt-6">{children}</div>
        </div>
      </div>
    </main>
  )
}

/** Entra ou cria a conta. O mesmo botão serve para os dois. */
function BotaoGoogle() {
  const { falha } = useConta()
  const [erro, setErro] = useState("")
  const [abrindo, setAbrindo] = useState(false)
  async function abrir() {
    setErro("")
    setAbrindo(true)
    try {
      await entrarComGoogle()
    } catch (e) {
      setErro((e as Error).message)
    }
    setAbrindo(false)
  }
  if (!comGoogle) return null
  return (
    <div className="flex flex-col gap-3">
      <Falha texto={erro || falha} />
      <Button type="button" size="lg" variant="outline" className="w-full" disabled={abrindo} onClick={() => void abrir()}>
        {abrindo ? <Spinner data-icon="inline-start" /> : (
          <svg viewBox="0 0 48 48" data-icon="inline-start" aria-hidden="true">
            <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z" />
            <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z" />
            <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z" />
            <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z" />
          </svg>
        )}
        Continuar com o Google
      </Button>
    </div>
  )
}

const Ou = () => comGoogle && (
  <p className="my-4 flex items-center gap-3 text-muted-foreground before:h-px before:flex-1 before:bg-border after:h-px after:flex-1 after:bg-border">ou</p>
)

export function InicioSemConta() {
  useTelaLivre(true)
  function abrir(exemplo: boolean, rota = "/") {
    navegar(rota, true)
    abrirPerfilLocal(exemplo)
  }
  const titulo = comGoogle ? "Entre na sua conta" : "Por onde quer começar?"
  useEffect(() => {
    document.title = ANDROID ? `${titulo} - MilhoGestor` : "MilhoGestor - Caderno de campo para milho"
  }, [titulo])

  const exemplo = <Button size="lg" variant={comGoogle ? "secondary" : "default"} onClick={() => abrir(true)}>Explorar fazenda de exemplo</Button>
  const registros = <Button size="lg" variant={comGoogle ? "secondary" : "outline"} onClick={() => abrir(false)}>Meus registros</Button>
  if (!ANDROID) return (
    <Apresentacao google={comGoogle} comecar={(valores) => abrir(false, `/comecar?${new URLSearchParams(valores)}`)}>
      <div className="opcoes-entrada">
        <BotaoGoogle />
        {exemplo}
        {!comGoogle && registros}
      </div>
      {comGoogle && (
        <div className="perfil-local">
          <span>Salve só neste navegador em</span>
          {registros}
        </div>
      )}
      {!comGoogle && <p className="mt-3 text-sm">Os registros ficam só neste navegador.</p>}
    </Apresentacao>
  )
  return (
    <main className="acesso boas-vindas">
      <div className="ceu flex flex-col items-center overflow-hidden pt-[calc(1.5rem+env(safe-area-inset-top))]">
        <Marca className="text-[min(9vw,2rem)]" />
        <p className="mt-2 px-5 text-center text-lg font-semibold text-titulo">Sua safra de milho, talhão por talhão.</p>
        <Paisagem />
      </div>
      <div className="mx-auto grid max-w-md gap-3 px-5 py-6">
        <h1 className="text-2xl leading-tight font-bold text-titulo">{titulo}</h1>
        <p className="mb-1 text-muted-foreground">
          {comGoogle
            ? "Seus registros ficam salvos na conta e abrem em outro celular. Na primeira vez, a conta é criada na hora."
            : "Explore uma safra de milho pronta ou registre sua lavoura em um perfil separado."}
        </p>
        <BotaoGoogle />
        <Ou />
        {exemplo}
        {registros}
        <p className="mt-2 text-muted-foreground">
          {comGoogle
            ? "Sem conta, os registros ficam só neste aparelho, e você pode levar para a conta depois."
            : "Os dados ficam só neste aparelho."}{" "}
          Para mudar de perfil, toque em <strong>Mais</strong> e depois em <strong>Trocar de perfil</strong>{comGoogle && <> ou <strong>Sair da conta</strong></>}.
        </p>
        <Link para="/privacidade" className="flex min-h-12 items-center font-semibold text-primary underline underline-offset-4">Política de privacidade</Link>
      </div>
    </main>
  )
}

const Falha = ({ texto }: { texto: string }) =>
  texto ? (
    <Alert variant="destructive">
      <AlertTitle>{texto}</AlertTitle>
    </Alert>
  ) : null

/** Aparece quando o acesso vence. */
export function Entrar() {
  const { usuario } = useConta()
  return (
    <Moldura titulo="Entrar de novo" texto={`Escolha ${usuario?.email ?? "sua conta"} para enviar os registros guardados neste aparelho.`}>
      <BotaoGoogle />
      <Link para="/" className="mt-3 inline-flex min-h-11 items-center font-semibold text-primary underline underline-offset-4">
        Voltar para o app
      </Link>
    </Moldura>
  )
}

function Aceite({ aceito, mudar, erro }: { aceito: boolean; mudar: (aceito: boolean) => void; erro?: string }) {
  return (
    <Field data-invalid={erro ? true : undefined}>
      <div className="flex items-start gap-3">
        <Checkbox id="aceito" className="mt-0.5" checked={aceito} onCheckedChange={mudar} aria-invalid={erro ? true : undefined} />
        <label htmlFor="aceito" className="leading-snug">
          Li e aceito como meus dados são usados.{" "}
          {/* No Android não existe outra aba: a política abre no app e volta para cá. */}
          <a href={enderecoDe("/privacidade")} target={ANDROID ? undefined : "_blank"} className="font-semibold text-primary underline underline-offset-4">
            Ler a política de privacidade
          </a>
        </label>
      </div>
      {erro && <FieldError>{erro}</FieldError>}
    </Field>
  )
}

/** Primeira entrada com o Google. */
export function AceitarTermos({ perfil }: { perfil: Perfil }) {
  const { usuario } = useConta()
  const [aceito, setAceito] = useState(false)
  const [recusado, setRecusado] = useState(false)
  const [enviando, setEnviando] = useState(false)
  const [erro, setErro] = useState("")
  async function enviar(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    setRecusado(!aceito)
    if (!aceito) return e.currentTarget.querySelector<HTMLElement>("#aceito")?.focus()
    setErro("")
    setEnviando(true)
    try {
      await salvar("perfis", { ...perfil, termos_versao: VERSAO_DOS_TERMOS, termos_aceitos_em: new Date().toISOString() })
    } catch (falha) {
      setErro((falha as Error).message)
    }
    setEnviando(false)
  }
  return (
    <Moldura titulo="Falta só o seu aceite" texto={`Você entrou como ${usuario?.email}.`} foto="fazenda">
      <form noValidate onSubmit={(e) => void enviar(e)}>
        <FieldGroup>
          <Falha texto={erro} />
          <Aceite aceito={aceito} mudar={setAceito} erro={recusado ? "Para usar a conta, é preciso aceitar." : undefined} />
          <Button type="submit" size="lg" className="w-full" disabled={enviando}>
            {enviando && <Spinner data-icon="inline-start" />}
            Continuar
          </Button>
          <Button type="button" size="lg" variant="outline" onClick={() => void sair()}>
            Sair da conta
          </Button>
        </FieldGroup>
      </form>
    </Moldura>
  )
}
