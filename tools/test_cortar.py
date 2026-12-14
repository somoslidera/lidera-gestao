#!/usr/bin/env python3
"""Testes do corte e da montagem (#200). Rodar: python3 tools/test_cortar.py"""
from __future__ import annotations

import sys
import tempfile
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import cortar  # noqa: E402
from montar import ErroMontagem, montar  # noqa: E402

RAIZ = Path(__file__).resolve().parent.parent


def pagina(css: str, js: str, fim: str = "</script>\n</body>\n</html>\n") -> bytes:
    return (
        "<!doctype html>\n<html>\n<head>\n<meta charset=\"UTF-8\" />\n<style>\n"
        + css
        + "</style>\n</head>\n<body>\n<div id=\"view\"></div>\n<script>\n"
        + js
        + fim
    ).encode("utf-8")


def ida_e_volta(conteudo: bytes) -> tuple[bytes, cortar.Resultado]:
    res = cortar.cortar(conteudo)
    with tempfile.TemporaryDirectory() as tmp:
        pasta = Path(tmp) / "src"
        cortar.gravar(res, pasta)
        return montar(pasta), res


def nomes(res: cortar.Resultado) -> list[str]:
    return [n for n, _ in res.arquivos]


def index_do_repo() -> bytes:
    """O index.html da raiz, ou o que o src/ monta quando ele não existe (fora do git desde o #203)."""
    arq = RAIZ / "index.html"
    return arq.read_bytes() if arq.is_file() else montar(RAIZ / "src")


class TestCorte(unittest.TestCase):
    def test_index_html_do_repo_volta_identico(self):
        original = index_do_repo()
        montado, _ = ida_e_volta(original)
        # o tamanho dos arquivos é só aviso; aqui vale a ida e volta
        self.assertEqual(montado, original)

    def test_corta_nos_banners_e_separa_os_modulos(self):
        js = (
            "/* ===================== ROTEADOR ===================== */\n"
            "function go(){}\n"
            "/* ===================== DASHBOARD ===================== */\n"
            "function viewDash(){}\n"
        )
        css = "body{}\n/* ===== CELULAR ===== */\n.a{}\n"
        montado, res = ida_e_volta(pagina(css, js))
        self.assertEqual(montado, pagina(css, js))
        self.assertIn("js/nucleo/01-roteador.js", nomes(res))
        self.assertIn("js/inicio/01-dashboard.js", nomes(res))
        self.assertIn("css/01-base.css", nomes(res))
        # seções pequenas e vizinhas do mesmo módulo dividem o arquivo (ALVO)
        self.assertIn(b"/* ===== CELULAR", dict(res.arquivos)["css/01-base.css"])
        self.assertEqual(nomes(res)[0], "head.html")
        self.assertEqual(nomes(res)[-2:], ["fim.html", "index.parts"])

    def test_banner_desconhecido_vai_para_o_modulo_anterior_com_aviso(self):
        js = (
            "/* ===================== DASHBOARD ===================== */\n"
            + "x();\n" * cortar.ALVO
            + "/* ===== Tela que ninguém conhece ===== */\n"
            "function nova(){}\n"
        )
        montado, res = ida_e_volta(pagina("", js))
        self.assertEqual(montado, pagina("", js))
        self.assertIn("js/inicio/02-tela-que-ninguem-conhece.js", nomes(res))
        self.assertTrue(any("Tela que ninguém conhece" in a for a in res.avisos), res.avisos)

    def test_secao_grande_corta_no_banner_interno(self):
        meio = cortar.LIMITE - 100
        js = (
            "/* ===================== DASHBOARD ===================== */\n"
            + "x();\n" * meio
            + "  // ===== parte de baixo =====\n"
            + "y();\n" * 500
        )
        montado, res = ida_e_volta(pagina("", js))
        self.assertEqual(montado, pagina("", js))
        partes = [d for n, d in res.arquivos if n.startswith("js/")]
        self.assertEqual(len(partes), 2)
        self.assertTrue(partes[1].startswith(b"  // ===== parte de baixo"))
        self.assertEqual(res.avisos, [])

    def test_secao_grande_sem_banner_interno_avisa(self):
        js = "/* ===================== DASHBOARD ===================== */\n" + "x();\n" * (cortar.LIMITE + 10)
        montado, res = ida_e_volta(pagina("", js))
        self.assertEqual(montado, pagina("", js))
        self.assertTrue(any("nenhum banner interno" in a for a in res.avisos))

    def test_texto_fixo_vai_para_dados(self):
        grande = '{"id":"a","html":"' + "x" * cortar.DADOS_MIN + '"}'
        js = (
            "/* ===================== RH · POPS ===================== */\n"
            f"const POP_DEFAULTS=[{grande},\n{grande}];\n"
            "function viewPops(){}\n"
        )
        montado, res = ida_e_volta(pagina("", js))
        self.assertEqual(montado, pagina("", js))
        dados = dict(res.arquivos)["dados/POP_DEFAULTS.js"]
        self.assertTrue(dados.startswith(b"const POP_DEFAULTS="))
        self.assertTrue(dados.endswith(b"];\n"))
        self.assertEqual(dados.count(b"\n"), 2)

    def test_preserva_crlf_acentos_e_falta_de_quebra_no_fim(self):
        js = "/* ===== DRE ===== */\r\nconst t='ção';\r\n"
        conteudo = pagina("a{}\r\n", js, fim="</script>\n</body>\n</html>")
        montado, _ = ida_e_volta(conteudo)
        self.assertEqual(montado, conteudo)

    def test_estrutura_estranha_falha_com_mensagem(self):
        with self.assertRaises(cortar.ErroCorte):
            cortar.cortar(b"<html><body>sem head</body></html>\n")


    def test_texto_fixo_sem_ponto_e_virgula_nao_engole_o_codigo(self):
        grande = '{"id":"a","html":"' + "x" * cortar.DADOS_MIN + '"}'
        js = (
            "/* ===================== RH · POPS ===================== */\n"
            f"const POP_DEFAULTS=[{grande}]  // textos\n"
            "function viewPops(){\n  x();\n}\n"
        )
        montado, res = ida_e_volta(pagina("", js))
        self.assertEqual(montado, pagina("", js))
        self.assertEqual(dict(res.arquivos)["dados/POP_DEFAULTS.js"].count(b"\n"), 1)

    def test_segundo_script_no_body_falha_em_vez_de_cortar_errado(self):
        conteudo = pagina("", "x();\n").replace(
            b"<div id=\"view\"></div>\n", b"<div id=\"view\"></div>\n<script>\nwindow.a=1;\n</script>\n"
        )
        with self.assertRaises(cortar.ErroCorte):
            cortar.cortar(conteudo)


