import type { Dados } from "@/dominio/tipos"
import { restaurar } from "./armazem"
import { GRAVAVEIS } from "./local"

const FORMATO = "milhogestor-backup-1"
const COM_FOTOS = new Set<string>(["diario", "acompanhamentos"])
const ID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/

export const criarBackup = (dados: Dados, usuario: string) =>
  new Blob(
    [JSON.stringify({ formato: FORMATO, usuario, criadoEm: new Date().toISOString(), dados: Object.fromEntries(GRAVAVEIS.map((t) => [t, dados[t]])) }, null, 1)],
    { type: "application/json" }
  )

/** Regrava os registros do arquivo por cima dos atuais. O que não está no arquivo continua como está. */
export function prepararRestauracao(texto: string, usuario: string) {
  let arquivo
  try {
    arquivo = JSON.parse(texto)
  } catch {
    throw new Error("Este arquivo não é um backup do MilhoGestor.")
  }
  if (arquivo?.formato !== FORMATO) throw new Error("Este arquivo não é um backup do MilhoGestor.")
  if (arquivo.usuario !== usuario) throw new Error("Este backup é de outra conta.")
  const inteiro = GRAVAVEIS.every((tabela) => {
    const linhas: unknown = arquivo.dados?.[tabela]
    return (
      Array.isArray(linhas) &&
      new Set(linhas.map((l) => l?.id)).size === linhas.length &&
      linhas.every((l) => ID.test(l?.id) && (tabela !== "perfis" || l.id === usuario) && (!l.user_id || l.user_id === usuario) && (!COM_FOTOS.has(tabela) || Array.isArray(l.fotos)))
    )
  })
  if (!inteiro) throw new Error("Este arquivo foi alterado. Use o backup do jeito que foi baixado.")
  const mudancas = GRAVAVEIS.flatMap((tabela) => (arquivo.dados[tabela] as { id: string }[]).map((linha) => ({ tabela, linha })))
  return {
    total: mudancas.length,
    aplicar: () => restaurar(mudancas as unknown as Parameters<typeof restaurar>[0], usuario),
  }
}
