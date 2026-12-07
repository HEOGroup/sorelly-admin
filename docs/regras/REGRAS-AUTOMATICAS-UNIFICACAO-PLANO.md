# Regras automáticas: plano da tela única (06/12/2026)

Decisão já aprovada: unir "Contas das representantes" e "Regras automáticas" numa única tabela dinâmica.
**STATUS (06/12/2026): IMPLEMENTADO na 3110 (v0.21.433), sem commit.** O texto abaixo é o plano original. O que mudou na prática: o histórico, as regras, a fila (só contagem, sem tabela) e as contas que recebem Pix moram na linha aberta da Sorelly; "Maquininhas por representante" virou a coluna Automação; a tabela das representantes é o gancho `useContasRep` (em `DirecionarPix.js`, movido sem reescrever). Teste: `scripts/testar-tela-unica-regras.mjs` (12 verificações).
Primeira linha = Sorelly (configurações gerais). Demais linhas = uma por representante, com contas e elegibilidade para automação.

## 1. Estado de hoje (conferido no código e nos testes)

Pagamentos tem 4 telas: Resumo geral, Direcionar, Contas das representantes, Regras automáticas. A meta é 3 (sai Contas das representantes).

| Tela | Arquivo | O que tem |
|---|---|---|
| Contas das representantes | `pages/ContasRepresentantes.js` (2,8 KB) que só chama `AbaContasRep` em `pages/DirecionarPix.js` (linha 1005) | Tabela por representante: Maquininha ou link, Conta maquininha ou link, Conta fixa, Vale até, situação (Automático, Conferir, Fixa), Nova conta. Botão que abre "Regras & Condições": Quantidades, Regra obrigatória, Valor fora do normal e Regras do Pix em ordem (`pages/RegrasPix.js`) |
| Regras automáticas | `pages/PagamentosAutomaticos.js` (14 KB) | 6 blocos: Robô noturno (liga/desliga, janela, Rodar agora, última rodada), Regras de automatização, Exceções para o Financeiro, Histórico de direcionamentos automáticos, Maquininhas por representante, Contas bancárias |

Motor e dados (não mudam): `domain/direcionar-pix.js` (`dpAutoCfg`, `dpPlanoMaqUnica`, `LIMITE_ISENCAO_AUTO`), `domain/direcionamento-cnpj.js` (`dpPlanoLinkCnpj`), `domain/robo-noturno.js`, servidor `src/server/robo-noturno.js` e rota `/api/automatico/direcionar`. Dados em `s.dp` (módulo `dpc`), `s.lp`, `s.cp`.

## 2. O que cada requisito da direção usa hoje

| Requisito | Onde está hoje | Situação |
|---|---|---|
| Maquininha ou link; conta da maquininha ou link | `AbaContasRep` | Implementado. Falta mover para a tela única |
| Conta fixa, conta temporária, data de validade | `AbaContasRep` (`dp.contasRep`, `dp.contasRepExtra`, "Vale até") | Implementado. Falta mover |
| Situação Automático, Conferir ou Fixa | `AbaContasRep` | Implementado. Falta mover |
| Maquininha única; link no CNPJ 59 | `PagamentosAutomaticos` (`dpPlanoMaqUnica`, `dpPlanoLinkCnpj`) | Implementado e testado (20 de 20) |
| Regras ordenadas do Pix | `RegrasPix.js`, dentro do modal de Contas das representantes | Implementado. Falta mover |
| Limite de R$ 3.000,00 | `LIMITE_ISENCAO_AUTO` e `dp.limite` | Implementado e testado (isenção 35 de 35) |
| Robô noturno e janela | bloco Robô noturno | Implementado e testado (35 de 35) |
| Execução manual das regras | botão "Rodar agora" (robô) e botão das Exceções | Implementado |
| Último direcionamento automático | Histórico (e coluna "Última rodada") | Implementado |
| Histórico completo | bloco Histórico | Implementado. Fica como linha aberta da Sorelly |
| Isenção, duplicidade, bloqueio de Rotativo e Garantida | motor `direcionar-pix.js` | Implementado e testado. NÃO mexer |
| Exceções para o Financeiro | bloco do mesmo nome | Os pedidos pendentes continuam no Direcionar. Não ganham tabela nova: ficam como contagem e botão na linha da Sorelly |
| Novos cadastros de destino ou numerário | Não existem em Regras automáticas | Correto. Não criar |

