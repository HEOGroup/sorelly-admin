# Representantes: pendências

Atualizado em 07/12/2026. Item resolvido sai daqui e vai para `decisoes.md`.

## CACHE DE VENDAS E PRÉ-ACERTO (07/12/2026, v0.21.439, na 3110, não publicado)
| Item | Situação |
|---|---|
| Histórico da ficha sem DevMaster a cada abertura | Feito na 3110. Medido: 0 consultas em 5 aberturas. Falta publicar. |
| Pré-acerto antigo para revendedora real | Corrigido na 3110 (cenário N do exemplo). Na 3000 (v0.21.438) o antigo ainda aparece até publicar. |
| "+ Adicionar" ↔ "Fechar ×" e nova remarcação Motivo / Data | Feito na 3110, visto em 360, 390 e 430 px. |
| Tela cheia "Pré-acerto" (`tela==="preacerto"`) ainda usa o modelo antigo | Sem caminho de entrada hoje (botão oculto e pergunta desligada). Tirar quando alguém religar. |
| Remarcação lançada à mão não tem editar nem excluir no pré-acerto simples | Não pedido. Edição segue pelo bloco Multas do acerto. |

## CONTROLE DAS SOLICITAÇÕES DE 06/12/2026 (cada uma tratada à parte; não misturar com o motor de penalidades)
| # | Solicitação | Situação |
|---|---|---|
| 1 | Redesenho do Pré-acerto (tabela limpa, 3 botões, Editar geral, sem justificativa) | Feito na 3110 e testado (nenhuma, 1 e 2 penalidades, celular). **Falta:** ordem de publicar do Marcus. |
| 2 | Mesma filosofia no bloco Multas do acerto | Feito (mesma peça). Em 07/12/2026 a justificativa saiu também do "+ Adicionar" e da "Multa sobre o valor pendente" (Marcus: "Sim, tirar"). Testado na 3110. **Falta:** ordem de publicar. |
| 2b | Simplificação definitiva do bloco Multas da calculadora (07/12/2026) | Feito na 3110 e validado (sem penalidades, só multa, combinadas, edição, Não aplicar, Restaurar). **Falta:** ordem de publicar. |
| 3 | Brindes da Vanuza | Registro corrigido e v0.21.432 publicada (ver seção abaixo). Edlaine 05/12 16h00 e Bruna 04/12: conferir com elas. |
| 2c | Dívida anterior simples, Brindes enxutos, 100 peças acima de R$ 5.000,00 e cenário M (07/12/2026) | Feito na 3110 e testado (cenários M e A, 360/390/430 px, recarga mantém a edição do exemplo). **Falta:** ordem de publicar; ao publicar, ajustar `VIGENCIA_PECAS_100` para o dia da publicação. |
| 4 | Bipagem duplicada: intervalo de 3 s e proteção contra leitura contínua | Feito na 3110 em 07/12/2026 (portão único em `leitor-camera.js`, teste com 22 conferências) + cabeçalho de Peças que voltaram em 3 colunas. **Falta:** teste com celular e etiqueta real; ordem de publicar. |
| 2e | Resumo único do acerto para WhatsApp (07/12/2026) | Feito na 3110 e validado com a Karine Teste (mensagem real pelo botão). 2ª rodada: formato do Marcus, brindes e próximo mês com preço, sem caixa de texto, botão WhatsApp, número do acerto no topo. **Falta:** acertos gravados antes desta versão não têm a lista das peças vendidas nem o preço do próximo mês (a mensagem avisa / mostra só o código); conferir o número do acerto num acerto real logado; publicar junto com a sessão Pagamentos 2.0 (`lib/numero-acerto.js` e a rota são dela); ordem de publicar. |
| 2f | Ficha da revendedora: histórico comercial, agendamento dentro da ficha e ligação com a Listagem (07/12/2026) | Feito na 3110 e validado no exemplo (`?exemplo=1&hist=1|2|3`): os 3 casos da diretoria, listagem existente, nova montagem, somente acerto e as duas direções ficha ↔ Listagem; linha Renovação conferida na Listagem real (só leitura); teste com 24 conferências. 2ª rodada visual (campo de dinheiro, Usar venda do app, Limpar, tabelas) validada na 3110 com gravação e reabertura. Marcus confirmou que a representante vê média e valor do kit. **Falta:** testar `/api/representante/media-kit` com login real de representante; ordem de publicar (junto com a sessão Pagamentos 2.0). |
| 2d | Correção de Multas (Editar com sugestão), Dívida anterior separada do acerto, rodapé de pagamentos e Peças do próximo mês por unidade (07/12/2026) | Feito na 3110 e testado no cenário M (multa sugerida e confirmada, Pix da dívida com conta de volta, pagamentos fecham antes e depois da multa, × tira 1 unidade, recarga mantém, finalização com acerto quitado e dívida à parte). **Falta:** resposta real do Direcionar testada só por teste e simulação; ordem de publicar. |
| 2g | Comissão da representante (auditoria A a D), "Não entregar novo kit" e Retirada de expositores (07/12/2026) | Feito e testado: % gravado no acerto (`comissaoRepPct`), dívida anterior fora da base, crédito de pagamento a mais com linha própria, prévia da ficha com centavos e pelo código; retirada integral, parcial e pendente; sem expositor a etapa some; histórico do atendimento mostra acerto, novo kit, motivo e expositores. Testes: `testar-comissao-rep` e `testar-retirada-expositores` (16). Na 3110 em `cen=M&etapa=sementrega` (com e sem `&exp=0`). **Falta:** (a) os 395 acertos antigos sem % gravado usam o Configurador de hoje (decisão: não preencher); (b) Ana Maria e Nayale: confirmar com a diretoria se o atendimento delas tem comissão (hoje 8% padrão); (c) a rota `/api/representante/expositores` não confere a carteira da representante (qualquer login lê qualquer código); (d) a Montagem vê "Acerto sem novo kit" só pelo status do Consolidado: o kit montado não volta sozinho para a fila nem faz devolução física; (e) "Entregar novo kit agora" continua possível depois da recusa, e a retirada fica gravada no histórico; (f) a prévia da ficha usa as vendas do mês, não a Venda APP; (g) testar a rota de expositores com uma revendedora real (só leitura); (h) sugestão da sessão Pagamentos 2.0: a condicional selecionada no acerto tem que ser da lista da própria revendedora (há 18 rascunhos abertos com pagamento de outra revendedora, anteriores a 04/12); (i) cenários da homologação NÃO vistos na tela nesta rodada: não elegível, kit novo sem acerto anterior, reposição, acerto sem assinatura com assinatura na entrega (cobertos só pelos testes antigos); ordem de publicar. |
| 5 | Separar os materiais de apoio na lista de cobranças | **NÃO INICIADO.** |
| 6 | Conferir se os materiais de apoio saem da base de comissão | **NÃO INICIADO.** Só leitura primeiro. |
| 7 | Escrever essa regra nas Regras da Revendedora | **NÃO INICIADO** (depende do item 6). |
| 8 | `representante.js` da 3110 tem trecho de outra sessão que grava rascunho no `localStorage` (hook de padrão reprova) e `PagamentosAutomaticos.js` com erro de sintaxe na 3110 | Não é desta tarefa; avisar a dona do trabalho. Em 07/12/2026 08h15 a 3110 parou de compilar por erro de sintaxe em `DirecionarPix.js` (linha 907, regex `/^/api/arquivo//`, alterado às 07h42 por outra sessão); a sessão Pagamentos 2.0 foi avisada. |

