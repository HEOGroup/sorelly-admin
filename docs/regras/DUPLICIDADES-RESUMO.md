# Duplicidades: resumo para a direção

Criado em 06/12/2026. Atualizado no mesmo dia com as decisões da direção sobre Lucas, Amanda e Marciane.
Nada foi apagado, unido, desativado nem alterado em produção. Sem dado bancário completo neste texto.

## 1. Destinos de pagamento (cp.destinos): decisões da direção

| Nome | Decisão da direção | Cadastro principal | Situação do outro | Ação preparada (NÃO executada) |
|---|---|---|---|---|
| Lucas Castilho | Era prestador pessoal do Marcus. Hoje é só da Sorelly | `dmwmji0j88d6` (Sorelly, PS) | `dmmwq3ylgolc` é o da família (`personaId` marcus, `prestFamId` seed_prest_p10). Sem uso em Direcionar, orientações ou pagamentos | **DESATIVADO em 06/12/2026 (ordem do Marcus)**, cp v82 → v83, só `ativo:false`. Ids, numerário e vínculos ficam. Cópia antes em `C:/Sorelly/lote-vinculos/copia-antes-desativar-duplicados-*.json` |
| Amanda de Oliveira Silva | Os dois cadastros são a mesma pessoa (confirmado). É a Amanda de Oliveira da Produção externa (fornecedor 46 nas Negociações) | `dmx5ab6vdkk4` (criado primeiro; é o que a Produção acha) | `dmx5ab77b8bk` é idêntico e a Produção nunca o escolhe (usa o primeiro que casa). Sem uso | Lançamento `prod-casa|Amanda de Oliveira|2026-12-03` (R$ 299,70, vence 08/12) **CORRIGIDO em 06/12/2026** (fornecedor passou de "Amanda de Miranda" para "Amanda de Oliveira"). **`dmx5ab77b8bk` DESATIVADO em 06/12/2026 (ordem do Marcus)**, junto com o do Lucas, cp v82 → v83, script `scripts/aplicar-desativar-duplicados.mjs` |
| Marciane | Representante da Sorelly com cadastro nas Negociações (confirmado) | PRESTADOR `dmx4wfn4lrh` (é o que o Direcionar usa) | REPRESENTANTE `dmvpd070t6tc` (RP, sem uso) fica como está: não unir | **GRAVADO em 06/12/2026 (ordem do Marcus):** numerário RP em `dmx4wfn4lrh`, cp v81 → v82, cópia antes em `C:/Sorelly/lote-vinculos/copia-antes-rp-marciane-*.json`, script `scripts/aplicar-rp-marciane.mjs` |
| Madalosso | Legítimo: fornecedor inativo (histórico) e prestador ativo | — | — | Nada |
| Ana Decorações | Funções diferentes | — | — | Nada |

### Lucas: o que existe no Admin Familiar

- O prestador familiar `seed_prest_p10` já está inativo.
- Dívidas R$ 6.745,27 e repasses R$ 6.745,27: saldo zero. Nenhum repasse desde setembro.
- A conta pessoal "Conta Lucas Castilho" continua ativa no Admin Familiar. Fica como histórico.
- Os dois destinos usam a mesma ficha de chave Pix. Gasto pessoal antigo NÃO passa para a empresa.

### Amanda: identidade e Produção (conferido em 06/12/2026)

- Amanda de Oliveira (Produção externa) e Amanda de Miranda são DUAS pessoas, cada uma com seu fornecedor nas Negociações (14 e 46). Regra da Produção de 02/12/2026.
- Amanda de Oliveira Silva = fornecedor 46 (Produção externa, vínculo funcionário). As 666 peças de novembro batem (8 notas, envio e devolução). Identificada pelo fornecedor 46, pelas notas e pelo pedido 255; não é prova de documento: a ficha não tem chave Pix.
- A Produção acha o destino pelo nome (palavras do fornecedor dentro do nome, ativo, PRESTADOR, o primeiro que casa). Os dois destinos casam. Vale o primeiro, `dmx5ab6vdkk4`. Desativar o segundo não muda nada na Produção.
- Os dois ids aparecem só em `cp.destinos`. Nenhum outro módulo cita os ids.
- **Problema real:** a conta `prod-casa|Amanda de Oliveira|2026-12-03` (R$ 299,70) está com `forn` = "Amanda de Miranda". O pedido 255 (fornecedor 46, R$ 299,70, Pix, vence 08/12) está Pendente. Como a conta acha o pedido pelo nome do fornecedor, ela aponta para o pedido de 08/12 da Amanda de Miranda (R$ 273,15). **CORRIGIDO em 06/12/2026 por ordem do Marcus:** `forn` passou para "Amanda de Oliveira", cpe v55 → v56, só esse campo, cópia antes em `C:/Sorelly/lote-vinculos/copia-antes-forn-amanda-oliveira-*.json`, script `scripts/aplicar-forn-amanda-oliveira.mjs`. A conta agora acha o pedido 255.

