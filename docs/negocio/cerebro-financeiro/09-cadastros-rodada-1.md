# 09 · Cadastros, contas e direcionamento: primeira rodada (11/12/2026)

Registro técnico da rodada. Decisões do Marcus: `docs/DECISOES.md`, 11/12/2026. Estado: **na 3110, sem publicar**. Nenhuma chave aparece inteira neste arquivo.

## 1. O que vale

| Assunto | Regra |
|---|---|
| Chave Pix | Um dado só por pessoa e conta. A chave do salário e a do recebimento são o mesmo dado. Não existe cópia por finalidade. |
| Conta escolhida | A conta escolhida determina a chave. Nunca a primeira chave da lista, nome parecido, banco parecido ou chave de outra conta. |
| Direcionamento novo | Guarda a conta (`contaId`, `contaOrigem`) e a instrução enviada (`pix`). Mudança de chave vale só para os novos. |
| Registro antigo | Só com o texto da conta continua valendo. Ninguém preenche chave "histórica" com o valor de hoje. |
| Divisões | A ordem nunca muda (existem vínculos por pedido + posição). |
| Funcionário | Ligado pelo código do RH (`colabId`). Troca de nome não perde a chave. |
| Produção em casa | Aceita funcionária (`rh`) e produtora externa (`externo`). Externa nunca ganha ficha de RH. |
| Representante | Destino de representante usa **RP · Pix Representantes**, mesmo com a classificação antiga "prestador". |
| Primeiro nome | Nunca junta pessoas. Só ligação guardada ou CPF/CNPJ igual. |

## 2. Dono de cada dado e por onde se edita

| Dado | Dono (módulo) | Operação | Tela |
|---|---|---|---|
| Identidade do funcionário | `rh.fichas` | do RH | Recursos Humanos |
| Chave do funcionário | `cp.func[nome]` + `colabId` | `func_set` (com `colabId`) | Chaves Pix › Funcionários; Pessoas e empresas |
| Chave de pessoa, sócio, prestador | `cp.chaves[id]` | `chave_set` | Chaves Pix; Pessoas e empresas |
| Prestador da família | `ff.prest` | `prest_set` | Financeiro familiar; Pessoas e empresas |
| Conta da família | `ff.contasBanc` | `cb_set` | Financeiro familiar; Pessoas e empresas |
| Fornecedor de Negociações | `pf.fornecedores` | `forn_set` | Negociações; Pessoas e empresas |
| Destino de pagamento | `cp.destinos` | `destino_set`, `destino_add` | Destinos; Pessoas e empresas |
| Pessoa da produção em casa | `pr.pessoasCasa` | `casa_pessoa_set` | Pessoas e empresas ("Nova produtora externa") |
| Conta Pix da empresa | `px.contas` + `sc.saldosContas` | já existentes | sem mudança nesta rodada |

A Central **não tem base própria**. Ela chama a operação do dono do dado.

## 3. Por onde a chave é lida

```
conta escolhida (rótulo + contaId/contaOrigem)
        │
        ▼
lib/chave-da-parte.js · dadosDaConta(s, rótulo, ref)
        │  1º instrução guardada na parte (pix)        → nunca muda
        │  2º conta da família  → lib/conta-escolhida.js
        │  3º conta da empresa pela identidade (sc)
        │  4º caminho antigo (só o texto)
        ▼
Direcionar · Atendimento · mensagens · admin das representantes (server/rep-pix-conta.js)
```

| Arquivo | Papel |
|---|---|
| `lib/conta-identidade.js` | `identidadeDaConta`: do texto da conta para `{contaId, contaOrigem}` (`sc`, `ff.cb`, `ff.prest`) |
| `lib/conta-escolhida.js` | chave da conta da família: `semPix` → sem chave; ficha ligada (`chaveRef`); chave da própria conta; prestador; ficha única da mesma pessoa no mesmo banco; senão "sem chave" |
| `lib/chave-do-destino.js` | destino com `colabId` lê só a ficha do funcionário; CNPJ com `contaId` lê só aquela conta |
| `lib/func-do-colab.js` | `fichaFunc(cp, colabId, nome)`: acha a ficha pelo código, depois pelo nome (só se a ficha não for de outro código) |
| `domain/direcionar-pix.js` | a divisão guarda `contaId`/`contaOrigem` (a lista de campos aceitos foi ampliada) |
| `domain/pagamento-rep.js`, `state/reducer.js` | a parte recebe a identidade e a instrução |
| `domain/controle-pagamentos.js` | `func_set` por `colabId`; `destino_add` com `id` fixo e RP padrão; `destinoVigente` (repetido → principal) |
| `domain/producao.js` | `pessoaCasa`, `ehExternaCasa`, operação `casa_pessoa_set` |

