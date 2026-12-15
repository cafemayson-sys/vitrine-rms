"""Monta o JSON que o painel lê: calendário, pace, buracos e simulação antes e depois."""
import csv
import json
import statistics
from bisect import bisect_left
from datetime import date, timedelta
from pathlib import Path

from .dados import (CATEGORIAS, EVENTOS, FERIADOS, HOJE, Reserva, gerar_concorrencia,
                    gerar_reservas, preco_tabela)
from .motor import Faixa, Noite, sugerir

JANELA = 90
ANO = timedelta(days=364)  # mesmo dia da semana no ano anterior
FAIXAS = {"Standard": Faixa(220, 560), "Superior": Faixa(290, 740), "Luxo": Faixa(430, 1100)}
ELASTICIDADES = (0.6, 1.0, 1.4)  # hipótese, não medição: o painel mostra as três


def _indice_noites(reservas: list[Reserva]):
    """(categoria, noite) -> lista de (criada, cancelada_em)."""
    idx: dict[tuple[str, date], list] = {}
    for r in reservas:
        for n in r.datas():
            idx.setdefault((r.categoria, n), []).append((r.criada, r.cancelada_em))
    return idx


def carteira(idx, cat: str, noite: date, em: date) -> int:
    """Quartos vendidos para `noite` na manhã de `em` (sem os já cancelados)."""
    return sum(1 for c, x in idx.get((cat, noite), ()) if c < em and (x is None or x >= em))


def _curva_pace(idx, inicio: date, fim: date, ancora: date, recuos: range):
    """Quartos-noite na carteira do período, visto a `k` dias antes do primeiro dia."""
    criadas, canceladas = [], []
    d = inicio
    while d < fim:
        for cat in CATEGORIAS:
            for c, x in idx.get((cat, d), ()):
                criadas.append(c)
                if x:
                    canceladas.append(x)
        d += timedelta(days=1)
    criadas.sort()
    canceladas.sort()
    pontos = []
    for k in recuos:
        em = ancora - timedelta(days=k)
        pontos.append(bisect_left(criadas, em) - bisect_left(canceladas, em))
    return pontos


def _feriado(noite: date) -> str | None:
    if noite in FERIADOS:
        return FERIADOS[noite]
    amanha = noite + timedelta(days=1)
    return f"Véspera de {FERIADOS[amanha]}" if amanha in FERIADOS else None