### Lucas: conferido de novo em 06/12/2026

- Os ids do Lucas só aparecem em `cp.destinos` (e o da Sorelly também em Contas a receber). O da família não tem uso em nenhum outro módulo.
- Nada pendente: saldo do prestador familiar zero e sem repasse desde setembro.

### Marciane: fluxo conferido

| Etapa | Resultado |
|---|---|
| Representante (ficha de Chaves Pix) | `rep|Marciane Silva de Castro`, sem documento na ficha |
| Negociações | Fornecedor 44 "Marciane", categoria Representante |
| Destino usado | PRESTADOR `dmx4wfn4lrh`, sem numerário |
| Direcionar | 2 Pix confirmados (R$ 141,00 por Lucas; R$ 1.027,80 por Marcus), ambos com janela 44 |
| Obrigação financeira | 1 abatimento vinculado em cada Pix, nenhum repetido |
| Acerto no Admin | Os 2 acertos estão finalizados (a revendedora da R$ 141,00 e Melany da R$ 1.027,80) |
| DevMaster (leitura de `dmabf`) | 1 baixa de R$ 1.027,80 em 01/12 (ORC 000048492) e 1 de R$ 141,00 em 02/12 (ORC 000048512), as duas na conta 011. Nenhuma repetida. Achada por valor e data; a ligação com o título não foi provada por número |
| Numerário certo | RP (Pix Representantes), igual a Thalita, Veridiana e Jessica. **Gravado em 06/12/2026** |

A ligação está provada por 4 identificadores existentes (fornecedor 44 nas duas janelas, 2 abatimentos vinculados, destino nos 2 Pix, ficha única da primeira palavra). Falta o documento: a ficha e o fornecedor não têm. Por isso a identidade fica "provável", não "confirmada pelo documento".
A representante responsável pelo Pix (Fabila, Mayara Heloise) NÃO é a beneficiária. Nunca usar o nome do responsável para achar o destino.

### Comparação com as outras MEI (13 Pix confirmados nos destinos de representante)

| Representante | Numerário | Pix | Abatimento nas Negociações |
|---|---|---|---|
| Thalita Torazzi | RP | 3 | 3 vinculados |
| Veridiana da Rosa | RP | 3 | 3 vinculados |
| Jessica Tobias | RP | 1 | 1 vinculado |
| Mayara | sem | 4 | 4 vinculados |
| Nagela Hess | sem | 1 | 1 vinculado |
| Marciane | sem | 2 | 2 vinculados |

- Nenhum abatimento repetido, nenhum Pix sem abatimento, nenhum destino errado.
- Sem numerário: Mayara (nome de uma palavra, identidade a confirmar) e Nagela (ficha com chave de teste: fica retida).

## 2. Chaves Pix no Admin

| Onde | O que repete | Recomendação | Decisão |
|---|---|---|---|
| Contas Pix: Santander da Anamaria | 2 contas com a mesma chave | Manter uma, desativar a outra depois de ver o uso | ☐ |
| Contas Pix: Itaú PJ do Marco | 2 contas com a mesma chave | Igual | ☐ |
| Contas Pix: Itaú PF do Marco | 2 contas com a mesma chave | Igual | ☐ |
| Admin Familiar: Itaú Black M2 | 2 contas, uma já inativa | Manter a ativa. A inativa fica como histórico | ☐ |
| Fichas da Greicy | 4 fichas com a mesma chave | Já decidido antes: elas compartilham a chave. Não é erro | — |

## 3. Contas bancárias da DevMaster (74 registros)

- Nenhuma conta idêntica repetida.
- 12 grupos de contas escritas de formas diferentes (dígito verificador ou zero no final). Um grupo tem códigos de banco 748 e 749 com o mesmo número. Outro grupo é dos caixas CXA e CA.
- Não dá para provar que são a mesma conta.
- Recomendação: pedir ao financeiro ou à DevMaster que confirmem. Corrigir só na DevMaster, nunca pelo Admin.
- Decisão: ☐

## 4. O que NÃO muda sem ordem específica

- Nenhum destino, conta ou ficha é excluído, unido ou desativado em produção.
- Os ids históricos ficam.
- A tela Numerários só avisa "Duplicidade para conferência" quando há dois ativos do mesmo tipo.

Onde ver: Financeiro › Cadastro › Numerários (linha "Destinos sem numerário", ao abrir) e Financeiro › Cadastro › Chaves Pix.
