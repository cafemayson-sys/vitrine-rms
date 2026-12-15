# Vitrine RMS

Noventa noites. Um preço por noite. Um motivo por preço.

Um motor de revenue management feito do zero, com dados fictícios, de ponta a ponta: gera o histórico,
lê a carteira, sugere o preço, explica o porquê e mede o efeito. Projeto de portfólio de Mayson Café.

Painel no ar: https://cafemayson-sys.github.io/vitrine-rms/

![Painel no computador](prints/computador.png)

## Como rodar em 2 comandos

Precisa de Python 3.10 ou mais novo (no Windows, `py` no lugar de `python` também funciona). O painel não usa nenhuma biblioteca de fora.

```
python vitrine.py
```

Gera os dados, sobe o painel em `http://localhost:8000` e abre o navegador.

```
python -m pip install pytest && python -m pytest
```

Roda os 17 testes.

## O problema

Hotel pequeno vende com tabela fixa. A tabela não sabe que a noite já encheu, que o concorrente esgotou ou que tem
congresso na cidade. Quem sabe é o revenue manager, olhando planilha às oito da manhã.

Este projeto faz essa leitura noite a noite, categoria a categoria. E escreve o motivo, porque preço sem motivo
ninguém aprova.

## O que tem aqui

| Peça | Arquivo | O que faz |
|---|---|---|
| Gerador | `vitrine_rms/dados.py` | Dois anos de reservas e a leitura de preço de 5 concorrentes |
| Motor | `vitrine_rms/motor.py` | Sugere o preço de uma noite e diz por quê |
| Montagem | `vitrine_rms/painel.py` | Calendário, pace, buracos e simulação antes e depois |
| Painel | `painel/` | HTML, CSS e JavaScript puros, lendo um JSON |
| Testes | `tests/` | Motor e gerador, com pytest |

## Como os dados foram gerados

Tudo sai de uma semente. Mesma semente, mesmos dados.

- **Hotel Quarenta**, fictício: 40 quartos em três categorias (24 Standard, 12 Superior, 4 Luxo).
- **Dois anos de estadias**, de dezembro de 2024 a novembro de 2026, mais as reservas futuras já na carteira.
  O painel é lido na manhã de 1º de dezembro de 2026. Reserva criada depois disso não existe.
- **Sazonalidade** por mês, com fim de semana mais forte.
- **Feriados nacionais**, com Carnaval, Sexta-feira Santa e Corpus Christi calculados pela Páscoa
  (algoritmo de Meeus). Véspera de feriado e Réveillon lotam mais.
- **Eventos da cidade**, inventados e com data por regra: festival de verão, feira de negócios, congresso, maratona.
- **Ruído semanal**: semanas boas e ruins que não se repetem de um ano para o outro. É o que dá sinal ao pace.
- **Antecedência** sorteada, mais longa em feriado e evento. **Estadia** de 1 a 5 noites.
- **Cancelamento** por canal (agência online cancela mais). Cancelamento que acontece depois de hoje ainda não é
  conhecido: a reserva conta como viva, como na vida real.
- **Capacidade respeitada**: os pedidos são processados na ordem do tempo. Quem pede primeiro leva o quarto,
  cancelamento devolve, pedido sem quarto é negado. Um teste garante que nenhuma noite vende mais do que o hotel tem.
- **Concorrência**: 5 hotéis fictícios com preço por noite e chance de esgotar que sobe com a pressão de demanda.
  É a leitura de hoje para as próximas 120 noites, como faria um rate shopper.

Resultado da semente padrão: 10.461 reservas. Os arquivos ficam em `dados/reservas.csv` e `dados/concorrencia.csv`
para quem quiser conferir na planilha.

## O motor

Uma função pura. Entra a noite, sai o preço e a lista de motivos. Sem rede, sem banco, sem relógio.

Quatro sinais, somados:

1. **Ocupação contra a antecedência.** Acima de 85%, sobe 15%. Acima de 70%, sobe 8%. Perto (até 14 dias) e abaixo
   de 40%, desce 10%. Longe (15 a 45 dias) e abaixo de 25%, desce 5%. Longe e vazio além disso não é pânico.
2. **Pace contra o ano anterior**, na mesma antecedência e no mesmo dia da semana (364 dias antes). 20% à frente,
   sobe 5%. 20% atrás, desce 5%. Se o ano anterior vendeu menos de 15%, a comparação não vale e não entra.
