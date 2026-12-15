"""Gera os dados fictícios e abre o painel em http://localhost:8000."""
import http.server
import sys
import webbrowser
from functools import partial
from pathlib import Path

from vitrine_rms.painel import gravar

RAIZ = Path(__file__).parent

if __name__ == "__main__":
    dados = gravar(RAIZ)
    print(f"{dados['reservas_no_historico']} reservas geradas. Dados em dados/ e painel/dados.json.")
    if "--so-gerar" in sys.argv:
        sys.exit(0)
    porta = 8000
    servidor = http.server.ThreadingHTTPServer(
        ("127.0.0.1", porta), partial(http.server.SimpleHTTPRequestHandler, directory=RAIZ / "painel"))
    print(f"Painel em http://localhost:{porta} (Ctrl+C para parar)")
    if "--sem-navegador" not in sys.argv:
        webbrowser.open(f"http://localhost:{porta}")
    servidor.serve_forever()
