# Mapa financeiro da DevMaster: bancos, caixas, numerários, títulos e baixas

Levantamento de 10/12/2026 (noite), só leitura, pedido do Marcus antes de decidir as próximas mudanças da Central de Cadastros. Fonte: DevMaster API 2 pelo conector Sorelly Intel (`dmaap`, `dmacd`, `dmabg`, `dmabe`, `dmabf`, `dmaat`, `dmaao`, `dmaan`) e banco oficial do Admin (módulo `cp`). Nada foi alterado. Sem nomes de pessoas, sem número de conta e sem chave (pasta pública): pessoas aparecem pelo papel.
Marcação: [COMPROVADO] visto nos dados · [HIPÓTESE] leitura provável · [NÃO VERIFICADO] sem evidência nesta rodada.

## 1. O desenho em uma tela
```
VENDA NO PDV (orçamento ORC)
   │  uma linha de pagamento por numerário escolhido
   ▼
TÍTULO A RECEBER (dmabg)  ── abg_tipodoc = numerário ── banco/agência/conta e natureza copiados do numerário
   │  baixa AUTOMÁTICA na hora da venda (origem CNFBX, "ENTRADA REF NF")
   ▼
MOVIMENTO DE ENTRADA (dmabf, REC) no banco/caixa do numerário
   │
   ├─ banco real (conta de CNPJ)        → fica lá e é CONCILIADO com o extrato
   ├─ caixa "Recebimentos" (dinheiro)   → sangria (SAN) → suprimento (SUP) no Caixa Financeiro → pagamentos em dinheiro
   └─ caixa de passagem (Pix a terceiro, cartão do fornecedor)
          │  o dinheiro NÃO passou por conta da Sorelly: a revendedora pagou direto a quem recebeu
          ▼
      MOVIMENTO DE SAÍDA (dmabf, PAG) no MESMO caixa, baixando o TÍTULO A PAGAR (dmabe) de quem recebeu
      (baixa manual do financeiro, ou automática no caso das comissões)
```
O caixa de passagem é uma conta de compensação: entra o que a revendedora pagou a um terceiro em nome da Sorelly; sai quando o financeiro reconhece que aquela obrigação com o terceiro foi quitada. Saldo do caixa = Pix já recebido pelo terceiro e ainda não casado com um título dele (ou o contrário).

## 2. Entidades e identificadores [COMPROVADO]
| Entidade | Tabela | Identificador real | Observações |
|---|---|---|---|
| Banco / caixa | `dmaap` | `aap_codigo` + `aap_agencia` + `aap_conta` (chave composta) | `aap_codigo` sozinho repete (CXA aparece em mais de 20 registros; 341, 748, 237 também). Não existe campo "caixa x banco": tudo é "banco" com `aap_tipo` C ou P. Há espaços sobrando em agência e conta de alguns registros: comparar com trim. |
| Numerário | `dmacd` | `acd_codigo` (3 letras) | A tabela se chama "Tipos de Numerários". "Forma de pagamento" é um CAMPO do numerário (`acd_formapgto`, código da nota fiscal: 01 dinheiro, 03 crédito, 17 Pix dinâmico, 20 Pix estático), não outra entidade. "Operação" (`acd_operacao`) é outro campo (boleto, cheque, carnê, link). |
| Natureza financeira | `dmaan` | `aan_codigo` (árvore, ex.: 1.01.01.10.27) | Cada numerário tem natureza de recebimento própria (uma por numerário Pix). O título a pagar tem a natureza da despesa (comissão, salário, produção). |
| Título a receber | `dmabg` | prefixo + número + parcela (+ cliente) | Uma parcela por linha de pagamento da venda. `abg_codorigem2` = número do orçamento. `abg_vendedor` = vendedor/representante da venda. |
| Título a pagar | `dmabe` | prefixo + número + parcela (+ fornecedor) | `abe_tipodoc` = numerário previsto; `abe_banco/agencia/conta` = banco previsto da baixa; `abe_historico` = texto livre. |
| Movimento | `dmabf` | `abf_codigo` (sequencial) | Liga ao título por prefixo + número + parcela + `abf_sequencia`. Guarda banco, numerário, cliente ou fornecedor, natureza, usuário e origem. |
| Fornecedor | `dmaat` | `aat_codigo` | Quem recebe no contas a pagar. Existem fornecedores "de agrupamento" (um para o Pix de cada sócio, um para o fornecedor de banho, um para o fornecedor de peças). |
| Vendedor | `dmaao` | `aao_codigo` | `aao_fornecedor` liga o vendedor/representante ao fornecedor que recebe a comissão. |

Campos do numerário que mandam no comportamento: `acd_banco/agencia/conta` (onde a baixa cai), `acd_natureza` (natureza do recebimento), `acd_pdvvisivel` (aparece no PDV), `acd_status`. Numerário fora do PDV continua sendo usado em contas a pagar e em baixas manuais (débito em conta, fatura de cartão, transferência).

