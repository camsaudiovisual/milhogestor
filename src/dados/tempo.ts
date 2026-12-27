import { useEffect, useSyncExternalStore } from "react"
import { hoje } from "@/dominio/formato"
import { acharMunicipio, arredondar, enderecoDaBusca, enderecoDaPrevisao, lerPrevisao, semAcento } from "@/dominio/tempo"
import type { Lugar, Previsao } from "@/dominio/tempo"
import type { Fazenda } from "@/dominio/tipos"
import { EXEMPLO } from "./android"
import { useConta } from "./conta"

// A previsão é uma ajuda: nenhuma falha daqui atrapalha um registro. A última fica no aparelho, para valer sem internet.

type Guardado = { lugares: Record<string, Lugar>; previsoes: Record<string, Previsao>; /** Só existe se a pessoa tocou em "Usar minha localização". */ aqui: Lugar | null; /** A pessoa já respondeu se quer usar a localização. */ perguntou?: boolean }
type Falha = "sem_internet" | "nao_encontrado" | "falha"

const MEIA_HORA = 1_800_000
const CINCO_MINUTOS = 300_000
const AQUI = "aqui"
const VAZIO: Guardado = { lugares: {}, previsoes: {}, aqui: null }

let dono = ""
let guardado = VAZIO
let falhas: Record<string, Falha> = {}
let buscando = new Set<string>()
let versao = 0
const ouvintes = new Set<() => void>()
const avisar = () => {
  versao++
  ouvintes.forEach((f) => f())
}
const assinar = (f: () => void) => {
  ouvintes.add(f)
  return () => void ouvintes.delete(f)
}

// Com o código da pessoa na chave, sair da conta apaga a previsão e a localização junto.
const chaveDe = (userId: string) => `milhogestor-tempo-${userId}`
function abrir(userId: string) {
  if (dono === userId) return
  dono = userId
  falhas = {}
  buscando = new Set()
  guardado = VAZIO
  try {
    const salvo = JSON.parse(localStorage.getItem(chaveDe(userId)) ?? "null")
    if (salvo?.lugares && salvo.previsoes) guardado = salvo
  } catch {
    localStorage.removeItem(chaveDe(userId))
  }
}
/** Ao sair da conta: uma resposta que ainda esteja vindo não é mais guardada. */
export function fecharTempo() {
  dono = ""
  guardado = VAZIO
}
function guardar(novo: Partial<Guardado>) {
  guardado = { ...guardado, ...novo }
  try {
    localStorage.setItem(chaveDe(dono), JSON.stringify(guardado))
  } catch (e) {
    console.warn("Previsão não guardada.", e)
  }
}

async function ler(endereco: string): Promise<unknown> {
  const r = await fetch(endereco, { credentials: "omit", referrerPolicy: "no-referrer", signal: AbortSignal.timeout(15_000) })
  if (!r.ok) throw new Error(`Previsão respondeu ${r.status}`)
  return r.json()
}

const chaveDaFazenda = (f: Pick<Fazenda, "municipio" | "uf">) => `${semAcento(f.municipio)}/${f.uf}`

async function buscar(chave: string, fazenda: Pick<Fazenda, "municipio" | "uf">, forcar = false) {
  const antes = guardado.previsoes[chave]
  if (buscando.has(chave) || (!forcar && antes && Date.now() - Date.parse(antes.buscadaEm) < MEIA_HORA)) return
  if (!navigator.onLine) {
    falhas = { ...falhas, [chave]: "sem_internet" }
    return avisar()
  }
  const [userId, emCurso] = [dono, buscando]
  emCurso.add(chave)
  avisar()
  let falha: Falha | undefined
  try {
    let lugar = chave === AQUI ? guardado.aqui : guardado.lugares[chave]
    if (!lugar) {
      lugar = acharMunicipio(await ler(enderecoDaBusca(fazenda.municipio)), fazenda.municipio, fazenda.uf)
      if (lugar && dono === userId) guardar({ lugares: { ...guardado.lugares, [chave]: lugar } })
    }
    if (!lugar) falha = "nao_encontrado"
    else {
      const previsao = lerPrevisao(await ler(enderecoDaPrevisao(lugar)), new Date().toISOString())
      if (!previsao) throw new Error("Previsão em formato desconhecido")
      // Trocou de conta ou de lugar enquanto a resposta vinha.
      if (dono === userId && (chave !== AQUI || guardado.aqui === lugar)) guardar({ previsoes: { ...guardado.previsoes, [chave]: previsao } })
    }
  } catch (e) {
    console.warn("Previsão do tempo não encontrada.", e)
    falha = "falha"
  }
  emCurso.delete(chave)
  if (dono !== userId) return
  const { [chave]: _antiga, ...outras } = falhas
  falhas = falha ? { ...outras, [chave]: falha } : outras
  avisar()
}

