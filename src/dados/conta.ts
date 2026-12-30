import { guardarSimulacao } from "@/lib/simulacao"
import { useSyncExternalStore } from "react"
import { isAuthRetryableFetchError } from "@supabase/supabase-js"
import { abrirExemploWeb, abrirArmazem, comTrava, fecharArmazem, lerEstado, sincronizar } from "./armazem"
import { apagarBanco } from "./local"
import { EXEMPLO, perfilLocal, PESSOAL } from "./android"
import { ANDROID } from "@/lib/android"
import { PLAY } from "@/lib/distribuicao"
import { fecharTempo } from "./tempo"
import { DEMO, enderecoDe, INICIO_APP, navegar } from "@/lib/rotas"
import { comEmail, comGoogle, supabase, url } from "./supabase"

/** Muda quando o texto da tela de privacidade mudar; fica gravada junto do aceite. */
export const VERSAO_DOS_TERMOS = "2026-12-29"

type Usuario = { id: string; email: string; porEmail?: boolean }
type Conta = {
  situacao: "abrindo" | "fora" | "dentro"
  usuario: Usuario | null
  /** Por que o login que passou pelo navegador não terminou. */
  falha: string
}

const CHAVE = "milhogestor-usuario"
let conta: Conta = { situacao: "abrindo", usuario: null, falha: "" }
const ouvintes = new Set<() => void>()

function definir(parcial: Partial<Conta>) {
  conta = { ...conta, ...parcial }
  ouvintes.forEach((f) => f())
}

export const useConta = () =>
  useSyncExternalStore(
    (f) => {
      ouvintes.add(f)
      return () => void ouvintes.delete(f)
    },
    () => conta
  )

function abrirConta(usuario: Usuario) {
  const anterior = conta.usuario
  if (conta.situacao === "dentro" && anterior?.id === usuario.id) {
    if (usuario.id === EXEMPLO.id && (!lerEstado().aberto || !lerEstado().dados.fazendas.length))
      void abrirArmazem(usuario.id, true)
    return
  }
  // Entrou outra conta neste aparelho: a cópia da anterior só fica se ainda tiver algo para enviar.
  const { aberto, semArmazenamento, pendentes, fotosPendentes } = lerEstado()
  if (anterior && !perfilLocal(anterior.id) && anterior.id !== usuario.id && !perfilLocal(usuario.id) && aberto && !semArmazenamento && !pendentes.length && !fotosPendentes)
    void limparAparelho(anterior.id)
  localStorage.setItem(CHAVE, JSON.stringify(usuario))
  definir({ situacao: "dentro", usuario, falha: "" })
  void abrirArmazem(usuario.id)
}

/**
 * Quem já entrou neste aparelho abre o app na hora, mesmo sem internet e com o login vencido.
 * O login é conferido depois, na sincronização, e nunca apaga o que está guardado.
 */
