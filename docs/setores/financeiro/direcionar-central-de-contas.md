# Direcionar · Central de Contas: regras combinadas (Marcus, 01/12/2026)

Tela: Financeiro › Pagamentos › Direcionar (`/financeiro/direcionar-pix`). Exemplos só em memória na 3000: `?exemplo=1` (A), `?exemplo=2` (B), `?exemplo=3` (C, o caso dos Pix pagos). Nada é gravado nesses exemplos.

## Como ler a coluna "Situação"
| Situação | Significa |
|---|---|
| Implementada e testada | Está no código e eu vi funcionar na 3000 (exemplo em memória), nesta data. |
| Aprovada | Marcus decidiu e a regra está no motor (`sugerir`) ou na tela, mas eu não repeti o teste nesta rodada. |
| Em discussão | Falta decisão do Marcus. Não vale como regra. |

## 1. Pix já pago (regra recuperada em 01/12/2026)
| Regra | Situação |
|---|---|
| Em "Pagamentos do acerto" cada Pix aparece em uma linha, inclusive os já pagos: "Pix", valor exato, conta ou favorecido de destino, status "Pago". | Implementada e testada |
| Dois Pix se chamam "Pix" e ficam na ordem original do acerto. | Implementada e testada |
| "Já pago" soma cada pagamento uma única vez. | Implementada e testada |
| Pix novo guarda o valor e o vínculo com o destino pelo ID do pagamento (`pagId`; para o atendimento interno, `LF<acerto>#<linha>`). | Implementada (gravação nova); testada só em exemplo |
| Pix antigo: o destino vem do próprio pagamento, depois do lançamento original do acerto (mesma forma e valor, na ordem) e depois de outro pedido já direcionado do mesmo acerto. | Implementada e testada (exemplo C) |
| Sem destino achado: valor e "Pago" ficam e a conta mostra "Destino a conferir". Nunca usa a sugestão de hoje e nunca gera outra baixa. | Implementada (texto); caminho sem destino não visto na tela |
| Um pagamento aparece uma vez só: se já está em "já pagos", não repete como pedido irmão. | Implementada |

**Caso de verificação (ontem):** Pix pago de R$ 485,00 + Pix pago de R$ 429,00 + diferença de brinde de R$ 22,00 a direcionar. Resultado esperado: as duas linhas "Pix | destino | Pago" ficam visíveis, "Já pago" = R$ 914,00 e "A direcionar" = R$ 22,00. Teste: `/financeiro/direcionar-pix?exemplo=3`. Visto em 01/12/2026 na 3000.

## 2. Como a Central lê o acerto
| Regra | Situação |
|---|---|
| A Central avalia o acerto completo. A ordem das linhas digitadas não muda a sugestão. | Aprovada |
| Para decidir se o Pix vai direto ou passa pelo Financeiro, somam-se os Pix do mesmo acerto (dois de R$ 600 = R$ 1.200). Cada linha continua direcionável sozinha. | Aprovada |
| Máquinas, contas e CNPJs vêm de "Contas para pagamentos de acertos". Vale a máquina ou o link realmente usado na venda. | Aprovada |