## INCIDENTE DE 06/12/2026: BRINDES NÃO REGISTRADOS (v0.21.432)
- **Resolvido:** acerto da Edlaine das 19h13 corrigido em produção (5 brindes na lista, diferença de R$ 10,00 isenta). Causa corrigida no código: recusa de negociar só vale com valor em aberto. Detalhes: `docs/DECISOES.md`, seção do incidente.
- **Pendente:** (1) `brindesSemDireito` ainda não aparece em nenhuma tela; (2) conferir com a Edlaine se os 7 brindes do acerto de 05/12 às 16h00 (sem pagamento, com recusa) foram entregues; (3) acerto da Bruna de 04/12 (venda abaixo da faixa) teve 2 brindes lançados sem direito: conferir; (4) o Marcus pode trocar a isenção de R$ 10,00 por cobrança de R$ 5,00.

## RODADA DE 06/12/2026: INTEGRAÇÃO, HOMOLOGAÇÃO E PUBLICAÇÃO (v0.21.431)
**Integrado numa cópia limpa da master (`0bf314a0`), só com os trechos desta frente:** motor de créditos, crédito de garantia com confirmação, trava atômica contra acerto duplicado, trava contra crédito usado duas vezes, auditoria, pré-acerto com sugestão, brindes (BB usa Normal, código com letra a mais, tolerância de R$ 10,00), finalização sem assinatura, reversibilidade da entrega do próximo kit. Os trechos de PAGAMENTOS 2.0 e VENDAS E NOTAS que estavam nos mesmos arquivos da 3110 ficaram como estão na master. As tabelas A, B e T abaixo descrevem o estado ANTES desta rodada; os itens A1 a A8 foram na v0.21.431.

**Novo nesta rodada:** lançamento manual de brinde só com código do catálogo oficial e sem valor digitado; os campos `garantiaConf` e `garantiaNaoUsar` têm um significado só (registro antigo continua valendo).

