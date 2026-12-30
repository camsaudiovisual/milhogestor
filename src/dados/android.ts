import type { Perfil, Plano } from "@/dominio/tipos"
import { abrirBanco, fim, GRAVAVEIS, pedido, TABELAS } from "./local"
import type { FotoLocal, Gravavel } from "./local"

// Identificadores fixos permitem restaurar um backup do mesmo perfil em outro celular.
// Não representam logins nem dão acesso à nuvem.
export const PESSOAL = { id: "41493a78-93af-4456-8622-a3bf49d6665f", email: "Meus registros" }
export const EXEMPLO = { id: "3b831ee2-daf7-4c63-842a-5fe5b62ff730", email: "Fazenda de exemplo" }

/** Perfil sem conta, que só existe neste aparelho: nada dele é enviado, e sair não o apaga. */
export const perfilLocal = (id: string | undefined) => id === PESSOAL.id || id === EXEMPLO.id

export async function prepararAparelho(db: IDBDatabase, id: string) {
  if (id !== PESSOAL.id && id !== EXEMPLO.id) throw new Error("Perfil local inválido.")
  const leitura = db.transaction(["meta", "fazendas"])
  const [atualizadoEm, fazendas] = await Promise.all([
    pedido(leitura.objectStore("meta").get("atualizadoEm")),
    pedido<number>(leitura.objectStore("fazendas").count()),
  ])
  if (atualizadoEm && (id !== EXEMPLO.id || fazendas > 0)) return
  const exemplo = id === EXEMPLO.id ? (await import("./exemplo.json")).default : null
  const tx = db.transaction([...TABELAS, "meta"], "readwrite", { durability: "strict" })
  // Dois inícios simultâneos não podem sobrescrever um perfil já aberto.
  const [jaAtualizado, jaComFazendas] = await Promise.all([
    pedido(tx.objectStore("meta").get("atualizadoEm")),
    pedido<number>(tx.objectStore("fazendas").count()),
  ])
  if (jaAtualizado && (id !== EXEMPLO.id || jaComFazendas > 0)) return
  if (exemplo) {
    for (const tabela of TABELAS) tx.objectStore(tabela).clear()
  }
  tx.objectStore("perfis").put({
    id, nome: exemplo ? "João Batista" : "Produtor", telefone: null, peso_saca_kg: 60,
    termos_aceitos_em: null, termos_versao: null,
  } satisfies Perfil)
  tx.objectStore("planos").put({
    id: "basico", nome: "Local", ordem: 1, max_fazendas: null, max_talhoes: null, preco_mensal: null,
  } satisfies Plano)
  if (exemplo) {
    for (const [tabela, linhas] of Object.entries(exemplo))
      for (const linha of linhas) tx.objectStore(tabela).put(linha)
  }
  tx.objectStore("meta").put(new Date().toISOString(), "atualizadoEm")
  await fim(tx)
}

const LEVADO = "levadoParaConta"
type Registro = { id: string; user_id?: string; fotos?: string[] }

/** O que está em Meus registros e ainda não foi copiado para uma conta. */
export async function lerMeusRegistros() {
  const db = await abrirBanco(PESSOAL.id)
  try {
    const tx = db.transaction([...GRAVAVEIS, "fotos", "meta"])
    const [levado, fotos, ...tabelas] = await Promise.all([
      pedido<string | undefined>(tx.objectStore("meta").get(LEVADO)),
      pedido<FotoLocal[]>(tx.objectStore("fotos").getAll()),
      ...GRAVAVEIS.map((t) => pedido<Registro[]>(tx.objectStore(t).getAll())),
    ])
    if (levado) return null
    const linhas = Object.fromEntries(GRAVAVEIS.map((t, i) => [t, tabelas[i]])) as Record<Gravavel, Registro[]>
    const perfil = linhas.perfis[0] as Perfil | undefined
    linhas.perfis = []
    return { linhas, perfil, fotos: new Map(fotos.map((f) => [f.caminho, f.blob])), total: Object.values(linhas).flat().length }
  } finally {
    db.close()
  }
}

/** Uma vez só: o mesmo registro não pode pertencer a duas contas. */
export async function marcarLevados(userId: string) {
  const db = await abrirBanco(PESSOAL.id)
  try {
    const tx = db.transaction("meta", "readwrite", { durability: "strict" })
    tx.objectStore("meta").put(userId, LEVADO)
    await fim(tx)
  } finally {
    db.close()
  }
}
