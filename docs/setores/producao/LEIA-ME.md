# Produção — resumo do setor

Ler antes de mexer em qualquer tela ou regra da Produção. **Desde 01/12/2026 o setor tem TRÊS telas: Produção, Estoque e Fechamento** (o Cadastro é botão da Diretoria dentro de Produção). Treinamento das colaboradoras: `manual-treinamento-maria.md`. Decisões: `decisoes.md`. O que falta: `pendencias.md`. Números reais do mês: arquivos `*.local.md` (fora do Git). Lista única para o RH: `pendencias-rh.local.md`.

## 0. As três telas (01/12/2026)

| Tela | Endereço | O que tem | Veio de |
|---|---|---|---|
| Produção | `/producao/resumo` | Grade Interna, Serenity, Externa e Geral, indicadores, Produção por tipo, janela de lançamento, botão Cadastro (só Diretoria) | Produção e Cadastro |
| Estoque | `/producao/estoque` | Estoque geral (só Diretoria), estoque em posse das produtoras, Envio e devolução (notas NS e ND), histórico de notas | Estoque de Produção, Produção externa e Envio e devolução |
| Fechamento | `/producao/fechamento` | Visão por pessoa (conferência dos lotes, Liberação do RH) e visão por dia (valores, pagamentos, envio ao Financeiro) | Fechamento por pessoa e Pagamento por produção |

Permissão por BLOCO, não por tela: `producao_envio` vê só Envio e devolução; `producao_ver`/`producao_externa` leem Estoque e Fechamento; `producao_confere` só a visão por pessoa; `producao_libera` libera. Os links e as abas antigas abrem as telas novas (`comAbasProducao` em `navigation/perfis.js`). Teste: `node scripts/testar-producao-tres-telas.mjs`.

## 1. As três produções

| Produção | No sistema | Como paga |
|---|---|---|
| Interna | unidade `SORELLY` | Não paga por peça. O valor é só para a premiação do mês. |
| Serenity | unidade `SERENITY` | Premiação do mês (meta e faixas). |
| Domiciliar (externa) | unidade `CASA` | Por peça entregue, por Pix revendedora. |

## 2. Regras permanentes da domiciliar (Marcus, 30/11/2026)

| Regra | Valor |
|---|---|
| Preço até 30/11/2026 | R$ 0,45 por peça, para todas |
| Preço de 01/12/2026 em diante | Dávila, Leci e Ligia (Didi, a mesma pessoa) R$ 0,45. Demais R$ 0,30 (regra definitiva, Marcus 01/12/2026) |
| Data que vale | A data da ENTREGA da peça. Nunca a do envio nem a do lançamento |
| Ciclo | Entrega do dia 21 ao dia 20 |
| Conferência financeira | Dia 21 ao dia 25 |
| Pagamento | Até o dia 30. Mês sem dia 30: último dia do mês |
| Sábado, domingo ou feriado | Antecipa para o dia útil anterior |
| Exceção | Dezembro/2026 começa em 01/12. O que foi entregue até 30/11 paga em 08/12/2026 |

Código: `domain/producao-ciclo.js` (ciclo e vencimento) e `precoPecaCasa` em `domain/producao.js` (preço). Nada é configurado mês a mês. Teste: `node scripts/testar-ciclo-producao.mjs`.

## 3. Fluxo do setor

```
1. ENVIO          2. DEVOLUÇÃO        3. CONFERÊNCIA      4. FINANCEIRO           5. PAGAMENTO
nota de saída ->  nota de volta   ->  lote conferido  ->  pedido em Negociações -> Pix no Direcionar
(Envio e          (produzidas,        (Fechamento         e conta em Contas a      (baixa volta sozinha
 devolução)        defeito, sem        por pessoa)         pagar, sozinho)          para a Produção)
                   produzir)
```

| Passo | Tela | Quem faz | Autorização |
|---|---|---|---|
| 1. Separação e envio (domiciliar) | Produção › Estoque (bloco Envio e devolução) | Rayssa, Graziela e Amanda Oliveira | `producao_envio` |
| 2. Lançamento de envios e devoluções (domiciliar) | Produção › Estoque (bloco Envio e devolução) | Rayssa, Graziela e Amanda Oliveira | `producao_envio` |
| 3. Recebimento (domiciliar) | Produção › Estoque (bloco Envio e devolução) | Sandra | `producao_envio` |
| 4. Conferência (domiciliar) | Produção › Fechamento | Sandra | `producao_confere` |
| 5. Lançamentos da produção interna Sorelly e Serenity | Produção › Produção | Sandra e Crisbele | aba Produção (setor produção) |
| 6. Vistoria e conferência (interna e Serenity) | Produção › Fechamento | Deysiane | `producao_confere` |
| 7. Fiscalização dos lançamentos e do estoque | Produção › Estoque e Fechamento (só leitura) | RH (Maria Claudia) | `producao_ver` |
| 8. Conferência e liberação para o Financeiro (domiciliar) | Produção › Fechamento (visão por pessoa), bloco "Liberação para o Financeiro" | RH (Maria Claudia) | `producao_confere` e `producao_libera` |
| 9. Envio ao Financeiro | Automático, só do que o RH liberou (o que já tinha pedido antes de 01/12/2026 segue valendo) | Sistema | — |
| 10. Pagamento | Financeiro › Direcionar | Diretoria | — |