export function iniciarConta() {
  if (DEMO) {
    abrirExemploWeb()
    definir({ situacao: "dentro", usuario: EXEMPLO })
    return
  }
  let salvo: Usuario | null = null
  try {
    const perfil = JSON.parse(localStorage.getItem(CHAVE) ?? "null")
    const local = [EXEMPLO, PESSOAL].find((p) => perfilLocal(p.id) && p.id === perfil?.id)
    // Com o Google ligado, abrir o app sem conta começa na tela de login. Recarregar a mesma aba mantém o perfil.
    if (local) {
      if (ANDROID && (!comGoogle || sessionStorage.getItem(CHAVE))) salvo = local
    }
    else if (supabase && typeof perfil?.id === "string" && typeof perfil?.email === "string") salvo = perfil
  } catch {
    // A preferência de entrada não contém os registros. É seguro escolher o perfil outra vez.
    localStorage.removeItem(CHAVE)
  }
  if (salvo) abrirConta(salvo)
  if (!salvo) definir({ situacao: "fora" })
  // Saiu ou trocou de conta em outra aba.
  window.addEventListener("storage", (e) => {
    if (e.key === CHAVE && conta.usuario) location.reload()
  })
  if (!supabase) return

  supabase.auth.onAuthStateChange((evento, sessao) => {
    // Quem está em um perfil sem conta só sai dele quando termina um login.
    if (perfilLocal(conta.usuario?.id) && evento !== "SIGNED_IN") return
    if (ANDROID && !PLAY) window.MilhoGestor?.sessaoAtualizacao(sessao?.access_token ?? "",
      evento === "TOKEN_REFRESHED" && sessao?.user.id === conta.usuario?.id)
    if (sessao) {
      // Fora do callback: dentro dele, o supabase-js trava se for chamado de novo.
      setTimeout(() => {
        abrirConta({
          id: sessao.user.id, email: sessao.user.email ?? "",
          ...(sessao.user.app_metadata.provider === "email" && { porEmail: true }),
        })
      })
    } else if (evento === "INITIAL_SESSION" && !salvo) definir({ situacao: "fora" })
  })

  if (ANDROID) {
    window.addEventListener("milho-entrar", () => void receberRetorno())
    return void receberRetorno()
  }
  const volta = new URLSearchParams(location.search)
  if (volta.has("error")) {
    definir({ falha: erroDeRetorno(volta) })
    history.replaceState(history.state, "", location.pathname)
  } else if (volta.has("code")) {
    // O supabase-js troca o código sozinho ao abrir, mas não avisa quando ele já não vale.
    void supabase.auth.getSession().then(({ data }) => {
      if (data.session) navegar(INICIO_APP, true)
      else {
        history.replaceState(history.state, "", location.pathname)
        definir({ falha: FALHA_NA_VOLTA })
      }
    })
  }
}

export async function verificarAtualizacao() {
  const app = window.MilhoGestor
  if (!ANDROID || PLAY || !app) return
  const id = conta.usuario?.id
  if (!supabase || !id || perfilLocal(id)) return app.verificar()
  const { data, error } = await supabase.auth.getSession()
  if (id !== conta.usuario?.id) return
  if (error) throw error
  app.sessaoAtualizacao(data.session?.user.id === id ? data.session.access_token : "", true)
  app.verificar()
}

export function abrirPerfilLocal(exemplo: boolean) {
  if (conta.situacao !== "fora") return
  window.MilhoGestor?.limparHistorico()
  sessionStorage.setItem(CHAVE, "sim")
  abrirConta(exemplo ? EXEMPLO : PESSOAL)
}

/** Transforma o erro do servidor em frase para o produtor. */
function conferir(error: { code?: string; message: string } | null) {
  if (!error) return
  if (isAuthRetryableFetchError(error)) throw new Error("Sem internet. Confira a conexão e tente de novo.")
  console.error(error)
  throw new Error(error.code === "over_request_rate_limit" ? "Muitos pedidos seguidos. Espere alguns minutos e tente de novo." : "Não deu certo agora. Tente de novo em alguns minutos.")
}

const RETORNO_ANDROID = "br.com.camsaudiovisual.milhogestor://entrar"

/** Vale para entrar e para criar a conta. A pessoa sai para a página do Google e volta para o app. */
export async function entrarComGoogle() {
  if (!navigator.onLine) throw new Error("Sem internet. Confira a conexão e tente de novo.")
  definir({ falha: "" })
  const { data, error } = await supabase.auth.signInWithOAuth({
    provider: "google",
    options: {
      redirectTo: ANDROID ? RETORNO_ANDROID : location.origin + enderecoDe("/"),
      skipBrowserRedirect: ANDROID,
      queryParams: { prompt: "select_account" }, // celular dividido na família: sempre pergunta qual conta
    },
  })
  conferir(error)
  if (ANDROID) window.MilhoGestor?.entrar(data.url!)
}

