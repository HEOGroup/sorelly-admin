# Representantes: pendências

Atualizado em 01/11/2026. Item resolvido sai daqui e vai para `decisoes.md`.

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
