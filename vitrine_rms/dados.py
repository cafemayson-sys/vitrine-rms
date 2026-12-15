"""Gerador de dados sintéticos do Hotel Quarenta (fictício).

Tudo sai de uma semente. Mesma semente, mesmos dados, no seu computador e no meu.
Nenhum dado real: hotel, cidade, eventos e concorrentes são inventados.
"""
import heapq
import math
import random
from dataclasses import dataclass
from datetime import date, timedelta

HOJE = date(2026, 12, 1)          # a "manhã" em que o painel é lido
INICIO = date(2024, 12, 1)        # dois anos de histórico de estadias
FIM = HOJE + timedelta(days=120)  # reservas futuras já na carteira
SEMENTE = 40

# categoria: (quartos, tarifa base em R$)
CATEGORIAS = {"Standard": (24, 320.0), "Superior": (12, 420.0), "Luxo": (4, 620.0)}

# tarifa da tabela fixa (o "antes"): fator por mês
SAZONAL_PRECO = {1: 1.30, 2: 1.15, 3: 0.95, 4: 0.85, 5: 0.85, 6: 0.95,
                 7: 1.20, 8: 1.00, 9: 0.95, 10: 1.00, 11: 1.00, 12: 1.20}
# ocupação de fundo por mês, antes de fim de semana, feriado e evento
SAZONAL_OCC = {1: 0.82, 2: 0.70, 3: 0.55, 4: 0.48, 5: 0.50, 6: 0.55,
               7: 0.78, 8: 0.60, 9: 0.60, 10: 0.62, 11: 0.62, 12: 0.72}

CANAIS = [("Direto", 0.30, 0.10), ("Agência online", 0.45, 0.20),
          ("Operadora", 0.15, 0.08), ("Corporativo", 0.10, 0.12)]  # nome, peso, chance de cancelar
ESTADIAS = [(1, 0.25), (2, 0.30), (3, 0.25), (4, 0.12), (5, 0.08)]

# concorrentes fictícios: nome, preço relativo ao nosso Standard, sensibilidade a esgotar
CONCORRENTES = [("Concorrente A, econômico", 0.75, 0.00), ("Concorrente B, praia", 1.05, 0.03),
                ("Concorrente C, executivo", 0.95, -0.02), ("Concorrente D, boutique", 1.45, 0.05),
                ("Concorrente E, rede", 1.10, -0.04)]


def pascoa(ano: int) -> date:
    """Algoritmo de Meeus/Jones/Butcher (calendário gregoriano)."""
    a, b, c = ano % 19, ano // 100, ano % 100
    d, e = b // 4, b % 4
    f = (b + 8) // 25
    g = (b - f + 1) // 3
    h = (19 * a + b - d - g + 15) % 30
    i, k = c // 4, c % 4
    l = (32 + 2 * e + 2 * i - h - k) % 7
    m = (a + 11 * h + 22 * l) // 451
    mes = (h + l - 7 * m + 114) // 31
    dia = (h + l - 7 * m + 114) % 31 + 1
    return date(ano, mes, dia)


def feriados(ano: int) -> dict[date, str]:
    """Feriados nacionais do Brasil, com Carnaval (ponto facultativo que lota hotel)."""
    p = pascoa(ano)
    fixos = {(1, 1): "Confraternização Universal", (4, 21): "Tiradentes", (5, 1): "Dia do Trabalho",
             (9, 7): "Independência", (10, 12): "Nossa Senhora Aparecida", (11, 2): "Finados",
             (11, 15): "Proclamação da República", (11, 20): "Consciência Negra", (12, 25): "Natal"}
    f = {date(ano, m, d): n for (m, d), n in fixos.items()}
    for dias, nome in [(-48, "Carnaval"), (-47, "Carnaval"), (-2, "Sexta-feira Santa"), (60, "Corpus Christi")]:
        f[p + timedelta(days=dias)] = nome
    return f


def _nesimo_dia_semana(ano, mes, dia_semana, n):
    d = date(ano, mes, 1)
    d += timedelta(days=(dia_semana - d.weekday()) % 7)
    return d + timedelta(weeks=n - 1)


def eventos(ano: int) -> list[tuple[date, date, str]]:
    """Eventos fictícios da cidade, com data por regra (noite de início até noite de fim)."""
    ultima_sexta_jan = _nesimo_dia_semana(ano, 1, 4, 4)
    if (ultima_sexta_jan + timedelta(weeks=1)).month == 1:
        ultima_sexta_jan += timedelta(weeks=1)
    lista = [
        (ultima_sexta_jan, ultima_sexta_jan + timedelta(days=1), "Festival de música de verão"),
        (_nesimo_dia_semana(ano, 5, 2, 3), _nesimo_dia_semana(ano, 5, 2, 3) + timedelta(days=2), "Feira de negócios do litoral"),
        (_nesimo_dia_semana(ano, 9, 1, 2), _nesimo_dia_semana(ano, 9, 1, 2) + timedelta(days=2), "Congresso de saúde"),
        (_nesimo_dia_semana(ano, 10, 5, 2), _nesimo_dia_semana(ano, 10, 5, 2), "Maratona da orla"),
    ]
    return lista


def _calendario_especial():
    fer, ev = {}, {}
    for ano in range(INICIO.year - 1, FIM.year + 2):
        fer.update(feriados(ano))
        for ini, fim, nome in eventos(ano):
            d = ini
            while d <= fim:
                ev[d] = nome
                d += timedelta(days=1)
    return fer, ev


FERIADOS, EVENTOS = _calendario_especial()


def fator_feriado(d: date) -> float:
    """Noite de feriado, véspera de feriado e Réveillon lotam mais."""
    if (d.month, d.day) in {(12, 29), (12, 30), (12, 31)}:
        return 1.45
    if d in FERIADOS or (d + timedelta(days=1)) in FERIADOS:
        return 1.25
    return 1.0


