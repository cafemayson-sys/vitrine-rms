# Design da Vitrine RMS

Direção própria, escolhida para este projeto. Não usa a Maré Petróleo nem a marca da A THE ONE.

## Tokens

| Nome | Hex | Uso |
|---|---|---|
| papel | `#F3F2F6` | fundo, lilás frio |
| cartão | `#FBFAFD` | célula do calendário e painel de detalhe |
| tinta | `#231A2E` | texto e botão ativo |
| apoio | `#6E6878` | texto secundário |
| régua | `#D8D5DF` | divisórias |
| ameixa | `#5B3A73` | ocupação e linha deste ano |
| sobe | `#A3246B` | preço que sobe |
| desce | `#2D5BD7` | preço que desce |

Tipografia: Bricolage Grotesque nos títulos, IBM Plex Sans no corpo, com algarismos tabulares. Sem caixa-alta em
rótulo, sem fonte mono.

## A única ousadia

O calendário de 90 noites. Cada noite é um copo que enche na altura da ocupação. O número por cima é o preço
sugerido, em magenta se sobe e em azul se desce. O resto da página fica quieto.

## Molde da tela

```
Computador (1280)                          Celular (375)
+------------------------------------+     +-------------------+
| assinatura                         |     | assinatura        |
| Noventa noites.                    |     | Noventa noites.   |
| Um preço por noite.                |     | Um preço...       |
| Um motivo por preço.               |     | resumo            |
| resumo em uma frase                |     +-------------------+
+------------------------------------+     | Calendário        |
| Calendário        [Std][Sup][Lux]  |     | [Std][Sup][Lux]   |
| +----------------------+ +-------+ |     | grade 7 colunas   |
| | grade 7 colunas      | |detalhe| |     | (3 meses)         |
| | dez, jan, fev        | |fixo   | |     | detalhe abaixo,   |
| +----------------------+ +-------+ |     | com "Voltar"      |
+------------------------------------+     +-------------------+
| Pace          [dez][jan][fev]      |     | Pace (gráfico)    |
| gráfico de linha, hoje marcado     |     +-------------------+
+------------------------------------+     | Buracos em pilha  |
| Buracos: data | barra | ação       |     +-------------------+
+------------------------------------+     | Antes e depois    |
| Antes e depois: veredito | tabela  |     | veredito, tabela  |
+------------------------------------+     +-------------------+
```

## Fluxo

1. Abre na noite de hoje selecionada.
2. Toca numa noite: o detalhe mostra preço atual riscado, sugerido e os motivos das três categorias.
3. No celular, o detalhe fica abaixo da grade e tem o botão "Voltar ao calendário".
4. Troca a categoria: a grade inteira recolore.
5. Troca o mês do pace: a curva redesenha.