Testes que passam hoje: pagamentos automáticos 20, robô noturno 35, isenção automática 35, Pix de representante MEI 62.

## 3. Desenho mínimo (sem arquitetura paralela)

```
Regras automáticas (tabela única, TabelaPlanilha)
  Linha 1  Sorelly ......... robô (situação, janela, Rodar agora, última rodada),
                             limite R$ 3.000,00, maquininha única, link CNPJ 59,
                             regras do Pix (abre o modal que já existe),
                             linha aberta = histórico completo e exceções
  Linhas   cada representante: maquininha ou link, conta da maquininha ou link,
                             conta fixa, conta temporária, vale até,
                             situação (Automático, Conferir, Fixa), elegível
```

Passos pequenos, na ordem:

1. Tirar a lógica de linhas de `AbaContasRep` para uma função pura exportada (as linhas por representante). Mudança de mover, não de reescrever.
2. Montar a tela única dentro de `PagamentosAutomaticos.js`, que já é o endereço de Regras automáticas. Reaproveitar `TabelaPlanilha`, `BlocoPainel`, `CampoMini` e o modal `Regras & Condições`.
3. Tirar "Contas das representantes" do menu (`navigation/setores.js` linhas 16 e 165 e `perfis.js`) e redirecionar `pagamentos-contas-das-representantes` para `pagamentos-automaticos`, FORA do mapa de endereços (mesmo cuidado da v0.21.432).
4. Testes: os 4 que já existem mais um teste novo do menu e do redirecionamento, no modelo de `scripts/testar-vinculo-destinos.mjs`.
5. Conferir na 3110 com `SIMULACAO_ACERTOS=1` e registrar em `versoes.js` e `docs/DECISOES.md`.

## 4. Dependências e conflitos

| Item | Risco | O que fazer |
|---|---|---|
| `pages/DirecionarPix.js` (200 KB) e `domain/direcionar-pix.js` têm alterações ainda não commitadas de outras sessões (arquivos novos `app/api/pagamentos/`, `rep-pag.js`, testes de ações por parte) | Mexer no passo 1 pode sobrescrever trabalho de outra sessão | Só começar depois que essas sessões commitarem, ou fazer o passo 1 com Edit pontual e avisar. Não reescrever o arquivo |
| `AbaContasRep` grava ao abrir a tela (`limite`, `aplicar_maq`) | Se a linha da Sorelly não rodar o mesmo efeito, a conta fixa das maquininhas deixa de ser aplicada | Manter os dois efeitos no mesmo lugar |
| Simulação 3110 | Gravação some | Esperado. Conferir leitura e menu |
| Permissões `dirregras` e `pagauto` | Quem só tinha uma das duas perde a tela | Dar `pagauto` a quem tinha `dirregras`, como foi feito com `findestinos` |
| Fotos de referência (`tests/fotos`) | A tela muda de desenho | Aprovar fotos novas depois, pelo fluxo do CI |

## 5. O que falta aprovar

- Começar o passo 1 agora ou esperar as outras sessões commitarem `DirecionarPix.js`.
- Confirmar que o modal "Regras & Condições" continua como está, aberto por botão na linha da Sorelly.

---

# Mapa das regras de pagamento automático (07/12/2026) — leitura do código, nada foi alterado

Fonte: leitura de `domain/direcionar-pix.js`, `direcionamento-cnpj.js`, `getnet-pontual.js`, `pix-regras.js`, `validade-conta.js` e do módulo `lp` na 3110. Sem teste financeiro novo; só a validade da conta temporária tem teste (`scripts/testar-validade-conta.mjs`, 21 casos).

## A. Mapa único (regra · motor · dados · onde se configura · tipo · quem executa · impacto · duplicidade)

