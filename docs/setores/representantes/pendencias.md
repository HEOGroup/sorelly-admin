# Representantes: pendências

Atualizado em 01/11/2026; seção "Reclamações do app da representante" atualizada em 06/12/2026. Item resolvido sai daqui e vai para `decisoes.md`.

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

## Reclamações do app da representante: controle item a item (06/12/2026, só leitura, nada foi alterado no sistema)

**Fontes:** Dossiê App Representante de 05/12/2026 (PDF em Downloads: 71 prints, causas C1 a C8, decisões D1 a D7, plano P0 a P2) × `versoes.js`, `DECISOES.md`, código e testes das duas pastas. **3000** = pasta oficial no commit `0bf314a0` (0.21.430). **3110** = pasta de edição `pix-familia-1205` (0.21.436, com trabalho ainda sem commit de outras conversas). O dossiê só conhece o grupo de WhatsApp até 05/12 14:19; o que ele chama de "informado como corrigido" não foi tomado como prova.

**Legenda de estado:** PUBLICADO = está na 3000 e na 3110. SÓ 3110 = feito, não publicado. PARCIAL = corrigido em parte ou sem teste do caso real. ABERTO = não corrigido. SEM DECISÃO = depende do Marcus. Prioridade: P0 = cobra errado ou trava dinheiro; P1 = erro de fluxo que repete; P2 = melhoria.

### A. Corrigido e publicado (3000 = 3110)
| Reclamação original | Correção realizada | 3110 | 3000 | O que ainda precisa melhorar | Prio |
|---|---|---|---|---|---|
| Peças com o mesmo código tratadas como uma unidade (C8, "bipar 1 dá baixa em 2", 80 contra 79) | 0.21.410: uma linha por unidade ("1 de 2"); filtros contam por unidade | Igual | Igual | Caso T20 do dossiê (79 bipadas = 79) nunca rodou como teste automático | P1 |
| Acerto abre com peças de outra revendedora (P29, P67) | 0.21.405: cada acerto tem dono; trocar de revendedora limpa o formulário | Igual | Igual | Sem teste do caso real | P2 |
| Condicional do kit novo entra marcada e a peça dá "fora da condicional" (P29, P27, P60, P61, P71) | 0.21.404: condicional com devolução a mais de 15 dias, com outra vencendo antes, não entra marcada | Igual, com layout novo | Igual | Risco do dossiê: a cópia das condicionais (0.21.406) pode ter data de devolução errada; falta teste que compare a data da cópia com a DevMaster | P1 |
| Bipagem: reinício não limpa; peças voltam como "já bipado" | 0.21.412 e 0.21.413: Reiniciar bipagem com carimbo; teste `testar-reinicio-bipagem` (19 certos) | Igual | Igual | Nenhuma | — |
| Pix excluído e comprovante removido seguem contando (C7, P23, P49, P54) | 0.21.409: limite do Pix = acerto + dívida; comprovante removido não trava o pedido | Igual | Igual | P49 e P54 ("Falta pagar" menor que o real) ainda pedem conferência no financeiro | P1 |
| Comprovante não anexa antes de a conta ser direcionada (P02, P13) | 0.21.426: anexa na hora, sem esperar a conta | Igual | Igual | Link da representante ainda fica em "Aguardar conta" e trava o Finalizar (P01) | P1 |
| Multa não pode ser editada nem retirada; "Retirar" sem efeito (C2, P07, P15, P17) | 0.21.407: adicionar, editar, retirar e restaurar multa; ajuste rastreável no acerto finalizado; `testar-multas-livres` (83 certos) | Igual | Igual | A regra "multa de 10% só depois do pagamento lançado e do prazo vencido" não tem teste próprio (T15: acerto de R$ 501,20 deve fechar em R$ 501,20) | P0 |
| Acerto gravado por engano e sem como reabrir | 0.21.425: Reabrir acerto, só sem pagamento, sem dívida abatida, sem crédito usado e sem kit entregue; `testar-reabrir-acerto` passa | Igual | Igual | Não reabre acerto com pagamento nem com kit entregue (ver seção C, reversibilidade) | P1 |
| Entrega do kit novo, assinatura e "não entregar" | Conferência, assinatura e entrega no mesmo acerto; sem assinatura não entrega; motivo obrigatório ao não entregar (30/11) | Igual | Igual | Câmera da conferência do kit novo no celular sem prova; ver teste quebrado na seção D | P1 |
| Crédito de garantia consumido por inteiro mesmo usando só parte (C6) | `credito_usar` consome só `garantiaUsada`, do mais antigo ao mais novo; saldo vira crédito novo; `testar-credito-garantia` (7 certos) | Igual | Igual | Casos de troca do dossiê não repetidos (ver seção B) | P0 |
| Saldo Normal cobrindo BB (C5, D2) e marca Kit antigo/novo por peça | Regra: Normal complementa BB, BB não complementa Normal; nota "Saldo do Normal cobriu R$ X do BB"; botão Kit novo/antigo por peça (`169d2050`). Auditoria dos brindes de 05/12 confirmou o motor | Igual | Igual | A escolha do saldo ainda é só pelo código da peça (ver seção B) | P1 |

