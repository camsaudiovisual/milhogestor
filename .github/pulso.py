"""Avisa o monitor externo apenas do estado da tarefa. Sem dados do app no pedido."""
import os
import re
import sys
from urllib.request import Request, build_opener

from monitorar import SemRedirecionamento


def enviar(identificador, estado):
    if not identificador:
        print("Monitor externo não configurado. Consulte o histórico do Actions.")
        return
    if not re.fullmatch(r"[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}", identificador):
        raise ValueError("Identificador inválido")
    url = "https://hc-ping.com/" + identificador + ("" if estado == "success" else "/fail")
    with build_opener(SemRedirecionamento()).open(Request(url, data=b""), timeout=10) as resposta:
        if resposta.status != 200 or resposta.read(16).strip() != b"OK":
            raise ValueError("O monitor não confirmou o recebimento")


if __name__ == "__main__":
    try:
        enviar(os.getenv("PULSO_ID"), os.getenv("ESTADO"))
    except Exception:
        sys.exit("::error::Não foi possível confirmar o estado com o monitor externo.")
