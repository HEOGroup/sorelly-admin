# Contas Automáticas 2.0: regra oficial do direcionamento automático do Pix da representante

Versão do motor: **2.0.0** · Sistema: **v0.21.441** · Escrito em 06/12/2026 (especificação da direção).
Estado: **implementado e testado na 3110. Não homologado. Não publicado.** O motor nasce DESLIGADO.
Tela: Financeiro › Pagamentos › Regras automáticas. Fila manual: Financeiro › Pagamentos › Direcionar.

Este arquivo é a fonte única das regras. Se o código e este texto discordarem, corrigir os dois no mesmo dia.

## 1. Objetivo e escopo

- Dar a conta do Pix para a representante sem esperar uma pessoa, com regra fixa e rastro completo.
- Vale só para **pedido de Pix de representante** (admin das representantes). Cartão e link seguem as regras que já existiam.
- Direcionar **não é** confirmar. O motor nunca confirma pagamento, nunca dá baixa e nunca mexe em venda, acerto ou comissão.
- Um motor só. `planoPixRep` é a porta única: motor 2.0 desligado = vale o motor anterior (v0.21.439); ligado = vale o 2.0, e só no servidor.

## 2. Onde mora cada parte

| Parte | Arquivo |
|---|---|
| Regras (peça pura, sem banco e sem relógio) | `src/apps/montagem/domain/contas-automaticas.js` |
| Rodada no servidor, reserva atômica, estado, simulação | `src/server/robo-noturno.js` (`rodarContasAutomaticas`) |
| Trava "a primeira gravação vence" | `src/server/trava-direcionamento.js` |
| Configuração gravada | `dp.ca2` (módulo `dpc`): operações `ca2_ativa`, `ca2_faixa`, `ca2_vig`, `ca2_titulo` |
| Reservas e preferência | chaves `ca2r` e `ca2p` do módulo `pag` |
| Rota | `/api/automatico/direcionar?ca2=` (`1` agendador, `estado`, `simular`, `liberar`) |
| Tela | `src/apps/montagem/pages/PagamentosAutomaticos.js` |
| Testes | `scripts/testar-contas-automaticas.mjs` (84 verificações, dados inventados) |

## 3. Ordem de precedência (sempre a mesma)

```
Pedido de Pix da representante
        │
 0. Segurança ── não passa ──► fica na fila (ou é recusado)
        │
 1. Passou de 10 minutos sem conta? ── sim ──► menor saldo dos 4 CNPJs  (origem: 10 minutos)
        │ não
 2. Faixa ativa e no horário? ── não ──► fila manual (o relógio dos 10 minutos continua)
        │ sim
 3. Acerto tem maquininha ou link de um CNPJ? ── sim ──► menor saldo desse CNPJ
        │ não
 4. Configuração da faixa: conta, CNPJ, automática, prestador
        │
 5. Destino alternativo previsto (Itaú Marco PJ ou menor saldo dos 4 CNPJs)
```

| Nível | Regra |
|---|---|
| 0 | Só pedido de representante, na fila, Pix, com acerto e valor válidos. Fora: pedido com comprovante ou recebimento, pedido repetido, pedido em atendimento (com rascunho de conta), demonstração. |
| 1 | Contingência de 10 minutos. Detalhe na seção 6. |
| 2 | A faixa do Pix precisa estar Ativada, com conta escolhida, e a representante Ligada. "Por horário" só vale dentro da vigência. Pedido reaberto por uma pessoa só volta ao automático pela contingência. |
| 3 | Maquininha ou link pago no acerto manda no CNPJ. Maquininha e link de CNPJs diferentes: se só há links, vale o CNPJ com a maior soma; nos outros casos fica manual. A conta fixa da Getnet (linha Sorelly) continua valendo. |
| 4 | Vale a Conta da faixa (seção 4). |
| 5 | Só os destinos alternativos escritos neste documento. Sem regra válida, o pedido fica na fila. |

## 4. Faixas, conta e horário (por representante)

- Faixa 1: Pix **até R$ 1.000,00, inclusive**. Faixa 2: **acima de R$ 1.000,00**. Cada Pix é avaliado sozinho (não soma os outros Pix do acerto).
- **Não existe valor máximo** de Pix no motor 2.0.
- Cada faixa tem três controles independentes: Conta, Horário e Ativação. São seis controles por representante. Mudar um não muda os outros.