3. **Mercado.** Três ou mais de cinco concorrentes esgotados, sobe 10%. Preço mais de 10% abaixo da mediana de quem
   ainda vende, com a casa meio cheia, sobe 5%.
4. **Evento na cidade**, sobe 10%.

Depois, os limites. O ajuste somado fica entre menos 20% e mais 30%. O preço final respeita o piso e o teto de cada
categoria, definidos pelo dono, nunca pela máquina. Variação abaixo de 2% vira "manter". Cada limite que age vira
motivo também.

Exemplo real do painel, Standard no Natal:

> 71% dos quartos já vendidos: procura firme, preço sobe 8%.
> Vendas 70% à frente do ano passado nesta mesma altura: preço sobe 5%.
> 5 de 5 concorrentes esgotados: quem ainda procura quarto paga mais, preço sobe 10%.
> Parou no preço máximo definido pelo dono (R$ 560).

## Decisões de arquitetura

- **Regra escrita antes de modelo.** Um motor de regras dá para ler, discutir e testar linha por linha. Modelo
  estatístico vem quando houver histórico de acerto para comparar.
- **Função pura no centro.** O motor não sabe de onde vêm os números. Dá para trocar o gerador por um PMS de
  verdade sem mexer nele.
- **Sem dependência.** Só a biblioteca padrão do Python. O painel é HTML estático lendo um JSON: abre em qualquer
  lugar e hospeda de graça.
- **Sugere, não aplica.** O painel mostra preço e motivo. Quem aplica é gente.

## Antes e depois: o que o número diz

Aplicar as sugestões rende **0,2% a mais** na receita das 90 noites, na hipótese central. Pequeno. É o que o número diz.

O método:

- A carteira já vendida não muda.
- O que falta vender segue o ritmo do ano anterior na mesma antecedência, limitado pelos quartos livres.
- A procura reage ao preço sugerido por uma elasticidade. Elasticidade é hipótese, não medição. Por isso o painel
  mostra três (0,6, 1,0 e 1,4), e o sinal do resultado não muda entre elas.

Por que o ganho é pequeno: neste hotel fictício poucas noites estão perto de lotar, e preço só rende muito quando
falta quarto. Subir preço em noite vazia não paga a conta. Um motor que prometesse 15% aqui estaria mentindo.

## Testes

17 testes, em menos de 2 segundos.

- **Motor:** determinismo, cada sinal isolado, base de pace pequena demais, teto e piso do dono, limite do ajuste
  somado, e nenhum motivo com travessão.
- **Gerador:** Páscoa e Carnaval de 2026 e 2027, mesma semente gera os mesmos dados, nenhuma noite vende acima da
  capacidade, nada criado depois de hoje, e todo preço sugerido dentro da faixa.

## Limitações

- **Dados sintéticos.** O gerador tem as regras que eu escrevi. Um hotel real tem surpresas que ele não tem.
- **Feriado móvel quebra o pace.** O Carnaval de 2027 cai em outra semana que o de 2026. Comparar 364 dias antes
  compara Carnaval com semana comum.
- **Categoria pequena é ruidosa.** No Luxo, um quarto é 25% de ocupação. O pace ali oscila demais.
- **O motor lê categoria por categoria.** O hotel inteiro pode estar atrás do ano anterior sem nenhuma categoria
  disparar o sinal. A lista de buracos existe para mostrar isso.
- **Elasticidade é suposição.** A simulação mostra a sensibilidade, não prova o resultado.
- **Sem restrição de estadia.** Mínimo de noites e fechamento de canal ficam de fora.

## Próximos passos

1. Comparar feriado móvel com feriado (Carnaval com Carnaval), não com o mesmo dia da semana.
2. Juntar categorias pequenas no sinal de pace.
3. Registrar cada sugestão e o que aconteceu depois, para medir o acerto do motor antes de qualquer automático.
4. Medir a elasticidade com teste de preço, em vez de supor.
5. Trocar o gerador por um conector de PMS, mantendo o motor intacto.

## Sobre os dados

Hotel, cidade, eventos, concorrentes e reservas são inventados. Nenhum dado real, nenhum nome real de hotel,
operadora ou pessoa, nenhum segredo. O código foi escrito do zero para este projeto.

## Licença

MIT. Veja `LICENSE`.
