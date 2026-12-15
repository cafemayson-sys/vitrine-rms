from collections import Counter
from datetime import date

from vitrine_rms.dados import CATEGORIAS, HOJE, feriados, gerar_reservas, pascoa
from vitrine_rms.painel import montar


def test_pascoa_e_carnaval():
    assert pascoa(2026) == date(2026, 4, 5)
    assert pascoa(2027) == date(2027, 3, 28)
    f = feriados(2027)
    assert f[date(2027, 2, 9)] == "Carnaval" and f[date(2027, 11, 20)] == "Consciência Negra"


def test_mesma_semente_mesmos_dados():
    assert gerar_reservas(7) == gerar_reservas(7)
    assert gerar_reservas(7) != gerar_reservas(8)


def test_nunca_vende_mais_que_o_hotel_tem():
    reservas = gerar_reservas()
    for dia in (date(2025, 12, 31), date(2026, 2, 15), date(2026, 7, 18), HOJE):
        ocupados = Counter(r.categoria for r in reservas for n in r.datas() if n == dia and r.ativa_em(dia))
        for cat, (quartos, _) in CATEGORIAS.items():
            assert ocupados[cat] <= quartos


def test_nada_criado_depois_de_hoje():
    assert all(r.criada < HOJE for r in gerar_reservas())


def test_painel_fecha_as_contas():
    dados, _, _ = montar()
    assert len(dados["calendario"]) == 90
    for n in dados["calendario"]:
        for c in n["categorias"].values():
            assert c["vendidos"] <= c["quartos"]
            assert c["motivos"]
    for cat, info in dados["categorias"].items():
        precos = [n["categorias"][cat]["sugerido"] for n in dados["calendario"]]
        assert info["piso"] <= min(precos) and max(precos) <= info["teto"]