| Conta escolhida (menu desde 07/12/2026) | Faixa | O que o motor faz |
|---|---|---|
| Menor saldo do CNPJ NN | 1 e 2 | Menor saldo informado entre as contas elegíveis desse CNPJ |
| Conta específica da empresa | 1 e 2 | Essa conta, se estiver elegível |
| Obrigação de Negociações (prestador ou fornecedor, um vencimento) | só 2 | Essa obrigação primeiro; sem saldo nela, a regra dos títulos (seção 8) |

- Faixa 1 aceita **só conta bancária da empresa**: os CNPJs aparecem direto no menu. Faixa 2: Empresa e Obrigações.
- A opção "Automática" geral (menor saldo dos quatro CNPJs) e a "seleção automática de prestador" **saíram do menu** (07/12/2026). Quem já tinha continua funcionando no motor, mas a tela marca "Corrigir" para o Financeiro escolher. Nada é trocado sozinho.
- **Trava no servidor (07/12/2026):** a gravação do módulo `dpc` confere toda faixa que mudou de conta ou foi ativada com a mesma função do motor (`ca2DestinoValido`, em `src/server/trava-ca2.js`). Inválida volta ao que estava guardado. Vale para tela, tela antiga e chamada direta.

| Horário | Quando vale |
|---|---|
| 24 horas | Sempre que a faixa estiver ativada |
| Por horário | Só dentro da vigência do controle geral |

## 5. Controle geral de horário

- Atalhos: Noturno (18h às 8h), Final de semana (sexta 18h a segunda 8h), Feriado (véspera útil 18h ao próximo dia útil 8h), Personalizado, Desativar. O atalho só preenche início e término; vale depois de "Salvar vigência".
- Fuso: America/Sao_Paulo. A vigência é gravada em milissegundos e **avaliada no servidor**. Nenhum relógio de navegador decide.
- Fim da vigência vale na hora: o próximo pedido "Por horário" já fica manual. Faixa em 24 horas não depende da vigência.
- Ao começar a vigência, a rodada seguinte atende os pedidos elegíveis que estavam acumulados na fila.
- A tela mostra: estado atual, início, término e próxima mudança.

## 6. Contingência de 10 minutos (sempre ligada com o motor 2.0)

- Relógio: conta de quando o pedido entrou na fila (`recebidoEm`), de quando a forma mudou para Pix ou de quando uma pessoa reabriu.
- Destino: conta de **menor saldo informado** entre as contas elegíveis dos CNPJs 34, 46, 59 e 67.
- Ignora maquininha, link e configuração da representante. **Nunca** usa prestador. **Nunca** usa o Itaú Marco PJ.
- Vale com a automação desativada, fora da vigência e com a faixa desativada.
- Origem gravada: "Automático — 10 minutos".
- Depois de uma queda do servidor, a rodada seguinte lê a fila e atende o que passou do prazo. Nada fica guardado na memória.
- Sem conta elegível, o motor **não inventa conta**: o pedido fica na fila com o aviso de falha (em vermelho no Direcionar).

## 7. Contas bancárias da empresa

- Fonte única do saldo: Financeiro › Contas bancárias (último saldo informado). O motor não desconta Pix pendente e **nunca altera saldo**.
- Fora da escolha: conta bloqueada, caixa, rotativa, garantida, conta sem saldo informado, conta sem chave Pix válida, CNPJ sem destino ativo.
- Empate de saldo: desempate técnico fixo (número do CNPJ e depois nome da conta), só para a escolha ser sempre a mesma.

## 8. Prestadores, títulos e vencimentos

