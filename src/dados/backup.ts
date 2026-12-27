import type { Dados } from "@/dominio/tipos"
import { ANDROID } from "@/lib/android"
import { criarZip, lerZip } from "@/lib/zip"
import type { Arquivo } from "@/lib/zip"
import { lerFoto, restaurar } from "./armazem"
import { GRAVAVEIS } from "./local"

const FORMATO = "milhogestor-backup-1"
/** As que sempre tiveram fotos. Em despesas e colheitas, a coluna falta nos backups antigos. */
const COM_FOTOS = new Set<string>(["diario", "acompanhamentos"])
const ID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/

export const criarBackup = (dados: Dados, usuario: string) =>
  new Blob(
    [JSON.stringify({ formato: FORMATO, usuario, criadoEm: new Date().toISOString(), dados: Object.fromEntries(GRAVAVEIS.map((t) => [t, dados[t]])) }, null, 1)],
    { type: "application/json" }
  )

const REGISTROS = "milhogestor.json"
/** A ponte com o Android passa até 24 MB por vez. No navegador, vai tudo em um arquivo. */
const LIMITE = ANDROID ? 22_000_000 : Infinity

/** Cada parte tem todos os registros e uma porção das fotos: qualquer uma restaura sozinha, e todas juntas trazem tudo. */
export async function criarBackupComFotos(dados: Dados, usuario: string) {
  const registros: Arquivo = { nome: REGISTROS, dados: new Uint8Array(await criarBackup(dados, usuario).arrayBuffer()) }
  const caminhos = [...new Set(GRAVAVEIS.flatMap((t) => (dados[t] as { fotos?: string[] }[]).flatMap((l) => l.fotos ?? [])))]
  const partes: Arquivo[][] = [[registros]]
  let tamanho = registros.dados.length
  let faltaram = 0
  for (const caminho of caminhos) {
    const foto = await lerFoto(caminho).catch(() => null)
    if (!foto) {
      faltaram++
      continue
    }
    const bytes = new Uint8Array(await foto.arrayBuffer())
    if (tamanho + bytes.length > LIMITE && partes[partes.length - 1].length > 1) {
      partes.push([registros])
      tamanho = registros.dados.length
    }
    partes[partes.length - 1].push({ nome: `fotos/${caminho}`, dados: bytes })
    tamanho += bytes.length + 200 // cabeçalhos do zip
  }
  return { partes: partes.map(criarZip), faltaram }
}

/** Separa os registros das fotos. O backup sem fotos é só o JSON. */
async function abrirArquivo(arquivo: File) {
  const bytes = await arquivo.arrayBuffer()
  const inicio = new Uint8Array(bytes, 0, Math.min(2, bytes.byteLength))
  if (inicio[0] !== 0x50 || inicio[1] !== 0x4b) return { texto: new TextDecoder().decode(bytes), fotos: new Map<string, ArrayBuffer>() }
  let conteudo
  try {
    conteudo = lerZip(bytes)
  } catch {
    throw new Error("Este arquivo foi alterado. Use o backup do jeito que foi baixado.")
  }
  const registros = conteudo.get(REGISTROS)
  const fotos = new Map([...conteudo].filter(([nome, b]) => nome.startsWith("fotos/") && b[0] === 0xff && b[1] === 0xd8).map(([nome, b]) => [nome.slice(6), b.slice().buffer]))
  return { texto: registros ? new TextDecoder().decode(registros) : "", fotos }
}

/** Regrava os registros do arquivo por cima dos atuais. O que não está no arquivo continua como está. */
export async function prepararRestauracao(origem: File, usuario: string) {
  const { texto, fotos } = await abrirArquivo(origem)
  let arquivo
  try {
    arquivo = JSON.parse(texto)
  } catch {
    throw new Error("Este arquivo não é um backup do MilhoGestor.")
  }
  if (arquivo?.formato !== FORMATO) throw new Error("Este arquivo não é um backup do MilhoGestor.")
  if (arquivo.usuario !== usuario) throw new Error("Este backup é de outra conta.")
  // Tabela que ainda não existia quando o backup foi feito.
  if (arquivo.dados) arquivo.dados.vendas ??= []
  const inteiro = GRAVAVEIS.every((tabela) => {
    const linhas: unknown = arquivo.dados?.[tabela]
    return (
      Array.isArray(linhas) &&
      new Set(linhas.map((l) => l?.id)).size === linhas.length &&
      linhas.every((l) => ID.test(l?.id) && (tabela !== "perfis" || l.id === usuario) && (!l.user_id || l.user_id === usuario) && (l.fotos === undefined ? !COM_FOTOS.has(tabela) : Array.isArray(l.fotos)))
    )
  })
  if (!inteiro) throw new Error("Este arquivo foi alterado. Use o backup do jeito que foi baixado.")
  const mudancas = GRAVAVEIS.flatMap((tabela) => (arquivo.dados[tabela] as { id: string }[]).map((linha) => ({ tabela, linha })))
  return {
    total: mudancas.length,
    fotos: fotos.size,
    aplicar: () => restaurar(mudancas as unknown as Parameters<typeof restaurar>[0], usuario, fotos),
  }
}