const FALHA_NA_VOLTA = "A entrada com o Google não foi concluída. Tente de novo."
const erroDeRetorno = (volta: URLSearchParams) =>
  volta.get("error_code") === "identity_conflict" ? "Este endereço já usa outra forma de entrada. Entre com e-mail e senha." : FALHA_NA_VOLTA

export type AcaoEmail = "signup" | "password" | "recover" | "resend"

export async function acessarPorEmail(acao: AcaoEmail, email: string, senha: string, versaoAceita?: string) {
  if (!comEmail || !url) throw new Error("O acesso por e-mail não está disponível nesta versão.")
  if (!navigator.onLine) throw new Error("Sem internet. Confira a conexão e tente de novo.")
  const dados = {
    email: email.trim(),
    ...(acao !== "recover" && { password: senha }),
    ...(acao === "signup" && { termos_versao: versaoAceita }),
  }
  let codigo: string | undefined
  if (acao === "password") {
    const { data, error } = await supabase.auth.signInWithPassword({ email: dados.email, password: senha })
    if (!error) {
      navegar(INICIO_APP, true)
      if (conta.usuario?.id === data.user.id) void sincronizar({ baixar: true, entrou: true })
      return
    }
    codigo = error.code
    if (error.status === 429) codigo = "over_request_rate_limit"
  } else {
    const resposta = await fetch(`${url.replace(/\/$/, "")}/auth/v1/${acao}`, {
      method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(dados),
      redirect: "error", signal: AbortSignal.timeout(16_000),
    }).catch(() => null)
    if (resposta?.ok) return
    codigo = resposta?.status === 429 ? "over_request_rate_limit" : (await resposta?.json().catch(() => null))?.code
  }
  if (codigo === "mfa_required") throw new Error("A verificação em duas etapas foi cancelada ou expirou. Entre de novo.")
  if (codigo === "email_not_confirmed") return "pendente"
  if (codigo === "identity_conflict") throw new Error("Este endereço já usa outra forma de entrada. Tente continuar com o Google.")
  if (codigo === "invalid_credentials") throw new Error("Confira o e-mail e a senha. Se criou a conta pelo Google, use o botão do Google.")
  if (codigo === "termos_invalidos") throw new Error("Atualize o app e confira os termos e a política de privacidade antes de criar a conta.")
  if (codigo === "weak_password") throw new Error("Escolha uma senha mais forte, de 12 a 128 caracteres.")
  if (codigo === "email_address_invalid") throw new Error("Confira o endereço de e-mail.")
  if (codigo === "over_request_rate_limit") throw new Error("Muitos pedidos seguidos. Espere alguns minutos e tente de novo.")
  throw new Error("Não foi possível acessar o serviço de e-mail. Confira a conexão e tente de novo.")
}

/** Android: o navegador devolveu a pessoa ao app. Troca o código pela sessão, e o aviso de login abre a conta. */
async function receberRetorno() {
  const volta = new URLSearchParams(window.MilhoGestor?.retorno())
  if (!volta.size) return
  try {
    if (!volta.get("code")) throw new Error(erroDeRetorno(volta))
    const { error } = await supabase.auth.exchangeCodeForSession(volta.get("code")!)
    if (error && !isAuthRetryableFetchError(error)) throw new Error(FALHA_NA_VOLTA)
    conferir(error)
    navegar("/", true)
    // Se a conta já estava aberta com o acesso vencido, envia agora o que ficou parado.
    void sincronizar({ baixar: true, entrou: true })
  } catch (erro) {
    definir({ falha: (erro as Error).message })
  }
}

async function conferirConta(id: string) {
  const { data, error } = await supabase.auth.getSession()
  if (error || !id || conta.usuario?.id !== id || data.session?.user.id !== id)
    throw new Error("A conta mudou ou o acesso venceu. Entre de novo antes de continuar.")
}

