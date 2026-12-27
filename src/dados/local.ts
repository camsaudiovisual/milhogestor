import type { Dados, Tabela } from "@/dominio/tipos"

/** Tabelas que o produtor grava, na ordem em que uma depende da outra. */
export const GRAVAVEIS = [
  "perfis",
  "fazendas",
  "safras",
  "insumos",
  "talhoes",
  "plantios",
  "diario",
  "despesas",
  "acompanhamentos",
  "colheitas",
  "vendas",
] as const
export const TABELAS = [...GRAVAVEIS, "planos", "assinaturas", "pagamentos"] as const

export type Gravavel = (typeof GRAVAVEIS)[number]
export type Linha<T extends Tabela> = Dados[T][number]

/** Mudança feita no aparelho que o servidor ainda não confirmou. */
export type Pendente = {
  chave: string
  tabela: Gravavel
  id: string
  acao: "salvar" | "apagar"
  /** Criado neste aparelho, e o servidor ainda não confirmou. */
  novo?: boolean
  /** A primeira tentativa já começou. Só edições feitas depois dela podem precisar de outro envio. */
  tentado?: boolean
  /** Colunas mudadas depois que o registro foi criado: só elas são enviadas. Sem a lista, o registro inteiro vai por cima. */
  campos?: string[]
  /** Fotos que o registro deixou de usar. Só saem do servidor depois que ele for aceito. */
  removidas?: string[]
  /** Muda a cada edição: se mudou durante o envio, a mudança nova continua na fila. */
  versao: string
  erro?: string
  /** A pessoa desistiu da mudança: a próxima atualização traz de volta a versão do servidor. */
  desfazer?: true
}

/** "dono" é a chave do registro na fila: a foto espera ele ser aceito, e só sobe se ele ainda a usar. */
// Guarde os bytes do JPEG. Alguns navegadores recusam Blob no IndexedDB em janelas privadas.
export type FotoLocal = { caminho: string; blob: ArrayBuffer | Blob | null; situacao: "enviar" | "enviada" | "apagar" | "local"; dono?: string }
export const fotoJpeg = (dados: ArrayBuffer | Blob) => new Blob([dados], { type: "image/jpeg" })
export const MAXIMO_DE_FOTOS = 6

/** Colunas criadas depois. Registros antigos, do aparelho ou de um backup, não têm e valem isto. */
const PADROES: { [T in Gravavel]?: Partial<Linha<T>> } = {
  despesas: { pago: true, vencimento: null, sacas: null, fotos: [] },
  acompanhamentos: { outras_ocorrencias: [] },
  colheitas: { fotos: [] },
}
export const comPadroes = <T extends Tabela>(tabela: T, linhas: Linha<T>[]): Linha<T>[] => {
  const padrao = PADROES[tabela as Gravavel]
  return padrao ? linhas.map((l) => ({ ...padrao, ...l })) : linhas
}
export class ConflitoDeRegistro extends Error {}

const nomeDoBanco = (userId: string) => `milhogestor-${userId}`

export const pedido = <T>(r: IDBRequest<T>) =>
  new Promise<T>((ok, erro) => {
    r.onsuccess = () => ok(r.result)
    r.onerror = () => erro(r.error)
  })

export const fim = (tx: IDBTransaction) =>
  new Promise<void>((ok, erro) => {
    tx.oncomplete = () => ok()
    tx.onerror = (evento) => erro((evento.target as IDBRequest).error ?? tx.error ?? new Error("Falha de gravação"))
    tx.onabort = () => erro(tx.error ?? new Error("Gravação interrompida"))
    tx.commit() // sem esperar a resposta de cada gravação, para valer mesmo se o app for fechado agora
  })

export async function abrirBanco(userId: string) {
  const abertura = indexedDB.open(nomeDoBanco(userId), 2)
  abertura.onupgradeneeded = () => {
    const db = abertura.result
    // Quem já usava o app ganha só as tabelas que faltam. Nada do que está guardado é mexido.
    for (const t of TABELAS) if (!db.objectStoreNames.contains(t)) db.createObjectStore(t, { keyPath: "id" })
    if (db.objectStoreNames.contains("meta")) return
    db.createObjectStore("pendentes", { keyPath: "chave" })
    db.createObjectStore("fotos", { keyPath: "caminho" }).createIndex("situacao", "situacao")
    db.createObjectStore("meta")
  }
  const db = await pedido(abertura)
  db.onversionchange = () => db.close() // deixa outra aba apagar o banco ao sair da conta
  return db
}

export const apagarBanco = (userId: string) => pedido(indexedDB.deleteDatabase(nomeDoBanco(userId)))

/** crypto.randomUUID só existe em HTTPS; getRandomValues existe sempre. */
export const novoId = (): string =>
  crypto.randomUUID?.() ??
  "10000000-1000-4000-8000-100000000000".replace(/[018]/g, (c) =>
    (Number(c) ^ (crypto.getRandomValues(new Uint8Array(1))[0] & (15 >> (Number(c) / 4)))).toString(16)
  )