def preco_tabela(d: date, categoria: str) -> float:
    """A tabela fixa que o hotel fictício usa hoje, sem olhar demanda."""
    base = CATEGORIAS[categoria][1] * SAZONAL_PRECO[d.month]
    if d.weekday() in (4, 5):
        base *= 1.12
    if fator_feriado(d) > 1:
        base *= 1.20
    return round(base / 5) * 5


def ocupacao_alvo(d: date, ruido: float = 1.0) -> float:
    occ = SAZONAL_OCC[d.month] * (1.15 if d.weekday() in (4, 5) else 0.95) * fator_feriado(d)
    if d in EVENTOS:
        occ *= 1.35
    return occ * ruido


@dataclass
class Reserva:
    codigo: int
    categoria: str
    canal: str
    criada: date
    chegada: date
    noites: int
    valor: float
    cancelada_em: date | None

    def datas(self):
        return [self.chegada + timedelta(days=i) for i in range(self.noites)]

    def ativa_em(self, dia: date) -> bool:
        """Estava na carteira na manhã de `dia`?"""
        return self.criada < dia and (self.cancelada_em is None or self.cancelada_em >= dia)


def _poisson(rng: random.Random, lam: float) -> int:
    limite, k, p = math.exp(-lam), 0, 1.0
    while True:
        p *= rng.random()
        if p <= limite:
            return k
        k += 1


def _sorteia(rng, pares):
    return rng.choices([p[0] for p in pares], weights=[p[1] for p in pares])[0]


def gerar_reservas(semente: int = SEMENTE) -> list[Reserva]:
    rng = random.Random(semente)
    # ruído semanal: semanas boas e ruins que não se repetem de um ano para o outro (é o que o pace capta)
    ruido_semana: dict[tuple[int, int], float] = {}
    pedidos = []
    d = INICIO - timedelta(days=6)
    while d <= FIM:
        chave = d.isocalendar()[:2]
        if chave not in ruido_semana:
            ruido_semana[chave] = rng.uniform(0.82, 1.18)
        crescimento = 1.04 if d >= INICIO + timedelta(days=365) else 1.0
        for cat, (quartos, _) in CATEGORIAS.items():
            lam = quartos * ocupacao_alvo(d, ruido_semana[chave] * crescimento) / 2.5 * 1.35
            for _ in range(_poisson(rng, lam)):
                noites = _sorteia(rng, ESTADIAS)
                media_antecedencia = 60 if fator_feriado(d) > 1 or d in EVENTOS else 32
                antecedencia = min(int(rng.expovariate(1 / media_antecedencia)), 200)
                canal = rng.choices([c[0] for c in CANAIS], weights=[c[1] for c in CANAIS])[0]
                chance_cancelar = next(c[2] for c in CANAIS if c[0] == canal)
                criada = d - timedelta(days=antecedencia)
                cancelada = None
                if rng.random() < chance_cancelar:
                    cancelada = criada + timedelta(days=rng.randint(0, max(antecedencia - 1, 0)))
                desconto = 0.85 if canal == "Operadora" else 1.0
                valor = sum(preco_tabela(d + timedelta(days=i), cat) for i in range(noites)) * desconto
                pedidos.append((criada, cat, canal, d, noites, round(valor, 2), cancelada))
        d += timedelta(days=1)

    # Processa na ordem do tempo: quem pede primeiro leva o quarto; cancelamento devolve.
    pedidos.sort(key=lambda p: (p[0], p[3]))
    vendidos: dict[tuple[str, date], int] = {}
    aceitas: list[Reserva] = []
    cancelamentos: list[tuple[date, int]] = []
    for criada, cat, canal, chegada, noites, valor, cancelada in pedidos:
        while cancelamentos and cancelamentos[0][0] <= criada:
            _, idx = heapq.heappop(cancelamentos)
            r = aceitas[idx]
            for n in r.datas():
                vendidos[(r.categoria, n)] -= 1
        noites_d = [chegada + timedelta(days=i) for i in range(noites)]
        cap = CATEGORIAS[cat][0]
        if any(vendidos.get((cat, n), 0) >= cap for n in noites_d):
            continue  # demanda negada: hotel cheio naquela categoria
        if criada >= HOJE:
            continue  # o futuro ainda não aconteceu
        for n in noites_d:
            vendidos[(cat, n)] = vendidos.get((cat, n), 0) + 1
        r = Reserva(len(aceitas) + 1, cat, canal, criada, chegada, noites, valor,
                    cancelada if cancelada and cancelada < HOJE else None)
        aceitas.append(r)
        if cancelada:
            heapq.heappush(cancelamentos, (cancelada, len(aceitas) - 1))
    return aceitas


def gerar_concorrencia(semente: int = SEMENTE) -> dict[date, list[dict]]:
    """A leitura de preço de hoje para as próximas 120 noites (um rate shopper fictício)."""
    rng = random.Random(semente + 1)
    leitura = {}
    for i in range(120):
        d = HOJE + timedelta(days=i)
        pressao = ocupacao_alvo(d)
        linha = []
        for nome, rel, sens in CONCORRENTES:
            esgotado = rng.random() < min(max((pressao - 0.80 + sens) * 3.5, 0), 0.95)
            preco = None if esgotado else round(
                CATEGORIAS["Standard"][1] * rel * SAZONAL_PRECO[d.month]
                * (1 + 0.6 * max(0.0, pressao - 0.65)) * rng.uniform(0.92, 1.08) / 5) * 5
            linha.append({"nome": nome, "preco": preco, "esgotado": esgotado})
        leitura[d] = linha
    return leitura
