

## 02/12/2026 (Fechamento simplificado e envio automático, v0.21.352 e v0.21.353)
- Publicadas com o OK do Marcus em 02/12/2026. A parte visual (0.21.352) e a funcional (0.21.353) estão prontas e testadas, mas só valem juntas: sem o envio automático, quem esperava a liberação do RH não teria como ir ao Financeiro.
- Primeiro envio automático novo: 21/12/2026 (ciclo de 01/12 a 20/12). Nada retroativo.
- Ver na tela real (porta 3000) só depois de publicar: a 3000 serve a pasta oficial.

## Decisões comerciais do Fechamento por pessoa (28/11/2026) — com número do exemplo
1. **Pagar sem conferência?** Hoje o valor já é devido assim que a peça é lançada. No exemplo (dezembro): R$ 175,00 de R$ 534,75 estão sem conferência (Carla R$ 60,00 lançados direto na grade, Crisbele e Bruna na Serenity). Se o pagamento esperar a conferência, esse valor sai do envio ao Financeiro até alguém conferir.
2. **Quem confere a Serenity?** Hoje ninguém registra. Sugestão: a supervisora (Crisbele) confere cada dia de cada pessoa. Muda só o campo Conferiu; o valor não muda.
3. **Sorelly precisa de conferência ou só anota?** Hoje não paga, então a conferência não muda dinheiro. Sugestão: só anotar.

## Conciliação de novembro (30/11/2026)
- Lançamentos de 27/11 (Serenity) e notas da Dávila de 25/11 a 30/11 não estão no servidor (modo simulação da pasta local). Lista para relançar: `recuperacao-30-11.local.md`.
- Faltam no servidor: 26/11 (Serenity e Interna), 27/11 (Interna) e 28/11.
- Mesmo nome escrito de dois jeitos entre nota e grade: Amanda de Miranda × Amanda Gonçalves; Michele × Michele Cassemiro. O estoque em posse fica com +180/−180 e +160/−160, e o envio ao Financeiro de 03/12 está no nome da nota. Escolher um nome por pessoa antes de enviar de novo.
- Interna com nomes repetidos: Medlin / Madlin / Mdlin; Isadora / Isadora Franca / Isqadora; Fernanda / Fernanda Santos; Sonia / sonia; Audrieli / Audrielli; Katia / Katia Biscoto; Geovana / Giovana; Jordana / Jordana Amorim; Leci / Leci Rosa; Amanda / Amanda Silva.
- Envio de R$ 73,05 da Leci para 03/12 ficou no registro, mas os 3 dias dela (20, 23 e 24/11) estão pagos. Conferir se a conta a pagar dela está aberta sem dever.
- Didi: 781 peças em posse (BB1350 591, BB1354 190) e nenhuma devolução lançada.
- 85 linhas sem valor: 50 da Externa (normal, a externa não lança preço), 23 da Serenity e 12 da Interna.
- Leci passa a R$ 0,30 em 01/12/2026 (antes estava na lista de R$ 0,45). Confirmar com o Marcus.

## Fechamento de novembro, situação no fim de 30/11/2026 (substitui a "Conciliação de novembro" acima)
Números e tabelas: `fechamento-novembro-2026.local.md`. Fluxo e regras: `LEIA-ME.md`.
- Resolvido: notas da Dávila e dos dias 24 a 30/11 lançadas pela planilha "PRODUÇÃO EXTERNA.xlsx"; Amanda de Miranda × Amanda Gonçalves e Michele Brito × Michele Cassemiro são a mesma pessoa (RH); Leci a R$ 0,30 de 01/12 confirmado pelo Marcus; pagamentos de 03/12 passaram para 08/12; baixa indevida de ciclo inteiro corrigida (pedido complementar).
- Depende da Diretoria:
  1. Leci: os registros mostram um Pix só (R$ 493,50) e saldo de R$ 285,00. Para lançar as 471 peças é preciso desfazer o "pago" de 24/11 e a baixa de R$ 73,05 (sem Pix por trás). Só com ordem.
  2. Seis produtoras sem cadastro de prestador (R$ 1.368,90): Deysiane, Graziella, Amanda de Oliveira, Maria Claudia, Rayssa, Agatha. Falta a chave Pix ou a decisão de pagar pela folha.
  3. (Encerrado em 01/12/2026: regra histórica de defeito preservada, nada a pagar. Ver `decisoes.md`.)
  4. Nomes dos responsáveis por envio, recebimento e conferência (RH, Maria).
