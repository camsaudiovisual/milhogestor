import { useSyncExternalStore } from "react"
import { isAuthRetryableFetchError } from "@supabase/supabase-js"
import exemplo from "./exemplo.json"
import { EXEMPLO } from "./android"
import type { Dados } from "@/dominio/tipos"
import { lerMeusRegistros, marcarLevados, perfilLocal, PESSOAL, prepararAparelho } from "./android"
import { abrirBanco, comPadroes, ConflitoDeRegistro, fim, fotoJpeg, GRAVAVEIS, MAXIMO_DE_FOTOS, novoId, pedido, TABELAS } from "./local"
import type { FotoLocal, Gravavel, Linha, Pendente } from "./local"
import { supabase } from "./supabase"

// O app lê e grava sempre no aparelho (IndexedDB). O envio ao servidor acontece depois, quando há internet.
// Se o mesmo registro mudar em dois aparelhos, as mudanças se juntam; no mesmo campo, vale a enviada por último.

export type Estado = {
  /** false até a leitura do aparelho terminar. */
  aberto: boolean
  /** Perfil sem conta, que não envia nada. */
  local: boolean
  /** O navegador não deixou guardar dados no aparelho. */
  semArmazenamento: boolean
  dados: Dados
  pendentes: Pendente[]
  fotosPendentes: number
  sincronizando: boolean
  conexao: "ok" | "sem_conexao" | "entrar" | "falha"
  /** Última vez que os dados vieram do servidor. null = este aparelho ainda não recebeu nada. */
  atualizadoEm: string | null
}

const semDados = Object.fromEntries(TABELAS.map((t) => [t, []])) as unknown as Dados
const inicial: Estado = {
  aberto: false,
  local: false,
  semArmazenamento: false,
  dados: semDados,
  pendentes: [],
  fotosPendentes: 0,
  sincronizando: false,
  conexao: "ok",
  atualizadoEm: null,
}

let estado = inicial
const ouvintes = new Set<() => void>()
const assinar = (f: () => void) => {
  ouvintes.add(f)
  return () => void ouvintes.delete(f)
}
function definir(parcial: Partial<Estado>) {
  estado = { ...estado, ...parcial }
  ouvintes.forEach((f) => f())
}

// Sem conexão com IndexedDB ou fila de gravações. O perfil real continua intacto.
export function abrirExemploWeb() {
  const linhas = {
    ...semDados, ...exemplo,
    perfis: [{ ...EXEMPLO, nome: "João Batista", peso_saca_kg: 60, telefone: null, termos_aceitos_em: null, termos_versao: null }],
    planos: [{ id: "basico", nome: "Local", ordem: 1, max_fazendas: null, max_talhoes: null, preco_mensal: null }],
  }
  const dados = Object.fromEntries(TABELAS.map(t => [t, comPadroes(t, linhas[t] as never[])])) as unknown as Dados
  definir({ ...inicial, aberto: true, local: true, dados, atualizadoEm: new Date().toISOString() })
}

export const lerEstado = () => estado
export const useArmazem = () => useSyncExternalStore(assinar, lerEstado)
export const useDados = () => useSyncExternalStore(assinar, () => estado.dados)

type Aberto = { db: IDBDatabase; userId: string; canal: BroadcastChannel; faltaBaixar: boolean }
let atual: Aberto | null = null
let alvo: string | null = null // conta que está aberta ou abrindo
let tentativa: ReturnType<typeof setTimeout> | undefined

function exigirAberto() {
  if (!atual) throw new Error("Armazenamento fechado")
  return atual
}

// Abertura ---------------------------------------------------------------------

export async function abrirArmazem(userId: string, forcar = false) {
  if (alvo === userId && !forcar) return
  fecharArmazem()
  alvo = userId
  definir({ local: perfilLocal(userId) })
  try {
    const db = await abrirBanco(userId)
    if (alvo !== userId) return db.close()
    const a: Aberto = { db, userId, canal: new BroadcastChannel(`milhogestor-${userId}`), faltaBaixar: true }
    atual = a
    a.canal.onmessage = () => void recarregar(a)
    if (perfilLocal(userId)) await prepararAparelho(db, userId)
    if (atual !== a) return
    await recarregar(a)
  } catch (e) {
    if (alvo !== userId) return
    console.error(e)
    return definir({ aberto: true, semArmazenamento: true })
  }
  if (atual?.userId !== userId) return
  definir({ aberto: true })
  // Pede para o navegador não apagar os dados quando faltar espaço no aparelho.
  void navigator.storage?.persist?.()
  void sincronizar({ baixar: true })
}