| Etapa do atendimento simulado (3110, exemplo D, só memória) | Resultado |
|---|---|
| Pré-acerto: confirmar atraso (−2 p.p.) e remarcação (−8 p.p.) | Certo: comissão caiu de 40% para 30% |
| Crédito de garantia R$ 100,00: confirmar, Não utilizar, confirmar de novo | Certo: o total mudou R$ 70,00 a cada vez (R$ 100,00 menos a comissão de 30%) |
| Trocas (3 trocas, ajuste de − R$ 10,00 na venda) | Certo |
| Brindes: excluir peças; excedente recalculado (R$ 149,00, R$ 53,00, R$ 7,00) | Certo |
| Diferença de brinde de R$ 7,00 com pagamento lançado | Certo: não travou o Finalizar |
| Lançamento manual com código que não existe | Certo: não aparece a opção |
| Pix aguardando a conta do financeiro (Direcionar) | Certo: Finalizar travado com "espere a conta do Pix" |
| Excluir pagamento e lançar outro | Certo: total pago e falta recalculados |
| Finalizar o acerto sem assinatura | Certo: gravado; resumo = calculadora (venda líquida R$ 2.000,00, comissão R$ 600,00, acerto R$ 1.400,00, total R$ 1.649,00, pago R$ 1.731,00) |
| Finalizar o mesmo acerto duas vezes | Certo: reabre "só consulta", sem botão Finalizar; no roteiro, o segundo registro não é gravado |
| Voltar às etapas anteriores (próximo kit, resumo, ficha) | Certo |
| Entrega do próximo kit: bipar 4 peças, incluir a 990006, retirar a 990005 | Certo: ficaram 3 de 40 conferidas (só a peça da condicional retirada saiu) |
| Trocar bipagem por contagem manual | Certo: pede confirmação e conclui 40 de 40 |
| Assinatura da entrega | Certo: sem assinatura o botão fica desligado; com assinatura conclui |
| Registro que o Consolidado lê (roteiro com o motor e o reducer reais) | Certo: valor a pagar, devido, pago, falta e comissão iguais aos da tela |

**Roteiros:** `testar-acertos` 471, `testar-credito-acerto` 123, `testar-trava-acertos` 17, `testar-trava-acertos-atomica` 135, `testar-credito-tela` 54, `testar-auditoria-acertos` 76, `testar-brindes-bb-normal` 56, `testar-pre-acerto-sugestao` 74. Todos certos. Lint, padrão, performance e `npm run conferir`: aprovados.

**Confirmação antes de publicar (06/12/2026, pedido da diretoria: 5 pontos):**

| Ponto | Como foi conferido | Resultado |
|---|---|---|
| Gravação do acerto no servidor | Consultas das travas rodadas em LEITURA no banco real (esquema e campos certos). Código do servidor revisado: mesma transação e mesma trava de linha que a produção já usa, sem tabela nova. | Certo no código e no esquema. Gravar um acerto novo de verdade só num atendimento real. |
| Consolidado depois de recarregar | Registro gravado, guardado e lido de volta (JSON): devido, pago e falta iguais; finalizar de novo não grava outro. 4 registros de formato antigo: conta nova = conta da master. Produção (leitura): 289 acertos, nenhum com os campos novos, então nenhum muda de valor. | Certo (29 conferências). A tela com um acerto novo só num atendimento real. |
| Trava contra acerto duplicado, com envios ao mesmo tempo | `testar-trava-acertos-atomica`: o código real do servidor contra um banco imitado, 2 a 8 envios juntos, 200 rodadas, reenvio depois de queda, 5 toques seguidos, tela antiga e nova. | Certo (135). Não existe banco de teste: contra o banco real, só num atendimento real. |
| Direcionar | Nenhum arquivo do Direcionar foi alterado. Todos os roteiros de Direcionar, Pix, link e pagamentos passaram. | Certo. A resposta do financeiro chegando só num atendimento real. |
| Outras sessões | 109 roteiros na cópia nova e na master pura: as 19 falhas são as mesmas nos dois lados (já existiam). 2 roteiros cobravam regra antiga e foram atualizados (`testar-codigo-peca` 23, `testar-finalizacao-proximo-kit` 68). | Certo: nenhuma falha nova. |

Produção antes da publicação (só leitura): 289 acertos no módulo `aci`; 10 atendimentos antigos com mais de um acerto (não mexidos).

**Não deu para ver na tela (dizer ao Marcus, sem esconder):**
- **Persistência depois de atualizar a página:** o exemplo vive só em memória e recomeça o cenário. O formulário real fica guardado como rascunho por 12 horas (conferido só por roteiro: sair e voltar). Falta ver num atendimento real.
- **Tela do Consolidado com o acerto simulado:** não aberta (precisa de login real e o exemplo não grava). A igualdade foi conferida pelo registro, no roteiro.
- **Lançamento manual com código que existe no catálogo:** o catálogo de preços pede login. Só a recusa do código inexistente foi vista.
- **Resposta do financeiro no Direcionar:** o exemplo não simula a conta chegando. Só a trava do "aguardando conta" foi vista.