### B. Feito só na 3110 ou parcial (precisa de decisão de publicar ou de teste)
| Reclamação original | Correção realizada | 3110 | 3000 | O que ainda precisa melhorar | Prio |
|---|---|---|---|---|---|
| Atraso calculado com data errada: 17/11 em revendedoras diferentes; −2 a −7 p.p. indevidos (C1, P03, P06, P15, P12, P14) | Pré-acerto simples (05/12): atraso e remarcação nascem como SUGESTÃO, vencimento da condicional da própria revendedora + 5 dias úteis de carência; só o que a representante confirma entra na conta | SÓ 3110, sem commit (`pre-acerto-simples.js`, `pre-acerto-sugestao.js`) | ABERTO (a 3000 não tem os arquivos) | Não há teste dos casos T12, T13 e T14 do dossiê. Falta a regra "sem data válida = penalidade zero e aviso". Falta auditar os acertos já finalizados desde 25/11 | P0 |
| Crédito de garantia entra na venda sem a representante saber; "só libera depois do pagamento" sem explicação (P56, P10, P11, P09) | Uso do crédito só depois de "Confirmar uso"; mostra só crédito disponível; um botão desfaz a confirmação | SÓ 3110 (`garantiaConf`, 06/12) | ABERTO | Troca de 1 peça por 2 abate duas vezes; crédito de R$ 72 com peça de R$ 88 não gera os R$ 16 (T08, T21): nenhum teste novo. Setor de Trocas ainda não validou | P0 |
| Brinde: peça BB escolhida como Normal vai para o saldo BB e cobra excedente errado (C5, P37, P57, P53) | Botão por peça troca BB↔Normal; lançamento manual de peça fora das condicionais com marca CONFERIR; código BB aceita letra no fim (BB1234L) | SÓ 3110 | ABERTO | Teste `testar-acertos` falha (seção D). O dossiê pede que a representante escolha o saldo e o sistema só sugira: parte feita. D5 (kit antigo x mês atual) sem decisão | P1 |
| Finalizar bloqueado com mensagem errada ("resolva os brindes") quando falta pagamento ou não há excedente (P70, P33) | Resto de até R$ 10,00 não trava o acerto por diferença de brinde (tolerância até 31/12) | SÓ 3110 (`tolFech` no app; a regra `tolerancia-acerto.js` já está na 3000 só para o Financeiro) | PARCIAL (o Financeiro fecha com até R$ 10,00; o app ainda trava) | Texto de cada bloqueio. Teste de finalização com 2 falhas (seção D) | P1 |
| Flanela MP0062 cobrada à parte, R$ 12,00 cada, aparece como "cobrança escondida" (C3, D3, P52, P55, P60) | Decisão do Marcus em 03/12: flanela NÃO tem comissão, é cobrada à parte e fora da venda e da faixa. Código pronto no commit `8eb92f46` (worktree `wt-brindes-compensa`, 05/12 12:14) | NÃO está (`MATERIAL_VENDIDO = ["MP0062"]`) | NÃO está | Publicar o commit `8eb92f46` ou refazer na 3110; a 3000 ainda coloca a flanela na venda (regra de 28/11, já revogada) | P0 |
| Dívida de acerto anterior (D4, P23, P47) | 30/11: dívida lançada à mão, bloco próprio, fora da venda, da comissão e do brinde; Pix aceita dívida + acerto | Igual | Igual | Não aparece na tela de Inadimplência; confirmação financeira no Direcionar sem teste com Pix real; D4 (pode entrar no acerto?) sem decisão final | P1 |
| Conta Pix depende do Financeiro direcionar; representante espera (P02, P13) | Regras automáticas (maquininha única, link por CNPJ, conta fixa e temporária, validade) | SÓ 3110 | ABERTO (`versoes.js` diz "continua em desenvolvimento") | Decidir os CNPJs 34, 46, 67 ligados ou só o 59; vínculo da Getnet do Atendimento Interno | P1 |

