#!/usr/bin/env python3
"""Monta a versão de PREVIEW do Flow, que nunca fala com o banco de produção.

Uso:
    python3 tools/preview_build.py            # gera a pasta _site/
    python3 tools/preview_build.py --out dist

O que faz:
  1. Copia o site (index.html, pdv/, versao.json) para a pasta de saída.
     Não copia CNAME (o preview não pode reivindicar flow.somoslidera.com.br),
     supabase/, tools/ nem .github/.
  2. No index.html, troca a URL do Supabase por vazio. Sem URL o app não cria o
     cliente do Supabase (`sb = null`) e roda no "modo local": os dados ficam só
     no navegador de quem abriu o preview.
  3. No PDV, força a demonstração (`DEMO = true`).
  4. Troca qualquer outra menção ao host de produção por um host inválido.
  5. Injeta uma faixa "PREVIEW · sem banco", `noindex` e, na primeira visita,
     carrega um restaurante de demonstração.
  5a. Injeta os dados fictícios (tools/preview_mock.js): na primeira visita a demonstração vira um
     restaurante completo, com ~3 meses de histórico. ?demo=base abre só a demonstração simples.
  5b. Injeta o painel "Simular" (tools/preview_simulacao.js): troca o perfil de quem
     está logado e monta cenários de dados, só no navegador. O perfil roda o MESMO
     trecho do login de membro do index.html, copiado daqui na hora do build.
  6. Confere no fim: se ainda sobrar alguma menção ao projeto de produção, o
     build FALHA. Na dúvida, não sai preview.

Só usa a biblioteca padrão do Python 3.
"""
from __future__ import annotations

import argparse
import os
import re
import shutil
import sys
from pathlib import Path

RAIZ = Path(__file__).resolve().parent.parent
PROJETO_PROD = "fvcbxorfstqqeewocxkf"
HOST_PROD = f"https://{PROJETO_PROD}.supabase.co"
HOST_FALSO = "https://preview-sem-banco.invalid"

COPIAR = ["index.html", "pdv", "versao.json", "assets", "dev", "enviar"]

FAIXA = """
<!-- preview_build.py: faixa e demonstração do preview -->
<style>#flowPreviewFaixa{position:fixed;left:0;right:0;bottom:0;z-index:99999;background:#b45309;color:#fff;font:600 12px/1.2 system-ui,sans-serif;text-align:center;padding:5px 8px;pointer-events:none;opacity:.92}
/* a faixa não cobre o rodapé do menu (nome, engrenagem dos dados do negócio, Sair) */
#sidebar .side-foot{padding-bottom:48px}
/* nem os botões da edição de ficha e de preparado no celular (o resumo fixo do #60 fica logo acima deles) */
@media(max-width:640px){.modal.fichamodal .fx-foot{padding-bottom:46px}}
/* nem o rodapé da gaveta de filtros do padrão de página (#483) no celular */
@media(max-width:640px){.pg-lat{padding-bottom:52px!important}}</style>
<div id="flowPreviewFaixa">PREVIEW · sem banco: nada do que você fizer aqui vai para o Flow de verdade</div>
<script>
(function(){
  /* Primeira visita ao preview: troca a base vazia por um restaurante de demonstração completo
     (demo de sempre + tools/preview_mock.js). ?demo=base abre só a demo de sempre; ?vazio=1, a base vazia. */
  try{
    if(typeof sb!=='undefined'&&sb){document.getElementById('flowPreviewFaixa').textContent='ERRO: preview conectado ao banco. Feche esta aba.';return;}
    if(location.search.indexOf('vazio=1')>=0)return;
    var marca='flow_preview_demo_v2';
    if(localStorage.getItem(marca))return;
    if(typeof buildDemoDados!=='function'||typeof DEMO_SPECS==='undefined'||!DEMO_SPECS.length)return;
    DB=buildDemoDados(DEMO_SPECS[0]);
    /* restaurante fictício completo (tools/preview_mock.js). ?demo=base abre só a demo de sempre. */
    if(location.search.indexOf('demo=base')<0&&window.flowPreviewMock){
      try{flowPreviewMock.montar();window.__MOCK=true;}catch(e){console.warn('[preview] dados fictícios não montaram',e);DB=buildDemoDados(DEMO_SPECS[0]);}
    }
    save();
    localStorage.setItem(marca,'1');
    try{go('dashboard');}catch(e){location.reload();}
  }catch(e){console.warn('[preview] demo não carregou',e);}
})();
</script>
"""


def falhar(msg: str) -> None:
    print(f"preview_build: ERRO: {msg}", file=sys.stderr)
    sys.exit(1)


def conferir_trava() -> None:
    """Recusa remontar enquanto a suíte de smokes (tools/smoke/rodar.mjs) roda: ela lê o _site/ o tempo todo e
    remontar no meio dá falso vermelho. A trava .smoke-rodando guarda o pid; pid morto = trava velha, ignorada.
    O próprio rodar.mjs monta com SMOKE_TRAVA_DONO = o pid dele."""
    trava = RAIZ / ".smoke-rodando"
    try:
        pid = int(trava.read_text(encoding="utf-8").strip())
    except (OSError, ValueError):
        return
    if str(pid) == os.environ.get("SMOKE_TRAVA_DONO"):
        return
    try:
        os.kill(pid, 0)
    except ProcessLookupError:
        return
    except PermissionError:
        pass
    falhar(f"a suíte de smokes está rodando (pid {pid}) e lê o _site/; espere ela terminar "
           "(ou monte em outra pasta com --out)")


