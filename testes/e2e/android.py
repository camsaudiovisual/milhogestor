"""Testes do pacote web do APK. Rode npm run android:web antes de executar este arquivo."""
from base import CEPEA, CONAB, RAIZ, executar, expect, ir, salvar, tocar, ver
from offline import escolher_foto


def inicio(p, exemplo):
    p.goto("/")
    tocar(p, "Explorar fazenda de exemplo" if exemplo else "Meus registros")
    ver(p, "Fazenda Santa Rita" if exemplo else "Cadastre a fazenda")


def trocar(p):
    ir(p, "/mais")
    tocar(p, "Trocar de perfil")
    ver(p, "Explorar fazenda de exemplo")


def guardados(p):
    return p.evaluate("""async () => {
      const id = JSON.parse(localStorage.getItem("milhogestor-usuario")).id
      const ler = req => new Promise((ok, erro) => {
        req.onsuccess = () => ok(req.result)
        req.onerror = () => erro(req.error)
      })
      const db = await ler(indexedDB.open("milhogestor-" + id))
      const tx = db.transaction(["diario", "pendentes", "fotos"])
      const [lista, fila, fotos] = await Promise.all(["diario", "pendentes", "fotos"].map(t => ler(tx.objectStore(t).getAll())))
      db.close()
      return { lista, fila, fotos: fotos.map(f => [f.situacao, f.blob.byteLength]) }
    }""")


def TST_E2E_90(p):
    """A fazenda fictícia, o perfil pessoal e a exclusão de um perfil ficam isolados."""
    consultadas = []
    p.on("request", lambda r: consultadas.append(r.url))
    inicio(p, True)
    assert len(guardados(p)["lista"]) == 9
    trocar(p)
    tocar(p, "Meus registros")
    ver(p, "Cadastre a fazenda")
    assert guardados(p) == dict(lista=[], fila=[], fotos=[])
    ir(p, "/fazendas/nova")
    salvar(p, nome="Minha fazenda", municipio="Ipu", uf="CE", area_total_ha=50)
    p.reload()
    ver(p, "Minha fazenda")
    trocar(p)
    tocar(p, "Explorar fazenda de exemplo")
    ver(p, "Fazenda Santa Rita")
    ir(p, "/perfil")
    tocar(p, "Apagar este perfil")
    p.locator("#confirmar-exclusao").fill("EXCLUIR")
    tocar(p, "Apagar perfil")
    ver(p, "Por onde quer começar?")
    tocar(p, "Meus registros")
    ir(p, "/fazendas")
    ver(p, "Minha fazenda")
    assert all(url.startswith((p.base + "/", CEPEA.rstrip("*"), CONAB)) and not any(t in url for t in ("/auth/", "/rest/", "/storage/", "/sw.js")) for url in consultadas), consultadas
    assert not p.context.service_workers


def TST_E2E_91(p):
    """A foto local sobrevive a reinício e sai do aparelho quando removida, sem fila de sincronização."""
    inicio(p, True)
    p.context.set_offline(True)
    ir(p, "/diario")
    ir(p, "/diario/novo?tipo=chuva")
    escolher_foto(p)
    salvar(p, descricao="Depois da chuva", quantidade=37)
    dados = guardados(p)
    [registro] = [r for r in dados["lista"] if r["descricao"] == "Depois da chuva"]
    assert not dados["fila"] and len(registro["fotos"]) == 1
    assert dados["fotos"][0][0] == "local" and dados["fotos"][0][1] > 0
    p.context.set_offline(False)
    p.reload()
    ver(p, "Depois da chuva")
    ir(p, "/diario/" + registro["id"])
    expect(p.locator('form img[src^="blob:"]')).to_have_count(1)
    tocar(p, "Remover foto")
    salvar(p)
    dados = guardados(p)
    assert not dados["fila"] and not dados["fotos"]
    ir(p, "/envio")
    ver(p, "Verificar atualização")


def TST_E2E_92(p):
    """Uma preferência corrompida não bloqueia a abertura nem apaga a lavoura."""
    inicio(p, False)
    ir(p, "/fazendas/nova")
    salvar(p, nome="Fazenda dos Ipês", municipio="Ipu", uf="CE", area_total_ha=30)
    p.evaluate("""() => {
      localStorage.setItem("milhogestor-recorte", "{")
      localStorage.setItem("milhogestor-usuario", "{")
    }""")
    p.reload()
    tocar(p, "Meus registros")
    ver(p, "Fazenda dos Ipês")
    p.evaluate("""localStorage.setItem("milhogestor-usuario", '{"id":"inexistente"}')""")
    p.reload()
    ver(p, "Por onde quer começar?")
    tocar(p, "Meus registros")
    ver(p, "Fazenda dos Ipês")


if __name__ == "__main__":
    executar(globals(), app=RAIZ / "dist-android")
