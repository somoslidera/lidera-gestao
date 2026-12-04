"""Passo fixo (sem IA) depois do agente: confere a branch, roda a suíte inteira de smokes,
compara com a `main` e só então faz o push e abre o PR.

Entrada: _trabalho/.noite/resultado.json e _trabalho/.noite/trabalho.bundle (artefato do job
"agente") e _base/base.txt (smokes que já falham na main).
"""
import json
import os
import re
import subprocess
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from falhas import falhas  # noqa: E402

MARCA = "<!-- agente-noturno -->"
PROIBIDOS = (".github/", "supabase/", "pdv/", "CNAME", "versao.json")
BRANCH_OK = re.compile(r"^adv/noite-[a-z0-9][a-z0-9-]{2,13}$")
ASSINATURA = (
    '<sub><img src="https://app.adventurelabs.com.br/agents/star-command.png" width="16" height="16" align="top"> '
    'Generated with <a href="https://adventurelabs.com.br">Star Command</a> by Adventure Labs · '
    "<em>agente: agente noturno · Claude Code (Adventure)</em></sub>"
)

ISSUE = os.environ["ISSUE"]
RUN_URL = os.environ["RUN_URL"]


def sh(*args, check=True, capture=True):
    r = subprocess.run(list(args), capture_output=capture, text=True)
    if check and r.returncode != 0:
        raise SystemExit(f"falhou: {' '.join(args)}\n{r.stdout}\n{r.stderr}")
    return (r.stdout or "").strip()


def comentar_issue(texto):
    corpo = f"{MARCA}\n**Agente noturno** ([execução]({RUN_URL})): {texto}"
    sh("gh", "issue", "comment", ISSUE, "--body", corpo)


def parar(texto, erro=False):
    comentar_issue(texto)
    print(texto)
    sys.exit(1 if erro else 0)


def achar(nome):
    # O upload-artifact usa como raiz a pasta comum aos arquivos enviados: o caminho dentro
    # de _trabalho muda conforme o que existia. Procura pelo nome.
    for raiz, _, arquivos in os.walk("_trabalho"):
        if nome in arquivos:
            return os.path.join(raiz, nome)
    raise FileNotFoundError(f"{nome} não está no artefato")


def preview(branch):
    # Cloudflare Pages: minúsculas, não-alfanumérico vira hífen, corta em 28.
    s = re.sub(r"[^a-z0-9]+", "-", branch.lower())[:28].strip("-")
    return f"https://{s}.flow-preview.pages.dev"


def segunda_chance(novas):
    """Roda de novo, um por um, os smokes que falharam só na branch. Devolve (ainda_falham, passaram)."""
    ainda, passaram = [], []
    for nome in novas:
        if nome in ("conferencia-de-demo", "rodar-sem-resultado"):
            ainda.append(nome)
            continue
        r = subprocess.run(["node", "tools/smoke/rodar.mjs", "--sem-build", nome], capture_output=True, text=True)
        with open("pr.log", "a", encoding="utf-8") as f:
            f.write(f"\n--- segunda chance: {nome} (código {r.returncode}) ---\n{r.stdout}\n{r.stderr}")
        (passaram if r.returncode == 0 else ainda).append(nome)
    return ainda, passaram