class TestGravar(unittest.TestCase):
    def test_nao_apaga_mudanca_feita_em_src(self):
        res = cortar.cortar(pagina("", "/* ===== DRE ===== */\nx();\n"))
        with tempfile.TemporaryDirectory() as tmp:
            pasta = Path(tmp) / "src"
            cortar.gravar(res, pasta)
            (pasta / "MAPA.md").write_text("mapa")
            cortar.gravar(res, pasta)  # nada mudou: refaz e mantém o MAPA.md
            self.assertEqual((pasta / "MAPA.md").read_text(), "mapa")
            (pasta / "js/relatorios/01-dre.js").write_text("editado();\n")
            with self.assertRaises(cortar.ErroCorte):
                cortar.gravar(res, pasta)
            self.assertEqual((pasta / "js/relatorios/01-dre.js").read_text(), "editado();\n")
            cortar.gravar(res, pasta, forcar=True)
            self.assertEqual((pasta / "js/relatorios/01-dre.js").read_text(), "/* ===== DRE ===== */\nx();\n")

class TestMontar(unittest.TestCase):
    def test_arquivo_fora_do_indice_falha(self):
        res = cortar.cortar(pagina("", "/* ===== DRE ===== */\nx();\n"))
        with tempfile.TemporaryDirectory() as tmp:
            pasta = Path(tmp) / "src"
            cortar.gravar(res, pasta)
            (pasta / "js" / "solto.js").write_text("y();\n")
            with self.assertRaises(ErroMontagem):
                montar(pasta)

    def test_arquivo_faltando_falha(self):
        res = cortar.cortar(pagina("", "/* ===== DRE ===== */\nx();\n"))
        with tempfile.TemporaryDirectory() as tmp:
            pasta = Path(tmp) / "src"
            cortar.gravar(res, pasta)
            (pasta / "head.html").unlink()
            with self.assertRaises(ErroMontagem):
                montar(pasta)

    def test_caminho_fora_de_src_falha(self):
        res = cortar.cortar(pagina("", "x();\n"))
        with tempfile.TemporaryDirectory() as tmp:
            pasta = Path(tmp) / "src"
            cortar.gravar(res, pasta)
            (Path(tmp) / "segredo.txt").write_text("x")
            idx = pasta / "index.parts"
            idx.write_text(idx.read_text() + "../segredo.txt\n")
            with self.assertRaises(ErroMontagem):
                montar(pasta)

    def test_arquivo_oculto_ou_de_editor_e_ignorado(self):
        conteudo = pagina("", "x();\n")
        res = cortar.cortar(conteudo)
        with tempfile.TemporaryDirectory() as tmp:
            pasta = Path(tmp) / "src"
            cortar.gravar(res, pasta)
            (pasta / "js" / "nucleo" / ".01-inicio.js.swp").write_text("lixo")
            (pasta / "head.html~").write_text("lixo")
            self.assertEqual(montar(pasta), conteudo)

    def test_nao_apaga_pasta_que_nao_e_saida_do_corte(self):
        with tempfile.TemporaryDirectory() as tmp:
            pasta = Path(tmp) / "src"
            pasta.mkdir()
            (pasta / "importante.txt").write_text("não apague")
            with self.assertRaises(cortar.ErroCorte):
                cortar.gravar(cortar.cortar(pagina("", "x();\n")), pasta)
            self.assertTrue((pasta / "importante.txt").exists())


if __name__ == "__main__":
    unittest.main()