**Observações (já existiam antes desta rodada; uma por vez):**
- **O1 · Link com saldo cobre a mais:** ao excluir um pagamento, o link com saldo cobriu o que faltava com R$ 412,00 quando o certo era R$ 330,00 (a pendência tinha tirado o direito ao brinde e mudado o total). Ficou "Pagou a mais R$ 82,00". Prioridade alta (dinheiro).
- **O2 · Ficha da revendedora mostra estimativa:** depois do acerto gravado em R$ 1.400,00, o cartão continua com "Acerto R$ 1.260,00" (conta sem as multas). Prioridade média.
- **O3 · `docs/DECISOES.md`:** as 4 primeiras linhas estão com acento quebrado na master. Prioridade baixa.

**Continua pendente:** crédito de pagamento a mais sem tela (motor e trava prontos, isolado: sem efeito); homologação de um atendimento real pela diretoria; itens B1 a B8, decisões da seção C e travas T1 a T8 abaixo.

## CONTROLE DAS RECLAMAÇÕES DAS REPRESENTANTES (levantamento de 06/12/2026, feito ANTES da publicação da v0.21.431; a coluna "3000" mostra o estado de antes)
**Fontes:** `docs/DECISOES.md` (seções de 05/12 e 06/12/2026), pedidos do Marcus nesta sessão, testes existentes e comparação de arquivos entre a pasta da 3110 (`C:\Projetos\pix-familia-1205`), a pasta da 3000 (`sorelly-oficial`, commit `0bf314a0`, 06/12/2026) e a worktree `calc-creditos-garantia`. **O "Dossiê App Representante de 05/12/2026" não existe em nenhum arquivo:** a coluna "Reclamação original" vem do diário e dos pedidos do Marcus. Se o Dossiê for enviado, conferir esta tabela contra ele.
**Como ler "3110" e "3000":** "feito" = o código está na pasta e foi visto na tela do exemplo; "não" = o arquivo ou marcador novo não existe na pasta. **A 3000 não tem nenhuma destas correções:** nada foi publicado. **Atenção:** o motor e o servidor da worktree (créditos, trava atômica, auditoria) NÃO estão na 3110; só a tela e o `consignado.js`/`reducer.js` estão.

### A. Corrigido de verdade (visto na 3110 e/ou com teste)
| # | Reclamação original | Correção | 3110 | 3000 | Falta melhorar | Prioridade |
|---|---|---|---|---|---|---|
| A1 | Multas: pré-acerto cheio, tabela vazia, penalidade automática sem decisão | Pré-acerto simples; penalidade como SUGESTÃO (confirmar, editar, não aplicar); carência de 5 dias úteis; teste 74 certos | Feito (cenários H a L) | Não | Mostrar sugeridas/aplicadas/retiradas no Consolidado (`resumoParaConsolidado` pronto); conferir com representante real | Alta |
| A2 | Multas: "descaracterizou o padrão visual" | Bloco volta ao visual do pré-acerto antigo; pré-acerto e Multas do acerto usam a mesma peça | Feito (as duas telas vistas) | Não | Só ver em aparelho real | Baixa |
| A3 | Brindes: BB só no saldo BB, travava | BB usa BB e depois Normal; Normal nunca usa BB; BB direto no Normal; excedente uma vez no total; recálculo ao excluir; teste 56 certos | Feito | Não | OK do Marcus para "BB direto no Normal" | Média |
| A4 | Brindes: código com letra no fim (CL1251L, BB1234L) recusado ou cortado | Validação aceita letra no fim, tamanhos diferentes, até 12 caracteres | Feito | Não (`consignado.js` antigo) | Nenhuma | Baixa |
| A5 | Brindes: diferença de centavos travava o acerto | Trava do excedente só acima de R$ 10,00 (`TOLERANCIA_ACERTO`) | Feito | Não | Isenção continua com o Financeiro; conferir no Consolidado | Média |
| A6 | Finalizar acerto: frase única sobre o que falta | Lista "Para finalizar, falta:" com botão que abre o bloco; grava antes do próximo kit, sem assinatura, sem esperar o Financeiro, sem duplicar | Feito | Não | Conferir a gravação no Consolidado com acerto real (o exemplo é só memória) | Alta |
| A7 | Entrega do próximo kit: condicionais e método travados ao bipar | Incluir/retirar condicional, trocar bipagem por contagem manual, tirar peça por engano, corrigir/refazer conferência; só entrega assinada fecha | Feito (visto) | Não (aviso "fica travada" ainda existe) | Testar retirar condicional quando duas têm peças bipadas | Média |
| A8 | Acerto repetido e crédito duplicado | Trava atômica no servidor, trava de crédito, auditoria só leitura; testes 135, 51, 76, 112, 470 | **Não** (só na worktree) | Não | Levar servidor e motor à publicação; ligar a visão no Consolidado | Alta |