O que é da DevMaster e o que é da exportação das planilhas de 10/12/2026: "Dono", "Tipo" (caixa de passagem, maquininha, conta bancária, caixa interno), "Usos 90 dias", "Também em" e "A conferir" são classificações do Admin. `aap_saldo` volta 0 em todos os registros pela API: saldo só por soma de movimentos. `aap_nometitular` está vazio em todos.

## 3. Tipos de movimento e datas [COMPROVADO]
| `abf_tipodoc` | O que é | Origem (`abf_origem`) |
|---|---|---|
| REC | baixa de título a receber | CNFBX = automática na venda; BXM = manual |
| PAG | baixa de título a pagar | BXM = manual; BXA = automática (comissões) |
| ESS / ESE | estorno de saída / de entrada | CBXCTA; histórico "ESTORNO REF CONTA prefixo/número/parcela" ou "ESTORNO REF EXCLUSÃO DA NF" |
| SAN / SUP | sangria e suprimento (transferência entre caixas, sempre em par) | sem título |
| DEP / SAQ | depósito e saque avulsos | sem título |

Datas: `abf_datapgto` = dia informado do pagamento; `abf_data` = quando o lançamento foi feito; `abf_datadebito` = dia em que entrou ou saiu do banco. Na venda as três coincidem. No contas a pagar por caixa de passagem a baixa costuma ser lançada dias depois (vistos atrasos de 1 a 14 dias). Em cartão, o título tem vencimento futuro (30, 60 dias), mas a baixa é feita na data da venda e pelo valor bruto: a DevMaster não registra disponibilidade nem taxa nesses numerários (`abf_valtaxa` = 0).

Estorno: não apaga nem altera. Cria um movimento novo de sentido contrário, no mesmo banco, com o mesmo título e com `abf_grupobx` igual ao código do movimento original; o original recebe `abf_estornado` = S. O título volta a ter saldo e pode ser baixado de novo. Correção de valor = estorno + nova baixa (visto várias vezes no mesmo título em 06, 09 e 10/12).

Conciliação (`abf_conciliado`): só nas contas bancárias reais de CNPJ (maioria conciliada). Caixas de passagem, caixas de dinheiro e "maquininhas" nunca são conciliados (0 conciliados em out e nov/2026).

## 4. Operação por operação
| Operação | Numerário | Banco/caixa na DevMaster | Entrada | Saída (compensação) | Onde fica quem recebeu |
|---|---|---|---|---|---|
| Revendedora paga fornecedor de peças | PA | Caixa Pix do fornecedor | REC automática, cliente = revendedora | PAG manual de títulos PÇ do fornecedor de agrupamento | Um fornecedor só: não há indivíduo |
| Revendedora paga fornecedor de banho por Pix | PXB | Caixa Pix Pontual | REC automática | PAG manual de títulos BAN | Idem |
| Cartão/máquina do fornecedor de banho (Getnet e Cielo, crédito e débito) | CCP, CPC, CDP, DPC | Caixa Cartão Pontual (um caixa para os quatro) | REC por parcela, na data da venda, com NSU, bandeira e credenciadora; sem taxa | PAG manual de títulos BAN do mesmo fornecedor (o abatimento mensal) | Idem. Getnet x Cielo só pelo numerário |
| Pix a prestador da empresa | PS | Caixa Pix Prestadores de Serviço | REC automática | PAG manual do título do prestador (prefixos ADM, SAL, VAL, KM, CMS), muitas vezes em baixas parciais do mesmo título | No título a pagar: `abe_fornecedor`. A entrada não sabe quem recebeu |
| Pix a pessoa da Produção | PPP | Caixa Pix Produção de Peças | REC automática | PAG manual de título PRO do fornecedor (pessoa) | Idem. Só 1 baixa registrada até 10/12 |
| Pix direto a representante | RP | Caixa Pix Representantes | REC automática | PAG AUTOMÁTICA (BXA) dos títulos CMS (comissão) e KM da representante | No título: fornecedor = representante (`dmaao.aao_fornecedor`). A entrada só tem a revendedora e o vendedor da venda |
| Pix para sócio (PF) | PXM, PXA, PAB, LPF, PM | "banco" com o nome do sócio | REC automática | PAG manual de títulos DP do fornecedor de agrupamento "Pix revendedoras do sócio" e, às vezes, de terceiros | Prestador da família NÃO aparece na entrada; aparece só se houver título dele (visto 1 caso) |
| Pix em conta de CNPJ (inclui H&O) | PIX, PXS, PSS, PSH... | conta bancária real | REC automática | não há: o dinheiro é da empresa; a conta paga contas normais (débito em conta) | Não se aplica |
| Dinheiro | DIN | Caixa Recebimentos | REC automática | SAN → SUP no Caixa Financeiro → PAG em dinheiro; parte vai ao Caixa Seguro | No título pago |
| Acerto - loja | ACE, ACI | sem banco | título fica ABERTO (não pagou) | baixa manual depois, com o numerário real | — |

