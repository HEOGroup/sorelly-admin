# Setor Representantes

Resumo para ler primeiro. Para o detalhe: `decisoes.md` (o que o Marcus decidiu), `pendencias.md` (o que está aberto) e `pessoas.local.md` (ficha de cada representante, fora do Git).

## 1. O que o setor faz
A representante leva o kit à revendedora, faz o acerto na rua pelo app, entrega kit novo e reposição, e traz o retorno à empresa. A Sorelly paga comissão pelo que a revendedora pagou.

```
Michele distribui o kit novo ─► representante entrega e faz o acerto (app)
      │
      ▼
Agendamento confere dinheiro e condicional ─► Financeiro confirma ─► Comissões paga
```

## 2. Quem
| Quem | Papel |
|---|---|
| 23 representantes | Lista de RH (`domain/pessoas.js`): 19 só representantes e 4 que também são funcionárias (Ana Maria, Nayale, Rayssa, Thalita). Sabrina e Julia G. saíram em 19/10/2026. |
| Agendamento | Tem as representantes com cota (29 reais em 29/10; conferir). |
| Michele (Kits novos) | Distribui o kit novo. Supervisor: Nickolas. |
| Ana Maria (Agendamento) | Confere recebimento e condicional. |
| Nayale e Ana Maria (Financeiro) | Confirmam e pagam a comissão. |
| Marcus, Ana Maria e Nayale | Mudam as regras em "Configurar comissões". |

## 3. Regras de pagamento da representante
| Item | Regra |
|---|---|
| Comissão | 8% do valor do acerto que a revendedora pagou. O que ficou em aberto fica retido. |
| Percentual de cada uma | Existe um padrão (8%) e um percentual por representante, em "Configurar comissões". Algumas recebem 10%. **As representantes veem sempre 8%** (manual, Regras, telas). |
| Liberação | Agendamento confere, nota promissória assinada, financeiro confirma. |
| Datas | Grupo A: dias 1, 11 e 21. Grupo B: dias 6, 16 e 26. Corte às 13h do dia anterior. |
| Kit novo | R$ 20,00. Com expositor, R$ 35,00: a representante monta o expositor e envia a foto no app (sem foto, fica pendente). Só com termo e condicional assinados. Acerto + kit paga só a comissão do acerto. |
| Reposição | R$ 15,00 por entrega, com condicional assinada. |
| Compras de joias | Descontam da comissão (decidido em 02/11, ainda não está no sistema): parcela mínima R$ 50,00, dívida em aberto máxima R$ 1.000,00, última comissão desconta o que faltar. Detalhe no diário. |
| Combustível | km total ÷ 11 × preço do litro (gasolina comum, Paraná). Só para quem teve acerto no período, inclusive representante que também é funcionária. A representante envia o km até o corte (13h do dia anterior). Sem km no prazo, não paga naquela data; se enviar depois, é pago na próxima data. Não existe mais o valor fixo de R$ 200,00. |
| Pix direto | É só uma forma de pagar a representante. Não muda a comissão. |
| Bônus | Representante não tem bônus. |
| Acerto com loja | Não é pagamento. Sem comissão, fica em aberto. |
| Representante que sai | A comissão retida (parte que a revendedora não pagou) não é paga. Decidido em 02/11; ainda não está no sistema. |

## 4. Onde ficam as coisas
| O quê | Onde |
|---|---|
| Regras (leitura) | `/representantes-kits/regras-representantes` |
| Mudar percentual, datas, reposição, kit novo | Comissões → botão "Configurar comissões" |
| App da representante | `/app-representante` (cartão "Regras e comissões" = manual) |
| Manual da representante | `materiais-do-app/folder-representantes.html` (origem), `materiais-do-app/Regras & Comissões Representante 02-11.pdf`, `public/regras/rep-1..12.png` |
| Regiões, horários e viagens | `docs/setores/representantes/Mapa das representantes.md` |
| Processo do retorno do kit (agendamento → bipadora → faturamento), ler antes de mexer no Consolidado | `docs/setores/representantes/PROCESSO-RETORNO-DO-KIT.md` |
| Contexto antigo (comissão, Consolidado, placar) | `docs/negocio/CONTEXTO-REPRESENTANTES.md` |
| Regras de Pix | `docs/negocio/REGRAS-DE-PIX.md` |

Código principal: `src/apps/montagem/domain/comissoes.js`, `representantes.js`, `pessoas.js`; telas `pages/RegrasRepresentantes.js`, `ConfigComissoes.js`, `Comissoes.js`, `AvalRep.js`; apps `mobile/representante.js` e `mobile/regras-comissoes-app.js`; kits novos em `src/apps/kits-novos/domain/regioes-rep.js` e `viagens-rep.js`. Regras de cálculo: `src/apps/montagem/domain/CLAUDE.md`.

## 5. Regra de trabalho
Mudou uma regra? Atualize (1) o sistema, (2) o manual (HTML, PDF e imagens), (3) `decisoes.md` e o diário geral, no mesmo dia.

## 6. REGRA PERMANENTE: nada operacional é irreversível (Marcus, 06/12/2026)
Vale para todo o admin das representantes e para toda função nova. Antes de criar um bloqueio, leia esta seção.
1. **Durante o atendimento, toda ação operacional se desfaz:** voltar à etapa anterior, editar, cancelar, excluir ou refazer. Vale para condicionais e bipagem, multas e penalidades, crédito de garantia, trocas, brindes, pagamentos lançados, peças do próximo mês, devolução de peças e entrega do próximo kit.
2. **Uma etapa não trava porque outra começou.** Bipar não trava a escolha das condicionais nem o método (bipagem ou contagem manual). Tirar uma condicional remove só as conferências dela; as outras ficam. Quantidades, valores e progresso recalculam sozinhos.
3. **Confirmação só quando algo se perde** (peças já conferidas, valor já lançado). O texto diz o que sai e o que fica.
4. **O que já foi efetivado não some em silêncio:** pagamento confirmado, documento fiscal, movimentação de estoque, entrega assinada. Para esses há correção ou estorno, com a permissão que já existe, e o histórico fica. Hoje: acerto gravado reabre pelo botão de reabrir; entrega assinada (`kitNovoEntregue`) fecha a conferência.
5. **Proteções contra duplicidade e erro continuam:** registro do acerto (`temReg`, trava do servidor), erro de bipagem substituído (nunca somado duas vezes) e travas financeiras (conta do Pix, comprovante, diferença de brinde acima de R$ 10,00).
6. **No código:** a ação do reducer aceita ser refeita; a tela mostra o caminho de volta (Voltar, Corrigir, Conferir de novo). Aviso "fica travado" só existe se houver uma efetivação por trás, e o texto diz qual.