Campos novos nas contas da família: `chaveRef`, `semPix`, `aliasDe`, `contaPessoal`, `numerario`, `numerarioNome`, `numerarioPendente`.
Ligações guardadas no destino: `colabId`, `chaveRef`, `fornId`, `prestFamId`, `personaId`, `contaId`, `casaId`, `duplicadoDe`.

## 4. Códigos desta rodada

### 4.1 Funcionárias ligadas ao RH (`cp.func` com `colabId`, destino e produção em casa)

| Pessoa (RH) | Nomes antigos na produção | Destino | Fornecedor |
|---|---|---|---|
| Michele Brito Lima Cassemiro | Michele, Michele Brito, Michele Cassemiro | `dmwux235csk4` | 29 |
| Amanda de Miranda Gonçalves | Amanda de Miranda, Amanda Gonçalves | `dmwux20ps63t` | 14 |
| Amanda de Oliveira Silva | Amanda de Oliveira | `dmx5ab6vdkk4` | 46 |
| Maria Claudia Stresser de Faria | Maria Claudia | `dmx4divkkpdu` | 35 |
| Agatha Kristye Lencioni Mota | Agatha | `dmx4dive6d1v` | 37 |
| Deysiane Portugues da Silva | Deysiane | `dmx4divgtaqt` | 32 |
| Graziella de Antoni dos Anjos | Graziella | `dmx4divi0n0c` | 33 |
| Rayssa Alessandra Ingatain | Rayssa | `dmx4divltd6h` | 36 |
| Leci Nunes da Rosa | Leci Rosa | `dmwuolsa1ukh` | 27 |
| Nicole de Oliveira Ferreira | (o mesmo) | `dmxdi3hjtk76` | 49 |
| Sandra Mara Krefta | (o mesmo) | `d-sandra-krefta` (novo) | 51 |
| Joao Guilherme de Oliveira | (fora da produção) | `dmxdi3hjuc35` | 52 |

As duas Amandas são duas pessoas. "Amanda Souza" não foi ligada a nenhuma. Crisbele e Ana Paula não foram ligadas (não confirmadas).

### 4.2 Produtoras externas (sem ficha de RH)

| Pessoa | Nomes antigos | Registro | Destino | Ficha da chave |
|---|---|---|---|---|
| Didi | Ligia (Didi), Ligia | `pc-didi` | `dmx4divjah1m` | `prest|Didi` (CPF, final …915) |
| Dávila | Davila Aline | `pc-davila` | `dmwjobbc1k3g` | `forn|davila` (já existia) |

O destino da Didi continua com o nome "Ligia (Didi)" (leitores antigos procuram por esse nome). O nome mostrado é "Didi".

### 4.3 Repetidos desativados (nada apagado, nenhum pagamento movido)

| Pessoa | Mantido | Desativado | Uso do desativado fora do cadastro |
|---|---|---|---|
| Nicole de Oliveira Ferreira | `dmxdi3hjtk76` | `dmxdi8dxds3r` | 0 |
| Joao Guilherme de Oliveira | `dmxdi3hjuc35` | `dmxdi8dxdd8p` | 0 |

O desativado guarda `duplicadoDe`. `destinoVigente(cp, id)` devolve o principal.

### 4.4 Contas

| Conta | Código | Ajuste |
|---|---|---|
| Anamaria · Santander | `cmsno42i8000002l7frx3i351` | ficha `pes|Anamaria|Santander` (telefone, final …422) · PXA |
| Anamaria · Caixa | `cb4` | ficha `pes|Anamaria|Caixa` (CPF, final …968) · PAC |
| Anamaria · Itaú Personnalité | `cmublm3gu000002l3hrp8oyzk` | ficha `pes|Anamaria|Itaú` (aleatória, final …0b0) · sem código na DevMaster (`numerarioPendente`) |
| "Pix rev. Anamaria" | `cmt7vvr6a001g02i6rx9iiaix` | outro nome da conta Santander (`aliasDe`); mesma chave |
| "Conta Anamaria - Sicredi" | `cmt80ap3b000002lc5q8a09e0` | fora das contas pessoais (`contaPessoal:false`); sem chave |
| "Conta Sicredi 34" | `cmsz5cwxs000002jsugbrit16` | fora das contas pessoais; sem chave |
| Itaú Black M2 | `cbmx3pl0ffdri`, `cbmx3pwvluiyh` | `semPix`; a chave do Marco Itaú PJ saiu só destas duas contas |
| H&O Apps (destino) | `dmvpp5d3ricq` | PHO → PSH · Pix Sicredi H&O; ligado à conta `sicredi_ho_app` |

Marco Itaú PJ e a chave dele em `px.contas` não mudaram. Nenhuma conta foi apagada.

### 4.5 Outros