export function fecharArmazem() {
  clearTimeout(tentativa)
  atual?.canal.close()
  atual?.db.close()
  atual = null
  alvo = null
  definir(inicial)
}

/** Relê do aparelho para a memória. Sem os dados, atualiza só a fila de envio. */
async function recarregar(a: Aberto, comDados = true) {
  const tabelas = comDados ? TABELAS : []
  const tx = a.db.transaction([...tabelas, "pendentes", "fotos", "meta"])
  const [atualizadoEm, pendentes, enviar, apagar, ...linhas] = await Promise.all([
    pedido<string | undefined>(tx.objectStore("meta").get("atualizadoEm")),
    pedido<Pendente[]>(tx.objectStore("pendentes").getAll()),
    pedido(tx.objectStore("fotos").index("situacao").count("enviar")),
    pedido(tx.objectStore("fotos").index("situacao").count("apagar")),
    ...tabelas.map((t) => pedido<unknown[]>(tx.objectStore(t).getAll())),
  ])
  if (atual !== a) return
  definir({
    dados: comDados ? (Object.fromEntries(tabelas.map((t, i) => [t, comPadroes(t, linhas[i] as never[])])) as unknown as Dados) : estado.dados,
    pendentes,
    fotosPendentes: enviar + apagar,
    atualizadoEm: atualizadoEm ?? null,
  })
}

// Gravação no aparelho -----------------------------------------------------------

const pendente = (tabela: Gravavel, id: string, acao: Pendente["acao"], resto: Pick<Pendente, "novo" | "tentado" | "campos" | "removidas"> = {}): Pendente => ({
  chave: `${tabela}/${id}`,
  tabela,
  id,
  acao,
  ...resto,
  versao: novoId(),
})

const semEspaco = (e: unknown) => (e as Error).name === "QuotaExceededError"

/**
 * Grava tudo junto ou nada. Sem espaço, libera as fotos que já estão no servidor e tenta mais uma vez.
 * Um registro novo é gravado sem esperar leituras, mesmo se o app for fechado logo depois do toque.
 * Para editar, leia a versão atual e a fila na mesma transação. Outra aba pode ter acabado de salvar.
 */
async function gravar(a: Aberto, tabelas: readonly Gravavel[], acao: (tx: IDBTransaction) => void | Promise<void>) {
  for (let repeticao = false; ; repeticao = true) {
    const tx = a.db.transaction([...tabelas, "pendentes", "fotos"], "readwrite", { durability: "strict" })
    try {
      const preparando = acao(tx)
      if (preparando) await preparando
      return await fim(tx)
    } catch (e) {
      // Se a preparação falhar, nada do lote parcial deve ser confirmado.
      if (!tx.error) {
        try { tx.abort() } catch { /* A transação já terminou. */ }
      }
      if (perfilLocal(a.userId) || repeticao || !semEspaco(e)) throw e
      const limpeza = a.db.transaction("fotos", "readwrite")
      const fotos = limpeza.objectStore("fotos")
      for (const caminho of await pedido(fotos.index("situacao").getAllKeys("enviada"))) fotos.delete(caminho)
      await fim(limpeza)
      // O Chrome apaga os arquivos um instante depois, e só desconta o espaço liberado quando alguém pergunta.
      await new Promise((ok) => setTimeout(ok, 500))
      await navigator.storage?.estimate?.()
    }
  }
}

type Colunas = Record<string, unknown> & { id: string; fotos?: string[] }
type Mudanca = { [T in Gravavel]: { tabela: T; linha: Linha<T> } }[Gravavel]
type Fotos = { novas?: { caminho: string; bytes: ArrayBuffer }[]; removidas?: string[] }

async function lerParaEditar(tx: IDBTransaction, tabela: Gravavel, id: string) {
  const [registro, anterior] = await Promise.all([
    pedido<Colunas | undefined>(tx.objectStore(tabela).get(id)),
    pedido<Pendente | undefined>(tx.objectStore("pendentes").get(`${tabela}/${id}`)),
  ])
  if (anterior?.desfazer) throw new ConflitoDeRegistro("Aguarde a conexão para editar. A mudança foi descartada.")
  if (!registro) throw new ConflitoDeRegistro("Este registro foi apagado em outra aba.")
  return { registro, anterior }
}

