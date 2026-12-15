"""Motor de sugestão de preço por noite e categoria.

Função pura: mesma entrada, mesma saída. Sem rede, sem banco, sem relógio.
Cada ajuste vira um motivo em português, com o número que o justificou.
"""
from dataclasses import dataclass, field


@dataclass(frozen=True)
class Faixa:
    """Limites definidos pelo dono, nunca pela máquina."""
    piso: float
    teto: float


@dataclass(frozen=True)
class Noite:
    categoria: str
    preco_atual: float
    ocupacao: float              # fração vendida hoje (0 a 1), já sem cancelados
    ocupacao_ano_anterior: float # fração vendida no ano anterior, mesma antecedência
    antecedencia: int            # dias entre hoje e a noite
    concorrentes_esgotados: int  # de quantos concorrentes a noite já fechou
    concorrentes_total: int
    mediana_concorrencia: float | None  # preço mediano de quem ainda vende
    evento: str | None = None


@dataclass(frozen=True)
class Sugestao:
    preco: float
    variacao: float              # fração sobre o preço atual (0,10 = +10%)
    acao: str                    # "subir", "baixar" ou "manter"
    motivos: list[str] = field(default_factory=list)


# Regras em um lugar só. Cada linha é uma decisão que dá para discutir.
OCUPACAO_ALTA = 0.85
OCUPACAO_BOA = 0.70
OCUPACAO_FRACA_PERTO = 0.40   # até 14 dias
OCUPACAO_FRACA_LONGE = 0.25   # de 15 a 45 dias
PACE_FORTE = 0.20
PACE_BASE_MINIMA = 0.15       # abaixo disso o ano anterior vendeu pouco demais para comparar
MERCADO_ESGOTADO = 0.6        # 3 de 5
AJUSTE_MAXIMO = 0.30
AJUSTE_MINIMO = -0.20
ARREDONDAR_PARA = 5


def _pct(x: float) -> str:
    return f"{x * 100:.0f}%"


def _quando(dias: int) -> str:
    return "É hoje" if dias == 0 else "É amanhã" if dias == 1 else f"Faltam {dias} dias"


def sugerir(noite: Noite, faixa: Faixa) -> Sugestao:
    ajuste = 0.0
    motivos: list[str] = []
    occ = noite.ocupacao

    # 1. Ocupação contra a antecedência
    if occ >= OCUPACAO_ALTA:
        ajuste += 0.15
        motivos.append(f"{_pct(occ)} dos quartos já vendidos: sobra pouco quarto, preço sobe 15%.")
    elif occ >= OCUPACAO_BOA:
        ajuste += 0.08
        motivos.append(f"{_pct(occ)} dos quartos já vendidos: procura firme, preço sobe 8%.")
    elif noite.antecedencia <= 14 and occ < OCUPACAO_FRACA_PERTO:
        ajuste -= 0.10
        motivos.append(
            f"{_quando(noite.antecedencia)} e só {_pct(occ)} dos quartos estão vendidos: preço desce 10% para destravar venda."
        )
    elif 14 < noite.antecedencia <= 45 and occ < OCUPACAO_FRACA_LONGE:
        ajuste -= 0.05
        motivos.append(
            f"Faltam {noite.antecedencia} dias e só {_pct(occ)} dos quartos estão vendidos: preço desce 5%."
        )

    # 2. Pace contra o ano anterior, na mesma antecedência
    base = noite.ocupacao_ano_anterior
    pace = (occ - base) / base if base >= PACE_BASE_MINIMA else 0.0
    if pace >= PACE_FORTE and occ >= 0.30:
        ajuste += 0.05
        motivos.append(
            f"Vendas {_pct(pace)} à frente do ano passado nesta mesma altura: preço sobe 5%."
        )
    elif pace <= -PACE_FORTE and noite.antecedencia > 7:
        ajuste -= 0.05
        motivos.append(
            f"Vendas {_pct(-pace)} atrás do ano passado nesta mesma altura: preço desce 5%."
        )

    # 3. Mercado
    if noite.concorrentes_total:
        fechados = noite.concorrentes_esgotados / noite.concorrentes_total
        if fechados >= MERCADO_ESGOTADO:
            ajuste += 0.10
            motivos.append(
                f"{noite.concorrentes_esgotados} de {noite.concorrentes_total} concorrentes esgotados: "
                "quem ainda procura quarto paga mais, preço sobe 10%."
            )
    if noite.mediana_concorrencia and occ >= 0.50 and noite.preco_atual < 0.9 * noite.mediana_concorrencia:
        ajuste += 0.05
        motivos.append(
            f"Preço atual R$ {noite.preco_atual:.0f} está mais de 10% abaixo do preço típico dos concorrentes "
            f"(R$ {noite.mediana_concorrencia:.0f}), com o hotel já meio cheio: preço sobe 5%."
        )

    # 4. Evento na cidade
    if noite.evento:
        ajuste += 0.10
        motivos.append(f"Evento na cidade ({noite.evento}): preço sobe 10%.")

    # Limites do ajuste e da faixa do dono
    if ajuste > AJUSTE_MAXIMO or ajuste < AJUSTE_MINIMO:
        ajuste = min(max(ajuste, AJUSTE_MINIMO), AJUSTE_MAXIMO)
        motivos.append(f"Mudança limitada a {_pct(ajuste)} numa noite só, por segurança.")

    preco = round(noite.preco_atual * (1 + ajuste) / ARREDONDAR_PARA) * ARREDONDAR_PARA
    if preco > faixa.teto:
        preco = faixa.teto
        motivos.append(f"Parou no preço máximo definido pelo dono (R$ {faixa.teto:.0f}).")
    elif preco < faixa.piso:
        preco = faixa.piso
        motivos.append(f"Parou no preço mínimo definido pelo dono (R$ {faixa.piso:.0f}).")

    variacao = preco / noite.preco_atual - 1
    if abs(variacao) < 0.02:
        preco, variacao = noite.preco_atual, 0.0
        if not motivos:
            motivos.append("Nada fora do normal: preço mantido.")
        else:
            motivos.append("Os sinais se anulam: preço mantido.")
    acao = "subir" if variacao > 0 else "baixar" if variacao < 0 else "manter"
    return Sugestao(preco=float(preco), variacao=round(variacao, 4), acao=acao, motivos=motivos)