def trocar_uma_vez(texto: str, padrao: str, novo: str, onde: str) -> str:
    novo_texto, n = re.subn(padrao, novo, texto, count=0)
    if n != 1:
        falhar(f"{onde}: esperava 1 ocorrência de {padrao!r}, achei {n}. "
               "O código mudou: ajuste o preview_build.py antes de publicar.")
    return novo_texto


SIMULACAO = Path(__file__).resolve().parent / "preview_simulacao.js"
MOCK = Path(__file__).resolve().parent / "preview_mock.js"


def dados_ficticios() -> str:
    """Restaurante fictício completo (tools/preview_mock.js), carregado ANTES da faixa: a faixa chama
    flowPreviewMock.montar() na primeira visita. Só entra no _site/."""
    js = MOCK.read_text(encoding="utf-8")
    if "flowPreviewMock" not in js or "</script" in js:
        falhar("preview_mock.js: falta flowPreviewMock ou tem </script>")
    return "\n<!-- preview_build.py: dados fictícios do preview (tools/preview_mock.js) -->\n<script>\n" + js + "\n</script>\n"
MARCA_TRECHO = "/*@@TRECHO_LOGIN@@*/"
TRECHO_INICIO = "MEMBRO_PERMS=null;MEMBRO_SUB=null;MEMBRO_SETORES=null;MEMBRO_NOME='';MEMBRO_NIVEL='';"
TRECHO_FIM_LINHA = "if(MEMBRO_PERMS){aplicarAcessoMembro();go(MEMBRO_PERMS[0]);}"


def trecho_login(s: str) -> str:
    """Copia, do login de membro (entrarComoCliente), o trecho que decide dono × membro e
    liga MEMBRO_PERMS/SUB/SETORES/NIVEL, mais a linha que aplica o acesso. O painel "Simular"
    roda exatamente esse código. Se o login mudar de forma que o trecho não seja achado, o
    build falha (não sai preview com uma simulação diferente do login real)."""
    onde = "index.html (login de membro)"
    i = s.find("async function entrarComoCliente(")
    if i < 0 or s.count("async function entrarComoCliente(") != 1:
        falhar(f"{onde}: não achei entrarComoCliente. O código mudou: ajuste o preview_build.py.")
    fim = s.find("\n}\n", i)
    corpo = s[i:fim]
    m = re.search(re.escape(TRECHO_INICIO) + r".*?\n  \}\n", corpo, re.S)
    if not m or corpo.count(TRECHO_INICIO) != 1 or corpo.count(TRECHO_FIM_LINHA) != 1:
        falhar(f"{onde}: o trecho do login de membro mudou. Ajuste o preview_build.py.")
    a = m.group(0)
    for obrig in ("naEquipe", "normMembro(naEquipe)", "MEMBRO_SUB=", "MEMBRO_SETORES=", "MEMBRO_NIVEL="):
        if obrig not in a:
            falhar(f"{onde}: o trecho copiado não tem {obrig!r}. Ajuste o preview_build.py.")
    # a linha que aplica o acesso do membro e a seguinte (o ramo do dono), copiadas do login real
    k = corpo.find(TRECHO_FIM_LINHA)
    fim_dono = corpo.find("\n", corpo.find("\n", k) + 1)
    final = corpo[k:fim_dono if fim_dono > 0 else len(corpo)]
    linhas = final.split("\n")
    if len(linhas) != 2 or not linhas[1].strip().startswith("else{go('dashboard')"):
        falhar(f"{onde}: depois do acesso do membro não veio o ramo do dono (else{{go('dashboard')…}}). Ajuste o preview_build.py.")
    a = a + "  " + final
    if "await" in a or "</script" in a:
        falhar(f"{onde}: o trecho do login passou a ter await ou </script>. Ajuste o preview_build.py.")
    return a


def painel_simulacao(s: str) -> str:
    js = SIMULACAO.read_text(encoding="utf-8")
    if js.count(MARCA_TRECHO) != 1:
        falhar("preview_simulacao.js: falta a marca do trecho do login")
    js = js.replace(MARCA_TRECHO, "/* --- início: copiado de entrarComoCliente (index.html) --- */\n"
                    + trecho_login(s) + "\n    /* --- fim do trecho copiado --- */")
    return "\n<!-- preview_build.py: painel Simular (só no preview) -->\n<script>\n" + js + "\n</script>\n"


