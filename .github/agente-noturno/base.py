"""Lista das falhas da `main` sem rodar a suíte de novo: reaproveita o CI "Smokes do preview" do mesmo commit.

O smokes.yml já roda a suíte inteira, em 4 partes, a cada push na `main`, e guarda a saída de cada parte
(artefatos smokes-logs-1..4, arquivo _resumo.txt). Aqui:
- acha a execução do smokes.yml para o commit da `main` desta execução (GITHUB_SHA);
- se ela ainda está rodando, espera (até ESPERA_MIN minutos);
- baixa os 4 resumos e junta as falhas com o mesmo falhas.py de sempre;
- grava base.txt e escreve ok=true em GITHUB_OUTPUT.

Qualquer coisa fora do esperado (sem execução para o commit, parte sem resumo, tempo esgotado) escreve
ok=false: o workflow roda a suíte da `main` como antes. Nunca inventa uma base vazia.
"""
import json
import os
import subprocess
import sys
import tempfile
import time
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from falhas import falhas  # noqa: E402

PARTES = 4
ESPERA_MIN = 40


def gh(*args):
    return subprocess.run(["gh", *args], check=True, capture_output=True, text=True).stdout


def saida(ok):
    with open(os.environ["GITHUB_OUTPUT"], "a", encoding="utf-8") as f:
        f.write(f"ok={'true' if ok else 'false'}\n")


def execucao(sha):
    """A execução mais recente do smokes.yml para o commit, num push na main."""
    repo = os.environ["GITHUB_REPOSITORY"]
    dados = json.loads(gh("api", f"repos/{repo}/actions/workflows/smokes.yml/runs?head_sha={sha}&event=push&per_page=5"))
    runs = [r for r in dados.get("workflow_runs", []) if r.get("head_branch") == "main"]
    return runs[0] if runs else None


def main():
    sha = os.environ["GITHUB_SHA"]
    fim = time.time() + ESPERA_MIN * 60
    run = execucao(sha)
    if not run:
        print(f"Sem execução do smokes.yml para {sha[:7]} na main: vou rodar a suíte aqui.")
        return saida(False)
    while run["status"] != "completed":
        if time.time() > fim:
            print(f"O smokes.yml de {sha[:7]} não terminou em {ESPERA_MIN} min: vou rodar a suíte aqui.")
            return saida(False)
        print(f"smokes.yml #{run['id']} ainda {run['status']}; espero 60 s.")
        time.sleep(60)
        run = execucao(sha) or run
    itens = set()
    with tempfile.TemporaryDirectory() as tmp:
        for k in range(1, PARTES + 1):
            pasta = Path(tmp) / str(k)
            try:
                gh("run", "download", str(run["id"]), "-R", os.environ["GITHUB_REPOSITORY"],
                   "-n", f"smokes-logs-{k}", "-D", str(pasta))
            except subprocess.CalledProcessError as e:
                print(f"Não baixei smokes-logs-{k} da execução #{run['id']}: {e.stderr.strip()}. Vou rodar a suíte aqui.")
                return saida(False)
            resumos = list(pasta.rglob("_resumo.txt"))
            if not resumos:
                print(f"smokes-logs-{k} sem _resumo.txt: vou rodar a suíte aqui.")
                return saida(False)
            parte = falhas(resumos[0].read_text(encoding="utf-8", errors="replace"))
            if "rodar-sem-resultado" in parte:
                print(f"A parte {k} não terminou (sem a linha smokes=): vou rodar a suíte aqui.")
                return saida(False)
            itens.update(parte)
    Path("base.txt").write_text("".join(f"{i}\n" for i in sorted(itens)), encoding="utf-8")
    print(f"Base reaproveitada do smokes.yml #{run['id']} ({sha[:7]}), {len(itens)} falha(s) na main:")
    print(Path("base.txt").read_text(encoding="utf-8") or "(nenhuma)")
    saida(True)


if __name__ == "__main__":
    main()