### B. Parcial ou só solicitado
| # | Reclamação original | Correção feita | 3110 | 3000 | Falta melhorar | Prioridade |
|---|---|---|---|---|---|---|
| B1 | Garantias: crédito desconta da venda, aparece sozinho, representante confirma | Tela: "Confirmar uso do crédito" / "Não utilizar" (`garantiaConf`); só crédito disponível; sem confirmar não abate | Tela feita | Não | **Duas versões:** 3110 usa `garantiaConf`, worktree usa `garantiaNaoUsar`; unir. Bloquear "Finalizar" com crédito disponível não decidido. Ligar `credito-tela.js` | Alta |
| B2 | Garantias: pagamento a mais vira crédito do próximo acerto | Motor `credito-acerto.js` e trava no servidor (worktree) | **Não** (sem tela) | Não | Linha "Crédito de pagamento a mais" na calculadora; decidir data de início dos créditos antigos (D4) | Alta |
| B3 | Trocas | Lançadas em tabela compacta com "Ajuste na venda"; lógica intacta | Layout feito | Não (tabela nova) | Conferir cálculo com troca real; confirmar que excluir troca recalcula; reversibilidade da troca não testada | Média |
| B4 | Brindes: lançar código fora das condicionais | Lançamento manual com "CONFERIR", preço do cadastro travado ou informado | Feito | Não | **Muda a regra de 27/11/2026 ("nunca código solto"): precisa do OK do Marcus.** "CONFERIR" no Consolidado. | Alta |
| B5 | Condicionais e bipagem: sem retorno de etapa | Entrega do próximo kit corrigida (A7); bipagem da montagem e do kit novo não | Só a entrega | Não | T6 e T7 abaixo | Média |
| B6 | Pagamento informado x confirmado; "Confirmado" vem do Direcionar | Regra aprovada; pontos de integração listados | Não ligado | Não | Depende da sessão Pagamentos 2.0 | Média |
| B7 | Isenção de brinde (R$ 10,00) no Consolidado | `brindeConcedidoDe` pronto | Sem coluna | Não | Coluna no Consolidado | Média |
| B8 | Reversibilidade de multas, garantias, trocas, brindes, pagamentos, peças do próximo mês, devolução | Regra permanente (LEIA-ME, seção 6); só a entrega do próximo kit foi corrigida. Multas e brindes já editam/excluem; garantia desfaz com "Não utilizar" | Parcial | Não | Auditar pagamentos, peças do próximo mês e devolução de peças um por um (ver T1 a T8) | Média |

### C. Decisões e dados que ainda esperam o Marcus
D1 (18 dívidas suspeitas, R$ 233,00), D2 (três Pix divergentes), D3 (15 registros repetidos), D4 (data dos créditos antigos), perdão de R$ 184,00 ainda não gravado no registro, 10% de três representantes no Configurador, 109 acertos do interno sem marca `semAssinatura`, comissão com OK do financeiro em 0 registros. Sem ação até ele decidir; nada de baixa em massa nem exclusão.

### D. Ordem sugerida para resolver, uma por vez
1. **A8 + B1 + B2** (créditos e trava no servidor: dinheiro e duplicidade). 2. **A6** com acerto real no Consolidado. 3. **B4** (OK do Marcus) e **B7**. 4. **T6/T7** (bipagem). 5. **B3**, **B6**, **B8**. 6. **T1 a T5, T8**.
**Antes de qualquer publicação:** levar `representante.js`, `reducer.js`, `consignado.js` e `conf-entrega-kit.js` da 3110 para uma worktree limpa da `origin/master`, junto com o motor e o servidor da worktree, e rodar `npm run conferir`.

## Travas operacionais a corrigir, uma por vez (levantadas em 06/12/2026; regra: seção 6 do `LEIA-ME.md`)
Sem refatoração geral. Cada linha vira tarefa própria, só com ordem do Marcus. Já corrigida (só na 3110): escolha das condicionais e método da entrega do próximo kit.

| # | Onde | Trava hoje | Direção |
|---|---|---|---|
| T1 | Calculadora (`representante.js`, blocos) | Depois de "Finalizar acerto" os blocos ficam sem toque (`pointer-events-none`); só a reabertura com permissão corrige. | Manter a proteção do acerto gravado; deixar "Reabrir acerto" visível, com histórico. |
| T2 | Contagem manual (`telaContagem`) | Com a conferência registrada, os campos ficam desligados; a volta é pela seleção ("Corrigir conferência"). | Botão "Corrigir contagem" na própria tela. |
| T3 | Assinatura da entrega (`assinatura.js`) | Regras e assinatura ficam travadas até o passo anterior; voltar apaga a assinatura sem aviso. | Avisar antes de apagar. |
| T4 | Kit novo, 15 passos (`kn-bloco.js`) | Passo futuro travado (`n > atual`); passo concluído não reabre. | Reabrir passo concluído até a assinatura final. |
| T5 | Finalizar acerto: diferença de brinde acima de R$ 10,00, conta do Pix, comprovante | Seguram o "Finalizar" (regra financeira). | Não é trava operacional; já mostra "Para finalizar, falta:". Marcus decide se alguma vira aviso. |
| T6 | Conferência do kit novo e da montagem (`conf-pecas.js`) | Sem botão de tirar peça bipada por engano. | Mesmo botão da entrega do próximo kit (`CONF_DESFAZER` com `fora`). |
| T7 | Erro de bipagem ao concluir | Reabrir a conferência deixa o erro antigo no Consolidado até concluir de novo. | Marcar "em revisão" enquanto a conferência está aberta. |
| T8 | Dias de atraso e remarcação do pré-acerto | Chegam travados no acerto (regra de 02/11/2026). | Regra do Marcus; só muda com ordem dele. |

