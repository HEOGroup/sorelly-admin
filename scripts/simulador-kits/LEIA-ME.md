# Simulador de kits (estudo, fora do motor em uso)

Compara a conta atual do kit com uma proposta, em acertos reais. **Não muda o motor nem grava em banco, DevMaster ou tela.**
O motor em uso continua em `src/apps/montagem/domain/composicao-kit.js` (`ordemSeparacao`).

## Rodar (dentro da pasta do projeto)

```
node scripts/simulador-kits/rodar.cjs                # baixa tudo de novo (cerca de 5 minutos)
node scripts/simulador-kits/rodar.cjs --sem-extrair  # reusa os dados já baixados: mesmo resultado
```

| Variável | Para quê | Padrão |
|---|---|---|
| `SIM_SAIDA` | pasta dos resultados | `Downloads/simulador-kits` |
| `SIM_DADOS` | pasta dos dados brutos | `SIM_SAIDA/dados-brutos` |
| `SIM_ATE` | ignora condicional fechada depois desta data (AAAA-MM-DD) | sem corte |
| `SORELLY_RAIZ` | pasta do projeto com `.env.local` | pasta atual |

Os dados têm nome de revendedora. Eles ficam fora do projeto e nunca vão ao Git.

## Passos

| Arquivo | O que faz |
|---|---|
| `1-extrai-cabecalhos` | condicionais (`dmafi`) e vendas (`dmach`) de 2026 |
| `2-extrai-itens` | itens (`dmafj`, `dmaci`), produtos, configuração do kit, acertos e kits do admin |
| `3-ciclos` | junta condicional, reposição e venda por ID; classifica pelo grupo oficial; valida |
| `4-calibra` | mede BETA: quanto a venda sobe quando o tipo recebe mais peças |
| `5-teste-composicao` | ajusta em ciclos enviados em agosto e setembro; testa em ciclos enviados de outubro em diante |
| `6-teste-valor` | testa qual média prevê melhor a próxima venda |
| `7` e `7b` | mede se a mistura muda o total vendido ou só troca uma venda por outra |
| `8-simula` | escolhe os 50 casos; roda o motor atual (funções do sistema) e a proposta |
| `9-entrega` | grava CSV e JSON; faz as checagens finais |

Fórmulas e parâmetros: `modelo.cjs` (topo do arquivo) e `8-simula.cjs` (constante `P`).

## Cuidado

- O ano 2026 está fixo em `1`, `2`, `3`, `6` e `8`.
- A tabela do kit é a salva hoje. O sistema não guarda a tabela de cada data passada.
- Todos os parâmetros são propostos. Nenhum é regra aprovada.


## Motor 3.0 (15/12/2026): passos 10 a 13
A conta agora mora em `src/apps/montagem/domain/motor-kits.js` e `motor-kits-ciclos.js`. A tela e estes testes usam os mesmos arquivos.

| Passo | O que faz | Lê | Escreve |
|---|---|---|---|
| 10-ciclos-motor | Ciclos de todas e referência das semelhantes | dados-brutos já baixados | ciclos-motor.json, referencia-motor-kits.local.json |
| 11-suspensao | Regras de 2, 3 e 4 acertos sem venda contra o acerto seguinte | ciclos-motor.json | teste-suspensao.json |
| 12-comparacao | Motor atual x anterior x 3 cenários, 50 acertos, valor, estabilidade, sensibilidade | ciclos-motor.json, casos.json | comparacao-motores.json |
| 13-ao-vivo 012345 ... | Roda o servidor da tela com leitura ao vivo | DevMaster (GET) e banco | ao-vivo.json |
| 14-composicao-real | Kits enviados por faixa de valor contra a tabela oficial | kits-reais.json, ciclos-motor.json (passo 10) | composicao-real.json, 6-composicao-real-por-faixa.csv |
| 15-causas | Peso do histórico por categoria e erros de classificação | kits-reais.json, ciclos-motor.json | só na tela |
| 16-proporcionalidade | Enviado x motor anterior x novo, por faixa e desempenho | SIM_MOTOR_ANTERIOR=arquivo, casos.json | proporcionalidade.json |
| 17-referencia-no-banco | Leva a referência ao servidor publicado | dados/motor-kits/referencia.local.json | linha motorref no banco |

Rodar o 13 com `PGOPTIONS="-c default_transaction_read_only=on"`: o banco recusa qualquer gravação.
Atualizar a referência da tela: rodar 1, 2 e 10 e copiar `referencia-motor-kits.local.json` para `dados/motor-kits/referencia.local.json` (fora do Git, só totais, sem nome nem código).
Casos extremos com dados inventados: `node scripts/testar-motor-kits.mjs`.
