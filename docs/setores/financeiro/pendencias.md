# Financeiro: pendências

Revisado em 02/11/2026 (conferido no código e no diário). Item resolvido sai daqui e vai para `decisoes.md`. Texto completo de cada item: diário geral (`docs/DECISOES.md`), na linha indicada.

## 0. Pagamentos 2.0 · backlog de 07/12/2026 (Marcus; não iniciar sem alinhar)

| # | Pendência | Onde | Observação |
|---|---|---|---|
| B1 | Texto sobreposto na linha de isenção do Direcionar | Financeiro › Pagamentos › Direcionar, linha "Isentar - Vender como Brinde" | Visto no caso Milena da Rosa Ferreira (000462). Corrigir só o desenho; regra da isenção não muda |
| B2 | Comprovantes agrupados indevidamente na linha de isenção | mesma tela | A linha da isenção (sem conta, sem pagamento) mostra arquivos de outros pagamentos do acerto. Comprovante tem que ficar só no pagamento de origem (identidade pagId/linha) |
| B3 | Dica "Pix já pago, com comprovante" aparece em pedido sem comprovante | DirecionarPix.js (semDirecionamento) | Caso Leyanny 000464 (pagamento informado pela direção) |
| B4 | Recolocar 3 comprovantes apagados por gravação antiga | banco oficial, módulo pag | pmxahm0ush76 (Camila, R$ 93,00), pmx0lo4pymu (R$ 51,00), pmx0p93a3ls (R$ 7,00). Arquivo no histórico de gravações. Decisão do Marcus |
| B5 | Regras automáticas: alinhar antes de mudar | Pagamentos › Regras e contas / Pagamentos Automáticos | Levantamento de 07/12/2026 (caso Milena): CNPJ 59 sem conta Pix padrão; isenção automática só ao confirmar; motores da representante não valem para o interno; direcionamento no servidor e robô desligados |
| B6 | Numerário "Pix Prestadores de Serviços" ≠ "PIX PRESTADOR DE SERVIÇO" e 11 prestadores sem chave Pix | Pagamentos › Numerários / Chaves Pix | Madalosso já cadastrada (cp v84) |

## 0b. Conferência de pagamentos · próxima etapa (Marcus, 08/12/2026; só registrar, não iniciar sem entender a arquitetura financeira inteira)

| # | Pendência | Observação |
|---|---|---|
| C1 | Auditar com IA os comprovantes dos fornecedores, conferindo também o valor pago | Hoje a auditoria compara só a conta |
| C2 | Valor divergente: mostrar o valor do comprovante em azul, com dica do valor lançado | Na Conferência de pagamentos |
| C3 | Mapear as dependências de cada Pix (origem, destino e registros ligados) | Correção em uma tela tem de valer em todos os setores |
| C4 | Integrar a Conferência de pagamentos com o Direcionar | |
| C5 | Estudar o fluxo novo: comprovante conferido no Direcionar antes de ir para Confirmados | |
| C6 | Mapear a origem de todas as negociações (fornecedores, prestadores, representantes) | Produção, Produção externa, Contas a pagar, Direcionar e outras integrações |
| C7 | Dizer que setor gera, muda ou consome cada registro e qual é a fonte oficial | Pré-requisito de C1 a C5 |

## 1. Precisa de resposta do Marcus (14)