### C. Só solicitado ou sem correção (aberto)
| Reclamação original | Correção realizada | 3110 | 3000 | O que ainda precisa melhorar | Prio |
|---|---|---|---|---|---|
| Faixa de comissão e total calculados sobre base diferente da "Venda" do cabeçalho (C4, D1, P19, P04, P08): 25% em vez de 30% | Nenhuma | ABERTO | ABERTO | Decidir D1 (faixa pela venda bruta ou líquida). Depois, UMA função `calcularAcerto` para cabeçalho, bloco de vendas, resumo e limite do Pix | P0 |
| Valores escondidos R$ 115 (P58, P50), R$ 20 (P65), R$ 30 (P64) e R$ 6,24 (P12) | Nenhuma | ABERTO | ABERTO | Achar a origem; hoje só os R$ 12 (flanela) têm causa | P0 |
| Auditoria dos acertos finalizados desde 25/11 com atraso, multa ou cobrança à parte indevidos; devolver ou cobrar a diferença | Nenhuma (não existe script) | ABERTO | ABERTO | Consulta em leitura sobre `rpf`; estimativa do dossiê: R$ 2 mil a R$ 70 mil por mês só no atraso falso | P0 |
| Suíte com os 21 casos de teste do dossiê (T01 a T21) antes de cada publicação | Parcial: `testar-acertos` (470 na 3000), `testar-pecas-vendidas`, `testar-credito-garantia`, `testar-multas-livres` | PARCIAL | PARCIAL | Os casos T12 a T15 (atraso e multa), T08 e T21 (troca e crédito) e T20 (peça repetida) não existem como teste | P1 |
| Bipagem lenta, câmera sem ler, 15 min viram 40 a 50 min (P: 25/11, 27/11, 03/12, 05/12) | Leitor refeito em 28/11 (0.21.282 e 283) | Igual | Igual | Sem prova no aparelho; sem medida de tempo; SDK de leitura só cogitado | P1 |
| Erro de montagem (peça bipada 2 vezes, outra sem bipar) sem campo para registrar (P28, P38) | Nenhuma | ABERTO | ABERTO | Campo de ocorrência no acerto | P2 |
| Acerto de saída / só condicional; reabrir acerto finalizado; mensagens de bloqueio | Só reabrir sem pagamento (0.21.425) | PARCIAL | PARCIAL | Acerto de saída; reabrir acerto com pagamento | P1 |
| Brinde só depois da conta Pix; excedente vira segundo Pix e segunda conta (P34, P32, P44, P45, P46) | Corrigido caso a caso (dossiê) | PARCIAL (tolerância R$ 10) | ABERTO | Regra única para o excedente | P1 |
| D6 venda abaixo do mínimo (taxa R$ 35 com venda zero; média 495,33 libera kit) e D7 arredondamento de brinde com penalidade (44 × 85% = 37,40 vira 38) | Nenhuma | SEM DECISÃO | SEM DECISÃO | Marcus decide D6 e D7 | P2 |
| Peças do próximo mês: não aparece, não entrega, não assina; Excluir e mudar horário (P30, P41, P26, P42, P31); limite 15/15; revendedoras duplicadas (P18, P68, P66) | Excluir e mudar horário informados como prontos em 03/12; aviso de listagem cheia (0.21.403); duplicada (0.21.401) | Igual | Igual | Falta teste do fluxo "peças do próximo mês" com caso real | P2 |
| Canal único de erro com dono que não seja o fundador (formulário no Admin: print, revendedora, valor esperado, valor mostrado) | Nenhuma | ABERTO | ABERTO | Decidir quem tria | P2 |

