"""Roda todos os testes de ponta a ponta, um processo por arquivo: python -X utf8 testes/e2e/rodar.py"""
import subprocess
import sys
import time
from pathlib import Path

inicio = time.monotonic()
arquivos = [Path(__file__).with_name(n + ".py") for n in ("fluxo", "offline", "contas", "formularios", "fotos", "telas", "relatorios", "pedidos", "concorrencia", "google", "atualizacao", "safra", "visual", "produto", "tempo")]
processos = [subprocess.Popen([sys.executable, "-X", "utf8", a], stdout=subprocess.PIPE, stderr=subprocess.STDOUT, encoding="utf8") for a in arquivos]
certos = falhas = 0
for arquivo, processo in zip(arquivos, processos):
    saida = processo.communicate()[0]
    print(saida, end="", flush=True)
    certos += saida.count(" ok ")
    # Arquivo que nem chegou a rodar também é falha.
    falhas += saida.count(" FALHOU") or int(processo.returncode != 0)
print(f"\n{certos} certos, {falhas} com falha, em {time.monotonic() - inicio:.0f} s")
sys.exit(1 if falhas else 0)