export async function salvar<T extends Gravavel>(tabela: T, linha: Linha<T>, { novas = [], removidas = [] }: Fotos = {}, camposEditados?: string[]) {
  const a = exigirAberto()
  const antes = (estado.dados[tabela] as object[] as Colunas[]).find((l) => l.id === linha.id)
  const valores = linha as unknown as Colunas
  const mudou = camposEditados ?? Object.keys(valores).filter((k) => JSON.stringify(valores[k]) !== JSON.stringify(antes?.[k]))
  if (novas.length || removidas.length) mudou.push("fotos")
  if (antes && !mudou.length) return
  await gravar(a, [tabela], (tx) => {
    function escrever(registro: Colunas, anterior?: Pendente) {
      const nova = { ...registro }
      for (const k of mudou) if (k !== "fotos") nova[k] = valores[k]
      if (novas.length || removidas.length)
        nova.fotos = [...(registro.fotos ?? []).filter((c) => !removidas.includes(c)), ...novas.map((f) => f.caminho)]
      if (nova.fotos && nova.fotos.length > MAXIMO_DE_FOTOS)
        throw new ConflitoDeRegistro(`O registro já atingiu o limite de ${MAXIMO_DE_FOTOS} fotos. Remova uma foto para salvar.`)
      tx.objectStore(tabela).put(nova)
      if (perfilLocal(a.userId)) {
        for (const caminho of removidas) tx.objectStore("fotos").delete(caminho)
        for (const { caminho, bytes } of novas) tx.objectStore("fotos").put({ caminho, blob: bytes, situacao: "local" } satisfies FotoLocal)
        return
      }
      // Restaurado ou apagado, e ainda não enviado: o servidor precisa receber o registro inteiro.
      const inteiro = anterior && !anterior.campos
      const p = pendente(tabela, linha.id, "salvar", {
        ...(!inteiro && {
          novo: !antes || anterior?.novo,
          tentado: anterior?.tentado,
          campos: [...new Set([...(anterior?.campos ?? []), ...(antes ? mudou : [])])],
        }),
        removidas: [...(anterior?.removidas ?? []), ...removidas].filter((c) => !nova.fotos?.includes(c)),
      })
      tx.objectStore("pendentes").put(p)
      for (const { caminho, bytes } of novas) tx.objectStore("fotos").put({ caminho, blob: bytes, situacao: "enviar", dono: p.chave } satisfies FotoLocal)
    }
    if (!antes) return escrever(valores)
    return lerParaEditar(tx, tabela, linha.id).then(({ registro, anterior }) => escrever(registro, anterior))
  })
  await depoisDeGravar(a)
}

/** Grava vários registros novos de uma vez: entram todos ou nenhum. */
export async function salvarNovos(registros: (Mudanca & { novas?: Fotos["novas"] })[]) {
  const a = exigirAberto()
  const local = perfilLocal(a.userId)
  await gravar(a, [...new Set(registros.map((r) => r.tabela))], (tx) => {
    for (const { tabela, linha, novas = [] } of registros) {
      if (novas.length > MAXIMO_DE_FOTOS) throw new ConflitoDeRegistro(`O registro já atingiu o limite de ${MAXIMO_DE_FOTOS} fotos. Remova uma foto para salvar.`)
      const p = pendente(tabela, linha.id, "salvar", { novo: true, campos: [] })
      tx.objectStore(tabela).put(novas.length ? { ...linha, fotos: novas.map((f) => f.caminho) } : linha)
      if (!local) tx.objectStore("pendentes").put(p)
      for (const { caminho, bytes } of novas)
        tx.objectStore("fotos").put({ caminho, blob: bytes, ...(local ? { situacao: "local" } : { situacao: "enviar", dono: p.chave }) } satisfies FotoLocal)
    }
  })
  await depoisDeGravar(a)
}

