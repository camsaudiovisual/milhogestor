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
import { salvar } from "@/dados/armazem"
import { abrirPerfilLocal, cadastrar, entrar, entrarComGoogle, pedirNovaSenha, sair, trocarSenha, useConta, VERSAO_DOS_TERMOS } from "@/dados/conta"
import { comGoogle } from "@/dados/supabase"
import type { Perfil } from "@/dominio/tipos"
import { ANDROID, SEM_CONTA } from "@/lib/android"
import { useTelaLivre } from "@/lib/versao"
import { enderecoDe, Link, navegar } from "@/lib/rotas"
import { cn } from "cn"

/** O que o app faz, com pedaços das telas dele. As imagens saem da fazenda de exemplo. */
const VITRINE = [
  { imagem: "resultado", largura: 716, altura: 816, titulo: "Acompanhe o resultado da safra", texto: "Gastos, área colhida e produção estimada na mesma tela.", cartao: "bg-mata text-white" },
  { imagem: "diario", largura: 764, altura: 804, titulo: "Anote o dia no campo", texto: "Chuva, adubação e defensivos, com fotos. Sem internet, o registro fica no aparelho.", cartao: "bg-secondary text-titulo" },
  { imagem: "gastos", largura: 716, altura: 700, titulo: "Veja para onde foi o dinheiro", texto: "Gastos por categoria e custo por talhão.", cartao: "bg-milho text-tinta" },
]

function Vitrine() {
  return (
    <section id="vitrine" aria-label="O que o MilhoGestor faz" className="vitrine grid -scroll-mt-28 gap-3 @5xl/app:scroll-mt-4 px-4 pt-6 pb-10 @5xl/app:grid-cols-3 @5xl/app:gap-5 @5xl/app:px-5 @5xl/app:pt-0 @5xl/app:pb-5">
      {VITRINE.map(({ imagem, largura, altura, titulo, texto, cartao }) => (
        <div key={imagem} className={cn("flex flex-col overflow-hidden rounded-[1.75rem] px-6 pt-7 @5xl/app:rounded-[2rem] @5xl/app:px-8 @5xl/app:pt-8", cartao)}>
          <div>
            <h2 className="text-2xl leading-tight font-bold tracking-tight text-balance">{titulo}</h2>
            <p className="mt-2 max-w-md text-pretty">{texto}</p>
          </div>
          <img src={enderecoDe(`/fotos/app-${imagem}.webp`)} alt="" width={largura} height={altura} loading="lazy" className="mx-auto mt-auto h-auto w-full max-w-[26rem] translate-y-6 rounded-[2rem] object-cover object-top @5xl/app:aspect-square shadow-xl" />
        </div>
      ))}
    </section>
  )
}