- Fonte: Financeiro › Pagamentos › Negociações. **Título = janela de pagamento** (prestador ou fornecedor + data de pagamento). Sem cadastro paralelo.
- **Fornecedor (07/12/2026, direção: Point e Pontual):** entra se o cadastro em Negociações aceita "Pix revendedora" e o destino FORNECEDOR do Direcionar está ativo, com chave Pix válida. O vínculo é o mesmo da ponte do Direcionar (`fornDoDestino`): o Pix vira lançamento "aguardando comprovante" na obrigação certa. A classificação do cadastro não muda.
- Um título entra como destino se: tem dívida em aberto, o prestador tem chave Pix válida, o vínculo com Negociações é único, o Financeiro não bloqueou, o vencimento está na janela e o saldo disponível comporta o Pix.
- Quando o **motor escolhe sozinho** um título novo para a representante: só com dívida real **acima de R$ 5.000,00** (07/12/2026; antes R$ 10.000,00). Título que ela já usa continua, mesmo abaixo disso.
- Quando o **Financeiro escolhe** a obrigação no menu: basta saldo disponível **acima de R$ 1.000,00** (a entrada de R$ 5.000,00 não se aplica).
- Bloqueado sempre: saldo disponível igual ou abaixo de R$ 1.000,00 (liquidação final é manual), sem chave Pix, bloqueado pelo Financeiro, fora da janela, vínculo duplicado.
- Ordem: vencidos primeiro (o mais antigo na frente).

| Dia do mês | Títulos que entram |
|---|---|
| 1 a 24 | Vencidos e os do mês corrente |
| 25 em diante | Os de cima e os que vencem até o dia 10 do mês seguinte, inclusive (dezembro vira o ano) |

- Preferência por representante: o motor mantém a representante no mesmo prestador (não faz rodízio a cada Pix). A preferência dinâmica (`ca2p`) é diferente da conta fixa escolhida na tela.
- Pix abaixo de R$ 200,00 que iria para prestador vai para o Itaú Marco PJ (regra antiga, preservada).

## 9. Reservas (regra crítica)

- **Saldo disponível = dívida real restante − Pix direcionados ainda sem comprovante.**
- A reserva nasce na hora de direcionar, na mesma gravação do pedido (transação com a linha travada). Duas rodadas ao mesmo tempo passam uma de cada vez; a segunda já vê a reserva da primeira.
- O automático **nunca quita** um título. Pix igual ou maior que o saldo disponível não entra inteiro.
- Título com saldo disponível **até R$ 1.000,00** fica bloqueado para o automático: a liquidação final é manual.
- A reserva vira o lançamento "aguardando comprovante" em Negociações (ponte já existente do Direcionar). Se essa segunda gravação falhar, a reserva continua valendo pelo registro `ca2r`.
- Reexecutar o mesmo pedido não reserva de novo (identidade = pedido + parcela).
- **O motor nunca libera reserva sozinho.** Reabrir ou corrigir um pedido mantém a reserva. Quem libera é a confirmação do pagamento ou uma pessoa do Financeiro (`ca2=liberar`).

Exemplo oficial (título de R$ 20.000,00):

| Pix | Resultado | Saldo disponível depois |
|---|---|---|
| R$ 8.000,00 | entra | R$ 12.000,00 |
| R$ 5.000,00 | entra | R$ 7.000,00 |
| R$ 3.000,00 | entra | R$ 4.000,00 |
| R$ 4.000,00 | não entra (quitaria) | R$ 4.000,00 |
| R$ 3.500,00 | entra | R$ 500,00 |
| R$ 500,00 | não entra (saldo até R$ 1.000,00) | R$ 500,00 |

Total direcionado: R$ 19.500,00. Restam R$ 500,00 para liquidação manual.

## 10. Divisão do Pix

- No máximo **dois Pix por solicitação**. Provisório: no máximo **duas contas diferentes por acerto** automático.
- O motor só divide quando o Pix é **maior** que o saldo disponível do título. A parcela do prestador preserva R$ 1.000,00 do título.
- Exemplo: Pix de R$ 6.000,00 e título com R$ 4.000,00 disponíveis → R$ 3.000,00 para o prestador + R$ 3.000,00 para outro título elegível; sem outro título, a sobra vai para o **Itaú Marco PJ**.
- Pix não dividido e nenhum prestador elegível → menor saldo dos quatro CNPJs.

## 11. Estados, concorrência e rastro

- Estados do pedido: fila → direcionado → (comprovante) → confirmado por uma pessoa.
- Funcionária e motor ao mesmo tempo: **vence a primeira gravação válida**. A segunda é recusada e nada é duplicado.
- Falha de entrega não cria reserva nova. Correção guarda o histórico.
- Cada pedido automático guarda: origem, regra, motivo em texto, contas consideradas, saldo usado, reservas, tempo de espera, rodada e versão do motor.
- Direcionar mostra a origem de forma discreta (coluna Modo "Automático", com a origem e o motivo na dica).

## 12. Comprovantes

