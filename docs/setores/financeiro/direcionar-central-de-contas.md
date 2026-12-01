# Direcionar · Central de Contas: regras combinadas (Marcus, 01/12/2026)

Referência desta entrega. Nada aqui foi publicado. Exemplos na 3000: `/financeiro/direcionar-pix?exemplo=1` (A) e `?exemplo=2` (B), só em memória.

## 1. Como a Central lê o acerto
- A Central avalia o acerto completo. A ordem das linhas digitadas não muda a sugestão.
- Para decidir se o Pix vai direto ou passa pelo Financeiro, somam-se os Pix do mesmo acerto (dois de R$ 600 = R$ 1.200). Cada linha continua direcionável sozinha.
- Máquinas, contas e CNPJs vêm de "Contas para pagamentos de acertos". Vale a máquina ou o link realmente usado na venda.

## 2. Cartão, link e conta de destino
- Cartão + Pix: até R$ 1.000 de Pix no acerto (inclusive) vai direto ao CNPJ da maquininha. De R$ 1.000,01 em diante vai ao Direcionar com sugestão.
- Duas contas do mesmo CNPJ podem receber: sugerir a mais negativa, contando o que já foi direcionado. Exemplo aprovado: R$ 300 no cartão do 59 + R$ 700 de Pix → Sicredi Serenity 59, se for a mais negativa.
- Link + Pix segue o CNPJ do link. Com todas as contas do CNPJ positivas, o destino fica no CNPJ.
- Misto: R$ 800 no link do 34 + R$ 300 no cartão do 59 + R$ 400 de Pix → 34 (recebeu a maior parte).
- Pontual do atendimento interno tem regra própria: o Pix procura destino fora das contas da empresa (fornecedor ou prestador com saldo aberto).

## 3. Pix avulso, dinheiro e contas negativas
- Só Pix: procura dívida elegível ou conta negativa. A máquina cadastrada da representante, se não foi usada, não decide o destino.
- Michele com R$ 700 de produção vencendo hoje e Pix de R$ 700: quita Michele. Vencendo em oito dias: Sicredi 34.
- R$ 3.000 em dinheiro + R$ 450 de Pix, com R$ 450 da Michele vencendo hoje: quita Michele.
- Pix avulso pode ir ao 59 (−R$ 25 mil) e os seguintes ao Sicredi 34 para liquidar o rotativo. Sicredi 34 e rotativo são a mesma conta.
- O saldo bancário é manual, uma vez por dia. A sugestão conta os Pix direcionados que ainda não entraram no saldo; o Pix já incluído no saldo conta uma vez só.

## 4. Como escolher a dívida
- Cada fechamento é uma dívida. Na Pontual, cada período de dez dias é avaliado sozinho. Acima de R$ 10 mil vale o valor original do fechamento.
- Dívida grande: preferir Pix a partir de R$ 500 (Pontual, Point, Mega Sul, Xangai). Na reta final, com saldo até R$ 700, aceita a partir de R$ 300. Resto de R$ 240 da Pontual foi exceção aceita.
- Preferir Pix inteiro. R$ 900 com destino elegível para R$ 900 vai inteiro. Duas dívidas no mesmo dia (R$ 850 e R$ 2.400): o Pix de R$ 850 quita a primeira.
- Produção recebe até o vencimento. Amanda de Oliveira R$ 300 e Michele Brito R$ 800 vencendo hoje: Pix de R$ 500 vai inteiro para Michele. Michele atrasada e Ellos vencendo hoje: vai para Michele.
- Ao direcionar, o valor fica comprometido. Cancelar libera. O comprovante atualiza o pagamento existente sem duplicar a baixa.

## 5. Empresa, sócios e prestadores
- Higor · Sorelly e Higor · Marcus são destinos distintos.
- Entre obrigações equivalentes, a empresa vem antes da pessoal. O vencimento pesa: Greice · Anamaria vencida ontem recebe antes de Higor · Sorelly que vence em 12 dias.
- Greice aparece por titular (Marcus, Anamaria, Ana Beatriz). O seletor mostra só quem tem saldo.
- Integração completa com Contas a pagar e a tela para ajustar regras e prioridades ficam para a próxima etapa.

## 6. Como o bloco aparece
- Resumo: "Revendedora | nome"; abaixo "Representante | nome" ou "Interno | funcionária". Fila vazia: campos em branco.
- Pagamento mostra "Pix", "Cartão crédito 2x". Cartão já pago fica visível, com a maquininha na Conta e status "Pago".
- Seletor com nome curto (ex.: Sorelly · Pontual). A representante recebe favorecido, banco, chave e valor.
- Toda linha "A direcionar" tem seletor e ação próprios (inclusive Pix parcial e diferença de brinde). Enviar a conta e receber o comprovante são etapas distintas.

## Decisões que ainda faltam
| Situação | Hoje | Falta decidir |
|---|---|---|
| Link + Pix, todas as contas do CNPJ positivas | Fica no CNPJ | Desempate entre duas contas positivas |
| Misto com empate de valor (link x cartão) | Vale o link | Qual CNPJ ganha no empate |
| Pix de dívida que vence em N dias | Michele hoje: quita. Em 8 dias: Sicredi 34 | Ponto de corte entre os dois casos |
| Pix avulso entre 59 negativo e Sicredi 34 | Conta mais negativa | Quando alternar os destinos |
| Visão real da chave no Admin da representante | Conferida pela função do servidor, chave mascarada | Conferir com o login dela |