| # | Pendência | Quem decide | Observação |
|---|---|---|---|
| 1 | 08/10 e 13/10: o admin antigo difere dos números que o Marcus passou (291 acertos / R$ 207.855,36 e 526 / R$ 426.110,24). Qual vale? | Marcus | Diário linha 276 (21/10). |
| 2 | Fiscal: "Filial Hess & Oliveira" tem R$ 3,7 mi em vendas sem notas e parece duplicada. É duplicada? Contas de nov/dez repetem outubro. | Marcus | Diário linha 369 (16/10). |
| 3 | Combustível do tio João (Encomendas): onde ele é lançado nas contas? | Marcus | Diário linha 600 (20/10). |
| 4 | Análise de custos: falta a sala da Serenity (CNPJ 59). A da Axis (67) já foi passada. | Marcus | Diário linha 604 (20/10). |
| 5 | Comissões por funcionário: quais setores têm meta, o que é "bônus de horas extras" e o que mostrar no detalhe. | Marcus | Diário linha 612 (20/10). |
| 6 | Impostos: hoje só DAS, ICMS e taxas. O Marcus disse que falta imposto. Quais? | Marcus | Diário linha 612 (20/10). INSS e FGTS estão em Encargos da folha. |
| 7 | Mapa de metas e bônus de todos os setores (quem ganha, por quê, quanto). | Marcus | Diário linha 681 (20/10). Cadastro, Inadimplência, Link e Agendamento já têm meta. |
| 8 | Pix para o Marcus e a família (Higor, Greyce, 68 Gang, a mãe) = retirada dos sócios. Onde lançar? | Marcus | Diário linha 706 (21/10). |
| 9 | Dívida de prestador: mandar um PDF de orçamento de exemplo para o sistema aprender a ler. | Marcus | Diário linha 738 (21/10). |
| 10 | Valor pago diferente do valor da conta: quita quando juros ou desconto explicam a diferença; senão fica parcial. Está certo? | Marcus | Diário linha 799 (22/10). |
| 11 | Direcionar Pix abre o Financeiro. O sistema inteiro deve abrir nela para o Lucas e a Nayale? | Marcus | Diário linha 919 (23/10). |
| 12 | Acertos do dia (quantidade): só o valor do faturamento ficou automático. De onde vem a quantidade? | Marcus | Diário linha 1205 (27/10). |
| 13 | Inadimplência × roubo (kit fechado pelo valor total, com código do funcionário): onde aparece o código? | Marcus | Diário linha 1331 (28/10). Sem tela ainda. |
| 14 | Faturamento: qual é a regra do relatório de notas fiscais e qual contagem de revendedoras vale. O robô das 10h está desligado até isso. | Marcus | Diário linha 1411 (29/10). |

## 2. Falta fazer no sistema (8)

| # | Pendência | Quem decide | Observação |
|---|---|---|---|
| 15 | Login real, backup diário e registro de quem fez o quê. | Leonardo | Diário linha 41 (29/10). |
| 16 | Fiscal: puxar as notas de entrada e saída e as contas por mês do admin antigo. Último dado fiscal: 24/10. | Marcus | Diário linha 41 (29/10). |
| 17 | Fechamento do mês (saldo de fim de mês, reabrir mês): conferir se o que existe cobre o admin antigo. | Marcus | Diário linha 41 (29/10). |
| 18 | Importar os pagamentos das abas de negociação: Office Graf, Point, Ellos, Art Ello, Mega Sul e Pontual (depois de 20/10). | Marcus | Diário linha 1400 (28/10). Ver `docs/negocio/FLUXO-DE-PAGAMENTOS.md`. |
| 19 | Pontual: falta a aba Conferência ERP (relatório relFin009, boletos sem baixa ou com valor diferente). | Marcus | Diário linha 656 (20/10). |
| 20 | Pedido em partes: ligar a forma e o valor que a atendente lança no Atendimento interno. | Marcus | Diário linha 1072 (26/10). |
| 21 | Controle de pagamentos: prestador da família sem destino não abre (só leitura). | Marcus | Diário linha 1047 (26/10). |
| 22 | Cores e leitura rápida (como em Direcionar Pix e Caixa) em Pix representantes, Comissões e Controle de pagamentos. | Marcus | Diário linha 933 (24/10). |

Também em aberto, com outro setor: R$ 150,00 do dia 01/10 contra a tela da DevMaster (diário linha 1408) e a diferença salarial da Nayale em agosto e setembro (diário linha 649, conferir com o RH).

## 3. O que saiu da lista na revisão de 02/11/2026 (76)

