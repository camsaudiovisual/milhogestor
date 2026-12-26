import { SEM_CONTA } from "@/lib/android"
import type { Perfil, Plano } from "@/dominio/tipos"
import { fim, pedido, TABELAS } from "./local"

// Identificadores fixos permitem restaurar um backup do mesmo perfil em outro celular.
// Não representam logins nem dão acesso à nuvem.
export const PESSOAL = { id: "41493a78-93af-4456-8622-a3bf49d6665f", email: "Meus registros" }
export const EXEMPLO = { id: "3b831ee2-daf7-4c63-842a-5fe5b62ff730", email: "Fazenda de exemplo" }

/** Perfil sem conta, que só existe neste aparelho: nada dele é enviado, e sair não o apaga. */
export const perfilLocal = (id: string | undefined) => SEM_CONTA && (id === PESSOAL.id || id === EXEMPLO.id)

export async function prepararAparelho(db: IDBDatabase, id: string) {
  if (id !== PESSOAL.id && id !== EXEMPLO.id) throw new Error("Perfil local inválido.")
  if (await pedido(db.transaction("meta").objectStore("meta").get("atualizadoEm"))) return
  const exemplo = id === EXEMPLO.id ? (await import("./exemplo.json")).default : null
  const tx = db.transaction([...TABELAS, "meta"], "readwrite", { durability: "strict" })
  // Dois inícios simultâneos não podem sobrescrever um perfil já aberto.
  if (await pedido(tx.objectStore("meta").get("atualizadoEm"))) return
  tx.objectStore("perfis").add({
    id, nome: exemplo ? "João Batista" : "Produtor", telefone: null, peso_saca_kg: 60,
    termos_aceitos_em: null, termos_versao: null,
  } satisfies Perfil)
  tx.objectStore("planos").add({
    id: "basico", nome: "Local", ordem: 1, max_fazendas: null, max_talhoes: null, preco_mensal: null,
  } satisfies Plano)
  if (exemplo) {
    for (const [tabela, linhas] of Object.entries(exemplo))
      for (const linha of linhas) tx.objectStore(tabela).add(linha)
  }
  tx.objectStore("meta").put(new Date().toISOString(), "atualizadoEm")
  await fim(tx)
}
