// Zip sem compressão: as fotos já são JPEG, e assim não precisa de biblioteca.
// shortcut: até 65.535 arquivos e 4 GB, passar para zip64 se um backup chegar perto disso.

const TABELA = Uint32Array.from({ length: 256 }, (_, n) => {
  for (let i = 0; i < 8; i++) n = n & 1 ? (n >>> 1) ^ 0xedb88320 : n >>> 1
  return n >>> 0
})
export function crc32(dados: Uint8Array) {
  let c = 0xffffffff
  for (const b of dados) c = TABELA[(c ^ b) & 255] ^ (c >>> 8)
  return (c ^ 0xffffffff) >>> 0
}

export type Arquivo = { nome: string; dados: Uint8Array<ArrayBuffer> }

function campos(tamanho: number, valores: [posicao: number, bytes: 2 | 4, valor: number][]) {
  const v = new DataView(new ArrayBuffer(tamanho))
  for (const [p, b, n] of valores) if (b === 2) v.setUint16(p, n, true)
    else v.setUint32(p, n, true)
  return new Uint8Array(v.buffer)
}

const UTF8 = 0x0800
const DATA = 0x0021 // 1º de janeiro de 1980, a menor data do formato

export function criarZip(arquivos: Arquivo[]): Blob {
  const partes: Uint8Array<ArrayBuffer>[] = []
  const indice: Uint8Array<ArrayBuffer>[] = []
  let posicao = 0
  let tamanhoDoIndice = 0
  for (const { nome, dados } of arquivos) {
    const n = new TextEncoder().encode(nome)
    const comuns = (p: number): [number, 2 | 4, number][] => [
      [p, 2, 20], [p + 2, 2, UTF8], [p + 8, 2, DATA], [p + 10, 4, crc32(dados)], [p + 14, 4, dados.length], [p + 18, 4, dados.length], [p + 22, 2, n.length],
    ]
    partes.push(campos(30, [[0, 4, 0x04034b50], ...comuns(4)]), n, dados)
    indice.push(campos(46, [[0, 4, 0x02014b50], [4, 2, 20], ...comuns(6), [42, 4, posicao]]), n)
    posicao += 30 + n.length + dados.length
    tamanhoDoIndice += 46 + n.length
  }
  const fim = campos(22, [[0, 4, 0x06054b50], [8, 2, arquivos.length], [10, 2, arquivos.length], [12, 4, tamanhoDoIndice], [16, 4, posicao]])
  return new Blob([...partes, ...indice, fim], { type: "application/zip" })
}

/** Lê só o que criarZip escreve. Arquivo cortado, compactado ou mexido dá erro. */
export function lerZip(bytes: ArrayBuffer): Map<string, Uint8Array<ArrayBuffer>> {
  const v = new DataView(bytes)
  const arquivos = new Map<string, Uint8Array<ArrayBuffer>>()
  const fim = bytes.byteLength - 22
  if (fim < 0 || v.getUint32(fim, true) !== 0x06054b50) throw new Error("Zip inválido")
  let p = v.getUint32(fim + 16, true)
  for (let i = v.getUint16(fim + 10, true); i > 0; i--) {
    if (v.getUint32(p, true) !== 0x02014b50 || v.getUint16(p + 10, true) !== 0) throw new Error("Zip inválido")
    const [crc, tamanho] = [v.getUint32(p + 16, true), v.getUint32(p + 24, true)]
    const n = v.getUint16(p + 28, true)
    const inicio = v.getUint32(p + 42, true) + 30 + n
    const dados = new Uint8Array(bytes, inicio, tamanho)
    if (crc32(dados) !== crc) throw new Error("Zip inválido")
    arquivos.set(new TextDecoder().decode(new Uint8Array(bytes, p + 46, n)), dados)
    p += 46 + n + v.getUint16(p + 30, true) + v.getUint16(p + 32, true)
  }
  return arquivos
}