| # | Pendência | Quem decide | Observação |
|---|---|---|---|
| 2 | Dois campos para a reposição (Configurar comissões e Encomendas → "Pago à representante") | Marcus | Os dois valem R$ 15,00. Se um mudar, o outro diverge. Proposta: unir em um. |
| 3 | Contrato das representantes | Marcus | O arquivo Word não está no sistema. A cláusula de reposição (R$ 15,00) está pronta. |
| 4 | Cadastrar o grupo (A ou B) de cada uma das 23 e conferir se o percentual está em "Configurar comissões" | Marcus | Percentuais já informados e gravados em `pessoas.local.md` (fora do Git). Falta o grupo. Não conferi o que está salvo no sistema. |
| 5 | Falta região de Nagela e Rayssa | Representantes | Ver `docs/setores/representantes/Mapa das representantes.md`. |
| 6 | Falta horário de Leticia Moroz, Mariana e Nagela | Representantes | Idem. |
| 7 | Ana Maria, Nayale e Rayssa: horário depois do expediente é suposição (18h às 21h) | Elas | Confirmar, inclusive sábado e domingo. |
| 8 | Limite de kits novos por representante | Marcus | Nenhuma informou. |
| 9 | Teste do novo fluxo do kit novo (Representante Kit Novo: R$ 25 + 2% e 6%) | Marcus e Nickolas | Falta a data de início e quem é o Suporte. |
| 11 | Jessica Tobias aparece no mapa e no Agendamento, mas não está na lista de RH (23) | Marcus | Conferir se entra na lista de RH. |
| 13 | Fazer o desconto das compras de joias na comissão (parcelas, alerta, limite) | Eu (código) e Marcus | Regras decididas em 02/11 (diário). Falta: como o setor da Amanda lança a negociação e se o alerta vai para a Amanda, para a Nayale ou para os dois. Nada feito no código. |
| 18 | Reposição "especial" (valor digitado à mão no app): quem define o valor? | Marcus | Existe no código. Pergunta refeita em 02/11. |
| 19 | Ordem de redistribuição: quando o RH marca que a representante saiu, as revendedoras dela viram uma ordem para a Ana Maria passar a outras representantes | Eu (código) | Decidido em 02/11: o RH marca, a Ana Maria faz, o setor todo pode. Hoje o Agendamento só troca uma revendedora por vez, no card. Nada feito no código. |

## App da representante · Calculadora de acertos (30/11/2026)

Fonte: o que foi feito e testado nesta sessão. As reclamações do WhatsApp **não estão em arquivo no projeto**: cole o texto para eu cruzar item a item. Reclamação antiga sem teste novo fica como "não confirmado", nunca como erro atual.

| Tema | Reclamação | Estado | Evidência |
|---|---|---|---|
| Bipagem | Conferência zerava ao voltar | Corrigido e publicado (`ac6fd044`) | Exemplo G: 193 → 192/1, igual após sair e reabrir |
| Bipagem | Condicionais precisavam ser marcadas à mão | Corrigido e publicado: vêm todas marcadas | Exemplo G: 3 condicionais, 193 peças |
| Bipagem | Câmera no celular | Não confirmado | O painel de teste bloqueia a câmera. Testar no aparelho |
| Persistência | Acerto "continua de onde parou" | Funciona no real (aviso do servidor visto na Vanessa) | Falta provar a gravação depois de lançar pagamento |
| Dívida anterior | Dívida que não existe (Mallu, Thaina) | O servidor não tem dívida: acerto de 27/10 quitado, falta R$ 0,00 | Botão "Conferir dívida anterior" só aparece com dívida (`ac6fd044`). A origem do aviso na tela da Thaina **continua sem causa**: precisa de print |
| Dívida anterior | Bloco misturado com pagamentos | Corrigido e publicado: bloco próprio antes de Brindes | Exemplo E: R$ 150 / 150 / 0 |
| Brindes | Origem errada (kit antigo x novo) | Corrigido e publicado (`169d2050`): botão "Kit novo/Kit antigo" por peça | A troca não muda Liberado nem Excedente (a origem é só etiqueta) |
| Brindes | Saldo Normal cobrindo BB | Ajustado, **local, não publicado**: Restante e Excedente vêm do motor | Exemplo A: Normal e BB Restante R$ 26,00, nota "Saldo do Normal cobriu R$ 20,00 do BB" |
| Garantias | Consumo parcial e uso duplo | **Aberto**. Isolado: `creditosGarantiaUsados`, idempotência, consumir só após registro válido | Não tocado nesta sessão |
| Direcionar | Fila e pagamentos | **Não verificado** nesta sessão | Sem teste |
| Consolidado | Listagens e pagamentos | **Não verificado** | Período de teste vazio |
| Links duplicados | Link de pagamento repetido | **Não verificado** | Sem teste |
| Comissões | Valores | **Não verificado** | Sem teste |
| Finalização | Finalizar acerto | **Não verificado**: botão não testado com gravação real | Teste só no exemplo, sem gravar |