## 3. Cartão, link e conta de destino
| Regra | Situação |
|---|---|
| Cartão + Pix: até R$ 1.000 de Pix no acerto (inclusive) vai direto ao CNPJ da maquininha. De R$ 1.000,01 em diante vai ao Direcionar com sugestão. A soma dos Pix do acerto é que conta. | Aprovada |
| Destino pelo CNPJ da máquina (cartão) ou do link usado na venda. | Aprovada |
| Duas contas do mesmo CNPJ podem receber: sugerir a mais negativa, contando o que já foi direcionado. Exemplo: R$ 300 no cartão do 59 + R$ 700 de Pix → Sicredi Serenity 59, se for a mais negativa. | Implementada e testada (exemplo A) |
| Link + Pix segue o CNPJ do link. Com todas as contas do CNPJ positivas, o destino fica no CNPJ ("manter o CNPJ"). | Aprovada |
| Misto: R$ 800 no link do 34 + R$ 300 no cartão do 59 + R$ 400 de Pix → 34 (recebeu a maior parte). | Aprovada |
| A Getnet do atendimento interno é da Pontual (CNPJ do cadastro da Pontual). Cartão nela + Pix abaixo de R$ 1.000 no acerto (soma dos Pix): o Pix prefere a Pontual (Pix de R$ 500 ou mais; reta final: saldo até R$ 700 aceita R$ 300) ou um fornecedor com dívida em aberto que o Pix quita inteira (vencida ou valor exato). Duas ou mais opções sem desempate: o Financeiro escolhe. R$ 1.000 ou mais: regra de baixo. | Aprovada (02/12/2026); implementada e testada com dados isolados |
| Pontual do atendimento interno tem regra própria: o Pix procura destino fora das contas da empresa (fornecedor ou prestador com saldo aberto). | Aprovada |
| CNPJ sem banco escolhido bloqueia o Confirmar ("- Escolher banco"). | Implementada e testada |

## 4. Pix avulso, dinheiro e contas negativas
| Regra | Situação |
|---|---|
| Só Pix: procura dívida elegível ou conta negativa. A máquina cadastrada da representante, se não foi usada, não decide o destino. | Aprovada |
| Michele com R$ 700 de produção vencendo hoje e Pix de R$ 700: quita Michele. Vencendo em oito dias: Sicredi 34. | Aprovada |
| R$ 3.000 em dinheiro + R$ 450 de Pix, com R$ 450 da Michele vencendo hoje: quita Michele. | Aprovada |
| Pix avulso pode ir ao 59 (−R$ 25 mil) e os seguintes ao Sicredi 34 para liquidar o rotativo. Sicredi 34 e rotativo são a mesma conta. | Aprovada |
| O saldo bancário é manual, uma vez por dia. A sugestão conta os Pix direcionados que ainda não entraram no saldo; o Pix já incluído no saldo conta uma vez só. | Aprovada |
| Ao direcionar, o valor fica reservado (comprometido). Cancelar libera. O comprovante atualiza o pagamento existente sem duplicar a baixa. | Aprovada (cancelar com histórico: Implementada e testada em 01/12/2026) |

## 5. Como escolher a dívida
| Regra | Situação |
|---|---|
| Cada fechamento de fornecedor é uma dívida. Na Pontual, cada período de dez dias é avaliado sozinho. Acima de R$ 10 mil vale o valor original do fechamento. | Aprovada |
| Dívida grande: preferir Pix a partir de R$ 500 (Pontual, Point, Mega Sul, Xangai). Na reta final, com saldo até R$ 700, aceita a partir de R$ 300. Resto de R$ 240 da Pontual foi exceção aceita. | Aprovada |
| Preferir Pix inteiro. R$ 900 com destino elegível para R$ 900 vai inteiro. Duas dívidas no mesmo dia (R$ 850 e R$ 2.400): o Pix de R$ 850 quita a primeira. | Aprovada |
| Produção recebe pelo vencimento. Amanda de Oliveira R$ 300 e Michele Brito R$ 800 vencendo hoje: Pix de R$ 500 vai inteiro para Michele. Michele atrasada e Ellos vencendo hoje: vai para Michele. | Aprovada |

## 6. Empresa, sócios e prestadores
| Regra | Situação |
|---|---|
| Dívidas da Sorelly e dívidas de cada titular da família são separadas. A família aparece por titular (Marcus, Anamaria, Ana Beatriz) e o prestador fica sob o titular que deve (Família / sócio › titular › Prestadores de serviço › conta). | Implementada e testada (escada na aba Contas) |
| Higor · Sorelly e Higor · Marcus são destinos distintos. | Aprovada |
| Entre obrigações equivalentes, a empresa vem antes da pessoal. O vencimento pesa: Greice · Anamaria vencida ontem recebe antes de Higor · Sorelly que vence em 12 dias. | Aprovada |
| Greice aparece por titular. O seletor mostra só quem tem saldo. | Implementada e testada |