function Moldura({ titulo, texto, foto = "colheitadeira", proposta = false, children }: { titulo: string; texto?: string; foto?: "colheitadeira" | "fazenda"; proposta?: boolean; children: ReactNode }) {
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
          <div className={cn("absolute inset-0 -z-10 bg-linear-to-t from-mata from-10% to-transparent @5xl/app:via-mata/45 @5xl/app:via-40%", proposta ? "via-mata/85 via-65%" : "via-mata/75 via-43%")} />
          <Marca fundo="escuro" className={cn("-ml-1", proposta ? "text-2xl @5xl/app:text-3xl" : "text-[clamp(min(1.6rem,10vw),8vw,2.4rem)] @5xl/app:text-5xl")} />
          <p className={cn("mt-1 font-medium text-white", !proposta && "@5xl/app:mt-3 @5xl/app:text-xl")}>Planeje • Controle • Produza Mais.</p>
          {proposta && (
            <>
              <p className="mt-5 max-w-lg text-[clamp(min(1.75rem,9vw),8.6vw,2.5rem)] leading-[1.08] font-bold tracking-tight text-balance @5xl/app:mt-8 @5xl/app:text-6xl">Saiba quanto custa cada saca</p>
              <p className="mt-3 max-w-md leading-snug @5xl/app:mt-5 @5xl/app:text-xl">Anote o plantio, os gastos e a colheita, mesmo sem sinal.</p>
              <button
                type="button"
                className="mt-2 inline-flex min-h-11 items-center self-start font-semibold text-milho underline underline-offset-4 focus-visible:outline-milho @5xl/app:text-lg"
                onClick={() => document.getElementById("vitrine")?.scrollIntoView({ behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" })}
              >
                Conheça o app
              </button>
            </>
          )}
        </div>
        <div className="relative mx-auto -mt-6 flex w-full max-w-md flex-col justify-center rounded-t-[1.75rem] bg-card px-6 py-7 @5xl/app:mt-0">
          <h1 className="text-[1.75rem] leading-tight font-bold tracking-tight text-titulo @5xl/app:text-[2.25rem]">{titulo}</h1>
          {texto && <p className="mt-1.5 text-muted-foreground">{texto}</p>}
          <div className="mt-6">{children}</div>
        </div>
      </div>
      {proposta && <Vitrine />}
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
      <Falha texto={erro || (SEM_CONTA ? falha : "")} />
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
  function abrir(exemplo: boolean) {
    navegar("/", true)
    abrirPerfilLocal(exemplo)
  }
  return (
    <Moldura
      titulo={comGoogle ? "Entre na sua conta" : "Por onde quer começar?"}
      proposta
      texto={comGoogle
        ? "Seus registros ficam salvos na conta e abrem em outro celular. Na primeira vez, a conta é criada na hora."
        : "Explore uma safra de milho pronta ou registre sua lavoura em um perfil separado."}
    >
      <div className="flex flex-col gap-3">
        <BotaoGoogle />
        <Ou />
        <Button size="lg" variant={comGoogle ? "secondary" : "default"} onClick={() => abrir(true)}>Explorar fazenda de exemplo</Button>
        <Button size="lg" variant={comGoogle ? "secondary" : "outline"} onClick={() => abrir(false)}>Meus registros</Button>
        <p className="mt-3 text-muted-foreground">
          {comGoogle
            ? "Sem conta, os registros ficam só neste aparelho, e você pode levar para a conta depois."
            : "Os dados ficam só neste aparelho."}{" "}
          Para mudar de perfil, toque em <strong>Mais</strong> e depois em <strong>Trocar de perfil</strong>{comGoogle && <> ou <strong>Sair da conta</strong></>}.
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
  const { usuario, falha } = useConta()
  const { enviar, enviando, erro, erros } = useEnvio(async ({ email, senha }) => {
    await entrar(email, senha)
    navegar("/", true)
  }, ({ senha }) => ({ senha: !senha && "Digite a senha." }))
  // No APK e na demonstração, a conta é sempre do Google. Esta tela aparece quando o acesso vence.
  if (SEM_CONTA)
    return (
      <Moldura titulo="Entrar de novo" texto={`Escolha ${usuario?.email ?? "sua conta"} para enviar os registros guardados neste aparelho.`}>
        <BotaoGoogle />
        <Link para="/" className={`mt-3 ${elo}`}>
          Voltar para o app
        </Link>
      </Moldura>
    )
  return (
    <Moldura titulo="Entrar" proposta>
      <form noValidate onSubmit={(e) => void enviar(e)}>
        <FieldGroup>
          <Falha texto={erro || falha} />
          <CampoDeTexto nome="email" rotulo="E-mail" type="email" autoComplete="username" autoCapitalize="none" defaultValue={usuario?.email} erro={erros.email} />
          <CampoDeSenha erro={erros.senha} />
          <Enviar enviando={enviando}>Entrar</Enviar>
        </FieldGroup>
      </form>
      <Link para="/recuperar-senha" className={`mt-3 ${elo}`}>
        Esqueci minha senha
      </Link>
      <Ou />
      <BotaoGoogle />
      <p className="mt-4 border-t pt-4">
        Ainda não tem conta?{" "}
        <Link para="/cadastro" className={elo}>
          Criar conta
        </Link>
      </p>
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

/** Primeira entrada pelo Google, que não passa pela tela de cadastro. */
export function AceitarTermos({ perfil }: { perfil: Perfil }) {
  const { usuario } = useConta()
  const [aceito, setAceito] = useState(false)
  const { enviar, enviando, erro, erros } = useEnvio(
    () => salvar("perfis", { ...perfil, termos_versao: VERSAO_DOS_TERMOS, termos_aceitos_em: new Date().toISOString() }),
    () => ({ aceito: !aceito && "Para usar a conta, é preciso aceitar." })
  )
  return (
    <Moldura titulo="Falta só o seu aceite" texto={`Você entrou como ${usuario?.email}.`} foto="fazenda">
      <form noValidate onSubmit={(e) => void enviar(e)}>
        <FieldGroup>
          <Falha texto={erro} />
          <Aceite aceito={aceito} mudar={setAceito} erro={erros.aceito} />
          <Enviar enviando={enviando}>Continuar</Enviar>
          <Button type="button" size="lg" variant="outline" onClick={() => void sair()}>
            Sair da conta
          </Button>
        </FieldGroup>
      </form>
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
          <Aceite aceito={aceito} mudar={setAceito} erro={erros.aceito} />
          <Enviar enviando={enviando}>Criar conta</Enviar>
        </FieldGroup>
      </form>
      <Ou />
      <BotaoGoogle />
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
