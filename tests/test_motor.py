from vitrine_rms.motor import Faixa, Noite, sugerir

FAIXA = Faixa(piso=200, teto=600)


def noite(**kw):
    base = dict(categoria="Standard", preco_atual=400, ocupacao=0.55, ocupacao_ano_anterior=0.55,
                antecedencia=30, concorrentes_esgotados=0, concorrentes_total=5,
                mediana_concorrencia=400, evento=None)
    base.update(kw)
    return Noite(**base)


def test_deterministico():
    n = noite(ocupacao=0.9, evento="Congresso")
    assert sugerir(n, FAIXA) == sugerir(n, FAIXA)


def test_sem_sinal_mantem_preco():
    s = sugerir(noite(), FAIXA)
    assert s.acao == "manter" and s.preco == 400 and s.motivos == ["Nada fora do normal: preço mantido."]


def test_ocupacao_alta_sobe():
    s = sugerir(noite(ocupacao=0.9, ocupacao_ano_anterior=0.9), FAIXA)
    assert s.acao == "subir" and s.preco == 460
    assert "90% dos quartos já vendidos" in s.motivos[0]


def test_perto_e_vazio_desce():
    s = sugerir(noite(ocupacao=0.3, ocupacao_ano_anterior=0.3, antecedencia=5), FAIXA)
    assert s.acao == "baixar" and s.preco == 360
    assert "Faltam 5 dias" in s.motivos[0]


def test_longe_e_vazio_nao_entra_em_panico():
    s = sugerir(noite(ocupacao=0.3, ocupacao_ano_anterior=0.3, antecedencia=80), FAIXA)
    assert s.acao == "manter"


def test_pace_abaixo_desce_e_acima_sobe():
    assert sugerir(noite(ocupacao=0.40, ocupacao_ano_anterior=0.60), FAIXA).acao == "baixar"
    assert sugerir(noite(ocupacao=0.60, ocupacao_ano_anterior=0.45), FAIXA).acao == "subir"


def test_pace_ignora_base_pequena_demais():
    s = sugerir(noite(ocupacao=0.30, ocupacao_ano_anterior=0.05, antecedencia=80), FAIXA)
    assert not any("ano passado" in m for m in s.motivos)


def test_mercado_esgotado_sobe():
    s = sugerir(noite(concorrentes_esgotados=3), FAIXA)
    assert s.preco == 440 and "3 de 5 concorrentes esgotados" in s.motivos[0]


def test_evento_entra_no_motivo():
    s = sugerir(noite(evento="Festival de música"), FAIXA)
    assert s.acao == "subir" and "Festival de música" in s.motivos[0]


def test_teto_e_piso_do_dono_mandam():
    alto = sugerir(noite(preco_atual=580, ocupacao=0.95, evento="Feira", concorrentes_esgotados=5), FAIXA)
    assert alto.preco == 600 and "máximo" in alto.motivos[-1]
    baixo = sugerir(noite(preco_atual=210, ocupacao=0.1, ocupacao_ano_anterior=0.5, antecedencia=3), FAIXA)
    assert baixo.preco == 200 and "mínimo" in baixo.motivos[-1]


def test_ajuste_somado_tem_limite():
    s = sugerir(noite(ocupacao=0.95, ocupacao_ano_anterior=0.5, concorrentes_esgotados=5,
                      mediana_concorrencia=600, evento="Feira"), Faixa(100, 9999))
    assert s.preco == 520  # +30% no máximo, mesmo com 50% de sinais somados


def test_motivos_sem_travessao():
    s = sugerir(noite(ocupacao=0.95, ocupacao_ano_anterior=0.5, concorrentes_esgotados=5, evento="Feira"), FAIXA)
    assert all("\u2014" not in m and "\u2013" not in m for m in s.motivos)