| Item | Código | Ajuste |
|---|---|---|
| Mayara (representante, destino antigo "prestador") | `dmx4wfn4kqaz` | RP · Pix Representantes |
| Nagela Hess (idem) | `dmx4wfn4kaai` | RP · Pix Representantes |
| Telma (destino "Fotografia Confraternização") | `dmx648r2r8ik` | ligado ao fornecedor 47 "Telma - Fotógrafa"; titular da conta preservado |
| Sandra em Negociações | fornecedor 51 | a chave era cópia da chave da Nicole: retirada. Fica "Chave Pix pendente" |

## 5. Onde isto está gravado

| O que | Onde | Vai ao Git |
|---|---|---|
| Código (regras, telas, operações, testes) | pasta de edição da 3110 | sim, quando o Marcus mandar publicar |
| Ajustes de cadastro (seção 4) | `C:/Sorelly/lote-comprovantes/cadastro-3110.json` | não |
| Chave da Didi (entrada do roteiro) | `C:/Sorelly/lote-comprovantes/entrada/cadastros-rodada1.json` | não |
| Banco oficial e DevMaster | sem mudança | — |

Arquivo local (`src/server/cadastro-3110.js`, só com `SIMULACAO_ACERTOS=1`):
- Guarda só a diferença para o oficial, por item e por campo (`set` + `confere`).
- Oficial mais novo vence no campo que mudou. Item novo entra no fim.
- Exclusão **não** é guardada. O que fica igual ao oficial sai do arquivo.
- Coleções: `cp.destinos`, `cp.chaves`, `cp.func`, `ff.contasBanc`, `ff.prest`, `pr.pessoasCasa`, `pf.fornecedores`.
- Leitura: `app/api/estado/route.js`, `app/api/estado/[modulo]/route.js`, `app/api/representante/pix-conta/route.js`. Gravação: `src/server/estado-modulo.js`.

Roteiro (pode repetir; a segunda vez não muda nada):

```
node --import ./scripts/lib/alias-src.mjs --env-file-if-exists=.env.local scripts/aplicar-cadastros-rodada1.mjs              (ensaio)
node --import ./scripts/lib/alias-src.mjs --env-file-if-exists=.env.local scripts/aplicar-cadastros-rodada1.mjs --gravar-3110
```

O roteiro recusa `--aplicar`. Ele não grava no banco oficial.

## 6. Cuidados para aplicar no oficial (quando o Marcus mandar)

1. Publicar o código primeiro. Sem o código, os campos novos são ignorados.
2. Aplicar os ajustes pelas operações dos donos (`func_set`, `chave_set`, `cb_set`, `destino_set`, `destino_add`, `casa_pessoa_set`, `forn_set`), nunca por SQL direto.
3. Reler o oficial antes: o roteiro foi conferido contra cp v88 · ff v918 · pr v2561 · pf v1885.
4. Aba aberta só vê o ajuste depois de recarregar.
5. Ainda leem `cp.func` só pelo nome: `pages/equipes/Pessoas.js`, `lib/chave-central.js`, `lib/chaves-pix-lista.js`. Funcionam hoje (o nome não mudou). Trocar antes de renomear alguém.
6. Instrução já enviada só muda com um direcionamento novo.

## 7. Fora desta rodada (adiado pelo Marcus)

- Todos os pagamentos "sem vínculo", inclusive o de R$ 331,00 da H&O.
- Preencher origem de pagamento antigo, criar lançamento, mexer em saldo, baixa, conciliação, comissão ou migração.
- Qualquer gravação na DevMaster.

## 8. Pendências

| Pendência | Detalhe |
|---|---|
| Sandra Mara Krefta | chave Pix pendente (ela vai receber por Pix). Sem código individual na DevMaster: pendência separada. |
| Amanda de Oliveira Silva | sem chave Pix no cadastro |
| Nicole de Oliveira Ferreira | duas chaves diferentes: telefone (final …402) em Chaves Pix e CPF (final …926) em Negociações. Falta dizer qual vale. |
| Nagela Eliney Hess (representante) | a ficha `rep|Nagela Eliney Hess` tem uma chave de teste no cadastro oficial desde 04/11/2026. Trocar pela chave real. |
| Anamaria · Itaú | conta sem código de numerário na DevMaster |
| Numerário sem contexto | Nicole, João Guilherme e Sandra ficaram sem numerário (PS não foi atribuído por falta de contexto) |
| Marcus | 5 contas da família sem chave (Nubank, Sicredi ×3, "Pix rev. Marcus"): já existiam |
| Chaves Pix › Funcionários | a lista não mostra pessoa cadastrada só no RH novo (Sandra). A chave dela entra pela ficha em Pessoas e empresas. |

---
Índice: [README](README.md) · [08 Mapa financeiro da DevMaster](08-mapa-financeiro-devmaster.md)