Movimento líquido medido em 10/12/2026 (valores só no relatório da conversa, esta pasta é pública): os caixas Pix Prestadores, Pix Representantes, Pix Produção, Cartão Pontual e Pix Point terminam com entradas MAIORES que as saídas (falta baixar título de quem recebeu); o caixa Pix Pontual termina com saídas MAIORES que as entradas (títulos de banho baixados nele acima do Pix recebido; parte da diferença é coberta pelo Caixa Cartão). O caixa da Produção é o mais desalinhado: 15 entradas e 1 saída no ano.
Saldo absoluto de cada caixa: [NÃO VERIFICADO] (falta o saldo de abertura; a API não devolve `aap_saldo`).

PIX ESTORNO (PER) e PIX PRESTADORES (PS) caem no mesmo caixa, mas têm natureza de recebimento diferente e ficam separados em `abf_numerario`. Em 90 dias o PER teve 1 entrada e 1 saída de mesmo valor: é um numerário para devolução, não o mecanismo de estorno do sistema (esse é ESS/ESE). [HIPÓTESE quanto ao uso combinado pela equipe]

## 5. Comparação com o Admin
Publicado (master `01cc5b1b`, v0.21.450, banco oficial) x só na 3110 (pasta de edição, simulação, v0.21.489).
| Assunto | DevMaster | Admin oficial | Só 3110 | Situação |
|---|---|---|---|---|
| Lista de numerários | `dmacd` | cópia diária (`numerarios_dm`), tela Numerários | — | Alinhado |
| Lista de bancos | `dmaap`, chave composta | cópia de leitura; a planilha mostra só "Código" | Central de Cadastros | Falta usar a chave composta como identidade |
| Destino → numerário | não existe "destino" | `cp.destinos[].numerario` = `acd_codigo` (62 de 76 preenchidos; 14 sem) | — | Vínculo por identificador existe; faltam 14 |
| Destino → fornecedor da DevMaster | `aat_codigo` | não guardado em `cp`, `pf` nem `ff` | — | Falta o vínculo: sem ele não dá para casar pagamento do Admin com baixa da DevMaster por pessoa |
| Quem recebeu | só no título a pagar (fornecedor); a entrada não sabe | destino, chave Pix e comprovante por pagamento | idem | O Admin guarda mais na entrada; a DevMaster guarda no lado a pagar |
| Baixa | REC automática; PAG manual, com usuário, data de lançamento e trilha de estorno | "Confirmado" no Direcionar (operacional) | conciliação própria (`conciliar-devmaster.js`) | Etapas diferentes: confirmar no Direcionar ≠ baixar o título ≠ conciliar extrato |
| Representantes | comissão vira título CMS e é baixada automaticamente contra o caixa RP | Pix aparece por representante | regra de 10/12: Pix confirmado abate conta manual (`rep-creditos.js`) | Mesmo efeito, origem diferente da obrigação |
| Produção | título PRO manual; quase nada baixado | obrigação nasce em Produção › Pagamentos | — | A DevMaster está atrás: caixa PPP acumula |
| Fornecedor de banho, cartões | acumula no Caixa Cartão e abate com títulos BAN | Negociações acumula Getnet/Cielo e abate | — | Mesmo significado; só valor bruto nos dois |
| Sócios e família | "banco" do sócio + fornecedor de agrupamento | Financeiro familiar com contas, prestadores e chaves | — | O Admin detalha; a DevMaster agrupa |
| H&O | recebimentos reais entram por PSH (conta Sicredi H&O); PHO é caixa de passagem fora do PDV, sem uso em 90 dias | destino CNPJ da H&O aponta para PHO | — | Divergência a conferir |

## 6. O que guardar para um dia sair da DevMaster
Por recebimento: orçamento, parcela, cliente, vendedor, numerário, banco/caixa, natureza, três datas, NSU/bandeira/credenciadora/parcela do cartão, usuário. Por pagamento: título (prefixo, número, parcela), fornecedor, natureza da despesa, banco/caixa, sequência da baixa parcial, usuário, data de lançamento. Por correção: movimento de estorno ligado ao original. Por conta real: marca de conciliado e documento do extrato. Cadastros: numerário → banco → natureza; vendedor → fornecedor.

## 7. Não verificado nesta rodada
Saldo absoluto dos caixas; taxa, líquido e data de crédito de Getnet/Cielo (não estão nos campos lidos); modalidade link x máquina na Pontual (os numerários L34/L46/L59 são das contas Sicredi, não da Pontual); tabela `dmadf` (pagamentos da venda) e `dmajt` (extrato); rotina que gera os títulos CMS; prestador da família sem cadastro de fornecedor; quanto do saldo dos caixas é erro de lançamento e quanto é dívida real.