### D. Alerta: a 3110 tem 3 testes vermelhos que a 3000 não tem
| Teste | 3000 | 3110 | Causa provável |
|---|---|---|---|
| `testar-acertos` | 470 certos, 0 errados | 469 certos, 1 errado: "AB0001 e BBABC0001 não valem como Select" | Regra nova de 06/12 em `consignado.js` (BB pode terminar com letra). O teste está velho ou a regra ficou larga demais |
| `testar-finalizacao-proximo-kit` | 65 certos, 0 falhas | 63 certos, 2 falhas: "depois de começar, a escolha das condicionais trava" e "contar de novo depois de concluída não muda nada" | Mudança em `mobile/conf-entrega-kit.js` (3 linhas, sem commit). Pode ser regressão |
Nenhuma publicação do app da representante antes de deixar esses três verdes.

### E. Reversibilidade das ações do acerto
| Ação | Reverte? | Onde |
|---|---|---|
| Multa (adicionar, editar, retirar, restaurar) | Sim, em qualquer momento; no acerto finalizado por ajuste rastreável | 3000 e 3110 |
| Reiniciar bipagem | Sim, com confirmação | 3000 e 3110 |
| Reabrir acerto gravado | Só sem pagamento, sem dívida abatida, sem crédito usado e sem kit entregue | 3000 e 3110 |
| Uso do crédito de garantia | Sim: Confirmar uso e botão que desfaz | Só 3110 |
| Brinde lançado | Excluir a peça; trocar BB↔Normal | Excluir na 3000; trocar só 3110 |
| Pagamento lançado | Excluir lançamento e remover comprovante | 3000 e 3110 |
| Acerto finalizado com pagamento | **Não reverte**; só ajuste de multa | Aberto (P1) |
| Kit novo entregue | **Não reverte**; pode entregar depois quando não entregou | Aberto (P1) |

### F. Ordem sugerida para resolver, uma por vez
1. Deixar verdes os 3 testes da 3110 (seção D).
2. Flanela: publicar ou refazer o commit `8eb92f46` (decisão de 03/12).
3. D1: Marcus decide faixa pela bruta ou líquida; depois `calcularAcerto` único (C4).
4. Atraso (C1) e multa de 10% (C2): testes T12 a T15 e travas "sem data = zero".
5. Garantia e troca (C6): testes T08 e T21 com o setor de Trocas; depois publicar `garantiaConf`.
6. Auditoria dos acertos finalizados desde 25/11 (C1, C2, C3, C7).
7. Origem dos R$ 115, R$ 20, R$ 30 e R$ 6,24.
8. Link da representante em "Aguardar conta"; Finalizar com mensagem certa.
9. Reabrir acerto com pagamento e desfazer entrega de kit.
10. Bipagem: medir tempo e provar a câmera no aparelho.