/** Regrava registros inteiros, por cima do que houver no aparelho e no servidor. Só entra foto que algum registro usa. */
export async function restaurar(mudancas: Mudanca[], usuario: string, fotos = new Map<string, ArrayBuffer>()) {
  const a = exigirAberto()
  if (usuario !== a.userId) throw new Error("Este backup é de outra conta.")
  const local = perfilLocal(a.userId)
  await gravar(a, GRAVAVEIS, (tx) => {
    for (const { tabela, linha } of mudancas) {
      tx.objectStore(tabela).put(linha)
      const p = pendente(tabela, linha.id, "salvar")
      if (!local) tx.objectStore("pendentes").put(p)
      for (const caminho of (linha as { fotos?: string[] }).fotos ?? []) {
        const bytes = caminho.startsWith(`${a.userId}/`) ? fotos.get(caminho) : undefined
        if (bytes) tx.objectStore("fotos").put({ caminho, blob: bytes, ...(local ? { situacao: "local" } : { situacao: "enviar", dono: p.chave }) } satisfies FotoLocal)
      }
    }
  })
  await depoisDeGravar(a)
}

/** Copia para a conta aberta o que foi lançado sem conta neste aparelho, com as fotos. Repetir não duplica nem sobrescreve. */
export async function levarMeusRegistros() {
  const a = exigirAberto()
  const origem = await lerMeusRegistros()
  if (!origem || perfilLocal(a.userId)) return
  const { perfis: [perfil], fazendas } = estado.dados
  await gravar(a, GRAVAVEIS, (tx) => {
    for (const tabela of GRAVAVEIS) {
      const naConta = new Set((estado.dados[tabela] as { id: string }[]).map((l) => l.id))
      for (const { user_id: _dono, ...linha } of origem.linhas[tabela]) {
        if (naConta.has(linha.id)) continue
        const p = pendente(tabela, linha.id, "salvar", { novo: true, campos: [] })
        // Um backup restaurado cita fotos que não estão neste aparelho. Elas não têm o que enviar.
        const fotos = linha.fotos?.filter((c) => origem.fotos.get(c))
        const caminho = (c: string) => c.replace(PESSOAL.id, a.userId)
        tx.objectStore(tabela).put({ ...linha, ...(fotos && { fotos: fotos.map(caminho) }) })
        tx.objectStore("pendentes").put(p)
        for (const c of fotos ?? [])
          tx.objectStore("fotos").put({ caminho: caminho(c), blob: origem.fotos.get(c)!, situacao: "enviar", dono: p.chave } satisfies FotoLocal)
      }
    }
  })
  await marcarLevados(a.userId)
  // Conta nova: vale também o peso da saca que a pessoa já usava.
  if (perfil && origem.perfil && !fazendas.length && atual === a) await salvar("perfis", { ...perfil, peso_saca_kg: origem.perfil.peso_saca_kg })
  await depoisDeGravar(a)
}

export async function apagar<T extends Gravavel>(tabela: T, linha: Linha<T>) {
  const a = exigirAberto()
  await gravar(a, [tabela], async (tx) => {
    const { registro, anterior } = await lerParaEditar(tx, tabela, linha.id)
    const removidas = [...(anterior?.removidas ?? []), ...(registro.fotos ?? [])]
    tx.objectStore(tabela).delete(linha.id)
    if (perfilLocal(a.userId)) {
      for (const caminho of removidas) tx.objectStore("fotos").delete(caminho)
      return
    }
    tx.objectStore("pendentes").put(pendente(tabela, linha.id, "apagar", { removidas }))
  })
  await depoisDeGravar(a)
}

/** Desiste de uma mudança que o servidor recusou. O registro volta a ser o do servidor assim que houver internet. */
export async function descartar(p: Pendente) {
  const a = exigirAberto()
  const tx = a.db.transaction("pendentes", "readwrite")
  const loja = tx.objectStore("pendentes")
  const agora = await pedido<Pendente | undefined>(loja.get(p.chave))
  if (agora?.versao === p.versao) loja.put({ ...agora, desfazer: true } satisfies Pendente)
  await fim(tx)
  await mostrar(a)
  await sincronizar({ baixar: true })
}

/** Atualiza esta tela e as outras abas. */
async function mostrar(a: Aberto, comDados = true) {
  await recarregar(a, comDados)
  if (atual === a) a.canal.postMessage("mudou")
}

async function depoisDeGravar(a: Aberto) {
  await mostrar(a)
  void sincronizar()
}

// Envio e recebimento --------------------------------------------------------------

/** Interrompe a sincronização sem perder nada: a fila continua no aparelho. */
class Parada extends Error {
  readonly motivo: Estado["conexao"]
  constructor(motivo: Estado["conexao"]) {
    super(motivo)
    this.motivo = motivo
  }
}

type Falha = { message: string; code?: string } | null