## 7. Painel "Pagamentos para fornecedores" e seletor de conta
| Regra | Situação |
|---|---|
| Painel principal: obrigações com saldo em aberto até a data MAIS DISTANTE entre o último dia do mês atual e hoje + 10 dias corridos, inclusive. Inclui vencidos anteriores em aberto, ordena por vencimento e soma só o restante das linhas exibidas. Data de São Paulo. Exemplos: em 01/12 vai até 31/12; em 21/11 até 01/12; em 22/12 até 01/01. (Substitui a regra de 15 dias de 30/11/2026.) | Implementada; teste de datas descrito abaixo |
| Seletor de conta, aba Sugestões: uma linha por sugestão: conta completa à esquerda ("CNPJ 34 - Sorelly - Sicredi"), motivo curto em fonte menor, valor à direita. | Implementada e testada |
| Seletor, aba Pagamentos: obrigações até o fim do mês com Fornecedor / prestador, Limite, Valor total, Valor pago e Restante. Quitadas ficam para consulta (R$ 0,00 de restante, sem seleção); só saldo aberto direciona Pix. | Implementada e testada (nenhuma quitada na amostra) |
| Seletor, aba Contas: escada Família / sócio › titular › Prestadores de serviço › conta, mesmo na busca; grupo sem valor; saldo só na conta final; abrir um CNPJ esconde os outros. | Implementada e testada |
| Pix na tela sempre se chama "Pix", sem numeração. | Implementada e testada |

## 8. Abertura da tela e carga dos dados
| Regra | Situação |
|---|---|
| Fornecedores, saldos das contas e fila chegam do servidor em tempos diferentes. Até chegarem, cada bloco mostra "Carregando pagamentos…". Falha mostra "Tentar novamente". A tela atualiza sozinha, sem F5. | Implementada e testada (carga); "Tentar novamente" não visto (falha não provocada) |
| Causa do erro antigo: sem os saldos, "Contas negativas" mostrava lista vazia ("Nenhuma conta negativa agora"); sem os pedidos de fornecedores, a lista caía no resumo antigo da planilha (Linda, Charme e Ello Print = R$ 10.738,40). Os dois apareciam como se fossem o resultado final. | Reproduzida na 3000 em 01/12/2026 |

## 9. Como o bloco aparece
- Resumo: "Revendedora | nome"; abaixo "Representante | nome" ou "Interno | funcionária". Fila vazia: campos em branco.
- Pagamento mostra "Pix", "Cartão crédito 2x". Cartão já pago fica visível, com a maquininha na Conta e status "Pago".
- Seletor com nome curto (ex.: Sorelly · Pontual). A representante recebe favorecido, banco, chave e valor.
- Toda linha "A direcionar" tem seletor e ação próprios (inclusive Pix parcial e diferença de brinde). Enviar a conta e receber o comprovante são etapas distintas.

## Decisões que ainda dependem do Marcus (Em discussão)
| Situação | Hoje | Falta decidir |
|---|---|---|
| Link + Pix, todas as contas do CNPJ positivas | Fica no CNPJ | Desempate entre duas contas positivas |
| Misto com empate de valor (link x cartão) | Vale o link | Qual CNPJ ganha no empate |
| Pix de dívida que vence em N dias | Michele hoje: quita. Em 8 dias: Sicredi 34 | Ponto de corte entre os dois casos |
| Pix avulso entre 59 negativo e Sicredi 34 | Conta mais negativa | Quando alternar os destinos |
| Chave Pix na tela da representante e da funcionária interna | Conferida pela função do servidor, chave mascarada | Conferir com o login de cada perfil (ainda não validado) |
| Aba Pagamentos do seletor: prestadores (ex.: Greicy) | Só fornecedores e produção externa | Incluir prestadores com total, pago e restante |
| Integração completa com Contas a pagar e tela de regras e prioridades | Próxima etapa | Prazo |