def main():
    try:
        with open(achar("resultado.json"), encoding="utf-8") as f:
            res = json.load(f)
    except Exception as e:  # noqa: BLE001
        parar(f"não deixou um `resultado.json` legível ({e}). Nada foi publicado.", erro=True)

    status = res.get("status")
    if status != "pr":
        parar(f"parou sem PR (`{status}`). {res.get('motivo') or 'Sem motivo informado.'}")

    branch = res.get("branch") or ""
    if not BRANCH_OK.match(branch):
        parar(f"branch `{branch}` fora do padrão `adv/noite-<tema>`. Nada foi publicado.", erro=True)
    if sh("git", "ls-remote", "--heads", "origin", branch):
        parar(f"a branch `{branch}` já existe no GitHub. Nada foi publicado.", erro=True)

    sh("git", "fetch", achar("trabalho.bundle"), f"{branch}:{branch}")
    commits = sh("git", "log", "--oneline", f"origin/main..{branch}")
    if not commits:
        parar("terminou sem nenhum commit na branch. Nada foi publicado.", erro=True)

    arquivos = sh("git", "diff", "--name-only", f"origin/main...{branch}").splitlines()
    ruins = [a for a in arquivos if a.startswith(PROIBIDOS)]
    if ruins:
        parar(f"mexeu em arquivos que o agente não pode mexer ({', '.join(ruins)}). Nada foi publicado.", erro=True)

    # Suíte inteira na branch, comparada com a main.
    sh("git", "switch", "--quiet", branch)
    r = subprocess.run(["node", "tools/smoke/rodar.mjs"], capture_output=True, text=True)
    with open("pr.log", "w", encoding="utf-8") as f:
        f.write(r.stdout + "\n" + r.stderr)
    print(r.stdout[-4000:])
    na_pr = set(falhas(r.stdout))
    with open("_base/base.txt", encoding="utf-8") as f:
        na_main = {l.strip() for l in f if l.strip()}
    novas = sorted(na_pr - na_main)
    consertadas = sorted(na_main - na_pr)
    # Smoke que falhou só na branch roda de novo, sozinho: alguns oscilam (ex.: prod-tags no #193).
    # Só conta como falha nova se cair de novo.
    novas, na_segunda = segunda_chance(novas)

    sh("git", "push", "origin", f"{branch}:{branch}")

    n = int(ISSUE)
    liga = f"Closes #{n}" if res.get("fecha") else f"Parte de #{n}"
    linhas_suite = [
        "## Suíte inteira de smokes (rodada pelo agente noturno)",
        "",
        f"- Falhas novas em relação à `main`: **{', '.join(novas) if novas else 'nenhuma'}**",
        f"- Já falhavam na `main`: {', '.join(sorted(na_main)) or 'nenhuma'}",
    ]
    if na_segunda:
        linhas_suite.append(
            f"- Falharam na primeira rodada e passaram na segunda, rodados sozinhos (oscilam, não contam): {', '.join(na_segunda)}"
        )
    if consertadas:
        linhas_suite.append(f"- Voltaram a passar com este PR: {', '.join(consertadas)}")
    linhas_suite += [
        f"- Logs e prints (inclusive o de 390 px): artefatos `trabalho` e `prints-pr` da [execução]({RUN_URL}).",
        "- O check \"Smokes do preview\" não dispara sozinho em PR aberto pelo Actions: a suíte acima é a referência.",
    ]
    corpo = "\n".join([
        (res.get("corpo") or "").strip(),
        "",
        liga,
        "",
        "## Link de teste (homologação)",
        "",
        f"Prévia: {preview(branch)} (o Cloudflare leva alguns minutos para montar)",
        "",
        *linhas_suite,
        "",
        "## Commits",
        "",
        "```",
        commits,
        "```",
        "",
        "---",
        ASSINATURA,
    ])
    with open("corpo-pr.md", "w", encoding="utf-8") as f:
        f.write(corpo)

    titulo = (res.get("titulo") or f"Issue #{n}").strip()[:120]
    url = sh("gh", "pr", "create", "--draft", "--base", "main", "--head", branch, "--title", titulo, "--body-file", "corpo-pr.md")
    print(url)

    if novas:
        sh("gh", "pr", "comment", url, "--body", f"{MARCA}\nFica em rascunho: falhas novas nos smokes ({', '.join(novas)}). Ver a [execução]({RUN_URL}).")
        comentar_issue(f"abriu {url}, mas ficou em **rascunho**: falhas novas nos smokes ({', '.join(novas)}).")
    else:
        sh("gh", "pr", "ready", url)
        sh("gh", "pr", "edit", url, "--add-label", "homologar")
        comentar_issue(f"abriu {url}, pronto para homologar no link de preview.")


if __name__ == "__main__":
    main()