function mensagemDaRecusa(erro: NonNullable<Falha>, acao?: Pendente["acao"]) {
  if (erro.message.includes("limite_do_plano")) return "Passou do limite do seu plano. Veja em Meu plano."
  if (erro.message.includes("conta_cheia")) return "O espaço da sua conta acabou. Apague registros ou fotos antigas para enviar este."
  if (erro.code === "23503" && acao === "apagar") return "Outro registro ainda depende deste. Apague o outro primeiro."
  if (erro.code === "23503") return "Depende de outro registro que ainda não foi enviado ou já foi apagado."
  if (erro.code === "42501") return "Este registro pertence a outra conta."
  return "Não deu para enviar este registro. Abra, confira os campos e salve de novo."
}

/** Devolve a mensagem de recusa, ou null se deu certo. Problema de conexão ou de login interrompe tudo. */
function conferirResposta(erro: Falha, status: number, acao?: Pendente["acao"]) {
  if (!erro) return null
  if (status === 401) throw new Parada("entrar")
  if (!status) throw new Parada("sem_conexao")
  if (status === 408 || status === 429 || status >= 500) throw new Parada("falha")
  return mensagemDaRecusa(erro, acao)
}

/** Uma sincronização por vez, também entre abas. Sem a API de travas (endereço sem HTTPS), vale só para esta aba. */
export const comTrava = (userId: string, acao: () => Promise<void>): Promise<void> =>
  navigator.locks ? navigator.locks.request(`milhogestor-${userId}`, acao) : acao()

/**
 * O login do navegador pode trocar de conta no meio do trabalho, até por outra aba. Conferir depois de cada
 * resposta, e antes de gravar, impede que dados de uma conta entrem na outra.
 */
async function conferirLogin(a: Aberto) {
  if (!navigator.onLine) throw new Parada("sem_conexao")
  const { data, error } = await supabase.auth.getSession()
  if (atual !== a) throw new Parada("falha")
  if (data.session?.user.id === a.userId) return
  throw new Parada(error && isAuthRetryableFetchError(error) ? "sem_conexao" : "entrar")
}

const lerPendentes = (a: Aberto) =>
  pedido<Pendente[]>(a.db.transaction("pendentes").objectStore("pendentes").getAll())

/** Primeiro o que foi salvo, dos pais para os filhos; depois o que foi apagado, dos filhos para os pais. */
const ordemDeEnvio = (p: Pendente) => (p.acao === "salvar" ? 1 : -1) * (GRAVAVEIS.indexOf(p.tabela) - 100)

const escolherColunas = (linha: Record<string, unknown>, campos: string[]) =>
  Object.fromEntries(campos.map((c) => [c, linha[c] ?? null]))

/** Se a resposta se perder, só uma edição posterior a esta primeira tentativa exige um PATCH. */
async function prepararCriacao(a: Aberto, p: Pendente) {
  const tx = a.db.transaction([p.tabela, "pendentes"], "readwrite")
  const fila = tx.objectStore("pendentes")
  const [atual, linha] = await Promise.all([
    pedido<Pendente | undefined>(fila.get(p.chave)),
    pedido(tx.objectStore(p.tabela).get(p.id)),
  ])
  if (atual?.versao !== p.versao || !linha) return
  fila.put({ ...p, tentado: true, campos: [] } satisfies Pendente)
  await fim(tx)
  return linha
}