- A leitura automática do comprovante (já existente) continua ajudando a conferir.
- **A IA não confirma pagamento.** A confirmação é sempre de uma pessoa.

## 13. Relatório

- Botão no canto esquerdo do título de Regras automáticas: Configuração / Relatório.
- Indicadores: total, manual, automático, 10 minutos, confirmado, aguardando, solicitações, direcionadas, tempo médio, fora do prazo, falhas, correções.
- Agrupa por dia, representante, CNPJ, banco, conta, prestador e tipo de direcionamento. Histórico linha a linha.
- Confirmado = conferência do Financeiro no acerto (a mesma leitura do Direcionar). O motor não confirma nada.
- Base: as parcelas (divisões) dos pedidos. Pedido dividido conta pelas parcelas, nunca de novo pelo total.

## 14. Invariantes (nunca podem falhar)

1. Nunca direcionar mais que a obrigação do título.
2. Nunca quitar título pelo automático.
3. Nunca reservar duas vezes o mesmo Pix.
4. Nunca confirmar pagamento sem uma pessoa.
5. Nunca alterar saldo de conta.
6. Nunca mexer em pedido já direcionado, pago ou em atendimento.
7. Nunca usar conta rotativa, garantida, bloqueada ou sem saldo informado.
8. Nunca inventar conta na contingência.
9. Soma das parcelas = valor do pedido.
10. Motor desligado = nada do 2.0 roda.

## 15. Ativação, reversão e ambientes

| Item | Regra |
|---|---|
| Ligar e desligar | Controle "Motor 2.0" na tela (grava `dp.ca2.ativa`). Desligar volta ao motor anterior na hora. |
| Produção (3000) | O agendador chama a rota de minuto em minuto (`vercel.json`). Só existe depois de publicar. Motor desligado: a rota não faz nada. |
| Homologação (3110) | A 3110 **lê o banco real**. Por isso o motor ali só **simula**: não direciona, não reserva e não grava. A configuração feita na 3110 fica num arquivo local à parte e não vai para a produção. |
| Simular fila | Botão na tela: mostra o que o motor faria com a fila agora. Nada é gravado. |

## 16. Cenários de teste (matriz)

`node --import ./scripts/lib/alias-src.mjs scripts/testar-contas-automaticas.mjs`

| Grupo | Assunto |
|---|---|
| A | Configurações por faixa (limite de R$ 1.000,00, conta, CNPJ, automática) |
| B | Horários, vigência, fim imediato, acumulados, reinício do serviço |
| C | Contingência de 10 minutos |
| D | Contas bancárias e saldos |
| E e F | Prestadores e janela de vencimentos (dias 24 e 25, virada do ano) |
| G | Reservas: exemplo oficial, simultâneos, reexecução, reabertura |
| H | Divisão, vínculos do acerto, sem confirmação automática |
| Nível 0 | Segurança, idempotência e porta única |
| I | Configuração gravada e relatório |

## 17. Pendências para homologação (decisão da direção)

| Assunto | Tratamento conservador usado hoje |
|---|---|
| Liberação de reserva em correção | Nunca libera sozinho; liberação manual |
| Prestador que não aceita vários Pix de terceiros | Sem regra: todo prestador elegível recebe |
| Limite definitivo de contas por acerto | 2 contas |
| Margem que fica no título | R$ 1.000,00 |
| Maquininha e link de CNPJs diferentes | Só links: maior soma; com maquininha: manual |
| Empate de saldo entre contas | Desempate fixo por CNPJ e nome |
| Fornecedor como destino automático | Só obrigação de Negociações com "Pix revendedora" no cadastro e destino FORNECEDOR ativo com chave Pix (07/12/2026) |
| Teste da regra da maquininha única (`scripts/testar-pagamentos-automaticos.mjs`) | **9 falhas antigas**, anteriores às Contas Automáticas 2.0 (acontecem também sem as mudanças de 07/12/2026). Resolver ou explicar antes de publicar |
| Troca de chave Pix com instrução já emitida | Sem regra automática: fica com o Financeiro |
| Dívida do título muda com reservas abertas | O saldo disponível é recalculado; reservas não mudam |
| Botão "Aplicar regras" do Direcionar com o 2.0 ligado | Não direciona Pix (só o servidor decide) |
| Reservas dentro de Negociações | Aparecem como lançamento aguardando comprovante; não há tela própria |