def montar_index(caminho: Path) -> None:
    s = caminho.read_text(encoding="utf-8")
    painel = painel_simulacao(s)
    mock = dados_ficticios()
    s = trocar_uma_vez(s, r"const SUPA_URL='https://" + PROJETO_PROD + r"\.supabase\.co'",
                       "const SUPA_URL='' /* preview: sem banco */", "index.html")
    s = s.replace(HOST_PROD, HOST_FALSO)
    s = trocar_uma_vez(s, r"<head>", '<head>\n<meta name="robots" content="noindex,nofollow">', "index.html")
    s = trocar_uma_vez(s, r"</body>", lambda _m: mock + FAIXA + painel + "</body>", "index.html")
    caminho.write_text(s, encoding="utf-8")


def montar_pdv(caminho: Path) -> None:
    s = caminho.read_text(encoding="utf-8")
    s = trocar_uma_vez(s, r"DEMO=QS\.has\('demo'\)\|\|", "DEMO=true||", "pdv/index.html")
    s = s.replace(HOST_PROD, HOST_FALSO)
    s = trocar_uma_vez(s, r"<head>", '<head>\n<meta name="robots" content="noindex,nofollow">', "pdv/index.html")
    caminho.write_text(s, encoding="utf-8")


def montar_enviar(pasta: Path) -> None:
    """Páginas do cofre de acessos (/enviar/): sem banco, elas entram sozinhas no modo demonstração."""
    for f in pasta.glob("*.html"):
        s = f.read_text(encoding="utf-8")
        if HOST_PROD not in s:
            falhar(f"enviar/{f.name}: não achei o endereço do banco para trocar. Ajuste o preview_build.py.")
        f.write_text(s.replace(HOST_PROD, HOST_FALSO), encoding="utf-8")


def conferir(saida: Path) -> None:
    sobras = []
    for f in saida.rglob("*"):
        if f.is_file() and f.suffix in {".html", ".js", ".json", ".css", ""}:
            if PROJETO_PROD in f.read_text(encoding="utf-8", errors="ignore"):
                sobras.append(str(f.relative_to(saida)))
    if sobras:
        falhar("ainda há menção ao banco de produção em: " + ", ".join(sobras))
    if (saida / "CNAME").exists():
        falhar("CNAME foi copiado para o preview")


def main() -> None:
    ap = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    ap.add_argument("--out", default="_site", help="pasta de saída (padrão: _site)")
    ap.add_argument("--listar", action="store_true",
                    help="só imprime o que vai ao ar (COPIAR), um por linha; o pages.yml publica a partir desta lista")
    args = ap.parse_args()
    if args.listar:
        print("\n".join(COPIAR))
        return
    saida = (RAIZ / args.out).resolve()
    if saida == RAIZ or RAIZ not in saida.parents:
        falhar("a pasta de saída precisa ficar dentro do repositório e não pode ser a raiz")
    if saida == (RAIZ / "_site").resolve():
        conferir_trava()
    # O index.html não é commitado (#203): monta a partir do src/ antes de copiar. Grava também o index.html e o
    # MAPA.md da raiz, para as ferramentas e os smokes que leem o index.html do repo (local, Cloudflare e CI).
    if (RAIZ / "src" / "index.parts").is_file():
        sys.path.insert(0, str(RAIZ / "tools"))
        import montar as _montar
        if _montar.main([]) != 0:
            falhar("montar.py não conseguiu montar o index.html a partir do src/")
    if saida.exists():
        shutil.rmtree(saida)
    saida.mkdir(parents=True)
    for nome in COPIAR:
        origem = RAIZ / nome
        if origem.is_dir():
            shutil.copytree(origem, saida / nome)
        elif origem.exists():
            shutil.copy2(origem, saida / nome)
    montar_index(saida / "index.html")
    if (saida / "pdv" / "index.html").exists():
        montar_pdv(saida / "pdv" / "index.html")
    if (saida / "enviar").is_dir():
        montar_enviar(saida / "enviar")
    (saida / "_headers").write_text("/*\n  X-Robots-Tag: noindex, nofollow\n", encoding="utf-8")
    conferir(saida)
    print(f"preview_build: ok → {saida.relative_to(RAIZ)}/ (sem banco de produção)")
    atualizar_mapa()


def atualizar_mapa() -> None:
    """Regenera o MAPA.md (#201) de quem testa local, para o check do PR não ficar vermelho.
    No CI (GitHub, Cloudflare Pages) não mexe no checkout. Erro de leitura só avisa: o preview
    já está pronto e não depende do mapa."""
    if os.environ.get("GITHUB_ACTIONS") or os.environ.get("CF_PAGES"):
        return
    sys.path.insert(0, str(RAIZ / "tools"))
    import mapa
    try:
        alvo = RAIZ / "MAPA.md"
        texto = mapa.mapa_do_index((RAIZ / "index.html").read_bytes()).encode("utf-8")
        if not alvo.is_file() or alvo.read_bytes() != texto:
            alvo.write_bytes(texto)
            print("preview_build: MAPA.md local atualizado (fora do git)")
    except (mapa.ErroCorte, OSError, UnicodeDecodeError) as e:
        print(f"preview_build: AVISO: não regenerei o MAPA.md ({e}); rode python3 tools/mapa.py", file=sys.stderr)


if __name__ == "__main__":
    main()