Ainda sem teste no que foi publicado: 375 px, "Kit antigo" numa peça já nova, lançar pagamento pelo formulário, Copiar Pix, cenários A a F depois de todas as mudanças.

## Rodada financeira (30/11/2026): o que funciona, o que estava incorreto, o que falta homologar
Provas: testes em memória (dados inventados, sem rede, sem gravar) e leitura do código. Nenhum registro real foi gravado.

| Tema | Estado | Evidência |
|---|---|---|
| Acerto prévio R$ 9.624,00 x R$ 9.569,00 (cenário G) | Explicado | Diferença de R$ 55,00 = crédito de garantia de R$ 100,00 (B3516 R$ 60,00 + CL2616 R$ 40,00) x 55% (comissão 45%). Com crédito: (17.280 − 100) × 55% + materiais R$ 120,00 = 9.569. Sem crédito: 17.280 × 55% + 120 = 9.624. A conta é a mesma; o crédito entra pelo efeito da tela depois da primeira montagem. Não consegui repetir o valor 9.624; em 5 aberturas seguidas deu sempre 9.569. |
| Trocas do cenário A | Tela correta; minha explicação estava errada | Trocas: B2443 → CL2240 = + R$ 12,00 (100 − 88); CL2501 → B4588 = − R$ 22,00 (88 − 110); B4531 → B4724 = R$ 0,00. Soma = − R$ 10,00 = Ajuste na venda. Os R$ 100,00 são o preço da peça nova, não a diferença. |
| Crédito de garantia: consumo e saldo | **Estava incorreto, corrigido (local)** | `credito_usar` marcava TODOS os créditos como usados, mesmo quando o acerto usou só parte; o saldo (`garantiaSobra`) ia para o registro e nunca voltava como crédito. Agora consome só `garantiaUsada`, do mais antigo ao mais novo; o resto vira crédito novo; repetir não consome de novo. Teste: `scripts/testar-credito-garantia.mjs` (7 certos). |
| Solicitações de conta, Direcionar, chave Pix | Funciona | `testar-chave-da-parte` (4), `testar-pix-representante` (8). Teste do Direcionar com 1 falha: o teste 6 espera que Pix de conta de PRESTADOR do sócio NÃO entre como Pix do sócio, mas a decisão do Lucas de 25/11/2026 diz o contrário. O código segue a decisão; o teste está velho. |
| Links duplicados (Letícia) | Funciona no domínio; **falta o caso real** | `testar-link-acerto` (17 certos): link pago entra uma vez e fica marcado. A reclamação da Letícia não está em nenhum arquivo. Falta o exemplo (revendedora, valor, data). |
| Comprovantes e confirmação | Funciona nos testes; homologar com caso real | `testar-pix-confirmado` (8 certos): comprovante vira Pago e reenviar não duplica. Falta conferir um acerto real de revendedora. |
| Dívida anterior e Inadimplência | Funciona; homologar | `testar-fluxo-5-revendedoras`: 46 de 47 (negociação, pagamento, comissão). Mallu: sem dívida no servidor. Falta o print da Thaina. |
| Consolidado e comissões | Funciona; 1 teste a rever | A única falha do fluxo de 5 revendedoras é de TEXTO: o teste lê a tela sem interação e não acha os nomes. Cálculo e comissões passam. Não é prova de erro na tela. |
| Entrega e assinatura do novo kit | Funciona | `testar-acertos`: 453 certos, 0 errados (inclui entrega do novo kit). |


## Finalização, Próximo kit e dívida anterior (30/11/2026, Marcus)

