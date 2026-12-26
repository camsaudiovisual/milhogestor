// Resume o arquivo aberto da Conab, de 17 MB, no último preço do milho pago ao produtor em cada estado.
import { writeFileSync } from "node:fs"
import { pathToFileURL } from "node:url"

const ARQUIVO = "https://portaldeinformacoes.conab.gov.br/downloads/arquivos/PrecosSemanalUF.txt"
const COLUNAS = "produto;classificao_produto;id_produto;uf;regiao;ano;mes;data_inicial_final_semana;semana;dsc_nivel_comercializacao;valor_produto_kg"

/** Para com erro se o arquivo mudar, para o preço anterior continuar valendo. */
export function resumir(texto) {
  const linhas = texto.split(/\r?\n/).map((l) => l.split(";").map((c) => c.trim()))
  if (linhas[0].join(";") !== COLUNAS) throw new Error("O arquivo da Conab mudou de colunas.")
  const precos = {}
  for (const [produto, classe, , uf, , , , semana, , nivel, valor] of linhas.slice(1)) {
    if (produto !== "MILHO" || classe !== "EM GRÃOS" || !nivel.startsWith("PREÇO RECEBIDO P")) continue
    const [de, ate] = semana.split(" - ").map((d) => d.trim().split("-").reverse().join("-"))
    const kg = Number(valor.replace(",", "."))
    if (!/^[A-Z]{2}$/.test(uf) || Number.isNaN(Date.parse(de)) || Number.isNaN(Date.parse(ate)) || !(kg >= 0.17 && kg <= 8)) throw new Error(`Linha inesperada: ${uf} ${semana} ${valor}`)
    if (!precos[uf] || ate > precos[uf].ate) precos[uf] = { de, ate, kg }
  }
  if (Object.keys(precos).length < 15) throw new Error("Faltam estados no arquivo da Conab.")
  return Object.fromEntries(Object.entries(precos).sort())
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const resposta = await fetch(ARQUIVO, { signal: AbortSignal.timeout(120_000) })
  if (!resposta.ok) throw new Error(`A Conab respondeu ${resposta.status}.`)
  const precos = resumir(new TextDecoder("latin1").decode(await resposta.arrayBuffer()))
  writeFileSync(process.argv[2], JSON.stringify(precos, null, 1) + "\n")
  console.log(precos)
}
