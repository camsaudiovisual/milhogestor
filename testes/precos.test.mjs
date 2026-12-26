import assert from "node:assert/strict"
import { test } from "node:test"
import { resumir } from "../scripts/precos-conab.mjs"

const COLUNAS = "produto;classificao_produto;id_produto;uf;regiao;ano;mes;data_inicial_final_semana;semana;dsc_nivel_comercializacao;valor_produto_kg"
const ESTADOS = ["AC", "BA", "DF", "ES", "GO", "MA", "MG", "MS", "MT", "PA", "PI", "PR", "RS", "SC", "SP"]
const linha = (uf, semana, valor, nivel = "PREÇO RECEBIDO P/ PR", produto = "MILHO") =>
  `${produto}   ;EM GRÃOS  ;4742;${uf};REGIAO;2026;12;${semana};3;${nivel} ;${valor}`
const todos = ESTADOS.map((uf) => linha(uf, "07-12-2026 - 11-12-2026", "0,90"))
const arquivo = (...linhas) => [COLUNAS, ...linhas, ""].join("\r\n")

test("TST-DOM-25 o resumo da Conab fica com a última semana do milho pago ao produtor", () => {
  const semana = "14-12-2026 - 18-12-2026"
  const r = resumir(arquivo(linha("MT", semana, "0,72"), ...todos, linha("MT", "21-12-2026 - 25-12-2026", "0,82", "ATACADO"), linha("MT", "21-12-2026 - 25-12-2026", "3,00", undefined, "SOJA")))
  assert.deepEqual(r.MT, { de: "2026-12-14", ate: "2026-12-18", kg: 0.72 })
  assert.deepEqual(r.SP, { de: "2026-12-07", ate: "2026-12-11", kg: 0.9 })
  assert.throws(() => resumir("<html>Fora do ar</html>"), /colunas/)
  assert.throws(() => resumir(arquivo(todos[0])), /Faltam estados/)
  for (const errada of [linha("MT", semana, "72,00"), linha("MT", "dezembro", "0,72"), linha("MT", semana, "")]) assert.throws(() => resumir(arquivo(...todos, errada)), /Linha inesperada/)
})