async function enviarUm(a: Aberto, p: Pendente) {
  const tabela = supabase.from(p.tabela)
  let resposta
  if (p.acao === "apagar") resposta = await tabela.delete().eq("id", p.id)
  else {
    const primeira = p.novo && !p.tentado
    const linha = primeira ? await prepararCriacao(a, p) : await pedido(a.db.transaction(p.tabela).objectStore(p.tabela).get(p.id))
    if (!linha) return null // apagado durante o envio: a exclusão já está na fila
    const { criado_em: _criado, atualizado_em: _atualizado, ...resto } = linha // quem carimba as datas é o banco
    const inteira = p.tabela === "perfis" ? resto : { ...resto, user_id: a.userId }
    const enviarCampos = (campos: string[]) => tabela.update(escolherColunas(linha, campos)).eq("id", p.id).select("id")
    if (p.novo) {
      // A resposta de um envio anterior pode ter se perdido. Se o registro já está lá, talvez corrigido em outro
      // aparelho, ele fica como está e recebe só o que mudou neste.
      resposta = await tabela.upsert(inteira, { ignoreDuplicates: true }).select("id")
      if (!primeira && resposta.data?.length === 0 && p.campos?.length) resposta = await enviarCampos(p.campos)
    } else {
      if (p.campos) resposta = await enviarCampos(p.campos)
      // Registro restaurado, ou que outro aparelho apagou enquanto era editado neste.
      if (!resposta || resposta.data?.length === 0) resposta = await tabela.upsert(inteira)
    }
  }
  const recusa = conferirResposta(resposta.error, resposta.status, p.acao)
  await conferirLogin(a)
  const tx = a.db.transaction(["pendentes", "fotos"], "readwrite")
  const loja = tx.objectStore("pendentes")
  const agora = await pedido<Pendente | undefined>(loja.get(p.chave))
  if (agora?.versao === p.versao) {
    if (recusa) loja.put({ ...agora, erro: recusa })
    else {
      loja.delete(p.chave)
      for (const caminho of p.removidas ?? [])
        tx.objectStore("fotos").put({ caminho, blob: null, situacao: "apagar", dono: p.chave } satisfies FotoLocal)
    }
  }
  await fim(tx)
  return recusa
}

async function enviarFila(a: Aberto) {
  // A segunda passada repete só o que foi recusado: apagar uma fazenda pode abrir vaga no plano para a nova.
  let recusados: Set<string> | null = null
  for (let passada = 0; passada < 2; passada++) {
    const fila = (await lerPendentes(a)).filter((p) => !p.desfazer && (!recusados || recusados.has(p.chave)))
    fila.sort((x, y) => ordemDeEnvio(x) - ordemDeEnvio(y))
    recusados = new Set()
    // shortcut: um pedido por registro, agrupar por tabela se a fila passar de centenas
    for (const p of fila) if (await enviarUm(a, p)) recusados.add(p.chave)
    if (!recusados.size) break
  }
}

const LOJAS_DAS_FOTOS = ["fotos", "pendentes", "diario", "acompanhamentos", "despesas", "colheitas"]

/** Uma foto que falta enviar ou tirar do servidor, e o registro dela: se ainda a usa e se tem mudança esperando envio. */
async function fotoComRegistro(tx: IDBTransaction, caminho: string) {
  const foto = await pedido<FotoLocal | undefined>(tx.objectStore("fotos").get(caminho))
  if (!foto?.dono || foto.situacao === "enviada") return
  const [tabela, id] = foto.dono.split("/")
  const registro = await pedido<Colunas | undefined>(tx.objectStore(tabela).get(id))
  const naFila = await pedido<Pendente | undefined>(tx.objectStore("pendentes").get(foto.dono))
  return { foto, usada: Boolean(registro?.fotos?.includes(caminho)), espera: Boolean(naFila) }
}

/** Devolve false se alguma foto foi recusada. */
async function enviarFotos(a: Aberto) {
  const pasta = supabase.storage.from("fotos")
  let todas = true
  const aceita = async (error: Falha) => {
    // O armazenamento do Supabase responde 400 para quase tudo; o código de verdade vem em statusCode.
    const { statusCode = "", status = 0 } = (error ?? {}) as { statusCode?: string; status?: number }
    const recusa = conferirResposta(error, /^[1-5]\d\d$/.test(statusCode) ? Number(statusCode) : status)
    await conferirLogin(a)
    if (recusa) todas = false
    return !recusa
  }
  const caminhos: IDBValidKey[] = []
  for (const situacao of ["enviar", "apagar"])
    caminhos.push(...(await pedido(a.db.transaction("fotos").objectStore("fotos").index("situacao").getAllKeys(situacao))))
  for (const caminho of caminhos as string[]) {
    // Lido na hora de cada foto: o registro pode ter mudado enquanto a anterior subia.
    const agora = await fotoComRegistro(a.db.transaction(LOJAS_DAS_FOTOS), caminho)
    if (!agora || agora.espera) continue
    const { foto, usada } = agora
    const subir = usada && foto.situacao === "enviar"
    if (subir && !(await aceita((await pasta.upload(caminho, await fotoJpeg(foto.blob!).arrayBuffer(), { contentType: "image/jpeg", upsert: true })).error))) continue
    if (!usada && !(await aceita((await pasta.remove([caminho])).error))) continue
    const concluir = async (guardar: boolean) => {
      const tx = a.db.transaction(LOJAS_DAS_FOTOS, "readwrite")
      const depois = await fotoComRegistro(tx, caminho)
      // Se o registro mudou no meio, a sincronização que essa mudança pediu resolve.
      if (depois?.usada === usada) {
        if (guardar) tx.objectStore("fotos").put({ ...foto, situacao: "enviada" } satisfies FotoLocal)
        else tx.objectStore("fotos").delete(caminho)
      }
      await fim(tx)
    }
    // Regravar a foto ocupa espaço. Sem ele, a cópia do aparelho sai: a foto já está no servidor.
    await concluir(subir).catch((e) => {
      if (!semEspaco(e)) throw e
      return concluir(false)
    })
  }
  return todas
}

