"""Confere o painel aberto com a fonte do Android em 200%. Não altera o aparelho."""
import os
import re
import subprocess
import sys
import xml.etree.ElementTree as ET
from pathlib import Path


def limites(n):
    return tuple(map(int, re.findall(r"-?\d+", n.get("bounds"))))


def conferir(xml):
    raiz = ET.fromstring(xml[xml.index("<hierarchy"):xml.index("</hierarchy>") + 12])
    controles = ("Chuva", "Defensivo", "Adubação", "Despesa", "Início", "Diário", "Registrar", "Financeiro", "Mais")
    erros = []
    for nome in controles:
        # No WebView, a área tocável e o texto são nós distintos. Medir só
        # a largura da página não detecta o texto desenhado sobre o vizinho.
        grupo = "Registrar" if nome in controles[:4] else "Menu principal"
        botoes = [n for nav in raiz.iter("node") if nav.get("text") == grupo
                  for n in nav.iter("node") if n.get("package") == "br.com.camsaudiovisual.milhogestor"
                  and n.get("clickable") == "true" and nome in (n.get("text"), n.get("content-desc"))]
        if len(botoes) != 1:
            erros.append(f"{nome}: abra o Início de uma fazenda com talhão e role para o topo")
            continue
        x, y, direita, base = limites(botoes[0])
        textos = [limites(n) for n in botoes[0].iter("node") if n.get("clickable") == "false" and n.get("text") == nome]
        if not any(x - 2 <= a < b <= direita + 2 and y - 2 <= c < d <= base + 2 for a, c, b, d in textos):
            erros.append(f"{nome}: texto {textos} fora do botão {botoes[0].get('bounds')}")
    if erros:
        raise AssertionError("\n".join(erros))
    print("Os quatro atalhos e as cinco abas contêm os próprios textos.")


if __name__ == "__main__":
    executavel = str(Path(os.environ["ANDROID_HOME"]) / "platform-tools" / "adb") if "ANDROID_HOME" in os.environ else "adb"
    dispositivo = ["-s", sys.argv[1]] if len(sys.argv) > 1 else []

    def adb(*args):
        return subprocess.check_output([executavel, *dispositivo, *args], timeout=30).decode("utf-8")

    if float(adb("shell", "settings", "get", "system", "font_scale")) != 2:
        sys.exit("Selecione fonte de 200% no Android antes de conferir.")
    conferir(adb("exec-out", "uiautomator", "dump", "/dev/tty"))
