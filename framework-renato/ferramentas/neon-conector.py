#!/usr/bin/env python3
"""Ponte da automação de projeto novo com o conector Neon autorizado.

Lê um pedido JSON do stdin: {"metodo": "GET|POST", "caminho": "/projects?...",
"corpo": {...}} e escreve a resposta JSON no stdout:
{"status": 200, "dados": {...}}.

A chave da conta Neon fica no cofre do Muse e entra na requisição
por surrogate — nunca aparece neste arquivo, em argumento, em log ou
na tela. A connection string que a API devolve volta só pelo pipe
para o processo pai (criar-projeto.cjs), que a usa em memória.
Só fala com console.neon.tech, sem redirect.
"""
import json
import sys
import urllib.error
import urllib.request
from pathlib import Path

sys.path.insert(0, "/opt/muse/skills/custom-connector-setup/bin")
from dynamic_credentials import add_surrogate_to_request, read_json_response

API = "https://console.neon.tech/api/v2"


class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, *args):
        raise RuntimeError("redirect recusado; confira o endpoint")


def main():
    pedido = json.load(sys.stdin)
    metodo = str(pedido.get("metodo") or "GET").upper()
    caminho = str(pedido.get("caminho") or "")
    if metodo not in ("GET", "POST") or not caminho.startswith("/") or "://" in caminho:
        print(json.dumps({"status": 400, "dados": {"erro": "pedido inválido"}}))
        return 0
    corpo = pedido.get("corpo")
    req = urllib.request.Request(
        API + caminho,
        data=json.dumps(corpo).encode() if corpo is not None else None,
        method=metodo,
        headers={"Accept": "application/json",
                 "Content-Type": "application/json"})
    add_surrogate_to_request(req, "custom.neon",
                             allowed_hosts=["console.neon.tech"])
    try:
        with urllib.request.build_opener(NoRedirect()).open(req, timeout=90) as resp:
            dados = read_json_response(resp)
            print(json.dumps({"status": resp.status, "dados": dados}))
    except urllib.error.HTTPError as e:
        try:
            dados = json.loads(e.read().decode() or "{}")
        except Exception:
            dados = {}
        # Só a mensagem de erro da API; nunca a requisição nem a chave.
        msg = dados.get("message") or dados.get("error") or ("HTTP %s" % e.code)
        print(json.dumps({"status": e.code, "dados": {"erro": str(msg)[:300]}}))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
