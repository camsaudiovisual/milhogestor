import { useSyncExternalStore } from "react"
import { isAuthRetryableFetchError } from "@supabase/supabase-js"
import { abrirArmazem, comTrava, fecharArmazem, lerEstado, sincronizar } from "./armazem"
import { apagarBanco } from "./local"
import { EXEMPLO, PESSOAL } from "./android"
import { ANDROID } from "@/lib/android"
import { navegar } from "@/lib/rotas"
import { supabase } from "./supabase"

/** Muda quando o texto da tela de privacidade mudar; fica gravada junto do aceite. */
export const VERSAO_DOS_TERMOS = "2026-12-26"

type Usuario = { id: string; email: string }
type Conta = { situacao: "abrindo" | "fora" | "dentro"; usuario: Usuario | null; trocandoSenha: boolean }

const CHAVE = "milhogestor-usuario"
// O link do e-mail traz "type=recovery" no endereço, e o supabase-js apaga isso ao entrar.
let conta: Conta = { situacao: "abrindo", usuario: null, trocandoSenha: location.hash.includes("type=recovery") }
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
  if (!ANDROID && anterior && anterior.id !== usuario.id && aberto && !semArmazenamento && !pendentes.length && !fotosPendentes)
    void limparAparelho(anterior.id)
  localStorage.setItem(CHAVE, JSON.stringify(usuario))
  definir({ situacao: "dentro", usuario })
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
    if (ANDROID) salvo = [EXEMPLO, PESSOAL].find((p) => p.id === perfil?.id) ?? null
    else if (typeof perfil?.id === "string" && typeof perfil?.email === "string") salvo = perfil
  } catch {
    // A preferência de entrada não contém os registros. É seguro escolher o perfil outra vez.
    localStorage.removeItem(CHAVE)
  }
  if (salvo) abrirConta(salvo)
  if (ANDROID) return salvo ? undefined : definir({ situacao: "fora" })

  supabase.auth.onAuthStateChange((evento, sessao) => {
    if (evento === "PASSWORD_RECOVERY") definir({ trocandoSenha: true })
    if (sessao) {
      // Fora do callback: dentro dele, o supabase-js trava se for chamado de novo.
      setTimeout(() => abrirConta({ id: sessao.user.id, email: sessao.user.email ?? "" }))
    } else if (evento === "INITIAL_SESSION" && !salvo) definir({ situacao: "fora" })
  })

  // Saiu ou trocou de conta em outra aba.
  window.addEventListener("storage", (e) => {
    if (e.key === CHAVE && conta.usuario) location.reload()
  })
}

export function abrirPerfilLocal(exemplo: boolean) {
  if (!ANDROID || conta.situacao !== "fora") return
  window.MilhoGestor?.limparHistorico()
  abrirConta(exemplo ? EXEMPLO : PESSOAL)
}

const MENSAGENS: Record<string, string> = {
  invalid_credentials: "E-mail ou senha incorretos. Confira e tente de novo.",
  email_not_confirmed: "Confirme seu e-mail pelo link que enviamos e tente de novo.",
  user_already_exists: "Este e-mail já tem cadastro. Entre com a sua senha.",
  email_exists: "Este e-mail já tem cadastro. Entre com a sua senha.",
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
  void sincronizar({ baixar: true })
}

/** Devolve true quando o cadastro depende de confirmar o e-mail. */
export async function cadastrar(dados: { nome: string; telefone: string; email: string; senha: string }) {
  const { data, error } = await supabase.auth.signUp({
    email: dados.email,
    password: dados.senha,
    options: {
      emailRedirectTo: location.origin,
      data: { nome: dados.nome, telefone: dados.telefone, termos_versao: VERSAO_DOS_TERMOS },
    },
  })
  conferir(error)
  // Com a confirmação por e-mail ligada, o Supabase não avisa que o e-mail já existe: devolve um usuário sem identidade.
  if (data.user?.identities?.length === 0) throw new Error(MENSAGENS.user_already_exists)
  return !data.session
}

export async function pedirNovaSenha(email: string) {
  const { error } = await supabase.auth.resetPasswordForEmail(email, { redirectTo: `${location.origin}/nova-senha` })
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
  Object.keys(localStorage)
    .filter((k) => k === "milhogestor-recorte" || k.includes(userId))
    .forEach((k) => localStorage.removeItem(k))
  await apagarBanco(userId)
}

/** Sai da conta e apaga deste aparelho tudo o que era dela. */
export async function sair() {
  const { usuario } = conta
  localStorage.removeItem(CHAVE)
  if (ANDROID) {
    navegar("/", true)
    window.MilhoGestor?.limparHistorico()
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
  if (ANDROID) {
    if (!id || id !== conta.usuario?.id) throw new Error("O perfil aberto mudou.")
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