def montar(semente: int | None = None):
    reservas = gerar_reservas() if semente is None else gerar_reservas(semente)
    concorrencia = gerar_concorrencia()
    idx = _indice_noites(reservas)
    total_quartos = sum(q for q, _ in CATEGORIAS.values())

    calendario, sim = [], {e: {"antes": 0.0, "depois": 0.0} for e in ELASTICIDADES}
    receita_carteira = 0.0
    for i in range(JANELA):
        noite = HOJE + timedelta(days=i)
        ly, em_ly = noite - ANO, HOJE - ANO
        conc = concorrencia[noite]
        abertos = [c["preco"] for c in conc if not c["esgotado"]]
        esgotados = sum(c["esgotado"] for c in conc)
        mediana_std = statistics.median(abertos) if abertos else None
        evento = EVENTOS.get(noite)
        cats, vendidos_total, vendidos_ly = {}, 0, 0
        for cat, (quartos, base) in CATEGORIAS.items():
            otb = carteira(idx, cat, noite, HOJE)
            otb_ly = carteira(idx, cat, ly, em_ly)
            final_ly = carteira(idx, cat, ly, ly + timedelta(days=1))
            atual = preco_tabela(noite, cat)
            mediana = mediana_std * base / CATEGORIAS["Standard"][1] if mediana_std else None
            s = sugerir(Noite(cat, atual, otb / quartos, otb_ly / quartos, i, esgotados,
                              len(conc), mediana, evento), FAIXAS[cat])
            cats[cat] = {"quartos": quartos, "vendidos": otb, "vendidos_ano_anterior": otb_ly,
                         "atual": atual, "sugerido": s.preco, "acao": s.acao,
                         "variacao": s.variacao, "motivos": s.motivos}
            vendidos_total += otb
            vendidos_ly += otb_ly
            # Simulação: o que falta vender segue o ritmo do ano anterior, corrigido pelo preço.
            receita_carteira += otb * atual
            livres = quartos - otb
            ritmo_ly = max(final_ly - otb_ly, 0)
            for e in ELASTICIDADES:
                sim[e]["antes"] += min(livres, ritmo_ly) * atual
                procura = ritmo_ly * (s.preco / atual) ** (-e)
                sim[e]["depois"] += min(livres, procura) * s.preco
        calendario.append({
            "data": noite.isoformat(), "antecedencia": i, "evento": evento,
            "feriado": _feriado(noite),
            "ocupacao": round(vendidos_total / total_quartos, 3),
            "ocupacao_ano_anterior": round(vendidos_ly / total_quartos, 3),
            "concorrentes_esgotados": esgotados, "mediana_concorrencia": mediana_std,
            "concorrentes": conc, "categorias": cats,
        })

    buracos = [
        {"data": n["data"], "antecedencia": n["antecedencia"], "ocupacao": n["ocupacao"],
         "ocupacao_ano_anterior": n["ocupacao_ano_anterior"],
         "livres": total_quartos - round(n["ocupacao"] * total_quartos)}
        for n in calendario[:21]
        if n["ocupacao"] < 0.5 or n["ocupacao"] < n["ocupacao_ano_anterior"] - 0.10
    ]

    pace, recuos = [], range(120, -1, -1)
    mes = HOJE.replace(day=1)
    for _ in range(3):
        prox = (mes + timedelta(days=32)).replace(day=1)
        dias_antes_hoje = (mes - HOJE).days
        atual = _curva_pace(idx, mes, prox, mes, recuos)
        anterior = _curva_pace(idx, mes - ANO, prox - ANO, mes - ANO, recuos)
        # este ano só existe até hoje: corta os pontos que ainda estão no futuro
        atual = [v if k >= dias_antes_hoje else None for k, v in zip(recuos, atual)]
        pace.append({"mes": mes.isoformat(), "dias_ate_o_mes": dias_antes_hoje,
                     "recuos": list(recuos), "este_ano": atual, "ano_anterior": anterior,
                     "capacidade": total_quartos * (prox - mes).days})
        mes = prox

    return {
        "hotel": "Hotel Quarenta (fictício)", "hoje": HOJE.isoformat(), "quartos": total_quartos,
        "categorias": {c: {"quartos": q, "piso": FAIXAS[c].piso, "teto": FAIXAS[c].teto}
                       for c, (q, _) in CATEGORIAS.items()},
        "reservas_no_historico": len(reservas),
        "calendario": calendario, "buracos": buracos, "pace": pace,
        "simulacao": {"receita_na_carteira": round(receita_carteira, 2),
                      "cenarios": [{"elasticidade": e, "antes": round(v["antes"], 2),
                                    "depois": round(v["depois"], 2)} for e, v in sim.items()]},
    }, reservas, concorrencia


def gravar(raiz: Path) -> dict:
    dados, reservas, concorrencia = montar()
    (raiz / "painel" / "dados.json").write_text(json.dumps(dados, ensure_ascii=False), encoding="utf-8")
    pasta = raiz / "dados"
    pasta.mkdir(exist_ok=True)
    with open(pasta / "reservas.csv", "w", newline="", encoding="utf-8") as f:
        w = csv.writer(f)
        w.writerow(["codigo", "categoria", "canal", "criada", "chegada", "noites", "valor", "cancelada_em"])
        for r in reservas:
            w.writerow([r.codigo, r.categoria, r.canal, r.criada, r.chegada, r.noites, r.valor, r.cancelada_em or ""])
    with open(pasta / "concorrencia.csv", "w", newline="", encoding="utf-8") as f:
        w = csv.writer(f)
        w.writerow(["noite", "concorrente", "preco", "esgotado"])
        for d, linha in concorrencia.items():
            for c in linha:
                w.writerow([d, c["nome"], c["preco"] or "", int(c["esgotado"])])
    return dados
