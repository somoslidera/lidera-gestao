"""Escolhe UMA issue para o agente noturno e grava o texto dela em .noite/issue.md.

Regras (CLAUDE.md, "Agente sem ninguém olhando"):
- só `ready-for-agent`, nunca `hitl`;
- "Blocked by #N" com #N ainda aberto = bloqueada;
- issue já citada num PR aberto fica de fora (alguém já está nela);
- issue em que o agente comentou nos últimos 7 dias fica de fora (não insiste toda noite).
Ordem: prioridade (rótulos prio:P0..prio:P3; sem rótulo vai depois do P3), depois bugs, depois o texto mais curto
(tende a ser a menor).
Modelo: bug vai com Sonnet; o resto, com Opus.

Comentários só entram no texto do agente quando o autor é do repo (OWNER, MEMBER ou
COLLABORATOR): o repo é público e qualquer pessoa pode comentar.
"""
import datetime as dt
import json
import os
import re
import subprocess
import sys

MARCA = "<!-- agente-noturno -->"
CONFIAVEIS = {"OWNER", "MEMBER", "COLLABORATOR"}


def gh(*args):
    r = subprocess.run(["gh", *args], capture_output=True, text=True, check=True)
    return json.loads(r.stdout) if r.stdout.strip() else None


def repo():
    return os.environ["GITHUB_REPOSITORY"]


def issue(n):
    return gh("api", f"repos/{repo()}/issues/{n}")


def comentarios(n):
    return gh("api", "--paginate", "--slurp", f"repos/{repo()}/issues/{n}/comments")


def achatar(paginas):
    return [c for p in (paginas or []) for c in p]


def rotulos(i):
    return {l["name"] for l in i.get("labels", [])}


def bloqueada(i):
    for linha in (i.get("body") or "").splitlines():
        if re.search(r"blocked by|bloquead", linha, re.I):
            for n in re.findall(r"#(\d+)", linha):
                if issue(n)["state"] == "open":
                    return f"bloqueada por #{n}"
    return None


def prio(i):
    """0 a 3 pelos rótulos prio:P0..prio:P3; sem rótulo = 4 (vai por último)."""
    for n in range(4):
        if f"prio:P{n}" in rotulos(i):
            return n
    return 4


def citadas_em_prs_abertos():
    prs = gh("pr", "list", "--repo", repo(), "--state", "open", "--limit", "100", "--json", "number,title,body") or []
    citadas = set()
    for p in prs:
        citadas |= {int(x) for x in re.findall(r"#(\d+)\b", (p["title"] or "") + " " + (p["body"] or ""))}
    return citadas


def tentou_recente(coms):
    limite = dt.datetime.now(dt.timezone.utc) - dt.timedelta(days=7)
    for c in coms:
        quando = dt.datetime.fromisoformat(c["created_at"].replace("Z", "+00:00"))
        if MARCA in (c.get("body") or "") and quando > limite:
            return True
    return False


def apta(i, citadas, coms):
    r = rotulos(i)
    if "pull_request" in i:
        return "é PR"
    if i["state"] != "open":
        return "fechada"
    if "ready-for-agent" not in r:
        return "sem ready-for-agent"
    if "hitl" in r:
        return "hitl"
    if i["number"] in citadas:
        return "já citada num PR aberto"
    if tentou_recente(coms):
        return "o agente já tentou nos últimos 7 dias"
    return bloqueada(i)


def saida(chave, valor):
    with open(os.environ["GITHUB_OUTPUT"], "a", encoding="utf-8") as f:
        f.write(f"{chave}={valor}\n")


def gravar(i, coms):
    os.makedirs(".noite", exist_ok=True)
    partes = [f"# Issue #{i['number']}: {i['title']}", "", f"Etiquetas: {', '.join(sorted(rotulos(i)))}", "", i.get("body") or ""]
    bons = [c for c in coms if c.get("author_association") in CONFIAVEIS and MARCA not in (c.get("body") or "")]
    if bons:
        partes += ["", "## Comentários (só de quem é do repo)"]
        for c in bons:
            partes += ["", f"### {c['created_at'][:10]}", "", c.get("body") or ""]
    with open(".noite/issue.md", "w", encoding="utf-8") as f:
        f.write("\n".join(partes) + "\n")


def main():
    pedida = (os.environ.get("ISSUE") or "").strip().lstrip("#")
    citadas = citadas_em_prs_abertos()
    if pedida:
        i = issue(pedida)
        coms = achatar(comentarios(pedida))
        motivo = apta(i, citadas, [])  # pedida à mão: ignora a trava dos 7 dias
        if motivo:
            print(f"::error::issue #{pedida} não serve: {motivo}")
            sys.exit(1)
        escolhida = (i, coms)
    else:
        abertas = achatar(gh("api", "--paginate", "--slurp", f"repos/{repo()}/issues?state=open&labels=ready-for-agent&per_page=100"))
        abertas.sort(key=lambda i: (prio(i), "bug" not in rotulos(i), len(i.get("body") or "")))
        escolhida = None
        for i in abertas:
            coms = achatar(comentarios(i["number"]))
            motivo = apta(i, citadas, coms)
            print(f"#{i['number']}: {motivo or 'apta'}")
            if not motivo:
                escolhida = (i, coms)
                break
        if not escolhida:
            print("Nenhuma issue apta hoje.")
            saida("issue", "")
            return
    i, coms = escolhida
    gravar(i, coms)
    print(f"Escolhida: #{i['number']} {i['title']}")
    # Bug vai com Sonnet (mais barato); o resto com Opus. O "modelo" do Run workflow manual prevalece.
    modelo = "claude-sonnet-5-5" if "bug" in rotulos(i) else "claude-opus-5-5"
    print(f"Modelo: {modelo}")
    saida("issue", str(i["number"]))
    saida("modelo", modelo)


if __name__ == "__main__":
    main()
