"""Resume o uso do agente (tokens, turnos, duração) a partir de .noite/sessao.jsonl.

Lê o evento final `result` do `claude -p --output-format stream-json` e escreve uma tabela
no resumo da execução do Actions ($GITHUB_STEP_SUMMARY) e em .noite/uso.json.
Só números de uso: o valor em dinheiro se calcula no Console, não fica no repo público.
"""
import json
import os
import sys

CAMINHO = sys.argv[1] if len(sys.argv) > 1 else ".noite/sessao.jsonl"


def ultimo_resultado(caminho):
    res = None
    with open(caminho, encoding="utf-8", errors="replace") as f:
        for linha in f:
            linha = linha.strip()
            if not linha.startswith("{"):
                continue
            try:
                ev = json.loads(linha)
            except json.JSONDecodeError:
                continue
            if ev.get("type") == "result":
                res = ev
    return res


def n(x):
    """Milhar com ponto, como se lê no Brasil."""
    return f"{x or 0:,}".replace(",", ".")


def main():
    modelo = os.environ.get("MODELO", "?")
    issue = os.environ.get("ISSUE", "?")
    try:
        ev = ultimo_resultado(CAMINHO)
    except FileNotFoundError:
        ev = None
    if not ev:
        texto = f"### Uso do agente (#{issue}, `{modelo}`)\n\nSem evento final na sessão: o agente caiu antes de terminar.\n"
        uso = {"issue": issue, "modelo": modelo, "sem_resultado": True}
    else:
        u = ev.get("usage") or {}
        uso = {
            "issue": issue,
            "modelo": modelo,
            "turnos": ev.get("num_turns"),
            "duracao_min": round((ev.get("duration_ms") or 0) / 60000, 1),
            "entrada": u.get("input_tokens", 0),
            "saida": u.get("output_tokens", 0),
            "cache_escrita": u.get("cache_creation_input_tokens", 0),
            "cache_leitura": u.get("cache_read_input_tokens", 0),
            "subtipo": ev.get("subtype"),
        }
        linhas = [
            f"### Uso do agente (#{issue}, `{modelo}`)",
            "",
            "| | |",
            "|---|---:|",
            f"| Turnos | {uso['turnos']} |",
            f"| Duração | {uso['duracao_min']} min |",
            f"| Tokens de entrada | {n(uso['entrada'])} |",
            f"| Tokens de saída | {n(uso['saida'])} |",
            f"| Cache (escrita) | {n(uso['cache_escrita'])} |",
            f"| Cache (leitura) | {n(uso['cache_leitura'])} |",
            f"| Fim | `{uso['subtipo']}` |",
            "",
        ]
        texto = "\n".join(linhas)
    print(texto)
    os.makedirs(".noite", exist_ok=True)
    with open(".noite/uso.json", "w", encoding="utf-8") as f:
        json.dump(uso, f, ensure_ascii=False)
    destino = os.environ.get("GITHUB_STEP_SUMMARY")
    if destino:
        with open(destino, "a", encoding="utf-8") as f:
            f.write(texto + "\n")


if __name__ == "__main__":
    main()
