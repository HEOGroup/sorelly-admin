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
