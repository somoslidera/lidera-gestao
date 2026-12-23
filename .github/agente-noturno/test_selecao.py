#!/usr/bin/env python3
"""Testes da seleção de smokes do job entregar (#410). Rodar: python3 .github/agente-noturno/test_selecao.py"""
import os
import sys
import tempfile
import unittest

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from selecao import SENTINELAS, ler_pasta, selecionar  # noqa: E402

EXISTENTES = {"rotas", "abas-fixas", "subcat", "lancamentos", "estoque-posicao", "caixa-a", "caixa-b"}
HELPERS = {"caixa-a": {"_caixa"}, "caixa-b": {"_caixa", "_tempo"}, "subcat": {"_tempo"}}


def sel(mudados=(), declarados=None):
    return selecionar(list(mudados), declarados, EXISTENTES, HELPERS)


class Selecao(unittest.TestCase):
    def test_so_src_roda_as_sentinelas(self):
        self.assertEqual(sel(["src/js/financeiro/06-financeiro.js"]), sorted(SENTINELAS))

    def test_smoke_criado_ou_alterado_entra(self):
        self.assertIn("subcat", sel(["src/js/financeiro/06-financeiro.js", "tools/smoke/subcat.mjs"]))

    def test_smoke_apagado_pelo_pr_nao_entra(self):
        self.assertNotIn("sumiu", sel(["tools/smoke/sumiu.mjs"]))

    def test_rodar_e_arquivos_fora_da_raiz_dos_smokes_nao_sao_smoke(self):
        r = sel(["tools/smoke/rodar.mjs", "tools/smoke/prints/subcat.mjs", "tools/smoke/package.json"])
        self.assertEqual(r, sorted(SENTINELAS))

    def test_ajudante_alterado_puxa_quem_importa(self):
        r = sel(["tools/smoke/_caixa.mjs"])
        self.assertIn("caixa-a", r)
        self.assertIn("caixa-b", r)
        self.assertNotIn("subcat", r)

    def test_declarados_pelo_agente_entram(self):
        r = sel([], ["lancamentos", "estoque-posicao.mjs"])
        self.assertIn("lancamentos", r)
        self.assertIn("estoque-posicao", r)

    def test_declarado_invalido_ou_inexistente_e_ignorado(self):
        r = sel([], ["--pular=rotas", "../x", "nao-existe", 42, None, "  subcat  "])
        self.assertEqual(r, sorted(set(SENTINELAS) | {"subcat"}))

    def test_declarados_em_formato_errado_nao_quebram(self):
        self.assertEqual(sel([], "subcat"), sorted(SENTINELAS))
        self.assertEqual(sel([], {"a": 1}), sorted(SENTINELAS))

    def test_resultado_ordenado_sem_repeticao(self):
        r = sel(["tools/smoke/subcat.mjs"], ["subcat", "rotas"])
        self.assertEqual(r, sorted(set(r)))


class LerPasta(unittest.TestCase):
    def test_le_smokes_e_ajudantes_importados(self):
        with tempfile.TemporaryDirectory() as d:
            arq = {
                "a.mjs": 'import { x } from "./_caixa.mjs";\nimport y from \'./_tempo.mjs\';\n',
                "b.mjs": 'const m = await import("./_caixa.mjs");\n',
                "c.mjs": 'import { chromium } from "playwright";\n',
                "_caixa.mjs": "export const x = 1;\n",
                "rodar.mjs": 'import { repartir } from "./_partes.mjs";\n',
                "notas.txt": "",
            }
            for nome, texto in arq.items():
                with open(os.path.join(d, nome), "w", encoding="utf-8") as f:
                    f.write(texto)
            existentes, helpers = ler_pasta(d)
        self.assertEqual(existentes, {"a", "b", "c"})
        self.assertEqual(helpers, {"a": {"_caixa", "_tempo"}, "b": {"_caixa"}, "c": set()})


if __name__ == "__main__":
    unittest.main()