- Depende da equipe: relatórios dos dias sem lançamento (Interna 03, 04, 10, 12, 16, 17, 25, 26, 27 e 30/11; Serenity 03, 04, 05, 06, 23, 26 e 30/11); devolução da Didi (781 peças desde 19/11) e da Ligia (201 peças).
- Limpeza que ainda falta: padronizar os nomes repetidos da Interna pelo RH (Produção › Cadastro); conferir o possível duplicado de 19/11 (Eli Ernanda, A2406018, 1 peça, duas vezes).
- Publicação (situação de 30/11, superada em 01/12/2026: o padrão passa; ver a seção abaixo). Nada commitado.

## 01/12/2026 — o que ainda exige a Diretoria ou o RH
- Lista única para o RH (cadastros, dias faltantes, responsáveis, nomes): `pendencias-rh.local.md`.
- Leci: prova feita (ver `decisoes.md`, 01/12/2026). Corrigir só com ordem: lançar as 471 peças (26/11 I0775 153; 27/11 BL0048 120, M0939 99, P2340 99), desfazer o "pago" de 24/11 e a baixa de R$ 73,05, deixar um pedido de R$ 285,00 para 08/12.
- Publicação: a `origin/master` (0.21.308) está 45 commits à frente desta pasta e toca `pf-mes.js`, `DirecionarPix.js` e `versoes.js`. Antes de publicar: juntar, renumerar a entrada 0.21.290 e rodar `npm run conferir`.

## 01/12/2026 (noite) — situação final do setor
- Feito: Leci regularizada (pedido 253, R$ 285,00, 08/12); Lígia (Didi) unificada; preço definitivo; responsáveis e permissões; Chaves Pix existentes reconhecidas pelo nome. Detalhes em `decisoes.md`.
- Depende da Diretoria: (1) criar em Negociações os 6 prestadores (Deysiane, Graziella, Amanda de Oliveira, Maria Claudia, Rayssa, Agatha) e o da Lígia (Didi) com vínculo funcionário, para o pedido nascer sozinho (o sistema bloqueou a criação automática de cadastros no Financeiro); (2) decidir se o envio ao Financeiro só acontece depois da conferência do RH; (3) ordem para publicar.
- Depende do RH: conta de acesso da Amanda Oliveira; chave Pix dela em Financeiro › Chaves Pix (a única funcionária sem chave); Pix da Lígia (Didi) e código das 4 peças a mais.
- Depende de outra sessão: o servidor da 3000 roda a pasta `sorelly-pub-direcionar` (código antigo da Produção); juntar com a `origin/master` (renumerar versões 0.21.290 a 0.21.293).

## 01/12/2026 (fim da noite) — situação final, substitui a seção anterior onde diferir
- Feito: 7 prestadores criados; liberação do RH antes do Financeiro (v0.21.294); total de 08/12 confirmado em R$ 5.350,65.
- Depende do RH: conta de acesso e Pix da Amanda de Oliveira (hoje sem conta e sem chave); Pix da Lígia (Didi) e código das 4 peças a mais; confirmar que a conta "Sandra Krefta" é a Sandra do RH.
- Depende da Diretoria: reiniciar o servidor da 3000 a partir de `C:\Sorelly\sorelly-acertos` (hoje roda `sorelly-pub-direcionar`: sem a trava e com vencimento 03/12 nos 7 pedidos novos); ordem para publicar (juntar com `origin/master` 0.21.308 e renumerar 0.21.290 a 0.21.294).

## 01/12/2026 (13h) — situação para reiniciar a conversa PRODUÇÃO (substitui as seções anteriores onde diferir)
- No ar (v0.21.337, commit `768501de`): três telas (Produção, Estoque, Fechamento); Fechamento Geral e Por pessoa em oito blocos. Teste: `node scripts/testar-producao-telas-render.mjs` (17 ok; inclui a trava das três telas).
- Servidor: a 3000 roda pela pasta oficial `C:Sorellysorelly-oficial`. As linhas antigas acima que citam `sorelly-pub-direcionar` e `sorelly-acertos` como servidor estão superadas.
- Amanda de Oliveira Silva e Amanda de Miranda Gonçalves são DUAS pessoas (02/12/2026). Amanda de Oliveira (R$ 299,70, pedido 255) tem prestador próprio, mas FALTA a chave Pix dela; não pagar antes.
- A IMPLEMENTAR (não é decisão pendente): encaminhamento automático ao Financeiro depois da liberação do RH. Até ficar pronto, os botões "Liberar para o Financeiro" e "Retirar liberação" continuam na tela.
- Layout: o Fechamento permanece compacto (decisão do Marcus); não aumentar valores nem espaços internos.
- Pendente (dados): divergência da Amanda (R$ 273,15 marcado pago na Produção, pedido pendente em 08/12); previsão de 08/12 = R$ 5.350,65.
- As quatro peças da Lígia permanecem SEMCODIGO (decidido; não investigar de novo).
- Pendente (RH): Pix da Lígia; confirmar a conta "Sandra Krefta".