Estado em 01/12/2026: `producao_envio` = Diretoria, Rayssa, Graziella e Sandra (gravado em Acessos). `producao_confere` (nova) = Diretoria, Deysiane, Sandra e Maria Claudia (padrão do catálogo). Rayssa e Graziella ganharam o setor Produção na conta; a Sandra ganhou as abas Envio e devolução e Fechamento por pessoa. Amanda de Oliveira e Amanda de Miranda são a mesma pessoa (01/12/2026): vale a conta, o prestador e o Pix da Amanda de Miranda Gonçalves, que recebeu `producao_envio`.
Quem só confere (`producao_confere`) grava apenas conferir e reabrir lote. Não vê pagamento nem cadastro. **[SUBSTITUÍDO em 02/12/2026: a liberação do RH não existe mais; a domiciliar vai sozinha ao Financeiro quando o ciclo fecha. Ver decisões do setor, v0.21.353. O texto abaixo é só histórico.] Liberação do RH (Marcus, 01/12/2026, padrão das bonificações de kits):** a domiciliar só nasce em Negociações e só aparece no Direcionar depois que o RH libera o pagamento da pessoa (`pr.liberados[id]`, ações `pag_liberar` e `pag_retirar`). Só a Diretoria e quem tem `producao_libera` (padrão: Diretoria e Maria Claudia) liberam. A liberação vale para TODOS os pagamentos, inclusive pedidos criados antes da regra: sem ela o valor não aparece no Direcionar. Retirar a liberação esconde o valor de novo (o pedido em Negociações não muda). Interna e Serenity (bônus do mês) não mudam. Teste: `node scripts/testar-producao-liberacao.mjs`.

Para ligar uma pessoa a um passo: Acessos › dar a autorização da coluna. Não precisa de código.

## 4. O que o sistema faz sozinho

- Calcula o preço pela data da entrega e o ciclo de cada peça.
- Junta tudo em UMA obrigação por produtora e por ciclo (id `casa|nome|data`).
- Cria o pedido em Negociações e a conta em Contas a pagar, e refaz o valor se a produção mudar e nada foi pago.
- Pagamento parcial: o que já foi pago fica intacto. O resto sai num pedido complementar (sufixo `#2` no envio e `-2` na conta).
- Dá a baixa na Produção quando o pedido fica pago no Direcionar, só se o valor pago for o valor do ciclo.

## 5. O que ainda é manual

| O que | Por quê | Como tirar da Diretoria |
|---|---|---|
| Lançar envio e devolução | Hoje a equipe manda planilha ou mensagem, e a Diretoria repassa | A pessoa do passo 1 e 2 lança direto na tela. A planilha paralela deixa de existir |
| Produtora sem cadastro de prestador | Sem prestador, o sistema não cria o pedido | Feito em 01/12/2026 para as sete (nome do RH, Pix de Chaves Pix). Pessoa nova: cadastrar em Negociações › Prestadores com o mesmo nome do RH |
| Liberação do RH a cada ciclo | O pagamento só segue depois da conferência do RH | Maria Claudia libera em Fechamento por pessoa |
| Envio automático ao Financeiro | Só roda com alguém da Diretoria com o sistema aberto | Nenhuma ação: abre sozinho no primeiro acesso do dia |
| Conferência dos lotes | Ninguém registra hoje | A pessoa do passo 3 confere em Fechamento por pessoa |
| Nomes repetidos na Interna | Cada uma digita o nome de um jeito | Produção › Produção › botão Cadastro (só Diretoria) › padronizar pelo RH |

## 6. Cuidados

- Nome da nota tem de ser igual ao nome do prestador (ou conter 2 palavras dele). Senão o pedido não é criado.
- Localhost grava no banco real. Nunca lançar dado de teste.
- Outra sessão (Direcionar) mexe em `producao.js` e `ProdPagamentos.js`. Só Edit pontual.
