import { useEffect, useState } from "react"
import type { ComponentProps, FormEvent, ReactNode } from "react"
import { HugeiconsIcon } from "@hugeicons/react"
import { ViewIcon, ViewOffIcon } from "@hugeicons/core-free-icons"
import { Marca } from "@/components/marca"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"
import { BotaoLink } from "@/components/botao-link"
import { Checkbox } from "@/components/ui/checkbox"
import { Field, FieldDescription, FieldError, FieldGroup, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { Spinner } from "@/components/ui/spinner"
import { abrirPerfilLocal, cadastrar, entrar, pedirNovaSenha, trocarSenha, useConta } from "@/dados/conta"
import { Link, navegar } from "@/lib/rotas"
import { cn } from "cn"

function Moldura({ titulo, texto, foto = "colheitadeira", children }: { titulo: string; texto?: string; foto?: "colheitadeira" | "fazenda"; children: ReactNode }) {
  useEffect(() => {
    document.title = `${titulo} - MilhoGestor`
  }, [titulo])
  return (
    <main className="acesso min-h-svh bg-card @5xl/app:grid @5xl/app:grid-cols-[1.1fr_1fr] @5xl/app:gap-6 @5xl/app:p-5">
      <div className={cn(
        "relative isolate flex flex-col justify-end overflow-hidden bg-lateral px-6 pt-[calc(2.5rem+env(safe-area-inset-top))] pb-12 text-white @5xl/app:rounded-[2rem] @5xl/app:p-12",
        foto === "fazenda" ? "min-h-[clamp(10rem,21svh,14rem)]" : "min-h-[clamp(12rem,29svh,19rem)]"
      )}>
        <img src={`/fotos/${foto}.webp`} alt="" className="absolute inset-0 -z-10 size-full object-cover object-[50%_35%] @5xl/app:object-center" />
        <div className="absolute inset-0 -z-10 bg-linear-to-t from-mata from-10% via-mata/75 via-43% to-transparent @5xl/app:via-mata/45 @5xl/app:via-40%" />
        <Marca fundo="escuro" className="-ml-1 text-[clamp(min(1.6rem,10vw),8vw,2.4rem)] @5xl/app:text-5xl" />
        <p className="mt-1 font-medium text-white @5xl/app:mt-3 @5xl/app:text-xl">Planeje • Controle • Produza Mais.</p>
      </div>
      <div className="relative mx-auto -mt-6 flex w-full max-w-md flex-col justify-center rounded-t-[1.75rem] bg-card px-6 py-7 @5xl/app:mt-0">
        <h1 className="text-[1.75rem] leading-tight font-bold tracking-tight text-mata @5xl/app:text-[2.25rem]">{titulo}</h1>
        {texto && <p className="mt-1.5 text-muted-foreground">{texto}</p>}
        <div className="mt-6">{children}</div>
      </div>
    </main>
  )
}

export function InicioAndroid() {
  function abrir(exemplo: boolean) {
    navegar("/", true)
    abrirPerfilLocal(exemplo)
  }
  return (
    <Moldura titulo="Por onde quer começar?" texto="Explore uma safra de milho pronta ou registre sua lavoura em um perfil separado.">
      <div className="flex flex-col gap-3">
        <Button size="lg" onClick={() => abrir(true)}>Explorar fazenda de exemplo</Button>
        <Button size="lg" variant="outline" onClick={() => abrir(false)}>Meus registros</Button>
        <p className="mt-3 text-muted-foreground">
          Os dados ficam só neste aparelho. Para mudar de perfil, toque em <strong>Mais</strong> e depois em <strong>Trocar de perfil</strong>.
        </p>
        <Link para="/privacidade" className="flex min-h-12 items-center font-semibold text-primary underline underline-offset-4">Política de privacidade</Link>
      </div>
    </Moldura>
  )
}

function CampoDeTexto({ nome, rotulo, ajuda, erro, acao, ...props }: { nome: string; rotulo: ReactNode; ajuda?: string; erro?: string; acao?: ReactNode } & ComponentProps<typeof Input>) {
  return (
    <Field data-invalid={erro ? true : undefined}>
      <FieldLabel htmlFor={nome}>{rotulo}</FieldLabel>
      <div className="relative">
        <Input id={nome} name={nome} aria-invalid={erro ? true : undefined} aria-describedby={erro || ajuda ? `${nome}-texto` : undefined} {...props} />
        {acao}
      </div>
      {erro ? <FieldError id={`${nome}-texto`}>{erro}</FieldError> : ajuda && <FieldDescription id={`${nome}-texto`}>{ajuda}</FieldDescription>}
    </Field>
  )
}

function CampoDeSenha({ rotulo = "Senha", ...props }: { rotulo?: string; nova?: boolean; erro?: string }) {
  const [visivel, setVisivel] = useState(false)
  const { nova, erro } = props
  return (
    <CampoDeTexto
      nome="senha"
      rotulo={rotulo}
      type={visivel ? "text" : "password"}
      autoComplete={nova ? "new-password" : "current-password"}
      required
      className="pr-14"
      ajuda={nova ? "Pelo menos 8 letras ou números." : undefined}
      erro={erro}
      acao={
        <Button type="button" variant="ghost" size="icon" className="absolute top-1/2 right-0.5 size-11 -translate-y-1/2" aria-label={visivel ? "Esconder senha" : "Mostrar senha"} aria-pressed={visivel} onClick={() => setVisivel(!visivel)}>
          <HugeiconsIcon icon={visivel ? ViewOffIcon : ViewIcon} strokeWidth={2} aria-hidden="true" />
        </Button>
      }
    />
  )
}

/** Envio de formulário de acesso: trava o botão, mostra o erro e devolve os textos digitados. */
function useEnvio(acao: (dados: Record<string, string>) => Promise<void>, conferir?: (dados: Record<string, string>) => Record<string, string | false>) {
  const [enviando, setEnviando] = useState(false)
  const [erro, setErro] = useState("")
  const [erros, setErros] = useState<Record<string, string | false>>({})
  async function enviar(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const form = e.currentTarget
    const dados = Object.fromEntries([...new FormData(form)].map(([k, v]) => [k, String(v)]))
    for (const k of Object.keys(dados)) if (k !== "senha") dados[k] = dados[k].trim()
    const encontrados: Record<string, string | false> = {
      ...("email" in dados && { email: !/^\S+@\S+\.\S+$/.test(dados.email) && "Confira o e-mail, como nome@exemplo.com." }),
      ...conferir?.(dados),
    }
    setErros(encontrados)
    const primeiro = Object.keys(encontrados).find((k) => encontrados[k])
    if (primeiro) return form.querySelector<HTMLElement>(`#${primeiro}`)?.focus()
    setErro("")
    setEnviando(true)
    try {
      await acao(dados)
    } catch (falha) {
      setErro((falha as Error).message)
    }
    setEnviando(false)
  }
  return { enviar, enviando, erro, erros: erros as Record<string, string | undefined> }
}

const Enviar = ({ enviando, children }: { enviando: boolean; children: ReactNode }) => (
  <Button type="submit" size="lg" className="w-full" disabled={enviando}>
    {enviando && <Spinner data-icon="inline-start" />}
    {children}
  </Button>
)

const Falha = ({ texto }: { texto: string }) =>
  texto ? (
    <Alert variant="destructive">
      <AlertTitle>{texto}</AlertTitle>
    </Alert>
  ) : null

const elo = "font-semibold text-primary underline underline-offset-4 inline-flex min-h-11 items-center"
const senhaCurta = (senha: string) => senha.length < 8 && "Use pelo menos 8 letras ou números."

export function Entrar() {
  const { usuario } = useConta()
  const { enviar, enviando, erro, erros } = useEnvio(async ({ email, senha }) => {
    await entrar(email, senha)
    navegar("/", true)
  }, ({ senha }) => ({ senha: !senha && "Digite a senha." }))
  return (
    <Moldura titulo="Entrar">
      <form noValidate onSubmit={(e) => void enviar(e)}>
        <FieldGroup>
          <Falha texto={erro} />
          <CampoDeTexto nome="email" rotulo="E-mail" type="email" autoComplete="username" autoCapitalize="none" defaultValue={usuario?.email} erro={erros.email} />
          <CampoDeSenha erro={erros.senha} />
          <Enviar enviando={enviando}>Entrar</Enviar>
        </FieldGroup>
      </form>
      <Link para="/recuperar-senha" className={`mt-3 ${elo}`}>
        Esqueci minha senha
      </Link>
      <p className="mt-4 border-t pt-4">
        Ainda não tem conta?{" "}
        <Link para="/cadastro" className={elo}>
          Criar conta
        </Link>
      </p>
    </Moldura>
  )
}

export function Cadastro() {
  const [aceito, setAceito] = useState(false)
  const [confirmarEm, setConfirmarEm] = useState("")
  const { enviar, enviando, erro, erros } = useEnvio(
    async (dados) => {
      const precisaConfirmar = await cadastrar(dados as Parameters<typeof cadastrar>[0])
      if (precisaConfirmar) setConfirmarEm(dados.email)
      else navegar("/", true)
    },
    ({ nome, senha }) => ({ nome: !nome && "Digite seu nome.", senha: senhaCurta(senha), aceito: !aceito && "Para criar a conta, é preciso aceitar." })
  )
  if (confirmarEm)
    return (
      <Moldura titulo="Confirme seu e-mail" texto={`Enviamos um link para ${confirmarEm}. Abra o e-mail e toque no link para entrar.`}>
        <p>Não chegou? Olhe a caixa de spam ou espere alguns minutos.</p>
        <div className="mt-6 grid gap-2">
          <BotaoLink size="lg" para="/entrar">
            Voltar para entrar
          </BotaoLink>
          <Button size="lg" variant="outline" onClick={() => setConfirmarEm("")}>
            Corrigir e-mail
          </Button>
        </div>
      </Moldura>
    )
  return (
    <Moldura titulo="Criar conta" foto="fazenda">
      <form noValidate onSubmit={(e) => void enviar(e)}>
        <FieldGroup className="gap-4">
          <Falha texto={erro} />
          <CampoDeTexto nome="nome" rotulo="Seu nome" autoComplete="name" autoCapitalize="words" maxLength={200} erro={erros.nome} />
          <CampoDeTexto nome="telefone" rotulo={<>Celular <span className="font-normal text-muted-foreground">(opcional)</span></>} type="tel" autoComplete="tel" maxLength={30} />
          <CampoDeTexto nome="email" rotulo="E-mail" type="email" autoComplete="username" autoCapitalize="none" erro={erros.email} />
          <CampoDeSenha nova erro={erros.senha} />
          <Field data-invalid={erros.aceito ? true : undefined}>
            <div className="flex items-start gap-3">
              <Checkbox id="aceito" className="mt-0.5" checked={aceito} onCheckedChange={setAceito} aria-invalid={erros.aceito ? true : undefined} />
              <label htmlFor="aceito" className="leading-snug">
                Li e aceito como meus dados são usados.{" "}
                <a href="/privacidade" target="_blank" className="font-semibold text-primary underline underline-offset-4">
                  Ler a política de privacidade
                </a>
              </label>
            </div>
            {erros.aceito && <FieldError>{erros.aceito}</FieldError>}
          </Field>
          <Enviar enviando={enviando}>Criar conta</Enviar>
        </FieldGroup>
      </form>
      <p className="mt-5 border-t pt-3">
        Já tem conta?{" "}
        <Link para="/entrar" className={elo}>
          Entrar
        </Link>
      </p>
    </Moldura>
  )
}

export function RecuperarSenha() {
  const [enviadoPara, setEnviadoPara] = useState("")
  const { enviar, enviando, erro, erros } = useEnvio(async ({ email }) => {
    await pedirNovaSenha(email)
    setEnviadoPara(email)
  })
  const local = import.meta.env.MODE === "teste"
  const instrucao = local
    ? "Digite o e-mail da conta de teste. Nesta demonstração, o link aparece no computador que executa o app."
    : "Digite seu e-mail e mandamos um link para criar uma senha nova."
  const confirmacao = local
    ? "Se o e-mail tiver cadastro, o link para criar uma senha nova aparece no terminal do servidor local. Nenhum e-mail será enviado."
    : `Se ${enviadoPara} tiver cadastro, vai chegar um e-mail com o link para criar uma senha nova.`
  return (
    <Moldura titulo="Recuperar senha" texto={enviadoPara ? confirmacao : instrucao}>
      {!enviadoPara && (
        <form noValidate onSubmit={(e) => void enviar(e)}>
          <FieldGroup>
            <Falha texto={erro} />
            <CampoDeTexto nome="email" rotulo="E-mail" type="email" autoComplete="username" autoCapitalize="none" erro={erros.email} />
            <Enviar enviando={enviando}>Enviar link</Enviar>
          </FieldGroup>
        </form>
      )}
      <Link para="/entrar" className={`mt-3 ${elo}`}>
        Voltar para entrar
      </Link>
    </Moldura>
  )
}

/** Tela aberta pelo link do e-mail de recuperação. */
export function NovaSenha() {
  const { situacao, trocandoSenha } = useConta()
  const { enviar, enviando, erro, erros } = useEnvio(async ({ senha }) => {
    await trocarSenha(senha)
    navegar("/", true)
  }, ({ senha }) => ({ senha: senhaCurta(senha) }))
  if (!trocandoSenha && situacao === "fora")
    return (
      <Moldura titulo="Este link não vale mais" texto="Ele pode ter vencido ou já ter sido usado. Peça outro e abra o e-mail mais recente.">
        <BotaoLink size="lg" className="w-full" para="/recuperar-senha">
          Pedir outro link
        </BotaoLink>
      </Moldura>
    )
  return (
    <Moldura titulo="Criar senha nova">
      <form noValidate onSubmit={(e) => void enviar(e)}>
        <FieldGroup>
          <Falha texto={erro} />
          <CampoDeSenha rotulo="Senha nova" nova erro={erros.senha} />
          <Enviar enviando={enviando}>Salvar senha</Enviar>
        </FieldGroup>
      </form>
    </Moldura>
  )
}

/** Aparece quando o app foi publicado sem os dados do Supabase. */
export function SemConfiguracao() {
  return (
    <Moldura titulo="Falta ligar o banco de dados" texto="O MilhoGestor precisa do endereço e da chave pública de um projeto do Supabase.">
      <Alert>
        <AlertTitle>Para quem está instalando</AlertTitle>
        <AlertDescription>
          Copie <code>.env.example</code> para <code>.env.local</code>. Preencha os dados do Supabase, o nome do responsável e o contato de privacidade. Gere o app de novo conforme o README.
        </AlertDescription>
      </Alert>
    </Moldura>
  )
}