| Regra | Motor | Dados | Configura em | Tipo | Executa | Impacto | Duplicidade / nota |
|---|---|---|---|---|---|---|---|
| Isenção de diferença até R$ 10,00 | `direcionar-pix.js` (`LIMITE_ISENCAO_AUTO`) | pedido | só código | Obrigatória | Sistema (tela e robô) | Isenta e registra motivo | Texto da regra repetido na tela e em `versoes.js` |
| Pedido repetido | `direcionar-pix.js` | pedidos `dp.pix` | só código | Obrigatória | Sistema | Não entra de novo na fila | — |
| Pix para Rotativo / Garantida | `direcionar-pix.js`, `direcionamento-cnpj.js` (`rotativo`) | tipo da conta | só código | Obrigatória | Sistema | Bloqueia a conta | Checada em 2 arquivos |
| Valor fora do normal (R$ 3.000,00) | `LIMITE_ALTO_PADRAO` (direcionar) **e** `LIMITE_LIGAR_FINANCEIRO` (`pix-regras.js`) | `dp.limiteAlto` | Regras gerais (campo) | **Configurável** (só ele) | Sistema + Financeiro confirma | Não usa conta fixa | **Duas constantes de 3.000 com o mesmo fim** |
| Pix < R$ 50 para prestador | `aplicaPixPequeno` (regra 22) | destino Itaú Marco PJ | só código | Obrigatória | Sistema | Troca o destino | Não aparece em Regras gerais |
| Maquininha única | `dpPlanoMaqUnica` | `lp.vinculos`, `lp.meios` | Regras gerais (Ligar/Desligar) → `dp.auto.maqUnica` | Configurável | Sistema | Direciona para o CNPJ da maquininha | — |
| Link por CNPJ (chave geral) | `dpPlanoLinkCnpj` | links do acerto, saldos | Regras gerais → `dp.auto.linkCnpj` | Configurável | Sistema | Conta do CNPJ com saldo mais negativo | — |
| Link CNPJ 34/46/59/67 | `REGRAS_CNPJ` (constante) | código | **só código** | Fixa no código | Sistema | Igual acima | Ver D |
| Conta fixa da representante | `dpAplicarMaquininhas`, `contasRep` | maquininha/link | automática (`auto:true`) ou escolha do Financeiro | Configurável | Sistema aplica; Financeiro confere | Regra 11 do Direcionar | "Conta fixa" e "conta temporária" ficam no mesmo registro (`contasRep` + `contasRepExtra`); `auto:true` permanece depois de escolha manual |
| Validade da conta temporária | `validade-conta.js` (novo) | `contasRepExtra.duracao/ateTs/ate` | Regras automáticas › Vale até | Configurável | Motor (`direcionar-pix.js`), Direcionar e tela | Volta à conta do CNPJ da maquininha ou link | Antes havia 3 leituras de `ate` (motor, Direcionar, tela); agora 1 função |
| Regras do Pix (4) | `pix-regras.js` | `s.px.regras` | Regras gerais › Editar regras | Configurável (ordem, ligar, excluir) | Sistema sugere; Financeiro confirma | **Sugestão**, não direcionamento | — |
| Atendimento Interno (Getnet) | `getnet-pontual.js` + regras 2 e 5 | `lp.meios` MGETNET | só código | Obrigatória | Sistema sugere; Financeiro escolhe | Pix < R$ 1.000: Pontual ou fornecedor | Ver E |

## B. Maquininha
- Equipamento único: `dpMaqsDaRep` lista as maquininhas ativas ligadas à representante em `lp.vinculos`; uma só = automático; mais de uma = o Financeiro confirma (motivo mostrado).
- CNPJ: tirado de `cnpjId` do meio (34, 46, 59 ou 67). Sem CNPJ válido = "Maquininha sem CNPJ", não automatiza.
- Conta fixa: destino ativo do CNPJ do equipamento (`dpAplicarMaquininhas`), marcada `auto:true` até o Financeiro conferir.
- Atendimento Interno: a Getnet (`MGETNET`, uso Sorelly, dono Valdir, `cnpjId` vazio, `viraPagamentoFornecedor:true`) é da Pontual (CNPJ 46). Não há conta fixa nem temporária nessa operação.

## C. Link
- CNPJ do link: texto "CNPJ NN" na conta do lançamento ou link pago em Link de pagamento (`linksDoAcerto`).
- Escolha: conta do mesmo CNPJ com o saldo mais negativo; empate, saldo indisponível, nenhuma negativa ou links de CNPJs diferentes = manual.
- Conta temporária: se a representante tem conta marcada e válida, ela vale primeiro (regra 11); vencida ou acima do limite, cai no CNPJ do equipamento (regra 12).

