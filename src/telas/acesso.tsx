import { useEffect, useRef, useState } from "react"
import type { FormEvent, ReactNode } from "react"
import { Marca } from "@/components/marca"
import { Paisagem } from "@/components/paisagem"
import { Alert, AlertTitle } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import { Field, FieldError, FieldGroup, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { Spinner } from "@/components/ui/spinner"
import { salvar, useArmazem } from "@/dados/armazem"
import { perfilLocal } from "@/dados/android"
import { lerSimulacao } from "@/lib/simulacao"
import { abrirPerfilLocal, acessarPorEmail, entrarComGoogle, sair, useConta, VERSAO_DOS_TERMOS } from "@/dados/conta"
import type { AcaoEmail } from "@/dados/conta"
import { comEmail, comGoogle } from "@/dados/supabase"
import type { Perfil } from "@/dominio/tipos"
import { ANDROID } from "@/lib/android"
import { useTelaLivre } from "@/lib/versao"
import { enderecoDe, INICIO_APP, Link, navegar, useEndereco } from "@/lib/rotas"
import { cn } from "cn"
import { Apresentacao } from "./apresentacao"
import { Privacidade } from "./conta"
import { Informacoes, Oferta, Suporte } from "./oferta"
import { PRECO, SUPORTE } from "@/lib/distribuicao"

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

function AvisoDaSimulacao() {
  if (ANDROID || !lerSimulacao()) return null
  return <p className="text-sm text-muted-foreground">Simulação guardada nesta aba. Depois de entrar, escolha “Usar simulação” no painel da primeira fazenda.</p>
}

export function InicioSemConta() {
  const rota = useEndereco().split("?")[0]
  const { usuario, situacao } = useConta()
  const comConta = situacao === "dentro" && !!usuario && !perfilLocal(usuario.id)
  const { aberto, dados: { fazendas } } = useArmazem()
  const porEmail = comEmail && (rota === "/criar-conta" || rota === "/entrar")
  const pediuPainel = !ANDROID && rota !== "/" && !porEmail
  useTelaLivre(!porEmail)
  function abrir(exemplo: boolean) {
    if (!ANDROID) return location.assign(enderecoDe("/painel?demo=1"))
    navegar("/", true)
    abrirPerfilLocal(exemplo)
  }
  function continuarSimulacao() {
    if (comConta) navegar("/comecar?simulacao=1")
    else navegar(comEmail ? "/criar-conta" : INICIO_APP)
  }
  const titulo = comGoogle ? "Entre na sua conta" : "Por onde quer começar?"
  useEffect(() => {
    if (!porEmail && !pediuPainel) document.title = ANDROID ? `${titulo} - MilhoGestor` : "MilhoGestor - Caderno de campo para milho"
  }, [titulo, porEmail, pediuPainel])

  if (porEmail) return <AcessoEmail criar={rota === "/criar-conta"} />

  const criar = comEmail && <Button size="lg" onClick={() => navegar("/criar-conta")}>Criar conta</Button>
  const entrar = comEmail && (
    <Link para="/entrar" className="entrar-email inline-flex min-h-12 items-center justify-center font-semibold text-primary underline underline-offset-4">
      Entrar com e-mail
    </Link>
  )
  const exemplo = <Button size="lg" variant={comGoogle ? "secondary" : "default"} onClick={() => abrir(true)}>Explorar fazenda de exemplo</Button>
  const registros = <Button size="lg" variant={comGoogle ? "secondary" : "outline"} onClick={() => abrir(false)}>Meus registros</Button>
  const acesso = (
    <>
      <BotaoGoogle />
      {criar}
      {entrar}
    </>
  )
  if (pediuPainel) return (
    <Moldura titulo="Entre para abrir seu painel" texto={comGoogle
      ? "Acesse sua conta ou crie uma para registrar sua lavoura."
      : "O acesso à conta está indisponível nesta versão. Você pode consultar a fazenda de exemplo."}>
      <div className="grid gap-3">
        <AvisoDaSimulacao />
        {acesso}
        {exemplo}
        <Link para="/" className="inline-flex min-h-11 items-center justify-center font-semibold text-primary underline underline-offset-4">
          Voltar à página inicial
        </Link>
      </div>
    </Moldura>
  )
  if (!ANDROID) return (
    <Apresentacao
      comConta={comConta}
      comecar={comGoogle && (!comConta || (aberto && !fazendas.length)) ? continuarSimulacao : undefined}
      oferta={PRECO > 0 && <Oferta comConta={comConta} />}
      suporte={SUPORTE && <Suporte />}
      linksLegais={<>
        <Link para="/termos">Termos de uso</Link>
        {comGoogle && <Link para="/excluir-conta">Excluir conta</Link>}
      </>}
    >
      <div className="opcoes-entrada">
        {comConta ? <Button size="lg" onClick={() => navegar(INICIO_APP)}>Voltar ao painel</Button> : acesso}
        {exemplo}
        <Button size="lg" variant="outline" onClick={() => window.alert("O app Android está em fase de testes. O download será liberado após a confirmação da compra. As vendas ainda estão fechadas.")}>
          Android em testes
        </Button>
      </div>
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
          {comEmail
            ? "Use o Google ou crie uma conta com e-mail e senha para acessar sua lavoura em outro celular."
            : comGoogle
            ? "Seus registros ficam salvos na conta e abrem em outro celular. Na primeira vez, a conta é criada na hora."
            : "Explore uma safra de milho pronta ou registre sua lavoura em um perfil separado."}
        </p>
        {acesso}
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

const titulos = {
  signup: "Criar conta", password: "Entrar com e-mail", recover: "Recuperar senha", resend: "Reenviar confirmação",
}

function AcessoEmail({ criar = false, conta }: { criar?: boolean; conta?: string }) {
  const [modo, setModo] = useState<"password" | "resend" | "recover">("password")
  const acao = criar ? "signup" : modo
  const [email, setEmail] = useState(conta ?? "")
  const [aceito, setAceito] = useState(false)
  const [faltaAceite, setFaltaAceite] = useState(false)
  const [mostrar, setMostrar] = useState(false)
  const [ocupado, setOcupado] = useState(false)
  const [erro, setErro] = useState("")
  const [aviso, setAviso] = useState("")
  const entrar = acao === "password"
  const recuperar = acao === "recover"

  function trocar(proxima: AcaoEmail, mensagem = "") {
    setAceito(false)
    setFaltaAceite(false)
    setModo(proxima === "signup" ? "password" : proxima)
    setErro("")
    setAviso(mensagem)
    setMostrar(false)
    if (!conta) navegar(proxima === "signup" ? "/criar-conta" : "/entrar", true)
  }

  async function enviar(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    if (ocupado) return
    const form = e.currentTarget
    const senha = String(new FormData(form).get("password") ?? "")
    setErro("")
    setAviso("")
    if (criar && ([...senha].length < 12 || [...senha].length > 128)) {
      setErro("Escolha uma senha de 12 a 128 caracteres.")
      form.querySelector<HTMLInputElement>("#senha")?.focus()
      return
    }
    if (criar && !aceito) {
      setFaltaAceite(true)
      form.querySelector<HTMLElement>("#aceito")?.focus()
      return
    }
    setOcupado(true)
    try {
      const resultado = await acessarPorEmail(acao, email, senha, criar && aceito ? VERSAO_DOS_TERMOS : undefined)
      if (resultado === "pendente") {
        setAviso("Confirme seu e-mail pelo link recebido e entre novamente. Confira também a pasta de spam.")
      } else if (!entrar) {
        trocar("password", recuperar
          ? "Se houver uma conta com senha, você receberá um link para escolher uma nova senha."
          : "Confira sua caixa de entrada e o spam. Abra o link de confirmação e volte para entrar. Se já tem conta, use sua forma de entrada habitual ou toque em “Esqueci minha senha”.")
      }
    } catch (falha) {
      setErro((falha as Error).message)
    } finally {
      setOcupado(false)
    }
  }

  return (
    <Moldura titulo={conta && entrar ? "Entrar de novo" : titulos[acao]} texto={
      criar ? "Use um e-mail que você possa acessar. Vamos enviar um link de confirmação."
        : recuperar ? "Informe seu e-mail para receber um link de recuperação."
          : acao === "resend" ? "Informe o e-mail e a senha do cadastro para pedir outro link." : undefined
    }>
      <form method="post" onSubmit={(e) => void enviar(e)} className="grid min-w-0 gap-4" aria-busy={ocupado}>
        {!conta && <AvisoDaSimulacao />}
        {aviso && <p role="status" className="rounded-xl bg-secondary p-3 text-secondary-foreground">{aviso}</p>}
        <Field>
          <FieldLabel htmlFor="email">E-mail</FieldLabel>
          <Input id="email" name="email" type="email" autoComplete="username" autoCapitalize="none" spellCheck={false}
            value={email} required maxLength={254} readOnly={!!conta || ocupado}
            onChange={(e) => { setEmail(e.target.value); setAceito(false); setFaltaAceite(false); setErro(""); setAviso("") }} />
        </Field>
        {!recuperar && (
          <Field>
            <div className="flex flex-wrap items-center justify-between gap-x-2">
              <FieldLabel htmlFor="senha">Senha</FieldLabel>
              <button type="button" aria-controls="senha" className="min-h-11 font-semibold text-primary underline underline-offset-4"
                onClick={() => setMostrar(!mostrar)}>{mostrar ? "Ocultar senha" : "Mostrar senha"}</button>
            </div>
            <Input key={acao} id="senha" name="password" type={mostrar ? "text" : "password"} required readOnly={ocupado}
              autoComplete={criar ? "new-password" : "current-password"} autoCapitalize="none" spellCheck={false}
              aria-describedby={criar ? "ajuda-senha" : undefined} onChange={() => setErro("")} />
            {criar && <p id="ajuda-senha" className="text-sm text-muted-foreground">Use de 12 a 128 caracteres. Pode ser uma frase.</p>}
          </Field>
        )}
        {criar && (
          <Aceite aceito={aceito} mudar={(valor) => { setAceito(valor); setFaltaAceite(false) }}
            erro={faltaAceite ? "Para criar a conta, confirme que aceita os termos e leu a política de privacidade." : undefined} />
        )}
        <Falha texto={erro} />
        <Button type="submit" size="lg" disabled={ocupado}>
          {ocupado && <Spinner data-icon="inline-start" />}
          {entrar ? "Entrar" : recuperar ? "Enviar link de recuperação" : titulos[acao]}
        </Button>
        <div className="flex flex-wrap justify-between gap-x-4 [&_button]:underline [&_button]:underline-offset-4">
          {entrar && <Button type="button" variant="link" className="px-0" disabled={ocupado} onClick={() => trocar("recover")}>Esqueci minha senha</Button>}
          {!conta && entrar && <Button type="button" variant="link" className="px-0" disabled={ocupado} onClick={() => trocar("resend")}>Reenviar confirmação</Button>}
          {!conta && entrar && <Button type="button" variant="link" className="px-0" disabled={ocupado} onClick={() => trocar("signup")}>Criar conta</Button>}
          {!entrar && <Button type="button" variant="link" className="px-0" disabled={ocupado} onClick={() => trocar("password")}>Entrar com e-mail</Button>}
        </div>
        <Button type="button" variant="outline" onClick={() => navegar(conta ? INICIO_APP : "/", true)} disabled={ocupado}>
          {conta ? "Voltar para o app" : "Voltar ao início"}
        </Button>
      </form>
    </Moldura>
  )
}

/** Aparece quando o acesso vence. */
export function Entrar() {
  const { usuario } = useConta()
  if (usuario?.porEmail && comEmail) return <AcessoEmail conta={usuario.email} />
  return (
    <Moldura titulo="Entrar de novo" texto={`Escolha ${usuario?.email ?? "sua conta"} para enviar os registros guardados neste aparelho.`}>
      <BotaoGoogle />
      <Link para={INICIO_APP} className="mt-3 inline-flex min-h-11 items-center font-semibold text-primary underline underline-offset-4">
        Voltar para o app
      </Link>
    </Moldura>
  )
}

function Aceite({ aceito, mudar, erro }: { aceito: boolean; mudar: (aceito: boolean) => void; erro?: string }) {
  const [documento, mostrar] = useState<"termos" | "privacidade" | "excluir-conta" | null>(null)
  const dialogo = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    if (!documento) return
    const janela = dialogo.current!
    janela.showModal()
    janela.scrollTop = 0
    const voltar = () => mostrar(null)
    window.addEventListener("popstate", voltar)
    return () => {
      window.removeEventListener("popstate", voltar)
      janela.close()
    }
  }, [documento])
  function abrir(tipo: "termos" | "privacidade") {
    if (!ANDROID) return undefined
    return (e: React.MouseEvent<HTMLAnchorElement>) => {
      e.preventDefault()
      history.pushState({ ...history.state, documento: tipo }, "", "#" + tipo)
      mostrar(tipo)
    }
  }
  return (
    <Field data-invalid={erro ? true : undefined}>
      <div className="flex items-start gap-3">
        <Checkbox id="aceito" className="mt-2.5" checked={aceito} onCheckedChange={mudar}
          aria-invalid={erro ? true : undefined} aria-describedby={erro ? "erro-aceite" : undefined} />
        <label htmlFor="aceito" className="text-sm leading-relaxed">
          Aceito os{" "}
          <a href={enderecoDe("/termos")} onClick={abrir("termos")} target={ANDROID ? undefined : "_blank"} rel="noopener noreferrer"
            className="inline-flex min-h-11 items-center font-semibold text-primary underline underline-offset-4">Termos de uso</a>
          <br />e li a{" "}
          <a href={enderecoDe("/privacidade")} onClick={abrir("privacidade")} target={ANDROID ? undefined : "_blank"} rel="noopener noreferrer"
            className="inline-flex min-h-11 items-center font-semibold text-primary underline underline-offset-4">Política de privacidade</a>.
        </label>
      </div>
      {erro && <FieldError id="erro-aceite">{erro}</FieldError>}
      {ANDROID && documento && (
        <dialog ref={dialogo} aria-label={documento === "privacidade" ? "Política de privacidade" : documento === "termos" ? "Termos de uso" : "Excluir conta"}
          onClickCapture={(e) => {
            const link = (e.target as Element).closest("a")
            if (!link || !link.href.startsWith(location.origin + "/")) return
            e.preventDefault()
            e.stopPropagation()
            const pagina = link.pathname.slice(1)
            if (pagina === "privacidade" || pagina === "termos" || pagina === "excluir-conta") mostrar(pagina)
            else history.back()
          }}
          onCancel={(e) => { e.preventDefault(); history.back() }}
          className="fixed inset-0 m-auto max-h-[90dvh] w-full max-w-[95vw] overflow-y-auto rounded-2xl bg-card text-foreground backdrop:bg-black/60">
          <div className="sticky top-0 z-10 border-b bg-card px-4">
            <Button type="button" variant="link" className="min-h-12" onClick={() => history.back()}>Voltar ao cadastro</Button>
          </div>
          {documento === "privacidade" ? <Privacidade /> : <Informacoes excluir={documento === "excluir-conta"} />}
        </dialog>
      )}
    </Field>
  )
}

/** Primeiro acesso sem um aceite válido, inclusive pelo Google. */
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
          <Aceite aceito={aceito} mudar={(valor) => { setAceito(valor); setRecusado(false) }} erro={recusado ? "Para usar a conta, é preciso aceitar." : undefined} />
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