const PAGINA = 1000 // limite padrão de linhas por resposta do Supabase

type Carimbos = Partial<Record<string, string>>

/** Baixa só as tabelas que mudaram desde a última vez, e cada uma inteira: assim o que foi apagado em outro aparelho também some. */
async function baixar(a: Aberto) {
  // Lido antes das tabelas: se algo mudar no meio, o carimbo guardado fica velho e a próxima vez baixa de novo.
  const resposta = await supabase.rpc("carimbos")
  // Servidor sem essa função, ou resposta estranha: baixa tudo, como antes.
  const carimbos: Carimbos = resposta.error || typeof resposta.data !== "object" ? {} : (resposta.data ?? {})
  const inicio = a.db.transaction(["meta", "pendentes"])
  const [guardados, filaAntes] = await Promise.all([
    pedido<Carimbos | undefined>(inicio.objectStore("meta").get("carimbos")),
    pedido<Pendente[]>(inicio.objectStore("pendentes").getAll()),
  ])
  const iguais = new Set(TABELAS.filter((t) => carimbos[t] && carimbos[t] === guardados?.[t] && !filaAntes.some((p) => p.tabela === t && p.desfazer)))
  const recebidas = await Promise.all(
    TABELAS.map(async (t) => {
      if (iguais.has(t)) return null
      const linhas: { id: string }[] = []
      for (;;) {
        const r = await supabase.from(t).select("*").order("id").range(linhas.length, linhas.length + PAGINA - 1)
        if (conferirResposta(r.error, r.status)) throw new Parada("falha")
        linhas.push(...r.data!)
        if (r.data!.length < PAGINA) return linhas
      }
    })
  )
  await conferirLogin(a)
  const tx = a.db.transaction([...TABELAS, "pendentes", "meta"], "readwrite")
  const naFila = new Map<string, Pendente>()
  for (const p of await pedido<Pendente[]>(tx.objectStore("pendentes").getAll())) {
    // A pessoa descartou durante o recebimento: esta tabela só volta ao que está no servidor na próxima vez.
    if (p.desfazer && iguais.has(p.tabela)) continue
    if (p.desfazer) tx.objectStore("pendentes").delete(p.chave)
    else naFila.set(p.chave, p)
  }
  // Leia apenas os registros pendentes antes de iniciar o lote de gravações. Intercalar
  // milhares de put() com getAll() pode travar a atualização no WebKit.
  const salvar = [...naFila.values()].filter((p) => p.acao === "salvar")
  const locais = await Promise.all(salvar.map((p) => pedido<Colunas>(tx.objectStore(p.tabela).get(p.id))))
  for (const [i, t] of TABELAS.entries()) {
    const novas = recebidas[i]
    if (!novas) continue
    const loja = tx.objectStore(t)
    const linhas = new Map(novas.map((l) => [l.id, l]))
    for (const p of naFila.values()) if (p.tabela === t && p.acao === "apagar") linhas.delete(p.id)
    // O que está na fila de envio vale mais do que a cópia do servidor.
    for (const [j, p] of salvar.entries()) {
      if (p.tabela !== t) continue
      const servidor = linhas.get(p.id)
      linhas.set(p.id, servidor && p.campos ? { ...servidor, ...escolherColunas(locais[j], p.campos) } : locais[j])
    }
    loja.clear()
    for (const linha of linhas.values()) loja.put(linha)
  }
  tx.objectStore("meta").put(new Date().toISOString(), "atualizadoEm")
  tx.objectStore("meta").put(carimbos, "carimbos")
  await fim(tx)
}

let rodada: Promise<void> | null = null
let pedidaDeNovo: { baixar: boolean; entrou: boolean } | null = null