| Motivo | Quantos | Itens da lista antiga |
|---|---|---|
| Já feito (a tela ou o código existe) | 19 | Previsão de caixa, Previsão dos próximos meses, Fiscal (painel), Créditos bancários (RH → Contratos), Regras do Pix, Negociações da Pontual, Meta do Link de pagamento, Sócios no Financeiro familiar, Limite e calendário de fornecedores, Metas mensais, Cobrança em Receber e Estoque em Saldos, Revendedoras de 20 a 27/10, Carregar de 27/10, Resultado do mês, leitura da DevMaster, Meta padrão 99%, contas pagas e faturamento no servidor |
| Era decisão, não pendência | 39 | Regras de Contas a pagar, Análise de custos, layout do Direcionar, Faturamento como referência, fonte Inter 13 px e outros registros do que foi feito |
| Desatualizado | 5 | Saldos da Amanda e da 68 Gang em 21/10 (depois corrigidos), R$ 7.800 do Pix Itaú Black (Financeiro familiar puxado de novo e igual em 29/10), reiniciar o servidor (27/10) |
| Era de outro setor e já decidido | 13 | Kits novos (3), Encomendas e reposições (3), Representantes (3), Escala 42h (RH), Contratos de terceiros (RH), Plano 45/60 (Agendamento), Meta do Cadastro |

## 4. Contas a receber e Pix antes do acerto (fechamento de 22/11/2026)

Resolvido e na master (commit `5c71cd9` e anteriores): cruzamento do Pix da DevMaster com a Família guardado no banco (23 meses), Pix da Karine (7, R$ 3.284,55) lançados com comprovante, dívida junto do Pix (Higor, R$ 485,00), conta nova Amanda Souza sob o Marcus, lista que se atualiza sozinha (30 s e ao voltar para a aba), coluna Título DevMaster entre Forma e Conta, PIX - BANHO escrito como Pontual na coluna Conta, dica "· Pontual" na lista "Definir a conta" do chat e "DevMaster: PIX - BANHO" no Direcionar. Comprovante do Diego (R$ 500,00): o Marcus disse que não existe e que o pagamento está certo; fica sem comprovante.

| # | Pendência | Quem decide | Observação |
|---|---|---|---|
| 23 | Pix que cai em conta da EMPRESA (CNPJ) antes do acerto não sobe o saldo em Financeiro › Contas bancárias até a baixa da DevMaster. Mostrar uma coluna "A confirmar" por conta? Hoje não há nenhum caso real lançado (os da Karine foram para sócio e prestador). | Marcus | Perguntar se o caso acontece com frequência. Se for raro, descartar. |
| 24 | Resultado do mês e Inadimplência não leem o Pix lançado antes do acerto (só a DevMaster). Pix tipo "outro" (sem acerto) não abate dívida. | Marcus | Depende da 23. |
| 25 | Campo "Dívida" na janela Lançar recebimento (hoje a dívida junto só entra pela chamada ao servidor). | Marcus | Sim ou não. |
| 26 | O que Anamaria (mãe, id 29) vê ao abrir Contas a receber. Hoje o código abre em "Só família" (suposição minha). | Marcus | Conferir com ela. |
| 27 | O diário (`docs/DECISOES.md`, linha 56) já diz PIX - BANHO = Pontual (caixa PIX PONTUAL, 504 de 504 em 180 dias). O arquivo `docs/negocio/FORMAS-DE-PAGAMENTO-PDV-DEVMASTER.md` (itens 4 e 5) ainda diz "Pontual ou Ellos"; ele existe só na pasta principal e ainda NÃO está no Git. | Claude | Atualizar esse arquivo quando ele for salvo no Git. |
| 28 | Dica da Pontual no Direcionar só foi escrita, não vista na tela (precisa de venda na fila). Falta também na ficha ("Conta de entrada"), na maquininha Getnet do Direcionar e na janela Lançar recebimento. | Claude | Testar com venda na fila. |
| 29 | Acerto de novembro da Karine: data. | Marcus | |
| 30 | **Caixa geral:** a tela Financeiro › Contas bancárias já é o caixa da empresa (saldo por conta, parada em 19/11 porque o "Lançamento do dia" é à mão). Ideia do Marcus em 22/11: ter também o caixa de PARCEIROS (Pontual, Point, prestadores) com Entrou, Devido, Saldo e A confirmar, no mesmo lugar. Só ideia, nada construído; as contas da família ficam na Família. | Marcus | Alinhar o mapa de contas ANTES de construir (o Marcus disse que está confuso). Base: `docs/negocio/lancamento-universal/` e memória `modelo-movimento-origem-destino-20-11`. |

