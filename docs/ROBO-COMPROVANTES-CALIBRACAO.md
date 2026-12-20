# Robô de comprovantes · regras técnicas (documento público e genérico)

Este arquivo fica em repositório PÚBLICO: só regras técnicas e exemplos fictícios. Casos reais, valores, nomes e números de acerto ficam no armazenamento privado da Sorelly (documento de calibração e planilha de pendências).

## 1. O que o robô faz
- Lê cada comprovante com a IA (modelo fixo `claude-sonnet-5-5`) e classifica contra o lançamento: conta, valor, parcelas, duplicidade, divergência.
- Não confirma pagamento, não corrige valor e não grava conta em lançamento enquanto `gravarOficial` e `corrigirValor` estiverem falsos.
- Quando lê: ao anexar ou trocar o arquivo (gancho em `estado-modulo.js`); a cada 15 minutos (fila de retentativa e estoque antigo); revisão às 12h e 17h de Brasília, que reavalia todas as pendências com leituras guardadas, sem pagar de novo; botão Executar agora.
- Custo: cache por arquivo, reserva por arquivo na fila e teto mensal (`orcamentoMensal`). Gasto = tokens reais somados da tabela de leituras.
- Estado: `sorelly.robo_comprovantes_estado`; fila: `sorelly.robo_comprovantes_fila`; leituras: `sorelly.comprovante_leitura`. Nunca no módulo `pag` (a tela apaga chaves que não conhece).

## 2. Classificações
`Confirmável com segurança` · `Identificar a conta` · `Corrigir valor` · `Duplicado` · `Sem comprovante` · `Decisão humana` · `Preso por erro do sistema`.
Decisão humana inclui: beneficiário pessoa física ou outro CNPJ sem conta no Admin, banco externo, conta fora do cadastro do motor, conta ambígua, mesmo arquivo em vários pagamentos, comprovante ilegível ou agendado.

## 3. Limites conhecidos
- A leitura não captura o nome do pagador (só o banco de origem): não confere pagador diferente da revendedora.
- Rara resposta da IA fora do formato: a fila refaz (até 5 tentativas).
- Comprovante compartilhado por mais de um pagamento nunca é "confirmável": vai para decisão humana.

## 4. Exemplos fictícios
| Situação | Resultado |
|---|---|
| Valor e conta batem, arquivo exclusivo | Confirmável com segurança |
| Admin sem conta, comprovante vai para uma conta da empresa | Identificar a conta |
| Comprovante R$ 100,00 x lançamento R$ 400,00 | Corrigir valor |
| Mesmo identificador de transação em dois pagamentos | Duplicado |
| Admin diz conta A, comprovante é da conta B | Decisão humana (nunca troca conta escolhida por pessoa) |

## 5. Como registrar um caso novo
No registro privado: acerto, o que o robô fez, o que era certo, aprendizado. Aqui, só a regra técnica, com exemplo fictício.