| Tema | Situação | Onde |
|---|---|---|
| Prévia com garantia carregando | Funciona: o crédito vale na mesma montagem da tela; a prévia nunca mostra o valor sem a garantia | `representante.js` (`garantiaCarregando`, `formBase`) |
| Bloco Próximo kit dentro da calculadora | Retirado. A representante finaliza o acerto sem decidir o kit | `representante.js` |
| Tela independente Próximo kit | Abre depois da gravação: média das 4 vendas, % pago, liberação, condicionais e expositores em aberto, nova chance | `representante.js` (`telaProxKit`) |
| Entregar novo kit | Conferência, assinatura e entrega no mesmo acerto (`KITNOVO_ENTREGAR` renovacao). Sem assinatura não entrega | `reducer.js` |
| Não entregar novo kit | Motivo obrigatório gravado no acerto (`semNovoKit`). Pode entregar depois; o acerto não duplica | `reducer.js` (`KITNOVO_NAO_ENTREGAR`) |
| Comissão de entrega | Só com entrega efetiva (`kitNovoOk` nasce falso e só vira verdadeiro na entrega) | `reducer.js` |
| Dívida anterior lançada à mão | Vale só quando o sistema não tem dívida registrada (nunca soma nem duplica). Pagamento, comprovante, Pix e saldo no bloco próprio. Fora de vendas, comissão, brindes, média e total pago | `acerto-derivado.js`, `comissoes.js`, `reducer.js` |
| Pagamento da dívida no Direcionar | O pedido leva a parte da dívida (`divida`); o Direcionar mostra "dívida anterior R$ X" ao lado do nome | `pagamento-rep.js`, `direcionar-pix.js`, `DirecionarPix.js` |
| Teste | `node scripts/testar-finalizacao-proximo-kit.mjs`: 35 certos, 0 falhas | `scripts/` |

**Falta homologar com caso real:** a dívida lançada à mão ainda NÃO aparece na tela de Inadimplência (fica no acerto, `dividaManual`); confirmação financeira do pagamento da dívida no Direcionar com um Pix real; câmera na conferência do novo kit em celular.

## Auditoria dos acertos (05/12/2026)

Decisões e regras aprovadas: `docs/DECISOES.md`, seção "Decisões da diretoria sobre a auditoria dos acertos". Aqui fica só o que ainda não tem ação.

| Item | Pendência | Quem decide | Observação |
|---|---|---|---|
| D1 | 33 dívidas de diferença de brinde na Inadimplência, R$ 459,00 (eram 18 e R$ 233,00; Atendimento interno) | Marcus | Sem baixa em massa. Causa de cada uma na relação individual (`auditoria-acertos-05-12-2026.local.md`): 27 com Pix da diferença direcionado à parte (R$ 353,00), 1 com pedido que já inclui a diferença (R$ 58,00), 2 aguardando (R$ 8,00), 3 sem cobrança (R$ 40,00). Cobrança dupla comprovada em 2 revendedoras (R$ 33,00). |
| Comissão | OK do financeiro não gravado em nenhum acerto das representantes; nenhum pagamento de comissão registrado; 3 representantes com 10% no Configurador | Marcus e sessão Pagamentos | O sistema não prova pagamento a mais nem a menos. Esperado: novembro R$ 7.828,91; dezembro até 05/12 R$ 5.219,87. Decidir se o "conferido" de Pagamentos vale como OK do financeiro. |
| Testes | 10 `AC19_*`, 2 com "Teste" no nome, 14 do piloto de setembro e outubro, 1 dívida de teste de R$ 200,00 | Marcus | Proposta: marca `teste` (sem excluir) e as telas de total ignoram. |
| Assinatura | 109 acertos do Atendimento interno sem assinatura e sem a marca `semAssinatura` | Outra sessão (`state/reducer.js`) | O admin das representantes já grava a marca. |
| D2 | Três Pix diferentes entre o acerto e o Direcionar (finais 324966548, 397347193 e 147630774), R$ 431,00 | Marcus | Conferência individual no extrato. Nada é regularizado por suposição. |
| D3 | 15 registros de acerto repetidos do Atendimento interno | Marcus | Não excluir. A trava do servidor (atômica desde 05/12/2026) só impede os novos. Proposta: marca `duplicadoDe` no registro a mais; 8 atendimentos iguais ficam com o primeiro; 2 têm o segundo registro diferente (decisão individual). |
| D4 | Pagamentos a mais antigos (R$ 1.923,60 nas representantes e R$ 249,90 no interno) | Marcus | Só viram crédito depois de confirmados. Falta a data de início. |
| D6 | Perdão dos R$ 184,00 (final 782505466, 27/11/2026) | Marcus | Decidido. Falta gravar a marca no próprio registro, com ordem dele. |
| Tela | Usar ou não o crédito de garantia; linha do crédito de pagamento a mais; coluna da isenção no Consolidado | Claude | Regra, peça independente (`domain/credito-tela.js`) e testes prontos. Falta ligar nas duas calculadoras (arquivos de outra sessão). A visão Auditoria dos acertos (`components/auditoria-acertos.js`) está pronta e falta uma linha no Consolidado. |
| Integração | Situação "confirmado" do pagamento; gravar `isencaoBrinde` no acerto; Pix da diferença de brinde quitar a diferença no registro; pedido e pagamento com o mesmo valor | Outra sessão (Pagamentos automáticos e Direcionar) | Pontos descritos no diário de 05/12/2026 e no topo de `domain/credito-acerto.js`. |