Regras novas do Marcus em 22/11/2026: (1) fim de resposta com o caminho PELO MENU, nunca com endereço `/...` (não abre para ele); (2) clicar num setor abre a "Entrada do setor" com os nomes das abas (feito em outra conversa, v0.21.85); (3) conversa filha fica solta no grupo FINANCEIRO (só ele consegue tirar uma conversa de baixo da conversa-mãe, arrastando no menu lateral).

- **18/11/2026 · Pix adiantado da revendedora (Marcus):** o acerto no Atendimento interno tem que vir com o valor que a revendedora já pagou direto ao fornecedor antes do acerto (caso Karine, R$ 634,55 no 68 Gang). CONSTRUÍDO em 19/11/2026 (v0.21.67): o Pix entra no acerto como já pago e fica marcado "usado no acerto"; veja `docs/DECISOES.md` de 19/11/2026. Falta só conferir com o primeiro acerto real da Karine.

## 5. Ultra auditoria financeira de 07/12/2026: casos para a direção

Cada linha é um caso sem regra ou sem evidência para corrigir sozinho. Nada foi alterado nesses registros.

| # | Caso | Valor | O que falta decidir |
|---|---|---|---|
| U1 | Comprovante "R$ 51,00" de Caroline de S. P. (`lf_LFR_PU1795880362040`, linha 0, pedido cancelado) | R$ 51,00 | O arquivo do histórico é o Pix de R$ 687,40 de Alessandra G. de O. (outro kit). A linha parece sobra do erro antigo de mistura de acertos. Manter cancelada ou retirar. |
| U2 | Juliana C. S. (`lf_LFR_PU1795886564676`): linhas de R$ 602,20 + R$ 7,00, um Pix só de R$ 602,20 | R$ 7,00 | Cobrar os R$ 7,00, isentar ou juntar as duas linhas. |
| U3 | Camila B. V.: Pix de R$ 93,00 pago no Sicredi 34; pedido direcionado ao Safra 34 | R$ 93,00 | Corrigir a conta do pedido para a conta que recebeu. |
| U4 | Brinde possivelmente cobrado em dobro (pago dentro do acerto e também à parte): Kenia J. (16/11, R$ 2,00), Eduarda P. (26/11, R$ 6,00), Pamela C. (26/11, R$ 14,00) | R$ 22,00 | Conferir os comprovantes; se pagou duas vezes, virar crédito. |
| U5 | Diferença do brinde sem cobrança no lançamento: Jhonathan C. (11/11, R$ 24,00), Bruna dos S. (16/11, R$ 4,00), Camila B. R. (24/11, R$ 8,00); linha sem pagamento: Fabiana V. P. (28/11, R$ 4,00) | R$ 40,00 | Cobrar, isentar ou dar baixa. |
| U6 | Acerto repetido do mesmo atendimento: Sonia R. M. (13/11, falta R$ 53,80) e Marcia R. (30/11, falta R$ 85,20; lançamentos 1857 e 1858 de Negociações) | R$ 139,00 | Qual registro vale; o outro sai pela rota de acertos repetidos. |
| U7 | Direcionados sem lançamento no destino desde 01/12: prestador Veridiana (03/12, R$ 312,80), família Marcus (03/12, R$ 1.195,50), família Lucas (06/12, R$ 804,75) | R$ 2.313,05 | Podem ser os 3 que a direção mandou manter em Direcionados. Confirmar quais são. |
| U8 | Maquininha Banho: passada 611 (auto 06/12, R$ 1.085,00) marcada como possível repetição da passada 520 (11/11) | R$ 1.085,00 | Retirar uma das duas (não existe "retirado" para passada). |
| U9 | Negociações: passada 559 (R$ 526,80 × R$ 814,00), passada 596 (R$ 2.625,20), lançamento 1602 (R$ 150,00, pedido não achado) | | Conferir com o comprovante. |
| U10 | Atendimento interno ainda sem as correções de 07/12 que valem só no admin das representantes (dívida anterior só com pagamento lançado para ela; brinde no parcial; teto do pagamento) | | Aplicar também no interno? O código diz que foi de propósito. |
| U11 | Idenilce N. de S. (`lf_LFR_PU1796131139168`, pedido `dp_rpmxaluor5jll`, representante Mayara Heloise): o comprovante anexado é o Pix da Fabiana C. B. (Caixa, 04/12/2026 20:49, R$ 1.506,00, final do ID `8b4bdafd`), o mesmo arquivo já conferido no pagamento da Fabiana em 07/12 (`lf_LFR_PU1796416321466`). O lote de 05/12 ("erro da calculadora antiga") subiu o valor de R$ 1.017,60 para R$ 1.506,00 e confirmou a parte com base nesse arquivo | R$ 1.506,00 confirmado sem prova (devido: R$ 1.017,60) | Retirar o arquivo (só a conta do Marcus retira comprovante), voltar o valor a R$ 1.017,60, reabrir a conferência e pedir o comprovante certo à representante. **FEITO 07/12/2026 (aprovado pelo Marcus):** arquivo retirado (fica em `compOriginal` e `compHist`), confirmação e conferência desfeitas (`confDesfeita` e `conferenciaDesfeita` guardam o antes), valor R$ 1.017,60 em lf, dp, `ac_` e `rpf` `ax_` (histórico `corr` com 2 entradas). Pedido segue direcionado ao Sicredi Sorelly 34. Cópia: `C:\Sorelly\lote-comprovantes\copia-antes-idenilce-u11-2026-12-07.json`. **Falta:** pedir o comprovante certo à representante Mayara Heloise. O acerto dela (`a_`) ainda tem o PDF da Fabiana anexado: é registro da representante, não foi mexido. |
| U12 | Paola M. de P. (`lf_LFR_PU1796089761402`, R$ 79,00, Itaú Marco PJ, representante Francieli): o comprovante anexado é o Pix da Stefanny S. de C. (Santander, 07/12/2026 09:05, R$ 2.414,00), o mesmo arquivo do pagamento da Stefanny (`lf_LFR_PU1796089878970`). Conferido pelo Lucas duas vezes em 07/12 | R$ 79,00 | Retirar o arquivo e anexar o comprovante certo, ou manter a confirmação pelo extrato. Nada foi alterado. |
| U13 | Texto com acento quebrado gravado em 07/12 por rotina de outra conversa: `dp_rpmxdglu5sdv` (quem confirmou e observação) e `lf_LFR_PU1796270513231` (descrição do comprovante) | | Corrigir o texto (só visual; não muda valor nem estado). |
| U14 | Atendimentos internos com situação "acertado" e sem registro de acerto em `aci`: 35 na auditoria com filtros, 67 na contagem bruta de 07/12 (as duas contagens não foram reconciliadas) | | Reconciliar as contagens e dizer quais precisam do registro. |
| U15 | Número do acerto é gerado dentro da trava do módulo `pag` (22 a 28 idas ao banco por envio do atendimento interno) | | Gerar o número antes da trava. Ganho de velocidade sem tirar proteção. Não foi feito neste lote. |
| U16 | `scripts/testar-comprovante-conferir.mjs` falha 3 de 51 na master (cadastro de beneficiário de 06/12 e regra do Nubank como conta externa). Já falhava antes do lote 0.21.457 | | Acertar o teste ou a regra. |
- **18/12/2026 (aviso na tela, FALTA):** repasse com `semDestino` ainda não aparece destacado em Prestadores; o operador só vê o aviso na mensagem ao editar o Pix. Mostrar o destaque e o botão "definir dívida" na tela de Prestadores (rodada própria).
