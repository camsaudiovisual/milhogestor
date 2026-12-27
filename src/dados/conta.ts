import { useSyncExternalStore } from "react"
import { isAuthRetryableFetchError } from "@supabase/supabase-js"
import { abrirArmazem, comTrava, fecharArmazem, lerEstado, sincronizar } from "./armazem"
import { apagarBanco } from "./local"
import { EXEMPLO, perfilLocal, PESSOAL } from "./android"
import { ANDROID, SEM_CONTA } from "@/lib/android"
import { fecharTempo } from "./tempo"
import { enderecoDe, navegar } from "@/lib/rotas"
import { comGoogle, supabase } from "./supabase"

/** Muda quando o texto da tela de privacidade mudar; fica gravada junto do aceite. */
export const VERSAO_DOS_TERMOS = "2026-12-27"

type Usuario = { id: string; email: string }
type Conta = {
  situacao: "abrindo" | "fora" | "dentro"
  usuario: Usuario | null
  trocandoSenha: boolean
  /** Por que o login que passou pelo navegador ou por um link não terminou. */
  falha: string
}

const CHAVE = "milhogestor-usuario"
// O link do e-mail traz "type=recovery" no endereço, e o supabase-js apaga isso ao entrar.
let conta: Conta = { situacao: "abrindo", usuario: null, trocandoSenha: location.hash.includes("type=recovery"), falha: "" }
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
  if (conta.situacao === "dentro" && anterior?.id === usuario.id) return
  // Entrou outra conta neste aparelho: a cópia da anterior só fica se ainda tiver algo para enviar.
  const { aberto, semArmazenamento, pendentes, fotosPendentes } = lerEstado()
  if (anterior && !perfilLocal(anterior.id) && anterior.id !== usuario.id && aberto && !semArmazenamento && !pendentes.length && !fotosPendentes)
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
  let salvo: Usuario | null = null
  try {
    const perfil = JSON.parse(localStorage.getItem(CHAVE) ?? "null")
    const local = [EXEMPLO, PESSOAL].find((p) => perfilLocal(p.id) && p.id === perfil?.id)
    // Com o Google ligado, abrir o app sem conta começa na tela de login. Recarregar a mesma aba mantém o perfil.
    if (local) salvo = !comGoogle || sessionStorage.getItem(CHAVE) ? local : null
    else if (supabase && typeof perfil?.id === "string" && typeof perfil?.email === "string") salvo = perfil
  } catch {
    // A preferência de entrada não contém os registros. É seguro escolher o perfil outra vez.
    localStorage.removeItem(CHAVE)
  }
  if (salvo) abrirConta(salvo)
  if (SEM_CONTA && !salvo) definir({ situacao: "fora" })
  // Saiu ou trocou de conta em outra aba.
  window.addEventListener("storage", (e) => {
    if (e.key === CHAVE && conta.usuario) location.reload()
  })
  if (!supabase) return

  supabase.auth.onAuthStateChange((evento, sessao) => {
    if (evento === "PASSWORD_RECOVERY") definir({ trocandoSenha: true })
    // Quem está em um perfil sem conta só sai dele quando termina um login.
    if (perfilLocal(conta.usuario?.id) && evento !== "SIGNED_IN") return
    if (sessao) {
      // Fora do callback: dentro dele, o supabase-js trava se for chamado de novo.
      setTimeout(() => abrirConta({ id: sessao.user.id, email: sessao.user.email ?? "" }))
    } else if (evento === "INITIAL_SESSION" && !salvo) definir({ situacao: "fora" })
  })

  if (ANDROID) {
    window.addEventListener("milho-entrar", () => void receberRetorno())
    return void receberRetorno()
  }
  const volta = new URLSearchParams(location.hash.slice(1) || location.search)
  if (volta.has("error")) {
    definir({ falha: falhaNaVolta(volta) })
    history.replaceState(history.state, "", location.pathname)
  } else if (SEM_CONTA && volta.has("code"))
    // O supabase-js troca o código sozinho ao abrir, mas não avisa quando ele já não vale.
    void supabase.auth.getSession().then(({ data }) => {
      history.replaceState(history.state, "", location.pathname)
      if (!data.session) definir({ falha: falhaNaVolta(volta) })
    })
}

export function abrirPerfilLocal(exemplo: boolean) {
  if (!SEM_CONTA || conta.situacao !== "fora") return
  window.MilhoGestor?.limparHistorico()
  sessionStorage.setItem(CHAVE, "sim")
  abrirConta(exemplo ? EXEMPLO : PESSOAL)
}

