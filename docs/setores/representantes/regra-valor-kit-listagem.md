# Regra do valor do kit na listagem (versão 1, 20/12/2026)

Origem: análise de 147 kits de 18 listagens (18, 19 e 21/12/2026). Cada kit tem a sugestão do Claude e o valor definido pelo Marcus. Dados por revendedora (dado real, fora do Git): `kits-valores-definidos-18-21-12-2026.local.csv`.
Objetivo do Marcus: padronizar para ele não definir kit por kit, e subir o valor o máximo possível no Natal.

## 1. Regra (usar em toda listagem nova)

**Venda de referência** = a MAIOR entre: média, folha (teto R$ 2.000,00) e app (teto R$ 2.000,00).
- Média: média dos últimos 3 dias de venda (regra de sempre).
- Folha: valor que a revendedora informa na listagem (PDF). Vale mais que o app.
- App: venda desde o último acerto.

| Venda de referência | Kit |
|---|---|
| até R$ 749,00 | R$ 7.000,00 |
| R$ 750,00 a R$ 1.399,00 | R$ 8.000,00 |
| R$ 1.400,00 a R$ 1.599,00 | R$ 10.000,00 |
| R$ 1.600,00 a R$ 2.499,00 | R$ 12.000,00 |
| R$ 2.500,00 a R$ 2.999,00 | R$ 15.000,00 |
| R$ 3.000,00 ou mais | R$ 17.000,00 |
| Média de R$ 5.000,00 ou mais | R$ 25.000,00 (regra do Marcus de 17/12) |

Piso: kit atual de R$ 10.000,00 ou mais E venda de referência de R$ 1.000,00 ou mais = no mínimo R$ 12.000,00.
Sem histórico: R$ 7.000,00, ou 8.000,00 se folha/app forem de R$ 750,00 a R$ 1.399,00.

## 2. O que NÃO é automático (o Claude marca "revisar")

- **Encomenda monta** (kit com encomenda): o Marcus põe 13k a 17k. O sistema ainda não tem o dado. Claude sugere a regra e marca "revisar: encomenda?".
- **Média de R$ 2.500,00 ou mais**: 15k, 17k ou 20k dependem de folha e app. O 20k só apareceu com média e folha de R$ 3.000,00 ou mais.
- **Sem histórico** e **kit atual de R$ 14.000,00 ou mais**.
- **Venda de referência a menos de 8% de um corte da tabela** (ex.: R$ 1.560,00 a R$ 1.599,00).
- **Condicional sem kit definido**: "aguardar" ou "retirar da listagem" é decisão do Marcus.

## 3. O que a análise mostrou

| Medida | Sugestão antiga (só média) | Regra v1 |
|---|---|---|
| Acerto exato (139 kits sem encomenda) | 50% | 63% (intervalo de 95%: 56% a 71%) |
| Erro de até 1 degrau | 78% | 91% |
| Só 21/12 (28 kits) | 36% | 68% |
| Regra ajustada só com 18/12, testada em 19 e 21/12 | 47% | 49% (tabela pura) |

- Limite honesto: a regra v1 foi montada olhando todos os dados. Em teste puro no tempo, o acerto exato fica perto de 50% a 60%. O erro de 1 degrau (91%) é o número mais firme.
- Falta de venda do ciclo era o erro principal da sugestão antiga: Claude usava só a média. Folha e app de R$ 1.600,00 ou mais levam a 12k mesmo com média baixa.
- Kit atual baixo segura o valor. Kit atual abaixo de R$ 9.000,00 com venda abaixo de R$ 1.600,00: Marcus deixa 7k ou 8k (22 das 25 reduções).
- O 10k quase não aparece (só 7 kits na faixa de média R$ 1.000,00 a R$ 1.600,00). O Marcus pula de 8k para 12k.
- Subida por data (sobre a sugestão antiga): 18/12 −3,0%, 19/12 +8,3%, 21/12 +10,9%. A partir de 19/12 o Claude também passou a mostrar a folha.
- Testes que PIORARAM e ficaram de fora: "subir 1 degrau para todos" (acerto cai para 55% a 58% e passa o valor dele em 34 a 45 kits); "kit atual abaixo de R$ 7.700,00 vira 7k" (acerto cai para 57%).
- Por representante, a regra v1 acerta mais em Dayanne (100%), Jessica Castro (100%), Marciane (89%) e Jessica Tobias (88%). Acerta menos em Veridiana (40%) e Lysie (45%): nessas, o Marcus subiu muito por folha alta com média baixa.
- Dados que faltam: encomenda no sistema; valores do Marcus para Francieli, Edlaine, Fabila (17/12), Lysie (18/12), Nagela e Jessica Tobias (19/12); Vanessa e Ana Claudia de 18/12 não foram recuperadas.

## 4. Como o Claude usa daqui para frente

1. Puxar kit atual, média (3 dias), folha (PDF) e app.
2. Aplicar a regra v1. Escrever "Sugestão (regra v1)" e, se for o caso, "revisar" com o motivo.
3. O Marcus só mexe nos "revisar" e nos que ele quiser. O resumo final usa o valor DELE.
4. Cada listagem nova com valores do Marcus entra no CSV e a análise é refeita (mesmo método) para ajustar os cortes.
5. Passo seguinte (só com ordem do Marcus): levar a regra para o sistema como sugestão automática.

## 5. Regra de encomenda (20/12/2026, Marcus)

Todo kit **acima de R$ 17.000,00** leva a marca **"encomendas monta"** no relatório. Quando o kit definido passa de R$ 17.000,00, o Claude escreve "(encomendas monta)" ao lado do valor. Primeiro caso: Jessica Castro, 21/12 (R$ 25.000,00 e R$ 20.000,00). A base `.local.csv` ganhou a listagem da Jessica Castro de 21/12.