## D. Configuração por CNPJ (34, 46, 59, 67)
| CNPJ | Estado gravado | Estado efetivamente usado | Fonte | Condições | Pendência |
|---|---|---|---|---|---|
| 59 | `ativa:true` (05/12/2026) | Ligado, se a chave geral estiver ligada | `REGRAS_CNPJ` + cabeçalho de `direcionamento-cnpj.js` | Saldo atualizado, conta negativa, um só CNPJ no acerto | — |
| 34 | `ativa:true` (05/12/2026) | Igual | Cabeçalho: "ligados no mesmo dia por ordem do Marcus" | Igual | A decisão anterior falava só do 59; ordem do Marcus só no comentário do código |
| 46 | `ativa:true` (05/12/2026) | Igual | Igual | Igual | Igual |
| 67 | `ativa:true` (05/12/2026) | Igual | Igual | Igual | Igual |
Não existe chave por CNPJ: só a chave geral `linkCnpj`. Nada foi alterado.

## E. Regras do Pix e Atendimento Interno
- Regras do Pix: 4 cadastradas; seguem a ordem da lista; a primeira que casa sugere a conta. É **sugestão**: o Financeiro confirma.
- Itaú Marco PJ: existe como destino (`cnpjId:"ITM"`, `controle-pagamentos.js`) e recebe Pix pequeno (< R$ 50, prestador). **Não há vínculo comprovado entre a Getnet do atendimento e o Itaú Marco PJ.** A direção informou "Getnet · conta fixa Itaú Marco PJ", mas o código e a regra de 02/12/2026 dizem Getnet = Pontual (CNPJ 46). Por isso a linha Sorelly mostra Conferir e "Sem integração" e não grava nada. Decisão pendente: ver "Pendências".

## F. Etapas (não confundir)
Escolha do destino (sugestão do motor ou do Financeiro) → autorização (`status direcionado`, autoRegra) → informação de pagamento (comprovante do Pix) → confirmação do recebimento (`recebimentos` vivos no pedido) → conciliação (`conciliar-devmaster.js`, só conta da empresa) → baixa da obrigação (abatimento vinculado nas Negociações, `obrigacaoId`). Trocar a conta temporária só muda a escolha do destino; não confirma nada.

## G. Divergências entre documentação e código
1. CNPJs 34, 46 e 67: documentação falava em só o 59; o código liga os quatro (comentário cita ordem do Marcus).
2. Atendimento Interno: pedido da direção (Itaú Marco PJ) x código (Getnet = Pontual, sem conta fixa).
3. "Vale até" era data (dia inteiro, UTC); agora é duração com hora (Brasília). Datas antigas continuam como eram.
4. Sábado: `feriados.js` diz que o sábado tem expediente (acertos); a validade "dia útil" usa segunda a sexta (pedido da direção). Dois conceitos de dia útil no sistema (`ocorrencias-acerto.js` também usa segunda a sexta).
5. Limite de R$ 3.000: duas constantes.

## H. Recomendações para a próxima rodada (sem regra nova)
1. Unificar `LIMITE_ALTO_PADRAO` e `LIMITE_LIGAR_FINANCEIRO` numa constante.
2. Mover `REGRAS_CNPJ` para `dp.auto` (ligar/desligar por CNPJ na tela) só depois de o Marcus decidir o estado de cada um.
3. Separar no registro `contasRepExtra` "conta do equipamento" (auto) de "conta temporária" (manual): hoje `auto:true` sobrevive à escolha manual.
4. Mostrar em Regras gerais as regras obrigatórias que só vivem no código (Pix < R$ 50).
5. Calendário de dias úteis: escolher um conceito só (com ou sem sábado) para financeiro.

## Pendências (direção)
- Confirmar se a Getnet do Atendimento Interno deve ter conta fixa Itaú Marco PJ (hoje a regra é Pontual). Se sim, é preciso um ponto de integração novo no motor do Atendimento (regra 2), com teste isolado.
- Manter 34, 46 e 67 ligados ou voltar só ao 59.
- Calendário: o de `feriados.js` (nacionais, Paraná, Curitiba, sem ponto facultativo) vale para o financeiro?