const MENSAGENS: Record<string, string> = {
  invalid_credentials: "E-mail ou senha incorretos. Confira e tente de novo.",
  email_not_confirmed: "Confirme seu e-mail pelo link que enviamos e tente de novo.",
  user_already_exists: "Este e-mail já tem cadastro. Volte e entre na sua conta.",
  email_exists: "Este e-mail já tem cadastro. Volte e entre na sua conta.",
  email_address_invalid: "Este e-mail não é válido.",
  email_address_not_authorized: "O envio de e-mails do app ainda não foi configurado.",
  weak_password: "Senha fraca. Use pelo menos 8 letras e números.",
  same_password: "A senha nova precisa ser diferente da atual.",
  over_email_send_rate_limit: "Muitos pedidos seguidos. Espere alguns minutos e tente de novo.",
  over_request_rate_limit: "Muitos pedidos seguidos. Espere alguns minutos e tente de novo.",
  session_not_found: "Seu acesso venceu. Entre de novo.",
  no_authorization: "Este link não vale mais. Peça outro.",
}

/** Transforma o erro do Supabase em frase para o produtor. */
function conferir(error: { code?: string; message: string } | null) {
  if (!error) return
  if (isAuthRetryableFetchError(error)) throw new Error("Sem internet. Confira a conexão e tente de novo.")
  console.error(error)
  throw new Error(MENSAGENS[error.code ?? ""] ?? "Não deu certo agora. Tente de novo em alguns minutos.")
}

export async function entrar(email: string, senha: string) {
  const { error } = await supabase.auth.signInWithPassword({ email, password: senha })
  conferir(error)
  // Se a conta já estava aberta com o acesso vencido, envia agora o que ficou parado.
  void sincronizar({ baixar: true, entrou: true })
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

const falhaNaVolta = (volta: URLSearchParams) =>
  volta.get("error_code") === "otp_expired" ? MENSAGENS.no_authorization : "A entrada com o Google não foi concluída. Tente de novo."

/** Android: o navegador devolveu a pessoa ao app. Troca o código pela sessão, e o aviso de login abre a conta. */
async function receberRetorno() {
  const volta = new URLSearchParams(window.MilhoGestor?.retorno())
  if (!volta.size) return
  try {
    if (!volta.get("code")) throw new Error(falhaNaVolta(volta))
    const { error } = await supabase.auth.exchangeCodeForSession(volta.get("code")!)
    if (error && !isAuthRetryableFetchError(error)) throw new Error(falhaNaVolta(volta))
    conferir(error)
    navegar("/", true)
    // Se a conta já estava aberta com o acesso vencido, envia agora o que ficou parado.
    void sincronizar({ baixar: true, entrou: true })
  } catch (erro) {
    definir({ falha: (erro as Error).message })
  }
}

/** Devolve true quando o cadastro depende de confirmar o e-mail. */
export async function cadastrar(dados: { nome: string; telefone: string; email: string; senha: string }) {
  const { data, error } = await supabase.auth.signUp({
    email: dados.email,
    password: dados.senha,
    options: {
      emailRedirectTo: location.origin + enderecoDe("/"),
      data: { nome: dados.nome, telefone: dados.telefone, termos_versao: VERSAO_DOS_TERMOS },
    },
  })
  conferir(error)
  // Com a confirmação por e-mail ligada, o Supabase não avisa que o e-mail já existe: devolve um usuário sem identidade.
  if (data.user?.identities?.length === 0) throw new Error(MENSAGENS.user_already_exists)
  return !data.session
}

export async function pedirNovaSenha(email: string) {
  const { error } = await supabase.auth.resetPasswordForEmail(email, { redirectTo: location.origin + enderecoDe("/nova-senha") })
  conferir(error)
}

async function conferirConta(id: string) {
  const { data, error } = await supabase.auth.getSession()
  if (error || !id || conta.usuario?.id !== id || data.session?.user.id !== id)
    throw new Error("A conta mudou ou o acesso venceu. Entre de novo antes de continuar.")
}

export async function trocarSenha(senha: string) {
  await conferirConta(conta.usuario?.id ?? "")
  const { error } = await supabase.auth.updateUser({ password: senha })
  conferir(error)
  definir({ trocandoSenha: false })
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
  const { usuario } = conta
  localStorage.removeItem(CHAVE)
  if (SEM_CONTA) {
    navegar("/", true)
    window.MilhoGestor?.limparHistorico()
  }
  if (perfilLocal(usuario?.id)) {
    fecharArmazem()
    return definir({ situacao: "fora", usuario: null, trocandoSenha: false })
  }
  await supabase.auth.signOut({ scope: "local" }).catch(console.error)
  fecharArmazem()
  if (usuario) await limparAparelho(usuario.id)
  definir({ situacao: "fora", usuario: null, trocandoSenha: false })
}

/** LGPD: apaga as fotos, a conta e, em cascata, todos os registros no servidor. */
export async function excluirConta(id: string) {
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
    return supabase.rpc("excluir_minha_conta", { conta_confirmada: id })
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
    if (error)
      throw new Error(
        comFotos
          ? "As fotos foram apagadas, mas a conta ainda não. Tente de novo em alguns minutos para terminar."
          : "Não deu para excluir a conta agora. Nada foi apagado. Tente de novo em alguns minutos."
      )
    if (conta.usuario?.id === id) await sair()
  })
}
