"""Cadastro rápido, novidades e backup com fotos."""
import io
import json
import zipfile

from base import aparelho, cadastrar, campo, enviado, executar, expect, fazenda_pronta, ir, linhas, recusado, salvar, texto, tocar, ver
from fluxo import conferir
from offline import anotar, escolher_foto


def TST_E2E_115(p):
    """Uma tela só cadastra fazenda, talhões, safra e o que já foi gasto. O erro aparece no campo certo e nada entra pela metade."""
    cadastrar(p)
    p.goto("/painel")
    p.get_by_role("link", name="Cadastrar fazenda, talhões e safra").click()
    campo(p, "quantos").fill("2")
    expect(campo(p, "talhao_1")).to_have_value("Talhão 2")
    assert "nome" in recusado(p, "talhao_1", nome="Cedro", municipio="Crato", uf="CE", talhao_0="Alto", area_0=6, talhao_1="alto", area_1=4)
    assert "10 ha" in recusado(p, "area_total", talhao_1="Baixo", area_total=9)
    p.remove_locator_handler(p.pergunta)
    p.set_viewport_size(dict(width=375, height=700))
    salvar(p, area_total="", preco=60, gastos="1.500")
    ver(p, "3 de 4 concluídos")
    expect(p.pergunta).to_have_count(0)
    enviado(p)
    [f], [s], [x] = linhas(p, "fazendas"), linhas(p, "safras"), linhas(p, "despesas")
    assert (f["nome"], f["area_total_ha"]) == ("Cedro", 10) and s["preco_saca_previsto"] == 60 and (x["valor"], x["safra_id"]) == (1500, s["id"])
    assert sorted((t["nome"], t["area_ha"]) for t in linhas(p, "talhoes")) == [("Alto", 6), ("Baixo", 4)]
    ver(p, "3 de 4 concluídos")
    ver(p, "Safra criada. Agora registre o plantio.")
    plantio = p.get_by_role("link", name="Lance o primeiro plantio")
    expect(plantio).to_be_in_viewport(ratio=1)
    plantio.tap(timeout=1300)
    p.wait_for_url("**/plantios/novo")


def TST_E2E_116(p):
    """O backup com fotos devolve as fotos a quem perdeu tudo, no aparelho e no servidor. Zip mexido é recusado."""
    _, t, _ = fazenda_pronta(p)
    anotar(p, "Com foto", t, "irrigacao")
    escolher_foto(p)
    salvar(p)
    enviado(p)
    [caminho] = linhas(p, "diario")[0]["fotos"]
    ir(p, "/perfil")
    with p.expect_download() as baixado:
        tocar(p, "Baixar com fotos")
    ver(p, "Backup com fotos baixado")
    copia = baixado.value.path().read_bytes()
    pacote = zipfile.ZipFile(io.BytesIO(copia))
    assert pacote.testzip() is None and sorted(pacote.namelist()) == ["fotos/" + caminho, "milhogestor.json"]
    jpeg = pacote.read("fotos/" + caminho)
    assert jpeg[:2] == b"\xff\xd8" and json.loads(pacote.read("milhogestor.json"))["formato"] == "milhogestor-backup-1"

    ir(p, "/diario")
    p.get_by_role("link", name="Com foto").click()
    tocar(p, "Apagar registro no diário")
    tocar(p, "Apagar")
    p.wait_for_url("**/diario")
    enviado(p)
    foto = f"{p.base}/storage/v1/object/fotos/{caminho}"
    cabecalho = {"Authorization": "Bearer " + p.evaluate("JSON.parse(localStorage[Object.keys(localStorage).find(k => /^sb-.*-auth-token$/.test(k))])")["access_token"]}
    assert not p.request.get(foto, headers=cabecalho).ok
    ir(p, "/perfil")
    entrada = p.get_by_label("Arquivo de backup")
    mexido = bytearray(copia)
    mexido[copia.index(jpeg) + 50] ^= 0xFF
    entrada.set_input_files(dict(name="mexido.zip", mimeType="application/zip", buffer=bytes(mexido)))
    ver(p, "Este arquivo foi alterado.")
    entrada.set_input_files(dict(name="copia.zip", mimeType="application/zip", buffer=copia))
    ver(p, "e 1 foto")
    tocar(p, "Restaurar registros")
    ver(p, "Backup restaurado")
    enviado(p)
    assert linhas(p, "diario")[0]["fotos"] == [caminho] and p.request.get(foto, headers=cabecalho).body() == jpeg

    outro = aparelho(p)
    cadastrar(outro, nome="Rui Verde")
    ir(outro, "/perfil")
    outro.get_by_label("Arquivo de backup").set_input_files(dict(name="copia.zip", mimeType="application/zip", buffer=copia))
    ver(outro, "Este backup é de outra conta.")


def TST_E2E_117(p):
    """O número da versão, em Mais, abre o histórico com data e mudanças."""
    cadastrar(p)
    ir(p, "/mais")
    p.get_by_role("link", name="ver novidades").click()
    p.wait_for_url("**/novidades")
    conferir(texto(p), "Novidades", "Versão 0.1.", "Novo", "Melhorou")
    ir(p, "/envio")
    p.get_by_role("link", name="Ver novidades").wait_for()


if __name__ == "__main__":
    executar(globals())
