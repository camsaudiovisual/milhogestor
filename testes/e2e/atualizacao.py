"""Quem já usava o app: o banco do aparelho e o backup de antes das vendas e contas a pagar continuam valendo."""
import json

from base import api, enviado, executar, fazenda_pronta, gravar, linhas, sessao, tocar, ver, ir

# Refaz o banco do aparelho como a versão anterior o criava: sem a tabela de vendas nem as colunas novas.
BANCO_ANTIGO = """async ([nome, novas]) => {
  const pedir = (r) => new Promise((ok, erro) => { r.onsuccess = () => ok(r.result); r.onerror = () => erro(r.error) })
  let db = await pedir(indexedDB.open(nome))
  const lojas = [...db.objectStoreNames].filter((l) => l !== "vendas")
  const guardado = {}
  for (const l of lojas) {
    const loja = db.transaction(l).objectStore(l)
    const [chaves, valores] = await Promise.all([pedir(loja.getAllKeys()), pedir(loja.getAll())])
    guardado[l] = valores.map((v, i) => [chaves[i], v])
  }
  db.close()
  await pedir(indexedDB.deleteDatabase(nome))
  const abertura = indexedDB.open(nome, 1)
  abertura.onupgradeneeded = () => {
    for (const l of lojas) {
      const loja = abertura.result.createObjectStore(l, l === "meta" ? {} : { keyPath: { pendentes: "chave", fotos: "caminho" }[l] ?? "id" })
      if (l === "fotos") loja.createIndex("situacao", "situacao")
    }
  }
  db = await pedir(abertura)
  const tx = db.transaction(lojas, "readwrite")
  for (const l of lojas)
    for (const [chave, valor] of guardado[l]) {
      if (l === "meta") { if (chave !== "carimbos") tx.objectStore(l).put(valor, chave); continue }
      for (const c of novas[l] ?? []) delete valor[c]
      tx.objectStore(l).put(valor)
    }
  // Um gasto lançado sem internet na versão antiga, ainda na fila.
  const { id: _, ...modelo } = guardado.despesas[0][1]
  const id = crypto.randomUUID()
  for (const c of novas.despesas) delete modelo[c]
  tx.objectStore("despesas").put({ ...modelo, id, descricao: "Na fila antiga", valor: 7 })
  tx.objectStore("pendentes").put({ chave: "despesas/" + id, tabela: "despesas", id, acao: "salvar", novo: true, campos: [], versao: "a" })
  await new Promise((ok, erro) => { tx.oncomplete = ok; tx.onerror = () => erro(tx.error) })
  db.close()
}"""
NOVAS = dict(despesas=["pago", "vencimento", "sacas", "fotos"], colheitas=["fotos"], acompanhamentos=["outras_ocorrencias"])


def TST_E2E_101(p):
    """Banco da versão anterior: nada se perde, a fila antiga é enviada e as telas abrem."""
    f, t, s = fazenda_pronta(p, plantio=True)
    gravar(p, "despesas", data="2025-10-01", categoria="outras", descricao="Gasto antigo", valor=50, fazenda_id=f, safra_id=s)
    gravar(p, "colheitas", safra_id=s, talhao_id=t, data="2026-02-20", area_colhida_ha=6, quantidade_kg=36000)
    p.reload()
    enviado(p)
    usuario = sessao(p)["user"]["id"]
    p.goto("/icones/marca.svg")  # fora do app, para o banco não estar em uso
    p.evaluate(BANCO_ANTIGO, [f"milhogestor-{usuario}", NOVAS])
    p.goto("/financeiro")
    ver(p, "Na fila antiga")
    ver(p, "Gasto antigo")
    enviado(p)
    guardadas = {x["descricao"]: x for x in linhas(p, "despesas")}
    assert guardadas["Na fila antiga"]["valor"] == 7 and all(x["pago"] is True for x in guardadas.values())
    for rota in ("/painel", "/colheitas", "/lavoura", "/financeiro", "/relatorios"):
        ir(p, rota)
        p.locator("main h1, main h2").first.wait_for()  # relatórios carregam à parte


def TST_E2E_102(p):
    """Backup da versão anterior volta inteiro, e não apaga a venda lançada depois dele."""
    f, t, s = fazenda_pronta(p)
    d = gravar(p, "despesas", data="2025-10-01", categoria="outras", descricao="Gasto antigo", valor=50, fazenda_id=f, safra_id=s)
    p.reload()
    enviado(p)
    ir(p, "/perfil")
    with p.expect_download() as baixado:
        tocar(p, "Baixar backup")
    copia = json.loads(open(baixado.value.path(), encoding="utf8").read())
    del copia["dados"]["vendas"]
    for tabela, colunas in NOVAS.items():
        for linha in copia["dados"][tabela]:
            for c in colunas:
                linha.pop(c, None)
    api(p, f"despesas?id=eq.{d}", "DELETE")
    v = gravar(p, "vendas", fazenda_id=f, safra_id=s, data="2026-03-01", sacas=10, preco_saca=60)
    p.reload()
    enviado(p)
    ir(p, "/perfil")
    p.get_by_label("Arquivo de backup").set_input_files(dict(name="antigo.json", mimeType="application/json", buffer=json.dumps(copia).encode()))
    tocar(p, "Restaurar registros")
    ver(p, "Backup restaurado")
    enviado(p)
    assert [x["id"] for x in linhas(p, "despesas")] == [d] and [x["id"] for x in linhas(p, "vendas")] == [v]


def TST_E2E_103(p):
    """Atualização incremental: baixa só a tabela que mudou, e o que foi apagado em outro aparelho some daqui."""
    f, t, s = fazenda_pronta(p)
    fica = gravar(p, "despesas", data="2025-10-01", categoria="outras", descricao="Fica", valor=50, fazenda_id=f, safra_id=s)
    sai = gravar(p, "despesas", data="2025-10-02", categoria="outras", descricao="Sai", valor=60, fazenda_id=f, safra_id=s)
    p.goto("/financeiro")
    enviado(p)
    ver(p, "Sai")
    pedidas = []
    p.on("request", lambda r: pedidas.append(r.url.split("/rest/v1/")[1].split("?")[0]) if "/rest/v1/" in r.url and r.method == "GET" else None)
    api(p, f"despesas?id=eq.{sai}", "DELETE")
    pedidas.clear()
    p.reload()
    enviado(p)
    assert set(pedidas) == {"despesas", "planos", "assinaturas", "pagamentos"}, pedidas
    ver(p, "Fica")
    assert p.get_by_text("Sai", exact=True).count() == 0
    # Servidor de antes desta função: baixa tudo, como sempre foi.
    p.route("**/rpc/carimbos*", lambda r: r.fulfill(status=404, json={"code": "PGRST202", "message": "Rota desconhecida"}))
    pedidas.clear()
    p.reload()
    enviado(p)
    assert {"fazendas", "despesas", "vendas"} <= set(pedidas), pedidas
    assert linhas(p, "despesas")[0]["id"] == fica


if __name__ == "__main__":
    executar(globals())