/** Envia a fila e, se pedido, atualiza os dados do servidor. Uma por vez, também entre abas. */
export function sincronizar({ baixar: comDados = false, entrou = false } = {}): Promise<void> {
  if (perfilLocal(atual?.userId)) return Promise.resolve()
  if (rodada) {
    pedidaDeNovo = { baixar: comDados || Boolean(pedidaDeNovo?.baixar), entrou: entrou || Boolean(pedidaDeNovo?.entrou) }
    return rodada
  }
  const a = atual
  if (!a) return Promise.resolve()
  clearTimeout(tentativa)
  // Mesmo que outro envio antecipe a próxima tentativa, só um recebimento completo atende ao pedido.
  a.faltaBaixar ||= comDados || !estado.atualizadoEm
  definir({ sincronizando: true })

  const trabalho = async () => {
    await conferirLogin(a)
    await enviarFila(a)
    if (a.faltaBaixar || (await lerPendentes(a)).some((p) => p.desfazer)) {
      await baixar(a)
      await mostrar(a)
      a.faltaBaixar = false
    }
    // Por último, quando os registros descartados já voltaram ao que está no servidor.
    if (!(await enviarFotos(a))) throw new Parada("falha")
  }
  // Ao abrir outra aba, detecte a sessão vencida mesmo se um envio estiver preso na primeira.
  // O trabalho confere a conta de novo depois de obter a trava, antes de acessar qualquer registro.
  const antesDaTrava = comDados && navigator.locks ? conferirLogin(a) : Promise.resolve()
  rodada = antesDaTrava
    .then(() => comTrava(a.userId, trabalho))
    .then(
      () => "ok" as const,
      (e) => {
        if (e instanceof Parada) return e.motivo
        console.error(e)
        return "falha" as const
      }
    )
    .then(async (conexao) => {
      if (atual === a) {
        try {
          await mostrar(a, false)
        } catch (erro) {
          if (atual === a) {
            console.error(erro)
            conexao = "falha"
          }
        }
      }
      rodada = null
      const proxima = pedidaDeNovo
      pedidaDeNovo = null
      if (atual !== a) return atual ? sincronizar({ baixar: true }) : undefined // trocou de conta no meio
      // A queda da rede não resolve uma sessão vencida nem deve fechar o formulário de reentrada.
      if (conexao === "sem_conexao" && estado.conexao === "entrar") conexao = "entrar"
      // A rodada que acabou pode ter usado o acesso vencido de antes do login.
      if (proxima && (conexao !== "entrar" || proxima.entrou) && navigator.onLine) return sincronizar(proxima)
      definir({ conexao, sincronizando: false })
      const falta = estado.pendentes.length + estado.fotosPendentes > 0 || a.faltaBaixar || proxima?.baixar
      if (falta && (conexao === "sem_conexao" || conexao === "falha"))
        tentativa = setTimeout(() => void sincronizar({ baixar: proxima?.baixar }), 30_000)
    })
  return rodada
}

window.addEventListener("online", () => void sincronizar({ baixar: true }))
window.addEventListener("offline", () => {
  if (atual && !estado.local && estado.conexao !== "entrar") definir({ conexao: "sem_conexao" })
})
document.addEventListener("visibilitychange", () => {
  if (document.visibilityState !== "visible" || !atual) return
  const parado = Date.now() - Date.parse(estado.atualizadoEm ?? "1970-01-01")
  void sincronizar({ baixar: parado > 5 * 60_000 })
})

// Fotos ------------------------------------------------------------------------------

/** Foto guardada no aparelho; se não estiver, busca no servidor e guarda. */
export async function lerFoto(caminho: string): Promise<Blob | null> {
  const a = exigirAberto()
  const local = await pedido<FotoLocal | undefined>(a.db.transaction("fotos").objectStore("fotos").get(caminho))
  if (local) return local.blob && fotoJpeg(local.blob)
  if (perfilLocal(a.userId)) return null
  const { data } = await supabase.storage.from("fotos").download(caminho)
  const bytes = await data?.arrayBuffer()
  if (bytes && atual === a) {
    // shortcut: guarda toda foto vista, criar um limite se o espaço do celular virar reclamação
    const tx = a.db.transaction("fotos", "readwrite")
    tx.objectStore("fotos").put({ caminho, blob: bytes, situacao: "enviada" } satisfies FotoLocal)
    await fim(tx).catch(console.warn) // aparelho sem espaço: mostra a foto mesmo sem guardar
  }
  return data
}
