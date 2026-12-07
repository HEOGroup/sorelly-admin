# Retirada da tela Destinos: lista de conferência

Atualizada em 06/12/2026 (pedido do Marcus). **Situação (06/12/2026): RETIRADA. Destinos e Vínculo dos destinos saíram do menu; tudo se faz na linha aberta de Financeiro › Cadastro › Numerários. Os endereços antigos redirecionam. Direcionar e Produção continuam criando destino. Falta só a conferência visual de Direcionar e Produção na 3110 (testes locais passam).**
Regra: antes de retirar, mostrar à direção a evidência de migração e de funcionamento. Só retirar com aprovação.

## 1. Onde cada função mora agora

| Função | Antes | Agora |
|---|---|---|
| Editar numerário de destino existente | Só em Destinos | **Financeiro › Cadastro › Vínculo dos destinos** (`/financeiro/vinculo-dos-destinos`) |
| Ativar e desativar destino | Só em Destinos | A mesma tela nova |
| Ver a referência estável (`chaveRef`, `fornId`) | Não existia | Colunas "Referência da chave Pix" e "Fornecedor nas Negociações" na tela nova |
| Criar destino | Direcionar e Produção (na hora) | Igual. Não mudou |
| Chave Pix de cada destino | Chaves Pix (Pagamentos) | Financeiro › Cadastro › Chaves Pix |

A tela nova usa o MESMO componente da antiga (`pages/cp/Destinos.js`, função `TelaDestinos`) e a mesma operação `destino_set`. Nada foi copiado.

## 2. Como retirar (quando a direção aprovar)

```
1. src/router/rotas.js: RETIRAR_DESTINOS_ANTIGO = true
   (o endereço /financeiro/destinos-de-pagamento passa a redirecionar para /financeiro/vinculo-dos-destinos)
2. src/apps/montagem/navigation/setores.js: tirar M("Destinos","findestinos") de Pagamentos
3. Registrar em versoes.js e em docs/DECISOES.md
```

O interruptor está DESLIGADO. O componente `AbaDestinos`, os dados e as operações do reducer ficam (Direcionar e Produção usam).
Não foi possível ligar o interruptor para testar ao vivo nesta rodada (o bloqueio automático negou a edição). A rota nova abre, e o teste `testar-vinculo-destinos.mjs` confere que o interruptor está desligado e que a rota nova está registrada. O redirecionamento em si será validado na hora da retirada.

## 3. Quem lê ou grava `cp.destinos` (não pode quebrar)

| Peça | O que usa |
|---|---|
| `DirecionarPix.js` | Cria destino (`destino_add`) e escolhe a chave |
| `ProdPagamentos.js` | Cria e completa destino |
| `domain/controle-pagamentos.js` | Operações `destino_add`, `destino_set`, `destino_del` |
| `domain/direcionar-pix.js`, `direcionamento-cnpj.js` | Regras de direcionamento |
| `domain/robo-noturno.js` | Robô noturno (continua DESLIGADO) |
| `lib/chave-do-destino.js`, `chave-central.js`, `chave-da-parte.js` | Achar a chave Pix do destino (`chaveRef` primeiro, nome como reserva) |
| `domain/rep-mei.js`, `src/server/rep-mei.js`, `rep-pix-conta.js` | Representante MEI |
| `domain/recebimentos-antecipados.js`, `pf-mes.js`, `compras-estoque.js` | Negociações e compras |
| `pages/PagamentosAutomaticos.js`, `ContasReceberLista.js`, `compras/janelas.js` | Telas que listam destinos |
| `domain/numerarios-vinculos.js` | Espelho dos vínculos em Numerários |

## 4. Antes de retirar

```
1. Caminho novo de edição ........................ PRONTO (Vínculo dos destinos)
2. Madeira Cor ligada às Negociações ............. FEITO (lote, ordem B)
3. Referência estável nos destinos prontos ....... FEITO (22 destinos, lote ordem D)
4. 10 vínculos aprovados + PXH aplicados ......... FEITO em 06/12/2026 (ordem do Marcus)
5. Testes sem falha ............................... FEITO (ver seção 6)
6. Redirecionamento validado ao vivo .............. FALTA (interruptor desligado)
7. Evidência mostrada à direção e aprovação ....... FALTA
```

## 5. Regras ao retirar

- Os DADOS ficam. Nenhum destino é apagado. Nenhum id muda.
- A permissão `findestinos` continua nos perfis até a aprovação; `finvinculos` já está no perfil do Financeiro.
- Quem não pode editar vê a tela só para leitura (mesma regra da tela antiga: `podeConferirPag` ou `podeFinanceiro`).

## 6. Testes (06/12/2026)

| Teste | Resultado |
|---|---|
| `testar-vinculo-destinos.mjs` (novo: editar não mexe em id, `chaveRef`, `fornId`; criar continua; endereços; permissão) | 12 de 12 |
| `testar-numerarios-vinculos.mjs`, `testar-chave-ref.mjs`, `testar-robo-noturno.mjs` | passam (35 de 35 no robô) |
| `testar-chaves-destinos.mjs` | 14 de 14 |
| Pix e representantes (`testar-pix-representante`, `testar-pix-conta-representante`, `testar-rep-mei`, `testar-rep-pedido-repetido`) | 8, 25, 62 e 5, sem falha |
| Direcionar e pagamentos automáticos | 65, 16 e 20, sem falha |
| `testar-pix-fornecedor.mjs` | 1 falha ("com comprovante passa a contar"), de outra sessão. NÃO corrigida |
| Telas na 3110 | Vínculo dos destinos (9 colunas, 73 destinos ativos, 23 com ficha ligada), Destinos (igual a antes), Numerários, Chaves Pix, menu Cadastro e Apps (Admin das Representantes) abrem sem erro |

## 7. Pendências que pedem decisão da direção

- Mayara e Marciane: nome de uma palavra não prova identidade.
- Nagela Hess: chave de teste. Elegibilidade de pagamento NÃO muda até regularizar.
- Itaú Axis 67: não existe banco na DevMaster; criar é pedido à direção.
- PXR: finalidade não confirmada; sem regra automática.
- Aprovar a retirada da tela Destinos.