/** Apaga deste aparelho os registros, as fotos e os rascunhos de uma conta. */
async function limparAparelho(userId: string) {
  fecharTempo()
  Object.keys(localStorage)
    .filter((k) => k === "milhogestor-recorte" || k.includes(userId))
    .forEach((k) => localStorage.removeItem(k))
  await apagarBanco(userId)
}

/** Sai da conta e apaga deste aparelho tudo o que era dela. Um perfil sem conta só fecha, com os registros guardados. */
export async function sair() {
  if (DEMO) return navegar("/")
  const { usuario } = conta
  // Troca de tela junto com a saída: antes dela, o Início da conta apareceria por um instante, com a pergunta da localização.
  const fora = () => {
    guardarSimulacao(null)
    if (ANDROID && !PLAY) window.MilhoGestor?.sessaoAtualizacao("", false)
    navegar("/", true)
    window.MilhoGestor?.limparHistorico()
    definir({ situacao: "fora", usuario: null })
  }
  if (perfilLocal(usuario?.id)) {
    localStorage.removeItem(CHAVE)
    fecharArmazem()
    return fora()
  }
  await supabase.auth.signOut({ scope: "local" }).catch(console.error)
  // Só depois de encerrar a sessão: isto recarrega as outras abas, que abririam a conta de novo com a sessão ainda valendo.
  localStorage.removeItem(CHAVE)
  fecharArmazem()
  if (usuario) await limparAparelho(usuario.id)
  fora()
}

/** LGPD: apaga as fotos, a conta e, em cascata, todos os registros no servidor. */
export async function excluirConta(id: string, senha?: string, codigo?: string) {
  if (DEMO) throw new Error("A demonstração é somente para consulta.")
  if (perfilLocal(id)) {
    if (id !== conta.usuario?.id) throw new Error("O perfil aberto mudou.")
    fecharArmazem()
    try {
      await limparAparelho(id)
    } catch (erro) {
      await abrirArmazem(id)
      throw erro
    }
    return sair()
  }
  const pasta = supabase.storage.from("fotos")
  const excluir = async () => {
    await conferirConta(id)
    return supabase.rpc("excluir_minha_conta", { conta_confirmada: id, ...(codigo && { codigo }), ...(senha && { senha }) })
  }
  // A trava impede que uma sincronização mande foto nova no meio da exclusão.
  await comTrava(id, async () => {
    let { error } = await excluir()
    // O servidor só pede para apagar as fotos se puder excluir a conta em seguida. Outra falha não apaga nada.
    const comFotos = error?.message.includes("fotos_restantes")
    if (comFotos) {
      for (;;) {
        await conferirConta(id)
        const lista = await pasta.list(id, { limit: 100 })
        if (lista.data?.length === 0) break
        const apagadas = lista.data && (await pasta.remove(lista.data.map((f) => `${id}/${f.name}`))).data
        if (!apagadas?.length) throw new Error("Não deu para apagar todas as fotos. Confira a internet e tente de novo para terminar.")
      }
      ;({ error } = await excluir())
    }
    if (error?.code === "codigo_invalido") throw new Error("Digite um código novo do autenticador. Nada foi apagado.")
    if (error?.code === "autenticador_indisponivel") throw new Error("O autenticador está indisponível. Nada foi apagado.")
    if (error?.code === "limite_mfa") throw new Error("Aguarde cinco minutos e tente novamente.")
    if (error?.code === "invalid_credentials") throw new Error("Confira a senha da conta. Nada foi apagado.")
    if (error?.code === "over_request_rate_limit") throw new Error("Muitas tentativas. Espere alguns minutos e tente de novo.")
    if (error && senha) throw new Error("Não foi possível confirmar o fim da exclusão. Confira a conexão e tente de novo.")
    if (error)
      throw new Error(
        comFotos
          ? "As fotos foram apagadas, mas a conta ainda não. Tente de novo em alguns minutos para terminar."
          : "Não deu para excluir a conta agora. Nada foi apagado. Tente de novo em alguns minutos."
      )
    if (conta.usuario?.id === id) await sair()
  })
}
