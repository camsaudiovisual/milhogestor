"""Sonda externa, sem credenciais, com limite para resposta e latência."""
import json
import os
import sys
import time
from urllib.parse import urlsplit
from urllib.request import HTTPRedirectHandler, Request, build_opener

APP = "milhogestor"
MARCA = "<title>MilhoGestor"


class SemRedirecionamento(HTTPRedirectHandler):
    def redirect_request(self, *args):
        return None


def medir(nome, url, abrir):
    partes = urlsplit(url)
    if partes.scheme != "https" or not partes.hostname or partes.username or partes.password or partes.query or partes.fragment:
        raise ValueError("URL inválida")
    inicio = time.monotonic()
    pedido = Request(url, headers={"Cache-Control": "no-cache", "User-Agent": "CAMS-Monitor/1.0 (+https://camsaudiovisual.com/)"})
    with abrir(pedido, timeout=10) as r:
        conteudo = r.read(1024 * 128).decode("utf-8")
        tipo = r.headers.get("Content-Type", "").lower()
        if r.status != 200:
            raise ValueError("Status HTTP inesperado")
        if nome == "api":
            dados = json.loads(conteudo)
            if ("application/json" not in tipo or dados.get("status") != "ok" or dados.get("servico") != APP
                    or "no-store" not in r.headers.get("Cache-Control", "")):
                raise ValueError("Resposta de saúde inválida")
        elif "text/html" not in tipo or MARCA not in conteudo:
            raise ValueError("Site não identificado")
    tempo = time.monotonic() - inicio
    print(f"{nome} {tempo * 1000:.0f} ms", flush=True)
    if tempo > 5:
        raise TimeoutError("Resposta lenta")


if __name__ == "__main__":
    abrir = build_opener(SemRedirecionamento()).open
    site = os.getenv("SITE_URL", "")
    api = os.getenv("API_URL", "")
    falhas = 0
    for nome, url in [("site", site), ("api", api.rstrip("/") + "/readyz")]:
        try:
            medir(nome, url, abrir)
        except Exception as erro:
            falhas += 1
            print(f"::error::{nome} indisponível ou lento ({type(erro).__name__})")
    sys.exit(bool(falhas))