/** Pede a localização uma vez. Só é chamada pelo toque da pessoa. Se ela negar, tudo continua pelo município. */
export async function usarMinhaLocalizacao(fazenda: Pick<Fazenda, "municipio" | "uf">) {
  const userId = dono
  const posicao = await new Promise<GeolocationPosition>((ok, erro) => {
    if (!navigator.geolocation) return erro(new Error("Sem localização"))
    navigator.geolocation.getCurrentPosition(ok, erro, { timeout: 20_000 })
  }).catch((e: { code?: number }) => {
    if (dono === userId) dispensarLocalizacao()
    throw new Error(e.code === 1 ? "A localização não foi liberada. A previsão continua pelo município da fazenda." : "O aparelho não achou sua localização. A previsão continua pelo município da fazenda.")
  })
  if (dono !== userId) return
  const { [AQUI]: _velha, ...previsoes } = guardado.previsoes
  guardar({ aqui: arredondar({ lat: posicao.coords.latitude, lon: posicao.coords.longitude }), previsoes, perguntou: true })
  await buscar(AQUI, fazenda, true)
}

export function dispensarLocalizacao() {
  guardar({ perguntou: true })
  avisar()
}

export function usarMunicipio() {
  const { [AQUI]: _apagada, ...previsoes } = guardado.previsoes
  guardar({ aqui: null, previsoes, perguntou: true })
  avisar()
}

/** Previsão do lugar escolhido pela pessoa ou do município da fazenda. Para decidir sobre um talhão, só vale a da fazenda dele. */
export function usePrevisao(fazenda: Fazenda | null | undefined, soDaFazenda = false) {
  const { usuario } = useConta()
  if (usuario) abrir(usuario.id)
  useSyncExternalStore(assinar, () => versao)
  const aqui = !soDaFazenda && guardado.aqui != null
  const chave = aqui ? AQUI : fazenda ? chaveDaFazenda(fazenda) : ""
  const municipio = fazenda?.municipio
  const uf = fazenda?.uf
  useEffect(() => {
    if (!municipio || !uf || !chave) return
    const atualizar = () => void (document.visibilityState === "visible" && buscar(chave, { municipio, uf }))
    atualizar()
    // Com a tela aberta, tenta de novo depois de uma falha e troca a previsão que passou de meia hora.
    const relogio = setInterval(atualizar, CINCO_MINUTOS)
    window.addEventListener("online", atualizar)
    document.addEventListener("visibilitychange", atualizar)
    return () => {
      clearInterval(relogio)
      window.removeEventListener("online", atualizar)
      document.removeEventListener("visibilitychange", atualizar)
    }
  }, [chave, municipio, uf])
  const salva = guardado.previsoes[chave]
  // Os dias que já passaram saem. Se todos passaram, não há previsão.
  const dias = salva?.dias.filter((d) => d.data >= hoje()) ?? []
  return {
    previsao: dias.length ? { ...salva, dias } : null,
    falha: falhas[chave] ?? null,
    buscando: buscando.has(chave),
    local: aqui ? "Sua localização" : fazenda ? `${fazenda.municipio}, ${fazenda.uf}` : "",
    pelaLocalizacao: aqui,
    perguntarLocalizacao: !!fazenda && usuario?.id !== EXEMPLO.id && !guardado.aqui && !guardado.perguntou && "geolocation" in navigator,
    atualizar: () => municipio && uf && void buscar(chave, { municipio, uf }, true),
  }
}

/** O que se mede agora só serve para decidir agora. */
export const ehAtual = (p: Previsao) => Date.now() - Date.parse(p.buscadaEm) < 4 * MEIA_HORA
